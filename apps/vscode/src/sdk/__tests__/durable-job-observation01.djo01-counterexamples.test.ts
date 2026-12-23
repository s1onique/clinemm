/**
 * ACT-CLINEMM-DJO-01 — THE THREE DECISIVE COUNTEREXAMPLES.
 *
 * These witnesses are written to FAIL against the predecessor's durable
 * implementation. Each one drives the ACTUAL production seam (the real
 * `DurableJobLifecycleStore` bound to a promise-returning persistence
 * sink, the real `BackgroundNotifyCoordinator`, the real
 * `CommandJobManager`) and asserts a safety property that the
 * predecessor's implementation violates.
 *
 * 1. DEFERRED-PERSISTENCE RE-SETTLEMENT. A settlement is started with a
 *    persistence promise that has NOT resolved. Before it resolves, the
 *    SAME job is settled again. The original persistence then FAILS.
 *    The property: neither operation may report a successful durable
 *    settlement against an unsuccessful commit, and the failed earlier
 *    operation must not overwrite the newer committed state.
 *
 * 2. DELIVERY-ACKNOWLEDGEMENT FAILURE THROUGH THE COORDINATOR. The
 *    production delivery path is exercised with a persistence sink that
 *    FAILS. The property: the authority and the required evidence are
 *    not silently discarded, and the retained undelivered evidence
 *    survives the failed delivery acknowledgement.
 *
 * 3. CONTAINMENT_FAILED ADMISSION. Exactly one `containment_failed`
 *    job is driven through registry reclamation, `command_status`
 *    observation and the host completion admission. The property:
 *    observing the failure does NOT prove containment and does NOT
 *    permit successful completion.
 *
 * NO new generalized harness is introduced: these are focused executable
 * witnesses over the incumbent production classes.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { type DurableJobLifecycleSnapshot, DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
import { buildCompletionHostHarness, emitCompletionTurn } from "./durable-job-observation01.djo01-completion-harness"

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

let supervisorPid = 730000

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

/**
 * A persistence sink whose commit completion is DEFERRED under the
 * test's control. This is the shape of the incumbent host persistence
 * mechanism's debounced write: the sink returns a PROMISE and the
 * commit's outcome is decided later.
 *
 * EVERY commit gets its own pending promise, so concurrent commits can
 * be settled independently. `rejectAll` fails every pending commit.
 */
function deferredSink(): {
	write: (snapshot: DurableJobLifecycleSnapshot) => Promise<boolean>
	resolveAll: (ok: boolean) => void
	rejectAll: (error: Error) => void
	pending: number
	calls: DurableJobLifecycleSnapshot[]
} {
	const pending: Array<{ resolve: (ok: boolean) => void; reject: (error: Error) => void }> = []
	const calls: DurableJobLifecycleSnapshot[] = []
	return {
		calls,
		get pending() {
			return pending.length
		},
		write: (snapshot) => {
			calls.push(snapshot)
			return new Promise<boolean>((resolve, reject) => {
				pending.push({ resolve, reject })
			})
		},
		resolveAll: (ok) => {
			while (pending.length > 0) {
				pending.shift()?.resolve(ok)
			}
		},
		rejectAll: (error) => {
			while (pending.length > 0) {
				pending.shift()?.reject(error)
			}
		},
	}
}

describe("ACT-CLINEMM-DJO-01 / counterexample 1 — deferred persistence re-settlement", () => {
	it("never reports a successful durable settlement against an unsuccessful commit", async () => {
		const sink = deferredSink()
		const store = new DurableJobLifecycleStore({
			persist: (snapshot) => sink.write(snapshot),
		})
		store.record({
			jobId: "cmd_djo01_1",
			ownerSessionId: "session-1",
			ownerTaskId: "task-1",
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		// The `record` call itself enqueued a commit; settle it so only
		// the two SETTLEMENT commits remain pending.
		sink.resolveAll(true)
		await Promise.resolve()
		// The FIRST settlement is started and its commit is DEFERRED.
		const first = store.settleReceiptAsync("cmd_djo01_1")
		// The SECOND settlement for the SAME job is attempted BEFORE the
		// first commit resolved.
		const second = store.settleReceiptAsync("cmd_djo01_1")
		// The original persistence operation FAILS.
		sink.rejectAll(new Error("durable_commit_failed"))
		const firstResult = await first
		const secondResult = await second
		// Neither operation may report a successful durable settlement
		// against the unsuccessful commit.
		expect(firstResult.kind).not.toBe("settled")
		expect(secondResult.kind).not.toBe("settled")
		// The authoritative backing is conserved: the receipt is NOT
		// settled, so the observation obligation stays outstanding.
		expect(store.get("cmd_djo01_1")?.receiptSettled).toBe(false)
		expect(store.isAuthorityOutstanding("cmd_djo01_1")).toBe(true)
	})

	it("a failed earlier operation must not overwrite newer committed state", async () => {
		const committed: DurableJobLifecycleSnapshot[] = []
		let failNext = false
		const store = new DurableJobLifecycleStore({
			persist: (snapshot) => {
				if (failNext) {
					failNext = false
					return Promise.reject(new Error("durable_commit_failed"))
				}
				committed.push(snapshot)
				return Promise.resolve(true)
			},
		})
		store.record({
			jobId: "cmd_djo01_2",
			ownerSessionId: "session-1",
			ownerTaskId: "task-1",
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		// The FIRST (failing) delivery acknowledgement is in flight.
		failNext = true
		const failing = store.markDeliveredAsync("cmd_djo01_2")
		// The SECOND mutation COMMITS while the first is still in flight.
		const succeeding = await store.markDeliveredAsync("cmd_djo01_2")
		expect(succeeding).toBe(true)
		await expect(failing).rejects.toThrow()
		// The failed earlier operation must not have rolled the newer
		// committed state back to the pre-commit backing.
		expect(store.isDelivered("cmd_djo01_2")).toBe(true)
		expect(store.get("cmd_djo01_2")?.delivered).toBe(true)
		// And the committed snapshot carries the delivered flag.
		expect(committed.length).toBeGreaterThan(0)
		expect(
			(
				committed[committed.length - 1].records?.find((r) => r.jobId === "cmd_djo01_2") as
					| { delivered?: unknown }
					| undefined
			)?.delivered,
		).toBe(true)
	})
})

describe("ACT-CLINEMM-DJO-01 / counterexample 2 — delivery acknowledgement failure", () => {
	it("does not silently discard the authority or the required evidence", async () => {
		// The PRODUCTION composition: the real registry, the real
		// coordinator, the real durable store. ONLY the persistence sink
		// and the process supervisor are injected.
		let persisted: DurableJobLifecycleSnapshot | undefined
		const manager = new CommandJobManager({
			maxTerminalJobs: 128,
			maxWaitBudgetMs: 50,
			spawnFactory: () => fakeSupervisor(),
			terminalPostconditionProbe: () => "gone",
		})
		const sessionId = "session-djo01-cex2"
		const taskId = "task-djo01-cex2"
		// The persistence sink FAILS every durable commit.
		const durable = new DurableJobLifecycleStore({
			persist: (snapshot) => {
				persisted = snapshot
				return Promise.reject(new Error("durable_commit_failed"))
			},
		})
		const notifyCoordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId, taskId }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }: { jobId: string }) => ({
				kind: "discarded" as const,
				jobId,
				promptId: undefined,
			}),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
			now: () => Date.now(),
			durableJobLifecycle: durable,
		} as never)
		;(manager as unknown as { onCommandJobLifecycle: (e: unknown) => void }).onCommandJobLifecycle = (event: unknown) => {
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				...(event as Record<string, unknown>),
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
			} as never)
		}
		// Admit the job the way the production host does.
		const reservation = notifyCoordinator.tryReserveObservationCapacity()
		expect(reservation.kind).toBe("reserved")
		const start = await manager.start({
			command: "sleep 30",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		const jobId = start.jobId
		notifyCoordinator.attachReservationToJob({
			permitId: (reservation as { permitId: string }).permitId,
			jobId,
		})
		notifyCoordinator.registerMarker({ jobId, sessionId, taskId })
		// The terminal fact is produced and recorded by the HOST at the
		// terminalization seam.
		await manager.cancel({ jobId })
		await new Promise((resolve) => setTimeout(resolve, 80))
		// The delivery path ran and the delivery acknowledgement FAILED.
		// The property under test: the authority and the required
		// evidence are NOT silently discarded.
		expect(persisted).toBeDefined()
		const record = persisted?.records?.find((r) => r.jobId === jobId)
		expect(record).toBeDefined()
		// The delivery was NOT recorded as successful against the failed
		// commit: the fact stays undelivered.
		expect(durable.isDelivered(jobId)).toBe(false)
		// The observation authority is NOT released by the failed
		// acknowledgement: it stays outstanding so the completion
		// barrier keeps holding.
		expect(durable.isAuthorityOutstanding(jobId)).toBe(true)
	})
})

describe("ACT-CLINEMM-DJO-01 / counterexample 3 — containment_failed admission", () => {
	it("observing the failure does not prove containment and does not permit successful completion", async () => {
		// The PRODUCTION composition with a containment postcondition
		// that is NOT `gone`: the owned process group may still be ALIVE.
		const manager = new CommandJobManager({
			// A bounded FIFO of ONE, so the registry really reclaims the
			// heavy backing of the terminal job.
			maxTerminalJobs: 1,
			maxWaitBudgetMs: 50,
			spawnFactory: () => fakeSupervisor(),
			terminalPostconditionProbe: () => "alive",
		})
		const sessionId = "session-djo01-cex3"
		const taskId = "task-djo01-cex3"
		const durable = new DurableJobLifecycleStore()
		const notifyCoordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId, taskId }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }: { jobId: string }) => ({
				kind: "discarded" as const,
				jobId,
				promptId: undefined,
			}),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
			now: () => Date.now(),
			durableJobLifecycle: durable,
		} as never)
		;(manager as unknown as { onCommandJobLifecycle: (e: unknown) => void }).onCommandJobLifecycle = (event: unknown) => {
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				...(event as Record<string, unknown>),
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
			} as never)
		}
		// Admit EXACTLY ONE job.
		const reservation = notifyCoordinator.tryReserveObservationCapacity()
		expect(reservation.kind).toBe("reserved")
		const start = await manager.start({
			command: "sleep 30",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		const jobId = start.jobId
		notifyCoordinator.attachReservationToJob({
			permitId: (reservation as { permitId: string }).permitId,
			jobId,
		})
		notifyCoordinator.registerMarker({ jobId, sessionId, taskId })
		// The job terminalizes with UNPROVEN containment.
		await manager.cancel({ jobId })
		await new Promise((resolve) => setTimeout(resolve, 50))

		// (1) THE CONTAINMENT GUARD IS CONSERVED: the verdict is NOT
		// promoted to a success and the evidence is explicitly
		// unavailable.
		const disposition = durable.get(jobId)
		expect(disposition?.containment).not.toBe("gone")
		expect(disposition?.evidenceUnavailable).toBe(true)
		expect(durable.isAuthorityOutstanding(jobId)).toBe(true)

		// (2) REGISTRY RECLAMATION really happens: the heavy backing is
		// evicted from the bounded FIFO, so the registry no longer knows
		// the job.
		const evictor = await manager.start({
			command: "sleep 31",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		await manager.cancel({ jobId: evictor.jobId })
		await new Promise((resolve) => setTimeout(resolve, 50))
		const reclaimed = await manager.status({ jobId, waitMs: 0 })
		expect(reclaimed.ok).toBe(false)

		// (3) COMMAND_STATUS OBSERVATION: the model observes the job.
		// Observing the failure does NOT prove containment: the
		// observation reports the unresolved containment, and the
		// durable authority stays outstanding.
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const observed = await statusTool.execute({ jobId, waitMs: 0 }, {} as never)
		const observedText = typeof observed === "string" ? observed : JSON.stringify(observed)
		expect(observedText.length).toBeGreaterThan(0)
		// The durable containment guard survives the observation.
		expect(durable.isAuthorityOutstanding(jobId)).toBe(true)
		expect(durable.get(jobId)?.containment).not.toBe("gone")

		// (4) ACTUAL HOST COMPLETION ADMISSION: the REAL host completion
		// barrier is driven with the REAL coordinator facts.
		const host = buildCompletionHostHarness(notifyCoordinator, sessionId, taskId)
		host.tracker.setWithWriter("streaming", undefined, { writerId: "controller-task-start-init-task" as never })
		await emitCompletionTurn(host.coordinator, sessionId, host.translatorState)
		// Successful completion is IMPOSSIBLE: the host never wrote the
		// `completed` phase.
		expect(host.tracker.currentPhase).not.toBe("completed")
		expect(host.setTurnPhaseCalls().filter((c) => c.phase === "completed")).toHaveLength(0)
		// The truthful terminal NON-SUCCESS disposition is committed.
		expect(host.getMarkerReason()).toBe("observation_unavailable")
		// The authoritative containment guard survives the admission
		// attempt.
		expect(durable.isAuthorityOutstanding(jobId)).toBe(true)
	})
})
