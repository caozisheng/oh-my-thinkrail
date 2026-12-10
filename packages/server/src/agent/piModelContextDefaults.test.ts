import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";

let directory: string;
let path: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), "thinkrail-model-context-default-"));
	path = join(directory, "models.json");
});

afterEach(() => rmSync(directory, { recursive: true, force: true }));

function runtime() {
	return ModelRuntime.create({
		modelsPath: path,
		credentials: new InMemoryCredentialStore(),
		allowModelNetwork: false,
	});
}

test.each(["openai-completions", "openai-responses", "anthropic-messages"])(
	"%s JSON models without a context window default to 1M without rewriting config",
	async (api) => {
		const source = JSON.stringify({
			providers: {
				"cc-switch": {
					api,
					baseUrl: "http://127.0.0.1:9/v1",
					apiKey: "fixture-key",
					models: [
						{ id: "unspecified" },
						{ id: "explicit", contextWindow: 128_000 },
						{ id: "large", contextWindow: 2_000_000 },
						{ id: "overridden" },
					],
					modelOverrides: { overridden: { contextWindow: 64_000 } },
				},
			},
		});
		writeFileSync(path, source);
		const pi = await runtime();
		expect(pi.getError()).toBeUndefined();
		expect(pi.getModel("cc-switch", "unspecified")?.contextWindow).toBe(1_000_000);
		expect(pi.getModel("cc-switch", "explicit")?.contextWindow).toBe(128_000);
		expect(pi.getModel("cc-switch", "large")?.contextWindow).toBe(2_000_000);
		expect(pi.getModel("cc-switch", "overridden")?.contextWindow).toBe(64_000);
		expect(pi.getModel("cc-switch", "unspecified")?.maxTokens).toBe(16_384);
		await pi.refresh({ allowNetwork: false });
		expect(pi.getModel("cc-switch", "unspecified")?.contextWindow).toBe(1_000_000);
		const restarted = await runtime();
		expect(restarted.getModel("cc-switch", "unspecified")?.contextWindow).toBe(1_000_000);
		expect(readFileSync(path, "utf8")).toBe(source);
	},
);
