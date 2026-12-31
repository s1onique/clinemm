/**
 * ACT-CLINEMM-CTX-01-C2 (C2-LIFETIME, C2-Q03) — REAL-RECEIVING INCARNATION
 * BINDING WITNESS.
 *
 * §2.1: "Subject identity includes actual incarnation, not mutable current-task
 * attribution of an old event. Establish true accepted binding before
 * admitting/cutting; reject old/foreign/ambiguous delivery."
 *
 * REAL: `SdkSessionEventCoordinator.handleSessionEvent` intake,
 * `promoteCompletionAuthorityMarker` publication and the host terminal cut.
 * NOT claimed: a live provider; the usage payloads are synthetic
 * (REAL_PRODUCTION_SEAM witness).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { authorizeContextAccountingScope, releaseContextAccountingScope } from "../context-accounting-report"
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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "ctx-c2-q03" }),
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

async function acceptTurn(coordinator: SdkSessionEventCoordinator, runId: string): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "iteration_start", runId } },
	} as never)
}

async function receiveUsage(
	coordinator: SdkSessionEventCoordinator,
	occurrenceId: string,
	totalInputTokens: number,
	runId?: string,
): Promise<void> {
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
				occurrenceId,
				...(runId !== undefined ? { runId } : {}),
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

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-CTX-C2-Q03-${seq}`
	TASK_ID = `TASK-CTX-C2-Q03-${seq}`
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("C2-Q03 the real receiving path binds a delivery to its owning incarnation", () => {
	it("a LATE delivery carrying the closed incarnation's occurrence identity does not contaminate the fresh incarnation", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		// Incarnation A is accepted, observed and CLOSED.
		await acceptTurn(coordinator, `run-A-${seq}`)
		await receiveUsage(coordinator, `OCC-A-${seq}`, 100, `run-A-${seq}`)
		promote(coordinator, 9301)
		expect(emitted.find((m) => m.ts === 9301)?.contextAccountingReport?.snapshot.reportedInput.inclusiveTotal).toBe(100)

		// Incarnation B is accepted in the SAME session — a fresh subject. The
		// REAL activation boundary supersedes the prior owner before B's own
		// iteration_start can bind (SdkTaskStartCoordinator /
		// notifyTrustedTaskActivation), exactly as production does.
		TASK_ID = `TASK-CTX-C2-Q03-${seq}-B`
		coordinator.notifyTrustedTaskActivation()
		authorizeContextAccountingScope(SESSION_ID, TASK_ID)
		await acceptTurn(coordinator, `run-B-${seq}`)
		await receiveUsage(coordinator, `OCC-B-${seq}`, 555, `run-B-${seq}`)

		// The STALE A-occurrence is redelivered while B is current.
		await receiveUsage(coordinator, `OCC-A-${seq}`, 999, `run-A-${seq}`)

		promote(coordinator, 9302)
		const fresh = emitted.find((m) => m.ts === 9302)?.contextAccountingReport
		expect(fresh).toBeDefined()
		if (!fresh) throw new Error("expected a published fresh report")
		// The STALE A total never becomes B's accounting.
		expect(fresh.snapshot.reportedInput.inclusiveTotal).not.toBe(999)
		expect(fresh.snapshot.reportedInput.inclusiveTotal).toBe(555)
		// The stale delivery must not have been admitted as a second B request.
		expect(fresh.snapshot.logicalRequests).toBe(1)
	})

	it("an UNIDENTIFIED legacy delivery keeps the incumbent path (no owner identity, no regression)", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await acceptTurn(coordinator, `run-L-${seq}`)
		await receiveUsage(coordinator, `OCC-L-${seq}`, 100)
		promote(coordinator, 9401)
		expect(emitted.find((m) => m.ts === 9401)?.contextAccountingReport?.snapshot.reportedInput.inclusiveTotal).toBe(100)
	})
})
