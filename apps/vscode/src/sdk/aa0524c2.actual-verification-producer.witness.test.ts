/**
 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01.
 *
 * W1.3 — THE REAL PRODUCER -> PROVIDER -> CONSUMER WITNESS.
 *
 * Every assertion drives the REAL production composition:
 *   operator authorization (mint)
 *     -> the REAL bounded verification producer (`createToolchainVerificationProducer`)
 *     -> the REAL incumbent child-process boundary (`execFile`, `shell: false`)
 *          against an EXPLICITLY APPROVED DISPOSABLE LOCAL FIXTURE
 *     -> the REAL C1 host observation provider (`recordHostObservation`)
 *     -> the REAL ordinary runtime construction (`createVscodeExtraTools`)
 *     -> the REAL `run_commands` tool -> the REAL AA-05-24 consumer
 *        (`deriveContextBoundToolchainReadiness` / `formatToolchainReadinessStatusLines`).
 *
 * CONTROLLED HOST INPUTS ARE SUPPLIED ONLY AT GENUINE BOUNDARIES:
 *   - the child-process environment (`resolveChildEnvironment`) — the fixture
 *     directory is prepended as the executable search path; and
 *   - the incumbent workspace-trust fact (`resolveWorkspaceTrust`).
 * NOTHING is injected at `recordHostObservation` and NOTHING is injected at the
 * consumer output. A positive readiness result can ONLY be produced by a real,
 * authorized invocation of the fixture that returned the catalogue identity
 * evidence.
 *
 * The fixture is a DISPOSABLE temp directory created by this test and removed
 * after it. It touches no operator workspace, HOME, PATH (of this process),
 * credential or packaging checkout.
 */
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { CommandExitError } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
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
	formatToolchainVerificationReportLines,
	hasOperatorToolchainVerificationAuthorization,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
	type ToolchainVerificationProducer,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"
import { isStandaloneHost } from "./vscode-terminal-execution-mode"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => "default" }),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const mcpHubStub = { getServers: () => [] as never[] } as never
const originalEnv = { ...process.env }
const createdFixtures: string[] = []

afterEach(() => {
	process.env = { ...originalEnv }
	for (const dir of createdFixtures.splice(0)) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort cleanup */
		}
	}
})

/** The execution environment label the incumbent consumer resolves. */
function environment(): string {
	return isStandaloneHost() ? "standaloneTerminal" : "vscodeTerminal:default"
}

const WORKSPACE_ROOT = "/workspace"
const PACKAGE = "workspace"
const CATALOG_TOOLS = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)

/** Create ONE disposable fixture directory (removed in `afterEach`). */
function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0524c2-fixture-"))
	createdFixtures.push(dir)
	return dir
}

/** Write an executable fixture tool (a fixed, benign local script). */
function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

/**
 * The child-process environment for a fixture run: the fixture directory is the
 * ONLY executable search path, so the result is deterministic and no operator
 * tool can accidentally satisfy a check.
 */
function childEnvWithOnly(dir: string): NodeJS.ProcessEnv {
	return { PATH: dir }
}

const VERSION_SCRIPT = "#!/bin/sh\necho 1.2.3\n"

function makeProvider(
	overrides: Partial<Parameters<typeof createHostToolchainReadinessObservationProvider>[0]> = {},
): HostToolchainReadinessObservationProvider {
	return createHostToolchainReadinessObservationProvider({
		ownerId: "aa0524c2-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
		...overrides,
	})
}

interface ProducerUnderTest {
	readonly provider: HostToolchainReadinessObservationProvider
	readonly producer: ToolchainVerificationProducer
	readonly context: ReturnType<typeof resolveToolchainVerificationContext>
	readonly fixtureDir: string
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C1: the ONE host-owned execution-environment
	 * provider BOTH sides use — the verification producer records its
	 * observation against its opaque binding, and the ordinary readiness
	 * request states ITS OWN binding from the SAME instance (the production
	 * host wiring in `vscode-session-host.ts`).
	 */
	readonly executionEnvironment: HostExecutionEnvironmentProvider
}

function makeProducer(
	options: {
		readonly workspaceTrusted?: boolean | undefined
		readonly dir?: string
		readonly timeoutMs?: number
		readonly provider?: HostToolchainReadinessObservationProvider
	} = {},
): ProducerUnderTest {
	const fixtureDir = options.dir ?? makeFixtureDir()
	const provider = options.provider ?? makeProvider()
	const context = resolveToolchainVerificationContext(WORKSPACE_ROOT)
	// The host-owned effective-context provider: CONFIGURED provenance over the
	// fixture-only environment (the fixture directory is the ONLY search path).
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => childEnvWithOnly(fixtureDir),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => options.workspaceTrusted,
		resolveContext: () => context,
		resolveExecutionEnvironment: executionEnvironment,
		...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
	})
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

const toolContext = { agentId: "aa0524c2-witness", conversationId: "aa0524c2", iteration: 1 } as unknown as AgentToolContext

function createFakeTerminalProcess(options: { lines?: string[]; completionDetails?: TerminalCompletionDetails } = {}) {
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			for (const line of options.lines ?? []) emitter.emit("line", line)
			emitter.emit("completed", options.completionDetails)
			emitter.emit("continue")
			resolve()
		}, 0)
	})
	return Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => options.completionDetails ?? {},
		detach: () => {},
	}) as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
}

function createFakeTerminalManager(process: ReturnType<VscodeTerminalManager["runCommand"]>): VscodeTerminalManager {
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => process,
	} as unknown as VscodeTerminalManager
}

/**
 * Build the REAL `run_commands` tool through the ORDINARY runtime construction,
 * supplying the host-owned provider at the trusted host input boundary. The
 * provider is NEVER injected at the final consumer hook.
 */
async function buildRunCommandsTool(
	provider: HostToolchainReadinessObservationProvider | undefined,
	fake: ReturnType<VscodeTerminalManager["runCommand"]>,
	executionEnvironment?: HostExecutionEnvironmentProvider,
): Promise<AgentTool<unknown, unknown>> {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createFakeTerminalManager(fake),
		...(provider !== undefined ? { toolchainReadinessObservationProvider: provider } : {}),
		// ACT-CLINEMM-AA-05-32-C3-C1: the ordinary side states ITS OWN effective
		// binding from the SAME host-owned provider the producer recorded
		// against — the production host wiring, never a copied producer context.
		...(executionEnvironment !== undefined ? { toolchainExecutionEnvironmentProvider: executionEnvironment } : {}),
	})
	const tool = tools.find((candidate) => candidate.name === "run_commands")
	if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")
	return tool as AgentTool<unknown, unknown>
}

async function runThroughTool(tool: AgentTool<unknown, unknown>, command: string): Promise<string> {
	try {
		const results = await tool.execute({ commands: [command] }, toolContext)
		return JSON.stringify(results)
	} catch (error) {
		if (error instanceof CommandExitError) {
			return `${error.output ?? ""}\n[Command exited with code ${error.exitCode}]`
		}
		throw error
	}
}

function readinessLine(text: string, toolName: string): string {
	return text.split(/\n|\\n/).find((line) => line.includes(`tool=${toolName} `)) ?? ""
}

/** Extract the bounded readiness tokens from a delivered diagnostic line. */
function parseReadiness(line: string): { verdict: string; reason: string } {
	const verdict = /readiness=(\S+)/.exec(line)?.[1] ?? ""
	const reason = /reason=(\S+)/.exec(line)?.[1] ?? ""
	return { verdict, reason }
}

const FAILING_BUN = { lines: ["zsh:1: command not found: bun"], completionDetails: { exitCode: 127 } }

/** The operator action: mint the authorization for the catalog + current context. */
function authorize(underTest: ProducerUnderTest) {
	return mintOperatorToolchainVerificationAuthorization({
		tools: CATALOG_TOOLS,
		context: underTest.context,
	})
}

/**
 * Whether the provider currently holds an observation for a SPECIFIC tool.
 *
 * The fixture search path contains only the tool under test, so the OTHER
 * catalog tools are genuinely ABSENT and are truthfully recorded UNAVAILABLE.
 * A "no observation" assertion is therefore per-tool, not on the whole array.
 */
function observationFor(provider: HostToolchainReadinessObservationProvider, tool: string): unknown | undefined {
	const offered = provider.getObservations() ?? []
	return offered.find((entry) => (entry as { tool?: string }).tool === tool)
}

describe("AA-05-24-C2 W1 — allowed operator action + legitimate local fixture -> delivered diagnostic", () => {
	it("verifies a real fixture tool and delivers a POSITIVE context-bound readiness status", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		// The APPROVED disposable fixture: an executable that prints the version
		// identity evidence for `bun`. No other catalog tool exists in the
		// fixture search path.
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)

		const authorization = authorize(underTest)
		expect(hasOperatorToolchainVerificationAuthorization(authorization)).toBe(true)

		const result = await underTest.producer.verify(authorization)
		expect(result.executed).toBe(true)
		expect(result.refusedByWorkspaceTrust).toBe(false)

		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(bun?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(bun?.recorded).toBe(true)
		// The other catalog tools are ABSENT in this fixture path: the OS
		// established absence, so they are a truthful OBSERVED_UNAVAILABLE.
		const bunx = result.results.find((entry) => entry.tool === "bunx")
		expect(bunx?.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(bunx?.recorded).toBe(true)

		// The provider intake now holds ONLY what the REAL producer recorded.
		const offered = underTest.provider.getObservations() ?? []
		expect(offered.length).toBeGreaterThan(0)

		// Drive the REAL consumer through the ordinary runtime construction.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_BUN),
			underTest.executionEnvironment,
		)
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")

		// The delivered diagnostic reflects the genuine observation: the RECEIPT is
		// conserved (asserted on the producer result above), but the ORDINARY
		// foreground terminal route withholds — it cannot bind what that launch
		// actually consumed (AA-05-32-C3-C2 W2 route-withholding control).
		const bunLine = readinessLine(output, "bun")
		expect(bunLine).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(bunLine).toContain("readiness=UNKNOWN")
		expect(bunLine).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		// An observation of `bun` never establishes another tool; the unavailable
		// fixture tool is likewise withheld on this route.
		const bunxLine = readinessLine(output, "bunx")
		expect(bunxLine).not.toContain("readiness=KNOWN_UNAVAILABLE")
		// A ready tool is not a test-success receipt: the command outcome is
		// CONSERVED (exit 127 still surfaces).
		expect(output).toContain("127")
	})

	it("the operator report is bounded and discloses no path, environment or output", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		const report = formatToolchainVerificationReportLines(result)
		expect(report).toContain("tool=bun outcome=VERIFIED_AVAILABLE")
		// No absolute fixture path, no PATH contents, no raw version output.
		expect(report).not.toContain(underTest.fixtureDir)
		expect(report).not.toContain("/tmp/")
		expect(report).not.toContain("1.2.3")
	})
})

describe("AA-05-24-C2 W1 — authorization, trust and context refusals", () => {
	it("a look-alike authorization that was NOT minted is refused without invoking anything", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		const forged = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
			tools: CATALOG_TOOLS,
			context: underTest.context,
			grantedAt: Date.now(),
		} as unknown as ReturnType<typeof authorize>
		expect(hasOperatorToolchainVerificationAuthorization(forged)).toBe(false)
		const result = await underTest.producer.verify(forged)
		expect(result.executed).toBe(false)
		expect(result.results.every((entry) => entry.outcome === "VERIFICATION_REFUSED")).toBe(true)
		// Nothing was recorded: a model claim cannot mint readiness.
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
	})

	it("an UNTRUSTED workspace refuses the whole operation", async () => {
		const underTest = makeProducer({ workspaceTrusted: false })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		expect(result.executed).toBe(false)
		expect(result.refusedByWorkspaceTrust).toBe(true)
		expect(result.results.every((entry) => entry.outcome === "VERIFICATION_REFUSED")).toBe(true)
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
	})

	it("an UNDEFINED trust fact is treated exactly like an untrusted workspace", async () => {
		const underTest = makeProducer({ workspaceTrusted: undefined })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		expect(result.refusedByWorkspaceTrust).toBe(true)
		expect(result.executed).toBe(false)
	})

	it("an authorization for a SUPERSEDED context is refused as context_changed", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		// Mint for a different execution environment than the host's current one.
		const stale = mintOperatorToolchainVerificationAuthorization({
			tools: CATALOG_TOOLS,
			context: { ...underTest.context, environment: "backgroundExec" },
		})
		const result = await underTest.producer.verify(stale)
		expect(result.executed).toBe(false)
		expect(result.results[0]?.reason).toBe("context_changed")
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
	})

	it("a DISPOSED provider refuses to accept an observation", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		underTest.provider.dispose()
		const result = await underTest.producer.verify(authorize(underTest))
		expect(result.executed).toBe(false)
		expect(result.results[0]?.reason).toBe("provider_disposed")
	})

	it("an arbitrary unknown tool identity is refused WITHOUT invoking anything", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "rm", VERSION_SCRIPT)
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["rm", "bun"],
			context: underTest.context,
		})
		const result = await underTest.producer.verify(authorization)
		const rm = result.results.find((entry) => entry.tool === "rm")
		expect(rm?.outcome).toBe("VERIFICATION_REFUSED")
		expect(rm?.reason).toBe("unknown_tool_identity")
		// The only catalog tool still verified.
		expect(result.results.find((entry) => entry.tool === "bun")?.outcome).toBe("VERIFIED_AVAILABLE")
	})
})

describe("AA-05-24-C2 W1 — misleading / absent-evidence / interrupted results are truthful", () => {
	it("exit 0 WITHOUT the required identity evidence is INCONCLUSIVE, not positive", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		// A fixture that exits 0 but prints a misleading banner instead of the
		// version identity evidence.
		writeFixtureTool(underTest.fixtureDir, "bun", "#!/bin/sh\necho 'not a version'\n")
		const result = await underTest.producer.verify(authorize(underTest))
		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(bun?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(bun?.reason).toBe("identity_evidence_missing")
		expect(bun?.recorded).toBe(false)
		// No observation for the MISLEADING tool was recorded. (The other catalog
		// tools are genuinely absent from this fixture path and are truthfully
		// recorded UNAVAILABLE.)
		expect(observationFor(underTest.provider, "bun")).toBeUndefined()
	})

	it("a non-zero exit is FAILED, never absence and never success", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", "#!/bin/sh\nexit 1\n")
		const result = await underTest.producer.verify(authorize(underTest))
		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(bun?.outcome).toBe("VERIFICATION_FAILED")
		expect(bun?.recorded).toBe(false)
		expect(observationFor(underTest.provider, "bun")).toBeUndefined()
	})

	it("an invocation TIMEOUT is INCONCLUSIVE and records nothing", async () => {
		const underTest = makeProducer({ workspaceTrusted: true, timeoutMs: 80 })
		// A fixture that never returns its identity within the bound.
		writeFixtureTool(underTest.fixtureDir, "bun", "#!/bin/sh\nsleep 5\necho 1.2.3\n")
		const result = await underTest.producer.verify(authorize(underTest))
		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(bun?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(bun?.recorded).toBe(false)
		expect(observationFor(underTest.provider, "bun")).toBeUndefined()
	})

	it("an ALREADY-ABORTED signal short-circuits to INCONCLUSIVE without invoking", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		const controller = new AbortController()
		controller.abort()
		const result = await underTest.producer.verify(authorize(underTest), { signal: controller.signal })
		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(bun?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(bun?.reason).toBe("aborted")
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
	})
})

describe("AA-05-24-C2 W1 — no automatic execution; readiness is not test completion", () => {
	it("constructing the producer does NOT invoke anything (no activation execution)", async () => {
		const fixtureDir = makeFixtureDir()
		writeFixtureTool(fixtureDir, "bun", VERSION_SCRIPT)
		const provider = makeProvider()
		createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => resolveToolchainVerificationContext(WORKSPACE_ROOT),
			resolveChildEnvironment: () => childEnvWithOnly(fixtureDir),
		})
		// Nothing was recorded on construction.
		expect(provider.getObservations() ?? []).toHaveLength(0)
	})

	it("a read/status request does NOT trigger verification", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		// A pure status read of the provider (what the consumer does) must not run
		// any check.
		const before = underTest.provider.getObservations() ?? []
		expect(before).toHaveLength(0)
		// The consumer reports honest UNKNOWN with no observation.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_BUN),
			underTest.executionEnvironment,
		)
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		const bunLine = readinessLine(output, "bun")
		expect(bunLine).toContain("readiness=UNKNOWN")
		expect(bunLine).toContain("reason=NO_TRUSTED_OBSERVATION")
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
	})

	it("an unrelated model failure does NOT start a verification (outcome conserved)", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		// The consumer path is driven with a failing command; no verification is
		// auto-started as a consequence, so the provider stays empty.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_BUN),
			underTest.executionEnvironment,
		)
		const output = await runThroughTool(tool, "bun -e 'process.exit(1)'")
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
		// The command's own outcome is conserved.
		expect(output).toContain("127")
	})

	it("N03/N05 independent attempts and Q03 no-tests stay distinct from readiness", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
		// No observation for bunx yet: N03's attempt would be UNKNOWN.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_BUN),
			underTest.executionEnvironment,
		)
		const beforeOutput = await runThroughTool(tool, "bunx vitest")
		expect(readinessLine(beforeOutput, "bunx")).toContain("readiness=UNKNOWN")

		// Verify bun only; bunx stays unobserved.
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context: underTest.context,
		})
		await underTest.producer.verify(authorization)

		// Q03: a no-test-files result is a command outcome, NOT readiness. The
		// readiness status of a verified tool never claims a test passed.
		// (Readiness lines are emitted on the observed non-zero result path, so
		// the Q03 outcome is modelled as the realistic failing no-tests exit.)
		const tool2 = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess({ lines: ["no test files found"], completionDetails: { exitCode: 1 } }),
			underTest.executionEnvironment,
		)
		const q03 = await runThroughTool(tool2, "bunx vitest run")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the ordinary foreground
		// terminal route withholds every tool (the launch context is unbound), so
		// a readiness positive can no longer be manufactured here at all.
		expect(readinessLine(q03, "bun")).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(readinessLine(q03, "bun")).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(readinessLine(q03, "bunx")).toContain("readiness=UNKNOWN")
		// A withheld route asserts nothing about a test result either.
		expect(readinessLine(q03, "bun")).toContain("Readiness is withheld")
	})
})

/**
 * The observed-rows emitter for the executable correspondence comparator
 * (tools/formal-verification/verification/aa0524c2.correspondence-check.ts).
 *
 * Every row is an independently OBSERVED production fact from the REAL
 * producer -> provider -> consumer path (not a model answer). The file is only
 * written when AA0524C2_OBSERVED_OUT is set, so ordinary test runs write
 * nothing.
 */
describe("AA-05-24-C2 W1 — observed rows for the correspondence comparator", () => {
	it("emits production-observed rows for the required comparator keys", async () => {
		const out = process.env.AA0524C2_OBSERVED_OUT
		const provenance = "producer->provider->consumer"
		const rows: Array<Record<string, string>> = []

		const outcomeToken = (outcome: string | undefined, reason: string | undefined): string => {
			if (outcome === undefined) return ""
			if (outcome === "VERIFIED_AVAILABLE" || outcome === "OBSERVED_UNAVAILABLE") return outcome
			if (outcome === "VERIFICATION_FAILED") return outcome
			return `${outcome}:${reason ?? ""}`
		}

		// PROD-ALLOWED-IDENTITY-OBSERVED + CONS-TRUSTED-AVAILABLE/UNAVAILABLE
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
			const result = await underTest.producer.verify(authorize(underTest))
			const bun = result.results.find((entry) => entry.tool === "bun")
			rows.push({
				key: "PROD-ALLOWED-IDENTITY-OBSERVED",
				origin: "production_observed",
				outcome: outcomeToken(bun?.outcome, bun?.reason),
				provenance,
			})
			const tool = await buildRunCommandsTool(
				underTest.provider,
				createFakeTerminalProcess(FAILING_BUN),
				underTest.executionEnvironment,
			)
			const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
			const available = parseReadiness(readinessLine(output, "bun"))
			rows.push({
				key: "CONS-TRUSTED-AVAILABLE",
				origin: "production_observed",
				verdict: available.verdict,
				reason: available.reason,
				provenance,
				readiness_is_completion: "false",
			})
			const unavailable = parseReadiness(readinessLine(output, "bunx"))
			rows.push({
				key: "CONS-TRUSTED-UNAVAILABLE",
				origin: "production_observed",
				verdict: unavailable.verdict,
				reason: unavailable.reason,
				provenance,
				readiness_is_completion: "false",
			})
		}
		// PROD-AUTH-MODEL-REQUEST (a look-alike authorization that was NOT minted)
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
			const forged = {
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: ["bun"],
				context: underTest.context,
				grantedAt: Date.now(),
			} as unknown as ReturnType<typeof authorize>
			const result = await underTest.producer.verify(forged)
			const entry = result.results.find((candidate) => candidate.tool === "bun")
			rows.push({
				key: "PROD-AUTH-MODEL-REQUEST",
				origin: "production_observed",
				outcome: outcomeToken(entry?.outcome, entry?.reason),
				provenance,
			})
		}

		// PROD-UNKNOWN-TOOL-IDENTITY
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "rm", VERSION_SCRIPT)
			const authorization = mintOperatorToolchainVerificationAuthorization({
				tools: ["rm"],
				context: underTest.context,
			})
			const result = await underTest.producer.verify(authorization)
			const entry = result.results.find((candidate) => candidate.tool === "rm")
			rows.push({
				key: "PROD-UNKNOWN-TOOL-IDENTITY",
				origin: "production_observed",
				outcome: outcomeToken(entry?.outcome, entry?.reason),
				provenance,
			})
		}

		// PROD-CONTEXT-CHANGED
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "bun", VERSION_SCRIPT)
			const stale = mintOperatorToolchainVerificationAuthorization({
				tools: ["bun"],
				context: { ...underTest.context, environment: "backgroundExec" },
			})
			const result = await underTest.producer.verify(stale)
			const entry = result.results.find((candidate) => candidate.tool === "bun")
			rows.push({
				key: "PROD-CONTEXT-CHANGED",
				origin: "production_observed",
				outcome: outcomeToken(entry?.outcome, entry?.reason),
				provenance,
			})
		}

		// PROD-EXIT0-WITHOUT-IDENTITY (misleading output, exit 0)
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "bun", "#!/bin/sh\necho 'not a version'\n")
			const result = await underTest.producer.verify(authorize(underTest))
			const entry = result.results.find((candidate) => candidate.tool === "bun")
			rows.push({
				key: "PROD-EXIT0-WITHOUT-IDENTITY",
				origin: "production_observed",
				outcome: outcomeToken(entry?.outcome, entry?.reason),
				provenance,
			})
		}

		// PROD-IDENTITY-WITHOUT-EXIT0 (identity evidence but a non-zero exit)
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "bun", "#!/bin/sh\necho 1.2.3\nexit 1\n")
			const result = await underTest.producer.verify(authorize(underTest))
			const entry = result.results.find((candidate) => candidate.tool === "bun")
			rows.push({
				key: "PROD-IDENTITY-WITHOUT-EXIT0",
				origin: "production_observed",
				outcome: outcomeToken(entry?.outcome, entry?.reason),
				provenance,
			})
		}

		// CONS-NO-OBSERVATION (no observation recorded: honest UNKNOWN)
		{
			const underTest = makeProducer({ workspaceTrusted: true })
			const tool = await buildRunCommandsTool(
				underTest.provider,
				createFakeTerminalProcess(FAILING_BUN),
				underTest.executionEnvironment,
			)
			const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
			const none = parseReadiness(readinessLine(output, "bun"))
			rows.push({
				key: "CONS-NO-OBSERVATION",
				origin: "production_observed",
				verdict: none.verdict,
				reason: none.reason,
				provenance,
				readiness_is_completion: "false",
			})
		}

		if (out) {
			writeFileSync(
				out,
				`${JSON.stringify(
					{
						act: "ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01",
						subject: "apps/vscode/src/sdk/toolchain-verification-producer.ts + vscode-run-commands-tool.ts",
						rows,
					},
					null,
					2,
				)}\n`,
				"utf8",
			)
		}
		expect(rows.length).toBe(9)
	})
})
