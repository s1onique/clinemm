/**
 * ACT-CLINEMM-OPD-03-C4 — E18 (terminal effects and residual truth) and E22
 * (persistent/unsafe fault with an exhausted bound).
 *
 * E18 REQUIRED OUTCOME: "Terminal effects and residual truth → No success
 * notification, attestation, verification, blocker erasure, auto continuation
 * or synthetic evidence; ledger/projection facts unchanged."
 *
 * E22 REQUIRED OUTCOME: "Persistent/unsafe fault, exhausted or elapsed budget,
 * and unknown job liveness → No loop/spinner or Resume; honest accepted-owner
 * terminal failure after lawful fencing; preserved unread results/containment
 * facts; explicit residual if retirement not safely possible."
 *
 * Both run on the REAL coordinator receiving boundary with the REAL compiled
 * Elm lifecycle decision. The bounded reconciliation is observable here: the
 * owner-bound read is counted, so "at most ONE attempt, no loop" is measured
 * rather than asserted from prose.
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

const SESSION_ID = "session-opd03-c4-e18e22"
const TASK_ID = "task-opd03-c4-e18e22"
const OCCURRENCE = "run-opd03-c4-e18e22-accepted-owner"

/** The runtime's committed APPLIED completion-dead-end stop. */
function deadEndAppliedStop(): AgentAppliedStopRecord {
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
	readonly envelopes: () => readonly string[]
	readonly continuationDispatches: () => number
	readonly ownedReads: () => number
	readonly committedAppliedStop: (record: AgentAppliedStopRecord | undefined) => void
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []
	let applied: AgentAppliedStopRecord | undefined
	let ownedReads = 0
	const continuation = vi.fn(async () => ({ kind: "delivered" as const }))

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
		messages: {
			appendAndEmit: vi.fn((messages: readonly { text?: string }[]) => {
				for (const message of messages) {
					if (typeof message.text === "string") envelopes.push(message.text)
				}
			}),
		},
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
		enqueueCompletionContinuation: continuation as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// The ONLY owner-bound operational source: COUNTED, so "at most one
		// bounded reconciliation, no loop" is measured rather than asserted.
		readOwnedOperationalAppliedStop: (occurrence: string) => {
			ownedReads += 1
			return applied !== undefined && applied.runId === occurrence ? applied : undefined
		},
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		envelopes: () => [...envelopes],
		continuationDispatches: () => continuation.mock.calls.length,
		ownedReads: () => ownedReads,
		committedAppliedStop: (record) => {
			applied = record
		},
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/** The incident analogue: partial report committed, then the interrupted end. */
async function driveIncident(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e18e22-1",
		input: { summary: "partial delivery D2" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e18e22-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

describe("ACT-CLINEMM-OPD-03-C4 / E18 — terminal effects and residual truth", () => {
	it("E18 — no success notification, no auto continuation, no success phase, report preserved", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		h.committedAppliedStop(deadEndAppliedStop())

		await driveIncident(h)
		await new Promise((resolve) => setTimeout(resolve, 80))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E18_WRITES ${JSON.stringify(writes)}`)
		// eslint-disable-next-line no-console
		console.log(`E18_CONTINUATIONS ${h.continuationDispatches()}`)

		// No success phase, ever.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// No auto continuation: the model is never re-entered.
		expect(h.continuationDispatches()).toBe(0)
		// No success notification anywhere in the published messages.
		expect(h.envelopes().filter((text) => /complete successfully|task completed/i.test(text))).toHaveLength(0)
		// The truthful terminal envelope, once, and the partial report preserved.
		expect(h.envelopes().filter((text) => text.startsWith("Finished — this task did not complete."))).toHaveLength(1)
		expect(h.envelopes()).toContain("partial delivery D2")
		// Exactly one typed non-success terminal write.
		expect(writes.filter((w) => w.phase === "terminal_non_success")).toHaveLength(1)
	})
})

describe("ACT-CLINEMM-OPD-03-C4 / E22 — persistent fault: no loop, honest fenced terminal", () => {
	it("E22 — persistent absence of applied evidence: ONE bounded read, honest terminal, no Resume", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		// NO committed applied stop exists for this occurrence — a PERSISTENT
		// fault, not a transient one.
		h.committedAppliedStop(undefined)

		await driveIncident(h)
		await new Promise((resolve) => setTimeout(resolve, 120))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E22_WRITES ${JSON.stringify(writes)}`)
		// eslint-disable-next-line no-console
		console.log(`E22_READS ${h.ownedReads()}`)

		// I12: the bounded reconciliation is AT MOST ONE observation — MEASURED,
		// not asserted from prose. No loop, no poll, no spinner.
		expect(h.ownedReads()).toBeLessThanOrEqual(1)
		// I05/I07: no actionable Resume for an unresolved fault.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// The honest accepted-owner terminal failure after lawful fencing.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBeGreaterThan(0)
		for (const write of terminal) {
			expect(write.terminalOutcome).toMatchObject({
				kind: "terminal_non_success",
				disposition: "internal_execution_error",
			})
		}
		// and a DIAGNOSIS never earned it the `blocked` dead-end credit.
		expect(writes.filter((w) => w.terminalOutcome?.disposition === "blocked")).toHaveLength(0)
	})
})
