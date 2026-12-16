/**
 * ACT-CLINEMM-VTK-05-C3-CONTAINMENT-AUTHORITY-REPAIR-AND-EXECUTED-
 * CORRESPONDENCE-01 — W0: CORRECTED PRODUCTION DISCRIMINATOR.
 *
 * WHAT THIS EXERCISES (REAL production seams):
 *
 *   - `recordNonNotifyTerminalObservation` — the delivery-obligation
 *     creation seam.
 *   - `recordTerminalReceiptFromLifecycle` — the lifecycle receipt seam
 *     (`SdkController.handleCommandJobLifecycle`'s EXACT callee). This is
 *     where the `command_job_containment_failed` verdict is retained and
 *     where the LATER authoritative `command_job_containment_reconciled`
 *     fact arrives.
 *   - `irrecoverableObservationJobIdsForOwner` — the OBSERVATION-centric
 *     irrecoverability read.
 *   - `consumeNonNotifyTerminalObservation` — the `command_status` Path C
 *     observation-commit seam.
 *   - `settleDeliveredNonNotifyObservations` — the host-owned delivery
 *     acknowledgement seam.
 *   - `terminalDispositionFor` — the job-specific CONTAINMENT authority.
 *
 * INDEPENDENT CONTRACT (derived from section 3 of the ACT, NOT from the
 * implementation):
 *
 *   C = unresolved mandatory containment requirements
 *       (a retained `containment_failed` disposition of this owner that
 *        no authoritative reconciliation has resolved)
 *   O = outstanding mandatory observation obligations
 *       (an owned, unconsumed terminal observation)
 *
 *   ContainmentAndObservationEligible  <=>  C empty AND O empty
 *
 *   K1. Observation settlement must NOT resolve containment.
 *   K2. Authoritative matching containment recovery must NOT settle an
 *       outstanding observation.
 *   K3. Either observation path obeys the SAME containment contract; the
 *       paths' legitimate observation-commitment boundaries may differ.
 *   K4. Foreign / stale recovery must not release current authority.
 *   K5. Duplicate matching recovery is idempotent.
 *   K6. Repeated equivalent observations conserve logical cardinality.
 *
 * COMPLETION PROJECTION. `completionProjection()` consumes the TWO
 * production authorities the contract names: the retained job-specific
 * containment disposition (C) and the coordinator's owned unconsumed
 * observation identities (O). It deliberately does NOT reuse
 * `irrecoverableObservationJobIdsForOwner` as the containment authority:
 * that accessor is OBSERVATION-centric (it reports an outstanding
 * observation that can never be satisfied) and answers a DIFFERENT
 * question from "is containment unresolved". Conflating the two is the
 * defect this ACT repairs.
 *
 * LIMITATION: provider-level projection of the barrier. W2 exercises the
 * actual completion authority (`sdk-session-event-coordinator.ts`).
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"

const SESSION = "session-vtk05c3"
const TASK: string | undefined = "task-vtk05c3"
const FOREIGN_SESSION = "session-vtk05c3-foreign"
const FOREIGN_TASK: string | undefined = "task-vtk05c3-foreign"

/** Wake-effect occurrences: repetition must never authorize an extra wake. */
interface WakeLedger {
	enqueued: number
}

function makeCoordinator(wake: WakeLedger = { enqueued: 0 }): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => {
			wake.enqueued += 1
			return Promise.resolve({ kind: "delivered" as const })
		},
		now: () => {
			now += 1
			return now
		},
	})
}

/**
 * C — the unresolved mandatory CONTAINMENT requirements of an owner.
 *
 * Grounded in the production job-specific disposition, which is the
 * authority the terminalization seam retains and which must survive
 * unrelated observation bookkeeping.
 */
function unresolvedContainmentFor(
	coordinator: BackgroundNotifyCoordinator,
	jobIds: readonly string[],
	sessionId: string = SESSION,
	taskId: string | undefined = TASK,
): string[] {
	return jobIds.filter((jobId) => {
		const disposition = coordinator.terminalDispositionFor(jobId)
		if (disposition?.kind !== "containment_failed") return false
		return disposition.sessionId === sessionId && disposition.taskId === taskId
	})
}

/**
 * O — the outstanding mandatory OBSERVATION obligations of an owner.
 * Uses the coordinator's own owned-unconsumed identity list.
 */
function outstandingObservationsFor(
	coordinator: BackgroundNotifyCoordinator,
	sessionId: string = SESSION,
	taskId: string | undefined = TASK,
): string[] {
	return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)
}

/** The two-input projection of section 3.1, over the named authorities. */
function completionProjection(
	coordinator: BackgroundNotifyCoordinator,
	jobIds: readonly string[],
	owner: { readonly sessionId: string; readonly taskId: string | undefined } = {
		sessionId: SESSION,
		taskId: TASK,
	},
): { containment: string[]; observations: string[]; decision: "PERMITTED" | "BLOCKED" } {
	const containment = unresolvedContainmentFor(coordinator, jobIds, owner.sessionId, owner.taskId)
	const observations = outstandingObservationsFor(coordinator, owner.sessionId, owner.taskId)
	return {
		containment,
		observations,
		decision: containment.length > 0 || observations.length > 0 ? "BLOCKED" : "PERMITTED",
	}
}

/**
 * The PRODUCTION admission sequence for a launched background command: an
 * owned delivery obligation plus the terminal classification produced at
 * the job's terminalization seam.
 */
function admitTerminalJob(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	opts: { readonly containmentFailed: boolean },
): void {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	if (opts.containmentFailed) {
		// EXACT production seam for the containment verdict:
		// `SdkController.handleCommandJobLifecycle` ->
		// `recordTerminalReceiptFromLifecycle` at the
		// `command_job_containment_failed` event.
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: 4242,
		})
		return
	}
	// The ordinary proven-containment terminalization seam.
	recordTerminalReceiptFromLifecycle(coordinator, {
		event: "command_job_terminal_committed",
		jobId,
		ownerSessionId: SESSION,
		ownerTaskId: TASK,
		jobState: "cancelled",
		exitCode: 143,
		signal: "SIGTERM",
	})
}

/**
 * The LATER, AUTHORITATIVE containment recovery. Emitted by
 * `CommandJobManager.applyContainmentReconciliation` after a FRESH
 * production postcondition probe of the ORIGINAL owned PGID returned
 * `gone`, and published by `SdkController.publishContainmentReconciliation`.
 */
function admitAuthoritativeRecovery(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { readonly sessionId: string; readonly taskId: string | undefined } = {
		sessionId: SESSION,
		taskId: TASK,
	},
): void {
	recordTerminalReceiptFromLifecycle(coordinator, {
		event: "command_job_containment_reconciled",
		jobId,
		ownerSessionId: owner.sessionId,
		ownerTaskId: owner.taskId,
		jobState: "cancelled",
		containmentFailed: "substrate_alive",
		pgid: 4242,
	})
}

describe("VTK-05-C3 W0 — containment / observation / completion discrimination", () => {
	it("ARM A — ordinary successful cancellation settles every authority", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-a", { containmentFailed: false })

		const before = completionProjection(coordinator, ["job-a"])
		expect(before.containment).toEqual([])
		expect(before.observations).toEqual(["job-a"])
		expect(before.decision).toBe("BLOCKED")

		// Path C observation commit (the command_status production seam).
		coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-a", sessionId: SESSION, taskId: TASK })

		const after = completionProjection(coordinator, ["job-a"])
		expect(after.containment).toEqual([])
		expect(after.observations).toEqual([])
		expect(after.decision).toBe("PERMITTED")
	})

	it("ARM B — genuine unresolved containment keeps the guard and blocks completion", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-b", { containmentFailed: true })

		const authority = completionProjection(coordinator, ["job-b"])
		expect(authority.containment).toEqual(["job-b"])
		expect(authority.observations).toEqual(["job-b"])
		expect(authority.decision).toBe("BLOCKED")
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toEqual(["job-b"])
	})

	/**
	 * W0.4 — CORRECTED ARM C, transition 1.
	 *
	 * The parent Arm C required completion eligibility immediately after
	 * containment recovery while an INDEPENDENT observation obligation was
	 * still outstanding. That expectation is invalid: containment recovery
	 * must not consume an unobserved terminal result.
	 */
	it("ARM C1 — authoritative recovery resolves containment but NOT the outstanding observation", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-c", { containmentFailed: true })
		expect(completionProjection(coordinator, ["job-c"]).containment).toEqual(["job-c"])

		admitAuthoritativeRecovery(coordinator, "job-c")

		const afterRecovery = completionProjection(coordinator, ["job-c"])
		// THE MEANINGFUL CONTAINMENT ASSERTION, preserved from parent Arm C.
		expect(afterRecovery.containment).toEqual([])
		// K2: recovery must NOT settle the independent observation.
		expect(afterRecovery.observations).toEqual(["job-c"])
		expect(afterRecovery.decision).toBe("BLOCKED")
	})

	/**
	 * W0.4 — CORRECTED ARM C, transition 2: the SUBSEQUENT authoritative
	 * observation settlement legitimately clears the last requirement.
	 */
	it("ARM C2 — subsequent authoritative observation settlement makes completion eligible", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-c2", { containmentFailed: true })
		admitAuthoritativeRecovery(coordinator, "job-c2")

		// Initial state of THIS transition: containment resolved,
		// observation still outstanding.
		const beforeSettlement = completionProjection(coordinator, ["job-c2"])
		expect(beforeSettlement.containment).toEqual([])
		expect(beforeSettlement.observations).toEqual(["job-c2"])
		expect(beforeSettlement.decision).toBe("BLOCKED")

		coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-c2", sessionId: SESSION, taskId: TASK })

		const afterSettlement = completionProjection(coordinator, ["job-c2"])
		expect(afterSettlement.containment).toEqual([])
		expect(afterSettlement.observations).toEqual([])
		expect(afterSettlement.decision).toBe("PERMITTED")
	})

	/**
	 * W0.6 — strengthened Path C witness. Explicit observation settlement
	 * DURING unresolved containment is the strongest discriminator of an
	 * independent containment authority: the observation IS settled, the
	 * containment requirement IS NOT.
	 */
	it("ARM D — Path C observation settlement must NOT resolve unresolved containment", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-d", { containmentFailed: true })

		coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-d", sessionId: SESSION, taskId: TASK })

		const after = completionProjection(coordinator, ["job-d"])
		// OBSERVATION_SETTLED
		expect(after.observations).toEqual([])
		// CONTAINMENT_UNRESOLVED
		expect(after.containment).toEqual(["job-d"])
		expect(after.decision).toBe("BLOCKED")
	})

	/**
	 * W0.6 — strengthened host-owned delivery witness. This path's
	 * legitimate observation-commitment boundary is DIFFERENT: an
	 * unchanged, permanently unobservable fact is ACKNOWLEDGED (not
	 * re-delivered) without being settled. Both paths must nevertheless
	 * conserve the containment requirement.
	 */
	it("ARM D2 — host-owned delivery acknowledges without resolving unresolved containment", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-d2", { containmentFailed: true })

		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION,
			taskId: TASK,
			jobIds: ["job-d2"],
		})

		const after = completionProjection(coordinator, ["job-d2"])
		// CONTAINMENT_UNRESOLVED on the host-owned path too.
		expect(after.containment).toEqual(["job-d2"])
		// The obligation is NOT settled by a delivery acknowledgement.
		expect(after.observations).toEqual(["job-d2"])
		expect(after.decision).toBe("BLOCKED")
	})

	it("ARM G — a foreign owner can neither observe nor release this owner's guard", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-g", { containmentFailed: true })

		coordinator.consumeNonNotifyTerminalObservation({
			jobId: "job-g",
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
		})
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
			jobIds: ["job-g"],
		})

		// The owning projection is untouched.
		const owning = completionProjection(coordinator, ["job-g"])
		expect(owning.containment).toEqual(["job-g"])
		expect(owning.observations).toEqual(["job-g"])
		// And a foreign owner inherits no containment requirement of its own.
		expect(
			completionProjection(coordinator, ["job-g"], { sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK }).containment,
		).toEqual([])
	})

	/**
	 * W0.5 — H1: ONE logical admission, SEVEN equivalent observation
	 * attempts. Exact cardinality — never `<= 1` where the logical
	 * cardinality is known.
	 */
	it("ARM H1 — one logical admission survives seven equivalent observation attempts", () => {
		const wake: WakeLedger = { enqueued: 0 }
		const coordinator = makeCoordinator(wake)
		admitTerminalJob(coordinator, "job-h1", { containmentFailed: true })
		expect(completionProjection(coordinator, ["job-h1"]).observations).toEqual(["job-h1"])

		for (let attempt = 0; attempt < 7; attempt += 1) {
			coordinator.recordNonNotifyTerminalObservation({ jobId: "job-h1", sessionId: SESSION, taskId: TASK })
			coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-h1", sessionId: SESSION, taskId: TASK })
		}

		// Exactly one logical obligation existed, and it is settled exactly once.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// Exactly one containment requirement remains — not seven, not zero.
		const after = completionProjection(coordinator, ["job-h1"])
		expect(after.containment).toEqual(["job-h1"])
		expect(after.observations).toEqual([])
		expect(after.decision).toBe("BLOCKED")
		// Repetition authorised no extra wake of any kind.
		expect(wake.enqueued).toBe(0)
	})

	/**
	 * W0.5 — H2: repeated equivalent ADMISSION creates no duplicate
	 * logical obligation.
	 */
	it("ARM H2 — repeated equivalent admission creates no duplicate logical obligation", () => {
		const wake: WakeLedger = { enqueued: 0 }
		const coordinator = makeCoordinator(wake)
		admitTerminalJob(coordinator, "job-h2", { containmentFailed: true })

		for (let attempt = 0; attempt < 7; attempt += 1) {
			admitTerminalJob(coordinator, "job-h2", { containmentFailed: true })
		}

		// Exactly ONE logical obligation — the correct cardinality is known.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(completionProjection(coordinator, ["job-h2"]).containment).toEqual(["job-h2"])
		expect(wake.enqueued).toBe(0)
	})

	/**
	 * W0.5 — H3: repeated admission / observation replay conserves the
	 * containment authority until an authoritative recovery resolves it,
	 * and repeated recovery evidence stays idempotent.
	 */
	it("ARM H3 — repeated admission/observation replay conserves containment authority", () => {
		const wake: WakeLedger = { enqueued: 0 }
		const coordinator = makeCoordinator(wake)
		admitTerminalJob(coordinator, "job-h3", { containmentFailed: true })

		for (let replay = 0; replay < 7; replay += 1) {
			coordinator.recordNonNotifyTerminalObservation({ jobId: "job-h3", sessionId: SESSION, taskId: TASK })
			coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-h3", sessionId: SESSION, taskId: TASK })
			admitAuthoritativeRecovery(coordinator, "job-h3")
		}

		// After the FIRST authoritative recovery the requirement is gone,
		// and the replay did not resurrect it.
		expect(unresolvedContainmentFor(coordinator, ["job-h3"])).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		expect(completionProjection(coordinator, ["job-h3"]).decision).toBe("PERMITTED")
		expect(wake.enqueued).toBe(0)
	})
})
