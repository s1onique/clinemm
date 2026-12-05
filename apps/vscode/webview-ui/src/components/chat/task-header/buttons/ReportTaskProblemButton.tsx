import { cn } from "@heroui/react"
import { BugIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UiServiceClient } from "@/services/grpc-client"
import {
	beginIncidentCapture,
	settleIncidentCapture,
	useIncidentCaptureAcknowledgement,
} from "../incidentCaptureAcknowledgementStore"
import { acknowledgementFor } from "../incidentCaptureAcknowledgementText"

/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The ONE-CLICK "Report Task Problem" action.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02):
 *
 * The click now CAPTURES the incident rather than exporting it:
 *
 *   capture  ->  persistence  ->  acknowledgement  ->  later inspection
 *
 * The single click seals and persists the evidence. It never opens a
 * destination dialog: the operator must be able to preserve the
 * evidence without navigating a workflow.
 *
 * THE OBSERVED SUBJECT
 * --------------------
 *
 * The request carries the task the operator was LOOKING AT when they
 * clicked. That identity is captured HERE, at click time, because the
 * host's active task can change before the request is processed — and
 * the host must never silently substitute a different subject for the
 * one the operator reported.
 *
 * The id is DIAGNOSTIC-ONLY. It selects which evidence is sealed and
 * nothing else.
 *
 * THE TRUTHFUL ACKNOWLEDGEMENT (W5.1 / W5.2)
 * ------------------------------------------
 *
 * The button reports what ACTUALLY happened and nothing more:
 *
 *   - "Capture in progress" while the request is in flight,
 *   - "Capture retained" when the incident is durable, with its id, and
 *   - "Capture failed" when it is not, with the reason.
 *
 * The recording status (recording active / partial diagnostic
 * availability) comes from the host through the existing state surface.
 */
const ReportTaskProblemButton: React.FC<{
	className?: string
}> = ({ className }) => {
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.3):
	// the acknowledgement NO LONGER lives in this component's local
	// state.
	//
	// This component is only MOUNTED while the task header is EXPANDED,
	// so local state was DESTROYED by a header collapse — the operator
	// lost the acknowledgement of a capture that had actually been
	// sealed and persisted on disk.
	//
	// The acknowledgement now lives in a task-scoped store that
	// survives the collapse, a task switch and an in-flight capture
	// whose response arrives after the header was collapsed. It is
	// TRANSIENT PRESENTATION STATE, never an incident store: it holds no
	// evidence, it is bounded, and it does not survive a webview reload
	// (so persistence can never be reconstructed from UI-local state).
	const { currentTaskItem, diagnosticStatus } = useExtensionState()
	const observedTaskId = currentTaskItem?.id
	const acknowledgement = useIncidentCaptureAcknowledgement(observedTaskId)

	// ACT-CLINEMM-TEL-05 (W2.3): the in-flight flag is PER OBSERVED TASK.
	//
	// The predecessor kept one boolean for the whole component, so a
	// capture for task A kept the button disabled after the operator
	// switched to task B. The flag is now reset when the observed task
	// changes, so the operator can capture for whichever task they are
	// looking at.
	//
	// It stays LOCAL (not store-derived) on purpose: the store keeps the
	// PENDING state across a header collapse, so a store-derived flag
	// would lock the operator out of a fresh capture for a task whose
	// previous request never settled. The stale-response guard lives in
	// the store (the request identity), not in this flag.
	const [inFlightTaskId, setInFlightTaskId] = useState<string | undefined>(undefined)
	const inFlight = inFlightTaskId !== undefined && inFlightTaskId === observedTaskId

	useEffect(() => {
		// The observed task changed: the previous task's request is no
		// longer the operator's subject.
		setInFlightTaskId(undefined)
	}, [observedTaskId])

	const handleClick = useCallback(() => {
		if (inFlight) {
			return
		}
		setInFlightTaskId(observedTaskId ?? "")
		// The request identity is minted BEFORE the request is sent, so
		// a LATE response for an OLDER request can never overwrite the
		// newer acknowledgement.
		const { requestId } = beginIncidentCapture(observedTaskId ?? "")
		void UiServiceClient.reportTaskProblem({ observedTaskId: observedTaskId ?? "" })
			.then((response) => {
				// The acknowledgement is the HOST's truthful statement of
				// what happened. It is never embellished here.
				//
				// ACT-CLINEMM-TEL-04 (W4): for an INCOMPLETE capture the
				// host's message already names every gap, its reason, its
				// identity scope, its record counts and whether record
				// loss is established. The headline is therefore taken
				// VERBATIM from the host, so the gap count the operator
				// reads can never disagree with the archive.
				//
				// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the status
				// mapping is EXPLICIT. Only `persisted` may claim a
				// retained capture; every other status — including an
				// UNRECOGNIZED one — keeps its own truthful wording.
				const text = acknowledgementFor(response)
				settleIncidentCapture(observedTaskId ?? "", requestId, {
					status: response.status,
					incidentId: response.incidentId,
					gapCount: response.gapCount,
					headline: text.headline,
					details: text.details,
				})
			})
			.catch((err) => {
				console.error("[TEL02] report task problem request failed", err)
				settleIncidentCapture(observedTaskId ?? "", requestId, {
					status: "request_failed",
					headline: "Capture failed: the request could not be delivered",
					details: "Capture failed: the request could not be delivered",
				})
			})
	}, [inFlight, observedTaskId])

	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
	// "Recording active" is claimed ONLY when the host says the
	// capture is actually recording.
	const recordingLabel = diagnosticStatus
		? diagnosticStatus.recordingActive
			? diagnosticStatus.partialAvailability
				? "Partial diagnostic availability"
				: "Recording active"
			: "Recording inactive"
		: undefined

	// The acknowledgement is VISIBLE, not only reachable by hovering.
	//
	// ACT-CLINEMM-TEL-04 (W4): the visible text is the host's HEADLINE
	// and the disclosure is the host's FULL report. The component
	// renders both verbatim; it never counts, classifies or re-derives.
	//
	// ACT-CLINEMM-TEL-05 (W2.1): the acknowledgement is NO LONGER
	// rendered here. The verbose inline text consumed the whole toolbar
	// width, and the disclosure it carried could not be opened
	// independently of the ancestor task-header toggle.
	//
	// The compact indicator and the details panel are rendered by
	// `IncidentCaptureStatus`, which `TaskHeader` places OUTSIDE the
	// task-header title element. That placement is what makes the
	// disclosure structurally independent of the header toggle.
	const visibleAcknowledgement = acknowledgement && acknowledgement.taskId === observedTaskId ? acknowledgement : undefined

	const tooltip = [recordingLabel, visibleAcknowledgement?.details].filter(Boolean).join(" — ") || "Report Task Problem"

	return (
		<div className={cn("flex items-center gap-1", className)}>
			<Tooltip>
				<TooltipContent side="bottom">
					<span className="whitespace-pre-line">{tooltip}</span>
				</TooltipContent>
				<TooltipTrigger>
					<Button
						aria-label="Report Task Problem"
						disabled={inFlight}
						onClick={(e) => {
							e.preventDefault()
							e.stopPropagation()
							handleClick()
						}}
						size="icon"
						variant="icon">
						<BugIcon />
					</Button>
				</TooltipTrigger>
			</Tooltip>
		</div>
	)
}

export default ReportTaskProblemButton
