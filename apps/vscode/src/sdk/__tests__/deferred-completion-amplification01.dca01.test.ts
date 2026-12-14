/**
 * ACT-CLINEMM-DEFERRED-COMPLETION-AMPLIFICATION-01 (DCA-01) — W2/W5 WITNESS.
 *
 * THE QUESTION THIS WITNESS ANSWERS
 * ---------------------------------
 * The live incident (`manual-incident-mxn59g51-1-n00hg9`, task
 * `1797244735698_iehu9`, epoch 2, build `4.1.26-fddffb522`) recorded TWO
 * background terminal wakes, THREE completion proposals and ONE terminal
 * commitment. The ACT's load-bearing RED is:
 *
 *   "A model continuation occurs even though its triggering obligation could be
 *    authoritatively settled without that model continuation."
 *
 * This witness measures the INCIDENT-SHAPED composition on the current subject
 * and separates the two classes the ACT requires to be distinguished:
 *
 *   (1) a result whose canonical observation was ALREADY committed before the
 *       wake (the redundant class — must NOT cost a model continuation), and
 *   (2) a result that is genuinely UNOBSERVED (the required class — the
 *       observation obligation MUST be preserved, so exactly one notification
 *       per distinct result is legitimate).
 *
 * PRODUCTION BOUNDARIES EXERCISED (no test-only completion engine):
 *
 *   1. REAL `BackgroundNotifyCoordinator` — marker admission (`registerMarker`),
 *      the authoritative terminal publication (`consumeTerminal`), the wake
 *      dispatch seam (`enqueueTerminalWake`), the canonical observation
 *      settlement seam (`consumeTerminalReceipt` → the parked-obligation
 *      settlement path), and the owner-scoped accounting probes the completion
 *      barrier itself reads.
 *   2. REAL `SdkSessionEventCoordinator` — the BCB deferred-completion-barrier
 *      predicate (`reevaluateDeferredCompletionBarrier`) including the held
 *      obligation conjunct, the Elm completion-authority consult seam, and the
 *      deferred C10 commit path.
 *   3. REAL `CommandJobManager` — real child processes, real terminal states.
 *   4. REAL `TurnStateTracker` / `MessageTranslatorState` / `translateSessionEvent`.
 *
 * The ONLY replaced boundaries are the model transport (there is none: a "model
 * request" is counted at the host's own continuation/wake admission seam) and
 * the Elm completion-authority verdict provider (`legacyHarnessElmProvider`, the
 * documented harness provider reused from the incumbent H03 suite).
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM.
 */

import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

const SESSION_ID = "sess-dca01"
const TASK_ID = "task-dca01"
const FOREIGN_SESSION_ID = "sess-dca01-foreign"
const FOREIGN_TASK_ID = "task-dca01-foreign"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * The independent cardinalities the ACT requires to be measured SEPARATELY.
 * None of them is substituted for another.
 */
interface Cardinalities {
	/** Terminal publications admitted by the notification authority. */
	backgroundTerminalEvents: number
	/** Notification wake requests issued to the continuation admission seam. */
	wakeRequests: number
	/** Continuation requests issued by the BCB (a distinct seam). */
	continuationRequests: number
	/** Terminal completion commits (C10). */
	terminalCommits: number
}

interface Dca01Harness {
	coordinator: SdkSessionEventCoordinator
	notifyCoordinator: BackgroundNotifyCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	manager: CommandJobManager
	cardinalities: Cardinalities
	/** Held observation obligations the completion barrier can see for the owner. */
	heldObligations: () => number
	/** The wake prompt jobIds in dispatch order. */
	wakeJobIds: string[]
	dispose: () => void
}

function makeHarness(options: { coalesce?: boolean; delivery?: "delivered" | "rejected" } = {}): Dca01Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const cardinalities: Cardinalities = {
		backgroundTerminalEvents: 0,
		wakeRequests: 0,
		continuationRequests: 0,
		terminalCommits: 0,
	}
	const wakeJobIds: string[] = []
	const manager = new CommandJobManager()
	const delivery = options.delivery ?? "delivered"

	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		// THE PRODUCTION CONTINUATION ADMISSION SEAM. One call here is exactly
		// one model continuation the host would start for one terminal result.
		// The ACK is the transport's proof the fact REACHED the owner, so the
		// `delivery` variable is the observation-outcome variable under test.
		enqueueTerminalWake: async ({ jobId }) => {
			cardinalities.wakeRequests += 1
			// The production wake seam receives an OPTIONAL job id. A request
			// without one is still a request (it is counted above), but it has
			// no dispatch identity to record.
			if (jobId !== undefined) {
				wakeJobIds.push(jobId)
			}
			return { kind: delivery }
		},
		// No queued wake can be retracted in this composition (there is no host
		// pending-prompt queue to delete from), which is the HONEST shape of the
		// incident: the wake had already landed in the model-facing queue.
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => Date.now(),
		coalesceCommittedCanonicalObservations: options.coalesce === true,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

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
		setTurnPhase: ((phase, anchorTs, writerId) => {
			if (phase === "completed") {
				cardinalities.terminalCommits += 1
			}
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		hasRunningBackgroundJobForOwner: () => false,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: (sessionId: string | undefined, taskId: string | undefined) =>
			notifyCoordinator.activeNotifyCountForOwner(sessionId ?? SESSION_ID, taskId ?? TASK_ID),
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDelivered: (jobId: string) => notifyCoordinator.wasWakeDelivered(jobId),
		isWakeAuthoritySettled: (jobId: string) => notifyCoordinator.isWakeAuthoritySettled(jobId),
		// THE INCUMBENT held-obligation conjunct sources: the SAME
		// `BackgroundNotifyCoordinator` providers the live `SdkController` wires.
		getUnconsumedOwnedTerminalResultCount: (sessionId: string | undefined) =>
			notifyCoordinator.unconsumedTerminalCountForOwner(sessionId ?? SESSION_ID, TASK_ID),
		getUnconsumedOwnedTerminalJobIds: (sessionId: string, taskId: string | undefined) =>
			notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId ?? TASK_ID),
		// The BCB's bounded continuation admission is counted SEPARATELY from the
		// per-result wake admission so the two cardinalities cannot be conflated.
		enqueueCompletionContinuation: async () => {
			cardinalities.continuationRequests += 1
			return { kind: "delivered" as const, continuationSessionEpoch: "epoch-1", heldJobIds: [] } as never
		},
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		notifyCoordinator,
		tracker,
		translatorState,
		manager,
		cardinalities,
		heldObligations: () => notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
		wakeJobIds,
		dispose: () => {
			notifyCoordinator.dispose?.()
			manager.dispose?.()
		},
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

/** Drive the REAL completion boundary (a completion proposal → `done`). */
async function proposeCompletion(h: Dca01Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, {
			type: "done",
			reason: "completed",
			text: "Task completed.",
			iterations: 1,
		}),
	)
}

/**
 * Launch a REAL background command, register its notify marker through the
 * production admission seam, and publish its authoritative terminal state
 * through `consumeTerminal` (Path A).
 *
 * `stdout` is parameterizable so the "distinct results with identical text"
 * control can be expressed with two DIFFERENT jobs whose text is byte-identical.
 */
async function terminalJob(h: Dca01Harness, input: { stdout: string }): Promise<{ jobId: string }> {
	const start = await h.manager.start({
		command: `printf '${input.stdout}\\n'`,
		cwd: process.cwd(),
		waitBudgetMs: 20,
		executionDeadlineMs: 60_000,
	})
	const jobId = start.jobId
	h.notifyCoordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	const awaited = await h.manager.awaitTerminal({ jobId })
	expect(awaited.ok).toBe(true)
	if (!awaited.ok) throw new Error("terminal await failed")
	const snapshot = awaited.snapshot
	h.cardinalities.backgroundTerminalEvents += 1
	await h.notifyCoordinator.consumeTerminal({
		jobId,
		terminalState: snapshot.state,
		exitCode: snapshot.exitCode,
		reason: snapshot.signal,
		isContainmentFailed: snapshot.state === "containment_failed",
		outputTail: snapshot.stdout?.slice(-1024),
	})
	// Let the production wake ack resolve (it is a promise).
	await new Promise((resolve) => setTimeout(resolve, 0))
	return { jobId }
}

describe("ACT-CLINEMM-DEFERRED-COMPLETION-AMPLIFICATION-01 (DCA-01) — deferred-completion amplification", () => {
	/**
	 * A04 — NO BACKGROUND JOBS.
	 *
	 * With zero held observations the incumbent completion is conserved: the
	 * proposal commits exactly once and NOTHING is admitted as a model request.
	 */
	it("DCA01-A04: no background jobs -> the incumbent completion is conserved with zero model requests", async () => {
		const h = makeHarness()
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })
			expect(h.heldObligations()).toBe(0)

			await proposeCompletion(h)

			expect(h.cardinalities.wakeRequests).toBe(0)
			expect(h.cardinalities.continuationRequests).toBe(0)
			expect(h.cardinalities.terminalCommits).toBe(1)
			expect(h.tracker.currentPhase).toBe("completed")
		} finally {
			h.dispose()
		}
	})

	/**
	 * A07 / A08 / A27 — THE REQUIRED (CONSERVATIVE) CLASS, MEASURED.
	 *
	 * TWO distinct terminal results whose delivery does NOT reach the owner
	 * (`rejected`). The incumbent authority must NOT fabricate an observation:
	 * neither result becomes "delivered", and BOTH terminal facts stay
	 * resolvable through the canonical observation authority — i.e. the
	 * observation obligation is PRESERVED, not silently discarded.
	 */
	it("DCA01-A07/A08: two undelivered terminal results preserve BOTH observation obligations (nothing fabricated, nothing lost)", async () => {
		const h = makeHarness({ delivery: "rejected" })
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

			const j1 = await terminalJob(h, { stdout: "DCA01_J1" })
			const j2 = await terminalJob(h, { stdout: "DCA01_J2" })

			expect(j1.jobId).not.toBe(j2.jobId)
			expect(h.cardinalities.backgroundTerminalEvents).toBe(2)

			// NO OBSERVATION IS FABRICATED: the failed transport is reported as a
			// failed wake authority, never as a delivered one.
			for (const jobId of [j1.jobId, j2.jobId]) {
				expect(h.notifyCoordinator.wasWakeDispatchFailed(jobId)).toBe(true)
				expect(h.notifyCoordinator.wasWakeDelivered(jobId)).toBe(false)
			}

			// NOTHING IS LOST: each retained terminal fact is still resolvable
			// through the SAME canonical observation authority the tool uses.
			const settled1 = h.notifyCoordinator.consumeTerminalReceipt({
				jobId: j1.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			})
			const settled2 = h.notifyCoordinator.consumeTerminalReceipt({
				jobId: j2.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			})
			expect(settled1.kind).toBe("resolved")
			expect(settled2.kind).toBe("resolved")
			// REQUIRED_OBSERVATIONS_LOST = 0.
			expect(h.heldObligations()).toBe(0)
		} finally {
			h.dispose()
		}
	})

	/**
	 * A02 / A06 / A09 — ZERO UNNECESSARY RE-ENTRY.
	 *
	 * TWO already-delivered terminal results. The acknowledged delivery IS the
	 * canonical observation settlement (the incumbent authority's own contract),
	 * so the held-obligation conjunct is already satisfied when the completion is
	 * proposed. The completion then commits EXACTLY ONCE with ZERO further
	 * notification and ZERO further continuation requests.
	 *
	 * THE W5.1 PRIMARY GREEN CARDINALITY CONTRACT:
	 *   ADDITIONAL_MODEL_REQUESTS_AFTER_COMPLETION_PROPOSAL=0
	 *   TERMINAL_COMMITS=1, REQUIRED_OBSERVATIONS_LOST=0
	 */
	it("DCA01-A02/A06/A09: two already-observed terminal results -> zero further model requests, ONE commit", async () => {
		const h = makeHarness()
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

			const j1 = await terminalJob(h, { stdout: "DCA01_J1" })
			const j2 = await terminalJob(h, { stdout: "DCA01_J2" })

			// One notification per DISTINCT result (never collapsed) ...
			expect(h.cardinalities.backgroundTerminalEvents).toBe(2)
			expect(h.cardinalities.wakeRequests).toBe(2)
			expect(h.wakeJobIds.sort()).toEqual([j1.jobId, j2.jobId].sort())
			// ... and each acknowledged delivery settled its own obligation.
			expect(h.heldObligations()).toBe(0)

			const wakesBefore = h.cardinalities.wakeRequests
			const continuationsBefore = h.cardinalities.continuationRequests

			await proposeCompletion(h)

			// THE PRIMARY GREEN: no post-proposal model work at all.
			expect(h.cardinalities.wakeRequests - wakesBefore).toBe(0)
			expect(h.cardinalities.continuationRequests - continuationsBefore).toBe(0)
			expect(h.cardinalities.terminalCommits).toBe(1)
			expect(h.tracker.currentPhase).toBe("completed")
		} finally {
			h.dispose()
		}
	})

	/**
	 * A15 — NO FALSE DEDUPLICATION.
	 *
	 * Two DISTINCT jobs whose terminal text is byte-identical. Identity is the
	 * jobId (the incumbent authority's own identity), never the prompt text, so
	 * BOTH observations survive even with the coalescence lever enabled.
	 */
	it("DCA01-A15: distinct jobs with identical terminal text are never collapsed into one observation", async () => {
		const h = makeHarness({ coalesce: true })
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

			const j1 = await terminalJob(h, { stdout: "DCA01_IDENTICAL" })
			const j2 = await terminalJob(h, { stdout: "DCA01_IDENTICAL" })

			expect(j1.jobId).not.toBe(j2.jobId)
			expect(h.cardinalities.backgroundTerminalEvents).toBe(2)
			// TWO distinct notification requests: identity is the jobId, never the
			// prompt text, so identical output can never collapse the two facts.
			expect(h.cardinalities.wakeRequests).toBe(2)
			expect(h.wakeJobIds.sort()).toEqual([j1.jobId, j2.jobId].sort())
			expect(h.heldObligations()).toBe(0)
		} finally {
			h.dispose()
		}
	})

	/**
	 * A16 — NO CROSS-LIFECYCLE AUTHORITY.
	 *
	 * A foreign owner cannot settle this owner's observation obligation: the
	 * incumbent owner-conservation guard answers `not_owned`, and the owner's
	 * OWN settlement still succeeds afterwards (the guard is isolation, not a
	 * denial of the real owner).
	 */
	it("DCA01-A16: a foreign owner cannot settle this owner's observation obligation", async () => {
		const h = makeHarness({ delivery: "rejected" })
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

			const j1 = await terminalJob(h, { stdout: "DCA01_J1" })

			const foreign = h.notifyCoordinator.settleTerminalObservation({
				jobId: j1.jobId,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			})
			expect(foreign.kind).toBe("not_owned")

			// The foreign attempt changed nothing: the REAL owner's canonical
			// observation path still resolves the retained terminal fact.
			const ownerSettled = h.notifyCoordinator.consumeTerminalReceipt({
				jobId: j1.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			})
			expect(ownerSettled.kind).toBe("resolved")
		} finally {
			h.dispose()
		}
	})

	/**
	 * A14 — DUPLICATE TERMINAL EVENT.
	 *
	 * A SECOND authoritative terminal publication for the SAME jobId finds the
	 * notification marker already consumed (`no_marker`): no second logical
	 * observation and no second notification request.
	 */
	it("DCA01-A14: a duplicate terminal publication creates no second observation and no second request", async () => {
		const h = makeHarness()
		try {
			h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

			const j1 = await terminalJob(h, { stdout: "DCA01_J1" })
			const wakesAfterFirst = h.cardinalities.wakeRequests
			const heldAfterFirst = h.heldObligations()

			const duplicate = await h.notifyCoordinator.consumeTerminal({
				jobId: j1.jobId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
			await new Promise((resolve) => setTimeout(resolve, 0))

			expect(duplicate.kind).toBe("no_marker")
			expect(h.cardinalities.wakeRequests).toBe(wakesAfterFirst)
			expect(h.heldObligations()).toBe(heldAfterFirst)
		} finally {
			h.dispose()
		}
	})
})
