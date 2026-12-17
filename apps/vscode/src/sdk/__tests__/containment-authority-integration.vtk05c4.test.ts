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

import { execFileSync } from "node:child_process"
import { existsSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { type CoreSessionEvent } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { type CommandJobLifecycleEvent, CommandJobManager, type TerminalPostcondition } from "../command-job-manager"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { Controller as SdkController } from "../SdkController"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const SESSION = "session-vtk05c4"
const TASK = "task-vtk05c4"
const PGID = 4242

/**
 * ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — ORDINARY DEVELOPMENT versus EXPLICIT
 * FORMAL QUALIFICATION.
 *
 * ORDINARY DEVELOPMENT (`VTK_QUALIFICATION` unset): Dafny is optional. The
 * formal toolchain is deliberately NOT a prerequisite for building or releasing
 * ClineMM, so the executed-correspondence block SKIPS explicitly when the
 * toolchain is absent.
 *
 * EXPLICIT FORMAL QUALIFICATION (`VTK_QUALIFICATION=1`, set by the incumbent
 * gate at `tools/formal-verification/gate/vtk-qualify.ts`): every missing
 * prerequisite is a FAILURE. A missing toolchain, a reference compilation
 * failure, an execution failure or a timeout is asserted against — never
 * skipped — and the observed case stream is emitted for the gate to compare.
 */
const QUALIFICATION_MODE = process.env.VTK_QUALIFICATION === "1"
const CORRESPONDENCE_OUT = process.env.VTK_CORRESPONDENCE_OUT

/**
 * Emit the OBSERVED correspondence stream (`inputs|outputs` per case) for the
 * qualification gate. It is written BEFORE any assertion, so a genuine
 * production defect is visible to the gate as a MISMATCH rather than as an
 * unexecuted differential.
 */
function emitObservedCorrespondence(rows: ReadonlyArray<{ key: string; outputs: string }>): void {
	if (!CORRESPONDENCE_OUT) return
	writeFileSync(CORRESPONDENCE_OUT, `${rows.map((r) => `${r.key}|${r.outputs}`).join("\n")}\n`, "utf8")
}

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

/**
 * The sentinel for "this supervisor exposed NO numeric process group".
 *
 * A DEFAULT PARAMETER of `undefined` would be replaced by the default value, so
 * absence is modelled explicitly rather than by passing `undefined`.
 */
const PGID_ABSENT = "absent" as const

/** The in-process supervisor stand-in (the real `SupervisableShellProcess` shape). */
function standInSupervisor(pgid: number | typeof PGID_ABSENT = PGID): (config: { command: string }) => unknown {
	return (config: { command: string }) => {
		let resolveExit: (r: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
		const exit = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((r) => {
			resolveExit = r
		})
		queueMicrotask(() => resolveExit({ exitCode: 0, signal: null }))
		const emptySnapshot = () => ({ text: "", totalChars: 0, dropped: false })
		return {
			pid: 9999,
			// ACT-CLINEMM-VTK-05-C4-C3 — `undefined` models a supervisor that
			// exposed NO numeric process group, which is the PRODUCER contract for
			// the `pgid_unset` containment verdict (`readPgidFromSupervisor`).
			pgid: pgid === PGID_ABSENT ? undefined : pgid,
			exit,
			killTree: async () => {},
			terminateTree: async () => ({ treeTerminated: true, escalated: false, epermDetected: false }),
			stdoutSnapshot: emptySnapshot,
			stderrSnapshot: emptySnapshot,
			command: config.command,
		}
	}
}

type ProbeResult = { postcondition: TerminalPostcondition; osErrorCode: string | null }

/**
 * A probe whose POST-`finalize()` verdicts stay `alive` until `arm()` is
 * called. This is the explicit ordering control for the positive witness:
 * the recovery verdict is only observable `gone` once the test has
 * captured the pre-recovery retained state, so "before" and "after" are
 * sequenced by the test rather than by a sleep.
 */
function gatedProbe(): { probe: (pgid: number) => ProbeResult; arm: () => void; calls: () => number } {
	let call = 0
	let armed = false
	return {
		probe: () => {
			call += 1
			const verdict: TerminalPostcondition = call === 1 ? "alive" : armed ? "gone" : "alive"
			return { postcondition: verdict, osErrorCode: verdict === "gone" ? "ESRCH" : null }
		},
		arm: () => {
			armed = true
		},
		calls: () => call,
	}
}

type ResolveInput = {
	jobId: string
	sessionId: string
	taskId: string | undefined
	pgid?: number
}
type ResolveResult = ReturnType<BackgroundNotifyCoordinator["resolveContainmentRequirement"]>

/**
 * SCOPED CALL-THROUGH spy. It shadows the instance method, records the
 * exact arguments and the exact returned value, and delegates to the REAL
 * production implementation. Production behavior is never replaced and no
 * permanent instrumentation is added.
 */
function spyResolveContainment(bcb: BackgroundNotifyCoordinator): {
	readonly calls: Array<{ input: ResolveInput; result: ResolveResult }>
} {
	const calls: Array<{ input: ResolveInput; result: ResolveResult }> = []
	const original = bcb.resolveContainmentRequirement.bind(bcb)
	bcb.resolveContainmentRequirement = ((input: ResolveInput) => {
		const result = original(input)
		calls.push({ input: { ...input }, result })
		return result
	}) as BackgroundNotifyCoordinator["resolveContainmentRequirement"]
	return { calls }
}

interface HarnessOverrides {
	readonly probe?: (pgid: number) => ProbeResult
	readonly policy?: { readonly maxAttempts: number; readonly horizonMs: number; readonly intervalMs: number }
	/**
	 * ACT-CLINEMM-VTK-05-C4-C3 — the SUPERVISOR FACTORY. The default stand-in
	 * exposes a numeric process group; the `pgid_unset` witness needs a producer
	 * that exposes NONE, so the REAL manager's `pgid_unset` contract can be
	 * exercised instead of a hand-built consumer label.
	 */
	readonly spawn?: (config: { command: string }) => unknown
}

interface WitnessHarness {
	readonly bcb: BackgroundNotifyCoordinator
	readonly controller: ControllerStub
	readonly events: CommandJobLifecycleEvent[]
	readonly manager: CommandJobManager
}

function makeHarness(script: ProbeScript, overrides?: HarnessOverrides): WitnessHarness {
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
			// EXACT production ordering (SdkController.handleCommandJobLifecycle):
			// the receipt seam consults the containment authority and RETURNS
			// its verdict; the publication is gated on that SAME verdict.
			const receipt = recordTerminalReceiptFromLifecycle(bcb, event)
			if (event.event === "command_job_containment_reconciled") {
				publishReconciliation(controller, event, receipt)
			}
		},
		terminalPostconditionProbe: overrides?.probe ?? scriptedProbe(script),
		// Deterministic bounded reconciliation schedule: the tick is
		// awaited by EVENT IDENTITY below, never by a fixed sleep.
		containmentReconciliation: overrides?.policy ?? { maxAttempts: 4, horizonMs: 5_000, intervalMs: 5 },
		spawnFactory: (overrides?.spawn ?? standInSupervisor()) as never,
	})
	return { bcb, controller, events, manager }
}

/**
 * The REAL production `publishContainmentReconciliation` prototype method.
 *
 * VTK-05-C4 (W2.1): the production method is GATED on the containment
 * authority's verdict, so the verdict the receipt seam produced is passed
 * through exactly as `SdkController.handleCommandJobLifecycle` does.
 */
function publishReconciliation(
	controller: ControllerStub,
	event: Extract<CommandJobLifecycleEvent, { event: "command_job_containment_reconciled" }>,
	receipt: ReturnType<typeof recordTerminalReceiptFromLifecycle>,
): void {
	type Reconciler = { publishContainmentReconciliation: (e: typeof event, r: typeof receipt) => void }
	;(SdkController.prototype as unknown as Reconciler).publishContainmentReconciliation.call(controller, event, receipt)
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
	 * Bounded poll on the REAL controller projection (used only to await an
	 * already-issued asynchronous publication; it never drives behavior).
	 */
	async function waitForControllerState(
		harness: WitnessHarness,
		jobId: string,
		expected: string,
		timeoutMs = 2_000,
	): Promise<string | undefined> {
		const deadline = Date.now() + timeoutMs
		for (;;) {
			const actual = harness.controller.backgroundCommandJobStates[jobId]
			if (actual === expected) return actual
			if (Date.now() > deadline) return actual
			await new Promise((r) => setTimeout(r, 2))
		}
	}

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

	/**
	 * POSITIVE RECOVERY WITNESS — the transition the committed suite did not
	 * contain: `initial: "alive"`, `later: "gone"`.
	 *
	 *   1. the SYNCHRONOUS finalize probe reports `alive`, so the job
	 *      terminalizes `containment_failed` and the receipt consumer retains
	 *      a job-specific containment requirement (C unresolved);
	 *   2. a LATER bounded reconciliation tick probes the ORIGINAL owned PGID
	 *      fresh and reports `gone`;
	 *   3. `applyContainmentReconciliation` emits
	 *      `command_job_containment_reconciled`;
	 *   4. the REAL receipt consumer forwards it to
	 *      `resolveContainmentRequirement` with the launch-time owner identity
	 *      and the ORIGINAL owned PGID;
	 *   5. the requirement is RESOLVED and the retained disposition is gone;
	 *   6. no later disposition is recreated, and the outstanding OBSERVATION
	 *      obligation is NOT consumed by recovery.
	 *
	 * ORDERING CONTROL: the recovery verdict is armed only after the
	 * pre-recovery state has been captured, so "before" and "after" are
	 * sequenced by the test, not by a sleep.
	 */
	it("C4-W1-A: (alive -> gone) authoritative recovery resolves the retained containment requirement", async () => {
		const gate = gatedProbe()
		const harness = makeHarness(
			{ initial: "alive", later: "alive" },
			{ probe: gate.probe, policy: { maxAttempts: 200, horizonMs: 20_000, intervalMs: 10 } },
		)
		const resolveCalls = spyResolveContainment(harness.bcb)

		const { jobId, terminalState } = await startAndSettle(harness, "echo vtk05c4-w1a")

		// ---- 1. ACTUAL LAUNCH IDENTITY -------------------------------------
		const containmentEvent = await waitForEvent(
			harness,
			(e) => e.event === "command_job_containment_failed" && e.jobId === jobId,
		)
		const launchIdentity = {
			jobId: (containmentEvent as { jobId: string }).jobId,
			ownerSessionId: (containmentEvent as { ownerSessionId?: string }).ownerSessionId,
			ownerTaskId: (containmentEvent as { ownerTaskId?: string }).ownerTaskId,
			pgid: (containmentEvent as { pgid?: number }).pgid,
		}
		expect(terminalState).toBe("containment_failed")
		// PRODUCTION-DEFINITIONAL facts only: the event's own identity and the
		// ORIGINAL owned PGID. Whether the event CARRIES an owner identity is
		// itself an OBSERVATION (recorded in `launchIdentity`), never an
		// assumption — the retention seam records `event.ownerSessionId ?? ""`.
		expect(launchIdentity.jobId).toBe(jobId)
		expect(launchIdentity.pgid).toBe(PGID)

		// ---- 2. RETAINED DISPOSITION BEFORE RECOVERY -----------------------
		const beforeRecovery = harness.bcb.terminalDispositionFor(jobId)
		expect(beforeRecovery?.kind).toBe("containment_failed")
		const beforePgid = beforeRecovery?.kind === "containment_failed" ? beforeRecovery.pgid : undefined
		const beforeContainmentFailed =
			beforeRecovery?.kind === "containment_failed" ? beforeRecovery.containmentFailed : undefined
		expect(beforePgid).toBe(PGID)
		// Observation obligation (O) is OUTSTANDING and independent of C.
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		// The recovery authority has NOT been consulted yet.
		expect(resolveCalls.calls).toHaveLength(0)

		// ---- 3. ARM RECOVERY: the next tick probes the ORIGINAL PGID `gone` -
		gate.arm()
		const reconciled = await waitForEvent(
			harness,
			(e) => e.event === "command_job_containment_reconciled" && e.jobId === jobId,
		)
		const reconciledEvent = reconciled as Extract<CommandJobLifecycleEvent, { event: "command_job_containment_reconciled" }>
		expect(reconciledEvent.pgid).toBe(PGID)
		expect(reconciledEvent.reconciledState).toBe("exited")
		expect(reconciledEvent.containmentFailed).toBe(beforeContainmentFailed)
		expect(reconciledEvent.attempt).toBeGreaterThanOrEqual(1)

		// ---- 4. ACTUAL resolveContainmentRequirement ARGUMENTS + RESULT ----
		expect(resolveCalls.calls).toHaveLength(1)
		const resolution = resolveCalls.calls[0]
		// THE CONTRACT UNDER TEST: the later authoritative recovery must
		// retire the retained requirement it belongs to.
		expect(resolution.result).toEqual({ kind: "resolved", jobId })
		// The EXACT arguments the REAL receipt consumer passed: the launch-time
		// owner identity (now conserved end-to-end) and the ORIGINAL owned PGID.
		expect(resolution.input).toEqual({ jobId, sessionId: SESSION, taskId: undefined, pgid: PGID })

		// ---- 5. RETAINED DISPOSITION AFTER RECOVERY ------------------------
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
		expect(harness.bcb.diagnosticTerminalDispositionCount()).toBe(0)

		// The reconciliation reached the REAL controller projection path
		// (`publishContainmentReconciliation` -> `updateBackgroundCommandState`)
		// and the job is latched against a stale `containment_failed` overwrite.
		expect(harness.controller.reconciledBackgroundCommandJobs.has(jobId)).toBe(true)
		expect(await waitForControllerState(harness, jobId, "exited")).toBe("exited")

		// The OBSERVATION obligation is NOT consumed by containment recovery.
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// ---- 6. NO SUBSEQUENT DISPOSITION RECREATION -----------------------
		const containmentEventsAfterRecovery = harness.events.filter(
			(e) => e.event === "command_job_containment_failed" && e.jobId === jobId,
		).length
		// Several further ticks would run if a pending entry still existed.
		await new Promise((r) => setTimeout(r, 80))
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
		expect(harness.bcb.diagnosticTerminalDispositionCount()).toBe(0)
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(harness.events.filter((e) => e.event === "command_job_containment_failed" && e.jobId === jobId).length).toBe(
			containmentEventsAfterRecovery,
		)
		// Idempotence: exactly one reconciliation, one resolution attempt, and
		// no resurrected requirement.
		expect(harness.events.filter((e) => e.event === "command_job_containment_reconciled" && e.jobId === jobId).length).toBe(1)
		expect(resolveCalls.calls).toHaveLength(1)

		await harness.manager.dispose("vtk05c4_test_dispose")
	}, 30_000)
})

/**
 * ACTUAL COMPLETION AUTHORITY — the real `SdkSessionEventCoordinator`
 * whose `reevaluateDeferredCompletionBarrier()` owns the deferred
 * completion commit.
 *
 * EVERY provider the barrier consults is wired to a REAL production
 * authority: the completion/containment projection maps are the ones the
 * real `SdkController.prototype.updateBackgroundCommandState` /
 * `publishContainmentReconciliation` write, and the observation/contaime
 * providers are the real `BackgroundNotifyCoordinator` accessors.
 *
 * The completion callback is the real production seam: the commit is
 * observed through `setTurnPhase("completed", …)`. It is NOT a no-op and it
 * is NOT a copied predicate — the production barrier decides, and this
 * harness only records that the production decision fired.
 *
 * HONEST LIMITATION: the marker is registered through the production
 * `submit_and_exit` path (`handleSessionEvent`, reason `completed`) while the
 * job is still RUNNING, exactly as the incumbent BCB01-C4 harness does.
 * `settleOwnedTerminalObservations` is wired to a no-settlement provider, so
 * the held-obligation branch of the barrier remains the discriminating gate
 * (host-owned settlement is out of scope for this matrix).
 */
interface CompletionHarness {
	readonly bcb: BackgroundNotifyCoordinator
	readonly controller: ControllerStub
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly runningJobs: Set<string>
	readonly completionCommits: () => number
}

function makeCompletionHarness(): CompletionHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	let now = 0
	const bcb = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => {
			now += 1
			return now
		},
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const controller = makeControllerStub(bcb)
	const runningJobs = new Set<string>()
	let completionCommits = 0
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION,
				sdkHost: { send: () => Promise.resolve() },
				unsubscribe: () => {},
				startResult: { sessionId: SESSION },
				isRunning: false,
			}),
			setRunning: () => {},
		},
		messages: { appendAndEmit: () => {} },
		taskHistory: { updateTaskUsage: () => {} },
		getTask: () => ({ taskId: TASK }) as never,
		postStateToWebview: () => Promise.resolve(),
		setTurnPhase: ((phase: string) => {
			if (phase === "completed") completionCommits += 1
			tracker.setWithWriter(phase as never, undefined, { writerId: "vtk05c4" as never })
		}) as never,
		pendingPromptsController: {
			enqueue: () => ({ id: "vtk05c4-prompt" }),
			getPendingPromptCountRead: () => ({ available: true as const, count: 0 }),
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		},
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => runningJobs.size > 0,
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			ownerSessionId === SESSION ? bcb.unconsumedTerminalCountForOwner(SESSION, TASK) : 0,
		getUnconsumedOwnedTerminalJobIds: (sessionId: string, taskId: string | undefined) =>
			sessionId === SESSION ? bcb.unconsumedOwnedTerminalJobIdsForOwner(SESSION, taskId) : [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		getBackgroundCommandJobStates: () => controller.backgroundCommandJobStates,
		getBackgroundCommandJobOwners: () => controller.backgroundCommandJobOwners,
		settleOwnedTerminalObservations: () => [],
		liveTools: () => ["command_status", "submit_and_exit"],
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: () => Promise.resolve({ kind: "no_held_job_ids" as const }),
	} as unknown as SdkSessionEventCoordinatorOptions)
	return { bcb, controller, coordinator, translatorState, runningJobs, completionCommits: () => completionCommits }
}

/** The production `submit_and_exit` done event (registers the deferred marker). */
async function emitSubmitAndExit(h: CompletionHarness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	const doneEvent = {
		type: "agent_event",
		payload: {
			sessionId: SESSION,
			event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
		},
	} as CoreSessionEvent
	await h.coordinator.handleSessionEvent(doneEvent)
}

/** The REAL controller projection write for a terminal job reason. */
async function publishJobState(h: CompletionHarness, jobId: string, state: string): Promise<void> {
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
	).updateBackgroundCommandState.call(h.controller as never, false, jobId, state, undefined, SESSION)
}

/**
 * Drive the job through the REAL terminalization seams:
 * observation admission, the receipt consumer, and the controller projection.
 */
async function terminalizeJob(
	h: CompletionHarness,
	jobId: string,
	opts: { readonly containmentFailed: boolean; readonly observationSettled: boolean },
): Promise<void> {
	h.bcb.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	if (opts.containmentFailed) {
		recordTerminalReceiptFromLifecycle(h.bcb, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: PGID,
		})
		await publishJobState(h, jobId, "containment_failed")
	} else {
		recordTerminalReceiptFromLifecycle(h.bcb, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "exited",
			exitCode: 0,
			signal: null,
		})
		await publishJobState(h, jobId, "exited")
	}
	if (opts.observationSettled) {
		h.bcb.consumeNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	}
}

/**
 * The LATER authoritative recovery, driven through BOTH real seams: the
 * receipt consumer (which calls `resolveContainmentRequirement`) and the
 * controller publication (which rewrites the projection).
 *
 * ONE PAYLOAD, TWO SEAMS (VTK-05-C4-C3). The recovery fields the two seams
 * compare are taken from the SAME event object, so a discrepancy between the
 * receipt's verdict and the publication's decision can only come from
 * production, never from two independently written literals in this harness.
 */
const RECOVERY_COORDINATES = {
	event: "command_job_containment_reconciled" as const,
	containmentFailed: "substrate_alive" as const,
	jobState: "exited" as const,
}

async function recoverContainment(
	h: CompletionHarness,
	jobId: string,
	recovery: { readonly ownerSessionId?: string; readonly pgid?: number } = { ownerSessionId: SESSION, pgid: PGID },
): Promise<void> {
	const event = {
		...RECOVERY_COORDINATES,
		jobId,
		ownerSessionId: recovery.ownerSessionId,
		ownerTaskId: undefined,
		...(recovery.pgid === undefined ? {} : { pgid: recovery.pgid }),
	}
	const receipt = recordTerminalReceiptFromLifecycle(h.bcb, event)
	publishReconciliation(
		h.controller,
		{
			event: event.event,
			jobId: event.jobId,
			ownerSessionId: event.ownerSessionId,
			pgid: recovery.pgid === undefined ? PGID : recovery.pgid,
			reconciledState: "exited",
			containmentFailed: event.containmentFailed,
			osErrorCode: "ESRCH",
			attempt: 1,
			jobState: event.jobState,
			tsMs: Date.now(),
			activeCommandJobs: 0,
		},
		receipt,
	)
}

/**
 * I01–I04 — the ACTUAL completion authority.
 *
 * Containment (unresolved / resolved) × Observation (outstanding / settled)
 * driven through `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier`.
 * The completion commit is observed on the REAL `setTurnPhase("completed", …)`
 * seam. No copied predicate: the production barrier decides.
 */
describe("VTK-05-C4 W2 — ACTUAL completion authority matrix (I01–I04)", () => {
	const JOB = "job-vtk05c4-matrix"

	async function runArm(opts: { readonly containmentResolved: boolean; readonly observationSettled: boolean }) {
		const h = makeCompletionHarness()
		// The job is RUNNING at submit time: the production C10 path holds the
		// completion instead of committing it.
		h.runningJobs.add(JOB)
		await emitSubmitAndExit(h)
		h.runningJobs.delete(JOB)
		expect(h.completionCommits()).toBe(0)

		await terminalizeJob(h, JOB, { containmentFailed: true, observationSettled: opts.observationSettled })
		if (opts.containmentResolved) {
			await recoverContainment(h, JOB)
			for (let i = 0; i < 100 && h.controller.backgroundCommandJobStates[JOB] !== "exited"; i += 1) {
				await new Promise((r) => setTimeout(r, 2))
			}
			expect(h.controller.backgroundCommandJobStates[JOB]).toBe("exited")
			expect(h.bcb.terminalDispositionFor(JOB)).toBeUndefined()
		}

		await h.coordinator.reevaluateDeferredCompletionBarrier()
		return h
	}

	it("I01 — unresolved containment + outstanding observation → BLOCKED", async () => {
		const h = await runArm({ containmentResolved: false, observationSettled: false })
		expect(h.controller.backgroundCommandJobStates[JOB]).toBe("containment_failed")
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		// The production deferred marker is still held.
		expect(h.coordinator.isDeferredCompletionBarrierOutstandingForTesting()).toBe(true)
		expect(h.completionCommits()).toBe(0)
	})

	it("I02 — unresolved containment + settled observation → BLOCKED", async () => {
		const h = await runArm({ containmentResolved: false, observationSettled: true })
		expect(h.controller.backgroundCommandJobStates[JOB]).toBe("containment_failed")
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// Observation settlement alone does not release unproven containment.
		expect(h.coordinator.isDeferredCompletionBarrierOutstandingForTesting()).toBe(true)
		expect(h.completionCommits()).toBe(0)
	})

	it("I03 — resolved containment + outstanding observation → BLOCKED", async () => {
		const h = await runArm({ containmentResolved: true, observationSettled: false })
		expect(h.controller.backgroundCommandJobStates[JOB]).toBe("exited")
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(h.completionCommits()).toBe(0)
	})

	it("I04 — resolved containment + settled observation → ELIGIBLE", async () => {
		const h = await runArm({ containmentResolved: true, observationSettled: true })
		expect(h.controller.backgroundCommandJobStates[JOB]).toBe("exited")
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		expect(h.bcb.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])
		// The production barrier committed the held completion exactly once.
		expect(h.completionCommits()).toBe(1)
	})
})

/**
 * STEP 4 — REQUIRED RECOVERY IDENTITY CONTROLS.
 *
 * The authoritative recovery is the ONLY authority that retires a
 * containment requirement, so a FOREIGN or STALE recovery must be
 * NON-MUTATING, and a repeated matching recovery must be idempotent.
 * These are the adversarial counterparts of C4-W1-A.
 */
describe("VTK-05-C4 W3 — required recovery identity controls", () => {
	it("C4-W3-A: a FOREIGN session's recovery cannot release this owner's requirement", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3a")
		// Stop the bounded reconciliation so the state is isolated.
		await harness.manager.dispose("vtk05c4_test_dispose")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: "session-vtk05c4-foreign",
			ownerTaskId: undefined,
			pgid: PGID,
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		// The foreign recovery was REFUSED by the ownership check.
		expect(resolveCalls.calls).toHaveLength(1)
		expect(resolveCalls.calls[0].result).toEqual({
			kind: "owner_mismatch",
			jobId,
			recordedSessionId: SESSION,
		})
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])
	})

	it("C4-W3-B: a STALE recovery for a reused job identity cannot release the requirement", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3b")
		await harness.manager.dispose("vtk05c4_test_dispose")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			// A DIFFERENT process group: the evidence does not belong to this job.
			pgid: PGID + 1,
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		expect(resolveCalls.calls[0].result).toEqual({
			kind: "stale_evidence",
			jobId,
			recordedPgid: PGID,
			evidencePgid: PGID + 1,
		})
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])
	})

	it("C4-W3-C: a matching recovery is idempotent and does not resurrect the requirement", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3c")
		await harness.manager.dispose("vtk05c4_test_dispose")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		const recovery = {
			event: "command_job_containment_reconciled" as const,
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			pgid: PGID,
			containmentFailed: "substrate_alive" as const,
			jobState: "exited" as const,
		}
		recordTerminalReceiptFromLifecycle(harness.bcb, recovery)
		expect(resolveCalls.calls[0].result).toEqual({ kind: "resolved", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()

		// A REPEATED matching recovery finds nothing to retire.
		recordTerminalReceiptFromLifecycle(harness.bcb, recovery)
		expect(resolveCalls.calls).toHaveLength(2)
		expect(resolveCalls.calls[1].result).toEqual({ kind: "no_matching_requirement", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
		expect(harness.bcb.diagnosticTerminalDispositionCount()).toBe(0)
		// Recovery never consumes the outstanding OBSERVATION obligation.
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	/**
	 * SAME-SESSION CONFLICTING TASK IDENTITY.
	 *
	 * The session identity MATCHES, so the recovery is not foreign — but it
	 * claims a different task. The manager's `command_job_containment_failed`
	 * event carries no `ownerTaskId`, so the retained disposition records NO
	 * task identity; a recovery that names one CONFLICTS with the recorded
	 * (absent) identity and must be refused rather than widening the match.
	 */
	it("C4-W3-D: a same-session CONFLICTING task identity cannot release the requirement", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3d")
		await harness.manager.dispose("vtk05c4_test_dispose")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		// FACT: the producer carries no task identity on this event, so the
		// retained requirement has none either.
		const disposition = harness.bcb.terminalDispositionFor(jobId)
		expect(disposition?.kind).toBe("containment_failed")
		expect(disposition?.kind === "containment_failed" ? disposition.taskId : "unset").toBeUndefined()

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: "task-vtk05c4-conflicting",
			pgid: PGID,
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		expect(resolveCalls.calls).toHaveLength(1)
		expect(resolveCalls.calls[0].result).toEqual({ kind: "owner_mismatch", jobId, recordedSessionId: SESSION })
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	/**
	 * MISSING REQUIRED PGID EVIDENCE (W3.1 — the repaired fail-open).
	 *
	 * The retained requirement names the ORIGINAL owned PGID. A recovery that
	 * names NO process group cannot be the proof that THAT group is `gone`,
	 * so it must not retire the requirement. Before this repair the check was
	 * two-sided (`both carry` → compare), so absent evidence resolved the
	 * requirement: containment safety depended on evidence identifying none.
	 */
	it("C4-W3-E: recovery evidence naming NO PGID cannot retire a PGID-identified requirement", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3e")
		await harness.manager.dispose("vtk05c4_test_dispose")

		const before = harness.bcb.terminalDispositionFor(jobId)
		expect(before?.kind).toBe("containment_failed")
		expect(before?.kind === "containment_failed" ? before.pgid : undefined).toBe(PGID)

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			// NO `pgid`: the evidence identifies no process group.
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		expect(resolveCalls.calls).toHaveLength(1)
		expect(resolveCalls.calls[0].result).toEqual({ kind: "insufficient_evidence", jobId, recordedPgid: PGID })
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])
		// Recovery still never consumes the observation obligation.
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	/**
	 * MISSING TASK EVIDENCE IS TRUSTED-EQUIVALENT.
	 *
	 * The production recovery event carries the launch-time SESSION identity
	 * and the ORIGINAL owned PGID; it carries no task identity. A recovery
	 * therefore matches on the identity BOTH sides actually record —
	 * requiring a task identity would be an INVENTED requirement that makes
	 * every real recovery unmatchable.
	 */
	it("C4-W3-F: absent task evidence is trusted-equivalent when session and PGID match", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId } = await startAndSettle(harness, "echo vtk05c4-w3f")
		await harness.manager.dispose("vtk05c4_test_dispose")

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			pgid: PGID,
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		expect(resolveCalls.calls[0].result).toEqual({ kind: "resolved", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
		// Recovery is NOT observation settlement.
		expect(harness.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	/**
	 * MISSING PGID EVIDENCE WHERE NO PGID WAS RECORDED.
	 *
	 * The repaired check is ONE-SIDED: a `pgid_unset` containment failure
	 * records no owned PGID, so there is no process identity to conserve and
	 * the recovery must still retire the requirement. This is the control
	 * that keeps the fail-closed repair from becoming a liveness defect.
	 */
	it("C4-W3-G: a requirement that recorded NO PGID stays resolvable (one-sided conservation)", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const jobId = "job-vtk05c4-pgid-unset"
		// The PRODUCTION receipt seam, driven with the `pgid_unset` verdict the
		// manager emits when the supervisor exposed no numeric PGID.
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			jobState: "containment_failed",
			containmentFailed: "pgid_unset",
		})
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_reconciled",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			pgid: PGID,
			containmentFailed: "substrate_alive",
			jobState: "exited",
		})

		expect(resolveCalls.calls[0].result).toEqual({ kind: "resolved", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
	})
})

/**
 * VTK-05-C4 W4 — A REFUSED RECOVERY MUST BE NON-PUBLISHING AND NON-COMPLETING.
 *
 * The receipt seam and the controller publication are the TWO callees of the
 * production `SdkController.handleCommandJobLifecycle`. W3 established that the
 * receipt seam refuses foreign / stale / insufficient recovery; these witnesses
 * drive the SAME refused event through BOTH seams and then evaluate the ACTUAL
 * completion authority (`reevaluateDeferredCompletionBarrier`).
 *
 * The observation obligation is SETTLED in every arm, so containment is the
 * ONLY remaining gate: if a refused recovery leaked into the projection, the
 * barrier would commit a completion the containment authority never authorised.
 */
describe("VTK-05-C4 W4 — rejected recovery is non-publishing and non-completing", () => {
	async function refusedArm(recovery: { readonly ownerSessionId?: string; readonly pgid: number }) {
		const h = makeCompletionHarness()
		const jobId = `job-vtk05c4-refused-${recovery.pgid}`
		h.runningJobs.add(jobId)
		await emitSubmitAndExit(h)
		h.runningJobs.delete(jobId)
		expect(h.completionCommits()).toBe(0)

		await terminalizeJob(h, jobId, { containmentFailed: true, observationSettled: true })
		expect(h.controller.backgroundCommandJobStates[jobId]).toBe("containment_failed")
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		expect(h.bcb.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		const event = {
			event: "command_job_containment_reconciled" as const,
			jobId,
			ownerSessionId: recovery.ownerSessionId,
			ownerTaskId: undefined,
			pgid: recovery.pgid,
			containmentFailed: "substrate_alive" as const,
			jobState: "exited" as const,
		}
		// SEAM 1 — the receipt consumer (the ONLY containment authority).
		const receipt = recordTerminalReceiptFromLifecycle(h.bcb, event)
		// SEAM 2 — the controller publication, gated on that same verdict.
		publishReconciliation(
			h.controller,
			{
				event: "command_job_containment_reconciled",
				jobId,
				ownerSessionId: recovery.ownerSessionId,
				pgid: recovery.pgid,
				reconciledState: "exited",
				containmentFailed: "substrate_alive",
				osErrorCode: "ESRCH",
				attempt: 1,
				jobState: "exited",
				tsMs: Date.now(),
				activeCommandJobs: 0,
			},
			receipt,
		)
		// PROJECTION CONSERVATION: no rewrite, no reconciliation latch.
		expect(h.controller.backgroundCommandJobStates[jobId]).toBe("containment_failed")
		expect(h.controller.reconciledBackgroundCommandJobs.has(jobId)).toBe(false)
		// The requirement is retained.
		expect(h.bcb.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")

		// ACTUAL completion evaluation.
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		expect(h.completionCommits()).toBe(0)
		return { h, jobId, receipt }
	}

	it("C4-W4-A: a FOREIGN recovery is refused by BOTH seams and cannot complete", async () => {
		const { receipt } = await refusedArm({ ownerSessionId: "session-vtk05c4-foreign", pgid: PGID })
		expect(receipt).toEqual({
			kind: "ignored",
			containmentResolution: { kind: "owner_mismatch", jobId: expect.any(String), recordedSessionId: SESSION },
		})
	})

	it("C4-W4-B: a STALE recovery is refused by BOTH seams and cannot complete", async () => {
		const { receipt } = await refusedArm({ ownerSessionId: SESSION, pgid: PGID + 1 })
		expect(receipt).toEqual({
			kind: "ignored",
			containmentResolution: {
				kind: "stale_evidence",
				jobId: expect.any(String),
				recordedPgid: PGID,
				evidencePgid: PGID + 1,
			},
		})
	})
})

/**
 * VTK-05-C4 W5 — THE EXECUTED PRODUCTION CORRESPONDENCE.
 *
 * ONE reference, ONE production decision procedure, ZERO handwritten
 * references:
 *
 *   REFERENCE   `tools/formal-verification/verification/harness_vtk05_correspondence.dfy`
 *               EXECUTED (not quoted) with the pinned Dafny toolchain. It runs
 *               the containment functions the VERIFIED contracts constrain
 *               (`ResolveContainment`, `SettleObservation`, `CompletionEligible`),
 *               so the executed reference IS the verified reference.
 *
 *   PRODUCTION  the REAL `BackgroundNotifyCoordinator` + the REAL
 *               `recordTerminalReceiptFromLifecycle` + the REAL
 *               `SdkController.prototype.publishContainmentReconciliation` +
 *               the REAL `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier`.
 *
 * CORRESPONDENCE DOMAIN (exactly, and nothing wider):
 *
 *   ONE job, whose observation obligation is admitted once, whose containment
 *   failure is retained once, whose observation is settled at most once, and
 *   which receives exactly ONE recovery claim. The domain is the Cartesian
 *   product
 *       pgid recording  ∈ { recorded(4242), absent (pgid_unset) }
 *     × recovery evidence ∈ { names no pgid, pgid 4242, pgid 4243 }
 *     × observation settlement ∈ { outstanding, settled }
 *   = 12 cases, whose OBSERVED outputs are
 *       containment state, observation state, recovery verdict,
 *       completion decision, retirement cardinality.
 *
 * The four I01–I04 completion-matrix rows are the `recorded`/`4242` column
 * (resolved/unresolved × settled/outstanding) plus the refusal rows.
 *
 * NOT CLAIMED: any trace longer than one recovery claim, multiple jobs,
 * interleavings, wake/delivery behaviour (the parent VTK-05 model's domain), or
 * a V3-level correspondence claim.
 *
 * ENVIRONMENT: the pinned formal-verification toolchain is NOT a prerequisite
 * for building or running ClineMM, so this block is skipped when `dafny` is
 * absent. The skip is explicit, never a silent pass — the acceptance evidence
 * for this ACT is the executed run recorded against the exact subject.
 */
/**
 * VTK-05-C4-C2/C3 — THE CONTAINMENT COMPOSITION BOUNDARY.
 *
 * The committed matrix (I01–I04) and the correspondence domain each contain ONE
 * job. The boundary this block closes is the COMPOSITION one: a REAL owner with
 * TWO independent containment requirements, driven through the REAL receipt
 * seam, the REAL controller publication and the REAL deferred-completion
 * barrier. Every read is production state; no local predicate is copied.
 */
describe("VTK-05-C4 C2 — containment composition over two independent jobs", () => {
	const JOB_A = "job-vtk05c4-compose-a"
	const JOB_B = "job-vtk05c4-compose-b"

	async function waitForProjection(h: CompletionHarness, jobId: string, expected: string): Promise<string | undefined> {
		const deadline = Date.now() + 2_000
		for (;;) {
			const actual = h.controller.backgroundCommandJobStates[jobId]
			if (actual === expected) return actual
			if (Date.now() > deadline) return actual
			await new Promise((r) => setTimeout(r, 2))
		}
	}

	/**
	 * BOTH jobs are held by the deferred completion marker, terminalize as
	 * `containment_failed`, and have their OBSERVATION settled — so containment is
	 * the ONLY remaining gate for EITHER of them.
	 */
	async function twoJobArm(recover: "none" | "a" | "both"): Promise<CompletionHarness> {
		const h = makeCompletionHarness()
		h.runningJobs.add(JOB_A)
		h.runningJobs.add(JOB_B)
		await emitSubmitAndExit(h)
		h.runningJobs.delete(JOB_A)
		h.runningJobs.delete(JOB_B)
		expect(h.completionCommits()).toBe(0)
		await terminalizeJob(h, JOB_A, { containmentFailed: true, observationSettled: true })
		await terminalizeJob(h, JOB_B, { containmentFailed: true, observationSettled: true })
		expect(h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		expect(h.bcb.terminalDispositionFor(JOB_A)?.kind).toBe("containment_failed")
		expect(h.bcb.terminalDispositionFor(JOB_B)?.kind).toBe("containment_failed")
		if (recover === "a" || recover === "both") await recoverContainment(h, JOB_A)
		if (recover === "both") await recoverContainment(h, JOB_B)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		return h
	}

	it("C4-C2-A: recovering ONE of two unresolved requirements cannot permit completion", async () => {
		const h = await twoJobArm("a")
		// The recovered job is retired AND republished...
		expect(h.bcb.terminalDispositionFor(JOB_A)).toBeUndefined()
		expect(await waitForProjection(h, JOB_A, "exited")).toBe("exited")
		// ...while the SECOND job keeps ITS OWN unresolved requirement, so the
		// production barrier must not commit the held completion.
		expect(h.bcb.terminalDispositionFor(JOB_B)?.kind).toBe("containment_failed")
		expect(h.controller.backgroundCommandJobStates[JOB_B]).toBe("containment_failed")
		expect(h.controller.reconciledBackgroundCommandJobs.has(JOB_B)).toBe(false)
		expect(h.completionCommits()).toBe(0)
	})

	it("C4-C2-B: recovering BOTH after observation settlement permits legitimate completion", async () => {
		const h = await twoJobArm("both")
		expect(h.bcb.terminalDispositionFor(JOB_A)).toBeUndefined()
		expect(h.bcb.terminalDispositionFor(JOB_B)).toBeUndefined()
		expect(await waitForProjection(h, JOB_A, "exited")).toBe("exited")
		expect(await waitForProjection(h, JOB_B, "exited")).toBe("exited")
		// EXACT completed-phase commitment cardinality: the production barrier
		// commits the held completion ONCE — not zero times, and not once per job.
		expect(h.completionCommits()).toBe(1)
	})
})

/**
 * VTK-05-C4-C3 — THE ACTUAL PRODUCER CONTRACTS.
 *
 * These two witnesses close the gaps the committed suite could only approximate:
 * the `pgid_unset` verdict is produced by the REAL manager (a supervisor that
 * exposes no numeric process group), not injected as a label into the consumer;
 * and the TASK-ownership case is exercised where the retained requirement
 * genuinely carries a task identity.
 */
describe("VTK-05-C4 C3 — producer contracts for pgid_unset and task ownership", () => {
	it("C4-C3-A: the REAL producer's `pgid_unset` retains a requirement with no recorded PGID", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" }, { spawn: standInSupervisor(PGID_ABSENT) })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const { jobId, terminalState } = await startAndSettle(harness, "echo vtk05c4-pgid-unset")
		expect(terminalState).toBe("containment_failed")

		// THE PRODUCER CONTRACT: no numeric process group was resolvable, so the
		// verdict is `pgid_unset` and the event carries NO `pgid` at all.
		const event = await waitForEvent(harness, (e) => e.event === "command_job_containment_failed" && e.jobId === jobId)
		expect((event as { containmentFailed?: string }).containmentFailed).toBe("pgid_unset")
		expect((event as { pgid?: number }).pgid).toBeUndefined()

		// The requirement EXISTS and BLOCKS; only the process identity is absent.
		const disposition = harness.bcb.terminalDispositionFor(jobId)
		expect(disposition?.kind).toBe("containment_failed")
		expect(disposition?.kind === "containment_failed" ? disposition.containmentFailed : undefined).toBe("pgid_unset")
		expect(disposition?.kind === "containment_failed" ? disposition.pgid : "recorded").toBeUndefined()
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		// `pgid_unset` is NOT reconcilable: the manager registers NO bounded
		// reconciliation for a malformed process identity, so the producer never
		// emits an authoritative recovery for this job.
		await new Promise((r) => setTimeout(r, 60))
		expect(harness.events.some((e) => e.event === "command_job_containment_reconciled")).toBe(false)
		await harness.manager.dispose("vtk05c4_test_dispose")
		expect(unresolvedContainment(harness.bcb, [jobId])).toEqual([jobId])

		// ONE-SIDED CONSERVATION: with no recorded identity to conserve, the
		// PRODUCTION authority still retires the requirement. The recovery CLAIM is
		// this test's (the producer never makes one); the AUTHORITY is production's.
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			...RECOVERY_COORDINATES,
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			pgid: PGID,
		})
		expect(resolveCalls.calls).toHaveLength(1)
		expect(resolveCalls.calls[0]!.result).toEqual({ kind: "resolved", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()
	})

	it("C4-C3-B: a task-owned requirement resolves on the real recovery contract and refuses a conflict", async () => {
		const harness = makeHarness({ initial: "alive", later: "alive" })
		const resolveCalls = spyResolveContainment(harness.bcb)
		const jobId = "job-vtk05c4-task-owned"

		// RETENTION WITH TASK OWNERSHIP, through the production receipt seam (the
		// terminal events the host records carry `ownerTaskId`).
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: PGID,
		})
		const owned = harness.bcb.terminalDispositionFor(jobId)
		expect(owned?.kind).toBe("containment_failed")
		// The retained requirement REALLY has task ownership.
		expect(owned?.kind === "containment_failed" ? owned.taskId : "unset").toBe(TASK)

		// MISSING TASK IDENTITY on the recovery, where the retained requirement HAS
		// task ownership. This is the ACTUAL producer contract: the manager's
		// `command_job_containment_reconciled` event carries the launch-time session
		// identity and the ORIGINAL owned PGID, and NO task identity. An absent task
		// is therefore TRUSTED-EQUIVALENT (not a conflict) — otherwise no real
		// recovery could ever retire a task-owned requirement.
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			...RECOVERY_COORDINATES,
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: undefined,
			pgid: PGID,
		})
		expect(resolveCalls.calls[0]!.result).toEqual({ kind: "resolved", jobId })
		expect(harness.bcb.terminalDispositionFor(jobId)).toBeUndefined()

		// A CONFLICTING task identity is still refused: the requirement is
		// re-retained with task ownership and a recovery naming a DIFFERENT task
		// cannot release it.
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: PGID,
		})
		recordTerminalReceiptFromLifecycle(harness.bcb, {
			...RECOVERY_COORDINATES,
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: "task-vtk05c4-conflicting",
			pgid: PGID,
		})
		expect(resolveCalls.calls[1]!.result).toEqual({ kind: "owner_mismatch", jobId, recordedSessionId: SESSION })
		expect(harness.bcb.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
	})
})

const DAFNY_HARNESS_RELATIVE = "tools/formal-verification/verification/harness_vtk05_correspondence.dfy"

function findRepoRoot(): string | undefined {
	let dir = process.cwd()
	for (let i = 0; i < 10; i += 1) {
		if (existsSync(join(dir, DAFNY_HARNESS_RELATIVE))) return dir
		const parent = dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	return undefined
}

function executedDafnyReference(): string[] | undefined {
	const root = findRepoRoot()
	if (!root) return undefined
	try {
		execFileSync("dafny", ["--version"], { stdio: "ignore", timeout: 60_000 })
		const out = execFileSync("dafny", ["run", "--no-verify", "--target:py", DAFNY_HARNESS_RELATIVE], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 240_000,
		})
		return out
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.includes("|"))
	} catch {
		return undefined
	}
}

const DAFNY_REFERENCE_LINES = executedDafnyReference()

/**
 * RUN ONE CORRESPONDENCE CASE THROUGH PRODUCTION and report the SAME five
 * observables the reference prints. No local re-implementation: every state
 * read and every decision is production's.
 *
 * TWO EVIDENCE CLASSES (VTK-05-C4-C3), kept distinct:
 *
 *   OBSERVED          containment state, observation state, the authority's
 *                     verdict and the ACTUAL completed-phase commit COUNT —
 *                     each read from production state.
 *   LOGICAL_DECISION  the retirement cardinality. It is DERIVED from the
 *                     authority's own verdict (`resolved` ⇒ exactly one
 *                     retirement effect), because the coordinator does not
 *                     expose a per-job retirement ledger. It is therefore a
 *                     logical-decision observation, NOT an independently
 *                     measured count, and it is never presented as one.
 */
async function productionCorrespondenceCase(
	recording: "recorded" | "absent",
	evidencePgid: number,
	settle: boolean,
): Promise<{ key: string; outputs: string; commitCount: number }> {
	const h = makeCompletionHarness()
	const jobId = "job-vtk05c4-correspondence"
	// The deferred completion marker is held while the job runs (the production
	// C10 path), so the barrier's decision is the only thing under test.
	h.runningJobs.add(jobId)
	await emitSubmitAndExit(h)
	h.runningJobs.delete(jobId)
	expect(h.completionCommits()).toBe(0)

	// (1) the OBSERVATION obligation is admitted at launch.
	h.bcb.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	// (2) the containment failure is retained through the production receipt seam.
	recordTerminalReceiptFromLifecycle(
		h.bcb,
		recording === "recorded"
			? {
					event: "command_job_containment_failed",
					jobId,
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					jobState: "containment_failed",
					containmentFailed: "substrate_alive",
					pgid: PGID,
				}
			: {
					event: "command_job_containment_failed",
					jobId,
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					jobState: "containment_failed",
					containmentFailed: "pgid_unset",
				},
	)
	await publishJobState(h, jobId, "containment_failed")
	expect(h.controller.backgroundCommandJobStates[jobId]).toBe("containment_failed")
	// (3) OPTIONALLY settle the observation obligation.
	if (settle) h.bcb.consumeNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })

	// (4) ONE recovery claim, through BOTH production seams with ONE payload.
	const recoveryEvent = {
		...RECOVERY_COORDINATES,
		jobId,
		ownerSessionId: SESSION,
		ownerTaskId: undefined,
		...(evidencePgid === -1 ? {} : { pgid: evidencePgid }),
	}
	const receipt = recordTerminalReceiptFromLifecycle(h.bcb, recoveryEvent)
	publishReconciliation(
		h.controller,
		{
			event: recoveryEvent.event,
			jobId: recoveryEvent.jobId,
			ownerSessionId: recoveryEvent.ownerSessionId,
			pgid: evidencePgid === -1 ? PGID : evidencePgid,
			reconciledState: "exited",
			containmentFailed: recoveryEvent.containmentFailed,
			osErrorCode: "ESRCH",
			attempt: 1,
			jobState: recoveryEvent.jobState,
			tsMs: Date.now(),
			activeCommandJobs: 0,
		},
		receipt,
	)
	const verdict = receipt.kind === "ignored" ? receipt.containmentResolution?.kind : undefined
	if (verdict === "resolved") {
		// Await the already-issued production publication (never drives it).
		for (let i = 0; i < 200 && h.controller.backgroundCommandJobStates[jobId] !== "exited"; i += 1) {
			await new Promise((r) => setTimeout(r, 2))
		}
	}

	const containment = h.bcb.terminalDispositionFor(jobId)?.kind === "containment_failed" ? "unresolved" : "resolved"
	const observation = h.bcb.unconsumedTerminalCountForOwner(SESSION, TASK) === 0 ? "settled" : "outstanding"
	// LOGICAL DECISION EVIDENCE: derived from the authority's own verdict.
	const retirements = verdict === "resolved" ? 1 : 0

	// (5) the ACTUAL completion authority decides; the EXACT commit count is read.
	await h.coordinator.reevaluateDeferredCompletionBarrier()
	const commitCount = h.completionCommits()
	const completion = commitCount > 0 ? "eligible" : "blocked"

	return {
		key: `${recording},${evidencePgid},${settle}`,
		outputs: `${containment},${observation},${verdict},${completion},${retirements}`,
		commitCount,
	}
}

describe.skipIf(DAFNY_REFERENCE_LINES === undefined && !QUALIFICATION_MODE)(
	"VTK-05-C4 W5 — executed production correspondence against the verified Dafny reference",
	() => {
		it("C4-W5-A: production authority states and decisions correspond case-by-case (I01–I04 domain)", async () => {
			// FAIL CLOSED IN QUALIFICATION MODE: a missing toolchain, a reference
			// compilation failure, an execution failure or a timeout is NEVER a skip.
			if (QUALIFICATION_MODE) {
				expect(
					DAFNY_REFERENCE_LINES,
					"the executed Dafny reference MUST run under formal qualification (a skip is not evidence)",
				).toBeDefined()
			}
			const lines = DAFNY_REFERENCE_LINES ?? []
			const reference = new Map<string, string>()
			for (const line of lines) {
				const [key, outputs] = line.split("|")
				expect(reference.has(key)).toBe(false) // case keys are UNIQUE
				reference.set(key, outputs)
			}
			expect(reference.size).toBe(12)

			const observed: Array<{ key: string; outputs: string; commitCount: number }> = []
			const mismatches: string[] = []
			for (const recording of ["recorded", "absent"] as const) {
				for (const evidencePgid of [-1, PGID, PGID + 1]) {
					for (const settle of [false, true]) {
						const result = await productionCorrespondenceCase(recording, evidencePgid, settle)
						observed.push(result)
						const expected = reference.get(result.key)
						if (expected === undefined) {
							mismatches.push(`${result.key}: no reference case`)
							continue
						}
						if (expected !== result.outputs) {
							mismatches.push(`${result.key}: reference=${expected} production=${result.outputs}`)
							continue
						}
						// EXACT COMPLETED-PHASE COMMITMENT CARDINALITY, per case: the
						// reference's completion decision is compared against the ACTUAL
						// number of `setTurnPhase("completed", …)` commitments the
						// production barrier performed — 0 or 1, never a Boolean.
						const expectedCommits = expected.split(",")[3] === "eligible" ? 1 : 0
						if (result.commitCount !== expectedCommits) {
							mismatches.push(
								`${result.key}: commitment cardinality reference=${expectedCommits} production=${result.commitCount}`,
							)
						}
					}
				}
			}

			// The OBSERVED stream is emitted for the qualification gate BEFORE the
			// assertions, so a defect surfaces as a MISMATCH, never as silence.
			emitObservedCorrespondence(observed)

			// EXECUTED CORRESPONDENCE: every case compared, no mismatch retained.
			expect(observed).toHaveLength(12)
			expect(mismatches).toEqual([])
		}, 180_000)
	},
)
