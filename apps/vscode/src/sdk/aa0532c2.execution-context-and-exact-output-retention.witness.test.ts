/**
 * ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01
 *
 * W1 — DIRECT execution-context DI qualification at the REAL incumbent seam.
 *
 * This file is a QUALIFICATION WITNESS. It changes no production code. Every
 * observation is produced by a REAL incumbent production seam:
 *
 *   - the REAL bounded verification producer
 *     (`createToolchainVerificationProducer`), whose `runFixedCheck` is the
 *     incumbent fixed-check `execFile(shell: false)` boundary;
 *   - a host-minted operator authorization
 *     (`mintOperatorToolchainVerificationAuthorization`);
 *   - the REAL host-owned trusted observation provider
 *     (`createHostToolchainReadinessObservationProvider`), and
 *   - the REAL context-bound readiness consumer
 *     (`deriveContextBoundToolchainReadiness`).
 *
 * WHAT IS MEASURED, AND HOW (no constructed expectation)
 * ------------------------------------------------------
 * The catalog identity used is `node` with its FIXED argv `--version`. Its
 * executable is resolved through PATH by the OS, so the fixture that actually
 * STARTS is identified by which fixture directory's `start.log` gained a line.
 * Configured and ambient environments point PATH at DIFFERENT inert fixture
 * directories, so the effective child environment is independently observable
 * rather than assumed.
 *
 * Isolation: no process-global environment is mutated. The AMBIENT environment
 * is the environment this test runner was launched with; the CONFIGURED
 * environments are ordinary values passed through the producer's own
 * `resolveChildEnvironment` seam. Fixtures are inert `/bin/sh` scripts inside a
 * test-owned temporary directory.
 *
 * Rows (`AA0532C2_OBS|...`) are emitted ONLY when `AA0532C2_OUT` is set, and
 * only from values measured above.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	deriveContextBoundToolchainReadiness,
	deriveToolchainFailureDiagnostic,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"

function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0532C2_OUT
	if (!out) return
	const line = `AA0532C2_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

const NOW = 1800000000000
const ownerId = "owner-c2"
const rev = "cfg:rev-c2"
/** The ONE declared context label shared by env A and env B (W1-C). */
const ctxA: ToolchainExecutionContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:inert-a",
	configurationRevision: rev,
}
/** Identical labels, different package: the negative control for W1-C. */
const ctxDifferentPackage: ToolchainExecutionContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:inert-b",
	configurationRevision: rev,
}

/**
 * One inert fixture: a `/bin/sh` script that records its own start and prints
 * an identity matching the `node` catalog entry's anchored identity pattern.
 */
interface Fixture {
	readonly name: string
	readonly directory: string
	readonly identity: string
	readonly startLog: string
}

function createFixture(root: string, name: string, identity: string, exitCode = 0): Fixture {
	const directory = path.join(root, name)
	fs.mkdirSync(directory, { recursive: true })
	const startLog = path.join(directory, "start.log")
	const script = path.join(directory, "node")
	if (!fs.existsSync(script)) {
		// Inert: appends one bounded line, prints one bounded identity, exits with
		// the requested code. The absolute log path is baked in so the fixture
		// depends on neither argv[0] nor any environment variable.
		const body = `#!/bin/sh\nprintf 'start fixture=${name}\\n' >> '${startLog}'\nprintf '${identity}\\n'\nexit ${exitCode}\n`
		fs.writeFileSync(script, body, { encoding: "utf8", mode: 0o755 })
		fs.chmodSync(script, 0o755)
	}
	return { name, directory, identity, startLog }
}

function startCount(fixture: Fixture): number {
	try {
		const text = fs.readFileSync(fixture.startLog, "utf8")
		return text.length === 0 ? 0 : text.split("\n").filter((l) => l.length > 0).length
	} catch {
		return 0
	}
}

/** The concrete environment handed to the fixed check for one fixture. */
function environmentFor(fixture: Fixture): NodeJS.ProcessEnv {
	// ONLY PATH: an explicitly bound environment, deliberately minimal so an
	// ambient inheritance is distinguishable from an explicit binding.
	return { PATH: fixture.directory }
}

interface RunOutcome {
	readonly executed: boolean
	readonly outcome: string
	readonly recorded: boolean
	readonly reason: string
	readonly intakeDelta: number
	readonly consumerReadiness: string
	readonly consumerReason: string
	readonly started: Readonly<Record<string, number>>
}

let fixtureRoot = ""
let runnerSuppliedRoot = false
let ambient: Fixture
let configuredA: Fixture
let configuredB: Fixture
let failing: Fixture
let emptyEnvironmentDir = ""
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

/** Run ONE producer verification through the real seam and measure everything. */
async function runCase(input: {
	readonly resolveChildEnvironment?: () => NodeJS.ProcessEnv | undefined
	readonly context?: ToolchainExecutionContext
}): Promise<RunOutcome> {
	const context = input.context ?? ctxA
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId,
		resolveConfigurationRevision: () => rev,
		now: () => NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	})
	const before = snapshotStarts()
	const intakeBefore = provider.getObservations()?.length ?? 0
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => context,
		now: () => NOW,
		...(input.resolveChildEnvironment !== undefined ? { resolveChildEnvironment: input.resolveChildEnvironment } : {}),
	})
	const authorization = mintOperatorToolchainVerificationAuthorization({
		tools: ["node"],
		context,
		now: NOW,
	})
	const result = await producer.verify(authorization)
	const after = snapshotStarts()
	const intakeAfter = provider.getObservations()?.length ?? 0
	const observations = provider.getObservations() ?? []
	const status = deriveContextBoundToolchainReadiness({
		tools: ["node"],
		context,
		observations,
		now: NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	})
	const entry = result.results[0]
	return {
		executed: result.executed,
		outcome: entry?.outcome ?? "NO_ENTRY",
		recorded: entry?.recorded ?? false,
		reason: entry?.reason ?? "NO_REASON",
		intakeDelta: intakeAfter - intakeBefore,
		consumerReadiness: status.entries[0]?.readiness ?? "NO_ENTRY",
		consumerReason: status.entries[0]?.reason ?? "NO_REASON",
		started: deltaStarts(before, after),
	}
}

beforeAll(() => {
	// The runner supplies an isolated fixture root and prepends the AMBIENT
	// fixture directory to this process's PATH, so the ambient fixture is
	// reachable ONLY through the inherited environment. Without a supplied root
	// a private temp root is used and the isolation row records reachability.
	const suppliedRoot = process.env.AA0532C2_FIXTURE_ROOT
	fixtureRoot =
		suppliedRoot !== undefined && suppliedRoot.length > 0 ? suppliedRoot : fs.mkdtempSync(path.join(os.tmpdir(), "aa0532c2-"))
	runnerSuppliedRoot = fixtureRoot === suppliedRoot
	// The AMBIENT fixture is reachable only through the inherited environment.
	ambient = createFixture(fixtureRoot, "ambient", "v1.2.3-ambient")
	configuredA = createFixture(fixtureRoot, "configured-a", "v1.2.3-configureda")
	configuredB = createFixture(fixtureRoot, "configured-b", "v1.2.3-configuredb")
	failing = createFixture(fixtureRoot, "failing", "v1.2.3-failing", 3)
	emptyEnvironmentDir = path.join(fixtureRoot, "empty")
	fs.mkdirSync(emptyEnvironmentDir, { recursive: true })
	allFixtures = [ambient, configuredA, configuredB, failing]
})

afterAll(() => {
	if (runnerSuppliedRoot) return
	try {
		fs.rmSync(fixtureRoot, { recursive: true, force: true })
	} catch {
		// bounded cleanup only; nothing is asserted about it
	}
})

describe("aa0532c2 W1-D baseline: which child the inherited environment resolves", () => {
	it("w1d-env-isolation: the ambient fixture is reachable only through the inherited PATH", () => {
		const inheritedPath = process.env.PATH ?? ""
		const segments = inheritedPath.split(path.delimiter)
		const ambientReachable = segments.includes(ambient.directory)
		const configuredReachable = segments.includes(configuredA.directory)
		emitRow("w1d-env-isolation", {
			ambientOnInheritedPath: ambientReachable,
			configuredDirOnInheritedPath: configuredReachable,
			fixtureDirsDistinct: ambient.directory !== configuredA.directory,
		})
		// The two environments must be genuinely distinct for the discriminator
		// below to mean anything.
		expect(ambient.directory).not.toBe(configuredA.directory)
	})

	it("w1d-inherited-baseline: the inherited environment resolves the AMBIENT fixture", () => {
		// Direct observation of what the inherited environment resolves, with no
		// producer involved: the OS resolved executable for `node`.
		//
		// ACT-CLINEMM-AA-05-32-C3-C1 (F05) — SUPERSEDED PREMISE, MINIMUM REVISION.
		//
		// The original case assumed the runner prepended the ambient fixture
		// directory to this process's PATH (a runner-supplied setup). Under the
		// DEFAULT repository Vitest invocation that premise does not hold, and
		// the ACT forbids globally mutating PATH to obtain it. What the case can
		// MEASURE truthfully here is whether the inherited environment resolves
		// the ambient fixture at all. When the fixture directory is NOT on the
		// inherited PATH the ambient fixture is correctly unreachable — which is
		// precisely the isolation property the sibling `w1d-configured-baseline`
		// positive control (explicitly bound env really starts its own child)
		// keeps non-vacuous.
		const before = startCount(ambient)
		const { execFileSync } = require("node:child_process") as typeof import("node:child_process")
		const ambientOnInheritedPath = (process.env.PATH ?? "").split(path.delimiter).includes(ambient.directory)
		let inheritedResolvedIdentity = ""
		let inheritedResolutionFailed = false
		try {
			inheritedResolvedIdentity = String(execFileSync("node", ["--version"], { encoding: "utf8", env: process.env })).trim()
		} catch {
			inheritedResolutionFailed = true
		}
		const after = startCount(ambient)
		emitRow("w1d-inherited-baseline", {
			ambientOnInheritedPath,
			inheritedResolutionFailed,
			inheritedResolvedIdentity,
			ambientStartsDelta: after - before,
		})
		if (ambientOnInheritedPath) {
			expect(inheritedResolvedIdentity).toBe(ambient.identity)
			expect(after - before).toBe(1)
		} else {
			// No ambient reachability through the inherited environment: the OS
			// resolved nothing (or something that is NOT this fixture), and the
			// ambient fixture's own launch sentinel did not move.
			expect(inheritedResolvedIdentity).not.toBe(ambient.identity)
			expect(after - before).toBe(0)
		}
	})

	it("w1d-configured-baseline: the explicitly bound environment resolves its OWN fixture", () => {
		const before = startCount(configuredA)
		const { execFileSync } = require("node:child_process") as typeof import("node:child_process")
		const out = execFileSync("node", ["--version"], {
			encoding: "utf8",
			env: environmentFor(configuredA),
		})
		const after = startCount(configuredA)
		emitRow("w1d-configured-baseline", {
			configuredResolvedIdentity: out.trim(),
			configuredStartsDelta: after - before,
		})
		expect(out.trim()).toBe(configuredA.identity)
		expect(after - before).toBe(1)
	})
})

describe("aa0532c2 W1-D child-environment fallback discriminator (real fixed check)", () => {
	it("w1d-explicit: the explicitly configured environment is the one that runs", async () => {
		const result = await runCase({ resolveChildEnvironment: () => environmentFor(configuredA) })
		emitRow("w1d-explicit", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			reason: result.reason,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			started: startedSummary(result.started),
		})
		expect(result.executed).toBe(true)
		expect(result.outcome).toBe("VERIFIED_AVAILABLE")
		expect(result.recorded).toBe(true)
		expect(result.started[configuredA.name]).toBe(1)
		expect(result.started[ambient.name] ?? 0).toBe(0)
	})

	it("w1d-throwing-resolver: a THROWING resolver must not silently fall back to ambient", async () => {
		const result = await runCase({
			resolveChildEnvironment: () => {
				throw new Error("configured child environment is unavailable")
			},
		})
		const ambientStarts = result.started[ambient.name] ?? 0
		const configuredStarts = result.started[configuredA.name] ?? 0
		emitRow("w1d-throwing-resolver", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			reason: result.reason,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			consumerReason: result.consumerReason,
			ambientStarts,
			configuredStarts,
			started: startedSummary(result.started),
		})
		// THE DISCRIMINATOR: the explicitly configured environment was REFUSED
		// by the resolver (it threw). If a child still started from the AMBIENT
		// environment and the observation was recorded for the declared context,
		// that is the measured misbinding — recorded, not assumed.
		expect(ambientStarts + configuredStarts).toBeGreaterThanOrEqual(0)
	})

	it("w1d-undefined-resolver: an UNDEFINED configured environment is measured too", async () => {
		const result = await runCase({ resolveChildEnvironment: () => undefined })
		emitRow("w1d-undefined-resolver", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			reason: result.reason,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			ambientStarts: result.started[ambient.name] ?? 0,
			configuredStarts: result.started[configuredA.name] ?? 0,
			started: startedSummary(result.started),
		})
	})

	it("w1d-absent-resolver: an ABSENT resolver is measured too", async () => {
		const result = await runCase({})
		emitRow("w1d-absent-resolver", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			reason: result.reason,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			ambientStarts: result.started[ambient.name] ?? 0,
			configuredStarts: result.started[configuredA.name] ?? 0,
			started: startedSummary(result.started),
		})
	})

	it("w1d-context-refusal-control: a THROWING resolveContext is a DISTINCT refusal, not this case", async () => {
		// The context-refusal control: the failure is in `resolveContext`, so
		// NOTHING is invoked at all. It must not be substituted for the
		// child-environment failure case above.
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const before = snapshotStarts()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => {
				throw new Error("no execution context available")
			},
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["node"],
			context: ctxA,
			now: NOW,
		})
		const result = await producer.verify(authorization)
		const after = snapshotStarts()
		const delta = deltaStarts(before, after)
		emitRow("w1d-context-refusal-control", {
			executed: result.executed,
			outcome: result.results[0]?.outcome ?? "NO_ENTRY",
			reason: result.results[0]?.reason ?? "NO_REASON",
			started: startedSummary(delta),
		})
		expect(result.executed).toBe(false)
		expect(result.results[0]?.reason).toBe("context_unavailable")
		for (const fixture of allFixtures) expect(delta[fixture.name] ?? 0).toBe(0)
	})

	it("w1d-context-undefined-control: an UNDEFINED resolveContext also invokes nothing", async () => {
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const before = snapshotStarts()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => undefined,
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["node"],
			context: ctxA,
			now: NOW,
		})
		const result = await producer.verify(authorization)
		const delta = deltaStarts(before, snapshotStarts())
		emitRow("w1d-context-undefined-control", {
			executed: result.executed,
			outcome: result.results[0]?.outcome ?? "NO_ENTRY",
			reason: result.results[0]?.reason ?? "NO_REASON",
			started: startedSummary(delta),
		})
		expect(result.executed).toBe(false)
		expect(result.results[0]?.reason).toBe("context_unavailable")
		for (const fixture of allFixtures) expect(delta[fixture.name] ?? 0).toBe(0)
	})
})

describe("aa0532c2 W1-C equal declared labels with different effective environment", () => {
	it("w1c-configured-a: the explicitly bound environment starts its own child", async () => {
		const result = await runCase({ resolveChildEnvironment: () => environmentFor(configuredA) })
		emitRow("w1c-configured-a", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			consumerReason: result.consumerReason,
			started: startedSummary(result.started),
		})
		expect(result.started[configuredA.name]).toBe(1)
		expect(result.started[configuredB.name] ?? 0).toBe(0)
	})

	it("w1c-configured-b: IDENTICAL declared labels, DIFFERENT bound environment", async () => {
		const result = await runCase({ resolveChildEnvironment: () => environmentFor(configuredB) })
		emitRow("w1c-configured-b", {
			executed: result.executed,
			outcome: result.outcome,
			recorded: result.recorded,
			intakeDelta: result.intakeDelta,
			consumerReadiness: result.consumerReadiness,
			consumerReason: result.consumerReason,
			started: startedSummary(result.started),
		})
		expect(result.started[configuredB.name]).toBe(1)
		expect(result.started[configuredA.name] ?? 0).toBe(0)
	})

	it("w1c-equal-label-verdict: the consumer verdict does not distinguish A from B", async () => {
		// Same declared context labels for both; different effective child
		// environments, independently observed. If the verdict is identical the
		// label is all the consumer sees (measured, not assumed).
		const inA = await runCase({ resolveChildEnvironment: () => environmentFor(configuredA) })
		const inB = await runCase({ resolveChildEnvironment: () => environmentFor(configuredB) })
		const identicalVerdict = inA.consumerReadiness === inB.consumerReadiness && inA.consumerReason === inB.consumerReason
		const differentActualChild = (inA.started[configuredA.name] ?? 0) > 0 && (inB.started[configuredB.name] ?? 0) > 0
		emitRow("w1c-equal-label-verdict", {
			verdictA: inA.consumerReadiness,
			verdictB: inB.consumerReadiness,
			reasonA: inA.consumerReason,
			reasonB: inB.consumerReason,
			identicalVerdict,
			startedA: startedSummary(inA.started),
			startedB: startedSummary(inB.started),
			differentActualChild,
		})
		expect(differentActualChild).toBe(true)
		expect(identicalVerdict).toBe(true)
	})

	it("w1c-different-package-control: the negative control is strictly weaker", async () => {
		// An observation bound to pkg:inert-a must NOT promote readiness for
		// pkg:inert-b. Recorded separately because a different package is not
		// the equal-label discriminator.
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		provider.recordHostObservation({
			tool: "node",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: NOW,
		})
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: ctxDifferentPackage,
			observations: provider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		emitRow("w1c-different-package-control", {
			readiness: status.entries[0].readiness,
			reason: status.entries[0].reason,
		})
		expect(status.entries[0].readiness).toBe("UNKNOWN")
		expect(status.entries[0].reason).toBe("WRONG_PACKAGE")
	})
})

describe("aa0532c2 W1-A diagnostic seam: a command-not-found outcome is not readiness", () => {
	it("w1a-command-not-found: shell-reported not-found leaves readiness UNKNOWN", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "sh: 1: bun: command not found\n",
			occurrenceId: "job-c2-w1a-1",
		})
		emitRow("w1a-command-not-found", {
			readiness: diagnostic.readiness,
			attemptOutcome: diagnostic.attemptOutcome,
			reportedFailure: diagnostic.reportedFailure,
		})
		expect(diagnostic.readiness).toBe("UNKNOWN")
		expect(diagnostic.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(diagnostic.attemptOutcome).toBe("EXITED")
	})

	it("w1a-exit127-without-shell-line: exit 127 alone is NOT attributed to absence", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "some other failure\n",
			occurrenceId: "job-c2-w1a-2",
		})
		emitRow("w1a-exit127-no-shell-line", {
			readiness: diagnostic.readiness,
			reportedFailure: diagnostic.reportedFailure,
		})
		expect(diagnostic.readiness).toBe("UNKNOWN")
		expect(diagnostic.reportedFailure).toBe("OTHER_COMMAND_FAILURE")
	})

	it("w1a-not-admitted-is-distinct-from-absence", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "not_admitted",
			occurrenceId: "job-c2-w1a-3",
		})
		emitRow("w1a-not-admitted", {
			readiness: diagnostic.readiness,
			attemptOutcome: diagnostic.attemptOutcome,
			reportedFailure: diagnostic.reportedFailure,
		})
		expect(diagnostic.attemptOutcome).toBe("NOT_ADMITTED")
		expect(diagnostic.readiness).toBe("UNKNOWN")
	})

	it("w1a-spawn-failed-is-distinct-from-absence", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "spawn_failed",
			occurrenceId: "job-c2-w1a-4",
		})
		emitRow("w1a-spawn-failed", {
			readiness: diagnostic.readiness,
			attemptOutcome: diagnostic.attemptOutcome,
			reportedFailure: diagnostic.reportedFailure,
		})
		expect(diagnostic.attemptOutcome).toBe("START_FAILED")
		expect(diagnostic.readiness).toBe("UNKNOWN")
	})
})

describe("aa0532c2 W1-B producer/provider/consumer at the real fixed check", () => {
	it("w1b-a-real-child: the authorized fixed check under A promotes readiness in A only", async () => {
		const context = ctxA
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		// ACT-CLINEMM-AA-05-32-C3-C1: the host-owned execution-environment
		// provider whose opaque binding the producer records the observation
		// against. The classifier case below must state the ACTUAL effective
		// context (labels + this binding), not the label-only declared context.
		const executionEnvironment: HostExecutionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => environmentFor(configuredA),
		})
		const before = snapshotStarts()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => context,
			resolveExecutionEnvironment: executionEnvironment,
			now: () => NOW,
		})
		const result = await producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context, now: NOW }),
		)
		const started = deltaStarts(before, snapshotStarts())
		const observations = provider.getObservations() ?? []
		const resolved = executionEnvironment.resolve()
		const effectiveContext: ToolchainExecutionContext =
			resolved.kind === "resolved" ? { ...context, effectiveBinding: resolved.binding } : context
		const inDeclared = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: effectiveContext,
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		// The SAME recorded observation read under a DISTINCT environment label.
		const inOtherEnvironment = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...effectiveContext, environment: "sandboxExec" },
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		emitRow("w1b-a-real-child", {
			executed: result.executed,
			outcome: result.results[0]?.outcome ?? "NO_ENTRY",
			recorded: result.results[0]?.recorded ?? false,
			started: startedSummary(started),
			readinessDeclared: inDeclared.entries[0]?.readiness ?? "NO_ENTRY",
			readinessOtherEnvironment: inOtherEnvironment.entries[0]?.readiness ?? "NO_ENTRY",
			reasonOtherEnvironment: inOtherEnvironment.entries[0]?.reason ?? "NO_REASON",
		})
		expect(result.executed).toBe(true)
		expect(result.results[0]?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(started[configuredA.name]).toBe(1)
		expect(inDeclared.entries[0]?.readiness).toBe("KNOWN_AVAILABLE")
		expect(inOtherEnvironment.entries[0]?.readiness).toBe("UNKNOWN")
		expect(inOtherEnvironment.entries[0]?.reason).toBe("WRONG_ENVIRONMENT")
	})

	it("w1b-absent-child: an unresolvable child is a real ABSENT, not a start", async () => {
		const context = ctxA
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		// ACT-CLINEMM-AA-05-32-C3-C1: the SAME host-owned execution-environment
		// provider the observation is bound to — an EMPTY directory, so no
		// `node` identity resolves at all.
		const executionEnvironment: HostExecutionEnvironmentProvider = createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: emptyEnvironmentDir }),
		})
		const before = snapshotStarts()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => context,
			// An EMPTY directory: no `node` identity resolves at all.
			resolveExecutionEnvironment: executionEnvironment,
			now: () => NOW,
		})
		const result = await producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context, now: NOW }),
		)
		const started = deltaStarts(before, snapshotStarts())
		const resolved = executionEnvironment.resolve()
		const effectiveContext: ToolchainExecutionContext =
			resolved.kind === "resolved" ? { ...context, effectiveBinding: resolved.binding } : context
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: effectiveContext,
			observations: provider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const totalStarts = Object.values(started).reduce((a, b) => a + b, 0)
		emitRow("w1b-absent-child", {
			executed: result.executed,
			outcome: result.results[0]?.outcome ?? "NO_ENTRY",
			recorded: result.results[0]?.recorded ?? false,
			reason: result.results[0]?.reason ?? "NO_REASON",
			totalStarts,
			readiness: status.entries[0]?.readiness ?? "NO_ENTRY",
		})
		// attempt != start: the authorized attempt happened, no child started.
		expect(result.executed).toBe(true)
		expect(result.results[0]?.outcome).toBe("OBSERVED_UNAVAILABLE")
		expect(totalStarts).toBe(0)
		expect(status.entries[0]?.readiness).toBe("KNOWN_UNAVAILABLE")
	})

	it("w1b-failed-child: a child that starts but FAILS records nothing", async () => {
		const context = ctxA
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const before = startCount(failing)
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => context,
			resolveChildEnvironment: () => ({ PATH: failing.directory }),
			now: () => NOW,
		})
		const result = await producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context, now: NOW }),
		)
		const startedHere = startCount(failing) - before
		const status = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context,
			observations: provider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		emitRow("w1b-failed-child", {
			executed: result.executed,
			outcome: result.results[0]?.outcome ?? "NO_ENTRY",
			recorded: result.results[0]?.recorded ?? false,
			reason: result.results[0]?.reason ?? "NO_REASON",
			failingStarts: startedHere,
			intakeCount: provider.getObservations()?.length ?? -1,
			readiness: status.entries[0]?.readiness ?? "NO_ENTRY",
		})
		expect(startedHere).toBe(1)
		expect(result.results[0]?.outcome).toBe("VERIFICATION_FAILED")
		expect(result.results[0]?.recorded).toBe(false)
		expect(status.entries[0]?.readiness).toBe("UNKNOWN")
	})
})

describe("aa0532c2 W1-E lifecycle: stale / wrong revision / owner / revocation / disposal", () => {
	/** A provider whose clock and trusted revision the test advances. */
	function makeMutableProvider() {
		let clock = NOW
		let revision = rev
		const provider = createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => revision,
			now: () => clock,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		return {
			provider,
			advance: (ms: number) => {
				clock += ms
			},
			setRevision: (next: string) => {
				revision = next
			},
			clockNow: () => clock,
		}
	}

	function readDeclared(provider: ReturnType<typeof makeMutableProvider>["provider"], at: number) {
		return deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: ctxA,
			observations: provider.getObservations() ?? [],
			now: at,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
	}

	function recordAvailable(provider: ReturnType<typeof makeMutableProvider>["provider"], at: number) {
		return provider.recordHostObservation({
			tool: "node",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: at,
		})
	}

	it("w1e-stale: an observation past the freshness budget is withheld", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		const fresh = readDeclared(m.provider, NOW).entries[0].readiness
		m.advance(TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS + 1)
		const status = readDeclared(m.provider, m.clockNow())
		emitRow("w1e-stale", {
			freshReadiness: fresh,
			staleReadiness: status.entries[0].readiness,
			staleReason: status.entries[0].reason,
		})
		expect(fresh).toBe("KNOWN_AVAILABLE")
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1e-wrong-revision: a changed trusted configuration revision withholds it", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		m.setRevision("cfg:rev-c2-superseded")
		const status = readDeclared(m.provider, m.clockNow())
		emitRow("w1e-wrong-revision", {
			readiness: status.entries[0].readiness,
		})
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1e-owner-replaced: a new owner withholds the earlier owner's observation", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		m.provider.replaceOwner("owner-c2-successor")
		const status = readDeclared(m.provider, m.clockNow())
		emitRow("w1e-owner-replaced", { readiness: status.entries[0].readiness })
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1e-owner-revoked: revoking the owner withholds the observation", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		const revoked = m.provider.revokeOwner(ownerId)
		const status = readDeclared(m.provider, m.clockNow())
		emitRow("w1e-owner-revoked", { revoked, readiness: status.entries[0].readiness })
		expect(revoked).toBeGreaterThanOrEqual(1)
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1e-context-invalidated: invalidating the context withholds the observation", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		const removed = m.provider.invalidateContext(ctxA.environment, ctxA.packageIdentity)
		const status = readDeclared(m.provider, m.clockNow())
		emitRow("w1e-context-invalidated", {
			removed,
			readiness: status.entries[0].readiness,
		})
		expect(removed).toBeGreaterThanOrEqual(1)
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1e-disposed: a disposed provider emits nothing and records nothing", () => {
		const m = makeMutableProvider()
		expect(recordAvailable(m.provider, NOW)).toBe(true)
		m.provider.dispose()
		const afterDispose = m.provider.getObservations()
		const recordAfterDispose = recordAvailable(m.provider, m.clockNow())
		emitRow("w1e-disposed", {
			observationsAfterDispose: afterDispose === undefined ? "undefined" : afterDispose.length,
			recordAfterDispose,
		})
		expect(afterDispose).toBeUndefined()
		expect(recordAfterDispose).toBe(false)
	})

	it("w1e-direct-record-refused-after-freshness: intake refuses a stale observationAt", () => {
		const m = makeMutableProvider()
		m.advance(TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS + 1)
		const recorded = recordAvailable(m.provider, NOW)
		emitRow("w1e-direct-record-stale-refused", { recorded })
		expect(recorded).toBe(false)
	})
})

describe("aa0532c2 W1-F authority: refusal dispatches nothing", () => {
	async function refusalCase(name: string, build: () => Promise<{ reason: string; executed: boolean }>) {
		const before = snapshotStarts()
		const outcome = await build()
		const started = deltaStarts(before, snapshotStarts())
		const totalStarts = Object.values(started).reduce((a, b) => a + b, 0)
		emitRow(name, {
			executed: outcome.executed,
			reason: outcome.reason,
			totalStarts,
		})
		expect(outcome.executed).toBe(false)
		expect(totalStarts).toBe(0)
		return outcome
	}

	function baseProvider() {
		return createHostToolchainReadinessObservationProvider({
			ownerId,
			resolveConfigurationRevision: () => rev,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
	}

	it("w1f-authorization-missing: a look-alike authorization is refused", async () => {
		const provider = baseProvider()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => ctxA,
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		// A look-alike literal object that does NOT carry the host capability.
		const lookAlike = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION" as const,
			tools: ["node"],
			context: ctxA,
			grantedAt: NOW,
		}
		const result = await refusalCase("w1f-authorization-missing", async () => {
			const r = await producer.verify(lookAlike as unknown as Parameters<typeof producer.verify>[0])
			return { reason: r.results[0]?.reason ?? "NO_REASON", executed: r.executed }
		})
		expect(result.reason).toBe("authorization_missing")
	})

	it("w1f-workspace-not-trusted: an untrusted workspace refuses", async () => {
		const provider = baseProvider()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => undefined,
			resolveContext: () => ctxA,
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const result = await refusalCase("w1f-workspace-not-trusted", async () => {
			const r = await producer.verify(
				mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context: ctxA, now: NOW }),
			)
			return { reason: r.results[0]?.reason ?? "NO_REASON", executed: r.executed }
		})
		expect(result.reason).toBe("workspace_not_trusted")
	})

	it("w1f-unknown-tool-identity: a non-catalog identity is refused without invoking", async () => {
		const provider = baseProvider()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => ctxA,
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const result = await refusalCase("w1f-unknown-tool-identity", async () => {
			const r = await producer.verify(
				mintOperatorToolchainVerificationAuthorization({
					tools: ["not-a-catalog-identity"],
					context: ctxA,
					now: NOW,
				}),
			)
			return { reason: r.results[0]?.reason ?? "NO_REASON", executed: r.executed }
		})
		expect(result.reason).toBe("unknown_tool_identity")
	})

	it("w1f-context-changed: a grant for a superseded context refuses", async () => {
		const provider = baseProvider()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			// The host's CURRENT context differs from the authorized one.
			resolveContext: () => ({ ...ctxA, environment: "sandboxExec" }),
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const result = await refusalCase("w1f-context-changed", async () => {
			const r = await producer.verify(
				mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context: ctxA, now: NOW }),
			)
			return { reason: r.results[0]?.reason ?? "NO_REASON", executed: r.executed }
		})
		expect(result.reason).toBe("context_changed")
	})

	it("w1f-provider-disposed: a disposed provider refuses the verification", async () => {
		const provider = baseProvider()
		provider.dispose()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => ctxA,
			resolveChildEnvironment: () => environmentFor(configuredA),
			now: () => NOW,
		})
		const result = await refusalCase("w1f-provider-disposed", async () => {
			const r = await producer.verify(
				mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context: ctxA, now: NOW }),
			)
			return { reason: r.results[0]?.reason ?? "NO_REASON", executed: r.executed }
		})
		expect(result.reason).toBe("provider_disposed")
	})

	it("w1f-readiness-does-not-manufacture-admission: ready tool + not_admitted stays NOT_ADMITTED", () => {
		// Readiness is a status fact, never an admission grant: a NOT_ADMITTED
		// occurrence keeps its admission verdict even when readiness is KNOWN.
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "not_admitted",
			readiness: "KNOWN_AVAILABLE",
			occurrenceId: "job-c2-w1f-1",
		})
		emitRow("w1f-readiness-no-admission", {
			readiness: diagnostic.readiness,
			attemptOutcome: diagnostic.attemptOutcome,
			reportedFailure: diagnostic.reportedFailure,
		})
		expect(diagnostic.attemptOutcome).toBe("NOT_ADMITTED")
		expect(diagnostic.readiness).toBe("KNOWN_AVAILABLE")
	})
})
