/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — W1 RED witness (feature
 * absence) and W2 real-seam witnesses for the TASK-duration telemetry footer.
 *
 * WHAT IS REAL
 *   - `TaskTelemetryTracker` + `TurnStateTracker` -> the REAL OBS05 accounting
 *     driven by an injected monotonic clock (exact synthetic chronology).
 *   - `openTaskWorkLedgerBinding` -> the REAL TWL binding + compiled Elm kernel.
 *   - `SdkSessionEventCoordinator.promoteCompletionAuthorityMarker` -> the REAL
 *     completion-authorization publication seam.
 *   - `resolveTerminalTelemetryReportForSession` -> the REAL production resolver
 *     (never injected).
 *
 * THE W1 RED CLAIM: on the UNMODIFIED production seam a valid terminal report
 * carries NO task-timing observation at all (no `taskTiming` field and no timing
 * lines in the footer). After the bounded projection + wiring the SAME witness
 * goes GREEN.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TaskTelemetryTracker } from "../task-telemetry-tracker"
import { disposeTaskWorkLedgerBinding, openTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import { captureTerminalTaskTimingForTracker } from "../task-work-ledger/terminal-task-timing"
import { TWL_TERMINAL_TELEMETRY_FOOTER_HEADING } from "../task-work-ledger/terminal-telemetry-report"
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

const SESSION_ID = "SESSION-TWL-TERMINAL-DURATION-TELEMETRY"
const TASK_ID = "TASK-TWL-TERMINAL-DURATION-TELEMETRY"
const MODEL_AUTHORED_REPORT = "Shipped the timing projection.\n\n- bounded\n- additive"
const TASK_STARTED_MS = 1_800_000_000_000
const REPORT_CAPTURED_MS = TASK_STARTED_MS + 20_000

class TestClock {
	private current = 0
	readonly now = (): number => this.current
	advance(ms: number): void {
		this.current += ms
	}
}

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-terminal-duration-"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

function writeAuthorizedReport(): string {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n| R2 | ok |\n")
	return reportPath
}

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

/**
 * ACT-…-C1 (W2 / F03): the REAL production composition, with only the CLOCK and
 * the environment injected — no test-side timing reconstruction.
 *
 *   incumbent subject/lifecycle authority   (the real tracker, started for the
 *                                            real subject by makeTracker)
 *     -> TaskTelemetryTracker.captureTaskTimingForSubject   (read-only, subject-checked)
 *       -> captureTerminalTaskTiming                        (reads the wall clock ONCE)
 *         -> projectTerminalTaskTiming                      (pure validation/shape)
 *           -> [coordinator] -> resolveTerminalTelemetryReportForSession
 *                                            (real resolver, subject-conserving)
 *             -> the accepted terminal row publication
 *
 * The SAME shared function the production controller calls
 * (`captureTerminalTaskTimingForTracker`) is used here, so the witness cannot
 * diverge from production by constructing a `ClineTerminalTaskTiming` itself.
 */
function makeCapture(tracker: TaskTelemetryTracker, wallClockMs: number = REPORT_CAPTURED_MS) {
	return (subject: string) => captureTerminalTaskTimingForTracker(tracker, subject, () => wallClockMs)
}

function makeCoordinator(
	sink: (message: ClineMessage) => void,
	capture?: (subject: string) => unknown,
): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs: never, writerId: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "duration-witness" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// DELIBERATELY OMITTED: `resolveTerminalTelemetryReport` (production default).
		...(capture ? { captureTerminalTaskTiming: capture } : {}),
	} as unknown as SdkSessionEventCoordinatorOptions
	return new SdkSessionEventCoordinator(options)
}

function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

function countFooters(markdown: string): number {
	return markdown.split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
}

describe("ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01", () => {
	it("W1 RED / D01 — the accepted completion report carries the authoritative TASK timing", async () => {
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

		const reportPath = writeAuthorizedReport()
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "project the authoritative task timing into the footer",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(binding).not.toBeNull()
		await binding!.verifyItem("root")
		await binding!.coordinator.evaluateCompletion()
		const committed = binding!.coordinator.model()
		expect(committed.status.kind).toBe("terminal")

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message), makeCapture(tracker))
		const completionRow: ClineMessage = {
			ts: 4242,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		}
		promote(coordinator, completionRow)

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		const report = published.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(countFooters(report!.markdown)).toBe(1)

		// --- THE DISCRIMINATING ASSERTION (RED: field absent on the unmodified seam) ---
		const timing = (report as { taskTiming?: unknown }).taskTiming as
			| {
					scope?: string
					taskId?: string | null
					taskStartedAt?: string | null
					reportCapturedAt?: string | null
					durationAvailability?: string
					duration?: {
						elapsedMs: number
						activeMs: number
						waitingMs: number
						unknownMs: number
						coverage: string
					} | null
			  }
			| undefined
		expect(timing).toBeDefined()
		expect(timing!.scope).toBe("task")
		expect(timing!.taskId).toBe(SESSION_ID)
		expect(timing!.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(timing!.reportCapturedAt).toBe(new Date(REPORT_CAPTURED_MS).toISOString())
		expect(timing!.durationAvailability).toBe("available")
		expect(timing!.duration).toEqual({
			elapsedMs: 16_000,
			activeMs: 11_000,
			waitingMs: 5_000,
			unknownMs: 0,
			coverage: "complete",
		})

		// Deterministic, locale-independent footer lines.
		expect(report!.markdown).toContain(`- task started: ${new Date(TASK_STARTED_MS).toISOString()}`)
		expect(report!.markdown).toContain(`- report captured: ${new Date(REPORT_CAPTURED_MS).toISOString()}`)
		expect(report!.markdown).toContain("- accounted task duration: 16s — active 11s / human waiting 5s / unclassified 0s")
		expect(report!.markdown).toContain("- duration coverage: complete")

		// Execution neutrality: model bytes, Ledger metadata and row identity unchanged.
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		expect(published.text).not.toContain(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING)
		expect(report!.availability).toBe("available")
		expect(report!.ledgerRevision).toBe(committed.revision)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
	})
})
