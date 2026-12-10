/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE CAPTURE-TIME DECISION SNAPSHOT ACQUISITION.
 *
 * WHY THIS MODULE EXISTS
 * -----------------------
 *
 * The incumbent DEC-01 decision history is published ONLY on the runtime's
 * TERMINAL channels (the abort-request boundary and the terminal-disposition
 * boundary). A MANUAL incident captured while the task is still EXECUTING
 * therefore carried no decision history at all, because no controlled stop
 * had happened yet.
 *
 * The pre-correction attempt published a snapshot on the ORDINARY
 * `model_request_start` boundary instead. That had three defects:
 *
 *   1. a MATERIALITY GATE suppressed ordinary accounting changes, so the
 *      latest exported counters could be STALE;
 *   2. a RECORD-KIND FILTER excluded the ordinary round observations, the
 *      accounting transitions and the recovery evaluations; and
 *   3. a PUBLICATION CURSOR advanced ACROSS the omitted records, so the
 *      archive could not reconstruct the complete retained sequence.
 *
 * This module replaces that periodic publication with ONE acquisition, taken
 * at the MANUAL CAPTURE BOUNDARY, of the ACTUAL CURRENTLY RETAINED records.
 *
 * IT REUSES THE INCUMBENT MACHINERY
 * ---------------------------------
 *
 *   - the incumbent decision history buffer and the incumbent accounting
 *     are read through the runtime's public read surface;
 *   - the incumbent `buildExecutionStagnationDecisionSnapshot` builder
 *     performs the projection;
 *   - the incumbent privacy projection and the incumbent archive
 *     inventory/export machinery carry the result into the ZIP.
 *
 * It introduces NO new collector, NO new recorder, NO new event kind and NO
 * new retention policy.
 *
 * THE HONESTY CONTRACT
 * --------------------
 *
 *   - it observes the LIVE runtime ONLY: it never falls back to the last
 *     PUBLISHED snapshot and never substitutes a foreign runtime's state,
 *     so an unavailable runtime yields an EXPLICIT unavailability rather
 *     than a stale value;
 *   - it captures ONCE, at the capture boundary, so the incident carries the
 *     state that was observed AT THE CAPTURE and the later export
 *     serializes that captured evidence instead of querying the runtime
 *     again;
 *   - it does NOT mutate execution or observation state: it only READS the
 *     runtime's decision history and accounting.
 */

import type { ExecutionStagnationDecisionSnapshot } from "@cline/shared"

export type { ExecutionStagnationDecisionSnapshot }

/**
 * The captured decision snapshot.
 */
export interface ExecutionStagnationDecisionEvidence {
	readonly snapshot: ExecutionStagnationDecisionSnapshot
}

/**
 * The captured ABSENCE of the decision snapshot.
 *
 * It states UNOBSERVABILITY. It never claims the accounting was zero and
 * never presents an older snapshot as the current one.
 */
export interface ExecutionStagnationDecisionAbsence {
	readonly reason: string
}

/**
 * The result of one capture of the DEC-01 decision snapshot.
 */
export type ExecutionStagnationDecisionCaptureResult =
	| { readonly evidence: ExecutionStagnationDecisionEvidence; readonly absence?: undefined }
	| { readonly absence: ExecutionStagnationDecisionAbsence; readonly evidence?: undefined }

/**
 * The truthful reason published when no live runtime could be reached at
 * the capture boundary.
 *
 * It is deliberately explicit that NO snapshot was observed. It never
 * claims the decision state was empty, and it never substitutes an older
 * snapshot for the current one.
 */
export const EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON =
	"no live runtime could be reached at the capture boundary, so the execution-stagnation decision history and accounting were not observed"

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * The truthful reason published when the reader returned a snapshot that
 * does NOT belong to the requested session.
 *
 * It names the CONFLICT explicitly, so a reader never mistakes a foreign
 * runtime's evidence for the subject's own. The subject's decision state
 * was NOT observed, and this reason says exactly that.
 */
export const EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON =
	"the reader returned a decision snapshot that does not belong to the requested session, so the execution-stagnation decision history and accounting of the requested session were not observed"

/**
 * The truthful reason published when the decision snapshot was NOT
 * CAPTURED for this incident at all.
 *
 * A HISTORICAL incident that predates the canonical decision acquisition
 * belongs to this class: the acquisition never happened for it, so the
 * runtime's presence at that moment was never observed. Reporting the
 * unavailable-at-the-moment class for it would claim the runtime was
 * ABSENT when the historical incident was captured — a claim nothing
 * observed.
 */
export const EXECUTION_STAGNATION_DECISION_NOT_CAPTURED_REASON =
	"the execution-stagnation decision snapshot was not captured for this incident, so the decision history and accounting were never observed for it"

/**
 * The READER the acquisition uses to reach the live runtime.
 *
 * It is INJECTED rather than imported, so the acquisition depends on the
 * host's runtime seam and not on a global singleton, and so a test can
 * supply the real runtime directly.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * The reader is called with the REQUESTED session and MUST resolve THAT
 * session — never whichever session happens to be active. It returns
 * `undefined` when the requested session cannot reach a live runtime.
 */
export type ExecutionStagnationDecisionSnapshotReader = (
	sessionId: string | undefined,
) => ExecutionStagnationDecisionSnapshot | undefined

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * Whether a snapshot's OWN session identity matches the requested one.
 *
 * The snapshot carries the host-owned session identity it was observed
 * under. A snapshot WITHOUT a session identity names no session, so it
 * cannot be attributed to the requested one and is REJECTED: an
 * unattributed snapshot is exactly the foreign evidence this amendment
 * forbids.
 *
 * The comparison is exact. The requested session is compared as the
 * captured subject named it, so a reader that answered for ANOTHER
 * session is detected rather than accepted.
 */
function snapshotMatchesRequestedSession(
	snapshot: ExecutionStagnationDecisionSnapshot,
	requestedSessionId: string | undefined,
): boolean {
	if (typeof requestedSessionId !== "string" || requestedSessionId.length === 0) {
		// No requested session: there is no session to attribute the
		// snapshot to. The subject is unbound, so the acquisition binds
		// nothing.
		return false
	}
	if (typeof snapshot.sessionId !== "string" || snapshot.sessionId.length === 0) {
		// The snapshot names NO session: it cannot be attributed.
		return false
	}
	return snapshot.sessionId === requestedSessionId
}

/**
 * Capture the DEC-01 decision snapshot ONCE, at the capture boundary.
 *
 * The result is a COPY: a later mutation or eviction of the runtime's
 * decision history cannot change what the incident retained.
 *
 * The reader is called with the CAPTURED session. When it yields no
 * snapshot, the result is an EXPLICIT absence — never a fallback to an
 * older snapshot and never a zeroed accounting.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * The returned snapshot is ACCEPTED only when its OWN session identity
 * matches the REQUESTED one. A snapshot that names no session, or names
 * a DIFFERENT session, is REJECTED here and reported as an EXPLICIT
 * unavailability: the acquisition boundary is where foreign runtime
 * evidence would otherwise enter the incident, so it is where the
 * rejection belongs.
 */
export function captureExecutionStagnationDecisionSnapshot(
	reader: ExecutionStagnationDecisionSnapshotReader,
	sessionId: string | undefined,
): ExecutionStagnationDecisionCaptureResult {
	let snapshot: ExecutionStagnationDecisionSnapshot | undefined
	try {
		snapshot = reader(sessionId)
	} catch {
		// A read failure is an absence, never a partial claim.
		return { absence: { reason: EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON } }
	}
	if (snapshot === undefined) {
		return { absence: { reason: EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON } }
	}
	if (!snapshotMatchesRequestedSession(snapshot, sessionId)) {
		// The snapshot does not belong to the requested session. It is
		// REJECTED: it must never enter this incident as the subject's
		// own decision evidence.
		return { absence: { reason: EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON } }
	}
	return { evidence: { snapshot } }
}
