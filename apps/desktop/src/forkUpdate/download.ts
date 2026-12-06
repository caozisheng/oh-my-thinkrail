import { randomUUID } from "node:crypto";
import type { ForkUpdateState } from "@thinkrail/contracts";
import { CodedError } from "@thinkrail/shared/codedError";

type Failure = NonNullable<ForkUpdateState["failure"]>;

const FAILURE_CODES = {
	timeout: "FORK_UPDATE_TIMEOUT",
	network: "FORK_UPDATE_NETWORK_FAILED",
	checksum: "FORK_UPDATE_CHECKSUM_FAILED",
	storage: "FORK_UPDATE_STORAGE_FAILED",
	extract: "FORK_UPDATE_EXTRACTION_FAILED",
} as const;

export class ForkInstallerError extends CodedError {
	readonly reason: Failure;
	constructor(reason: Failure, message: string) {
		super(FAILURE_CODES[reason], message);
		this.reason = reason;
	}
}

export type InstallerFetch = (url: string, init: RequestInit) => Promise<Response>;

const MIRRORS = ["https://gh-proxy.com/", "https://ghproxy.net/"];
const IDLE_TIMEOUT_MS = 30_000;
const SPEED_WINDOW_MS = 15_000;
const MIN_BYTES_PER_SECOND = 64 * 1024;
export const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;

async function beforeDeadline<T>(
	operation: Promise<T>,
	controller: AbortController,
	timeoutMs: number,
): Promise<T> {
	if (timeoutMs <= 0) {
		void operation.catch(() => {});
		controller.abort();
		throw new ForkInstallerError("timeout", "Update download timed out");
	}
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			operation,
			new Promise<never>((_, reject) => {
				timer = setTimeout(
					() => {
						reject(new ForkInstallerError("timeout", "Update download timed out"));
						controller.abort();
					},
					Math.max(0, timeoutMs),
				);
			}),
		]);
	} finally {
		clearTimeout(timer);
	}
}

export async function transferInstallerAsset(
	url: string,
	fetcher: InstallerFetch,
	consume: (chunk: Uint8Array) => Promise<void>,
	deadline = Date.now() + DOWNLOAD_TIMEOUT_MS,
): Promise<void> {
	const controller = new AbortController();
	const end = deadline;
	const readTimeout = () => Math.min(IDLE_TIMEOUT_MS, end - Date.now());
	let windowStart = Date.now();
	let windowBytes = 0;
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	try {
		if (Date.now() >= end) throw new ForkInstallerError("timeout", "Update download timed out");
		const response = await beforeDeadline(
			fetcher(url, { signal: controller.signal, redirect: "follow" }),
			controller,
			readTimeout(),
		);
		if (!response.ok || !response.body)
			throw new ForkInstallerError("network", `Update download returned HTTP ${response.status}`);
		reader = response.body.getReader();
		windowStart = Date.now();
		while (true) {
			const { done, value } = await beforeDeadline(reader.read(), controller, readTimeout());
			if (done) break;
			await beforeDeadline(consume(value), controller, end - Date.now());
			windowBytes += value.byteLength;
			const elapsed = Date.now() - windowStart;
			if (elapsed >= SPEED_WINDOW_MS) {
				if (windowBytes / (elapsed / 1000) < MIN_BYTES_PER_SECOND)
					throw new ForkInstallerError("timeout", "Update download remained too slow");
				windowStart = Date.now();
				windowBytes = 0;
			}
		}
	} catch (error) {
		if (error instanceof ForkInstallerError) throw error;
		throw new ForkInstallerError(
			controller.signal.aborted ? "timeout" : "network",
			controller.signal.aborted ? "Update download timed out" : "Update download connection failed",
		);
	} finally {
		controller.abort();
		void reader?.cancel().catch(() => {});
	}
}

export function installerDownloadSources(url: string, trustedDigest: boolean): string[] {
	const retry = `${url}?retry=${randomUUID()}`;
	return trustedDigest &&
		url.startsWith("https://github.com/caozisheng/oh-my-thinkrail/releases/download/")
		? [url, ...MIRRORS.map((prefix) => `${prefix}${url}`)]
		: [url, retry];
}

export function retryableTransfer(error: unknown): boolean {
	return error instanceof ForkInstallerError && ["network", "timeout"].includes(error.reason);
}
