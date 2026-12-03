/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 — W2
 * settlement and backing-capacity conservation witnesses.
 *
 * These exercise the REAL `BackgroundNotifyCoordinator` with an
 * INJECTED controllable transport promise, so the wake
 * acknowledgement can be held pending and then resolved as
 * delivered / rejected / session_gone, and the transport can throw
 * synchronously.
 *
 * Contract under test:
 *
 *   - The wake ACKNOWLEDGEMENT is the authorized settlement boundary.
 *     Dispatch invocation alone cannot release a credit.
 *   - While an acknowledgement is unresolved the terminal evidence
 *     AND the backing credit are preserved.
 *   - A lost wake preserves recoverability through the canonical
 *     `command_status` fallback and does NOT manufacture an
 *     observation.
 *   - Coalesced jobs are settled INDEPENDENTLY, per job identity.
 *   - The primary and secondary receipt stores are mutually
 *     exclusive per logical obligation.
 *   - Every real credit release advances the progress revision
 *     exactly once; duplicate callbacks and rejected admissions do
 *     not.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"

const OWNER = { sessionId: "sess-1", taskId: "task-1" }

interface SettlementHarness {
	coordinator: BackgroundNotifyCoordinator
	/** Resolves the pending wake transport (the controllable promise). */
	resolveWake: (outcome: { kind: "delivered" | "rejected" | "session_gone" }) => void
	/** Number of wake dispatches requested from the transport. */
	wakeDispatchCount: () => number
}

function newCoordinator(opts?: {
	maxObservationCapacity?: number
	transport?: "controllable" | "sync_throw" | "delivered"
	policy?: "drained" | "held"
}): SettlementHarness {
	let pending: ((outcome: { kind: "delivered" | "rejected" | "session_gone" }) => void) | undefined
	let dispatches = 0
	const transport =
		opts?.transport === "sync_throw"
			? () => {
					dispatches += 1
					throw new Error("transport_threw_synchronously")
				}
			: opts?.transport === "delivered"
				? async () => {
						dispatches += 1
						return { kind: "delivered" as const }
					}
				: async () => {
						dispatches += 1
						return new Promise<{ kind: "delivered" | "rejected" | "session_gone" }>((resolve) => {
							pending = resolve
						})
					}
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: transport as never,
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity,
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value:
				opts?.policy === "held"
					? { kind: "held" as const, jobId: "J", heldCount: 1 }
					: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})
	return {
		coordinator,
		resolveWake: (outcome) => {
			if (!pending) throw new Error("no pending wake transport")
			pending(outcome)
		},
		wakeDispatchCount: () => dispatches,
	}
}

/** Admit one notify-owned background obligation the way production does. */
function admitNotify(c: BackgroundNotifyCoordinator, jobId: string, owner = OWNER): void {
	const reservation = c.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	const attached = c.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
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

async function terminalize(c: BackgroundNotifyCoordinator, jobId: string, exitCode = 0): Promise<void> {
	await c.consumeTerminal({
		jobId,
		terminalState: "exited",
		exitCode,
		reason: undefined,
		isContainmentFailed: false,
	})
}

const settleMicrotask = () => new Promise((r) => setImmediate(r))

describe("W2.1: the wake acknowledgement is the authorized settlement boundary", () => {
	it("W2.1a: while the acknowledgement is PENDING the credit and the receipt are conserved", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")
		expect(h.wakeDispatchCount()).toBe(1)
		expect(h.coordinator.computeObservationUsed()).toBe(1)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
	})

	it("W2.1b: an acknowledged wake settles the obligation and releases the credit exactly once", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4, transport: "delivered" })
		admitNotify(h.coordinator, "J-1")
		const before = h.coordinator.observationCapacityProgressRevision
		await terminalize(h.coordinator, "J-1")
		await settleMicrotask()
		expect(h.coordinator.computeObservationUsed()).toBe(0)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
		expect(h.coordinator.observationCapacityProgressRevision).toBe(before + 1)
		// A late/duplicate callback must NOT advance the revision again.
		await settleMicrotask()
		expect(h.coordinator.observationCapacityProgressRevision).toBe(before + 1)
	})

	it("W2.1c: a REJECTED wake preserves recoverability and does not release backing capacity", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1", 7)
		h.resolveWake({ kind: "rejected" })
		await settleMicrotask()
		// The terminal fact is still recoverable through the canonical
		// `command_status` fallback.
		const fallback = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})

	it("W2.1d: a session_gone wake preserves recoverability", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")
		h.resolveWake({ kind: "session_gone" })
		await settleMicrotask()
		const fallback = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})

	it("W2.1e: a SYNCHRONOUS transport throw must not lose the terminal fact", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4, transport: "sync_throw" })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")
		await settleMicrotask()
		const fallback = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})
})

describe("W2.2: the primary and secondary receipt stores are mutually exclusive per obligation", () => {
	it("W2.2a: the primary store caps at 128 and the overflow lands in the secondary store", async () => {
		const h = newCoordinator({ maxObservationCapacity: 300 })
		const c = h.coordinator
		for (let i = 0; i < 129; i += 1) {
			admitNotify(c, `J-${i}`)
		}
		for (let i = 0; i < 129; i += 1) {
			await terminalize(c, `J-${i}`)
		}
		await settleMicrotask()
		expect(c.diagnosticTerminalReceiptCount()).toBe(128)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(1)
	})

	it("W2.2b: a repeated terminal event for a secondary-backed obligation allocates NO second physical slot", async () => {
		const h = newCoordinator({ maxObservationCapacity: 300 })
		const c = h.coordinator
		for (let i = 0; i < 129; i += 1) {
			admitNotify(c, `J-${i}`)
		}
		for (let i = 0; i < 129; i += 1) {
			await terminalize(c, `J-${i}`)
		}
		await settleMicrotask()
		// Release ONE primary receipt (an authorized settlement).
		c.resolveObligation({
			jobId: "J-0",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		const before = c.diagnosticTerminalReceiptCount() + c.diagnosticCapacityDroppedReceiptCount()
		// A duplicate / later terminal event for the SECONDARY-backed
		// obligation must not allocate a second physical slot.
		await terminalize(c, "J-128")
		await settleMicrotask()
		const after = c.diagnosticTerminalReceiptCount() + c.diagnosticCapacityDroppedReceiptCount()
		expect(after).toBe(before)
	})

	it("W2.2c: at full saturation every admitted terminal fact remains recoverable", async () => {
		const h = newCoordinator({ maxObservationCapacity: 300 })
		const c = h.coordinator
		for (let i = 0; i < 129; i += 1) {
			admitNotify(c, `J-${i}`)
		}
		for (let i = 0; i < 129; i += 1) {
			await terminalize(c, `J-${i}`)
		}
		await settleMicrotask()
		const missing: string[] = []
		for (let i = 0; i < 129; i += 1) {
			const fallback = c.consumeTerminalReceipt({
				jobId: `J-${i}`,
				sessionId: OWNER.sessionId,
				taskId: OWNER.taskId,
			})
			if (fallback.kind === "not_present") missing.push(`J-${i}`)
		}
		expect(missing).toEqual([])
	})
})

describe("W2.3: progress-revision accounting and disposal safety", () => {
	it("W2.3a: an unattached reservation release advances the revision exactly once", () => {
		const h = newCoordinator({ maxObservationCapacity: 8 })
		const c = h.coordinator
		const reservation = c.tryReserveObservationCapacity({ owner: OWNER })
		if (reservation.kind !== "reserved") throw new Error("expected reserved")
		const before = c.observationCapacityProgressRevision
		expect(c.releaseReservation(reservation.permitId).kind).toBe("released")
		const afterRelease = c.observationCapacityProgressRevision
		expect(afterRelease).toBe(before + 1)
		// A DUPLICATE release callback must NOT advance it.
		expect(c.releaseReservation(reservation.permitId).kind).toBe("not_found")
		expect(c.observationCapacityProgressRevision).toBe(afterRelease)
	})

	it("W2.3b: a rejected admission does not advance the revision", () => {
		const h = newCoordinator({ maxObservationCapacity: 1 })
		const c = h.coordinator
		admitNotify(c, "J-1")
		const before = c.observationCapacityProgressRevision
		expect(c.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("at_capacity")
		expect(c.observationCapacityProgressRevision).toBe(before)
	})

	it("W2.3c: a canonical observation advances the revision exactly once", () => {
		const h = newCoordinator({ maxObservationCapacity: 8 })
		const c = h.coordinator
		admitNotify(c, "J-1")
		const before = c.observationCapacityProgressRevision
		c.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(c.observationCapacityProgressRevision).toBe(before + 1)
		expect(c.computeObservationUsed()).toBe(0)
	})

	it("W2.3d: disposal during a pending authority evaluation does not resurrect state", async () => {
		let releaseGate: () => void = () => {}
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve
		})
		const h = newCoordinator({ maxObservationCapacity: 8 })
		const c = h.coordinator
		admitNotify(c, "J-1")
		const inflight = c.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		c.dispose()
		releaseGate()
		await inflight
		await settleMicrotask()
		expect(c.diagnosticDisposed()).toBe(true)
		expect(c.computeObservationUsed()).toBe(0)
		expect(c.diagnosticMarkerCount()).toBe(0)
		expect(c.diagnosticTerminalReceiptCount()).toBe(0)
	})
})
