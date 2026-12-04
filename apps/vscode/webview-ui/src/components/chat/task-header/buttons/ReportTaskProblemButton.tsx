import { cn } from "@heroui/react"
import { BugIcon } from "lucide-react"
import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UiServiceClient } from "@/services/grpc-client"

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
	const [inFlight, setInFlight] = useState(false)
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
	// the acknowledgement is BOUND TO THE TASK it describes.
	//
	// The pre-correction code kept a bare string. After a task switch
	// the OLD task's success was still on screen, and it read as the
	// outcome of the CURRENT task. The acknowledgement therefore
	// carries the task it belongs to and is only shown for that task.
	//
	// ACT-CLINEMM-TEL-04 (W4): the acknowledgement is the HOST's
	// authoritative statement, in two parts:
	//
	//   headline — the one-line statement shown inline,
	//   details  — the full gap report, shown in the existing tooltip.
	//
	// The component never counts gaps, never classifies loss and never
	// re-derives completeness: it renders what the host reported.
	const [acknowledgement, setAcknowledgement] = useState<
		{ taskId: string | undefined; headline: string; details: string } | undefined
	>()
	const { currentTaskItem, diagnosticStatus } = useExtensionState()
	const observedTaskId = currentTaskItem?.id

	const handleClick = useCallback(() => {
		if (inFlight) {
			return
		}
		setInFlight(true)
		setAcknowledgement({ taskId: observedTaskId, headline: "Capture in progress", details: "Capture in progress" })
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
				const message = response.message ?? ""
				const details = message.length > 0 ? message : `Capture returned ${response.status}`
				setAcknowledgement({
					taskId: observedTaskId,
					headline:
						response.status === "persistence_failed"
							? `Capture failed: ${response.message}`
							: response.status === "partial_capture"
								? message.split("\n")[0] || details
								: // A COMPLETE capture keeps the existing
									// operator-facing phrasing; the host's
									// fuller statement is the disclosure.
									`Capture retained (${response.incidentId})`,
					details,
				})
			})
			.catch((err) => {
				console.error("[TEL02] report task problem request failed", err)
				setAcknowledgement({
					taskId: observedTaskId,
					headline: "Capture failed: the request could not be delivered",
					details: "Capture failed: the request could not be delivered",
				})
			})
			.finally(() => {
				setInFlight(false)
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
			{visibleAcknowledgement && (
				<span
					className="text-xs opacity-80"
					data-testid="report-task-problem-acknowledgement"
					title={visibleAcknowledgement.details}>
					{visibleAcknowledgement.headline}
					{/* The gap report is inspectable inline, so the operator
					    does not have to find a diagnostics surface to learn
					    WHAT is missing and WHY. */}
					{visibleAcknowledgement.details.includes("\n") && (
						<>
							<details className="mt-1">
								<summary className="cursor-pointer opacity-80">Capture gaps</summary>
								<pre className="whitespace-pre-wrap text-xs" data-testid="report-task-problem-gap-report">
									{visibleAcknowledgement.details}
								</pre>
							</details>
						</>
					)}
				</span>
			)}
		</div>
	)
}

export default ReportTaskProblemButton
