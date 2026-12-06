/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W4 GREEN
 *
 * Deterministic, ZERO-PROVIDER-INFERENCE qualification of the W3 bounded
 * repair: a SINGLE `command_status({ allOutstanding: true })` call observes and
 * settles EVERY genuinely-outstanding owned terminal identity through the
 * existing per-job Path B/C settlement, returning one entry per identity.
 *
 * This turns the W1 RED (O(N) model-facing observation operations + truncated /
 * inaccessible prompt tail) GREEN: the drain is ONE model-facing operation, and
 * every identity is named in the result (no inaccessible tail).
 *
 * Real seams only: `BackgroundNotifyCoordinator` + `CommandJobManager` (real) +
 * `createCommandStatusTool` (real tool, including the new batch input).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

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
})

const SESSION = "session-hce01-w4"
const TASK = "task-hce01-w4"

function jobId(i: number): string {
	return `job_hce01_${String(i).padStart(4, "0")}_aaaaaaaaaa`
}

function makeHarness(): {
	notifyCoordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	statusTool: ReturnType<typeof createCommandStatusTool>
} {
	let now = 0
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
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
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
	})
	return { notifyCoordinator, manager, statusTool }
}

/**
 * Seed `n` genuinely-outstanding owned terminal identities: a non-notify
 * observation (registered at launch in production) PLUS a compact terminal
 * receipt (the terminal classification the host already recorded). The single
 * `command_status` Path B/C drain then settles each through the canonical
 * existing path. This mirrors a real fire-and-forget terminal fact.
 */
function seed(n: number, coord: BackgroundNotifyCoordinator): string[] {
	const ids: string[] = []
	for (let i = 0; i < n; i += 1) {
		const jid = jobId(i)
		coord.recordNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
		coord.recordTerminalReceipt({
			jobId: jid,
			sessionId: SESSION,
			taskId: TASK,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		ids.push(jid)
	}
	return ids
}

const CARDINALITIES = [1, 16, 64, 128, 256] as const

describe("HCE-01 W4 — GREEN: one batch command_status drains N outstanding identities", () => {
	for (const N of CARDINALITIES) {
		it(`N=${N}: a single allOutstanding call settles every identity, one result per identity`, async () => {
			const { notifyCoordinator, manager, statusTool } = makeHarness()
			try {
				const ids = seed(N, notifyCoordinator)
				expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(N)

				// ONE model-facing observation operation.
				const out = (await statusTool.execute(
					{ allOutstanding: true },
					{
						sessionId: SESSION,
						agentId: "test-agent",
						iteration: 1,
					},
				)) as Array<{ ok: boolean; allOutstanding?: true; results?: Array<{ jobId?: string; ok: boolean }> }>

				expect(out[0]?.ok).toBe(true)
				expect(out[0]?.allOutstanding).toBe(true)
				const results = out[0]?.results ?? []
				// Per-identity disposition — no count-only acknowledgement.
				expect(results.length).toBe(N)
				const resultIds = results.map((r) => r.jobId)
				expect(new Set(resultIds)).toEqual(new Set(ids))
				for (const r of results) expect(r.ok).toBe(true)

				// The whole outstanding set is drained.
				expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
				expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])
			} finally {
				notifyCoordinator.dispose()
				await manager.dispose()
			}
		})
	}

	it("ABLATION: without the batch path, draining N=256 requires O(N) single-job operations", async () => {
		const { notifyCoordinator, manager, statusTool } = makeHarness()
		try {
			const N = 256
			const ids = seed(N, notifyCoordinator)
			let singleJobOps = 0
			const half = ids.slice(0, N / 2)
			for (const jid of half) {
				singleJobOps += 1
				await statusTool.execute(
					{ jobId: jid, waitMs: 0 },
					{
						sessionId: SESSION,
						agentId: "test-agent",
						iteration: 1,
					},
				)
			}
			expect(singleJobOps).toBe(N / 2)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(N / 2)
			let batchOps = 0
			batchOps += 1
			await statusTool.execute(
				{ allOutstanding: true },
				{
					sessionId: SESSION,
					agentId: "test-agent",
					iteration: 1,
				},
			)
			expect(batchOps).toBe(1)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			expect(singleJobOps + batchOps).toBeLessThan(N)
		} finally {
			notifyCoordinator.dispose()
			await manager.dispose()
		}
	})

	it("PARTIAL BATCH FAILURE: an unresolvable identity fails alone; siblings still settle", async () => {
		const { notifyCoordinator, manager, statusTool } = makeHarness()
		try {
			const good1 = jobId(0)
			const good2 = jobId(1)
			const bad = jobId(2)
			for (const jid of [good1, good2]) {
				notifyCoordinator.recordNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
				notifyCoordinator.recordTerminalReceipt({
					jobId: jid,
					sessionId: SESSION,
					taskId: TASK,
					terminalState: "exited",
					exitCode: 0,
					reason: undefined,
					isContainmentFailed: false,
				})
			}
			notifyCoordinator.recordNonNotifyTerminalObservation({ jobId: bad, sessionId: SESSION, taskId: TASK })

			const out = (await statusTool.execute(
				{ allOutstanding: true },
				{
					sessionId: SESSION,
					agentId: "test-agent",
					iteration: 1,
				},
			)) as Array<{ ok: boolean; results?: Array<{ jobId?: string; ok: boolean }> }>
			const results = out[0]?.results ?? []
			expect(results.length).toBe(3)
			const byId = new Map(results.map((r) => [r.jobId, r.ok]))
			expect(byId.get(good1)).toBe(true)
			expect(byId.get(good2)).toBe(true)
			expect(byId.get(bad)).toBe(false)
			expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([bad])
		} finally {
			notifyCoordinator.dispose()
			await manager.dispose()
		}
	})

	it("IDEMPOTENT + ZERO PROVIDER: a second batch after full drain is a no-op with empty results", async () => {
		const { notifyCoordinator, manager, statusTool } = makeHarness()
		try {
			seed(64, notifyCoordinator)
			const first = (await statusTool.execute(
				{ allOutstanding: true },
				{
					sessionId: SESSION,
					agentId: "test-agent",
					iteration: 1,
				},
			)) as Array<{ ok: boolean; results?: unknown[] }>
			expect((first[0]?.results ?? []).length).toBe(64)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			const second = (await statusTool.execute(
				{ allOutstanding: true },
				{
					sessionId: SESSION,
					agentId: "test-agent",
					iteration: 1,
				},
			)) as Array<{ ok: boolean; results?: unknown[] }>
			expect(second[0]?.ok).toBe(true)
			expect(second[0]?.results ?? []).toEqual([])
		} finally {
			notifyCoordinator.dispose()
			await manager.dispose()
		}
	})
})
