/**
 * ACT-CLINEMM-OPD-03-C4 — E21 (R1) CAUSAL WITNESS: a committed OWN-OWNER
 * operational applied-stop fact that becomes available at a REAL, DISTINCT
 * observation boundary.
 *
 * THE STRUCTURAL DEFECT UNDER TEST (R1)
 * ------------------------------------
 * `SdkSessionEventCoordinator.classifyAcceptedAppliedStop`
 * (`sdk-session-event-coordinator.ts:1815-1844`) evaluates the accepted
 * applied-stop decision and — on an integrity fault — immediately evaluates it
 * AGAIN, synchronously, with the SAME inputs. `evaluateAcceptedAppliedStop`
 * reads `markerAppliedStop ?? messageTranslatorState.turnAppliedStopRecord()`
 * (`:1870`): the marker is a fixed parameter and the translator accessor
 * returns a plain turn field (`message-translator.ts:725-758`) that was
 * already committed at terminal ingress.
 *
 * JavaScript runs a job to completion, so two synchronous reads inside ONE
 * job cannot be two OPERATIONAL OBSERVATIONS. The single bounded
 * reconciliation attempt is therefore spent on a read that can never see a
 * fact the runtime committed after the terminal event was delivered.
 *
 * WHAT IS REAL HERE (nothing is stubbed)
 * --------------------------------------
 *   - the REAL `SdkSessionEventCoordinator` receiving boundary
 *     (`handleSessionEvent` -> `translateSessionEvent` -> the interrupted
 *     terminal-outcome route);
 *   - the REAL `MessageTranslatorState` / `MessageIdMinter` /
 *     `TurnStateTracker` committed turn state;
 *   - the REAL compiled Elm `pause-authority` kernel, reached through the
 *     REAL production bridge `resolvePauseCauseForWriter`
 *     (`turn-abort-origin.ts`) in the `operational_only` evidence mode the
 *     coordinator uses;
 *   - a REAL stateful operational handoff store with real writes and later
 *     reads (the occurrence-keyed, owner-bound applied-stop fact the runtime
 *     commits), read through the production accessor.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * Only the external VSCode host boundary (the SAME proven mock set the
 * incumbent OPD-03-C3 harnesses use). The applied-stop fact is a real
 * committed operational record whose AVAILABILITY — not whose content — is
 * controlled by the real producer/handoff.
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

const SESSION_ID = "session-opd03-c4-e21"
const TASK_ID = "task-opd03-c4-e21"
/** The accepted execution occurrence (the runtime's own run identity). */
const OCCURRENCE = "run-opd03-c4-e21-accepted-owner"

/**
 * THE REAL STATEFUL OPERATIONAL HANDOFF.
 *
 * An occurrence-keyed, owner-bound store of the applied-stop fact the runtime
 * COMMITS at its own committing boundary. `reads` records every observation a
 * consumer actually made, so the witness can distinguish "the fact was
 * consulted" from "the fact merely existed".
 */
class OperationalAppliedStopHandoff {
	private readonly committed = new Map<string, AgentAppliedStopRecord>()
	readonly reads: string[] = []

	/** The PRODUCER commits the applied-stop fact for its own occurrence. */
	commit(record: AgentAppliedStopRecord): void {
		this.committed.set(record.runId, record)
	}

	/** A consumer's read-only observation of the retained committed fact. */
	read(occurrence: string): AgentAppliedStopRecord | undefined {
		this.reads.push(occurrence)
		return this.committed.get(occurrence)
	}
}

/** The runtime's OWN committed applied-stop fact for the accepted occurrence:
 *  an APPLIED completion-hold dead end (the incident shape). */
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
	readonly writerId: string | undefined
	readonly terminalOutcome?: {
		readonly kind: string
		readonly disposition?: string
		readonly cause?: string
		readonly occurrence?: string
	}
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly phaseWrites: () => readonly PhaseWrite[]
	readonly handoff: OperationalAppliedStopHandoff
}

/** The incumbent durable reconciliation-budget seam (real read/write). */
function makeDurableBudget() {
	const store = new Map<string, unknown>()
	const writes: number[] = []
	return {
		writes: () => [...writes],
		getGlobalStateKey: (key: string) => store.get(key),
		setGlobalStateBatch: (batch: Record<string, unknown>) => {
			writes.push(writes.length + 1)
			for (const [key, value] of Object.entries(batch)) store.set(key, value)
		},
	}
}

function makeHarness(handoff: OperationalAppliedStopHandoff, budget = makeDurableBudget()): Harness {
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
		stateManager: budget as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: PhaseWrite["terminalOutcome"],
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, writerId, terminalOutcome } : { phase, writerId })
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
		// ACT-CLINEMM-OPD-03-C4 — R1/E21: the REAL occurrence-keyed,
		// owner-bound operational applied-stop observation seam.
		readOwnedOperationalAppliedStop: (occurrence: string) => handoff.read(occurrence),
		lifecycleReconciliationDeadlineMs: 25,
	} as never)

	return { coordinator, tracker, translatorState, phaseWrites: () => [...phaseWrites], handoff }
}

/** Deliver one legacy agent event through the REAL receiving boundary. */
async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/**
 * Drive the REAL interrupted-terminal-with-committed-report route:
 *   accepted owner bound -> completion tool seen -> terminal response
 *   committed -> `done` (aborted) carrying the accepted run identity but NOT
 *   the applied-stop fact (the committed operational fact is not yet
 *   available at ingress).
 */
async function driveInterruptedTerminalWithoutFact(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e21-1",
		input: { summary: "partial delivery D2" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e21-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

describe("ACT-CLINEMM-OPD-03-C4 / E21 (R1) — bounded owner-bound reconciliation over a REAL delayed operational fact", () => {
	it("E21 RED — the pre-repair synchronous seam spends the single attempt without any distinct observation", async () => {
		setModelBehaviorTraceEnabled(false)
		const handoff = new OperationalAppliedStopHandoff()
		const budget = makeDurableBudget()
		const h = makeHarness(handoff, budget)

		await driveInterruptedTerminalWithoutFact(h)

		// The runtime COMMITS its applied-stop fact for the accepted occurrence
		// (its own committing boundary), after the terminal event was delivered.
		handoff.commit(committedAppliedDeadEnd())

		// The single bounded reconciliation observation is admitted at a POSITIVE
		// FINITE DEADLINE in a LATER job. Await that real bounded window: the
		// runtime's committed fact is only observable at the deferred boundary.
		await new Promise((resolve) => setTimeout(resolve, 80))

		// The accepted occurrence IS known and the committed fact EXISTS.
		expect(h.translatorState.wasTurnInterrupted()).toBe(true)
		expect(h.translatorState.turnInterruptedOccurrence()).toBe(OCCURRENCE)

		// The observed pre-repair tuple, captured as evidence.
		// eslint-disable-next-line no-console
		console.log(
			`E21_OBSERVED ${JSON.stringify({
				attempts: budget.writes().length,
				reads: handoff.reads.length,
				phaseWrites: h.phaseWrites(),
			})}`,
		)
		const { resolvePauseCauseForWriter } = await import("../turn-abort-origin")
		const probe = resolvePauseCauseForWriter(
			"session-event-turn-complete-interrupted-resumable",
			SESSION_ID,
			OCCURRENCE,
			undefined,
			committedAppliedDeadEnd(),
			"operational_only",
		)
		// eslint-disable-next-line no-console
		console.log(`E21_PROBE ${JSON.stringify(probe)}`)

		// THE CAUSAL DISCRIMINATOR — the single bounded reconciliation must make
		// ONE real observation of the committed owner-bound operational fact.
		// The pre-repair seam spends the attempt re-reading the SAME fixed
		// source inside the SAME job, so it observes nothing at all.
		expect(handoff.reads).toEqual([OCCURRENCE])

		// ... and the lifecycle must reach the lawful applied completion-hold
		// dead end rather than publishing a diagnosis fault as the cause.
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("blocked")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("completion_hold_dead_end")
	})

	it("E21 GREEN — identical decision with DIAGNOSTIC TRACING ON (trace non-interference, I10)", async () => {
		setModelBehaviorTraceEnabled(true)
		const handoff = new OperationalAppliedStopHandoff()
		const h = makeHarness(handoff, makeDurableBudget())

		await driveInterruptedTerminalWithoutFact(h)
		handoff.commit(committedAppliedDeadEnd())
		await new Promise((resolve) => setTimeout(resolve, 80))

		// The SAME operational facts must yield the SAME decision with tracing
		// ON as with tracing OFF: diagnostics never grant applied-stop or
		// terminal authority.
		expect(handoff.reads).toEqual([OCCURRENCE])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("blocked")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("completion_hold_dead_end")
		setModelBehaviorTraceEnabled(false)
	})

	it("E21 NEGATIVE — persistent absence of the operational fact: honest fencing, no fabricated cause", async () => {
		setModelBehaviorTraceEnabled(false)
		const handoff = new OperationalAppliedStopHandoff()
		const h = makeHarness(handoff, makeDurableBudget())

		await driveInterruptedTerminalWithoutFact(h)
		// The runtime NEVER commits a fact for this accepted occurrence.
		await new Promise((resolve) => setTimeout(resolve, 80))

		// One bounded observation was made and found nothing — the budget is
		// spent, and the outcome is the honest non-success, never a fabricated
		// applied cause and never an actionable pause.
		expect(handoff.reads).toEqual([OCCURRENCE])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("no_matching_applied_terminal")
	})

	it("E21 NEGATIVE — a FOREIGN owner's committed fact is never substituted for the accepted occurrence", async () => {
		setModelBehaviorTraceEnabled(false)
		const handoff = new OperationalAppliedStopHandoff()
		const h = makeHarness(handoff, makeDurableBudget())

		await driveInterruptedTerminalWithoutFact(h)
		// A DIFFERENT execution occurrence committed an applied dead end.
		handoff.commit({ ...committedAppliedDeadEnd(), runId: "run-opd03-c4-e21-FOREIGN" } as never)
		await new Promise((resolve) => setTimeout(resolve, 80))

		// The accepted occurrence's own fact was never established: the foreign
		// record must not be substituted, and the outcome is the honest non-success.
		expect(handoff.reads).toEqual([OCCURRENCE])
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("internal_execution_error")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("no_matching_applied_terminal")
	})
})
