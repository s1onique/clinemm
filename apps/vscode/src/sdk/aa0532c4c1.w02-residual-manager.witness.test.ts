/**
 * ACT-CLINEMM-AA-05-32-C4-C1-W02-RESIDUAL-EXECUTABLE-COMPOSITION-AND-CORRESPONDENCE-CLOSURE-01
 * W2 — B09 (terminal eviction) and B10 (repeated status without an extra start).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — a GENUINE `CommandJobManager` driven through its
 * documented test-only `spawnFactory` supervisor seam plus an in-test fixture
 * `sandboxBackendResolver` (the admitted DI seam from
 * `command-job-manager.sandbox-integration.test.ts`). No real OS process is created:
 * the fixture supervisor never spawns. The native containment backend stays UNPROVEN;
 * nothing here is a LIVE or native-enforcement claim.
 */
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "./background-notify-coordinator"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	// the sandbox is NOT disabled: the fixture backend below is the admitted DI seam
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "seatbelt"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

let supervisorPid = 430000

interface FixtureSupervisor {
	readonly process: SupervisableShellProcess
	readonly pid: number
	readonly pgid: number
}

/** An in-test fixture supervisor: NO OS process is ever created. `terminateTree`
 * resolves the exit promise, so the manager runs its NORMAL terminal transition. */
function fixtureSupervisor(payload: { stdoutText: string; stderrText: string }): FixtureSupervisor {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	const proc = Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: payload.stdoutText, totalChars: payload.stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: payload.stderrText, totalChars: payload.stderrText.length, dropped: false }),
	}) as unknown as SupervisableShellProcess
	return { process: proc, pid, pgid }
}

/** In-test FIXTURE sandbox backend injected through the documented DI seam. It
 * performs NO containment of its own and never launches anything: the supervisor is
 * the fixture above. It exists only so the manager's prepare() path is satisfied
 * without touching the real Seatbelt substrate. */
const fixtureBackend: SandboxBackend = {
	id: "aa0532c4c1-fixture-backend",
	async isAvailable() {
		return true
	},
	async prepare(input: { capability: CommandCapability; command: CommandInvocation }): Promise<SandboxPreparedInvocation> {
		return {
			executable: input.command.executable,
			args: [...input.command.args],
			cwd: input.command.cwd,
			env: { ...input.command.env },
			...(input.command.input !== undefined ? { input: input.command.input } : {}),
			envSemantics: "complete",
			backendId: "aa0532c4c1-fixture-backend",
			cleanup: async () => {},
		}
	},
}

const SESSION = "session-aa0532c4c1"
const TASK = "task-aa0532c4c1"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
}

interface LifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	jobState: string
	exitCode?: number | null
	signal?: string | null
}

/** Wire the production lifecycle->compact-receipt body onto the manager's sink
 * (`recordTerminalReceiptFromLifecycle` is exactly what
 * `SdkController.handleCommandJobLifecycle` calls for
 * `command_job_terminal_committed`). */
function attachLifecycleReceiptRecorder(manager: CommandJobManager, coordinator: BackgroundNotifyCoordinator): LifecycleEvent[] {
	const seen: LifecycleEvent[] = []
	;(manager as unknown as { onCommandJobLifecycle: (e: LifecycleEvent) => void }).onCommandJobLifecycle = (e) => {
		seen.push(e)
		recordTerminalReceiptFromLifecycle(coordinator, {
			...e,
			ownerSessionId: e.ownerSessionId ?? SESSION,
			ownerTaskId: e.ownerTaskId ?? TASK,
		})
	}
	return seen
}

describe("AA-05-32-C4-C1 W02 residual manager observations (SYNTHETIC_REAL)", () => {
	it("B09: cap=1 FIFO evicts the first terminal job; unknown_job + owner-matched compact receipt", async () => {
		const spawnCalls: string[] = []
		const manager = new CommandJobManager({
			maxTerminalJobs: 1,
			maxWaitBudgetMs: 50,
			spawnFactory: () => {
				spawnCalls.push(`fixture-launch-${spawnCalls.length + 1}`)
				return fixtureSupervisor({ stdoutText: "", stderrText: "" }).process
			},
			sandboxBackendResolver: async () => fixtureBackend,
			experimentalSandboxWorkspaceRoots: [process.cwd()],
		})
		const coordinator = makeCoordinator()
		const lifecycle = attachLifecycleReceiptRecorder(manager, coordinator)

		const a = await manager.start({
			command: "sleep 600",
			cwd: process.cwd(),
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		expect(a.state).toBe("running")
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })

		const b = await manager.start({
			command: "sleep 600",
			cwd: process.cwd(),
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		expect(b.state).toBe("running")
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })

		// independent fixture-launch count (fixture entries, NOT OS starts)
		expect(spawnCalls.length).toBe(2)
		expect(a.jobId).not.toBe(b.jobId)

		// resolve the terminal lifecycle through NORMAL manager transitions
		const cancelA = await manager.cancel({ jobId: a.jobId })
		expect(cancelA.ok).toBe(true)
		const cancelB = await manager.cancel({ jobId: b.jobId })
		expect(cancelB.ok).toBe(true)

		// first evicted, second retained
		const evicted = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)
		if (!evicted.ok) expect(evicted.code).toBe("unknown_job")
		const retained = await manager.status({ jobId: b.jobId, waitMs: 0 })
		expect(retained.ok).toBe(true)
		if (retained.ok) expect(retained.snapshot.state).toBe("cancelled")

		// the compact receipt exists for A (recorded at the terminal lifecycle seam)
		const receipts = (coordinator as unknown as { terminalReceipts: Map<string, unknown> }).terminalReceipts
		expect(receipts.has(a.jobId)).toBe(true)

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		})
		const result = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId: SESSION, agentId: "aa0532c4c1", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = result[0] as Record<string, unknown>
		expect(payload.ok).toBe(true)
		expect(payload.observation).toBe("evicted_receipt")
		expect(payload.outputRetained).toBe(false)
		expect(payload.state).toBe("cancelled")
		// NO fabricated stdout/stderr
		expect(payload.stdout).toBe("")
		expect(payload.stderr).toBe("")
		expect(payload.outputTruncated).toBe(false)

		// a FOREIGN observer is withheld
		const foreign = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId: "foreign-session", agentId: "aa0532c4c1", iteration: 1 },
		)) as Array<Record<string, unknown>>
		expect(foreign[0].ok).toBe(false)

		// an ABSENT receipt (unknown jobId) never fabricates one
		const absent = (await tool.execute(
			{ jobId: "cmd_absent_aa0532c4c1", waitMs: 0 },
			{ sessionId: SESSION, agentId: "aa0532c4c1", iteration: 1 },
		)) as Array<Record<string, unknown>>
		expect(absent[0].ok).toBe(false)

		expect(lifecycle.some((e) => e.event === "command_job_terminal_committed" && e.jobId === a.jobId)).toBe(true)

		await manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("B10: three reads of a retained terminal job never launch again and never mutate the terminal content", async () => {
		let launches = 0
		const PAYLOAD = "AA0532C4C1-B10-PAYLOAD"
		const manager = new CommandJobManager({
			maxTerminalJobs: 4,
			maxWaitBudgetMs: 50,
			spawnFactory: () => {
				launches += 1
				return fixtureSupervisor({ stdoutText: PAYLOAD, stderrText: "ERR-B10" }).process
			},
			sandboxBackendResolver: async () => fixtureBackend,
			experimentalSandboxWorkspaceRoots: [process.cwd()],
		})

		const job = await manager.start({
			command: "sleep 600",
			cwd: process.cwd(),
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		expect(job.state).toBe("running")
		expect(launches).toBe(1)

		const cancel = await manager.cancel({ jobId: job.jobId })
		expect(cancel.ok).toBe(true)

		const reads: Array<{ state: string; stdout: string; exitCode: unknown }> = []
		for (let i = 0; i < 3; i++) {
			const r = await manager.status({ jobId: job.jobId, waitMs: 0 })
			expect(r.ok).toBe(true)
			if (r.ok) {
				reads.push({ state: r.snapshot.state, stdout: r.snapshot.stdout, exitCode: r.snapshot.exitCode })
			}
		}
		expect(reads.length).toBe(3)
		expect(new Set(reads.map((x) => x.state)).size).toBe(1)
		expect(new Set(reads.map((x) => x.stdout)).size).toBe(1)
		expect(new Set(reads.map((x) => String(x.exitCode))).size).toBe(1)
		expect(reads[0].state).toBe("cancelled")
		expect(reads[0].stdout).toBe(PAYLOAD)
		// independent call-through counter at the spawnFactory entry
		expect(launches).toBe(1)

		await manager.dispose()
	}, 30_000)
})
