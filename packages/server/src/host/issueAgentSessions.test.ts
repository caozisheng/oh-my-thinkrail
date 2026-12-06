import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IssuesService } from "../issues";
import { createIssueAgentSessionHost } from "./issueAgentSessions";
import { createIssueSessionStore } from "./issueSessions";
import { encodeIssueToolReference, mapIssueToolReferences } from "./issueToolReferences";

const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test("Issue adapter decodes tool references before every repository action and preserves frozen text", async () => {
	const root = mkdtempSync(join(tmpdir(), "issue-agent-references-"));
	roots.push(root);
	const store = createIssueSessionStore(root);
	const projectId: string = randomUUID();
	const workspaceId: string = randomUUID();
	const otherId: string = randomUUID();
	const branch = `issue-7-${randomUUID()}`;
	const reference = {
		provider: "github" as const,
		instanceUrl: "https://github.com",
		projectId: "42",
		number: 7,
	};
	await store.bind({
		sessionId: "session",
		projectId,
		workspaceId,
		reference,
		stage: "implementation",
		locale: "en",
	});
	const remote = {
		project: async () => ({ id: 42, pathWithNamespace: "octo/app" }),
		issue: async () => ({
			iid: 7,
			title: "Task",
			description: "Details",
			state: "opened",
			labels: [],
			updatedAt: "now",
		}),
		notes: async () => [],
	};
	const service = { restore: async () => {}, remoteFor: () => remote } as unknown as IssuesService;
	const calls: unknown[][] = [];
	const questions = { questions: [{ question: "Continue?", preview: `Project: ${projectId}` }] };
	let joined = false;
	const host = createIssueAgentSessionHost({
		service: async () => service,
		store: () => store,
		project: () => ({ path: "/repo" }),
		workspace: () => ({ projectId, worktreePath: "/repo/work" }),
		status: async () => "idle",
		start: async () => {},
		locale: () => "en",
		repositories: async () => [
			{ projectId, workspaceId, name: "Primary", path: "/repo/work", role: "primary" },
			{
				projectId: otherId,
				workspaceId,
				name: "Other",
				path: "/other",
				role: joined ? "associated" : "reference",
			},
		],
		join: async (_target, id) => {
			calls.push(["join", id]);
			joined = true;
		},
		prepareConfirmation: async (session, input) => {
			calls.push(["prepare", session, input]);
			return { participating: [{ projectId, worktreeId: workspaceId, branch }], questions };
		},
		runOperation: async (session, input) => {
			calls.push(["run", session, input]);
			return { projectId };
		},
		executeConfirmation: async (...args) => {
			calls.push(["execute", ...args]);
			return { projectId };
		},
		readPipelineLogs: async (session, input) => {
			calls.push(["logs", session, input]);
			return { projectId, trace: projectId };
		},
	});
	const prompt = await host.context("session");
	expect(prompt).toContain(`"projectId":"${encodeIssueToolReference(projectId)}"`);
	expect(prompt).toContain(`"workspaceId":"${encodeIssueToolReference(workspaceId)}"`);
	expect(prompt).toContain("opaque Issue-tool references");
	const raw = {
		operationId: "register",
		action: "record-delivery-state" as const,
		expectedRevision: 0,
		deliveryState: {
			repositories: [
				{ projectId, worktreeId: workspaceId, sourceBranch: branch, dependsOn: [otherId] },
			],
		},
	};
	const result = await host.prepareConfirmation?.("session", mapIssueToolReferences(raw, "encode"));
	expect(result).toEqual({
		participating: [
			mapIssueToolReferences({ projectId, worktreeId: workspaceId, branch }, "encode"),
		],
		questions,
	});
	const delivery = {
		operationId: "deliver",
		projectId,
		targetBranch: branch,
		title: projectId,
		body: branch,
	};
	expect(await host.runOperation?.("session", mapIssueToolReferences(delivery, "encode"))).toEqual({
		projectId: encodeIssueToolReference(projectId),
	});
	await host.executeConfirmation?.("session", "deliver", "receipt", "prepare.0123456789abcdef");
	const logs = { projectId, mergeRequestId: 1, expectedSha: "a".repeat(40) };
	expect(await host.readPipelineLogs("session", mapIssueToolReferences(logs, "encode"))).toEqual({
		projectId: encodeIssueToolReference(projectId),
		trace: projectId,
	});
	expect(await host.joinCandidate?.("session", encodeIssueToolReference(otherId))).toMatchObject({
		projectId: encodeIssueToolReference(otherId),
	});
	expect(await host.joinRepository?.("session", encodeIssueToolReference(otherId))).toMatchObject({
		projectId: encodeIssueToolReference(otherId),
		workspaceId: encodeIssueToolReference(workspaceId),
	});
	expect(calls).toEqual([
		["prepare", "session", raw],
		["run", "session", delivery],
		["execute", "session", "deliver", "receipt", "prepare.0123456789abcdef"],
		["logs", "session", logs],
		["join", otherId],
	]);
	const before = calls.length;
	await expect(
		host.runOperation?.("session", { ...delivery, projectId: "ir_odd" }),
	).rejects.toMatchObject({ code: "RANGE_INVALID" });
	expect(calls).toHaveLength(before);
});

test("creates through the exact repository and Issue bound to the calling session", async () => {
	const root = mkdtempSync(join(tmpdir(), "issue-agent-create-"));
	roots.push(root);
	const store = createIssueSessionStore(root);
	const reference = {
		provider: "github" as const,
		instanceUrl: "https://github.com",
		projectId: "42",
		number: 7,
	};
	await store.bind({
		sessionId: "session-1",
		workspaceId: "workspace-1",
		projectId: "repo-1",
		reference,
		stage: "implementation",
		locale: "en",
	});
	const remote = {};
	const calls: unknown[][] = [];
	const service = {
		restore: async (projectId: string) => ({ projectId }),
		remoteFor: () => remote,
		createIssue: async (...args: unknown[]) => {
			calls.push(args);
			return {
				reference: { ...reference, number: 81 },
				title: "Follow-up",
				url: "https://github.com/octo/app/issues/81",
			};
		},
	} as unknown as IssuesService;
	const host = createIssueAgentSessionHost({
		service: async () => service,
		store: () => store,
		project: () => ({ path: "C:/repo" }),
		workspace: () => ({ projectId: "repo-1", worktreePath: "C:/repo/.worktrees/issue-7" }),
		status: async () => "idle",
		start: async () => {},
		locale: () => "en",
	});
	const createIssue = host.createIssue;
	if (!createIssue) throw new Error("Issue creation host tool is unavailable");

	await expect(
		createIssue("session-1", { title: "Follow-up", description: "Details" }),
	).resolves.toEqual({
		reference: { ...reference, number: 81 },
		title: "Follow-up",
		url: "https://github.com/octo/app/issues/81",
	});
	expect(calls).toEqual([["repo-1", reference, { title: "Follow-up", description: "Details" }]]);
	await expect(
		createIssue("unknown-session", { title: "Follow-up", description: "Details" }),
	).rejects.toMatchObject({ code: "RESOURCE_UNAVAILABLE" });
});
