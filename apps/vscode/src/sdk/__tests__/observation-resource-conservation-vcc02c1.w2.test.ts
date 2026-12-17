/**
 * ACT-CLINEMM-VCC-02-C1 — W2: OBSERVATION RESOURCE CONSERVATION.
 *
 * QUALIFIES THE VCC-02 RETENTION CHANGE (`retainTerminalFactForLaterObligation`,
 * commit 097969f67) against the bounded receipt store's own accounting
 * contract. VCC-02 established that retaining a terminal fact makes a
 * LATE-registered obligation settleable. VCC-02 did NOT establish that
 * retention is capacity-neutral, nor that a retained fact can never be
 * resurrected after the job's obligation was already settled.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every stimulus enters through the
 * production coordinator API (`registerMarker`, `recordTerminalReceipt`,
 * `recordTerminalReceiptFromLifecycle`, `recordNonNotifyTerminalObservation`,
 * `consumeTerminalReceipt`, `pendingNonNotifyDeliveriesForOwner`,
 * `settleDeliveredNonNotifyObservations`, `settleTerminalObservation`). No
 * obligation is mutated directly and no receipt is constructed by hand.
 *
 * The store limits are the REAL production limits (`MAX_TERMINAL_RECEIPTS`);
 * production capacity was not altered to make any arm pass.
 *
 * Arms:
 *   C01  unbacked terminal facts must not take the backing slot a genuinely
 *        admitted obligation needs (below / at / above capacity).
 *   C02  an authorized pending registration competing with admitted debt keeps
 *        either its backing or the truthful incumbent capacity disposition.
 *   C03  a terminal fact published AFTER settlement must not be resurrected as
 *        a retained orphan receipt.
 *   C04  a no-obligation receipt cannot be drained by its own owner, a foreign
 *        owner, or a stale task identity.
 *   C05  retirement (disposal, aborted registration) reclaims every resource
 *        and does not contaminate a subsequent coordinator/owner.
 *   C06  duplicate publication with a conflicting classification neither
 *        multiplies the evidence nor replaces it with an untrusted fact.
 *   C07  a genuine obligation under saturation cannot falsely satisfy the
 *        completion barrier, and keeps a truthful unavailable disposition.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "1797441046122_iq9lx"
const TASK_ID = "1797441046122_iq9lx"
const FOREIGN_SESSION = "someone-else"
const FOREIGN_TASK = "someone-else"

function makeCoordinator(): BackgroundNotifyCoordinator {
	// The PRODUCTION constructor shape (SdkController.ts:2282): the durable
	// lifecycle store is deliberately UNBOUND in production (DJO-01), so no
	// arm may depend on it.
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
}

describe("ACT-CLINEMM-VCC-02-C1 — observation resource conservation (W2)", () => {
	const owned: BackgroundNotifyCoordinator[] = []
	let coordinator: BackgroundNotifyCoordinator

	beforeEach(() => {
		coordinator = makeCoordinator()
		owned.push(coordinator)
	})

	afterEach(() => {
		for (const c of owned.splice(0)) {
			try {
				c.dispose()
			} catch {
				// disposing an already-disposed coordinator must not mask assertions
			}
		}
	})

	function extra(): BackgroundNotifyCoordinator {
		const c = makeCoordinator()
		owned.push(c)
		return c
	}

	function publishCommitted(jobId: string, c = coordinator) {
		return recordTerminalReceiptFromLifecycle(c, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
	}

	/** The REAL production non-notify debt registration (running-handoff shape). */
	function registerDebt(jobId: string, c = coordinator): void {
		const recorded = c.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
	}

	function blockers(c = coordinator): string[] {
		return c.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	function recordTerminal(jobId: string, terminalState: "exited" | "cancelled" = "exited", c = coordinator) {
		return c.recordTerminalReceipt({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState,
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
	}

	/**
	 * Fill the PRIMARY receipt store with n ADMITTED obligations: a marker (the
	 * launch-time obligation) plus its recorded terminal receipt. Uses only the
	 * production APIs; no subprocess is needed because this arm qualifies the
	 * STORE, not the process substrate.
	 */
	function fillAdmitted(n: number, prefix: string, c = coordinator): string[] {
		const ids: string[] = []
		for (let i = 0; i < n; i += 1) {
			const jobId = `${prefix}-${i}`
			c.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(recordTerminal(jobId, "exited", c).kind).toBe("recorded")
			ids.push(jobId)
		}
		return ids
	}

	/** One terminal fact for an identity that holds NO obligation. */
	function unbackedTerminal(jobId: string, c = coordinator) {
		return recordTerminal(jobId, "exited", c)
	}

	// -------------------------------------------------------------------
	// C01 — no interference with the backing a genuine obligation needs
	// -------------------------------------------------------------------
	it("C01/below-capacity: an unbacked terminal fact does not disturb a genuine obligation's backing", () => {
		fillAdmitted(4, "c01b")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(4)

		// An unbacked fact (no admitted or pending observation) arrives.
		expect(unbackedTerminal("c01b-unbacked").kind).toBe("no_obligation")

		// The genuine obligation registered afterwards still gets REAL backing.
		coordinator.registerMarker({ jobId: "c01b-genuine", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(recordTerminal("c01b-genuine").kind).toBe("recorded")
	})

	it("C01/at-capacity: an unbacked terminal fact must not consume the last slot an admitted obligation needs", () => {
		// MATCHED CONTROL: identical store load, the unbacked fact absent.
		const control = extra()
		fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c01c", control)
		control.registerMarker({ jobId: "c01c-genuine", sessionId: SESSION_ID, taskId: TASK_ID })
		const controlResult = recordTerminal("c01c-genuine", "exited", control)
		expect(controlResult.kind).toBe("recorded")

		// TREATMENT: same load, plus ONE unbacked terminal fact first.
		fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c01t")
		expect(unbackedTerminal("c01t-unbacked").kind).toBe("no_obligation")
		coordinator.registerMarker({ jobId: "c01t-genuine", sessionId: SESSION_ID, taskId: TASK_ID })
		const treated = recordTerminal("c01t-genuine")
		// The unbacked fact holds NO obligation, so it must not occupy the only
		// remaining backing slot: the admitted obligation keeps real backing.
		expect(treated.kind).toBe(controlResult.kind)
	})

	it("C01/above-capacity: an unbacked terminal fact is refused once the store is full", () => {
		fillAdmitted(MAX_TERMINAL_RECEIPTS, "c01a")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(unbackedTerminal("c01a-unbacked").kind).toBe("no_obligation")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
	})

	// -------------------------------------------------------------------
	// C02 — pending registration vs already admitted debt
	// -------------------------------------------------------------------
	it("C02: an authorized pending registration competing with admitted debt keeps backing or a truthful capacity disposition", () => {
		const admitted = fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c02")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS - 1)

		// The competing admitted debt occupies the remaining slot.
		const rival = "c02-rival"
		coordinator.registerMarker({ jobId: rival, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(recordTerminal(rival).kind).toBe("recorded")

		// The authorized pending registration: a real capacity permit attached to
		// a real job, then its non-notify debt plus its terminal fact.
		const permit = coordinator.tryReserveObservationCapacity()
		expect(permit.kind).toBe("reserved")
		const permitId = permit.kind === "reserved" ? permit.permitId : ""
		const contested = "c02-contested"
		expect(coordinator.attachReservationToJob({ permitId, jobId: contested }).kind).toBe("attached")
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: contested,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				permitId,
			}).kind,
		).toBe("recorded")

		const recorded = recordTerminal(contested)
		// No silent drop: either real backing, or the incumbent truthful
		// capacity_drop disposition is recorded for it.
		const deliverable = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)
		expect(deliverable).toContain(contested)
		if (recorded.kind === "at_capacity") {
			expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBeGreaterThan(0)
		} else {
			expect(recorded.kind).toBe("recorded")
		}
		// Either way the obligation stays visible to the barrier, and the
		// admitted debt it competed with is untouched.
		expect(blockers()).toContain(contested)
		expect(blockers()).toContain(rival)
		expect(blockers()).toContain(admitted[0])
	})

	// -------------------------------------------------------------------
	// C03 — no receipt resurrection after settlement
	// -------------------------------------------------------------------
	it("C03: a terminal fact published after settlement retains no orphan receipt", () => {
		const jobId = "c03-job"
		publishCommitted(jobId)
		registerDebt(jobId)
		publishCommitted(jobId)
		expect(blockers()).toEqual([jobId])
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)

		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			jobIds: [jobId],
		})
		expect(blockers()).toEqual([])
		// Settlement reclaims the backing slot.
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(0)

		// A DUPLICATE late publication for the settled identity.
		expect(publishCommitted(jobId).kind).toBe("no_obligation")
		expect(blockers()).toEqual([])
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(0)

		// DISTINCT late jobs whose obligations were never admitted retain at most
		// ONE bounded slot each, and never become PHANTOM DEBT for the barrier.
		for (let i = 0; i < 10; i += 1) {
			expect(publishCommitted(`c03-late-${i}`).kind).toBe("no_obligation")
		}
		expect(blockers()).toEqual([])
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(10)
		// (a) none of them is drainable: a retained fact is backing, not a
		//     settlement, and these identities own no obligation.
		for (let i = 0; i < 10; i += 1) {
			expect(
				coordinator.consumeTerminalReceipt({
					jobId: `c03-late-${i}`,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				}).kind,
			).toBe("not_present")
		}
		// (b) RECLAIMABILITY: they cannot starve real work. The store can still
		//     back the FULL production capacity of admitted obligations, because
		//     a retained-unbacked fact yields its slot to an admitted one.
		fillAdmitted(MAX_TERMINAL_RECEIPTS, "c03-fill")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(blockers()).toHaveLength(MAX_TERMINAL_RECEIPTS)
		for (let i = 0; i < 10; i += 1) {
			expect(blockers()).not.toContain(`c03-late-${i}`)
		}
	})

	// -------------------------------------------------------------------
	// C04 — a no-obligation receipt cannot be drained
	// -------------------------------------------------------------------
	it("C04: a no-obligation receipt is refused for the owning, foreign and stale identities", () => {
		const retainedJob = "c04-retained"
		expect(publishCommitted(retainedJob).kind).toBe("no_obligation")

		// Same owner, but holding NO outstanding obligation.
		expect(coordinator.consumeTerminalReceipt({ jobId: retainedJob, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
			"not_present",
		)
		// Foreign owner: the incumbent refusal identity is preserved.
		expect(
			coordinator.consumeTerminalReceipt({
				jobId: retainedJob,
				sessionId: FOREIGN_SESSION,
				taskId: FOREIGN_TASK,
			}).kind,
		).toBe("owner_mismatch")
		// Stale task identity inside the same session.
		expect(coordinator.consumeTerminalReceipt({ jobId: retainedJob, sessionId: SESSION_ID, taskId: "stale-task" }).kind).toBe(
			"owner_mismatch",
		)
		// No positive settlement was manufactured by any refusal.
		expect(blockers()).toEqual([])
	})

	// -------------------------------------------------------------------
	// C05 — retirement reclaims, and does not contaminate successors
	// -------------------------------------------------------------------
	it("C05: aborted registration and disposal reclaim every resource without contaminating successors", () => {
		// Aborted registration: a permit is issued and released without a job.
		const permit = coordinator.tryReserveObservationCapacity()
		expect(permit.kind).toBe("reserved")
		const permitId = permit.kind === "reserved" ? permit.permitId : ""
		expect(coordinator.diagnosticObservationUsed()).toBe(1)
		coordinator.releaseReservation(permitId)
		expect(coordinator.diagnosticPendingReservationCount()).toBe(0)
		expect(coordinator.diagnosticObservationUsed()).toBe(0)

		// Live debt and a retained fact, then disposal.
		fillAdmitted(3, "c05")
		publishCommitted("c05-retained")
		coordinator.dispose()
		expect(coordinator.diagnosticDisposed()).toBe(true)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(0)
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(0)
		expect(coordinator.diagnosticMarkerCount()).toBe(0)
		expect(coordinator.diagnosticObservationUsed()).toBe(0)
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// A subsequent coordinator starts uncontaminated and admits normally.
		const successor = extra()
		expect(successor.diagnosticTerminalReceiptCount()).toBe(0)
		fillAdmitted(1, "c05-successor", successor)
		expect(successor.diagnosticTerminalReceiptCount()).toBe(1)
	})

	// -------------------------------------------------------------------
	// C06 — duplicate publication conservation
	// -------------------------------------------------------------------
	it("C06: a conflicting duplicate publication neither multiplies nor replaces authoritative evidence", () => {
		const jobId = "c06-job"
		registerDebt(jobId)
		expect(publishCommitted(jobId).kind).toBe("recorded")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)

		// A LATER untrusted containment-failure fact must not replace the
		// authoritative committed classification.
		const failed = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4242,
		})
		expect(failed.kind).toBe("ignored")

		// A duplicate committed fact for the same identity replaces IN PLACE.
		expect(publishCommitted(jobId).kind).toBe("recorded")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)

		const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)
		expect(pending).toHaveLength(1)
		expect(pending[0].jobId).toBe(jobId)
		expect(pending[0].terminalState).toBe("exited")
		expect(pending[0].exitCode).toBe(0)
		expect(pending[0].isContainmentFailed).toBe(false)
		// One logical obligation, one slot, unchanged membership.
		expect(blockers()).toEqual([jobId])
	})

	// -------------------------------------------------------------------
	// C07 — genuine obligation under saturation
	// -------------------------------------------------------------------
	it("C07: a genuine obligation under saturation cannot falsely satisfy the completion barrier", () => {
		fillAdmitted(MAX_TERMINAL_RECEIPTS, "c07")
		const genuine = "c07-genuine"
		coordinator.registerMarker({ jobId: genuine, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(recordTerminal(genuine, "cancelled").kind).toBe("at_capacity")

		// The barrier is NOT falsely satisfied: the obligation is still held and
		// the barred identity is still discoverable.
		expect(blockers()).toContain(genuine)

		// The incumbent truthful disposition: the fact WAS observed and refused
		// at capacity, so it is retained as a `capacity_drop` receipt. The model
		// can still observe it through the canonical path, so settlement here is
		// NOT a false success and NOT an abandonment.
		const retainedDisposition = coordinator.settleTerminalObservation({
			jobId: genuine,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(retainedDisposition.kind).toBe("terminal_with_retained_result")
		expect(blockers()).toContain(genuine)

		// The authorized recovery transport drains exactly this identity.
		expect(coordinator.consumeTerminalReceipt({ jobId: genuine, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
			"capacity_drop",
		)
		expect(blockers()).not.toContain(genuine)
		// The admitted obligations it competed with are untouched.
		expect(blockers()).toHaveLength(MAX_TERMINAL_RECEIPTS)
	})
})
