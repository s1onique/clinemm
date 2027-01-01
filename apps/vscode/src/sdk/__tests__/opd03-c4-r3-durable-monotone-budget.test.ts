/**
 * ACT-CLINEMM-OPD-03-C4 — R3 WITNESS: THE DURABLE, MONOTONE RECOVERY BUDGET.
 *
 * THE STRUCTURAL DEFECT UNDER TEST (R3)
 * -------------------------------------
 * The predecessor budget was a bare durable string array truncated with
 * `slice(-CAP)` and read as `Array.isArray(persisted) ? persisted : []`.
 *
 *   - EVICTION RENEWED THE ALLOWANCE: dropping the oldest identities made an
 *     evicted occurrence eligible for a SECOND reconciliation.
 *   - A MALFORMED / UNREADABLE durable record read as `[]` — i.e. a FRESH
 *     budget — so corrupt storage GRANTED a new attempt.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `SdkSessionEventCoordinator` receiving boundary and the REAL
 *     `MessageTranslatorState` / `MessageIdMinter` / `TurnStateTracker`;
 *   - the REAL compiled Elm `pause-authority` kernel through the REAL
 *     production bridge `resolvePauseCauseForWriter` (`operational_only`);
 *   - a REAL durable store (real read/write, shared across coordinator
 *     instances so a RESTART is a genuine second instance restoring the same
 *     durable record).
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

const SESSION_ID = "session-opd03-c4-r3"
const TASK_ID = "task-opd03-c4-r3"
const OCCURRENCE = "run-opd03-c4-r3-accepted-owner"
const BUDGET_KEY = "clineLifecycleReconciliationAttempts"

/** The runtime's OWN committed applied-stop fact for the accepted occurrence. */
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

/**
 * The REAL durable store, shared across coordinator instances so that a
 * "restart" is a genuine second instance restoring the same durable record.
 */
class DurableStore {
	readonly values = new Map<string, unknown>()
	readonly writes: number[] = []
	failReads = false

	getGlobalStateKey(key: string): unknown {
		if (this.failReads) throw new Error("durable store unreadable")
		return this.values.get(key)
	}

	setGlobalStateBatch(batch: Record<string, unknown>): void {
		this.writes.push(this.writes.length + 1)
		for (const [key, value] of Object.entries(batch)) this.values.set(key, value)
	}
}

/** The committed operational handoff (real writes and counted reads). */
class Handoff {
	private readonly committed = new Map<string, AgentAppliedStopRecord>()
	readonly reads: string[] = []
	commit(record: AgentAppliedStopRecord): void {
		this.committed.set(record.runId, record)
	}
	read(occurrence: string): AgentAppliedStopRecord | undefined {
		this.reads.push(occurrence)
		return this.committed.get(occurrence)
	}
}

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: { readonly disposition?: string; readonly cause?: string }
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly phaseWrites: () => readonly PhaseWrite[]
}

function makeHarness(store: DurableStore, handoff: Handoff): Harness {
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
		stateManager: store as never,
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
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (occurrence: string) => handoff.read(occurrence),
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return { coordinator, translatorState, phaseWrites: () => [...phaseWrites] }
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/** Drive the real interrupted-terminal-with-committed-report route. */
async function drive(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-r3-1",
		input: { summary: "partial delivery D2" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-r3-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

/** The bounded deferred observation window (deadline 5ms + margin). */
async function awaitDeferredWindow(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 40))
}

describe("ACT-CLINEMM-OPD-03-C4 / R3 — the durable recovery allowance is MONOTONE and FAILS CLOSED", () => {
	it("R3 — a RESTART does not renew the allowance: the spent occurrence gets no second reconciliation", async () => {
		setModelBehaviorTraceEnabled(false)
		const store = new DurableStore()
		const handoff = new Handoff()

		// First coordinator: the single bounded reconciliation IS admitted.
		const first = makeHarness(store, handoff)
		await drive(first)
		handoff.commit(committedAppliedDeadEnd())
		await awaitDeferredWindow()
		expect(handoff.reads).toEqual([OCCURRENCE])
		expect(first.phaseWrites().filter((w) => w.phase === "terminal_non_success")[0]?.terminalOutcome?.cause).toBe(
			"completion_hold_dead_end",
		)

		// RESTART: a genuine second coordinator instance restores the SAME
		// durable record. The allowance was already spent.
		const restarted = makeHarness(store, handoff)
		await drive(restarted)
		await awaitDeferredWindow()

		// No second observation, and the honest non-success fallback — never a
		// second reconciliation and never a fabricated applied cause.
		expect(handoff.reads).toEqual([OCCURRENCE])
		const terminal = restarted.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("no_matching_applied_terminal")
	})

	it("R3 — EVICTION (>100 other identities) does not renew the earliest occurrence's allowance", async () => {
		setModelBehaviorTraceEnabled(false)
		const store = new DurableStore()
		const handoff = new Handoff()

		// A restored durable record in which 100 OTHER identities are retained
		// and ONE identity was already retired by eviction. The accepted
		// occurrence is NOT among the retained ones.
		const retained = Array.from({ length: 100 }, (_, index) => `run-opd03-c4-r3-other-${index}`)
		store.values.set(BUDGET_KEY, { v: 2, retained, retiredCount: 1 })

		const h = makeHarness(store, handoff)
		await drive(h)
		handoff.commit(committedAppliedDeadEnd())
		await awaitDeferredWindow()

		// Retirement is monotone: an identity that is not retained may have been
		// EVICTED, so the allowance is spent — no observation, honest non-success.
		expect(handoff.reads).toEqual([])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
	})

	it("R3 — CORRUPT durable state fails closed: a malformed record is never a fresh budget", async () => {
		setModelBehaviorTraceEnabled(false)
		const store = new DurableStore()
		const handoff = new Handoff()
		store.values.set(BUDGET_KEY, { unexpected: "shape" })

		const h = makeHarness(store, handoff)
		await drive(h)
		handoff.commit(committedAppliedDeadEnd())
		await awaitDeferredWindow()

		expect(handoff.reads).toEqual([])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
	})

	it("R3 — an UNREADABLE durable store fails closed: a read failure never grants a new attempt", async () => {
		setModelBehaviorTraceEnabled(false)
		const store = new DurableStore()
		const handoff = new Handoff()
		store.failReads = true

		const h = makeHarness(store, handoff)
		await drive(h)
		handoff.commit(committedAppliedDeadEnd())
		await awaitDeferredWindow()

		expect(handoff.reads).toEqual([])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
	})
})
