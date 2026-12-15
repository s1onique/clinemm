/**
 * ACT-CLINEMM-BJCC-02-C1 — W4/F10: ONE CONNECTED COMPLETION WITNESS.
 *
 * THE CHAIN THIS DRIVES (no substitution of the load-bearing seam):
 *
 *   owned terminal jobs (REAL `CommandJobManager` subprocesses)
 *     -> terminal ledger (REAL compiled Elm TWL kernel, driven to completed)
 *     -> completion HOLD (REAL `taskWorkLedgerCompletionHold` gate)
 *     -> production `allOutstanding` invocation (REAL `command_status` tool)
 *     -> ACTUAL committed-tool-result handoff (REAL `AgentRuntime`
 *        `onToolResultCommitted`, wired exactly as `vscode-session-host.ts`
 *        wires it: `coordinator.commitDeferredCanonicalObservations(handoff)`)
 *     -> authorized settlement (REAL coordinator, incumbent owner authority)
 *     -> completion RELEASE (REAL ledger gate)
 *
 * The commit callback is the RUNTIME's own; this witness never replaces it
 * with a direct coordinator invocation. The only substituted component is the
 * model TRANSPORT (a scripted `AgentModel`), which is what makes the tool call
 * deterministic.
 *
 * The first arm is the DISCRIMINATOR: the same pipeline with the tool
 * deferring settlement but NO commit wiring at all. The observation is
 * delivered to the conversation model-side, yet nothing is settled and the
 * hold PERSISTS — establishing that settlement requires the commit boundary
 * and does not happen at observation time.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM. The F1 ablation accepted by the
 * parent ACT remains the causal evidence for the transport discrimination;
 * this witness establishes the CONNECTED completion-release behaviour of the
 * repaired source and claims nothing about historical installed runtimes.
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

const SESSION_ID = "sess-bjcc02c1-connected"
const TASK_ID = "task-bjcc02c1-connected"
const FOREIGN_SESSION_ID = "sess-bjcc02c1-foreign"
const FOREIGN_TASK_ID = "task-bjcc02c1-foreign"

/**
 * THE SCRIPTED MODEL TRANSPORT (the only substitution).
 *
 * On its FIRST dispatch it issues ONE `command_status` tool call with
 * `{ allOutstanding: true }` — the production bounded finalization drain. Every
 * later dispatch answers with plain text so the runtime terminates.
 */
class AllOutstandingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly toolCallId = "call-bjcc02c1-connected"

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
							input: { allOutstanding: true },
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

/**
 * The REAL `AgentRuntime` with the REAL tool. `tools` and the commit hook are
 * the two production inputs; everything else is the runtime's own default
 * scheduling.
 */
function buildAgent(
	model: AllOutstandingModel,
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

describe("ACT-CLINEMM-BJCC-02-C1 / W4 — connected completion release", () => {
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
		const root = mkdtempSync(join(tmpdir(), "bjcc02c1-connected-"))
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
		if (workdir.length > 0) rmSync(join(workdir, ".."), { recursive: true, force: true })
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
			command: `printf 'bjcc02c1-connected-${tag}\\n'`,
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
		writeFileSync(join(workspace, "bjcc02c1-connected-artifact.txt"), "connected witness artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC02C1 W4: connected completion release.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc02c1-connected-artifact.txt")}`,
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

	/**
	 * THE PRODUCTION PROVIDER SHAPE (`SdkController.ts:2344-2352`): owner-scoped,
	 * answering from the coordinator's own outstanding set, `[]` when no
	 * coordinator or no active session.
	 */
	function registerProductionProvider(): void {
		setOutstandingTerminalObservationProvider((sessionId) => {
			if (sessionId !== SESSION_ID) return []
			return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	// -----------------------------------------------------------------------
	// W4-1 — THE DISCRIMINATOR: WITHOUT THE COMMIT BOUNDARY NOTHING SETTLES.
	//
	// Identical terminal facts, identical ledger, identical hold, identical
	// production tool. The ONLY difference from W4-2 is that the runtime has
	// NO commit hook, so the delivered batch observation is never handed off.
	// The obligations stay outstanding and the hold PERSISTS.
	// -----------------------------------------------------------------------
	it("W4-1: the production batch drain WITHOUT a commit handoff does not settle and keeps the hold", async () => {
		const first = await startOwnedTerminalJob("disc-one")
		const second = await startOwnedTerminalJob("disc-two")
		const expected = [first.jobId, second.jobId].sort()
		registerProductionProvider()
		await terminalLedger()

		// EXACT outstanding identities BEFORE any drainage.
		expect(ownedOutstanding().sort()).toEqual(expected)
		const holdBefore = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdBefore).toBe("string")
		expect(holdBefore).toContain("Completion is HELD")

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const model = new AllOutstandingModel()
		const agent = buildAgent(model, [tool])

		await (agent.run as never as (p: string) => Promise<unknown>)("drain the outstanding terminal results")

		// The model DID receive the batch (one entry per identity)...
		expect(model.requests.length).toBeGreaterThan(0)
		// ...the settlement WAS recorded as deferred...
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBeGreaterThan(0)
		// ...and NOTHING was settled: no premature settlement before commit.
		expect(ownedOutstanding().sort()).toEqual(expected)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toEqual(holdBefore)
	})

	// -----------------------------------------------------------------------
	// W4-2 — THE CONNECTED WITNESS: HOLD -> production batch -> ACTUAL commit
	// handoff -> authorized settlement -> RELEASE, with exact conservation.
	// -----------------------------------------------------------------------
	it("W4-2: the actual committed-result handoff settles, conserves identities and RELEASES completion", async () => {
		const first = await startOwnedTerminalJob("conn-one")
		const second = await startOwnedTerminalJob("conn-two")
		const expected = [first.jobId, second.jobId].sort()
		const foreign = await startOwnedTerminalJob("conn-foreign", {
			sessionId: FOREIGN_SESSION_ID,
			taskId: FOREIGN_TASK_ID,
		})
		registerProductionProvider()
		await terminalLedger()

		expect(ownedOutstanding().sort()).toEqual(expected)
		const holdBefore = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdBefore).toBe("string")
		expect(holdBefore).toContain("Completion is HELD")

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const model = new AllOutstandingModel()
		const handoffs: { toolCallId: string; toolName: string; isError: boolean; output: unknown }[] = []
		const agent = buildAgent(model, [tool], (handoff) => {
			handoffs.push(handoff)
			// THE PRODUCTION HOST WIRING (`vscode-session-host.ts:907-916`).
			coordinator.commitDeferredCanonicalObservations(handoff)
		})

		await (agent.run as never as (p: string) => Promise<unknown>)("drain the outstanding terminal results")

		// The runtime committed exactly ONE aggregate handoff for ONE tool call.
		expect(handoffs).toHaveLength(1)
		const committed = handoffs[0]
		expect(committed.toolName).toBe("command_status")
		expect(committed.isError).toBe(false)
		const aggregate = (Array.isArray(committed.output) ? committed.output : [committed.output])[0] as Record<string, unknown>
		expect(aggregate.ok).toBe(true)
		expect(aggregate.allOutstanding).toBe(true)
		expect(((aggregate.results as Array<Record<string, unknown>>) ?? []).map((entry) => entry.jobId).sort()).toEqual(expected)

		// EXACT IDENTITY CONSERVATION after a valid commitment.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		// The capacity accounting is EXACT: only the FOREIGN observation still
		// holds a slot — this session's two were released by the settlement.
		expect(coordinator.computeObservationUsed()).toBe(1)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// ACTUAL COMPLETION RELEASE.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		// A GENUINELY OUTSTANDING FOREIGN OBSERVATION IS NOT ERASED.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([foreign.jobId])

		// REPEATED DELIVERY DOES NOT MULTIPLY SETTLEMENT.
		expect(coordinator.commitDeferredCanonicalObservations(committed)).toBe(0)
		expect(ownedOutstanding()).toEqual([])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([foreign.jobId])
	})
})
