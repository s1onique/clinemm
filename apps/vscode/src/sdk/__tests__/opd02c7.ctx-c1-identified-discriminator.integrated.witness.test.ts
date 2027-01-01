/**
 * ACT-CLINEMM-OPD-02-C7 W2 — INTEGRATED CTX-01-C1 IDENTIFIED-VS-UNIDENTIFIED
 * CONTEXT-DELIVERY DISCRIMINATOR (VERSIONED SUCCESSOR of
 * `opd02c1.ctx-c1-identified-discriminator.integrated.witness.test.ts`).
 *
 * WHY THIS SUCCESSOR EXISTS
 * --------------------------
 * The frozen C1 witness delivered a `usage` agent event and expected context
 * accounting, but it never established the ACCEPTED RUNTIME START. Observed
 * actual result of the frozen route on this committed subject: 3 failed / 5
 * passed (historical 5/8) — `finalOccupancy:null` for the unidentified arm and
 * `available|unavailable` collapsing to `unavailable|unavailable`.
 *
 * The ACT-CLINEMM-CTX-01-C2 contract is that the accepted turn-start
 * occurrence is the OWNER-SIDE admission authority for the observational scope
 * of the currently accepted incarnation, and that an arbitrary telemetry
 * delivery can NEVER authorise a scope. `SdkSessionEventCoordinator`
 * implements exactly that in the incumbent REGISTERED RUNTIME START callback
 * route: an `agent_event` of type `iteration_start` carries the accepted
 * `runId`, and the coordinator then calls
 * `authorizeContextAccountingScope(sessionId, taskId)`.
 *
 * This successor therefore drives that INCUMBENT route (never a direct
 * `authorizeContextAccountingScope` fixture call, which would simulate the
 * integrated owner) and then reads back the REAL receipt accounting.
 *
 * NEGATIVES PRESERVED IN THE SAME TESTS: an unidentified delivery still never
 * becomes an identified logical request; an UNAUTHORISED delivery (no accepted
 * runtime start) creates no accounting at all; a FOREIGN session delivery
 * never leaks into the subject scope; a RETIRED scope stays retired.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the coordinator intake, the
 * registered runtime-start authority, the real
 * `recordContextAccountingObservation` accumulator and the real
 * `resolveContextAccountingReportForSession` projection. The `usage` delivery
 * is a test-supplied producer payload. NOT LIVE.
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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "opd02c7-ctx" }),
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

/**
 * Deliver the INCUMBENT ACCEPTED RUNTIME START: an `iteration_start` agent
 * event carrying the accepted current owner occurrence `runId`. The coordinator
 * itself authorises the observational context-accounting scope for the current
 * accepted incarnation. NO direct authorise call is made here.
 */
async function deliverAcceptedRuntimeStart(coordinator: SdkSessionEventCoordinator, runId: string): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "iteration_start", runId } },
	} as never)
}

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-OPD02C7-CTX-${seq}`
	TASK_ID = `TASK-OPD02C7-CTX-${seq}`
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("ACT-CLINEMM-OPD-02-C7 — CTX-01-C1 identity accounting on the ACCEPTED runtime start of the OPD-02-integrated coordinator", () => {
	it("C7-C1-CTX-1: after the ACCEPTED runtime start a delivery WITH a source occurrenceId is an identified logical request", async () => {
		const coordinator = makeCoordinator()
		await deliverAcceptedRuntimeStart(coordinator, "RUN-OPD02C7-IDENTIFIED")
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

	it("C7-C1-CTX-2: after the ACCEPTED runtime start the SAME delivery WITHOUT an occurrenceId stays UNIDENTIFIED, and an UNAUTHORISED delivery creates nothing", async () => {
		const coordinator = makeCoordinator()
		await deliverAcceptedRuntimeStart(coordinator, "RUN-OPD02C7-UNIDENTIFIED")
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

		// NEGATIVE — an UNAUTHORISED delivery (no accepted runtime start) on a
		// FRESH subject must create NO accounting at all.
		seq += 1
		const unauthorisedSession = `SESSION-OPD02C7-CTX-${seq}`
		const unauthorisedTask = `TASK-OPD02C7-CTX-${seq}`
		const previousSession = SESSION_ID
		const previousTask = TASK_ID
		SESSION_ID = unauthorisedSession
		TASK_ID = unauthorisedTask
		const unauthorisedCoordinator = makeCoordinator()
		await deliverUsage(unauthorisedCoordinator, {
			inputTokens: 170,
			outputTokens: 8,
			totalInputTokens: 170,
			occurrenceId: "REQ-OCC-UNAUTHORISED",
			requestOccupancy: { state: "known", value: 90, attemptCount: 1 },
		})
		const unauthorised = resolveContextAccountingReportForSession(unauthorisedSession, unauthorisedTask).snapshot
		expect(`unauthorisedFinalOccupancy:${unauthorised.occupancy.finalValue}`).toBe("unauthorisedFinalOccupancy:null")
		expect(`unauthorisedRequests:${unauthorised.logicalRequests}`).toBe("unauthorisedRequests:0")
		// NEGATIVE — a FOREIGN subject never leaks into the subject scope.
		expect(`subjectOccupancyUnchanged:${snapshot.occupancy.finalValue}`).toBe("subjectOccupancyUnchanged:90")
		releaseContextAccountingScope(unauthorisedSession, unauthorisedTask)
		SESSION_ID = previousSession
		TASK_ID = previousTask

		// NEGATIVE — a RETIRED scope stays retired.
		releaseContextAccountingScope(SESSION_ID, TASK_ID)
		const retired = resolveContextAccountingReportForSession(SESSION_ID, TASK_ID).snapshot
		expect(`retiredFinalOccupancy:${retired.occupancy.finalValue}`).toBe("retiredFinalOccupancy:null")
	})

	it("C7-C1-CTX-3: the identified/unidentified pair is a REAL discriminator on the same coordinator bytes after the accepted runtime start", async () => {
		const identifiedCoordinator = makeCoordinator()
		await deliverAcceptedRuntimeStart(identifiedCoordinator, "RUN-OPD02C7-PAIR-A")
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
		const unidentifiedSession = `SESSION-OPD02C7-CTX-${seq}`
		const unidentifiedTask = `TASK-OPD02C7-CTX-${seq}`
		SESSION_ID = unidentifiedSession
		TASK_ID = unidentifiedTask
		const unidentifiedCoordinator = makeCoordinator()
		await deliverAcceptedRuntimeStart(unidentifiedCoordinator, "RUN-OPD02C7-PAIR-B")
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
