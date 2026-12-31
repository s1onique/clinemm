import type {
	ClineContextAccountingReport,
	ClineFilesystemPermissionReport,
	ClineSkillExposureReport,
	ClineTerminalTelemetryReport,
} from "@shared/ExtensionMessage"
import { EmptyRequest } from "@shared/proto/cline/common"
import { GitCompareIcon } from "lucide-react"
import { memo, useEffect, useId, useState } from "react"
import { CheckpointsServiceClient } from "@/services/grpc-client"
import { CopyButton } from "../common/CopyButton"
import SuccessButton from "../common/SuccessButton"
import { QuoteButtonState } from "./ChatRow"
import { FilesystemPermissionFooter } from "./FilesystemPermissionFooter"
import { MarkdownRow } from "./MarkdownRow"
import QuoteButton from "./QuoteButton"
import { TerminalTelemetryFooter } from "./TerminalTelemetryFooter"
import { type CompletionReportPresentation, TerminalReportFraming } from "./terminalReportFraming"

interface CompletionOutputRowProps {
	text: string
	quoteButtonState: QuoteButtonState
	handleQuoteClick: () => void
	/**
	 * ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01:
	 *
	 * The shared presentation classification for this completion report. It is a
	 * PROJECTION of authority facts that already exist — it never grants or
	 * revokes authority.
	 *
	 *   - "authoritative" / "pending" / "streaming" → the incumbent card, with
	 *     the "Completed" badge still gated on `framing` exactly as before;
	 *   - "superseded" → a COMPACT, DEFAULT-COLLAPSED disclosure. The complete
	 *     original report is rendered verbatim when expanded, retains its
	 *     chronological position, and carries NO success indicator.
	 *
	 * Defaults to the pre-EAC-08 presentation so every existing caller is
	 * unchanged.
	 */
	presentation?: CompletionReportPresentation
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
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
	 *
	 * The HOST-GENERATED filesystem permission section. It is rendered as a
	 * visually distinct block BELOW the model's report and is included in
	 * this row's copy action, so the displayed report and its export carry
	 * equivalent evidence.
	 *
	 * It is NEVER merged into `text`: the model-authored bytes stay exactly
	 * as the model produced them, and the model can neither omit nor
	 * fabricate these authoritative values.
	 */
	filesystemPermissionReport?: ClineFilesystemPermissionReport
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I4): the HOST-GENERATED skill-exposure report.
	 *
	 * An INDEPENDENT OPTIONAL sibling of the ledger telemetry — it is NOT part
	 * of TWL and arrives whether or not TWL is enabled. Rendered as its own
	 * visually distinct footer BELOW the model's report and carried by the copy
	 * action, so the displayed report and its export are the same bytes.
	 *
	 * It is NEVER merged into `text`: the model-authored bytes stay exactly as
	 * the model produced them. A malformed or legacy shape simply renders
	 * nothing (`markdown` is absent), and the row is otherwise unchanged.
	 */
	skillExposureReport?: ClineSkillExposureReport
	/**
	 * ACT-CLINEMM-CTX-01-C1 (C1-FOOTER / R07): the HOST-GENERATED,
	 * deterministic ASCII context-accounting section.
	 *
	 * An INDEPENDENT OPTIONAL sibling of the other host footers. It is
	 * rendered as PRE-FORMATTED ASCII (monospace, its own block) BELOW the
	 * model's report and is carried by this row's copy action, so the
	 * displayed report and its export are the same bytes.
	 *
	 * It is NEVER merged into `text`: the model-authored bytes stay exactly as
	 * the model produced them. ABSENT (legacy rows, held/denied/provisional
	 * rows) renders nothing and changes nothing.
	 */
	contextAccountingReport?: ClineContextAccountingReport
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
	({
		text,
		quoteButtonState,
		handleQuoteClick,
		showViewChanges,
		framing,
		telemetryReport,
		filesystemPermissionReport,
		skillExposureReport,
		contextAccountingReport,
		presentation,
	}: CompletionOutputRowProps) => {
		const [viewChangesPending, setViewChangesPending] = useState(false)
		// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01: local,
		// EPHEMERAL disclosure state for a superseded report. It is presentation
		// state only — it never touches completion authority, it is not
		// persisted, and expanding a superseded report does not change its
		// authority. Default is COLLAPSED (the required default presentation).
		const [supersededExpanded, setSupersededExpanded] = useState(false)
		// ACT-CLINEMM-EAC-08-C1-EPISODE-SCOPED-PRESENTATION-01 (F29): the controlled
		// region must be addressed PER COMPONENT INSTANCE. A constant identifier made
		// every disclosure on the transcript claim the SAME region, so `aria-controls`
		// pointed at a different disclosure's content and assistive technology could
		// not associate a trigger with its own panel. `useId()` is the incumbent React
		// mechanism for an instance-stable identifier; it is presentation identity
		// only and is NEVER used as a message identity or a React list key.
		const disclosureId = useId()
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
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the copy action exports
		// the DISPLAYED report, so it must carry the same host-owned
		// permission evidence the operator sees. The host section is appended
		// to the COPIED text only — the rendered model report (`text`) is
		// untouched.
		const textToCopyWithPermissions = filesystemPermissionReport?.markdown
			? `${textToCopy}\n\n${filesystemPermissionReport.markdown}`
			: textToCopy
		// ACT-CLINEMM-MPS-04-C3 (I4): the host-generated skill-exposure section
		// is exported by the SAME copy action that displays it — appended to
		// the COPIED text only, exactly ONCE, with the model-authored `text`
		// bytes untouched.
		const textToCopyWithSkillExposure = skillExposureReport?.markdown
			? `${textToCopyWithPermissions}\n\n${skillExposureReport.markdown}`
			: textToCopyWithPermissions
		// ACT-CLINEMM-CTX-01-C1 (C1-FOOTER / R07): the host-generated ASCII
		// context-accounting section is exported by the SAME copy action that
		// displays it — appended to the COPIED text only, exactly ONCE, with
		// the model-authored `text` bytes untouched.
		const textToCopyWithContextAccounting = contextAccountingReport?.markdown
			? `${textToCopyWithSkillExposure}\n\n${contextAccountingReport.markdown}`
			: textToCopyWithSkillExposure

		// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01.
		//
		// A SUPERSEDED completion proposal is presented as a compact disclosure:
		// collapsed by default, visually subordinate, and with NO success
		// indicator (no ✓ Completed badge, no success tint). The complete
		// original report is still rendered — verbatim — as soon as the operator
		// expands it, in its original chronological position. Expanding changes
		// only this local presentation state; the report's authority is untouched
		// and stays non-authoritative.
		//
		// The trigger is an accessible disclosure button (the incumbent
		// accordion/chevron idiom already used in this file family): a real
		// <button> with `aria-expanded` and an `aria-controls` region, so it is
		// keyboard operable without a mouse.
		if (presentation === "superseded") {
			const regionId = `superseded-completion-report-${disclosureId}`
			return (
				<div className="rounded-sm border border-foreground/15 overflow-visible bg-foreground/[0.03]">
					<button
						aria-controls={regionId}
						aria-expanded={supersededExpanded}
						className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-[12px] text-foreground/70 hover:text-foreground/90 bg-transparent border-0 cursor-pointer"
						data-testid="superseded-completion-disclosure"
						onClick={() => setSupersededExpanded((prev) => !prev)}
						type="button">
						<span className="truncate">Earlier completion proposal</span>
						<span className="shrink-0 text-[11px] uppercase tracking-wider text-foreground/45">Superseded</span>
						<span className="ml-auto shrink-0 text-[11px] text-foreground/45">
							{supersededExpanded ? "Hide" : "Expand to inspect"}
						</span>
					</button>
					{supersededExpanded && (
						<div
							className="completion-output-content relative p-2 w-full [&_hr]:opacity-20 [&_p:last-child]:mb-0 rounded-sm"
							id={regionId}>
							<MarkdownRow markdown={text} />
							{quoteButtonState.visible && (
								<QuoteButton left={quoteButtonState.left} onClick={handleQuoteClick} top={quoteButtonState.top} />
							)}
						</div>
					)}
				</div>
			)
		}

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
					<CopyButton
						ariaLabel="Copy response"
						className="text-success/70"
						textToCopy={textToCopyWithContextAccounting}
					/>
				</div>
				<div className="completion-output-content relative p-2 w-full [&_hr]:opacity-20 [&_p:last-child]:mb-0 rounded-sm">
					<MarkdownRow markdown={text} />
					{quoteButtonState.visible && (
						<QuoteButton left={quoteButtonState.left} onClick={handleQuoteClick} top={quoteButtonState.top} />
					)}
				</div>
				{/* ACT-…-CORRECTION-01 (W3/L): the shared consumer, so the displayed and
				    copied footer are the same bytes. */}
				<TerminalTelemetryFooter report={telemetryReport} />
				{/* ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the host-owned
				    filesystem permission section, rendered BELOW the model's report
				    so the model cannot overwrite or fabricate it. */}
				<FilesystemPermissionFooter report={filesystemPermissionReport} />
				{/* ACT-CLINEMM-MPS-04-C3 (I4): the host-owned skill-exposure
				    section, rendered BELOW the model's report so the model
				    cannot overwrite or fabricate it. It is the SAME bytes the
				    copy action exports. */}
				{skillExposureReport?.markdown ? (
					<div className="px-2 pb-2 text-[11px] text-foreground/60" data-testid="skill-exposure-footer">
						<MarkdownRow markdown={skillExposureReport.markdown} />
					</div>
				) : null}
				{/* ACT-CLINEMM-CTX-01-C1 (C1-FOOTER / R07): the host-owned
				    context-accounting section, rendered as PRE-FORMATTED ASCII
				    (monospace, its own block) BELOW the model's report so the
				    model cannot overwrite or fabricate it. It is the SAME bytes
				    the copy action exports. ABSENT means no report for this row. */}
				{contextAccountingReport?.markdown ? (
					<pre
						className="px-2 pb-2 text-[11px] leading-[1.35] text-foreground/60 whitespace-pre overflow-x-auto font-mono"
						data-testid="context-accounting-footer">
						{contextAccountingReport.markdown}
					</pre>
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
