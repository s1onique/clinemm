/**
 * @cline/core
 *
 * Core contracts, shared state utilities, and Node runtime services.
 */

export * as Llms from "@cline/llms";
export {
	buildClineClientHeaders,
	ClineFreeModelLimitError,
	ClineNotSubscribedError,
	ClineOrgIndividualInferenceSubscriptionError,
	ClinePassLimitError,
	extractClineFreeModelLimitResetTime,
	extractClinePassLimitMessage,
	getClineNotSubscribedMessage,
	getClineOrgIndividualInferenceSubscriptionMessage,
	getClinePassSubscriptionUrl,
	isClineFreeModelLimitError,
	isClineFreeModelLimitMessage,
	isClineModelNotFoundMessage,
	isClineNotSubscribedError,
	isClineNotSubscribedMessage,
	isClineOrgIndividualInferenceSubscriptionError,
	isClineOrgIndividualInferenceSubscriptionMessage,
	isClinePassLimitError,
	isClinePassLimitMessage,
} from "@cline/llms";
// Shared contracts and path helpers re-exported for app consumers.
export type {
	AddProviderActionRequest,
	AgentConfig,
	AgentEvent,
	AgentExtension as AgentPlugin, // Public-facing alias for extensions
	AgentExtensionCommand,
	AgentExtensionCommand as AgentPluginCommand,
	AgentExtensionCommandResult,
	AgentHooks,
	AgentMode,
	AgentResult,
	AgentRunResult,
	AgentRunStatus,
	AgentTool,
	AgentToolContext,
	AutomationEventEnvelope,
	BasicLogger,
	BasicLogger as Logger,
	CaptureSdkErrorInput,
	ChatRunTurnRequest,
	ChatRuntimeConfig,
	ChatStartSessionArtifacts,
	ChatStartSessionRequest,
	ChatTurnResult,
	ClineAccountActionRequest,
	ConnectorHookEvent,
	ContentBlock,
	FeatureFlagPayload,
	FeatureFlagsAndPayloads,
	FeatureFlagsContext,
	FeatureFlagsSettings,
	FileContent,
	GetProviderModelsActionRequest,
	HookSessionContext,
	IFeatureFlagsProvider,
	ImageContent,
	ITelemetryService,
	ListProvidersActionRequest,
	Message,
	MessageWithMetadata,
	ProviderActionRequest,
	ProviderCatalogResponse,
	ProviderListItem,
	ProviderModel,
	ProviderOAuthLoginResponse,
	RuntimeLoggerConfig,
	SaveProviderSettingsActionRequest,
	SdkTelemetryErrorComponent,
	SdkTelemetryErrorSeverity,
	SessionLineage,
	TEAM_LIFECYCLE_EVENT_TYPE,
	TEAM_PROGRESS_EVENT_TYPE,
	TeamProgressProjectionEvent,
	TelemetryArray,
	TelemetryMetadata,
	TelemetryObject,
	TelemetryPrimitive,
	TelemetryProperties,
	TelemetryValue,
	TextContent,
	ThinkingContent,
	ToolApprovalRequest,
	ToolApprovalResult,
	ToolPolicy,
	ToolResultContent,
	ToolUseContent,
	WorkspaceInfo,
	WorkspaceInfoSchema,
	WorkspaceManifest,
	WorkspaceManifestSchema,
} from "@cline/shared";
export {
	buildClineSystemPrompt as getClineDefaultSystemPrompt,
	buildSdkErrorProperties,
	type CommandExecutionPlan,
	ContributionRegistry,
	captureSdkError,
	createClineTelemetryServiceConfig,
	createClineTelemetryServiceMetadata,
	createContributionRegistry,
	createTool,
	emptyWorkspaceManifest,
	FEATURE_FLAGS,
	FeatureFlag,
	FeatureFlagDefaultValue,
	formatDisplayUserInput,
	noopBasicLogger,
	normalizeSdkError,
	normalizeUserInput,
	parseUserCommandEnvelope,
	registerDisposable,
	SDK_ERROR_TELEMETRY_EVENT,
	stripUtf8Bom,
} from "@cline/shared";
export * from "@cline/shared/storage";
export {
	type ClineAccountBalance,
	type ClineAccountOperations,
	type ClineAccountOrganization,
	type ClineAccountOrganizationBalance,
	type ClineAccountOrganizationUsageTransaction,
	type ClineAccountPaymentTransaction,
	ClineAccountService,
	type ClineAccountServiceOptions,
	type ClineAccountTelemetryIdentity,
	type ClineAccountUsageTransaction,
	type ClineAccountUser,
	type ClineOrganization,
	type ClineSubscriptionPlan,
	executeClineAccountAction,
	type FeaturebaseTokenResponse,
	isClineAccountActionRequest,
	type ProviderActionExecutor,
	persistClineAccountTelemetryIdentity,
	RpcClineAccountService,
	resolveClineAccountTelemetryIdentity,
	type UserCurrentPlan,
	type UserRemoteConfigOrganization,
	type UserRemoteConfigResponse,
} from "./account";
export {
	createOAuthClientCallbacks,
	type OAuthClientCallbacksOptions,
} from "./auth/client";
export {
	completeClineDeviceAuth,
	getValidClineCredentials,
	loginClineOAuth,
	refreshClineToken,
	startClineDeviceAuth,
} from "./auth/cline";
export {
	getValidOpenAICodexCredentials,
	loginOpenAICodex,
	refreshOpenAICodexToken,
} from "./auth/codex";
export {
	getValidOcaCredentials,
	loginOcaOAuth,
	refreshOcaToken,
} from "./auth/oca";
export {
	formatProviderOAuthApiKey,
	getPersistedProviderApiKey,
	getProviderAuthHandler,
	getProviderAuthStorageId,
	getProviderOAuthCredentialsFromSettings,
	isOAuthProvider,
	loginAndSaveProviderOAuthCredentials,
	type ProviderAuthHandler,
	type ProviderAuthLoginInput,
	type ProviderAuthRefreshInput,
	type ProviderAuthSaveCredentialsInput,
	type ProviderOAuthCredentials,
	resolveProviderApiKeyFromSettings,
	saveProviderOAuthCredentials,
} from "./auth/provider-auth-registry";
export type {
	LocalOAuthServer,
	LocalOAuthServerOptions,
	OAuthCallbackPayload,
	OAuthServerCloseInfo,
	OAuthServerListeningInfo,
} from "./auth/server";
export { startLocalOAuthServer } from "./auth/server";
export type {
	OAuthCredentials,
	OAuthLoginCallbacks,
	OAuthPrompt,
	OAuthProviderInterface,
	OcaClientMetadata,
	OcaMode,
	OcaOAuthConfig,
	OcaOAuthEnvironmentConfig,
	OcaOAuthProviderOptions,
	OcaTokenResolution,
} from "./auth/types";
export { ClineCore } from "./ClineCore";
export { toClineCoreStartInput } from "./cline-core/start-input";
export type {
	ClineAutomationEventIngressResult,
	ClineAutomationEventLog,
	ClineAutomationEventSuppression,
	ClineAutomationListEventsOptions,
	ClineAutomationListRunsOptions,
	ClineAutomationListSpecsOptions,
	ClineAutomationRun,
	ClineAutomationRunStatus,
	ClineAutomationSpec,
	ClineCoreAutomationApi,
	ClineCoreAutomationOptions,
	ClineCoreListHistoryOptions,
	ClineCoreOptions,
	ClineCoreSettingsApi,
	ClineCoreStartInput,
	CompareCheckpointInput,
	CompareCheckpointResult,
	HubOptions,
	RemoteOptions,
	RestoreInput,
	RestoreOptions,
	RestoreResult,
} from "./cline-core/types";
export type {
	AgentPluginPackageDiagnostic,
	AgentPluginPackageDiagnosticScope,
	AgentPluginPackageLoadReport,
	AgentPluginPackageManifest,
	AgentPluginPackageMcpServer,
	AgentPluginPackageSkill,
	AgentSkillMetadata,
	LoadAgentPluginFromPathOptions,
	LoadAgentPluginPackagesOptions,
	LoadedAgentPluginPackage,
	ParsedAgentSkill,
	PluginExecutionMode,
	PluginHookErrorMode,
	PluginInitializationFailure,
	PluginInitializationWarning,
	PluginLoadDiagnostics,
	PluginRegistryOptions,
	PluginSessionLoadInput,
	PluginSessionLoadResult,
	PluginStatusListener,
	ResolveAgentPluginPathsOptions,
} from "./extensions";
export {
	AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
	AGENT_PLUGINS_V1_MCP_SCHEMA,
	CLINE_PLUGIN_BOOTSTRAP_PATH_ENV,
	discoverPluginModulePaths,
	formatSessionPluginIssue,
	getPluginDisplayName,
	getProcessPluginRegistry,
	loadAgentPluginFromPath,
	loadAgentPluginPackages,
	loadAgentPluginsFromPaths,
	loadAgentPluginsFromPathsWithDiagnostics,
	PluginCallTimeoutError,
	PluginRegistry,
	parseAgentSkillMarkdown,
	resolveAgentPluginPaths,
	resolveAgentPluginPathsWithDiagnostics,
	resolveAndLoadAgentPlugins,
	resolvePluginConfigSearchPaths,
	resolvePluginSkillDirectoriesFromPaths,
} from "./extensions";
export type {
	AvailableRuntimeCommand,
	CreateInstructionWatcherOptions,
	CreateRulesConfigDefinitionOptions,
	CreateSkillsConfigDefinitionOptions,
	CreateUserInstructionConfigServiceOptions,
	CreateWorkflowsConfigDefinitionOptions,
	ParseMarkdownFrontmatterResult,
	ResolveRuntimeSlashCommandOptions,
	RuleConfig,
	SkillConfig,
	UnifiedConfigDefinition,
	UnifiedConfigFileCandidate,
	UnifiedConfigFileContext,
	UnifiedConfigRecord,
	UnifiedConfigWatcherEvent,
	UnifiedConfigWatcherOptions,
	UserInstructionConfig,
	UserInstructionConfigRecord,
	UserInstructionConfigService,
	UserInstructionConfigType,
	WorkflowConfig,
} from "./extensions/config";
export {
	combineUserInstructionConfigServices,
	createRulesConfigDefinition,
	createSkillsConfigDefinition,
	createUserInstructionConfigService,
	createWorkflowsConfigDefinition,
	parseRuleConfigFromMarkdown,
	parseSkillConfigFromMarkdown,
	parseWorkflowConfigFromMarkdown,
	RULES_CONFIG_DIRECTORY_NAME,
	resolveRulesConfigSearchPaths,
	resolveSkillsConfigSearchPaths,
	resolveWorkflowsConfigSearchPaths,
	SKILLS_CONFIG_DIRECTORY_NAME,
	UnifiedConfigFileWatcher,
	WORKFLOWS_CONFIG_DIRECTORY_NAME,
} from "./extensions/config";
export {
	createUserInstructionSkillsExecutor,
	renderSkillExposureSection,
	sha256HexUtf8,
	SKILL_ATTEMPT_OUTCOMES,
	SKILL_EXPOSURE_LIMITS,
	SKILL_EXPOSURE_SCHEMA_VERSION,
	SKILL_EXPOSURE_SECTION_HEADING,
	SkillExposureAccumulator,
	SkillExposureRegistry,
	skillVersionKey,
	type SkillAttemptOutcome,
	type SkillExposureCoverage,
	type SkillExposureLimits,
	type SkillExposureRoute,
	type SkillExposureSnapshot,
	type SkillExposureVersionRow,
	type SkillInvocationOrigin,
	type SkillInvocationObservation,
	type SkillInvocationObserver,
	type SkillMaterialVersion,
} from "./extensions/config";
export {
	type AuthorizeMcpServerOAuthOptions,
	type AuthorizeMcpServerOAuthResult,
	augmentMcpTimeoutError,
	authorizeMcpServerOAuth,
	type CreateDisabledMcpToolPoliciesOptions,
	type CreateDisabledMcpToolPolicyOptions,
	type CreateMcpAppsRuntimeOptions,
	type CreateMcpToolsOptions,
	createDefaultMcpServerClientFactory,
	createDisabledMcpToolPolicies,
	createDisabledMcpToolPolicy,
	createMcpAppsClientCapabilities,
	createMcpAppsRuntime,
	createMcpTools,
	DEFAULT_MCP_CONNECT_TIMEOUT_MS,
	type DefaultMcpServerClientFactoryOptions,
	getMcpAppToolMeta,
	getMcpServerOAuthState,
	getMcpServerOAuthStatus,
	hasMcpSettingsFile,
	InMemoryMcpManager,
	isMcpAppResourceUri,
	isMcpToolVisibleToApp,
	isMcpToolVisibleToModel,
	type LoadMcpSettingsOptions,
	listMcpServerOAuthStatuses,
	loadMcpSettingsFile,
	MCP_APP_MIME_TYPE,
	MCP_APPS_EXTENSION_ID,
	type McpAppResourceReadRequest,
	type McpAppsRuntime,
	type McpAppToolBinding,
	type McpAppToolCallRequest,
	type McpAppToolMeta,
	type McpAppToolVisibility,
	type McpConnectionStatus,
	type McpManager,
	type McpManagerOptions,
	McpOAuthClientChangedError,
	type McpResourceContents,
	type McpResourceReadRequest,
	type McpResourceReadResult,
	type McpServerClient,
	type McpServerClientFactory,
	type McpServerOAuthClientConfig,
	type McpServerOAuthState,
	type McpServerOAuthStatus,
	type McpServerRegistration,
	type McpServerSnapshot,
	type McpServerTransportConfig,
	type McpSettingsFile,
	type McpSettingsLockOptions,
	McpSettingsLockTimeoutError,
	type McpSettingsMutator,
	McpSettingsMutatorPurityError,
	McpSettingsUpdateSkippedError,
	type McpSseTransportConfig,
	type McpStdioTransportConfig,
	type McpStreamableHttpTransportConfig,
	type McpToolCallRequest,
	type McpToolCallResult,
	type McpToolDescriptor,
	type McpToolNameTransform,
	type McpToolProvider,
	type ProbeMcpServerConnectionOptions,
	type ProbeMcpServerConnectionResult,
	parseMcpServerRegistration,
	probeMcpServerConnection,
	type RegisterMcpServersFromSettingsOptions,
	registerMcpServersFromSettingsFile,
	resolveDefaultMcpSettingsPath,
	resolveMcpServerRegistration,
	resolveMcpServerRegistrations,
	type SetMcpServerDisabledOptions,
	setMcpServerDisabled,
	type UpdateMcpServerOAuthStateOptions,
	updateMcpServerOAuthState,
	updateMcpServerOAuthStateAsync,
	updateMcpSettingsFile,
	updateMcpSettingsFileSync,
} from "./extensions/mcp";
// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01: the narrow bridge
// that carries the EXISTING command-execution authorities' terminal facts
// into the EXISTING centralized flight recorder.
export {
	type CommandProcessObservationFacts,
	type CommandProcessObservationIdentity,
	type FilesystemPermissionObservationFacts,
	reportCommandProcessObservation,
	reportFilesystemPermissionObservation,
} from "./extensions/tools/executors/command-process-observation";
// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: the edit
// CHECKPOINT seam. The host calls `captureEditCheckpoint` at an operator
// checkpoint or immediately before a trace dump, so the retained-change
// classification rests on an ACTUAL filesystem observation rather than on
// the last post-write read-back.
export {
	captureEditCheckpoint,
	getEditCheckpointRegistry,
	resetEditCheckpointRegistry,
} from "./extensions/tools/executors/edit-observation";
export {
	type AgentTask,
	AgentTeam,
	AgentTeamsRuntime,
	type AgentTeamsRuntimeOptions,
	type BootstrapAgentTeamsOptions,
	type BootstrapAgentTeamsResult,
	bootstrapAgentTeams,
	buildConfiguredAgentToolDescriptors,
	buildConfiguredAgentToolName,
	buildDelegatedAgentConfig,
	buildTeamProgressSummary,
	type ConfiguredAgentConfig,
	type ConfiguredAgentInput,
	type ConfiguredAgentLoadResult,
	type ConfiguredAgentReadError,
	type ConfiguredAgentToolConfig,
	type ConfiguredAgentToolDescriptor,
	type CreateAgentTeamsToolsOptions,
	createAgentTeamsTools,
	createConfiguredAgentTools,
	createDelegatedAgent,
	createDelegatedAgentConfigProvider,
	createSpawnAgentTool,
	type DelegatedAgentConfigProvider,
	type DelegatedAgentConnectionConfig,
	type DelegatedAgentKind,
	type DelegatedAgentRuntimeConfig,
	loadConfiguredAgentConfigs,
	parseConfiguredAgentConfig,
	reviveTeamStateDates,
	type SpawnTeammateOptions,
	type SubAgentEndContext,
	type SubAgentStartContext,
	type TaskResult,
	type TeamEvent,
	type TeamMemberConfig,
	type TeamTeammateRuntimeConfig,
	toTeamProgressLifecycleEvent,
} from "./extensions/tools/team";
export {
	createAgentHooksExtension,
	createHookAuditHooks,
	createHookConfigFileExtension,
	createHookConfigFileHooks,
	createSubprocessHooks,
	HOOK_CONFIG_FILE_EVENT_MAP,
	HOOKS_CONFIG_DIRECTORY_NAME,
	type HookConfigFileEntry,
	HookConfigFileName,
	type HookEventName,
	HookEventNameSchema,
	type HookEventPayload,
	HookEventPayloadSchema,
	listHookConfigFiles,
	mergeAgentHooks,
	parseHookEventPayload,
	type RunHookOptions,
	type RunHookResult,
	type RunSubprocessEventOptions,
	type RunSubprocessEventResult,
	resolveHooksConfigSearchPaths,
	runHook,
	runSubprocessEvent,
	type SubprocessHookControl,
	type SubprocessHooksOptions,
	toHookConfigFileName,
} from "./hooks";
export type {
	CheckpointEntry,
	CheckpointMetadata,
} from "./hooks/checkpoint-hooks";
export * from "./hub";
export { HubRuntimeHost } from "./hub/runtime-host/hub-runtime-host";
export { RemoteRuntimeHost } from "./hub/runtime-host/remote-runtime-host";
export {
	hashSecret,
	sdkDebug,
	setSdkLogger,
} from "./logging/early-logger";
export {
	buildRemoteConfigSessionBlobUploadMetadata,
	createRemoteConfigSessionMessagesArtifactUploader,
	type PreparedRemoteConfigCoreIntegration,
	type PrepareRemoteConfigCoreIntegrationOptions,
	prepareRemoteConfigCoreIntegration,
	REMOTE_CONFIG_SESSION_BLOB_UPLOAD_METADATA_KEY,
	readRemoteConfigSessionBlobUploadMetadata,
	registerRemoteConfigSessionBlobUpload,
} from "./remote-config/integration";
export type { RuntimeCapabilities } from "./runtime/capabilities";
export { normalizeRuntimeCapabilities } from "./runtime/capabilities";
export {
	type CommandDecision,
	type CommandDecisionKind,
	type CommandDecisionSource,
	type CommandHostAllowRule,
	type CommandHostAuthorization,
	type CommandHostMode,
	type CommandModelHint,
	type CommandModelHints,
	commandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	type EvaluateCommandPolicyInput,
	type EvaluateCommandPolicyResult,
	type EvaluatedCommand,
	evaluateCommandPolicy,
	findSafeRuleMatch,
	isMoreRestrictive,
	isOpaqueShellRendered,
	maxRestrictive,
	type NormalizationResult,
	type NormalizedCommand,
	type NormalizedCommands,
	type NormalizedFailure,
	OPAQUE_SHELL_TOKENS,
	parseCommandModelHints,
	renderNormalizedCommand,
	type TempAuthorityEvidence,
} from "./runtime/command-policy";
export { buildCommandExecutionPlan } from "./runtime/command-policy/command-execution-plan";
export {
	type EvaluateCommandRiskInput,
	evaluateCommandRisk,
	type RiskDecision,
} from "./runtime/command-policy/command-risk";
export type {
	TemporaryExternalPathAuthority,
	WorkspacePathAuthorityEvidence,
	WorkspacePathOperandEvidence,
} from "./runtime/command-policy/path-authority-evidence";
// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
// REALPATH_WORKSPACE_CONFINEMENT:
//
// Re-export the host-side evidence builder so SDK consumers
// (CLI, VS Code) produce identical realpath-resolution behavior.
// The builder is the ONLY sanctioned place in the policy stack
// that calls `fs.realpathSync`.
//
// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION06-BUILD-EXPORT:
// `TemporaryExternalPathAuthority` is defined in `path-authority-evidence.ts`
// (NOT in the builder). The builder only re-exports the two workspace
// evidence interfaces, so the public barrel must source the
// `TemporaryExternalPathAuthority` type from the evidence module.
// The sibling sub-index `runtime/command-policy/index.ts` already
// gets this split right; this correction aligns the top-level barrel
// with that sub-index and the canonical definitions.
export {
	type BuildPathEvidenceOptions,
	type BuildPathEvidenceResult,
	buildPathAuthorityEvidence,
	safeRealpathSync,
} from "./runtime/command-policy/path-authority-evidence-builder";
// V2 structured-classifier types (ParsedShell, ShellDialect,
// StructuredAnalysis, etc.) are DELIBERATELY NOT re-exported from the
// public `@cline/core` index. They live in the internal
// `./runtime/command-policy/command-risk-internal` module so only
// trusted host adapters (CLI, VSCode) can reach them. The V2 protocol
// is an internal capability, not a public API.
// See ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01
// for the provenance invariant.
export {
	applySafeExecutionProfileToCommand,
	getSafeExecutionProfileForSource,
	SAFE_GIT_DIFF_PROFILE,
	SAFE_GIT_LOG_PROFILE,
	SAFE_GIT_STATUS_PROFILE,
	SAFE_PWD_PROFILE,
	type SafeExecutionProfile,
	type SafeExecutionProfileKind,
} from "./runtime/command-policy/safe-execution-profile";
export type {
	ConnectionUpdate,
	ConnectionUpdateInput,
} from "./runtime/config/connection-update";
export { buildConnectionUpdate } from "./runtime/config/connection-update";
export { listSessionHistoryFromBackend } from "./runtime/host/history";
export type { SessionBackend } from "./runtime/host/host";
export {
	createRuntimeHost,
	createRuntimeHost as createSessionHost,
	resolveSessionBackend,
} from "./runtime/host/host";
export { LocalRuntimeHost } from "./runtime/host/local-runtime-host";
export type {
	AdditiveGrantCommittedStateReader,
	AdditiveGrantDecision,
	AdditiveGrantDelegation,
	AdditiveGrantEvidenceIdentity,
	AdditiveGrantProgressEvidence,
	AdditiveGrantVeto,
	AdditiveGrantVetoReader,
	CommittedTwlItem,
	CommittedTwlReceipt,
} from "./runtime/host/task-resource-additive-grant-authority";
export type {
	CommandExecutionRuntimeService,
	PendingPromptCountRead,
	PendingPromptMutationResult,
	PendingPromptsDeleteInput,
	PendingPromptsListInput,
	PendingPromptsRuntimeService,
	PendingPromptsServiceApi,
	PendingPromptsUpdateInput,
	RestoreSessionInput,
	RestoreSessionResult,
	RuntimeHost,
	RuntimeHost as SessionHost,
	RuntimeHostMode,
	RuntimeHostSubscribeOptions,
	SendSessionInput,
	SessionAccumulatedUsage,
	SessionUsageSummary,
	StartSessionConfig,
	StartSessionInput,
	StartSessionResult,
} from "./runtime/host/runtime-host";
export {
	isSessionNotFoundError,
	isUnusableSessionError,
	SESSION_NOT_FOUND_ERROR_CODE,
	SessionNotFoundError,
	splitCoreSessionConfig,
} from "./runtime/host/runtime-host";
export {
	createTeamName,
	DefaultRuntimeBuilder,
} from "./runtime/orchestration/runtime-builder";
export {
	OAuthReauthRequiredError,
	type RuntimeOAuthResolution,
	RuntimeOAuthTokenManager,
} from "./runtime/orchestration/runtime-oauth-token-manager";
export type {
	BuiltRuntime,
	RuntimeBuilder,
	RuntimeBuilderInput,
	SessionRuntime,
} from "./runtime/orchestration/session-runtime";
export {
	getProcessStartToken,
	getProcessStartTokenAsync,
	type ProcessStartTokenProbeResult,
	probeProcessStartToken,
	probeProcessStartTokenAsync,
} from "./runtime/process-start-token";
export {
	formatRulesForSystemPrompt,
	isRuleEnabled,
	loadRulesForSystemPromptFromRecords,
	mergeRulesForSystemPrompt,
} from "./runtime/safety/rules";
export {
	type SandboxCallOptions,
	SubprocessSandbox,
	type SubprocessSandboxOptions,
} from "./runtime/tools/subprocess-sandbox";
export {
	type DesktopToolApprovalOptions,
	requestDesktopToolApproval,
} from "./runtime/tools/tool-approval";
export {
	WorkerSandbox,
	type WorkerSandboxOptions,
} from "./runtime/tools/worker-sandbox";
export * from "./services/cloud-handoff";
export { listActiveConnectors } from "./services/connectors/active-connectors";
export {
	disableConnectorAutostart,
	getPersistedConnectorConnection,
	persistConnectorConnection,
	type ReconnectAttempt,
	type ReconnectPersistedConnectorsOptions,
	type ReconnectTarget,
	reconnectPersistedConnectors,
	removePersistedConnectorConnection,
} from "./services/connectors/connector-autostart";
export { buildConnectorChildEnv } from "./services/connectors/connector-child-env";
export { cleanupConnectorInstanceViaCli } from "./services/connectors/connector-cleanup";
export {
	ADOPTED_POLL_INTERVAL_MS,
	ConnectorSupervisor,
	type ConnectorSupervisorDeps,
	getActiveConnectorSupervisor,
	RESTART_BASE_DELAY_MS,
	RESTART_COUNTER_RESET_MS,
	RESTART_GIVE_UP_AFTER,
	RESTART_MAX_DELAY_MS,
	STOP_SIGKILL_TIMEOUT_MS,
	STOP_SIGTERM_TIMEOUT_MS,
	setActiveConnectorSupervisor,
} from "./services/connectors/connector-supervisor";
export {
	FeatureFlagsService,
	type FeatureFlagsServiceOptions,
	NoOpFeatureFlagsProvider,
} from "./services/feature-flags";
export type {
	GlobalCompactionMode,
	GlobalCompactionStrategy,
	GlobalPlanActMode,
	GlobalSettings,
} from "./services/global-settings";
export {
	filterDisabledPluginPaths,
	filterDisabledTools,
	filterExtensionToolRegistrations,
	GlobalSettingsSchema,
	isAgentPluginDisabledGlobally,
	isAutoUpdateEnabledGlobally,
	isModelToolEnabledGlobally,
	isPluginDisabledGlobally,
	isTelemetryOptedOutGlobally,
	isToolDisabledGlobally,
	readCloudModelIdGlobally,
	readCompactionModeGlobally,
	readCompactionStrategyGlobally,
	readGlobalSettings,
	readPlanActModeGlobally,
	readToolAutoApproveGlobally,
	readTuiThemeGlobally,
	resolveDisabledAgentPluginNames,
	resolveDisabledPluginPaths,
	resolveDisabledToolNames,
	resolveModelToolSettings,
	setAutoUpdateEnabledGlobally,
	setCloudModelIdGlobally,
	setCompactionModeGlobally,
	setCompactionStrategyGlobally,
	setDisabledAgentPlugin,
	setDisabledPlugin,
	setDisabledTools,
	setModelToolEnabledGlobally,
	setPlanActModeGlobally,
	setTelemetryOptOutGlobally,
	setToolAutoApproveGlobally,
	setTuiThemeGlobally,
	toggleDisabledTool,
	writeGlobalSettings,
} from "./services/global-settings";
export type {
	MarketplaceActionResult,
	MarketplaceEntryInput,
	MarketplacePrimitiveType,
	MarketplaceSpawnCommand,
	MarketplaceSpawnResult,
	UninstallMarketplaceEntryOptions,
} from "./services/marketplace";
export {
	findInstalledGlobalMarketplaceSkillName,
	getGlobalMarketplaceSkillPaths,
	getMarketplaceSkillCandidates,
	isMarketplaceSkillInstalled,
	marketplaceEntryKey,
	resolveMarketplaceMcpServerName,
	uninstallMarketplaceEntry,
	uninstallMarketplaceMcpServerFromSettings,
	uninstallMarketplacePlugin,
	uninstallMarketplaceSkill,
} from "./services/marketplace";
export type {
	McpInstallOptions,
	McpInstallResult,
	McpUninstallOptions,
	McpUninstallResult,
} from "./services/mcp-install";
export {
	buildMcpInstallTransport,
	installMcpServer,
	parseMcpHeaders,
	parseMcpInstallArgs,
	uninstallMcpServer,
} from "./services/mcp-install";
export type {
	PluginCommandCatalog,
	PluginCommandResult,
	PluginCommandsApi,
	PluginCommandTarget,
	PluginSlashCommand,
} from "./services/plugin-command-api";
export {
	normalizePluginCommandName,
	parsePluginCommand,
} from "./services/plugin-command-api";
export type {
	ParsedPluginSource,
	PluginInstallOptions,
	PluginInstallResult,
	PluginInstallSourceType,
	PluginMcpOAuthCandidate,
} from "./services/plugin-install";
export {
	collectPluginMcpOAuthCandidates,
	installPlugin,
	isOfficialPluginSlug,
	parsePluginSource,
} from "./services/plugin-install";
export type {
	PluginMcpSettingsMutation,
	PluginMcpSettingsSyncResult,
	RemovePluginMcpServersFromSettingsOptions,
	SyncPluginMcpServersToSettingsOptions,
} from "./services/plugin-mcp-settings";
export {
	disablePluginMcpServersInSettings,
	removePluginMcpServersFromSettings,
	syncPluginMcpServersToSettings,
} from "./services/plugin-mcp-settings";
export type {
	ListPluginToolsResult,
	PluginContributionSummary,
	PluginToolSummary,
} from "./services/plugin-tools";
export {
	listPluginTools,
	listPluginToolsWithDiagnostics,
} from "./services/plugin-tools";
export type {
	PluginUninstallOptions,
	PluginUninstallResult,
} from "./services/plugin-uninstall";
export { uninstallPlugin } from "./services/plugin-uninstall";
export {
	ensureCustomProvidersLoadedSync,
	readModelsFileSync,
	resolveModelsRegistryPath,
	type StoredModelEntry,
	type StoredProviderEntry,
	syncStoredProviderRegistration,
	writeModelsFileSync,
} from "./services/providers/local-provider-registry";
export {
	addLocalProvider,
	type CreateConfiguredStreamingTranscriptionSessionRequest,
	createConfiguredStreamingTranscriptionSession,
	type DeleteLocalProviderRequest,
	deleteLocalProvider,
	ensureCustomProvidersLoaded,
	getLocalProviderModels,
	getLocalTranscriptionModels,
	isDedicatedTranscriptionModel,
	listLocalProviders,
	loginAndSaveLocalProviderOAuthCredentials,
	loginLocalProvider,
	markLocalProviderEnabled,
	normalizeOAuthProvider,
	refreshProviderModelsFromSource,
	resolveLocalClineAuthToken,
	saveLocalProviderOAuthCredentials,
	saveLocalProviderSettings,
	saveVoiceInputSettings,
	type TranscribeConfiguredVoiceInputRequest,
	type TranscribeLocalAudioRequest,
	transcribeConfiguredVoiceInput,
	transcribeLocalAudio,
	type UpdateLocalProviderRequest,
	updateLocalProvider,
} from "./services/providers/local-provider-service";
export {
	getProviderConfigFields,
	isLocalAuthProvider,
	type ProviderConfigFieldKey,
	type ProviderConfigFieldRequirement,
	type ProviderConfigFields,
} from "./services/providers/provider-config-fields";
export { isProviderSettingsUsable } from "./services/providers/provider-readiness";
// The durable `messages.json` serializer. Hosts that restore a persisted
// session MUST serialize through the same writer the SDK storage layer uses
// (`SessionManifestStore.persistSessionMessages` -> `buildMessagesFilePayload`),
// so this is a supported cross-package contract, not an internal detail.
export { buildMessagesFilePayload } from "./services/session-data";
export * from "./services/session-import";
export {
	type MigrateLegacyProviderSettingsOptions,
	type MigrateLegacyProviderSettingsResult,
	migrateLegacyProviderSettings,
} from "./services/storage/provider-settings-legacy-migration";
export { ProviderSettingsManager } from "./services/storage/provider-settings-manager";
export { SqliteSessionStore } from "./services/storage/sqlite-session-store";
export {
	SqliteTeamStore,
	type SqliteTeamStoreOptions,
} from "./services/storage/team-store";
export {
	resolveCoreDeviceId,
	resolveCoreDistinctId,
} from "./services/telemetry";
export type {
	CaptureAgentUnexpectedReasoningTokensInput,
	CaptureCompactionExecutedProperties,
	CaptureCompactionSkippedProperties,
	GitSnapshotProperties,
	TelemetryAgentIdentityProperties,
	TelemetryAgentKind,
	TelemetryCompactionMode,
	TelemetryCompactionStrategy,
	WorkspaceInitErrorProperties,
	WorkspaceInitializedProperties,
	WorkspacePathResolvedProperties,
} from "./services/telemetry/core-events";
export {
	CORE_TELEMETRY_EVENTS,
	captureAgentCreated,
	captureAgentTeamCreated,
	captureAgentUnexpectedReasoningTokens,
	captureAuthFailed,
	captureAuthLoggedOut,
	captureAuthRefreshSoftFailure,
	captureAuthStarted,
	captureAuthSucceeded,
	captureCompactionExecuted,
	captureCompactionSkipped,
	captureConversationTurnEvent,
	captureDiffEditFailure,
	captureExtensionActivated,
	captureGitSnapshot,
	captureHookDiscovery,
	captureMentionFailed,
	captureMentionSearchResults,
	captureMentionUsed,
	captureMistakeLimitReached,
	captureModeSwitch,
	captureProviderApiError,
	captureProviderConfigured,
	captureSkillUsed,
	captureSubagentExecution,
	captureTaskCompleted,
	captureTaskCreated,
	captureTaskRestarted,
	captureTokenUsage,
	captureToolUsage,
	captureWorkspaceInitError,
	captureWorkspaceInitialized,
	captureWorkspacePathResolved,
	clearAccountTelemetryIdentity,
	identifyAccount,
} from "./services/telemetry/core-events";
export type { ITelemetryAdapter } from "./services/telemetry/ITelemetryAdapter";
export {
	type ConfiguredTelemetryHandle,
	type CreateOpenTelemetryTelemetryServiceOptions,
	createConfiguredTelemetryHandle,
	createConfiguredTelemetryService,
	createOpenTelemetryTelemetryService,
	OpenTelemetryProvider,
	type OpenTelemetryProviderOptions,
} from "./services/telemetry/OpenTelemetryProvider";
export {
	type ClientTelemetryContext,
	createClientScopedTelemetryService,
	createScopedTelemetryService,
	resolveClientTelemetryProperties,
} from "./services/telemetry/scoped-telemetry";
export {
	TelemetryLoggerSink,
	type TelemetryLoggerSinkOptions,
} from "./services/telemetry/TelemetryLoggerSink";
export {
	accumulateUsageTotals,
	createInitialAccumulatedUsage,
	getCurrentContextSize,
	summarizeUsageFromMessages,
} from "./services/usage";
export type {
	FastFileIndexOptions,
	MentionEnricherOptions,
	MentionEnrichmentResult,
} from "./services/workspace";
export {
	enrichPromptWithMentions,
	ensureChatWorkspace,
	getFileIndex,
	prewarmFileIndex,
} from "./services/workspace";
export type {
	WorkspaceManager,
	WorkspaceManagerEvent,
} from "./services/workspace/workspace-manager";
export { InMemoryWorkspaceManager } from "./services/workspace/workspace-manager";
export {
	buildWorkspaceMetadata,
	generateWorkspaceInfo,
	generateWorkspaceInfoWithDiagnostics,
	normalizeWorkspacePath,
} from "./services/workspace/workspace-manifest";
export {
	buildCheckpointWorkspaceDiff,
	type CheckpointComparePlan,
	type CheckpointContentDiff,
	type CheckpointWorkspaceCompareResult,
	compareCheckpointToWorkspace,
	createCheckpointComparePlan,
} from "./session/checkpoint-diff";
export {
	createRestoredCheckpointMetadata,
	findCheckpointForRun,
	readSessionCheckpointHistory,
	trimMessagesBeforeUserRun,
} from "./session/checkpoint-restore";
export {
	projectSessionMessagesForDisplay,
	type SessionDisplayMessage,
} from "./session/display-messages";
export {
	type CompletionProvenance,
	type CompletionProvenanceState,
	type CompletionProvenanceWriteResult,
	type CompletionProvenanceHistory,
	COMPLETION_PROVENANCE_AUTHORITY,
	COMPLETION_PROVENANCE_KIND,
	COMPLETION_PROVENANCE_METADATA_KEY,
	COMPLETION_PROVENANCE_HISTORY_KIND,
	COMPLETION_PROVENANCE_HISTORY_METADATA_KEY,
	buildCompletionProvenanceMessage,
	buildCompletionProvenanceHistoryMessage,
	completionProvenanceKey,
	isCompletionProvenance,
	isCompletionProvenanceHistory,
	readCompletionProvenance,
	readCompletionProvenanceHistory,
} from "./runtime/host/completion-authority-provenance";
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C04): the REAL model-facing message
// construction — the codec that DROPS `displayOnly` records before a provider
// prompt is built. Exported so a witness can establish provenance
// prompt-leakage against the actual codec instead of asserting metadata shape.
export { messageToAgentMessages } from "./runtime/config/agent-message-codec";
export { createForkSessionMetadata } from "./session/fork-metadata";
export { FileSessionService } from "./session/services/file-session-service";
export {
	deriveSubsessionStatus,
	makeSubSessionId,
	makeTeamTaskSubSessionId,
	sanitizeSessionToken,
} from "./session/models/session-graph";
export type { SessionManifest } from "./session/models/session-manifest";
export type { SessionRow } from "./session/models/session-row";
export * from "./session/search";
export {
	__resetActiveListSessionsCallerForTests,
	__resetSessionListingDiagnosticSinkForTests,
	consumeActiveListSessionsCaller,
	getSessionListingDiagnosticSink,
	peekActiveListSessionsCaller,
	runInListSessionsCallerContext,
	SessionListingCallerClass,
	type SessionListingCallerClassValue,
	type SessionListingDiagnosticSink,
	setSessionListingDiagnosticSink,
} from "./session/services/session-listing-diagnostic-sink";
export type {
	CreateRootSessionWithArtifactsInput,
	RootSessionArtifacts,
} from "./session/services/session-service";
export { CoreSessionService } from "./session/services/session-service";
export type {
	CoreSessionCheckpointSnapshot,
	CoreSessionSnapshot,
} from "./session/session-snapshot";
export { createCoreSessionSnapshot } from "./session/session-snapshot";
export type {
	SessionCheckpointRestoreContext,
	SessionCheckpointRestoreResult,
	SessionVersioningErrorCode,
} from "./session/session-versioning-service";
export {
	SessionVersioningError,
	SessionVersioningService,
} from "./session/session-versioning-service";
export {
	FileTeamPersistenceStore,
	type FileTeamPersistenceStoreOptions,
} from "./session/stores/team-persistence-store";
export {
	countUserRunMessages,
	getUserRunSpan,
	isUserRunMessage,
	type MessageDisplayRole,
	resolveMessageDisplayRole,
} from "./session/user-run-messages";
export type {
	CorePluginContributions,
	CorePluginSettingsSnapshot,
	CorePluginSettingsSource,
	CoreSettingsItem,
	CoreSettingsItemKind,
	CoreSettingsItemSource,
	CoreSettingsListInput,
	CoreSettingsMutationResult,
	CoreSettingsServiceOptions,
	CoreSettingsSnapshot,
	CoreSettingsToggleInput,
	CoreSettingsType,
} from "./settings";
export {
	CoreSettingsService,
	createCoreSettingsService,
} from "./settings";
export * from "./tasks";
export type {
	ChatMessage,
	ChatMessageImage,
	ChatSessionConfig,
	ChatSessionStatus,
	ChatSummary,
	ChatViewState,
} from "./types/chat-schema";
export {
	ChatMessageImageSchema,
	ChatMessageRoleSchema,
	ChatMessageSchema,
	ChatSessionConfigSchema,
	ChatSessionStatusSchema,
	ChatSummarySchema,
	ChatViewStateSchema,
} from "./types/chat-schema";
export type { SessionMessagesArtifactUploader } from "./types/session";
export { CORE_BUILD_VERSION } from "./version";
export async function loadOpenTelemetryAdapter() {
	return import("./services/telemetry/index.js");
}
export { Agent, createAgentRuntime } from "@cline/agents";
export {
	type ArtifactPublicationFile,
	type ArtifactPublicationResult,
	type ArtifactPublisher,
	createPublishArtifactsTool,
} from "./artifacts/publish";
export type { ConnectorsRequest } from "./extensions/composio/composio-meta-tools";
export { resolveComposioConnectionStatePath } from "./extensions/composio/composio-tools-extension";
// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01: the
// adjudication candidate continuity contract.
//
// The module is a PRODUCTION seam for a HOST-SUPPLIED, TASK-SCOPED
// vocabulary: without a supplied vocabulary no candidate is accepted, and
// without a supplied revision resolver no source revision can be bound.
//
// The accepted candidate remains MODEL-AUTHORED and PROVISIONAL. It is
// never promoted above its canonical evidence, and it never gains
// authority the canonical tool-call/result record does not give it.
export {
	type AcceptedAdjudication,
	type AcquisitionEvidence,
	type AcquisitionEvidenceLedger,
	ADJUDICATION_ENVELOPE_KIND,
	ADJUDICATION_ENVELOPE_SCHEMA_VERSION,
	ADJUDICATION_INSTRUCTION_HEADING,
	ADJUDICATION_SECTION_HEADING,
	type AdjudicationAcceptance,
	type AdjudicationApplicationResult,
	type AdjudicationCandidate,
	AdjudicationEvidenceRegistry,
	type AdjudicationParseOutcome,
	type AdjudicationVocabulary,
	acquiredContentIdentity,
	applyAdjudicationContinuityToCompactedMessages,
	applyAdjudicationPublicationInstruction,
	applyAdjudicationSectionToSummary,
	attachEvidenceHandlesToAgentMessages,
	attachEvidenceHandlesToMessages,
	buildAcquisitionEvidenceLedger,
	buildCanonicalEvidenceLedger,
	type CanonicalEvidenceLedger,
	captureAcquisitionEvidence,
	collectPublishedAdjudicationCandidates,
	deriveAcceptedAdjudications,
	EVIDENCE_HANDLE_HEX_LENGTH,
	EVIDENCE_HANDLE_MARKER,
	EVIDENCE_HANDLE_PREFIX,
	extractAcquiredSourcePaths,
	extractSourcePath,
	hasAuthorizedVocabulary,
	MAX_ADJUDICATION_ENVELOPE_CHARS,
	MAX_ADJUDICATION_ENVELOPE_ENTRIES,
	MAX_CARRIED_ADJUDICATION_CHARS,
	MAX_CARRIED_ADJUDICATIONS,
	parseAdjudicationEnvelope,
	type ResolveAdjudicationCandidateOptions,
	type RevisionBinding,
	renderAdjudicationPublicationInstruction,
	renderAdjudicationSection,
	renderEvidenceHandleTrailer,
	renderSourceRevisionIdentity,
	resolveAdjudicationCandidate,
	type SourceRevision,
	type SourceRevisionBinding,
	type SourceRevisionResolver,
	stripAdjudicationPublicationInstruction,
	stripAdjudicationSection,
	stripEvidenceHandleTrailers,
} from "./extensions/context/adjudication-continuity";
export {
	createCompactionStateAwarePrepareTurn,
	createContextCompactionPrepareTurn,
} from "./extensions/context/compaction";
// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3): export
// the production budget resolver + ceiling sanitizer so the host can resolve
// the SAME effective input budget the compaction policy applies.
export { normalizeUserContextCeiling } from "./extensions/context/compaction-shared";
// ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-CORRECTION01: the verified
// tool-outcome extraction and pure carry-forward transformation. The
// canonical session history stays the only authority; this module is a pure
// projection over it, never a second evidence owner. A generated summary may
// omit historical detail, but it must not become more authoritative than the
// canonical record of what actually executed.
//
// CORRECTION01: the carried evidence is STRUCTURED and ALLOWLISTED. It
// never carries raw tool output, so no credential-bearing stdout/stderr can
// reach the provider-visible summary. Attribution FAILS CLOSED on ambiguous
// ids, tool-name mismatches and out-of-order results.
export {
	applyEvidenceToSummary,
	applyVerifiedEvidenceToCompactedMessages,
	COMMAND_CLASSIFICATION_ALLOWLIST,
	COMMAND_SUBCOMMAND_ALLOWLIST,
	classifyCommand,
	classifyToolResultStatus,
	EVIDENCE_SECTION_HEADING,
	type EvidenceApplicationResult,
	extractVerifiedToolOutcomes,
	MAX_CARRIED_OUTCOME_CHARS,
	MAX_CARRIED_OUTCOMES,
	MAX_CARRIED_SUBJECT_CHARS,
	MAX_CARRIED_SUBJECTS,
	type RejectedVerifiedOutcome,
	renderEvidenceSection,
	sanitizeOutcomeText,
	stripEvidenceSection,
	type VerifiedOutcomeEvidence,
	type VerifiedOutcomeLedger,
	type VerifiedOutcomeRejectionReason,
	type VerifiedOutcomeStatus,
	type VerifiedToolOutcome,
} from "./extensions/context/evidence-continuity";
export { summarizeConversation } from "./extensions/context/summarize-conversation";
// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01: the active
// task-contract extraction and pure carry-forward transformation. The
// canonical session history stays the only authority; this module is a pure
// projection over it, never a second task-state owner.
export {
	applyTaskContractToCompactedMessages,
	applyTaskContractToSummary,
	extractActiveTaskContract,
	renderTaskContractSection,
	stripTaskContractSection,
	TASK_CONTRACT_SECTION_HEADING,
	TaskContractBudgetError,
} from "./extensions/context/task-contract";
export {
	CLINE_PLUGIN_RUNTIME_DIR_ENV,
	resolvePluginRuntimeDirectory,
	setPluginSandboxLauncher,
} from "./extensions/plugin/plugin-runtime";
export {
	ALL_DEFAULT_TOOL_NAMES,
	type ApplyPatchExecutor,
	type ApplyPatchInput,
	type AskQuestionExecutor,
	type BuiltinToolAvailabilityContext,
	CommandExitError,
	CommandSpawnError,
	CommandTerminationError,
	type CreateBuiltinToolsOptions,
	type CreateDefaultToolsOptions,
	computePatchChanges,
	createApplyPatchExecutor,
	createBuiltinTools,
	createDefaultExecutors,
	createDefaultShellExecutor,
	createDefaultTools,
	createDefaultToolsWithPreset,
	createEditorExecutor,
	// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W5): the `editor`
	// tool factory, exported alongside `createShellTool` so a host can compose
	// the REAL production engineering tool without a deep source import.
	createEditorTool,
	createHostExecutionProgressClassifier,
	createShellExecutor,
	createShellTool,
	createToolPoliciesWithPreset,
	type DefaultExecutorsOptions,
	type DefaultToolName,
	DefaultToolNames,
	type DefaultToolsConfig,
	// ACT-CLINEMM-ESPC-03-C1 (C01): the VERIFIED OBSERVATION FACT channel.
	// A host shell executor that jointly knows terminality, positivity and the
	// raw delivered content reports the STABLE observation identity here.
	digestObservation,
	OBSERVATION_REPORTER_METADATA_KEY,
	type ObservationFactReporter,
	readObservationFactReporter,
	reportObservation,
	withObservationReporter,
	type EditFileInput,
	type EditorExecutor,
	type EditorExecutorOptions,
	getCoreAcpToolNames,
	getCoreBuiltinToolCatalog,
	getCoreDefaultEnabledToolIds,
	getCoreHeadlessToolNames,
	isCoreBuiltinToolAvailable,
	isInspectionCommandInput,
	isSkillsToolAvailable,
	MAX_COMMAND_OUTPUT_CHARS,
	normalizeRunCommandsInput,
	PATCH_MARKERS,
	PatchActionType,
	type PatchFileChange,
	resolveCoreSelectedToolIds,
	resolveToolClientType,
	type ShellExecutor,
	type ShellExecutorOptions,
	type StructuredCommandInput,
	StructuredCommandInputSchema,
	type SupervisableShellProcess,
	spawnSupervisableShellCommand,
	TEAM_TOOL_NAMES,
	type ToolCatalogEntry,
	type ToolClientType,
	type ToolExecutors,
	type ToolPolicyPresetName,
	type ToolPresetName,
	ToolPresets,
	truncateCommandOutput,
} from "./extensions/tools";
// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
// The authoritative filesystem-permission observation seam (capture,
// retention and coverage honesty). Exported so the host's completion
// report and Flight Recorder read from ONE authority.
// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01: the scan
// result carries the TRUTHFUL "was the whole output seen" signal, and the
// receipt bound makes the per-task retention bounded.
export {
	detectFilesystemPermissionErrors,
	FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS,
	FILESYSTEM_PERMISSION_MAX_OBSERVATIONS,
	FILESYSTEM_PERMISSION_MAX_RECEIPTS,
	FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES,
	FILESYSTEM_PERMISSION_MAX_SCANNED_LINES,
	type FilesystemPermissionAttribution,
	type FilesystemPermissionCoverage,
	type FilesystemPermissionEvidence,
	type FilesystemPermissionObservation,
	FilesystemPermissionObservationStore,
	type FilesystemPermissionScanResult,
	observationFromError,
	scanFilesystemPermissionErrors,
} from "./extensions/tools/executors/filesystem-permission-observation";
export { createHubPluginCommandsApi } from "./hub/client/plugin-commands";
export * from "./remote/remote-environments";
export { ensureLoginShellPath } from "./remote/shell-path";
export { resolveModelBehaviorTraceBudget } from "./runtime/observability/model-behavior-trace";
export type { SdkAbortCauseSnapshot } from "./runtime/observability/sdk-abort-cause-retention";
// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the bounded, local-only
// abnormal-terminal retention. It lives beside the runtime observability
// layer because the SDK owns the run-terminal and provider-request
// boundaries it correlates.
export {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getLatestSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	SDK_ABORT_CAUSE_MAX_EVENTS_PER_SNAPSHOT,
	SDK_ABORT_CAUSE_MAX_SNAPSHOT_BYTES,
	SDK_ABORT_CAUSE_MAX_SNAPSHOTS,
	setSdkAbortCauseRecordProvider,
} from "./runtime/observability/sdk-abort-cause-retention";
export type { TurnAbortOriginClass } from "./runtime/observability/turn-abort-origin-classification";
// ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01: the abort-ORIGIN classification.
// It reads ONLY the retained `abortOrigin` and never infers the origin from
// the terminal status. It decides NOTHING about recovery: whether a
// successor may be dispatched is a separate gate.
export {
	classifyAbortOrigin,
	classifyRetainedAbortOriginForSession,
	classifySnapshotAbortOrigin,
} from "./runtime/observability/turn-abort-origin-classification";
// ACT-CLINEMM-COMMAND-SANDBOX-BACKEND-ABSTRACTION01:
// sandbox backend abstraction (experimental, DEFAULT_OFF).
export {
	canonicalizeSandboxRoot,
	pathExistsForCanonicalization,
} from "./runtime/sandbox/canonical-paths";
export {
	DEFAULT_READONLY_ALLOW,
	getEnvironmentSemantics,
	isSecretShapedEnvName,
	materializeEnvironment,
	SAFE_ENVIRONMENT_BASELINE,
	SECRET_BLOCKLIST,
} from "./runtime/sandbox/environment";
// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
// Re-export the Seatbelt backend's diagnostic observer setter from
// its source module so the ClineMM policy seam can install a JSONL
// writer. Trade-off: this is a static re-export, which means
// importing @cline/core loads seatbelt-backend.ts at module-init
// time on every host (darwin AND non-darwin, including CLI /
// JetBrains). The Seatbelt backend is platform-agnostic at module
// load (no process.platform branches fire until isAvailable() is
// called, which only the ClineMM darwin + opt-in path does), so
// the only cost is ~2 KB of additional JS on non-darwin startup.
// The alternative — a dynamic import() inside the policy seam —
// would add a one-shot await on the first prepare() and is
// rejected on latency grounds. The ClineMM VSCode boot path
// already loads seatbelt-backend.ts eagerly in practice.
// Test-only: the diagnostic observer accessor + Seatbelt singleton
// + substrate probe are re-exported so apps/vscode vitest suites
// can construct fixtures. They are NOT used by production callers
// outside of `sandbox-policy.ts`. The cost is the same as
// `setSeatbeltDiagnosticObserver` above (≈2 KB static load).
export {
	getSeatbeltDiagnosticObserver,
	probeSeatbeltAvailability,
	SANDBOX_EXEC_PATH,
	SeatbeltSandboxBackendExperimental,
	setSeatbeltDiagnosticObserver,
} from "./runtime/sandbox/macos/seatbelt-backend";
export { noSandboxBackend } from "./runtime/sandbox/no-sandbox-backend";
// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01:
// Linux Bubblewrap backend singleton + discriminated readiness probe +
// trusted binary path. Exported so the ClineMM policy seam and tests can
// construct/observe the REAL backend instead of duplicating its logic.
export {
	BUBBLEWRAP_BACKEND_ID,
	BubblewrapSandboxBackendExperimental,
	BWRAP_PATH,
	createBubblewrapSandboxBackend,
	probeBubblewrapReadiness,
	type BubblewrapBackendDependencies,
	type BubblewrapReadiness,
} from "./runtime/sandbox/linux/bwrap-backend";
export {
	DEFAULT_SANDBOX_MODE,
	getSandboxBackend,
	readExperimentalSandboxOptIn,
	type SandboxBackendOptIn,
} from "./runtime/sandbox/sandbox-backend";
// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
// Trusted resolution of the approved development toolchain cache /
// module-store roots. Exported so the effective policy is OBSERVABLE
// (diagnostics, evidence) without reaching into a module path.
export {
	canonicalizeToolchainPath,
	resolveToolchainCacheRoots,
	resolveWritableToolchainCacheRoots,
	type ToolchainCacheDiagnostic,
	type ToolchainCacheResolution,
	type ToolchainCacheRoot,
} from "./runtime/sandbox/toolchain-cache-roots";
export type {
	CommandCapability,
	CommandInvocation,
	EnvironmentCapability,
	EnvironmentSemantics,
	SandboxBackend,
	SandboxBackendDiagnosticObserver,
	SandboxMode,
	SandboxNetwork,
	SandboxPreparedInvocation,
} from "./runtime/sandbox/types";
export { SandboxError } from "./runtime/sandbox/types";
export { isClineAccountFeatureEnabled } from "./services/feature-flags/cline-account-feature-flags";
export {
	applyClineFeaturedModels,
	type ClineRecommendedModel,
	type ClineRecommendedModelsData,
	FALLBACK_CLINE_RECOMMENDED_MODELS,
	type FetchClineRecommendedModelsOptions,
	fetchClineRecommendedModels,
	getCachedClineRecommendedModels,
	peekClineRecommendedModels,
	resetClineRecommendedModelsCacheForTests,
} from "./services/llms/cline-recommended-models";
export {
	clearLiveModelsCatalogCache,
	clearPrivateModelsCatalogCache,
	clearPublicModelsCatalogCache,
	DEFAULT_MODELS_CATALOG_URL,
	getLiveModelsCatalog,
	getProviderConfig,
	isPrivateModelCatalogProvider,
	OPENAI_COMPATIBLE_PROVIDERS,
	resolveProviderConfig,
} from "./services/llms/provider-defaults";
export type {
	AuthSettings,
	AwsSettings,
	AzureSettings,
	BuiltInProviderId,
	GcpSettings,
	ModelCatalogConfig,
	ModelCatalogSettings,
	OcaSettings,
	ProviderCapability,
	ProviderClient,
	ProviderConfig,
	ProviderDefaultsConfig,
	ProviderId,
	ProviderProtocol,
	ProviderSettings,
	ReasoningSettings,
	SapSettings,
	ToProviderConfigOptions,
} from "./services/llms/provider-settings";
export {
	AuthSettingsSchema,
	AwsSettingsSchema,
	AzureSettingsSchema,
	BUILT_IN_PROVIDER,
	BUILT_IN_PROVIDER_IDS,
	createProviderConfig,
	GcpSettingsSchema,
	isBuiltInProviderId,
	ModelCatalogSettingsSchema,
	normalizeProviderId,
	OcaSettingsSchema,
	ProviderClientSchema,
	ProviderIdSchema,
	ProviderProtocolSchema,
	ProviderSettingsSchema,
	parseSettings,
	ReasoningSettingsSchema,
	SapSettingsSchema,
	safeCreateProviderConfig,
	safeParseSettings,
	toProviderConfig,
} from "./services/llms/provider-settings";
export {
	defineLlmsConfig,
	loadLlmsConfigFromFile,
} from "./services/llms/runtime-config";
export {
	createLlmsSdk,
	DefaultLlmsSdk,
} from "./services/llms/runtime-registry";
export type {
	BuiltInProviderSummary,
	CreateHandlerInput,
	LlmsConfig,
	LlmsSdk,
	ProviderConfigDefaults,
	ProviderSelectionConfig,
	RegisterBuiltinProviderInput,
	RegisteredProviderSummary,
	RegisterModelInput,
	RegisterProviderInput,
} from "./services/llms/runtime-types";
export { SKILLS_CLI_PACKAGE, SKILLS_CLI_VERSION } from "./services/skills-cli";
export {
	TelemetryService,
	type TelemetryServiceOptions,
} from "./services/telemetry/TelemetryService";
export {
	createSessionCompactionState,
	parseSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "./session/models/session-compaction";
// Compatibility barrel (legacy imports).
export type { RuntimeEnvironment } from "./types";
export type { SessionStatus } from "./types/common";
export { SESSION_STATUSES, SessionSource } from "./types/common";
export type {
	ClineCoreStartConfig,
	CoreAgentMode,
	CoreCheckpointConfig,
	CoreCheckpointContext,
	CoreCompactionConfig,
	CoreCompactionContext,
	CoreCompactionResult,
	CoreCompactionStrategy,
	CoreCompactionSummarizerConfig,
	CoreModelConfig,
	CoreRuntimeFeatures,
	CoreSessionConfig,
} from "./types/config";
export type {
	CoreSessionEvent,
	SessionChunkEvent,
	SessionEndedEvent,
	SessionPendingPrompt,
	SessionPendingPromptSubmittedEvent,
	SessionPendingPromptsEvent,
	SessionTeamProgressEvent,
	SessionToolEvent,
} from "./types/events";
export type {
	ProviderTokenSource,
	StoredProviderModes,
	StoredProviderSettings,
	StoredProviderSettingsEntry,
} from "./types/provider-settings";
export {
	emptyStoredProviderSettings,
	StoredProviderModesSchema,
	StoredProviderSettingsEntrySchema,
	StoredProviderSettingsSchema,
} from "./types/provider-settings";
export type {
	SessionHistoryMetadata,
	SessionHistoryRecord,
	SessionRecord,
	SessionRef,
} from "./types/sessions";
export type { ArtifactStore, SessionStore, TeamStore } from "./types/storage";
// ACT-CLINEMM-HAA-04-03-C1 — the production attribution bridge and its bounded
// retained preparation seam. The extension's incident export reads the
// retained attribution through this surface; it is the SAME evidence route the
// incumbent cache evidence already uses.
export {
	buildProjectionStageObservations,
	classifyGatedRequestSeries,
	classifyLogicalIdentityRelation,
	classifyScopeComparability,
	classifySurfaceRelation,
	deriveProjectionStageConservation,
	PROJECTION_STAGE_NAMES,
	PROJECTION_STAGE_SCOPE,
	PROJECTION_STAGE_UNIT,
	type LogicalIdentityRelation,
	type ObservedScopeFacts,
	type PredecessorPresence,
	type ProjectionStageEndpoints,
	type ScopeComparability,
	type SeriesEvidence,
	type SurfaceDigestChain,
} from "./observability/pck-cache-latency/context-economics-bridge";
export {
	canonicalizeMessageForSurface,
	clearPreparationAttribution,
	computeSurfaceDigestChain,
	getPreparationAttributionRecords,
	getPreparationAttributionRetention,
	isPreparationAttributionCaptureArmed,
	measureToolResultTextBytes,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	readRetainedPreparationAttribution,
	setPreparationAttributionCaptureArmed,
	type FinalClientRepresentation,
	type PreparationAttributionRecord,
	type PreparationAttributionRetention,
	type PreparationObservation,
	type PreparationObservationContext,
	type RetainedPreparationAttribution,
	type SubmittedRequestLineageObservation,
} from "./observability/context-economics-preparation-capture";
