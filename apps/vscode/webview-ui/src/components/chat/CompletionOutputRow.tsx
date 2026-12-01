import type { ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import { EmptyRequest } from "@shared/proto/cline/common"
import { GitCompareIcon } from "lucide-react"
import { memo, useEffect, useState } from "react"
import { CheckpointsServiceClient } from "@/services/grpc-client"
import { CopyButton } from "../common/CopyButton"
import SuccessButton from "../common/SuccessButton"
import { QuoteButtonState } from "./ChatRow"
import { MarkdownRow } from "./MarkdownRow"
import QuoteButton from "./QuoteButton"
import { TerminalReportFraming } from "./terminalReportFraming"

interface CompletionOutputRowProps {
	text: string
	quoteButtonState: QuoteButtonState
	handleQuoteClick: () => void
	/**
	 * Allows the "View Changes" action inside the card, which opens a
	 * multi-file diff of everything that changed between the latest checkpoint
	 * (taken when the user's last message started the run) and the current
	 * working tree. Only meaningful on the latest, finalized completion row.
	 * The button stays hidden until the host confirms there are changes to
	 * show — no changes (or no checkpoint at all, e.g. a non-git workspace)
	 * simply renders no button.
	 */
	showViewChanges?: boolean
	/**
	 * ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01:
	 *
	 * Authoritative terminal-framing for this row, computed by
	 * `resolveTerminalReportFraming(...)` from the runtime turn phase +
	 * message shape. When `kind === "completed"`, a quiet `✓ Completed`
	 * badge is rendered with `aria-label="Task completed"` and
	 * `title="Task completed successfully"`. When `undefined` the badge is
	 * omitted entirely — the card body still renders (the visual result
	 * boundary stays) but the row does NOT claim "Completed" for any
	 * non-completed runtime state (streaming, awaiting_followup, error,
	 * resumable, idle, partial content, plan mode, etc.).
	 */
	framing?: TerminalReportFraming
	/**
	 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2/W3):
	 *
	 * The HOST-GENERATED ledger telemetry attached to this closing report. It is
	 * rendered as a visually distinct footer BELOW the model's report and is
	 * included in this row's copy action, so the displayed report and its export
	 * carry equivalent telemetry.
	 *
	 * It is NEVER merged into `text`: the model-authored bytes stay exactly as
	 * the model produced them.
	 *
	 * ABSENT means no telemetry was attached (TWL positively disabled, or this
	 * row is not a closing report). An unavailable source is NOT absence — it
	 * arrives here with `availability: "unavailable"` and explicitly says so.
	 */
	telemetryReport?: ClineTerminalTelemetryReport
}

/**
 * Quiet visual cue that the agent's turn ended on this response (act mode):
 * a green-tinted container with a small, muted "Completed" label and a copy
 * button. Deliberately less prominent than the legacy bold "Task Completed"
 * header, since the response might be a question or an interim summary
 * rather than a definitive task completion.
 *
 * ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01: the "Completed" label
 * is now conditional on a runtime-authority `framing` prop. When the
 * authority says the task is not in a terminal-completed state
 * (streaming / awaiting_followup / error / resumable / partial / plan mode),
 * the label is omitted. The card text body still renders — the visual
 * result boundary is preserved — but it no longer claims "Completed" on
 * behalf of states that are not terminal-completed.
 */
export const CompletionOutputRow = memo(
	({ text, quoteButtonState, handleQuoteClick, showViewChanges, framing, telemetryReport }: CompletionOutputRowProps) => {
		const [viewChangesPending, setViewChangesPending] = useState(false)
		// undefined = still checking; the button stays hidden until the host
		// confirms the latest run actually changed files. A count of 0 also
		// covers "no checkpoint to compare against" (non-git workspace, no
		// commits yet, or a comparison failure) — in all of those cases there
		// is nothing to view, so no button is rendered.
		const [hasChanges, setHasChanges] = useState<boolean | undefined>(undefined)

		useEffect(() => {
			// Reset on every re-check so a stale positive answer from a previous
			// evaluation can't flash the button before the host confirms the new
			// comparison.
			setHasChanges(undefined)
			if (!showViewChanges) {
				return
			}
			let cancelled = false
			CheckpointsServiceClient.checkpointLatestChangesCount(EmptyRequest.create({}))
				.then((count) => {
					if (!cancelled) {
						setHasChanges((count.value ?? 0) > 0)
					}
				})
				.catch((err) => {
					console.error("Failed to check for latest changes:", err)
					if (!cancelled) {
						setHasChanges(false)
					}
				})
			return () => {
				cancelled = true
			}
		}, [showViewChanges])

		// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2): the copy action exports the
		// DISPLAYED report, so it must carry the same telemetry the operator sees.
		// The host footer is appended to the COPIED text only — the rendered model
		// report (`text`) is untouched.
		const textToCopy = telemetryReport?.markdown ? `${text}\n\n${telemetryReport.markdown}` : text

		return (
			<div className="rounded-sm border border-success/20 overflow-visible bg-success/10">
				<div className="flex items-center justify-between gap-2 pl-2 pr-1 pt-1 -mb-1.5">
					{framing?.kind === "completed" ? (
						<span
							aria-label={framing.ariaLabel}
							className="text-xs font-medium uppercase tracking-wider text-success/70"
							data-testid="terminal-completion-framing"
							role="status"
							title={framing.title}>
							✓ {framing.label}
						</span>
					) : null}
					<CopyButton ariaLabel="Copy response" className="text-success/70" textToCopy={textToCopy} />
				</div>
				<div className="completion-output-content relative p-2 w-full [&_hr]:opacity-20 [&_p:last-child]:mb-0 rounded-sm">
					<MarkdownRow markdown={text} />
					{quoteButtonState.visible && (
						<QuoteButton left={quoteButtonState.left} onClick={handleQuoteClick} top={quoteButtonState.top} />
					)}
				</div>
				{telemetryReport?.markdown ? (
					<div
						aria-label="Ledger telemetry (host-generated)"
						className="border-t border-success/20 px-2 pb-2 pt-1 opacity-80 [&_hr]:opacity-20 [&_p:last-child]:mb-0"
						data-telemetry-availability={telemetryReport.availability}
						data-testid="terminal-telemetry-footer">
						<MarkdownRow markdown={telemetryReport.markdown} />
					</div>
				) : null}
				{showViewChanges && hasChanges === true && (
					<div className="px-2 pb-2">
						<SuccessButton
							className="w-full"
							disabled={viewChangesPending}
							onClick={() => {
								setViewChangesPending(true)
								CheckpointsServiceClient.checkpointViewLatestChanges(EmptyRequest.create({}))
									.catch((err) => console.error("Failed to view latest changes:", err))
									.finally(() => setViewChangesPending(false))
							}}
							style={{ cursor: viewChangesPending ? "wait" : "pointer" }}>
							<GitCompareIcon className="size-3 mr-1.5" />
							View Changes
						</SuccessButton>
					</div>
				)}
			</div>
		)
	},
)

CompletionOutputRow.displayName = "CompletionOutputRow"
