import { expect, test } from "bun:test";
import { createServer } from "node:http";
import {
	createSystemProxyFetch,
	getSystemProxyUrl,
	readWindowsSystemProxySettings,
	resolveSystemProxySettings,
} from "./systemProxy";

const system = {
	enabled: true,
	server: "127.0.0.1:7897",
	bypass: "<local>;127.*;*.internal.test;api*service.test",
};

test("protocol-specific Windows proxies and bypass wildcards", () => {
	const settings = resolveSystemProxySettings(
		{ ...system, server: "http=127.0.0.1:7897;https=https://127.0.0.1:7898;socks=127.0.0.1:7899" },
		{},
	);
	expect(settings.httpProxy).toBe("http://127.0.0.1:7897");
	expect(settings.httpsProxy).toBe("https://127.0.0.1:7898");
	for (const host of [
		"localhost",
		"intranet",
		"127.0.0.1",
		"a.internal.test",
		"API-west-service.test",
	]) {
		expect(getSystemProxyUrl(`http://${host}`, settings)).toBeUndefined();
	}
	for (const host of ["internal.test", "notinternal.test", "api.example.test"]) {
		expect(getSystemProxyUrl(`http://${host}`, settings)).toBe(settings.httpProxy);
	}
	expect(resolveSystemProxySettings({ enabled: true, server: "http=localhost:8000" }, {})).toEqual({
		httpProxy: "http://localhost:8000",
	});
});

test("explicit environment wins per protocol, including empty and invalid values", () => {
	expect(
		resolveSystemProxySettings(system, { HTTPS_PROXY: "http://localhost:8080", NO_PROXY: "" }),
	).toEqual({
		httpProxy: "http://127.0.0.1:7897",
		httpsProxy: "http://localhost:8080",
		noProxy: "",
	});
	expect(
		resolveSystemProxySettings(system, {
			HTTP_PROXY: "",
			http_proxy: "http://ignored:1",
			HTTPS_PROXY: "invalid value",
			NO_PROXY: "localhost",
		}),
	).toEqual({ noProxy: "localhost" });
	expect(
		resolveSystemProxySettings(undefined, {
			all_proxy: "localhost:8081",
			https_proxy: "localhost:8082",
			no_proxy: ".example.test:443",
		}),
	).toEqual({
		httpProxy: "http://localhost:8081",
		httpsProxy: "http://localhost:8082",
		noProxy: ".example.test:443",
	});
	const settings = resolveSystemProxySettings(system, { NO_PROXY: ".example.test:443" });
	expect(getSystemProxyUrl("https://api.example.test", settings)).toBeUndefined();
	expect(getSystemProxyUrl("http://api.example.test", settings)).toBe(settings.httpProxy);
	expect(getSystemProxyUrl("http://localhost", settings)).toBe(settings.httpProxy);
});

test("disabled and invalid system settings are ignored", () => {
	expect(resolveSystemProxySettings({ ...system, enabled: false }, {})).toEqual({});
	expect(resolveSystemProxySettings({ enabled: true, server: "not a url" }, {})).toEqual({});
});

test("registry fixtures work on any host; Linux never reads the registry or adapts fetch", async () => {
	const values: Record<string, string> = {
		ProxyEnable: "0x1",
		ProxyServer: system.server,
		ProxyOverride: system.bypass,
	};
	const queried: string[] = [];
	const reader = async (name: string) => {
		queried.push(name);
		return values[name];
	};
	expect(await readWindowsSystemProxySettings(reader, "linux")).toBeUndefined();
	expect(queried).toEqual([]);
	expect(await readWindowsSystemProxySettings(reader, "win32")).toEqual(system);
	expect(queried).toEqual(["ProxyEnable", "ProxyServer", "ProxyOverride"]);
	expect(
		await createSystemProxyFetch(fetch, system, { HTTP_PROXY: "localhost:8000" }, "linux"),
	).toBe(fetch);
});

test("native Bun fetch routes through a real local forwarding proxy and bypasses it", async () => {
	const originRequests: string[] = [];
	const origin = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		fetch(request) {
			originRequests.push(new URL(request.url).pathname);
			return new Response("local origin");
		},
	});
	const forwarded: string[] = [];
	const proxy = createServer((request, response) => {
		const target = request.url;
		if (!target || new URL(target).origin !== origin.url.origin) {
			response.writeHead(400).end();
			return;
		}
		forwarded.push(target);
		void fetch(target, { proxy: "" })
			.then(async (result) => {
				response.writeHead(result.status);
				response.end(await result.text());
			})
			.catch(() => response.writeHead(502).end());
	});
	try {
		await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
		const address = proxy.address();
		if (!address || typeof address === "string") throw new Error("missing local proxy address");
		const registrySettings = { enabled: true, server: `127.0.0.1:${address.port}` };
		const routed = await createSystemProxyFetch(fetch, registrySettings, {}, "win32");
		expect(await (await routed(new URL("/routed", origin.url))).text()).toBe("local origin");
		const bypassed = await createSystemProxyFetch(
			fetch,
			{ ...registrySettings, bypass: "127.*" },
			{},
			"win32",
		);
		expect(await (await bypassed(new Request(new URL("/bypassed", origin.url)))).text()).toBe(
			"local origin",
		);
		const environmentBypassed = await createSystemProxyFetch(
			fetch,
			registrySettings,
			{ NO_PROXY: "127.0.0.1" },
			"win32",
		);
		expect(await (await environmentBypassed(new URL("/environment", origin.url))).text()).toBe(
			"local origin",
		);
		expect(await (await routed(new URL("/explicit", origin.url), { proxy: "" })).text()).toBe(
			"local origin",
		);
		expect(forwarded).toEqual([new URL("/routed", origin.url).href]);
		expect(originRequests).toEqual(["/routed", "/bypassed", "/environment", "/explicit"]);
	} finally {
		proxy.closeAllConnections();
		await new Promise<void>((resolve, reject) =>
			proxy.close((error) =>
				error && (!("code" in error) || error.code !== "ERR_SERVER_NOT_RUNNING")
					? reject(error)
					: resolve(),
			),
		);
		await origin.stop(true);
	}
});
