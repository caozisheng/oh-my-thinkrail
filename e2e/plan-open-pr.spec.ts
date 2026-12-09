import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import type { OpenPrResult } from "@thinkrail/contracts";
import {
	createWorkspaceViaDialog,
	enterDefaultWorkspace,
	openFixtureProject,
	revealWorkbenchTool,
} from "./fixtures/app";
import { gitAs } from "./fixtures/git";

async function stubShipping(page: Page, outcomes: (OpenPrResult | "failure")[]) {
	const prompts: string[] = [];
	const submissions: Record<string, unknown>[] = [];
	await page.routeWebSocket(/\/ws(?:\?|$)/, (browser) => {
		const server = browser.connectToServer();
		const statuses = new Set<string>();
		browser.onMessage((message) => {
			const frame = JSON.parse(message.toString()) as {
				id: string;
				method?: string;
				params?: Record<string, unknown>;
			};
			if (frame.method === "workspace.branchStatus") statuses.add(frame.id);
			if (frame.method === "pr.open") {
				submissions.push(frame.params ?? {});
				const result = outcomes.shift();
				browser.send(
					JSON.stringify(
						result === "failure" || !result
							? { id: frame.id, ok: false, error: "fixture PR failure" }
							: { id: frame.id, ok: true, result },
					),
				);
				return;
			}
			if (frame.method === "session.prompt" || frame.method === "session.followUp") {
				prompts.push(String(frame.params?.text));
				browser.send(JSON.stringify({ id: frame.id, ok: true, result: {} }));
				return;
			}
			server.send(message);
		});
		server.onMessage((message) => {
			const frame = JSON.parse(message.toString()) as {
				id?: string;
				result?: Record<string, unknown>;
			};
			if (frame.id && statuses.delete(frame.id) && frame.result) frame.result.provider = "github";
			browser.send(JSON.stringify(frame));
		});
	});
	return { prompts, submissions };
}

async function openShippingPlan(page: Page) {
	await openFixtureProject(page);
	const workspace = await createWorkspaceViaDialog(page);
	await revealWorkbenchTool(page, "plan");
	await page.getByTestId("plan-rail-pane").getByTestId("todo-open-plan").click();
	await expect(page.getByTestId("plan-pane")).toBeVisible();
	return workspace;
}

test("Open PR auto-merge is opt-in, absent on drafts and survives PR/setup failures", async ({
	page,
}) => {
	const captured = await stubShipping(page, [
		"failure",
		{ action: "compare", dirtyFiles: 0, ghProblem: "missing" },
		{
			action: "created",
			dirtyFiles: 0,
			review: { kind: "pull-request", number: 203 },
			url: "https://github.com/fixture/repo/pull/203",
		},
	]);
	const workspace = await openShippingPlan(page);
	await page.getByTestId("plan-menu").click();
	await page.getByTestId("plan-open-draft-pr").click();
	await expect(page.getByTestId("open-pr-compose-dialog")).toBeVisible();
	await expect(page.getByTestId("open-pr-compose-auto-merge")).toHaveCount(0);
	await page.keyboard.press("Escape");
	await page.getByTestId("plan-open-pr").click();
	const toggle = page.getByTestId("open-pr-compose-auto-merge");
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	await toggle.click();
	await page.getByTestId("open-pr-compose-title").fill("Ship the confirmed implementation");
	await page.getByTestId("open-pr-compose-submit").click();
	await expect(page.getByText("Open PR failed").first()).toBeVisible();
	await expect(toggle).toHaveAttribute("aria-checked", "true");
	expect(captured.prompts).toEqual([]);
	await page.getByTestId("open-pr-compose-submit").click();
	await expect(page.getByTestId("open-pr-setup-dialog")).toBeVisible();
	expect(captured.prompts).toEqual([]);
	await page.getByTestId("open-pr-setup-retry").click();
	await expect.poll(() => captured.prompts.length).toBe(1);
	expect(captured.prompts[0]).toContain("/skill:shipping-a-pr ");
	expect(captured.prompts[0]).toContain("https://github.com/fixture/repo/pull/203");
	expect(captured.prompts[0]).toContain(workspace.branch);
	expect(captured.prompts[0]).toContain("automatically merge");
	expect(captured.submissions).toHaveLength(3);
	for (const submit of captured.submissions) {
		expect(submit.title).toBe("Ship the confirmed implementation");
		expect(submit).not.toHaveProperty("autoMerge");
	}
	await expect(page.getByTestId("open-pr-compose-dialog")).toBeHidden();
});

for (const outcome of ["ordinary", "compare", "pushed"] as const) {
	test(`Open PR ${outcome} does not start CI or merge work`, async ({ page }) => {
		const captured = await stubShipping(page, [
			outcome === "ordinary"
				? { action: "created", dirtyFiles: 0, review: { kind: "pull-request", number: 203 } }
				: { action: outcome, dirtyFiles: 0 },
		]);
		await openShippingPlan(page);
		await page.getByTestId("plan-open-pr").click();
		const toggle = page.getByTestId("open-pr-compose-auto-merge");
		await expect(toggle).toHaveAttribute("aria-checked", "false");
		if (outcome !== "ordinary") await toggle.click();
		await page.getByTestId("open-pr-compose-submit").click();
		await expect(page.getByTestId("open-pr-compose-dialog")).toBeHidden();
		if (outcome !== "ordinary") {
			await expect(
				page.getByTestId("shell").getByText("CI monitoring didn't start", { exact: true }),
			).toBeVisible();
			await expect(
				page
					.getByTestId("shell")
					.getByText("The branch was pushed, but no GitHub PR was confirmed.", { exact: false }),
			).toBeVisible();
		}
		expect(captured.prompts).toEqual([]);
	});
}

// The plan page's finish line, no agent and no GitHub: Open PR in the header opens the compose
// dialog (pr.preview prefills title + body) and submitting runs the deterministic host-side
// pr.open. One serial journey because `git remote add` writes the SHARED repo config of the
// lane's fixture repo (worktrees share remotes): first the no-origin error toast (compose stays
// open — edits survive a failure), then origin = a LOCAL bare repo — not a forge — so the honest
// outcome is `pushed` (toast; the bare ref moves to the worktree's HEAD; compose closes on
// success), and pressing again re-pushes new commits to the SAME branch (the anti-Codex
// invariant). gh never runs here (non-GitHub remote + the THINKRAIL_GH_OFFLINE seam); the
// created/updated/compare arms are pinned by unit tests (packages/server/src/pr/pr.test.ts).

test("Open PR: no origin errors, with origin pushes, re-press follows the same branch", async ({
	page,
}) => {
	await openFixtureProject(page);
	const workspace = await createWorkspaceViaDialog(page);

	await revealWorkbenchTool(page, "plan");
	await page.getByTestId("plan-rail-pane").getByTestId("todo-open-plan").click();
	const pane = page.getByTestId("plan-pane");
	await expect(pane).toBeVisible();
	const openPr = pane.getByTestId("plan-open-pr");
	await expect(openPr).toContainText("Open PR");
	const compose = page.getByTestId("open-pr-compose-dialog");
	const submit = page.getByTestId("open-pr-compose-submit");

	await openPr.click();
	await expect(compose).toBeVisible();
	await expect(page.getByTestId("open-pr-compose-title")).not.toHaveValue("");
	await submit.click();
	await expect(page.getByText("Open PR failed").first()).toBeVisible();
	await expect(page.getByText(/no 'origin' remote/i).first()).toBeVisible();
	await expect(compose).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(compose).not.toBeVisible();

	const bare = mkdtempSync(join(tmpdir(), "thinkrail-pr-origin-"));
	gitAs(bare, "init", "--bare");
	gitAs(workspace.worktreePath, "remote", "add", "origin", bare);
	writeFileSync(join(workspace.worktreePath, "flood.ts"), "export const wait = 1;\n");
	gitAs(workspace.worktreePath, "add", "--", "flood.ts");
	gitAs(workspace.worktreePath, "commit", "--no-verify", "-m", "fix(sender): handle FloodWait");
	const firstSha = gitAs(workspace.worktreePath, "rev-parse", "HEAD");
	const branch = gitAs(workspace.worktreePath, "rev-parse", "--abbrev-ref", "HEAD");

	await openPr.click();
	await expect(compose).toBeVisible();
	await submit.click();
	await expect(page.getByText("Branch pushed").first()).toBeVisible();
	await expect(compose).not.toBeVisible();
	expect(gitAs(bare, "rev-parse", `refs/heads/${branch}`)).toBe(firstSha);

	writeFileSync(join(workspace.worktreePath, "flood.ts"), "export const wait = 2;\n");
	gitAs(workspace.worktreePath, "add", "--", "flood.ts");
	gitAs(
		workspace.worktreePath,
		"commit",
		"--no-verify",
		"-m",
		"fix(sender): tune the FloodWait backoff",
	);
	const secondSha = gitAs(workspace.worktreePath, "rev-parse", "HEAD");

	await openPr.click();
	await expect(compose).toBeVisible();
	await submit.click();
	await expect
		.poll(() => gitAs(bare, "rev-parse", `refs/heads/${branch}`), { timeout: 10_000 })
		.toBe(secondSha);
});

// The Default workspace's cwd is the project's own checkout — its branch commonly IS the repo's base
// branch (see default-workspace.spec.ts: the fixture's Default workspace sits on "main" with no base
// chip shown at all). Open PR must never push straight to that shared branch — see pr/SPEC.md.
test("Open PR is disabled in the Default workspace, whose branch is its own base branch", async ({
	page,
}) => {
	await openFixtureProject(page);
	await enterDefaultWorkspace(page);
	await page.getByTestId("new-chat").first().click();
	await expect(page.getByTestId("chat-input")).toBeVisible();

	await revealWorkbenchTool(page, "plan");
	await page.getByTestId("plan-rail-pane").getByTestId("todo-open-plan").click();
	const pane = page.getByTestId("plan-pane");
	await expect(pane).toBeVisible();
	const openPr = pane.getByTestId("plan-open-pr");
	await expect(openPr).toBeDisabled();
	await openPr.hover({ force: true });
	await expect(page.getByRole("tooltip")).toContainText(/base branch/);
});
