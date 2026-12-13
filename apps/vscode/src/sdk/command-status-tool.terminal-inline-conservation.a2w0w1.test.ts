/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2.
 *
 * TERMINAL INLINE CONSERVATION — W0 (actual manager authority) and
 * W1 (invocation applicability), exercised at the REAL production seam.
 *
 * W0 asks whether a positive-budget, still-running `status()` response
 * NECESSARILY traverses the manager's delegated-wait branch. If it does,
 * the accepted producer is conserved as-is and the waiting fact needs no
 * second measurement point.
 *
 * W1 asks what the provenance, uniqueness and lifecycle of the
 * receipt-store key actually are, and which invocation trajectories can
 * reach a receipt that is not their own.
 *
 * W0 EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The manager is the real one,
 * the job is a real child process, and the witness is the manager's OWN
 * timer arm — the only place in `status()` that schedules a timer with
 * the admitted budget is the `Promise.race` branch. Elapsed duration is
 * recorded as SUPPLEMENTARY evidence only.
 *
 * W1 EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real `CommandJobManager`, real
 * `createCommandStatusTool` producer, real `AgentRuntime`, real hook API.
 * The model is a deterministic scripted double. NOT a live operator
 * reproduction.
 */
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, DelegatedWaitObservation } from "@cline/shared"
import { readDelegatedWaitObservationProducer, withDelegatedWaitObservationProducer } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

// ---------------------------------------------------------------------------
// Deterministic model double
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		const events = step()
		return (async function* () {
			for (const ev of events) yield ev
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: unknown): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

const OWNER = "sess-owner-a2w0w1"
const POLICY = {
	unproductiveRoundThreshold: 2,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

function roundObservations(runtime: AgentRuntime) {
	return (runtime.executionStagnationDecisionSnapshot()?.records ?? []).filter((record) => record.kind === "round_observation")
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the fixture exercises
	// the REAL job lifecycle authority (spawn -> running -> terminal) without
	// the sandbox substrate, exactly as the incumbent AOL-01 / A2 fixtures do.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
	vi.restoreAllMocks()
})

/**
 * ENVIRONMENT CAPABILITY PROBE — can the manager reach a genuinely
 * `running` job in THIS environment? Rows whose precondition is
 * unavailable are SKIPPED and classified NOT_EXECUTED, never promoted.
 */
let CAN_SPAWN_RUNNING_JOB = false
{
	const probeSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	const probe = new CommandJobManager()
	try {
		const started = await probe.start(
			{ command: '/bin/sh -c "sleep 5"', cwd: process.cwd(), waitBudgetMs: 100, executionDeadlineMs: 10_000 },
			{ sessionId: OWNER, agentId: "agent-a2w0w1", iteration: 1 },
		)
		CAN_SPAWN_RUNNING_JOB = started.state === "running"
	} catch {
		CAN_SPAWN_RUNNING_JOB = false
	} finally {
		await probe.dispose?.()
		if (probeSandbox === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = probeSandbox
		}
	}
}

/** Start a real job on an EXISTING manager (so two jobs can share one instance). */
async function startOn(manager: CommandJobManager, script: string, waitBudgetMs: number) {
	const started = await manager.start(
		{ command: script, cwd: process.cwd(), waitBudgetMs, executionDeadlineMs: 30_000 },
		{ sessionId: OWNER, agentId: "agent-a2w0w1", iteration: 1 },
	)
	return { jobId: started.jobId, state: started.state }
}

/** Start a real job on a FRESH manager and return the manager + its identity. */
async function startJob(script: string, waitBudgetMs: number, options?: ConstructorParameters<typeof CommandJobManager>[0]) {
	const manager = new CommandJobManager(options)
	const started = await startOn(manager, script, waitBudgetMs)
	return { manager, jobId: started.jobId, state: started.state }
}

/**
 * Observe the SPECIFIC timer arm the manager's bounded-wait branch creates.
 *
 * `CommandJobManager.status` schedules exactly one timer, with the ADMITTED
 * budget, and only inside the `Promise.race` branch. Recording the delays
 * scheduled during the call is therefore a BRANCH witness, not a timing
 * heuristic.
 */
async function withTimerArm<T>(run: () => Promise<T>): Promise<{ value: T; delays: number[] }> {
	const delays: number[] = []
	const realSetTimeout = globalThis.setTimeout
	const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
		fn: (...args: unknown[]) => void,
		ms?: number,
		...args: unknown[]
	) => {
		delays.push(typeof ms === "number" ? ms : 0)
		return realSetTimeout(fn as never, ms as never, ...(args as never[]))
	}) as never)
	try {
		const value = await run()
		return { value, delays }
	} finally {
		spy.mockRestore()
	}
}

function readReceipt(tool: AgentTool, toolCallId: string): DelegatedWaitObservation | undefined {
	return readDelegatedWaitObservationProducer(tool)?.takeDelegatedWaitObservation(toolCallId)
}

// ---------------------------------------------------------------------------
// W0 — the actual manager authority
// ---------------------------------------------------------------------------

describe("A2/W0 — CommandJobManager.status() wait-branch authority", () => {
	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W0-1: a positive admitted budget on a RUNNING job enters the bounded-wait branch (timer arm with exactly that budget)",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			expect(manager.isJobActive(jobId)).toBe(true)

			const startedAt = Date.now()
			const { value, delays } = await withTimerArm(() => manager.status({ jobId, waitMs: 240 }))
			const elapsedMs = Date.now() - startedAt

			expect(value.ok).toBe(true)
			if (!value.ok) throw new Error("unreachable")
			// The response is still RUNNING and carried a POSITIVE budget.
			expect(value.snapshot.state).toBe("running")
			// THE BRANCH WITNESS: the manager's own timer arm was created with
			// exactly the admitted budget. No other path schedules it.
			expect(delays).toContain(240)
			// SUPPLEMENTARY ONLY: the race ran to its bound.
			expect(elapsedMs).toBeGreaterThanOrEqual(200)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W0-2: a ZERO budget on a running job never enters the branch",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			const { value, delays } = await withTimerArm(() => manager.status({ jobId, waitMs: 0 }))

			expect(value.ok).toBe(true)
			if (!value.ok) throw new Error("unreachable")
			expect(value.snapshot.state).toBe("running")
			expect(delays.filter((delay) => delay >= 240)).toHaveLength(0)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W0-3: a POSITIVE budget on an already-TERMINAL job never enters the branch",
		async () => {
			const { manager, jobId, state } = await startJob('/bin/sh -c "true"', 5_000)
			expect(state).not.toBe("running")
			const { value, delays } = await withTimerArm(() => manager.status({ jobId, waitMs: 240 }))

			expect(value.ok).toBe(true)
			if (!value.ok) throw new Error("unreachable")
			expect(value.snapshot.state).not.toBe("running")
			expect(delays.filter((delay) => delay >= 240)).toHaveLength(0)

			await manager.dispose?.()
		},
		20_000,
	)
})

// ---------------------------------------------------------------------------
// W1 — invocation applicability (the REAL producer)
// ---------------------------------------------------------------------------

describe("A2/W1 — receipt-store key provenance, uniqueness and lifecycle", () => {
	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-1: the receipt is bound to the invocation identity the runtime supplies and is read ONCE",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			const tool = createCommandStatusTool(manager)

			await tool.execute({ jobId, waitMs: 240 }, { toolCallId: "call_once" } as never)
			const first = readReceipt(tool, "call_once")
			expect(first).toBeDefined()
			expect(first?.jobId).toBe(jobId)
			expect(first?.requestedWaitMs).toBe(240)
			expect(first?.waitedMs).toBeGreaterThan(0)
			expect(first?.stillRunning).toBe(true)

			// ONE-SHOT: the same identity cannot be replayed into a second read.
			expect(readReceipt(tool, "call_once")).toBeUndefined()
			// A DIFFERENT identity observes nothing (the store is per invocation).
			expect(readReceipt(tool, "call_other")).toBeUndefined()

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-2: an equal-duration replay on a TERMINAL job records its OWN zero wait — the earlier receipt is not served",
		async () => {
			// ONE manager, so the terminal job is observable by the same
			// authority and the same producer instance.
			const manager = new CommandJobManager()
			const running = await startOn(manager, '/bin/sh -c "sleep 5"', 100)
			const terminal = await startOn(manager, '/bin/sh -c "true"', 5_000)
			expect(terminal.state).not.toBe("running")
			const tool = createCommandStatusTool(manager)

			await tool.execute({ jobId: running.jobId, waitMs: 240 }, { toolCallId: "call_replay" } as never)
			const authentic = readReceipt(tool, "call_replay")
			expect(authentic?.waitedMs).toBeGreaterThan(0)
			// The authentic receipt is consumed by the runtime exactly once.
			expect(readReceipt(tool, "call_replay")).toBeUndefined()

			// REPLAY with the SAME identity and an equal requested duration, but
			// against a job that is ALREADY TERMINAL: the authority returns at
			// once, so the invocation's OWN measurement supersedes.
			await tool.execute({ jobId: terminal.jobId, waitMs: 240 }, { toolCallId: "call_replay" } as never)
			const replay = readReceipt(tool, "call_replay")
			expect(replay).toBeDefined()
			expect(replay?.requestedWaitMs).toBe(240)
			// SUPERSEDED, NOT SERVED: the invocation's own measurement is the
			// instant one (millisecond-clock granularity, not the 240 ms wait).
			expect(replay?.waitedMs).toBeLessThan(50)
			expect(replay?.stillRunning).toBe(false)

			await manager.cancel({ jobId: running.jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-3: a DIFFERENT invocation observing the SAME public job identity obtains its own immediate fact",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			const tool = createCommandStatusTool(manager)

			await tool.execute({ jobId, waitMs: 240 }, { toolCallId: "call_first" } as never)
			expect(readReceipt(tool, "call_first")?.waitedMs).toBeGreaterThan(0)

			await tool.execute({ jobId, waitMs: 0 }, { toolCallId: "call_second" } as never)
			const second = readReceipt(tool, "call_second")
			expect(second).toBeDefined()
			expect(second?.jobId).toBe(jobId)
			expect(second?.requestedWaitMs).toBe(0)
			// The immediate fact this invocation produced, not the sibling's wait.
			expect(second?.waitedMs).toBeLessThan(50)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-4: a ZERO-budget request SUPERSEDES a stale positive receipt under the same identity",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			const tool = createCommandStatusTool(manager)

			// Seed a genuine positive receipt and do NOT consume it — the state a
			// runtime leaves behind when an invocation's read never happens.
			await tool.execute({ jobId, waitMs: 240 }, { toolCallId: "call_stale" } as never)
			// The zero-budget trajectory then runs on the SAME identity.
			await tool.execute({ jobId, waitMs: 0 }, { toolCallId: "call_stale" } as never)
			const afterZeroBudget = readReceipt(tool, "call_stale")
			expect(afterZeroBudget).toBeDefined()
			// The zero-budget invocation's OWN record supersedes the stale one:
			// its requested budget is zero, which alone denies awaiting
			// authority, and its measured wait is the instant one.
			expect(afterZeroBudget?.requestedWaitMs).toBe(0)
			expect(afterZeroBudget?.waitedMs).toBeLessThan(50)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-5: an invocation that FAILS BEFORE RECORDING cannot be served a lingering receipt under a reused identity",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			const tool = createCommandStatusTool(manager)

			// A genuine positive receipt whose read never happened (the state
			// a throwing PostToolUse hook or a cancelled turn leaves behind).
			await tool.execute({ jobId, waitMs: 240 }, { toolCallId: "call_reused" } as never)

			// A later invocation reuses the SAME identity and observes a job that
			// does not exist: the producer returns BEFORE recording anything.
			const result = (await tool.execute({ jobId: "job-not-in-this-manager", waitMs: 0 }, {
				toolCallId: "call_reused",
			} as never)) as Array<{ ok?: boolean; error?: string }>
			expect(result[0]?.ok).toBe(false)
			expect(result[0]?.error).toContain("unknown_job")

			// NO EXPOSURE: entering this invocation discarded the earlier
			// receipt, and the invocation recorded none of its own, so the read
			// is `undefined` ("not established") — never a sibling's wait.
			expect(readReceipt(tool, "call_reused")).toBeUndefined()

			// The cleanup is scoped to the PREVIOUS invocation, not to the
			// identity: a genuine receipt recorded by a NEW invocation is still
			// served, so isolation does not disable the producer.
			await tool.execute({ jobId, waitMs: 240 }, { toolCallId: "call_reused" } as never)
			const own = readReceipt(tool, "call_reused")
			expect(own).toBeDefined()
			expect(own?.jobId).toBe(jobId)
			expect(own?.requestedWaitMs).toBe(240)
			expect(own?.waitedMs).toBeGreaterThan(0)
			expect(own?.stillRunning).toBe(true)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		20_000,
	)
})

// ---------------------------------------------------------------------------
// W1 — is the exposure REACHABLE through the actual runtime?
// ---------------------------------------------------------------------------

/**
 * A runtime whose FIRST `command_status` finish is interrupted by a throwing
 * PostToolUse hook — i.e. the hook fires AFTER the executor returned and
 * BEFORE the runtime reads the producer's receipt. This is a supported hook
 * failure mode, and it is the ONLY in-runtime way for a recorded receipt to
 * survive its invocation unconsumed.
 */
function createInterruptingRuntime(model: ScriptedModel, tools: AgentTool[], budget: { throws: number }) {
	return new AgentRuntime({
		model,
		tools,
		executionStagnationPolicy: { ...POLICY },
		hooks: {
			afterTool: ({ toolCall }) => {
				if (toolCall.toolName === "command_status" && budget.throws > 0) {
					budget.throws -= 1
					throw new Error("post-tool hook failed")
				}
				return undefined
			},
		},
	})
}

/**
 * F78 — IDENTITY-BOUND ROUND SELECTION.
 *
 * Selecting "the last round observation" is ambiguous: the LAST record a
 * run produces can be a later tool-less (`idle`) round that belongs to no
 * invocation in particular, and `expect(...).not.toBe("awaiting")` on it
 * passes vacuously — including when it is `undefined`. The witnesses below
 * therefore take a SEQUENCE FLOOR before the invocation under test and
 * inspect the FIRST round record the runtime creates after it, which is the
 * round that invocation's own tool call produced.
 */
function roundObservationSeqFloor(runtime: AgentRuntime): number {
	const rounds = roundObservations(runtime)
	return rounds.length === 0 ? 0 : rounds[rounds.length - 1].seq
}

function roundsAfter(runtime: AgentRuntime, seqFloor: number) {
	return roundObservations(runtime).filter((record) => record.seq > seqFloor)
}

describe("A2/W1 — runtime reachability of a lingering receipt", () => {
	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-6: a lingering receipt naming a DIFFERENT job cannot authorize the later invocation",
		async () => {
			const { manager, jobId } = await startJob('/bin/sh -c "sleep 5"', 100)
			// ONE producer instance, ONE runtime — the production shape.
			const statusTool = createCommandStatusTool(manager)
			const budget = { throws: 1 }
			const model = new ScriptedModel([
				// Run 1: a GENUINE bounded wait, interrupted before its read.
				toolCallStep("call_lingering", "command_status", { jobId, waitMs: 240 }),
				// Run 2: the SAME model-supplied identity, naming a DIFFERENT job
				// that does not exist, so the producer records nothing.
				toolCallStep("call_lingering", "command_status", { jobId: "job-absent", waitMs: 0 }),
				() => finishStep(),
			])
			const runtime = createInterruptingRuntime(model, [statusTool], budget)

			await runtime.run("observe the launched job").catch(() => undefined)
			expect(budget.throws).toBe(0)

			const baselineSeq = roundObservationSeqFloor(runtime)
			await runtime.run("observe a job that does not exist").catch(() => undefined)
			const newRounds = roundsAfter(runtime, baselineSeq)

			// IDENTITY: the round under test is the FIRST round record created
			// after the floor — the second invocation's own tool call. A later
			// tool-less (`idle`) round is never substituted for it, and a
			// missing record can no longer satisfy the assertion.
			expect(newRounds.length).toBeGreaterThanOrEqual(1)
			const observation = newRounds[0]
			expect(observation).toBeDefined()
			if (!observation) throw new Error("unreachable")

			// NO AWAITING CREDIT, END TO END: the failed invocation records no
			// receipt of its own and (F77) cannot be served the earlier one, so
			// its round is `inspected` and accepted progress is exactly false.
			// The runtime's INDEPENDENT rejection facts are discriminated
			// separately by W1-8..W1-10 below.
			expect(observation.productivity).toBe("inspected")
			expect(observation.progressAccepted).toBe(false)

			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.dispose?.()
		},
		30_000,
	)

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)(
		"W1-7: a lingering receipt for the SAME job cannot authorize a later instantaneous failure",
		async () => {
			// The bounded terminal FIFO keeps ONE terminal job, so the genuine
			// observation target can be evicted into `unknown_job`.
			const manager = new CommandJobManager({ maxTerminalJobs: 1 })
			const started = await startOn(manager, '/bin/sh -c "sleep 5"', 100)
			const jobId = started.jobId
			const statusTool = createCommandStatusTool(manager)
			const budget = { throws: 1 }
			const model = new ScriptedModel([
				// Run 1: a genuine bounded wait on the LIVE job, interrupted
				// before its receipt is read.
				toolCallStep("call_same_job", "command_status", { jobId, waitMs: 240 }),
				// Run 2: the SAME identity and the SAME job, which by then has
				// terminalized and been evicted, so the producer records nothing.
				toolCallStep("call_same_job", "command_status", { jobId, waitMs: 0 }),
				() => finishStep(),
			])
			const runtime = createInterruptingRuntime(model, [statusTool], budget)

			await runtime.run("observe the launched job").catch(() => undefined)
			expect(budget.throws).toBe(0)

			// Terminalize the genuine target, then evict it from the bounded
			// terminal FIFO so its observation is genuinely unavailable.
			await manager.cancel({ jobId }).catch(() => undefined)
			await manager.status({ jobId, waitMs: 0 })
			await startOn(manager, '/bin/sh -c "true"', 5_000)
			const evicted = await manager.status({ jobId, waitMs: 0 })
			expect(evicted.ok).toBe(false)

			const baselineSeq = roundObservationSeqFloor(runtime)
			await runtime.run("observe the evicted job").catch(() => undefined)
			const newRounds = roundsAfter(runtime, baselineSeq)

			// IDENTITY: the FIRST round record created after the floor is the
			// second invocation's own tool call, asserted defined so the
			// negative verdict can never be satisfied by an absent record.
			expect(newRounds.length).toBeGreaterThanOrEqual(1)
			const observation = newRounds[0]
			expect(observation).toBeDefined()
			if (!observation) throw new Error("unreachable")

			// NO AWAITING CREDIT, END TO END: this invocation records nothing
			// (the job is unobservable) and (F77) inherits nothing, so its own
			// round is `inspected` with accepted progress exactly false.
			expect(observation.productivity).toBe("inspected")
			expect(observation.progressAccepted).toBe(false)

			await manager.dispose?.()
		},
		30_000,
	)
})

// ---------------------------------------------------------------------------
// W1 — the runtime's INDEPENDENT receipt-rejection facts, discriminated
// ---------------------------------------------------------------------------

const MECHANISM_JOB = "job_mechanism"

/**
 * A `command_status`-shaped tool whose producer binding returns a SCRIPTED
 * receipt. It exists to exercise the RUNTIME's own corroboration facts with
 * everything else held LEGITIMATE: the executor succeeds, returns the
 * truthful production running snapshot, and the receipt is delivered through
 * the real registration binding and the real dispatch path. `dispatchMs`
 * makes the invocation genuinely take measurable time, so the runtime's own
 * dispatch duration is a real measurement rather than a zero.
 */
function createScriptedReceiptTool(receipt: DelegatedWaitObservation, dispatchMs: number): AgentTool {
	const tool = {
		name: "command_status",
		description: "Scripted observation producer for the runtime corroboration witnesses",
		inputSchema: { type: "object" },
		async execute() {
			await new Promise((resolve) => setTimeout(resolve, dispatchMs))
			return [
				{
					ok: true,
					jobId: receipt.jobId,
					state: "running",
					elapsedMs: 30_000,
					deadlineRemainingMs: 570_000,
					stdout: "",
					stderr: "",
					outputTruncated: false,
				},
			]
		},
	} as unknown as AgentTool
	return withDelegatedWaitObservationProducer(tool, {
		takeDelegatedWaitObservation() {
			return receipt
		},
	}) as AgentTool
}

async function runSingleToolCall(tool: AgentTool, input: unknown) {
	const model = new ScriptedModel([toolCallStep("call_mechanism", "command_status", input), () => finishStep()])
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		executionStagnationPolicy: { ...POLICY },
	})
	await runtime.run("observe a launched job").catch(() => undefined)
	const rounds = roundObservations(runtime)
	// The FIRST round is this run's tool-call round. Asserted defined so a
	// negative verdict can never be satisfied by an absent record.
	expect(rounds.length).toBeGreaterThanOrEqual(1)
	const observation = rounds[0]
	expect(observation).toBeDefined()
	if (!observation) throw new Error("unreachable")
	return observation
}

describe("A2/W1 — the runtime's independent receipt-rejection facts", () => {
	it("W1-8: a legitimate receipt DOES authorize awaiting — the positive control", async () => {
		const observation = await runSingleToolCall(
			createScriptedReceiptTool({ jobId: MECHANISM_JOB, requestedWaitMs: 240, waitedMs: 120, stillRunning: true }, 200),
			{ jobId: MECHANISM_JOB, waitMs: 240 },
		)

		// CONTROL: with every conjunct satisfied the SAME tool grants awaiting,
		// so the refusals below discriminate ONE condition instead of a
		// classifier that could never say "awaiting" at all.
		expect(observation.productivity).toBe("awaiting")
		expect(observation.progressAccepted).toBe(true)
	})

	it("W1-9: a receipt naming a DIFFERENT job is refused even when it is otherwise legitimate", async () => {
		const observation = await runSingleToolCall(
			createScriptedReceiptTool(
				// ONLY the job identity differs from the control.
				{ jobId: "job_other", requestedWaitMs: 240, waitedMs: 120, stillRunning: true },
				200,
			),
			{ jobId: MECHANISM_JOB, waitMs: 240 },
		)

		expect(observation.productivity).toBe("inspected")
		expect(observation.progressAccepted).toBe(false)
	})

	it("W1-10: a receipt claiming a wait LONGER than the dispatch is refused even when the job matches", async () => {
		const observation = await runSingleToolCall(
			createScriptedReceiptTool(
				// ONLY the claimed duration differs from the control: it cannot
				// fit inside the invocation the runtime itself timed.
				{ jobId: MECHANISM_JOB, requestedWaitMs: 240, waitedMs: 5_000, stillRunning: true },
				100,
			),
			{ jobId: MECHANISM_JOB, waitMs: 240 },
		)

		expect(observation.productivity).toBe("inspected")
		expect(observation.progressAccepted).toBe(false)
	})
})
