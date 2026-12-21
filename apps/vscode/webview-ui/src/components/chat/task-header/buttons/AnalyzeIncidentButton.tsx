import { cn } from "@heroui/react"
import { EmptyRequest } from "@shared/proto/cline/common"
import { ChartNoAxesCombined } from "lucide-react"
import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { UiServiceClient } from "@/services/grpc-client"

/**
 * ACT-CLINEMM-TDP-04-UI — the operator "Analyze Incident…" action.
 *
 * THE SEPARATION FROM THE BUG BUTTON
 * ----------------------------------
 *
 * The incumbent bug (Report Task Problem) button is the ONE-CLICK incident
 * capture/persistence action. It stays EXACTLY as it was: no file chooser, no
 * analysis, no change of semantics. This button is a SEPARATE, additive
 * operator action that analyzes a PREVIOUSLY EXPORTED incident.
 *
 * WHAT THIS COMPONENT OWNS — AND WHAT IT DOES NOT
 * -----------------------------------------------
 *
 * It owns ONE operator intent: an `EmptyRequest` to the narrow host RPC. It
 * sends NO path, NO ordinal and NO content, and it opens NO dialog itself: the
 * extension host owns the native Open dialog, the Quick Pick, the bounded
 * local read, the qualified TDP-04 profiler and the report document.
 *
 * The component's in-flight flag is LOCAL and REQUEST-SCOPED to this button:
 * it is NOT the capture acknowledgement store and it is NOT keyed by task —
 * the analysis subject is the file the operator selects, independent of any
 * active task. The flag is cleared in the `finally` of the request's OWN
 * settlement, so a stale or late response can neither disable a subsequent
 * operation nor re-enable a newer one.
 */
const AnalyzeIncidentButton: React.FC<{
	className?: string
}> = ({ className }) => {
	const [inFlightRequestId, setInFlightRequestId] = useState<string | undefined>(undefined)
	const inFlight = inFlightRequestId !== undefined

	const handleClick = useCallback(() => {
		if (inFlight) {
			return
		}
		// Mint the request identity BEFORE sending so a LATE response for an
		// older request settles nothing that belongs to a newer request.
		const requestId = `analyze-incident-${Date.now()}-${Math.random().toString(36).slice(2)}`
		setInFlightRequestId(requestId)
		void UiServiceClient.analyzeIncident(EmptyRequest.create({}))
			.catch((err) => {
				console.error("[TDP04-UI] analyze incident request failed", err)
			})
			.finally(() => {
				// The request SETTLED (opened / cancelled / busy / failed): the
				// SAME mounted button is available again.
				setInFlightRequestId((current) => (current === requestId ? undefined : current))
			})
	}, [inFlight])

	return (
		<div className={cn("flex items-center gap-1", className)}>
			<Tooltip>
				<TooltipContent side="bottom">
					<span>Analyze Incident…</span>
				</TooltipContent>
				<TooltipTrigger>
					<Button
						aria-label="Analyze Incident…"
						disabled={inFlight}
						onClick={(e) => {
							// The toolbar sits inside the task-header title element,
							// whose onClick/keyDown toggle the header. A click here
							// must neither toggle the header nor reach any ancestor
							// handler.
							e.preventDefault()
							e.stopPropagation()
							handleClick()
						}}
						onKeyDown={(e) => {
							// Enter/Space on the button would otherwise bubble to the
							// header's ancestor keydown toggle.
							e.stopPropagation()
						}}
						size="icon"
						variant="icon">
						<ChartNoAxesCombined />
					</Button>
				</TooltipTrigger>
			</Tooltip>
		</div>
	)
}

export default AnalyzeIncidentButton
