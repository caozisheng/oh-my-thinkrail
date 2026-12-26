import { describe, expect, test } from "bun:test";
import type { ProviderStatus } from "@thinkrail/contracts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	matchesProviderQuery,
	ProviderRow,
	type ProviderRowActions,
	pairProviderRows,
} from "./ProviderRow";

function provider(
	id: string,
	name: string,
	flags: Pick<ProviderStatus, "canOAuth" | "canApiKey"> = {},
): ProviderStatus {
	return { id, name, configured: false, ...flags };
}

const googleUltra = provider("google-ai-ultra", "Google AI Ultra plan", { canOAuth: true });
const google = provider("google", "Google", { canApiKey: true });
const anthropic = provider("anthropic", "Anthropic", { canOAuth: true, canApiKey: true });
const cerebras = provider("cerebras", "Cerebras", { canApiKey: true });
const oauthOnly = provider("e2e-oauth", "E2E OAuth", { canOAuth: true });
const outsideOnly = provider("amazon-bedrock", "Amazon Bedrock");

describe("pairProviderRows", () => {
	test("pairs unconfigured google API key onto google-ai-ultra and omits standalone google", () => {
		const paired = pairProviderRows([
			anthropic,
			cerebras,
			oauthOnly,
			google,
			googleUltra,
			outsideOnly,
		]);
		expect(paired).toEqual([
			{ provider: anthropic },
			{ provider: cerebras },
			{ provider: oauthOnly },
			{ provider: googleUltra, apiKeyProvider: google },
			{ provider: outsideOnly },
		]);
	});

	test("keeps google-ai-ultra OAuth-only when google is already configured and omitted", () => {
		const paired = pairProviderRows([anthropic, googleUltra, cerebras]);
		expect(paired).toEqual([
			{ provider: anthropic },
			{ provider: googleUltra },
			{ provider: cerebras },
		]);
	});

	test("keeps standalone google API-key row when google-ai-ultra is already configured and omitted", () => {
		const paired = pairProviderRows([anthropic, google, cerebras]);
		expect(paired).toEqual([{ provider: anthropic }, { provider: google }, { provider: cerebras }]);
	});

	test("does not pair or hide google if google-ai-ultra natively reports canApiKey", () => {
		const nativeBoth = provider("google-ai-ultra", "Google AI Ultra plan", {
			canOAuth: true,
			canApiKey: true,
		});
		const paired = pairProviderRows([google, nativeBoth]);
		expect(paired).toEqual([{ provider: google }, { provider: nativeBoth }]);
	});
});

describe("matchesProviderQuery", () => {
	test("matches primary provider and paired apiKeyProvider by name or id", () => {
		const paired = { provider: googleUltra, apiKeyProvider: google };
		expect(matchesProviderQuery(paired, "")).toBe(true);
		expect(matchesProviderQuery(paired, "  ")).toBe(true);
		expect(matchesProviderQuery(paired, "Google")).toBe(true);
		expect(matchesProviderQuery(paired, "ultra")).toBe(true);
		expect(matchesProviderQuery(paired, "google-ai-ultra")).toBe(true);
		expect(matchesProviderQuery(paired, "anthropic")).toBe(false);

		const customPaired = {
			provider: provider("alpha-sub", "Alpha Plan", { canOAuth: true }),
			apiKeyProvider: provider("beta-key", "Beta Cloud", { canApiKey: true }),
		};
		expect(matchesProviderQuery(customPaired, "beta")).toBe(true);
		expect(matchesProviderQuery(customPaired, "beta-key")).toBe(true);
		expect(matchesProviderQuery(customPaired, "cloud")).toBe(true);
	});
});

describe("ProviderRow", () => {
	const noop = () => {};

	test("renders both Sign in (google-ai-ultra) and API key (google) buttons when paired", () => {
		const actions = {
			primary: { "data-setting-primary": "" },
			side: { "data-setting-button": "" },
		} as unknown as ProviderRowActions;
		const html = renderToStaticMarkup(
			createElement(ProviderRow, {
				provider: googleUltra,
				apiKeyProvider: google,
				busy: false,
				onSignIn: noop,
				onApiKey: noop,
				actions,
			}),
		);
		expect(html).toContain('data-testid="provider-signin-row"');
		expect(html).toContain('data-provider="google-ai-ultra"');
		expect(html).toContain("Google AI Ultra plan");
		expect(html).toMatch(
			/<button[^>]*data-testid="provider-signin"[^>]*data-provider="google-ai-ultra"[^>]*data-setting-primary=""/,
		);
		expect(html).toMatch(
			/<button[^>]*data-testid="provider-apikey"[^>]*data-provider="google"[^>]*data-setting-button=""/,
		);
	});

	test("omits API key button for unpaired OAuth-only rows", () => {
		const html = renderToStaticMarkup(
			createElement(ProviderRow, {
				provider: googleUltra,
				busy: false,
				onSignIn: noop,
				onApiKey: noop,
			}),
		);
		expect(html).toContain('data-testid="provider-signin"');
		expect(html).not.toContain('data-testid="provider-apikey"');
	});

	test("renders API key button with primary slot for standalone API-key rows", () => {
		const actions = {
			primary: { "data-setting-primary": "" },
			side: { "data-setting-button": "" },
		} as unknown as ProviderRowActions;
		const html = renderToStaticMarkup(
			createElement(ProviderRow, {
				provider: google,
				busy: false,
				onSignIn: noop,
				onApiKey: noop,
				actions,
			}),
		);
		expect(html).not.toContain('data-testid="provider-signin"');
		expect(html).toMatch(
			/<button[^>]*data-testid="provider-apikey"[^>]*data-provider="google"[^>]*data-setting-primary=""/,
		);
	});
});
