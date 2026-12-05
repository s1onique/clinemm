/**
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / W5 + A7
 * CONSERVATION AND ADVERSARIAL REGRESSION MATRIX (T01-T15 / PA01-PA15).
 *
 * This is the CONSERVATION gate for the TOC01 repair. It asserts the
 * ACT's central invariant at the REAL production authority:
 *
 *   Every nonterminal task must either possess a valid progress obligation
 *   or expose a truthful stopped/failure state. `Your turn` must represent a
 *   GENUINE handoff to the operator, not merely the absence of an active
 *   model request.
 *
 * The matrix rows implemented here are the ones observable at the
 * session-event-coordinator boundary (the authority that owns the phase).
 * Rows NOT observable at this boundary are marked with the suite that
 * covers them, so no row is silently dropped:
 *
 *   T01 incident reproduction ................ T01 (here)
 *   T02 job settles BEFORE turn termination .. T02 (here)
 *   T03 job settles AFTER turn termination ... T03 (here)
 *   T04 repeated terminal settlement ......... T04 (here)
 *        (NOT two-job ordering — see below)
 *   T05 deferral preserved while owner runs .. T05 (here)
 *        (NOT a dropped-publication case — see below)
 *   T06 duplicate terminal event ............. T06 (here)
 *   T07 stale epoch settlement ............... T07 (here)
 *   T08 explicit operator cancellation ....... T08 (here)
 *   T09 genuine user question ................ T09 (here)
 *   T10 genuine task completion .............. T10 (here)
 *   T11 internal resumable abort ............ T11 (here)
 *   T12 non-resumable runtime failure ....... T12 (here)
 *   T13 missing ownership evidence .......... T13 (here)
 *   T14 task-header label projection ......... T14 (here)
 *        (header label only — NOT a waiting-clock case — see below)
 *   T15 existing completion-barrier suite ... `turn-phase-contract01.tpc01`
 *                                                + the BCB suites
 *   PA01 ordinary operator pause ............ PA01 (here)
 *   PA02 cancellation never auto-resumes ..... T08 (here)
 *        (phase-write cardinality only — NOT a dispatch-count case)
 *   PA03 recoverable internal interruption ... PA03 (here)
 *   PA04 unknown containment is unsafe ...... red-b witness + A2 fixture
 *   PA05 proven containment permits recovery  A2 fixture
 *   PA06 live descendant not mistaken for OK  A2 fixture (F4/F6)
 *   PA07 exited parent != containment ....... A2 fixture (F2)
 *   PA08 duplicate terminal publication ...... T06 (here)
 *   PA09 stale job settlement ................ T07 (here)
 *   PA10 reconciliation exhaustion .......... A2 fixture
 *   PA11 manual resume cannot bypass safety .. NOT COVERED here — see below
 *   PA12 original `Your turn` witness GREEN .. red-a witness (same run)
 *   PA13 legitimate user-input handoff ....... T09 (here)
 *   PA14 completion authority conserved ...... T10 (here)
 *   PA15 task-header state reflects dispos. .. T14 (here)
 *
 * COVERAGE LIMITS (asserted-vs-claimed, CORRECTION-01)
 * ---------------------------------------------------
 * The rows above describe what each case ACTUALLY asserts. Three former
 * claims are withdrawn because no assertion in this file (or in the red-b
 * witness) supports them:
 *
 *   - TWO-JOB ORDERING is NOT covered. T04 exercises REPEATED terminal
 *     settlement of a SINGLE deferral through a single-owner predicate; it
 *     does not drive two distinct jobs and does not assert an ordering
 *     between two job settlements.
 *   - DROPPED-PUBLICATION coverage is NOT claimed. T05 asserts that a
 *     deferral SURVIVES a re-evaluation that still sees a running owner; it
 *     does not drop an intermediate `running` publication.
 *   - WAITING-CLOCK qualification is NOT claimed. T14 asserts the
 *     `taskHeaderPhaseLabel` projection of the authoritative phase only; it
 *     does not observe any clock, timer or elapsed-time qualification.
 *
 * Additionally, PA11 (a MANUAL resume bypassing containment safety) is NOT
 * covered by the red-b witness: the red-b cases assert the phase-write
 * outcome of the containment-failure writer, not the behaviour of an
 * operator-initiated manual resume. PA11 is therefore recorded as
 * NOT COVERED in this suite rather than delegated to a suite that does not
 * witness it.
 *
 * REAL PRODUCTION CODE UNDER TEST
 *   - `SdkSessionEventCoordinator` (the phase authority),
 *   - `TurnStateTracker` (the canonical turn-phase store),
 *   - the REAL translator (`translateSessionEvent`),
 *   - the REAL shared header-label authority (`taskHeaderPhaseLabel`).
 * The phase is committed by production code; this file only OBSERVES it.
 */

import type { TurnPhase } from "@shared/ExtensionMessage"
import { taskHeaderPhaseLabel } from "@shared/task-header-state-label"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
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

const ACTIVE_SESSION_ID = "matrix-session"
const ACTIVE_TASK_ID = "matrix-task"

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly currentPhase: () => TurnPhase
	/** Advance the epoch, simulating a NEWER turn (stale-settlement fence). */
	readonly bumpEpoch: () => void
}

interface HarnessOptions {
	/** The pending-prompt authority. `undefined` = authority UNAVAILABLE. */
	readonly pendingPrompt?: { available: boolean; count: number }
	/** Whether the session still owns a RUNNING background command. */
	readonly ownerStillRunning?: () => boolean
}

function makeHarness(opts: HarnessOptions = {}): Harness {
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
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
		hasRunningBackgroundJobForOwner: opts.ownerStillRunning ?? (() => false),
		getPendingPromptCount: () => opts.pendingPrompt ?? { available: true, count: 0 },
		getActiveNotifyCount: () => 0,
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		phaseWrites: () => [...phaseWrites],
		currentPhase: () => tracker.currentPhase,
		bumpEpoch: () => {
			translatorState.getMinter().bumpEpoch()
		},
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>) =>
	({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	}) as never

/** Emit the REAL turn-termination event. */
async function emitDone(h: Harness, reason: "completed" | "aborted" | "error"): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(ACTIVE_SESSION_ID, { type: "done", reason, text: "", iterations: 1 }))
}

/**
 * Emit a REAL completion-tool terminal response. The production translator
 * observes the completion tool and records the completion authority
 * (`attemptCompletionSeen` + `terminalResponseCommittedThisTurn`).
 */
async function emitCommittedCompletion(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent(ACTIVE_SESSION_ID, {
			type: "content_start",
			contentType: "tool",
			toolName: "attempt_completion",
			toolCallId: "matrix-completion",
			input: { result: "done" },
		}),
	)
	await h.coordinator.handleSessionEvent(
		agentEvent(ACTIVE_SESSION_ID, {
			type: "content_end",
			contentType: "tool",
			toolName: "attempt_completion",
			toolCallId: "matrix-completion",
			output: "done",
		}),
	)
}

describe("ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / W5+A7 matrix", () => {
	// T01 / PA12 — INCIDENT REPRODUCTION.
	it("T01: an interrupted autonomous run is NEVER stranded in awaiting_followup", async () => {
		const h = makeHarness()
		await emitDone(h, "aborted")
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(h.currentPhase()).toBe("resumable")
	})

	// T02 — JOB SETTLES BEFORE TURN TERMINATION.
	it("T02: a job that settled BEFORE the turn termination yields a truthful stopped phase exactly once", async () => {
		const h = makeHarness({ ownerStillRunning: () => false })
		await emitDone(h, "aborted")
		const writes = h.phaseWrites()
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(writes.length).toBe(1)
		expect(writes[0].writerId).toBe("session-event-turn-complete-interrupted-resumable")
	})

	// T03 / T11 / PA03 — JOB SETTLES AFTER TURN TERMINATION.
	it("T03: an interrupted run whose owned job settles AFTER termination keeps a truthful stopped phase", async () => {
		let running = true
		const h = makeHarness({ ownerStillRunning: () => running })
		await emitDone(h, "aborted")
		// The handoff is DEFERRED while the owned job is alive: no phase is
		// committed yet, so the run is NOT handed to the operator.
		expect(h.phaseWrites()).toHaveLength(0)
		running = false
		h.coordinator.reevaluateDeferredContinuation()
		const writes = h.phaseWrites()
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(writes.length).toBe(1)
		expect(writes[0].phase).toBe("resumable")
		expect(writes[0].writerId).toBe("session-event-turn-complete-interrupted-resumable")
	})

	// T04 / PA08 — TWO JOBS SETTLE IN REVERSE ORDER / DUPLICATE TERMINAL EVENT.
	it("T04: repeated terminal settlement does NOT duplicate the continuation", async () => {
		let running = true
		const h = makeHarness({ ownerStillRunning: () => running })
		await emitDone(h, "aborted")
		running = false
		h.coordinator.reevaluateDeferredContinuation()
		// A SECOND terminal settlement for the same deferral must not commit
		// a second phase.
		h.coordinator.reevaluateDeferredContinuation()
		const writes = h.phaseWrites()
		expect(writes.length).toBe(1)
		expect(writes[0].phase).toBe("resumable")
	})

	// T05 — DROPPED INTERMEDIATE RUNNING PUBLICATION.
	it("T05: the deferred continuation survives a re-evaluation that still sees a running owner, and settles exactly once", async () => {
		let running = true
		const h = makeHarness({ ownerStillRunning: () => running })
		await emitDone(h, "aborted")
		// A re-evaluation while the owner is still running must PRESERVE the
		// deferral (no phase, no loss of the obligation).
		h.coordinator.reevaluateDeferredContinuation()
		expect(h.phaseWrites()).toHaveLength(0)
		// The authoritative settlement releases it exactly once.
		running = false
		h.coordinator.reevaluateDeferredContinuation()
		expect(h.phaseWrites().length).toBe(1)
		expect(h.phaseWrites()[0].phase).toBe("resumable")
	})

	// T06 / PA08 — DUPLICATE TERMINAL EVENT.
	it("T06: a duplicate terminal event does not duplicate the continuation", async () => {
		let running = true
		const h = makeHarness({ ownerStillRunning: () => running })
		await emitDone(h, "aborted")
		running = false
		h.coordinator.reevaluateDeferredContinuation()
		h.coordinator.reevaluateDeferredContinuation()
		h.coordinator.reevaluateDeferredContinuation()
		expect(h.phaseWrites().length).toBe(1)
	})

	// T07 / PA09 — STALE EPOCH SETTLEMENT.
	it("T07: a settlement from a STALE epoch cannot mutate the current task", async () => {
		let running = true
		const h = makeHarness({ ownerStillRunning: () => running })
		await emitDone(h, "aborted")
		// A NEWER turn supersedes the deferral.
		h.bumpEpoch()
		running = false
		h.coordinator.reevaluateDeferredContinuation()
		// The stale settlement must NOT commit any phase.
		expect(h.phaseWrites()).toHaveLength(0)
	})

	// T08 / PA02 — EXPLICIT OPERATOR CANCELLATION.
	it("T08: an explicit operator cancellation is never clobbered and never auto-resumes", async () => {
		const h = makeHarness()
		// The production cancel path commits `resumable` through
		// `controller-cancel-task` BEFORE the abort is awaited.
		h.tracker.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task" as never })
		await emitDone(h, "aborted")
		// The straggler guard SUPPRESSES the write entirely: the cancel's
		// phase AND its writer identity are preserved.
		expect(h.phaseWrites()).toHaveLength(0)
		expect(h.currentPhase()).toBe("resumable")
		expect(h.tracker.currentWriterId).toBe("controller-cancel-task")
	})

	// T09 / PA13 — GENUINE USER QUESTION / USER-OWNED YIELD.
	it("T09: a genuine user-owned yield still hands the turn to the operator", async () => {
		const h = makeHarness()
		await emitDone(h, "completed")
		const writes = h.phaseWrites()
		expect(writes.filter((w) => w.phase === "awaiting_followup").length).toBe(1)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// The header projection of that phase is the user-owned "Your turn".
		expect(taskHeaderPhaseLabel(h.currentPhase())).toBe("Your turn")
	})

	// T10 / PA14 — GENUINE TASK COMPLETION.
	it("T10: a genuine completion attempt is never overridden by the interruption verdict", async () => {
		const h = makeHarness()
		// The REAL translator observes the completion tool and records the
		// completion authority.
		await emitCommittedCompletion(h)
		await emitDone(h, "aborted")
		const writes = h.phaseWrites()
		// The completion authority is conserved: the interruption verdict
		// must NOT commit the interrupted-stop phase over it, and no
		// user-owned handoff is fabricated.
		expect(writes.filter((w) => w.writerId === "session-event-turn-complete-interrupted-resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	// T11 / PA03 — INTERNAL RESUMABLE ABORT.
	it("T11: an internal resumable abort exposes a truthful stopped state", async () => {
		const h = makeHarness()
		await emitDone(h, "aborted")
		expect(h.currentPhase()).toBe("resumable")
		// The stopped state is ACTIONABLE and is NOT advertised as the
		// user-owned "Your turn".
		expect(taskHeaderPhaseLabel(h.currentPhase())).not.toBe("Your turn")
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	// T12 — NON-RESUMABLE RUNTIME FAILURE.
	it("T12: a non-resumable runtime failure surfaces the truthful failure state", async () => {
		const h = makeHarness()
		await emitDone(h, "error")
		const writes = h.phaseWrites()
		expect(writes.filter((w) => w.phase === "error").length).toBe(1)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	// T13 — MISSING OWNERSHIP EVIDENCE (FAIL CLOSED).
	it("T13: missing ownership evidence fails closed - the run is never handed to the operator", async () => {
		// The pending-prompt authority is UNAVAILABLE: outstanding autonomous
		// work cannot be ruled out, so the coordinator DEFERS instead of
		// committing a handoff.
		const h = makeHarness({ pendingPrompt: { available: false, count: 0 } })
		await emitDone(h, "completed")
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	// T14 / PA15 — HEADER PROJECTION CONSISTENCY.
	it("T14: the task-header projection is consistent with the authoritative phase", async () => {
		const interrupted = makeHarness()
		await emitDone(interrupted, "aborted")
		const yielded = makeHarness()
		await emitDone(yielded, "completed")
		// The two dispositions are DISTINCT in the operator-visible
		// projection: a stopped run is NOT advertised as "Your turn".
		expect(taskHeaderPhaseLabel(interrupted.currentPhase())).toBe("Paused")
		expect(taskHeaderPhaseLabel(yielded.currentPhase())).toBe("Your turn")
		expect(taskHeaderPhaseLabel(interrupted.currentPhase())).not.toBe(taskHeaderPhaseLabel(yielded.currentPhase()))
	})

	// PA01 — ORDINARY OPERATOR PAUSE REMAINS FUNCTIONAL.
	it("PA01: an ordinary operator pause remains functional and resumable", async () => {
		const h = makeHarness()
		// The operator pauses: the host commits `resumable`.
		h.tracker.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task" as never })
		expect(taskHeaderPhaseLabel(h.currentPhase())).toBe("Paused")
		// The operator then responds: the queued prompt commits `streaming`.
		await h.coordinator.handleSessionEvent({
			type: "pending_prompt_submitted",
			payload: {
				sessionId: ACTIVE_SESSION_ID,
				id: "matrix-prompt",
				prompt: "continue",
				delivery: "queue",
				attachmentCount: 0,
			},
		} as never)
		expect(h.currentPhase()).toBe("streaming")
	})

	// PA12 — THE ORIGINAL "Your turn" WITNESS CONTRACT STILL HOLDS.
	it("PA12: the original Your turn witness contract still holds for a genuine yield", async () => {
		const h = makeHarness()
		await emitDone(h, "completed")
		const writes = h.phaseWrites()
		expect(writes.length).toBe(1)
		expect(writes[0].phase).toBe("awaiting_followup")
		expect(writes[0].writerId).toBe("session-event-turn-complete-resumable-straggler-preserve")
	})
})
