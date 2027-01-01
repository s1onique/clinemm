/**
 * ACT-CLINEMM-OPD-03-C6 — E11 subkey "rendered-report".
 *
 * The E11 terminal-surface witness asserts the HEADER and the ACTION PANEL.
 * Its render harness supplies no report row, so the retained report was proven
 * RETAINED (E01/E02) but never proven RENDERED. This witness closes that arm:
 * it renders the REAL production report row (`CompletionOutputRow`) for a
 * terminal non-success, with the framing computed by the REAL production
 * resolver (`resolveTerminalReportFraming`).
 *
 * What it establishes:
 *   1. the RETAINED REPORT IS RENDERED (its text reaches the operator);
 *   2. it is NOT framed as a completed success (no "Completed" badge, no
 *      "Task completed" aria-label) because `terminal_non_success` is not a
 *      COMPLETED_PHASE;
 *   3. CONTROL — the same legacy row under phase `completed` DOES get the
 *      Completed framing, so the absence in (2) is discrimination and not a
 *      dead harness.
 */

import type { ClineMessage, TurnState } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CompletionOutputRow } from "../../CompletionOutputRow"
import { resolveTerminalReportFraming } from "../../terminalReportFraming"

vi.mock("../../MarkdownRow", () => ({
	MarkdownRow: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

vi.mock("@/components/common/MarkdownBlock", () => ({
	default: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

vi.mock("@/services/grpc-client", () => ({
	CheckpointsServiceClient: {
		checkpointLatestChangesCount: vi.fn(),
		checkpointViewLatestChanges: vi.fn(() => Promise.resolve({})),
	},
}))

vi.mock("@vscode/webview-ui-toolkit/react", async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>()
	return {
		...actual,
		VSCodeButton: ({
			children,
			disabled,
			onClick,
		}: {
			children?: React.ReactNode
			disabled?: boolean
			onClick?: () => void
		}) => (
			<button disabled={disabled} onClick={onClick} type="button">
				{children}
			</button>
		),
	}
})

const RETAINED_REPORT = "Delivered: bounded E21 conservation and BC repair. Outstanding: formal verification and native CURRENT."

/** A legacy completion_result row with text and NO authoritative marker. */
const legacyReportRow = {
	ts: 1,
	type: "ask",
	ask: "completion_result",
	text: RETAINED_REPORT,
	partial: false,
} as unknown as ClineMessage

const TERMINAL_NON_SUCCESS = { phase: "terminal_non_success", seq: 71 } as unknown as TurnState
const COMPLETED = { phase: "completed", seq: 72 } as unknown as TurnState

const hiddenQuoteButton = { visible: false, top: 0, left: 0, selectedText: "" }

function renderReportRow(framing: ReturnType<typeof resolveTerminalReportFraming>) {
	return render(
		<CompletionOutputRow
			framing={framing}
			handleQuoteClick={() => {}}
			quoteButtonState={hiddenQuoteButton as never}
			text={RETAINED_REPORT}
		/>,
	)
}

describe("ACT-CLINEMM-OPD-03-C6 E11 — the RETAINED REPORT is rendered for a terminal non-success", () => {
	it("the retained report text IS rendered to the operator (the rendered-report arm)", () => {
		const framing = resolveTerminalReportFraming({ message: legacyReportRow, turnState: TERMINAL_NON_SUCCESS, mode: "act" })
		renderReportRow(framing)

		// The report reaches the surface — not swallowed, not replaced by prose.
		expect(screen.getByText(RETAINED_REPORT)).toBeTruthy()
	})

	it("the terminal non-success report is NOT framed as a completed success", () => {
		const framing = resolveTerminalReportFraming({ message: legacyReportRow, turnState: TERMINAL_NON_SUCCESS, mode: "act" })
		// The production resolver gives NO completed framing for this phase.
		expect(framing).toBeUndefined()

		renderReportRow(framing)
		// No success badge and no success aria-label on the surface.
		expect(screen.queryByText(/^completed$/i)).toBeNull()
		expect(screen.queryByLabelText("Task completed")).toBeNull()
	})

	it("CONTROL — the same legacy row under phase `completed` DOES get Completed framing", () => {
		const framing = resolveTerminalReportFraming({ message: legacyReportRow, turnState: COMPLETED, mode: "act" })
		expect(framing).toBeDefined()
		expect(framing?.kind).toBe("completed")

		renderReportRow(framing)
		expect(screen.getByLabelText("Task completed")).toBeTruthy()
	})
})
