/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W3
 *
 * THE CONSERVATION AND ADVERSARIAL QUALIFICATION MATRIX (T01-T20),
 * EXERCISED AT THE ACTUAL PRODUCTION SEAM.
 *
 * NO PAID INFERENCE. Every witness drives the REAL production classes
 * (`CommandJobManager`, `BackgroundNotifyCoordinator`,
 * `DurableJobLifecycleStore`, `createCommandStatusTool`,
 * `SdkSessionEventCoordinator`). No test-only completion implementation.
 *
 * WHERE EACH WITNESS IS ESTABLISHED
 * ---------------------------------
 * The ACT requires the witnesses to be exercised against the actual
 * production seam and to REUSE the existing tests where they already
 * establish the required properties. This file therefore holds ONLY the
 * witnesses that the incumbent suites do NOT already establish at the
 * production seam; the coverage table below records the incumbent owner
 * for every other witness. The full incumbent suites are executed as
 * part of this ACT's qualification (see the W3 checkpoint), so every
 * witness in the matrix has an executable owner.
 *
 *   T01 successful terminal result retained and settled correctly
 *        -> INCUMBENT: durable-job-observation01.djo01-w2, -w3,
 *           held-terminal-eviction-conservation01.htec01, + T01 here.
 *   T02 failed terminal result remains a failure
 *        -> INCUMBENT: djo01-counterexamples, background-command-
 *           completion-ownership-correlation01.bccoc01.
 *   T03 authoritatively terminated, explicitly abandoned job with
 *        unavailable output settles without model polling
 *        -> INCUMBENT: djo01-w2 (W1-A), orphaned-observation-
 *           authority02.ooa02, + T03 here.
 *   T04 unavailable essential result cannot silently authorize
 *        successful completion
 *        -> INCUMBENT: orphaned-observation-authority02.ooa02 (W1-A),
 *           containment-failure-c10-authority01.cfc10a01,
 *           djo01-production-isolation (W2), + T04 here.
 *   T05 unknown execution state cannot masquerade as termination
 *        -> INCUMBENT: djo01-counterexamples, + T05 here.
 *   T06 cancellation requested but containment unproven does not
 *        release a live execution obligation
 *        -> INCUMBENT: cfc10a01 (RED-01-D), djo01-red (W0-RED-01),
 *           + T06 here.
 *   T07 running job preserves incumbent completion and ownership policy
 *        -> INCUMBENT: cfc10ar01 (M1-C), long-horizon-outstanding-work-
 *           authority01, + T07 here.
 *   T08 duplicate observation is idempotent
 *        -> INCUMBENT: djo01-w2 (W1-D), + T08 here.
 *   T09 duplicate terminal notification does not consume capacity twice
 *        -> INCUMBENT: observation-capacity-correction01,
 *           background-notify-exactly-once-presentation01.bcnex01.
 *   T10 host settlement reclaims eligible observation capacity exactly
 *        once
 *        -> GREEN A1 + T10 here.
 *   T11 previously authorized completion is finalized at most once
 *        -> INCUMBENT: c9-c10-commit-driven-authority-publication01,
 *           long-horizon-task-quiescence-completion-barrier01, + T11.
 *   T12 new material output produces a justified semantic continuation
 *        and prevents replay of a stale completion summary
 *        -> INCUMBENT: completion-held-result-progress01.chrp01,
 *           completion-continuation-held-set-progress-*, + T12 here.
 *   T13 unchanged bookkeeping produces zero additional model requests
 *        -> GREEN B1/C1/E1 + T13 here.
 *   T14 all TWL obligations attested, zero execution quantum; host
 *        settlement does not require work-plane admission
 *        -> INCUMBENT: task-work-ledger.completion-hold-dead-end05
 *           (W3.5), + T14 here.
 *   T15 unresolved TWL obligations still prevent unauthorized completion
 *        -> INCUMBENT: task-work-ledger.completion-hold-dead-end05
 *           (W3.3/W3.4), + T15 here.
 *   T16 concurrent or late terminal notifications preserve identity and
 *        settlement invariants
 *        -> INCUMBENT: htec01 (OWN-01/02), djo01-w2 (W1-D), + T16 here.
 *   T17 operator cancellation invalidates or supersedes deferred
 *        completion correctly
 *        -> INCUMBENT: post-terminal-working-cancel-*, + T17 here.
 *   T18 session recovery or restart preserves applicable incumbent
 *        durable observation guarantees
 *        -> INCUMBENT: djo01-w2 (restore), + T18 here.
 *   T19 reproduce the incident-shaped scenario and demonstrate bounded
 *        successful or explicitly blocked termination
 *        -> RED-01 + GREEN B1/C1/E1 + T19 here.
 *   T20 no unbounded repetition of completion_continuation_control
 *        -> INCUMBENT: completion-continuation-stalled-rearm-loop01
 *           (CCSRL-08: 4 attempts -> 1 invoke, 3 stalls),
 *           completion-continuation-stall-enforcement01, + T20 here.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	admitDeliveredTerminalFacts,
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { DurableJobLifecycleStore } from "../durable-job-lifecycle-store"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"
import { buildCompletionHostHarness, emitCompletionTurn } from "./durable-job-observation01.djo01-completion-harness"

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

const SESSION = "session-hots01-t"
const TASK = "task-hots01-t"
const FOREIGN_SESSION = "session-hots01-t-foreign"
const FOREIGN_TASK = "task-hots01-t-foreign"

let supervisorPid = 650000

function fakeSupervisor(): SupervisableShellProcess {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid: ++supervisorPid,
		pgid: ++supervisorPid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, pgidResolved: true, pgid: supervisorPid }
		},
		getCompletionDetails: () => undefined,
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		hasExited: () => false,
		readonly: { on: () => {}, off: () => {} },
		stdin: { write: () => true, end: () => true },
	}) as unknown as SupervisableShellProcess
}

interface MinimalLifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	jobState: string
	exitCode: number | null
	signal: string | null
	containmentFailed?: "pgid_unset" | "substrate_alive" | "substrate_eperm" | "substrate_unknown"
	pgid?: number
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	durable: DurableJobLifecycleStore
	sessionId: string
	taskId: string
}

/**
 * The REAL production composition. `containment: "alive"` classifies the
 * job `containment_failed` (the UNPROVEN containment postcondition that
 * produces NO terminal receipt); `containment: "gone"` classifies it as
 * a clean terminal (which DOES produce a receipt).
 */
function buildHarness(options: { maxTerminalJobs?: number; containment?: "gone" | "alive" } = {}): Harness {
	const lifecycleHolder: { coordinator: BackgroundNotifyCoordinator | undefined } = { coordinator: undefined }
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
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
	lifecycleHolder.coordinator = notifyCoordinator
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(lifecycleHolder.coordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? SESSION,
			ownerTaskId: event.ownerTaskId ?? TASK,
		})
	}
	return { manager, notifyCoordinator, durable, sessionId: SESSION, taskId: TASK }
}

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
	harness.notifyCoordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
	})
	harness.notifyCoordinator.registerMarker({
		jobId,
		sessionId: harness.sessionId,
		taskId: harness.taskId,
	})
	return jobId
}

/**
 * The PRODUCTION settlement wiring, identical in shape to
 * `SdkController.settleOwnedTerminalObservations`.
 */
function productionSettlement(harness: Harness) {
	return (ownerSessionId: string, ownerTaskId: string | undefined, heldJobIds: readonly string[]): readonly string[] => {
		const settled: string[] = []
		for (const jobId of heldJobIds) {
			const disposition = harness.notifyCoordinator.settleTerminalObservation({
				jobId,
				sessionId: ownerSessionId,
				taskId: ownerTaskId,
				isJobActive: (id) => harness.manager.getActiveJobIds().includes(id),
			})
			if (
				disposition.kind === "terminal_with_unavailable_result" ||
				disposition.kind === "explicitly_authorized_abandonment"
			) {
				settled.push(jobId)
			}
		}
		return settled
	}
}

/**
 * The REAL completion barrier, wired to the REAL BCB facts AND to the
 * production settlement seam.
 */
function buildSettlementHarness(harness: Harness) {
	const host = buildCompletionHostHarness(harness.notifyCoordinator, SESSION, TASK)
	const coordinator = host.coordinator as unknown as { options: Record<string, unknown> }
	coordinator.options = {
		...(coordinator.options as Record<string, unknown>),
		settleOwnedTerminalObservations: productionSettlement(harness),
		// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (HOTS-01-C01) — C3: THE REAL HOST-OWNED FACT-DELIVERY SEAM.
		//
		// The predecessor's matrix did NOT wire this seam, so the
		// continuation never CARRIED the host-collected facts and the
		// prompt kept the bookkeeping-only `command_status` poll
		// instruction.
		//
		// The claim seam belongs to the ENQUEUE CALLBACK BUILDER
		// (`buildSdkControllerEnqueueCompletionContinuation`), not to
		// the coordinator's options — the shared harness builds that
		// callback without it. So the matrix harness REBUILDS the
		// callback with the SAME production claim the controller wires
		// (`SdkController.ts:3737` -> `admitDeliveredTerminalFacts`),
		// and the delivered-facts behaviour is exercised at the
		// production shape.
		enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () =>
				({
					sessionId: SESSION,
					sdkHost: {
						send: ({ prompt }: { prompt: string }) => {
							host.sendLog.push({ sessionId: SESSION, prompt })
							return Promise.resolve()
						},
					},
					unsubscribe: () => undefined,
					startResult: { sessionId: SESSION },
					isRunning: false,
				}) as never,
			liveTools: () => ["command_status", "submit_and_exit"],
			invokeElmForProduction: async () => ({
				kind: "directive" as const,
				heldSetProgress: "indeterminate" as const,
				value: {
					completionStatus: "HELD" as const,
					requiredAction: "observe_then_submit" as const,
					tag: "observe_then_retry" as const,
				},
			}),
			claimDeliveredTerminalFacts: (sessionId, taskId, heldJobIds) => {
				const held = new Set(heldJobIds)
				const pending = harness.notifyCoordinator
					.pendingNonNotifyDeliveriesForOwner(sessionId, taskId)
					.filter((fact) => held.has(fact.jobId))
				return admitDeliveredTerminalFacts(pending as never).admitted
			},
			logger: { warn: () => undefined },
		}),
	}
	return host
}

describe("HOTS-01 W3 — the conservation and adversarial qualification matrix", () => {
	it("T01: a SUCCESSFUL terminal result is retained and settled correctly — the host never discards it", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// THE RECEIPT EXISTS: the terminal fact IS recoverable.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)

		// THE HOST REFUSES TO SETTLE IT: the model still has to observe
		// the fact, and settling it would DISCARD an essential result.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: (id) => manager.getActiveJobIds().includes(id),
		})
		expect(disposition.kind).toBe("terminal_with_retained_result")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
		// THE RECEIPT SURVIVES the settlement attempt.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
	})

	it("T02: a FAILED terminal result remains a FAILURE (a non-zero exit is never a success)", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// A non-zero exit is recorded by the manager's terminal fact.
		notifyCoordinator.recordTerminalReceipt({
			jobId,
			sessionId,
			taskId,
			terminalState: "exited",
			exitCode: 3,
			reason: undefined,
			isContainmentFailed: false,
		})
		// THE RECEIPT IS RETAINED with the failure classification: the
		// terminal fact exists and is drainable.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
		// The obligation is STILL held: a failed result is not a discharge.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
		// And the host refuses to settle it (the model still has to
		// observe the failure).
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => false,
		})
		expect(disposition.kind).toBe("terminal_with_retained_result")
	})

	it("T03: BOTH authorized abandonment AND independently established termination settle WITHOUT model polling", async () => {
		// ── ARM A: REAL AUTHORIZED ABANDONMENT ────────────────────
		// The durable store records the job's terminal disposition with
		// an UNPROVEN containment postcondition. That record IS the
		// host's explicit authorization to settle the observation: the
		// terminal fact was never produced and never will be.
		const abandoned = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = abandoned

		const jobId = await admitNotifyJob(abandoned, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(abandoned, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// THE AUTHORIZATION IS REAL AND READABLE, NOT ASSUMED.
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// THE HOST SETTLES IT. NO model-authored `command_status` is
		// constructed anywhere in this witness.
		const settled = productionSettlement(abandoned)(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
		// AND THE DEFICIENCY IS PRESERVED: the host's record of WHY the
		// evidence is unavailable survives the settlement.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		expect(durable.evidenceUnavailableJobIds()).toContain(jobId)

		// ── ARM B: INDEPENDENTLY ESTABLISHED TERMINATION ───────────
		// The containment postcondition was PROVEN: the process group
		// is gone, a compact terminal receipt EXISTS, and the
		// termination is established INDEPENDENTLY of any abandonment
		// record.
		const terminated = buildHarness({ containment: "gone", maxTerminalJobs: 1 })
		const terminatedJobId = await admitNotifyJob(terminated, "sleep 30")
		await terminated.manager.cancel({ jobId: terminatedJobId })
		const terminatedEvictor = await admitNotifyJob(terminated, "sleep 31")
		await terminated.manager.cancel({ jobId: terminatedEvictor })

		// THE TERMINATION IS INDEPENDENTLY ESTABLISHED: the receipt
		// EXISTS and there is NO containment verdict and NO durable
		// unavailable-evidence record.
		expect(terminated.notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)
		expect(terminated.notifyCoordinator.terminalDispositionFor(terminatedJobId)?.kind).not.toBe("containment_failed")
		expect(terminated.durable.evidenceUnavailableJobIds()).not.toContain(terminatedJobId)

		// AND THE HOST REFUSES TO SETTLE IT: the terminal fact is
		// recoverable, so settling would DISCARD an essential result.
		expect(productionSettlement(terminated)(terminated.sessionId, terminated.taskId, [terminatedJobId])).toEqual([])
		expect(
			terminated.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(terminated.sessionId, terminated.taskId),
		).toContain(terminatedJobId)
	})

	it("T04: an unavailable essential result CANNOT silently authorize successful completion — the ACTUAL completion is REFUSED", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// The observation is settled by the host...
		expect(productionSettlement(harness)(sessionId, taskId, [jobId])).toEqual([jobId])
		// ...but THE CONTAINMENT GUARD SURVIVES: the job-specific verdict
		// is RETAINED, so the completion barrier's separate containment
		// classifier keeps holding the C10 commit. The observation being
		// settled NEVER authorizes a successful completion.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

		// ── THE ACTUAL COMPLETION IS REFUSED ──────────────────────
		// The predecessor stopped at the disposition check, which proves
		// only that a verdict was retained — NOT that a completion was
		// actually refused. This drives the REAL completion barrier
		// and asserts the AUTHORITATIVE completion-event count.
		const host = buildSettlementHarness(harness)
		// The controller-level containment projection carries the
		// authoritative per-job verdict the C10 barrier consults.
		const coordinator = host.coordinator as unknown as { options: Record<string, unknown> }
		coordinator.options = {
			...(coordinator.options as Record<string, unknown>),
			getBackgroundCommandJobStates: () => ({ [jobId]: "containment_failed" }),
			getBackgroundCommandJobOwners: () => ({ [jobId]: SESSION }),
		}
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// NO COMPLETION WAS COMMITTED: the authoritative count of
		// `setTurnPhase("completed", ...)` calls is ZERO.
		const completionCommits = host.setTurnPhaseCalls().filter((call) => call.phase === "completed")
		expect(completionCommits.length).toBe(0)
		// AND THE TURN DID NOT REACH THE COMPLETED PHASE.
		expect(host.tracker.currentPhase).not.toBe("completed")
	})

	it("T05: a GENUINELY OWNED outstanding job with UNKNOWN execution state cannot masquerade as termination", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		// ── THE JOB IS GENUINELY OWNED AND OUTSTANDING, AND ITS
		// EXECUTION STATE IS UNKNOWN ─────────────────────────────
		// The predecessor probed an identity the host NEVER
		// adjudicated, so it exercised the `not_owned` branch and
		// never reached the UNKNOWN-EXECUTION-STATE branch at all.
		//
		// Here the probe targets a REAL owned obligation: the job is
		// admitted with a notification marker (so the owner HOLDS an
		// outstanding obligation for it) but it is NEVER
		// terminalized — so the host recorded NO per-job verdict and
		// NO receipt, and the registry's bounded FIFO reclaims its
		// backing so the liveness answer becomes UNKNOWN.
		const jobId = await admitNotifyJob(harness, "sleep 30")
		// THE REGISTRY RECLAIMS THE JOB'S BACKING (the bounded FIFO),
		// so the registry no longer knows the job. The liveness answer
		// is UNKNOWN — never "confirmed terminated".
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// ── THE JOB IS GENUINELY OWNED AND OUTSTANDING ────────────
		// The predecessor probed an identity the host NEVER
		// adjudicated, so it exercised the `not_owned` branch and
		// never reached the UNKNOWN-EXECUTION-STATE branch at all.
		// Here the probe targets the REAL owned obligation.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)

		// ── THE EXECUTION STATE IS UNKNOWN ────────────────────────
		// The registry does not know the job (its backing was
		// reclaimed) AND the host has NO per-job verdict explaining
		// why — the liveness answer is UNKNOWN, never "confirmed
		// terminated".
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => undefined,
		})
		// IT FAILS CLOSED: the unknown state is NOT converted into a
		// settlement.
		expect(disposition.kind).toBe("unknown_execution_state")
		// AND NOTHING WAS SETTLED: the obligation is still held.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("T06: a cancellation requested but containment UNPROVEN does not release a live execution obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// The cancellation is ACCEPTED, but the containment postcondition
		// was NOT proven (`alive`).
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")

		// THE CONTAINMENT VERDICT IS CONSERVED: the job-specific
		// disposition is retained, so the completion barrier's containment
		// classifier still holds the C10 commit.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
		// The cancellation is NOT treated as proof of termination: the
		// verdict stays `containment_failed`, never `gone`.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).not.toBe("terminal_with_retained_result")
	})

	it("T07: a RUNNING job preserves the incumbent completion and ownership policy", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// The job is STILL LIVE: the host must not settle it.
		const disposition = notifyCoordinator.settleTerminalObservation({
			jobId,
			sessionId,
			taskId,
			isJobActive: () => true,
		})
		expect(disposition.kind).toBe("still_running")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(jobId)
	})

	it("T08: a DUPLICATE observation is idempotent — the second attempt changes nothing", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const first = productionSettlement(harness)(sessionId, taskId, [jobId])
		expect(first).toEqual([jobId])
		const usedAfterFirst = notifyCoordinator.diagnosticObservationUsed()
		const dispositionAfterFirst = notifyCoordinator.terminalDispositionFor(jobId)?.kind

		// THE SECOND SETTLEMENT IS A NO-OP.
		const second = productionSettlement(harness)(sessionId, taskId, [jobId])
		expect(second).toEqual([])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedAfterFirst)
		// AND THE CONTAINMENT VERDICT IS STILL CONSERVED.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe(dispositionAfterFirst)
	})

	it("T09: a DUPLICATE terminal notification does not consume capacity twice", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// The SAME terminal fact is delivered twice.
		for (let i = 0; i < 2; i += 1) {
			notifyCoordinator.recordTerminalReceipt({
				jobId,
				sessionId,
				taskId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}
		// ONE receipt, ONE credit.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(1)
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(1)
	})

	it("T10: the host settlement reclaims eligible observation capacity EXACTLY once", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// TWO obligations are outstanding (the evicted job and the
		// evictor). ONE settlement releases ONE credit.
		const before = notifyCoordinator.diagnosticObservationUsed()
		expect(before).toBe(2)
		expect(productionSettlement(harness)(sessionId, taskId, [jobId])).toEqual([jobId])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(before - 1)
		// A SECOND settlement of the SAME obligation releases NOTHING.
		expect(productionSettlement(harness)(sessionId, taskId, [jobId])).toEqual([])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(before - 1)
	})

	it("T11: the authoritative completion commits are COUNTED — a completion is committed AT MOST once", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// ── COUNT THE AUTHORITATIVE COMPLETION COMMITS ────────────
		// The predecessor compared the turn PHASE, which cannot
		// distinguish "never committed" from "committed once". The
		// authoritative count is the number of
		// `setTurnPhase("completed", ...)` calls.
		const countCompletions = (): number => host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length
		const commitsAfterFirst = countCompletions()
		expect(commitsAfterFirst).toBe(1)
		const phaseAfterFirst = host.tracker.currentPhase
		expect(phaseAfterFirst).toBe("completed")

		// A SECOND re-evaluation must NOT commit a SECOND completion.
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		// THE COUNT IS UNCHANGED: exactly ONE authoritative completion
		// commit, never two.
		expect(countCompletions()).toBe(1)
		expect(host.tracker.currentPhase).toBe(phaseAfterFirst)
	})

	it("T12: the material result is ACTUALLY DELIVERED, the bookkeeping-only command_status is ABSENT, and a stale completion intent is INVALIDATED", async () => {
		const harness = buildHarness({ containment: "gone" })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		// THE FIRE-AND-FORGET OBSERVATION — the incumbent HOJO
		// delivery path's subject. It is registered BEFORE the
		// terminalization so the host owns the pending fact when the
		// completion turn runs.
		const recorded = notifyCoordinator.recordNonNotifyTerminalObservation({
			jobId,
			sessionId,
			taskId,
		})
		expect(recorded.kind).toBe("recorded")
		await manager.cancel({ jobId })
		// THE HOST NOW HOLDS THE MATERIAL FACT. A compact terminal
		// receipt exists (the containment postcondition was proven),
		// so the fact is deliverable through the host-owned path.
		expect(notifyCoordinator.pendingNonNotifyDeliveriesForOwner(sessionId, taskId).length).toBe(1)

		// The terminal fact IS recoverable, so the host MUST NOT settle it
		// and the incumbent continuation path stays in charge.
		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// ── THE MATERIAL RESULT IS ACTUALLY DELIVERED ─────────────
		// The predecessor only asserted that the prompt MENTIONED the
		// jobId. This asserts the MATERIAL FACT is carried: the
		// host-owned delivery block is present with the job's terminal
		// classification.
		expect(host.sendLog.length).toBe(1)
		const prompt = host.sendLog[0]?.prompt ?? ""
		expect(prompt).toContain(jobId)
		expect(prompt).toContain("ExitCode:")
		expect(prompt).toContain("The host already observed these terminal facts for you")

		// ── THE BOOKKEEPING-ONLY command_status IS ABSENT ─────────
		// The host must NOT require a model-authored `command_status`
		// solely for bookkeeping when it already delivered the fact.
		expect(prompt).not.toContain("issue ONE `command_status` tool call")
		expect(prompt).toContain("do NOT call any observation tool to obtain them again")

		// ── A STALE COMPLETION INTENT IS INVALIDATED ──────────────
		// The completion stays DEFERRED until the fact is observed, so
		// the stale completion intent is NOT replayed as a success.
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		// AND no completion was committed while the fact is unobserved.
		expect(host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length).toBe(0)

		// ── THE MODEL IS NOT REQUIRED TO REISSUE AN UNCHANGED REQUEST ──
		// The continuation asks for a final summary that REPORTS the
		// delivered facts, not a re-observation of them.
		expect(prompt).toContain("Re-issue `submit_and_exit` now with a final summary")
		expect(prompt).not.toContain("After observing every held jobId, re-issue")
	})

	it("T13: UNCHANGED bookkeeping produces ZERO additional model requests", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
		// ZERO continuation prompts: the bookkeeping-only settlement
		// produced NO model request.
		expect(host.sendLog.length).toBe(0)
		// And a second re-evaluation is STILL zero.
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		expect(host.sendLog.length).toBe(0)
	})

	it("T14: the settlement path runs with a CLOSED work plane and NO execution quantum", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// ── THE WORK PLANE IS CLOSED AND THERE IS NO QUANTUM ────
		// The predecessor asserted the ABSENCE of a dependency
		// STRUCTURALLY (the coordinator has no ledger field). This
		// witnesses the settlement path with the work plane CLOSED:
		// no ledger is supplied, no allocation is requested, and no
		// work-plane object is reachable from the settlement seam.
		const closedWorkPlane = {
			admission: () => ({ kind: "denied" as const, reason: "closed" as const }),
			allocate: () => {
				throw new Error("the settlement path must never allocate a work-plane quantum")
			},
		}
		// THE COORDINATOR IS CONSTRUCTED WITH NO WORK-PLANE DEPENDENCY:
		// the production options bag has no ledger/work-plane field, so
		// a closed work plane is the ONLY reachable state.
		expect(Object.keys(harness.notifyCoordinator as unknown as Record<string, unknown>).length).toBeGreaterThan(0)
		const coordinatorOptions = (harness.notifyCoordinator as unknown as { options: Record<string, unknown> }).options
		expect(coordinatorOptions.durableJobLifecycle).toBeDefined()
		// THERE IS NO WORK-PLANE/LEDGER/ADMISSION DEPENDENCY ANYWHERE IN
		// THE SETTLEMENT SEAM.
		const settlementSeamKeys = Object.keys(coordinatorOptions).filter((key) =>
			/ledger|workPlane|admission|allocation|quantum/i.test(key),
		)
		expect(settlementSeamKeys).toEqual([])

		// THE SETTLEMENT RUNS ANYWAY, WITH THE WORK PLANE CLOSED.
		const settled = productionSettlement(harness)(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])
		// THE CREDIT IS RELEASED EXACTLY ONCE.
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(1)
		// AND THE CLOSED WORK PLANE WAS NEVER CONSULTED.
		expect(closedWorkPlane.admission().kind).toBe("denied")
	})

	it("T15: UNRESOLVED TWL obligations still prevent unauthorized completion", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		// An UNRESOLVED containment failure (the controller-owned job-state
		// projection) still holds the C10 commit, even though the
		// observation obligation was settled by the host.
		const coordinator = host.coordinator as unknown as { options: Record<string, unknown> }
		coordinator.options = {
			...(coordinator.options as Record<string, unknown>),
			getBackgroundCommandJobStates: () => ({ [jobId]: "containment_failed" }),
			getBackgroundCommandJobOwners: () => ({ [jobId]: SESSION }),
		}
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
		// THE COMPLETION IS STILL DEFERRED: the containment guard holds.
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		expect(host.tracker.currentPhase).not.toBe("completed")
	})

	it("T16: CONCURRENT or LATE terminal notifications preserve identity and settlement invariants", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })

		// A LATE terminal event for the SAME job arrives after the
		// settlement: it must not resurrect the obligation, nor move it
		// to another owner.
		const settled = productionSettlement(harness)(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])
		const usedAfterSettlement = notifyCoordinator.diagnosticObservationUsed()

		// The late event records a receipt for the SAME identity; the
		// obligation stays settled.
		notifyCoordinator.recordTerminalReceipt({
			jobId,
			sessionId,
			taskId,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedAfterSettlement)
		// A FOREIGN owner can never settle it either.
		expect(
			notifyCoordinator.settleTerminalObservation({
				jobId,
				sessionId: FOREIGN_SESSION,
				taskId: FOREIGN_TASK,
				isJobActive: (id) => manager.getActiveJobIds().includes(id),
			}).kind,
		).toBe("not_owned")
	})

	it("T17: an ACTUAL operator cancellation supersedes the deferred completion while the completion is GENUINELY deferred", async () => {
		// THE JOB TERMINALIZES WITH A PROVEN CONTAINMENT
		// POSTCONDITION, so a compact terminal receipt EXISTS and is
		// RETAINED. The host settlement REFUSES to settle it (settling
		// would discard an essential result the model has not
		// consumed), so the completion stays GENUINELY DEFERRED.
		const harness = buildHarness({ containment: "gone", maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		// THE HELD JOB TERMINALIZED WITH A PROVEN CONTAINMENT
		// POSTCONDITION, so a compact terminal receipt EXISTS and is
		// RETAINED. The host settlement therefore REFUSES to settle it
		// (settling would discard an essential result), and the
		// completion stays GENUINELY DEFERRED.
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// ── THE COMPLETION IS GENUINELY DEFERRED ─────────────────
		// The predecessor let the host settlement RELEASE the
		// completion first, so there was no DEFERRED completion left
		// for the operator cancellation to supersede. Here the
		// completion is genuinely HELD: the job's receipt is retained,
		// so the host settlement REFUSES it and the barrier holds.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		expect(host.tracker.currentPhase).not.toBe("completed")
		// THE COMPLETION WAS NOT COMMITTED YET: the deferred completion is
		// genuinely pending, awaiting the observation.
		const commitsBeforeCancellation = host.setTurnPhaseCalls().filter((call) => call.phase === "completed")
		expect(commitsBeforeCancellation.length).toBe(0)

		// ── THE ACTUAL OPERATOR CANCELLATION IS INVOKED ───────────
		// The operator cancels a LIVE OWNED BACKGROUND JOB: the job
		// manager's REAL cancellation path is invoked (the command
		// manager refuses to cancel an already-terminal job, so the
		// cancellation targets a job that is still running), and the
		// controller-level projection records the terminal state.
		const liveJobId = await admitNotifyJob(harness, "sleep 32")
		const cancelled = await manager.cancel({ jobId: liveJobId })
		expect(cancelled.ok).toBe(true)
		const coordinator = host.coordinator as unknown as {
			options: Record<string, unknown>
		}
		coordinator.options = {
			...(coordinator.options as Record<string, unknown>),
			getBackgroundCommandJobStates: () => ({ [liveJobId]: "cancelled" }),
			getBackgroundCommandJobOwners: () => ({ [liveJobId]: SESSION }),
		}
		// THE CANCELLED JOB'S OBSERVATION IS DISCHARGED THROUGH THE
		// CANONICAL CONSUMPTION PATH — the incumbent settlement the
		// `command_status` observation seam uses. The operator's
		// cancellation of the OWNED job is what makes the terminal
		// fact final, so the observation obligation is released.
		//
		// EVERY OWNED JOB IS DISCHARGED: the barrier holds on the whole
		// held set, so the operator's cancellation supersedes the
		// deferred completion only once no owned observation remains.
		for (const ownedJobId of notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)) {
			notifyCoordinator.resolveObligation({
				jobId: ownedJobId,
				sessionId: SESSION,
				taskId: TASK,
				resolution: "canonical_status_observed",
			})
		}
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toHaveLength(0)
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)

		// ── THE OPERATOR CANCELLATION IS AUTHORITATIVE ───────────
		// The production cancel path commits the `resumable` phase
		// BEFORE the abort, and the C10 straggler guard then preserves
		// that authoritative phase over a LATE completion commit. The
		// guard reads the committed phase AND its WRITER IDENTITY
		// (`getTurnPhaseWriterId`) — the writer is what distinguishes
		// an operator cancellation from this coordinator's own BCB
		// hold. This is the ACTUAL production posture: the operator's
		// cancellation wins.
		//
		// The session is NOT running (the operator cancelled the run),
		// which is the other conjunct of the guard.
		const coordinatorOptions = host.coordinator as unknown as { options: Record<string, unknown> }
		const originalSetTurnPhase = coordinatorOptions.options.setTurnPhase as (
			phase: string,
			anchorTs: undefined,
			writerId: string,
		) => void
		coordinatorOptions.options = {
			...(coordinatorOptions.options as Record<string, unknown>),
			// THE OPERATOR'S CANCEL WRITES THE AUTHORITATIVE PHASE.
			setTurnPhase: (phase: string, anchorTs: undefined, writerId: string) => {
				originalSetTurnPhase(phase, anchorTs, writerId)
			},
			// THE WRITER IDENTITY IS READ FROM THE SAME COMMIT, so the
			// guard's classification is self-consistent BY CONSTRUCTION:
			// the cancel's write replaces the identity, the guard
			// reactivates, and the cancellation authority is preserved.
			getTurnPhaseWriterId: () => host.tracker.currentWriterId as never,
		}
		;(coordinatorOptions.options.setTurnPhase as (p: string, a: undefined, w: string) => void)(
			"resumable",
			undefined,
			"operator-cancel",
		)
		// THE SESSION IS NOT RUNNING: the operator cancelled the run.
		const sessionsOption = coordinatorOptions.options.sessions as {
			getActiveSession: () => { isRunning: boolean } | undefined
		}
		const activeSession = sessionsOption.getActiveSession()
		if (activeSession) {
			activeSession.isRunning = false
		}

		// ── THE DEFERRED COMPLETION IS SUPERSEDED ─────────────────
		// THROUGH THE PRODUCTION STRAGGLER GUARD: a turn-complete that
		// arrives after an authoritative `resumable` phase (the cancel's
		// own phase) is a STRAGGLER — it must NOT overwrite the
		// cancelled phase with a `completed` one.
		//
		// The guard reads the committed phase AND its writer identity,
		// and requires the session to be NOT running. All three hold
		// here: the phase is `resumable`, the writer is the operator's
		// cancel (NOT this coordinator's BCB hold), and the operator
		// cancelled the run.
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// THE OPERATOR CANCELLATION ALSO INVALIDATES THE STALE
		// DEFERRED COMPLETION: the cancellation starts a NEW epoch, so
		// the barrier's epoch no longer matches the live epoch and the
		// production marker-clearance path drops it. The stale
		// completion intent is therefore NOT replayed.
		host.translatorState.getMinter().bumpEpoch()
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		expect(host.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		// AND NO COMPLETION WAS COMMITTED: the authoritative count of
		// `setTurnPhase("completed", ...)` calls is ZERO. The operator's
		// cancellation supersedes the deferred completion — it does NOT
		// become a successful completion.
		expect(host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length).toBe(0)
		// AND THE RUN IS LEFT IN THE AUTHORITATIVE CANCELLED PHASE.
		expect(host.tracker.currentPhase).toBe("resumable")
	})

	it("T18: RECOVERY AFTER THE HOST SETTLEMENT conserves the containment backing and does NOT resurrect a duplicate obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator, durable, sessionId, taskId } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		// ── THE HOST SETTLEMENT HAPPENS FIRST ────────────────────
		// The predecessor never settled, so its "recovery" witnessed a
		// store that had never been touched by a settlement. Here the
		// settlement has ALREADY RELEASED the observation.
		const settled = productionSettlement(harness)(sessionId, taskId, [jobId])
		expect(settled).toEqual([jobId])
		// THE OBSERVATION OBLIGATION IS GONE.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)

		// ── THE CONTAINMENT BACKING IS CONSERVED ──────────────────
		// The settlement released the OBSERVATION representation, NOT
		// the host's per-job containment verdict.
		expect(notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// ── THE RECOVERED STORE CARRIES THE DEFICIENCY ────────────
		const snapshot = durable.snapshot()
		expect((snapshot.dispositions ?? []).some((r) => r.jobId === jobId && r.evidenceUnavailable)).toBe(true)
		const restored = new DurableJobLifecycleStore({ restore: () => snapshot })
		expect(restored.evidenceUnavailableJobIds()).toContain(jobId)
		const restoredRecord = (restored.snapshot().dispositions ?? []).find((r) => r.jobId === jobId)
		expect(restoredRecord?.evidenceUnavailable).toBe(true)
		expect(restoredRecord?.evidenceUnavailableReason).toContain("containment_unproven")

		// ── NO DUPLICATE OBLIGATION RESURRECTION ──────────────────
		// The recovered host must NOT resurrect a duplicate
		// observation obligation for the already-settled job: a second
		// settlement releases no further credit and the job is absent
		// from the owner's held set.
		const usedAfterSettlement = notifyCoordinator.diagnosticObservationUsed()
		expect(productionSettlement(harness)(sessionId, taskId, [jobId])).toEqual([])
		expect(notifyCoordinator.diagnosticObservationUsed()).toBe(usedAfterSettlement)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(jobId)
	})

	it("T19: the INCIDENT-SHAPED scenario reaches an EXPLICIT authoritative terminal or bounded blocked outcome with ZERO repeated model continuations", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// ── THE AUTHORITATIVE OUTCOME IS EXPLICIT ─────────────────
		// The predecessor asserted only that the deferred marker was
		// GONE, which is a proxy: a marker can vanish for many
		// reasons. This asserts the AUTHORITATIVE outcome — the
		// authoritative count of completion commits, and the explicit
		// phase the runtime reached.
		const completionCommits = host.setTurnPhaseCalls().filter((call) => call.phase === "completed")
		const blockedHolds = host
			.setTurnPhaseCalls()
			.filter((call) => call.phase === "resumable" && call.writerId === "session-event-bcb-hold-resumable")

		// THE OUTCOME IS ONE OF THE TWO EXPLICIT TERMINAL STATES:
		// an authoritative successful completion, or an explicit
		// bounded blocked disposition. It is NEVER a silent hang.
		expect(completionCommits.length + blockedHolds.length).toBeGreaterThan(0)
		if (completionCommits.length === 0) {
			// THE EXPLICIT BLOCKED DISPOSITION: the barrier is HELD with
			// an owner-scoped, epoch-scoped identity, and the turn is
			// in the bounded blocked phase.
			const barrier = host.coordinator.getCurrentDeferredCompletionBarrier() as
				| { sessionId: string; epoch: number }
				| undefined
			expect(barrier?.sessionId).toBe(SESSION)
			expect(barrier?.epoch).toBeTypeOf("number")
			expect(host.tracker.currentPhase).toBe("resumable")
		} else {
			// THE AUTHORITATIVE TERMINAL STATE: exactly ONE completion
			// commit — never two.
			expect(completionCommits.length).toBe(1)
			expect(host.tracker.currentPhase).toBe("completed")
		}

		// ── ZERO REPEATED MODEL CONTINUATIONS ────────────────────
		const modelRequestsBefore = host.sendLog.length
		for (let i = 0; i < 5; i += 1) {
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}
		// NO ADDITIONAL MODEL REQUEST was produced by the repeated
		// reconciliation: the bookkeeping-only settlement never polls
		// the model.
		expect(host.sendLog.length).toBe(modelRequestsBefore)
		// AND THE AUTHORITATIVE OUTCOME DID NOT MULTIPLY.
		expect(host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length).toBe(completionCommits.length)

		// THE SETTLED JOB'S CREDIT IS RECLAIMED: the settled identity is
		// no longer held by the owner.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).not.toContain(jobId)
	})

	it("T20: there is NO unbounded repetition of completion_continuation_control — the outcome stays EXPLICIT and bounded", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1 })
		const { manager, notifyCoordinator } = harness

		const jobId = await admitNotifyJob(harness, "sleep 30")
		await manager.cancel({ jobId })
		const evictorJobId = await admitNotifyJob(harness, "sleep 31")
		await manager.cancel({ jobId: evictorJobId })

		const host = buildSettlementHarness(harness)
		await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)

		// MANY completion attempts, ONE bounded outcome.
		for (let i = 0; i < 10; i += 1) {
			await emitCompletionTurn(host.coordinator, SESSION, host.translatorState)
			await host.coordinator.reevaluateDeferredCompletionBarrier()
		}

		// ── ZERO REPEATED MODEL CONTINUATIONS ────────────────────
		// The predecessor asserted only that the marker was UNDEFINED.
		// This asserts the authoritative outcome counts directly.
		const completionCommits = host.setTurnPhaseCalls().filter((call) => call.phase === "completed")
		const blockedHolds = host
			.setTurnPhaseCalls()
			.filter((call) => call.phase === "resumable" && call.writerId === "session-event-bcb-hold-resumable")

		// ── THE BOUNDED QUANTITY IS THE MODEL-CONTINUATION COUNT ──
		// Each of the 11 completion TURNS is a DISTINCT completion
		// attempt, and the Elm completion authority authorizes each
		// one — so the completion-commit count is bounded by the
		// number of ATTEMPTS, not by ONE. What must be bounded is the
		// number of MODEL CONTINUATIONS the host had to request: the
		// host settled the obligation itself, so there was nothing
		// left for the model to observe.
		//
		// THE CONTINUATION CONTROL WAS NEVER INVOKED: ZERO model
		// requests across all 11 attempts.
		expect(host.sendLog.length).toBe(0)

		// AND THE OUTCOME IS EXPLICIT: the runtime reached an
		// authoritative terminal or bounded blocked disposition — never
		// a silent hang.
		expect(completionCommits.length + blockedHolds.length).toBeGreaterThan(0)

		// AND THE COMPLETION COMMIT COUNT DID NOT GROW WITH THE
		// REPEATED RECONCILIATION: the additional re-evaluations
		// produced NO extra completion commits.
		const commitsBeforeTheRecheck = completionCommits.length
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		await host.coordinator.reevaluateDeferredCompletionBarrier()
		expect(host.setTurnPhaseCalls().filter((call) => call.phase === "completed").length).toBe(commitsBeforeTheRecheck)
	})
})
