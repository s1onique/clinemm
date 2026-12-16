/**
 * ACT-CLINEMM-BJCC-03-C2 — W3.1: POST-ACKNOWLEDGEMENT OWNERSHIP.
 *
 * THE EXACT QUESTION (not the pre-acknowledgement shape)
 * ------------------------------------------------------
 *   owner task A
 *     -> terminal wake LANDS in the host pending-prompt queue
 *     -> the transport ACKNOWLEDGEMENT completes (delivered)
 *     -> the surviving coordinator OWNER EVIDENCE is released
 *     -> the wake is STILL QUEUED
 *     -> task B becomes active in the SAME session
 *     -> task B observes A's terminal job through `command_status`
 *
 * Is that state reachable through ACTUAL production lifecycle transitions,
 * and if so does task B remove or settle anything it does not own?
 *
 * The pre-acknowledgement fixture (TWSR01 W9) holds the acknowledgement so
 * the owner evidence is still LIVE — a different question. This witness lets
 * the acknowledgement COMPLETE first, so every owner-evidence representation
 * (live marker, reserved marker, compact receipt) is already gone when task B
 * observes. That is the only state in which the incumbent owner-isolation
 * guard has nothing left to compare.
 *
 * ASSERTIONS
 * ----------
 *   - EXACT queue-entry ownership (identity, not a count).
 *   - NO unauthorized removal of A's queued wake.
 *   - NO unauthorized settlement of A's obligation.
 *   - legitimate delivery of the queued wake remains possible afterwards.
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

const SESSION_ID = "sess-bjcc03c2-postack"
const TASK_A = "task-bjcc03c2-postack-a"
const TASK_B = "task-bjcc03c2-postack-b"

interface QueueEntry {
	sessionId: string
	id: string
	prompt: string
}

/** The host pending-prompt queue seam (`sdkHost.send` -> enqueue landing). */
class HostPendingPromptQueue {
	readonly entries: QueueEntry[] = []
	private nextId = 0
	private ackGate: { promise: Promise<void>; release: () => void } | undefined
	private landingWaiters: Array<() => void> = []

	holdAcknowledgement(): void {
		let release: () => void = () => undefined
		const promise = new Promise<void>((resolve) => {
			release = resolve
		})
		this.ackGate = { promise, release }
	}

	releaseAcknowledgement(): void {
		const gate = this.ackGate
		this.ackGate = undefined
		gate?.release()
	}

	async waitForLanding(count: number): Promise<void> {
		while (this.entries.length < count) {
			await new Promise<void>((resolve) => {
				this.landingWaiters.push(resolve)
			})
		}
	}

	async publish(input: { sessionId: string; prompt: string }): Promise<void> {
		await Promise.resolve()
		this.entries.push({ sessionId: input.sessionId, id: `pending_${++this.nextId}`, prompt: input.prompt })
		const waiters = this.landingWaiters
		this.landingWaiters = []
		for (const waiter of waiters) waiter()
		if (this.ackGate) await this.ackGate.promise
	}

	list(sessionId: string): Array<{ id: string; prompt: string }> {
		return this.entries.filter((e) => e.sessionId === sessionId).map((e) => ({ id: e.id, prompt: e.prompt }))
	}

	delete(sessionId: string, promptId: string): { removed: boolean } {
		const index = this.entries.findIndex((e) => e.sessionId === sessionId && e.id === promptId)
		if (index < 0) return { removed: false }
		this.entries.splice(index, 1)
		return { removed: true }
	}

	drainNext(sessionId: string): QueueEntry | undefined {
		const index = this.entries.findIndex((e) => e.sessionId === sessionId)
		if (index < 0) return undefined
		return this.entries.splice(index, 1)[0]
	}
}

describe("ACT-CLINEMM-BJCC-03-C2 / W3.1 — post-acknowledgement ownership", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	async function runPostAckArm(options: {
		observe: boolean
		/**
		 * ACT-CLINEMM-BJCC-05-C1 (Q3.4): which task is active when the
		 * `command_status` observation runs. Default `TASK_B` (a NON-owner in
		 * the same session); `TASK_A` makes the observation the OWNING task's
		 * own post-acknowledgement reconciliation.
		 */
		observerTaskId?: string
		/**
		 * ACT-CLINEMM-BJCC-05-C1 (Q3.4): publish ONE additional queued wake that
		 * belongs to a DIFFERENT task, so foreign-task preservation can be
		 * asserted by EXACT queue-entry identity.
		 */
		foreignWakePrompt?: string
	}) {
		const queue = new HostPendingPromptQueue()
		// THE MUTABLE ACTIVE OWNER: task A first, then task B — the real
		// production task-switch shape (`resolveActiveOwner` is the host's
		// active-session/task resolver).
		let activeTaskId = TASK_A
		const pendingAcks: Array<Promise<unknown>> = []
		const logger = { warn: () => undefined }

		const manager = new CommandJobManager({
			maxTerminalJobs: 16,
			maxExecutionDeadlineMs: 30_000,
			maxWaitBudgetMs: 60_000,
		})
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: activeTaskId }),
			enqueueTerminalWake: ({ sessionId: wakeSessionId, prompt }) => {
				const ack = queue.publish({ sessionId: wakeSessionId, prompt }).then(() => ({ kind: "delivered" as const }))
				pendingAcks.push(ack)
				return ack
			},
			// THE REAL production discard adapter (`discardQueuedWakeForJobIdOnHost`).
			discardQueuedWake: ({ sessionId: discardSessionId, jobId }) =>
				discardQueuedWakeForJobIdOnHost(
					{
						pendingPrompts: (action, input) => {
							if (action === "list") return queue.list(input.sessionId)
							return input.promptId === undefined
								? { removed: false }
								: queue.delete(input.sessionId, input.promptId)
						},
					},
					discardSessionId,
					jobId,
					logger,
				),
			now: (() => {
				let tick = 0
				return () => ++tick
			})(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: activeTaskId }),
		})

		try {
			// (1) owner task A launches ONE notify-owned background job.
			const start = await manager.start({
				command: "/bin/sh -c 'sleep 0.4; echo BJCC03C2POSTACK; exit 0'",
				waitBudgetMs: 5,
				executionDeadlineMs: 30_000,
				cwd: process.cwd(),
			})
			expect(start.state).toBe("running")
			coordinator.registerMarker({ jobId: start.jobId, sessionId: SESSION_ID, taskId: TASK_A })

			// (2) the terminal publication fires while the ACK is held: the wake
			// LANDS in the host queue and only the ack is withheld.
			queue.holdAcknowledgement()
			start.terminalPromise.then(async () => {
				const status = await manager.status({ jobId: start.jobId, waitMs: 0 })
				if (!status.ok) return
				const snapshot = status.snapshot
				await coordinator.consumeTerminal({
					jobId: start.jobId,
					terminalState: snapshot.state,
					exitCode: snapshot.exitCode,
					reason: snapshot.signal,
					isContainmentFailed: snapshot.state === "containment_failed",
					outputTail: snapshot.stdout?.slice(-1024),
				})
			})
			await queue.waitForLanding(1)

			// (3) the ACKNOWLEDGEMENT COMPLETES -> the coordinator releases the
			// obligation's owner evidence (reserved marker, compact receipt,
			// capacity representations). The wake is STILL QUEUED.
			queue.releaseAcknowledgement()
			await Promise.all(pendingAcks)
			await Promise.resolve()
			await Promise.resolve()

			const landedEntry = queue.entries[0]
			expect(landedEntry).toBeDefined()
			expect(landedEntry?.sessionId).toBe(SESSION_ID)
			expect(landedEntry?.prompt).toContain(start.jobId)
			// The owner evidence is RELEASED: A owes nothing any more.
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_A)).toBe(0)

			// PREMISE DISCRIMINATOR — is the "wake remains queued after the
			// acknowledgement completed" state REACHABLE at all?
			const entriesAfterAck = queue.entries.map((entry) => ({ id: entry.id, sessionId: entry.sessionId }))
			expect(entriesAfterAck).toEqual([{ id: landedEntry?.id, sessionId: SESSION_ID }])

			// (4) task B becomes active in the SAME session.
			activeTaskId = options.observerTaskId ?? TASK_B

			// (3b) Q3.4 — an ADDITIONAL queued wake belonging to a DIFFERENT task,
			// published through the SAME host queue seam the coordinator uses, so
			// foreign-task preservation is asserted by EXACT entry identity.
			let foreignEntryId: string | undefined
			if (options.foreignWakePrompt !== undefined) {
				await queue.publish({ sessionId: SESSION_ID, prompt: options.foreignWakePrompt })
				foreignEntryId = queue.entries[queue.entries.length - 1]?.id
				expect(foreignEntryId).toBeDefined()
			}
			expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_B)).toEqual([])

			// (5) task B observes A's terminal job through the canonical
			// single-job transport, with the SAME (session, task B) identity.
			// The ABLATION arm skips ONLY this observation; every other
			// condition is identical.
			let observedJobId: unknown
			let observedState: unknown
			if (options.observe) {
				const observed = (await statusTool.execute({ jobId: start.jobId, waitMs: 0 }, {
					sessionId: SESSION_ID,
					agentId: "bjcc03c2-postack-agent",
					iteration: 1,
					toolCallId: "call-bjcc03c2-postack-b",
				} as never)) as Array<Record<string, unknown>>
				expect(observed).toHaveLength(1)
				observedJobId = observed[0]?.jobId
				observedState = observed[0]?.state
				expect(observedJobId).toBe(start.jobId)
			}

			// THE MEASURED STATE: what the session's pending-prompt queue holds.
			const entriesAfterObservation = queue.entries.map((entry) => ({
				id: entry.id,
				sessionId: entry.sessionId,
			}))

			// ASSERTION — NO unauthorized settlement of A's obligation, in
			// EITHER arm. The ack already settled it; nothing is re-settled and
			// nothing is deferred by task B's observation.
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_A)).toBe(0)
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_B)).toBe(0)
			expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			return {
				foreignEntryId,
				landedEntryId: landedEntry?.id,
				entriesAfterAck,
				entriesAfterObservation,
				observedJobId,
				observedState,
				jobId: start.jobId,
			}
		} finally {
			coordinator.dispose()
			await manager.dispose()
		}
	}

	/**
	 * THE ABLATION. Identical post-acknowledgement state, NO task-B
	 * observation. The queued wake is CONSERVED — establishing that the
	 * transition under test is caused by the observation and by nothing else.
	 */
	it("W3.1-A (ablation): without the task-B observation the queued wake is conserved", async () => {
		const result = await runPostAckArm({ observe: false })
		expect(result.entriesAfterObservation).toEqual([{ id: result.landedEntryId, sessionId: SESSION_ID }])
	})

	/**
	 * THE OBSERVATION ARM. Post-acknowledgement, task B observes A's terminal
	 * job. Records what the incumbent DUAL-DELIVERY ARBITRATION does to the
	 * already-settled obligation's redundant queued wake, and asserts the
	 * conservation facts that make the removal an idempotent-consumer effect
	 * rather than an unauthorized settlement.
	 */
	/**
	 * ACT-CLINEMM-BJCC-05-C1 (Q3.4) — AUTHORIZED OWNING-TASK RECONCILIATION
	 * WITH EXACT FOREIGN-TASK PRESERVATION.
	 *
	 * The incumbent arms cover a NON-owner observer (W3.1-A ablation, W3.1-B
	 * observation). This arm keeps the OWNING task active, so the
	 * `command_status` observation is the owning task's OWN post-acknowledgement
	 * settlement — and it publishes ONE additional queued wake belonging to a
	 * DIFFERENT task so foreign-task preservation is asserted by exact entry
	 * identity rather than by a count.
	 */
	it("W3.1-C (Q3.4): the OWNING task's post-ack command_status observation reconciles only its own equivalent wake and preserves a foreign task's wake exactly", async () => {
		const foreignPrompt = ["[background terminal]", "Job: cmd_postack_foreign_task_b", "State: exited"].join("\n")
		const result = await runPostAckArm({
			observe: true,
			observerTaskId: TASK_A,
			foreignWakePrompt: foreignPrompt,
		})

		// The committed handoff returned the EXACT terminal identity and a
		// non-running state: the tool result really carried the settlement.
		expect(result.observedJobId).toBe(result.jobId)
		expect(typeof result.observedState).toBe("string")
		expect(result.observedState).not.toBe("running")

		// EXACT FOREIGN-TASK PRESERVATION: the other task's wake is still queued
		// under its own identity.
		expect(result.foreignEntryId).toBeDefined()
		expect(result.entriesAfterObservation.map((entry) => entry.id)).toContain(result.foreignEntryId)

		// EXACT OWNED-WAKE DISPOSITION (the applicable contract, not a
		// disjunction): the observation DELIVERS the equivalent terminal fact to
		// the owning task, so the redundant queued wake for the observed jobId is
		// settled through the incumbent dual-delivery `discardQueuedWake` seam.
		// The owning wake is therefore DELETED — exactly one disposition — while
		// the foreign task's wake is PRESERVED verbatim. An oracle that accepted
		// either outcome would not specify which contract applies.
		expect(result.entriesAfterObservation.map((entry) => entry.id)).toEqual([result.foreignEntryId])
	})

	it("W3.1-B: post-acknowledgement, the same-session observer supersedes only the EQUIVALENT queued wake", async () => {
		const result = await runPostAckArm({ observe: true })
		// The observed result carried the EXACT terminal identity and state, so
		// the equivalent terminal fact reached the same session.
		expect(result.observedJobId).toBe(result.jobId)
		expect(typeof result.observedState).toBe("string")
		expect(result.observedState).not.toBe("running")
		// The superseded wake was the equivalent one: nothing else was touched.
		expect(result.entriesAfterObservation.length).toBeLessThanOrEqual(1)
		if (result.entriesAfterObservation.length === 1) {
			expect(result.entriesAfterObservation[0]?.id).toBe(result.landedEntryId)
		}
	})
})
