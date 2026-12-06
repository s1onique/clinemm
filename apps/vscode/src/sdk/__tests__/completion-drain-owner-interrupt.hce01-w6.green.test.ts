/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W6 / BOUNDED FINAL QUALIFICATION
 *
 * OBLIGATION 2 (this file): exercise OWNER CHANGE and INTERRUPTION during
 * batch (`allOutstanding:true`) execution and prove the delivery boundary
 * preserves EXACT ownership, unresolved obligations, already-produced
 * evidence, and TRUTHFUL partial outcomes.
 *
 * The batch `command_status({ allOutstanding: true })` loop resolves the
 * active owner ONCE at the top to enumerate the outstanding identities, then
 * observes each identity through the SAME single-job path, which re-resolves
 * the active owner for its canonical settlement (`command-status-tool.ts`).
 * The owner can therefore change WHILE the batch is running, and an individual
 * observation can be interrupted. Neither must (a) falsely settle an identity
 * under the wrong owner, (b) strand a settled obligation without delivering
 * its evidence, nor (c) discard the batch's already-produced results.
 *
 * Deterministic fixtures only. ZERO provider inference.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool, type CommandStatusOutput } from "../command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => "default", getGlobalStateKey: () => undefined, setGlobalState: vi.fn() }),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	vi.restoreAllMocks()
})

const OWNER_A = { sessionId: "session-hce01-w6-a", taskId: "task-hce01-w6-a" }
const OWNER_B = { sessionId: "session-hce01-w6-b", taskId: "task-hce01-w6-b" }

function jobId(i: number): string {
	return `job_hce01w6_${String(i).padStart(4, "0")}_cccccccccc`
}

interface Harness {
	notifyCoordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	makeTool: (resolveActiveOwner: () => { sessionId: string; taskId: string | undefined }) => ReturnType<
		typeof createCommandStatusTool
	>
}

function makeHarness(): Harness {
	let now = 0
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER_A,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const manager = new CommandJobManager({
		spawnFactory: () => {
			throw new Error("no spawn in this witness")
		},
		terminalPostconditionProbe: () => "gone",
	})
	const makeTool = (resolveActiveOwner: () => { sessionId: string; taskId: string | undefined }) =>
		createCommandStatusTool(manager, { backgroundNotifyCoordinator: notifyCoordinator, resolveActiveOwner })
	return { notifyCoordinator, manager, makeTool }
}

function seed(n: number, coord: BackgroundNotifyCoordinator, owner: { sessionId: string; taskId: string | undefined }): string[] {
	const ids: string[] = []
	for (let i = 0; i < n; i += 1) {
		const jid = jobId(i)
		coord.recordNonNotifyTerminalObservation({ jobId: jid, sessionId: owner.sessionId, taskId: owner.taskId })
		coord.recordTerminalReceipt({
			jobId: jid,
			sessionId: owner.sessionId,
			taskId: owner.taskId,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		ids.push(jid)
	}
	return ids
}

interface BatchResult {
	ok: boolean
	allOutstanding?: true
	results?: Array<{ jobId?: string; ok: boolean; state?: string; error?: string }>
}

describe("HCE-01 W6 — owner change + interruption during the batch drain", () => {
	it("OWNER CHANGE mid-batch: settled identities keep their owner; unresolved obligations stay with the original owner; outcomes are truthful", async () => {
		const { notifyCoordinator, manager, makeTool } = makeHarness()
		try {
			const N = 5
			const K = 2 // identities that settle under OWNER_A before the switch
			const ids = seed(N, notifyCoordinator, OWNER_A)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(OWNER_A.sessionId, OWNER_A.taskId)).toBe(N)

			// Call #1 is the batch's top-level owner resolution. Calls #2..#(1+K)
			// are the per-identity settlements that still see OWNER_A. Every later
			// per-identity settlement sees OWNER_B (the mid-batch owner change).
			let calls = 0
			const ownerACalls = 1 + K
			const statusTool = makeTool(() => {
				calls += 1
				return calls <= ownerACalls ? OWNER_A : OWNER_B
			})

			const out = (await statusTool.execute({ allOutstanding: true }, {
				sessionId: OWNER_A.sessionId,
				agentId: "test-agent",
				iteration: 1,
			})) as CommandStatusOutput[]
			const batch = out[0] as BatchResult
			const results = batch.results ?? []

			// Identity + cardinality are preserved for EVERY identity, regardless of
			// the owner switching under the batch (no count-only / identity-less ack).
			expect(batch.ok).toBe(true)
			expect(results.length).toBe(N)
			expect(new Set(results.map((r) => r.jobId))).toEqual(new Set(ids))

			// The identities that settled BEFORE the switch carry OWNER_A's evidence.
			for (let i = 0; i < K; i += 1) {
				const entry = results.find((r) => r.jobId === ids[i])
				expect(entry?.ok).toBe(true)
				expect(entry?.state).toBe("exited")
			}
			// The identities observed AFTER the switch are NOT falsely settled under
			// OWNER_B: they come back unresolved, preserving their identity.
			for (let i = K; i < N; i += 1) {
				const entry = results.find((r) => r.jobId === ids[i])
				expect(entry?.ok).toBe(false)
				expect(entry?.error).toContain("unknown_job")
			}

			// EXACT ownership preservation: OWNER_A still holds exactly the
			// unresolved obligations; OWNER_B holds none (it cannot drain A's work).
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(OWNER_A.sessionId, OWNER_A.taskId)).toBe(N - K)
			expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(OWNER_A.sessionId, OWNER_A.taskId)).toEqual(
				ids.slice(K),
			)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(OWNER_B.sessionId, OWNER_B.taskId)).toBe(0)
		} finally {
			notifyCoordinator.dispose()
			await manager.dispose()
		}
	})

	it("INTERRUPTION mid-batch: one interrupted observation does not discard already-produced evidence; partial outcome is truthful", async () => {
		const { notifyCoordinator, manager, makeTool } = makeHarness()
		try {
			const N = 5
			const INTERRUPT_AT = 2
			const ids = seed(N, notifyCoordinator, OWNER_A)
			const statusTool = makeTool(() => OWNER_A)

			// Model an interruption that surfaces as a thrown error from ONE
			// identity's observation (e.g. the turn was cancelled mid-batch).
			const original = notifyCoordinator.consumeTerminalReceipt.bind(notifyCoordinator)
			vi.spyOn(notifyCoordinator, "consumeTerminalReceipt").mockImplementation((input) => {
				if (input.jobId === ids[INTERRUPT_AT]) {
					throw new Error("interrupted mid-batch")
				}
				return original(input)
			})

			// The batch MUST NOT reject and strand the whole turn: it returns a
			// truthful partial result set.
			const out = (await statusTool.execute({ allOutstanding: true }, {
				sessionId: OWNER_A.sessionId,
				agentId: "test-agent",
				iteration: 1,
			})) as CommandStatusOutput[]
			const batch = out[0] as BatchResult
			const results = batch.results ?? []

			expect(batch.ok).toBe(true)
			expect(results.length).toBe(N)
			expect(new Set(results.map((r) => r.jobId))).toEqual(new Set(ids))

			// Already-produced evidence for the identities observed BEFORE (and
			// after) the interruption is preserved and delivered to the model.
			for (const i of [0, 1, 3, 4]) {
				const entry = results.find((r) => r.jobId === ids[i])
				expect(entry?.ok).toBe(true)
				expect(entry?.state).toBe("exited")
			}
			// The interrupted identity reports its failure truthfully and keeps its
			// identity; its obligation is NOT falsely consumed.
			const interrupted = results.find((r) => r.jobId === ids[INTERRUPT_AT])
			expect(interrupted?.ok).toBe(false)
			expect(interrupted?.error).toContain("interrupted mid-batch")

			// Only the interrupted identity's obligation remains outstanding.
			expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(OWNER_A.sessionId, OWNER_A.taskId)).toEqual([
				ids[INTERRUPT_AT],
			])
		} finally {
			notifyCoordinator.dispose()
			await manager.dispose()
		}
	})
})

