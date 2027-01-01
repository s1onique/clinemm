import type { TemporaryExternalPathAuthority } from "@cline/core"
import { AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import {
	ApiProvider,
	DEFAULT_API_PROVIDER,
	LiteLLMModelInfo,
	ModelInfo,
	type OcaModelInfo,
	OpenAiCompatibleModelInfo,
} from "@shared/api"
import { BrowserSettings, DEFAULT_BROWSER_SETTINGS } from "@shared/BrowserSettings"
import { ClineRulesToggles } from "@shared/cline-rules"
import type { CloudTaskTargetSelection, RememberedCloudStatuses } from "@shared/cloud/cloud-sessions"
import { HistoryItem } from "@shared/HistoryItem"
import { DEFAULT_MCP_DISPLAY_MODE, McpDisplayMode } from "@shared/McpDisplayMode"
import { toLegacyApiProvider } from "@shared/model-catalog/provider-helpers"
import { GlobalInstructionsFile } from "@shared/remote-config/schema"
import type { DurableJobPersistedLifecycleEntry } from "@shared/storage/durable-job-lifecycle"
import { Mode } from "@shared/storage/types"
import { TelemetrySetting } from "@shared/TelemetrySetting"
import { UserInfo } from "@shared/UserInfo"
import { LanguageModelChatSelector } from "vscode"
import { type BlobStoreSettings } from "./types"

// ============================================================================
// SINGLE SOURCE OF TRUTH FOR STORAGE KEYS
//
// Property definitions with types, default values, and metadata
// NOTE: When adding a new field, the scripts/generate-state-proto.mjs will be
// executed automatically to regenerate the proto/cline/state.proto file with the
// new fields once the file is staged and committed.
// ============================================================================

/**
 * Defines the shape of a field definition. Each field must have a `default` value,
 * and optionally can have `isAsync`, `isComputed`, or `transform` metadata.
 *
 * The type casting on `default` (e.g., `true as boolean`) is necessary because
 * TypeScript would otherwise infer the literal type (`true`) instead of the
 * wider type (`boolean`). This ensures the generated interfaces allow any
 * value of that type, not just the default literal.
 */
type FieldDefinition<T> = {
	default: T // The default value for the field with proper type casting using as (e.g., `true as boolean | undefined`)
	isAsync?: boolean
	isComputed?: boolean
	transform?: (value: any) => T
}

type FieldDefinitions = Record<string, FieldDefinition<any>>

export type ConfiguredAPIKeys = Partial<Record<ApiProvider, boolean>>
const REMOTE_CONFIG_EXTRA_FIELDS = {
	remoteConfiguredProviders: { default: [] as ApiProvider[] },
	allowedMCPServers: { default: [] as Array<{ id: string }> },
	remoteMCPServers: { default: undefined as Array<{ name: string; url: string; alwaysEnabled?: boolean }> | undefined },
	previousRemoteMCPServers: { default: undefined as Array<{ name: string; url: string }> | undefined },
	remoteGlobalRules: { default: undefined as GlobalInstructionsFile[] | undefined },
	remoteGlobalWorkflows: { default: undefined as GlobalInstructionsFile[] | undefined },
	remoteGlobalSkills: { default: undefined as GlobalInstructionsFile[] | undefined },
	blockPersonalRemoteMCPServers: { default: false as boolean },
	openTelemetryOtlpHeaders: { default: undefined as Record<string, string> | undefined },
	otlpMetricsHeaders: { default: undefined as Record<string, string> | undefined },
	otlpLogsHeaders: { default: undefined as Record<string, string> | undefined },
	blobStoreConfig: { default: undefined as BlobStoreSettings | undefined },
	configuredApiKeys: { default: {} as ConfiguredAPIKeys | undefined },
} satisfies FieldDefinitions

const GLOBAL_STATE_FIELDS = {
	clineVersion: { default: undefined as string | undefined },
	"cline.generatedMachineId": { default: undefined as string | undefined }, // Note, distinctId reads/writes this directly from/to StorageContext before StateManager is initialized.
	lastShownAnnouncementId: { default: undefined as string | undefined },
	taskHistory: { default: [] as HistoryItem[], isAsync: true },
	userInfo: { default: undefined as UserInfo | undefined },
	favoritedModelIds: { default: [] as string[] },
	// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01:
	// global default profile id. Mutated ONLY by the explicit
	// "Set as default" / "Clear default" actions; quick-switch
	// does NOT touch this key. Read/write via
	// apps/vscode/src/sdk/profile-store/session-binding.ts
	// (the canonical reader/writer pair).
	defaultModelProfileId: { default: undefined as string | undefined },
	mcpMarketplaceEnabled: { default: true as boolean },
	mcpResponsesCollapsed: { default: false as boolean },
	terminalReuseEnabled: { default: true as boolean },
	vscodeTerminalExecutionMode: {
		// Defaults only apply when no value is stored, so users who previously
		// chose either mode keep their saved preference.
		default: "vscodeTerminal" as "vscodeTerminal" | "backgroundExec",
	},
	isNewUser: { default: true as boolean },
	welcomeViewCompleted: { default: undefined as boolean | undefined },
	mcpDisplayMode: { default: DEFAULT_MCP_DISPLAY_MODE as McpDisplayMode },
	multiRootEnabled: { default: true as boolean },
	lastDismissedInfoBannerVersion: { default: 0 as number },
	lastDismissedModelBannerVersion: { default: 0 as number },
	lastDismissedCliBannerVersion: { default: 0 as number },
	// Organization id of the last successful managed remote-config publish.
	// Persistent evidence that this install is managed: the session gate uses it
	// to fail closed when the user's identity cannot be resolved (API unreachable)
	// instead of starting an unpoliced session. Cleared on explicit no-config.
	lastManagedOrganizationId: { default: undefined as string | undefined },
	remoteRulesToggles: { default: {} as ClineRulesToggles },
	remoteWorkflowToggles: { default: {} as ClineRulesToggles },
	remoteSkillsToggles: { default: {} as ClineRulesToggles },
	dismissedBanners: { default: [] as Array<{ bannerId: string; dismissedAt: number }> },
	// Last Local/Cloud choice (and repository) picked on the home screen for new tasks
	cloudTaskTarget: { default: undefined as CloudTaskTargetSelection | undefined },
	// Cline model picked in Settings for new cloud tasks
	cloudModelId: { default: undefined as string | undefined },
	// Last agent status confirmed over a live connection, per cloud session id
	cloudSessionStatuses: { default: {} as RememberedCloudStatuses },
	// Path to worktree that should auto-open Cline sidebar when launched
	worktreeAutoOpenPath: { default: undefined as string | undefined },
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	// the user's EXPLICIT OPT-IN to DETAILED local diagnostics.
	//
	// The MINIMAL incident capture is ALWAYS armed (the public build
	// must preserve a minimal local incident summary automatically).
	// This flag only raises the DEPTH to `detailed`, which additionally
	// retains the per-key detail map and the reconciliation timeline.
	//
	// The default is FALSE: the detailed depth is opt-in, never assumed.
	clineDetailedLocalDiagnosticsEnabled: { default: false as boolean },
	// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C1):
	// the DURABLE job lifecycle dispositions of background jobs.
	//
	// The job's terminal fact must survive the command registry's bounded
	// FIFO reclamation of the heavy backing, so the host-owned lifecycle
	// disposition (execution outcome, containment verdict, durable receipt
	// settlement, model-facing delivery) is persisted here through the
	// incumbent file-backed global state.
	//
	// This is the PERSISTENCE BOUNDARY of the durable job observation
	// capability: recovery is supported exactly as far as this key
	// carries, and no further.
	clineDurableJobLifecycles: {
		default: [] as DurableJobPersistedLifecycleEntry[],
	},
	// ACT-CLINEMM-OPD-03-C3 — I12/I08 DURABLE BOUNDED RECONCILIATION BUDGET.
	//
	// The ACCEPTED OCCURRENCE identities for which the single bounded,
	// read-only owner-bound reconciliation attempt was already COUNTED.
	//
	// The budget is persisted through the incumbent file-backed global state
	// so that a refresh, a history restore or a host restart can NEVER reset
	// it and duplicate the reconciliation (nor re-open an exhausted one). The
	// attempt is counted BEFORE the re-read, so the recorded identity is the
	// proof that the attempt was spent — it is never derived from a timestamp
	// or a recency window.
	//
	// The list is BOUNDED (most recent identities are retained, oldest are
	// dropped) so the durable value can never grow without limit.
	clineLifecycleReconciliationAttempts: {
		default: [] as string[],
	},
} satisfies FieldDefinitions

// Fields that map directly to ApiHandlerOptions in @shared/api.ts
const API_HANDLER_SETTINGS_FIELDS = {
	// Global configuration (not mode-specific)
	liteLlmBaseUrl: { default: undefined as string | undefined },
	liteLlmUsePromptCache: { default: undefined as boolean | undefined },
	openAiHeaders: { default: undefined as Record<string, string> | undefined },
	anthropicBaseUrl: { default: undefined as string | undefined },
	openRouterProviderSorting: { default: undefined as string | undefined },
	awsRegion: { default: undefined as string | undefined },
	awsUseCrossRegionInference: { default: undefined as boolean | undefined },
	awsUseGlobalInference: { default: undefined as boolean | undefined },
	awsBedrockUsePromptCache: { default: undefined as boolean | undefined },
	awsAuthentication: { default: undefined as string | undefined },
	awsUseProfile: { default: undefined as boolean | undefined },
	awsProfile: { default: undefined as string | undefined },
	awsBedrockEndpoint: { default: undefined as string | undefined },
	claudeCodePath: { default: undefined as string | undefined },
	vertexProjectId: { default: undefined as string | undefined },
	vertexRegion: { default: undefined as string | undefined },
	openAiBaseUrl: { default: undefined as string | undefined },
	ollamaBaseUrl: { default: undefined as string | undefined },
	ollamaApiOptionsCtxNum: { default: undefined as string | undefined },
	lmStudioBaseUrl: { default: undefined as string | undefined },
	lmStudioMaxTokens: { default: undefined as string | undefined },
	geminiBaseUrl: { default: undefined as string | undefined },
	requestyBaseUrl: { default: undefined as string | undefined },
	fireworksModelMaxCompletionTokens: { default: undefined as number | undefined },
	fireworksModelMaxTokens: { default: undefined as number | undefined },
	qwenCodeOauthPath: { default: undefined as string | undefined },
	azureApiVersion: { default: undefined as string | undefined },
	azureIdentity: { default: undefined as boolean | undefined },
	qwenApiLine: { default: undefined as string | undefined },
	moonshotApiLine: { default: undefined as string | undefined },
	asksageApiUrl: { default: undefined as string | undefined },
	requestTimeoutMs: { default: undefined as number | undefined },
	sapAiResourceGroup: { default: undefined as string | undefined },
	sapAiCoreTokenUrl: { default: undefined as string | undefined },
	sapAiCoreBaseUrl: { default: undefined as string | undefined },
	sapAiCoreUseOrchestrationMode: { default: true as boolean },
	difyBaseUrl: { default: undefined as string | undefined },
	zaiApiLine: { default: undefined as string | undefined },
	ocaBaseUrl: { default: undefined as string | undefined },
	minimaxApiLine: { default: undefined as string | undefined },
	ocaMode: { default: "internal" as string },
	aihubmixBaseUrl: { default: undefined as string | undefined },
	aihubmixAppCode: { default: undefined as string | undefined },

	// Plan mode configurations
	planModeApiModelId: { default: undefined as string | undefined },
	planModeThinkingBudgetTokens: { default: undefined as number | undefined },
	geminiPlanModeThinkingLevel: { default: undefined as string | undefined },
	planModeReasoningEffort: { default: undefined as string | undefined },
	planModeVerbosity: { default: undefined as string | undefined },
	planModeVsCodeLmModelSelector: { default: undefined as LanguageModelChatSelector | undefined },
	planModeAwsBedrockCustomSelected: { default: undefined as boolean | undefined },
	planModeAwsBedrockCustomModelBaseId: { default: undefined as string | undefined },
	planModeOpenRouterModelId: { default: undefined as string | undefined },
	planModeOpenRouterModelInfo: { default: undefined as ModelInfo | undefined },
	planModeClineModelId: { default: undefined as string | undefined },
	planModeClineModelInfo: { default: undefined as ModelInfo | undefined },
	planModeClinePassModelId: { default: undefined as string | undefined },
	planModeClinePassModelInfo: { default: undefined as ModelInfo | undefined },
	planModeOpenAiModelId: { default: undefined as string | undefined },
	planModeOpenAiModelInfo: { default: undefined as OpenAiCompatibleModelInfo | undefined },
	planModeOllamaModelId: { default: undefined as string | undefined },
	planModeLmStudioModelId: { default: undefined as string | undefined },
	planModeLiteLlmModelId: { default: undefined as string | undefined },
	planModeLiteLlmModelInfo: { default: undefined as LiteLLMModelInfo | undefined },
	planModeRequestyModelId: { default: undefined as string | undefined },
	planModeRequestyModelInfo: { default: undefined as ModelInfo | undefined },
	planModeTogetherModelId: { default: undefined as string | undefined },
	planModeFireworksModelId: { default: undefined as string | undefined },
	planModeSapAiCoreModelId: { default: undefined as string | undefined },
	planModeSapAiCoreDeploymentId: { default: undefined as string | undefined },
	planModeGroqModelId: { default: undefined as string | undefined },
	planModeGroqModelInfo: { default: undefined as ModelInfo | undefined },
	planModeBasetenModelId: { default: undefined as string | undefined },
	planModeBasetenModelInfo: { default: undefined as ModelInfo | undefined },
	planModeHuggingFaceModelId: { default: undefined as string | undefined },
	planModeHuggingFaceModelInfo: { default: undefined as ModelInfo | undefined },
	planModeHuaweiCloudMaasModelId: { default: undefined as string | undefined },
	planModeHuaweiCloudMaasModelInfo: { default: undefined as ModelInfo | undefined },
	planModeOcaModelId: { default: undefined as string | undefined },
	planModeOcaModelInfo: { default: undefined as OcaModelInfo | undefined },
	planModeOcaReasoningEffort: { default: undefined as string | undefined },
	planModeAihubmixModelId: { default: undefined as string | undefined },
	planModeAihubmixModelInfo: { default: undefined as OpenAiCompatibleModelInfo | undefined },
	planModeHicapModelId: { default: undefined as string | undefined },
	planModeHicapModelInfo: { default: undefined as ModelInfo | undefined },
	planModeNousResearchModelId: { default: undefined as string | undefined },
	planModeVercelAiGatewayModelId: { default: undefined as string | undefined },
	planModeVercelAiGatewayModelInfo: { default: undefined as ModelInfo | undefined },

	// Act mode configurations
	actModeApiModelId: { default: undefined as string | undefined },
	actModeThinkingBudgetTokens: { default: undefined as number | undefined },
	geminiActModeThinkingLevel: { default: undefined as string | undefined },
	actModeReasoningEffort: { default: undefined as string | undefined },
	actModeVerbosity: { default: undefined as string | undefined },
	actModeVsCodeLmModelSelector: { default: undefined as LanguageModelChatSelector | undefined },
	actModeAwsBedrockCustomSelected: { default: undefined as boolean | undefined },
	actModeAwsBedrockCustomModelBaseId: { default: undefined as string | undefined },
	actModeOpenRouterModelId: { default: undefined as string | undefined },
	actModeOpenRouterModelInfo: { default: undefined as ModelInfo | undefined },
	actModeClineModelId: { default: undefined as string | undefined },
	actModeClineModelInfo: { default: undefined as ModelInfo | undefined },
	actModeClinePassModelId: { default: undefined as string | undefined },
	actModeClinePassModelInfo: { default: undefined as ModelInfo | undefined },
	actModeOpenAiModelId: { default: undefined as string | undefined },
	actModeOpenAiModelInfo: { default: undefined as OpenAiCompatibleModelInfo | undefined },
	actModeOllamaModelId: { default: undefined as string | undefined },
	actModeLmStudioModelId: { default: undefined as string | undefined },
	actModeLiteLlmModelId: { default: undefined as string | undefined },
	actModeLiteLlmModelInfo: { default: undefined as LiteLLMModelInfo | undefined },
	actModeRequestyModelId: { default: undefined as string | undefined },
	actModeRequestyModelInfo: { default: undefined as ModelInfo | undefined },
	actModeTogetherModelId: { default: undefined as string | undefined },
	actModeFireworksModelId: { default: undefined as string | undefined },
	actModeSapAiCoreModelId: { default: undefined as string | undefined },
	actModeSapAiCoreDeploymentId: { default: undefined as string | undefined },
	actModeGroqModelId: { default: undefined as string | undefined },
	actModeGroqModelInfo: { default: undefined as ModelInfo | undefined },
	actModeBasetenModelId: { default: undefined as string | undefined },
	actModeBasetenModelInfo: { default: undefined as ModelInfo | undefined },
	actModeHuggingFaceModelId: { default: undefined as string | undefined },
	actModeHuggingFaceModelInfo: { default: undefined as ModelInfo | undefined },
	actModeHuaweiCloudMaasModelId: { default: undefined as string | undefined },
	actModeHuaweiCloudMaasModelInfo: { default: undefined as ModelInfo | undefined },
	actModeOcaModelId: { default: undefined as string | undefined },
	actModeOcaModelInfo: { default: undefined as OcaModelInfo | undefined },
	actModeOcaReasoningEffort: { default: undefined as string | undefined },
	actModeAihubmixModelId: { default: undefined as string | undefined },
	actModeAihubmixModelInfo: { default: undefined as OpenAiCompatibleModelInfo | undefined },
	actModeHicapModelId: { default: undefined as string | undefined },
	actModeHicapModelInfo: { default: undefined as ModelInfo | undefined },
	actModeNousResearchModelId: { default: undefined as string | undefined },
	actModeVercelAiGatewayModelId: { default: undefined as string | undefined },
	actModeVercelAiGatewayModelInfo: { default: undefined as ModelInfo | undefined },

	// Model-specific settings
	// The transform folds SDK provider-id spellings (e.g. `openai-compatible`)
	// back to the legacy `ApiProvider` spelling (`openai`) when state written
	// by older builds or other hosts is loaded from disk.
	planModeApiProvider: {
		default: DEFAULT_API_PROVIDER as ApiProvider,
		transform: (v: any) => (typeof v === "string" ? toLegacyApiProvider(v) : v),
	},
	actModeApiProvider: {
		default: DEFAULT_API_PROVIDER as ApiProvider,
		transform: (v: any) => (typeof v === "string" ? toLegacyApiProvider(v) : v),
	},

	// Deprecated model settings
	hicapModelId: { default: undefined as string | undefined },
	lmStudioModelId: { default: undefined as string | undefined },
} satisfies FieldDefinitions

const USER_SETTINGS_FIELDS = {
	// Settings that are NOT part of ApiHandlerOptions
	autoApprovalSettings: {
		default: DEFAULT_AUTO_APPROVAL_SETTINGS as AutoApprovalSettings,
	},
	globalClineRulesToggles: { default: {} as ClineRulesToggles },
	globalWorkflowToggles: { default: {} as ClineRulesToggles },
	globalSkillsToggles: { default: {} as Record<string, boolean> },
	browserSettings: {
		default: DEFAULT_BROWSER_SETTINGS as BrowserSettings,
		transform: (v: any) => ({ ...DEFAULT_BROWSER_SETTINGS, ...v }),
	},
	telemetrySetting: { default: "unset" as TelemetrySetting },
	planActSeparateModelsSetting: { default: false as boolean, isComputed: true },
	enableCheckpointsSetting: { default: true as boolean },
	shellIntegrationTimeout: { default: 4000 as number },
	defaultTerminalProfile: { default: "default" as string },
	hooksEnabled: { default: true as boolean },
	useAutoCondense: { default: true as boolean },
	// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the operator-
	// configurable, request-local `beforeModel` completion checkpoint.
	//
	//   - beforeModelCheckpointEnabled  -> OFF by default (no model-visible
	//     or execution-semantic change when disabled).
	//   - beforeModelCheckpointText     -> the exact operator prompt text.
	//     Empty by default. The text is PRESERVED when the toggle is
	//     disabled (disabling never deletes the saved text).
	//   - beforeModelCheckpointInterval -> fire after every N completed
	//     tool-using assistant turns. Default 4.
	//
	// The effective configuration is resolved (and FROZEN) when a new SDK
	// session is built — see `resolveEffectiveBeforeModelCheckpoint` in
	// `src/shared/storage/beforeModelCheckpoint.ts`.
	beforeModelCheckpointEnabled: { default: false as boolean },
	beforeModelCheckpointText: { default: "" as string },
	beforeModelCheckpointInterval: { default: 4 as number },
	// ACT-CLINEMM-USER-CONTEXT-CEILING01: user-controlled effective context/
	// input ceiling. Undefined = Auto (canonical model/provider effective
	// input capacity). Persisted as a positive integer token count; the
	// resolver sanitizes non-positive / non-integer values at consumption
	// time, so a malformed persisted value silently degrades to Auto.
	userContextCeiling: { default: undefined as number | undefined },
	subagentsEnabled: { default: false as boolean },
	worktreesEnabled: { default: false as boolean },
	// ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
	// ACT-CLINEMM-SANDBOX-CAPABILITIES-LIVE-REGRESSION01:
	// Persisted Settings values that bind to the two capability
	// selectors in apps/vscode/src/sdk/sandbox-policy.ts:
	//   - clinemmSafeYoloAllowNetwork   -> SandboxNetwork 'allow' | 'deny'
	//   - clinemmSafeYoloAllowSshAgent  -> SshAuthenticationAuthority 'agent' | undefined
	//
	// ACT-CLINEMM-SANDBOX-CAPABILITIES-LIVE-REGRESSION01:
	// The original implementation declared `default: false as boolean`.
	// Combined with readGlobalStateFromStorage's
	//   `if (value === undefined) { value = getDefaultValue(stateKey) }`
	// branch, this caused LEGACY state files (where the key is absent)
	// to hydrate to a CACHED `false`. That `false` then flowed through
	// the safeYoloCapabilitySource closure into
	// resolveSafeYoloCapabilityFromState, which maps `false -> "deny"`.
	// The "deny" override replaced the env-only path and silently
	// disabled network egress for users who never touched the toggle.
	//
	// The fix is to declare the defaults as `undefined` so a missing
	// key stays `undefined` through hydration, satisfying the
	// documented 3-valued contract on SafeYoloCapabilitySnapshot:
	//   - `undefined` (= no persisted opinion, fall through to env)
	//   - `true`      (= "allow" / "agent")
	//   - `false`     (= "deny" / "deny"; persistence authoritative)
	//
	// A user who has never opened the Settings UI MUST NOT have their
	// env opt-in overridden by a silent default; an explicit
	// `false` from the Settings UI MUST continue to mean
	// authoritative deny.
	clinemmSafeYoloAllowNetwork: { default: undefined as boolean | undefined },
	clinemmSafeYoloAllowSshAgent: { default: undefined as boolean | undefined },
	// ACT-CLINEMM-ALM-02: the operator's PERSISTENT GLOBAL Learn preference.
	// One boolean, global (extension/profile) scope, default OFF for existing
	// and new installations. It is an explicit persistent opt-in to the
	// existing ALL-based Learn mode — not a resource grant, not a one-shot
	// arm, not a task property, not an envvar and not model-writable. Written
	// only through the incumbent operator settings boundary
	// (updateSettings RPC -> StateManager.setGlobalState). Absent/false is
	// exactly the incumbent ordinary behaviour.
	clinemmApprovalLearningEnabled: { default: false as boolean },
	// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
	// User-enabled, expiring exception to R0 workspace path authority.
	// Default empty (the pre-ACT contract;
	// MIGRATION_OR_DEFAULT_AUTHORITY_DELTA = 0 for the absent-key
	// category). The host validator REJECTS at write time any entry
	// whose expiresAt exceeds now + 24h; the runtime filter
	// (`filterActiveTemporaryExternalPathEntries`) re-applies the same
	// temporal + ceiling invariant at consumption time as
	// defense-in-depth.
	clinemmTemporaryExternalPathAuthorities: {
		default: [] as TemporaryExternalPathAuthority[],
	},
	// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
	// Explicit, persistent operator opt-in for a bounded R0 read-only
	// path-containment exception on the SINGLE fixed canonical macOS root
	// `/private/tmp`, surviving the 24h lease horizon and extension
	// restarts until revoked. Strictly boolean, default FALSE — absent or
	// `false` is exactly the incumbent ordinary behaviour (the timed lease
	// list above remains the only mechanism for arbitrary paths). The host
	// reads this from the SAME single durable-file snapshot as the timed
	// list at the policy decision boundary; only a literal boolean `true`
	// grants the fixed root (see `isPersistentPrivateTmpGrantEnabled`).
	clinemmAlwaysAllowPrivateTmpR0: { default: false as boolean },
	cloudSessionsEnabled: { default: false as boolean },
	preferredLanguage: { default: "English" as string },
	mode: { default: "act" as Mode },
	backgroundEditEnabled: { default: false as boolean },
	optOutOfRemoteConfig: { default: false as boolean },
	showFeatureTips: { default: false as boolean },

	// OpenTelemetry configuration
	openTelemetryEnabled: { default: true as boolean },
	openTelemetryMetricsExporter: { default: undefined as string | undefined },
	openTelemetryLogsExporter: { default: undefined as string | undefined },
	openTelemetryTracesExporter: { default: undefined as string | undefined },
	openTelemetryOtlpProtocol: { default: "http/json" as string | undefined },
	openTelemetryOtlpEndpoint: { default: "http://localhost:4318" as string | undefined },
	openTelemetryOtlpMetricsProtocol: { default: undefined as string | undefined },
	openTelemetryOtlpMetricsEndpoint: { default: undefined as string | undefined },
	openTelemetryOtlpLogsProtocol: { default: undefined as string | undefined },
	openTelemetryOtlpLogsEndpoint: { default: undefined as string | undefined },
	openTelemetryMetricExportInterval: { default: 60000 as number | undefined },
	openTelemetryOtlpInsecure: { default: false as boolean | undefined },
	openTelemetryLogBatchSize: { default: 512 as number | undefined },
	openTelemetryLogBatchTimeout: { default: 5000 as number | undefined },
	openTelemetryLogMaxQueueSize: { default: 2048 as number | undefined },
	// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C1):
	// the DURABLE job lifecycle dispositions of background jobs.
	//
	// The job's terminal fact must survive the command registry's bounded
	// FIFO reclamation of the heavy backing, so the host-owned lifecycle
	// disposition (execution outcome, containment verdict, durable receipt
	// settlement, model-facing delivery) is persisted here through the
	// incumbent file-backed global state.
	//
	// This is the PERSISTENCE BOUNDARY of the durable job observation
	// capability: recovery is supported exactly as far as this key
	// carries, and no further.
} satisfies FieldDefinitions

const SETTINGS_FIELDS = { ...API_HANDLER_SETTINGS_FIELDS, ...USER_SETTINGS_FIELDS }
const GLOBAL_STATE_AND_SETTINGS_FIELDS = { ...GLOBAL_STATE_FIELDS, ...SETTINGS_FIELDS }

// ============================================================================
// SECRET KEYS AND LOCAL STATE - Static definitions
// ============================================================================

// Secret keys used in Api Configuration
const SECRETS_KEYS = [
	"apiKey",
	"clineApiKey",
	"clineAccountId", // Cline Account ID for Firebase
	"cline:clineAccountId",
	"openRouterApiKey",
	"awsAccessKey",
	"awsSecretKey",
	"awsSessionToken",
	"awsBedrockApiKey",
	"openAiApiKey",
	"geminiApiKey",
	"openAiNativeApiKey",
	"ollamaApiKey",
	"deepSeekApiKey",
	"requestyApiKey",
	"togetherApiKey",
	"fireworksApiKey",
	"qwenApiKey",
	"doubaoApiKey",
	"mistralApiKey",
	"liteLlmApiKey",
	"authNonce",
	"asksageApiKey",
	"xaiApiKey",
	"moonshotApiKey",
	"zaiApiKey",
	"huggingFaceApiKey",
	"nebiusApiKey",
	"sambanovaApiKey",
	"cerebrasApiKey",
	"sapAiCoreClientId",
	"sapAiCoreClientSecret",
	"groqApiKey",
	"huaweiCloudMaasApiKey",
	"basetenApiKey",
	"vercelAiGatewayApiKey",
	"difyApiKey",
	"minimaxApiKey",
	"hicapApiKey",
	"aihubmixApiKey",
	"nousResearchApiKey",
	"remoteLiteLlmApiKey",
	"ocaApiKey",
	"ocaRefreshToken",
	"mcpOAuthSecrets",
	"openai-codex-oauth-credentials", // JSON blob containing OAuth tokens for OpenAI Codex (ChatGPT subscription)
	"wandbApiKey",
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the per-session
	// evidence-handle secret for the adjudication continuity contract.
	//
	// The opaque evidence handle is MODEL-VISIBLE; this secret is NOT. It
	// is stored in the file-backed secrets store (mode 0o600), never in
	// workspace settings, never in a repository file, never in a prompt and
	// never in a provider request.
	//
	// It is stored as a JSON blob keyed by session id so a restored session
	// re-derives the SAME secret and therefore the SAME evidence handles.
	"adjudicationSessionSecrets",
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION01: the
	// per-session AUTHORIZED adjudication vocabulary.
	//
	// The armed intent is deliberately NOT persisted (it must never survive
	// a restart into a task the user did not authorize). The BOUND
	// contract, however, is a fact about a SPECIFIC session: once it has
	// been consumed at the authoritative session-id allocation point it
	// must survive an extension-host restart, or the restored host would
	// silently disable the continuity feature for the very session the
	// user authorized.
	//
	// It is stored as a JSON blob keyed by session id, in the same trusted
	// file-backed secret store (mode 0o600) as the evidence secret — never
	// in workspace settings, never in a repository file, never in a prompt
	// and never in a provider request.
	"adjudicationSessionVocabularies",
] as const

// WARNING, these are not ALL of the local state keys in practice. For example, FileContextTracker
// uses dynamic keys like pendingFileContextWarning_${taskId}.
export const LocalStateKeys = [
	"localClineRulesToggles",
	"localCursorRulesToggles",
	"localWindsurfRulesToggles",
	"localAgentsRulesToggles",
	"localSkillsToggles",
	"workflowToggles",
] as const

// ============================================================================
// HOST-PRIVATE SECRET KEYS - excluded from the webview-facing projection
// ============================================================================

/**
 * ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION02
 * (`HALT_ADJUDICATION_SECRET_WEBVIEW_EXPOSURE`).
 *
 * The secret keys in this set are HOST-PRIVATE. They are readable and
 * writable ONLY by trusted extension-host code, and they must NEVER appear
 * in any projection that leaves the host — in particular not in the
 * `apiConfiguration` object that `getStateToPostToWebview()` publishes and
 * that `getLatestState()` serializes to the webview.
 *
 * WHY A SEPARATE SET
 * ------------------
 *
 * `SECRETS_KEYS` answers "which keys live in the trusted secret store".
 * It is ALSO the enumeration used to build the webview-facing API
 * configuration:
 *
 *   const secrets = Object.fromEntries(SecretKeys.map((key) => [key, this.getSecret(key)]))
 *
 * so a key added to `SECRETS_KEYS` for a host-private purpose silently
 * becomes webview-visible. That is how `adjudicationSessionSecrets` and
 * `adjudicationSessionVocabularies` reached the webview: they are the
 * per-session evidence-handle secret and the per-session authorized
 * vocabulary, and both are host authority that must not cross the boundary.
 *
 * The webview is a SEPARATE EXECUTION CONTEXT from the extension host. A
 * value that crosses into it is no longer host-private, regardless of what
 * the UI happens to render.
 *
 * THE RULE
 * --------
 *
 * A secret belongs in THIS set when it is:
 *
 *   - a host-authority record (a per-session secret, an authorization, a
 *     capability grant), and
 *   - not a provider credential the UI legitimately needs.
 *
 * Provider API keys deliberately stay OUT of this set: they are part of the
 * `apiConfiguration` the settings UI and provider surfaces operate on, and
 * removing them would break normal provider credential behavior.
 *
 * A key listed here is EXCLUDED from the exported API configuration only.
 * It remains a fully functional member of the trusted store: it is read by
 * `StateManager.getSecretKey()`, written by `StateManager.setSecret()`,
 * persisted to `secrets.json` (mode 0o600), migrated by the VS Code
 * migration, and reset by `resetGlobalState()`.
 */
const HOST_PRIVATE_SECRET_KEYS = [
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the per-session
	// evidence-handle secret. The opaque evidence handle is MODEL-VISIBLE;
	// this secret is NOT. It must never leave the host.
	"adjudicationSessionSecrets",
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION01: the
	// per-session authorized adjudication vocabulary — a host-authority
	// authorization record, never a webview-visible value.
	"adjudicationSessionVocabularies",
] as const satisfies readonly (typeof SECRETS_KEYS)[number][]

export type HostPrivateSecretKey = (typeof HOST_PRIVATE_SECRET_KEYS)[number]

const HostPrivateSecretKeySet = new Set<string>(HOST_PRIVATE_SECRET_KEYS)

/**
 * Whether a secret key is HOST-PRIVATE and therefore excluded from the
 * webview-facing API configuration.
 */
export const isHostPrivateSecretKey = (key: string): key is HostPrivateSecretKey => HostPrivateSecretKeySet.has(key)

// ============================================================================
// GENERATED TYPES - Auto-generated from property definitions
// ============================================================================

type ExtractDefault<T> = T extends { default: infer U } ? U : never
type BuildInterface<T extends Record<string, { default: any }>> = { [K in keyof T]: ExtractDefault<T[K]> }

export type GlobalState = BuildInterface<typeof GLOBAL_STATE_FIELDS>
export type Settings = BuildInterface<typeof SETTINGS_FIELDS>
type RemoteConfigExtra = BuildInterface<typeof REMOTE_CONFIG_EXTRA_FIELDS>
export type ApiHandlerOptionSettings = BuildInterface<typeof API_HANDLER_SETTINGS_FIELDS>
export type ApiHandlerSettings = ApiHandlerOptionSettings & Secrets
export type GlobalStateAndSettings = GlobalState & Settings
export type RemoteConfigFields = GlobalStateAndSettings & RemoteConfigExtra

// ============================================================================
// TYPE ALIASES
// ============================================================================

export type Secrets = { [K in (typeof SecretKeys)[number]]: string | undefined }
export type LocalState = { [K in (typeof LocalStateKeys)[number]]: ClineRulesToggles }
export type SecretKey = (typeof SecretKeys)[number]
export type GlobalStateKey = keyof GlobalState
export type LocalStateKey = keyof LocalState
export type SettingsKey = keyof Settings
export type GlobalStateAndSettingsKey = keyof GlobalStateAndSettings

// ============================================================================
// GENERATED KEYS AND LOOKUP SETS - Auto-generated from property definitions
// ============================================================================

const GlobalStateKeys = new Set(Object.keys(GLOBAL_STATE_FIELDS))
const SettingsKeysSet = new Set(Object.keys(SETTINGS_FIELDS))
const GlobalStateAndSettingsKeySet = new Set(Object.keys(GLOBAL_STATE_AND_SETTINGS_FIELDS))
const ApiHandlerSettingsKeysSet = new Set(Object.keys(API_HANDLER_SETTINGS_FIELDS))

export const SecretKeys = Array.from(SECRETS_KEYS)

/**
 * The secret keys that ARE exported in the webview-facing API
 * configuration.
 *
 * This is the CLOSED export list: `SecretKeys` minus the host-private
 * keys. Export boundaries enumerate THIS list rather than `SecretKeys`, so
 * a new host-private key cannot leak by being added to `SECRETS_KEYS`.
 */
export const ExportedSecretKeys = SecretKeys.filter((key) => !HostPrivateSecretKeySet.has(key))

export const SettingsKeys = Array.from(SettingsKeysSet) as (keyof Settings)[]
export const ApiHandlerSettingsKeys = Array.from(ApiHandlerSettingsKeysSet) as (keyof ApiHandlerOptionSettings)[]
export const GlobalStateAndSettingKeys = Array.from(GlobalStateAndSettingsKeySet) as GlobalStateAndSettingsKey[]

// GENERATED DEFAULTS - Auto-generated from property definitions
// ============================================================================

export const GLOBAL_STATE_DEFAULTS = extractDefaults(GLOBAL_STATE_FIELDS)
export const SETTINGS_DEFAULTS = extractDefaults(SETTINGS_FIELDS)
export const SETTINGS_TRANSFORMS = extractTransforms(SETTINGS_FIELDS)
const ASYNC_PROPERTIES = extractMetadata({ ...GLOBAL_STATE_FIELDS, ...SETTINGS_FIELDS }, "isAsync")
const COMPUTED_PROPERTIES = extractMetadata({ ...GLOBAL_STATE_FIELDS, ...SETTINGS_FIELDS }, "isComputed")

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

export const isGlobalStateKey = (key: string): key is GlobalStateKey => GlobalStateKeys.has(key)
export const isSettingsKey = (key: string): key is SettingsKey => SettingsKeysSet.has(key)
export const isSecretKey = (key: string): key is SecretKey => new Set(SECRETS_KEYS).has(key as SecretKey)
export const isLocalStateKey = (key: string): key is LocalStateKey => new Set(LocalStateKeys).has(key as LocalStateKey)

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

export const isAsyncProperty = (key: string): boolean => ASYNC_PROPERTIES.has(key)
export const isComputedProperty = (key: string): boolean => COMPUTED_PROPERTIES.has(key)

export const getDefaultValue = <K extends GlobalStateAndSettingsKey>(key: K): GlobalStateAndSettings[K] | undefined => {
	return ((GLOBAL_STATE_DEFAULTS as any)[key] ?? (SETTINGS_DEFAULTS as any)[key]) as GlobalStateAndSettings[K] | undefined
}

export const hasTransform = (key: string): boolean => key in SETTINGS_TRANSFORMS
export const applyTransform = <T>(key: string, value: T): T => {
	const transform = SETTINGS_TRANSFORMS[key]
	return transform ? transform(value) : value
}

function extractDefaults<T extends Record<string, any>>(props: T): Partial<BuildInterface<T>> {
	return Object.fromEntries(
		Object.entries(props)
			.map(([key, prop]) => [key, prop.default])
			.filter(([_, value]) => value !== undefined),
	) as Partial<BuildInterface<T>>
}

function extractTransforms<T extends Record<string, any>>(props: T): Record<string, (value: any) => any> {
	return Object.fromEntries(
		Object.entries(props)
			.filter(([_, prop]) => "transform" in prop && prop.transform !== undefined)
			.map(([key, prop]) => [key, prop.transform]),
	)
}

function extractMetadata<T extends Record<string, any>>(props: T, field: string): Set<string> {
	return new Set(
		Object.entries(props)
			.filter(([_, prop]) => field in prop && prop[field] === true)
			.map(([key]) => key),
	)
}
