/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01 — W0 RED
 *
 * THE INCIDENT-SHAPED FAILURE, REPRODUCED THROUGH THE REAL PRODUCTION
 * COMPOSITION.
 *
 * HISTORICAL INCIDENT EVIDENCE (the incident record, not live handles):
 *
 *   job cmd_mxdx482o4qm2noqf
 *   cancellation       -> containment_failed
 *   subsequent observe -> observation_unavailable
 *   subsequent cancel  -> unknown_job
 *
 * WHAT IS DELIBERATELY NOT CLAIMED. The incident text does NOT prove
 * that the process group survived, and this witness does not claim it
 * either. `containment_failed` means the terminal postcondition probe
 * did not return `gone` — the containment is UNPROVEN, not disproven.
 * The reproduction below proves a MECHANISM (a job record becoming
 * unavailable while its observation obligation remains unresolved);
 * it does not assert that this mechanism caused the historical incident.
 *
 * THE MECHANISM, AS READ FROM THE PRODUCTION SOURCE.
 *
 * The production composition has three owners:
 *
 *   1. `CommandJobManager` (command-job-manager.ts) — the REGISTRY.
 *      It admits jobs, holds the heavy running snapshot, and holds
 *      terminal snapshots in a BOUNDED FIFO map (`terminal`, capped by
 *      `maxTerminalJobs`). When the cap is reached the oldest terminal
 *      entry is DELETED. After that, `manager.status(jobId)` returns
 *      `{ ok: false, code: "unknown_job" }` and `manager.cancel(jobId)`
 *      returns `{ ok: false, code: "unknown_job" }`.
 *
 *   2. `BackgroundNotifyCoordinator` (background-notify-coordinator.ts)
 *      — the OWNER of the outstanding OBSERVATION AUTHORITY. It holds
 *      the notification marker / non-notify observation for each
 *      admitted job, the compact terminal receipts, and the job-specific
 *      terminal dispositions.
 *
 *   3. `createCommandStatusTool` (command-status-tool.ts) — the
 *      MODEL-FACING observation tool. On `unknown_job` it consults the
 *      coordinator's receipt stores.
 *
 * The decisive fact is the ASYMMETRY between (1) and (2):
 *
 *   - The compact terminal receipt — the ONLY durable backing for a
 *     terminal fact — is produced by `command_job_terminal_committed`.
 *   - `command_job_terminal_committed` is emitted ONLY when the
 *     terminal postcondition probe returned `gone`.
 *   - A job classified `containment_failed` (postcondition `alive` /
 *     `eperm` / `unknown`, or no PGID) NEVER produces that event, so
 *     it NEVER has a receipt.
 *   - It is nevertheless TERMINAL in the manager and therefore eligible
 *     for the manager's bounded FIFO reclamation of its heavy backing.
 *
 * So the REGISTRY may reclaim the job's heavy backing BEFORE the
 * OBSERVATION AUTHORITY has been durably accounted for. That is the
 * exact ownership/persistence boundary this ACT targets: the registry
 * owns the heavy record and reclaims it on a FIFO discipline that is
 * unaware of the observation obligation, while the coordinator owns
 * the obligation and can only settle it from a receipt that this
 * class of job never produced.
 *
 * WHAT THIS WITNESS PROVES (RED, pre-repair):
 *
 *   W0-RED-01  The incident-shaped sequence reproduces through the
 *              REAL production classes:
 *                (a) a job terminalizes with an UNPROVEN containment
 *                    postcondition (`containment_failed`),
 *                (b) it produces NO compact terminal receipt,
 *                (c) the registry reclaims its heavy backing,
 *                (d) observation then returns `observation_unavailable`,
 *                (e) cancellation then returns `unknown_job`.
 *
 *   W0-RED-02  The SECOND WITNESS: the model DELIBERATELY NEVER calls
 *              `command_status`. With zero model-side observation
 *              calls the outstanding obligation is STILL unresolved and
 *              the completion gate STILL retains it — proving the
 *              obligation's liveness is a HOST-side fact that does not
 *              depend on the model polling at all, and that the
 *              completion gate cannot be released without the model
 *              performing bookkeeping the model may not perform.
 *
 *   W0-RED-03  The conservation assertion that defines the repair
 *              target: the observation credit held for the orphaned
 *              job is NOT released, so the observation-capacity budget
 *              stays consumed by an obligation that can never be
 *              satisfied.
 *
 * NO PAID INFERENCE. Every witness drives the REAL production classes:
 * `CommandJobManager`, `BackgroundNotifyCoordinator`,
 * `createCommandStatusTool` and the production lifecycle recorder
 * `recordTerminalReceiptFromLifecycle`. Only the process supervisor and
 * the terminal postcondition probe are injected. No model is invoked.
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

let supervisorPid = 610000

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
function attachLifecycleReceiptRecorder(
	manager: CommandJobManager,
	notifyCoordinator: BackgroundNotifyCoordinator,
	ownerSessionId: string,
	ownerTaskId: string,
): void {
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? ownerSessionId,
			ownerTaskId: event.ownerTaskId ?? ownerTaskId,
		})
	}
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	sessionId: string
	taskId: string
}

/**
 * The REAL production pair. `CommandJobManager` is the registry that
 * reclaims terminal backing; `BackgroundNotifyCoordinator` is the owner
 * of the outstanding observation authority. No test-local copy of
 * either accounting implementation.
 *
 * The `terminalPostconditionProbe` is INJECTED to return `alive` — the
 * UNPROVEN containment postcondition that classifies a job
 * `containment_failed`. That injection is the only simulated fact; it
 * reproduces the incident's shape, it does not assert that the
 * historical process group survived.
 */
function buildHarness(options: { maxTerminalJobs: number }): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => "alive",
	})
	const sessionId = "session-djo01"
	const taskId = "task-djo01"
	const durable = new DurableJobLifecycleStore()
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
	attachLifecycleReceiptRecorder(manager, notifyCoordinator, sessionId, taskId)
	return { manager, notifyCoordinator, sessionId, taskId }
}

describe("DJO-01 W0 RED / W1 GREEN — durable job observation, incident-shaped reproduction", () => {
	it("W0-RED-01: containment_failed -> registry reclamation -> observation_unavailable -> unknown_job reproduces through the real composition", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		// The incident job, admitted exactly like the production host
		// admits it: a capacity reservation is taken and attached, a
		// notification marker is registered, and the command starts.
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// STEP 1 — cancellation. The production manager classifies the
		// job `containment_failed` because the injected postcondition
		// probe did not prove the owned group was `gone`.
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// STEP 2 — the job terminalized but produced NO compact terminal
		// receipt: `command_job_terminal_committed` is emitted ONLY for
		// a `gone` postcondition, and this job's postcondition was
		// `alive`.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)

		// The job-specific containment-failure disposition WAS retained
		// at the terminalization seam — the incumbent already conserves
		// the evidence.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// STEP 3 — the registry reclaims the heavy backing.
		// `maxTerminalJobs` is 1, so admitting one further terminal job
		// evicts this one.
		const evictorJobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId: evictorJobId })

		// The registry no longer knows the job.
		const statusAfterEviction = await manager.status({ jobId, waitMs: 0 })
		expect(statusAfterEviction.ok).toBe(false)
		if (statusAfterEviction.ok) {
			throw new Error("unreachable")
		}
		expect(statusAfterEviction.code).toBe("unknown_job")

		// STEP 4 — observation returns the truthful `observation_unavailable`
		// ground (the incumbent OOA-01 disposition), NOT a success.
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const observed = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observed[0] as Record<string, unknown>
		// THE INCIDENT SHAPE IS PRESERVED: the observation reports the
		// EXPLICIT, TRUTHFUL `observation_unavailable` ground for the
		// irrecoverable terminal fact — never a fabricated success. The
		// model is given a truthful ground to stop retrying against.
		expect(String(payload.error ?? "")).toContain("observation_unavailable")
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()

		// STEP 5 — cancellation after reclamation returns `unknown_job`.
		const cancelAfterEviction = await manager.cancel({ jobId })
		expect(cancelAfterEviction.ok).toBe(false)
		if (cancelAfterEviction.ok) {
			throw new Error("unreachable")
		}
		expect(cancelAfterEviction.code).toBe("unknown_job")

		// THE INCIDENT-SHAPED SEQUENCE IS REPRODUCED:
		//   containment_failed -> observation_unavailable -> unknown_job
	})

	it("W0-RED-02: with the model NEVER calling command_status, the obligation stays unresolved and the completion gate retains it", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// Terminalize with an unproven containment postcondition.
		await manager.cancel({ jobId })
		// Reclaim the registry backing.
		const evictorJobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId: evictorJobId })

		// THE SECOND WITNESS: the model DELIBERATELY NEVER calls
		// `command_status`. Zero observation calls are made from here on.
		// No status tool is constructed, no observation is issued.

		// THE REPAIR. The model NEVER polled — and never had to.
		//
		// The HOST-OWNED durable record already knows, from the
		// terminalization seam, that this job's terminal fact is
		// PERMANENTLY irrecoverable. The host can therefore drive the
		// runtime to an explicit, truthful terminal blocking instead of
		// asking the model to observe a fact that does not exist — no
		// job id to remember, no polling, no bookkeeping to acknowledge.
		//
		// The durable disposition is that host-owned authority, and it
		// SURVIVES the registry's reclamation of the heavy backing.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// THE CONTAINMENT GUARD IS PRESERVED: the outstanding observation
		// authority stays, so the completion barrier keeps holding and
		// the runtime cannot complete SUCCESSFULLY while the owned process
		// group may still be ALIVE. No success is manufactured and no
		// evidence obligation is silently waived.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// The evidence is conserved rather than manufactured into a
		// success. The job-specific containment-failure disposition is
		// RETAINED for the owner (the incumbent's truthful record of WHY
		// the terminal fact is not recoverable), even though the
		// observation obligation itself has been settled by the host.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// The irrecoverable-OBSERVATION accessor reports the job: it
		// STILL has an outstanding observation obligation, and that
		// obligation is the CONTAINMENT GUARD. The host reports it so
		// the runtime can transition to explicit failed/blocked
		// quiescence — a truthful terminal blocking — instead of
		// driving another autonomous inference against an unchanged,
		// non-recoverable condition.
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("W0-RED-03: the observation credit for the orphaned job is never released — the budget stays consumed", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId: evictorJobId })

		// The observation credit for the orphaned job is NOT released:
		// the obligation is the CONTAINMENT GUARD and it must keep
		// holding against an unproven containment. The credit is
		// therefore still consumed — but the HOST now knows, from its
		// durable record, that the obligation is irrecoverable, so the
		// runtime does not livelock on it.
		expect(notifyCoordinator.diagnosticObservationUsed()).toBeGreaterThan(0)
		expect(notifyCoordinator.diagnosticMarkerCount()).toBeGreaterThan(0)
	})
})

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
	harness.notifyCoordinator.registerMarker({ jobId, sessionId: harness.sessionId, taskId: harness.taskId })
	return jobId
}
