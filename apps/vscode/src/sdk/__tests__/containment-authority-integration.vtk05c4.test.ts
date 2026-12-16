/**
 * ACT-CLINEMM-VTK-05-C4-CONTAINMENT-AUTHORITY-INTEGRATION-AND-FORMAL-
 * CORRESPONDENCE-CLOSURE-01 — W0: REAL RECOVERY-TO-COMPLETION
 * INTEGRATION WITNESS.
 *
 * WHAT IS REAL (production code executed, no local re-implementation):
 *
 *   PRODUCER
 *     `CommandJobManager.start()` -> `finalize()` (synchronous owned-PGID
 *     postcondition probe) -> `command_job_containment_failed`
 *     -> `registerPendingContainmentReconciliation()`
 *     -> bounded `runContainmentReconciliationTick()` (FRESH probe of the
 *        ORIGINAL owned PGID)
 *     -> `applyContainmentReconciliation()` -> `command_job_containment_reconciled`.
 *
 *   ROUTING (the EXACT callees of `SdkController.handleCommandJobLifecycle`)
 *     `recordTerminalReceiptFromLifecycle(...)`   (SdkController.ts:8531)
 *     `SdkController.prototype.publishContainmentReconciliation(...)`
 *                                                 (SdkController.ts:8544-8546)
 *     -> `SdkController.prototype.updateBackgroundCommandState(...)`
 *
 *   CONSUMER
 *     `BackgroundNotifyCoordinator.resolveContainmentRequirement(...)`
 *       — the ONLY authority that retires a containment requirement.
 *     `BackgroundNotifyCoordinator.terminalDispositionFor(...)`
 *       — the retained job-specific CONTAINMENT state (C).
 *     `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner(...)` /
 *     `unconsumedOwnedTerminalJobIdsForOwner(...)`
 *       — the independent OBSERVATION state (O).
 *
 * EVIDENCE CLASSIFICATION: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM`.
 *
 * The manager's `terminalPostconditionProbe` seam is injected (it is the
 * documented dependency-injection point, `command-job-manager.ts:560`)
 * so the fail-closed set can be driven WITHOUT launching uncontrolled
 * orphan processes on the host. Every other seam — the manager's state
 * machine, the reconciliation scheduler, the lifecycle event payloads,
 * the receipt seam, the controller publication and the coordinator's
 * containment authority — is REAL production code.
 *
 * COMPOSITION AND ITS SHARED BOUNDARY. `SdkController` cannot be
 * constructed in a unit test (its constructor pulls
 * McpHub/AuthService/…), and `handleCommandJobLifecycle` is a
 * PER-INSTANCE arrow field, so it is not reachable on the prototype.
 * The witness therefore invokes the two EXACT production callees that
 * arrow field invokes, in the same order, with the SAME event object
 * the manager emitted. The shared boundary is the
 * `CommandJobLifecycleEvent` value itself, which is passed through
 * unchanged. The gap is the arrow field's telemetry preamble
 * (`recordActiveCommandJobs`, `scheduleGaugePost`,
 * `maybeReevaluateDeferredContinuationOnTerminalSettlement`), which is
 * observational and asserted separately where relevant.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
import { type CommandJobLifecycleEvent, CommandJobManager, type TerminalPostcondition } from "../command-job-manager"
import { Controller as SdkController } from "../SdkController"

const SESSION = "session-vtk05c4"
const TASK = "task-vtk05c4"
const PGID = 4242

// The Seatbelt sandbox is secure-by-default on darwin; the scripted
// supervisor stand-in cannot run under `sandbox-exec`, so the classic
// supervised path is selected explicitly (the same opt-out the
// established NEPCR01 / TCRR01 suites use).
const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeAll(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterAll(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/** The REAL coordinator whose retained authorities are read (C and O). */
function makeBcb(): BackgroundNotifyCoordinator {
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

/**
 * The minimal REAL controller surface `publishContainmentReconciliation`
 * -> `updateBackgroundCommandState` read and write. The stub INHERITS the
 * real `SdkController.prototype`, so the invoked methods are the
 * production implementations (the same technique the established TCRR01 /
 * BCTCP01 controller suites use).
 */
type ControllerStub = {
	backgroundCommandRunning: boolean
	backgroundCommandTaskId: string | undefined
	backgroundCommandJobStates: Record<string, string>
	backgroundCommandJobOwners: Record<string, string | undefined>
	reconciledBackgroundCommandJobs: Set<string>
	postStateToWebview: () => Promise<void>
	sessions: { getActiveSession: () => unknown }
	sessionEvents: {
		reevaluateDeferredContinuation: () => void
		reevaluateDeferredCompletionBarrier: () => void
	}
	taskTelemetry: { recordActiveCommandJobs: (n: number) => void }
	scheduleGaugePost: () => void
	backgroundNotifyCoordinator: BackgroundNotifyCoordinator | undefined
	didProjectionChange: (terminalState?: string) => boolean
}

function makeControllerStub(bcb: BackgroundNotifyCoordinator): ControllerStub {
	const stub = Object.create(SdkController.prototype) as ControllerStub
	Object.assign(stub, {
		backgroundCommandRunning: false,
		backgroundCommandTaskId: undefined,
		backgroundCommandJobStates: {},
		backgroundCommandJobOwners: {},
		reconciledBackgroundCommandJobs: new Set<string>(),
		postStateToWebview: async () => {},
		sessions: { getActiveSession: () => undefined },
		sessionEvents: {
			reevaluateDeferredContinuation: () => {},
			reevaluateDeferredCompletionBarrier: () => {},
		},
		taskTelemetry: { recordActiveCommandJobs: () => {} },
		scheduleGaugePost: () => {},
		backgroundNotifyCoordinator: bcb,
		didProjectionChange: (terminalState?: string) => terminalState !== undefined,
	})
	return stub
}

type ProbeScript = {
	/** The verdict the SYNCHRONOUS finalize() probe returns. */
	readonly initial: TerminalPostcondition
	/** The verdict every LATER reconciliation tick probe returns. */
	readonly later: TerminalPostcondition
}

/** nth-call scripted probe: call 1 is `finalize()`, later calls are reconciliation ticks. */
function scriptedProbe(
	script: ProbeScript,
): (pgid: number) => { postcondition: TerminalPostcondition; osErrorCode: string | null } {
	let call = 0
	return () => {
		call += 1
		const verdict = call === 1 ? script.initial : script.later
		return {
			postcondition: verdict,
			osErrorCode: verdict === "gone" ? "ESRCH" : verdict === "alive" ? null : verdict.toUpperCase(),
		}
	}
}

/** The in-process supervisor stand-in (the real `SupervisableShellProcess` shape). */
function standInSupervisor(): (config: { command: string }) => unknown {
	return (config: { command: string }) => {
		let resolveExit: (r: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
		const exit = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((r) => {
			resolveExit = r
		})
		queueMicrotask(() => resolveExit({ exitCode: 0, signal: null }))
		const emptySnapshot = () => ({ text: "", totalChars: 0, dropped: false })
		return {
			pid: 9999,
			pgid: PGID,
			exit,
			killTree: async () => {},
			terminateTree: async () => ({ treeTerminated: true, escalated: false, epermDetected: false }),
			stdoutSnapshot: emptySnapshot,
			stderrSnapshot: emptySnapshot,
			command: config.command,
		}
	}
}

interface WitnessHarness {
	readonly bcb: BackgroundNotifyCoordinator
	readonly controller: ControllerStub
	readonly events: CommandJobLifecycleEvent[]
	readonly manager: CommandJobManager
}

function makeHarness(script: ProbeScript): WitnessHarness {
	const bcb = makeBcb()
	const controller = makeControllerStub(bcb)
	const events: CommandJobLifecycleEvent[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 100,
		maxExecutionDeadlineMs: 5_000,
		// The REAL lifecycle sink is the routing seam under test: every
		// emitted event reaches the EXACT callees of
		// `SdkController.handleCommandJobLifecycle`.
		onCommandJobLifecycle: (event: CommandJobLifecycleEvent) => {
			events.push(event)
			recordTerminalReceiptFromLifecycle(bcb, event)
			if (event.event === "command_job_containment_reconciled") {
				publishReconciliation(controller, event)
			}
		},
		terminalPostconditionProbe: scriptedProbe(script),
		// Deterministic bounded reconciliation schedule: the tick is
		// awaited by EVENT IDENTITY below, never by a fixed sleep.
		containmentReconciliation: { maxAttempts: 4, horizonMs: 5_000, intervalMs: 5 },
		spawnFactory: standInSupervisor() as never,
	})
	return { bcb, controller, events, manager }
}

/** The REAL production `publishContainmentReconciliation` prototype method. */
function publishReconciliation(
	controller: ControllerStub,
	event: Extract<CommandJobLifecycleEvent, { event: "command_job_containment_reconciled" }>,
): void {
	type Reconciler = { publishContainmentReconciliation: (e: typeof event) => void }
	;(SdkController.prototype as unknown as Reconciler).publishContainmentReconciliation.call(controller, event)
}

/**
 * The production admission of a background command's observation
 * obligation (`vscode-run-commands-tool.ts` records it at launch).
 */
function admitObservation(harness: WitnessHarness, jobId: string): void {
	harness.bcb.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
}

/** Wait for a specific lifecycle event identity (no arbitrary sleeps). */
function waitForEvent(
	harness: WitnessHarness,
	predicate: (event: CommandJobLifecycleEvent) => boolean,
	timeoutMs = 4_000,
): Promise<CommandJobLifecycleEvent> {
	const existing = harness.events.find(predicate)
	if (existing) return Promise.resolve(existing)
	return new Promise((resolve, reject) => {
		const deadline = Date.now() + timeoutMs
		const tick = () => {
			const hit = harness.events.find(predicate)
			if (hit) return resolve(hit)
			if (Date.now() > deadline) return reject(new Error("timeout waiting for lifecycle event identity"))
			setTimeout(tick, 2)
		}
		setTimeout(tick, 2)
	})
}

/**
 * C — the unresolved mandatory containment requirements of the owner.
 *
 * GROUNDED IN THE PRODUCTION DISPOSITION, not in an assumed owner field:
 * the retention seam stores `sessionId: event.ownerSessionId ?? ""` and
 * the recovery seam passes the SAME `event.ownerSessionId ?? ""`, so the
 * two sides agree by construction. Filtering on a hard-coded session id
 * here would be a TEST artifact, not a production fact — the identity
 * finding is asserted separately (`C4-W0-E`).
 */
function unresolvedContainment(bcb: BackgroundNotifyCoordinator, jobIds: readonly string[]): string[] {
	return jobIds.filter((jobId) => bcb.terminalDispositionFor(jobId)?.kind === "containment_failed")
}

/** Publish the terminal reason through the REAL controller projection method. */
async function publishTerminalState(harness: WitnessHarness, jobId: string, terminalState: string): Promise<void> {
	await (
		SdkController.prototype as unknown as {
			updateBackgroundCommandState: (
				running: boolean,
				jobId: string,
				state: string,
				taskId: string | undefined,
				ownerSessionId: string | undefined,
			) => Promise<void>
		}
	).updateBackgroundCommandState.call(harness.controller as never, false, jobId, terminalState, undefined, SESSION)
}

/** Start one REAL job, admit its observation obligation, and await terminality. */
async function startAndSettle(harness: WitnessHarness, command: string): Promise<{ jobId: string; terminalState: string }> {
	const started = await harness.manager.start(
		{
			command,
			cwd: process.cwd(),
			waitBudgetMs: 100,
			executionDeadlineMs: 5_000,
		},
		// PRODUCTION launch context: this is what stamps the job's
		// launch-time owner identity (`CommandJob.ownerSessionId`), which
		// the containment disposition must conserve.
		{ sessionId: SESSION, agentId: "vtk05c4-agent", iteration: 1 } as never,
	)
	admitObservation(harness, started.jobId)
	const { jobId, terminalState } = await started.terminalPromise
	await publishTerminalState(harness, jobId, terminalState)
	return { jobId, terminalState }
}

describe("VTK-05-C4 W0 — real producer, routing and coordinator conservation", () => {
	/**
	 * ESTABLISHED PRODUCTION FACT (GREEN, executed).
	 *
	 * A REAL `CommandJobManager` whose synchronous finalize probe reports
	 * a non-`gone` postcondition produces `containment_failed`, and the
	 * EXACT production routing callee
	 * (`recordTerminalReceiptFromLifecycle`, SdkController.ts:8531)
	 * retains the job-specific containment requirement in the coordinator.
	 *
	 * The coordinator's containment authority (C) survives an explicitly
	 * settled observation (O). This is the I02 discriminator at the
	 * coordinator seam.
	 */
	it("C4-W0-C: observation settlement does NOT resolve real containment (I02 discriminator)", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const { jobId, terminalState } = await startAndSettle(harness, "echo vtk05c4-c")
		expect(terminalState).toBe("containment_failed")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		harness.bcb.consumeNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })

		// OBSERVATION_SETTLED
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// CONTAINMENT_UNRESOLVED — the mandatory requirement survives.
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		await harness.manager.dispose("vtk05c4_test_dispose")
	}, 20_000)

	/**
	 * ESTABLISHED PRODUCTION FACT (GREEN, executed).
	 *
	 * A REAL bounded reconciliation schedule that NEVER proves `gone`
	 * must not produce an authoritative reconciliation event, and must
	 * leave the requirement blocking (fail closed). This is the negative
	 * control for "a terminal-looking snapshot is not authoritative
	 * recovery".
	 */
	it("C4-W0-D: a recovery that never proves `gone` leaves the requirement blocking", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-d")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		// No `command_job_containment_reconciled` may ever be produced.
		await new Promise((r) => setTimeout(r, 60))
		expect(harness.events.some((e) => e.event === "command_job_containment_reconciled")).toBe(false)
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		await harness.manager.dispose("vtk05c4_test_dispose")
	}, 20_000)

	/**
	 * ESTABLISHED PRODUCTION FACT (GREEN, executed) — IDENTITY
	 * CONSERVATION at the retention seam.
	 *
	 * The retention seam stores EXACTLY the owner identity the producer
	 * carried. It neither fabricates an owner nor substitutes the
	 * currently active session. This is the observable part of the W1.1
	 * identity contract: retention and recovery use the SAME expression
	 * (`event.ownerSessionId ?? ""`), so the requirement stays matchable
	 * without introducing a new identity field.
	 */
	it("C4-W0-E: the retention seam conserves exactly the producer's owner identity", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-e")
		const containmentEvent = await waitForEvent(
			harness,
			(e) => e.event === "command_job_containment_failed" && e.jobId === jobId,
		)
		const carriedOwner = (containmentEvent as { ownerSessionId?: string }).ownerSessionId
		expect(harness.bcb.terminalDispositionFor(jobId)?.sessionId).toBe(carriedOwner ?? "")
		// The ORIGINAL owned PGID is conserved for the recovery comparison.
		expect((containmentEvent as { pgid?: number }).pgid).toBe(PGID)
		expect(harness.bcb.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		await harness.manager.dispose("vtk05c4_test_dispose")
	}, 20_000)
})
