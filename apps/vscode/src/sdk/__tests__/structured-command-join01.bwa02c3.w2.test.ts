/**
 * ACT-CLINEMM-VTK-BWA-02-C3 — W2 runtime composition campaign.
 * Q01 / Q03 / Q13 — the provider-admission discriminator with a HARMLESS
 * MONITORING TOOL proposal when a running envelope is visible.
 *
 * REAL AgentRuntime + scripted AgentModel transport (each `stream()` = one
 * provider dispatch) + REAL `run_commands` + REAL `command_status` monitoring
 * tool + REAL `CommandJobManager` + controlled supervisor.
 *
 * YIELD arm: the running envelope is model-visible, so the runtime ADMITS the
 *            monitoring proposal while the command is still running, and the
 *            real `command_status` executes against the live job id.
 * JOIN arm : no provider dispatch is admitted before the terminal outcome, so
 *            the monitoring proposal CANNOT be dispatched before terminal; the
 *            single post-terminal continuation consumes the terminal result.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real runtime + real command lifecycle;
 * scripted transport, controlled supervisor). NOT a live model run.
 */
import { AgentRuntime } from "@cline/agents"
import type { SupervisableShellProcess } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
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

let pidCounter = 997000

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
		if (!step) throw new Error("BWA02C3_W2: no scripted provider step available")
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
			toolCallId: "tc-run-w2",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function monitoringProposalStep(getJobId: () => string | undefined): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: "tc-monitor-w2",
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: getJobId() ?? "unknown-job", waitMs: 0 }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

const finishStep: () => AgentModelEvent[] = () => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
]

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

interface Arm {
	manager: CommandJobManager
	scripted: ScriptedModel
	runtime: AgentRuntime
	spawned: FakeHandle[]
	runObservations: unknown[]
	monitorObservations: unknown[]
	runPromise: Promise<unknown>
}

function makeArm(joinMode: "yield" | "join", steps: Array<() => AgentModelEvent[]>): Arm {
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
			throw new Error("foreground terminal not used in the BWA-02-C3 W2 witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundJoinMode: joinMode,
	}) as unknown as AgentTool
	const monitorTool = createCommandStatusTool(manager)
	const runObservations: unknown[] = []
	const monitorObservations: unknown[] = []
	const scripted = new ScriptedModel(steps)
	const runtime = new AgentRuntime({
		model: scripted,
		tools: [observeTool(runTool, runObservations), observeTool(monitorTool, monitorObservations)],
		maxIterations: 8,
	} as never)
	return {
		manager,
		scripted,
		runtime,
		spawned,
		runObservations,
		monitorObservations,
		runPromise: runtime.run("launch the probe and monitor it while it runs"),
	}
}

async function waitForSpawnCount(arm: Arm, count: number): Promise<FakeHandle> {
	for (let i = 0; i < 800; i++) {
		const found = arm.spawned[count - 1]
		if (found) return found
		await sleep(5)
	}
	throw new Error(`expected ${count} spawned supervisor(s), saw ${arm.spawned.length}`)
}

async function waitForDispatchCount(arm: Arm, count: number): Promise<void> {
	for (let i = 0; i < 800; i++) {
		if (arm.scripted.requests.length >= count) return
		await sleep(5)
	}
	throw new Error(`expected ${count} provider dispatch(es), saw ${arm.scripted.requests.length}`)
}

function toolResultText(request: AgentModelRequest): string {
	const parts: string[] = []
	for (const message of request.messages) {
		for (const part of message.content ?? []) {
			if ((part as { type?: string }).type === "tool-result") {
				parts.push(JSON.stringify(part))
			}
		}
	}
	return parts.join("\n")
}

function observationResultStrings(observation: unknown): string[] {
	const entries = Array.isArray(observation) ? observation : [observation]
	const out: string[] = []
	for (const entry of entries) {
		const result = (entry as { result?: unknown })?.result
		if (typeof result === "string") out.push(result)
	}
	return out
}

function extractJobIdFromResult(result: string): string | undefined {
	try {
		const parsed = JSON.parse(result) as { jobId?: unknown }
		if (typeof parsed.jobId === "string") return parsed.jobId
	} catch {
		// fall through to the terminal identity line
	}
	const match = result.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)
	return match?.[1]
}

describe("ACT-CLINEMM-VTK-BWA-02-C3 — W2 Q01/Q03/Q13 monitoring-tool proposal discriminator", () => {
	it("Q01/Q03: YIELD admits a monitoring tool proposal while the command is still running; JOIN cannot dispatch it before terminal", async () => {
		// ---- YIELD arm: running envelope visible -> monitoring proposal admitted
		const yieldArm = makeArm("yield", [
			runCommandsStep({ commands: ["echo w2-yield-probe"] }),
			monitoringProposalStep(() => {
				const strings = observationResultStrings(yieldArm.runObservations[0])
				return strings.length > 0 ? extractJobIdFromResult(strings[0]) : undefined
			}),
			finishStep,
		])
		const yieldHandle = await waitForSpawnCount(yieldArm, 1)
		// The running envelope is model-visible; the runtime admits dispatch #2
		// (the monitoring proposal) BEFORE the command exits.
		await waitForDispatchCount(yieldArm, 2)
		expect(yieldArm.spawned.length, "yield: one launch only; monitoring never relaunches").toBe(1)
		// The yield observation is the running envelope carrying a job id.
		const yieldResults = observationResultStrings(yieldArm.runObservations[0])
		expect(yieldResults.length, "yield run_commands observation present").toBeGreaterThan(0)
		expect(yieldResults[0], "yield observation is the running envelope").toContain('"status":"running"')
		const yieldJobId = extractJobIdFromResult(yieldResults[0])
		expect(yieldJobId, "yield running envelope carries a job identity").toBeTruthy()
		// Let the story conclude.
		yieldHandle.stdout = "w2-yield-done\n"
		yieldHandle.resolveExit(0)
		await sleep(60)
		await yieldArm.runPromise
		expect(yieldArm.scripted.requests.length, "yield admitted the proposal before terminal").toBeGreaterThanOrEqual(2)
		expect(yieldArm.monitorObservations.length, "yield executed the monitoring proposal").toBeGreaterThanOrEqual(1)

		// ---- JOIN arm: no dispatch before terminal; monitoring proposal blocked
		const joinArm = makeArm("join", [
			runCommandsStep({ commands: ["echo w2-join-probe"] }),
			monitoringProposalStep(() => {
				const strings = observationResultStrings(joinArm.runObservations[0])
				return strings.length > 0 ? extractJobIdFromResult(strings[0]) : undefined
			}),
			finishStep,
		])
		const joinHandle = await waitForSpawnCount(joinArm, 1)
		await sleep(200)
		expect(joinArm.scripted.requests.length, "join: no provider dispatch admitted while unresolved").toBe(1)
		expect(joinArm.monitorObservations.length, "join: monitoring tool not dispatched before terminal").toBe(0)
		joinHandle.stdout = "w2-join-done\n"
		joinHandle.resolveExit(0)
		await waitForDispatchCount(joinArm, 2)
		await joinArm.runPromise
		expect(joinArm.spawned.length, "join: one launch only").toBe(1)
		const joinPayload = toolResultText(joinArm.scripted.requests[1])
		expect(joinPayload, "join continuation consumes the terminal output").toContain("w2-join-done")
	})

	it("Q13: joined path performs ZERO wait-related admissions and ZERO monitoring debits; exactly one intended terminal continuation, no duplicate wake", async () => {
		const arm = makeArm("join", [runCommandsStep({ commands: ["echo w2-join-q13"] }), finishStep])
		const handle = await waitForSpawnCount(arm, 1)
		await sleep(200)
		expect(arm.scripted.requests.length, "no wait-related admission before terminal").toBe(1)
		expect(arm.monitorObservations.length, "zero monitoring debits before terminal").toBe(0)
		handle.stdout = "w2-q13-done\n"
		handle.resolveExit(0)
		await waitForDispatchCount(arm, 2)
		await arm.runPromise
		expect(arm.spawned.length, "exactly one launch").toBe(1)
		expect(arm.scripted.requests.length, "exactly one intended terminal continuation").toBe(2)
	})
})
