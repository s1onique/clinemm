/**
 * ACT-CLINEMM-BJCC-07 — POST-SETTLEMENT COMPLETION LIVENESS.
 *
 * THE QUESTION THIS ANSWERS
 * -------------------------
 * Why can an engineering task whose durable work ledger is TERMINAL remain in
 * repeated model-driven finalization without reaching an observed authoritative
 * completed phase, when the ONLY named blocker is one CANCELLED managed job
 * whose terminal result the model has already been returned several times?
 *
 * THE INCIDENT SHAPE (W0, established from session 1797388211078_e67cn)
 * --------------------------------------------------------------------
 *   cancel_command(cmd_mxpijqf7odc9fiau) -> state "containment_failed"
 *   every later command_status -> state "cancelled", signal SIGTERM,
 *      deadlineRemainingMs strictly POSITIVE and only decreasing in real time
 *   the IDENTICAL TWL hold "(job=cmd_mxpijqf7odc9fiau)" repeated 8+ times
 *
 * The hold is the TWL terminal short-circuit (`session-host.ts:2734`) fed by
 * `ownedOutstandingTerminalObservations` -> `SdkController` provider ->
 * `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner`.
 *
 * THE CHAIN EXERCISED (no substitution of a load-bearing seam)
 * -----------------------------------------------------------
 *   REAL `CommandJobManager` subprocess, CANCELLED well before its execution
 *   deadline
 *     -> REAL terminal publication + REAL `containment_failed` disposition
 *        (the incumbent `recordTerminalDisposition` production seam)
 *     -> REAL non-notify observation debt (`recordNonNotifyTerminalObservation`,
 *        exactly what `vscode-run-commands-tool.ts:2189` records at the
 *        RUNNING handoff)
 *     -> REAL terminal ledger driven to completed (REAL compiled Elm kernel)
 *     -> REAL TWL completion HOLD
 *     -> the hold's OWN prescribed transport (`command_status`) executed
 *        through the REAL tool
 *     -> the runtime's ACTUAL committed-tool-result handoff, wired exactly as
 *        `vscode-session-host.ts:907` wires it
 *     -> REAL coordinator settlement, REAL owner authority
 *     -> REAL TWL completion RELEASE
 *
 * The ONLY substituted component is the model TRANSPORT (a scripted
 * `AgentModel`), which is what makes the tool call deterministic.
 *
 * ARMS (Amendment A1)
 * -------------------
 *   A  cancelled terminal job, committed observation, substantial ORIGINAL
 *      deadline remaining.
 *   B  identical terminal facts and ownership, the ORIGINAL deadline already
 *      EXPIRED. Deadline expiry is discriminated, not simulated by waiting: A
 *      settles with the deadline STILL OPEN.
 *   C  cancelled terminal job, the result is RETURNED to the model but the
 *      committed observation is NOT established (no commit handoff). The debt
 *      must SURVIVE: no premature completion.
 *   D  valid committed settlement, then a SECOND owned debt plus a foreign
 *      owner's debt: the TWL hold is released only for the settled identity,
 *      so foreign-owner preservation and no-premature-completion both hold.
 *
 * PASS/FAIL SEMANTICS
 * -------------------
 * Every arm asserts the PRODUCTION-OBSERVABLE outcome. A failure reports the
 * FIRST DIVERGENT BOUNDARY (the failing assertion), never "the observation was
 * unavailable".
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	taskWorkLedgerCompletionHold,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

const SESSION_ID = "sess-bjcc07-liveness"
const TASK_ID = "task-bjcc07-liveness"
const FOREIGN_SESSION_ID = "sess-bjcc07-foreign"
const FOREIGN_TASK_ID = "task-bjcc07-foreign"

interface Handoff {
	toolCallId: string
	toolName: string
	isError: boolean
	output: unknown
}

/**
 * THE SCRIPTED MODEL TRANSPORT (the only substitution).
 *
 * FIRST dispatch: ONE `command_status` call naming the exact jobId the hold
 * prescribes. Later dispatches answer with plain text so the runtime ends.
 */
class ObservingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly toolCallId = "call-bjcc07-observe"

	constructor(private readonly jobId: string) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
		const events: AgentModelEvent[] =
			dispatchIndex === 0
				? [
						{
							type: "tool-call-delta",
							toolCallId: this.toolCallId,
							toolName: "command_status",
							input: { jobId: this.jobId, waitMs: 0 },
						},
						{ type: "finish", reason: "tool-calls" },
					]
				: [
						{ type: "text-delta", text: "settled" },
						{ type: "finish", reason: "stop" },
					]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function buildAgent(model: ObservingModel, tools: unknown[], onToolResultCommitted: (handoff: Handoff) => void) {
	return new AgentRuntime({
		model,
		tools,
		maxIterations: 4,
		resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
		messageModelInfo: { id: "mock-model", provider: "mock-provider" },
		onToolResultCommitted,
	} as never)
}

describe("ACT-CLINEMM-BJCC-07 — post-settlement completion liveness", () => {
	let root = ""
	let workdir = ""
	let workspace = ""
	let sessionsDir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const attached = new Set<string>()
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
		CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	}

	/**
	 * The containment verdict the fixture's probe reports. The ONLY injected
	 * seam is the terminal postcondition PROBE — the incumbent
	 * TCRR01/SYNTHETIC_REAL injection point. It never fabricates a clean
	 * terminal state: the manager still applies its own `invariantProven`
	 * classification to whatever it answers.
	 */
	let postcondition: "gone" | "alive" = "gone"

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		root = mkdtempSync(join(tmpdir(), "bjcc07-liveness-"))
		workdir = join(root, "work")
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(workdir, { recursive: true })
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		process.env.HOME = root
		process.env.CLINE_DIR = join(root, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		postcondition = "gone"
		manager = new CommandJobManager({
			terminalPostconditionProbe: () => postcondition,
			containmentReconciliation: { enabled: false },
		})
		coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
	})

	afterEach(async () => {
		setOutstandingTerminalObservationProvider(undefined)
		for (const sessionId of attached) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch {
				// a fixture that already failed closed must not mask the assertion
			}
		}
		attached.clear()
		try {
			coordinator.dispose()
		} catch {
			// best effort
		}
		try {
			await manager.dispose()
		} catch {
			// best effort
		}
		if (root.length > 0) rmSync(root, { recursive: true, force: true })
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
		else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
			delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		} else {
			process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
		}
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	/**
	 * Start ONE real long-running managed job and CANCEL it well before its
	 * execution deadline (Arm A), or let the deadline itself expire first
	 * (Arm B). Returns the manager's OWN terminal snapshot, so every
	 * downstream assertion reads the production classification.
	 */
	async function startCancelledJob(options: { executionDeadlineMs: number; expireDeadline?: boolean; containment?: boolean }) {
		if (options.containment === true) {
			// Arm the PRODUCTION probe so the manager itself classifies the
			// terminal state as `containment_failed`. Nothing else changes.
			postcondition = "alive"
		}
		const started = await manager.start({
			command: "sleep 30",
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: options.executionDeadlineMs,
		})
		if (options.expireDeadline === true) {
			await started.terminalPromise
		} else {
			const decision = await manager.cancel({ jobId: started.jobId })
			expect(decision.ok).toBe(true)
			await started.terminalPromise
		}
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
		return { jobId: started.jobId, status: status.snapshot }
	}

	/**
	 * Record the PRODUCTION debt for a terminal job: the non-notify
	 * observation (`vscode-run-commands-tool.ts:2189`) and, for the
	 * containment class ONLY, the incumbent `containment_failed` disposition.
	 */
	function recordProductionDebt(jobId: string, terminalState: string, owner = { sessionId: SESSION_ID, taskId: TASK_ID }) {
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId,
				sessionId: owner.sessionId,
				taskId: owner.taskId,
			}).kind,
		).toBe("recorded")
		if (terminalState === "containment_failed") {
			coordinator.recordTerminalDisposition({
				kind: "containment_failed",
				jobId,
				sessionId: owner.sessionId,
				taskId: owner.taskId,
				containmentFailed: "substrate_alive",
				pgid: undefined,
				recordedAtMs: Date.now(),
			})
		}
	}

	/** Attach + drive the REAL ledger to a completed terminal disposition. */
	async function terminalLedger(): Promise<void> {
		writeFileSync(join(workspace, "bjcc07-artifact.txt"), "post-settlement liveness witness artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC07: post-settlement completion liveness.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc07-artifact.txt")}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(SESSION_ID)
		const rootItemId = binding.coordinator.model().items[0]?.itemId
		if (!rootItemId) throw new Error("the fixture requires a root obligation")
		expect((await binding.coordinator.verifyItem(rootItemId)).kind).toBe("committed")
		expect((await binding.coordinator.evaluateCompletion()).kind).toBe("committed")
		expect(binding.coordinator.model().status.kind).toBe("terminal")
	}

	/** THE PRODUCTION PROVIDER SHAPE (`SdkController.ts:2369`): owner-scoped. */
	function registerProductionProvider(): void {
		setOutstandingTerminalObservationProvider((sessionId) => {
			if (sessionId !== SESSION_ID) return []
			return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/**
	 * Run the hold's OWN prescribed transport through the REAL tool + the REAL
	 * runtime commit handoff. `establishCommit: false` returns the result to
	 * the model WITHOUT the committed handoff — the loss window Arm C proves
	 * must not settle anything.
	 */
	async function observeThroughProductionSeam(jobId: string, options: { establishCommit?: boolean } = {}) {
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const model = new ObservingModel(jobId)
		const handoffs: Handoff[] = []
		let settledByCommit = 0
		const agent = buildAgent(model, [tool], (handoff) => {
			handoffs.push(handoff)
			if (options.establishCommit === false) return
			// THE PRODUCTION HOST WIRING (vscode-session-host.ts:907).
			settledByCommit = coordinator.commitDeferredCanonicalObservations(handoff)
		})
		await (agent.run as never as (p: string) => Promise<unknown>)("observe the outstanding terminal result")
		return { model, handoffs, settledByCommit }
	}

	/** First committed observation record, read the way production reads it. */
	function firstObserved(handoff: Handoff): Record<string, unknown> {
		const records = Array.isArray(handoff.output) ? handoff.output : [handoff.output]
		return (records[0] ?? {}) as Record<string, unknown>
	}

	/** THE SHARED ARM BODY for A and B: only the deadline axis differs. */
	async function runDeadlineArm(options: { executionDeadlineMs: number; expireDeadline?: boolean; containment?: boolean }) {
		const job = await startCancelledJob(options)
		recordProductionDebt(job.jobId, job.status.state)
		registerProductionProvider()
		await terminalLedger()

		// BOUNDARY 1 — EXECUTION REGISTRY + TERMINAL CLASSIFICATION.
		expect(job.status.state).not.toBe("running")
		const deadlineRemainingMs = job.status.deadlineRemainingMs
		expect(typeof deadlineRemainingMs).toBe("number")

		// BOUNDARY 2 — OBSERVATION DEBT EXISTS (the hold the incident saw).
		expect(ownedOutstanding()).toEqual([job.jobId])
		const holdBefore = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdBefore).toBe("string")
		expect(holdBefore).toContain("Completion is HELD")
		expect(holdBefore).toContain(job.jobId)

		// BOUNDARY 3 — the prescribed transport observes through the REAL tool,
		// admitted by the REAL runtime, with a runtime-generated invocation id.
		const observation = await observeThroughProductionSeam(job.jobId)
		expect(observation.handoffs).toHaveLength(1)
		const committed = observation.handoffs[0]
		expect(committed.toolName).toBe("command_status")
		expect(committed.isError).toBe(false)
		const observed = firstObserved(committed)
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(job.jobId)
		expect(observed.state).toBe(job.status.state)

		// BOUNDARY 4 — SETTLEMENT_AUTHORIZED at the committed handoff.
		expect(observation.settledByCommit).toBe(1)

		// BOUNDARY 5 — OBSERVATION_SETTLEMENT / observation debt removed.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// BOUNDARY 6 — COMPLETED_PHASE (the REAL ledger gate releases).
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		return { job, holdBefore, deadlineRemainingMs, observation }
	}

	/**
	 * ARM A — CLEAN cancelled terminal job, valid committed observation,
	 * substantial ORIGINAL deadline remaining.
	 */
	it("A: a CLEANLY cancelled job with substantial deadline remaining settles and releases completion", async () => {
		const result = await runDeadlineArm({ executionDeadlineMs: 600_000 })
		// THE DEADLINE DISCRIMINATOR: settlement happened while the ORIGINAL
		// execution deadline was still OPEN, so a positive remaining deadline
		// cannot be what withholds authorized settlement.
		expect(result.deadlineRemainingMs).toBeGreaterThan(0)
		expect(result.job.status.state).toBe("cancelled")
	})

	/**
	 * ARM A2 — THE INCIDENT'S OWN CLASS. The job terminalizes with an UNPROVEN
	 * containment postcondition (`containment_failed`), which is the class that
	 * never emits `command_job_terminal_committed` and never retains a compact
	 * terminal receipt, and therefore must settle through Path C′ at the
	 * committed handoff.
	 */
	it("A2: the incident's containment_failed class settles at the committed handoff with the deadline still open", async () => {
		const result = await runDeadlineArm({ executionDeadlineMs: 600_000, containment: true })
		expect(result.deadlineRemainingMs).toBeGreaterThan(0)
		expect(result.job.status.state).toBe("containment_failed")
	})

	/**
	 * ARM B — identical terminal facts and ownership, the ORIGINAL deadline
	 * already EXPIRED. Deadline expiry is discriminated, not waited for.
	 */
	it("B: the same chain settles when the original deadline has already expired", async () => {
		const result = await runDeadlineArm({ executionDeadlineMs: 150, expireDeadline: true })
		expect(result.deadlineRemainingMs).toBeLessThanOrEqual(0)
		expect(result.job.status.state).not.toBe("running")
	})

	/**
	 * ARM E — THE INCIDENT'S STATE DISCORDANCE (transient containment).
	 *
	 * At cancel time the probe answers `alive`, so the manager publishes
	 * `containment_failed` and the coordinator records that disposition. The
	 * bounded reconciliation then re-probes, answers `gone`, and the manager
	 * moves the job back to its ORIGINAL terminal class `cancelled` — which is
	 * exactly the incident: `cancel_command -> containment_failed` while every
	 * later `command_status` answered `state: "cancelled"`.
	 *
	 * This arm discriminates whether that discordance is what withholds
	 * authorized settlement.
	 */
	it("E: a disposition recorded as containment_failed whose job later reconciles to cancelled still settles", async () => {
		// A dedicated manager with the REAL bounded reconciliation ENABLED.
		await manager.dispose()
		// THE EXPLICIT GATE: the reconciliation probe is not permitted to
		// report `gone` until this arm has captured the containment-failure
		// disposition. While false, BOTH the synchronous finalization probe
		// and every bounded reconciliation attempt answer `alive`, which is
		// what holds the manager in `containment_failed`. The intermediate
		// state is therefore STABLE, never captured by racing a sleep.
		let permitReconciliation = false
		const reconciledEvents: Array<{ jobId: string; reconciledState: string }> = []
		let signalReconciled: (() => void) | undefined
		const reconciled = new Promise<void>((resolve) => {
			signalReconciled = resolve
		})
		manager = new CommandJobManager({
			terminalPostconditionProbe: () => (permitReconciliation ? "gone" : "alive"),
			containmentReconciliation: { enabled: true, intervalMs: 10, horizonMs: 60_000, maxAttempts: 5_000 },
			onCommandJobLifecycle: (event) => {
				if (event.event !== "command_job_containment_reconciled") return
				reconciledEvents.push({ jobId: event.jobId, reconciledState: event.reconciledState })
				signalReconciled?.()
			},
		})

		const started = await manager.start({
			command: "sleep 30",
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: 600_000,
		})
		const decision = await manager.cancel({ jobId: started.jobId })
		expect(decision.ok).toBe(true)
		await started.terminalPromise

		// BOUNDARY E1 — THE UNPROVEN CLASSIFICATION IS STABLE. The probe is
		// still held, so this snapshot cannot be invalidated by a racing
		// reconciliation tick.
		const initial = await manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(initial.ok).toBe(true)
		if (!initial.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(initial.snapshot.state).toBe("containment_failed")
		expect(initial.snapshot.deadlineRemainingMs).toBeGreaterThan(0)

		// BOUNDARY E2 — THE ACTUAL CONTAINMENT-FAILURE DISPOSITION, recorded
		// exactly as production records it at the RUNNING handoff, then read
		// back from the coordinator's own retained disposition.
		recordProductionDebt(started.jobId, initial.snapshot.state)
		const disposition = coordinator.terminalDispositionFor(started.jobId)
		expect(disposition?.kind).toBe("containment_failed")
		if (disposition?.kind === "containment_failed") {
			expect(disposition.containmentFailed).toBe("substrate_alive")
			expect(disposition.sessionId).toBe(SESSION_ID)
			expect(disposition.taskId).toBe(TASK_ID)
		}

		// BOUNDARY E3 — THE EXPLICIT PERMIT. Only now may the reconciliation
		// probe answer `gone`.
		permitReconciliation = true

		// BOUNDARY E4 — OBSERVE THE TRANSITION through the manager's OWN
		// authoritative lifecycle event, never by sampling the clock.
		await reconciled
		expect(reconciledEvents).toHaveLength(1)
		expect(reconciledEvents[0]?.jobId).toBe(started.jobId)
		expect(reconciledEvents[0]?.reconciledState).toBe("cancelled")

		const transitioned = await manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(transitioned.ok).toBe(true)
		if (!transitioned.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(transitioned.snapshot.state).toBe("cancelled")
		expect(transitioned.snapshot.deadlineRemainingMs).toBeGreaterThan(0)

		registerProductionProvider()
		await terminalLedger()

		// BOUNDARY E5 — THE DISCORDANCE IS REAL AND LIVE: the coordinator
		// still carries the containment_failed disposition for a job the
		// manager now calls `cancelled`, and that debt still holds completion.
		expect(coordinator.terminalDispositionFor(started.jobId)?.kind).toBe("containment_failed")
		expect(ownedOutstanding()).toEqual([started.jobId])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain(started.jobId)

		// BOUNDARY E6 — COMMITTED OBSERVATION SETTLEMENT. The model observes
		// the RECONCILED state through the real tool + real commit handoff.
		const observation = await observeThroughProductionSeam(started.jobId)
		expect(observation.handoffs).toHaveLength(1)
		const observed = firstObserved(observation.handoffs[0])
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(started.jobId)
		expect(observed.state).toBe("cancelled")
		expect(observation.settledByCommit).toBe(1)

		// BOUNDARY E7 — SETTLEMENT + RELEASE: the discordance does not strand
		// the obligation.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	/**
	 * ARM C — the result IS returned to the model, but the committed
	 * observation is NOT established. The debt MUST survive: no premature
	 * completion, and no fabricated settlement.
	 */
	it("C: a returned-but-uncommitted observation does NOT settle the debt and does NOT release completion", async () => {
		const job = await startCancelledJob({ executionDeadlineMs: 600_000 })
		recordProductionDebt(job.jobId, job.status.state)
		registerProductionProvider()
		await terminalLedger()

		expect(ownedOutstanding()).toEqual([job.jobId])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain(job.jobId)

		const observation = await observeThroughProductionSeam(job.jobId, { establishCommit: false })

		// The model DID receive the terminal fact (so the transport works and
		// the failure mode below is NOT "the observation was unavailable") ...
		expect(observation.handoffs).toHaveLength(1)
		const observed = firstObserved(observation.handoffs[0])
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(job.jobId)
		expect(observed.state).toBe(job.status.state)

		// ... and NOTHING was settled, because observation is not delivery.
		expect(observation.settledByCommit).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain(job.jobId)
	})

	/**
	 * ARM D — valid committed settlement, plus a SECOND owned debt and a
	 * FOREIGN owner's debt. Only the settled identity is released: the hold
	 * still withholds on the remaining owned debt (no premature completion)
	 * and the foreign owner's obligation is conserved verbatim.
	 */
	it("D: settlement releases only the settled identity; remaining owned debt still withholds and foreign owners are preserved", async () => {
		const settled = await startCancelledJob({ executionDeadlineMs: 600_000 })
		recordProductionDebt(settled.jobId, settled.status.state)

		// A SECOND owned debt that this arm never observes.
		const remaining = await startCancelledJob({ executionDeadlineMs: 600_000 })
		recordProductionDebt(remaining.jobId, remaining.status.state)

		// A FOREIGN owner's debt: never observable, never settleable here.
		const foreign = await startCancelledJob({ executionDeadlineMs: 600_000 })
		recordProductionDebt(foreign.jobId, foreign.status.state, {
			sessionId: FOREIGN_SESSION_ID,
			taskId: FOREIGN_TASK_ID,
		})

		registerProductionProvider()
		await terminalLedger()

		expect(ownedOutstanding().slice().sort()).toEqual([settled.jobId, remaining.jobId].sort())
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([foreign.jobId])

		await observeThroughProductionSeam(settled.jobId)

		// ONLY the observed identity is settled.
		expect(ownedOutstanding()).toEqual([remaining.jobId])

		// NO PREMATURE COMPLETION: the remaining owned debt still holds it.
		const holdAfter = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdAfter).toBe("string")
		expect(holdAfter).toContain("Completion is HELD")
		expect(holdAfter).toContain(remaining.jobId)
		expect(holdAfter).not.toContain(settled.jobId)

		// FOREIGN-OWNER PRESERVATION: the foreign debt is untouched.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([foreign.jobId])
	})
})
