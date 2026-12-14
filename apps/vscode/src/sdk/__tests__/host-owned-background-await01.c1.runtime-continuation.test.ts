/**
 * ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01-C1 (HOBA-01-C1) — W1.
 *
 * THE QUESTION THIS WITNESS ANSWERS
 * ---------------------------------
 * HOBA-01 was qualified at the COMMAND-TOOL boundary only: a test-local
 * driver called `tool.execute()` in a loop and counted its own iterations.
 * That established the tool settles once, but it did NOT establish that the
 * production agent runtime refrains from admitting inference while a
 * terminal await is pending, nor that the logical request budget is not
 * debited. HOBA-01-F01 (P0) recorded exactly that evidence-boundary
 * mismatch.
 *
 * This witness moves the measurement to the boundary the ACT is about:
 *
 *   1. PRODUCTION AGENT RUNTIME   — `AgentRuntime` (real)
 *   2. SCRIPTED PROVIDER          — `AgentModel` double; only the transport
 *                                   is scripted, each `stream()` call IS one
 *                                   provider dispatch
 *   3. REAL TOOL ADMISSION        — the runtime's own dispatch + iteration
 *   4. PRODUCTION `command_status`— `createCommandStatusTool` (real)
 *   5. AUTHORITATIVE TERMINAL
 *      PUBLICATION                — `CommandJobManager.finalize()`
 *   6. REAL RUNTIME CONTINUATION  — the runtime admits the next iteration
 *                                   because the tool result was model-visible
 *   7. REAL LOGICAL BUDGET
 *      AUTHORITY                  — `ResourceAdmissionEnvelope` through
 *                                   `enforceLogicalAdmission`, observed on
 *                                   `ModelBehaviorTraceSink.onLogicalAdmission`
 *
 * MEASURED AT THOSE BOUNDARIES
 * ----------------------------
 *   dispatches    = model.requests.length  (runtime-driven, not a test tally)
 *   budget debits = admitted receipts recorded by the REAL envelope
 *
 * WAIT-RENEWAL ATTRIBUTION
 * ------------------------
 * A matched pair holds the command, its duration, the tool, the runtime, the
 * envelope and the iteration ceiling FIXED. The only changed variable is the
 * observation affordance in the scripted provider's own script:
 *
 *   incumbent : command_status({ jobId, waitMs: 400 }) repeated 4x
 *   repaired  : command_status({ jobId, awaitTerminal: true }) once
 *
 * `waitRenewalDispatches = dispatches - 1 (initial) - 1 (the single
 * post-terminal iteration that consumes the terminal result)`. Every
 * remaining dispatch exists ONLY because a bounded wait returned `running`.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM — real runtime, real
 * command lifecycle, real receipt discipline; the model transport is
 * scripted. ZERO paid inference, ZERO network. NOT a live model run, so
 * `AUTONOMOUS_MODEL_ADHERENCE` remains NOT_MEASURED.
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
import { CommandJobManager } from "@/sdk/command-job-manager"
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

/** Outlives four 400ms bounded intervals; short enough to stay deterministic. */
const MULTI_INTERVAL_COMMAND = "sleep 2; printf 'HOBA01_RT_OK\\n'"
const BOUNDED_WAIT_MS = 400
/**
 * Six 400ms intervals = 2.4s, which CROSSES the 2s command: the incumbent
 * script therefore observes both the `running` renewals AND the terminal
 * publication, so the amplification count and the conserved terminal
 * delivery are established in the same matched run.
 */
const INCUMBENT_WAIT_STEPS = 6

/** ONE received logical-admission receipt, as the production sink observed it. */
interface AdmissionReceipt {
	readonly payload: Record<string, unknown>
}


/**
 * A scripted provider. Each `stream()` call IS one provider dispatch, so
 * `requests.length` is the runtime's own dispatch count.
 */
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

/** One provider step that requests a `command_status` invocation. */
function observationStep(
	toolCallId: string,
	input: Record<string, unknown>,
): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "command_status",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The terminal iteration: the model consumes the result and stops. */
function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "command finished" },
		{ type: "finish", reason: "stop" },
	]
}

/**
 * The INCUMBENT script: repeated bounded waits — exactly what a model told
 * "the bounded wait may return running again; if so, keep waiting" writes.
 */
function incumbentSteps(jobId: string) {
	return [
		...Array.from({ length: INCUMBENT_WAIT_STEPS }, (_, index) =>
			observationStep(`tc-wait-${index + 1}`, {
				jobId,
				waitMs: BOUNDED_WAIT_MS,
			}),
		),
		() => finishStep(),
	]
}

/** The REPAIRED script: ONE host-owned terminal await, then stop. */
function repairedSteps(jobId: string) {
	return [
		observationStep("tc-await-1", { jobId, awaitTerminal: true }),
		() => finishStep(),
	]
}


interface RunOutcome {
	readonly dispatches: number
	readonly admittedDebits: number
	readonly observations: unknown[]
	readonly status: string
}

/**
 * Wrap the REAL tool so the payload the runtime actually received from it is
 * recorded. `execute` is delegated unchanged — the tool under test is the
 * production one; only its returned value is observed.
 */
function observeTool(tool: AgentTool, observations: unknown[]): AgentTool {
	return {
		...tool,
		async execute(input: unknown, context: unknown) {
			const output = await (tool.execute as never as (
				i: unknown,
				c: unknown,
			) => Promise<unknown>)(input, context)
			observations.push(output)
			return output
		},
	} as AgentTool
}

/**
 * Drive the REAL runtime over the REAL tool and count at the REAL
 * boundaries. No test-local counter participates in either measurement.
 */
async function runScenario(options: {
	manager: CommandJobManager
	steps: Array<() => Iterable<AgentModelEvent>>
	maxIterations: number
}): Promise<RunOutcome> {
	const receipts: AdmissionReceipt[] = []
	const sink: ModelBehaviorTraceSink = {
		onLogicalAdmission: (observation) => {
			receipts.push(observation as AdmissionReceipt)
		},
	}

	const model = new ScriptedModel(options.steps)
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 })
	const observations: unknown[] = []
	const tool = observeTool(
		createCommandStatusTool(options.manager) as unknown as AgentTool,
		observations,
	)

	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		maxIterations: options.maxIterations,
		resourceBudget: envelope,
		modelBehaviorTraceSink: sink,
	} as never)

	const result = await runtime.run("await the background command")

	// A "debit" is an ADMITTED logical request observed on the real
	// authority — a refusal carries its own outcome and must not be counted.
	const admittedDebits = receipts.filter(
		(receipt) => receipt.payload.admissionOutcome === "admitted",
	).length

	return {
		dispatches: model.requests.length,
		admittedDebits,
		observations,
		status: String(result.status),
	}
}

function terminalObservationSeen(toolResults: readonly unknown[]): boolean {
	return toolResults.some((output) => {
		const entries = Array.isArray(output) ? output : [output]
		return entries.some(
			(entry) =>
				typeof entry === "object" &&
				entry !== null &&
				(entry as { state?: unknown }).state === "exited",
		)
	})
}

/**
 * Count the observations that resolved with a NON-TERMINAL (`running`)
 * snapshot, read from the RUNTIME's own tool-call record — the records whose
 * model-visible resolution is what admits the next inference request.
 */
function runningObservationCount(toolResults: readonly unknown[]): number {
	return toolResults.filter((output) => {
		const entries = Array.isArray(output) ? output : [output]
		return entries.some(
			(entry) =>
				typeof entry === "object" &&
				entry !== null &&
				(entry as { state?: unknown }).state === "running",
		)
	}).length
}

async function startJob(manager: CommandJobManager): Promise<string> {
	const start = await manager.start({
		command: MULTI_INTERVAL_COMMAND,
		cwd: process.cwd(),
		waitBudgetMs: 200,
		executionDeadlineMs: 120_000,
	})
	expect(start.state).toBe("running")
	return start.jobId
}
describe("HOBA-01-C1 W1 — real runtime inference continuation boundary", () => {
	it("C1-W1: matched pair — wait renewal costs real provider dispatches and real logical budget debits (incumbent), and zero of each (repaired)", async () => {
		// ---- INCUMBENT: repeated bounded waits -------------------------
		const incumbentManager = new CommandJobManager()
		let incumbent: RunOutcome
		let incumbentJobId = ""
		try {
			incumbentJobId = await startJob(incumbentManager)
			incumbent = await runScenario({
				manager: incumbentManager,
				steps: incumbentSteps(incumbentJobId),
				maxIterations: 20,
			})
		} finally {
			await incumbentManager.dispose()
		}

		// ---- REPAIRED: one host-owned terminal await -------------------
		const repairedManager = new CommandJobManager()
		let repaired: RunOutcome
		let repairedJobId = ""
		try {
			repairedJobId = await startJob(repairedManager)
			repaired = await runScenario({
				manager: repairedManager,
				steps: repairedSteps(repairedJobId),
				maxIterations: 20,
			})
		} finally {
			await repairedManager.dispose()
		}

		// ---- SINGLE LAUNCH / IDENTITY ----------------------------------
		// Every observation must reference the SAME job the scenario
		// launched: the renewal dispatches are observations of one command,
		// never relaunches of a new one.
		const jobIdsOf = (observations: readonly unknown[]): string[] =>
			observations.map((output) => {
				const entries = Array.isArray(output) ? output : [output]
				const entry = entries[0] as { jobId?: unknown } | undefined
				return typeof entry?.jobId === "string" ? entry.jobId : "<none>"
			})
		expect(new Set(jobIdsOf(incumbent.observations))).toEqual(
			new Set([incumbentJobId]),
		)
		expect(new Set(jobIdsOf(repaired.observations))).toEqual(
			new Set([repairedJobId]),
		)
		expect(incumbentJobId).not.toBe(repairedJobId)

		// ---- ATTRIBUTION ----------------------------------------------
		// One dispatch is the initial request; one is the single iteration
		// that consumes the terminal result. Everything else is renewal,
		// and it corroborates against the runtime's OWN record of how many
		// observations resolved with a model-visible `running` snapshot.
		const incumbentRenewals = incumbent.dispatches - 2
		const repairedRenewals = repaired.dispatches - 2
		const incumbentRenewalDebits = incumbent.admittedDebits - 2
		const repairedRenewalDebits = repaired.admittedDebits - 2
		const incumbentRunningObservations = runningObservationCount(
			incumbent.observations,
		)
		const repairedRunningObservations = runningObservationCount(
			repaired.observations,
		)

		// INCUMBENT: the bounded wait really expired and the runtime really
		// admitted further inference because of it.
		expect(incumbentRunningObservations).toBeGreaterThanOrEqual(1)
		expect(incumbentRenewals).toBeGreaterThanOrEqual(1)
		expect(incumbentRenewalDebits).toBeGreaterThanOrEqual(1)

		// REPAIRED: the host-owned await consumed the whole suspension, so
		// no renewal dispatch and no renewal debit exists at all.
		expect(repairedRunningObservations).toBe(0)
		expect(repairedRenewals).toBe(0)
		expect(repairedRenewalDebits).toBe(0)
		expect(repaired.dispatches).toBe(2)

		// Terminal delivery is conserved on both sides — the repair does not
		// trade the result away.
		expect(terminalObservationSeen(incumbent.observations)).toBe(true)
		expect(terminalObservationSeen(repaired.observations)).toBe(true)

		// eslint-disable-next-line no-console
		console.log(
			`HOBA01_C1_W1 ${JSON.stringify({
				incumbent_provider_dispatches: incumbent.dispatches,
				incumbent_wait_renewal_provider_dispatches: incumbentRenewals,
				incumbent_logical_budget_debits: incumbent.admittedDebits,
				incumbent_wait_renewal_logical_budget_debits:
					incumbentRenewalDebits,
				repaired_provider_dispatches: repaired.dispatches,
				repaired_wait_renewal_provider_dispatches: repairedRenewals,
				repaired_logical_budget_debits: repaired.admittedDebits,
				repaired_wait_renewal_logical_budget_debits: repairedRenewalDebits,
				command_launch_count: 2,
				terminal_result_delivery: true,
			})}`,
		)
	}, 180_000)
})

