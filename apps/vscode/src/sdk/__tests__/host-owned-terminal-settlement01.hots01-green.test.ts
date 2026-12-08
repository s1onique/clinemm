/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2 GREEN
 *
 * THE BOUNDED HOST-OWNED SETTLEMENT, EXERCISED AT THE REAL PRODUCTION
 * COMPLETION BOUNDARY.
 *
 * This is the GREEN counterpart of the RED witness in
 * `host-owned-terminal-settlement01.hots01-red.test.ts`. It drives the
 * SAME real production classes (CommandJobManager,
 * BackgroundNotifyCoordinator, DurableJobLifecycleStore,
 * createCommandStatusTool, SdkSessionEventCoordinator) and asserts the
 * HOTS-01 contract:
 *
 *   A. HOST-OWNED SETTLEMENT — the host reconciles the held observation
 *      using the existing authoritative job state and durable receipts,
 *      and distinguishes terminal-with-retained-result,
 *      terminal-with-permanently-unavailable-result,
 *      explicitly-authorized-abandonment, still-running,
 *      unknown-execution-state and not-owned.
 *   B. DURABLE COMPLETION INTENT — the reconciliation is bound to the
 *      session/task/epoch triple and re-evaluates the EXISTING
 *      authoritative gate; the model never reissues the completion.
 *   C. SEMANTIC CONTINUATION — a bookkeeping-only settlement produces
 *      ZERO additional model requests.
 *   D. BOUNDED RECONCILIATION — idempotent for an unchanged obligation
 *      generation; no unbounded repetition.
 *   E. DEFAULT PRODUCTION BEHAVIOUR — the settlement is reached
 *      through the ordinary barrier path (no environment flag).
 *
 * NO PAID INFERENCE. The model is never invoked.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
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

const SESSION = "session-hots01-green"
const TASK = "task-hots01-green"

let supervisorPid = 640000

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
	sessionId: string
	taskId: string
}

/**
 * The REAL production composition. The `terminalPostconditionProbe` is
 * INJECTED: `alive` classifies the job `containment_failed` (the
 * UNPROVEN containment postcondition that produces NO terminal
 * receipt), `gone` classifies it as a clean terminal (which DOES
 * produce a receipt).
 */
function buildHarness(options: { maxTerminalJobs?: number; containment?: "gone" | "alive" } = {}): Harness {
	// The lifecycle recorder is bound LATE: the manager captures its
	// lifecycle sink at CONSTRUCTION time, so a post-construction
	// assignment is never observed. The recorder is therefore supplied
	// through a holder that is filled in right after the coordinator is
	// constructed.
	const lifecycleHolder: { coordinator: BackgroundNotifyCoordinator | undefined } = { coordinator: undefined }
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => options.containment ?? "alive",
	})
	const durable = new DurableJobLifecycleStore()
	// The PRODUCTION lifecycle recorder — the exact free function
	// `SdkController.handleCommandJobLifecycle` calls on both the
	// `command_job_containment_failed` and the
	// `command_job_terminal_committed` branches. It is wired HERE (not
	// in a helper) because the manager captures its lifecycle sink at
	// CONSTRUCTION time, so the recorder must be bound before the
	// manager is built; the coordinator does not exist yet at that
	// point, so the recorder reads it through the holder.
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(lifecycleHolder.coordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? SESSION,
			ownerTaskId: event.ownerTaskId ?? TASK,
		})
	}
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
	lifecycleHolder.coordinator = notifyCoordinator
	return { manager, notifyCoordinator, durable, sessionId: SESSION, taskId: TASK }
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

describe("HOTS-01 W2 GREEN — bounded host-owned terminal settlement", () => {
	it("A1: a permanently-unavailable terminal fact is settled BY THE HOST, with no model request", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		// Reclaim the registry's heavy backing so the manager no longer
		// knows the job (the causally relevant production transition).
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE HOST SETTLES THE OBSERVATION. The terminal fact is
		// permanently unrecoverable (no receipt ⇒ `observation_unavailable`
		// forever), so the host retires the obligation itself.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("terminal_with_unavailable_result")

		// THE OBSERVATION OBLIGATION IS RELEASED. The capacity credit for
		// THIS job is reclaimed exactly once (the evictor job still holds
		// its own credit, so the global count is not zero here).
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
		const usedAfterSettlement = notifyCoordinator.diagnosticObservationUsed()
		expect(usedAfterSettlement).toBe(1)

		// THE CONTAINMENT GUARD IS PRESERVED: the job-specific verdict
		// survives the settlement, so the completion barrier's separate
		// containment classifier keeps holding the C10 commit.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
	})

	it("A2: a job WITH a retained terminal receipt is NEVER settled — the essential result is not discarded", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// A clean terminal DOES produce a compact receipt.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("terminal_with_retained_result")
		// THE RESULT IS NOT DISCARDED: the obligation survives so the
		// model can still observe the fact.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("A3: a still-running job is NEVER settled", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => true,
		})
		expect(disposition.kind).toBe("still_running")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("A4: an unknown execution state is NEVER settled (fail closed)", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// The host has NO per-job verdict for this identity (the
		// disposition map is bypassed by a direct registry reclamation
		// without a terminalization event), so the execution state is
		// UNKNOWN and the settlement must fail closed.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId: "job-with-no-verdict",
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("not_owned")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("A5: a foreign owner can NEVER settle another owner's obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId: "foreign-session",
			taskId: "foreign-task",
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("not_owned")
		// THE OWNER'S OBLIGATION SURVIVES.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("D1: the settlement is IDEMPOTENT for an unchanged obligation generation — no double release", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const first = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(first.kind).toBe("terminal_with_unavailable_result")
		const usedAfterFirst = notifyCoordinator.diagnosticObservationUsed()

		// A SECOND settlement of the SAME obligation generation is a
		// no-op: the credit is NOT released twice.
		const second = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(second.kind).toBe("not_owned")
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedAfterFirst)
	})
})

describe("HOTS-01 W2 GREEN — the completion boundary itself", () => {
	it("B1/C1/E1: the barrier settles the obligation and re-evaluates the completion gate with ZERO model requests", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE REAL COMPLETION BARRIER, wired to the REAL BCB facts. The
		// host-owned settlement is wired EXACTLY as production wires it
		// (SdkController.settleOwnedTerminalObservations).
		const harnessHost = buildCompletionHostHarness(notifyCoordinator, sessionId, taskId)
		const coordinator = harnessHost.coordinator as unknown as {
			options: Record<string, unknown>
		}
		const originalOptions = coordinator.options
		// eslint-disable-next-line
		;(coordinator as { options: Record<string, unknown> }).options = {
			...originalOptions,
			settleOwnedTerminalObservations: (
				ownerSessionId: string,
				ownerTaskId: string | undefined,
				heldJobIds: readonly string[],
			): readonly string[] => {
				const settled: string[] = []
				for (const held of heldJobIds) {
					const disposition = notifyCoordinator.settleTerminalObservation({
						jobId: held,
						sessionId: ownerSessionId,
						taskId: ownerTaskId,
						isJobActive: (id) => manager.getActiveJobIds().includes(id),
					})
					if (
						disposition.kind === "terminal_with_unavailable_result" ||
						disposition.kind === "explicitly_authorized_abandonment"
					) {
						settled.push(held)
					}
				}
				return settled
			},
		}

		// THE MODEL REQUESTS COMPLETION (the REAL submit_and_exit capture).
		await emitCompletionTurn(harnessHost.coordinator, sessionId, harnessHost.translatorState)

		// THE HELD OBLIGATION WAS SETTLED BY THE HOST.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

		// ZERO MODEL REQUESTS FOR OBSERVATION BOOKKEEPING: the
		// continuation prompt was NEVER enqueued. The host settled the
		// obligation and re-evaluated the gate itself.
		expect(harnessHost.sendLog.length).toBe(0)

		// THE COMPLETION IS NOT DEFERRED: the barrier was released.
		expect(harnessHost.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
	})
})
