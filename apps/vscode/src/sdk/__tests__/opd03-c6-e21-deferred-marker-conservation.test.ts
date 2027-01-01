/**
 * ACT-CLINEMM-OPD-03-C6 / E21 amended, frozen subkey (3) — GENUINE AUTHORIZED
 * DEFERRED RELEASE conserving the ORIGINAL MARKER-CARRIED applied-stop fact
 * after an ACTUAL turn-state transition, with the current accepted owner
 * preserved.
 *
 * The deposit is the REAL deferred-Q5 marker written by the coordinator's
 * `done` handler when the turn ends with outstanding autonomous work. The
 * release is the REAL `reevaluateDeferredContinuation()` consumer. Between the
 * two the translator's turn-scoped slot is cleared by its REAL writer, so the
 * ONLY remaining source of the fact is the marker itself.
 */
import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c6-deferred"
const TASK_ID = "task-opd03-c6-deferred"
const OCCURRENCE = "run-opd03-c6-deferred-accepted-owner"

function deadEnd(): AgentAppliedStopRecord {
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

function makeHarness() {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const supplierReads: string[] = []
	let running = true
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
		hasRunningBackgroundJobForOwner: () => running,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		enqueueCompletionContinuation: (async () => ({ kind: "delivered" as const })) as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (o: string) => {
			supplierReads.push(o)
			return deadEnd()
		},
	} as never)
	return {
		coordinator,
		translatorState,
		phaseWrites: () => [...phaseWrites],
		supplierReads: () => [...supplierReads],
		finishJob: () => {
			running = false
		},
	}
}

async function deliver(h: ReturnType<typeof makeHarness>, event: Record<string, unknown>) {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

describe("ACT-CLINEMM-OPD-03-C6 / E21 subkey (3) — deferred release conserves the marker-carried applied-stop fact", () => {
	it("the fact survives a real turn-state transition and the lawful decision comes from the MARKER, with the owner preserved", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		// 1. DEPOSIT: interrupted terminal carrying the fact, with outstanding
		//    autonomous work so the Q5 deferred marker is written.
		await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
		await deliver(h, {
			type: "done",
			reason: "aborted",
			runId: OCCURRENCE,
			appliedStop: deadEnd(),
		})

		// The marker must now hold the committed fact.
		const marker = (
			h.coordinator as never as {
				deferredContinuation?: {
					interruptionAppliedStop?: unknown
					interruptionOccurrence?: unknown
					ownerGeneration?: number
				}
			}
		).deferredContinuation
		console.log("E21_DEFERRED_DEPOSIT " + JSON.stringify({ marker: marker !== undefined }))
		expect(marker).toBeDefined()
		expect(marker?.interruptionOccurrence).toBe(OCCURRENCE)
		expect(marker?.interruptionAppliedStop).toBeDefined()

		// 2. ACTUAL TURN-STATE TRANSITION: the translator's REAL writer clears
		//    the turn-scoped slot (a subsequent non-interrupted terminal).
		h.translatorState.setTurnInterrupted(false)
		expect(h.translatorState.turnAppliedStopRecord()).toBeUndefined()

		// 3. RELEASE: the outstanding work finishes and the REAL consumer runs.
		h.finishJob()
		h.coordinator.reevaluateDeferredContinuation()

		const writes = h.phaseWrites()
		console.log("E21_DEFERRED_RELEASE " + JSON.stringify({ writes, reads: h.supplierReads().length }))

		// The fact was conserved on the MARKER: the lawful typed terminal
		// non-success bound to the ACCEPTED occurrence, and never a Resume.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBeGreaterThan(0)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: OCCURRENCE,
		})
		// ZERO recovery attempts: the marker already carried the fact.
		expect(h.supplierReads()).toHaveLength(0)
	})
})
