/**
 * ACT-CLINEMM-PRODUCTION-RESOURCE-ADMISSION-ACTIVATION-01 (PRAA-01).
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Does an OPERATOR-AUTHORIZED, FINITE, TASK-SCOPED logical-request bound
 *   actually reach the real production construction path — configuration
 *   only, no production code change — and does the resulting bound behave
 *   like a real containment boundary?
 *
 * WHAT IS REAL
 * ------------
 *   readOperatorResourceLimits()      <-- the real operator config read
 *   OPERATOR_RESOURCE_LIMIT_ENV       <-- the real env-name registry
 *   SdkSessionConfigBuilder.build()   <-- the real attachment path (the sole
 *                                         production writer of
 *                                         `config.resourceLimits`)
 *   ResourceAdmissionEnvelope         <-- the real task-scoped envelope
 *   AgentRuntime                      <-- the real admission enforcement loop
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY (a) the operator's process environment, (b) the model transport
 *   (a scripted in-process model — zero provider requests), and (c) a
 *   minimal `StateManager` stub, which the builder consults for hook
 *   settings unrelated to resource limits. The resource-limit read, the
 *   attachment, the envelope and the admission refusal are the REAL
 *   production code paths.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 *   Every witness below is EXECUTED. The attachment witness is no longer
 *   STRUCTURAL (contrast `operator-resource-limits.ebq01.test.ts`, which
 *   asserted the attachment by source inspection): here the REAL builder
 *   runs and its REAL output object is inspected.
 *
 * OPERATOR POLICY UNDER TEST
 * --------------------------
 *   The executable boundary witnesses use a SMALL approved test limit
 *   (3 logical requests) so the boundary is observable without executing
 *   hundreds of requests. The proposed dogfood value (512 logical requests)
 *   is a POLICY value, not an executable test limit: it is asserted to be
 *   finite and round-trip parsable, and it is never reached by the tests.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { StateManager } from "@/core/storage/StateManager"
import { createStorageContext } from "@/shared/storage/storage-context"
import { OPERATOR_RESOURCE_LIMIT_ENV, readOperatorResourceLimits } from "../operator-resource-limits"
import { SdkSessionConfigBuilder } from "../sdk-session-config-builder"

// The real session factory initializes the distinct-id service, which
// requires the VSCode HostProvider this harness does not stand up. The mock
// is limited to that unrelated side effect; nothing about resource limits is
// substituted.
vi.mock("@/services/logging/distinctId", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/logging/distinctId")>()
	return {
		...actual,
		initializeDistinctId: vi.fn(async () => undefined),
	}
})

/** The SMALL approved test limit used by every executable boundary witness. */
const TEST_LIMIT = 3

/** The PROVISIONAL dogfood policy value (operator-approval subject). */
const PROPOSED_DOGFOOD_LOGICAL_REQUESTS = 512

/** Build an env map containing ONLY the operator's resource-limit variables. */
function envWith(overrides: Record<string, string | undefined>): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {}
	for (const [key, value] of Object.entries(overrides)) {
		if (value !== undefined) env[key] = value
	}
	return env
}

/**
 * A scripted model transport.
 *
 * Each `stream()` call is ONE logical request. It alternates between a
 * trivial edit (`apply_patch`) and an inspection (`read_file`) so that the
 * "alternating successful trivial edits and inspections" evasion attempt is
 * what the runtime actually performs.
 */
function makeAlternatingModel() {
	const dispatched: string[] = []
	return {
		dispatched,
		async stream() {
			const round = dispatched.length + 1
			const toolName = round % 2 === 1 ? "apply_patch" : "read_file"
			dispatched.push(toolName)
			return (async function* () {
				yield {
					type: "tool-call-delta" as const,
					toolCallId: `call_${round}`,
					toolName,
					inputText: JSON.stringify({ path: "file.txt", content: "." }),
				}
				yield { type: "finish" as const, reason: "tool-calls" as const }
			})()
		},
	}
}

/** The two trivial tools the alternating model calls. */
function makeTrivialTools(executed: string[]) {
	const make = (name: string) => ({
		name,
		description: name,
		inputSchema: { type: "object" },
		async execute() {
			executed.push(name)
			return { ok: true }
		},
	})
	return [make("apply_patch"), make("read_file")] as never
}

describe("PRAA-01 §1 — operator policy resolution (configuration, not code)", () => {
	const envKeys = [
		OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests,
		OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts,
		OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs,
	]
	const previous: Record<string, string | undefined> = {}

	beforeEach(() => {
		for (const key of envKeys) {
			previous[key] = process.env[key]
			delete process.env[key]
		}
	})

	afterEach(() => {
		for (const key of envKeys) {
			const value = previous[key]
			if (value === undefined) delete process.env[key]
			else process.env[key] = value
		}
	})

	it("is DEFAULT OFF: no arbitrary production-wide budget is installed", () => {
		expect(readOperatorResourceLimits()).toBeUndefined()
	})

	it("the provisional dogfood policy value (512) parses to a finite logical-request bound", () => {
		process.env[OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests] = String(PROPOSED_DOGFOOD_LOGICAL_REQUESTS)
		const limits = readOperatorResourceLimits()
		expect(limits).toEqual({ maxLogicalRequests: PROPOSED_DOGFOOD_LOGICAL_REQUESTS })
		expect(Number.isFinite(limits?.maxLogicalRequests)).toBe(true)
	})

	it("the operator may declare a larger bound without adding a second authority", () => {
		// Operator override precedence: the process environment is the ONLY
		// authority, and a later declaration is a new envelope, not a
		// second budget authority.
		const small = readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "3" }))
		const larger = readOperatorResourceLimits(envWith({ CLINE_RESOURCE_MAX_LOGICAL_REQUESTS: "512" }))
		expect(small).toEqual({ maxLogicalRequests: 3 })
		expect(larger).toEqual({ maxLogicalRequests: 512 })
	})
})

describe("PRAA-01 §2 — the approved budget reaches the real session-factory path [EXECUTED]", () => {
	const key = OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests
	let previousValue: string | undefined
	let isolatedDir = ""

	beforeAll(async () => {
		// The real session factory reads the global StateManager. Initialize a
		// REAL StateManager over isolated file-backed storage so the builder
		// runs exactly as it does in the extension host (nothing about
		// resource limits is stubbed).
		isolatedDir = mkdtempSync(join(tmpdir(), "praa01-"))
		await StateManager.initialize(createStorageContext({ clineDir: join(isolatedDir, ".cline"), workspacePath: isolatedDir }))
	})

	afterAll(() => {
		rmSync(isolatedDir, { recursive: true, force: true })
	})

	beforeEach(() => {
		previousValue = process.env[key]
		process.env[key] = String(TEST_LIMIT)
	})

	afterEach(() => {
		if (previousValue === undefined) delete process.env[key]
		else process.env[key] = previousValue
	})

	it("SdkSessionConfigBuilder.build() attaches a FINITE task-scoped bound to the real config", async () => {
		const builder = new SdkSessionConfigBuilder({
			stateManager: StateManager.get(),
			emitHookMessage: vi.fn(),
		})
		const config = await builder.build({ cwd: process.cwd() })

		// The effective bound is observable on the config the runtime host
		// actually receives, and it matches the operator policy exactly.
		expect(config.resourceLimits).toEqual({ maxLogicalRequests: TEST_LIMIT })

		// The runtime host turns that declaration into ONE task-owned
		// envelope (`LocalRuntimeHost.resolveTaskResourceBudget()` ->
		// `TaskResourceBudgetAuthority.acquire()`); this witness drives the
		// same production envelope class over the same resolved limits.
		const { ResourceAdmissionEnvelope } = await import("@cline/agents")
		const envelope = new ResourceAdmissionEnvelope(config.resourceLimits)
		expect(envelope.snapshot().logicalRequests).toBe(0)
		expect(envelope.exhausted).toBe(false)
	})
})

describe("PRAA-01 §3 — the installed bound is an effective containment boundary [EXECUTED]", () => {
	const key = OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests
	let previousValue: string | undefined

	beforeEach(() => {
		previousValue = process.env[key]
		process.env[key] = String(TEST_LIMIT)
	})

	afterEach(() => {
		if (previousValue === undefined) delete process.env[key]
		else process.env[key] = previousValue
	})

	/** Build the production runtime over the operator's resolved limits. */
	async function buildBoundedRuntime() {
		const { AgentRuntime, ResourceAdmissionEnvelope } = await import("@cline/agents")
		const limits = readOperatorResourceLimits()
		expect(limits).toEqual({ maxLogicalRequests: TEST_LIMIT })
		const envelope = new ResourceAdmissionEnvelope(limits)
		const model = makeAlternatingModel()
		const executed: string[] = []
		const runtime = new AgentRuntime({
			model,
			tools: makeTrivialTools(executed),
			resourceBudget: envelope,
		} as never)
		return { AgentRuntime, ResourceAdmissionEnvelope, envelope, model, executed, runtime }
	}

	it("alternating trivial edits and inspections cannot evade the bound, and N+1 is refused before dispatch", async () => {
		const { envelope, model, executed, runtime } = await buildBoundedRuntime()

		const result = await runtime.run("go")

		// Exactly TEST_LIMIT logical requests were dispatched, alternating
		// edit / inspection — so the bound is not evadable by tool choice.
		expect(model.dispatched).toEqual(["apply_patch", "read_file", "apply_patch"])
		expect(model.dispatched).toHaveLength(TEST_LIMIT)
		// Logical request N+1 is refused BEFORE dispatch: the transport is
		// never invoked a 4th time, and no further tool execution occurs.
		expect(executed).toHaveLength(TEST_LIMIT)

		// The refusal is the incumbent admission outcome, naming the
		// exhausted dimension.
		expect(result.status).toBe("failed")
		const error = result.error as Error | undefined
		expect(error?.name).toBe("ResourceAdmissionError")
		expect(String(error?.message)).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED")

		// The effective bound is observable and matches the approved policy.
		expect(envelope.snapshot().logicalRequests).toBe(TEST_LIMIT)
		expect(envelope.snapshot().denialCount).toBeGreaterThan(0)
		expect(envelope.exhausted).toBe(true)
	})

	it("exhaustion is DISTINCT from successful completion and from explicit cancellation", async () => {
		const { runtime } = await buildBoundedRuntime()
		const result = await runtime.run("go")
		expect(result.status).toBe("failed")
		expect(result.status).not.toBe("completed")
		expect(result.status).not.toBe("aborted")
	})

	it("internal continuation / same-task runtime recreation does NOT reset the budget", async () => {
		const { AgentRuntime, envelope, model, runtime } = await buildBoundedRuntime()
		await runtime.run("go")
		expect(envelope.snapshot().logicalRequests).toBe(TEST_LIMIT)

		// A SECOND runtime for the SAME task, handed the SAME
		// task-authority-owned envelope (exactly what
		// `TaskResourceBudgetAuthority.acquire()` returns for a recreation).
		const secondModel = makeAlternatingModel()
		const executedSecond: string[] = []
		const secondRuntime = new AgentRuntime({
			model: secondModel,
			tools: makeTrivialTools(executedSecond),
			resourceBudget: envelope,
		} as never)
		const secondResult = await secondRuntime.run("continue")

		// Nothing is dispatched and nothing executes: the consumed
		// authorization is conserved, never replenished.
		expect(secondModel.dispatched).toHaveLength(0)
		expect(executedSecond).toHaveLength(0)
		expect(secondResult.status).toBe("failed")
		expect(model.dispatched).toHaveLength(TEST_LIMIT)
	})

	it("operator stop authority remains effective while the budget is NOT exhausted", async () => {
		const { AgentRuntime, ResourceAdmissionEnvelope } = await import("@cline/agents")
		const limits = readOperatorResourceLimits()
		const boundedEnvelope = new ResourceAdmissionEnvelope(limits)

		let releaseFirstStream: (() => void) | undefined
		const firstStreamGate = new Promise<void>((resolve) => {
			releaseFirstStream = resolve
		})
		let dispatches = 0
		const hangingModel = {
			async stream() {
				dispatches += 1
				await firstStreamGate
				return (async function* () {
					yield { type: "text-delta" as const, text: "working" }
					yield { type: "finish" as const, reason: "stop" as const }
				})()
			},
		}
		const runtime = new AgentRuntime({
			model: hangingModel,
			tools: [],
			resourceBudget: boundedEnvelope,
		} as never)

		const pending = runtime.run("go")
		// Wait until the first dispatch is in flight, then stop the task.
		await vi.waitFor(() => expect(dispatches).toBe(1), { timeout: 5_000, interval: 10 })
		runtime.abort("operator stop")
		releaseFirstStream?.()
		const result = await pending

		// The operator's stop is honoured: the run reports an ABORT, not a
		// resource refusal and not a completion.
		expect(result.status).toBe("aborted")
		expect(boundedEnvelope.exhausted).toBe(false)
		expect(boundedEnvelope.snapshot().logicalRequests).toBeLessThanOrEqual(TEST_LIMIT)
	})
})
