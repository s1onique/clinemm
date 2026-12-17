/**
 * ACT-CLINEMM-VTK-BWA-02-C4 — C4-02 / Q09: WRAPPER EXECUTION QUALIFICATION.
 *
 * The C1/C3 gap: C06 asserted the DECLARED wrapper ceiling (>= 660 s) but never
 * EXECUTED the builder -> wrapper -> managed-job chain across the incumbent
 * 30-second transport limit (`MAX_STATUS_WAIT_MS`). This witness EXECUTES it.
 *
 *   TARGET  — dogfood profile resolves `join`; the REAL production builder
 *             (`createVscodeExtraTools`) supplies the `run_commands` tool; the
 *             REAL SDK runtime dispatcher runs it against a REAL detached
 *             managed subprocess that outlives the 30 s transport limit. The
 *             joined invocation crosses the 30 s boundary, keeps the command's
 *             OWN execution deadline, and returns the truthful exit/output with
 *             ONE correlated continuation and ONE launch.
 *   TIMEOUT — the joined invocation's own deadline fires: truthful failure,
 *             never a running envelope, never success.
 *   CANCEL  — caller abort on an admitted join cancels the command truthfully
 *             with one authoritative disposition.
 *   STABLE  — the stable (yield) control keeps the incumbent 60 s wrapper
 *             ceiling and the running-envelope semantics.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real builder + real runtime dispatcher + real
 * CommandJobManager + real subprocess; scripted model transport). NOT a live
 * model run.
 */
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager, DEFAULT_EXECUTION_DEADLINE_MS, MAX_STATUS_WAIT_MS } from "../command-job-manager"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveStructuredCommandJoinMode,
} from "../dogfood-feature-activation"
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
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	resetDogfoodFeatureActivationProfile()
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("BWA02C4_Q09: no scripted provider step available")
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
			toolCallId: "tc-run-q09",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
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

function entryRaw(result: unknown): string {
	const arr = Array.isArray(result) ? result : [result]
	const entry = (arr[0] ?? {}) as { result?: string; error?: string }
	return [entry.result, entry.error].filter((v): v is string => typeof v === "string" && v.length > 0).join("\n")
}

interface BuiltArm {
	manager: CommandJobManager
	runTool: AgentTool
	declaredTimeoutMs: number | undefined
	backgroundJoinMode: "yield" | "join"
}

/**
 * Build the production tool chain: dogfood/stable profile -> join mode ->
 * REAL builder -> REAL run_commands tool with a REAL CommandJobManager.
 */
async function buildArm(options: {
	profile: "dogfood" | "stable"
	maxWaitBudgetMs?: number
	maxExecutionDeadlineMs?: number
}): Promise<BuiltArm> {
	const env =
		options.profile === "dogfood" ? ({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv) : ({} as NodeJS.ProcessEnv)
	applyDogfoodFeatureActivationProfile(env)
	const backgroundJoinMode = resolveStructuredCommandJoinMode("backgroundExec")
	const manager = new CommandJobManager({
		...(options.maxWaitBudgetMs !== undefined ? { maxWaitBudgetMs: options.maxWaitBudgetMs } : {}),
		...(options.maxExecutionDeadlineMs !== undefined ? { maxExecutionDeadlineMs: options.maxExecutionDeadlineMs } : {}),
	})
	MANAGERS.push(manager)
	const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C4 Q09 witness")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundJoinMode,
		commandJobManager: manager,
	})
	const runTool = tools.find((t) => t.name === "run_commands") as unknown as AgentTool
	expect(runTool, "the production builder supplies the run_commands tool").toBeTruthy()
	const declaredTimeoutMs = (runTool as unknown as { timeoutMs?: number }).timeoutMs
	return { manager, runTool, declaredTimeoutMs, backgroundJoinMode }
}

describe("ACT-CLINEMM-VTK-BWA-02-C4 — C4-02/Q09 builder -> wrapper -> managed job", () => {
	it("Q09 TARGET: the builder -> wrapper -> managed-job chain crosses the incumbent 30s transport limit with the original deadline preserved and truthful exit/output", async () => {
		const arm = await buildArm({ profile: "dogfood" })
		expect(arm.backgroundJoinMode, "dogfood + backgroundExec resolves join").toBe("join")

		// Declared ceiling: the join ceiling must exceed the incumbent 30 s
		// transport limit AND the command's own execution deadline. This is the
		// metadata half C1/C3 already had — the EXECUTION below is the new half.
		expect(Number(arm.declaredTimeoutMs), "join wrapper ceiling exceeds the incumbent 30 s transport limit").toBeGreaterThan(
			MAX_STATUS_WAIT_MS,
		)
		expect(
			Number(arm.declaredTimeoutMs),
			"join wrapper ceiling covers the command's own execution deadline",
		).toBeGreaterThanOrEqual(DEFAULT_EXECUTION_DEADLINE_MS)
		console.log(
			`BWA02C4_Q09_DECLARED ${JSON.stringify({
				declared_timeout_ms: arm.declaredTimeoutMs,
				transport_limit_ms: MAX_STATUS_WAIT_MS,
				execution_deadline_ms: DEFAULT_EXECUTION_DEADLINE_MS,
				join_mode: arm.backgroundJoinMode,
			})}`,
		)

		const scripted = new ScriptedModel([
			runCommandsStep({ commands: ["sleep 33; printf 'BWA02C4_Q09_TARGET_OK\\n'"] }),
			finishStep,
		])
		const runtime = new AgentRuntime({
			model: scripted,
			tools: [arm.runTool],
			maxIterations: 8,
		} as never)

		const startedAt = Date.now()
		await runtime.run("run the long probe and report")
		const elapsedMs = Date.now() - startedAt

		// The joined invocation REALLY crossed the incumbent 30 s limit.
		expect(elapsedMs, "the joined invocation crossed the 30 s transport limit").toBeGreaterThan(MAX_STATUS_WAIT_MS)
		expect(scripted.requests.length, "exactly one correlated terminal continuation").toBe(2)
		const continuation = toolResultText(scripted.requests[1])
		expect(continuation, "the truthful terminal output is delivered").toContain("BWA02C4_Q09_TARGET_OK")
		expect(continuation, "the joined result is terminal, not a running envelope").not.toContain('"status":"running"')
		expect(arm.manager.getActiveJobIds(), "no job is left running after the joined terminal").toHaveLength(0)
		console.log(
			`BWA02C4_Q09_TARGET ${JSON.stringify({
				elapsed_ms: elapsedMs,
				provider_dispatches: scripted.requests.length,
				transport_limit_ms: MAX_STATUS_WAIT_MS,
			})}`,
		)
	}, 180_000)

	it("Q09 TIMEOUT: the joined invocation's OWN execution deadline fires truthfully (no running envelope, no success, one launch)", async () => {
		const arm = await buildArm({
			profile: "dogfood",
			maxWaitBudgetMs: 50,
			maxExecutionDeadlineMs: 1_000,
		})
		expect(arm.backgroundJoinMode).toBe("join")
		const scripted = new ScriptedModel([runCommandsStep({ commands: ["sleep 30"] }), finishStep])
		const runtime = new AgentRuntime({ model: scripted, tools: [arm.runTool], maxIterations: 8 } as never)
		await runtime.run("run the probe that exceeds its own deadline")

		expect(scripted.requests.length, "one continuation after the truthful deadline").toBe(2)
		const continuation = toolResultText(scripted.requests[1])
		expect(continuation, "the deadline is reported truthfully").toMatch(/host execution deadline/i)
		expect(continuation, "the deadline outcome is not a running envelope").not.toContain('"status":"running"')
		expect(arm.manager.getActiveJobIds(), "the command was finalized by its own deadline").toHaveLength(0)
	}, 60_000)

	it("Q09 CANCEL: caller abort on an admitted join cancels the managed command truthfully with one disposition", async () => {
		const arm = await buildArm({ profile: "dogfood", maxWaitBudgetMs: 50 })
		expect(arm.backgroundJoinMode).toBe("join")
		const controller = new AbortController()
		let settleCount = 0
		const invocation = (arm.runTool.execute as unknown as (input: unknown, context: unknown) => Promise<unknown>)(
			{ commands: ["sleep 30"] },
			{ agentId: "test-agent", conversationId: "conv-q09", iteration: 1, signal: controller.signal },
		)
		const settled = invocation.then((result) => {
			settleCount += 1
			return entryRaw(result)
		})
		for (let i = 0; i < 400 && arm.manager.getActiveJobIds().length === 0; i++) await sleep(5)
		expect(arm.manager.getActiveJobIds().length, "the joined command is running before the abort").toBe(1)
		await sleep(150)
		expect(settleCount, "still pending before the abort").toBe(0)
		controller.abort()
		const raw = await settled
		expect(settleCount, "one authoritative disposition").toBe(1)
		expect(raw, "the cancellation is reported truthfully").toMatch(/cancelled/i)
		expect(raw, "the cancelled join is not a running envelope").not.toContain('"status":"running"')
		expect(arm.manager.getActiveJobIds(), "no job survives the cancelled join").toHaveLength(0)
	}, 60_000)

	it("Q09 STABLE CONTROL: the stable profile keeps the incumbent 60s wrapper ceiling and the running-envelope semantics", async () => {
		const arm = await buildArm({ profile: "stable", maxWaitBudgetMs: 50 })
		expect(arm.backgroundJoinMode, "stable profile resolves yield").toBe("yield")
		expect(Number(arm.declaredTimeoutMs), "stable keeps the incumbent 60 s wrapper ceiling").toBe(60_000)
		const raw = entryRaw(
			await (arm.runTool.execute as unknown as (i: unknown, c: unknown) => Promise<unknown>)(
				{ commands: ["sleep 2"] },
				{ agentId: "test-agent", conversationId: "conv-q09", iteration: 1 },
			),
		)
		expect(raw, "stable returns the incumbent running envelope").toContain('"status":"running"')
		const activeJobIds = arm.manager.getActiveJobIds()
		expect(activeJobIds.length, "the yielded command keeps running under its job id").toBe(1)
		const jobId = activeJobIds[0]
		if (typeof jobId !== "string") throw new Error("expected an active job id for the stable control")
		await arm.manager.cancel({ jobId })
	}, 60_000)
})
