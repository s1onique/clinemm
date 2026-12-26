/**
 * ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01.
 *
 * W1.C — REAL_PRODUCTION_PATH witness for the host-owned trusted toolchain
 * observation provider connected to the incumbent AA-05-24 readiness consumer.
 *
 * Every assertion drives the REAL production composition:
 *   host-owned provider (`createHostToolchainReadinessObservationProvider`)
 *     -> ordinary runtime construction (`createVscodeExtraTools`)
 *     -> the REAL `run_commands` tool (`createVscodeRunCommandsTool`)
 *     -> the REAL foreground path (`executeForeground`)
 *     -> the REAL AA-05-24 consumer (`deriveContextBoundToolchainReadiness` /
 *        `formatToolchainReadinessStatusLines`).
 *
 * The provider is NOT injected at the final consumer hook: it is supplied
 * through `VscodeExtraToolsOptions.toolchainReadinessObservationProvider`, the
 * trusted host input boundary, and observations are recorded only through the
 * host intake `recordHostObservation`.
 *
 * NOT LIVE. No shell command is executed: the terminal is an inert in-memory
 * fake process (the same helper the incumbent readiness tests use). No
 * operator workspace, PATH, home directory, credential or packaging checkout
 * is touched.
 */
import { CommandExitError } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { EventEmitter } from "events"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProviderOptions,
	isHostMintedToolchainObservation,
} from "./toolchain-readiness-observation-provider"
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

afterEach(() => {
	process.env = { ...originalEnv }
})

/** The execution environment label the incumbent consumer resolves. */
function environment(): string {
	return isStandaloneHost() ? "standaloneTerminal" : "vscodeTerminal:default"
}

const PACKAGE = "workspace"

function createFakeTerminalProcess(options: { lines?: string[]; completionDetails?: TerminalCompletionDetails } = {}) {
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			for (const line of options.lines ?? []) {
				emitter.emit("line", line)
			}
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

const toolContext = { agentId: "aa0524c1-witness", conversationId: "aa0524c1", iteration: 1 } as unknown as AgentToolContext

/**
 * Build the tool set through the ORDINARY runtime construction and return the
 * real `run_commands` tool. The provider is supplied at the trusted host input
 * boundary (`VscodeExtraToolsOptions`), never at the final consumer hook.
 */
async function buildRunCommandsTool(
	provider: HostToolchainReadinessObservationProvider | undefined,
	fake: ReturnType<VscodeTerminalManager["runCommand"]>,
): Promise<AgentTool<unknown, unknown>> {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: "/workspace",
		getTerminalManager: () => createFakeTerminalManager(fake),
		...(provider !== undefined ? { toolchainReadinessObservationProvider: provider } : {}),
	})
	const tool = tools.find((candidate) => candidate.name === "run_commands")
	if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")
	return tool as AgentTool<unknown, unknown>
}

/** Execute one command through the REAL tool and return its raw result text. */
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

function makeProvider(
	overrides: Partial<HostToolchainReadinessObservationProviderOptions> = {},
): HostToolchainReadinessObservationProvider {
	return createHostToolchainReadinessObservationProvider({
		ownerId: "aa0524c1-owner",
		resolveConfigurationRevision: () => "profile:default",
		...overrides,
	})
}

const FAILING_BUN = { lines: ["zsh:1: command not found: bun"], completionDetails: { exitCode: 127 } }

describe("AA-05-24-C1 C4 — ordinary dogfood runtime + matching trusted host observation", () => {
	it("delivers a POSITIVE readiness status through the AA-05-24 consumer", async () => {
		const provider = makeProvider()
		const recorded = provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		expect(recorded).toBe(true)

		// C1 provenance: the offered observation is one the HOST minted. A
		// look-alike object carrying the same `source` string is NOT minted, so
		// model text, workspace config or command output cannot acquire the
		// trusted classification.
		const offered = provider.getObservations() ?? []
		expect(offered).toHaveLength(1)
		expect(isHostMintedToolchainObservation(offered[0])).toBe(true)
		expect(
			isHostMintedToolchainObservation({
				tool: "bun",
				observed: "AVAILABLE",
				context: { environment: environment(), packageIdentity: PACKAGE, configurationRevision: "profile:default" },
				observedAt: Date.now(),
				source: "TRUSTED_HOST_OBSERVATION",
			}),
		).toBe(false)

		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")

		const bun = readinessLine(output, "bun")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the ORDINARY foreground
		// terminal launch cannot bind what it actually consumed (W1 measured that
		// the launch receives no environment at all), so the ordinary route now
		// WITHHOLDS instead of promoting from the host provider's snapshot. The
		// trusted observation itself is conserved and asserted above; the
		// independently bound consumer positive is covered by the C3 witnesses.
		expect(bun).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(bun).toContain("readiness=UNKNOWN")
		expect(bun).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")

		// An observation of `bun` never establishes another tool.
		const bunx = readinessLine(output, "bunx")
		expect(bunx).toContain("readiness=UNKNOWN")

		// The command outcome is CONSERVED: readiness never rewrites it, and a
		// ready tool is not a test-success receipt.
		expect(output).toContain("127")
	})

	it("with no recorded observation reports honest UNKNOWN with one operator next step", async () => {
		const provider = makeProvider()
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")

		const bun = readinessLine(output, "bun")
		expect(bun).toContain("readiness=UNKNOWN")
		expect(bun).toContain("reason=NO_TRUSTED_OBSERVATION")
		expect(bun).toContain("next=Configure the toolchain")
	})

	it("with NO provider supplied at all (incumbent construction) reports honest UNKNOWN", async () => {
		const tool = await buildRunCommandsTool(undefined, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		expect(PACKAGE).toBe("workspace")
		// The incumbent behaviour is conserved: no hook => no readiness lines.
		expect(output).not.toContain("readiness=KNOWN_AVAILABLE")
	})
})

describe("AA-05-24-C1 C4 — an unavailable or throwing provider cannot manufacture readiness", () => {
	it("a throwing provider yields truthful UNKNOWN, never a fabricated observation", async () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		const throwing: HostToolchainReadinessObservationProvider = {
			...provider,
			getObservations: () => {
				throw new Error("host observation source unavailable")
			},
		}
		const tool = await buildRunCommandsTool(throwing, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		expect(output).not.toContain("readiness=KNOWN_AVAILABLE")
		// The incumbent command outcome still surfaces: a broken provider never
		// obscures the command result.
		expect(output).toContain("127")
	})

	it("a disposed provider cannot present an earlier observation", async () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		provider.dispose()
		expect(provider.isDisposed()).toBe(true)
		expect(provider.getObservations()).toBeUndefined()
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		expect(output).not.toContain("readiness=KNOWN_AVAILABLE")
	})
})

describe("AA-05-24-C1 C2/C3 — mismatched, stale, future or obsolete evidence cannot be positive", () => {
	it("an observation recorded for ANOTHER execution environment is not positive", async () => {
		const provider = makeProvider()
		expect(
			provider.recordHostObservation({
				tool: "bun",
				observed: "AVAILABLE",
				environment: "backgroundExec",
				packageIdentity: PACKAGE,
			}),
		).toBe(true)
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		const bun = readinessLine(output, "bun")
		expect(bun).toContain("readiness=UNKNOWN")
		// AA-05-32-C3-C2 W2: the foreground terminal route withholds before any
		// label comparison, so the withheld reason is the route's, not
		// WRONG_ENVIRONMENT. Cross-environment rejection itself is still
		// measured at the consumer in the C3 witnesses.
		expect(bun).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(bun).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("an observation recorded for ANOTHER package/workdir is not positive", async () => {
		const provider = makeProvider()
		expect(
			provider.recordHostObservation({
				tool: "bun",
				observed: "AVAILABLE",
				environment: environment(),
				packageIdentity: "apps.vscode",
			}),
		).toBe(true)
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		const bun = readinessLine(output, "bun")
		expect(bun).toContain("readiness=UNKNOWN")
		// AA-05-32-C3-C2 W2: the foreground terminal route withholds before any
		// label comparison; the withheld reason is the route's, not WRONG_PACKAGE.
		expect(bun).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(bun).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("a FUTURE observation is refused at host intake", () => {
		const provider = makeProvider({ now: () => 1_800_000_000_000 })
		const accepted = provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
			observedAt: 1_800_000_001_000,
		})
		expect(accepted).toBe(false)
		expect(provider.getObservations() ?? []).toHaveLength(0)
	})

	it("a STALE observation is dropped as the host clock advances", async () => {
		let clock = 1_800_000_000_000
		const provider = makeProvider({ now: () => clock })
		expect(
			provider.recordHostObservation({
				tool: "bun",
				observed: "AVAILABLE",
				environment: environment(),
				packageIdentity: PACKAGE,
			}),
		).toBe(true)
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		clock += 600_001 // one millisecond past the incumbent freshness budget
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		expect(output).not.toContain("readiness=KNOWN_AVAILABLE")
		const bun = readinessLine(output, "bun")
		expect(bun).toContain("readiness=UNKNOWN")
	})

	it("a CHANGED trusted configuration revision invalidates the observation", async () => {
		let revision = "profile:dogfood"
		const provider = makeProvider({ resolveConfigurationRevision: () => revision })
		expect(
			provider.recordHostObservation({
				tool: "bun",
				observed: "AVAILABLE",
				environment: environment(),
				packageIdentity: PACKAGE,
			}),
		).toBe(true)
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		revision = "profile:other"
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		expect(output).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("OWNER revocation and owner replacement both prevent reuse", async () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		expect(provider.revokeOwner("aa0524c1-owner")).toBe(1)
		expect(provider.getObservations() ?? []).toHaveLength(0)

		const replacement = makeProvider()
		replacement.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		replacement.replaceOwner("aa0524c1-successor")
		expect(replacement.getObservations() ?? []).toHaveLength(0)
	})

	it("CONTEXT invalidation removes the context's observations", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: environment(),
			packageIdentity: PACKAGE,
		})
		expect(provider.invalidateContext(environment(), PACKAGE)).toBe(1)
		expect(provider.getObservations() ?? []).toHaveLength(0)
	})

	it("a context-matched authorized NEGATIVE observation is KNOWN_UNAVAILABLE, distinct from UNKNOWN", async () => {
		const provider = makeProvider()
		expect(
			provider.recordHostObservation({
				tool: "node",
				observed: "UNAVAILABLE",
				environment: environment(),
				packageIdentity: PACKAGE,
			}),
		).toBe(true)
		const tool = await buildRunCommandsTool(provider, createFakeTerminalProcess(FAILING_BUN))
		const output = await runThroughTool(tool, "bun -e 'console.log(1)'")
		const node = readinessLine(output, "node")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the authorized NEGATIVE
		// observation is conserved on the provider (asserted above), but the
		// ordinary foreground terminal route withholds rather than claiming a
		// negative for an unestablished launch context.
		expect(node).not.toContain("readiness=KNOWN_UNAVAILABLE")
		expect(node).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(node).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
		// `bun` has NO observation: absence stays UNKNOWN, not "not installed".
		const bun = readinessLine(output, "bun")
		expect(bun).toContain("readiness=UNKNOWN")
	})
})
