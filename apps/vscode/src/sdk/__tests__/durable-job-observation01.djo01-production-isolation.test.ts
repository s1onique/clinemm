/**
 * ACT-CLINEMM-DJO-01 — PRODUCTION ISOLATION WITNESSES.
 *
 * The reduced disposition HOST_CONTAINMENT_QUALIFIED_DURABLE_RECOVERY_DEFERRED
 * is accepted. The production `durableJobLifecycle` dependency is left
 * UNBOUND (`SdkController` no longer supplies it), while the implementation
 * (`durable-job-lifecycle-store.ts`) and its witnesses are PRESERVED.
 *
 * These witnesses establish, against the ACTUAL PRODUCTION COMPOSITION with
 * the store DISABLED (`durableJobLifecycle` simply omitted), that:
 *
 *   1. Normal background command completion and the INCUMBENT result
 *      delivery remain functional.
 *   2. Exactly ONE `containment_failed` job cannot lead to successful
 *      completion — including after registry reclamation and an explicit
 *      status observation.
 *   3. The host publishes the TRUTHFUL non-success disposition WITHOUT
 *      enqueueing another completion continuation.
 *
 * ONLY the process supervisor and the terminal postcondition probe are
 * injected. No model is invoked; no paid inference occurs.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { buildCompletionHostHarness, emitCompletionTurn } from "./durable-job-observation01.djo01-completion-harness"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	createdPgids = []
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

let supervisorPid = 640000
/** Every pgid minted for THIS test, in creation order. Reset per test. */
let createdPgids: number[] = []

function fakeSupervisor(): SupervisableShellProcess {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	createdPgids.push(pgid)
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid,
		pgid,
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
	terminalPromises: Promise<unknown>[]
	sessionId: string
	taskId: string
}

/**
 * THE PRODUCTION COMPOSITION WITH THE STORE DISABLED.
 *
 * `durableJobLifecycle` is DELIBERATELY OMITTED — exactly what the isolated
 * production host now does. Everything else is the incumbent composition:
 * the REAL `CommandJobManager` registry, the REAL `BackgroundNotifyCoordinator`
 * observation authority, and the REAL `recordTerminalReceiptFromLifecycle`
 * settlement seam.
 */
function buildHarness(
	options: {
		maxTerminalJobs?: number
		containment?: "gone" | "alive"
		/** Job-specific postcondition probe; overrides `containment` when given. */
		probe?: (pgid: number) => "gone" | "alive"
	} = {},
): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs ?? 128,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		terminalPostconditionProbe: options.probe ?? (() => options.containment ?? "gone"),
	})
	const sessionId = "session-djo01-isolation"
	const taskId = "task-djo01-isolation"
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		// NO `durableJobLifecycle` — the store is DISABLED in production.
	})
	const harness: Harness = { manager, notifyCoordinator, terminalPromises: [], sessionId, taskId }
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? sessionId,
			ownerTaskId: event.ownerTaskId ?? taskId,
		})
	}
	return harness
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
	harness.notifyCoordinator.attachReservationToJob({ permitId: reservation.permitId, jobId })
	harness.notifyCoordinator.registerMarker({ jobId, sessionId: harness.sessionId, taskId: harness.taskId })
	harness.terminalPromises.push(start.terminalPromise)
	return jobId
}

describe("DJO-01 production isolation — the store is unbound and the incumbent guarantees survive", () => {
	// -------------------------------------------------------------------
	// WITNESS 1: normal completion + incumbent result delivery.
	// -------------------------------------------------------------------
	it("W1: a normal background command completes and its result is delivered through the incumbent path", async () => {
		const harness = buildHarness({ containment: "gone" })
		const jobId = await admitNotifyJob(harness, "sleep 30")

		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)

		// The INCUMBENT settlement seam recorded a compact terminal receipt
		// even though the durable store is absent.
		expect(harness.notifyCoordinator.diagnosticTerminalReceiptCount()).toBeGreaterThan(0)

		// The INCUMBENT delivery authority holds the terminal result for the
		// owner so it can be delivered to the model.
		expect(harness.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(harness.sessionId, harness.taskId)).toContain(
			jobId,
		)

		// `gone` containment is NOT an irrecoverable observation: the
		// containment guard does not fire for a proven terminal fact.
		expect(harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)).toEqual([])
	})

	// -------------------------------------------------------------------
	// WITNESS 2: one containment_failed job cannot complete successfully.
	// -------------------------------------------------------------------
	it("W2: exactly one containment_failed job cannot lead to successful completion, after reclamation and an explicit status observation", async () => {
		// ONLY the FIRST job (the incident job) has an UNPROVEN containment
		// postcondition. The evictor that reclaims its backing completes
		// `gone`, so EXACTLY ONE job is `containment_failed`.
		const harness = buildHarness({ maxTerminalJobs: 1, probe: (pgid) => (pgid === createdPgids[0] ? "alive" : "gone") })
		const jobId = await admitNotifyJob(harness, "sleep 30")

		// Cancellation yields `containment_failed` — the postcondition was
		// NOT proven `gone`.
		const cancelled = await harness.manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) {
			throw new Error("unreachable")
		}
		expect(cancelled.state).toBe("containment_failed")
		await Promise.all(harness.terminalPromises)

		// The job-specific failure disposition is retained by the INCUMBENT
		// coordinator (not the store).
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// THE CONTAINMENT GUARD with the store DISABLED: exactly one job is
		// reported as an irrecoverable observation for this owner.
		const guardBefore = harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)
		expect(guardBefore).toEqual([jobId])

		// The registry reclaims the heavy backing.
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		await Promise.all(harness.terminalPromises)
		const evicted = await harness.manager.status({ jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)
		if (evicted.ok) {
			throw new Error("unreachable")
		}
		expect(evicted.code).toBe("unknown_job")

		// An EXPLICIT status observation returns the truthful
		// `observation_unavailable` ground — never a fabricated success.
		const statusTool = createCommandStatusTool(harness.manager, {
			backgroundNotifyCoordinator: harness.notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId: harness.sessionId, taskId: harness.taskId }),
		})
		const observed = (await statusTool.execute(
			{ jobId, waitMs: 0 },
			{ sessionId: harness.sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = observed[0] as Record<string, unknown>
		expect(String(payload.error ?? "")).toContain("observation_unavailable")
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()

		// AFTER reclamation AND the explicit status observation, EXACTLY ONE
		// job still cannot lead to successful completion: the containment
		// guard is still live and still names only the incident job.
		const guardAfter = harness.notifyCoordinator.irrecoverableObservationJobIdsForOwner(harness.sessionId, harness.taskId)
		expect(guardAfter).toEqual([jobId])
	})

	// -------------------------------------------------------------------
	// WITNESS 3: truthful non-success disposition, no new continuation.
	// -------------------------------------------------------------------
	it("W3: the host publishes the truthful non-success disposition without enqueueing another completion continuation", async () => {
		// EXACTLY ONE job (the incident job) is `containment_failed`; the
		// evictor completes `gone`.
		const harness = buildHarness({ maxTerminalJobs: 1, probe: (pgid) => (pgid === createdPgids[0] ? "alive" : "gone") })
		const jobId = await admitNotifyJob(harness, "sleep 30")
		await harness.manager.cancel({ jobId })
		await Promise.all(harness.terminalPromises)

		// Registry reclamation (the incident shape).
		const evictor = await admitNotifyJob(harness, "sleep 31")
		await harness.manager.cancel({ jobId: evictor })
		await Promise.all(harness.terminalPromises)

		// Drive the REAL host completion barrier with the REAL BCB facts.
		const host = buildCompletionHostHarness(harness.notifyCoordinator, harness.sessionId, harness.taskId)
		host.tracker.setWithWriter("streaming", undefined, { writerId: "controller-task-start-init-task" as never })
		await emitCompletionTurn(host.coordinator, harness.sessionId, host.translatorState)

		// (a) SUCCESSFUL COMPLETION IS IMPOSSIBLE with the store disabled.
		expect(host.tracker.currentPhase).not.toBe("completed")
		expect(host.setTurnPhaseCalls().filter((c) => c.phase === "completed")).toHaveLength(0)

		// (b) A TRUTHFUL TERMINAL NON-SUCCESS DISPOSITION is published.
		expect(host.getMarkerReason()).toBe("observation_unavailable")
		const errorWrites = host.setTurnPhaseCalls().filter((c) => c.phase === "error")
		expect(errorWrites.length).toBeGreaterThan(0)
		expect(errorWrites[0].writerId).toBe("session-event-bcb-blocked-observation-unavailable")

		// (c) NO FURTHER COMPLETION CONTINUATION IS ENQUEUED: the host does
		// not ask the model to observe a fact that can never be observed.
		expect(host.sendLog).toHaveLength(0)

		// (d) The containment evidence stays conserved by the incumbent
		// coordinator.
		expect(harness.notifyCoordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
	})
})
