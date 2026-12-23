/**
 * ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01 — W3 WITNESS.
 *
 * PURPOSE: qualify the minimal C8 ACCEPTED-OWNER TERMINAL ADMISSION capture
 * (the `terminal_occurrence_admission` stage on the incumbent
 * completion-incident flight recorder) and prove it is observation-only.
 *
 * REAL SEAMS EXERCISED (inert fixtures only — NO live agent, NO provider
 * request, NO tool execution, NO command):
 *   - `RuntimeEventAdapter` — the ACTUAL runtime->legacy translation.
 *   - `SdkSessionEventCoordinator.handleSessionEvent` — the ACTUAL ingress,
 *     accepted-owner binding from `iteration_start.runId`, the ACTUAL C8
 *     admission boundary and the ACTUAL capture call site.
 *   - `TurnStateTracker` — the ACTUAL committed phase/writer.
 *   - `recordCompletionIncident` / `getCompletionIncidentRecords` — the
 *     ACTUAL incumbent bounded recorder.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. This is NOT a replay
 * of the live incident and establishes no live occurrence.
 */
import { type CoreSessionEvent } from "@cline/core"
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

const SESSION_ID = "sess-opd-c8-c1-capture"
const TASK_ID = "task-opd-c8-c1-capture"
const STAGE = "terminal_occurrence_admission"
const RUN_ID = "run_c1_capture"

function flush(ticks = 30): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ticks))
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

function admissionRefusalCount(): number {
	const warn = Logger.warn as unknown as { mock?: { calls?: unknown[][] } }
	const calls = warn.mock?.calls ?? []
	return calls.filter(
		(args) =>
			typeof args[0] === "string" && args[0].includes("stale/unidentified terminal rejected at the admission boundary"),
	).length
}

function admissionRecords() {
	return getCompletionIncidentRecords().filter((r) => r.stage === STAGE)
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
async function deliverRuntimeTerminal(w: Witness, status: "completed" | "aborted") {
	const adapter = new RuntimeEventAdapter()
	const translated = adapter.translate({
		type: "run-finished",
		snapshot: { runId: RUN_ID } as never,
		result: { status, outputText: "done", iterations: 1, runId: RUN_ID, usage: ZERO_USAGE } as never,
	} as never)
	await deliverLegacyEvent(w, translated[0] as unknown as Record<string, unknown>)
	return translated[0] as unknown as { runId?: string }
}

describe("ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01 — bounded admission capture", () => {
	let w: Witness

	beforeEach(async () => {
		vi.mocked(Logger.warn).mockClear()
		resetCompletionIncidentRecorderForTests()
		w = await createWitness()
		w.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
	})

	it("C1-01 OFF — diagnostics off is a complete no-op and produces no capture record", async () => {
		setCompletionIncidentFlightRecorderEnabled(false)
		await bindAcceptedOwner(w, RUN_ID)
		const event = await deliverRuntimeTerminal(w, "completed")
		expect(event.runId).toBe(RUN_ID)
		expect(admissionRecords()).toHaveLength(0)
		expect(admissionRefusalCount()).toBe(0)
		expect(w.tracker.currentPhase).toBe("streaming")
	})

	it("C1-01 ON — same outcome, owner/phase/writer/publication, adds only the bounded record", async () => {
		setCompletionIncidentFlightRecorderEnabled(false)
		await bindAcceptedOwner(w, RUN_ID)
		await deliverRuntimeTerminal(w, "completed")
		const offPhase = w.tracker.currentPhase
		const offWriter = w.tracker.currentWriterId
		const offWrites = w.phaseWrites.length
		const offPublications = w.publications
		const offRefusals = admissionRefusalCount()

		resetCompletionIncidentRecorderForTests()
		setCompletionIncidentFlightRecorderEnabled(true)
		const w2 = await createWitness()
		w2.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
		await bindAcceptedOwner(w2, RUN_ID)
		await deliverRuntimeTerminal(w2, "completed")

		expect(w2.tracker.currentPhase).toBe(offPhase)
		expect(w2.tracker.currentWriterId).toBe(offWriter)
		expect(w2.phaseWrites.length).toBe(offWrites)
		expect(w2.publications).toBe(offPublications)
		expect(admissionRefusalCount()).toBe(offRefusals)
		const records = admissionRecords()
		expect(records).toHaveLength(1)
		expect(records[0].outcome).toBe("admitted")
	})

	it("C1-02 identity correspondence — owner and incoming occurrence recorded as they actually were", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		await bindAcceptedOwner(w, RUN_ID)
		const event = await deliverRuntimeTerminal(w, "aborted")
		expect(event.runId).toBe(RUN_ID)

		const record = admissionRecords()[0]
		expect(record.predicates.acceptedOwnerBound).toBe(true)
		expect(record.predicates.incomingOccurrencePresent).toBe(true)
		expect(record.predicates.occurrenceMatchesAcceptedOwner).toBe(true)
		expect(record.predicates.admissionAuthorized).toBe(true)
		expect(record.detail?.acceptedOwnerOccurrence).toBe(RUN_ID)
		expect(record.detail?.incomingTerminalOccurrence).toBe(RUN_ID)
	})

	it("C1-02 MISSING identity stays explicitly missing (never backfilled)", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		await bindAcceptedOwner(w, RUN_ID)
		await deliverLegacyEvent(w, { type: "done", reason: "aborted", text: "", iterations: 0 })

		const record = admissionRecords()[0]
		expect(record.outcome).toBe("rejected")
		expect(record.predicates.incomingOccurrencePresent).toBe(false)
		expect(record.predicates.acceptedOwnerBound).toBe(true)
		expect(record.detail?.incomingTerminalOccurrence).toBeUndefined()
		expect(record.detail?.acceptedOwnerOccurrence).toBe(RUN_ID)
	})

	it("C1-03 C8 negative control — FOREIGN terminal refused, no owner/phase/writer/publication mutation", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		await bindAcceptedOwner(w, RUN_ID)
		const phaseBefore = w.tracker.currentPhase
		const writerBefore = w.tracker.currentWriterId
		const writesBefore = w.phaseWrites.length
		const publicationsBefore = w.publications

		await deliverLegacyEvent(w, { type: "done", reason: "completed", text: "", iterations: 1, runId: "run_foreign" })

		expect(admissionRefusalCount()).toBe(1)
		expect(w.tracker.currentPhase).toBe(phaseBefore)
		expect(w.tracker.currentWriterId).toBe(writerBefore)
		expect(w.phaseWrites.length).toBe(writesBefore)
		expect(w.publications).toBe(publicationsBefore)

		const record = admissionRecords()[0]
		expect(record.outcome).toBe("rejected")
		expect(record.predicates.occurrenceMatchesAcceptedOwner).toBe(false)
		expect(record.predicates.admissionAuthorized).toBe(false)
	})

	it("C1-03 C8 negative control — UNIDENTIFIED terminal refused with bounded reason category", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		await bindAcceptedOwner(w, RUN_ID)
		await deliverLegacyEvent(w, { type: "done", reason: "aborted", text: "", iterations: 0 })

		expect(admissionRefusalCount()).toBe(1)
		expect(w.tracker.currentPhase).toBe("streaming")
		expect(admissionRecords()[0].outcome).toBe("rejected")
	})

	it("C1-04 budget and privacy — finite bound honoured, forbidden raw payload absent", async () => {
		setCompletionIncidentFlightRecorderEnabled(true)
		// Exercise the recorder's REAL finite bound, set deliberately small.
		setCompletionIncidentRecorderBounds({ capsuleRecordCap: 8 })
		try {
			await bindAcceptedOwner(w, RUN_ID)
			const SENTINEL = "RAW_PAYLOAD_SENTINEL_DO_NOT_CAPTURE"
			for (let i = 0; i < 60; i++) {
				await deliverLegacyEvent(w, {
					type: "done",
					reason: "aborted",
					text: SENTINEL,
					iterations: 0,
				})
			}
			const records = admissionRecords()
			expect(records.length).toBeGreaterThan(0)
			// The bound is HONOURED: far fewer records than admissions delivered.
			expect(records.length).toBeLessThan(60)
			for (const record of records) {
				const serialized = JSON.stringify(record)
				// No raw message text, no usage payload.
				expect(serialized).not.toContain(SENTINEL)
				expect(serialized).not.toContain("usage")
				expect(record).not.toHaveProperty("text")
			}
		} finally {
			resetCompletionIncidentRecorderBounds()
		}
	})

	it("C1-04 no implicit enablement — a fresh non-opted-in recorder produces no record", async () => {
		resetCompletionIncidentRecorderForTests()
		const w3 = await createWitness()
		w3.tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
		})
		await bindAcceptedOwner(w3, RUN_ID)
		await deliverRuntimeTerminal(w3, "completed")
		expect(admissionRecords()).toHaveLength(0)
	})
})
