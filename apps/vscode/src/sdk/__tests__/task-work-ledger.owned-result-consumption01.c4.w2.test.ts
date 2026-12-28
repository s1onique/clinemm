/**
 * ACT-CLINEMM-STQ-01-C4 — W2: ACTUAL OWNED-RESULT CONSUMPTION, NOT COUNTER
 * CONSERVATION.
 *
 * THE QUESTION (ACT §5)
 * ---------------------
 * `C3 P08` conserved a pending-result count and then "settled" it by assigning
 * zero/empty values. That is not executable evidence of owned-result
 * admission, delivery or consumption. And `completion-hold-dead-end05`
 * (W3.5) fails on its expected result-consumption path underneath C3.
 *
 * The candidate defect `R1`: at a controlled stale abort, when the
 * successful-completion marker is ABSENT (the real defer-withhold branch
 * never deposits one for an accepted non-success), the host's OWN authorized
 * required-result consumption may be refused SOLELY because the marker is
 * absent.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `SdkSessionEventCoordinator` and its REAL E3.1
 *     deferred-completion-barrier Elm kernel (the compiled runtime asset);
 *   - the REAL `MessageTranslatorState` / `MessageIdMinter` /
 *     `TurnStateTracker`;
 *   - the REAL production `enqueueCompletionContinuationIfHeld` decision,
 *     including the Elm consult — no decision is re-implemented.
 *
 * WHAT THIS PROBE MEASURES
 * ------------------------
 * The RECEIVING REASON for the marker-absent owned-result settlement request:
 * the exact outcome kind the production method returns, so the classification
 * ("legitimately owned drain denied" vs "correctly denied unauthorized
 * continuation") is an OBSERVED value, not an inference.
 */

import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "session-c4-w2-probe"
const TASK_ID = SESSION_ID

interface ProbeHarness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly enqueued: () => readonly { sessionId: string; heldJobIds: readonly string[] }[]
}

function makeProbeHarness(heldJobIds: readonly string[]): ProbeHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const enqueued: { sessionId: string; heldJobIds: readonly string[] }[] = []
	const activeSession = {
		sessionId: SESSION_ID,
		sdkHost: {},
		unsubscribe: vi.fn(),
		startResult: { sessionId: SESSION_ID },
		isRunning: false,
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent: (() => ({
			messages: [],
			sessionEnded: false,
			turnComplete: false,
		})) as never,
		sessions: {
			getActiveSession: () => activeSession as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			tracker.setWithWriter(phase as never, anchorTs, { writerId: (writerId ?? "unknown") as never })
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => heldJobIds.length,
		getUnconsumedOwnedTerminalJobIds: () => [...heldJobIds],
		enqueueCompletionContinuation: async (input: { sessionId: string; heldJobIds?: readonly string[] }) => {
			enqueued.push({ sessionId: input.sessionId, heldJobIds: [...(input.heldJobIds ?? [])] })
			return { kind: "delivered" as const }
		},
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return { coordinator, tracker, enqueued: () => [...enqueued] }
}

describe("STQ-01-C4 W2 — real owned-result consumption", () => {
	it("P1 PROBE: the receiving reason for the MARKER-ABSENT owned-result settlement request", async () => {
		const h = makeProbeHarness(["job-owned-c4-1"])

		// No deferred-completion-barrier marker exists (the accepted
		// controlled non-success path never deposits one).
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

		const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)

		process.stdout.write(
			`[C4-W2-P1-MARKER-ABSENT] ${JSON.stringify({
				sessionId: SESSION_ID,
				outcomeKind: (outcome as { kind?: string }).kind,
				outcome: outcome,
				enqueued: h.enqueued().length,
			})}\n`,
		)

		expect(outcome).toBeDefined()
	}, 60_000)
})
