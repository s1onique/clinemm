import type { CoreSessionConfig } from "@cline/core"
import type { AgentRuntimeHooks } from "@cline/shared"
import { normalizeVscodeMode } from "@shared/act-only-mode"
import type { ApiConfiguration } from "@shared/api"
import type { StateManager } from "@/core/storage/StateManager"
import type { BackgroundNotifyCoordinator } from "./background-notify-coordinator"
import { buildSessionConfig, type SessionConfigInput } from "./cline-session-factory"
import { buildAgentHooks, type HookMessageEmitter } from "./hooks-adapter"
import { composeHostOwnedJobObservationDelivery } from "./host-owned-job-observation-delivery"
import { MissingProviderInstanceCredentialError } from "./instance-store/contracts"
import { applyTypedProviderInstanceToConfig } from "./instance-store/typed-projector"
import { readOperatorResourceGrantDelegation, readOperatorResourceLimits } from "./operator-resource-limits"
import { composeTaskWorkLedgerBeforeModel } from "./task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "./task-work-ledger/before-tool-admission"
import { buildCommittedGrantStateReader, buildGrantVetoReader } from "./task-work-ledger/resource-grant-evidence"
import {
	readCommittedGrantSnapshot,
	readGrantBlockedTermination,
	readGrantDeclaredProgress,
	readGrantOperatorCancelled,
	readGrantStagnationExhausted,
} from "./task-work-ledger/session-host"

export interface SdkSessionConfigBuilderOptions {
	stateManager: StateManager
	emitHookMessage: HookMessageEmitter
	onConsecutiveMistakeLimitReached?: CoreSessionConfig["onConsecutiveMistakeLimitReached"]
	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
	 * (TES-OUT-01): optional read-only observer of the runtime's
	 * authoritative typed tool outcome (`ToolRuntimeOutcome`).
	 *
	 * The runtime fires this hook exactly once per tool invocation, AFTER
	 * the runtime has produced the typed outcome and AFTER the recovery
	 * authority has been applied. The observer's return value is ignored
	 * by the runtime — it can never influence tool execution.
	 */
	onToolRuntimeOutcome?: NonNullable<AgentRuntimeHooks["onToolRuntimeOutcome"]>
	/**
	 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): resolver for the
	 * incumbent notification/observation authority, used ONLY to transport the
	 * terminal facts of DEFAULT (non-notify) background jobs into the next model
	 * request.
	 *
	 * It is a RESOLVER (not a value) because the production `SdkController`
	 * constructs its builder before the coordinator exists. Returning
	 * `undefined` means the composition is skipped entirely and every request
	 * stays byte-identical to the pre-ACT behaviour.
	 */
	getBackgroundNotifyCoordinator?: () => BackgroundNotifyCoordinator | undefined
	/**
	 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): resolve the task
	 * identity that owns the CURRENT request's observations. The session comes
	 * from the runtime snapshot; the task identity is the host's own.
	 */
	resolveObservationTaskId?: () => string | undefined
}

/**
 * Unlike the CLI interactive runtime, plan-mode sessions do NOT expose a
 * switch_to_act_mode tool: matching the legacy extension, the model cannot
 * switch modes itself and must ask the user to flip the Plan/Act toggle. The
 * plan-mode system prompt (planModeSwitchTool: false in the session factory)
 * carries the matching instructions.
 */
export class SdkSessionConfigBuilder {
	constructor(private readonly options: SdkSessionConfigBuilderOptions) {}

	async build(input: SessionConfigInput): Promise<Awaited<ReturnType<typeof buildSessionConfig>>> {
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: every VS Code session
		// is built with the Act configuration. A legacy "plan" request is
		// normalized to act at this single tool/model-config selection seam, so
		// new/resumed/regenerated/restored sessions all use Act tools + model.
		const normalizedMode = normalizeVscodeMode(input.mode)
		const config = await buildSessionConfig({ ...input, mode: normalizedMode })
		// HCE-02 CORRECTION-01 (W0), amended by PRAA-01 DEFAULT RESOURCE
		// POLICY AMENDMENT: task-scoped inference resource limits at the
		// VSCode host policy boundary. Read ONLY from the operator's process
		// environment, so containment is activatable without editing source
		// and no task/model content can raise it. The logical-request
		// dimension is now DEFAULT ON (512 per task) and is installed even
		// when the environment declares nothing; an explicit
		// `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS` — including an explicit `0` —
		// still overrides it, and malformed values still raise before any
		// session is constructed (never a silent unbounded fallback). The
		// task-authority owner (the runtime host that owns the session
		// lifetime) constructs and conserves the one envelope per task.
		const operatorResourceLimits = readOperatorResourceLimits()
		config.resourceLimits = operatorResourceLimits
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the
		// OPERATOR's DELEGATED ADDITIVE GRANT authority.
		//
		// It is ABSENT unless the operator explicitly delegated a reserve AND
		// the capability is effectively enabled. ABSENT means no delegated
		// reserve, and the incumbent fixed-budget behaviour is preserved
		// exactly.
		const operatorResourceGrantDelegation = readOperatorResourceGrantDelegation()
		if (operatorResourceGrantDelegation !== undefined) {
			config.resourceGrantDelegation = operatorResourceGrantDelegation
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): install
			// the HOST-OWNED committed-evidence READER.
			//
			// The delegated grant is decided against the COMMITTED Task Work
			// Ledger projection, which this host owns. The reader is
			// consulted ONLY at the exhausted-allocation admission moment, so
			// a task that is not exhausted never reads the ledger.
			//
			// With no live committed ledger for the session the reader
			// resolves `undefined`, which fails the grant closed.
			const grantSessionId = config.sessionId
			config.resourceGrantCommittedStateReader = grantSessionId
				? buildCommittedGrantStateReader({
						readCommittedSnapshot: () => readCommittedGrantSnapshot(grantSessionId),
						readStagnationExhausted: () => readGrantStagnationExhausted(grantSessionId) === true,
						// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
						// — CORRECTION-02: the COMMITTED DECLARED PROGRESS.
						//
						// It is read from the committed model's own evidence
						// refs — the refs the incumbent `observe_progress`
						// transition commits. It is never asserted
						// unconditionally: an item that never declared
						// progress carries no declaration and the grant
						// fails closed.
						readDeclaredProgress: () => readGrantDeclaredProgress(grantSessionId),
					})
				: undefined
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-01: connect the INCUMBENT veto authorities.
			//
			// The delegated grant may never override an operator
			// cancellation, a blocked termination or an exhausted recovery
			// episode. All three are incumbent authorities the host already
			// owns, so they are read from the host rather than re-derived.
			//
			// The provider-quota blocker is deliberately NOT among them: it
			// is a standing blocker on the envelope, not an operator
			// decision to stop the task.
			//
			// CORRECTION-02: the reader is bound to THIS session's task,
			// and an UNKNOWN authority (an unreadable one) is never
			// reported as a veto.
			config.resourceGrantVetoReader = grantSessionId
				? buildGrantVetoReader({
						readOperatorCancelled: () => readGrantOperatorCancelled(grantSessionId),
						readBlockedTermination: () => readGrantBlockedTermination(grantSessionId),
						readRecoveryExhausted: () => readGrantStagnationExhausted(grantSessionId),
					})
				: undefined
		}
		if (this.options.onConsecutiveMistakeLimitReached) {
			config.onConsecutiveMistakeLimitReached = this.options.onConsecutiveMistakeLimitReached
		}

		// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01: pass
		// the host sessionId so the BIND observation can be keyed
		// against the canonical `CoreSessionConfig.sessionId` (== the
		// MYC_SESSION_ID the operator captured from the running myc
		// MCP process). No-op when the live diagnostic is disabled.
		//
		// ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 (W4):
		// this assignment REPLACES whatever bag `buildSessionConfig`
		// produced, so the task-work ledger contributions must be
		// composed onto THIS bag or they never reach the runtime. The
		// composition belongs here because this is the object the
		// runtime actually invokes (`VscodeSessionHost` hands
		// `config.hooks` to the local runtime). It is idempotent, so
		// the factory's own composition cannot double-inject.
		config.hooks = composeHostOwnedJobObservationDelivery(
			composeTaskWorkLedgerBeforeTool(
				composeTaskWorkLedgerBeforeModel(
					buildAgentHooks(this.options.stateManager, this.options.emitHookMessage, input.cwd, config.sessionId),
				),
			),
			{
				coordinator: this.options.getBackgroundNotifyCoordinator?.(),
				resolveTaskId: () => this.options.resolveObservationTaskId?.(),
			},
		)
		// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
		// (TES-OUT-01): attach the host's read-only observer of the
		// runtime's authoritative typed tool outcome.
		//
		// The hook is composed onto the SAME hooks bag (not replacing it)
		// so the existing file-hook adapter keeps working.
		//
		// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01-CORRECTION01
		// (P0 — HALT_OBSERVER_EXECUTION_COUPLING): the observer's RETURN
		// VALUE was always ignored by the runtime, but the runtime AWAITS
		// every registered `onToolRuntimeOutcome` hook
		// (`AgentRuntime.notifyToolRuntimeOutcome`). Awaiting an
		// unbounded observer therefore coupled a read-only TELEMETRY
		// callback to tool execution:
		//
		//   - a throwing/rejecting observer REJECTED `executePreparedTool`
		//     AFTER the tool had already produced its outcome, so the tool
		//     result was lost and the run aborted;
		//   - a slow observer DELAYED the tool-execution path.
		//
		// Both contradict the ACT's execution-conservation claim.
		//
		// The correction is deliberately BOUNDED to the newly attached host
		// telemetry observer:
		//   - the PRE-EXISTING hook (`existing`) keeps its exact semantics
		//     (still awaited, still able to reject) — the correction must
		//     not change any pre-existing behavior;
		//   - the host telemetry observer is invoked SYNCHRONOUSLY, its
		//     exceptions are ISOLATED, and it is NEVER awaited, so it can
		//     neither throw into, nor delay, the tool-execution path.
		if (this.options.onToolRuntimeOutcome) {
			const observer = this.options.onToolRuntimeOutcome
			const existing = config.hooks?.onToolRuntimeOutcome
			config.hooks = {
				...(config.hooks ?? {}),
				onToolRuntimeOutcome: async (ctx) => {
					// Preserve the pre-existing hook semantics exactly.
					await existing?.(ctx)
					// Best-effort, non-blocking, exception-isolated
					// telemetry observation.
					try {
						const observed = observer(ctx)
						if (observed && typeof (observed as Promise<void>).catch === "function") {
							// The observer returned a promise: detach it so
							// a later rejection can never surface as an
							// unhandled rejection in the host process.
							void (observed as Promise<void>).catch(() => {})
						}
					} catch {
						// A throwing telemetry observer must never influence
						// tool execution, approval, or recovery.
					}
				},
			}
		}

		// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 (R5):
		// When the caller passes the TYPED instance
		// (`providerConfigurationInstanceTyped`), route through the
		// typed projector. The typed path replaces the
		// OPENAI_ONLY_PROBE probe: it covers non-OpenAI-compatible
		// provider shapes (anthropic, claudecode, aws, gcp, oca,
		// sap, ...) and honors explicit `null` clearing semantics
		// for connection fields (the R5 RED witness).
		//
		// CREDENTIAL RESOLUTION (twelfth reviewer,
		// HALT_TYPED_INSTANCE_CREDENTIAL_NOT_RESOLVED +
		// thirteenth reviewer, HALT_MISSING_INSTANCE_SECRET_FAILS_OPEN):
		// The builder is the SOLE credential-resolution authority.
		// The projector MUST NOT touch `instance.credentialRef` --
		// it only receives the resolved physical secret value.
		//
		// Because `credentialRef` is MANDATORY for every typed
		// ProviderConfigurationInstance, a missing physical secret
		// means the durable instance is broken. The builder MUST
		// NOT silently project `cfg.apiKey = null` and let
		// reconstruction proceed; instead it throws
		// `MissingProviderInstanceCredentialError`. The error
		// rejects the returned Promise so no replacement occurs
		// and the current active session remains unchanged.
		if (input.providerConfigurationInstanceTyped) {
			const instance = input.providerConfigurationInstanceTyped
			const resolvedApiKey = this.options.stateManager.getInstanceSecret(instance.credentialRef.name)
			if (resolvedApiKey === undefined || resolvedApiKey === "") {
				throw new MissingProviderInstanceCredentialError(instance.instanceId, instance.credentialRef.name)
			}
			applyTypedProviderInstanceToConfig(config, instance, resolvedApiKey)
			return config
		}

		// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-FOUNDATION01 (R2 GREEN
		// contract, ninth reviewer reopen):
		//
		// When the caller passes the LEGACY
		// `providerConfigurationInstance`, project it onto the resolved
		// config so that `applyProviderConfigurationInstance(A, B)` is
		// actually load-bearing on `next` (B): the reconstructed
		// session's identity / connection fields reflect B, regardless
		// of whatever the StateManager currently holds.
		//
		// This is the bounded minimum probe ahead of the Foundation's
		// durable persistence layer. The five identity-bearing fields
		// (providerId, modelId, apiKey, baseUrl, headers) are exactly
		// the ones R2 STRATEGY_B_CONTRACT_GUARD asserts on the new
		// active session's in-memory ActiveSession.config -- see
		// `provider-instance-identity-r2-strategy-b.piif01.test.ts`.
		if (input.providerConfigurationInstance) {
			applyProviderConfigurationInstanceToConfig(config, input.providerConfigurationInstance, normalizedMode)
		}

		return config
	}
}

/**
 * Project the provider-identity fields of an explicit
 * `ApiConfiguration` instance onto an already-resolved
 * `CoreSessionConfig`.
 *
 * TEMP_API_CONFIGURATION_PROJECTOR = OPENAI_ONLY_PROBE
 *   This projector only overlays five fields
 *   (providerId, modelId, apiKey, baseUrl, headers) extracted from
 *   legacy OpenAI-shaped fields (`openAiApiKey`, `openAiBaseUrl`,
 *   `openAiHeaders`). It is NOT the generic provider-instance
 *   projection required by the product case (local-litellm,
 *   corporate-litellm, lab-litellm, etc.) — `ApiConfiguration` is
 *   only useful as a temporary carrier here because the
 *   explicit-instance seam has to ship before the persisted
 *   `ProviderConfigurationInstance` representation lands. Once that
 *   representation exists, this projector will be REPLACED by the
 *   frozen typed projector, not expanded.
 *
 * Mode discriminator:
 *   The instance carries both plan and act selections
 *   (`planModeApiProvider` / `actModeApiProvider`). The mode
 *   parameter selects which one drives the projection. When
 *   `mode === "plan"`, the plan fields are projected (only the plan
 *   field of the instance; act fields are NOT also projected). This
 *   prevents a single `ApiConfiguration` from projecting an
 *   act-selected model into a plan session (defect surfaced by the
 *   ninth reviewer and the R2p3 mode discriminator test).
 *
 *   When `mode` is undefined, the projector uses the act fields,
 *   which matches the default mode of the SDK session factory.
 *
 * This is intentionally a side-effect mutation of `config` (rather
 * than a re-resolution through `resolveApiKey` /
 * `resolveModelId` / `resolveBaseUrl` from the StateManager) because:
 *
 *   1. The fields on the explicit instance are the canonical values
 *      for B; we must NOT round-trip through StateManager (which
 *      still holds A).
 *   2. This is the bounded minimum probe ahead of the Foundation's
 *      durable persistence layer. The full
 *      `projectInstanceToLiveConfig` will replace this once the
 *      persisted definition store is wired.
 *
 * Undefined fields on the instance are NOT applied (so that the
 * underlying StateManager-resolved value is preserved if the caller
 * only wants to override a subset — e.g. just the modelId).
 *
 * KNOWN LIMITATION (clearing semantics, R2p2):
 *   Because `ApiConfiguration` does not distinguish "field absent"
 *   from "field present and undefined", a caller that wants to
 *   *clear* a field on the resolved config cannot do so through
 *   this projector. The persisted `ProviderConfigurationInstance`
 *   representation must include an explicit clearing form
 *   (e.g. `{ headers: null }`) before this constraint is relaxed.
 */
function applyProviderConfigurationInstanceToConfig(
	config: CoreSessionConfig,
	instance: ApiConfiguration,
	mode: "plan" | "act" | undefined,
): void {
	const instAny = instance as Record<string, unknown>
	const cfgAny = config as unknown as Record<string, unknown>

	const setIfDefined = <K extends string>(key: K, value: unknown): void => {
		if (value !== undefined) {
			cfgAny[key] = value
		}
	}

	// Identity: providerId + modelId — select the field that matches
	// the requested mode. Do NOT project the other mode's field onto
	// the config (it would silently override a planned act session
	// with the act selection even when the caller asked for plan).
	if (mode === "plan") {
		if (instAny.planModeApiProvider !== undefined) {
			setIfDefined("providerId", instAny.planModeApiProvider)
		}
		if (instAny.planModeApiModelId !== undefined) {
			setIfDefined("modelId", instAny.planModeApiModelId)
		}
	} else {
		// mode === "act" or undefined: act is the default for SDK
		// session lifecycle (mode defaults to "act" in
		// buildSessionConfig). Fall back to plan when act is
		// absent, so a plan-only `ApiConfiguration` still projects
		// cleanly.
		if (instAny.actModeApiProvider !== undefined) {
			setIfDefined("providerId", instAny.actModeApiProvider)
		} else if (instAny.planModeApiProvider !== undefined) {
			setIfDefined("providerId", instAny.planModeApiProvider)
		}
		if (instAny.actModeApiModelId !== undefined) {
			setIfDefined("modelId", instAny.actModeApiModelId)
		} else if (instAny.planModeApiModelId !== undefined) {
			setIfDefined("modelId", instAny.planModeApiModelId)
		}
	}

	// Connection: apiKey + baseUrl + headers (OpenAI-compatible
	// shape). These are mode-independent in `ApiConfiguration`; the
	// provider settings UI keeps a single credential per provider.
	if (instAny.openAiApiKey !== undefined) {
		setIfDefined("apiKey", instAny.openAiApiKey)
	}
	if (instAny.openAiBaseUrl !== undefined) {
		setIfDefined("baseUrl", instAny.openAiBaseUrl)
	}
	if (instAny.openAiHeaders !== undefined) {
		const parsed = parseOpenAiHeaders(instAny.openAiHeaders)
		if (parsed !== undefined) {
			setIfDefined("headers", parsed)
		}
	}
}

function parseOpenAiHeaders(raw: unknown): Record<string, string> | undefined {
	if (typeof raw === "string") {
		try {
			const parsed = JSON.parse(raw)
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				const out: Record<string, string> = {}
				for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
					if (typeof v === "string") {
						out[k] = v
					}
				}
				return out
			}
		} catch {
			return undefined
		}
		return undefined
	}
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		const out: Record<string, string> = {}
		for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
			if (typeof v === "string") {
				out[k] = v
			}
		}
		return out
	}
	return undefined
}
