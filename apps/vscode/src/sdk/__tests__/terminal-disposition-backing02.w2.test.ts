/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04) — W2
 * CONNECTED EXECUTABLE WITNESS: DISPOSITION BACKING CONSERVATION.
 *
 * THE DEFECT THIS WITNESS CLOSES (W2).
 *
 * The `terminalDispositions` map (the AUTHORITATIVE record of WHY a
 * terminal fact is not recoverable) is bounded by
 * `MAX_TERMINAL_DISPOSITIONS` = 128 and evicted OLDEST-FIRST.
 *
 * The predecessor evicted the oldest entry UNCONDITIONALLY. A
 * disposition is the backing for an outstanding observation
 * obligation: it is what lets the BCB distinguish a
 * `capacity_refused` job (host-remediable) from a
 * `containment_failed` job (irrecoverable, containment UNPROVEN).
 *
 * When the evicted entry still backed an OUTSTANDING obligation, the
 * obligation silently lost its failure-disposition backing. The
 * later orphaned-obligation decision would then find NO disposition
 * for a job it still owns, treat the cause of missing backing as
 * UNKNOWN, and refuse to settle the obligation — and the host could
 * no longer justify the W1 terminal quiescence from job-specific
 * evidence, because the job-specific evidence had been destroyed.
 *
 * REACHABILITY. This is NOT a speculative repair: the eviction is
 * reachable through the PRODUCTION lifecycle seam
 * (`recordTerminalReceiptFromLifecycle` — the free function
 * `SdkController.handleCommandJobLifecycle` calls on the
 * `command_job_containment_failed` branch). The witness drives that
 * seam, not a test-local copy of the accounting.
 *
 * THE REPAIR. The disposition's retention is bound to the EXISTING
 * observation credits rather than to an independently chosen
 * constant: a disposition that still backs an outstanding obligation
 * is NEVER reclaimed by the bounded FIFO; only dispositions whose
 * obligation has been SETTLED or RETIRED are reclaimable, and they
 * are reclaimed oldest-first. The cap is NOT increased.
 *
 * THE INVARIANTS ESTABLISHED HERE:
 *   - Outstanding authority cannot lose its failure-disposition
 *     backing through reclamation.
 *   - Retention remains bounded.
 *   - Resolved or retired authority is reclaimable.
 *   - Capacity exhaustion has an explicit host-controlled recovery
 *     disposition.
 *   - Unowned lifecycle events cannot displace owned outstanding
 *     authority.
 *   - Owner isolation is preserved.
 *
 * NO PAID INFERENCE: no model is invoked.
 */

import { describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_OBSERVATION_CAPACITY,
	MAX_TERMINAL_DISPOSITIONS,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"

const SESSION_ID = "session-hce04-w2"
const TASK_ID = "task-hce04-w2"
const FOREIGN_SESSION_ID = "session-hce04-w2-foreign"
const FOREIGN_TASK_ID = "task-hce04-w2-foreign"

function buildCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
}

/**
 * Drive the PRODUCTION lifecycle seam: the manager emitted
 * `command_job_containment_failed` with the per-job verdict, and the
 * host's `handleCommandJobLifecycle` forwarded it to the BCB.
 */
function emitContainmentFailed(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined },
): void {
	const result = recordTerminalReceiptFromLifecycle(coordinator, {
		event: "command_job_containment_failed",
		jobId,
		ownerSessionId: owner.sessionId,
		ownerTaskId: owner.taskId ?? null,
		jobState: "containment_failed",
		exitCode: null,
		signal: null,
		containmentFailed: "substrate_alive",
		pgid: 4242,
	})
	expect(result.kind).toBe("ignored")
}

describe("HCE-04 / W2 — terminal-disposition backing conservation", () => {
	it("W2-01: an outstanding obligation's failure-disposition backing is NOT displaced by the bounded FIFO", () => {
		const coordinator = buildCoordinator()

		// The PROTECTED obligation: it is outstanding (a notify marker is
		// registered) and it carries the containment-failure verdict.
		coordinator.registerMarker({ jobId: "job-protected", sessionId: SESSION_ID, taskId: TASK_ID })
		emitContainmentFailed(coordinator, "job-protected", { sessionId: SESSION_ID, taskId: TASK_ID })
		expect(coordinator.terminalDispositionFor("job-protected")).toBeDefined()

		// Drive the store past its cap through the PRODUCTION seam.
		for (let i = 0; i < MAX_TERMINAL_DISPOSITIONS + 40; i++) {
			emitContainmentFailed(coordinator, `job-filler-${i}`, { sessionId: SESSION_ID, taskId: TASK_ID })
		}

		// THE LOAD-BEARING ASSERTION: the outstanding obligation's
		// backing SURVIVED the reclamation.
		expect(coordinator.terminalDispositionFor("job-protected")).toBeDefined()
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-protected")

		// The disposition is STILL the job-specific authority: it
		// reports the irrecoverable observation for this owner.
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-protected")
	})

	it("W2-02: retention remains BOUNDED (the store does not grow without limit)", () => {
		const coordinator = buildCoordinator()

		// Every disposition here backs an OUTSTANDING obligation, so
		// none of them is reclaimable. The store is therefore allowed to
		// exceed the nominal cap — but only by the number of
		// outstanding obligations, which is itself bounded by the
		// observation credits the BCB already charges.
		for (let i = 0; i < MAX_TERMINAL_DISPOSITIONS + 40; i++) {
			coordinator.registerMarker({ jobId: `job-${i}`, sessionId: SESSION_ID, taskId: TASK_ID })
			emitContainmentFailed(coordinator, `job-${i}`, { sessionId: SESSION_ID, taskId: TASK_ID })
		}
		const outstanding = coordinator.unconsumedTerminalCountForOwner(SESSION_ID, taskIdOf())
		expect(outstanding).toBe(MAX_TERMINAL_DISPOSITIONS + 40)

		// The disposition store is bounded by the outstanding-obligation
		// population: it never exceeds the number of outstanding
		// obligations, and the outstanding population is bounded by the
		// observation capacity.
		expect(coordinator.diagnosticTerminalDispositionCount()).toBeLessThanOrEqual(outstanding)
		expect(outstanding).toBeLessThanOrEqual(MAX_OBSERVATION_CAPACITY)
	})

	it("W2-03: RESOLVED authority is reclaimable (a settled obligation's disposition is released)", () => {
		const coordinator = buildCoordinator()

		coordinator.registerMarker({ jobId: "job-settled", sessionId: SESSION_ID, taskId: TASK_ID })
		emitContainmentFailed(coordinator, "job-settled", { sessionId: SESSION_ID, taskId: TASK_ID })
		expect(coordinator.terminalDispositionFor("job-settled")).toBeDefined()

		// NOTE ON THE `observation_unavailable` PATH: the orphaned-
		// obligation decision DELIBERATELY keeps a `containment_failed`
		// obligation OUTSTANDING (releasing it would permit successful
		// runtime completion while containment is UNPROVEN). So the
		// observation attempt does NOT retire the authority — and that is
		// exactly why its backing must never be reclaimed.
		const observation = coordinator.consumeTerminalReceipt({
			jobId: "job-settled",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(observation.kind).toBe("observation_unavailable")
		// The authority is STILL outstanding and its backing is intact.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-settled")
		expect(coordinator.terminalDispositionFor("job-settled")).toBeDefined()

		// RETIRE the authority through the AUTHORITATIVE settlement path
		// (`resolveObligation` — Path B, the production canonical
		// resolution of an owned notify obligation).
		const retired = coordinator.resolveObligation({
			jobId: "job-settled",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			resolution: "canonical_status_observed",
		})
		expect(retired.kind).toBe("resolved")

		// The settled job's disposition is released, so it no longer
		// occupies the bounded store and can no longer displace a LIVE
		// outstanding obligation's backing.
		// ACT-CLINEMM-VTK-05-C3 (W1.2) — BOUNDED CAUSAL REPAIR. The
		// observation settlement does NOT resolve CONTAINMENT: a
		// `containment_failed` disposition is the job-specific
		// containment authority, not a representation of the observation
		// obligation. The pre-repair oracle asserted the disposition was
		// released here, which encoded precisely the coupling this ACT
		// repairs (observation bookkeeping deciding containment safety).
		expect(coordinator.terminalDispositionFor("job-settled")).toBeDefined()
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).not.toContain("job-settled")

		// RESOLVED authority IS reclaimable — but RESOLUTION is the
		// AUTHORITATIVE containment recovery, not observation settlement.
		//
		// VTK-05-C4 (W3.1) — SUPERSEDED EXPECTED-FAILURE RECONCILED. This
		// witness previously supplied NO PGID while the retained disposition
		// named the ORIGINAL owned PGID (4242, recorded by
		// `emitContainmentFailed` above) and still expected `resolved`. That
		// expectation encoded the fail-open this ACT repairs: evidence that
		// identifies no process group cannot be the proof that THIS group is
		// `gone`. The production `command_job_containment_reconciled` event
		// carries the ORIGINAL owned PGID as a REQUIRED field, so an
		// authoritative recovery always supplies it — the property under test
		// (resolved authority is reclaimable) is unchanged.
		expect(
			coordinator.resolveContainmentRequirement({
				jobId: "job-settled",
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				pgid: 4242,
			}).kind,
		).toBe("resolved")
		expect(coordinator.terminalDispositionFor("job-settled")).toBeUndefined()
	})

	it("W2-04: an UNOWNED lifecycle event cannot displace owned outstanding authority", () => {
		const coordinator = buildCoordinator()

		// The owned outstanding obligation and its backing.
		coordinator.registerMarker({ jobId: "job-owned", sessionId: SESSION_ID, taskId: TASK_ID })
		emitContainmentFailed(coordinator, "job-owned", { sessionId: SESSION_ID, taskId: TASK_ID })

		// Now flood the store with lifecycle events for jobIds the BCB
		// does NOT own (no marker / no non-notify observation for them).
		for (let i = 0; i < MAX_TERMINAL_DISPOSITIONS + 40; i++) {
			emitContainmentFailed(coordinator, `job-unowned-${i}`, { sessionId: SESSION_ID, taskId: TASK_ID })
		}

		// The owned outstanding authority's backing SURVIVED the flood
		// of unowned events.
		expect(coordinator.terminalDispositionFor("job-owned")).toBeDefined()
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-owned")
	})

	it("W2-05: OWNER ISOLATION — a foreign owner's disposition is not consumed by this owner, and a foreign owner's authority is not displaced by this owner's events", () => {
		const coordinator = buildCoordinator()

		// The foreign owner's outstanding obligation and its backing.
		coordinator.registerMarker({ jobId: "job-foreign", sessionId: FOREIGN_SESSION_ID, taskId: FOREIGN_TASK_ID })
		emitContainmentFailed(coordinator, "job-foreign", { sessionId: FOREIGN_SESSION_ID, taskId: FOREIGN_TASK_ID })

		// This owner floods the store.
		for (let i = 0; i < MAX_TERMINAL_DISPOSITIONS + 40; i++) {
			coordinator.registerMarker({ jobId: `job-mine-${i}`, sessionId: SESSION_ID, taskId: TASK_ID })
			emitContainmentFailed(coordinator, `job-mine-${i}`, { sessionId: SESSION_ID, taskId: TASK_ID })
		}

		// The foreign owner's backing is intact and is still reported
		// ONLY to the foreign owner.
		expect(coordinator.terminalDispositionFor("job-foreign")).toBeDefined()
		expect(coordinator.irrecoverableObservationJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual(["job-foreign"])
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID)).not.toContain("job-foreign")

		// A foreign owner cannot consume this owner's obligation.
		const foreignConsume = coordinator.consumeTerminalReceipt({
			jobId: "job-mine-0",
			sessionId: FOREIGN_SESSION_ID,
			taskId: FOREIGN_TASK_ID,
		})
		expect(foreignConsume.kind).not.toBe("resolved")
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-mine-0")
	})
})

function taskIdOf(): string {
	return TASK_ID
}
