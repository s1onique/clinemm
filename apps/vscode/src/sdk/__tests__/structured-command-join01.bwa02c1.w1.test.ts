/**
 * ACT-CLINEMM-VTK-BWA-02-C1 — Structured Command Join Activation and
 * Qualification (BWA-02-C1) — W1 discriminator witnesses C01–C08 + activation.
 *
 * PRODUCTION SEAM UNDER TEST
 * --------------------------
 * REAL `createVscodeRunCommandsTool` (`backgroundExec`) + REAL
 * `CommandJobManager` + REAL `BackgroundNotifyCoordinator` + REAL
 * `command_status`/`cancel_command` tools. The supervisor is the incumbent
 * deterministic `spawnFactory` seam, so the witness crosses the REAL soft wait
 * budget (50 ms) deterministically.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real runtime/tool/manager; controlled
 * supervisor). NOT a live model run.
 */
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager, DEFAULT_EXECUTION_DEADLINE_MS } from "../command-job-manager"
import { createCancelCommandTool } from "../command-status-tool"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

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

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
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

let supervisorPidCounter = 990000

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

function makeHarness(
	options: {
		joinMode?: "yield" | "join"
		immediateExitCode?: number | null
		stdout?: string
		maxTerminalJobs?: number
		executionDeadlineMs?: number
	} = {},
): Harness {
	const spawned: FakeSupervisorHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		...(options.maxTerminalJobs !== undefined ? { maxTerminalJobs: options.maxTerminalJobs } : {}),
		spawnFactory: () => {
			const handle = fakeSupervisor(options.immediateExitCode ?? null, options.stdout ?? "")
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)
	const sessionId = "sess-bwa02c1"
	const taskId = "task-bwa02c1"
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
			throw new Error("foreground terminal not used in the BWA-02-C1 background witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: options.executionDeadlineMs ?? 60_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId, taskId }),
		onBackgroundStateChange: (running, jobId, terminalState) => {
			stateEvents.push({ running, jobId, terminalState })
		},
		backgroundJoinMode: options.joinMode ?? "join",
	})
	return { manager, runTool, spawned, stateEvents }
}

interface ToolEntry {
	result?: string
	error?: string
	success?: boolean
}

async function launch(
	h: Harness,
	input: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<{ entry: ToolEntry; raw: string }> {
	const context = {
		agentId: "test-agent",
		conversationId: "conv-bwa02c1",
		iteration: 1,
		...(signal ? { signal } : {}),
	} as never
	const result = await h.runTool.execute(input as never, context)
	const arr = Array.isArray(result) ? (result as ToolEntry[]) : []
	const entry = arr[0] ?? {}
	const raw = [entry.result, entry.error].filter((v): v is string => typeof v === "string" && v.length > 0).join("\n")
	return { entry, raw }
}

async function waitForSpawned(h: Harness, count = 1): Promise<FakeSupervisorHandle> {
	for (let i = 0; i < 400; i++) {
		const found = h.spawned[count - 1]
		if (found) {
			return found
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

describe("ACT-CLINEMM-VTK-BWA-02-C1 — structured command join (W1 C01–C08)", () => {
	it("C01: join stays pending across the soft threshold with ONE launch; yield admits the legitimate running-envelope continuation", async () => {
		// JOIN arm
		const joined = makeHarness({ joinMode: "join" })
		let joinSettled = false
		const joinInvocation = launch(joined, { commands: ["echo join-c01"] }).then((r) => {
			joinSettled = true
			return r
		})
		const joinHandle = await waitForSpawned(joined)
		await sleep(160) // cross the REAL 50 ms soft wait budget
		expect(joinSettled, "join invocation must stay pending across the soft budget").toBe(false)
		joinHandle.stdout = "join-c01-done\n"
		joinHandle.resolveExit(0)
		const joinResult = await joinInvocation
		expect(joinResult.raw).toContain("join-c01-done")
		expect(joinResult.raw).not.toContain('"status":"running"')
		expect(joined.spawned.length, "join: exactly one launch").toBe(1)

		// YIELD arm: identical supervisor, identical budget — the running
		// envelope is returned and the process keeps running under its job id.
		const yielded = makeHarness({ joinMode: "yield" })
		const { raw: yieldRaw } = await launch(yielded, { commands: ["echo yield-c01"] })
		const parsed = JSON.parse(yieldRaw) as { status?: string; jobId?: string }
		expect(parsed.status).toBe("running")
		expect(String(parsed.jobId)).toMatch(/^cmd_/)
		expect(yielded.spawned.length, "yield: exactly one launch").toBe(1)
		const yieldHandle = yielded.spawned[0]
		if (!yieldHandle) throw new Error("expected the yield arm to spawn one supervisor")
		yieldHandle.stdout = "yield-c01-done\n"
		yieldHandle.resolveExit(0)
		await sleep(30)
	})

	it("C03: an await non-OK result never falls through to the running envelope, never claims success, never guesses a terminal state", async () => {
		// unknown_job (fault injection at the manager authority boundary)
		const h1 = makeHarness({ joinMode: "join" })
		const spy1 = vi.spyOn(h1.manager, "awaitTerminal").mockResolvedValueOnce({ ok: false, code: "unknown_job" })
		const unknown = await launch(h1, { commands: ["echo unknown-c03"] })
		expect(unknown.entry.success, "unknown_job must not claim success").toBe(false)
		expect(unknown.raw, "unknown_job must reject truthfully, not return a running envelope").toMatch(
			/Structured command join outcome unavailable/,
		)
		expect(unknown.raw).not.toContain('"status":"running"')
		spy1.mockRestore()

		// await_interrupted (structurally unreachable from the production call
		// path — guarded explicitly so it cannot become an implicit detach)
		const h2 = makeHarness({ joinMode: "join" })
		const spy2 = vi.spyOn(h2.manager, "awaitTerminal").mockResolvedValueOnce({
			ok: false,
			code: "await_interrupted",
		})
		const interrupted = await launch(h2, { commands: ["echo interrupted-c03"] })
		expect(interrupted.entry.success).toBe(false)
		expect(interrupted.raw).toMatch(/Structured command join wait ended without a terminal outcome/)
		expect(interrupted.raw).not.toContain('"status":"running"')
		spy2.mockRestore()

		// Real permitted failure: hard deadline → truthful deadline outcome
		const h3 = makeHarness({ joinMode: "join", executionDeadlineMs: 150 })
		const deadline = await launch(h3, { commands: ["echo deadline-c03"] })
		expect(deadline.entry.success, "deadline is a truthful failure, not success").toBe(false)
		expect(deadline.raw).toMatch(/host execution deadline/)
		expect(deadline.raw).not.toContain('"status":"running"')
	})

	it("C04: terminal before/after wait registration and retention pressure produce the same correlated result with no duplicate wake", async () => {
		// Terminal BEFORE wait registration (fast path) — unchanged.
		const fast = makeHarness({ joinMode: "join", immediateExitCode: 0, stdout: "fast-c04\n" })
		const fastResult = await launch(fast, { commands: ["echo fast-c04"] })
		expect(fastResult.raw).toContain("fast-c04")
		expect(fast.spawned.length).toBe(1)

		// Terminal AFTER registration with retention pressure: a tiny terminal
		// FIFO evicts OTHER records, never the in-flight deferred.
		const pressure = makeHarness({ joinMode: "join", maxTerminalJobs: 1 })
		const joined = launch(pressure, { commands: ["echo pressure-c04"] })
		await waitForSpawned(pressure)
		await sleep(120)
		for (let i = 0; i < 3; i++) {
			await pressure.manager.start({
				command: `echo other-c04-${i}`,
				cwd: process.cwd(),
				waitBudgetMs: 0,
				executionDeadlineMs: 5_000,
			})
			const otherHandle = pressure.spawned[pressure.spawned.length - 1]
			if (!otherHandle) throw new Error("expected the pressure arm to spawn its other supervisor")
			otherHandle.resolveExit(0)
			await sleep(10)
		}
		const pressureHandle = pressure.spawned[0]
		if (!pressureHandle) throw new Error("expected the pressure arm to spawn its joined supervisor")
		pressureHandle.stdout = "pressure-c04-done\n"
		pressureHandle.resolveExit(0)
		const result = await joined
		expect(result.raw).toContain("pressure-c04-done")
		expect(result.raw).toContain("[command-job-id] cmd_")
		const exitedEvents = pressure.stateEvents.filter((e) => e.running === false && e.terminalState === "exited")
		expect(exitedEvents.length, "no duplicate terminal wake for the joined job").toBeLessThanOrEqual(1)
	})

	it("C05: caller abort (retained ownership) cancels the command truthfully with ONE authoritative disposition", async () => {
		const h = makeHarness({ joinMode: "join" })
		const controller = new AbortController()
		let settleCount = 0
		const invocation = launch(h, { commands: ["echo abort-c05"] }, controller.signal).then((r) => {
			settleCount += 1
			return r
		})
		await waitForSpawned(h)
		await sleep(120)
		expect(settleCount, "still pending at the soft threshold").toBe(0)
		controller.abort()
		const aborted = await invocation
		expect(aborted.entry.success, "abort is a truthful failure, not success").toBe(false)
		expect(aborted.raw).toMatch(/cancelled/i)
		expect(aborted.raw).not.toContain('"status":"running"')
		expect(settleCount).toBe(1)
		expect(h.spawned.length, "one launch only; abort never relaunches").toBe(1)
	})

	it("C07: concurrent joined + detached invocations preserve distinct identities and independent completion", async () => {
		const h = makeHarness({ joinMode: "join" })
		const joined = launch(h, { commands: ["echo join-c07"] })
		const joinedHandle = await waitForSpawned(h, 1)
		const detached = await launch(h, { commands: ["echo detach-c07"], notifyOnCompletion: true })
		const detachedParsed = JSON.parse(detached.raw) as { status?: string; jobId?: string }
		expect(detachedParsed.status).toBe("running")
		expect(detachedParsed.jobId).not.toBe(undefined)
		const detachedHandle = await waitForSpawned(h, 2)
		// detached terminalizes first — the joined one must stay pending
		detachedHandle.stdout = "detach-c07-done\n"
		detachedHandle.resolveExit(0)
		await sleep(20)
		joinedHandle.stdout = "join-c07-done\n"
		joinedHandle.resolveExit(0)
		const joinedResult = await joined
		expect(joinedResult.raw).toContain("join-c07-done")
		const joinedId = extractJobId(joinedResult.raw)
		expect(joinedId).toBeDefined()
		expect(joinedId).not.toBe(detachedParsed.jobId)
		expect(h.spawned.length).toBe(2)
	})

	it("C08: the model-facing cancel_command cancels a joined invocation truthfully (no unauthorized detach)", async () => {
		const h = makeHarness({ joinMode: "join" })
		let settleCount = 0
		const invocation = launch(h, { commands: ["echo cancel-c08"] }).then((r) => {
			settleCount += 1
			return r
		})
		await waitForSpawned(h)
		await sleep(120)
		expect(settleCount).toBe(0)
		const jobId = h.manager.getActiveJobIds()[0]
		expect(typeof jobId).toBe("string")
		const cancelTool = createCancelCommandTool(h.manager)
		await (cancelTool.execute as unknown as (input: unknown, context: unknown) => Promise<unknown>)(
			{ jobId },
			{ agentId: "test-agent", conversationId: "conv-bwa02c1", iteration: 1 },
		)
		const cancelled = await invocation
		expect(cancelled.entry.success, "cancel is a truthful failure, not success").toBe(false)
		expect(cancelled.raw).toMatch(/cancelled/i)
		expect(settleCount).toBe(1)
		const cancelledJobId = jobId
		if (typeof cancelledJobId !== "string") throw new Error("expected an active job id for C08")
		const status = await h.manager.status({ jobId: cancelledJobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (status.ok) {
			expect(status.snapshot.state).toBe("cancelled")
		}
	})

	it("C06: the production builder wires the wrapper ceiling to cover the manager deadline in join mode, and changes nothing in yield mode", async () => {
		const manager = new CommandJobManager({ spawnFactory: () => fakeSupervisor().supervisor })
		MANAGERS.push(manager)
		const build = async (backgroundJoinMode: "yield" | "join") =>
			createVscodeExtraTools({ getServers: () => [] } as never, {
				cwd: process.cwd(),
				getTerminalManager: () => ({}) as never,
				vscodeTerminalExecutionMode: "backgroundExec",
				backgroundJoinMode,
				commandJobManager: manager,
			})
		const joinTools = await build("join")
		const joinRun = joinTools.find((t) => t.name === "run_commands") as unknown as { timeoutMs?: number }
		expect(typeof joinRun.timeoutMs).toBe("number")
		// backgroundBashTimeoutMs = DEFAULT_EXECUTION_DEADLINE_MS + 60_000 and
		// the SDK wrapper ceiling is timeoutMs * 2.
		expect(
			Number(joinRun.timeoutMs),
			"join wrapper ceiling covers the manager deadline + settlement margin",
		).toBeGreaterThanOrEqual(DEFAULT_EXECUTION_DEADLINE_MS + 60_000)
		const yieldTools = await build("yield")
		const yieldRun = yieldTools.find((t) => t.name === "run_commands") as unknown as { timeoutMs?: number }
		expect(yieldRun.timeoutMs, "yield keeps the incumbent wrapper ceiling").toBe(60_000)
	})
})
