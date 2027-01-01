/**
 * ACT-CLINEMM-OPD-03-C6 — E21, ELIMINATION LANE (BC).
 *
 * REDISPOSITION OF THE C4 WITNESS. The predecessor file of this name asserted
 * a "transient availability" premise: an applied-stop fact committed AFTER the
 * terminal ingress, observed later through a supplier called
 * `readOwnedOperationalAppliedStop`. The C6 production census established that
 * NO production caller ever supplied that reader — every supplier was a test —
 * so the real `SdkController` construction always took the no-source branch and
 * the whole admission was dead on supported paths. The operator's amended E21
 * SUPERSEDED the positive late-producer premise, and the deadline window, the
 * deferred observation and the durable attempt budget were deliberately REMOVED
 * rather than retrofitted. This file therefore no longer asserts a delayed
 * read; it asserts the PRODUCTION INVARIANTS OF THE ELIMINATION:
 *
 *   1. NON-ADMISSION / REINTRODUCTION: even if a rogue supplier and deadline
 *      window are handed to the real coordinator, the supplier is NEVER read,
 *      no observation is scheduled, and the decision is unchanged.
 *   2. NO DURABLE RESERVATION: the removed budget never writes durable state,
 *      so the unacknowledged-persistence defect cannot occur.
 *   3. REAL CARRIER CONSERVATION: a genuinely fresh accepted owner still
 *      receives the lawful typed Elm decision from the REAL owner-correlated
 *      carrier — the applied-stop fact on the terminal `done` event — with
 *      ZERO recovery attempts and no artificial delay.
 *   4. FOREIGN OWNER: another occurrence's committed fact is never substituted.
 *   5. TRACE INDEPENDENCE (I10): identical operational facts give identical
 *      decisions with diagnostic tracing OFF and ON, and zero reads in both.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (real SdkSessionEventCoordinator
 * receiving boundary, real translator/turn state, real compiled Elm decision).
 */

import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c6-e21"
const TASK_ID = "task-opd03-c6-e21"
const OCCURRENCE = "run-opd03-c6-e21-accepted-owner"
const FOREIGN_OCCURRENCE = "run-opd03-c6-e21-foreign-owner"

/** The runtime's committed APPLIED completion-dead-end stop. */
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

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly PhaseWrite[]
	/** Every invocation of the REMOVED delayed-observation supplier. */
	readonly supplierReads: () => readonly string[]
	/** Every durable write the REMOVED reconciliation budget could have made. */
	readonly durableWrites: () => readonly string[]
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const supplierReads: string[] = []
	const durableWrites: string[] = []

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
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// A durable store that RECORDS any write the removed budget would make.
		stateManager: {
			getGlobalStateKey: () => undefined,
			setGlobalStateBatch: (updates: Record<string, unknown>) => {
				for (const key of Object.keys(updates)) durableWrites.push(key)
			},
		} as never,
		// REINTRODUCTION PROBE: the REMOVED supplier and deadline window are
		// handed to the REAL coordinator exactly as the deleted code accepted
		// them. They must have NO effect whatsoever.
		readOwnedOperationalAppliedStop: (occurrence: string) => {
			supplierReads.push(occurrence)
			return committedAppliedDeadEnd()
		},
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		supplierReads: () => [...supplierReads],
		durableWrites: () => [...durableWrites],
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/** The interrupted terminal with the fact carried on the SAME event (real carrier). */
async function driveWithFact(h: Harness, fact: AgentAppliedStopRecord): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE, appliedStop: fact })
}

/** The interrupted terminal carrying NO applied-stop fact at all. */
async function driveWithoutFact(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 60))

describe("ACT-CLINEMM-OPD-03-C6 / E21 (BC elimination lane) — the removed delayed observation is genuinely non-admissible", () => {
	it("E21 C6 — REINTRODUCTION: a rogue supplier/deadline is never read, sets no durable reservation, and cannot resurrect the removed effect", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		// The real ingress carries NO applied-stop fact, and the rogue supplier
		// WOULD answer with a matching fact if it were ever consulted.
		await driveWithoutFact(h)
		await settle()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E21_C6_REINTRODUCTION ${JSON.stringify({ writes, reads: h.supplierReads().length })}`)

		// (a) ZERO reads of the removed supplier — the effect does not exist.
		expect(h.supplierReads()).toHaveLength(0)
		// (b) ZERO durable reservation writes — the unacknowledged-persistence
		//     defect of the removed budget cannot occur.
		expect(h.durableWrites()).toHaveLength(0)
		// (c) NO fabricated cause and NO actionable Resume (I05/I11).
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.terminalOutcome?.disposition === "blocked")).toHaveLength(0)
		// (d) the deterministic fail-closed terminal, committed exactly once.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "internal_execution_error",
			cause: "no_matching_applied_terminal",
			occurrence: OCCURRENCE,
		})
	})

	it("E21 C6 — REAL CARRIER: a genuinely fresh accepted owner still gets the lawful typed decision with ZERO recovery attempts", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		await driveWithFact(h, committedAppliedDeadEnd())
		await settle()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E21_C6_REAL_CARRIER ${JSON.stringify({ writes, reads: h.supplierReads().length })}`)

		// The fact travelled the REAL owner-correlated carrier: terminal event ->
		// translator slot -> coordinator -> compiled Elm. Zero reads, zero retries.
		expect(h.supplierReads()).toHaveLength(0)
		expect(h.durableWrites()).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: OCCURRENCE,
		})
	})

	it("E21 C6 — FOREIGN OWNER: another occurrence's committed fact is never substituted for the accepted one", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		// The fact names a FOREIGN run, not the accepted occurrence.
		await driveWithFact(h, {
			...committedAppliedDeadEnd(),
			runId: FOREIGN_OCCURRENCE,
		} as AgentAppliedStopRecord)
		await settle()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E21_C6_FOREIGN ${JSON.stringify({ writes, reads: h.supplierReads().length })}`)

		expect(h.supplierReads()).toHaveLength(0)
		expect(h.durableWrites()).toHaveLength(0)
		// No dead-end credit for another owner's fact, and no invented Resume.
		expect(writes.filter((w) => w.terminalOutcome?.disposition === "blocked")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "internal_execution_error",
		})
	})

	it("E21 C6 — TRACE INDEPENDENCE (I10): the same operational facts give the identical decision with tracing OFF and ON", async () => {
		setModelBehaviorTraceEnabled(false)
		const off = makeHarness()
		await driveWithFact(off, committedAppliedDeadEnd())
		await settle()

		setModelBehaviorTraceEnabled(true)
		const on = makeHarness()
		await driveWithFact(on, committedAppliedDeadEnd())
		await settle()
		setModelBehaviorTraceEnabled(false)

		const offWrites = off.phaseWrites()
		const onWrites = on.phaseWrites()

		expect(off.supplierReads()).toHaveLength(0)
		expect(on.supplierReads()).toHaveLength(0)
		expect(off.durableWrites()).toHaveLength(0)
		expect(on.durableWrites()).toHaveLength(0)
		expect(onWrites.filter((w) => w.phase === "terminal_non_success")).toHaveLength(1)
		expect(onWrites.filter((w) => w.phase === "terminal_non_success")[0]?.terminalOutcome).toEqual(
			offWrites.filter((w) => w.phase === "terminal_non_success")[0]?.terminalOutcome,
		)
	})
})

describe("ACT-CLINEMM-OPD-03-C6 / E21 (BC elimination lane) — the Elm admit_reconciliation effect is UNREACHABLE from production host facts", () => {
	it("E21 C6 — NO-OWNER BOUNDARY: an interrupted terminal with NO occurrence cannot reach the reconciliation branch, admits nothing, and schedules nothing", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		// An aborted terminal carrying NO execution-run identity. The accepted
		// occurrence is therefore undefined, so the compiled Elm diagnosis is an
		// integrity fault that cannot be tied to an owner.
		await deliver(h, { type: "iteration_start" })
		await deliver(h, { type: "done", reason: "aborted" })
		await settle()

		const writes = h.phaseWrites()
		console.log("E21_C6_NO_OWNER " + JSON.stringify({ writes, reads: h.supplierReads().length }))

		// (a) The removed supplier is never consulted on this boundary either.
		expect(h.supplierReads()).toHaveLength(0)
		// (b) No durable reservation is attempted.
		expect(h.durableWrites()).toHaveLength(0)
		// (c) A fault that cannot be bound to an owner admits NOTHING: no
		//     actionable pause/resume, no terminal claim, no applied stop (I11).
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "terminal_non_success")).toHaveLength(0)
		expect(writes.filter((w) => w.terminalOutcome?.disposition === "blocked")).toHaveLength(0)
	})
})
