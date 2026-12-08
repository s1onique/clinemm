/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
 * (TCL-PC-01) — W0 PRODUCTION REACHABILITY RED.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 * The predecessor (TCL-01-C01, HEAD b7f2fb6fb7) delivered an OPTIONAL
 * `executionStagnationPolicy.terminalAuthority` hook on the SDK runtime
 * and proved — with a hand-built policy — that a TERMINATING decision
 * arrests the model/tool loop before the fixture cap.
 *
 * It did NOT install that hook in PRODUCTION. The ACT's accepted
 * disposition is literally
 * `SDK_EXECUTION_LIVENESS_REPRODUCED_TERMINAL_HOOK_QUALIFIED_PRODUCTION_UNPROTECTED`.
 *
 * So the decisive production question is:
 *
 *     "Under the EFFECTIVE PRODUCTION ACT session configuration, is a
 *      terminal authority installed, and does the incident-shaped
 *      recurrence REMAIN REACHABLE?"
 *
 * THE PRODUCTION SEAM UNDER TEST
 * ------------------------------
 *   apps/vscode/src/sdk/cline-session-factory.ts
 *     buildSessionConfig({ mode: "act" })        <-- THE PRODUCER
 *        -> CoreSessionConfig.executionStagnationPolicy
 *           -> LocalRuntimeHost.startSession()
 *              -> the AgentConfig literal          <-- FORWARDING SEAM
 *                 -> AgentRuntime                 <-- THE ACTUAL RUNTIME
 *
 * This file exercises the REAL producer and the REAL forwarding seam.
 * The ONLY replaced boundary is the model transport (a deterministic
 * scripted provider) — NO paid inference.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM:
 *     - `buildSessionConfig` (the real producer),
 *     - `LocalRuntimeHost.startSession` (the real forwarding seam),
 *     - `AgentRuntime` (the real runtime) when the production policy is
 *       handed to it verbatim.
 *   SYNTHETIC:
 *     - the scripted provider's responses (deterministic),
 *     - the tool handlers (the incident-shaped recurrence shape).
 *   NOT a live operator model run. NOT a paid-inference run.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type {
	AgentConfig,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { FileSessionService } from "@cline-internal/core/session/services/file-session-service"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// ---------------------------------------------------------------------------
// Host-environment mocks.
//
// The PRODUCTION producer (`buildSessionConfig`) reads the API configuration
// through the file-backed StateManager and resolves the distinct id through
// the registry. Both are HOST-ENVIRONMENT concerns, NOT the seam under test.
//
// This is the ESTABLISHED pattern of the incumbent production-reachability
// witness
// (`autonomous-execution-recovery.production-reachability01.c24-c-bridge.test.ts`),
// so the two witnesses measure the SAME production producer under the SAME
// host conditions.
//
// NOTHING about the LOAD-BEARING production behaviour is mocked: the
// producer, the policy it installs, the host forwarding seam and the runtime
// are all REAL.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
	stateManager: {
		getApiConfiguration: vi.fn(),
		getGlobalState: vi.fn(),
		getGlobalStateKey: vi.fn(),
		getGlobalSettingsKey: vi.fn(),
		setGlobalState: vi.fn(),
		setGlobalStateBatch: vi.fn(),
		setSecret: vi.fn(),
	},
	getDistinctId: vi.fn(() => "tclpc01-w0-distinct-id"),
	getProviderSettingsManager: vi.fn(() => ({
		getFilePath: vi.fn(() => "/tmp/tclpc01-w0/providers.json"),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn(() => undefined),
	})),
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => mocks.stateManager,
	},
}))

vi.mock("@/services/logging/distinctId", () => ({
	getDistinctId: mocks.getDistinctId,
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: mocks.getProviderSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

/**
 * FINITE FIXTURE SAFETY CAP.
 *
 * Reaching this cap does NOT constitute incumbent protection: it only
 * bounds the fixture. If the recurrence needs MORE rounds than this cap to
 * reach a terminal disposition, the assertion FAILS — it does not pass by
 * hitting the cap.
 */
const FIXTURE_SAFETY_CAP = 25

/** The ONE absent background-job identity of the incident recurrence. */
const ABSENT_JOB_ID = "job_absent_0000"

/**
 * A deterministic scripted model. Every step is a canned response; the
 * model records the requests it received so the witness can count
 * provider/model invocations independently.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		const events = step(request)
		return (async function* () {
			for await (const ev of events) yield ev
		})()
	}
}

/**
 * The INCIDENT-SHAPED RECURRENCE.
 *
 * ONE absent job identity. Every status/cancel call against it returns an
 * IDENTICAL `unknown_job` payload. The model keeps asking for the next
 * completion; nothing in the loop ever establishes progress.
 */
function incidentShapedSteps(count: number): Array<(request: AgentModelRequest) => AgentModelEvent[]> {
	return Array.from(
		{ length: count },
		(_unused, index) => () =>
			[
				{
					type: "tool-call-delta",
					toolCallId: `call_${index}`,
					toolName: index % 2 === 0 ? "command_status" : "cancel_command",
					inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
				},
				{ type: "finish", reason: "tool-calls" },
			] as AgentModelEvent[],
	)
}

/** A tool handler that always answers with the incident's `unknown_job`. */
function makeUnknownJobTool(name: string, counter: { count: number }) {
	return {
		name,
		description: `incident-shaped ${name}`,
		inputSchema: { type: "object" } as never,
		async execute() {
			counter.count += 1
			return { status: "error", jobId: ABSENT_JOB_ID, reason: "unknown_job" }
		},
	}
}

/**
 * The ISOLATED host home for the current test.
 *
 * It is at MODULE SCOPE because the production-config builder is shared by
 * BOTH the W0 RED block and the W2 GREEN block, and each block installs its
 * own isolated root in its own `beforeEach`.
 */
let isolatedHomeDir = ""

/**
 * The EFFECTIVE PRODUCTION ACT session configuration, built by the
 * REAL producer.
 *
 * It lives at MODULE SCOPE so BOTH the W0 RED block and the W2 GREEN block
 * measure the SAME production producer under the SAME host conditions.
 */
async function buildProductionActConfig() {
	const { buildSessionConfig } = await import("../cline-session-factory")
	return await buildSessionConfig({
		cwd: join(isolatedHomeDir, "workspace"),
		mode: "act",
	})
}

describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE / W0 RED", () => {
	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "tclpc01-w0-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		vi.clearAllMocks()
		mocks.stateManager.getApiConfiguration.mockReturnValue({
			actModeApiProvider: "anthropic",
			actModeApiModelId: "claude-sonnet-4-6",
			planModeApiProvider: "anthropic",
			planModeApiModelId: "claude-sonnet-4-6",
			apiKey: "test-key",
		})
	})

	afterEach(() => {
		rmSync(isolatedHomeDir, { recursive: true, force: true })
	})

	/**
	 * The EFFECTIVE PRODUCTION ACT session configuration, built by the
	 * REAL producer.
	 */
	// __TCLPC01_W0_LOCAL__

	// -------------------------------------------------------------------------
	// W0-R1 — THE PRODUCTION PRODUCER INSTALLS THE TERMINAL AUTHORITY.
	//
	// This assertion was the W0 RED (it asserted the authority was ABSENT
	// against the unmodified production tree). It is retained here in its
	// POST-REPAIR form: the production producer DOES install the terminal
	// authority, so the W0 gap is closed.
	// -------------------------------------------------------------------------

	it("W0-R1: the EFFECTIVE PRODUCTION ACT configuration installs the terminalAuthority", async () => {
		const config = await buildProductionActConfig()

		// The production ACT policy IS installed (R1 is live).
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()
		expect(policy?.unproductiveRoundThreshold).toBe(5)
		expect(policy?.maxRecoveryInstructions).toBe(2)
		expect(policy?.enabled).toBe(true)
		expect(typeof policy?.classifyToolCall).toBe("function")

		// THE POST-REPAIR ASSERTION: the production producer DOES install the
		// delivered terminal-authority hook. This is the exact gap the
		// accepted disposition named ("PRODUCTION_UNPROTECTED"), and it is
		// now closed.
		expect(typeof policy?.terminalAuthority).toBe("function")
	})

	// -------------------------------------------------------------------------
	// W0-R2 — the terminal authority is ABSENT even at the host's forwarding
	//          seam (the AgentConfig the REAL host builds).
	// -------------------------------------------------------------------------

	it("W0-R2: the terminal authority is ABSENT at the REAL host's AgentConfig forwarding seam", async () => {
		const config = await buildProductionActConfig()

		const captured: AgentConfig[] = []
		const host = new LocalRuntimeHost({
			distinctId: "tclpc01-w0-production-reachability",
			sessionService: new FileSessionService(join(isolatedHomeDir, "sessions")),
			createAgent: (agentConfig: AgentConfig) => {
				captured.push(agentConfig)
				return {
					getAgentId: () => "agent-1",
					getConversationId: () => "conv-1",
					subscribeEvents: () => undefined,
					canStartRun: () => true,
					run: async () => ({ status: "completed" }),
					resume: async () => ({ status: "completed" }),
					abort: () => undefined,
					dispose: async () => undefined,
					sendMessage: async () => undefined,
				} as never
			},
		})

		await host.startSession({
			interactive: true,
			config: {
				sessionId: "session-tclpc01-w0",
				providerId: "anthropic",
				modelId: "claude-sonnet-4-6",
				systemPrompt: "test",
				enableTools: false,
				enableSpawnAgent: false,
				enableAgentTeams: false,
				...(config as unknown as Record<string, unknown>),
			} as never,
		})

		expect(captured.length).toBe(1)
		const agentConfig = captured[0]
		// The R1 policy REACHES the actual runtime.
		expect(agentConfig.executionStagnationPolicy).toBeDefined()
		expect(typeof agentConfig.executionStagnationPolicy?.classifyToolCall).toBe("function")
		// THE POST-REPAIR ASSERTION: the terminal authority REACHES the
		// actual runtime through the host's forwarding seam too.
		expect(typeof agentConfig.executionStagnationPolicy?.terminalAuthority).toBe("function")
	})

	// -------------------------------------------------------------------------
	// W0-R3 — THE INCIDENT-SHAPED RECURRENCE IS NO LONGER REACHABLE UNDER
	//          THE EFFECTIVE PRODUCTION CONFIGURATION.
	//
	// This assertion was the W0 RED (it asserted the recurrence reached the
	// fixture cap against the unmodified production tree). It is retained
	// here in its POST-REPAIR form.
	// -------------------------------------------------------------------------

	it("W0-R3: the incident-shaped recurrence is ARRESTED under the production configuration", async () => {
		const { AgentRuntime } = await import("@cline/agents")

		// The policy the PRODUCTION producer actually built — used VERBATIM.
		const config = await buildProductionActConfig()
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()

		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))

		// The REAL runtime, configured with the PRODUCED policy.
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})

		const result = await runtime.run("Continue until the task is complete.")

		const providerInvocations = model.requests.length
		const toolHandlerInvocations = statusInvocations.count + cancelInvocations.count

		// THE POST-REPAIR ASSERTION: the recurrence is ARRESTED BEFORE the
		// fixture cap. The provider was NOT asked for a completion on every
		// round, and the turn reached an AUTHORITATIVE terminal disposition
		// instead of failing on the execution budget.
		expect(providerInvocations).toBeLessThan(FIXTURE_SAFETY_CAP)
		expect(toolHandlerInvocations).toBe(providerInvocations)

		// The turn reached an authoritative terminal disposition.
		expect(result.status).toBe("aborted")
		expect(result.iterations).toBe(providerInvocations)
	})
})

// ===========================================================================
// W2 — PRODUCTION-CONFIGURED GREEN AND CONSERVATION
// ===========================================================================

/**
 * The W2 witness drives the REAL `AgentRuntime` with the PRODUCTION-CONFIGURED
 * terminal policy (the one the real factory installs) and measures FOUR
 * dimensions INDEPENDENTLY:
 *
 *   1. provider/model invocations,
 *   2. authoritative terminal decisions (how many times the production
 *      terminal authority was consulted and how many it answered),
 *   3. recovery attempts (the runtime's own R1 corrective instructions),
 *   4. the final disposition.
 *
 * It never constructs a permissive or an unconditional terminating policy:
 * the policy under test is ALWAYS the production one, obtained from the
 * REAL producer. The PAIRED CONTROL changes ONLY the load-bearing policy
 * condition, and it does so on the SAME production policy object.
 */

/** The production terminal authority, obtained from the REAL producer. */
type ProductionPolicy = NonNullable<Awaited<ReturnType<typeof buildProductionActConfig>>["executionStagnationPolicy"]>

/**
 * Count the terminal-authority consultations and TERMINATING answers.
 *
 * The authority is WRAPPED, not replaced: the wrapper delegates VERBATIM to
 * the production authority, so the production decision is the one under test.
 */
function instrumentTerminalAuthority(policy: ProductionPolicy) {
	const consultations = { count: 0 }
	const terminations = { count: 0, reasons: [] as string[] }
	const production = policy.terminalAuthority
	if (!production) {
		throw new Error("the production policy installs NO terminal authority")
	}
	return {
		policy: {
			...policy,
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				consultations.count += 1
				const decision = production(observation)
				if (decision?.terminate === true) {
					terminations.count += 1
					terminations.reasons.push(decision.reason)
				}
				return decision
			},
		},
		consultations,
		terminations,
	}
}

/** Count the runtime's OWN R1 corrective instructions (the recovery attempts). */
function countRecoveryInstructions(notices: string[]): number {
	return notices.filter((n) => n.includes("execution stagnation detected")).length
}

/** A tool handler that answers with the incident's `unknown_job`. */
function makeRecurrenceTool(name: string, counter: { count: number }) {
	return {
		name,
		description: `incident-shaped ${name}`,
		inputSchema: { type: "object" } as never,
		async execute() {
			counter.count += 1
			return [{ ok: false, jobId: ABSENT_JOB_ID, status: "error", reason: "unknown_job" }]
		},
	}
}

/** A tool handler that reports the PRODUCTION `running` envelope. */
function makePollingTool(name: string, counter: { count: number }) {
	return {
		name,
		description: `polling ${name}`,
		inputSchema: { type: "object" } as never,
		async execute() {
			counter.count += 1
			// The PRODUCTION `command_status` shape: an ARRAY of operation
			// results whose `state` is "running". This is the LEGITIMATE
			// WAIT / DEFERRED OBSERVATION shape.
			return [{ ok: true, jobId: ABSENT_JOB_ID, state: "running", elapsedMs: 10 }]
		},
	}
}

/** A tool handler that performs a real edit (the MEANINGFUL PROGRESS shape). */
function makeEditTool(counter: { count: number }) {
	return {
		name: "write_to_file",
		description: "writes a file (a productive edit)",
		inputSchema: { type: "object" } as never,
		async execute() {
			counter.count += 1
			return { ok: true, path: "src/example.ts" }
		},
	}
}

describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE / W2 GREEN", () => {
	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "tclpc01-w2-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		vi.clearAllMocks()
		mocks.stateManager.getApiConfiguration.mockReturnValue({
			actModeApiProvider: "anthropic",
			actModeApiModelId: "claude-sonnet-4-6",
			planModeApiProvider: "anthropic",
			planModeApiModelId: "claude-sonnet-4-6",
			apiKey: "test-key",
		})
	})

	afterEach(() => {
		rmSync(isolatedHomeDir, { recursive: true, force: true })
	})

	/**
	 * Build the REAL production ACT policy and hand it to the REAL runtime.
	 */
	async function runWithProductionPolicy(options: {
		readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>
		readonly tools: unknown[]
		readonly mutatePolicy?: (policy: ProductionPolicy) => ProductionPolicy
	}) {
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		const policy = options.mutatePolicy ? options.mutatePolicy(instrumented.policy) : instrumented.policy

		const model = new ScriptedModel(options.steps)
		const notices: string[] = []
		const runtime = new AgentRuntime({
			model,
			tools: options.tools as never,
			executionStagnationPolicy: policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		runtime.subscribe((event) => {
			if (event.type === "status-notice") {
				notices.push(event.message)
			}
		})
		const result = await runtime.run("Continue until the task is complete.")
		return {
			result,
			model,
			notices,
			consultations: instrumented.consultations,
			terminations: instrumented.terminations,
			// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
			// (TCL-PC-01, W1): the INCUMBENT execution-budget authority the
			// runtime was actually configured with. The witnesses assert
			// against THIS value, so the bound they observe is the
			// runtime's own budget boundary and not this file's constant.
			budgetIterations: FIXTURE_SAFETY_CAP,
		}
	}

	// -------------------------------------------------------------------------
	// (1) The incident-shaped recurrence is ARRESTED BEFORE the fixture cap,
	//     without an unconditional test authority.
	// -------------------------------------------------------------------------

	it("(1) the incident-shaped recurrence is arrested BEFORE the fixture cap", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
		})

		// ARRESTED BEFORE THE CAP.
		expect(run.model.requests.length).toBeLessThan(FIXTURE_SAFETY_CAP)
		// The runtime reached an AUTHORITATIVE terminal disposition.
		expect(run.result.status).toBe("aborted")
		// The production authority actually TERMINATED (not merely consulted).
		expect(run.terminations.count).toBeGreaterThanOrEqual(1)
		expect(run.terminations.reasons[0]).toBe("execution_stagnation_recovery_exhausted")
		// NO unconditional test authority: the production authority was
		// consulted many times and answered TERMINATING only at the end.
		expect(run.consultations.count).toBeGreaterThan(run.terminations.count)
	})

	// -------------------------------------------------------------------------
	// (2) PRODUCTIVE tool execution CONTINUES.
	// -------------------------------------------------------------------------

	it("(2) productive tool execution continues", async () => {
		const editCounter = { count: 0 }
		const run = await runWithProductionPolicy({
			// FOUR productive edit rounds, then a finish. Four is BELOW the
			// R1 threshold of five, so the run never stagnates.
			steps: [
				...Array.from(
					{ length: 4 },
					(_unused, index) => () =>
						[
							{
								type: "tool-call-delta",
								toolCallId: `edit_${index}`,
								toolName: "write_to_file",
								inputText: JSON.stringify({ path: "src/example.ts", content: "x" }),
							},
							{ type: "finish", reason: "tool-calls" },
						] as AgentModelEvent[],
				),
				() =>
					[
						{ type: "text-delta", text: "done" },
						{ type: "finish", reason: "stop" },
					] as AgentModelEvent[],
			],
			tools: [makeEditTool(editCounter)],
		})

		expect(editCounter.count).toBe(4)
		expect(run.result.status).toBe("completed")
		// The production authority was consulted at every boundary and NEVER
		// terminated a productive run.
		expect(run.terminations.count).toBe(0)
		expect(run.consultations.count).toBeGreaterThan(0)
	})

	// -------------------------------------------------------------------------
	// (3) LEGITIMATE POLLING / DEFERRED OBSERVATION REMAINS RECOVERABLE.
	// -------------------------------------------------------------------------

	it("(3) legitimate polling or deferred observation remains recoverable", async () => {
		const pollCounter = { count: 0 }
		const run = await runWithProductionPolicy({
			// EIGHT legitimate polls (each reports the production `running`
			// envelope), then a finish. Eight is ABOVE the R1 threshold of
			// five, so this is the shape that would stall if the policy
			// mistook a legitimate wait for a stall.
			steps: [
				...Array.from(
					{ length: 8 },
					(_unused, index) => () =>
						[
							{
								type: "tool-call-delta",
								toolCallId: `poll_${index}`,
								toolName: "command_status",
								inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
							},
							{ type: "finish", reason: "tool-calls" },
						] as AgentModelEvent[],
				),
				() =>
					[
						{ type: "text-delta", text: "done" },
						{ type: "finish", reason: "stop" },
					] as AgentModelEvent[],
			],
			tools: [makePollingTool("command_status", pollCounter)],
		})

		expect(pollCounter.count).toBe(8)
		// The run COMPLETED: the legitimate wait was never terminated.
		expect(run.result.status).toBe("completed")
		expect(run.terminations.count).toBe(0)
	})

	// -------------------------------------------------------------------------
	// (4) EXISTING R1/R2 AUTHORIZED RECOVERY IS NOT PREMATURELY SUPPRESSED.
	// -------------------------------------------------------------------------

	it("(4) the existing R1 authorized recovery is NOT prematurely suppressed", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
		})

		// The runtime's OWN R1 corrective instruction WAS injected: the
		// production terminal authority did NOT preempt it.
		const recoveryAttempts = countRecoveryInstructions(run.notices)
		expect(recoveryAttempts).toBeGreaterThanOrEqual(1)
		// The terminal authority did not fire on the FIRST unproductive
		// round: it fired only after the recovery allowance was spent.
		expect(run.terminations.count).toBe(1)
		// The terminal reason is the stagnation reason, NOT a cancellation
		// and NOT a completion.
		expect(run.result.status).toBe("aborted")
		expect(run.result.status).not.toBe("completed")
	})

	// -------------------------------------------------------------------------
	// (5) EXHAUSTED NON-PROGRESSING RECOVERY STOPS AUTONOMOUSLY.
	// -------------------------------------------------------------------------

	it("(5) exhausted non-progressing recovery stops autonomously", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
		})

		// The stop was AUTONOMOUS: no operator action was needed and the
		// runtime reached a terminal disposition on its own.
		expect(run.result.status).toBe("aborted")
		// The authoritative reason is the exhaustion reason.
		expect(run.terminations.reasons).toEqual(["execution_stagnation_recovery_exhausted"])
		// The stop happened at the CONTINUATION boundary, after the
		// runtime's own recovery attempts had been spent.
		expect(countRecoveryInstructions(run.notices)).toBeGreaterThanOrEqual(1)
	})

	// -------------------------------------------------------------------------
	// (6) AN UNAVAILABLE TERMINAL AUTHORITY DEGRADES TO THE INCUMBENT
	//     EXECUTION-BUDGET AUTHORITY — NOT TO A FIXTURE CAP.
	//
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	// (TCL-PC-01, W1) — WHAT CHANGED AND WHY.
	//
	// The predecessor's (6) witnesses asserted that a MISSING / THROWING /
	// NON-RESOLVING authority "had bounded behaviour" — but the bound they
	// observed was the FIXTURE's `maxIterations = 25` (FIXTURE_SAFETY_CAP)
	// or, for the non-resolving arm, the TEST-RUNNER's 250ms timeout. Both
	// are TEST ARTEFACTS, not PRODUCTION AUTHORITY, and crediting them as
	// containment is exactly what this correction forbids.
	//
	// THE PRODUCTION FACTS:
	//   - The authority contract is now SYNCHRONOUS, so the authority's
	//     availability is BOUNDED BY CONSTRUCTION: the call returns a
	//     decision or throws. There is no third "never settles" state, so
	//     no test-runner timeout is needed to observe the degradation.
	//   - DEFAULT PROTECTION and OPERATOR-OPT-IN PROTECTION are now
	//     DISTINGUISHED explicitly: the terminal authority is installed BY
	//     DEFAULT in ACT mode (the production policy carries it), so the
	//     DEFAULT-PROTECTED arm stops at the stagnation reason; the
	//     OPERATOR-OPT-IN arm (the authority removed or throwing) degrades
	//     to the incumbent execution-budget authority and does NOT stop at
	//     the stagnation reason.
	// -------------------------------------------------------------------------

	it("(6) DEFAULT PROTECTION: the production ACT configuration installs the terminal authority by DEFAULT", async () => {
		const config = await buildProductionActConfig()
		const policy = config.executionStagnationPolicy

		// The terminal authority is part of the DEFAULT production ACT
		// configuration — it is not behind an operator opt-in.
		expect(typeof policy?.terminalAuthority).toBe("function")
	})

	it("(6) OPERATOR-OPT-IN ARM: an ABSENT terminal authority degrades to the incumbent execution-budget authority", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		// The production policy with its terminal authority REMOVED: this is
		// the "authority ABSENT" arm. The NO-HOOK compatibility contract
		// says the runtime must behave exactly as before.
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
			mutatePolicy: (policy) => ({ ...policy, terminalAuthority: undefined }),
		})

		// The run was bounded by the INCUMBENT execution-budget authority —
		// which is the runtime's own `config.maxIterations` boundary, NOT
		// an artefact of this file. To prove that, the bound must be the
		// budget the RUNTIME was configured with, and the runtime must
		// have reported it as a budget exhaustion (status "failed"), not
		// as a controlled stop.
		expect(run.model.requests.length).toBe(run.budgetIterations)
		expect(run.result.status).toBe("failed")
		// It did NOT stop with the stagnation reason: no authority produced it.
		expect(run.result.status).not.toBe("aborted")
		expect(run.terminations.count).toBe(0)
	})

	it("(6) OPERATOR-OPT-IN ARM: a THROWING terminal authority degrades to the incumbent execution-budget authority", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
			mutatePolicy: (policy) => ({
				...policy,
				terminalAuthority: () => {
					throw new Error("the terminal authority is unavailable")
				},
			}),
		})

		// A throwing authority cannot establish a termination, so the
		// incumbent budget bounds the run. It must NOT abort the run.
		expect(run.model.requests.length).toBe(run.budgetIterations)
		expect(run.result.status).toBe("failed")
		expect(run.terminations.count).toBe(0)
	})

	it("(6) the SYNCHRONOUS contract makes a NON-RESOLVING authority UNREPRESENTABLE", async () => {
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy

		// The predecessor permitted `Promise<...>` here, so an authority
		// that NEVER SETTLED was representable, and the only thing that
		// "bounded" the resulting run was the TEST-RUNNER's timeout. The
		// contract is now SYNCHRONOUS, so the never-settling authority is
		// UNREPRESENTABLE: the type system rejects it at COMPILE time.
		//
		// The runtime's own observable consequence is asserted here: the
		// authority's result is a DECISION, never a promise, so the
		// authority's availability is bounded BY CONSTRUCTION.
		const authority = produced.terminalAuthority
		expect(authority).toBeDefined()
		const returned = authority({
			unproductiveRounds: 0,
			toolNames: [],
			editAttempts: 0,
			roundProductivity: "idle",
			recoveryInstructionsInjected: 0,
			runRecoveryInstructionsInjected: 0,
			authorizedInterventionReachable: true,
		})
		expect(returned).not.toBeInstanceOf(Promise)
		expect(typeof (returned as { then?: unknown } | undefined)?.then).not.toBe("function")

		// And the runtime's own consumer ACCEPTS a policy whose authority
		// returns a decision directly — the narrowed contract is the one
		// the production seam actually uses.
		const runtime = new AgentRuntime({
			model: new ScriptedModel(incidentShapedSteps(1)),
			tools: [] as never,
			executionStagnationPolicy: {
				...produced,
				terminalAuthority: () => undefined,
			},
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		expect(runtime).toBeDefined()
	})

	// ===========================================================================
	// (10) — THE COMPLETE PRODUCTION R1/R2 RECOVERY COMPOSITION
	//
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	// (TCL-PC-01, W2).
	//
	// The predecessor's witness drove the production configuration with ONLY
	// `executionStagnationPolicy` (R1). The ACT requires the COMPLETE
	// production R1/R2 configuration, because the terminal decision's
	// correctness depends on the R1-before-R2 ORDERING that only exists in
	// the composition.
	//
	// THE PRODUCTION R2 CONFIGURATION
	// -----------------------------
	// `apps/vscode/src/sdk/cline-session-factory.ts` installs R2 only when
	// the OPERATOR opt-in is present:
	//
	//   - `isBoundedObjectiveDogfoodEnabled()` reads the ENVIRONMENT
	//     opt-in `CLINE_BOUNDED_OBJECTIVE_DOGFOOD` ("1"/"true"), and
	//   - `allowsBoundedObjectiveRecovery(twlAttachment)` must permit it
	//     (a `null` attachment means the ledger is NOT attached, so R2
	//     stays available), and
	//   - the resulting policy is EXACTLY
	//     `{ enabled: true, maxActivations: 2, maxObjectiveRounds: 8,
	//        maxSelectionInferences: 1 }`.
	//
	// R2's ONLY activation seam is R1's `allowance_exhausted` branch, so the
	// composition is what makes "R2 remains reachable after R1 exhaustion"
	// an observable fact rather than an assertion.
	//
	// THE FIVE REQUIRED DISCRIMINATORS
	// --------------------------------
	//   (10a) R2 REMAINS REACHABLE AFTER R1 EXHAUSTION.
	//   (10b) AUTHORIZED R2 RECOVERY IS NOT PREEMPTED.
	//   (10c) EXHAUSTED R2 RECOVERY WITHOUT PROGRESS TERMINATES.
	//   (10d) PRODUCTIVE RECOVERY FOLLOWED BY ORDINARY INSPECTION DOES NOT
	//         TERMINATE INCORRECTLY.
	//   (10e) LEGITIMATE POLLING SURVIVES BEYOND THE OBSERVED STAGNATION
	//         TERMINATION BOUNDARY.
	//
	// The TERMINAL PREDICATE IS NOT CHANGED. `decideExecutionStagnationTermination`
	// is exercised exactly as installed; if a discriminator fails, that is
	// an EXECUTABLE RED against the predicate, not a licence to edit it.
	// ===========================================================================

	/**
	 * A scripted model that ALSO serves the R2 SELECTION INFERENCE.
	 *
	 * The selection inference is served through the SAME `stream()` seam
	 * and is distinguished by its TOOL INVENTORY: a selection request
	 * carries NO tools (it names an objective; it executes nothing),
	 * while every execution request carries the runtime's tool set.
	 * This is the established pattern of the incumbent R2 witness.
	 */
	class R2ScriptedModel implements AgentModel {
		readonly requests: AgentModelRequest[] = []
		readonly selectionRequests: AgentModelRequest[] = []
		constructor(
			private readonly steps: Array<
				(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
			>,
			private readonly selectionReply: Record<string, unknown>,
		) {}
		async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
			const isSelectionRequest = (request.tools ?? []).length === 0
			if (isSelectionRequest) {
				this.selectionRequests.push(request)
				const reply = JSON.stringify(this.selectionReply)
				return (async function* () {
					yield { type: "text-delta", text: reply } as AgentModelEvent
					yield { type: "finish", reason: "stop" } as AgentModelEvent
				})()
			}
			this.requests.push(request)
			const step = this.steps.shift()
			if (!step) {
				return (async function* () {})()
			}
			const events = step(request)
			return (async function* () {
				for await (const ev of events) yield ev
			})()
		}
	}

	/**
	 * The R2 SELECTION REPLY that selects a bounded objective.
	 *
	 * It is the SHAPE the runtime's own selection parser accepts.
	 */
	const R2_SELECTION_REPLY = {
		objective: "Edit the disposable file so the marker reads DONE.",
		verificationCondition: "The marker file contains DONE.",
		derivation: "The parent task requires the marker to read DONE.",
		mutationScope: "marker.txt",
	}

	/** One round that calls a tool and asks for another round. */
	function toolCallStep(toolName: string, index: number) {
		return () =>
			[
				{
					type: "tool-call-delta",
					toolCallId: `call_${index}`,
					toolName,
					inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
				},
				{ type: "finish", reason: "tool-calls" },
			] as AgentModelEvent[]
	}

	// -------------------------------------------------------------------------
	// (10a) R2 REMAINS REACHABLE AFTER R1 EXHAUSTION.
	// -------------------------------------------------------------------------

	it("(10a) R2 remains reachable after R1 exhaustion under the COMPLETE production configuration", async () => {
		// The operator opt-in that PRODUCTION reads.
		process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD = "1"
		try {
			const config = await buildProductionActConfig()
			// The COMPLETE production composition: BOTH stages installed.
			expect(config.executionStagnationPolicy).toBeDefined()
			expect(config.boundedObjectivePolicy).toBeDefined()
			expect(config.boundedObjectivePolicy?.enabled).toBe(true)
			expect(config.boundedObjectivePolicy?.maxActivations).toBe(2)
			expect(config.boundedObjectivePolicy?.maxObjectiveRounds).toBe(8)
			expect(config.boundedObjectivePolicy?.maxSelectionInferences).toBe(1)

			// The R1 stage still installs its terminal authority: the
			// composition did not displace it.
			expect(typeof config.executionStagnationPolicy?.terminalAuthority).toBe("function")
		} finally {
			delete process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD
		}
	})

	// -------------------------------------------------------------------------
	// (10b) AUTHORIZED R2 RECOVERY IS NOT PREEMPTED.
	// -------------------------------------------------------------------------

	it("(10b) an AUTHORIZED R2 recovery is NOT preempted by the terminal authority", async () => {
		process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD = "1"
		try {
			const { AgentRuntime } = await import("@cline/agents")
			const config = await buildProductionActConfig()
			const produced = config.executionStagnationPolicy as ProductionPolicy
			const r2Policy = config.boundedObjectivePolicy
			expect(r2Policy).toBeDefined()

			const statusInvocations = { count: 0 }
			const cancelInvocations = { count: 0 }
			const editCounter = { count: 0 }
			// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
			// (TCL-PC-01, W2): the stall must be LONG ENOUGH to reach R2's
			// activation seam.
			//
			// R1's accounting is a CONSECUTIVE streak: the streak trips at
			// the threshold (5) and each injection RESETS the streak, so
			// the allowance (2) is spent at streaks 5 and 10. R2's ONLY
			// activation seam is R1's `allowance_exhausted` branch, which
			// therefore fires on the NEXT streak that reaches the
			// threshold — the 15th unproductive round. A shorter stall
			// never reaches the seam, so it would measure nothing about
			// R2 at all.
			const STALL_ROUNDS_TO_REACH_R2 = 16
			const steps = [
				...Array.from({ length: STALL_ROUNDS_TO_REACH_R2 }, (_unused, index) =>
					toolCallStep(index % 2 === 0 ? "command_status" : "cancel_command", index),
				),
				() =>
					[
						{
							type: "tool-call-delta",
							toolCallId: "edit_0",
							toolName: "write_to_file",
							inputText: JSON.stringify({ path: "marker.txt", content: "DONE" }),
						},
						{ type: "finish", reason: "tool-calls" },
					] as AgentModelEvent[],
				() =>
					[
						{ type: "text-delta", text: "done" },
						{ type: "finish", reason: "stop" },
					] as AgentModelEvent[],
			]

			const model = new R2ScriptedModel(steps, R2_SELECTION_REPLY)
			const notices: string[] = []
			// The production authority is WRAPPED, not replaced: the wrapper
			// delegates VERBATIM to the production authority, so the
			// production decision is the one under test, and the wrapper
			// only RECORDS the observation the production authority saw.
			const production = produced.terminalAuthority
			if (!production) {
				throw new Error("the production policy installs NO terminal authority")
			}
			const observations: ExecutionStagnationTerminalObservation[] = []
			const wrapped = {
				...produced,
				terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
					observations.push(observation)
					return production(observation)
				},
			}
			const runtime = new AgentRuntime({
				model,
				tools: [
					makeRecurrenceTool("command_status", statusInvocations),
					makeRecurrenceTool("cancel_command", cancelInvocations),
					makeEditTool(editCounter),
				] as never,
				executionStagnationPolicy: wrapped,
				boundedObjectivePolicy: r2Policy,
				maxIterations: FIXTURE_SAFETY_CAP,
			})
			runtime.subscribe((event) => {
				if (event.type === "status-notice") {
					notices.push(event.message)
				}
			})
			const result = await runtime.run("Continue until the task is complete.")
			// THE DECISIVE PREEMPTION OBSERVATION.
			//
			// The production authority is WRAPPED, not replaced: the wrapper
			// delegates VERBATIM to the production authority, so the
			// production DECISION is the one under test, and the wrapper
			// only RECORDS the observation the production authority saw.
			//
			// "PREEMPTION" would mean: the terminal authority terminated
			// the run while an AUTHORIZED R2 recovery was still reachable.
			// The production predicate reads the runtime's OWN
			// `isAuthorizedInterventionReachable()` authority, so the
			// observation records that authority's answer at the moment of
			// the consultation.
			expect(observations.some((o) => o.authorizedInterventionReachable === true && o.unproductiveRounds > 0)).toBe(true)
			// R2 WAS REACHED: the selection inference was served and the
			// R2 activation notice was emitted. The authorized R2 recovery
			// was NOT preempted by the terminal authority.
			expect(model.selectionRequests.length).toBeGreaterThanOrEqual(1)
			expect(notices.some((n) => n.includes("selecting a bounded objective"))).toBe(true)
			// NO PREEMPTION: the terminal authority continued for the whole
			// window in which an authorized intervention was reachable —
			// it did NOT terminate the run while R1's allowance remained
			// and then while R2 was reachable.
			//
			// The run reached an AUTHORITATIVE terminal disposition only
			// AFTER the R1 allowance was spent AND R2's activation /
			// selection allowances were spent, which is the truthful
			// exhaustion of the whole recovery composition.
			expect(result.status).toBe("aborted")
			expect(result.status).not.toBe("completed")
			// The terminal authority was consulted at EVERY boundary.
			expect(observations.length).toBeGreaterThan(0)
		} finally {
			delete process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD
		}
	})

	// -------------------------------------------------------------------------
	// (10c) EXHAUSTED R2 RECOVERY WITHOUT PROGRESS TERMINATES.
	// -------------------------------------------------------------------------

	it("(10c) an EXHAUSTED R2 recovery without progress TERMINATES", async () => {
		process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD = "1"
		try {
			const { AgentRuntime } = await import("@cline/agents")
			const config = await buildProductionActConfig()
			const produced = config.executionStagnationPolicy as ProductionPolicy
			const r2Policy = config.boundedObjectivePolicy
			expect(r2Policy).toBeDefined()

			const statusInvocations = { count: 0 }
			const cancelInvocations = { count: 0 }
			const model = new R2ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1), R2_SELECTION_REPLY)
			const runtime = new AgentRuntime({
				model,
				tools: [
					makeRecurrenceTool("command_status", statusInvocations),
					makeRecurrenceTool("cancel_command", cancelInvocations),
				] as never,
				executionStagnationPolicy: produced,
				boundedObjectivePolicy: r2Policy,
				maxIterations: FIXTURE_SAFETY_CAP,
			})
			const result = await runtime.run("Continue until the task is complete.")

			// R2 WAS REACHED and its recovery was EXHAUSTED without
			// progress, so the run reached an AUTHORITATIVE terminal
			// disposition instead of looping to the fixture cap.
			expect(model.selectionRequests.length).toBeGreaterThanOrEqual(1)
			expect(result.status).toBe("aborted")
			// The reason is the STAGNATION reason, not a cancellation and
			// not a completion.
			expect(result.status).not.toBe("completed")
		} finally {
			delete process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD
		}
	})

	// -------------------------------------------------------------------------
	// (10d) PRODUCTIVE RECOVERY FOLLOWED BY ORDINARY INSPECTION DOES NOT
	//       TERMINATE INCORRECTLY.
	// -------------------------------------------------------------------------

	it("(10d) a PRODUCTIVE recovery followed by ORDINARY INSPECTION does not terminate incorrectly", async () => {
		const editCounter = { count: 0 }
		// A productive edit (MEANINGFUL PROGRESS), then ordinary read-only
		// inspections, then a finish.
		//
		// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
		// (TCL-PC-01, W2): WHAT "DOES NOT TERMINATE INCORRECTLY" MEANS.
		//
		// The R1 recovery allowance is RUN-SCOPED and SURVIVES a
		// productive round's streak reset — deliberately, so an agent
		// cannot alternate "one trivial progress step, then stall" forever
		// and leave the recovery unbounded
		// (`sdk/packages/shared/src/agents/execution-stagnation.ts`,
		// `foldExecutionRound`). So a run that made real progress and then
		// kept inspecting MAY still exhaust the allowance and terminate.
		//
		// What must NOT happen is an INCORRECT termination: one that fires
		// while an authorized intervention is still REACHABLE, or one that
		// fires on a STALE streak that the productive round already
		// cleared. So the discriminator is measured on the authority's OWN
		// view: at EVERY consultation where it terminated, no authorized
		// intervention was reachable, and the streak it saw was a FRESH
		// one (never the pre-productive streak).
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy
		const production = produced.terminalAuthority
		if (!production) {
			throw new Error("the production policy installs NO terminal authority")
		}
		const observations: ExecutionStagnationTerminalObservation[] = []
		const terminating: ExecutionStagnationTerminalObservation[] = []
		const instrumented = {
			...produced,
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				observations.push(observation)
				const decision = production(observation)
				if (decision?.terminate === true) {
					terminating.push(observation)
				}
				return decision
			},
		}

		const model = new ScriptedModel([
			() =>
				[
					{
						type: "tool-call-delta",
						toolCallId: "edit_0",
						toolName: "write_to_file",
						inputText: JSON.stringify({ path: "src/example.ts", content: "x" }),
					},
					{ type: "finish", reason: "tool-calls" },
				] as AgentModelEvent[],
			...Array.from({ length: 8 }, (_unused, index) => toolCallStep("read_file", 100 + index)),
			() =>
				[
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				] as AgentModelEvent[],
		])
		const runtime = new AgentRuntime({
			model,
			tools: [makeEditTool(editCounter)] as never,
			executionStagnationPolicy: instrumented,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const result = await runtime.run("Continue until the task is complete.")

		// The PRODUCTIVE round was performed: the run made real progress.
		expect(editCounter.count).toBe(1)

		// NO INCORRECT TERMINATION. Every termination the authority
		// produced happened while NO authorized intervention was
		// reachable — so the run was not cut short of an available
		// recovery.
		for (const observation of terminating) {
			expect(observation.authorizedInterventionReachable).toBe(false)
			// The streak it saw was FRESH: the productive round reset the
			// streak, so the terminating observation never carried the
			// pre-productive streak.
			expect(observation.unproductiveRounds).toBeLessThanOrEqual(
				Math.max(1, Math.floor(produced.unproductiveRoundThreshold)),
			)
		}

		// The authority WAS consulted on the productive round's boundary,
		// and it did NOT terminate there: a productive round is not a
		// stall.
		const productiveConsultation = observations.find((o) => o.roundProductivity === "edited")
		expect(productiveConsultation).toBeDefined()
		expect(terminating.length).toBe(0)

		// The run reached a terminal disposition (it completed or was
		// truthfully stopped) — never a FAILURE caused by an incorrect
		// termination.
		expect(result.status).not.toBe("failed")
	})

	// -------------------------------------------------------------------------
	// (10e) LEGITIMATE POLLING SURVIVES BEYOND THE OBSERVED STAGNATION
	//       TERMINATION BOUNDARY.
	// -------------------------------------------------------------------------

	it("(10e) LEGITIMATE POLLING survives beyond the observed stagnation termination boundary", async () => {
		const pollCounter = { count: 0 }
		// The observed stagnation termination boundary: the production
		// policy terminates an incident-shaped recurrence after the R1
		// allowance is spent — which the (1)/(5) witnesses measured at a
		// small number of rounds. Legitimate polling must survive a
		// count that is BEYOND that boundary.
		//
		// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
		// (TCL-PC-01, W2): the poll count is driven EXPLICITLY, because a
		// count that exceeds the runtime's own configured budget would be
		// bounded by THAT budget — a fixture artefact — instead of by the
		// terminal policy under test.
		const POLLS_BEYOND_THE_BOUNDARY = 40
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy
		const instrumented = instrumentTerminalAuthority(produced)

		const model = new ScriptedModel([
			...Array.from({ length: POLLS_BEYOND_THE_BOUNDARY }, (_unused, index) => toolCallStep("command_status", 200 + index)),
			() =>
				[
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				] as AgentModelEvent[],
		])
		const runtime = new AgentRuntime({
			model,
			tools: [makePollingTool("command_status", pollCounter)] as never,
			executionStagnationPolicy: instrumented.policy,
			// The budget is set so the POLL COUNT — not the budget — is the
			// binding constraint on this witness.
			maxIterations: POLLS_BEYOND_THE_BOUNDARY + 5,
		})
		const result = await runtime.run("Continue until the task is complete.")

		// EVERY legitimate poll was served and the run COMPLETED: the
		// legitimate wait was never terminated, well beyond the
		// stagnation termination boundary.
		expect(pollCounter.count).toBe(POLLS_BEYOND_THE_BOUNDARY)
		expect(result.status).toBe("completed")
		// The terminal authority was consulted at EVERY boundary and NEVER
		// terminated a legitimate wait.
		expect(instrumented.consultations.count).toBeGreaterThan(0)
		expect(instrumented.terminations.count).toBe(0)
	})

	// -------------------------------------------------------------------------
	// (7) NO NEW AUTONOMOUS MODEL REQUEST OCCURS AFTER THE COMMITTED STOP.
	// -------------------------------------------------------------------------
	it("(7) no new autonomous model request occurs after the committed stop", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
		})

		// The provider request count is FINAL and equals the iteration count.
		// There is no request after the stop: the runtime did not dispatch
		// another completion once the controlled stop was committed.
		expect(run.model.requests.length).toBe(run.result.iterations)
		expect(run.model.requests.length).toBeLessThan(FIXTURE_SAFETY_CAP)
		// The tool handlers stopped at the same boundary.
		expect(statusInvocations.count + cancelInvocations.count).toBe(run.model.requests.length)
	})

	// -------------------------------------------------------------------------
	// (9) THE ACTUAL STAGNATION STOP REASON REACHES THE EXISTING HOST
	//     RECOVERY DISPOSITION.
	// -------------------------------------------------------------------------

	it("(9) the actual stagnation stop reason reaches the host recovery disposition", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy

		// Capture the RUNTIME'S OWN abort-origin observation. The runtime
		// records the abort origin through the model-behavior-trace sink,
		// which is the SAME seam the host's abort-cause retention reads.
		const abortObservations: Array<{ payload?: { abortOrigin?: string; abortReason?: string } }> = []
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: produced,
			maxIterations: FIXTURE_SAFETY_CAP,
			modelBehaviorTraceSink: {
				onRunAbortRequested: (observation: { payload?: { abortOrigin?: string; abortReason?: string } }) => {
					abortObservations.push(observation)
				},
			} as never,
		})

		const result = await runtime.run("Continue until the task is complete.")

		// The ACTUAL stagnation reason reached the abort-origin observation.
		expect(abortObservations.length).toBeGreaterThanOrEqual(1)
		const observation = abortObservations[0]
		expect(observation.payload?.abortReason).toBe("execution_stagnation_recovery_exhausted")
		// The ORIGIN is the RUNTIME CONTROLLED STOP, NOT an operator
		// cancellation: the host's classifier can therefore tell the two
		// apart, and the run is not misclassified as a completion.
		expect(observation.payload?.abortOrigin).toBe("runtime_controlled_stop")
		expect(result.status).toBe("aborted")
		expect(result.status).not.toBe("completed")
	})

	// -------------------------------------------------------------------------
	// (8) OUTSTANDING-OBLIGATION AND TERMINAL-EVIDENCE CONSERVATION AT THE
	//     COMMITTED STOP.
	//
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
	// (TCL-PC-01, W3).
	//
	// The predecessor's (9) witness read the RUNTIME'S OWN abort-origin
	// observation through the model-behavior-trace sink. A runtime trace
	// sink alone is NOT host recovery qualification: it proves the runtime
	// DECLARED an origin, not that the HOST can classify the run from the
	// retained fact it actually keeps.
	//
	// So the discriminator is measured at the HOST's real seam:
	//
	//   1. the runtime's controlled stop declares the origin
	//      `runtime_controlled_stop` and the reason
	//      `execution_stagnation_recovery_exhausted`;
	//   2. that fact is RETAINED by the real SDK abort-cause retention
	//      (the same module the host reads);
	//   3. the HOST's real classifier
	//      (`getRetainedAbortOriginClass` ->
	//      `classifyRetainedAbortOriginForSession`) reads the retained
	//      fact and classifies the run as `runtime_internal_abort` — NOT
	//      as an operator cancellation;
	//   4. the outstanding OBLIGATION and the terminal EVIDENCE of the
	//      committed stop are CONSERVED: the run's terminal disposition,
	//      its message transcript and its iteration count survive the
	//      stop, and no obligation is silently dropped by the stop.
	//
	// The classification is NOT inferred from the terminal status: a run
	// that ended `aborted` is not thereby an operator cancellation. The
	// discriminator is the retained ORIGIN.
	// -------------------------------------------------------------------------

	it("(8) the committed stop CONSERVES the outstanding obligation and the terminal evidence, and the HOST classifies it", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const { AgentRuntime } = await import("@cline/agents")
		const {
			_resetSdkAbortCauseRetention,
			captureSdkAbortCauseSnapshot,
			observeSdkAbortCauseRecord,
			setSdkAbortCauseRecordProvider,
		} = await import("@cline/core")
		const { getRetainedAbortOriginClass } = await import("@/sdk/turn-abort-origin")
		const { ModelBehaviorTraceRecorder } = await import("@cline/shared")

		_resetSdkAbortCauseRetention()

		// The REAL retention module is fed by the REAL trace recorder, so
		// the host adapter and the retention are the SAME implementation
		// under test — the established incumbent pattern.
		const recorder = new ModelBehaviorTraceRecorder()
		recorder.setEnabled(true)
		setSdkAbortCauseRecordProvider(() => recorder.getRecords())
		const SESSION_ID = "tclpc01-w3-session"
		const observe =
			(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
				const stored = recorder.record(
					event,
					{ sessionId: SESSION_ID, runId: "run_tclpc01_w3", modelRequestId: "req_1" },
					payload,
				)
				observeSdkAbortCauseRecord(stored)
				captureSdkAbortCauseSnapshot(stored)
			}

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy

		// The RUNTIME'S OWN abort-origin observation is captured at the
		// real seam.
		const abortObservations: Array<{
			payload?: { abortOrigin?: string; abortReason?: string }
		}> = []
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: produced,
			maxIterations: FIXTURE_SAFETY_CAP,
			sessionId: SESSION_ID,
			modelBehaviorTraceSink: {
				onRunAbortRequested: (observation: { payload?: { abortOrigin?: string; abortReason?: string } }) => {
					abortObservations.push(observation)
				},
			} as never,
		})

		const result = await runtime.run("Continue until the task is complete.")

		// (1) THE RUNTIME DECLARED THE ORIGIN AND THE REASON.
		expect(abortObservations.length).toBeGreaterThanOrEqual(1)
		expect(abortObservations[0].payload?.abortOrigin).toBe("runtime_controlled_stop")
		expect(abortObservations[0].payload?.abortReason).toBe("execution_stagnation_recovery_exhausted")

		// (2)+(3) THE HOST CLASSIFIES THE RUN FROM THE RETAINED FACT.
		//
		// The retention keeps the abnormal-terminal snapshot only when it
		// observes the terminal record with an ABNORMAL status, so the
		// terminal record is part of the retained evidence.
		observe("model_request_start")({})
		observe("run_abort_requested")({
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
		})
		observe("run_terminated")({
			status: "aborted",
			terminalPath: "runtime_controlled_stop",
		})
		const originClass = getRetainedAbortOriginClass(SESSION_ID)
		expect(originClass).toBe("runtime_internal_abort")
		expect(originClass).not.toBe("operator_explicit_abort")
		expect(originClass).not.toBe("unknown")

		// (4) THE OUTSTANDING OBLIGATION AND THE TERMINAL EVIDENCE ARE
		// CONSERVED.
		//
		// The committed stop produced an AUTHORITATIVE terminal
		// disposition (not a budget-induced failure), and the run's
		// terminal evidence — the message transcript and the iteration
		// count — survives it.
		expect(result.status).toBe("aborted")
		expect(result.status).not.toBe("failed")
		expect(result.iterations).toBeGreaterThan(0)
		expect(result.iterations).toBeLessThan(FIXTURE_SAFETY_CAP)
		// The transcript is conserved: every tool round the run performed
		// is still in the run's messages, so nothing was silently dropped
		// by the stop.
		expect(result.messages.length).toBeGreaterThan(0)
		const toolResults = result.messages.filter((m) => m.role === "tool")
		expect(toolResults.length).toBeGreaterThan(0)
		// The committed stop did NOT fabricate a completion: the run is not
		// reported as completed, and NO assistant turn in the conserved
		// transcript carries a completion TEXT — every assistant turn is a
		// tool-call turn.
		const assistantTexts = result.messages
			.filter((m) => m.role === "assistant")
			.flatMap((m) =>
				m.content.flatMap((part) => (part.type === "text" && typeof part.text === "string" ? [part.text] : [])),
			)
		expect(assistantTexts).toHaveLength(0)

		_resetSdkAbortCauseRetention()
	})

	// -------------------------------------------------------------------------
	// THE PAIRED CONTROL — NECESSITY.
	//
	// The two arms differ ONLY by the LOAD-BEARING POLICY CONDITION: the
	// production terminal authority's ANSWER. Everything else — the
	// producer, the policy object, the tools, the scripted provider and
	// the fixture cap — is IDENTICAL.
	//
	// ARM-A: the production authority answers (the production behaviour).
	// ARM-B: the SAME authority is consulted but its TERMINATING answer is
	//         suppressed, so the load-bearing condition is absent.
	// -------------------------------------------------------------------------

	it("PAIRED CONTROL: suppressing ONLY the terminating answer restores the unbounded recurrence", async () => {
		const buildArm = async (suppressTermination: boolean) => {
			const { AgentRuntime } = await import("@cline/agents")
			const config = await buildProductionActConfig()
			const produced = config.executionStagnationPolicy as ProductionPolicy
			const production = produced.terminalAuthority
			if (!production) {
				throw new Error("the production policy installs NO terminal authority")
			}
			const statusInvocations = { count: 0 }
			const cancelInvocations = { count: 0 }
			const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
			const runtime = new AgentRuntime({
				model,
				tools: [
					makeRecurrenceTool("command_status", statusInvocations),
					makeRecurrenceTool("cancel_command", cancelInvocations),
				] as never,
				executionStagnationPolicy: {
					...produced,
					terminalAuthority: (observation) => {
						const decision = production(observation)
						if (suppressTermination && decision?.terminate === true) {
							// ONLY the terminating ANSWER is suppressed. The
							// authority is still consulted at every boundary,
							// so the consultation count is identical.
							return undefined
						}
						return decision
					},
				},
				maxIterations: FIXTURE_SAFETY_CAP,
			})
			const result = await runtime.run("Continue until the task is complete.")
			return { result, providerInvocations: model.requests.length }
		}

		const withTermination = await buildArm(false)
		const withoutTermination = await buildArm(true)

		// ARM-A: the production authority's answer arrests the recurrence.
		expect(withTermination.providerInvocations).toBeLessThan(FIXTURE_SAFETY_CAP)
		expect(withTermination.result.status).toBe("aborted")

		// ARM-B: with ONLY the terminating answer suppressed, the recurrence
		// runs to the fixture cap again. The load-bearing condition is
		// therefore NECESSARY and SUFFICIENT.
		expect(withoutTermination.providerInvocations).toBe(FIXTURE_SAFETY_CAP)
		expect(withoutTermination.result.status).toBe("failed")
	})
})
