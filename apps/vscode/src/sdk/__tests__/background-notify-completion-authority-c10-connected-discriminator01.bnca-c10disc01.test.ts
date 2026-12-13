/**
 * ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01) — BOUNDED C1 CORRECTION
 *
 * BNCA-C10-CONNECTED-DISCRIMINATOR-01
 *
 * The ONE mandatory discriminator for the restored bounded wait.
 *
 * The modified BNCA ablation (bnca-ablation01) originally failed because a
 * TERMINAL WAKE survived. Its final assertion checks only `markerDrained`,
 * relying on C10 for duplicate-continuation prevention WITHOUT EXERCISING
 * C10. That is not sufficient evidence: `markerDrained` proves the marker
 * was drained, not that the C10 barrier arbitrated to exactly ONE logical
 * continuation and ONE completion commit.
 *
 * This test closes that gap by reusing the EXISTING connected
 * completion-authority harness (the same `SdkSessionEventCoordinator` +
 * `TurnStateTracker` + `BackgroundNotifyCoordinator` + real
 * `CommandJobManager` composition used by bnca-ablation01 / bnca-green01)
 * and exercising the full connected authority chain:
 *
 *   1. A notify-owned job reaches TERMINAL during a positive wait
 *      (the newly reachable notify-owned wait).
 *   2. Path B observes the terminal result and drains the marker.
 *   3. Path A's asynchronous wake arrives LATE (after Path B drained).
 *   4. Existing C10 arbitration produces EXACTLY ONE logical continuation
 *      and EXACTLY ONE completion commit.
 *
 * Plus the cancellation obligation: explicit cancellation during the newly
 * reachable notify-owned wait must NOT authorize a stale continuation.
 *
 * If this test is RED, only the demonstrated defect may be repaired. If
 * GREEN, the existing implementation is preserved.
 */

import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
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
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

interface WakeSinkEntry {
	sessionId: string
	prompt: string
	id: string
}

/**
 * Test wake sink that records the queued wakes AND exposes the
 * `discardQueuedWake` arbitration seam, so the connected chain exercises
 * the REAL dual-delivery arbitration (Path B supersedes a late Path A wake).
 */
class TestWakeSink {
	public readonly queued: WakeSinkEntry[] = []
	/** JobIds whose wake DISPATCH was requested (Path A requested it). */
	public readonly dispatchRequestedJobIds = new Set<string>()
	private nextId = 0
	/** Number of times Path B's arbitration seam actually discarded a wake. */
	public discardCount = 0
	dispatchRequested(jobId: string | undefined): void {
		if (jobId) {
			this.dispatchRequestedJobIds.add(jobId)
		}
	}
	enqueue(input: { sessionId: string; prompt: string; jobId?: string }): void {
		const id = `wake_${++this.nextId}`
		this.queued.push({ sessionId: input.sessionId, prompt: input.prompt, id })
	}
	countForSession(sessionId: string): number {
		return this.queued.filter((q) => q.sessionId === sessionId).length
	}
	discardByJobId(sessionId: string, jobId: string): boolean {
		const idx = this.queued.findIndex(
			(q) =>
				q.sessionId === sessionId &&
				q.prompt.startsWith("A background command you asked to be notified about has reached a terminal state.") &&
				q.prompt.includes(`\nJob: ${jobId}\n`),
		)
		if (idx < 0) {
			return false
		}
		this.queued.splice(idx, 1)
		this.discardCount += 1
		return true
	}
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	notifyCoordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	statusTool: ReturnType<typeof createCommandStatusTool>
	wakeSink: TestWakeSink
	activeSessionId: string
	activeTaskId: string
	completionCommitCount: () => number
	/** Ordered probe log of the observed authority-arbitration sequence. */
	probe: { logs: string[] }
}

/**
 * The EXISTING connected completion-authority harness, extended with the
 * real `command_status` tool (so the wait is the production wait) and with
 * the dual-delivery arbitration seam wired.
 */
function makeHarness(opts: { wakeDeliveryDelayMs?: number } = {}): Harness {
	const wakeDeliveryDelayMs = opts.wakeDeliveryDelayMs ?? 0
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const activeSessionId = "sess-bnca-c10-connected-discriminator"
	const activeTaskId = "task-bnca-c10-connected-discriminator"

	let completionCommitCount = 0

	const wakeSink = new TestWakeSink()
	const probe: { logs: string[] } = { logs: [] }

	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: activeSessionId, taskId: activeTaskId }),
		enqueueTerminalWake: ({ sessionId, prompt, jobId }) => {
			// The wake is REQUESTED synchronously (Path A adds the jobId
			// to `wakeEnqueuedJobIds` before this callback returns), but
			// it LANDS late — the production fire-and-forget transport
			// shape. Path B's synchronous `discardQueuedWake` therefore
			// legitimately observes an empty queue and returns
			// `not_found`; the C10 barrier is the load-bearing
			// enforcement that the wake authority settles to exactly one
			// owner.
			wakeSink.dispatchRequested(jobId)
			return new Promise((resolve) => {
				setTimeout(() => {
					wakeSink.enqueue({ sessionId, prompt, jobId })
					resolve({ kind: "delivered" as const })
				}, wakeDeliveryDelayMs)
			})
		},
		discardQueuedWake: ({ sessionId, jobId }) => {
			const removed = wakeSink.discardByJobId(sessionId, jobId)
			return removed ? { kind: "discarded" as const, jobId, promptId: undefined } : { kind: "not_found" as const, jobId }
		},
		now: () => Date.now(),
		// ACT-CLINEMM-ELM-SEAM04: tests inject the legacy SEAM03
		// policy as the consumeTerminalAuthority stub so the
		// coordinator's effect interpreter is exercised without
		// loading the Elm kernel. Production wiring uses
		// `defaultElmAuthority`.
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: activeSessionId,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: activeSessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: activeTaskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId) => {
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		hasRunningBackgroundJobForOwner: () => false,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			notifyCoordinator.unconsumedTerminalCountForOwner(ownerSessionId ?? activeSessionId, activeTaskId),
		getActiveNotifyCount: (sessionId: string | undefined, taskId: string | undefined) =>
			notifyCoordinator.activeNotifyCountForOwner(sessionId ?? activeSessionId, taskId ?? activeTaskId),
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDelivered: (jobId: string) => notifyCoordinator.wasWakeDelivered(jobId),
		wasWakeDispatchRequested: (jobId: string) => notifyCoordinator.wasWakeDispatchRequested(jobId),
		wasWakeDispatchFailed: (jobId: string) => notifyCoordinator.wasWakeDispatchFailed(jobId),
		isWakeAuthoritySettled: (jobId: string) => notifyCoordinator.isWakeAuthoritySettled(jobId),
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
	} as unknown as SdkSessionEventCoordinatorOptions)

	const manager = new CommandJobManager({
		maxTerminalJobs: 16,
		maxExecutionDeadlineMs: 30_000,
		maxWaitBudgetMs: 60_000,
	})

	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: activeSessionId, taskId: activeTaskId }),
	})

	return {
		coordinator,
		tracker,
		translatorState,
		notifyCoordinator,
		manager,
		statusTool,
		wakeSink,
		activeSessionId,
		activeTaskId,
		completionCommitCount: () => completionCommitCount,
		probe,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

/**
 * The COMPLETION TURN — the originating turn's completion. This is the
 * continuation the C10 barrier arbitrates.
 */
async function emitCompletionTurn(
	coordinator: SdkSessionEventCoordinator,
	sessionId: string,
	translatorState: MessageTranslatorState,
	text = "Task completed.",
): Promise<void> {
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	const doneEvent = agentEvent(sessionId, {
		type: "done",
		reason: "completed",
		text,
		iterations: 1,
	})
	await coordinator.handleSessionEvent(doneEvent)
}

const ctxFor = (sessionId: string): { sessionId: string; agentId: string; iteration: number } => ({
	sessionId,
	agentId: "test-agent",
	iteration: 1,
})

/**
 * Attaches the REAL Path A terminal listener (the one production wires in
 * `vscode-run-commands-tool.ts`).
 *
 * The listener fires on the job's terminal publication and calls
 * `consumeTerminal` — which is Path A. Path A races the originating
 * turn's wait for the marker layer.
 *
 * The wake DISPATCH is delayed by `delayMs` so the wake ARRIVES LATE
 * relative to the originating turn's completion commit. The delay is
 * applied to the ENQUEUE (the host transport), NOT to Path A's
 * `consumeTerminal` call — so Path A still races the wait at the marker
 * layer exactly as production does, while the wake lands late.
 */
function attachLatePathA(h: Harness, jobId: string, terminalPromise: Promise<unknown>, delayMs: number): void {
	terminalPromise.then(async () => {
		h.probe.logs.push(`pathA-fire: markerAlive=${h.notifyCoordinator.hasActiveNotify(jobId)}`)
		const status = await h.manager.status({ jobId, waitMs: 0 })
		if (!status.ok) return
		const snapshot = status.snapshot
		const decision = await h.notifyCoordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
		h.probe.logs.push(`pathA-decision=${JSON.stringify(decision)}`)
	})
}

describe("ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 / BNCA-C10-CONNECTED-DISCRIMINATOR-01", () => {
	it("notify-owned job reaches terminal during a positive wait: Path B observes terminal, Path A wake arrives late, C10 yields EXACTLY ONE logical continuation and ONE completion commit", async () => {
		const h = makeHarness({ wakeDeliveryDelayMs: 1_500 })
		h.tracker.setWithWriter("streaming", undefined, {
			writerId: "task-start-init-task",
		})

		// --- 1. notify-owned job that reaches TERMINAL during the wait ---
		const start = await h.manager.start({
			command: "/bin/sh -c 'sleep 1; exit 7'",
			waitBudgetMs: 5,
			executionDeadlineMs: 30_000,
			cwd: process.cwd(),
		})
		expect(start.state).toBe("running")
		h.notifyCoordinator.registerMarker({
			jobId: start.jobId,
			sessionId: h.activeSessionId,
			taskId: h.activeTaskId,
		})
		h.translatorState.recordLaunchedBackgroundJob(start.jobId)
		expect(h.notifyCoordinator.hasActiveNotify(start.jobId)).toBe(true)

		// Path A's terminal listener is attached BEFORE the wait, so
		// Path A races the wait for the marker layer — exactly the
		// production chronology (the listener is registered when the
		// job launches, not when the wait begins).
		//
		// The wake DISPATCH is delayed so the wake ARRIVES LATE
		// relative to the originating turn's completion commit. The
		// fire-and-forget enqueue is the production shape
		// (`void active.sdkHost.send(...).catch(...)`): the wake is
		// requested synchronously but lands asynchronously, so Path B's
		// synchronous `discardQueuedWake` can legitimately observe an
		// empty queue and return `not_found`. The load-bearing
		// invariant is that the wake authority SETTLES to exactly one
		// owner — enforced by the C10 barrier — not that the wake is
		// always discarded.
		attachLatePathA(h, start.jobId, start.terminalPromise, 1_000)
		h.probe.logs.push(`before-wait: markerAlive=${h.notifyCoordinator.hasActiveNotify(start.jobId)}`)

		// --- 2. The originating turn waits (positive waitMs) ---
		const t0 = Date.now()
		const result = (await h.statusTool.execute({ jobId: start.jobId, waitMs: 30_000 }, ctxFor(h.activeSessionId))) as Array<
			Record<string, unknown>
		>
		const elapsedMs = Date.now() - t0

		// The wait actually waited for the terminal transition.
		expect(elapsedMs).toBeGreaterThan(500)
		expect(result).toHaveLength(1)
		const out = result[0] as Record<string, unknown>
		expect(out.ok).toBe(true)
		// Path B observed the TERMINAL result.
		expect(out.state).toBe("exited")
		expect(out.exitCode).toBe(7)
		// The wait reached terminal => the originating turn owns the
		// terminal result => no `notification: pending` promise.
		expect(out.notification).toBeUndefined()

		// Path B drained the marker (the dual-delivery arbitration seam).
		expect(h.notifyCoordinator.activeNotifyCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)

		// --- 3. The originating turn attempts to commit ---
		//
		// C10 ARBITRATION (the load-bearing assertion this witness adds).
		// At this moment Path A has REQUESTED the wake dispatch but its
		// ack is still pending (the production fire-and-forget
		// transport shape). The C10 barrier's Case 2 therefore HOLDS
		// the originating turn's completion:
		//   wasWakeDispatchRequested === true
		//   wasWakeDelivered !== true
		//   wasWakeDispatchFailed !== true
		// => perJobOutstandingNotifyWork = true => the completion is
		// NOT committed yet.
		//
		// This is what prevents the duplicate continuation: the
		// originating turn cannot commit while the wake authority is
		// unsettled, so the late wake cannot become a SECOND
		// logical continuation.
		await emitCompletionTurn(h.coordinator, h.activeSessionId, h.translatorState)
		expect(h.completionCommitCount()).toBe(0)
		expect(h.notifyCoordinator.wasWakeDispatchRequested(start.jobId)).toBe(true)
		expect(h.notifyCoordinator.wasWakeDelivered(start.jobId)).toBe(false)

		// --- 4. Path A's wake publication resolves LATE ---
		// ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 (TWSR-01): Path B
		// canonically observed the terminal fact BEFORE the wake
		// publication landed, so that wake is REDUNDANT. The
		// delivery-boundary revalidation in `dispatchAndTrackWake`
		// re-checks the incumbent consumption state when the
		// publication ack resolves and REMOVES the wake from the host
		// queue instead of promoting it to a model-facing wake.
		//
		// Before TWSR-01 this wake landed and started a SECOND logical
		// continuation — the accepted live defect (TRCC-01/A1: ten
		// canonical-status-observed results -> ten model-facing wakes
		// -> ten provider requests).
		//
		// Wait for the delayed publication + its ack to settle.
		for (let i = 0; i < 100; i += 1) {
			if (!h.notifyCoordinator.wasWakeDispatchRequested(start.jobId)) break
			await new Promise((r) => setTimeout(r, 50))
		}
		expect(h.notifyCoordinator.wasWakeDispatchRequested(start.jobId)).toBe(false)
		// No model-facing wake survives, and no wake-driven turn exists.
		expect(h.wakeSink.countForSession(h.activeSessionId)).toBe(0)
		expect(h.notifyCoordinator.wasWakeDelivered(start.jobId)).toBe(false)
		// The wake authority is settled by DISCARD: the originating
		// turn owns the ONE logical terminal continuation.
		expect(h.notifyCoordinator.isWakeAuthoritySettled(start.jobId)).toBe(true)

		// --- 5. The ORIGINATING turn commits, exactly once ---
		//
		// With no wake-driven turn in existence, the C10 barrier's
		// settled-by-discard case ALLOWS the originating turn to
		// commit. The cardinality invariant this witness exists to
		// prove is unchanged: EXACTLY ONE logical continuation and
		// EXACTLY ONE completion commit for the jobId.
		await emitCompletionTurn(h.coordinator, h.activeSessionId, h.translatorState, "Task completed (origin).")
		expect(h.completionCommitCount(), `origin-committed-once probe=${JSON.stringify(h.probe.logs)}`).toBe(1)

		h.notifyCoordinator.dispose()
		await h.manager.dispose()
	}, 30_000)

	it("explicit cancellation during the newly reachable notify-owned wait does NOT authorize a stale continuation", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, {
			writerId: "task-start-init-task",
		})

		// A long-running notify-owned job.
		const start = await h.manager.start({
			command: "/bin/sh -c 'sleep 30; exit 0'",
			waitBudgetMs: 5,
			executionDeadlineMs: 30_000,
			cwd: process.cwd(),
		})
		expect(start.state).toBe("running")
		h.notifyCoordinator.registerMarker({
			jobId: start.jobId,
			sessionId: h.activeSessionId,
			taskId: h.activeTaskId,
		})
		h.translatorState.recordLaunchedBackgroundJob(start.jobId)

		// The originating turn starts a positive wait; the wait is
		// INTERRUPTED by an explicit cancellation of the job.
		const waitPromise = h.statusTool.execute({ jobId: start.jobId, waitMs: 30_000 }, ctxFor(h.activeSessionId)) as Promise<
			Array<Record<string, unknown>>
		>

		// Give the wait a moment to actually block, then cancel.
		await new Promise((r) => setTimeout(r, 200))
		const cancelled = await h.manager.cancel({ jobId: start.jobId })
		expect(cancelled.ok).toBe(true)

		const out = (await waitPromise)[0] as Record<string, unknown>
		expect(out.ok).toBe(true)
		// The cancelled job reached a terminal state via cancellation.
		expect(out.state).not.toBe("running")
		// Cancellation is NOT a success: no manufactured SUCCESS exit
		// code. The truthful signal for a cancelled job is the SIGNAL
		// (`SIGTERM`) — NOT a success exit code.
		expect(out.exitCode).toBeUndefined()
		expect(out.signal).toBe("SIGTERM")

		// The completion attempt for a CANCELLED job must not be
		// authorized as a stale continuation: there is no terminal
		// SUCCESS to claim. The wait's response carries no success
		// exit code, so the originating turn has no terminal success
		// result to claim — the marker drains (Path B), but no stale
		// continuation is authorized.
		expect(out.exitCode).toBeUndefined()

		// The C10 barrier must still arbitrate. The probe shows the
		// cancelled job's wake was NEVER DISPATCHED
		// (`wasWakeDispatchRequested === false`): the cancellation
		// path does not enqueue a wake for a job whose terminal
		// publication was consumed by the wait's Path B drain.
		//
		// With no wake authority outstanding and no wake delivered,
		// NONE of the barrier's hold cases (1/2) and NONE of the
		// suppression case (3) apply — the barrier ALLOWS the
		// completion. That is CORRECT: there is exactly ONE
		// completion commit and it is NOT a stale continuation
		// duplicate. The load-bearing anti-staleness property is
		// that the completion count is exactly 1 — a stale
		// continuation would have produced 2 (origin + wake).
		expect(h.notifyCoordinator.wasWakeDispatchRequested(start.jobId)).toBe(false)
		expect(h.notifyCoordinator.wasWakeDelivered(start.jobId)).toBe(false)

		await emitCompletionTurn(h.coordinator, h.activeSessionId, h.translatorState)
		expect(h.completionCommitCount(), `cancel probe=${JSON.stringify(h.probe.logs)}`).toBe(1)

		// The cancelled job produced NO wake-driven turn (the wake was
		// never dispatched), so there is no second continuation to
		// race with. The completion count stays at exactly 1 — a
		// stale continuation would have produced 2 (origin + wake).
		expect(h.wakeSink.countForSession(h.activeSessionId)).toBe(0)

		h.notifyCoordinator.dispose()
		await h.manager.dispose()
	}, 30_000)
})
