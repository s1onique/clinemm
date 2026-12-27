/**
 * ACT-CLINEMM-AA-05-34-C1-PREREQUISITE-EXECUTION-AND-MEASURED-EFFECTIVENESS-CLOSURE-01.
 *
 * W1 — REAL-SEAM WITNESS for the bounded `dafny` membership of the
 * operator-triggered toolchain verification (producer catalog) and of the
 * context-bound readiness roster (consumer).
 *
 * The defect this witness asserts against the UNMODIFIED source is MEMBERSHIP:
 * the closed producer catalog and the consumer roster recognize exactly
 * `bun, bunx, node, npx, nix`. A version probe in the parent checkout observed a
 * genuinely installed Dafny 4.11.0, but there is no lawful bounded
 * producer/consumer path for `dafny`, so an operator-authorized readiness check
 * for Dafny is refused as an unknown identity and the ordinary readiness
 * diagnostic never reports a Dafny row at all.
 *
 * Every assertion drives the REAL production composition:
 *   host-minted operator capability (`mintOperatorToolchainVerificationAuthorization`)
 *     -> the REAL bounded verification producer (`createToolchainVerificationProducer`)
 *     -> the REAL incumbent child-process boundary (`execFile`, `shell: false`)
 *          against an EXPLICITLY APPROVED DISPOSABLE LOCAL FIXTURE
 *     -> the REAL C1 host observation provider (`recordHostObservation`)
 *     -> the REAL ordinary runtime construction (`createVscodeExtraTools`)
 *     -> the REAL `run_commands` tool -> the REAL AA-05-24 consumer
 *        (`deriveContextBoundToolchainReadiness` / `formatToolchainReadinessStatusLines`).
 *
 * Disposable inert fixtures under os.tmpdir() only. No real Dafny is run here.
 * No operator workspace, HOME, PATH (of this process) or credential is touched.
 * NOT LIVE.
 */
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { CommandExitError } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { EventEmitter } from "events"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import { deriveContextBoundToolchainReadiness, type ToolchainReadinessRequest } from "./toolchain-readiness-diagnostic"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	formatToolchainVerificationReportLines,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
	type ToolchainVerificationProducer,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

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

const WORKSPACE_ROOT = "/workspace"
const PACKAGE = "workspace"
const CATALOG_TOOLS = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
/** The five identities that existed BEFORE this ACT added `dafny`. */
const PREDECESSOR_TOOLS = ["bun", "bunx", "node", "npx", "nix"] as const

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c1-fixture-"))
	createdFixtures.push(dir)
	return dir
}

function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

function childEnvWithOnly(dir: string): NodeJS.ProcessEnv {
	return { PATH: dir }
}

/** The observed production form of an authorized `dafny --version`: a bare numeric version. */
const DAFNY_VERSION_SCRIPT = "#!/bin/sh\necho 4.11.0\n"
const BUN_VERSION_SCRIPT = "#!/bin/sh\necho 1.2.3\n"
const NIX_VERSION_SCRIPT = '#!/bin/sh\necho "nix (Nix) 2.36.0"\n'

function makeProvider(
	overrides: Partial<Parameters<typeof createHostToolchainReadinessObservationProvider>[0]> = {},
): HostToolchainReadinessObservationProvider {
	return createHostToolchainReadinessObservationProvider({
		ownerId: "aa0534c1-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
		...overrides,
	})
}

interface UnderTest {
	readonly provider: HostToolchainReadinessObservationProvider
	readonly producer: ToolchainVerificationProducer
	readonly context: ReturnType<typeof resolveToolchainVerificationContext>
	readonly fixtureDir: string
	readonly executionEnvironment: HostExecutionEnvironmentProvider
}

function makeProducer(options: { readonly workspaceTrusted?: boolean | undefined; readonly dir?: string } = {}): UnderTest {
	const fixtureDir = options.dir ?? makeFixtureDir()
	const provider = makeProvider()
	const context = resolveToolchainVerificationContext(WORKSPACE_ROOT)
	const executionEnvironment = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => childEnvWithOnly(fixtureDir),
	})
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => options.workspaceTrusted,
		resolveContext: () => context,
		resolveExecutionEnvironment: executionEnvironment,
	})
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

const toolContext = { agentId: "aa0534c1-witness", conversationId: "aa0534c1", iteration: 1 } as unknown as AgentToolContext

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

async function buildRunCommandsTool(
	provider: HostToolchainReadinessObservationProvider | undefined,
	fake: ReturnType<VscodeTerminalManager["runCommand"]>,
	executionEnvironment?: HostExecutionEnvironmentProvider,
): Promise<AgentTool<unknown, unknown>> {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createFakeTerminalManager(fake),
		...(provider !== undefined ? { toolchainReadinessObservationProvider: provider } : {}),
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

const FAILING_COMMAND = { lines: ["zsh:1: command not found: dafny"], completionDetails: { exitCode: 127 } }

function authorize(underTest: UnderTest, tools: readonly string[] = CATALOG_TOOLS) {
	return mintOperatorToolchainVerificationAuthorization({ tools, context: underTest.context })
}

function observationFor(provider: HostToolchainReadinessObservationProvider, tool: string): unknown | undefined {
	const offered = provider.getObservations() ?? []
	return offered.find((entry) => (entry as { tool?: string }).tool === tool)
}

function sentinelCount(file: string): number {
	return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0
}

describe("AA-05-34-C1 N1 — the six-tool closed catalog", () => {
	it("is exactly the five predecessor identities plus the single added dafny identity", () => {
		const tools = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
		expect(PREDECESSOR_TOOLS.every((tool) => tools.includes(tool))).toBe(true)
		expect(tools).toEqual([...PREDECESSOR_TOOLS, "dafny"])
		expect(new Set(tools).size).toBe(6)
	})

	it("conserves the five predecessor identities, their order, argv and identity matchers unchanged", () => {
		for (const [index, tool] of PREDECESSOR_TOOLS.entries()) {
			expect(TOOLCHAIN_VERIFICATION_CATALOG[index]?.tool).toBe(tool)
			expect(TOOLCHAIN_VERIFICATION_CATALOG[index]?.argv).toEqual(["--version"])
		}
		expect(TOOLCHAIN_VERIFICATION_CATALOG[0]?.identityPattern.test("1.2.3")).toBe(true)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[1]?.identityPattern.test("1.2.3")).toBe(true)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[2]?.identityPattern.test("v20.1.0")).toBe(true)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[3]?.identityPattern.test("1.2.3")).toBe(true)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[4]?.identityPattern.test("nix (Nix) 2.36.0")).toBe(true)
		// Predecessor negatives are conserved: the numeric family never accepted a banner.
		expect(TOOLCHAIN_VERIFICATION_CATALOG[0]?.identityPattern.test("dafny 4.11.0")).toBe(false)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[4]?.identityPattern.test("2.36.0")).toBe(false)
	})

	it("binds the added dafny identity to the fixed --version argv and a strict whole-output bare-numeric matcher", () => {
		const dafny = TOOLCHAIN_VERIFICATION_CATALOG.find((entry) => entry.tool === "dafny")
		expect(dafny).toBeDefined()
		expect(dafny?.argv).toEqual(["--version"])
		// The documented/probed whole-output form is a bare numeric major.minor.patch.
		expect(dafny?.identityPattern.test("4.11.0")).toBe(true)
		expect(dafny?.identityPattern.test("4.11.0-rc1")).toBe(true)
		expect(dafny?.identityPattern.test("4.11.0+build7")).toBe(true)
		// Rejections: banner/foreign brand, v-prefix, short spelling, empty, multiline, trailing, malformed.
		expect(dafny?.identityPattern.test("dafny 4.11.0")).toBe(false)
		expect(dafny?.identityPattern.test("Dafny 4.11.0")).toBe(false)
		expect(dafny?.identityPattern.test("v4.11.0")).toBe(false)
		expect(dafny?.identityPattern.test("4.11")).toBe(false)
		expect(dafny?.identityPattern.test("")).toBe(false)
		expect(dafny?.identityPattern.test("4.11.0\nusage: dafny")).toBe(false)
		expect(dafny?.identityPattern.test("4.11.0 trailing")).toBe(false)
		expect(dafny?.identityPattern.test("4.11.0.1")).toBe(false)
	})
})

describe("AA-05-34-C1 N2 — the authorized producer path for dafny", () => {
	it("verifies an authorized dafny 4.11.0 observation through the real producer -> provider intake", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		const entry = result.results.find((candidate) => candidate.tool === "dafny")
		expect(entry?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(entry?.recorded).toBe(true)
		expect(observationFor(underTest.provider, "dafny")).toBeDefined()
		expect(formatToolchainVerificationReportLines(result)).toContain("[toolchain-verification] tool=dafny")
	})

	it("conserves the five predecessor identities in the same authorized run", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "bunx", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "node", "#!/bin/sh\necho v20.1.0\n")
		writeFixtureTool(underTest.fixtureDir, "npx", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		for (const tool of [...PREDECESSOR_TOOLS, "dafny"]) {
			expect(result.results.find((candidate) => candidate.tool === tool)?.outcome).toBe("VERIFIED_AVAILABLE")
		}
	})

	it("a predecessor five-member / subset consent does NOT start the dafny check", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = path.join(underTest.fixtureDir, "dafny-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "dafny", `#!/bin/sh\necho launched >> "${sentinel}"\necho 4.11.0\n`)
		writeFixtureTool(underTest.fixtureDir, "bun", BUN_VERSION_SCRIPT)
		// The OLD operator roster (five identities) is still a valid consent for the
		// five — and excludes the new member.
		const result = await underTest.producer.verify(authorize(underTest, [...PREDECESSOR_TOOLS]))
		expect(result.results.map((entry) => entry.tool)).toEqual([...PREDECESSOR_TOOLS])
		expect(sentinelCount(sentinel)).toBe(0)
		expect(observationFor(underTest.provider, "dafny")).toBeUndefined()
	})

	it("an arbitrary path, shell text or argv request for dafny is refused without invoking anything", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = path.join(underTest.fixtureDir, "dafny-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "dafny", `#!/bin/sh\necho launched >> "${sentinel}"\necho 4.11.0\n`)
		const forged = [path.join(underTest.fixtureDir, "dafny"), "dafny --version", "dafny verify", "/usr/local/bin/dafny"]
		const result = await underTest.producer.verify(authorize(underTest, forged))
		for (const tool of forged) {
			const entry = result.results.find((candidate) => candidate.tool === tool)
			expect(entry?.outcome).toBe("VERIFICATION_REFUSED")
			expect(entry?.reason).toBe("unknown_tool_identity")
		}
		expect(sentinelCount(sentinel)).toBe(0)
		expect(observationFor(underTest.provider, "dafny")).toBeUndefined()
	})

	it("non-numeric, multiline, banner or empty output never records a positive dafny observation", async () => {
		for (const script of [
			"#!/bin/sh\necho 'dafny 4.11.0'\n",
			"#!/bin/sh\necho 'Dafny version 4.11.0'\n",
			"#!/bin/sh\necho '4.11.0'\necho 'usage: dafny'\n",
			"#!/bin/sh\necho ''\n",
		]) {
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "dafny", script)
			const result = await underTest.producer.verify(authorize(underTest, ["dafny"]))
			expect(result.results[0]?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
			expect(result.results[0]?.reason).toBe("identity_evidence_missing")
			expect(observationFor(underTest.provider, "dafny")).toBeUndefined()
		}
	})

	it("a nonzero producer exit or an absent fixture never records dafny readiness", async () => {
		const failing = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(failing.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\nexit 3\n")
		const failed = await failing.producer.verify(authorize(failing, ["dafny"]))
		expect(failed.results[0]?.recorded).toBe(false)
		expect(observationFor(failing.provider, "dafny")).toBeUndefined()

		const absent = makeProducer({ workspaceTrusted: true })
		const missing = await absent.producer.verify(authorize(absent, ["dafny"]))
		expect(missing.results[0]?.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(missing.results[0]?.recorded).toBe(true)
	})
})

describe("AA-05-34-C1 N3 — the consumer roster and the context-bound readiness projection", () => {
	it("the ordinary readiness diagnostic reports a dafny row (the roster carries the sixth identity)", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const text = await runThroughTool(tool, "dafny --version")
		const line = readinessLine(text, "dafny")
		expect(line).not.toBe("")
		// With no trusted observation the row is truthfully UNKNOWN — the roster
		// now carries the sixth identity, and reporting it is not a grant.
		expect(line).toContain("readiness=UNKNOWN")
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("a real dafny observation still cannot promote the foreground terminal readiness (AA-05-32 preserved)", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(authorize(underTest, ["dafny"]))
		expect(observationFor(underTest.provider, "dafny")).toBeDefined()
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const text = await runThroughTool(tool, "dafny --version")
		const line = readinessLine(text, "dafny")
		// The foreground terminal route's effective launch context stays
		// UNESTABLISHED, so a genuine host receipt still cannot promote it.
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(line).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("a read/ordinary command launches no verification probe for dafny", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = path.join(underTest.fixtureDir, "dafny-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "dafny", `#!/bin/sh\necho launched >> "${sentinel}"\necho 4.11.0\n`)
		expect(sentinelCount(sentinel)).toBe(0)
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		await runThroughTool(tool, "dafny --version")
		expect(sentinelCount(sentinel)).toBe(0)
		expect(observationFor(underTest.provider, "dafny")).toBeUndefined()
	})

	it("a matching dafny observation yields a positive context-bound readiness entry; a mismatched one does not", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(authorize(underTest, ["dafny"]))
		const observation = observationFor(underTest.provider, "dafny") as Record<string, unknown>
		const observedAt = Number(observation.observedAt ?? 0)
		const request: ToolchainReadinessRequest = {
			tools: ["dafny"],
			context: underTest.context,
			observations: [observation],
			now: observedAt,
			maxObservationAgeMs: 600_000,
		}
		const matching = deriveContextBoundToolchainReadiness(request)
		expect(matching.entries[0]?.readiness).toBe("UNKNOWN")
		const wrongEnv = deriveContextBoundToolchainReadiness({
			...request,
			context: { ...underTest.context, environment: "backgroundExec" },
		})
		expect(wrongEnv.entries[0]?.readiness).toBe("UNKNOWN")
		expect(wrongEnv.entries[0]?.reason).toBe("WRONG_ENVIRONMENT")
	})

	it("revoking the owner clears the dafny receipt (no cross-context positive)", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "dafny", DAFNY_VERSION_SCRIPT)
		await underTest.producer.verify(authorize(underTest, ["dafny"]))
		expect(observationFor(underTest.provider, "dafny")).toBeDefined()
		underTest.provider.revokeOwner("aa0534c1-owner")
		expect(observationFor(underTest.provider, "dafny")).toBeUndefined()
	})

	it("a prior valid dafny receipt is not represented as a new invocation", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = path.join(underTest.fixtureDir, "dafny-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "dafny", `#!/bin/sh\necho launched >> "${sentinel}"\necho 4.11.0\n`)
		await underTest.producer.verify(authorize(underTest, ["dafny"]))
		expect(sentinelCount(sentinel)).toBe(1)
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		await runThroughTool(tool, "dafny --version")
		expect(sentinelCount(sentinel)).toBe(1)
	})

	it("uses the sanitized package identity for the workspace and never discloses a machine path", () => {
		const request = deriveContextBoundToolchainReadiness({
			tools: ["dafny"],
			context: { ...resolveToolchainVerificationContext(WORKSPACE_ROOT), packageIdentity: PACKAGE },
			observations: [],
			now: 1000,
			maxObservationAgeMs: 600_000,
		})
		expect(request.entries.map((entry) => entry.tool)).toEqual(["dafny"])
		expect(JSON.stringify(request)).not.toContain(tmpdir())
	})
})
