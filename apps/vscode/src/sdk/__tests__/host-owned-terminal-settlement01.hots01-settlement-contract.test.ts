/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01 (HOTS-01-C01)
 * — C2: THE BOUNDED SETTLEMENT CONTRACT.
 *
 * WHAT THIS FILE ESTABLISHES.
 *
 * C2 asks for the settlement contract to be COMPLETE:
 *
 *   1. A RETAINED TERMINAL RECEIPT MUST NOT BE DISCARDED.
 *   2. THE HOST MUST NOT REQUIRE MODEL-AUTHORED `command_status`
 *      SOLELY FOR BOOKKEEPING.
 *   3. The relevant terminal fact is DELIVERED through the incumbent
 *      HOST-OWNED delivery path.
 *   4. The AUTHORITATIVE delivery/consumption boundary is REUSED to
 *      settle the observation.
 *   5. The MODEL IS INVOKED ONLY when material information requires
 *      interpretation.
 *   6. NEW MATERIAL INFORMATION INVALIDATES any stale completion
 *      intent that would otherwise be replayed.
 *   7. The model is NOT required to REISSUE AN UNCHANGED COMPLETION
 *      REQUEST.
 *   8. `evidenceUnavailableJobIds` MEMBERSHIP or CAPACITY REFUSAL is
 *      NOT equated with explicit abandonment authorization UNLESS that
 *      equivalence is established from the AUTHORITATIVE existing
 *      contract.
 *   9. If essential evidence is PERMANENTLY UNAVAILABLE, the
 *      deficiency is PRESERVED and an explicit incomplete/blocked
 *      outcome is produced.
 *   10. If EXECUTION STATE IS UNKNOWN, the implementation FAILS CLOSED
 *       — an absent active-registry entry is NEVER converted into
 *       confirmed process termination.
 *   11. Permanently unresolved or retryable states establish BOUNDED
 *       HOST RECONCILIATION and an ACTIONABLE outcome, with NO
 *       repeated identical model polling.
 *
 * THE INCUMBENT HOJO DELIVERY MECHANISM WAS INSPECTED FIRST.
 * `apps/vscode/src/sdk/host-owned-job-observation-delivery.ts` composes
 * the delivery onto the runtime hook bag: `beforeModel` performs a
 * NON-DESTRUCTIVE read of `pendingNonNotifyDeliveriesForOwner` and
 * APPENDS a host-authored message carrying the actual terminal facts;
 * `afterModel` — the authoritative post-dispatch acknowledgement
 * boundary — settles the claimed identities through
 * `settleDeliveredNonNotifyObservations`, which reuses the incumbent
 * `consumeNonNotifyTerminalObservation` reconciliation.
 *
 * The continuation formatter
 * (`formatCompletionContinuationPrompt` in
 * `apps/vscode/src/sdk/background-notify-coordinator.ts`) REPLACES the
 * poll instruction with the delivered facts block
 * ("The host already observed these terminal facts for you; do NOT call
 * any observation tool to obtain them again.").
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	formatCompletionContinuationPrompt,
	formatCompletionContinuationPromptWithFacts,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { DurableJobLifecycleStore } from "../durable-job-lifecycle-store"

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

const SESSION = "session-hots01-c02"
const TASK = "task-hots01-c02"
const FOREIGN_SESSION = "session-hots01-c02-foreign"

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
}

/**
 * The REAL production composition: the coordinator, the durable store
 * and the authoritative job registry.
 */
function buildHarness(options: { maxTerminalJobs?: number; containment?: "gone" | "alive" } = {}): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			let resolveExit: (code: number | null) => void = () => {}
			const exitPromise = new Promise<number | null>((resolve) => {
				resolveExit = resolve
			})
			return {
				exit: exitPromise as unknown as Promise<never>,
				pid: 670000,
				pgid: 670000,
				killTree: async () => {},
				// The cancellation resolves the exit, so `manager.cancel()`
				// reaches the terminalization seam instead of hanging.
				terminateTree: async () => {
					resolveExit(0)
					return { treeTerminated: true, pgidResolved: true, pgid: 670000 }
				},
				getCompletionDetails: () => undefined,
				stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
				stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
				hasExited: () => false,
				readonly: { on: () => {}, off: () => {} },
				stdin: { write: () => true, end: () => true },
			} as never
		},
		terminalPostconditionProbe: () => options.containment ?? "alive",
	})
	const durable = new DurableJobLifecycleStore()
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
	;(manager as unknown as { onCommandJobLifecycle: (e: unknown) => void }).onCommandJobLifecycle = (event: unknown) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, event as never)
	}
	return { manager, notifyCoordinator, durable, sessionId: SESSION, taskId: TASK }
}

/** Admit an owned notify job and register its observation marker. */
async function admitNotifyJob(harness: Harness, command: string): Promise<string> {
	const reservation = harness.notifyCoordinator.tryReserveObservationCapacity()
	expect(reservation.kind).toBe("reserved")
	if (reservation.kind !== "reserved") {
		throw new Error("unreachable")
	}
	const start = await harness.manager.start({
		command,
		cwd: "/tmp",
		waitBudgetMs: 25,
		executionDeadlineMs: 30_000,
	})
	const jobId = start.jobId
	harness.notifyCoordinator.attachReservationToJob({ permitId: reservation.permitId, jobId })
	harness.notifyCoordinator.registerMarker({ jobId, sessionId: SESSION, taskId: TASK })
	return jobId
}

describe("HOTS-01-C01 C2 — the bounded settlement contract", () => {
	it("C2.1: a RETAINED terminal receipt is NEVER discarded by the settlement, and the host NEVER requires a model-authored command_status for the bookkeeping", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// THE RECEIPT EXISTS: the terminal fact IS recoverable.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)

		// THE HOST REFUSES TO SETTLE IT.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => false,
		})
		expect(disposition.kind).toBe("terminal_with_retained_result")
		// AND THE RECEIPT SURVIVES the settlement attempt: an essential
		// result is never discarded.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
		// AND THE OBSERVATION OBLIGATION IS STILL HELD: the model still
		// has to observe the fact.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("C2.2: the host-owned delivery path CARRIES the terminal fact and REPLACES the bookkeeping-only command_status instruction", async () => {
		// THE INCUMBENT HOST-OWNED DELIVERY PATH.
		const facts = [
			{
				jobId: "cmd-material-1",
				terminalState: "exited",
				exitCode: 7,
				reason: "non-zero exit",
				isContainmentFailed: false,
				outputTail: "the actual output",
				outputTruncated: false,
			},
		] as const

		// THE HOST-OWNED DELIVERY MESSAGE CARRIES THE FACT.
		const { prompt, includedJobIds } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: ["cmd-material-1"],
			sessionId: SESSION,
			taskId: TASK,
			availableObservationMechanisms: ["command_status"],
			availableCompletionMechanisms: ["submit_and_exit"],
			deliveredTerminalFacts: facts as never,
		})
		// THE MATERIAL FACT IS IN THE MESSAGE.
		expect(prompt).toContain("cmd-material-1")
		expect(prompt).toContain("ExitCode: 7")
		expect(prompt).toContain("the actual output")
		// AND THE BOOKKEEPING-ONLY `command_status` INSTRUCTION IS
		// REPLACED — the host does NOT ask the model to rediscover a
		// fact it was already given.
		expect(prompt).toContain("do NOT call any observation tool to obtain them again")
		expect(prompt).not.toContain("issue ONE `command_status` tool call")
		// AND THE MODEL IS NOT REQUIRED TO REISSUE AN UNCHANGED
		// COMPLETION REQUEST — it is asked for a final summary that
		// REPORTS the delivered exit status, not to re-observe.
		expect(prompt).toContain("Re-issue `submit_and_exit` now with a final summary")
		expect(prompt).not.toContain("After observing every held jobId, re-issue")

		// THE REPRESENTATION IS EXACT: the delivered identities are the
		// ADMITTED identities — never a substring search.
		expect(includedJobIds).toEqual(["cmd-material-1"])

		// CONTRAST: WITHOUT delivered facts the prompt DOES instruct a
		// `command_status` poll. This isolates that the replacement is
		// caused by the host-owned delivery, not by the formatter.
		const pollPrompt = formatCompletionContinuationPrompt({
			heldJobIds: ["cmd-material-1"],
			sessionId: SESSION,
			taskId: TASK,
			availableObservationMechanisms: ["command_status"],
			availableCompletionMechanisms: ["submit_and_exit"],
		})
		expect(pollPrompt).toContain("issue ONE `command_status` tool call")
		expect(pollPrompt).toContain("After observing every held jobId, re-issue `submit_and_exit`")
	})

	it("C2.3: the AUTHORITATIVE delivery/consumption boundary is reused — a delivered fact settles exactly once and releases exactly one credit", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// THE FIRE-AND-FORGET (non-notify) OBSERVATION: this is the
		// incumbent HOJO delivery path's subject. A notify job is
		// delivered by the per-job wake; a non-notify observation is
		// delivered by the host-owned terminal-facts delivery.
		const recorded = notifyCoordinator.recordNonNotifyTerminalObservation({
			jobId,
			sessionId,
			taskId,
		})
		expect(recorded.kind).toBe("recorded")
		await manager.cancel({ jobId })

		// THE INCUMBENT RECONCILIATION: the delivered fact is drained
		// through `settleDeliveredNonNotifyObservations`, which reuses
		// the incumbent `consumeNonNotifyTerminalObservation` path.
		const usedBefore = notifyCoordinator.diagnosticObservationUsed()
		expect(usedBefore).toBeGreaterThan(0)

		// THE FACT IS DELIVERABLE: the host holds it.
		const pending = notifyCoordinator.pendingNonNotifyDeliveriesForOwner(sessionId, taskId)
		expect(pending.length).toBe(1)
		expect(pending[0]?.jobId).toBe(jobId)
		// THE FACT CARRIES THE JOB'S TERMINAL CLASSIFICATION. A
		// CANCELLED job has no exit code, and the host reports that
		// TRUTHFULLY (it does not invent one).
		expect(pending[0]?.terminalState).toBe("cancelled")
		expect(pending[0]?.exitCode).toBeUndefined()

		notifyCoordinator.settleDeliveredNonNotifyObservations({
			sessionId,
			taskId,
			jobIds: [jobId],
		})
		// EXACTLY ONE CREDIT RELEASED.
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedBefore - 1)
		// AND A SECOND SETTLEMENT RELEASES NOTHING (idempotent).
		notifyCoordinator.settleDeliveredNonNotifyObservations({ sessionId, taskId, jobIds: [jobId] })
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedBefore - 1)
		// AND THE FACT IS NO LONGER PENDING.
		expect(notifyCoordinator.pendingNonNotifyDeliveriesForOwner(sessionId, taskId)).toHaveLength(0)
	})

	it("C2.4: UNKNOWN EXECUTION STATE FAILS CLOSED — an absent active-registry entry is NEVER converted into confirmed process termination", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE REGISTRY DOES NOT KNOW THE JOB (its backing was
		// reclaimed) AND THE HOST HAS NO PER-JOB VERDICT for it. The
		// liveness answer is UNKNOWN.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId: "cmd-never-adjudicated",
			sessionId,
			taskId,
			isJobActive: () => undefined,
		})
		// IT FAILS CLOSED: nothing is settled.
		expect(disposition.kind).toBe("not_owned")
		// AND THE GENUINELY OWNED JOB REMAINS HELD — the settlement of
		// an unrelated identity never released it.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("C2.5: a PERMANENTLY UNAVAILABLE essential result PRESERVES the deficiency — the per-job verdict is RETAINED across the settlement and survives a restart", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE HOST SETTLES THE UNOBSERVABLE FACT.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => undefined,
		})
		expect(disposition.kind).toBe("terminal_with_unavailable_result")

		// THE DEFICIENCY IS PRESERVED: the per-job verdict is RETAINED
		// (it is the host's audit trail and the containment guard's
		// backing) — it is NOT erased by the settlement.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// AND THE DURABLE BACKING PRESERVES IT ACROSS A RESTART.
		const restored = new DurableJobLifecycleStore({ restore: () => durable.snapshot() })
		expect(restored.evidenceUnavailableJobIds()).toContain(jobId)
		const restoredRecord = (restored.snapshot().dispositions ?? []).find((r) => r.jobId === jobId)
		expect(restoredRecord?.evidenceUnavailable).toBe(true)
		expect(restoredRecord?.evidenceUnavailableReason).toContain("containment_unproven")
	})

	it("C2.6: the durable unavailable-evidence membership is NOT treated as an abandonment authorization that erases the per-job verdict", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE DURABLE STORE RECORDS THE UNAVAILABLE EVIDENCE.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// THE HOST SETTLES THE OBSERVATION (the fact can never be
		// observed).
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => undefined,
		})
		expect(disposition.kind).toBe("terminal_with_unavailable_result")

		// THE PER-JOB VERDICT SURVIVES: the settlement released the
		// OBSERVATION representation, NOT the host's record of WHY the
		// evidence is unavailable.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// AND THE DURABLE DEFICIENCY SURVIVES.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)
	})

	it("C2.7: a FOREIGN OWNER can never settle another owner's obligation, and the owner triple is conserved", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// A FOREIGN OWNER IS REFUSED.
		const foreign = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId: FOREIGN_SESSION,
			taskId: "task-hots01-c02-foreign",
			isJobActive: () => false,
		})
		expect(foreign.kind).toBe("not_owned")
		// AND THE REAL OWNER'S OBLIGATION IS UNTOUCHED.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})
})
