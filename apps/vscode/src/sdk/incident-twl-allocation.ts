/**
 * ACT-CLINEMM-TEL-03 — the CAPTURE BOUNDARY for the TWL allocation
 * telemetry.
 *
 * The Flight Recorder's incident capture is the moment the allocation
 * telemetry is copied out of the ledger. It is a COPY: the incident keeps it,
 * and a later export reads the copy. The export therefore never re-acquires
 * the ledger's CURRENT state for a historical incident.
 *
 * UNAVAILABLE IS EXPLICIT. When the subject carries no task identity, the
 * capture is impossible and `undefined` says so. When the subject HAS a task
 * identity but no ledger exists for it, the capture returns a record whose
 * committed block is `null` with a stated reason — the difference between
 * "there was no ledger" and "the ledger's state could not be read" is
 * preserved.
 */

import {
	TWL_ALLOCATION_ABSENCE_NO_SUBJECT_IDENTITY,
	type TwlAllocationCaptureResult,
} from "./task-work-ledger/allocation-evidence"
import { captureTwlAllocationEvidenceForTask, classifyTwlAllocationAbsenceForTask } from "./task-work-ledger/session-host"

/**
 * Capture the TWL allocation telemetry for an incident subject.
 *
 * THE RESULT IS EITHER EVIDENCE OR AN EXPLICIT ABSENCE.
 *
 * ACT-CLINEMM-TEL-03 (F1): the absence of a retained snapshot does NOT
 * establish that the Task Work Ledger was disabled. The capture therefore
 * returns the evidence when a ledger was OBSERVED, and otherwise returns the
 * classified ABSENCE — which says whether the ledger was positively
 * established as disabled, established as enabled with nothing observed, or
 * simply not observed at all.
 */
export function captureIncidentTwlAllocation(input: {
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly capturedAt?: string
}): TwlAllocationCaptureResult {
	const taskId = input.taskId?.trim()
	if (taskId === undefined || taskId.length === 0) {
		return {
			absence: {
				kind: "UNOBSERVED",
				reason: TWL_ALLOCATION_ABSENCE_NO_SUBJECT_IDENTITY,
			},
		}
	}
	const evidence = captureTwlAllocationEvidenceForTask({
		taskId,
		...(input.sessionId !== undefined && input.sessionId.trim().length > 0 ? { sessionId: input.sessionId.trim() } : {}),
		...(input.capturedAt !== undefined ? { capturedAt: input.capturedAt } : {}),
	})
	if (evidence !== undefined) {
		return { evidence }
	}
	return {
		absence: classifyTwlAllocationAbsenceForTask({
			taskId,
			...(input.sessionId !== undefined && input.sessionId.trim().length > 0 ? { sessionId: input.sessionId.trim() } : {}),
		}),
	}
}
