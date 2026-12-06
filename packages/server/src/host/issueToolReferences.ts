import { CodedError } from "@thinkrail/shared/codedError";

const prefix = "ir_";
const uuid = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i;
const fields = new Set([
	"projectId",
	"workspaceId",
	"worktreeId",
	"branch",
	"sourceBranch",
	"targetBranch",
	"continuationId",
	"dependsOn",
]);

export function encodeIssueToolReference(value: string): string {
	return uuid.test(value) || value.startsWith(prefix)
		? `${prefix}${Buffer.from(value, "utf8").toString("hex")}`
		: value;
}

export function decodeIssueToolReference(value: string): string {
	if (!value.startsWith(prefix)) return value;
	const encoded = value.slice(prefix.length);
	if (/^(?:[a-f0-9]{2})+$/.test(encoded)) {
		try {
			const decoded = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
				Buffer.from(encoded, "hex"),
			);
			if (Buffer.from(decoded, "utf8").toString("hex") === encoded) return decoded;
		} catch {}
	}
	throw new CodedError(
		"RANGE_INVALID",
		"Invalid Issue tool reference. Refresh issue_context or read-delivery-state and copy the returned reference unchanged.",
	);
}

export function mapIssueToolReferences<T>(value: T, direction: "encode" | "decode"): T {
	const convert = direction === "encode" ? encodeIssueToolReference : decodeIssueToolReference;
	function visit(current: unknown, key: string): unknown {
		if (typeof current === "string") return fields.has(key) ? convert(current) : current;
		if (Array.isArray(current)) return current.map((item) => visit(item, key));
		if (current !== null && typeof current === "object") {
			return Object.fromEntries(
				Object.entries(current).map(([name, entry]) => [
					name,
					name === "questions" ? entry : visit(entry, name),
				]),
			);
		}
		return current;
	}
	return visit(value, "") as T;
}
