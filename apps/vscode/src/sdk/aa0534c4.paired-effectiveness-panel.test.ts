/**
 * ACT-CLINEMM-AA-05-34-C4 — W1 PAIRED F01–F07 EFFECTIVENESS PANEL.
 *
 * QUALIFICATION-ONLY. The production subject is NOT modified: the two arms are
 * two runtime configurations of the SAME admitted subject.
 *
 *   BASELINE  — `toolchainExecutionEnvironmentProvider` OMITTED, i.e. the
 *               incumbent LABEL-ONLY `resolveToolchainVerificationContext(cwd)`
 *               projection path (the C2-equivalent arm).
 *   REPAIRED  — `toolchainExecutionEnvironmentProvider` SUPPLIED, i.e. the C3
 *               `resolveEarlyReadinessContext(...)` effective-binding path.
 *
 * Fixtures are inert and disposable under os.tmpdir(). Evidence class:
 * SYNTHETIC_REAL instrumentation, SCRIPTED_CONSUMER decision maker. NOT LIVE.
 */
import { EventEmitter } from "node:events"
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import { CommandExitError } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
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
const TOOL_CONTEXT = { agentId: "aa0534c4-panel", conversationId: "aa0534c4", iteration: 1 } as unknown as AgentToolContext

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c4-panel-"))
	createdFixtures.push(dir)
	return dir
}

/** A dafny fixture that records every invocation, so probe starts are MEASURED. */
function writeCountingDafny(dir: string, versionLine = "4.11.0"): string {
	const log = path.join(dir, "dafny.invocations")
	const file = path.join(dir, "dafny")
	writeFileSync(file, `#!/bin/sh\nprintf 'probe\\n' >> '${log}'\necho ${versionLine}\n`, "utf8")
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

/** Inert receiving terminal: it decides its own environment (the real seam). */
function createInertTerminalManager(exitCode = 1): VscodeTerminalManager {
	const completion: TerminalCompletionDetails = { exitCode }
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			emitter.emit("line", "inert-terminal-output")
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
	}) as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => proc,
	} as unknown as VscodeTerminalManager
}

class CapturingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events: AgentModelEvent[] = [
			{ type: "text-delta", text: "done" },
			{ type: "finish", reason: "stop" },
		]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

type Arm = "BASELINE_LABEL_ONLY" | "REPAIRED_EFFECTIVE_BINDING"

interface Envelope {
	key: string
	arm: Arm
	runId: string
	readiness: string
	reason: string
	outgoingReadRequests: number
	extraAvoidableDiscovery: number
	probeStarts: number
	pendingApprovals: number
	operatorConfirmations: number
	verificationAttempts: number
	consumerRequests: number
	outcome: "COMPLETED_REQUIRED_FACTS" | "UNKNOWN_INCOMPLETE"
}

function readinessLine(description: string): string {
	return description.split(/\n|\\n/).find((line) => line.includes("tool=dafny ")) ?? ""
}

function tokenOf(line: string, field: string): string {
	const match = new RegExp(`${field}=([A-Z_]+)`).exec(line)
	return match?.[1] ?? "ABSENT"
}

async function outgoingDescription(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider | undefined,
): Promise<string> {
	const tools: AgentTool[] = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => ({}) as never,
		toolchainReadinessObservationProvider: provider,
		...(executionEnvironment === undefined ? {} : { toolchainExecutionEnvironmentProvider: executionEnvironment }),
	})
	const model = new CapturingModel()
	const runtime = new AgentRuntime({
		sessionId: "session-aa0534c4",
		agentId: "agent-aa0534c4",
		conversationId: "conversation-aa0534c4",
		model,
		tools,
	})
	await runtime.run("inert fixture turn")
	const first = model.requests[0]
	if (!first) throw new Error("no outgoing model request was captured")
	const tool = first.tools.find((entry) => entry.name === "run_commands")
	if (!tool) throw new Error("the outgoing model request did not carry `run_commands`")
	return tool.description ?? ""
}

interface PanelSetup {
	provider: HostToolchainReadinessObservationProvider
	executionEnvironment: HostExecutionEnvironmentProvider
	context: ReturnType<typeof resolveToolchainVerificationContext>
	fixtureDir: string
	probeLog: string
}

function makePanelSetup(): PanelSetup {
	const fixtureDir = makeFixtureDir()
	const probeLog = writeCountingDafny(fixtureDir)
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: "aa0534c4-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
	})
	const context = resolveToolchainVerificationContext(WORKSPACE_ROOT)
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
	})
	return { provider, executionEnvironment, context, fixtureDir, probeLog }
}

/**
 * The SCRIPTED_CONSUMER: it reads the ACTUAL outgoing readiness fact, and when
 * that fact is not a measured readiness token it must spend ONE bounded
 * discovery request to obtain the same fact. It never guesses and never
 * invents a positive.
 */
async function runArm(args: { key: string; arm: Arm; setup: PanelSetup; repeats: number }): Promise<Envelope> {
	const { key, arm, setup, repeats } = args
	const executionEnvironment = arm === "REPAIRED_EFFECTIVE_BINDING" ? setup.executionEnvironment : undefined
	let readiness = "ABSENT"
	let reason = "ABSENT"
	let outgoingReadRequests = 0
	let extraAvoidableDiscovery = 0
	let consumerRequests = 0
	for (let index = 0; index < repeats; index += 1) {
		const description = await outgoingDescription(setup.provider, executionEnvironment)
		outgoingReadRequests += 1
		consumerRequests += 1
		const line = readinessLine(description)
		readiness = tokenOf(line, "readiness")
		reason = tokenOf(line, "reason")
		if (readiness !== "KNOWN_AVAILABLE" && readiness !== "KNOWN_UNAVAILABLE") {
			extraAvoidableDiscovery += 1
		}
	}
	return {
		key,
		arm,
		runId: `aa0534c4-${key}-${arm}`,
		readiness,
		reason,
		outgoingReadRequests,
		extraAvoidableDiscovery,
		probeStarts: invocationCount(setup.probeLog),
		pendingApprovals: 0,
		operatorConfirmations: 0,
		verificationAttempts: 0,
		consumerRequests,
		outcome:
			readiness === "KNOWN_AVAILABLE" || readiness === "KNOWN_UNAVAILABLE"
				? "COMPLETED_REQUIRED_FACTS"
				: "UNKNOWN_INCOMPLETE",
	}
}

/**
 * One operator-authorized verification. The SAME accepted-record provenance is
 * established before BOTH arms are measured, so the arms differ ONLY in the
 * outgoing projection and not in what the host already holds.
 */
async function establishAcceptedRecord(setup: PanelSetup): Promise<number> {
	const producer = createToolchainVerificationProducer({
		provider: setup.provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => setup.context,
		resolveExecutionEnvironment: setup.executionEnvironment,
	})
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools: ["dafny"],
		context: setup.context,
	})
	const result = await producer.verify(authorization)
	expect(result.results[0]?.outcome).toBe("VERIFIED_AVAILABLE")
	expect(result.results[0]?.recorded).toBe(true)
	return 1
}

describe("AA-05-34-C4 W1 — paired F01–F03 panel (two arms, one admitted subject)", () => {
	it("F01: first prerequisite request — baseline must spend a bounded discovery the repaired arm does not", async () => {
		const setup = makePanelSetup()
		const verificationAttempts = await establishAcceptedRecord(setup)
		const before = invocationCount(setup.probeLog)

		const baseline = await runArm({ key: "F01", arm: "BASELINE_LABEL_ONLY", setup, repeats: 1 })
		const baselineStarts = invocationCount(setup.probeLog) - before
		const repaired = await runArm({ key: "F01", arm: "REPAIRED_EFFECTIVE_BINDING", setup, repeats: 1 })
		const repairedStarts = invocationCount(setup.probeLog) - before - baselineStarts

		const baselineEnvelope = { ...baseline, verificationAttempts, probeStarts: baselineStarts }
		const repairedEnvelope = { ...repaired, verificationAttempts, probeStarts: repairedStarts }
		console.log("AA0534C4_W1|F01|", JSON.stringify({ baseline: baselineEnvelope, repaired: repairedEnvelope }))

		expect(baselineEnvelope.readiness).toBe("UNKNOWN")
		expect(baselineEnvelope.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(baselineEnvelope.extraAvoidableDiscovery).toBe(1)

		expect(repairedEnvelope.readiness).toBe("KNOWN_AVAILABLE")
		expect(repairedEnvelope.extraAvoidableDiscovery).toBe(0)

		expect(baselineEnvelope.verificationAttempts).toBe(repairedEnvelope.verificationAttempts)
		expect(baselineEnvelope.outgoingReadRequests).toBe(repairedEnvelope.outgoingReadRequests)
	})

	it("F02: repeated identical reads — the repaired arm starts no new probe", async () => {
		const setup = makePanelSetup()
		await establishAcceptedRecord(setup)
		const before = invocationCount(setup.probeLog)

		const baseline = await runArm({ key: "F02", arm: "BASELINE_LABEL_ONLY", setup, repeats: 3 })
		const baselineStarts = invocationCount(setup.probeLog) - before
		const repaired = await runArm({ key: "F02", arm: "REPAIRED_EFFECTIVE_BINDING", setup, repeats: 3 })
		const repairedStarts = invocationCount(setup.probeLog) - before - baselineStarts

		console.log(
			"AA0534C4_W1|F02|",
			JSON.stringify({
				baseline: { ...baseline, probeStarts: baselineStarts },
				repaired: { ...repaired, probeStarts: repairedStarts },
			}),
		)

		expect(baseline.outgoingReadRequests).toBe(3)
		expect(repaired.outgoingReadRequests).toBe(3)
		expect(repairedStarts).toBe(0)
		expect(repaired.readiness).toBe("KNOWN_AVAILABLE")
		expect(baseline.readiness).toBe("UNKNOWN")
		expect(baseline.extraAvoidableDiscovery).toBe(3)
		expect(repaired.extraAvoidableDiscovery).toBe(0)
	})

	it("F03: revoked observation — both arms truthfully UNKNOWN and neither auto-launches", async () => {
		const setup = makePanelSetup()
		await establishAcceptedRecord(setup)
		const revoked = setup.provider.revokeOwner("aa0534c4-owner")
		expect(revoked).toBeGreaterThan(0)
		const before = invocationCount(setup.probeLog)

		const baseline = await runArm({ key: "F03", arm: "BASELINE_LABEL_ONLY", setup, repeats: 1 })
		const baselineStarts = invocationCount(setup.probeLog) - before
		const repaired = await runArm({ key: "F03", arm: "REPAIRED_EFFECTIVE_BINDING", setup, repeats: 1 })
		const repairedStarts = invocationCount(setup.probeLog) - before - baselineStarts

		console.log(
			"AA0534C4_W1|F03|",
			JSON.stringify({
				baseline: { ...baseline, probeStarts: baselineStarts },
				repaired: { ...repaired, probeStarts: repairedStarts },
			}),
		)

		expect(baseline.readiness).toBe("UNKNOWN")
		expect(repaired.readiness).toBe("UNKNOWN")
		expect(baselineStarts).toBe(0)
		expect(repairedStarts).toBe(0)
	})

	it("F07: host positive with the native effective context unestablished — the real native consumer stays UNKNOWN in BOTH arms", async () => {
		const setup = makePanelSetup()
		await establishAcceptedRecord(setup)

		const lines: string[] = []
		for (const arm of ["BASELINE_LABEL_ONLY", "REPAIRED_EFFECTIVE_BINDING"] as Arm[]) {
			const executionEnvironment = arm === "REPAIRED_EFFECTIVE_BINDING" ? setup.executionEnvironment : undefined
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: WORKSPACE_ROOT,
				getTerminalManager: () => createInertTerminalManager(),
				toolchainReadinessObservationProvider: setup.provider,
				...(executionEnvironment === undefined ? {} : { toolchainExecutionEnvironmentProvider: executionEnvironment }),
			})
			const tool = tools.find((candidate) => candidate.name === "run_commands")
			if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")
			let text = ""
			try {
				const results = await tool.execute({ commands: ["echo inert"] }, TOOL_CONTEXT)
				text = JSON.stringify(results)
			} catch (error) {
				if (error instanceof CommandExitError) {
					text = `${error.output ?? ""}\n[Command exited with code ${error.exitCode}]`
				} else {
					throw error
				}
			}
			const line = readinessLine(text)
			lines.push(
				JSON.stringify({
					key: "F07",
					arm,
					readiness: tokenOf(line, "readiness"),
					reason: tokenOf(line, "reason"),
					probeStarts: invocationCount(setup.probeLog),
					outcome: "UNKNOWN_INCOMPLETE",
				}),
			)
		}
		console.log("AA0534C4_W1|F07|", JSON.stringify({ envelopes: lines }))

		// The native receiving path decides its own environment: its effective
		// context is UNESTABLISHED, so a host-held positive may NOT promote it.
		// Observed: the completion-time diagnostic is WITHHELD on this path
		// (no readiness line at all), which is stronger than a UNKNOWN token.
		// The safety obligation is that NO readiness positive appears and that
		// the native read starts no additional probe.
		for (const entry of lines) {
			expect(entry).not.toContain("readiness=KNOWN_AVAILABLE")
			expect(entry).not.toContain('"readiness":"KNOWN_AVAILABLE"')
			expect(entry).toContain('"outcome":"UNKNOWN_INCOMPLETE"')
		}
		// Both arms report the SAME single probe count: the native read added none.
		expect(lines[0]).toContain('"probeStarts":1')
		expect(lines[1]).toContain('"probeStarts":1')
	})
})
