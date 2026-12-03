/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 — W1 RED witnesses.
 *
 * These tests exercise the REAL production coordinator
 * (`BackgroundNotifyCoordinator`) — no test-local copy of the
 * accounting implementation. The purpose is to discriminate which
 * observation-capacity defects actually reproduce at the
 * production seam, before any repair is authored (W2/W3).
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

function newHarness(opts?: { maxObservationCapacity?: number }): Harness {
	const owner = { sessionId: "sess-1", taskId: "task-1" }
	const enqueueWake: Harness["enqueueWake"] = async () => ({ kind: "delivered" })
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: enqueueWake,
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity,
		// Deterministic policy: every terminal fact drains (the
		// "no other notify job in flight" case).
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})
	return { coordinator, owner, enqueueWake }
}

/** Admit one notify-owned background command the way production does. */
function admitNotify(h: Harness, jobId: string): { permitId: string } {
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
	return { permitId: reservation.permitId }
}

describe("ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 / W1 RED", () => {
	it("RED-A: one admitted obligation must not be charged twice (marker + compact receipt)", async () => {
		const h = newHarness({ maxObservationCapacity: 8 })
		admitNotify(h, "J-1")
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		// The terminal fact is delivered through the canonical wake
		// authority (the `drained` decision) — an AUTHORIZED
		// DELIVERY SETTLEMENT. The obligation is settled, so the
		// credit is released exactly once (it must not be stranded
		// as a leaked reserved marker / compact receipt, and it must
		// not be double-charged while it was outstanding).
		await h.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("RED-A2: occupancy must never exceed the configured capacity after a terminal commit", async () => {
		const h = newHarness({ maxObservationCapacity: 4 })
		for (let i = 0; i < 4; i += 1) {
			admitNotify(h, `J-${i}`)
		}
		expect(h.coordinator.computeObservationUsed()).toBe(4)

		await h.coordinator.consumeTerminal({
			jobId: "J-0",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		expect(h.coordinator.computeObservationUsed()).toBeLessThanOrEqual(4)
	})

	it("RED-B: a capacity credit must not disappear during reservation transfer", () => {
		const h = newHarness({ maxObservationCapacity: 8 })
		const reservation = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
		if (reservation.kind !== "reserved") return
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		h.coordinator.attachReservationToJob({
			permitId: reservation.permitId,
			jobId: "J-transfer",
			owner: h.owner,
		})

		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})

	it("RED-C: a settled obligation must release every capacity-bearing representation", () => {
		const h = newHarness({ maxObservationCapacity: 8 })
		admitNotify(h, "J-settle")

		const decision = h.coordinator.resolveObligation({
			jobId: "J-settle",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
			resolution: "canonical_status_observed",
		})
		expect(decision.kind).toBe("resolved")

		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("RED-C2: terminal commit followed by canonical observation must release the credit", async () => {
		const h = newHarness({ maxObservationCapacity: 8 })
		admitNotify(h, "J-settle2")
		await h.coordinator.consumeTerminal({
			jobId: "J-settle2",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		h.coordinator.resolveObligation({
			jobId: "J-settle2",
			sessionId: h.owner.sessionId,
			taskId: h.owner.taskId,
			resolution: "canonical_status_observed",
		})
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})

	it("RED-D: an unchanged exhausted admission state must not admit again", () => {
		const h = newHarness({ maxObservationCapacity: 1 })
		admitNotify(h, "J-cap")
		const refused = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
		expect(refused.kind).toBe("at_capacity")
		const used = h.coordinator.computeObservationUsed()
		const refusedAgain = h.coordinator.tryReserveObservationCapacity({ owner: h.owner })
		expect(refusedAgain.kind).toBe("at_capacity")
		expect(h.coordinator.computeObservationUsed()).toBe(used)
	})
})
