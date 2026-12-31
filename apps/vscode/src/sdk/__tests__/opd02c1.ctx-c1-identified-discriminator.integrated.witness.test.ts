/**
 * ACT-CLINEMM-OPD-02-C1 — INTEGRATED CTX-01-C1 IDENTIFIED-VS-UNIDENTIFIED
 * CONTEXT-DELIVERY DISCRIMINATOR (versioned qualification successor; OWN route
 * `vitest.config.opd02c1.ts`; EXCLUDED from the base stream).
 *
 * WHY THIS EXISTS. The CTX-01-C1 production closure (R09) means the
 * coordinator's own `observeContextAccounting` intake admits a `usage`
 * delivery WITHOUT a source occurrence identity as `identified: false`, so the
 * logical-REQUEST count of that subject stays `unavailable` rather than
 * counting delivery order. The CTX suites cover the report layer and the
 * `RuntimeEventAdapter` bridge; what was NOT observed on the integrated
 * subject is the DISCRIMINATOR at the coordinator intake itself: the SAME
 * delivery shape, once WITH and once WITHOUT `occurrenceId`, must yield two
 * different logical-request coverages.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the coordinator intake, the real
 * `recordContextAccountingObservation` accumulator and the real
 * `resolveContextAccountingReportForSession` projection. The `usage` delivery
 * is a test-supplied producer payload. NOT LIVE.
 *
 * WHY IT MATTERS TO THIS ACT: the OPD-02 coordinator delta (the optional
 * `holdReason` argument on `setTurnPhase`) is the ONLY coordinator change the
 * OPD-02 commit introduced. These rows show that the INCOMING CTX C1
 * occurrence/identity accounting semantics are still intact on the SAME
 * committed coordinator bytes — i.e. the two ACTs coexist.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { releaseContextAccountingScope, resolveContextAccountingReportForSession } from "../context-accounting-report"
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

let seq = 0
let SESSION_ID = ""
let TASK_ID = ""

function makeCoordinator(): SdkSessionEventCoordinator {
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
		messages: { appendAndEmit: vi.fn(), emitHookMessage: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs: never, writerId: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "opd02c1-ctx" }),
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

/** Deliver ONE `usage` agent event to the real coordinator intake. */
async function deliverUsage(coordinator: SdkSessionEventCoordinator, usage: Record<string, unknown>): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "usage", ...usage } },
	} as never)
}

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-OPD02C1-CTX-${seq}`
	TASK_ID = `TASK-OPD02C1-CTX-${seq}`
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("ACT-CLINEMM-OPD-02-C1 — the incoming CTX-01-C1 identity accounting is conserved on the OPD-02-integrated coordinator", () => {
	it("C1-CTX-1: a delivery WITH a source occurrenceId is an identified logical request", async () => {
		const coordinator = makeCoordinator()
		await deliverUsage(coordinator, {
			inputTokens: 170,
			outputTokens: 8,
			totalInputTokens: 170,
			totalCacheReadTokens: 0,
			totalCacheWriteTokens: 0,
			occurrenceId: "REQ-OCC-IDENTIFIED",
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
		})
		const snapshot = resolveContextAccountingReportForSession(SESSION_ID, TASK_ID).snapshot
		expect(`requests:${snapshot.logicalRequests}`).toBe("requests:1")
		expect(`coverage:${snapshot.logicalRequestsCoverage}`).toBe("coverage:available")
		expect(`finalOccupancy:${snapshot.occupancy.finalValue}`).toBe("finalOccupancy:90")
	})

	it("C1-CTX-2: the SAME delivery WITHOUT an occurrenceId stays UNIDENTIFIED — no fabricated logical request", async () => {
		const coordinator = makeCoordinator()
		await deliverUsage(coordinator, {
			inputTokens: 170,
			outputTokens: 8,
			totalInputTokens: 170,
			totalCacheReadTokens: 0,
			totalCacheWriteTokens: 0,
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
		})
		const snapshot = resolveContextAccountingReportForSession(SESSION_ID, TASK_ID).snapshot
		// The measurement plane is still observed ...
		expect(`finalOccupancy:${snapshot.occupancy.finalValue}`).toBe("finalOccupancy:90")
		expect(`reportedInput:${snapshot.reportedInput.inclusiveTotal}`).toBe("reportedInput:170")
		// ... but the logical-REQUEST count may NOT be presented as available.
		expect(`coverage:${snapshot.logicalRequestsCoverage}`).toBe("coverage:unavailable")
	})

	it("C1-CTX-3: the identified/unidentified pair is a REAL discriminator on the same coordinator bytes", async () => {
		const identifiedCoordinator = makeCoordinator()
		await deliverUsage(identifiedCoordinator, {
			inputTokens: 10,
			outputTokens: 1,
			totalInputTokens: 10,
			occurrenceId: "REQ-OCC-PAIR",
			requestOccupancy: { state: "known", value: 42, attemptCount: 1 },
		})
		const identifiedSnapshot = resolveContextAccountingReportForSession(SESSION_ID, TASK_ID).snapshot

		// Fresh subject for the unidentified arm (distinct scope key).
		seq += 1
		const unidentifiedSession = `SESSION-OPD02C1-CTX-${seq}`
		const unidentifiedTask = `TASK-OPD02C1-CTX-${seq}`
		// Re-point the harness's subject identity, then build a FRESH coordinator
		// for the second arm so the two arms share no tracker/translator state.
		SESSION_ID = unidentifiedSession
		TASK_ID = unidentifiedTask
		const unidentifiedCoordinator = makeCoordinator()
		await deliverUsage(unidentifiedCoordinator, {
			inputTokens: 10,
			outputTokens: 1,
			totalInputTokens: 10,
			requestOccupancy: { state: "known", value: 42, attemptCount: 1 },
		})
		const unidentifiedSnapshot = resolveContextAccountingReportForSession(SESSION_ID, TASK_ID).snapshot

		expect(identifiedSnapshot.logicalRequestsCoverage).not.toBe(unidentifiedSnapshot.logicalRequestsCoverage)
		expect(`${identifiedSnapshot.logicalRequestsCoverage}|${unidentifiedSnapshot.logicalRequestsCoverage}`).toBe(
			"available|unavailable",
		)
		releaseContextAccountingScope(unidentifiedSession, unidentifiedTask)
	})
})
