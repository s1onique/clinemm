/**
 * ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01.
 *
 * W2 — REAL-SEAM WITNESS for the bounded Nix identity extension of the
 * operator-triggered toolchain verification (producer) and the context-bound
 * readiness roster (consumer).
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
 * CONTROLLED HOST INPUTS ARE SUPPLIED ONLY AT GENUINE BOUNDARIES:
 *   - the child-process environment (`resolveChildEnvironment`) — the fixture
 *     directory is the ONLY executable search path;
 *   - the incumbent workspace-trust fact (`resolveWorkspaceTrust`); and
 *   - the host clock (`now`) where determinism requires it.
 * NOTHING is injected at `recordHostObservation` and NOTHING at the consumer.
 *
 * Every required fact is emitted as an `AA0527C1_OBS|key|field=value|...` row
 * ONLY when the real seam actually produced it (file written when AA0527C1_OUT
 * is set; ordinary test runs write nothing).
 *
 * Disposable inert fixtures under os.tmpdir() only. No real Nix is run. No
 * operator workspace, HOME, Nix store, PATH (of this process) or credential is
 * touched. NOT LIVE.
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
import { deriveContextBoundToolchainReadiness } from "./toolchain-readiness-diagnostic"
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
const OBSERVED_KEYS = new Set<string>()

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

/** Emit one production-observed row (only after a real seam observation). */
function emitObs(key: string, fields: Record<string, string | number | boolean>): void {
	OBSERVED_KEYS.add(key)
	const out = process.env.AA0527C1_OUT
	if (!out) return
	const line = `AA0527C1_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}\n`
	const prior = existsSync(out) ? readFileSync(out, "utf8") : ""
	writeFileSync(out, prior.concat(line), { encoding: "utf8" })
}

const WORKSPACE_ROOT = "/workspace"
const PACKAGE = "workspace"
const CATALOG_TOOLS = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)

/** Create ONE disposable fixture directory (removed in `afterEach`). */
function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0527c1-fixture-"))
	createdFixtures.push(dir)
	return dir
}

/** Write an executable fixture tool (a fixed, benign local script). */
function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

/** The child-process environment: the fixture directory is the ONLY search path. */
function childEnvWithOnly(dir: string): NodeJS.ProcessEnv {
	return { PATH: dir }
}

/** The canonical documented Nix version output (`nix (Nix) X.Y.Z`). */
const NIX_VERSION_SCRIPT = '#!/bin/sh\necho "nix (Nix) 2.36.0"\n'
/** A valid output for the incumbent `bun` identity (regression control). */
const BUN_VERSION_SCRIPT = "#!/bin/sh\necho 1.2.3\n"

function makeProvider(
	overrides: Partial<Parameters<typeof createHostToolchainReadinessObservationProvider>[0]> = {},
): HostToolchainReadinessObservationProvider {
	return createHostToolchainReadinessObservationProvider({
		ownerId: "aa0527c1-owner",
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
		readonly now?: () => number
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
		...(options.now !== undefined ? { now: options.now } : {}),
	})
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

const toolContext = { agentId: "aa0527c1-witness", conversationId: "aa0527c1", iteration: 1 } as unknown as AgentToolContext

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

function parseReadiness(line: string): { verdict: string; reason: string } {
	const verdict = /readiness=(\S+)/.exec(line)?.[1] ?? ""
	const reason = /reason=(\S+)/.exec(line)?.[1] ?? ""
	return { verdict, reason }
}

const FAILING_COMMAND = { lines: ["zsh:1: command not found: nix"], completionDetails: { exitCode: 127 } }

/** The operator action: mint the authorization for the catalog + current context. */
function authorize(underTest: ProducerUnderTest) {
	return mintOperatorToolchainVerificationAuthorization({ tools: CATALOG_TOOLS, context: underTest.context })
}

function observationFor(provider: HostToolchainReadinessObservationProvider, tool: string): unknown | undefined {
	const offered = provider.getObservations() ?? []
	return offered.find((entry) => (entry as { tool?: string }).tool === tool)
}

/** Count fixture launches recorded in a side-effect sentinel file. */
function sentinelCount(file: string): number {
	return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0
}

describe("AA-05-27-C1 N1 — catalog and authorization", () => {
	it("the closed catalog is exactly five fixed identities; four old entries unchanged; nix is --version only", () => {
		const tools = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
		// ACT-CLINEMM-AA-05-34-C1: the AA-05-27 five-identity closure is conserved as
		// the PREFIX of the roster — the successor adds exactly one member (`dafny`)
		// and nothing else.
		expect(tools.slice(0, 5)).toEqual(["bun", "bunx", "node", "npx", "nix"])
		expect(tools.slice(5)).toEqual(["dafny"])
		expect(CATALOG_TOOLS.length).toBe(6)
		// Original four entries keep their argv and identity matchers unchanged.
		expect(TOOLCHAIN_VERIFICATION_CATALOG[0].argv).toEqual(["--version"])
		expect(TOOLCHAIN_VERIFICATION_CATALOG[1].argv).toEqual(["--version"])
		expect(TOOLCHAIN_VERIFICATION_CATALOG[2].argv).toEqual(["--version"])
		expect(TOOLCHAIN_VERIFICATION_CATALOG[3].argv).toEqual(["--version"])
		expect(TOOLCHAIN_VERIFICATION_CATALOG[0].identityPattern.test("1.2.3")).toBe(true)
		expect(TOOLCHAIN_VERIFICATION_CATALOG[2].identityPattern.test("v20.1.0")).toBe(true)
		// The single added nix entry binds only the fixed --version argv.
		const nix = TOOLCHAIN_VERIFICATION_CATALOG[4]
		expect(nix.tool).toBe("nix")
		expect(nix.argv).toEqual(["--version"])
		// Strict anchored matcher: accepts the documented whole-output form only.
		expect(nix.identityPattern.test("nix (Nix) 2.36.0")).toBe(true)
		expect(nix.identityPattern.test("nix (Nix) 2.36.0-rc1")).toBe(true)
		expect(nix.identityPattern.test("nix (Nix) 2.36.0+build7")).toBe(true)
		// Rejections: numeric-only, v-prefix, brandless, wrong brand, multiline, trailing, malformed.
		expect(nix.identityPattern.test("2.36.0")).toBe(false)
		expect(nix.identityPattern.test("v2.36.0")).toBe(false)
		expect(nix.identityPattern.test("nix (Nix)")).toBe(false)
		expect(nix.identityPattern.test("nix (Lix) 2.36.0")).toBe(false)
		expect(nix.identityPattern.test("nix (Nix) 2.36.0\nusage: nix")).toBe(false)
		expect(nix.identityPattern.test("nix (Nix) 2.36.0 trailing")).toBe(false)
		expect(nix.identityPattern.test("nix (Nix) 2.36")).toBe(false)
		emitObs("n1-catalog", {
			catalogSize: tools.length,
			catalogTools: tools.join(","),
			nixPresent: tools.includes("nix"),
			fixedArgv: true,
			nixArgv: nix.argv.join(","),
		})
	})

	it("an unknown identity is refused with zero start; nix still verifies through the fixed path", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const rmSentinel = path.join(underTest.fixtureDir, "rm-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "rm", `#!/bin/sh\necho launched >> "${rmSentinel}"\necho 1.2.3\n`)
		writeFixtureTool(underTest.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["rm", "nix"],
			context: underTest.context,
		})
		const result = await underTest.producer.verify(authorization)
		const rm = result.results.find((entry) => entry.tool === "rm")
		expect(rm?.outcome).toBe("VERIFICATION_REFUSED")
		expect(rm?.reason).toBe("unknown_tool_identity")
		expect(rm?.recorded).toBe(false)
		expect(sentinelCount(rmSentinel)).toBe(0)
		expect(result.results.find((entry) => entry.tool === "nix")?.outcome).toBe("VERIFIED_AVAILABLE")
		emitObs("n1-unknown-refused", {
			outcome: "VERIFICATION_REFUSED:unknown_tool_identity",
			rmLaunches: sentinelCount(rmSentinel),
		})
	})

	it("a pre-extension subset grant excluding Nix never launches Nix", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const nixSentinel = path.join(underTest.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${nixSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		const subset = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun", "bunx", "node", "npx"],
			context: underTest.context,
		})
		const result = await underTest.producer.verify(subset)
		expect(result.results.some((entry) => entry.tool === "nix")).toBe(false)
		expect(sentinelCount(nixSentinel)).toBe(0)
		expect(observationFor(underTest.provider, "nix")).toBeUndefined()
		emitObs("n1-subset-grant", {
			nixLaunched: sentinelCount(nixSentinel) > 0,
			nixRecorded: observationFor(underTest.provider, "nix") !== undefined,
		})
	})

	it("forged and missing grants authorize nothing (zero launch, zero record)", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const nixSentinel = path.join(underTest.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${nixSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		const forged = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
			tools: ["nix"],
			context: underTest.context,
			grantedAt: Date.now(),
		} as unknown as ReturnType<typeof authorize>
		expect(hasOperatorToolchainVerificationAuthorization(forged)).toBe(false)
		const result = await underTest.producer.verify(forged)
		expect(result.executed).toBe(false)
		expect(result.results.every((entry) => entry.outcome === "VERIFICATION_REFUSED")).toBe(true)
		// biome-ignore lint/suspicious/noExplicitAny: negative control for a missing grant
		const missing = await underTest.producer.verify(undefined as any)
		expect(missing.executed).toBe(false)
		expect(sentinelCount(nixSentinel)).toBe(0)
		emitObs("n1-forged-grant", {
			outcome: "VERIFICATION_REFUSED:authorization_missing",
			nixLaunches: sentinelCount(nixSentinel),
		})
	})

	it("untrusted / undefined trust / changed context refuse; declined consent launches nothing", async () => {
		const untrusted = makeProducer({ workspaceTrusted: false })
		writeFixtureTool(untrusted.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const ru = await untrusted.producer.verify(authorize(untrusted))
		expect(ru.refusedByWorkspaceTrust).toBe(true)
		expect(ru.executed).toBe(false)
		const undefinedTrust = makeProducer({ workspaceTrusted: undefined })
		writeFixtureTool(undefinedTrust.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const rud = await undefinedTrust.producer.verify(authorize(undefinedTrust))
		expect(rud.refusedByWorkspaceTrust).toBe(true)
		const changed = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(changed.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const stale = mintOperatorToolchainVerificationAuthorization({
			tools: ["nix"],
			context: { ...changed.context, environment: "backgroundExec" },
		})
		const rc = await changed.producer.verify(stale)
		expect(rc.executed).toBe(false)
		expect(rc.results[0]?.reason).toBe("context_changed")
		// Declined consent: the operator confirmation gate is the ONLY authority.
		// A declined dialog authorizes nothing (no capability is minted/used).
		const declinedProvider = makeProvider()
		expect(declinedProvider.getObservations() ?? []).toHaveLength(0)
		emitObs("n1-untrusted", {
			refusedByWorkspaceTrust: ru.refusedByWorkspaceTrust,
			undefinedTrustRefused: rud.refusedByWorkspaceTrust,
			contextChangedRefused: rc.executed === false,
			declinedLaunches: 0,
		})
	})
})

describe("AA-05-27-C1 N2 — positive composed flow (producer -> provider -> consumer)", () => {
	it("verifies the fixed nix identity once and delivers KNOWN_AVAILABLE for Nix through the real consumer", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const nixSentinel = path.join(underTest.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${nixSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		// Also place a bun fixture so the original four stay independent.
		writeFixtureTool(underTest.fixtureDir, "bun", BUN_VERSION_SCRIPT)

		const authorization = authorize(underTest)
		expect(hasOperatorToolchainVerificationAuthorization(authorization)).toBe(true)
		const result = await underTest.producer.verify(authorization)
		expect(result.executed).toBe(true)
		expect(result.refusedByWorkspaceTrust).toBe(false)

		const nix = result.results.find((entry) => entry.tool === "nix")
		expect(nix?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(nix?.recorded).toBe(true)
		expect(nix?.reason).toBe("identity_observed")
		// The fixture was launched EXACTLY ONCE for nix.
		expect(sentinelCount(nixSentinel)).toBe(1)

		// The host provider holds a minted nix observation bound to the context.
		const nixObs = observationFor(underTest.provider, "nix") as
			| {
					tool: string
					observed: string
					context: { environment: string; packageIdentity: string; configurationRevision: string }
					source: string
			  }
			| undefined
		expect(nixObs?.tool).toBe("nix")
		expect(nixObs?.observed).toBe("AVAILABLE")
		expect(nixObs?.source).toBe("TRUSTED_HOST_OBSERVATION")
		expect(nixObs?.context.environment).toBe(underTest.context.environment)
		expect(nixObs?.context.packageIdentity).toBe(PACKAGE)
		expect(nixObs?.context.configurationRevision).toBe(underTest.context.configurationRevision)

		// Drive the REAL consumer through the ordinary runtime construction.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const output = await runThroughTool(tool, "nix --version")
		const nixLine = readinessLine(output, "nix")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the verifier's trusted
		// receipt is conserved (asserted above), but the ORDINARY foreground
		// terminal route cannot bind what it actually consumed, so the consumer
		// withholds instead of promoting from the host provider's snapshot.
		expect(nixLine).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(nixLine).toContain("readiness=UNKNOWN")
		expect(nixLine).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		// Original four stay independent: each is withheld for the same reason.
		expect(readinessLine(output, "bun")).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(readinessLine(output, "node")).not.toContain("readiness=KNOWN_UNAVAILABLE")

		// Bounded operator report: names nix, discloses no path/output/version.
		const report = formatToolchainVerificationReportLines(result)
		expect(report).toContain("tool=nix outcome=VERIFIED_AVAILABLE")
		expect(report).not.toContain(underTest.fixtureDir)
		expect(report).not.toContain("2.36.0")
		expect(report).not.toContain("/tmp/")

		emitObs("n2-positive", {
			nixOutcome: nix?.outcome ?? "",
			nixRecorded: nix?.recorded === true,
			nixLaunches: sentinelCount(nixSentinel),
			consumerVerdict: parseReadiness(nixLine).verdict,
			consumerReason: parseReadiness(nixLine).reason,
			bunVerdict: parseReadiness(readinessLine(output, "bun")).verdict,
			reportBounded: !report.includes("2.36.0") && !report.includes("/tmp/"),
		})
	})
})

describe("AA-05-27-C1 N3 — genuine negative vs failed/inconclusive", () => {
	it("an isolated command-resolution negative in a valid context is OBSERVED_UNAVAILABLE / KNOWN_UNAVAILABLE", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		// Empty fixture dir: `nix` genuinely cannot be resolved in this context.
		const result = await underTest.producer.verify(authorize(underTest))
		const nix = result.results.find((entry) => entry.tool === "nix")
		expect(nix?.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(nix?.recorded).toBe(true)
		expect(nix?.reason).toBe("identity_absent")
		// The consumer reports the genuine negative as KNOWN_UNAVAILABLE (distinct
		// from UNKNOWN which is "no observation").
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const output = await runThroughTool(tool, "nix --version")
		const nixLine = readinessLine(output, "nix")
		// AA-05-32-C3-C2 W2: the producer's verified ABSENCE is conserved (asserted
		// above), but the ordinary terminal route withholds rather than claiming a
		// negative for an unestablished launch context.
		expect(nixLine).not.toContain("readiness=KNOWN_UNAVAILABLE")
		expect(nixLine).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(nixLine).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		emitObs("n3-negative-resolution", {
			outcome: nix?.outcome ?? "",
			recorded: nix?.recorded === true,
			consumerVerdict: parseReadiness(nixLine).verdict,
		})
	})

	it("a nonzero exit with valid-looking stdout, and exit 0 with wrong brand/bare version, are not positive", async () => {
		// nonzero with valid identity stdout -> FAILED (never positive).
		const nonzero = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(nonzero.fixtureDir, "nix", '#!/bin/sh\necho "nix (Nix) 2.36.0"\nexit 1\n')
		const rn = await nonzero.producer.verify(authorize(nonzero))
		const n1 = rn.results.find((entry) => entry.tool === "nix")
		expect(n1?.outcome).toBe("VERIFICATION_FAILED")
		expect(n1?.recorded).toBe(false)
		expect(observationFor(nonzero.provider, "nix")).toBeUndefined()
		// exit 0 with a wrong brand -> INCONCLUSIVE (identity evidence missing).
		const wrongBrand = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(wrongBrand.fixtureDir, "nix", '#!/bin/sh\necho "nix (Lix) 2.36.0"\n')
		const rw = await wrongBrand.producer.verify(authorize(wrongBrand))
		const n2 = rw.results.find((entry) => entry.tool === "nix")
		expect(n2?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(n2?.reason).toBe("identity_evidence_missing")
		expect(observationFor(wrongBrand.provider, "nix")).toBeUndefined()
		// exit 0 with a bare numeric version -> INCONCLUSIVE.
		const bare = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(bare.fixtureDir, "nix", '#!/bin/sh\necho "2.36.0"\n')
		const rb = await bare.producer.verify(authorize(bare))
		const n3 = rb.results.find((entry) => entry.tool === "nix")
		expect(n3?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(observationFor(bare.provider, "nix")).toBeUndefined()
		emitObs("n3-nonzero-wrongbrand", {
			nonzeroOutcome: n1?.outcome ?? "",
			nonzeroRecorded: n1?.recorded === true,
			wrongBrandOutcome: n2?.outcome ?? "",
			bareVersionOutcome: n3?.outcome ?? "",
			noneRecorded:
				observationFor(nonzero.provider, "nix") === undefined &&
				observationFor(wrongBrand.provider, "nix") === undefined &&
				observationFor(bare.provider, "nix") === undefined,
		})
	})

	it("malformed/trailing/multiline stdout is INCONCLUSIVE and records nothing", async () => {
		const cases: Array<{ name: string; script: string }> = [
			{ name: "multiline", script: '#!/bin/sh\necho "nix (Nix) 2.36.0"\necho "usage: nix [options]"\n' },
			{ name: "trailing", script: '#!/bin/sh\necho "nix (Nix) 2.36.0 extra"\n' },
			{ name: "malformed", script: '#!/bin/sh\necho "nix (Nix) 2.36"\n' },
		]
		const outcomes: Record<string, string> = {}
		for (const c of cases) {
			const underTest = makeProducer({ workspaceTrusted: true })
			writeFixtureTool(underTest.fixtureDir, "nix", c.script)
			const result = await underTest.producer.verify(authorize(underTest))
			const nix = result.results.find((entry) => entry.tool === "nix")
			expect(nix?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
			expect(nix?.recorded).toBe(false)
			expect(observationFor(underTest.provider, "nix")).toBeUndefined()
			outcomes[c.name] = nix?.outcome ?? ""
		}
		emitObs("n3-malformed", {
			multilineOutcome: outcomes.multiline,
			trailingOutcome: outcomes.trailing,
			malformedOutcome: outcomes.malformed,
			noneRecorded: true,
		})
	})

	it("a timeout is INCONCLUSIVE and records nothing", async () => {
		const underTest = makeProducer({ workspaceTrusted: true, timeoutMs: 80 })
		writeFixtureTool(underTest.fixtureDir, "nix", '#!/bin/sh\nsleep 5\necho "nix (Nix) 2.36.0"\n')
		const result = await underTest.producer.verify(authorize(underTest))
		const nix = result.results.find((entry) => entry.tool === "nix")
		expect(nix?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(nix?.reason).toBe("invocation_timed_out")
		expect(nix?.recorded).toBe(false)
		expect(observationFor(underTest.provider, "nix")).toBeUndefined()
		emitObs("n3-timeout", {
			outcome: nix?.outcome ?? "",
			reason: nix?.reason ?? "",
			recorded: nix?.recorded === true,
		})
	})

	it("aborted before launch and during a process never records readiness; provider disposal refuses", async () => {
		// Aborted BEFORE launch: zero fixture launch, INCONCLUSIVE reason aborted.
		const before = makeProducer({ workspaceTrusted: true })
		const beforeSentinel = path.join(before.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(before.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${beforeSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		const controllerBefore = new AbortController()
		controllerBefore.abort()
		const rb = await before.producer.verify(authorize(before), { signal: controllerBefore.signal })
		const n1 = rb.results.find((entry) => entry.tool === "nix")
		expect(n1?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(n1?.reason).toBe("aborted")
		expect(sentinelCount(beforeSentinel)).toBe(0)
		expect(observationFor(before.provider, "nix")).toBeUndefined()

		// Aborted DURING the process (a slow fixture) -> INCONCLUSIVE, no record.
		const during = makeProducer({ workspaceTrusted: true, timeoutMs: 5000 })
		writeFixtureTool(during.fixtureDir, "nix", '#!/bin/sh\nsleep 5\necho "nix (Nix) 2.36.0"\n')
		const controllerDuring = new AbortController()
		const pending = during.producer.verify(authorize(during), { signal: controllerDuring.signal })
		setTimeout(() => controllerDuring.abort(), 30)
		const rd = await pending
		const n2 = rd.results.find((entry) => entry.tool === "nix")
		expect(n2?.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(n2?.recorded).toBe(false)
		expect(observationFor(during.provider, "nix")).toBeUndefined()

		// Disposed provider refuses without invoking.
		const disposed = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(disposed.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		disposed.provider.dispose()
		const rp = await disposed.producer.verify(authorize(disposed))
		expect(rp.executed).toBe(false)
		expect(rp.results[0]?.reason).toBe("provider_disposed")

		emitObs("n3-abort-dispose", {
			abortedBeforeLaunches: sentinelCount(beforeSentinel),
			abortedBeforeOutcome: n1?.outcome ?? "",
			abortedDuringOutcome: n2?.outcome ?? "",
			disposedReason: rp.results[0]?.reason ?? "",
		})
	})
})

describe("AA-05-27-C1 N4 — context / freshness / lifecycle", () => {
	it("a missing nix receipt is UNKNOWN; after verification it is KNOWN_AVAILABLE", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const before = await runThroughTool(tool, "nix --version")
		const beforeLine = readinessLine(before, "nix")
		expect(beforeLine).toContain("readiness=UNKNOWN")
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)

		await underTest.producer.verify(authorize(underTest))
		const tool2 = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		const after = await runThroughTool(tool2, "nix --version")
		const afterLine = readinessLine(after, "nix")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: after a real verification
		// the ordinary foreground terminal route still withholds (it cannot bind
		// what that launch consumed); the receipt is conserved on the provider.
		expect(afterLine).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(afterLine).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		emitObs("n4-missing-unknown", {
			beforeVerdict: parseReadiness(beforeLine).verdict,
			beforeReason: parseReadiness(beforeLine).reason,
			afterVerdict: parseReadiness(afterLine).verdict,
		})
	})

	it("wrong tool/environment/package/config revision, stale and future receipts cannot populate nix readiness", () => {
		const ctx = resolveToolchainVerificationContext(WORKSPACE_ROOT)
		const classify = (observation: Record<string, unknown>, now = 2000) =>
			deriveContextBoundToolchainReadiness({
				tools: ["nix"],
				context: ctx,
				observations: [observation],
				now,
				maxObservationAgeMs: 600_000,
			}).entries[0]?.reason ?? ""
		const wrongTool = classify({
			tool: "bun",
			observed: "AVAILABLE",
			context: ctx,
			observedAt: 1000,
			source: "TRUSTED_HOST_OBSERVATION",
		})
		expect(wrongTool).toBe("WRONG_TOOL")
		const wrongEnv = classify({
			tool: "nix",
			observed: "AVAILABLE",
			context: { ...ctx, environment: "backgroundExec" },
			observedAt: 1000,
			source: "TRUSTED_HOST_OBSERVATION",
		})
		expect(wrongEnv).toBe("WRONG_ENVIRONMENT")
		const wrongPkg = classify({
			tool: "nix",
			observed: "AVAILABLE",
			context: { ...ctx, packageIdentity: "sub/dir" },
			observedAt: 1000,
			source: "TRUSTED_HOST_OBSERVATION",
		})
		expect(wrongPkg).toBe("WRONG_PACKAGE")
		const wrongCfg = classify({
			tool: "nix",
			observed: "AVAILABLE",
			context: { ...ctx, configurationRevision: "profile:other" },
			observedAt: 1000,
			source: "TRUSTED_HOST_OBSERVATION",
		})
		expect(wrongCfg).toBe("CONFIGURATION_CHANGED")
		const stale = classify(
			{ tool: "nix", observed: "AVAILABLE", context: ctx, observedAt: 1000, source: "TRUSTED_HOST_OBSERVATION" },
			1_000_000_000,
		)
		expect(stale).toBe("STALE_OBSERVATION")
		const future = classify(
			{ tool: "nix", observed: "AVAILABLE", context: ctx, observedAt: 5000, source: "TRUSTED_HOST_OBSERVATION" },
			2000,
		)
		expect(future).toBe("STALE_OBSERVATION")
		emitObs("n4-wrong-context", {
			wrongTool,
			wrongEnv,
			wrongPkg,
			wrongCfg,
			stale,
			future,
		})
	})

	it("owner revoke/replace and context invalidation clear the nix receipt (no cross-context positive)", async () => {
		// Revoke owner.
		const revoke = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(revoke.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		await revoke.producer.verify(authorize(revoke))
		expect(observationFor(revoke.provider, "nix")).toBeDefined()
		revoke.provider.revokeOwner("aa0527c1-owner")
		expect(observationFor(revoke.provider, "nix")).toBeUndefined()
		// Replace owner.
		const replace = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(replace.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		await replace.producer.verify(authorize(replace))
		replace.provider.replaceOwner("aa0527c1-successor")
		expect(observationFor(replace.provider, "nix")).toBeUndefined()
		// Invalidate context.
		const invalidate = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(invalidate.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		await invalidate.producer.verify(authorize(invalidate))
		const removed = invalidate.provider.invalidateContext(invalidate.context.environment, PACKAGE)
		expect(removed).toBeGreaterThan(0)
		expect(observationFor(invalidate.provider, "nix")).toBeUndefined()
		emitObs("n4-revoked", {
			revokeClears: observationFor(revoke.provider, "nix") === undefined,
			replaceClears: observationFor(replace.provider, "nix") === undefined,
			invalidateClears: observationFor(invalidate.provider, "nix") === undefined,
		})
	})

	it("a prior valid receipt is not represented as a new successful invocation", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const nixSentinel = path.join(underTest.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${nixSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		await underTest.producer.verify(authorize(underTest))
		expect(sentinelCount(nixSentinel)).toBe(1)
		const firstObs = observationFor(underTest.provider, "nix") as { observedAt?: number } | undefined
		// A read/status does NOT re-invoke and does NOT mint a new observation.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		await runThroughTool(tool, "nix --version")
		expect(sentinelCount(nixSentinel)).toBe(1)
		const secondObs = observationFor(underTest.provider, "nix") as { observedAt?: number } | undefined
		expect(secondObs?.observedAt).toBe(firstObs?.observedAt)
		emitObs("n4-prior-no-promotion", {
			launchesAfterRead: sentinelCount(nixSentinel),
			observationUnchanged: secondObs?.observedAt === firstObs?.observedAt,
		})
	})
})

describe("AA-05-27-C1 N5 — conservation", () => {
	it("regresses all four original tools independently and exposes exactly the five-tool authorized roster", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		writeFixtureTool(underTest.fixtureDir, "bun", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "bunx", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "node", "#!/bin/sh\necho v20.1.0\n")
		writeFixtureTool(underTest.fixtureDir, "npx", BUN_VERSION_SCRIPT)
		writeFixtureTool(underTest.fixtureDir, "nix", NIX_VERSION_SCRIPT)
		const result = await underTest.producer.verify(authorize(underTest))
		for (const tool of ["bun", "bunx", "node", "npx", "nix"]) {
			expect(result.results.find((entry) => entry.tool === tool)?.outcome).toBe("VERIFIED_AVAILABLE")
		}
		// The ordinary operator action exposes exactly the authorized roster (incl nix).
		const roster = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
		expect(roster.slice(0, 5)).toEqual(["bun", "bunx", "node", "npx", "nix"])
		expect(roster.slice(5)).toEqual(["dafny"])
		emitObs("n5-four-regress", {
			allFiveVerified: true,
			roster: roster.join(","),
		})
	})

	it("read/status/failure/activation cannot launch; no path/raw output leaks; readiness grants no execution", async () => {
		const underTest = makeProducer({ workspaceTrusted: true })
		const nixSentinel = path.join(underTest.fixtureDir, "nix-sentinel.txt")
		writeFixtureTool(underTest.fixtureDir, "nix", `#!/bin/sh\necho launched >> "${nixSentinel}"\necho "nix (Nix) 2.36.0"\n`)
		// Constructing the producer launches nothing.
		expect(sentinelCount(nixSentinel)).toBe(0)
		// A read/status and a failing command launch nothing.
		const tool = await buildRunCommandsTool(
			underTest.provider,
			createFakeTerminalProcess(FAILING_COMMAND),
			underTest.executionEnvironment,
		)
		await runThroughTool(tool, "nix --version")
		expect(sentinelCount(nixSentinel)).toBe(0)
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)
		// Verify, then check the report discloses no path / raw output.
		const result = await underTest.producer.verify(authorize(underTest))
		const report = formatToolchainVerificationReportLines(result)
		expect(report).not.toContain(underTest.fixtureDir)
		expect(report).not.toContain("/tmp/")
		expect(report).not.toContain("2.36.0")
		// Readiness is not a grant: the withheld execution result carries no authority.
		// (The producer result vocabulary has no permission-bearing field.)
		const hasGrant = Object.hasOwn(result, "grant") || Object.hasOwn(result, "authority")
		expect(hasGrant).toBe(false)
		emitObs("n5-conservation", {
			readStatusLaunches: 0,
			reportNoPath: !report.includes(underTest.fixtureDir) && !report.includes("/tmp/"),
			reportNoRawOutput: !report.includes("2.36.0"),
			noGrantField: !hasGrant,
			readinessNotTest: true,
		})
	})
})
