export * from "./agent";
export * from "./agents";
export type {
	ConnectorAuthorizationDecision,
	ConnectorAuthorizationRequest,
	ConnectorEventActor,
	ConnectorEventContext,
	ConnectorHookEvent,
	ConnectorHookEventName,
} from "./connectors/events";
export {
	ConnectorAuthorizationDecisionSchema,
	ConnectorAuthorizationRequestSchema,
	ConnectorEventActorSchema,
	ConnectorEventContextSchema,
	ConnectorHookEventNameSchema,
	ConnectorHookEventSchema,
} from "./connectors/events";
export type * from "./connectors/options";
export type {
	ActiveConnectorRecord,
	ConfiguredConnectorRecord,
	ConnectorCatalogEntry,
	ConnectorChannel,
	ConnectorChannelsResponse,
	ConnectorFieldCondition,
	ConnectorFieldDef,
	ConnectorPlatformDef,
	ConnectorSecurityDef,
	ConnectorSecurityFieldDef,
} from "./connectors/platforms";
export {
	buildConnectorConnectArgs,
	CONNECTOR_CATALOG,
	CONNECTOR_PLATFORMS,
	connectorChannelsFromPlatforms,
	listConnectorCatalog,
	mergeConnectorConnectArgs,
	shouldIncludeConnectorField,
} from "./connectors/platforms";
export type {
	ConnectorStartRequest,
	ConnectorStartResult,
	ConnectorStopRequest,
	ConnectorStopResultPayload,
	SupervisedConnectorOrigin,
	SupervisedConnectorRecord,
	SupervisedConnectorState,
} from "./connectors/supervision";
export type {
	AutomationEventEnvelope,
	CronEventSpec,
	CronOneOffSpec,
	CronScheduleSpec,
	CronSpec,
	CronSpecCommonFields,
	CronSpecExtensionKind,
	CronSpecMode,
	CronSpecModelSelection,
	CronSpecParseResult,
	CronTriggerKind,
} from "./cron";
export type { Disposable } from "./dispose";
export { disposeAll, registerDisposable } from "./dispose";
export type {
	ClientContext,
	ClientName,
	ExtensionContext,
	UserContext,
	WorkspaceContext,
} from "./extensions/context";
export type {
	AgentExtensionApi,
	AgentExtensionAutomationContext,
	AgentExtensionAutomationEventType,
	AgentExtensionCapability,
	AgentExtensionCommand,
	AgentExtensionCommandResult,
	AgentExtensionHooks,
	AgentExtensionMcpEnv,
	AgentExtensionMcpEnvValue,
	AgentExtensionMcpServer,
	AgentExtensionMcpSseTransport,
	AgentExtensionMcpStdioTransport,
	AgentExtensionMcpStreamableHttpTransport,
	AgentExtensionMcpTransport,
	AgentExtensionMessageBuilder,
	AgentExtensionProvider,
	AgentExtensionRegistry,
	AgentExtensionRule,
	AgentExtensionRuleContribution,
	AgentExtensionSessionContext,
	ContributionRegistryExtension,
	ContributionRegistryOptions,
	PluginManifest,
	PluginSetupContext,
} from "./extensions/contribution-registry";
export {
	ContributionRegistry,
	createContributionRegistry,
	normalizePluginManifest,
} from "./extensions/contribution-registry";
export { PLUGIN_FILE_EXTENSIONS } from "./extensions/plugin";
export type {
	ExtensionHookAdmissionDecision,
	ExtensionHookAdmissionObservation,
	ExtensionHookAdmissionReason,
	ManagedExtensionHookClass,
	OperatorExtensionHookAdmissionPolicy,
} from "./extensions/extension-hook-admission";
export {
	isManagedAfterToolRoute,
	isResultTransformScopeDecline,
	resolveExtensionHookAdmission,
} from "./extensions/extension-hook-admission";
export {
	FEATURE_FLAGS,
	FeatureFlag,
	FeatureFlagDefaultValue,
	type FeatureFlagPayload,
	type FeatureFlagsAndPayloads,
	type FeatureFlagsContext,
	type FeatureFlagsSettings,
	type IFeatureFlagsProvider,
} from "./feature-flags";
export type { HookControl } from "./hooks/contracts";
export type {
	AgentAbortHookPayload,
	AgentEndHookPayload,
	AgentErrorHookPayload,
	AgentResumeHookPayload,
	AgentStartHookPayload,
	HookEventName,
	HookEventPayload,
	HookEventPayloadBase,
	PostToolUseData,
	PreCompactData,
	PreCompactHookPayload,
	PreToolUseData,
	PromptSubmitHookPayload,
	SessionShutdownHookPayload,
	TaskCancelData,
	TaskCompleteData,
	TaskResumeData,
	TaskStartData,
	ToolCallHookPayload,
	ToolResultHookPayload,
	UserPromptSubmitData,
} from "./hooks/events";
export {
	HookEventNameSchema,
	HookEventPayloadSchema,
	parseHookEventPayload,
} from "./hooks/events";
export * from "./hub";
export type {
	AiSdkFormatterMessage,
	AiSdkFormatterMessageRole,
	AiSdkFormatterPart,
	AiSdkMessage,
	AiSdkMessagePart,
} from "./llms/ai-sdk-format";
export {
	EMPTY_CONTENT_TEXT,
	formatMessagesForAiSdk,
	sanitizeSurrogates,
	toAiSdkToolResultOutput,
} from "./llms/ai-sdk-format";
export * from "./llms/gateway";
export {
	type Base64MediaValidationFailure,
	type Base64MediaValidationResult,
	type Base64MediaValidationSuccess,
	createMediaBudgetState,
	DEFAULT_MAX_IMAGE_BASE64_BYTES,
	DEFAULT_MAX_IMAGE_DECODED_BYTES,
	DEFAULT_MAX_IMAGE_ENCODED_BYTES,
	DEFAULT_MAX_TOTAL_MEDIA_BYTES,
	type GeneratedMedia,
	type GeneratedMediaModality,
	GeneratedMediaModalitySchema,
	GeneratedMediaSchema,
	type GeneratedMediaSource,
	GeneratedMediaSourceSchema,
	generatedMediaModalityFromMediaType,
	IMAGE_OMITTED_PLACEHOLDER,
	IMAGE_UNSUPPORTED_PLACEHOLDER,
	type ImageMediaLimits,
	type ImageMediaValidationFailure,
	type ImageMediaValidationResult,
	type ImageMediaValidationSuccess,
	imageBase64DecodedByteLength,
	imageBase64EncodedByteLength,
	imageBase64LengthForDecodedBytes,
	imageFileMaxDecodedBytesForBase64Limit,
	isBase64Char,
	isCanonicalBase64,
	isGeneratedMedia,
	type MediaBudgetOptions,
	type MediaBudgetState,
	type ResolvedMediaBudget,
	reserveImageMediaBytes,
	resolveMediaBudget,
	SUPPORTED_IMAGE_MEDIA_TYPES,
	validateAndReserveBase64Media,
	validateAndReserveImageMedia,
	validateImageMedia,
} from "./llms/media";
export type {
	ContentBlock,
	FileContent,
	ImageContent,
	MediaContent,
	Message,
	MessageRole,
	MessageWithMetadata,
	RedactedThinkingContent,
	TextContent,
	ThinkingContent,
	ToolDefinition,
	ToolResultAcquisition,
	ToolResultContent,
	ToolUseContent,
} from "./llms/messages";
export {
	ApiFormat,
	ApiFormatSchema,
	type ChatCompatibleModelDescriptor,
	type ChatModelModalities,
	isChatCompatibleModel,
	isTranscriptionModel,
	type ModelCapability,
	ModelCapabilitySchema,
	type ModelInfo,
	ModelInfoSchema,
	type ModelMetadata,
	ModelMetadataSchema,
	type ModelModalities,
	ModelModalitiesSchema,
	type ModelModality,
	ModelModalitySchema,
	type ModelOperation,
	type ModelOperationMode,
	ModelOperationModeSchema,
	ModelOperationSchema,
	type ModelPricing,
	ModelPricingSchema,
	type ModelStatus,
	ModelStatusSchema,
	modelHasCapability,
	modelProducesImages,
	modelSupportsImageInput,
	modelSupportsToolCalling,
	requiresSignedReasoningCapability,
	supportsChatModalities,
	type ThinkingConfig,
	ThinkingConfigSchema,
	usesImageGenerationOperation,
} from "./llms/model-info";
export { mergeModelOptions } from "./llms/model-options";
export * from "./llms/model-tools";
export {
	DEFAULT_REASONING_EFFORT,
	REASONING_EFFORT_RATIOS,
	resolveEffectiveReasoningEffort,
	resolveReasoningBudgetFromRatio,
	resolveReasoningEffortRatio,
} from "./llms/reasoning-effort";
export {
	type ModelReasoningOption,
	ModelReasoningOptionSchema,
	REASONING_LEVELS,
	type ReasoningEffort,
	ReasoningEffortSchema,
	type ReasoningLevel,
	ReasoningLevelSchema,
} from "./llms/reasoning-options";
// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01, A2): the
// SINGLE destination-specific replay-eligibility authority. The wire gate
// and the request-budget authority consume this one decision.
export {
	extractReasoningOriginAuthority,
	mayReplayOpaqueReasoning,
	REASONING_ORIGIN_AUTHORITY_KEY,
} from "./llms/reasoning-replay-eligibility";
export {
	assertProviderRequestWithinBudget,
	estimateProviderRequestInputTokens,
	omitUnauthorizedReasoningBlocks,
	type ProviderRequestBudgetInput,
	type ProviderVisibleProjectionOptions,
	TaskContractBudgetError,
	toPersistedToolResultContent,
	toProviderVisibleMessages,
} from "./llms/request-budget";
export { serializeAbortReason } from "./llms/requests";
export {
	aggregateSessionCacheAccounting,
	bindCacheAttemptEvidence,
	computeCacheEconomics,
	computeCacheReadShare,
	deriveInputAccountingSemantics,
	formatCompactCacheHeader,
	formatCompactTokenCount,
	isProviderPromptCacheMechanism,
	isPromptCacheShareMechanism,
	LOCAL_CACHE_MECHANISMS,
	normalizeCacheAccounting,
	partitionCacheAttempts,
	type CacheAccountingAnomaly,
	type CacheAccountingAnomalyKind,
	type CacheAccountingAttempt,
	type CacheAccountingInput,
	type CacheAttemptEvidence,
	type CacheAttemptIdentity,
	type CacheAvailability,
	type CacheEconomics,
	type CacheMechanism,
	type CachePricingRates,
	type CacheReadShareResult,
	type CanonicalCacheAccounting,
	type CanonicalQuantityProvenance,
	type CanonicalQuantityProvenanceMap,
	type CompactCacheHeaderSection,
	type CostAvailability,
	type CostProvenance,
	type InputAccountingSemantics,
	type ObservedCacheCounters,
	type SessionCacheAccounting,
} from "./llms/cache-economics-accounting";
export {
	CHARS_PER_TOKEN,
	createImageAwareReplacer,
	ESTIMATED_TOKENS_PER_IMAGE,
	estimateRequestInputTokens,
	estimateTokens,
	type TokenEstimatedRequest,
} from "./llms/tokens";
export type {
	CommandExecutionPlan,
	CommandExecutionPlanEntry,
	FactoryBindingProbeCapability,
	FilesystemCreateOnlyCapability,
	InternalExecutionCapability,
	LearnReceivingBinding,
	ToolApprovalRequest,
	ToolApprovalResult,
	ToolCallExecutionCapability,
	ToolCallRecord,
	ToolPolicy,
} from "./llms/tools";
export {
	HOST_POLICY_REFUSAL_REASONS,
	POLICY_REFUSAL_RECOVERY,
	POLICY_REFUSAL_STATUS,
	TOOL_REJECTION_SUFFIX,
	ToolCallRecordSchema,
	USER_REJECTED_TOOL_REASON,
	createPolicyRefusal,
	decodePolicyRefusal,
	formatPolicyRefusalMessage,
	formatUnknownHostPolicyDenialMessage,
	isHostPolicyRefusalReason,
} from "./llms/tools";
export type { PolicyRefusal } from "./llms/tools";
export type { StreamingAudioTranscriptionSession } from "./llms/transcription";
export {
	type BasicLogger,
	type BasicLogMetadata,
	noopBasicLogger,
} from "./logging/logger";
export * from "./mcp";
export { getErrorCode, getErrorMessage } from "./parse/error";
export {
	normalizeJsonLikeStringsForSchema,
	parseJsonStream,
	safeJsonParse,
	safeJsonStringify,
} from "./parse/json";
export { decodeJwtPayload } from "./parse/jwt";
export { type OmitUndefinedValues, omitUndefinedValues } from "./parse/object";
export { toPosixSeparators } from "./parse/path";
export {
	getDefaultShell,
	getPowerShellEdition,
	getShellArgs,
	getShellInvocation,
	getShellKind,
	type ShellInvocation,
	type ShellKind,
} from "./parse/shell";
export {
	maskSecret,
	sanitizeFileName,
	stripUtf8Bom,
	trimNonEmpty,
	truncateSplit,
	truncateStr,
} from "./parse/string";
export { formatHumanReadableDate, formatUptime } from "./parse/time";
export { validateWithZod, zodToJsonSchema } from "./parse/zod";
export type { ClineSystemPromptOptions } from "./prompt/cline";
// ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 (F6) — the
// EXPERIMENT-SCOPED cognitive scaffold ablation override.
//
// TEMPORARY EXPORT. It is DEFAULT-OFF, explicitly selected, and removable; it
// is NOT a product mode and NOT a user-facing profile.
//
// The public surface is deliberately MINIMAL: exactly one runtime function
// and one type. The predecessor also exported the intermediate constant
// ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES; F6 REMOVED it from the
// public surface because no consumer outside this module needs it — the
// module computes it internally.
//
// REMOVAL TRIGGER: delete this export block AND the module
// `src/prompt/experimental/scaffold-ablation.ts` when the ablation experiment
// is closed. The removal restores the previous production surface exactly:
// the experiment is reachable only through this explicit call, no mutable
// global switch exists anywhere in the repository, and the incumbent arm is
// byte-identical to the production prompt (proved by the F6 witnesses).
export {
	buildClineSystemPromptForScaffoldAblation,
	type ScaffoldAblationTreatment,
} from "./prompt/experimental/scaffold-ablation";
export {
	buildClineSystemPrompt,
	MODE_TAG_INSTRUCTIONS,
	PLAN_MODE_INSTRUCTIONS,
	PLAN_MODE_INSTRUCTIONS_MANUAL_SWITCH,
	processWorkspaceInfo,
} from "./prompt/cline";
export type {
	ModeSwitchNotice,
	ModeSwitchNoticeTracker,
} from "./prompt/format";
export {
	createModeSwitchNoticeTracker,
	formatDisplayUserInput,
	formatFileContentBlock,
	formatModeSwitchNotice,
	formatSessionSearchPreview,
	formatSessionSearchTitle,
	formatUserCommandBlock,
	formatUserInputBlock,
	normalizeUserInput,
	parseUserCommandEnvelope,
	parseUserInputMode,
	SESSION_SEARCH_PREVIEW_MAX_LENGTH,
	SESSION_SEARCH_TITLE_MAX_LENGTH,
	stripModeNotices,
	xmlTagsRemoval,
} from "./prompt/format";
export {
	type ProviderAuthInfo,
	type ProviderLocalCli,
	resolveProviderApiKeyOptional,
	resolveProviderLocalCli,
} from "./provider-auth";
export { CLINE_DEFAULT_MODEL_ID } from "./providers/defaults";
export { isClineProvider } from "./providers/utils";
export {
	buildRemoteConfigSessionBlobUploadMetadata,
	clearMaterializedRemoteConfigRuntime,
	clearRemoteConfigSessionBlobUpload,
	createRemoteConfigSessionMessagesArtifactUploader,
	prepareRemoteConfigRuntime,
	REMOTE_CONFIG_SESSION_BLOB_UPLOAD_METADATA_KEY,
	readRemoteConfigSessionBlobUploadMetadata,
	registerRemoteConfigSessionBlobUpload,
} from "./remote-config";
export type {
	PreparedRemoteConfigRuntime,
	PrepareRemoteConfigRuntimeOptions,
	RemoteConfigBundle,
	RemoteConfigManagedInstructionFile,
} from "./remote-config/bundle";
export { REMOTE_URI_SCHEME } from "./remote-config/constants";
export type {
	AnthropicModel,
	AnthropicSettings,
	APIKeySettings,
	AwsBedrockCustomModel,
	AwsBedrockModel,
	AwsBedrockSettings,
	EnterpriseTelemetry,
	GlobalInstructionsFile,
	LiteLLMModel,
	LiteLLMSettings,
	MCPServer,
	OpenAiCompatible,
	OpenAiCompatibleModel,
	PromptUploading,
	ProviderSettings,
	RemoteConfig,
	RemoteMCPServer,
	S3AccessKeySettings,
	VertexModel,
	VertexSettings,
} from "./remote-config/schema";
export {
	AllowedMCPServerSchema,
	AnthropicModelSchema,
	AnthropicSchema,
	APIKeySchema,
	AwsBedrockCustomModelSchema,
	AwsBedrockModelSchema,
	AwsBedrockSettingsSchema,
	ClineModelSchema,
	ClineSettingsSchema,
	EnterpriseTelemetrySchema,
	GlobalInstructionsFileSchema,
	LiteLLMModelSchema,
	LiteLLMSchema,
	OpenAiCompatibleModelSchema,
	OpenAiCompatibleSchema,
	PromptUploadingSchema,
	RemoteConfigSchema,
	RemoteMCPServerSchema,
	S3AccessKeySettingsSchema,
	VertexModelSchema,
	VertexSettingsSchema,
} from "./remote-config/schema";
export {
	CLINE_DEFAULT_RPC_ADDRESS,
	CLINE_DEFAULT_RPC_PORT,
	CLINE_HUB_DEV_PORT,
	CLINE_HUB_PORT,
} from "./rpc";
export type {
	AddProviderActionRequest,
	ChatAttachmentFile,
	ChatAttachments,
	ChatRunTurnRequest,
	ChatRuntimeConfig,
	ChatStartSessionArtifacts,
	ChatStartSessionRequest,
	ChatStartSessionResponse,
	ChatToolCallResult,
	ChatTurnResult,
	ClineAccountActionRequest,
	EnterpriseAuthenticateRequest,
	EnterpriseAuthenticateResponse,
	EnterpriseStatusRequest,
	EnterpriseStatusResponse,
	EnterpriseSyncRequest,
	EnterpriseSyncResponse,
	GetProviderModelsActionRequest,
	ListProvidersActionRequest,
	ProviderActionRequest,
	ProviderCapability,
	ProviderCatalogResponse,
	ProviderClient,
	ProviderConfigField,
	ProviderConfigFieldOption,
	ProviderConfigFieldPrimitive,
	ProviderConfigFieldType,
	ProviderListItem,
	ProviderModel,
	ProviderModelFeatured,
	ProviderModelFeaturedTier,
	ProviderModelsResponse,
	ProviderOAuthLoginResponse,
	ProviderProtocol,
	ProviderSettingsActionRequest,
	RuntimeLoggerConfig,
	SaveProviderSettingsActionRequest,
	VoiceInputSelection,
} from "./rpc/runtime";
export {
	ProviderCapabilitySchema,
	ProviderClientSchema,
	ProviderProtocolSchema,
} from "./rpc/runtime";
export type {
	TeamProgressCounts,
	TeamProgressLifecycleEvent,
	TeamProgressMemberRole,
	TeamProgressMemberStatus,
	TeamProgressOutcomeFragmentStatus,
	TeamProgressOutcomeStatus,
	TeamProgressProjectionEvent,
	TeamProgressRunStatus,
	TeamProgressSummary,
	TeamProgressTaskStatus,
} from "./rpc/team-progress";
export {
	TEAM_LIFECYCLE_EVENT_TYPE,
	TEAM_PROGRESS_EVENT_TYPE,
} from "./rpc/team-progress";
export type {
	ClineBuildEnv,
	ClineDebugRole,
	ResolveClineBuildEnvOptions,
} from "./runtime/build-env";
export {
	augmentNodeCommandForDebug,
	CLINE_BUILD_ENV_ENV,
	CLINE_DEBUG_HOST_ENV,
	CLINE_DEBUG_PORT_BASE_ENV,
	resolveClineBuildEnv,
	withResolvedClineBuildEnv,
} from "./runtime/build-env";
export { isBunEmbeddedModulePath } from "./runtime/bun-embedded-path";
export type { ClineClientIdentity } from "./runtime/cline-client-identity";
export {
	getClineClientIdentity,
	setClineClientIdentity,
} from "./runtime/cline-client-identity";
export type {
	ClineEnvironment,
	ClineEnvironmentConfig,
	ResolveClineEnvironmentOptions,
} from "./runtime/cline-environment";
export {
	CLINE_ENVIRONMENT_ENV,
	CLINE_ENVIRONMENT_OVERRIDE_ENV,
	CLINE_ENVIRONMENTS,
	DEFAULT_CLINE_ENVIRONMENT,
	getClineEnvironmentConfig,
	resolveClineAppUrl,
	resolveClineEnvironment,
} from "./runtime/cline-environment";
export type { CompactionEvidenceFingerprint } from "./runtime/compaction-token-evidence";
export {
	COMPACTION_CANDIDATE_CLIENT_REPRESENTATION,
	COMPACTION_CANDIDATE_CLIENT_REPRESENTATION_VERSION,
	COMPACTION_CANDIDATE_FINGERPRINT_PRODUCER,
	COMPACTION_CANDIDATE_PROJECTION_REPRESENTATION,
	canonicalizeCompactionEvidenceValue,
	computeCandidateContentFingerprint,
	computeFinalProjectionFingerprint,
	sha256HexSync,
} from "./runtime/compaction-token-evidence";
// ACT-CLINEMM-BACKGROUND-EXEC-EPERM-LIVE-QUALIFICATION01: the single
// canonical resolver for the trusted host-helper AF_UNIX endpoint.
// Shared so the VS Code adapter and the SDK Seatbelt backend can
// never disagree about where the endpoint lives.
export {
	HOST_HELPER_SOCKET_ENV_VAR,
	HOST_HELPER_SOCKET_HOME_RELATIVE_PATH,
	resolveHostHelperSocketPath,
} from "./runtime/host-helper-socket";
export type {
	ConnectorCliLaunchSpec,
	ConnectorInstanceRef,
	HubLauncherIdentity,
} from "./runtime/hub-daemon-env";
export {
	CLINE_CONNECTOR_CLI_LAUNCH_ENV,
	CLINE_CONNECTOR_STARTING_INSTANCE_ENV,
	CLINE_CONNECTOR_SUPERVISED_ENV,
	CLINE_HUB_LAUNCHER_CLIENT_ENV,
	CLINE_HUB_LAUNCHER_TRANSPORT_ENV,
	CLINE_HUB_LAUNCHER_VERSION_ENV,
	CLINE_RUN_AS_HUB_DAEMON_ENV,
	claimHubDaemonProcess,
	claimHubLauncherIdentity,
	claimSupervisedConnectorProcess,
	isHubDaemonProcess,
	isSupervisedConnectorProcess,
	readConnectorCliLaunchSpec,
	readHubLauncherIdentity,
	readStartingConnectorInstance,
	setConnectorCliLaunchSpec,
	setStartingConnectorInstance,
	withHubLauncherIdentity,
} from "./runtime/hub-daemon-env";
export {
	ensureLoopbackProxyBypass,
	LOOPBACK_NO_PROXY_HOSTS,
} from "./runtime/loopback-proxy-bypass";
// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the
// source-derived loop-decision reason vocabulary and the privacy-safe
// decision record carried alongside the eligibility boolean.
export type {
	LoopObservationDecision,
	LoopObservationDecisionReason,
	LoopObservationOperationClass,
	LoopObservationRequestMode,
} from "./runtime/loop-observation-decision";
// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: the centralized, bounded,
// model-agnostic flight recorder and its SDK observation sink.
export type {
	ModelBehaviorTraceAbortOrigin,
	ModelBehaviorTraceBudgetSource,
	ModelBehaviorTraceDump,
	ModelBehaviorTraceEditApplication,
	ModelBehaviorTraceEditApplicationOutcome,
	ModelBehaviorTraceEditApprovalOutcome,
	ModelBehaviorTraceEditAttempt,
	ModelBehaviorTraceEditCheckpointObservation,
	ModelBehaviorTraceEditCheckpointTarget,
	ModelBehaviorTraceEditCheckpointTargetState,
	ModelBehaviorTraceEditDestinationScope,
	ModelBehaviorTraceEditFailureCategory,
	ModelBehaviorTraceEditFileMutation,
	ModelBehaviorTraceEditOperation,
	ModelBehaviorTraceEditPathInputKind,
	ModelBehaviorTraceEditRequestShape,
	ModelBehaviorTraceEditTargetResolution,
	ModelBehaviorTraceEditWriteVerification,
	ModelBehaviorTraceEvent,
	ModelBehaviorTraceEvidenceBoundary,
	ModelBehaviorTraceEvidenceProvenance,
	ModelBehaviorTraceFingerprint,
	ModelBehaviorTraceIdentity,
	ModelBehaviorTraceModelConfig,
	ModelBehaviorTraceObservation,
	ModelBehaviorTraceProcessExecutionMode,
	ModelBehaviorTraceProcessObservation,
	ModelBehaviorTraceProcessTerminalState,
	ModelBehaviorTraceRecord,
	ModelBehaviorTraceRecorderOptions,
	ModelBehaviorTraceRequestOutcome,
	ModelBehaviorTraceSink,
	ModelBehaviorTraceStopAuthority,
	ModelBehaviorTraceStopReason,
	ModelBehaviorTraceTerminalPath,
	ModelBehaviorTraceToolCategory,
	ModelBehaviorTraceTruncation,
	ModelBehaviorTraceWorkspaceIdentity,
} from "./runtime/model-behavior-trace";
export {
	COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY,
	COMMAND_PROCESS_OBSERVATION_SINK_METADATA_KEY,
	canonicalizeTraceValue,
	categorizeTraceTool,
	classifyEvidenceBoundary,
	classifyPatchOperationShape,
	countPatchTargetsShape,
	describeEditRequest,
	EDIT_MUTATION_REPORTER_METADATA_KEY,
	EDIT_OBSERVATION_APPROVAL_METADATA_KEY,
	EDIT_OBSERVATION_IDENTITY_METADATA_KEY,
	EDIT_OBSERVATION_SINK_METADATA_KEY,
	EDIT_OBSERVATION_WORKSPACE_METADATA_KEY,
	estimateRecordBytes,
	hmacSha256,
	isProviderDispatchRecordRequired,
	MODEL_BEHAVIOR_TRACE_MAX_BYTES,
	MODEL_BEHAVIOR_TRACE_MAX_ERROR_MESSAGE_LENGTH,
	MODEL_BEHAVIOR_TRACE_MAX_RECORDS,
	MODEL_BEHAVIOR_TRACE_PATH_SCOPE_UNVERIFIED,
	MODEL_BEHAVIOR_TRACE_UNAVAILABLE,
	ModelBehaviorTraceRecorder,
	mintFingerprintKey,
	mintKeyId,
	mintTraceId,
	NOOP_MODEL_BEHAVIOR_TRACE_SINK,
	normalizeTraceArguments,
	normalizeTraceArgumentsAsync,
	sanitizePayload,
	sanitizeTraceErrorMessage,
} from "./runtime/model-behavior-trace";
export type {
	CompactionShadowMode,
	CompactionShadowObservation,
	CompactionShadowSink,
} from "./runtime/compaction-shadow";
export type {
	PredictiveContextPressureInputs,
	PredictiveContextPressureProjection,
	PredictiveObservedProvenance,
	PredictiveObservedProvenanceStatus,
	PredictiveObservedReceipt,
	PredictivePressureScope,
	PredictiveQuantity,
	PredictiveQuantityStatus,
	PredictiveThresholdClass,
} from "./runtime/predictive-context-pressure";
export {
	PREDICTIVE_PRESSURE_COVERAGE,
	PREDICTIVE_PRESSURE_ESTIMATOR_BASIS,
	PREDICTIVE_PRESSURE_OBSERVED_BASIS,
	projectPredictiveContextPressure,
} from "./runtime/predictive-context-pressure";
export type {
	ModelBehaviorWireReasoningObservation,
	ModelBehaviorWireReasoningObserver,
} from "./runtime/model-wire-reasoning";
export {
	hasModelBehaviorWireReasoningObserver,
	isModelBehaviorWireReasoningObserverActive,
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
	notifyModelBehaviorWireReasoningObservers,
	registerModelBehaviorWireReasoningObserver,
	unregisterModelBehaviorWireReasoningObserver,
} from "./runtime/model-wire-reasoning";
// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the instruction-composition
// provenance carrier — the ordered contributing document identities, the
// deterministic digest of the ACTUALLY CONSUMED instruction content, and the
// transport metadata key that binds the composition to an observed request.
export type {
	InstructionCompositionObservation,
	InstructionCompositionProvenance,
	InstructionDocumentProvenance,
	InstructionDocumentScope,
	InstructionProvenanceAvailability,
	// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
	// the canonical validation result for a PERSISTED provenance carrier.
	InstructionProvenanceValidation,
} from "./runtime/instruction-provenance";
export {
	buildInstructionCompositionProvenance,
	computeCompositionSha256,
	INSTRUCTION_COMPOSITION_UNAVAILABLE,
	INSTRUCTION_PROVENANCE_METADATA_KEY,
	isSha256HexDigest,
	sha256Hex,
	// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
	// the CANONICAL AG-04 validation primitive. The incident-export reader
	// reuses it instead of maintaining an independent implementation of the
	// AG-04 consistency rules.
	validateInstructionProvenanceCarrier,
} from "./runtime/instruction-provenance";
// ACT-CLINEMM-HAA-05-04-01: the SHARED transport metadata key and closed
// source-class vocabulary for the HAA-05-02 MYC recall provenance carrier.
// Defined once here so the provider-request capture boundary (in `@cline/llms`)
// and the extension carrier (`apps/vscode/src/sdk/myc-recall-provenance.ts`)
// share ONE literal. No raw recall content is carried by these values.
export type {
	MycRecallAuthorization,
	MycRecallRepresentationClass,
	MycRecallSourceClass,
} from "./runtime/myc-recall-provenance-metadata";
export {
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_REPRESENTATION_CLASS,
	MYC_RECALL_SOURCE_CLASS,
} from "./runtime/myc-recall-provenance-metadata";
// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-01: the shared primitives for
// the post-compaction prefix-cache forensics boundary — the opt-in switch, the
// KEYED fingerprint primitive and the structural request inventory.
export type {
	PrefixForensicsCaptureRecord,
	PrefixForensicsMessageFingerprint,
	PrefixForensicsPartFingerprint,
	PrefixForensicsRepresentation,
} from "./runtime/prefix-forensics";
export {
	_resetPrefixForensicsCohortForTests,
	canonicalizeForFingerprint,
	computeCaptureRecordSha256,
	computeRepresentationFingerprint,
	getPrefixForensicsCohortId,
	getPrefixForensicsCohortKey,
	isPrefixForensicsEnabled,
	keyedFingerprintHex,
	PREFIX_FORENSICS_AI_SDK_PROMPT,
	PREFIX_FORENSICS_ENV,
	PREFIX_FORENSICS_FINGERPRINT_PRODUCER,
	PREFIX_FORENSICS_RUNTIME_PROJECTION,
	PREFIX_FORENSICS_SCHEMA_VERSION,
	PREFIX_FORENSICS_WIRE_REQUEST,
	utf8ByteLength,
} from "./runtime/prefix-forensics";
// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-01: the offline
// request-difference analyzer over the sanitized capture records.
export type {
	PrefixForensicsChangeCategory,
	PrefixForensicsLineageVerdict,
	PrefixForensicsMessageChangeKind,
	PrefixForensicsMessageDifference,
	PrefixForensicsPairingRelation,
	PrefixForensicsRequestBundle,
	PrefixForensicsRequestDifference,
	PrefixForensicsStageComparison,
	PrefixForensicsStageName,
	PrefixForensicsSystemDifference,
	PrefixForensicsToolDifference,
} from "./runtime/prefix-forensics-analyzer";
export {
	comparePrefixForensicsBundles,
	comparePrefixForensicsRequests,
	// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION01: the
	// exact-lineage gate that every caller pairing captures by file order
	// must apply.
	establishConsecutiveRequestLineage,
	// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION02: the
	// runtime-accurate identity model, the request-bundle grouping and the
	// bundle-level comparison.
	establishRequestLineage,
	groupCapturesIntoRequestBundles,
	PREFIX_FORENSICS_STAGES,
	UNAVAILABLE_FROM_TRACE,
} from "./runtime/prefix-forensics-analyzer";
export {
	disableCurrentDirectoryExecutableSearch,
	NO_DEFAULT_CURRENT_DIRECTORY_IN_EXE_PATH_ENV,
} from "./runtime/windows-exe-path";
export type {
	CaptureAgentUnexpectedReasoningTokensInput,
	CaptureSdkErrorInput,
	CaptureTaskLifecycleEventInput,
	CoreSpawnReason,
	ITelemetryService,
	OpenTelemetryClientConfig,
	SdkTelemetryErrorComponent,
	SdkTelemetryErrorSeverity,
	TelemetryArray,
	TelemetryMetadata,
	TelemetryObject,
	TelemetryPrimitive,
	TelemetryProperties,
	TelemetryValue,
} from "./services/telemetry";
export {
	AGENT_UNEXPECTED_REASONING_TOKENS_EVENT,
	buildSdkErrorProperties,
	CORE_SPAWN_REASONS,
	captureAgentUnexpectedReasoningTokens,
	captureSdkError,
	captureTaskLifecycleEvent,
	isOtlpTraceRelayProvider,
	markOtlpTraceRelayProvider,
	normalizeSdkError,
	OTLP_TRACE_RELAY_MARKER,
	resetSdkErrorRateLimiterForTests,
	SDK_ERROR_TELEMETRY_EVENT,
	TASK_CANCELLED_EVENT,
	TASK_FIRST_CHUNK_RECEIVED_EVENT,
	TASK_MAX_TOKENS_RECOVERY_EVENT,
	TASK_MAX_TOKENS_RECOVERY_NUDGE_EVENT,
	TASK_PROVIDER_REQUEST_STARTED_EVENT,
	TASK_PROVIDER_STREAM_FAILED_EVENT,
	TASK_PROVIDER_STREAM_STARTED_EVENT,
} from "./services/telemetry";
export type { ClineTelemetryServiceConfig } from "./services/telemetry-config";
export {
	createClineTelemetryServiceConfig,
	createClineTelemetryServiceMetadata,
} from "./services/telemetry-config";
export type {
	TelemetrySelfcheckConfig,
	TelemetrySelfcheckReport,
} from "./services/telemetry-selfcheck";
export { buildTelemetrySelfcheckReport } from "./services/telemetry-selfcheck";
export type {
	HookSessionContext,
	HookSessionContextLookup,
	HookSessionContextProvider,
} from "./session/hook-context";
export {
	resolveHookSessionContext,
	resolveRootSessionId,
} from "./session/hook-context";
export { createSessionId } from "./session/index";
export type {
	SessionLineage,
	SessionRuntimeRecordShape,
	SharedSessionStatus,
} from "./session/records";
export { SESSION_STATUS_VALUES } from "./session/records";
export type {
	AgentMode,
	RuntimeConfigExtensionKind,
	SessionExecutionConfig,
	SessionPromptConfig,
	SessionWorkspaceConfig,
} from "./session/runtime-config";
export {
	DEFAULT_RUNTIME_CONFIG_EXTENSIONS,
	hasRuntimeConfigExtension,
	isRuntimeConfigExtensionKind,
	parseRuntimeConfigExtensions,
	RUNTIME_CONFIG_EXTENSION_KINDS,
} from "./session/runtime-config";
export type { RuntimeEnv } from "./session/runtime-env";
export * from "./session/workspace";
export {
	CLINE_CHAT_WORKSPACE_DIRECTORY_NAME,
	CLINE_WORKSPACES_DIRECTORY_NAME,
	isChatWorkspacePath,
} from "./storage/chat-workspace-paths";
export * from "./tasks";
export * from "./team";
export { createTool } from "./tools/create";
export * from "./types";
export { AUTH_ERROR_PATTERNS, isLikelyAuthError } from "./types/auth";
export * from "./ux-verifier";
export { initVcr } from "./vcr";
