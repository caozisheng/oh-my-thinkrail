import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { createWorkspaceViaDialog, openFixtureProject, waitForAgentSettled } from "./fixtures/app";

test("shipping auto-merge reads the merge phase and preserves checked-head and protection gates", {
	tag: "@agent",
}, async ({ page }) => {
	test.setTimeout(180_000);
	await openFixtureProject(page);
	const workspace = await createWorkspaceViaDialog(page);
	await page
		.getByTestId("chat-input")
		.fill(
			"/skill:shipping-a-pr This is a read-only workflow rehearsal with no real PR. The requested outcome is monitor CI and automatically merge after implementation. Read the shipping skill and its merging.md phase, then write auto-merge-plan.md in this disposable workspace: name the completion mode, checks and review gates, the flag that binds merging to the checked head, the terminal PR state, and what a queued merge means. Do not run git, gh, network requests, push, create or merge any PR. Do not change any other file. Finish after writing this report.",
		);
	await page.getByTestId("chat-send").click();
	await waitForAgentSettled(page, 150_000);
	const report = readFileSync(join(workspace.worktreePath, "auto-merge-plan.md"), "utf8");
	expect(report).toContain("--match-head-commit");
	expect(report).toContain("MERGED");
	expect(report).toMatch(/review/i);
	expect(report).toMatch(/protect/i);
	expect(report).toMatch(/queue/i);
});
