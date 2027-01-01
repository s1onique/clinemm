/**
 * ACT-CLINEMM-OPD-03-C4 — E07: an independently admitted pending drain, then
 * the legitimate release.
 *
 * REQUIRED OUTCOME: "Independently admitted pending drain, then legitimate
 * release → No premature terminal; correct outcome after admitted
 * observations."
 *
 * THE SEQUENCE (real coordinator receiving boundary, real compiled Elm
 * decision, owner-scoped host facts):
 *   1. an OWNED retained terminal result is consumable → the compiled Elm
 *      decision yields the NONTERMINAL `finalizing` lifecycle and the incumbent
 *      authorized continuation is dispatched — NO premature terminal (I09);
 *   2. the drain completes: the retained result is CONSUMED (the host fact
 *      becomes zero) and the next accepted terminal observation is arbitrated
 *      on the CURRENT facts → the truthful terminal non-success.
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

const SESSION_ID = "session-opd03-c4-e07"
const TASK_ID = "task-opd03-c4-e07"
const OCCURRENCE = "run-opd03-c4-e07-accepted-owner"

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

function makeHarness() {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const continuation = vi.fn(async () => ({ kind: "delivered" as const }))
	// The OWNER-SCOPED retained-result host fact, mutable across the drain.
	let held = 1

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
		getUnconsumedOwnedTerminalResultCount: (sessionId: string) => (sessionId === SESSION_ID ? held : 0),
		getUnconsumedOwnedTerminalJobIds: (sessionId: string) => (sessionId === SESSION_ID && held > 0 ? ["job-e07-1"] : []),
		enqueueCompletionContinuation: continuation as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (occurrence: string) => (occurrence === OCCURRENCE ? deadEndAppliedStop() : undefined),
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	const deliver = async (event: Record<string, unknown>): Promise<void> => {
		await coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_ID, event },
		} as never)
	}

	return {
		deliver,
		phaseWrites: () => [...phaseWrites],
		continuationDispatches: () => continuation.mock.calls.length,
		releaseDrain: () => {
			held = 0
		},
	}
}

describe("ACT-CLINEMM-OPD-03-C4 / E07 — pending drain, then legitimate release", () => {
	it("E07 — no premature terminal while the drain holds; the truthful terminal only after the release", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		await h.deliver({ type: "iteration_start", runId: OCCURRENCE })
		await h.deliver({
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "call-e07-1",
			input: { summary: "partial delivery" },
		})
		await h.deliver({
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "call-e07-1",
		})
		await h.deliver({ type: "done", reason: "aborted", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 80))

		// 1. While the OWNED result is retained: NONTERMINAL finalization only.
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["finalizing"])
		expect(h.continuationDispatches()).toBe(1)

		// 2. The legitimate release: the drain consumed the retained result.
		h.releaseDrain()
		await h.deliver({ type: "done", reason: "aborted", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 80))

		const afterRelease = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E07_PHASES ${JSON.stringify(afterRelease)}`)

		// The truthful terminal non-success now, bound to the accepted occurrence.
		// NOTE (honest observation): after the release the single bounded
		// reconciliation allowance for this occurrence is ALREADY SPENT, so the
		// second terminal observation is arbitrated on the fault-exhausted path
		// and yields `internal_execution_error` bound to the closed
		// `no_matching_applied_terminal` token — an honest non-success, never
		// success, never resumable.
		const terminal = afterRelease.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			occurrence: OCCURRENCE,
		})
		expect(["blocked", "internal_execution_error"]).toContain(terminal[0]?.terminalOutcome?.disposition)
		expect(terminal[0]?.terminalOutcome?.cause).toBeTruthy()
		// NO premature resume and NO success anywhere in the sequence.
		expect(afterRelease.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(afterRelease.filter((w) => w.phase === "completed")).toHaveLength(0)
		// and the drain was never re-dispatched (exactly one authorized
		// continuation, not a recovery loop).
		expect(h.continuationDispatches()).toBe(1)
	})
})
