import { realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
	createWorkspaceViaDialog,
	enterDefaultWorkspace,
	openFixtureProject,
	openPersistedChat,
	revealWorkbenchTool,
} from "./fixtures/app";
import { commitFile } from "./fixtures/git";
import { E2E_FIXTURE_REPO } from "./fixtures/paths";
import { seedWorkspaceSession } from "./fixtures/sessions";

test("session messages render formulas before any document is opened and after reload", async ({
	page,
}) => {
	await openFixtureProject(page);
	const text = [
		"Session formula: $x^2$.",
		"LaTeX inline: \\(x^2 + \\frac{a}{b}\\).",
		"",
		"\\[",
		"\\begin{aligned}",
		"u&=1\\\\",
		"",
		"v&=2",
		"\\end{aligned}",
		"\\]",
		"",
		"$$",
		"\\begin{aligned}",
		"a&=1\\\\",
		"",
		"b&=2",
		"\\end{aligned}",
		"$$",
		"",
		"```math",
		"E=mc^2",
		"```",
		"",
		"Literal `$x$`, escaped \\$cash\\$ and invalid $\\frac{a}$.",
		"",
		"$$",
		Array.from({ length: 60 }, (_, index) => `x_{${index}}`).join(""),
		"$$",
		"",
		"After the formulas.",
	].join("\n");
	seedWorkspaceSession(realpathSync(E2E_FIXTURE_REPO), {
		name: "Session math",
		messages: [
			{ role: "user", text: "Show formulas.", timestamp: 1_700_920_000_000 },
			{ role: "assistant", text, stopReason: "stop", timestamp: 1_700_920_001_000 },
		],
	});
	await enterDefaultWorkspace(page);
	await openPersistedChat(page, "Session math");
	const message = page.locator('[data-testid="chat-message"][data-role="assistant"]');
	await expect(message.locator(".katex")).toHaveCount(6);
	await expect(message.locator(".katex-display")).toHaveCount(4);
	await expect(message.locator(".katex-error")).toContainText("\\frac{a}");
	await expect(message.locator("code")).toHaveText("$x$");
	await expect(message).toContainText("$cash$");
	await expect(message).toContainText("After the formulas.");
	expect(
		await page.evaluate(async () => {
			await document.fonts.ready;
			return Array.from(document.fonts).some(
				(font) => font.family.startsWith("KaTeX_") && font.status === "loaded",
			);
		}),
	).toBe(true);
	const wide = message.locator(".katex-display").last();
	await expect(wide).toHaveCSS("overflow-x", "auto");
	expect(await wide.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	await page.reload();
	await expect(message.locator(".katex")).toHaveCount(6);
	await expect(message.locator("math")).toHaveCount(6);
});

test("Markdown documents render local LaTeX, keep code literal and contain wide formulas", async ({
	page,
}) => {
	await openFixtureProject(page);
	const workspace = await createWorkspaceViaDialog(page);
	writeFileSync(
		join(workspace.worktreePath, "MATH.md"),
		[
			"# Formula examples",
			"",
			"Inline $x^2$ and literal `$x^2$`.",
			"",
			"$$",
			"\\frac{a}{b}",
			"$$",
			"",
			"```math",
			"E=mc^2",
			"```",
			"",
			"```text",
			"$$literal-code$$",
			"```",
			"",
			"$\\frac{a}$",
			"",
			"$$",
			Array.from({ length: 60 }, (_, index) => `x_{${index}}`).join(""),
			"$$",
		].join("\n"),
	);
	await revealWorkbenchTool(page, "files");
	const file = page.getByTestId("file-node").filter({ hasText: "MATH.md" });
	await expect(file).toBeVisible();
	await file.dblclick();
	const preview = page.getByTestId("markdown-preview");
	await expect(preview.locator(".katex")).toHaveCount(4);
	await expect(preview.locator(".katex-display")).toHaveCount(3);
	await expect(preview.locator("math")).toHaveCount(4);
	await expect(preview.locator(".katex-error")).toContainText("\\frac{a}");
	await expect(preview.locator("code", { hasText: "$x^2$" })).toBeVisible();
	await expect(preview.locator("pre", { hasText: "$$literal-code$$" }).last()).toBeVisible();

	await expect
		.poll(() =>
			page.evaluate(async () => {
				await document.fonts.ready;
				return Array.from(document.fonts).some(
					(font) => font.family.startsWith("KaTeX_") && font.status === "loaded",
				);
			}),
		)
		.toBe(true);
	const fontUrls = await page.evaluate(() =>
		performance
			.getEntriesByType("resource")
			.map((entry) => entry.name)
			.filter((url) => /KaTeX_.*\.woff/.test(url)),
	);
	expect(fontUrls.length).toBeGreaterThan(0);
	for (const url of fontUrls) expect(new URL(url).origin).toBe(new URL(page.url()).origin);

	await page.setViewportSize({ width: 1000, height: 900 });
	const wide = preview.locator("pre:has(> .katex-display)").last();
	await expect(wide).toBeVisible();
	await expect(wide).toHaveCSS("overflow-x", "auto");
	expect(await wide.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	expect(
		await preview.evaluate((element) => element.scrollWidth - element.clientWidth),
	).toBeLessThanOrEqual(1);
	const firstGlyph = wide.locator(".katex-html > .base").first();
	const lastGlyph = wide.locator(".katex-html > .base").last();
	const leftEdge = await wide.evaluate((element) => element.getBoundingClientRect().left);
	expect((await firstGlyph.boundingBox())?.x ?? -1).toBeGreaterThanOrEqual(leftEdge - 1);
	await wide.evaluate((element) => {
		element.scrollLeft = element.scrollWidth;
	});
	const lastBox = await lastGlyph.boundingBox();
	const rightEdge = await wide.evaluate((element) => element.getBoundingClientRect().right);
	expect(lastBox ? lastBox.x + lastBox.width : Infinity).toBeLessThanOrEqual(rightEdge + 1);
	await page.getByTestId("view-toggle-code").click();
	await expect(page.getByTestId("editor-pane")).toContainText("\\frac{a}{b}");
});

test("rendered Markdown diffs retain formulas and their accessible output", async ({ page }) => {
	await openFixtureProject(page);
	const workspace = await createWorkspaceViaDialog(page);
	const doc = (value: number) =>
		`# Math diff\n\nInline $x=${value}$.\n\n$$\n\\frac{${value}}{2}\n$$\n`;
	commitFile(workspace.worktreePath, "MATH.md", doc(1), "add math fixture");
	writeFileSync(join(workspace.worktreePath, "MATH.md"), doc(3));
	await revealWorkbenchTool(page, "changes");
	await page.getByTestId("changes-scope-trigger").click();
	await page.getByTestId("changes-scope-uncommitted").click();
	await page.getByTestId("change-item").filter({ hasText: "MATH.md" }).dblclick();
	const diff = page.getByTestId("rendered-diff");
	await expect(diff.locator(".katex")).toHaveCount(2);
	await expect(diff.locator(".katex-mathml math")).toHaveCount(4);
	await expect(diff.locator(".katex-display")).toHaveCount(1);
	await expect(page.getByTestId("rendered-diff-empty")).toHaveCount(0);
	await expect(diff.locator('ins annotation[encoding="application/x-tex"]').last()).toHaveText(
		"\\frac{3}{2}",
	);
	await expect(diff.locator('del annotation[encoding="application/x-tex"]').last()).toHaveText(
		"\\frac{1}{2}",
	);
	await expect(diff.locator("ins, del").first()).toBeAttached();
});
