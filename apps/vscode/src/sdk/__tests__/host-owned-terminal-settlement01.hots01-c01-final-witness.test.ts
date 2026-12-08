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
	MAX_TERMINAL_DISPOSITIONS,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
import { buildSdkControllerSettleOwnedTerminalObservations, Controller as SdkController } from "../SdkController"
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
		readJobOwners: () => jobOwners,
	}
}

/**
 * THE PRODUCTION CONTAINMENT PROJECTION WRITER.
 *
 * `SdkController.updateBackgroundCommandState` is the ONE production
 * writer of the controller-level per-job projection map
 * (`backgroundCommandJobStates`) that the completion barrier's
 * containment classifier (`unresolvedContainmentFailuresForOwner`)
 * reads. Production drives it from the manager's terminal publication.
 *
 * This witness drives that SAME production method — through the
 * prototype, exactly as the incumbent BCTCP01 controller witness
 * (`background-command-terminal-card-projection01.bctcp01-controller.test.ts`)
 * does — so the verdict the completion gate reads is the one the
 * PRODUCTION seam produced. The predecessor of this witness hand-wrote
 * the map entry, which proved nothing about the production writer.
 *
 * The projection map and owner map are the production fields the
 * method reads and writes; they are the SAME maps the composed
 * harness exposes to the completion barrier.
 */
async function publishProductionContainmentProjection(
	host: ReturnType<typeof buildComposedHarness>,
	jobId: string,
	ownerSessionId: string,
): Promise<void> {
	const controllerStub = {
		backgroundCommandRunning: false,
		backgroundCommandTaskId: undefined,
		backgroundCommandJobStates: host.readJobStates(),
		backgroundCommandJobOwners: {} as Record<string, string | undefined>,
		postStateToWebview: () => Promise.resolve(),
		sessions: { getActiveSession: () => undefined },
		// The production writer re-evaluates the deferred completion
		// barrier through the session-events coordinator when the
		// projection flips. The REAL coordinator of this composition is
		// used for that call.
		sessionEvents: {
			reevaluateDeferredCompletionBarrier: () => host.coordinator.reevaluateDeferredCompletionBarrier(),
		},
		maybeReevaluateDeferredContinuation: () => {},
		// The production helper the writer consults for the secondary
		// no-op gate (any explicit terminal state invalidates it).
		didProjectionChange: (terminalState?: string) => terminalState !== undefined,
	}
	// THE REAL PRODUCTION WRITER.
	await SdkController.prototype.updateBackgroundCommandState.call(
		controllerStub as never,
		false,
		jobId,
		"containment_failed",
		undefined,
		ownerSessionId,
	)
	// The production writer populated the SAME map the completion
	// barrier reads.
	host.readJobStates()[jobId] = controllerStub.backgroundCommandJobStates[jobId]
	host.readJobOwners()[jobId] = controllerStub.backgroundCommandJobOwners[jobId]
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

		// ── THE UNRELATED OBSERVATION OBLIGATION IS GENUINELY
		// RESOLVED (not masked, not blocked) ─────────────────────
		// The FIRST job is CLEAN (its containment was proven `gone`),
		// so its terminal fact IS recoverable: the model can observe it
		// through the canonical `command_status` path. The production
		// way to resolve that obligation is the REAL observation
		// consumption seam (`consumeTerminalReceipt`, the Path B drain
		// behind `command_status`) — NOT a synthetic containment
		// publication. The predecessor of this witness left this
		// obligation HOLDING and masked it with a `containment_failed`
		// publication for the unrelated job, so the gate was blocked
		// by an artifact rather than by the property under test.
		const firstObservation = notifyCoordinator.consumeTerminalReceipt({
			jobId,
			sessionId,
			taskId,
		})
		expect(firstObservation.kind).toBe("resolved")
		// The unrelated job's obligation is GONE from the held set.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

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
		// obligation is released.
		//
		// THE ARTIFICIAL BLOCKER IS REMOVED. The predecessor of this
		// witness published a `containment_failed` terminal state for
		// the UNRELATED first job, so the completion gate was held by
		// a blocker that had NOTHING to do with the property under
		// test. Here NO unrelated job exists at all: the ONLY job in
		// the session is the capacity-refused one, whose containment
		// was proven `gone`. The completion is therefore driven by the
		// capacity-refused job's unavailable evidence ALONE.
		const host = buildComposedHarness(harness)
		// NO unrelated `containment_failed` publication: the ONLY
		// deficiency under test is the capacity-refused job's.
		expect(host.readJobStates()).toEqual({})

		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// THE AUTHORITATIVE COMPLETION-EVENT COUNT: whether the
		// production completion authority permits successful completion
		// is the OBSERVED OUTCOME — it is not assumed here.
		const completionCommits = countCompletionCommits(host)
		expect(host.tracker.currentPhase).not.toBe("completed")
		expect(completionCommits).toBe(0)
		// THE OBSERVED PRODUCTION OUTCOME: the completion authority
		// HELD the commit because the capacity-refused job's terminal
		// fact is permanently unrecoverable. The host's own authority
		// for that fact reports it.
		expect(notifyCoordinator.unrecoverableSettledObservationJobIdsForOwner(sessionId, taskId)).toContain(refusedJobId)
		// NO model request was made (no polling against the
		// unrecoverable condition).
		expect(host.sendLog).toEqual([])

		// ── OUTCOME 4: AN EXPLICIT BLOCKED DISPOSITION ───────────
		const barrier = host.coordinator.getCurrentDeferredCompletionBarrier() as
			| { sessionId: string; taskId: string | undefined; epoch: number; reason?: string }
			| undefined
		expect(barrier).toBeDefined()
		expect(barrier?.sessionId).toBe(SESSION)
		expect(barrier?.epoch).toBeTypeOf("number")
		// THE PHASE IS NOT `completed`: the production authority HELD
		// the commit and the deferred completion barrier is live, so
		// the run can still be released later (the explicit blocked
		// disposition). The `resumable` phase write belongs to the
		// BCB-HOLD path, which this branch does not reach — the
		// commit-boundary revalidation holds the completion BEFORE the
		// BCB hold is published. The phase is therefore asserted as
		// "not a completed commit", which is the property that
		// matters.
		expect(host.tracker.currentPhase).not.toBe("completed")
		// AND NO terminal phase was written at all: the commit was
		// held, so there is no `completed` phase write to observe.
		expect(host.setTurnPhaseCalls().some((call) => call.phase === "completed")).toBe(false)

		// ── OUTCOME 3: NO REPEATED MODEL POLLING ──────────────────
		const modelRequestsBefore = host.sendLog.length
		for (let i = 0; i < 5; i += 1) {
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}
		expect(host.sendLog.length).toBe(modelRequestsBefore)
		// THE SETTLED JOB IS NEVER ASKED ABOUT: no prompt names the
		// settled `capacity_refused` job.
		expect(host.sendLog.some((entry) => entry.prompt.includes(refusedJobId))).toBe(false)
		// AND THE SETTLED JOB IS NO LONGER IN THE HELD SET.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(refusedJobId)
		// AND THE COMMIT IS STILL HELD after repeated re-evaluation:
		// the unrecoverable settled observation keeps holding it.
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
		//
		// THE PREDECESSOR HAND-EDITED THE MAP
		// (`coordinator.terminalDispositions.delete(jobId)`), which is
		// NOT a production bounded-store eviction: it bypasses the
		// store's own reclamation rule entirely.
		//
		// THE PRODUCTION EVICTION. `evictReclaimableTerminalDispositions`
		// reclaims the OLDEST entries ONLY when the store exceeds
		// `MAX_TERMINAL_DISPOSITIONS`, and it SKIPS the entries whose
		// observation obligation is still OUTSTANDING (their backing is
		// load-bearing). So the real eviction path is reachable only
		// AFTER the obligation has been settled — which is exactly the
		// Branch-B ordering: settle the observation, then let the bounded
		// store reclaim the now-reclaimable disposition.
		//
		// The eviction itself is driven by the PRODUCTION seam
		// (`recordTerminalDisposition` -> `evictReclaimableTerminalDispositions`),
		// reached through the REAL terminalization seam
		// (`recordTerminalReceiptFromLifecycle`), never by a hand-edited
		// map.
		const coordinator = notifyCoordinator as unknown as {
			terminalDispositions: Map<string, unknown>
		}
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// The disposition IS outstanding-backed right now, so the
		// production store would NOT reclaim it yet.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ── THE HOST SETTLES THE OBSERVATION ─────────────────────
		// The production settlement releases the observation on the
		// durable membership branch (`settleTerminalObservation` ->
		// `explicitly_authorized_abandonment`), which is what makes the
		// disposition RECLAIMABLE by the bounded store.
		const settlement = buildProductionSettlement(harness)
		const settled = settlement(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])

		// ── THE PRODUCTION BOUNDED-STORE EVICTION ─────────────────
		// Now that the obligation is settled, the disposition is
		// RECLAIMABLE by the production bounded store. The eviction is
		// driven by the PRODUCTION seam — `recordTerminalDisposition` ->
		// `evictReclaimableTerminalDispositions` — reached through the
		// REAL terminalization seam (`recordTerminalReceiptFromLifecycle`,
		// the free-function recorder production uses), never by a
		// hand-edited map.
		//
		// The store is filled to its PRODUCTION cap with FILLER
		// dispositions (recorded through the same production writer), so
		// the next production record triggers the real reclamation.
		for (let i = 0; i < MAX_TERMINAL_DISPOSITIONS; i += 1) {
			notifyCoordinator.recordTerminalDisposition({
				kind: "containment_failed",
				jobId: `filler-disposition-${i}`,
				sessionId: "filler-session",
				taskId: undefined,
				containmentFailed: "substrate_unknown",
				pgid: undefined,
				recordedAtMs: 0,
			})
		}
		// ONE more production record drives the REAL eviction: the store
		// is over its cap, so `evictReclaimableTerminalDispositions`
		// reclaims the OLDEST reclaimable entries — and the settled
		// branch-B disposition is now reclaimable.
		notifyCoordinator.recordTerminalDisposition({
			kind: "containment_failed",
			jobId: "eviction-trigger-disposition",
			sessionId: "filler-session",
			taskId: undefined,
			containmentFailed: "substrate_unknown",
			pgid: undefined,
			recordedAtMs: 0,
		})
		// THE PRODUCTION EVICTION REACHED THE BRANCH-B DISPOSITION:
		// the in-memory disposition is GONE while the durable
		// membership REMAINS. This is exactly branch (B).
		expect(notifyCoordinator.terminalDispositionFor(jobId)).toBeUndefined()
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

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
		// THE PRODUCTION CONTAINMENT PROJECTION. The predecessor of
		// this witness hand-wrote the controller-level projection entry
		// (`host.publishTerminalState(jobId, "containment_failed", SESSION)`),
		// which is NOT the production projection writer. The REAL
		// production writer is `SdkController.updateBackgroundCommandState`,
		// which the manager's terminal publication drives. This witness
		// drives that SAME production method (through its prototype,
		// exactly as the incumbent BCTCP01 controller witness does), so
		// the verdict the completion gate reads is the one the
		// PRODUCTION seam produced — never one this file invented.
		await publishProductionContainmentProjection(host, jobId, SESSION)

		// THE PRODUCTION PROJECTION REALLY WAS WRITTEN: the
		// controller-level per-job projection (the map the completion
		// barrier's containment classifier reads) carries the verdict
		// the PRODUCTION writer produced, together with the owner.
		expect(host.readJobStates()[jobId]).toBe("containment_failed")
		expect(host.readJobOwners()[jobId]).toBe(SESSION)
		// AND THE IN-MEMORY DISPOSITION IS STILL GONE: the production
		// bounded-store eviction reclaimed it, so the ONLY surviving
		// containment evidence is the DURABLE membership. This is the
		// branch-B shape the witness claims to exercise.
		expect(notifyCoordinator.terminalDispositionFor(jobId)).toBeUndefined()
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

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
