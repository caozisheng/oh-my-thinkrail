import { expect, test } from "bun:test";
import { AbandonmentReporter } from "./abandonmentReporter";

function fixture() {
	const debug: string[] = [];
	const warn: string[] = [];
	const reporter = new AbandonmentReporter({
		debug: (message) => debug.push(message),
		warn: (message) => warn.push(message),
	});
	return { reporter, debug, warn };
}

test("polling abandonment logs one warning per summary while retaining every method count", () => {
	const { reporter, debug, warn } = fixture();
	for (let batch = 0; batch < 1_500; batch++) {
		reporter.record(["todo.list", "todo.list", "workspace.branchStatus"]);
	}
	expect(warn).toEqual([]);
	expect(debug).toHaveLength(1_500);
	expect(debug[0]).toBe(
		"requests abandoned before their handlers settled: todo.list ×2, workspace.branchStatus ×1",
	);
	reporter.flush();
	expect(warn).toEqual([
		"abandoned request summary: todo.list ×3000, workspace.branchStatus ×1500",
	]);
});

test("a summary resets its counts", () => {
	const { reporter, warn } = fixture();
	reporter.record(["todo.list", "todo.list"]);
	reporter.flush();
	reporter.record(["todo.list", "fs.readDir"]);
	reporter.flush();
	expect(warn).toEqual([
		"abandoned request summary: todo.list ×2",
		"abandoned request summary: todo.list ×1, fs.readDir ×1",
	]);
});

test("empty batches and empty summary intervals produce no diagnostics", () => {
	const { reporter, debug, warn } = fixture();
	reporter.record([]);
	reporter.flush();
	expect({ debug, warn }).toEqual({ debug: [], warn: [] });
	reporter.record(["git.status"]);
	reporter.flush();
	reporter.flush();
	expect(warn).toEqual(["abandoned request summary: git.status ×1"]);
});

test("summary counts retain every method", () => {
	const { reporter, warn } = fixture();
	const methods = Array.from({ length: 12 }, (_, index) => `method-${index}`);
	reporter.record(methods);
	reporter.flush();
	reporter.record(methods);
	reporter.flush();
	expect(warn).toHaveLength(2);
	expect(warn[0]).toBe(warn[1]);
	expect(warn[0]).toContain("method-11 ×1");
});
