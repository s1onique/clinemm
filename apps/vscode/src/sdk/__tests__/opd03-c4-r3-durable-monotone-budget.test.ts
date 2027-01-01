/**
 * ACT-CLINEMM-OPD-03-C6 — R3, ELIMINATION LANE (BC): THE DEAD RECOVERY BUDGET
 * IS REMOVED.
 *
 * REDISPOSITION OF THE C4 WITNESS. The predecessor file of this name proved
 * that the durable reconciliation allowance was MONOTONE and FAILED CLOSED.
 * The C6 production census then established that the durable budget existed
 * only to bound a delayed applied-stop observation whose supplier NO production
 * caller ever provided, so it was unreachable production code. It was REMOVED,
 * together with two latent defects:
 *
 *   - `recordReconciliationAttempt` reserved through
 *     `StateManager.setGlobalStateBatch` — a VOID CACHE update with debounced
 *     persistence and a swallowed error, never an acknowledged durable
 *     reservation.
 *   - `hasReconciliationAttempt` reported the budget SPENT for EVERY absent
 *     identity once `retiredCount > 0`, which would have denied genuinely
 *     fresh accepted owners globally.
 *
 * These tests assert the invariants that hold AFTER the removal. They are not
 * vacuous: each one drives the REAL coordinator receiving boundary and would
 * FAIL if the removed machinery were reintroduced.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c6-r3"
const TASK_ID = "task-opd03-c6-r3"
const OCCURRENCE = "run-opd03-c6-r3-accepted-owner"
const BUDGET_KEY = "clineLifecycleReconciliationAttempts"

function committedAppliedDeadEnd(): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as AgentAppliedStopRecord
}

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

/** A durable store that RECORDS every read and write of the removed budget. */
class RecordingStore {
	readonly keysRead: string[] = []
	readonly keysWritten: string[] = []
	constructor(private readonly seed: Record<string, unknown> = {}) {}
	getGlobalStateKey(key: string): unknown {
		this.keysRead.push(key)
		return this.seed[key]
	}
	setGlobalStateBatch(updates: Record<string, unknown>): void {
		for (const key of Object.keys(updates)) this.keysWritten.push(key)
	}
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly PhaseWrite[]
}

function makeHarness(store: RecordingStore): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []

	const coordinator = new SdkSessionEventCoordinator({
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
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: PhaseWrite["terminalOutcome"],
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, terminalOutcome } : { phase })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
				...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
				...(holdReason !== undefined ? { holdReason } : {}),
				...(terminalOutcome !== undefined ? { terminalOutcome } : {}),
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		enqueueCompletionContinuation: (async () => ({ kind: "delivered" as const })) as never,
		stateManager: store as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return { coordinator, phaseWrites: () => [...phaseWrites] }
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

async function drive(h: Harness, fact?: AgentAppliedStopRecord): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "done",
		reason: "aborted",
		runId: OCCURRENCE,
		...(fact !== undefined ? { appliedStop: fact } : {}),
	})
}

async function awaitDeferredWindow(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 60))
}

describe("ACT-CLINEMM-OPD-03-C6 / R3 (BC elimination lane) — the removed durable recovery budget is genuinely gone", () => {
	it("R3 C6 — a RESTART cannot renew an allowance because no allowance exists: ZERO durable budget reads or writes across a fresh coordinator", async () => {
		setModelBehaviorTraceEnabled(false)
		const store = new RecordingStore()

		// First process: the accepted owner, with the real carrier fact.
		const first = makeHarness(store)
		await drive(first, committedAppliedDeadEnd())
		await awaitDeferredWindow()
		const firstTerminal = first.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(firstTerminal).toHaveLength(1)
		expect(firstTerminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
		})

		// RESTART: a brand-new coordinator over the SAME durable store.
		const restarted = makeHarness(store)
		await drive(restarted, committedAppliedDeadEnd())
		await awaitDeferredWindow()
		expect(restarted.phaseWrites().filter((w) => w.phase === "terminal_non_success")).toHaveLength(1)

		// The removed budget is never read and never written — not on the first
		// process, not on the restarted one. So no restart can renew anything and
		// the unacknowledged-persistence reservation cannot occur.
		expect(store.keysRead.filter((k) => k === BUDGET_KEY)).toHaveLength(0)
		expect(store.keysWritten.filter((k) => k === BUDGET_KEY)).toHaveLength(0)
	})

	it("R3 C6 — a RETIRED durable record (>100 identities, retiredCount > 0) must NOT globally poison a genuinely FRESH accepted owner", async () => {
		setModelBehaviorTraceEnabled(false)
		// A legacy/retired record: the occurrence is absent AND retiredCount > 0.
		// The REMOVED `hasReconciliationAttempt` reported the budget SPENT for
		// every such identity, which would have denied a fresh owner its lawful
		// decision. After the removal the record is inert.
		const retired = new RecordingStore({
			[BUDGET_KEY]: {
				v: 2,
				retained: Array.from({ length: 100 }, (_, i) => `run-opd03-c6-r3-retired-${i}`),
				retiredCount: 7,
			},
		})
		const h = makeHarness(retired)

		await drive(h, committedAppliedDeadEnd())
		await awaitDeferredWindow()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`R3_C6_RETIRED ${JSON.stringify({ writes, budgetReads: retired.keysRead.length })}`)

		// The fresh accepted owner is NOT poisoned: it gets its lawful decision
		// from the real carrier fact.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
		})
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// And the retired record was never consulted at all.
		expect(retired.keysRead.filter((k) => k === BUDGET_KEY)).toHaveLength(0)
	})

	it("R3 C6 — CORRUPT durable state fails closed and is inert: a malformed record neither grants an attempt nor changes the lawful decision", async () => {
		setModelBehaviorTraceEnabled(false)
		const corrupt = new RecordingStore({ [BUDGET_KEY]: "not-an-array-and-not-an-envelope" })
		const h = makeHarness(corrupt)

		await drive(h, committedAppliedDeadEnd())
		await awaitDeferredWindow()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`R3_C6_CORRUPT ${JSON.stringify({ writes })}`)

		// Still the lawful decision from the real carrier fact — never a fabricated
		// cause and never an actionable Resume.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
		})
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(corrupt.keysRead.filter((k) => k === BUDGET_KEY)).toHaveLength(0)
		expect(corrupt.keysWritten.filter((k) => k === BUDGET_KEY)).toHaveLength(0)
	})

	it("R3 C6 — an UNREADABLE durable store cannot change the lawful decision: the removed budget is never on the lifecycle path", async () => {
		setModelBehaviorTraceEnabled(false)
		// A store whose reads THROW. The removed budget treated an unreadable
		// record as spent; the lifecycle decision no longer depends on it at all.
		const throwing = {
			getGlobalStateKey: () => {
				throw new Error("durable store unavailable")
			},
			setGlobalStateBatch: () => {
				throw new Error("durable store unavailable")
			},
		} as never
		const minter = new MessageIdMinter()
		const tracker = new TurnStateTracker(minter)
		const translatorState = new MessageTranslatorState(minter)
		const phaseWrites: PhaseWrite[] = []
		const coordinator = new SdkSessionEventCoordinator({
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
			messages: { appendAndEmit: vi.fn() },
			taskHistory: { updateTaskUsage: vi.fn() },
			getTask: () => ({ taskId: TASK_ID }) as never,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			setTurnPhase: ((
				phase: string,
				anchorTs?: number,
				writerId?: string,
				io?: string,
				hr?: string,
				to?: PhaseWrite["terminalOutcome"],
			) => {
				phaseWrites.push(to !== undefined ? { phase, terminalOutcome: to } : { phase })
				tracker.setWithWriter(phase as never, anchorTs, {
					writerId: (writerId ?? "unknown-legacy-writer") as never,
					...(io !== undefined ? { interruptionOccurrence: io } : {}),
					...(hr !== undefined ? { holdReason: hr } : {}),
					...(to !== undefined ? { terminalOutcome: to } : {}),
				})
			}) as never,
			getTurnPhase: () => tracker.currentPhase,
			translateSessionEvent,
			getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
			getPendingPromptCount: () => ({ available: true, count: 0 }),
			getActiveNotifyCount: () => 0,
			hasActiveNotify: () => false,
			wasWakeDelivered: () => false,
			wasWakeDispatchRequested: () => false,
			wasWakeDispatchFailed: () => false,
			hasRunningBackgroundJobForOwner: () => false,
			getUnconsumedOwnedTerminalResultCount: () => 0,
			getUnconsumedOwnedTerminalJobIds: () => [],
			enqueueCompletionContinuation: (async () => ({ kind: "delivered" as const })) as never,
			stateManager: throwing,
			liveTools: () => ["command_status", "submit_and_exit"],
			getBackgroundCommandJobStates: () => ({}),
			getBackgroundCommandJobOwners: () => ({}),
		} as never)
		const h: Harness = { coordinator, phaseWrites: () => [...phaseWrites] }

		await drive(h, committedAppliedDeadEnd())
		await awaitDeferredWindow()

		const terminal = phaseWrites.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
		})
		expect(phaseWrites.filter((w) => w.phase === "resumable")).toHaveLength(0)
	})
})
