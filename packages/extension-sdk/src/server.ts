import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";

type ToolResponse =
	| { kind: "response"; value: unknown }
	| { kind: "deferred" }
	| { kind: "abandoned" };

type ArtifactCheck = { path: string } | { error: string };

interface WorkspaceFiles {
	check(path: string, cwd: string): Promise<void>;
	checkArtifacts(paths: readonly string[], cwd: string): Promise<ArtifactCheck[]>;
	ensureArtifactsDir(cwd: string): Promise<void>;
	scratchDir: string;
	artifactsDir: string;
}

interface ExtensionSessionServices {
	expectToolResponse(toolCallId: string): void;
	awaitToolResponse(toolCallId: string, signal: AbortSignal | undefined): Promise<ToolResponse>;
	setting(key: string): boolean;
	workspaceFiles: WorkspaceFiles;
}

interface ExtensionBooleanSetting {
	type: "boolean";
	default: boolean;
	title?: string;
	description?: string;
}

type ExtensionSetting = ExtensionBooleanSetting;

interface InteractiveTool {
	describeResponse?: (args: unknown, response: unknown) => string | undefined;
}

interface ArtifactTool {
	presented?: (args: unknown, details: unknown) => readonly string[];
	picked?: (args: unknown, details: unknown) => readonly string[];
	published?: (args: unknown, details: unknown) => readonly string[];
}

interface ExtensionLog {
	info(message: string): void;
	warn(message: string, error?: unknown): void;
}

interface ExtensionHostWorkspace {
	id: string;
	name: string;
	/** `worktree`: a ThinkRail-managed worktree, whose record carries no `kind`. */
	kind: "default" | "external" | "chat" | "worktree";
	branch: string;
}

interface ExtensionHostProject {
	id: string;
	name: string;
	kind: "repository" | "chats";
	workspaces: readonly ExtensionHostWorkspace[];
}

type ExtensionWorkspaceState = "open" | "removed" | "none";

interface ExtensionSessionPlacement {
	projectId: string | null;
	workspaceId: string | null;
	workspaceName: string | null;
	workspace: ExtensionWorkspaceState;
}

interface ExtensionSessionView {
	readonly projects: readonly ExtensionHostProject[];
	/** `null`: hidden (a chat whose deletion is pending) or outside the scope. */
	locate(cwd: string): ExtensionSessionPlacement | null;
}

type ExtensionHistoryScope =
	| { kind: "chat"; sessionId: string }
	| { kind: "workspace"; workspaceId: string }
	| { kind: "project"; projectId: string }
	| { kind: "all" };

type ExtensionSessionCompletion =
	| { completionId: string; outcome: "succeeded" | "interrupted" | "cancelled" }
	| { completionId: string; outcome: "failed"; failure: "error" | "length" };

interface ExtensionSessionStatus {
	live: boolean;
	completion: ExtensionSessionCompletion | null;
}

/** Where a pi entry shows in the host's chat transcript (its display projection). */
interface ExtensionMessageAnchor {
	messageIndex: number;
	anchorText: string;
	/** The requested entry, or its nearest ancestor the chat shows when it does not show the entry. */
	entryId: string;
	exact: boolean;
	/** For a message without text (a tool result, a tool-call-only assistant message): the call it shows. */
	toolCallId?: string;
}

/** A run's change set the host recorded for a session (ThinkRail: a turn receipt), paths workspace-relative. */
interface ExtensionTurnReceipt {
	startedAt: number;
	settledAt: number;
	changes: readonly { path: string; status: string; added?: number; removed?: number }[];
}

/** A workspace's artifacts folder (the Artifacts tool's): absolute, and worktree-relative with a trailing `/`. */
interface ExtensionArtifactsDir {
	dir: string;
	relative: string;
}

/** A regular file of a recorded workspace tree, its path worktree-relative (`/`-separated). */
interface ExtensionTreeFile {
	path: string;
	bytes: Uint8Array;
}

/** A recorded tree's files, or its size when it passes the asked limits. */
type ExtensionTurnTree =
	| { kind: "files"; files: readonly ExtensionTreeFile[] }
	| { kind: "tooLarge"; files: number; bytes: number };

/** Read-only access to local history. Session locations are paths on the host machine. */
interface ExtensionHistory {
	sessionsRoot(): string;
	sessionScope(scope: ExtensionHistoryScope): ExtensionSessionView;
	childTranscriptDirs(parentSessionId: string, cwd: string): Promise<string[]>;
	sessionStatus(sessionId: string): ExtensionSessionStatus;
	/** `null` for a file outside `sessionsRoot()` or an entry no shown message leads to. */
	messageAnchor(sessionFile: string, entryId: string): Promise<ExtensionMessageAnchor | null>;
	/** A model's context window in tokens from the host's model catalog (overrides applied); `null` when unknown. */
	contextWindow(provider: string, model: string): Promise<number | null>;
	/** The run receipts the host kept for a session, oldest first; empty when it kept none. */
	turnReceipts(sessionId: string): Promise<ExtensionTurnReceipt[]>;
	/**
	 * The workspace as one of the session's receipts (named by its `startedAt`) left it: the run's recorded
	 * tree, regular files only; `tooLarge` past `limits` or the host ceiling (400 files, 20 MiB); `null` when the host no longer has it.
	 */
	turnTree(
		sessionId: string,
		startedAt: number,
		limits: { files: number; bytes: number },
	): Promise<ExtensionTurnTree | null>;
}

interface ExtensionHostServices {
	readonly dataDir: string;
	readonly log: ExtensionLog;
	/**
	 * Aborted on switch-off, replacement or removal: the host drops the query table built with these
	 * services, so the table stops its background work and timers, and a switch back on builds a new one.
	 */
	readonly signal: AbortSignal;
	/** Available only when the descriptor requests local history with `history: true`. */
	readonly history?: ExtensionHistory;
	/**
	 * An open workspace's artifacts folder, recreated with its self-ignoring `.gitignore` when missing, for
	 * an extension to write what it produces for the user; `null` for a workspace that is not open.
	 */
	ensureArtifactsDir(workspaceId: string): Promise<ExtensionArtifactsDir | null>;
}

/** May return a Promise; the result must be JSON-serializable. */
type ExtensionQuery = (params: unknown) => unknown;

interface ServerExtension {
	name: string;
	title?: string;
	description?: string;
	extensions: ExtensionFactory[];
	sessionExtensions?: (session: ExtensionSessionServices) => ExtensionFactory[];
	interactiveTools?: Record<string, InteractiveTool>;
	artifactTools?: Record<string, ArtifactTool>;
	settings?: Record<string, ExtensionSetting>;
	childExtensions?: ExtensionFactory[];
	skillPackages?: string[];
	/**
	 * npm names of vanilla pi packages this extension replaces in the host's sessions (e.g. a command its
	 * panel covers): the host leaves a user-installed copy's extensions out while this extension is on.
	 */
	supersedesPackages?: readonly string[];
	/** Opt in to read-only local session history in query services. */
	history?: true;
	/** Version of this extension's query payloads, independent of the manifest's SDK API. */
	apiVersion?: number;
	/** Called lazily on the first query while the extension is on, again after each switch-off; must not do I/O itself. */
	queries?: (host: ExtensionHostServices) => Readonly<Record<string, ExtensionQuery>>;
}

export function defineServerExtension<T extends ServerExtension>(extension: T): T {
	return extension;
}

export type {
	ArtifactCheck,
	ArtifactTool,
	ExtensionArtifactsDir,
	ExtensionBooleanSetting,
	ExtensionHistory,
	ExtensionHistoryScope,
	ExtensionHostProject,
	ExtensionHostServices,
	ExtensionHostWorkspace,
	ExtensionLog,
	ExtensionMessageAnchor,
	ExtensionQuery,
	ExtensionSessionCompletion,
	ExtensionSessionPlacement,
	ExtensionSessionServices,
	ExtensionSessionStatus,
	ExtensionSessionView,
	ExtensionSetting,
	ExtensionTreeFile,
	ExtensionTurnReceipt,
	ExtensionTurnTree,
	ExtensionWorkspaceState,
	InteractiveTool,
	ServerExtension,
	ToolResponse,
	WorkspaceFiles,
};
