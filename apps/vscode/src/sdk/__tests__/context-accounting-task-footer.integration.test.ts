/**
 * ACT-CLINEMM-CTX-01 — real-seam integration witness for the host-owned
 * context-accounting terminal footer.
 *
 * REAL: `SdkSessionEventCoordinator.handleSessionEvent` (observation intake),
 * `promoteCompletionAuthorityMarker` (publication seam), `MessageTranslatorState`
 * + `translateSessionEvent` + `TurnStateTracker`, and
 * `cutHostContextAccountingReportForSession` (production terminal cut).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import {
	authorizeContextAccountingScope,
	releaseContextAccountingScope,
	resolveContextAccountingReportForSession,
} from "../context-accounting-report"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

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

// C1 (R02/R10): each test drives its OWN subject incarnation. A terminal cut
// RETIRES its subject, so a second test must never reuse the same identity.
let seq = 0
let SESSION_ID = ""
let TASK_ID = ""
const MODEL_AUTHORED_REPORT = "Shipped the context footer.\n\n- bounded\n- additive"

function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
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
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "ctx-witness" }),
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

async function emitUsage(coordinator: SdkSessionEventCoordinator, totalInputTokens: number): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "usage", inputTokens: 1, outputTokens: 1, totalInputTokens, totalOutputTokens: 1 },
		},
	} as never)
}

async function emitCommittedCompaction(coordinator: SdkSessionEventCoordinator): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: {
				type: "notice",
				noticeType: "status",
				message: "compaction",
				metadata: { phase: "completed", kind: "auto_compaction" },
			},
		},
	} as never)
}

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-CTX-TASK-FOOTER-${seq}`
	TASK_ID = `TASK-CTX-TASK-FOOTER-${seq}`
	// ACT-CLINEMM-CTX-01-C2 (D01/D02): the accepted incarnation's observational
	// scope is AUTHORISED by the owner lifecycle — each test drives its own
	// fresh accepted subject, exactly as the real receiving seam authorises an
	// accepted turn-start occurrence for it.
	authorizeContextAccountingScope(SESSION_ID, TASK_ID)
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("ACT-CLINEMM-CTX-01 real-seam completion footer", () => {
	it("attaches contextAccountingReport with the observed values and conserves model bytes", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await emitUsage(coordinator, 900)
		await emitUsage(coordinator, 1840)
		await emitCommittedCompaction(coordinator)

		promote(coordinator, {
			ts: 5001,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.ts).toBe(5001)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		expect(published.text).not.toContain("Context telemetry")
		expect(published.isAuthoritativelyCompletedResult).toBe(true)

		const report = published.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published context accounting report")
		// C1 (R10): the subject scope names the SESSION and its task incarnation.
		expect(report.scopeId).toBe(`${SESSION_ID}::${TASK_ID}`)
		// C1 (R09): the session-event usage payload carries no source occurrence
		// identity, so the logical-REQUEST count is NOT claimed from delivery
		// order. The measurement planes are still observed.
		expect(report.snapshot.logicalRequestsCoverage).toBe("unavailable")
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(1840)
		// C1 (R11): a PRESENTATION compaction notice carries no committed
		// occurrence identity, so the metric is unavailable — never a count.
		expect(report.snapshot.compaction.coverage).toBe("unavailable")
		expect(report.snapshot.compaction.committedCount).toBeNull()
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.lastValue).toBeNull()
		expect(report.markdown).toContain("- logical requests: unavailable")
		expect(report.markdown).toContain("- reported input total (inclusive): 1,840")
		expect(report.markdown).toContain("- committed compactions: unavailable")
		expect(report.markdown).toContain("- final request occupancy: unavailable")
		expect(report.markdown).not.toContain("[#")
	})

	it("a late usage event after the terminal cut cannot mutate the persisted report", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await emitUsage(coordinator, 500)
		promote(coordinator, {
			ts: 6001,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})
		const frozen = emitted[0].contextAccountingReport
		expect(frozen).toBeDefined()
		if (!frozen) throw new Error("expected a persisted context accounting report")
		expect(frozen.snapshot.reportedInput.inclusiveTotal).toBe(500)

		await emitUsage(coordinator, 999999)

		// The persisted (frozen) report is immutable regardless of the late event.
		expect(frozen.snapshot.reportedInput.inclusiveTotal).toBe(500)
		expect(frozen.snapshot.logicalRequests).toBe(1)
		// A late observation may open a fresh scope, but that fresh state is a
		// NEW observation and can never rewrite the already-persisted report.
		expect(resolveContextAccountingReportForSession(SESSION_ID).scopeId).toBe(SESSION_ID)
	})
})
