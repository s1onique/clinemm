/**
 * ACT-CLINEMM-CTX-01-C2 (C2-LIFETIME, D01/D02) — REAL-RECEIVING LIFETIME
 * WITNESSES.
 *
 * REAL: `SdkSessionEventCoordinator.handleSessionEvent` intake (the real
 * receiving seam, which authorises the observational scope from the accepted
 * turn-start occurrence and then observes usage),
 * `promoteCompletionAuthorityMarker` (publication seam), and
 * `cutHostContextAccountingReportForSession` (the real terminal cut).
 *
 * NOT claimed: the usage payloads are synthetic and no live provider is
 * involved. These are REAL_PRODUCTION_SEAM witnesses.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	recordContextAccountingObservation,
	releaseContextAccountingScope,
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

const K = { state: "single", attemptCount: 1, value: 90 } as const

let seq = 0
let SESSION_ID = ""
let TASK_ID = ""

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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "ctx-c2" }),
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

/** A REAL accepted turn-start occurrence — the owner-side admission authority. */
async function acceptTurn(coordinator: SdkSessionEventCoordinator): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "iteration_start" } },
	} as never)
}

async function receiveUsage(coordinator: SdkSessionEventCoordinator, totalInputTokens: number): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: {
				type: "usage",
				inputTokens: 1,
				outputTokens: 1,
				totalInputTokens,
				totalOutputTokens: 1,
				requestOccupancy: K,
				effectiveCapacity: 500,
				occurrenceId: `OCC-${SESSION_ID}-${TASK_ID}-${totalInputTokens}`,
			},
		},
	} as never)
}

function promote(coordinator: SdkSessionEventCoordinator, ts: number): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = {
		ts,
		type: "say",
		say: "completion_result",
		text: "MODEL TEXT CONSERVED",
		partial: false,
	}
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

function publishedAt(emitted: ClineMessage[], ts: number): ClineMessage | undefined {
	return emitted.find((message) => message.ts === ts)
}

/** Fill BOTH bounded caches with other (authorised) subjects. */
function saturateBothCaches(): void {
	for (let i = 0; i < 1025; i += 1) {
		const other = `C2-LIFETIME-OTHER-${SESSION_ID}-${i}`
		authorizeContextAccountingScope(other)
		recordContextAccountingObservation(other, {
			occurrenceKey: `${other}#1`,
			reportedInputTotal: 1,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		cutHostContextAccountingReportForSession(other)
	}
}

describe("C2-LIFETIME (D01) a closed incarnation cannot reopen after both caches evict it", () => {
	it("C2-Q01/Q02: late delivery after snapshot AND retirement-marker eviction cannot republish", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await acceptTurn(coordinator)
		await receiveUsage(coordinator, 100)
		promote(coordinator, 9001)
		expect(publishedAt(emitted, 9001)?.contextAccountingReport?.snapshot.reportedInput.inclusiveTotal).toBe(100)

		// BOTH bounded caches are exceeded: 1,025 > 1,024 retirement markers and
		// 1,025 > 256 terminal snapshots.
		saturateBothCaches()

		// LATE delivery for the CLOSED incarnation.
		await receiveUsage(coordinator, 999)
		// Recut. The retained snapshot is gone, so the honest outcome is
		// `unavailable` — never NEW accounting over the late sample.
		promote(coordinator, 9002)
		const recut = publishedAt(emitted, 9002)?.contextAccountingReport
		expect(recut).toBeDefined()
		if (!recut) throw new Error("expected a published recut report")
		expect(recut.snapshot.reportedInput.inclusiveTotal).not.toBe(999)
		expect(recut.coverage).not.toBe("complete")
		expect(recut.snapshot.reportedInput.inclusiveTotal).toBeNull()
	})

	it("C2-Q03: a FRESH accepted incarnation in the same session is independently proven", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await acceptTurn(coordinator)
		await receiveUsage(coordinator, 100)
		promote(coordinator, 9101)
		expect(publishedAt(emitted, 9101)?.contextAccountingReport?.snapshot.reportedInput.inclusiveTotal).toBe(100)

		// A NEW accepted task incarnation in the SAME session.
		TASK_ID = `TASK-CTX-C2-LIFETIME-${seq}-FRESH`
		authorizeContextAccountingScope(SESSION_ID, TASK_ID)
		await receiveUsage(coordinator, 555)
		promote(coordinator, 9102)
		const fresh = publishedAt(emitted, 9102)?.contextAccountingReport
		expect(fresh).toBeDefined()
		if (!fresh) throw new Error("expected a published fresh-incarnation report")
		// The fresh incarnation never inherits stale facts.
		expect(fresh.snapshot.reportedInput.inclusiveTotal).toBe(555)
		expect(fresh.snapshot.logicalRequests).toBe(1)
	})
})

describe("C2-LIFETIME (D02) lost accounting of a LIVE scope never becomes complete", () => {
	it("C2-Q05/Q06: lost-history exhaustion leaves the still-live scope PARTIAL, never complete", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await acceptTurn(coordinator)
		await receiveUsage(coordinator, 100)

		// 1,100 other LIVE authorised scopes evict this scope's accumulator from
		// the bounded live registry (cap 64) and exceed the historic 1,024
		// loss-marker bound. The loss is now carried by the AUTHORITY entry.
		for (let i = 0; i < 1100; i += 1) {
			const other = `C2-LIFETIME-LIVE-${SESSION_ID}-${i}`
			authorizeContextAccountingScope(other)
			recordContextAccountingObservation(other, {
				occurrenceKey: `${other}#1`,
				reportedInputTotal: 1,
				requestOccupancy: K,
				effectiveCapacity: 500,
			})
		}

		// A late sample for the still-live scope.
		await receiveUsage(coordinator, 999)
		promote(coordinator, 9201)
		const report = publishedAt(emitted, 9201)?.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published report")
		// The lost evidence cannot yield a reset COMPLETE scope.
		expect(report.coverage).not.toBe("complete")
		expect(report.coverage).toBe("partial")
	})
})

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-CTX-C2-LIFETIME-${seq}`
	TASK_ID = `TASK-CTX-C2-LIFETIME-${seq}`
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})
