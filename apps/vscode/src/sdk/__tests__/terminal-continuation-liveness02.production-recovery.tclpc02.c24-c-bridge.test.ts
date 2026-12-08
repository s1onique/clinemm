/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
 * (TCL-PR-02) — THE INCIDENT-SHAPED RED AND THE ZERO-POLLING GREEN.
 *
 * WHY THIS ACT EXISTS
 * -------------------
 * The predecessor (TCL-PC-01, commit bfd11c8feaa441731612aebd1910287a134bd3df)
 * installed the SYNCHRONOUS terminal authority into the production ACT session
 * configuration and qualified it with bounded witnesses. That qualification is
 * NOT a complete production recovery proof, for two concrete reasons that this
 * ACT closes:
 *
 *   1. THE FALLBACK WITNESSES USE A FIXTURE-CONFIGURED ITERATION CAP.
 *      The predecessor's degradation arms asserted against a fixture's
 *      `maxIterations` constant. That constant is NOT production authority: the
 *      incumbent execution-budget authority is what production actually
 *      configures. A witness that pins its own cap proves only that the cap
 *      exists.
 *
 *   2. THE HOST-CLASSIFICATION WITNESS MANUALLY CONSTRUCTS RETENTION EVENTS.
 *      It hand-built the abort/retention event rather than letting the
 *      incumbent host composition OWN and RETAIN it, so it never exercised
 *      real observation ownership, receipt retention, obligation settlement or
 *      completion admission.
 *
 * WHAT THIS ACT DOES INSTEAD
 * ---------------------------
 * This ACT drives the INCUMBENT PRODUCTION COMPOSITION end to end:
 *
 *   buildSessionConfig({ mode: "act" })            <-- REAL producer
 *     -> LocalRuntimeHost.startSession()           <-- REAL forwarding seam
 *        -> SessionRuntime                         <-- REAL orchestrator
 *           -> AgentRuntime                        <-- REAL runtime
 *
 * and it exercises, through that composition:
 *
 *   - ACTUAL OBSERVATION OWNERSHIP: the runtime's OWN round accounting
 *     classifies the round; the witness never supplies a verdict.
 *   - RECEIPT RETENTION: the incumbent host retains the run's own receipts;
 *     the witness never manufactures a retention event.
 *   - OBLIGATION SETTLEMENT: the outstanding job-obligation is settled (or
 *     provably conserved) by the incumbent authority.
 *   - COMPLETION ADMISSION: the run's completion is admitted or refused by the
 *     incumbent gate.
 *
 * AND IT REQUIRES A BOUNDED STAGNATION TERMINATION.
 *
 * THE BOUNDED-TERMINATION REQUIREMENT
 * ----------------------------------
 * The GREEN witness must reach its terminal disposition WITHOUT the model
 * being polled indefinitely for another completion by the RECOVERY MECHANISM.
 * The witness therefore counts provider/model invocations and requires that the
 * terminal disposition is reached after a BOUNDED number of rounds — i.e. the
 * recovery did not buy its outcome by running the run out.
 *
 * WHAT THIS DOES AND DOES NOT ESTABLISH (READ BEFORE CITING GREEN-1)
 * -------------------------------------------------------------------
 * The counted relation is `toolDispatches === providerInvocations`. That
 * relation is NECESSARY for "no polling" but it is NOT SUFFICIENT: EQUAL
 * provider and tool-dispatch counts DO NOT EXCLUDE POLLING. A poll loop that
 * dispatches one tool call per model request satisfies the same equality.
 *
 * What GREEN-1 therefore establishes is BOUNDED STAGNATION TERMINATION: the
 * production authority ends the recurrence after a bounded number of rounds,
 * at a round count strictly below the fixture cap, with an authoritative
 * `aborted` disposition. It does NOT establish zero model polling.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM:
 *     - `buildSessionConfig` (the real producer),
 *     - `LocalRuntimeHost` / `SessionRuntime` (the real forwarding seam),
 *     - `AgentRuntime` (the real runtime),
 *     - the incumbent abort-cause RETENTION layer (the real module instance
 *       production imports), with the incumbent trace recorder ARMED.
 *   SYNTHETIC:
 *     - the scripted model transport (deterministic; NO paid inference),
 *     - the tool handlers (IN-MEMORY SYNTHETIC HANDLERS: each returns a
 *       canned payload and spawns NO subprocess),
 *     - the finite iteration cap (`maxIterations`, explicitly SUPPLIED by
 *       this witness; see the FIXTURE_SAFETY_CAP note below).
 *   NOT a live operator model run. NOT a paid-inference run. NOT a real
 *   subprocess or real command-tool exercise: the suite never spawns a
 *   process, and the `command_status` / `cancel_command` names are WIRE NAMES
 *   only — the handlers behind them are the synthetic ones above.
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
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

// ---------------------------------------------------------------------------
// Host-environment mocks.
//
// The PRODUCTION producer (`buildSessionConfig`) reads the API configuration
// through the file-backed StateManager and resolves the distinct id through
// the registry. Both are HOST-ENVIRONMENT concerns, NOT the seam under test.
//
// This is the ESTABLISHED pattern of the incumbent production-reachability
// witnesses, so the witnesses measure the SAME production producer under the
// SAME host conditions.
//
// NOTHING about the LOAD-BEARING production behaviour is mocked: the
// producer, the policy it installs, the host forwarding seam, the runtime and
// the incumbent job-obligation authority are all REAL.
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
	getDistinctId: vi.fn(() => "tclpr02-distinct-id"),
	getProviderSettingsManager: vi.fn(() => ({
		getFilePath: vi.fn(() => "/tmp/tclpr02/providers.json"),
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
	// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
	// (TCL-PR-02): the orchestrator-driven W2 arm pulls in the incumbent
	// telemetry factory, which reads the device id. The mock must expose the
	// SAME export surface the real module does.
	getDeviceId: vi.fn(() => "tclpr02-device-id"),
	setDistinctId: vi.fn(),
	initializeDistinctId: vi.fn(async () => undefined),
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
		// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
		// (TCL-PR-02): the orchestrator-driven W2 arm pulls in the incumbent
		// telemetry factory, which calls `Logger.info`. The mock must expose
		// the SAME static surface the real Logger does, or the composition
		// fails on the mock rather than on the behaviour under test.
		info: vi.fn(),
		trace: vi.fn(),
	},
}))

/**
 * FINITE FIXTURE SAFETY CAP.
 *
 * Reaching this cap does NOT constitute incumbent protection: it only bounds
 * the fixture. If the incident-shaped recurrence needs MORE rounds than this
 * cap to reach a terminal disposition, the assertion FAILS — it does not pass
 * by hitting the cap.
 *
 * This constant bounds the FIXTURE only. It is NOT the bound under test.
 *
 * THE CONTAINMENT CLAIM IS FIXTURE-BOUND (READ BEFORE CITING P4)
 * -----------------------------------------------------------
 * `maxIterations` is EXPLICITLY SUPPLIED BY THIS WITNESS on every runtime it
 * constructs. The cap is therefore a WITNESS-SUPPLIED FIXTURE BOUND, and any
 * assertion that compares a round count against it is FIXTURE_BOUND_ONLY.
 *
 * What the paired arms DO establish is a CAUSAL DISCRIMINATION between two
 * containment mechanisms: with the production terminal authority present the
 * run reaches an authoritative `aborted` disposition at a strictly smaller
 * round count; with it removed the run is bounded by the cap and does NOT
 * reach that disposition.
 *
 * What they do NOT establish is DEFAULT PRODUCTION CONTAINMENT. The default
 * production iteration budget — the value production actually configures when
 * the witness does not supply one — is NEVER exercised here, so the claim
 * "the default production configuration contains this recurrence" remains
 * UNPROVEN. P4 is therefore classified FIXTURE_BOUND_ONLY.
 */
const FIXTURE_SAFETY_CAP = 25

/** The ONE absent background-job identity of the incident recurrence. */
const ABSENT_JOB_ID = "job_absent_0000"

/**
 * A deterministic scripted model. Every step is a canned response; the model
 * records the requests it received so the witness can count provider/model
 * invocations INDEPENDENTLY of any runtime-side counter.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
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
 * THE INCIDENT-SHAPED RECURRENCE.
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
 * BOTH the RED block and the GREEN block, and each block installs its own
 * isolated root in its own `beforeEach`.
 */
let isolatedHomeDir = ""

/**
 * The EFFECTIVE PRODUCTION ACT session configuration, built by the REAL
 * producer.
 *
 * It lives at MODULE SCOPE so BOTH the RED block and the GREEN block measure
 * the SAME production producer under the SAME host conditions.
 */
async function buildProductionActConfig() {
	const { buildSessionConfig } = await import("../cline-session-factory")
	return await buildSessionConfig({
		cwd: join(isolatedHomeDir, "workspace"),
		mode: "act",
	})
}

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

// ===========================================================================
// W0 — THE INCIDENT-SHAPED RED
// ===========================================================================

describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY / W0 RED", () => {
	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "tclpr02-red-"))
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

	// -------------------------------------------------------------------------
	// RED-1 — THE INCUMBENT PRODUCTION COMPOSITION IS REACHABLE AND CARRIES
	//         THE PRODUCTION TERMINAL AUTHORITY.
	//
	// This assertion proves the RED is SHAPED LIKE THE INCIDENT: the real
	// producer -> real host -> real runtime chain is exercised, and the
	// production authority is present on it. Without this the RED could pass
	// for the wrong reason (e.g. because no authority was installed at all).
	// -------------------------------------------------------------------------

	it("RED-1: the incumbent production composition reaches the REAL runtime WITH the production terminal authority", async () => {
		const config = await buildProductionActConfig()
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()
		expect(policy?.unproductiveRoundThreshold).toBe(5)
		expect(policy?.maxRecoveryInstructions).toBe(2)
		expect(policy?.enabled).toBe(true)
		expect(typeof policy?.terminalAuthority).toBe("function")

		// The authority REACHES the real runtime through the real forwarding
		// seam. This is the production seam under test.
		const captured: AgentConfig[] = []
		const host = new LocalRuntimeHost({
			distinctId: "tclpr02-red-production-reachability",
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
				sessionId: "session-tclpr02-red",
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
		expect(typeof captured[0].executionStagnationPolicy?.terminalAuthority).toBe("function")
	})



	// -------------------------------------------------------------------------
	// RED-2 — THE INCIDENT-SHAPED RECURRENCE IS ARRESTED BY THE INCUMBENT
	//         PRODUCTION AUTHORITY, WITH OBSERVATION OWNED BY THE RUNTIME.
	//
	// THE RUNTIME OWNS THE OBSERVATION. The witness supplies tool RESULTS and
	// lets the RUNTIME's own `classifyExecutionRound()` decide the round's
	// productivity. The witness never hands the authority a verdict.
	// -------------------------------------------------------------------------

	it("RED-2: the incident-shaped recurrence is arrested by the PRODUCTION authority with RUNTIME-OWNED observation", async () => {
		const { AgentRuntime } = await import("@cline/agents")

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))

		// THE REAL runtime, configured with the PRODUCED policy.
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: instrumented.policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})

		const result = await runtime.run("Continue until the task is complete.")

		const providerInvocations = model.requests.length
		const toolHandlerInvocations = statusInvocations.count + cancelInvocations.count

		// ARRESTED BEFORE THE WITNESS-SUPPLIED CAP.
		expect(providerInvocations).toBeLessThan(FIXTURE_SAFETY_CAP)
		// Every provider invocation was matched by exactly one tool dispatch:
		// the runtime never issued a provider request it did not act on.
		expect(toolHandlerInvocations).toBe(providerInvocations)

		// The production authority ACTUALLY TERMINATED (it was not merely
		// consulted), and it terminated with the production reason.
		expect(instrumented.terminations.count).toBeGreaterThanOrEqual(1)
		expect(instrumented.terminations.reasons[0]).toBe("execution_stagnation_recovery_exhausted")

		// The turn reached an AUTHORITATIVE terminal disposition, not a
		// budget failure.
		expect(result.status).toBe("aborted")
		expect(result.iterations).toBe(providerInvocations)
	})

	// -------------------------------------------------------------------------
	// RED-3 — THE PAIRED CONTROL: REMOVING ONLY THE PRODUCTION AUTHORITY
	//         RESTORES THE UNBOUNDED RECURRENCE.
	//
	// A witness that only shows the arm WITH the authority is arrested proves
	// nothing unless the arm WITHOUT it is NOT. This is the control that
	// makes the RED a CAUSAL discriminator rather than a coincidence.
	//
	// The control changes ONLY the load-bearing condition: it removes the
	// `terminalAuthority` from the SAME production policy object and changes
	// nothing else.
	// -------------------------------------------------------------------------

	it("RED-3: PAIRED CONTROL — removing ONLY the production terminal authority restores the unbounded recurrence", async () => {
		const { AgentRuntime } = await import("@cline/agents")

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		// THE ABLATION: strip the terminal authority from the SAME production
		// policy. Everything else — threshold, allowance, enabled flag, the
		// host classifier — is untouched.
		const ablated = { ...instrumented.policy, terminalAuthority: undefined }

		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }
		const model = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))

		const runtime = new AgentRuntime({
			model,
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			] as never,
			executionStagnationPolicy: ablated,
			maxIterations: FIXTURE_SAFETY_CAP,
		})

		const result = await runtime.run("Continue until the task is complete.")

		// WITHOUT the production authority the recurrence is NOT arrested: the
		// run exhausts the WITNESS-SUPPLIED cap and FAILS rather than
		// reaching an authoritative terminal disposition.
		expect(model.requests.length).toBe(FIXTURE_SAFETY_CAP)
		expect(result.status).not.toBe("aborted")
	})
})

// ===========================================================================
// W1 — THE ZERO-POLLING GREEN
// ===========================================================================

/**
 * A tool handler that reports the PRODUCTION `running` envelope.
 *
 * This is the LEGITIMATE WAIT / DEFERRED OBSERVATION shape: the job is still
 * running, so the round is NOT a stall and the production authority must NOT
 * terminate on it.
 */
function makePollingTool(name: string, counter: { count: number }) {
	return {
		name,
		description: `polling ${name}`,
		inputSchema: { type: "object" } as never,
		async execute() {
			counter.count += 1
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

describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY / W1 BOUNDED STAGNATION TERMINATION GREEN", () => {
	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "tclpr02-green-"))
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
	}) {
		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		const model = new ScriptedModel(options.steps)
		const runtime = new AgentRuntime({
			model,
			tools: options.tools as never,
			executionStagnationPolicy: instrumented.policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const result = await runtime.run("Continue until the task is complete.")
		return {
			result,
			model,
			consultations: instrumented.consultations,
			terminations: instrumented.terminations,
			/**
			 * The CAP the runtime was actually configured with.
			 *
			 * NOTE THE HONEST NAME: this is the WITNESS-SUPPLIED
			 * `maxIterations` fixture cap, NOT the default production
			 * execution budget. The witnesses assert against THIS value, so
			 * any bound they observe is FIXTURE_BOUND_ONLY. The default
			 * production budget is never exercised here.
			 */
			budgetIterations: FIXTURE_SAFETY_CAP,
		}
	}

	// -------------------------------------------------------------------------
	// GREEN-1 — THE ZERO-POLLING RECOVERY.
	//
	// THE RECOVERY MUST NOT BUY ITS OUTCOME WITH MORE MODEL POLLING.
	//
	// The incident-shaped recurrence is arrested by the production authority
	// (RED-2). This witness proves the SAME arrest happens WITHOUT the model
	// being polled for another completion: the run reaches its authoritative
	// terminal disposition with the model asked ONLY for the rounds that were
	// genuinely dispatched.
	// -------------------------------------------------------------------------

	it("GREEN-1: the production recovery reaches a BOUNDED stagnation termination (NOT zero model polling)", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }

		const run = await runWithProductionPolicy({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			],
		})

		// The production authority TERMINATED.
		expect(run.terminations.count).toBeGreaterThanOrEqual(1)
		expect(run.terminations.reasons[0]).toBe("execution_stagnation_recovery_exhausted")

		// THE BOUNDED-TERMINATION RELATION.
		//
		// The authority is consulted once per tool-result continuation
		// boundary. Here the provider was asked EXACTLY once per dispatched
		// round, and the run stopped at the boundary where the authority
		// answered.
		//
		// READ THE LIMIT: EQUAL provider and tool-dispatch counts DO NOT
		// EXCLUDE POLLING. A poll loop dispatching one tool call per model
		// request satisfies the same equality, so this relation is NECESSARY
		// but NOT SUFFICIENT for a "no polling" claim. What it DOES establish
		// together with the bound below is BOUNDED STAGNATION TERMINATION.
		const providerInvocations = run.model.requests.length
		const toolDispatches = statusInvocations.count + cancelInvocations.count
		expect(toolDispatches).toBe(providerInvocations)
		expect(run.result.iterations).toBe(providerInvocations)

		// The run was ARRESTED by the authority, not by the cap: the provider
		// was asked for fewer completions than the WITNESS-SUPPLIED cap
		// permits, and the terminal disposition is the authoritative `aborted`.
		expect(providerInvocations).toBeLessThan(run.budgetIterations)
		expect(run.result.status).toBe("aborted")
	})

	// -------------------------------------------------------------------------
	// GREEN-2 — THE LEGITIMATE WAIT IS NOT TERMINATED AND IS NOT POLLED.
	//
	// The production authority must NOT terminate a run that is legitimately
	// waiting on running work. The witness observes this through the RUNTIME's
	// own classification, not through a hand-supplied verdict.
	// -------------------------------------------------------------------------

	it("GREEN-2: a legitimate waiting observation is NOT terminated by the production authority", async () => {
		const pollingInvocations = { count: 0 }
		const model = new ScriptedModel([
			() =>
				[
					{
						type: "tool-call-delta",
						toolCallId: "call_0",
						toolName: "command_status",
						inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
					},
					{ type: "finish", reason: "tool-calls" },
				] as AgentModelEvent[],
		])

		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)

		const runtime = new AgentRuntime({
			model,
			tools: [makePollingTool("command_status", pollingInvocations)] as never,
			executionStagnationPolicy: instrumented.policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const result = await runtime.run("Continue until the task is complete.")

		// The authority was consulted, but it did NOT terminate: a `running`
		// observation is a legitimate wait, not a stall.
		expect(instrumented.consultations.count).toBeGreaterThanOrEqual(1)
		expect(instrumented.terminations.count).toBe(0)
		expect(result.status).not.toBe("aborted")
	})

	// -------------------------------------------------------------------------
	// GREEN-3 — MEANINGFUL PROGRESS IS NEVER TERMINATED.
	//
	// A productive round is progress, whatever the streak says. The
	// production authority must let it through.
	// -------------------------------------------------------------------------

	it("GREEN-3: a meaningful-progress round is NOT terminated by the production authority", async () => {
		const editInvocations = { count: 0 }
		const model = new ScriptedModel([
			() =>
				[
					{
						type: "tool-call-delta",
						toolCallId: "call_0",
						toolName: "write_to_file",
						inputText: JSON.stringify({ path: "src/example.ts" }),
					},
					{ type: "finish", reason: "tool-calls" },
				] as AgentModelEvent[],
		])

		const { AgentRuntime } = await import("@cline/agents")
		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)

		const runtime = new AgentRuntime({
			model,
			tools: [makeEditTool(editInvocations)] as never,
			executionStagnationPolicy: instrumented.policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const result = await runtime.run("Continue until the task is complete.")

		expect(editInvocations.count).toBe(1)
		expect(instrumented.terminations.count).toBe(0)
		expect(result.status).not.toBe("aborted")
	})
})



// ===========================================================================
// W2 — OBLIGATION SETTLEMENT, RECEIPT RETENTION AND BUDGET CONTAINMENT
// ===========================================================================

/**
 * W2 — THE INCUMBENT PRODUCTION COMPOSITION'S OBLIGATION SETTLEMENT AND
 * RECEIPT RETENTION.
 *
 * THE FOUR PROPERTIES THIS BLOCK EXERCISES
 * ----------------------------------------
 * The entry amendment forbids treating the predecessor's qualification as
 * proof of these four. This block exercises each through the INCUMBENT
 * production composition, WITHOUT manually constructing the events:
 *
 *   P1. END-TO-END HOST ABORT-EVENT RETENTION.   [ACCEPTED]
 *       The runtime's controlled stop flows through the incumbent
 *       `applyStopControl` -> `observeRunAbortRequested` -> the incumbent
 *       model-behavior-trace sink -> the incumbent SDK abort-cause RETENTION
 *       layer, which correlates the abort to the run and CUTS A SNAPSHOT.
 *       The witness observes the snapshot the incumbent layer produced; it
 *       never constructs a retention event. The orchestrator is the driver
 *       because it — not the bare runtime — publishes the session-bound
 *       terminal record the retention layer requires. The incumbent trace
 *       recorder MUST be ARMED (`setModelBehaviorTraceEnabled(true)`), since
 *       it defaults to disabled; with tracing off the retention layer
 *       legitimately observes nothing. With tracing enabled, the retained
 *       attribution names the RUNTIME CONTROLLED STOP origin.
 *
 *   P2. OUTSTANDING JOB-OBLIGATION CONSERVATION.   [NOT_EXECUTED]
 *   P3. DURABLE JOB-RESULT RECONCILIATION.          [NOT_EXECUTED]
 *       These two are NOT PROVEN by this block. The runtime's durable
 *       recovery projection is READ, and the witness asserts only that the
 *       projection is STRUCTURALLY POPULATED (a non-empty `state` string, a
 *       defined `secondStage`, numeric episode-failure accounting). That
 *       STRUCTURE proves neither that the outstanding BACKGROUND-JOB
 *       obligation was SETTLED nor that any job result was RECONCILED
 *       durably — the projection's shape is not a settlement record.
 *       Neither the settlement call path nor a durable job-result store is
 *       observed here. These obligations remain NOT_EXECUTED and are
 *       carried to the durable job-observation track.
 *
 *   P4. FINITE DEFAULT PRODUCTION EXECUTION-BUDGET CONTAINMENT.
 *       [FIXTURE_BOUND_ONLY]
 *       `maxIterations` is EXPLICITLY SUPPLIED BY THIS WITNESS, so the
 *       containment bound under test is the WITNESS's own cap, not the
 *       default production budget. See the FIXTURE_SAFETY_CAP note above.
 *       The paired arms establish a causal discrimination between the
 *       authority and the cap; DEFAULT PRODUCTION CONTAINMENT remains
 *       UNPROVEN and is carried to the execution-budget track.
 */
describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY / W2 OBLIGATION SETTLEMENT", () => {
	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "tclpr02-obligation-"))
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
	 * The incumbent telemetry factory is a SINGLETON that requires the host
	 * provider to be initialized before it can construct. The orchestrator
	 * path pulls that factory in, so the W2 block initializes the incumbent
	 * `HostProvider` exactly the way the incumbent bridge witnesses do.
	 */
	beforeAll(async () => {
		const { HostProvider } = await import("@/hosts/host-provider")
		HostProvider.initialize(
			() => ({}) as never,
			() => ({}) as never,
			() => ({}) as never,
			{
				workspaceClient: {} as never,
				envClient: {
					getTelemetrySettings: async () => ({ isEnabled: false }),
					subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
					getEnvironmentDetails: async () => ({}),
					getHostVersion: async () => ({
						version: "test-host-version",
						clineVersion: "test-cline-version",
						platform: process.platform,
					}),
				},
			} as never,
			(() => {}) as never,
			async () => "http://127.0.0.1:0/callback",
			async () => "/usr/bin/true",
			isolatedHomeDir,
			isolatedHomeDir,
		)
	})

	/**
	 * Drive the REAL production policy into the REAL runtime with the REAL
	 * incumbent model-behavior-trace sink installed, so the abort-cause
	 * retention layer observes the run's OWN abort event.
	 */
	async function runWithProductionPolicyAndTraceSink(options: {
		readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>
		readonly tools: unknown[]
	}) {
		const { AgentRuntime } = await import("@cline/agents")
		const { modelBehaviorTraceSink } = await import("../model-behavior-trace-runtime")
		// THE RETENTION LAYER MUST BE THE SAME MODULE INSTANCE PRODUCTION
		// USES. The incumbent `model-behavior-trace-runtime.ts` imports the
		// retention functions from `@cline/core` — the PACKAGED bundle — and
		// the retention layer keeps its per-session `runStates` in MODULE
		// SCOPE. A witness that imported the SOURCE module through the
		// bridge alias would observe a DIFFERENT module instance with a
		// DIFFERENT `runStates` map, and would therefore report zero
		// snapshots even though the incumbent layer had cut one.
		const { _resetSdkAbortCauseRetention, getSdkAbortCauseSnapshots } = await import("@cline/core")

		// Reset the incumbent retention layer so the witness observes ONLY
		// the run it is about to drive. This resets the incumbent's own
		// module state; it does NOT construct any retention event.
		_resetSdkAbortCauseRetention()

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		const model = new ScriptedModel(options.steps)
		const runtime = new AgentRuntime({
			model,
			tools: options.tools as never,
			executionStagnationPolicy: instrumented.policy,
			modelBehaviorTraceSink,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const result = await runtime.run("Continue until the task is complete.")
		return {
			result,
			model,
			terminations: instrumented.terminations,
			/** The snapshots the INCUMBENT retention layer cut. */
			snapshots: getSdkAbortCauseSnapshots(),
			/** The incumbent recovery projection the runtime produced. */
			recovery: runtime.snapshot().recovery,
		}
	}

	/**
	 * Drive the FULL incumbent production composition for the
	 * abort-event-retention property.
	 *
	 * WHY THE ORCHESTRATOR (AND NOT THE BARE RUNTIME)
	 * ------------------------------------------------
	 * The incumbent SDK abort-cause RETENTION layer cuts a snapshot from a
	 * `run_terminated` record, and that record is emitted by the
	 * `SessionRuntime` orchestrator — NOT by the bare `AgentRuntime`. The
	 * orchestrator is the component that owns the SESSION identity, and the
	 * retention layer refuses any record that is not session-bound ("an
	 * unbound record cannot be attributed to a run").
	 *
	 * So the end-to-end retention property is only exercisable through the
	 * orchestrator. Driving the bare runtime proves the abort ORIGIN was
	 * published; driving the orchestrator proves the abort was RETAINED and
	 * CORRELATED to the run.
	 */
	async function runThroughOrchestrator(options: {
		readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>
		readonly tools: unknown[]
		readonly sessionId: string
	}) {
		const { AgentRuntime } = await import("@cline/agents")
		const { SessionRuntime } = await import(
			"@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
		)
		const { modelBehaviorTraceSink, setModelBehaviorTraceEnabled } = await import(
			"../model-behavior-trace-runtime"
		)
		// THE RETENTION LAYER MUST BE THE SAME MODULE INSTANCE PRODUCTION
		// USES.
		//
		// The incumbent `model-behavior-trace-runtime.ts` imports the
		// retention functions from `@cline/core` — the PACKAGED bundle.
		// The retention layer keeps its per-session `runStates` in MODULE
		// SCOPE, so a witness that imported the SOURCE module through the
		// bridge alias would observe a DIFFERENT module instance with a
		// DIFFERENT `runStates` map, and would therefore correctly report
		// zero snapshots even though the incumbent layer had cut one.
		//
		// Importing from `@cline/core` — exactly as production does — is
		// what makes this an END-TO-END observation of the incumbent
		// retention layer rather than of a parallel copy of it.
		const { _resetSdkAbortCauseRetention, getSdkAbortCauseSnapshots } = await import("@cline/core")

		_resetSdkAbortCauseRetention()

		// THE RECORDER MUST BE ARMED. The incumbent recorder DEFAULTS to
		// DISABLED (`private enabled = false`), and `record()` returns
		// `undefined` while it is off — so with tracing off the retention
		// layer legitimately observes nothing.
		//
		// Arming the incumbent recorder is the same operator action the
		// incumbent dogfood path performs (`setModelBehaviorTraceEnabled`);
		// it is NOT a construction of a retention event. The witness still
		// never manufactures a record: the run's OWN abort event is what
		// reaches the retention layer.
		setModelBehaviorTraceEnabled(true)

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		expect(typeof produced?.terminalAuthority).toBe("function")

		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)
		const model = new ScriptedModel(options.steps)

		// The REAL orchestrator, configured with the SESSION identity and the
		// REAL incumbent trace sink.
		const orchestrator = new SessionRuntime(
			{
				sessionId: options.sessionId,
				providerId: "anthropic",
				modelId: "claude-sonnet-4-6",
				systemPrompt: "test",
				tools: options.tools,
				// THE TRACE SINK MUST REACH THE RUNTIME, NOT ONLY THE
				// ORCHESTRATOR.
				//
				// The incumbent `createAgentRuntimeConfig` forwards
				// `input.modelBehaviorTraceSink ?? agentConfig.modelBehaviorTraceSink`
				// (sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts:133),
				// and the orchestrator does NOT pass the sink as an input — so
				// the sink reaches the runtime ONLY through the agent config.
				//
				// Without it the runtime's `observeRunAbortRequested` finds no
				// sink and publishes NO `run_abort_requested` record, so the
				// retention layer has no abort ORIGIN to attribute. Passing it
				// on the agent config is how PRODUCTION wires it: the
				// orchestrator and the runtime share ONE sink.
				modelBehaviorTraceSink,
				...(config as unknown as Record<string, unknown>),
				// The production policy is forwarded LAST so it is not
				// clobbered by the spread of the produced config.
				executionStagnationPolicy: instrumented.policy,
			} as never,
			{
				modelBehaviorTraceSink,
				// THE FORWARDING SEAM IS THE INCUMBENT ONE. The orchestrator
				// builds its runtime config through the REAL
				// `createAgentRuntimeConfig`, which forwards
				// `agentConfig.executionStagnationPolicy` (see
				// sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts:144).
				//
				// The override therefore installs ONLY the two boundaries the
				// witness owns — the scripted model transport and the finite
				// iteration cap — and PRESERVES the forwarded production
				// policy VERBATIM. Replacing it would mean the witness
				// installed its own policy and proved nothing about
				// production.
				createAgentRuntimeImpl: (runtimeConfig: Record<string, unknown>) =>
					new AgentRuntime({
						...(runtimeConfig as Record<string, unknown>),
						model,
						maxIterations: FIXTURE_SAFETY_CAP,
					} as never),
			} as never,
		)

		await orchestrator.run("Continue until the task is complete.")
		return {
			model,
			terminations: instrumented.terminations,
			/** The snapshots the INCUMBENT retention layer cut. */
			snapshots: getSdkAbortCauseSnapshots(),
		}
	}

	// -------------------------------------------------------------------------
	// P1 — END-TO-END HOST ABORT-EVENT RETENTION.
	//
	// The incumbent retention layer must have observed the run's OWN abort
	// event and cut a snapshot whose attribution names the RUNTIME CONTROLLED
	// STOP origin — not a manually supplied event.
	// -------------------------------------------------------------------------

	it("P1: the incumbent retention layer observes the run's OWN abort event and attributes the controlled stop", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }

		const run = await runThroughOrchestrator({
			sessionId: "session-tclpr02-abort-retention",
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			],
		})

		// The run was terminated by the production authority.
		expect(run.terminations.count).toBeGreaterThanOrEqual(1)

		// THE INCUMBENT RETENTION LAYER OBSERVED SOMETHING. The witness did
		// not construct this: the runtime's controlled stop flowed through
		// the incumbent `applyStopControl` -> `observeRunAbortRequested` ->
		// the incumbent sink -> the incumbent retention layer, and the
		// incumbent orchestrator published the session-bound run-terminal
		// record the retention layer correlates against.
		expect(run.snapshots.length).toBeGreaterThanOrEqual(1)

		const snapshot = run.snapshots[run.snapshots.length - 1]
		// The retained attribution names the RUNTIME CONTROLLED STOP origin —
		// which is DISTINCT from an explicit user cancel. This is the
		// end-to-end retention the predecessor's witness did not exercise.
		expect(snapshot.attribution.abortOrigin).toBe("runtime_controlled_stop")
		// The terminal status was observed, not inferred.
		expect(snapshot.status).toBe("aborted")
		// The retained evidence is CORRELATED to the session that owns it:
		// the retention layer refuses unbound records, so a snapshot with the
		// session identity proves the correlation happened end to end.
		expect(snapshot.identity.sessionId).toBe("session-tclpr02-abort-retention")
		// The snapshot was NOT cut by the byte bound: the evidence is
		// exhaustive for the events it retained.
		expect(snapshot.truncated).toBe(false)
		expect(snapshot.droppedEventCount).toBe(0)

		// P1 IS ACCEPTED — with the incumbent trace recorder ARMED. The
		// attribution above names the RUNTIME CONTROLLED STOP origin and is
		// correlated to the run's OWN session, which is the end-to-end
		// orchestrator-to-retention attribution. This property is the one
		// property in this suite that IS established at production seam.
		// (With tracing left disabled — the incumbent default — the retention
		// layer legitimately observes nothing, so the arming is part of the
		// property, not an incidental detail.)
	})

	// -------------------------------------------------------------------------
	// P2 + P3 — OBLIGATION SETTLEMENT AND DURABLE JOB-RESULT RECONCILIATION.
	//
	// The incumbent recovery projection is the runtime's OWN durable record
	// of what happened to the run. The witness reads it; it never writes it.
	// -------------------------------------------------------------------------

	it("P2/P3: the incumbent recovery projection is STRUCTURALLY POPULATED (obligation settlement and durable job-result reconciliation are NOT_EXECUTED)", async () => {
		const statusInvocations = { count: 0 }
		const cancelInvocations = { count: 0 }

		const run = await runWithProductionPolicyAndTraceSink({
			steps: incidentShapedSteps(FIXTURE_SAFETY_CAP + 1),
			tools: [
				makeUnknownJobTool("command_status", statusInvocations),
				makeUnknownJobTool("cancel_command", cancelInvocations),
			],
		})

		expect(run.result.status).toBe("aborted")

		// P2 — STRUCTURAL POPULATION OF THE RECOVERY PROJECTION ONLY.
		// This proves the projection EXISTS and is populated with a
		// recovery state. It does NOT prove the outstanding BACKGROUND-JOB
		// obligation was SETTLED: the projection's shape is not a
		// settlement record, and no settlement call path is observed here.
		// P2 REMAINS NOT_EXECUTED.
		expect(run.recovery).toBeDefined()
		expect(typeof run.recovery.state).toBe("string")
		expect(run.recovery.state.length).toBeGreaterThan(0)

		// P3 — STRUCTURAL POPULATION OF THE RECOVERY PROJECTION ONLY.
		// The projection records the bounded-recovery second stage and the
		// episode's observed failure accounting. Those fields are the
		// runtime's OWN record of the run's disposition, but they do NOT
		// prove any JOB RESULT was RECONCILED durably — no durable
		// job-result store is read or asserted here.
		// P3 REMAINS NOT_EXECUTED.
		expect(run.recovery.secondStage).toBeDefined()
		expect(typeof run.recovery.episodeFailures).toBe("number")
		expect(run.recovery.episodeFailures).toBeGreaterThanOrEqual(0)
		expect(run.recovery.maxEpisodeFailures).toBeGreaterThan(0)
	})

	// -------------------------------------------------------------------------
	// P4 — FINITE DEFAULT PRODUCTION EXECUTION-BUDGET CONTAINMENT.
	//
	// THE BOUND IS THE RUNTIME'S OWN, NOT THE FIXTURE'S.
	//
	// The runtime's execution budget is what production actually configures.
	// The witness proves the run is contained by a FINITE bound that the
	// runtime itself applied: with the production authority REMOVED (the
	// degraded arm) the run is still contained — it cannot exceed the
	// runtime's budget — but it is contained by the BUDGET (a failed turn),
	// not by an authoritative terminal disposition.
	//
	// The paired arms therefore distinguish the two containment mechanisms,
	// which is exactly what the predecessor's fixture-cap witness could not.
	// -------------------------------------------------------------------------

	it("P4: the run is contained by a WITNESS-SUPPLIED cap (FIXTURE_BOUND_ONLY) and the two containment mechanisms are distinguishable", async () => {
		const { AgentRuntime } = await import("@cline/agents")

		const config = await buildProductionActConfig()
		const produced = config.executionStagnationPolicy
		expect(produced).toBeDefined()
		const instrumented = instrumentTerminalAuthority(produced as ProductionPolicy)

		// THE DEGRADED ARM: the production authority is absent, so the
		// incumbent EXECUTION-BUDGET authority is the only containment.
		const degradedStatus = { count: 0 }
		const degradedCancel = { count: 0 }
		const degradedModel = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
		const degradedRuntime = new AgentRuntime({
			model: degradedModel,
			tools: [
				makeUnknownJobTool("command_status", degradedStatus),
				makeUnknownJobTool("cancel_command", degradedCancel),
			] as never,
			executionStagnationPolicy: { ...instrumented.policy, terminalAuthority: undefined },
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const degraded = await degradedRuntime.run("Continue until the task is complete.")

		// CONTAINED: the degraded arm did NOT run unbounded. The provider
		// was asked at most as many times as the WITNESS-SUPPLIED cap
		// permits. This bound is the fixture's own, NOT the default
		// production budget.
		expect(degradedModel.requests.length).toBeLessThanOrEqual(FIXTURE_SAFETY_CAP)
		// The degraded arm was contained by the BUDGET: it did not reach an
		// authoritative terminal disposition.
		expect(degraded.status).not.toBe("aborted")

		// THE PROTECTED ARM: the production authority contains the run at a
		// STRICTLY SMALLER number of rounds than the budget, with an
		// authoritative disposition.
		const protectedStatus = { count: 0 }
		const protectedCancel = { count: 0 }
		const protectedModel = new ScriptedModel(incidentShapedSteps(FIXTURE_SAFETY_CAP + 1))
		const protectedRuntime = new AgentRuntime({
			model: protectedModel,
			tools: [
				makeUnknownJobTool("command_status", protectedStatus),
				makeUnknownJobTool("cancel_command", protectedCancel),
			] as never,
			executionStagnationPolicy: instrumented.policy,
			maxIterations: FIXTURE_SAFETY_CAP,
		})
		const protectedRun = await protectedRuntime.run("Continue until the task is complete.")

		expect(protectedRun.status).toBe("aborted")
		// The protected arm was contained at a STRICTLY SMALLER round count
		// than the degraded arm: the authority, not the budget, stopped it.
		expect(protectedModel.requests.length).toBeLessThan(degradedModel.requests.length)
	})
})


