/**
 * ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01 — ACTUAL RENDERER.
 *
 * The load-bearing presentation claim of EAC-08 is what the operator SEES, so it
 * is qualified on the real component with @testing-library, using role-based
 * queries for the disclosure button and its `aria-expanded` state. A passing
 * classifier test alone does NOT establish the rendered result.
 *
 * Controlled inputs only: a REAL COMPONENT witness — not a live dogfood run and
 * not a claim about installed-extension behaviour.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CompletionOutputRow } from "./CompletionOutputRow"
import { resolveCompletionReportPresentation } from "./terminalReportFraming"

vi.mock("./MarkdownRow", () => ({
	MarkdownRow: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

vi.mock("@/services/grpc-client", () => ({
	CheckpointsServiceClient: {
		checkpointLatestChangesCount: vi.fn(() => Promise.resolve({ value: 0 })),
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

const hiddenQuoteButton = { visible: false, top: 0, left: 0, selectedText: "" }

const REPORT_A =
	"Report A: the publication blocker is still open and the terminal verification job is unresolved; delivery is NOT concluded."
const REPORT_B =
	"Report B: the two background results corroborate the recorded evidence, the ledger is terminal and delivery is concluded."

const COMPLETED_FRAMING = {
	kind: "completed" as const,
	label: "Completed" as const,
	ariaLabel: "Task completed" as const,
	title: "Task completed successfully" as const,
}

describe("EAC-08 superseded completion presentation (real renderer)", () => {
	it("classifies from authority facts only (shared policy)", () => {
		expect(
			resolveCompletionReportPresentation({
				message: { type: "say", say: "text", text: REPORT_A, supersededCompletionReport: true } as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
				supersededCompletionReport: true,
			}),
		).toBe("superseded")

		// A stale authority marker never wins over an established supersession.
		expect(
			resolveCompletionReportPresentation({
				message: {
					type: "say",
					say: "completion_result",
					text: REPORT_A,
					isAuthoritativelyCompletedResult: true,
					supersededCompletionReport: true,
				} as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
				supersededCompletionReport: true,
			}),
		).toBe("superseded")

		// Streaming stays streaming; an uncommitted finalized proposal is pending,
		// never success.
		expect(
			resolveCompletionReportPresentation({
				message: { type: "say", say: "completion_result", text: "", partial: true } as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
			}),
		).toBe("streaming")
		expect(
			resolveCompletionReportPresentation({
				message: { type: "say", say: "completion_result", text: REPORT_A, partial: false } as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
			}),
		).toBe("pending")
	})

	it("renders a superseded report collapsed, expands to the exact original body, keeps no success framing, and collapses again", () => {
		render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				presentation="superseded"
				quoteButtonState={hiddenQuoteButton}
				text={REPORT_A}
			/>,
		)

		// SUPERSEDED_DISCLOSURE_PRESENT + SUPERSEDED_BODY_HIDDEN_BY_DEFAULT
		const trigger = screen.getByTestId("superseded-completion-disclosure")
		expect(trigger).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByText(REPORT_A)).not.toBeInTheDocument()
		// No success indicator on a superseded proposal.
		expect(screen.queryByTestId("terminal-completion-framing")).not.toBeInTheDocument()

		// EXPAND_ACTION_EXECUTED -> ORIGINAL_SUPERSEDED_CONTENT_VISIBLE
		fireEvent.click(trigger)
		expect(trigger).toHaveAttribute("aria-expanded", "true")
		expect(screen.getByText(REPORT_A)).toBeInTheDocument()
		// SUPERSEDED_AUTHORITY_STILL_FALSE
		expect(screen.queryByTestId("terminal-completion-framing")).not.toBeInTheDocument()

		// COLLAPSE_ACTION_EXECUTED -> ORIGINAL_SUPERSEDED_CONTENT_HIDDEN
		fireEvent.click(trigger)
		expect(trigger).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByText(REPORT_A)).not.toBeInTheDocument()
	})

	it("is keyboard operable through an accessible disclosure button", () => {
		render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				presentation="superseded"
				quoteButtonState={hiddenQuoteButton}
				text={REPORT_A}
			/>,
		)
		// A real <button>: focusable, and Enter/Space activate it natively.
		const trigger = screen.getByRole("button", { name: /Earlier completion proposal/ })
		expect(trigger.tagName).toBe("BUTTON")
		trigger.focus()
		expect(document.activeElement).toBe(trigger)
		fireEvent.click(trigger)
		expect(trigger).toHaveAttribute("aria-expanded", "true")
	})

	it("renders an authoritative report fully with the Completed badge and no disclosure affordance", () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				presentation="authoritative"
				quoteButtonState={hiddenQuoteButton}
				text={REPORT_B}
			/>,
		)

		// AUTHORITATIVE_BODY_VISIBLE
		expect(screen.getByText(REPORT_B)).toBeInTheDocument()
		expect(screen.getByTestId("terminal-completion-framing")).toHaveTextContent("Completed")
		expect(screen.queryByTestId("superseded-completion-disclosure")).not.toBeInTheDocument()
	})
})
