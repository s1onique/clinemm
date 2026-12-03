/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 — W2/W3 GREEN witnesses.
 *
 * These tests exercise the REAL production coordinator
 * (`BackgroundNotifyCoordinator`) — there is no test-local copy of
 * the accounting implementation.
 *
 * Contract under test (W2.1):
 *
 *   One outstanding logical observation obligation owns ONE
 *   observation credit. A permit, a notify marker, a reserved
 *   marker, a held terminal notification, a compact terminal receipt
 *   and a secondary capacity-drop receipt are LIFECYCLE
 *   REPRESENTATIONS of the same obligation — never separate
 *   admissions.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	owner: { sessionId: string; taskId: string | undefined }
	enqueueWake: (input: { sessionId: string; prompt: string; jobId?: string }) => Promise<{
		kind: "delivered" | "rejected" | "session_gone"
	}>
	otherOwner: { sessionId: string; taskId: string | undefined }
}

function newHarness(opts?: { maxObservationCapacity?: number }): Harness {
	const owner = { sessionId: "sess-1", taskId: "task-1" }
	const otherOwner = { sessionId: "sess-2", taskId: "task-2" }
	const enqueueWake: Harness["enqueueWake"] = async () => ({ kind: "delivered" })
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: enqueueWake,
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity,
		// Deterministic policy: the terminal fact is DRAINED (the
		// wake is the canonical delivery authority).
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})
	return { coordinator, owner, otherOwner, enqueueWake }
}

/** Admit one notify-owned background command the way production does. */
function admitNotify(h: Harness, jobId: string): string {
	const reservation = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	const attached = h.coordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
		owner: h.owner,
	})
	if (attached.kind !== "attached") {
		throw new Error(`attach refused: ${attached.kind}`)
	}
	const registered = h.coordinator.registerMarker({
		jobId,
		sessionId: h.owner.sessionId,
		taskId: h.owner.taskId,
		permitId: reservation.permitId,
	})
	if (registered.kind !== "registered") {
		throw new Error(`register refused: ${registered.kind}`)
	}
	return reservation.permitId
}

describe("ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 / W2-W3 conservation", () => {
	it("C01: an empty coordinator holds zero credits", () => {
		const h = newHarness()
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("C02: a successful reservation acquires exactly one credit", () => {
		const h = newHarness()
		const r = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
		expect(r.kind).toBe("reserved")
		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})

	it("C03: a duplicate reservation with the same permitId does not double-charge", () => {
		const h = newHarness()
		const first = h.coordinator.tryReserveObservationCapacity({ owner: h.owner, permitId: "P1" })
		expect(first.kind).toBe("reserved")
		const second = h.coordinator.tryReserveObservationCapacity({ owner: h.owner, permitId: "P1" })
		expect(second.kind).toBe("reserved")
		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})

	it("C04: attaching a permit to a job conserves the credit", () => {
		const h = newHarness()
		const r = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
		if (r.kind !== "reserved") return
		expect(h.coordinator.computeObservationUsed()).toBe(1)
		h.coordinator.attachReservationToJob({ permitId: r.permitId, jobId: "J-1", owner: h.owner })
		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})

	it("C05: a terminal receipt is a representation of the SAME obligation, not a new credit", async () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		const heldCoordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => h.owner,
			enqueueTerminalWake: h.enqueueWake,
			now: () => Date.now(),
			maxObservationCapacity: 4,
			consumeTerminalAuthority: async () => ({
				kind: "directive" as const,
				value: { kind: "held" as const, jobId: "J-1", heldCount: 1 },
				summary: "test",
				requestId: null,
			}),
		})
		const r = heldCoordinator.tryReserveObservationCapacity({ owner: h.owner })
		if (r.kind !== "reserved") return
		heldCoordinator.attachReservationToJob({ permitId: r.permitId, jobId: "J-1", owner: h.owner })
		heldCoordinator.registerMarker({
			jobId: "J-1",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
			permitId: r.permitId,
		})
		await heldCoordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(heldCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
		expect(heldCoordinator.computeObservationUsed()).toBe(1)
	})

	it("C06: an in-band (drained) terminal settlement reclaims the credit", async () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		admitNotify(h, "J-1")
		await h.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("C07: an owner-matched canonical status observation reclaims the credit", () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		admitNotify(h, "J-1")
		const decision = h.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
			resolution: "canonical_status_observed",
		})
		expect(decision.kind).toBe("resolved")
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("C08: an evicted heavy snapshot still yields a truthful compact observation", () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		admitNotify(h, "J-1")
		h.coordinator.recordTerminalReceipt({
			jobId: "J-1",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
			terminalState: "exited",
			exitCode: 7,
			reason: undefined,
			isContainmentFailed: false,
		})
		const consumed = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
		})
		expect(consumed.kind).toBe("resolved")
		if (consumed.kind !== "resolved") return
		// Truthful: the exit code is preserved, the output is NOT
		// fabricated.
		expect(consumed.receipt.exitCode).toBe(7)
		expect(consumed.receipt.outputRetained).toBe(false)
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("C10: a duplicate terminal event is idempotent", async () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		admitNotify(h, "J-1")
		const first = await h.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		const second = await h.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(first.kind).toBe("drained")
		expect(second.kind).toBe("no_marker")
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("C11: a foreign owner can neither consume nor release an obligation", () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		admitNotify(h, "J-1")
		const foreign = h.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: h.otherOwner.sessionId,
			taskId: h.otherOwner.taskId,
			resolution: "canonical_status_observed",
		})
		expect(foreign.kind).toBe("no_marker")
		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})

	it("C14: concurrent admissions at capacity never oversubscribe", () => {
		const h = newHarness({ maxObservationCapacity: 3 })
		const results = [
			h.coordinator.tryReserveObservationCapacity({ owner: h.owner }),
			h.coordinator.tryReserveObservationCapacity({ owner: h.owner }),
			h.coordinator.tryReserveObservationCapacity({ owner: h.owner }),
			h.coordinator.tryReserveObservationCapacity({ owner: h.owner }),
		]
		expect(results.filter((r) => r.kind === "reserved").length).toBe(3)
		expect(results.filter((r) => r.kind === "at_capacity").length).toBe(1)
		expect(h.coordinator.computeObservationUsed()).toBe(3)
	})
})
