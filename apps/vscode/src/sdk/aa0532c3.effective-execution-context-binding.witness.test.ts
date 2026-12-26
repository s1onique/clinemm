/**
 * ACT-CLINEMM-AA-05-32-C3-EFFECTIVE-EXECUTION-CONTEXT-DI-AND-READINESS-BINDING-01
 *
 * W1 — NORMATIVE FAILING WITNESS for the effective execution-context binding.
 *
 * Every observation is produced by a REAL incumbent production seam:
 *   - the REAL bounded verification producer (`createToolchainVerificationProducer`),
 *     whose fixed check is the incumbent `execFile(shell:false)` boundary;
 *   - a host-minted operator authorization
 *     (`mintOperatorToolchainVerificationAuthorization`);
 *   - the REAL host-owned trusted observation provider
 *     (`createHostToolchainReadinessObservationProvider`), and
 *   - the REAL context-bound readiness consumer
 *     (`deriveContextBoundToolchainReadiness`).
 *
 * WHAT IS MEASURED (never assigned)
 * ---------------------------------
 *   attempts       the ACTUAL number of fixed-check child-process CALLS on the
 *                  incumbent `node:child_process` seam (a test-only call-through
 *                  counter that delegates to the real implementation). An ENOENT
 *                  resolution failure IS an attempt with no child start.
 *   starts         the ACTUAL fixture child-START count, read from the fixture's
 *                  own append-only launch sentinel. Configured and ambient
 *                  environments point PATH at DIFFERENT inert fixture
 *                  directories, so WHICH child started is independently visible.
 *   acceptedDelta  the ACTUAL change in the provider's offered observations.
 *
 * ISOLATION: no process-global environment is mutated. The AMBIENT environment
 * is the one this runner was launched with; CONFIGURED environments are ordinary
 * values passed through the producer's own `resolveChildEnvironment` seam.
 * Fixtures are inert `/bin/sh` scripts under a runner-supplied temp root.
 *
 * Rows (`AA0532C3_OBS|...`) are emitted ONLY when `AA0532C3_OUT` is set and only
 * from values measured above.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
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

/** TEST-ONLY call-through attempt log on the incumbent child-process seam. */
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

function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0532C3_OUT
	if (!out) return
	const line = `AA0532C3_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

const NOW = 1800000000000
const ownerId = "owner-c3"
const rev = "cfg:rev-c3"

/** The ONE declared label set shared by every environment in this witness. */
const declaredContext: ToolchainExecutionContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:inert-c3",
	configurationRevision: rev,
}

/** One inert fixture: a `/bin/sh` script recording its own start. */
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

/** ONLY PATH: an explicitly bound environment, minimal so ambient inheritance is visible. */
function environmentFor(fixture: Fixture): NodeJS.ProcessEnv {
	return { PATH: fixture.directory }
}

function attemptsOnIdentity(): number {
	return attemptLog.filter((entry) => entry.file === "node" && entry.argv.join(" ") === "--version").length
}

let fixtureRoot = ""
let runnerSuppliedRoot = false
let ambient: Fixture
let configuredA: Fixture
let configuredGarbage: Fixture
let configuredAbsent: Fixture
let allFixtures: readonly Fixture[] = []

function snapshotStarts(): Record<string, number> {
	const counts: Record<string, number> = {}
	for (const fixture of allFixtures) counts[fixture.name] = startCount(fixture)
	return counts
}

function deltaStarts(before: Record<string, number>, after: Record<string, number>): Record<string, number> {
	const delta: Record<string, number> = {}
	for (const key of Object.keys(after)) delta[key] = after[key] - before[key]
	return delta
}

function startedSummary(started: Readonly<Record<string, number>>): string {
	return allFixtures.map((fixture) => `${fixture.name}:${started[fixture.name] ?? 0}`).join(",")
}

function totalStarts(started: Readonly<Record<string, number>>): number {
	return Object.values(started).reduce((sum, value) => sum + value, 0)
}

interface Outcome {
	readonly executed: boolean
	readonly outcome: string
	readonly recorded: boolean
	readonly reason: string
	readonly attempts: number
	readonly started: Readonly<Record<string, number>>
	readonly totalStarts: number
	readonly acceptedDelta: number
	readonly returnedContext: ToolchainExecutionContext | undefined
	readonly consumerReadiness: string
	readonly consumerReason: string
}

interface RunInput {
	readonly resolveChildEnvironment?: () => NodeJS.ProcessEnv | undefined
	readonly consumerContext?: ToolchainExecutionContext
	readonly tools?: readonly string[]
	readonly provider?: ReturnType<typeof createHostToolchainReadinessObservationProvider>
}

async function runCase(input: RunInput = {}): Promise<Outcome> {
	const provider =
		input.provider ??
		createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
	const before = snapshotStarts()
	const attemptsBefore = attemptsOnIdentity()
	const intakeBefore = provider.getObservations()?.length ?? 0
	const tools = input.tools ?? ["node"]
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => declaredContext,
		now: () => NOW,
		...(input.resolveChildEnvironment !== undefined ? { resolveChildEnvironment: input.resolveChildEnvironment } : {}),
	})
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools,
		context: declaredContext,
		now: NOW,
	})
	const result = await producer.verify(authorization)
	const after = snapshotStarts()
	const attempts = attemptsOnIdentity() - attemptsBefore
	const intakeAfter = provider.getObservations()?.length ?? 0
	const entry = result.results[0]
	const consumerContext = input.consumerContext ?? result.context ?? declaredContext
	const status = deriveContextBoundToolchainReadiness({
		tools,
		context: consumerContext,
		observations: provider.getObservations() ?? [],
		now: NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	})
	const started = deltaStarts(before, after)
	return {
		executed: result.executed,
		outcome: entry?.outcome ?? "NO_ENTRY",
		recorded: entry?.recorded ?? false,
		reason: entry?.reason ?? "NO_REASON",
		attempts,
		started,
		totalStarts: totalStarts(started),
		acceptedDelta: intakeAfter - intakeBefore,
		returnedContext: result.context,
		consumerReadiness: status.entries[0]?.readiness ?? "NO_ENTRY",
		consumerReason: status.entries[0]?.reason ?? "NO_REASON",
	}
}

beforeAll(() => {
	// ACT-CLINEMM-AA-05-32-C3-C1 (F05): the fixture root is OWNED BY THIS SUITE.
	//
	// The incumbent disposable-fixture practice (aa0524c2 / aa0527c1 / aa0531c1)
	// is a private `mkdtempSync` directory removed in `afterAll`. The previous
	// requirement that a runner export `AA0532C3_FIXTURE_ROOT` made the DEFAULT
	// repository Vitest invocation throw in `beforeAll` before a single case
	// ran, so none of these eight cases was ever executed by ordinary runs.
	// A runner-supplied root is still honoured when it IS set (it then becomes
	// runner-owned and is not removed here); otherwise the suite creates and
	// owns its own disposable root.
	const suppliedRoot = process.env.AA0532C3_FIXTURE_ROOT
	runnerSuppliedRoot = suppliedRoot !== undefined && suppliedRoot.length > 0
	fixtureRoot = runnerSuppliedRoot ? (suppliedRoot as string) : fs.mkdtempSync(path.join(os.tmpdir(), "aa0532c3-fixture-"))
	fs.mkdirSync(fixtureRoot, { recursive: true })
	ambient = createFixture(fixtureRoot, "ambient", "echo v1.2.3-ambient")
	configuredA = createFixture(fixtureRoot, "configured-a", "echo v1.2.3-configureda")
	configuredGarbage = createFixture(fixtureRoot, "configured-garbage", "echo not-an-identity-banner")
	configuredAbsent = {
		name: "configured-absent",
		directory: path.join(fixtureRoot, "configured-absent"),
		startLog: "",
	}
	fs.mkdirSync(configuredAbsent.directory, { recursive: true })
	allFixtures = [ambient, configuredA, configuredGarbage]
})

afterAll(() => {
	try {
		fs.rmSync(fixtureRoot, { recursive: true, force: true })
	} catch {
		// bounded cleanup only; nothing is asserted about it
	}
})

describe("aa0532c3 W1-R1 — a resolver failure must not select another child", () => {
	it("r1-env-isolation: no fixture directory is reachable through the inherited PATH", () => {
		const segments = (process.env.PATH ?? "").split(path.delimiter)
		const ambientReachable = segments.includes(ambient.directory)
		const configuredReachable = segments.includes(configuredA.directory)
		emitRow("r1-env-isolation", {
			ambientOnInheritedPath: ambientReachable,
			configuredDirOnInheritedPath: configuredReachable,
			fixtureDirsDistinct: ambient.directory !== configuredA.directory,
		})
		// ACT-CLINEMM-AA-05-32-C3-C1 (F05) — SUPERSEDED ASSERTION, RETAINED SEMANTICS.
		//
		// The original case asserted `ambientOnInheritedPath === true`, which
		// ENCODED A RUNNER-SUPPLIED SETUP: the C3 runner put its fixture root on
		// the inherited PATH. Under the DEFAULT repository Vitest invocation that
		// premise cannot hold, and satisfying it would require MUTATING THE GLOBAL
		// PATH — which this ACT explicitly forbids ("Avoid global PATH mutation").
		//
		// The expectation is therefore independently refuted for the default
		// invocation and the MINIMUM assertion is revised: the measured fact this
		// case establishes is that NEITHER fixture directory is reachable through
		// the inherited PATH, so a resolver fallback could not silently start a
		// fixture child here. The non-vacuous positive replacement is the sibling
		// `r1-explicit-control` case (a configured environment really starts its
		// OWN fixture child and the observation is accepted), and the fallback
		// discriminators remain non-vacuous because they assert measured
		// `attempts === 0` at the child-process seam — an ambient fallback would
		// HAVE to issue an attempt, whether or not the executable resolves.
		expect(ambientReachable).toBe(false)
		expect(configuredReachable).toBe(false)
		expect(ambient.directory).not.toBe(configuredA.directory)
	})

	it("r1-explicit-control: an explicit environment starts ONLY its own child and is accepted", async () => {
		const outcome = await runCase({ resolveChildEnvironment: () => environmentFor(configuredA) })
		emitRow("r1-explicit-control", {
			executed: outcome.executed,
			outcome: outcome.outcome,
			recorded: outcome.recorded,
			reason: outcome.reason,
			attempts: outcome.attempts,
			started: startedSummary(outcome.started),
			acceptedDelta: outcome.acceptedDelta,
			consumerReadiness: outcome.consumerReadiness,
		})
		expect(outcome.attempts).toBe(1)
		expect(outcome.started[configuredA.name]).toBe(1)
		expect(outcome.started[ambient.name]).toBe(0)
		expect(outcome.outcome).toBe("VERIFIED_AVAILABLE")
		expect(outcome.recorded).toBe(true)
		expect(outcome.acceptedDelta).toBe(1)
		expect(outcome.consumerReadiness).toBe("KNOWN_AVAILABLE")
	})

	it("r1-throwing-resolver: a throwing configured resolver refuses with zero attempts, zero starts and zero accepted observations", async () => {
		const outcome = await runCase({
			resolveChildEnvironment: () => {
				throw new Error("configured execution environment unavailable")
			},
		})
		emitRow("r1-throwing-resolver", {
			executed: outcome.executed,
			outcome: outcome.outcome,
			recorded: outcome.recorded,
			reason: outcome.reason,
			attempts: outcome.attempts,
			started: startedSummary(outcome.started),
			acceptedDelta: outcome.acceptedDelta,
			consumerReadiness: outcome.consumerReadiness,
		})
		expect(outcome.attempts).toBe(0)
		expect(outcome.totalStarts).toBe(0)
		expect(outcome.acceptedDelta).toBe(0)
		expect(outcome.recorded).toBe(false)
		expect(outcome.outcome).not.toBe("VERIFIED_AVAILABLE")
		expect(outcome.consumerReadiness).not.toBe("KNOWN_AVAILABLE")
	})

	it("r1-undefined-resolver: an undefined configured environment refuses with zero attempts, zero starts and zero accepted observations", async () => {
		const outcome = await runCase({ resolveChildEnvironment: () => undefined })
		emitRow("r1-undefined-resolver", {
			executed: outcome.executed,
			outcome: outcome.outcome,
			recorded: outcome.recorded,
			reason: outcome.reason,
			attempts: outcome.attempts,
			started: startedSummary(outcome.started),
			acceptedDelta: outcome.acceptedDelta,
			consumerReadiness: outcome.consumerReadiness,
		})
		expect(outcome.attempts).toBe(0)
		expect(outcome.totalStarts).toBe(0)
		expect(outcome.acceptedDelta).toBe(0)
		expect(outcome.recorded).toBe(false)
		expect(outcome.outcome).not.toBe("VERIFIED_AVAILABLE")
		expect(outcome.consumerReadiness).not.toBe("KNOWN_AVAILABLE")
	})

	it("r1-absent-resolver: with NO execution-context binding declared the producer must not start a foreign child or record a positive", async () => {
		const outcome = await runCase()
		emitRow("r1-absent-resolver", {
			executed: outcome.executed,
			outcome: outcome.outcome,
			recorded: outcome.recorded,
			reason: outcome.reason,
			attempts: outcome.attempts,
			started: startedSummary(outcome.started),
			acceptedDelta: outcome.acceptedDelta,
			consumerReadiness: outcome.consumerReadiness,
		})
		expect(outcome.attempts).toBe(0)
		expect(outcome.totalStarts).toBe(0)
		expect(outcome.acceptedDelta).toBe(0)
		expect(outcome.recorded).toBe(false)
		expect(outcome.consumerReadiness).not.toBe("KNOWN_AVAILABLE")
	})

	it("r1-control-unknown-identity: an unknown tool identity launches nothing", async () => {
		const outcome = await runCase({
			resolveChildEnvironment: () => environmentFor(configuredA),
			tools: ["totally-unknown-tool"],
		})
		emitRow("r1-control-unknown-identity", {
			outcome: outcome.outcome,
			reason: outcome.reason,
			attempts: outcome.attempts,
			totalStarts: outcome.totalStarts,
			acceptedDelta: outcome.acceptedDelta,
		})
		expect(outcome.reason).toBe("unknown_tool_identity")
		expect(outcome.totalStarts).toBe(0)
		expect(outcome.acceptedDelta).toBe(0)
	})
})

describe("aa0532c3 W1-R2 — a retained receipt must not cross an effective-context boundary", () => {
	it("r2-equal-label-cross-context: a receipt recorded in environment A must not promote the label-identical environment B", async () => {
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})

		// A — a real positive observation in the explicit environment A.
		const a = await runCase({ provider, resolveChildEnvironment: () => environmentFor(configuredA) })
		expect(a.started[configuredA.name]).toBe(1)
		expect(a.acceptedDelta).toBe(1)

		// B — a DIFFERENT explicit environment with IDENTICAL declared labels that
		// genuinely fails its fixed check (a non-identity banner: no observation is
		// recorded for B and no freshly positive B observation is substituted).
		const b = await runCase({ provider, resolveChildEnvironment: () => environmentFor(configuredGarbage) })
		expect(b.started[configuredGarbage.name]).toBe(1)
		expect(b.acceptedDelta).toBe(0)
		expect(b.recorded).toBe(false)
		expect(b.outcome).toBe("VERIFICATION_INCONCLUSIVE")

		const contextB = b.returnedContext ?? declaredContext
		const contextA = a.returnedContext ?? declaredContext

		// THE NORMATIVE ASSERTION: consuming A's RETAINED receipt for B's effective
		// execution context must NOT yield a positive readiness.
		const forB = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: contextB,
			observations: provider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const forA = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: contextA,
			observations: provider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})

		emitRow("r2-equal-label-cross-context", {
			startedA: startedSummary(a.started),
			startedB: startedSummary(b.started),
			acceptedDeltaA: a.acceptedDelta,
			acceptedDeltaB: b.acceptedDelta,
			readinessForA: forA.entries[0]?.readiness ?? "NO_ENTRY",
			reasonForA: forA.entries[0]?.reason ?? "NO_REASON",
			readinessForB: forB.entries[0]?.readiness ?? "NO_ENTRY",
			reasonForB: forB.entries[0]?.reason ?? "NO_REASON",
			labelsIdentical:
				contextA.environment === contextB.environment &&
				contextA.packageIdentity === contextB.packageIdentity &&
				contextA.configurationRevision === contextB.configurationRevision,
		})

		// The positive control: A's OWN context stays eligible while fresh.
		expect(forA.entries[0]?.readiness).toBe("KNOWN_AVAILABLE")
		// The defect: A's retained receipt must not make B KNOWN_AVAILABLE.
		expect(forB.entries[0]?.readiness).not.toBe("KNOWN_AVAILABLE")
	})

	it("r2-absent-b-control: B's own genuine absence is an OBSERVED absence, not A's positive", async () => {
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const outcome = await runCase({ provider, resolveChildEnvironment: () => environmentFor(configuredAbsent) })
		emitRow("r2-absent-b-control", {
			executed: outcome.executed,
			outcome: outcome.outcome,
			reason: outcome.reason,
			attempts: outcome.attempts,
			totalStarts: outcome.totalStarts,
			recorded: outcome.recorded,
			consumerReadiness: outcome.consumerReadiness,
		})
		// An ENOENT resolution failure IS an attempt with no child start.
		expect(outcome.attempts).toBe(1)
		expect(outcome.totalStarts).toBe(0)
		expect(outcome.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(outcome.recorded).toBe(true)
		expect(outcome.consumerReadiness).toBe("KNOWN_UNAVAILABLE")
	})
})
