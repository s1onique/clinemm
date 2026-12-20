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
import type { AppliedStopEvidence, PauseCauseResolution, PauseReasonDetail } from "@shared/pause-reason"
import {
	classifyPauseCauseFromAppliedStop,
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
export function getRetainedAppliedStopEvidence(sessionId: string): AppliedStopEvidence | undefined {
	try {
		const snapshots = getSdkAbortCauseSnapshots()
		let snapshot: (typeof snapshots)[number] | undefined
		for (let index = snapshots.length - 1; index >= 0; index--) {
			if (snapshots[index]?.identity.sessionId === sessionId) {
				snapshot = snapshots[index]
				break
			}
		}
		if (snapshot === undefined) {
			return undefined
		}
		let abortOrigin: string | undefined
		let stopAuthority: string | undefined
		let stopReason: string | undefined
		let stagnationPayload: Record<string, unknown> | undefined
		for (const event of snapshot.events) {
			if (event.event !== "run_abort_requested") {
				continue
			}
			const payload = event.payload as Record<string, unknown>
			// The MOST RECENT applied abort request describes the stop that
			// ended the run — an older request cannot describe it.
			if (typeof payload.abortOrigin === "string") {
				abortOrigin = payload.abortOrigin
			}
			if (typeof payload.stopAuthority === "string") {
				stopAuthority = payload.stopAuthority
			}
			if (typeof payload.stopReason === "string") {
				stopReason = payload.stopReason
			}
			stagnationPayload = payload
		}
		if (abortOrigin === undefined && stopReason === undefined) {
			return undefined
		}
		const detail = buildAppliedStopDetail(stopReason, stagnationPayload)
		return {
			...(abortOrigin !== undefined ? { abortOrigin } : {}),
			...(stopAuthority !== undefined ? { stopAuthority } : {}),
			...(stopReason !== undefined ? { stopReason } : {}),
			...(detail !== undefined ? { detail } : {}),
		}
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
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined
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
 * ACT-CLINEMM-OPD-01 — resolve the pause cause for ONE committed `resumable`
 * transition, from the authoritative evidence the host actually holds.
 *
 * The order is fixed and fail-closed:
 *   1. the committed WRITER IDENTITY (an operator interruption is conclusive
 *      on its own);
 *   2. for a RUNTIME interruption, the APPLIED stop evidence retained for
 *      the session the transition belongs to;
 *   3. otherwise `undefined` — the tracker degrades explicitly to
 *      `unavailable`.
 *
 * The `sessionId` is read by the caller from the ACTIVE session at the
 * moment of the committed write, so a late or foreign transition cannot be
 * attributed to another session's retained stop.
 */
export function resolvePauseCauseForWriter(writerId: string, sessionId: string | undefined): PauseCauseResolution | undefined {
	const fromWriter = classifyPauseCauseFromWriter(writerId)
	if (fromWriter !== undefined) {
		return { cause: fromWriter }
	}
	if (writerId !== RUNTIME_INTERRUPTION_WRITER || sessionId === undefined) {
		return undefined
	}
	const evidence = getRetainedAppliedStopEvidence(sessionId)
	const cause = classifyPauseCauseFromAppliedStop(evidence)
	return {
		cause,
		...(evidence?.detail !== undefined ? { detail: evidence.detail } : {}),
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
