import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { mkdir, open, rename, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ForkUpdateState } from "@thinkrail/contracts";
import {
	DOWNLOAD_TIMEOUT_MS,
	ForkInstallerError,
	type InstallerFetch,
	installerDownloadSources,
	retryableTransfer,
	transferInstallerAsset,
} from "./download";
import type { ForkRelease } from "./release";

const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024;
const RELEASE_DOWNLOADS = "https://github.com/caozisheng/oh-my-thinkrail/releases/download";

function assetUrl(release: ForkRelease, file: string): string {
	return `${RELEASE_DOWNLOADS}/${encodeURIComponent(release.tag)}/${encodeURIComponent(file)}`;
}

async function fetchSha256(
	release: ForkRelease,
	fetcher: InstallerFetch,
	deadline: number,
): Promise<string> {
	if (release.installer?.digest) return release.installer.digest;
	let body = "";
	const sources = installerDownloadSources(assetUrl(release, "SHA256SUMS"), false);
	for (const [index, url] of sources.entries()) {
		body = "";
		let size = 0;
		const decoder = new TextDecoder();
		try {
			await transferInstallerAsset(
				url,
				fetcher,
				async (value) => {
					size += value.byteLength;
					if (size > 64 * 1024) throw new ForkInstallerError("checksum", "SHA256SUMS is too large");
					body += decoder.decode(value, { stream: true });
				},
				deadline,
			);
			body += decoder.decode();
			break;
		} catch (error) {
			if (!retryableTransfer(error) || index === sources.length - 1) throw error;
		}
	}
	const expectedFile = release.installer?.file;
	if (!expectedFile)
		throw new ForkInstallerError("checksum", "Release has no versioned Windows installer");
	for (const line of body.split(/\r?\n/)) {
		const match = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
		if (match?.[2] === expectedFile) return match[1]?.toLowerCase() ?? "";
	}
	throw new ForkInstallerError("checksum", "SHA256SUMS has no digest for the Windows installer");
}

export async function downloadForkInstaller(
	release: ForkRelease,
	fetcher: InstallerFetch = (url, init) => fetch(url, init),
	onProgress: (progress: NonNullable<ForkUpdateState["progress"]>) => void = () => {},
): Promise<{ setupPath: string; stagingDirectory: string }> {
	const installer = release.installer;
	if (!installer)
		throw new ForkInstallerError("checksum", "Release has no versioned Windows installer");
	const deadline = Date.now() + DOWNLOAD_TIMEOUT_MS;
	onProgress({
		phase: "connecting",
		receivedBytes: 0,
		totalBytes: installer.size,
		attempt: 1,
		attempts: 1,
	});
	const expectedDigest = await fetchSha256(release, fetcher, deadline);
	if (!/^[0-9a-f]{64}$/.test(expectedDigest))
		throw new ForkInstallerError("checksum", "Invalid Windows installer digest");
	let stagingDirectory: string;
	try {
		stagingDirectory = mkdtempSync(join(tmpdir(), "thinkrail-update-"));
	} catch {
		throw new ForkInstallerError("storage", "Could not create an update staging directory");
	}
	const archivePath = join(stagingDirectory, installer.file);
	const partialPath = `${archivePath}.part`;
	const extractedDirectory = join(stagingDirectory, "setup");
	let extracting = false;
	try {
		const sources = installerDownloadSources(
			assetUrl(release, installer.file),
			Boolean(installer.digest),
		);
		for (const [index, url] of sources.entries()) {
			const report = (
				phase: NonNullable<ForkUpdateState["progress"]>["phase"],
				receivedBytes: number,
			) =>
				onProgress({
					phase,
					receivedBytes,
					totalBytes: installer.size,
					attempt: index + 1,
					attempts: sources.length,
				});
			report("connecting", 0);
			const handle = await open(partialPath, "w");
			const digest = createHash("sha256");
			let received = 0;
			let lastReported = 0;
			try {
				await transferInstallerAsset(
					url,
					fetcher,
					async (value) => {
						received += value.byteLength;
						if (received > MAX_DOWNLOAD_BYTES || received > installer.size)
							throw new ForkInstallerError(
								"checksum",
								"Windows installer exceeded its declared size",
							);
						digest.update(value);
						try {
							await handle.writeFile(value);
						} catch {
							throw new ForkInstallerError("storage", "Could not write the Windows installer");
						}
						if (Date.now() - lastReported >= 250 || received === installer.size) {
							report("downloading", received);
							lastReported = Date.now();
						}
					},
					deadline,
				);
				report("verifying", received);
				if (received !== installer.size)
					throw new ForkInstallerError("network", "Windows installer download was incomplete");
				if (digest.digest("hex") !== expectedDigest)
					throw new ForkInstallerError("checksum", "Windows installer SHA-256 mismatch");
				await handle.sync();
				report("extracting", received);
				break;
			} catch (error) {
				if (!retryableTransfer(error) || index === sources.length - 1) throw error;
			} finally {
				await handle.close();
			}
		}
		await rename(partialPath, archivePath);
		await mkdir(extractedDirectory);
		extracting = true;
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
		if (exitCode !== 0)
			throw new ForkInstallerError("extract", `Windows installer extraction failed (${exitCode})`);
		const setupPath = join(extractedDirectory, "oh-my-thinkrail-Setup.exe");
		const setup = await stat(setupPath).catch(() => null);
		if (!setup?.isFile() || setup.size === 0)
			throw new ForkInstallerError("extract", "Windows installer ZIP has no setup executable");
		return { setupPath, stagingDirectory };
	} catch (error) {
		rmSync(stagingDirectory, { recursive: true, force: true });
		throw error instanceof ForkInstallerError
			? error
			: new ForkInstallerError(
					extracting ? "extract" : "storage",
					"Could not prepare the Windows installer locally",
				);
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
		`[System.IO.File]::WriteAllText(${powershellLiteral(`${readyPath}.tmp`)}, [string]$PID)`,
		`[System.IO.File]::Move(${powershellLiteral(`${readyPath}.tmp`)}, ${powershellLiteral(readyPath)})`,
		`$running = Get-Process -Id ${input.processId} -ErrorAction SilentlyContinue`,
		"if ($running) { $running | Wait-Process -Timeout 120 -ErrorAction Stop }",
		"try {",
		`  $installer = Start-Process -FilePath ${powershellLiteral(input.setupPath)} -Wait -PassThru`,
		"} finally {",
		`  Remove-Item -LiteralPath ${powershellLiteral(input.stagingDirectory)} -Recurse -Force -ErrorAction SilentlyContinue`,
		"}",
	].join("\n");
	const encoded = Buffer.from(script, "utf16le").toString("base64");
	const bootstrapScript = `$ErrorActionPreference='Stop'; Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','${encoded}' -WindowStyle Hidden`;
	const bootstrap = Bun.spawn(
		[
			"powershell.exe",
			"-NoProfile",
			"-NonInteractive",
			"-EncodedCommand",
			Buffer.from(bootstrapScript, "utf16le").toString("base64"),
		],
		{
			stdout: "ignore",
			stderr: "ignore",
			stdin: "ignore",
			windowsHide: true,
			timeout: 5_000,
			cwd: tmpdir(),
		},
	);
	let helperProcessId: number | undefined;
	try {
		const deadline = Date.now() + 5_000;
		const exitCode = await bootstrap.exited;
		if (exitCode !== 0) throw new Error(`Windows installer bootstrap failed (${exitCode})`);
		while (!existsSync(readyPath)) {
			if (Date.now() >= deadline) throw new Error("Windows installer helper did not start");
			await new Promise((resolve) => setTimeout(resolve, 50));
		}
		const helperId = Number(readFileSync(readyPath, "utf8"));
		if (!Number.isSafeInteger(helperId) || helperId <= 0)
			throw new Error("Windows installer helper did not acknowledge its identity");
		helperProcessId = helperId;
		await quit();
	} catch (error) {
		if (helperProcessId) {
			try {
				process.kill(helperProcessId);
			} catch {}
		}
		rmSync(input.stagingDirectory, { recursive: true, force: true });
		throw error;
	}
}
