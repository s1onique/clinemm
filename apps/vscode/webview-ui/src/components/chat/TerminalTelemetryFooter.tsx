/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W3/L) — the ONE
 * presentation consumer for the host-generated ledger telemetry footer.
 *
 * WHY THIS COMPONENT EXISTS. Telemetry is published for three runtime outcomes
 * on three DIFFERENT host rows:
 *
 *   completed -> `say:"completion_result"`      (rendered by CompletionOutputRow)
 *   aborted   -> `ask:"resume_task"`            (rendered by ChatRow)
 *   failed    -> `ask:"api_req_failed"`         (rendered by ChatRow)
 *
 * If each row rendered the footer for itself, display and copy/export could
 * drift apart, and a non-completion row could silently carry telemetry that is
 * never displayed. Extracting the consumer means every row renders the SAME
 * Markdown through the SAME sanitizing `MarkdownRow`, so what the operator reads
 * and what the copy action exports are the same bytes.
 *
 * It renders NOTHING when there is no report with Markdown — absence of
 * telemetry is not an empty box.
 */
import type { ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import { MarkdownRow } from "./MarkdownRow"

interface TerminalTelemetryFooterProps {
	report?: ClineTerminalTelemetryReport
}

export const TerminalTelemetryFooter = ({ report }: TerminalTelemetryFooterProps) => {
	if (!report?.markdown) {
		return null
	}
	return (
		<div
			aria-label="Ledger telemetry (host-generated)"
			className="border-t border-success/20 px-2 pb-2 pt-1 opacity-80 [&_hr]:opacity-20 [&_p:last-child]:mb-0"
			data-telemetry-availability={report.availability}
			data-testid="terminal-telemetry-footer">
			<MarkdownRow markdown={report.markdown} />
		</div>
	)
}
