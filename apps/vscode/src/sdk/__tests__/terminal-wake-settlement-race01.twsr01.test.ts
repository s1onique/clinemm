/**
 * ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 (TWSR-01)
 *
 * Bounded terminal-wake settlement race repair.
 *
 * THE LIVE DEFECT (accepted, TRCC-01/A1): a terminal result that the
 * originating turn ALREADY consumed through the canonical
 * `command_status` observation subsequently produced a model-facing
 * terminal wake and an autonomous inference turn. Ten
 * canonical-status-observed terminal results produced ten wakes and
 * ten distinct logical provider requests.
 *
 * THE RACE (this suite proves it with a deterministic barrier):
 *
 *   1. the terminal publication fires (Path A `consumeTerminal`), the
 *      marker is consumed and the wake publication BEGINS;
 *   2. the publication is held at a real asynchronous boundary (the
 *      host transport hop: `enqueueTerminalWake` has not landed the
 *      prompt in the pending-prompt queue yet);
 *   3. the canonical `command_status` observation of the SAME
 *      terminal result runs (Path B `resolveObligation`,
 *      `resolution: "canonical_status_observed"`) and commits;
 *   4. Path B's discard arbitration observes an EMPTY queue — the
 *      wake is not lost, it is simply not published yet — and returns
 *      `not_found`;
 *   5. the delayed publication resumes: the wake lands in the
 *      pending-prompt queue;
 *   6. the wake is accepted as a model-facing wake and the pending
 *      prompt drain starts a redundant autonomous turn.
 *
 * The first invalid decision is (4): a REQUEST-TIME queue observation
 * is treated as authoritative for a publication that has not
 * happened. The authoritative consumption state is already present in
 * the coordinator (`wakeEnqueuedJobIds` is removed ONLY by Path B's
 * settlement arbitration), but it is not revalidated at the actual
 * delivery boundary (the dispatch ack), so the stale `not_found`
 * authorization survives across the asynchronous boundary.
 *
 * WITNESSES (compact suite):
 *   TWSR01-W1/R1/R10  canonical observation before wake publication
 *                     -> redundant wake suppressed, no downstream turn
 *   TWSR01-W2/R2      wake published before canonical observation
 *                     -> existing discard arbitration conserved
 *   TWSR01-W3/R3      wake already in flight -> truthful `not_found`
 *   TWSR01-W4/R4/R9   no prior canonical observation -> genuine wake
 *   TWSR01-W5/R5      same command text, different invocation
 *   TWSR01-W6/R6      duplicate terminal event -> admission invariant
 *   TWSR01-W7/R7      failed publication -> recovery preserved
 *   TWSR01-W8/R8      stale session -> no cross-session leakage
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { discardQueuedWakeForJobIdOnHost } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: () => undefined,
		log: () => undefined,
		warn: () => undefined,
		debug: () => undefined,
		info: () => undefined,
	},
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: () => undefined,
		}),
	},
}))

interface QueueEntry {
	sessionId: string
	id: string
	prompt: string
}

/**
 * The host pending-prompt queue seam.
 *
 * `publish` is the ONLY producer. It models the production
 * `sdkHost.send({ delivery: "queue" })` -> `LocalRuntimeHost.runTurn`
 * -> `pendingPromptsController.enqueue` hop, whose landing point the
 * caller can HOLD at a real asynchronous boundary (a promise gate) and
 * then release deterministically. No timers, no sleeps.
 */
class HostPendingPromptQueue {
	public readonly entries: QueueEntry[] = []
	private nextId = 0
	private holdGate: { promise: Promise<void>; release: () => void } | undefined
	private landingWaiters: Array<() => void> = []

	/** Hold every subsequent publication at the transport boundary. */
	holdPublication(): void {
		let release: () => void = () => undefined
		const promise = new Promise<void>((resolve) => {
			release = resolve
		})
		this.holdGate = { promise, release }
	}

	/** Release the held publication boundary. */
	releasePublication(): void {
		const gate = this.holdGate
		this.holdGate = undefined
		gate?.release()
	}

	/** Wait until at least `count` entries have landed. */
	async waitForLanding(count: number): Promise<void> {
		while (this.entries.length < count) {
			await new Promise<void>((resolve) => {
				this.landingWaiters.push(resolve)
			})
		}
	}

	async publish(input: { sessionId: string; prompt: string }): Promise<void> {
		// The transport hop. Held here when the test gates publication.
		await Promise.resolve()
		if (this.holdGate) {
			await this.holdGate.promise
		}
		this.entries.push({
			sessionId: input.sessionId,
			id: `pending_${++this.nextId}`,
			prompt: input.prompt,
		})
		const waiters = this.landingWaiters
		this.landingWaiters = []
		for (const waiter of waiters) waiter()
	}

	/** `host.pendingPrompts("list", { sessionId })` — SYNCHRONOUS. */
	list(sessionId: string): Array<{ id: string; prompt: string }> {
		return this.entries.filter((e) => e.sessionId === sessionId).map((e) => ({ id: e.id, prompt: e.prompt }))
	}

	/** `host.pendingPrompts("delete", { sessionId, promptId })` — SYNCHRONOUS. */
	delete(sessionId: string, promptId: string): { removed: boolean } {
		const index = this.entries.findIndex((e) => e.sessionId === sessionId && e.id === promptId)
		if (index < 0) return { removed: false }
		this.entries.splice(index, 1)
		return { removed: true }
	}

	/** The pending-prompt drain (`PendingPromptService.shiftNext`). */
	drainNext(sessionId: string): QueueEntry | undefined {
		const index = this.entries.findIndex((e) => e.sessionId === sessionId)
		if (index < 0) return undefined
		return this.entries.splice(index, 1)[0]
	}

	countForSession(sessionId: string): number {
		return this.entries.filter((e) => e.sessionId === sessionId).length
	}
}

interface Harness {
	manager: CommandJobManager
	coordinator: BackgroundNotifyCoordinator
	queue: HostPendingPromptQueue
	statusTool: ReturnType<typeof createCommandStatusTool>
	sessionId: string
	taskId: string
	/** Resolves once Path A has invoked the host enqueue callback. */
	waitForDispatch: () => Promise<void>
	/** Resolves once at least `count` dispatch requests have been made. */
	waitForDispatchCount: (count: number) => Promise<void>
	/** Resolves once every outstanding dispatch ack has resolved. */
	waitForAck: () => Promise<void>
	/** Number of host enqueue invocations (dispatch requests). */
	dispatchCount: () => number
	dispose: () => Promise<void>
}

function createHarness(options?: {
	sessionId?: string
	taskId?: string
	/** Make the host transport reject the publication (lost wake). */
	failPublication?: boolean
}): Harness {
	const sessionId = options?.sessionId ?? "sess-twsr01"
	const taskId = options?.taskId ?? "task-twsr01"
	const queue = new HostPendingPromptQueue()
	const pendingAcks: Array<Promise<unknown>> = []
	let dispatchCount = 0
	let dispatchWaiters: Array<() => void> = []
	const dispatchTargetWaiters: Array<{ count: number; resolve: () => void }> = []
	let now = 0

	const manager = new CommandJobManager({
		maxTerminalJobs: 16,
		maxExecutionDeadlineMs: 30_000,
		maxWaitBudgetMs: 60_000,
	})

	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		// The host enqueue callback
		// (`buildSdkControllerEnqueueTerminalWake`): it returns the
		// transport ack, and the prompt LANDS in the queue only when
		// the host transport hop completes.
		enqueueTerminalWake: ({ sessionId: wakeSessionId, prompt }) => {
			dispatchCount += 1
			const waiters = dispatchWaiters
			dispatchWaiters = []
			for (const waiter of waiters) waiter()
			for (const target of dispatchTargetWaiters.slice()) {
				if (dispatchCount >= target.count) {
					dispatchTargetWaiters.splice(dispatchTargetWaiters.indexOf(target), 1)
					target.resolve()
				}
			}
			if (options?.failPublication) {
				return Promise.resolve({ kind: "rejected" as const })
			}
			const ack = queue.publish({ sessionId: wakeSessionId, prompt }).then(() => ({ kind: "delivered" as const }))
			pendingAcks.push(ack)
			return ack
		},
		// The REAL production discard adapter
		// (`discardQueuedWakeForJobIdOnHost`), driven against the host
		// pending-prompt queue.
		discardQueuedWake: ({ sessionId: discardSessionId, jobId }) =>
			discardQueuedWakeForJobIdOnHost(
				{
					pendingPrompts: (action, input) => {
						if (action === "list") return queue.list(input.sessionId)
						return input.promptId === undefined ? { removed: false } : queue.delete(input.sessionId, input.promptId)
					},
				},
				discardSessionId,
				jobId,
				logger,
			),
		now: () => ++now,
		// ACT-CLINEMM-ELM-SEAM04: the legacy SEAM03 policy is injected
		// as the consumeTerminalAuthority stub so the coordinator's
		// effect interpreter runs without loading the Elm kernel
		// (incumbent convention for coordinator unit witnesses).
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId, taskId }),
	})

	const waitForDispatch = async (): Promise<void> => {
		while (dispatchCount === 0) {
			await new Promise<void>((resolve) => {
				dispatchWaiters.push(resolve)
			})
		}
	}

	const waitForDispatchCount = async (count: number): Promise<void> => {
		while (dispatchCount < count) {
			await new Promise<void>((resolve) => {
				dispatchTargetWaiters.push({ count, resolve })
			})
		}
	}

	const waitForAck = async (): Promise<void> => {
		await Promise.all(pendingAcks)
		// Two microtask hops so the ack `.then` chain (and the
		// delivery-boundary revalidation) has fully run.
		await Promise.resolve()
		await Promise.resolve()
	}

	return {
		manager,
		coordinator,
		queue,
		statusTool,
		sessionId,
		taskId,
		waitForDispatch,
		waitForDispatchCount,
		waitForAck,
		dispatchCount: () => dispatchCount,
		dispose: async () => {
			coordinator.dispose()
			await manager.dispose()
		},
	}
}

const logger = { warn: () => undefined }

interface StartedJob {
	jobId: string
}

/**
 * Start a REAL background job, register the notify marker, and attach
 * the production per-job wake listener (the `terminalPromise` callback
 * that calls `consumeTerminal`). Returns once Path A has been invoked
 * and the wake publication has been requested from the host.
 */
async function startNotifyOwnedTerminalJob(h: Harness, options: { command: string }): Promise<StartedJob> {
	const start = await h.manager.start({
		command: options.command,
		waitBudgetMs: 5,
		executionDeadlineMs: 30_000,
		cwd: process.cwd(),
	})
	expect(start.state).toBe("running")
	h.coordinator.registerMarker({
		jobId: start.jobId,
		sessionId: h.sessionId,
		taskId: h.taskId,
	})
	start.terminalPromise.then(async () => {
		const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
		if (!status.ok) return
		const snapshot = status.snapshot
		await h.coordinator.consumeTerminal({
			jobId: start.jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
	})
	return { jobId: start.jobId }
}

function commandStatusContext(sessionId: string): { sessionId: string; agentId: string; iteration: number } {
	return { sessionId, agentId: "twsr01-agent", iteration: 1 }
}

async function observeCanonicalStatus(h: Harness, jobId: string): Promise<Record<string, unknown>> {
	const result = (await h.statusTool.execute({ jobId, waitMs: 0 }, commandStatusContext(h.sessionId))) as Array<
		Record<string, unknown>
	>
	expect(result).toHaveLength(1)
	return result[0] as Record<string, unknown>
}

describe("ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 (TWSR-01)", () => {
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

	it("W1/R1/R10: canonical observation before wake publication suppresses the redundant wake and its downstream turn", async () => {
		const h = createHarness()
		try {
			// 1. Hold the wake publication at the real asynchronous
			//    transport boundary BEFORE the terminal fires.
			h.queue.holdPublication()

			// 2. The terminal result becomes available; Path A consumes
			//    it and begins the wake publication (held).
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; echo READY; exit 7'" })
			await h.waitForDispatch()
			expect(h.dispatchCount()).toBe(1)
			// The wake is dispatched but NOT published: the exact
			// interleaving the defect requires.
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.wasWakeDispatchRequested(job.jobId)).toBe(true)

			// 3. The canonical observation of the SAME terminal result
			//    commits. The model now HOLDS the result.
			const observed = await observeCanonicalStatus(h, job.jobId)
			expect(observed.ok).toBe(true)
			expect(observed.state).toBe("exited")
			expect(observed.exitCode).toBe(7)
			// Path B consumed the notify obligation for the owner.
			expect(h.coordinator.hasActiveNotify(job.jobId)).toBe(false)
			expect(h.coordinator.unconsumedTerminalCountForOwner(h.sessionId, h.taskId)).toBe(0)

			// 4. The delayed publication resumes and the transport
			//    acknowledges delivery.
			h.queue.releasePublication()
			await h.waitForAck()

			// 5. RED (pre-repair): the wake landed and is accepted as a
			//    model-facing wake.
			//    POST-REPAIR: the delivery-boundary revalidation
			//    observes that the canonical observation already
			//    superseded this wake and discards it.
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.wasWakeDelivered(job.jobId)).toBe(false)
			expect(h.coordinator.isWakeAuthoritySettled(job.jobId)).toBe(true)
			// The ack resolved: the C10 barrier is not held forever.
			expect(h.coordinator.wasWakeDispatchRequested(job.jobId)).toBe(false)
			// R10: with no queued wake there is nothing for the
			// pending-prompt drain to hand to the runtime, so the
			// redundant autonomous turn cannot be scheduled.
			expect(h.queue.drainNext(h.sessionId)).toBeUndefined()
			// Conservation: the obligation is settled and no
			// outstanding observation survives.
			expect(h.coordinator.unconsumedTerminalCountForOwner(h.sessionId, h.taskId)).toBe(0)
		} finally {
			h.queue.releasePublication()
			await h.dispose()
		}
	}, 30_000)

	it("W2/R2: wake published before the canonical observation -> existing discard arbitration conserved", async () => {
		const h = createHarness()
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 0'" })
			await h.waitForDispatch()
			// The publication lands normally (no barrier).
			await h.queue.waitForLanding(1)
			await h.waitForAck()
			expect(h.queue.countForSession(h.sessionId)).toBe(1)
			expect(h.coordinator.wasWakeDelivered(job.jobId)).toBe(true)

			// The canonical observation arrives AFTER delivery: the
			// incumbent discard arbitration removes the queued wake.
			const observed = await observeCanonicalStatus(h, job.jobId)
			expect(observed.state).toBe("exited")
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.isWakeAuthoritySettled(job.jobId)).toBe(true)
		} finally {
			await h.dispose()
		}
	}, 30_000)

	it("W3/R3: wake already in flight (drained by the runtime) -> truthful not_found, no false consumption claim", async () => {
		const h = createHarness()
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 3'" })
			await h.waitForDispatch()
			await h.queue.waitForLanding(1)
			await h.waitForAck()
			// The wake-driven turn drains the prompt: the entry is no
			// longer in the queue and cannot be discarded.
			const drained = h.queue.drainNext(h.sessionId)
			expect(drained).toBeDefined()

			const decision = h.coordinator.resolveObligation({
				jobId: job.jobId,
				sessionId: h.sessionId,
				taskId: h.taskId,
				resolution: "canonical_status_observed",
			})
			// Marker already consumed by Path A and the wake is no
			// longer discardable -> the truthful arbitration outcome.
			expect(decision.kind).toBe("no_marker")
			expect(h.coordinator.wasWakeDelivered(job.jobId)).toBe(true)
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
		} finally {
			await h.dispose()
		}
	}, 30_000)

	it("W4/R4/R9: no prior canonical observation -> the genuine terminal wake is delivered", async () => {
		const h = createHarness()
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; echo NEW; exit 0'" })
			await h.waitForDispatch()
			await h.queue.waitForLanding(1)
			await h.waitForAck()
			// No canonical observation ever happened: the wake must
			// survive as the sole model-facing delivery of the result.
			expect(h.queue.countForSession(h.sessionId)).toBe(1)
			expect(h.coordinator.wasWakeDelivered(job.jobId)).toBe(true)
			const drained = h.queue.drainNext(h.sessionId)
			expect(drained?.prompt).toContain(`Job: ${job.jobId}`)
			expect(drained?.prompt).toContain("NEW")
		} finally {
			await h.dispose()
		}
	}, 30_000)

	it("W5/R5: same command text, different invocation -> independently handled", async () => {
		const h = createHarness()
		try {
			// Two independent invocations of the SAME command text,
			// both dispatched but held at the transport boundary.
			h.queue.holdPublication()
			const a = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 0'" })
			await h.waitForDispatch()
			const b = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 0'" })
			await h.waitForDispatchCount(2)
			expect(a.jobId).not.toBe(b.jobId)
			expect(h.queue.countForSession(h.sessionId)).toBe(0)

			// Only A is canonically observed before either publication
			// resumes; B's result is never observed.
			const observed = await observeCanonicalStatus(h, a.jobId)
			expect(observed.state).toBe("exited")
			h.queue.releasePublication()
			await h.waitForAck()

			// A's wake is suppressed at the delivery boundary; B's
			// genuinely unobserved result is still delivered.
			expect(h.coordinator.wasWakeDelivered(a.jobId)).toBe(false)
			expect(h.coordinator.wasWakeDelivered(b.jobId)).toBe(true)
			expect(h.queue.countForSession(h.sessionId)).toBe(1)
			const drained = h.queue.drainNext(h.sessionId)
			expect(drained?.prompt).toContain(`Job: ${b.jobId}`)
			expect(drained?.prompt).not.toContain(`Job: ${a.jobId}`)
		} finally {
			h.queue.releasePublication()
			await h.dispose()
		}
	}, 30_000)

	it("W6/R6: duplicate terminal event -> existing admission invariant conserved", async () => {
		const h = createHarness()
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 0'" })
			await h.waitForDispatch()
			await h.queue.waitForLanding(1)
			await h.waitForAck()
			// A duplicate terminal event for the already-consumed job
			// must not produce a second wake.
			const duplicate = await h.coordinator.consumeTerminal({
				jobId: job.jobId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: "",
			})
			expect(duplicate.kind).toBe("no_marker")
			await h.waitForAck()
			expect(h.queue.countForSession(h.sessionId)).toBe(1)
		} finally {
			await h.dispose()
		}
	}, 30_000)

	it("W7/R7: failed publication -> the genuine unresolved delivery remains recoverable", async () => {
		const h = createHarness({ failPublication: true })
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 5'" })
			await h.waitForDispatch()
			await h.waitForAck()
			// The wake was LOST: nothing claimed as delivered.
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.wasWakeDelivered(job.jobId)).toBe(false)
			expect(h.coordinator.wasWakeDispatchFailed(job.jobId)).toBe(true)
			// The terminal fact is still recoverable through the
			// canonical observation route: the result reaches the model.
			const observed = await observeCanonicalStatus(h, job.jobId)
			expect(observed.ok).toBe(true)
			expect(observed.state).toBe("exited")
			expect(observed.exitCode).toBe(5)
			expect(h.coordinator.unconsumedTerminalCountForOwner(h.sessionId, h.taskId)).toBe(0)
		} finally {
			await h.dispose()
		}
	}, 30_000)

	it("W8/R8: stale session -> no cross-session authority leakage", async () => {
		const h = createHarness()
		try {
			const job = await startNotifyOwnedTerminalJob(h, { command: "/bin/sh -c 'sleep 0.4; exit 0'" })
			await h.waitForDispatch()
			await h.queue.waitForLanding(1)
			await h.waitForAck()
			const before = h.queue.countForSession(h.sessionId)

			// A foreign session observes the canonical status of a job
			// it does not own: no settlement, no discard.
			const foreign = h.coordinator.resolveObligation({
				jobId: job.jobId,
				sessionId: "sess-twsr01-foreign",
				taskId: h.taskId,
				resolution: "canonical_status_observed",
			})
			expect(foreign.kind).toBe("no_marker")
			expect(h.queue.countForSession(h.sessionId)).toBe(before)
			// A foreign command_status call must not release the
			// owner's obligation either.
			const foreignStatus = (await h.statusTool.execute(
				{ jobId: job.jobId, waitMs: 0 },
				commandStatusContext("sess-twsr01-foreign"),
			)) as Array<Record<string, unknown>>
			expect(foreignStatus).toHaveLength(1)
			expect(h.queue.countForSession(h.sessionId)).toBe(before)
		} finally {
			await h.dispose()
		}
	}, 30_000)
})
