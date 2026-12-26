// Replaces classic task creation from src/core/task/index.ts (see origin/main)
//
// Creates and manages SDK sessions using ClineCore. This factory handles:
// - Creating ClineCore instances with proper configuration
// - Building session config from legacy state (provider, model, API key)
// - Custom session persistence adapter reading ~/.cline/data/tasks/
// - Mapping HistoryItem ↔ SDK session fields
//
// The factory does NOT handle UI concerns — that's the SdkController's job.

import { BlockList, isIP } from "node:net"
import {
	buildWorkspaceMetadata,
	type ClineCoreStartInput,
	type CoreSessionConfig,
	createHostExecutionProgressClassifier,
	getProviderAuthHandler,
	getSandboxBackend,
	normalizeUserContextCeiling,
	type ProviderSettings,
	readCompactionStrategyGlobally,
	resolveModelBehaviorTraceBudget,
	resolveProviderApiKeyFromSettings,
	type StartSessionResult,
} from "@cline/core"
import type { ProviderApiLine, ModelInfo as SdkModelInfo } from "@cline/llms"
import {
	getGeneratedModelsForProvider,
	getModelsForProvider,
	isProviderApiLine,
	MODEL_COLLECTIONS_BY_PROVIDER_ID,
	OLLAMA_DEFAULT_CONTEXT_WINDOW,
} from "@cline/llms"
// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
// (TCL-PC-01, W1): the SHARED PURE TERMINAL DECISION installed as the
// production terminal authority.
import { buildClineSystemPrompt, decideExecutionStagnationTermination, isClineProvider } from "@cline/shared"
import { resolveSessionDataDir } from "@cline/shared/storage"
import type { ApiConfiguration } from "@shared/api"
import { ClineClient } from "@shared/cline"
import type { HistoryItem } from "@shared/HistoryItem"
import { DEFAULT_LANGUAGE_SETTINGS, getLanguageKey, type LanguageDisplay } from "@shared/Languages"
import { toLegacyApiProvider } from "@shared/model-catalog/provider-helpers"
import { Logger } from "@shared/services/Logger"
import type { Settings } from "@shared/storage/state-keys"
import type { Mode } from "@shared/storage/types"
import { reasoningEffortFromThinkingBudget } from "@shared/utils/reasoning-support"
import { stringifyVsCodeLmModelSelector } from "@shared/vsCodeSelectorUtils"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { ExtensionRegistryInfo } from "@/registry"
import { getDistinctId } from "@/services/logging/distinctId"
import { fetch, fetchWithoutIdleTimeouts } from "@/shared/net"
// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the host-owned adapters
// that turn a USER-AUTHORIZED, TASK-SCOPED contract into the SDK's
// `CoreAdjudicationConfig`. The contract itself comes from the
// `AdjudicationTaskContractStore` (armed by an explicit user act, consumed
// exactly once at session-id allocation); the resolver and the secret
// provider are HOST-SUPPLIED instruments that no user input can forge.
import { createSessionSecretProviderForRestore, createSessionSecretProviderForStart } from "./adjudication-session-secret"
import { createVscodeSourceRevisionResolver } from "./adjudication-source-revision-resolver"
import { getAdjudicationTaskContractStore } from "./adjudication-task-contract"
import { type BedrockProviderConfig, buildBedrockProviderConfig } from "./bedrock-config"
// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R2): the
// canonical installed-bundle identity resolver. Reused as-is so the trace
// records the SAME artifact identity the allocation profiler records.
// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARATOR-CORRECTION01 (C4): the CACHED
// variant resolves it at most once per process, so the synchronous git
// discovery and bundle hashing are not repeated for every session.
import { resolveInstalledBundleIdentityCached } from "./extension-host-allocation-profiler-runtime"
import { buildAgentHooks } from "./hooks-adapter"
import { readTaskHistory, resolveDataDir } from "./legacy-state-reader"
import {
	isModelBehaviorTraceEnabled,
	type ModelBehaviorTraceConfigSnapshot,
	recordModelBehaviorTraceConfig,
} from "./model-behavior-trace-runtime"
import type { ResolvedModelSelection } from "./model-catalog/contracts"
import { nonNegativeFiniteNumber, positiveFiniteNumber, toSdkApiFormat } from "./model-catalog/model-values"
import { parseProviderId } from "./model-catalog/provider-id"
import { toSdkProviderId } from "./model-catalog/sdk-provider-id"
import { createProviderConfigStore, resolveRuntimeModelSelection } from "./model-catalog/store"
import { getProviderSettingsManager } from "./provider-migration"
import { resolveExperimentalSandboxMode } from "./sandbox-policy"
import { buildSapProviderConfig, type SapProviderConfig } from "./sap-config"
import { deriveExplicitCompletionAuthority, type SessionAutoApprovalOverride } from "./session-auto-approval"
import type { SdkSessionHost } from "./session-host"
import {
	bindSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
	isQualificationAdmissionIncompatible,
	resolveEffectiveExecutionPolicy,
	resolveQualificationAuthority,
} from "./task-work-ledger/activation-policy"
import { composeTaskWorkLedgerBeforeModel } from "./task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "./task-work-ledger/before-tool-admission"
import { TWL_POLICY_HOST_VERIFICATION_ONLY, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "./task-work-ledger/contracts"
import {
	observeExecutionStagnationSettlement,
	recordExecutionStagnationSettlement,
} from "./task-work-ledger/execution-stagnation-settlement"
import { allowsBoundedObjectiveRecovery, type TWLRecoveryAttachment } from "./task-work-ledger/session-binding"
import { openTaskWorkLedgerBinding, taskWorkLedgerCompletionGate } from "./task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "./task-work-ledger/snapshot-store"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Configuration for creating a new session */
export interface SessionConfigInput {
	/** The user's prompt */
	prompt?: string
	/** Images attached to the message */
	images?: string[]
	/** Files attached to the message */
	files?: string[]
	/** History item to resume (for task resumption) */
	historyItem?: HistoryItem
	/** Task-specific settings overrides */
	taskSettings?: Partial<Settings>
	/** Working directory */
	cwd: string
	/** Workspace root */
	workspaceRoot?: string
	/**
	 * ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the session id this
	 * config is being built FOR, when it is already known.
	 *
	 * It is `undefined` for a NEW task (the id is allocated after the
	 * config is built) and set for a RESUME or a REBUILD. The producer seam
	 * uses it to look up the BOUND adjudication contract for this session,
	 * so a model change or a provider change does not silently drop an
	 * in-flight adjudication contract.
	 */
	sessionId?: string
	/** Current mode (act/plan) */
	mode?: Mode
	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Per-session autonomy override that the COMPLETION AUTHORITY
	 * derivation consumes. Callers must resolve this from the
	 * canonical SessionAutoApprovalStore:
	 *
	 *   - For NEW sessions (no sessionId yet): peek the armed intent
	 *     via `store.peekArmed()`. The intent will be consumed by
	 *     `consumePendingOverride(sessionId)` at session-id allocation.
	 *
	 *   - For RESUMING an existing session: read `store.getOverride(sessionId)`.
	 *
	 *   - When undefined / omitted: defaults to "none". The capability
	 *     derivation still uses persisted × override semantics — without
	 *     an override, only the persisted-5-gate-AND path applies.
	 *
	 * This is dependency injection (not a global read): the caller
	 * owns the snapshot decision so the buildSessionConfig seam stays
	 * pure and testable.
	 */
	sessionAutoApprovalOverride?: SessionAutoApprovalOverride
	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-FOUNDATION01 (R2
	 * GREEN contract, ninth reviewer reopen):
	 *
	 * Optional explicit provider-configuration-instance override
	 * used by the explicit instance-apply seam
	 * (`SdkProviderChangeCoordinator.applyProviderConfigurationInstance`).
	 *
	 * When present, the SdkSessionConfigBuilder projects this onto
	 * the resolved CoreSessionConfig, overriding the provider/model
	 * identity fields (providerId, modelId, apiKey, baseUrl,
	 * headers) so that the reconstructed session reflects the
	 * requested instance rather than whatever is currently in the
	 * StateManager.
	 *
	 * When undefined (the default for ALL existing callers — task
	 * start, followup, resume, compaction, mode-coordinator, etc.),
	 * the resolved config is identical to today's behavior.
	 */
	providerConfigurationInstance?: ApiConfiguration
	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R5
	 *
	 * Typed provider-instance override. Mutually exclusive with
	 * `providerConfigurationInstance` (the legacy OPENAI_ONLY_PROBE
	 * carrier). When present, the SdkSessionConfigBuilder routes
	 * through `applyTypedProviderInstanceToConfig`, which:
	 *
	 *   - honors explicit null clearing semantics (R5 RED witness)
	 *   - covers non-OpenAI-compatible provider shapes (anthropic,
	 *     claudecode, aws, gcp, oca, sap, ollama, ...)
	 *   - replaces the OPENAI_ONLY_PROBE limitation entirely
	 *
	 * When `providerConfigurationInstanceTyped` is present, the
	 * legacy `providerConfigurationInstance` field is IGNORED (the
	 * typed path is authoritative). This keeps the recon R2/R2p
	 * tests (which exercise the legacy OPENAI_ONLY_PROBE) intact.
	 */
	providerConfigurationInstanceTyped?: import("@/sdk/instance-store/contracts").ProviderConfigurationInstance
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4).
	 *
	 * An OUT-PARAMETER that receives the model-behavior configuration
	 * snapshot that was computed for this session.
	 *
	 * The snapshot is computed at BUILD time, but the session id is allocated
	 * LATER (by the task-start coordinator). The caller therefore receives the
	 * snapshot and binds it to the allocated session id — an identity
	 * assertion made by the authority that allocated the id, never a
	 * timestamp-proximity guess.
	 */
	onModelBehaviorConfigSnapshot?: (snapshot: ModelBehaviorTraceConfigSnapshot) => void
	/** Runtime identity when execution happens outside the extension host. */
	runtime?: {
		modelSelection: { providerId: string; modelId: string }
		platform: string
	}
}

/** Active session state tracked by the factory */
export interface ActiveSession {
	/** The session ID */
	sessionId: string
	/** The config used to start the active session. */
	startConfig?: Pick<CoreSessionConfig, "providerId" | "modelId">
	/**
	 * The mode the session's tools were built for. It can differ from the
	 * persisted mode setting while a start or rebuild is in flight, so mode
	 * switches compare against this rather than the setting.
	 */
	mode?: Mode
	/** The runtime host instance managing this session (VscodeSessionHost) */
	sdkHost: SdkSessionHost
	/** Unsubscribe function for session events */
	unsubscribe: () => void
	/** The start result from the session */
	startResult?: StartSessionResult
	/** Whether the session is currently running */
	isRunning: boolean
	/**
	 * Prompts Core holds in this session's queue. Core drains the queue itself
	 * as soon as a turn ends, so a session with queued prompts is about to run
	 * again and is not idle for passive rebuilds.
	 */
	queuedPromptCount: number
}

function createSdkLogger() {
	return {
		debug: (message: string, metadata?: Record<string, unknown>) => {
			Logger.debug(message, metadata)
		},
		log: (message: string, metadata?: Record<string, unknown>) => {
			Logger.log(message, metadata)
		},
		error: (message: string, metadata?: Record<string, unknown>) => {
			Logger.error(message, metadata)
		},
	}
}

/**
 * Host identity for the session's client context, resolved through HostProvider
 * rather than the `vscode` module directly: this file is also bundled into the
 * standalone cline-core (JetBrains), where `vscode` is a Proxy-stub module and
 * direct API reads would yield non-string values. The hostbridge returns the
 * per-host values (e.g. "Cline for JetBrains" + IDE version on JetBrains).
 */
async function resolveHostIdentity() {
	try {
		return await HostProvider.env.getHostVersion({})
	} catch (error) {
		Logger.debug("Failed to resolve host version for client identity", error)
		return undefined
	}
}

async function resolveIsMultiRootWorkspace(): Promise<boolean> {
	try {
		const { paths } = await HostProvider.workspace.getWorkspacePaths({})
		return paths.length > 1
	} catch {
		return false
	}
}

/**
 * Client identity the SDK reports for this host: the session's
 * `extensionContext.client`, and the source of the Cline surface headers
 * (`X-CLIENT-TYPE`, `X-PLATFORM`, …). Standalone requests (commit message
 * generation) call this too, so a one-shot request and a task from the same
 * host report the same client by construction — there is no second mapping
 * to keep in step. Falls back to the extension's own identity when the host
 * bridge can't answer.
 */
export interface HostClientContext {
	name: string
	version: string
	platform?: string
	platformVersion?: string
	isMultiRoot: boolean
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 — AMENDMENT-01.
 *
 * The EXPLICIT DOGFOOD OPT-IN for the R2 bounded-objective recovery.
 *
 * R2 is EXPERIMENTAL. It is NOT enabled for ordinary production sessions.
 * This predicate is the ONLY thing that can enable it, and it is an
 * environment opt-in rather than a persisted setting:
 *
 *   - it is a per-invocation deliberate choice,
 *   - it cannot be enabled by accident by a workspace file, a project file
 *     or a task payload,
 *   - it is ABSENT from every ordinary session, and with the policy key
 *     absent the runtime behaves EXACTLY as it did before R2 existed:
 *     no selection inference, no dispatch, no recovery, no accounting.
 *
 * The value must be exactly "1" or "true" (case-insensitive). Any other
 * value — including an empty string — leaves R2 disabled.
 */
export function isBoundedObjectiveDogfoodEnabled(): boolean {
	const raw = process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD
	return typeof raw === "string" && (raw.trim() === "1" || raw.trim().toLowerCase() === "true")
}

/**
 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01 (AMENDMENT-01).
 *
 * The EXPLICIT OPERATOR OPT-IN for the RECOVERY-ONLY GENERATION OVERRIDE
 * (D4).
 *
 * THE EXPERIMENT
 * --------------
 * The recovery-only generation override attaches ONE request-local
 * output-budget increase (16384 tokens) to the next AUTHORIZED recovery
 * request, so that a model which repeatedly exhausts its output allowance
 * gets exactly ONE attempt with a larger allowance. The NORMAL generation
 * limit (8192 for MiniMax-M3.1-Flash at LOW reasoning effort) is untouched,
 * and no other model, provider or reasoning effort is affected.
 *
 * WHY AN ENVIRONMENT OPT-IN
 * -------------------------
 * This is a BOUNDED BEHAVIORAL EXPERIMENT, not an established remedy. It is
 * deliberately an ENVIRONMENT opt-in rather than a persisted setting:
 *
 *   - it is a per-invocation deliberate choice,
 *   - it cannot be enabled by accident by a workspace file, a project file
 *     or a task payload,
 *   - there is NO persisted setting and NO models.json modification, and
 *   - it is ABSENT from every ordinary session: with the opt-in absent, the
 *     `recoveryOutputOverridePolicy` key is not installed at all and the
 *     runtime behaves EXACTLY as it did before D4 existed.
 *
 * The value must be exactly "1" or "true" (case-insensitive). Any other
 * value — including an empty string — leaves the experiment disabled.
 *
 * This mirrors the established R2 experimental-policy opt-in
 * (`isBoundedObjectiveDogfoodEnabled`) exactly: it is the SAME composition
 * pattern, not a new mechanism.
 */
export function isRecoveryOutputOverrideEnabled(): boolean {
	const raw = process.env.CLINEMM_RECOVERY_OUTPUT_OVERRIDE
	return typeof raw === "string" && (raw.trim() === "1" || raw.trim().toLowerCase() === "true")
}

/**
 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01 (AMENDMENT-01).
 *
 * The EXACT AUTHORIZED TARGET of the recovery-only generation override.
 *
 * The override is applied ONLY to this exact provider, model and effective
 * reasoning effort. Anything else — another provider, another model, another
 * effort, or an UNKNOWN target — means NO override.
 */
export const RECOVERY_OUTPUT_OVERRIDE_PROVIDER_ID = "minimax"
export const RECOVERY_OUTPUT_OVERRIDE_MODEL_ID = "MiniMax-M3.1-Flash"
export const RECOVERY_OUTPUT_OVERRIDE_REASONING_EFFORT = "low"
/** The request-local output allowance the authorized recovery request receives. */
export const RECOVERY_OUTPUT_OVERRIDE_MAX_OUTPUT_TOKENS = 16_384

export async function resolveClineRequestClientContext(): Promise<HostClientContext> {
	const [hostIdentity, isMultiRoot] = await Promise.all([resolveHostIdentity(), resolveIsMultiRootWorkspace()])
	return {
		name: hostIdentity?.clineType || ClineClient.VSCode,
		version: hostIdentity?.clineVersion || ExtensionRegistryInfo.version,
		platform: hostIdentity?.platform || undefined,
		platformVersion: hostIdentity?.version || undefined,
		isMultiRoot,
	}
}

function resolveWorkspaceName(workspacePath: string): string {
	const trimmed = workspacePath.trim()
	const withoutTrailingSeparators = trimmed.replace(/[\\/]+$/, "")
	const name = withoutTrailingSeparators.split(/[\\/]/).filter(Boolean).pop()?.trim()
	return name || "workspace"
}

type ReasoningEffort = NonNullable<CoreSessionConfig["reasoningEffort"]>
type ProviderReasoningSettings = NonNullable<ProviderSettings["reasoning"]>
type SessionReasoningConfig = Pick<CoreSessionConfig, "thinking" | "reasoningEffort">

function isReasoningEffort(value: unknown): value is ReasoningEffort {
	return value === "low" || value === "medium" || value === "high" || value === "xhigh"
}

function hasStaleDisabledReasoningFields(reasoning: ProviderReasoningSettings | undefined): boolean {
	return reasoning?.enabled === false && (reasoning.effort !== undefined || reasoning.budgetTokens !== undefined)
}

/**
 * ACT-CLINEMM-MINIMAX-REASONING-HARNESS-DISCRIMINATOR01 (D2 correction).
 *
 * The persisted reasoning settings after the stale-field cleanup.
 *
 * A disabled state must never carry an ACTIVE effort — an effort alongside
 * `enabled: false` is incoherent, and the cleanup drops it. The `none`
 * effort is different: it is not an active effort but the RECORD of an
 * explicit user selection, and it is the only thing that distinguishes "the
 * user chose None" from "reasoning was disabled for some other reason".
 * Dropping it would turn an explicit user selection into an anonymous
 * disable, which the production boundary can no longer reject on a model
 * that mandates reasoning — the user's `None` would be silently replaced by
 * the model's mandatory default.
 */
export function sanitizedDisabledReasoningSettings(reasoning: ProviderReasoningSettings): ProviderReasoningSettings {
	return reasoning.effort === "none" ? { enabled: false, effort: "none" } : { enabled: false }
}

function providerSettingsProviderId(providerId: string): string {
	return toSdkProviderId(providerId)
}

/**
 * Convert SDK provider-level reasoning settings into the SDK session fields that
 * are actually forwarded as model options. Keep `thinking` and
 * `reasoningEffort` coherent: a disabled/none state must never carry an effort.
 *
 * A persisted `budgetTokens` without an effort (written by older extension
 * versions or the legacy-state migration) is honored by mapping the budget
 * onto the effort scale, so users who had extended thinking enabled keep it
 * enabled after upgrading to the effort-based control.
 */
export function normalizeProviderReasoningSettings(reasoning: ProviderReasoningSettings | undefined): SessionReasoningConfig {
	if (!reasoning) {
		return {}
	}

	if (reasoning.enabled === false || reasoning.effort === "none") {
		return { thinking: false }
	}

	const effort = isReasoningEffort(reasoning.effort)
		? reasoning.effort
		: reasoningEffortFromThinkingBudget(reasoning.budgetTokens)

	if (reasoning.enabled === true) {
		return {
			thinking: true,
			...(effort ? { reasoningEffort: effort } : {}),
		}
	}

	if (isReasoningEffort(reasoning.effort)) {
		return { reasoningEffort: reasoning.effort }
	}

	// Legacy budget with no explicit enabled/effort: treat as thinking-on.
	return effort ? { thinking: true, reasoningEffort: effort } : {}
}

function resolveProviderReasoningConfig(providerId: string): SessionReasoningConfig {
	try {
		const manager = getProviderSettingsManager(resolveDataDir())
		const settings = manager.getProviderSettings(providerSettingsProviderId(providerId))
		if (!settings) {
			return {}
		}

		if (hasStaleDisabledReasoningFields(settings.reasoning)) {
			// ACT-CLINEMM-MINIMAX-REASONING-HARNESS-DISCRIMINATOR01 (D2
			// correction): the cleanup keeps an explicit `None` selection, so
			// a stale persisted `None` stays a USER-VISIBLE selection all the
			// way to the production boundary.
			const staleReasoning = settings.reasoning as ProviderReasoningSettings
			const sanitizedSettings: ProviderSettings = {
				...settings,
				reasoning: sanitizedDisabledReasoningSettings(staleReasoning),
			}
			manager.saveProviderSettings(sanitizedSettings, { setLastUsed: false })
			Logger.warn(`[SessionFactory] Cleared stale disabled reasoning fields for provider=${providerId}`)
			return normalizeProviderReasoningSettings(sanitizedSettings.reasoning)
		}

		return normalizeProviderReasoningSettings(settings.reasoning)
	} catch (error) {
		Logger.warn("[SessionFactory] Provider reasoning resolution failed:", error)
		return {}
	}
}

function resolveOcaReasoningConfig(mode: Mode, apiConfig: ApiConfiguration | undefined): SessionReasoningConfig | undefined {
	const rawEffort = mode === "plan" ? apiConfig?.planModeOcaReasoningEffort : apiConfig?.actModeOcaReasoningEffort
	const effort = rawEffort?.trim().toLowerCase()
	if (!effort) {
		return undefined
	}

	if (effort === "none") {
		return { thinking: false }
	}

	return isReasoningEffort(effort) ? { thinking: true, reasoningEffort: effort } : undefined
}

function resolveOpenAiCompatibleMaxTokens(config: ApiConfiguration | undefined, mode: Mode): number | undefined {
	const modelInfo = mode === "plan" ? config?.planModeOpenAiModelInfo : config?.actModeOpenAiModelInfo
	return positiveFiniteNumber(modelInfo?.maxTokens)
}

function toSdkModelInfo(selection: ResolvedModelSelection): SdkModelInfo {
	const modelInfo = selection.modelInfo
	// Seed from the SDK capability list preserved at the catalog boundary
	// (`adaptSdkModelInfo`), then layer user overrides and the legacy boolean
	// projections on top. The preserved list is the only source that carries
	// capabilities without a legacy boolean (e.g. `tools`), and the SDK treats
	// a populated capabilities array as authoritative — reconstructing one
	// purely from the booleans silently disables everything they don't cover.
	const preservedCapabilities = modelInfo.capabilities as NonNullable<SdkModelInfo["capabilities"]> | undefined
	const capabilities = new Set<NonNullable<SdkModelInfo["capabilities"]>[number]>([
		...(preservedCapabilities ?? []),
		...((selection.overrides?.capabilities ?? []) as NonNullable<SdkModelInfo["capabilities"]>),
	])
	const setCapability = (capability: NonNullable<SdkModelInfo["capabilities"]>[number], enabled: boolean): void => {
		if (enabled) capabilities.add(capability)
		else capabilities.delete(capability)
	}
	if (modelInfo.supportsImages !== undefined) setCapability("images", modelInfo.supportsImages)
	setCapability("prompt-cache", modelInfo.supportsPromptCache)
	if (modelInfo.supportsReasoning !== undefined) setCapability("reasoning", modelInfo.supportsReasoning)
	if (selection.overrides?.supportsAttachments !== undefined) setCapability("files", selection.overrides.supportsAttachments)
	if (preservedCapabilities === undefined || preservedCapabilities.length === 0) {
		// No authoritative SDK list survived to here (dynamic-list snapshot,
		// fallback metadata, or a custom model). The array we are rebuilding
		// from booleans must still carry a definitive tool-calling signal,
		// because a non-empty capabilities array without "tools" reads as
		// "cannot call tools" to the SDK runtime. Legacy metadata only models
		// tool support for OpenAI-compatible entries via `supportsTools`.
		//
		// An EMPTY array is the same "no signal" state as an absent one —
		// modelHasCapability treats both as unspecified — and configs carried
		// over from before the field existed (or round-tripped through a
		// boundary that defaults it to []) land exactly here. Guarding only
		// `undefined` let those custom models keep a non-empty, tool-less
		// array once any boolean projection (e.g. reasoning) populated it,
		// silently disabling tool calling at the runtime gate (#13463).
		const supportsTools = (modelInfo as { supportsTools?: boolean }).supportsTools
		setCapability("tools", supportsTools !== false)
	}

	const maxTokens = positiveFiniteNumber(modelInfo.maxTokens)
	const contextWindow = positiveFiniteNumber(modelInfo.contextWindow)
	const maxInputTokens =
		positiveFiniteNumber(selection.overrides?.maxInputTokens) ?? positiveFiniteNumber(modelInfo.maxInputTokens)
	const temperature = nonNegativeFiniteNumber(modelInfo.temperature)
	const inputPrice = nonNegativeFiniteNumber(modelInfo.inputPrice)
	const outputPrice = nonNegativeFiniteNumber(modelInfo.outputPrice)
	const cacheRead = nonNegativeFiniteNumber(modelInfo.cacheReadsPrice)
	const cacheWrite = nonNegativeFiniteNumber(modelInfo.cacheWritesPrice)
	const apiFormat = toSdkApiFormat(modelInfo.apiFormat)
	const hasPricing =
		inputPrice !== undefined || outputPrice !== undefined || cacheRead !== undefined || cacheWrite !== undefined

	return {
		id: selection.modelId,
		name: modelInfo.name ?? selection.modelId,
		...(maxTokens !== undefined ? { maxTokens } : {}),
		...(contextWindow !== undefined ? { contextWindow } : {}),
		...(maxInputTokens !== undefined ? { maxInputTokens } : {}),
		...(capabilities.size > 0 ? { capabilities: [...capabilities] } : {}),
		...(modelInfo.operation !== undefined ? { operation: modelInfo.operation } : {}),
		...(modelInfo.operationModes !== undefined ? { operationModes: [...modelInfo.operationModes] } : {}),
		...(modelInfo.modalities !== undefined ? { modalities: modelInfo.modalities } : {}),
		...(apiFormat !== undefined ? { apiFormat } : {}),
		...(temperature !== undefined ? { temperature } : {}),
		...(hasPricing
			? {
					pricing: {
						...(inputPrice !== undefined ? { input: inputPrice } : {}),
						...(outputPrice !== undefined ? { output: outputPrice } : {}),
						...(cacheRead !== undefined ? { cacheRead } : {}),
						...(cacheWrite !== undefined ? { cacheWrite } : {}),
					},
				}
			: {}),
	}
}

function resolveCommittedRuntimeModel(
	providerId: string,
	mode: Mode,
	modelId: string | undefined,
): ResolvedModelSelection | undefined {
	if (!modelId) {
		return undefined
	}
	try {
		const parsedProviderId = parseProviderId(providerId)
		const selection = createProviderConfigStore().readSelection(parsedProviderId, mode)
		return selection?.modelId === modelId ? selection : resolveRuntimeModelSelection(parsedProviderId, modelId)
	} catch (error) {
		Logger.warn(`[SessionFactory] Failed to resolve committed model settings for provider=${providerId}:`, error)
		return undefined
	}
}

// ---------------------------------------------------------------------------
// Provider → API key field mapping
// ---------------------------------------------------------------------------

/**
 * Maps a provider ID to the corresponding API key field name in ApiConfiguration.
 * This covers all 30+ providers supported by the classic extension.
 *
 * EXPORTED so external invariants (e.g.
 * `assertBootstrapCoverageIsWellFormed`) can probe per-provider
 * with the EXACT intended credential field — preventing a
 * generic fallback (e.g. always returning `apiKey`) from making
 * the coverage invariant GREEN for under-wired providers.
 * If you add a new provider here, you almost certainly also
 * need to add it to `PROVIDER_MODEL_ID_MAP` and `BOOTSTRAP_COVERAGE`.
 */
export const PROVIDER_API_KEY_MAP: Record<string, keyof ApiConfiguration> = {
	anthropic: "apiKey",
	openrouter: "openRouterApiKey",
	openai: "openAiApiKey",
	"openai-native": "openAiNativeApiKey",
	bedrock: "awsBedrockApiKey",
	vertex: "geminiApiKey",
	gemini: "geminiApiKey",
	deepseek: "deepSeekApiKey",
	cline: "clineApiKey",
	"cline-pass": "clineApiKey",
	ollama: "ollamaApiKey",
	// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: upstream's
	// `PROVIDER_API_KEY_MAP` does NOT list `lmstudio`, but the fork's does:
	// LM Studio runs locally and needs no dedicated key, so it borrows the
	// generic `apiKey` field. The merge took upstream's map wholesale and
	// DROPPED the fork's entry.
	//
	// That broke the fork's BOOTSTRAP_COVERAGE invariant
	// (`assertBootstrapCoverageIsWellFormed`): `lmstudio` is in
	// `BOOTSTRAP_COVERAGE` and in `PROVIDER_MODEL_ID_MAP`, but with no
	// credential field the invariant reported
	// `hasIntendedCredentialField: false` / `credentialResolved: false` for
	// it, so the whole coverage assertion failed closed.
	//
	// The fork's authority wins: restore the entry.
	lmstudio: "apiKey", // LM Studio doesn't need a key but uses the generic field
	requesty: "requestyApiKey",
	together: "togetherApiKey",
	fireworks: "fireworksApiKey",
	qwen: "qwenApiKey",
	doubao: "doubaoApiKey",
	mistral: "mistralApiKey",
	litellm: "liteLlmApiKey",
	asksage: "asksageApiKey",
	xai: "xaiApiKey",
	moonshot: "moonshotApiKey",
	zai: "zaiApiKey",
	huggingface: "huggingFaceApiKey",
	nebius: "nebiusApiKey",
	sambanova: "sambanovaApiKey",
	cerebras: "cerebrasApiKey",
	groq: "groqApiKey",
	baseten: "basetenApiKey",
	"huawei-cloud-maas": "huaweiCloudMaasApiKey",
	dify: "difyApiKey",
	minimax: "minimaxApiKey",
	hicap: "hicapApiKey",
	aihubmix: "aihubmixApiKey",
	nousResearch: "nousResearchApiKey",
	"vercel-ai-gateway": "vercelAiGatewayApiKey",
	claude_code: "apiKey", // Claude Code uses anthropic key
	wandb: "wandbApiKey",
	"qwen-code": "qwenApiKey",
	oca: "ocaApiKey",
}

/**
 * Maps a provider ID to the mode-specific model ID field name in ApiConfiguration.
 * For providers that have dedicated model ID fields per mode.
 *
 * EXPORTED so external invariants (e.g.
 * `assertBootstrapCoverageIsWellFormed`) can probe per-provider
 * with the EXACT intended model field — same rationale as
 * `PROVIDER_API_KEY_MAP`'s export.
 */
export const PROVIDER_MODEL_ID_MAP: Record<string, { plan: keyof ApiConfiguration; act: keyof ApiConfiguration }> = {
	anthropic: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	openrouter: { plan: "planModeOpenRouterModelId", act: "actModeOpenRouterModelId" },
	openai: { plan: "planModeOpenAiModelId", act: "actModeOpenAiModelId" },
	"openai-native": { plan: "planModeApiModelId", act: "actModeApiModelId" },
	"openai-codex": { plan: "planModeApiModelId", act: "actModeApiModelId" },
	ollama: { plan: "planModeOllamaModelId", act: "actModeOllamaModelId" },
	lmstudio: { plan: "planModeLmStudioModelId", act: "actModeLmStudioModelId" },
	gemini: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	bedrock: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	vertex: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	deepseek: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	cline: { plan: "planModeClineModelId", act: "actModeClineModelId" },
	"cline-pass": { plan: "planModeClinePassModelId", act: "actModeClinePassModelId" },
	litellm: { plan: "planModeLiteLlmModelId", act: "actModeLiteLlmModelId" },
	requesty: { plan: "planModeRequestyModelId", act: "actModeRequestyModelId" },
	together: { plan: "planModeTogetherModelId", act: "actModeTogetherModelId" },
	fireworks: { plan: "planModeFireworksModelId", act: "actModeFireworksModelId" },
	groq: { plan: "planModeGroqModelId", act: "actModeGroqModelId" },
	baseten: { plan: "planModeBasetenModelId", act: "actModeBasetenModelId" },
	huggingface: { plan: "planModeHuggingFaceModelId", act: "actModeHuggingFaceModelId" },
	"huawei-cloud-maas": { plan: "planModeHuaweiCloudMaasModelId", act: "actModeHuaweiCloudMaasModelId" },
	oca: { plan: "planModeOcaModelId", act: "actModeOcaModelId" },
	aihubmix: { plan: "planModeAihubmixModelId", act: "actModeAihubmixModelId" },
	hicap: { plan: "planModeHicapModelId", act: "actModeHicapModelId" },
	nousResearch: { plan: "planModeNousResearchModelId", act: "actModeNousResearchModelId" },
	"vercel-ai-gateway": { plan: "planModeVercelAiGatewayModelId", act: "actModeVercelAiGatewayModelId" },
	// ACT-CLINEMM-MODEL-PROFILES-FIRST-RUN-BOOTSTRAP01 / CORRECTION04:
	// `asksage` and `dify` are listed in BOOTSTRAP_COVERAGE but have no
	// dedicated plan/act model-id fields in ApiConfiguration (they share
	// the generic `planModeApiModelId` / `actModeApiModelId` with
	// anthropic / gemini / vertex / bedrock / deepseek / openai-native /
	// openai-codex). The isolated-probe coverage invariant caught this
	// pre-existing under-wiring; the fix is to register the entries here
	// so the resolvers can return a non-empty model id from the probe.
	asksage: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	dify: { plan: "planModeApiModelId", act: "actModeApiModelId" },
	// ACT-CLINEMM-MODEL-PROFILES-FIRST-RUN-BOOTSTRAP01 / CORRECTION08
	// (HALT_MODEL_PROFILE_BOOTSTRAP_MINIMAX_COVERAGE_ABSENT):
	// `minimax` shares the generic planModeApiModelId /
	// actModeApiModelId slot with asksage / dify (same
	// pattern as the CORRECTION04 fix). MiniMax has no
	// dedicated planModeMinimaxModelId / actModeMinimaxModelId
	// field in ApiConfiguration; the legacy settings UI stores
	// the user's selected MiniMax model (e.g. "MiniMax-M3",
	// "MiniMax-M2") in the generic slot, exactly as the user
	// observed in the live defect screenshot.
	minimax: { plan: "planModeApiModelId", act: "actModeApiModelId" },
}

// ---------------------------------------------------------------------------
// Provider/model defaults
// ---------------------------------------------------------------------------

const DEFAULT_PROVIDER_ID = "cline"

/**
 * Providers whose model list comes from a live local endpoint (Ollama's
 * `/api/tags`, LM Studio's `/v1/models`). Their installed models are the only
 * meaningful catalog; a bundled-catalog default would silently select a model
 * the user never installed (e.g. an Ollama Cloud nemotron model).
 */
function providerHasLocalModelSource(providerId: string): boolean {
	return Boolean(MODEL_COLLECTIONS_BY_PROVIDER_ID[toSdkProviderId(providerId)]?.provider.modelsSourceUrl)
}

export function getDefaultModelIdForProvider(providerId: string): string | undefined {
	const sdkProviderId = toSdkProviderId(providerId)
	if (providerHasLocalModelSource(providerId)) {
		return undefined
	}
	const collection = MODEL_COLLECTIONS_BY_PROVIDER_ID[sdkProviderId]
	if (!collection) {
		return undefined
	}

	const generatedModels = getGeneratedModelsForProvider(sdkProviderId)
	const defaultModelId = collection.provider.defaultModelId?.trim()
	if (defaultModelId && (generatedModels[defaultModelId] || collection.models?.[defaultModelId])) {
		return defaultModelId
	}

	return Object.keys(generatedModels)[0] || Object.keys(collection.models ?? {})[0] || undefined
}

// ---------------------------------------------------------------------------
// API key resolution
// ---------------------------------------------------------------------------

/**
 * Resolve the API key for a given provider from the ApiConfiguration.
 *
 * For SDK-managed OAuth providers, reads the OAuth token from providers.json
 * via ProviderSettingsManager (the single source of truth for credentials).
 */
export function resolveApiKey(providerId: string, config: ApiConfiguration): string | undefined {
	const authHandler = getProviderAuthHandler(providerId)
	if (authHandler) {
		const keyField = PROVIDER_API_KEY_MAP[providerId]
		const configuredApiKey = keyField ? (config[keyField] as string | undefined)?.trim() : undefined
		if (configuredApiKey) {
			return configuredApiKey
		}

		// Read from providers.json via the shared ProviderSettingsManager. This is
		// intentionally keyed by the requested provider so SDK auth metadata can
		// resolve shared storage (e.g. cline-pass -> cline) without VS Code
		// hardcoding provider exceptions.
		try {
			const manager = getProviderSettingsManager()
			const apiKey = resolveProviderApiKeyFromSettings(manager, providerSettingsProviderId(providerId))?.trim()
			if (apiKey) {
				return apiKey
			}
		} catch {
			Logger.warn(`[SessionFactory] Failed to read ${providerId} credentials from providers.json`)
		}

		return undefined
	}

	// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: upstream does NOT list
	// `lmstudio` in `PROVIDER_API_KEY_MAP`, so for LM Studio the lookup
	// fell through to providers.json and the provider's OWN stored key
	// won. The fork DOES list it (`lmstudio: "apiKey"` — LM Studio needs
	// no dedicated key, so it borrows the generic field), which is what
	// the fork's BOOTSTRAP_COVERAGE invariant requires
	// (`assertBootstrapCoverageIsWellFormed` demands an intended
	// credential field for every covered provider).
	//
	// Composing both: a provider that has its OWN entry in providers.json
	// must use THAT key — never another provider's generic field (e.g.
	// the Anthropic `apiKey`). The generic `ApiConfiguration` field is a
	// FALLBACK for providers that have no provider-settings entry (the
	// legacy single-config shape).
	//
	// Ordering:
	//   1. providers.json for THIS provider (authoritative when present)
	//   2. the mapped `ApiConfiguration` field (legacy fallback for
	//      providers with no provider-settings entry)
	try {
		const manager = getProviderSettingsManager()
		const settingsProviderId = providerSettingsProviderId(providerId)
		const storedApiKey = resolveProviderApiKeyFromSettings(manager, settingsProviderId)?.trim()
		if (storedApiKey) {
			return storedApiKey
		}
	} catch {
		Logger.warn(`[SessionFactory] Failed to read ${providerId} API key from providers.json`)
	}

	// For all other providers, look up the API key field name
	const keyField = PROVIDER_API_KEY_MAP[providerId]
	if (keyField) {
		const apiKey = config[keyField] as string | undefined
		if (apiKey) {
			return apiKey
		}
	}

	return undefined
}

/**
 * Resolve the model ID for a given provider and mode from the ApiConfiguration.
 * Uses mode-specific model ID fields when available, falls back to generic fields.
 */
export function resolveModelId(providerId: string, mode: Mode, config: ApiConfiguration): string | undefined {
	// VS Code LM has no plain model-id field: the selected model is stored as a
	// structured LanguageModelChatSelector ({vendor, family, ...}) in
	// plan/actModeVsCodeLmModelSelector. The SDK ProviderConfig only carries a
	// string modelId, so we stringify the selector to "vendor/family[/version/id]"
	// and the VS Code LM handler parses it back. See sdk/vscode-lm/vscode-lm-handler.ts.
	if (providerId === "vscode-lm") {
		const selector = mode === "plan" ? config.planModeVsCodeLmModelSelector : config.actModeVsCodeLmModelSelector
		return selector ? stringifyVsCodeLmModelSelector(selector) || undefined : undefined
	}

	if (providerId === "sapaicore") {
		const genericField = mode === "plan" ? "planModeApiModelId" : "actModeApiModelId"
		const legacyField = mode === "plan" ? "planModeSapAiCoreModelId" : "actModeSapAiCoreModelId"
		return (
			(config[genericField] as string | undefined)?.trim() ||
			(config[legacyField] as string | undefined)?.trim() ||
			undefined
		)
	}

	// Check provider-specific mode model ID fields.
	// If the provider has a dedicated field, do not fall back to generic
	// *ModeApiModelId. Those generic slots may contain a stale model from a
	// previous provider (for example openai/gpt-5.4), which would make the SDK
	// session use a different model than the Cline provider UI shows.
	const modelFields = PROVIDER_MODEL_ID_MAP[providerId]
	if (modelFields) {
		const field = mode === "plan" ? modelFields.plan : modelFields.act
		return (config[field] as string | undefined)?.trim() || undefined
	}

	// Fallback to generic mode model ID fields only for providers without a
	// dedicated model field.
	const genericField = mode === "plan" ? "planModeApiModelId" : "actModeApiModelId"
	return (config[genericField] as string | undefined)?.trim() || undefined
}

/**
 * Resolve the base URL for a given provider from the ApiConfiguration.
 */
export function normalizeSdkBaseUrl(providerId: string, baseUrl: unknown): string | undefined {
	if (typeof baseUrl !== "string") {
		return undefined
	}

	const trimmed = baseUrl.trim()
	if (!trimmed) {
		return undefined
	}

	const sdkProviderId = toSdkProviderId(providerId)
	// OpenAI Compatible endpoints are user-supplied, so use the URL as entered
	// rather than inheriting the OpenAI default `/v1` path.
	if (sdkProviderId === "openai-compatible") {
		return trimmed
	}

	const providerDefaultBaseUrl = MODEL_COLLECTIONS_BY_PROVIDER_ID[sdkProviderId]?.provider.baseUrl
	if (!providerDefaultBaseUrl) {
		return trimmed
	}

	try {
		const configuredUrl = new URL(trimmed)
		const defaultUrl = new URL(providerDefaultBaseUrl)
		const configuredHasPath = configuredUrl.pathname !== "/"
		const defaultHasPath = defaultUrl.pathname !== "/"

		if (!configuredHasPath && defaultHasPath) {
			configuredUrl.pathname = defaultUrl.pathname
			return configuredUrl.toString().replace(/\/$/, "")
		}
	} catch {
		return trimmed
	}

	return trimmed
}

export function resolveVertexProviderConfig(config: ApiConfiguration): Pick<ProviderSettings, "gcp" | "region"> {
	let providerSettingsProjectId: string | undefined
	let providerSettingsRegion: string | undefined
	try {
		const settings = getProviderSettingsManager().getProviderSettings("vertex")
		providerSettingsProjectId = settings?.gcp?.projectId?.trim() || undefined
		providerSettingsRegion = settings?.gcp?.region?.trim() || settings?.region?.trim() || undefined
	} catch {
		Logger.warn("[SessionFactory] Failed to read Vertex settings from providers.json")
	}

	const region = (providerSettingsRegion ?? config.vertexRegion?.trim()) || undefined
	return {
		region,
		gcp: {
			projectId: (providerSettingsProjectId ?? config.vertexProjectId?.trim()) || undefined,
			region,
		},
	}
}

/**
 * Resolve Azure OpenAI settings (API version / Entra ID auth) for the OpenAI
 * Compatible provider. The webview saves them only to legacy state
 * (`azureApiVersion` / `azureIdentity`); the providers.json `azure` block is
 * the fallback for entries written by the CLI onboarding or the one-shot
 * legacy migration. Without this mapping the SDK gateway never appends
 * `?api-version=` to Azure deployment URLs and Azure rejects every request
 * with "Resource not found" (#13655).
 *
 * Values resolved from legacy state are also mirrored into providers.json so
 * the CLI — which reads only providers.json — sees the same Azure
 * configuration the extension uses. The legacy migration never updates
 * existing entries, so this mirror is the only ongoing sync for these fields.
 */
export function resolveAzureProviderConfig(config: ApiConfiguration): Pick<ProviderSettings, "azure"> | undefined {
	const apiVersion = config.azureApiVersion?.trim() || undefined
	const useIdentity = typeof config.azureIdentity === "boolean" ? config.azureIdentity : undefined

	let stored: ProviderSettings | undefined
	try {
		stored = getProviderSettingsManager().getProviderSettings("openai-compatible")
	} catch {
		Logger.warn("[SessionFactory] Failed to read OpenAI Compatible Azure settings from providers.json")
	}

	if (apiVersion === undefined && useIdentity === undefined) {
		return stored?.azure ? { azure: stored.azure } : undefined
	}

	const azure: NonNullable<ProviderSettings["azure"]> = {
		...(stored?.azure ?? {}),
		...(apiVersion !== undefined ? { apiVersion } : {}),
		...(useIdentity !== undefined ? { useIdentity } : {}),
	}

	if (stored?.azure?.apiVersion !== azure.apiVersion || stored?.azure?.useIdentity !== azure.useIdentity) {
		try {
			getProviderSettingsManager().saveProviderSettings(
				{ ...(stored ?? {}), provider: "openai-compatible", azure },
				{ setLastUsed: false },
			)
		} catch {
			Logger.warn("[SessionFactory] Failed to mirror Azure settings into providers.json")
		}
	}

	return { azure }
}

type OllamaProviderConfig = {
	modelInfo?: { id: string; name: string; contextWindow: number }
	timeoutMs?: number
}

/**
 * Resolve the user's "Model Context Window" setting for Ollama and surface it
 * as the selected model's `contextWindow`. The gateway carries it on the
 * resolved model definition, and the Ollama vendor maps it onto the wire as
 * `options.num_ctx` — without it Ollama loads every model with its 4096-token
 * server default. Keeping it on the model also means context management
 * budgets against the window Ollama actually applies (Ollama truncates the
 * prompt to `num_ctx` server-side).
 */
export function resolveOllamaProviderConfig(config: ApiConfiguration, modelId: string | undefined): OllamaProviderConfig {
	// providers.json (`contextWindow`) is the source of truth; the legacy
	// StateManager string is a migration fallback (the config store mirrors
	// writes to both).
	let settingsContextWindow: number | undefined
	try {
		const value = getProviderSettingsManager().getProviderSettings("ollama")?.contextWindow
		settingsContextWindow = typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined
	} catch {
		Logger.warn("[SessionFactory] Failed to read Ollama settings from providers.json")
	}
	const raw = config.ollamaApiOptionsCtxNum?.trim()
	const parsed = raw ? Number(raw) : Number.NaN
	const legacyContextWindow = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined
	const contextWindow = settingsContextWindow ?? legacyContextWindow ?? OLLAMA_DEFAULT_CONTEXT_WINDOW
	const timeoutMs = config.requestTimeoutMs
	return {
		...(typeof timeoutMs === "number" && timeoutMs > 0 ? { timeoutMs } : {}),
		...(modelId ? { modelInfo: { id: modelId, name: modelId, contextWindow } } : {}),
	}
}

/**
 * Providers whose base URL commonly points at a local model server. Those
 * can spend longer than undici's 300s idle timeouts producing the first
 * token, so they get `fetchWithoutIdleTimeouts` when the base URL is on the
 * local network. Remote gateways (and every other provider) keep the
 * proxy-aware fetch: on VS Code it honours `http.proxy`, which
 * `fetchWithoutIdleTimeouts` cannot, and it keeps the dead-connection cap.
 */
const LOCAL_SERVER_PROVIDERS = new Set(["lmstudio", "ollama", "openai-compatible", "litellm"])

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01) — THE
 * PRODUCTION EXECUTION-STAGNATION POLICY.
 *
 * THIS IS THE SINGLE SOURCE OF THE PRODUCTION POLICY'S LIMITS.
 *
 * The runtime and the terminal authority MUST consume the SAME effective
 * policy, so the limits are declared ONCE here and the terminal authority
 * is handed this very object. Before this ACT the terminal authority
 * re-built its own literal policy inside the callback, which made it
 * structurally possible for the two authorities to disagree about the
 * effective recovery allowance.
 *
 * THE TWO LIMITS ARE DISTINCT
 * ---------------------------
 *   - `maxRecoveryInstructions` is the REPLENISHABLE per-episode
 *     allowance. Qualified progress RESOLVES a recovery episode, so a
 *     later episode starts from a fresh allowance.
 *   - `maxTotalRecoveryInstructions` is the SEPARATE, FINITE absolute
 *     recovery-consumption ceiling for the WHOLE run. Nothing replenishes
 *     it, so a trajectory that oscillates between progress and stagnation
 *     can never obtain unbounded corrective guidance.
 *
 * The absolute ceiling of FOUR is deliberately LARGER than the per-episode
 * allowance of TWO: that is what makes the replenishment observable while
 * the absolute envelope independently bounds the whole run.
 *
 * When `maxTotalRecoveryInstructions` is ABSENT, the shared resolver
 * (`resolveAbsoluteRecoveryCeiling`) falls back to
 * `maxRecoveryInstructions`, so the two limits coincide and the incumbent
 * behaviour is preserved exactly. This ACT deliberately separates them.
 *
 * There is NO environment variable, settings toggle, provider-specific
 * workaround or additional configuration subsystem: the production policy
 * is this constant.
 */
export const PRODUCTION_EXECUTION_STAGNATION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

const LOCAL_NETWORK_ADDRESSES = new BlockList()
for (const [address, prefix] of [
	["127.0.0.0", 8],
	["0.0.0.0", 32],
	["10.0.0.0", 8],
	["172.16.0.0", 12],
	["192.168.0.0", 16],
	["169.254.0.0", 16],
	["100.64.0.0", 10],
] as const) {
	LOCAL_NETWORK_ADDRESSES.addSubnet(address, prefix, "ipv4")
}
LOCAL_NETWORK_ADDRESSES.addAddress("::1", "ipv6")
LOCAL_NETWORK_ADDRESSES.addSubnet("fc00::", 7, "ipv6")
LOCAL_NETWORK_ADDRESSES.addSubnet("fe80::", 10, "ipv6")

// An unset base URL means the provider's localhost default.
function isLocalNetworkUrl(baseUrl: string | undefined): boolean {
	if (!baseUrl) {
		return true
	}
	let host: string
	try {
		host = new URL(baseUrl).hostname.replace(/^\[|\]$/g, "").toLowerCase()
	} catch {
		return false
	}
	// BlockList matches IPv4-mapped IPv6 (`[::ffff:127.0.0.1]`) against the
	// IPv4 rules, so no unwrapping is needed.
	const family = isIP(host)
	if (family) {
		return LOCAL_NETWORK_ADDRESSES.check(host, family === 6 ? "ipv6" : "ipv4")
	}
	return !host.includes(".") || /\.(localhost|local|internal)$/.test(host)
}

export function resolveProviderFetch(sdkProviderId: string, baseUrl: string | undefined): typeof globalThis.fetch {
	return LOCAL_SERVER_PROVIDERS.has(sdkProviderId) && isLocalNetworkUrl(baseUrl) ? fetchWithoutIdleTimeouts : fetch
}

export function resolveBaseUrl(providerId: string, config: ApiConfiguration): string | undefined {
	const baseUrlMap: Record<string, keyof ApiConfiguration> = {
		anthropic: "anthropicBaseUrl",
		openai: "openAiBaseUrl",
		// The OpenAI Compatible provider may be stored under its SDK spelling
		// (settings written through the SDK settings store) instead of the
		// extension's legacy "openai" id; both use the same legacy state field.
		"openai-compatible": "openAiBaseUrl",
		ollama: "ollamaBaseUrl",
		lmstudio: "lmStudioBaseUrl",
		gemini: "geminiBaseUrl",
		requesty: "requestyBaseUrl",
		litellm: "liteLlmBaseUrl",
		asksage: "asksageApiUrl",
		oca: "ocaBaseUrl",
		aihubmix: "aihubmixBaseUrl",
		dify: "difyBaseUrl",
	}

	const field = baseUrlMap[providerId]
	if (field) {
		const fromState = normalizeSdkBaseUrl(providerId, config[field])
		if (fromState) {
			return fromState
		}
	}

	// SDK-backed providers save their base URL in providers.json instead of
	// legacy ApiConfiguration fields. Fall back to that store (mirroring
	// resolveApiKey) so ProviderConfig consumers that don't re-resolve settings
	// themselves — e.g. the compaction summarizer's createHandlerAsync — still
	// reach the configured endpoint instead of the provider default.
	try {
		const manager = getProviderSettingsManager()
		const settingsBaseUrl = manager.getProviderSettings(providerSettingsProviderId(providerId))?.baseUrl
		const normalized = normalizeSdkBaseUrl(providerId, settingsBaseUrl)
		if (normalized) {
			return normalized
		}
	} catch {
		Logger.warn(`[SessionFactory] Failed to read ${providerId} base URL from providers.json`)
	}

	return undefined
}

/**
 * Resolve the regional API line ("china" | "international") for providers with
 * regional endpoints (Qwen, Moonshot, Z AI, MiniMax and their coding
 * variants). Resolution order:
 *
 * 1. The provider's own legacy StateManager field (mirroring resolveBaseUrl).
 * 2. The provider's own providers.json `apiLine` (SDK-store fallback).
 * 3. For coding variants without their own legacy field or stored line, the
 *    base provider's legacy field (qwen-code shares Qwen's DashScope region,
 *    zai-coding-plan shares Z AI's account region) — so a variant-specific
 *    providers.json setting still wins over the shared field.
 *
 * The SDK gateway maps the line to the provider's regional base URL when no
 * explicit base URL is configured.
 */
export function resolveApiLine(providerId: string, config: ApiConfiguration): ProviderApiLine | undefined {
	const apiLineMap: Record<string, keyof ApiConfiguration> = {
		qwen: "qwenApiLine",
		moonshot: "moonshotApiLine",
		zai: "zaiApiLine",
		minimax: "minimaxApiLine",
	}
	const sharedApiLineMap: Record<string, keyof ApiConfiguration> = {
		"qwen-code": "qwenApiLine",
		"zai-coding-plan": "zaiApiLine",
	}

	const field = apiLineMap[providerId]
	if (field) {
		const fromState = config[field]
		if (isProviderApiLine(fromState)) {
			return fromState
		}
	}

	try {
		const settingsApiLine = getProviderSettingsManager().getProviderSettings(providerSettingsProviderId(providerId))?.apiLine
		if (isProviderApiLine(settingsApiLine)) {
			return settingsApiLine
		}
	} catch {
		Logger.warn(`[SessionFactory] Failed to read ${providerId} API line from providers.json`)
	}

	const sharedField = sharedApiLineMap[providerId]
	if (sharedField) {
		const fromSharedState = config[sharedField]
		if (isProviderApiLine(fromSharedState)) {
			return fromSharedState
		}
	}

	return undefined
}

// ---------------------------------------------------------------------------
// Session config builder
// ---------------------------------------------------------------------------

/**
 * Build a CoreSessionConfig from the current state.
 *
 * Reads provider settings from the classic StateManager's ApiConfiguration
 * (which correctly reads from globalState.json + secrets.json), then resolves
 * the provider, model, and API key for the current mode (plan/act).
 *
 * This replaces the previous two-path approach (SDK ProviderSettingsManager +
 * StateManager.buildApiHandlerSettings) which both failed silently.
 */
/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 (AMENDMENT-01 W5/D7).
 *
 * Resolve whether THIS activation actually runs the Task Work Ledger, returning
 * the information the R2 decision needs:
 *
 *   - `null`                    → TWL is not requested; R2 keeps running.
 *   - `{ attached: true }`      → the ledger is open and owns this activation.
 *   - `{ attached: false }`     → TWL was requested but is unavailable and this
 *                                 session has no TWL history; R2 keeps running.
 *   - `{ attached: false, expected: true }` → an ALREADY-INITIALIZED TWL task
 *                                 whose ledger could not be loaded. R2 is also
 *                                 suppressed: substituting a different recovery
 *                                 architecture would silently change the task's
 *                                 engineering authority.
 */
async function resolveTaskWorkLedgerAttachment(input: {
	sessionId?: string
	prompt?: string
	mode: Mode
	cwd?: string
	/**
	 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W1/W2): the EFFECTIVE execution policy
	 * resolved from the SAME effective provider/model identity this config is being
	 * built for. It is optional only so untested callers keep the environment-only
	 * answer; every production call supplies it.
	 */
	policy?: EffectiveExecutionPolicy
}): Promise<TWLRecoveryAttachment | null> {
	const sessionId = input.sessionId?.trim()
	const policy = input.policy ?? resolveEffectiveExecutionPolicy({})
	const requested = policy.taskWorkLedger.enabled

	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
	// THE INCOMPATIBLE-ADMISSION REFUSAL AT THE SESSION-CONFIG SEAM.
	//
	// This seam decides whether the ledger OWNS this activation, and it is the
	// first production caller of the qualification authority. The qualification
	// REQUIREMENT is carried by the ledger's committed model, so a
	// qualification request without an enabled ledger has no carrier and no
	// enforcement mechanism at all.
	//
	// The two operator switches stay INDEPENDENT — the host does not silently
	// enable the ledger on the operator's behalf — but the INCOMPATIBLE
	// composition is REFUSED explicitly instead of silently losing the
	// operator's requirement.
	//
	// The refusal is expressed through the incumbent attachment vocabulary:
	// `{ attached: false, expected: true }` means "this session HAS ledger
	// authority, and it could not be established". That is exactly the state:
	// the qualification authority exists and could not be carried.
	if (isQualificationAdmissionIncompatible(policy)) {
		Logger.error(
			`[TWL] refusing to admit session ${sessionId ?? "(unallocated)"}: the executable-qualification requirement ` +
				`was requested, but the task work ledger is not enabled, so the qualification authority has no carrier`,
		)
		return { attached: false, expected: true }
	}

	// A3: inspect EXISTING DURABLE TWL AUTHORITY first, INDEPENDENT of the
	// operator flag. A task whose ledger was initialized is a TWL task; turning
	// the opt-in flag off afterwards must not silently hand it back to the
	// legacy path (that would replace its engineering authority without a
	// transition).
	let expected = false
	if (sessionId) {
		const inspector = new SidecarTWLSnapshotStore(resolveSessionDataDir())
		try {
			expected = inspector.read(sessionId) !== null || inspector.hasInitializationMarker?.(sessionId) === true
		} catch {
			// A corrupt sidecar, or a marker without a snapshot, belongs to an
			// already-initialized ledger. Fail closed rather than treat it as new.
			expected = true
		}
	}

	if (!requested && !expected) {
		return null
	}

	if (input.mode === "plan") {
		// PLAN mode has no execution quantum to own, so no binding is attached.
		// It still reports existing authority so the predecessor R2 architecture
		// is not substituted for a TWL task.
		return expected ? { attached: false, expected: true } : null
	}

	if (!sessionId) {
		// A1: a NEW task has no authoritative identity yet, so no ledger can be
		// bound here. Attachment happens at the identity boundary, once the
		// runtime has allocated the session id (see attachTaskWorkLedgerForSession).
		// `pending` keeps the predecessor R2 architecture from ALSO being attached
		// in the meantime.
		return requested ? { attached: false, pending: true } : null
	}

	const objective = (input.prompt ?? "").trim()
	if (!expected && objective.length === 0) {
		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2).
		//
		// The activation's decision says the ledger owns this activation, and this
		// seam is not the only source of an objective: a rebuild carries no prompt,
		// while the identity boundary can still initialize from the objective
		// handed off by the activation that allocated the session id. Returning
		// `null` here (indistinguishable from "TWL not requested") let the
		// predecessor R2 architecture run in the meantime — and then both
		// architectures owned the activation as soon as the boundary initialized
		// from the handoff.
		//
		// `pending` keeps R2 out of an activation whose decision already assigned
		// it to the ledger. If the ledger genuinely cannot initialize, the boundary
		// records a REQUIRED-without-objective hold, so the activation fails closed
		// instead of silently falling back to a different engineering authority.
		return { attached: false, pending: true }
	}

	try {
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective,
			completionCondition: null,
			sessionsDir: resolveSessionDataDir(),
			workspaceRoots: input.cwd ? [input.cwd] : undefined,
			enabled: true,
			// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W1/W2): the completion policy of a
			// NEWLY initialized ledger comes from the SAME effective execution
			// policy the attachment boundary uses. A RESTORED ledger ignores this
			// and keeps its persisted policy (the kernel's committed model wins),
			// so durable completion authority is conserved either way.
			...(input.policy
				? {
						completionPolicy: input.policy.semanticAttestation.enabled
							? TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
							: TWL_POLICY_HOST_VERIFICATION_ONLY,
						// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
						// CONSERVATION-01-CORRECTION-01 (W2): the operator-facing
						// activation of the HOST-OWNED qualification requirement.
						//
						// ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01,
						// W2.3): the derivation is the ONE shared decision
						// (`resolveQualificationAuthority`), consumed here and at the
						// authoritative identity boundary. It is derived from the
						// EFFECTIVE execution policy this activation resolved, so it
						// reaches the kernel through the ordinary product workflow and
						// never through a test-only constructor parameter. This seam is
						// pre-identity and carries no host task applicability input, so
						// the requirement here is the operator's own mandate or `none`;
						// the identity boundary re-derives it WITH the trusted host
						// input, and the kernel's committed model wins for a restored
						// ledger either way.
						qualificationRequirement: resolveQualificationAuthority(input.policy).requirement.requirement,
					}
				: {}),
		})
		return { attached: binding !== null, expected }
	} catch (error) {
		Logger.error(`[TWL] ledger unavailable for session ${sessionId}`, error)
		if (expected) {
			// A2: an initialized TWL task whose durable state cannot be loaded must
			// NOT proceed into autonomous execution without a replacement ledger.
			// There is no authorized substitute for its engineering authority.
			throw new Error(
				`[TWL] refusing to start session ${sessionId}: its durable work ledger is unavailable (${
					error instanceof Error ? error.message : String(error)
				})`,
			)
		}
		return { attached: false, expected: false }
	}
}

export async function buildSessionConfig(input: SessionConfigInput): Promise<CoreSessionConfig> {
	const cwd = input.cwd
	if (!cwd) {
		throw new Error("buildSessionConfig requires a cwd resolved by the host controller")
	}
	const workspaceRoot = input.workspaceRoot?.trim() || cwd
	const mode: Mode = input.mode ?? "act"
	const sdkLogger = createSdkLogger()
	const distinctId = getDistinctId()

	let providerId: string | undefined
	let modelId: string | undefined
	let apiKey: string | undefined
	let baseUrl: string | undefined
	let apiLine: ProviderApiLine | undefined
	let apiConfig: ApiConfiguration | undefined
	// Cloud-provider structured options. The core runtime reads these from
	// CoreSessionConfig.providerConfig; without them the SDK gateway never receives
	// region/project/auth fields for inference calls.
	let bedrockProviderConfig: BedrockProviderConfig | undefined
	let vertexProviderConfig: Pick<ProviderSettings, "gcp" | "region"> | undefined
	let sapProviderConfig: SapProviderConfig | undefined
	let ollamaProviderConfig: ReturnType<typeof resolveOllamaProviderConfig> | undefined
	let azureProviderConfig: Pick<ProviderSettings, "azure"> | undefined

	try {
		const stateManager = StateManager.get()
		apiConfig = stateManager.getApiConfiguration()

		// Resolve the provider for the current mode. State written by older
		// builds or other hosts may carry SDK catalog spellings (e.g.
		// `openai-compatible`); fold them back to the legacy spelling the
		// provider-keyed maps below are keyed by.
		const modeProvider =
			input.runtime?.modelSelection.providerId ??
			(mode === "plan" ? apiConfig.planModeApiProvider : apiConfig.actModeApiProvider)
		providerId = modeProvider ? toLegacyApiProvider(modeProvider) : modeProvider

		if (providerId) {
			// Resolve API key
			apiKey = resolveApiKey(providerId, apiConfig)

			// Resolve model ID
			modelId = input.runtime?.modelSelection.modelId ?? resolveModelId(providerId, mode, apiConfig)

			// Resolve base URL
			baseUrl = resolveBaseUrl(providerId, apiConfig)

			// Resolve the regional API line (Qwen/Moonshot/Z AI/MiniMax). The
			// SDK gateway routes to the line's regional endpoint when no
			// explicit base URL is set.
			apiLine = resolveApiLine(providerId, apiConfig)

			// Resolve Bedrock region + AWS authentication options from the legacy
			// ApiConfiguration (StateManager is the VSCode source of truth, not
			// providers.json).
			if (providerId === "bedrock") {
				bedrockProviderConfig = buildBedrockProviderConfig(apiConfig, mode)
			}

			if (providerId === "vertex") {
				vertexProviderConfig = resolveVertexProviderConfig(apiConfig)
			}

			if (providerId === "sapaicore") {
				sapProviderConfig = buildSapProviderConfig(apiConfig, mode)
				baseUrl = sapProviderConfig.baseUrl
			}

			if (providerId === "ollama") {
				ollamaProviderConfig = resolveOllamaProviderConfig(apiConfig, modelId)
			}

			// The OpenAI Compatible provider is spelled "openai" after the
			// legacy fold above; keep the SDK spelling as a defensive alias.
			if (providerId === "openai" || providerId === "openai-compatible") {
				azureProviderConfig = resolveAzureProviderConfig(apiConfig)
			}

			Logger.log(
				`[SessionFactory] Resolved from StateManager: provider=${providerId}, model=${modelId}, hasApiKey=${!!apiKey}`,
			)
		}
	} catch (error) {
		Logger.warn("[SessionFactory] StateManager credential resolution failed:", error)
	}

	// Fallback: try SDK's ProviderSettingsManager only when StateManager did not
	// resolve a provider at all. If the user selected a provider but credentials
	// are missing, keep that provider/model so the UI can surface the right auth
	// state instead of silently switching to a previous provider.
	if (!providerId) {
		try {
			const dataDir = resolveDataDir()
			const manager = getProviderSettingsManager(dataDir)
			const lastUsed = manager.getLastUsedProviderSettings({
				isClinePassEnabled: true,
			})

			if (lastUsed?.provider && lastUsed?.apiKey) {
				// providers.json stores SDK provider ids (e.g. `openai-compatible`);
				// normalize to the legacy spelling used across this factory.
				providerId = toLegacyApiProvider(lastUsed.provider)
				modelId = lastUsed.model
				apiKey = lastUsed.apiKey
				baseUrl = lastUsed.baseUrl
				apiLine = isProviderApiLine(lastUsed.apiLine) ? lastUsed.apiLine : undefined
				Logger.log(`[SessionFactory] Using SDK provider fallback: ${providerId}/${modelId}`)
			}
		} catch (error) {
			Logger.warn("[SessionFactory] SDK ProviderSettingsManager fallback failed:", error)
		}
	}

	// Final defaults. Keep this aligned with the provider catalog so the UI and
	// session factory share one source of truth for default models.
	providerId = providerId ?? DEFAULT_PROVIDER_ID
	if (!modelId && providerHasLocalModelSource(providerId)) {
		// Local-model-source providers: the committed selection lives in
		// providers.json when the legacy state slot is empty (e.g. configs
		// created through the SDK settings store). Never fall through to a
		// catalog default — an empty model id surfaces an explicit "select a
		// model" state instead of silently running a model the user never chose.
		try {
			modelId = getProviderSettingsManager().getProviderSettings(providerSettingsProviderId(providerId))?.model?.trim()
		} catch {
			Logger.warn(`[SessionFactory] Failed to read ${providerId} model from providers.json`)
		}
		modelId = modelId || ""
	} else {
		modelId = modelId ?? getDefaultModelIdForProvider(providerId) ?? getDefaultModelIdForProvider(DEFAULT_PROVIDER_ID) ?? ""
	}
	if (!apiKey && apiConfig) {
		apiKey = resolveApiKey(providerId, apiConfig)
	}
	apiKey = apiKey ?? ""
	const committedRuntimeModel = resolveCommittedRuntimeModel(providerId, mode, modelId)
	const overriddenMaxTokens = committedRuntimeModel?.overrides?.maxTokens
	const maxTokensPerTurn =
		positiveFiniteNumber(overriddenMaxTokens) ??
		(providerId === "openai" ? resolveOpenAiCompatibleMaxTokens(apiConfig, mode) : undefined)
	const temperature = nonNegativeFiniteNumber(committedRuntimeModel?.overrides?.temperature)
	const reasoningConfig =
		providerId === "oca"
			? (resolveOcaReasoningConfig(mode, apiConfig) ?? resolveProviderReasoningConfig(providerId))
			: resolveProviderReasoningConfig(providerId)

	// Include rich workspace metadata so Cline API observability can extract
	// git remotes and the latest commit hash from the system message.
	let workspaceMetadata: string | undefined
	if (isClineProvider(providerId)) {
		try {
			workspaceMetadata = await buildWorkspaceMetadata(workspaceRoot)
		} catch (error) {
			Logger.warn("[SessionFactory] Failed to build workspace metadata:", error)
		}
	}

	let systemPrompt = ""
	try {
		const workspaceName = resolveWorkspaceName(cwd)
		systemPrompt = buildClineSystemPrompt({
			ide: "VS Code",
			workspaceRoot,
			workspaceName,
			metadata: workspaceMetadata,
			mode: mode === "plan" ? "plan" : "act",
			providerId,
			platform: input.runtime?.platform ?? process.platform,
			// The extension never exposes switch_to_act_mode (unlike the CLI):
			// matching the legacy extension, the user must flip the Plan/Act
			// toggle themselves, so the plan contract must not tell the model to
			// call a tool it does not have.
			planModeSwitchTool: false,
		})
		Logger.log(`[SessionFactory] Built system prompt: ${systemPrompt.length} chars`)
	} catch (error) {
		Logger.warn("[SessionFactory] Failed to build system prompt, using minimal fallback:", error)
		systemPrompt = "You are Cline, a highly skilled software engineer. Help the user with their request."
	}

	// Inject preferred language instructions when a non-default language is selected.
	// Mirrors classic src/core/task/index.ts preferredLanguage handling.
	try {
		const preferredLanguageRaw = StateManager.get().getGlobalSettingsKey("preferredLanguage")
		const preferredLanguage = getLanguageKey(preferredLanguageRaw as LanguageDisplay | undefined)
		if (preferredLanguage && preferredLanguage !== DEFAULT_LANGUAGE_SETTINGS) {
			systemPrompt = `${systemPrompt}\n\n# Preferred Language\n\nSpeak in ${preferredLanguage}.`
		}
	} catch (error) {
		Logger.warn("[SessionFactory] Failed to inject preferredLanguage instructions:", error)
	}

	const stateManager = StateManager.get()
	// Auto compact is on by default; keep this fallback aligned with the
	// `useAutoCondense` default in shared/storage/state-keys.ts.
	const globalUseAutoCondense = stateManager.getGlobalSettingsKey("useAutoCondense") ?? true
	const compactionStrategy = readCompactionStrategyGlobally()
	const enableCheckpoints = stateManager.getGlobalSettingsKey("enableCheckpointsSetting") ?? true
	const useAutoCondense = input.taskSettings?.useAutoCondense ?? globalUseAutoCondense
	// ACT-CLINEMM-USER-CONTEXT-CEILING01: read the persisted user-controlled
	// operating context ceiling. The SDK policy resolver sanitizes the value
	// (positive integer), so we pass the raw stored value through and let
	// `applyUserContextCeiling` handle invalid input (it normalizes to Auto).
	const userContextCeiling = input.taskSettings?.userContextCeiling ?? stateManager.getGlobalSettingsKey("userContextCeiling")
	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3): the
	// SANITIZED ceiling is the value the production policy actually applies.
	// A malformed / absent stored value normalizes to `undefined`, which the
	// production policy treats as the Auto operating mode.
	const sanitizedUserContextCeiling = normalizeUserContextCeiling(userContextCeiling)

	// Core resolves providers against the SDK registry, which uses the SDK's
	// own provider id spelling (e.g. "openai-compatible" rather than the
	// extension's "openai"). Convert before handing the id to core.
	const sdkProviderId = toSdkProviderId(providerId)
	// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W1/W2): resolve the EFFECTIVE execution
	// policy HERE, against the effective provider/model identity this session will
	// actually run under, and BEFORE the TWL/R2 decision below. This is the single
	// authority both settings come from:
	//
	//   - the R2 mutual-exclusion decision consumes `policy.taskWorkLedger`;
	//   - the started-session attachment (identity boundary) consumes the policy
	//     bound to the session id here, or re-resolves it from the SAME identity
	//     the config carries.
	//
	// Resolution only READS the environment, never writes it, so two sessions on
	// different models cannot interfere through shared process state.
	const resolvedExecutionPolicy = resolveEffectiveExecutionPolicy({ providerId: sdkProviderId, modelId })
	if (resolvedExecutionPolicy.taskWorkLedger.enabled) {
		Logger.log(
			`[SessionFactory] TWL execution policy for provider=${sdkProviderId} model=${modelId}: ` +
				`taskWorkLedger=${resolvedExecutionPolicy.taskWorkLedger.source} ` +
				`semanticAttestation=${resolvedExecutionPolicy.semanticAttestation.source}`,
		)
	}
	const client = await resolveClineRequestClientContext()
	let knownModels: Awaited<ReturnType<typeof getModelsForProvider>> | undefined
	try {
		// Constructing the settings manager loads providers.json and models.json into
		// the @cline/llms registry. Reading models from that registry ensures custom
		// model overrides are included in the inference provider config, not just in
		// the webview/display path.
		getProviderSettingsManager(resolveDataDir())
		knownModels = await getModelsForProvider(sdkProviderId)
		// Only inject host-resolved metadata that carries real information
		// (catalog/state base or user overrides). Pure fallback fabrications
		// must not reach the runtime; the SDK's own resolution handles those.
		const isPureFallbackModel = committedRuntimeModel?.modelInfoSource === "fallback" && !committedRuntimeModel.overrides
		if (committedRuntimeModel && !isPureFallbackModel && !knownModels?.[modelId]) {
			knownModels = {
				...(knownModels ?? {}),
				[modelId]: toSdkModelInfo(committedRuntimeModel),
			}
		}
	} catch (error) {
		Logger.warn(`[SessionFactory] Failed to resolve known models for provider=${sdkProviderId}:`, error)
	}

	// Always pass a providerConfig so the proxy/CA-aware fetch reaches the SDK
	// gateway; without it the agent loop uses bare global fetch and corporate
	// proxy/self-signed CA setups fail on JetBrains and CLI. Cloud providers
	// additionally need structured options (region/project/auth/SAP OAuth), which core
	// reads from providerConfig in createAgentModelFromConfig.
	const cloudProviderConfig = bedrockProviderConfig ?? vertexProviderConfig ?? sapProviderConfig ?? ollamaProviderConfig
	// Spread the cloud config first so the explicit fields below — notably the
	// proxy/CA-aware fetch — can never be clobbered if those types gain matching keys.
	const providerConfig = {
		...(cloudProviderConfig ?? {}),
		// Only spread when defined: an explicit `azure: undefined` key would
		// clobber the providers.json azure block core merges in downstream
		// (buildProviderConfig spreads this session config over stored settings).
		...(azureProviderConfig ?? {}),
		providerId: sdkProviderId,
		modelId,
		...(apiKey ? { apiKey } : {}),
		...(baseUrl !== undefined ? { baseUrl } : {}),
		...(apiLine !== undefined ? { apiLine } : {}),
		...(knownModels && Object.keys(knownModels).length > 0 ? { knownModels } : {}),
		// Mirror the user's Max Output Tokens for consumers that build handlers
		// straight from providerConfig — notably the compaction summarizer, which
		// otherwise falls back to a small default output cap (CLINE-2911).
		...(maxTokensPerTurn !== undefined ? { maxOutputTokens: maxTokensPerTurn } : {}),
		fetch: resolveProviderFetch(sdkProviderId, baseUrl),
	}

	// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01: derive
	// the explicit-completion-authority capability from the four canonical
	// facts (interactive / YOLO_REQUESTED / SEATBELT_SELECTED / SEATBELT_AVAILABLE).
	// Plan mode skips the derivation entirely — completion authority is
	// gated to autonomous Act runs only. The capability is then surfaced
	// on CoreSessionConfig.enableSubmitAndExit so the SDK runtime-builder
	// can register the submit_and_exit tool and emit requireCompletionTool.
	//
	// The Seatbelt selectors are intentionally canonical imports (not
	// reconstructed inline):
	//   resolveExperimentalSandboxMode  → selector (configuration fact)
	//   getSandboxBackend              → cached substrate availability probe
	// Both are imported from their canonical owners and never duplicated.
	//
	// Per-session override is bound through dependency injection — the caller
	// resolves it from the canonical SessionAutoApprovalStore:
	//   - New sessions: store.peekArmed() (no consume; consumePendingOverride
	//     happens at session-id allocation, not here)
	//   - Resuming:    store.getOverride(sessionId)
	// This keeps the buildSessionConfig seam pure and the CAI-01B
	// "override=all" route observable end-to-end (GREEN).
	const seatbeltSelected = resolveExperimentalSandboxMode() === "seatbelt-experimental"
	const seatbeltBackend = seatbeltSelected
		? await getSandboxBackend("seatbelt-experimental", {
				mode: "seatbelt-experimental",
			})
		: undefined
	const seatbeltAvailable = seatbeltBackend !== undefined
	const autoApprovalSettings = StateManager.get().getGlobalSettingsKey("autoApprovalSettings")
	const enableSubmitAndExit =
		mode === "act" &&
		autoApprovalSettings !== undefined &&
		deriveExplicitCompletionAuthority({
			interactive: true, // VS Code is always interactive
			persisted: autoApprovalSettings,
			override: input.sessionAutoApprovalOverride ?? "none",
			seatbeltSelected,
			seatbeltAvailable,
		})

	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: PEEK the authorized,
	// task-scoped adjudication contract.
	//
	// This is a PURE read: it never consumes the armed contract. The
	// consumption happens at the authoritative session-id allocation point
	// (`SdkTaskStartCoordinator.initTask`), exactly like the existing
	// `SessionAutoApprovalStore.consumePendingOverride(sessionId)` seam, so
	// the contract binds to EXACTLY ONE session id and an unrelated task can
	// never inherit it.
	//
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION01 (P0-1 —
	// `HALT_SESSION_AUTHORITY_LIFECYCLE`): the resolution is now SPLIT by
	// the session's identity, because the two paths have DIFFERENT
	// authorities:
	//
	//   - AN EXISTING session (a RESUME or a REBUILD — `input.sessionId` is
	//     present) may use ONLY ITS OWN contract: the in-memory BOUND
	//     contract, or the PERSISTED vocabulary that a recreated extension
	//     host restored for that exact session id.
	//
	//     It must NEVER fall back to the ARMED slot. The armed slot is
	//     PENDING INTENT for the NEXT task. Without this split, an
	//     unrelated session that happened to be resumed or rebuilt while an
	//     arm was pending inherited a vocabulary the user never authorized
	//     for it — the exact "task-scoped authorization inherited by an
	//     unrelated session" failure the correction closes.
	//
	//   - A NEW task (`input.sessionId` is absent — the id is allocated
	//     AFTER the config is built) may observe the pending ARMED intent.
	//     That is the authorized new-task path and the only path on which
	//     the arm is consulted.
	//
	// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION01 (P0-2):
	// an EXISTING session also uses RESTORE secret semantics, so a session
	// whose historical evidence secret was lost NEVER has a replacement
	// secret persisted in its place. Persisting a replacement would make
	// the session's historical evidence handles resolve to nothing while
	// LOOKING like a successful restoration — the fail-open the SDK
	// contract forbids.
	const adjudicationStore = getAdjudicationTaskContractStore()
	const isExistingSession = Boolean(input.sessionId?.trim())
	const adjudicationContract = isExistingSession
		? adjudicationStore.getBoundOrPersisted(input.sessionId)
		: adjudicationStore.peekArmed()
	const adjudicationSecretProvider = isExistingSession
		? createSessionSecretProviderForRestore()
		: createSessionSecretProviderForStart()

	// ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 (AMENDMENT-01 W5/D7):
	// ATTEMPT A REAL TWL BINDING BEFORE DECIDING ABOUT THE PREDECESSOR R2
	// ARCHITECTURE.
	//
	// R2 may only be suppressed when the replacement runtime was actually
	// initialized and attached to THIS session. An environment opt-in alone is
	// not enough — if the ledger cannot be opened the incumbent recovery
	// architecture must keep running rather than leaving the activation with
	// none.
	//
	// A session that already carries a durable TWL sidecar (`expected`) must
	// NEVER silently fall back to R2: its engineering authority is the ledger,
	// so a failed load fails closed instead of substituting a different model.
	// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2): BIND the activation
	// decision BEFORE it is consumed, and consume the policy IN FORCE.
	//
	// A rebuild of an existing session (`sdk-mode-coordinator` and the other
	// replace-active-session rebuilds) passes the session id, so this build IS an
	// activation of that session and its decision must be the one every later seam
	// reads:
	//
	//   - `bindSessionExecutionPolicy` returns the policy in force: the NEW
	//     decision when the session has no established authority yet, or the
	//     ESTABLISHED policy of an incumbent activation (which is never
	//     retro-actively re-decided mid-session);
	//   - consuming `resolvedExecutionPolicy` here while binding a DIFFERENT value
	//     is exactly the divergence this correction removes: the R2 mutual-
	//     exclusion decision would be made from a policy the identity boundary
	//     does not use.
	const requestedSessionId = input.sessionId?.trim()
	const executionPolicy = requestedSessionId
		? bindSessionExecutionPolicy(requestedSessionId, resolvedExecutionPolicy)
		: resolvedExecutionPolicy
	if (requestedSessionId && executionPolicy !== resolvedExecutionPolicy) {
		Logger.log(
			`[SessionFactory] TWL policy for session ${requestedSessionId} is already established ` +
				`(taskWorkLedger=${executionPolicy.taskWorkLedger.source}); the established decision is conserved`,
		)
	}
	const twlAttachment = await resolveTaskWorkLedgerAttachment({
		sessionId: input.sessionId,
		prompt: input.prompt,
		mode,
		cwd,
		policy: executionPolicy,
	})

	// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W4) — CONSUME THE
	// COMMITTED SCHEDULING EFFECT AT THE NEXT ORDINARY MODEL TURN.
	//
	// `beforeModel` is the EXISTING host-sanctioned extension point for shaping
	// the model-visible request (the adjudication evidence-handle projection
	// uses the same seam). The task-work ledger's committed `yield_to_parent`
	// effect is delivered here as ONE incremental `user`-role message appended
	// to the request:
	//
	//   - the STABLE system prompt and the tool schema are untouched; only an
	//     append at the end of the message list is made, which is the
	//     cache-preserving shape;
	//   - nothing is planned or inferred here — the text is the ledger's own
	//     committed state, and the model still selects the next work item through
	//     the existing `task_work_ledger` tool;
	//   - when no effect was committed (TWL not attached, refused charge, failed
	//     persistence, stale effect) nothing is returned, so an ordinary session
	//     dispatches a byte-identical request;
	//   - the incumbent host hook runs FIRST and this hook appends to ITS result,
	//     so an incumbent rewrite of the request is preserved.
	const baseAgentHooks = buildAgentHooks(StateManager.get())
	// ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 (W4): the TWL
	// composition is the SAME function the ordinary config seam
	// (`SdkSessionConfigBuilder.build`) applies to the bag it makes EFFECTIVE,
	// and it is idempotent — so whichever seam produces the effective bag, the
	// instruction reaches the request exactly once.
	// ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01: the work-plane admission decision
	// rides the SAME effective bag, composed AFTER the before-model composition.
	// Both compositions are idempotent, so whichever seam produces the effective
	// bag, each contribution is applied exactly once.
	const agentHooks: CoreSessionConfig["hooks"] = composeTaskWorkLedgerBeforeTool(
		composeTaskWorkLedgerBeforeModel(baseAgentHooks),
	)

	const config: CoreSessionConfig = {
		providerId: sdkProviderId,
		modelId,
		apiKey,
		baseUrl,
		providerConfig,
		// Also expose the catalog at the top level: manual compaction
		// (sdk-compaction.ts) budgets against config.knownModels[modelId] and
		// otherwise falls back to a conservative 64k input budget.
		...(knownModels && Object.keys(knownModels).length > 0 ? { knownModels } : {}),
		cwd,
		workspaceRoot,
		systemPrompt,
		enableTools: true,
		checkpoint: {
			enabled: enableCheckpoints,
		},
		enableSpawnAgent: false,
		enableAgentTeams: false,
		// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
		// derived above from the 4-fact capability derivation. The runtime
		// reads this field at DefaultRuntimeBuilder.build() and overrides
		// the ToolPresets.act default (enableSubmitAndExit: false) when
		// the capability is granted. When false / undefined, the runtime
		// falls back to the existing text-based completion path.
		enableSubmitAndExit,
		// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3): bind the task
		// work ledger's own completion evaluation to the runtime's completion
		// decision seam. The gate answers `undefined` when no ledger is attached
		// (TWL disabled or the session is not a TWL task), so ordinary sessions
		// keep the incumbent completion semantics unchanged. It can only HOLD
		// completion — the kernel's `authorize_parent_completion` is what lets
		// the incumbent decision proceed.
		completionPolicy: {
			completionGate: async (sessionId?: string) => {
				const decision = await taskWorkLedgerCompletionGate(sessionId)
				// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1):
				// the gate may answer a TERMINATING decision. It is forwarded
				// verbatim so the runtime consumes it at its own completion
				// rejection point (where the model's final report is already
				// retained in the transcript).
				return decision
			},
		},
		...(useAutoCondense
			? {
					compaction: {
						enabled: true,
						strategy: compactionStrategy,
						// ACT-CLINEMM-USER-CONTEXT-CEILING01: forward the user-
						// controlled operating ceiling to the SDK compaction
						// policy. Undefined = Auto (canonical model/provider
						// effective input capacity).
						...(userContextCeiling !== undefined ? { userContextCeiling } : {}),
					},
				}
			: {}),
		// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the OPT-IN,
		// TASK-SCOPED adjudication contract.
		//
		// DEFAULT OFF. The block is present ONLY when the host has an
		// EXPLICITLY AUTHORIZED, TASK-SCOPED contract for this task. With
		// no contract the whole `adjudication` key is ABSENT from the
		// config, so the SDK's `configWithProvider.adjudication?.enabled`
		// is `undefined` and NOTHING changes: no registry, no publication
		// instruction, no evidence trailer, no carry-forward, no extra
		// model call, no provider-prefix change, no persistent secret.
		//
		// The contract is NOT derived from the prompt, the workspace files,
		// the repository content, the tool output or the model. It comes
		// from the host-owned `AdjudicationTaskContractStore`, which is
		// armed by an explicit user act and consumed exactly once at the
		// session-id allocation point.
		//
		// The two TRUSTED INSTRUMENTS are host-supplied and can never be
		// forged by user input:
		//
		//   revisionResolver - resolves the source revision from the
		//     workspace at ACQUISITION time. It is bound to THIS session's
		//     workspace root, and it fails closed for a path outside it.
		//   secretProvider - the restorable per-session evidence-handle
		//     secret, in the extension's trusted secret store.
		...(adjudicationContract
			? {
					adjudication: {
						enabled: true,
						vocabulary: adjudicationContract.vocabulary,
						revisionResolver: createVscodeSourceRevisionResolver({ workspaceRoot }),
						secretProvider: adjudicationSecretProvider,
					},
				}
			: {}),
		disableMcpSettingsTools: true,
		mode: mode === "plan" ? "plan" : "act",
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1): the
		// runtime-owned execution-stagnation recovery policy.
		//
		// The runtime observes its own execution rounds and, after a
		// configurable streak of consecutive rounds that produced no
		// productive step, injects ONE runtime-owned corrective instruction
		// before the next model request. Execution then continues
		// AUTOMATICALLY — no user confirmation, no new authority, no
		// completion.
		//
		// The policy is scoped to ACT mode: in PLAN mode the agent is
		// explicitly forbidden to edit, so an "unproductive" round is the
		// requested behaviour, not a stall.
		//
		// The `classifyToolCall` hook is the HOST's contribution: the
		// runtime cannot tell a read-only shell inspection from a real
		// execution without reading command text, so the host — which owns
		// the command-policy layer — supplies that judgement.
		...(mode === "plan"
			? {}
			: {
					executionStagnationPolicy: {
						// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01
						// (ESFP-01): the PRODUCTION policy is declared ONCE, in
						// `PRODUCTION_EXECUTION_STAGNATION_POLICY`, and the
						// terminal authority below is handed THAT SAME object.
						//
						// The predecessor spelled the limits out TWICE - once
						// here for the runtime and once inside the terminal
						// authority's callback - which made it structurally
						// possible for the two authorities to disagree about
						// the effective recovery allowance. Spreading the
						// limits was ALSO what kept the amended two-limit
						// mechanism INERT in production: the absolute ceiling
						// was never configured, so the shared resolver fell
						// back to the per-episode allowance and the two limits
						// coincided.
						//
						// The runtime and the terminal authority now consume
						// the SAME effective policy object.
						...PRODUCTION_EXECUTION_STAGNATION_POLICY,
						classifyToolCall: createHostExecutionProgressClassifier(),
						// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-
						// PRODUCTION-CLOSURE (TCL-PC-01, W1): the PRODUCTION
						// TERMINAL AUTHORITY.
						//
						// The R1 authority INJECTS a corrective instruction
						// and lets the loop continue; it has no branch that
						// TERMINATES. Without a terminal authority a
						// progress-free recurrence kept requesting model
						// completions until the execution budget FAILED the
						// turn, instead of reaching an authoritative
						// terminal disposition.
						//
						// The authority is the SHARED PURE DECISION
						// (`decideExecutionStagnationTermination`), NOT a
						// new policy subsystem: it consumes the runtime's
						// OWN stagnation and recovery authorities (the
						// round-productivity verdict, the run-scoped
						// recovery allowance and the R1/R2 intervention
						// reachability) and adds no authority, no
						// accounting and no disposition of its own.
						//
						// It terminates ONLY when the recovery allowance is
						// EXHAUSTED and the last round made no meaningful
						// progress. It never terminates on a repeated tool
						// argument, an unchanged result, an unknown job
						// identity, a terminal ledger, or one failed
						// recovery attempt.
						//
						// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-
						// PRODUCTION-CLOSURE (TCL-PC-01, W1): the authority
						// is SYNCHRONOUS. It is a PURE decision over
						// runtime-owned facts, and the runtime's
						// tool-result continuation boundary is its ONLY
						// consumer, so an asynchronous shape would make
						// the authority's own availability unbounded for
						// no legitimate consumer. A synchronous contract
						// bounds that availability BY CONSTRUCTION: the
						// call returns a decision or throws, and both
						// degrade to "no terminal authority is
						// established", leaving the INCUMBENT
						// execution-budget authority as the real
						// production backstop.
						terminalAuthority: (observation) => {
							const decision = decideExecutionStagnationTermination(
								observation,
								// The SAME policy object the runtime consumes, so
								// the decision reads the SAME effective
								// recovery allowances - the replenishable
								// per-episode allowance AND the finite
								// absolute ceiling - that the runtime uses.
								//
								// The predecessor re-built a separate literal
								// policy here, which omitted the absolute
								// ceiling entirely. This authority therefore
								// now consumes the SAME effective policy.
								PRODUCTION_EXECUTION_STAGNATION_POLICY,
							)
							if (decision.kind !== "terminate") {
								return undefined
							}
							// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01
							// (ESTS-01) — THE BOUNDED TERMINAL SETTLEMENT.
							//
							// The stagnation authority decides the STOP. It
							// cannot decide the SETTLEMENT: its observation
							// deliberately carries only round-shaped facts,
							// so it never reads the committed task state.
							// The run therefore used to end with a TRUTHFUL
							// stop reason and NO obligation truth at all.
							//
							// So the HOST consults the INCUMBENT settlement
							// authority here, exactly ONCE per terminal
							// decision, and settles the run to a truthful
							// disposition when the committed state supports
							// one. The settlement is HOST-GENERATED: it
							// performs ZERO additional model requests, no
							// command execution and no ledger mutation.
							//
							// FAIL-CLOSED: an UNKNOWN committed state never
							// claims a settlement, so the incumbent
							// stagnation stop stands unchanged.
							//
							// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
							// (ESTS-01-CORRECTION-01, C1/C3) — THE STABLE
							// CAUSE IS PRESERVED.
							//
							// The delivered ESTS-01 projection REPLACED the
							// stop reason with the settlement string. That
							// was a defect, not a settlement:
							//
							//   - the runtime's stop-reason classification is
							//     a CLOSED vocabulary, so the settlement
							//     string degraded the typed downstream
							//     `stopReason` to `unclassified` and
							//     DESTROYED the canonical cause; and
							//   - it concatenated raw, unbounded obligation
							//     identities and prerequisites into that
							//     stable diagnostic identifier.
							//
							// The stop reason therefore stays the CANONICAL
							// cause in every case, and the settlement's
							// DISPOSITION plus its bounded obligation
							// evidence are carried SEPARATELY. The
							// disposition is TRUTHFUL either way: it names
							// what the committed state shows, and the run
							// stays a resumable interrupted run — it is
							// NEVER reported as a successful completion.
							const settlement = observeExecutionStagnationSettlement(
								input.sessionId?.trim() || undefined,
								// ACT-CLINEMM-ESPC-03-C1-C1 (K03) — THE APPLIED CAUSE IS
								// CONSERVED INTO THE SETTLEMENT RECORD.
								//
								// The host settles the run under the SAME cause the
								// runtime's own terminal authority applied: a run stopped
								// by the independent finite containment of endless novel
								// inspection is settled under THAT cause, not under the
								// stagnation-recovery cause it never reached.
								decision.reason,
							)
							// The SETTLEMENT DISPOSITION is retained for the
							// operator-visible projection. It is recorded
							// on the session's own settlement record — an
							// EXISTING host facility — and is deliberately
							// NOT concatenated into the stop reason.
							// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
							// (ESTS-01-CORRECTION-02, C2): the record is scoped to the
							// RUNTIME'S OWN RUN IDENTITY, not to the session identity
							// alone. A resumed run and a subsequent unrelated run reuse
							// the session identity, so a session-scoped record could be
							// read by a LATER run as if it were its own.
							recordExecutionStagnationSettlement(
								input.sessionId?.trim() || undefined,
								observation.runId,
								settlement,
							)
							return { terminate: true, reason: decision.reason }
						},
					},
					// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 (R2):
					// the runtime-owned bounded-objective recovery policy.
					//
					// R2 is the SECOND recovery stage. It activates only
					// after the R1 corrective-instruction allowance has
					// been EXHAUSTED and the trajectory is still
					// unproductive. The runtime then selects ONE bounded,
					// independently verifiable objective derived from the
					// parent task and makes it the current execution target
					// of the next dispatched model request.
					//
					// Like R1, it is scoped to ACT mode: in PLAN mode the
					// agent is explicitly forbidden to edit, so an
					// "unproductive" round is the requested behaviour, not a
					// stall.
					//
					// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01
					// (AMENDMENT-01): R2 IS EXPLICITLY EXPERIMENTAL.
					//
					// It is NOT enabled for ordinary production sessions.
					// The whole `boundedObjectivePolicy` key is ABSENT
					// unless the DOGFOOD opt-in is explicitly selected, and
					// with the key absent the runtime behaves EXACTLY as
					// before: no selection inference, no dispatch, no
					// recovery, no accounting.
					//
					// The dogfood selection is deliberately an ENVIRONMENT
					// opt-in rather than a persisted setting: it is a
					// per-invocation deliberate choice, it cannot be
					// enabled by accident by a workspace or a project
					// file, and it is absent from every ordinary session.
					// ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01:
					// MUTUAL EXCLUSION. The Task Work Ledger and the predecessor
					// R2 bounded-objective recovery are two competing recovery
					// architectures. With TWL opted in the R2 policy key is
					// ABSENT, so no selection inference, no objective projection
					// and no second planning request exist for that activation.
					...(isBoundedObjectiveDogfoodEnabled() && allowsBoundedObjectiveRecovery(twlAttachment)
						? {
								boundedObjectivePolicy: {
									enabled: true,
									maxActivations: 2,
									maxObjectiveRounds: 8,
									maxSelectionInferences: 1,
								},
							}
						: {}),
					// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01
					// (AMENDMENT-01): the RECOVERY-ONLY GENERATION OVERRIDE.
					//
					// A BOUNDED BEHAVIORAL EXPERIMENT, not an established
					// remedy. It attaches ONE request-local output-budget
					// increase (16384) to the next AUTHORIZED recovery
					// request. The NORMAL generation limit (8192 for
					// MiniMax-M3.1-Flash at LOW reasoning effort) is
					// untouched, and no other provider, model or reasoning
					// effort is affected.
					//
					// Like R1 and R2, it is scoped to ACT mode: in PLAN
					// mode the agent is explicitly forbidden to edit.
					//
					// DEFAULT_OFF: the whole `recoveryOutputOverridePolicy`
					// key is ABSENT unless the operator opt-in is
					// explicitly selected. With the key absent the runtime
					// behaves EXACTLY as before: no override is ever
					// armed, no request ever carries a different
					// allowance.
					//
					// The opt-in is an ENVIRONMENT opt-in rather than a
					// persisted setting: there is NO persisted setting and
					// NO models.json modification.
					//
					// The EXACT TARGET is established HERE, by the host:
					// the provider, the model and the EFFECTIVE reasoning
					// effort must all be the authorized ones. An UNKNOWN
					// target means NO override — the predicate below
					// requires an exact match on all three.
					//
					// The host predicate may NARROW the eligibility, never
					// bypass it: the runtime's own minimum
					// repeated-exhaustion requirement still applies, and
					// the host predicate can only ever ADD a restriction.
					...(isRecoveryOutputOverrideEnabled()
						? {
								recoveryOutputOverridePolicy: {
									enabled: true,
									recoveryMaxOutputTokens: RECOVERY_OUTPUT_OVERRIDE_MAX_OUTPUT_TOKENS,
									modelId: RECOVERY_OUTPUT_OVERRIDE_MODEL_ID,
									reasoningEffort: RECOVERY_OUTPUT_OVERRIDE_REASONING_EFFORT,
									isAuthorizedTarget: ({
										modelId,
										reasoningEffort,
										providerId,
									}: {
										readonly modelId: string | undefined
										readonly reasoningEffort: string | undefined
										readonly providerId: string | undefined
									}) =>
										providerId === RECOVERY_OUTPUT_OVERRIDE_PROVIDER_ID &&
										modelId === RECOVERY_OUTPUT_OVERRIDE_MODEL_ID &&
										reasoningEffort === RECOVERY_OUTPUT_OVERRIDE_REASONING_EFFORT,
								},
							}
						: {}),
				}),
		...reasoningConfig,
		...(maxTokensPerTurn !== undefined ? { maxTokensPerTurn } : {}),
		...(temperature !== undefined ? { temperature } : {}),
		maxIterations: undefined,
		logger: sdkLogger,
		extensionContext: {
			user: distinctId ? { distinctId } : undefined,
			client,
			workspace: {
				rootPath: workspaceRoot,
				cwd,
				workspaceName: resolveWorkspaceName(workspaceRoot),
				ide: "VS Code",
				platform: input.runtime?.platform ?? process.platform,
				mode: mode === "plan" ? "plan" : "act",
			},
			logger: sdkLogger,
		},
		hooks: agentHooks,
	}

	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R2):
	// resolve the INSTALLED BUNDLE identity.
	//
	// `resolveInstalledBundleIdentity()` is the canonical resolver already
	// used by the allocation profiler runtime. It reads the ACTUAL bytes of
	// the installed `<extension-root>/dist/extension.js` and hashes them.
	//
	// The `sourceHead` it returns is the SOURCE provenance read from the
	// working tree. In an installed VSIX there is no `.git`, so it is
	// "unknown" — and "unknown" source provenance is NOT the same fact as a
	// verified source identity. The two are recorded separately so the
	// comparator can tell "same source" apart from "same artifact bytes".
	//
	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARATOR-CORRECTION01 (C4): the resolver
	// performs SYNCHRONOUS git discovery and a SYNCHRONOUS hash of the whole
	// installed bundle. That work is ONLY ever needed to record the build
	// identity into a model behavior trace, so it is NOT paid while the
	// trace is DISABLED — the default state of the extension.
	//
	// The cached resolver resolves the identity AT MOST ONCE per process, so
	// an enabled trace does not re-hash the bundle for every session. The
	// recorded source/build evidence is EXACTLY what the uncached resolver
	// produced — only WHEN the work happens changes.
	const traceEnabled = isModelBehaviorTraceEnabled()
	const bundleIdentity = traceEnabled
		? resolveInstalledBundleIdentityCached(__dirname)
		: { sourceHead: "unknown", extensionPath: "", extensionBundleSha256: "unknown" }
	// The extension version is the OTHER half of the build binding: a bundle
	// digest alone does not say WHICH release produced it.
	const extensionVersion = ExtensionRegistryInfo.version

	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3):
	// resolve the EFFECTIVE context input budget and its provenance using
	// the SAME production resolver the compaction policy uses.
	//
	// The production resolver (`resolveModelBehaviorTraceBudget`) mirrors the
	// exact precedence of
	// `applyUserContextCeiling(resolveEffectiveMaxInputTokens(...))` and is
	// checked against it by the budget provenance witness.
	//
	// `undefined` configured ceiling legitimately means AUTO — but only when
	// the policy resolver confirms that operating mode, which is why the
	// ceiling MODE is recorded alongside the number.
	const effectiveBudget = resolveModelBehaviorTraceBudget({
		modelMaxInputTokens: knownModels?.[modelId]?.maxInputTokens,
		contextWindow: knownModels?.[modelId]?.contextWindow,
		userContextCeiling: sanitizedUserContextCeiling,
	})
	const userContextCeilingMode = sanitizedUserContextCeiling === undefined ? "auto" : "explicit"

	// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: record the model configuration
	// snapshot at session creation.
	//
	// Selected / SDK-resolved / provider-confirmed identities are kept
	// DISTINCT. The provider-confirmed identity is only populated when the
	// provider actually exposed one — it is never inferred from the
	// request. Omitted/default settings are marked UNAVAILABLE rather than
	// guessed.
	//
	// The recorder is inert while the trace is OFF, so this call is a no-op
	// in the default build.
	//
	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4): this
	// snapshot is a BUILD-TIME snapshot. At this seam the session id does not
	// exist yet (it is allocated later, in the task-start coordinator), so
	// the snapshot carries NO session identity and is NEVER attached to a
	// run by timestamp proximity. The EFFECTIVE configuration — observed at
	// the model-request boundary — carries the real session/run identity.
	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4):
	// the build-time snapshot. It is recorded WITHOUT a session identity
	// (the session id does not exist yet), and the caller binds it to the
	// allocated session id through the out-parameter below.
	const modelBehaviorConfigSnapshot: ModelBehaviorTraceConfigSnapshot = {
		// The SELECTED identity is what the persisted API configuration
		// names; the RUNTIME identity is what the SDK actually resolved
		// for this session.
		selectedProviderId: providerId ?? sdkProviderId,
		selectedModelId: modelId,
		runtimeProviderId: sdkProviderId,
		runtimeModelId: modelId,
		// The provider did not expose a confirmed model identity at
		// configuration time; the recorder marks it UNAVAILABLE.
		providerConfirmedModelId: undefined,
		thinkingEnabled: reasoningConfig.thinking,
		reasoningEffort: reasoningConfig.reasoningEffort,
		temperature,
		maxOutputTokens: maxTokensPerTurn,
		contextWindow: knownModels?.[modelId]?.contextWindow,
		maxInputTokens: knownModels?.[modelId]?.maxInputTokens,
		userContextCeiling: sanitizedUserContextCeiling,
		// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01:
		// the toolset is NOT known at build time — it is established by
		// the effective model request. Leaving it UNAVAILABLE here is
		// correct; the effective snapshot carries the real value.
		toolCount: undefined,
		// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01
		// (R2): the SOURCE provenance and the ARTIFACT identity are
		// separate facts. An installed VSIX commonly has no source
		// provenance, and an unknown source identity must never be
		// presented as a verified source match.
		sourceHead: bundleIdentity.sourceHead === "unknown" ? undefined : bundleIdentity.sourceHead,
		extensionVersion,
		extensionBundleSha256:
			bundleIdentity.extensionBundleSha256 === "unknown" ? undefined : bundleIdentity.extensionBundleSha256,
		// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01
		// (R3): the effective budget and the verified ceiling mode.
		effectiveMaxInputTokens: effectiveBudget.effectiveMaxInputTokens,
		inputBudgetSource: effectiveBudget.source,
		userContextCeilingMode,
	}

	// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4):
	// hand the snapshot to the caller so it can be bound to the session id
	// that is allocated immediately after this build returns.
	input.onModelBehaviorConfigSnapshot?.(modelBehaviorConfigSnapshot)

	recordModelBehaviorTraceConfig(
		{
			providerId: sdkProviderId,
			modelId,
		},
		modelBehaviorConfigSnapshot,
	)

	return config
}

// ---------------------------------------------------------------------------
// Session factory
// ---------------------------------------------------------------------------

/**
 * Build the StartSessionInput for a new task.
 *
 * IMPORTANT: We pass `interactive: true` but NO `prompt`. This allocates the
 * session in memory and returns immediately; no persisted session row or
 * artifacts are created yet. The caller then uses
 * `core.send({ sessionId, prompt })` for the first user turn, which persists
 * that same session ID before inference. This keeps initialization responsive
 * without leaving empty history entries when the user never sends a message.
 */
export function buildStartSessionInput(config: CoreSessionConfig, input: SessionConfigInput): ClineCoreStartInput {
	return {
		config,
		// Do NOT pass prompt here — start() should return immediately.
		// The prompt is sent separately via core.send() after session creation.
		prompt: undefined,
		interactive: true, // VSCode extension always uses interactive mode
		userImages: input.images,
		userFiles: input.files,
	}
}

/**
 * Build the StartSessionInput for resuming an existing task.
 *
 * When resuming, we don't pass initialMessages — the SDK's session
 * persistence handles loading the conversation history from disk.
 */
export function buildResumeSessionInput(
	sessionId: string,
	prompt: string,
	images?: string[],
	files?: string[],
): { sessionId: string; prompt: string; userImages?: string[]; userFiles?: string[] } {
	return {
		sessionId,
		prompt,
		userImages: images,
		userFiles: files,
	}
}

// ---------------------------------------------------------------------------
// Task history helpers
// ---------------------------------------------------------------------------

/**
 * Get a HistoryItem by ID from the task history.
 */
export function getHistoryItemById(taskId: string, dataDir?: string): HistoryItem | undefined {
	const history = readTaskHistory(dataDir)
	return history.find((item) => item.id === taskId)
}

/**
 * Update a HistoryItem in the task history.
 * Returns the updated history array.
 */
export function updateHistoryItem(item: HistoryItem, dataDir?: string): HistoryItem[] {
	const history = readTaskHistory(dataDir)
	const index = history.findIndex((h) => h.id === item.id)
	if (index >= 0) {
		history[index] = item
	} else {
		history.unshift(item)
	}
	return history
}

/**
 * Create a new HistoryItem from a session start result.
 */
export function createHistoryItemFromSession(sessionId: string, prompt: string, modelId?: string, cwd?: string): HistoryItem {
	return {
		id: sessionId,
		ts: Date.now(),
		task: prompt,
		tokensIn: 0,
		tokensOut: 0,
		totalCost: 0,
		modelId,
		cwdOnTaskInitialization: cwd,
	}
}
