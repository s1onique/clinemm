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
