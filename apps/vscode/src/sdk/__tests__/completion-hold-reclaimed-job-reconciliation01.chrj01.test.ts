/**
 * ACT-CLINEMM-COMPLETION-HOLD-RECLAIMED-JOB-RECONCILIATION-01 (CHRJ-01) — W2.
 *
 * THE INVARIANT UNDER TEST:
 *
 *   Every outstanding command-job obligation capable of blocking completion
 *   must retain an authoritative and reachable settlement path until it has
 *   been reconciled, OR must have transitioned to an explicit bounded
 *   disposition that does not falsely authorize successful completion.
 *
 * The witnesses exercise the REAL production composition: the REAL
 * `CommandJobManager` (the registry that reclaimed the heavy backing), the REAL
 * `BackgroundNotifyCoordinator` (owner of the outstanding observation
 * authority and of the job-specific terminal dispositions), the REAL
 * `createCommandStatusTool` / `createCancelCommandTool` (the model-facing
 * tools) and the REAL production lifecycle recorder
 * `recordTerminalReceiptFromLifecycle`.
 *
 * NOTHING is a test-authored copy of a production accounting rule: the
 * "is settlement reachable?" verdict is computed ONLY from production
 * accessors.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED:
 *   - `unknown_job` / `observation_unavailable` are NOT treated as success.
 *   - No witness claims the historical incident's process survived.
 *   - No fabricated terminal receipt, no fabricated output, no waived evidence.
 *
 * EVIDENCE CLASSES:
 *   REAL            — the local subprocess outcome (the supervisor is injected).
 *   SYNTHETIC_REAL  — an injected supervisor/probe driven through the REAL
 *                     production lifecycle code.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCancelCommandTool, createCommandStatusTool } from "../command-status-tool"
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

let supervisorPid = 710000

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

interface HarnessOptions {
	maxTerminalJobs?: number
	/** The containment verdict the manager's postcondition probe returns. */
	containment?: "gone" | "alive" | "unknown"
	/** Force a spawn refusal through the real `finalize(job, "spawn_failed")` path. */
	refuseSpawn?: boolean
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	sessionId: string
	taskId: string
}

/**
 * The REAL production composition, wired exactly as `SdkController` wires it:
 * the manager's lifecycle sink routes through the production free function
 * `recordTerminalReceiptFromLifecycle`.
 */
function buildHarness(options: HarnessOptions = {}): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			if (options.refuseSpawn) {
				throw new Error("simulated_launch_refusal")
			}
			return fakeSupervisor()
		},
		terminalPostconditionProbe: () => options.containment ?? "gone",
	})
	const sessionId = "session-chrj01"
	const taskId = "task-chrj01"
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? sessionId,
			ownerTaskId: event.ownerTaskId ?? taskId,
		})
	}
	return { manager, notifyCoordinator, sessionId, taskId }
}

/**
 * Admit a job the way the production host does: reserve an
 * observation-capacity slot, attach the permit to the jobId, register the
 * notification marker, then start the command.
 */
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
	harness.notifyCoordinator.registerMarker({ jobId, sessionId: harness.sessionId, taskId: harness.taskId })
	return jobId
}

function statusToolFor(harness: Harness) {
	return createCommandStatusTool(harness.manager, {
		backgroundNotifyCoordinator: harness.notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: harness.sessionId, taskId: harness.taskId }),
	})
}

function heldObligationCount(harness: Harness): number {
	return harness.notifyCoordinator.unconsumedTerminalCountForOwner(harness.sessionId, harness.taskId)
}

/**
 * THE PRODUCTION-ONLY SETTLEMENT-REACHABILITY VERDICT.
 *
 * Computed from the same three authorities the production runtime uses:
 *   1. `command_status` (the only model-facing observation mechanism),
 *   2. the BCB's held-obligation accounting (the completion conjunct), and
 *   3. `irrecoverableObservationJobIdsForOwner` (the host's explicit
 *      bounded-failure read consumed by the completion barrier).
 *
 * `UNREACHABLE` is the CHRJ violation: the obligation is still outstanding,
 * no production observation settles it, and the host has no explicit
 * disposition for it.
 */
type SettlementReachability = "settled" | "observable" | "explicit_disposition" | "UNREACHABLE"

async function settlementReachability(harness: Harness, jobId: string): Promise<SettlementReachability> {
	const before = heldObligationCount(harness)
	const tool = statusToolFor(harness)
	const result = (await tool.execute({ jobId, waitMs: 0 }, {
		sessionId: harness.sessionId,
		agentId: "chrj01-agent",
		iteration: 1,
	} as never)) as Array<Record<string, unknown>>
	const payload = result[0] ?? {}
	const after = heldObligationCount(harness)
	if (payload.ok === true && after < before) {
		return "settled"
	}
	if (payload.ok === true && payload.state === "running") {
		return "observable"
	}
	const irrecoverable = harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)
	if (irrecoverable.includes(jobId)) {
		return "explicit_disposition"
	}
	return "UNREACHABLE"
}

describe("CHRJ-01 W2 — completion settlement conservation", () => {
	it("CP-01 (POSITIVE INCUMBENT CONTROL): a clean terminal outcome is observed and settles normally", async () => {
		const harness = buildHarness({ containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)

		expect(heldObligationCount(harness)).toBe(1)
		const reachability = await settlementReachability(harness, jobId)
		expect(reachability).toBe("settled")
		expect(heldObligationCount(harness)).toBe(0)
		// The terminal outcome was authoritative and observable.
		const tool = statusToolFor(harness)
		const second = (await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)) as Array<
			Record<string, unknown>
		>
		expect(second[0]?.state).toBe("cancelled")
	})

	it("RJ-01 (INCIDENT SHAPE): a containment_failed job whose backing is reclaimed keeps the completion hold but must expose a reachable disposition", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")

		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) throw new Error("unreachable")
		expect(cancelled.state).toBe("containment_failed")

		// Push the manager's bounded FIFO past its cap with a REAL second job.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })

		// The registry backing is gone — the incident's registry observation.
		const status = await harness.manager.status({ jobId, waitMs: 0 })
		expect(status.ok).toBe(false)
		if (status.ok) throw new Error("unreachable")
		expect(status.code).toBe("unknown_job")

		// Cancellation cannot reach it either (the incident's `cancel_command`
		// = `unknown_job`). This is NOT proof of termination.
		const cancelTool = createCancelCommandTool(harness.manager)
		const cancelPayload = (await cancelTool.execute({ jobId }, { sessionId: harness.sessionId } as never)) as Array<
			Record<string, unknown>
		>
		expect(cancelPayload[0]?.ok).toBe(false)
		expect(String(cancelPayload[0]?.error)).toContain("unknown_job")

		// THE INVARIANT: the obligation still blocks completion, so a
		// settlement path (or an explicit bounded disposition) MUST remain
		// reachable.
		expect(heldObligationCount(harness)).toBeGreaterThan(0)
		const reachability = await settlementReachability(harness, jobId)
		expect(reachability).not.toBe("UNREACHABLE")
	})

	it("RJ-02 (LAUNCH REFUSAL): a job whose launch was refused must not acquire an unreachable observation obligation", async () => {
		const harness = buildHarness({ refuseSpawn: true })
		const reservation = harness.notifyCoordinator.tryReserveObservationCapacity()
		expect(reservation.kind).toBe("reserved")
		if (reservation.kind !== "reserved") throw new Error("unreachable")

		// The REAL production launch-refusal path: the supervisor factory
		// throws and the manager finalizes the job `spawn_failed`.
		let jobId: string | undefined
		let threw: string | undefined
		try {
			const start = await harness.manager.start({
				command: "sleep 30",
				cwd: "/tmp",
				waitBudgetMs: 25,
				executionDeadlineMs: 30_000,
			})
			jobId = start.jobId
		} catch (error) {
			threw = error instanceof Error ? error.message : String(error)
		}

		// DISCRIMINATOR: this witness is only meaningful if production
		// actually ADMITTED a job identity for the refused launch. If the
		// refusal is fail-closed before admission, no obligation can exist and
		// the case is NOT_APPLICABLE (the LQS fail-closed contract holds).
		if (threw !== undefined || jobId === undefined) {
			expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toEqual([])
			// Recorded, not silently skipped: production refused before
			// allocating a job identity.
			expect({ refusedBeforeAdmission: threw !== undefined, jobId: jobId ?? null }).toEqual({
				refusedBeforeAdmission: true,
				jobId: null,
			})
			return
		}

		harness.notifyCoordinator.attachReservationToJob({ permitId: reservation.permitId, jobId })
		harness.notifyCoordinator.registerMarker({ jobId, sessionId: harness.sessionId, taskId: harness.taskId })

		// PREMISE (asserted, so this witness can never be vacuous): the refused
		// job really has NO registry backing and NO job-specific disposition,
		// while the observation obligation is genuinely outstanding.
		const registry = await harness.manager.status({ jobId, waitMs: 0 })
		expect(registry.ok).toBe(false)
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)).toBeUndefined()
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)

		// The refused job is an obligation. Reclamation may then remove the
		// registry entry; the obligation must still have a reachable
		// settlement or an explicit disposition.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })

		const reachability = await settlementReachability(harness, jobId)
		expect(reachability).not.toBe("UNREACHABLE")
	})

	it("RJ-03 (BATCH DRAIN): the `allOutstanding` drain cannot be the only settlement attempt for an unreachable obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })

		const outstanding = harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)
		expect(outstanding).toContain(jobId)

		const tool = statusToolFor(harness)
		const before = heldObligationCount(harness)
		const batch = (await tool.execute({ allOutstanding: true }, { sessionId: harness.sessionId } as never)) as Array<
			Record<string, unknown>
		>
		const envelope = batch[0] as Record<string, unknown>
		// The aggregate `ok` is the batch transport acknowledgement only.
		expect(envelope.ok).toBe(true)
		const entries = envelope.results as Array<Record<string, unknown>>
		expect(entries.some((e) => e.jobId === jobId)).toBe(true)

		// The drain did not settle it (truthful), so the obligation is STILL
		// outstanding and the reachability invariant still applies.
		expect(heldObligationCount(harness)).toBe(before)
		const reachability = await settlementReachability(harness, jobId)
		expect(reachability).not.toBe("UNREACHABLE")
	})

	/**
	 * THE COMPOSED COMPLETION-AUTHORITY WITNESS.
	 *
	 * This is the CHRJ-01 decisive seam: the obligation exists, the model's
	 * only observation mechanism reports `observation_unavailable`, and the
	 * REAL production completion authority (`SdkSessionEventCoordinator`,
	 * driven through the incumbent completion harness) decides what happens
	 * to the run.
	 *
	 * REQUIRED CONTRACT:
	 *   - successful completion is NEVER authorized (fail-closed), and
	 *   - the host does NOT enqueue another continuation prompt instructing
	 *     the model to observe a fact that can never be observed.
	 */
	it("RJ-04 (COMPLETION AUTHORITY): an observation_unavailable obligation neither authorizes completion nor drives another impossible observation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })

		// Observe the incident's exact model-facing result first.
		const tool = statusToolFor(harness)
		const observed = (await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)) as Array<
			Record<string, unknown>
		>
		expect(observed[0]?.observation).toBe("observation_unavailable")

		// The REAL completion authority, wired to the SAME coordinator.
		const completion = buildCompletionHostHarness(harness.notifyCoordinator, harness.sessionId, harness.taskId)
		await emitCompletionTurn(completion.coordinator, harness.sessionId, completion.translatorState)

		// The obligation is still held: completion cannot succeed.
		expect(heldObligationCount(harness)).toBeGreaterThan(0)
		// The host must reach an EXPLICIT disposition, not a silent spin.
		const reason = completion.getMarkerReason()
		expect(reason).toBe("observation_unavailable")
		// And it must not enqueue another prompt asking for the impossible
		// observation.
		const prompts = completion.sendLog.map((entry) => entry.prompt)
		expect(prompts.length).toBe(0)
	})

	/**
	 * §8.2 MANDATORY COMPOSED POSITIVE WITNESS.
	 *
	 * A cleanly terminal job (containment PROVEN `gone`) whose heavy output was
	 * reclaimed by the REAL bounded FIFO must still be reconcilable from the
	 * retained compact receipt, MUST settle its obligation, and — when no other
	 * condition blocks — MUST authorize completion without the model having to
	 * reconstruct anything.
	 *
	 * This is the discriminator for H1 (reclamation destroying authoritative
	 * terminal metadata) and H3 (receipt surviving but unreadable).
	 */
	it("RJ-05 (KNOWN OUTCOME, RECLAIMED OUTPUT): the retained receipt settles the obligation and completion is authorized", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)

		// The REAL reclamation: the bounded FIFO evicts the heavy snapshot.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		const registry = await harness.manager.status({ jobId, waitMs: 0 })
		expect(registry.ok).toBe(false)

		// The terminal outcome is still AUTHORITATIVE and reachable, while the
		// heavy output is truthfully reported unavailable.
		const tool = statusToolFor(harness)
		const observed = (await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)) as Array<
			Record<string, unknown>
		>
		const payload = observed[0] as Record<string, unknown>
		expect(payload.ok).toBe(true)
		expect(payload.state).toBe("cancelled")
		expect(payload.outputRetained).toBe(false)
		expect(payload.observation).toBe("evicted_receipt")
		// No fabricated output.
		expect(payload.stdout).toBe("")
		expect(payload.stderr).toBe("")

		// Settlement of THE VICTIM is complete: its own identity is no longer
		// held. (The second, evictor job has its own separate obligation.)
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).not.toContain(
			jobId,
		)

		// Settle the evictor's own (separate) obligation through the canonical
		// path, so the completion-authority assertion below is about a genuinely
		// clear held set.
		const evictorObserved = (await tool.execute({ jobId: evictor, waitMs: 0 }, {
			sessionId: harness.sessionId,
		} as never)) as Array<Record<string, unknown>>
		expect(evictorObserved[0]?.ok).toBe(true)
		expect(heldObligationCount(harness)).toBe(0)

		// With the obligation settled and no other blocker, the REAL completion
		// authority must NOT hold the run and must NOT enqueue a continuation.
		const completion = buildCompletionHostHarness(harness.notifyCoordinator, harness.sessionId, harness.taskId)
		await emitCompletionTurn(completion.coordinator, harness.sessionId, completion.translatorState)
		expect(completion.getMarkerReason()).toBeUndefined()
		expect(completion.sendLog.length).toBe(0)
	})

	// -------------------------------------------------------------------
	// W5 applicable adversarial conservation matrix. These AC scenarios have
	// an outcome that is INDEPENDENT of any repair: they assert that
	// production never fabricates an outcome, never crosses an owner
	// boundary, and never recreates a settled obligation.
	// -------------------------------------------------------------------

	it("AC14/AC19 (UNKNOWN IDENTITY): an arbitrary job id yields no fabricated outcome, no obligation and no termination proof", async () => {
		const harness = buildHarness()
		const tool = statusToolFor(harness)
		const payload = (
			(await tool.execute({ jobId: "cmd_does_not_exist", waitMs: 0 }, {
				sessionId: harness.sessionId,
			} as never)) as Array<Record<string, unknown>>
		)[0] as Record<string, unknown>

		expect(payload.ok).toBe(false)
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()
		expect(payload.stdout).toBeUndefined()
		// No obligation was manufactured for an identity the BCB never owned.
		expect(heldObligationCount(harness)).toBe(0)

		// Cancellation of an unknown id is NOT interpreted as termination.
		const cancel = (await createCancelCommandTool(harness.manager).execute({ jobId: "cmd_does_not_exist" }, {
			sessionId: harness.sessionId,
		} as never)) as Array<Record<string, unknown>>
		expect(cancel[0]?.ok).toBe(false)
		expect(String(cancel[0]?.error)).toContain("unknown_job")
	})

	it("AC15 (WRONG OWNER): a foreign owner cannot SETTLE another owner's obligation", async () => {
		const harness = buildHarness({ containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		expect(heldObligationCount(harness)).toBe(1)

		const foreign = createCommandStatusTool(harness.manager, {
			backgroundNotifyCoordinator: harness.notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId: "foreign-session", taskId: "foreign-task" }),
		})
		// The registry snapshot itself is owner-agnostic READ-ONLY observation:
		// `command_status` is not a settlement authority. Whether the foreign
		// caller can read the snapshot is NOT the invariant under test.
		await foreign.execute({ jobId, waitMs: 0 }, { sessionId: "foreign-session" } as never)

		// THE INVARIANT: no cross-owner SETTLEMENT. The real owner's obligation
		// is untouched and remains held.
		expect(heldObligationCount(harness)).toBe(1)
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)
		// And the foreign owner gained no obligation of its own.
		expect(harness.notifyCoordinator.unconsumedTerminalCountForOwner("foreign-session", "foreign-task")).toBe(0)
	})

	it("AC11/AC12 (IDEMPOTENCE): duplicate observation and duplicate acknowledgement settle exactly once", async () => {
		const harness = buildHarness({ containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		const tool = statusToolFor(harness)

		const first = (
			(await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)) as Array<
				Record<string, unknown>
			>
		)[0] as Record<string, unknown>
		expect(first.ok).toBe(true)
		expect(heldObligationCount(harness)).toBe(0)

		// A duplicate observation must not mutate the counter again.
		await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)
		expect(heldObligationCount(harness)).toBe(0)
	})

	it("AC13 (LATE NOTIFICATION): a terminal event after settlement cannot recreate the settled obligation", async () => {
		const harness = buildHarness({ containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		const tool = statusToolFor(harness)
		await tool.execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)
		expect(heldObligationCount(harness)).toBe(0)

		// A duplicate/late terminal lifecycle publication for the SAME job.
		recordTerminalReceiptFromLifecycle(harness.notifyCoordinator, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: harness.sessionId,
			ownerTaskId: harness.taskId,
			jobState: "cancelled",
			exitCode: 0,
			signal: null,
		})
		expect(heldObligationCount(harness)).toBe(0)
	})

	it("AC26 (IRRECOVERABLE OUTCOME): the failure is fail-closed and no terminal fact is fabricated", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "alive" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok && cancelled.state === "containment_failed").toBe(true)
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })

		const payload = (
			(await statusToolFor(harness).execute({ jobId, waitMs: 0 }, {
				sessionId: harness.sessionId,
			} as never)) as Array<Record<string, unknown>>
		)[0] as Record<string, unknown>

		expect(payload.ok).toBe(false)
		expect(payload.observation).toBe("observation_unavailable")
		// The UNPROVEN containment is never turned into a terminal fact.
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()
		expect(payload.signal).toBeUndefined()
		expect(payload.stdout).toBe("")
		expect(payload.stderr).toBe("")
	})

	it("AC09 (EVICTION AFTER SETTLEMENT): reclamation after settlement does not reopen the obligation", async () => {
		const harness = buildHarness({ maxTerminalJobs: 1, containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		await statusToolFor(harness).execute({ jobId, waitMs: 0 }, { sessionId: harness.sessionId } as never)
		expect(heldObligationCount(harness)).toBe(0)

		// Reclamation happens strictly AFTER settlement.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		expect((await harness.manager.status({ jobId, waitMs: 0 })).ok).toBe(false)

		// The settled obligation is not reopened by the reclamation.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).not.toContain(
			jobId,
		)
	})
})
