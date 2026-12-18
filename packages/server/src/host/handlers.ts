import { mkdirSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import type {
	Ack,
	AppConfig,
	AppConfigUpdate,
	ConnectionStatus,
	OpenBranchReview,
	Project,
	ReviewComment,
	ReviewFixDetails,
	ReviewSendResult,
	SettledRemovalResult,
	TemplateReadLocation,
	ThinkingLevel,
	WireModel,
	Workspace,
	WsMethodName,
	WsParams,
	WsResult,
} from "@thinkrail/contracts";
import {
	BRANCH_STATUS_PROTOCOL_VERSION,
	EXTENSION_CIDR_SETTINGS_PROTOCOL_VERSION,
	GROUP_WORKSPACE_PROTOCOL_VERSION,
	ISSUES_ACTIONS_PROTOCOL_VERSION,
	ISSUES_APPROVAL_PROTOCOL_VERSION,
	ISSUES_AUTH_PROTOCOL_VERSION,
	ISSUES_CONTENT_PROTOCOL_VERSION,
	ISSUES_DESIGN_APPROVAL_PROTOCOL_VERSION,
	ISSUES_DETAIL_PROTOCOL_VERSION,
	ISSUES_GROUPS_PROTOCOL_VERSION,
	ISSUES_IMPLEMENTATION_PROTOCOL_VERSION,
	ISSUES_PROTOCOL_VERSION,
	ISSUES_REPOSITORIES_PROTOCOL_VERSION,
	ISSUES_REPOSITORY_JOIN_PROTOCOL_VERSION,
	ISSUES_SESSION_STARTUP_PROTOCOL_VERSION,
	ISSUES_WORKSPACE_RECOVERY_PROTOCOL_VERSION,
	isControlMessage,
	isRepositoryWorkspace,
	isSpeechModel,
	PR_COMPARE_BODY_PROTOCOL_VERSION,
	PROJECT_GROUP_HOME_PROTOCOL_VERSION,
	WORKSPACE_SETTLE_PROTOCOL_VERSION,
} from "@thinkrail/contracts";
import { CodedError } from "@thinkrail/shared/codedError";
import {
	abortSession,
	acknowledgeCompletion,
	admissionContextFor,
	applyPiResourceTrust,
	archiveIssueWorkspaceSessions,
	cancelMcpProbe,
	clampThinkingForModel,
	clearQueueSession,
	compactSession,
	deleteSession,
	disableAnthropicExtraUsageWarning,
	disableSessionServerFallback,
	ensureSessionAttached,
	followUpSession,
	getContextBreakdown,
	getResourceHistoryPage,
	getSessionCommands,
	getSessionMessages,
	getSessionResources,
	getSessionStats,
	getSessionWorkspaceId,
	hasActivelyWorkingSession,
	hasBusySession,
	hasPendingInputSession,
	hasSession,
	isHostResourceId,
	isMcpLoginId,
	isPiSessionId,
	isSessionStateInitialized,
	listAvailableModels,
	listCustomEndpoints,
	listModelContextSettings,
	listProjectAliasSkillNames,
	listSessionStates,
	listSessions,
	listSkillCatalog,
	listSkillCommands,
	listSubagentCatalog,
	markWorkspaceRead,
	markWorkspaceUnread,
	notifyExtUi,
	nudgeSession,
	PROJECT_SKILL_ROOTS,
	probeCustomEndpoint,
	projectTrustSummary,
	promptSession,
	readBackgroundCommandOutput,
	readCacheWarmingSetting,
	readChildTranscript,
	refreshAvailableModels,
	refreshSubagentConcurrency,
	refreshSubagentTools,
	reloadSessionResources,
	removeCustomEndpoint,
	removeQueuedSession,
	removeSession,
	removeWorkspaceSessions,
	renameSession,
	replyMcpProbe,
	resolveExtUi,
	respondToTool,
	saveCustomEndpoint,
	sendReviewFixToSession,
	setModelContextWindow,
	setSessionModel,
	setSessionThinkingLevel,
	steerSession,
	stopAllSubagents,
	stopBackgroundCommand,
	stopSubagent,
	writeCacheWarmingMode,
} from "../agent";

import {
	discardArtifact,
	listArtifacts,
	prepareArtifactsDestination,
	restoreArtifact,
	withUserRemoval,
} from "../artifacts";
import { suggestPrDescription } from "../assist";
import {
	cancelLogin,
	connectJbcentral,
	detectAccounts,
	disconnectJbcentral,
	getJbcentralQuota,
	getProviderStatus,
	jbcentralLogin,
	logoutProvider,
	resolveLogin,
	startLogin,
	startProxyJbcentral,
	updateJbcentral,
} from "../auth";
import {
	getPullRequest,
	listPullRequestAuthors,
	listPullRequests,
	providerFromRemoteUrl,
	pullRequestSizes,
} from "../branch-review";
import { forgetWorkspaceChanges, revertChange, undoChange } from "../changes";
import { selectDirectory } from "../dialog";
import {
	listAvailableEditors,
	openEditor,
	openWithDefaultApp,
	revealInFileManager,
	revealItemInFileManager,
} from "../editors";
import { hostEnvironmentStatus, updateHostEnvironment } from "../environment";
import { createExtensionQueries, listExtensionCatalog } from "../extensions";
import { fontsDir, listInstalledFonts, readUserFonts } from "../fonts";
import {
	copyWorktreeEntry,
	deleteWorktreeEntry,
	moveWorktreeEntry,
	readDir,
	readFile,
	renameWorktreeEntry,
	resolveWorktreeEntry,
} from "../fs";
import {
	canonicalPath,
	commitsAheadOf,
	countPushDivergence,
	countPushTargetDivergence,
	gitDiffFile,
	gitStatus,
	ignoredPaths,
	listBranches,
	listCommits,
	originUrls,
	type PushTargetStatus,
	prefetchBranch,
	remoteRefOidAsync,
} from "../git";
import { githubAuthStatus, githubRefresh } from "../github";
import { gitlabAuthStatus, gitlabRefresh } from "../gitlab";
import { clampLimit, getHistoryIndex } from "../history";
import { localesDir, readLocalLocales } from "../locales";
import { logger } from "../log";
import {
	deleteRemoteBranch,
	mergePr,
	onBaseBranch,
	openPr,
	prDraftInput,
	previewPr,
	pushBranch,
	readyPr,
	reopenPr,
} from "../pr";
import {
	acknowledgeProjectSkills,
	cancelProjectClone,
	closeProject,
	createProject,
	importProjectGroup,
	initProject,
	inspectCloneDestination,
	inspectProjectPath,
	listProjects,
	moveProject,
	openProject,
	openProjectGroupContext,
	removeProjectGroup,
	renameProject,
	scanProjectGroup,
	setProjectGroupEnabled,
	setProjectSkillEnabled,
	setProjectTrust,
	startProjectClone,
} from "../projects";
import {
	addComment,
	buildReviewFixDetails,
	buildSendPackage,
	clearReview,
	deleteComment,
	fileReviewSession,
	getReviewSnapshot,
	markCommentsSent,
	markFileDone,
	REVIEW_LEVEL_KEY,
	removeWorkspaceReviews,
	reviewSessionKey,
	rollbackSend,
	sendableComments,
	updateComment,
} from "../reviews";
import { getConfig, noteRecentModel, setSubagentEnabled, updateConfig } from "../settings";
import { evictSpecIndex, evictSpecRoot, projectHasSpecs, specGraph } from "../spec";
import { cancelSpeechInstall, installSpeech, removeSpeech } from "../speech";
import {
	deleteTemplate,
	getTemplate,
	listTemplates,
	PROJECT_TEMPLATE_ROOT,
	saveTemplate,
	templateDirs,
} from "../templates";
import {
	attachTerminal,
	closeTerminalTab,
	closeWorkspaceTerminals,
	listTerminals,
	reserveTerminal,
	resizeTerminal,
	writeTerminal,
} from "../terminal";
import { readUserThemes, themesDir } from "../themes";
import {
	addTodo,
	approveTodoReview,
	countOpenTodos,
	generateTodoSummary,
	listTodos,
	removeSessionTodoWindows,
	removeTodo,
	requestTodoFix,
	rollbackTodoFix,
	settleChangeArtifacts,
	type TodoReviewRecord,
	updateTodo,
} from "../todos";
import { forgetWorkspaceTurns, listTurns } from "../turns";
import { ensureWatch, notifyWorkspacePathsChanged, stopWatch } from "../watch";
import {
	assertNotChatsContainer,
	assertNotChatWorkspace,
	assertWorkspaceAcceptsInput,
	type CreationHandoff,
	checkWorkspaceRemoval,
	clearWorkspaceSettledOverride,
	createWorkspace,
	dismissWorkspaceCreation,
	ensureGroupWorkspace,
	forgetWorkspace,
	getWorkspace,
	isChatsContainer,
	isChatsContainerId,
	isChatWorkspace,
	isChatWorkspaceId,
	listAllWorkspaceRecords,
	listExistingWorktrees,
	listWorkspaceCreations,
	listWorkspaceRecords,
	listWorkspaces,
	nestedWorkspaces,
	observedWorkspaceActivity,
	openExistingWorktree,
	previewRefPaths,
	reclaimWorktree,
	recordWorkspaceActivity,
	renameWorkspace,
	resolveWorkspacePath,
	retryWorkspaceCreation,
	settleWorkspace,
	setWorkspaceDiffBase,
	setWorkspaceReview,
	setWorkspaceSkillOverride,
	setWorkspaceSubagentMaxConcurrent,
	setWorkspaceSubagentsOverride,
	stageWorktreeRemoval,
	startWorkspaceCreation,
	unsettleWorkspace,
	workspaceDiffStats,
} from "../workspaces";
import { ackSend } from "./ackSend";
import { copyLocalAttachment } from "./attachments";
import { startChatSession } from "./chatSession";
import {
	assertChatOpen,
	assertSessionDeletable,
	createChat,
	deleteChat,
	historyHiddenCwd,
	inspectChat,
	recoverChatSession,
	seesChats,
} from "./chats";
import { continuationStatus, startContinuation } from "./continuations";
import { extensionHostServices } from "./extensionHost";
import {
	extensionsBrowse,
	extensionsCheckUpdates,
	extensionsRemove,
	extensionsUpdate,
} from "./extensions";
import { nudgeBaseRefWorkspaces } from "./fsNudge";
import { buildHistoryScope } from "./historyScope";
import { provisionInitialTerminal } from "./initialTerminal";
import {
	issuesAddRepository,
	issuesApproveDesign,
	issuesApproveImplementation,
	issuesBeginDesign,
	issuesBeginImplementation,
	issuesCleanupRepositories,
	issuesConnect,
	issuesConnection,
	issuesContent,
	issuesDesignApproval,
	issuesDetail,
	issuesDisconnect,
	issuesHost,
	issuesImplementationRecovery,
	issuesLaunchDesign,
	issuesLaunchImplementation,
	issuesList,
	issuesPublishDesign,
	issuesPublishImplementation,
	issuesRecoverImplementation,
	issuesRepositories,
	issuesRepositoryAddress,
	issuesSetRepositories,
	issuesStartImplementation,
	issuesValidateDesign,
	issuesValidateImplementation,
	setIssueArchiveBarrier,
	setIssueWorkspaceArchiver,
} from "./issues";

import { matrixConfigure, matrixDisconnect, matrixStatus, matrixSync } from "./matrix";
import {
	mcpAdd,
	mcpApprove,
	mcpList,
	mcpLogin,
	mcpLogout,
	mcpReadLog,
	mcpReadOutput,
	mcpReconnect,
	mcpRemove,
	mcpRevokeToolGrant,
	mcpSetProjectOverride,
	mcpSetSessionOverride,
	mcpSetUserServer,
	mcpShareWithRepo,
	mcpTestConnection,
	mcpUpdate,
} from "./mcp";
import { resolveNewChatModel } from "./newChatModel";
import {
	packagesCheckUpdates,
	packagesInstall,
	packagesList,
	packagesRemove,
	packagesReveal,
	packagesSetResourceEnabled,
	packagesUpdate,
} from "./packages";
import { planReviewRunning } from "./planReviewQueue";
import { fetchProjectGroup, projectGroupStatus } from "./projectGroupHome";
import {
	appendRuleFor,
	authoringTargetsFor,
	checkRepeat,
	createSkillFor,
	reloadAfterSave,
	reportRepeatHint,
} from "./repeatHint";
import { startPlanReview } from "./requestReview";
import { withChangeLock, withReviewLock } from "./reviewLock";
import { hostSearch, publishSearchText } from "./search";
import { trailingSingleFlight } from "./sessionStateList";
import {
	checkSettledRemoval,
	findWorkspaceReviewOutcome,
	reviewOpen,
	scheduleLifecyclePass,
	stampTerminalActivity,
} from "./settledLifecycle";

import { resolveTerminalPaths } from "./terminalPaths";
import {
	claimItemFix,
	clearChangesRequestedIfResolved,
	isItemUnderActiveReview,
	itemFixFindings,
	markClientStale,
	releaseItemFix,
	reviewDeliveryFailure,
} from "./todoReview";

const log = logger("host");

const extensionQueries = createExtensionQueries({
	isDisabled: (name) => getConfig().disabledExtensions.includes(name),
	services: extensionHostServices,
});

/** After a `disabledExtensions` change: stops and drops the query tables of the extensions now off. */
export function releaseDisabledExtensionQueries(): void {
	extensionQueries.releaseDisabled();
}

export interface RequestContext {
	connectionStatus?: () => Promise<ConnectionStatus>;
	updateSettings?: (config: AppConfigUpdate) => AppConfig;
	clientKey: string;
	/** The socket's advertised protocol; absent for in-process callers, who speak the current one. */
	protocolVersion?: number;
	runHostUpdate?: () => void;
}

type WsHandler<M extends WsMethodName> = (
	params: WsParams<M>,
	ctx: RequestContext,
) => WsResult<M> | Promise<WsResult<M>>;

type WsHandlers = { [M in WsMethodName]: WsHandler<M> };

function withIssuesProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (ctx.protocolVersion !== undefined && ctx.protocolVersion < ISSUES_PROTOCOL_VERSION) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issues are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesAuthProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (ctx.protocolVersion !== undefined && ctx.protocolVersion < ISSUES_AUTH_PROTOCOL_VERSION) {
			log.warn(
				`issue request gated: client protocol ${ctx.protocolVersion} < ${ISSUES_AUTH_PROTOCOL_VERSION}`,
			);
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue associations are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesApprovalProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_APPROVAL_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue approvals are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesDesignApprovalProtocol<P, R>(
	handler: (params: P, protocolVersion: number | undefined) => R,
) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_DESIGN_APPROVAL_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue design approvals are unavailable for this protocol version.",
			);
		}
		return handler(params, ctx.protocolVersion);
	};
}

function withIssuesImplementationProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_IMPLEMENTATION_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue implementation starts are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesSessionStartupProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_SESSION_STARTUP_PROTOCOL_VERSION
		)
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue session startup is unavailable for this protocol version.",
			);
		return handler(params);
	};
}

function withIssuesRepositoriesProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_REPOSITORIES_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue associated repositories are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesRepositoryJoinProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_REPOSITORY_JOIN_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Joining Issue repositories is unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withProjectGroupHomeProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < PROJECT_GROUP_HOME_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"The project group home is unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

function withIssuesActionsProtocol<P, R>(handler: (params: P) => R) {
	return (params: P, ctx: RequestContext): R => {
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_ACTIONS_PROTOCOL_VERSION
		) {
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue actions are unavailable for this protocol version.",
			);
		}
		return handler(params);
	};
}

/**
 * Forget the workspace and drop its host state synchronously; the returned promise settles when the
 * session/artifact/worktree teardown finishes (Issue cleanup awaits it, `workspace.remove` does not).
 */
const workspaceArchives = new Map<string, Promise<void>>();
setIssueArchiveBarrier(async (path) => {
	await workspaceArchives.get(path);
});

function archiveWorkspace(id: string, reclaim = true): Promise<void> {
	if (nestedWorkspaces(id).length > 0)
		throw new CodedError(
			"WORKSPACE_HAS_NESTED_WORKSPACES",
			"Archive the workspaces nested inside this one first.",
		);
	const preserveHistory = issuesHost.workspaceIssueBindings().has(id);
	const ws = forgetWorkspace(id);
	if (!ws) return Promise.resolve();
	evictSpecIndex(ws.id);
	evictSpecRoot(ws.worktreePath);
	removeWorkspaceReviews(ws.id);
	forgetWorkspaceChanges(ws.id);
	forgetWorkspaceTurns(ws.id);
	stopWatch(ws.id);
	closeWorkspaceTerminals(ws.id);
	const task = archiveTeardown(ws, preserveHistory, reclaim);
	workspaceArchives.set(ws.worktreePath, task);
	void task.then(
		() => {
			if (workspaceArchives.get(ws.worktreePath) === task)
				workspaceArchives.delete(ws.worktreePath);
		},
		() => {},
	);
	return task;
}
setIssueWorkspaceArchiver(archiveWorkspace);

async function archiveTeardown(
	ws: Workspace,
	preserveHistory: boolean,
	reclaim: boolean,
): Promise<void> {
	try {
		if (preserveHistory) await archiveIssueWorkspaceSessions(ws.id, ws.worktreePath);
		else await removeWorkspaceSessions(ws.id, ws.worktreePath);
		await settleChangeArtifacts(ws.id);
		if (reclaim) await reclaimWorktree(ws);
	} catch (error) {
		log.warn(`workspace archive teardown failed for ${ws.id}`, error);
		throw error;
	}
}

function removeSettledWorkspace(
	id: string,
	seenActiveAt: number | undefined,
): Promise<SettledRemovalResult> {
	const known = Math.max(seenActiveAt ?? 0, observedWorkspaceActivity(id) ?? 0);
	return withChangeLock(id, async (): Promise<SettledRemovalResult> => {
		const current = () => listAllWorkspaceRecords().find((workspace) => workspace.id === id);
		const ws = current();
		if (!ws) return { removed: true };
		if (ws.kind === "default" || !isRepositoryWorkspace(ws) || nestedWorkspaces(id).length > 0)
			return { removed: false, reason: "unsafe" };
		const changed = (record: Workspace, seen = known) =>
			record.settledOverride === "active" || (record.lastActiveAt ?? 0) > seen;
		if (changed(ws, seenActiveAt ?? 0)) return { removed: false, reason: "changed" };
		if (hasBusySession(id)) return { removed: false, reason: "running" };
		try {
			if (await hasPendingInputSession(sessionStateWorkspace(ws))) {
				return { removed: false, reason: "running" };
			}
		} catch (error) {
			log.warn(`could not verify pending input before removing workspace ${id}`, error);
			return { removed: false, reason: "unsafe" };
		}
		const review = await findWorkspaceReviewOutcome(ws, { fresh: true });
		const open = reviewOpen(review);
		if (open === null) return { removed: false, reason: "unsafe" };
		setWorkspaceReview(id, review.value, ws.branch);
		if (open) return { removed: false, reason: "changed" };
		await settleChangeArtifacts(id);
		const [check] = await checkWorkspaceRemoval([id]);
		if (check?.dirty !== 0 || check.unpushed !== 0 || check.movable !== true) {
			return { removed: false, reason: "unsafe" };
		}
		const latest = current();
		if (!latest) return { removed: true };
		if (latest.branch !== ws.branch || changed(latest))
			return { removed: false, reason: "changed" };
		if (hasBusySession(id)) return { removed: false, reason: "running" };
		const staged = await stageWorktreeRemoval(latest);
		if (!staged) return { removed: false, reason: "unsafe" };
		const after = current();
		const busy = hasBusySession(id);
		if (after && (busy || changed(after))) {
			if (!(await staged.restore())) {
				log.warn(`worktree was not restored after a cancelled removal of ${id}`);
			}
			return { removed: false, reason: busy ? "running" : "changed" };
		}
		if (!(await staged.discard())) {
			if (!(await staged.restore())) {
				log.warn(`worktree was not restored after a refused removal of ${id}`);
			}
			return { removed: false, reason: "unsafe" };
		}
		void archiveWorkspace(id, false).catch(() => {});
		return { removed: true };
	});
}

async function sendUserMessage(
	sessionId: string,
	operation: () => Promise<void>,
): Promise<{ ok: true }> {
	const workspaceId = getSessionWorkspaceId(sessionId);
	if (workspaceId !== undefined) assertWorkspaceAcceptsInput(workspaceId);
	await ackSend(operation());
	return { ok: true };
}

export const workspaceCreationHandoff: CreationHandoff = async (workspace, kickoff, origin) => {
	provisionInitialTerminal(workspace);
	if (!kickoff) return {};
	await ensureWatch(workspace.id, { prewarm: false });
	const internal = origin === "agent";
	const chat = await startChatSession(
		workspace,
		{
			...(kickoff.model ? { model: kickoff.model } : {}),
			...(kickoff.thinkingLevel ? { thinkingLevel: kickoff.thinkingLevel } : {}),
		},
		{ pick: !internal },
	);
	const { sessionId } = chat;
	if (!kickoff.text && !kickoff.images?.length) return chat;
	let preflighted: () => void = () => {};
	const preflight = new Promise<void>((resolve) => {
		preflighted = resolve;
	});
	const send = () =>
		promptSession(sessionId, kickoff.text, kickoff.images, { onPreflight: preflighted });
	const sent = internal ? ackSend(send()) : sendUserMessage(sessionId, send);
	sent.catch(() => {});
	try {
		await Promise.race([preflight, sent]);
		return chat;
	} catch (err) {
		return { ...chat, kickoffError: err instanceof Error ? err.message : String(err) };
	}
};

function revealDataFolder(dir: string) {
	mkdirSync(dir, { recursive: true });
	revealInFileManager(dir);
	return { ok: true } as const;
}

const REF_PREVIEW_ROOTS = [...PROJECT_SKILL_ROOTS, PROJECT_TEMPLATE_ROOT];

function knownProject(projectId: string): Project {
	const project = listProjects().find((candidate) => candidate.id === projectId);
	if (!project) throw new Error(`Unknown project: ${projectId}`);
	return project;
}

async function projectPreviewCwd(project: Project, baseRef: string | undefined): Promise<string> {
	const ref = baseRef?.trim();
	if (!ref) return project.path;
	return (await previewRefPaths(project, ref, REF_PREVIEW_ROOTS)) ?? project.path;
}

async function resolveTemplateReadDirs(params: TemplateReadLocation) {
	const { workspaceId, projectId } = params;
	if (workspaceId !== undefined && projectId !== undefined) {
		throw new Error("Template reads accept either workspaceId or projectId, not both");
	}
	if (workspaceId !== undefined) return templateDirs(getWorkspace(workspaceId).worktreePath);
	if (projectId === undefined) return templateDirs();
	return templateDirs(await projectPreviewCwd(knownProject(projectId), params.baseRef));
}

/** A chat without a project has no project to save into: its folder is private and trashed with it. */
function authoringCwd(
	location: { workspaceId?: string; projectId?: string },
	saving = false,
): { cwd?: string } {
	if (location.workspaceId !== undefined && location.projectId !== undefined) {
		throw new Error("Pass either workspaceId or projectId, not both");
	}
	if (location.workspaceId !== undefined) {
		const workspace = getWorkspace(location.workspaceId);
		return saving && isChatWorkspace(workspace) ? {} : { cwd: workspace.worktreePath };
	}
	if (location.projectId !== undefined) return { cwd: knownProject(location.projectId).path };
	return {};
}

function fireReviewPrompt(
	workspaceId: string,
	comments: readonly ReviewComment[],
	sessionId: string,
	pkg: string,
	send: typeof followUpSession = promptSession,
): void {
	const ids = comments.map((c) => c.id);
	let accepted = false;
	const rollback = reviewDeliveryFailure((err) => {
		if (accepted) return;
		rollbackSend(workspaceId, ids, sessionId);
		notifyExtUi(
			sessionId,
			`Review send failed: ${err instanceof Error ? err.message : String(err)}`,
			"error",
		);
	});
	void send(sessionId, pkg, undefined, {
		onPreflightFailure: rollback,
		onPreflight: () => {
			accepted = true;
		},
	}).catch(rollback);
}

function fireTodoFixPrompt(
	p: { workspaceId: string; sessionId: string; id: string },
	pkg: string,
	details: ReviewFixDetails,
	previous: TodoReviewRecord | undefined,
	requested: TodoReviewRecord,
	findings: readonly ReviewComment[],
): void {
	const findingIds = findings.map((c) => c.id);
	const rollback = reviewDeliveryFailure((err) => {
		try {
			rollbackTodoFix(p, previous, requested);
		} finally {
			if (findingIds.length > 0) rollbackSend(p.workspaceId, findingIds, p.sessionId);
		}
		notifyExtUi(
			p.sessionId,
			`Fix request send failed: ${err instanceof Error ? err.message : String(err)}`,
			"error",
		);
	});
	void ackSend(sendReviewFixToSession(p.sessionId, pkg, details, { onDropped: rollback }))
		.then(undefined, rollback)
		.catch((err) => {
			log.warn("todo fix acknowledgement failed", err);
		})
		.finally(() => releaseItemFix(p.sessionId, p.id));
}

function reviewSendGroups(
	comments: ReviewComment[],
	sessionId: string | undefined,
): ReviewComment[][] {
	if (comments.length === 0) return [];
	if (sessionId) return [comments];
	const groups = new Map<string, ReviewComment[]>();
	for (const comment of comments) {
		const key = reviewSessionKey(comment);
		groups.set(key, [...(groups.get(key) ?? []), comment]);
	}
	return [...groups.values()];
}

async function sendToFileChat(
	workspaceId: string,
	comments: ReviewComment[],
	opts: { model?: WireModel; thinkingLevel?: ThinkingLevel; sessionId?: string },
): Promise<ReviewSendResult> {
	const ids = comments.map((c) => c.id);
	const pkg = await buildSendPackage(workspaceId, comments);
	const ws = getWorkspace(workspaceId);
	const first = comments[0];
	const path = first ? reviewSessionKey(first) : REVIEW_LEVEL_KEY;
	const existing = opts.sessionId ?? (await fileReviewSession(workspaceId, path));
	if (existing && (await ensureSessionAttached(existing, workspaceId, ws.worktreePath))) {
		await markCommentsSent(workspaceId, ids, existing);
		fireReviewPrompt(workspaceId, comments, existing, pkg, followUpSession);
		return {
			sessionId: existing,
			model: null,
			thinkingLevel: "medium",
			reused: true,
		};
	}
	if (existing) {
		log.warn(
			`review ${workspaceId}: linked chat ${existing} is no longer on disk — starting a new review chat`,
		);
	}
	const created = await startChatSession(ws, opts);
	await markCommentsSent(workspaceId, ids, created.sessionId);
	fireReviewPrompt(workspaceId, comments, created.sessionId, pkg);
	return { ...created, reused: false };
}

const sharedSessionStateList = trailingSingleFlight(() =>
	listSessionStates(listAllWorkspaceRecords().map(sessionStateWorkspace)),
);

function sessionStateWorkspace(workspace: Workspace) {
	return { id: workspace.id, projectId: workspace.projectId, cwd: workspace.worktreePath };
}

function repositoryProject(projectId: string) {
	const project = listProjects().find((candidate) => candidate.id === projectId);
	if (!project) throw new Error(`Unknown project: ${projectId}`);
	assertNotChatsContainer(project);
	return project;
}

function repositoryWorkspace(workspaceId: string, action: string): Workspace {
	const workspace = getWorkspace(workspaceId);
	assertNotChatWorkspace(workspace, action);
	return workspace;
}

function resourceCwd(workspaceId: string): string {
	try {
		return getWorkspace(workspaceId).worktreePath;
	} catch {
		throw new CodedError("RESOURCE_UNAVAILABLE", "Session resources unavailable");
	}
}

function resourceParams<K extends string>(params: unknown, keys: K[]): Record<K, string> {
	if (!params || typeof params !== "object" || Array.isArray(params))
		throw new Error("Invalid resource ids");
	if (Object.keys(params).some((key) => !keys.some((allowed) => allowed === key)))
		throw new Error("Invalid resource ids");
	const result = {} as Record<K, string>;
	for (const key of keys) {
		const value: unknown = Reflect.get(params, key);
		const sessionId = key === "sessionId" || key === "parentSessionId" || key === "childSessionId";
		if (typeof value !== "string" || !(sessionId ? isPiSessionId(value) : isHostResourceId(value)))
			throw new Error("Invalid resource ids");
		result[key] = value;
	}
	return result;
}

function resourceHistoryParams(params: unknown): WsParams<"session.resourceHistory"> {
	if (!params || typeof params !== "object" || Array.isArray(params))
		throw new Error("Invalid resource history request");
	const { kind, before, limit, ...scope } = params as Record<string, unknown>;
	const { workspaceId, sessionId } = resourceParams(scope, ["workspaceId", "sessionId"]);
	if (kind !== "command" && kind !== "subagent") throw new Error("Invalid resource history kind");
	if (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1))
		throw new Error("Invalid resource history limit");
	const request: WsParams<"session.resourceHistory"> = {
		workspaceId,
		sessionId,
		kind,
		...(limit === undefined ? {} : { limit }),
	};
	if (before === undefined) return request;
	if (!before || typeof before !== "object" || Array.isArray(before))
		throw new Error("Invalid resource history cursor");
	const { at, id, ...extra } = before as Record<string, unknown>;
	if (
		Object.keys(extra).length > 0 ||
		typeof at !== "number" ||
		!Number.isFinite(at) ||
		typeof id !== "string" ||
		!(kind === "subagent" ? isPiSessionId(id) : isHostResourceId(id))
	)
		throw new Error("Invalid resource history cursor");
	return { ...request, before: { at, id } };
}

async function deliverToolResponse(
	sessionId: string,
	toolCallId: string,
	response: unknown,
): Promise<Ack> {
	if (!hasSession(sessionId)) throw new Error(`Unknown session: ${sessionId}`);
	if (response === undefined) throw new Error("A tool response must carry a value");
	await ackSend(respondToTool(sessionId, toolCallId, response));
	return { ok: true };
}

const handlers: WsHandlers = {
	"project.open": (params) => openProject(params.path),
	"project.inspect": (params) => inspectProjectPath(params.path),
	"project.init": (params) => initProject(params.path),
	"project.create": (params) => createProject(params.parentPath, params.name, params.displayName),
	"project.cloneDestination": (params) => ({
		path: inspectCloneDestination(params.parentPath, params.name),
	}),
	"project.clone": (params, ctx) => startProjectClone(params, ctx.clientKey),
	"project.cancelClone": (params, ctx) => {
		cancelProjectClone(params.operationId, ctx.clientKey);
		return { ok: true };
	},
	"project.scanGroup": (params) => scanProjectGroup(params.path),
	"project.importGroup": (params) => importProjectGroup(params),
	"project.groupStatus": withProjectGroupHomeProtocol((params) =>
		projectGroupStatus(params, issuesHost.groupIssueRecords),
	),
	"project.openGroup": async (params, ctx) => {
		if (ctx.protocolVersion !== undefined && ctx.protocolVersion < GROUP_WORKSPACE_PROTOCOL_VERSION)
			throw new CodedError("RESOURCE_UNAVAILABLE", "Group workspaces need a newer client.");
		const project = await openProjectGroupContext(params.groupId);
		const workspace = ensureGroupWorkspace(project);
		return { project, workspace: { ...workspace, ...provisionInitialTerminal(workspace) } };
	},
	"project.fetchGroup": withProjectGroupHomeProtocol((params) => fetchProjectGroup(params)),
	"project.removeGroup": withProjectGroupHomeProtocol((params) => removeProjectGroup(params)),
	"project.list": (_params, ctx) =>
		listProjects().filter(
			(project) =>
				(seesChats(ctx.protocolVersion) || !isChatsContainer(project)) &&
				(project.kind !== "group" ||
					ctx.protocolVersion === undefined ||
					ctx.protocolVersion >= GROUP_WORKSPACE_PROTOCOL_VERSION),
		),
	"project.hasSpecs": (params) => {
		const { projectId } = params;
		const project = listProjects().find((p) => p.id === projectId);
		return { hasSpecs: project ? projectHasSpecs(project.path) : false };
	},
	"project.close": (params) => {
		repositoryProject(params.id);
		closeProject(params.id);
		return { ok: true } as const;
	},
	"project.rename": (params) => {
		repositoryProject(params.id);
		return renameProject(params.id, params.name);
	},
	"project.move": (params) => {
		repositoryProject(params.id);
		repositoryProject(params.targetId);
		return moveProject(params.id, params.targetId, params.placement);
	},
	"project.setTrust": async (p) => {
		const project = listProjects().find((candidate) => candidate.id === p.id);
		if (!project) throw new Error(`Unknown project: ${p.id}`);
		if (project.kind !== "group") assertNotChatsContainer(project);
		const acknowledged =
			p.trusted && project.trusted !== true
				? await listProjectAliasSkillNames(project.path)
				: undefined;
		const updated = setProjectTrust(p.id, p.trusted, acknowledged, {
			resources: p.resources === true,
		});
		const reloads = await applyPiResourceTrust(
			listWorkspaceRecords(p.id).map((workspace) => workspace.id),
		);
		const failed = Object.values(reloads).filter((disposition) => disposition === "failed").length;
		if (failed > 0) {
			throw new Error(
				`Trust was ${p.trusted ? "granted" : "revoked"}, but ${failed} open ${failed === 1 ? "chat" : "chats"} could not reload and still ${failed === 1 ? "runs" : "run"} with the previous trust — close or reload ${failed === 1 ? "it" : "them"}.`,
			);
		}
		return updated;
	},
	"workspace.create": (p) => createWorkspace(p.projectId, p.name, p.baseRef),
	"workspace.startCreate": (p) => {
		const creation = startWorkspaceCreation(p.projectId, {
			...(p.name ? { name: p.name } : {}),
			...(p.baseRef ? { baseRef: p.baseRef } : {}),
			...(p.kickoff ? { kickoff: p.kickoff } : {}),
		});
		return creation;
	},
	"workspace.listCreations": () => listWorkspaceCreations(),
	"workspace.retryCreation": (p) => {
		const creation = retryWorkspaceCreation(p.id);
		return creation;
	},
	"workspace.dismissCreation": async (p) => {
		const dismissed = await dismissWorkspaceCreation(p.id);
		return dismissed;
	},
	"workspace.listExisting": (params) => {
		repositoryProject(params.projectId);
		return listExistingWorktrees(params.projectId);
	},
	"workspace.openExisting": async (p) => {
		return provisionInitialTerminal(await openExistingWorktree(p.projectId, p.path));
	},
	"workspace.rename": (p) => {
		return renameWorkspace(p.id, p.name).workspace;
	},
	"workspace.resolvePath": async (p) => {
		const match = await resolveWorkspacePath(p.path);
		if (match) provisionInitialTerminal(getWorkspace(match.workspaceId));
		return match;
	},
	"workspace.list": async (p, ctx) => {
		if (!seesChats(ctx.protocolVersion) && isChatsContainerId(p.projectId)) return [];
		const bindings = issuesHost.workspaceIssueBindings();
		const rows = (
			await listWorkspaces(p.projectId, { includeDiffStats: p.includeDiffStats ?? true })
		).map((workspace) => {
			const binding = bindings.get(workspace.id);
			return {
				...workspace,
				...(binding ? { issue: binding } : {}),
				...provisionInitialTerminal(workspace),
			};
		});
		void scheduleLifecyclePass(p.projectId).catch(() =>
			log.warn(`settled lifecycle pass failed for project ${p.projectId}`),
		);
		return rows;
	},
	"workspace.openReview": async (p, ctx) => {
		const ws = repositoryWorkspace(p.workspaceId, "reviewed");
		const fresh = shouldRefreshOpenReview(p.allowCached);
		const [outcome, divergence] = await Promise.all([
			findWorkspaceReviewOutcome(ws, { fresh }),
			// Only pay the network fetch on a fresh lookup (focus / explicit refresh), not a cached activation.
			countPushDivergence(ws.worktreePath, ws.branch, { fetch: fresh }),
		]);
		if (outcome.reliable) setWorkspaceReview(ws.id, outcome.value, ws.branch);
		const review = openReviewForClient(outcome.value, ctx.protocolVersion);
		if (!review) return review;
		const { details: _details, ...reference } = review;
		return {
			...reference,
			...(divergence && divergence.ahead > 0 ? { unpushedCommits: divergence.ahead } : {}),
			...(divergence && divergence.behind > 0 ? { behindCommits: divergence.behind } : {}),
		};
	},
	"workspace.branchStatus": async (p, ctx) => {
		const ws = repositoryWorkspace(p.workspaceId, "given a branch status");
		const fresh = shouldRefreshOpenReview(p.allowCached);
		const origin = await originUrls(ws.worktreePath);
		const splitPushUrl = origin.push !== origin.fetch ? origin.push : null;
		const [outcome, measured, aheadOfBase] = await Promise.all([
			findWorkspaceReviewOutcome(ws, { fresh }),
			(splitPushUrl
				? countPushTargetDivergence(ws.worktreePath, ws.branch, splitPushUrl)
				: countPushDivergence(ws.worktreePath, ws.branch, {
						fetch: fresh && p.skipFetch !== true,
					}).then(
						(divergence): PushTargetStatus =>
							divergence ? { published: true, ...divergence } : { published: false },
					)
			).catch(() => undefined),
			commitsAheadOf(ws.worktreePath, ws.baseBranch),
		]);
		if (outcome.reliable) setWorkspaceReview(ws.id, outcome.value, ws.branch);
		return {
			hasOrigin: origin.push !== null,
			provider: origin.push ? providerFromRemoteUrl(origin.push) : null,
			pushesElsewhere: splitPushUrl !== null,
			published:
				measured?.published ??
				(splitPushUrl
					? null
					: (await remoteRefOidAsync(ws.worktreePath, `origin/${ws.branch}`)) !== null),
			...(measured?.published && measured.ahead !== undefined && measured.behind !== undefined
				? { ahead: measured.ahead, behind: measured.behind }
				: {}),
			aheadOfBase,
			onBase: onBaseBranch(ws),
			review: openReviewForClient(outcome.value, ctx.protocolVersion),
		};
	},
	"workspace.push": async (p) => {
		repositoryWorkspace(p.workspaceId, "pushed");
		recordWorkspaceActivity(p.workspaceId);
		return pushBranch(p);
	},
	"workspace.deleteRemoteBranch": async (p) => {
		repositoryWorkspace(p.workspaceId, "pushed");
		recordWorkspaceActivity(p.workspaceId);
		await deleteRemoteBranch(p);
		return { ok: true } as const;
	},
	"workspace.settle": (params) => {
		const assertNotWorking = () => {
			if (hasActivelyWorkingSession(params.id)) throw new Error("Workspace has an active agent");
		};
		assertNotWorking();
		const initial = listAllWorkspaceRecords().find((row) => row.id === params.id);
		const seenActivity = Math.max(
			initial?.lastActiveAt ?? 0,
			observedWorkspaceActivity(params.id) ?? 0,
		);
		return withChangeLock(params.id, async () => {
			const current = getWorkspace(params.id);
			if (current.kind === "default") throw new Error("The Default workspace cannot be settled");
			assertNotChatWorkspace(current, "settled");
			const activityAdvanced = () => {
				const latest = listAllWorkspaceRecords().find((row) => row.id === params.id);
				return (
					!latest ||
					Math.max(latest.lastActiveAt ?? 0, observedWorkspaceActivity(params.id) ?? 0) >
						seenActivity
				);
			};
			assertNotWorking();
			if (activityAdvanced()) return current;
			let questions: Workspace["settledQuestions"];
			if (isSessionStateInitialized()) {
				const confirmed = await markWorkspaceRead(sessionStateWorkspace(current), {
					observedUnread: params.observedUnread ?? {},
					observedQuestions: params.observedQuestions ?? {},
					shouldCommit: () => {
						assertNotWorking();
						return !activityAdvanced();
					},
				});
				if (confirmed === null) return getWorkspace(params.id);
				questions = confirmed;
			}
			assertNotWorking();
			if (activityAdvanced()) return getWorkspace(params.id);
			return settleWorkspace(params.id, questions);
		});
	},
	"workspace.unsettle": (params) =>
		withChangeLock(params.id, async () => unsettleWorkspace(params.id)),
	"workspace.markUnread": (params) =>
		withChangeLock(params.id, async () => {
			const workspace = getWorkspace(params.id);
			const record = await markWorkspaceUnread(sessionStateWorkspace(workspace));
			if (record) clearWorkspaceSettledOverride(params.id);
			return { record };
		}),
	"workspace.markRead": async (params) => ({
		records: await markWorkspaceRead(sessionStateWorkspace(getWorkspace(params.id))),
	}),
	"workspace.remove": (params) => {
		void archiveWorkspace(params.id).catch(() => {});
		return { ok: true } as const;
	},
	"workspace.removalCheck": (params) => checkSettledRemoval(params.ids),
	"workspace.removeSettled": (params) => removeSettledWorkspace(params.id, params.lastActiveAt),
	"workspace.diffStats": (params) => workspaceDiffStats(params.id),
	"chat.create": (params) => createChat(params),
	"chat.delete": async (params) => {
		await deleteChat(params.workspaceId);
		return { ok: true } as const;
	},
	"chat.inspect": (params) => inspectChat(params.workspaceId),
	"chat.continue": (params) => startContinuation(params.workspaceId, params.projectId),
	"chat.continuationStatus": (params) => continuationStatus(params.operationId),
	"workspace.openIn": async (p) => {
		await openEditor(p.editor, getWorkspace(p.id).worktreePath);
		return { ok: true } as const;
	},
	"workspace.reveal": (params) => {
		revealInFileManager(getWorkspace(params.id).worktreePath);
		return { ok: true } as const;
	},
	"editor.list": () => listAvailableEditors(),
	"git.listBranches": (params) => {
		repositoryProject(params.projectId);
		return listBranches(params.projectId);
	},
	"git.prefetch": async (p) => {
		repositoryProject(p.projectId);
		const { ok, moved } = await prefetchBranch(p.projectId, p.ref);
		if (moved) nudgeBaseRefWorkspaces(p.projectId, p.ref);
		return { ok };
	},
	"pr.list": (params) =>
		listPullRequests(repositoryProject(params.projectId).path, {
			filter: params.filter,
			...(params.query ? { query: params.query } : {}),
			...(params.cursor ? { cursor: params.cursor } : {}),
		}),
	"pr.get": (params) => getPullRequest(repositoryProject(params.projectId).path, params.number),
	"pr.authors": (params) =>
		listPullRequestAuthors(repositoryProject(params.projectId).path, params.cursor),
	"pr.sizes": (params) =>
		pullRequestSizes(
			repositoryProject(params.projectId).path,
			Array.isArray(params.numbers) ? params.numbers : [],
		),
	"github.authStatus": () => githubAuthStatus(),
	"github.refresh": () => githubRefresh(),
	"gitlab.authStatus": () => gitlabAuthStatus(),
	"gitlab.refresh": () => gitlabRefresh(),
	"matrix.status": (_p, ctx) => matrixStatus(ctx),
	"matrix.configure": (p, ctx) => matrixConfigure(p, ctx),
	"matrix.disconnect": (_p, ctx) => matrixDisconnect(ctx),
	"matrix.sync": (_p, ctx) => matrixSync(ctx),
	"pr.preview": (params, ctx) =>
		previewPr(
			params.sessionId && !params.source && !supportsBranchStatus(ctx.protocolVersion)
				? { ...params, source: "plan" }
				: params,
		),
	"pr.generate": async (params) => ({
		body: await suggestPrDescription(await prDraftInput(params)),
	}),
	"pr.ready": async (p) => {
		recordWorkspaceActivity(p.workspaceId);
		await readyPr(p);
		return { ok: true } as const;
	},
	"pr.merge": (p) => {
		recordWorkspaceActivity(p.workspaceId);
		return mergePr(p);
	},
	"pr.reopen": async (p) => {
		recordWorkspaceActivity(p.workspaceId);
		await reopenPr(p);
		return { ok: true } as const;
	},
	"pr.open": async (p, ctx) => {
		recordWorkspaceActivity(p.workspaceId);
		const opened = await openPr(p);
		if (
			opened.action === "compare" &&
			opened.omittedBody !== undefined &&
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < PR_COMPARE_BODY_PROTOCOL_VERSION
		) {
			throw new Error(
				"Your branch was pushed, but the review page was not opened: the description is too long for the link and this client cannot show it separately. Copy or save your description before reloading ThinkRail, then try again.",
			);
		}
		const { branch, ...result } = opened;
		if (result.review) {
			setWorkspaceReview(
				p.workspaceId,
				{
					...result.review,
					state: "open",
					...(result.url ? { url: result.url } : {}),
				},
				branch,
			);
		}
		return result;
	},
	"dialog.selectDirectory": () => selectDirectory(),
	"fs.readDir": async (p) => {
		void ensureWatch(p.workspaceId);
		const nodes = readDir(p.workspaceId, p.path);
		const workspace = getWorkspace(p.workspaceId);
		if (!isRepositoryWorkspace(workspace)) return nodes;
		const ignored = await ignoredPaths(
			workspace.worktreePath,
			nodes.map((node) => node.path),
		);
		return ignored.size === 0
			? nodes
			: nodes.map((node) => (ignored.has(node.path) ? { ...node, gitignored: true } : node));
	},
	"fs.readFile": (p) => {
		void ensureWatch(p.workspaceId);
		return readFile(
			p.workspaceId,
			p.path,
			p.maxBytes === undefined ? {} : { maxBytes: p.maxBytes },
		);
	},
	"fs.copy": (p) => {
		void ensureWatch(p.destinationWorkspaceId);
		return withChangeLock(p.destinationWorkspaceId, async () => {
			prepareArtifactsDestination(p.destinationWorkspaceId, p.destinationDirectory);
			const { path, written } = await copyWorktreeEntry(p);
			notifyWorkspacePathsChanged(p.destinationWorkspaceId, written);
			return { path };
		});
	},
	"fs.delete": (p) => {
		void ensureWatch(p.workspaceId);
		return withChangeLock(p.workspaceId, async () => {
			const target = canonicalPath(resolveWorktreeEntry(p.workspaceId, p.path).abs);
			if (
				listAllWorkspaceRecords().some((workspace) => {
					const path = relative(target, canonicalPath(workspace.worktreePath));
					return (
						path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path))
					);
				})
			)
				throw new CodedError(
					"WORKSPACE_HAS_NESTED_WORKSPACES",
					"Archive the workspaces inside this folder first.",
				);
			const { path, directory } = await withUserRemoval(p.workspaceId, p.path, () =>
				deleteWorktreeEntry(p.workspaceId, p.path),
			);
			notifyWorkspacePathsChanged(p.workspaceId, [path], { subtrees: directory });
			return { ok: true } as const;
		});
	},
	"fs.rename": (p) => {
		void ensureWatch(p.workspaceId);
		return withChangeLock(p.workspaceId, async () => {
			const moved = await withUserRemoval(p.workspaceId, p.path, async () =>
				renameWorktreeEntry(p.workspaceId, p.path, p.name),
			);
			notifyWorkspacePathsChanged(p.workspaceId, [moved.from, ...moved.written], {
				subtrees: moved.directory,
			});
			return { path: moved.path };
		});
	},
	"fs.move": (p) => {
		void ensureWatch(p.sourceWorkspaceId);
		void ensureWatch(p.destinationWorkspaceId);
		const [first, second] =
			p.sourceWorkspaceId < p.destinationWorkspaceId
				? [p.sourceWorkspaceId, p.destinationWorkspaceId]
				: [p.destinationWorkspaceId, p.sourceWorkspaceId];
		const locked = <T>(operation: () => Promise<T>) =>
			first === second
				? withChangeLock(first, operation)
				: withChangeLock(first, () => withChangeLock(second, operation));
		return locked(async () => {
			prepareArtifactsDestination(p.destinationWorkspaceId, p.destinationDirectory);
			const moved = await withUserRemoval(p.sourceWorkspaceId, p.sourcePath, async () =>
				moveWorktreeEntry(p),
			);
			notifyWorkspacePathsChanged(p.sourceWorkspaceId, [moved.from], {
				subtrees: moved.directory,
			});
			notifyWorkspacePathsChanged(p.destinationWorkspaceId, moved.written);
			return { path: moved.path };
		});
	},
	"fs.reveal": (p) => {
		revealItemInFileManager(resolveWorktreeEntry(p.workspaceId, p.path).abs);
		return { ok: true };
	},
	"fs.openExternally": async (p) => {
		await openWithDefaultApp(resolveWorktreeEntry(p.workspaceId, p.path).abs);
		return { ok: true } as const;
	},
	"artifacts.list": (p) => {
		void ensureWatch(p.workspaceId);
		return listArtifacts(p.workspaceId);
	},
	"artifacts.restore": (p) =>
		withChangeLock(p.workspaceId, async () => {
			restoreArtifact(p.workspaceId, p.path);
			notifyWorkspacePathsChanged(p.workspaceId, [p.path]);
			return { ok: true } as const;
		}),
	"artifacts.discard": async (p) => {
		await discardArtifact(p.workspaceId, p.path);
		return { ok: true } as const;
	},
	"spec.graph": (p) => {
		void ensureWatch(p.workspaceId);
		return specGraph(p.workspaceId);
	},
	"todo.list": (p) => {
		return listTodos(p);
	},
	"todo.add": (p) => addTodo(p),
	"todo.update": (p) => updateTodo(p),
	"todo.remove": (p) => removeTodo(p, () => isItemUnderActiveReview(p.sessionId, p.id)),
	"todo.review": (params) => approveTodoReview(params),
	"todo.startReview": async (p) => {
		const ws = getWorkspace(p.workspaceId);
		if (!(await ensureSessionAttached(p.sessionId, p.workspaceId, ws.worktreePath)))
			throw new Error("This plan's chat is no longer on disk — can't review.");
		if (!startPlanReview(p.workspaceId, p.sessionId, p.id))
			throw new Error("This step is already being reviewed.");
		return { ok: true };
	},
	"todo.reviewAll": async (p) => {
		const ws = getWorkspace(p.workspaceId);
		if (!(await ensureSessionAttached(p.sessionId, p.workspaceId, ws.worktreePath)))
			throw new Error("This plan's chat is no longer on disk — can't review.");
		const plan = await listTodos({ workspaceId: p.workspaceId, sessionId: p.sessionId });
		const items = [
			...plan.todos,
			...plan.groups.flatMap((g) => g.todos),
			...(plan.adoptedCommits ?? []),
		];
		const targets = items.filter((it) => {
			const r = it.review;
			return (
				r !== undefined &&
				!(r.state === "reviewed" && (r.unreviewedShas?.length ?? 0) === 0) &&
				r.reviewing !== true
			);
		});
		const started = targets.filter((it) => startPlanReview(p.workspaceId, p.sessionId, it.id));
		if (started.length === 0 && planReviewRunning(p.workspaceId, p.sessionId))
			return { ok: true, total: 0, alreadyRunning: true };
		return { ok: true, total: started.length };
	},
	"todo.generateSummary": (params) => generateTodoSummary(params),
	"todo.requestFix": async (p) => {
		if (!claimItemFix(p.sessionId, p.id))
			throw new Error(`A fix request is already active for ${p.id}.`);
		try {
			const ws = getWorkspace(p.workspaceId);
			if (!(await ensureSessionAttached(p.sessionId, p.workspaceId, ws.worktreePath))) {
				throw new Error("This plan's chat is no longer on disk — can't send the fix request.");
			}
			const prepared = await withReviewLock(p.workspaceId, async () => {
				const request = requestTodoFix(p);
				try {
					const reviewId = (await getReviewSnapshot(p.workspaceId)).review.id;
					const findings = await itemFixFindings(p);
					const details = buildReviewFixDetails({
						itemId: p.id,
						itemTitle: request.itemTitle,
						reviewId,
						note: p.feedback.trim(),
						comments: findings,
					});
					if (findings.length === 0) return { ...request, fixText: request.pkg, details, findings };
					const fixText = `${request.pkg}\n\n${await buildSendPackage(p.workspaceId, findings)}`;
					await markCommentsSent(
						p.workspaceId,
						findings.map((c) => c.id),
						p.sessionId,
					);
					return { ...request, fixText, details, findings };
				} catch (error) {
					rollbackTodoFix(p, request.previous, request.requested);
					throw error;
				}
			});
			try {
				fireTodoFixPrompt(
					p,
					prepared.fixText,
					prepared.details,
					prepared.previous,
					prepared.requested,
					prepared.findings,
				);
			} catch (error) {
				if (prepared.findings.length > 0)
					rollbackSend(
						p.workspaceId,
						prepared.findings.map((c) => c.id),
						p.sessionId,
					);
				rollbackTodoFix(p, prepared.previous, prepared.requested);
				throw error;
			}
			return { ok: true } as const;
		} catch (error) {
			releaseItemFix(p.sessionId, p.id);
			throw error;
		}
	},
	"git.status": (p) => {
		void ensureWatch(p.workspaceId);
		return gitStatus(p.workspaceId, p.scope);
	},

	"git.diffFile": (p) => {
		void ensureWatch(p.workspaceId);
		return gitDiffFile(p.workspaceId, p.path, p.scope);
	},
	"git.listCommits": (params) => listCommits(params.workspaceId),
	"workspace.turns": (p) => {
		getWorkspace(p.workspaceId);
		return { turns: listTurns(p.workspaceId) };
	},
	"change.revert": (p) => {
		void ensureWatch(p.workspaceId);
		return withChangeLock(p.workspaceId, async () => ({ receipt: await revertChange(p) }));
	},
	"change.undo": (p) => {
		void ensureWatch(p.workspaceId);
		return withChangeLock(p.workspaceId, async () => ({ receipt: await undoChange(p) }));
	},
	"terminal.reserve": (p) => {
		getWorkspace(p.workspaceId);
		return { tab: reserveTerminal(p.workspaceId, p.tabKey, p.title) };
	},
	"terminal.attach": (p, ctx) => {
		return attachTerminal(p.workspaceId, p.tabKey, ctx.clientKey, p);
	},
	"terminal.list": (params) => ({
		tabs: listTerminals(params.workspaceId),
	}),
	"terminal.write": (p, ctx) => {
		const workspaceId = writeTerminal(p.id, p.data, ctx.clientKey, assertWorkspaceAcceptsInput);
		stampTerminalActivity(workspaceId, p.data);
		return { ok: true } as const;
	},
	"terminal.resize": (p, ctx) => {
		resizeTerminal(p.id, p.cols, p.rows, ctx.clientKey);
		return { ok: true } as const;
	},
	"terminal.close": (p) => {
		return closeTerminalTab(p.workspaceId, p.tabKey, p.force ?? false);
	},
	"terminal.resolvePaths": async (p, ctx) => ({
		targets: await resolveTerminalPaths(p.id, p.candidates, ctx.clientKey),
	}),
	"skill.list": async (params) => {
		const project = knownProject(params.projectId);
		return listSkillCommands(
			await projectPreviewCwd(project, params.baseRef),
			admissionContextFor(project, {}, getConfig().otherAgentSkills),
		);
	},
	"skills.state": (params) => {
		const { workspaceId } = params;
		const ws = getWorkspace(workspaceId);
		const project = listProjects().find((p) => p.id === ws.projectId);
		return listSkillCatalog(
			ws.worktreePath,
			admissionContextFor(project, ws.skillOverrides ?? {}, getConfig().otherAgentSkills),
		);
	},
	"subagent.setEnabled": (p) => {
		setSubagentEnabled(p?.name, p?.enabled);
		return { ok: true };
	},
	"subagent.list": (p) => {
		if (p.workspaceId === undefined) return listSubagentCatalog();
		const ws = getWorkspace(p.workspaceId);
		const project = listProjects().find((candidate) => candidate.id === ws.projectId);
		const admission = admissionContextFor(
			project,
			ws.skillOverrides ?? {},
			getConfig().otherAgentSkills,
		);
		return listSubagentCatalog(ws.worktreePath, admission.piResourceTrusted);
	},
	"extension.list": (_params, ctx) =>
		listExtensionCatalog(new Set(getConfig().disabledExtensions)).then((entries) =>
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < EXTENSION_CIDR_SETTINGS_PROTOCOL_VERSION
				? entries.map((entry) => ({
						...entry,
						...(entry.settings
							? {
									settings: entry.settings.filter((setting) => setting.type !== "cidr-list"),
								}
							: {}),
					}))
				: entries,
		),
	"issues.beginDesign": withIssuesSessionStartupProtocol((p) => issuesBeginDesign(p)),
	"issues.beginImplementation": withIssuesSessionStartupProtocol((p) =>
		issuesBeginImplementation(p),
	),
	"issues.approveDesign": withIssuesApprovalProtocol((p) => issuesApproveDesign(p)),
	"issues.approveImplementation": withIssuesApprovalProtocol((p) => issuesApproveImplementation(p)),
	"issues.connection": withIssuesProtocol((p) => issuesConnection(p)),
	"issues.connect": (p, ctx) => {
		if (
			p?.input?.scope === "group" &&
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < ISSUES_GROUPS_PROTOCOL_VERSION
		)
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Group Issues require a newer protocol version.",
			);
		return withIssuesAuthProtocol(issuesConnect)(p, ctx);
	},
	"issues.designApproval": withIssuesDesignApprovalProtocol((p, protocolVersion) =>
		issuesDesignApproval(p, protocolVersion),
	),
	"issues.disconnect": withIssuesProtocol((p) => issuesDisconnect(p)),
	"issues.list": withIssuesProtocol((p) => issuesList(p)),
	"issues.content": (p, ctx) => {
		if (ctx.protocolVersion !== undefined && ctx.protocolVersion < ISSUES_CONTENT_PROTOCOL_VERSION)
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue content requires a newer protocol version.",
			);
		return issuesContent(p);
	},
	"issues.detail": (p, ctx) => {
		if (ctx.protocolVersion !== undefined && ctx.protocolVersion < ISSUES_DETAIL_PROTOCOL_VERSION)
			throw new CodedError(
				"RESOURCE_UNAVAILABLE",
				"Issue details are unavailable for this protocol version.",
			);
		return issuesDetail(p);
	},
	"issues.launchDesign": withIssuesActionsProtocol((p) => issuesLaunchDesign(p)),
	"issues.launchImplementation": withIssuesActionsProtocol((p) => issuesLaunchImplementation(p)),
	"issues.publishDesign": withIssuesActionsProtocol((p) => issuesPublishDesign(p)),
	"issues.publishImplementation": withIssuesActionsProtocol((p) => issuesPublishImplementation(p)),
	"issues.repositoryAddress": withIssuesAuthProtocol((p) => issuesRepositoryAddress(p)),
	"issues.repositories": withIssuesRepositoriesProtocol((p) => issuesRepositories(p)),
	"issues.setRepositories": withIssuesRepositoriesProtocol((p) => issuesSetRepositories(p)),
	"issues.addRepository": withIssuesRepositoryJoinProtocol((p) => issuesAddRepository(p)),
	"issues.cleanupRepositories": withIssuesRepositoryJoinProtocol((p) =>
		issuesCleanupRepositories(p),
	),
	"issues.implementationHistory": (p, ctx) => {
		if ((ctx.protocolVersion ?? 0) < ISSUES_WORKSPACE_RECOVERY_PROTOCOL_VERSION)
			throw new CodedError("RESOURCE_UNAVAILABLE", "Issue history needs a newer host.");
		return issuesHost.implementationHistory(p);
	},
	"issues.implementationRecovery": (p, ctx) => {
		if ((ctx.protocolVersion ?? 0) < ISSUES_WORKSPACE_RECOVERY_PROTOCOL_VERSION)
			throw new CodedError("RESOURCE_UNAVAILABLE", "Issue recovery needs a newer host.");
		return issuesImplementationRecovery(p);
	},
	"issues.recoverImplementation": (p, ctx) => {
		if ((ctx.protocolVersion ?? 0) < ISSUES_WORKSPACE_RECOVERY_PROTOCOL_VERSION)
			throw new CodedError("RESOURCE_UNAVAILABLE", "Issue recovery needs a newer host.");
		return issuesRecoverImplementation(p);
	},
	"issues.startImplementation": withIssuesImplementationProtocol((p) =>
		issuesStartImplementation(p),
	),
	"issues.validateDesign": withIssuesActionsProtocol((p) => issuesValidateDesign(p)),
	"issues.validateImplementation": withIssuesActionsProtocol((p) =>
		issuesValidateImplementation(p),
	),

	"extension.query": (p) => extensionQueries.query(p),
	"packages.list": (p) => packagesList(p),
	"packages.install": (p) => packagesInstall(p),
	"packages.remove": (p) => packagesRemove(p),
	"packages.update": (p) => packagesUpdate(p),
	"packages.checkUpdates": (p) => packagesCheckUpdates(p),
	"packages.setResourceEnabled": (p) => packagesSetResourceEnabled(p),
	"packages.reveal": (p) => packagesReveal(p),
	"extensions.remove": (p) => extensionsRemove(p),
	"extensions.update": (p) => extensionsUpdate(p),
	"extensions.checkUpdates": (p) => extensionsCheckUpdates(p),
	"extensions.browse": (p) => extensionsBrowse(p),
	"locales.list": () => readLocalLocales(),
	"locales.reveal": () => revealDataFolder(localesDir()),
	"themes.list": () => readUserThemes(),
	"themes.reveal": () => revealDataFolder(themesDir()),
	"fonts.list": () => readUserFonts(),
	"attachments.copyLocal": (p) => copyLocalAttachment(p.workspaceId, p.path),
	"fonts.installed": () => listInstalledFonts(),
	"fonts.reveal": () => revealDataFolder(fontsDir()),
	"speech.install": (p) => {
		if (!isSpeechModel(p.model)) throw new Error("unknown voice model");
		installSpeech(p.model);
		return { ok: true };
	},
	"speech.cancelInstall": () => {
		cancelSpeechInstall();
		return { ok: true };
	},
	"speech.remove": async () => {
		await removeSpeech();
		return { ok: true };
	},
	"project.acknowledgeSkills": (p) => {
		repositoryProject(p.id);
		return acknowledgeProjectSkills(p.id, p.names);
	},
	"project.setSkillEnabled": (p) => {
		repositoryProject(p.id);
		return setProjectSkillEnabled(p.id, p.name, p.enabled);
	},
	"project.aliasSkills": (params) => {
		const { projectId } = params;
		const project = listProjects().find((p) => p.id === projectId);
		if (!project) throw new Error(`Unknown project: ${projectId}`);
		return listProjectAliasSkillNames(project.path);
	},
	"project.trustSummary": (params) => {
		const { projectId } = params;
		const project = listProjects().find((p) => p.id === projectId);
		if (!project) throw new Error(`Unknown project: ${projectId}`);
		return projectTrustSummary(project.path);
	},
	"project.setGroupEnabled": (p) => {
		repositoryProject(p.id);
		return setProjectGroupEnabled(p.id, p.group, p.enabled);
	},
	"project.skills": (params) => {
		const { projectId } = params;
		const project = listProjects().find((p) => p.id === projectId);
		if (!project) throw new Error(`Unknown project: ${projectId}`);
		return listSkillCatalog(
			project.path,
			admissionContextFor(project, {}, getConfig().otherAgentSkills),
		);
	},
	"workspace.setSkillOverride": (p) => {
		return setWorkspaceSkillOverride(p.id, p.name, p.override);
	},
	"workspace.setSubagentsOverride": (p) => {
		const workspace = setWorkspaceSubagentsOverride(p.id, p.override);
		refreshSubagentTools(p.id);
		return workspace;
	},
	"workspace.setSubagentMaxConcurrent": (p) => {
		const workspace = setWorkspaceSubagentMaxConcurrent(p.id, p.value);
		refreshSubagentConcurrency(p.id);
		return workspace;
	},
	"workspace.setDiffBase": (p) => {
		return setWorkspaceDiffBase(p.id, p.ref);
	},
	"workspace.watchReady": (p) => {
		return ensureWatch(p.workspaceId, { prewarm: p.prewarm === true });
	},
	"session.reloadResources": async (params) => {
		await reloadSessionResources(params.sessionId);
		return { ok: true } as const;
	},
	"session.create": async (p) => {
		const ws = getWorkspace(p.workspaceId);
		if (isChatWorkspace(ws)) {
			const { workspace: _workspace, ...created } = await recoverChatSession(ws.id, p);
			return created;
		}
		return startChatSession(ws, p, { pick: true });
	},
	"session.prompt": (p) => {
		return sendUserMessage(p.sessionId, () => promptSession(p.sessionId, p.text, p.images));
	},
	"session.steer": (p) => {
		return sendUserMessage(p.sessionId, () => steerSession(p.sessionId, p.text, p.images));
	},
	"session.followUp": (p) => {
		return sendUserMessage(p.sessionId, () => followUpSession(p.sessionId, p.text, p.images));
	},
	"session.clearQueue": (p) => clearQueueSession(p.sessionId, p.requireTextOnly),
	"session.removeQueued": (p) => removeQueuedSession(p.sessionId, p.kind, p.index),
	"session.abort": async (p) => {
		const stopping = abortSession(p.sessionId, p.restoreQueue);

		const restoredQueue = await stopping;
		return {
			ok: true,
			...(restoredQueue ? { restoredQueue } : {}),
		} as const;
	},
	"session.dispose": async (params) => {
		const { sessionId } = params;
		await removeSession(sessionId);

		return { ok: true } as const;
	},
	"session.delete": async (p) => {
		assertSessionDeletable(p.workspaceId);
		await deleteSession(p.sessionId, p.workspaceId, getWorkspace(p.workspaceId).worktreePath);
		await removeSessionTodoWindows(p);
		return { ok: true } as const;
	},
	"session.rename": async (p) => {
		await renameSession(
			p.sessionId,
			p.workspaceId,
			getWorkspace(p.workspaceId).worktreePath,
			p.title,
		);
		return { ok: true } as const;
	},
	"session.setModel": async (p) => {
		noteRecentModel(await setSessionModel(p.sessionId, p.model));
		return { ok: true } as const;
	},
	"session.disableServerFallback": (p) => disableSessionServerFallback(p.sessionId),
	"session.setThinkingLevel": (p) => {
		setSessionThinkingLevel(p.sessionId, p.level);
		return { ok: true } as const;
	},
	"session.compact": async (p) => {
		await compactSession(p.sessionId, p.instructions);
		return { ok: true } as const;
	},
	"session.getStats": (params) => getSessionStats(params.sessionId),
	"session.getContextBreakdown": (params) => getContextBreakdown(params.sessionId),
	"session.getCommands": (params) => getSessionCommands(params.sessionId),
	"session.list": async (params, ctx) => {
		const { workspaceId } = params;
		if (!seesChats(ctx.protocolVersion) && isChatWorkspaceId(workspaceId)) {
			throw new Error(`Unknown workspace: ${workspaceId}`);
		}
		const summaries = await listSessions(workspaceId, getWorkspace(workspaceId).worktreePath);
		return summaries.map((summary) => {
			try {
				return {
					...summary,
					openTodos: countOpenTodos({ workspaceId, sessionId: summary.sessionId }),
				};
			} catch {
				return summary;
			}
		});
	},
	"session.stateList": async (_params, ctx) => {
		const records = await sharedSessionStateList();
		return records.filter(
			(record) =>
				(seesChats(ctx.protocolVersion) || !isChatWorkspaceId(record.workspaceId)) &&
				(ctx.protocolVersion === undefined ||
					ctx.protocolVersion >= GROUP_WORKSPACE_PROTOCOL_VERSION ||
					getWorkspace(record.workspaceId).kind !== "group"),
		);
	},
	"session.acknowledgeCompletion": (p) => {
		return acknowledgeCompletion(p.sessionId, p.completionId);
	},
	"session.nudge": async (p) => {
		const workspace = getWorkspace(p.workspaceId);
		const attachedWorkspaceId = getSessionWorkspaceId(p.sessionId);
		if (
			(attachedWorkspaceId !== undefined && attachedWorkspaceId !== p.workspaceId) ||
			(attachedWorkspaceId === undefined &&
				!(await ensureSessionAttached(p.sessionId, p.workspaceId, workspace.worktreePath)))
		) {
			throw new Error(`Unknown session: ${p.sessionId}`);
		}
		if (!isControlMessage(p.text)) throw new Error("Session nudge must be a control message");
		const nudge = nudgeSession(p.sessionId, p.text, p.images);
		if (nudge.disposition !== "needs_input") {
			await ackSend(nudge.send());
		}
		return { disposition: nudge.disposition };
	},
	"session.activityList": () => [],
	"session.getMessages": (p) => {
		return getSessionMessages(p.sessionId, p.workspaceId, getWorkspace(p.workspaceId).worktreePath);
	},
	"mcp.list": (params) => mcpList(params),
	"mcp.add": (params) => mcpAdd(params),
	"mcp.update": (params) => mcpUpdate(params),
	"mcp.remove": (params) => mcpRemove(params),
	"mcp.setProjectOverride": (params) => mcpSetProjectOverride(params),
	"mcp.revokeToolGrant": (params) => mcpRevokeToolGrant(params),
	"mcp.setSessionOverride": (params) => mcpSetSessionOverride(params),
	"mcp.approve": (params) => mcpApprove(params),
	"mcp.shareWithRepo": (params) => mcpShareWithRepo(params),
	"mcp.setUserServer": (params) => mcpSetUserServer(params),
	"mcp.reconnect": (params) => mcpReconnect(params),
	"mcp.login": (params, ctx) => mcpLogin(params, ctx.clientKey),
	"mcp.logout": (params, ctx) => mcpLogout(params, ctx.clientKey),
	"mcp.readOutput": (params) => mcpReadOutput(params),
	"mcp.readLog": (params) => mcpReadLog(params),
	"mcp.testConnection": (params, ctx) => mcpTestConnection(params, ctx.clientKey),
	"session.resources": (params) => {
		const p = resourceParams(params, ["workspaceId", "sessionId"]);
		return getSessionResources(p.workspaceId, p.sessionId, resourceCwd(p.workspaceId));
	},
	"session.resourceHistory": (params) => {
		const { workspaceId, sessionId, ...request } = resourceHistoryParams(params);
		return getResourceHistoryPage(workspaceId, sessionId, resourceCwd(workspaceId), request);
	},
	"backgroundCommand.output": (params) => {
		const p = resourceParams(params, ["workspaceId", "sessionId", "commandId"]);
		return readBackgroundCommandOutput(
			p.workspaceId,
			p.sessionId,
			p.commandId,
			resourceCwd(p.workspaceId),
		);
	},
	"backgroundCommand.stop": async (params) => {
		const p = resourceParams(params, ["workspaceId", "sessionId", "commandId"]);
		await stopBackgroundCommand(
			p.workspaceId,
			p.sessionId,
			p.commandId,
			resourceCwd(p.workspaceId),
		);
		return { ok: true } as const;
	},
	"subagent.stop": async (params) => {
		const p = resourceParams(params, ["workspaceId", "parentSessionId", "childSessionId"]);
		await stopSubagent(
			p.workspaceId,
			p.parentSessionId,
			p.childSessionId,
			resourceCwd(p.workspaceId),
		);
		return { ok: true } as const;
	},
	"subagent.stopAll": async (params) => {
		const p = resourceParams(params, ["workspaceId", "parentSessionId"]);
		const targeted = await stopAllSubagents(
			p.workspaceId,
			p.parentSessionId,
			resourceCwd(p.workspaceId),
		);
		return { ok: true, targeted } as const;
	},
	"subagent.getTranscript": async (p) => {
		const workspace = getWorkspace(p.workspaceId);
		await ensureSessionAttached(p.parentSessionId, p.workspaceId, workspace.worktreePath).catch(
			() => false,
		);
		return readChildTranscript(p.workspaceId, p.parentSessionId, p.childSessionId);
	},
	"session.extUiReply": (params) => {
		resolveExtUi(params.response);
		return { ok: true } as const;
	},
	"session.respondToTool": (p) => deliverToolResponse(p.sessionId, p.toolCallId, p.response),
	"session.answerQuestion": (p) => deliverToolResponse(p.sessionId, p.toolCallId, p.result),
	"model.list": () => listAvailableModels(),
	"model.clampThinking": async (p) => {
		return { level: await clampThinkingForModel({ provider: p.provider, id: p.id }, p.level) };
	},
	"model.refresh": (p) => {
		return refreshAvailableModels(p.force === true);
	},
	"model.contextSettings": () => listModelContextSettings(),
	"model.setContextWindow": (p) => {
		return setModelContextWindow(p.target, p.contextWindow);
	},
	"cacheWarming.get": () => readCacheWarmingSetting(),
	"cacheWarming.set": (p) => writeCacheWarmingMode(p.mode),
	"customEndpoints.list": () => listCustomEndpoints(),
	"customEndpoints.probe": (p) => probeCustomEndpoint(p),
	"customEndpoints.save": (p) => saveCustomEndpoint(p),
	"customEndpoints.remove": (p) => removeCustomEndpoint(p.id),
	"model.default": () => resolveNewChatModel({}),
	"provider.status": () => getProviderStatus(),
	"provider.detect": async () => ({ accounts: await detectAccounts() }),
	"provider.loginStart": (p) => {
		const type = p.type ?? "oauth";

		const handle = startLogin(p.providerId, type);

		return handle;
	},
	"provider.loginReply": (reply, ctx) => {
		if (isMcpLoginId(reply.loginId)) replyMcpProbe(reply.loginId, ctx.clientKey, reply.value);
		else resolveLogin(reply);
		return { ok: true } as const;
	},
	"provider.loginCancel": (params, ctx) => {
		const { loginId } = params;
		if (isMcpLoginId(loginId)) {
			cancelMcpProbe(loginId, ctx.clientKey);
			return { ok: true } as const;
		}

		cancelLogin(loginId);
		return { ok: true } as const;
	},
	"provider.logout": async (params) => {
		await logoutProvider(params.providerId);
		return { ok: true } as const;
	},
	"provider.disableWarning": async () => {
		await disableAnthropicExtraUsageWarning();
		return { ok: true } as const;
	},
	"provider.jbcentralConnect": () => connectJbcentral(),
	"provider.jbcentralDisconnect": () => disconnectJbcentral(),
	"provider.jbcentralStartProxy": () => startProxyJbcentral(),
	"provider.jbcentralLogin": () => jbcentralLogin(),
	"provider.jbcentralUpdate": () => updateJbcentral(),
	"provider.jbcentralQuota": (params) => {
		const config = getConfig();
		if (!config.jbcentralQuotaEnabled) return { state: "hidden" } as const;
		return getJbcentralQuota({
			maxAgeMs: config.jbcentralQuotaRefreshSeconds * 1_000,
			force: params.force === true,
		});
	},
	"host.update": (_params, ctx) => {
		if (!ctx.runHostUpdate) throw new Error("Host update is unavailable.");
		ctx.runHostUpdate();
		return { ok: true } as const;
	},
	"settings.update": (params, ctx) => {
		const config = params.config;
		if (
			ctx.protocolVersion !== undefined &&
			ctx.protocolVersion < EXTENSION_CIDR_SETTINGS_PROTOCOL_VERSION &&
			config.extensionSettings &&
			Object.values(config.extensionSettings).some(
				(settings) =>
					typeof settings === "object" &&
					settings !== null &&
					Object.values(settings).some(Array.isArray),
			)
		) {
			throw new Error("CIDR extension settings require protocol v150");
		}
		return ctx.updateSettings ? ctx.updateSettings(config) : updateConfig(config);
	},
	"connection.get": (_params, ctx) => {
		if (!ctx.connectionStatus) throw new Error("Connection status is unavailable.");
		return ctx.connectionStatus();
	},
	"environment.get": () => hostEnvironmentStatus(),
	"environment.update": (params) => updateHostEnvironment(params.environment),

	"history.search": (p, ctx) => {
		const { filter, labels } = buildHistoryScope(
			p.scope,
			listProjects(),
			(projectId) => listWorkspaceRecords(projectId),
			historyHiddenCwd(ctx.protocolVersion),
		);
		return getHistoryIndex().search({
			query: p.query,
			filter,
			labels,
			limit: clampLimit(p.limit),
		});
	},

	"repeatHint.report": (p) => {
		reportRepeatHint(p.action, p.fingerprint);
		return { ok: true };
	},
	"history.repeat": (p) =>
		checkRepeat({
			text: p.text,
			...(p.sessionId ? { sessionId: p.sessionId } : {}),
			...authoringCwd(p),
		}),

	"authoring.targets": (p) => authoringTargetsFor(authoringCwd(p, true).cwd),
	"skill.create": (p) =>
		createSkillFor({
			scope: p.scope,
			name: p.name,
			content: p.content,
			...authoringCwd(p, true),
			...(p.sessionId ? { sessionId: p.sessionId } : {}),
		}),
	"rule.append": (p) =>
		appendRuleFor({
			scope: p.scope,
			text: p.text,
			...authoringCwd(p, true),
			...(p.sessionId ? { sessionId: p.sessionId } : {}),
		}),

	"search.query": (p, ctx) => hostSearch().query(p, { chats: seesChats(ctx.protocolVersion) }),
	"search.text": (p, ctx) =>
		hostSearch().text(ctx.clientKey, p, (batch) => publishSearchText(ctx.clientKey, batch)),
	"search.preview": (p, ctx) => hostSearch().preview(p, { chats: seesChats(ctx.protocolVersion) }),

	"review.get": async (p) => {
		void ensureWatch(p.workspaceId);
		return markClientStale(await getReviewSnapshot(p.workspaceId), p.workspaceId);
	},
	"review.commentAdd": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			return addComment(p);
		});
	},
	"review.commentUpdate": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			const updated = await updateComment(p);
			if (updated.origin?.todoId)
				await clearChangesRequestedIfResolved({
					workspaceId: p.workspaceId,
					sessionId: updated.origin.sessionId,
					id: updated.origin.todoId,
				});
			return updated;
		});
	},
	"review.commentDelete": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			const origin = (await getReviewSnapshot(p.workspaceId)).comments.find(
				(c) => c.id === p.id,
			)?.origin;
			await deleteComment(p.workspaceId, p.id);
			// A changes_requested verdict must not outlive its findings: if this was the item's last open
			// finding, drop the verdict back to unreviewed.
			if (origin?.todoId)
				await clearChangesRequestedIfResolved({
					workspaceId: p.workspaceId,
					sessionId: origin.sessionId,
					id: origin.todoId,
				});
			return { ok: true } as const;
		});
	},
	"review.fileDone": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			await markFileDone(p.workspaceId, p.path);
			return { ok: true } as const;
		});
	},
	"review.close": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			await clearReview(p.workspaceId);
			return { ok: true } as const;
		});
	},
	"review.sendComment": (p) => {
		return withReviewLock(p.workspaceId, async () =>
			sendToFileChat(p.workspaceId, await sendableComments(p.workspaceId, [p.id]), p),
		);
	},
	"review.sendBatch": (p) => {
		return withReviewLock(p.workspaceId, async () => {
			const comments = await sendableComments(p.workspaceId, p.commentIds);
			const sessions: ReviewSendResult[] = [];
			for (const group of reviewSendGroups(comments, p.sessionId)) {
				sessions.push(await sendToFileChat(p.workspaceId, group, p));
			}
			if (sessions.length === 0) throw new Error("No draft comments to send.");
			return { sessions };
		});
	},
	"template.list": async (params) => ({
		templates: listTemplates(await resolveTemplateReadDirs(params)),
	}),
	"template.get": async (p) => getTemplate(await resolveTemplateReadDirs(p), p.name, p.scope),
	"template.save": async (p) => {
		const dirs = templateDirs(p.workspaceId ? getWorkspace(p.workspaceId).worktreePath : undefined);
		const template = saveTemplate(dirs, p.scope, p.name, p.content, { create: p.create === true });
		if (!p.sessionId) return template;
		const expect = { command: template.name, path: template.filePath };
		return { ...template, reload: await reloadAfterSave(p.sessionId, expect) };
	},
	"template.delete": (p) => {
		const dirs = templateDirs(p.workspaceId ? getWorkspace(p.workspaceId).worktreePath : undefined);
		deleteTemplate(dirs, p.scope, p.name);
		return { ok: true } as const;
	},
};

function isWsMethod(method: string): method is WsMethodName {
	return Object.hasOwn(handlers, method);
}

function dispatch<M extends WsMethodName>(method: M, params: WsParams<M>, ctx: RequestContext) {
	return handlers[method](params, ctx);
}

export function requestMethodDiagnostic(method: string): string {
	return isWsMethod(method) ? method : "unknown method";
}

export function shouldRefreshOpenReview(allowCached: boolean | undefined): boolean {
	return allowCached !== true;
}

export function openReviewForClient(
	review: OpenBranchReview | null,
	protocolVersion: number | undefined,
): OpenBranchReview | null {
	if (
		!review ||
		protocolVersion === undefined ||
		protocolVersion >= WORKSPACE_SETTLE_PROTOCOL_VERSION
	)
		return review;
	return review.state === undefined || review.state === "open" ? review : null;
}

/** Git- and review-backed methods keyed by a workspace: a chat without a project is refused at the door, before any git work. */
const REPOSITORY_ONLY_METHODS: ReadonlySet<WsMethodName> = new Set<WsMethodName>([
	"git.status",
	"git.diffFile",
	"git.listCommits",
	"workspace.turns",
	"workspace.diffStats",
	"workspace.setDiffBase",
	"change.revert",
	"change.undo",
	"pr.preview",
	"pr.generate",
	"pr.ready",
	"pr.merge",
	"pr.reopen",
	"pr.open",
	"review.get",
	"review.commentAdd",
	"review.commentUpdate",
	"review.commentDelete",
	"review.fileDone",
	"review.close",
	"review.sendComment",
	"review.sendBatch",
	"todo.review",
	"todo.startReview",
	"todo.reviewAll",
	"todo.requestFix",
	"spec.graph",
]);

/** Doors that start or attach a session or a terminal: a chat being deleted, or whose deletion is pending, refuses them. */
const CHAT_RESOURCE_DOORS: ReadonlySet<WsMethodName> = new Set<WsMethodName>([
	"chat.continue",
	"session.create",
	"session.getMessages",
	"session.nudge",
	"session.resources",
	"backgroundCommand.output",
	"backgroundCommand.stop",
	"subagent.stop",
	"subagent.stopAll",
	"terminal.reserve",
	"terminal.attach",
]);

function paramWorkspaceId(params: unknown, orId: boolean): string | null {
	if (!params || typeof params !== "object") return null;
	const { workspaceId, id } = params as { workspaceId?: unknown; id?: unknown };
	if (typeof workspaceId === "string") return workspaceId;
	return orId && typeof id === "string" ? id : null;
}

function refuseRepositoryOnlyForChats(method: WsMethodName, params: unknown): void {
	if (!REPOSITORY_ONLY_METHODS.has(method)) return;
	const candidate = paramWorkspaceId(params, true);
	if (candidate === null) return;
	let workspace: Workspace;
	try {
		workspace = getWorkspace(candidate);
	} catch {
		return;
	}
	if (method === "spec.graph" && workspace.kind === "group") return;
	assertNotChatWorkspace(workspace, "asked about git, changes, reviews or pull requests");
}

export async function handleRequest(
	method: string,
	params: unknown,
	ctx: RequestContext,
): Promise<unknown> {
	if (!isWsMethod(method)) throw new Error(`Unknown method: ${method}`);
	if (
		ctx.protocolVersion !== undefined &&
		ctx.protocolVersion < GROUP_WORKSPACE_PROTOCOL_VERSION &&
		params &&
		typeof params === "object"
	) {
		const workspaceId = paramWorkspaceId(params, true);
		const workspace =
			workspaceId === null
				? undefined
				: listAllWorkspaceRecords().find((row) => row.id === workspaceId);
		const projectId = (params as { projectId?: unknown }).projectId;
		if (
			workspace?.kind === "group" ||
			listProjects().some((project) => project.id === projectId && project.kind === "group")
		)
			throw new CodedError("RESOURCE_UNAVAILABLE", "Group workspaces need a newer client.");
	}
	refuseRepositoryOnlyForChats(method, params);
	if (CHAT_RESOURCE_DOORS.has(method)) {
		const workspaceId = paramWorkspaceId(params, false);
		if (workspaceId !== null) assertChatOpen(workspaceId);
	}
	return dispatch(method, params as WsParams<typeof method>, ctx);
}

function supportsBranchStatus(protocolVersion: number | undefined): boolean {
	return protocolVersion === undefined || protocolVersion >= BRANCH_STATUS_PROTOCOL_VERSION;
}
