/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4 (W2 / D11-D12) — the
 * TIMING-BEARING DISPLAY witnesses through the REAL shared consumer.
 *
 * The pre-existing footer tests replace `MarkdownRow` with a `<div>`; this file
 * does NOT. It renders the PRODUCTION-generated footer Markdown through the REAL
 * `TerminalTelemetryFooter` -> REAL `MarkdownRow` -> REAL `MarkdownBlock`
 * pipeline, so what the operator reads is what the host published — and a
 * display-side clock resampling could not hide behind a mock.
 *
 * Every report below is built by the PRODUCTION report builder
 * (`buildTerminalTelemetryReport`), which RE-ADMITS the received timing at the
 * receiving boundary. The timing value itself comes from the PRODUCTION pure
 * projector (`projectTerminalTaskTiming`) — no test-local formatting.
 */

import type { ClineTerminalTaskTiming, TaskDurationSnapshot } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { projectTerminalTaskTiming } from "../../../../src/sdk/task-work-ledger/terminal-task-timing"
import { projectTerminalTelemetry } from "../../../../src/sdk/task-work-ledger/terminal-telemetry-projection"
import { buildTerminalTelemetryReport } from "../../../../src/sdk/task-work-ledger/terminal-telemetry-report"
import { TerminalTelemetryFooter } from "./TerminalTelemetryFooter"

const TASK_ID = "task-c4-timing-display"
const TASK_STARTED_MS = Date.UTC(2027, 0, 15, 8, 0, 0)
const REPORT_CAPTURED_MS = TASK_STARTED_MS + 4_250
const TASK_STARTED_ISO = "2027-01-15T08:00:00.000Z"
const REPORT_CAPTURED_ISO = "2027-01-15T08:00:04.250Z"

/** A REAL committed ledger snapshot shape the pure projection accepts. */
function snapshot(): Parameters<typeof projectTerminalTelemetry>[0] {
	return {
		schemaVersion: 3,
		sessionId: "ses-c4-timing",
		taskId: TASK_ID,
		revision: 9,
		status: { kind: "terminal", disposition: "closed", reason: null },
		parent: { objective: "timing display", completionCondition: null },
		items: [],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: `${TASK_ID}:9:close`,
		terminalReason: null,
		completionPolicy: "semantic_attestation_only",
	} as never
}

/** A subject-bound OBS05 duration snapshot (conserves exactly). */
function duration(overrides: Partial<TaskDurationSnapshot> = {}): TaskDurationSnapshot {
	return {
		taskId: TASK_ID,
		elapsedMs: 4_250,
		activeMs: 3_000,
		waitingMs: 1_000,
		unknownMs: 250,
		coverage: "complete",
		phase: "completed",
		...overrides,
	} as TaskDurationSnapshot
}

/** The PRODUCTION pure projector shapes the timing (reads no clock). */
function timing(observation: Partial<Parameters<typeof projectTerminalTaskTiming>[0]> = {}): ClineTerminalTaskTiming {
	return projectTerminalTaskTiming({
		subjectTaskId: TASK_ID,
		taskStartedAtMs: TASK_STARTED_MS,
		reportCapturedAtMs: REPORT_CAPTURED_MS,
		duration: duration(),
		...observation,
	})
}

const text = (): string => screen.getByTestId("terminal-telemetry-footer").textContent ?? ""

afterEach(() => {
	vi.useRealTimers()
})

describe("C4 W2 — timing-bearing report through the REAL TerminalTelemetryFooter + REAL MarkdownRow", () => {
	it("renders the exact UTC anchors, the exact accounted duration and the coverage of a completed report", () => {
		const report = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			timing(),
		)
		expect(report).toBeDefined()
		expect(report!.taskTiming?.durationAvailability).toBe("available")

		render(<TerminalTelemetryFooter report={report} />)

		expect(screen.getAllByTestId("terminal-telemetry-footer")).toHaveLength(1)
		const rendered = text()
		// The EXACT UTC anchors the host captured — not a locale rendering, not a
		// resampled "now".
		expect(rendered).toContain(TASK_STARTED_ISO)
		expect(rendered).toContain(REPORT_CAPTURED_ISO)
		// The EXACT accounted decomposition, from the production formatter.
		expect(rendered).toContain("accounted task duration: 4s 250ms")
		expect(rendered).toContain("active 3s / human waiting 1s / unclassified 250ms")
		expect(rendered).toContain("duration coverage: complete")
		// The ledger lines are NOT suppressed or altered by the timing block.
		expect(rendered).toContain("ledger revision 9")
	})

	it("distinguishes a MEASURED ZERO from UNAVAILABLE — an unavailable duration is never rendered as zero", () => {
		const zero = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			timing({
				duration: duration({ elapsedMs: 0, activeMs: 0, waitingMs: 0, unknownMs: 0, coverage: "complete" }),
			}),
		)
		const measured = render(<TerminalTelemetryFooter report={zero} />)
		const zeroText = text()
		expect(zeroText).toContain("accounted task duration: 0s")
		expect(zeroText).toContain("duration coverage: complete")
		expect(zeroText).not.toContain("accounted task duration: unavailable")
		measured.unmount()

		const unavailable = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			timing({ duration: undefined }),
		)
		expect(unavailable!.taskTiming?.durationAvailability).toBe("unavailable")
		expect(unavailable!.taskTiming?.duration).toBeNull()
		render(<TerminalTelemetryFooter report={unavailable} />)
		const unavailableText = text()
		expect(unavailableText).toContain("accounted task duration: unavailable")
		expect(unavailableText).toContain("this is NOT zero")
		expect(unavailableText).toContain("duration coverage: unavailable")
	})

	it("renders a standalone ABNORMAL (aborted) timing-bearing report through the same shared footer", () => {
		const report = buildTerminalTelemetryReport(
			{ kind: "unavailable", reason: "no committed ledger snapshot for this session" },
			"aborted",
			timing(),
		)
		expect(report!.availability).toBe("unavailable")
		expect(report!.runtimeOutcome).toBe("aborted")

		render(<TerminalTelemetryFooter report={report} />)

		const rendered = text()
		expect(screen.getByTestId("terminal-telemetry-footer")).toHaveAttribute("data-telemetry-availability", "unavailable")
		expect(rendered).toContain("incomplete telemetry")
		expect(rendered).toContain("no committed ledger snapshot for this session")
		// The independently established timing is STILL shown alongside an
		// unavailable ledger (the availability claims stay separate).
		expect(rendered).toContain(TASK_STARTED_ISO)
		expect(rendered).toContain("accounted task duration: 4s 250ms")
		expect(rendered).toContain("duration coverage: complete")
	})

	it("emits NO footer at all when TWL is positively disabled (no timing feature is invented)", () => {
		const report = buildTerminalTelemetryReport({ kind: "disabled" }, "completed", timing())
		expect(report).toBeUndefined()

		const { container } = render(<TerminalTelemetryFooter report={report} />)
		expect(container.firstChild).toBeNull()
		expect(screen.queryByTestId("terminal-telemetry-footer")).toBeNull()
	})

	it("does NOT resample the clock on display: two renders under different wall clocks are byte-identical", () => {
		const report = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			timing(),
		)
		const markdown = report!.markdown

		vi.useFakeTimers()
		vi.setSystemTime(new Date("2027-01-15T08:00:04.250Z"))
		const first = render(<TerminalTelemetryFooter report={report} />)
		const firstText = text()
		first.unmount()

		// The wall clock moved THREE DAYS forward; the displayed report must not.
		vi.setSystemTime(new Date("2027-01-18T11:22:33.444Z"))
		const second = render(<TerminalTelemetryFooter report={report} />)
		const secondText = text()

		expect(secondText).toBe(firstText)
		expect(secondText).toContain(TASK_STARTED_ISO)
		expect(secondText).toContain(REPORT_CAPTURED_ISO)
		expect(secondText).toContain("accounted task duration: 4s 250ms")
		// The rendered consumer is derived from the persisted bytes: the report
		// Markdown is untouched by either render.
		expect(report!.markdown).toBe(markdown)
		expect(second.container.textContent).not.toContain("2027-01-18")
	})

	it("keeps a malformed / hostile timing bounded and safe (never fabricated as zero, never thrown)", () => {
		// A duration that does NOT conserve elapsedMs is rejected at the
		// receiving boundary: the anchors survive, the duration degrades to
		// explicit unavailability and nothing is clamped or invented.
		const nonConserving = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			timing({ duration: duration({ elapsedMs: 9_999 }) }),
		)
		expect(nonConserving!.taskTiming?.durationAvailability).toBe("unavailable")
		expect(nonConserving!.taskTiming?.duration).toBeNull()
		const nonConservingView = render(<TerminalTelemetryFooter report={nonConserving} />)
		expect(text()).toContain("accounted task duration: unavailable")
		expect(text()).toContain("this is NOT zero")
		expect(text()).toContain(TASK_STARTED_ISO)
		nonConservingView.unmount()

		// A THROWING accessor on the received timing cannot break rendering: the
		// field is an unreadable component, not an exception.
		const hostile = { scope: "task", taskId: TASK_ID } as Record<string, unknown>
		Object.defineProperty(hostile, "taskStartedAt", {
			enumerable: true,
			get() {
				throw new Error("hostile getter")
			},
		})
		Object.defineProperty(hostile, "duration", {
			enumerable: true,
			get() {
				throw new Error("hostile getter")
			},
		})
		const hostileReport = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
			hostile as unknown as ClineTerminalTaskTiming,
		)
		expect(hostileReport).toBeDefined()
		expect(hostileReport!.taskTiming?.durationAvailability).toBe("unavailable")
		render(<TerminalTelemetryFooter report={hostileReport} />)
		expect(screen.getAllByTestId("terminal-telemetry-footer")).toHaveLength(1)
		expect(text()).toContain("accounted task duration: unavailable")
	})

	it("renders a LEGACY report that has NO taskTiming unchanged — absence invents no duration", () => {
		const legacy = buildTerminalTelemetryReport(
			{ kind: "available", projection: projectTerminalTelemetry(snapshot()) },
			"completed",
		)
		expect(legacy).toBeDefined()
		expect(legacy!.taskTiming).toBeUndefined()
		// The production renderer emits NO timing lines for a legacy report.
		expect(legacy!.markdown).not.toContain("accounted task duration")

		render(<TerminalTelemetryFooter report={legacy} />)

		const rendered = text()
		expect(rendered).toContain("ledger revision 9")
		expect(rendered).not.toContain("task started:")
		expect(rendered).not.toContain("accounted task duration")
		expect(rendered).not.toContain("duration coverage")
	})
})
