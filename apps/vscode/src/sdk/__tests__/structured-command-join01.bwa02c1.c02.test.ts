/**
 * ACT-CLINEMM-VTK-BWA-02-C1 — C02 scripted-provider runtime witness.
 *
 * REAL AgentRuntime + scripted AgentModel transport (each `stream()` call IS
 * one provider dispatch) + REAL `run_commands` tool + REAL `CommandJobManager`
 * + controlled supervisor. Proves the provider-admission discriminator:
 *
 *   YIELD arm: the running envelope is model-visible, so the runtime admits
 *              the NEXT provider dispatch while the command is still running
 *              (the polling proposal can reach dispatch).
 *   JOIN arm : no dispatch is admitted before the terminal outcome; the
 *              single continuation consumes the terminal result.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real runtime + real command lifecycle;
 * scripted transport). NOT a live model run, and it does NOT claim a real
 * model would choose to poll — only that the yield path permits it while the
 * joined path cannot reach it before terminal.
 */
import { AgentRuntime } from "@cline/agents"
import type { SupervisableShellProcess } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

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
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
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

let pidCounter = 995000

interface FakeHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}

function fakeSupervisor(): FakeHandle {
	const pid = ++pidCounter
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = (code) => resolve({ exitCode: code, signal: null })
	})
	const handle: FakeHandle = {
		resolveExit,
		stdout: "",
		supervisor: Object.freeze({
			exit: exitPromise as unknown as Promise<never>,
			pid,
			pgid: pid,
			killTree: async () => {},
			terminateTree: async () => {
				resolveExit(0)
				return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
			},
			stdoutSnapshot: () => ({ text: handle.stdout, totalChars: handle.stdout.length, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		}),
	}
	return handle
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("BWA02C1_C02: no scripted provider step available")
		const events = step()
		return (async function* () {
			for await (const event of events) yield event
		})()
	}
}

function runCommandsStep(input: Record<string, unknown>): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: "tc-run-1",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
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

function observeTool(tool: AgentTool, observations: unknown[]): AgentTool {
	return {
		...tool,
		async execute(input: unknown, context: unknown) {
			const output = await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, context)
			observations.push(output)
			return output
		},
	} as AgentTool
}

interface RuntimeArm {
	manager: CommandJobManager
	scripted: ScriptedModel
	runtime: AgentRuntime
	spawned: FakeHandle[]
	observations: unknown[]
	runPromise: Promise<unknown>
}

function makeArm(joinMode: "yield" | "join"): RuntimeArm {
	const spawned: FakeHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: () => {
			const handle = fakeSupervisor()
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)
	const runTool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C1 C02 witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundJoinMode: joinMode,
	}) as unknown as AgentTool
	const observations: unknown[] = []
	const scripted = new ScriptedModel([runCommandsStep({ commands: ["echo c02-probe"] }), finishStep])
	const runtime = new AgentRuntime({
		model: scripted,
		tools: [observeTool(runTool, observations)],
		maxIterations: 6,
	} as never)
	return {
		manager,
		scripted,
		runtime,
		spawned,
		observations,
		runPromise: runtime.run("run the probe command and report"),
	}
}

async function waitForSpawnCount(arm: RuntimeArm, count: number): Promise<FakeHandle> {
	for (let i = 0; i < 800; i++) {
		const found = arm.spawned[count - 1]
		if (found) return found
		await sleep(5)
	}
	throw new Error(`expected ${count} spawned supervisor(s), saw ${arm.spawned.length}`)
}

async function waitForDispatchCount(arm: RuntimeArm, count: number): Promise<void> {
	for (let i = 0; i < 800; i++) {
		if (arm.scripted.requests.length >= count) return
		await sleep(5)
	}
	throw new Error(`expected ${count} provider dispatch(es), saw ${arm.scripted.requests.length}`)
}

describe("ACT-CLINEMM-VTK-BWA-02-C1 — C02 scripted-provider polling discriminator", () => {
	it("JOIN: a pending joined invocation admits NO provider dispatch before the terminal outcome; one post-terminal continuation consumes it", async () => {
		const arm = makeArm("join")
		const handle = await waitForSpawnCount(arm, 1)
		// Cross the soft wait threshold while the command is still running.
		await sleep(200)
		expect(arm.scripted.requests.length, "no provider dispatch admitted while the joined invocation is unresolved").toBe(1)
		expect(arm.observations.length, "the joined tool call has not resolved yet").toBe(0)
		handle.stdout = "c02-join-done\n"
		handle.resolveExit(0)
		await waitForDispatchCount(arm, 2)
		await arm.runPromise
		expect(arm.scripted.requests.length, "exactly one post-terminal continuation").toBe(2)
		expect(arm.spawned.length, "one launch only").toBe(1)
	})

	it("YIELD: the running envelope is model-visible, so the next provider dispatch is admitted while the command is still running", async () => {
		const arm = makeArm("yield")
		const handle = await waitForSpawnCount(arm, 1)
		// The yield arm returns the running envelope after its soft budget, so
		// the runtime admits the next provider dispatch BEFORE we resolve exit.
		await waitForDispatchCount(arm, 2)
		expect(arm.spawned.length, "one launch only; the second dispatch did not relaunch the command").toBe(1)
		handle.stdout = "c02-yield-done\n"
		handle.resolveExit(0)
		await arm.runPromise
		expect(arm.scripted.requests.length, "yield admitted a continuation without a terminal outcome").toBe(2)
		// the first observation is the running envelope
		const first = arm.observations[0]
		const firstEntries = Array.isArray(first) ? first : [first]
		expect(
			firstEntries.some((e) => (e as { result?: string })?.result?.includes('"status":"running"') ?? false),
			"yield exposes the running envelope to the model",
		).toBe(true)
	})
})
