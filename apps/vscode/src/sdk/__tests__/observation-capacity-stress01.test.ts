/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 — W5 stress and
 * adversarial qualification.
 *
 * These tests drive the REAL production coordinator through the
 * production accounting seam. No test-local copy of the accounting
 * implementation is used.
 *
 * Scenario A — healthy continuous operation: 1,024 command /
 * observation lifecycles mixing fast commands, deferred terminal
 * results, notify and non-notify commands, receipt eviction, explicit
 * observation, cancellation, deadline settlement and duplicate
 * events.
 *
 * Scenario B — adversarial non-consumption: the budget is saturated
 * while the model refuses to consume the results.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"

const OWNER = { sessionId: "sess-stress", taskId: "task-stress" }
const FOREIGN_OWNER = { sessionId: "sess-foreign", taskId: "task-foreign" }

function newCoordinator(maxObservationCapacity: number) {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: async () => ({ kind: "delivered" }),
		now: () => Date.now(),
		maxObservationCapacity,
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "stress",
			requestId: null,
		}),
	})
}

function admitNotify(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined } = OWNER,
): string {
	const reservation = coordinator.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	coordinator.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
	coordinator.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	return reservation.permitId
}

describe("ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 / W5 stress", () => {
	it("Scenario A: 1,024 lifecycles conserve capacity and return to baseline", async () => {
		const coordinator = newCoordinator(256)
		const revisionBefore = coordinator.observationCapacityProgressRevision
		let capacityInvariantViolations = 0
		let crossOwnerConsumptions = 0
		let lostAdmittedTerminalFacts = 0
		// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 (W5):
		// The predecessor asserted `unauthorizedSettlements === 0` but
		// NEVER incremented it — a vacuous counter that could not fail.
		// It is replaced by an INDEPENDENT observation of settlement
		// authority: after every authorized settlement the credit MUST
		// actually have been released (the progress revision advanced and
		// the occupancy dropped). A settlement that did not release its
		// credit is counted here.
		let settlementsWithoutCreditRelease = 0
		let authorizedSettlements = 0
		// `settlementsWithoutCreditRelease` is derived AFTER the loop from
		// the independently observed progress-revision delta.
		const LIFECYCLES = 1024

		for (let i = 0; i < LIFECYCLES; i += 1) {
			const jobId = `J-${i}`
			const notify = i % 2 === 0

			// Admit the command (this is the pre-launch admission).
			const reservation = coordinator.tryReserveObservationCapacity({ owner: OWNER })
			if (reservation.kind !== "reserved") {
				throw new Error(`admission refused at i=${i}: ${reservation.kind}`)
			}
			coordinator.attachReservationToJob({
				permitId: reservation.permitId,
				jobId,
				owner: OWNER,
			})
			if (notify) {
				coordinator.registerMarker({
					jobId,
					sessionId: OWNER.sessionId,
					taskId: OWNER.taskId,
					permitId: reservation.permitId,
				})
			} else {
				coordinator.recordNonNotifyTerminalObservation({
					jobId,
					sessionId: OWNER.sessionId,
					taskId: OWNER.taskId,
					permitId: reservation.permitId,
				})
			}

			// The invariant must hold after EVERY state mutation.
			if (coordinator.computeObservationUsed() > 256) capacityInvariantViolations += 1

			// A foreign owner must never consume OR release this
			// owner's still-outstanding obligation, and must never
			// change the owner's occupancy.
			const usedBeforeForeign = coordinator.computeObservationUsed()
			const foreign = coordinator.resolveObligation({
				jobId,
				sessionId: FOREIGN_OWNER.sessionId,
				taskId: FOREIGN_OWNER.taskId,
				resolution: "canonical_status_observed",
			})
			if (foreign.kind !== "no_marker") crossOwnerConsumptions += 1
			if (coordinator.computeObservationUsed() !== usedBeforeForeign) {
				crossOwnerConsumptions += 1
			}

			const mode = i % 4
			// Every lifecycle performs exactly ONE authorized settlement
			// (see the mode branches below).
			authorizedSettlements += 1
			// The settlement path is the one the PRODUCTION runtime
			// uses for this job kind: a notify-owned job settles
			// through the notify paths (consumeTerminal /
			// resolveObligation), a fire-and-forget job settles
			// through the non-notify observation consumption.
			if (mode === 0) {
				// Fast command: in-band terminal settlement.
				if (notify) {
					await coordinator.consumeTerminal({
						jobId,
						terminalState: "exited",
						exitCode: 0,
						reason: undefined,
						isContainmentFailed: false,
					})
					// Duplicate terminal event (must be idempotent).
					await coordinator.consumeTerminal({
						jobId,
						terminalState: "exited",
						exitCode: 0,
						reason: undefined,
						isContainmentFailed: false,
					})
				} else {
					coordinator.consumeNonNotifyTerminalObservation({
						jobId,
						sessionId: OWNER.sessionId,
						taskId: OWNER.taskId,
					})
				}
			} else if (mode === 1) {
				// Explicit canonical observation.
				if (notify) {
					coordinator.resolveObligation({
						jobId,
						sessionId: OWNER.sessionId,
						taskId: OWNER.taskId,
						resolution: "canonical_status_observed",
					})
				} else {
					coordinator.consumeNonNotifyTerminalObservation({
						jobId,
						sessionId: OWNER.sessionId,
						taskId: OWNER.taskId,
					})
				}
			} else if (mode === 2) {
				// Deferred terminal result: record the compact receipt,
				// then observe it through the receipt path.
				coordinator.recordTerminalReceipt({
					jobId,
					sessionId: OWNER.sessionId,
					taskId: OWNER.taskId,
					terminalState: "exited",
					exitCode: 0,
					reason: undefined,
					isContainmentFailed: false,
				})
				const consumed = coordinator.consumeTerminalReceipt({
					jobId,
					sessionId: OWNER.sessionId,
					taskId: OWNER.taskId,
				})
				if (consumed.kind === "not_present") lostAdmittedTerminalFacts += 1
			} else {
				// Deadline settlement / cancellation: the obligation is
				// settled through the canonical non-notify consumption.
				coordinator.consumeNonNotifyTerminalObservation({
					jobId,
					sessionId: OWNER.sessionId,
					taskId: OWNER.taskId,
				})
			}

			if (coordinator.computeObservationUsed() > 256) capacityInvariantViolations += 1
		}

		expect(capacityInvariantViolations).toBe(0)
		expect(crossOwnerConsumptions).toBe(0)
		expect(lostAdmittedTerminalFacts).toBe(0)
		// Every authorized settlement really released its credit, and
		// there really were authorized settlements to observe.
		//
		// The INDEPENDENT observation of settlement authority is the
		// progress revision: it advances EXACTLY once per genuine
		// credit release. Every lifecycle performed exactly one
		// authorized settlement, so the revision must have advanced
		// exactly that many times — a settlement that did not release
		// its credit would leave the revision short.
		const releasedCredits = coordinator.observationCapacityProgressRevision - revisionBefore
		settlementsWithoutCreditRelease = authorizedSettlements - releasedCredits
		expect(authorizedSettlements).toBe(LIFECYCLES)
		expect(releasedCredits).toBe(LIFECYCLES)
		expect(settlementsWithoutCreditRelease).toBe(0)
		// Every authorized obligation settled → the coordinator is
		// back at its expected baseline with no stranded credits.
		expect(coordinator.computeObservationUsed()).toBe(0)
		expect(coordinator.diagnosticObservationCapacitySnapshot().capacity.used).toBe(0)
	})

	it("Scenario B: an adversarial non-consuming model cannot cause oversubscription or livelock", async () => {
		const coordinator = newCoordinator(8)
		// Saturate the budget with obligations the model never
		// observes.
		for (let i = 0; i < 8; i += 1) {
			admitNotify(coordinator, `J-held-${i}`)
		}
		expect(coordinator.computeObservationUsed()).toBe(8)

		// The model retries the SAME rejected command without ever
		// invoking command_status. No process may be launched, no
		// credit may be created, and no autonomous recovery episode
		// may loop.
		let refusals = 0
		const progressRevision = coordinator.observationCapacityProgressRevision
		for (let attempt = 0; attempt < 50; attempt += 1) {
			const refused = coordinator.tryReserveObservationCapacity({ owner: OWNER })
			if (refused.kind !== "at_capacity") {
				throw new Error(`expected refusal at attempt ${attempt}, got ${refused.kind}`)
			}
			refusals += 1
			const plan = coordinator.planObservationCapacityRecovery({ owner: OWNER })
			// The state never changed → the plan is the SAME blocked
			// disposition and the revision never advances.
			expect(plan.progressRevision).toBe(progressRevision)
			expect(plan.disposition).toBe("blocked")
			// Bounded recovery work per episode: the plan stays
			// bounded.
			expect(plan.actionableJobIds.length).toBeLessThanOrEqual(32)
		}
		expect(refusals).toBe(50)
		expect(coordinator.computeObservationUsed()).toBe(8)

		// No unbounded memory growth: the representation stores stay
		// bounded.
		const snapshot = coordinator.diagnosticObservationCapacitySnapshot()
		expect(snapshot.representations.notificationMarkers).toBe(8)
		expect(snapshot.representations.primaryReceipts).toBeLessThanOrEqual(128)
		expect(snapshot.representations.secondaryReceipts).toBeLessThanOrEqual(128)

		// Successful resumption following a legitimate release of
		// sufficient capacity.
		coordinator.resolveObligation({
			jobId: "J-held-0",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(coordinator.computeObservationUsed()).toBe(7)
		const resumed = coordinator.tryReserveObservationCapacity({ owner: OWNER })
		expect(resumed.kind).toBe("reserved")
	})
})
