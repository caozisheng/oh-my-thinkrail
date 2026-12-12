export {
	attachmentFailureText,
	type PromptFileUploadOptions,
	supportsChatAttachments,
	uploadPromptFiles,
} from "./attachments";

export { errorText } from "./errorText";
export { hostUrl, uploadUserFont } from "./fonts";
export {
	requestMcpList,
	requestUserMcpList,
	supportsUserMcp,
	type UserMcpListMethod,
	watchMcpChatReload,
	watchMcpWorkspace,
} from "./mcp";
export { RequestError, RequestTimeoutError, wsErrorCode } from "./requestError";
export {
	createSessionWithSkillBaseline,
	getSessionMessagesWithSkillBaseline,
	prewarmWorkspaceSkillLoad,
	reloadSessionResourcesWithSkillBaseline,
} from "./skillLoad";
export { openSpeechSocket } from "./speech";
export type { ConnectionStatus, TransportOptions } from "./transport";
export {
	getTransport,
	initTransport,
	refreshExtensionCatalog,
	rememberPullRequestFilter,
	respondToTool,
	runHostUpdate,
	supportsChangeMutations,
	supportsExtensionCidrSettings,
	supportsExtensionQuery,
	supportsExtensionSettings,
	supportsFonts,
	supportsHostUpdateRun,
	supportsKeybindings,
	supportsPiPackages,
	supportsPlanReview,
	supportsPlanSummaryGeneration,
	supportsPullRequestReview,
	supportsRichAnchors,
	supportsSpeech,
	supportsTextSearch,
	supportsToolResponses,
	supportsTurnChanges,
	supportsUserThemes,
	transportEndpointIdentity,
	updateKeybindings,
} from "./wireTransport";
