/**
 * ACT-CLINEMM-BJCC-03-C2 — W1: ISOLATED TERMINAL OBSERVATION PROGRESS.
 *
 * THE QUESTION THIS ANSWERS
 * -------------------------
 * Can ONE owned background job's terminal result be settled and release the
 * completion barrier through the SINGLE-JOB canonical observation transport,
 * with NO unrelated background activity, NO second job, NO unrelated
 * notification, NO user message and NO artificial scheduler kick?
 *
 * Arm A is the discriminating arm: ONE job, ONE `command_status({ jobId })`
 * observation, the REAL runtime commit handoff, the REAL coordinator
 * settlement, the REAL ledger hold gate.
 *
 * Arm B repeats EXACTLY the same chain with ONE controlled unrelated terminal
 * notification present, so that "the unrelated job itself is the causal
 * mechanism" cannot be inferred from a difference.
 *
 * THE CHAIN (no substitution of the load-bearing seam)
 * ---------------------------------------------------
 *   ONE owned terminal job (REAL `CommandJobManager` subprocess)
 *     -> terminal ledger (REAL compiled Elm TWL kernel, driven to completed)
 *     -> completion HOLD (REAL `taskWorkLedgerCompletionHold` gate)
 *     -> the hold's OWN prescribed single-job transport (REAL `command_status`)
 *     -> runtime admission of the tool invocation (REAL `AgentRuntime`)
 *     -> ACTUAL committed-tool-result handoff (REAL `onToolResultCommitted`,
 *        wired exactly as `vscode-session-host.ts` wires it:
 *        `coordinator.commitDeferredCanonicalObservations(handoff)`)
 *     -> authorized settlement (REAL coordinator, incumbent owner authority)
 *     -> completion RELEASE (REAL ledger gate)
 *
 * The ONLY substituted component is the model TRANSPORT (a scripted
 * `AgentModel`), which is what makes the single tool call deterministic.
 *
 * PASS/FAIL SEMANTICS
 * -------------------
 * `ISOLATED_TERMINAL_PROGRESS_PASS` is asserted as the release of the hold
 * with the exact same single job identity observed and settled. A failure to
 * release is reported as the FIRST DIVERGENT BOUNDARY (the failing assertion),
 * never as "the observation was unavailable".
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

/**
 * THE SCRIPTED MODEL TRANSPORT (the only substitution).
 *
 * FIRST dispatch: ONE `command_status` call naming the exact jobId the hold
 * prescribes (`{ jobId, waitMs: 0 }`) — the SINGLE-JOB transport, not the
 * batch drain. Later dispatches answer with plain text so the runtime ends.
 */
class SingleJobObservationModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly toolCallId = "call-bjcc03c2-isolated"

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

function buildAgent(
	model: SingleJobObservationModel,
	tools: unknown[],
	onToolResultCommitted?: (handoff: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => void,
) {
	return new AgentRuntime({
		model,
		tools,
		maxIterations: 4,
		resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
		messageModelInfo: { id: "mock-model", provider: "mock-provider" },
		...(onToolResultCommitted ? { onToolResultCommitted } : {}),
	} as never)
}

const SESSION_ID = "sess-bjcc03c2-isolated"
const TASK_ID = "task-bjcc03c2-isolated"
const FOREIGN_SESSION_ID = "sess-bjcc03c2-unrelated"
const FOREIGN_TASK_ID = "task-bjcc03c2-unrelated"

describe("ACT-CLINEMM-BJCC-03-C2 / W1 — isolated terminal observation progress", () => {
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

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		root = mkdtempSync(join(tmpdir(), "bjcc03c2-isolated-"))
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
		manager = new CommandJobManager()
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

	/** ONE real background job, driven to a settled terminal state. */
	async function startOwnedTerminalJob(tag: string, owner?: { sessionId: string; taskId: string }) {
		const started = await manager.start({
			command: `printf 'bjcc03c2-isolated-${tag}\\n'`,
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 10_000,
		})
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
		const state = status.snapshot.state
		if (state === "running" || state === "containment_failed") {
			throw new Error(`fixture requires a settled terminal state, got ${state}`)
		}
		const sessionId = owner?.sessionId ?? SESSION_ID
		const taskId = owner?.taskId ?? TASK_ID
		expect(coordinator.recordNonNotifyTerminalObservation({ jobId: started.jobId, sessionId, taskId }).kind).toBe("recorded")
		coordinator.recordTerminalReceipt({
			jobId: started.jobId,
			sessionId,
			taskId,
			terminalState: state as never,
			exitCode: status.snapshot.exitCode,
			reason: undefined,
			isContainmentFailed: false,
		})
		return { jobId: started.jobId, state }
	}

	/** Attach + drive the REAL ledger to a completed terminal disposition. */
	async function terminalLedger(): Promise<void> {
		writeFileSync(join(workspace, "bjcc03c2-isolated-artifact.txt"), "isolated witness artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC03C2 W1: isolated terminal observation progress.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc03c2-isolated-artifact.txt")}`,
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

	/** THE PRODUCTION PROVIDER SHAPE (`SdkController.ts`): owner-scoped. */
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
	 * THE SHARED ARM BODY. `unrelatedNotification` installs ONE controlled
	 * unrelated terminal notification for a DIFFERENT owner before the
	 * observation; every other condition is identical between the arms.
	 */
	async function runIsolatedArm(options: { unrelatedNotification: boolean }) {
		const only = await startOwnedTerminalJob(options.unrelatedNotification ? "arm-b" : "arm-a")
		let unrelatedJobId: string | undefined
		if (options.unrelatedNotification) {
			// ONE controlled UNRELATED terminal notification: a DIFFERENT owner's
			// terminal job records its own notification. It is never observed by
			// this session and must not be able to drive this session's progress.
			const other = await startOwnedTerminalJob("arm-b-unrelated", {
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			})
			unrelatedJobId = other.jobId
		}
		registerProductionProvider()
		await terminalLedger()

		// BOUNDARY 1 — TERMINAL_RESULT_AVAILABLE.
		const snapshot = await manager.status({ jobId: only.jobId, waitMs: 0 })
		expect(snapshot.ok).toBe(true)
		expect(snapshot.ok && snapshot.snapshot.state).toBe(only.state)
		// TERMINAL_RESULT_AVAILABLE, not merely "an observation was attempted":
		// the readable snapshot itself carries a SETTLED terminal state, which
		// is what distinguishes an available terminal result from an
		// unavailable observation.
		expect(snapshot.ok && snapshot.snapshot.state !== "running").toBe(true)

		// BOUNDARY 2 — the hold exists and its OWN prescribed transport is the
		// SINGLE-JOB one (exact identity named in the text).
		expect(ownedOutstanding()).toEqual([only.jobId])
		const holdBefore = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdBefore).toBe("string")
		expect(holdBefore).toContain("Completion is HELD")
		expect(holdBefore).toContain(only.jobId)
		expect(holdBefore).toContain('"allOutstanding": true')

		// BOUNDARY 3 — the prescribed transport OBSERVES through the REAL tool,
		// admitted by the REAL runtime, with a runtime-generated invocation id.
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const model = new SingleJobObservationModel(only.jobId)
		const handoffs: { toolCallId: string; toolName: string; isError: boolean; output: unknown }[] = []
		let settledByCommit = -1
		const agent = buildAgent(model, [tool], (handoff) => {
			handoffs.push(handoff)
			// THE PRODUCTION HOST WIRING (vscode-session-host.ts).
			settledByCommit = coordinator.commitDeferredCanonicalObservations(handoff)
		})

		await (agent.run as never as (p: string) => Promise<unknown>)("observe the outstanding terminal result")

		// BOUNDARY 4 — CONTINUATION_ADMITTED: the runtime admitted the tool
		// invocation (the model saw command_status in its admitted toolset).
		expect(model.requests.length).toBeGreaterThan(0)
		const admittedToolNames = (model.requests[0]?.tools ?? []).map((candidate) => candidate.name)
		expect(admittedToolNames).toContain("command_status")

		// BOUNDARY 5 — OBSERVATION_RETURNED: the exact same identity, terminal.
		expect(handoffs).toHaveLength(1)
		const committed = handoffs[0]
		expect(committed.toolCallId).toBe(model.toolCallId)
		expect(committed.toolName).toBe("command_status")
		expect(committed.isError).toBe(false)
		const observed = (Array.isArray(committed.output) ? committed.output : [committed.output])[0] as Record<string, unknown>
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(only.jobId)
		expect(observed.state).toBe(only.state)

		// BOUNDARY 6 — SETTLEMENT_AUTHORIZED: the committed handoff authenticated
		// the recorded observation and the coordinator settled exactly ONE.
		expect(settledByCommit).toBe(1)

		// BOUNDARY 7 — SETTLEMENT_COMMITTED / OUTSTANDING_OBSERVATION_REMOVED.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// BOUNDARY 8 — COMPLETION_RELEASED (the REAL ledger gate).
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		// CONSERVATION — the unrelated owner's notification is untouched.
		if (unrelatedJobId !== undefined) {
			expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
				unrelatedJobId,
			])
		}

		return { only, unrelatedJobId, holdBefore, model, committed, settledByCommit }
	}

	/**
	 * Arm A — SINGLE JOB, NO UNRELATED ACTIVITY.
	 * Verdict: `ISOLATED_TERMINAL_PROGRESS_PASS` iff the hold is released above.
	 */
	it("W1-A: ONE isolated terminal job settles through the single-job transport and RELEASES completion", async () => {
		const result = await runIsolatedArm({ unrelatedNotification: false })
		expect(result.committed.toolName).toBe("command_status")
		expect(result.settledByCommit).toBe(1)
	})

	/**
	 * Arm B — the SAME scenario plus ONE controlled unrelated terminal
	 * notification. Identical conditions otherwise.
	 */
	it("W1-B: the same chain with ONE unrelated terminal notification preserves the same progress", async () => {
		const result = await runIsolatedArm({ unrelatedNotification: true })
		expect(result.unrelatedJobId).toBeDefined()
		expect(result.settledByCommit).toBe(1)
	})
})
