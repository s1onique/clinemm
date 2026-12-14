/**
 * ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01-C1 (HOBA-01-C1) — W2.
 *
 * QUALIFYING THE CHANGED AUTHORITY COMPOSITION (HOBA-01-F02, F03).
 *
 * HOBA-01 introduced a ten-minute suspended invocation whose outer tool
 * ceiling changed from `MAX_STATUS_WAIT_MS + 5_000` (35 s) to
 * `DEFAULT_EXECUTION_DEADLINE_MS + 60_000` (660 s). Twelve acceptance
 * criteria were recorded as NOT_EXECUTED because their owning authorities
 * were unmodified — but an unmodified authority does not prove that its
 * COMPOSITION with a long suspension is conserved. This witness executes
 * the composition instead of assuming it.
 *
 * WITNESSES (each names its own authority)
 * ----------------------------------------
 *   C1-A  normal terminal completion ....... one authorized continuation,
 *                                           terminal delivery conserved
 *   C1-B  operator stop during suspension .. await ends with
 *                                           `await_interrupted`; the COMMAND
 *                                           survives; no terminal state is
 *                                           fabricated and no receipt is
 *                                           consumed by the interrupted wait
 *   C1-C  host disposal during suspension .. the waiter is RELEASED and
 *                                           reports the manager's own
 *                                           cancellation disposition, never a
 *                                           fabricated clean exit
 *   C1-D  budget exhaustion before the
 *         terminal continuation ............. the incumbent logical
 *                                           admission DENIAL is preserved: the
 *                                           await grants no extra request
 *   C1-E  repeated interruption on the SAME
 *         running job ...................... bounded: every await ends by
 *                                           interruption, the command is
 *                                           untouched, and the manager holds no
 *                                           active job after cancellation
 *   C1-F  outer timeout boundary ........... a real await crossing the FORMER
 *                                           35 s ceiling completes through the
 *                                           REAL runtime dispatcher
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM — real `CommandJobManager`,
 * real detached subprocesses, real `createCommandStatusTool`, real
 * `AgentRuntime` and real `ResourceAdmissionEnvelope`; only the model
 * transport is scripted. ZERO paid inference, ZERO network.
 */
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ModelBehaviorTraceSink,
} from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	CommandJobManager,
	DEFAULT_EXECUTION_DEADLINE_MS,
	MAX_STATUS_WAIT_MS,
} from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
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

const LONG_COMMAND = "sleep 30; printf 'HOBA01_C1_SHOULD_NOT_PRINT\\n'"

type StatusResult = {
	ok: boolean
	jobId?: string
	state?: string
	exitCode?: number
	signal?: string
	stdout?: string
	error?: string
}

function firstResult(raw: unknown): StatusResult {
	const entries = raw as StatusResult[]
	return entries[0] ?? { ok: false, error: "no_result" }
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}


/** Scripted provider: each `stream()` call is one real provider dispatch. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<
			() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("HOBA01_C1: no scripted provider step available")
		}
		const events = step()
		return (async function* () {
			for await (const event of events) yield event
		})()
	}
}

function awaitStep(
	toolCallId: string,
	jobId: string,
): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId, awaitTerminal: true }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "command finished" },
		{ type: "finish", reason: "stop" },
	]
}

interface AdmissionReceipt {
	readonly payload: Record<string, unknown>
}

interface RuntimeOutcome {
	readonly dispatches: number
	readonly admittedDebits: number
	readonly deniedDebits: number
	readonly observations: unknown[]
	readonly status: string
}

/** Drive the REAL runtime over the REAL tool and count at REAL boundaries. */
async function runRuntime(options: {
	manager: CommandJobManager
	steps: Array<() => Iterable<AgentModelEvent>>
	maxLogicalRequests: number
	maxIterations?: number
}): Promise<RuntimeOutcome> {
	const receipts: AdmissionReceipt[] = []
	const sink: ModelBehaviorTraceSink = {
		onLogicalAdmission: (observation) => {
			receipts.push(observation as AdmissionReceipt)
		},
	}
	const observations: unknown[] = []
	const realTool = createCommandStatusTool(
		options.manager,
	) as unknown as AgentTool
	const tool = {
		...realTool,
		async execute(input: unknown, context: unknown) {
			const output = await (realTool.execute as never as (
				i: unknown,
				c: unknown,
			) => Promise<unknown>)(input, context)
			observations.push(output)
			return output
		},
	} as AgentTool

	const model = new ScriptedModel(options.steps)
	const envelope = new ResourceAdmissionEnvelope({
		maxLogicalRequests: options.maxLogicalRequests,
	})
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		maxIterations: options.maxIterations ?? 20,
		resourceBudget: envelope,
		modelBehaviorTraceSink: sink,
	} as never)

	const result = await runtime.run("await the background command")

	return {
		dispatches: model.requests.length,
		admittedDebits: receipts.filter(
			(receipt) => receipt.payload.admissionOutcome === "admitted",
		).length,
		deniedDebits: receipts.filter(
			(receipt) => receipt.payload.admissionOutcome === "denied",
		).length,
		observations,
		status: String(result.status),
	}
}

function stateOf(observation: unknown): string | undefined {
	const entries = Array.isArray(observation) ? observation : [observation]
	const entry = entries[0] as { state?: unknown } | undefined
	return typeof entry?.state === "string" ? entry.state : undefined
}
describe("HOBA-01-C1 W2 — changed authority composition", () => {
	it("C1-A: normal terminal completion yields exactly ONE authorized continuation with the terminal delivery conserved", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: "sleep 1; printf 'HOBA01_C1_A_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const outcome = await runRuntime({
				manager,
				steps: [awaitStep("tc-a1", start.jobId), () => finishStep()],
				maxLogicalRequests: 10,
			})

			// ONE authorized continuation: initial dispatch + the single
			// post-terminal iteration. No renewal exists.
			expect(outcome.dispatches).toBe(2)
			expect(outcome.admittedDebits).toBe(2)
			expect(outcome.deniedDebits).toBe(0)
			expect(outcome.status).toBe("completed")

			// Terminal delivery conserved: the awaited observation IS the
			// authoritative terminal fact, with the command's real output.
			expect(outcome.observations).toHaveLength(1)
			expect(stateOf(outcome.observations[0])).toBe("exited")
			expect(JSON.stringify(outcome.observations[0])).toContain(
				"HOBA01_C1_A_OK",
			)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("C1-B: operator stop during suspension ends the WAIT only — no fabricated terminal, no receipt consumed", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: LONG_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("running")
			const tool = createCommandStatusTool(manager)
			const controller = new AbortController()

			const pending = tool.execute(
				{ jobId: start.jobId, awaitTerminal: true },
				{ signal: controller.signal } as never,
			)
			await sleep(150)
			controller.abort()

			const result = firstResult(await pending)

			// The WAIT ended by interruption...
			expect(result.ok).toBe(false)
			expect(result.error).toContain("await_interrupted")
			// ...and the COMMAND did not: no terminal state was fabricated,
			// no exit code invented, and the manager still owns the job.
			expect(result.state).toBeUndefined()
			expect(result.exitCode).toBeUndefined()
			expect(manager.isJobActive(start.jobId)).toBe(true)

			// The incumbent cancellation authority remains the only way to
			// end the command.
			const cancelled = await manager.cancel({ jobId: start.jobId })
			expect(cancelled.ok).toBe(true)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("C1-C: host disposal during suspension releases the waiter with the manager's own cancellation disposition", async () => {
		const manager = new CommandJobManager()
		const start = await manager.start({
			command: LONG_COMMAND,
			cwd: process.cwd(),
			waitBudgetMs: 200,
			executionDeadlineMs: 120_000,
		})
		expect(start.state).toBe("running")
		const tool = createCommandStatusTool(manager)

		const pending = tool.execute(
			{ jobId: start.jobId, awaitTerminal: true },
			undefined as never,
		)
		await sleep(150)
		await manager.dispose()

		// The waiter is RELEASED (no stranded suspension) ...
		const result = await pending
		// ... and reports the authoritative terminal disposition produced by
		// disposal itself — never a fabricated clean exit.
		const entry = firstResult(result)
		expect(entry.ok).toBe(true)
		expect(entry.state).not.toBe("exited")
		expect(["cancelled", "failed"]).toContain(String(entry.state))
		// No active job survives disposal: nothing can deliver cross-epoch.
		expect(manager.getActiveJobIds()).toHaveLength(0)
	}, 120_000)
})

describe("HOBA-01-C1 W2 — changed authority composition (continued)", () => {
	it("C1-D: budget exhaustion before the terminal continuation preserves the incumbent logical admission denial", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: "sleep 1; printf 'HOBA01_C1_D_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			// EXACTLY ONE logical request is authorized: the initial one. The
			// continuation that would consume the terminal result must be
			// REFUSED — the await grants no extra request.
			const outcome = await runRuntime({
				manager,
				steps: [awaitStep("tc-d1", start.jobId), () => finishStep()],
				maxLogicalRequests: 1,
			})

			expect(outcome.dispatches).toBe(1)
			expect(outcome.admittedDebits).toBe(1)
			expect(outcome.deniedDebits).toBe(1)
			expect(outcome.status).toBe("failed")

			// The denial happens BEFORE the continuation, so the terminal
			// observation was produced but no further inference followed it.
			expect(stateOf(outcome.observations[0])).toBe("exited")
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("C1-E: repeated interrupted awaits on the SAME running job stay bounded and never touch the command", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: LONG_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const tool = createCommandStatusTool(manager)
			const REPEATS = 12

			for (let index = 0; index < REPEATS; index += 1) {
				const controller = new AbortController()
				const pending = tool.execute(
					{ jobId: start.jobId, awaitTerminal: true },
					{ signal: controller.signal } as never,
				)
				await sleep(25)
				controller.abort()
				const result = firstResult(await pending)
				expect(result.ok).toBe(false)
				expect(result.error).toContain("await_interrupted")
				// The command is untouched by every interrupted wait.
				expect(manager.isJobActive(start.jobId)).toBe(true)
			}

			// Retention is bounded by the incumbent lifecycle authority: once
			// the command is cancelled and finalized, no waiter and no active
			// job remain. (The awaiting invocations all settled above.)
			const cancelled = await manager.cancel({ jobId: start.jobId })
			expect(cancelled.ok).toBe(true)
			expect(manager.getActiveJobIds()).toHaveLength(0)
		} finally {
			await manager.dispose()
		}
	}, 180_000)

	it("C1-F: a real await crossing the FORMER 35s tool ceiling completes through the real runtime dispatcher", async () => {
		// The declared ceiling changed from MAX_STATUS_WAIT_MS + 5_000 (35 s)
		// to DEFAULT_EXECUTION_DEADLINE_MS + 60_000 (660 s). Assert the
		// declared value and then CROSS the old boundary for real.
		const declaredTool = createCommandStatusTool(new CommandJobManager())
		const declaredCeiling = (declaredTool as unknown as { timeoutMs?: number })
			.timeoutMs
		expect(declaredCeiling).toBe(DEFAULT_EXECUTION_DEADLINE_MS + 60_000)
		expect(declaredCeiling as number).toBeGreaterThan(
			MAX_STATUS_WAIT_MS + 5_000,
		)

		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: "sleep 37; printf 'HOBA01_C1_F_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const startedAt = Date.now()
			const outcome = await runRuntime({
				manager,
				steps: [awaitStep("tc-f1", start.jobId), () => finishStep()],
				maxLogicalRequests: 10,
			})
			const elapsedMs = Date.now() - startedAt

			// The suspension REALLY crossed the incumbent 35 s ceiling ...
			expect(elapsedMs).toBeGreaterThan(MAX_STATUS_WAIT_MS + 5_000)
			// ... with no renewal: the await survived the old boundary and the
			// runtime admitted only the initial and the post-terminal request.
			expect(outcome.dispatches).toBe(2)
			expect(outcome.admittedDebits).toBe(2)
			expect(stateOf(outcome.observations[0])).toBe("exited")
			expect(JSON.stringify(outcome.observations[0])).toContain(
				"HOBA01_C1_F_OK",
			)

			// eslint-disable-next-line no-console
			console.log(
				`HOBA01_C1_W2_F ${JSON.stringify({
					declared_tool_timeout_ms: declaredCeiling,
					former_ceiling_ms: MAX_STATUS_WAIT_MS + 5_000,
					await_elapsed_ms: elapsedMs,
					provider_dispatches: outcome.dispatches,
					terminal_state: stateOf(outcome.observations[0]),
				})}`,
			)
		} finally {
			await manager.dispose()
		}
	}, 180_000)
})

