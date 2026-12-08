/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W1 RED
 *
 * THE INCIDENT-SHAPED LIVELOCK, REPRODUCED AT THE REAL PRODUCTION
 * COMPLETION BOUNDARY.
 *
 * WHAT IS REPRODUCED (W1 items 1-7 of the ACT)
 * --------------------------------------------
 *   1. A job is launched.
 *   2. Its result becomes unavailable through the causally relevant
 *      production transition identified in W0: the job terminalizes with
 *      an UNPROVEN containment postcondition, so the manager NEVER emits
 *      `command_job_terminal_committed`, so the BCB NEVER records a
 *      compact terminal receipt, and the job's observation obligation is
 *      therefore backed by NOTHING that any observation can ever read.
 *   3. All TWL work is closed (the ledger is not the blocker).
 *   4. The model requests completion (`submit_and_exit`).
 *   5. The same observation obligation remains HELD.
 *   6. Repeated observation does NOT produce meaningful progress: the
 *      model-facing `command_status` returns the truthful
 *      `observation_unavailable` ground and NEVER discharges the
 *      obligation.
 *   7. Completion remains DEFERRED — and the ONLY way the host can end
 *      the run is to instruct the model to call `command_status` again.
 *
 * THE PRODUCTION SEAMS EXERCISED (no test-only completion implementation)
 * ----------------------------------------------------------------------
 *   - `CommandJobManager` — the registry.
 *   - `BackgroundNotifyCoordinator` — the owner of the outstanding
 *     observation authority, the compact terminal-receipt store and the
 *     job-specific terminal dispositions.
 *   - `DurableJobLifecycleStore` — the host-owned durable lifecycle
 *     authority.
 *   - `recordTerminalReceiptFromLifecycle` — the production lifecycle
 *     recorder `SdkController.handleCommandJobLifecycle` calls.
 *   - `createCommandStatusTool` — the REAL model-facing observation tool.
 *   - `SdkSessionEventCoordinator` — the REAL host completion barrier
 *     (BCB) that holds the C10 commit, via the shared
 *     `buildCompletionHostHarness` composition the incumbent DJO suites
 *     already use.
 *   - `composeHostOwnedJobObservationDelivery` — the REAL HOJO delivery
 *     hook, wired exactly as production wires it.
 *
 * NO PAID INFERENCE. The model is never invoked. Only the process
 * supervisor and the terminal postcondition probe are injected.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED
 * ---------------------------------
 *   - `containment_failed` means the containment postcondition was
 *     UNPROVEN, not that the process group survived.
 *   - This witness proves a MECHANISM at the real production boundary.
 *     It does NOT assert that this mechanism caused the historical
 *     incident: the historical job `cmd_mxebrpnjj5oobfa6` has NO
 *     trace-supported terminal evidence in the incident archive
 *     (`HISTORICAL_CAUSE_UNPROVEN`, per the W0 checkpoint).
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
import { DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"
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

const SESSION = "session-hots01-red"
const TASK = "task-hots01-red"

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

/**
 * Attach the PRODUCTION lifecycle recorder — the exact free function
 * `SdkController.handleCommandJobLifecycle` calls on both the
 * `command_job_containment_failed` and `command_job_terminal_committed`
 * branches.
 */

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
}

/**
 * The REAL production pair. `CommandJobManager` is the registry that
 * reclaims terminal backing; `BackgroundNotifyCoordinator` is the owner
 * of the outstanding observation authority; `DurableJobLifecycleStore`
 * is the host-owned durable lifecycle authority.
 *
 * The `terminalPostconditionProbe` is INJECTED to return `alive` — the
 * UNPROVEN containment postcondition that classifies a job
 * `containment_failed`. That injection is the ONLY simulated fact; it
 * reproduces the incident's shape, it does not assert that the
 * historical process group survived.
 */
function buildHarness(options: { maxTerminalJobs?: number } = {}): Harness {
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
		terminalPostconditionProbe: () => "alive",
	})
	const durable = new DurableJobLifecycleStore()
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
	lifecycleHolder.coordinator = notifyCoordinator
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
	return { manager, notifyCoordinator, durable, sessionId: SESSION, taskId: TASK }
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

/** The REAL model-facing observation tool, wired to production. */
function statusToolFor(harness: Harness) {
	return createCommandStatusTool(harness.manager, {
		backgroundNotifyCoordinator: harness.notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: harness.sessionId, taskId: harness.taskId }),
	})
}

/** The REAL HOJO delivery hook, wired exactly as production wires it. */
function hojoHooksFor(harness: Harness) {
	return composeHostOwnedJobObservationDelivery({} as never, {
		coordinator: harness.notifyCoordinator,
		resolveTaskId: () => harness.taskId,
	}) as {
		beforeModel: (c: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
		afterModel: (c: unknown) => Promise<unknown>
	}
}

describe("HOTS-01 W1 RED — terminal-observation settlement livelock at the production completion boundary", () => {
	it("RED-01: a permanently-unobservable terminal fact keeps the completion deferred and requires model-authored command_status to discharge", async () => {
		// `maxTerminalJobs: 1` makes the registry's bounded FIFO reclaim the
		// FIRST terminal job's heavy backing as soon as a second one is
		// admitted. That reclamation is the causally relevant production
		// transition from W0: it is what turns a `containment_failed` job's
		// (already receipt-less) observation obligation into one that no
		// observation can EVER read.
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		// ------------------------------------------------------------------
		// STEP 1 — A JOB IS LAUNCHED.
		// ------------------------------------------------------------------
		const jobId = await admitNotifyJob(harness, "sleep 30")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ------------------------------------------------------------------
		// STEP 2 — ITS RESULT BECOMES UNAVAILABLE through the causally
		// relevant production transition: the job terminalizes with an
		// UNPROVEN containment postcondition.
		//
		// The production consequence is decisive and is asserted here, not
		// assumed: a `containment_failed` terminalization NEVER emits
		// `command_job_terminal_committed`, so it NEVER has a compact
		// terminal receipt.
		// ------------------------------------------------------------------
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// RECEIPT AVAILABILITY: absent, and permanently so.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)
		// The job-specific disposition IS retained (the incumbent conserves
		// the evidence): this is the host-owned record of WHY the terminal
		// fact is not recoverable.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// The durable lifecycle store recorded the disposition too, and it
		// knows the evidence is UNAVAILABLE.
		expect(harness.durable.evidenceUnavailableJobIds()).toContain(jobId)

		// THE REGISTRY RECLAIMS THE JOB'S HEAVY BACKING (bounded FIFO).
		// From here on the manager no longer knows the job, so every
		// observation must go through the BCB's compact-receipt store.
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })
		const statusAfterEviction = await manager.status({ jobId, waitMs: 0 })
		expect(statusAfterEviction.ok).toBe(false)
		if (statusAfterEviction.ok) {
			throw new Error("unreachable")
		}
		expect(statusAfterEviction.code).toBe("unknown_job")

		// ------------------------------------------------------------------
		// STEP 6 (first observation) — REPEATED OBSERVATION DOES NOT
		// PRODUCE MEANINGFUL PROGRESS. The model-facing tool returns the
		// truthful `observation_unavailable` ground and NEVER discharges
		// the obligation.
		// ------------------------------------------------------------------
		const statusTool = statusToolFor(harness)
		const observed = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId: "agent-hots01", agentId: "agent-hots01", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observed[0] as Record<string, unknown>
		expect(String(payload.error ?? "")).toContain("observation_unavailable")
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()
		// NO FABRICATED SUCCESS.
		expect(payload.ok).toBe(false)

		// THE OBLIGATION IS STILL HELD after the observation.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ------------------------------------------------------------------
		// STEP 3 — ALL TWL WORK IS CLOSED. The ledger is NOT the blocker:
		// nothing in the task-work ledger is outstanding in this witness,
		// so the deferral below is caused ONLY by the observation
		// obligation.
		// ------------------------------------------------------------------

		// ------------------------------------------------------------------
		// STEP 4 — THE MODEL REQUESTS COMPLETION. This drives the REAL
		// production completion boundary: `submit_and_exit` is captured
		// (C9), the BCB barrier holds the C10 commit, and the deferred
		// completion marker is registered.
		// ------------------------------------------------------------------
		const harnessHost = buildCompletionHostHarness(notifyCoordinator, sessionId, taskId)
		await emitCompletionTurn(harnessHost.coordinator, sessionId, harnessHost.translatorState)

		// STEP 5 — THE SAME OBSERVATION OBLIGATION REMAINS HELD and the
		// completion is DEFERRED: the C10 commit did NOT happen.
		const barrier = harnessHost.coordinator.getCurrentDeferredCompletionBarrier()
		expect(barrier).toBeDefined()
		expect(barrier?.sessionId).toBe(sessionId)
		expect(barrier?.taskId).toBe(taskId)
		expect(harnessHost.tracker.currentPhase).not.toBe("completed")
		// The held obligation is STILL the same one.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ------------------------------------------------------------------
		// STEP 6 (continued) — A SECOND, IDENTICAL OBSERVATION IS ALSO
		// PROGRESSLESS. The obligation does not drain.
		// ------------------------------------------------------------------
		const observedAgain = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId: "agent-hots01", agentId: "agent-hots01", iteration: 2 },
		)) as Array<Record<string, unknown>>
		expect(String((observedAgain[0] as Record<string, unknown>).error ?? "")).toContain("observation_unavailable")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ------------------------------------------------------------------
		// STEP 7 — COMPLETION REMAINS DEFERRED after the re-evaluation
		// too. The host's own re-evaluation cannot release the barrier,
		// because the barrier's held-obligation conjunct is still true.
		// ------------------------------------------------------------------
		await harnessHost.coordinator.reevaluateDeferredCompletionBarrier()
		expect(harnessHost.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		expect(harnessHost.tracker.currentPhase).not.toBe("completed")
	})

	it("RED-02: the host-owned delivery hook cannot settle the obligation either — it has no receipt to deliver", async () => {
		const harness = buildHarness()
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// The HOJO delivery hook reads ONLY the non-notify observations,
		// and only those backed by a receipt. This job has neither.
		const hooks = hojoHooksFor(harness)
		const before = await hooks.beforeModel({
			snapshot: { sessionId },
			request: { messages: [] },
		})
		// NOTHING is delivered: there is no receipt to deliver.
		expect((before?.messages ?? []).length).toBe(0)

		// And the obligation is still held — the delivery hook did not
		// settle it (correctly: it had nothing to settle).
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("RED-03: the durable store's outstanding guard is never released — the observation credit is consumed forever", async () => {
		const harness = buildHarness()
		const { manager, notifyCoordinator, durable } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// The durable store knows the evidence is unavailable, and the
		// authority guard for the job is STILL OUTSTANDING.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)
		expect(durable.isAuthorityOutstanding(jobId)).toBe(true)
		expect(durable.outstandingAuthorityJobIds()).toContain(jobId)

		// The observation credit is consumed by an obligation that can
		// never be satisfied by any observation.
		expect(notifyCoordinator.diagnosticObservationUsed()).toBeGreaterThan(0)
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toContain(jobId)
	})
})
