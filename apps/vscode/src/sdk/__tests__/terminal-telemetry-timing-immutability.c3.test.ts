/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3 — narrow D11/D12
 * immutability discriminator for the C3 M3b semantic mutation class.
 *
 * WHAT IS REAL
 *   - `TaskTelemetryTracker` + `TurnStateTracker` -> the REAL OBS05 accounting
 *     driven by an injected monotonic clock (exact synthetic chronology).
 *   - `captureTerminalTaskTimingForTracker` -> the ONE shared production
 *     composition; its wall clock is read EXACTLY ONCE at the capture boundary.
 *   - `openTaskWorkLedgerBinding` -> the REAL TWL binding + compiled Elm kernel.
 *   - `resolveTerminalTelemetryReportForSession` -> the REAL production resolver
 *     (never injected), i.e. the actual replay/republication boundary that
 *     consumes a PREVIOUSLY CAPTURED timing value.
 *
 * THE CLAIM: an accepted report carrying a captured timing is IMMUTABLE under
 * replay/republication. Re-resolving with the persisted timing after the system
 * wall clock has moved far past the capture instant must reproduce the OLD
 * report bytes, the ORIGINAL report-capture anchor, and must read no new
 * capture clock. A replay that re-sampled a clock (or replaced the captured
 * anchor) makes this witness RED.
 *
 * SYNTHETIC chronology + REAL_PRODUCTION_SEAM. Not LIVE.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineTerminalTaskTiming, ClineTerminalTelemetryReport } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { TaskTelemetryTracker } from "../task-telemetry-tracker"
import {
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { captureTerminalTaskTimingForTracker } from "../task-work-ledger/terminal-task-timing"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const SESSION_ID = "SESSION-C3-M3B-TIMING-IMMUTABLE"
const TASK_ID = "TASK-C3-M3B-TIMING-IMMUTABLE"
const TASK_STARTED_MS = 1_800_000_000_000
const REPORT_CAPTURED_MS = TASK_STARTED_MS + 20_000
/** A system wall clock far past the capture instant (later replay). */
const LATER_SYSTEM_MS = Date.UTC(2030, 0, 1, 0, 0, 0)

class TestClock {
	private current = 0
	readonly now = (): number => this.current
	advance(ms: number): void {
		this.current += ms
	}
}

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "c3-m3b-timing-immutable-"))
})

afterEach(() => {
	vi.useRealTimers()
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/** The REAL OBS05 accounting, driven by the REAL lifecycle owner. */
function makeTracker(clock: TestClock): { tracker: TaskTelemetryTracker; turnState: TurnStateTracker } {
	const tracker = new TaskTelemetryTracker(clock.now)
	const turnState = new TurnStateTracker(new MessageIdMinter())
	turnState.subscribe((phase, anchorTs) => {
		tracker.observeTurnPhase(phase, anchorTs)
	})
	tracker.startTask(SESSION_ID, TASK_STARTED_MS)
	return { tracker, turnState }
}

function requireReport(report: ClineTerminalTelemetryReport | undefined): ClineTerminalTelemetryReport {
	expect(report).toBeDefined()
	if (report === undefined) throw new Error("resolver returned no report")
	return report
}

describe("C3 M3b — replay/republication uses the IMMUTABLE captured timing", () => {
	it("reproduces the accepted bytes and original anchor, and reads no new capture clock", async () => {
		const clock = new TestClock()
		const { tracker, turnState } = makeTracker(clock)
		// Exact synthetic chronology: active 10s, waiting 5s, active 1s => 16s total.
		turnState.set("streaming")
		clock.advance(10_000)
		turnState.set("awaiting_followup")
		clock.advance(5_000)
		turnState.set("streaming")
		clock.advance(1_000)
		turnState.set("completed")

		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n")
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "qualify timing immutability under replay",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(binding).not.toBeNull()
		await binding!.verifyItem("root")
		await binding!.coordinator.evaluateCompletion()
		const committed = binding!.coordinator.model()

		// ONE capture at the report boundary: the injected wall clock is read once.
		let captureClockReads = 0
		const capturedTiming = captureTerminalTaskTimingForTracker(tracker, SESSION_ID, () => {
			captureClockReads += 1
			return REPORT_CAPTURED_MS
		})
		expect(captureClockReads).toBe(1)
		expect(capturedTiming).toBeDefined()
		if (capturedTiming === undefined) throw new Error("capture produced no timing")
		expect(capturedTiming.reportCapturedAt).toBe(new Date(REPORT_CAPTURED_MS).toISOString())

		// The accepted report carrying the captured timing.
		const accepted = requireReport(
			resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, capturedTiming),
		)
		expect(accepted.availability).toBe("available")
		expect(accepted.ledgerRevision).toBe(committed.revision)
		expect(accepted.taskTiming?.reportCapturedAt).toBe(new Date(REPORT_CAPTURED_MS).toISOString())
		expect(accepted.taskTiming?.duration).toEqual({
			elapsedMs: 16_000,
			activeMs: 11_000,
			waitingMs: 5_000,
			unknownMs: 0,
			coverage: "complete",
		})

		// Persist the accepted row exactly the way the message store does.
		const persistedTiming = JSON.parse(JSON.stringify(capturedTiming)) as ClineTerminalTaskTiming
		const persistedMarkdown = accepted.markdown

		// LATER REPLAY: the system wall clock is far past the capture instant.
		vi.useFakeTimers()
		try {
			vi.setSystemTime(LATER_SYSTEM_MS)
			const replayed = requireReport(
				resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, persistedTiming),
			)
			// The OLD report bytes and the ORIGINAL capture anchor survive verbatim.
			expect(replayed.markdown).toBe(persistedMarkdown)
			expect(replayed.taskTiming).toEqual(accepted.taskTiming)
			expect(replayed.taskTiming?.reportCapturedAt).toBe(new Date(REPORT_CAPTURED_MS).toISOString())
			expect(replayed.markdown).toContain(`- report captured: ${new Date(REPORT_CAPTURED_MS).toISOString()}`)
			// No re-sampled wall clock reached the replayed report.
			expect(replayed.markdown).not.toContain(new Date(LATER_SYSTEM_MS).toISOString())
			expect(replayed.taskTiming?.reportCapturedAt).not.toBe(new Date(LATER_SYSTEM_MS).toISOString())
			// The capture composition was never invoked again.
			expect(captureClockReads).toBe(1)

			// A further replay is equally stable (no accumulation / drift).
			const again = requireReport(
				resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, persistedTiming),
			)
			expect(again.markdown).toBe(persistedMarkdown)
			expect(again.taskTiming).toEqual(accepted.taskTiming)
		} finally {
			vi.useRealTimers()
		}
	})
})
