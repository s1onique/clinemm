/**
 * ACT-CLINEMM-EAC-TOCA-C4-TERMINAL-DISPOSITION-AND-RECOVERY-COMPOSITION-01
 * — W2: real runtime commit-callback composition probe (D06 / K12 arms).
 *
 * PURPOSE: drive the REAL `AgentRuntime` with a REAL `command_status` tool
 * (`deferCanonicalObservationSettlement: true`) and the REAL production
 * `onToolResultCommitted` wiring (`vscode-session-host.ts:1096-1103`:
 * `coordinator.commitDeferredCanonicalObservations(handoff)`) so that the
 * committed-tool-result boundary — never a direct coordinator call — is what
 * settles (or refuses to settle) the obligation.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM. The ONLY substitution is the
 * scripted `AgentModel` transport (deterministic tool-call schedule). Real
 * `CommandJobManager` subprocesses, real `BackgroundNotifyCoordinator`, real
 * `recordTerminalReceiptFromLifecycle`, real `createCommandStatusTool`, real
 * `AgentRuntime`.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "sess-c4-composition"
const TASK_ID = "task-c4-composition"

interface Handoff {
	toolCallId: string
	toolName: string
	isError: boolean
	output: unknown
}

/** Scripted transport issuing ONE `command_status` tool call, then finishing. */
class SingleCommandStatusModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly input: Record<string, unknown>,
		readonly toolCallId: string,
	) {}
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
							input: this.input,
						},
						{ type: "finish", reason: "tool-calls" },
					]
				: [
						{ type: "text-delta", text: "done" },
						{ type: "finish", reason: "stop" },
					]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function buildAgent(model: AgentModel, tools: unknown[], onToolResultCommitted?: (handoff: Handoff) => void) {
	return new AgentRuntime({
		model,
		tools,
		maxIterations: 4,
		resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
		messageModelInfo: { id: "mock-model", provider: "mock-provider" },
		...(onToolResultCommitted ? { onToolResultCommitted } : {}),
	} as never)
}

describe("ACT-CLINEMM-EAC-TOCA-C4 — real runtime commit-callback composition (D06 / K12)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c4-composition-"))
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
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	async function startOwnedTerminalJob(tag: string): Promise<{ jobId: string; state: string }> {
		const started = await manager.start({
			command: `printf 'c4-comp-${tag}\\n'`,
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
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		const receipt = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: started.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: state,
			exitCode: status.snapshot.exitCode,
		})
		expect(receipt.kind).toBe("recorded")
		return { jobId: started.jobId, state }
	}

	function buildProductionTool() {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	async function runRuntime(input: Record<string, unknown>, toolCallId: string): Promise<{ handoffs: Handoff[] }> {
		const tool = buildProductionTool()
		const model = new SingleCommandStatusModel(input, toolCallId)
		const handoffs: Handoff[] = []
		const agent = buildAgent(model, [tool], (handoff) => {
			handoffs.push(handoff)
			// THE PRODUCTION HOST WIRING (vscode-session-host.ts:1096-1103).
			coordinator.commitDeferredCanonicalObservations(handoff)
		})
		await (agent.run as never as (p: string) => Promise<unknown>)("observe the outstanding terminal result")
		return { handoffs }
	}

	// ---------------------------------------------------------------------
	// D06 — five genuine measured jobs, allOutstanding:true, real callback
	// ---------------------------------------------------------------------
	it("D06: five owned terminal jobs settle exactly once through the REAL allOutstanding batch and the REAL commit callback", async () => {
		const jobs: string[] = []
		for (let i = 0; i < 5; i += 1) {
			const j = await startOwnedTerminalJob(`d06-${i}`)
			jobs.push(j.jobId)
		}
		const expected = jobs.slice().sort()
		expect(ownedOutstanding().slice().sort()).toEqual(expected)

		const { handoffs } = await runRuntime({ allOutstanding: true }, "call-c4-d06")

		expect(handoffs).toHaveLength(1)
		const committed = handoffs[0]
		expect(committed.toolName).toBe("command_status")
		expect(committed.isError).toBe(false)
		const aggregate = (Array.isArray(committed.output) ? committed.output : [committed.output])[0] as Record<string, unknown>
		expect(aggregate.ok).toBe(true)
		expect(aggregate.allOutstanding).toBe(true)
		const resultIds = (((aggregate.results as Array<Record<string, unknown>>) ?? []).map((e) => e.jobId) as string[])
			.slice()
			.sort()
		expect(resultIds).toEqual(expected)

		// Exact discharge once: empty outstanding set, zero deferred observations.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// A repeated commit of the SAME handoff settles nothing further.
		expect(coordinator.commitDeferredCanonicalObservations(committed)).toBe(0)
		expect(ownedOutstanding()).toEqual([])
	})

	/** Fill the primary receipt store with obligation-backed facts. */
	function fillBackedReceipts(): void {
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			const jobId = `cmd_c4_comp_backed_${i}`
			expect(
				coordinator.recordNonNotifyTerminalObservation({
					jobId,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				}).kind,
			).toBe("recorded")
			expect(
				recordTerminalReceiptFromLifecycle(coordinator, {
					event: "command_job_terminal_committed",
					jobId,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: "exited",
					exitCode: 0,
				}).kind,
			).toBe("recorded")
		}
	}

	/** A REAL measured victim whose fact arrived before its obligation. */
	async function measuredUnretainedVictim(tag: string): Promise<string> {
		const started = await manager.start({
			command: `printf 'c4-comp-${tag}\\n'`,
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 10_000,
		})
		await started.terminalPromise
		const snapshot = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!snapshot.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: snapshot.snapshot.state,
				exitCode: snapshot.snapshot.exitCode,
			}).kind,
		).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(started.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		return started.jobId
	}

	/** Evict a job's heavy snapshot with a REAL bounded-FIFO newcomer. */
	async function evictSnapshot(tag: string, victimId: string): Promise<void> {
		const evictor = await manager.start({
			command: `printf 'c4-comp-${tag}\\n'`,
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 10_000,
		})
		await evictor.terminalPromise
		expect((await manager.status({ jobId: victimId, waitMs: 0 })).ok).toBe(false)
	}

	function firstPayload(handoff: Handoff | undefined): Record<string, unknown> {
		const output = handoff?.output
		return (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
	}

	// ---------------------------------------------------------------------
	// K12 unavailable arm — typed unavailable through the SAME real callback
	// ---------------------------------------------------------------------
	it("K12 (unavailable arm): a typed observation_unavailable output committed via the real callback settles NOTHING", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })
		fillBackedReceipts()

		const victimId = await measuredUnretainedVictim("k12-v")
		await evictSnapshot("k12-evictor", victimId)

		const outstandingBefore = ownedOutstanding().slice().sort()
		expect(outstandingBefore).toContain(victimId)

		const { handoffs } = await runRuntime({ jobId: victimId, waitMs: 0 }, "call-c4-k12-unavail")
		expect(handoffs).toHaveLength(1)
		const payload = firstPayload(handoffs[0])
		expect(payload.observation).toBe("observation_unavailable")
		expect(payload.ok).toBe(false)
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()

		// ZERO settlement, exact outstanding set conserved.
		expect(ownedOutstanding().slice().sort()).toEqual(outstandingBefore)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
	})

	// ---------------------------------------------------------------------
	// D07 — partial batch: one unavailable V + eligible owned jobs
	// ---------------------------------------------------------------------
	it("D07: a partial batch settles only eligible owned identities and retains the typed unavailable V", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })
		fillBackedReceipts()

		const victimId = await measuredUnretainedVictim("d07-v")
		await evictSnapshot("d07-evictor", victimId)

		const outstandingBefore = ownedOutstanding().slice().sort()
		expect(outstandingBefore).toContain(victimId)

		// Observe the unavailable victim through the REAL runtime callback.
		const unavailableRun = await runRuntime({ jobId: victimId, waitMs: 0 }, "call-c4-d07-v")
		expect(unavailableRun.handoffs).toHaveLength(1)
		expect(firstPayload(unavailableRun.handoffs[0]).observation).toBe("observation_unavailable")
		expect(ownedOutstanding().slice().sort()).toEqual(outstandingBefore)

		// Observe ONE eligible backed job through the SAME real callback.
		const eligibleId = outstandingBefore.find((id) => id !== victimId) as string
		const eligibleRun = await runRuntime({ jobId: eligibleId, waitMs: 0 }, "call-c4-d07-eligible")
		expect(eligibleRun.handoffs).toHaveLength(1)
		expect(ownedOutstanding()).not.toContain(eligibleId)
		expect(ownedOutstanding()).toContain(victimId)
	})
})
