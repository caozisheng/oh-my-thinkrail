import { expect, test } from "bun:test";
import {
	getSystemProxyUrl,
	createSystemProxyFetch,
	readWindowsSystemProxySettings,
	resolveSystemProxySettings,
} from "./systemProxy";

test("proxy fetch retains the provided fetch API and leaves it unchanged without a system proxy", async () => {
	const baseFetch = Object.assign(
		async () => new Response("ok"),
		{ preconnect: async () => {} },
	);
	const proxyFetch = await createSystemProxyFetch(baseFetch, async () => class {
		constructor(_options: { httpProxy?: string; httpsProxy?: string; noProxy?: string }) {}
		async close() {}
	});
	expect(proxyFetch).toBeFunction();
	expect((await proxyFetch("https://example.test")).status).toBe(200);
});

test("system proxy settings are used when explicit proxy environment is absent", () => {
	expect(
		resolveSystemProxySettings(
			{ enabled: true, server: "127.0.0.1:7897", bypass: "localhost;127.*" },
			{},
		),
	).toEqual({
		httpProxy: "http://127.0.0.1:7897",
		httpsProxy: "http://127.0.0.1:7897",
		noProxy: "localhost,127.*",
	});
});

test("explicit proxy environment variables take precedence over the system proxy", () => {
	expect(
		resolveSystemProxySettings(
			{ enabled: true, server: "127.0.0.1:7897" },
			{ HTTPS_PROXY: "http://127.0.0.1:8080", NO_PROXY: "localhost" },
		),
	).toEqual({
		httpProxy: "http://127.0.0.1:7897",
		httpsProxy: "http://127.0.0.1:8080",
		noProxy: "localhost",
	});
});

test("disabled or invalid system proxy settings do not change network behavior", () => {
	expect(resolveSystemProxySettings({ enabled: false, server: "127.0.0.1:7897" }, {})).toEqual({});
	expect(resolveSystemProxySettings({ enabled: true, server: "not a url" }, {})).toEqual({});
});

test("Windows registry settings are read from the user proxy keys", async () => {
	const values: Record<string, string> = {
		ProxyEnable: "0x1",
		ProxyServer: "127.0.0.1:7897",
		ProxyOverride: "localhost;*.internal.test",
	};
	const queried: string[] = [];
	const settings = await readWindowsSystemProxySettings(async (name) => {
		queried.push(name);
		return values[name];
	});
	expect(settings).toEqual({
		enabled: true,
		server: "127.0.0.1:7897",
		bypass: "localhost;*.internal.test",
	});
	expect(queried).toEqual(["ProxyEnable", "ProxyServer", "ProxyOverride"]);
});

test("proxy URL lookup resolves by request protocol and respects no-proxy entries", () => {
	const settings = {
		httpProxy: "http://127.0.0.1:7897",
		httpsProxy: "http://127.0.0.1:7898",
		noProxy: "localhost,.internal.test",
	};
	expect(getSystemProxyUrl("https://generativelanguage.googleapis.com", settings)).toBe("http://127.0.0.1:7898");
	expect(getSystemProxyUrl("http://api.example.com", settings)).toBe("http://127.0.0.1:7897");
	expect(getSystemProxyUrl("http://localhost:3000", settings)).toBeUndefined();
	expect(getSystemProxyUrl("https://api.internal.test", settings)).toBeUndefined();
});
