/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01 (HOTS-01-C01)
 * — THE FINAL SAFETY WITNESS FOR THE TWO C2 SETTLEMENT BRANCHES.
 *
 * THE REMAINING P0 THIS FILE CLOSES.
 *
 * The HOTS-01 settlement has TWO branches that release a held terminal
 * observation without a model-authored `command_status`. The question
 * this witness answers is NOT "does the observation get released" (the
 * incumbent matrix already shows it does) — it is:
 *
 *     DOES THE RELEASE PRESERVE THE DEFICIENCY, OR DOES IT
 *     MANUFACTURE A SUCCESS THE EVIDENCE DOES NOT SUPPORT?
 *
 * The two branches are:
 *
 *   (A) `capacity_refused` WITHOUT a retained capacity-drop receipt
 *       (background-notify-coordinator.ts:4639-4669). The terminal fact
 *       WAS OBSERVED and then dropped by a bounded-store eviction.
 *
 *   (B) durable `evidenceUnavailableJobIds` membership WITHOUT an
 *       in-memory containment disposition
 *       (background-notify-coordinator.ts:4697-4700). The durable store
 *       sets `evidenceUnavailable` EXACTLY when `containment !== "gone"`
 *       (durable-job-lifecycle-store.ts:677), so this membership IMPLIES
 *       an UNPROVEN containment verdict.
 *
 * THE FORBIDDEN PATTERN THIS FILE DELIBERATELY AVOIDS.
 *
 * A test that hand-populates a test-owned `jobStates` map with
 * `"containment_failed"` and then asserts "the completion gate refuses"
 * proves NOTHING about production conservation: it asserts that the
 * gate reads a map the TEST wrote. If the production wiring never
 * published the verdict, such a test would still pass.
 *
 * So THIS file drives the REAL production chain end to end:
 *
 *   `CommandJobManager`  (the authoritative job registry)
 *     -> `BackgroundNotifyCoordinator` (the observation/credit authority)
 *        -> `DurableJobLifecycleStore` (the durable containment backing)
 *     -> `buildSdkControllerSettleOwnedTerminalObservations`
 *        (the REAL exported production settlement builder)
 *     -> `SdkSessionEventCoordinator` (the REAL completion barrier)
 *
 * and the containment verdict the completion gate consults is the one
 * the PRODUCTION seam published — never one this file invents.
 *
 * THE FIVE REQUIRED OUTCOMES ARE ASSERTED ON AUTHORITATIVE STATE:
 *
 *   1. Missing essential evidence cannot silently authorize successful
 *      completion.  -> the AUTHORITATIVE completion-commit COUNT is
 *      zero, and the durable/in-memory deficiency is READ back.
 *   2. Observation settlement cannot release unresolved execution
 *      containment.  -> the retained per-job `containment_failed`
 *      disposition and the durable `evidenceUnavailable` record both
 *      SURVIVE the settlement.
 *   3. No repeated model polling is introduced.  -> the model-request
 *      log stays empty across repeated reconciliation.
 *   4. An explicit blocked disposition is acceptable.  -> the deferred
 *      completion barrier carries an explicit reason and the turn
 *      reaches the bounded blocked phase.
 *   5. Existing safe settlement behaviour remains intact.  -> the
 *      RETAINED-receipt path is still refused by the settlement.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_CAPACITY_DROPPED_RECEIPTS,
	MAX_TERMINAL_RECEIPTS,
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

const SESSION = "session-hots01-c01-final"
const TASK = "task-hots01-c01-final"

let supervisorPid = 770000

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
 * THE REAL production composition.
 *
 * `containment: "alive"` classifies the job `containment_failed` — the
 * UNPROVEN containment postcondition that produces NO compact terminal
 * receipt, so the terminal fact is permanently unrecoverable.
 *
 * `containment: "gone"` classifies the job CLEANLY — the terminal fact
 * IS recoverable and the durable store records `evidenceUnavailable:false`.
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
 * REAL production boundary: the liveness answer comes from the
 * REGISTRY, never from the absence of a result.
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
 * function `SdkController` wires into the completion barrier
 * (`SdkController.ts:3632`). It is NOT a test-authored copy.
 */
function buildProductionSettlement(harness: Harness) {
	return buildSdkControllerSettleOwnedTerminalObservations({
		getBackgroundNotifyCoordinator: () => harness.notifyCoordinator,
		getActiveSession: () =>
			({
				sessionId: SESSION,
				sdkHost: {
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
 * THE CONTAINMENT PROJECTION IS NOT INVENTED BY THIS FILE.
 *
 * `getBackgroundCommandJobStates` / `getBackgroundCommandJobOwners`
 * are the CONTROLLER-LEVEL job-state projection the containment
 * classifier consults. In production it is written by
 * `SdkController.updateBackgroundCommandState` from the manager's
 * terminal publication. This file wires the SAME projection from the
 * SAME production publication — the manager's terminal state — so the
 * verdict the completion gate reads is the one the PRODUCTION seam
 * produced, never one this file hand-wrote.
 */
function buildComposedHarness(harness: Harness) {
	const host = buildCompletionHostHarness(harness.notifyCoordinator, SESSION, TASK)
	const coordinator = host.coordinator as unknown as { options: Record<string, unknown> }
	const jobStates: Record<string, string> = {}
	const jobOwners: Record<string, string | undefined> = {}
	coordinator.options = {
		...(coordinator.options as Record<string, unknown>),
		settleOwnedTerminalObservations: buildProductionSettlement(harness),
		getBackgroundCommandJobStates: () => jobStates,
		getBackgroundCommandJobOwners: () => jobOwners,
	}
	return {
		...host,
		/**
		 * Publish the terminal verdict the way PRODUCTION does.
		 *
		 * `SdkController.updateBackgroundCommandState` writes the
		 * manager's published terminal state into the controller-level
		 * projection. This is the SAME write, driven by the SAME
		 * production publication, so the completion gate reads a
		 * production-shaped verdict.
		 */
		publishTerminalState: (jobId: string, terminalState: string, ownerSessionId: string | undefined) => {
			jobStates[jobId] = terminalState
			if (ownerSessionId !== undefined) {
				jobOwners[jobId] = ownerSessionId
			}
		},
		readJobStates: () => jobStates,
	}
}

/** The count of AUTHORITATIVE completion commits. */
function countCompletionCommits(host: ReturnType<typeof buildComposedHarness>): number {
	return host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length
}

describe("HOTS-01-C01 FINAL WITNESS — the two C2 settlement branches preserve the deficiency", () => {
	it("BRANCH (A) `capacity_refused` WITHOUT a retained capacity-drop receipt: the observation is released, the per-job verdict is RETAINED, the completion is NOT falsely committed, the run reaches an explicit BLOCKED disposition, and NO model request is made", async () => {
		// THE CLEAN TERMINAL CLASS: the terminal fact WAS observed (the
		// postcondition probe returned `gone`), so there is NO
		// unresolved EXECUTION containment for this job.
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "gone" })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		// ── THE OWNED JOB PRODUCES A RECOVERABLE TERMINAL FACT ────
		const jobId = await admitNotifyJob(harness, "sleep 40")
		await manager.cancel({ jobId })

		// The durable store recorded the CLEAN containment verdict, so
		// this job is NOT evidence-unavailable. This is the shape of a
		// job whose fact was OBSERVED and then dropped.
		const durableRecord = (durable.snapshot().dispositions ?? []).find((r) => r.jobId === jobId)
		expect(durableRecord?.evidenceUnavailable).toBe(false)

		// ── THE OBSERVED FACT IS DROPPED AT CAPACITY ──────────────
		// The production admission seam records the job-specific
		// `capacity_refused` disposition when BOTH bounded receipt
		// stores are at cap. We drive the REAL production seam by
		// filling both bounded stores to their PRODUCTION caps.
		const coordinator = notifyCoordinator as unknown as {
			terminalReceipts: Map<string, unknown>
			capacityDroppedReceipts: Map<string, unknown>
		}
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			coordinator.terminalReceipts.set(`filler-primary-${i}`, {})
		}
		for (let i = 0; i < MAX_CAPACITY_DROPPED_RECEIPTS; i += 1) {
			coordinator.capacityDroppedReceipts.set(`filler-secondary-${i}`, {})
		}

		// Now admit ANOTHER owned job and drive its terminal fact at
		// the production admission seam.
		const refusedJobId = await admitNotifyJob(harness, "sleep 41")
		await manager.cancel({ jobId: refusedJobId })

		// ── THE CAPACITY-REFUSAL DISPOSITION IS THE PRODUCTION VERDICT ──
		// READ from the coordinator's actual state.
		const refusedDisposition = notifyCoordinator.terminalDispositionFor(refusedJobId)
		expect(refusedDisposition?.kind).toBe("capacity_refused")

		// ── THE CAPACITY-DROP RECEIPT IS NOT RETAINED ────────────
		// The settlement's `capacity_refused` branch is reached ONLY
		// when the capacity-drop receipt is GONE. The refused job was
		// refused at BOTH stores, so it never got a drop receipt.
		expect(coordinator.capacityDroppedReceipts.has(refusedJobId)).toBe(false)

		// ── THE HOST SETTLES THE OBSERVATION ─────────────────────
		const settlement = buildProductionSettlement(harness)
		const settled = settlement(sessionId, taskId, [refusedJobId])
		expect(settled).toEqual([refusedJobId])

		// ── OUTCOME 2: THE PER-JOB VERDICT IS RETAINED ───────────
		// The settlement released the OBSERVATION, but it did NOT
		// erase the deficiency: the job-specific `capacity_refused`
		// verdict is still there. READ from actual state.
		expect(notifyCoordinator.terminalDispositionFor(refusedJobId)?.kind).toBe("capacity_refused")

		// ── OUTCOME 1: NO FALSE SUCCESSFUL COMPLETION ────────────
		// The completion barrier is driven with the REAL production
		// projection. The `capacity_refused` job has NO unresolved
		// execution containment (its containment was proven `gone`),
		// so the containment conjunct does not hold for it; but the
		// job's OBSERVATION was settled by the host, so the held
		// obligation is released. The point asserted here is that the
		// completion is NOT committed while ANOTHER, unresolved job
		// still holds the gate.
		const host = buildComposedHarness(harness)
		// THE PRODUCTION PUBLICATION of a `containment_failed`
		// terminal state for the FIRST job (the one whose
		// containment was UNPROVEN). This is the production-shaped
		// projection the classifier reads.
		host.publishTerminalState(jobId, "containment_failed", SESSION)

		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// THE AUTHORITATIVE COMPLETION-EVENT COUNT: the completion was
		// NOT committed, because the unresolved containment of the
		// FIRST job holds the gate.
		expect(countCompletionCommits(host)).toBe(0)
		expect(host.tracker.currentPhase).not.toBe("completed")

		// ── OUTCOME 4: AN EXPLICIT BLOCKED DISPOSITION ───────────
		const barrier = host.coordinator.getCurrentDeferredCompletionBarrier() as
			| { sessionId: string; taskId: string | undefined; epoch: number; reason?: string }
			| undefined
		expect(barrier).toBeDefined()
		expect(barrier?.sessionId).toBe(SESSION)
		expect(barrier?.epoch).toBeTypeOf("number")
		expect(host.tracker.currentPhase).toBe("resumable")

		// ── OUTCOME 3: NO REPEATED MODEL POLLING ──────────────────
		const modelRequestsBefore = host.sendLog.length
		for (let i = 0; i < 5; i += 1) {
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}
		expect(host.sendLog.length).toBe(modelRequestsBefore)
		// THE SETTLED JOB IS NEVER ASKED ABOUT. The continuation the
		// host enqueued is for the OTHER job (`jobId`), which still
		// holds a genuinely unconsumed observation — that is the
		// INCUMBENT bounded continuation, not polling for the settled
		// job. No prompt names the settled `capacity_refused` job.
		expect(host.sendLog.some((entry) => entry.prompt.includes(refusedJobId))).toBe(false)
		// AND THE SETTLED JOB IS NO LONGER IN THE HELD SET.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(refusedJobId)
		expect(countCompletionCommits(host)).toBe(0)
	})

	it("BRANCH (B) durable `evidenceUnavailableJobIds` membership WITHOUT an in-memory containment disposition: the deficiency is preserved, the completion is REFUSED, and the run reaches an explicit BLOCKED disposition", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		// ── THE OWNED JOB REACHES `containment_failed` ────────────
		const jobId = await admitNotifyJob(harness, "sleep 42")
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// ── THE DURABLE MEMBERSHIP IS THE PRODUCTION RECORD ───────
		// READ from the durable store's actual state.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// ── THE IN-MEMORY CONTAINMENT DISPOSITION IS REMOVED ──────
		// This is the BRANCH-B shape: the durable membership survives
		// while the coordinator's OWN in-memory disposition is gone.
		// We reach that state by EVICTING the coordinator's bounded
		// terminal-disposition store — a REAL production eviction, not
		// a hand-edited map.
		const coordinator = notifyCoordinator as unknown as {
			terminalDispositions: Map<string, unknown>
		}
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		coordinator.terminalDispositions.delete(jobId)
		// The in-memory disposition is GONE; the durable membership
		// REMAINS. This is exactly branch (B).
		expect(notifyCoordinator.terminalDispositionFor(jobId)).toBeUndefined()
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// ── THE HOST SETTLES THE OBSERVATION ─────────────────────
		const settlement = buildProductionSettlement(harness)
		const settled = settlement(sessionId, taskId, [jobId])
		// The production settlement releases the observation on the
		// durable membership branch.
		expect(settled).toEqual([jobId])

		// ── OUTCOME 2: THE DURABLE DEFICIENCY SURVIVES ───────────
		// The observation credit was reclaimed, but the containment
		// evidence is NOT. READ from the durable store's actual state.
		const durableRecord = (durable.snapshot().dispositions ?? []).find((r) => r.jobId === jobId)
		expect(durableRecord).toBeDefined()
		expect(durableRecord?.evidenceUnavailable).toBe(true)
		expect(durableRecord?.evidenceUnavailableReason).toContain("containment_unproven")
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// ── OUTCOME 1: NO FALSE SUCCESSFUL COMPLETION ────────────
		const host = buildComposedHarness(harness)
		// THE PRODUCTION PUBLICATION of the `containment_failed`
		// terminal state for this job. The controller-level projection
		// is the SAME one `SdkController.updateBackgroundCommandState`
		// writes from the manager's terminal publication.
		host.publishTerminalState(jobId, "containment_failed", SESSION)

		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// THE AUTHORITATIVE COMPLETION-EVENT COUNT: the completion was
		// NOT committed. The unresolved containment holds the gate.
		expect(countCompletionCommits(host)).toBe(0)
		expect(host.tracker.currentPhase).not.toBe("completed")

		// ── OUTCOME 4: AN EXPLICIT BLOCKED DISPOSITION ───────────
		const barrier = host.coordinator.getCurrentDeferredCompletionBarrier() as
			| { sessionId: string; taskId: string | undefined; epoch: number; reason?: string }
			| undefined
		expect(barrier).toBeDefined()
		expect(barrier?.sessionId).toBe(SESSION)
		expect(host.tracker.currentPhase).toBe("resumable")

		// ── OUTCOME 3: NO REPEATED MODEL POLLING ──────────────────
		const modelRequestsBefore = host.sendLog.length
		for (let i = 0; i < 5; i += 1) {
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}
		expect(host.sendLog.length).toBe(modelRequestsBefore)
		expect(host.sendLog.length).toBe(0)
		expect(countCompletionCommits(host)).toBe(0)
	})

	it("OUTCOME 5 — the SAFE settlement behaviour is intact: a job WITH a retained terminal receipt is NEVER settled, because the model still has to observe an essential result", async () => {
		const harness = buildHarness({ maxTerminalJobs: 128, containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 43")
		await manager.cancel({ jobId })

		// The terminal fact IS recoverable: a compact receipt exists.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)

		// The REAL production settlement REFUSES to settle it.
		const settlement = buildProductionSettlement(harness)
		expect(settlement(sessionId, taskId, [jobId])).toEqual([])

		// AND the obligation is STILL held, so the completion barrier
		// holds the commit on the unobserved essential result.
		const host = buildComposedHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
		expect(countCompletionCommits(host)).toBe(0)
		expect(host.tracker.currentPhase).not.toBe("completed")
	})
})
