/**
 * ACT-CLINEMM-OPD-03-C4 — E03 (requested-only stop) and E15 (duplicate/late
 * terminal races), executed on the REAL coordinator receiving boundary with the
 * REAL compiled Elm lifecycle decision.
 *
 * E03 REQUIRED OUTCOME: "Requested-only stop, same report and blocker → No
 * terminal-dead-end credit; no false success or invented resume authority."
 * A `requested` stop is NOT an applied stop (I03). It establishes no cause, so
 * it can never earn the `blocked`/completion-dead-end credit, and it can never
 * manufacture an actionable Resume.
 *
 * E15 REQUIRED OUTCOME: "Duplicate and late terminal/event races, new task
 * occurrence afterward → Exactly one report; no old-run resurrection;
 * deliberate new identity works."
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

const SESSION_ID = "session-opd03-c4-e03e15"
const TASK_ID = "task-opd03-c4-e03e15"
const OCCURRENCE = "run-opd03-c4-e03e15-accepted-owner"

/** A REQUESTED-ONLY stop: the request was recorded, the stop was NOT applied. */
function requestedOnlyAppliedStop(): AgentAppliedStopRecord {
	// This is DELIBERATELY not a well-typed AgentAppliedStopRecord: the
	// production type admits only "applied" | "not_applied", and E03 exists to
	// prove that a "requested"-only observation can never earn applied-stop
	// credit (I03). The cast therefore goes through `unknown` — it is an
	// adversarial input, not a claim that production emits this shape.
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "requested",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as unknown as AgentAppliedStopRecord
}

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
	readonly committedAppliedStop: (record: AgentAppliedStopRecord) => void
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []
	let applied: AgentAppliedStopRecord | undefined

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
		enqueueCompletionContinuation: (async () => ({ kind: "delivered" as const })) as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (occurrence: string) =>
			applied !== undefined && applied.runId === occurrence ? applied : undefined,
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		envelopes: () => [...envelopes],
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

/** The interrupted run WITH a committed final report (the submit_and_exit tool). */
async function driveWithReport(h: Harness, runId: string): Promise<void> {
	await deliver(h, { type: "iteration_start", runId })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e03e15-1",
		input: { summary: "partial delivery" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e03e15-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId })
}

describe("ACT-CLINEMM-OPD-03-C4 / E03 — a REQUESTED-ONLY stop earns no terminal-dead-end credit", () => {
	it("E03 — requested-only stop: no blocked-dead-end credit, no invented resume authority", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		h.committedAppliedStop(requestedOnlyAppliedStop())

		await driveWithReport(h, OCCURRENCE)
		await new Promise((resolve) => setTimeout(resolve, 80))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E03_WRITES ${JSON.stringify(writes)}`)

		// I03: a requested-only stop is NOT applied → no dead-end credit.
		expect(writes.filter((w) => w.terminalOutcome?.disposition === "blocked")).toHaveLength(0)
		// I05: and no actionable Resume is invented for it.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// Fail-closed: the honest outcome after the bounded reconciliation is the
		// internal-execution-error disposition bound to the no-matching fault.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBeGreaterThan(0)
		for (const write of terminal) {
			expect(write.terminalOutcome).toMatchObject({
				kind: "terminal_non_success",
				disposition: "internal_execution_error",
				cause: "no_matching_applied_terminal",
			})
		}
	})
})

describe("ACT-CLINEMM-OPD-03-C4 / E15 — duplicate and late terminal events", () => {
	it("E15 — exactly one report, no old-run resurrection, a stale occurrence cannot overwrite", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		h.committedAppliedStop(deadEndAppliedStop())

		// 1. the accepted occurrence reaches its truthful terminal non-success
		await driveWithReport(h, OCCURRENCE)
		await new Promise((resolve) => setTimeout(resolve, 80))
		const afterFirst = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(afterFirst).toHaveLength(1)

		// 2. DUPLICATE terminal delivery of the SAME occurrence
		await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
		await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
		// 3. a LATE terminal event for a DIFFERENT (stale/foreign) occurrence
		await deliver(h, { type: "done", reason: "aborted", runId: "run-opd03-c4-e03e15-stale-occurrence" })
		await new Promise((resolve) => setTimeout(resolve, 80))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E15_WRITES ${JSON.stringify(writes)}`)
		// eslint-disable-next-line no-console
		console.log(`E15_ENVELOPES ${JSON.stringify(h.envelopes())}`)

		// I08: the terminal outcome is IDEMPOTENT and can never be overwritten by
		// a duplicate or a foreign/stale occurrence.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBeGreaterThan(0)
		for (const write of terminal) {
			expect(write.terminalOutcome).toMatchObject({
				kind: "terminal_non_success",
				disposition: "blocked",
				cause: "completion_hold_dead_end",
				occurrence: OCCURRENCE,
			})
		}
		// I08: EXACTLY ONE report/envelope for the accepted occurrence.
		const terminalEnvelopes = h.envelopes().filter((text) => text.startsWith("Finished — this task did not complete."))
		expect(terminalEnvelopes).toHaveLength(1)
		// I07: no resurrection — never a resumable or a success write.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
	})
})
