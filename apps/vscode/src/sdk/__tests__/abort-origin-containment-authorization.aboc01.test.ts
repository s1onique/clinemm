/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the CONTAINMENT-AUTHORIZATION
 * witness (P2).
 *
 * WHAT THIS WITNESSES
 * -------------------
 * That the containment authorization is a SEPARATE, explicitly closed gate
 * over the FULL grid of (classified origin x containment state), and that
 * every cell states whether a successor may be dispatched.
 *
 * THE SEPARATION IS THE POINT
 * ---------------------------
 * The origin CLASSIFICATION (`turn-abort-origin.ts`) says WHO ended the
 * run. The containment AUTHORIZATION (this gate) says whether a successor
 * may be dispatched. This witness proves they are SEPARATE: the same
 * classification feeds the gate, and the gate's answer depends on the
 * CONTAINMENT state as well — so a classification alone can never be read
 * as an authorization.
 *
 * AUTOMATIC RESUME REMAINS NOT AUTHORIZED
 * ---------------------------------------
 * Every cell resolves to `not_authorized`. The cells differ in their
 * REASON and in the PRECONDITIONS that a separately authorized successor
 * proposal would have to witness. Nothing here dispatches anything.
 *
 * THE CONTAINMENT STATES ARE REAL
 * --------------------------------
 * Each containment state names a PRODUCTION turn-phase writer (typed
 * against the closed `TurnStateWriterId` union), and this witness asserts
 * that every named writer really publishes `resumable` in the production
 * phase->writers map — so the vocabulary cannot drift from production.
 */

import type { TurnPhase } from "@shared/ExtensionMessage"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import { describe, expect, it, vi } from "vitest"
import {
	authorizeAutomaticSuccessorDispatch,
	TURN_ABORT_CONTAINMENT_WRITER,
	type TurnAbortContainmentState,
} from "@/sdk/turn-abort-containment-authorization"
import { TURN_PHASE_WRITER_MAP } from "@/sdk/turn-phase-contract"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const ORIGIN_CLASSES = ["operator_explicit_abort", "runtime_internal_abort", "unknown"] as const

const CONTAINMENT_STATES: readonly TurnAbortContainmentState[] = [
	"cancel_committed_resumable",
	"containment_failed_resumable",
	"bcb_hold_resumable",
	"interrupted_resumable",
	"authoritative_terminal_preserved",
]

const ACTIVE_SESSION_ID = "1796456891265_dfx7i"
const ACTIVE_TASK_ID = "1796456891265_dfx7i"

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly currentPhase: () => string
	/** Commit a phase the way a REAL production writer would. */
	readonly commit: (phase: TurnPhase, writerId: TurnStateWriterId) => void
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: ACTIVE_SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: ACTIVE_SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: ACTIVE_TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: writerId ?? "unknown-legacy-writer",
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		currentPhase: () => tracker.currentPhase,
		commit: (phase, writerId) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase, undefined, { writerId })
		},
	}
}

/**
 * The RUNTIME INTERRUPTION the boundary sees: `done(reason: "aborted")`.
 */
async function emitInterruptedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: ACTIVE_SESSION_ID,
			event: { type: "done", reason: "aborted", text: "", iterations: 1 },
		},
	} as never)
}

describe("ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — containment authorization (P2)", () => {
	it("states a decision for EVERY cell of the origin x containment grid", () => {
		for (const originClass of ORIGIN_CLASSES) {
			for (const containmentState of CONTAINMENT_STATES) {
				const decision = authorizeAutomaticSuccessorDispatch({
					originClass,
					containmentState,
				})
				// Every cell states its outcome.
				expect(decision.automaticSuccessorDispatch).toBe("not_authorized")
				expect(decision.reason.length).toBeGreaterThan(0)
				expect(decision.preconditions.length).toBeGreaterThan(0)
				// Every cell names the separately authorized proposal as a
				// precondition — the gate never authorizes on its own.
				expect(decision.preconditions).toContain("separately_authorized_successor_proposal")
			}
		}
	})

	it("never authorizes an automatic successor dispatch", () => {
		for (const originClass of ORIGIN_CLASSES) {
			for (const containmentState of CONTAINMENT_STATES) {
				expect(authorizeAutomaticSuccessorDispatch({ originClass, containmentState }).automaticSuccessorDispatch).toBe(
					"not_authorized",
				)
			}
		}
	})

	it("separates an operator stop from a runtime abandonment", () => {
		const operator = authorizeAutomaticSuccessorDispatch({
			originClass: "operator_explicit_abort",
			containmentState: "interrupted_resumable",
		})
		const runtime = authorizeAutomaticSuccessorDispatch({
			originClass: "runtime_internal_abort",
			containmentState: "interrupted_resumable",
		})
		// The REASONS differ, even though neither authorizes a dispatch.
		expect(operator.reason).toBe("operator_stop_authority")
		expect(runtime.reason).toBe("runtime_abandoned_obligation_outstanding")
		expect(operator.reason).not.toBe(runtime.reason)
		// An operator stop additionally requires the operator's consent.
		expect(operator.preconditions).toContain("operator_consent")
	})

	it("makes the CONTAINMENT state part of the decision for a runtime abort", () => {
		const outstanding = authorizeAutomaticSuccessorDispatch({
			originClass: "runtime_internal_abort",
			containmentState: "bcb_hold_resumable",
		})
		const notOutstanding = authorizeAutomaticSuccessorDispatch({
			originClass: "runtime_internal_abort",
			containmentState: "cancel_committed_resumable",
		})
		// The SAME classification yields a DIFFERENT reason, because the
		// containment state — not the origin alone — decides whether an
		// obligation is still outstanding. This is the separation.
		expect(outstanding.reason).toBe("runtime_abandoned_obligation_outstanding")
		expect(notOutstanding.reason).toBe("runtime_abandoned_no_obligation")
		expect(outstanding.preconditions).toContain("witnessed_continuation_obligation")
	})

	it("authorizes NOTHING for an unclassified origin", () => {
		const decision = authorizeAutomaticSuccessorDispatch({
			originClass: "unknown",
			containmentState: "interrupted_resumable",
		})
		expect(decision.automaticSuccessorDispatch).toBe("not_authorized")
		expect(decision.reason).toBe("origin_unclassified")
	})

	it("grounds every containment state in a REAL production writer", () => {
		for (const containmentState of CONTAINMENT_STATES) {
			const writerId: TurnStateWriterId | undefined = TURN_ABORT_CONTAINMENT_WRITER[containmentState]
			if (writerId === undefined) {
				// The suppression state writes NOTHING, so no writer owns it.
				expect(containmentState).toBe("authoritative_terminal_preserved")
				continue
			}
			// The named writer really publishes `resumable` in production.
			expect(TURN_PHASE_WRITER_MAP.resumable).toContain(writerId)
		}
	})

	it("observes the containment states at the REAL boundary and authorizes nothing for them", async () => {
		// (1) An interrupted run with nothing committed before it: the
		// boundary publishes the truthful stopped phase through the
		// interrupted-run writer.
		const fresh = makeHarness()
		await emitInterruptedTurnDone(fresh)
		const interruptedWrites = fresh.phaseWrites()
		expect(interruptedWrites).toHaveLength(1)
		expect(interruptedWrites[0]?.phase).toBe("resumable")
		expect(interruptedWrites[0]?.writerId).toBe(TURN_ABORT_CONTAINMENT_WRITER.interrupted_resumable)

		// (2) An operator cancellation that already committed `resumable`:
		// the boundary writes NOTHING and the committed state is preserved.
		const cancelled = makeHarness()
		cancelled.commit("resumable", TURN_ABORT_CONTAINMENT_WRITER.cancel_committed_resumable!)
		const writesBeforeDone = cancelled.phaseWrites().length
		await emitInterruptedTurnDone(cancelled)
		// The straggler guard preserved the cancel-committed phase: NO
		// write at all, and the phase is still the cancel's.
		expect(cancelled.phaseWrites()).toHaveLength(writesBeforeDone)
		expect(cancelled.currentPhase()).toBe("resumable")

		// (3) NO successor is dispatched for either observed state, and the
		// gate authorizes neither.
		for (const containmentState of ["interrupted_resumable", "cancel_committed_resumable"] as const) {
			expect(
				authorizeAutomaticSuccessorDispatch({
					originClass: "runtime_internal_abort",
					containmentState,
				}).automaticSuccessorDispatch,
			).toBe("not_authorized")
			expect(
				authorizeAutomaticSuccessorDispatch({
					originClass: "operator_explicit_abort",
					containmentState,
				}).automaticSuccessorDispatch,
			).toBe("not_authorized")
		}
		// Neither observed boundary state produced a continuation phase.
		expect([...interruptedWrites, ...cancelled.phaseWrites()].filter((w) => w.phase === "streaming")).toHaveLength(0)
		expect([...interruptedWrites, ...cancelled.phaseWrites()].filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})
})
