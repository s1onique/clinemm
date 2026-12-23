/**
 * ACT-CLINEMM-OPD-01-C8-ERROR-TERMINAL-LIFECYCLE-RECON-01 — W2 DEFECT-OBSERVATION WITNESS.
 *
 * PURPOSE (investigation only — no production repair):
 * Observe, at the REAL production seams, whether an ERROR-PATH terminal whose
 * execution-run identity is LOST at a boundary is refused by the C8
 * accepted-owner admission boundary, and whether the committed turn phase is
 * therefore left non-terminal.
 *
 * REAL SEAMS EXERCISED (no bespoke mock of the function under investigation):
 *   - `RuntimeEventAdapter`  (sdk/packages/core/.../runtime-event-adapter.ts)
 *       the ACTUAL runtime->legacy translation that produces `done`
 *       (from `run-finished`) and `error` (from `run-failed`).
 *   - `SdkSessionEventCoordinator.handleSessionEvent`
 *       the ACTUAL ingress, accepted-owner binding from `iteration_start.runId`
 *       and the ACTUAL C8 admission boundary.
 *   - `TurnStateTracker` — the ACTUAL committed phase/writer.
 *   - `MessageTranslatorState` + `translateSessionEvent` — the ACTUAL translator.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (inert fixtures; NO
 * live agent, NO provider request, NO tool execution). This is NOT a replay of
 * the live incident session.
 */
import { type CoreSessionEvent } from "@cline/core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Logger } from "@/shared/services/Logger"
import { RuntimeEventAdapter } from "../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import type { SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "sess-opd-c8-error-terminal"
const TASK_ID = "task-opd-c8-error-terminal"

function flush(ticks = 30): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ticks))
}

interface Witness {
	sessionEvents: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	phaseWrites: Array<{ phase: string; writerId: string }>
}

async function createWitness(): Promise<Witness> {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: Witness["phaseWrites"] = []

	const sessionEvents = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: { send: () => Promise.resolve() },
					unsubscribe: () => undefined,
					startResult: { sessionId: SESSION_ID },
					isRunning: true,
				}) as never,
			setRunning: () => undefined,
			setQueuedPromptCount: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId: writerId ?? "unknown-legacy-writer" })
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		pendingPromptAuthorityAvailable: false,
		getPendingPromptCount: () => ({ available: false as const }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getIrrecoverableOwnedTerminalJobIds: () => [],
		getUnrecoverableSettledOwnedTerminalJobIds: () => [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		liveTools: () => [],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return { sessionEvents, tracker, translatorState, phaseWrites }
}

/** Bind the accepted current owner occurrence through the ordinary ingress. */
async function bindAcceptedOwner(w: Witness, runId: string): Promise<void> {
	await w.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "iteration_start", iteration: 1, runId } as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

/** Push a legacy AgentEvent through the ordinary `agent_event` ingress. */
async function deliverLegacyEvent(w: Witness, event: Record<string, unknown>): Promise<void> {
	await w.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: event as never },
	} as unknown as CoreSessionEvent)
	await flush()
}

function admissionRefusalCount(): number {
	const warn = Logger.warn as unknown as { mock?: { calls?: unknown[][] } }
	const calls = warn.mock?.calls ?? []
	return calls.filter(
		(args) =>
			typeof args[0] === "string" && args[0].includes("stale/unidentified terminal rejected at the admission boundary"),
	).length
}

const ZERO_USAGE = {
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheWriteTokens: 0,
	totalCost: 0,
	reasoningTokenCount: 0,
}

describe("ACT-CLINEMM-OPD-01-C8-ERROR-TERMINAL-LIFECYCLE-RECON-01 — error-path terminal identity conservation", () => {
	let w: Witness

	beforeEach(async () => {
		vi.mocked(Logger.warn).mockClear()
		vi.mocked(Logger.log).mockClear()
		w = await createWitness()
		// The production incident shape is a COMMITTED non-terminal phase: a turn
		// is streaming. `isTerminalOccurrenceAuthorized` short-circuits TRUE when
		// the committed phase is `idle` (there is no accepted owner to protect),
		// so the witness must hold the real committed `streaming` phase.
		w.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
	})

	it("I0 baseline — an identified current-owner terminal translates with its runId and is ADMITTED", async () => {
		const runId = "run_witness_baseline"
		await bindAcceptedOwner(w, runId)
		const adapter = new RuntimeEventAdapter()
		const translated = adapter.translate({
			type: "run-finished",
			snapshot: { runId } as never,
			result: { status: "completed", outputText: "done", iterations: 1, runId, usage: ZERO_USAGE } as never,
		} as never)
		expect(translated.map((e) => e.type)).toEqual(["done"])
		expect((translated[0] as { runId?: string }).runId).toBe(runId)

		await deliverLegacyEvent(w, translated[0] as unknown as Record<string, unknown>)
		expect(admissionRefusalCount()).toBe(0)
	})

	it("I2 error-path comparator — the ABORT settlement emits a runId-less `done` and is REFUSED at C8", async () => {
		const runId = "run_witness_abort"
		await bindAcceptedOwner(w, runId)

		// Production ABORT settlement at the local runtime host
		// (completeAbortedInteractiveTurn) dispatches a legacy `done` with
		// reason "aborted" and NO execution-run identity.
		await deliverLegacyEvent(w, { type: "done", reason: "aborted", text: "", iterations: 0 })

		expect(admissionRefusalCount()).toBe(1)
	})

	it("I2b error-path comparator — the runtime catch/abort RESULT carries runId through the real adapter", async () => {
		const runId = "run_witness_catch"
		await bindAcceptedOwner(w, runId)
		const adapter = new RuntimeEventAdapter()

		const translated = adapter.translate({
			type: "run-finished",
			snapshot: { runId } as never,
			result: { status: "aborted", outputText: "", iterations: 1, runId, usage: ZERO_USAGE } as never,
		} as never)
		expect((translated[0] as { runId?: string }).runId).toBe(runId)

		await deliverLegacyEvent(w, translated[0] as unknown as Record<string, unknown>)
		expect(admissionRefusalCount()).toBe(0)
	})

	it("I3 negative control — a FOREIGN (stale) terminal remains a strict no-op for the accepted owner", async () => {
		await bindAcceptedOwner(w, "run_witness_current")
		await deliverLegacyEvent(w, {
			type: "done",
			reason: "completed",
			text: "x",
			iterations: 1,
			runId: "run_witness_foreign",
		})
		expect(admissionRefusalCount()).toBe(1)
	})

	it("I3b negative control — an UNIDENTIFIED terminal remains a strict no-op for the accepted owner", async () => {
		await bindAcceptedOwner(w, "run_witness_current")
		await deliverLegacyEvent(w, { type: "done", reason: "completed", text: "x", iterations: 1 })
		expect(admissionRefusalCount()).toBe(1)
	})
})
