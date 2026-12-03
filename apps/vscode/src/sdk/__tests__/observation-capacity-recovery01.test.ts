/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 — W4 recovery witnesses.
 *
 * These tests exercise the REAL production coordinator
 * (`BackgroundNotifyCoordinator`) and the REAL admission seam.
 * There is no test-local copy of the accounting or the recovery
 * logic.
 *
 * Contract under test:
 *
 *   - An exhausted observation budget is a TYPED runtime condition
 *     with a bounded, actionable recovery plan computed from
 *     authoritative runtime facts.
 *   - A repeated refusal against an UNCHANGED capacity state is
 *     not progress: it escalates to an explicit blocked
 *     disposition instead of looping.
 *   - The recovery plan never exposes another owner's job content.
 *   - A legitimate release of capacity makes admission available
 *     again.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	owner: { sessionId: string; taskId: string | undefined }
	enqueueWake: (input: { sessionId: string; prompt: string; jobId?: string }) => Promise<{
		kind: "delivered" | "rejected" | "session_gone"
	}>
}

function newCoordinator(opts: {
	maxObservationCapacity: number
	owner?: { sessionId: string; taskId: string | undefined }
}): Harness {
	const owner = opts.owner ?? { sessionId: "sess-1", taskId: "task-1" }
	const enqueueWake: Harness["enqueueWake"] = async () => ({ kind: "delivered" })
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: enqueueWake,
		now: () => Date.now(),
		maxObservationCapacity: opts.maxObservationCapacity,
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})
	return { coordinator, owner, enqueueWake }
}

function admitNotify(
	c: { coordinator: BackgroundNotifyCoordinator; owner: { sessionId: string; taskId: string | undefined } },
	jobId: string,
): void {
	const reservation = c.coordinator.tryReserveObservationCapacity({ owner: c.owner })
	if (reservation.kind !== "reserved") throw new Error(`reservation refused: ${reservation.kind}`)
	c.coordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
		owner: c.owner,
	})
	c.coordinator.registerMarker({
		jobId,
		sessionId: c.owner.sessionId,
		taskId: c.owner.taskId,
		permitId: reservation.permitId,
	})
}

describe("ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 / W4 recovery", () => {
	it("C19: a repeated refusal on an UNCHANGED exhausted state escalates to blocked", () => {
		const c = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(c, "J-1")

		const first = c.coordinator.tryReserveObservationCapacity({ owner: c.owner })
		expect(first.kind).toBe("at_capacity")

		const planFirst = c.coordinator.planObservationCapacityRecovery({ owner: c.owner })
		expect(planFirst.disposition).toBe("blocked")
		// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 (W4):
		// the reason reports OUTSTANDING obligations. A notification marker
		// proves an obligation is outstanding — never that a process is
		// running (process liveness is the CommandJobManager's authority).
		expect(planFirst.reason).toContain("owner_obligations_outstanding")
		const revision = planFirst.progressRevision

		// A second refusal against the SAME unchanged state must not
		// report progress — the revision is unchanged.
		const planSecond = c.coordinator.planObservationCapacityRecovery({ owner: c.owner })
		expect(planSecond.progressRevision).toBe(revision)
		expect(planSecond.disposition).toBe("blocked")
		expect(c.coordinator.computeObservationUsed()).toBe(1)
	})

	it("C19b: the plan is bounded and never exposes another owner's job content", () => {
		const c = newCoordinator({ maxObservationCapacity: 2 })
		admitNotify(c, "J-mine")
		// A foreign owner's obligation.
		const foreignOwner = { sessionId: "sess-other", taskId: "task-other" }
		const foreignReservation = c.coordinator.tryReserveObservationCapacity({ owner: foreignOwner })
		if (foreignReservation.kind !== "reserved") throw new Error("expected reserved")
		c.coordinator.attachReservationToJob({
			permitId: foreignReservation.permitId,
			jobId: "J-foreign",
			owner: foreignOwner,
		})
		c.coordinator.registerMarker({
			jobId: "J-foreign",
			sessionId: foreignOwner.sessionId,
			taskId: foreignOwner.taskId,
			permitId: foreignReservation.permitId,
		})

		const plan = c.coordinator.planObservationCapacityRecovery({ owner: c.owner })
		expect(plan.foreignOwnerOccupancy).toBeGreaterThan(0)
		expect(plan.actionableJobIds).not.toContain("J-foreign")
		expect(plan.outstandingOwnerJobIds).not.toContain("J-foreign")
		expect(plan.unobservedJobIds).not.toContain("J-foreign")
		expect(plan.actionableJobIds.length).toBeLessThanOrEqual(32)
	})

	it("C20: a legitimate settlement makes admission available again", () => {
		const c = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(c, "J-1")
		expect(c.coordinator.tryReserveObservationCapacity({ owner: c.owner }).kind).toBe("at_capacity")

		const before = c.coordinator.observationCapacityProgressRevision
		c.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: c.owner.sessionId,
			taskId: c.owner.taskId,
			resolution: "canonical_status_observed",
		})
		const after = c.coordinator.observationCapacityProgressRevision
		expect(after).toBeGreaterThan(before)

		const retried = c.coordinator.tryReserveObservationCapacity({ owner: c.owner })
		expect(retried.kind).toBe("reserved")
	})

	it("the diagnostic snapshot reports the capacity contract shape", () => {
		const c = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(c, "J-1")
		const snapshot = c.coordinator.diagnosticObservationCapacitySnapshot()
		expect(snapshot.capacity.limit).toBe(4)
		expect(snapshot.capacity.used).toBe(1)
		expect(snapshot.capacity.distinctOutstandingObligations).toBe(1)
		expect(snapshot.reservations.attached).toBe(1)
		expect(snapshot.reservations.unattached).toBe(0)
		expect(snapshot.representations.notificationMarkers).toBe(1)
		expect(typeof snapshot.recovery.progressRevision).toBe("number")
	})

	it("a long-horizon lifecycle returns to the expected baseline", async () => {
		const c = newCoordinator({ maxObservationCapacity: 16 })
		for (let i = 0; i < 64; i += 1) {
			const jobId = `J-${i}`
			admitNotify(c, jobId)
			await c.coordinator.consumeTerminal({
				jobId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
			expect(c.coordinator.computeObservationUsed()).toBeLessThanOrEqual(16)
		}
		expect(c.coordinator.computeObservationUsed()).toBe(0)
	})
})
