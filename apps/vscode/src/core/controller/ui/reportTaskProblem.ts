import { ReportTaskProblemRequest, ReportTaskProblemResponse } from "@shared/proto/cline/ui"
import { persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import { recordManualCaptureOutcome } from "@/sdk/diagnostic-status"
import { buildIncidentGapAcknowledgement } from "@/sdk/incident-gap-report"
import { captureManualIncident } from "@/sdk/manual-incident-capture"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from "../index"

/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02)
 *
 * The webview -> extension-host entry point for a MANUAL incident
 * capture.
 *
 * THE SEPARATION
 * --------------
 *
 *   capture  ->  persistence  ->  acknowledgement  ->  later inspection
 *
 * This handler owns the FIRST THREE stages. It deliberately does NOT
 * open a destination dialog: the operator's single click must PRESERVE
 * the evidence, and the export is a SEPARATE, later action.
 *
 * THE SUBJECT BINDING
 * -------------------
 *
 * The predecessor sent an `EmptyRequest` and the host resolved
 * `controller.task?.taskId` at REQUEST-PROCESSING time. Between the
 * operator's click and the processing of the request the host's active
 * task can change, so the host silently substituted a DIFFERENT
 * subject and the operator's actual subject was never exported.
 *
 * The request now carries the OPERATOR-OBSERVED subject, captured at
 * CLICK time in the webview. The host still resolves its own subject
 * independently, and a DISAGREEMENT is preserved and reported: the
 * evidence is scoped against the observed subject and the mismatch is
 * stated, never silently resolved.
 *
 * The observed id is DIAGNOSTIC-ONLY. It never influences execution
 * authority: it selects which evidence is sealed, nothing else.
 *
 * NOTHING is transmitted. There is no network call on this path.
 */
export async function reportTaskProblem(
	controller: Controller,
	request: ReportTaskProblemRequest,
): Promise<ReportTaskProblemResponse> {
	try {
		const observedTaskId = request?.observedTaskId?.trim() ? request.observedTaskId.trim() : undefined
		const hostResolvedTaskId = controller.task?.taskId

		const result = await captureManualIncident({
			operatorObservedTaskId: observedTaskId,
			hostResolvedTaskId,
			// ACT-CLINEMM-TEL-04 (W1): the LIVE execution authority.
			//
			// Without it the capture could only ever bind a task id, so
			// the legacy joins reported `no_identity` even while the
			// host held the very execution that produced the evidence.
			// The capture still refuses to attribute it to a different
			// subject task, so this can never cross task authority.
			liveIdentity: controller.getLiveExecutionIdentity(),
			// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03
			// (DEC-01-C3) — SUBJECT-IDENTITY AMENDMENT: the CAPTURE-TIME
			// DECISION SNAPSHOT reader.
			//
			// It reaches the REQUESTED session's runtime, so a manual
			// incident taken while the task is still EXECUTING carries
			// the ACTUAL CURRENTLY RETAINED DEC-01 decision history and
			// accounting OF THAT SESSION. When the requested session
			// cannot reach a live runtime, the capture records an
			// EXPLICIT unavailability — the currently active session's
			// evidence is NEVER substituted for the subject's own.
			readExecutionStagnationDecisionSnapshot: (sessionId) => controller.getExecutionStagnationDecisionSnapshot(sessionId),
			persist: async (incident) => {
				const persisted = await persistAutomaticIncident(controller.context, incident)
				return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
			},
		})

		Logger.log(`[TEL02] manual incident capture: ${result.stage} (incident=${result.incident?.incidentId ?? "none"})`)

		// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.4):
		// the STRUCTURED gap count.
		//
		// The webview must not parse the human-readable message to learn
		// how many gaps the capture has, and it must not count them
		// itself: the count is derived HERE from the SAME canonical
		// evidence inventory the archive contains, so the compact chip and
		// the archive can never disagree.
		const gapCount = result.incident ? buildIncidentGapAcknowledgement(result.incident).gapCount : 0

		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W5.2):
		// record the outcome as HOST state, so the acknowledgement
		// survives a webview reload and is never lost.
		recordManualCaptureOutcome({
			outcome:
				result.stage === "partial_capture"
					? "partial_capture"
					: result.stage === "persistence_failed"
						? "persistence_failed"
						: "persisted",
			incidentId: result.incident?.incidentId ?? "",
			message: result.message,
		})

		return ReportTaskProblemResponse.create({
			status: result.stage,
			incidentId: result.incident?.incidentId ?? "",
			message: result.message,
			gapCount,
		})
	} catch (error) {
		// A capture failure MUST NOT be silent, but it also MUST NOT
		// throw an unhandled rejection into the webview bridge.
		const message = error instanceof Error ? error.message : String(error)
		Logger.error(`[TEL02] reportTaskProblem request failed: ${message}`)
		return ReportTaskProblemResponse.create({
			status: "persistence_failed",
			incidentId: "",
			message: `The incident could not be captured: ${message}`,
		})
	}
}
