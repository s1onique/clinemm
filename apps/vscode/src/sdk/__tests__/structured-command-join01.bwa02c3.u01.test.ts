/**
 * ACT-CLINEMM-VTK-BWA-02-C3 — U01 MANDATORY RUNTIME DISCRIMINATOR.
 *
 * THE DISCREPANCY UNDER TEST
 * --------------------------
 * C2's verified Dafny model `EnablesContinuation(p)` admits only `Terminal`
 * and `Interrupted`; `Unavailable` is settled for publication but CANNOT
 * continue. The production join seam throws an explicit unavailable error in
 * the `join_unavailable` arm. C1's C03 witness showed only a tool failure
 * result (`success:false`) — NOT whether `AgentRuntime` admits a next provider
 * request after that error reaches the conversation.
 *
 * This witness EXECUTES the real question through REAL AgentRuntime + scripted
 * AgentModel transport (each `stream()` = one provider dispatch) + REAL
 * `run_commands` + REAL `CommandJobManager` (current production terminal
 * authority) + controlled supervisor.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real runtime + real command lifecycle;
 * scripted transport, controlled supervisor). NOT a live model run.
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

let pidCounter = 996000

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
		if (!step) throw new Error("BWA02C3_U01: no scripted provider step available")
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
			toolCallId: "tc-run-u01",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function recoveryStep(): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "observed-unavailable" },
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

interface Arm {
	manager: CommandJobManager
	scripted: ScriptedModel
	runtime: AgentRuntime
	spawned: FakeHandle[]
	observations: unknown[]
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
			throw new Error("foreground terminal not used in the BWA-02-C3 U01 witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundJoinMode: joinMode,
	}) as unknown as AgentTool
	const observations: unknown[] = []
	const scripted = new ScriptedModel(steps)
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

describe("ACT-CLINEMM-VTK-BWA-02-C3 — U01 runtime unavailable/recovery discriminator", () => {
	it("U01-UNAVAILABLE: an injected unknown_job at the real awaitTerminal authority admits the runtime's error-recovery request without claiming a terminal fact or success, and without implicit detach/relaunch", async () => {
		const arm = makeArm("join", [runCommandsStep({ commands: ["echo u01-unavailable"] }), recoveryStep])
		const handle = await waitForSpawnCount(arm, 1)
		// Inject the unavailable outcome at the real authority seam. The join
		// branch awaits manager.awaitTerminal({ jobId: start.jobId }); this is
		// the structurally-defensive unknown_job contract of awaitTerminal.
		const spy = vi.spyOn(arm.manager, "awaitTerminal").mockResolvedValueOnce({
			ok: false,
			code: "unknown_job",
		})
		// Cross the soft wait budget so the join branch is taken.
		await sleep(200)
		// The unavailable error path must resolve: the runtime admits a NEXT
		// provider request (error recovery) rather than terminating silently.
		await waitForDispatchCount(arm, 2)
		await arm.runPromise
		spy.mockRestore()

		expect(arm.scripted.requests.length, "runtime admitted an error-recovery provider request after unavailable").toBe(2)
		expect(arm.spawned.length, "one launch only; unavailable never relaunches").toBe(1)

		// The next-request payload carries the explicit unavailable error and
		// must NOT carry a fabricated success or a running envelope.
		const payload = toolResultText(arm.scripted.requests[1])
		expect(payload, "unavailable error surfaced to the model").toMatch(/Structured command join outcome unavailable/)
		expect(payload, "no running envelope on the unavailable path").not.toContain('\\"status\\":\\"running\\"')
		expect(payload, "no success claim on the unavailable path").not.toMatch(/\\"success\\":true/)

		// Ownership: the fixture process is still live; the job remains reachable
		// through the manager active set (no silent ownership release).
		const liveJobIds = arm.manager.getActiveJobIds()
		expect(liveJobIds.length, "ownership remains reachable after unavailable").toBe(1)
		const liveId = liveJobIds[0]
		expect(typeof liveId).toBe("string")
		if (typeof liveId === "string") {
			expect(arm.manager.isJobActive(liveId), "joined job still active in manager").toBe(true)
		}

		// Fixture cleanup: resolve the live fixture process so no live process
		// survives; observe ownership disposal afterwards.
		handle.stdout = "u01-cleanup\n"
		handle.resolveExit(0)
		await sleep(30)
		for (const id of liveJobIds) {
			expect(arm.manager.isJobActive(id), "fixture cleanup released the active job").toBe(false)
		}
	})

	it("U01-SUCCESS control: a real terminal result yields exactly one post-terminal continuation consuming the terminal fact", async () => {
		const arm = makeArm("join", [runCommandsStep({ commands: ["echo u01-success"] }), recoveryStep])
		const handle = await waitForSpawnCount(arm, 1)
		await sleep(200)
		expect(arm.scripted.requests.length, "no provider dispatch while the joined invocation is unresolved").toBe(1)
		handle.stdout = "u01-success-done\n"
		handle.resolveExit(0)
		await waitForDispatchCount(arm, 2)
		await arm.runPromise
		expect(arm.scripted.requests.length, "exactly one post-terminal continuation").toBe(2)
		expect(arm.spawned.length, "one launch only").toBe(1)
		const payload = toolResultText(arm.scripted.requests[1])
		expect(payload, "terminal output consumed by the continuation").toContain("u01-success-done")
	})

	it("U01-CANCELLATION control: a caller abort on the joined invocation yields a truthful cancelled failure, not a running envelope or success", async () => {
		const arm = makeArm("join", [runCommandsStep({ commands: ["echo u01-cancel"] }), recoveryStep])
		await waitForSpawnCount(arm, 1)
		await sleep(150)
		const liveBefore = arm.manager.getActiveJobIds().length
		expect(liveBefore, "one joined job is active before cleanup").toBe(1)
		const jobId = arm.manager.getActiveJobIds()[0]
		expect(typeof jobId).toBe("string")
		if (typeof jobId === "string") {
			await arm.manager.cancel({ jobId })
		}
		await waitForDispatchCount(arm, 2)
		await arm.runPromise
		expect(arm.scripted.requests.length, "cancellation resolves to one continuation").toBe(2)
		expect(arm.spawned.length, "cancellation never relaunches").toBe(1)
		const payload = toolResultText(arm.scripted.requests[1])
		expect(payload, "cancellation surfaced truthfully").toMatch(/cancel/i)
		expect(payload, "no running envelope after cancellation").not.toContain('\\"status\\":\\"running\\"')
	})
})
