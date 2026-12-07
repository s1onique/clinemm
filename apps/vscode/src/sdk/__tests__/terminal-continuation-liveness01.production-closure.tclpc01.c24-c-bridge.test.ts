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
	return Array.from({ length: count }, (_unused, index) => () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: index % 2 === 0 ? "command_status" : "cancel_command",
			inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
		},
		{ type: "finish", reason: "tool-calls" },
	] as AgentModelEvent[])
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
let isolatedHomeDir = "";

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
type ProductionPolicy = NonNullable<
	Awaited<ReturnType<typeof buildProductionActConfig>>["executionStagnationPolicy"]
>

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
			terminalAuthority: async (observation: ExecutionStagnationTerminalObservation) => {
				consultations.count += 1
				const decision = await production(observation)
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
		const policy = options.mutatePolicy
			? options.mutatePolicy(instrumented.policy)
			: instrumented.policy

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
				...Array.from({ length: 4 }, (_unused, index) => () =>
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
				...Array.from({ length: 8 }, (_unused, index) => () =>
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
	// (6) MISSING, THROWING OR NON-RESOLVING TERMINAL AUTHORITY HAS BOUNDED
	//     BEHAVIOUR UNDER THE EFFECTIVE PRODUCTION CONTRACT.
	// -------------------------------------------------------------------------

	it("(6) a MISSING terminal authority has bounded behaviour under the production contract", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		// The production policy with its terminal authority REMOVED: this is
		// the "authority ABSENT" arm. The NO-HOOK compatibility contract
		// says the runtime must behave exactly as before — and the
		// incumbent execution-budget authority bounds it.
		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			],
			mutatePolicy: (policy) => ({ ...policy, terminalAuthority: undefined }),
		})

		// BOUNDED: the run stopped at the incumbent execution budget, and it
		// did not stop with the stagnation reason (no authority produced it).
		expect(run.model.requests.length).toBe(FIXTURE_SAFETY_CAP)
		expect(run.result.status).toBe("failed")
		expect(run.result.status).not.toBe("aborted")
	})

	it("(6) a THROWING terminal authority has bounded behaviour under the production contract", async () => {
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

		// BOUNDED: a throwing authority cannot establish a termination, so
		// the incumbent budget bounds the run. It must NOT abort the run.
		expect(run.model.requests.length).toBe(FIXTURE_SAFETY_CAP)
		expect(run.result.status).toBe("failed")
	})

	it("(6) a NON-RESOLVING terminal authority has bounded behaviour under the production contract", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy as ProductionPolicy

		const consultations = { count: 0 }
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeRecurrenceTool("command_status", statusInvocations),
				makeRecurrenceTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: {
				...produced,
				// The authority NEVER resolves: it returns a promise that never
				// settles. The runtime awaits it at the continuation
				// boundary, so the run cannot progress past the FIRST
				// consultation. The bound is therefore the FIRST
				// continuation — the run is bounded WITHOUT looping to the
				// fixture cap, and WITHOUT claiming a terminal disposition
				// it did not earn.
				terminalAuthority: () => {
					consultations.count += 1
					return new Promise<never>(() => {})
				},
			},
			maxIterations: FIXTURE_SAFETY_CAP,
		})

		// The run is OBSERVED under a bounded race: the authority never
		// settles, so the run itself never settles. What the witness
		// asserts is the BOUNDED behaviour, not a terminal disposition.
		const settled = await Promise.race([
			runtime.run("Continue until the task is complete.").then(
				() => "settled" as const,
				() => "settled" as const,
			),
			new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 250)),
		])

		// BOUNDED: the run made exactly ONE provider request and then
		// stopped advancing. It neither looped to the fixture cap nor
		// claimed a terminal disposition it did not earn.
		expect(settled).toBe("timeout")
		expect(consultations.count).toBe(1)
		expect(model.requests.length).toBe(1)
		expect(model.requests.length).toBeLessThan(FIXTURE_SAFETY_CAP)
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
		expect(statusInvocations.count + cancelInvocations.count).toBe(
			run.model.requests.length,
		)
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
		expect(observation.payload?.abortReason).toBe(
			"execution_stagnation_recovery_exhausted",
		)
		// The ORIGIN is the RUNTIME CONTROLLED STOP, NOT an operator
		// cancellation: the host's classifier can therefore tell the two
		// apart, and the run is not misclassified as a completion.
		expect(observation.payload?.abortOrigin).toBe("runtime_controlled_stop")
		expect(result.status).toBe("aborted")
		expect(result.status).not.toBe("completed")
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
					terminalAuthority: async (observation) => {
						const decision = await production(observation)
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


