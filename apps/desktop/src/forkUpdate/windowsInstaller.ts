import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { mkdir, open, rename, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ForkRelease } from "./release";

const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 5 * 60 * 1000;
const RELEASE_DOWNLOADS = "https://github.com/caozisheng/oh-my-thinkrail/releases/download";

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function assetUrl(release: ForkRelease, file: string): string {
	return `${RELEASE_DOWNLOADS}/${encodeURIComponent(release.tag)}/${encodeURIComponent(file)}`;
}

async function fetchSha256(release: ForkRelease, fetcher: Fetch): Promise<string> {
	if (release.installer?.digest) return release.installer.digest;
	const response = await fetcher(assetUrl(release, "SHA256SUMS"), {
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		headers: { accept: "text/plain" },
	});
	if (!response.ok || !response.body)
		throw new Error(`SHA256SUMS request failed: HTTP ${response.status}`);
	const reader = response.body.getReader();
	let body = "";
	let size = 0;
	const decoder = new TextDecoder();
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > 64 * 1024) throw new Error("SHA256SUMS is too large");
			body += decoder.decode(value, { stream: true });
		}
		body += decoder.decode();
	} finally {
		await reader.cancel();
	}
	const expectedFile = release.installer?.file;
	if (!expectedFile) throw new Error("Release has no versioned Windows installer");
	for (const line of body.split(/\r?\n/)) {
		const match = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
		if (match?.[2] === expectedFile) return match[1]?.toLowerCase() ?? "";
	}
	throw new Error("SHA256SUMS has no digest for the Windows installer");
}

export async function downloadForkInstaller(
	release: ForkRelease,
	fetcher: Fetch = (url, init) => fetch(url, init),
): Promise<{ setupPath: string; stagingDirectory: string }> {
	const installer = release.installer;
	if (!installer) throw new Error("Release has no versioned Windows installer");
	const expectedDigest = await fetchSha256(release, fetcher);
	if (!/^[0-9a-f]{64}$/.test(expectedDigest)) throw new Error("Invalid Windows installer digest");
	const response = await fetcher(assetUrl(release, installer.file), {
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		redirect: "follow",
	});
	if (!response.ok || !response.body)
		throw new Error(`Windows installer download failed: HTTP ${response.status}`);
	const stagingDirectory = mkdtempSync(join(tmpdir(), "thinkrail-update-"));
	const archivePath = join(stagingDirectory, installer.file);
	const partialPath = `${archivePath}.part`;
	const extractedDirectory = join(stagingDirectory, "setup");
	const handle = await open(partialPath, "wx");
	const digest = createHash("sha256");
	let received = 0;
	try {
		const reader = response.body.getReader();
		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				received += value.byteLength;
				if (received > MAX_DOWNLOAD_BYTES || received > installer.size)
					throw new Error("Windows installer exceeded its declared size");
				digest.update(value);
				await handle.writeFile(value);
			}
		} finally {
			await reader.cancel();
		}
		await handle.sync();
		await handle.close();
		if (received !== installer.size)
			throw new Error("Windows installer size did not match release metadata");
		if (digest.digest("hex") !== expectedDigest)
			throw new Error("Windows installer SHA-256 mismatch");
		await rename(partialPath, archivePath);
		await mkdir(extractedDirectory);
		const extraction = Bun.spawn(
			[
				"powershell.exe",
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				`$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replaceAll("'", "''")}', '${extractedDirectory.replaceAll("'", "''")}')`,
			],
			{ stdout: "ignore", stderr: "ignore", stdin: "ignore", windowsHide: true, timeout: 60_000 },
		);
		const exitCode = await extraction.exited;
		if (exitCode !== 0) throw new Error(`Windows installer extraction failed (${exitCode})`);
		const setupPath = join(extractedDirectory, "oh-my-thinkrail-Setup.exe");
		const setup = await stat(setupPath);
		if (!setup.isFile() || setup.size === 0)
			throw new Error("Windows installer ZIP has no setup executable");
		return { setupPath, stagingDirectory };
	} catch (error) {
		await handle.close().catch(() => {});
		rmSync(stagingDirectory, { recursive: true, force: true });
		throw error;
	}
}

function powershellLiteral(value: string): string {
	return `'${value.replaceAll("'", "''")}'`;
}

export async function launchForkInstallerAfterExit(
	input: { setupPath: string; stagingDirectory: string; processId: number },
	quit: () => Promise<void>,
): Promise<void> {
	const readyPath = join(input.stagingDirectory, "installer-helper.ready");
	const script = [
		"$ErrorActionPreference='Stop'",
		`[System.IO.File]::WriteAllText(${powershellLiteral(readyPath)}, 'ready')`,
		`$running = Get-Process -Id ${input.processId} -ErrorAction SilentlyContinue`,
		"if ($running) { $running | Wait-Process -Timeout 120 -ErrorAction Stop }",
		"try {",
		`  $installer = Start-Process -FilePath ${powershellLiteral(input.setupPath)} -Wait -PassThru`,
		"} finally {",
		`  Remove-Item -LiteralPath ${powershellLiteral(input.stagingDirectory)} -Recurse -Force -ErrorAction SilentlyContinue`,
		"}",
	].join("\n");
	const encoded = Buffer.from(script, "utf16le").toString("base64");
	const helper = Bun.spawn(
		["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
		{ stdout: "ignore", stderr: "ignore", stdin: "ignore", windowsHide: true, detached: true },
	);
	helper.unref();
	try {
		await Promise.race([
			(async () => {
				const deadline = Date.now() + 5_000;
				while (!existsSync(readyPath)) {
					if (Date.now() >= deadline) throw new Error("Windows installer helper did not start");
					await new Promise((resolve) => setTimeout(resolve, 50));
				}
			})(),
			helper.exited.then((code) => {
				throw new Error(`Windows installer helper exited before handoff (${code})`);
			}),
		]);
		await quit();
	} catch (error) {
		helper.kill();
		rmSync(input.stagingDirectory, { recursive: true, force: true });
		throw error;
	}
}
