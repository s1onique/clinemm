/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 — W4 P1
 * witnesses.
 *
 * These witnesses exercise the REAL production coordinator
 * (`BackgroundNotifyCoordinator`). Every assertion observes an actual
 * production effect:
 *
 *   - P1.1  a GENUINE credit release advances the progress revision
 *           exactly once, through the single authoritative settlement
 *           path;
 *   - P1.2  a DUPLICATE settlement callback does NOT advance it;
 *   - P1.3  a REFUSED admission does NOT advance it;
 *   - P1.4  a terminalization that changes recovery availability
 *           WITHOUT releasing a credit advances the recovery revision
 *           (so it is not misread as "no progress");
 *   - P1.5  the foreign-owner occupancy counts DISTINCT foreign owners,
 *           not foreign representations;
 *   - P1.6  a notification marker is reported as an OUTSTANDING
 *           obligation, never as proof of a running process;
 *   - P1.7  the capacity diagnostic snapshot is published for the
 *           existing consolidated export and carries the real capacity
 *           and recovery state.
 *
 * No test-local copy of the accounting or the recovery logic exists
 * here: every expectation is observed on the production object.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, getLatestObservationCapacityDiagnosticSnapshot } from "../background-notify-coordinator"

const OWNER = { sessionId: "sess-1", taskId: "task-1" }
const FOREIGN_OWNER = { sessionId: "sess-2", taskId: "task-2" }

function newCoordinator(opts?: {
	maxObservationCapacity?: number
	/**
	 * The terminal-authority verdict.
	 *
	 *   - `drained` — the terminal fact is DELIVERED now: the wake is
	 *     dispatched and (with the delivered transport) the obligation
	 *     is settled, so the credit IS released.
	 *   - `held`    — the terminal fact is HELD: it is KNOWN and
	 *     recoverable through `command_status`, but the obligation stays
	 *     outstanding, so the credit is NOT released.
	 */
	policy?: "drained" | "held"
}): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity ?? 8,
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value:
				(opts?.policy ?? "drained") === "held"
					? { kind: "held" as const, jobId: "J", heldCount: 1 }
					: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})
}

/** Admit one notify-owned background obligation the way production does. */
function admitNotify(
	c: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined } = OWNER,
): void {
	const reservation = c.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	const attached = c.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
		owner,
	})
	if (attached.kind !== "attached") {
		throw new Error(`attach refused: ${attached.kind}`)
	}
	const registered = c.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	if (registered.kind !== "registered") {
		throw new Error(`register refused: ${registered.kind}`)
	}
}

describe("ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 / W4 P1", () => {
	it("P1.1: a genuine credit release advances the progress revision exactly once", () => {
		const c = newCoordinator()
		admitNotify(c, "J-1")
		const before = c.observationCapacityProgressRevision

		const decision = c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(decision.kind).toBe("resolved")
		// The credit was genuinely released: the outstanding count
		// dropped AND the revision advanced exactly once.
		expect(c.diagnosticObservationCapacitySnapshot().capacity.used).toBe(0)
		expect(c.observationCapacityProgressRevision).toBe(before + 1)
	})

	it("P1.2: a duplicate settlement callback does NOT advance the revision", () => {
		const c = newCoordinator()
		admitNotify(c, "J-1")
		c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		const afterFirst = c.observationCapacityProgressRevision

		// The duplicate callback finds nothing to settle.
		const duplicate = c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(duplicate.kind).toBe("no_marker")
		expect(c.observationCapacityProgressRevision).toBe(afterFirst)
	})

	it("P1.3: a refused admission does NOT advance the revision", () => {
		const c = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(c, "J-1")
		const before = c.observationCapacityProgressRevision

		const refused = c.tryReserveObservationCapacity({ owner: OWNER })
		expect(refused.kind).toBe("at_capacity")
		expect(c.observationCapacityProgressRevision).toBe(before)
	})

	it("P1.4: a terminalization that changes recovery availability advances the recovery revision", async () => {
		// The `held` verdict: the terminal fact becomes KNOWN (and
		// recoverable) while the obligation — and therefore the credit
		// — stays outstanding.
		const c = newCoordinator({ policy: "held" })
		admitNotify(c, "J-1")

		const beforePlan = c.planObservationCapacityRecovery({ owner: OWNER })
		// Before the terminalization there is no recoverable terminal
		// fact: the owner obligation is merely outstanding.
		expect(beforePlan.actionableJobIds).toHaveLength(0)

		await c.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		const afterPlan = c.planObservationCapacityRecovery({ owner: OWNER })
		// The terminal fact is now KNOWN and recoverable — recovery
		// availability changed.
		expect(afterPlan.actionableJobIds).toContain("J-1")
		expect(afterPlan.recoveryRevision).toBeGreaterThan(beforePlan.recoveryRevision)
		// The credit was NOT released: the fact is recoverable but the
		// obligation is still outstanding.
		expect(afterPlan.progressRevision).toBe(beforePlan.progressRevision)
		expect(c.diagnosticObservationCapacitySnapshot().capacity.used).toBe(1)
	})

	it("P1.5: the foreign-owner occupancy counts DISTINCT foreign owners", () => {
		const c = newCoordinator({ maxObservationCapacity: 8 })
		// ONE foreign owner holding TWO obligations.
		admitNotify(c, "J-f1", FOREIGN_OWNER)
		admitNotify(c, "J-f2", FOREIGN_OWNER)

		const plan = c.planObservationCapacityRecovery({ owner: OWNER })
		// TWO foreign representations, but ONE distinct foreign owner.
		expect(plan.foreignOwnerOccupancy).toBe(1)
		expect(plan.outstandingOwnerJobIds).not.toContain("J-f1")
		expect(plan.outstandingOwnerJobIds).not.toContain("J-f2")
	})

	it("P1.6: a notification marker is an OUTSTANDING obligation, never proof of a running process", () => {
		const c = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(c, "J-1")

		const plan = c.planObservationCapacityRecovery({ owner: OWNER })
		expect(plan.outstandingOwnerJobIds).toContain("J-1")
		// The plan never asserts process liveness: the reason names the
		// OUTSTANDING obligation, not a running process.
		expect(plan.reason).toContain("owner_obligations_outstanding")
		expect(plan.reason).not.toContain("still_running")
	})

	it("P1.7: the capacity diagnostic snapshot is published for the consolidated export", () => {
		const c = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(c, "J-1")
		const snapshot = c.diagnosticObservationCapacitySnapshot()

		const published = getLatestObservationCapacityDiagnosticSnapshot()
		expect(published).toBeDefined()
		expect(published?.capacity.limit).toBe(4)
		expect(published?.capacity.used).toBe(snapshot.capacity.used)
		expect(published?.representations.notificationMarkers).toBe(1)
		expect(typeof published?.recovery.progressRevision).toBe("number")
		expect(typeof published?.recovery.recoveryRevision).toBe("number")
	})
})
