/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — abort-ORIGIN classification.
 *
 * WHAT THIS IS
 * ------------
 * A PURE, closed-vocabulary classification of ONE retained fact: the
 * `abortOrigin` the runtime declared at the seam that REQUESTED the abort.
 *
 * WHY IT EXISTS
 * -------------
 * The origin is already RETAINED (`sdk-abort-cause-retention.ts` keeps
 * `attribution.abortOrigin` on the abnormal-terminal snapshot). What was
 * missing is a classification that is REACHABLE from the turn-ownership
 * boundary, so an operator / an incident reader can answer "who ended this
 * run" without reading the raw trace.
 *
 * THIS MODULE CONSTRUCTS NOTHING AND RECORDS NOTHING
 * --------------------------------------------------
 *   - No recorder. It reads the existing retained snapshot.
 *   - No wire field, no state machine, no dispatch mechanism.
 *   - No inference from the terminal status: a run that ended `aborted` is
 *     NOT thereby an operator cancellation. The ONLY input is the declared
 *     origin.
 *
 * THE FOUR FACTS ARE KEPT DISTINCT
 * --------------------------------
 *   - OCCURRENCE  — the run terminated abnormally (`snapshot.status`).
 *   - ORIGIN      — WHO requested it (`snapshot.attribution.abortOrigin`).
 *   - CAUSE       — the bounded `abortReason` on the origin event.
 *   - RECOVERY AUTHORIZATION — NOT decided here. This module says nothing
 *     about whether a successor may be dispatched; that is a separate gate.
 *
 * AN ABSENT ORIGIN STAYS ABSENT
 * ------------------------------
 * A missing or unrecognised origin classifies as `unknown`. It is NEVER
 * back-filled with a guess: a fabricated origin is worse than an absent one.
 */

import type { SdkAbortCauseSnapshot } from "./sdk-abort-cause-retention";

/**
 * The CLOSED set of origin classes.
 *
 * - `operator_explicit_abort` — a host / caller requested the abort
 *   through the public abort API. The operator (or an operator-driven
 *   command) asked for it.
 * - `runtime_internal_abort` — the RUNTIME ended the run on its own terms:
 *   a bounded-recovery controlled stop, the observation-capacity stop, the
 *   loop-detector escalation, session disposal, or a provider failure.
 * - `unknown` — the origin was not retained, or it is not a value the
 *   runtime declares. Nothing is inferred.
 */
export type TurnAbortOriginClass =
	| "operator_explicit_abort"
	| "runtime_internal_abort"
	| "unknown";

/**
 * The runtime's declared origins that mean "A HOST / CALLER ASKED FOR THIS".
 *
 * `explicit_abort_request` is the only one. Every other declared origin is
 * runtime-initiated.
 */
const OPERATOR_EXPLICIT_ORIGINS = new Set<string>(["explicit_abort_request"]);

/**
 * The runtime's declared origins that mean "THE RUNTIME ENDED THE RUN".
 *
 * The set is closed and mirrors `ModelBehaviorTraceAbortOrigin`. A value
 * that is not in either set classifies as `unknown`.
 */
const RUNTIME_INTERNAL_ORIGINS = new Set<string>([
	"runtime_controlled_stop",
	"loop_detector_escalation",
	"session_disposal",
	"provider_exception",
]);

/**
 * Classify ONE declared abort origin.
 *
 * The ONLY input is the declared origin. The terminal status, the terminal
 * path and the error identity are deliberately NOT consulted: they describe
 * WHAT the run ended as, not WHO ended it.
 */
export function classifyAbortOrigin(
	origin: string | undefined,
): TurnAbortOriginClass {
	if (origin === undefined) {
		return "unknown";
	}
	if (OPERATOR_EXPLICIT_ORIGINS.has(origin)) {
		return "operator_explicit_abort";
	}
	if (RUNTIME_INTERNAL_ORIGINS.has(origin)) {
		return "runtime_internal_abort";
	}
	return "unknown";
}

/**
 * Classify the origin carried by a retained abnormal-terminal snapshot.
 */
export function classifySnapshotAbortOrigin(
	snapshot: SdkAbortCauseSnapshot | undefined,
): TurnAbortOriginClass {
	return classifyAbortOrigin(snapshot?.attribution.abortOrigin);
}

/**
 * Classify the origin retained for ONE session.
 *
 * The MOST RECENT snapshot for that session is the one that describes the
 * run that ended last; an older snapshot must never be presented as the
 * current one. A session with no retained snapshot classifies as `unknown`.
 */
export function classifyRetainedAbortOriginForSession(
	sessionId: string,
	snapshots: readonly SdkAbortCauseSnapshot[],
): TurnAbortOriginClass {
	for (let index = snapshots.length - 1; index >= 0; index--) {
		const snapshot = snapshots[index];
		if (snapshot?.identity.sessionId === sessionId) {
			return classifySnapshotAbortOrigin(snapshot);
		}
	}
	return "unknown";
}
