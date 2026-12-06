import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
	decodeIssueToolReference,
	encodeIssueToolReference,
	mapIssueToolReferences,
} from "./issueToolReferences";

test("tool references round-trip exact identities and Unicode branches without UUID syntax", () => {
	for (const value of [
		randomUUID(),
		`issue-92-${randomUUID()}`,
		`修复/${randomUUID()}`,
		"ir_6162",
	]) {
		const reference = encodeIssueToolReference(value);
		expect(reference).toMatch(/^ir_[a-f0-9]+$/);
		expect(decodeIssueToolReference(reference)).toBe(value);
	}
	for (const value of ["repo", "main", "prepare.0123456789abcdef"]) {
		expect(encodeIssueToolReference(value)).toBe(value);
		expect(decodeIssueToolReference(value)).toBe(value);
	}
});

test("malformed references refuse without silently adopting raw or lossy identities", () => {
	for (const value of ["ir_", "ir_0", "ir_gg", "ir_FF", "ir_ff", "ir_eda080"]) {
		expect(() => decodeIssueToolReference(value)).toThrow("Invalid Issue tool reference");
	}
});

test("only identity fields transform, including dependencies, while frozen cards and text stay exact", () => {
	const id: string = randomUUID();
	const branch = `issue-92-${randomUUID()}`;
	const value = {
		projectId: id,
		participating: [{ worktreeId: id, branch }],
		repositories: [
			{ workspaceId: id, sourceBranch: branch, targetBranch: branch, dependsOn: [id] },
		],
		body: id,
		report: id,
		title: id,
		path: `/work/${id}`,
		sha: "a".repeat(40),
		questions: { questions: [{ preview: `Project: ${id}`, projectId: id }] },
		failures: [{ trace: id }],
	};
	const encoded = mapIssueToolReferences(value, "encode");
	expect(encoded.projectId).toBe(encodeIssueToolReference(id));
	expect(encoded.participating[0]?.branch).toBe(encodeIssueToolReference(branch));
	expect(encoded.repositories[0]?.dependsOn).toEqual([encodeIssueToolReference(id)]);
	expect(encoded.questions).toBe(value.questions);
	for (const key of ["body", "report", "title", "path", "sha", "failures"] as const) {
		expect(encoded[key]).toEqual(value[key]);
	}
	expect(mapIssueToolReferences(encoded, "decode")).toEqual(value);
	expect(value.projectId).toBe(id);
});
