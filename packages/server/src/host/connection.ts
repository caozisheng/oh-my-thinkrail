import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import type { ConnectionStatus } from "@thinkrail/contracts";
import { runBounded } from "../subprocess";

export function isLoopbackHost(host: string): boolean {
	return host === "localhost" || host === "::1" || (isIP(host) === 4 && host.startsWith("127."));
}

export function connectionHost(host: string, enabled: boolean): string {
	return enabled ? "0.0.0.0" : isLoopbackHost(host) ? host : "127.0.0.1";
}

function addressUrl(address: string, port: number): string {
	return `http://${address}:${port}`;
}

export function localConnectionUrls(
	port: number,
	host: string,
	interfaces = networkInterfaces(),
): string[] {
	const addresses = Object.values(interfaces).flatMap((entries) =>
		(entries ?? [])
			.filter((entry) => !entry.internal && entry.family === "IPv4")
			.map((entry) => entry.address),
	);
	return [...new Set(addresses)]
		.filter((address) => host === "0.0.0.0" || host === "::" || address === host)
		.sort()
		.map((address) => addressUrl(address, port));
}

export function tailscaleConnection(status: unknown, port: number): ConnectionStatus["tailscale"] {
	if (!status || typeof status !== "object") return { state: "error", urls: [] };
	const state = Reflect.get(status, "BackendState");
	const self = Reflect.get(status, "Self");
	if (
		state !== "Running" ||
		!self ||
		typeof self !== "object" ||
		Reflect.get(self, "Online") === false
	) {
		return { state: "offline", urls: [] };
	}
	const ips: unknown = Reflect.get(self, "TailscaleIPs");
	const urls = Array.isArray(ips)
		? ips
				.filter((ip): ip is string => typeof ip === "string" && isIP(ip) === 4)
				.map((ip) => addressUrl(ip, port))
		: [];
	const rawName: unknown = Reflect.get(self, "DNSName");
	const name = typeof rawName === "string" ? rawName.replace(/\.$/, "") : "";
	if (
		name.length <= 253 &&
		name.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
		name.includes(".")
	) {
		urls.push(addressUrl(name, port));
	}
	return { state: "online", urls: [...new Set(urls)] };
}

export async function discoverTailscale(port: number): Promise<ConnectionStatus["tailscale"]> {
	const executable =
		Bun.which("tailscale") ??
		(process.platform === "win32"
			? Bun.which(
					join(process.env.ProgramFiles ?? "C:\\Program Files", "Tailscale", "tailscale.exe"),
				)
			: process.platform === "darwin"
				? Bun.which("/Applications/Tailscale.app/Contents/MacOS/Tailscale")
				: null);
	if (!executable) return { state: "unavailable", urls: [] };
	const result = await runBounded([executable, "status", "--json"], { timeoutMs: 3000 });
	try {
		return tailscaleConnection(JSON.parse(result.out), port);
	} catch {
		return { state: "error", urls: [] };
	}
}
