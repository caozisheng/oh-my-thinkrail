import { spawn } from "node:child_process";
import { platform } from "node:os";

type FetchFunction = typeof globalThis.fetch;

export interface SystemProxySettings {
	enabled: boolean;
	server: string;
	bypass?: string;
}

export interface ResolvedProxySettings {
	httpProxy?: string;
	httpsProxy?: string;
	noProxy?: string;
	windowsBypass?: string;
}

export type RegistryValueReader = (name: string) => Promise<string | undefined>;

function proxyUrl(value: string | undefined): string | undefined {
	if (!value?.trim()) return undefined;
	const input = value.trim();
	try {
		const url = new URL(input.includes("://") ? input : `http://${input}`);
		if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return undefined;
		return url.toString().replace(/\/$/, "");
	} catch {
		return undefined;
	}
}

export function resolveSystemProxySettings(
	system: SystemProxySettings | undefined,
	environment: Record<string, string | undefined>,
): ResolvedProxySettings {
	const server = system?.enabled ? system.server : undefined;
	const servers = new Map(
		server?.includes("=")
			? server.split(";").map((entry) => {
					const separator = entry.indexOf("=");
					return [
						entry.slice(0, separator).trim().toLowerCase(),
						entry.slice(separator + 1).trim(),
					];
				})
			: [],
	);
	const httpEnvironment = environment.HTTP_PROXY ?? environment.http_proxy;
	const httpsEnvironment = environment.HTTPS_PROXY ?? environment.https_proxy;
	const allEnvironment = environment.ALL_PROXY ?? environment.all_proxy;
	const httpProxy = proxyUrl(
		httpEnvironment ?? allEnvironment ?? servers.get("http") ?? (servers.size ? undefined : server),
	);
	const httpsProxy = proxyUrl(
		httpsEnvironment ??
			allEnvironment ??
			servers.get("https") ??
			(servers.size ? undefined : server),
	);
	const noProxy = environment.NO_PROXY ?? environment.no_proxy;
	return {
		...(httpProxy && { httpProxy }),
		...(httpsProxy && { httpsProxy }),
		...(noProxy !== undefined
			? { noProxy }
			: system?.enabled && system.bypass
				? { windowsBypass: system.bypass }
				: {}),
	};
}

export function getSystemProxyUrl(
	target: string | URL,
	settings: ResolvedProxySettings,
): string | undefined {
	let url: URL;
	try {
		url = target instanceof URL ? target : new URL(target);
	} catch {
		return undefined;
	}
	const host = url.hostname.toLowerCase();
	const bypass =
		settings.windowsBypass?.split(";").some((entry) => {
			const rule = entry.trim().toLowerCase();
			if (!rule) return false;
			if (rule === "<local>") return !host.includes(".") && !host.includes(":");
			const pattern = rule
				.split("*")
				.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
				.join(".*");
			return new RegExp(`^${pattern}$`, "i").test(host);
		}) ??
		settings.noProxy?.split(",").some((entry) => {
			let rule = entry.trim().toLowerCase();
			if (!rule) return false;
			if (rule === "*") return true;
			if (rule.includes("://")) {
				try {
					rule = new URL(rule).host;
				} catch {
					return false;
				}
			}
			const match = rule.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
			if (!match?.[1]) return false;
			if (match[2] && match[2] !== (url.port || (url.protocol === "https:" ? "443" : "80")))
				return false;
			const domain = match[1].replace(/^\*?\./, "");
			return host === domain || host.endsWith(`.${domain}`);
		});
	if (bypass) return undefined;
	return url.protocol === "https:"
		? settings.httpsProxy
		: url.protocol === "http:"
			? settings.httpProxy
			: undefined;
}

async function readRegistryValue(name: string): Promise<string | undefined> {
	return await new Promise((resolve) => {
		const child = spawn(
			"reg.exe",
			[
				"query",
				"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
				"/v",
				name,
			],
			{ windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
		);
		let output = "";
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => (output += chunk));
		child.on("error", () => resolve(undefined));
		child.on("close", (code) => {
			if (code !== 0) return resolve(undefined);
			const match = output.match(new RegExp(`\\b${name}\\s+REG_(?:DWORD|SZ)\\s+(.+)`, "i"));
			resolve(match?.[1]?.trim());
		});
	});
}

export async function readWindowsSystemProxySettings(
	reader: RegistryValueReader = readRegistryValue,
	os: NodeJS.Platform = platform(),
): Promise<SystemProxySettings | undefined> {
	if (os !== "win32") return undefined;
	const [enabled, server, bypass] = await Promise.all([
		reader("ProxyEnable"),
		reader("ProxyServer"),
		reader("ProxyOverride"),
	]);
	if (!server) return undefined;
	return {
		enabled: enabled?.trim() === "0x1" || enabled?.trim() === "1",
		server,
		...(bypass ? { bypass } : {}),
	};
}

export async function createSystemProxyFetch(
	baseFetch: FetchFunction = globalThis.fetch,
	systemSettings?: SystemProxySettings,
	environment: Record<string, string | undefined> = process.env,
	os: NodeJS.Platform = platform(),
): Promise<FetchFunction> {
	if (os !== "win32") return baseFetch;
	const system = systemSettings ?? (await readWindowsSystemProxySettings());
	const settings = resolveSystemProxySettings(system, environment);
	if (!settings.httpProxy && !settings.httpsProxy) return baseFetch;
	return Object.assign(
		(input: RequestInfo | URL, init?: BunFetchRequestInit) =>
			baseFetch(input, {
				...init,
				proxy:
					init?.proxy ??
					getSystemProxyUrl(input instanceof Request ? input.url : input, settings) ??
					"",
			}),
		{ preconnect: baseFetch.preconnect.bind(baseFetch) },
	);
}
