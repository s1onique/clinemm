import { getProviderAuthStorageId } from "@cline/core"
import { createSessionId } from "@cline/shared"
import { CLINE_ACCOUNT_AUTH_ERROR_MESSAGE } from "@shared/ClineAccount"
import type { ClineMessage, TurnPhase } from "@shared/ExtensionMessage"
import type { HistoryItem } from "@shared/HistoryItem"
import type { Settings } from "@shared/storage/state-keys"
import type { Mode } from "@shared/storage/types"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import type { StateManager } from "@/core/storage/StateManager"
import { Logger } from "@/shared/services/Logger"
import { isDirectory } from "@/utils/fs"
// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the host-owned store of
// authorized, task-scoped adjudication contracts. The coordinator consumes
// the armed contract at the authoritative session-id allocation point.
import { getAdjudicationTaskContractStore } from "./adjudication-task-contract"
// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4): bind
// the build-time configuration snapshot to the allocated session id.
import { bindModelBehaviorTraceConfigToSession, type ModelBehaviorTraceConfigSnapshot } from "./model-behavior-trace-runtime"
// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01: the deterministic
// Prompt Admission Gate (PAG). The ONLY authority is the compiled Elm kernel
// `prompt-work-scope-admission`; this coordinator supplies the exact prompt
// bytes and the occurrence identity, and enforces the closed verdict BEFORE
// any task-lifecycle effect.
import {
	bindPromptWorkScopeAdmissionForSession,
	evaluateFreshLocalTaskPromptAdmission,
	type FreshLocalEvaluation,
} from "./prompt-work-scope-admission-binding"
import { PROVIDER_FAILURE_ERROR_TYPE, PROVIDER_FAILURE_PHASE, type ProviderFailureTelemetry } from "./provider-failure-telemetry"
import type { SdkMessageCoordinator } from "./sdk-message-coordinator"
import type { SdkSessionConfigBuilder } from "./sdk-session-config-builder"
import type { SdkSessionLifecycle } from "./sdk-session-lifecycle"
import { historyItemToSessionMetadata, type SdkTaskHistory } from "./sdk-task-history"
import type { SessionAutoApprovalOverride } from "./session-auto-approval"
import type { SdkSessionHost } from "./session-host"
import { TaskOperationFence } from "./task-operation-fence"
import { createTaskProxy, type TaskProxy } from "./task-proxy"
// ACT-CLINEMM-TWL-LIVE-ACTIVATION-DISCRIMINATOR-01 (W5): the task OBJECTIVE is
// registered for the ledger at the authoritative session-id allocation point.
// `start()` never carries the prompt (the first turn is sent by `send()`), so
// this is the first seam at which the identity and the objective are both known.
// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W2): the decision uses the EFFECTIVE
// execution policy for this session's provider/model identity (not the raw
// environment switch), and the SAME policy is bound to the allocated session id
// so the identity boundary consumes exactly this decision.
import { bindSessionExecutionPolicy, resolveEffectiveExecutionPolicy } from "./task-work-ledger/activation-policy"
import { resolveDogfoodEngineeringScope } from "./task-work-ledger/local-qualification-selection"
import { registerTaskWorkLedgerObjective } from "./task-work-ledger/session-host"
// ACT-CLINEMM-TWL-TAC-01-C2 (R01a/R01b): the TRUSTED TASK-APPLICABILITY INGRESS.
// The per-task applicability decision is resolved from the armed operator/ host
// intent ONCE, at this authoritative session-id allocation point, bound to the
// allocated session id and persisted — so the identity boundary consumes a real
// decision instead of re-reading a process-global switch.
import {
	resolveAndBindTaskApplicabilityForStart,
	type TWLTaskApplicabilityRequest,
} from "./task-work-ledger/task-applicability-intent"
// ACT-CLINEMM-OPD-03-C3 — W2c: the STRICT restore decoder for the durable
// terminal disposition. The persisted record is untrusted disk input, so the
// host resume guard consults a fail-closed decode rather than a loose
// `kind === "terminal_non_success"` check (I07/I08).
import { restoreTerminalDisposition } from "./terminal-disposition-restore"
import type { VscodeSessionHost } from "./vscode-session-host"

type StartInput = Parameters<VscodeSessionHost["start"]>[0]
type InitialMessages = StartInput["initialMessages"]
type SessionConfig = Awaited<ReturnType<SdkSessionConfigBuilder["build"]>>

function usesClineAccountAuth(providerId: string): boolean {
	return getProviderAuthStorageId(providerId) === "cline"
}

/**
 * ACT-CLINEMM-PAG-01: bounded, stable user-visible rejection text keyed ONLY
 * by the closed reason code. No raw prompt text, no rewritten prompt.
 */
function promptAdmissionRejectionMessage(reasonCode: string): string {
	switch (reasonCode) {
		case "overscoped_formal_campaign":
			return (
				"This request is a narrow Git ref-alignment operation, but it also declares an unrelated formal " +
				"verification campaign. The prompt admission gate rejected it before starting a task. Submit an " +
				"alignment-only request, or explicitly request the independent qualification as a separate objective."
			)
		case "overscoped_broad_build_cohort":
			return (
				"This request is a narrow operation, but it also declares an unrelated broad build/cohort " +
				"qualification. The prompt admission gate rejected it before starting a task. Submit an " +
				"operation-only request, or explicitly request the independent qualification as a separate objective."
			)
		case "overscoped_mandatory_ledger":
			return (
				"This request is a narrow operation, but it also declares a mandatory work-ledger decomposition. " +
				"The prompt admission gate rejected it before starting a task. Submit an operation-only request, or " +
				"explicitly request the independent decomposition as a separate objective."
			)
		case "overscoped_unknown_obligation":
			return (
				"This request is a narrow operation, but it also declares a mandatory obligation the gate cannot " +
				"classify. The prompt admission gate rejected it before starting a task. Correct the declarations " +
				"or submit an operation-only request."
			)
		case "invalid_missing_purpose":
			return "The ACT declaration is missing its required Purpose field. Correct the ACT fields and resubmit."
		case "invalid_missing_delta_declaration":
			return (
				"The ACT declaration is missing a required delta declaration (Production delta / Formal-model delta). " +
				"Correct the ACT fields and resubmit."
			)
		case "invalid_duplicate_field":
			return "The ACT declaration repeats a field. Correct the duplicate field and resubmit."
		case "invalid_conflicting_declaration":
			return "The ACT declarations conflict with each other. Correct the conflicting declaration and resubmit."
		case "invalid_unknown_field":
			return "The ACT declaration carries an unknown field tag. Correct the field and resubmit."
		case "invalid_invalid_disposition":
			return "The ACT target disposition is not a recognized disposition (D1/D2/D3). Correct it and resubmit."
		case "invalid_input_too_large":
			return "The structured ACT prompt exceeds the bounded admission scan limit. Shrink the ACT and resubmit."
		case "invalid_malformed_obligation_row":
			return "The ACT declares a malformed mandatory obligation row. Correct the row and resubmit."
		case "admission_unavailable":
			return (
				"The prompt admission kernel is unavailable or returned a structure the host could not trust, so " +
				"this structured ACT request was refused rather than admitted."
			)
		default:
			return `The prompt admission gate rejected this request before starting a task (reason: ${reasonCode}).`
	}
}

export interface SdkTaskStartCoordinatorOptions {
	stateManager: StateManager
	sessions: SdkSessionLifecycle
	messages: SdkMessageCoordinator
	taskHistory: SdkTaskHistory
	sessionConfigBuilder: SdkSessionConfigBuilder
	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Resolver that returns the canonical sessionAutoApproval override
	 * for the NEW session being built. Wired to
	 * `controller.sessionAutoApproval.peekArmed()` — peek (not consume)
	 * because `consumePendingOverride(sessionId)` runs at session-id
	 * allocation, AFTER this build call. The peek-then-consume
	 * ordering preserves the store's one-shot semantics: any armed
	 * intent is observed here AND then bound to the future sessionId
	 * when `consumePendingOverride` fires.
	 */
	resolveSessionAutoApprovalOverride: () => SessionAutoApprovalOverride
	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION02
	 * (C6 BOUND_PROFILE_MISSING_INSTANCE_FAIL_CLOSED):
	 *
	 * Resolves the typed `ProviderConfigurationInstance` to apply
	 * to the new task / resume session. Returns a discriminated
	 * `ResolveActiveInstanceResult`:
	 *
	 *   - RESOLVED       → apply this typed instance via the
	 *                       `providerConfigurationInstanceTyped`
	 *                       seam.
	 *   - NONE_BOUND     → no authoritative profile (legacy
	 *                       fallback to StateManager.getApiConfiguration
	 *                       is correct).
	 *   - BOUND_BUT_BROKEN → profile is bound but its instance is
	 *                       missing/corrupt. Legacy fallback is NOT
	 *                       correct — the factory MUST fail closed
	 *                       with an explicit error.
	 *
	 * The host wires this to
	 * `ModelProfilesOwner.resolveActiveInstanceTyped` which
	 * encapsulates the precedence-algebraic helper layer
	 * (`resolveActiveProfileIdForResume` / `ForNewTask`) and the
	 * profile → instance → typed-seam translation.
	 */
	resolveProviderInstanceTyped?: (input: {
		historyItem?: HistoryItem
		isResume: boolean
		/**
		 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the OPTIONAL
		 * RUN-SCOPED model profile the caller selected for THIS
		 * session.
		 *
		 * When present, the resolver MUST resolve THAT profile (not the
		 * default-profile precedence) and MUST report an explicit
		 * failure when the profile is unknown or its provider instance
		 * is missing. When absent, the resolver behaves EXACTLY as
		 * before.
		 */
		modelProfileId?: string
	}) => import("./profile-store/owner").ResolveActiveInstanceResult
	/**
	 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: shared task-operation
	 * generation authority. The coordinator calls `fence.begin()` at
	 * the top of `initTask` and `reinitExistingTaskFromId` to capture
	 * the user's intent token, then checks `fence.isCurrent(token)`
	 * after each awaited boundary before committing shared state.
	 */
	taskOperationFence: TaskOperationFence
	buildStartSessionInput: (
		config: SessionConfig,
		input: {
			prompt?: string
			images?: string[]
			files?: string[]
			historyItem?: HistoryItem
			taskSettings?: Partial<Settings>
			cwd: string
			mode: Mode
		},
	) => StartInput
	createHistoryItemFromSession: (sessionId: string, prompt: string, modelId?: string, cwd?: string) => HistoryItem
	clearTask: () => Promise<void>
	/**
	 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: internal clearTask that
	 * runs under the operation's existing token WITHOUT advancing the
	 * fence. The wiring MUST provide this — see the explanation at
	 * the top of `initTask`.
	 */
	clearTaskForOperation: (token: number) => Promise<void>
	setTask: (task: TaskProxy | undefined) => void
	onAskResponse: (text?: string, images?: string[], files?: string[], approvalRequestId?: string) => Promise<void>
	onCancelTask: () => Promise<void>
	getWorkspaceRoot: () => Promise<string>
	createTempSessionHost: () => Promise<SdkSessionHost>
	loadInitialMessages: (reader: SdkSessionHost, taskId: string) => Promise<unknown[] | undefined>
	resolveContextMentions: (text: string) => Promise<string>
	isClineManagedProviderActive: () => boolean
	emitClineAuthError: (task?: string) => void
	captureProviderApiError?: (event: ProviderFailureTelemetry) => void
	postStateToWebview: () => Promise<void>
	/**
	 * Assert the authoritative UI turn phase at the lifecycle boundary.
	 *
	 * ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION03: this option is
	 * REQUIRED. The coordinator is the sole writer of the new-task /
	 * resume → streaming transition. Allowing `undefined` here would
	 * silently downgrade a wiring defect into a stale-state runtime
	 * mode — the runtime would keep running, but the webview's header
	 * would stay at the previous phase forever. TypeScript must enforce
	 * that every real constructor supplies the authority, so a missing
	 * `setTurnPhase` is a construction error, not a runtime fallback.
	 */
	setTurnPhase: (phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => void
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2
	 * continuation): the AUTHORIZED task-admission lifecycle notification.
	 *
	 * `initTask` is where a task identity is ADMITTED — it is the only place
	 * that mints or adopts the session id a task will run under. The
	 * host-owned filesystem-permission observation runtime retires a task's
	 * state on `clearTask`, and it must be RE-OPENED by exactly this
	 * lifecycle event; without this hook `beginTask` had no production caller
	 * at all, so a cleared identity could never legitimately come back and any
	 * resumed task's observations would be refused.
	 *
	 * Optional so the existing hand-built coordinator harnesses keep
	 * compiling; production always supplies it.
	 */
	beginTaskObservationLifecycle?: (taskId: string) => void
	/**
	 * ACT-CLINEMM-OPD-01-C9 — TRUSTED ACTIVATION BOUNDARY notification.
	 *
	 * Invoked (when supplied) at the EXACT activation boundary of a genuine new
	 * task (`initTask`) or resumed / regenerated task
	 * (`reinitExistingTaskFromId`), immediately BEFORE the `streaming` turn-phase
	 * write and therefore BEFORE the successor's own runtime start identity can
	 * bind. The host wires it to the session-event coordinator's
	 * `notifyTrustedTaskActivation`, so a fresh task on a reused controller
	 * supersedes any predecessor accepted-owner authority.
	 *
	 * Optional so existing hand-built coordinator harnesses keep compiling;
	 * production always supplies it.
	 */
	onTrustedTaskActivation?: () => void
}

export class SdkTaskStartCoordinator {
	constructor(private readonly options: SdkTaskStartCoordinatorOptions) {}

	async initTask(
		prompt?: string,
		images?: string[],
		files?: string[],
		historyItem?: HistoryItem,
		taskSettings?: Partial<Settings>,
		/**
		 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the OPTIONAL,
		 * RUN-SCOPED model profile selection.
		 *
		 * When present, it OVERRIDES the default-profile precedence for
		 * THIS session only. It is resolved through the incumbent
		 * provider configuration authority (the same
		 * `resolveProviderInstanceTyped` seam), so the profile's
		 * provider instance and credential are resolved exactly as they
		 * are for the default profile.
		 *
		 * It MUST NOT mutate the global default profile id, the
		 * persisted task binding, or any other run's profile — the
		 * override lives only in this call's scope.
		 */
		modelProfileId?: string,
		/**
		 * ACT-CLINEMM-TWL-TAC-01-C3 (R01a, P0) — THE TRUSTED PER-REQUEST TASK
		 * APPLICABILITY SCOPE.
		 *
		 * This is the operator's own per-task scope choice (or an explicitly
		 * authorized host engineering/ACT initiation) for THIS start request
		 * only. It travels WITH the request into the authoritative session-id
		 * allocation point below, where the shared resolver consumes it for the
		 * allocated occurrence. Nothing is latched between requests, so a
		 * cancelled, competing, delayed or replayed start can never consume
		 * another request's grant, and an absent value is UNESTABLISHED — never
		 * an engineering grant.
		 *
		 * It is a HOST/operator input: no model turn, tool, prompt text,
		 * repository layout, capability bit or selection can supply it. No
		 * execution permission arises from it.
		 */
		taskApplicability?: TWLTaskApplicabilityRequest,
	): Promise<string | undefined> {
		Logger.log(`[SdkController] initTask called: "${prompt?.substring(0, 50)}"`)
		// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01: the PRIMARY
		// deterministic admission check at the earliest local fresh-task
		// ingress. A FRESH initiation (`historyItem === undefined`) with a
		// non-empty prompt is evaluated by the compiled Elm kernel BEFORE
		// fence advance, destructive task replacement (`clearTaskForOperation`),
		// identity allocation, provider/session start and TWL admission.
		//
		// A rejection has ZERO effects: no task teardown, no identity, no
		// provider turn, no TWL, no command, and the previously active task is
		// left untouched. It emits ONE bounded user-visible message through the
		// incumbent task-start error route and returns `undefined`.
		const freshPromptAdmission: FreshLocalEvaluation | null =
			historyItem === undefined && typeof prompt === "string" && prompt.trim().length > 0
				? await evaluateFreshLocalTaskPromptAdmission(prompt)
				: null
		if (freshPromptAdmission && freshPromptAdmission.kind === "refuse") {
			this.emitPromptAdmissionRejection(freshPromptAdmission)
			return undefined
		}
		// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: capture the originating
		// task-operation token at entry. The internal `clearTask()` below
		// inherits this token (via `clearTaskForOperation`); only the
		// top-level user intent advances the fence.
		const operationToken = this.options.taskOperationFence.begin()
		const isCurrent = () => this.options.taskOperationFence.isCurrent(operationToken)
		let taskSessionId: string | undefined
		let providerId: string | undefined
		let modelId: string | undefined
		try {
			// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: clear under the
			// SAME token we just allocated for this operation. A naive
			// `this.options.clearTask()` would advance the fence and
			// self-supersede initTask; the `clearTaskForOperation`
			// wiring performs the same teardown without advancing.
			await this.options.clearTaskForOperation(operationToken)

			const cwd = await this.options.getWorkspaceRoot()
			const mode = this.getCurrentMode()
			Logger.log(`[SdkController] Building session config: mode=${mode}, cwd=${cwd}`)
			// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION02
			// (C6 BOUND_PROFILE_MISSING_INSTANCE_FAIL_CLOSED):
			// Resolve the typed provider instance from the active
			// profile binding (resume precedence: task binding >
			// default; new task precedence: default only). The
			// resolver returns a discriminated
			// `ResolveActiveInstanceResult`:
			//
			//   - RESOLVED       → apply via
			//                       `providerConfigurationInstanceTyped`,
			//                       bypass legacy
			//                       StateManager.getApiConfiguration()
			//                       path entirely.
			//   - NONE_BOUND     → no profile binding (legacy
			//                       fallback to ApiConfiguration is
			//                       correct).
			//   - BOUND_BUT_BROKEN → profile is bound but its
			//                       instance is missing/corrupt.
			//                       Legacy fallback would split
			//                       metadata authority from runtime
			//                       authority — MUST fail closed with
			//                       an explicit error and abort the
			//                       session start.
			const providerInstanceResult = this.options.resolveProviderInstanceTyped?.({
				historyItem,
				isResume: !!historyItem,
				// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the
				// RUN-SCOPED override wins over the default-profile
				// precedence for THIS session only. When it is absent,
				// the resolver behaves EXACTLY as before.
				...(modelProfileId !== undefined ? { modelProfileId } : {}),
			})
			if (providerInstanceResult && providerInstanceResult.kind === "BOUND_BUT_BROKEN") {
				const r = providerInstanceResult
				const referenced = r.referencedInstanceId ? `'${r.referencedInstanceId}'` : "none"
				Logger.error(
					`[SdkController] initTask: refusing to start session — bound profile '${r.profileName}' (${r.profileId}) ` +
						`references missing instance (${referenced}, reason=${r.reason}). ` +
						`This is a broken profile→instance binding; the task cannot start under a different ` +
						`(unrelated legacy) configuration. ` +
						`Either rebind the profile to a valid instance, clear the profile binding, or repair the instance store.`,
				)
				this.options.emitClineAuthError(
					`Model profile '${r.profileName}' references a missing provider instance ` +
						`(${referenced}). The task cannot start. ` +
						`Rebind the profile or clear its binding in Model Profiles settings.`,
				)
				return undefined
			}
			const providerInstanceTyped =
				providerInstanceResult && providerInstanceResult.kind === "RESOLVED" ? providerInstanceResult.instance : undefined
			// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01
			// (R4): capture the build-time model-behavior configuration
			// snapshot. The session id does not exist yet, so the snapshot is
			// bound to it AFTER the id is allocated below — by the same
			// authority that allocated it, never by timestamp proximity.
			let modelBehaviorConfigSnapshot: ModelBehaviorTraceConfigSnapshot | undefined
			// Tracked from the mode read until the first prompt is sent, so a mode
			// toggle in between waits for this session instead of missing it.
			return await this.options.sessions.trackSessionStart(async () => {
				// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the merge produced TWO
				// `sessionConfigBuilder.build(...)` calls inside `initTask` —
				// the upstream-augmented one (which carries
				// `sessionAutoApprovalOverride`,
				// `providerConfigurationInstanceTyped` and the model-behavior
				// snapshot callback) and the fork's original one.
				//
				// The second call SHADOWED the first `config`, which silently
				// discarded the upstream-augmented fields and — because the
				// builder allocates the session id — could allocate a
				// DIFFERENT session id than the one the caller observed.
				// The task-control liveness witness TCL-PARENT-ADVERSARIAL01-B
				// caught this: the second init consumed the next mocked
				// builder result, so the superseded init installed its own
				// TaskProxy.
				//
				// The two calls are now ONE: the upstream-augmented build is
				// the single authority for the session config. It stays
				// INSIDE the tracked session start so the mode-toggle window
				// ("tracked from the mode read until the first prompt is
				// sent") still covers the config build.
				const config = await this.options.sessionConfigBuilder.build({
					prompt,
					images,
					files,
					historyItem,
					taskSettings,
					cwd,
					mode,
					// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
					// CAI-01B production seam — peek the armed override so the
					// capability derivation at buildSessionConfig sees the user's
					// "ALL — this task" intent. The intent will be consumed by
					// `consumePendingOverride(sessionId)` at session-id allocation,
					// which happens later in `startNewSession`.
					sessionAutoApprovalOverride: this.options.resolveSessionAutoApprovalOverride(),
					...(providerInstanceTyped ? { providerConfigurationInstanceTyped: providerInstanceTyped } : {}),
					onModelBehaviorConfigSnapshot: (snapshot: ModelBehaviorTraceConfigSnapshot) => {
						modelBehaviorConfigSnapshot = snapshot
					},
				})
				providerId = config.providerId
				modelId = config.modelId

				Logger.log(
					`[SdkController] Session config: provider=${config.providerId}, model=${config.modelId}, hasApiKey=${!!config.apiKey}`,
				)

				taskSessionId = config.sessionId?.trim() || createSessionId()
				// ACT-CLINEMM-PAG-01: bind the PRIMARY admission decision to the
				// allocated session id. The common local fresh host-start boundary
				// (`VscodeSessionHost.prepareStartSessionInput`) consumes this
				// occurrence-bound decision exactly once BEFORE TWL attach.
				if (freshPromptAdmission && freshPromptAdmission.grant) {
					bindPromptWorkScopeAdmissionForSession(taskSessionId, prompt ?? "", freshPromptAdmission.grant)
				}
				// ACT-CLINEMM-TWL-TAC-01-C3 (R01a) — THE REAL TRUSTED TASK
				// APPLICABILITY INGRESS. At the authoritative session-id allocation
				// point the PER-REQUEST operator/host scope that travelled with THIS
				// start request is resolved (or the committed/durable decision is
				// conserved) and bound to the allocated id, BEFORE the identity
				// boundary commits any mandatory obligation. An ordinary task with
				// no per-request scope and no explicit operator override resolves to
				// UNESTABLISHED, which is NOT an engineering grant.
				// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): a start that carries an
				// existing history item is a RESUME/RESTORE of an established
				// occurrence, which may only RECOVER its committed scope and must
				// never reinterpret the current environment. A start with no
				// history item is a proven FRESH initiation that may choose its own.
				resolveAndBindTaskApplicabilityForStart(
					taskSessionId,
					historyItem === undefined ? "fresh_initiation" : "restore_or_reattach",
					taskApplicability,
				)
				// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2): bind the
				// activation decision to the ALLOCATED session id and consume the
				// policy IN FORCE — the value the binding operation returns.
				//
				// Resolving here and then discarding the binding result (as the
				// previous revision did) let this gate act on a policy the identity
				// boundary would not use: a session with no established authority
				// gets THIS activation's decision, while an incumbent activation
				// returns its established one. Either way the handoff below must
				// follow the decision in force, never a second resolution.
				// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01,
				// W2): compose the model-independent qualified dogfood scope from
				// the ACTUAL workspace. Without it this binding carries a
				// carrier-less decision that the identity boundary must conserve,
				// and an ordinary dogfood engineering launch on any identity other
				// than the one hard-coded model default would still need a manual
				// environment switch.
				const dogfoodEngineeringScope = resolveDogfoodEngineeringScope({
					workspaceRoots: cwd ? [cwd] : undefined,
				})
				const resolvedExecutionPolicy = resolveEffectiveExecutionPolicy({
					providerId: config.providerId,
					modelId: config.modelId,
					dogfoodEngineeringScope: dogfoodEngineeringScope.eligible,
				})
				const executionPolicy = bindSessionExecutionPolicy(taskSessionId, resolvedExecutionPolicy)
				if (executionPolicy !== resolvedExecutionPolicy) {
					// The session already carries an ESTABLISHED decision (an
					// incumbent activation); it is conserved and no seam below may
					// act on a different one.
					Logger.log(
						`[SdkController] TWL policy for session ${taskSessionId} is already established ` +
							`(taskWorkLedger=${executionPolicy.taskWorkLedger.source}); the established decision is conserved`,
					)
				}

				// ACT-CLINEMM-TWL-LIVE-ACTIVATION-DISCRIMINATOR-01 (W5):
				// Hand the task text to the ledger module now that the
				// authoritative identity exists. The identity boundary inside
				// `VscodeSessionHost.prepareStartSessionInput` consumes it
				// exactly once; without it a fresh ACT activation reaches the
				// ledger with no objective and cannot initialize (the durable
				// ledger never appears and completion is held).
				//
				// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2): the handoff
				// is registered for EVERY activation, not only for one whose
				// decision already asks for the ledger. The task text is an
				// ACTIVATION fact, while the decision may change between
				// activations of the same session id (PLAN-to-ACT with a different
				// configured model): gating the handoff on one activation's policy
				// is what left the ACT activation unable to initialize the ledger
				// its own configuration asks for. The boundary consumes it — and
				// drops it when the activation does not run a ledger — so an
				// ordinary session still carries no ledger state after the
				// boundary.
				if (prompt?.trim()) {
					registerTaskWorkLedgerObjective(taskSessionId, prompt)
				}
				// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: CONSUME the
				// authorized, task-scoped adjudication contract at the
				// authoritative session-id allocation point.
				//
				// This mirrors the existing `SessionAutoApprovalStore`
				// discipline exactly: the contract is armed by an explicit user
				// act, PEEKED by the config producer, and consumed EXACTLY ONCE
				// here, so it binds to exactly ONE session id. An unrelated task
				// can never inherit it, and a repository-controlled file can
				// never authorize it.
				//
				// The consumption happens AFTER the config was built (the
				// producer only peeked), so this call can only ever confirm
				// the binding the producer already observed. When no contract
				// was armed it returns `undefined` and nothing changes.
				getAdjudicationTaskContractStore().consumeForSession(taskSessionId)
				// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4):
				// bind the build-time configuration snapshot to the session id that
				// was JUST allocated.
				//
				// This is the identity assertion the ACT requires: the authority
				// that allocated the session id is the same authority that binds
				// the configuration to it. No timestamp proximity is involved.
				if (modelBehaviorConfigSnapshot !== undefined) {
					bindModelBehaviorTraceConfigToSession(taskSessionId, modelBehaviorConfigSnapshot, {
						providerId: config.providerId,
						modelId: config.modelId,
					})
				}
				// Upstream: preflight the Cline-account auth BEFORE any session id
				// is allocated. No task/session id exists yet, so this preflight
				// auth UI path is intentionally not recorded as task-joinable
				// provider error telemetry.
				if (usesClineAccountAuth(config.providerId) && !config.apiKey) {
					Logger.warn(
						`[SdkController] ${config.providerId} provider selected but no Cline auth token — emitting auth error`,
					)
					this.options.emitClineAuthError(prompt)
					return undefined
				}

				const configWithSessionId = {
					...config,
					sessionId: taskSessionId,
				}

				const startInput = this.options.buildStartSessionInput(configWithSessionId, {
					prompt: prompt,
					images,
					files,
					historyItem,
					taskSettings,
					cwd,
					mode,
				})

				// FENCE: refuse to install TaskProxy B if a newer intent has
				// superseded this operation while we awaited config/build.
				if (!isCurrent()) {
					Logger.debug(
						`[SdkController] initTask: abandoning before createAndSetTask; operationToken=${operationToken} superseded`,
					)
					return undefined
				}

				// ACT-...-CORRECTION-01 (F2 continuation): this is the
				// AUTHORIZED admission of the task identity. Re-open the
				// host-owned observation state for it BEFORE the task is
				// installed, so the first command the task runs is already
				// covered. A cleared identity is released here; a fresh one
				// simply starts empty.
				this.options.beginTaskObservationLifecycle?.(taskSessionId)

				const task = this.createAndSetTask(taskSessionId)
				this.emitInitialTaskMessage(taskSessionId, prompt ?? "", images, files)

				// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION01: ship a state
				// post so the webview sees the initial task message immediately
				// while `startNewSession` resolves in parallel below. The
				// authoritative `streaming` turn-phase is asserted right after
				// `startNewSession` returns (below) — not here, because at
				// THIS point the previous task's `clearTask()` has already
				// stamped `idle`, and posting here would just confirm that
				// idle state. Posting here is still useful to seed the
				// task message into the webview's transcript; the phase is
				// pinned on the next post, once the session is running.
				this.options.postStateToWebview().catch((error) => {
					Logger.error("[SdkController] Failed to post state after emitting initial task message:", error)
				})

				const startResultEnvelope = await this.options.sessions.startNewSession(startInput, operationToken)

				// FENCE: this is the load-bearing check. If a newer intent
				// advanced the fence while host.start awaited, the lifecycle
				// has already disposed the just-started session and returned
				// "superseded". We MUST NOT call setTurnPhase, MUST NOT
				// install TaskProxy (already installed above; the newer
				// intent owns it now), MUST NOT fireAndForgetSend. Critically:
				// we MUST NOT call setTask(undefined) — that would erase the
				// newer TaskProxy installed by the superseding operation.
				if (startResultEnvelope.status === "superseded") {
					Logger.debug(
						`[SdkController] initTask: post-start supersession; abandoning without mutating shared state; operationToken=${operationToken}`,
					)
					// Clean up only resources this operation uniquely owns.
					// Do NOT touch shared task/session state — the superseding
					// operation is the new authority.
					return undefined
				}
				const { startResult, sdkHost } = startResultEnvelope
				if (startResult.sessionId !== taskSessionId) {
					Logger.warn(
						`[SdkController] SDK returned session id ${startResult.sessionId} after requested id ${taskSessionId}`,
					)
					task.taskId = startResult.sessionId
					taskSessionId = startResult.sessionId
				}

				// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION03: this is the
				// CANONICAL authority for the new-task → streaming transition.
				// Sole writer — `SdkController.initTask` no longer re-asserts
				// streaming after this returns. Asserting it HERE (after the
				// inner `clearTask()` ran and after `startNewSession`
				// resolves) guarantees:
				//
				//   1. The header's streaming indicator reaches the webview
				//      AFTER the seed post — the initial task message lands
				//      first, then the phase flips to streaming.
				//   2. The new session is actually running before we claim
				//      "streaming" — the deferred-promise test in
				//      `sdk-task-start-coordinator.test.ts` pins this by
				//      blocking `startNewSession` on a manual resolver and
				//      asserting `setTurnPhase` is NOT called until the
				//      session promise resolves.
				//   3. One logical new-task lifecycle produces exactly ONE
				//      streaming transition. Nothing else writes it.
				//   4. The setTurnPhase option is REQUIRED (not optional) —
				//      see `SdkTaskStartCoordinatorOptions.setTurnPhase`.
				//      TypeScript enforces that every constructor supplies
				//      the authority.
				//   5. A subsequent `postStateToWebview()` follows below so
				//      the webview observes the streaming phase. The order
				//      is asserted by CORRECTION03-1.
				// ACT-CLINEMM-OPD-01-C9 — TRUSTED ACTIVATION BOUNDARY: a genuine
				// new-task activation supersedes any predecessor accepted-owner
				// authority BEFORE the successor's own independently identified
				// runtime start can bind (the symmetric counterpart of the queued
				// `pending_prompt_submitted` supersession).
				this.options.onTrustedTaskActivation?.()
				this.options.setTurnPhase("streaming", undefined, "task-start-init-task")

				const newHistoryItem = this.options.createHistoryItemFromSession(
					taskSessionId,
					prompt ?? "",
					configWithSessionId.modelId,
					cwd,
				)
				await this.options.taskHistory.updateTaskHistoryItem(newHistoryItem)
				await this.options.postStateToWebview()
				if (prompt?.trim() || images?.length || files?.length) {
					Logger.log(`[SdkController] Sending prompt to session: ${taskSessionId}`)
					const resolvedTask = await this.options.resolveContextMentions(prompt || "")
					this.options.sessions.fireAndForgetSend(sdkHost, taskSessionId, resolvedTask, images, files)
				}

				Logger.log(`[SdkController] Task initialized: ${taskSessionId}`)
				return taskSessionId
			})
		} catch (error) {
			this.options.captureProviderApiError?.({
				sessionId: taskSessionId,
				error,
				providerId,
				modelId,
				errorType: PROVIDER_FAILURE_ERROR_TYPE.TASK_INIT,
				failurePhase: PROVIDER_FAILURE_PHASE.PREFLIGHT,
			})
			this.handleInitError(error, taskSessionId)
			await this.options.postStateToWebview().catch((postError) => {
				Logger.error("[SdkController] Failed to post state after init error:", postError)
			})
			return undefined
		}
	}

	async reinitExistingTaskFromId(taskId: string): Promise<void> {
		// ACT-CLINEMM-OPD-03-C3 — W2c: HOST RESUME GUARD.
		//
		// A TERMINAL NON-SUCCESS occurrence must NOT be resumed. The committed
		// turn phase is process-local (TurnStateTracker), so this DURABLE
		// disposition on the task record is the authority the host consults
		// after a restart / history reopen — including when a stale frontend
		// or a direct control request asks for the resume (I07, E12).
		//
		// The rejection happens BEFORE the operation token is taken and BEFORE
		// `clearTaskForOperation`, so a rejected resume performs NO launch, NO
		// tool dispatch and NO ledger / shared-state mutation.
		//
		// Deliberately NARROW: ordinary new tasks, a task stopped at a genuinely
		// actionable pause, and a lawful success carry NO such disposition and
		// keep their incumbent resume semantics unchanged. A separately
		// authorized new task/occurrence with a fresh identity is likewise not
		// blocked by this record.
		const guardedHistoryItem = await this.options.taskHistory.findHistoryItem(taskId)
		// ACT-CLINEMM-OPD-03-C3 — W2c: STRICT DECODE, FAIL CLOSED (I08, E13/E14).
		// The durable record is untrusted disk input. A record that is PRESENT
		// but malformed must NOT restore incumbent resumability, so the guard
		// consults `restoreTerminalDisposition`, which returns:
		//   - `undefined`                 → NO record: lawful incumbent resume
		//   - `terminal_non_success`      → the SAME typed non-success (refuse)
		//   - `unknown_non_success`       → insufficient evidence (refuse, no
		//                                    fabricated cause, never success)
		const restoredTerminal = restoreTerminalDisposition(guardedHistoryItem?.terminalDisposition)
		if (restoredTerminal !== undefined) {
			const detail =
				restoredTerminal.kind === "terminal_non_success"
					? `${restoredTerminal.disposition}: ${restoredTerminal.cause}` +
						`${restoredTerminal.occurrence !== undefined ? `; occurrence=${restoredTerminal.occurrence}` : ""}`
					: `insufficient durable evidence (${restoredTerminal.reason})`
			Logger.warn(
				`[SdkController] reinitExistingTaskFromId(${taskId}): REFUSED — the last accepted occurrence is a TERMINAL NON-SUCCESS ` +
					`(${detail}). A same-occurrence Resume is rejected before any launch.`,
			)
			return
		}
		// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: capture the originating
		// task-operation token at entry; internal `clearTask()` inherits it.
		const operationToken = this.options.taskOperationFence.begin()
		try {
			await this.options.clearTaskForOperation(operationToken)

			const historyItem = await this.options.taskHistory.findHistoryItem(taskId)
			if (!historyItem) {
				Logger.error(`[SdkController] Task not found in history: ${taskId}`)
				return
			}

			// A task's stored cwd may have been deleted/moved since the task ran
			// (or migrated from another machine) — feeding a stale path into the
			// session bootstrap makes workspace init fail. Fall back to the live
			// workspace root instead.
			const storedCwd = historyItem.cwdOnTaskInitialization
			const cwd = storedCwd && (await isDirectory(storedCwd)) ? storedCwd : await this.options.getWorkspaceRoot()
			// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION02
			// (C6 BOUND_PROFILE_MISSING_INSTANCE_FAIL_CLOSED):
			// Resume path — resolve the typed instance from the
			// task's bound profile (resume precedence: task binding
			// > default). Threaded through the same
			// `providerConfigurationInstanceTyped` seam as
			// `initTask`. BOUND_BUT_BROKEN aborts the resume with
			// an explicit error — silent legacy substitution would
			// split the persisted metadata authority from the
			// runtime authority.
			const providerInstanceResult = this.options.resolveProviderInstanceTyped?.({
				historyItem,
				isResume: true,
			})
			if (providerInstanceResult && providerInstanceResult.kind === "BOUND_BUT_BROKEN") {
				const r = providerInstanceResult
				const referenced = r.referencedInstanceId ? `'${r.referencedInstanceId}'` : "none"
				Logger.error(
					`[SdkController] reinitExistingTaskFromId(${taskId}): refusing to resume — bound profile ` +
						`'${r.profileName}' (${r.profileId}) references missing instance ` +
						`(${referenced}, reason=${r.reason}). The task cannot resume under a different ` +
						`(unrelated legacy) configuration. ` +
						`Either rebind the profile to a valid instance, clear the profile binding, or repair the instance store.`,
				)
				return
			}
			const providerInstanceTyped =
				providerInstanceResult && providerInstanceResult.kind === "RESOLVED" ? providerInstanceResult.instance : undefined
			const config = await this.options.sessionConfigBuilder.build({
				cwd,
				mode: "act",
				...(providerInstanceTyped ? { providerConfigurationInstanceTyped: providerInstanceTyped } : {}),
			})

			const tempManager = await this.options.createTempSessionHost()
			const initialMessages = await this.options.loadInitialMessages(tempManager, taskId)
			await tempManager.dispose("readMessages")

			// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: pre-start
			// fence check. The lifecycle will re-check internally, but
			// defense-in-depth at the task-start coordinator prevents
			// the lifecycle's pre-endActiveSession fence from being
			// the only barrier against stale operations terminating a
			// newer session.
			if (!this.options.taskOperationFence.isCurrent(operationToken)) {
				Logger.debug(
					`[SdkController] reinitExistingTaskFromId: pre-start supersession; abandoning; operationToken=${operationToken}`,
				)
				return
			}

			const startResultEnvelope = await this.options.sessions.startNewSession(
				{
					config,
					interactive: true,
					...(initialMessages ? { initialMessages: initialMessages as InitialMessages } : {}),
					sessionMetadata: historyItemToSessionMetadata(historyItem, config.modelId),
				},
				operationToken,
			)

			// FENCE: post-start supersession — abandon without mutating
			// shared state. The newer intent (if any) owns the result.
			if (startResultEnvelope.status === "superseded") {
				Logger.debug(
					`[SdkController] reinitExistingTaskFromId: post-start supersession; abandoning; operationToken=${operationToken}`,
				)
				return
			}
			const { startResult } = startResultEnvelope

			// Pre-install fence check before mutating shared task state.
			if (!this.options.taskOperationFence.isCurrent(operationToken)) {
				Logger.debug(
					`[SdkController] reinitExistingTaskFromId: pre-install supersession; abandoning; operationToken=${operationToken}`,
				)
				return
			}

			this.createAndSetTask(startResult.sessionId)
			// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION03: same canonical
			// ownership as `initTask`. The resumed session is now running
			// after `startNewSession` resolved — assert "streaming" at the
			// boundary so the header is never left at Idle while the agent
			// streams. Sole writer; nothing else touches it. The
			// `postStateToWebview` immediately below delivers the streaming
			// phase to the webview (the resume path makes this ordering
			// explicit; the new-task path's identical ordering is asserted
			// by CORRECTION03-1).
			// ACT-CLINEMM-OPD-01-C9 — TRUSTED ACTIVATION BOUNDARY: a genuine
			// resume/regenerate activation supersedes any predecessor accepted-owner
			// authority BEFORE the resumed occurrence's own runtime start can bind.
			this.options.onTrustedTaskActivation?.()
			this.options.setTurnPhase("streaming", undefined, "task-start-reinit-existing-task")
			await this.options.postStateToWebview()

			Logger.log(`[SdkController] Task resumed: ${taskId} → ${startResult.sessionId}`)
		} catch (error) {
			this.handleReinitError(taskId, error)
		}
	}

	private getCurrentMode(): Mode {
		const m = this.options.stateManager.getGlobalSettingsKey("mode")
		return m === "plan" ? m : "act"
	}

	private createAndSetTask(sessionId: string): TaskProxy {
		const task = createTaskProxy(
			sessionId,
			(text?: string, images?: string[], files?: string[], approvalRequestId?: string) =>
				this.options.onAskResponse(text, images, files, approvalRequestId),
			() => this.options.onCancelTask(),
		)
		this.options.setTask(task)
		return task
	}

	private emitInitialTaskMessage(sessionId: string, task: string, images?: string[], files?: string[]): void {
		// Attachments must ride on the authoritative task message: the webview's
		// optimistic pending copy is only cleared once an identical message (text
		// AND images/files) arrives from the extension. Omitting them left the
		// optimistic message unconfirmed forever, so it was re-injected into the
		// transcript even after "New Task" cleared it (#12924).
		const taskMessage: ClineMessage = {
			ts: Date.now(),
			type: "say",
			say: "task",
			text: task,
			...(images?.length ? { images } : {}),
			...(files?.length ? { files } : {}),
			partial: false,
		}
		this.options.messages.appendAndEmit([taskMessage], {
			type: "status",
			payload: { sessionId, status: "running" },
		})
	}

	/**
	 * ACT-CLINEMM-PAG-01: one bounded user-visible rejection through the
	 * incumbent task-start error/notification route. No WAIT/ASK-card
	 * workflow, no rewritten prompt, no raw prompt text — only the stable
	 * reason code.
	 */
	private emitPromptAdmissionRejection(evaluation: FreshLocalEvaluation): void {
		const reason = evaluation.refusalReason ?? "admission_refused"
		Logger.warn(`[SdkController] prompt admission rejected before lifecycle: reason=${reason}`)
		this.options.messages.appendAndEmit(
			[
				{
					ts: Date.now(),
					type: "say",
					say: "error",
					text: promptAdmissionRejectionMessage(reason),
					partial: false,
				},
			],
			{ type: "status", payload: { sessionId: "", status: "error" } },
		)
	}

	private handleInitError(error: unknown, sessionId?: string): void {
		const errorDetails =
			error instanceof Error ? `${error.name}: ${error.message}\n${error.stack?.substring(0, 500)}` : String(error)
		Logger.error(`[SdkController] Failed to init task: ${errorDetails}`)
		;(globalThis as Record<string, unknown>).__cline_last_init_error = errorDetails
		;(globalThis as Record<string, unknown>).__cline_last_init_error_raw = error
		this.options.messages.appendAndEmit(
			[
				{
					ts: Date.now(),
					type: "say",
					say: "error",
					text: `Failed to start task: ${error instanceof Error ? error.message : String(error)}`,
					partial: false,
				},
			],
			{ type: "status", payload: { sessionId: sessionId ?? "", status: "error" } },
		)
	}

	private handleReinitError(taskId: string, error: unknown): void {
		Logger.error("[SdkController] Failed to reinit task:", error)

		const reinitErrorMsg = error instanceof Error ? error.message : String(error)
		const isClineAuthReinit =
			this.options.isClineManagedProviderActive() &&
			(reinitErrorMsg.includes(CLINE_ACCOUNT_AUTH_ERROR_MESSAGE) ||
				reinitErrorMsg.toLowerCase().includes("missing api key") ||
				reinitErrorMsg.toLowerCase().includes("unauthorized"))

		if (isClineAuthReinit) {
			this.options.emitClineAuthError()
			return
		}

		this.options.messages.emitSessionEvents(
			[
				{
					ts: Date.now(),
					type: "say",
					say: "error",
					text: `Failed to resume task: ${reinitErrorMsg}`,
					partial: false,
				},
			],
			{ type: "status", payload: { sessionId: taskId, status: "error" } },
		)
	}
}
