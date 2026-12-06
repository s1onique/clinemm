/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04) — W1
 * CONNECTED EXECUTABLE WITNESS: TERMINAL AUTHORITY AND QUIESCENCE
 * CLOSURE.
 *
 * THE DEFECT THIS WITNESS CLOSES (W1).
 *
 * The OOA-01 / OOA-02 repair (commit `2a3567b51`) preserved the
 * containment-failure AUTHORITY: an outstanding observation obligation
 * whose terminal fact is irrecoverable is NOT released, and the
 * completion barrier keeps holding against an UNPROVEN containment
 * postcondition.
 *
 * But the TERMINATION of the run was still left to MODEL BEHAVIOR.
 * The host's typed blocked verdict (`reason: "observation_unavailable"`)
 * was published at the BCB re-registration site ONLY when the resumed
 * turn's tool registry LACKED `command_status`
 * (`sdk-session-event-coordinator.ts`, the `canObserveHeldResults ===
 * false` branch). When the model DOES have `command_status` — the
 * normal case — the host fell through to the `else` branch and
 * enqueued ANOTHER completion-continuation prompt instructing the model
 * to observe the held results. Those held results can NEVER be
 * observed: the job terminalized with postcondition `alive`, so it
 * never produced a `command_job_terminal_committed` event and will
 * never have a compact receipt. Every `command_status` for it returns
 * `observation_unavailable` FOREVER.
 *
 * So the pre-W1 run shape was: the model is told to observe a fact
 * that does not exist, observes it, is told again to observe it, and
 * the loop continues until the MODEL voluntarily stops. Each cycle is
 * an autonomous provider request against an unchanged, irrecoverable
 * condition. The host never transitioned to explicit failed/blocked
 * quiescence on its own authority.
 *
 * WHAT THIS WITNESS PROVES (the W1 conditions):
 *
 *   1. The job terminalizes with containment postcondition `alive`.
 *   2. The heavy registry backing is reclaimed (the manager's bounded
 *      FIFO evicts the terminal snapshot).
 *   3. The observation returns `observation_unavailable`.
 *   4. Completion is attempted (the model issues `submit_and_exit`).
 *   5. The host transitions to EXPLICIT failed/blocked quiescence.
 *
 * And the assertions:
 *   - Successful runtime completion is IMPOSSIBLE.
 *   - Unresolved containment evidence remains CONSERVED.
 *   - No execution quantum or terminal TWL state is improperly
 *     reopened.
 *   - No further autonomous provider request occurs against the
 *     unchanged irrecoverable condition (NO continuation prompt is
 *     enqueued).
 *   - Explicit operator recovery remains available.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED:
 *
 *   - A tool error, a coordinator count, or another prompt instructing
 *     the model to stop is NOT sufficient. This witness asserts the
 *     HOST's own typed blocked verdict and the ABSENCE of a
 *     continuation enqueue.
 *   - No claim that a job actually escaped containment.
 *   - No fabricated terminal classification and no fabricated success.
 *
 * NO PAID INFERENCE. Every witness drives the REAL production classes:
 * `CommandJobManager` (the registry that reclaims terminal backing),
 * `BackgroundNotifyCoordinator` (the owner of the outstanding
 * observation authority and of the job-specific terminal
 * dispositions), `createCommandStatusTool` (the production observation
 * tool) and `SdkSessionEventCoordinator` (the real host completion
 * barrier). Only the process supervisor and the postcondition probe are
 * injected. No model is invoked.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// The sandbox policy is resolved during the IMPORT GRAPH's module
// initialisation, so the break-glass opt-out must be installed BEFORE
// any imported module is evaluated. `vi.hoisted` runs first.
vi.hoisted(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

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
	vi.clearAllMocks()
})

let supervisorPid = 480000

function fakeSupervisor(): SupervisableShellProcess {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid: ++supervisorPid,
		pgid: ++supervisorPid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, pgidResolved: true, pgid: supervisorPid }
		},
		getCompletionDetails: () => undefined,
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		hasExited: () => false,
		readonly: { on: () => {}, off: () => {} },
		stdin: { write: () => true, end: () => true },
	}) as unknown as SupervisableShellProcess
}

interface MinimalLifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	jobState: string
	exitCode?: number | null
	signal?: string | null
	containmentFailed?: "pgid_unset" | "substrate_alive" | "substrate_eperm" | "substrate_unknown"
	pgid?: number
}

const SESSION_ID = "session-hce04-w1"
const TASK_ID = "task-hce04-w1"

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	sessionId: string
	taskId: string
}

/**
 * Build the REAL production pair: the REAL `CommandJobManager` (the
 * registry that reclaims terminal backing) and the REAL
 * `BackgroundNotifyCoordinator` (the owner of the outstanding
 * observation authority AND of the job-specific terminal
 * dispositions). No test-local copy of either accounting implementation.
 *
 * The lifecycle sink is the PRODUCTION free function
 * `recordTerminalReceiptFromLifecycle`, supplied through the manager's
 * constructor options (the manager captures the sink in a readonly
 * field at construction time).
 *
 * `postcondition` may be a single value (applied to every job) or a
 * SEQUENCE consumed in order (one entry per terminalization), so a
 * single harness can host a MIXED population: one job that terminalizes
 * with an UNPROVEN containment postcondition and another that
 * terminalizes CLEANLY.
 */
function buildHarness(options: {
	maxTerminalJobs: number
	postcondition: "gone" | "alive" | Array<"gone" | "alive">
}): Harness {
	const sessionId = SESSION_ID
	const taskId = TASK_ID
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
	// The per-job postcondition sequence. The DOCUMENTED production
	// probe seam is invoked ONCE per terminalization, so a consuming
	// index yields a distinct verdict per job.
	const sequence: Array<"gone" | "alive"> | undefined = Array.isArray(options.postcondition)
		? [...options.postcondition]
		: undefined
	const singlePostcondition: "gone" | "alive" = Array.isArray(options.postcondition)
		? "alive"
		: options.postcondition
	let probeIndex = 0
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		onCommandJobLifecycle: ((event: MinimalLifecycleEvent) => {
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				...event,
				ownerSessionId: event.ownerSessionId ?? sessionId,
				ownerTaskId: event.ownerTaskId ?? taskId,
			})
		}) as never,
		// The DOCUMENTED production probe seam. `alive` means the owned
		// process group was STILL ALIVE at the postcondition probe, so
		// `invariantProven === false` and the manager classifies the job
		// `containment_failed` and emits `command_job_containment_failed`
		// (the per-job verdict seam) — and NO
		// `command_job_terminal_committed`.
		terminalPostconditionProbe: () => ({
			postcondition: sequence
				? (sequence[Math.min(probeIndex++, sequence.length - 1)] ?? "alive")
				: singlePostcondition,
		}),
	})
	return { manager, notifyCoordinator, sessionId, taskId }
}

async function startOwnedJob(manager: CommandJobManager, sessionId: string): Promise<{ jobId: string }> {
	const started = await manager.start(
		{
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		},
		{ sessionId, agentId: "test-agent", iteration: 1 },
	)
	return { jobId: started.jobId }
}

/**
 * Cancel a job AND AWAIT its terminal transition, so the lifecycle
 * events have been emitted before the witness asserts on them.
 */
async function cancelAndSettle(manager: CommandJobManager, jobId: string): Promise<void> {
	const cancel = await manager.cancel({ jobId })
	expect(cancel.ok).toBe(true)
	const status = await manager.status({ jobId, waitMs: 0 })
	if (status.ok && "terminalPromise" in status) {
		await (status as unknown as { terminalPromise: Promise<unknown> }).terminalPromise
	}
	await new Promise((resolve) => setTimeout(resolve, 0))
}

interface ContinuationSend {
	readonly sessionId: string
	readonly prompt: string
}

interface HostHarness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly sendLog: ContinuationSend[]
	readonly setTurnPhaseCalls: () => ReadonlyArray<{ phase: string; writerId: string }>
	readonly translatorState: MessageTranslatorState
	readonly getMarkerReason: () => string | undefined
}

/**
 * Build the REAL host completion barrier (`SdkSessionEventCoordinator`)
 * wired to the REAL BCB coordinator's facts.
 *
 * The `getUnconsumedOwnedTerminal*` and
 * `getIrrecoverableOwnedTerminalJobIds` accessors delegate to the REAL
 * `BackgroundNotifyCoordinator` — the same production wiring
 * `SdkController` uses. `liveTools` reports `command_status` as
 * AVAILABLE, which is the pre-W1 condition that made the host fall
 * through to the continuation-enqueue branch.
 */
function buildHostHarness(notifyCoordinator: BackgroundNotifyCoordinator): HostHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: ContinuationSend[] = []
	const setTurnPhaseCallsLog: { phase: string; writerId: string }[] = []

	const sendFn = ({
		sessionId,
		prompt,
	}: {
		sessionId: string
		prompt: string
		delivery: string
		runtimeControlKind?: string
	}) => {
		sendLog.push({ sessionId, prompt })
		return Promise.resolve()
	}

	const fakeActiveSession = {
		sessionId: SESSION_ID,
		sdkHost: { send: sendFn } as never,
		unsubscribe: () => undefined,
		startResult: { sessionId: SESSION_ID },
		isRunning: false,
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent: (
			event: Parameters<NonNullable<SdkSessionEventCoordinatorOptions["translateSessionEvent"]>>[0],
		) => ({
			messages: [],
			sessionEnded: false,
			turnComplete: event.type === "agent_event" && (event.payload.event as { type?: string }).type === "done",
		}),
		sessions: {
			getActiveSession: () => fakeActiveSession,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase, _anchorTs, writerId) => {
			tracker.setWithWriter(phase, undefined, { writerId: writerId as never })
			setTurnPhaseCallsLog.push({ phase: String(phase), writerId: String(writerId ?? "unknown-legacy-writer") })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		hasRunningBackgroundJobForOwner: () => false,
		getActiveJobOwnershipSnapshot: () => [],
		getActiveSessionHost: () => undefined,
		// PRODUCTION WIRING (mirrors `SdkController`): the host reads the
		// outstanding-observation facts from the REAL BCB coordinator.
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			notifyCoordinator.unconsumedTerminalCountForOwner(ownerSessionId ?? SESSION_ID, TASK_ID),
		getUnconsumedOwnedTerminalJobIds: (_ownerSessionId: string, taskId: string | undefined) =>
			notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, taskId),
		// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04 / OOA-01)
		// -- W1: the irrecoverable-observation authority read.
		getIrrecoverableOwnedTerminalJobIds: (_ownerSessionId: string, taskId: string | undefined) =>
			notifyCoordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, taskId),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDispatchRequested: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getOutstandingAutonomousWork: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () => fakeActiveSession as never,
			// The model HAS the observation mechanism. This is the
			// pre-W1 condition that made the host enqueue another
			// continuation prompt.
			liveTools: () => ["command_status", "submit_and_exit"],
			invokeElmForProduction: async () => ({
				kind: "directive" as const,
				heldSetProgress: "indeterminate" as const,
				value: {
					completionStatus: "HELD" as const,
					requiredAction: "observe_then_submit" as const,
					tag: "observe_then_retry" as const,
				},
			}),
			logger: { warn: () => undefined },
		}),
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		beginProviderFailureTelemetryTurn: () => undefined,
		captureProviderApiError: () => undefined,
		getElmCompletionAuthorityDecision: () => ({
			kind: "authorize" as const,
			reason: "hce04_w1_default_authorize",
		}),
		flushElmAuthorityForSession: async () => undefined,
		liveTools: () => ["command_status", "submit_and_exit"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		sendLog,
		setTurnPhaseCalls: () => setTurnPhaseCallsLog.slice(),
		translatorState,
		getMarkerReason: () => {
			const barrier = coordinator.getCurrentDeferredCompletionBarrier() as { reason?: string } | undefined
			return barrier?.reason
		},
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>) =>
	({
		type: "agent_event",
		payload: {
			sessionId,
			event: event as never,
		},
	}) as never

/**
 * Drive the REAL host settlement path: the model issues
 * `submit_and_exit` and the turn completes.
 */
async function emitCompletionTurn(
	coordinator: SdkSessionEventCoordinator,
	sessionId: string,
	translatorState: MessageTranslatorState,
): Promise<void> {
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	const doneEvent = agentEvent(sessionId, {
		type: "done",
		reason: "completed",
		text: "Task completed.",
		iterations: 1,
	})
	await coordinator.handleSessionEvent(doneEvent)
	await new Promise<void>((r) => setTimeout(r, 50))
}

describe("HCE-04 / W1 — terminal authority and quiescence closure", () => {
	it("W1-01: an irrecoverable owned observation drives the host to explicit blocked quiescence instead of another autonomous continuation request", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 2,
			postcondition: "alive",
		})

		// STEP 1: the job terminalizes with containment postcondition
		// `alive`. The manager classifies it `containment_failed` and
		// emits `command_job_containment_failed` — NOT
		// `command_job_terminal_committed`.
		const a = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		await cancelAndSettle(manager, a.jobId)

		const cancelState = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(cancelState.ok).toBe(true)
		if (cancelState.ok) {
			expect(cancelState.snapshot.state).toBe("containment_failed")
		}

		// The JOB-SPECIFIC containment verdict was retained at the
		// terminalization seam, BEFORE the registry reclaimed anything.
		const disposition = notifyCoordinator.terminalDispositionFor(a.jobId)
		expect(disposition).toBeDefined()
		expect(disposition?.kind).toBe("containment_failed")
		if (disposition?.kind === "containment_failed") {
			expect(disposition.containmentFailed).toBe("substrate_alive")
		}

		// STEP 2: the heavy registry backing is reclaimed by the REAL
		// bounded FIFO eviction loop.
		for (const _ of [0, 1]) {
			const filler = await startOwnedJob(manager, sessionId)
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await cancelAndSettle(manager, filler.jobId)
		}
		const evictedStatus = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(evictedStatus.ok).toBe(false)
		if (!evictedStatus.ok) {
			expect(evictedStatus.code).toBe("unknown_job")
		}

		// STEP 3: the observation returns `observation_unavailable` —
		// the explicit recovery disposition, NOT a bare `unknown_job`.
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const observation = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observation[0] as Record<string, unknown>
		expect(payload.ok).toBe(false)
		expect(payload.observation).toBe("observation_unavailable")
		// NO FABRICATED SUCCESS: the terminal classification is genuinely
		// unknown and is NOT reconstructed.
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()

		// The outstanding AUTHORITY is conserved: the obligation stays
		// held and the disposition stays retained.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)
		expect(notifyCoordinator.terminalDispositionFor(a.jobId)).toBeDefined()

		// STEP 4 + 5: completion is attempted and the host transitions
		// to EXPLICIT failed/blocked quiescence.
		const host = buildHostHarness(notifyCoordinator)
		host.tracker.setWithWriter("streaming", undefined, { writerId: "controller-task-start-init-task" as never })
		await emitCompletionTurn(host.coordinator, sessionId, host.translatorState)

		// (a) SUCCESSFUL RUNTIME COMPLETION IS IMPOSSIBLE: the host
		// never wrote the `completed` phase.
		expect(host.tracker.currentPhase).not.toBe("completed")
		const completedWrites = host.setTurnPhaseCalls().filter((c) => c.phase === "completed")
		expect(completedWrites).toHaveLength(0)

		// (b) THE HOST TRANSITIONS TO EXPLICIT FAILED/BLOCKED QUIESCENCE:
		// the typed blocked verdict is published by the host's own
		// authority, and the host's `error` phase write is the
		// operator-visible quiescence.
		expect(host.getMarkerReason()).toBe("observation_unavailable")
		const errorWrites = host.setTurnPhaseCalls().filter((c) => c.phase === "error")
		expect(errorWrites.length).toBeGreaterThan(0)
		expect(errorWrites[0].writerId).toBe("session-event-bcb-blocked-observation-unavailable")

		// (c) NO FURTHER AUTONOMOUS PROVIDER REQUEST against the
		// unchanged irrecoverable condition: the host did NOT enqueue
		// another completion-continuation prompt telling the model to
		// observe a fact that can never be observed. A tool error, a
		// coordinator count, or another prompt instructing the model to
		// stop is NOT sufficient — the ABSENCE of the continuation
		// enqueue is the load-bearing assertion.
		expect(host.sendLog).toHaveLength(0)

		// (d) UNRESOLVED CONTAINMENT EVIDENCE REMAINS CONSERVED: the
		// disposition is NOT consumed by the quiescence transition, and
		// the outstanding obligation is still held.
		expect(notifyCoordinator.terminalDispositionFor(a.jobId)).toBeDefined()
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)

		// (e) EXPLICIT OPERATOR RECOVERY REMAINS AVAILABLE: the
		// disposition and the obligation are both still present, so an
		// operator-initiated recovery (e.g. a fresh observation attempt
		// or a task-level reset) has the evidence it needs. The host's
		// blocked verdict is a TYPED, PROJECTABLE state (not a crash),
		// so the operator surface can render it.
		const barrier = host.coordinator.getCurrentDeferredCompletionBarrier()
		expect(barrier?.reason).toBe("observation_unavailable")
		expect(barrier?.sessionId).toBe(sessionId)
		expect(barrier?.taskId).toBe(taskId)
	})

	it("W1-02: the W1 quiescence does NOT fire for a RECOVERABLE owned observation (no false-positive blocked verdict)", async () => {
		// A job that terminalizes CLEANLY (`gone`) produces a compact
		// receipt, so its observation is recoverable. The host must NOT
		// publish a blocked quiescence for it — the W1 guard must be
		// scoped to IRRECOVERABLE observations only.
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 8,
			postcondition: "gone",
		})
		const a = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		await cancelAndSettle(manager, a.jobId)

		// The clean terminal produced a receipt — the observation is
		// recoverable.
		const receiptIds = [
			...(notifyCoordinator as unknown as { terminalReceipts: Map<string, unknown> }).terminalReceipts.keys(),
		]
		expect(receiptIds).toContain(a.jobId)
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toEqual([])

		const host = buildHostHarness(notifyCoordinator)
		await emitCompletionTurn(host.coordinator, sessionId, host.translatorState)

		// No blocked verdict was published for a recoverable observation.
		expect(host.getMarkerReason()).not.toBe("observation_unavailable")
	})

	it("W1-03: OWNER ISOLATION — a foreign owner's irrecoverable observation does not block this owner's quiescence", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 8,
			postcondition: "alive",
		})
		// A job owned by a DIFFERENT session.
		const foreign = await manager.start(
			{ command: "sleep 600", cwd: "/tmp", waitBudgetMs: 25, executionDeadlineMs: 30_000 },
			{ sessionId: "session-other-owner", agentId: "test-agent", iteration: 1 },
		)
		notifyCoordinator.registerMarker({
			jobId: foreign.jobId,
			sessionId: "session-other-owner",
			taskId: "task-other-owner",
		})
		await cancelAndSettle(manager, foreign.jobId)

		// The foreign owner's disposition exists...
		expect(notifyCoordinator.terminalDispositionFor(foreign.jobId)).toBeDefined()
		// ...but it is NOT reported for this owner.
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toEqual([])
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner("session-other-owner", "task-other-owner")).toEqual([
			foreign.jobId,
		])
	})

	it("W1-04: MIXED POPULATION — a same-owner NON-outstanding failure disposition cannot block an otherwise recoverable observation", async () => {
		// THE DEFECT THIS REGRESSION CLOSES (bounded correction).
		//
		// `irrecoverableObservationJobIdsForOwner` used to report EVERY
		// retained `containment_failed` disposition owned by the owner,
		// regardless of whether that jobId still had an OUTSTANDING
		// observation obligation. A disposition is a RECORD of why a
		// terminal fact is not recoverable — it is NOT itself an
		// obligation. Once the obligation for that jobId was SETTLED
		// (its observation was consumed), the disposition lingered as
		// HISTORY and was still reported as a live "irrecoverable
		// observation".
		//
		// THE FALSE POSITIVE THIS PRODUCED. In a MIXED population the
		// owner has TWO jobs:
		//
		//   - JOB X: terminalized with an UNPROVEN containment
		//     postcondition (`alive`) → a `containment_failed`
		//     disposition — but NO observation obligation was ever
		//     registered for it under this owner, so it has NO
		//     outstanding observation identity.
		//   - JOB Y: terminalized CLEANLY (`gone`) → a compact receipt,
		//     so its observation is RECOVERABLE — and its observation
		//     obligation IS outstanding.
		//
		// The host consults this accessor at the completion-barrier
		// boundary. Reporting JOB X would drive the host into EXPLICIT
		// failed/blocked quiescence — telling the owner "your run is
		// blocked" — even though the only genuinely outstanding
		// observation (JOB Y) is perfectly recoverable. The
		// same-owner failure disposition must NOT block the
		// otherwise recoverable observation.
		//
		// The correction intersects the retained containment-failure
		// dispositions with the EXISTING outstanding observation
		// identities (`outstandingObligationIdentities`), the same
		// authority the disposition-retention rule already uses.
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 8,
			// MIXED population: JOB X terminalizes with an UNPROVEN
			// containment postcondition (`alive`), JOB Y terminalizes
			// CLEANLY (`gone`).
			postcondition: ["alive", "gone"],
		})

		// JOB X: the containment-failure job. NO marker is registered for
		// it under this owner, so the BCB never owns an observation
		// obligation for it — the retained disposition is a RECORD of a
		// failure, not a live obligation.
		const x = await startOwnedJob(manager, sessionId)
		await cancelAndSettle(manager, x.jobId)

		// JOB Y: the cleanly-terminalized job. Its observation is
		// RECOVERABLE (a compact receipt exists) and its obligation is
		// still OUTSTANDING.
		const y = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: y.jobId, sessionId, taskId })
		await cancelAndSettle(manager, y.jobId)

		// The mixed population is REAL: X carries a same-owner
		// containment-failure disposition, Y carries a compact terminal
		// receipt and an outstanding observation obligation.
		expect(notifyCoordinator.terminalDispositionFor(x.jobId)?.kind).toBe("containment_failed")
		expect(notifyCoordinator.terminalDispositionFor(y.jobId)).toBeUndefined()
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(y.jobId)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(x.jobId)

		// THE LOAD-BEARING ASSERTION: the SAME-OWNER, NON-OUTSTANDING
		// failure disposition is NOT reported as an irrecoverable
		// observation. The retained disposition itself is CONSERVED
		// (it is history, not garbage) — it is simply not reported as
		// a live irrecoverable observation.
		expect(notifyCoordinator.terminalDispositionFor(x.jobId)).toBeDefined()
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).not.toContain(x.jobId)
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toEqual([])

		// CONSEQUENCE: the host does NOT publish a blocked quiescence
		// for this owner. The recoverable observation JOB Y does not
		// need to be turned into a blocked run by an unrelated,
		// already-settled failure disposition.
		const host = buildHostHarness(notifyCoordinator)
		await emitCompletionTurn(host.coordinator, sessionId, host.translatorState)
		expect(host.getMarkerReason()).not.toBe("observation_unavailable")
	})
})
