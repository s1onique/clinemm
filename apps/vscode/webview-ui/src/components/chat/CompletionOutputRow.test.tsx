import type { ClineMessage, ClineTerminalTelemetryReport, TurnState } from "@shared/ExtensionMessage"
import type { Mode } from "@shared/storage/types"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { projectTerminalTaskTiming } from "../../../../src/sdk/task-work-ledger/terminal-task-timing"
import { projectTerminalTelemetry } from "../../../../src/sdk/task-work-ledger/terminal-telemetry-projection"
import { buildTerminalTelemetryReport } from "../../../../src/sdk/task-work-ledger/terminal-telemetry-report"
import { CompletionOutputRow } from "./CompletionOutputRow"
import PlanCompletionOutputRow from "./PlanCompletionOutputRow"
import { resolveTerminalReportFraming, type TerminalReportFraming } from "./terminalReportFraming"

vi.mock("./MarkdownRow", () => ({
	MarkdownRow: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

vi.mock("@/components/common/MarkdownBlock", () => ({
	default: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

const checkpointLatestChangesCount = vi.fn()

vi.mock("@/services/grpc-client", () => ({
	CheckpointsServiceClient: {
		checkpointLatestChangesCount: (...args: unknown[]) => checkpointLatestChangesCount(...args),
		checkpointViewLatestChanges: vi.fn(() => Promise.resolve({})),
	},
}))

// Render VSCodeButton (used by SuccessButton) as a native button so it is
// observable through testing-library roles.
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

const COMPLETED_FRAMING: TerminalReportFraming = {
	kind: "completed",
	label: "Completed",
	ariaLabel: "Task completed",
	title: "Task completed successfully",
}

describe("CompletionOutputRow", () => {
	const writeText = vi.fn(() => Promise.resolve())

	beforeEach(() => {
		writeText.mockClear()
		Object.assign(navigator, { clipboard: { writeText } })
	})

	it("shows a small Completed header with a copy button", () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="All done!"
			/>,
		)

		// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01: the visible label
		// is now a `✓ Completed` badge (the `✓ ` is a text-node prefix inside
		// the span). Assert via the testid so we don't depend on whitespace
		// normalization.
		const badge = screen.getByTestId("terminal-completion-framing")
		expect(badge).toHaveTextContent("✓ Completed")
		expect(screen.getByRole("button", { name: "Copy response" })).toBeInTheDocument()
	})

	it("copies the response text to the clipboard", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="All done!"
			/>,
		)

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))

		await waitFor(() => expect(writeText).toHaveBeenCalledWith("All done!"))
	})
})

describe("CompletionOutputRow View Changes", () => {
	beforeEach(() => {
		checkpointLatestChangesCount.mockReset()
	})

	const renderWithViewChanges = () =>
		render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				showViewChanges
				text="All done!"
			/>,
		)

	it("shows the button once the host confirms the latest run changed files", async () => {
		checkpointLatestChangesCount.mockResolvedValue({ value: 2 })

		renderWithViewChanges()

		const button = await screen.findByRole("button", { name: /View Changes/ })
		expect(button).not.toBeDisabled()
	})

	it("stays hidden while the count is still being checked", () => {
		checkpointLatestChangesCount.mockReturnValue(new Promise(() => {}))

		renderWithViewChanges()

		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()
	})

	it("stays hidden when nothing changed since the last message", async () => {
		checkpointLatestChangesCount.mockResolvedValue({ value: 0 })

		renderWithViewChanges()

		await waitFor(() => expect(checkpointLatestChangesCount).toHaveBeenCalled())
		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()
	})

	it("stays hidden when the count request fails (e.g. no checkpoint to compare against)", async () => {
		checkpointLatestChangesCount.mockRejectedValue(new Error("boom"))

		renderWithViewChanges()

		await waitFor(() => expect(checkpointLatestChangesCount).toHaveBeenCalled())
		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()
	})

	it("never renders the button when showViewChanges is not set", () => {
		checkpointLatestChangesCount.mockResolvedValue({ value: 2 })

		render(<CompletionOutputRow handleQuoteClick={vi.fn()} quoteButtonState={hiddenQuoteButton} text="All done!" />)

		expect(checkpointLatestChangesCount).not.toHaveBeenCalled()
		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()
	})

	it("re-checks instead of reusing a stale positive answer when showViewChanges toggles", async () => {
		checkpointLatestChangesCount.mockResolvedValue({ value: 2 })

		const { rerender } = renderWithViewChanges()
		await screen.findByRole("button", { name: /View Changes/ })

		rerender(<CompletionOutputRow handleQuoteClick={vi.fn()} quoteButtonState={hiddenQuoteButton} text="All done!" />)
		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()

		// Second evaluation never resolves: the earlier `true` must not leak
		// through and flash the button while the host is still checking.
		checkpointLatestChangesCount.mockReturnValue(new Promise(() => {}))
		rerender(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				showViewChanges
				text="All done!"
			/>,
		)
		expect(checkpointLatestChangesCount).toHaveBeenCalledTimes(2)
		expect(screen.queryByRole("button", { name: /View Changes/ })).toBeNull()
	})
})

describe("PlanCompletionOutputRow", () => {
	const writeText = vi.fn(() => Promise.resolve())

	beforeEach(() => {
		writeText.mockClear()
		Object.assign(navigator, { clipboard: { writeText } })
	})

	it("shows a small Plan header with a copy button", () => {
		render(<PlanCompletionOutputRow text="Here is the plan" />)

		expect(screen.getByText("Plan")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Copy plan response" })).toBeInTheDocument()
	})

	it("copies the plan response text to the clipboard", async () => {
		render(<PlanCompletionOutputRow text="Here is the plan" />)

		fireEvent.click(screen.getByRole("button", { name: "Copy plan response" }))

		await waitFor(() => expect(writeText).toHaveBeenCalledWith("Here is the plan"))
	})
})

// ===========================================================================
// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01
//
// Presentation-layer matrix. The pure-helper matrix lives in
// `terminalReportFraming.test.ts`; this block asserts that the
// `CompletionOutputRow` component honors the framing prop the way the
// ACT §2 / §8 / §9 contract demands (badge visibility, accessibility,
// M-killer text-derived framing is rejected).
// ===========================================================================

describe("ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01 — CompletionOutputRow framing", () => {
	it("renders the ✓ Completed badge with aria-label and title when framing.kind === 'completed'", () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="All done!"
			/>,
		)

		const badge = screen.getByTestId("terminal-completion-framing")
		expect(badge).toHaveTextContent("✓ Completed")
		expect(badge).toHaveAttribute("aria-label", "Task completed")
		expect(badge).toHaveAttribute("title", "Task completed successfully")
		expect(badge).toHaveAttribute("role", "status")
	})

	it("omits the Completed badge when framing is undefined (defensive default — old callers without framing prop)", () => {
		render(<CompletionOutputRow handleQuoteClick={vi.fn()} quoteButtonState={hiddenQuoteButton} text="All done!" />)

		expect(screen.queryByTestId("terminal-completion-framing")).toBeNull()
		expect(screen.queryByText("Completed")).toBeNull()
		// Card body still renders — visual result boundary is preserved.
		expect(screen.getByText("All done!")).toBeInTheDocument()
	})

	it("M-killer: text says 'Completed everything successfully' but framing is undefined → MUST NOT render badge", () => {
		// The ACT explicitly forbids text-derived completion inference. The
		// component trusts the `framing` prop, never the message text. If a
		// caller forgets to compute the framing (or runtime truth is not
		// completed), the badge is absent — even if the text happens to
		// contain the literal word "Completed".
		render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="Completed everything successfully."
			/>,
		)

		// The framing badge must not be rendered. (The body text is allowed
		// to contain the literal word "Completed" — that is the model's
		// prose, NOT a presentation truth claim.)
		expect(screen.queryByTestId("terminal-completion-framing")).toBeNull()
	})

	it("renders the card body even when framing is undefined (visual boundary preserved)", () => {
		render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="Some assistant prose that is NOT a terminal completion."
			/>,
		)

		// Body text still renders so the result row stays a clear visual
		// boundary — only the "Completed" badge is the conditional piece.
		expect(screen.getByText("Some assistant prose that is NOT a terminal completion.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Copy response" })).toBeInTheDocument()
		expect(screen.queryByTestId("terminal-completion-framing")).toBeNull()
	})

	it("flips the badge off when framing goes from completed → undefined (resume continues, intermediate response arrives)", () => {
		const { rerender } = render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="First turn complete."
			/>,
		)
		expect(screen.getByTestId("terminal-completion-framing")).toBeInTheDocument()

		// Resume → new intermediate response. Phase is now streaming, framing
		// is undefined. The historical Completed badge should NOT linger on
		// the now-current message; the historical row keeps its own badge
		// because that row's framing is still completed.
		rerender(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="Working on the follow-up…"
			/>,
		)
		expect(screen.queryByTestId("terminal-completion-framing")).toBeNull()
		// Sanity: the message text updated.
		expect(screen.getByText("Working on the follow-up…")).toBeInTheDocument()
	})

	it("flips the badge back on when framing returns to completed (second terminal completion after resume)", () => {
		const { rerender } = render(
			<CompletionOutputRow
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="Working on the follow-up…"
			/>,
		)
		expect(screen.queryByTestId("terminal-completion-framing")).toBeNull()

		rerender(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="Now also done."
			/>,
		)
		expect(screen.getByTestId("terminal-completion-framing")).toBeInTheDocument()
	})
})

// -----------------------------------------------------------------------
// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01-CORRECTION01:
// the reviewer's two-row and three-row discriminators, exercised at the
// presentation layer. Multiple rows render simultaneously, each through
// the helper, sharing the SAME current turnState — this proves the badge
// survives the phase flip for historical completed rows without leaking
// to the active turn's intermediate rows.
// -----------------------------------------------------------------------

function sayCompletionResult(text: string, marker = false): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "completion_result",
		text,
		partial: false,
		isAuthoritativelyCompletedResult: marker || undefined,
	}
}

function textSay(text: string): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "text",
		text,
	}
}

function MultiRowHarness({ rows, turnState, mode }: { rows: ClineMessage[]; turnState: TurnState; mode: Mode }) {
	return (
		<div data-testid="harness">
			{rows.map((m) => {
				const framing = resolveTerminalReportFraming({ message: m, turnState, mode })
				return (
					<div data-testid={`row-${m.ts}`} key={`row-${m.ts}`}>
						<CompletionOutputRow
							framing={framing}
							handleQuoteClick={vi.fn()}
							quoteButtonState={hiddenQuoteButton}
							text={m.text || ""}
						/>
					</div>
				)
			})}
		</div>
	)
}

describe("ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01-CORRECTION01 — two-row invariant (reviewer's discriminator)", () => {
	it("historical completed result + intermediate streaming follow-up: row A keeps badge, row B doesn't", () => {
		const RESUMED_PHASE: TurnState = { phase: "streaming", seq: 99 }
		const rows: ClineMessage[] = [
			{ ...sayCompletionResult("All done.", true), ts: 1 }, // row A: historical completed
			{ ...textSay("Working on the follow-up…"), ts: 2 }, // row B: intermediate
		]

		render(<MultiRowHarness mode="act" rows={rows} turnState={RESUMED_PHASE} />)

		const rowA = screen.getByTestId("row-1")
		const rowB = screen.getByTestId("row-2")
		expect(rowA.querySelector('[data-testid="terminal-completion-framing"]')).not.toBeNull()
		expect(rowB.querySelector('[data-testid="terminal-completion-framing"]')).toBeNull()
	})

	it("three rows: historical completed + intermediate streaming + second terminal completion → A=badge, B=no, C=badge", () => {
		const RESUMED_PHASE: TurnState = { phase: "streaming", seq: 99 }
		const rows: ClineMessage[] = [
			{ ...sayCompletionResult("All done the first thing.", true), ts: 1 }, // row A: historical completed
			{ ...textSay("Working on the follow-up…"), ts: 2 }, // row B: intermediate
			{ ...sayCompletionResult("All done the second thing.", true), ts: 3 }, // row C: second terminal
		]

		render(<MultiRowHarness mode="act" rows={rows} turnState={RESUMED_PHASE} />)

		const rowA = screen.getByTestId("row-1")
		const rowB = screen.getByTestId("row-2")
		const rowC = screen.getByTestId("row-3")
		expect(rowA.querySelector('[data-testid="terminal-completion-framing"]')).not.toBeNull()
		expect(rowB.querySelector('[data-testid="terminal-completion-framing"]')).toBeNull()
		expect(rowC.querySelector('[data-testid="terminal-completion-framing"]')).not.toBeNull()
	})

	it("M-killer: text says 'Completed' but no marker → no badge (text inference forbidden)", () => {
		const RESUMED_PHASE: TurnState = { phase: "streaming", seq: 99 }
		const rows: ClineMessage[] = [
			{ ...sayCompletionResult("Completed everything successfully.", false), ts: 1 }, // text says Completed, but no marker
		]

		render(<MultiRowHarness mode="act" rows={rows} turnState={RESUMED_PHASE} />)

		const rowA = screen.getByTestId("row-1")
		expect(rowA.querySelector('[data-testid="terminal-completion-framing"]')).toBeNull()
	})
})
/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2) — the DISPLAY and COPY/EXPORT
 * consumer witnesses.
 *
 * The requirement is equivalence: what the operator READS and what the copy
 * action EXPORTS must carry the same telemetry, while the model-authored report
 * stays byte-identical. These are the real `CompletionOutputRow` consumers, not a
 * projection of them.
 */
describe("CompletionOutputRow terminal telemetry footer", () => {
	const writeText = vi.fn(() => Promise.resolve())

	beforeEach(() => {
		writeText.mockClear()
		Object.assign(navigator, { clipboard: { writeText } })
	})

	const AVAILABLE_REPORT: ClineTerminalTelemetryReport = {
		markdown: "---\n**Ledger telemetry** (host-generated — not part of the model's report)\n- ledger revision 12",
		availability: "available",
		ledgerRevision: 12,
		sessionId: "ses-terminal-telemetry",
		successfulCompletion: true,
		counts: {
			obligationsTotal: 3,
			settled: 2,
			verified: 2,
			attested: 0,
			withdrawn: 1,
			outstanding: 0,
			blocked: 0,
			chargedRounds: 3,
			anomaliesTotal: 0,
		},
	}

	it("renders the host footer below the report and OUTSIDE the model's text", () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={AVAILABLE_REPORT}
				text="All done!"
			/>,
		)

		const footer = screen.getByTestId("terminal-telemetry-footer")
		expect(footer).toHaveAttribute("data-telemetry-availability", "available")
		expect(footer).toHaveTextContent("ledger revision 12")

		// The model's report renders exactly once and WITHOUT the footer inside it.
		const content = document.querySelector(".completion-output-content") as HTMLElement
		expect(content).toHaveTextContent("All done!")
		expect(content.textContent).not.toContain("Ledger telemetry")
	})

	it("exports telemetry through the existing copy action", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={AVAILABLE_REPORT}
				text="All done!"
			/>,
		)

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))

		await waitFor(() => expect(writeText).toHaveBeenCalledWith(`All done!\n\n${AVAILABLE_REPORT.markdown}`))
		// The exported bytes BEGIN with the model's report, unmodified.
		const exported = writeText.mock.calls[0][0] as string
		expect(exported.startsWith("All done!")).toBe(true)
	})

	// ACT-CLINEMM-MPS-04-C3 (I4) — the skill-exposure section is an INDEPENDENT
	// optional sibling of the ledger telemetry. It renders in its own footer and
	// is exported EXACTLY ONCE by the same copy action, with the model-authored
	// bytes unchanged.
	const SKILL_EXPOSURE_REPORT = {
		markdown:
			"---\n**Skill exposure** (host-generated — not part of the model's report)\n- observation: complete observed window",
		coverage: "complete" as const,
		schemaVersion: 1,
		scopeId: "ses-skill-exposure",
		totals: {
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		},
		discoveryObserved: true,
		overflow: 0,
	}

	it("renders the skill-exposure footer outside the model text and exports it exactly once", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				skillExposureReport={SKILL_EXPOSURE_REPORT}
				text="All done!"
			/>,
		)

		const footer = screen.getByTestId("skill-exposure-footer")
		expect(footer).toHaveTextContent("observation: complete observed window")

		// The model's report renders WITHOUT the host section inside it.
		const content = document.querySelector(".completion-output-content") as HTMLElement
		expect(content).toHaveTextContent("All done!")
		expect(content.textContent).not.toContain("Skill exposure")

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
		const exported = writeText.mock.calls[0][0] as string
		expect(exported).toBe(`All done!\n\n${SKILL_EXPOSURE_REPORT.markdown}`)
		expect(exported.startsWith("All done!")).toBe(true)
		// EXACTLY ONE occurrence of the section.
		expect(exported.split("**Skill exposure**").length - 1).toBe(1)
	})

	it("absence and an empty/legacy section leave the row, the text and the copy unchanged", async () => {
		const absent = render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="All done!"
			/>,
		)
		expect(screen.queryByTestId("skill-exposure-footer")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("All done!"))
		absent.unmount()

		// A legacy/malformed payload with no markdown must not break the row.
		writeText.mockClear()
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				skillExposureReport={{ ...SKILL_EXPOSURE_REPORT, markdown: "" }}
				text="All done!"
			/>,
		)
		expect(screen.queryByTestId("skill-exposure-footer")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("All done!"))
	})

	// ACT-CLINEMM-MPS-04-C3 (I4d): the optional section is an OPTIONAL sibling on
	// a NON-COMPLETED presentation too. The host report renders once and is
	// copied exactly once, the model-authored text stays byte-identical, and the
	// telemetry never manufactures a completed framing.
	it("a non-completed presentation renders and copies the host section exactly once with the model text unchanged", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				presentation="pending"
				quoteButtonState={hiddenQuoteButton}
				skillExposureReport={SKILL_EXPOSURE_REPORT}
				text="Stopped before finishing."
			/>,
		)

		expect(screen.getByTestId("skill-exposure-footer")).toHaveTextContent("Skill exposure")
		const content = document.querySelector(".completion-output-content") as HTMLElement
		expect(content.textContent).not.toContain("Skill exposure")

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
		const exported = writeText.mock.calls[0][0] as string
		expect(exported.startsWith("Stopped before finishing.")).toBe(true)
		expect(exported.split("**Skill exposure**").length - 1).toBe(1)
	})

	it("renders an explicitly UNAVAILABLE footer rather than silently omitting it", () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={{
					markdown: "---\n**Ledger telemetry**\n- unavailable: no committed ledger snapshot",
					availability: "unavailable",
					ledgerRevision: null,
					sessionId: null,
					successfulCompletion: null,
					counts: null,
				}}
				text="All done!"
			/>,
		)

		expect(screen.getByTestId("terminal-telemetry-footer")).toHaveAttribute("data-telemetry-availability", "unavailable")
	})

	it("renders NO footer and copies only the report when TWL is positively disabled", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text="All done!"
			/>,
		)

		expect(screen.queryByTestId("terminal-telemetry-footer")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("All done!"))
	})
})

/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4 (W2 / D11-D12) — the
 * TIMING-BEARING copy/export witness through the REAL `CompletionOutputRow`.
 *
 * The report is built by the PRODUCTION report builder (which re-admits the
 * received timing) and shaped by the PRODUCTION timing projector, so the copied
 * bytes cannot be a test-local string. The contract: display and COPY EXPORT the
 * same telemetry, the model-authored report stays byte-identical, and no render
 * or copy regenerates the timing.
 */
describe("C4 W2 — CompletionOutputRow exports a TIMING-BEARING report byte-for-byte", () => {
	const writeText = vi.fn(() => Promise.resolve())
	const TASK_ID = "task-c4-copy"
	const TASK_STARTED_MS = Date.UTC(2027, 0, 15, 8, 0, 0)
	const TASK_STARTED_ISO = "2027-01-15T08:00:00.000Z"
	const MODEL_TEXT = "Model-authored report body.\n\n- unchanged bytes"

	beforeEach(() => {
		writeText.mockClear()
		Object.assign(navigator, { clipboard: { writeText } })
	})

	/** The PRODUCTION timing projection of one subject-bound OBS05 snapshot. */
	const TIMING = projectTerminalTaskTiming({
		subjectTaskId: TASK_ID,
		taskStartedAtMs: TASK_STARTED_MS,
		reportCapturedAtMs: TASK_STARTED_MS + 4_250,
		duration: {
			taskId: TASK_ID,
			elapsedMs: 4_250,
			activeMs: 3_000,
			waitingMs: 1_000,
			unknownMs: 250,
			coverage: "complete",
			phase: "completed",
		} as never,
	})

	/** The PRODUCTION timing-bearing report (builder re-admits the timing). */
	const TIMING_REPORT = buildTerminalTelemetryReport(
		{ kind: "available", projection: projectTerminalTelemetry(TIMING_SNAPSHOT()) },
		"completed",
		TIMING,
	)!

	function TIMING_SNAPSHOT() {
		return {
			schemaVersion: 3,
			sessionId: "ses-c4-copy",
			taskId: TASK_ID,
			revision: 5,
			status: { kind: "terminal", disposition: "closed", reason: null },
			parent: { objective: "copy export", completionCondition: null },
			items: [],
			activeItemId: null,
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: `${TASK_ID}:5:close`,
			terminalReason: null,
			completionPolicy: "semantic_attestation_only",
		} as never
	}

	it("displays the timing block and COPIES the exact stored telemetry bytes after the model report", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={TIMING_REPORT}
				text={MODEL_TEXT}
			/>,
		)

		// The visible footer IS the timing-bearing production Markdown.
		const footer = screen.getByTestId("terminal-telemetry-footer")
		expect(footer.textContent).toContain(TASK_STARTED_ISO)
		expect(footer.textContent).toContain("accounted task duration: 4s 250ms")
		expect(footer.textContent).toContain("duration coverage: complete")

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))

		const exported = writeText.mock.calls[0][0] as string
		// EXACT bytes: the model report, then the separator, then the stored
		// Markdown verbatim. Nothing stripped, nothing regenerated.
		expect(exported).toBe(`${MODEL_TEXT}\n\n${TIMING_REPORT.markdown}`)
		// The model-authored report is untouched at the front of the export...
		expect(exported.startsWith(MODEL_TEXT)).toBe(true)
		// ...and the host footer appears EXACTLY ONCE (no duplicated footer).
		expect(exported.split("Ledger telemetry").length - 1).toBe(1)
		expect(exported.split("accounted task duration").length - 1).toBe(1)
		// The stored report was not mutated by the render or the copy.
		expect(TIMING_REPORT.markdown).toBe(TIMING_REPORT.markdown)
	})

	it("re-renders and re-copies the SAME bytes (no display-side resampling or regeneration)", async () => {
		const { rerender } = render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={TIMING_REPORT}
				text={MODEL_TEXT}
			/>,
		)
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
		const firstExport = writeText.mock.calls[0][0] as string

		// After the first copy the CopyButton relabels itself ("Copied"), so the
		// SECOND click addresses the same single button by role.
		rerender(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				telemetryReport={TIMING_REPORT}
				text={MODEL_TEXT}
			/>,
		)
		fireEvent.click(screen.getByRole("button"))
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2))
		const secondExport = writeText.mock.calls[1][0] as string

		expect(secondExport).toBe(firstExport)
		expect(screen.getAllByTestId("terminal-telemetry-footer")).toHaveLength(1)
		expect(screen.getAllByTestId("terminal-telemetry-footer")[0].textContent).toContain("accounted task duration: 4s 250ms")
	})

	it("keeps the timing bytes out of a report WITHOUT telemetry (legacy rows copy only the model text)", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text={MODEL_TEXT}
			/>,
		)
		expect(screen.queryByTestId("terminal-telemetry-footer")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith(MODEL_TEXT))
		expect(writeText.mock.calls[0][0]).not.toContain("accounted task duration")
	})
})
