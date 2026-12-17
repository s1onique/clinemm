/**
 * ACT-CLINEMM-VTK-BWA-02 — Structured Command Wait Authority (BWA-02)
 * W1 — executable discriminator: RED witness (R01) + positive controls (R02–R06).
 *
 * PRODUCTION SEAM UNDER TEST
 * --------------------------
 * The REAL `run_commands` tool (`createVscodeRunCommandsTool`) in `backgroundExec`
 * mode composed with the REAL `CommandJobManager`, the REAL
 * `BackgroundNotifyCoordinator` and the REAL `command_status` tool.
 * The supervisor is the incumbent deterministic `spawnFactory` seam (same
 * pattern as the RCNC/ACA production-seam witnesses), so the witness crosses
 * the REAL soft wait budget (`backgroundWaitBudgetMs: 50`) deterministically.
 *
 * POLICY ASSERTION (Arm B, scoped — see
 * `.factory/evidence/ACT-CLINEMM-VTK-BWA-02/recon.md` §5)
 * -----------------------------------------------------------------
 * When the host authorizes the scoped foreground join
 * (`backgroundJoinMode: "join"`), an ordinary invocation
 * (`notifyOnCompletion !== true`) that is still running at the soft wait budget
 * must join its OWN job's terminal outcome via the existing HOBA terminal
 * machinery instead of returning a running envelope. On the unchanged subject
 * the option does not exist and the tool returns the incumbent running
 * envelope — that is the RED of the NEW policy (not historical incident cause).
 *
 * Positive controls run against the same harness: explicit detach keeps the
 * running envelope (R02), the existing explicit `command_status(awaitTerminal)`
 * still works (R03), fast inline terminal semantics are conserved (R04),
 * cancellation across the threshold is truthful (R05), independent invocations
 * keep distinct identities (R06).
 */
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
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

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

vi.mock("@/services/telemetry/TelemetryService", () => ({
	TelemetryProviderFactory: { createProviders: () => [] },
	TelemetryService: {
		create: () => ({
			providers: [],
			shutdown: vi.fn(async () => undefined),
		}),
	},
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

let supervisorPidCounter = 980000

interface FakeSupervisorHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}

function fakeSupervisor(immediateExitCode: number | null = null, initialStdout = ""): FakeSupervisorHandle {
	const pid = ++supervisorPidCounter
	const pgid = pid
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = (code) => resolve({ exitCode: code, signal: null })
	})
	const handle: FakeSupervisorHandle = {
		resolveExit,
		stdout: initialStdout,
		supervisor: Object.freeze({
			exit: exitPromise as unknown as Promise<never>,
			pid,
			pgid,
			killTree: async () => {},
			terminateTree: async () => {
				resolveExit(0)
				return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
			},
			stdoutSnapshot: () => ({ text: handle.stdout, totalChars: handle.stdout.length, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		}),
	}
	if (immediateExitCode !== null) {
		resolveExit(immediateExitCode)
	}
	return handle
}

interface Harness {
	manager: CommandJobManager
	runTool: ReturnType<typeof createVscodeRunCommandsTool>
	spawned: FakeSupervisorHandle[]
	stateEvents: Array<{ running: boolean; jobId: string | undefined; terminalState?: string }>
}

const MANAGERS: CommandJobManager[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose()
		} catch {
			// best-effort cleanup of the test-created managers
		}
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function makeHarness(options: { joinMode?: "yield" | "join"; immediateExitCode?: number | null; stdout?: string } = {}): Harness {
	const spawned: FakeSupervisorHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: () => {
			const handle = fakeSupervisor(options.immediateExitCode ?? null, options.stdout ?? "")
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)
	const sessionId = "sess-bwa02"
	const taskId = "task-bwa02"
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const stateEvents: Harness["stateEvents"] = []
	const runTool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02 background witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId, taskId }),
		onBackgroundStateChange: (running, jobId, terminalState) => {
			stateEvents.push({ running, jobId, terminalState })
		},
		// The frozen host-authorized scoped mode. On the unchanged subject this
		// property is ignored (the option does not exist yet) → running envelope.
		backgroundJoinMode: options.joinMode ?? "yield",
	})
	return { manager, runTool, spawned, stateEvents }
}

interface ToolEntry {
	result?: string
	error?: string
	success?: boolean
}

async function launch(h: Harness, input: Record<string, unknown>): Promise<{ entry: ToolEntry; raw: string }> {
	const result = await h.runTool.execute(
		input as never,
		{
			agentId: "test-agent",
			conversationId: "conv-bwa02",
			iteration: 1,
		} as never,
	)
	const arr = Array.isArray(result) ? (result as ToolEntry[]) : []
	const entry = arr[0] ?? {}
	return { entry, raw: entry.result ?? "" }
}

async function waitForSpawned(h: Harness, count = 1): Promise<FakeSupervisorHandle> {
	for (let i = 0; i < 400; i++) {
		if (h.spawned.length >= count) {
			return h.spawned[count - 1]!
		}
		await sleep(5)
	}
	throw new Error(`expected ${count} spawned supervisor(s), saw ${h.spawned.length}`)
}

function extractJobId(raw: string): string | undefined {
	try {
		const parsed = JSON.parse(raw) as { jobId?: unknown }
		if (typeof parsed.jobId === "string") return parsed.jobId
	} catch {
		// not a JSON envelope — fall through to the terminal identity line
	}
	const match = raw.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)
	return match?.[1]
}

const MODEL_CONTEXT = {
	agentId: "test-agent",
	conversationId: "conv-bwa02",
	iteration: 1,
} as never

describe("ACT-CLINEMM-VTK-BWA-02 — structured command wait authority (W1)", () => {
	it("BWA02-R01 (RED): a host-authorized joined ordinary invocation returns no running envelope before its terminal outcome", async () => {
		const h = makeHarness({ joinMode: "join" })
		let settled = false
		const invocation = launch(h, { commands: ["echo joined-bwa02"] }).then((r) => {
			settled = true
			return r
		})
		const handle = await waitForSpawned(h)
		// Cross the REAL soft wait budget (50 ms) without a terminal outcome.
		await sleep(160)
		const settledAtThreshold = settled
		handle.stdout = "joined-bwa02-done\n"
		handle.resolveExit(0)
		const { entry, raw } = await invocation
		expect(settledAtThreshold, "the invocation must stay pending across the soft wait budget").toBe(false)
		expect(raw).not.toContain('"status":"running"')
		expect(raw).toContain("joined-bwa02-done")
		expect(raw).toContain("[command-job-id] cmd_")
		expect(entry.success).toBe(true)
		expect(h.spawned.length, "exactly one launch; no relaunch for waiting").toBe(1)
	})

	it("BWA02-R02: explicit detached invocation (notifyOnCompletion:true) keeps the running envelope and identity", async () => {
		const h = makeHarness({ joinMode: "join" })
		const { raw } = await launch(h, { commands: ["echo detached-bwa02"], notifyOnCompletion: true })
		const parsed = JSON.parse(raw) as Record<string, unknown>
		expect(parsed.status).toBe("running")
		expect(String(parsed.jobId)).toMatch(/^cmd_/)
		const handle = await waitForSpawned(h)
		handle.stdout = "detached-bwa02-done\n"
		handle.resolveExit(0)
		await sleep(30)
	})

	it("BWA02-R03: explicit command_status(awaitTerminal:true) remains a single host-owned terminal await", async () => {
		const h = makeHarness()
		const start = await h.manager.start({
			command: "echo status-bwa02",
			cwd: process.cwd(),
			waitBudgetMs: 0,
			executionDeadlineMs: 60_000,
		})
		expect(start.state).toBe("running")
		const handle = await waitForSpawned(h)
		const statusTool = createCommandStatusTool(h.manager)
		let settled = false
		const pending = (statusTool.execute as unknown as (input: unknown, context: unknown) => Promise<unknown>)(
			{ jobId: start.jobId, awaitTerminal: true },
			MODEL_CONTEXT,
		).then((r) => {
			settled = true
			return r
		})
		await sleep(120)
		expect(settled, "the await must not resolve while the job is still running").toBe(false)
		handle.stdout = "status-bwa02-done\n"
		handle.resolveExit(0)
		const result = await pending
		const text = JSON.stringify(result)
		expect(text).toContain("status-bwa02-done")
		expect(text).not.toContain('"state":"running"')
	})

	it("BWA02-R04: an invocation terminalizing before the soft threshold returns the inline terminal result", async () => {
		const h = makeHarness({ joinMode: "join", immediateExitCode: 0, stdout: "fast-bwa02-done\n" })
		const { entry, raw } = await launch(h, { commands: ["echo fast-bwa02"] })
		expect(raw).toContain("fast-bwa02-done")
		expect(raw).toContain("[command-job-id] cmd_")
		expect(raw).not.toContain('"status":"running"')
		expect(entry.success).toBe(true)
		expect(h.spawned.length).toBe(1)
	})

	it("BWA02-R05: cancellation across the join threshold yields a truthful cancelled outcome without duplicate publication", async () => {
		const h = makeHarness({ joinMode: "join" })
		let settledCount = 0
		const invocation = launch(h, { commands: ["echo cancel-race-bwa02"] }).then((r) => {
			settledCount += 1
			return r
		})
		await waitForSpawned(h)
		await sleep(160)
		expect(settledCount, "still pending at the soft threshold").toBe(0)
		const jobId = h.manager.getActiveJobIds()[0]
		expect(typeof jobId).toBe("string")
		await h.manager.cancel({ jobId: jobId!, origin: "other:bwa02-cancel-race" })
		const { entry, raw } = await invocation
		expect(entry.success).toBe(false)
		expect(`${entry.error ?? ""}${raw}`).toMatch(/cancel/i)
		expect(settledCount).toBe(1)
		const status = await h.manager.status({ jobId: jobId!, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (status.ok) {
			expect(status.snapshot.state).toBe("cancelled")
		}
		expect(h.spawned.length, "one launch only").toBe(1)
	})

	it("BWA02-R06: independent invocations keep distinct identities and concurrent terminal behavior", async () => {
		const h = makeHarness({ joinMode: "join" })
		const first = launch(h, { commands: ["echo first-bwa02"] })
		const firstHandle = await waitForSpawned(h, 1)
		const second = launch(h, { commands: ["echo second-bwa02"] })
		const secondHandle = await waitForSpawned(h, 2)
		secondHandle.stdout = "second-bwa02-done\n"
		secondHandle.resolveExit(0)
		const secondResult = await second
		expect(secondResult.raw).toContain("second-bwa02-done")
		expect(h.spawned.length).toBe(2)
		firstHandle.stdout = "first-bwa02-done\n"
		firstHandle.resolveExit(0)
		const firstResult = await first
		expect(firstResult.raw).toContain("first-bwa02-done")
		const firstId = extractJobId(firstResult.raw)
		const secondId = extractJobId(secondResult.raw)
		expect(firstId).toBeDefined()
		expect(secondId).toBeDefined()
		expect(firstId).not.toBe(secondId)
	})
})
