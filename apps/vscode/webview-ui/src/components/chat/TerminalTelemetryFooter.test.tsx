/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W3/L) — witness for the ONE
 * presentation consumer shared by every row that can carry telemetry.
 *
 * The point of this file is that the SAME component renders the footer for the
 * completed report (`CompletionOutputRow`) and for the aborted/failed rows
 * (`ChatRow`). If display and copy/export ever diverge, they diverge here.
 */

import type { ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { TerminalTelemetryFooter } from "./TerminalTelemetryFooter"

vi.mock("./MarkdownRow", () => ({
	MarkdownRow: ({ markdown }: { markdown: string }) => <div data-testid="markdown-consumer">{markdown}</div>,
}))

function report(overrides: Partial<ClineTerminalTelemetryReport> = {}): ClineTerminalTelemetryReport {
	return {
		markdown: "---\n**Ledger telemetry** (host-generated — not part of the model's report)\n- ledger revision 7",
		runtimeOutcome: "aborted",
		availability: "available",
		ledgerRevision: 7,
		sessionId: "ses-1",
		successfulCompletion: false,
		counts: null,
		...overrides,
	}
}

describe("TerminalTelemetryFooter (shared presentation consumer)", () => {
	it("renders nothing when there is no report or no markdown", () => {
		const { container, rerender } = render(<TerminalTelemetryFooter />)
		expect(container.firstChild).toBeNull()
		rerender(<TerminalTelemetryFooter report={report({ markdown: "" })} />)
		expect(container.firstChild).toBeNull()
	})

	it("renders exactly ONE footer through the sanitizing Markdown consumer", () => {
		render(<TerminalTelemetryFooter report={report()} />)
		expect(screen.getAllByTestId("terminal-telemetry-footer")).toHaveLength(1)
		expect(screen.getAllByTestId("markdown-consumer")).toHaveLength(1)
		expect(screen.getByTestId("markdown-consumer").textContent).toContain("ledger revision 7")
		// The footer is labelled as host-generated for assistive technology.
		expect(screen.getByLabelText("Ledger telemetry (host-generated)")).toBeTruthy()
	})

	it("exposes availability so an unavailable source is not mistaken for absence", () => {
		render(
			<TerminalTelemetryFooter
				report={report({ availability: "unavailable", markdown: "---\n- unavailable: no snapshot; this is NOT zero" })}
			/>,
		)
		expect(screen.getByTestId("terminal-telemetry-footer").getAttribute("data-telemetry-availability")).toBe("unavailable")
	})

	it("renders the incomplete-telemetry statement carried by an unsuccessful outcome", () => {
		render(
			<TerminalTelemetryFooter
				report={report({ runtimeOutcome: "failed", markdown: "---\n- runtime outcome: `failed` — incomplete telemetry" })}
			/>,
		)
		expect(screen.getByTestId("markdown-consumer").textContent).toContain("incomplete telemetry")
	})
})
