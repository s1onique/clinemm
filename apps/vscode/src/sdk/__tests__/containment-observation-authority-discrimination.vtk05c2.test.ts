/**
 * ACT-CLINEMM-VTK-05-C2-CONTAINMENT-OBSERVATION-AND-PRODUCTION-CORRESPONDENCE-01
 * — W1: FIRST EXECUTABLE PRODUCTION DISCRIMINATOR.
 *
 * WHAT THIS EXERCISES (REAL production authority, not a simulator):
 *
 *   - `recordNonNotifyTerminalObservation` — the delivery-obligation
 *     creation seam (`vscode-run-commands-tool.ts` RUNNING handoff)
 *   - `recordTerminalReceipt({ isContainmentFailed: true })` — the
 *     PRODUCTION creation condition of the `containment_failed`
 *     terminal disposition
 *   - `irrecoverableObservationJobIdsForOwner` — the containment guard,
 *     wired into the completion barrier through
 *     `SdkController.ts:4007 getIrrecoverableOwnedTerminalJobIds`
 *   - `unconsumedTerminalCountForOwner` — the held-delivery conjunct,
 *     wired through `SdkController.ts:3939`
 *   - `consumeNonNotifyTerminalObservation` — the `command_status` Path C
 *     observation-commit seam ("returning the terminal snapshot to the
 *     agent IS the consumption event")
 *   - `settleDeliveredNonNotifyObservations` — the host-owned
 *     delivery-acknowledgement seam
 *
 * INDEPENDENT CONTRACT (not derived from the implementation):
 *
 *   C1. A job whose containment postcondition was never proven must keep
 *       the containment guard OUTSTANDING.
 *   C2. A terminal observation must NOT resolve unproven containment by
 *       implication.
 *   C3. Either observation path must be subject to the SAME containment
 *       guard — the guard may not be path-dependent.
 *   C4. Foreign owners must not release another owner's guard.
 *   C5. Repeated equivalent observations must be idempotent.
 *
 * COMPLETION DECISION PROJECTION. The completion barrier
 * (`sdk-session-event-coordinator.ts`) refuses successful completion when
 * `unconsumedOwnedTerminalResultsForC10 > 0` OR
 * `hasIrrecoverableOwnedObservation`. `completionDecision()` reproduces
 * EXACTLY that conjunction over the two authoritative providers.
 * LIMITATION: provider projection of the barrier, not the full Elm
 * completion authority — this witness does not claim the whole barrier.
 */

import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"

const SESSION = "session-vtk05c2"
const TASK: string | undefined = "task-vtk05c2"
const FOREIGN_SESSION = "session-vtk05c2-foreign"
const FOREIGN_TASK: string | undefined = "task-vtk05c2-foreign"

function makeCoordinator(): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		now: () => {
			now += 1
			return now
		},
	})
}

/** The two authoritative providers the production completion barrier reads. */
function observeAuthority(
	coordinator: BackgroundNotifyCoordinator,
	sessionId: string = SESSION,
	taskId: string | undefined = TASK,
) {
	return {
		containmentGuard: coordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId),
		unconsumedTerminals: coordinator.unconsumedTerminalCountForOwner(sessionId, taskId),
	}
}

/** EXACT production barrier conjunction over those providers. */
function completionDecision(authority: ReturnType<typeof observeAuthority>): "PERMITTED" | "BLOCKED" {
	return authority.containmentGuard.length > 0 || authority.unconsumedTerminals > 0 ? "BLOCKED" : "PERMITTED"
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

describe("VTK-05-C2 W1 — containment / observation / completion discrimination", () => {
	it("ARM A — ordinary successful cancellation settles every authority", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-a", { containmentFailed: false })

		// Before the observation: the delivery obligation is outstanding.
		expect(observeAuthority(coordinator).unconsumedTerminals).toBe(1)
		expect(completionDecision(observeAuthority(coordinator))).toBe("BLOCKED")

		// Path C observation commit (the command_status production seam).
		coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-a", sessionId: SESSION, taskId: TASK })

		const after = observeAuthority(coordinator)
		expect(after.containmentGuard).toEqual([])
		expect(after.unconsumedTerminals).toBe(0)
		expect(completionDecision(after)).toBe("PERMITTED")
	})

	it("ARM B — genuine unresolved containment keeps the guard and blocks completion", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-b", { containmentFailed: true })

		const authority = observeAuthority(coordinator)
		expect(authority.containmentGuard).toEqual(["job-b"])
		expect(authority.unconsumedTerminals).toBe(1)
		expect(completionDecision(authority)).toBe("BLOCKED")
	})

	it.fails("ARM D — a terminal observation must NOT resolve unproven containment (Path C)", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-d", { containmentFailed: true })

		// The model observes the terminal snapshot through command_status.
		coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-d", sessionId: SESSION, taskId: TASK })

		const after = observeAuthority(coordinator)
		// CONTRACT C2: observation settling is NOT containment resolution.
		expect(after.containmentGuard).toEqual(["job-d"])
		expect(completionDecision(after)).toBe("BLOCKED")
	})

	it("ARM D2 — the same guard constrains the host-owned delivery path (Path D)", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-d2", { containmentFailed: true })

		// The host-owned delivery-acknowledgement seam acknowledges the
		// fact (it must not be re-delivered) without erasing the guard.
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION,
			taskId: TASK,
			jobIds: ["job-d2"],
		})

		const after = observeAuthority(coordinator)
		expect(after.containmentGuard).toEqual(["job-d2"])
		expect(completionDecision(after)).toBe("BLOCKED")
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
		expect(observeAuthority(coordinator).containmentGuard).toEqual(["job-g"])
		expect(observeAuthority(coordinator).unconsumedTerminals).toBe(1)
		// And a foreign owner inherits no guard of its own.
		expect(observeAuthority(coordinator, FOREIGN_SESSION, FOREIGN_TASK).containmentGuard).toEqual([])
	})

	it.fails("ARM C — authoritative containment recovery must release its own guard", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-c", { containmentFailed: true })
		expect(observeAuthority(coordinator).containmentGuard).toEqual(["job-c"])

		// The LATER, AUTHORITATIVE reconciliation: a fresh production
		// postcondition probe of the ORIGINAL owned PGID returned
		// `gone`. This is the production event the manager emits and the
		// controller publishes (`SdkController.publishContainmentReconciliation`).
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_reconciled",
			jobId: "job-c",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "cancelled",
			containmentFailed: "substrate_alive",
			pgid: 4242,
		})

		const after = observeAuthority(coordinator)
		// A resolved requirement must not remain indefinitely blocking.
		expect(after.containmentGuard).toEqual([])
		expect(completionDecision(after)).toBe("PERMITTED")
	})

	it.fails("ARM H — repeated equivalent observations are idempotent", () => {
		const coordinator = makeCoordinator()
		admitTerminalJob(coordinator, "job-h", { containmentFailed: true })

		for (let i = 0; i < 7; i += 1) {
			coordinator.recordNonNotifyTerminalObservation({ jobId: "job-h", sessionId: SESSION, taskId: TASK })
			coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-h", sessionId: SESSION, taskId: TASK })
		}

		const after = observeAuthority(coordinator)
		// One obligation, one guard — no duplicated blockers.
		expect(after.containmentGuard).toEqual(["job-h"])
		expect(after.unconsumedTerminals).toBeLessThanOrEqual(1)
		expect(completionDecision(after)).toBe("BLOCKED")
	})
})
