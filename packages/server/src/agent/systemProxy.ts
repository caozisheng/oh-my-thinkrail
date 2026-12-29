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
	const systemProxy = system?.enabled ? proxyUrl(system.server) : undefined;
	const httpProxy = proxyUrl(environment.HTTP_PROXY ?? environment.http_proxy) ?? systemProxy;
	const httpsProxy = proxyUrl(environment.HTTPS_PROXY ?? environment.https_proxy) ?? systemProxy;
	const noProxy =
		environment.NO_PROXY ?? environment.no_proxy ?? system?.bypass?.replaceAll(";", ",");
	return {
		...(httpProxy && { httpProxy }),
		...(httpsProxy && { httpsProxy }),
		...(noProxy && { noProxy }),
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
	const bypass = settings.noProxy?.split(",").some((entry) => {
		const rule = entry.trim().toLowerCase();
		if (!rule) return false;
		if (rule === "*") return true;
		const host = url.hostname.toLowerCase();
		if (rule.includes("://")) {
			try {
				return new URL(rule).hostname.toLowerCase() === host;
			} catch {
				return false;
			}
		}
		const normalized = rule.replace(/^\*\./, ".");
		const domain = normalized.replace(/^\./, "");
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

type ProxyAgentConstructor = new (options: {
	httpProxy?: string;
	httpsProxy?: string;
	noProxy?: string;
}) => { close(): Promise<void> };

export async function createSystemProxyFetch(
	baseFetch: FetchFunction = globalThis.fetch,
	loadProxyAgent: () => Promise<ProxyAgentConstructor> = async () =>
		(await import("undici")).EnvHttpProxyAgent,
	systemSettings?: SystemProxySettings,
	environment: Record<string, string | undefined> = process.env,
): Promise<FetchFunction> {
	const system = systemSettings ?? (await readWindowsSystemProxySettings());
	const settings = resolveSystemProxySettings(system, environment);
	if (!settings.httpProxy && !settings.httpsProxy) return baseFetch;
	const Agent = await loadProxyAgent();
	const dispatcher = new Agent(settings);
	const proxyFetch: FetchFunction = Object.assign(
		(input: RequestInfo | URL, init?: RequestInit) =>
			baseFetch(input, { ...init, dispatcher } as RequestInit),
		{ preconnect: baseFetch.preconnect?.bind(baseFetch) },
	);
	return proxyFetch;
}
