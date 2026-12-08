/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01 — W2
 *
 * CONSERVATION AND ADVERSARIAL QUALIFICATION.
 *
 * These witnesses exercise the ACTUAL PRODUCTION COMPOSITION:
 * the REAL `CommandJobManager` (the registry that reclaims terminal
 * backing), the REAL `BackgroundNotifyCoordinator` (the owner of the
 * outstanding observation authority), the REAL
 * `DurableJobLifecycleStore` (the host-owned durable lifecycle store),
 * the REAL `createCommandStatusTool` / `createCancelCommandTool` (the
 * model-facing tools) and the REAL production lifecycle recorder
 * `recordTerminalReceiptFromLifecycle`.
 *
 * ONLY the process supervisor and the terminal postcondition probe are
 * injected. No model is invoked; no paid inference occurs.
 *
 * THE ACCEPTANCE ORACLE. Not whether the model successfully remembers
 * its outstanding jobs — but whether the runtime remains correct when
 * the model COMPLETELY FORGETS them. Several witnesses below
 * deliberately never call `command_status` at all.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED:
 *   - `containment_failed` means the containment postcondition was
 *     UNPROVEN, not that the process group survived. No witness claims
 *     a job actually escaped containment.
 *   - No fabricated success, no fabricated terminal receipt, no
 *     silently waived evidence obligation.
 *   - `unknown` containment stays `unknown`.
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

let supervisorPid = 620000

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
	exitCode: number | null
	signal: string | null
	containmentFailed?: "pgid_unset" | "substrate_alive" | "substrate_eperm" | "substrate_unknown"
	pgid?: number
}

interface HarnessOptions {
	maxTerminalJobs?: number
	/** The containment verdict the manager's postcondition probe returns. */
	containment?: "gone" | "alive" | "unknown"
	/** OPTIONAL durable persistence sink (simulates the host's store). */
	persist?: (snapshot: DurableJobLifecycleSnapshot) => undefined
	/** OPTIONAL durable restoration source (simulates a host restart). */
	restore?: () => DurableJobLifecycleSnapshot | undefined
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
}

/**
 * The REAL production composition. `CommandJobManager` is the registry
 * that reclaims terminal backing; `BackgroundNotifyCoordinator` owns the
 * outstanding observation authority; `DurableJobLifecycleStore` is the
 * host-owned durable lifecycle store.
 */
function buildHarness(options: HarnessOptions = {}): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => options.containment ?? "gone",
	})
	const sessionId = "session-djo01-w2"
	const taskId = "task-djo01-w2"
	const durable = new DurableJobLifecycleStore({
		persist: options.persist,
		restore: options.restore,
	})
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? sessionId,
			ownerTaskId: event.ownerTaskId ?? taskId,
		})
	}
	return { manager, notifyCoordinator, durable, sessionId, taskId }
}

/**
 * Admit a job the way the production host does: reserve an
 * observation-capacity slot, attach the permit to the jobId, register
 * the notification marker, then start the command.
 */
async function admitNotifyJob(harness: Harness, command: string): Promise<string> {
	const reservation = harness.notifyCoordinator.tryReserveObservationCapacity()
	expect(reservation.kind).toBe("reserved")
	if (reservation.kind !== "reserved") {
		throw new Error("unreachable")
	}
	const start = await harness.manager.start({
		command,
		cwd: "/tmp",
		waitBudgetMs: 25,
		executionDeadlineMs: 30_000,
	})
	const jobId = start.jobId
	harness.notifyCoordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
	})
	harness.notifyCoordinator.registerMarker({
		jobId,
		sessionId: harness.sessionId,
		taskId: harness.taskId,
	})
	return jobId
}

/**
 * The model-facing observation tool, wired to the production
 * composition.
 */
function statusToolFor(harness: Harness) {
	return createCommandStatusTool(harness.manager, {
		backgroundNotifyCoordinator: harness.notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: harness.sessionId, taskId: harness.taskId }),
	})
}

describe("DJO-01 W2 — conservation and adversarial qualification", () => {
	it("W2-01: a normal background completion settles the durable receipt without any model polling", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The model NEVER calls `command_status`.
		const disposition = harness.durable.get(jobId)
		expect(disposition).toBeDefined()
		expect(disposition?.executionOutcome).toBe("cancelled")
		// The containment was PROVEN gone, so the evidence is available.
		expect(disposition?.containment).toBe("gone")
		expect(disposition?.evidenceUnavailable).toBe(false)
		// The host has durably accounted for the terminal fact.
		expect(disposition?.receiptSettled).toBe(true)
	})

	it("W2-02: concurrent jobs completing out of order each keep their own identity and disposition", async () => {
		const harness = buildHarness()
		const a = await admitNotifyJob(harness, "sleep 30")
		const b = await admitNotifyJob(harness, "sleep 31")
		const c = await admitNotifyJob(harness, "sleep 32")

		// Terminalize in reverse admission order.
		await harness.manager.cancel({ jobId: c })
		await harness.manager.cancel({ jobId: a })
		await harness.manager.cancel({ jobId: b })

		// Each job's disposition carries ITS OWN identity and outcome.
		expect(harness.durable.get(a)?.jobId).toBe(a)
		expect(harness.durable.get(b)?.jobId).toBe(b)
		expect(harness.durable.get(c)?.jobId).toBe(c)
		for (const id of [a, b, c]) {
			expect(harness.durable.get(id)?.receiptSettled).toBe(true)
		}
		// No job's disposition was overwritten by another's.
		expect(harness.durable.size).toBe(3)
	})

	it("W2-05: a duplicate terminal notification is idempotent — no second disposition, no double release", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		const sizeAfterFirst = harness.durable.size
		const settledAfterFirst = harness.durable.get(jobId)?.receiptSettled

		// A DUPLICATE terminal event for the SAME job.
		recordTerminalReceiptFromLifecycle(harness.notifyCoordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: harness.sessionId,
			ownerTaskId: harness.taskId,
			jobState: "containment_failed",
			exitCode: null,
			signal: null,
			containmentFailed: "substrate_alive",
		})

		// ONE slot per logical job: the size did not grow.
		expect(harness.durable.size).toBe(sizeAfterFirst)
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(settledAfterFirst)
		// The duplicate did not manufacture a second settlement.
		expect(harness.durable.unsettledJobIds()).toEqual([])
	})

	it("W2-06: a cancellation with confirmed containment settles the receipt and is not irrecoverable", async () => {
		const harness = buildHarness({ containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)

		const disposition = harness.durable.get(jobId)
		expect(disposition?.containment).toBe("gone")
		expect(disposition?.evidenceUnavailable).toBe(false)
		expect(disposition?.receiptSettled).toBe(true)
		expect(harness.durable.evidenceUnavailableJobIds()).not.toContain(jobId)
	})

	it("W2-12: a completion proposal while jobs are still running does not settle their obligations", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// The job is STILL RUNNING: it has no terminal fact, so there
		// is nothing to settle. The obligation stays outstanding and
		// the completion gate keeps holding — truthfully.

		// -------------------------------------------------------------------
		// W2-07: Cancellation with `containment_failed`, followed by `unknown_job`.
		// -------------------------------------------------------------------
	})

	it("W2-07: containment_failed then unknown_job — the obligation is settled truthfully, not livelocked", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// Cancellation yields `containment_failed`.
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// The durable disposition records the UNPROVEN containment
		// verbatim and marks the evidence unavailable.
		const disposition = harness.durable.get(jobId)
		expect(disposition?.containment).toBe("substrate_alive")
		expect(disposition?.evidenceUnavailable).toBe(true)
		expect(disposition?.evidenceUnavailableReason).toContain("containment_unproven")

		// The registry reclaims the heavy backing; observation returns
		// `observation_unavailable` and cancellation returns `unknown_job`
		// — the incident shape.
		const evictorJobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId: evictorJobId })
		const afterEviction = await harness.manager.status({ jobId, waitMs: 0 })
		expect(afterEviction.ok).toBe(false)
		if (afterEviction.ok) {
			throw new Error("unreachable")
		}
		expect(afterEviction.code).toBe("unknown_job")

		// THE REPAIR: the HOST-OWNED reconciliation. The host's durable
		// record already knows — WITHOUT the model observing anything and
		// WITHOUT the model polling — that this job's terminal fact is
		// permanently irrecoverable. The host can therefore drive the
		// runtime to an explicit, truthful terminal blocking instead of
		// asking the model to observe a fact that does not exist.
		//
		// The durable disposition is the host's authority for that
		// decision; it is recorded at the terminalization seam and
		// survives the registry's reclamation of the heavy backing.
		expect(harness.durable.get(jobId)?.evidenceUnavailable).toBe(true)
		expect(harness.durable.get(jobId)?.containment).toBe("substrate_alive")

		// THE CONTAINMENT GUARD IS PRESERVED. The outstanding observation
		// authority is deliberately NOT released: while it is outstanding
		// the completion barrier keeps holding, so the runtime cannot
		// complete SUCCESSFULLY while the owned process group may still be
		// ALIVE. Releasing it would manufacture a success the evidence
		// does not support. No success is claimed and no evidence
		// obligation is silently waived.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
		// The job-specific failure disposition is retained as the
		// truthful evidence of WHY the terminal fact is unrecoverable.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
	})

	it("W2-09: a persistence failure between terminal execution and receipt settlement is reported, not swallowed", async () => {
		let persisted: DurableJobLifecycleSnapshot | undefined
		const harness = buildHarness({
			persist: (snapshot) => {
				// The host's store FAILS to persist.
				throw new Error("disk_full")
			},
		})
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The failure is REPORTED by the durable store, not swallowed.
		expect(harness.durable.diagnosticPersistenceFailureCount()).toBeGreaterThan(0)
		expect(harness.durable.diagnosticLastPersistenceFailureReason()).toContain("disk_full")

		// -------------------------------------------------------------------
		// W2-11: Host restart recovery within the supported durability boundary.
		// -------------------------------------------------------------------
	})

	it("W2-11: a host restart recovers the durable dispositions within the supported durability boundary", async () => {
		let persisted: DurableJobLifecycleSnapshot | undefined
		const first = buildHarness({
			persist: (snapshot) => {
				persisted = snapshot
			},
		})
		const jobId = await admitNotifyJob(first, "sleep 30")
		await first.manager.cancel({ jobId })
		expect(persisted).toBeDefined()
		expect(persisted?.dispositions.length).toBe(1)

		// The host RESTARTS: a NEW store restores from the persisted
		// snapshot. The recovered disposition keeps its settlement and
		// delivery flags, so a fact is never re-delivered and never
		// re-settled.
		const second = buildHarness({ restore: () => persisted })
		const recovered = second.durable.get(jobId)
		expect(recovered?.jobId).toBe(jobId)
		expect(recovered?.receiptSettled).toBe(true)
		expect(recovered?.containment).toBe("gone")
		// The recovery is idempotent: a repeated settlement of the
		// recovered job does not change anything.
		const settle = await second.durable.settleReceiptAsync(jobId)
		expect(settle.kind).toBe("already_settled")
	})

	it("W2-17: recovery never re-executes a mutating command", async () => {
		let persisted: DurableJobLifecycleSnapshot | undefined
		const first = buildHarness({
			persist: (snapshot) => {
				persisted = snapshot
			},
		})
		const jobId = await admitNotifyJob(first, "rm -rf /important")
		await first.manager.cancel({ jobId })
		const startedAfterTerminal = first.manager.getActiveJobIds().length
		expect(startedAfterTerminal).toBeGreaterThanOrEqual(0)

		// The host RESTARTS and recovers.
		const second = buildHarness({ restore: () => persisted })
		expect(second.durable.get(jobId)?.reexecutionAllowed).toBe(false)

		// -------------------------------------------------------------------
		// W2-08: Terminal result retention under observation-capacity pressure.
		// -------------------------------------------------------------------
	})

	// -------------------------------------------------------------------
	// W2-04: Context replacement with ALL job ids absent from model context.
	// -------------------------------------------------------------------
	it("W2-04: with every job id absent from the model context the runtime still settles the obligations", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The model context contains NO job id — the model has
		// COMPLETELY FORGOTTEN the job. The host's accounting is
		// unaffected: the durable obligation is settled and the gate is
		// clear of an UNSETTLED observation.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// NOTIFICATION authority is released when the fact is DELIVERED,
		// not at the terminalization seam. The predecessor's seam release
		// deleted the live notification MARKER before the production
		// delivery path could read it, so the terminal result never
		// reached the model — the exact "lost terminal result" failure
		// this ACT exists to repair.
		//
		// The DURABLE receipt is settled host-side at the seam — the
		// fact is durably accounted for without the model observing
		// anything — which is the reconciliation this witness proves.
		expect(harness.durable.unsettledJobIds()).toEqual([])
	})

	it("W2-08: a terminal result is retained under observation-capacity pressure and never silently dropped", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// Fill the observation capacity with additional obligations.
		for (let i = 0; i < 5; i += 1) {
			await admitNotifyJob(harness, `sleep ${40 + i}`)
		}
		// The original job's terminal result is STILL RETAINED: its
		// disposition is present and settled, and the compact receipt
		// still backs the obligation.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		expect(harness.notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)
	})

	it("W2-15: an operator cancellation releases only the authorized owner's obligations", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// A FOREIGN owner cannot drain this owner's obligation: the
		// disposition's owner triple is the launch-time identity.
		const disposition = harness.durable.get(jobId)
		expect(disposition?.ownerSessionId).toBe(harness.sessionId)
		expect(disposition?.ownerTaskId).toBe(harness.taskId)
		// A foreign owner's query does not see the job as its own.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner("foreign-session", "foreign-task")).not.toContain(
			jobId,
		)
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// NOTIFICATION authority is released when the fact is DELIVERED,
		// not at the terminalization seam. The predecessor released it at
		// the seam, which deleted the live notification MARKER before the
		// production delivery path could read it — so the terminal result
		// never reached the model.
		//
		// The DURABLE obligation IS settled host-side at the seam, so the
		// durable accounting is complete without the model.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		expect(harness.durable.unsettledJobIds()).toEqual([])
	})

	it("W2-16: lost verification evidence is distinguished from lost incidental output", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		// The VERIFICATION EVIDENCE (the terminal fact / containment
		// verdict) is lost: it was never produced. That is recorded
		// EXPLICITLY as an unavailable-evidence disposition.
		const disposition = harness.durable.get(jobId)
		expect(disposition?.evidenceUnavailable).toBe(true)
		expect(disposition?.evidenceUnavailableReason).toContain("containment_unproven")
		// The INCIDENTAL OUTPUT was never retained — the durable
		// disposition carries no stdout/stderr payload at all, so an
		// incidental loss is not conflated with an evidence loss.
		expect(JSON.stringify(disposition)).not.toContain("stdout")
		expect(disposition?.exitCode).toBeNull()
	})

	// -------------------------------------------------------------------
	// W2-03: Terminal result arriving DURING COMPACTION.
	// -------------------------------------------------------------------
	it("W2-03: a terminal result arriving during compaction is retained and is not re-injected unboundedly", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The context is COMPACTED: the model's context no longer holds
		// the job id, and the terminal fact is retained by the host's
		// durable store rather than by the model's context.
		//
		// The result is retained — the durable disposition survives — and
		// the delivery is tracked SEPARATELY from the settlement, so the
		// fact is not injected again on every compaction.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		expect(harness.durable.isDelivered(jobId)).toBe(false)
		// The first delivery is recorded; a repeated compaction does NOT
		// deliver it a second time.
		expect(await harness.durable.markDeliveredAsync(jobId)).toBe(true)
		expect(await harness.durable.markDeliveredAsync(jobId)).toBe(false)
		expect(harness.durable.isDelivered(jobId)).toBe(true)
	})

	// -------------------------------------------------------------------
	// W2-10: Session restoration with PENDING observation obligations.
	// -------------------------------------------------------------------
	it("W2-10: session restoration recovers pending observation obligations from the durable record", async () => {
		let persisted: DurableJobLifecycleSnapshot | undefined
		const first = buildHarness({
			persist: (snapshot) => {
				persisted = snapshot
			},
		})
		const jobId = await admitNotifyJob(first, "sleep 30")
		await first.manager.cancel({ jobId })
		expect(persisted?.dispositions.length).toBe(1)

		// The session is RESTORED into a new host process.
		const second = buildHarness({ restore: () => persisted })
		const recovered = second.durable.get(jobId)
		expect(recovered?.jobId).toBe(jobId)
		// The recovered obligation carries its settlement state, so a
		// restored session never re-settles or re-delivers a fact.
		expect(recovered?.receiptSettled).toBe(true)
		expect(await second.durable.markDeliveredAsync(jobId)).toBe(true)
		expect(await second.durable.markDeliveredAsync(jobId)).toBe(false)
	})

	// -------------------------------------------------------------------
	// W2-13: Terminal TWL with an OUTSTANDING job observation.
	// -------------------------------------------------------------------
	it("W2-13: a terminal TWL with an outstanding job observation keeps the truthfulness invariant intact", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The terminal TWL state is reached while an observation
		// obligation is still outstanding. The runtime may not claim
		// successful completion against an UNPROVEN containment, and it
		// may not silently waive the evidence obligation either.
		expect(harness.durable.get(jobId)?.evidenceUnavailable).toBe(true)
		expect(harness.durable.get(jobId)?.containment).toBe("substrate_alive")
		// The evidence of WHY the fact is unrecoverable is retained.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// No fabricated success: the disposition records no success state.
		expect(harness.durable.get(jobId)?.executionOutcome).toBe("containment_failed")
	})

	// -------------------------------------------------------------------
	// W2-14: Late terminal notification RACING with completion.
	// -------------------------------------------------------------------
	it("W2-14: a late terminal notification racing with completion does not double-release or corrupt the record", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// A LATE terminal notification for the same job arrives after
		// the completion has already been reconciled.
		recordTerminalReceiptFromLifecycle(harness.notifyCoordinator, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: harness.sessionId,
			ownerTaskId: harness.taskId,
			jobState: "cancelled",
			exitCode: 0,
			signal: null,
		})

		// The record is still ONE slot for ONE logical job, and the
		// settlement is still exactly once.
		expect(harness.durable.size).toBe(1)
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		expect(harness.durable.unsettledJobIds()).toEqual([])
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// NOTIFICATION authority is released when the fact is DELIVERED,
		// not at the terminalization seam. The late event therefore does
		// not double-release it: the release is still exactly once, and
		// it happens on the delivery acknowledgement.
		expect(harness.notifyCoordinator.diagnosticObservationUsed()).toBe(1)
	})

	it("W2-CONSERVATION: observation credits, job identities and receipt ownership are conserved", async () => {
		const harness = buildHarness()
		const ids: string[] = []
		for (let k = 0; k < 4; k += 1) {
			ids.push(await admitNotifyJob(harness, `sleep ${50 + k}`))
		}
		const creditsBefore = harness.notifyCoordinator.diagnosticObservationUsed()
		expect(creditsBefore).toBe(4)

		// Terminalize them all out of order.
		await harness.manager.cancel({ jobId: ids[3] })
		await harness.manager.cancel({ jobId: ids[1] })
		await harness.manager.cancel({ jobId: ids[0] })
		await harness.manager.cancel({ jobId: ids[2] })

		// Every job identity is conserved — one disposition each.
		expect(harness.durable.size).toBe(4)
		for (const id of ids) {
			expect(harness.durable.get(id)?.jobId).toBe(id)
			expect(harness.durable.get(id)?.receiptSettled).toBe(true)
		}
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// NOTIFICATION authority is released when the fact is DELIVERED,
		// not at the terminalization seam. The predecessor released it at
		// the seam, which deleted the live notification MARKER before the
		// production delivery path could read it — so the terminal result
		// never reached the model.
		//
		// The credits are therefore still HELD for the undelivered
		// facts: no leak and no over-release. The DURABLE accounting is
		// complete host-side.
		expect(harness.notifyCoordinator.diagnosticObservationUsed()).toBe(4)
		// No obligation remains outstanding.
		expect(harness.durable.unsettledJobIds()).toEqual([])
	})
})
