/**
 * ACT-CLINEMM-OPD-01 — AUTHORITATIVE PAUSE REASON PROJECTION.
 *
 * THE SINGLE pure `authoritative pause cause -> operator label` mapping.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The `resumable` phase already told the operator THAT the run stopped, and
 * shipped the operator two surfaces for it: the TaskHeader state label
 * ("Paused") and the resume panel ("Resume Task"). Neither surface carried
 * WHY it stopped, so an explicit operator pause, an applied execution
 * stagnation recovery-exhausted stop, and an interruption whose cause was
 * never retained all rendered identically.
 *
 * The incident `manual-incident-mxw16q5i-1-c9k5iz` is the concrete failure:
 * the runtime applied a terminal-authority stagnation stop
 * (`abortOrigin=runtime_controlled_stop`, `stopAuthority=terminal_authority`,
 * `stopReason=execution_stagnation_recovery_exhausted`), the host committed
 * `resumable` through `session-event-turn-complete-interrupted-resumable`,
 * and the operator saw only "Paused" + "Resume Task".
 *
 * CONTRACT
 * --------
 *   - Pure. No React. No DOM. No I/O. No inference from chat prose, from a
 *     model narrative, from a timer or from a counter.
 *   - The input is a BOUNDED projection derived from an accepted/applied
 *     authoritative lifecycle transition (see `PauseReasonProjection`).
 *   - Both operator surfaces (TaskHeader label + resume panel) read THIS
 *     mapping, so they can never disagree about the same selected state.
 *   - An absent, ambiguous or unrecognized cause degrades EXPLICITLY to
 *     `unavailable` — it is never guessed.
 *
 * ADDITIVE / BACKWARD COMPATIBLE
 * ------------------------------
 * The wire field (`TurnState.pauseReason`) is optional. A legacy host or a
 * legacy snapshot without it renders the explicit unavailable label, never
 * a fabricated cause.
 */

/**
 * The CLOSED set of authoritative pause causes.
 *
 *   - `operator_interruption` — an accepted explicit operator pause /
 *     interruption. The authority is the committed interruption transition
 *     itself (the host cancel path commits `resumable` before the abort is
 *     awaited), never the mere existence of a stop request.
 *   - `execution_stagnation_exhausted` — an APPLIED runtime stop by the
 *     execution-stagnation terminal authority with the canonical reason
 *     `execution_stagnation_recovery_exhausted` (`stopAuthority =
 *     terminal_authority`). A stop REQUEST that was never applied is not
 *     this cause.
 *   - `unavailable` — the cause is absent, ambiguous or unrecognized. It is
 *     the honest fallback, not a category of failure.
 */
export type PauseCauseCode = "operator_interruption" | "execution_stagnation_exhausted" | "unavailable"

/**
 * THE BOUNDED, AUTHORITATIVE DETAIL of a pause.
 *
 * Every field is OPTIONAL and every field is a SCALAR taken from the
 * applied authoritative stop evidence. Nothing here is reconstructed from
 * chat, from a timer, from tool output, from a provider payload, from a
 * prompt or from a private path.
 *
 * The EPISODE and RUN recovery budgets are DELIBERATELY SEPARATE fields:
 * the runtime's episode allowance (`maxRecoveryInstructions`) and its run
 * ceiling (`maxTotalRecoveryInstructions`) are different budgets and
 * collapsing them would misreport the accounting.
 */
export interface PauseReasonDetail {
	/** The canonical, CLOSED-vocabulary stop reason identity, when one applied. */
	readonly stopReasonCode?: string
	/** The consecutive unproductive rounds at the applied decision boundary. */
	readonly finalUnproductiveRounds?: number
	/** The unproductive-round threshold the authority compared against. */
	readonly unproductiveRoundThreshold?: number
	/** Episode-scoped recovery instructions already charged. */
	readonly episodeRecoveryCharged?: number
	/** Episode-scoped recovery instruction allowance. */
	readonly episodeRecoveryLimit?: number
	/** Run-scoped recovery instructions already charged. */
	readonly runRecoveryCharged?: number
	/** Run-scoped recovery instruction ceiling. */
	readonly runRecoveryLimit?: number
}

/**
 * THE AUTHORITATIVE PAUSE REASON PROJECTION.
 *
 * ATTRIBUTION AND IDENTITY
 * ------------------------
 * The projection travels WITH the committed `TurnState` it explains: it is
 * published in the SAME snapshot as the `resumable` phase, and it carries
 * the SAME `seq` (the shared minter's monotonic transition sequence) and,
 * when the committed writer supplied one, the SAME `epoch` (the existing
 * conversation/replica fence) and `taskId`. A consumer therefore never has
 * to correlate the cause with a phase by timestamp or by "the latest
 * snapshot": the identity is the one the authoritative transition stamped.
 */
export interface PauseReasonProjection {
	readonly cause: PauseCauseCode
	/** The committed transition sequence this cause belongs to. */
	readonly seq: number
	/** The committed writer identity that published the pause. */
	readonly writerId?: string
	/** The task the committed transition belongs to, when the writer stamped it. */
	readonly taskId?: string
	/** The committed epoch (existing fence), when the writer stamped it. */
	readonly epoch?: number
	readonly detail?: PauseReasonDetail
	/**
	 * ACT-CLINEMM-OPD-01-C1 — THE SOURCE OCCURRENCE / APPLICATION IDENTITY.
	 *
	 * DELIBERATELY SEPARATE from the publication identity (`seq`, `epoch`,
	 * `writerId`, `taskId`). When a cause was resolved from an APPLIED stop
	 * applied by a runtime interruption, this carries the SOURCE execution
	 * occurrence / application identity the evidence belongs to (the runtime
	 * run that produced the applied stop). It is NOT the committed transition
	 * sequence: restamping an unbound cause with the publication identity
	 * would manufacture attribution. Absent when the cause was established
	 * from the committed writer identity alone (operator interruption) or
	 * when the cause is `unavailable`.
	 */
	readonly sourceOccurrence?: string
}

/**
 * The operator-visible label vocabulary.
 *
 * EXACTLY the three minimum categories. Adding a category requires a real
 * authoritative resumable outcome with its own source authority; the
 * taxonomy is not widened speculatively.
 */
export const PAUSE_CAUSE_LABELS: Readonly<Record<PauseCauseCode, string>> = {
	operator_interruption: "Paused manually",
	execution_stagnation_exhausted: "Paused due to stagnation",
	unavailable: "Paused — reason unavailable",
}

/**
 * The operator-visible label for a pause cause.
 *
 * Total: an absent or unrecognized cause returns the explicit unavailable
 * label. It NEVER returns a confident category it cannot support.
 */
export function pauseCauseLabel(cause: PauseCauseCode | undefined): string {
	if (cause === undefined) {
		return PAUSE_CAUSE_LABELS.unavailable
	}
	return PAUSE_CAUSE_LABELS[cause] ?? PAUSE_CAUSE_LABELS.unavailable
}

/**
 * The writers whose committed `resumable` transition IS an accepted
 * explicit operator interruption.
 *
 * Both are operator-initiated host writers: the cancel path commits the
 * `resumable` phase with its own writer identity, and the no-active-session
 * cancel recovery writer is the same operator intent against a session that
 * is already gone. No other writer is an operator interruption.
 */
export const OPERATOR_INTERRUPTION_WRITERS: ReadonlySet<string> = new Set<string>([
	"controller-cancel-task",
	"task-control-cancel-no-active-session",
])

/**
 * The writer that publishes `resumable` when the RUNTIME interrupted the
 * run. This writer alone does NOT establish the cause: the applied stop
 * evidence (stop reason + authority) does. A runtime interruption with no
 * retained applied evidence degrades to `unavailable`.
 */
export const RUNTIME_INTERRUPTION_WRITER = "session-event-turn-complete-interrupted-resumable"

/**
 * Classify the cause that the COMMITTED WRITER IDENTITY alone establishes.
 *
 * Only the operator-interruption writers are conclusive on their own. Every
 * other writer returns `undefined` — the caller must then consult the
 * authoritative applied-stop evidence, and degrade to `unavailable` when
 * there is none.
 */
export function classifyPauseCauseFromWriter(writerId: string | undefined): PauseCauseCode | undefined {
	if (writerId === undefined) {
		return undefined
	}
	if (OPERATOR_INTERRUPTION_WRITERS.has(writerId)) {
		return "operator_interruption"
	}
	return undefined
}

/**
 * The canonical stop-reason identity of an APPLIED execution-stagnation
 * recovery-exhausted stop. Mirrors
 * `EXECUTION_STAGNATION_TERMINATION_REASON` in `@cline/shared`.
 */
export const PAUSE_STAGNATION_STOP_REASON = "execution_stagnation_recovery_exhausted"

/**
 * The authoritative stop-authority token of an APPLIED stagnation stop.
 * Mirrors `AgentRuntimeStopAuthority`'s terminal authority.
 */
export const PAUSE_STAGNATION_STOP_AUTHORITY = "terminal_authority"

/**
 * The runtime's declared abort origin for a runtime-controlled stop.
 * Mirrors `ModelBehaviorTraceAbortOrigin`.
 */
export const PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN = "runtime_controlled_stop"

/**
 * THE APPLIED-STOP EVIDENCE the classification consumes.
 *
 * Every field is read from the runtime's OWN retained abnormal-terminal
 * record — never inferred from the terminal status. An absent field stays
 * absent.
 */
export interface AppliedStopEvidence {
	readonly abortOrigin?: string
	readonly stopAuthority?: string
	readonly stopReason?: string
	readonly detail?: PauseReasonDetail
}

/**
 * Classify the pause cause from the APPLIED stop evidence.
 *
 * Returns `execution_stagnation_exhausted` ONLY when the evidence names the
 * terminal authority AND the canonical stagnation reason AND the
 * runtime-controlled-stop origin. An explicit operator abort origin is
 * `operator_interruption`. Everything else — including a bare abort
 * request with no terminal application — is `unavailable`.
 */
export function classifyPauseCauseFromAppliedStop(evidence: AppliedStopEvidence | undefined): PauseCauseCode {
	if (evidence === undefined) {
		return "unavailable"
	}
	if (evidence.abortOrigin === "explicit_abort_request") {
		return "operator_interruption"
	}
	if (
		evidence.abortOrigin === PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN &&
		evidence.stopAuthority === PAUSE_STAGNATION_STOP_AUTHORITY &&
		evidence.stopReason === PAUSE_STAGNATION_STOP_REASON
	) {
		return "execution_stagnation_exhausted"
	}
	return "unavailable"
}

/**
 * The explicit unavailable projection for a committed `resumable` state
 * whose cause is absent, ambiguous or unrecognized.
 */
/**
 * The resolution a HOST-side pause-cause resolver returns for one committed
 * `resumable` transition.
 *
 * The resolver supplies the CAUSE and optional bounded DETAIL only. The
 * tracker stamps the committed identity (`seq`, `writerId`, `taskId`,
 * `epoch`) itself, in the SAME mutation as the phase, so a resolved cause
 * can never be published with a foreign identity.
 */
export interface PauseCauseResolution {
	readonly cause: PauseCauseCode
	readonly detail?: PauseReasonDetail
	/**
	 * ACT-CLINEMM-OPD-01-C1 — the SOURCE execution occurrence / application
	 * identity the resolved cause came from, when the cause was established
	 * from APPLIED stop evidence. The tracker binds this clause to the
	 * committed transition occurrence: evidence whose source occurrence has
	 * already been bound to a PRIOR committed pause cannot establish the
	 * cause of a NEW occurrence.
	 *
	 * Absent when the cause is established by the committed writer identity
	 * alone (operator interruption) — that authority needs no occurrence
	 * binding.
	 */
	readonly sourceOccurrence?: string
}

/**
 * ACT-CLINEMM-OPD-01-C2 — THE APPLIED TERMINAL OUTCOME.
 *
 * The runtime's terminal APPLICATION record (`run_terminated`) is the ONLY
 * authority for "a stop was applied". A `run_abort_requested` record is a
 * REQUEST: it establishes nothing about application.
 *
 *  - `terminalStatus` is the observed terminal status (`aborted` | `failed`).
 *    A generic abnormal termination is NOT the application of a stop.
 *  - `stagnationTerminalOutcome` is the runtime's own terminal-outcome token
 *    (`requested` | `applied` | `not_applied`). ONLY `applied` is an
 *    application.
 *  - `stopReason` is the stop reason the terminal boundary recorded.
 *  - `occurrence` is the application's OWN execution-occurrence identity (the
 *    terminal record's run identity), kept separate from any publication id.
 */
export interface AppliedTerminalOutcomeEvidence {
	readonly terminalStatus?: string
	readonly stagnationTerminalOutcome?: string
	readonly stopReason?: string
	readonly detail?: PauseReasonDetail
	readonly occurrence?: string
}

/** The runtime's terminal-outcome token for a stop that WAS applied. */
export const APPLIED_STOP_TERMINAL_OUTCOME = "applied"

/** The only terminal status that can be the application of an interruption. */
export const APPLIED_STOP_TERMINAL_STATUS = "aborted"

/**
 * Classify the pause cause from the APPLIED TERMINAL OUTCOME.
 *
 * Fail-closed: a request-only record, a `requested`/`not_applied` outcome, a
 * generic abnormal termination (`failed`) or an absent reason are all
 * `unavailable`. There is no inference from the existence of an abnormal
 * terminal record.
 */
export function classifyPauseCauseFromAppliedTerminalOutcome(
	evidence: AppliedTerminalOutcomeEvidence | undefined,
): PauseCauseCode {
	if (evidence === undefined) {
		return "unavailable"
	}
	if (evidence.terminalStatus !== APPLIED_STOP_TERMINAL_STATUS) {
		return "unavailable"
	}
	if (
		evidence.stagnationTerminalOutcome === APPLIED_STOP_TERMINAL_OUTCOME &&
		evidence.stopReason === PAUSE_STAGNATION_STOP_REASON
	) {
		return "execution_stagnation_exhausted"
	}
	return "unavailable"
}

/**
 * The HOST-side resolved applied-stop evidence reader signature.
 *
 * The resolver is given the EXPECTED interruption occurrence established
 * independently by the accepted transition (never a candidate selected from
 * retained history) and returns `undefined` when no applied outcome for that
 * exact occurrence exists; the caller then degrades explicitly to
 * `unavailable`.
 */
export type PauseCauseResolver = (writerId: string, expectedOccurrence?: string) => PauseCauseResolution | undefined

/**
 * THE OPERATOR PRESENTATION of a pause cause: the label both surfaces render
 * plus an OPTIONAL bounded detail line.
 *
 * The detail is produced ONLY from fields the authoritative applied-stop
 * evidence actually carried. A missing field is OMITTED — it is never
 * filled with a guessed value. The episode and run recovery budgets render
 * as SEPARATE clauses so they can never be conflated.
 */
export interface PauseReasonPresentation {
	readonly label: string
	readonly detail?: string
}

/** `charged/limit`, or only what is actually known. */
function formatBudget(charged: number | undefined, limit: number | undefined): string | undefined {
	if (charged !== undefined && limit !== undefined) {
		return `${charged}/${limit}`
	}
	if (charged !== undefined) {
		return `${charged}`
	}
	if (limit !== undefined) {
		return `limit ${limit}`
	}
	return undefined
}

/** The bounded stagnation detail line, or `undefined` when nothing is known. */
function formatStagnationDetail(detail: PauseReasonDetail | undefined): string | undefined {
	if (detail === undefined) {
		return undefined
	}
	const parts: string[] = []
	if (detail.finalUnproductiveRounds !== undefined && detail.unproductiveRoundThreshold !== undefined) {
		parts.push(
			`${detail.finalUnproductiveRounds} consecutive unproductive rounds (threshold ${detail.unproductiveRoundThreshold})`,
		)
	} else if (detail.finalUnproductiveRounds !== undefined) {
		parts.push(`${detail.finalUnproductiveRounds} consecutive unproductive rounds`)
	}
	const episode = formatBudget(detail.episodeRecoveryCharged, detail.episodeRecoveryLimit)
	if (episode !== undefined) {
		parts.push(`${episode} episode recovery attempts`)
	}
	const run = formatBudget(detail.runRecoveryCharged, detail.runRecoveryLimit)
	if (run !== undefined) {
		parts.push(`${run} run recovery budget`)
	}
	return parts.length > 0 ? parts.join(" · ") : undefined
}

/**
 * Project ONE pause-reason projection to its operator presentation.
 *
 * Total: an absent projection renders the explicit unavailable label with
 * no detail. Both the TaskHeader and the resume panel call THIS function, so
 * they cannot render different reasons for the same selected state.
 */
export function pauseReasonPresentation(projection: PauseReasonProjection | undefined): PauseReasonPresentation {
	const cause = projection?.cause ?? "unavailable"
	const label = pauseCauseLabel(cause)
	const detail = cause === "execution_stagnation_exhausted" ? formatStagnationDetail(projection?.detail) : undefined
	return detail !== undefined ? { label, detail } : { label }
}

/**
 * ACT-CLINEMM-OPD-01-C4 — SELECTED-PUBLICATION COHERENCE for the pause reason.
 *
 * The two operator surfaces (TaskHeader state label + resume panel) select the
 * turn phase from the host-published `taskHeaderPresentation` projection when
 * it is present, and from the legacy `turnState.phase` when it is absent. A
 * shared formatter alone cannot prove that the reason carried on the legacy
 * `turnState` describes the SAME selected publication.
 *
 * This pure projection is the SINGLE coherence rule for both surfaces:
 *
 *   - no presentation projection (legacy / Hub / pre-observation): the reason
 *     on `turnState` is the only candidate, exactly as before.
 *   - presentation present: the reason is used ONLY when the `turnState` AND
 *     the reason itself were stamped with the SAME publication seq as the
 *     selected projection. On any disagreement the selected phase is kept and
 *     the reason degrades EXPLICITLY to `undefined` -> the caller renders the
 *     "reason unavailable" label rather than a borrowed previous cause.
 *
 * It derives NO new pause authority: it only selects between the already
 * authoritative reason and the explicit unavailable fallback.
 */
export interface PauseReasonPublicationRef {
	readonly seq: number
}

export interface PauseReasonCarrier {
	readonly seq: number
	readonly pauseReason?: PauseReasonProjection
}

export function selectSelectedPauseReason(
	turnState: PauseReasonCarrier | undefined,
	taskHeaderPresentation: PauseReasonPublicationRef | undefined,
): PauseReasonProjection | undefined {
	if (taskHeaderPresentation === undefined) {
		return turnState?.pauseReason
	}
	if (turnState === undefined) {
		return undefined
	}
	if (turnState.seq !== taskHeaderPresentation.seq) {
		return undefined
	}
	if (turnState.pauseReason === undefined) {
		return undefined
	}
	if (turnState.pauseReason.seq !== taskHeaderPresentation.seq) {
		return undefined
	}
	return turnState.pauseReason
}

export function unavailablePauseReason(seq: number, writerId?: string, taskId?: string, epoch?: number): PauseReasonProjection {
	return {
		cause: "unavailable",
		seq,
		...(writerId !== undefined ? { writerId } : {}),
		...(taskId !== undefined ? { taskId } : {}),
		...(epoch !== undefined ? { epoch } : {}),
	}
}
