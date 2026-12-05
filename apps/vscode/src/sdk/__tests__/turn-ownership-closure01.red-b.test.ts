/**
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / A3 RED-B
 * UNINTENDED RESUMABLE STOP — the containment-failure branch.
 *
 * THE INCIDENT (immutable anchor, Amendment A / A0)
 *
 *   incident : manual-incident-mxa64du6-1-ia321v
 *   task     : 1796458112465_073f6   (epoch 2)
 *   run      : run_szvFjF6a
 *   job      : cmd_mxa5ugu5b3eaqfj0  (manager M2)
 *
 *   runtime_abort_requests      : 08:41:08.593Z, 08:41:38.602Z
 *   containment_failure         : classified 08:44:00.712Z
 *   containment_terminal_state  : published 08:44:00.717Z
 *   committed_transition        : streaming -> resumable   (sequence 32872)
 *   writer                     : session-event-turn-complete-containment-failed-resumable
 *
 * THE CONTRACT UNDER TEST (ACT A3, "RED-B: Unintended resumable stop")
 *
 *   Given:
 *     - a nonterminal autonomous task,
 *     - an INTERNAL INTERRUPTION (`done` with reason "aborted") — not a
 *       genuine operator pause and not an explicit cancellation,
 *     - an OUTSTANDING asynchronous command whose process-group
 *       containment FAILS,
 *     - no genuine operator pause,
 *
 *   Then:
 *     the task retains a bounded recovery obligation, OR terminates in an
 *     EXPLICIT CLASSIFIED FAILURE that accurately represents the safety
 *     boundary. It must NOT silently conflate an internal failure with an
 *     intentional operator pause.
 *
 * WHAT THIS WITNESS ESTABLISHES
 *
 *   RED-B-01  The containment-failure branch is reached and commits the
 *              TRUTHFUL stopped phase `resumable` through the REAL
 *              containment-failure writer. It must NEVER commit the
 *              user-owned `awaiting_followup`.
 *   RED-B-02  The committed WRITER IDENTITY distinguishes the
 *              containment-blocked stop from an intentional operator pause
 *              (`controller-cancel-task`). This is the "must not silently
 *              conflate" clause, asserted at the host authority that owns
 *              the phase.
 *   RED-B-03  CONTAINMENT TAKES PRECEDENCE OVER THE INTERRUPTION
 *              CLASSIFICATION: the containment-failure writer wins over
 *              the interrupted-run writer. This is the interaction the
 *              TOC01 repair introduced at the deferred-release boundary,
 *              pinned here so a future change cannot let a containment
 *              failure be masked by the interruption verdict.
 *   RED-B-04  The safety stop is RETAINED: the containment-failure writer
 *              commits EXACTLY ONE phase write and no further phase
 *              follows (no `completed`, no `awaiting_followup`). Per ACT
 *              A3, a legitimate containment safety stop is NOT a defect
 *              merely because execution does not resume, so this is
 *              asserted as REQUIRED behaviour.
 *
 *              PRECISION (CORRECTION-01): this case asserts the PHASE-WRITE
 *              OUTCOME of the containment-failure writer. It does NOT
 *              observe a resume/continuation DISPATCH channel, so it does
 *              NOT witness "no automatic resume is dispatched" as a dispatch
 *              count. It also does NOT exercise an OPERATOR-INITIATED
 *              MANUAL RESUME, so it does NOT witness manual-resume
 *              containment safety (matrix row PA11 is NOT COVERED by this
 *              witness).
 *
 * REPRODUCTION CLASS: SYNTHETIC_REAL.
 *
 *   Real production code under test:
 *     - `CommandJobManager` (the lifecycle producer + active-map owner),
 *     - `SdkSessionEventCoordinator.reevaluateDeferredContinuation` (the
 *       REAL production re-drive boundary that
 *       `Controller.maybeReevaluateDeferredContinuation` invokes),
 *     - the REAL owner-scoped containment classifier,
 *     - `TurnStateTracker` (the canonical turn-phase store),
 *     - the REAL translator (`translateSessionEvent`).
 *
 *   The ONLY injected seam is the manager's synchronous PGID postcondition
 *   probe — the SAME seam (and the SAME precedent) the qualified PHCF01
 *   suite uses, so the fail-closed set can be driven deterministically
 *   without creating uncontrolled orphan processes. The `spawnFactory`
 *   seam installs a fake supervisor for the same reason.
 *
 *   This witness is a CONTRACT witness: it asserts the required contract,
 *   so it FAILS if the contract is violated and PASSES when it holds. If
 *   it passes against the production tree, the hypothesis is
 *   `NOT_REPRODUCED` and the safety stop is retained (ACT A3).
 */
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager, type StartCommandJobResult } from "../command-job-manager"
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

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	// The experimental Seatbelt sandbox is unavailable in this substrate.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const ACTIVE_SESSION_ID = "1796458112465_073f6"
const ACTIVE_TASK_ID = "1796458112465_073f6"

let supervisorPid = 300000

/** A fake supervisor so the fail-closed containment set is deterministic. */
function fakeSupervisor(): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = pid
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	})
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly manager: CommandJobManager
	/** Every phase write observed through the canonical writer, in order. */
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly currentPhase: () => string
	readonly currentWriterId: () => string
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []

	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: () => fakeSupervisor(),
		// SYNTHETIC_REAL: the ONLY injected verdict seam (PHCF01
		// precedent). The manager's OWN finalize() state machine, the
		// active-map mutation and the terminal-transition payload are all
		// REAL production code.
		terminalPostconditionProbe: () => "alive",
	})

	// The production mirror of `Controller.backgroundCommandJobStates`
	// (a controller-level, session-LESS per-job terminal projection).
	const jobProjection = new Map<string, string>()
	// The production mirror of `Controller.backgroundCommandJobOwners`.
	const jobOwners = new Map<string, string | undefined>()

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
		hasRunningBackgroundJobForOwner: (id: string | undefined) => manager.hasRunningBackgroundJobForOwner(id),
		getBackgroundCommandJobStates: () => Object.fromEntries(jobProjection),
		getBackgroundCommandJobOwners: () => Object.fromEntries(jobOwners),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		manager,
		phaseWrites: () => [...phaseWrites],
		currentPhase: () => tracker.currentPhase,
		currentWriterId: () => tracker.currentWriterId,
	}
}

/**
 * Start the outstanding asynchronous command through the REAL manager,
 * owned by the active session (the production owner stamp).
 */
async function startOwnedBackgroundJob(h: Harness): Promise<StartCommandJobResult> {
	const start = await h.manager.start(
		{
			command: "sleep 120",
			cwd: process.cwd(),
			shell: "/bin/sh",
			env: { SHELL: "/bin/sh" },
			waitBudgetMs: 10,
			executionDeadlineMs: 60_000,
			maxOutputChars: 4096,
		},
		{ sessionId: ACTIVE_SESSION_ID, agentId: "test-agent", iteration: 1 },
	)
	if (start.state !== "running") {
		throw new Error(`expected state=running, got state=${start.state}`)
	}
	return start
}

/** Emit the REAL interrupted turn (`done` with reason "aborted"). */
async function emitInterruptedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: ACTIVE_SESSION_ID,
			event: { type: "done", reason: "aborted", text: "interrupted.", iterations: 1 } as never,
		},
	} as never)
}

/**
 * Install the production mirror of the host's per-job terminal projection
 * and drive the REAL production re-drive boundary.
 */
function settleWithContainmentFailure(h: Harness, jobId: string): void {
	const scoped = h.coordinator as unknown as { options: Record<string, unknown> }
	scoped.options.getBackgroundCommandJobStates = () => ({ [jobId]: "containment_failed" })
	scoped.options.getBackgroundCommandJobOwners = () => ({ [jobId]: ACTIVE_SESSION_ID })
	h.coordinator.reevaluateDeferredContinuation()
}

describe("ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / A3 RED-B", () => {
	it("RED-B-01: a containment failure on an owned outstanding command publishes the truthful resumable stop, never awaiting_followup", async () => {
		const h = makeHarness()
		try {
			const start = await startOwnedBackgroundJob(h)

			// The internal interruption: the runtime aborts the turn while the
			// owned asynchronous command is STILL RUNNING. The done-handler
			// therefore DEFERS the handoff and registers the bounded
			// deferred-continuation marker.
			await emitInterruptedTurnDone(h)
			// No handoff yet, and no false user-owned phase.
			expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)

			// The owned command reaches terminal settlement with a FAILED
			// process-group containment. The REAL manager classifies it as
			// `containment_failed` and publishes that exact terminal reason.
			await h.manager.cancel({ jobId: start.jobId })
			const transition = await start.terminalPromise
			expect(transition.terminalState).toBe("containment_failed")

			await settleWithContainmentFailure(h, start.jobId)

			// RED-B-01: the containment-failure writer commits the truthful
			// stopped phase. The user-owned handoff is NEVER committed.
			const containmentWrites = h
				.phaseWrites()
				.filter((w) => w.writerId === "session-event-turn-complete-containment-failed-resumable")
			expect(containmentWrites.length).toBe(1)
			expect(containmentWrites[0].phase).toBe("resumable")
			expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
			expect(h.currentPhase()).toBe("resumable")
		} finally {
			await h.manager.dispose()
		}
	})

	it("RED-B-02: the committed writer identity distinguishes the containment-blocked stop from an intentional operator pause", async () => {
		const h = makeHarness()
		try {
			const start = await startOwnedBackgroundJob(h)
			await emitInterruptedTurnDone(h)
			await h.manager.cancel({ jobId: start.jobId })
			const transition = await start.terminalPromise
			expect(transition.terminalState).toBe("containment_failed")

			await settleWithContainmentFailure(h, start.jobId)

			// The "must not silently conflate" clause: the committed writer
			// identity is the host authority's distinction between an
			// internal containment failure and an operator's intentional
			// pause. It MUST NOT be the cancel writer.
			expect(h.currentWriterId()).toBe("session-event-turn-complete-containment-failed-resumable")
			expect(h.currentWriterId()).not.toBe("controller-cancel-task")
		} finally {
			await h.manager.dispose()
		}
	})
	it("RED-B-03: containment failure takes precedence over the interruption classification at the deferred-release boundary", async () => {
		const h = makeHarness()
		try {
			const start = await startOwnedBackgroundJob(h)
			await emitInterruptedTurnDone(h)
			await h.manager.cancel({ jobId: start.jobId })
			const transition = await start.terminalPromise
			expect(transition.terminalState).toBe("containment_failed")

			settleWithContainmentFailure(h, start.jobId)

			// The containment-failure verdict is the STRICTLY STRONGER safety
			// statement, so it must WIN over the interruption classification. A
			// containment failure must never be masked by the interrupted-run
			// verdict.
			expect(
				h.phaseWrites().filter((w) => w.writerId === "session-event-turn-complete-interrupted-resumable"),
			).toHaveLength(0)
			expect(
				h.phaseWrites().filter((w) => w.writerId === "session-event-turn-complete-containment-failed-resumable"),
			).toHaveLength(1)
		} finally {
			await h.manager.dispose()
		}
	})

	it("RED-B-04: the containment safety stop is retained - exactly one phase write, no further phase", async () => {
		const h = makeHarness()
		try {
			const start = await startOwnedBackgroundJob(h)
			await emitInterruptedTurnDone(h)
			await h.manager.cancel({ jobId: start.jobId })
			const transition = await start.terminalPromise
			expect(transition.terminalState).toBe("containment_failed")

			settleWithContainmentFailure(h, start.jobId)

			// Per ACT A3, a legitimate containment safety stop is NOT a defect
			// merely because automatic execution does not resume. The stop is
			// RETAINED: exactly ONE phase is committed, and it is the
			// containment-failure verdict. No `completed` is fabricated and no
			// second, spurious phase follows.
			//
			// PRECISION (CORRECTION-01): this asserts the PHASE-WRITE OUTCOME
			// only. It does not observe a resume DISPATCH channel and it does
			// not exercise an operator-initiated MANUAL RESUME.
			const writes = h.phaseWrites()
			expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
			expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
			expect(writes.length).toBe(1)
			expect(writes[0].phase).toBe("resumable")
		} finally {
			await h.manager.dispose()
		}
	})
})
