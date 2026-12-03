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

import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	getLatestObservationCapacityDiagnosticSnapshot,
	ObservationCapacityExhaustedError,
} from "../background-notify-coordinator"
import { dumpCompletionIncidentBundle } from "../completion-incident-bundle-runtime"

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

	it("P1.8: the FIRST secondary receipt advances the recovery-availability revision", async () => {
		// The secondary (capacity-drop) store is the SECOND place a
		// terminal fact can become recoverable. The predecessor advanced
		// the recovery-availability revision for the first PRIMARY
		// receipt only, so a state in which the owner's only recoverable
		// fact lived in the secondary store was misread as "nothing
		// changed" by the unchanged-state guard.
		const c = newCoordinator({ maxObservationCapacity: 300, policy: "held" })
		for (let i = 0; i < 129; i += 1) {
			admitNotify(c, `J-${i}`)
		}
		for (let i = 0; i < 128; i += 1) {
			await c.consumeTerminal({
				jobId: `J-${i}`,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}
		const afterPrimary = c.diagnosticObservationCapacitySnapshot().recovery.recoveryRevision
		expect(afterPrimary).toBeGreaterThan(0)

		// The 129th obligation lands in the SECONDARY store: its fact
		// becomes recoverable there, which IS an availability change.
		await c.consumeTerminal({
			jobId: "J-128",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		const afterSecondary = c.diagnosticObservationCapacitySnapshot().recovery.recoveryRevision
		expect(afterSecondary).toBe(afterPrimary + 1)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(1)
	})

	it("P1.9: a DUPLICATE terminal event does not manufacture availability progress", async () => {
		const c = newCoordinator({ maxObservationCapacity: 8, policy: "held" })
		admitNotify(c, "J-1")
		await c.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		const afterFirst = c.diagnosticObservationCapacitySnapshot().recovery
		expect(afterFirst.recoveryRevision).toBeGreaterThan(0)

		// A REPEATED terminal event for the SAME obligation replaces its
		// receipt in place. The fact was already known and recoverable, so
		// recovery availability did NOT change.
		await c.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		const afterDuplicate = c.diagnosticObservationCapacitySnapshot().recovery
		expect(afterDuplicate.recoveryRevision).toBe(afterFirst.recoveryRevision)
		expect(afterDuplicate.progressRevision).toBe(afterFirst.progressRevision)
	})

	it("P1.10: a DUPLICATE settlement does not manufacture availability progress", () => {
		const c = newCoordinator({ maxObservationCapacity: 8 })
		admitNotify(c, "J-1")
		const before = c.diagnosticObservationCapacitySnapshot().recovery

		c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		const afterFirst = c.diagnosticObservationCapacitySnapshot().recovery
		// The obligation is settled — but its terminal fact was NEVER
		// known (no receipt), so nothing about recoverability changed.
		expect(afterFirst.progressRevision).toBe(before.progressRevision + 1)
		expect(afterFirst.recoveryRevision).toBe(before.recoveryRevision)

		// A duplicate settlement finds nothing to settle.
		const duplicate = c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(duplicate.kind).toBe("no_marker")
		const afterDuplicate = c.diagnosticObservationCapacitySnapshot().recovery
		expect(afterDuplicate.progressRevision).toBe(afterFirst.progressRevision)
		expect(afterDuplicate.recoveryRevision).toBe(afterFirst.recoveryRevision)
	})

	it("P1.11: the recovery-availability revision crosses the runtime control boundary", () => {
		// The typed control condition must carry the recovery-availability
		// revision, so the runtime control authority can tell "nothing
		// changed" from "a new terminal fact became recoverable".
		const c = newCoordinator({ maxObservationCapacity: 1, policy: "held" })
		admitNotify(c, "J-1")
		const plan = c.planObservationCapacityRecovery({ owner: OWNER })
		const error = new ObservationCapacityExhaustedError(plan, "[Observation-capacity admission refused: at_capacity (test).]")
		expect(error.controlCondition.kind).toBe("observation_capacity_exhausted")
		expect(error.controlCondition.progressRevision).toBe(plan.progressRevision)
		expect(error.controlCondition.recoveryRevision).toBe(plan.recoveryRevision)
	})

	it("P1.12: the foreign OWNER count is distinguished from the foreign OBLIGATION occupancy", () => {
		const c = newCoordinator({ maxObservationCapacity: 8 })
		// ONE foreign owner holding TWO obligations.
		admitNotify(c, "J-f1", FOREIGN_OWNER)
		admitNotify(c, "J-f2", FOREIGN_OWNER)

		const plan = c.planObservationCapacityRecovery({ owner: OWNER })
		// ONE distinct foreign owner...
		expect(plan.foreignOwnerOccupancy).toBe(1)
		// ...but TWO foreign obligations occupying the budget.
		expect(plan.foreignObligationOccupancy).toBe(2)
		// The reason names BOTH measurements distinctly.
		expect(plan.reason).toContain("foreign_owner_count=1")
		expect(plan.reason).toContain("foreign_obligation_occupancy=2")
	})

	it("P1.13: the consolidated export obtains FRESH state from the live coordinator", async () => {
		// The export must NOT depend on a snapshot somebody published by
		// hand before the export. It obtains the state from the LIVE
		// coordinator at export time.
		//
		// DISCRIMINATOR: this coordinator's capacity (7) and occupancy (2)
		// differ from the previously PUBLISHED snapshot's (4 / 1). An
		// export that read the published snapshot would report 4 / 1.
		const c = newCoordinator({ maxObservationCapacity: 7 })
		admitNotify(c, "J-1")
		admitNotify(c, "J-2")

		const root = mkdtempSync(join(tmpdir(), "capacity-export-fresh-"))
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: root } },
			{ extensionVersion: "test", sourceCommit: undefined, captureProfiles: ["test"] },
		)
		const exported = JSON.parse(readFileSync(join(bundleDir, "observation-capacity.json"), "utf8")) as {
			status?: string
			capacity?: { limit?: number; used?: number }
			recovery?: { progressRevision?: number; recoveryRevision?: number }
		}
		// The export carried the ACTUAL live state — not `unavailable`
		// and not the previously published snapshot.
		expect(exported.status).toBeUndefined()
		expect(exported.capacity?.limit).toBe(7)
		expect(exported.capacity?.used).toBe(2)
		const live = c.diagnosticObservationCapacitySnapshot()
		expect(exported.recovery?.progressRevision).toBe(live.recovery.progressRevision)
		expect(exported.recovery?.recoveryRevision).toBe(live.recovery.recoveryRevision)
	})

	it("P1.14: the export reports unavailable when there is NO live coordinator", async () => {
		// The predecessor fell back to the last PUBLISHED snapshot, so a
		// DISPOSED coordinator's historical state was reported as if it
		// were current. The export must report `unavailable` instead.
		//
		// DISCRIMINATOR: a snapshot WAS published by the coordinator below
		// (limit 5, used 1) before it was disposed. An export that falls
		// back to the published snapshot would report 5 / 1; the export
		// must report `unavailable` because no live coordinator exists.
		const c = newCoordinator({ maxObservationCapacity: 5 })
		admitNotify(c, "J-1")
		// Publishing happens as a side effect of the diagnostic snapshot.
		expect(c.diagnosticObservationCapacitySnapshot().capacity.limit).toBe(5)
		expect(getLatestObservationCapacityDiagnosticSnapshot()).toBeDefined()

		c.dispose()

		const root = mkdtempSync(join(tmpdir(), "capacity-export-unavailable-"))
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: root } },
			{ extensionVersion: "test", sourceCommit: undefined, captureProfiles: ["test"] },
		)
		const exported = JSON.parse(readFileSync(join(bundleDir, "observation-capacity.json"), "utf8")) as {
			status?: string
			reason?: string
			capacity?: { limit?: number; used?: number }
		}
		expect(exported.status).toBe("unavailable")
		expect(exported.reason).toBe("no_live_observation_capacity_coordinator")
		// The stale historical state is NOT reported as current.
		expect(exported.capacity).toBeUndefined()
	})
})
