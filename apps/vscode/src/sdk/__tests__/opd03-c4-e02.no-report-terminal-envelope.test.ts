/**
 * ACT-CLINEMM-OPD-03-C4 — E02: THE SAME APPLIED COMPLETION DEAD END WITH **NO**
 * FINAL MODEL REPORT.
 *
 * REQUIRED OUTCOME (frozen roster, E02): "Deterministic truthful terminal
 * envelope once; no model re-entry."
 *
 * THE ROUTE IS REAL AND DIFFERENT FROM E01. Here the runtime commits its
 * applied completion-dead-end stop and the run ends with NO committed terminal
 * response at all (no `submit_and_exit` report): the coordinator's "done with
 * no committed terminal response after an INTERRUPTED run" receiving writer
 * handles it — the THIRD affected receiving writer cut over to the compiled Elm
 * lifecycle decision in this ACT.
 *
 * ASSERTED (I04/I06/I07): the typed terminal non-success is committed EXACTLY
 * ONCE with the truthful `blocked` disposition bound to the applied dead end;
 * the DETERMINISTIC host-derived completion envelope is published EXACTLY ONCE
 * (the model is never asked to compose a completion); the plain-language
 * envelope states non-success and that Resume is not available; and there is NO
 * model re-entry (the incumbent continuation dispatch is never invoked).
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

const SESSION_ID = "session-opd03-c4-e02"
const TASK_ID = "task-opd03-c4-e02"
const OCCURRENCE = "run-opd03-c4-e02-accepted-owner"

/** The runtime's committed APPLIED completion-dead-end stop (no report exists). */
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
	readonly continuationDispatchCount: () => number
	readonly committedAppliedStop: (record: AgentAppliedStopRecord) => void
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []
	let applied: AgentAppliedStopRecord | undefined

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
		readOwnedOperationalAppliedStop: (occurrence: string) =>
			applied !== undefined && applied.runId === occurrence ? applied : undefined,
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		envelopes: () => [...envelopes],
		continuationDispatchCount: () => continuation.mock.calls.length,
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

/** Drive the real interrupted run that ends with NO committed terminal response. */
async function driveNoReport(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

describe("ACT-CLINEMM-OPD-03-C4 / E02 — the same applied dead end with NO final model report", () => {
	it("E02 — a deterministic truthful terminal envelope, exactly once, with no model re-entry", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		h.committedAppliedStop(deadEndAppliedStop())

		await driveNoReport(h)
		await new Promise((resolve) => setTimeout(resolve, 60))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E02_WRITES ${JSON.stringify(writes)}`)

		// I05/I07: never the actionable resumable pause for an applied dead end.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)

		// I04: EXACTLY ONE truthful typed terminal non-success bound to the
		// applied completion dead end (positive assertion — cannot pass on an
		// empty write set).
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: OCCURRENCE,
		})

		// I06: the DETERMINISTIC host-derived envelope, published exactly once.
		const envelopes = h.envelopes()
		const terminalEnvelopes = envelopes.filter((text) => text.startsWith("Finished — this task did not complete."))
		expect(terminalEnvelopes).toHaveLength(1)
		expect(terminalEnvelopes[0]).toContain("Resume is not available for this task")
		// and no success assertion anywhere in what was published
		expect(envelopes.filter((text) => /complete successfully|task completed/i.test(text))).toHaveLength(0)

		// I06/I07: NO model re-entry — the continuation dispatch is never invoked.
		expect(h.continuationDispatchCount()).toBe(0)
	})
})
