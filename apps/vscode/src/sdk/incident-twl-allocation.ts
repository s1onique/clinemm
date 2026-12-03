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

import type { TwlAllocationEvidence } from "./task-work-ledger/allocation-evidence"
import { captureTwlAllocationEvidenceForTask } from "./task-work-ledger/session-host"

/**
 * Capture the TWL allocation telemetry for an incident subject.
 *
 * Returns `undefined` ONLY when NO ledger exists for the subject's task.
 * That is the "TWL is not enabled for this task" case, and it is DISTINCT
 * from a ledger whose committed state could not be read: the latter returns
 * a record whose committed block is `null` with a stated reason.
 */
export function captureIncidentTwlAllocation(input: {
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly capturedAt?: string
}): TwlAllocationEvidence | undefined {
	const taskId = input.taskId?.trim()
	if (taskId === undefined || taskId.length === 0) return undefined
	return captureTwlAllocationEvidenceForTask({
		taskId,
		...(input.sessionId !== undefined && input.sessionId.trim().length > 0
			? { sessionId: input.sessionId.trim() }
			: {}),
		...(input.capturedAt !== undefined ? { capturedAt: input.capturedAt } : {}),
	})
}
