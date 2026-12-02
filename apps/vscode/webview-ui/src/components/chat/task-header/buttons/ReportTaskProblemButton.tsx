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
	const [acknowledgement, setAcknowledgement] = useState<string | undefined>()
	const { currentTaskItem, diagnosticStatus } = useExtensionState()
	const observedTaskId = currentTaskItem?.id

	const handleClick = useCallback(() => {
		if (inFlight) {
			return
		}
		setInFlight(true)
		setAcknowledgement("Capture in progress")
		void UiServiceClient.reportTaskProblem({ observedTaskId: observedTaskId ?? "" })
			.then((response) => {
				// The acknowledgement is the HOST's truthful statement of
				// what happened. It is never embellished here.
				setAcknowledgement(
					response.status === "persisted"
						? `Capture retained (${response.incidentId})`
						: response.status === "partial_capture"
							? `Capture retained with gaps (${response.incidentId})`
							: response.status === "persistence_failed"
								? `Capture failed: ${response.message}`
								: response.message,
				)
			})
			.catch((err) => {
				console.error("[TEL02] report task problem request failed", err)
				setAcknowledgement("Capture failed: the request could not be delivered")
			})
			.finally(() => {
				setInFlight(false)
			})
	}, [inFlight, observedTaskId])

	const recordingLabel = diagnosticStatus
		? diagnosticStatus.partialAvailability
			? "Partial diagnostic availability"
			: "Recording active"
		: undefined

	const tooltip = [recordingLabel, acknowledgement].filter(Boolean).join(" — ") || "Report Task Problem"

	return (
		<Tooltip>
			<TooltipContent side="bottom">{tooltip}</TooltipContent>
			<TooltipTrigger className={cn("flex items-center", className)}>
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
	)
}

export default ReportTaskProblemButton
