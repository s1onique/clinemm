/**
 * ACT-CLINEMM-OPD-03-C4 — E08: an ORDINARY FULLY AUTHORIZED SUCCESS.
 *
 * REQUIRED OUTCOME: "Ordinary fully authorized success → Existing success
 * publication exactly once, same gates and effects."
 *
 * E08 is the CONSERVATION CONTROL for the whole C4 cutover: the new closed
 * lifecycle/effect decision must not damage the ordinary success path. The run
 * completes normally (a committed final report, NO applied completion-dead-end
 * stop, the incumbent completion authority allowing the commit), so the
 * incumbent success publication fires — exactly ONCE — and NO terminal
 * non-success, NO completion envelope and NO resume appear.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c4-e08"
const TASK_ID = "task-opd03-c4-e08"
const OCCURRENCE = "run-opd03-c4-e08-accepted-owner"

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

function makeHarness() {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []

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
		// The incumbent completion authority ALLOWS the commit (ordinary success).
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
		// NO applied stop at all: this is an ORDINARY authorised success.
		readOwnedOperationalAppliedStop: () => undefined,
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	const deliver = async (event: Record<string, unknown>): Promise<void> => {
		await coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_ID, event },
		} as never)
	}

	return { deliver, phaseWrites: () => [...phaseWrites], envelopes: () => [...envelopes] }
}

describe("ACT-CLINEMM-OPD-03-C4 / E08 — ordinary fully authorized success is conserved", () => {
	it("E08 — the existing success publication fires exactly once and no C4 terminal non-success appears", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		await h.deliver({ type: "iteration_start", runId: OCCURRENCE })
		await h.deliver({
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "call-e08-1",
			input: { summary: "the work is complete" },
		})
		await h.deliver({
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "call-e08-1",
		})
		await h.deliver({ type: "done", reason: "completed", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 120))

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`E08_WRITES ${JSON.stringify(writes)}`)
		// eslint-disable-next-line no-console
		console.log(`E08_ENVELOPES ${JSON.stringify(h.envelopes())}`)

		// The incumbent success publication, exactly once.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(1)
		// The C4 terminal non-success path is NOT taken for an ordinary success.
		expect(writes.filter((w) => w.phase === "terminal_non_success")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// and no C4 completion envelope is published on the success path.
		expect(h.envelopes().filter((text) => text.startsWith("Finished — this task"))).toHaveLength(0)
	})
})
