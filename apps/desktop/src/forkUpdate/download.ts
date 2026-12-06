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
const TOTAL_TIMEOUT_MS = 15 * 60 * 1000;

async function beforeDeadline<T>(
	operation: Promise<T>,
	controller: AbortController,
	timeoutMs: number,
): Promise<T> {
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
): Promise<void> {
	const controller = new AbortController();
	const end = Date.now() + TOTAL_TIMEOUT_MS;
	const readTimeout = () => Math.min(IDLE_TIMEOUT_MS, end - Date.now());
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	try {
		const response = await beforeDeadline(
			fetcher(url, { signal: controller.signal, redirect: "follow" }),
			controller,
			readTimeout(),
		);
		if (!response.ok || !response.body)
			throw new ForkInstallerError("network", `Update download returned HTTP ${response.status}`);
		reader = response.body.getReader();
		while (true) {
			const { done, value } = await beforeDeadline(reader.read(), controller, readTimeout());
			if (done) break;
			await beforeDeadline(consume(value), controller, end - Date.now());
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
		? [url, retry, ...MIRRORS.map((prefix) => `${prefix}${url}`)]
		: [url, retry];
}

export function retryableTransfer(error: unknown): boolean {
	return error instanceof ForkInstallerError && ["network", "timeout"].includes(error.reason);
}
