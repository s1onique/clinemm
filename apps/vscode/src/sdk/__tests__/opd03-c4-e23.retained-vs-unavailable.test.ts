/**
 * ACT-CLINEMM-OPD-03-C4 — E23: RETAINED result vs UNAVAILABLE result vs a
 * FOREIGN/STALE job, on the real receiving boundary.
 *
 * REQUIRED OUTCOME: "Actual pending/retained result vs unavailable result and
 * foreign/stale job, pending independent drain and no eligible continuation →
 * Only authorized receipt observation counts; no synthetic consumption/
 * abandonment or retirement of a healthy successor; conserve lawful drain."
 *
 * The compiled Elm decision consumes ONE independently produced host fact —
 * whether an OWNED, RETAINED terminal result is consumable by an authorized
 * continuation NOW (`heldOwnerResultConsumable`). This witness drives the REAL
 * coordinator with that fact varying across three subcases and asserts the
 * THREE DISTINCT outcomes:
 *
 *   (a) RETAINED + authorized continuation → NONTERMINAL `finalizing`, and the
 *       incumbent authorized continuation is dispatched exactly once (no
 *       premature terminal, no abandonment of the retained result);
 *   (b) UNAVAILABLE (no retained result) → the truthful terminal non-success;
 *   (c) a FOREIGN owner's result is NOT an owned retained result → it must not
 *       be consumed and must not turn this occurrence's outcome non-terminal.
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

const SESSION_ID = "session-opd03-c4-e23"
const TASK_ID = "task-opd03-c4-e23"
const OCCURRENCE = "run-opd03-c4-e23-accepted-owner"
const FOREIGN_SESSION = "session-opd03-c4-e23-foreign-owner"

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
	readonly continuationDispatches: () => number
}

type HeldMode = "owned_retained" | "none" | "foreign"

function makeHarness(mode: HeldMode): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const continuation = vi.fn(async () => ({ kind: "delivered" as const }))

	/** The OWNER-SCOPED retained-result host facts. */
	const retainedCountFor = (sessionId: string): number => {
		if (mode === "owned_retained") return sessionId === SESSION_ID ? 1 : 0
		if (mode === "foreign") return sessionId === FOREIGN_SESSION ? 1 : 0
		return 0
	}
	const retainedIdsFor = (sessionId: string): string[] => {
		if (mode === "owned_retained") return sessionId === SESSION_ID ? ["job-e23-1"] : []
		if (mode === "foreign") return sessionId === FOREIGN_SESSION ? ["job-e23-foreign"] : []
		return []
	}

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
		getUnconsumedOwnedTerminalResultCount: (sessionId: string) => retainedCountFor(sessionId),
		getUnconsumedOwnedTerminalJobIds: (sessionId: string) => retainedIdsFor(sessionId),
		enqueueCompletionContinuation: continuation as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (occurrence: string) => (occurrence === OCCURRENCE ? deadEndAppliedStop() : undefined),
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		continuationDispatches: () => continuation.mock.calls.length,
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

async function driveIncident(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e23-1",
		input: { summary: "partial delivery" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e23-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
	await new Promise((resolve) => setTimeout(resolve, 80))
}

describe("ACT-CLINEMM-OPD-03-C4 / E23 — retained vs unavailable vs foreign result", () => {
	it("E23 — retained + authorized continuation finalizes; unavailable terminates; a foreign result is never consumed", async () => {
		setModelBehaviorTraceEnabled(false)

		const retained = makeHarness("owned_retained")
		await driveIncident(retained)

		const unavailable = makeHarness("none")
		await driveIncident(unavailable)

		const foreign = makeHarness("foreign")
		await driveIncident(foreign)

		// eslint-disable-next-line no-console
		console.log(
			`E23_CENSUS ${JSON.stringify({
				retained: retained.phaseWrites().map((w) => w.phase),
				unavailable: unavailable.phaseWrites().map((w) => w.phase),
				foreign: foreign.phaseWrites().map((w) => w.phase),
				retainedDispatches: retained.continuationDispatches(),
				unavailableDispatches: unavailable.continuationDispatches(),
				foreignDispatches: foreign.continuationDispatches(),
			})}`,
		)

		// (a) the OWNED retained result keeps the lifecycle NONTERMINAL, and the
		// incumbent authorized continuation is dispatched EXACTLY ONCE.
		expect(retained.phaseWrites().map((w) => w.phase)).toEqual(["finalizing"])
		expect(retained.continuationDispatches()).toBe(1)

		// (b) an UNAVAILABLE result ends honestly as the terminal non-success.
		expect(unavailable.phaseWrites().map((w) => w.phase)).toEqual(["terminal_non_success"])
		expect(unavailable.phaseWrites()[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: OCCURRENCE,
		})
		expect(unavailable.continuationDispatches()).toBe(0)

		// (c) a FOREIGN owner's retained result is NEVER this occurrence's
		// authority: no finalization, no dispatch, no synthetic consumption.
		expect(foreign.phaseWrites().map((w) => w.phase)).toEqual(["terminal_non_success"])
		expect(foreign.continuationDispatches()).toBe(0)
	})
})
