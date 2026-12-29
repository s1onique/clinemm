/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the host-side abort-ORIGIN
 * classifier.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The SDK already RETAINS the abort origin (the `run_abort_requested`
 * record's `abortOrigin`, kept by the bounded abort-cause retention as
 * `attribution.abortOrigin`) and already ships a PURE, closed-vocabulary
 * classifier for it (`classifyRetainedAbortOriginForSession`).
 *
 * This module is the thin HOST adapter that makes that classification
 * reachable from the turn-ownership boundary, without pulling the whole
 * model-behavior-trace runtime (and its recorder side effects) into the
 * boundary's import graph.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - It records nothing and adds no recorder, wire field or state machine.
 *   - It does NOT infer the origin from the terminal status: a run that
 *     ended `aborted` is NOT thereby an operator cancellation.
 *   - It does NOT authorize anything. Whether a successor may be dispatched
 *     for a given origin is a SEPARATE gate and remains unauthorized.
 *
 * An absent origin stays absent: the classification is `unknown`.
 */
import { classifyRetainedAbortOriginForSession, getSdkAbortCauseSnapshots, type TurnAbortOriginClass } from "@cline/core"
import type {
	AppliedStopEvidence,
	AppliedTerminalOutcomeEvidence,
	PauseCauseCode,
	PauseCauseResolution,
	PauseReasonDetail,
} from "@shared/pause-reason"
import {
	APPLIED_STOP_TERMINAL_OUTCOME,
	APPLIED_STOP_TERMINAL_STATUS,
	classifyPauseCauseFromAppliedStop,
	classifyPauseCauseFromAppliedTerminalOutcome,
	classifyPauseCauseFromWriter,
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	RUNTIME_INTERRUPTION_WRITER,
} from "@shared/pause-reason"

/**
 * Classify the abort ORIGIN retained for ONE session.
 *
 * The MOST RECENT retained snapshot for that session describes the run that
 * ended last; an older snapshot must never be presented as the current one.
 */
export function getRetainedAbortOriginClass(sessionId: string): TurnAbortOriginClass {
	try {
		return classifyRetainedAbortOriginForSession(sessionId, getSdkAbortCauseSnapshots())
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return "unknown"
	}
}

/**
 * ACT-CLINEMM-OPD-01 — the APPLIED stop evidence retained for ONE session.
 *
 * WHAT THIS READS
 * ---------------
 * The MOST RECENT retained abnormal-terminal snapshot for that session. A
 * snapshot is ONLY created when the run reached an ABNORMAL TERMINAL status
 * (`aborted` | `failed`) — the `run_terminated` boundary — so its existence
 * IS the application of the stop. A stop REQUEST that was never applied
 * produces no snapshot and therefore no evidence here.
 *
 * WHAT IT EXTRACTS
 * ----------------
 * The declared stop facts of that terminal run: the `abortOrigin`, the
 * `stopAuthority` and the `stopReason` the runtime recorded at the seam that
 * applied the stop, plus the BOUNDED stagnation accounting scalars (final
 * unproductive streak, threshold, episode- and run-scoped recovery charges
 * and limits). Everything is a closed-vocabulary token or a scalar count.
 *
 * WHAT IT NEVER DOES
 * ------------------
 *   - It never infers a cause from the terminal status.
 *   - It never reads a foreign session's snapshot: the join is by the
 *     snapshot's OWN `identity.sessionId`.
 *   - It never fabricates a missing field: an absent token stays absent.
 *
 * Returns `undefined` when no snapshot for that session exists.
 */
type RetainedSnapshot = ReturnType<typeof getSdkAbortCauseSnapshots>[number]

/**
 * ACT-CLINEMM-OPD-01-C1 — the LATEST retained abnormal-terminal snapshot for
 * ONE session.
 *
 * A pure READ. It selects by the snapshot's OWN `identity.sessionId`, so a
 * foreign session's snapshot is never consulted, and it never fabricates.
 */
function uniqueSnapshotForOccurrence(
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
): RetainedSnapshot | undefined {
	// ACT-CLINEMM-OPD-01-C2 — NO LATEST-FOR-SESSION LOOKUP.
	//
	// A session is not an execution occurrence. The expected interruption
	// occurrence is supplied INDEPENDENTLY by the accepted transition, and the
	// retained evidence is admitted ONLY when exactly ONE snapshot carries
	// that session AND that occurrence as its OWN identity. Zero matches and
	// ambiguous matches both fail closed.
	if (sessionId === undefined || expectedOccurrence === undefined || expectedOccurrence.length === 0) {
		return undefined
	}
	let match: RetainedSnapshot | undefined
	for (const snapshot of getSdkAbortCauseSnapshots()) {
		if (snapshot.identity.sessionId !== sessionId) {
			continue
		}
		if (snapshot.identity.runId !== expectedOccurrence) {
			continue
		}
		if (match !== undefined) {
			// Two retained candidates claim the SAME occurrence: the
			// application is ambiguous and therefore establishes nothing.
			return undefined
		}
		match = snapshot
	}
	return match
}

/**
 * ACT-CLINEMM-OPD-01-C2 — read the APPLIED TERMINAL OUTCOME of ONE retained
 * interruption.
 *
 * THE AUTHORITY IS THE TERMINAL APPLICATION, NOT THE REQUEST.
 *
 * The `run_terminated` record is the boundary at which the runtime COMMITS the
 * disposition. It carries the application fact itself
 * (`stagnationTerminalOutcome`: `requested` | `applied` | `not_applied`) and
 * the stop reason the terminal boundary recorded. A `run_abort_requested`
 * record is a REQUEST: it establishes nothing about application, so it is
 * NEVER the source of the cause.
 *
 * A generic abnormal termination (`status: "failed"`) is NOT the application
 * of a stop.
 *
 * The bounded accounting scalars are read from the SINGLE most-recent request
 * record ONLY when the terminal record itself establishes the application and
 * carries the runtime's evaluation join identity — the runtime's own unique
 * request-to-application relation.
 */
function readAppliedTerminalOutcome(snapshot: RetainedSnapshot): AppliedTerminalOutcomeEvidence | undefined {
	let terminal: Record<string, unknown> | undefined
	for (let index = snapshot.events.length - 1; index >= 0; index--) {
		const event = snapshot.events[index]
		if (event?.event === "run_terminated") {
			terminal = event.payload as Record<string, unknown>
			break
		}
	}
	if (terminal === undefined) {
		return undefined
	}
	const terminalStatus = typeof terminal.status === "string" ? terminal.status : undefined
	const stagnationTerminalOutcome =
		typeof terminal.stagnationTerminalOutcome === "string" ? terminal.stagnationTerminalOutcome : undefined
	const stopReason = typeof terminal.stopReason === "string" ? terminal.stopReason : undefined
	const joinedEvaluation = terminal.stagnationTerminalEvaluationSeq
	const detail = buildAppliedStopDetail(
		stopReason,
		stagnationTerminalOutcome === APPLIED_STOP_TERMINAL_OUTCOME && typeof joinedEvaluation === "number"
			? linkedRequestPayload(snapshot, joinedEvaluation)
			: undefined,
	)
	const runId = snapshot.identity.runId
	const occurrence = typeof runId === "string" && runId.length > 0 ? runId : undefined
	return {
		...(terminalStatus !== undefined ? { terminalStatus } : {}),
		...(stagnationTerminalOutcome !== undefined ? { stagnationTerminalOutcome } : {}),
		...(stopReason !== undefined ? { stopReason } : {}),
		...(detail !== undefined ? { detail } : {}),
		...(occurrence !== undefined ? { occurrence } : {}),
	}
}

/**
 * ACT-CLINEMM-OPD-01-C3 — the payload of the ONE request record LINKED to the
 * applied terminal evaluation.
 *
 * The runtime's request boundary records the evaluation identity it acted on
 * (`stagnationTerminalEvaluationSeq`), and the terminal boundary records the
 * evaluation identity it APPLIED. A request belongs to the application only
 * when those identities are the SAME. The mere presence of a numeric
 * evaluation key on the terminal record is NOT a match, and "the most recent
 * request" is NOT a match: a request for a different evaluation must never
 * donate its bounded accounting to this application.
 *
 * Zero matches and ambiguous matches (two requests claiming the same
 * evaluation) both fail closed.
 */
function linkedRequestPayload(snapshot: RetainedSnapshot, appliedEvaluationSeq: number): Record<string, unknown> | undefined {
	const snapshotRunId = snapshot.identity.runId
	let linked: Record<string, unknown> | undefined
	for (const event of snapshot.events) {
		if (event?.event !== "run_abort_requested") {
			continue
		}
		// The request must belong to the SAME execution occurrence as the
		// snapshot's terminal application. A record from another run that
		// happens to share a scope key (e.g. a session-wide model request id)
		// is not a link.
		if (snapshotRunId !== undefined && (event as { runId?: string }).runId !== snapshotRunId) {
			continue
		}
		const payload = event.payload as Record<string, unknown>
		if (payload.stagnationTerminalEvaluationSeq !== appliedEvaluationSeq) {
			continue
		}
		if (linked !== undefined) {
			// Two requests claim the SAME applied evaluation: the linkage is
			// ambiguous and therefore donates nothing.
			return undefined
		}
		linked = payload
	}
	return linked
}

export function getRetainedAppliedStopEvidence(
	sessionId: string,
	expectedOccurrence?: string,
): AppliedTerminalOutcomeEvidence | undefined {
	try {
		const snapshot = uniqueSnapshotForOccurrence(sessionId, expectedOccurrence)
		if (snapshot === undefined) {
			return undefined
		}
		return readAppliedTerminalOutcome(snapshot)
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return undefined
	}
}

/**
 * Read one bounded non-negative integer from the applied stop payload.
 *
 * A missing, non-numeric, negative or non-finite value is ABSENT — it is
 * never coerced, rounded or defaulted.
 */
function readBoundedCount(payload: Record<string, unknown> | undefined, key: string): number | undefined {
	const value = payload?.[key]
	// ACT-CLINEMM-OPD-01-C1 (W2.C): a non-INTEGRAL, negative or non-finite count
	// is invalid and is REJECTED (absent) — never rounded, coerced or defaulted.
	// `Number.isInteger` is false for NaN/Infinity, and `>= 0` rejects negatives.
	return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined
}

/**
 * THE BOUNDED, AUTHORITATIVE STAGNATION ACCOUNTING DETAIL of an applied
 * stop.
 *
 * The episode allowance (`stagnationMaxRecoveryInstructions`) and the run
 * ceiling (`stagnationMaxTotalRecoveryInstructions`) are SEPARATE budgets
 * and are projected as SEPARATE fields. A field the runtime did not record
 * is omitted, never guessed.
 */
function buildAppliedStopDetail(
	stopReason: string | undefined,
	payload: Record<string, unknown> | undefined,
): PauseReasonDetail | undefined {
	const detail: PauseReasonDetail = {
		...(stopReason !== undefined ? { stopReasonCode: stopReason } : {}),
		...boundedDetailFields(payload),
	}
	return Object.keys(detail).length > 0 ? detail : undefined
}

/**
 * ACT-CLINEMM-OPD-01-C2 — resolve the pause cause for ONE accepted `resumable`
 * transition, from the authoritative terminal evidence and the INDEPENDENTLY
 * established expected interruption occurrence.
 *
 * The order is fixed and fail-closed:
 *   1. the committed WRITER IDENTITY (an accepted operator interruption is
 *      conclusive on its own);
 *   2. for a RUNTIME interruption, the APPLIED TERMINAL OUTCOME of the EXACT
 *      expected interruption occurrence, when that occurrence is uniquely
 *      bound in the retained evidence AND the terminal record establishes the
 *      application;
 *   3. otherwise `unavailable` — never a historical snapshot selected by
 *      session, by recency or by "not yet consumed".
 *
 * `expectedOccurrence` MUST come from the accepted interruption path itself
 * (the independently established execution occurrence of the transition being
 * committed). When the accepted transition supplies none, the cause is
 * `unavailable`: a session is not an execution occurrence, and chronology is
 * not identity.
 */
export function resolvePauseCauseForWriter(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence?: string,
): PauseCauseResolution | undefined {
	const fromWriter = classifyPauseCauseFromWriter(writerId)
	if (fromWriter !== undefined) {
		return { cause: fromWriter }
	}
	if (writerId !== RUNTIME_INTERRUPTION_WRITER) {
		return undefined
	}
	if (sessionId === undefined || expectedOccurrence === undefined || expectedOccurrence.length === 0) {
		// NO independent expected occurrence: the transition can only be
		// explained as `unavailable`. Retained history is NOT consulted.
		return { cause: "unavailable" }
	}
	try {
		const snapshot = uniqueSnapshotForOccurrence(sessionId, expectedOccurrence)
		if (snapshot === undefined) {
			return { cause: "unavailable" }
		}
		const applied = readAppliedTerminalOutcome(snapshot)
		const cause = classifyPauseCauseFromAppliedTerminalOutcome(applied)
		if (cause === "unavailable") {
			// ACT-CLINEMM-TWL-TAC-01-C4 (R03) — THE DECLARED APPLIED-STOP TUPLE
			// OF THIS SAME EXECUTION OCCURRENCE.
			//
			// The terminal record ESTABLISHES THE APPLICATION (status `aborted`
			// and the runtime's own `applied` terminal outcome); this only
			// supplies the DECLARED decision facts of that same occurrence — the
			// abort origin, the stop authority and the reason the stopping seam
			// recorded — so a stop whose applied outcome IS established can be
			// classified by the authority that actually stopped it (the
			// completion gate's canonical TWL completion-hold dead end).
			//
			// A request alone establishes nothing: without the applied terminal
			// outcome this classification is `unavailable`.
			const declaredCause = classifyDeclaredAppliedStop(snapshot, applied)
			if (declaredCause === "unavailable") {
				return { cause: "unavailable" }
			}
			return {
				cause: declaredCause,
				...(applied?.occurrence !== undefined ? { sourceOccurrence: applied.occurrence } : {}),
			}
		}
		return {
			cause,
			...(applied?.detail !== undefined ? { detail: applied.detail } : {}),
			...(applied?.occurrence !== undefined ? { sourceOccurrence: applied.occurrence } : {}),
		}
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return { cause: "unavailable" }
	}
}

/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R03) — classify an APPLIED stop from the DECLARED
 * decision facts of the SAME execution occurrence.
 *
 * TWO INDEPENDENT FACTS ARE REQUIRED, and neither may substitute for the other:
 *
 *   1. THE APPLICATION — established ONLY by the terminal record of this
 *      snapshot: the terminal status must be the application of a stop
 *      (`aborted`) and the runtime's own terminal outcome must be `applied`.
 *      A request record alone never reaches this classification.
 *   2. THE DECLARED DECISION FACTS — the abort origin, the stop authority and
 *      the reason recorded by the stopping seam — read from this SAME
 *      snapshot's `run_abort_requested` record that belongs to the SAME run.
 *
 * Zero or ambiguous declared records for the occurrence fail closed to
 * `unavailable`: chronology is not identity.
 */
function classifyDeclaredAppliedStop(
	snapshot: RetainedSnapshot,
	applied: AppliedTerminalOutcomeEvidence | undefined,
): PauseCauseCode {
	if (applied === undefined) {
		return "unavailable"
	}
	if (applied.terminalStatus !== APPLIED_STOP_TERMINAL_STATUS) {
		return "unavailable"
	}
	if (applied.stagnationTerminalOutcome !== APPLIED_STOP_TERMINAL_OUTCOME) {
		return "unavailable"
	}
	const snapshotRunId = snapshot.identity.runId
	let declared: AppliedStopEvidence | undefined
	for (const event of snapshot.events) {
		if (event?.event !== "run_abort_requested") {
			continue
		}
		// The request must belong to the SAME execution occurrence as the
		// snapshot's terminal application.
		if (snapshotRunId !== undefined && (event as { runId?: string }).runId !== snapshotRunId) {
			continue
		}
		if (declared !== undefined) {
			// Two requests claim this occurrence: the declared decision is
			// ambiguous and therefore establishes nothing.
			return "unavailable"
		}
		const payload = event.payload as Record<string, unknown>
		// ACT-CLINEMM-TWL-TAC-01-C4 (R03) — THE DECLARED decision fact is the
		// runtime's TYPED stop reason, NEVER the free-form abort prose.
		//
		// The request record's `abortReason` is privacy-redacted by the trace
		// recorder (`[STRING:n]`), so prose can neither be read here nor
		// classify anything; `abortReason` is deliberately NOT consulted. The
		// runtime's own TYPED token (`stopReason`, classified at the stopping
		// authority's own boundary) is the declared decision fact of this
		// occurrence.
		//
		// The completion-gate dead end is re-expressed in its canonical
		// closed form `<prefix>completion_hold_dead_end` — the form the
		// runtime's own token grammar names — so the INSTALLED classifier (and
		// its formal model) stay untouched and fail-closed: origin AND
		// authority AND reason must all match.
		const typedStopReason = typeof payload.stopReason === "string" ? payload.stopReason : undefined
		declared = {
			...(typeof payload.abortOrigin === "string" ? { abortOrigin: payload.abortOrigin } : {}),
			...(typeof payload.stopAuthority === "string" ? { stopAuthority: payload.stopAuthority } : {}),
			...(typedStopReason === "completion_hold_dead_end"
				? { stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}completion_hold_dead_end` }
				: typedStopReason !== undefined
					? { stopReason: typedStopReason }
					: {}),
		}
	}
	if (declared === undefined) {
		return "unavailable"
	}
	return classifyPauseCauseFromAppliedStop(declared)
}

/** The optional bounded stagnation scalars, read only when present. */
function boundedDetailFields(payload: Record<string, unknown> | undefined): Partial<PauseReasonDetail> {
	const finalUnproductiveRounds = readBoundedCount(payload, "stagnationUnproductiveRounds")
	const unproductiveRoundThreshold = readBoundedCount(payload, "stagnationUnproductiveRoundThreshold")
	const episodeRecoveryCharged = readBoundedCount(payload, "stagnationEpisodeInstructionsInjected")
	const episodeRecoveryLimit = readBoundedCount(payload, "stagnationMaxRecoveryInstructions")
	const runRecoveryCharged = readBoundedCount(payload, "stagnationRunInstructionsInjected")
	const runRecoveryLimit = readBoundedCount(payload, "stagnationMaxTotalRecoveryInstructions")
	return {
		...(finalUnproductiveRounds !== undefined ? { finalUnproductiveRounds } : {}),
		...(unproductiveRoundThreshold !== undefined ? { unproductiveRoundThreshold } : {}),
		...(episodeRecoveryCharged !== undefined ? { episodeRecoveryCharged } : {}),
		...(episodeRecoveryLimit !== undefined ? { episodeRecoveryLimit } : {}),
		...(runRecoveryCharged !== undefined ? { runRecoveryCharged } : {}),
		...(runRecoveryLimit !== undefined ? { runRecoveryLimit } : {}),
	}
}
