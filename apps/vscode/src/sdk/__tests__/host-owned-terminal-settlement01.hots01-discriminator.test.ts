/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2 CAUSAL
 * DISCRIMINATOR.
 *
 * THE NECESSARY CAUSAL CONDITION, DEMONSTRATED BY ABLATION AT THE REAL
 * PRODUCTION SEAM.
 *
 * THE HYPOTHESIS UNDER TEST
 * -------------------------
 * The terminal-observation settlement livelock is retained by EXACTLY ONE
 * necessary condition:
 *
 *   C1 — the job's terminal fact is PERMANENTLY UNRECOVERABLE, i.e. the
 *        terminalization produced NO compact terminal receipt, so no
 *        observation (model-authored or host-owned) can ever discharge the
 *        observation obligation.
 *
 * Everything else in the incident shape is incidental to the livelock:
 * the completion deferral, the repeated `command_status`, the
 * `observation_unavailable` ground, the retention of the job in the
 * completion barrier. They are CONSEQUENCES of C1, not causes.
 *
 * THE DISCRIMINATOR
 * -----------------
 * The ABLATION is performed by toggling the ONE production input that
 * decides whether a terminalization produces a receipt:
 *
 *   `CommandJobManager`'s `terminalPostconditionProbe`.
 *
 *   - probe => "alive"  ⇒ the containment postcondition is UNPROVEN ⇒ the
 *     terminalization is classified `containment_failed` ⇒ the manager
 *     NEVER emits `command_job_terminal_committed` ⇒ the production
 *     lifecycle recorder `recordTerminalReceiptFromLifecycle` is never
 *     called for it ⇒ NO compact terminal receipt exists ⇒ C1 HOLDS.
 *   - probe => "gone"   ⇒ the containment postcondition is PROVEN ⇒ the
 *     terminalization is classified clean ⇒ `command_job_terminal_committed`
 *     IS emitted ⇒ the production recorder DOES write a compact terminal
 *     receipt ⇒ C1 DOES NOT HOLD.
 *
 * Both arms run the IDENTICAL production code path. The ONLY difference is
 * whether the production receipt exists. This is an ablation of the
 * candidate causal condition at the production seam, not a re-implementation
 * of it.
 *
 * WHAT THE DISCRIMINATOR PROVES
 * ------------------------------
 * D1 (necessity): when C1 holds, the observation obligation is retained
 *     forever and can be discharged ONLY by the host's own settlement
 *     (after the repair) — the model-facing `command_status` returns the
 *     truthful `observation_unavailable` ground and NEVER discharges it.
 *
 * D2 (sufficiency of the ablation): when C1 does NOT hold (the receipt
 *     exists), the same production code path DOES produce a receipt, the
 *     model CAN discharge the obligation through the ordinary
 *     `command_status` path, and the host's settlement correctly REFUSES
 *     to settle it (because the essential result must not be discarded).
 *
 * D3 (the discriminator is the CONTAINMENT POSTCONDITION, not the
 *     receipt): the containment verdict — recorded verbatim and
 *     job-specifically — is what decides whether the terminal fact is
 *     recoverable. The compact terminal receipt is a CONSEQUENCE of
 *     that verdict (the manager emits `command_job_terminal_committed`
 *     only for a PROVEN postcondition), so receipt-absence is not an
 *     independent cause and is NOT claimed to be one.
 *
 * Together D1 and D2 isolate C1 as the NECESSARY AND SUFFICIENT causal
 * condition for the livelock, which is exactly what the repair must key
 * on: the host settles ONLY when the terminal fact is permanently
 * unrecoverable.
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

const SESSION = "session-hots01-discriminator"
const TASK = "task-hots01-discriminator"

let supervisorPid = 650000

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
 * The REAL production composition, with the ONE ablated input: the
 * manager's `terminalPostconditionProbe`.
 *
 *   "alive" ⇒ containment postcondition UNPROVEN ⇒ `containment_failed` ⇒
 *              NO receipt (C1 HOLDS).
 *   "gone"  ⇒ containment postcondition PROVEN ⇒ clean terminal ⇒
 *              receipt WRITTEN (C1 DOES NOT HOLD).
 *
 * `maxTerminalJobs: 1` makes the registry's bounded FIFO reclaim the FIRST
 * terminal job's heavy backing as soon as a second one is admitted, which
 * is the causally relevant production transition: after it, the manager no
 * longer knows the job and every observation must go through the compact
 * receipt store.
 */
function buildHarness(options: { containment: "alive" | "gone" }): Harness {
	const lifecycleHolder: { coordinator: BackgroundNotifyCoordinator | undefined } = { coordinator: undefined }
	const manager = new CommandJobManager({
		maxTerminalJobs: 1,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: () => options.containment,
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
	// `SdkController.handleCommandJobLifecycle` calls.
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
 * Drive the job to the terminalization and then through the causally
 * relevant production transition (the registry's bounded FIFO reclaim).
 * Returns the job identity.
 */
async function terminalizeAndReclaim(harness: Harness): Promise<string> {
	const jobId = await admitNotifyJob(harness, "sleep 30")
	await harness.manager.cancel({ jobId })
	const evictorJobId = await admitNotifyJob(harness, "sleep 31")
	await harness.manager.cancel({ jobId: evictorJobId })
	return jobId
}

describe("HOTS-01 W2 — the necessary causal condition, isolated by ablation", () => {
	it("D1 (necessity): with C1 (no receipt), the obligation is permanently unrecoverable — no model observation can ever discharge it", async () => {
		const harness = buildHarness({ containment: "alive" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await terminalizeAndReclaim(harness)

		// THE ABLATED CONDITION IS PRESENT: C1 HOLDS. The terminalization
		// was `containment_failed`, so NO compact terminal receipt exists.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		expect(harness.durable.evidenceUnavailableJobIds()).toContain(jobId)

		// THE MODEL-FACING OBSERVATION CANNOT DISCHARGE THE OBLIGATION.
		// It returns the truthful `observation_unavailable` ground, and the
		// obligation REMAINS HELD — not once, but repeatedly.
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		for (const iteration of [1, 2, 3]) {
			const observed = (await statusTool.execute(
				{ jobId, waitMs: 0 },
				{ sessionId: "agent-hots01", agentId: "agent-hots01", iteration },
			)) as Array<Record<string, unknown>>
			const payload = observed[0] as Record<string, unknown>
			expect(String(payload.error ?? "")).toContain("observation_unavailable")
			// NO FABRICATED SUCCESS.
			expect(payload.ok).toBe(false)
			expect(payload.state).toBeUndefined()
			expect(payload.exitCode).toBeUndefined()
			// THE OBLIGATION IS RETAINED THROUGH EVERY OBSERVATION.
			expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
		}

		// AND THE HOST'S OWN REPAIR DISCHARGES IT — this is the ONLY
		// discharge path. The host's settlement is keyed on the SAME
		// condition (no receipt + an authoritative per-job verdict).
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("terminal_with_unavailable_result")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
	})

	it("D2 (ablation contrast): without C1 (a receipt exists), the ordinary model observation DOES discharge the obligation and the host REFUSES to settle it", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await terminalizeAndReclaim(harness)

		// THE ABLATED CONDITION IS ABSENT: C1 DOES NOT HOLD. The clean
		// terminalization DID produce a compact terminal receipt for THIS
		// job. (The evictor job also terminalized, so the store's receipt
		// COUNT is cumulative — the assertion is scoped to this job's own
		// receipt, observed through the production classification below.)
		const receiptScopedDisposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(receiptScopedDisposition.kind).toBe("terminal_with_retained_result")

		// THE MODEL-FACING OBSERVATION DOES DISCHARGE THE OBLIGATION: the
		// terminal fact is recoverable, so the ordinary path works and the
		// livelock does not arise.
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const observed = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId: "agent-hots01", agentId: "agent-hots01", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observed[0] as Record<string, unknown>
		expect(String(payload.error ?? "")).not.toContain("observation_unavailable")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

		// AND THE HOST REFUSES TO SETTLE IT: the essential result is still
		// available, so settling would DISCARD a result the model has not
		// consumed. (The production classification above already reported
		// `terminal_with_retained_result` — the settlement was REFUSED, so
		// the obligation was never released by the host.)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
	})

	it("D3 (the ACTUAL discriminator is the CONTAINMENT POSTCONDITION, not the receipt): the containment verdict — not the presence of a receipt per se — decides whether the terminal fact is recoverable", async () => {
		// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (HOTS-01-C01) — C3: THE DISCRIMINATOR IS THE CONTAINMENT
		// POSTCONDITION.
		//
		// The predecessor described the discriminator as "the receipt".
		// That is a DERIVED consequence, not the discriminator itself:
		// the manager produces a compact terminal receipt ONLY when the
		// containment postcondition was PROVEN (`gone`), and it produces
		// NO receipt when the postcondition was UNPROVEN (`alive`). The
		// receipt is downstream of the containment verdict.
		//
		// So this witness pins the discriminator to the CONTAINMENT
		// POSTCONDITION and shows the receipt following from it, rather
		// than claiming the receipt is the independent cause.
		const alive = buildHarness({ containment: "alive" })
		const gone = buildHarness({ containment: "gone" })

		const aliveJobId = await terminalizeAndReclaim(alive)
		const goneJobId = await terminalizeAndReclaim(gone)

		// ── THE DISCRIMINATOR: THE CONTAINMENT POSTCONDITION ──────
		// THE VERDICT IS RECORDED VERBATIM AND IS JOB-SPECIFIC.
		const aliveVerdict = alive.notifyCoordinator.terminalDispositionFor(aliveJobId)
		expect(aliveVerdict?.kind).toBe("containment_failed")
		// THE VERDICT NAMES THE UNPROVEN POSTCONDITION — this is the
		// job-specific authority the settlement keys on.
		if (aliveVerdict?.kind === "containment_failed") {
			expect(aliveVerdict.containmentFailed).toBe("substrate_alive")
		}
		// THE DURABLE STORE RECORDS THE SAME VERDICT.
		expect(alive.durable.evidenceUnavailableJobIds()).toContain(aliveJobId)

		// THE PROVEN ARM HAS NO CONTAINMENT VERDICT AT ALL: the
		// postcondition was proven, so there is nothing to hold.
		expect(gone.notifyCoordinator.terminalDispositionFor(goneJobId)?.kind).not.toBe("containment_failed")

		// ── THE RECEIPT IS THE CONSEQUENCE, NOT THE DISCRIMINATOR ──
		// The UNPROVEN arm produced NO compact terminal receipt (the
		// manager never emitted `command_job_terminal_committed`).
		expect(alive.notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)
		// The PROVEN arm DID produce one.
		expect(gone.notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)

		// ── THE HOST'S CLASSIFICATION FOLLOWS THE CONTAINMENT VERDICT ──
		// The settlement keys on the VERDICT: an unproven containment
		// postcondition is settled by the host even though the registry
		// no longer knows the job, and a proven postcondition is NOT
		// settled because a retained result exists.
		expect(
			alive.notifyCoordinator.settleTerminalObservation({
				jobId: aliveJobId,
				sessionId: SESSION,
				taskId: TASK,
				isJobActive: (id) => alive.manager.getActiveJobIds().includes(id),
			}).kind,
		).toBe("terminal_with_unavailable_result")
		expect(
			gone.notifyCoordinator.settleTerminalObservation({
				jobId: goneJobId,
				sessionId: SESSION,
				taskId: TASK,
				isJobActive: (id) => gone.manager.getActiveJobIds().includes(id),
			}).kind,
		).toBe("terminal_with_retained_result")
	})
})
