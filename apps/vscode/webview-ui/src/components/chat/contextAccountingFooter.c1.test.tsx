/**
 * ACT-CLINEMM-CTX-01-C1 (C1-FOOTER / R07) — the ACTUALLY VISIBLE deterministic
 * ASCII completion footer.
 *
 * Drives the REAL `CompletionOutputRow` (the authorized completion output
 * path): the host-generated `contextAccountingReport` is rendered as its own
 * PRE-FORMATTED ASCII block and is exported by the row's copy action, while
 * the model-authored `text` bytes stay untouched and are never merged with it.
 */
import type { ClineContextAccountingReport } from "@shared/ExtensionMessage"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	recordContextAccountingObservation,
} from "../../../../src/sdk/context-accounting-report"
import { CompletionOutputRow } from "./CompletionOutputRow"
import type { TerminalReportFraming } from "./terminalReportFraming"

vi.mock("@/components/common/MarkdownBlock", () => ({
	default: ({ markdown }: { markdown: string }) => <div data-testid="model-text">{markdown}</div>,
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
		VSCodeButton: ({ children }: { children?: React.ReactNode }) => <button type="button">{children}</button>,
	}
})

const hiddenQuoteButton = { visible: false, top: 0, left: 0, selectedText: "" }

const COMPLETED_FRAMING: TerminalReportFraming = {
	kind: "completed",
	label: "Completed",
	ariaLabel: "Task completed",
	title: "Task completed successfully",
}

const MODEL_TEXT = "Shipped the context footer.\n\n- bounded\n- additive"

const REPORT: ClineContextAccountingReport = {
	markdown: [
		"Context telemetry",
		"Window (effective input capacity): 500",
		"Final request occupancy: 90 (18%)",
		"[####................]",
	].join("\n"),
	schemaVersion: 2,
	scopeId: "SESSION-X::TASK-X",
	coverage: "complete",
	snapshot: {
		schemaVersion: 2,
		scopeId: "SESSION-X::TASK-X",
		coverage: "complete",
		overflow: 0,
		logicalRequests: 1,
		logicalRequestsCoverage: "available",
		reportedInput: { coverage: "available", inclusiveTotal: 170, cacheReadTotal: null, cacheWriteTotal: null },
		occupancy: {
			coverage: "available",
			finalValue: 90,
			finalModelId: "MiniMax-M3.1-Flash",
			finalCapacity: 500,
			lastValue: 90,
			lastModelId: "MiniMax-M3.1-Flash",
			lastCapacity: 500,
			peakValue: 90,
			peakRequestIdentity: "REQ-OCC-1",
			peakModelId: "MiniMax-M3.1-Flash",
			peakCapacity: 500,
			knownObservations: 1,
			unknownObservations: 0,
		},
		capacity: { coverage: "available", value: 500, modelId: "MiniMax-M3.1-Flash" },
		composition: { coverage: "unavailable", estimateTokens: null },
		compaction: { coverage: "unavailable", committedCount: null },
	},
}

describe("ACT-CLINEMM-CTX-01-C1 (R07) rendered and copied context-accounting footer", () => {
	const writeText = vi.fn(() => Promise.resolve())

	beforeEach(() => {
		writeText.mockClear()
		Object.assign(navigator, { clipboard: { writeText } })
	})

	it("renders the host report as its own preformatted ASCII block with model bytes untouched", () => {
		render(
			<CompletionOutputRow
				contextAccountingReport={REPORT}
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text={MODEL_TEXT}
			/>,
		)

		// The model-authored bytes are exactly what the model produced — the
		// host section is NEVER merged into them.
		expect(screen.getByTestId("model-text")).toHaveTextContent("Shipped the context footer.")
		expect(screen.getByTestId("model-text")).not.toHaveTextContent("Context telemetry")

		// The host section is its own visible block.
		const footer = screen.getByTestId("context-accounting-footer")
		expect(footer.tagName).toBe("PRE")
		expect(footer).toHaveTextContent("Context telemetry")
		expect(footer).toHaveTextContent("Final request occupancy: 90 (18%)")
		expect(footer).toHaveTextContent("[####................]")
	})

	it("copies the model text with the host report appended exactly once", async () => {
		render(
			<CompletionOutputRow
				contextAccountingReport={REPORT}
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text={MODEL_TEXT}
			/>,
		)

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))

		await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${MODEL_TEXT}\n\n${REPORT.markdown}`))
		const copied = writeText.mock.calls[0][0] as string
		// Appended exactly once.
		expect(copied.split("Context telemetry").length - 1).toBe(1)
		// The model bytes are conserved as the prefix, byte for byte.
		expect(copied.startsWith(MODEL_TEXT)).toBe(true)
	})

	it("renders and copies nothing extra when the row carries no report", async () => {
		render(
			<CompletionOutputRow
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text={MODEL_TEXT}
			/>,
		)

		expect(screen.queryByTestId("context-accounting-footer")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith(MODEL_TEXT))
	})

	it("renders the report produced by the REAL host terminal cut for the SAME row", async () => {
		// COMPOSED witness: the report is NOT constructed by the test. It is
		// produced by the real host terminal cut on a real observation, then
		// handed to the real webview row exactly as the host publication path
		// delivers it.
		const scope = `SESSION-C1-COMPOSED-${Date.now()}`
		// ACT-CLINEMM-CTX-01-C2 (§2.1): the REAL owner authorizes the
		// observational scope for its LIVE subject incarnation before any
		// observation is admitted — the admission authority is never inferred
		// from telemetry alone.
		expect(authorizeContextAccountingScope(scope)).toBe(true)
		recordContextAccountingObservation(scope, {
			occurrenceKey: "REQ-OCC-1",
			reportedInputTotal: 170,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 } as never,
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(scope)
		expect(report.coverage).not.toBe("unavailable")

		render(
			<CompletionOutputRow
				contextAccountingReport={report}
				framing={COMPLETED_FRAMING}
				handleQuoteClick={vi.fn()}
				quoteButtonState={hiddenQuoteButton}
				text={MODEL_TEXT}
			/>,
		)

		const footer = screen.getByTestId("context-accounting-footer")
		expect(footer.tagName).toBe("PRE")
		expect(footer).toHaveTextContent("- final request occupancy: 90 (18%)")
		expect(footer).not.toHaveTextContent("final request occupancy: 170")
		// The model-authored bytes are still exactly the model's.
		expect(screen.getByTestId("model-text")).toHaveTextContent("Shipped the context footer.")
		expect(screen.getByTestId("model-text")).not.toHaveTextContent("Context telemetry")

		fireEvent.click(screen.getByRole("button", { name: "Copy response" }))
		await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${MODEL_TEXT}\n\n${report.markdown}`))
	})
})
