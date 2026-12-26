/**
 * ACT-CLINEMM-AA-05-31-C1-GENERIC-PREREQUISITE-VERIFICATION-COMPOSITION-CLOSURE-01
 *
 * W1 — REAL PRODUCER -> PROVIDER -> CONSUMER COMPOSITION WITNESS.
 *
 * The parent ACT (AA-05-31) witnessed the readiness CONSUMER and the trusted
 * observation PROVIDER but substituted a DIRECT `recordHostObservation` call
 * for the real operator-authorized verification PRODUCER. This file closes that
 * evidentiary gap: every mandatory row drives the REAL composition
 *
 *   host-minted operator capability (`mintOperatorToolchainVerificationAuthorization`)
 *     -> the REAL bounded producer (`createToolchainVerificationProducer`)
 *     -> the REAL incumbent child-process boundary (`execFile`, `shell: false`)
 *          against an EXPLICITLY APPROVED DISPOSABLE LOCAL FIXTURE
 *     -> the REAL host observation provider (`recordHostObservation`)
 *     -> the REAL ordinary runtime construction (`createVscodeExtraTools`)
 *     -> the REAL `run_commands` tool -> the REAL AA-05-24 consumer.
 *
 * INDEPENDENT MEASUREMENT (never an inferred counter, never a constant):
 *   - `attempted`  the ACTUAL number of fixed-check child-process calls, counted
 *                  by a TEST-ONLY CALL-THROUGH wrapper on the incumbent
 *                  `node:child_process` seam that records the fixed executable
 *                  identity, the argv and the `shell` flag, then delegates to
 *                  the real implementation. A resolution failure (ENOENT) IS an
 *                  attempt with no child start.
 *   - `started`    the ACTUAL fixture child-start count, read from the
 *                  incumbent LAUNCH SENTINEL the fixture script appends to when
 *                  it really runs. No start is counted because a function ran.
 *   - `acceptedDelta` the ACTUAL change in the provider's offered observation
 *                  count across the action.
 *
 * CONTROLLED HOST INPUTS ONLY AT GENUINE BOUNDARIES: the child-process
 * environment (`resolveChildEnvironment` — the fixture directory is the ONLY
 * executable search path), the incumbent workspace-trust fact and the host
 * clock where determinism requires it. NOTHING is injected at
 * `recordHostObservation` and NOTHING at the consumer output.
 *
 * Disposable inert fixtures under os.tmpdir() only, removed after each case. No
 * operator workspace, HOME, PATH (of this process), credential, package cache
 * or system installation is touched. NOT LIVE.
 *
 * Rows are emitted as `AA0531C1_OBS|key|field=value|...` ONLY when the real
 * seam produced them (written only when AA0531C1_OUT is set).
 */
import { appendFileSync, chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	hasOperatorToolchainVerificationAuthorization,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
	type ToolchainVerificationProducer,
	type ToolchainVerificationToolResult,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

/** TEST-ONLY call-through attempt log on the incumbent child-process seam. */
const attemptLog = vi.hoisted(() => [] as Array<{ tool: string; argv: string[]; shell: unknown }>)

/**
 * TEST-ONLY call-through RECORD log on the incumbent provider intake seam.
 *
 * The provider's own `recordHostObservation` is the ONLY trusted write path. This
 * wrapper counts (and delegates to) the REAL intake so a zero observation delta
 * can be distinguished from a silent REPLACEMENT of an existing observation: a
 * cardinality delta alone cannot distinguish replacement, a record-attempt count
 * can. No intake behaviour is changed: every call is forwarded unchanged.
 */
const recordLog = vi.hoisted(() => [] as Array<{ outcome: boolean }>)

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
				tool: String(file),
				argv: Array.isArray(args) ? args.map(String) : [],
				shell: (options as { shell?: unknown } | undefined)?.shell,
			})
			return (actual.execFile as (...a: unknown[]) => unknown)(file, args, options, callback)
		}) as typeof actual.execFile,
	}
})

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
	attemptLog.length = 0
})

/** Emit one production-observed row (written ONLY when AA0531C1_OUT is set). */
function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0531C1_OUT
	if (!out) return
	const line = `AA0531C1_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	appendFileSync(out, `${line}\n`, "utf8")
}

const WORKSPACE_ROOT = "/workspace"
const CATALOG_TOOLS = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)

/** Create ONE disposable fixture directory (removed in `afterEach`). */
function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0531c1-fixture-"))
	createdFixtures.push(dir)
	return dir
}

/**
 * Write an executable fixture tool. The script APPENDS TO ITS OWN SENTINEL when
 * it really runs, so the launch sentinel is an independent child-start count.
 */
function writeFixtureTool(dir: string, name: string, body: string, sentinel: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, `#!/bin/sh\necho launched >> "${sentinel}"\n${body}`, "utf8")
	chmodSync(file, 0o755)
}

/** The child-process environment: the fixture directory is the ONLY search path. */
function childEnvWithOnly(dir: string): NodeJS.ProcessEnv {
	return { PATH: dir }
}

/** Count the ACTUAL fixture child starts recorded in the launch sentinel. */
function sentinelCount(file: string): number {
	return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0
}

/** Count the ACTUAL fixed-check child-process calls for ONE identity. */
function attemptsFor(tool: string): number {
	return attemptLog.filter((entry) => entry.tool === tool).length
}

/** The argv / shell flag observed at the incumbent child-process boundary. */
function boundaryCallFor(tool: string): { argv: string[]; shell: unknown } | undefined {
	const calls = attemptLog.filter((entry) => entry.tool === tool)
	return calls.length === 0 ? undefined : calls[calls.length - 1]
}

function makeProvider(
	overrides: Partial<Parameters<typeof createHostToolchainReadinessObservationProvider>[0]> = {},
): HostToolchainReadinessObservationProvider {
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: "aa0531c1-owner",
		resolveConfigurationRevision: resolveToolchainConfigurationRevision,
		...overrides,
	})
	// TEST-ONLY call-through on the trusted intake seam: count the record
	// attempt, then delegate to the REAL intake unchanged. No behaviour changes.
	return {
		...provider,
		recordHostObservation: (input) => {
			const outcome = provider.recordHostObservation(input)
			recordLog.push({ outcome })
			return outcome
		},
	}
}

/**
 * The producer MUST have reported a result for this identity. A mandatory row is
 * never emitted from an absent result: an explicit failure is the only truthful
 * projection of a missing mandatory observation.
 */
function requireIdentityResult(
	result: Awaited<ReturnType<ToolchainVerificationProducer["verify"]>>,
	identity: string,
): ToolchainVerificationToolResult {
	const entry = result.results.find((candidate) => candidate.tool === identity)
	if (entry === undefined) {
		throw new Error(`the producer reported NO result for the mandatory identity ${identity} — no row may be projected`)
	}
	return entry
}

interface UnderTest {
	readonly provider: HostToolchainReadinessObservationProvider
	readonly producer: ToolchainVerificationProducer
	readonly context: ToolchainExecutionContext
	readonly fixtureDir: string
	/** The launch sentinel for ONE fixture identity (per-identity start count). */
	readonly sentinelFor: (name: string) => string
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C1: the ONE host-owned execution-environment
	 * provider BOTH sides use — the verification producer records against its
	 * opaque binding and the ordinary readiness request states ITS OWN binding
	 * from the SAME instance. This mirrors the host wiring
	 * (`vscode-session-host.ts`), where one provider is created per session.
	 */
	readonly executionEnvironment: HostExecutionEnvironmentProvider
}

function makeProducer(
	options: {
		readonly workspaceTrusted?: boolean | undefined
		readonly timeoutMs?: number
		readonly provider?: HostToolchainReadinessObservationProvider
		readonly now?: () => number
	} = {},
): UnderTest {
	const fixtureDir = makeFixtureDir()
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
	return {
		provider,
		producer,
		context,
		fixtureDir,
		sentinelFor: (name: string) => path.join(fixtureDir, `${name}-sentinel.txt`),
		executionEnvironment,
	}
}

const toolContext = { agentId: "aa0531c1-witness", conversationId: "aa0531c1", iteration: 1 } as unknown as AgentToolContext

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
		// against — the production host wiring, not a copied producer context.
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

/** The ordinary terminal fixture: a FAILING command whose output reports a missing tool. */
function failingTerminal(toolName: string) {
	return { lines: [`zsh:1: command not found: ${toolName}`], completionDetails: { exitCode: 127 } }
}

/** How many observations the provider currently offers for ONE identity. */
function observationCountFor(provider: HostToolchainReadinessObservationProvider, tool: string): number {
	const offered = provider.getObservations() ?? []
	return offered.filter((entry) => (entry as { tool?: string }).tool === tool).length
}

const VERSION_BODY = "echo 1.2.3\n"
const NIX_VERSION_BODY = 'echo "nix (Nix) 2.36.0"\n'

/** Mint the operator authorization for an explicit roster in the current context. */
function authorize(underTest: UnderTest, tools: readonly string[] = CATALOG_TOOLS) {
	return mintOperatorToolchainVerificationAuthorization({ tools, context: underTest.context })
}

/** Drive the REAL registered consumer and read the readiness for ONE identity. */
async function consumerReadiness(
	underTest: Pick<UnderTest, "provider" | "executionEnvironment">,
	identity: string,
): Promise<{ verdict: string; reason: string; ordinaryExit: string }> {
	const tool = await buildRunCommandsTool(
		underTest.provider,
		createFakeTerminalProcess(failingTerminal(identity)),
		underTest.executionEnvironment,
	)
	const output = await runThroughTool(tool, `${identity} --version`)
	const line = readinessLine(output, identity)
	// The consumer's request covers a FIXED host-owned identity list. An
	// identity the consumer never asks about gets NO readiness line at all —
	// that absence is a typed NOT_APPLICABLE, never a fabricated UNKNOWN.
	const parsed = line === "" ? { verdict: "NOT_APPLICABLE", reason: "not_in_consumer_request" } : parseReadiness(line)
	const ordinaryExit = /\[Command exited with code (\d+)\]/.exec(output)?.[1] ?? "NA"
	return { verdict: parsed.verdict, reason: parsed.reason, ordinaryExit }
}

/** Emit one composed row from a producer result plus the REAL consumer read. */
function emitComposed(
	key: string,
	fields: {
		outcome: string
		reason: string
		recorded: boolean
		attempted: number
		started: number
		acceptedDelta: number
		readiness: string
		readinessReason: string
		ordinaryExit?: string
	},
): void {
	emitRow(key, {
		outcome: fields.outcome,
		reason: fields.reason,
		recorded: fields.recorded,
		attempted: fields.attempted,
		started: fields.started,
		acceptedDelta: fields.acceptedDelta,
		readiness: fields.readiness,
		readinessReason: fields.readinessReason,
		...(fields.ordinaryExit !== undefined ? { ordinaryExit: fields.ordinaryExit } : {}),
	})
}

/** C1-P1 — AUTHORIZED POSITIVE: one attempt, one real fixture start, one accepted record. */
describe("AA-05-31-C1 P1 — authorized positive composition", () => {
	it("p1-authorized-positive: a host-minted grant for a configured identity verifies through the REAL producer and reaches the REAL consumer", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)

		const before = observationCountFor(underTest.provider, "bun")
		const authorization = authorize(underTest, ["bun"])
		expect(hasOperatorToolchainVerificationAuthorization(authorization)).toBe(true)
		const result = await underTest.producer.verify(authorization)
		const after = observationCountFor(underTest.provider, "bun")

		const bun = result.results.find((entry) => entry.tool === "bun")
		expect(result.executed).toBe(true)
		expect(bun?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(bun?.reason).toBe("identity_observed")
		expect(bun?.recorded).toBe(true)

		// The fixed-check boundary facts are OBSERVED, not assumed.
		const call = boundaryCallFor("bun")
		expect(call?.argv).toEqual(["--version"])
		expect(call?.shell).toBe(false)

		const readiness = await consumerReadiness(underTest, "bun")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the composed producer
		// receipt is conserved (VERIFIED_AVAILABLE / identity_observed / recorded /
		// acceptedDelta asserted above and below), but the ORDINARY foreground
		// terminal route cannot bind what it actually consumed, so it withholds.
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
		expect(readiness.ordinaryExit).toBe("127")

		emitComposed("p1-authorized-positive", {
			outcome: bun?.outcome ?? "",
			reason: bun?.reason ?? "",
			recorded: bun?.recorded === true,
			attempted: attemptsFor("bun"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
			ordinaryExit: readiness.ordinaryExit,
		})
	})

	it("p1-independent-identity: an independently supported configured identity (nix) composes the same way — the catalog is not specialised", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("nix")
		writeFixtureTool(underTest.fixtureDir, "nix", NIX_VERSION_BODY, sentinel)

		const before = observationCountFor(underTest.provider, "nix")
		const result = await underTest.producer.verify(authorize(underTest, ["nix"]))
		const after = observationCountFor(underTest.provider, "nix")

		const nix = result.results.find((entry) => entry.tool === "nix")
		expect(nix?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(nix?.reason).toBe("identity_observed")

		const readiness = await consumerReadiness(underTest, "nix")
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control (same as p1-authorized-positive).
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")

		emitComposed("p1-independent-identity", {
			outcome: nix?.outcome ?? "",
			reason: nix?.reason ?? "",
			recorded: nix?.recorded === true,
			attempted: attemptsFor("nix"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})
})

/**
 * Measure ONE composed negative/uncertain case through the REAL producer and
 * the REAL consumer, then emit it. `fixtureBody` undefined means NO executable
 * resolves in the isolated scope (a genuine absence premise).
 */
async function composedCase(
	key: string,
	options: {
		readonly identity?: string
		readonly fixtureBody?: string
		readonly timeoutMs?: number
		readonly abortBefore?: boolean
	},
): Promise<Record<string, string | number | boolean>> {
	const identity = options.identity ?? "bun"
	attemptLog.length = 0
	const underTest = makeProducer({
		workspaceTrusted: true,
		...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
	})
	const sentinel = underTest.sentinelFor(identity)
	if (options.fixtureBody !== undefined) {
		writeFixtureTool(underTest.fixtureDir, identity, options.fixtureBody, sentinel)
	}
	const before = observationCountFor(underTest.provider, identity)
	let result: Awaited<ReturnType<ToolchainVerificationProducer["verify"]>>
	if (options.abortBefore === true) {
		const controller = new AbortController()
		controller.abort()
		result = await underTest.producer.verify(authorize(underTest, [identity]), { signal: controller.signal })
	} else {
		result = await underTest.producer.verify(authorize(underTest, [identity]))
	}
	const after = observationCountFor(underTest.provider, identity)
	const entry = requireIdentityResult(result, identity)
	const readiness = await consumerReadiness(underTest, identity)

	const fields = {
		outcome: entry.outcome,
		reason: entry.reason,
		recorded: entry.recorded,
		attempted: attemptsFor(identity),
		started: sentinelCount(sentinel),
		acceptedDelta: after - before,
		readiness: readiness.verdict,
		readinessReason: readiness.reason,
	}
	emitRow(key, fields)
	return fields
}

/** C1-P2 — AUTHORIZED NEGATIVE AND UNCERTAINTY. */
describe("AA-05-31-C1 P2 — authorized negative and uncertainty", () => {
	it("p2-absence-isolated: in an isolated empty fixture scope the authorized attempt establishes absence with NO child start", async () => {
		const fields = await composedCase("p2-absence-isolated", { fixtureBody: undefined })
		expect(fields.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(fields.reason).toBe("identity_absent")
		expect(fields.recorded).toBe(true)
		// The attempt really happened at the process boundary; no child started.
		expect(fields.attempted).toBe(1)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(1)
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the authorized ABSENCE is
		// conserved on the producer (OBSERVED_UNAVAILABLE / identity_absent /
		// recorded / acceptedDelta asserted above), while the ordinary foreground
		// terminal route withholds rather than claiming a negative for a launch
		// context it cannot bind.
		expect(fields.readiness).toBe("UNKNOWN")
		expect(fields.readinessReason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
	})

	it("p2-exit0-missing-identity: exit 0 WITHOUT the anchored identity evidence is INCONCLUSIVE and records nothing", async () => {
		const fields = await composedCase("p2-exit0-missing-identity", { fixtureBody: "echo 'not a version'\n" })
		expect(fields.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(fields.reason).toBe("identity_evidence_missing")
		expect(fields.recorded).toBe(false)
		expect(fields.attempted).toBe(1)
		expect(fields.started).toBe(1)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})

	it("p2-nonzero-failed: a valid-looking banner with a NON-ZERO exit is FAILED, never availability and never absence", async () => {
		const fields = await composedCase("p2-nonzero-failed", { fixtureBody: "echo 1.2.3\nexit 1\n" })
		expect(fields.outcome).toBe("VERIFICATION_FAILED")
		expect(fields.reason).toBe("invocation_failed")
		expect(fields.recorded).toBe(false)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})

	it("p2-timeout: an invocation that exceeds the bound is INCONCLUSIVE and mints no absence", async () => {
		const fields = await composedCase("p2-timeout", {
			// A builtin-only busy loop: the sentinel is written first, then the
			// child never exits, so the bounded invocation really starts and is
			// then killed by the timeout.
			fixtureBody: "while :; do :; done\n",
			timeoutMs: 2000,
		})
		expect(fields.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(fields.reason).toBe("invocation_timed_out")
		expect(fields.recorded).toBe(false)
		expect(fields.attempted).toBe(1)
		expect(fields.started).toBe(1)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})

	it("p2-preaborted: a PRE-ABORTED signal yields zero attempt, zero start, INCONCLUSIVE and no record", async () => {
		const fields = await composedCase("p2-preaborted", { abortBefore: true, fixtureBody: VERSION_BODY })
		expect(fields.outcome).toBe("VERIFICATION_INCONCLUSIVE")
		expect(fields.reason).toBe("aborted")
		expect(fields.recorded).toBe(false)
		// The counterfactual fixture IS executable, so a zero start is non-vacuous.
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})
})

/** C1-P3 — REFUSAL AND AUTHORIZATION. */
describe("AA-05-31-C1 P3 — refusal and authorization", () => {
	it("p3-forged-capability: a look-alike grant that was NOT minted authorizes nothing", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)
		const forged = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
			tools: ["bun"],
			context: underTest.context,
			grantedAt: Date.now(),
		} as unknown as ReturnType<typeof authorize>
		expect(hasOperatorToolchainVerificationAuthorization(forged)).toBe(false)

		const before = observationCountFor(underTest.provider, "bun")
		const result = await underTest.producer.verify(forged)
		const after = observationCountFor(underTest.provider, "bun")
		const entry = result.results.find((candidate) => candidate.tool === "bun")
		expect(entry?.outcome).toBe("VERIFICATION_REFUSED")
		expect(entry?.reason).toBe("authorization_missing")
		expect(entry?.recorded).toBe(false)
		expect(attemptsFor("bun")).toBe(0)
		expect(sentinelCount(sentinel)).toBe(0)
		expect(after - before).toBe(0)

		const readiness = await consumerReadiness(underTest, "bun")
		emitComposed("p3-forged-capability", {
			outcome: entry?.outcome ?? "",
			reason: entry?.reason ?? "",
			recorded: entry?.recorded === true,
			attempted: attemptsFor("bun"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p3-untrusted-workspace: a DENIED workspace-trust fact refuses the whole operation", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: false })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)
		const before = observationCountFor(underTest.provider, "bun")
		const result = await underTest.producer.verify(authorize(underTest, ["bun"]))
		const after = observationCountFor(underTest.provider, "bun")
		const entry = result.results.find((candidate) => candidate.tool === "bun")
		expect(result.refusedByWorkspaceTrust).toBe(true)
		expect(entry?.outcome).toBe("VERIFICATION_REFUSED")
		expect(entry?.reason).toBe("workspace_not_trusted")
		expect(attemptsFor("bun")).toBe(0)
		expect(sentinelCount(sentinel)).toBe(0)

		const readiness = await consumerReadiness(underTest, "bun")
		emitComposed("p3-untrusted-workspace", {
			outcome: entry?.outcome ?? "",
			reason: entry?.reason ?? "",
			recorded: entry?.recorded === true,
			attempted: attemptsFor("bun"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p3-undefined-trust: an UNDEFINED trust fact is treated exactly like an untrusted workspace", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: undefined })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)
		const before = observationCountFor(underTest.provider, "bun")
		const result = await underTest.producer.verify(authorize(underTest, ["bun"]))
		const after = observationCountFor(underTest.provider, "bun")
		const entry = result.results.find((candidate) => candidate.tool === "bun")
		expect(result.refusedByWorkspaceTrust).toBe(true)
		expect(entry?.reason).toBe("workspace_not_trusted")
		expect(attemptsFor("bun")).toBe(0)
		expect(sentinelCount(sentinel)).toBe(0)

		const readiness = await consumerReadiness(underTest, "bun")
		emitComposed("p3-undefined-trust", {
			outcome: entry?.outcome ?? "",
			reason: entry?.reason ?? "",
			recorded: entry?.recorded === true,
			attempted: attemptsFor("bun"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})
})

/**
 * Drive ONE gate-refusal case through the REAL producer and emit the composed
 * row. The fixture IS present and executable in every refusal case, so a zero
 * start count is counterfactually non-vacuous.
 */
async function gateRefusalCase(
	key: string,
	options: {
		readonly trusted?: boolean | undefined
		readonly grantContext?: (context: ToolchainExecutionContext) => ToolchainExecutionContext
		readonly grantTools?: readonly string[]
		readonly disposeProviderBefore?: boolean
		readonly fixtureBody?: string
		readonly identity?: string
		readonly extraFixtures?: Readonly<Record<string, string>>
	},
): Promise<Record<string, string | number | boolean>> {
	const identity = options.identity ?? "bun"
	attemptLog.length = 0
	const underTest = makeProducer({ workspaceTrusted: options.trusted ?? true })
	const sentinel = underTest.sentinelFor(identity)
	writeFixtureTool(underTest.fixtureDir, identity, options.fixtureBody ?? VERSION_BODY, sentinel)
	for (const [name, body] of Object.entries(options.extraFixtures ?? {})) {
		writeFixtureTool(underTest.fixtureDir, name, body, underTest.sentinelFor(name))
	}
	if (options.disposeProviderBefore === true) underTest.provider.dispose()

	const grantContext = options.grantContext ? options.grantContext(underTest.context) : underTest.context
	const grantedTools: readonly string[] = options.grantTools ?? [identity]
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools: grantedTools,
		context: grantContext,
	})
	const before = observationCountFor(underTest.provider, identity)
	const recordsBefore = recordLog.length
	const result = await underTest.producer.verify(authorization)
	const after = observationCountFor(underTest.provider, identity)
	const entry = result.results.find((candidate) => candidate.tool === identity)

	let outcome: string
	let reason: string
	let recorded: boolean
	if (entry === undefined) {
		// REAL RESULT ABSENCE. The producer iterates ONLY the roster the operator
		// granted, so an identity outside that roster produces no result at all.
		// The categorical OMITTED_FROM_ROSTER classification is derived from the
		// ACTUAL CASE BOUNDARY (this identity is not in the granted roster) plus
		// the OBSERVED absence of any producer result — never from a silent
		// fallback that would mask a missing mandatory observation.
		if (grantedTools.includes(identity)) {
			throw new Error(
				`the producer reported NO result for the GRANTED mandatory identity ${identity} — no row may be projected`,
			)
		}
		// `recorded=false` is SUPPORTED by the observed absence of any record
		// attempt at this seam, not by assumption.
		expect(recordLog.length).toBe(recordsBefore)
		outcome = "OMITTED_FROM_ROSTER"
		reason = "omitted_from_roster"
		recorded = recordLog.length > recordsBefore
	} else {
		// The producer itself reported the result: project its OWN tokens.
		outcome = entry.outcome
		reason = entry.reason
		recorded = entry.recorded
	}
	const readiness = await consumerReadiness(underTest, identity)

	const fields = {
		outcome,
		reason,
		recorded,
		attempted: attemptsFor(identity),
		started: sentinelCount(sentinel),
		acceptedDelta: after - before,
		readiness: readiness.verdict,
		readinessReason: readiness.reason,
	}
	emitRow(key, fields)
	return fields
}

/** C1-P3 (continued) — context, provider lifecycle, admission and roster gates. */
describe("AA-05-31-C1 P3b — context, provider, admission and roster gates", () => {
	it("p3-context-changed: a grant for a SUPERSEDED context authorizes nothing here", async () => {
		const fields = await gateRefusalCase("p3-context-changed", {
			grantContext: (context) => ({ ...context, environment: "backgroundExec" }),
		})
		expect(fields.reason).toBe("context_changed")
		expect(fields.outcome).toBe("VERIFICATION_REFUSED")
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})

	it("p3-provider-disposed: a DISPOSED provider refuses to accept any observation", async () => {
		const fields = await gateRefusalCase("p3-provider-disposed", { disposeProviderBefore: true })
		expect(fields.reason).toBe("provider_disposed")
		expect(fields.outcome).toBe("VERIFICATION_REFUSED")
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
	})

	it("p3-unknown-identity: an unadmitted identity is refused WITHOUT invoking the inert potential fixture", async () => {
		const fields = await gateRefusalCase("p3-unknown-identity", {
			identity: "rm",
			grantTools: ["rm"],
		})
		expect(fields.reason).toBe("unknown_tool_identity")
		expect(fields.outcome).toBe("VERIFICATION_REFUSED")
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		// The consumer never asks about an unadmitted identity at all.
		expect(fields.readiness).toBe("NOT_APPLICABLE")
		expect(fields.readinessReason).toBe("not_in_consumer_request")
	})

	it("p3-subset-excludes-identity: an identity outside the granted roster is OMITTED (not refused) and never launches", async () => {
		const fields = await gateRefusalCase("p3-subset-excludes-identity", {
			identity: "nix",
			fixtureBody: NIX_VERSION_BODY,
			grantTools: ["bun", "bunx", "node", "npx"],
			// The OTHER granted identities are inconclusive, so they record
			// nothing: the provider stays empty and nix is truthfully
			// NO_TRUSTED_OBSERVATION rather than WRONG_TOOL.
			extraFixtures: {
				bun: "echo 'not a version'\n",
				bunx: "echo 'not a version'\n",
				node: "echo 'not a version'\n",
				npx: "echo 'not a version'\n",
			},
		})
		expect(fields.outcome).toBe("OMITTED_FROM_ROSTER")
		expect(fields.reason).toBe("omitted_from_roster")
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.readiness).toBe("UNKNOWN")
		expect(fields.readinessReason).toBe("NO_TRUSTED_OBSERVATION")
	})

	it("p3-authorized-positive-control: an AUTHORIZED positive control on the SAME fixture reaches the positive branch (the refusal controls are non-vacuous)", async () => {
		const fields = await gateRefusalCase("p3-authorized-positive-control", { fixtureBody: VERSION_BODY })
		expect(fields.outcome).toBe("VERIFIED_AVAILABLE")
		expect(fields.reason).toBe("identity_observed")
		expect(fields.recorded).toBe(true)
		expect(fields.attempted).toBe(1)
		expect(fields.started).toBe(1)
		expect(fields.acceptedDelta).toBe(1)
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the authorized positive
		// control still reaches the positive PRODUCER branch (VERIFIED_AVAILABLE
		// asserted above), while the ordinary foreground terminal route withholds
		// its readiness because it cannot bind what that launch consumed.
		expect(fields.readiness).toBe("UNKNOWN")
		expect(fields.readinessReason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
	})
})

/**
 * Produce ONE real accepted observation for `identity` through the REAL
 * producer, returning the provider so a LIFETIME / CONTEXT case can be measured
 * on the genuinely produced record.
 */
async function produceRealObservation(options: {
	readonly identity?: string
	readonly fixtureBody?: string
	readonly provider?: HostToolchainReadinessObservationProvider
}) {
	const identity = options.identity ?? "bun"
	attemptLog.length = 0
	recordLog.length = 0
	const underTest = makeProducer({
		workspaceTrusted: true,
		...(options.provider !== undefined ? { provider: options.provider } : {}),
	})
	const sentinel = underTest.sentinelFor(identity)
	writeFixtureTool(underTest.fixtureDir, identity, options.fixtureBody ?? VERSION_BODY, sentinel)
	// MEASURED producer phase: the offered observation cardinality is read
	// immediately BEFORE and immediately AFTER the REAL producer invocation, so
	// `producerPhaseDelta` is the net change across the produced event and not a
	// current offered count observed later in the case.
	const offeredBefore = observationCountFor(underTest.provider, identity)
	const result = await underTest.producer.verify(authorize(underTest, [identity]))
	const offeredAfter = observationCountFor(underTest.provider, identity)
	// The producer MUST itself report the result for the identity; every P4 row
	// is projected from THIS result, never from a literal.
	const entry = requireIdentityResult(result, identity)
	return { underTest, result, entry, identity, sentinel, producerPhaseDelta: offeredAfter - offeredBefore }
}

/**
 * ACT-CLINEMM-AA-05-32-C3-C1: the ACTUAL effective context of this host.
 *
 * The producer records its observation against the opaque binding of the
 * effective launch environment it really ran in, so a label-only context can
 * no longer match it (WRONG_EFFECTIVE_CONTEXT). A direct classifier case must
 * therefore state the effective context the host actually has: the incumbent
 * labels PLUS the binding resolved from the SAME host-owned
 * execution-environment provider — independently resolved here, never copied
 * from a producer result.
 */
function effectiveContext(underTest: UnderTest): ToolchainExecutionContext {
	const resolution = underTest.executionEnvironment.resolve()
	return resolution.kind === "resolved" ? { ...underTest.context, effectiveBinding: resolution.binding } : underTest.context
}

/** C1-P4 — CONTEXT AND LIFETIME on genuinely produced observations. */
describe("AA-05-31-C1 P4 — context and lifetime", () => {
	it("p4-wrong-environment: a genuinely produced observation does NOT establish readiness in a different environment", async () => {
		const { underTest, entry: producedEntry, identity, producerPhaseDelta } = await produceRealObservation({})
		const observations = underTest.provider.getObservations()
		const produced = observations?.find((entry) => (entry as { tool?: string }).tool === identity)
		expect(produced).toBeDefined()

		// The REAL consumer relation, requested for a DIFFERENT environment.
		const status = deriveContextBoundToolchainReadiness({
			tools: [identity],
			context: { ...underTest.context, environment: "backgroundExec" },
			observations,
			now: Date.now(),
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry?.readiness).toBe("UNKNOWN")
		expect(entry?.reason).toBe("WRONG_ENVIRONMENT")

		emitComposed("p4-wrong-environment", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: String(entry?.readiness ?? ""),
			readinessReason: String(entry?.reason ?? ""),
		})
	})

	it("p4-wrong-tool: a genuinely produced observation of ONE identity establishes NOTHING for a different identity", async () => {
		const { underTest, entry: producedEntry, identity, producerPhaseDelta } = await produceRealObservation({})
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: underTest.context,
			observations: underTest.provider.getObservations(),
			now: Date.now(),
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry?.readiness).toBe("UNKNOWN")
		expect(entry?.reason).toBe("WRONG_TOOL")

		emitComposed("p4-wrong-tool", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: String(entry?.readiness ?? ""),
			readinessReason: String(entry?.reason ?? ""),
		})
	})

	it("p4-stale-receipt: an AGED genuinely produced receipt establishes no readiness", async () => {
		const { underTest, entry: producedEntry, identity, producerPhaseDelta } = await produceRealObservation({})
		const observations = underTest.provider.getObservations()
		const status = deriveContextBoundToolchainReadiness({
			tools: [identity],
			context: effectiveContext(underTest),
			observations,
			now: Date.now() + TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS + 1,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry?.readiness).toBe("UNKNOWN")
		expect(entry?.reason).toBe("STALE_OBSERVATION")

		emitComposed("p4-stale-receipt", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: String(entry?.readiness ?? ""),
			readinessReason: String(entry?.reason ?? ""),
		})
	})

	it("p4-revoked-owner: revoking the owner makes the genuinely produced observation unusable while the invocation counters are CONSERVED", async () => {
		const { underTest, entry: producedEntry, identity, producerPhaseDelta } = await produceRealObservation({})
		expect(observationCountFor(underTest.provider, identity)).toBe(1)
		const revoked = underTest.provider.revokeOwner("aa0531c1-owner")
		expect(revoked).toBeGreaterThanOrEqual(1)
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)

		const readiness = await consumerReadiness(underTest, identity)
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("NO_TRUSTED_OBSERVATION")

		// `acceptedDelta` is the MEASURED producer-phase change. The revocation
		// filter runs AFTER producing and is a different phase, so the current
		// offered count of zero is never reported as the earlier delta.
		emitComposed("p4-revoked-owner", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p4-config-revision-changed: a TRUSTED CONFIGURATION REVISION change invalidates the produced observation", async () => {
		let revision = "profile:rev-1"
		const provider = makeProvider({ resolveConfigurationRevision: () => revision })
		const {
			underTest,
			entry: producedEntry,
			identity,
			producerPhaseDelta,
		} = await produceRealObservation({
			provider,
		})
		expect(observationCountFor(underTest.provider, identity)).toBe(1)

		revision = "profile:rev-2"
		expect(underTest.provider.getObservations() ?? []).toHaveLength(0)

		const readiness = await consumerReadiness(underTest, identity)
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("NO_TRUSTED_OBSERVATION")

		emitComposed("p4-config-revision-changed", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p4-read-no-new-launch: reading the readiness AFTER a positive receipt launches NOTHING and accepts NOTHING new", async () => {
		const { underTest, identity } = await produceRealObservation({})
		const attemptsAfterProduce = attemptsFor(identity)
		const startsAfterProduce = sentinelCount(underTest.sentinelFor(identity))
		expect(attemptsAfterProduce).toBe(1)
		expect(startsAfterProduce).toBe(1)

		// MEASURED read-phase baseline. The offered observation IDENTITY is
		// conserved too, so a same-cardinality REPLACEMENT is not mistaken for a
		// conserved state; the record call-through rules out a hidden record try.
		const offeredBeforeRead = observationCountFor(underTest.provider, identity)
		const observationBeforeRead = underTest.provider
			.getObservations()
			?.find((entry) => (entry as { tool?: string }).tool === identity)
		const recordsBeforeRead = recordLog.length

		// Repeated reads of the provider and of the real consumer.
		for (let i = 0; i < 3; i += 1) {
			expect(observationCountFor(underTest.provider, identity)).toBe(1)
		}
		const readiness = await consumerReadiness(underTest, identity)
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the receipt is conserved on
		// the provider; the ordinary terminal route withholds its readiness.
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")

		// A prior valid receipt is NOT a new invocation.
		expect(attemptsFor(identity)).toBe(attemptsAfterProduce)
		expect(sentinelCount(underTest.sentinelFor(identity))).toBe(startsAfterProduce)

		// The offered observation identity is the SAME object after the reads.
		const observationAfterRead = underTest.provider
			.getObservations()
			?.find((entry) => (entry as { tool?: string }).tool === identity)
		expect(observationAfterRead).toBe(observationBeforeRead)
		expect(recordLog.length).toBe(recordsBeforeRead)

		emitComposed("p4-read-no-new-launch", {
			// The read action performs NO producer check at all: this is the
			// categorical NOT_APPLICABLE. `recorded=false` is supported by the
			// observed absence of any record attempt at this seam.
			outcome: "NOT_APPLICABLE",
			reason: "not_applicable",
			recorded: recordLog.length > recordsBeforeRead,
			attempted: attemptsFor(identity) - attemptsAfterProduce,
			started: sentinelCount(underTest.sentinelFor(identity)) - startsAfterProduce,
			acceptedDelta: observationCountFor(underTest.provider, identity) - offeredBeforeRead,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})
})

/** C1-P5 — AUTOMATIC / RECOVERY BOUNDARY. */
describe("AA-05-31-C1 P5 — automatic and recovery boundary", () => {
	it("p5-construction-no-launch: constructing the producer and registering the consumer launches nothing and records nothing", async () => {
		attemptLog.length = 0
		recordLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)

		// MEASURED construction baseline, taken at the real provider creation
		// boundary: offered observations, attempts, fixture starts and record
		// attempts immediately BEFORE the ordinary runtime construction runs.
		const offeredBefore = observationCountFor(underTest.provider, "bun")
		const attemptsBefore = attemptsFor("bun")
		const startsBefore = sentinelCount(sentinel)
		const recordsBefore = recordLog.length

		// Construction + ordinary runtime registration only.
		const tool = await buildRunCommandsTool(underTest.provider, createFakeTerminalProcess(failingTerminal("bun")))
		expect(tool.name).toBe("run_commands")
		// The represented diagnostic read is part of the same measured boundary.
		const readiness = await consumerReadiness(underTest, "bun")
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("NO_TRUSTED_OBSERVATION")

		// The expected zeros are ASSERTIONS only; the emitted values are measured.
		expect(attemptsFor("bun")).toBe(attemptsBefore)
		expect(sentinelCount(sentinel)).toBe(startsBefore)
		expect(observationCountFor(underTest.provider, "bun")).toBe(offeredBefore)
		expect(recordLog.length).toBe(recordsBefore)

		emitComposed("p5-construction-no-launch", {
			// Construction performs NO producer check: categorical NOT_APPLICABLE.
			outcome: "NOT_APPLICABLE",
			reason: "not_applicable",
			recorded: recordLog.length > recordsBefore,
			attempted: attemptsFor("bun") - attemptsBefore,
			started: sentinelCount(sentinel) - startsBefore,
			acceptedDelta: observationCountFor(underTest.provider, "bun") - offeredBefore,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p5-status-read-no-launch: an ordinary status read with no observation launches nothing and reports UNKNOWN plus one operator next step", async () => {
		attemptLog.length = 0
		recordLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)

		// MEASURED baseline immediately BEFORE the represented status read.
		const offeredBefore = observationCountFor(underTest.provider, "bun")
		const attemptsBefore = attemptsFor("bun")
		const startsBefore = sentinelCount(sentinel)
		const recordsBefore = recordLog.length

		const status = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: underTest.context,
			observations: underTest.provider.getObservations(),
			now: Date.now(),
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry?.readiness).toBe("UNKNOWN")
		expect(entry?.reason).toBe("NO_TRUSTED_OBSERVATION")
		expect(String(entry?.nextStep ?? "").length).toBeGreaterThan(0)

		// The expected zeros are ASSERTIONS only; the emitted values are measured.
		expect(attemptsFor("bun")).toBe(attemptsBefore)
		expect(sentinelCount(sentinel)).toBe(startsBefore)
		expect(observationCountFor(underTest.provider, "bun")).toBe(offeredBefore)
		expect(recordLog.length).toBe(recordsBefore)

		emitComposed("p5-status-read-no-launch", {
			// A status read performs NO producer check: categorical NOT_APPLICABLE.
			outcome: "NOT_APPLICABLE",
			reason: "not_applicable",
			recorded: recordLog.length > recordsBefore,
			attempted: attemptsFor("bun") - attemptsBefore,
			started: sentinelCount(sentinel) - startsBefore,
			acceptedDelta: observationCountFor(underTest.provider, "bun") - offeredBefore,
			readiness: String(entry?.readiness ?? ""),
			readinessReason: String(entry?.reason ?? ""),
		})
	})

	it("p5-unrelated-failing-command: an unrelated failing lookup-like command launches no verification and conserves its own outcome", async () => {
		attemptLog.length = 0
		recordLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)

		const tool = await buildRunCommandsTool(underTest.provider, createFakeTerminalProcess(failingTerminal("bun")))

		// MEASURED baseline immediately BEFORE the unrelated ordinary command.
		const offeredBefore = observationCountFor(underTest.provider, "bun")
		const attemptsBefore = attemptsFor("bun")
		const startsBefore = sentinelCount(sentinel)
		const recordsBefore = recordLog.length

		const output = await runThroughTool(tool, "bun -e 'process.exit(1)'")
		// The command's OWN outcome is conserved (a command outcome is not readiness).
		expect(output).toContain("127")
		const readiness = parseReadiness(readinessLine(output, "bun"))
		expect(readiness.verdict).toBe("UNKNOWN")

		// The expected zeros are ASSERTIONS only; the emitted values are measured.
		expect(attemptsFor("bun")).toBe(attemptsBefore)
		expect(sentinelCount(sentinel)).toBe(startsBefore)
		expect(observationCountFor(underTest.provider, "bun")).toBe(offeredBefore)
		expect(recordLog.length).toBe(recordsBefore)

		emitComposed("p5-unrelated-failing-command", {
			// An ordinary command performs NO producer check: NOT_APPLICABLE.
			outcome: "NOT_APPLICABLE",
			reason: "not_applicable",
			recorded: recordLog.length > recordsBefore,
			attempted: attemptsFor("bun") - attemptsBefore,
			started: sentinelCount(sentinel) - startsBefore,
			acceptedDelta: observationCountFor(underTest.provider, "bun") - offeredBefore,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p5-readiness-not-admission: a withheld readiness does NOT authorise or alter an ordinary command outcome", async () => {
		const { underTest, entry: producedEntry, identity, producerPhaseDelta } = await produceRealObservation({})
		const readiness = await consumerReadiness(underTest, identity)
		// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the ordinary foreground
		// terminal route withholds its readiness (the receipt is conserved).
		expect(readiness.verdict).toBe("UNKNOWN")
		expect(readiness.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
		// The ordinary terminal fixture still reports its OWN failing outcome.
		expect(readiness.ordinaryExit).toBe("127")

		// `ordinaryExit` is the SEPARATE ordinary terminal fixture's own exit
		// code, delivered by the registered consumer. It is NOT evidence that
		// ordinary admission or native execution success was verified here.
		emitComposed("p5-readiness-not-admission", {
			outcome: producedEntry.outcome,
			reason: producedEntry.reason,
			recorded: producedEntry.recorded,
			attempted: attemptsFor(identity),
			started: sentinelCount(underTest.sentinelFor(identity)),
			acceptedDelta: producerPhaseDelta,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
			ordinaryExit: readiness.ordinaryExit,
		})
	})
})

/** C1-P6 — COUNTER SENSITIVITY AND OBSERVATION CONSERVATION. */
describe("AA-05-31-C1 P6 — counter sensitivity and observation conservation", () => {
	it("p6-positive-counters: the positive branch's exact attempted/started/accepted-record values are measured independently", async () => {
		attemptLog.length = 0
		const underTest = makeProducer({ workspaceTrusted: true })
		const sentinel = underTest.sentinelFor("bun")
		writeFixtureTool(underTest.fixtureDir, "bun", VERSION_BODY, sentinel)
		const before = observationCountFor(underTest.provider, "bun")
		const result = await underTest.producer.verify(authorize(underTest, ["bun"]))
		const after = observationCountFor(underTest.provider, "bun")
		const entry = requireIdentityResult(result, "bun")
		const readiness = await consumerReadiness(underTest, "bun")

		expect(attemptsFor("bun")).toBe(1)
		expect(sentinelCount(sentinel)).toBe(1)
		expect(after - before).toBe(1)

		emitComposed("p6-positive-counters", {
			outcome: entry.outcome,
			reason: entry.reason,
			recorded: entry.recorded,
			attempted: attemptsFor("bun"),
			started: sentinelCount(sentinel),
			acceptedDelta: after - before,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})

	it("p6-refusal-counters: the refused branch measures exactly zero attempt, zero start and zero accepted record", async () => {
		const fields = await gateRefusalCase("p6-refusal-counters", { trusted: false })
		expect(fields.attempted).toBe(0)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(0)
		expect(fields.outcome).toBe("VERIFICATION_REFUSED")
	})

	it("p6-absence-counters: the absence branch measures exactly one attempt, zero start and one accepted record", async () => {
		const fields = await composedCase("p6-absence-counters", { fixtureBody: undefined })
		expect(fields.attempted).toBe(1)
		expect(fields.started).toBe(0)
		expect(fields.acceptedDelta).toBe(1)
		expect(fields.outcome).toBe("OBSERVED_UNAVAILABLE")
	})

	it("p6-repeat-read-conserved: repeated status reads after a positive receipt conserve every measured counter", async () => {
		const { underTest, identity } = await produceRealObservation({})
		const attemptsBefore = attemptsFor(identity)
		const startsBefore = sentinelCount(underTest.sentinelFor(identity))
		const offeredBefore = observationCountFor(underTest.provider, identity)
		// The offered observation IDENTITY is conserved across the reads, so the
		// zero delta cannot hide a same-cardinality replacement; the record
		// call-through rules out a hidden record attempt.
		const observationBeforeReads = underTest.provider
			.getObservations()
			?.find((entry) => (entry as { tool?: string }).tool === identity)
		const recordsBeforeReads = recordLog.length
		// The LAST REAL READ is retained: `readiness`/`readinessReason` are the
		// consumer's returned tokens, never a hardcoded success pair.
		let readiness: { verdict: string; reason: string } = { verdict: "", reason: "" }

		for (let i = 0; i < 2; i += 1) {
			readiness = await consumerReadiness(underTest, identity)
			// AA-05-32-C3-C2 W2 — ROUTE WITHHOLDING control: the receipt is conserved
			// on the provider and the read is conserved (no attempt/start/intake
			// below); the ordinary terminal route withholds its readiness.
			expect(readiness.verdict).toBe("UNKNOWN")
			expect(readiness.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
		}

		expect(attemptsFor(identity)).toBe(attemptsBefore)
		expect(sentinelCount(underTest.sentinelFor(identity))).toBe(startsBefore)
		expect(observationCountFor(underTest.provider, identity)).toBe(offeredBefore)
		const observationAfterReads = underTest.provider
			.getObservations()
			?.find((entry) => (entry as { tool?: string }).tool === identity)
		expect(observationAfterReads).toBe(observationBeforeReads)

		emitComposed("p6-repeat-read-conserved", {
			// A repeated status read performs NO producer check: NOT_APPLICABLE.
			outcome: "NOT_APPLICABLE",
			reason: "not_applicable",
			recorded: recordLog.length > recordsBeforeReads,
			attempted: attemptsFor(identity) - attemptsBefore,
			started: sentinelCount(underTest.sentinelFor(identity)) - startsBefore,
			acceptedDelta: observationCountFor(underTest.provider, identity) - offeredBefore,
			readiness: readiness.verdict,
			readinessReason: readiness.reason,
		})
	})
})
