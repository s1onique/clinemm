/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01 — W3
 *
 * MINIMAL DIAGNOSTICS AND DELIVERY WITNESSES.
 *
 * These witnesses establish the four facts the ACT requires the
 * diagnostics to support, against the ACTUAL PRODUCTION COMPOSITION:
 *
 *   1. LIFECYCLE CONSERVATION — every admitted job's lifecycle
 *      disposition is accounted for by the host, exactly once.
 *   2. RECEIPT DURABILITY — the durable settlement survives the
 *      registry's reclamation of the heavy backing, within the
 *      supported persistence boundary.
 *   3. AUTOMATIC RECONCILIATION — the host reconciles the terminal
 *      result WITHOUT the model polling, remembering a job id, or
 *      acknowledging a bookkeeping obligation.
 *   4. INFERENCE AVOIDED — no repeated inference is spent over
 *      unchanged, non-actionable observation state.
 *
 * The diagnostics are an EXTENSION of the incumbent seam: the existing
 * `recordNotifyDecision` audit sink and the existing durable store's
 * own counters. NO new telemetry subsystem is created.
 *
 * ONLY the process supervisor and the terminal postcondition probe are
 * injected. No model is invoked; no paid inference occurs.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	type NotifyDecisionRecord,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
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

let supervisorPid = 630000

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

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	decisions: NotifyDecisionRecord[]
	sessionId: string
	taskId: string
}

function buildHarness(
	options: {
		maxTerminalJobs?: number
		containment?: "gone" | "alive"
		persist?: (snapshot: DurableJobLifecycleSnapshot) => undefined
	} = {},
): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => options.containment ?? "gone",
	})
	const sessionId = "session-djo01-w3"
	const taskId = "task-djo01-w3"
	const decisions: NotifyDecisionRecord[] = []
	const durable = new DurableJobLifecycleStore({ persist: options.persist })
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
		recordNotifyDecision: (record) => {
			decisions.push(record)
		},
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
	return { manager, notifyCoordinator, durable, decisions, sessionId, taskId }
}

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
	harness.notifyCoordinator.attachReservationToJob({ permitId: reservation.permitId, jobId })
	harness.notifyCoordinator.registerMarker({ jobId, sessionId: harness.sessionId, taskId: harness.taskId })
	return jobId
}

describe("DJO-01 W3 — minimal diagnostics and delivery", () => {
	// -------------------------------------------------------------------
	// W3-01: LIFECYCLE CONSERVATION.
	// -------------------------------------------------------------------
	it("W3-01: every admitted job's lifecycle is accounted for exactly once", async () => {
		const harness = buildHarness()
		const ids: string[] = []
		for (let i = 0; i < 3; i += 1) {
			ids.push(await admitNotifyJob(harness, `sleep ${60 + i}`))
		}
		// Terminalize them out of order.
		await harness.manager.cancel({ jobId: ids[1] })
		await harness.manager.cancel({ jobId: ids[0] })
		await harness.manager.cancel({ jobId: ids[2] })

		// Every job identity is conserved with exactly ONE disposition.
		expect(harness.durable.size).toBe(3)
		for (const id of ids) {
			expect(harness.durable.get(id)?.jobId).toBe(id)
			expect(harness.durable.get(id)?.receiptSettled).toBe(true)
		}
		// No obligation remains unsettled and no credit leaks.
		expect(harness.durable.unsettledJobIds()).toEqual([])
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// observation credit is released when the terminal fact is
		// DELIVERED, not at the terminalization seam. Before this
		// correction the seam released the notification authority
		// eagerly, which deleted the live notification MARKER before
		// the production delivery path could read it — the terminal
		// result never reached the model.
		//
		// The durable RECEIPT is settled host-side at the seam (the
		// fact is durably accounted for), but the notification
		// authority survives until delivery.
		expect(harness.durable.unsettledJobIds()).toEqual([])
	})

	// -------------------------------------------------------------------
	// W3-02: RECEIPT DURABILITY across the registry's reclamation.
	// -------------------------------------------------------------------
	it("W3-02: the durable settlement survives the registry's reclamation of the heavy backing", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The registry reclaims the heavy backing.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		const status = await harness.manager.status({ jobId, waitMs: 0 })
		expect(status.ok).toBe(false)
		if (status.ok) {
			throw new Error("unreachable")
		}
		expect(status.code).toBe("unknown_job")

		// The host's durable accounting SURVIVES the reclamation: the
		// disposition is still present and still settled. The registry's
		// FIFO never takes the host's accounting with it.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		expect(harness.durable.get(jobId)?.containment).toBe("gone")
	})

	// -------------------------------------------------------------------
	// W3-03: AUTOMATIC RECONCILIATION without model polling.
	// -------------------------------------------------------------------
	it("W3-03: the host reconciles the terminal result without any model-side observation", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// The model NEVER calls `command_status` and NEVER calls
		// `cancel_command`. The host still accounts for the job.
		await harness.manager.cancel({ jobId })

		// The host's own accounting is complete without the model.
		expect(harness.durable.get(jobId)?.receiptSettled).toBe(true)
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3): the
		// NOTIFICATION authority is released when the terminal fact is
		// DELIVERED, not at the terminalization seam. The predecessor's
		// seam release deleted the live notification MARKER before the
		// production delivery path could read it, so the terminal
		// result never reached the model — the exact "lost terminal
		// result" failure this ACT exists to repair.
		//
		// The DURABLE receipt is settled host-side at the seam — the
		// fact is durably accounted for without the model observing
		// anything — which is the reconciliation this witness proves.
		expect(harness.durable.unsettledJobIds()).toEqual([])
		// The notification authority survives until delivery: the
		// marker is still the delivery authority for this fact.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
	})

	// -------------------------------------------------------------------
	// W3-04: INFERENCE AVOIDED — no repeated work over unchanged state.
	// -------------------------------------------------------------------
	it("W3-04: no repeated inference is spent over unchanged, non-actionable observation state", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The host's durable accounting reaches a STABLE state on the
		// first terminalization: the disposition is recorded once and the
		// evidence unavailability is decided once.
		const afterFirst = harness.durable.snapshot()
		expect(afterFirst.dispositions.length).toBe(1)

		// Repeated reconciliations over the UNCHANGED state produce NO
		// new disposition and NO new audit record: the host does not
		// spend work re-deciding a condition it has already decided.
		const decisionsBefore = harness.decisions.length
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
		expect(harness.durable.snapshot().dispositions.length).toBe(1)
		expect(harness.decisions.length).toBe(decisionsBefore)
	})

	// -------------------------------------------------------------------
	// W3-05: the incumbent audit sink carries the reconciliation facts.
	// -------------------------------------------------------------------
	it("W3-05: the incumbent audit sink carries the durable reconciliation facts", async () => {
		const harness = buildHarness()
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })

		// The durable store's own counters expose the conservation facts
		// the diagnostics need: the settled/unsettled split and the
		// explicitly-unavailable set. NO new telemetry subsystem is
		// introduced — these are accessors on the incumbent store.
		expect(harness.durable.unsettledJobIds()).toEqual([])
		expect(harness.durable.evidenceUnavailableJobIds()).toEqual([])
		expect(harness.durable.diagnosticPersistenceFailureCount()).toBe(0)
	})
})
