import type {
	AgentEvent,
	CompletionProvenance,
	CompletionProvenanceWriteResult,
	CoreSessionEvent,
	PendingPromptCountRead,
} from "@cline/core"
import {
	type BcbObservationUnavailableWriterId,
	isBcbObservationUnavailableCaptureEnabled,
	recordBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import {
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: the bounded causal
	// flight recorder. It captures the DECISION FACTS at the actual
	// barrier decision boundaries — reusing the already-evaluated
	// production locals so NO provider is invoked a second time for
	// diagnostics.
	type CompletionIncidentIdentity,
	getCompletionIncidentBarrierId,
	getCompletionIncidentCoordinatorInstanceId,
	recordCompletionIncident,
	setCompletionIncidentCoordinatorInstanceId,
} from "@shared/completion-incident-flight-recorder"
import type { TaskDurationPersistence } from "@shared/HistoryItem"
// ACT-CLINEMM-OPD-03-C1 — the closed applied-stop cause vocabulary the
// OPD-03 lifecycle authority is bound to. The RUNTIME INTERRUPTION writer is
// the accepted-transition identity whose APPLIED stop evidence the compiled
// Elm authority classifies; a completion-hold dead end is a TERMINAL
// non-success, never an actionable pause.
import { RUNTIME_INTERRUPTION_WRITER } from "@shared/pause-reason"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import { refreshClineRecommendedModels } from "@/core/controller/models/refreshClineRecommendedModels"
import type { StateManager } from "@/core/storage/StateManager"
import { CLINE_RECOMMENDED_MODELS_FALLBACK } from "@/shared/cline/recommended-models"
import type {
	ClineApiReqInfo,
	ClineMessage,
	ClineTerminalTaskTiming,
	ClineTerminalTelemetryReport,
	ClineTerminalTelemetryRuntimeOutcome,
	RuntimeErrorIncident,
	RuntimeErrorSource,
	TurnPhase,
} from "@/shared/ExtensionMessage"
import { Logger } from "@/shared/services/Logger"
import { isClineManagedProvider } from "@/shared/utils/cline"
import { cutApprovalLearningTelemetryForSession } from "./alm01c1.learning-telemetry"
import {
	buildLearnCorpusCandidateArtifact,
	cutLearnCorpusReportForSession,
	exportLearnCorpusCandidateArtifact,
	getLearnCorpusIndexSync,
	getLearnCorpusObservations,
	getLearnModeExposure,
	learnCorpusStoreCounters,
	reduceLearnCorpusDiscovery,
	renderLearnCorpusSection,
	sealLearnCorpusTaskScope,
} from "./alm04.learn-corpus-telemetry"
import {
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	// the automatic, incident-scoped capture manager. It preserves
	// the evidence WHEN THE AUTHORITATIVE EVENT OCCURS — not when
	// the user eventually requests a dump.
	type AutomaticIncident,
	type AutomaticIncidentStage,
	captureAutomaticIncident,
	getAutomaticIncidentExtensionHostInstanceId,
} from "./automatic-incident-capture"
import {
	type ContainmentOwnershipClass,
	// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01): the
	// containment-ledger capture seam. It records the EXACT blocking
	// job id set (not just a count) and the per-blocker ownership
	// classification, reusing the ALREADY-EVALUATED classifier output.
	captureBackgroundJobLivenessAuthorityRecord,
	getDiagnosticHostId,
	getDiagnosticManagerId,
} from "./background-job-liveness-authority"
import { type BackgroundOwnerCorrelationActiveJob, captureBackgroundOwnerCorrelationRecord } from "./background-owner-correlation"
import {
	// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	// the silent default-Authorize fallback is REMOVED from the authority
	// module. The coordinator MUST be constructed with a real Elm provider
	// (or rely on the unconditional `SdkController` wiring, which injects
	// `ElmAuthorityModule.getElmAuthorityCompletionDecision`). There is no
	// silent default-Authorize fallback.
	type ElmCompletionAuthorityDecision,
} from "./completion-authority-elm-authority"
import { decideCompletionCommitEligibility } from "./completion-commit-eligibility"
// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01 (C5 / C6 / C7):
// the held-set progress classification is a kernel concern. The
// production seam (`enqueueCompletionContinuationIfHeld`) consults
// the existing Continuation Control Elm kernel BEFORE deciding
// the outcome. The kernel's `failureReason: "stalled_no_progress"`
// is the SOLE semantic authority for the no-progress blocking
// decision; the host's prior inlined `isStrictSupersetOf` check is
// removed (C7 ablation 4 — legacy TS authority removed).
import { pickContinuationDirectiveForPublication } from "./completion-continuation-control-elm"
import {
	recordActiveSessionLookupEntered,
	recordActiveSessionMissing,
	recordActiveSessionPresent,
	recordAgentTurnDoneNotificationSeen,
	recordAuthorityCheckReached,
	recordBlockedOutcomeDeliveryRejected,
	recordBlockedOutcomeObservationUnavailable,
	recordBlockedOutcomeStalledNoProgress,
	recordDedupePermitted,
	recordDedupeSuppressed,
	recordEnqueueCompletionContinuationInvoked,
	recordEnqueueIfHeldEntered,
	recordEpochMismatch,
	recordHeldJobIdsRead,
	recordMarkerMissing,
	recordMarkerPresent,
	recordNoHeldJobIds,
	recordNotifyAgentTurnDoneEntered,
	recordNoUnconsumedTerminal,
	recordOutstandingAutonomousWork,
	recordOwnerStillRunning,
	recordReevaluateEntered,
	recordRequestedSessionMatched,
	recordSessionMismatch,
	recordStalledNoProgress,
	recordTaskMismatch,
	recordUnconsumedTerminalCountRead,
} from "./completion-continuation-upstream-runtime"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	recordContextAccountingCompaction,
	recordContextAccountingObservation,
} from "./context-accounting-report"
import { captureContinuationCardinalityAuthorityRecord } from "./continuation-cardinality-authority"
// ACT-CLINEMM-ELM-SEAM08.2-E3.1-PRODUCTION-CUTOVER:
// the bounded E3.1 post-await transition (the dedupe-vs-permit
// decision) is migrated to a new Elm kernel. The production
// seam consults the new kernel AFTER the existing held-set-
// progress consult and BEFORE the TS-owned dedupe branches.
// On a `directive` outcome, the host revalidates the live
// (sessionId, taskId, epoch) identity BEFORE applying the
// directive (C5 stale-decision / TOCTOU guard). On any
// non-directive outcome (kernel_offline / decode_error /
// no_decision), the host falls through to the original TS
// predecessor path (C4 / C13 conservation).
import {
	consultDeferredCompletionBarrierElmKernel,
	type DeferredCompletionBarrierElmConsult,
	type DeferredCompletionBarrierFactsInput,
	type DeferredCompletionBarrierFactsJson,
} from "./deferred-completion-barrier-elm"
import {
	enterExtensionHostHotloopHandleSessionEvent,
	isExtensionHostHotloopDiagnosticEnabled,
	leaveExtensionHostHotloopHandleSessionEvent,
	recordExtensionHostHotloopLogQueueEvent,
	recordExtensionHostHotloopSessionEvent,
} from "./extension-host-hotloop-diagnostic"
import { shouldEmitExtensionHostQueueLog } from "./extension-host-queue-log-policy"
import { filesystemPermissionObservationRuntime } from "./filesystem-permission-observation-runtime"
import { buildUnavailableFilesystemPermissionReport } from "./filesystem-permission-report"
import {
	type LifecycleTransitionTraceContext,
	lifecycleTransitionTraceRecord,
	recordLifecycleTransitionTrace,
} from "./lifecycle-transition-trace"
import type { MessageTranslatorState, TranslationResult } from "./message-translator"
import { parseCompactionNoticeMetadata, translateSessionEvent } from "./message-translator"
import { PROVIDER_FAILURE_ERROR_TYPE, PROVIDER_FAILURE_PHASE, type ProviderFailureTelemetry } from "./provider-failure-telemetry"
import type { SdkMessageCoordinator } from "./sdk-message-coordinator"
import type { SdkSessionLifecycle } from "./sdk-session-lifecycle"
import type { SdkTaskHistory } from "./sdk-task-history"
import { cutHostSkillExposureReportForSession } from "./skill-exposure-report"
import type { TaskProxy } from "./task-proxy"
import { resolveTerminalTelemetryReportForSession } from "./task-work-ledger/session-host"
// ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01:
// pure, failure-isolated, observation-only attribution projection.
import { readTerminalOccurrenceAttribution } from "./terminal-occurrence-attribution"
import { resolveLifecycleDecisionForWriter, resolvePauseCauseForWriter } from "./turn-abort-origin"

function normalizeModelId(modelId: string): string {
	return modelId.trim().toLowerCase()
}

// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01:
// The `isStrictSupersetOf` helper was REMOVED by
// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01 (C7 ablation 4
// — legacy TS authority removed). The held-set progress classification
// is now a property of the existing Continuation Control Elm kernel
// (`Policy.classifyHeldSetProgress` at
// apps/vscode/elm/completion-continuation-control/src/Policy.elm:230-255).
// The kernel's `failureReason: "stalled_no_progress"` is the SOLE
// semantic authority for the no-progress blocking decision; the
// production seam at `enqueueCompletionContinuationIfHeld` consults
// the kernel and routes the `stalled_no_progress` outcome through
// the existing `recordStalledNoProgress` counter.

type AgentFailureTelemetry = Pick<ProviderFailureTelemetry, "sessionId" | "error" | "errorType"> | undefined

export interface SdkSessionEventCoordinatorOptions {
	messageTranslatorState: MessageTranslatorState
	sessions: SdkSessionLifecycle
	messages: SdkMessageCoordinator
	taskHistory: SdkTaskHistory
	getTask: () => TaskProxy | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the host-owned
	 * duration accounting persistence seam.
	 *
	 * It is called at the authoritative turn boundary with the CURRENT
	 * task identity, so the accumulated ACTIVE / WAITING / UNKNOWN
	 * totals are written into the task's existing `HistoryItem` slot —
	 * the same durable record that already carries the task's
	 * wall-clock epoch. No separate database, heartbeat journal or
	 * timing service is introduced.
	 *
	 * The persisted form carries the accumulated TOTALS and the phase,
	 * never a process-local monotonic timestamp: monotonic values are
	 * not transferable across processes and would fabricate continuity
	 * across a restart.
	 */
	persistDurationAccounting?: (
		taskId: string | undefined,
		record: TaskDurationPersistence,
		captureSeq?: number,
	) => Promise<void> | void
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F1):
	 * the LAZY read of the host-owned duration accounting.
	 *
	 * WHY A CALLBACK AND NOT A VALUE:
	 *   The accounting only exists once a task is active. A coordinator
	 *   that captured the projection EAGERLY at construction time would
	 *   capture `undefined` forever (no task is active at construction),
	 *   so the persistence seam would never fire and every persisted
	 *   `HistoryItem` would be missing its accounting.
	 *
	 *   The callback is therefore invoked AT the persistence boundary,
	 *   when the accounting exists and is current.
	 *
	 * IDENTITY BINDING:
	 *   The callback returns the accounting record TOGETHER with the
	 *   task identity it is bound to. The coordinator MUST NOT derive
	 *   the destination identity independently of the record — an
	 *   unbound record must never be written to a different task's
	 *   history slot.
	 *
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 *   The pair ALSO carries the CAPTURE ORDER — the process-wide
	 *   monotonic sequence minted at the moment the projection was read.
	 *   The capture order is the checkpoint freshness authority: the
	 *   accumulated totals are not an ordering token, so an
	 *   equal-duration lifecycle change must still persist. The order
	 *   travels with the pair so it can never be derived independently
	 *   of the record it orders.
	 */
	readDurationPersistence?: () => { taskId: string; record: TaskDurationPersistence; captureSeq: number } | undefined
	postStateToWebview: () => Promise<void>
	stateManager?: StateManager
	/**
	 * ACT-CLINEMM-OPD-03-C4 — R1/E21: THE REAL OPERATIONAL APPLIED-STOP
	 * OBSERVATION SEAM.
	 *
	 * A read-only, OCCURRENCE-KEYED, OWNER-BOUND lookup of the applied-stop
	 * fact the RUNTIME COMMITTED for that exact execution occurrence, read
	 * from the runtime's own committed operational retention — NEVER from
	 * diagnostic tracing (I10).
	 *
	 * WHY IT EXISTS. The terminal `done` event and the runtime's committed
	 * applied-stop fact are two operational boundaries. When the terminal
	 * event is delivered BEFORE the committed fact is observable, the
	 * ingress facts carry no applied-stop evidence and the compiled Elm
	 * kernel returns an integrity fault — "the diagnosis is not established",
	 * NOT "no stop occurred" (I11). The single bounded reconciliation
	 * (I12) needs a source it can genuinely OBSERVE LATER; re-reading the
	 * fixed ingress field inside the same JavaScript job can never be a
	 * second observation, because a job runs to completion.
	 *
	 * The accessor MUST return the fact for the EXACT accepted occurrence
	 * only: a foreign or stale record must never be substituted (I12).
	 */
	readOwnedOperationalAppliedStop?: (occurrence: string) => import("@cline/shared").AgentAppliedStopRecord | undefined
	/**
	 * ACT-CLINEMM-OPD-03-C4 — R1/E21/I12: the POSITIVE FINITE DEADLINE (ms)
	 * within which the single bounded reconciliation observation is admitted.
	 *
	 * The observation happens in a LATER job than the terminal ingress, so
	 * that a fact committed by the runtime in between is genuinely
	 * observable. It is ONE observation — never a poll, never a renewed
	 * quantum — and the attempt is durably reserved BEFORE it is dispatched.
	 */
	lifecycleReconciliationDeadlineMs?: number
	/**
	 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	 * persist ONE captured incident IMMEDIATELY, at the authoritative
	 * boundary that produced it.
	 *
	 * WHY THIS OPTION EXISTS:
	 *   The incident must be DURABLE at the moment it is opened, not
	 *   only at a task switch or a deactivation. If the extension host
	 *   exits while a task is held, the evidence of the hold would be
	 *   lost — which is exactly the RED-03 defect this ACT closes.
	 *
	 *   The hook is FIRE-AND-FORGET by contract: a slow or failing
	 *   disk can NEVER block task execution, and a failure is counted
	 *   rather than thrown.
	 */
	persistIncident?: (incident: AutomaticIncident) => void
	translateSessionEvent?: (event: CoreSessionEvent, state: MessageTranslatorState) => TranslationResult
	isClineFreeModel?: () => Promise<boolean>
	/**
	 * Set the authoritative UI turn phase. Called as the agent streams (streaming), on a
	 * completed turn (completed if attempt_completion was used, else awaiting_followup), and on
	 * error. Optional for tests.
	 */
	/**
	 * Set the authoritative UI turn phase...
	 *
	 * ACT-CLINEMM-OPD-01-C3: an OPTIONAL fourth argument carries the accepted
	 * interruption's expected execution occurrence (the terminal event's own
	 * run identity) so the commit can bind the APPLIED terminal outcome of
	 * that exact occurrence. Absent when the accepted transition supplies
	 * none — the runtime cause then degrades to `unavailable`.
	 */
	setTurnPhase?: (
		phase: TurnPhase,
		anchorTs?: number,
		writerId?: TurnStateWriterId,
		interruptionOccurrence?: string,
		/** ACT-CLINEMM-OPD-02 — the committing route's canonical HOLD reason, when it asserts one. */
		holdReason?: string,
		/**
		 * ACT-CLINEMM-OPD-03-C1 — the CLOSED typed terminal outcome, supplied
		 * ONLY for a `terminal_non_success` commit. It travels with the phase
		 * in ONE mutation so the phase and its disposition can never be
		 * observed apart, and it is cleared by any later phase transition.
		 */
		terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome,
	) => void
	/** Current authoritative UI turn phase, from the controller's TurnStateTracker. */
	getTurnPhase?: () => TurnPhase
	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): the DURABLE completion-authority
	 * provenance recorder — the production connection between the coordinator's
	 * OWN hold/commit decision and the host-owned durable record.
	 *
	 * WHY THIS OPTION EXISTS.
	 *
	 *   The SDK writer (`LocalRuntimeHost.recordCompletionProvenance`) and the
	 *   historical reader (`sdkMessagesToClineMessages`) already exist, but
	 *   nothing in PRODUCTION invoked the writer. So the durable provenance was
	 *   never produced for a real hold/commit, and on reopen the reader had only
	 *   the legacy `completion_continuation_control` vocabulary (a model-facing
	 *   continuation prompt) to infer a hold from — which is why a hold that
	 *   dispatched no continuation was restored as an authoritative completion
	 *   (1 authorized commit → 2..N success cards).
	 *
	 * WHAT IT IS.
	 *
	 *   A narrow, purpose-bound callback. The coordinator OBSERVES its own
	 *   authority decision (the marker it registers on HOLD, the commit it
	 *   performs on COMMIT) and asks the host to make that decision durable. It
	 *   creates no authority: the HOLD/COMMIT decision is unchanged, and the
	 *   returned result is CONSUMED (never ignored) so a rejected write cannot
	 *   masquerade as durability.
	 *
	 * WHAT IT IS NOT.
	 *
	 *   Not a second completion authority, not a new event store, not a
	 *   continuation dispatch. The completion identity it records is the
	 *   proposal's OWN tool-call identity — never `content_end`, report text,
	 *   tool-result existence or ordinary assistant-message termination.
	 */
	recordCompletionProvenance?: (provenance: CompletionProvenance) => Promise<CompletionProvenanceWriteResult>
	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C03 / F10): the PRODUCTION recovery
	 * budget for a RETRYABLE provenance persistence failure.
	 *
	 * The predecessor observed the recorder's result and only logged it, so a
	 * transient write failure left a required authority fact permanently
	 * undurable as long as no further observation happened to arrive — and the
	 * SDK's own "retry the same observation" contract was never exercised by
	 * production control flow.
	 *
	 * Recovery here is BOUNDED by construction: at most `maxAttempts` total
	 * attempts (the first attempt plus retries) at the SAME immutable proposal
	 * identity, separated by `retryDelayMs`. It creates NO model request, NO
	 * continuation prompt and NO second authority decision — it re-invokes only
	 * the idempotent persistence of a decision the authority already made.
	 *
	 * Defaults are production values; a witness overrides them to observe the
	 * production code path deterministically instead of sleeping.
	 */
	completionProvenanceRecovery?: {
		readonly maxAttempts?: number
		readonly retryDelayMs?: number
	}
	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
	 * / B2PO01: the writer identity of the CURRENTLY COMMITTED phase.
	 *
	 * WHY THIS OPTION EXISTS:
	 *   The turn-complete straggler guard must distinguish a CANCEL's
	 *   `resumable` (which it PRESERVES) from a BCB-hold `resumable`
	 *   (which it yields to, so the held obligation's own release path
	 *   can commit the terminal phase).
	 *
	 *   The predecessor carried that distinction in a coordinator-private
	 *   boolean (`bcbHoldResumablePublished`). That is UNSOUND in
	 *   production: the CANCEL path writes the phase DIRECTLY to the
	 *   `TurnStateTracker` (`SdkController.cancelTask` ->
	 *   `turnStateTracker.setWithWriter(..., "controller-cancel-task")`),
	 *   never through the coordinator, so the coordinator's boolean
	 *   survives the cancel and then describes a `resumable` the
	 *   coordinator did NOT publish. With the boolean stale-true, the
	 *   straggler guard is DISABLED and a late completion BYPASSES the
	 *   cancellation guard (it re-publishes the BCB hold, or commits
	 *   `completed` outright once the hold no longer re-registers).
	 *
	 *   This option supplies the fact from the AUTHORITATIVE committed
	 *   state instead: the committed writer identity is replaced in the
	 *   SAME mutation as the committed phase, so the classification can
	 *   never go stale.
	 *
	 *   When the option is ABSENT the coordinator falls back to its
	 *   private flag, so existing test harnesses keep their behaviour.
	 */
	getTurnPhaseWriterId?: () => TurnStateWriterId | undefined
	captureProviderApiError?: (event: ProviderFailureTelemetry) => void
	beginProviderFailureTelemetryTurn?: () => void
	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION-RECON01 / Q5 composition
	 * seam (resume Waiting Q5 RED/repair):
	 *
	 * Authority input: per-owner background-job liveness query
	 * consulted in the `done-without-completion` branch (the
	 * `else` at the bottom of the `if (result.sessionEnded ||
	 * result.turnComplete)` block) before the
	 * `setTurnPhase("awaiting_followup", ...)` call. When this
	 * returns `true` for the active session, the phase transition
	 * is suppressed (the post-terminal-02 symptom family: the
	 * runtime would otherwise promote a still-running job's owning
	 * turn to `awaiting_followup`, losing the "Proceed While
	 * Running" affordance and dropping the footer indicator).
	 *
	 * Wired by `SdkController` to a thin adapter that delegates to
	 * `VscodeSessionHost.hasRunningBackgroundJobForOwner(activeSession.sessionId)`
	 * (the host-only method following the `cancelBackgroundCommand`
	 * precedent). Optional so this coordinator remains testable
	 * without a `VscodeSessionHost` instance (per the ACAS01
	 * harness precedent).
	 *
	 * Default behavior when absent: the coordinator preserves the
	 * pre-Q5 behavior (unconditional `awaiting_followup` in the
	 * done-without-completion case), so existing tests that do not
	 * pass this option are unaffected.
	 */
	hasRunningBackgroundJobForOwner?: (ownerSessionId: string | undefined) => boolean
	/**
	 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01 (PHCF01):
	 *
	 * Authority input: the host-owned PER-JOB background-command
	 * terminal projection (`Controller.backgroundCommandJobStates`).
	 *
	 * The `hasRunningBackgroundJobForOwner` query answers "does the
	 * active session still own a RUNNING managed job?" -- i.e. it is
	 * an ACTIVE-MAP CARDINALITY question. It CANNOT distinguish
	 * `MANAGED_JOB_REMOVED` from `PROCESS_CONTAINMENT_VERIFIED`:
	 * the `CommandJobManager` removes a job from the active map on
	 * BOTH the clean path AND the containment-failure path.
	 *
	 * This option carries the per-job terminal REASON so the
	 * deferred-handoff decision can enforce the existing
	 * production contract
	 *
	 *     containment_failed -> containment_no_wake
	 *
	 * that `BackgroundNotifyCoordinator` already applies to the
	 * notify/wake path (see `legacyConsumeTerminalPolicy`). A
	 * containment failure is an UNRESOLVED SUBPROCESS-SAFETY
	 * OBLIGATION: the process group was NOT proven reaped, so the
	 * host must not release a deferred user handoff that would
	 * misrepresent the failed containment as a clean, safe
	 * terminal state.
	 *
	 * Wired by `SdkController` to a thin adapter that returns the
	 * existing `this.backgroundCommandJobStates` map (already
	 * maintained by `updateBackgroundCommandState` and already
	 * published to the webview). NO new state and NO new protocol
	 * field is introduced.
	 *
	 * Optional: when absent, the coordinator falls back to the
	 * pre-PHCF01 behavior (active-map cardinality only), so
	 * existing tests that do not pass this option are unaffected.
	 * Production MUST wire this to maintain the PHCF02/PHCF03
	 * fail-closed invariants.
	 */
	getBackgroundCommandJobStates?: () => Record<string, string>
	/**
	 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
	 * (PHCF01 / PHCF17 -- OWNER ISOLATION):
	 *
	 * Authority input: the OWNER SESSION ID of each per-job
	 * background-command terminal projection entry.
	 *
	 * `getBackgroundCommandJobStates` is a CONTROLLER-LEVEL map
	 * keyed by jobId. It carries NO session identity and the host
	 * does NOT reset it on task/session replacement, so a job that
	 * failed containment in session S1 leaves a PERMANENT
	 * `containment_failed` entry behind. Consulting that map
	 * UNSCOPED lets a PREVIOUS session's failure poison a LATER,
	 * unrelated session's deferred handoff: a perfectly clean
	 * terminal in S2 is misreported as `resumable` and the user's
	 * legitimate handoff is denied.
	 *
	 * This option supplies the MISSING DISCRIMINATOR: the real
	 * job-owner identity (`CommandJob.ownerSessionId`, captured at
	 * job construction from `AgentToolContext.sessionId`). The
	 * deferred-handoff decision MUST then consider only the
	 * containment failures of jobs OWNED BY THE ACTIVE SESSION.
	 *
	 * Wired by `SdkController` to a thin adapter that returns the
	 * existing per-job owner map. NO new global map of job STATES
	 * and NO new protocol field is introduced -- this is the owner
	 * identity of the SAME jobs the state map already describes.
	 *
	 * Optional: when absent, the coordinator preserves the
	 * pre-PHCF17 UNSCOPED behavior so existing tests that do not
	 * pass this option are unaffected. Production MUST wire this
	 * to maintain the PHCF17 owner-isolation invariant.
	 */
	getBackgroundCommandJobOwners?: () => Record<string, string | undefined>
	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01:
	 *
	 * Synchronous accessor for the count of UNCONSUMED terminal
	 * result identities for an owner. This is the second conjunct
	 * of the BCB01 §0.1 frozen invariant:
	 *
	 *   C10 commit
	 *     ⇒ owned_background_jobs_nonterminal == 0
	 *       AND unconsumed_owned_terminal_results == 0
	 *
	 * Wired by `SdkController` to a thin adapter that delegates to
	 * `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner`
	 * (which itself sums live notify markers + held terminal
	 * results + non-notify terminal observations for the owner).
	 *
	 * Consumed by both the re-evaluation seam
	 * (`reevaluateDeferredCompletionBarrier` at ~L522) and the
	 * C10 completion-commit barrier (~L982) — completion is held
	 * if the count is > 0, exactly like the running-job check.
	 *
	 * Optional: when absent, the count defaults to 0 (legacy
	 * fail-open behavior matching the pre-CORRECTION01 state).
	 * Tests that omit this option preserve pre-CORRECTION01
	 * behavior. Production MUST wire this to maintain the BCB01
	 * §0.1 invariant.
	 */
	getUnconsumedOwnedTerminalResultCount?: (ownerSessionId: string | undefined) => number
	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
	 *
	 * List-form sibling of `getUnconsumedOwnedTerminalResultCount`.
	 * Returns the union of `jobId`s that contributed to the count
	 * in stable insertion order (notificationMarkers first, then
	 * heldTerminalResults, then nonNotifyTerminalObservations).
	 *
	 * Wired by `SdkController` to a thin adapter that delegates
	 * to
	 * `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner`.
	 *
	 * Consumed by the completion-continuation enqueue trigger to
	 * build the coalesced prompt's held-jobIds list. The list
	 * instructs the model to issue parallel `command_status` tool
	 * calls — one per held jobId — to drain BCB01 §0.1 second
	 * conjunct via Path B (notify=true) and Path C
	 * (non-notify, fire-and-forget).
	 *
	 * Optional: when absent, `enqueueCompletionContinuationIfHeld`
	 * falls back to `getUnconsumedOwnedTerminalResultCount` and
	 * only fires the continuation if the count > 0 (without
	 * listing specific jobIds). Tests that omit this option
	 * observe the legacy fire-rate-only behavior.
	 */
	getUnconsumedOwnedTerminalJobIds?: (sessionId: string, taskId: string | undefined) => readonly string[]
	/**
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04 / OOA-01)
	 * — W1: IRRECOVERABLE OBSERVATION AUTHORITY.
	 *
	 * Returns the owned job identities whose terminal fact can NEVER be
	 * observed — i.e. the job terminalized with an UNPROVEN containment
	 * postcondition (`alive` / `eperm` / `unknown`, or no PGID) and its
	 * registry backing has been reclaimed.
	 *
	 * WHY THE HOST NEEDS THIS. The BCB's typed blocked verdict
	 * (`observation_unavailable`) was published ONLY when the resumed
	 * turn's tool registry LACKED `command_status`. When the model DOES
	 * have `command_status`, it observes the fact, receives
	 * `observation_unavailable`, and the host had NO way to learn that
	 * the condition is IRRECOVERABLE — so it enqueued yet another
	 * continuation prompt instructing the model to observe a fact that
	 * can never be observed. Termination therefore depended on model
	 * behavior, which is exactly the defect W1 closes.
	 *
	 * With this accessor the host learns, at the completion-barrier
	 * boundary, that an owned obligation is permanently unobservable, and
	 * transitions to EXPLICIT failed/blocked quiescence: no further
	 * autonomous provider request, no completion, no reopening of the
	 * execution quantum or terminal TWL state.
	 *
	 * CONSERVATION: the read does NOT consume the disposition. The
	 * unresolved containment evidence stays conserved and explicit
	 * operator recovery remains available.
	 *
	 * Optional: when absent, the host cannot detect irrecoverable
	 * observations and falls back to the pre-W1 behavior (the
	 * continuation-prompt path). Production MUST wire this.
	 */
	getIrrecoverableOwnedTerminalJobIds?: (sessionId: string, taskId: string | undefined) => readonly string[]
	/**
	 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
	 * (HOTS-01-C01) — C2 REPAIR.
	 *
	 * The owner's UNRECOVERABLE SETTLED terminal observations: the
	 * terminal facts the host-owned settlement released because they
	 * could never be delivered by ANY path.
	 *
	 * WHY THIS IS NEEDED. The `capacity_refused` disposition records a
	 * job whose terminal fact was OBSERVED but refused at capacity. The
	 * host-owned settlement releases that observation and RETAINS the
	 * verdict — but the retained verdict was not consulted by any
	 * completion gate: the containment classifier reads the
	 * controller-level projection map, where a capacity-refused job
	 * never appears (its containment was proven `gone`). The held
	 * obligation is gone from the held set once settled, so NOTHING
	 * held the completion commit: the run completed SUCCESSFULLY while
	 * the owner's terminal fact was permanently unrecoverable.
	 *
	 * This read closes that hole at the SAME boundary the existing
	 * irrecoverable-observation read is consulted: the host learns
	 * that an owned terminal fact is permanently gone and the
	 * completion transitions to EXPLICIT failed/blocked quiescence
	 * instead of committing a success the evidence does not support.
	 *
	 * CONSERVATION: the read does NOT consume the disposition. The
	 * per-job verdict stays retained and explicit operator recovery
	 * remains available.
	 *
	 * Optional: when absent the host cannot detect an unrecoverable
	 * SETTLED observation. Production MUST wire this.
	 */
	getUnrecoverableSettledOwnedTerminalJobIds?: (sessionId: string, taskId: string | undefined) => readonly string[]
	/**
	 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
	 *
	 * The HOST-OWNED reconciliation of the owner's held terminal
	 * observations, consulted at the completion-barrier boundary.
	 *
	 * WHY THE HOST NEEDS THIS. The ONLY discharge path for a held
	 * terminal observation was a MODEL-AUTHORIZED `command_status`. For
	 * a job that terminalized with an UNPROVEN containment postcondition
	 * the terminal fact is PERMANENTLY unrecoverable BY CONSTRUCTION
	 * (no `command_job_terminal_committed` event ⇒ no compact terminal
	 * receipt ⇒ `observation_unavailable` forever), so the model can
	 * NEVER discharge the obligation and the barrier holds the C10
	 * commit indefinitely. The only termination is another model
	 * request — the terminal-observation settlement livelock.
	 *
	 * This option lets the HOST reconcile those obligations itself,
	 * using the existing authoritative job state and durable receipts,
	 * and report what it decided so the barrier can re-evaluate the
	 * completion gate WITHOUT the model reissuing an unchanged
	 * completion request.
	 *
	 * The returned identities are the ones the host SETTLED. The
	 * barrier uses them to decide whether the held set changed enough
	 * to warrant a semantic continuation (a model invocation) or
	 * whether the change was pure bookkeeping (NO model invocation).
	 *
	 * Optional: when absent the host cannot settle observations itself
	 * and falls back to the pre-HOTS-01 behaviour (the continuation
	 * prompt path). Production MUST wire this.
	 */
	settleOwnedTerminalObservations?: (
		sessionId: string,
		taskId: string | undefined,
		heldJobIds: readonly string[],
	) => readonly string[]
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
	 *
	 * INTERNAL read-only diagnostic accessor that returns the
	 * underlying identity tuple (jobId / state / ownerSessionId)
	 * for every job currently held in the active CommandJobManager
	 * map. Wired by `SdkController` to a thin adapter that
	 * delegates to
	 * `CommandJobManager.getActiveJobOwnershipSnapshot()` (the
	 * closed-runtime P1 accessor added by this ACT). The
	 * coordinator calls this from the Q5 decision boundary
	 * BEFORE evaluating `hasRunningBackgroundJobForOwner` so the
	 * captured BOCOR record mechanically proves OC1 / OC2 / OC3
	 * without relying on a guessed owner identity.
	 *
	 * Optional (same default semantic as
	 * `hasRunningBackgroundJobForOwner`): when absent, the BOCOR
	 * capture records `activeJobs: []` so tests that omit the
	 * option remain deterministic.
	 */
	getActiveJobOwnershipSnapshot?: () => readonly BackgroundOwnerCorrelationActiveJob[]
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01 /
	 * CORRECTION01:
	 *
	 * Synchronous accessor for the count of queued prompts in the
	 * canonical `ClineCore.pendingPrompts` service for the given
	 * sessionId. Wired by `SdkController` to a thin adapter that
	 * delegates to
	 * `activeSession.sdkHost.pendingPrompts("count", { sessionId })`,
	 * which reaches the transport-neutral `pendingPrompts.count`
	 * service operation on the underlying runtime host (Local /
	 * Hub / Remote).
	 *
	 * CORRECTION01: returns a {@link PendingPromptCountRead}
	 * discriminated union — NOT a bare number — so the Q5 consumer
	 * can distinguish "queue is known to be empty" from
	 * "queue mirror has not yet been initialized for this session".
	 * The Hub transport's mirror can lag the authoritative hub queue
	 * (an unmirrored session would otherwise be read as `count = 0`
	 * and authorize operator handoff despite authoritative work
	 * pending remotely — PROVISIONAL_FAIL_OPEN_RISK fixed by
	 * CORRECTION01). The Q5 guard chain treats
	 * `{ available: false }` as "authority unavailable — do NOT
	 * authorize operator handoff" rather than "queue is empty".
	 *
	 * AUTHORITATIVE: the count is read synchronously at the call
	 * site, NOT from any cached projection. A wake enqueued at time
	 * T is observable at time T (same JavaScript turn), regardless
	 * of whether `getStateToPostToWebview` has run. The previous
	 * LHOWA01 implementation that pointed at
	 * `host.pendingPromptsCount?.()` has been removed: the upstream
	 * architecture rule (ARCHITECTURE.md lines 454-460) explicitly
	 * states that pending-prompt query/mutation semantics belong
	 * OUTSIDE the minimal `RuntimeHost` primitive vocabulary.
	 *
	 * The Q5 guard chain consults this in Branch 4 to defer
	 * `awaiting_followup` when an autonomous wake has already
	 * been enqueued into PendingPromptsController but the
	 * BackgroundNotifyCoordinator marker has been consumed
	 * (Shape D in `03-turn-authority-map.md`).
	 *
	 * Optional: when absent, the Q5 logic falls back to
	 * `{ available: false }` semantics (treat as authority
	 * unavailable; fail-closed defer), preserving the
	 * PROVISIONAL_FAIL_OPEN_RISK fix.
	 */
	getPendingPromptCount?: (sessionId: string | undefined) => PendingPromptCountRead
	/**
	 * ACT-CLINEMM-LONG-HORIZON-OUTSTANDING-WORK-AUTHORITY01:
	 *
	 * Synchronous accessor for the count of ACTIVE
	 * BackgroundNotifyCoordinator markers owned by
	 * (sessionId, taskId). Wired by `SdkController` to a thin
	 * adapter that delegates to
	 * `BackgroundNotifyCoordinator.activeNotifyCountForOwner`.
	 * The Q5 guard chain consults this in Branch 4 to defer
	 * `awaiting_followup` when a held-result marker is still
	 * present (Shape E).
	 *
	 * Optional: when absent, the count defaults to 0 (Shape F).
	 */
	getActiveNotifyCount?: (sessionId: string | undefined, taskId: string | undefined) => number
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
	 *
	 * Returns the active session's `SdkSessionHost` instance so the
	 * coordinator can derive diagnostic `managerInstance` /
	 * `hostInstance` correlation tokens for the Q5 BOCOR
	 * enrichment. Optional: when absent, the Q5 BOCOR record
	 * carries `managerInstance=null` and `hostInstance=null` so
	 * downstream consumers (and tests) remain deterministic.
	 */
	getActiveSessionHost?: () => { readonly sdkHost?: object | undefined } | undefined
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 *
	 * Exact per-job liveness probe consulted at the C10
	 * completion-result filter (the message-level filter at
	 * `sdk-session-event-coordinator.ts:514-535`). Returns true iff
	 * there is currently an outstanding BackgroundNotifyCoordinator
	 * marker for the given `jobId`. Wired by `SdkController` to a
	 * thin adapter that delegates to
	 * `BackgroundNotifyCoordinator.hasActiveNotify(jobId)`.
	 *
	 * Optional: when absent, the C10 filter falls back to the
	 * over-broad aggregate `activeNotifyCount > 0` predicate (the
	 * pre-repair P7b behavior). Tests that omit this option remain
	 * deterministic.
	 */
	hasActiveNotify?: (jobId: string) => boolean
	/**
	 * ACT-CLINEMM-C10-FILTER-ABLATION01:
	 *
	 * TEST-ONLY option-bag method that directly gates the C10
	 * message-layer completion_result filter. Returns true iff the
	 * filter should drop the `say:"completion_result"` rows from
	 * `result.messages` before they reach `appendAndEmit`.
	 *
	 * When present, this method is consulted EXCLUSIVELY by the
	 * SEAM-A filter at
	 * `sdk-session-event-coordinator.ts` (the message-layer
	 * branch at L692..L738). It is NOT consulted by SEAM B
	 * (the framework-level completion-commit barrier at
	 * `setTurnPhase("completed", ...)`), which continues to read
	 * the real `hasActiveNotify` / `wasWakeDelivered` / etc.
	 * state through the normal option-bag methods.
	 *
	 * This predicate is the seam-a-only ablation switch required
	 * by the C10-ABLATION review (HALTC10-ABLATION-NOT-ISOLATED):
	 * turning it OFF does NOT contaminate SEAM B's lifecycle
	 * decision because SEAM B reads the real coordinator state
	 * regardless of what this returns.
	 *
	 * Optional: when absent, SEAM A falls back to its standard
	 * `hasActiveNotify(jobId)` per-jid lookup followed by the
	 * over-broad aggregate fallback. Tests that omit this option
	 * observe the production behavior unchanged.
	 */
	shouldFilterCompletionResult?: (ownedJobIds: readonly string[]) => boolean
	/**
	 * ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
	 *
	 * Per-job wake-delivered probe consulted at the C10
	 * completion-commit seam (the
	 * `setTurnPhase("completed", ...)` barrier at
	 * `sdk-session-event-coordinator.ts:691-733`). Returns true
	 * iff Path A's async transport has resolved with "delivered"
	 * for the given `jobId` (i.e. the wake actually landed in
	 * PendingPromptsController). When true, the originating
	 * turn's completion commit is SUPPRESSED because the
	 * wake-driven turn owns terminal completion for J.
	 *
	 * Wired by `SdkController` to a thin adapter that delegates
	 * to `BackgroundNotifyCoordinator.wasWakeDelivered(jobId)`.
	 *
	 * Optional: when absent, the C10 barrier falls back to the
	 * pre-repair TQCB01 predicate (originating turn's completion
	 * is held until marker drains, then released — which produces
	 * the live double-completion defect when the wake is in
	 * flight). Tests that omit this option remain deterministic.
	 */
	wasWakeDelivered?: (jobId: string) => boolean
	/**
	 * ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 /
	 * CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED):
	 *
	 * Per-job wake-dispatch-requested probe consulted at the C10
	 * completion-commit seam. Returns true iff the host's
	 * `enqueueTerminalWake(...)` callback was invoked for the
	 * given `jobId` BUT the async delivery ack has not yet
	 * resolved (dispatch in flight).
	 *
	 * When true, the C10 barrier HOLDS the originating turn's
	 * completion commit (waiting for the ack to resolve). This
	 * is the three-state contract boundary: REQUESTED ≠
	 * DELIVERED ≠ FAILED.
	 *
	 * Wired by `SdkController` to a thin adapter that delegates
	 * to `BackgroundNotifyCoordinator.wasWakeDispatchRequested(jobId)`.
	 */
	wasWakeDispatchRequested?: (jobId: string) => boolean
	/**
	 * ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 /
	 * CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED):
	 *
	 * Per-job wake-dispatch-failed probe consulted at the C10
	 * completion-commit seam. Returns true iff the host's async
	 * transport resolved with "rejected" or "session_gone" for
	 * the given `jobId` (the wake is LOST; no wake-driven turn
	 * will fire).
	 *
	 * When true, the C10 barrier ALLOWS the originating turn's
	 * completion commit so the originator becomes the canonical
	 * terminal-completion authority for J (semantic completion
	 * count is 1, not 0).
	 *
	 * Wired by `SdkController` to a thin adapter that delegates
	 * to `BackgroundNotifyCoordinator.wasWakeDispatchFailed(jobId)`.
	 */
	wasWakeDispatchFailed?: (jobId: string) => boolean
	/**
	 * ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
	 *
	 * Per-job wake-authority settled probe consulted at the C10
	 * completion-commit seam. Returns true iff the wake authority
	 * for the given `jobId` has been committed to a terminal
	 * sink (delivered to PendingPromptsController OR discarded
	 * via `discardQueuedWake`).
	 *
	 * Wired by `SdkController` to a thin adapter that delegates
	 * to `BackgroundNotifyCoordinator.isWakeAuthoritySettled(jobId)`.
	 *
	 * Optional: when absent, the C10 barrier falls back to the
	 * pre-repair TQCB01 predicate (same rationale as
	 * `wasWakeDelivered`).
	 */
	isWakeAuthoritySettled?: (jobId: string) => boolean
	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
	 *
	 * The bounded finalization-authority seam. When the BCB01 §0.1
	 * barrier holds completion against unconsumed owned terminal
	 * results AND the active session's runtime has already called
	 * `finishRun("completed", ...)` (the `submit_and_exit` tool's
	 * `lifecycle.completesRun === true` semantics end the agent
	 * loop on first non-error result), the coordinator calls this
	 * callback AT MOST ONCE per (sessionId, epoch) to enqueue a
	 * coalesced continuation turn via
	 * `activeSession.sdkHost.send({ delivery: "queue" })`.
	 *
	 * The continuation prompt lists ALL held jobIds (snapshot from
	 * `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner`)
	 * and instructs the model to issue parallel `command_status`
	 * calls per held jobId, then re-issue `submit_and_exit`. After
	 * the model observes each held jobId, the BCB01 second conjunct
	 * (`unconsumed_owned_terminal_results == 0`) resolves and the
	 * held completion commits exactly once via
	 * `reevaluateDeferredCompletionBarrier`.
	 *
	 * Firing policy:
	 *   - Bounded: AT MOST ONE call per `(sessionId, epoch)`,
	 *     tracked via internal `completionContinuationSentForEpoch`.
	 *   - Idempotent across multiple `done` events for the same
	 *     epoch (the message-translator's translator emits one
	 *     `turnComplete` per event; the coordinator deduplicates).
	 *   - The coordinator SUPPRESSES the call if no deferred-
	 *     completion-barrier marker is registered (i.e. completion
	 *     was allowed to commit normally).
	 *   - The coordinator SUPPRESSES the call if
	 *     `unconsumedOwnedTerminalResultCount == 0` (i.e. no
	 *     observations are held; the barrier is held by a different
	 *     authority — running jobs, queued prompts, or active notify
	 *     markers — and continuation is not the right intervention).
	 *
	 * Optional: when absent, the BCB01 barrier remains in
	 * `deferredCompletionBarrier` state and the held completion is
	 * released by `reevaluateDeferredCompletionBarrier` (only when
	 * the barrier state drains, e.g. via terminal-idle event).
	 * Tests that omit this option observe the pre-CORRECTION03
	 * behavior (no continuation enqueue).
	 */
	enqueueCompletionContinuation?: (input: {
		sessionId: string
		taskId: string | undefined
		heldJobIds: readonly string[]
	}) => Promise<{
		kind: "delivered" | "rejected" | "session_gone" | "no_held_job_ids"
	}>
	/**
	 * ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
	 *
	 * Bounded host correlation accessor for the live resumed-turn tool
	 * registry. The coordinator consults this synchronously at the
	 * BCB01-CORRECTION03 re-registration + enqueue trigger
	 * (`handleSessionEvent` L2570+). When the model has no
	 * `command_status` (or any observation capability), the
	 * coalesced continuation is useless — handing the model a prompt
	 * that lists held jobIds but instructs it to call a tool it
	 * does not have produces a bounded loop where the model re-issues
	 * `submit_and_exit` (its only available action) and the BCB
	 * re-registers. The host publishes a SINGLE typed blocked
	 * outcome (`reason: "observation_unavailable"`) and stops
	 * re-firing the coalesced continuation.
	 *
	 * The per-job wake path (`enqueueTerminalWake` →
	 * `formatTerminalWakePrompt` → `sdkHost.send`) is NOT policed
	 * by this accessor — the wake is the genuine observation
	 * notification path. The bounded correlation only affects the
	 * COALESCED continuation.
	 *
	 * Optional: when absent, the coordinator preserves the
	 * pre-CTQC01 behavior (no correlation check; the host re-fires
	 * the coalesced continuation regardless of capability).
	 */
	liveTools?: () => readonly string[] | undefined
	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SEAM01:
	 *
	 * Elm-authority decision seam. The coordinator consults this
	 * synchronously IMMEDIATELY BEFORE invoking the production
	 * `setTurnPhase("completed", ...)` commit effect at both
	 * commit-effect sites:
	 *
	 *   1. The deferred-completion-barrier re-entry site
	 *      (`reevaluateDeferredCompletionBarrier`).
	 *   2. The initial-dispatch C10 commit site (the
	 *      `submit_and_exit_seen` → C10 capture → `setTurnPhase`
	 *      path in `handleSessionEvent`).
	 *
	 * Authority contract (per ACT §3, §7, §9):
	 *   - `kind: "authorize"`  → invoke the existing TS commit
	 *     effect exactly once (no behavior change).
	 *   - `kind: "hold"`       → DO NOT invoke the commit effect.
	 *     The TS predicate chain has already cleared, so Elm is
	 *     the sole remaining barrier; the held completion commits
	 *     on the next BCB/BNCA re-evaluation that does not
	 *     re-trigger this hold.
	 *   - `kind: "failure"`    → DO NOT invoke the commit effect.
	 *     No silent TS fallback. Elm unavailability is logged
	 *     explicitly via `Logger.warn` with the classification.
	 *
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	 * this option is REQUIRED. The coordinator MUST be constructed
	 * with a real Elm authority provider. The legacy silent default-
	 * Authorize fallback has been deleted. The production wiring
	 * (`SdkController > SdkSessionEventCoordinatorOptions`) injects
	 * `ElmAuthorityModule.getElmAuthorityCompletionDecision`. Tests
	 * inject their own provider. There is no opt-out.
	 */
	getElmCompletionAuthorityDecision: (sessionId?: string) => ElmCompletionAuthorityDecision
	/**
	 * ACT-CLINEMM-P0-BLOCKED-COMPLETION-LIFECYCLE-MAPPING01 / MAPPING01-CORRECTION01:
	 *
	 * Host-owned runtime-incident publication sink. The coordinator
	 * invokes `taskTelemetry.recordRuntimeError(incident)` from inside
	 * `applyBlockedCompletionContinuationOutcome(...)` AFTER the C4
	 * adversarial guards pass and AFTER the marker stamp, for the
	 * closed-enum set `{ "stalled_no_progress", "rejected" }` of
	 * non-delivered enqueue outcomes. Every other union member is
	 * a no-op (the helper returns early; no incident is recorded).
	 *
	 * The closed-enum `RuntimeErrorIncident` shape
	 * (ExtensionMessage.ts:1064-1068) is the existing production
	 * payload used by `CommandJobManager.cancel` for EPERM and
	 * `command_containment_failed`. The new call site reuses the
	 * existing `UNKNOWN_RUNTIME_ERROR` `errorClass` and adds two
	 * additive values to the closed `RuntimeErrorSource` enum
	 * (`"completion-continuation-stalled"` /
	 * `"completion-continuation-delivery-rejected"`). The V1 webview
	 * ignores the source string (per the V1 contract at
	 * ExtensionMessage.ts:1121-1148), so additive enum extensions
	 * are safe.
	 *
	 * The marker is at-most-one per coordinator instance, so
	 * two stalls → one typed publication (idempotence preserved by
	 * the existing C4 guards; a successful publication also
	 * increments the cumulative `TaskHeaderTelemetryStrip.runtimeErrorCount`
	 * wire field, mirroring the existing
	 * `command_containment_failed` precedent).
	 *
	 * Optional: when absent, the helper returns without invoking
	 * any incident sink (the existing pre-MAPPING01 behavior). The
	 * `applyBlockedCompletionContinuationOutcome` marker stamp and
	 * the opt-in dogfood counters continue to fire.
	 */
	taskTelemetry?: {
		readonly recordRuntimeError: (incident: RuntimeErrorIncident) => void
	}
	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SEAM01-CORRECTION01-REAL-ELM-PROVIDER:
	 * Optional microtask-flush helper the coordinator awaits before
	 * consulting the authority decision. Drains the per-session
	 * authority queue (records delivered via the CCARD capture path) into
	 * the live Elm kernel. When absent, the coordinator falls back to
	 * a no-op flush (the legacy seam remains synchronous). When authority
	 * is OFF, the helper is a no-op regardless of records.
	 */
	flushElmAuthorityForSession?: (sessionId: string) => Promise<void>
	/**
	 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2): the source of the
	 * host-generated telemetry footer attached to an AUTHORIZED completion
	 * report.
	 *
	 * Called exactly at the completion-authorization publication seam
	 * (`promoteCompletionAuthorityMarker`), i.e. AFTER the C10 commit, so the
	 * footer always describes the ledger state the completion was authorized
	 * against rather than a pre-commit guess.
	 *
	 * Optional so a test can supply a deterministic snapshot; the production
	 * default reads the live TWL binding through
	 * `resolveTerminalTelemetryReportForSession`, which validates the committed
	 * snapshot before any number is rendered. Returning `undefined` means "attach
	 * no footer" (TWL positively not in use). The call is wrapped so a telemetry
	 * failure can never affect the task outcome.
	 */
	resolveTerminalTelemetryReport?: (
		sessionId: string,
		runtimeOutcome?: ClineTerminalTelemetryRuntimeOutcome,
	) => ClineTerminalTelemetryReport | undefined
	/**
	 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: the host-owned TASK-timing
	 * capture taken ONCE at the terminal-report boundary.
	 *
	 * It is deliberately separate from `resolveTerminalTelemetryReport` because
	 * the timing is captured at the SAME boundary for the SAME subject, then
	 * threaded into the production resolver. Production wires this to the
	 * tracker's read-only, subject-checked accessor (never `get()`, which would
	 * mint a header publication identity). Returning `undefined` or throwing
	 * degrades the timing to explicit unavailability — it never changes the
	 * outcome or suppresses the Ledger telemetry.
	 */
	captureTerminalTaskTiming?: (subjectSessionId: string) => ClineTerminalTaskTiming | undefined
}

/**
 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
 *
 * Bounded marker recorded at Q5 deferral time. Holds the
 * identity triple (sessionId + taskId + epoch) so a late
 * terminal event cannot mutate a newer turn (BTCONT-CTL-03 epoch
 * supersession). The marker is cleared on commit or on any newer
 * turn that supersedes the deferral. The marker is NOT a
 * general-purpose continuation queue - it holds at most ONE
 * pending continuation per coordinator instance.
 */
interface DeferredContinuation {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
	readonly deferredAt: number
	/**
	 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01):
	 * Whether the turn that registered this deferral was INTERRUPTED by
	 * the runtime (`done` with reason "aborted") rather than YIELDED to
	 * the operator.
	 *
	 * The marker MUST carry the classification: the translator's turn-scoped
	 * flag is cleared by `clearTurnOutcome()` at the next user-turn
	 * boundary, which can happen before the deferred release fires. Without
	 * it, the release path cannot distinguish an abandoned run from a
	 * genuine handoff and commits the USER-OWNED `awaiting_followup` phase
	 * ("Your turn") for the former.
	 */
	readonly interrupted: boolean
	/**
	 * ACT-CLINEMM-OPD-01-C3 — THE ACCEPTED INTERRUPTION'S EXPECTED EXECUTION
	 * OCCURRENCE.
	 *
	 * Captured when the marker is DEPOSITED, from the interrupted terminal
	 * event's own run identity (the translator state is turn-scoped and can
	 * be cleared before this release fires). It travels UNCHANGED through the
	 * Q5 release into the committed writer identity, so the applied terminal
	 * outcome bound at commit is the one for the exact occurrence that was
	 * interrupted. Absent when the terminal event carried no identity — the
	 * release then supplies none and the runtime cause degrades to
	 * `unavailable`.
	 */
	readonly interruptionOccurrence?: string
	/**
	 * ACT-CLINEMM-OPD-03-C3 — THE APPLIED-STOP OPERATIONAL FACT of the
	 * interrupted occurrence, captured at DEPOSIT time for the same reason
	 * the occurrence is: the translator state is turn-scoped and can be
	 * cleared before this release fires.
	 *
	 * It is the runtime's OWN committed application fact, so the deferred-Q5
	 * release decides the lifecycle from runtime facts and NOT from
	 * diagnostic retention (I10) — identical with diagnostics OFF or ON.
	 */
	readonly interruptionAppliedStop?: import("@cline/shared").AgentAppliedStopRecord
	/**
	 * ACT-CLINEMM-OPD-01-C3-C7 — the accepted-owner GENERATION at deposit-time.
	 *
	 * Binds this marker to the owner authority that was current when the
	 * deferral was deposited. A newer activation (supersession) or a successor
	 * owner advances `acceptedOwnerGeneration`, so an obsolete marker is
	 * discarded at release and cannot mutate the current lifecycle (T3).
	 */
	readonly ownerGeneration: number
}

/**
 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
 *
 * Bounded marker recorded at the `wasAttemptCompletionSeen() +
 * wasTerminalResponseCommittedThisTurn()` branch when an outstanding
 * autonomous obligation exists. Holds the identity triple (sessionId
 * + taskId + epoch) so a late terminal event cannot mutate a newer
 * task (TQCB01-CTL-07 / TQCB01-CTL-08 / epoch supersession). Cleared
 * on commit (exactly once) or on epoch supersession.
 *
 * The marker is NOT a general-purpose continuation queue — it holds
 * at most ONE pending completion per coordinator instance.
 */
/**
 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01).
 *
 * The detail the shared owner-scoped containment classifier records
 * AS IT CLASSIFIES. It is a WRITE-ONLY accumulator from the
 * classifier's perspective and has NO effect on the classifier's
 * returned value — the semantic behavior is UNCHANGED.
 */
interface ContainmentLedgerDetail {
	/** The total number of `containment_failed` entries observed. */
	totalContainmentFailureEntries: number
	/** The number of entries excluded because their owner was foreign. */
	foreignOwnerEntriesExcluded: number
	/** The ownership class of each observed containment-failure entry. */
	ownershipClassesByJobId: Map<string, ContainmentOwnershipClass>
}

/**
 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01).
 *
 * Classify the OWNERSHIP of one containment-failure entry relative to
 * the consulting session. This mirrors the shared classifier's
 * fail-closed posture exactly:
 *
 *   - owner map absent → `owner_map_absent` (blocks)
 *   - owner not recorded → `unknown_owner` (blocks)
 *   - owner == active → `matching_owner` (blocks)
 *   - owner != active → `foreign_owner` (does NOT block)
 *
 * PURE: no state mutation, no side effects. It is a FREE FUNCTION so
 * the classifier can call it without a member lookup, and so the
 * diagnostic companion and the classifier share ONE implementation.
 */
/**
 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01).
 *
 * Create an empty detail accumulator for the shared owner-scoped
 * containment classifier to fill as it classifies.
 */
function newContainmentLedgerDetail(): ContainmentLedgerDetail {
	return {
		totalContainmentFailureEntries: 0,
		foreignOwnerEntriesExcluded: 0,
		ownershipClassesByJobId: new Map(),
	}
}

function classifyContainmentOwnershipClass(
	jobOwners: Record<string, string | undefined> | undefined,
	jobId: string,
	activeSessionId: string,
): ContainmentOwnershipClass {
	if (!jobOwners) {
		// The owner map is not wired: the entry cannot be proven
		// foreign, so it is RETAINED (fail closed).
		return "owner_map_absent"
	}
	const ownerSessionId = jobOwners[jobId]
	if (ownerSessionId === undefined) {
		// UNKNOWN owner: fail closed.
		return "unknown_owner"
	}
	return ownerSessionId === activeSessionId ? "matching_owner" : "foreign_owner"
}

/**
 * ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01:
 *
 * Closed enum for the typed host-owned reason a deferred
 * completion barrier carries. The marker is the existing
 * production "blocked" surface; the `reason` field is the
 * missing typed verdict. Stamped only by
 * `applyBlockedCompletionContinuationOutcome` from a
 * non-delivered enqueue outcome whose captured session/task
 * still match the live active session/task (C4 adversarial
 * guard). A `delivered` / `not_held` / `no_held_job_ids` /
 * `already_sent` / `session_gone` / `no_callback` outcome
 * MUST NOT stamp a blocked reason.
 *
 * Invariants:
 *   - One value per call-site mapping (no free-form strings).
 *   - "stalled_no_progress" maps from the upstream TS disc
 *     (enqueueIfHeld L1404-1421) — Elm policy is NOT consulted
 *     for the disc verdict (the disc is causal-state, not
 *     capability).
 *   - "delivery_rejected" maps from the production callback's
 *     `rejected` outcome (sdkHost.send threw OR liveTools
 *     returned undefined).
 *   - "observation_unavailable" is reserved for the case where
 *     the Elm policy fail-closed on observation_unavailable is
 *     carried into a host publication; not currently produced
 *     by the production seam (the C5 RED-2 / RED#2 cases pin
 *     this is preserved as a CLOSED enum value, not an
 *     open-ended string).
 */
type DeferredCompletionBarrierReason = "stalled_no_progress" | "delivery_rejected" | "observation_unavailable"

interface DeferredCompletionBarrier {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
	readonly deferredAt: number
	readonly reason?: DeferredCompletionBarrierReason
	// ACT-CLINEMM-VCC-03I-R: the held completion AUTHORITY TARGET — the exact
	// accepted `completion_result` payload this barrier owns while the
	// completion is deferred (TODC-01-C1-A1 §W4: an authorized deferred commit
	// finalizes and publishes the exact payload the model submitted).
	//
	// The candidate's LIFETIME is the BARRIER's lifetime: it is carried by the
	// identity-fenced marker `{sessionId, taskId, epoch}` that owns the held
	// completion, so it cannot outlive that ownership (a marker cleared by an
	// owner / task / epoch mismatch takes the candidate with it) and it survives
	// the intervening continuation turn that the marker legitimately spans.
	// Absent for the legitimate candidate-less barrier branches: the marker
	// type is never forced to carry a candidate that never existed.
	readonly completionAuthorityRow?: ClineMessage
}

/**
 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (F09 / F01a): the IMMUTABLE identity of
 * ONE completion proposal — the session, task, proposal id (the completion
 * tool-call id) and completion episode it belongs to, captured together.
 *
 * Derived from the durable provenance payload so the two can never drift apart:
 * the identity the coordinator carries is exactly the identity the recorder
 * stores. Capturing it as ONE value (rather than re-deriving the session/task
 * from whatever is ACTIVE when the write runs) is what makes a delayed record
 * for proposal A unable to be attributed to proposal B.
 */
type CompletionProposalIdentity = Pick<CompletionProvenance, "sessionId" | "taskId" | "completionId" | "episodeEpoch">

/**
 * ACT-CLINEMM-OPD-03-C3 — THE CLOSED DECISION of the accepted applied-stop
 * assessment.
 *
 *   `caused`     — the compiled Elm kernel established a closed cause.
 *   `fault`      — a diagnosis integrity fault: the diagnosis is NOT
 *                  established, so it establishes no cause, no applied stop,
 *                  no terminality and NO resume permission (I11). It carries
 *                  its reconciliation state so a caller can distinguish an
 *                  attempt that is still available from an EXHAUSTED budget.
 *   `unresolved` — the assessment could not be bound to an accepted
 *                  occurrence at all (no actionable pause, no terminal).
 */
export type AcceptedAppliedStopDecision =
	| {
			readonly kind: "caused"
			readonly cause: string
			/** The runtime's OWN committed applied-stop fact this diagnosis was derived from. */
			readonly appliedStop?: import("@cline/shared").AgentAppliedStopRecord
	  }
	| {
			readonly kind: "fault"
			readonly fault: string
			readonly reconciliation: "pending" | "no_owner" | "exhausted"
			/** The runtime's OWN committed applied-stop fact this diagnosis was derived from, when present. */
			readonly appliedStop?: import("@cline/shared").AgentAppliedStopRecord
	  }
	| {
			readonly kind: "unresolved"
			readonly appliedStop?: import("@cline/shared").AgentAppliedStopRecord
	  }

export class SdkSessionEventCoordinator {
	private readonly translateSessionEvent: (event: CoreSessionEvent, state: MessageTranslatorState) => TranslationResult
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
	 * bounded continuation marker (at most one entry per coordinator
	 * instance). Cleared on commit or on epoch supersession.
	 */
	private deferredContinuation: DeferredContinuation | undefined

	/**
	 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
	 * bounded completion-barrier marker (at most one entry per
	 * coordinator instance). Cleared on commit or on epoch
	 * supersession. Same identity-triple semantics as
	 * `deferredContinuation` (BTCONT01).
	 */
	private deferredCompletionBarrier: DeferredCompletionBarrier | undefined

	/**
	 * ACT-CLINEMM-OPD-01-C3-C6 — accepted current execution occurrence authority.
	 *
	 * `acceptedOwnerRunId` is the execution-run identity of the occurrence
	 * that currently OWNS the turn lifecycle. It is bound ONLY from an
	 * INDEPENDENT identity publication transported from the runtime
	 * (`turn-started` snapshot `runId` -> legacy `iteration_start.runId`) —
	 * never from the arriving terminal event, the retained interruption
	 * reason, or the committed phase alone.
	 *
	 * `acceptedOwnerPendingStart` records that a NEWER activation
	 * (`pending_prompt_submitted` -> `streaming`) has SUPERSEDED the prior
	 * owner even before the successor's own `runId` is bound. During that
	 * pending-start interval a stale terminal from the displaced occurrence
	 * must NOT mutate the accepted lifecycle, while the successor's authentic
	 * terminal (once its own `runId` has bound) completes normally.
	 */
	private acceptedOwnerRunId: string | undefined
	private acceptedOwnerPendingStart = false

	/**
	 * ACT-CLINEMM-OPD-01-C3-C7 — the occurrence that was DISPLACED by the most
	 * recent supersession. Remembered (bounded, single entry) so that the
	 * displaced occurrence's own late/retransmitted `iteration_start` cannot
	 * re-acquire ownership during the pending-start interval. This is NOT a
	 * consumed-run cache: it is cleared the moment the successor binds.
	 */
	private displacedOwnerRunId: string | undefined

	/**
	 * ACT-CLINEMM-OPD-01-C3-C6/C7 — a newer activation supersedes prior ownership.
	 * Clears the bound occurrence, remembers the displaced occurrence and marks
	 * the pending-start interval.
	 */
	/**
	 * ACT-CLINEMM-OPD-01-C3-C7 — monotonic accepted-owner generation. Advanced
	 * on EVERY supersession and on adopting a NEW owner (never on a same-run
	 * repeated iteration). A deferred marker captured at deposit with an older
	 * generation is obsolete and cannot mutate the current lifecycle (T3).
	 */
	private acceptedOwnerGeneration = 0

	private supersedeAcceptedOwner(): void {
		this.displacedOwnerRunId = this.acceptedOwnerRunId ?? this.displacedOwnerRunId
		this.acceptedOwnerRunId = undefined
		this.acceptedOwnerPendingStart = true
		this.acceptedOwnerGeneration += 1
	}

	/**
	 * ACT-CLINEMM-OPD-01-C9 — TRUSTED NEW-TASK / RESUME ACTIVATION BOUNDARY.
	 *
	 * `SdkTaskStartCoordinator.initTask` (writer `task-start-init-task`) and
	 * `reinitExistingTaskFromId` (writer `task-start-reinit-existing-task`) are
	 * the genuine host-owned activation producers for a fresh task and a
	 * resumed / regenerated task. Both assert `streaming` at the boundary and
	 * dispatch the first prompt directly (`fireAndForgetSend`), so they NEVER
	 * emit `pending_prompt_submitted` — previously the ONLY supersession site.
	 * On a reused `SdkController`/coordinator the predecessor task's
	 * `acceptedOwnerRunId` therefore survived into the successor; the successor's
	 * own independent `iteration_start` could not rebind (a bound owner rejects a
	 * differing run), and its authentic terminal was rejected at the admission
	 * fence, stranding the lifecycle in `streaming` (the post-terminal Working
	 * defect).
	 *
	 * A genuine activation supersedes the prior accepted owner BEFORE the
	 * successor's own independently identified runtime start can bind — the
	 * exact symmetric contract of the queued `pending_prompt_submitted`
	 * supersession. The successor then binds from its OWN `iteration_start`. No
	 * safety rule is relaxed: the admission fence is unchanged, and a stale /
	 * foreign terminal from the displaced occurrence is still rejected (the
	 * pending-start interval + single-slot displaced guard).
	 */
	notifyTrustedTaskActivation(): void {
		this.supersedeAcceptedOwner()
	}

	/**
	 * ACT-CLINEMM-OPD-01-C3-C6/C7 — bind the accepted owner to an independently
	 * published occurrence identity and leave the pending-start interval.
	 *
	 * Authority rule (C7): the event that proposes ownership must NOT certify its
	 * own acceptance merely because it carries a runId. A new occurrence may take
	 * ownership ONLY across a supersession boundary (`supersedeAcceptedOwner`):
	 *
	 *  - while a current owner is bound, a repeated `iteration_start` for the
	 *    SAME run stays valid (mid-run iteration); a DIFFERENT occurrence cannot
	 *    rebind (a genuine successor must supersede first) — O3;
	 *  - during the pending-start interval the DISPLACED occurrence cannot take
	 *    ownership back — O2; the successor's own start binds;
	 *  - with no bound owner and no pending supersession this is the first bind.
	 */
	private bindAcceptedOwnerOccurrence(runId: unknown): void {
		if (typeof runId !== "string" || runId.length === 0) return
		if (this.acceptedOwnerRunId !== undefined) {
			if (runId === this.acceptedOwnerRunId) {
				this.acceptedOwnerPendingStart = false
			}
			return
		}
		if (this.acceptedOwnerPendingStart) {
			if (this.displacedOwnerRunId !== undefined && runId === this.displacedOwnerRunId) return
			this.acceptedOwnerRunId = runId
			this.acceptedOwnerPendingStart = false
			this.displacedOwnerRunId = undefined
			this.acceptedOwnerGeneration += 1
			return
		}
		this.acceptedOwnerRunId = runId
		this.acceptedOwnerGeneration += 1
	}

	/**
	 * ACT-CLINEMM-OPD-01-C3-C6 — is a terminal transition for `occurrence`
	 * authorized against the accepted current owner?
	 *
	 * - committed `idle` (fresh/cleared task): there is no accepted owner to
	 *   protect, so the legacy path proceeds.
	 * - a newer activation already superseded the prior owner: only the
	 *   successor's OWN bound occurrence may commit a terminal transition; an
	 *   unbound or mismatched (stale) occurrence is rejected.
	 * - otherwise (no supersession): the legacy path proceeds unchanged.
	 */
	private isTerminalOccurrenceAuthorized(occurrence: string | undefined): boolean {
		if (this.options.getTurnPhase?.() === "idle") return true
		if (this.acceptedOwnerRunId !== undefined) {
			// ACT-CLINEMM-OPD-01-C3-C7 — an accepted current owner is bound: ONLY
			// its own IDENTIFIED occurrence may commit a terminal transition.
			// Missing provenance is NOT lifecycle authority and is no longer
			// admitted against a bound successor (T2b).
			return occurrence !== undefined && occurrence === this.acceptedOwnerRunId
		}
		if (this.acceptedOwnerPendingStart) {
			// A newer activation superseded the prior owner and no successor
			// runId has bound yet: reject any stale/unidentified terminal (no-op).
			return false
		}
		// Legacy/no-owner compatibility: no accepted owner has been bound in this
		// coordinator since the last reset and no supersession is pending.
		return true
	}

	/**
	 * ACT-CLINEMM-OPD-01-C3-C6 — the execution-run identity carried by the
	 * CURRENTLY processed terminal event, read from the event itself (distinct
	 * from the retained interruption occurrence).
	 */
	private terminalEventOccurrence(event: CoreSessionEvent): string | undefined {
		if (event.type !== "agent_event") return undefined
		const agentEvent = event.payload.event
		if (agentEvent.type !== "done") return undefined
		const runId = (agentEvent as { runId?: unknown }).runId
		return typeof runId === "string" && runId.length > 0 ? runId : undefined
	}

	/**
	 * ACT-CLINEMM-STQ-01-C3 — ACCEPTED CONTROLLED NON-SUCCESS TERMINAL OUTCOME.
	 *
	 * TRUE iff the runtime's ACCEPTED terminal event for this turn classified the
	 * run as ABANDONED (`done` reason "aborted"). `MessageTranslatorState`
	 * records that classification (`setTurnInterrupted`) from the SAME accepted
	 * terminal: the admission boundary rejects an unauthorized/stale terminal
	 * BEFORE translation (C8 admission atomicity), and the flag is ASSIGNED per
	 * `done` event, so it always describes THIS turn's accepted termination and
	 * never a previous turn's.
	 *
	 * WHY THIS IS ELIGIBILITY AND NOT AUTHORITY: a committed completion-tool
	 * report, a historical terminal ledger disposition and an Elm completion
	 * authorization that sees no independent hold are NOT interchangeable with a
	 * successful runtime outcome. An accepted controlled non-success outcome
	 * must not acquire successful completion authority for the SAME execution
	 * occurrence — neither at the immediate C10 commit (Site A) nor through the
	 * deferred-completion barrier (Site B: no deposit, and no release).
	 *
	 * IDENTITY: the classification is turn-scoped, and the deferred barrier is
	 * fenced on the SAME turn identity triple (`sessionId`, `taskId`, `epoch`)
	 * that `reevaluateDeferredCompletionBarrier` already enforces, so a
	 * superseded occurrence can neither lend its outcome to nor receive one from
	 * another occurrence.
	 *
	 * NO NEW GRANT: this predicate can only WITHHOLD a completion commit; it
	 * never authorizes one and never suppresses an incumbent hold.
	 */
	/**
	 * ACT-CLINEMM-OPD-03-C3 — I06: the DETERMINISTIC terminal completion ENVELOPE.
	 *
	 * An applied completion dead end (or an exhausted owner-bound reconciliation)
	 * must present an AUTHORITATIVE, CONCISE, PLAIN-LANGUAGE statement that the
	 * task finished WITHOUT completing — never a success card, never a raw
	 * diagnosis, never a promise of Resume.
	 *
	 * The envelope:
	 *   - is DETERMINISTIC: no model re-entry is requested to compose it (I06);
	 *   - is published AT MOST ONCE per accepted occurrence — a repeated or late
	 *     terminal event cannot produce a second completion box (I06/I08);
	 *   - carries no internal enum, cause token, run identity or raw exception
	 *     (I11: those stay diagnostic-only and the primary copy is plain
	 *     language);
	 *   - never asserts success, never commits completion, never triggers a
	 *     success notification and grants no work authority.
	 */
	private readonly terminalEnvelopePublishedFor = new Set<string>()

	/** The bounded REPORT-ONCE identity set (most recent occurrences retained). */
	private static readonly TERMINAL_ENVELOPE_CAP = 100

	private publishTerminalCompletionEnvelope(
		outcome: {
			readonly disposition: "blocked" | "internal_execution_error"
			readonly occurrence?: string
		},
		event: CoreSessionEvent | undefined,
		sessionId?: string,
	): void {
		// REPORT-ONCE: keyed by the accepted occurrence identity, never by a
		// recency window. A duplicate/late terminal event is a no-op here.
		const key = outcome.occurrence ?? `unbound:${outcome.disposition}`
		if (this.terminalEnvelopePublishedFor.has(key)) return
		if (this.terminalEnvelopePublishedFor.size >= SdkSessionEventCoordinator.TERMINAL_ENVELOPE_CAP) {
			const oldest = this.terminalEnvelopePublishedFor.values().next().value
			if (oldest !== undefined) this.terminalEnvelopePublishedFor.delete(oldest)
		}
		this.terminalEnvelopePublishedFor.add(key)
		const text =
			outcome.disposition === "internal_execution_error"
				? "Finished — this task stopped with an internal execution error. Anything already produced is preserved above. Resume is not available for this task; start a new task to continue."
				: "Finished — this task did not complete. The work is blocked and cannot continue automatically. Anything already produced is preserved above. Resume is not available for this task; start a new task to continue."
		// The DELEGATED release route (the deferred-Q5 completion barrier) has no
		// originating session event in scope. The presentation row still needs a
		// carrier for the session-event listeners, so use a minimal status
		// carrier naming the SAME producing session. The carrier names a session
		// and NOTHING else: it grants no work authority, establishes no applied
		// stop and authorizes no lifecycle transition.
		const carrier: CoreSessionEvent = event ?? {
			type: "status",
			payload: { sessionId: sessionId ?? "unbound-session", status: "terminal_non_success" },
		}
		this.options.messages.appendAndEmit(
			[
				{
					ts: Date.now(),
					type: "say",
					say: "info",
					text,
					partial: false,
				},
			],
			carrier,
		)
	}

	private acceptedControlledNonSuccessTerminalOutcome(): boolean {
		return (
			decideCompletionCommitEligibility({
				acceptedControlledNonSuccessTerminalOutcome: this.options.messageTranslatorState.wasTurnInterrupted(),
			}) === "withhold_accepted_non_success"
		)
	}

	/**
	 * ACT-CLINEMM-STQ-01-C3 — publish the EXISTING truthful unsuccessful phase
	 * for an accepted interrupted (controlled non-success) terminal outcome.
	 *
	 * Reuses the incumbent `resumable` affordance and the incumbent writer id
	 * (`session-event-turn-complete-interrupted-resumable`) — the exact effect
	 * the interrupted-without-terminal-response branch publishes. The same
	 * PHCF01 straggler posture applies: an ALREADY-COMMITTED authoritative
	 * terminal phase is never clobbered, and the terminal occurrence must be
	 * authorized against the accepted current owner (stale interrupted terminal
	 * rejected). No new phase, writer, state or continuation is introduced.
	 */
	private publishInterruptedResumableForAcceptedOutcome(event: CoreSessionEvent): void {
		const committedPhase = this.options.getTurnPhase?.()
		const authoritativeTerminal =
			committedPhase === "resumable" ||
			committedPhase === "terminal_non_success" ||
			committedPhase === "error" ||
			committedPhase === "completed"
		const interruptedOccurrence = this.options.messageTranslatorState.turnInterruptedOccurrence()
		const occurrenceAuthorized = this.isTerminalOccurrenceAuthorized(
			interruptedOccurrence ?? this.terminalEventOccurrence(event),
		)
		if (!authoritativeTerminal && occurrenceAuthorized) {
			// ACT-CLINEMM-OPD-03-C1 — ONE LIFECYCLE DECISION, SEPARATE OUTCOMES.
			//
			// The compiled Elm pause-authority is the SOLE classification
			// authority over the APPLIED stop evidence bound to THIS accepted
			// execution occurrence. It answers with a CLOSED diagnosis:
			//   - `Caused CompletionHoldDeadEnd` — an applied completion dead
			//     end with no eligible continuation: a TERMINAL non-success,
			//     NEVER an actionable pause (I03/I04/I05);
			//   - any integrity fault — the diagnosis is NOT established, so it
			//     is NOT a stop cause and it authorizes NOTHING (I11); it is
			//     carried separately and the lifecycle falls back to the
			//     conservative incumbent behaviour;
			//   - every other cause keeps its incumbent presentation.
			//
			// NO label-based decision, NO default-to-success, NO duplicated
			// decision table in TS (I10).
			const commitAppliedStopDecision = (appliedDiagnosis: AcceptedAppliedStopDecision): void => {
				if (appliedDiagnosis.kind === "fault" && appliedDiagnosis.reconciliation === "no_owner") {
					// I12: the event cannot be tied to the current owner, so it is
					// rejected as a NO-OP — no pause, no terminal, no owner mutation.
					Logger.warn(
						"[SdkController] accepted interrupted terminal outcome with NO bound occurrence; rejecting as no-op (no actionable pause admitted)",
					)
					return
				}
				// ACT-CLINEMM-OPD-03-C4 (I01/I05/I10 C4 refinement) — the COMPILED
				// ELM owns the CLOSED lifecycle AND the explicit permitted effect.
				// TypeScript supplies only INDEPENDENTLY PRODUCED host facts
				// (a retained consumable result, owner liveness, the durable
				// recovery allowance) and executes EXACTLY the permitted effect.
				// There is NO TS lifecycle decision table left here.
				const lifecycleSessionId = this.options.sessions.getActiveSession()?.sessionId
				const lifecycleTaskId = this.options.getTask?.()?.taskId
				const heldOwnerResultCount =
					lifecycleSessionId !== undefined
						? (this.options.getUnconsumedOwnedTerminalResultCount?.(lifecycleSessionId) ?? 0)
						: 0
				const heldOwnerJobIds =
					lifecycleSessionId !== undefined
						? (this.options.getUnconsumedOwnedTerminalJobIds?.(lifecycleSessionId, lifecycleTaskId) ?? [])
						: []
				// The incumbent continuation must REALLY exist for a retained
				// result to be consumable at all.
				const holderCanBeConsumed =
					lifecycleSessionId !== undefined &&
					this.options.enqueueCompletionContinuation !== undefined &&
					(heldOwnerResultCount > 0 || heldOwnerJobIds.length > 0)
				const lifecycleDecision = resolveLifecycleDecisionForWriter(
					RUNTIME_INTERRUPTION_WRITER,
					lifecycleSessionId,
					interruptedOccurrence ?? this.terminalEventOccurrence(event),
					undefined,
					appliedDiagnosis.appliedStop,
					"operational_only",
					{
						heldOwnerResultConsumable: holderCanBeConsumed,
						ownerStillActive: false,
						// The DURABLE recovery allowance: an exhausted bound is
						// spent, and a spent allowance can never admit another
						// reconciliation (I08/I12).
						reconciliationAvailable: !(
							appliedDiagnosis.kind === "fault" && appliedDiagnosis.reconciliation === "exhausted"
						),
					},
				)
				switch (lifecycleDecision.effect.kind) {
					case "hold_finalization": {
						// ORDERED FINALIZATION (I09/I12): a really retained owner
						// result with an authorized continuation keeps the lifecycle
						// NONTERMINAL; the lawful terminal waits for the actual
						// bound consumption.
						Logger.warn(
							`[SdkController] retained owner result (held=${heldOwnerResultCount} ids=${heldOwnerJobIds.length}); Elm decided NONTERMINAL finalization and the incumbent authorized continuation is dispatched`,
						)
						this.options.setTurnPhase?.(
							"finalizing",
							undefined,
							"session-event-turn-complete-finalizing",
							interruptedOccurrence,
						)
						this.bcbHoldResumablePublished = false
						void this.enqueueCompletionContinuationIfHeld(
							lifecycleSessionId,
							heldOwnerResultCount > 0 ? heldOwnerResultCount : heldOwnerJobIds.length,
							lifecycleTaskId,
						)
						return
					}
					case "publish_terminal": {
						const outcome = lifecycleDecision.effect.outcome
						const disposition: "blocked" | "internal_execution_error" =
							outcome.kind === "blocked" ? "blocked" : "internal_execution_error"
						Logger.warn(
							`[SdkController] Elm decided TERMINAL non-success (${disposition}/${outcome.detail}); publishing it with the typed outcome and the deterministic completion envelope`,
						)
						// The typed terminal outcome travels WITH the committed phase
						// in ONE mutation.
						this.options.setTurnPhase?.(
							"terminal_non_success",
							undefined,
							"session-event-turn-complete-terminal-non-success",
							interruptedOccurrence,
							undefined,
							{
								kind: "terminal_non_success",
								disposition,
								cause: outcome.detail,
								...(interruptedOccurrence !== undefined ? { occurrence: interruptedOccurrence } : {}),
							},
						)
						this.publishTerminalCompletionEnvelope(
							{
								disposition,
								...(interruptedOccurrence !== undefined ? { occurrence: interruptedOccurrence } : {}),
							},
							event,
						)
						this.bcbHoldResumablePublished = false
						return
					}
					case "admit_actionable_pause": {
						// ONLY an independently actionable operator authority reaches
						// here (I05): the Elm decision admitted it.
						Logger.warn(
							"[SdkController] Elm admitted an ACTIONABLE pause (independent operator authority); publishing resumable",
						)
						this.options.setTurnPhase?.(
							"resumable",
							undefined,
							"session-event-turn-complete-interrupted-resumable",
							interruptedOccurrence,
						)
						this.bcbHoldResumablePublished = false
						return
					}
					case "no_op":
					case "admit_reconciliation":
					case "fail_closed":
						// A fail-closed or reconciliation decision admits NOTHING:
						// no pause, no resume, no terminal claim, no applied stop.
						return
				}
			}
			this.resolveAcceptedAppliedStop(interruptedOccurrence, undefined, commitAppliedStopDecision)
		} else if (!authoritativeTerminal && !occurrenceAuthorized) {
			Logger.warn(
				"[SdkController] stale interrupted terminal rejected by accepted-owner authority; preserving current lifecycle",
			)
		}
	}

	/**
	 * ACT-CLINEMM-OPD-03-C1 — the COMPILED ELM applied-stop diagnosis for the
	 * accepted interruption occurrence of THIS transition.
	 *
	 * The Elm kernel (`apps/vscode/elm/pause-authority`) is the sole decision
	 * owner. This method only supplies the host facts (the accepted transition
	 * identity, the session and the INDEPENDENTLY supplied occurrence) and
	 * returns the closed diagnosis. A missing occurrence or a foreign session
	 * yields the kernel's own explicit integrity fault — never a guessed cause.
	 */
	/**
	 * ACT-CLINEMM-OPD-03-C3 — I12/I08 BOUNDED OWNER-BOUND RECONCILIATION BUDGET.
	 *
	 * At most ONE bounded, read-only reconciliation attempt per ACCEPTED
	 * OCCURRENCE. Keyed by the accepted occurrence identity — never by
	 * session, elapsed time or a recency window.
	 *
	 * The attempt is recorded BEFORE the re-read in the incumbent file-backed
	 * global state (`clineLifecycleReconciliationAttempts`), so a refresh, a
	 * history restore or a host restart can NEVER reset the budget and
	 * duplicate the reconciliation.
	 *
	 * The in-process set is a FALLBACK only for a host that supplied no
	 * StateManager: the budget is then as durable as the process, and that is
	 * a stated limitation rather than a silent claim of durability.
	 */
	private readonly lifecycleReconciliationAttempts = new Set<string>()

	/** The BOUNDED durable budget — most recent identities are retained. */
	private static readonly RECONCILIATION_ATTEMPT_CAP = 100

	/**
	 * ACT-CLINEMM-OPD-03-C4 — R1/E21: the DEFAULT POSITIVE FINITE DEADLINE for
	 * the single bounded reconciliation observation. One observation is
	 * admitted at this deadline boundary — never a poll and never a renewed
	 * quantum. The deadline is frozen when the attempt is reserved.
	 */
	private static readonly RECONCILIATION_DEADLINE_MS = 250

	/**
	 * ACT-CLINEMM-OPD-03-C4 — R3: THE DURABLE, MONOTONE RECOVERY BUDGET.
	 *
	 * WHAT WAS WRONG (R3). The predecessor durable budget was a bare string
	 * array truncated with `slice(-CAP)` and read with
	 * `Array.isArray(persisted) ? persisted : []`. Two concrete escapes
	 * followed:
	 *
	 *   - EVICTION RENEWED THE ALLOWANCE. The rolling truncation dropped the
	 *     OLDEST occurrence identities, so an occurrence whose record had been
	 *     evicted became eligible for a SECOND reconciliation — the budget was
	 *     bounded by recency, not by the occurrence.
	 *   - A MALFORMED/UNREADABLE DURABLE RECORD READ AS A FRESH BUDGET. Any
	 *     non-array persisted value (and any read throw) produced `[]`, i.e.
	 *     "nothing was ever attempted", which GRANTS a new attempt.
	 *
	 * WHAT THIS DOES INSTEAD. The durable record is a typed, versioned
	 * envelope `{ v: 2, retained: string[], retiredCount: number }`:
	 *   - `retiredCount` is the MONOTONE number of occurrence identities that
	 *     were ever dropped from `retained`. Once it is non-zero, an identity
	 *     that is NOT in `retained` may have been retired, so it is treated as
	 *     SPENT (fail closed) — eviction can never renew an allowance.
	 *   - a persisted value that is neither absent nor a well-formed envelope
	 *     (legacy string arrays are admitted as v1) is UNKNOWN: the budget is
	 *     treated as SPENT for every occurrence. An unreadable or corrupt
	 *     durable record never grants a new attempt.
	 *   - the attempt is still counted BEFORE the observation (in-process
	 *     first, so a persistence failure cannot grant a second attempt).
	 *
	 * This is a bounded monotone identity high-water record, NOT a lease, a
	 * scheduler or an unbounded event history.
	 */
	private readReconciliationBudget():
		| { readonly kind: "known"; readonly retained: readonly string[]; readonly retiredCount: number }
		| { readonly kind: "unknown" } {
		const stateManager = this.options.stateManager
		if (!stateManager) {
			// No durable store: the in-process record is the whole budget, and
			// that is a stated limitation rather than a durability claim.
			return { kind: "known", retained: [...this.lifecycleReconciliationAttempts], retiredCount: 0 }
		}
		let persisted: unknown
		try {
			persisted = stateManager.getGlobalStateKey("clineLifecycleReconciliationAttempts")
		} catch {
			// An unreadable durable budget is UNKNOWN — never a fresh one.
			return { kind: "unknown" }
		}
		if (persisted === undefined || persisted === null) {
			return { kind: "known", retained: [], retiredCount: 0 }
		}
		if (Array.isArray(persisted)) {
			// Legacy v1 shape: a bare string array with no retirement count.
			const strings = persisted.filter((value): value is string => typeof value === "string")
			return strings.length === persisted.length
				? { kind: "known", retained: strings, retiredCount: 0 }
				: { kind: "unknown" }
		}
		if (typeof persisted === "object") {
			const envelope = persisted as { v?: unknown; retained?: unknown; retiredCount?: unknown }
			const retained = envelope.retained
			const retiredCount = envelope.retiredCount
			if (
				envelope.v === 2 &&
				Array.isArray(retained) &&
				retained.every((value) => typeof value === "string") &&
				typeof retiredCount === "number" &&
				Number.isFinite(retiredCount) &&
				retiredCount >= 0
			) {
				return { kind: "known", retained: retained as string[], retiredCount }
			}
		}
		return { kind: "unknown" }
	}

	/** TRUE iff the single bounded attempt was ALREADY counted (fail closed). */
	private hasReconciliationAttempt(occurrence: string): boolean {
		if (this.lifecycleReconciliationAttempts.has(occurrence)) return true
		const budget = this.readReconciliationBudget()
		if (budget.kind === "unknown") return true
		if (budget.retained.includes(occurrence)) return true
		// Identities were retired by eviction: one that is not retained may be
		// among them, so the allowance is spent (monotone, no renewal).
		return budget.retiredCount > 0
	}

	/** COUNT the attempt BEFORE the observation: the budget is monotone. */
	private recordReconciliationAttempt(occurrence: string): void {
		this.lifecycleReconciliationAttempts.add(occurrence)
		const stateManager = this.options.stateManager
		if (!stateManager) return
		try {
			const budget = this.readReconciliationBudget()
			if (budget.kind === "unknown") {
				// Cannot read the durable record coherently: do NOT overwrite it
				// with a record that would erase the retirement evidence. The
				// in-process count above already spent this occurrence, and the
				// unknown durable budget keeps every occurrence fail-closed.
				return
			}
			if (budget.retained.includes(occurrence)) return
			const combined = [...budget.retained, occurrence]
			const overflow = Math.max(0, combined.length - SdkSessionEventCoordinator.RECONCILIATION_ATTEMPT_CAP)
			const retained = overflow > 0 ? combined.slice(overflow) : combined
			stateManager.setGlobalStateBatch({
				clineLifecycleReconciliationAttempts: {
					v: 2,
					retained,
					retiredCount: budget.retiredCount + overflow,
				},
			})
		} catch {
			// A persistence failure must never GRANT a second attempt: the
			// in-process record above already counted it.
		}
	}

	/**
	 * ACT-CLINEMM-OPD-03-C4 — R1/E21: THE BOUNDED OWNER-BOUND RECONCILIATION
	 * OVER A REAL, DISTINCT OBSERVATION BOUNDARY.
	 *
	 * WHAT WAS WRONG. The predecessor bounded reconciliation evaluated the
	 * accepted applied-stop decision, and on an integrity fault IMMEDIATELY
	 * evaluated it AGAIN, synchronously, with the SAME fixed inputs
	 * (`markerAppliedStop ?? turnAppliedStopRecord()`). JavaScript runs a job
	 * to completion, so two reads inside one job can never be two
	 * OPERATIONAL OBSERVATIONS: the attempt was spent on a read that could
	 * not see a fact the runtime committed after the terminal event.
	 *
	 * WHAT THIS DOES INSTEAD.
	 *   - The immediate evaluation uses the ingress facts (unchanged).
	 *   - On an integrity fault with an INDEPENDENTLY KNOWN accepted
	 *     occurrence, the single attempt is RESERVED DURABLY FIRST
	 *     (`recordReconciliationAttempt`), then ONE read-only observation is
	 *     admitted in a LATER job through the owner-bound operational source
	 *     (`readOwnedOperationalAppliedStop`), and the ACTUAL compiled Elm
	 *     decision is re-entered on what that observation RETURNED.
	 *   - Before the recovered decision is committed, the current accepted
	 *     identity is re-validated: a committed terminal phase or a
	 *     superseded occurrence makes the deferred decision a NO-OP (I12).
	 *   - Without a retained operational source there is no observation
	 *     boundary at all, so the budget is honestly reported EXHAUSTED —
	 *     never a fabricated observation and never a second attempt.
	 */
	private resolveAcceptedAppliedStop(
		expectedOccurrence: string | undefined,
		markerAppliedStop: import("@cline/shared").AgentAppliedStopRecord | undefined,
		commit: (decision: AcceptedAppliedStopDecision) => void,
	): void {
		const first = this.evaluateAcceptedAppliedStop(expectedOccurrence, markerAppliedStop)
		if (first.kind !== "fault") {
			commit(first)
			return
		}
		// A diagnosis integrity fault is NOT a stop cause: it establishes no
		// applied stop, no terminality and NO actionable pause (I11).
		if (expectedOccurrence === undefined || expectedOccurrence.length === 0) {
			// No accepted occurrence: the event cannot be tied to the current
			// owner, so it is rejected as a NO-OP rather than reconciled.
			commit({ kind: "fault", fault: first.fault, reconciliation: "no_owner" })
			return
		}
		if (this.hasReconciliationAttempt(expectedOccurrence)) {
			commit({ kind: "fault", fault: first.fault, reconciliation: "exhausted" })
			return
		}
		if (this.options.readOwnedOperationalAppliedStop === undefined) {
			// No retained owner-bound operational source: no distinct
			// observation boundary exists, so no reconciliation is admitted.
			commit({ kind: "fault", fault: first.fault, reconciliation: "exhausted" })
			return
		}
		// RESERVE BEFORE THE EFFECT: durable and monotone per occurrence.
		this.recordReconciliationAttempt(expectedOccurrence)
		const deadlineMs = Math.max(
			1,
			Math.floor(this.options.lifecycleReconciliationDeadlineMs ?? SdkSessionEventCoordinator.RECONCILIATION_DEADLINE_MS),
		)
		const observedOccurrence = expectedOccurrence
		// ONE observation, in a LATER job: the only boundary at which a fact
		// committed by the runtime after the terminal ingress is observable.
		setTimeout(() => {
			const observed = this.readOwnedOperationalAppliedStop(observedOccurrence)
			const recheck = this.evaluateAcceptedAppliedStop(observedOccurrence, observed ?? markerAppliedStop)
			// Re-validate the CURRENT accepted identity before commit (I12): a
			// committed terminal phase or a superseded occurrence makes this a
			// NO-OP — a straggler can never change a committed outcome.
			const committedPhase = this.options.getTurnPhase?.()
			const authoritativeTerminal =
				committedPhase === "resumable" ||
				committedPhase === "terminal_non_success" ||
				committedPhase === "error" ||
				committedPhase === "completed"
			if (authoritativeTerminal || !this.isTerminalOccurrenceAuthorized(observedOccurrence)) return
			if (recheck.kind !== "fault") {
				commit(recheck)
				return
			}
			commit({ kind: "fault", fault: recheck.fault, reconciliation: "exhausted" })
		}, deadlineMs)
	}

	/** Read the retained owner-bound operational fact, fail-closed. */
	private readOwnedOperationalAppliedStop(occurrence: string): import("@cline/shared").AgentAppliedStopRecord | undefined {
		try {
			return this.options.readOwnedOperationalAppliedStop?.(occurrence)
		} catch {
			// An unreadable operational source is an ABSENT observation, never a
			// fabricated applied-stop fact.
			return undefined
		}
	}

	/**
	 * ACT-CLINEMM-OPD-03-C3 — THE BOUNDED, READ-ONLY RECONCILIATION.
	 *
	 * Re-reads the authoritative retained facts for the accepted occurrence
	 * and re-runs the ACTUAL compiled Elm decision. It reads; it never
	 * synthesises evidence and never substitutes another occurrence.
	 */
	private evaluateAcceptedAppliedStop(
		expectedOccurrence: string | undefined,
		markerAppliedStop?: import("@cline/shared").AgentAppliedStopRecord,
	): AcceptedAppliedStopDecision {
		try {
			const sessionId = this.options.sessions.getActiveSession?.()?.sessionId
			// ACT-CLINEMM-OPD-03-C3 — the runtime's OWN committed applied-stop
			// fact for THIS terminal event, when the event carried one. It
			// crosses the operational path independently of diagnostic
			// tracing, so the kernel reaches the SAME decision with
			// diagnostics OFF or ON (I10). The Elm kernel remains the SOLE
			// classification authority: this only supplies the fact.
			//
			// The deferred-Q5 release carries the fact on its MARKER (the
			// translator state is turn-scoped and may already be cleared), so
			// the marker-borne fact is admitted when present and the
			// turn-scoped one otherwise.
			const operationalAppliedStop = markerAppliedStop ?? this.options.messageTranslatorState.turnAppliedStopRecord?.()
			const resolution = resolvePauseCauseForWriter(
				RUNTIME_INTERRUPTION_WRITER,
				sessionId,
				expectedOccurrence,
				undefined,
				operationalAppliedStop,
				// ACT-CLINEMM-OPD-03-C3 — I10: the LIFECYCLE CLASSIFICATION route
				// admits the operational applied-stop fact ONLY. A retained
				// diagnostic snapshot may never be reconstructed into applied-stop
				// or terminal authority here. (The incumbent OPD-01 pause-reason
				// PROJECTION route keeps its own evidence contract.)
				"operational_only",
			)
			// The runtime's OWN committed applied-stop fact travels WITH the
			// diagnosis it produced, so a DEFERRED decision can never lose the
			// fact to a cleared turn state (I10/I12: the fact is carried, not
			// re-read late and never re-invented).
			const carriedAppliedStop = operationalAppliedStop !== undefined ? { appliedStop: operationalAppliedStop } : {}
			if (resolution === undefined) return { kind: "unresolved", ...carriedAppliedStop }
			// An integrity fault keeps `cause: "unavailable"` — it establishes no
			// stop cause and authorizes nothing (I11).
			if (resolution.diagnosis?.kind === "integrity_fault") {
				return {
					kind: "fault",
					fault: resolution.diagnosis.fault,
					reconciliation: "pending",
					...carriedAppliedStop,
				}
			}
			if (resolution.diagnosis?.kind !== "caused") return { kind: "unresolved", ...carriedAppliedStop }
			return { kind: "caused", cause: resolution.cause, ...carriedAppliedStop }
		} catch {
			// A failed bridge invocation cannot admit success, resume or a forged
			// applied terminal outcome: fail closed. It is reported as a
			// kernel/bridge fault so the bounded reconciliation can arbitrate it
			// (I11/I12) instead of the fault admitting a pause.
			return { kind: "fault", fault: "KernelExecutionFailure", reconciliation: "pending" }
		}
	}

	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
	 * (PTWCR01C01): TRUE iff the CURRENTLY COMMITTED phase is the
	 * `resumable` that THIS coordinator published on the BCB hold path
	 * (the `session-event-bcb-hold-resumable` writer).
	 *
	 * WHY THIS EXISTS — the straggler-guard collision:
	 *   The turn-complete straggler guard preserves a committed
	 *   `resumable` when the session is not running, because the
	 *   CANCEL path sets `resumable` before aborting and a straggling
	 *   turn-complete must not clobber it.
	 *
	 *   The BCB-hold `resumable` has a DIFFERENT cause (the completion
	 *   is HELD, not the run cancelled), but the SAME phase value. If
	 *   the guard cannot tell them apart, a LATER legitimate
	 *   completion attempt (the held obligation is consumed, the agent
	 *   re-issues `submit_and_exit`) is suppressed as a "cancel
	 *   straggler" — the C10 `task_completion_committed` never
	 *   happens, and the task strands in `resumable` forever. That is
	 *   the EXACT regression this flag prevents.
	 *
	 *   The flag is set ONLY by the BCB-hold write and is CLEARED by
	 *   ANY other phase write, so it can never outlive the `resumable`
	 *   it describes. It is cleared on the same epoch/session
	 *   supersession boundary as the deferred marker.
	 */
	private bcbHoldResumablePublished = false

	/**
	 * ACT-CLINEMM-EAC-TOCA-C1 — CAUSAL-IDENTITY SUCCESSOR-ADMISSION GENERATION.
	 *
	 * Monotonic coordinator-private counter that advances every time a
	 * successor ACTIVE run is ADMITTED into the `streaming` phase by the
	 * `pending_prompt_submitted` writer — whether the host-owned BCB
	 * continuation OR an independent user prompt (both write `streaming`
	 * under `session-event-pending-prompt-submitted`).
	 *
	 * WHY THIS EXISTS (causal identity, not authority presence).
	 * `applyBlockedCompletionContinuationOutcome` runs in the `.then` of an
	 * ASYNCHRONOUS enqueue decision. The verdict it carries was decided for
	 * the held episode that was current AT DECISION TIME; between the
	 * decision and its application a successor run may legitimately be
	 * ADMITTED. Once a successor is admitted, that earlier verdict has LOST
	 * causal authority and must not revoke the successor.
	 *
	 * A Boolean "successor admitted" presence flag cannot express this: it
	 * is also true for an INDEPENDENT prompt, and it cannot tell a STALE
	 * verdict (decided before the admission) from a CURRENT verdict (decided
	 * AFTER it) that happens to be applied while the committed phase is
	 * `streaming` because the BCB hold legitimately suppressed `resumable`
	 * (preserved `observation_unavailable` reason; eac02 R02). The committed
	 * phase/writer/epoch alone are identical in those two witnessed states.
	 *
	 * The generation is a CAUSAL counter, not epoch/writer/chronology: the
	 * verdict captures the value at decision time (alongside the captured
	 * session/task/epoch identity triple) and the apply boundary refuses
	 * whenever the live generation has advanced since the capture.
	 *
	 * LIFETIME: this is an ever-increasing count scoped to the coordinator
	 * instance. It is never reset to 0 (a reset would let an old capture
	 * match a future admission); correctness relies only on inequality, so
	 * the counter cannot leak authority across episodes.
	 */
	private bcbSuccessorAdmissionGeneration = 0

	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-SESSION-LIFECYCLE01-CORRECTION03-MCP-TOOL-RESTART-CAUSAL-REPRODUCTION:
	 *
	 * Test-only accessor exposing the marker state. Production wiring in
	 * `SdkController` mirrors this via the `isDeferredCompletionOutstanding`
	 * predicate on `SdkSessionRebuildScheduler`. The marker is the source
	 * of truth for "the deferred completion obligation is still being
	 * held by the BCB01 §0.1 conservation predicates" — the rebuild
	 * scheduler's drain must wait for it to clear before firing any
	 * passive rebuild that clears `activeSession`.
	 */
	isDeferredCompletionBarrierOutstandingForTesting(): boolean {
		return this.deferredCompletionBarrier !== undefined
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03 /
	 * CORRECTION04:
	 *
	 * Bounded single-key marker for the completion-continuation
	 * enqueue. Stores the LAST `(sessionId, taskId, epoch)` triple
	 * for which the continuation was enqueued; any future trigger
	 * with the same triple is suppressed. A single string slot is
	 * `O(1)` memory regardless of coordinator lifetime — the
	 * earlier Set-based implementation grew unboundedly across
	 * epoch advances (P1 halt surfaced by
	 * HALT_FINALIZATION_TRIGGER_AT_WRONG_TRANSITION).
	 *
	 * Format: `${sessionId}|${taskId ?? "(none)"}|${epoch}`.
	 * On epoch supersession, the next trigger's key is naturally
	 * different (the new epoch), so the dedupe correctly allows
	 * the next continuation. No explicit cleanup needed.
	 */
	private lastCompletionContinuationSessionEpoch: string | undefined

	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01:
	 *
	 * Canonical sorted snapshot of the held-job-ids set that produced
	 * the LAST successful enqueue through this coordinator. Stored
	 * separately from `lastCompletionContinuationControlFingerprint` so
	 * the stall discriminator can perform a SET comparison (pure
	 * superset ⇒ no progress ⇒ stall) rather than a coarse
	 * string-equality check. The pre-fix fingerprint included the
	 * held count and the raw sorted IDs, so a passive superset
	 * accumulation (new background terminals arriving while the model
	 * has no observation capability) would shift the fingerprint and
	 * BYPASS the stall detector. Storing the sorted set explicitly
	 * closes the LIVE stalled-rearm-loop defect.
	 *
	 * Cleared by `clearCompletionContinuationSentForTesting` (test
	 * backdoor). Not cleared on epoch advance — a stall across an
	 * epoch is a stall, regardless of epoch bump (BIND_TIMEs).
	 *
	 * `undefined` means "no prior successful enqueue"; the first
	 * enqueue is always permitted.
	 */
	// biome-ignore lint/correctness/noUnusedPrivateClassMembers: written by the production code (L1907 / L1962)
	private lastCompletionContinuationControlFingerprint: string | undefined

	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01:
	 *
	 * Canonical sorted snapshot of the held-job-ids set that produced
	 * the LAST successful enqueue through this coordinator. Stored
	 * separately from `lastCompletionContinuationControlFingerprint` so
	 * the stall discriminator can perform a SET comparison (pure
	 * superset ⇒ no progress ⇒ stall) rather than a coarse
	 * string-equality check. The pre-fix fingerprint included the
	 * held count and the raw sorted IDs, so a passive superset
	 * accumulation (new background terminals arriving while the model
	 * has no observation capability) would shift the fingerprint and
	 * BYPASS the stall detector. Storing the sorted set explicitly
	 * closes the LIVE stalled-rearm-loop defect.
	 *
	 * Cleared by `clearCompletionContinuationSentForTesting` (test
	 * backdoor). Not cleared on epoch advance — a stall across an
	 * epoch is a stall, regardless of epoch bump (BIND_TIMEs).
	 *
	 * `undefined` means "no prior successful enqueue"; the first
	 * enqueue is always permitted.
	 */
	private lastCompletionContinuationHeldSetSorted: readonly string[] | undefined

	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-G:
	 * monotonic, coordinator-local counter that mints a unique
	 * `submitId` per C9 (`submit_and_exit_seen`) event creation.
	 * One C9 event → one submitId; two C9 events → two distinct
	 * submitIds. BCB hold/release does NOT mint a new submitId
	 * (the C9 is the only event-creating seam).
	 */
	private nextSubmitEventId = 0

	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-H:
	 * monotonic, coordinator-local counter that mints a unique
	 * `completionId` per C10 completion event
	 * creation. One C10 → one completionId; two real C10 commits
	 * → two distinct completionIds. Presentation, reopen, and BCB
	 * do NOT mint completionIds (the C10 is the only event-creating
	 * seam).
	 */
	private nextCompletionCommitEventId = 0

	/**
	 * ACT-CLINEMM-CTX-01-C1 (R09) — the session-event usage payload carries NO
	 * source occurrence identity, so the intake must NOT mint one from
	 * delivery order. Each delivery is admitted as an UNIDENTIFIED
	 * observation: it contributes to the measurement planes, and the
	 * logical-request count stays `unavailable` on this route. No counter is
	 * kept here any more — a delivery-ordinal key would have claimed a
	 * request identity that does not exist.
	 */

	/**
	 * ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
	 * (C9C10CDAP01):
	 *
	 * The completion row the coordinator ACTUALLY PUBLISHED for the
	 * current turn, PENDING its C10 completion-commit.
	 *
	 * The row is published at the completion tool's `content_end`
	 * WITHOUT the `isAuthoritativelyCompletedResult` marker: the
	 * authority to commit the task's completion is decided LATER, at
	 * turn end, by the Elm completion authority. The C10 COMMIT then
	 * promotes this row (same `ts`) by adding the marker.
	 *
	 * The coordinator is the only component that knows whether the row
	 * survived the message-layer completion filter:
	 *   - The BCB (TS-predicate) hold path REMOVES the row from the
	 *     published set, so nothing is tracked here and there is
	 *     nothing to promote.
	 *   - The Elm HOLD / FAILURE path KEEPS the row in the published
	 *     set, so it IS tracked here — and the C10 commit is
	 *     suppressed, so the marker is never published.
	 *
	 * Tracking the PUBLISHED row (rather than reading it back from the
	 * message store) keeps the promotion exact: it can never resurrect
	 * a row the filter deliberately suppressed.
	 *
	 * Cleared when the turn outcome is cleared, so a promotion can
	 * never reach back into a previous turn's row.
	 */
	private pendingCompletionAuthorityRow: ClineMessage | undefined

	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (F09 / F01a): the IMMUTABLE identity
	 * of the completion proposal currently eligible for an authority decision.
	 *
	 * The predecessor held the proposal id and its episode in two MUTABLE fields
	 * and re-derived the session/task from the ACTIVE session at RECORD time, so
	 * a record could in principle be attributed to whichever proposal happened to
	 * be current when the write ran. The identity is therefore captured ONCE, at
	 * the proposal's own `content_end` seam, as a single immutable value: the
	 * session, task, proposal id and episode epoch travel together and are never
	 * re-derived later.
	 */
	private completionProposalIdentity: CompletionProposalIdentity | undefined
	private observeCompletionProposal(toolCallId: string | undefined): void {
		if (!toolCallId) return
		if (this.completionProposalIdentity?.completionId === toolCallId) return
		const sessionId = this.options.sessions.getActiveSession()?.sessionId
		if (!sessionId) return
		this.completionProposalIdentity = {
			sessionId,
			taskId: this.options.getTask?.()?.taskId ?? sessionId,
			completionId: toolCallId,
			episodeEpoch: this.options.messageTranslatorState.getMinter().epoch,
		}
	}

	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): record the coordinator's OWN
	 * completion-authority decision durably.
	 *
	 * CONTRACT.
	 *   - The decision is UNCHANGED here. This only OBSERVES what the authority
	 *     already decided (a registered HOLD marker / a performed COMMIT) and
	 *     asks the host to make that fact durable.
	 *   - The identity is the proposal's own completion tool-call id. Without a
	 *     real proposal id there is nothing to attribute, so nothing is written
	 *     (an unnamed record could not be matched by the identity-bound reader).
	 *   - The persistence result is CONSUMED: a failed / unsupported write is
	 *     logged truthfully and never reported as durability. In-memory presence
	 *     is not consulted as proof of persistence.
	 *   - It NEVER throws: a durability failure must not change the authority
	 *     decision or the task outcome (the write is fire-and-observe).
	 */
	private recordCompletionAuthorityProvenance(state: CompletionProvenance["state"], reason?: string): void {
		const recorder = this.options.recordCompletionProvenance
		if (!recorder) return
		// F09 / F01a: the identity was captured ONCE at the proposal's own
		// `content_end` seam (see `observeCompletionProposal`). Nothing here is
		// re-derived from the CURRENT session, task or episode, so a record can
		// never be attributed to a different proposal that became current later.
		const proposal = this.completionProposalIdentity
		if (!proposal) return
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C05 / F09) — MEASURED RESULT.
		//
		// Binding the record to the DEFERRED BARRIER's proposal id was tried and
		// REJECTED by execution: the barrier outlives the decision it defers, so
		// every subsequent decision was re-attributed to the older proposal
		// (observed sequence `A:held, A:committed, A:held` for a real A-held →
		// B-committed lifecycle) and six previously green identity witnesses
		// regressed. The barrier therefore carries the obligation's proposal id as
		// CORRELATION evidence only.
		//
		// Attribution itself stays bound to the immutable identity captured at the
		// proposal's OWN `content_end` seam: a decision can only be recorded
		// against the proposal that was current when it was decided, and a delayed
		// persistence write can never re-attribute it (see witness Q02).
		const completionId = proposal.completionId
		const provenance: CompletionProvenance = {
			...proposal,
			completionId,
			state,
			...(reason !== undefined ? { reason } : {}),
		}
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C03 / F10): PRODUCTION-OWNED
		// RECOVERY of a retryable persistence failure.
		//
		// The SDK writer's contract is "an unacknowledged write leaves durability
		// pending; the next identical observation retries it". Historically
		// production never presented that next observation — it only logged — so a
		// transient failure could permanently lose a required authority fact.
		//
		// Recovery happens HERE, in production control flow, at the SAME immutable
		// identity: it re-persists a decision the authority already made, so it
		// cannot create an authority decision, a model request or a continuation
		// prompt. The budget is bounded (no unbounded loop) and a persistent
		// failure stops truthfully: the record stays absent, which the reader
		// classifies as INCOMPLETE history — never as positive authority.
		const maxAttempts = Math.max(1, this.options.completionProvenanceRecovery?.maxAttempts ?? 3)
		const retryDelayMs = Math.max(0, this.options.completionProvenanceRecovery?.retryDelayMs ?? 250)
		const attempt = (remaining: number): void => {
			void recorder(provenance).then(
				(result) => {
					if (result.kind === "persisted" || result.kind === "already_persisted") return
					const retryable = result.kind === "failed" && result.retryable
					if (retryable && remaining > 1) {
						Logger.warn(
							`[SdkController] completion-authority provenance was NOT durably recorded (state=${state}, completionId=${completionId}, kind=failed, retryable=true); retrying the same observation (${remaining - 1} attempt(s) remaining)`,
						)
						// `unref` where available: a pending recovery timer must never
						// keep the host process alive.
						const timer = setTimeout(() => attempt(remaining - 1), retryDelayMs)
						;(timer as { unref?: () => void }).unref?.()
						return
					}
					Logger.warn(
						`[SdkController] completion-authority provenance was NOT durably recorded (state=${state}, completionId=${completionId}, kind=${result.kind}${
							result.kind === "failed" ? `, retryable=${String(result.retryable)}` : ""
						}); the authority decision stands and history is truthfully INCOMPLETE`,
					)
				},
				(error) => {
					Logger.warn(
						`[SdkController] completion-authority provenance recorder rejected (state=${state}, completionId=${completionId}): ${
							error instanceof Error ? error.message : String(error)
						}`,
					)
				},
			)
		}
		attempt(maxAttempts)
	}

	/**
	 * ACT-CLINEMM-BJCC-07-C1 (W4) — SUPERSEDED PROVISIONAL COMPLETION ROWS.
	 *
	 * ONE logical task completion may legitimately produce SEVERAL provisional
	 * completion SUBMISSIONS (a held attempt, then an amended attempt once the
	 * required observation / pending prompt is satisfied). Only the last one is
	 * authorized, so only that one becomes the authoritative visible report.
	 *
	 * The rows displaced from `pendingCompletionAuthorityRow` are retained here
	 * for the CURRENT turn so that, at the moment the authorized row is
	 * promoted, they stop presenting as terminal completion reports. Their TEXT
	 * is preserved verbatim (the row is demoted to an ordinary assistant text
	 * row, same `ts`, upserted in place) — the first report's substantive
	 * information is conserved, never deleted.
	 *
	 * BOUNDED SCOPE. This is per-turn supersession bookkeeping at the ONE
	 * existing completion-authority seam. It is not a completion authority, not
	 * a deduplication registry, and it never touches a historical row from a
	 * previous turn or epoch. It is cleared with `pendingCompletionAuthorityRow`.
	 */
	private supersededCompletionAuthorityRows: ClineMessage[] = []

	/**
	 * ACT-CLINEMM-LIFECYCLE-TRACEABILITY-01: the decision id is created
	 * only after the authority provider returns a closed decision. It is
	 * carried through the request/commit/promotion stages by the actual
	 * execution path, so the trace does not reconstruct causality from
	 * timestamps or shared task identity.
	 */
	private pendingLifecycleDecisionId: string | undefined

	private lifecycleTraceContext(): LifecycleTransitionTraceContext {
		return {
			taskId: this.options.getTask?.()?.taskId ?? "",
			turnSeq: this.options.messageTranslatorState.getMinter().epoch,
			decisionId: this.pendingLifecycleDecisionId ?? "unobserved",
		}
	}

	/**
	 * ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
	 * (CFC10AR01 -- R4): the FINAL-ADMISSION containment revalidation.
	 *
	 * WHY a revalidation is needed: `checkElmCompletionAuthority`
	 * AWAITS `flushElmAuthorityForSession` before it reads the Elm
	 * decision. That await is a real time-of-check/time-of-use
	 * interval between the barrier's containment read and the final
	 * `setTurnPhase("completed", …)` effect: a containment failure
	 * published DURING the flush would be invisible to the earlier
	 * read and the commit would proceed over an unresolved
	 * containment failure.
	 *
	 * The safety property is narrow and does NOT redesign the Elm gate
	 * or the lifecycle scheduler:
	 *
	 *   an unresolved containment failure KNOWN AT THE ACTUAL COMMIT
	 *   BOUNDARY cannot be ignored merely because an EARLIER read was
	 *   clean.
	 *
	 * This helper re-reads the SAME owner-scoped classifier at the
	 * commit boundary. It performs NO provider call (no second Elm
	 * consult, no second BCB read): it re-reads the already-wired
	 * per-job projection maps, which the host mutates synchronously
	 * when a job terminalizes. The existing session/task/epoch
	 * identity checks are UNCHANGED — this helper does not replace
	 * them, it only adds the containment fact to the set of facts that
	 * must hold at the commit boundary.
	 *
	 * @param sessionId the session whose jobs are in scope.
	 * @returns the jobIds whose containment failure is unresolved and
	 *   owned by `sessionId` (empty when the commit is admissible).
	 */
	private unresolvedContainmentFailuresAtCommitBoundary(sessionId: string): string[] {
		const containmentLedgerDetailCommit = newContainmentLedgerDetail()
		const unresolvedAtCommit = this.unresolvedContainmentFailuresForOwner(
			this.options.getBackgroundCommandJobStates?.(),
			this.options.getBackgroundCommandJobOwners?.(),
			sessionId,
			containmentLedgerDetailCommit,
		)
		// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01
		// (CLCR01): capture the EXACT blocking job id set and
		// each blocker's ownership class at the commit boundary.
		// This is the LAST authoritative read before the commit,
		// so it is the record that proves whether the failure
		// was still unresolved at admission time.
		this.captureContainmentLedgerBlockingSet(sessionId, "commit_boundary", unresolvedAtCommit, containmentLedgerDetailCommit)
		return unresolvedAtCommit
	}

	/**
	 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
	 * (HOTS-01-C01) — C2 REPAIR: the commit-boundary revalidation of the
	 * UNRECOVERABLE SETTLED observations.
	 *
	 * WHY THIS IS NEEDED. The `capacity_refused` disposition records a
	 * job whose terminal fact was OBSERVED but refused at capacity. When
	 * the capacity-drop receipt is also gone, the observed fact is no
	 * longer recoverable by ANY path — the model's `command_status` can
	 * never return it.
	 *
	 * The host-owned settlement releases that observation and RETAINS
	 * the verdict, but the retained verdict was not consulted by any
	 * completion gate: the containment classifier reads the
	 * controller-level projection map, where a capacity-refused job never
	 * appears (its containment was proven `gone`, so it was never
	 * classified `containment_failed`). The held obligation is gone from
	 * the held set once settled, so NOTHING held the completion commit:
	 * the run completed SUCCESSFULLY while the owner's terminal fact was
	 * permanently unrecoverable.
	 *
	 * WHAT THIS READS. The owner's unrecoverable SETTLED observations —
	 * the terminal facts the host-owned settlement released because they
	 * could never be delivered.
	 *
	 * WHY THE COMMIT BOUNDARY. This is the SAME boundary the
	 * containment revalidation uses: it is the last authoritative read
	 * before the commit, so a deficiency that appears during the Elm
	 * authority flush cannot slip through. No provider call is made and
	 * no second Elm consult is performed.
	 *
	 * CONSERVATION. The read does NOT consume anything: the per-job
	 * verdict stays retained, the deficiency stays visible, and explicit
	 * operator recovery remains available.
	 */
	private unrecoverableSettledObservationsAtCommitBoundary(sessionId: string): string[] {
		const unrecoverableSettled =
			this.options.getUnrecoverableSettledOwnedTerminalJobIds?.(sessionId, this.options.getTask?.()?.taskId) ?? []
		return [...unrecoverableSettled]
	}

	/**
	 * ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
	 * (CFC10AR01): the shared, owner-scoped containment classifier.
	 *
	 * FACT: a background job whose terminal postcondition was NOT
	 * `gone` is classified `containment_failed`. Its process group was
	 * NEVER proven reaped. The `CommandJobManager` removes the job from
	 * its ACTIVE map on BOTH the clean path and the containment-failure
	 * path, so "the active map is empty" proves NOTHING about process
	 * safety — and neither does "the terminal observation was
	 * consumed". Observation accounting is a DIFFERENT fact from
	 * process-containment safety.
	 *
	 * This helper is the SINGLE computation of that fact. It is PURE
	 * (no state mutation, no diagnostic side effects) and it PRESERVES
	 * the Q5 (PHCF01 / PHCF17) semantics exactly:
	 *
	 * | input                                          | classification |
	 * |------------------------------------------------|----------------|
	 * | clean terminal job                              | does not block |
	 * | `containment_failed`, matching session          | BLOCKS         |
	 * | `containment_failed`, foreign session           | does not block |
	 * | `containment_failed`, unknown owner             | BLOCKS (fail closed) |
	 * | `containment_failed`, owner map unavailable      | BLOCKS (fail closed) |
	 * | multiple jobs, at least one matching failure    | BLOCKS         |
	 * | no failure entries                              | does not block |
	 *
	 * The distinction between an ABSENT authority input and a KNOWN
	 * failed-containment entry is preserved:
	 *   - an ABSENT state map (`jobStates === undefined`) means the
	 *     authority input is not wired at all — there is no entry to
	 *     classify, so nothing blocks (this is the pre-PHCF01
	 *     behavior, and it is NOT the same as "the owner map is
	 *     absent while a `containment_failed` entry exists").
	 *   - an ABSENT owner map (`jobOwners === undefined`) while a
	 *     `containment_failed` entry DOES exist means the owner
	 *     discriminator is unavailable — the entry cannot be proven
	 *     foreign, so it is RETAINED (fail closed). This is the
	 *     pre-PHCF17 UNSCOPED behavior and it is deliberately kept.
	 *
	 * OWNERSHIP IS NEVER DERIVED from whichever task/session happens to
	 * be selected after the job has terminalized: the owner identity
	 * comes from the job's OWN recorded owner session id
	 * (`CommandJob.ownerSessionId`), captured at job construction.
	 *
	 * @param jobStates the per-job terminal projection map (the
	 *   `getBackgroundCommandJobStates` authority input).
	 * @param jobOwners the per-job owner session id map (the
	 *   `getBackgroundCommandJobOwners` authority input).
	 * @param activeSessionId the session whose jobs are in scope.
	 * @returns the jobIds whose containment failure is UNRESOLVED and
	 *   OWNED BY `activeSessionId` (possibly empty). An empty result
	 *   means the completion is NOT blocked by containment.
	 */
	private unresolvedContainmentFailuresForOwner(
		jobStates: Record<string, string> | undefined,
		jobOwners: Record<string, string | undefined> | undefined,
		activeSessionId: string,
		/**
		 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01):
		 * OPTIONAL detail accumulator. When supplied, the classifier
		 * fills it with the OWNERSHIP CLASSIFICATION of every
		 * containment-failure entry it observed, plus the total
		 * population and the number excluded as provably foreign.
		 *
		 * This keeps the classifier the SINGLE containment predicate
		 * (exactly ONE comparison against the `containment_failed`
		 * state, exactly ONE definition) while letting the diagnostic
		 * ledger capture the EXACT blocking set and its per-entry
		 * ownership class WITHOUT re-deriving the classification.
		 *
		 * The accumulator is WRITE-ONLY from the classifier's
		 * perspective and has NO effect on the returned value: the
		 * semantic behavior of the classifier is UNCHANGED.
		 */
		ledgerDetail?: ContainmentLedgerDetail,
	): string[] {
		// The authority input is ABSENT: there is no per-job
		// classification to consult, so nothing blocks. This is
		// distinct from "the classification exists but its owner is
		// unknown" (handled below).
		if (!jobStates) {
			return []
		}
		return Object.entries(jobStates)
			.filter(([jobId, reason]) => {
				if (reason !== "containment_failed") {
					return false
				}
				// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01):
				// Record the total population and the per-entry ownership
				// class as the entries are classified. This is a pure
				// observation of the SAME decision the filter makes.
				if (ledgerDetail) {
					ledgerDetail.totalContainmentFailureEntries += 1
					const ownershipClass = classifyContainmentOwnershipClass(jobOwners, jobId, activeSessionId)
					ledgerDetail.ownershipClassesByJobId.set(jobId, ownershipClass)
					if (ownershipClass === "foreign_owner") {
						ledgerDetail.foreignOwnerEntriesExcluded += 1
					}
				}
				if (!jobOwners) {
					// The owner map is not wired: preserve the
					// pre-PHCF17 UNSCOPED fail-closed behavior.
					return true
				}
				const ownerSessionId = jobOwners[jobId]
				if (ownerSessionId === undefined) {
					// UNKNOWN owner: fail closed, retain the
					// obligation (it cannot be proven foreign).
					return true
				}
				return ownerSessionId === activeSessionId
			})
			.map(([jobId]) => jobId)
	}

	/**
	 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01).
	 *
	 * The DIAGNOSTIC COMPANION to `unresolvedContainmentFailuresForOwner`.
	 *
	 * The shared classifier answers a yes/no question: "which job ids
	 * block?" This helper answers the FOLLOW-UP question the
	 * containment ledger must be able to answer: "WHY does each one
	 * block, and what is the full population it was drawn from?"
	 *
	 * It does NOT re-derive the classification — it asks the SHARED
	 * classifier for the blocking set and collects the ownership
	 * classes the classifier recorded into the detail accumulator
	 * during that very computation. The classifier therefore remains
	 * the SINGLE containment predicate: exactly ONE definition and
	 * exactly ONE comparison against the `containment_failed` state.
	 *
	 * PURE: no state mutation, no diagnostic side effects, no provider
	 * call, no additional process signal.
	 */
	private buildContainmentLedgerRecord(
		blockingJobIds: readonly string[],
		detail: ContainmentLedgerDetail,
	): {
		readonly blockingJobIds: string[]
		readonly blockingOwnershipClasses: ContainmentOwnershipClass[]
		readonly totalContainmentFailureEntries: number
		readonly foreignOwnerEntriesExcluded: number
	} {
		const blockingOwnershipClasses: ContainmentOwnershipClass[] = []
		for (const jobId of blockingJobIds) {
			blockingOwnershipClasses.push(detail.ownershipClassesByJobId.get(jobId) ?? "unknown_owner")
		}
		return {
			blockingJobIds: [...blockingJobIds],
			blockingOwnershipClasses,
			totalContainmentFailureEntries: detail.totalContainmentFailureEntries,
			foreignOwnerEntriesExcluded: detail.foreignOwnerEntriesExcluded,
		}
	}

	/**
	 * ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01).
	 *
	 * Capture the containment-ledger JOIN record at a completion-hold
	 * boundary.
	 *
	 * The record names the EXACT blocking job id set (previously only
	 * a COUNT reached the flight recorder) and the ownership class of
	 * each blocker, so an operator can join the C10 blockers back to
	 * the per-job `containment_failure_classified` root-cause records
	 * emitted by the `CommandJobManager`.
	 *
	 * Every value is ALREADY EVALUATED: the classification is derived
	 * from the same authority inputs the production classifier reads,
	 * and no additional process signal or provider call is issued.
	 * The capture is a complete no-op when the BJLA seam is OFF.
	 *
	 * @param activeSessionId the session whose jobs were in scope.
	 * @param boundary which hold boundary produced the set.
	 */
	private captureContainmentLedgerBlockingSet(
		activeSessionId: string,
		boundary: "c10_completion_attempt" | "deferred_c10_reevaluation" | "q5_deferred_handoff" | "commit_boundary",
		blockingJobIds: readonly string[],
		detail: ContainmentLedgerDetail,
	): void {
		const ledger = this.buildContainmentLedgerRecord(blockingJobIds, detail)
		captureBackgroundJobLivenessAuthorityRecord({
			event: "containment_ledger_blocking_set",
			capturedAt: Date.now(),
			managerInstance: null,
			hostInstance: getDiagnosticHostId(this.options.getActiveSessionHost?.()?.sdkHost),
			activeSessionId,
			blockingJobIds: ledger.blockingJobIds,
			blockingOwnershipClasses: ledger.blockingOwnershipClasses,
			totalContainmentFailureEntries: ledger.totalContainmentFailureEntries,
			foreignOwnerEntriesExcluded: ledger.foreignOwnerEntriesExcluded,
			boundary,
		})
	}

	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	 * The Elm-authority decision provider, captured at construction.
	 * REQUIRED (no fallback). The provider is the real Elm runtime
	 * (`ElmAuthorityModule.getElmAuthorityCompletionDecision`) in
	 * production; tests inject their own. The legacy silent default-
	 * Authorize fallback is gone.
	 */
	private readonly getElmCompletionAuthorityDecision: (sessionId?: string) => ElmCompletionAuthorityDecision

	constructor(private readonly options: SdkSessionEventCoordinatorOptions) {
		this.translateSessionEvent = options.translateSessionEvent ?? translateSessionEvent
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
		// The option is required; do not fall back to a default-
		// Authorize. Tests must inject a provider.
		this.getElmCompletionAuthorityDecision = options.getElmCompletionAuthorityDecision
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: publish a
		// DIAGNOSTIC-ONLY coordinator instance identity so the
		// flight recorder can correlate records across the barrier
		// lifecycle. This id NEVER participates in the runtime
		// identity model, the marker, the epoch, or any protocol.
		setCompletionIncidentCoordinatorInstanceId(`coord-${++SdkSessionEventCoordinator.coordinatorInstanceCounter}`)
	}

	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
	 * Process-local monotonic counter backing the diagnostic
	 * coordinator instance id. Diagnostic only.
	 */
	private static coordinatorInstanceCounter = 0

	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
	 * Capture one causal record at a decision boundary.
	 *
	 * This is a thin, allocation-cheap wrapper over the shared
	 * recorder. It exists so the production call sites read as
	 * "this boundary produced a fact" and so the identity plumbing
	 * (sessionId / taskId / epoch) is uniform across every site.
	 *
	 * The recorder itself is a complete no-op when the diagnostic is
	 * disabled, so this method is safe to call unconditionally.
	 */
	private captureIncident(input: {
		readonly stage: Parameters<typeof recordCompletionIncident>[0]["stage"]
		readonly outcome: string
		readonly sessionId: string
		readonly taskId: string | undefined
		readonly epoch: number
		readonly predicates?: Parameters<typeof recordCompletionIncident>[0]["predicates"]
		readonly markerIdentity?: CompletionIncidentIdentity
		readonly activeIdentity?: CompletionIncidentIdentity
		readonly phaseWriter?: string
		readonly phase?: Parameters<typeof recordCompletionIncident>[0]["phase"]
		readonly detail?: Parameters<typeof recordCompletionIncident>[0]["detail"]
	}): void {
		recordCompletionIncident(input)
	}

	/**
	 * ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01 — the C8
	 * ACCEPTED-OWNER TERMINAL ADMISSION observation.
	 *
	 * WHAT IT IS
	 * ----------
	 * A compact, read-only observation of the admission DECISION that the
	 * coordinator has ALREADY made: the independently accepted owner
	 * occurrence, the incoming terminal occurrence as it actually was (each
	 * recorded ABSENT when it was absent) and the verdict itself. It is
	 * emitted through the INCUMBENT completion-incident flight recorder, so
	 * it inherits that recorder's DEFAULT_OFF gate, its bounded per-task
	 * capsule ring, its explicit loss accounting and its privacy projection.
	 *
	 * WHAT IT IS NOT
	 * --------------
	 * It carries no authority. It cannot admit, refuse, bind, rebind or
	 * mutate any occurrence, generation, phase or lifecycle state, and it
	 * never supplies a missing identity to anything. The identity values
	 * recorded here are SOURCE-HELD identifiers used ONLY for correlation.
	 * An absent occurrence stays absent: it is NEVER backfilled from the
	 * accepted owner, from current host state, or from a neighbouring event.
	 *
	 * NO-OP WHEN DISARMED
	 * -------------------
	 * `recordCompletionIncident` returns immediately when the recorder is
	 * disabled, so an ordinary (diagnostics-off) launch produces no record,
	 * no persistence and no observable state change.
	 */
	private observeTerminalOccurrenceAdmission(
		sessionId: string,
		incomingOccurrence: string | undefined,
		authorized: boolean,
		terminalEvent: unknown,
	): void {
		const acceptedOwnerBound = this.acceptedOwnerRunId !== undefined
		const acceptedOwnerOccurrencePresent = this.acceptedOwnerRunId !== undefined
		const incomingOccurrencePresent = incomingOccurrence !== undefined
		// ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01:
		// the bounded reason/producer projection is a pure READ. It carries no
		// authority and never supplies a missing identity: a terminal with no
		// occurrence stays UNBOUND/unattributed.
		const attribution = readTerminalOccurrenceAttribution(sessionId, incomingOccurrence, terminalEvent)
		this.captureIncident({
			stage: "terminal_occurrence_admission",
			outcome: authorized ? "admitted" : "rejected",
			sessionId,
			taskId: this.options.getTask?.()?.taskId,
			epoch: this.options.messageTranslatorState.getMinter().epoch,
			phase: this.options.getTurnPhase?.(),
			phaseWriter: this.options.getTurnPhaseWriterId?.(),
			predicates: {
				acceptedOwnerBound,
				incomingOccurrencePresent,
				occurrenceMatchesAcceptedOwner:
					acceptedOwnerOccurrencePresent && incomingOccurrencePresent && incomingOccurrence === this.acceptedOwnerRunId,
				acceptedOwnerPendingStart: this.acceptedOwnerPendingStart,
				admissionAuthorized: authorized,
			},
			detail: {
				acceptedOwnerGeneration: this.acceptedOwnerGeneration,
				// Conserved-absence: the key is omitted when the occurrence
				// is absent, so a missing identity never renders as a value.
				...(this.acceptedOwnerRunId !== undefined ? { acceptedOwnerOccurrence: this.acceptedOwnerRunId } : {}),
				...(incomingOccurrence !== undefined ? { incomingTerminalOccurrence: incomingOccurrence } : {}),
				// Finite attribution classes only — no raw content, no payload.
				terminalEventKind: attribution.terminalEventKind,
				terminalReasonClass: attribution.terminalReasonClass,
				terminalProducerOrigin: attribution.terminalProducerOrigin,
				terminalProducerIngressLinkage: attribution.terminalProducerIngressLinkage,
				...(attribution.runtimeTerminalStatusClass !== undefined
					? { runtimeTerminalStatusClass: attribution.runtimeTerminalStatusClass }
					: {}),
				...(attribution.runtimeStopReasonClass !== undefined
					? { runtimeStopReasonClass: attribution.runtimeStopReasonClass }
					: {}),
				...(attribution.runtimeStagnationOutcomeClass !== undefined
					? { runtimeStagnationOutcomeClass: attribution.runtimeStagnationOutcomeClass }
					: {}),
			},
		})
	}

	/**
	 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	 * Capture ONE automatic-incident observation at an authoritative
	 * production boundary.
	 *
	 * The capture is a complete no-op when the diagnostic is
	 * disarmed, and it NEVER changes the production decision. It is
	 * the ONLY place where the coordinator writes into the incident
	 * manager.
	 */
	private captureAutomaticIncident(input: {
		readonly stage: AutomaticIncidentStage
		readonly outcome: string
		readonly sessionId: string
		readonly taskId: string | undefined
		readonly epoch: number
		readonly barrierId?: string
		readonly detail?: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>
		readonly phase?: TurnPhase
		readonly blockingJobIds?: readonly string[]
		readonly reconciliation?: unknown
	}): void {
		const incident = captureAutomaticIncident({
			identity: {
				sessionId: input.sessionId,
				taskId: input.taskId,
				epoch: input.epoch,
				barrierId: input.barrierId ?? "UNOBSERVED",
				coordinatorInstanceId: getCompletionIncidentCoordinatorInstanceId(),
				extensionHostInstanceId: getAutomaticIncidentExtensionHostInstanceId(),
			},
			stage: input.stage,
			outcome: input.outcome,
			detail: input.detail,
			phase: input.phase,
			blockingJobIds: input.blockingJobIds,
			reconciliation: input.reconciliation,
		})
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// make the incident DURABLE AT THE AUTHORITATIVE BOUNDARY that
		// produced it, not only at a task switch or a deactivation.
		//
		// The hook is FIRE-AND-FORGET: it can never block or fail the
		// production path.
		if (incident) {
			try {
				this.options.persistIncident?.(incident)
			} catch {
				// A persistence failure MUST NOT interrupt task execution.
			}
		}
	}

	/**
	 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	 * The diagnostic barrier id of the current lifecycle.
	 */
	private currentBarrierId(sessionId: string, taskId: string | undefined, epoch: number): string {
		return getCompletionIncidentBarrierId({ sessionId, taskId, epoch })
	}

	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
	 * Build the ACTIVE identity triple (the currently active session /
	 * task / epoch). Returns `undefined` when there is no active
	 * session — the caller then reports the absence explicitly rather
	 * than fabricating an identity.
	 */
	private activeIncidentIdentity(sessionId: string | undefined): CompletionIncidentIdentity | undefined {
		if (!sessionId) {
			return undefined
		}
		return {
			sessionId,
			taskId: this.options.getTask?.()?.taskId,
			epoch: this.options.messageTranslatorState.getMinter().epoch,
		}
	}

	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
	 * The live epoch at the current re-evaluation boundary. Used by
	 * the identity-mismatch captures so the ACTIVE identity carries
	 * the epoch production actually compared against.
	 */
	private currentEpochAtReevaluation(): number {
		return this.options.messageTranslatorState.getMinter().epoch
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
	 * external entry point invoked by `SdkController` when the
	 * active session's background-command projection flips from
	 * running=true to running=false (the >0->0 cardinal transition).
	 *
	 * Re-evaluates the deferred continuation under the four
	 * conservation rules (BTCONT-CTL-02/03/04/05):
	 *   1. the deferred marker MUST exist for the active session;
	 *      otherwise this is a no-op (other-session terminality
	 *      never affects this session)
	 *   2. the deferred marker's epoch MUST still match the active
	 *      minter epoch; otherwise the deferral has been superseded
	 *      by a newer turn and the late terminal event is discarded
	 *   3. the live `hasRunningBackgroundJobForOwner(activeSession.sessionId)`
	 *      lookup MUST return false; otherwise another matching job
	 *      is still alive and the continuation stays deferred
	 *   4. ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
	 *      (PHCF01): NO owned job may have an UNRESOLVED containment
	 *      failure. The `>0 -> 0` cardinal transition proves only that
	 *      the ACTIVE MAP is empty -- it does NOT prove that the
	 *      process group was reaped, because the `CommandJobManager`
	 *      removes a job from the active map on BOTH the clean path
	 *      AND the containment-failure path. A job whose terminal
	 *      reason is `containment_failed` carries an unresolved
	 *      subprocess-safety obligation, so the handoff stays
	 *      DEFERRED (the marker is PRESERVED, not cleared).
	 *   5. ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
	 *      (PHCF01 / PHCF08): an existing authoritative terminal phase
	 *      (`resumable` / `error` / `completed`) MUST NOT be
	 *      clobbered by a late background terminal event. This
	 *      mirrors the upstream straggler guard applied by the
	 *      `done` handler.
	 *   6. on success, the canonical writer
	 *      `session-event-turn-complete-resumable-straggler-preserve`
	 *      commits `awaiting_followup` exactly once and the
	 *      marker is cleared
	 */
	reevaluateDeferredContinuation(): void {
		const marker = this.deferredContinuation
		if (!marker) return
		const activeSession = this.options.sessions.getActiveSession()
		if (!activeSession) {
			this.deferredContinuation = undefined
			return
		}
		if (marker.sessionId !== activeSession.sessionId) {
			// different-session terminality (BTCONT-CTL-05: two
			// coordinators), OR same-coordinator session replacement
			// (BTCONT-CTL-06: active session swapped to a different
			// session before the late terminal arrived). In both
			// cases the marker is stale; clear it and return.
			this.deferredContinuation = undefined
			return
		}
		const taskId = this.options.getTask?.()?.taskId
		if (marker.taskId !== taskId) {
			// task identity changed (e.g. task was cleared and a new
			// task started before the late terminal arrived, or the
			// task ended and taskId became undefined). The deferred
			// marker is bound to the taskId at deferral time; any
			// taskId mismatch means the deferral has been superseded.
			this.deferredContinuation = undefined
			return
		}
		const currentEpoch = this.options.messageTranslatorState.getMinter().epoch
		if (marker.epoch !== currentEpoch) {
			// newer epoch supersedes the old deferral
			this.deferredContinuation = undefined
			return
		}
		// ACT-CLINEMM-OPD-01-C3-C7 — accepted-owner fence: the owner generation
		// captured at deposit binds this marker. A newer activation that
		// superseded the owner (or a successor owner that bound) advanced the
		// generation, so the obsolete marker is DISCARDED (no phase write, no
		// reason, no seq) and cannot mutate the current lifecycle (T3).
		if (marker.ownerGeneration !== this.acceptedOwnerGeneration) {
			Logger.warn(
				`[SdkController] discarding superseded deferred Q5 completion for session ${activeSession.sessionId}: owner generation changed (deposit=${marker.ownerGeneration}, current=${this.acceptedOwnerGeneration}) (C7 owner fence)`,
			)
			this.deferredContinuation = undefined
			return
		}
		// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		// (PHCF01 / PHCF08): an existing AUTHORITATIVE terminal phase
		// must not be clobbered by a late background terminal event.
		//
		// The upstream `done` handler already applies the same
		// straggler guard: a turn-complete from a turn that was
		// cancelled (cancelTask set phase "resumable") is a straggler,
		// and overwriting it would clobber the cancel-set phase and
		// lose the footer "Resume Task" affordance. The deferred
		// re-evaluation path is the SAME kind of late terminal event
		// and MUST preserve the same authority.
		//
		// The marker is CLEARED here (not preserved): the deferral was
		// superseded by a newer authoritative phase, so keeping it
		// would let a still-later event re-drive a stale decision.
		const currentPhase = this.options.getTurnPhase?.()
		if (
			currentPhase === "resumable" ||
			currentPhase === "error" ||
			currentPhase === "completed" ||
			// ACT-CLINEMM-OPD-03-C1: the terminal non-success phase is
			// AUTHORITATIVE-TERMINAL — a deferred release must never overwrite it.
			currentPhase === "terminal_non_success"
		) {
			Logger.warn(
				`[SdkController] background job terminal idle NOT releasing deferred Q5 completion for session ${activeSession.sessionId}: authoritative phase=${currentPhase} (PHCF01/straggler guard)`,
			)
			this.deferredContinuation = undefined
			return
		}
		// The third conservation: another matching job may STILL be
		// running (BTCONT-CTL-04 multi-job case). The terminal event
		// for job J1 just settled; if J2 is still alive, the lookup
		// returns true and we stay deferred. The deferred marker is
		// PRESERVED across this re-evaluation so J2's terminal event
		// can re-drive the same continuation.
		const ownerStillRunning = this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
		if (ownerStillRunning) return
		// ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01
		// (EOC02-C01): OWNER-SCOPE FAIL-CLOSED AT THE DISCHARGE BOUNDARY.
		//
		// Rule 3 above answers "is there a RUNNING job whose owner
		// EQUALS this session?". That is the correct question for
		// releasing ownership ONLY when every running job has a
		// KNOWN owner. For a job stamped `ownerSessionId === undefined`
		// (no `AgentToolContext.sessionId` at admission,
		// command-job-manager.ts:2566) the exact-owner lookup is
		// unsatisfiable, so it answers `false` while a managed
		// process is still running.
		//
		// The terminal-idle trigger that reaches this method is
		// derived from the CONTROLLER'S per-job projection, not from
		// the manager's active map (SdkController.ts:7385-7422), so
		// the two can legitimately disagree: a second job whose start
		// publication never reached the projection is invisible to
		// the `>0 -> 0` computation while still alive here. Releasing
		// the handoff in that window hands the user the turn while a
		// process this session may own is still running — the same
		// unjustified relinquishment the `done` boundary no longer
		// makes (the `unattributableRunningJob` term there).
		//
		// The posture is the one this module ALREADY applies to an
		// unknown owner on the containment path ("cannot be proven to
		// belong to another session, so it is RETAINED (fail
		// closed)"). A job provably owned by a DIFFERENT session is
		// still excluded, so BTCONT-CTL-05 cross-session isolation is
		// unchanged.
		//
		// The deferred marker is PRESERVED (a bare `return`), exactly
		// as rule 3 does, so the last relevant terminal event can
		// re-drive the same continuation. No new state, no polling,
		// no second decision-maker: this reads the EXISTING
		// authoritative active-map projection.
		const unattributableRunningJob = (this.options.getActiveJobOwnershipSnapshot?.() ?? []).some(
			(job) => job.state === "running" && job.ownerSessionId == null,
		)
		if (unattributableRunningJob) {
			Logger.warn(
				`[SdkController] background job terminal idle NOT releasing deferred Q5 completion for session ${activeSession.sessionId}: an UNATTRIBUTABLE running job remains in the active map (EOC02-C01 owner-scope fail-closed)`,
			)
			return
		}
		// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		// (PHCF01 / PHCF02 / PHCF03 / PHCF13): the ACTIVE-MAP
		// emptiness proven by the `>0 -> 0` cardinal transition is
		// NOT proof of PROCESS CONTAINMENT. The `CommandJobManager`
		// removes a job from the active map on BOTH the clean path
		// and the containment-failure path, so an empty active map
		// cannot distinguish `MANAGED_JOB_REMOVED` from
		// `PROCESS_CONTAINMENT_VERIFIED`.
		//
		// A job whose terminal reason is `containment_failed` carries
		// an UNRESOLVED SUBPROCESS-SAFETY OBLIGATION: the process
		// group was NOT proven reaped (the postcondition was
		// `alive` / `eperm` / `unknown` / `pgid_unset`). Releasing
		// the deferred user handoff would silently represent that
		// failed containment as a clean, safe terminal state.
		//
		// This enforces the SAME production contract the
		// `BackgroundNotifyCoordinator` already applies to the
		// notify/wake path (`containment_failed ->
		// containment_no_wake`): a failed containment must not
		// release autonomous work.
		//
		// The deferred marker is PRESERVED (not cleared) so a LATER
		// clean resolution of the same job can re-drive the same
		// continuation.
		//
		// The RECOVERY PHASE is published here so the UI is not left
		// in a permanent `streaming` state after the model run has
		// genuinely ended. `resumable` is the EXISTING, established
		// production affordance for "the run was abandoned before it
		// produced a terminal response, so Resume is the honest next
		// action" -- see the cancel-path precedent in
		// `SdkTaskControlCoordinator.cancelTask`
		// (`task-control-cancel-no-active-session`), and the webview
		// button map `resumable -> BUTTON_CONFIGS.resume_task`
		// ("Resume Task"). NO new phase is introduced and NO duplicate
		// error state is created: the `command_containment_failed`
		// runtime-error incident (the task telemetry WARNING counter)
		// remains the error authority, and the per-job
		// `backgroundCommandJobStates[jobId] = "containment_failed"`
		// pill remains the user-visible containment truth.
		const jobStates = this.options.getBackgroundCommandJobStates?.()
		if (jobStates) {
			// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
			// (PHCF01 / PHCF17 -- OWNER ISOLATION):
			//
			// The state map is CONTROLLER-LEVEL and session-LESS: a
			// job that failed containment in session S1 leaves a
			// PERMANENT `containment_failed` entry behind (the host
			// does not reset the map on task/session replacement).
			// Consulting it UNSCOPED lets S1's failure poison S2:
			// a perfectly clean terminal in S2 would be misreported
			// as `resumable` and the user's legitimate handoff
			// denied.
			//
			// The MISSING DISCRIMINATOR is the real job-owner
			// identity (`CommandJob.ownerSessionId`). When the
			// owner map is available, ONLY the containment failures
			// of jobs OWNED BY THE ACTIVE SESSION count.
			//
			// OWNER-SCOPE FAIL-CLOSED: a `containment_failed` entry
			// whose owner is UNKNOWN (no owner recorded) cannot be
			// proven to belong to another session, so it is
			// RETAINED (fail closed) -- the same conservative
			// posture as the unscoped check. A job explicitly owned
			// by a DIFFERENT session is EXCLUDED.
			//
			// ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
			// (CFC10AR01): the computation is now the SHARED
			// `unresolvedContainmentFailuresForOwner` classifier — the
			// SAME helper the C10 barrier (Site A), the deferred C10
			// re-evaluation (Site B) and the final-admission
			// revalidation (R4) consult, so the Q5 and C10 paths can
			// no longer drift apart. The semantics are UNCHANGED.
			const jobOwners = this.options.getBackgroundCommandJobOwners?.()
			const containmentLedgerDetailQ5 = newContainmentLedgerDetail()
			const failedContainmentJobIds = this.unresolvedContainmentFailuresForOwner(
				jobStates,
				jobOwners,
				activeSession.sessionId,
				containmentLedgerDetailQ5,
			)

			// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01
			// (CLCR01): capture the EXACT blocking job id set and
			// each blocker's ownership class at the Q5
			// deferred-handoff boundary.
			this.captureContainmentLedgerBlockingSet(
				activeSession.sessionId,
				"q5_deferred_handoff",
				failedContainmentJobIds,
				containmentLedgerDetailQ5,
			)
			if (failedContainmentJobIds.length > 0) {
				Logger.warn(
					`[SdkController] background job terminal idle NOT releasing deferred Q5 completion for session ${activeSession.sessionId}: unresolved containment failure (jobs=${failedContainmentJobIds.join(",")}) (PHCF01)`,
				)
				this.deferredContinuation = undefined
				this.options.setTurnPhase?.("resumable", undefined, "session-event-turn-complete-containment-failed-resumable")
				this.bcbHoldResumablePublished = false
				return
			}
		}

		// All four conservation checks pass: commit the canonical
		// awaiting_followup transition exactly once.
		Logger.warn(
			`[SdkController] background job terminal idle re-evaluating deferred Q5 completion for session ${activeSession.sessionId} (epoch=${marker.epoch})`,
		)
		this.deferredContinuation = undefined
		if (marker.interrupted) {
			// ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01): the deferred
			// turn was INTERRUPTED by the runtime (`done` with reason
			// "aborted"), not yielded to the operator. The marker carries
			// that classification because the translator's turn-scoped flag
			// is cleared at the next user-turn boundary, which can happen
			// before this release fires. Committing `awaiting_followup` here
			// would hand the turn to the operator for a run that was
			// ABANDONED -- the false "Your turn" handoff. Publish the
			// EXISTING truthful stopped phase instead.
			// ACT-CLINEMM-OPD-03-C3 — ONE LIFECYCLE DECISION, SEPARATE
			// OUTCOMES (receiving route 4 of 4: the deferred-Q5 interrupted
			// release).
			//
			// The SAME compiled Elm authority decides HERE, from the
			// marker-borne applied-stop operational fact bound at deposit:
			// an APPLIED completion dead end with no eligible continuation
			// is a TERMINAL non-success, never the actionable pause
			// (I03/I04/I05). A diagnosis that is not established (an
			// integrity fault) authorises nothing (I11) and keeps the
			// incumbent conservative behaviour.
			const commitDeferredAppliedStopDecision = (deferredAppliedDiagnosis: AcceptedAppliedStopDecision): void => {
				if (deferredAppliedDiagnosis.kind === "fault" && deferredAppliedDiagnosis.reconciliation === "no_owner") {
					// I12: the deferred record cannot be tied to an accepted owner, so
					// it authorises NOTHING here — no actionable pause is admitted.
					Logger.warn(
						`[SdkController] background job terminal idle releasing deferred Q5 completion for session ${activeSession.sessionId} (epoch=${marker.epoch}): no bound occurrence; no lifecycle transition admitted`,
					)
					return
				}
				// ACT-CLINEMM-OPD-03-C4 (I01/I05/I10 C4 refinement) — the COMPILED
				// ELM owns the CLOSED lifecycle AND the explicit permitted effect
				// here too. TS supplies only independently produced host facts and
				// executes exactly the permitted effect.
				const deferredSessionId = activeSession.sessionId
				const deferredTaskId = this.options.getTask?.()?.taskId
				const deferredHeldCount = this.options.getUnconsumedOwnedTerminalResultCount?.(deferredSessionId) ?? 0
				const deferredHeldIds = this.options.getUnconsumedOwnedTerminalJobIds?.(deferredSessionId, deferredTaskId) ?? []
				const deferredHeldConsumable =
					this.options.enqueueCompletionContinuation !== undefined &&
					(deferredHeldCount > 0 || deferredHeldIds.length > 0)
				const deferredLifecycle = resolveLifecycleDecisionForWriter(
					RUNTIME_INTERRUPTION_WRITER,
					deferredSessionId,
					marker.interruptionOccurrence,
					undefined,
					deferredAppliedDiagnosis.appliedStop,
					"operational_only",
					{
						heldOwnerResultConsumable: deferredHeldConsumable,
						ownerStillActive: false,
						reconciliationAvailable: !(
							deferredAppliedDiagnosis.kind === "fault" && deferredAppliedDiagnosis.reconciliation === "exhausted"
						),
					},
				)
				switch (deferredLifecycle.effect.kind) {
					case "publish_terminal": {
						const outcome = deferredLifecycle.effect.outcome
						const disposition: "blocked" | "internal_execution_error" =
							outcome.kind === "blocked" ? "blocked" : "internal_execution_error"
						Logger.warn(
							`[SdkController] background job terminal idle releasing deferred Q5 completion for session ${activeSession.sessionId} (epoch=${marker.epoch}): Elm decided TERMINAL non-success (${disposition}/${outcome.detail})`,
						)
						this.options.setTurnPhase?.(
							"terminal_non_success",
							undefined,
							"session-event-turn-complete-terminal-non-success",
							marker.interruptionOccurrence,
							undefined,
							{
								kind: "terminal_non_success",
								disposition,
								cause: outcome.detail,
								...(marker.interruptionOccurrence !== undefined
									? { occurrence: marker.interruptionOccurrence }
									: {}),
							},
						)
						// I06: the deterministic, plain-language completion envelope for
						// this delegated release route (report-once per occurrence).
						this.publishTerminalCompletionEnvelope(
							{
								disposition,
								...(marker.interruptionOccurrence !== undefined
									? { occurrence: marker.interruptionOccurrence }
									: {}),
							},
							undefined,
							activeSession.sessionId,
						)
						return
					}
					case "hold_finalization": {
						Logger.warn(
							`[SdkController] background job terminal idle releasing deferred Q5 completion for session ${activeSession.sessionId} (epoch=${marker.epoch}): Elm decided NONTERMINAL finalization with a retained owner result (held=${deferredHeldCount} ids=${deferredHeldIds.length})`,
						)
						this.options.setTurnPhase?.(
							"finalizing",
							undefined,
							"session-event-turn-complete-finalizing",
							marker.interruptionOccurrence,
						)
						void this.enqueueCompletionContinuationIfHeld(
							deferredSessionId,
							deferredHeldCount > 0 ? deferredHeldCount : deferredHeldIds.length,
							deferredTaskId,
						)
						return
					}
					case "admit_actionable_pause": {
						Logger.warn(
							`[SdkController] background job terminal idle releasing deferred Q5 completion for session ${activeSession.sessionId} (epoch=${marker.epoch}): Elm admitted an ACTIONABLE pause (independent operator authority); publishing resumable (not awaiting_followup)`,
						)
						// ACT-CLINEMM-OPD-01-C3: carry the occurrence the marker bound at
						// deposit — unchanged — into the committed writer identity.
						this.options.setTurnPhase?.(
							"resumable",
							undefined,
							"session-event-turn-complete-interrupted-resumable",
							marker.interruptionOccurrence,
						)
						return
					}
					case "no_op":
					case "admit_reconciliation":
					case "fail_closed":
						// Admits NOTHING: no pause, no resume, no terminal claim.
						return
				}
			}
			this.resolveAcceptedAppliedStop(
				marker.interruptionOccurrence,
				marker.interruptionAppliedStop,
				commitDeferredAppliedStopDecision,
			)
		} else {
			this.options.setTurnPhase?.(
				"awaiting_followup",
				undefined,
				"session-event-turn-complete-resumable-straggler-preserve",
			)
		}
		this.bcbHoldResumablePublished = false
	}

	/**
	 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
	 *
	 * External entry point invoked by `SdkController` when an
	 * outstanding autonomous obligation resolves (Path A wake
	 * consumption or Path B command_status observation). Mirrors the
	 * four conservation rules of `reevaluateDeferredContinuation`
	 * (BTCONT01):
	 *   1. the deferred-completion-barrier marker MUST exist for the
	 *      active session; otherwise this is a no-op
	 *   2. the marker's epoch MUST still match the active minter
	 *      epoch; otherwise the deferral has been superseded by a
	 *      newer turn and the late terminal event is discarded
	 *   3. the completion-barrier predicate (`outstandingAutonomousWork`)
	 *      MUST report zero; otherwise the held completion stays
	 *      deferred. The predicate is the SAME one used at admission:
	 *        pendingPromptAuthorityUnknown  (PPAT01 fail-closed)
	 *        || pendingPromptsKnown > 0
	 *        || activeNotifyCount > 0
	 *      Notably the aggregate `hasRunningBackgroundJobForOwner` is
	 *      NOT consulted here — notify=false jobs are fire-and-forget
	 *      and must NEVER block completion (TQCB01 P1 correction).
	 *   4. on success, the canonical writer
	 *      `session-event-turn-complete-completed` commits `completed`
	 *      exactly once and the marker is cleared
	 */
	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SEAM01:
	 *
	 * Consults the Elm-authority decision provider. Returns true iff
	 * the production commit effect MAY proceed. When the provider
	 * returns `kind: "hold"` or `kind: "failure"`, logs an explicit
	 * bounded diagnostic and returns false.
	 *
	 * This helper is a single-character delta at both commit sites:
	 * the existing TS predicate chain clears first; Elm is the FINAL
	 * gate.
	 *
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	 * the legacy silent default-Authorize fallback (which returned
	 * `kind: "authorize"` when the option was absent) has been
	 * removed. The provider is REQUIRED. When the runtime is not
	 * armed, `getElmAuthorityCompletionDecision` returns a
	 * `failure` decision and this helper suppresses the commit effect.
	 */
	/**
	 * ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
	 * (C9C10CDAP01):
	 *
	 * PUBLISH the per-row completion-authority marker on the CURRENT
	 * turn's finalized `completion_result` row — at the C10 COMMIT.
	 *
	 * WHY (the temporal invariant). The completion row is published at
	 * the completion tool's `content_end` — BEFORE the turn-end C10
	 * completion-commit barrier decides whether the task may actually
	 * commit its completion. The `isAuthoritativelyCompletedResult`
	 * marker is the webview's PRIMARY authority for "this row IS a
	 * terminal completion"; it renders as the green "Completed" badge.
	 *
	 * The invariant is TEMPORAL:
	 *
	 *     an authoritative completion must never be PUBLISHED before
	 *     its C10 commit.
	 *
	 * C9C10SCR01 attempted to establish it RETROSPECTIVELY: it stamped
	 * the marker at publication time and retracted it later when the Elm
	 * authority returned HOLD / FAILURE. That cannot establish the
	 * invariant — the webview receives the publication and the retraction
	 * as SEPARATE messages over an event-based channel and can render the
	 * first one before the second arrives.
	 *
	 * So the marker is now published BY the commit itself. The live
	 * `content_end` publishes the row WITHOUT the marker; the C10 commit
	 * promotes it.
	 *
	 * (The TS-predicate BCB hold does NOT need this seam: the
	 * message-layer completion filter removes the row from the store
	 * entirely, so there is no row to promote. The Elm path is the only
	 * one that leaves the row in place.)
	 *
	 * WHAT IT DOES. Re-publishes the tracked row with the SAME `ts` and
	 * the marker ADDED. The message store upserts by `ts` and the
	 * webview's `applyMessage` reducer merges by `ts`, so the row is
	 * replaced IN PLACE: the summary TEXT is preserved, the visible-row
	 * cardinality is unchanged, and the authority claim appears exactly
	 * when — and only when — the C10 commit happened.
	 *
	 * BOUNDED SCOPE. The promotion targets ONLY the current turn's row
	 * (the row the coordinator itself published and tracked in
	 * `pendingCompletionAuthorityRow`). A historical completion row from
	 * a previous epoch is never touched, so "Preserve historical
	 * completion summaries when a newer epoch is running" holds.
	 *
	 * The promotion is NOT a second completion authority: the C10 commit
	 * IS the authority, and this seam merely publishes that authority to
	 * the presentation layer. The seam is only ever called from a
	 * successful C10 commit.
	 *
	 * @param event the session event whose delivery carries the
	 *   promotion context. The promotion itself travels on the
	 *   "update a message" channel (see below), so the event is used
	 *   for LOGGING CONTEXT only.
	 */
	/**
	 * ACT-CLINEMM-ALM-04-C2 R5: the bounded async candidate-artifact export.
	 *
	 * Runs OFF the synchronous completion-publication seam. It is bound to the
	 * IMMUTABLE (scope, task, summary) snapshot captured at the terminal, so a
	 * later task switch can never re-target the write. On success it re-emits
	 * the SAME promoted row (in place by `ts`) with the admitted receipt; on a
	 * writer failure/absent root it re-emits with the honest failure reason.
	 * It NEVER throws to the caller and NEVER changes the underlying outcome.
	 */
	private async exportLearnCorpusCandidateForTerminal(
		scope: string,
		taskId: string | undefined,
		summary: ReturnType<typeof reduceLearnCorpusDiscovery>,
		promoted: ClineMessage,
	): Promise<void> {
		try {
			const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: scope, taskId })
			const rootDir = await this.resolveLearnCorpusDiagnosticsRoot(taskId)
			const outcome = await exportLearnCorpusCandidateArtifact({
				rootDir,
				sessionId: scope,
				taskId,
				artifact,
			})
			const updated =
				outcome.ok === true
					? renderLearnCorpusSection(summary, outcome.receipt)
					: renderLearnCorpusSection(summary, null, outcome.reason)
			// Re-emit the SAME row in place (by `ts`) with the resolved section.
			this.options.messages.emitHookMessage?.({ ...promoted, learnCorpusReport: updated })
		} catch {
			// Observation MUST NOT change any outcome.
		}
	}

	/** Trusted, host-owned task diagnostics root for the Learn candidate export. */
	private async resolveLearnCorpusDiagnosticsRoot(taskId: string | undefined): Promise<string | undefined> {
		try {
			if (typeof taskId === "string" && taskId.length > 0) {
				return await this.options.taskHistory.getTaskDirPath(taskId)
			}
		} catch {
			/* fall through */
		}
		return undefined
	}

	/**
	 * ACT-CLINEMM-CTX-01 — READ-ONLY context-accounting observation intake.
	 *
	 * Observes ONLY the two planes that are TRUSTWORTHILY observable on this
	 * (session-event) route:
	 *   - a `usage` agent event: the incumbent reported inclusive input (the
	 *     cumulative `totalInputTokens`), cache counters, and — when a record
	 *     carries one — the CMP09 physical-occupancy authority. The flat
	 *     session-event usage payload carries NO occupancy authority, so the
	 *     occupancy plane stays honestly `unavailable` here unless one IS
	 *     present; it is NEVER derived from the reported aggregate.
	 *   - a `status` notice carrying a COMPLETED compaction: one committed
	 *     compaction is recorded from the real lifecycle event (never inferred
	 *     from a falling estimate).
	 *
	 * Every fault is isolated: observation MUST NOT change any outcome, and a
	 * malformed event is simply ignored (never fabricated).
	 *
	 * C1 (R09): the session-event usage payload carries NO source occurrence
	 * identity, so each delivery is admitted with `identified: false` and a
	 * per-delivery key that is NOT presented as a logical request. The
	 * measurement planes are still observed; the logical-REQUEST count stays
	 * `unavailable` on this route rather than counting delivery order.
	 *
	 * C1 (R10): the subject scope is the accepted session AND its task
	 * incarnation, so an independent task in the same session can never read
	 * another task's accounting.
	 *
	 * C1 (R11): `parseCompactionNoticeMetadata` exposes NO committed occurrence
	 * identity (it is a PRESENTATION payload: phase/tokensBefore/tokensAfter),
	 * so the compaction metric is recorded WITHOUT an identity and therefore
	 * reports `unavailable` instead of a fabricated count.
	 */
	private observeContextAccounting(event: CoreSessionEvent): void {
		try {
			if (event.type !== "agent_event") return
			const eventSessionId = event.payload.sessionId
			if (typeof eventSessionId !== "string" || eventSessionId.trim().length === 0) return
			const incarnationId = this.options.getTask?.()?.taskId
			const agentEvent = event.payload.event
			if (agentEvent.type === "usage") {
				const usage = agentEvent as {
					totalInputTokens?: unknown
					totalCacheReadTokens?: unknown
					totalCacheWriteTokens?: unknown
					requestOccupancy?: unknown
					modelId?: unknown
					effectiveCapacity?: unknown
					modelContextWindow?: unknown
					effectiveCapacityScope?: unknown
					occurrenceId?: unknown
					runId?: unknown
				}
				// ACT-CLINEMM-CTX-01-C2 (D01/D02 / §2.1): the delivery belongs to
				// the ACCEPTED OWNER OCCURRENCE that produced it, NOT to whatever
				// task happens to be current when it arrives. When the producer
				// established that owning occurrence and this coordinator has
				// bound a DIFFERENT accepted owner, the delivery is STALE or
				// FOREIGN: it is rejected outright and is never attributed to the
				// current incarnation. An unidentified delivery (no owning
				// occurrence) keeps the legacy path, and an unbound owner keeps
				// the legacy path — no incumbent authority is weakened.
				const owningOccurrence = typeof usage.runId === "string" && usage.runId.length > 0 ? usage.runId : undefined
				if (owningOccurrence !== undefined) {
					// Symmetric with `isTerminalOccurrenceAuthorized`: an
					// IDENTIFIED delivery may only be admitted while its own
					// occurrence is the accepted owner, or while NO owner has
					// been bound and no supersession is pending (legacy).
					if (this.acceptedOwnerRunId !== undefined) {
						if (owningOccurrence !== this.acceptedOwnerRunId) return
					} else if (this.acceptedOwnerPendingStart) {
						// A successor activation superseded the prior owner and
						// no successor has bound yet: a stale identified
						// delivery cannot be attributed to the successor.
						return
					}
				}
				const occurrenceId = typeof usage.occurrenceId === "string" ? usage.occurrenceId : undefined
				recordContextAccountingObservation(
					eventSessionId,
					{
						// A delivery without a source identity is admitted under a
						// delivery-local slot and marked UNIDENTIFIED: it can never
						// become a logical-request count.
						occurrenceKey: occurrenceId ?? `${eventSessionId}#unidentified#${this.nextUnidentifiedContextDelivery()}`,
						identified: occurrenceId !== undefined,
						reportedInputTotal: typeof usage.totalInputTokens === "number" ? usage.totalInputTokens : undefined,
						cacheReadTotal: typeof usage.totalCacheReadTokens === "number" ? usage.totalCacheReadTokens : undefined,
						cacheWriteTotal:
							typeof usage.totalCacheWriteTokens === "number" ? usage.totalCacheWriteTokens : undefined,
						requestOccupancy: usage.requestOccupancy !== undefined ? (usage.requestOccupancy as never) : undefined,
						modelId: typeof usage.modelId === "string" ? usage.modelId : undefined,
						effectiveCapacity: typeof usage.effectiveCapacity === "number" ? usage.effectiveCapacity : undefined,
						// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the nominal window
						// and WHICH quantity the denominator is, carried
						// verbatim from the producer — never conflated, never
						// inferred here.
						modelContextWindow: typeof usage.modelContextWindow === "number" ? usage.modelContextWindow : undefined,
						effectiveCapacityScope:
							usage.effectiveCapacityScope === "inputBudget" || usage.effectiveCapacityScope === "modelWindow"
								? usage.effectiveCapacityScope
								: undefined,
					},
					incarnationId,
				)
				return
			}
			if (agentEvent.type === "notice" && agentEvent.noticeType === "status") {
				const compaction = parseCompactionNoticeMetadata((agentEvent as { metadata?: Record<string, unknown> }).metadata)
				if (compaction?.status === "completed") {
					// R11: a PRESENTATION notice carries no committed occurrence
					// identity, so no count may be claimed from it.
					recordContextAccountingCompaction(eventSessionId, undefined, incarnationId)
				}
			}
		} catch {
			// Observation MUST NOT change any outcome.
		}
	}

	/** A delivery-local slot for an observation with NO source identity. */
	private contextUnidentifiedDeliveries = 0
	private nextUnidentifiedContextDelivery(): number {
		this.contextUnidentifiedDeliveries += 1
		return this.contextUnidentifiedDeliveries
	}

	private promoteCompletionAuthorityMarker(event: CoreSessionEvent, heldCompletionAuthorityRow?: ClineMessage): void {
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): THE COMMIT SEAM.
		//
		// This method is the single publication seam a SUCCESSFUL completion
		// commit traverses (the immediate Site-A commit and the deferred
		// reevaluation commit both end here). Recording the durable `committed`
		// provenance here therefore observes the authority's OWN commit — it can
		// never fire on a hold, and it names the proposal by its own tool-call
		// identity. The record is written whether or not a presentation row is
		// pending, because the COMMIT is the authority the record conserves.
		this.recordCompletionAuthorityProvenance("committed")
		// ACT-CLINEMM-VCC-03I-R: the promotion target of an AUTHORIZED deferred
		// commit is the current turn's promotion target when the turn produced
		// one, and otherwise the exact accepted candidate the releasing deferred
		// barrier marker OWNED (the continue-across-a-continuation-turn case:
		// the turn-scoped promotion target of the originating turn was released
		// at the turn boundary, while the marker — which legitimately spans the
		// continuation — still owns the held candidate). No candidate is ever
		// synthesized here: both sources are authoritative references the
		// coordinator itself recorded, and the caller supplies the marker's
		// candidate ONLY from a marker that passed the identity checks and whose
		// release this commit IS.
		const published = this.pendingCompletionAuthorityRow ?? heldCompletionAuthorityRow
		if (!published) {
			// No completion row was published for this turn. Either the
			// message-layer completion filter removed the row (the BCB
			// path) or the turn never produced a completion tool
			// invocation. Nothing to promote.
			return
		}
		this.pendingCompletionAuthorityRow = undefined
		// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
		// (C9C10CDAP01): the row identity is UNCHANGED — the SAME `ts`,
		// the SAME text, the SAME `say`. Only the authority marker is
		// ADDED. The webview's `applyMessage` reducer merges by `ts` and
		// keeps the higher `seq`, so the row is replaced IN PLACE: no new
		// visible row, no change to the published-row cardinality, and the
		// summary text is untouched.
		const promoted: ClineMessage = {
			...published,
			isAuthoritativelyCompletedResult: true,
		}
		// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2).
		//
		// The telemetry footer is attached HERE — at the completion
		// AUTHORIZATION publication seam — and nowhere else, because this is the
		// only point at which BOTH of the following are true:
		//
		//   1. the completion was actually authorized (the C10 commit happened);
		//   2. the committed ledger snapshot exists that the authorization was
		//      evaluated against, so `revision` and the conserved counts describe
		//      the same ledger state the decision used.
		//
		// THREE properties this placement guarantees, and each is the reason the
		// obvious alternatives are wrong:
		//
		//   - PRESERVES THE MODEL'S BYTES. The footer lands on
		//     `terminalTelemetryReport`, never on `text`, so the model-authored
		//     report and every provider-bound conversation message stay
		//     byte-identical.
		//   - NOT DUPLICATED. The row is replaced in place by `ts` (the store
		//     upserts, the webview reducer merges), and `pendingCompletionAuthorityRow`
		//     is cleared before this point, so repeated promotion of the same row
		//     is impossible and a re-render or a restored transcript simply shows
		//     the single field that was persisted of that row.
		//   - NEVER CHANGES THE OUTCOME. A throwing/absent telemetry source is
		//     swallowed and simply yields no footer.
		const telemetryReport = this.resolveTerminalTelemetryReportForPromotion()
		if (telemetryReport !== undefined) {
			promoted.terminalTelemetryReport = telemetryReport
		}
		// ACT-CLINEMM-MPS-04: the HOST-GENERATED, bounded, deterministic
		// skill-exposure section. An INDEPENDENT OPTIONAL sibling of the ledger
		// telemetry (it does NOT require TWL to be active) and never part of
		// `text`, so the model's report stays byte-identical. Reading the
		// session-keyed registry is synchronous and pure; the resolver NEVER
		// throws, so a broken observer can never change this task's outcome.
		try {
			const scope = this.options.sessions.getActiveSession()?.sessionId
			// ACT-CLINEMM-MPS-04-C3 (I3c/I4C): the HOST-OWNED terminal cut runs
			// HERE, at the authorized terminal publication — not a resolve.
			//
			// The window completeness fact is asked of the host's
			// route-coverage authority: it is true only when every route the
			// host declared applicable for this scope carries positive
			// observer-attachment evidence. Until then the window stays
			// undeclared and the published section is the honest `unavailable`
			// state — never a fabricated zero.
			//
			// The cut freezes the snapshot ONCE and releases the scope (and its
			// coverage facts) through the owner lifecycle. It never throws,
			// never awaits, does no I/O.
			promoted.skillExposureReport = cutHostSkillExposureReportForSession(scope)
		} catch {
			// Observation MUST NOT change any outcome.
		}
		// ACT-CLINEMM-CTX-01: the HOST-GENERATED, bounded, deterministic
		// context-accounting footer. An INDEPENDENT OPTIONAL sibling of the
		// other report sections (it does NOT require TWL to be active) and
		// never part of `text`, so the model's report stays byte-identical. The
		// HOST-OWNED terminal cut runs HERE, at the authorized terminal
		// publication; it freezes the snapshot ONCE, releases the scope, never
		// throws, never awaits and does no I/O. A broken observer can therefore
		// never change this task's outcome.
		try {
			const scope = this.options.sessions.getActiveSession()?.sessionId
			// C1 (R10): the cut is bound to the SUBJECT incarnation, so an
			// independent task in the same session never reads or consumes
			// another task's accounting.
			const taskId = this.options.getTask?.()?.taskId
			promoted.contextAccountingReport = cutHostContextAccountingReportForSession(scope, taskId)
		} catch {
			// Observation MUST NOT change any outcome.
		}
		// ACT-CLINEMM-ALM-01-C1 (W3): the host-generated bounded Approval learning
		// telemetry section. Independent optional sibling of the telemetry
		// reports: attached ONLY when a Learn occurrence was recorded for THIS
		// scope; never on `text`; synchronous, pure, never throws; idempotent
		// because the row is replaced in place by `ts`.
		try {
			const scope = this.options.sessions.getActiveSession()?.sessionId
			const approvalLearningReport = cutApprovalLearningTelemetryForSession(scope)
			if (approvalLearningReport !== undefined) {
				promoted.approvalLearningReport = approvalLearningReport
			}
		} catch {
			// Observation MUST NOT change any outcome.
		}
		// ACT-CLINEMM-ALM-04: the HOST-GENERATED Learn-mode corpus discovery
		// section. Independent optional sibling of the telemetry reports: never
		// on `text` (the model's report stays byte-identical); synchronous, pure
		// and never throws; idempotent because the row is replaced in place by
		// `ts`. Missing evidence renders as UNKNOWN, never as zero, and a
		// non-verified corpus establishes no match and no novelty.
		try {
			const scope = this.options.sessions.getActiveSession()?.sessionId
			const taskId = this.options.getTask?.()?.taskId
			const corpus = getLearnCorpusIndexSync()
			const learnCorpusReport = cutLearnCorpusReportForSession(scope, taskId, {
				corpus,
				// No trusted full-interval witness is supplied by this seam, so
				// coverage stays an honest OBSERVED_LOWER_BOUND (never COMPLETE).
				window: null,
			})
			if (learnCorpusReport !== undefined) {
				promoted.learnCorpusReport = learnCorpusReport
			}
			// ACT-CLINEMM-ALM-04-C2 R5: the LOAD-BEARING production delivery.
			// The candidate ARTIFACT writer is INVOKED from this real completion
			// seam (it was never reached before). Publication is synchronous but
			// the writer is async, so we capture an IMMUTABLE (scope, task,
			// summary) snapshot here, seal the task scope (reclaiming active
			// storage; a repeated terminal returns the SAME snapshot), and run a
			// bounded async export that re-emits the SAME row (in place by `ts`)
			// with the admitted receipt or an honest failure reason. A writer
			// failure/absent root never changes the underlying outcome.
			if (scope !== undefined && typeof scope === "string" && scope.length > 0) {
				const counters = learnCorpusStoreCounters(scope, taskId)
				const summary = reduceLearnCorpusDiscovery({
					sessionId: scope,
					taskId,
					observations: getLearnCorpusObservations(),
					modeExposure: getLearnModeExposure(scope, taskId),
					window: null,
					duplicates: counters.duplicates,
					dropped: counters.dropped,
					invalid: counters.invalid,
					corpus,
				})
				// Immutable terminal snapshot; repeated seal is idempotent.
				sealLearnCorpusTaskScope(scope, taskId)
				void this.exportLearnCorpusCandidateForTerminal(scope, taskId, summary, promoted)
			}
		} catch {
			// Observation MUST NOT change any outcome.
		}
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
		//
		// The filesystem-permission section is stamped HERE — at the
		// completion AUTHORIZATION publication seam — for the same three
		// reasons the telemetry footer is stamped here:
		//
		//   - PRESERVES THE MODEL'S BYTES. The section lands on
		//     `filesystemPermissionReport`, never on `text`.
		//   - NOT DUPLICATED. The row is replaced in place by `ts`.
		//   - NEVER CHANGES THE OUTCOME. A throwing/absent source yields no
		//     section, and the section's presence converts no successful
		//     task into a failed one, changes no settlement and triggers no
		//     inference round or restart.
		//
		// The section is HOST-OWNED and MODEL-INDEPENDENT: it is assembled
		// from the host's own observation set at the command execution
		// boundary, and the same set is what the consolidated Flight
		// Recorder carries — so the two agree for this task.
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D5):
		// a MISSING capture authority at completion must render an EXPLICIT
		// unavailable state. The predecessor left the field ABSENT, which
		// rendered no section at all and silently presented a capture
		// failure as "nothing to report". An absent task identity and a
		// throwing capture are both reported as `unavailable`.
		try {
			const taskId = this.options.getTask?.()?.taskId
			promoted.filesystemPermissionReport = taskId
				? filesystemPermissionObservationRuntime.reportFor(taskId)
				: buildUnavailableFilesystemPermissionReport()
		} catch (err) {
			Logger.warn(
				`[SdkController] Filesystem permission report unavailable at the completion publication seam; the outcome is unaffected: ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			promoted.filesystemPermissionReport = buildUnavailableFilesystemPermissionReport()
		}
		try {
			// The established "update a message" channel
			// (`emitHookMessage`: store-append + direct webview push),
			// NOT `appendAndEmit` (the "publish new rows" channel) —
			// because this is an UPDATE to an EXISTING row, not a new
			// publication. The message store upserts by `ts` and the
			// webview's `applyMessage` reducer merges by `ts`, so the row
			// is replaced in place.
			this.options.messages.emitHookMessage?.(promoted)
			recordLifecycleTransitionTrace(
				lifecycleTransitionTraceRecord(
					this.lifecycleTraceContext(),
					"effect_executed",
					"authoritative_marker_executed",
					"SdkSessionEventCoordinator.promoteCompletionAuthorityMarker",
					"P-06",
				),
			)
			recordLifecycleTransitionTrace(
				lifecycleTransitionTraceRecord(
					this.lifecycleTraceContext(),
					"marker_promoted",
					"authoritative_marker_published",
					"SdkSessionEventCoordinator.promoteCompletionAuthorityMarker",
					"P-06",
				),
			)
			Logger.warn(
				`[SdkController] Published the completion-authority marker on ts=${promoted.ts} (event=${event.type}): the completion commit WAS authorized, so the row now presents as authoritative completion.`,
			)
			// ACT-CLINEMM-BJCC-07-C1 (W4): SUPERSESSION CONSERVATION.
			//
			// ONE logical task completion -> ONE authoritative visible
			// completion report. A provisional submission that was superseded
			// by the authorized one must stop presenting as a terminal
			// completion report. The row is DEMOTED in place to an ordinary
			// assistant text row (SAME `ts`, so the store and the webview
			// reducer upsert by `ts`), which preserves the first report's
			// substantive TEXT verbatim — nothing is deleted — while removing
			// its terminal-report identity.
			//
			// This is not a second completion authority and not a text-based
			// deduplication: the demotion is driven solely by the coordinator's
			// own per-turn supersession bookkeeping at the completion-authority
			// seam, and only after the C10 commit authorized the surviving row.
			this.demoteSupersededCompletionAuthorityRows()
		} catch (err) {
			Logger.error("[SdkController] Failed to publish the completion-authority marker:", err)
		}
	}
	/**
	 * ACT-CLINEMM-BJCC-07-C1 (W4): demote every SUPERSEDED provisional
	 * completion row of the current turn so exactly ONE authoritative visible
	 * completion report remains.
	 *
	 * The row identity (`ts`) and the TEXT are BOTH unchanged, so the demotion
	 * is an in-place update (the message store upserts by `ts` and the webview
	 * reducer merges by `ts`): the first report's substantive information stays
	 * in the transcript, it simply no longer presents as a terminal completion.
	 */
	private demoteSupersededCompletionAuthorityRows(): void {
		const superseded = this.supersededCompletionAuthorityRows
		if (superseded.length === 0) return
		// The bookkeeping is released ONLY for the rows whose demotion was
		// actually PUBLISHED. A demotion that could not be published keeps its
		// entry, so the next successful promotion of the CURRENT turn retries
		// it — a pending demotion is never silently dropped by this mechanism.
		// The retained set is still turn-scoped (it is cleared with the
		// promotion target at the turn boundary), so a failed publication can
		// never reach back into a previous turn's row.
		const retained: ClineMessage[] = []
		for (const row of superseded) {
			// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01:
			//
			// The row keeps its COMPLETE original report text and its `ts`, so
			// the store and the webview reducer upsert it IN PLACE and the
			// chronological position is unchanged. What changes is only the
			// PRESENTATION identity:
			//
			//   - it stops presenting as an authoritative terminal completion
			//     (the authority marker is removed — this part is EAC-06's and
			//     EAC-07's qualified behaviour, unchanged);
			//   - it is explicitly classified as a SUPERSEDED completion
			//     PROPOSAL (`supersededCompletionReport`), which the webview
			//     renders as a compact, collapsed, expandable disclosure instead
			//     of a second full-length report body.
			//
			// The supersession fact comes from the coordinator's own per-turn
			// bookkeeping at the authority commit seam — a DIFFERENT row was
			// promoted by the C10 commit — never from report text, similarity,
			// adjacency or the task id.
			const demoted: ClineMessage = {
				...row,
				say: "text",
				partial: false,
				supersededCompletionReport: true,
			}
			delete (demoted as { isAuthoritativelyCompletedResult?: boolean }).isAuthoritativelyCompletedResult
			try {
				this.options.messages.emitHookMessage?.(demoted)
			} catch (err) {
				Logger.error(
					"[SdkController] Failed to demote a superseded completion row; the pending demotion is retained for the next successful promotion:",
					err,
				)
				retained.push(row)
			}
		}
		this.supersededCompletionAuthorityRows = retained
	}

	/**
	 * ACT-CLINEMM-BJCC-07-C1 (W4): record the PROMOTION TARGET for this turn,
	 * retaining any DIFFERENT row it displaces as SUPERSEDED.
	 *
	 * A replacement with the SAME `ts` is the in-place finalization of the
	 * CURRENT attempt (`content_start` partial -> `content_end` finalized), NOT
	 * a supersession, so it never demotes the row being kept.
	 */
	private retainCompletionAuthorityTarget(row: ClineMessage): void {
		const previous = this.pendingCompletionAuthorityRow
		if (previous && previous.ts !== row.ts) {
			this.supersededCompletionAuthorityRows.push(previous)
		}
		// ACT-CLINEMM-VCC-03I-R: SUPERSESSION CONSERVATION FOR A HELD CANDIDATE.
		//
		// A held candidate lives on the deferred barrier marker (its lifetime is
		// the barrier's). A NEWER authorized completion candidate retained for
		// this turn is the incumbent SUPERSESSION authority: the marker's older
		// candidate stops being the promotion target and becomes a superseded
		// provisional row, exactly like a row displaced from
		// `pendingCompletionAuthorityRow` (same `ts` is the SAME attempt being
		// finalized in place — never a supersession). The marker keeps its
		// identity; only the candidate ownership moves. This is why a fresh
		// submission in a continuation turn wins and the older held row is
		// demoted instead of both presenting as authoritative.
		const barrier = this.deferredCompletionBarrier
		if (barrier?.completionAuthorityRow && barrier.completionAuthorityRow.ts !== row.ts) {
			this.supersededCompletionAuthorityRows.push(barrier.completionAuthorityRow)
			this.deferredCompletionBarrier = this.withoutCompletionAuthorityRow(barrier)
		}
		this.pendingCompletionAuthorityRow = row
	}

	/**
	 * ACT-CLINEMM-VCC-03I-R: the owner-association field a deferred barrier
	 * marker carries when a completion candidate is being held by it.
	 *
	 * The CURRENT turn's promotion target is preferred; a candidate the LIVE
	 * marker already owns is the fallback (a repeated hold of the SAME held
	 * completion keeps its candidate across re-registrations). Returns an empty
	 * object when there is no candidate, so a legitimate candidate-less barrier
	 * branch never acquires one.
	 */
	private heldCompletionAuthorityRowField(fallback?: ClineMessage): { completionAuthorityRow?: ClineMessage } {
		const row = this.pendingCompletionAuthorityRow ?? fallback
		return row ? { completionAuthorityRow: row } : {}
	}

	/** The same barrier identity and reason, without the held candidate. */
	private withoutCompletionAuthorityRow(barrier: DeferredCompletionBarrier): DeferredCompletionBarrier {
		const { completionAuthorityRow: _released, ...identityOnly } = barrier
		return identityOnly
	}

	/**
	 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2/W3): resolve the footer for the
	 * row being promoted.
	 *
	 * Contract, and why each clause exists:
	 *
	 *   - It NEVER throws. A telemetry failure must not be able to change the
	 *     task's outcome (W3), and this runs inside the completion authorization
	 *     seam, where a throw would be visible as a completion failure.
	 *   - It returns `undefined` when TWL is positively not in use, so no footer
	 *     and no metadata field is attached at all.
	 *   - When TWL IS in use but the committed snapshot cannot be established,
	 *     the production resolver returns an explicit `availability:
	 *     "unavailable"` report — never zeros (W1 CORRECTION-02, W3).
	 */
	private resolveTerminalTelemetryReportForPromotion(
		runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome = "completed",
		subjectSessionId?: string,
	): ClineTerminalTelemetryReport | undefined {
		try {
			// ACT-…-CORRECTION-01 (W2): bind the publication to the SUBJECT session —
			// the one this terminal report belongs to — never to "whichever session
			// happens to be active later". Callers that already hold the subject
			// (the event batch's active session, or the cancelling session) pass it
			// explicitly; only the completion seam falls back to the active session,
			// which at the C10 commit IS the subject by construction.
			const sessionId = subjectSessionId ?? this.options.sessions.getActiveSession()?.sessionId ?? ""
			const provided = this.options.resolveTerminalTelemetryReport
			if (provided) return provided(sessionId, runtimeOutcome)
			// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: capture the TASK
			// timing ONCE at this publication boundary for THIS subject, and hand
			// the immutable value to the production resolver. A missing / throwing
			// capture degrades to explicit unavailability — it never suppresses the
			// Ledger telemetry and never changes the outcome.
			const taskTiming = this.captureTerminalTaskTimingForSubject(sessionId)
			return resolveTerminalTelemetryReportForSession(sessionId, runtimeOutcome, undefined, taskTiming)
		} catch (err) {
			Logger.warn(
				`[SdkController] Terminal telemetry report unavailable at the ${runtimeOutcome} publication seam; the outcome is unaffected: ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			return undefined
		}
	}

	/**
	 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: resolve the host-owned TASK
	 * timing for the SUBJECT at the terminal-report boundary. Never throws — a
	 * failing timing source must not be able to change the task outcome.
	 */
	private captureTerminalTaskTimingForSubject(subjectSessionId: string): ClineTerminalTaskTiming | undefined {
		try {
			const capture = this.options.captureTerminalTaskTiming
			if (!capture) return undefined
			return capture(subjectSessionId)
		} catch (err) {
			Logger.warn(
				`[SdkController] Terminal task-timing capture failed at a terminal publication seam; the outcome is unaffected: ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			return undefined
		}
	}

	/**
	 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1/G) — attach the
	 * unsuccessful-outcome telemetry to the host's EXISTING abnormal terminal
	 * report.
	 *
	 * WHY THIS SEAM AND NOT A NEW ONE. The host already publishes exactly one
	 * canonical abnormal terminal row per failed turn: the
	 * `ask:"api_req_failed"` row produced by `pushTurnErrorRows` (with the
	 * translator's own `say:"error"` companion). That row IS the unsuccessful
	 * terminal presentation surface — `api_req_failed` is documented as "the
	 * canonical ABNORMAL terminal response surface" (message-translator
	 * `case "error"`). Introducing a separate failure-report lifecycle would be
	 * a second terminal authority, so instead the footer is stamped onto that
	 * existing row.
	 *
	 * WHAT IT DELIBERATELY DOES NOT DO:
	 *
	 *   - it never calls successful-completion promotion, and never sets
	 *     `isAuthoritativelyCompletedResult`, so a failed run cannot be read as
	 *     a completed one;
	 *   - it never mutates the TWL ledger, so the footer describes the state the
	 *     run actually reached;
	 *   - it stamps at most ONE row per batch and skips a row that already
	 *     carries a footer, so repeated publication cannot accumulate;
	 *   - it does nothing when the batch contains an authoritative completion
	 *     row: success telemetry belongs to the C10 seam.
	 */
	private stampTerminalTelemetryOnAbnormalRows(messages: readonly ClineMessage[], subjectSessionId: string): void {
		if (messages.length === 0) return
		const hasAuthoritativeCompletion = messages.some((m) => m.say === "completion_result" && m.partial !== true)
		if (hasAuthoritativeCompletion) return
		let target: ClineMessage | undefined
		for (let index = messages.length - 1; index >= 0; index -= 1) {
			const candidate = messages[index]
			const isAbnormalTerminal =
				(candidate.type === "ask" && candidate.ask === "api_req_failed") ||
				(candidate.type === "say" && candidate.say === "error")
			if (isAbnormalTerminal) {
				target = candidate
				break
			}
		}
		if (target === undefined) return
		if (target.terminalTelemetryReport !== undefined) return
		const report = this.resolveTerminalTelemetryReportForPromotion("failed", subjectSessionId)
		if (report !== undefined) {
			target.terminalTelemetryReport = report
		}
		// ACT-CLINEMM-MPS-04-C3 (I4f) — the OPTIONAL host-generated skill-exposure
		// section on the SAME incumbent abnormal terminal row.
		//
		// It is an independent optional sibling of the ledger telemetry: it does
		// NOT require TWL, it never touches the row's `text` (so the model- and
		// host-authored failure message stays byte-identical), it is bound to
		// `subjectSessionId` (the session the failure belongs to, not "the active
		// session"), and it is stamped at most ONCE per row because a row that
		// already carries a section is skipped.
		//
		// The window-completeness fact stays `false`: this ACT has no route
		// coverage authority yet, so the published section is the honest
		// `unavailable` state with NULL totals — never a fabricated zero. The cut
		// freezes and releases the scope here, and it never throws, awaits or does
		// I/O, so a broken observer cannot change a failed run's outcome.
		if (target.skillExposureReport === undefined) {
			try {
				target.skillExposureReport = cutHostSkillExposureReportForSession(subjectSessionId)
			} catch {
				/* observation must not change the failure outcome */
			}
		}
	}

	private async checkElmCompletionAuthority(writerId: TurnStateWriterId): Promise<boolean> {
		const activeSession = this.options.sessions.getActiveSession()
		const sessionId = activeSession?.sessionId
		const taskId = this.options.getTask?.()?.taskId ?? sessionId ?? ""
		const turnSeq = this.options.messageTranslatorState.getMinter().epoch
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SEAM01-CORRECTION01-REAL-ELM-PROVIDER:
		// flush the per-session authority queue before reading the decision so
		// the Elm kernel has processed all records delivered up to the
		// consult point. The flush is a no-op when authority is OFF.
		try {
			await this.options.flushElmAuthorityForSession?.(sessionId ?? "")
		} catch (err) {
			Logger.warn(
				`[SdkController] Elm completion-authority flush threw at writerId=${writerId}; suppressing commit effect (no silent TS fallback): ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			return false
		}
		let decision: ElmCompletionAuthorityDecision
		try {
			decision = this.getElmCompletionAuthorityDecision(sessionId)
		} catch (err) {
			Logger.warn(
				`[SdkController] Elm completion-authority decision provider threw at writerId=${writerId}; suppressing commit effect (no silent TS fallback): ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			return false
		}
		const decisionId = `lifecycle-${taskId}-${turnSeq}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
		this.pendingLifecycleDecisionId = decisionId
		if (decision.kind === "authorize") {
			recordLifecycleTransitionTrace(
				lifecycleTransitionTraceRecord(
					this.lifecycleTraceContext(),
					"authority_decision",
					"authorized",
					"SdkSessionEventCoordinator.checkElmCompletionAuthority",
					"A-03",
				),
			)
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The FINAL AUTHORITY boundary — the Elm decision
			// that admits (or withholds) the completion commit.
			this.captureIncident({
				stage: "completion_authority",
				outcome: "authorized",
				sessionId: sessionId ?? "(none)",
				taskId: this.options.getTask?.()?.taskId,
				epoch: turnSeq,
				activeIdentity: this.activeIncidentIdentity(sessionId ?? undefined),
				phaseWriter: writerId,
				predicates: {
					elmDecision: "authorize",
				},
			})
			return true
		}
		if (decision.kind === "hold") {
			recordLifecycleTransitionTrace(
				lifecycleTransitionTraceRecord(
					this.lifecycleTraceContext(),
					"authority_decision",
					"held",
					"SdkSessionEventCoordinator.checkElmCompletionAuthority",
					"A-05",
				),
			)
			recordLifecycleTransitionTrace(
				lifecycleTransitionTraceRecord(
					this.lifecycleTraceContext(),
					"marker_suppressed",
					"no_authoritative_marker",
					"SdkSessionEventCoordinator.checkElmCompletionAuthority",
					"A-05",
				),
			)
			Logger.warn(
				`[SdkController] Elm completion-authority returned HOLD at writerId=${writerId} (reason=${decision.reason}); suppressing commit effect`,
			)
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The FINAL AUTHORITY boundary — Elm HELD the
			// completion. The hold REASON is captured so the
			// operator sees why the commit was withheld.
			this.captureIncident({
				stage: "completion_authority",
				outcome: "withheld",
				sessionId: sessionId ?? "(none)",
				taskId: this.options.getTask?.()?.taskId,
				epoch: turnSeq,
				activeIdentity: this.activeIncidentIdentity(sessionId ?? undefined),
				phaseWriter: writerId,
				predicates: {
					elmDecision: "hold",
					elmReason: decision.reason,
				},
			})
			return false
		}
		// failure: per ACT §3, no silent TS fallback. Suppress the
		// commit effect and surface the bounded classification.
		recordLifecycleTransitionTrace(
			lifecycleTransitionTraceRecord(
				this.lifecycleTraceContext(),
				"authority_decision",
				"failure",
				"SdkSessionEventCoordinator.checkElmCompletionAuthority",
				"A-05",
			),
		)
		recordLifecycleTransitionTrace(
			lifecycleTransitionTraceRecord(
				this.lifecycleTraceContext(),
				"marker_suppressed",
				"no_authoritative_marker",
				"SdkSessionEventCoordinator.checkElmCompletionAuthority",
				"A-05",
			),
		)
		Logger.warn(
			`[SdkController] Elm completion-authority returned FAILURE at writerId=${writerId} (classification=${decision.classification}); suppressing commit effect (no silent TS fallback)`,
		)
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
		// The FINAL AUTHORITY boundary — Elm FAILED. The
		// classification is captured.
		this.captureIncident({
			stage: "completion_authority",
			outcome: "failed",
			sessionId: sessionId ?? "(none)",
			taskId: this.options.getTask?.()?.taskId,
			epoch: turnSeq,
			activeIdentity: this.activeIncidentIdentity(sessionId ?? undefined),
			phaseWriter: writerId,
			predicates: {
				elmDecision: "failure",
				elmClassification: decision.classification,
			},
		})
		return false
	}

	/**
	 * ACT-CLINEMM-ELM-SEAM08.3-E3.1-QUALIFICATION:
	 *
	 * Test-only seam: lets a test inject a custom
	 * `invokeForProduction` for the E3.1 consult WITHOUT changing
	 * the production path (the default is `undefined`, so the
	 * production call uses the real `defaultInvokeElmKernel`). The
	 * seam is a single private field with a test backdoor setter;
	 * production code NEVER touches it. It exists to let the
	 * SEAM08.3 race / necessity tests exercise the production
	 * coordinator's E3.1 consult path with a controlled invoke
	 * (e.g. one that holds the consult in flight while the test
	 * mutates the live marker, or one that returns a specific
	 * directive kind to verify the host routing).
	 */
	private _e31TestInvokeForProduction:
		| ((facts: DeferredCompletionBarrierFactsJson) => Promise<DeferredCompletionBarrierElmConsult>)
		| undefined = undefined

	setE31TestInvokeForProductionForTests(
		invoke: ((facts: DeferredCompletionBarrierFactsJson) => Promise<DeferredCompletionBarrierElmConsult>) | undefined,
	): void {
		this._e31TestInvokeForProduction = invoke
	}

	/**
	 * ACT-CLINEMM-ELM-SEAM08.2-E3.1-PRODUCTION-CUTOVER:
	 * consult the deferred-completion-barrier Elm kernel for
	 * the E3.1 dedupe-vs-permit decision. The host retains all
	 * effect ownership; the Elm outcome routes to the existing
	 * TS branches.
	 *
	 * Returns one of:
	 *   "fallthrough"        — Elm authority unavailable (kernel
	 *                          offline, decode error, no_response,
	 *                          or non-directive consult). The
	 *                          ORIGINAL TS predecessor path runs.
	 *                          The C4 / C13 conservation contract
	 *                          requires this: the original request
	 *                          remains valid because the kernel
	 *                          never made a directive.
	 *   "request_superseded" — The live state has drifted since
	 *                          the consult was started (sessionId /
	 *                          taskId / epoch / marker presence).
	 *                          The original request is now OBSOLETE
	 *                          — it was computed against a snapshot
	 *                          that no longer represents the live
	 *                          owner. The TS predecessor must NOT
	 *                          run; the request is TERMINAL with
	 *                          no enqueue, no marker mutation, no
	 *                          dedupe mutation, and no completion
	 *                          commit. This holds REGARDLESS of the
	 *                          consult's outcome kind: a directive
	 *                          computed for an obsolete owner, a
	 *                          kernel_offline on an obsolete
	 *                          request, and a decode_error on an
	 *                          obsolete request all terminate the
	 *                          same way. (DCBR01 RED witness; see
	 *                          SEAM08.3-CORRECTION01 §P0 and the
	 *                          stale-fallback-on-drift review.)
	 *   "permit"             — the Elm consult says: this is a
	 *                          fresh obligation; fall through to
	 *                          the existing dedupe check. The
	 *                          Elm's `mustClearRearm` was already
	 *                          applied (or not) at the consult
	 *                          site.
	 *   "clear_rearm"        — the Elm consult says: real
	 *                          progress; release the REARM dedupe.
	 *                          (Equivalent to the TS L1633 branch.)
	 *   "already_sent"       — the Elm consult says: a prior
	 *                          successful enqueue for THIS exact
	 *                          dedupe key has already happened.
	 *                          Suppress.
	 *   "no_held_job_ids"    — the Elm consult says: the held set
	 *                          is empty at the consult point.
	 *                          Suppress.
	 *
	 * C5 stale-decision guard: the host revalidates the live
	 * identity AFTER the consult completes but BEFORE the
	 * outcome is returned. The precedence is:
	 *
	 *   - live state drift (regardless of directive kind) ->
	 *     "request_superseded" (TERMINAL; the original request
	 *     is obsolete, so the TS predecessor cannot run).
	 *   - still-valid request + non-directive consult
	 *     (kernel_offline / decode_error / no_response) ->
	 *     "fallthrough" (TS predecessor is safe because the
	 *     original request is still valid; the kernel made no
	 *     decision).
	 *   - still-valid request + directive consult -> the
	 *     directive routes to the existing branches.
	 */
	private async consultE31BarrierForFacts(
		facts: DeferredCompletionBarrierFactsInput,
	): Promise<"fallthrough" | "request_superseded" | "permit" | "clear_rearm" | "already_sent" | "no_held_job_ids"> {
		let consultResult: Awaited<ReturnType<typeof consultDeferredCompletionBarrierElmKernel>>
		try {
			// ACT-CLINEMM-ELM-SEAM08.3-E3.1-QUALIFICATION: when a test
			// has injected `_e31TestInvokeForProduction`, route the
			// consult through that custom invoke so the test can
			// observe / control the kernel's response. The test seam
			// only affects the E3.1 consult; production code never
			// sets this field. The custom invoke's return value is
			// passed through `validateConsultResult` by the public
			// adapter, so unknown kinds / wrong requestId echoes /
			// missing mustClearRearm are still rejected as
			// `decode_error` (REVIEWER P1 / SEAM08.1 invariant).
			consultResult = await consultDeferredCompletionBarrierElmKernel(facts, {
				...(this._e31TestInvokeForProduction ? { invokeForProduction: this._e31TestInvokeForProduction } : {}),
			})
		} catch (err) {
			// C4 / C13: the consult promise rejected; surface as
			// fallthrough so the original TS path runs.
			Logger.warn(
				`[SdkController] E3.1 deferred-completion-barrier consult threw; falling through to TS predecessor: ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
			return "fallthrough"
		}
		// C5 stale-decision guard (commit-time identity
		// revalidation). RE-READ the live state after the
		// consult completes; if the live state has drifted
		// since the kernel computed the directive, the
		// request is `request_superseded`
		// (ACT-CLINEMM-ELM-SEAM08.3-CORRECTION01-STALE-FALLBACK-ON-DRIFT).
		// The host reads:
		//   - sessionId: must equal facts.sessionId
		//   - taskId:    must equal facts.taskId
		//   - epoch:     must equal facts.markerEpoch
		//   - marker:    must still be present
		//
		// Precedence (CORRECTION01-bounded repair of the
		// SEAM08.3-CORRECTION01 ordering): the live-state
		// check fires BEFORE the directive-type check. The
		// reviewer's invariant is:
		//
		//   "A failed Elm consult can use the TypeScript
		//    predecessor. An obsolete request must not use
		//    the predecessor to perform effects against a
		//    newer owner."
		//
		// Therefore the obsolete-request check is the
		// OUTER guard, not the inner one. A non-directive
		// consult (kernel_offline / decode_error /
		// no_response) on a STILL-VALID request returns
		// "fallthrough" so the original TS predecessor
		// runs (the C4 / C13 invariant — the request is
		// still valid because the kernel made no decision).
		// The same non-directive consult on a SUPERSEDED
		// request (live marker cleared or advanced to a
		// new owner / task / epoch) returns
		// "request_superseded" — the kernel never made a
		// decision, but the request is obsolete and the
		// TS predecessor is NOT permitted to run effects
		// against a newer owner. A directive consult whose
		// facts no longer match the live state also returns
		// "request_superseded" for the same reason.
		//
		// Captured marker identity is sufficient to
		// identify the original operation; the
		// ownership-generation checks below remain
		// authoritative (the captured facts.sessionId /
		// facts.taskId / facts.markerEpoch are the
		// snapshot the host collected BEFORE the await).
		const liveMarker = this.deferredCompletionBarrier
		// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) —
		// "THE MARKER WAS NEVER PRESENT" IS NOT OBSOLETE-REQUEST DRIFT.
		//
		// THE DISTINCTION.
		// The obsolete-request guard exists to stop a DIRECTIVE that was
		// computed for a PREVIOUS owner from performing effects against a
		// NEWER one. That requires the marker to have EXISTED and then
		// changed: cleared, or re-registered under a different session /
		// task / epoch.
		//
		// A marker that was NEVER PRESENT is a different fact: there is no
		// held completion, so there is no previous owner to be stale
		// against. The consult's facts already say so explicitly
		// (`liveMarkerPresent: false`, and `markerEpoch: -1` /
		// `markerSessionId: ""` for the absent marker).
		//
		// Why this matters for the REQUIRED RESULT CONSUMPTION.
		// `enqueueCompletionContinuationIfHeld` serves TWO obligations: the
		// held COMPLETION (which the marker represents) and the host's own
		// INDEPENDENTLY AUTHORIZED result consumption (the held terminal
		// facts the model has not observed). The second one exists with or
		// without a marker. When the completion-hold dead end terminated
		// the run through the interrupted-run branch, no marker was ever
		// registered — and this guard then refused the settlement as
		// "superseded", SILENTLY DISCARDING the required result
		// consumption.
		//
		// WHAT IS UNTOUCHED.
		//   - A marker that WAS present and then cleared or advanced is
		//     STILL drift: `request_superseded` still fires, exactly as
		//     before.
		//   - A marker that is present but now belongs to a DIFFERENT
		//     session / task / epoch is STILL drift.
		//   - The consult's own directive remains the authority for the
		//     completion-commit barrier; this changes nothing there.
		//   - No completion is authorized, no run is resumed, and no state,
		//     scheduler, recorder or policy is added.
		// ACT-CLINEMM-STQ-01-C5 — COMMIT-TIME CONSERVATION.
		//
		// The captured request carries a CLOSED authority source decided by the
		// host at capture time. Revalidate it AFTER the asynchronous consult:
		//
		//  (a) marker-bound request: the marker identity (session/task/epoch)
		//      must still match the captured snapshot — the incumbent
		//      obsolete-request guard, unchanged.
		//  (b) independent result-drain request: the marker must STILL be absent,
		//      the entitlement must STILL be positive for the CURRENT owner, the
		//      owned result set must be IDENTICAL to the captured one, and the
		//      owner occurrence (session/task/epoch) must be unchanged. Marker
		//      absence at both times is NOT sufficient revalidation.
		//
		// A drifted request is `request_superseded` (TERMINAL: no effect, no
		// fallback grant, even when the consult returned a directive, a kernel
		// failure, or a non-directive outcome).
		const capturedAuthoritySource = facts.authoritySource ?? "marker_bound"
		const capturedEntitlement = facts.entitlementEvidence ?? "absent_or_unknown"
		// ACT-CLINEMM-STQ-01-C5 — ACTIVE OWNER / OCCURRENCE REVALIDATION, re-read
		// AFTER the asynchronous consult and applied to BOTH authority sources.
		// The ACT's semantics table requires it for a marker-bound request too
		// ("Marker-bound request; marker absent/changed, session/task/epoch/
		// generation changed after capture -> Deny stale request; no fallback").
		// This is a TIGHTENING only: no proven stale revalidation is relaxed and
		// every still-valid marker-bound request keeps the incumbent P1-P6 gates.
		const activeSessionNow = this.options.sessions.getActiveSession()
		const taskIdNow = this.options.getTask?.()?.taskId
		const epochNow = this.options.messageTranslatorState.getMinter().epoch
		const ownerOccurrenceDrifted =
			activeSessionNow?.sessionId !== facts.sessionId ||
			(taskIdNow ?? undefined) !== facts.taskId ||
			epochNow !== facts.currentEpoch
		const markerBoundDrifted =
			capturedAuthoritySource === "marker_bound" &&
			(liveMarker === undefined ||
				liveMarker.sessionId !== facts.sessionId ||
				liveMarker.taskId !== facts.taskId ||
				liveMarker.epoch !== facts.markerEpoch ||
				ownerOccurrenceDrifted)
		let independentDrainDrifted = false
		if (capturedAuthoritySource === "independent_result_drain") {
			const heldIdsNow = (this.options.getUnconsumedOwnedTerminalJobIds?.(facts.sessionId, facts.taskId) ?? [])
				.slice()
				.sort()
			const countNow = this.options.getUnconsumedOwnedTerminalResultCount?.(facts.sessionId) ?? 0
			const idsCaptured = facts.currentHeldSetSorted.slice().sort()
			const idsUnchanged = heldIdsNow.length === idsCaptured.length && heldIdsNow.every((id, i) => id === idsCaptured[i])
			independentDrainDrifted =
				liveMarker !== undefined ||
				capturedEntitlement !== "positive" ||
				!(countNow > 0 && heldIdsNow.length > 0) ||
				!idsUnchanged ||
				activeSessionNow?.sessionId !== facts.sessionId ||
				(taskIdNow ?? undefined) !== facts.taskId ||
				epochNow !== facts.currentEpoch
		}
		const liveStateDrifted = markerBoundDrifted || independentDrainDrifted
		// OBSOLETE-REQUEST GUARD (outer). Fires for BOTH
		// directive and non-directive consults when the
		// live state has drifted. An Elm rejection or a
		// kernel failure on a stale request is still an
		// obsolete request — the TS predecessor is NOT
		// permitted to run.
		if (liveStateDrifted) {
			return "request_superseded"
		}
		// Non-directive outcomes (kernel_offline /
		// decode_error / no_decision) on a STILL-VALID
		// request: the TS predecessor path runs. The
		// request is still valid because the kernel
		// made no decision.
		if (consultResult.kind !== "directive") {
			return "fallthrough"
		}
		const v = consultResult.value
		switch (v.kind) {
			case "permit_enqueue":
				// The Elm consult's `mustClearRearm` is the
				// authoritative signal. The TS L1633 branch
				// (in the caller's pre-cond state) was
				// pre-Elm-cutover; under SEAM08.2 the Elm's
				// signal drives the same effect. We surface
				// `clear_rearm` to the caller so the caller
				// can decide whether to clear the dedupe slot.
				// Note: the caller's existing `if
				// (priorSortedHeld !== undefined)` branch
				// (TS L1633) STILL runs on the fallthrough
				// path; under the Elm-directive path, the
				// Elm's signal OVERRIDES the TS branch via
				// the explicit `clear_rearm` return.
				return v.mustClearRearm ? "clear_rearm" : "permit"
			case "suppress_duplicate":
				return "already_sent"
			case "preserve_barrier":
				return "no_held_job_ids"
			case "reject_stale_identity":
				// The kernel saw facts that the host's
				// commit-time revalidation (above) also
				// confirmed as drifted; the liveStateDrifted
				// branch already returned "request_superseded".
				// Reaching this case means the kernel rejected
				// but the host's revalidation did not detect
				// drift — a conservative safety net. Treat as
				// supersession rather than running the TS
				// predecessor (the kernel's directive is the
				// authoritative signal; the host must honor
				// it). This preserves the stale-request
				// conservation invariant: an Elm-rejected
				// request is never routed to the TS
				// predecessor.
				Logger.warn(
					`[SdkController] E3.1 deferred-completion-barrier consult returned reject_stale_identity(${v.reason}) but host revalidation saw no drift; treating as request_superseded for safety`,
				)
				return "request_superseded"
			default:
				return "fallthrough"
		}
	}

	async reevaluateDeferredCompletionBarrier(): Promise<void> {
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U1 discriminator. Every call increments
		// reevaluateEntered; the U2..U7 counters below record the
		// decision the production code made. §11 invariant:
		// every predicate is captured into a local const and the
		// SAME const is used for the production check AND the
		// record*() call. No provider is invoked twice.
		recordReevaluateEntered()
		const marker = this.deferredCompletionBarrier
		if (!marker) {
			recordMarkerMissing()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The marker was ABSENT at re-evaluation. There is
			// nothing to compare — the absence itself is the
			// fact. No identity is fabricated.
			this.captureIncident({
				stage: "barrier_reevaluation",
				outcome: "marker_missing",
				sessionId: "(none)",
				taskId: this.options.getTask?.()?.taskId,
				epoch: this.options.messageTranslatorState.getMinter().epoch,
				activeIdentity: undefined,
			})
			// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) —
			// THE REQUIRED RESULT CONSUMPTION IS SETTLED WITHOUT A HELD
			// COMPLETION.
			//
			// THE DEFECT THIS CORRECTION REPAIRS.
			// There is no HELD COMPLETION here — the marker is absent — so the
			// completion commit is impossible on this path and nothing about
			// it is fabricated. But the host can still OWN required result
			// consumption: a background job's terminal fact that the model has
			// not yet observed. That obligation is host-owned and
			// INDEPENDENTLY AUTHORIZED; it is not one of the ledger's
			// obligations and it is not released by the ledger's state.
			//
			// The completion-hold dead end terminated the run through the
			// INTERRUPTED-run branch, which never registers a
			// completion-commit marker. Returning early here therefore
			// SILENTLY DISCARDED the required result consumption: the held
			// terminal facts were dropped and the model never got its bounded
			// opportunity to observe them.
			//
			// An all-blocked ledger is a reason to stop RE-PROMPTING the model
			// about the blocked obligation. It is NOT a reason to abandon the
			// host-owned work that was independently authorized.
			//
			// WHAT THIS DOES NOT DO.
			//   - it does NOT authorize a completion: the completion commit is
			//     still gated by the marker, which is absent here, so no
			//     `completed` phase can be written on this path;
			//   - it does NOT resume anything automatically: the continuation is
			//     the host's existing, bounded prompt enqueue, and the model
			//     must still act on it;
			//   - it adds NO new state, scheduler, recorder or policy.
			await this.settleRequiredResultConsumption()
			return
		}
		recordMarkerPresent()
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION04-LIVE-ACTIVE-SESSION-LOOKUP-DISCRIMINATOR:
		// U2.5 discriminator. The active-session lookup is the
		// ONLY pre-U3 branch the CORRECTION03 instrumentation
		// did not cover. The marker was just observed present; if
		// the active session has been disposed (e.g. by an
		// intervening session switch), this branch silently
		// clears the marker and returns — which is exactly what
		// the LIVE chronology shows (markerPresent=1 followed by
		// markerMissing=1, with no identity mismatch recorded).
		// §11 invariant: getActiveSession() is called exactly
		// once; the same `activeSession` const is reused for
		// BOTH the production check AND the record*() dispatch.
		recordActiveSessionLookupEntered()
		const activeSession = this.options.sessions.getActiveSession()
		const sessionMatched = !!activeSession && marker.sessionId === activeSession.sessionId
		recordRequestedSessionMatched(sessionMatched)
		if (!activeSession) {
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION04-LIVE-ACTIVE-SESSION-LOOKUP-DISCRIMINATOR:
			// Captures the LIVE scenario where the marker flip
			// happens at the active-session lookup, NOT at any
			// identity mismatch. The `recordActiveSessionMissing`
			// call also records `markerClearedForMissingSession`
			// and sets `lastStopReason = "active_session_missing"`.
			recordActiveSessionMissing()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The marker was CLEARED because there is no active
			// session. The MARKER identity is captured (the
			// session that held the obligation) alongside the
			// ABSENCE of an active identity. The two are
			// deliberately different fields so an operator can
			// see which session's obligation was dropped.
			this.captureIncident({
				stage: "marker_clearance",
				outcome: "session_missing",
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: undefined,
				predicates: {
					sessionMatched: sessionMatched,
				},
			})
			this.deferredCompletionBarrier = undefined
			this.bcbHoldResumablePublished = false
			return
		}
		recordActiveSessionPresent()
		if (marker.sessionId !== activeSession.sessionId) {
			recordSessionMismatch()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The marker was CLEARED by a SESSION MISMATCH.
			// BOTH identities are captured: the marker's
			// session and the ACTIVE session. A boolean
			// mismatch counter alone cannot say which
			// session held the obligation.
			this.captureIncident({
				stage: "marker_clearance",
				outcome: "session_mismatch",
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: {
					sessionId: activeSession.sessionId,
					taskId: this.options.getTask?.()?.taskId,
					epoch: this.currentEpochAtReevaluation(),
				},
				predicates: {
					sessionMatched: sessionMatched,
				},
			})
			this.deferredCompletionBarrier = undefined
			this.bcbHoldResumablePublished = false
			return
		}
		const taskId = this.options.getTask?.()?.taskId
		if (marker.taskId !== taskId) {
			recordTaskMismatch()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The marker was CLEARED by a TASK MISMATCH. Both
			// the marker's task and the active task are
			// captured so the operator can attribute the
			// mismatch to a specific task pair.
			this.captureIncident({
				stage: "marker_clearance",
				outcome: "task_mismatch",
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: {
					sessionId: activeSession.sessionId,
					taskId: taskId,
					epoch: this.currentEpochAtReevaluation(),
				},
			})
			this.deferredCompletionBarrier = undefined
			this.bcbHoldResumablePublished = false
			return
		}
		const currentEpoch = this.options.messageTranslatorState.getMinter().epoch
		if (marker.epoch !== currentEpoch) {
			recordEpochMismatch()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The marker was CLEARED by an EPOCH MISMATCH.
			// Both the marker's epoch and the live epoch are
			// captured — this is the "did that phase survive a
			// session switch without its original completion
			// obligation?" question.
			this.captureIncident({
				stage: "marker_clearance",
				outcome: "epoch_mismatch",
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: {
					sessionId: activeSession.sessionId,
					taskId: taskId,
					epoch: currentEpoch,
				},
			})
			this.deferredCompletionBarrier = undefined
			this.bcbHoldResumablePublished = false
			return
		}
		// ACT-CLINEMM-STQ-01-C3 — DEFERRED NON-RESURRECTION (Site B).
		//
		// The barrier marker passed the SAME turn identity fence above
		// (`sessionId`, `taskId`, `epoch`), so the accepted terminal outcome
		// classification describes the occurrence that OWNS this marker. An
		// accepted controlled non-success outcome can never be released as a
		// successful completion: the marker is DISCARDED without a phase write,
		// a C10 capture or an authority-marker promotion. No deposit happens on
		// the Site A path for such an occurrence either, so this is the
		// defensive conservation fence for a marker that was deposited before
		// the accepted outcome was classified. The incumbent owned-result
		// consumption path is untouched: with the marker absent, the next
		// re-evaluation reaches the existing marker-absent branch
		// (`settleRequiredResultConsumption`).
		if (this.acceptedControlledNonSuccessTerminalOutcome()) {
			Logger.warn(
				`[SdkController] held completion for session ${activeSession.sessionId} belongs to an accepted non-success terminal outcome; discarding the deferred marker (no successful completion)`,
			)
			this.recordCompletionAuthorityProvenance("held", "accepted_non_success_terminal_outcome")
			this.deferredCompletionBarrier = undefined
			this.bcbHoldResumablePublished = false
			return
		}
		// Same predicate as the admission guard. Fail-closed on
		// pending-prompt authority. NO `ownerStillRunning` —
		// notify=false jobs are not completion-relevant.
		const pendingPromptCountRead: PendingPromptCountRead = this.options.getPendingPromptCount?.(activeSession.sessionId) ?? {
			available: false,
		}
		const pendingPromptAuthorityUnknown = pendingPromptCountRead.available !== true
		const pendingPromptsKnown = pendingPromptCountRead.available === true ? pendingPromptCountRead.count : 0
		const activeNotifyCount = this.options.getActiveNotifyCount?.(activeSession.sessionId, taskId) ?? 0
		// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
		// Per-job wake-authority consult on each notify-owned
		// jobId launched by THIS turn. The same predicate as
		// the C10 barrier admission guard. The barrier re-
		// evaluation MUST also consult this so a held completion
		// does not fire when the wake-driven turn is the canonical
		// authority.
		const launchedBackgroundJobIds = this.options.messageTranslatorState.getLaunchedBackgroundJobIds()
		let perJobOutstandingNotifyWork = false
		let perJobSuppressOriginatingCompletion = false
		if (launchedBackgroundJobIds.length > 0) {
			for (const jid of launchedBackgroundJobIds) {
				if (this.options.hasActiveNotify?.(jid)) {
					// Case 1: marker alive.
					perJobOutstandingNotifyWork = true
				} else if (
					this.options.wasWakeDispatchRequested?.(jid) === true &&
					this.options.wasWakeDelivered?.(jid) !== true &&
					this.options.wasWakeDispatchFailed?.(jid) !== true
				) {
					// CORRECTION03: dispatch REQUESTED, ack pending.
					perJobOutstandingNotifyWork = true
				} else if (this.options.wasWakeDelivered?.(jid)) {
					// Case 3: wake-driven turn owns completion.
					perJobSuppressOriginatingCompletion = true
				}
				// Case 4 (wasWakeDispatchFailed): ALLOW. Wake lost.
				// Case 5 (isWakeAuthoritySettled via discard): ALLOW.
			}
		}
		const outstandingAutonomousWork =
			pendingPromptAuthorityUnknown || pendingPromptsKnown > 0 || activeNotifyCount > 0 || perJobOutstandingNotifyWork
		// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01: extend the
		// barrier predicate to include the running task-owned
		// background-job aggregate (the CommandJobManager primitive
		// `hasRunningBackgroundJobForOwner(activeSession.sessionId)`).
		// This closes the live
		// HALT_BACKGROUND_TERMINAL_REENTERS_COMPLETED_TASK defect:
		// the predecessor TQCB01 barrier only consulted notify=true
		// markers, so notify=false (fire-and-forget) jobs did not
		// block completion and 4 such jobs each produced a
		// wake-driven submit_and_exit.
		const ownerStillRunning = this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U6 discriminator. Capture the predicate once (§11
		// invariant — no provider is invoked twice), record the
		// fact, then the production check uses the same const.
		if (ownerStillRunning) {
			recordOwnerStillRunning()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The re-evaluation HELD here. Capture the exact
			// branch and the predicate responsible, using the
			// SAME already-evaluated production locals the
			// production check used (§11 invariant).
			this.captureIncident({
				stage: "early_return",
				outcome: "held",
				sessionId: activeSession.sessionId,
				taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
				predicates: {
					ownerStillRunning: ownerStillRunning,
					pendingPromptAuthorityUnknown: pendingPromptAuthorityUnknown,
					pendingPromptsKnown: pendingPromptsKnown,
					activeNotifyCount: activeNotifyCount,
					perJobOutstandingNotifyWork: perJobOutstandingNotifyWork,
					outstandingAutonomousWork: outstandingAutonomousWork,
				},
			})
			return
		}
		// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01:
		// extend the barrier predicate to include the second
		// conjunct of the BCB01 §0.1 frozen invariant:
		// `unconsumed_owned_terminal_results == 0`. This catches
		// the case where a task-owned job has REACHED terminal
		// state but the agent has not yet observed the terminal
		// fact (notify=true wake in flight / held; notify=false
		// observation registered but not consumed). Without this
		// check, completion would commit against a held terminal
		// identity, silently truncating the conversation's
		// information content. Wired to
		// `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner`
		// by SdkController.
		const unconsumedOwnedTerminalResultCount =
			this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U7 discriminator. The provider is invoked exactly once
		// (§11 invariant — capture to local const, then use the
		// const for BOTH the record and the production check).
		// `unconsumedTerminalCountLast` is captured for every
		// reevaluation so the operator can correlate the LIVE
		// `terminal_committed=3` chronology against the
		// upstream-visible count without exposing raw job IDs.
		recordUnconsumedTerminalCountRead({
			count: unconsumedOwnedTerminalResultCount,
			positive: unconsumedOwnedTerminalResultCount > 0,
		})
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-UNRESOLVABLE-TERMINAL-OUTCOME01-CORRECTION01:
		// The LIVE specimen (session 1791413688644_o729w) proved the
		// BCB01 §0.1 second conjunct has a count/list divergence:
		// `unconsumedTerminalCountPositive=0` BUT
		// `heldJobIdsCountLast=7`. The conservation chain consulted
		// only the COUNT provider; with count=0 it falsely cleared
		// the barrier and committed completion while 7 IDs were
		// still held in the IDs listing.
		//
		// Bounded repair (one line): also consult the IDs list. The
		// barrier holds whenever EITHER the count OR the list reports
		// a non-empty obligation. The IDs-list provider
		// `getUnconsumedOwnedTerminalJobIds` is wired by
		// `SdkController` to
		// `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner`
		// — the same upstream source as the count provider. The
		// captured local const is reused for BOTH the record*() call
		// AND the production check (§11 invariant — provider invoked
		// exactly once per reevaluation).
		const unconsumedOwnedTerminalJobIds =
			this.options.getUnconsumedOwnedTerminalJobIds?.(activeSession.sessionId, taskId) ?? []
		const heldObligation = unconsumedOwnedTerminalResultCount > 0 || unconsumedOwnedTerminalJobIds.length > 0
		// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION04:
		// Trigger the bounded coalesced continuation at the terminal-
		// idle / Q5 re-evaluation transition (not just at the
		// initial-done path that the CORRECTION03 trigger fired at).
		// This closes the live chronology described in
		// HALT_FINALIZATION_TRIGGER_AT_WRONG_TRANSITION: the model
		// called `submit_and_exit` while a notify=false job was
		// still RUNNING (so `unconsumedOwnedTerminalResultsForC10 ===
		// 0` at submit time and the CORRECTION03 trigger did NOT
		// fire), then the job became terminal and
		// `reevaluateDeferredCompletionBarrier` was driven by the
		// terminal-idle event. With this fix, that terminal-idle
		// re-evaluation fires the coalesced continuation once
		// (deduped by `(sessionId, taskId, epoch)`), giving the
		// model a bounded opportunity to call `command_status` for
		// each held jobId and re-issue `submit_and_exit`.
		//
		// The trigger is fire-and-forget (`void ...`) so the
		// re-evaluation function never blocks on the host's
		// ack. Once the continuation is delivered, the next turn
		// drains the prompt via PendingPromptsController, observes
		// the held terminal facts via Path B / Path C, and the
		// BCB01 second conjunct resolves to 0 — at which point
		// the held completion commits exactly once via the
		// existing setTurnPhase("completed", ...) path below.
		if (heldObligation) {
			// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
			//
			// THE HOST-OWNED RECONCILIATION, BEFORE ANY MODEL PROMPT.
			//
			// The held-obligation conjunct is the LAST gate that holds the
			// C10 commit on a background job's terminal fact. Until now the
			// ONLY way that gate could be released was a MODEL-AUTHORIZED
			// `command_status` — the continuation prompt below merely
			// INSTRUCTS the model to make that call. For a job that
			// terminalized with an UNPROVEN containment postcondition the
			// terminal fact is PERMANENTLY unrecoverable (no
			// `command_job_terminal_committed` ⇒ no compact receipt ⇒
			// `observation_unavailable` forever), so the model can NEVER
			// discharge the obligation and the barrier holds forever.
			//
			// The HOST reconciles the held set FIRST, using the existing
			// authoritative job state and durable receipts. The
			// reconciliation is bound to the CURRENT owner triple and to
			// the held identities read above, so it is idempotent for an
			// unchanged obligation generation.
			//
			// SEMANTIC CONTINUATION (contract C): the model is invoked
			// ONLY when newly available MATERIAL information requires model
			// interpretation. A settlement that merely changes bookkeeping
			// (the observation credit released, the obligation retired)
			// carries NO new material information — the terminal fact was
			// never recoverable — so it must NOT trigger a model request.
			// The barrier therefore re-evaluates the completion gate
			// DIRECTLY after the reconciliation.
			const hotsSettledJobIds =
				this.options.settleOwnedTerminalObservations?.(activeSession.sessionId, taskId, unconsumedOwnedTerminalJobIds) ??
				[]
			if (hotsSettledJobIds.length > 0) {
				// The host settled at least one observation obligation. The
				// completion intent is ALREADY RETAINED (the deferred
				// completion barrier marker carries the session/task/epoch
				// triple), so the authoritative gate is re-evaluated
				// WITHOUT requiring the model to reissue an unchanged
				// completion request.
				//
				// The re-evaluation re-reads every incumbent guard (the
				// unconsumed-terminal conjunct, the running-job conjunct,
				// the containment-failure conjunct and the Elm completion
				// authority), so NO guard is bypassed and NO second
				// completion authority is created.
				Logger.warn(
					`[SdkController] host-owned terminal settlement released ${hotsSettledJobIds.length} held observation obligation(s) for session ${activeSession.sessionId} (jobs=${hotsSettledJobIds.join(",")}); re-evaluating the completion gate without a model request`,
				)
				await this.reevaluateDeferredCompletionBarrier()
				return
			}
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
			// U8 discriminator. The actual `enqueueIfHeldEntered`
			// counter is incremented INSIDE
			// `enqueueCompletionContinuationIfHeld` (so it counts
			// every entry — including direct callers — not just
			// this reevaluation-driven one). The
			// `recordEnqueueCompletionContinuationInvoked` (U11)
			// counter is incremented INSIDE that method too,
			// right before the actual options callback is invoked.
			// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
			// Bounded finalization-authority trigger. Fire AT MOST
			// ONCE per `(sessionId, epoch)`. The dedupe key uses
			// the marker's epoch (the same epoch the barrier
			// was registered under) so the continuation is bound
			// to the just-held submit_and_exit's epoch.
			//
			// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01:
			// capture sessionId/taskId at fire time so the
			// `.then` mapping can validate the resolution is
			// still current (C4 adversarial guard against a
			// task replacement between fire and resolution).
			//
			// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
			// ALSO capture the enqueue's epoch. The BCB block
			// registered the marker with the same epoch that
			// the enqueue was fired on (the marker is set on
			// the prior line, the enqueue is fired immediately
			// after — both reads of `getMinter().epoch` happen
			// within the same synchronous call frame, so they
			// see the SAME epoch value). The captured
			// `enqueueEpoch` is the obligation's identity; the
			// helper refuses to stamp a marker whose epoch
			// differs (a stale K resolving after the BCB has
			// advanced to K+1 must NOT stamp K+1's marker).
			const capturedSessionId = activeSession.sessionId
			const capturedTaskId = taskId
			const capturedEnqueueEpoch = this.options.messageTranslatorState.getMinter().epoch
			// ACT-CLINEMM-EAC-TOCA-C1 — capture the successor-admission generation
			// at the decision boundary so a successor admitted before the verdict
			// is applied makes this verdict causally obsolete.
			const capturedSuccessorAdmissionGeneration = this.bcbSuccessorAdmissionGeneration
			void this.enqueueCompletionContinuationIfHeld(capturedSessionId, unconsumedOwnedTerminalResultCount, capturedTaskId)
				.then((outcome) => {
					if (outcome.kind === "delivered") {
						Logger.warn(
							`[SdkController] completion continuation turn enqueued from terminal-idle re-evaluation for session=${capturedSessionId} heldJobIds=${outcome.heldJobIds.length} (epoch=${outcome.continuationSessionEpoch})`,
						)
					} else if (outcome.kind === "no_held_job_ids") {
						Logger.warn(
							`[SdkController] completion continuation suppressed at terminal-idle re-evaluation for session=${capturedSessionId}: count>0 but getUnconsumedOwnedTerminalJobIds returned 0 (count-based fallback)`,
						)
					}
					// Publish a typed host-owned reason for the
					// blocked outcomes (C5/C6/C7). The mapping
					// is no-op for `delivered`, `not_held`,
					// `no_held_job_ids`, `already_sent`,
					// `session_gone`, `no_callback` — none of
					// these is a "blocked" verdict.
					//
					// CORRECTION01: the helper now receives
					// the captured enqueue epoch and binds the
					// publication to a marker of the same epoch
					// (no fabrication, no cross-epoch stamp).
					this.applyBlockedCompletionContinuationOutcome(
						{
							sessionId: capturedSessionId,
							taskId: capturedTaskId,
							enqueueEpoch: capturedEnqueueEpoch,
							successorAdmissionGeneration: capturedSuccessorAdmissionGeneration,
						},
						outcome,
					)
				})
				.catch((error) => {
					Logger.warn(
						`[SdkController] completion continuation enqueue at terminal-idle re-evaluation failed for session=${capturedSessionId}: ${
							error instanceof Error ? error.message : String(error)
						}`,
					)
				})
			return
		}
		if (outstandingAutonomousWork) {
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
			// U5 discriminator. Recorded AFTER the predicate
			// (the existing `outstandingAutonomousWork` const
			// already captured at line 833) so the production
			// check and the record*() share the SAME fact (§11
			// invariant).
			recordOutstandingAutonomousWork()
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The re-evaluation HELD here. Capture the exact
			// branch and the predicate responsible, using the
			// SAME already-evaluated production locals the
			// production check used (§11 invariant).
			this.captureIncident({
				stage: "early_return",
				outcome: "held",
				sessionId: activeSession.sessionId,
				taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
				predicates: {
					outstandingAutonomousWork: outstandingAutonomousWork,
					pendingPromptAuthorityUnknown: pendingPromptAuthorityUnknown,
					pendingPromptsKnown: pendingPromptsKnown,
					activeNotifyCount: activeNotifyCount,
					perJobOutstandingNotifyWork: perJobOutstandingNotifyWork,
					ownerStillRunning: ownerStillRunning,
				},
			})
			return
		}
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U7 discriminator — the negotiated condition was that
		// the unconsumed terminal count was zero AND the
		// reevaluation fell through past the count>0 branch.
		// Record `no_unconsumed_terminal` so a LIVE with
		// `unconsumedTerminalCountPositive=0` AND
		// `lastStopReason=no_unconsumed_terminal` pinpoints
		// HALT_TERMINAL_ACCOUNTING_DIVERGENCE.
		recordNoUnconsumedTerminal()
		// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
		// If the wake-driven turn owns terminal completion for any
		// notify-owned jobId launched by this turn, the originating
		// turn's completion commit is SUPPRESSED — the deferred
		// marker is held forever (the wake-driven turn will commit
		// its own `completed` phase transition when it runs). The
		// epoch supersession check above will eventually clear the
		// deferred marker when the wake-driven turn ends.
		if (perJobSuppressOriginatingCompletion) {
			Logger.warn(
				`[SdkController] outstanding obligations resolved for session ${activeSession.sessionId} but wake-driven turn owns terminal completion; suppressing originating completion commit (BNCA barrier)`,
			)
			return
		}

		// ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
		// (CFC10AR01 -- SITE B): the CONTAINMENT conjunct on the
		// DEFERRED C10 release.
		//
		// The checks above are OBSERVATION / LIVENESS accounting: the
		// held-obligation count drains when the agent OBSERVES the
		// terminal fact, and the manager's active map is empty on BOTH
		// the clean path and the containment-failure path. A drained
		// observation therefore proves NOTHING about process safety.
		//
		// A job whose terminal postcondition was not `gone` carries an
		// UNRESOLVED subprocess-safety obligation. The completion stays
		// HELD: the deferred marker is PRESERVED (exactly like the
		// `heldObligation` / `outstandingAutonomousWork` holds above),
		// so a later re-evaluation can release it if the containment
		// failure is ever resolved. NO `completed` phase write, NO
		// `task_completion_committed` capture and NO authoritative
		// marker promotion occur on this path.
		//
		// The classification is OWNER-SCOPED and uses the SAME shared
		// helper as the immediate C10 barrier (Site A) and the Q5 path
		// (Site C): a FOREIGN owner's failure does not block, an
		// UNKNOWN owner fails closed.
		const containmentLedgerDetailDeferredC10 = newContainmentLedgerDetail()
		const unresolvedContainmentFailuresForDeferredC10 = this.unresolvedContainmentFailuresForOwner(
			this.options.getBackgroundCommandJobStates?.(),
			this.options.getBackgroundCommandJobOwners?.(),
			activeSession.sessionId,
			containmentLedgerDetailDeferredC10,
		)

		// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01
		// (CLCR01): capture the EXACT blocking job id set and
		// each blocker's ownership class at the deferred C10
		// re-evaluation boundary.
		this.captureContainmentLedgerBlockingSet(
			activeSession.sessionId,
			"deferred_c10_reevaluation",
			unresolvedContainmentFailuresForDeferredC10,
			containmentLedgerDetailDeferredC10,
		)
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the C10 RE-EVALUATION observation. This is the record that
		// answers "which C10 re-evaluation was requested after the
		// reconciliation, and what were the ACTUAL remaining
		// blockers?" — the exact gap the 2026-11-05 LIVE incident
		// could not close.
		//
		// The remaining blockers are the ALREADY-EVALUATED production
		// values; no additional process inspection happens here.
		this.captureAutomaticIncident({
			stage: "c10_reevaluated",
			outcome: "c10_reevaluated",
			sessionId: activeSession.sessionId,
			taskId,
			epoch: marker.epoch,
			barrierId: this.currentBarrierId(activeSession.sessionId, taskId, marker.epoch),
			detail: {
				remainingBlockingJobCount: unresolvedContainmentFailuresForDeferredC10.length,
				unconsumedTerminalCount: unconsumedOwnedTerminalResultCount,
				ownerStillRunning,
				heldObligation,
				outstandingAutonomousWork,
			},
			blockingJobIds: unresolvedContainmentFailuresForDeferredC10,
		})
		// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (HOTS-01-C01) — C2 REPAIR: the DEFERRED RE-EVALUATION hold.
		//
		// A terminal fact the host-owned settlement released because it
		// could NEVER be delivered (the `capacity_refused` branch with
		// no capacity-drop receipt) is gone for good. The held
		// obligation is already released, so the held-obligation
		// conjunct does NOT hold the commit — WITHOUT this hold the
		// re-evaluation would CLEAR the deferred marker and commit the
		// completion successfully while the owner's terminal fact was
		// permanently unrecoverable.
		//
		// The read does NOT consume anything: the per-job verdict stays
		// retained, the deficiency stays visible, and explicit operator
		// recovery remains available.
		const unrecoverableSettledForDeferredC10 = this.unrecoverableSettledObservationsAtCommitBoundary(activeSession.sessionId)
		if (unrecoverableSettledForDeferredC10.length > 0) {
			Logger.warn(
				`[SdkController] outstanding obligations resolved for session ${activeSession.sessionId} but an unrecoverable settled observation remains (jobs=${unrecoverableSettledForDeferredC10.join(",")}); holding the deferred completion (HOTS-01-C01 barrier)`,
			)
			this.captureAutomaticIncident({
				stage: "completion_held",
				outcome: "unrecoverable_settled_observation",
				sessionId: activeSession.sessionId,
				taskId,
				epoch: marker.epoch,
				barrierId: this.currentBarrierId(activeSession.sessionId, taskId, marker.epoch),
				detail: {
					holdReason: "unrecoverable_settled_observation",
					unrecoverableSettledJobIds: unrecoverableSettledForDeferredC10,
				},
				blockingJobIds: unrecoverableSettledForDeferredC10,
			})
			// The marker is PRESERVED (not cleared) — this is a hold,
			// not a clearance.
			return
		}
		if (unresolvedContainmentFailuresForDeferredC10.length > 0) {
			Logger.warn(
				`[SdkController] outstanding obligations resolved for session ${activeSession.sessionId} but an unresolved containment failure remains (jobs=${unresolvedContainmentFailuresForDeferredC10.join(",")}); holding the deferred completion (CFC10AR01 barrier)`,
			)
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01
			// (AICE01): the AUTOMATIC incident capture at the
			// authoritative C10 hold.
			//
			// This is the ACT's core requirement: the evidence is
			// preserved WHEN THE HOLD HAPPENS, not when the user
			// eventually asks for a dump. The capture is a complete
			// no-op when the diagnostic is disarmed, and it NEVER
			// changes the hold decision.
			this.captureAutomaticIncident({
				stage: "completion_held",
				outcome: "unresolved_containment_failure",
				sessionId: activeSession.sessionId,
				taskId,
				epoch: marker.epoch,
				barrierId: this.currentBarrierId(activeSession.sessionId, taskId, marker.epoch),
				detail: {
					holdReason: "unresolved_containment_failure",
					unresolvedContainmentFailureCount: unresolvedContainmentFailuresForDeferredC10.length,
					unconsumedTerminalCount: unconsumedOwnedTerminalResultCount,
					ownerStillRunning,
					heldObligation,
					outstandingAutonomousWork,
				},
				blockingJobIds: unresolvedContainmentFailuresForDeferredC10,
			})
			// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
			// The deferred re-evaluation HELD on an unresolved
			// containment failure. The marker is PRESERVED (not
			// cleared) — this is a hold, not a clearance.
			this.captureIncident({
				stage: "early_return",
				outcome: "held",
				sessionId: activeSession.sessionId,
				taskId,
				epoch: marker.epoch,
				markerIdentity: {
					sessionId: marker.sessionId,
					taskId: marker.taskId,
					epoch: marker.epoch,
				},
				activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
				predicates: {
					outstandingAutonomousWork: outstandingAutonomousWork,
					ownerStillRunning: ownerStillRunning,
					heldObligation: heldObligation,
					unresolvedContainmentFailureCount: unresolvedContainmentFailuresForDeferredC10.length,
				},
				detail: {
					holdReason: "unresolved_containment_failure",
				},
			})
			return
		}

		// All conservation checks pass: commit the held
		// completion transition exactly once.
		Logger.warn(
			`[SdkController] outstanding obligations resolved; releasing held completion for session ${activeSession.sessionId} (epoch=${marker.epoch})`,
		)
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
		// The marker is CLEARED BY RELEASE. The original hold
		// is linked to the authoritative completion: the
		// predicate values that were true at hold time are
		// recorded again here as FALSE (they were re-evaluated
		// by production just above), so the timeline shows the
		// hold → release transition for the SAME barrier.
		this.captureIncident({
			stage: "marker_clearance",
			outcome: "released",
			sessionId: activeSession.sessionId,
			taskId,
			epoch: marker.epoch,
			markerIdentity: {
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
			},
			activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
			predicates: {
				outstandingAutonomousWork: outstandingAutonomousWork,
				ownerStillRunning: ownerStillRunning,
				heldObligation: heldObligation,
				unconsumedOwnedTerminalResultCount: unconsumedOwnedTerminalResultCount,
				unresolvedContainmentFailureCount: unresolvedContainmentFailuresForDeferredC10.length,
			},
		})
		this.deferredCompletionBarrier = undefined
		this.bcbHoldResumablePublished = false
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// lastStopReason="authority_check_reached" marks that
		// the reevaluation reached the Elm authority consult.
		// This is the deepest upstream U-class discriminator — it
		// is the LAST positive note before the EDT check. A LIVE
		// with `authority_check_reached` means the BCB01
		// conservation checks all passed for the active
		// session/task/epoch.
		recordAuthorityCheckReached()
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SEAM01: Elm is the
		// FINAL gate. When the option is the legacy default
		// (`kind: "authorize"`), the helper returns true and the
		// existing TS effect runs unchanged. When the production
		// helper arms Elm-authority mode, Elm's decision owns this
		// commit.
		if (!(await this.checkElmCompletionAuthority("session-event-turn-complete-completed"))) {
			// ACT-CLINEMM-COMPLETION-AUTHORITY-POST-RUN-REEVALUATION01:
			// Elm authority HOLD or FAILURE in the re-evaluation
			// path. The marker was just cleared above by the
			// "All four conservation checks pass" branch — but the
			// Elm authority must STILL authorize before commit. If
			// Elm returns HOLD here (e.g. another `agent_turn_done`
			// race), re-register the marker so the next causal
			// trigger (e.g. the upcoming `agent_turn_done`) will
			// re-evaluate. Reuses the existing marker shape so the
			// existing reevaluation path covers Elm holds too.
			this.recordCompletionAuthorityProvenance("held", "elm_authority_hold")
			this.deferredCompletionBarrier = {
				sessionId: activeSession.sessionId,
				taskId: this.options.getTask?.()?.taskId,
				epoch: this.options.messageTranslatorState.getMinter().epoch,
				deferredAt: Date.now(),
				// ACT-CLINEMM-VCC-03I-R: the re-registered barrier KEEPS the held
				// candidate it owns (same identity triple) — an Elm withhold must
				// not destroy the only promotion target.
				...this.heldCompletionAuthorityRowField(marker.completionAuthorityRow),
			}
			return
		}
		// ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
		// (CFC10AR01 -- R4): the FINAL-ADMISSION containment
		// revalidation on the DEFERRED commit boundary.
		//
		// `checkElmCompletionAuthority` AWAITS the Elm-authority flush
		// before it reads the Elm decision. A containment failure
		// published DURING that await is invisible to the earlier
		// barrier read. Re-read the SAME owner-scoped classifier at the
		// actual commit boundary; if a failure is known NOW, the commit
		// is not admissible. NO second Elm consult is performed — only
		// the already-wired per-job projection maps are re-read.
		//
		// On a hit the deferred marker is RE-REGISTERED (exactly like
		// the Elm-HOLD branch above), so a later re-evaluation can
		// release the completion if the containment failure is ever
		// resolved. NO `completed` phase write, NO
		// `task_completion_committed` capture and NO authoritative
		// marker promotion occur.
		const unresolvedContainmentFailuresAtCommit = this.unresolvedContainmentFailuresAtCommitBoundary(activeSession.sessionId)
		if (unresolvedContainmentFailuresAtCommit.length > 0) {
			Logger.warn(
				`[SdkController] Elm completion-authority authorized the deferred C10 commit for session ${activeSession.sessionId} but an unresolved containment failure is known at the commit boundary (jobs=${unresolvedContainmentFailuresAtCommit.join(",")}); holding the deferred completion (CFC10AR01 revalidation)`,
			)
			this.recordCompletionAuthorityProvenance("held", "containment_failure_at_commit")
			this.deferredCompletionBarrier = {
				sessionId: activeSession.sessionId,
				taskId: this.options.getTask?.()?.taskId,
				epoch: this.options.messageTranslatorState.getMinter().epoch,
				deferredAt: Date.now(),
				// ACT-CLINEMM-VCC-03I-R: the re-registered barrier KEEPS the held
				// candidate it owns (same identity triple).
				...this.heldCompletionAuthorityRowField(marker.completionAuthorityRow),
			}
			return
		}
		recordLifecycleTransitionTrace(
			lifecycleTransitionTraceRecord(
				this.lifecycleTraceContext(),
				"effect_requested",
				"completed_phase_requested",
				"SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier",
				"A-04",
			),
		)
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
		// The completion COMMITTED. This is the authoritative
		// end of the barrier lifecycle — the record that links
		// the original hold to the authoritative completion.
		this.captureIncident({
			stage: "completion_authority",
			outcome: "committed",
			sessionId: activeSession.sessionId,
			taskId,
			epoch: marker.epoch,
			markerIdentity: {
				sessionId: marker.sessionId,
				taskId: marker.taskId,
				epoch: marker.epoch,
			},
			activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
			phaseWriter: "session-event-turn-complete-completed",
			phase: "completed",
		})
		this.options.setTurnPhase?.("completed", undefined, "session-event-turn-complete-completed")
		this.bcbHoldResumablePublished = false
		// ACT-CLINEMM-COMPLETED-TASK-COMPACTION-AUTHORITY01 (CTCA01):
		// THE RUNNING-STATE TRANSITION OF THE DEFERRED COMMIT.
		//
		// The immediate commit path performs the turn-end running-state
		// transition at the bottom of the `turnComplete` block
		// (`setRunning(false)`, ~L5829). The DEFERRED commit path has
		// no such transition: it commits the terminal `completed` phase
		// from `reevaluateDeferredCompletionBarrier`, which the
		// webview projects as "✓ Complete" + "Start New Task".
		//
		// WITHOUT this transition the session keeps `isRunning === true`
		// after the deferred completion has been committed, and every
		// `isRunning` consumer then disagrees with the UI:
		//
		//   - the manual compaction guard rejects the task with
		//     "Cannot compact while a response is in progress."
		//     (the LIVE symptom),
		//   - the passive rebuild scheduler never drains,
		//   - provider / mode / terminal rebuilds are refused.
		//
		// WHY IT IS SAFE HERE (and not "just force isRunning = false"):
		//
		//   1. This branch is reached ONLY after EVERY conservation
		//      predicate cleared: no running task-owned background job,
		//      no queued prompt (and the pending-prompt authority was
		//      AVAILABLE, not unknown), no active notify marker, no
		//      unconsumed owned terminal result, no unresolved
		//      containment failure, and no wake-driven ownership of the
		//      terminal completion. The release therefore already
		//      asserts "this session has no outstanding autonomous work".
		//   2. The release is IDENTITY-FENCED: the marker must match
		//      the active session id, the active task id and the
		//      current epoch. A release for a replaced session / task /
		//      epoch is discarded before reaching this line.
		//   3. The transition is the SAME lifecycle transition the
		//      immediate commit path uses
		//      (`SdkSessionLifecycle.setRunning(false)`), so the
		//      `onDidBecomeIdle` side effect (the rebuild scheduler's
		//      drain trigger) fires exactly as it does for a
		//      non-deferred turn end. No new state machine, no second
		//      canonical authority.
		//   4. The compaction guard itself is NOT weakened: it keeps
		//      reading `isRunning`, and a genuinely running turn is
		//      still `isRunning === true` (the deferred release is
		//      unreachable while work is outstanding, and the release
		//      path's own hold branches return BEFORE this line).
		//
		// The turn-identity / queued-turn handling is untouched: the
		// lifecycle's `turnGeneration` fence (which protects a newer
		// turn from a superseded turn's settlement) is not read or
		// written here, and the release path's queued-prompt predicate
		// still HOLDS the completion while any prompt is queued.
		this.options.sessions.setRunning(false)
		recordLifecycleTransitionTrace(
			lifecycleTransitionTraceRecord(
				this.lifecycleTraceContext(),
				"phase_commit_observed",
				"completed_phase_committed",
				"SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier",
				"A-04",
			),
		)
		// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
		// (C9C10CDAP01): the DEFERRED C10 COMMIT happened — publish
		// the completion authority NOW, exactly as the immediate path
		// does. The row published at the completion tool's `content_end`
		// is promoted in place (same `ts`), so a legitimate deferred
		// completion DOES carry the "Completed" badge. This is the
		// P1 repair: the old retraction-only design removed the marker
		// and never restored it, so a deferred completion that later
		// AUTHORIZEd ended up badge-less.
		this.promoteCompletionAuthorityMarker(
			{
				type: "agent_turn_done",
			} as unknown as CoreSessionEvent,
			// ACT-CLINEMM-VCC-03I-R: this deferred commit IS the release of the
			// barrier that passed the identity checks above, so the exact
			// accepted candidate IT owns is the promotion target when the
			// current turn produced none (the continuation-turn case).
			marker.completionAuthorityRow,
		)
		// ACT-CLINEMM-COMPLETION-AUTHORITY-EFFECT-DISCRIMINATOR01:
		// mirror the Site-B C10 capture (line ~1872) so the deferred
		// reevaluation path emits the factual `task_completion_committed`
		// CCARD record. The previous ACT moved this record AFTER
		// Elm authority gate AND setTurnPhase("completed", ...) so a
		// missing `task_completion_committed` proves the successful
		// effect seam was not fully traversed — exactly the LIVE
		// specimen (`run_qpi4eTiw`, session `1791222861936_ay61p`)
		// symptom, where the deferred reevaluation reached
		// authority_check_reached + AUTHORIZE, setTurnPhase fired,
		// but no `task_completion_committed` record was captured.
		// Origin="deferred_continuation" matches the deferred-barrier
		// reevaluation path; Site B uses origin="pending_prompt_drain"
		// because that path runs synchronously inside the C10
		// completion handler. The marker is already cleared above at
		// `this.deferredCompletionBarrier = undefined`, so this
		// capture is the unique C10 record for this turn.
		captureContinuationCardinalityAuthorityRecord({
			stage: "task_completion_committed",
			origin: "deferred_continuation",
			sessionId: activeSession.sessionId,
			taskId: this.options.getTask?.()?.taskId,
			// ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-H:
			// mint a coordinator-local completionId for this C10 event.
			// Monotonic, per-coordinator-instance. One C10 -> one completionId.
			completionId: `completion-${activeSession.sessionId}-${++this.nextCompletionCommitEventId}`,
		})
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the TERMINAL outcome. The incident's capture lifecycle
		// closes here: the report can now state that the completion
		// committed rather than leaving it UNOBSERVED.
		this.captureAutomaticIncident({
			stage: "completion_committed",
			outcome: "completion_committed",
			sessionId: activeSession.sessionId,
			taskId: this.options.getTask?.()?.taskId,
			epoch: marker.epoch,
			barrierId: this.currentBarrierId(activeSession.sessionId, this.options.getTask?.()?.taskId, marker.epoch),
			phase: "completed",
			detail: {
				commitOrigin: "deferred_continuation",
			},
		})
		// ACT-CLINEMM-ELMIZE-P0-TASK-HEADER-TERMINAL-CONVERGENCE01:
		// publication is the consistency boundary (ACT §C7). The
		// deferred-barrier reevaluation path commits `completed` here
		// AFTER the main `done` handler's C10 was deferred (Elm HOLD
		// or a conservation predicate held). The main path fires a
		// `postStateToWebview()` from the bottom of `handleSessionEvent`
		// (line ~2186-2194), but THIS path is invoked from
		// `notifyAgentTurnDone` (the runtime's `agent_turn_done`
		// capture), which has no publication gate. Without this
		// `postStateToWebview()` the webview keeps the stale
		// pre-terminal `turnState` snapshot and the TaskHeader stays
		// on "Working" even though the runtime reached the terminal
		// phase. The fire-and-forget pattern matches the Site-B
		// publication gate (errors are logged, not propagated).
		this.options.postStateToWebview?.().catch((err) => {
			Logger.error("[SdkController] Failed to post state after deferred C10 commit:", err)
		})
	}

	/**
	 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE
	 * REQUIRED RESULT CONSUMPTION SETTLEMENT.
	 *
	 * The host can own work that is INDEPENDENT of the ledger and INDEPENDENT
	 * of a held completion: a background job's terminal fact that the model
	 * has not yet observed. The production settlement for that obligation is
	 * the host's bounded coalesced continuation, which lists the held jobIds
	 * so the model can call `command_status` and consume them.
	 *
	 * This helper performs ONLY that settlement. It never authorizes a
	 * completion, never resumes a run, and never invents a held set: the
	 * count and the ids list are the authoritative production providers, and
	 * every gate inside `enqueueCompletionContinuationIfHeld` (callback
	 * present, count positive, ids non-empty, truthful capability, dedupe,
	 * stall detection, Elm directive) still applies unchanged.
	 *
	 * It is deliberately a separate method so the settlement can be invoked
	 * on the "no held completion" path without relaxing the completion-commit
	 * gate, which stays exactly where it was.
	 */
	private async settleRequiredResultConsumption(): Promise<void> {
		const activeSession = this.options.sessions.getActiveSession()
		if (!activeSession) return
		const taskId = this.options.getTask?.()?.taskId
		// The SAME authoritative providers the production re-evaluation uses.
		// §11 invariant: each provider is invoked exactly once and the SAME
		// captured const is used for the production check.
		const unconsumedOwnedTerminalResultCount =
			this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
		const unconsumedOwnedTerminalJobIds =
			this.options.getUnconsumedOwnedTerminalJobIds?.(activeSession.sessionId, taskId) ?? []
		const heldObligation = unconsumedOwnedTerminalResultCount > 0 || unconsumedOwnedTerminalJobIds.length > 0
		if (!heldObligation) return
		const capturedSessionId = activeSession.sessionId
		const capturedEnqueueEpoch = this.options.messageTranslatorState.getMinter().epoch
		// ACT-CLINEMM-EAC-TOCA-C1 — capture the successor-admission generation
		// at the decision boundary (same frame as the epoch capture).
		const capturedSuccessorAdmissionGeneration = this.bcbSuccessorAdmissionGeneration
		// The settlement is AWAITED here, unlike the fire-and-forget trigger
		// inside the re-evaluation's own path. The re-evaluation must not
		// return before the host has decided whether the required result
		// consumption was delivered: the settlement is a conservation
		// obligation, and a caller that observes "the re-evaluation finished"
		// must be able to observe the settlement's effect.
		await this.enqueueCompletionContinuationIfHeld(capturedSessionId, unconsumedOwnedTerminalResultCount, taskId)
			.then((outcome) => {
				if (outcome.kind === "delivered") {
					Logger.warn(
						`[SdkController] required result consumption settled for session=${capturedSessionId} heldJobIds=${outcome.heldJobIds.length} (epoch=${outcome.continuationSessionEpoch}) (TWL W1)`,
					)
				}
				this.applyBlockedCompletionContinuationOutcome(
					{
						sessionId: capturedSessionId,
						taskId,
						enqueueEpoch: capturedEnqueueEpoch,
						successorAdmissionGeneration: capturedSuccessorAdmissionGeneration,
					},
					outcome,
				)
			})
			.catch((error) => {
				Logger.warn(
					`[SdkController] required result consumption enqueue failed for session=${capturedSessionId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
			})
	}

	/**
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-POST-RUN-REEVALUATION01:
	 *
	 * Post-run authority re-evaluation trigger. Production invokes
	 * this after `LocalRuntimeHost.runTurn` resolves with the factual
	 * `agent_turn_done` capture (the C8 seam at
	 * sdk/packages/core/src/runtime/host/local-runtime-host.ts:1320).
	 *
	 * Ordering (P0, ACT §8):
	 *   1. `flushElmAuthorityForSession(sessionId)` — drains the
	 *      per-session queue so Elm processes the `agent_turn_done`
	 *      record and clears `activeRun`. This MUST happen before the
	 *      authority consult or the second decision would read stale
	 *      HOLD state. The flush is a no-op when Elm authority is OFF.
	 *   2. `reevaluateDeferredCompletionBarrier()` — re-runs the full
	 *      TS conservation predicate chain. If all predicates clear
	 *      AND a deferred-completion-barrier marker is present, the
	 *      re-evaluation consults Elm again. If Elm now AUTHORIZEs
	 *      (because `activeRun` was just cleared by step 1), commit
	 *      fires exactly once.
	 *
	 * This is the load-bearing post-run liveness seam the LIVE RED
	 * identified was missing. No timing: the call is driven by the
	 * factual `agent_turn_done` event, not by polling.
	 *
	 * ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	 * The legacy "OFF mode is a no-op" early-return guard is REMOVED.
	 * There is no OFF mode. The trigger always fires; the consult
	 * site (`checkElmCompletionAuthority`) fail-closes on kernel
	 * miss / decode error.
	 */
	async notifyAgentTurnDone(sessionId: string): Promise<void> {
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U0/U1 discriminator. Record the notification was seen
		// (every call reaches this method), then the inner
		// body entered (U0). The reevaluateEntered counter (U1)
		// is incremented at the entry of the reevaluation itself.
		recordAgentTurnDoneNotificationSeen()
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
		// The legacy P1 guard `if (!isElmAuthorityEnabled()) return`
		// is REMOVED. There is no OFF mode. The Elm authority is the
		// sole completion authority; the trigger always fires; the
		// consult site (`checkElmCompletionAuthority`) fail-closes on
		// kernel miss / decode error. The U0 discriminator below still
		// records "entered" for the LIVE-UPSTREAM-CALLBACK diagnostic.
		recordNotifyAgentTurnDoneEntered()
		try {
			await this.options.flushElmAuthorityForSession?.(sessionId)
		} catch (err) {
			Logger.warn(
				`[SdkController] Elm completion-authority flush threw in notifyAgentTurnDone for session=${sessionId}; proceeding to reevaluate anyway (no silent TS fallback): ${
					err instanceof Error ? err.message : String(err)
				}`,
			)
		}
		await this.reevaluateDeferredCompletionBarrier()
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
	 *
	 * Bounded finalization-authority trigger. Fires the
	 * `options.enqueueCompletionContinuation` callback AT MOST
	 * ONCE per `(sessionId, epoch)` pair when ALL of the
	 * following hold:
	 *
	 *   1. The BCB01 §0.1 deferred-completion-barrier marker is
	 *      registered (the runtime's `submit_and_exit` is HELD).
	 *   2. The trigger cause is the BCB01 §0.1 second conjunct
	 *      (`unconsumedOwnedTerminalResultsForC10 > 0`). Running
	 *      jobs alone (without terminal observations) is NOT
	 *      sufficient — terminal-idle will eventually release the
	 *      barrier when the last job reaches terminal.
	 *   3. The held-observer accessor (or the count fallback)
	 *      reports at least one jobId to include in the prompt.
	 *   4. No continuation has been enqueued for the current
	 *      `(sessionId, epoch)` yet (the dedupe set).
	 *
	 * Idempotency: the dedupe set is keyed by
	 * `${sessionId}|${taskId ?? "(none)"}|${epoch}`. A new epoch
	 * produces a new key, so successive held-completion cycles
	 * (e.g. the model observes some held jobIds, the barrier
	 * re-holds on a new batch, etc.) each get exactly one
	 * continuation. The earlier marker cleanup on epoch
	 * supersession (the fresh-key semantic) guarantees the
	 * dedupe set never explodes unbounded.
	 *
	 * The method returns the enqueue outcome (`delivered`,
	 * `rejected`, `session_gone`, `no_held_job_ids`, `not_held`,
	 * `already_sent`, `no_callback`) so callers / tests can
	 * verify behavior without consulting the dedupe set.
	 *
	 * ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01 (C5 / C7):
	 * the method is `async` because the held-set progress
	 * classification is now made by the existing Continuation
	 * Control Elm kernel. The kernel is a `Platform.worker`
	 * (asynchronous); the host awaits the directive before
	 * deciding the outcome. The `enqueueIfHeldEntered` counter
	 * is recorded at the FIRST line of the method, BEFORE the
	 * `await` — so a synchronous re-entry cannot double-fire.
	 */
	async enqueueCompletionContinuationIfHeld(
		activeSessionId: string,
		unconsumedOwnedTerminalResultsForC10: number,
		taskId: string | undefined,
	): Promise<
		| {
				kind: "delivered"
				heldJobIds: readonly string[]
				continuationSessionEpoch: string
		  }
		| { kind: "rejected"; heldJobIds: readonly string[]; continuationSessionEpoch: string }
		| { kind: "session_gone" }
		| { kind: "no_held_job_ids"; heldJobIds: readonly string[] }
		| { kind: "not_held" }
		| { kind: "already_sent"; continuationSessionEpoch: string }
		| { kind: "no_callback" }
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Production scheduler discriminated a same-state continuation
		 * against the prior enqueue (model produced no progress). The
		 * enqueue is suppressed with this bounded outcome. The task
		 * remains UNRESOLVED — the runtime may still commit completion
		 * if the model progresses on a different turn, but the
		 * continuation prompt will not be re-enqueued with identical
		 * state.
		 */
		| { kind: "stalled_no_progress" }
		/**
		 * ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01-CORRECTION01-SAFETY-AND-CLASSIFIER (P0 #1):
		 * Every other `fail_closed` Elm directive (malformed facts,
		 * observation unavailable, retry unavailable, session/task
		 * mismatch, already committed) is terminal at the production
		 * caller. The kind is `fail_closed` with a typed
		 * `failureReason` so the downstream
		 * `applyBlockedCompletionContinuationOutcome` mapping can
		 * surface it via the existing Logger.warn path. The dedupe
		 * slot is NEVER marked — a fail-closed decision must not
		 * become an allowed effect through fallthrough.
		 */
		| { kind: "fail_closed"; failureReason: import("./completion-continuation-control-elm").FailureReasonTag }
		/**
		 * ACT-CLINEMM-ELM-SEAM08.3-E3.1-CORRECTION01-STALE-REQUEST-CONSERVATION (P0):
		 * The E3.1 Elm consult returned a directive for the facts
		 * it was given, but the live marker / owner / epoch has
		 * since advanced. The original request is now OBSOLETE
		 * — applying the directive to the new owner would be an
		 * effect against state the consult did not see. This
		 * outcome is TERMINAL: no enqueue, no marker mutation,
		 * no dedupe slot mutation, no completion commit. The TS
		 * predecessor is NOT permitted to run. A failed Elm
		 * consult can use the TS predecessor (the kernel made
		 * no decision); an obsolete request cannot (the
		 * directive was for a snapshot that no longer
		 * represents the live owner).
		 */
		| { kind: "request_superseded" }
	> {
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U8 discriminator. Every entry increments
		// `enqueueIfHeldEntered`. U9..U11 instrumentation below
		// captures each short-circuit branch with the same
		// §11 invariant (local const + record-after).
		recordEnqueueIfHeldEntered()
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
		// The CONTINUATION ELIGIBILITY boundary. Capture WHY the
		// bounded coalesced continuation is or is not eligible —
		// including the "not eligible" reasons, which are the
		// ones an operator most needs.
		this.captureIncident({
			stage: "continuation",
			outcome: !this.options.enqueueCompletionContinuation
				? "no_callback"
				: unconsumedOwnedTerminalResultsForC10 <= 0
					? "not_eligible_no_unconsumed_terminal"
					: !this.deferredCompletionBarrier
						? "not_eligible_no_marker"
						: "eligible",
			sessionId: activeSessionId,
			taskId,
			epoch: this.options.messageTranslatorState.getMinter().epoch,
			markerIdentity: this.deferredCompletionBarrier
				? {
						sessionId: this.deferredCompletionBarrier.sessionId,
						taskId: this.deferredCompletionBarrier.taskId,
						epoch: this.deferredCompletionBarrier.epoch,
					}
				: undefined,
			activeIdentity: this.activeIncidentIdentity(activeSessionId),
			predicates: {
				hasEnqueueCallback: this.options.enqueueCompletionContinuation !== undefined,
				unconsumedOwnedTerminalResultsForC10: unconsumedOwnedTerminalResultsForC10,
				hasBarrierMarker: this.deferredCompletionBarrier !== undefined,
			},
		})
		if (!this.options.enqueueCompletionContinuation) {
			return Promise.resolve({ kind: "no_callback" })
		}
		if (unconsumedOwnedTerminalResultsForC10 <= 0) {
			return Promise.resolve({ kind: "not_held" })
		}
		// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) —
		// THE REQUIRED RESULT CONSUMPTION IS NOT COUPLED TO THE COMPLETION
		// COMMIT.
		//
		// THE DEFECT THIS CORRECTION REPAIRS.
		// The `deferredCompletionBarrier` marker gates the COMPLETION
		// COMMIT: it says "the run asked to complete, and the host is still
		// holding that completion". The coalesced continuation, however,
		// serves a DIFFERENT obligation — the host's OWN, INDEPENDENTLY
		// AUTHORIZED result consumption: a background job's terminal fact
		// that the model has not yet observed.
		//
		// Coupling the two meant that an all-blocked ledger discarded the
		// required result consumption. The completion-hold dead end
		// terminates the run through the INTERRUPTED-run branch (the
		// `session-event-turn-complete-interrupted-resumable` writer), which
		// never registers a completion-commit marker — so the settlement
		// path could not run at all, and the held terminal facts were
		// silently dropped.
		//
		// WHY THE COUPLING WAS WRONG.
		// An all-blocked ledger is a reason to stop RE-PROMPTING the model
		// about the blocked obligation. It is NOT a reason to abandon the
		// host-owned work that was independently authorized: the model still
		// has a bounded opportunity to OBSERVE the terminal facts. The
		// continuation is exactly that opportunity — it lists the held jobIds
		// so the model can call `command_status` and consume them.
		//
		// WHAT THIS DOES NOT DO.
		//   - it does NOT authorize a completion: the completion commit stays
		//     gated by the marker, the Elm authority and every conservation
		//     predicate, exactly as before;
		//   - it does NOT resume anything automatically: the continuation is
		//     the host's existing, bounded prompt enqueue, and the model must
		//     still act on it;
		//   - it does NOT invent a held set: the count and the ids list are
		//     still the authoritative production providers, and the count>0
		//     and non-empty-ids gates above still apply;
		//   - it adds NO new state, scheduler, recorder or policy.
		//
		// EVERY OTHER GATE IS UNTOUCHED: the enqueue callback must exist,
		// the unconsumed count must be positive, the held ids list must be
		// non-empty, the capability projection must be truthful, the dedupe
		// and the stall detection still apply, and the Elm continuation
		// directive is still the sole semantic authority for the no-progress
		// classification.
		if (!this.deferredCompletionBarrier) {
			// No completion-commit marker: there is no HELD COMPLETION to
			// re-issue. The required result consumption is still owed by the
			// host, so the settlement is still authorized. The completion
			// commit itself remains impossible on this path (it is gated by
			// the marker), so nothing is fabricated here.
			Logger.warn(
				`[SdkController] settling REQUIRED RESULT CONSUMPTION for session ${activeSessionId} without a held completion (${unconsumedOwnedTerminalResultsForC10} unconsumed terminal fact(s)); the completion commit stays gated by the marker (TWL W1)`,
			)
		}
		const epoch = this.options.messageTranslatorState.getMinter().epoch
		const continuationSessionEpoch = `${activeSessionId}|${taskId ?? "(none)"}|${epoch}`
		const heldJobIds = this.options.getUnconsumedOwnedTerminalJobIds?.(activeSessionId, taskId) ?? []
		const nextSortedHeld = heldJobIds.slice().sort()
		const nextFingerprint = `${activeSessionId}|${taskId ?? "(none)"}|${nextSortedHeld.join(",")}`
		const priorSortedHeld = this.lastCompletionContinuationHeldSetSorted

		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		//
		// PRODUCTION stall check BEFORE the epoch dedupe. The
		// stall fingerprint is a tighter signal than epoch
		// dedupe: same (sessionId, taskId, count, heldJobIds)
		// means the model produced no progress even across an
		// epoch. The epoch dedupe suppresses legitimately
		// distinct continuations (different heldJobIds after a
		// terminal commit); the stall fingerprint is
		// progress-aware and pins the pathological no-progress
		// case. The predecessor helper detected this case but
		// did not feed it into production (C15/C17 halt).
		//
		// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01 (C5 / C6 / C7):
		// The held-set progress classification is a property of
		// the existing Continuation Control Elm kernel. The
		// kernel's `Policy.classifyHeldSetProgress` derives the
		// closed `HeldSetProgress` sum from the two immutable
		// sorted snapshots the host passes in:
		//   - `priorHeldSetSorted` — the canonical snapshot at
		//     the LAST successful enqueue (this field's lifetime
		//     stays in TS; Elm only reads it as an immutable
		//     fact).
		//   - `currentHeldSetSorted` — the live projection (this
		//     call's `heldJobIds`, sorted ascending inline).
		// The kernel's P2 guard maps BOTH `NoProgress` and
		// `PassiveAccumulation` to `FailClosed StalledNoProgress`,
		// preserving the live STALLED-REARM-LOOP01 invariant.
		// `ContractionOrMembershipShift` and `Indeterminate` (no
		// prior snapshot) release the directive.
		//
		// C7 ablation 4 — legacy TS authority removed: the
		// inlined `isStrictSupersetOf` check that used to live
		// here is GONE. The Elm kernel's `failureReason` is the
		// SOLE semantic authority.
		//
		// ACT-CLINEMM-P0-COMPLETION-REEVALUATION-CAPABILITY-DISCRIMINATOR01:
		// The capability projection must be TRUTHFUL — it is derived
		// from the live resumed-turn tool registry via
		// `this.options.liveTools?.()`. The previous implementation
		// hardcoded `canObserveHeldResults: true, canRetryCompletion:
		// true` which bypassed the bounded correlation guard the
		// BCB re-registration site (line 2704-2734) provides — the
		// reeval path could enqueue a continuation that the model
		// could not observe, repeating the original LIVE defect.
		// The fix projects truthful capability the same way the BCB
		// block does (the closed-scheme `liveToolNames` lookup at
		// line 2707). `liveTools === undefined` is treated as
		// `false` (honest "I don't know") so the Elm kernel can
		// fail-closed via the existing `observation_unavailable`
		// directive.
		const liveToolNames = this.options.liveTools?.() ?? undefined
		const canObserveHeldResults = liveToolNames !== undefined ? liveToolNames.includes("command_status") : false
		const canRetryCompletion = liveToolNames !== undefined ? liveToolNames.includes("submit_and_exit") : false
		const directive = await pickContinuationDirectiveForPublication({
			unconsumedCount: heldJobIds.length,
			capabilities: {
				canObserveHeldResults,
				canRetryCompletion,
			},
			priorHeldSetSorted: priorSortedHeld,
			currentHeldSetSorted: nextSortedHeld,
			sessionMatches: true,
			taskMatches: true,
			alreadyCommitted: false,
		})
		if (directive.tag === "fail_closed") {
			// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01-CORRECTION01-SAFETY-AND-CLASSIFIER (P0 #1):
			// EVERY `fail_closed` directive is terminal at the
			// production caller. The Elm kernel is the SOLE
			// semantic authority for the no-progress blocking
			// decision AND for every other fail-closed reason
			// (malformed facts, observation unavailable, retry
			// unavailable, session/task mismatch, already
			// committed). A fail-closed decision must not become
			// an allowed effect through fallthrough. The dedupe
			// slot is NEVER marked (a stall must not poison the
			// next genuine epoch's continuation; a malformed
			// input must not be retried until the host fixes it;
			// an identity mismatch means the obligation is for
			// a different session/task and should not be re-fired
			// against this coordinator instance).
			//
			// The mapping from `failureReason` to the typed
			// production outcome is exact:
			//
			//   stalled_no_progress     -> stalled_no_progress
			//   malformed_facts         -> fail_closed (generic)
			//   observation_unavailable -> fail_closed
			//   retry_unavailable       -> fail_closed
			//   session_mismatch        -> fail_closed (a NEW
			//                               obligation is the
			//                               correct next step)
			//   task_mismatch           -> fail_closed
			//   already_committed       -> fail_closed
			//
			// Only `stalled_no_progress` maps to its own typed
			// outcome kind (the U-class discriminator surface
			// records the same `stalledNoProgress` counter as
			// before). The other reasons are surfaced as
			// `fail_closed` with the reason; the
			// `applyBlockedCompletionContinuationOutcome` mapping
			// already handles `stalled_no_progress` and
			// `delivery_rejected`; the remaining reasons are
			// host-owned diagnostics that flow through
			// `Logger.warn` only (no incident publication —
			// they are local classification outcomes, not
			// runtime errors).
			if (directive.failureReason === "stalled_no_progress") {
				recordStalledNoProgress()
				return Promise.resolve({ kind: "stalled_no_progress" as const })
			}
			// Every other fail-closed reason: terminal with
			// the typed reason. The downstream
			// `applyBlockedCompletionContinuationOutcome`
			// mapping sees a `fail_closed` kind and surfaces
			// it via the existing Logger.warn path (these
			// reasons are not in the closed-enum set
			// `{ "stalled_no_progress", "delivery_rejected" }`
			// that MAPPING01-CORRECTION01 instruments).
			return Promise.resolve({
				kind: "fail_closed" as const,
				failureReason: directive.failureReason,
			})
		}
		if (priorSortedHeld !== undefined) {
			// Real progress: the kernel saw a transition that
			// is NOT `NoProgress` / `PassiveAccumulation` /
			// `Indeterminate` (the closed `Indeterminate` case
			// is the first-call semantic and does not reach
			// this branch because `priorHeldSetSorted !==
			// undefined`). This means the model actually
			// consumed something (the held set contracted) or
			// the membership shifted. Release the epoch dedupe
			// so a fresh continuation can proceed even within
			// the same epoch. The first call (no prior held
			// set) is left alone — the dedupe ownership from
			// any prior successful enqueue must still hold.
			//
			// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01-CORRECTION02-SORTEDNESS-FAIL-CLOSED:
			// this branch is reached ONLY for non-fail-closed
			// directives (the `fail_closed` branch above returns
			// early at line 1581-1584). After the CORRECTION02
			// fix, a malformed snapshot (including a mis-sorted
			// one) fails closed at P0 of `Policy.decide` via
			// `Domain.factsIsExpected`, so the comment from
			// CORRECTION01 that claimed `MalformedFacts` is
			// "not stalled" and should release the REARM is no
			// longer reachable — the previous fall-through path
			// (malformed → classifier `Indeterminate` → fall
			// through to `ObserveThenRetry` with observation
			// capability → `delivered`) is closed. A malformed
			// snapshot now produces `kind: "fail_closed"` with
			// `failureReason: "malformed_facts"` and the dedupe
			// slot is preserved.
			this.lastCompletionContinuationSessionEpoch = undefined
		}
		// ACT-CLINEMM-ELM-SEAM08.2-E3.1-PRODUCTION-CUTOVER:
		// the bounded E3.1 transition (the dedupe-vs-permit
		// decision) is now owned by the new deferred-completion-
		// barrier Elm kernel. The host consults the kernel
		// AFTER the held-set-progress consult and BEFORE the
		// TS-owned dedupe branches. The Elm consult is a pure
		// projection; the host retains all effect ownership.
		// The Elm outcome routes to the existing TS branches:
		//
		//   PermitEnqueue  { mustClearRearm=true }  -> clear REARM, fall through to dedupe check
		//   PermitEnqueue  { mustClearRearm=false } -> fall through to dedupe check
		//   SuppressDuplicate                       -> emit already_sent (L1665 equivalent)
		//   PreserveBarrier                          -> emit no_held_job_ids (L1678 equivalent)
		//   RejectStaleIdentity                     -> request_superseded (CORRECTION01)
		//   (kernel_offline / decode_error / no_decision / no_response)
		//                                           -> fall through to ElmUnavailable_UsePredecessor
		//   directive + live state drift            -> request_superseded (CORRECTION01)
		//
		// C5 stale-decision guard
		// (ACT-CLINEMM-ELM-SEAM08.3-CORRECTION01-STALE-FALLBACK-ON-DRIFT):
		// the host revalidates the live identity (sessionId,
		// taskId, epoch, marker present) AFTER the consult
		// completes. The live-state check is the OUTER
		// guard. When the live state has drifted, the
		// request is `request_superseded` REGARDLESS of the
		// consult's directive kind (TERMINAL: no enqueue,
		// no marker mutation, no dedupe mutation, no
		// completion commit). The TS predecessor is NOT
		// permitted to run for an obsolete request, whether
		// the kernel returned a directive, a kernel
		// failure (kernel_offline), a decode error, or a
		// timeout (decode_error from the public-boundary
		// timer). Only when the live state is STILL VALID
		// and the consult was non-directive does the host
		// fall through to the TS predecessor — the original
		// request is still valid because the kernel never
		// made a directive.
		{
			const e31Outcome = await this.consultE31BarrierForFacts({
				sessionId: activeSessionId,
				taskId,
				markerSessionId: this.deferredCompletionBarrier?.sessionId ?? "",
				markerTaskId: this.deferredCompletionBarrier?.taskId,
				markerEpoch: this.deferredCompletionBarrier?.epoch ?? -1,
				currentEpoch: epoch,
				continuationSessionEpoch,
				lastContinuationSessionEpoch: this.lastCompletionContinuationSessionEpoch,
				currentHeldSetSorted: nextSortedHeld,
				priorHeldSetSorted: this.lastCompletionContinuationHeldSetSorted,
				heldJobCount: heldJobIds.length,
				liveMarkerPresent: this.deferredCompletionBarrier !== undefined,
				// ACT-CLINEMM-STQ-01-C5 — CLOSED AUTHORITY SOURCE + ENTITLEMENT
				// EVIDENCE. Decided ONCE here from incumbent state:
				//   - a held completion marker => "marker_bound" (incumbent P1–P6)
				//   - no marker => "independent_result_drain"
				// Entitlement is POSITIVE only when the owner-scoped unconsumed
				// terminal result count AND its owned job id roster are BOTH
				// non-empty for the current owner. Anything else is
				// "absent_or_unknown" (never a grant).
				authoritySource: this.deferredCompletionBarrier !== undefined ? "marker_bound" : "independent_result_drain",
				entitlementEvidence:
					unconsumedOwnedTerminalResultsForC10 > 0 && heldJobIds.length > 0 ? "positive" : "absent_or_unknown",
			})
			if (e31Outcome === "fallthrough") {
				// Elm authority unavailable (kernel offline /
				// decode error / no_response). The original
				// request is still valid because the kernel
				// never made a decision. The TS path
				// continues to run. No effect on the dedupe
				// slot or the marker.
			} else if (e31Outcome === "request_superseded") {
				// Elm consult was directive for the OLD
				// owner / task / epoch / marker-absent
				// state. The live state has drifted since
				// the consult was started. The original
				// request is now OBSOLETE. TERMINAL: no
				// enqueue, no marker mutation, no dedupe
				// slot mutation, no completion commit. The
				// TS predecessor is NOT permitted to run
				// (applying a directive computed for the
				// OLD owner to the NEW owner would be an
				// effect against state the consult did not
				// see).
				Logger.warn(
					`[SdkController] E3.1 deferred-completion-barrier request superseded (live state drifted after consult); terminating without enqueue for session=${activeSessionId}`,
				)
				return Promise.resolve({ kind: "request_superseded" })
			} else if (e31Outcome === "clear_rearm") {
				// Real progress signal from the Elm consult;
				// release the REARM dedupe. (Equivalent to the
				// TS L1633 branch.)
				this.lastCompletionContinuationSessionEpoch = undefined
			} else if (e31Outcome === "already_sent") {
				// Elm consult says: a prior successful
				// enqueue for THIS exact dedupe key has
				// already happened. Suppress.
				recordDedupeSuppressed()
				return Promise.resolve({ kind: "already_sent", continuationSessionEpoch })
			} else if (e31Outcome === "no_held_job_ids") {
				// Elm consult says: the held set is empty at
				// the consult point (race between the
				// heldJobIds read and the consult). Suppress.
				recordNoHeldJobIds()
				return Promise.resolve({ kind: "no_held_job_ids", heldJobIds })
			}
			// else "permit" -> fall through to the existing
			// dedupe check below. The Elm consult's
			// `mustClearRearm` was already applied above
			// (or not), so the L1633 branch is now controlled
			// by the Elm consult.
		}
		if (this.lastCompletionContinuationSessionEpoch === continuationSessionEpoch) {
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
			// U10 discriminator. The dedupe suppresses.
			recordDedupeSuppressed()
			return Promise.resolve({ kind: "already_sent", continuationSessionEpoch })
		}
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U9 discriminator. Capture provider cardinality (count
		// only, no IDs — §6 identity policy) so the operator can
		// correlate the LIVE terminal_committed=N chronology
		// against the upstream-visible held-job count without
		// exposing raw jobIds.
		recordHeldJobIdsRead({ ids: heldJobIds })
		if (heldJobIds.length === 0) {
			// The count-based fallback path can produce a 0-length
			// list. In that case we suppress the continuation:
			// the runtime will eventually reach a steady state
			// (terminal-idle + reevaluateDeferredCompletionBarrier).
			recordNoHeldJobIds()
			return Promise.resolve({ kind: "no_held_job_ids", heldJobIds })
		}
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// U10 discriminator — dedupe permits. U11 discriminator
		// — invoke recorded RIGHT BEFORE the options callback
		// is invoked. Together these two record*() calls tell
		// the operator the U-class was honored at every layer.
		recordDedupePermitted()
		// Mark BEFORE await so a synchronous re-entry cannot
		// double-fire. O(1) memory regardless of coordinator
		// lifetime (P1 halt fix: replaces the unbounded Set).
		this.lastCompletionContinuationSessionEpoch = continuationSessionEpoch
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		// Persist the post-success fingerprint for the next stall
		// check. Cleared by `clearCompletionContinuationSentForTesting`
		// for the test backdoor.
		this.lastCompletionContinuationControlFingerprint = nextFingerprint
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01:
		// Persist the canonical sorted held-set so the NEXT stall
		// check can compare set membership (pure-superset → stall)
		// rather than coarse string equality. Cleared alongside
		// the fingerprint in `clearCompletionContinuationSentForTesting`.
		this.lastCompletionContinuationHeldSetSorted = nextSortedHeld
		recordEnqueueCompletionContinuationInvoked()
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
		// The CONTINUATION boundary — the enqueue ATTEMPT.
		// Eligibility and the held set are captured from the
		// already-evaluated production locals.
		this.captureIncident({
			stage: "continuation",
			outcome: "enqueue_attempted",
			sessionId: activeSessionId,
			taskId,
			epoch,
			markerIdentity: this.deferredCompletionBarrier
				? {
						sessionId: this.deferredCompletionBarrier.sessionId,
						taskId: this.deferredCompletionBarrier.taskId,
						epoch: this.deferredCompletionBarrier.epoch,
					}
				: undefined,
			activeIdentity: this.activeIncidentIdentity(activeSessionId),
			predicates: {
				unconsumedOwnedTerminalResultsForC10: unconsumedOwnedTerminalResultsForC10,
				heldJobIdsCount: heldJobIds.length,
				dedupeSuppressed: false,
			},
			detail: {
				continuationSessionEpoch: continuationSessionEpoch,
				heldJobIdsCount: heldJobIds.length,
			},
		})
		return this.options
			.enqueueCompletionContinuation({
				sessionId: activeSessionId,
				taskId,
				heldJobIds,
			})
			.then((outcome) => {
				// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
				// The DELIVERY OUTCOME of the bounded coalesced
				// continuation. This answers "why did automatic
				// continuation not run?" directly.
				this.captureIncident({
					stage: "continuation",
					outcome: outcome.kind,
					sessionId: activeSessionId,
					taskId,
					epoch,
					predicates: {
						unconsumedOwnedTerminalResultsForC10: unconsumedOwnedTerminalResultsForC10,
						heldJobIdsCount: heldJobIds.length,
					},
					detail: {
						continuationSessionEpoch: continuationSessionEpoch,
						heldJobIdsCount: heldJobIds.length,
					},
				})
				if (outcome.kind === "delivered") {
					return { kind: "delivered" as const, heldJobIds, continuationSessionEpoch }
				}
				if (outcome.kind === "rejected") {
					return { kind: "rejected" as const, heldJobIds, continuationSessionEpoch }
				}
				if (outcome.kind === "session_gone") {
					return { kind: "session_gone" as const }
				}
				return { kind: "no_held_job_ids" as const, heldJobIds }
			})
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03 /
	 * CORRECTION04:
	 *
	 * test-only backdoor exposing the dedupe marker so the trigger
	 * tests (BCB-26..BCB-30) can verify "exactly once" semantics
	 * without depending on indirect queue-observation side-effects.
	 * Returns true iff the coordinator has already fired the
	 * continuation enqueue for the given `(sessionId, taskId, epoch)`
	 * triple.
	 */
	wasCompletionContinuationSentForTesting(sessionId: string, taskId: string | undefined, epoch: number): boolean {
		const key = `${sessionId}|${taskId ?? "(none)"}|${epoch}`
		return this.lastCompletionContinuationSessionEpoch === key
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION04:
	 * test-only backdoor to clear the dedupe marker (e.g. to
	 * simulate a fresh epoch without rebuilding the full
	 * coordinator).
	 */
	clearCompletionContinuationSentForTesting(): void {
		this.lastCompletionContinuationSessionEpoch = undefined
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		// Clear the stall fingerprint so a fresh test scenario can
		// re-enqueue the same heldJobIds.
		this.lastCompletionContinuationControlFingerprint = undefined
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01:
		// Clear the canonical held-set snapshot so the next stall
		// comparison does not falsely suppress a fresh scenario.
		this.lastCompletionContinuationHeldSetSorted = undefined
	}

	/**
	 * ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01:
	 *
	 * Bounded host-owned publication of a non-delivered enqueue
	 * outcome. Called from the `.then((outcome) => ...)` of BOTH
	 * `enqueueCompletionContinuationIfHeld` call sites
	 * (L1113-1131 reevaluate path; L2148-2167 C10 path).
	 *
	 * Mapping (C7):
	 *   "stalled_no_progress" → "stalled_no_progress"
	 *   "rejected"            → "delivery_rejected"
	 *   (any other kind)      → no-op
	 *
	 * The mapping does NOT consult the Elm kernel for the
	 * verdict (C15 — no policy change, no new kernel). The disc
	 * verdict comes from the upstream TS discriminator
	 * (L1432-1453); the production callback's `rejected` is
	 * the production seam's own observation.
	 *
	 * C4 adversarial guard: the captured `sessionId` / `taskId`
	 * must still match the LIVE active session/task at the time
	 * the enqueue resolves. If a task switch happened between
	 * fire and resolution, the resolution is stale and MUST
	 * NOT publish a blocked reason onto the replacement task's
	 * marker. Validation reads the live `getActiveSession()`
	 * and `getTask()`; no I/O, no provider calls.
	 *
	 * ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
	 * Three additional invariants the predecessor failed to
	 * enforce (reviewer's P0 findings):
	 *
	 * 1. NO FABRICATION: an existing matching marker must
	 *    already be present at resolution. A blocked
	 *    publication does NOT create a fresh marker. If the
	 *    marker has been cleared (commit) or never registered
	 *    (the BCB predicate did not fire), the resolution is
	 *    inapplicable and the helper returns without
	 *    mutating state. This binds the publication to the
	 *    BCB-registered blocked surface.
	 *
	 * 2. EPOCH BINDING: the captured `enqueueEpoch` (read
	 *    from `getMinter().epoch` at the call site, before
	 *    the `.then` was scheduled) must equal the marker's
	 *    current epoch. The predecessor's check used
	 *    `currentEpoch = getMinter().epoch` at resolution
	 *    time, which permitted the failure mode:
	 *      K fires at epoch 10
	 *      K+1 advances to epoch 11 (a new messageId was
	 *        minted by some other producer)
	 *      BCB re-registers marker at epoch 11
	 *      K resolves at epoch 11
	 *      currentEpoch === 11, marker.epoch === 11, the
	 *        check `marker.epoch !== currentEpoch` is false,
	 *        the helper stamps
	 *    With CORRECTION01, the helper requires
	 *      marker.epoch === captured.enqueueEpoch
	 *    K's captured.enqueueEpoch is 10; the marker is at
	 *    11; the check fails; the helper refuses. K's stale
	 *    resolution is dropped.
	 *
	 * 3. PRODUCTION CONSUMER: on a successful publication the
	 *    helper increments
	 *    `recordBlockedOutcomeStalledNoProgress` /
	 *    `recordBlockedOutcomeDeliveryRejected` — the
	 *    production dogfood diagnostic counters (already
	 *    registered, already exposed via
	 *    `getCompletionContinuationUpstreamCounters`). The
	 *    typed verdict is now observable in a production
	 *    surface, not just a test-accessor decoration.
	 *
	 * Idempotence (C9): the marker is at-most-one per
	 * coordinator instance, so two stalls → one typed
	 * publication. Genuine progress (the next enqueue returns
	 * `delivered` and the BCB clears the marker) releases the
	 * blocked state without further host intervention.
	 *
	 * C11 invariant: a blocked publication MUST NOT advance
	 * the turn phase to "completed" or commit
	 * `task_completion_committed`. The marker is the
	 * production "blocked" surface; the commit path
	 * (`reevaluateDeferredCompletionBarrier` and
	 * `handleSessionEvent`) is independent and consults its
	 * own Elm authority.
	 */
	private applyBlockedCompletionContinuationOutcome(
		captured: {
			readonly sessionId: string
			readonly taskId: string | undefined
			/**
			 * ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
			 * the value of `getMinter().epoch` at the moment the
			 * enqueue was fired. The helper binds the
			 * publication to a marker of the SAME epoch (no
			 * cross-epoch stamp).
			 */
			readonly enqueueEpoch: number
			/**
			 * ACT-CLINEMM-EAC-TOCA-C1 — CAUSAL IDENTITY.
			 *
			 * The `bcbSuccessorAdmissionGeneration` value captured at the
			 * decision boundary, in the SAME synchronous frame as the
			 * `enqueueEpoch` capture. A `stalled_no_progress` verdict is
			 * causally OBSOLETE and refused whenever the live generation
			 * has advanced since this capture (a successor run was admitted
			 * after the verdict was decided). Optional for backward
			 * compatibility with callers/tests that predate the generation —
			 * when absent the generation fence is inert (no successor
			 * admission can be attributed to the gap).
			 */
			readonly successorAdmissionGeneration?: number
		},
		outcome:
			| { kind: "delivered"; heldJobIds: readonly string[]; continuationSessionEpoch: string }
			| { kind: "rejected"; heldJobIds: readonly string[]; continuationSessionEpoch: string }
			| { kind: "session_gone" }
			| { kind: "no_held_job_ids"; heldJobIds: readonly string[] }
			| { kind: "not_held" }
			| { kind: "already_sent"; continuationSessionEpoch: string }
			| { kind: "no_callback" }
			| { kind: "stalled_no_progress" }
			| {
					kind: "fail_closed"
					failureReason: import("./completion-continuation-control-elm").FailureReasonTag
			  }
			/**
			 * ACT-CLINEMM-ELM-SEAM08.3-E3.1-CORRECTION01-STALE-REQUEST-CONSERVATION (P0):
			 * A `request_superseded` outcome is the E3.1 Elm
			 * consult's terminal verdict when the live marker
			 * has drifted since the consult was started. It is
			 * NOT a "blocked" verdict — there is no model
			 * progress to report, no marker stamp, no
			 * incident publication. The helper is a no-op
			 * (the stale-request conservation invariant is
			 * enforced at the call site; this helper just
			 * accepts the union member so the call site does
			 * not need a separate branch).
			 */
			| { kind: "request_superseded" },
	): void {
		let reason: DeferredCompletionBarrierReason | undefined
		if (outcome.kind === "stalled_no_progress") {
			reason = "stalled_no_progress"
		} else if (outcome.kind === "rejected") {
			reason = "delivery_rejected"
		} else if (outcome.kind === "fail_closed") {
			// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01-CORRECTION01-SAFETY-AND-CLASSIFIER (P0 #1):
			// the Elm kernel's non-stall fail-closed reasons
			// (malformed_facts, observation_unavailable,
			// retry_unavailable, session_mismatch,
			// task_mismatch, already_committed) are terminal at
			// the production caller. They are NOT in the
			// closed-enum set `{ "stalled_no_progress",
			// "delivery_rejected" }` that the marker stamps
			// (CORRECTION01 invariant). We log them via
			// `Logger.warn` so the operator can see them in
			// the production dogfood dump, but we do NOT
			// publish an incident, do NOT stamp the marker,
			// and do NOT increment the dogfood counters.
			// The reason is host-owned diagnostic only; the
			// kernel is the SOLE semantic authority for the
			// classification, and the host's role is to
			// surface the verdict in a non-effect-bearing log
			// channel. A repeated verdict (idempotence) is
			// also a no-op (we do not re-log either).
			//
			// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
			// EXCEPTION: `observation_unavailable` is a closed-enum
			// value of `DeferredCompletionBarrierReason` (defined at
			// L610) that the host BOTH stamps on the marker AND
			// publishes as a typed blocked outcome. The reason:
			// the host's CTQC01 bounded correlation guard
			// synthesizes a `fail_closed(observation_unavailable)`
			// outcome at the BCB re-registration site when the
			// model has no observation capability. The host's
			// intent is "the model cannot progress; publish a
			// single typed blocked outcome and stop re-firing".
			// This is a HOST-OWNED detection (the kernel does not
			// see the capability projection at the BCB site), so
			// the incident publication is via the existing
			// `recordRuntimeError` sink with the additive source
			// `completion-continuation-observation-unavailable`.
			// The marker is stamped with `reason:
			// "observation_unavailable"` and the
			// `recordBlockedOutcomeObservationUnavailable` counter
			// increments.
			if (outcome.failureReason === "observation_unavailable") {
				reason = "observation_unavailable"
				// Fall through to the marker stamp + counter + incident
				// publication path (the rest of the function).
			} else {
				Logger.warn(
					`[SdkController] Elm continuation-control fail-closed at writerId=block-publication; reason=${outcome.failureReason}`,
				)
				return
			}
		} else {
			// C2: every other union member is not a "blocked"
			// verdict. No-op preserves the marker (the BCB
			// registration already carries sessionId/taskId
			// without a typed reason) and prevents fabricated
			// blocked outcomes for `delivered`, `not_held`,
			// `no_held_job_ids`, `already_sent`, `session_gone`,
			// `no_callback`, AND `request_superseded`
			// (SEAM08.3-CORRECTION01: the E3.1 Elm consult's
			// terminal verdict for a stale request; not a
			// blocked verdict, no marker stamp, no incident
			// publication).
			return
		}
		// C4 adversarial guard: validate identity at resolution.
		const live = this.options.sessions?.getActiveSession?.()
		const liveTaskId = this.options.getTask?.()?.taskId
		if (!live || live.sessionId !== captured.sessionId) {
			// Session gone or replaced. The post-fire session
			// identity differs from the captured identity. The
			// resolution is stale; do not publish.
			return
		}
		if (liveTaskId !== captured.taskId) {
			// Task replacement. The C4 adversarial case: a T1
			// enqueue resolving after a switch to T2 must NOT
			// stamp a blocked reason onto T2's marker.
			return
		}
		// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
		// NO FABRICATION. The marker is the BCB-registered
		// "blocked" surface; an absent marker means the BCB
		// has not registered a hold for the active session,
		// or the marker has been cleared (commit /
		// epoch-supersession). A blocked publication does
		// NOT create a fresh marker; the resolution is
		// inapplicable without a matching registered
		// obligation. This binds the publication to the BCB
		// surface, preventing spurious "blocked" verdicts
		// from races where the BCB cycle had not yet
		// registered (e.g. a stalled enqueue that fired
		// before the BCB block).
		if (!this.deferredCompletionBarrier) {
			return
		}
		// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
		// EPOCH BINDING. The marker's epoch must equal the
		// captured enqueue epoch. The predecessor's check
		// used `currentEpoch = getMinter().epoch` at
		// resolution time, which allowed a K-then-K+1
		// sequence (K fires at epoch 10, K+1 advances to
		// epoch 11, K resolves at epoch 11) to misattribute
		// K's verdict onto K+1's marker. With
		// `enqueueEpoch` captured at fire time, the helper
		// refuses if the marker's epoch has advanced past
		// the enqueue's epoch.
		if (this.deferredCompletionBarrier.epoch !== captured.enqueueEpoch) {
			return
		}
		// Identity triple must also match (defense in depth —
		// the C4 guards already validated session/task
		// identity against the LIVE active session/task; the
		// marker is for the captured identity because the
		// BCB re-registered it just before firing the
		// enqueue, on the same captured values). If a stale
		// marker somehow survived (e.g. a different
		// sessionId), refuse.
		if (
			this.deferredCompletionBarrier.sessionId !== captured.sessionId ||
			this.deferredCompletionBarrier.taskId !== captured.taskId
		) {
			return
		}
		// ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01-C1 (BCTL01-C1) — W1
		// SETTLEMENT-OWNERSHIP FENCE.
		//
		// BCTL01 made `stalled_no_progress` a LIFECYCLE DISPOSITION, and this
		// helper is invoked from an ASYNCHRONOUS DECISION BOUNDARY: both
		// production callers fire the enqueue and apply the verdict in a
		// `.then` (L3192-3218 fire-and-forget, L3757-3768 awaited). Between the
		// decision and its application an OPERATOR CANCELLATION can legitimately
		// claim the lifecycle: `SdkController.cancelTask` writes `resumable`
		// DIRECTLY to the `TurnStateTracker` under `controller-cancel-task` and
		// never consults this coordinator.
		//
		// Without this fence the delayed verdict OVERWROTE that cancellation
		// (`resumable` -> `error`): a settlement that no longer owned the
		// episode overrode the operator. The witness is
		// `bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts`
		// DV-01.
		//
		// The discriminator is the INCUMBENT committed-writer-identity mechanism
		// this coordinator already uses to tell a cancel-set `resumable` from its
		// OWN BCB-hold `resumable` (PTWCR01C01 / B2PO01, L5486-5490). No new
		// lifecycle authority, no generation counter, no timer, no retry.
		//
		// SCOPE: ONLY `stalled_no_progress` — the verdict this ACT introduced.
		// The sibling blocked reasons keep their incumbent publication exactly as
		// delivered (`observation_unavailable` writes `error` at its own BCB
		// writer site, `delivery_rejected` is untouched, and the non-stall
		// fail-closed reasons never reach this point).
		if (reason === "stalled_no_progress") {
			const committedWriterId = this.options.getTurnPhaseWriterId?.()
			const committedPhaseIsBcbHold =
				committedWriterId === undefined
					? this.bcbHoldResumablePublished
					: committedWriterId === "session-event-bcb-hold-resumable"
			if (this.options.getTurnPhase?.() === "resumable" && !committedPhaseIsBcbHold) {
				Logger.warn(
					"[SdkController] delayed stalled_no_progress verdict refused: the committed resumable phase was not published by the BCB hold, so the episode is owned by another lifecycle authority (operator cancellation)",
				)
				return
			}
			// ACT-CLINEMM-EAC-TOCA (RED-B) / C1 causal identity: SUCCESSOR
			// AUTHORITY CONSERVATION.
			//
			// A successor run ADMITTED before this verdict is applied has LOST
			// authority over the episode the verdict was decided for; the stale
			// disposition must not revoke the admitted successor by committing
			// `streaming -> error`.
			//
			// The discriminator is the CAUSAL SUCCESSOR-ADMISSION GENERATION,
			// NOT a presence flag and NOT the committed phase alone:
			//   - the verdict captures `successorAdmissionGeneration` at its
			//     decision boundary (same frame as the session/task/epoch triple);
			//   - the pending-prompt-submitted admission writer advances the live
			//     generation whenever it admits an ACTIVE run — host-owned
			//     continuation OR independent prompt (both write `streaming`);
			//   - if the live generation has ADVANCED since the capture, a
			//     successor was admitted AFTER the verdict was decided, so the
			//     disposition is causally obsolete and refused.
			//
			// Why the committed phase/writer cannot carry this identity: a
			// legitimate CURRENT stalled verdict can be applied while the
			// committed phase is STILL `streaming`, because the BCB hold
			// legitimately suppresses its `resumable` re-publication when the
			// marker preserves an `observation_unavailable` reason (eac02 R02).
			// That state is phase/writer/epoch-identical to a stale verdict over
			// an admitted successor (C1 B07), and only the causal generation
			// separates them. A presence Boolean cannot either: it is true for
			// an independent prompt and cannot tell pre-admission from
			// post-admission decisions.
			//
			// When the captured generation is absent (legacy callers/tests) the
			// fence is inert; production capture sites always supply it.
			if (
				captured.successorAdmissionGeneration !== undefined &&
				this.bcbSuccessorAdmissionGeneration !== captured.successorAdmissionGeneration
			) {
				Logger.warn(
					"[SdkController] delayed stalled_no_progress verdict refused: a successor run was admitted after this verdict was decided, so the obsolete disposition cannot revoke successor authority",
				)
				return
			}
		}
		// ACT-CLINEMM-P0-BLOCKED-COMPLETION-LIFECYCLE-MAPPING01 / MAPPING01-CORRECTION01-CARDINALITY:
		// IDEMPOTENCE. The marker is at-most-one per
		// coordinator instance; if it already carries the
		// SAME typed `reason` we're about to publish, the
		// resolution is a duplicate for the SAME obligation
		// (same captured session/task/epoch, same held set
		// discriminant, same outcome verdict). Refuse to
		// re-stamp and refuse to invoke the production
		// lifecycle consumer — exactly ONE incident per
		// obligation. A genuinely distinct eligible
		// obligation (epoch bump + new held set) clears
		// the marker via the BCB re-registration pattern;
		// the next helper invocation for THAT obligation
		// sees an unmarked marker and proceeds normally.
		if (this.deferredCompletionBarrier.reason === reason) {
			return
		}
		// Stamp the marker with the typed reason. The marker
		// identity triple (sessionId, taskId, epoch) is
		// preserved exactly — only the `reason` field is
		// added. Idempotence (C9) is preserved because the
		// marker is at-most-one; subsequent resolutions of
		// the same obligation either confirm the reason
		// (the IDEMPOTENCE check above returns early, no
		// re-stamp, no counter increment) or (if the BCB
		// has cycled) the epoch check refuses.
		this.deferredCompletionBarrier = {
			...this.deferredCompletionBarrier,
			reason,
		}
		// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
		// PRODUCTION CONSUMER. The typed verdict is now
		// observable via the production dogfood diagnostic
		// surface (the same `getCompletionContinuationUpstreamCounters`
		// dump the operator already uses for the U0..U11
		// first-divergence table). The counter increments
		// ONCE per successful publication.
		if (reason === "stalled_no_progress") {
			recordBlockedOutcomeStalledNoProgress()
		} else if (reason === "delivery_rejected") {
			recordBlockedOutcomeDeliveryRejected()
		} else if (reason === "observation_unavailable") {
			// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
			// CTQC01 bounded correlation guard published this verdict
			// at the BCB re-registration site. The counter is the
			// production-readable surface that proves the typed
			// verdict is observable, not just a test-accessor
			// decoration.
			recordBlockedOutcomeObservationUnavailable()
		}
		// ACT-CLINEMM-P0-BLOCKED-COMPLETION-LIFECYCLE-MAPPING01 / MAPPING01-CORRECTION01:
		// LIFECYCLE CONSUMER. Reuse the existing
		// `TaskTelemetryTracker.recordRuntimeError(incident)` sink
		// that the production host (SdkController.handleTaskRuntimeError
		// at SdkController.ts:5370) already exposes for the V1 EPERM
		// and `command_containment_failed` incidents. The same
		// cumulative `TaskHeaderTelemetryStrip.runtimeErrorCount`
		// wire field renders the user-visible `⚠ N` glyph; the V1
		// webview ignores the source string, so additive enum
		// extensions are safe.
		//
		// The `taskTelemetry` option is OPTIONAL. When absent the
		// helper returns without invoking any incident sink
		// (mirroring the existing pre-MAPPING01 behavior where the
		// dogfood counter and the marker stamp still fire).
		if (this.options.taskTelemetry) {
			let source: RuntimeErrorSource
			if (reason === "stalled_no_progress") {
				source = "completion-continuation-stalled"
			} else if (reason === "observation_unavailable") {
				// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
				// CTQC01 bounded correlation guard. The additive
				// source `completion-continuation-observation-unavailable`
				// (ExtensionMessage.ts:1155) flows through the same
				// `recordRuntimeError(incident)` sink. The V1
				// webview ignores the source string, so the
				// additive enum extension is safe.
				source = "completion-continuation-observation-unavailable"
			} else {
				source = "completion-continuation-delivery-rejected"
			}
			const incident: RuntimeErrorIncident = {
				errorClass: "UNKNOWN_RUNTIME_ERROR",
				source,
				correlationId: `${captured.sessionId}|${captured.taskId ?? "(none)"}|${captured.enqueueEpoch}`,
			}
			this.options.taskTelemetry.recordRuntimeError(incident)
		}
		// ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01 (BCTL01) — THE BLOCKED
		// OUTCOME IS A LIFECYCLE DISPOSITION, NOT ONLY A BOOKKEEPING STAMP.
		//
		// THE DEFECT THIS REPAIRS.
		// This helper is the single publication choke point for every typed
		// blocked verdict. Until now it stamped the marker's `reason`, bumped the
		// dogfood counter and logged a runtime-error incident — and then returned
		// WITHOUT settling the task lifecycle. The last committed phase therefore
		// stayed at whatever an earlier writer had published. For the
		// `stalled_no_progress` verdict that is fatal, because that verdict is the
		// continuation authority's own statement that the model produced NO
		// progress on the held obligation: no further autonomous step is
		// authorized (the continuation is suppressed) and none is possible (the
		// held set is unchanged), so nothing can ever move the phase again.
		//
		// THE LIVE INCIDENT (manual-incident-mxmjs2yo-2-3ljps6, epoch 8) is
		// exactly that composition: the first hold published `resumable` and then
		// the typed `error` verdict; a successor run legitimately re-entered
		// `streaming`; the second hold produced `eligible` with NO enqueue and no
		// settlement, and the task advertised `Working` 162 seconds later with no
		// inference activity. The two BCB phase writers could not settle it either:
		// the held-phase publication is suppressed while the marker's preserved
		// reason is `observation_unavailable`, and the blocked-observation
		// publication is suppressed by `sameObligationAlreadyObservationUnavailable`
		// — both keyed on a reason pinned by the PREVIOUS obligation episode, not
		// by the deciding one. Those suppressions are CORRECT (they must not
		// clobber a live typed verdict) and are left untouched; the missing piece
		// is that the verdict which DOES decide "no progress is possible" never
		// reached the lifecycle at all.
		//
		// WHY `error`. It is the EXISTING blocked-disposition phase, already
		// published for the sibling typed blocked verdict at the BCB site
		// (`session-event-bcb-blocked-observation-unavailable`, PTBPC01) and
		// already known to the webview's task-header projection and terminal
		// selectors (`isRunLive` treats it as terminal, so `Working`/`Cancel` are
		// replaced by the operator's recovery affordances). NO new public phase is
		// introduced, NO `completed` is fabricated, the Elm completion authority is
		// NOT consulted, and the marker, the held set and the outstanding
		// obligations are all conserved.
		//
		// WHY ONLY `stalled_no_progress`. That tag is the closed classification
		// meaning "no progress on an unchanged held set" — autonomous progress is
		// impossible by construction, so a truthful blocked phase is REQUIRED. The
		// other typed reasons are left exactly as the incumbent contract publishes
		// them: `observation_unavailable` already writes `error` at its own BCB
		// writer site (writing here too would double-commit the same transition),
		// `delivery_rejected` is not exercised by this ACT's evidence and keeps its
		// incumbent disposition, and the remaining fail-closed reasons never stamp a
		// marker at all. This ACT therefore adds NO settlement for any verdict whose
		// blocked-ness is not established.
		if (reason === "stalled_no_progress") {
			this.options.setTurnPhase?.("error", undefined, "session-event-bcb-blocked-stalled-no-progress")
			this.bcbHoldResumablePublished = false
		}
	}

	/**
	 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
	 * test-only backdoor exposing the deferred-completion-barrier
	 * marker so TQCB01 RED/GREEN tests can verify the marker's
	 * identity triple (sessionId, taskId, epoch) without depending
	 * on indirect observable side-effects.
	 *
	 * ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01: the
	 * returned shape now also carries the optional typed `reason`
	 * field, set by `applyBlockedCompletionContinuationOutcome`
	 * from a non-delivered enqueue outcome. The reason is
	 * `undefined` for markers registered solely by the BCB
	 * predicate (a fresh hold, not a typed blocked verdict).
	 */
	/**
	 * ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01-CORRECTION01:
	 * PRODUCTION READ ACCESSOR for the deferred-completion-barrier marker.
	 *
	 * Returns a frozen snapshot of the BCB marker so callers can project
	 * it onto the webview's blocked-recovery control surface. The
	 * returned shape is `{ sessionId, taskId, epoch, reason }`:
	 *   - `sessionId` / `taskId` / `epoch` are the identity triple from
	 *     the producer side (set by the BCB admission guard at
	 *     `enqueueCompletionContinuationIfHeld`).
	 *   - `reason` is the typed BCB verdict set by
	 *     `applyBlockedCompletionContinuationOutcome`. It is `undefined`
	 *     for markers registered solely by the BCB predicate (a fresh
	 *     hold, not a typed blocked verdict).
	 *
	 * The accessor is a PURE READ. It does NOT mutate the barrier,
	 * increment `runtimeErrorCount`, recompute the held set, or trigger
	 * any continuation. The marker itself is at-most-one; concurrent
	 * callers all see the same identity triple.
	 *
	 * This is the production read path. SdkController.getStateToPostToWebview
	 * calls this to project `blockedRecovery` onto the webview.
	 * `getDeferredCompletionBarrierForTesting` is a thin alias kept for
	 * existing test sites.
	 */
	getCurrentDeferredCompletionBarrier():
		| {
				readonly sessionId: string
				readonly taskId: string | undefined
				readonly epoch: number
				readonly reason?: DeferredCompletionBarrierReason
		  }
		| undefined {
		if (!this.deferredCompletionBarrier) return undefined
		return {
			sessionId: this.deferredCompletionBarrier.sessionId,
			taskId: this.deferredCompletionBarrier.taskId,
			epoch: this.deferredCompletionBarrier.epoch,
			reason: this.deferredCompletionBarrier.reason,
		}
	}

	/**
	 * DEPRECATED alias of `getCurrentDeferredCompletionBarrier` kept for
	 * the existing test sites. New code (especially production callers)
	 * SHOULD call the production accessor. Behavior is identical.
	 */
	getDeferredCompletionBarrierForTesting():
		| {
				readonly sessionId: string
				readonly taskId: string | undefined
				readonly epoch: number
				readonly reason?: DeferredCompletionBarrierReason
		  }
		| undefined {
		return this.getCurrentDeferredCompletionBarrier()
	}

	/**
	 * ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
	 * (PTWCR01C01): is the deferred-completion barrier LIVE and does it
	 * hold the ACTIVE turn's obligation?
	 *
	 * This is the EXISTING BCB authority, consulted with the SAME
	 * identity triple (`sessionId`, `taskId`, `epoch`) the barrier's
	 * own re-evaluation path uses (`reevaluateDeferredCompletionBarrier`).
	 * A marker for a different session, a different task, or a
	 * superseded epoch does NOT hold the active turn — so the guard
	 * stays narrow and cannot leak across a task/session/epoch
	 * replacement.
	 *
	 * The marker is NOT cleared by `pending_prompt_submitted`, so this
	 * is checkable AT that seam with no new state.
	 */
	private isDeferredCompletionBarrierLiveFor(sessionId: string): boolean {
		const marker = this.deferredCompletionBarrier
		if (!marker) {
			return false
		}
		if (marker.sessionId !== sessionId) {
			return false
		}
		const taskId = this.options.getTask?.()?.taskId
		if (marker.taskId !== taskId) {
			return false
		}
		const currentEpoch = this.options.messageTranslatorState.getMinter().epoch
		return marker.epoch === currentEpoch
	}

	/**
	 * ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
	 * test-only backdoor to set / clear the deferred-completion-barrier
	 * marker so the UPSTREAM-DIAG-02..05 suites can drive the
	 * production reevaluation path with explicit marker
	 * presence/absence without rebuilding the full coordinator.
	 * Production code NEVER calls this.
	 */
	setDeferredCompletionBarrierForTesting(
		barrier: { readonly sessionId: string; readonly taskId: string | undefined; readonly epoch: number } | undefined,
	): void {
		this.deferredCompletionBarrier = barrier ? { ...barrier, deferredAt: Date.now() } : undefined
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
	 * test-only backdoor exposing the deferred-continuation marker
	 * so the BTCONT-CTL-03 / BTCONT-CTL-04 / BTCONT-CTL-05 suites can
	 * verify the marker's identity triple (sessionId, taskId, epoch)
	 * without depending on indirect observable side-effects. Returns
	 * a copy of the marker; mutating the return value does NOT
	 * affect the coordinator's internal state. Returns `undefined`
	 * when no deferral is pending.
	 */
	getDeferredContinuationForTesting():
		| { readonly sessionId: string; readonly taskId: string | undefined; readonly epoch: number }
		| undefined {
		if (!this.deferredContinuation) return undefined
		return {
			sessionId: this.deferredContinuation.sessionId,
			taskId: this.deferredContinuation.taskId,
			epoch: this.deferredContinuation.epoch,
		}
	}

	async handleSessionEvent(event: CoreSessionEvent): Promise<void> {
		// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
		// Enter/leave the depth tracker so the EH1 discriminator can
		// detect synchronous re-entry. Both functions short-circuit
		// when the diagnostic is OFF (the public default).
		enterExtensionHostHotloopHandleSessionEvent()
		recordExtensionHostHotloopSessionEvent(event.type)
		try {
			this.logQueueEvents(event)

			const activeSession = this.options.sessions.getActiveSession()
			if (!activeSession || event.payload.sessionId !== activeSession.sessionId) {
				Logger.debug(
					`[SdkController] Ignoring stale SDK event for session ${event.payload.sessionId}; active=${activeSession?.sessionId ?? "none"}`,
				)
				return
			}

			// ACT-CLINEMM-CTX-01 — REQUEST-BOUND CONTEXT ACCOUNTING intake.
			//
			// READ-ONLY observation of the ACTIVE session's accepted events. It
			// is failure-isolated inside the helper and never changes any
			// lifecycle, completion authority, message text or provider-bound
			// context. The subject is the event's OWN session id (the active
			// session was just matched above), so a foreign subject can never
			// leak into another scope.
			this.observeContextAccounting(event)

			if (event.type === "pending_prompts") {
				this.options.sessions.setQueuedPromptCount(event.payload.prompts.length)
				this.options.postStateToWebview().catch((err) => {
					Logger.error("[SdkController] Failed to post pending-prompt state update:", err)
				})
			}

			// ACT-CLINEMM-OPD-01-C3-C6 — independent accepted-owner identity.
			// The runtime `turn-started` snapshot `runId` is transported on the
			// legacy `iteration_start` event. Bind it as the accepted current
			// owner occurrence (independent of any terminal event, so the
			// terminal event never proves its own ownership).
			//
			// ACT-CLINEMM-OPD-01-C3-C8 — TERMINAL ADMISSION ATOMICITY (A1/A2):
			// a terminal `done` event is ADMITTED by the accepted-owner
			// authority HERE — BEFORE the translator runs (it mutates the
			// turn-scoped interruption flag/occurrence), BEFORE the Q5 deferred
			// deposit samples an owner generation, and BEFORE any other
			// current-owner mutation (phase/seq/writer/running/publication).
			// A rejected terminal is a strict no-op for the current owner: it
			// never reaches translation, deposit or a phase writer.
			// The admitted owner generation is sampled ONCE at admission, so
			// the deferred marker is bound to the generation that admitted the
			// occurrence (never to a generation sampled after a stale arrival).
			let admittedTerminalOwnerGeneration: number | undefined
			if (event.type === "agent_event") {
				const identityEvent = event.payload.event
				if (identityEvent.type === "iteration_start") {
					this.bindAcceptedOwnerOccurrence((identityEvent as { runId?: unknown }).runId)
					// ACT-CLINEMM-CTX-01-C2 (D01/D02): the accepted turn-start
					// occurrence is the OWNER-SIDE admission authority for the
					// observational scope of the currently accepted incarnation.
					// An arbitrary telemetry delivery can never authorise a scope.
					// Failure-isolated: observation never changes an outcome.
					try {
						authorizeContextAccountingScope(event.payload.sessionId, this.options.getTask?.()?.taskId)
					} catch {
						/* observation must not change any outcome */
					}
				} else if (identityEvent.type === "done") {
					// ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01:
					// ONE verdict, ONE call. The admission decision is computed
					// exactly once and reused for the decision AND for the
					// bounded observation, so the capture can never disagree
					// with the authority it observes. Read-only: the
					// observation never changes the verdict, the owner
					// binding, the phase or any lifecycle state.
					const incomingTerminalOccurrence = this.terminalEventOccurrence(event)
					const terminalAuthorized = this.isTerminalOccurrenceAuthorized(incomingTerminalOccurrence)
					this.observeTerminalOccurrenceAdmission(
						event.payload.sessionId,
						incomingTerminalOccurrence,
						terminalAuthorized,
						identityEvent,
					)
					if (!terminalAuthorized) {
						Logger.warn(
							"[SdkController] stale/unidentified terminal rejected at the admission boundary before translation; preserving current lifecycle (C8 admission atomicity)",
						)
						return
					}
					admittedTerminalOwnerGeneration = this.acceptedOwnerGeneration
				}
			}

			const result = this.translateSessionEvent(event, this.options.messageTranslatorState)
			const agentFailure = this.getAgentFailureTelemetry(event)
			if (agentFailure && !this.options.messageTranslatorState.isSuppressedToolApprovalDenial(agentFailure.error)) {
				this.options.captureProviderApiError?.({
					sessionId: agentFailure.sessionId,
					error: agentFailure.error,
					errorType: agentFailure.errorType,
					failurePhase: PROVIDER_FAILURE_PHASE.STREAMING,
				})
			}
			if (event.type === "pending_prompt_submitted") {
				this.options.beginProviderFailureTelemetryTurn?.()
				this.options.messageTranslatorState.clearTurnOutcome()
				// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
				// (C9C10CDAP01): the completion-authority promotion target is
				// turn-scoped. Clearing it at the turn boundary
				// guarantees a promotion can never reach back into a
				// PREVIOUS turn's row (the ACT's "Preserve historical
				// completion summaries when a newer epoch is running"
				// invariant).
				this.pendingCompletionAuthorityRow = undefined
				// ACT-CLINEMM-BJCC-07-C1 (W4): the supersession bookkeeping is
				// turn-scoped exactly like the promotion target, so a later
				// turn can never demote a PREVIOUS turn's completion row.
				this.supersededCompletionAuthorityRows = []
				this.pendingLifecycleDecisionId = undefined
				this.options.sessions.setRunning(true)
				// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
				// (PTWCR01C01 — the BCB-HOLD TERMINAL-PHASE CONVERGENCE):
				//
				// The `streaming` write below is the LOAD-BEARING writer of
				// the LIVE false-Working/Cancel defect: it was the LAST
				// writer in the LIVE run (`turn-state-writer-provenance.jsonl`,
				// seq 132499), landing ~58 ms AFTER the BCB registered its
				// deferred-completion-barrier marker (LIVE
				// `bcb-observation-unavailable-capture.jsonl`, 1792961423170).
				// The runtime was ALREADY `aborted` (no model streaming, no
				// pending tool), so `streaming` claimed ACTIVE work for a
				// DEAD turn and the webview rendered `Working` + `Cancel`.
				//
				// THE DISCRIMINATOR IS THE EXISTING BCB BARRIER AUTHORITY —
				// NOT THE PHASE, and NOT the runtime status:
				//
				//   - PHASE alone cannot discriminate: the pinned T-08
				//     contract REQUIRES `pending_prompt_submitted` to
				//     activate `streaming` from FOUR distinct terminal
				//     source states (`awaiting_followup`, `completed`,
				//     `error`, `resumable`). Suppressing by phase would
				//     break that contract.
				//   - RUNTIME STATUS alone cannot discriminate: the LIVE
				//     carrier trace shows a NEW runtime iteration beginning
				//     ~53 ms after the harmful write, so a stale
				//     `aborted` reading is not a reliable discriminator.
				//
				// The BCB barrier marker IS the authority that already
				// answers the question this writer needs to ask: "is the
				// completion for this (sessionId, taskId, epoch) still
				// HELD?" While that marker is live and identity-matched,
				// the pending prompt being drained may be the BCB's OWN
				// coalesced continuation (`enqueueCompletionContinuationIfHeld`
				// enqueues precisely while the marker is live).
				//
				// The marker is deliberately NOT cleared by this event (the
				// existing `clearTurnOutcome()` / `setRunning(true)` /
				// barrier-lifetime semantics are untouched), so the guard
				// is checkable AT the seam with no new state.
				//
				// WHAT THIS WRITER DOES NOT DO:
				//   - It does NOT write any terminal phase. The C10 stays
				//     HELD; the Elm authority is never consulted here.
				//   - It does NOT fabricate `completed`. The barrier's own
				//     release path (`reevaluateDeferredCompletionBarrier`)
				//     remains the ONLY writer of a terminal phase for the
				//     held obligation.
				//   - It does NOT suppress a LEGITIMATE activation: a
				//     `pending_prompt_submitted` with NO live barrier (the
				//     ordinary user follow-up / T-08 case) still writes
				//     `streaming` exactly as before.
				// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
				// / B2PO01: THE ORIGIN DISCRIMINATOR.
				//
				// The predecessor (PTWCR01C01) treated "a matching
				// deferred-completion barrier is live" as sufficient
				// evidence that the incoming `pending_prompt_submitted`
				// IS the BCB's OWN continuation. That inference is
				// WRONG, and the correction is REQUIRED for correctness:
				//
				//   The SAME runtime queue carries BOTH kinds of prompt
				//   with `delivery: "queue"`:
				//
				//     - the host-owned BCB continuation
				//       (`SdkController.buildSdkControllerEnqueueCompletionContinuation`
				//       -> `sdkHost.send({ ..., runtimeControlKind:
				//       "completion_continuation_control" })`), and
				//     - an INDEPENDENT USER-TYPED follow-up
				//       (`SdkFollowupCoordinator.queueToActiveSession`
				//       -> `sessions.fireAndForgetSend(..., "queue")`,
				//       which carries NO `runtimeControlKind`).
				//
				//   The barrier identity triple answers "is the held
				//   completion still outstanding?", NOT "whose prompt is
				//   this?". The origin discriminator is required so an
				//   independent user prompt is never confused with the
				//   host-owned continuation.
				//
				//   The `runtimeControlKind` discriminator is the
				//   STRUCTURAL origin bit the trusted host already
				//   stamps on the BCB continuation and NEVER on a user
				//   prompt. It now survives the queue round-trip AND
				//   the event boundary (see
				//   `SessionPendingPromptSubmittedEvent.runtimeControlKind`).
				//
				//   The writer therefore distinguishes BOTH:
				//     (a) the barrier still holds THIS turn's
				//         completion (the identity triple), AND
				//     (b) the drained prompt IS the host-owned
				//         continuation (the origin discriminator).
				//
				//   (a) alone is NOT sufficient (the defect this fixes).
				//   (b) alone is NOT sufficient (an out-of-band
				//   continuation with no live barrier must still
				//   activate `streaming` — the pinned T-08 contract).
				//
				//   The BCB HOLD, the Elm completion authority, the
				//   containment guards and the epoch identity triple are
				//   all UNTOUCHED.
				const barrierHoldsThisTurn = this.isDeferredCompletionBarrierLiveFor(activeSession.sessionId)
				const promptIsHostOwnedContinuation = event.payload.runtimeControlKind === "completion_continuation_control"
				// ACT-CLINEMM-EAC-TOCA-C1 — CAUSAL IDENTITY: a `pending_prompt_submitted`
				// activation write below admits an ACTIVE run into `streaming` (the
				// host-owned BCB continuation OR an independent prompt). Advance the
				// successor-admission generation so any stalled disposition decided
				// for an EARLIER held episode is causally obsolete and fenced at
				// `applyBlockedCompletionContinuationOutcome`, while a verdict decided
				// AFTER this admission (a legitimate CURRENT failure) still commits.
				this.bcbSuccessorAdmissionGeneration += 1
				// ACT-CLINEMM-OPD-01-C3-C6 — a newer activation supersedes the
				// prior accepted owner, even before the successor's own runId
				// binds. A late terminal from the displaced occurrence must not
				// mutate the successor's streaming/pending lifecycle.
				this.supersedeAcceptedOwner()
				if (barrierHoldsThisTurn && promptIsHostOwnedContinuation) {
					// The held obligation is still outstanding AND the
					// drained prompt is the BCB's OWN continuation.
					//
					// ACT-CLINEMM-PREMATURE-PAUSED-BCB-REPRO-REPAIR01:
					// The BCB hold's `resumable` is the truthful state
					// BEFORE the automatic continuation starts. Once the
					// host-owned continuation is submitted, however, the
					// SAME session owns active forward progress. Leaving
					// the committed phase at `resumable` projects the
					// user-facing "Resume Task" button while that automatic
					// work is active, which asks the user to resume work
					// the host is already doing for them.
					//
					// Reseed the phase at the existing continuation-entry
					// seam. This is NOT a terminal completion decision: the
					// BCB marker remains live, the Elm completion authority
					// is not consulted, and NO C10 is emitted. A later
					// barrier release still owns the terminal phase.
					this.options.setTurnPhase?.(
						PROVIDER_FAILURE_PHASE.STREAMING,
						undefined,
						"session-event-pending-prompt-submitted",
					)
					this.bcbHoldResumablePublished = false
				} else {
					// EITHER the barrier does not hold this turn's
					// completion, OR the drained prompt is NOT the
					// host-owned continuation (an INDEPENDENT user
					// prompt). In both cases this is a LEGITIMATE
					// activation and `streaming` MUST be re-asserted —
					// the pinned T-08 contract
					// (`awaiting_followup` / `completed` / `error` /
					// `resumable` -> `streaming`) applies, and the UI
					// must show the run that is genuinely ACTIVE.
					this.options.setTurnPhase?.(
						PROVIDER_FAILURE_PHASE.STREAMING,
						undefined,
						"session-event-pending-prompt-submitted",
					)
					this.bcbHoldResumablePublished = false
				}
			}
			const zeroCostPromise = this.zeroCostForFreeClineModel(result)
			if (zeroCostPromise) {
				await zeroCostPromise
			}

			if (!activeSession.isRunning && result.messages.length > 0) {
				result.messages = result.messages.filter(
					(m) => !(m.type === "ask" && (m.ask === "completion_result" || m.ask === "resume_completed_task")),
				)
			}

			// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-PRESENTATION-ARBITRATION01:
			// Presentation arbitration at the message commit seam.
			//
			// When a background command with notifyOnCompletion=true is
			// still alive (active notify marker present for the active
			// session/task), the originating explicit_user turn's
			// attempt_completion is an INTERMEDIATE state — it
			// acknowledges "I've started the command" but does NOT
			// own the terminal command result. The wake_drain turn is
			// the legitimate terminal presentation authority (it has
			// the actual command output).
			//
			// Without this filter, BOTH turns would each push one
			// say:"completion_result" row via appendAndEmit, producing
			// two user-visible completion boxes for ONE logical
			// terminal event (frozen CCARD:
			//   terminal_committed = 1, wake_created = 1,
			//   run_turn_started = 2, agent_turn_done = 2,
			//   C10-commit = 1, visible = 2).
			//
			// The predicate is the SAME `outstandingAutonomousWork`
			// the deferredCompletionBarrier (TQCB01) already uses at
			// line ~553 — the load-bearing identity is "this turn's
			// completion attempt is premature because autonomous work
			// for this (sessionId, taskId) is still pending". When
			// the wake drains the pending prompt and the marker is
			// consumed, `outstandingAutonomousWork` flips to false
			// and the wake_drain turn's completion_result passes
			// through unchanged.
			//
			// Fail-closed authority: when `getPendingPromptCount`
			// returns `{ available: false }` we treat it as
			// authority-unavailable (do not know, hold completion) —
			// same shape as the TQCB01 barrier. This prevents a
			// fail-open defect where a stale/uninitialized queue
			// mirror would otherwise authorize completion with
			// autonomous work still pending remotely (the Q5/PPAT
			// invariant).
			//
			// Only completion_result rows are filtered. Non-completion
			// assistant text rows (say:"text", say:"reasoning", say:"command",
			// say:"tool", etc.) flow through unchanged — the user can
			// still see the agent's intermediate answers / tool results
			// for the originating turn (BCTPA-P7 conservation).
			//
			// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
			// The narrowest acceptable filter is now per-message:
			//
			//   for each completion_result C:
			//     let ownedJobIds = messageTranslatorState.getLaunchedBackgroundJobIds()
			//     let ownedJobId  = ownedJobIds.find(jid => hasActiveNotify(jid))
			//     suppress(C) iff ownedJobId !== undefined
			//
			// This replaces the over-broad
			// `outstandingAutonomousWork = activeNotifyCount > 0 || ...`
			// predicate that over-suppressed unrelated completion K
			// (the predecessor BCTPA-P7b RED). The new filter does NOT
			// suppress when:
			//   (a) the turn launched no background jobs (ownedJobIds
			//       is empty), OR
			//   (b) all owned jobs have already had their markers
			//       consumed (no `hasActiveNotify` for any owned jobId),
			// OR both.
			//
			// This is the desired narrow behavior:
			//   - frozen bug (premature J): ownedJobIds=[J],
			//     hasActiveNotify(J)=true → SUPPRESS ✓
			//   - wake completion for J: ownedJobIds=[] (the wake turn
			//     didn't launch any job) → VISIBLE ✓
			//   - P7b unrelated K: ownedJobIds=[] → VISIBLE ✓
			//   - J1/J2 cross-job: per-job ownership means an unrelated
			//     alive marker (e.g. J2) does NOT suppress J1's
			//     completion (the J1 marker is consumed) → ISOLATED ✓
			//
			// Fallback: when `hasActiveNotify` is NOT wired (the option
			// is absent) the filter falls back to the over-broad
			// aggregate predicate so the BCTPA-P7b RED witness remains
			// observable in tests that omit the seam. This is the same
			// shape as the LHOWA01 / PPAT optional wiring.
			//
			// ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01-C1-A1
			// (TODC-01-C1-A1, W4): capture the EXACT accepted completion
			// payload BEFORE the deferral filter can withhold it, at a scope
			// shared by the filter block below and the publication block that
			// follows it. This statement publishes NOTHING and defers nothing;
			// it only keeps the accepted payload available to the existing
			// publication authority.
			const acceptedCompletionRowBeforeDeferralFilter = result.messages.find(
				(m) => m.say === "completion_result" && m.partial !== true,
			)
			if (result.messages.length > 0) {
				// ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01-C1-A1
				// (TODC-01-C1-A1, W4) — THE DEFERRAL MUST NOT DISCARD THE
				// COMPLETION-AUTHORITY PUBLICATION TARGET.
				//
				// THE DEFECT THIS REPAIRS (reproduced through the production
				// seams by the R1 discriminator).
				// The completion tool's `content_end` is where the translator
				// emits the FINALIZED `say:"completion_result"` row. When the
				// completion is legitimately DEFERRED, the filter below removes
				// that row from the publication set, so it never reaches the
				// live store — and the promotion target
				// (`pendingCompletionAuthorityRow`) is captured ONLY from a row
				// that survived the filter. A later AUTHORIZED deferred commit
				// therefore had nothing to promote: the only live completion row
				// stayed the `content_start` PARTIAL placeholder, so an
				// authorized completion presented as an unfinished message live
				// while the durable transcript restored it as a FINALIZED
				// authoritative row. That is a live-versus-durable divergence on
				// a completion the authority had already ACCEPTED.
				//
				// WHAT THIS DOES. It retains the EXACT accepted payload (the
				// finalized row the translator emitted, pre-filter) so the
				// existing publication authority can finalize it if and when the
				// deferred commit is AUTHORIZED. It publishes NOTHING here: the
				// deferral is unchanged, no row is emitted, no phase is written,
				// and the Elm completion authority remains the only gate that can
				// consume this target. The retained row carries the SAME `ts` as
				// the partial placeholder it replaces, so a later promotion is an
				// in-place update (the store and the webview both upsert by
				// `ts`) — no second visible row and no cardinality change.
				//
				// WHY IT IS SAFE FOR THE OTHER DISPOSITIONS.
				//   - REFUSED completion: nothing consumes the target; the row is
				//     cleared at the next turn boundary exactly as before.
				//   - ABORTED without a completion payload: the translator emits
				//     no finalized completion row, so there is no target to
				//     retain and no completion is manufactured.
				//   - NOT deferred (row published normally): the branch below
				//     keeps using the row actually published, unchanged.
				const hasCompletionResult = result.messages.some((m) => m.say === "completion_result")
				if (hasCompletionResult) {
					// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): capture the ACTUAL
					// completion tool-call identity at the seam where it is present.
					// The completion `content_end` event carries `toolCallId`; a `done`
					// retag does not, and `observeCompletionProposal(undefined)` is a
					// deliberate no-op so an ordinary turn end never invents a proposal.
					const observedCompletionToolCallId = (event.payload as { event?: { toolCallId?: unknown } } | undefined)
						?.event?.toolCallId
					if (typeof observedCompletionToolCallId === "string") {
						this.observeCompletionProposal(observedCompletionToolCallId)
					}
					const ownedJobIds = this.options.messageTranslatorState.getLaunchedBackgroundJobIds()
					if (this.options.hasActiveNotify) {
						// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
						// Per-job ownership-aware filter. The narrow
						// predicate only suppresses when an OWNED
						// job is still outstanding (per the
						// `hasActiveNotify(jobId)` exact lookup). The
						// predecessor BCTPA-P7b over-broad predicate
						// was the AGGREGATE `activeNotifyCount > 0` —
						// it suppressed for ANY unrelated background
						// work. The new filter does NOT consult the
						// aggregate (which would defeat the per-job
						// correlation). This is the load-bearing
						// conservation matrix item R4 ("J2 active
						// does not suppress completion belonging to
						// completed J1").
						//
						// ACT-CLINEMM-C10-FILTER-ABLATION01: when the
						// test-only `shouldFilterCompletionResult`
						// predicate is wired, it gates this branch
						// directly without contaminating SEAM B
						// (which reads `hasActiveNotify` through its
						// own option-bag calls).
						let ownedAndOutstanding: boolean
						if (this.options.shouldFilterCompletionResult) {
							ownedAndOutstanding = this.options.shouldFilterCompletionResult(ownedJobIds)
						} else {
							ownedAndOutstanding = false
							for (const jid of ownedJobIds) {
								if (this.options.hasActiveNotify(jid)) {
									ownedAndOutstanding = true
									break
								}
							}
							// ACT-CLINEMM-COMPLETION-PRESENTATION-AUTHORITY01:
							// the BCB barrier at SEAM B (line ~1300-1310) holds
							// on `ownerStillRunningForC10 ||
							// unconsumedOwnedTerminalResultsForC10 > 0`. The
							// C10 message-layer filter (this seam) must reach
							// the SAME conclusion about whether the task is
							// currently authoritatively complete, otherwise a
							// `say:"completion_result"` row leaks through while
							// the BCB barrier correctly holds (the live P0).
							// Reuse the SAME option-bag methods the BCB barrier
							// already consults — no new wiring, no new state.
							if (!ownedAndOutstanding) {
								const ownerStillRunningForC10 =
									this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
								const unconsumedOwnedTerminalResultsForC10 =
									this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
								if (ownerStillRunningForC10 || unconsumedOwnedTerminalResultsForC10 > 0) {
									ownedAndOutstanding = true
								}
							}
						}
						if (ownedAndOutstanding) {
							result.messages = result.messages.filter((m) => m.say !== "completion_result")
						}
					} else {
						// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
						// `hasActiveNotify` is not wired — fall back to
						// the over-broad aggregate predicate so the
						// BCTPA-P7b RED witness remains observable for
						// tests that omit the seam (this preserves the
						// predecessor behavior for any test harness that
						// does not opt into the per-job lookup).
						//
						// ACT-CLINEMM-C10-FILTER-ABLATION01: same
						// gating as the narrow branch — when the
						// test-only `shouldFilterCompletionResult`
						// predicate is wired, it gates this branch
						// directly without contaminating SEAM B.
						let outstandingAutonomousWork: boolean
						if (this.options.shouldFilterCompletionResult) {
							outstandingAutonomousWork = this.options.shouldFilterCompletionResult(ownedJobIds)
						} else {
							const pendingPromptCountRead: PendingPromptCountRead = this.options.getPendingPromptCount?.(
								activeSession.sessionId,
							) ?? { available: false }
							const pendingPromptAuthorityUnknown = pendingPromptCountRead.available !== true
							const pendingPromptsKnown =
								pendingPromptCountRead.available === true ? pendingPromptCountRead.count : 0
							const activeNotifyCount =
								this.options.getActiveNotifyCount?.(activeSession.sessionId, this.options.getTask?.()?.taskId) ??
								0
							// ACT-CLINEMM-COMPLETION-PRESENTATION-AUTHORITY01:
							// the BCB barrier at SEAM B (line ~1300-1310) holds
							// on `ownerStillRunningForC10 ||
							// unconsumedOwnedTerminalResultsForC10 > 0` in
							// addition to the notify-marker / pending-prompt
							// aggregate. The C10 message-layer filter (this
							// fallback branch, taken when `hasActiveNotify` is
							// not wired) must reach the SAME conclusion as SEAM
							// B, otherwise a `say:"completion_result"` row
							// leaks through while the BCB barrier correctly
							// holds. Reuse the SAME option-bag methods.
							const ownerStillRunningForC10 =
								this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
							const unconsumedOwnedTerminalResultsForC10 =
								this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
							outstandingAutonomousWork =
								pendingPromptAuthorityUnknown ||
								pendingPromptsKnown > 0 ||
								activeNotifyCount > 0 ||
								ownerStillRunningForC10 ||
								unconsumedOwnedTerminalResultsForC10 > 0
						}
						if (outstandingAutonomousWork) {
							result.messages = result.messages.filter((m) => m.say !== "completion_result")
						}
					}
				}
			}

			// ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01-C1-A1
			// (TODC-01-C1-A1, W4): when the completion was DEFERRED the filter
			// above can remove EVERY message from this event — the completion
			// tool's `content_end` produces nothing else — so the publication
			// block below is skipped entirely and the promotion target would
			// never be recorded. Retain the accepted payload HERE, outside that
			// guard, so an AUTHORIZED deferred commit can finalize and publish
			// the exact payload the model submitted. This publishes nothing; the
			// Elm completion authority still decides whether it is consumed.
			if (acceptedCompletionRowBeforeDeferralFilter && !this.pendingCompletionAuthorityRow) {
				this.retainCompletionAuthorityTarget(acceptedCompletionRowBeforeDeferralFilter)
			}

			if (result.messages.length > 0) {
				// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
				// (C9C10CDAP01): track the completion row that is ACTUALLY
				// published, PENDING its C10 commit. The message-layer
				// completion filter above has already removed the row
				// when the BCB (TS-predicate) hold applies, so a row
				// present here survived the filter. The C10 commit seam
				// promotes this row by adding the
				// `isAuthoritativelyCompletedResult` marker.
				//
				// The FINALIZED (non-partial) row is the one to track: the
				// PARTIAL row published at `content_start` is replaced in
				// place by the finalized row (same `ts`), so tracking the
				// finalized row keeps the promotion exact.
				const publishedCompletion = result.messages.find((m) => m.say === "completion_result" && m.partial !== true)
				if (publishedCompletion) {
					this.retainCompletionAuthorityTarget(publishedCompletion)
				} else if (acceptedCompletionRowBeforeDeferralFilter) {
					// ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01-C1-A1
					// (TODC-01-C1-A1, W4): the completion was DEFERRED, so the
					// filter above withheld the FINALIZED row from publication.
					// Retain that EXACT accepted payload as the promotion target
					// so an AUTHORIZED deferred commit finalizes and publishes it
					// in place (same `ts` as the partial placeholder) instead of
					// leaving an accepted completion presented as unfinished.
					// Nothing is published here; the Elm completion authority
					// still decides whether this target is ever consumed.
					this.pendingCompletionAuthorityRow = acceptedCompletionRowBeforeDeferralFilter
				}
				// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1/G):
				// unsuccessful terminal telemetry rides the host's OWN abnormal
				// terminal row (`ask:"api_req_failed"` / `say:"error"`). Stamped
				// BEFORE publication so the persisted row carries it — history
				// restoration then shows the original bytes with no re-resolution.
				this.stampTerminalTelemetryOnAbnormalRows(result.messages, activeSession?.sessionId ?? "")
				this.options.messages.appendAndEmit(result.messages, event)
			}

			if (activeSession) {
				if (result.sessionEnded || result.turnComplete) {
					// Authoritative UI phase at turn end. If the completion tool was used this turn
					// the phase is "completed" (green box + Start New Task); otherwise the agent
					// simply stopped and is waiting for the user ("awaiting_followup"). Error turns
					// are surfaced as the error phase. The webview reads this, not the array tail.
					//
					// EXCEPTION: a turn-complete from a turn that was cancelled (cancelTask set phase
					// "resumable" and aborted) is a straggler. Overwriting it here would clobber
					// "resumable" with "awaiting_followup"/"completed" and the footer would lose the
					// Resume Task button (showing the scroll-arrow default instead), so the cancel-set
					// phase is preserved. Check the phase itself, not just isRunning: when the SDK
					// drains a queued prompt at turn end, the PREVIOUS turn's send promise settles
					// after the new turn already started and its completion bookkeeping flips
					// isRunning back to false mid-turn (see fireAndForgetSend). Keying on isRunning
					// alone made the queued turn's real completion look like this straggler, leaving
					// the phase stuck on "streaming" (endless Thinking).
					// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
					// (PTWCR01C01): the guard must NOT swallow a LEGITIMATE
					// completion attempt that arrives after a BCB hold.
					//
					// The CANCEL path sets `resumable` before aborting, and
					// a straggling turn-complete must not clobber it. The
					// BCB-hold `resumable` has a DIFFERENT cause (the
					// completion is HELD, not the run cancelled) but the
					// SAME phase value. Treating it as a cancel straggler
					// suppressed the whole completion-commit path, so the
					// C10 `task_completion_committed` never happened once
					// the held obligation was consumed and the agent
					// re-issued `submit_and_exit` (CPA-04, CONS-02,
					// CONS-05, CONS-06).
					//
					// The `bcbHoldResumablePublished` flag is set ONLY by the
					// BCB-hold write and cleared by every other phase
					// write, so it can never describe a `resumable` this
					// coordinator did not publish. When it is set, the
					// guard yields to the normal completion path — the
					// held obligation's OWN release path
					// (`reevaluateDeferredCompletionBarrier`) remains the
					// authority that commits `completed`.
					//
					// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
					// / B2PO01: THE STALE-FLAG REPAIR.
					//
					// The paragraph above is TRUE ONLY for phase writes that
					// go THROUGH this coordinator. It is FALSE for the
					// production CANCEL path, which writes the phase
					// DIRECTLY to the `TurnStateTracker`
					// (`SdkController.cancelTask` ->
					// `turnStateTracker.setWithWriter(..., "controller-cancel-task")`).
					// The coordinator is never consulted for that write, so
					// `bcbHoldResumablePublished` survives the cancel and
					// then describes the CANCEL's `resumable` — a phase
					// this coordinator did NOT publish.
					//
					// With the flag stale-true the guard is DISABLED: a
					// late completion BYPASSES the cancellation straggler
					// guard and falls into the normal completion path. It
					// then either re-publishes the BCB hold (re-registering
					// a held obligation the user already cancelled) or, once
					// the hold no longer re-registers, COMMITS `completed`
					// and a C10 `task_completion_committed` for a turn the
					// user explicitly cancelled.
					//
					// THE REPAIR: the "is the committed `resumable` a BCB
					// hold?" fact is read from the AUTHORITATIVE committed
					// WRITER IDENTITY (`getTurnPhaseWriterId`), which the
					// tracker replaces in the SAME mutation as the
					// committed phase. The classification is therefore
					// self-consistent BY CONSTRUCTION: the cancel's write
					// replaces the identity, the guard reactivates, and the
					// cancellation authority is preserved.
					//
					// The private flag remains a NECESSARY conjunct (it
					// records that THIS coordinator published the BCB hold)
					// but is no longer SUFFICIENT on its own. When the
					// `getTurnPhaseWriterId` option is absent the
					// coordinator falls back to the flag alone, so existing
					// harnesses that do not supply the option keep their
					// behaviour.
					const committedWriterId = this.options.getTurnPhaseWriterId?.()
					const committedPhaseIsBcbHold =
						committedWriterId === undefined
							? this.bcbHoldResumablePublished
							: committedWriterId === "session-event-bcb-hold-resumable"
					if (!activeSession.isRunning && this.options.getTurnPhase?.() === "resumable" && !committedPhaseIsBcbHold) {
						Logger.debug("[SdkController] turn-complete straggler after cancel; preserving resumable phase")
					} else if (this.options.messageTranslatorState.wasErrorSeen()) {
						// The turn surfaced a provider error (ask:"api_req_failed" was emitted) —
						// offer error recovery (Retry / Start New Task), not the followup state.
						this.options.setTurnPhase?.("error", undefined, "session-event-turn-complete-error")
						this.bcbHoldResumablePublished = false
					} else if (this.options.messageTranslatorState.wasAttemptCompletionSeen()) {
						// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01: a completion tool
						// was declared but we still need to confirm a terminal response was
						// actually committed. Without this gate, a `done` arriving after a
						// `content_start` for attempt_completion but BEFORE its `content_end`
						// (CRA03) would promote the turn to "completed" with only a partial
						// completion_result as the user-visible terminal content. The
						// translator sets terminalResponseCommittedThisTurn at the completion
						// tool's content_end; if it didn't, refuse the promotion.
						//
						// ACT-CLINEMM-STQ-01-C4 — TERMINAL-EVENT EPILOGUE CONSERVATION.
						// The label lets the accepted controlled non-success branch
						// below skip ONLY the successful-completion-commit body (the
						// C3 eligibility fence) so control still reaches the COMMON
						// terminal-event epilogue of this method (`setRunning(false)`,
						// usage / duration persistence and `postStateToWebview`). The
						// C3 fence used a bare `return`, which also discarded that
						// shared epilogue for the accepted occurrence.
						terminalResponseCommit: if (this.options.messageTranslatorState.wasTerminalResponseCommittedThisTurn()) {
							// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
							// C9 — submit_and_exit_seen capture. Fires when the
							// completion tool's terminal response was committed
							// AND the turn-end path is promoting phase. The
							// host-side capture gate makes this a complete
							// no-op when OFF.
							captureContinuationCardinalityAuthorityRecord({
								stage: "submit_and_exit_seen",
								origin: "pending_prompt_drain",
								sessionId: activeSession.sessionId,
								taskId: this.options.getTask?.()?.taskId,
								// ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-G:
								// mint a coordinator-local submitId for this C9 event.
								// Monotonic, per-coordinator-instance. One C9 -> one submitId.
								submitId: `submit-${activeSession.sessionId}-${++this.nextSubmitEventId}`,
							})
							// ACT-CLINEMM-STQ-01-C3 — COMPLETION-COMMIT ELIGIBILITY (Site A).
							//
							// The runtime's ACCEPTED terminal outcome for this turn is a
							// controlled non-success (the run was abandoned). A committed
							// completion-tool report, the C9 submission observation and an
							// Elm authorization that sees no independent hold do NOT turn
							// an abandoned run into a successful completion. For THIS
							// occurrence: no successful phase write, no C10 commit capture,
							// no authority-marker promotion and no deferred-completion
							// marker (the hold predicates below are never reached, so a
							// non-success occurrence cannot deposit a marker that could
							// later release). The truthful existing `resumable` phase is
							// published instead and the report content stays as
							// non-success history. This predicate can only WITHHOLD a
							// completion commit — genuine success and every incumbent
							// hold are unchanged.
							if (this.acceptedControlledNonSuccessTerminalOutcome()) {
								this.recordCompletionAuthorityProvenance("held", "accepted_non_success_terminal_outcome")
								this.publishInterruptedResumableForAcceptedOutcome(event)
								// ACT-CLINEMM-STQ-01-C4 — withhold ONLY the successful-
								// completion-commit body below; FALL THROUGH to the COMMON
								// terminal-event epilogue of this method so the accepted
								// occurrence still clears running state, persists its
								// duration accounting and publishes its state. This can
								// never grant `completed`: the commit body is skipped and
								// the shared epilogue itself performs no phase write.
								break terminalResponseCommit
							}
							// ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
							// Completion-barrier guard. The completion commit is HELD iff
							// an outstanding autonomous obligation exists for the active
							// (sessionId, taskId). The barrier is conservative: it
							// consults the same predicate as LHOWA01's awaiting_followup
							// deferral (queued prompt + active notify marker). When HELD,
							// a DeferredCompletionBarrier marker is registered so the
							// terminal-idle re-evaluation
							// (reevaluateDeferredCompletionBarrier) can fire the held
							// commit when all obligations resolve. Per the recon
							// (04-background-obligation-map.md §5), only
							// notifyOnCompletion=true obligations are completion-
							// relevant; a notify=false background job (fire-and-forget
							// daemon, dev server, etc.) does NOT block completion.
							//
							// Fail-closed authority for the pending-prompt transport
							// (PPAT01 invariant): when the authority is UNAVAILABLE
							// (`available === false`) we MUST treat it as "do not
							// know, hold completion" — NEVER as "0, allow completion".
							// The completion-barrier must match the established Q5
							// deferral authority exactly; relaxing it here would
							// re-open the same fail-open defect PPAT closed for
							// awaiting_followup (TQCB01 P1 correction).
							const pendingPromptCountRead: PendingPromptCountRead = this.options.getPendingPromptCount?.(
								activeSession.sessionId,
							) ?? {
								available: false,
							}
							const pendingPromptAuthorityUnknown = pendingPromptCountRead.available !== true
							const pendingPromptsKnown =
								pendingPromptCountRead.available === true ? pendingPromptCountRead.count : 0
							const activeNotifyCount =
								this.options.getActiveNotifyCount?.(activeSession.sessionId, this.options.getTask?.()?.taskId) ??
								0
							// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
							// Per-job wake-authority consult on each
							// notify-owned jobId launched by THIS turn.
							// The originator's completion commit is HELD
							// whenever any launched jobId has an
							// outstanding wake authority that is not yet
							// settled, AND is SUPPRESSED (barrier held
							// forever for that jobId) when the wake was
							// delivered (the wake-driven turn owns
							// terminal completion for J).
							//
							// The C10 barrier consults THREE per-job
							// states via BackgroundNotifyCoordinator:
							//
							//   1. `hasActiveNotify(J)` → marker alive
							//      ⇒ wake authority in flight (Path A
							//      will enqueue) ⇒ HOLD until settled.
							//   2. `wasWakeDelivered(J)` → marker gone
							//      AND wake enqueued ⇒ wake-driven turn
							//      owns completion ⇒ SUPPRESS (the
							//      originator MUST NOT commit; the
							//      wake-driven turn will).
							//   3. `isWakeAuthoritySettled(J)` → marker
							//      gone AND wake settled (delivered or
							//      discarded) ⇒ originator may commit.
							//
							// The barrier predicate is OR'd with the
							// existing TQCB01 aggregate. When ANY of
							// the per-job predicates reports "hold" the
							// barrier holds; when the wake was delivered
							// (case 2) the originator's completion is
							// SUPPRESSED entirely (the deferred marker
							// stays forever for that jobId; the
							// wake-driven turn will commit instead).
							const launchedBackgroundJobIds = this.options.messageTranslatorState.getLaunchedBackgroundJobIds()
							let perJobOutstandingNotifyWork = false
							let perJobSuppressOriginatingCompletion = false
							if (launchedBackgroundJobIds.length > 0) {
								for (const jid of launchedBackgroundJobIds) {
									if (this.options.hasActiveNotify?.(jid)) {
										// Case 1: wake authority in flight
										// (Path A will enqueue).
										perJobOutstandingNotifyWork = true
									} else if (
										this.options.wasWakeDispatchRequested?.(jid) === true &&
										this.options.wasWakeDelivered?.(jid) !== true &&
										this.options.wasWakeDispatchFailed?.(jid) !== true
									) {
										// CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED):
										// dispatch REQUESTED, ack pending. HOLD until
										// ack resolves. Load-bearing fix: prior ROUND 2
										// conflated REQUESTED with DELIVERED which would
										// SUPPRESS the originator while wake was still
										// in flight — a lost wake would produce 0
										// completions for J.
										perJobOutstandingNotifyWork = true
									} else if (this.options.wasWakeDelivered?.(jid)) {
										// Case 3: wake-driven turn owns terminal
										// completion for this jobId. SUPPRESS (barrier
										// held forever for this jobId).
										perJobSuppressOriginatingCompletion = true
									}
									// Case 4 (wasWakeDispatchFailed): ALLOW. We do
									// NOT set perJobOutstandingNotifyWork and do NOT
									// set perJobSuppressOriginatingCompletion. The wake
									// is lost; the originator must commit; semantic
									// completion count for J becomes exactly 1.
									//
									// Case 5 (isWakeAuthoritySettled via discard):
									// originator may commit. We do NOT set either
									// flag here — the originating turn has already
									// entered this branch (commitment attempt) and
									// will be ALLOWED if no other predicate holds.
								}
							}
							const outstandingAutonomousWork =
								pendingPromptAuthorityUnknown ||
								pendingPromptsKnown > 0 ||
								activeNotifyCount > 0 ||
								perJobOutstandingNotifyWork
							// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01: extend the
							// C10 completion-commit barrier predicate to include
							// the running task-owned background-job aggregate (the
							// CommandJobManager primitive
							// `hasRunningBackgroundJobForOwner(activeSession.sessionId)`).
							// This closes the live
							// HALT_BACKGROUND_TERMINAL_REENTERS_COMPLETED_TASK
							// defect: the predecessor TQCB01 barrier only
							// consulted notify=true markers, so notify=false
							// (fire-and-forget) jobs did not block completion.
							const ownerStillRunningForC10 =
								this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
							// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01:
							// extend the C10 barrier predicate to include the
							// second conjunct of the BCB01 §0.1 frozen invariant.
							// Even with running_jobs == 0, completion is held
							// if unconsumed_owned_terminal_results > 0 — the
							// agent must observe the terminal facts (notify=true
							// wake OR notify=false observation) before commit.
							const unconsumedOwnedTerminalResultsForC10 =
								this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
							// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-UNRESOLVABLE-TERMINAL-OUTCOME01-CORRECTION01:
							// Mirror the BCB01 §0.1 second-conjunct list check
							// from `reevaluateDeferredCompletionBarrier` at
							// the C10 barrier (handleSessionEvent). When the
							// count and list providers disagree, the IDs
							// list is the authoritative held-set signal.
							const unconsumedOwnedTerminalJobIdsForC10 =
								this.options.getUnconsumedOwnedTerminalJobIds?.(
									activeSession.sessionId,
									this.options.getTask?.()?.taskId,
								) ?? []
							const heldObligationForC10 =
								unconsumedOwnedTerminalResultsForC10 > 0 || unconsumedOwnedTerminalJobIdsForC10.length > 0
							// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2:
							// The HELD CONJUNCT AFTER the host-owned settlement. It is
							// `true` only when the settlement did NOT release every
							// held observation. The incumbent `heldObligationForC10`
							// above is the PRE-settlement value (a source-shape witness
							// anchors on its `const` declaration), so the post-settlement
							// decision uses this separate binding.
							let heldObligationForC10AfterSettlement = heldObligationForC10
							// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
							//
							// THE HOST-OWNED RECONCILIATION AT THE C10 BARRIER
							// (SITE A — the `submit_and_exit` hold site).
							//
							// This site computes `heldObligationForC10` INDEPENDENTLY
							// of `reevaluateDeferredCompletionBarrier` (SITE B),
							// so the host-owned settlement MUST be consulted here
							// too: otherwise the completion is held by an
							// observation obligation that the host can settle
							// without any model involvement, and the run
							// livelocks on the deferred marker.
							//
							// The reconciliation is bound to the CURRENT owner
							// triple and to the held identities read above, so
							// it is idempotent for an unchanged obligation
							// generation. When it settles an obligation, the
							// held set is RE-READ (the settlement released the
							// credit) and the incumbent conjuncts are
							// RE-EVALUATED — no guard is bypassed and no
							// second completion authority is created.
							//
							// SEMANTIC CONTINUATION (contract C): the settlement
							// of a PERMANENTLY UNOBSERVABLE fact carries NO new
							// material information, so it must NOT produce a
							// model request. The barrier simply proceeds to the
							// incumbent completion path.
							const hotsSettledAtC10 =
								this.options.settleOwnedTerminalObservations?.(
									activeSession.sessionId,
									this.options.getTask?.()?.taskId,
									unconsumedOwnedTerminalJobIdsForC10,
								) ?? []
							if (hotsSettledAtC10.length > 0) {
								Logger.warn(
									`[SdkController] host-owned terminal settlement released ${hotsSettledAtC10.length} held observation obligation(s) for session ${activeSession.sessionId} (jobs=${hotsSettledAtC10.join(",")}) at the C10 barrier; re-evaluating the completion gate without a model request`,
								)
								// THE HELD CONJUNCT IS RE-READ. The settlement
								// released the observation credit, so the
								// already-captured `heldObligationForC10` /
								// count are STALE. The incumbent providers are
								// re-read (each exactly once, per the §11
								// invariant) so the barrier's decision reflects
								// the SETTLED state. NO conjunct is bypassed:
								// the running-job, containment-failure and
								// outstanding-autonomous-work conjuncts are
								// untouched, and the Elm completion authority
								// remains the FINAL gate.
								const hotsReReadCount =
									this.options.getUnconsumedOwnedTerminalResultCount?.(activeSession.sessionId) ?? 0
								const hotsReReadIds =
									this.options.getUnconsumedOwnedTerminalJobIds?.(
										activeSession.sessionId,
										this.options.getTask?.()?.taskId,
									) ?? []
								heldObligationForC10AfterSettlement = hotsReReadCount > 0 || hotsReReadIds.length > 0
							}
							const suppressOriginatingCompletion = perJobSuppressOriginatingCompletion
							// ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
							// (CFC10AR01 -- SITE A): the CONTAINMENT conjunct.
							//
							// The four conjuncts above are all OBSERVATION /
							// LIVENESS accounting:
							//   - `ownerStillRunningForC10` is the manager's
							//     ACTIVE-MAP CARDINALITY question, and the
							//     manager removes a job from the active map
							//     on BOTH the clean path and the
							//     containment-failure path;
							//   - `heldObligationForC10AfterSettlement` is the BCB's
							//     UNCONSUMED-TERMINAL-OBSERVATION count,
							//     which drains when the agent OBSERVES the
							//     terminal fact.
							// Neither proves the process group was REAPED.
							//
							// A job whose terminal postcondition was not
							// `gone` is classified `containment_failed`:
							// its process group was NEVER proven gone. That
							// is a SEPARATE fact from observation
							// accounting, and it MUST hold the C10 commit
							// on its own.
							//
							// The classification is OWNER-SCOPED (the SAME
							// shared helper the Q5 path and the deferred
							// C10 path use): only the failures of jobs
							// OWNED BY THE ACTIVE SESSION block, a
							// FOREIGN owner's failure does not, and an
							// UNKNOWN owner fails closed.
							const containmentLedgerDetailA = newContainmentLedgerDetail()
							const unresolvedContainmentFailuresForC10 = this.unresolvedContainmentFailuresForOwner(
								this.options.getBackgroundCommandJobStates?.(),
								this.options.getBackgroundCommandJobOwners?.(),
								activeSession.sessionId,
								containmentLedgerDetailA,
							)

							// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01
							// (CLCR01): capture the EXACT blocking job id set (not
							// just the count) and each blocker's ownership class at the
							// C10 completion-attempt boundary. Reuses the
							// already-evaluated authority inputs — no extra process
							const c10HoldConjuncts = {
								outstandingAutonomousWork: outstandingAutonomousWork,
								ownerStillRunningForC10: ownerStillRunningForC10,
								heldObligationForC10: heldObligationForC10AfterSettlement,
								suppressOriginatingCompletion: suppressOriginatingCompletion,
								unresolvedContainmentFailureCount: unresolvedContainmentFailuresForC10.length,
							} as const
							const c10HoldReason = suppressOriginatingCompletion
								? "suppress_originating_completion"
								: unresolvedContainmentFailuresForC10.length > 0
									? "unresolved_containment_failure"
									: ownerStillRunningForC10
										? "owner_still_running"
										: heldObligationForC10AfterSettlement
											? "held_obligation"
											: outstandingAutonomousWork
												? "outstanding_autonomous_work"
												: "none"
							this.captureIncident({
								stage: "completion_attempt",
								outcome:
									outstandingAutonomousWork ||
									ownerStillRunningForC10 ||
									heldObligationForC10AfterSettlement ||
									suppressOriginatingCompletion ||
									unresolvedContainmentFailuresForC10.length > 0
										? "held"
										: "not_held",
								sessionId: activeSession.sessionId,
								taskId: this.options.getTask?.()?.taskId,
								epoch: this.options.messageTranslatorState.getMinter().epoch,
								activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
								predicates: {
									pendingPromptAuthorityUnknown: pendingPromptAuthorityUnknown,
									pendingPromptsKnown: pendingPromptsKnown,
									activeNotifyCount: activeNotifyCount,
									perJobOutstandingNotifyWork: perJobOutstandingNotifyWork,
									perJobSuppressOriginatingCompletion: perJobSuppressOriginatingCompletion,
									outstandingAutonomousWork: outstandingAutonomousWork,
									ownerStillRunningForC10: ownerStillRunningForC10,
									unconsumedOwnedTerminalResultsForC10: unconsumedOwnedTerminalResultsForC10,
									unconsumedOwnedTerminalJobIdsCount: unconsumedOwnedTerminalJobIdsForC10.length,
									heldObligationForC10: heldObligationForC10AfterSettlement,
									suppressOriginatingCompletion: suppressOriginatingCompletion,
									unresolvedContainmentFailureCount: unresolvedContainmentFailuresForC10.length,
								},
								detail: {
									holdReason: c10HoldReason,
									heldConjuncts: Object.entries(c10HoldConjuncts)
										.filter(([, value]) => value === true || (typeof value === "number" && value > 0))
										.map(([name]) => name)
										.join(","),
								},
							})

							// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01
							// (CLCR01): capture the EXACT blocking job id set (not just
							// the count) and each blocker's ownership class at the C10
							// completion-attempt boundary. Reuses the already-evaluated
							// authority inputs — no extra process signal, no provider
							// call, no protocol field.
							this.captureContainmentLedgerBlockingSet(
								activeSession.sessionId,
								"c10_completion_attempt",
								unresolvedContainmentFailuresForC10,
								containmentLedgerDetailA,
							)

							if (
								outstandingAutonomousWork ||
								ownerStillRunningForC10 ||
								heldObligationForC10AfterSettlement ||
								suppressOriginatingCompletion ||
								unresolvedContainmentFailuresForC10.length > 0
							) {
								// Register the deferred-completion-barrier marker.
								// Same epoch + task + session identity triple as
								// deferredContinuation (BTCONT01). Cleared on commit
								// or on epoch supersession.
								Logger.warn(
									suppressOriginatingCompletion
										? `[SdkController] submit_and_exit suppressed for session ${activeSession.sessionId}: wake-driven turn owns terminal completion for one or more notify-owned jobs launched by this turn (BNCA barrier)`
										: unresolvedContainmentFailuresForC10.length > 0
											? `[SdkController] submit_and_exit requested but active session ${activeSession.sessionId} has an unresolved containment failure (jobs=${unresolvedContainmentFailuresForC10.join(",")}); holding completion (CFC10AR01 barrier)`
											: `[SdkController] submit_and_exit requested but active session ${activeSession.sessionId} has outstanding autonomous work (pendingPrompts=${pendingPromptsKnown}, activeNotify=${activeNotifyCount}); holding completion (TQCB01 barrier)`,
								)
								// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01-CORRECTION01-ELIGIBILITY-AND-IDENTITY:
								// Preserve the existing marker's `reason` field
								// across BCB re-registrations ONLY when the
								// previous marker's identity triple (sessionId,
								// taskId, epoch) matches the current obligation
								// (P0 #2 — identity discipline). A new obligation
								// (epoch bump + new held set) does NOT inherit
								// the previous verdict — the bounded guard's
								// `sameObligationAlreadyObservationUnavailable`
								// check must evaluate against the SAME obligation,
								// not "any previous marker".
								const _bcbCurrentSessionId = activeSession.sessionId
								const _bcbCurrentTaskId = this.options.getTask?.()?.taskId
								const _bcbCurrentEpoch = this.options.messageTranslatorState.getMinter().epoch
								const _bcbPreviousMarker = this.deferredCompletionBarrier
								const _bcbSameIdentity =
									_bcbPreviousMarker !== undefined &&
									_bcbPreviousMarker.sessionId === _bcbCurrentSessionId &&
									_bcbPreviousMarker.taskId === _bcbCurrentTaskId &&
									_bcbPreviousMarker.epoch === _bcbCurrentEpoch
								const preservedReason = _bcbSameIdentity ? _bcbPreviousMarker.reason : undefined
								this.recordCompletionAuthorityProvenance("held", preservedReason ?? "bcb_hold")
								this.deferredCompletionBarrier = {
									sessionId: _bcbCurrentSessionId,
									taskId: _bcbCurrentTaskId,
									epoch: _bcbCurrentEpoch,
									deferredAt: Date.now(),
									...(preservedReason ? { reason: preservedReason } : {}),
									// ACT-CLINEMM-VCC-03I-R: THE HOLD BOUNDARY OWNS THE
									// PROMOTION TARGET. The held completion's exact accepted
									// payload is associated with the identity-fenced barrier
									// that defers it, so its lifetime is the barrier's
									// lifetime: it survives the continuation turn the marker
									// legitimately spans and is discarded with the marker.
									// A previous marker's candidate is inherited ONLY when its
									// identity triple matches this obligation.
									...this.heldCompletionAuthorityRowField(
										_bcbSameIdentity ? _bcbPreviousMarker.completionAuthorityRow : undefined,
									),
								}

								// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
								// The BCB REGISTRATION boundary. Capture the
								// session/task/epoch identity the marker was
								// registered under, the reason it was
								// registered, and the phase writer that owns
								// the resulting `resumable` publication.
								//
								// The identity triple below is the EXACT triple
								// written into the production marker — the
								// diagnostic `barrierId` is separate and never
								// enters this marker.
								this.captureIncident({
									stage: "barrier_registration",
									outcome: "registered",
									sessionId: _bcbCurrentSessionId,
									taskId: _bcbCurrentTaskId,
									epoch: _bcbCurrentEpoch,
									markerIdentity: {
										sessionId: _bcbCurrentSessionId,
										taskId: _bcbCurrentTaskId,
										epoch: _bcbCurrentEpoch,
									},
									activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
									predicates: {
										holdReason: c10HoldReason,
										outstandingAutonomousWork: outstandingAutonomousWork,
										ownerStillRunningForC10: ownerStillRunningForC10,
										heldObligationForC10: heldObligationForC10AfterSettlement,
										suppressOriginatingCompletion: suppressOriginatingCompletion,
										unresolvedContainmentFailureCount: unresolvedContainmentFailuresForC10.length,
										sameIdentityAsPreviousMarker: _bcbSameIdentity,
									},
									phaseWriter: "session-event-bcb-hold-resumable",
									phase: "resumable",
									detail: {
										holdReason: c10HoldReason,
										preservedPreviousReason: preservedReason ?? "none",
										unconsumedOwnedTerminalResultsForC10: unconsumedOwnedTerminalResultsForC10,
										unconsumedOwnedTerminalJobIdsCount: unconsumedOwnedTerminalJobIdsForC10.length,
									},
								})
								// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
								// (PTWCR01C01 -- B1: the BCB-HOLD TERMINAL-PHASE
								// CONVERGENCE).
								//
								// The BCB hold path used to register the deferred-
								// completion-barrier marker and then CONTINUE
								// WITHOUT publishing ANY phase. The host phase
								// therefore stayed at its last ACTIVE value
								// (`streaming`, written by `task-start-init-task`),
								// so the webview rendered `Working` + `Cancel` for a
								// runtime that was already `aborted` with zero model
								// streaming and zero pending tools -- the LIVE
								// false-Working defect (session `1792958891945_k2wrd`,
								// epoch 12).
								//
								// WHY `resumable`:
								//   - It is the EXISTING, established production
								//     affordance for "the run was abandoned before it
								//     produced a terminal response, so Resume is the
								//     honest next action". The containment-failure
								//     hold publishes the same phase
								//     (`session-event-turn-complete-containment-failed-resumable`),
								//     as does the cancel path
								//     (`task-control-cancel-no-active-session`).
								//   - NO new phase is introduced; the webview button
								//     map `resumable -> BUTTON_CONFIGS.resume_task`
								//     and the Elm TaskHeader projection already know it.
								//   - NO `completed` is fabricated. The Elm
								//     completion authority is NOT consulted here and
								//     the C10 `task_completion_committed` record is NOT
								//     emitted: the barrier's own release path
								//     (`reevaluateDeferredCompletionBarrier`) remains the
								//     ONLY writer of a terminal phase for the held
								//     obligation.
								//   - The BCB HOLD itself, the Elm authority, the
								//     containment guards and the epoch identity triple
								//     are all UNTOUCHED.
								//
								// WHY IT IS SAFE TO PUBLISH HERE:
								//   This block is reached ONLY when the completion is
								//   HELD, i.e. the run genuinely did NOT produce a
								//   terminal response the user can rely on. Leaving the
								//   phase at `streaming` is the false-Working claim;
								//   `resumable` is the truthful non-running claim. The
								//   write is IDEMPOTENT with respect to the barrier
								//   lifetime: a later
								//   `reevaluateDeferredCompletionBarrier` that AUTHORIZEs
								//   the held completion overwrites this with `completed`
								//   (the release path owns the terminal transition), and
								//   an epoch supersession replaces the task wholesale.
								//
								// B1 MUST NOT OVERRIDE A TYPED BLOCKED VERDICT. When the
								// host has already published a typed blocked outcome for THIS
								// same obligation (the `observation_unavailable` reason), the
								// blocked path owns the terminal phase (`error`, written by
								// the `session-event-bcb-blocked-observation-unavailable`
								// writer) and the BCB re-registration does NOT re-publish it
								// (the bounded `sameObligationAlreadyObservationUnavailable`
								// guard short-circuits the second write). Publishing `resumable`
								// here would CLOBBER that typed `error` verdict with a phase
								// that says "the run was abandoned" — which is a DIFFERENT and
								// LESS specific claim than "the model could not observe the
								// held results".
								//
								// The `preservedReason` computed at the marker registration is
								// exactly this discriminator: it is carried over ONLY when the
								// previous marker had the SAME identity triple (sessionId /
								// taskId / epoch), i.e. the SAME obligation.
								if (preservedReason !== "observation_unavailable") {
									this.bcbHoldResumablePublished = true
									// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
									// The BCB-HOLD PHASE PUBLICATION. This is the
									// phase write that leaves the task in the
									// "Paused" state the operator sees. The
									// writer identity is captured so "who last
									// wrote the task phase" is answerable.
									this.captureIncident({
										stage: "barrier_registration",
										outcome: "held_phase_published",
										sessionId: activeSession.sessionId,
										taskId: this.options.getTask?.()?.taskId,
										epoch: this.options.messageTranslatorState.getMinter().epoch,
										markerIdentity: {
											sessionId: _bcbCurrentSessionId,
											taskId: _bcbCurrentTaskId,
											epoch: _bcbCurrentEpoch,
										},
										activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
										phaseWriter: "session-event-bcb-hold-resumable",
										phase: "resumable",
										predicates: {
											holdReason: c10HoldReason,
										},
										detail: {
											holdReason: c10HoldReason,
										},
									})
									// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01
									// (AICE01): preserve the resulting PHASE
									// AUTHORITY in the automatic incident. The
									// phase is what the user actually sees
									// ("Paused"), so it is part of the
									// incident's human-readable summary.
									this.captureAutomaticIncident({
										stage: "held_phase_published",
										outcome: "held_phase_published",
										sessionId: activeSession.sessionId,
										taskId: this.options.getTask?.()?.taskId,
										epoch: this.options.messageTranslatorState.getMinter().epoch,
										barrierId: this.currentBarrierId(
											activeSession.sessionId,
											this.options.getTask?.()?.taskId,
											this.options.messageTranslatorState.getMinter().epoch,
										),
										phase: "resumable",
										detail: {
											holdReason: c10HoldReason,
											phaseWriter: "session-event-bcb-hold-resumable",
										},
									})
									this.options.setTurnPhase?.(
										"resumable",
										undefined,
										"session-event-bcb-hold-resumable",
										undefined,
										c10HoldReason,
									)
								}
								// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-REARM01:
								// Clear the completion-continuation-dedupe marker
								// so this very trigger call (the FIRST trigger of
								// the freshly-registered marker lifecycle) can fire
								// K+1. The previous implementation kept the dedupe
								// pinned from the previous run's epoch-scoped key,
								// which caused K's own submit_and_exit to suppress
								// the successor (LIVE defect).
								// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01-CORRECTION01-STALL-LIFETIME:
								// REARM ownership only at this lifetime boundary. A fresh
								// BCB registration may legitimately need a new continuation,
								// so the dedupe marker is attempt-scoped and cleared here.
								//
								// DO NOT clear STALL ownership here. STALL is
								// causal-state-scoped, not attempt-scoped — it must survive
								// a new submit_and_exit / BCB re-registration because the
								// held set is unchanged in the LIVE defect. The predecessor
								// STALLED-REARM-LOOP01 fix cleared the STALL fingerprint AND
								// the canonical held-set snapshot at this same boundary,
								// which (when paired with the REARM clear) defeated the
								// superset-aware discriminator: `priorSortedHeld === undefined`
								// cannot classify same/superset as stalled, so the next
								// attempt always looked like a first observation. Future
								// refactors MUST keep these lifetimes separate.
								this.lastCompletionContinuationSessionEpoch = undefined
								// STALL authority (lastCompletionContinuationControlFingerprint
								// + lastCompletionContinuationHeldSetSorted) is NOT cleared —
								// see lifetime boundary comment above. The legitimate
								// STALL-clear sites are:
								//   - causal progress (contraction / membership shift) in
								//     enqueueCompletionContinuationIfHeld
								//   - task replacement (new coordinator instance)
								//   - session replacement (new coordinator instance)
								//   - true controller/task teardown
								//   - explicit test reset (clearCompletionContinuationSentForTesting)
								// A submit_and_exit re-call, a new BCB registration, a new
								// pending prompt, a new runId, a new timestamp, and a new
								// epoch are NOT causal progress and must NOT clear STALL authority.
								// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
								// Bounded finalization-authority trigger (see
								// `enqueueCompletionContinuationIfHeld` docstring).
								// Fire AT MOST ONCE per (sessionId, epoch) when the
								// BCB01 §0.1 second conjunct is the hold cause.
								// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
								// Bounded host correlation guard. When the live
								// resumed-turn tool registry does NOT include `command_status`
								// (the observation mechanism the coalesced continuation prompt
								// instructs the model to call), the coalesced continuation is
								// useless — handing the model a prompt it cannot act on
								// produces a bounded loop. The host publishes a SINGLE typed
								// blocked outcome (`reason: "observation_unavailable"`) and
								// stops re-firing the coalesced continuation until the
								// capability is restored. The per-job wake path is unaffected.
								// CORRECTION01 eligibility-predicate inversion (P0 #1):
								// The bounded host correlation guard must NOT publish
								// a blocked outcome outside the eligibility branch.
								// `canObserveHeldResults` is consulted ONLY inside
								// the eligibility branch (held terminal observation
								// exists AND not suppressed). A non-held BCB block
								// (e.g. `outstandingAutonomousWork === true` from
								// pending prompts only) does NOT enter the
								// eligibility branch and the guard does NOT publish
								// `observation_unavailable` for it. The marker is
								// registered by the BCB block above, but its
								// `reason` field stays undefined (the CORRECTION01
								// identity discipline does not stamp a verdict for
								// a non-held BCB block).
								//
								// `liveTools === undefined` (capability unknown) is
								// a distinct branch: the host does NOT publish
								// `observation_unavailable` either (that would be a
								// false positive); the existing
								// `enqueueCompletionContinuationIfHeld` path runs
								// and the downstream
								// `buildSdkControllerEnqueueCompletionContinuation`
								// returns `rejected` for `liveTools === undefined`.
								const eligibleForCoalescedContinuation =
									unconsumedOwnedTerminalResultsForC10 > 0 && !suppressOriginatingCompletion
								if (eligibleForCoalescedContinuation) {
									const liveToolNames = this.options.liveTools?.() ?? undefined
									const canObserveHeldResults =
										liveToolNames !== undefined ? liveToolNames.includes("command_status") : null
									// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01
									// (HCE-04 / OOA-01) -- W1: IRRECOVERABLE OBSERVATION
									// AUTHORITY.
									//
									// The capability check above answers "CAN the model
									// observe the held results?" It does NOT answer "CAN
									// the held results EVER be observed?".
									//
									// A job that terminalized with an UNPROVEN containment
									// postcondition (`alive` / `eperm` / `unknown`, or no
									// PGID) NEVER produced a
									// `command_job_terminal_committed` event, so it will
									// NEVER have a compact receipt. Once the manager's
									// bounded FIFO reclaims its heavy backing, EVERY
									// `command_status` for it returns `observation_unavailable`
									// FOREVER.
									//
									// THE PRE-W1 DEFECT. When the model DOES have
									// `command_status` (`canObserveHeldResults === true`),
									// the host fell through to the `else` branch and enqueued
									// ANOTHER continuation prompt instructing the model to
									// observe the held results -- a fact that can never be
									// observed. The termination of the run therefore
									// depended on the MODEL's behavior (it would have to
									// voluntarily stop re-issuing `command_status`), and each
									// retry was an autonomous provider request against an
									// unchanged, irrecoverable condition.
									//
									// THE REPAIR. The host consults the BCB's job-specific
									// terminal dispositions -- the SAME authority that
									// produced the `observation_unavailable` ground -- and
									// publishes an EXPLICIT failed/blocked quiescence instead
									// of enqueueing another prompt.
									//
									// CONSERVATION. This is NOT a release: the dispositions
									// are NOT consumed, the unresolved containment evidence
									// stays conserved, the completion barrier stays HELD
									// (successful runtime completion remains impossible), and
									// explicit operator recovery remains available.
									const irrecoverableOwnedJobIds =
										this.options.getIrrecoverableOwnedTerminalJobIds?.(
											activeSession.sessionId,
											this.options.getTask?.()?.taskId,
										) ?? []
									// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
									// (HOTS-01-C01) — C2 REPAIR: the UNRECOVERABLE
									// SETTLED observations.
									//
									// A terminal fact the host-owned settlement released
									// because it could NEVER be delivered (the
									// `capacity_refused` branch with no capacity-drop
									// receipt) is gone for good: no `command_status`
									// can return it. The held obligation is already
									// released, so the held-obligation conjunct does
									// NOT hold the commit — WITHOUT this read the run
									// would complete SUCCESSFULLY while the owner's
									// terminal fact was permanently unrecoverable.
									//
									// The read does NOT consume anything: the per-job
									// verdict stays retained and explicit operator
									// recovery remains available.
									const unrecoverableSettledOwnedJobIds =
										this.options.getUnrecoverableSettledOwnedTerminalJobIds?.(
											activeSession.sessionId,
											this.options.getTask?.()?.taskId,
										) ?? []
									const hasIrrecoverableOwnedObservation =
										irrecoverableOwnedJobIds.length > 0 || unrecoverableSettledOwnedJobIds.length > 0
									const sameObligationAlreadyObservationUnavailable =
										this.deferredCompletionBarrier?.reason === "observation_unavailable"
									// ACT-CLINEMM-BCB-CAPTURE01 (eligibility-taken branch):
									// capture the evaluated liveTools() result + the
									// sameObligationAlreadyObservationUnavailable guard at the
									// SAME boundary the production predicates consult. The
									// record reuses already-evaluated production locals —
									// it does NOT call liveTools() a second time. The
									// writerId, requestedPhase, and committedPhase are
									// captured locally and stamped at the END of the BCB
									// block (in `if (canObserveHeldResults === false)` /
									// `else`) so a single record per cycle reports the
									// actual final writer + phase transitions.
									let bcbCapturedWriterId: BcbObservationUnavailableWriterId =
										"session-event-bcb-eligible-no-bcb-writer"
									let bcbCapturedRequestedPhase: TurnPhase | undefined
									let bcbCapturedCommittedPhase: TurnPhase | undefined
									// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01
									// (HCE-04 / OOA-01) -- W1: the blocked quiescence is
									// published when EITHER the model has no observation
									// mechanism (the pre-existing bounded-correlation guard)
									// OR an owned held observation is IRRECOVERABLE (the W1
									// guard). In the latter case the model CAN call
									// `command_status`, but the fact can NEVER be observed, so
									// the run must reach explicit quiescence instead of being
									// driven into another autonomous inference request.
									if (canObserveHeldResults === false || hasIrrecoverableOwnedObservation) {
										// Bounded correlation: the model has no observation
										// mechanism. Publish a SINGLE typed blocked
										// outcome and skip the enqueue. The marker is
										// held with reason stamped. The next cycle (if
										// it has the same identity + different capability)
										// is allowed to retry.
										// ACT-CLINEMM-BCB-CAPTURE01: stamp the actual
										// BCB-writer identity + requested phase. The
										// committed phase is stamped after the setTurnPhase
										// effect runs below.
										bcbCapturedWriterId = "session-event-bcb-blocked-observation-unavailable"
										bcbCapturedRequestedPhase = "error"
										const capturedSessionId = activeSession.sessionId
										const capturedTaskId = this.options.getTask?.()?.taskId
										const capturedEnqueueEpoch = this.options.messageTranslatorState.getMinter().epoch
										const capturedSuccessorAdmissionGeneration = this.bcbSuccessorAdmissionGeneration
										if (!sameObligationAlreadyObservationUnavailable) {
											this.applyBlockedCompletionContinuationOutcome(
												{
													sessionId: capturedSessionId,
													taskId: capturedTaskId,
													enqueueEpoch: capturedEnqueueEpoch,
													successorAdmissionGeneration: capturedSuccessorAdmissionGeneration,
												},
												{
													kind: "fail_closed" as const,
													failureReason: "observation_unavailable" as const,
												},
											)
											// ACT-CLINEMM-P0-POST-TURN-BLOCKED-PRESENTATION-CONVERGENCE01
											// (PTBPC01): the BCB has authoritatively stamped
											// the `observation_unavailable` blocked verdict.
											// The host's `currentLegacyPhase` was a SCAR (e.g.
											// `streaming` from `task-start-init-task`); the Elm
											// TaskHeader R2.5 rule (`error` host authority)
											// trusts the host's `error` write over an UNBOUND
											// canonical shadow. This is the bounded
											// host-phase/publication transition that closes
											// the LIVE specimen's `Working` SCAR without
											// fabricating completion. The next
											// `reevaluateDeferredCompletionBarrier` (or
											// epoch-supersession clearing the marker) will
											// overwrite this write when the BCB clears.
											this.options.setTurnPhase?.(
												"error",
												undefined,
												"session-event-bcb-blocked-observation-unavailable",
											)
											this.bcbHoldResumablePublished = false
											// ACT-CLINEMM-BCB-CAPTURE01: stamp the
											// committed phase after the setTurnPhase effect.
											bcbCapturedCommittedPhase = "error"
										}
									} else {
										// canObserveHeldResults === true OR === null (capability unknown).
										// The original code enqueued in both cases (the null case
										// is the "honest capability unknown" host; the downstream
										// SdkController rejects undefined liveTools at L923-930
										// so an honest unknown falls through to `rejected`).
										// The CORRECTION01 bounded guard only fires when capability is
										// PROVEN unavailable (canObserveHeldResults === false).
										// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01:
										// capture sessionId/taskId at fire time so the
										// `.then` mapping can validate the resolution is
										// still current (C4 adversarial guard against a
										// task replacement between fire and resolution).
										//
										// ACT-CLINEMM-P0-HOST-BLOCKED-OUTCOME-PUBLICATION01-CORRECTION01-CONSUMER-AND-EPOCH:
										// ALSO capture the enqueue's epoch. The marker
										// registered on the prior line (BCB block) and
										// the enqueue fired here share the SAME
										// `getMinter().epoch` value (the BCB registration
										// reads the minter, the enqueue reads it again -
										// no `nextMessageId()` happens between them, so
										// the epoch is the same). The captured
										// `enqueueEpoch` is the obligation's identity;
										// the helper refuses to stamp a marker whose
										// epoch differs.
										const capturedSessionId = activeSession.sessionId
										const capturedTaskId = this.options.getTask?.()?.taskId
										const capturedEnqueueEpoch = this.options.messageTranslatorState.getMinter().epoch
										const capturedSuccessorAdmissionGeneration = this.bcbSuccessorAdmissionGeneration
										void this.enqueueCompletionContinuationIfHeld(
											capturedSessionId,
											unconsumedOwnedTerminalResultsForC10,
											capturedTaskId,
										)
											.then((outcome) => {
												if (outcome.kind === "delivered") {
													Logger.warn(
														`[SdkController] completion continuation turn enqueued for session=${capturedSessionId} heldJobIds=${outcome.heldJobIds.length} (epoch=${outcome.continuationSessionEpoch})`,
													)
												}
												// Publish a typed host-owned reason
												// for the blocked outcomes (C5/C6/C7).
												// No-op for non-blocked outcomes.
												//
												// CORRECTION01: pass the captured
												// enqueue epoch so the helper binds
												// the publication to a marker of the
												// same epoch.
												this.applyBlockedCompletionContinuationOutcome(
													{
														sessionId: capturedSessionId,
														taskId: capturedTaskId,
														enqueueEpoch: capturedEnqueueEpoch,
														successorAdmissionGeneration: capturedSuccessorAdmissionGeneration,
													},
													outcome,
												)
											})
											.catch((error) => {
												Logger.warn(
													`[SdkController] completion continuation enqueue failed: ${
														error instanceof Error ? error.message : String(error)
													}`,
												)
											})
									}
									// ACT-CLINEMM-BCB-CAPTURE01: fire a single record per
									// BCB cycle, stamping the actual final writerId +
									// requested phase + committed phase at the end of the
									// BCB decision block. The record reuses already-
									// evaluated production locals — no extra liveTools()
									// invocation. The capture is a complete no-op when
									// the diagnostic is disabled.
									if (isBcbObservationUnavailableCaptureEnabled()) {
										recordBcbObservationUnavailableCapture({
											sessionId: activeSession.sessionId,
											taskId: this.options.getTask?.()?.taskId,
											epoch: this.options.messageTranslatorState.getMinter().epoch,
											eligibleForCoalescedContinuation: true,
											unconsumedOwnedTerminalResultsForC10,
											ownedTerminalJobIdsForC10: unconsumedOwnedTerminalJobIdsForC10,
											outstandingAutonomousWork,
											ownerStillRunningForC10,
											heldObligationForC10: heldObligationForC10AfterSettlement,
											suppressOriginatingCompletion,
											liveToolsAvailable: liveToolNames !== undefined,
											liveToolsIncludesCommandStatus: liveToolNames?.includes("command_status") ?? false,
											liveToolsCount: liveToolNames?.length ?? 0,
											liveToolsValue: liveToolNames,
											canObserveHeldResults,
											sameObligationAlreadyObservationUnavailable,
											writerId: bcbCapturedWriterId,
											requestedPhase: bcbCapturedRequestedPhase,
											committedPhase: bcbCapturedCommittedPhase,
										})
									}
								}
							} else {
								// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 +
								// ACT-CLINEMM-COMPLETION-AUTHORITY-CCARD-COMMIT-STAGE-BOUNDARY-MISBOUND-REPAIR01:
								// C10 — task_completion_committed capture. Fires
								// at the actual completion commit seam (the
								// canonical phase transition). One record per
								// user-visible COMPLETED. The host-side capture
								// gate makes this a complete no-op when OFF.
								//
								// REPAIR: the capture now fires AFTER the Elm
								// authority gate AND AFTER the
								// `setTurnPhase("completed", …)` effect. The
								// previous (pre-fix) ordering emitted the record
								// BEFORE the gate, which meant a HOLD decision
								// still produced a "committed" shadow transition
								// (see HALT_CCARD_COMMIT_STAGE_MISBOUND, commit
								// `5f9330c55` LIVE dump). The factual contract for
								// the move is "successful traversal of the
								// production completion-effect seam", not "the
								// call-site ran".
								if (!(await this.checkElmCompletionAuthority("session-event-turn-complete-completed"))) {
									// ACT-CLINEMM-COMPLETION-AUTHORITY-POST-RUN-REEVALUATION01:
									// Elm authority HOLD or FAILURE returns false from
									// checkElmCompletionAuthority. Register the
									// deferred-completion-barrier marker with the SAME
									// (sessionId, taskId, epoch) triple the existing TS-
									// predicate branch uses. This is the liveness repair
									// the LIVE RED identified: previously the marker was
									// only set on TS-predicate holds, so an Elm HOLD
									// (e.g. active_run) that became releasable on
									// agent_turn_done had no marker to reevaluate. The
									// marker is identical to the existing one (epoch-bound,
									// one outstanding per identity), so the existing
									// reevaluateDeferredCompletionBarrier() path - already
									// wired through SdkController - transparently extends
									// to Elm holds. Reuses the existing path per ACT §7 OPTION 1.
									this.recordCompletionAuthorityProvenance("held", "elm_authority_hold")
									this.deferredCompletionBarrier = {
										sessionId: activeSession.sessionId,
										taskId: this.options.getTask?.()?.taskId,
										epoch: this.options.messageTranslatorState.getMinter().epoch,
										deferredAt: Date.now(),
										// ACT-CLINEMM-VCC-03I-R: the held completion's exact
										// accepted payload is owned by the barrier that
										// defers it (same identity triple; inherited only
										// when the previous marker matches).
										...this.heldCompletionAuthorityRowField(
											this.deferredCompletionBarrier?.completionAuthorityRow,
										),
									}
									// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
									// (C9C10CDAP01): the completion commit was NOT
									// authorized. The completion row was
									// already published at the completion
									// tool's `content_end` — WITHOUT the
									// `isAuthoritativelyCompletedResult`
									// marker — so the webview is NOT
									// presenting it as authoritative
									// completion while the task phase
									// stays `streaming`. NOTHING to do
									// here: the row keeps its summary text
									// and carries no false "Completed"
									// badge. The authority marker is
									// published by the C10 COMMIT itself
									// (the `promoteCompletionAuthorityMarker`
									// seam), so a deferred re-evaluation
									// that later AUTHORIZEs promotes the
									// SAME row.
									return
								}
								// ACT-CLINEMM-P0-CONTAINMENT-FAILURE-C10-AUTHORITY-REPAIR01
								// (CFC10AR01 -- R4): the FINAL-ADMISSION containment
								// revalidation on the IMMEDIATE commit boundary.
								//
								// `checkElmCompletionAuthority` AWAITS the
								// Elm-authority flush before it reads the Elm
								// decision. A containment failure published
								// DURING that await is invisible to the
								// earlier barrier read. Re-read the SAME
								// owner-scoped classifier at the actual commit
								// boundary; if a failure is known NOW, the
								// commit is not admissible. NO second Elm
								// consult is performed — only the already-wired
								// per-job projection maps are re-read.
								//
								// On a hit the deferred-completion-barrier marker
								// is registered (exactly like the Elm-HOLD
								// branch above), so a later re-evaluation can
								// release the completion if the containment
								// failure is ever resolved. NO `completed` phase
								// write, NO `task_completion_committed` capture
								// and NO authoritative marker promotion occur.
								const unresolvedContainmentFailuresAtCommit = this.unresolvedContainmentFailuresAtCommitBoundary(
									activeSession.sessionId,
								)
								// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
								// (HOTS-01-C01) — C2 REPAIR: the commit-boundary
								// revalidation of the UNRECOVERABLE SETTLED observations.
								//
								// A terminal fact the host-owned settlement released
								// because it could NEVER be delivered (the
								// `capacity_refused` branch with no capacity-drop
								// receipt) is gone for good. The held obligation is
								// already released, so the held-obligation conjunct
								// does NOT hold the commit — WITHOUT this revalidation
								// the run would complete SUCCESSFULLY while the
								// owner's terminal fact was permanently
								// unrecoverable.
								const unrecoverableSettledAtCommit = this.unrecoverableSettledObservationsAtCommitBoundary(
									activeSession.sessionId,
								)
								if (unrecoverableSettledAtCommit.length > 0) {
									Logger.warn(
										`[SdkController] Elm completion-authority authorized the C10 commit for session ${activeSession.sessionId} but an unrecoverable settled observation is known at the commit boundary (jobs=${unrecoverableSettledAtCommit.join(",")}); holding the completion (HOTS-01-C01 revalidation)`,
									)
									this.recordCompletionAuthorityProvenance(
										"held",
										"unrecoverable_settled_observation_at_commit",
									)
									this.deferredCompletionBarrier = {
										sessionId: activeSession.sessionId,
										taskId: this.options.getTask?.()?.taskId,
										epoch: this.options.messageTranslatorState.getMinter().epoch,
										deferredAt: Date.now(),
										// ACT-CLINEMM-VCC-03I-R: the held completion's exact
										// accepted payload is owned by the barrier that
										// defers it.
										...this.heldCompletionAuthorityRowField(
											this.deferredCompletionBarrier?.completionAuthorityRow,
										),
									}
									return
								}
								if (unresolvedContainmentFailuresAtCommit.length > 0) {
									Logger.warn(
										`[SdkController] Elm completion-authority authorized the C10 commit for session ${activeSession.sessionId} but an unresolved containment failure is known at the commit boundary (jobs=${unresolvedContainmentFailuresAtCommit.join(",")}); holding the completion (CFC10AR01 revalidation)`,
									)
									this.recordCompletionAuthorityProvenance("held", "containment_failure_at_commit")
									this.deferredCompletionBarrier = {
										sessionId: activeSession.sessionId,
										taskId: this.options.getTask?.()?.taskId,
										epoch: this.options.messageTranslatorState.getMinter().epoch,
										deferredAt: Date.now(),
										// ACT-CLINEMM-VCC-03I-R: the held completion's exact
										// accepted payload is owned by the barrier that
										// defers it.
										...this.heldCompletionAuthorityRowField(
											this.deferredCompletionBarrier?.completionAuthorityRow,
										),
									}
									return
								}
								recordLifecycleTransitionTrace(
									lifecycleTransitionTraceRecord(
										this.lifecycleTraceContext(),
										"effect_requested",
										"completed_phase_requested",
										"SdkSessionEventCoordinator.handleSessionEvent",
										"A-04",
									),
								)
								// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
								// The DIRECT (Site A) completion commit — the
								// authoritative end of the barrier lifecycle
								// when no deferral was involved.
								this.captureIncident({
									stage: "completion_authority",
									outcome: "committed",
									sessionId: activeSession.sessionId,
									taskId: this.options.getTask?.()?.taskId,
									epoch: this.options.messageTranslatorState.getMinter().epoch,
									activeIdentity: this.activeIncidentIdentity(activeSession.sessionId),
									phaseWriter: "session-event-turn-complete-completed",
									phase: "completed",
								})
								this.options.setTurnPhase?.("completed", undefined, "session-event-turn-complete-completed")
								this.bcbHoldResumablePublished = false
								recordLifecycleTransitionTrace(
									lifecycleTransitionTraceRecord(
										this.lifecycleTraceContext(),
										"phase_commit_observed",
										"completed_phase_committed",
										"SdkSessionEventCoordinator.handleSessionEvent",
										"A-04",
									),
								)

								// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
								// (C9C10CDAP01): the C10 COMMIT happened —
								// publish the completion authority NOW.
								// The temporal invariant ("an authoritative
								// completion is never PUBLISHED before
								// its C10 commit") is established here,
								// at the commit, rather than
								// retrospectively at publication time.
								this.promoteCompletionAuthorityMarker(event)
								captureContinuationCardinalityAuthorityRecord({
									stage: "task_completion_committed",
									origin: "pending_prompt_drain",
									sessionId: activeSession.sessionId,
									taskId: this.options.getTask?.()?.taskId,
									// ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-H:
									// mint a coordinator-local completionId for this C10 event.
									// Monotonic, per-coordinator-instance. One C10 -> one completionId.
									completionId: `completion-${activeSession.sessionId}-${++this.nextCompletionCommitEventId}`,
								})
							}
						} else {
							// ACT-CLINEMM-COMPLETION-PROTOCOL-LIVENESS01-CORRECTION01:
							// symmetric to the CPL01 "done-without-completion" liveness
							// case. The completion tool's `content_start` was observed
							// (so `attemptCompletionSeen === true`) but its `content_end`
							// never arrived (or arrived without a recognized terminal
							// result), and the agent-run termination fired
							// `finishRun("completed")` — either via the
							// session-termination fallback at
							// `sdk/packages/agents/src/agent-runtime.ts:1313-1336` after
							// the completion-reminder loop exhausted, or via an external
							// termination that arrived between `content_start` and
							// `content_end` (race / canceled / malformed stream). The
							// runtime has no runnable successor: no completion-tool
							// content_end to deliver, no retry scheduled, no completion
							// continuation loop, no pending prompt. The only truthful
							// projection is the same user-owned incomplete yield as CPL01:
							// `awaiting_followup`. The completion CONTENT authority
							// contract is UNCHANGED — no `completion_result` row is
							// synthesized (the partial `completion_result` row that
							// `content_start` emitted remains partial, with `partial:
							// true`).
							//
							// Distinction from the original CRA03 straggler guard: the
							// CRA03 reasoning (left runtime-owned "streaming") was about
							// the IN-PROGRESS case, before `done` — the model could still
							// iterate to deliver a proper `content_end`. Once `done` has
							// fired, the run is over: there is no in-progress work to
							// keep runtime-owned.
							Logger.warn(
								"[SdkController] attempt_completion declared but no terminal response committed; yielding turn as awaiting_followup (liveness)",
							)
							this.options.setTurnPhase?.(
								"awaiting_followup",
								undefined,
								"session-event-turn-complete-awaiting-followup-liveness",
							)
							this.bcbHoldResumablePublished = false
						}
					} else {
						// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01: the
						// completion CONTENT authority contract — a `completion_result`
						// (or `plan_completion_result`) row may ONLY be synthesized from
						// a committed terminal response. Without that authority the
						// user-visible terminal content is whatever intermediate
						// debugging row was last — the LIVE screenshot witness. The
						// translator does NOT fall back to the last assistant
						// text/reasoning or stranded partial: the `done` handler at
						// `apps/vscode/src/sdk/message-translator.ts:1921-1930`
						// explicitly does not synthesize a `completion_result` from
						// prior text. The CRA02-empty case (no assistant content
						// committed this turn) leaves the flag false and refuses the
						// promotion.
						//
						// ACT-CLINEMM-COMPLETION-PROTOCOL-LIVENESS01: the PHASE
						// transition is independent of the CONTENT authority. The
						// TaskHeader state label is a pure projection from
						// `turnState.phase` (`apps/vscode/webview-ui/src/components/
						// chat/task-header/TaskHeaderTelemetry.tsx` + the
						// `taskHeaderStateLabel` helper), so leaving
						// `phase = "streaming"` for the done-without-completion case
						// stuck the visible header on "Working" forever with no
						// model/tool/approval in flight. The EXISTING phase-enum
						// contract for this case is `awaiting_followup` (see
						// `apps/vscode/src/shared/ExtensionMessage.ts:355`,
						// "done-without-completion"). `turnAllowsFollowup()` returns
						// true for `awaiting_followup`, so the composer stays enabled
						// and CRA13 user follow-up auto-drain continues to work. The
						// completion authority contract is UNCHANGED: no
						// `completion_result` row is synthesized here.
						if (this.options.messageTranslatorState.wasTerminalResponseCommittedThisTurn()) {
							this.options.setTurnPhase?.(
								"awaiting_followup",
								undefined,
								"session-event-turn-complete-awaiting-followup",
							)
							this.bcbHoldResumablePublished = false
						} else {
							// ACT-CLINEMM-COMPLETION-PROTOCOL-LIVENESS01: explicit
							// user-owned incomplete yield for the done-without-
							// completion case. The phase is no longer runtime-owned
							// (no work is in flight) but no terminal content was
							// committed — `awaiting_followup` truthfully projects
							// "the agent stopped without an explicit completion
							// declaration; the user can respond."
							// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION-RECON01 / Q5
							// composition seam (resume Waiting Q5 RED/repair):
							// the post-terminal-02 specimen
							// (`cmd_mtj6kki83r1bmrfz`,
							// `taskId=1788297479245_hv9w5`, `epoch=4`,
							// `host_status=aborted`,
							// `turnState.phase=awaiting_followup`) captured the
							// symptom family where the runtime promoted the active
							// session's phase to `awaiting_followup` while a
							// background command it owned was still alive. The
							// `hasRunningBackgroundJobForOwner(activeSession.sessionId)`
							// query (delegated by `SdkController` to
							// `VscodeSessionHost.hasRunningBackgroundJobForOwner`)
							// gates this transition: when the active session still
							// owns a RUNNING `CommandJob`, the transition is
							// suppressed (the phase stays at whatever the prior
							// phase was - typically `streaming`). The suppression
							// is the smallest correct repair at the composition
							// seam: it preserves the "Proceed While Running"
							// affordance without inventing a replacement phase.
							// Per the Factory reviewer's directive, "do NOT yet
							// freeze the specific phase A *must* become" - this
							// branch only asserts `phase !== awaiting_followup`;
							// the actual state-machine semantics are the umbrella
							// Q5 next cycle's concern.
							//
							// When `hasRunningBackgroundJobForOwner` is not wired
							// (e.g. tests that omit the option), behavior is
							// unchanged: unconditional `awaiting_followup`.
							const ownerStillRunning =
								this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false
							// ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02 (EOC02):
							// OWNER-SCOPE FAIL-CLOSED FOR RUNNING BACKGROUND JOBS.
							//
							// `hasRunningBackgroundJobForOwner` answers "is there a
							// RUNNING job whose ownerSessionId EQUALS this session?".
							// It therefore answers `false` for TWO different worlds:
							//   (a) no running job at all, and
							//   (b) a running job whose owner is UNATTRIBUTABLE
							//       (`ownerSessionId === undefined`, stamped at
							//       command-job-manager.ts:2566 from the OPTIONAL
							//       `context?.sessionId`).
							//
							// Collapsing (a) and (b) is what let this boundary
							// relinquish autonomous execution ownership while a
							// managed CommandJob was still running: this branch's
							// writer committed `awaiting_followup` on MISSING
							// EVIDENCE OF AN OWNER rather than on EVIDENCE OF NO
							// RUNNING WORK. The worker kept running with no owner
							// while the task advertised "Your turn".
							//
							// The SAME module already applies the correct posture to
							// this exact unknown-owner fact on the containment path
							// (`reevaluateDeferredContinuation`, "OWNER-SCOPE
							// FAIL-CLOSED: ... cannot be proven to belong to another
							// session, so it is RETAINED (fail closed)"). This term
							// restores that same posture at the LHOWA01 boundary so
							// the two paths can no longer disagree about an unknown
							// owner.
							//
							// SCOPE -- deliberately narrow:
							//   * `ownerSessionId == null` (undefined/null) ONLY, i.e.
							//     an UNATTRIBUTABLE owner. A job provably owned by a
							//     DIFFERENT session must NOT block this session
							//     (BTCONT-CTL-05 cross-session isolation).
							//   * a job owned by THIS session is already covered by
							//     `ownerStillRunning`; this is not a duplicate.
							//   * `state === "running"` ONLY: a settled job owns no
							//     execution and must not defer the handoff.
							//
							// No new state, no new wire/protocol field, no second
							// decision-maker: this reads the EXISTING authoritative
							// active-map projection through the very option the BOCOR
							// capture below already consults.
							const activeJobOwnershipSnapshot = this.options.getActiveJobOwnershipSnapshot?.() ?? []
							const unattributableRunningJob = activeJobOwnershipSnapshot.some(
								(job) => job.state === "running" && job.ownerSessionId == null,
							)
							// ACT-CLINEMM-LONG-HORIZON-OUTSTANDING-WORK-AUTHORITY01 /
							// CORRECTION01:
							// Read the two NEW canonical projections of
							// autonomous-work state at the Q5 decision boundary.
							// Together with `ownerStillRunning`, they form the
							// complete `outstandingAutonomousWork` predicate that
							// determines whether `awaiting_followup` is the truthful
							// phase (Shape F — genuine operator handoff) or a
							// false-positive that should defer (Shapes A / B / D / E).
							//
							// CORRECTION01: pendingPromptCountRead is now an
							// availability-aware union. `{ available: false }`
							// means authority for this read is unavailable
							// (Hub session has never been initialized on this
							// host). That is NOT the same as "queue is empty"
							// — it must produce a deferred outcome, not a
							// committed `awaiting_followup`. `available: true &&
							// count > 0` keeps the existing defer behavior;
							// `available: true && count === 0` is the only
							// state in which `awaiting_followup` may be
							// committed. Defaulting an unwired option to
							// `{ available: false }` keeps the Q5 logic
							// fail-closed against an unwired adapter.
							const pendingPromptCountRead: PendingPromptCountRead = this.options.getPendingPromptCount?.(
								activeSession.sessionId,
							) ?? {
								available: false,
							}
							// For BOCOR diagnostic capture we record a
							// tri-valued projection: `true` / `false` /
							// `"unavailable"`. The boolean
							// `pendingPromptsKnown > 0` collapses the
							// availability union into the existing
							// outstandingAutonomousWork semantics for downstream
							// consumers (BOCOR schema is additive).
							const pendingPromptsKnown =
								pendingPromptCountRead.available === true ? pendingPromptCountRead.count : 0
							const activeNotifyCount =
								this.options.getActiveNotifyCount?.(activeSession.sessionId, this.options.getTask?.()?.taskId) ??
								0
							// CORRECTION01: when `pendingPromptCountRead.available
							// === false`, authority is unavailable — this MUST
							// not be read as "queue is empty". We treat
							// authority-unavailable as "outstanding work
							// cannot be ruled out" → defer (the same code
							// path as `pendingPromptsKnown > 0`). Only the
							// `available: true && count === 0` case permits
							// commit of `awaiting_followup`.
							const pendingPromptAuthorityUnknown = pendingPromptCountRead.available === false
							const outstandingAutonomousWork =
								ownerStillRunning ||
								unattributableRunningJob ||
								pendingPromptAuthorityUnknown ||
								pendingPromptsKnown > 0 ||
								activeNotifyCount > 0
							// ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
							// capture ONE decision-boundary observation right
							// BEFORE the if/else resolves. The capture is gated
							// ONLY by the BOCOR module seam (default OFF in public,
							// ON in dogfood via the central profile resolver).
							// Zero semantic delta when the seam is OFF —
							// `captureBackgroundOwnerCorrelationRecord` returns
							// immediately and the if/else evaluates exactly as
							// before.
							//
							// The record captures the LIVE tuple:
							//   queriedOwnerSessionId = activeSession.sessionId
							//   activeJobs           = closed-runtime snapshot of
							//                            every job in the active map
							//   guardAvailable        = whether the production
							//                            SdkController wired the option
							//   guardResult          = the exact boolean the guard
							//                            returned
							//   candidateWriterId    = always
							//     session-event-turn-complete-resumable-straggler-preserve
							//
							// Mechanical classification (see ACT sec 27):
							//   OC1 producer owner stamp defect
							//     activeJobs[N].ownerSessionId is null/undefined
							//     AND guardResult === false
							//   OC2 active session identity drift
							//     activeJobs[N].ownerSessionId !== activeSession.sessionId
							//     AND guardResult === false
							//   OC3 guard unavailable
							//     guardAvailable === false (option not wired)
							//   Contradiction
							//     owner matches AND guard === true AND result === false
							captureBackgroundOwnerCorrelationRecord({
								event: "background_owner_correlation_decision",
								capturedAt: Date.now(),
								taskId: this.options.getTask?.()?.taskId ?? null,
								sessionEventSessionId:
									typeof event.payload?.sessionId === "string" ? event.payload.sessionId : null,
								activeSessionId: activeSession.sessionId,
								currentPhase: "streaming",
								candidatePhase: "awaiting_followup",
								guardAvailable: typeof this.options.hasRunningBackgroundJobForOwner === "function",
								queriedOwnerSessionId: activeSession.sessionId,
								guardResult: typeof ownerStillRunning === "boolean" ? ownerStillRunning : null,
								activeJobs: activeJobOwnershipSnapshot,
								candidateWriterId: "session-event-turn-complete-resumable-straggler-preserve",
								// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
								// BJLA diagnostic enrichment — add managerInstance /
								// hostInstance correlation tokens to the Q5 BOCOR
								// record. Both default to null when the BJLA
								// capture seam is OFF; the existing BOCOR schema
								// remains valid for all downstream consumers that
								// ignore the new fields.
								managerInstance: this.resolveActiveManagerInstance(),
								hostInstance: this.resolveActiveHostInstance(),
								// ACT-CLINEMM-LONG-HORIZON-OUTSTANDING-WORK-AUTHORITY01 /
								// CORRECTION01:
								// Enrich the BOCOR record with the two NEW canonical
								// autonomous-work projections. Existing consumers that
								// do not read these fields are unaffected (the schema
								// is additive). CORRECTION01 captures BOTH the
								// availability-aware `pendingPromptCountRead`
								// (the raw discriminated union) AND the legacy
								// `pendingPromptCount` (the known-count scalar;
								// 0 when authority is unavailable, for additive
								// backward compatibility).
								pendingPromptCount: pendingPromptsKnown,
								pendingPromptCountRead,
								pendingPromptAuthorityUnknown,
								activeNotifyCount,
								outstandingAutonomousWork,
							})
							if (outstandingAutonomousWork) {
								Logger.warn(
									`[SdkController] done with no committed terminal response but active session ${activeSession.sessionId} has outstanding autonomous work (running=${ownerStillRunning}, pendingPrompts=${pendingPromptsKnown}${pendingPromptAuthorityUnknown ? "/authority-unavailable" : ""}, activeNotify=${activeNotifyCount}); suppressing awaiting_followup transition (LHOWA01 boundary)`,
								)
								// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
								// record the bounded deferred-continuation marker
								// so the terminal-idle consumer can re-evaluate
								// the suppression exactly once. The marker
								// carries {sessionId, taskId, epoch} so a late
								// terminal event for an older deferral cannot
								// mutate a newer turn (BTCONT-CTL-03 epoch
								// supersession). Any existing marker is OVERWRITTEN
								// - there is at most ONE pending continuation per
								// coordinator instance, matching the
								// session-event-turn-complete-resumable-straggler-preserve
								// writer's exactly-one-commit-per-turn contract.
								this.deferredContinuation = {
									sessionId: activeSession.sessionId,
									taskId: this.options.getTask?.()?.taskId,
									epoch: this.options.messageTranslatorState.getMinter().epoch,
									deferredAt: Date.now(),
									interrupted: this.options.messageTranslatorState.wasTurnInterrupted(),
									// ACT-CLINEMM-OPD-01-C3: bind the accepted
									// interruption's expected occurrence HERE, at
									// deposit — the translator state is turn-scoped
									// and can be cleared before this release fires.
									...(this.options.messageTranslatorState.turnInterruptedOccurrence() !== undefined
										? {
												interruptionOccurrence:
													this.options.messageTranslatorState.turnInterruptedOccurrence(),
											}
										: {}),
									// ACT-CLINEMM-OPD-03-C3 — the runtime's OWN
									// committed applied-stop fact of the
									// interrupted occurrence, bound HERE at
									// deposit for the same turn-scoped reason.
									...(this.options.messageTranslatorState.turnAppliedStopRecord() !== undefined
										? {
												interruptionAppliedStop:
													this.options.messageTranslatorState.turnAppliedStopRecord(),
											}
										: {}),
									// ACT-CLINEMM-OPD-01-C3-C8 — the marker is bound to
									// the accepted-owner generation sampled when the
									// terminal was ADMITTED (the same admission that
									// authorized this terminal to reach here), never to
									// a generation sampled after a stale arrival.
									ownerGeneration: admittedTerminalOwnerGeneration ?? this.acceptedOwnerGeneration,
								}
							} else if (this.options.messageTranslatorState.wasTurnInterrupted()) {
								// ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01):
								// The runtime INTERRUPTED this run (`done` with reason
								// "aborted") and the turn ended WITHOUT a committed
								// terminal response. The operator never asked for the
								// turn and the run was ABANDONED, not yielded -- so
								// committing `awaiting_followup` ("Your turn") here is
								// a FALSE handoff, and the task is structurally
								// stranded: nothing owns the next step.
								//
								// `resumable` is the EXISTING production affordance for
								// "the run was abandoned before it produced a terminal
								// response" -- the same phase the cancel path, the
								// containment-failure hold and the BCB hold publish.
								// The operator keeps the Resume affordance and NO
								// automatic continuation is introduced (the abort
								// origin is NOT classified here, so authorizing a
								// resume would be unsafe).
								// Do NOT clobber an AUTHORITATIVE terminal phase that is
								// already committed (PHCF01 straggler guard, the same
								// posture the deferred-release path applies): an explicit
								// operator cancellation commits `resumable` BEFORE the
								// abort, and the BCB hold commits `resumable` for a
								// completion the runtime will never deliver. In both
								// cases the phase and its seq MUST be preserved (T-06)
								// and this branch must write NOTHING.
								const committedPhase = this.options.getTurnPhase?.()
								const authoritativeTerminal =
									committedPhase === "resumable" ||
									committedPhase === "error" ||
									committedPhase === "completed" ||
									// ACT-CLINEMM-OPD-03-C1: the terminal non-success phase is
									// AUTHORITATIVE-TERMINAL — a straggling terminal event must
									// never change the committed outcome or resurrect the run.
									committedPhase === "terminal_non_success"
								const interruptedOccurrence = this.options.messageTranslatorState.turnInterruptedOccurrence()
								// ACT-CLINEMM-OPD-01-C3-C6 — do not let a STALE
								// interrupted terminal from a superseded occurrence
								// mutate the successor's accepted lifecycle. The
								// terminal is authorized only when it matches the
								// accepted current owner bound from the independent
								// `iteration_start.runId` identity (see
								// `isTerminalOccurrenceAuthorized`). Rejection is a
								// NO-OP: no phase, seq, publication or writer change.
								const occurrenceAuthorized = this.isTerminalOccurrenceAuthorized(
									interruptedOccurrence ?? this.terminalEventOccurrence(event),
								)
								if (!authoritativeTerminal && occurrenceAuthorized) {
									// ACT-CLINEMM-OPD-03-C1 — ONE LIFECYCLE DECISION,
									// SEPARATE OUTCOMES.
									//
									// The SAME compiled Elm authority that decides
									// the accepted-controlled-non-success fence
									// decides HERE: an APPLIED completion dead end
									// with no eligible continuation is a TERMINAL
									// non-success, never the actionable pause
									// (I03/I04/I05). A diagnosis integrity fault
									// establishes nothing and authorizes nothing
									// (I11), so the conservative incumbent
									// behaviour is kept.
									const commitAppliedStopDecision = (appliedDiagnosis: AcceptedAppliedStopDecision): void => {
										if (appliedDiagnosis.kind === "fault" && appliedDiagnosis.reconciliation === "no_owner") {
											Logger.warn(
												"[SdkController] done-with-no-committed-terminal-response after an INTERRUPTED run with NO bound occurrence; rejecting as no-op (no actionable pause admitted)",
											)
											return
										}
										// ACT-CLINEMM-OPD-03-C4 (I01/I05/I10 C4 refinement) — the COMPILED
										// ELM owns the CLOSED lifecycle AND the explicit permitted effect.
										// TS supplies only independently produced host facts and executes
										// exactly the permitted effect.
										const stragglerSessionId = this.options.sessions.getActiveSession()?.sessionId
										const stragglerTaskId = this.options.getTask?.()?.taskId
										const stragglerHeldCount =
											stragglerSessionId !== undefined
												? (this.options.getUnconsumedOwnedTerminalResultCount?.(stragglerSessionId) ?? 0)
												: 0
										const stragglerHeldIds =
											stragglerSessionId !== undefined
												? (this.options.getUnconsumedOwnedTerminalJobIds?.(
														stragglerSessionId,
														stragglerTaskId,
													) ?? [])
												: []
										const stragglerHeldConsumable =
											stragglerSessionId !== undefined &&
											this.options.enqueueCompletionContinuation !== undefined &&
											(stragglerHeldCount > 0 || stragglerHeldIds.length > 0)
										const stragglerLifecycle = resolveLifecycleDecisionForWriter(
											RUNTIME_INTERRUPTION_WRITER,
											stragglerSessionId,
											interruptedOccurrence,
											undefined,
											appliedDiagnosis.appliedStop,
											"operational_only",
											{
												heldOwnerResultConsumable: stragglerHeldConsumable,
												ownerStillActive: false,
												reconciliationAvailable: !(
													appliedDiagnosis.kind === "fault" &&
													appliedDiagnosis.reconciliation === "exhausted"
												),
											},
										)
										switch (stragglerLifecycle.effect.kind) {
											case "publish_terminal": {
												const outcome = stragglerLifecycle.effect.outcome
												const disposition: "blocked" | "internal_execution_error" =
													outcome.kind === "blocked" ? "blocked" : "internal_execution_error"
												Logger.warn(
													`[SdkController] done with no committed terminal response after an INTERRUPTED run: Elm decided TERMINAL non-success (${disposition}/${outcome.detail})`,
												)
												this.options.setTurnPhase?.(
													"terminal_non_success",
													undefined,
													"session-event-turn-complete-terminal-non-success",
													interruptedOccurrence,
													undefined,
													{
														kind: "terminal_non_success",
														disposition,
														cause: outcome.detail,
														...(interruptedOccurrence !== undefined
															? { occurrence: interruptedOccurrence }
															: {}),
													},
												)
												this.publishTerminalCompletionEnvelope(
													{
														disposition,
														...(interruptedOccurrence !== undefined
															? { occurrence: interruptedOccurrence }
															: {}),
													},
													event,
												)
												this.bcbHoldResumablePublished = false
												return
											}
											case "hold_finalization": {
												Logger.warn(
													`[SdkController] done with no committed terminal response after an INTERRUPTED run: Elm decided NONTERMINAL finalization (held=${stragglerHeldCount} ids=${stragglerHeldIds.length})`,
												)
												this.options.setTurnPhase?.(
													"finalizing",
													undefined,
													"session-event-turn-complete-finalizing",
													interruptedOccurrence,
												)
												this.bcbHoldResumablePublished = false
												void this.enqueueCompletionContinuationIfHeld(
													stragglerSessionId,
													stragglerHeldCount > 0 ? stragglerHeldCount : stragglerHeldIds.length,
													stragglerTaskId,
												)
												return
											}
											case "admit_actionable_pause": {
												Logger.warn(
													"[SdkController] done with no committed terminal response after an INTERRUPTED run: Elm admitted an ACTIONABLE pause (independent operator authority); publishing resumable (not awaiting_followup)",
												)
												this.options.setTurnPhase?.(
													"resumable",
													undefined,
													"session-event-turn-complete-interrupted-resumable",
													interruptedOccurrence,
												)
												this.bcbHoldResumablePublished = false
												return
											}
											case "no_op":
											case "admit_reconciliation":
											case "fail_closed":
												// Admits NOTHING: no pause, no resume, no terminal claim.
												return
										}
									}
									this.resolveAcceptedAppliedStop(interruptedOccurrence, undefined, commitAppliedStopDecision)
								} else if (!authoritativeTerminal && !occurrenceAuthorized) {
									Logger.warn(
										"[SdkController] stale interrupted terminal rejected by accepted-owner authority; preserving current lifecycle",
									)
								}
							} else {
								// ACT-CLINEMM-OPD-01-C3-C6 — the SAME accepted-owner
								// authority gates the ordinary-completion
								// `awaiting_followup` writer, so a stale ordinary
								// terminal from a superseded occurrence cannot
								// bypass the guard used for interrupted terminals.
								const ordinaryAuthorized = this.isTerminalOccurrenceAuthorized(
									this.terminalEventOccurrence(event),
								)
								if (!ordinaryAuthorized) {
									Logger.warn(
										"[SdkController] stale ordinary terminal rejected by accepted-owner authority; preserving current lifecycle",
									)
								} else {
									Logger.warn(
										"[SdkController] done with no committed terminal response; yielding turn as awaiting_followup (liveness)",
									)
									this.options.setTurnPhase?.(
										"awaiting_followup",
										undefined,
										"session-event-turn-complete-resumable-straggler-preserve",
									)
									this.bcbHoldResumablePublished = false
								}
							}
						}
					}

					this.options.sessions.setRunning(false)
				}

				if (result.usage && activeSession.startResult) {
					Promise.resolve(
						this.options.taskHistory.updateTaskUsage(
							this.options.getTask()?.taskId ?? this.options.sessions.getActiveSession()?.sessionId,
							result.usage,
						),
					).catch((error) => {
						Logger.error("[SdkController] Failed to persist task usage:", error)
					})
				}

				// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: persist the
				// duration accounting at the SAME authoritative turn boundary.
				// The record is the accumulated totals + the phase — never a
				// process-local monotonic timestamp.
				//
				// AMENDMENT-01 (F1): the accounting is read LAZILY at this
				// boundary (not captured at coordinator construction, when no
				// task was active and the projection was therefore
				// permanently `undefined`).
				//
				// The record and the task identity it is bound to are
				// captured TOGETHER, so an unbound record can never be
				// written into a different task's history slot.
				if (this.options.persistDurationAccounting && this.options.readDurationPersistence) {
					const bound = this.options.readDurationPersistence()
					if (bound) {
						Promise.resolve(
							this.options.persistDurationAccounting(bound.taskId, bound.record, bound.captureSeq),
						).catch((error) => {
							Logger.error("[SdkController] Failed to persist task duration accounting:", error)
						})
					}
				}
			}

			// Post state when there are messages to ship OR when the turn ended. A clean turn end's
			// `done` event carries no transcript message, yet the authoritative phase just changed to
			// completed/awaiting_followup/error above; without posting here the webview would stay on
			// the prior phase (footer stuck on the streaming/scroll state). The webview reducer gates
			// turnState by seq, so an extra no-message post is safe.
			if (
				result.messages.length > 0 ||
				result.sessionEnded ||
				result.turnComplete ||
				event.type === "pending_prompt_submitted"
			) {
				this.options.postStateToWebview().catch((err) => {
					Logger.error("[SdkController] Failed to post state after event:", err)
				})
			}
		} finally {
			// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
			// Leave the depth tracker. The try/finally guarantees the
			// depth counter returns to its prior value even if the
			// coordinator throws (an exception in the body must NOT
			// permanently inflate maxNestedHandleDepth).
			leaveExtensionHostHotloopHandleSessionEvent()
		}
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
	 *
	 * BJLA diagnostic helpers. Resolve the manager-instance /
	 * host-instance correlation tokens for the Q5 boundary so the
	 * BOCOR record can carry them. The helpers consult the
	 * `getActiveSessionHost` option; when absent (test paths that
	 * omit the option), they return `null` and the BOCOR record
	 * carries `managerInstance=null` / `hostInstance=null` —
	 * preserving the pre-ACT schema.
	 *
	 * The `getCommandJobManager()` accessor is host-only; the
	 * coordinator reaches it via a duck-typed cast on the active
	 * session host (the same pattern the
	 * `hasRunningBackgroundJobForOwner` and
	 * `getActiveJobOwnershipSnapshot` options use).
	 */
	private resolveActiveHostInstance(): string | null {
		const hostOption = this.options.getActiveSessionHost?.()
		const sdkHost = hostOption?.sdkHost
		return getDiagnosticHostId(sdkHost)
	}

	private resolveActiveManagerInstance(): string | null {
		const hostOption = this.options.getActiveSessionHost?.()
		const sdkHost = hostOption?.sdkHost
		if (!sdkHost) return null
		const managerAccessor = (
			sdkHost as {
				getCommandJobManager?: () => object
			}
		).getCommandJobManager
		if (typeof managerAccessor !== "function") return null
		const manager = managerAccessor.call(sdkHost)
		return getDiagnosticManagerId(manager)
	}

	private getAgentFailureTelemetry(event: CoreSessionEvent): AgentFailureTelemetry {
		if (event.type !== "agent_event") {
			return undefined
		}

		const agentEvent: AgentEvent = event.payload.event
		if (agentEvent.type === "error") {
			if (agentEvent.error == null) {
				return undefined
			}
			// Only terminal failures are provider failures. `recoverable: true`
			// error events are in-run notices — the MistakeTracker emits one for
			// EVERY recorded mistake (with the tool/mistake details as the
			// message, e.g. "2 tool call(s) failed: [shell] ...") and hook
			// failures surface the same way. Counting those here misclassified
			// tool noise as provider API errors and inflated the SDK bundle's
			// error rate ~9x vs legacy in the A/B rollout dashboards. Genuine
			// run failures (run-failed) always carry `recoverable: false`.
			if (agentEvent.recoverable !== false) {
				return undefined
			}
			return {
				sessionId: event.payload.sessionId,
				error: agentEvent.error,
				errorType: PROVIDER_FAILURE_ERROR_TYPE.SDK_AGENT_ERROR,
			}
		}
		if (agentEvent.type === "done" && agentEvent.reason === "error") {
			const errorMessage = agentEvent.text.trim() || "SDK agent finished with error"
			return {
				sessionId: event.payload.sessionId,
				error: errorMessage,
				errorType: PROVIDER_FAILURE_ERROR_TYPE.SDK_AGENT_DONE_ERROR,
			}
		}
		return undefined
	}

	private zeroCostForFreeClineModel(result: TranslationResult): Promise<void> | undefined {
		const hasUsageCost = typeof result.usage?.totalCost === "number" && result.usage.totalCost !== 0
		const hasMessageCost = result.messages.some((message) => {
			if (message.type !== "say" || message.say !== "api_req_started" || !message.text) {
				return false
			}
			try {
				const info = JSON.parse(message.text) as ClineApiReqInfo
				return typeof info.cost === "number" && info.cost !== 0
			} catch {
				return false
			}
		})

		if (!hasUsageCost && !hasMessageCost) {
			return undefined
		}

		return (async () => {
			if (!(await this.isCurrentClineModelFree())) {
				return
			}

			if (result.usage) {
				result.usage = { ...result.usage, totalCost: 0 }
			}

			result.messages = result.messages.map((message) => {
				if (message.type !== "say" || message.say !== "api_req_started" || !message.text) {
					return message
				}
				try {
					const info = JSON.parse(message.text) as ClineApiReqInfo
					if (typeof info.cost !== "number") {
						return message
					}
					return {
						...message,
						text: JSON.stringify({ ...info, cost: 0 } satisfies ClineApiReqInfo),
					}
				} catch {
					return message
				}
			})
		})()
	}

	private async isCurrentClineModelFree(): Promise<boolean> {
		if (this.options.isClineFreeModel) {
			return this.options.isClineFreeModel()
		}

		const stateManager = this.options.stateManager
		if (!stateManager) {
			return false
		}

		try {
			const apiConfig = stateManager.getApiConfiguration()
			const mode = stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"
			const provider = mode === "plan" ? apiConfig.planModeApiProvider : apiConfig.actModeApiProvider
			// Free models are also selectable on ClinePass — they ride usage billing at $0
			if (!isClineManagedProvider(provider)) {
				return false
			}

			const modelId = this.getCurrentClineModelId()
			if (!modelId) {
				return false
			}

			const normalizedModelId = normalizeModelId(modelId)
			const models = await refreshClineRecommendedModels()
			const freeIds = models.free.map((model) => normalizeModelId(model.id)).filter(Boolean)
			const resolvedFreeIds =
				freeIds.length > 0 ? freeIds : CLINE_RECOMMENDED_MODELS_FALLBACK.free.map((model) => normalizeModelId(model.id))
			return resolvedFreeIds.includes(normalizedModelId)
		} catch (error) {
			Logger.error("[SdkController] Failed to check Cline free model list:", error)
			const modelId = this.getCurrentClineModelId()
			if (!modelId) {
				return false
			}
			const fallbackFreeIds = CLINE_RECOMMENDED_MODELS_FALLBACK.free.map((model) => normalizeModelId(model.id))
			return fallbackFreeIds.includes(normalizeModelId(modelId))
		}
	}

	private getCurrentClineModelId(): string | undefined {
		const stateManager = this.options.stateManager
		if (!stateManager) {
			return undefined
		}
		const apiConfig = stateManager.getApiConfiguration()
		const mode = stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"
		const provider = mode === "plan" ? apiConfig.planModeApiProvider : apiConfig.actModeApiProvider
		if (provider === "cline-pass") {
			return mode === "plan" ? apiConfig.planModeClinePassModelId : apiConfig.actModeClinePassModelId
		}
		return mode === "plan" ? apiConfig.planModeClineModelId : apiConfig.actModeClineModelId
	}

	private logQueueEvents(event: CoreSessionEvent): void {
		// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
		// The synchronous `Logger.log(...)` calls in this method were
		// the single dominant source of extension-host CPU time in the
		// LIVE failure captured by exthost-66cdb2.cpuprofile
		// (20.3% of all samples fell below this call site, including
		// the synchronous `Logger.#output` -> subscriber fan-out ->
		// `outputChannel.appendLine` I/O wait). The
		// `pending_prompts` event is emitted from many production
		// call sites (enqueue, update, delete, consumeSteer,
		// discardQueue, drain shift, drain requeue) — for ONE
		// ordinary background-command lifecycle this method is
		// invoked multiple times, and the unconditional
		// `outputChannel.appendLine` synchronously stalls the
		// extension-host thread.
		//
		// PERMANENT PRODUCTION RULE (CORRECTION01 / CORRECTION02):
		// The synchronous breadcrumb is gated behind
		// `shouldEmitExtensionHostQueueLog()` (a function owned by
		// the PERMANENT policy module
		// `./extension-host-queue-log-policy.ts`). The function is
		// DEFAULT_OFF in every profile — public, dogfood, or
		// otherwise. The dogfood profile does NOT grant this. The
		// diagnostic enablement (counters / nested depth / phase
		// write witness) is a separate, cheaper gate, and does NOT
		// own this decision.
		//
		// Decoupling rationale: the dogfood profile IS the environment
		// where the LIVE failure was captured (exthost-66cdb2.cpuprofile,
		// installed build s1onique.clinemm-4.1.16-99006fbcc). A repair
		// that depends on the diagnostic enablement bit to also be
		// the production-soundness gate would, after the diagnostic
		// is removed, leave the hot path UNREPAIRED. The two gates
		// must therefore be independent, AND the production gate must
		// live outside the diagnostic module entirely.
		if (!shouldEmitExtensionHostQueueLog()) {
			// Permanent default: synchronous breadcrumb suppressed.
			// Counters (when armed) record the suppression so the
			// post-mortem can verify the permanent rule held.
			if (isExtensionHostHotloopDiagnosticEnabled()) {
				recordExtensionHostHotloopLogQueueEvent({ producedLog: false })
			}
			return
		}
		if (event.type === "pending_prompts") {
			const count = event.payload.prompts.length
			Logger.log(
				`[SdkController] Pending prompts updated: ${count} prompt(s) in queue for session ${event.payload.sessionId}`,
			)
			if (isExtensionHostHotloopDiagnosticEnabled()) {
				recordExtensionHostHotloopLogQueueEvent({ producedLog: true })
			}
			return
		}

		if (event.type === "pending_prompt_submitted") {
			Logger.log(
				`[SdkController] Pending prompt submitted: "${event.payload.prompt.substring(0, 80)}" for session ${event.payload.sessionId}`,
			)
			if (isExtensionHostHotloopDiagnosticEnabled()) {
				recordExtensionHostHotloopLogQueueEvent({ producedLog: true })
			}
		}
	}
}
