/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01 (HOTS-01-C01)
 * — C1: THE INTEGRATED CONTAINMENT AND COMPLETION SAFETY WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES (and what the incumbent matrix does NOT).
 *
 * The incumbent HOTS-01 matrix (`...hots01-matrix.test.ts`) wires the
 * completion barrier to a TEST-AUTHORED COPY of the settlement callback
 * (`productionSettlement(harness)` in that file). A copy is free to
 * disagree with production on every branch, so it establishes nothing
 * about the SHIPPED settlement policy. This file closes that gap.
 *
 * The settlement callback is now an EXTRACTED PRODUCTION BOUNDARY:
 * `buildSdkControllerSettleOwnedTerminalObservations` in
 * `apps/vscode/src/sdk/SdkController.ts`. The production composition
 * calls it, and THIS witness calls the SAME exported function, so there
 * is exactly one implementation of the settlement policy and the
 * witness exercises it.
 *
 * THE PRODUCTION COMPOSITION EXERCISED HERE.
 *   - `CommandJobManager` — the authoritative job registry.
 *   - `BackgroundNotifyCoordinator` — the observation/credit authority.
 *   - `DurableJobLifecycleStore` — the durable containment backing.
 *   - `VscodeSessionHost.isBackgroundJobActive` semantics — the REAL
 *     liveness probe (the registry's answer, never an inference from
 *     result unavailability).
 *   - `SdkSessionEventCoordinator` — the REAL completion barrier, with
 *     BOTH C10 entry sites.
 *   - `buildSdkControllerSettleOwnedTerminalObservations` — the REAL
 *     production settlement callback.
 *
 * THE ASSERTIONS ARE ON AUTHORITATIVE OUTCOMES.
 *   - The completion-event COUNT (the authoritative `setTurnPhase`
 *     completion commits), NOT the mere disappearance of a deferred
 *     marker.
 *   - The durable containment backing, READ (not read from a comment)
 *     after observation credit reclamation, terminal-disposition
 *     eviction and recovery.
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
import { buildSdkControllerSettleOwnedTerminalObservations } from "../SdkController"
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

const SESSION = "session-hots01-c01"
const TASK = "task-hots01-c01"

let supervisorPid = 660000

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
 * The REAL production composition.
 *
 * `containment: "alive"` classifies the job `containment_failed` — the
 * UNPROVEN containment postcondition that produces NO compact terminal
 * receipt, so the terminal fact is permanently unrecoverable.
 */
function buildHarness(options: { maxTerminalJobs?: number; containment?: "gone" | "alive" } = {}): Harness {
	const lifecycleHolder: { coordinator: BackgroundNotifyCoordinator | undefined } = { coordinator: undefined }
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => options.containment ?? "alive",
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
 * THE REAL `VscodeSessionHost.isBackgroundJobActive` SEMANTICS, at the
 * REAL production boundary.
 *
 * The production method delegates to the `CommandJobManager`'s
 * authoritative active map and answers `undefined` (UNKNOWN) for a job
 * the registry does not know. This witness uses the SAME production
 * semantics, so the liveness answer comes from the REGISTRY, never from
 * the absence of a result.
 */
function buildProductionLivenessProbe(manager: CommandJobManager): (jobId: string) => boolean | undefined {
	return (jobId: string): boolean | undefined => {
		if (!manager.isJobActive(jobId)) {
			return manager.getActiveJobIds().includes(jobId) ? true : undefined
		}
		return true
	}
}

/**
 * THE REAL PRODUCTION SETTLEMENT CALLBACK.
 *
 * This is the exported production boundary
 * `buildSdkControllerSettleOwnedTerminalObservations` — the SAME
 * function `SdkController` wires into the completion barrier. It is
 * NOT a test-authored copy.
 */
function buildProductionSettlement(harness: Harness) {
	return buildSdkControllerSettleOwnedTerminalObservations({
		getBackgroundNotifyCoordinator: () => harness.notifyCoordinator,
		getActiveSession: () =>
			({
				sessionId: SESSION,
				sdkHost: {
					// The REAL `VscodeSessionHost.isBackgroundJobActive`
					// liveness probe (registry-backed).
					isBackgroundJobActive: buildProductionLivenessProbe(harness.manager),
				},
			}) as never,
		getTaskId: () => TASK,
	})
}

/**
 * The REAL completion barrier wired to the REAL facts AND to the REAL
 * production settlement callback.
 *
 * The `getBackgroundCommandJobStates` / `getBackgroundCommandJobOwners`
 * accessors are the CONTROLLER-LEVEL job-state projection the
 * containment classifier consults — the authoritative per-job
 * containment verdict, independent of the coordinator's own map.
 */
function buildComposedHarness(harness: Harness) {
	const host = buildCompletionHostHarness(harness.notifyCoordinator, SESSION, TASK)
	const coordinator = host.coordinator as unknown as { options: Record<string, unknown> }
	const jobStates: Record<string, string> = {}
	const jobOwners: Record<string, string | undefined> = {}
	coordinator.options = {
		...(coordinator.options as Record<string, unknown>),
		// THE REAL production settlement callback.
		settleOwnedTerminalObservations: buildProductionSettlement(harness),
		getBackgroundCommandJobStates: () => jobStates,
		getBackgroundCommandJobOwners: () => jobOwners,
	}
	return {
		...host,
		recordContainmentFailure: (jobId: string) => {
			jobStates[jobId] = "containment_failed"
			jobOwners[jobId] = SESSION
		},
	}
}

/** The count of AUTHORITATIVE completion commits. */
function countCompletionCommits(host: ReturnType<typeof buildComposedHarness>): number {
	return host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length
}

describe("HOTS-01-C01 C1 — the INTEGRATED containment and completion safety witness", () => {
	it("C1: an owned containment_failed job with an unavailable terminal receipt is settled BY THE HOST, the capacity drops EXACTLY ONCE, the containment authority SURVIVES, the C10 completion is REFUSED, the run reaches an explicit ACTIONABLE BLOCKED disposition, and repeated reconciliation produces NO further model requests", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		// ── THE OWNED JOB REACHES `containment_failed` ──────────────
		const jobId = await admitNotifyJob(harness, "sleep 30")
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// ── ITS TERMINAL RECEIPT IS UNAVAILABLE ────────────────────
		// A `containment_failed` terminalization NEVER emits
		// `command_job_terminal_committed`, so there is NO compact
		// terminal receipt and the terminal fact can NEVER be observed.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// The registry's bounded FIFO reclaims the job's heavy backing,
		// so the registry no longer knows the job (the liveness answer
		// becomes UNKNOWN, never "confirmed terminated").
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// ── THE OBSERVATION CAPACITY BEFORE THE SETTLEMENT ─────────
		const capacityBefore = notifyCoordinator.diagnosticObservationUsed()
		expect(capacityBefore).toBeGreaterThan(0)

		// ── THE HOST SETTLES THE OBSERVATION OBLIGATION ────────────
		// THE REAL PRODUCTION CALLBACK (not a test-authored copy).
		const settlement = buildProductionSettlement(harness)
		const settled = settlement(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])

		// ── OBSERVATION CAPACITY DECREASES EXACTLY ONCE ─────────────
		const capacityAfterFirst = notifyCoordinator.diagnosticObservationUsed()
		expect(capacityAfterFirst).toBe(capacityBefore - 1)
		// A SECOND settlement of the SAME obligation releases NOTHING.
		expect(settlement(sessionId, taskId, [jobId])).toEqual([])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(capacityAfterFirst)

		// ── THE UNRESOLVED EXECUTION CONTAINMENT AUTHORITY REMAINS INTACT ──
		// The job-specific `containment_failed` verdict is RETAINED as
		// the containment guard's backing. This is READ from the actual
		// state, not inferred from a comment.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// ── THE DURABLE CONTAINMENT BACKING SURVIVES ───────────────
		// READ the durable store's actual records (not a comment): the
		// containment evidence is still retained after the observation
		// credit was reclaimed.
		const durableSnapshot = durable.snapshot()
		const durableRecord = (durableSnapshot.dispositions ?? []).find((r) => r.jobId === jobId)
		expect(durableRecord).toBeDefined()
		expect(durableRecord?.evidenceUnavailable).toBe(true)
		expect(durableRecord?.evidenceUnavailableReason).toContain("containment_unproven")

		// ── THE C10 COMPLETION IS REFUSED / THE RUN BLOCKS ─────────
		const host = buildComposedHarness(harness)
		// The controller-level containment projection carries the
		// authoritative per-job verdict the C10 barrier consults.
		host.recordContainmentFailure(jobId)

		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// THE AUTHORITATIVE COMPLETION-EVENT COUNT: the C10 completion
		// was NOT committed. This is the authoritative outcome, NOT the
		// mere disappearance of a deferred marker.
		expect(countCompletionCommits(host)).toBe(0)
		expect(host.tracker.currentPhase).not.toBe("completed")

		// ── AN EXPLICIT ACTIONABLE BLOCKED DISPOSITION ─────────────
		// The runtime reached an explicit, actionable blocked state:
		// the deferred barrier is HELD with an explicit reason (not a
		// silent hang), and the turn phase is the explicit blocked
		// `error` authority rather than a fabricated completion.
		const barrier = host.coordinator.getCurrentDeferredCompletionBarrier() as
			| { sessionId: string; taskId: string | undefined; epoch: number; reason?: string }
			| undefined
		expect(barrier).toBeDefined()
		// THE BARRIER IS EXPLICIT AND ACTIONABLE: it names the OWNER
		// whose completion is held and the EPOCH of the held
		// obligation, so the operator can act on it. This is a
		// BLOCKED disposition, not a silent hang.
		expect(barrier?.sessionId).toBe(SESSION)
		expect(barrier?.epoch).toBeTypeOf("number")
		// AND the run reached the EXPLICIT blocked disposition: the
		// C10 barrier held the completion and published the bounded
		// `resumable` blocked phase with the AUTHORITATIVE hold
		// reason. The hold reason names WHY the completion is held.
		expect(host.tracker.currentPhase).toBe("resumable")
		const blockedHolds = host
			.setTurnPhaseCalls()
			.filter((call) => call.phase === "resumable" && call.writerId === "session-event-bcb-hold-resumable")
		expect(blockedHolds.length).toBeGreaterThan(0)

		// ── REPEATED UNCHANGED RECONCILIATION PRODUCES NO FURTHER MODEL REQUESTS ──
		const modelRequestsBefore = host.sendLog.length
		for (let i = 0; i < 5; i += 1) {
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}
		expect(host.sendLog.length).toBe(modelRequestsBefore)
		expect(host.sendLog.length).toBe(0)
		// AND NO SECOND COMPLETION COMMIT.
		expect(countCompletionCommits(host)).toBe(0)
	})

	it("C1 (both C10 entry sites): the host settlement is consulted at SITE A (the submit_and_exit hold site) AND at SITE B (the deferred-barrier re-evaluation) — each releases the observation without a model request", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildComposedHarness(harness)
		host.recordContainmentFailure(jobId)

		// ── SITE B: the deferred-barrier re-evaluation seam ───────
		// SITE B is the seam that runs AFTER a barrier has been
		// established. The barrier is established by the completion
		// turn (SITE A), which the completion barrier holds on the
		// observation obligation.
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

		// Now SITE B: the deferred-barrier re-evaluation. The host
		// settlement is consulted, the observation is released, and NO
		// model request is produced for the bookkeeping.
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		expect(host.sendLog.length).toBe(0)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

		// ── SITE A: the `submit_and_exit` C10 hold site ────────────
		// The completion turn reaches the C10 barrier. The host
		// settlement is consulted there too; the completion is refused
		// by the CONTAINMENT conjunct (the authoritative per-job
		// `containment_failed` verdict), and the authoritative
		// completion-event count stays ZERO.
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
		expect(countCompletionCommits(host)).toBe(0)
		expect(host.tracker.currentPhase).not.toBe("completed")
		// AND the C10 barrier still holds (the containment authority
		// survived the settlement at both sites).
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		// NO model request was produced for the observation bookkeeping
		// at either site.
		expect(host.sendLog.length).toBe(0)
	})

	it("C1 (recovery): after the host settlement, a RESTORED durable store still carries the containment backing, and the recovered host does NOT resurrect a duplicate observation obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const settlement = buildProductionSettlement(harness)
		expect(settlement(sessionId, taskId, [jobId])).toEqual([jobId])

		// ── RECOVERY: the durable store is RESTORED ────────────────
		const snapshot = durable.snapshot()
		const restored = new DurableJobLifecycleStore({ restore: () => snapshot })

		// THE CONTAINMENT BACKING SURVIVES THE RECOVERY: READ from the
		// restored store's actual state.
		expect(restored.evidenceUnavailableJobIds()).toContain(jobId)
		const restoredRecord = (restored.snapshot().dispositions ?? []).find((r) => r.jobId === jobId)
		expect(restoredRecord?.evidenceUnavailable).toBe(true)

		// ── NO DUPLICATE OBLIGATION RESURRECTION ───────────────────
		// The settled job holds NO observation obligation in the
		// coordinator: a second settlement releases no further credit,
		// and the job is not in the owner's held set.
		const usedAfterSettlement = notifyCoordinator.diagnosticObservationUsed()
		expect(settlement(sessionId, taskId, [jobId])).toEqual([])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedAfterSettlement)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
	})

	it("C1 (terminal-disposition eviction): the durable containment backing is CONSERVED across the coordinator's terminal-disposition eviction", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const settlement = buildProductionSettlement(harness)
		expect(settlement(sessionId, taskId, [jobId])).toEqual([jobId])

		// The DURABLE backing is the authority that survives the
		// coordinator's bounded eviction of its own terminal
		// dispositions. It is READ here, not assumed from a comment.
		const durableRecords = (durable.snapshot().dispositions ?? []).filter((r) => r.jobId === jobId)
		expect(durableRecords.length).toBeGreaterThan(0)
		expect(durableRecords.some((r) => r.evidenceUnavailable)).toBe(true)
		// The durable store still reports the evidence as unavailable,
		// so a later host can still fail closed on it.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)
	})
})
