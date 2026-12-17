/**
 * ACT-CLINEMM-VCC-03 — W1: BOUNDED RESOURCE CHECKPOINT (C08 / C09).
 *
 * THE QUESTION THIS ANSWERS. VCC-02 (097969f67) retained a terminal fact for a
 * LATER obligation; VCC-02-C1 (4f5eeb7fa) confined that retention so it cannot
 * consume the backing an ADMITTED obligation needs and so the same identity is
 * retained at most once. Both slices left two STRUCTURAL counterexamples
 * unexecuted:
 *
 *   C08  the retained-unbacked index (`retainedUnbackedFactJobIds`) is ALSO the
 *        only structure that makes a retained fact RECLAIMABLE
 *        (`reclaimRetainedUnbackedFact` iterates it). It is FIFO-bounded at
 *        `2 * MAX_TERMINAL_RECEIPTS`. If an identity's index entry ages out
 *        while its receipt still occupies a primary slot, that slot is
 *        unreclaimable — it holds no obligation, yet cannot yield to admitted
 *        work.
 *   C09  the "at most one retention per identity" guard is keyed off the SAME
 *        bounded FIFO set, so it is a finite-horizon property, not a
 *        once-ever retirement. After the index entry is gone a settled or
 *        reclaimed identity can be re-published into a fresh slot.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM collection test. Every stimulus enters
 * through the production coordinator API (`registerMarker`,
 * `recordTerminalReceipt`, `recordTerminalReceiptFromLifecycle`,
 * `recordNonNotifyTerminalObservation`, `consumeTerminalReceipt`,
 * `settleDeliveredNonNotifyObservations`,
 * `unconsumedOwnedTerminalJobIdsForOwner`). The store limits are the REAL
 * production limits (`MAX_TERMINAL_RECEIPTS`); no limit was altered and no
 * internal field is written.
 *
 * The only non-public observation is `diagnosticTerminalReceiptCount()`, an
 * INCUMBENT production diagnostic already used by the HTEC/VCC-02-C1 suites.
 * Membership of the retained index is NOT publicly observable; C08 therefore
 * proves rotation BEHAVIOURALLY (a reclaim that must have succeeded if the
 * index still held A, and does not).
 */

import { afterEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "vcc03-session"
const TASK_ID = "vcc03-task"

/** The identity-history bound the production code applies. */
const HISTORY_CAP = MAX_TERMINAL_RECEIPTS * 2

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
}

describe("ACT-CLINEMM-VCC-03 — bounded retention checkpoint (C08/C09)", () => {
	const owned: BackgroundNotifyCoordinator[] = []

	afterEach(() => {
		for (const c of owned.splice(0)) {
			try {
				c.dispose()
			} catch {
				// best effort
			}
		}
	})

	function extra(): BackgroundNotifyCoordinator {
		const c = makeCoordinator()
		owned.push(c)
		return c
	}

	function publishCommitted(jobId: string, c?: BackgroundNotifyCoordinator) {
		return recordTerminalReceiptFromLifecycle(c ?? owned[owned.length - 1], {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
	}

	function recordTerminal(jobId: string, c: BackgroundNotifyCoordinator) {
		return c.recordTerminalReceipt({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
	}

	function registerDebt(jobId: string, c: BackgroundNotifyCoordinator): void {
		expect(c.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("recorded")
	}

	function blockers(c: BackgroundNotifyCoordinator): string[] {
		return c.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** n ADMITTED obligations: launch-time marker + its recorded terminal fact. */
	function fillAdmitted(n: number, prefix: string, c: BackgroundNotifyCoordinator): string[] {
		const ids: string[] = []
		for (let i = 0; i < n; i += 1) {
			const jobId = `${prefix}-${i}`
			c.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(recordTerminal(jobId, c).kind).toBe("recorded")
			ids.push(jobId)
		}
		return ids
	}

	/**
	 * Churn the retained-unbacked index past its capacity with distinct
	 * identities. Each identity is retained (fact before registration), then
	 * registered, then settled — so it consumes NO permanent primary slot while
	 * still advancing the FIFO index by one entry.
	 */
	function churnHistory(n: number, prefix: string, c: BackgroundNotifyCoordinator): void {
		for (let i = 0; i < n; i += 1) {
			const jobId = `${prefix}-${i}`
			expect(publishCommitted(jobId, c).kind).toBe("no_obligation")
			registerDebt(jobId, c)
			expect(recordTerminal(jobId, c).kind).toBe("recorded")
			c.settleDeliveredNonNotifyObservations({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				jobIds: [jobId],
			})
		}
	}

	// -------------------------------------------------------------------
	// C08 — a retained-unbacked fact whose index entry ages out
	// -------------------------------------------------------------------
	/**
	 * Load a coordinator until one more ADMITTED terminal fact is needed while
	 * `retainedJobId` (when retained) holds a NON-obligation fact, advancing the
	 * retained-unbacked index by `churnDepth` distinct retain->register->settle
	 * identities first. `retainFirst=false` is the matched control that differs
	 * ONLY in the retention.
	 */
	function admitOneMoreUnderRetention(
		c: BackgroundNotifyCoordinator,
		churnDepth: number,
		retainFirst = true,
	): {
		kind: string
		retainedIsBlocker: boolean
		admittedConserved: boolean
		countBeforeAdmit: number
		churnLeftSlots: number
	} {
		const retainedJobId = "c08-A"
		if (retainFirst) {
			// A terminal fact for an identity that holds NO obligation.
			expect(publishCommitted(retainedJobId, c).kind).toBe("no_obligation")
			expect(c.diagnosticTerminalReceiptCount()).toBe(1)
		}

		// Advance the retained-unbacked index by `churnDepth` distinct identities,
		// each retained -> registered -> settled, so none keeps a primary slot.
		if (churnDepth > 0) churnHistory(churnDepth, "c08-churn", c)
		const churnLeftSlots = c.diagnosticTerminalReceiptCount()

		// Fill with genuinely ADMITTED obligations. The SAME fill in both arms:
		// with A retained this saturates the store (A holds one non-obligation
		// slot), without A one slot stays free.
		const admitted = fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c08-fill", c)
		const countBeforeAdmit = c.diagnosticTerminalReceiptCount()
		expect(countBeforeAdmit).toBe(MAX_TERMINAL_RECEIPTS - 1 + churnLeftSlots)

		// ONE additional legitimate admitted obligation.
		const newcomer = "c08-newcomer"
		c.registerMarker({ jobId: newcomer, sessionId: SESSION_ID, taskId: TASK_ID })
		const result = recordTerminal(newcomer, c)
		return {
			kind: result.kind,
			// A retained fact never becomes an obligation, so it must never block.
			retainedIsBlocker: blockers(c).includes(retainedJobId),
			admittedConserved: admitted.every((id) => blockers(c).includes(id)),
			countBeforeAdmit,
			churnLeftSlots,
		}
	}

	it("C08/control-live-index: a retained fact whose index entry is STILL LIVE yields its slot to admitted work", () => {
		// MATCHED CONTROL (retention present, shallow churn): the identity's index
		// entry still lives, so `reclaimRetainedUnbackedFact` finds it.
		const short = extra()
		const r = admitOneMoreUnderRetention(short, 1)
		console.log("C08_CONTROL_LIVE>>>", JSON.stringify(r))
		expect(r.kind).toBe("recorded")
		expect(r.retainedIsBlocker).toBe(false)
		expect(r.admittedConserved).toBe(true)
	})

	it("C08: a retained-unbacked fact whose index entry AGED OUT is unreclaimable and degrades admitted work", () => {
		// TREATMENT: the SAME retention and the SAME admitted load, but the churn
		// exceeds the production identity-history capacity
		// (`2 * MAX_TERMINAL_RECEIPTS`), so the retained identity's index entry is
		// FIFO-evicted while its receipt still occupies a primary slot.
		const deep = extra()
		const r = admitOneMoreUnderRetention(deep, HISTORY_CAP)
		console.log("C08_TREATMENT>>>", JSON.stringify(r))
		// The churn really rotated history without consuming A: exactly ONE slot
		// (A's) survived the churn.
		expect(r.churnLeftSlots).toBe(1)
		// A occupies a slot without any obligation, so it MUST be reclaimable
		// before admitted work degrades to `capacity_drop`.
		expect(r.kind).toBe("recorded")
		expect(r.retainedIsBlocker).toBe(false)
		expect(r.admittedConserved).toBe(true)
	})

	it("C08/matched-control-no-retention: the identical deep churn WITHOUT retention admits the newcomer", () => {
		// The causal discriminator: only the retention differs. If the deep churn
		// alone were harmful, this control would fail too.
		const control = extra()
		const r = admitOneMoreUnderRetention(control, HISTORY_CAP, false)
		console.log("C08_CONTROL_NO_RETENTION>>>", JSON.stringify(r))
		expect(r.churnLeftSlots).toBe(0)
		expect(r.kind).toBe("recorded")
		expect(r.admittedConserved).toBe(true)
	})
	// -------------------------------------------------------------------
	// C09a — ordinary order, no prior early retention
	// -------------------------------------------------------------------
	it("C09a: register -> publish -> settle -> duplicate publication makes no phantom debt and stays reclaimable", () => {
		const c = extra()
		const jobId = "c09a-job"
		// ORDINARY ORDER: registration FIRST, so this identity never passes
		// through the early-retention branch and never enters the retained index.
		registerDebt(jobId, c)
		expect(recordTerminal(jobId, c).kind).toBe("recorded")
		expect(c.diagnosticTerminalReceiptCount()).toBe(1)

		c.settleDeliveredNonNotifyObservations({ sessionId: SESSION_ID, taskId: TASK_ID, jobIds: [jobId] })
		expect(blockers(c)).toEqual([])
		expect(c.diagnosticTerminalReceiptCount()).toBe(0)

		// A DUPLICATE publication for the settled identity.
		const duplicate = publishCommitted(jobId, c)
		const afterDuplicate = c.diagnosticTerminalReceiptCount()
		// ORACLE 1 — NO PHANTOM DEBT: the fact is never promoted to an obligation.
		expect(blockers(c)).toEqual([])
		// ORACLE 2 — NOT DRAINABLE: a fact is backing, never a settlement.
		expect(c.consumeTerminalReceipt({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("not_present")
		expect(blockers(c)).toEqual([])
		// ORACLE 3 — RECLAIMABLE PROPERTY: whether or not the duplicate allocated a
		// fresh slot, that slot is reclaimable-unbacked, so it can never displace
		// admitted work. (An earlier draft of this arm asserted count===0, which
		// was MY over-strong oracle, not the production contract: a settled
		// identity whose fact was never RETAINED is not in the retained index, so
		// the one-retention guard does not cover it. The truthful obligation is
		// non-interference plus non-drainability, asserted here.)
		const newcomer = "c09a-newcomer"
		fillAdmitted(MAX_TERMINAL_RECEIPTS - afterDuplicate - 1, "c09a-fill", c)
		c.registerMarker({ jobId: newcomer, sessionId: SESSION_ID, taskId: TASK_ID })
		const admitted = recordTerminal(newcomer, c)
		console.log(
			"C09A_RESULT>>>",
			JSON.stringify({
				duplicate: duplicate.kind,
				afterDuplicate,
				admitted: admitted.kind,
				count: c.diagnosticTerminalReceiptCount(),
			}),
		)
		expect(admitted.kind).toBe("recorded")
		expect(blockers(c)).toContain(newcomer)
	})
	// -------------------------------------------------------------------
	// C09b — re-publication after reclamation, and after history expiry
	// -------------------------------------------------------------------
	it("C09b/reclaim: a re-published fact after capacity reclamation is a fresh legitimate retention", () => {
		const c = extra()
		const jobId = "c09b-A"
		// Early retention, then reclamation under capacity pressure.
		expect(publishCommitted(jobId, c).kind).toBe("no_obligation")
		expect(c.diagnosticTerminalReceiptCount()).toBe(1)
		fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c09b-fill", c)
		const newcomer = "c09b-newcomer"
		c.registerMarker({ jobId: newcomer, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(recordTerminal(newcomer, c).kind).toBe("recorded")
		// A's slot was reclaimed to admit the legitimate obligation.
		expect(c.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		const stale = c.consumeTerminalReceipt({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(stale.kind).toBe("not_present")
		// Re-publication with capacity available: the identity is genuinely PENDING
		// again (nothing holds its slot), so a fresh retention is legitimate and
		// bounded — no unlimited once-ever guarantee is claimed.
		console.log(
			"C09B_RECLAIM_RESULT>>>",
			JSON.stringify({ republication: publishCommitted(jobId, c).kind, count: c.diagnosticTerminalReceiptCount() }),
		)
		expect(blockers(c)).not.toContain(jobId)
	})

	it("C09b/history-expiry: the duplicate-retention guard is finite-horizon, not a once-ever retirement", () => {
		const c = extra()
		const jobId = "c09b-exp"
		expect(publishCommitted(jobId, c).kind).toBe("no_obligation")
		// Serve the identity's (nonexistent) obligation then rotate the index past
		// capacity so its guard entry ages out while capacity stays available.
		churnHistory(HISTORY_CAP + 1, "c09b-churn", c)
		const countBefore = c.diagnosticTerminalReceiptCount()
		const republication = publishCommitted(jobId, c)
		console.log(
			"C09B_EXPIRY_RESULT>>>",
			JSON.stringify({ republication: republication.kind, countBefore, countAfter: c.diagnosticTerminalReceiptCount() }),
		)
		// HONEST BOUND: with the index entry evicted the incumbent guard no longer
		// refuses. This is the measured horizon, not a proof of unbounded
		// deduplication and not a claim that retirement is permanent.
		expect(blockers(c)).not.toContain(jobId)
		expect(c.diagnosticTerminalReceiptCount()).toBeGreaterThanOrEqual(countBefore)
	})

	// -------------------------------------------------------------------
	// C09c — pending registration after its early fact was reclaimed
	// -------------------------------------------------------------------
	it("C09c: an authorized pending registration whose early fact was reclaimed keeps a truthful disposition", () => {
		const c = extra()
		const jobId = "c09c-A"
		expect(publishCommitted(jobId, c).kind).toBe("no_obligation")
		// Capacity pressure reclaims the early fact BEFORE the obligation exists.
		fillAdmitted(MAX_TERMINAL_RECEIPTS - 1, "c09c-fill", c)
		const newcomer = "c09c-newcomer"
		c.registerMarker({ jobId: newcomer, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(recordTerminal(newcomer, c).kind).toBe("recorded")

		// The obligation is now registered for the identity whose early fact is gone.
		registerDebt(jobId, c)
		// The obligation MUST remain visible (no silent stranding) ...
		expect(blockers(c)).toContain(jobId)
		// ... and a later authoritative terminal fact must recover backing or a
		// truthful authorized disposition — never a fabricated success.
		const late = recordTerminal(jobId, c)
		const deliverable = c.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)
		console.log(
			"C09C_RESULT>>>",
			JSON.stringify({ late: late.kind, deliverable: deliverable.includes(jobId), blockers: blockers(c).includes(jobId) }),
		)
		expect(["recorded", "at_capacity"]).toContain(late.kind)
		expect(blockers(c)).toContain(jobId)
	})
})
