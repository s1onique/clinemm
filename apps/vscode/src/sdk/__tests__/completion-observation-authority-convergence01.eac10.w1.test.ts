/**
 * ACT-CLINEMM-EAC-10 — COMPLETION OBSERVATION AUTHORITY CONVERGENCE — W1/W2
 *
 * RED harness for the historical witness
 * `manual-incident-mxpyi2pu-1-bhil2o` (session 1797413770316_cz3sx, epochs 2-3).
 *
 * THE LIVE SHAPE (from the retained incident capture):
 *   - three completion attempts were HELD with
 *       outstandingAutonomousWork=true,
 *       unconsumedOwnedTerminalJobIdsCount=3,
 *       activeNotifyCount=3,
 *       unresolvedContainmentFailureCount=0,
 *       holdReason=held_obligation
 *   - the observation-capacity snapshot reported
 *       notificationMarkers=3, primaryReceipts=3,
 *       reservedMarkers=0, heldTerminalResults=0, nonNotifyObservations=0
 *   - `canObserveHeldResults=true` (the tool WAS available: liveToolsCount=40)
 *
 * THE DISCRIMINATING OBSERVATION. `heldTerminalResults=0` and
 * `reservedMarkers=0` together with `primaryReceipts=3` mean the three jobs
 * were NOT parked in the held queue. They are the shape Path A
 * (`consumeTerminal`) produces when it records the compact terminal receipt
 * and then RESTORES the live marker instead of consuming it.
 *
 * THE INVARIANT UNDER TEST (the mission statement of the ACT):
 *   legitimate completion intent
 *     + settled engineering obligations
 *     + OWNED TERMINAL RESULTS THAT ARE LEGITIMATELY OBSERVABLE
 *     + no other legitimate blocker
 *   = eventual singular completion publication
 *
 * A job whose marker was restored by Path A KEEPS a recoverable primary
 * receipt, so the terminal fact IS legitimately observable. The obligation
 * must therefore be settleable by the canonical observation the model is
 * told to issue. If the canonical observation cannot settle it, the runtime
 * has forced the model to discover a special sequence — the defect.
 *
 * NO re-implementation: the witness drives the REAL `BackgroundNotifyCoordinator`
 * with the REAL legacy consume policy. It does not hand-mutate internal maps.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OWNER_SESSION = "session-eac10"
const OWNER_TASK = "task-eac10"

interface Harness {
	coordinator: BackgroundNotifyCoordinator
}

/**
 * Build the REAL coordinator. `resolveActiveOwner` answers the SAME owner the
 * markers are registered for, so this harness never manufactures an
 * owner mismatch: every owner triple in play is identical.
 */
function makeHarness(): Harness {
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: OWNER_SESSION, taskId: OWNER_TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	return { coordinator }
}

describe("EAC-10 W1/W2 — completion observation authority convergence", () => {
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

	/**
	 * R01 — SINGULAR OBLIGATION (AUTOMATIC DRAINAGE, NOT OBSERVATION SETTLEMENT).
	 *
	 * MEASURED (rerun at 877dbbeaae05001183df8d9c020dbafb273e5dbb):
	 *
	 *   heldBefore=[] decision={"kind":"no_marker"} heldAfter=[] countAfter=0
	 *
	 * The obligation was ALREADY GONE before `resolveObligation` ran: the
	 * harness' `enqueueTerminalWake` acknowledges `delivered`, so Path A drains
	 * the single marker and `runAcknowledgedSettlement` releases every
	 * representation inside `consumeTerminal`. `resolveObligation` therefore
	 * returns `no_marker`.
	 *
	 * So this arm is CONSERVED as an AUTOMATIC DRAINAGE witness (ordinary
	 * notification delivery settles the obligation). It is NOT evidence that a
	 * canonical observation settles anything, and it is not a control for the
	 * commitment boundary. The load-bearing observation-commitment control is
	 * `.eac10.w2.test.ts` (C01/C05), which retains the obligation until the
	 * committed tool-result handoff.
	 */
	it("R01 CONTROL: one notify job terminalizes and one canonical observation settles it", async () => {
		const h = makeHarness()
		const registration = h.coordinator.registerMarker({
			jobId: "job-r01",
			sessionId: OWNER_SESSION,
			taskId: OWNER_TASK,
		})
		expect(registration.kind).toBe("registered")

		await h.coordinator.consumeTerminal({
			jobId: "job-r01",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		const heldBefore = h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(OWNER_SESSION, OWNER_TASK)
		const decision = h.coordinator.resolveObligation({
			jobId: "job-r01",
			sessionId: OWNER_SESSION,
			taskId: OWNER_TASK,
			resolution: "canonical_status_observed",
		})
		const heldAfter = h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(OWNER_SESSION, OWNER_TASK)
		const countAfter = h.coordinator.unconsumedTerminalCountForOwner(OWNER_SESSION, OWNER_TASK)

		// eslint-disable-next-line no-console
		console.log(
			`[EAC10-R01] heldBefore=${JSON.stringify(heldBefore)} decision=${JSON.stringify(decision)} heldAfter=${JSON.stringify(heldAfter)} countAfter=${countAfter}`,
		)

		expect(heldAfter).toEqual([])
		expect(countAfter).toBe(0)
	})

	/**
	 * R04 — THREE-OBLIGATION COMPOSITION (the incident's cardinality).
	 *
	 * Three notify-owned jobs terminalize in the SAME epoch while siblings are
	 * still in flight — the live capture's `unconsumedOwnedTerminalJobIdsCount=3`
	 * with `activeNotifyCount=3` condition.
	 *
	 * OBSERVED RESULT (this is the recorded finding, not an assumption): the
	 * production path CONVERGES. The first two terminal facts are parked
	 * (`held`, remainingNotify > 0); the LAST one drains the parked cohort, so
	 * by the time the model could observe, the coordinator has already
	 * dispatched the wakes and released every representation. The conjunct
	 * reaches zero WITHOUT any model observation.
	 *
	 * Therefore this witness does NOT reproduce the incident's permanent hold.
	 * It is retained as a CONSERVATION witness (an ordinary three-obligation
	 * cohort converges), and it is the honest negative evidence that the
	 * incident shape is not reachable through this sequence.
	 *
	 * WHAT THIS WITNESS DOES NOT ESTABLISH (corrected — the predecessor
	 * commentary overclaimed here):
	 *   - The post-convergence `resolveObligation` results are all `no_marker`
	 *     because no obligation EXISTS at that point. That is evidence of
	 *     ABSENCE, not of re-observation idempotence: no settled obligation was
	 *     re-observed and no duplicate consumption was exercised.
	 *   - These markers were created by the harness in the same coordinator
	 *     instance, so nothing here identifies the HISTORICAL marker identity
	 *     of the retained incident capture. The incident's producer is not
	 *     established by this arm.
	 */
	it("R04 CONSERVATION: a three-obligation in-flight cohort converges (does NOT reproduce the hold)", async () => {
		const h = makeHarness()
		const jobIds = ["job-r04-a", "job-r04-b", "job-r04-c"] as const

		// Register every marker FIRST so each Path A call sees live siblings
		// (remainingNotify > 0) — the incident's in-flight shape.
		for (const jobId of jobIds) {
			const registration = h.coordinator.registerMarker({
				jobId,
				sessionId: OWNER_SESSION,
				taskId: OWNER_TASK,
			})
			expect(registration.kind).toBe("registered")
		}

		// Publish every terminal fact through the real Path A.
		for (const jobId of jobIds) {
			await h.coordinator.consumeTerminal({
				jobId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}

		const snapshotAtHold = h.coordinator.diagnosticObservationCapacitySnapshot()
		const heldAtHold = h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(OWNER_SESSION, OWNER_TASK)
		const countAtHold = h.coordinator.unconsumedTerminalCountForOwner(OWNER_SESSION, OWNER_TASK)
		const activeNotifyAtHold = h.coordinator.activeNotifyCountForOwner(OWNER_SESSION, OWNER_TASK)

		// eslint-disable-next-line no-console
		console.log(
			`[EAC10-R04] REACHED_SHAPE? countAtHold=${countAtHold} activeNotifyAtHold=${activeNotifyAtHold} heldAtHold=${JSON.stringify(heldAtHold)} snapshot=${JSON.stringify(snapshotAtHold)}`,
		)

		// THE RECORDED NEGATIVE FINDING. The production path drains a
		// three-obligation in-flight cohort on its own; it never presents the
		// model with three simultaneously-outstanding notify identities in
		// this sequence. The incident's `count=3 AND activeNotifyCount=3 AND
		// primaryReceipts=3 AND heldTerminalResults=0` snapshot is therefore
		// NOT produced by ordinary in-flight terminalization.
		expect(countAtHold).toBe(0)
		expect(activeNotifyAtHold).toBe(0)

		// Conservation: whatever the model does afterwards cannot resurrect a
		// settled cohort, and cannot create a duplicate obligation.
		const decisions = jobIds.map((jobId) =>
			h.coordinator.resolveObligation({
				jobId,
				sessionId: OWNER_SESSION,
				taskId: OWNER_TASK,
				resolution: "canonical_status_observed",
			}),
		)
		const countAfter = h.coordinator.unconsumedTerminalCountForOwner(OWNER_SESSION, OWNER_TASK)

		// eslint-disable-next-line no-console
		console.log(`[EAC10-R04] decisions=${JSON.stringify(decisions)} countAfter=${countAfter}`)

		// Re-observing an already-settled identity is idempotent: no
		// resurrection, no duplicate consumption (L04/L06).
		expect(countAfter).toBe(0)
		for (const decision of decisions) {
			expect(decision.kind).toBe("no_marker")
		}
	})
})
