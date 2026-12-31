// VscodeSessionHost — wraps ClineCore with VSCode-specific customizations
//
// Uses ClineCore.create() so the SDK owns session input normalization,
// lifecycle bootstrapping, and host selection while the VSCode extension
// still provides its custom McpHub-backed runtime builder.

import {
	type ApplyPatchExecutor,
	type AskQuestionExecutor,
	ClineCore,
	type ClineCoreListHistoryOptions,
	type ClineCoreStartInput,
	type CompareCheckpointInput,
	type CompareCheckpointResult,
	type CompletionProvenance,
	type CompletionProvenanceWriteResult,
	type CoreSessionEvent,
	type EditorExecutor,
	type HookEventPayload,
	type ITelemetryService,
	type PendingPromptCountRead,
	type PendingPromptMutationResult,
	type PendingPromptsDeleteInput,
	type PendingPromptsListInput,
	type PendingPromptsUpdateInput,
	type PreparedRemoteConfigCoreIntegration,
	type RestoreInput,
	type RestoreResult,
	type SendSessionInput,
	type SessionAccumulatedUsage,
	type SessionCompactionState,
	type SessionHistoryRecord,
	type SessionPendingPrompt,
	type SessionRecord,
	type StartSessionInput,
	type StartSessionResult,
	type ToolExecutors,
	toClineCoreStartInput,
} from "@cline/core"
import {
	type AgentRuntimeEvent,
	type AgentRuntimeRecoverySnapshot,
	type AgentRuntimeStateSnapshot,
	type ExecutionStagnationDecisionSnapshot,
	RUNTIME_CONFIG_EXTENSION_KINDS,
	type ToolApprovalRequest,
	type ToolApprovalResult,
	type ToolPolicy,
} from "@cline/shared"
import type { RuntimeErrorIncident } from "@shared/ExtensionMessage"
import { StateManager } from "@/core/storage/StateManager"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import { getDistinctId } from "@/services/logging/distinctId"
import type { McpHub } from "@/services/mcp/McpHub"
import { Logger } from "@/shared/services/Logger"
import {
	captureBackgroundJobLivenessAuthorityRecord,
	getDiagnosticHostId,
	getDiagnosticManagerId,
} from "./background-job-liveness-authority"
// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01): the
// OPT-IN, operator-local R2 selection-RESPONSE capture sink.
import { installSelectionResponseCaptureSink } from "./bounded-objective-selection-capture"
import {
	createSessionCodeIntelligenceReadAuthority,
	type SessionCodeIntelligenceReadAuthority,
} from "./code-intelligence-session-authority"
import { type CommandJobLifecycleEvent, CommandJobManager, type CommandJobState } from "./command-job-manager"
import { createProductionPendingPromptCapture } from "./continuation-cardinality-authority.session-host-capture"
// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): the centralized
// feature-default registry's resolved activation decision.
import {
	resolveCodeIntelligenceEnabled,
	resolveHepCompactionShadowArmedFromProfile,
	resolveSkillExposureObservationEnabled,
	resolveStructuredCommandJoinMode,
} from "./dogfood-feature-activation"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import { type VscodeGitTelemetry, VscodeGitTelemetryManager } from "./git-telemetry"
// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): the DEFAULT-OFF compaction
// shadow installation and its receipt publisher.
import {
	getHepCompactionShadowAssets,
	type HepCompactionShadowInstallation,
	installHepCompactionShadow,
	publishHepCompactionShadowReceipt,
	publishHepCompactionShadowReceiptToFlightRecorder,
} from "./hep-compaction-shadow"
import { resolveLiveHelperOwnedPgidProvider } from "./host-helper-pgid-adapter"
import { modelBehaviorTraceSink } from "./model-behavior-trace-runtime"
import { createNativeFormatterApprovalProducer, NativeFormatterApprovalGrantStore } from "./native-formatter-approval-grants"
// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01): the
// production-owned host eligibility predicate (single source of truth).
import { createAuthorizedBoundedObservationEligibility } from "./observation-eligibility"
// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01: the common local
// fresh host-start BOUNDARY enforcement. Consumes the occurrence-bound
// admission decision produced by the primary ingress (or re-consults the same
// Elm authority on the exact start bytes when no binding exists) BEFORE TWL
// attach. Restore / resume / no-prompt lifecycles are `not_applicable`.
import { consumePromptWorkScopeAdmissionForHostStart } from "./prompt-work-scope-admission-binding"
import { createVscodeRepositoryCustodyPublicationHost } from "./repository-custody-publication-host"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: the Round C latency-trace
// activation + composition helpers.
import {
	composeModelBehaviorTraceSinks,
	installRoundcLatencyTraceSink,
	observeRoundcCaptureIdentity,
} from "./roundc-latency-trace-runtime"
import { subscribeRuntimeEventsThroughProxy } from "./runtime-events-proxy"
import { resolveActiveWorkspaceRootsForSandbox, resolveCompleteWorkspaceRootPopulation } from "./sandbox-policy"
import { createVscodeScopedIntegrityHost } from "./scoped-integrity-host"
import type { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import type { SdkSessionHost } from "./session-host"
// ACT-CLINEMM-MPS-04-C3 (I4C): the host-owned skill-exposure observation for
// THIS session's direct (`skills` tool) route.
import { beginSessionSkillExposureObservation } from "./skill-exposure-report"
// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1, W2) —
// THE ONE OPERATOR-AUTHORIZED PRODUCER of the host-owned executable obligation.
// It composes the obligation SPEC from the operator's explicit mandate plus the
// closed host check catalog, so the REAL session-creation caller supplies the
// input the qualified attach API requires instead of leaving it to test harnesses.
//
// ACT-CLINEMM-DEV-02B-02 (W3.2/W4) — THE PLURAL PRODUCER. The singular producer
// above is conserved verbatim as the NO-SELECTION branch of the plural
// composition, so every established configuration still yields exactly one
// obligation. The plural composition adds the operator's EXPLICIT capability-set
// selection (`CLINEMM_TWL_LOCAL_QUALIFICATION=a,b`), which is the only way a
// second mandatory capability becomes reachable from this real caller.
import {
	readExecutableQualificationEnvironmentOverride,
	resolveSessionExecutionPolicy,
	TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE,
} from "./task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "./task-work-ledger/contracts"
import { TDP03_DISPATCH_ATTRIBUTION_SINK } from "./task-work-ledger/dispatch-attribution-runtime"
import {
	resolveDogfoodEngineeringScope,
	resolveLocalQualificationActivation,
} from "./task-work-ledger/local-qualification-selection"
import {
	assertOperatorAuthorizedPackProvisioning,
	resolveOperatorAuthorizedVerificationPack,
} from "./task-work-ledger/operator-authorized-verification-pack"
import {
	assertProductExecutableObligationsProvisioning,
	resolveProductExecutableObligationsActivation,
	type TWLProductExecutableObligationsDecision,
} from "./task-work-ledger/product-executable-obligation-selection"
import { createRuntimeObservationAuthority } from "./task-work-ledger/runtime-evidence-authority"
import {
	attachTaskWorkLedgerForStartedSession,
	getLiveTWLEvidenceLocation,
	observeTaskWorkLedgerAdmissionRefusal,
} from "./task-work-ledger/session-host"
import {
	bindTaskApplicability,
	isEngineeringTaskApplicability,
	peekTaskApplicability,
} from "./task-work-ledger/task-applicability"
import { resolveTaskApplicabilityForOccurrence } from "./task-work-ledger/task-applicability-intent"
import { createHostToolchainBindingProvider, type HostToolchainSelection } from "./toolchain-dependency-binding"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
	type ToolchainVerificationProducer,
	type ToolchainVerificationResult,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"
import { createVscodeSubmitExecutor } from "./vscode-submit-executor"
import { getEffectiveTerminalExecutionMode } from "./vscode-terminal-execution-mode"

export interface VscodeSessionHostOptions {
	mcpHub: McpHub
	/**
	 * ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
	 * Setting-driven capability snapshot source. When provided, the
	 * production `buildExperimentalReconCapability` is invoked with
	 * these overrides; when omitted, the legacy env-only path runs.
	 * The SdkController supply a closure that reads the persisted
	 * state keys `clinemmSafeYoloAllowNetwork` and
	 * `clinemmSafeYoloAllowSshAgent` from the StateManager, so the
	 * Settings UI is the runtime source of truth for capability
	 * selection. Conservation: a user who has never touched the UI
	 * sees exactly the pre-ACT runtime selection (deny / deny).
	 */
	safeYoloCapabilitySource?: () => {
		readonly network: boolean | undefined
		readonly sshAgent: boolean | undefined
	}
	/**
	 * ACT-CLINEMM-TDI-01: the HOST-OWNED trusted toolchain selection.
	 *
	 * When the host supplies a trusted, pinned toolchain selection, the ordinary
	 * admitted managed command launch resolves it ONCE and delivers the resulting
	 * projection to the child — so a bare-name or descendant lookup resolves the
	 * tool the host gate verified instead of the backend's own parent-env PATH.
	 *
	 * When it is OMITTED the incumbent ambient-lookup behaviour is preserved and
	 * readiness is reported truthfully: no pinned DI is claimed there.
	 */
	trustedToolchainSelection?: HostToolchainSelection
	requestToolApproval?: (request: {
		agentId: string
		conversationId: string
		iteration: number
		toolCallId: string
		toolName: string
		input: unknown
		policy: { enabled: boolean; autoApprove: boolean }
	}) => Promise<{ approved: boolean; reason?: string }>
	/** Executor for the SDK's built-in ask_question tool (equivalent to classic ask_followup_question). */
	askQuestion?: AskQuestionExecutor
	/**
	 * Custom `editor` tool executor (diff-view edit pipeline). Fully replaces the SDK's
	 * default disk-writing executor.
	 */
	editorExecutor?: EditorExecutor
	/**
	 * Custom `apply_patch` tool executor (reverts the approval-time diff preview before
	 * delegating to the SDK's default patch application).
	 */
	applyPatchExecutor?: ApplyPatchExecutor
	/**
	 * Custom `read_files` executor (resolves relative paths against the workspace root
	 * instead of the extension host's process.cwd(), which is usually "/").
	 */
	readFileExecutor?: ToolExecutors["readFile"]
	/** Per-tool approval policies derived from the user's auto-approval settings. */
	toolPolicies?: Record<string, ToolPolicy>
	/** Shared SDK telemetry service owned by SdkController. */
	telemetry?: ITelemetryService
	/** Resolves once the applicable remote config is ready for a new SDK session. */
	beforeStartSession?: () => Promise<void>
	/** Returns the latest prepared remote-config integration, if remote config is active. */
	getRemoteConfigIntegration?: () => PreparedRemoteConfigCoreIntegration | undefined
	/**
	 * Lazy factory for the VscodeTerminalManager.
	 * When provided, the SDK's built-in `run_commands` is suppressed and replaced
	 * with a custom tool that supports foreground/background terminal execution.
	 */
	getTerminalManager?: () => VscodeTerminalManager
	/** Registry of in-flight foreground executions for "Proceed While Running". */
	foregroundCommands?: SdkForegroundCommandCoordinator
	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback for the
	 * background run_commands path. The host (SdkController) wires this to
	 * `updateBackgroundCommandState` so the webview's TaskHeader and
	 * Cancel button can arbitrate the in-flight background command. The
	 * host owns the projection; the session host is a pass-through.
	 *
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
	 * (correction01 / Factory
	 * HALT_MULTI_JOB_START_SIGNAL_DROPPED): the runner now fires
	 * the start signal PER RUNNING job (no longer gated on aggregate
	 * 0->1 cardinality) AND threads the per-job terminal reason on
	 * the terminal callback. Both signatures are forwarded as-is so
	 * the controller can keep its per-job projection map and
	 * reason-pill rendering in sync.
	 */
	onBackgroundStateChange?: (
		running: boolean,
		jobId: string | undefined,
		terminalState?: Exclude<CommandJobState, "running">,
		/**
		 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
		 * (RCNC02-05/06): the monotonicity evidence forwarded by
		 * the bounded fix's `onRunningObserved` callback. See
		 * `vscode-run-commands-tool.ts:onBackgroundStateChange`
		 * for the contract. Pass-through only.
		 */
		evidence?: { isLiveInManager?: boolean },
		/**
		 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		 * (PHCF01 / PHCF17 -- OWNER ISOLATION): the LAUNCH-TIME
		 * OWNER SESSION ID of the job (`CommandJob.ownerSessionId`).
		 *
		 * The per-job terminal projection the host maintains is
		 * CONTROLLER-LEVEL and session-LESS, so a containment
		 * failure recorded for a job owned by a PREVIOUS session
		 * would otherwise be indistinguishable from one owned by
		 * the active session. The owner id is the real
		 * job-owner identity and lets the host scope the
		 * projection by owner.
		 *
		 * Captured at LAUNCH time (not terminal time) so the
		 * owner reflects the session that launched the job even
		 * if the active session has since changed. Pass-through
		 * only.
		 */
		ownerSessionId?: string,
	) => void
	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: optional
	 * callback invoked when the host-owned `CommandJobManager`
	 * surfaces a structured ClineMM runtime error incident. Wired by
	 * the SdkController to `TaskTelemetryTracker.recordRuntimeError`
	 * so the cumulative counter is projected onto the
	 * `TaskHeaderTelemetryStrip.runtimeErrorCount` wire field.
	 *
	 * Pass-through only — the session host does not transform or
	 * interpret the incident. The SdkController keeps the
	 * `recordRuntimeError` call site centralized (and testable) by
	 * passing a closure that delegates directly to the tracker.
	 */
	onRuntimeError?: (incident: RuntimeErrorIncident) => void
	/**
	 * ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
	 *
	 * Optional CommandJob lifecycle telemetry sink. Pass-through
	 * only — the session host forwards every event to the host
	 * sink as-is. The SdkController typically wires this to a
	 * closure that updates the `TaskTelemetryTracker` and re-posts
	 * state to the webview. When omitted (Hub/Remote), the manager
	 * silently drops events — preserving the pre-ACT zero-overhead
	 * default.
	 */
	onCommandJobLifecycle?: (event: CommandJobLifecycleEvent) => void
	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Custom `submit_and_exit` executor. When supplied, the host provides
	 * its own submit executor (typically created via `createVscodeSubmitExecutor`
	 * from `./vscode-submit-executor`, which is the canonical PASSIVE
	 * implementation). When omitted, the SDK's runtime cannot register
	 * `submit_and_exit` even if `enableSubmitAndExit` is true on the
	 * session config, because the runtime requires an executor for the
	 * tool registration predicate at definitions.ts:1148.
	 *
	 * The host opts in to completion authority by providing this executor
	 * AND by having `buildSessionConfig` set `enableSubmitAndExit: true`
	 * on `CoreSessionConfig`. The runtime registers the tool iff both
	 * signals are present.
	 */
	submitExecutor?: ToolExecutors["submit"]
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * opt-in notify-on-terminal coordinator. Pass-through only;
	 * the session host does NOT own notification state. When
	 * supplied, the run_commands tool wires the coordinator into
	 * its background handoff so opt-in wake prompts reach the
	 * PendingPrompts queue. When omitted, the coordinator is
	 * undefined and the tool behaves identically to the pre-ACT
	 * path (notify=false default produces zero state delta).
	 */
	backgroundNotifyCoordinator?: import("./background-notify-coordinator").BackgroundNotifyCoordinator
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * resolve the active (sessionId, taskId) at marker
	 * registration time. The session host calls this from the
	 * host-supplied resolver; it never invents one. When the
	 * resolver returns undefined, the coordinator treats the
	 * terminal event as owner_absent and discards (N9
	 * containment_failed + N4 lifetime guard).
	 */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * The CURRENT execution epoch.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the consolidated Flight
	 * Recorder scopes a record to the execution epoch it was observed in,
	 * and the evidence inventory SELECTS a record by that epoch. The
	 * shadow receipt therefore needs the same epoch the production
	 * records use, so it is read from the SAME authority the runtime
	 * already owns — no second epoch counter is introduced.
	 *
	 * When it is ABSENT, the shadow receipt is still published to the
	 * in-process ring, but it is NOT published into the epoch-scoped
	 * Flight Recorder, because it could not be attributed truthfully.
	 */
	currentEpoch?: () => number | undefined
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 *
	 * Per-turn ownership-recording hook consulted at the same
	 * seam as `backgroundNotifyCoordinator` /
	 * `resolveActiveOwner`. The session host does NOT own
	 * MessageTranslatorState — that state lives on
	 * `SdkController` — so this hook is a thin pass-through to
	 * the host. Production code wires it to
	 * `this.messageTranslatorState.recordLaunchedBackgroundJob(jobId)`
	 * in the SdkController.
	 *
	 * OPTIONAL: when omitted, the tool falls back to the
	 * fire-and-forget path with zero state delta (mirroring
	 * `backgroundNotifyCoordinator` / `resolveActiveOwner`).
	 */
	recordLaunchedBackgroundJob?: (jobId: string) => void
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W3) — THE HOST-ESTABLISHED WORKSPACE
	 * TRUST STATE of this activation.
	 *
	 * Verification executes CODE, so an operator-authorized alternate pack is
	 * reachable only when the HOST establishes that this window may execute
	 * verification at all. An absent, throwing or `undefined` answer is NOT
	 * assumed: it is treated exactly like an untrusted workspace, so the absence
	 * of a trust decision can never authorize execution.
	 *
	 * It is an INJECTED READ, not a new authority: the host already owns
	 * `vscode.workspace.isTrusted`, and this option is how that incumbent fact
	 * reaches the session-start composition. The built-in ClineMM composition is
	 * deliberately NOT gated by it, because that is the incumbent behaviour this
	 * ACT must conserve.
	 */
	resolveWorkspaceTrust?: () => boolean | undefined
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F15) — narrow EDITOR TRANSPORT seam forwarded to
	 * `createVscodeExtraTools` (`codeIntelligenceEditorModule`) for the read-only
	 * `code_intelligence` adapter. Absent in production (the adapter lazily
	 * `require("vscode")`s the real editor transport); supplied by an isolated
	 * qualification fixture with a deterministic editor double. It substitutes
	 * ONLY URI/Position/document/command transport — never read policy, trust,
	 * workspace root or authority, which remain independently supplied.
	 */
	codeIntelligenceEditorModule?: import("./code-intelligence-vscode-host").VscodeCodeIntelligenceModule
}

/**
 * Host-only shape returned by `VscodeSessionHost.readHostFacts`. Lives
 * here, NOT in `@cline/core` -- keeping the temporary diagnostic out of
 * the shared execution contract.
 */
export interface HostOwnershipHostFacts {
	readonly lastInteractiveTurnFinishReason?: import("@cline/shared").AgentFinishReason
	readonly sessionStatus?: string
	readonly pendingPromptCount?: number
	readonly drainingPendingPrompts?: boolean
	readonly agentCanStartRun?: boolean
}

export class VscodeSessionHost implements SdkSessionHost {
	readonly runtimeAddress: string | undefined
	private readonly inner: ClineCore
	/**
	 * Host-owned command-job manager. Created once per VscodeSessionHost
	 * instance and reused across session rebuilds (so an in-flight job
	 * is still observable after the tool set is rebuilt for a mode
	 * change). Disposed when this host is disposed — see dispose().
	 */
	private readonly commandJobManager: CommandJobManager

	private readonly prepareStartSessionInput: (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>
	private readonly gitTelemetry: VscodeGitTelemetryManager
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the shadow
	 * installation this host OWNS.
	 *
	 * The compaction shadow is installed per session, inside
	 * `prepareStartSessionInput`. The predecessor kept the installation in a
	 * local variable, so nothing ever released it: the evaluator children
	 * it owns outlived the session that created them.
	 *
	 * The holder is shared with the session-start closure, so the host can
	 * release the CURRENT installation when a new session replaces it and
	 * when the host itself is torn down.
	 */
	private readonly shadowInstallation: { current?: HepCompactionShadowInstallation }
	/**
	 * ACT-CLINEMM-ALS-04-C2 (F08): the host-OBJECT-owned incumbent read authority
	 * for the read-only `code_intelligence` route. Bound to the session cwd and
	 * revoked (disposed) when the session is replaced or this host is disposed.
	 */
	private readonly codeIntelligenceAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number }
	/**
	 * ACT-CLINEMM-AA-05-02-C1: the host-OBJECT-owned incumbent read authority
	 * for the bounded typed `scoped_integrity_verify` route. Bound to the session
	 * cwd and revoked (disposed) when the session is replaced or this host is
	 * disposed.
	 */
	private readonly scopedIntegrityAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number }
	/**
	 * ACT-CLINEMM-AA-05-21: the host-OBJECT-owned incumbent read authority for
	 * the bounded read-only repository inspection tools. Bound to the session
	 * cwd and revoked (disposed) when the session is replaced or this host is
	 * disposed.
	 */
	private readonly repositoryInspectionAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number }
	/**
	 * ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01: the
	 * HOST-OWNED trusted toolchain observation provider. Created on session
	 * initialization and DISPOSED on session replacement / host dispose, so a
	 * superseded session's observation can never be reused by its successor.
	 */
	private readonly toolchainReadinessProvider: { current?: HostToolchainReadinessObservationProvider; token: number }
	/**
	 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01: the
	 * OPERATOR-TRIGGERED verification producer for THIS session. Bound to the
	 * SAME host-owned provider and the SAME execution-context labels the
	 * AA-05-24 consumer resolves. It runs ONLY from the operator action, never
	 * on activation, failure or a read/status path.
	 */
	private readonly toolchainVerificationProducer: {
		current?: ToolchainVerificationProducer
		token: number
		/**
		 * The workspace root the CURRENT session was resolved for. The operator
		 * action mints its authorization context from THIS root, the same one the
		 * producer resolves its own context from, so a matching context can
		 * support a positive status and a mismatched one is refused.
		 */
		workspaceRoot?: string
	}
	/**
	 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1-C2 (W1/F03):
	 * the host-wired background notify coordinator. Held so the incumbent
	 * ABORT lifecycle can release this session's deferred canonical
	 * observations (an aborted turn never commits the result it observed).
	 */
	private readonly backgroundNotifyCoordinator?: import("./background-notify-coordinator").BackgroundNotifyCoordinator

	private constructor(
		inner: ClineCore,
		commandJobManager: CommandJobManager,
		prepareStartSessionInput: (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>,
		options: VscodeSessionHostOptions,
		shadowInstallation: { current?: HepCompactionShadowInstallation },
		codeIntelligenceAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number },
		scopedIntegrityAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number },
		repositoryInspectionAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number },
		toolchainReadinessProvider: { current?: HostToolchainReadinessObservationProvider; token: number },
		toolchainVerificationProducer: {
			current?: ToolchainVerificationProducer
			token: number
			workspaceRoot?: string
		},
	) {
		this.inner = inner
		this.commandJobManager = commandJobManager
		this.runtimeAddress = inner.runtimeAddress
		this.prepareStartSessionInput = prepareStartSessionInput
		this.gitTelemetry = new VscodeGitTelemetryManager(options.telemetry)
		this.shadowInstallation = shadowInstallation
		this.codeIntelligenceAuthority = codeIntelligenceAuthority
		this.scopedIntegrityAuthority = scopedIntegrityAuthority
		this.repositoryInspectionAuthority = repositoryInspectionAuthority
		this.toolchainReadinessProvider = toolchainReadinessProvider
		this.toolchainVerificationProducer = toolchainVerificationProducer
		this.backgroundNotifyCoordinator = options.backgroundNotifyCoordinator
	}
	updateSessionModel?(sessionId: string, modelId: string): Promise<void> {
		return this.inner.updateSessionModel(sessionId, modelId)
	}

	static async create(options: VscodeSessionHostOptions): Promise<VscodeSessionHost> {
		// Build tool executor capabilities from options — only include keys that are provided.
		// When a terminal manager is available, suppress the SDK's built-in run_commands
		// tool by setting bash to undefined. Our custom run_commands (provided via
		// extraTools) replaces it with foreground/background terminal support.
		// ACT-CLINEMM-TDI-01-C3 (R-C2-02): ONE AUTHORITATIVE RECEIVING BINDING.
		//
		// The host resolves the operator's trusted selection ONCE per host
		// instance and keeps that single provider for the whole session. It is
		// the ONLY source of the admitted executable projection:
		//
		//   - the managed receiving route (`CommandJobManager`) consumes it;
		//   - the fixed verification + readiness route derives its effective
		//     execution environment from the SAME resolution, instead of a
		//     separately minted `default-ambient` label that the configured
		//     receiving identity could never match.
		//
		// An ABSENT selection is the intentional legacy ambient lane and
		// preserves the incumbent behaviour exactly.
		const hostToolchainBindingProvider =
			options.trustedToolchainSelection !== undefined
				? createHostToolchainBindingProvider(options.trustedToolchainSelection)
				: undefined
		const commandJobManager = new CommandJobManager({
			// ACT-CLINEMM-SAFE-YOLO-WORKSPACE-WRITE01: thread the active
			// workspace roots from the hostbridge into the Seatbelt
			// writableRoots. The safety filter rejects $HOME, HOME's
			// parent, and "/" so a user who opens a too-broad folder
			// does NOT silently grant write authority over personal
			// data. The empty-window back-compat path (no open folder)
			// passes through with [] which yields the prior
			// "everything writable except /dev/null = nothing"
			// contract — no silent widening on the empty-window edge.
			experimentalSandboxWorkspaceRoots: await resolveActiveWorkspaceRootsForSandbox(),
			// ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
			// when the host wires a state-driven snapshot source, the
			// production runtime capability selects from persisted
			// Settings values. When the host does not (test paths), the
			// builder's env-only fallback runs unchanged.
			safeYoloCapabilitySource: options.safeYoloCapabilitySource,
			// ACT-CLINEMM-TDI-01: the HOST-OWNED TOOLCHAIN DEPENDENCY BINDING.
			//
			// The composition root is the ONLY place that decides whether the
			// ordinary admitted command launch is bound to a trusted pinned
			// toolchain. When the host supplies a trusted selection, the manager
			// resolves it once and delivers the projection to the child; when it
			// does not, the incumbent ambient-lookup behaviour is preserved and no
			// pinned DI is claimed.
			...(hostToolchainBindingProvider !== undefined
				? {
						toolchainBindingProvider: hostToolchainBindingProvider,
					}
				: {}),
			// ACT-CLINEMM-HOST-HELPER-OWNED-PGID-TERMINATION01:
			// Wire the live EPERM-only fallback. When the env var
			// `CLINEMM_HOST_HELPER_SOCKET` is set (the per-user
			// LaunchAgent `io.clinemm.host-helper` exports its
			// AF_UNIX socket there), the manager can escalate a
			// direct-kill EPERM into a helper-owned terminate. When
			// the env var is unset (non-mac, helper not installed),
			// the adapter returns `undefined` and the manager runs
			// the pre-ACT direct-kill-only path.
			helperOwnedPgidProvider: resolveLiveHelperOwnedPgidProvider(),
			// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
			// thread the host-supplied runtime-error sink through
			// to the CommandJobManager. The SdkController wires this
			// to `TaskTelemetryTracker.recordRuntimeError` so
			// structured EPERM (and any future incident class the
			// manager surfaces) flows through the canonical
			// task-scoped counter. When the host does not supply a
			// sink (Hub/Remote, tests), the manager silently drops
			// incidents — preserving the pre-ACT behavior.
			onRuntimeError: options.onRuntimeError,
			// ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
			// wire the lifecycle telemetry sink. The sink observes
			// the eight lifecycle events (§7) and forwards a live
			// ownership gauge to the host-owned TaskTelemetryTracker
			// (and ultimately the webview `⎇ N` glyph). The sink is
			// `undefined` when the host doesn't supply a tracker (e.g.
			// Hub/Remote), preserving the pre-ACT zero-overhead
			// default.
			onCommandJobLifecycle: options.onCommandJobLifecycle,
		})
		const toolExecutors: Partial<ToolExecutors> = {}
		if (options.askQuestion) {
			toolExecutors.askQuestion = options.askQuestion
		}
		if (options.editorExecutor) {
			toolExecutors.editor = options.editorExecutor
		}
		if (options.applyPatchExecutor) {
			toolExecutors.applyPatch = options.applyPatchExecutor
		}
		if (options.readFileExecutor) {
			toolExecutors.readFile = options.readFileExecutor
		}
		if (options.getTerminalManager) {
			// Setting bash to undefined suppresses the SDK's createShellTool():
			// createDefaultTools() checks `enableBash && executors.bash` — falsy
			// bash means no built-in run_commands tool is created.
			;(toolExecutors as Record<string, unknown>).bash = undefined
		}
		// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
		// Always populate `submit` so the runtime can register
		// `submit_and_exit` iff `CoreSessionConfig.enableSubmitAndExit`
		// is true on the session config (set by `buildSessionConfig`).
		// The default is the canonical PASSIVE `createVscodeSubmitExecutor`,
		// which only acknowledges the submitted summary and never mutates
		// task state, emits messages, or posts to the webview. The runtime
		// gates `submit_and_exit` registration on `enableSubmitAndExit`
		// at `definitions.ts:1148`, so an unused submit executor is
		// harmless when the capability is OFF.
		toolExecutors.submit = options.submitExecutor ?? createVscodeSubmitExecutor()

		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
		// holder that gives the host OWNERSHIP of the compaction shadow.
		//
		// The shadow is installed per session, inside the session-start
		// closure below. Without a holder the installation was a local
		// variable, so nothing ever released it and its evaluator children
		// outlived the session that created them.
		const shadowInstallation: { current?: HepCompactionShadowInstallation } = {}
		// ACT-CLINEMM-ALS-04-C2 (F08): holder for the session-bound incumbent read
		// authority (replaced + revoked on session replacement / host dispose).
		const codeIntelligenceAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number } = { token: 0 }
		// ACT-CLINEMM-AA-05-02-C1: holder for the bounded typed integrity
		// capability's incumbent session read authority (same revocation
		// lifecycle: replaced + disposed on session replacement / host dispose).
		const scopedIntegrityAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number } = { token: 0 }
		// ACT-CLINEMM-AA-05-21: holder for the bounded read-only repository
		// inspection tools' incumbent session read authority (same revocation
		// lifecycle: replaced + disposed on session replacement / host dispose).
		const repositoryInspectionAuthority: { current?: SessionCodeIntelligenceReadAuthority; token: number } = { token: 0 }
		// ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01:
		// holder for the host-owned trusted toolchain observation provider (same
		// revocation lifecycle: replaced + disposed on session replacement / host
		// dispose).
		const toolchainReadinessProvider: { current?: HostToolchainReadinessObservationProvider; token: number } = { token: 0 }
		// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01:
		// holder for the OPERATOR-TRIGGERED verification producer (same
		// revocation lifecycle: replaced + disposed on session replacement /
		// host dispose).
		const toolchainVerificationProducer: {
			current?: ToolchainVerificationProducer
			token: number
			workspaceRoot?: string
		} = { token: 0 }

		// ACT-CLINEMM-SDT-02-C2-C1-C1 (R1): the host-owned approval-grant store
		// bridging the INCUMBENT per-invocation approval decision to the native
		// formatter route. Bound to the runtime `toolCallId` + exact path,
		// fail-closed, bounded and per host instance.
		const formatterApprovalGrants = new NativeFormatterApprovalGrantStore()

		// Both start and checkpoint restore use the same input preparation.
		const prepareStartSessionInput = async (input: ClineCoreStartInput): Promise<ClineCoreStartInput> => {
			await options.beforeStartSession?.()
			// Read only after the readiness gate: it may have atomically replaced
			// the integration that must be captured by this session.
			const remoteConfigIntegration = options.getRemoteConfigIntegration?.()
			const inputWithRemoteConfig = remoteConfigIntegration
				? await remoteConfigIntegration.applyToStartSessionInput(input)
				: input
			const requestedTerminalExecutionMode = StateManager.get().getGlobalStateKey("vscodeTerminalExecutionMode")
			// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5 (HALT correction).
			// Forward the canonical sessionId (set upstream by
			// `sdk-task-start-coordinator.ts:148 createSessionId()` and threaded
			// through `SdkController` into `ClineCore.startSession(input.config)`)
			// into `createVscodeExtraTools` so the `McpHubToolProvider` is
			// constructed with a non-undefined `sessionId` and routes every
			// `listTools` / `callTool` through `McpHub.ensureSessionConnection`.
			// Without this seam the new option exists but the actual session-start
			// caller does not supply it, leaving deferred session-bound MCP servers
			// undiscoverable to the model.
			//
			// Trim whitespace defensively — the upstream sessionId is canonical,
			// but a stray whitespace from an older session payload would silently
			// collapse to the static fallback path. Empty string falls through.
			const sessionIdForMcp = inputWithRemoteConfig.config.sessionId?.trim()
			// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01).
			//
			// Supply the AUTHORITATIVE eligibility predicate to the loop
			// adjudicator. Without this the core-side repair is inert: absent
			// authority must never produce an exemption (I11), so the runtime
			// would keep the incumbent behavior and the incident would persist.
			//
			// The predicate is authority-derived, not syntactic. The tool-name
			// check is NECESSARY but never SUFFICIENT — every real predicate is
			// answered by `CommandJobManager`, which owns job identity, the
			// launch-time owner, the observable lifecycle state and the
			// deadline. An unknown / evicted / terminal / foreign-owned /
			// past-deadline job fails closed.
			//
			// This grants loop-treatment ONLY. It does not extend any deadline
			// or budget, and it does not replace execution-time validation
			// inside `command_status`.
			//
			// The predicate itself lives in `observation-eligibility.ts`
			// (production-owned, single source of truth). It is extracted
			// there so that the connected composition witness can exercise
			// the REAL host predicate instead of a re-implementation, while
			// the semantics stay exactly as documented above.
			const aol01ObservationEligibility = createAuthorizedBoundedObservationEligibility({
				commandJobManager,
				sessionId: sessionIdForMcp,
			})
			// ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01 (W2/A1):
			// attach the work ledger at the AUTHORITATIVE identity boundary —
			// after the runtime allocated the session id, before autonomous
			// execution starts, and before the tool set is built (the tool is
			// only registered for a session that owns a binding). A new task has
			// no id when `buildSessionConfig` runs, so this is the first point at
			// which a ledger can legally be bound to it.
			// ACT-CLINEMM-PAG-01: COMMON LOCAL FRESH HOST-START BOUNDARY.
			//
			// The primary ingress already refused a rejected fresh prompt before
			// any lifecycle effect. This boundary is the SECOND enforcement of
			// the SAME authority: a fresh local start that reaches TWL attach
			// through an alternate route cannot bypass the policy. The bound
			// occurrence decision is consumed ONCE for this exact prompt; a
			// stale or substituted binding does not transfer its verdict (the
			// same Elm authority is consulted on the exact bytes). Restore,
			// resume and prompt-less (initialMessages) starts are
			// `not_applicable` — their lifecycles are never reclassified.
			//
			// Refusal happens BEFORE `attachTaskWorkLedgerForStartedSession`, so
			// no TWL initialization, decomposition or verification-child
			// injection can occur for a refused prompt.
			const pagBoundaryPrompt =
				inputWithRemoteConfig.initialMessages === undefined && inputWithRemoteConfig.sessionMetadata === undefined
					? inputWithRemoteConfig.prompt
					: undefined
			const pagBoundary = await consumePromptWorkScopeAdmissionForHostStart({
				sessionId: sessionIdForMcp,
				prompt: pagBoundaryPrompt,
			})
			if (pagBoundary.kind === "refuse") {
				// A refusal at the boundary must be explicit; do not silently
				// continue into TWL admission.
				throw new Error(`Prompt admission refused at host start: ${pagBoundary.reason}`)
			}
			if (sessionIdForMcp) {
				const currentMode = StateManager.get().getGlobalSettingsKey("mode")
				// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01,
				// W4) and its MANDATORY OPERATOR AMENDMENT A1 (LQRA-01-C1):
				// THE COMPOSED LOCAL QUALIFICATION ACTIVATION.
				//
				// This is the ONE production attach caller. Amendment A1 explicitly
				// authorizes DEFAULT activation in the dogfood profile, so this is no
				// longer an operator-selection-only seam: the composition below
				// commits the TASK REQUIREMENT and binds the AUTHORIZED CHECK
				// together, from the incumbent policy switches and the incumbent
				// dogfood feature profile (QAS-01 separates capability, selection and
				// requirement, so enabling only the check selector would be
				// insufficient).
				//
				// Eligible-task + repository applicability are HOST decisions:
				// `engineeringTaskEligible` is the effective ledger carrier for THIS
				// session (EQI-03: the ledger is the only carrier a qualification
				// requirement can live in), and applicability comes from the actual
				// workspace through the host-owned check catalog. Nothing here reads a
				// model turn, and no environment variable has to be set for an
				// ordinary dogfood launch.
				// ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01,
				// W2): THE MODEL-INDEPENDENT QUALIFIED DOGFOOD SCOPE.
				//
				// The decision is composed from HOST data only — the launcher-owned
				// runtime profile and the ACTUAL workspace's host-owned engineering
				// artifacts — so it carries no provider and no model identity.
				//
				// It must be supplied HERE as well as at the task-start coordinator,
				// because the coordinator binds the activation decision first and
				// `resolveSessionExecutionPolicy` CONSERVES an established binding.
				// Composing the scope at only one seam would leave the production
				// path consuming the coordinator's carrier-less decision and the
				// repair would be inert.
				const dogfoodEngineeringScope = resolveDogfoodEngineeringScope({
					workspaceRoots: inputWithRemoteConfig.config.cwd ? [inputWithRemoteConfig.config.cwd] : undefined,
				})
				const sessionExecutionPolicy = resolveSessionExecutionPolicy(sessionIdForMcp, {
					providerId: inputWithRemoteConfig.config.providerId,
					modelId: inputWithRemoteConfig.config.modelId,
					dogfoodEngineeringScope: dogfoodEngineeringScope.eligible,
				})
				// ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TASK APPLICABILITY DECISION.
				//
				// THE DEFECT THIS REPLACES (R01, P0). This call site passed
				// `engineeringTaskEligible: sessionExecutionPolicy.taskWorkLedger.enabled`
				// — the LEDGER CARRIER, i.e. a POLICY CAPABILITY — so "the ledger is
				// switched on" was consumed as "THIS task owes engineering evidence".
				// Because a dogfood launch enables the carrier for every model identity
				// it configures, every ordinary conversational task was provisioned a
				// MANDATORY engineering obligation.
				//
				// The carrier is not task authority. The decision below is bound ONCE at
				// this authoritative identity boundary — before any obligation can be
				// committed — from the operator's own per-task scope choice or a trusted
				// host engineering task authorization, and it is CONSERVED for the rest
				// of this task occurrence (first binding wins, so a re-attach/restore
				// cannot re-decide it). ONE decision feeds BOTH the local singular
				// composition and the product singular/plural compositions, so they can
				// never disagree again.
				const taskApplicability = bindTaskApplicability(
					sessionIdForMcp,
					peekTaskApplicability(sessionIdForMcp) ?? resolveTaskApplicabilityForOccurrence(sessionIdForMcp),
				)
				const localQualificationActivation = resolveLocalQualificationActivation({
					workspaceRoots: inputWithRemoteConfig.config.cwd ? [inputWithRemoteConfig.config.cwd] : undefined,
					engineeringTaskEligible: isEngineeringTaskApplicability(taskApplicability),
					taskApplicability,
				})
				// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1
				// (DEV-04-C1-A1, W2, F2) — THE LAST PRODUCT INGRESS.
				//
				// `executableObligation` was implemented on the host-owned attach
				// API but supplied only by test harnesses, so a normal product
				// session could never authorize the obligation. This caller is the
				// REAL session-creation boundary, and the composition below is the
				// one operator-authorized producer of that input: the operator's
				// explicit `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` mandate plus the
				// closed host check catalog. Without an explicit mandate the spec
				// is absent and every incumbent behaviour is preserved exactly.
				// ACT-CLINEMM-DEV-02B-02 (W3.2/W4) — THE PLURAL CAPABILITY-SET
				// COMPOSITION at the REAL session-creation boundary.
				//
				// It is the successor of the singular call above, not a second
				// parallel ingress: with NO explicit capability selection it
				// delegates to the singular composition, so every established
				// configuration (operator mandate, VEDD-01 dogfood default, no
				// mandate at all, inapplicable repository) resolves EXACTLY the
				// same decision and the same provenance as before. Only an
				// operator's explicit capability SET reaches the plural branch,
				// and every member of it still goes through the incumbent
				// `admitProductExecutableObligation` and the incumbent plural
				// attach ingress (`executableObligations`).
				// ACT-CLINEMM-VP-03 (W3) — THE OPERATOR-AUTHORIZED ALTERNATE PACK.
				//
				// This IS the ordinary session-creation boundary: the independent
				// project does not get a second, test-only startup path. The operator's
				// own authorization store is resolved HERE, against the ACTUAL
				// workspace, and its composed catalog is handed to the SAME plural
				// composition the built-in catalog uses.
				//
				// `absent` (no store, or an authorization scoped to another workspace)
				// leaves every incumbent composition byte-identical, so a legacy
				// ClineMM caller is unaffected. A store this activation MATCHED but
				// that cannot be admitted is an explicit non-success: silently falling
				// back to the built-in catalog would treat a REJECTED authorization as
				// if the operator had never acted.
				// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W2.1) — TWO ROOT POPULATIONS,
				// TWO DIFFERENT QUESTIONS.
				//
				// THE DEFECT. The predecessor passed `[config.cwd]` as though it were
				// the whole workspace population. That one array then answered two
				// unrelated questions:
				//
				//   WORKSPACE_SECURITY_ROOTS  — which folders are repository content,
				//                               i.e. the containment boundary an
				//                               operator store must be OUTSIDE of.
				//   VERIFICATION_SUBJECT_ROOT — which repository's predicates are
				//                               authorized, hashed and executed.
				//
				// With one root in a two-folder window, an authorization store
				// committed in the OTHER folder was treated as operator-owned, and an
				// authorization scoped to that other folder could be read while this
				// session executed in a repository the operator never approved.
				//
				// THEY ARE NOT INTERCHANGEABLE, AND THE SUBJECT IS NOT WIDENED: the
				// security population answers CONTAINMENT ONLY, while applicability,
				// oracle hashing, policy hashing and the execution cwd stay bound to the
				// SUBJECT root. The population comes from the incumbent workspace-root
				// authority (`resolveCompleteWorkspaceRootPopulation` over
				// `HostProvider.workspace.getWorkspacePaths`), not a second registry.
				const verificationSubjectRoot = inputWithRemoteConfig.config.cwd
				const verificationSubjectRoots = verificationSubjectRoot ? [verificationSubjectRoot] : undefined
				// ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W0/W1) — AN UNESTABLISHED
				// POPULATION IS NOT AN EMPTY ONE.
				//
				// The predecessor read `resolveCompleteWorkspaceRootPopulation()` as an
				// array and fell back to the subject whenever it was empty. That fallback
				// cannot distinguish an ESTABLISHED EMPTY population from an unavailable
				// or failed workspace-root discovery, and in the latter case it silently
				// replaces the complete containment boundary with the folder being
				// verified: a trust decision committed in ANOTHER open folder is then read
				// as operator-owned and its pack is authorized against a repository the
				// operator never approved.
				//
				// The population is now discriminated. `unestablished` is ABSENCE OF
				// CONTAINMENT EVIDENCE, so the EXTERNAL pack authority is withheld (the
				// resolver refuses a store it cannot place outside every root) while the
				// incumbent BUILT-IN composition — and every legacy no-pack activation —
				// is conserved exactly.
				const completeWorkspaceRootPopulation = await resolveCompleteWorkspaceRootPopulation()
				const securityRootPopulationEstablished = completeWorkspaceRootPopulation.kind === "established"
				const workspaceSecurityRoots =
					completeWorkspaceRootPopulation.kind === "established" && completeWorkspaceRootPopulation.roots.length > 0
						? completeWorkspaceRootPopulation.roots
						: verificationSubjectRoots
				// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W3) — OPERATOR AUTHORIZATION IS
				// NECESSARY BUT INSUFFICIENT IN A RESTRICTED WORKSPACE.
				//
				// Verification executes CODE, and the incumbent trust contract decides
				// whether this window may do that at all. The ALTERNATE pack authority
				// this caller introduces is therefore reachable ONLY when the host has
				// ESTABLISHED trust. An unresolved trust answer is never assumed: it is
				// treated exactly like an untrusted workspace, so absence of an answer
				// can never authorize execution.
				//
				// The BUILT-IN composition below is deliberately NOT gated: it is the
				// incumbent behaviour this ACT must conserve (W5), and this gate exists
				// to stop an EXTERNAL authorization from widening it.
				const workspaceTrusted = options.resolveWorkspaceTrust?.() === true
				const operatorAuthorizedPack = resolveOperatorAuthorizedVerificationPack({
					workspaceRoots: verificationSubjectRoots,
					securityRoots: workspaceSecurityRoots,
					// The external authority is withheld when containment cannot be
					// decided: `unestablished` is not an empty workspace.
					securityRootPopulationEstablished,
				})
				assertOperatorAuthorizedPackProvisioning(operatorAuthorizedPack)
				// A pack the operator AUTHORIZED but the trust contract forbids EXECUTING.
				//
				// The authorization is read (a read is not an execution), so the session
				// knows the operator required verification. What it must not do is ADMIT
				// the executable obligations, because admission is what makes verification
				// run — and it must not silently downgrade the qualification contract
				// either, or an untrusted window would authorise qualified completion with
				// no verification at all (the weaker contract W4.4 forbids). The truthful
				// composition is therefore: NO admitted obligations, the operator's
				// REQUIREMENT still committed, and no task-level contract. Completion is
				// then unqualified, and every non-executing capability is preserved.
				const alternatePackAuthorized = operatorAuthorizedPack.kind === "authorized"
				const executionProhibitedByTrust = alternatePackAuthorized && !workspaceTrusted
				const executableObligationsActivation: TWLProductExecutableObligationsDecision = executionProhibitedByTrust
					? {
							specs: [],
							source: "workspace_trust_unavailable",
							detail: "the operator authorized this verification pack, but this workspace is not trusted, so no executable obligation may be admitted and no task-level contract may be declared",
						}
					: resolveProductExecutableObligationsActivation({
							workspaceRoots: verificationSubjectRoots,
							// ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE SAME BOUND DECISION THE
							// LOCAL SINGULAR COMPOSITION CONSUMED. Neither the singular nor the
							// plural composition consulted any task decision before this repair,
							// which is why a non-engineering task was provisioned
							// `profile_default_catalog_check` / `profile_default_capability_set`.
							// An alternate authorized pack is NOT a bypass either: it receives the
							// same decision, and an explicit operator mandate it must honour is
							// conserved as a truthful conflict rather than waived by task scope.
							taskApplicability,
							...(operatorAuthorizedPack.kind === "authorized" ? { catalog: operatorAuthorizedPack.catalog } : {}),
							// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE APPROVED
							// IDENTITIES TRAVEL WITH THE CATALOG.
							//
							// The resolver established the operator's approval of the
							// definition digests, the oracle bytes and the complete policy
							// closure. Passing only `catalog` discarded them at the
							// handoff, so admission re-hashed the LIVE working copy and an
							// oracle edited after approval was authorized under its own new
							// digest. The same population now reaches the specification and
							// the admission decision, which compares current bytes with the
							// APPROVED bytes and refuses a mismatch.
							...(operatorAuthorizedPack.kind === "authorized"
								? { approvedPredicateIdentities: operatorAuthorizedPack.predicateIdentities }
								: {}),
						})
				// THE TASK-LEVEL REQUIREMENT OF AN ALTERNATE AUTHORIZED PACK.
				//
				// The built-in composition decides ITS requirement over the ClineMM
				// catalog, where an alternate pack's identities do not exist, and its
				// project-specific dogfood default must never be inherited implicitly
				// by an independent project. For an alternate pack the requirement is
				// therefore the OPERATOR's own explicit mandate, and nothing else.
				const alternatePackRequirement =
					operatorAuthorizedPack.kind === "authorized" &&
					readExecutableQualificationEnvironmentOverride(process.env) === true
						? TWL_QUALIFICATION_EXECUTABLE_REQUIRED
						: undefined
				//
				// Omitting the obligation input is only lawful when NO obligation
				// is required: no explicit mandate, or a repository the closed
				// catalog does not apply to. When mandatory authorization IS in
				// force and the repository IS applicable but the oracle, the
				// execution route or the trusted selection cannot be established,
				// the obligation was AUTHORIZED and its provisioning FAILED —
				// attaching without it would downgrade mandatory work into no
				// work. That is a refusal, not an absence.
				assertProductExecutableObligationsProvisioning(executableObligationsActivation)
				// SINGULAR COMPATIBILITY: exactly one authorized capability keeps
				// the incumbent singular input (its record name, commit shape and
				// restoration decision are unchanged). Two or more use the plural
				// set. Supplying BOTH is refused by the attach seam, so the two
				// representations are never mixed.
				const authorizedExecutableSpecs = executableObligationsActivation.specs
				// ACT-CLINEMM-VP-02-C1 (W3) — THE TASK-LEVEL CONTRACT OF THE SELECTED
				// CAPABILITY SET IS THE SAME CONTRACT, FROM THE SAME SELECTION.
				//
				// The incumbent local activation keeps precedence, so every existing
				// composition is unchanged. Only a composition that produced no
				// incumbent contract (an injected independent catalog) can supply one
				// here, and it is still the incumbent contract shape declared by the
				// incumbent declaration over host-authorized catalog data.
				// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W4.5) — AN ALTERNATE AUTHORIZED
				// PACK MUST NOT INHERIT THE BUILT-IN SINGULAR CONTRACT.

				// THE DEFECT. The legacy precedence below prefers
				// `localQualificationActivation.contract` — which the BUILT-IN
				// composition derives from the ClineMM closed catalog over the same
				// working copy. For an ordinary ClineMM repository that is exactly
				// right. For a session whose MANDATORY SET came from an operator's
				// alternate pack it is a MISMATCH: the completion gate would execute a
				// ClineMM check that is not in the mandatory set (and, in a repository
				// that carries both, could satisfy task qualification with unrelated
				// work).
				//
				// THE RULE. The singular contract must describe the SAME authorized
				// activation as the mandatory set. So:
				//   - an ALTERNATE authorized pack supplies its OWN contract, and the
				//     built-in one is never inherited (`undefined` when the alternate
				//     composition could not declare one — which leaves completion
				//     unqualified, the truthful outcome, rather than qualified by an
				//     unrelated check);
				//   - every other caller keeps the incumbent precedence EXACTLY.
				const composedLocalQualificationContract = alternatePackAuthorized
					? executableObligationsActivation.localQualificationContract
					: (localQualificationActivation.contract ?? executableObligationsActivation.localQualificationContract)
				await attachTaskWorkLedgerForStartedSession({
					sessionId: sessionIdForMcp,
					objective: inputWithRemoteConfig.prompt ?? null,
					mode: currentMode === "plan" ? "plan" : "act",
					workspaceRoots: inputWithRemoteConfig.config.cwd ? [inputWithRemoteConfig.config.cwd] : undefined,
					// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W2): the EFFECTIVE
					// provider/model identity this started session runs under —
					// the SAME identity the session config builder resolved its
					// execution policy from. Attachment therefore consumes the
					// same effective policy (TWL enablement AND semantic
					// attestation) the factory's R2 exclusion decision used.
					providerId: inputWithRemoteConfig.config.providerId,
					modelId: inputWithRemoteConfig.config.modelId,
					// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01):
					// the runtime authority that owns this session's terminal
					// command observations. It lets a semantic attestation cite a
					// terminal command result the host has ALREADY observed,
					// instead of a filesystem artifact the model must
					// manufacture. The adapter is a thin read over the SAME
					// `commandJobManager` the run_commands tool already uses, so
					// it adds no storage and no lifecycle.
					runtimeObservations: createRuntimeObservationAuthority(commandJobManager),
					// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01
					// (EQI-03, W4): the AUTHORIZED EXECUTION AUTHORITY for the
					// qualification.
					//
					// It is the incumbent `commandJobManager` — the SAME authority
					// the `run_commands` tool uses — so the authorized predicate
					// runs through the existing execution permissions and sandbox
					// boundary rather than a new privileged executor.
					qualificationExecutor: commandJobManager,
					// LQRA-01-C1/A1: the composed qualification decision. The
					// REQUIREMENT is committed for the task only when the composition
					// established one; the local contract is bound only when the
					// composition could declare it. Omitting both preserves every
					// incumbent activation exactly.
					...(localQualificationActivation.requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED ||
					alternatePackRequirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
						? { taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED }
						: {}),
					...(composedLocalQualificationContract === undefined
						? {}
						: { localQualificationContract: composedLocalQualificationContract }),
					// DEV-04-C1-A1 / W2: THE OPERATOR-AUTHORIZED OBLIGATION INPUT.
					// Omitted when the composition produced no spec, so every
					// incumbent activation is preserved exactly. When present, the
					// attach seam commits it as MANDATORY work, refuses re-attachment
					// if the authorized oracle changed, and fails closed if the
					// obligation cannot be committed.
					//
					// ACT-CLINEMM-DEV-02B-02 (W4): exactly ONE authorized capability
					// keeps the incumbent SINGULAR input; an explicitly selected SET
					// uses the incumbent PLURAL input. The attach seam refuses a
					// request carrying both, so the two representations are never
					// mixed, and it conserves the COMPLETE set or refuses the whole
					// activation.
					...(authorizedExecutableSpecs.length === 0
						? {}
						: authorizedExecutableSpecs.length === 1
							? { executableObligation: authorizedExecutableSpecs[0] }
							: { executableObligations: authorizedExecutableSpecs }),
				})
				// ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
				// (TL01-C1, A1) — THE REFUSAL IS CONSUMED BY THE ACTUAL START
				// CALLER, NOT MERELY LOGGED.
				//
				// `attachTaskWorkLedgerForStartedSession` returns `null` both for
				// "TWL was not requested / PLAN owns no quantum" and for an
				// explicit refusal. Only the recorded attachment requirement tells
				// the two apart, and a refusal the caller ignored would let a task
				// whose qualification is KNOWN impossible to start and dispatch
				// ordinary work. So the start stops here, explicitly, before any
				// model/work round — the same shape the incumbent host-start
				// refusal uses. An admitted activation reaches this point with a
				// different (or no) requirement record and is unaffected.
				if (observeTaskWorkLedgerAdmissionRefusal(sessionIdForMcp) === TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE) {
					throw new Error(
						`Task work ledger admission refused at host start: ${TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE}`,
					)
				}
			}
			const effectiveTerminalExecutionMode = getEffectiveTerminalExecutionMode(requestedTerminalExecutionMode)
			// ACT-CLINEMM-VTK-BWA-02-C1: the DOGFOOD FEATURE PROFILE is the
			// activation authority for the bounded structured command join.
			// The join mode is wired ONLY in the admitted `backgroundExec`
			// mode (the managed-job path that owns `CommandJobManager` job
			// identities and the HOBA terminal-await machinery); the
			// `vscodeTerminal` foreground path keeps its own distinct
			// 300-second auto-proceed contract unchanged. When the profile
			// feature resolves OFF (stable profile, unset seam, or an
			// explicit operator disable) the tool keeps the incumbent
			// `"yield"` policy byte-for-byte.
			const backgroundJoinMode: "yield" | "join" = resolveStructuredCommandJoinMode(effectiveTerminalExecutionMode)
			// ACT-CLINEMM-ALS-04-C2 (F08): populate the predicate the engine
			// consumes with the REAL incumbent read authority — an initialized,
			// task-bound `.clineignore` controller for THIS session cwd. Fail
			// closed on absent/uninitialized/disposed authority; revoked when the
			// session is replaced.
			//
			// ACT-CLINEMM-ALS-04-C3 (F13/F15):
			//  - the previous authority is revoked on EVERY session replacement,
			//    INCLUDING a replacement where the capability resolves DISABLED
			//    (previously the disabled path skipped disposal, leaving the prior
			//    authority live);
			//  - a monotonically increasing token prevents a LATE initialization
			//    (a concurrent session start whose `initialize()` resolves after a
			//    newer session started, or after host disposal) from re-installing
			//    itself as the live authority; the superseded instance is disposed;
			//  - the live authority identity is supplied as the coherent revision.
			const authorityToken = codeIntelligenceAuthority.token + 1
			codeIntelligenceAuthority.token = authorityToken
			const previousAuthority = codeIntelligenceAuthority.current
			codeIntelligenceAuthority.current = undefined
			if (previousAuthority !== undefined) await previousAuthority.dispose()
			let codeIntelligenceReadAuthority: ((absolutePath: string) => boolean | "unavailable" | undefined) | undefined
			let codeIntelligenceAuthorityRevision: (() => number | undefined) | undefined
			if (resolveCodeIntelligenceEnabled()) {
				const authority = createSessionCodeIntelligenceReadAuthority(inputWithRemoteConfig.config.cwd)
				await authority.initialize()
				if (codeIntelligenceAuthority.token !== authorityToken) {
					// Superseded during async initialization: never re-install.
					await authority.dispose()
				} else {
					codeIntelligenceAuthority.current = authority
					codeIntelligenceReadAuthority = (absolutePath: string) => authority.resolveReadAuthority(absolutePath)
					codeIntelligenceAuthorityRevision = () => (authority.isLive() ? authority.identity : 0)
				}
			}
			// ACT-CLINEMM-AA-05-02-C1: the bounded typed integrity capability's
			// incumbent session read authority. Same lifecycle discipline as the
			// code-intelligence authority above: bound to the session cwd, revoked
			// (disposed) on session replacement and on host dispose, with the
			// monotonic token preventing a superseded initialization from being
			// re-installed. The host seam derives EVERY authority fact from these
			// incumbent boundaries; an absent fact fails closed.
			const scopedIntegrityToken = scopedIntegrityAuthority.token + 1
			scopedIntegrityAuthority.token = scopedIntegrityToken
			const previousScopedAuthority = scopedIntegrityAuthority.current
			scopedIntegrityAuthority.current = undefined
			if (previousScopedAuthority !== undefined) await previousScopedAuthority.dispose()
			let scopedIntegrityHost: import("./scoped-integrity-tool").ScopedIntegrityHost | undefined
			{
				const authority = createSessionCodeIntelligenceReadAuthority(inputWithRemoteConfig.config.cwd)
				await authority.initialize()
				if (scopedIntegrityAuthority.token !== scopedIntegrityToken) {
					await authority.dispose()
				} else if (authority.isLive()) {
					scopedIntegrityAuthority.current = authority
					scopedIntegrityHost = createVscodeScopedIntegrityHost({
						authority,
						workspaceRoot: inputWithRemoteConfig.config.cwd,
						resolveActiveOwner: options.resolveActiveOwner,
						resolveWorkspaceTrust: options.resolveWorkspaceTrust,
					})
				}
			}
			// ACT-CLINEMM-AA-05-21: the bounded read-only repository inspection
			// tools' incumbent session read authority. Same lifecycle discipline
			// as above: bound to the session cwd, revoked on session replacement
			// and host dispose, monotonic token preventing a superseded
			// initialization from re-installing. An absent authority fails closed.
			const repositoryInspectionToken = repositoryInspectionAuthority.token + 1
			repositoryInspectionAuthority.token = repositoryInspectionToken
			const previousRepositoryAuthority = repositoryInspectionAuthority.current
			repositoryInspectionAuthority.current = undefined
			if (previousRepositoryAuthority !== undefined) await previousRepositoryAuthority.dispose()
			let repositoryInspectionHost: import("./repository-inspection-tool").RepositoryInspectionHost | undefined
			// ACT-CLINEMM-AA-05-29-C1: the SEPARATE host-owned publication
			// capability for `capture_repository_custody`. It derives from the SAME
			// live session read authority and the SAME live session evidence-location
			// grant the TWL session host established at its own identity boundary —
			// one destination identity, never a second resolved directory. Absent
			// authority, absent grant or an unresolvable incarnation leaves it
			// `undefined`, which fails closed at the tool.
			let repositoryCustodyPublicationHost:
				| import("./repository-custody-publication").RepositoryCustodyPublicationHost
				| undefined
			{
				const authority = createSessionCodeIntelligenceReadAuthority(inputWithRemoteConfig.config.cwd)
				await authority.initialize()
				if (repositoryInspectionAuthority.token !== repositoryInspectionToken) {
					await authority.dispose()
				} else if (authority.isLive()) {
					repositoryInspectionAuthority.current = authority
					repositoryInspectionHost = createVscodeRepositoryInspectionHost({
						authority,
						workspaceRoot: inputWithRemoteConfig.config.cwd,
						resolveActiveOwner: options.resolveActiveOwner,
						resolveWorkspaceTrust: options.resolveWorkspaceTrust,
					})
					repositoryCustodyPublicationHost = createVscodeRepositoryCustodyPublicationHost({
						authority,
						resolveEvidenceLocation: () =>
							sessionIdForMcp === undefined ? undefined : getLiveTWLEvidenceLocation(sessionIdForMcp),
						resolveActiveOwner: options.resolveActiveOwner,
						resolveWorkspaceTrust: options.resolveWorkspaceTrust,
					})
				}
			}
			// ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01:
			// the HOST-OWNED trusted toolchain observation provider for THIS
			// session. Ordinary initialization ALWAYS creates it (no separate
			// opt-in for the qualified diagnostic) and binds it to this session's
			// owner identity and to the host's trusted configuration revision —
			// the SAME label the AA-05-24 consumer resolves, so a matching
			// observation can support a positive status. The previous session's
			// provider is DISPOSED here, so an observation recorded for a
			// superseded session can never be consumed by its successor.
			const toolchainProviderToken = toolchainReadinessProvider.token + 1
			toolchainReadinessProvider.token = toolchainProviderToken
			const previousToolchainProvider = toolchainReadinessProvider.current
			toolchainReadinessProvider.current = undefined
			previousToolchainProvider?.dispose()
			const toolchainObservationProvider = createHostToolchainReadinessObservationProvider({
				ownerId: sessionIdForMcp ?? "vscode-session-host",
				resolveConfigurationRevision: resolveToolchainConfigurationRevision,
			})
			toolchainReadinessProvider.current = toolchainObservationProvider
			// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01:
			// the OPERATOR-TRIGGERED verification producer for THIS session. It
			// is bound to the SAME host-owned provider and resolves the SAME
			// execution-context labels the AA-05-24 consumer uses, so a genuine
			// verified observation lands on the consumer's own request. The
			// previous session's producer is superseded here (its holder is
			// re-pointed and its token advanced), so an operation started for a
			// superseded session can never record into the successor.
			toolchainVerificationProducer.token += 1
			toolchainVerificationProducer.workspaceRoot = inputWithRemoteConfig.config.cwd
			// ACT-CLINEMM-AA-05-32-C3-C1: ONE host-owned execution-environment
			// provider for this session. The verification PRODUCER records its
			// observation against this provider's opaque binding AND the
			// ORDINARY command's readiness request resolves ITS OWN binding from
			// THE SAME provider instance, so the two sides independently state
			// the same host-owned effective-context identity instead of one
			// side carrying a binding the other can never match.
			//
			// ACT-CLINEMM-TDI-01-C3 (R-C2-02): when the operator configured a
			// trusted toolchain selection, this provider is CONFIGURED and its
			// effective environment is derived from the SAME authoritative
			// binding resolution the managed receiving route consumes — the
			// admitted executable projection. It is NOT a separately minted
			// `default-ambient` label, and an unresolvable configured binding
			// resolves to an explicit `unavailable` (fail closed, never an
			// ambient fallback). The `default-ambient` lane survives ONLY for
			// the intentional unconfigured (legacy) route.
			const toolchainExecutionEnvironmentProvider =
				hostToolchainBindingProvider !== undefined
					? createHostExecutionEnvironmentProvider({
							provenance: "configured",
							// ACT-CLINEMM-TDI-01-C4 (P0-FRESH): the FRESHNESS-AWARE
							// configured adapter. The C2 resolver revalidates the
							// CURRENT lookup at every `resolve()`, so the effective
							// environment must be re-observed on every `resolve()`
							// instead of being memoised forever. The C2 binding token
							// (`tb:<n>`) is the opaque, host-owned authoritative
							// IDENTITY the effective binding is keyed to: an unchanged
							// binding keeps a stable effective identity, a current
							// refusal returns explicit `unavailable`, and a new (or
							// recovered) binding mints a new effective identity.
							observeConfiguredEnvironment: () => {
								const resolution = hostToolchainBindingProvider.resolve()
								if (resolution.kind !== "resolved") {
									return { kind: "unavailable", reason: resolution.reason }
								}
								return {
									kind: "resolved",
									authoritativeIdentity: resolution.binding,
									env: { PATH: resolution.pathProjection.join(":") },
								}
							},
						})
					: createHostExecutionEnvironmentProvider({
							provenance: "default-ambient",
						})
			toolchainVerificationProducer.current = createToolchainVerificationProducer({
				provider: toolchainObservationProvider,
				// ACT-CLINEMM-AA-05-32-C3: the host EXPLICITLY declares that the
				// fixed check runs in the host process's own (ambient)
				// environment. Absence of a binding is not consent, so the
				// incumbent ambient behaviour is stated with its provenance
				// instead of being inherited silently.
				resolveExecutionEnvironment: toolchainExecutionEnvironmentProvider,
				// An UNDEFINED trust fact is treated by the producer exactly like an
				// untrusted workspace (fail closed), so the optional host callback is
				// forwarded as-is.
				resolveWorkspaceTrust: () => options.resolveWorkspaceTrust?.(),
				// A host with no resolved workspace root cannot state its execution
				// context: the producer fails closed (`context_unavailable`).
				resolveContext: () =>
					inputWithRemoteConfig.config.cwd === undefined
						? undefined
						: resolveToolchainVerificationContext(inputWithRemoteConfig.config.cwd),
			})
			const extraTools = await createVscodeExtraTools(options.mcpHub, {
				cwd: inputWithRemoteConfig.config.cwd,
				toolchainReadinessObservationProvider: toolchainObservationProvider,
				// ACT-CLINEMM-AA-05-32-C3-C1: the SAME host-owned provider the
				// producer recorded against, so the ordinary side can state the
				// matching effective-context binding.
				toolchainExecutionEnvironmentProvider,
				codeIntelligenceReadAuthority,
				codeIntelligenceAuthorityRevision,
				scopedIntegrityHost,
				repositoryInspectionHost,
				repositoryCustodyPublicationHost,
				getTerminalManager: options.getTerminalManager,
				vscodeTerminalExecutionMode: effectiveTerminalExecutionMode,
				backgroundJoinMode,
				foregroundCommands: options.foregroundCommands,
				// ACT-CLINEMM-UPSTREAM-SYNC-INTEGRATION01 (F27 SHARED_HOST_SAFE_YOLO_SOURCE_BINDING):
				// thread commandJobManager (which carries safeYoloCapabilitySource via line 193/209)
				// into the createVscodeExtraTools call so the runtime receives the source binding.
				// Without this, the source binding is silently dropped between VscodeSessionHost.create
				// and the run_commands tool — exactly the silent break the recon ACT predicted.
				commandJobManager,
				// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: pass-through to the
				// run_commands tool so the background state callback fires
				// when the tool returns RUNNING / reaches a terminal state.
				onBackgroundStateChange: options.onBackgroundStateChange,
				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// pass-through of the opt-in notify-on-terminal coordinator
				// + active-owner resolver. When the host does not supply
				// them, the tool falls back to the pre-ACT fire-and-forget
				// path (notify=false default is preserved).
				backgroundNotifyCoordinator: options.backgroundNotifyCoordinator,
				resolveActiveOwner: options.resolveActiveOwner,
				// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
				// pass-through of the per-turn ownership-recording hook.
				// Same optional-wiring shape as `resolveActiveOwner`.
				recordLaunchedBackgroundJob: options.recordLaunchedBackgroundJob,
				// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5 (HALT correction).
				// Wire the sessionId captured above (line 382) so the McpHubToolProvider
				// constructed inside `createVscodeExtraTools` reaches `McpHub.ensureSessionConnection`
				// for every listTools/callTool during this session.
				sessionId: sessionIdForMcp,
				// ACT-CLINEMM-ALS-04: thread the host-established editor workspace
				// trust into the extra-tools builder so the read-only
				// `code_intelligence` tool can truthfully refuse an untrusted
				// workspace. Absence stays `undefined` and is treated as untrusted.
				resolveWorkspaceTrust: options.resolveWorkspaceTrust,
				// ACT-CLINEMM-ALS-04-C3 (F15): forward the narrow editor-transport
				// seam (absent in production -> default lazy require("vscode")).
				codeIntelligenceEditorModule: options.codeIntelligenceEditorModule,
				// ACT-CLINEMM-SDT-02-C2-C1-C1 (R1): the real approval CONSUMER. It
				// answers ONLY for the exact runtime trusted call id AND exact
				// requested path that the incumbent approval producer approved.
				formatDocumentIsOperationApproved: (operationId: string, requestPath: string) =>
					formatterApprovalGrants.isApproved(operationId, requestPath),
			})
			// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: install the Round C
			// `LatencyTraceSink` for THIS session.
			//
			// This is the SAME seam that installs the extension's existing
			// `modelBehaviorTraceSink` — the REAL SDK runtime construction
			// path (`ClineCore.create` -> the session runtime -> the
			// `AgentRuntime`). It is NOT a separate diagnostic runtime: the
			// sink observes the production request/tool boundaries through
			// the SDK's existing, already-wired HARNESS-02 channels.
			//
			// `installRoundcLatencyTraceSink` returns `undefined` when the
			// diagnostic is OFF (the public profile), so the disabled path
			// has zero state-semantic delta: no sink is constructed, no
			// registry entry is created, no I/O happens, and the config
			// carries exactly the same sink it carried before.
			//
			// The sink is PER SESSION and CORRELATED: the registry holds at
			// most ONE live sink, and a new session REPLACES the previous
			// one, so no cross-task attribution is possible and memory stays
			// bounded.
			//
			// The SDK config carries ONE `modelBehaviorTraceSink`, so when
			// the Round C sink is present the two are COMPOSITED — the
			// extension's model-behavior recorder keeps observing exactly
			// as before, and the Round C latency sink observes the same
			// production boundaries in parallel.
			const roundcLatencyTraceSink = installRoundcLatencyTraceSink(inputWithRemoteConfig.config.sessionId)
			// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
			// install the OPT-IN, operator-local R2 selection-RESPONSE
			// capture sink for THIS session.
			//
			// It returns `undefined` when the operator did not opt in (the
			// DEFAULT) or when there is no operator-local capture root. In
			// BOTH cases NOTHING is installed and the config carries exactly
			// the pre-ACT shape.
			const selectionResponseCaptureSink = installSelectionResponseCaptureSink()
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): install the
			// compaction shadow for THIS session, if the operator opted in.
			//
			// It returns `undefined` when the operator has NOT opted in, so
			// in the default case NOTHING is constructed and the config
			// carries exactly the pre-ACT shape.
			//
			// It is PER SESSION, so one task's shadow work can never be
			// attributed to another task.
			const hepCompactionShadow = installHepCompactionShadow({
				assets: getHepCompactionShadowAssets(),
				// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): the
				// CENTRALIZED registry's resolved activation decision.
				//
				// It is `undefined` when the registry has not been resolved
				// yet (for example a unit test that never ran the
				// extension activation seam), and the install then falls
				// back to the legacy env-var opt-in — exactly the previous
				// behaviour. When the registry HAS spoken, its decision is
				// the sole authority, so an ordinary dogfood launch arms
				// the shadow with no individual environment variable.
				//
				// The decision is passed as an ARGUMENT: `process.env` is
				// never mutated to simulate activation.
				armed: resolveHepCompactionShadowArmedFromProfile(),
				// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the TASK
				// identity is owned by the extension side, so the receipt
				// carries the real task and the Flight Recorder can scope
				// it correctly.
				taskIdProvider: () => options.resolveActiveOwner?.()?.taskId,
				// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1):
				// the AUTHORITATIVE execution epoch is resolved by the
				// SAME authority the production records use, and it is
				// resolved AT OBSERVATION TIME — inside the runtime — so
				// a late receipt is scoped to the epoch it was observed in.
				//
				// It is deliberately NOT read in the publisher below: a
				// receipt published after the epoch advanced must still
				// belong to the epoch it was observed in.
				epochProvider: () => options.currentEpoch?.(),
				publisher: (receipt) => {
					// The in-process ring first: the receipt is published
					// whether or not the epoch-scoped recorder can
					// attribute it.
					publishHepCompactionShadowReceipt(receipt)
					// The epoch travels WITH the receipt, so the record is
					// scoped to the OBSERVED epoch. A receipt whose epoch
					// was not resolved is not recorded with a stand-in.
					publishHepCompactionShadowReceiptToFlightRecorder(receipt)
				},
			})
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
			// host takes OWNERSHIP of the installation, and the installation
			// it REPLACES is released.
			//
			// The shadow is per session, so a new session must not leave the
			// previous session's evaluator children running. The release is
			// awaited so the previous session's children are really gone
			// before the new session's shadow starts.
			const previousShadow = shadowInstallation.current
			shadowInstallation.current = hepCompactionShadow
			if (previousShadow) {
				await previousShadow.dispose()
			}
			const config: ClineCoreStartInput["config"] = {
				...inputWithRemoteConfig.config,
				telemetry: inputWithRemoteConfig.config.telemetry ?? options.telemetry,
				extraTools: [...(inputWithRemoteConfig.config.extraTools ?? []), ...extraTools],
				// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01):
				// attach the authoritative eligibility predicate to the
				// EXISTING `execution` block, preserving any incumbent
				// execution settings (notably `loopDetection`) unchanged.
				//
				// No threshold is altered here and no detector is disabled: the
				// incumbent `loopDetection` config passes through verbatim, and
				// the predicate only decides whether a call is an authorized
				// bounded observation rather than an ordinary repeated action.
				execution: {
					...inputWithRemoteConfig.config.execution,
					...aol01ObservationEligibility,
					//
					// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C1).
					//
					// THE DECISION-REPORTING COMPANION IS ATTACHED EXPLICITLY.
					//
					// The predecessor relied on the structural SPREAD above to
					// carry `describeObservationDecision` into the runtime
					// configuration. That worked only by accident of the
					// object's shape: the spread copies every own property,
					// so the companion arrived — but nothing at this seam
					// SAID that it arrived, and a future refactor of the
					// eligibility factory (renaming the companion, or
					// building the eligibility object by hand instead of
					// by the factory) would silently DROP the whole
					// decision capture with no compile error and no test
					// failure at this seam.
					//
					// It is therefore attached EXPLICITLY, from the SAME
					// production factory that produced the predicate. The
					// authoritative source of the companion is the factory
					// itself, so the two can never drift apart: if the
					// factory stops supplying a companion, this line stops
					// supplying one too, and the runtime observes only the
					// incumbent boolean predicate.
					//
					// This changes NOTHING about execution: the companion is
					// a read-only observation of a decision the runtime
					// already made. It never influences admission, waiting,
					// abort, cancellation or continuation.
					...(aol01ObservationEligibility.describeObservationDecision
						? { describeObservationDecision: aol01ObservationEligibility.describeObservationDecision }
						: {}),
				},
				// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: attach the read-only
				// model behavior observation sink. The SDK reports its
				// real model-request / tool / loop / compaction boundaries
				// through it. The sink is consulted at observation time
				// and is inert while the recorder is OFF, so this line
				// changes nothing about execution.
				//
				// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: in the dogfood
				// profile the Round C latency sink is composed in, so both
				// observers see the SAME production boundaries. In the
				// public profile `roundcLatencyTraceSink` is `undefined`
				// and this expression is EXACTLY the pre-ACT value.
				// ACT-CLINEMM-TDP-03-C3: the dispatch-attribution observation
				// sink is composed into the SAME production sink the runtime
				// already reports to. It observes the runtime's own provider
				// submission/completion boundaries; it is authority-free and
				// failure-isolated, so this line changes nothing about execution.
				modelBehaviorTraceSink: roundcLatencyTraceSink
					? observeRoundcCaptureIdentity(
							composeModelBehaviorTraceSinks(
								composeModelBehaviorTraceSinks(modelBehaviorTraceSink, TDP03_DISPATCH_ATTRIBUTION_SINK),
								roundcLatencyTraceSink,
							),
						)
					: composeModelBehaviorTraceSinks(modelBehaviorTraceSink, TDP03_DISPATCH_ATTRIBUTION_SINK),
				// ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1
				// (AMENDMENT A1 / TANC-01-C1-AD01): the COMMITTED tool-result
				// handoff that authorizes the DEFERRED canonical-observation
				// settlement.
				//
				// `command_status` is handed `deferCanonicalObservationSettlement`
				// on the SAME condition (a wired background notify coordinator),
				// so the two halves are always present together: the tool records
				// the observation instead of settling it, and this hook settles it
				// the moment the runtime commits the result into the conversation.
				//
				// Nothing is settled for an observation that is never committed —
				// that is the loss window this repair closes.
				onToolResultCommitted: options.backgroundNotifyCoordinator
					? (handoff) => {
							// TANC-01-C1-A2 (W1): forward what the runtime actually
							// COMMITTED (declared tool name, error classification,
							// output). The coordinator authenticates the exact
							// observation and applies the incumbent owner check — an
							// invocation identity alone authorizes nothing.
							options.backgroundNotifyCoordinator?.commitDeferredCanonicalObservations(handoff)
						}
					: undefined,
				// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): attach the
				// DEFAULT-OFF compaction SHADOW to the REAL production
				// compaction decision seam.
				//
				// The seam reports the authoritative compaction decision to
				// the sink. The shadow candidate is computed OUTSIDE the
				// production path and is never read back, so the effective
				// decision stays the incumbent on every outcome.
				compactionShadowSink: hepCompactionShadow?.sink,
				// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
				// attach the OPT-IN, operator-local R2 selection-RESPONSE
				// capture sink.
				//
				// This is the SAME seam that installs the extension's existing
				// `modelBehaviorTraceSink` — the REAL SDK runtime construction
				// path (`ClineCore.create` -> the session runtime -> the
				// `AgentRuntime`). It is NOT a separate diagnostic runtime.
				//
				// The sink is installed ONLY when the operator opted in
				// (`CLINE_CAPTURE_SELECTION_RESPONSE=1`) AND an operator-local
				// capture root exists. When it is absent (the DEFAULT), this
				// expression is EXACTLY the pre-ACT value and the runtime pays
				// a single null check at the selection boundary.
				//
				// The sink is READ-ONLY: the runtime REPORTS the selector's
				// response through it and never reads a decision back.
				...(selectionResponseCaptureSink ? { boundedObjectiveSelectionTraceSink: selectionResponseCaptureSink } : {}),
			}
			return {
				...inputWithRemoteConfig,
				source: inputWithRemoteConfig.source ?? "vscode",
				// The extension runs file hooks through its own hooks adapter
				// (status chips, hooksEnabled setting, HookFactory discovery).
				// Exclude the SDK core's file-hook extension or every hook
				// would execute twice per event.
				localRuntime: {
					...(inputWithRemoteConfig.localRuntime ?? {}),
					hooks: config.hooks,
					configExtensions: (
						inputWithRemoteConfig.localRuntime?.configExtensions ?? RUNTIME_CONFIG_EXTENSION_KINDS
					).filter((kind) => kind !== "hooks"),
					// ACT-CLINEMM-MPS-04-C3 (I4C): attach the PER-SESSION, OPTIONAL
					// skill-invocation observer to THIS session runtime's own
					// user-instruction extension (the SDK binds it into that
					// runtime's `createExtension` call, never onto a shared
					// workspace-scoped config service).
					//
					// Gated by the centralized dogfood feature registry (observational,
					// authority-free; dogfood-reachable with no env var of its own, and
					// an explicit operator override wins either way). When the registry
					// has not spoken, or the bit is off, or the session has no id, this
					// is `undefined` — the incumbent observer-less path, byte-identical.
					//
					// Attaching also OPENS the scope's coverage window for the DIRECT
					// route, so a genuinely observed known-empty window is
					// distinguishable from a scope that was never observed.
					skillInvocationObserver:
						resolveSkillExposureObservationEnabled() && sessionIdForMcp
							? beginSessionSkillExposureObservation(sessionIdForMcp)
							: undefined,
				},
				config,
			}
		}

		const inner = await ClineCore.create({
			backendMode: "local",
			capabilities: {
				// ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01 (Q1): the
				// incumbent PRODUCER wrapper is the production-consumed
				// `createNativeFormatterApprovalProducer` (the same closure, extracted
				// so the REAL wrapper is directly exercisable by the witness rather
				// than re-minting a grant below it). No auto-approval is added.
				requestToolApproval: createNativeFormatterApprovalProducer(
					options.requestToolApproval as ((request: ToolApprovalRequest) => Promise<ToolApprovalResult>) | undefined,
					formatterApprovalGrants,
				),
				toolExecutors: Object.keys(toolExecutors).length > 0 ? toolExecutors : undefined,
			},
			toolPolicies: options.toolPolicies,
			telemetry: options.telemetry,
			distinctId: getDistinctId() || undefined,
			prepare: async () => ({
				// ACT-CLINEMM-UPSTREAM-SYNC-INTEGRATION01 (F27): the named
				// `prepareStartSessionInput` lambda at line 247 threads
				// `commandJobManager` (which carries `safeYoloCapabilitySource`)
				// into `createVscodeExtraTools`. Use it directly instead of
				// an inline duplicate that risks losing the source binding.
				applyToStartSessionInput: prepareStartSessionInput,
			}),
			// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
			// Wire the host-side CCARD capture hooks into the SDK
			// `PendingPromptsController` + `LocalRuntimeHost.runTurn`
			// via the `pendingPromptCapture` pass-through. The capture
			// gate (dogfood-only) lives inside the capture module —
			// when OFF every callback is a no-op, so the production
			// default is zero-overhead.
			pendingPromptCapture: createProductionPendingPromptCapture(),
		})

		Logger.log("[VscodeSessionHost] Initialized with ClineCore + VSCode extra tools")
		if (options.getTerminalManager) {
			Logger.log("[VscodeSessionHost] SDK run_commands suppressed; using custom foreground/background terminal tool")
		}
		// ACT-CLINEMM-UPSTREAM-SYNC-INTEGRATION01 (F27): the constructor takes
		// (inner, commandJobManager, prepareStartSessionInput, options) so the
		// fork's command-job manager AND upstream's git telemetry are both
		// persisted on the host instance.
		const host = new VscodeSessionHost(
			inner,
			commandJobManager,
			prepareStartSessionInput,
			options,
			shadowInstallation,
			codeIntelligenceAuthority,
			scopedIntegrityAuthority,
			repositoryInspectionAuthority,
			toolchainReadinessProvider,
			toolchainVerificationProducer,
		)
		// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
		// BJLA diagnostic — capture `manager_constructed` AFTER the
		// host instance exists so `getDiagnosticHostId(host)` can
		// return the correlation token. The two-token pairing
		// (M?, H?) is the load-bearing LA2 / LA5 discriminator.
		// No semantic delta when capture is OFF (helper returns
		// null and no map mutation happens).
		captureBackgroundJobLivenessAuthorityRecord({
			event: "manager_constructed",
			capturedAt: Date.now(),
			managerInstance: getDiagnosticManagerId(commandJobManager),
			hostInstance: getDiagnosticHostId(host),
			source: "VscodeSessionHost.create",
		})
		return host
	}

	async start(input: StartSessionInput): Promise<StartSessionResult>
	async start(input: ClineCoreStartInput): Promise<StartSessionResult>
	async start(input: StartSessionInput | ClineCoreStartInput): Promise<StartSessionResult> {
		const prepared = await this.prepareStartSessionInput(toClineCoreStartInput(input))
		const observer = this.gitTelemetry.init(prepared)
		try {
			const result = await this.inner.start(prepared)
			this.gitTelemetry.start(result.sessionId, observer)
			return result
		} catch (error) {
			observer?.dispose()
			throw error
		}
	}

	async send(input: SendSessionInput) {
		Logger.log(
			`[VscodeSessionHost] send() called: sessionId=${input.sessionId}, prompt=${input.prompt?.substring(0, 50)}, runtimeControlKind=${input.runtimeControlKind ?? "(none)"}`,
		)
		try {
			const result = await this.inner.send(input)
			Logger.log(
				`[VscodeSessionHost] send() completed: text=${result?.text?.substring(0, 100)}, inputTokens=${result?.usage?.inputTokens}`,
			)
			return result
		} catch (error) {
			Logger.error("[VscodeSessionHost] send() error:", error)
			throw error
		}
	}

	async getAccumulatedUsage(sessionId: string): Promise<SessionAccumulatedUsage | undefined> {
		return (await this.inner.getAccumulatedUsage(sessionId))?.usage
	}

	async abort(sessionId: string, reason?: unknown): Promise<void> {
		try {
			return await this.inner.abort(sessionId, reason)
		} catch (error) {
			// AbortError is expected when cancelling a running task —
			// AbortController.abort() fires synchronously and may cause
			// listeners to throw. Suppress it here so callers don't
			// need to handle it.
			if (error instanceof Error && (error.name === "AbortError" || error.message.toLowerCase().includes("aborted"))) {
				Logger.debug(`[VscodeSessionHost] AbortError during abort (expected): ${sessionId}`)
				return
			}
			throw error
		} finally {
			// ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1-C2
			// (W1/F03): the INCUMBENT ABORT LIFECYCLE releases the deferred
			// canonical observations this session was still waiting to see
			// committed. An aborted turn never commits the result it
			// observed, so retaining the record would retain an abandoned
			// invocation until disposal. Nothing is settled here: every
			// equivalent notification keeps its delivery route.
			this.backgroundNotifyCoordinator?.discardDeferredCanonicalObservationsForOwner({
				sessionId,
			})
		}
	}

	async stop(sessionId: string): Promise<void> {
		this.gitTelemetry.stop(sessionId)
		return this.inner.stop(sessionId)
	}

	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: cancel every still-running
	 * background command owned by this session. The webview's Cancel
	 * button routes through this so the in-flight `run_commands` job
	 * is terminated before the rest of the task. Returns the number of
	 * jobs that were actually cancelled (skips already-terminal jobs).
	 */
	/**
	 * ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION01:
	 * Host-specific internal accessor that reads six raw host-ownership
	 * facts from the underlying `ClineCore` session state. Returns
	 * `undefined` when:
	 *   * `sessionId` is missing,
	 *   * the underlying core has no active session for that id,
	 *   * the host does not implement this method (Hub/Remote omit it
	 *     by design -- same absence semantic as `cancelBackgroundCommand`).
	 *
	 * Read-only: never mutates runtime/session state, never inserts
	 * state-post events, never schedules timers.
	 *
	 * NOT on the `SdkSessionHost` interface -- host-only extension to
	 * keep the temporary diagnostic out of the shared execution contract.
	 * See `apps/vscode/src/sdk/host-ownership-capture/index.ts` for the
	 * caller.
	 */
	/**
	 * ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION02:
	 * Host-specific internal accessor that reads six raw host-ownership
	 * facts from the underlying `ClineCore` via its internal
	 * `captureHostOwnershipFacts(sessionId)` class method.
	 *
	 * NOT on the `SdkSessionHost` interface -- host-only extension
	 * following the precedent of `cancelBackgroundCommand`. The
	 * diagnostic consumer reaches the method through duck-typing on
	 * the concrete `VscodeSessionHost` class.
	 *
	 * SYNCHRONOUS by design (CORRECTION02). The capture path must not
	 * cross an `await` boundary between the snapshot identity stamp
	 * and the host-facts read; this method returns the raw facts (or
	 * `undefined`) directly. The underlying
	 * `ClineCore.captureHostOwnershipFacts(sessionId)` is itself
	 * synchronous, so the chain stays synchronous end-to-end.
	 *
	 * Read-only. Returns `undefined` when `sessionId` is missing, the
	 * session is not active, or the underlying host omits the method
	 * (Hub/Remote). Never mutates runtime/session state.
	 */
	readHostFacts(sessionId: string | undefined): HostOwnershipHostFacts | undefined {
		if (!sessionId) return undefined
		return this.inner.captureHostOwnershipFacts(sessionId) ?? undefined
	}

	async cancelBackgroundCommand(jobId?: string): Promise<number> {
		// ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
		// When jobId is provided, target a single backgrounded job
		// (multi-job sessions preserve independent cancellation
		// targets — see BGCARD-05). When omitted, cancel all
		// active jobs (legacy session-wide cancel path for
		// back-compat with callers that have not yet been
		// updated to pass a jobId).
		const targetIds = jobId ? [jobId] : this.commandJobManager.getActiveJobIds()
		if (targetIds.length === 0) {
			return 0
		}
		// ACT-CLINEMM-BACKGROUND-COMMAND-CANCELLATION-PROVENANCE01:
		// Thread the explicit caller identity "background_cancel_rpc"
		// for the BJLA request-boundary capture. This labels the PUBLIC
		// cancelBackgroundCommand gRPC path — it does NOT claim the
		// operator pressed the UI button. A programmatic caller (e.g.
		// an automatic "old command vs. new command pending" cleanup)
		// hitting the same gRPC seam will also be labelled here; that
		// distinction is exactly the upward discriminator we want.
		const results = await Promise.all(
			targetIds.map((id) => this.commandJobManager.cancel({ jobId: id, origin: "background_cancel_rpc" })),
		)
		const cancelled = results.filter((r): r is { ok: true; state: "cancelled" } => r.ok && r.state === "cancelled").length
		Logger.log(
			`[VscodeSessionHost] cancelBackgroundCommand: cancelled ${cancelled}/${targetIds.length} active background command(s)`,
		)
		return cancelled
	}

	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION-RECON01 / Q5 composition
	 * seam (resume Waiting Q5 RED/repair):
	 *
	 * Host-specific accessor that answers the per-owner background-job
	 * liveness question for the turn-completion authority path. The
	 * `SdkSessionEventCoordinator` consults this when deciding whether
	 * a `done` event for the active session can legally transition the
	 * turn phase to `awaiting_followup`: if the active session still
	 * owns a RUNNING `CommandJob`, the transition is suppressed
	 * (the post-terminal-02 symptom family).
	 *
	 * Returns `false` when:
	 *   * `sessionId` is missing,
	 *   * the host does not implement per-owner liveness (Hub/Remote
	 *     omit it by design — same absence semantic as
	 *     `cancelBackgroundCommand`).
	 *
	 * Read-only: never mutates runtime/session state, never inserts
	 * state-post events, never schedules timers.
	 *
	 * NOT on the `SdkSessionHost` interface — host-only extension
	 * following the precedent of `cancelBackgroundCommand`. The
	 * turn-completion authority path reaches the method through
	 * duck-typing on the concrete `VscodeSessionHost` class via
	 * `activeSession.sdkHost as VscodeSessionHost & { ... }` at the
	 * `SdkController` composition seam.
	 *
	 * The internal `CommandJobManager.hasRunningBackgroundJobForOwner`
	 * primitive (from BACKGROUND-JOB-OWNER-IDENTITY-CONTRACT01 at
	 * commit `c685317ea`) is the producer-side authority answer
	 * this method delegates to. The P1 no-leak invariant is preserved:
	 * owner identity stays on the internal `CommandJob` record and
	 * `CommandJobSnapshot` is never read here.
	 */
	hasRunningBackgroundJobForOwner(sessionId: string | undefined): boolean {
		if (!sessionId) return false
		return this.commandJobManager.hasRunningBackgroundJobForOwner(sessionId)
	}

	/**
	 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
	 *
	 * The host-owned JOB LIVENESS probe the terminal-settlement
	 * reconciliation consults. It delegates to the
	 * `CommandJobManager`'s authoritative active map
	 * (`isJobActive`), so "is this job still running?" is answered by
	 * the REGISTRY, never inferred from the absence of a result.
	 *
	 * `undefined` means UNKNOWN (the manager does not know the job) and
	 * the settlement fails closed on it.
	 */
	isBackgroundJobActive(jobId: string): boolean | undefined {
		if (!this.commandJobManager.isJobActive(jobId)) {
			// The manager does not know the job: it is either terminal
			// (its heavy backing was reclaimed) or unknown. The
			// settlement distinguishes the two via its own per-job
			// verdict, so the probe reports the registry's answer.
			return this.commandJobManager.getActiveJobIds().includes(jobId) ? true : undefined
		}
		return true
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
	 *
	 * INTERNAL read-only diagnostic accessor. Host-only extension
	 * following the `hasRunningBackgroundJobForOwner` /
	 * `cancelBackgroundCommand` precedent. Delegates to
	 * `CommandJobManager.getActiveJobOwnershipSnapshot()` so the
	 * BOCOR diagnostic at the Q5 composition seam can mechanically
	 * classify the LIVE owner correlation. NEVER read from the
	 * public CommandJobSnapshot type — the P1 no-leak invariant is
	 * preserved here the same way it is preserved for the boolean
	 * lookup.
	 */
	getActiveJobOwnershipSnapshot(): ReadonlyArray<{
		readonly jobId: string
		readonly state: import("./command-job-manager").CommandJobState
		readonly ownerSessionId: string | undefined
	}> {
		return this.commandJobManager.getActiveJobOwnershipSnapshot()
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
	 *
	 * Host-only extension following the `hasRunningBackgroundJobForOwner`
	 * / `cancelBackgroundCommand` precedent. Returns the
	 * CommandJobManager instance the host owns so the BJLA diagnostic
	 * at the Q5 composition seam can derive a `managerInstance`
	 * correlation token. NEVER read by the model or webview. The
	 * diagnostic-only identity string is opaque (`M<n>`); the
	 * instance reference itself is internal to the diagnostic.
	 */
	getCommandJobManager(): import("./command-job-manager").CommandJobManager {
		return this.commandJobManager
	}

	async dispose(reason?: string): Promise<void> {
		try {
			// ACT-CLINEMM-BACKGROUND-COMMAND-CANCELLATION-PROVENANCE01:
			// Thread the "extension_shutdown" caller identity for the
			// BJLA request-boundary capture on every active job this
			// dispose loop terminates. The host-level dispose is the
			// ONLY production caller of commandJobManager.dispose() —
			// any LIVE cycle whose BJLA dump shows
			// job_cancellation_requested.requestOrigin = "extension_shutdown"
			// alongside a manager_dispose_begin event is unambiguously
			// a controller-shutdown cause (CP6). The legacy dispose
			// loop caller (which has no production callers in the
			// current code base) would surface as
			// requestOrigin = "manager_dispose".
			await this.commandJobManager.dispose("extension_shutdown")
		} catch (error) {
			Logger.warn(
				`[VscodeSessionHost] commandJobManager.dispose failed: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
		this.gitTelemetry.dispose()
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): release
		// the compaction shadow this host OWNS.
		//
		// The shadow is installed per session, but its evaluator children
		// are process-scoped, so a host that is torn down while a shadow is
		// installed would otherwise leave those children running. The
		// release is AWAITED: the teardown does not report itself complete
		// until the children are actually gone.
		const ownedShadow = this.shadowInstallation.current
		this.shadowInstallation.current = undefined
		if (ownedShadow) {
			try {
				await ownedShadow.dispose()
			} catch (error) {
				Logger.warn(
					`[VscodeSessionHost] the compaction shadow disposal failed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		// ACT-CLINEMM-ALS-04-C2 (F08): revoke the session-bound read authority.
		const ownedReadAuthority = this.codeIntelligenceAuthority.current
		this.codeIntelligenceAuthority.current = undefined
		// ACT-CLINEMM-ALS-04-C3 (F13/F15): bump the token so an in-flight
		// initialization cannot re-install authority after this teardown.
		this.codeIntelligenceAuthority.token += 1
		if (ownedReadAuthority !== undefined) {
			try {
				await ownedReadAuthority.dispose()
			} catch (error) {
				Logger.warn(
					`[VscodeSessionHost] the code-intelligence read authority disposal failed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		// ACT-CLINEMM-AA-05-02-C1: revoke the bounded typed integrity
		// capability's session read authority (same token discipline).
		const ownedScopedAuthority = this.scopedIntegrityAuthority.current
		this.scopedIntegrityAuthority.current = undefined
		this.scopedIntegrityAuthority.token += 1
		if (ownedScopedAuthority !== undefined) {
			try {
				await ownedScopedAuthority.dispose()
			} catch (error) {
				Logger.warn(
					`[VscodeSessionHost] the scoped-integrity read authority disposal failed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		// ACT-CLINEMM-AA-05-24-C1: dispose the host-owned trusted toolchain
		// observation provider (same token discipline) so no observation from
		// this host can be presented after disposal.
		const ownedToolchainProvider = this.toolchainReadinessProvider.current
		this.toolchainReadinessProvider.current = undefined
		this.toolchainReadinessProvider.token += 1
		if (ownedToolchainProvider !== undefined) {
			try {
				ownedToolchainProvider.dispose()
			} catch (error) {
				Logger.warn(
					`[VscodeSessionHost] the toolchain readiness provider disposal failed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		// ACT-CLINEMM-AA-05-24-C2: supersede the operator-triggered verification
		// producer (same token discipline) so an operation authorized for this
		// host can no longer reach a provider after disposal.
		this.toolchainVerificationProducer.current = undefined
		this.toolchainVerificationProducer.token += 1
		// ACT-CLINEMM-AA-05-21: revoke the bounded read-only repository
		// inspection tools' session read authority (same token discipline).
		const ownedRepositoryAuthority = this.repositoryInspectionAuthority.current
		this.repositoryInspectionAuthority.current = undefined
		this.repositoryInspectionAuthority.token += 1
		if (ownedRepositoryAuthority !== undefined) {
			try {
				await ownedRepositoryAuthority.dispose()
			} catch (error) {
				Logger.warn(
					`[VscodeSessionHost] the repository-inspection read authority disposal failed: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		return this.inner.dispose(reason)
	}

	async get(sessionId: string): Promise<SessionRecord | undefined> {
		return this.inner.get(sessionId)
	}

	async list(limit?: number, options: Omit<ClineCoreListHistoryOptions, "limit"> = {}): Promise<SessionHistoryRecord[]> {
		return this.inner.list(limit, options)
	}

	async listHistory(options: ClineCoreListHistoryOptions = {}): Promise<SessionHistoryRecord[]> {
		return this.inner.listHistory(options)
	}

	async delete(sessionId: string): Promise<boolean> {
		return this.inner.delete(sessionId)
	}

	async readMessages(sessionId: string) {
		return this.inner.readMessages(sessionId)
	}

	async readLiveMessages(sessionId: string) {
		return this.inner.readLiveMessages(sessionId)
	}

	async updateSessionCompactionState(sessionId: string, state: SessionCompactionState): Promise<{ updated: boolean }> {
		return this.inner.updateSessionCompactionState(sessionId, state)
	}

	async restore(input: RestoreInput): Promise<RestoreResult> {
		// Apply the same preparation to checkpoint-restore replacement sessions.
		let observer: VscodeGitTelemetry | undefined
		if (input.start) {
			const start = await this.prepareStartSessionInput(toClineCoreStartInput(input.start))
			observer = this.gitTelemetry.init(start)
			input = { ...input, start }
		}
		try {
			const result = await this.inner.restore(input)
			if (result.startResult && result.sessionId) this.gitTelemetry.start(result.sessionId, observer)
			else observer?.dispose()
			return result
		} catch (error) {
			observer?.dispose()
			throw error
		}
	}

	async compareCheckpoint(input: CompareCheckpointInput): Promise<CompareCheckpointResult> {
		return this.inner.compareCheckpoint(input)
	}

	async update(
		sessionId: string,
		updates: {
			prompt?: string | null
			metadata?: Record<string, unknown> | null
			title?: string | null
		},
	): Promise<{ updated: boolean }> {
		return this.inner.update(sessionId, updates)
	}

	async handleHookEvent(payload: HookEventPayload): Promise<void> {
		return this.inner.ingestHookEvent(payload)
	}

	pendingPrompts(action: "list", input: PendingPromptsListInput): Promise<SessionPendingPrompt[]>
	pendingPrompts(action: "update", input: PendingPromptsUpdateInput): Promise<PendingPromptMutationResult>
	pendingPrompts(action: "delete", input: PendingPromptsDeleteInput): Promise<PendingPromptMutationResult>
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01 /
	 * CORRECTION01:
	 * Synchronous authoritative accessor for the count of pending prompts
	 * queued for `sessionId`. Reaches the canonical
	 * `ClineCore.pendingPrompts.count(sessionId)` service operation, which
	 * is the transport-neutral service-style method that every backend
	 * implementing `PendingPromptsServiceApi` MUST provide.
	 *
	 * Returns a {@link PendingPromptCountRead} discriminated union —
	 * NOT a bare number — so the Q5 consumer can distinguish "queue is
	 * known to be empty" from "queue mirror has not yet been
	 * initialized for this session". The latter case produces
	 * `{ available: false }`, which Q5 treats as "authority
	 * unavailable — do NOT authorize operator handoff" rather than
	 * "queue is empty".
	 *
	 * This is the AUTHORITATIVE boundary for the Q5 composition seam —
	 * a wake enqueued into the queue at time T is observable to the Q5
	 * writer at time T (same JavaScript turn), regardless of whether
	 * `getStateToPostToWebview` has run. The transport-neutral service
	 * operation makes this work uniformly for `LocalRuntimeHost` (in-
	 * memory `session.pendingPrompts.length`), `HubRuntimeHost`
	 * (availability-aware count from a per-session mirror seeded by
	 * `session.pending_prompts` events + reply of
	 * `requestPendingPromptsList` / `requestPendingPromptUpdate` /
	 * `requestPendingPromptDelete`), and `RemoteRuntimeHost` (inherits
	 * HubRuntimeHost's mirror verbatim).
	 */
	pendingPrompts(action: "count", input: { sessionId: string }): PendingPromptCountRead
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	// biome-ignore lint/suspicious/noExplicitAny: the pending-prompt surface is structurally typed across hosts and predates this ACT; it is not touched here.
	pendingPrompts(action: any, input: any): any {
		switch (action) {
			case "list":
				return this.inner.pendingPrompts.list(input)
			case "update":
				return this.inner.pendingPrompts.update(input)
			case "delete":
				return this.inner.pendingPrompts.delete(input)
			case "count":
				return this.inner.pendingPrompts.count(input.sessionId)
			default:
				throw new Error(`Unsupported pending prompt action: ${String(action)}`)
		}
	}

	subscribe(listener: (event: CoreSessionEvent) => void): () => void {
		return this.inner.subscribe(listener)
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: forward canonical
	 * recovery-state transitions to host-side telemetry consumers (the
	 * `TaskTelemetryTracker`). Observation-only: nothing on the
	 * recovery-policy path reads this stream.
	 */
	subscribeRecoveryStateChange(listener: (sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void): () => void {
		const inner = this.inner as ClineCore & {
			subscribeRecoveryStateChange?: (
				listener: (sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void,
			) => () => void
		}
		if (!inner.subscribeRecoveryStateChange) {
			return () => {}
		}
		return inner.subscribeRecoveryStateChange(listener)
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * forward canonical `AgentRuntimeEvent`s to host-side observation
	 * consumers (the TaskState shadow boundary). No state, no
	 * buffering, no reinterpretation. Mirrors the recovery proxy above.
	 */
	subscribeRuntimeEvents(listener: (sessionId: string, event: AgentRuntimeEvent) => void): () => void {
		const inner = this.inner as ClineCore & {
			subscribeRuntimeEvents?: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => () => void
		}
		return subscribeRuntimeEventsThroughProxy(inner, listener)
	}
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
	 * Returns the canonical `AgentRuntimeStateSnapshot` of the
	 * currently active `AgentRuntime` instance for `sessionId`, if
	 * any. Proxies to `ClineCore.getActiveRuntimeSnapshot(sessionId)`,
	 * which in turn reaches the canonical `AgentRuntime.snapshot()`
	 * via `LocalRuntimeHost.getActiveRuntimeSnapshot(sessionId)`
	 * (when the underlying host is `LocalRuntimeHost`). The proxy
	 * returns `undefined` when the host does not implement
	 * `getActiveRuntimeSnapshot?` — production code MUST use `?.()`
	 * so the method-absent and returns-undefined cases collapse to
	 * a single legacy-mirror fallback.
	 */
	runtimeSnapshot(sessionId: string | undefined): AgentRuntimeStateSnapshot | undefined {
		return this.inner.getActiveRuntimeSnapshot(sessionId)
	}

	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
	 * Returns the CAPTURE-TIME DECISION SNAPSHOT of the currently active
	 * `AgentRuntime` instance for `sessionId`, if any.
	 *
	 * Proxies to `ClineCore.getActiveRuntimeDecisionSnapshot(sessionId)`,
	 * which reaches `LocalRuntimeHost.getActiveRuntimeDecisionSnapshot`
	 * and the live `AgentRuntime.executionStagnationDecisionSnapshot()`.
	 *
	 * It returns `undefined` when the host does not implement the
	 * underlying accessor, or when no live runtime is available. The
	 * consumer MUST report that as RUNTIME UNAVAILABILITY and MUST NEVER
	 * substitute an older snapshot for the current one.
	 */
	/**
	 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01.
	 *
	 * THE OPERATOR-TRIGGERED TOOLCHAIN VERIFICATION.
	 *
	 * Reached ONLY from the operator control surface (the registered command).
	 * The model has no tool that calls this and cannot supply the authorization.
	 *
	 * The authorization is minted HERE, for the CLOSED catalog of trusted tool
	 * identities and the CURRENT execution context, and handed straight to the
	 * bounded producer. It never accepts arbitrary shell text, arbitrary
	 * arguments, a caller-supplied executable path or an untrusted workspace
	 * request; it starts no alternate command and performs no automatic retry.
	 *
	 * Returns `undefined` when this host has no live producer (disposed or
	 * never initialized), so the caller reports an honest unavailable state.
	 */
	async verifyConfiguredToolchain(options?: {
		readonly signal?: AbortSignal
	}): Promise<ToolchainVerificationResult | undefined> {
		const producer = this.toolchainVerificationProducer.current
		if (producer === undefined) return undefined
		const tools = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
		// The context the operator action authorizes is the host's CURRENT
		// context. When the host cannot state it, the producer refuses on its own
		// (context_unavailable) rather than the host inventing one.
		let context: import("./toolchain-readiness-diagnostic").ToolchainExecutionContext
		try {
			// The workspace root is the SESSION's own root; the producer resolves
			// the labels through the SAME helper the AA-05-24 consumer uses, so a
			// matching context supports a positive status and a mismatch fails
			// closed inside the producer.
			const workspaceRoot = this.toolchainVerificationProducer.workspaceRoot ?? process.cwd()
			context = resolveToolchainVerificationContext(workspaceRoot)
		} catch {
			return {
				executed: false,
				context: undefined,
				results: tools.map((tool) => ({
					tool,
					outcome: "VERIFICATION_REFUSED" as const,
					recorded: false,
					reason: "context_unavailable",
				})),
				refusedByWorkspaceTrust: false,
			}
		}
		const authorization = mintOperatorToolchainVerificationAuthorization({ tools, context })
		return await producer.verify(authorization, options)
	}

	executionStagnationDecisionSnapshot(sessionId: string | undefined): ExecutionStagnationDecisionSnapshot | undefined {
		return this.inner.getActiveRuntimeDecisionSnapshot(sessionId)
	}

	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): the durable completion-authority
	 * provenance write, forwarded to the core's persist-only authority seam
	 * (`ClineCore.recordCompletionProvenance` → `LocalRuntimeHost`).
	 *
	 * Purpose-bound exactly like `runtimeSnapshot()`: the ONLY caller is the
	 * completion coordinator's own hold/commit observation. The result is
	 * returned verbatim so the caller can CONSUME it — a rejected or unsupported
	 * write is never presented as durability.
	 */
	recordCompletionProvenance(provenance: CompletionProvenance): Promise<CompletionProvenanceWriteResult> {
		return this.inner.recordCompletionProvenance(provenance)
	}

	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
	 * Synchronous accessor for the names of the tools the runtime
	 * has registered on the next model request for `sessionId`.
	 * Proxies to `ClineCore.getActiveRuntimeToolNames(sessionId)`,
	 * which in turn reaches `LocalRuntimeHost.getActiveRuntimeToolNames(sessionId)`
	 * (when the underlying host is `LocalRuntimeHost`). Returns
	 * `undefined` when the host does not implement the underlying
	 * accessor — consumers MUST use `?.()` so the method-absent and
	 * returns-undefined cases collapse to the same
	 * `["command_status", "submit_and_exit"]` fallback at the C3
	 * capability projection.
	 */
	liveTools(sessionId: string | undefined): readonly string[] | undefined {
		return this.inner.getActiveRuntimeToolNames(sessionId)
	}
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
	 * REMOVED.
	 *
	 * The provisional `pendingPromptsCount(sessionId)` method on
	 * `VscodeSessionHost` has been removed. Pending-prompt count
	 * authority now lives at the canonical `pendingPrompts` service
	 * boundary — i.e. `this.pendingPrompts("count", { sessionId })`
	 * is the transport-neutral service-style accessor that every
	 * backend implementing `PendingPromptsServiceApi` MUST provide.
	 *
	 * Per the upstream architecture rule (ARCHITECTURE.md lines
	 * 454-460): pending-prompt query/mutation semantics are
	 * intentionally outside the minimal `RuntimeHost` primitive
	 * vocabulary. `VscodeSessionHost` mirrors that rule: the count
	 * accessor is reached through the grouped `pendingPrompts`
	 * service, NOT through a separate host-level primitive.
	 */
}
