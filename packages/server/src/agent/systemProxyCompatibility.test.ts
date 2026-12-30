import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";

test.skip("Pi native re-registration cannot preserve an effective configured provider", async () => {
	const fixtures = resolve("node_modules/.cache/proxy-tests");
	mkdirSync(fixtures, { recursive: true });
	const directory = mkdtempSync(resolve(fixtures, "proxy-composition-"));
	const modelsPath = resolve(directory, "models.json");
	writeFileSync(
		modelsPath,
		JSON.stringify({
			providers: {
				"proxy-fixture": {
					api: "openai-completions",
					apiKey: "synthetic-key",
					baseUrl: "http://127.0.0.1:1/config",
					models: [{ id: "fixture" }],
				},
			},
		}),
	);
	const runtime = await ModelRuntime.create({
		modelsPath,
		credentials: new InMemoryCredentialStore(),
		allowModelNetwork: false,
		refreshOnCreate: false,
	});
	try {
		runtime.registerProvider("proxy-fixture", {
			api: "openai-completions",
			baseUrl: "http://127.0.0.1:1/extension",
			models: [
				{
					id: "fixture",
					name: "Fixture",
					input: ["text"],
					reasoning: false,
					contextWindow: 1000,
					maxTokens: 100,
					cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
					headers: { "x-model-fixture": "required" },
				},
			],
		});
		const model = runtime.getModel("proxy-fixture", "fixture");
		if (!model) throw new Error("missing fixture model");
		expect(model.baseUrl).toBe("http://127.0.0.1:1/extension");
		expect((await runtime.getAuth(model))?.auth.headers?.["x-model-fixture"]).toBe("required");
		const effective = runtime.getProvider("proxy-fixture");
		if (!effective) throw new Error("missing fixture provider");
		runtime.registerNativeProvider(effective);
		expect(runtime.getRegisteredProviderConfig("proxy-fixture")).toBeUndefined();
		const recomposed = runtime.getModel("proxy-fixture", "fixture");
		if (!recomposed) throw new Error("missing recomposed model");
		expect(recomposed.baseUrl).toBe("http://127.0.0.1:1/config");
		expect((await runtime.getAuth(recomposed))?.auth.headers?.["x-model-fixture"]).toBeUndefined();
	} finally {
		await runtime.dispose();
		rmSync(directory, { recursive: true, force: true });
	}
});
