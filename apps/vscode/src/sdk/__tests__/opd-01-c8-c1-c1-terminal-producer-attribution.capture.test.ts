/**
 * ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01 — W2
 * WITNESSES (P1-1 … P1-4).
 *
 * REAL SEAMS EXERCISED (inert fixtures only — NO live agent, NO provider
 * request, NO tool execution, NO command, NO deliberate abort):
 *   - `RuntimeEventAdapter` — the ACTUAL runtime->legacy terminal translation.
 *   - `SdkSessionEventCoordinator.handleSessionEvent` — the ACTUAL ingress,
 *     the ACTUAL C8 admission boundary and the ACTUAL capture call site.
 *   - `ModelBehaviorTraceRecorder` + `captureSdkAbortCauseSnapshot` — the
 *     ACTUAL incumbent retained runtime-terminal record.
 *   - `getRetainedAppliedStopEvidence` — the ACTUAL exact-occurrence join.
 *   - `recordCompletionIncident` / `getCompletionIncidentRecords` — the
 *     ACTUAL incumbent bounded recorder.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the runtime-adapter and ingress
 * paths; the direct-host-abort terminal event shape is exercised as an inert
 * in-memory event (SYNTHETIC_REAL) because `completeAbortedInteractiveTurn`
 * is host-internal and is NOT invoked here — no claim is made that this
 * witness invoked the host producer. This establishes NO live occurrence.
 */
import {
	_resetSdkAbortCauseRetention,
	type CoreSessionEvent,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Logger } from "@/shared/services/Logger"
import { RuntimeEventAdapter } from "../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderBounds,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
	setCompletionIncidentRecorderBounds,
} from "../../shared/completion-incident-flight-recorder"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import type { SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "sess-opd-c8-c1-c1-attribution"
const TASK_ID = "task-opd-c8-c1-c1-attribution"
const STAGE = "terminal_occurrence_admission"
const RUN_ID = "run_c1_c1_attribution"
const STOP_REASON = "execution_stagnation_recovery_exhausted"

function flush(ticks = 30): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ticks))
}

/** Retain ONE abnormal runtime terminal record for the EXACT occurrence. */
function retainRuntimeTerminal(runId: string, stopReason: string = STOP_REASON): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const store = (event: string, payload: Record<string, unknown>) => {
		const stored = recorder.record(event as never, { sessionId: SESSION_ID, modelRequestId: "req_c1c1", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	store("model_request_start", {})
	store("run_terminated", {
		status: "aborted",
		stopReason,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 7,
	})
}

interface Witness {
	sessionEvents: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	phaseWrites: Array<{ phase: string; writerId: string }>
	publications: number
}

async function createWitness(): Promise<Witness> {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: Witness["phaseWrites"] = []
	const publications = { count: 0 }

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
		postStateToWebview: async () => {
			publications.count += 1
		},
		setTurnPhase: ((phase: never, anchorTs: never, writerId: never) => {
			phaseWrites.push({ phase: phase as never, writerId: (writerId as never) ?? "unknown-legacy-writer" })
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

	return {
		sessionEvents,
		tracker,
		translatorState,
		phaseWrites,
		get publications() {
			return publications.count
		},
	} as Witness
}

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

async function deliverLegacyEvent(w: Witness, event: Record<string, unknown>): Promise<void> {
	await w.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: event as never },
	} as unknown as CoreSessionEvent)
	await flush()
}

function admissionRecords() {
	return getCompletionIncidentRecords().filter((r) => r.stage === STAGE)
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

/** Push a runtime terminal through the REAL adapter and the REAL ingress. */
async function deliverRuntimeTerminal(w: Witness, status: "completed" | "aborted", runId: string = RUN_ID) {
	const adapter = new RuntimeEventAdapter()
	const translated = adapter.translate({
		type: "run-finished",
		snapshot: { runId } as never,
		result: { status, outputText: "done", iterations: 1, runId, usage: ZERO_USAGE } as never,
	} as never)
	await deliverLegacyEvent(w, translated[0] as unknown as Record<string, unknown>)
	return translated[0] as unknown as { runId?: string }
}

describe("ACT-CLINEMM-OPD-01-C8-C1-C1 — terminal producer/reason attribution (bounded)", () => {
	let w: Witness

	beforeEach(async () => {
		vi.mocked(Logger.warn).mockClear()
		resetCompletionIncidentRecorderForTests()
		_resetSdkAbortCauseRetention()
		w = await createWitness()
		w.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
	})

	it("P1-1 REAL_PRODUCTION_SEAM — runtime adapter terminal bound to its exact occurrence", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		// The RUNTIME producer's own terminal record for exactly this run.
		retainRuntimeTerminal(RUN_ID)
		await bindAcceptedOwner(w, RUN_ID)
		const event = await deliverRuntimeTerminal(w, "aborted")
		// The existing run occurrence is preserved untouched by the observation.
		expect(event.runId).toBe(RUN_ID)

		const record = admissionRecords()[0]
		expect(record.outcome).toBe("admitted")
		expect(record.detail?.incomingTerminalOccurrence).toBe(RUN_ID)
		expect(record.detail?.terminalEventKind).toBe("done")
		expect(record.detail?.terminalReasonClass).toBe("aborted")
		expect(record.detail?.terminalProducerOrigin).toBe("RUNTIME_TERMINAL_RECORD")
		expect(record.detail?.terminalProducerIngressLinkage).toBe("BOUND_EXACT_OCCURRENCE")
		// The RUNTIME controlled-stop cause is recorded DISTINCT from the
		// legacy terminal reason.
		expect(record.detail?.runtimeTerminalStatusClass).toBe("aborted")
		expect(record.detail?.runtimeStopReasonClass).toBe(STOP_REASON)
		expect(record.detail?.runtimeStagnationOutcomeClass).toBe("applied")
	})

	it("P1-1 correspondence — a runtime terminal for a DIFFERENT occurrence never binds", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		retainRuntimeTerminal("run_some_other_occurrence")
		await bindAcceptedOwner(w, RUN_ID)
		await deliverRuntimeTerminal(w, "aborted")

		const record = admissionRecords()[0]
		expect(record.detail?.incomingTerminalOccurrence).toBe(RUN_ID)
		expect(record.detail?.terminalProducerOrigin).toBe("UNKNOWN")
		expect(record.detail?.terminalProducerIngressLinkage).toBe("UNBOUND")
		expect(record.detail?.runtimeStopReasonClass).toBeUndefined()
	})

	it("P1-2 SYNTHETIC_REAL — an occurrence-absent terminal stays UNBOUND and unfilled", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		retainRuntimeTerminal(RUN_ID)
		await bindAcceptedOwner(w, RUN_ID)
		// The ACTUAL shape the direct host abort settlement emits: reason
		// "aborted", text "", iterations 0, NO run identity. (The host-internal
		// producer itself is NOT invoked here.)
		await deliverLegacyEvent(w, { type: "done", reason: "aborted", text: "", iterations: 0 })

		const record = admissionRecords()[0]
		expect(record.outcome).toBe("rejected")
		expect(record.predicates.incomingOccurrencePresent).toBe(false)
		// Conserved absence: nothing is backfilled from the accepted owner.
		expect(record.detail?.incomingTerminalOccurrence).toBeUndefined()
		expect(record.detail?.acceptedOwnerOccurrence).toBe(RUN_ID)
		// The bounded reason IS observed; the producer is NOT guessed.
		expect(record.detail?.terminalEventKind).toBe("done")
		expect(record.detail?.terminalReasonClass).toBe("aborted")
		expect(record.detail?.terminalProducerOrigin).toBe("UNKNOWN")
		expect(record.detail?.terminalProducerIngressLinkage).toBe("UNBOUND")
		expect(record.detail?.runtimeStopReasonClass).toBeUndefined()
	})

	it("P1-3 conservation — capture off/on changes no outcome, owner, phase, writer or publication", async () => {
		setCompletionIncidentFlightRecorderEnabled(false)
		retainRuntimeTerminal(RUN_ID)
		await bindAcceptedOwner(w, RUN_ID)
		await deliverRuntimeTerminal(w, "aborted")
		// Foreign + unidentified refusal, both with capture OFF.
		await deliverLegacyEvent(w, { type: "done", reason: "completed", text: "", iterations: 1, runId: "run_foreign" })
		await deliverLegacyEvent(w, { type: "done", reason: "aborted", text: "", iterations: 0 })
		const off = {
			phase: w.tracker.currentPhase,
			writer: w.tracker.currentWriterId,
			writes: w.phaseWrites.length,
			publications: w.publications,
			refusals: admissionRefusalCount(),
			records: admissionRecords().length,
		}

		resetCompletionIncidentRecorderForTests()
		setCompletionIncidentFlightRecorderEnabled(true)
		// Count refusals per phase, not cumulatively across both witnesses.
		vi.mocked(Logger.warn).mockClear()
		const w2 = await createWitness()
		w2.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
		await bindAcceptedOwner(w2, RUN_ID)
		await deliverRuntimeTerminal(w2, "aborted")
		await deliverLegacyEvent(w2, { type: "done", reason: "completed", text: "", iterations: 1, runId: "run_foreign" })
		await deliverLegacyEvent(w2, { type: "done", reason: "aborted", text: "", iterations: 0 })

		expect(w2.tracker.currentPhase).toBe(off.phase)
		expect(w2.tracker.currentWriterId).toBe(off.writer)
		expect(w2.phaseWrites.length).toBe(off.writes)
		expect(w2.publications).toBe(off.publications)
		expect(admissionRefusalCount()).toBe(off.refusals)
		// Capture OFF produced no record at all.
		expect(off.records).toBe(0)
		// Capture ON produced exactly the three admission observations and the
		// SAME verdicts: one admitted, two rejected.
		const records = admissionRecords()
		expect(records.map((r) => r.outcome)).toEqual(["admitted", "rejected", "rejected"])
		// Diagnostic attribution never supplies authority: the foreign
		// terminal is rejected although a runtime record exists for it.
		expect(records[1].predicates.admissionAuthorized).toBe(false)
		expect(records[2].detail?.terminalProducerIngressLinkage).toBe("UNBOUND")
	})

	it("P1-4 export/privacy — finite bound, no raw payload, redacted free-form reason", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		setCompletionIncidentRecorderBounds({ capsuleRecordCap: 8 })
		try {
			await bindAcceptedOwner(w, RUN_ID)
			const SENTINEL = "RAW_PAYLOAD_SENTINEL_DO_NOT_CAPTURE"
			for (let i = 0; i < 40; i++) {
				// A free-form reason outside the recognised vocabulary.
				await deliverLegacyEvent(w, { type: "done", reason: `free_form_${SENTINEL}`, text: SENTINEL, iterations: 0 })
			}
			const records = admissionRecords()
			expect(records.length).toBeGreaterThan(0)
			expect(records.length).toBeLessThan(40)
			for (const record of records) {
				const serialized = JSON.stringify(record)
				expect(serialized).not.toContain(SENTINEL)
				expect(serialized).not.toContain("usage")
				expect(record).not.toHaveProperty("text")
				// The free-form reason is REDACTED, never recorded raw.
				expect(record.detail?.terminalReasonClass).toBe("REASON_REDACTED")
				expect(record.detail?.terminalProducerIngressLinkage).toBe("UNBOUND")
				expect(record.detail?.terminalProducerOrigin).toBe("UNKNOWN")
			}
			// The finite bound is honoured across the whole recorder.
			expect(getCompletionIncidentRecords().length).toBeLessThanOrEqual(8)
		} finally {
			resetCompletionIncidentRecorderBounds()
		}
	})
})
