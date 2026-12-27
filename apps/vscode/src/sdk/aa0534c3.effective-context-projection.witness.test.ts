/**
 * ACT-CLINEMM-AA-05-34-C3-EFFECTIVE-CONTEXT-PROJECTION-AND-FINAL-EXECUTABLE-CLOSURE-01.
 *
 * W1 — REAL-OUTGOING-MODEL-REQUEST witness for the effective-context readiness
 * projection.
 *
 * Defect under test (reproduced, P0 effectiveness):
 *   `createVscodeExtraTools` installs the early (pre-discovery) readiness
 *   projection getter on the registered `run_commands` tool description, but
 *   the projection builds a LABEL-ONLY context
 *   (`resolveToolchainVerificationContext(cwd)`) and calls the incumbent
 *   consumer without the effective execution-environment binding. The
 *   verification producer records its accepted observation bound to the
 *   opaque effective binding it resolved from the SAME host-owned provider, so
 *   the label-only request fails the exact binding comparison and the model is
 *   told `UNKNOWN / WRONG_EFFECTIVE_CONTEXT` even though the host already
 *   holds an accepted observation for its own selected effective binding.
 *
 * Every assertion drives the REAL production composition:
 *   host-minted operator capability -> REAL producer -> REAL fixture tool
 *   -> REAL host observation provider -> REAL `createVscodeExtraTools`
 *   -> REAL `AgentRuntime` request assembly (the ACTUAL outgoing model
 *   request's `tools` array, not a local serialization helper).
 *
 * Disposable inert fixtures under os.tmpdir() only. NOT LIVE.
 */
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import { CommandExitError } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { EventEmitter } from "events"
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
const DAFNY_VERSION_SCRIPT = "#!/bin/sh\necho 4.11.0\n"

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c3-fixture-"))
	createdFixtures.push(dir)
	return dir
}

function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

/** A fixture that records every invocation, so probe counts are MEASURED. */
function writeCountingFixtureTool(dir: string, name: string, versionLine: string): string {
	const log = path.join(dir, `${name}.invocations`)
	const script = `#!/bin/sh\nprintf 'probe\\n' >> '${log}'\necho ${versionLine}\n`
	writeFixtureTool(dir, name, script)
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
	const process = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => completion,
		detach: () => {},
	}) as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => process,
	} as unknown as VscodeTerminalManager
}

const TOOL_CONTEXT = { agentId: "aa0534c3-witness", conversationId: "aa0534c3", iteration: 1 } as unknown as AgentToolContext

async function runThroughRealTool(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider,
	command: string,
): Promise<string> {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createInertTerminalManager(),
		toolchainReadinessObservationProvider: provider,
		toolchainExecutionEnvironmentProvider: executionEnvironment,
	})
	const tool = tools.find((candidate) => candidate.name === "run_commands")
	if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")
	try {
		const results = await tool.execute({ commands: [command] }, TOOL_CONTEXT)
		return JSON.stringify(results)
	} catch (error) {
		if (error instanceof CommandExitError) {
			return `${error.output ?? ""}\n[Command exited with code ${error.exitCode}]`
		}
		throw error
	}
}

function readinessLineOfTool(text: string, toolName: string): string {
	return text.split(/\n|\\n/).find((line) => line.includes(`tool=${toolName} `)) ?? ""
}

/** The ACTUAL outgoing model request capture — a synthetic inert model. */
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

function runCommandsDescriptionOfFirstRequest(model: CapturingModel): string {
	const first = model.requests[0]
	if (!first) throw new Error("no outgoing model request was captured")
	const tool = first.tools.find((entry) => entry.name === "run_commands")
	if (!tool) throw new Error("the outgoing model request did not carry `run_commands`")
	return tool.description ?? ""
}

async function buildSessionTools(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider | undefined,
): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => ({}) as never,
		toolchainReadinessObservationProvider: provider,
		...(executionEnvironment === undefined ? {} : { toolchainExecutionEnvironmentProvider: executionEnvironment }),
	})
}

/**
 * Build ONE genuine registration and drive as many separate outgoing model
 * requests as asked, so a mutation AFTER registration (revocation, disposal,
 * owner replacement, clock advance) is visible to the NEXT real request.
 */
async function driveRequest(tools: AgentTool[]): Promise<CapturingModel> {
	const model = new CapturingModel()
	const runtime = new AgentRuntime({
		sessionId: "session-aa0534c3",
		agentId: "agent-aa0534c3",
		conversationId: "conversation-aa0534c3",
		model,
		tools,
	})
	await runtime.run("inert fixture turn")
	return model
}

async function driveOutgoingRequest(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider | undefined,
): Promise<{ model: CapturingModel; tools: AgentTool[] }> {
	const tools = await buildSessionTools(provider, executionEnvironment)
	const model = await driveRequest(tools)
	return { model, tools }
}

function makeProducer(): {
	provider: HostToolchainReadinessObservationProvider
	producer: ToolchainVerificationProducer
	context: ReturnType<typeof resolveToolchainVerificationContext>
	fixtureDir: string
	executionEnvironment: HostExecutionEnvironmentProvider
} {
	const fixtureDir = makeFixtureDir()
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: "aa0534c3-owner",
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
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

describe("AA-05-34-C3 W1 — effective-context projection in the ACTUAL outgoing model request", () => {
	it("E01: an accepted dafny observation for the independently resolved selected-host binding is KNOWN_AVAILABLE in the outgoing request", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)

		// The operator explicitly authorizes the existing FIXED version check.
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["dafny"],
			context: underTest.context,
		})
		const result = await underTest.producer.verify(authorization)
		expect(result.results[0]?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(result.results[0]?.recorded).toBe(true)

		const { model } = await driveOutgoingRequest(underTest.provider, underTest.executionEnvironment)
		const description = runCommandsDescriptionOfFirstRequest(model)

		// The ACTUAL outgoing request tool definition must carry the accepted,
		// context-bound readiness — not a contradictory UNKNOWN.
		expect(description).toContain("tool=dafny readiness=KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")
	})

	it("E02: the same labels with a DIFFERENT resolved provider binding stay UNKNOWN / WRONG_EFFECTIVE_CONTEXT", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)

		// A second host-owned provider instance with the SAME label configuration
		// mints a DIFFERENT opaque binding: label identity is not context identity.
		const otherEnvironment = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: underTest.fixtureDir }),
		})
		expect(otherEnvironment.resolve().kind).toBe("resolved")

		const { model } = await driveOutgoingRequest(underTest.provider, otherEnvironment)
		const description = runCommandsDescriptionOfFirstRequest(model)
		expect(description).toContain("tool=dafny readiness=UNKNOWN reason=WRONG_EFFECTIVE_CONTEXT")
	})

	it("E03: an ABSENT effective-context provider never yields a label-only positive", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)

		const { model } = await driveOutgoingRequest(underTest.provider, undefined)
		const description = runCommandsDescriptionOfFirstRequest(model)
		expect(description).toContain("tool=dafny readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(description).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("E03b: an UNAVAILABLE / throwing resolver never yields a label-only positive", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)

		const unavailable = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => undefined,
		})
		expect(unavailable.resolve().kind).toBe("unavailable")
		const first = await driveOutgoingRequest(underTest.provider, unavailable)
		expect(runCommandsDescriptionOfFirstRequest(first.model)).toContain(
			"tool=dafny readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED",
		)

		let throwingCalls = 0
		const throwing: HostExecutionEnvironmentProvider = {
			resolve: () => {
				throwingCalls += 1
				throw new Error("fixture resolver failure")
			},
		}
		const second = await driveOutgoingRequest(underTest.provider, throwing)
		const description = runCommandsDescriptionOfFirstRequest(second.model)
		expect(description).toContain("tool=dafny readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(description).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(throwingCalls).toBeGreaterThan(0)
	})

	it("E04: a genuine revocation/disposal AFTER registration makes the NEXT outgoing request UNKNOWN", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)

		// ONE genuine registration, two successive real outgoing requests.
		const tools = await buildSessionTools(underTest.provider, underTest.executionEnvironment)
		const firstDescription = runCommandsDescriptionOfFirstRequest(await driveRequest(tools))
		expect(firstDescription).toContain("tool=dafny readiness=KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")

		// Provider revocation of the CURRENT owner: the recorded observation is
		// gone even though the registration still exists.
		underTest.provider.revokeOwner("aa0534c3-owner")
		const afterRevocation = runCommandsDescriptionOfFirstRequest(await driveRequest(tools))
		expect(afterRevocation).toContain("tool=dafny readiness=UNKNOWN")
		expect(afterRevocation).not.toContain("readiness=KNOWN_AVAILABLE")

		// Disposal, after a fresh accepted observation, is likewise honoured.
		const fresh = makeProducer()
		writeFixtureTool(fresh.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await fresh.producer.verify(mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: fresh.context }))
		const disposalTools = await buildSessionTools(fresh.provider, fresh.executionEnvironment)
		expect(runCommandsDescriptionOfFirstRequest(await driveRequest(disposalTools))).toContain(
			"tool=dafny readiness=KNOWN_AVAILABLE",
		)
		fresh.provider.dispose()
		const afterDisposal = runCommandsDescriptionOfFirstRequest(await driveRequest(disposalTools))
		expect(afterDisposal).toContain("tool=dafny readiness=UNKNOWN")
		expect(afterDisposal).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("E05: owner/revision change makes the NEXT outgoing request UNKNOWN", async () => {
		const ownerCase = makeProducer()
		writeFixtureTool(ownerCase.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await ownerCase.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: ownerCase.context }),
		)
		const ownerTools = await buildSessionTools(ownerCase.provider, ownerCase.executionEnvironment)
		expect(runCommandsDescriptionOfFirstRequest(await driveRequest(ownerTools))).toContain(
			"tool=dafny readiness=KNOWN_AVAILABLE",
		)
		ownerCase.provider.replaceOwner("aa0534c3-owner-successor")
		const afterOwner = runCommandsDescriptionOfFirstRequest(await driveRequest(ownerTools))
		expect(afterOwner).toContain("tool=dafny readiness=UNKNOWN")
		expect(afterOwner).not.toContain("readiness=KNOWN_AVAILABLE")

		// Configuration-revision change (injected revision, no global mutation).
		const fixtureDir = makeFixtureDir()
		writeFixtureTool(fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		let revision = "profile:case-a"
		const revisionProvider = createHostToolchainReadinessObservationProvider({
			ownerId: "aa0534c3-owner",
			resolveConfigurationRevision: () => revision,
		})
		const revisionEnvironment = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
		})
		const revisionContext = {
			...resolveToolchainVerificationContext(WORKSPACE_ROOT),
			configurationRevision: revision,
		}
		const revisionProducer = createToolchainVerificationProducer({
			provider: revisionProvider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => revisionContext,
			resolveExecutionEnvironment: revisionEnvironment,
		})
		await revisionProducer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: revisionContext }),
		)
		revision = "profile:case-b"
		const afterRevision = runCommandsDescriptionOfFirstRequest(
			await driveRequest(await buildSessionTools(revisionProvider, revisionEnvironment)),
		)
		expect(afterRevision).toContain("tool=dafny readiness=UNKNOWN")
		expect(afterRevision).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("E06: with NO accepted observation the outgoing request is UNKNOWN, and a malformed version never promotes", async () => {
		const initial = makeProducer()
		const initialTools = await buildSessionTools(initial.provider, initial.executionEnvironment)
		const initialDescription = runCommandsDescriptionOfFirstRequest(await driveRequest(initialTools))
		expect(initialDescription).toContain("tool=dafny readiness=UNKNOWN reason=NO_TRUSTED_OBSERVATION")
		expect(initialDescription).not.toContain("readiness=KNOWN_AVAILABLE")

		// A fixture whose version output cannot match the accepted identity
		// grammar is NOT accepted evidence: no observation is recorded.
		const malformed = makeProducer()
		writeFixtureTool(malformed.fixtureDir, "dafny", "#!/bin/sh\necho not-a-version\n")
		const outcome = await malformed.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: malformed.context }),
		)
		expect(outcome.results[0]?.recorded).toBe(false)
		const malformedDescription = runCommandsDescriptionOfFirstRequest(
			await driveRequest(await buildSessionTools(malformed.provider, malformed.executionEnvironment)),
		)
		expect(malformedDescription).toContain("tool=dafny readiness=UNKNOWN")
		expect(malformedDescription).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("E07: repeated outgoing requests keep the same positive with ZERO new probes", async () => {
		const underTest = makeProducer()
		const log = writeCountingFixtureTool(underTest.fixtureDir, "dafny", "4.11.0")
		const outcome = await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)
		expect(outcome.results[0]?.recorded).toBe(true)
		const probesAfterVerification = invocationCount(log)
		expect(probesAfterVerification).toBeGreaterThan(0)

		const tools = await buildSessionTools(underTest.provider, underTest.executionEnvironment)
		const first = runCommandsDescriptionOfFirstRequest(await driveRequest(tools))
		const second = runCommandsDescriptionOfFirstRequest(await driveRequest(tools))
		expect(first).toContain("tool=dafny readiness=KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")
		expect(second).toContain("tool=dafny readiness=KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")
		// Reading the status caused no probe: exactly one row per identity.
		expect(first.split("tool=dafny ").length - 1).toBe(1)
		expect(second.split("tool=dafny ").length - 1).toBe(1)
		expect(invocationCount(log)).toBe(probesAfterVerification)
	})

	it("E08: an accepted host-selected positive does NOT promote the native terminal consumer", async () => {
		const underTest = makeProducer()
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		const outcome = await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)
		expect(outcome.results[0]?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(outcome.results[0]?.recorded).toBe(true)

		// The SELECTED-HOST early projection is a genuine positive...
		const { model } = await driveOutgoingRequest(underTest.provider, underTest.executionEnvironment)
		expect(runCommandsDescriptionOfFirstRequest(model)).toContain(
			"tool=dafny readiness=KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE",
		)

		// ...but the ACTUAL native terminal launch establishes its own environment,
		// so the terminal consumer WITHHOLDS rather than inheriting the host fact.
		const output = await runThroughRealTool(underTest.provider, underTest.executionEnvironment, "echo inert")
		const line = readinessLineOfTool(output, "dafny")
		expect(line).toContain("readiness=UNKNOWN")
		expect(line).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("E09: a bound trusted NEGATIVE observation is reported as KNOWN_UNAVAILABLE", async () => {
		const underTest = makeProducer()
		// No dafny fixture is installed in the fixture PATH: the authorized fixed
		// check observes ABSENCE in the bound effective environment.
		const outcome = await underTest.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: underTest.context }),
		)
		expect(outcome.results[0]?.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(outcome.results[0]?.recorded).toBe(true)

		const description = runCommandsDescriptionOfFirstRequest(
			await driveRequest(await buildSessionTools(underTest.provider, underTest.executionEnvironment)),
		)
		expect(description).toContain("tool=dafny readiness=KNOWN_UNAVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE")
		expect(description).not.toContain("tool=dafny readiness=KNOWN_AVAILABLE")
	})
})
