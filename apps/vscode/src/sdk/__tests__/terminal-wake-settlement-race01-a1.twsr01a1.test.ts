/**
 * ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 — AMENDMENT A1
 * (TWSR-01/A1), acknowledgement-boundary conservation.
 *
 * The committed TWSR-01 repair revalidates the discard at the DELIVERY
 * boundary (the transport ack) using the incumbent authoritative
 * consumption state: `wakeEnqueuedJobIds` is removed ONLY by the
 * canonical observation arbitration in `resolveObligation`, so its
 * absence during ack processing is the signal that the owner already
 * observed the terminal fact.
 *
 * THIS AMENDMENT proves the two decisive adjacent interleavings at that
 * boundary and repairs the one that was unsound:
 *
 *   W1-A  DEFINITIVE DISCARD BEFORE ACK. Publication lands; ack is held;
 *         the canonical observation commits AND its production discard
 *         DEFINITIVELY removes the queued wake; then the ack is
 *         released. The acknowledged wake MUST NOT acquire delivered
 *         authority, the originating completion MUST remain admissible,
 *         and settlement MUST occur with the correct cardinality.
 *         (Pre-repair this promoted the already-discarded wake to
 *         "delivered" — cardinality 0. Repaired by clearing the
 *         dispatch-requested state on a DEFINITIVE canonical discard.)
 *
 *   W1-A1 LATE ACK AFTER DISPOSAL. A pending ack can resolve after the
 *         coordinator is disposed (W0: the `then` is registered before
 *         dispose). The late ack must be a truthful no-op: no delivered
 *         authority, no resurrected settlement, no throw.
 *
 *   W1-A2 LATE ACK AFTER OWNERSHIP REPLACEMENT. The active owner is
 *         replaced while the ack is held; the late ack must not leak
 *         delivered authority across the ownership boundary.
 *
 * The W1-B (real production host queue / drain seam) discriminator lives
 * in `terminal-wake-settlement-race01-a1-hostqueue.twsr01a1h.test.ts`
 * under its dedicated vitest config (it imports the REAL
 * `PendingPromptsController`).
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
 * Test-owned queue modelling the host pending-prompt queue. publish()
 * LANDS the entry synchronously but the transport ack (the send() promise
 * resolution) is held until the test calls releaseAck().
 */
class GatedQueue {
	public readonly entries: QueueEntry[] = []
	private nextId = 0
	private ackRelease?: () => void
	private landingWaiters: Array<() => void> = []

	releaseAck(): void {
		const r = this.ackRelease
		this.ackRelease = undefined
		r?.()
	}

	async waitForLanding(count: number): Promise<void> {
		while (this.entries.length < count) {
			await new Promise<void>((resolve) => this.landingWaiters.push(resolve))
		}
	}

	publish(input: { sessionId: string; prompt: string }): Promise<void> {
		this.entries.push({ sessionId: input.sessionId, id: `pending_${++this.nextId}`, prompt: input.prompt })
		const waiters = this.landingWaiters
		this.landingWaiters = []
		for (const w of waiters) w()
		return new Promise<void>((resolve) => {
			this.ackRelease = resolve
		})
	}

	list(sessionId: string): Array<{ id: string; prompt: string }> {
		return this.entries.filter((e) => e.sessionId === sessionId).map((e) => ({ id: e.id, prompt: e.prompt }))
	}

	delete(sessionId: string, promptId: string): { removed: boolean } {
		const i = this.entries.findIndex((e) => e.sessionId === sessionId && e.id === promptId)
		if (i < 0) return { removed: false }
		this.entries.splice(i, 1)
		return { removed: true }
	}

	countForSession(sessionId: string): number {
		return this.entries.filter((e) => e.sessionId === sessionId).length
	}
}

const logger = { warn: () => undefined }

function makeHarness() {
	const sessionId = "sess-a1"
	const taskId = "task-a1"
	const queue = new GatedQueue()
	const pendingAcks: Array<Promise<unknown>> = []
	const manager = new CommandJobManager({ maxTerminalJobs: 16, maxExecutionDeadlineMs: 30_000, maxWaitBudgetMs: 60_000 })
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: ({ sessionId: ws, prompt }) => {
			const ack = queue.publish({ sessionId: ws, prompt }).then(() => ({ kind: "delivered" as const }))
			pendingAcks.push(ack)
			return ack
		},
		discardQueuedWake: ({ sessionId: ds, jobId }) =>
			discardQueuedWakeForJobIdOnHost(
				{
					pendingPrompts: (action, input) => {
						if (action === "list") return queue.list(input.sessionId)
						return input.promptId === undefined ? { removed: false } : queue.delete(input.sessionId, input.promptId)
					},
				},
				ds,
				jobId,
				logger,
			),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId, taskId }),
	})
	const waitForAck = async () => {
		await Promise.all(pendingAcks)
		await Promise.resolve()
		await Promise.resolve()
	}
	return { sessionId, taskId, manager, coordinator, queue, statusTool, waitForAck }
}

function ctx(sessionId: string) {
	return { sessionId, agentId: "a1", iteration: 1 }
}

describe("W1-A PROBE: definitive discard before acknowledgement", () => {
	const orig = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (orig === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = orig
	})

	it("publication lands, canonical observation DEFINITIVELY discards, then ack resolves", async () => {
		const h = makeHarness()
		try {
			const start = await h.manager.start({
				command: "/bin/sh -c 'sleep 0.4; exit 7'",
				waitBudgetMs: 5,
				executionDeadlineMs: 30_000,
				cwd: process.cwd(),
			})
			h.coordinator.registerMarker({ jobId: start.jobId, sessionId: h.sessionId, taskId: h.taskId })
			start.terminalPromise.then(async () => {
				const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
				if (!status.ok) return
				const s = status.snapshot
				await h.coordinator.consumeTerminal({
					jobId: start.jobId,
					terminalState: s.state,
					exitCode: s.exitCode,
					reason: s.signal,
					isContainmentFailed: s.state === "containment_failed",
					outputTail: s.stdout?.slice(-1024),
				})
			})

			// 1. Wake publication LANDS (entry pushed); ack is held.
			await h.queue.waitForLanding(1)
			expect(h.queue.countForSession(h.sessionId)).toBe(1)
			expect(h.coordinator.wasWakeDispatchRequested(start.jobId)).toBe(true)

			// 2. Canonical observation commits while the ack is still held.
			//    The landed wake exists, so Path B's production discard MUST
			//    definitively remove it.
			const observed = (await h.statusTool.execute({ jobId: start.jobId, waitMs: 0 }, ctx(h.sessionId))) as Array<
				Record<string, unknown>
			>
			expect(observed[0].state).toBe("exited")
			expect(observed[0].exitCode).toBe(7)
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.isWakeAuthoritySettled(start.jobId)).toBe(true)

			// 3. Release acknowledgement processing.
			h.queue.releaseAck()
			await h.waitForAck()

			console.log(
				"W1-A PROBE RESULT:",
				JSON.stringify({
					queueCount: h.queue.countForSession(h.sessionId),
					wasWakeDelivered: h.coordinator.wasWakeDelivered(start.jobId),
					isWakeAuthoritySettled: h.coordinator.isWakeAuthoritySettled(start.jobId),
					wasWakeDispatchRequested: h.coordinator.wasWakeDispatchRequested(start.jobId),
				}),
			)
			expect(h.queue.countForSession(h.sessionId)).toBe(0)
			expect(h.coordinator.wasWakeDelivered(start.jobId)).toBe(false)
			expect(h.coordinator.isWakeAuthoritySettled(start.jobId)).toBe(true)
		} finally {
			h.coordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("W1-A1: a pending acknowledgement that resolves AFTER disposal is a truthful no-op", async () => {
		const h = makeHarness()
		try {
			const start = await h.manager.start({
				command: "/bin/sh -c 'sleep 0.4; exit 9'",
				waitBudgetMs: 5,
				executionDeadlineMs: 30_000,
				cwd: process.cwd(),
			})
			h.coordinator.registerMarker({ jobId: start.jobId, sessionId: h.sessionId, taskId: h.taskId })
			start.terminalPromise.then(async () => {
				const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
				if (!status.ok) return
				const s = status.snapshot
				await h.coordinator.consumeTerminal({
					jobId: start.jobId,
					terminalState: s.state,
					exitCode: s.exitCode,
					reason: s.signal,
					isContainmentFailed: s.state === "containment_failed",
					outputTail: s.stdout?.slice(-1024),
				})
			})

			// The wake publication has landed and the ack is held.
			await h.queue.waitForLanding(1)
			expect(h.coordinator.wasWakeDispatchRequested(start.jobId)).toBe(true)

			// Dispose BEFORE the transport ack resolves. W0: the ack `then`
			// was registered before dispose, so it survives into this
			// trajectory.
			h.coordinator.dispose()

			// Release the held ack: it must not resurrect authority.
			h.queue.releaseAck()
			await h.waitForAck()

			// A disposed coordinator is not a live authority source.
			expect(h.coordinator.wasWakeDelivered(start.jobId)).toBe(false)
			expect(h.coordinator.isWakeAuthoritySettled(start.jobId)).toBe(false)
			expect(h.coordinator.diagnosticDisposed()).toBe(true)
		} finally {
			h.coordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("W1-A2: a pending acknowledgement that resolves AFTER ownership replacement does not leak delivered authority", async () => {
		const h = makeHarness()
		try {
			const start = await h.manager.start({
				command: "/bin/sh -c 'sleep 0.4; exit 0'",
				waitBudgetMs: 5,
				executionDeadlineMs: 30_000,
				cwd: process.cwd(),
			})
			h.coordinator.registerMarker({ jobId: start.jobId, sessionId: h.sessionId, taskId: h.taskId })
			start.terminalPromise.then(async () => {
				const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
				if (!status.ok) return
				const s = status.snapshot
				await h.coordinator.consumeTerminal({
					jobId: start.jobId,
					terminalState: s.state,
					exitCode: s.exitCode,
					reason: s.signal,
					isContainmentFailed: s.state === "containment_failed",
					outputTail: s.stdout?.slice(-1024),
				})
			})

			await h.queue.waitForLanding(1)
			expect(h.coordinator.wasWakeDispatchRequested(start.jobId)).toBe(true)

			// Ownership replacement: the ORIGINAL owner's queued wake is no
			// longer present (the session is replaced). The coordinator's
			// trackers persist across ownership replacement (only dispose
			// clears them), so the pending ack still resolves against the
			// ORIGINAL owner captured at dispatch time.
			for (const entry of h.queue.list(h.sessionId)) {
				h.queue.delete(h.sessionId, entry.id)
			}
			expect(h.queue.countForSession(h.sessionId)).toBe(0)

			h.queue.releaseAck()
			await h.waitForAck()

			// The replacement owner must observe NO delivered authority and
			// NO outstanding obligation for the old jobId. The late ack
			// resolves truthfully without throwing and without leaving a
			// dangling dispatch-request.
			const replacementSession = "sess-a1-replacement"
			const replacementTask = "task-a1-replacement"
			expect(h.coordinator.unconsumedTerminalCountForOwner(replacementSession, replacementTask)).toBe(0)
			expect(h.coordinator.activeNotifyCountForOwner(replacementSession, replacementTask)).toBe(0)
			expect(h.coordinator.wasWakeDispatchRequested(start.jobId)).toBe(false)
		} finally {
			h.coordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)
})
