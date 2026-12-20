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
import type { AppliedTerminalOutcomeEvidence, PauseCauseResolution, PauseReasonDetail } from "@shared/pause-reason"
import {
	APPLIED_STOP_TERMINAL_OUTCOME,
	classifyPauseCauseFromAppliedTerminalOutcome,
	classifyPauseCauseFromWriter,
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
			? lastRequestPayload(snapshot)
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

/** The payload of the snapshot's single most-recent request record, if any. */
function lastRequestPayload(snapshot: RetainedSnapshot): Record<string, unknown> | undefined {
	for (let index = snapshot.events.length - 1; index >= 0; index--) {
		const event = snapshot.events[index]
		if (event?.event === "run_abort_requested") {
			return event.payload as Record<string, unknown>
		}
	}
	return undefined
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
			return { cause: "unavailable" }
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
