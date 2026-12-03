/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01 — the ONE presentation
 * consumer for the host-generated filesystem permission section.
 *
 * WHY THIS COMPONENT EXISTS. The section is HOST-OWNED: it is assembled
 * from the host's own observation set at the command execution boundary,
 * and it is attached to the completion row by the host. If the row
 * rendered the section text itself, the displayed bytes and the copied
 * bytes could drift. Extracting the consumer means every row renders the
 * SAME Markdown through the SAME sanitizing `MarkdownRow`.
 *
 * It renders NOTHING when there is no report — absence of observations is
 * not an empty box. When the host says the capture was unavailable, the
 * report says so explicitly ("unknown" is never presented as "zero").
 */
import type { ClineFilesystemPermissionReport } from "@shared/ExtensionMessage"
import { MarkdownRow } from "./MarkdownRow"

interface FilesystemPermissionFooterProps {
	report?: ClineFilesystemPermissionReport
}

export const FilesystemPermissionFooter = ({ report }: FilesystemPermissionFooterProps) => {
	if (!report?.markdown) {
		return null
	}
	return (
		<div
			aria-label="Filesystem permission errors (host-generated)"
			className="border-t border-success/20 px-2 pb-2 pt-1 opacity-80 [&_hr]:opacity-20 [&_p:last-child]:mb-0"
			data-filesystem-permission-availability={report.availability}
			data-filesystem-permission-observations={report.totalObservations}
			data-testid="filesystem-permission-footer">
			<MarkdownRow markdown={report.markdown} />
		</div>
	)
}
