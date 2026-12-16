/**
 * ACT-CLINEMM-BJCC-04 (W1/W3/W4) — compact, collapsible background-job panel.
 *
 * WHERE THIS SITS
 * ---------------
 * The incumbent conversation footer, immediately above the existing
 * `QueuedPrompts` strip. It is NOT a new dashboard: it is a compact disclosure
 * whose collapsed state is a single summary line.
 *
 * AUTHORITY BOUNDARY
 * ------------------
 * The component derives EVERY displayed fact from
 * `projectBackgroundJobPanel(...)` (a pure function over host authorities). Its
 * only local React state is the PRESENTATION preference `expanded`, the
 * `selectedJobId` of the row whose detail is open, and `showAllRows` (W6). It
 * never owns job execution authority, terminal-outcome authority, observation
 * settlement, notification delivery or task completion.
 *
 * The single operator action that changes host state — Cancel — is a REQUEST to
 * the incumbent `cancelBackgroundCommand` RPC, dispatched with the EXACT
 * authorized job identity by the caller-supplied handler. The panel never marks
 * a job cancelled optimistically: the pill continues to read the host's own
 * state until the host publishes a change.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { useMemo, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { type BackgroundJobRowProjection, formatCompactSummary, projectBackgroundJobPanel } from "./backgroundJobPanelProjection"

const MAX_VISIBLE_ROWS = 5

interface BackgroundJobPanelProps {
	/** THIS task's transcript — the session/task fence for terminal rows. */
	messages?: readonly ClineMessage[]
	/**
	 * Requests cancellation of ONE background command through the incumbent
	 * authorized path. Receives the EXACT host job identity.
	 */
	onCancelCommand?: (jobId: string) => void
}

/** Textual + colour status chip. Text is always present (never colour-only). */
function StateChip({ row }: { row: BackgroundJobRowProjection }) {
	const className = row.isFailure ? "text-error" : row.isRunning ? "text-success" : "text-description"
	return (
		<span className={`shrink-0 text-[11px] font-medium ${className}`} data-testid="background-job-state">
			{row.stateLabel}
		</span>
	)
}

function JobRow({
	row,
	isSelected,
	onSelect,
	onCancelCommand,
}: {
	row: BackgroundJobRowProjection
	isSelected: boolean
	onSelect: () => void
	onCancelCommand?: (jobId: string) => void
}) {
	return (
		<li className="rounded-[3px] bg-input-background/40">
			<div className="flex items-start gap-2 px-2 py-1.5 text-xs">
				<span
					aria-hidden="true"
					className={`mt-1.75 size-1.5 shrink-0 rounded-full ${
						row.isFailure ? "bg-error" : row.isRunning ? "bg-success animate-pulse" : "bg-description/70"
					}`}
				/>
				<button
					aria-expanded={isSelected}
					className="min-w-0 flex-1 text-left"
					data-testid="background-job-row-toggle"
					onClick={onSelect}
					title="Show job details"
					type="button">
					<span className="block truncate text-foreground">
						{row.commandDescription ?? "Command description unavailable"}
					</span>
					<span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
						<StateChip row={row} />
						<span aria-hidden="true" className="text-description">
							·
						</span>
						<span
							className={
								row.provenance === "unknown_ownership"
									? "text-[10px] text-editor-warning-foreground"
									: "text-[10px] text-description"
							}
							data-testid="background-job-provenance">
							{row.provenanceLabel}
						</span>
						<span aria-hidden="true" className="text-description">
							·
						</span>
						<span className="font-mono text-[10px] text-description" data-testid="background-job-id">
							{row.jobId}
						</span>
						{row.hasPendingTerminalWake && (
							<>
								<span aria-hidden="true" className="text-description">
									·
								</span>
								<span
									className="text-[10px] text-editor-warning-foreground"
									data-testid="background-job-wake-pending">
									Result pending delivery
								</span>
							</>
						)}
					</span>
				</button>
				{row.canCancel && onCancelCommand && (
					<button
						aria-label={`Cancel background command ${row.jobId}`}
						className="shrink-0 rounded-[3px] border border-editor-group-border px-1.5 py-0.5 text-[10px] leading-none text-description hover:bg-toolbar-hover-background hover:text-foreground"
						data-testid="background-job-cancel"
						onClick={() => onCancelCommand(row.jobId)}
						title="Request cancellation of this background command"
						type="button">
						Cancel
					</button>
				)}
			</div>
			{isSelected && (
				<dl
					className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 border-t border-editor-group-border px-2 py-1.5 text-[11px]"
					data-testid="background-job-detail">
					<dt className="text-description">Job</dt>
					<dd className="break-all font-mono">{row.jobId}</dd>
					<dt className="text-description">State</dt>
					<dd>{row.stateLabel}</dd>
					<dt className="text-description">Exit code</dt>
					<dd>{row.exitCodeLabel}</dd>
					<dt className="text-description">Elapsed</dt>
					<dd>{row.elapsedLabel ?? "Unavailable"}</dd>
					<dt className="text-description">Delivery</dt>
					<dd>{row.hasPendingTerminalWake ? "Result pending delivery" : "No queued wake published"}</dd>
					<dt className="text-description">Output</dt>
					<dd>Shown in the originating command card</dd>
				</dl>
			)}
		</li>
	)
}

export function BackgroundJobPanel({ messages, onCancelCommand }: BackgroundJobPanelProps) {
	const {
		backgroundCommandJobStates,
		backgroundCommandJobOwnerSessionIds,
		backgroundCommandActiveSessionId,
		queuedPrompts,
		turnState,
		thinkingPresentation,
	} = useExtensionState()
	const [expanded, setExpanded] = useState(false)
	const [selectedJobId, setSelectedJobId] = useState<string | undefined>(undefined)
	const [showAllRows, setShowAllRows] = useState(false)

	const projection = useMemo(
		() =>
			projectBackgroundJobPanel({
				backgroundCommandJobStates,
				backgroundCommandJobOwnerSessionIds,
				backgroundCommandActiveSessionId,
				queuedPrompts,
				taskMessages: messages,
				turnState,
				thinkingPresentation,
			}),
		[
			backgroundCommandJobStates,
			backgroundCommandJobOwnerSessionIds,
			backgroundCommandActiveSessionId,
			queuedPrompts,
			messages,
			turnState,
			thinkingPresentation,
		],
	)

	if (!projection.hasContent) {
		return null
	}

	const { summary, activity } = projection
	const visibleRows = showAllRows ? projection.rows : projection.rows.slice(0, MAX_VISIBLE_ROWS)
	const hiddenRowCount = projection.rows.length - visibleRows.length

	return (
		<div
			className="mx-3 mt-2.5 mb-0 rounded-xs border border-editor-group-border bg-code/70 px-2.5 py-2 shadow-xs"
			data-testid="background-job-panel">
			<button
				aria-expanded={expanded}
				className="flex w-full items-center gap-1.5 text-left text-xs font-medium text-description"
				data-testid="background-job-panel-toggle"
				onClick={() => setExpanded((current) => !current)}
				title={expanded ? "Collapse background commands" : "Expand background commands"}
				type="button">
				<span aria-hidden="true" className="codicon codicon-terminal text-[12px]" />
				{/* ACT-CLINEMM-BJCC-06 (W6): a PERSISTENT heading names the surface.
				    The compact summary sits beside it and never impersonates a
				    comprehensive execution history. */}
				<span className="shrink-0 text-foreground" data-testid="background-job-panel-heading">
					Background commands
				</span>
				<span aria-hidden="true" className="text-description">
					·
				</span>
				<span className="min-w-0 flex-1 truncate" data-testid="background-job-panel-summary">
					{formatCompactSummary(summary)}
				</span>
				<span aria-hidden="true" className={`codicon codicon-chevron-${expanded ? "up" : "down"} text-[12px]`} />
			</button>

			<div className="mt-1 text-[11px] text-description" data-testid="background-job-activity">
				<span className="text-foreground">{activity.primaryLabel}</span>
				{activity.secondaryBackgroundLabels.map((label) => (
					<span className="block text-description" data-testid="background-job-activity-secondary" key={label}>
						{label}
					</span>
				))}
			</div>

			{expanded && projection.rows.length > 0 && (
				<>
					<ul className="mt-1.5 flex flex-col gap-1.5" data-testid="background-job-rows">
						{visibleRows.map((row) => (
							<JobRow
								isSelected={selectedJobId === row.jobId}
								key={row.jobId}
								onCancelCommand={onCancelCommand}
								onSelect={() => setSelectedJobId((current) => (current === row.jobId ? undefined : row.jobId))}
								row={row}
							/>
						))}
					</ul>
					{hiddenRowCount > 0 && (
						<button
							className="mt-1.5 text-[11px] text-vscode-textLink-foreground hover:underline"
							onClick={() => setShowAllRows(true)}
							type="button">
							Show {hiddenRowCount} more
						</button>
					)}
				</>
			)}

			{expanded && summary.queuedOperatorMessageCount + summary.runtimeContinuationCount > 0 && (
				<div className="mt-1.5 text-[11px] text-description" data-testid="background-job-queue-context">
					{summary.queuedOperatorMessageCount > 0 && (
						<span className="block">
							{summary.queuedOperatorMessageCount} queued{" "}
							{summary.queuedOperatorMessageCount === 1 ? "message" : "messages"} from you
						</span>
					)}
					{summary.runtimeContinuationCount > 0 && (
						<span className="block">
							{summary.runtimeContinuationCount} runtime continuation{" "}
							{summary.runtimeContinuationCount === 1 ? "entry" : "entries"}
						</span>
					)}
				</div>
			)}
		</div>
	)
}
