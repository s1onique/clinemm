/**
 * ACT-CLINEMM-AA-05-32-C3-C2 — W1 REAL-ROUTE DISCRIMINATOR (EXECUTION PROVENANCE).
 *
 * Runs on the canonical CONVERGENCE_BASE (8ec9d953e) BEFORE any production edit.
 *
 * WHAT THIS MEASURES, AND HOW
 * ---------------------------
 * The ORDINARY route is driven end to end through REAL production code:
 *
 *   createVscodeExtraTools (VscodeExtraToolsOptions)
 *     -> the real `run_commands` tool (createVscodeRunCommandsTool)
 *     -> the real foreground path (executeForeground)
 *     -> the real terminal boundary (terminalManager.runCommand)
 *     -> the real AA-05-24 consumer (deriveContextBoundToolchainReadiness /
 *        formatToolchainReadinessStatusLines) whose lines are appended to the
 *        terminal result.
 *
 * The terminal TRANSPORT is substituted by a fixture that DRIVES THE REAL LAUNCH
 * BOUNDARY and MEASURES ACTUAL CHILD CONSUMPTION: it spawns the command text the
 * production code handed it with an environment the fixture chooses, and records
 * which inert fixture child actually started (an append-only start sentinel per
 * fixture directory). A fixture child is a `/bin/sh` script; nothing real is
 * executed and no global environment is mutated.
 *
 * The trusted receipt is produced by the REAL verification producer
 * (`createToolchainVerificationProducer`) over the REAL fixed-check boundary
 * (`execFile`, shell:false) with the host-owned execution-environment provider.
 *
 * Rows (`AA0532C3C2_W1|...`) are emitted only when AA0532C3C2_OUT is set and only
 * from values measured above.
 */

import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { CommandExitError } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { EventEmitter } from "events"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"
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

const NOW = Date.now()
const OWNER = "owner-c3c2"
const REV = "profile:default"
const WORKSPACE = "/workspace"
const mcpHubStub = { getServers: () => [] as never[] } as never
const originalEnv = { ...process.env }

afterEach(() => {
	process.env = { ...originalEnv }
})

function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0532C3C2_OUT
	if (!out) return
	const line = `AA0532C3C2_W1|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

interface Fixture {
	readonly name: string
	readonly directory: string
	readonly startLog: string
}

function createFixture(root: string, name: string, body: string): Fixture {
	const directory = path.join(root, name)
	fs.mkdirSync(directory, { recursive: true })
	const startLog = path.join(directory, "start.log")
	const script = path.join(directory, "node")
	fs.writeFileSync(script, `#!/bin/sh\nprintf 'start fixture=${name}\\n' >> '${startLog}'\n${body}\n`, {
		encoding: "utf8",
		mode: 0o755,
	})
	fs.chmodSync(script, 0o755)
	return { name, directory, startLog }
}

function startCount(fixture: Fixture): number {
	try {
		const text = fs.readFileSync(fixture.startLog, "utf8")
		return text.length === 0 ? 0 : text.split("\n").filter((l) => l.length > 0).length
	} catch {
		return 0
	}
}

function environmentLabel(): string {
	return isStandaloneHost() ? "standaloneTerminal" : "vscodeTerminal:default"
}

const declaredContext: ToolchainExecutionContext = {
	environment: environmentLabel(),
	packageIdentity: "workspace",
	configurationRevision: REV,
}

const toolContext = { agentId: "aa0532c3c2-witness", conversationId: "aa0532c3c2", iteration: 1 } as unknown as AgentToolContext

/**
 * The terminal TRANSPORT fixture.
 *
 * It drives the real launch boundary (production calls `runCommand(terminalInfo,
 * terminalCommand)`) and MEASURES ACTUAL CHILD CONSUMPTION: it spawns the exact
 * command text it received with an environment IT chooses (representing the
 * terminal's own environment, which production never supplies) and records what
 * actually started via the fixture start sentinel.
 *
 * `arguments` records the COMPLETE argument list production handed to the launch
 * boundary, so "did production pass an environment to the terminal?" is measured,
 * not assumed.
 */
interface LaunchRecord {
	readonly argumentCount: number
	readonly command: string
	readonly environmentChosenByFixture: string
}

interface LaunchingTerminal {
	readonly manager: VscodeTerminalManager
	readonly launches: LaunchRecord[]
}

function waitForFile(filePath: string, timeoutMs: number): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	return new Promise((resolve) => {
		const tick = (): void => {
			if (fs.existsSync(filePath)) {
				resolve(true)
				return
			}
			if (Date.now() > deadline) {
				resolve(false)
				return
			}
			setTimeout(tick, 10)
		}
		tick()
	})
}

function createLaunchingTerminal(
	spec: {
		/** The terminal's own environment. `undefined` = the runner's ambient env. */
		readonly env: NodeJS.ProcessEnv | undefined
		readonly label: string
		readonly barrier?: { readonly startedFile: string; readonly releaseFile: string }
	},
	launches: LaunchRecord[],
): LaunchingTerminal {
	const manager = {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} }, busy: false }) as never,
		runCommand: (...args: unknown[]) => {
			const command = String(args[1] ?? "")
			launches.push({
				argumentCount: args.length,
				command,
				environmentChosenByFixture: spec.label,
			})
			const emitter = new EventEmitter()
			let resolveDone!: () => void
			const done = new Promise<void>((resolve) => {
				resolveDone = resolve
			})
			let details: TerminalCompletionDetails = { exitCode: 0 }
			const child = spawn("/bin/sh", ["-c", command], {
				env: spec.env ?? process.env,
			})
			let buffered = ""
			const emitLines = (chunk: string): void => {
				buffered += chunk
				const parts = buffered.split("\n")
				buffered = parts.pop() ?? ""
				for (const line of parts) emitter.emit("line", line)
			}
			child.stdout.on("data", (chunk: Buffer) => emitLines(String(chunk)))
			child.stderr.on("data", (chunk: Buffer) => emitLines(String(chunk)))
			const finish = (exitCode: number | null): void => {
				if (buffered.length > 0) emitter.emit("line", buffered)
				details = { exitCode: exitCode ?? 1 }
				emitter.emit("completed", details)
				emitter.emit("continue")
				resolveDone()
			}
			child.on("close", (code) => {
				if (spec.barrier) {
					try {
						fs.writeFileSync(spec.barrier.startedFile, "started", "utf8")
					} catch {
						/* measurement file only */
					}
					void waitForFile(spec.barrier.releaseFile, 10_000).then(() => finish(code))
					return
				}
				finish(code)
			})
			return Object.assign(emitter, {
				isHot: false,
				waitForShellIntegration: false,
				continue: () => {},
				detach: () => {},
				getUnretrievedOutput: () => "",
				getCompletionDetails: () => details,
				then: done.then.bind(done),
				catch: done.catch.bind(done),
				finally: done.finally.bind(done),
			}) as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
		},
	} as unknown as VscodeTerminalManager
	return { manager, launches }
}

/** Build the ordinary tool set and return the real `run_commands` tool. */
async function buildOrdinaryTool(input: {
	readonly observationProvider: ReturnType<typeof createHostToolchainReadinessObservationProvider>
	readonly executionEnvironmentProvider: HostExecutionEnvironmentProvider
	readonly terminalManager: VscodeTerminalManager
}): Promise<AgentTool<unknown, unknown>> {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE,
		getTerminalManager: () => input.terminalManager,
		toolchainReadinessObservationProvider: input.observationProvider,
		toolchainExecutionEnvironmentProvider: input.executionEnvironmentProvider,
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

function readinessHeader(text: string): string {
	return text.split(/\n|\\n/).find((line) => line.includes("[toolchain-readiness] context")) ?? ""
}

function makeObservationProvider(): ReturnType<typeof createHostToolchainReadinessObservationProvider> {
	return createHostToolchainReadinessObservationProvider({
		ownerId: OWNER,
		resolveConfigurationRevision: () => REV,
		now: () => NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	})
}

let fixtureRoot = ""
let dirA: Fixture
let dirB: Fixture
let dirAbsent = ""
let allFixtures: readonly Fixture[] = []

beforeAll(() => {
	fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aa0532c3c2-w1-"))
	dirA = createFixture(fixtureRoot, "a", "echo v9.9.9-a\nexit 0")
	dirB = createFixture(fixtureRoot, "b", "echo not-an-identity\nexit 1")
	dirAbsent = path.join(fixtureRoot, "absent")
	fs.mkdirSync(dirAbsent, { recursive: true })
	allFixtures = [dirA, dirB]
})

afterAll(() => {
	try {
		fs.rmSync(fixtureRoot, { recursive: true, force: true })
	} catch {
		/* bounded cleanup only */
	}
})

/** Produce a trusted fresh receipt for `node` over the REAL producer seam. */
async function produceReceipt(input: {
	readonly observationProvider: ReturnType<typeof createHostToolchainReadinessObservationProvider>
	readonly executionEnvironmentProvider: HostExecutionEnvironmentProvider
}): Promise<{ outcome: string; recorded: boolean; attemptsStarted: Record<string, number> }> {
	const before: Record<string, number> = {}
	for (const f of allFixtures) before[f.name] = startCount(f)
	const producer = createToolchainVerificationProducer({
		provider: input.observationProvider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => declaredContext,
		resolveExecutionEnvironment: input.executionEnvironmentProvider,
		now: () => NOW,
	})
	const result = await producer.verify(
		mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context: declaredContext, now: NOW }),
	)
	const delta: Record<string, number> = {}
	for (const f of allFixtures) delta[f.name] = startCount(f) - before[f.name]
	return {
		outcome: result.results[0]?.outcome ?? "NO_ENTRY",
		recorded: result.results[0]?.recorded ?? false,
		attemptsStarted: delta,
	}
}

describe("AA0532C3C2 W1 PANEL — the actual ordinary route on CONVERGENCE_BASE", () => {
	it("P — A available, trusted fresh receipt, A-equivalent material actually launched", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })

		const beforeTerminal = startCount(dirA)
		const launches: LaunchRecord[] = []
		const terminal = createLaunchingTerminal({ env: { PATH: dirA.directory }, label: "A-equivalent" }, launches)
		const tool = await buildOrdinaryTool({
			observationProvider,
			executionEnvironmentProvider,
			terminalManager: terminal.manager,
		})
		const output = await runThroughTool(tool, "node --version; exit 3")
		const terminalStarted = startCount(dirA) - beforeTerminal
		const line = readinessLine(output, "node")
		emitRow("P", {
			providerOutcome: receipt.outcome,
			providerRecorded: receipt.recorded,
			providerStartsA: receipt.attemptsStarted.a ?? 0,
			terminalStartsA: terminalStarted,
			launchArgCount: launches[0]?.argumentCount ?? -1,
			readiness: /readiness=(\w+)/.exec(line)?.[1] ?? "NO_ENTRY",
			reason: /reason=([A-Z_]+)/.exec(line)?.[1] ?? "NO_REASON",
		})
		expect(receipt.outcome).toBe("VERIFIED_AVAILABLE")
		expect(terminalStarted).toBe(1)
		// W2 (explicit ROUTE WITHHOLDING control): the trusted receipt survives,
		// but the foreground terminal launch's effective context is never
		// established by production (measured launchArgCount=2, no env), so the
		// terminal route WITHHOLDS — never KNOWN_AVAILABLE from a fabricated
		// binding. The independently bound consumer positive is the C case.
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(line).toContain("readiness=UNKNOWN")
		expect(line).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("N1 — A available; B with the same cosmetic labels actually launched (measured different child)", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })

		const beforeA = startCount(dirA)
		const beforeB = startCount(dirB)
		const launches: LaunchRecord[] = []
		const terminal = createLaunchingTerminal({ env: { PATH: dirB.directory }, label: "B" }, launches)
		const tool = await buildOrdinaryTool({
			observationProvider,
			executionEnvironmentProvider,
			terminalManager: terminal.manager,
		})
		const output = await runThroughTool(tool, "node --version; exit 3")
		const startedB = startCount(dirB) - beforeB
		const startedA = startCount(dirA) - beforeA
		const line = readinessLine(output, "node")
		emitRow("N1", {
			providerOutcome: receipt.outcome,
			actualLaunched: `a:${startedA},b:${startedB}`,
			readiness: /readiness=(\w+)/.exec(line)?.[1] ?? "NO_ENTRY",
			reason: /reason=([A-Z_]+)/.exec(line)?.[1] ?? "NO_REASON",
		})
		// Independently measured: the terminal launch consumed environment B.
		expect(startedB).toBe(1)
		expect(startedA).toBe(0)
		// CONTRACT: A's receipt must NOT promote the label-identical context B.
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("N2 — A available; actual terminal launch context unobservable/unbound (production passes no env)", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })

		const launches: LaunchRecord[] = []
		// The terminal's own environment: the runner's ambient env (no fixture node).
		const terminal = createLaunchingTerminal({ env: undefined, label: "ambient-unbound" }, launches)
		const tool = await buildOrdinaryTool({
			observationProvider,
			executionEnvironmentProvider,
			terminalManager: terminal.manager,
		})
		const output = await runThroughTool(tool, "node --version; exit 3")
		const line = readinessLine(output, "node")
		emitRow("N2", {
			providerOutcome: receipt.outcome,
			launchArgCount: launches[0]?.argumentCount ?? -1,
			launchCommandChars: launches[0]?.command.length ?? -1,
			readiness: /readiness=(\w+)/.exec(line)?.[1] ?? "NO_ENTRY",
			reason: /reason=([A-Z_]+)/.exec(line)?.[1] ?? "NO_REASON",
		})
		// MEASURED: production handed ONLY (terminalInfo, command) to the launch
		// boundary — no environment, no binding.
		expect(launches[0]?.argumentCount).toBe(2)
		// CONTRACT: an unbound/unobservable terminal context cannot inherit a positive.
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
	})

	it("N3 — A verified absent; independently established matching route and actual absence", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirAbsent }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })

		const launches: LaunchRecord[] = []
		const terminal = createLaunchingTerminal({ env: { PATH: dirAbsent }, label: "absent-matching" }, launches)
		const tool = await buildOrdinaryTool({
			observationProvider,
			executionEnvironmentProvider,
			terminalManager: terminal.manager,
		})
		const output = await runThroughTool(tool, "node --version; exit 3")
		const line = readinessLine(output, "node")
		emitRow("N3", {
			providerOutcome: receipt.outcome,
			providerRecorded: receipt.recorded,
			readiness: /readiness=(\w+)/.exec(line)?.[1] ?? "NO_ENTRY",
			reason: /reason=([A-Z_]+)/.exec(line)?.[1] ?? "NO_REASON",
		})
		expect(receipt.outcome).toBe("OBSERVED_UNAVAILABLE")
		// The producer's verified ABSENCE is retained; the terminal route cannot
		// bind what that launch consumed, so it withholds rather than claiming a
		// positive or a negative for an unestablished context.
		expect(line).not.toContain("readiness=KNOWN_AVAILABLE")
		expect(line).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("C — status-only: reading readiness executes nothing and grants nothing", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })
		const before: Record<string, number> = {}
		for (const f of allFixtures) before[f.name] = startCount(f)
		const intakeBefore = observationProvider.getObservations()?.length ?? 0
		const resolved = executionEnvironmentProvider.resolve()
		const binding = resolved.kind === "resolved" ? resolved.binding : undefined
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...declaredContext, ...(binding !== undefined ? { effectiveBinding: binding } : {}) },
			observations: observationProvider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const intakeAfter = observationProvider.getObservations()?.length ?? 0
		let startsDelta = 0
		for (const f of allFixtures) startsDelta += startCount(f) - (before[f.name] ?? 0)
		const entry = status.entries[0]
		const serialized = JSON.stringify(status)
		const carriesPermissionField = /grant|admit|permit|authori[sz]/i.test(serialized)
		emitRow("C", {
			providerOutcome: receipt.outcome,
			readiness: entry?.readiness ?? "NO_ENTRY",
			startsDelta,
			intakeDelta: intakeAfter - intakeBefore,
			carriesPermissionField,
		})
		expect(entry?.readiness).toBe("KNOWN_AVAILABLE")
		expect(startsDelta).toBe(0)
		expect(intakeAfter - intakeBefore).toBe(0)
		expect(carriesPermissionField).toBe(false)
	})
})

describe("AA0532C3C2 W1 CANDIDATES — limited, on the same convergence base", () => {
	it("R02 — same-provider changed material, transient unavailable, fresh-resolution equivalence", () => {
		// (a) the provider's resolve() is memoised: changed material stays the
		//     first (now stale) frozen snapshot.
		let material: "a" | "b" = "a"
		const provider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: material === "a" ? dirA.directory : dirB.directory }),
		})
		const first = provider.resolve()
		const firstBinding = first.kind === "resolved" ? first.binding : ""
		const firstPath = first.kind === "resolved" ? (first.env.PATH ?? "") : ""
		material = "b"
		const second = provider.resolve()
		const secondBinding = second.kind === "resolved" ? second.binding : ""
		const secondPath = second.kind === "resolved" ? (second.env.PATH ?? "") : ""

		// (b) transient configured-resolution failure: unavailable is memoised,
		//     so a later recovery is NOT observed through the same provider.
		let mode: "throw" | "ok" = "throw"
		const transient = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => {
				if (mode === "throw") throw new Error("transient configured failure")
				return { PATH: dirA.directory }
			},
		})
		const t1 = transient.resolve()
		mode = "ok"
		const t2 = transient.resolve()

		// (c) fresh resolution equivalence across independent provider instances
		//     with IDENTICAL declared material: tokens differ (opaque serial).
		const p1 = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const p2 = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const b1 = p1.resolve()
		const b2 = p2.resolve()
		const token1 = b1.kind === "resolved" ? b1.binding : ""
		const token2 = b2.kind === "resolved" ? b2.binding : ""

		emitRow("R02", {
			sameTokenAfterMaterialChange: firstBinding === secondBinding,
			materialStaleA: secondPath === dirA.directory,
			materialB: secondPath === dirB.directory,
			firstReason: t1.kind === "unavailable" ? t1.reason : "RESOLVED",
			secondKind: t2.kind,
			recovered: t2.kind === "resolved",
			identicalMaterialSameToken: token1 === token2,
		})
		// MEASURED: memoised snapshot (frozen), no recovery in the same provider,
		// independent equivalent providers get different opaque tokens.
		expect(firstBinding).toBe(secondBinding)
		expect(secondPath).toBe(dirA.directory)
		expect(t1.kind).toBe("unavailable")
		expect(t2.kind).toBe("unavailable")
		expect(token1).not.toBe(token2)
	})

	it("R03/F07 — the request is built from COMPLETION-TIME state, not the admitted launch capture", async () => {
		const observationProvider = makeObservationProvider()
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })

		const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
		const startedFile = path.join(fixtureRoot, `barrier-started-${stamp}`)
		const releaseFile = path.join(fixtureRoot, `barrier-release-${stamp}`)
		const launches: LaunchRecord[] = []
		const terminal = createLaunchingTerminal(
			{
				env: { PATH: dirA.directory },
				label: "A-with-barrier",
				barrier: { startedFile, releaseFile },
			},
			launches,
		)
		const tool = await buildOrdinaryTool({
			observationProvider,
			executionEnvironmentProvider,
			terminalManager: terminal.manager,
		})
		const runPromise = runThroughTool(tool, "node --version; exit 3")
		const started = await waitForFile(startedFile, 10_000)
		// While the child is running (after actual start), the host configuration
		// revision changes (CLINEMM_RUNTIME_PROFILE drives
		// resolveToolchainConfigurationRevision at COMPLETION time).
		process.env.CLINEMM_RUNTIME_PROFILE = "other-profile"
		fs.writeFileSync(releaseFile, "go", "utf8")
		const output = await runPromise
		const header = readinessHeader(output)
		const line = readinessLine(output, "node")
		emitRow("R03", {
			providerOutcome: receipt.outcome,
			childStarted: started,
			completionRevisionInRequest: /config=profile:other/.test(header),
			launchRevisionRetained: /config=profile:default/.test(header),
			readiness: /readiness=(\w+)/.exec(line)?.[1] ?? "NO_ENTRY",
			reason: /reason=([A-Z_]+)/.exec(line)?.[1] ?? "NO_REASON",
		})
		expect(started).toBe(true)
		// MEASURED: the completion-time request carries the CURRENT revision
		// (F07: the request is still constructed at completion time).
		expect(/config=profile:other/.test(header)).toBe(true)
		// ... but the terminal route is WITHHELD, so that completion-time state
		// can no longer relabel or promote the running command's readiness.
		expect(line).toContain("reason=EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("R04 — distinct simultaneously eligible contexts with the same labels (supersession)", () => {
		const observationProvider = makeObservationProvider()
		const pA = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory }),
		})
		const pB = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirB.directory }),
		})
		const rA = pA.resolve()
		const rB = pB.resolve()
		const bindingA = rA.kind === "resolved" ? rA.binding : ""
		const bindingB = rB.kind === "resolved" ? rB.binding : ""

		// A real positive receipt for context A.
		observationProvider.recordHostObservation({
			tool: "node",
			observed: "AVAILABLE",
			environment: declaredContext.environment,
			packageIdentity: declaredContext.packageIdentity,
			effectiveBinding: bindingA,
			observedAt: NOW,
		})
		const afterA = observationProvider.getObservations() ?? []
		// A DIFFERENT effective context with the SAME labels is recorded.
		const acceptedB = observationProvider.recordHostObservation({
			tool: "node",
			observed: "UNAVAILABLE",
			environment: declaredContext.environment,
			packageIdentity: declaredContext.packageIdentity,
			effectiveBinding: bindingB,
			observedAt: NOW,
		})
		const afterB = observationProvider.getObservations() ?? []
		const bindingsAfterB = afterB.map((o) => (o as { context?: { effectiveBinding?: string } }).context?.effectiveBinding)
		const statusA = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...declaredContext, effectiveBinding: bindingA },
			observations: afterB,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const statusB = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...declaredContext, effectiveBinding: bindingB },
			observations: afterB,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		emitRow("R04", {
			acceptedB,
			afterA: afterA.length,
			afterB: afterB.length,
			bindingsAfterB: bindingsAfterB.join(","),
			readinessA: statusA.entries[0]?.readiness ?? "NO_ENTRY",
			reasonA: statusA.entries[0]?.reason ?? "NO_REASON",
			readinessB: statusB.entries[0]?.readiness ?? "NO_ENTRY",
		})
		expect(acceptedB).toBe(true)
		// CONTRACT: B must not displace A where A is still eligible.
		expect(statusA.entries[0]?.readiness).toBe("KNOWN_AVAILABLE")
		expect(statusB.entries[0]?.readiness).toBe("KNOWN_UNAVAILABLE")
	})

	it("E1 — opaque identity: no env value, path, or canary appears in the public binding/token", () => {
		const CANARY = "canary-value-aa0532c3c2-xyz"
		const provider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: dirA.directory, SECRET_CANARY: CANARY }),
		})
		const resolution = provider.resolve()
		const binding = resolution.kind === "resolved" ? resolution.binding : ""
		const snapshotPath = resolution.kind === "resolved" ? (resolution.env.PATH ?? "") : ""
		const snapshotCanary = resolution.kind === "resolved" ? (resolution.env.SECRET_CANARY ?? "") : ""
		// The consumer-visible context sanitizes and the status carries the binding.
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...declaredContext, effectiveBinding: binding },
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const serialized = JSON.stringify(status)
		emitRow("E1", {
			bindingShapeOpaque: /^ee:\d+$/.test(binding),
			bindingContainsCanary: binding.includes(CANARY),
			bindingContainsPath: binding.includes(dirA.directory) || binding.includes("/"),
			statusContainsCanary: serialized.includes(CANARY),
			statusContainsPath: serialized.includes(dirA.directory),
			launchCopyStillCarriesCanary: snapshotCanary === CANARY,
			launchCopyPathEquals: snapshotPath === dirA.directory,
		})
		expect(/^ee:\d+$/.test(binding)).toBe(true)
		expect(binding.includes(CANARY)).toBe(false)
		expect(serialized.includes(CANARY)).toBe(false)
		expect(serialized.includes(dirA.directory)).toBe(false)
		// The launch copy the provider hands to the child DOES still carry the
		// string env value (measured, not assumed).
		expect(snapshotCanary).toBe(CANARY)
	})
})

describe("AA0532C3C2 W3 C4 — complete-vs-overlay launch material, immutability, no global PATH mutation", () => {
	it("C4 — the REAL fixed-check child receives EXACTLY the configured snapshot (complete, not merged); the snapshot is immutable; process PATH is untouched", async () => {
		const observationProvider = makeObservationProvider()
		const envLog = path.join(fixtureRoot, "c4-env.log")
		// A fixture `node` that records the environment it ACTUALLY received.
		const fixture = createFixture(fixtureRoot, "c4", `/usr/bin/env >> '${envLog}'\necho v9.9.9-a\nexit 0`)
		const CANARY = "canary-c4-aa0532c3c2"
		const processPathBefore = process.env.PATH ?? ""
		const executionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: fixture.directory, FIXTURE_CANARY: CANARY }),
		})
		const resolution = executionEnvironmentProvider.resolve()
		const frozen = resolution.kind === "resolved" ? Object.isFrozen(resolution.env) : false
		const snapshotKeys = resolution.kind === "resolved" ? Object.keys(resolution.env).sort() : []
		// The explicitly declared AMBIENT mode is a different, labelled choice.
		const ambient = createHostExecutionEnvironmentProvider({ provenance: "default-ambient" }).resolve()
		const ambientKeys = ambient.kind === "resolved" ? Object.keys(ambient.env) : []

		const receipt = await produceReceipt({ observationProvider, executionEnvironmentProvider })
		const envText = fs.existsSync(envLog) ? fs.readFileSync(envLog, "utf8") : ""
		const processPathAfter = process.env.PATH ?? ""
		emitRow("C4", {
			providerOutcome: receipt.outcome,
			snapshotFrozen: frozen,
			snapshotKeyCount: snapshotKeys.length,
			childGotCanary: envText.includes(`FIXTURE_CANARY=${CANARY}`),
			childGotAmbientHome: /^HOME=/m.test(envText),
			processPathUnchanged: processPathBefore === processPathAfter,
			ambientIsHostEnv: ambientKeys.length === Object.keys(process.env).length,
		})
		expect(receipt.outcome).toBe("VERIFIED_AVAILABLE")
		expect(frozen).toBe(true)
		// COMPLETE (not overlay): the configured snapshot carries ONLY what was
		// configured — no ambient material is merged into it.
		expect(snapshotKeys).toEqual(["FIXTURE_CANARY", "PATH"])
		// ... and the child really consumed it: the canary arrived, HOME did not.
		expect(envText).toContain(`FIXTURE_CANARY=${CANARY}`)
		expect(/^HOME=/m.test(envText)).toBe(false)
		// No global PATH mutation by the provider or the producer.
		expect(processPathBefore).toBe(processPathAfter)
	})
})
