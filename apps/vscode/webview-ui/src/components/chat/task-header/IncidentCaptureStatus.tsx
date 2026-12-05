/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.1/W2.2/W2.5)
 *
 * The compact incident-state indicator and the capture-details panel.
 *
 * STRUCTURAL INDEPENDENCE
 * -----------------------
 *
 * This component is rendered by `TaskHeader` OUTSIDE the task-header
 * title element, which carries the ancestor `onClick={toggleTaskExpanded}`
 * and the ancestor `onKeyDown` handler. The predecessor rendered the
 * capture-gap disclosure INSIDE that ancestor, so activating it bubbled
 * into the header toggle: the header collapsed, the disclosure subtree
 * was unmounted with it, and the operator saw a disclosure that "did not
 * expand".
 *
 * Because the control lives OUTSIDE the ancestor, the disclosure is
 * structurally independent: activating it can neither toggle the task
 * header nor start another capture, and selecting text inside the panel
 * cannot collapse the header either.
 *
 * HOST-DERIVED TRUTHFULNESS
 * -------------------------
 *
 * The compact label is derived ONLY from the host's structured response
 * fields (status and gap count). The webview never counts gaps, never
 * classifies record loss and never parses the human-readable report.
 */
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import React, { useCallback } from "react"
import { cn } from "@/lib/utils"
import {
	setIncidentCaptureDisclosureOpen,
	useIncidentCaptureAcknowledgement,
	useIncidentCaptureDisclosureOpen,
} from "./incidentCaptureAcknowledgementStore"
import { compactLabelFor } from "./incidentCaptureAcknowledgementText"

const IncidentCaptureStatus: React.FC<{
	/** The task whose capture state is displayed. */
	taskId: string | undefined
	className?: string
}> = ({ taskId, className }) => {
	const acknowledgement = useIncidentCaptureAcknowledgement(taskId)
	const disclosureOpen = useIncidentCaptureDisclosureOpen(taskId)

	const toggleDisclosure = useCallback(() => {
		if (!taskId) {
			return
		}
		setIncidentCaptureDisclosureOpen(taskId, !disclosureOpen)
	}, [taskId, disclosureOpen])

	if (!acknowledgement) {
		return null
	}

	const pending = acknowledgement.state === "pending"
	const label = pending
		? "Capturing…"
		: compactLabelFor({
				status: acknowledgement.status,
				gapCount: acknowledgement.gapCount,
			})

	return (
		<div className={cn("flex flex-col items-end gap-1", className)} data-testid="incident-capture-status">
			{/* The compact indicator. It is a BUTTON, not a <summary>, so it
			    has real keyboard semantics and an accurate expanded state. */}
			<button
				aria-controls="incident-capture-details-panel"
				aria-expanded={disclosureOpen}
				aria-label={`Capture details — ${label}`}
				className="flex items-center gap-1 rounded-sm px-1 py-0.5 text-xs opacity-80 hover:opacity-100"
				data-testid="report-task-problem-status"
				onClick={toggleDisclosure}
				onKeyDown={(e) => {
					// ACT-CLINEMM-TEL-05 (W2.2): the disclosure is operable
					// with Enter and Space, and the activation never
					// reaches an ancestor key handler (which would toggle
					// the task header). `preventDefault` suppresses the
					// browser's synthetic click for Space, so exactly ONE
					// toggle happens.
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault()
						e.stopPropagation()
						toggleDisclosure()
					}
				}}
				type="button">
				<span data-testid="report-task-problem-status-label">{label}</span>
				{disclosureOpen ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
			</button>
			{/* The panel. It is ALWAYS in the DOM (so the host's report is
			    inspectable by assistive technology and by tests) and it is
			    VISIBLE only when the operator opened it. */}
			<div
				className={cn(
					"max-w-[32rem] rounded-sm border border-vscode-widget-border bg-vscode-editor-background p-2 text-xs",
					disclosureOpen ? "block" : "hidden",
				)}
				data-testid="report-task-problem-details-panel"
				id="incident-capture-details-panel">
				<div data-testid="report-task-problem-acknowledgement">{acknowledgement.headline}</div>
				<pre className="mt-1 whitespace-pre-wrap break-words text-xs" data-testid="report-task-problem-gap-report">
					{acknowledgement.details}
				</pre>
			</div>
		</div>
	)
}

export default IncidentCaptureStatus
