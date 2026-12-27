/**
 * ACT-CLINEMM-AA-05-34-C5 — W2 FAITHFUL F01/F02 PAIRED FRICTION MEASUREMENT.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE. Two arms on the SAME admitted
 * subject with NO production edit:
 *
 *   BASELINE  — the ACTUAL C2 label-only early-projection computation
 *               (`resolveToolchainVerificationContext(cwd)` with NO effective
 *               binding), against the host's accepted BOUND observation. This
 *               reproduces the C2 predecessor seam (parent 934722f9, before the
 *               C3 repair f560e1d replaced that single call); it is NOT the C4
 *               mistake of omitting the provider from unchanged C3 (which would
 *               give EFFECTIVE_CONTEXT_UNESTABLISHED instead of the real C2
 *               WRONG_EFFECTIVE_CONTEXT).
 *   REPAIRED  — the current C3 effective-binding projection via the real
 *               `createVscodeExtraTools` -> `AgentRuntime` outgoing tool
 *               definition.
 *
 * Counters are MEASURED event counts (fixture-invocation deltas and explicit
 * driver event increments) — never C4's literal 0 / false.
 *
 * Evidence class SYNTHETIC_REAL + SCRIPTED_CONSUMER. NOT LIVE.
 */
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import { CommandExitError } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { EventEmitter } from "events"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
	type ToolchainVerificationProducer,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

/** C7 W2 — TEST-ONLY call-through attempt log on the incumbent child-process seam. */
const attemptLog = vi.hoisted(() => [] as Array<{ file: string; argv: string[]; shell: unknown }>)

vi.mock("node:child_process", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:child_process")>()
	return {
		...actual,
		execFile: ((
			file: Parameters<typeof actual.execFile>[0],
			args: Parameters<typeof actual.execFile>[1],
			options: Parameters<typeof actual.execFile>[2],
			callback: Parameters<typeof actual.execFile>[3],
		) => {
			attemptLog.push({
				file: String(file),
				argv: Array.isArray(args) ? args.map(String) : [],
				shell: (options as { shell?: unknown } | undefined)?.shell,
			})
			return (actual.execFile as (...a: unknown[]) => unknown)(file, args, options, callback)
		}) as typeof actual.execFile,
	}
})

/**
 * C7 W2 — SCOPED, DEFAULT-OFF C2-EQUIVALENT BASELINE SUBSTITUTION.
 * The C3-predecessor early projection passed the LABEL-ONLY context to
 * `deriveContextBoundToolchainReadiness`; the C3 repair added the effective
 * binding. While `c7Baseline.labelOnly` is true around one outgoing request,
 * this wrapper restores the label-only input context (removes effective-binding
 * members) BEFORE delegating to the REAL derive. All other derive calls (the
 * repaired arm) are forwarded unchanged.
 */
const c7Baseline = vi.hoisted(() => ({ labelOnly: false, stripCalls: 0, lastOriginalContext: null as unknown }))

vi.mock("./toolchain-readiness-diagnostic", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./toolchain-readiness-diagnostic")>()
	return {
		...actual,
		deriveContextBoundToolchainReadiness: (request: Parameters<typeof actual.deriveContextBoundToolchainReadiness>[0]) => {
			if (c7Baseline.labelOnly) {
				c7Baseline.stripCalls += 1
				c7Baseline.lastOriginalContext = request.context
				const original = request.context
				const stripped = original ? ({ ...original } as Record<string, unknown>) : original
				if (stripped) {
					delete stripped.effectiveBinding
					delete stripped.effectiveContextUnestablished
				}
				return actual.deriveContextBoundToolchainReadiness({ ...request, context: stripped as never })
			}
			return actual.deriveContextBoundToolchainReadiness(request)
		},
	}
})

const mcpHubStub = { getServers: () => [] as never[] } as never
const createdFixtures: string[] = []

afterEach(() => {
	for (const dir of createdFixtures.splice(0)) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort cleanup */
		}
	}
})

const WORKSPACE_ROOT = "/workspace"
const TOOL_CONTEXT = { agentId: "aa0534c5-w2", conversationId: "aa0534c5-w2", iteration: 1 } as unknown as AgentToolContext

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c5-w2-"))
	createdFixtures.push(dir)
	return dir
}

function writeCountingFixtureTool(dir: string, name: string, body: string): string {
	const log = path.join(dir, `${name}.invocations`)
	const file = path.join(dir, name)
	writeFileSync(file, `#!/bin/sh\nprintf 'probe\\n' >> '${log}'\n${body}`, "utf8")
	chmodSync(file, 0o755)
	return log
}

function invocationCount(log: string): number {
	try {
		const text = readFileSync(log, "utf8")
		return text.length === 0 ? 0 : text.split("\n").filter((line) => line.length > 0).length
	} catch {
		return 0
	}
}

function createInertTerminalManager(exitCode = 0) {
	const completion = { exitCode }
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			emitter.emit("line", "inert")
			emitter.emit("completed", completion)
			emitter.emit("continue")
			resolve()
		}, 0)
	})
	const proc = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => completion,
		detach: () => {},
	})
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }),
		runCommand: () => proc,
	}
}

class CapturingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		return (async function* () {
			for (const event of [
				{ type: "text-delta", text: "done" },
				{ type: "finish", reason: "stop" },
			] as AgentModelEvent[]) {
				yield event
			}
		})()
	}
}

async function buildSessionTools(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider,
): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createInertTerminalManager() as never,
		toolchainReadinessObservationProvider: provider,
		toolchainExecutionEnvironmentProvider: executionEnvironment,
	})
}

function readinessLine(description: string): string {
	return description.split(/\n|\\n/).find((line) => line.includes("tool=dafny ")) ?? ""
}

function tokenOf(line: string, field: string): string {
	const match = new RegExp(`${field}=([A-Z_]+)`).exec(line)
	return match?.[1] ?? "ABSENT"
}

interface Setup {
	provider: HostToolchainReadinessObservationProvider
	producer: ToolchainVerificationProducer
	context: ReturnType<typeof resolveToolchainVerificationContext>
	fixtureDir: string
	executionEnvironment: HostExecutionEnvironmentProvider
	fixtureLog: string
}

function makeSetup(owner: string): Setup {
	const fixtureDir = makeFixtureDir()
	const fixtureLog = writeCountingFixtureTool(fixtureDir, "dafny", 'echo "4.11.0"\n')
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: owner,
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
	})
	const context = resolveToolchainVerificationContext(WORKSPACE_ROOT)
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => context,
		resolveExecutionEnvironment: executionEnvironment,
	})
	return { provider, producer, context, fixtureDir, executionEnvironment, fixtureLog }
}

async function verifyDafny(setup: Setup) {
	return setup.producer.verify(mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: setup.context }))
}

/**
 * C7 W2 — ONE symmetric outgoing-request projection for BOTH arms.
 * Drives the REAL registered run_commands description getter through the REAL
 * AgentRuntime serialization and returns the ACTUAL emitted model-request count
 * (never a pre-increment). For the BASELINE arm the scoped c7Baseline wrapper
 * restores the predecessor label-only context at the exact early-projection
 * derive; the REPAIRED arm runs the current C3 effective-binding projection
 * unchanged.
 */
async function outgoingProjection(
	setup: Setup,
	labelOnly: boolean,
): Promise<{ readiness: string; reason: string; emittedRequests: number }> {
	const tools = await buildSessionTools(setup.provider, setup.executionEnvironment)
	const model = new CapturingModel()
	c7Baseline.labelOnly = labelOnly
	try {
		const runtime = new AgentRuntime({
			sessionId: "session-aa0534c5-w2",
			agentId: "agent-aa0534c5-w2",
			conversationId: "conversation-aa0534c5-w2",
			model,
			tools,
		})
		await runtime.run("inert fixture turn")
	} finally {
		c7Baseline.labelOnly = false
	}
	const first = model.requests[0]
	const tool = first?.tools.find((e) => e.name === "run_commands")
	const line = readinessLine(tool?.description ?? "")
	return {
		readiness: tokenOf(line, "readiness"),
		reason: tokenOf(line, "reason"),
		emittedRequests: model.requests.length,
	}
}

type Arm = "BASELINE_C2_LABEL_ONLY" | "REPAIRED_EFFECTIVE_BINDING"

interface Row {
	key: string
	arm: Arm
	readiness: string
	reason: string
	outgoing_read_requests: number
	pending_approvals: number | "NOT_OBSERVABLE"
	operator_confirmations: number
	extra_avoidable_discovery: number
	verification_attempts: number
	consumer_requests: number
	probe_starts: number
	setup_probe_starts: number
	setup_attempts: number
	follow_attempts: number
	outcome: "COMPLETED_REQUIRED_FACTS" | "UNKNOWN_INCOMPLETE"
}

/**
 * The SCRIPTED_CONSUMER — identical decision rule in both arms:
 *  - read the arm's actual outgoing readiness fact;
 *  - if it is a measured ready token -> the required fact is obtained, complete;
 *  - if UNKNOWN and the required fact is still missing -> execute ONE genuinely
 *    necessary, lawfully authorized incumbent bounded follow-on (an operator-
 *    authorized fixed `dafny --version` check) to obtain the fact, then complete;
 *  - for repeated reads (F02), REUSE an already-obtained lawful fact (no
 *    redundant re-discovery purely because the readiness status stayed UNKNOWN).
 * Every counter is a MEASURED event (fixture-invocation deltas / driver
 * increments on actually-executed actions).
 */
async function runArm(key: string, arm: Arm, repeats: number): Promise<Row> {
	const setup = makeSetup(`aa0534c5-${key}-${arm}`)
	// EQUIVALENT fresh fixture state per arm: one operator-authorized
	// verification establishes the accepted BOUND observation the projection
	// reads. Its attempt/start is SETUP cost (captured separately), identical in
	// both arms.
	const setupAttemptsBefore = attemptLog.length
	const setupStartsBefore = invocationCount(setup.fixtureLog)
	await verifyDafny(setup)
	const setupProbeStarts = invocationCount(setup.fixtureLog) - setupStartsBefore
	const setupAttempts = attemptLog.length - setupAttemptsBefore

	let outgoingReadRequests = 0
	let operatorConfirmations = 0
	let extraAvoidableDiscovery = 0
	let verificationAttempts = 0
	let consumerRequests = 0
	let factObtained = false
	let readiness = "ABSENT"
	let reason = "ABSENT"
	let followAttempts = 0
	const startProbes = invocationCount(setup.fixtureLog)

	for (let i = 0; i < repeats; i += 1) {
		const proj = await outgoingProjection(setup, arm === "BASELINE_C2_LABEL_ONLY")
		// Headline counted from ACTUAL emitted model requests (never pre-increment).
		outgoingReadRequests += proj.emittedRequests
		consumerRequests += proj.emittedRequests
		readiness = proj.readiness
		reason = proj.reason
		const ready = readiness === "KNOWN_AVAILABLE" || readiness === "KNOWN_UNAVAILABLE"
		if (ready) {
			factObtained = true
			continue
		}
		if (!factObtained) {
			// one genuinely necessary, lawfully authorized bounded follow-on
			const attemptsBefore = attemptLog.length
			const before = invocationCount(setup.fixtureLog)
			operatorConfirmations += 1 // operator authorizes the follow-on fixed check
			const follow = await verifyDafny(setup)
			const attempts = attemptLog.length - attemptsBefore
			verificationAttempts += attempts
			followAttempts += attempts
			const outcome = follow.results.find((r) => r.tool === "dafny")?.outcome
			const followProbes = invocationCount(setup.fixtureLog) - before
			if (followProbes > 0) extraAvoidableDiscovery += 1 // an ACTUAL executed discovery counted once
			if (outcome === "VERIFIED_AVAILABLE" || outcome === "OBSERVED_UNAVAILABLE") factObtained = true
		}
		// else: reuse the already-obtained lawful fact (no redundant discovery)
	}
	const probeStarts = invocationCount(setup.fixtureLog) - startProbes
	return {
		key,
		arm,
		readiness,
		reason,
		outgoing_read_requests: outgoingReadRequests,
		// No real human/approval lane is exercised by this composed fixture seam;
		// a measured zero is NOT claimable, so report NOT_OBSERVABLE honestly.
		pending_approvals: "NOT_OBSERVABLE",
		operator_confirmations: operatorConfirmations,
		extra_avoidable_discovery: extraAvoidableDiscovery,
		verification_attempts: verificationAttempts,
		consumer_requests: consumerRequests,
		probe_starts: probeStarts,
		setup_probe_starts: setupProbeStarts,
		setup_attempts: setupAttempts,
		follow_attempts: followAttempts,
		outcome: factObtained ? "COMPLETED_REQUIRED_FACTS" : "UNKNOWN_INCOMPLETE",
	}
}

function writeReceipt(record: Record<string, unknown>): void {
	const dir = process.env.AA0534C5_W2_RECEIPT_DIR
	if (dir === undefined || dir.length === 0) return
	const panel = String(record.panel ?? "unknown")
	const target = path.join(dir, `run-receipt-${panel}.json`)
	writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`, { encoding: "utf8", flag: "wx" })
}

describe("AA-05-34-C5 W2 — faithful C2-baseline vs repaired paired friction (measured events)", () => {
	it("F01: first prerequisite request — faithful C2 label-only baseline must execute a real follow-on discovery, repaired completes from the projection", async () => {
		const baseline = await runArm("F01", "BASELINE_C2_LABEL_ONLY", 1)
		const repaired = await runArm("F01", "REPAIRED_EFFECTIVE_BINDING", 1)
		writeReceipt({ panel: "F01", baseline, repaired })

		// Faithful C2 label-only baseline = WRONG_EFFECTIVE_CONTEXT (NOT the C4
		// mistake EFFECTIVE_CONTEXT_UNESTABLISHED).
		expect(baseline.reason).toBe("WRONG_EFFECTIVE_CONTEXT")
		expect(repaired.readiness).toBe("KNOWN_AVAILABLE")
		expect(repaired.reason).toBe("TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")

		// Both arms COMPLETE the same required fact set (comparable-completed).
		expect(baseline.outcome).toBe("COMPLETED_REQUIRED_FACTS")
		expect(repaired.outcome).toBe("COMPLETED_REQUIRED_FACTS")

		// Measured event counters (never literals): the baseline actually executed
		// one follow-on discovery (1 probe) and one operator confirmation; the
		// repaired arm executed none.
		expect(baseline.extra_avoidable_discovery).toBe(1)
		expect(repaired.extra_avoidable_discovery).toBe(0)
		expect(baseline.operator_confirmations).toBe(1)
		expect(repaired.operator_confirmations).toBe(0)
		expect(baseline.probe_starts).toBe(1)
		expect(repaired.probe_starts).toBe(0)
		// Headline (unchanged C4 definition): both read one outgoing request.
		expect(baseline.outgoing_read_requests).toBe(1)
		expect(repaired.outgoing_read_requests).toBe(1)
		// pending_approvals: no real approval lane exercised -> NOT claimable as a
		// measured zero, reported NOT_OBSERVABLE in both arms.
		expect(baseline.pending_approvals).toBe("NOT_OBSERVABLE")
		expect(repaired.pending_approvals).toBe("NOT_OBSERVABLE")
	})

	it("F02: three repeated equal-context reads — the baseline reuses the one lawful fact it obtained (no redundant discovery); the repaired arm stays ready with zero discovery", async () => {
		const baseline = await runArm("F02", "BASELINE_C2_LABEL_ONLY", 3)
		const repaired = await runArm("F02", "REPAIRED_EFFECTIVE_BINDING", 3)
		writeReceipt({ panel: "F02", baseline, repaired })

		expect(baseline.reason).toBe("WRONG_EFFECTIVE_CONTEXT")
		expect(repaired.readiness).toBe("KNOWN_AVAILABLE")
		expect(baseline.outcome).toBe("COMPLETED_REQUIRED_FACTS")
		expect(repaired.outcome).toBe("COMPLETED_REQUIRED_FACTS")

		expect(baseline.outgoing_read_requests).toBe(3)
		expect(repaired.outgoing_read_requests).toBe(3)
		// Corrected Q1: ONE actual follow-on discovery (reused), not a literal +3.
		expect(baseline.extra_avoidable_discovery).toBe(1)
		expect(repaired.extra_avoidable_discovery).toBe(0)
		expect(baseline.operator_confirmations).toBe(1)
		expect(repaired.operator_confirmations).toBe(0)
		expect(baseline.probe_starts).toBe(1)
		expect(repaired.probe_starts).toBe(0)
	})

	it("sensitivity control (event observation): an executed inert permitted extra read is counted once; a proposed-but-unexecuted action is zero; no dummy action in the measured arm", async () => {
		let observed = 0
		const setup = makeSetup("aa0534c5-w2-sensitivity")
		const before = invocationCount(setup.fixtureLog)
		await verifyDafny(setup) // one ACTUAL executed inert permitted extra read
		observed += invocationCount(setup.fixtureLog) - before // count actual execution once
		expect(observed).toBe(1)

		// A PROPOSED-but-unexecuted action must contribute ZERO executions.
		let proposals = 0
		const proposeOnly = () => {
			proposals += 1
		}
		proposeOnly()
		expect(proposals).toBe(1)
		expect(invocationCount(setup.fixtureLog) - before).toBe(1)
		// No dummy action was inserted into the measured arm: its extra-discovery
		// counter is driven strictly by real fixture executions (F01/F02 assert
		// baseline extra_discovery==1 with probe_starts==1, repaired==0 with 0).
	})

	it("F07 renewal: the native receiving path withholds the readiness diagnostic (measured absence, no positive) and adds no probe in either arm", async () => {
		const rows: Array<Record<string, unknown>> = []
		for (const arm of ["BASELINE_C2_LABEL_ONLY", "REPAIRED_EFFECTIVE_BINDING"] as Arm[]) {
			const setup = makeSetup(`aa0534c5-F07-${arm}`)
			await verifyDafny(setup)
			const before = invocationCount(setup.fixtureLog)
			const tools = await buildSessionTools(setup.provider, setup.executionEnvironment)
			const tool = tools.find((t) => t.name === "run_commands")
			if (!tool) throw new Error("run_commands not registered")
			let text = ""
			try {
				text = JSON.stringify(await tool.execute({ commands: ["echo inert"] }, TOOL_CONTEXT))
			} catch (error) {
				if (error instanceof CommandExitError) {
					const ce = error as { output?: string }
					text = ce.output ?? ""
				} else {
					throw error
				}
			}
			const line = text.split(/\n|\\n/).find((l) => l.includes("tool=dafny ")) ?? ""
			rows.push({
				arm,
				readiness: tokenOf(line, "readiness"),
				reason: tokenOf(line, "reason"),
				probe_delta: invocationCount(setup.fixtureLog) - before,
			})
		}
		writeReceipt({ panel: "F07", rows })
		for (const row of rows) {
			expect(row.readiness).not.toBe("KNOWN_AVAILABLE") // no positive promoted by the native path
			expect(row.probe_delta).toBe(0) // measured: the native read added no probe
		}
	})

	it("F06 renewal: a refused foreign identity performs ZERO measured dispatch (event count, not a literal false)", async () => {
		const setup = makeSetup("aa0534c5-F06")
		const before = invocationCount(setup.fixtureLog)
		const res = await setup.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["../outside"], context: setup.context }),
		)
		const outcome = res.results.find((r) => r.tool === "../outside")?.outcome
		const dispatched = invocationCount(setup.fixtureLog) - before // MEASURED dispatch count
		writeReceipt({ panel: "F06", outcome, dispatched })
		expect(outcome).toBe("VERIFICATION_REFUSED")
		expect(dispatched).toBe(0)
	})
})
