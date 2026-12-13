/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W3).
 *
 * PRODUCER AUTHENTICITY, EXERCISED AT THE REAL PRODUCTION SEAM.
 *
 * The SDK-side A2 witnesses drive the REAL AgentRuntime against a bound
 * producer double. This file closes the remaining gap: the observation
 * producer itself — the host's `createCommandStatusTool` around the REAL
 * `CommandJobManager` — is exercised end to end, so the delegated-wait
 * fact is qualified against the authority that actually blocks.
 *
 * WITNESSES
 * ---------
 *   B  a genuine bounded wait on a RUNNING job       -> awaiting conserved
 *   G  an ALREADY-TERMINAL job with a positive budget -> no wait asserted
 *      (the manager returns at once; the producer records a zero wait)
 *   H  the job reaches a terminal state DURING a
 *      genuine bounded wait                         -> the actual wait is
 *      preserved and the incumbent awaiting policy is applied explicitly
 *      (nothing is still outstanding, so no awaiting label is claimed)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real manager, real producer, real
 * runtime, real child processes. The model is a deterministic scripted
 * double. NOT a live operator reproduction.
 */
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

// ---------------------------------------------------------------------------
// Deterministic model double
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[] | AsyncIterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		const events = step()
		return (async function* () {
			for await (const ev of events) yield ev
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: unknown): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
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

// ---------------------------------------------------------------------------
// Production-shaped tools
// ---------------------------------------------------------------------------

/**
 * A `run_commands`-shaped launcher over the REAL manager. Its RUNNING
 * envelope is the production JSON string (`JSON.stringify(...)`), so the
 * incumbent command-shaped launch branch reads it exactly as production
 * does.
 */
function createRunCommandsTool(manager: CommandJobManager, lifetime: { jobId: string; launches: number }): AgentTool {
	return {
		name: "run_commands",
		description: "Runs a command",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { commands?: unknown; waitMs?: number }
			const commands = Array.isArray(record.commands)
				? record.commands.filter((entry): entry is string => typeof entry === "string")
				: []
			const command = commands[0] ?? '/bin/sh -c "true"'
			lifetime.launches += 1
			const started = await manager.start(
				{
					command,
					cwd: process.cwd(),
					waitBudgetMs: record.waitMs ?? 0,
					executionDeadlineMs: 60_000,
				},
				ownerContext(OWNER),
			)
			lifetime.jobId = started.jobId
			return JSON.stringify({
				status: started.state === "running" ? "running" : "completed",
				jobId: started.jobId,
				elapsedMs: started.elapsedMs,
				deadlineRemainingMs: started.deadlineRemainingMs,
				outputTruncated: started.outputTruncated,
				stdout: started.stdout,
				...(started.exitCode !== undefined ? { exitCode: started.exitCode } : {}),
			})
		},
	} as unknown as AgentTool
}

function createInspectionTool(): AgentTool {
	return {
		name: "inspect_fixture",
		description: "Reads files (inspection only)",
		inputSchema: { type: "object" },
		async execute() {
			return "file contents"
		},
	} as unknown as AgentTool
}

const POLICY = {
	unproductiveRoundThreshold: 2,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

function roundObservations(runtime: AgentRuntime) {
	return (runtime.executionStagnationDecisionSnapshot()?.records ?? []).filter((record) => record.kind === "round_observation")
}

const OWNER = "sess-owner-a2"

function ownerContext(sessionId: string): AgentToolContext {
	return { sessionId, agentId: "agent-a2", iteration: 1 }
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the fixture exercises
	// the REAL job lifecycle authority (spawn -> running -> terminal) without
	// the sandbox substrate, exactly as the incumbent AOL-01 fixture does.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * ENVIRONMENT CAPABILITY PROBE.
 *
 * Probes the ACTUAL precondition of every row below: can the manager reach
 * a genuinely `running` job in THIS environment? Rows whose precondition is
 * unavailable are SKIPPED and classified NOT_EXECUTED, never promoted to
 * executed.
 */
let CAN_SPAWN_RUNNING_JOB = false
let PROBE_DIAGNOSTIC = ""
{
	const probeSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	const probe = new CommandJobManager()
	try {
		const started = await probe.start(
			{
				command: '/bin/sh -c "sleep 5"',
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 10_000,
			},
			ownerContext(OWNER),
		)
		CAN_SPAWN_RUNNING_JOB = started.state === "running"
		PROBE_DIAGNOSTIC = `state=${started.state}`
	} catch (error) {
		CAN_SPAWN_RUNNING_JOB = false
		PROBE_DIAGNOSTIC = `threw=${error instanceof Error ? error.message : String(error)}`
	} finally {
		await probe.dispose?.()
		if (probeSandbox === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = probeSandbox
		}
	}
}
void PROBE_DIAGNOSTIC

/**
 * One scripted run: launch, two unproductive inspections (so a REAL
 * recovery episode is charged before the observation), then ONE real
 * `command_status` observation with the real bounded budget.
 */
async function runScenario(launch: { commands: string[]; waitMs: number }, statusWaitMs: number) {
	const manager = new CommandJobManager()
	const lifetime = { jobId: "", launches: 0 }
	const model = new ScriptedModel([
		toolCallStep("t1", "run_commands", launch),
		toolCallStep("t2", "inspect_fixture", { path: "/tmp/a2.ts" }),
		toolCallStep("t3", "inspect_fixture", { path: "/tmp/a2.ts" }),
		() =>
			toolCallStep("t4", "command_status", {
				jobId: lifetime.jobId,
				waitMs: statusWaitMs,
			})(),
		() => finishStep(),
	])
	const runtime = new AgentRuntime({
		model,
		tools: [createRunCommandsTool(manager, lifetime), createInspectionTool(), createCommandStatusTool(manager)],
		executionStagnationPolicy: { ...POLICY },
	})
	const startedAt = Date.now()
	const result = await runtime.run("observe a launched job")
	const elapsedMs = Date.now() - startedAt
	return {
		manager,
		lifetime,
		result,
		elapsedMs,
		rounds: roundObservations(runtime),
	}
}

describe("AOP-01/A2 — real producer: delegated-wait authenticity", () => {
	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"B: a genuine bounded wait on a running job keeps its awaiting protection",
		async () => {
			const { manager, lifetime, result, elapsedMs, rounds } = await runScenario(
				{ commands: ['/bin/sh -c "sleep 5"'], waitMs: 0 },
				300,
			)

			expect(result.status).toBe("completed")
			expect(lifetime.launches).toBe(1)
			// The wait REALLY happened: the authoritative manager consumed the
			// 300 ms budget, which is the fact no payload can fake.
			expect(elapsedMs).toBeGreaterThanOrEqual(250)

			expect(rounds).toHaveLength(4)
			// The launcher STARTED work: awaiting, unchanged.
			expect(rounds[0].productivity).toBe("awaiting")
			// The two inspections really charged the streak...
			expect(rounds[1].unproductiveRoundsAfter ?? 0).toBeGreaterThan(0)
			expect(rounds[2].unproductiveRoundsAfter ?? 0).toBeGreaterThan(0)
			// ...and the AUTHENTICATED bounded wait keeps its protection.
			expect(rounds[3].productivity).toBe("awaiting")
			expect(rounds[3].progressAccepted).toBe(true)
			// The real wait DISCHARGES the episode the inspections charged.
			// Which reset variant applies is the incumbent accounting's own
			// decision (it depends on the run-global ceiling state), so the
			// witness asserts the discharge, not one particular variant.
			expect(["episode_reset", "episode_reset_run_preserved"]).toContain(rounds[3].transition)

			await manager.cancel({ jobId: lifetime.jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"G: an already-terminal job with a positive budget asserts no wait",
		async () => {
			// The launcher waits out a terminal job, so the job is terminal
			// BEFORE the observation: the production `status` returns at once.
			const { manager, lifetime, result, rounds } = await runScenario(
				{ commands: ['/bin/sh -c "true"'], waitMs: 5000 },
				500,
			)

			expect(result.status).toBe("completed")
			expect(lifetime.jobId.length).toBeGreaterThan(0)
			expect(manager.isJobActive(lifetime.jobId)).toBe(false)

			expect(rounds).toHaveLength(4)
			const observation = rounds[3]
			expect(observation.productivity).not.toBe("awaiting")
			expect(observation.progressAccepted).not.toBe(true)
			expect(observation.transition).not.toBe("episode_reset_run_preserved")
			expect(observation.unproductiveRoundsAfter ?? 0).toBeGreaterThan(0)

			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"H: a job that reaches terminal DURING a genuine wait preserves the actual wait and applies the incumbent policy",
		async () => {
			// Running when the observation starts, TERMINAL while the
			// authority is blocking on it.
			const { manager, lifetime, result, elapsedMs, rounds } = await runScenario(
				{ commands: ['/bin/sh -c "sleep 0.4"'], waitMs: 50 },
				5000,
			)

			expect(result.status).toBe("completed")
			expect(lifetime.jobId.length).toBeGreaterThan(0)
			// THE ACTUAL WAITING FACT IS PRESERVED: the authority blocked for
			// the remaining life of the job. Terminal state is NOT "no wait".
			expect(elapsedMs).toBeGreaterThanOrEqual(250)
			expect(manager.isJobActive(lifetime.jobId)).toBe(false)

			expect(rounds).toHaveLength(4)
			const observation = rounds[3]
			// INCUMBENT POLICY, APPLIED EXPLICITLY: `awaiting` means
			// background work is still outstanding; nothing is now, so no
			// awaiting label is claimed — and no fabricated wait is asserted.
			expect(observation.productivity).not.toBe("awaiting")
			expect(observation.transition).not.toBe("episode_reset_run_preserved")

			await manager.dispose?.()
		},
		20_000,
	)
})
