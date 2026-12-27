/**
 * ACT-CLINEMM-AA-05-34-C7 — W1a OBSERVER-REUSE EXECUTABLE DISCRIMINATOR PROBE.
 *
 * QUALIFICATION-ONLY, test-owned observation plumbing. PRODUCTION_DELTA=NONE:
 * no production module is modified. This probe establishes that the incumbent
 * CALL-THROUGH OBSERVER (the test-only `node:child_process` `execFile` attempt
 * log already used by aa0532c3 / aa0531c1 witnesses) observes a REAL authorized
 * fixed `dafny --version` fixture invocation through the REAL producer seam.
 *
 * WHAT IS MEASURED (never assigned, never inferred):
 *   attempts  ACTUAL fixed-check child-process CALLS on the incumbent
 *             `node:child_process` seam (a test-only call-through wrapper that
 *             records tool/argv/shell then delegates to the REAL implementation
 *             unchanged). Counted synchronously per interval.
 *   starts    ACTUAL fixture child-START count, read from the fixture's own
 *             append-only launch sentinel.
 *
 * DISCRIMINATOR CASES (four, each independently scoped):
 *   1. AUTHORIZED — minted operator authorization: attempts+1, starts+1,
 *                   tool=dafny, argv=["--version"], shell=false.
 *   2. FORGED     — unminted look-alike: attempts+0, starts+0.
 *   3. PASSIVE    — passive readiness on an accepted record: attempts+0, starts+0.
 *   4. PROPOSED   — proposed-but-unexecuted action: attempts+0, starts+0.
 *
 * A tiny raw evidence JSON is written ONLY when `AA0534C7_W1A_OUT` is set.
 * Evidence class: SYNTHETIC_REAL fixture instrumentation. NOT LIVE.
 */
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
} from "./toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"
import {
	resolveToolchainConfigurationRevision,
	resolveToolchainVerificationContext,
	TOOLCHAIN_READINESS_REQUIRED_TOOLS,
} from "./vscode-run-commands-tool"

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

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const WORKSPACE_ROOT = "/workspace"
const createdFixtures: string[] = []

afterEach(() => {
	for (const dir of createdFixtures.splice(0)) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort cleanup */
		}
	}
	attemptLog.length = 0
})

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c7-w1a-"))
	createdFixtures.push(dir)
	return dir
}

/** An inert fixture that appends a launch sentinel line every time it really runs. */
function writeCountingFixtureTool(dir: string, name: string, body: string): string {
	const log = path.join(dir, `${name}.invocations`)
	writeFileSync(path.join(dir, name), `#!/bin/sh\nprintf 'probe\\n' >> '${log}'\n${body}`, "utf8")
	chmodSync(path.join(dir, name), 0o755)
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

function attemptSnapshot(): number {
	return attemptLog.length
}

function makeProducer(owner: string) {
	const fixtureDir = makeFixtureDir()
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: owner,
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
	return { fixtureDir, provider, context, executionEnvironment, producer }
}

const w1aEvidenceCases: Record<string, unknown>[] = []
function evidenceCases(): Record<string, unknown>[] {
	return w1aEvidenceCases
}

function emitEvidence(payload: Record<string, unknown>): void {
	const out = process.env.AA0534C7_W1A_OUT
	if (!out) return
	const cases = evidenceCases()
	cases.push(payload)
	mkdirSync(path.dirname(out), { recursive: true })
	writeFileSync(out, `${JSON.stringify({ act: "AA-05-34-C7", probe: "W1a", cases }, null, 2)}\n`, "utf8")
}

describe("AA-05-34-C7 W1a — executable call-through observer discriminator", () => {
	it("observes a real authorized fixed dafny --version invocation (attempts+1, starts+1)", async () => {
		const s = makeProducer("aa0534c7-w1a-authorized")
		const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")

		const attemptsBefore = attemptSnapshot()
		const startsBefore = invocationCount(log)
		const verify = await s.producer.verify(
			mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: s.context }),
		)
		const attemptsDelta = attemptSnapshot() - attemptsBefore
		const startsDelta = invocationCount(log) - startsBefore

		const outcome = verify.results.find((r) => r.tool === "dafny")?.outcome ?? "ABSENT"
		const observed = attemptLog.slice(attemptsBefore)

		expect(outcome).toBe("VERIFIED_AVAILABLE")
		expect(attemptsDelta).toBe(1)
		expect(startsDelta).toBe(1)
		expect(observed).toHaveLength(1)
		expect(observed[0]?.file).toBe("dafny")
		expect(observed[0]?.argv).toEqual(["--version"])
		expect(observed[0]?.shell).toBe(false)

		emitEvidence({
			case: "AUTHORIZED_FIXED_CHECK",
			outcome,
			attemptsDelta,
			startsDelta,
			observed: observed.map((o) => ({ file: o.file, argv: o.argv, shell: o.shell })),
		})
	})

	it("a forged (unminted) authorization produces zero attempts and zero starts", async () => {
		const s = makeProducer("aa0534c7-w1a-forged")
		const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")

		const attemptsBefore = attemptSnapshot()
		const startsBefore = invocationCount(log)
		const forged = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
			tools: ["dafny"],
			context: s.context,
			grantedAt: Date.now(),
		}
		await s.producer.verify(forged as never)
		const attemptsDelta = attemptSnapshot() - attemptsBefore
		const startsDelta = invocationCount(log) - startsBefore

		expect(attemptsDelta).toBe(0)
		expect(startsDelta).toBe(0)

		emitEvidence({ case: "FORGED_AUTHORIZATION", attemptsDelta, startsDelta })
	})

	it("a passive readiness observation with an accepted setup record adds zero attempts and zero starts", async () => {
		const s = makeProducer("aa0534c7-w1a-passive")
		const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")

		// SETUP (counted separately): one accepted bound record via the real producer.
		await s.producer.verify(mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: s.context }))

		// MEASURED INTERVAL: a passive readiness derivation only.
		const attemptsBefore = attemptSnapshot()
		const startsBefore = invocationCount(log)
		const bound = s.executionEnvironment.resolve()
		const binding = bound.kind === "resolved" ? bound.binding : ""
		const status = deriveContextBoundToolchainReadiness({
			tools: [...TOOLCHAIN_READINESS_REQUIRED_TOOLS],
			context: { ...s.context, effectiveBinding: binding },
			observations: s.provider.getObservations() ?? [],
			now: Date.now(),
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const attemptsDelta = attemptSnapshot() - attemptsBefore
		const startsDelta = invocationCount(log) - startsBefore
		const dafny = status.entries.find((e) => e.tool === "dafny")

		expect(attemptsDelta).toBe(0)
		expect(startsDelta).toBe(0)

		emitEvidence({
			case: "PASSIVE_READINESS_OBSERVATION",
			readiness: dafny?.readiness ?? "ABSENT",
			attemptsDelta,
			startsDelta,
		})
	})

	it("a test-owned proposed-but-unexecuted action is not counted as an attempt or a start", async () => {
		const s = makeProducer("aa0534c7-w1a-proposed")
		const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")

		const attemptsBefore = attemptSnapshot()
		const startsBefore = invocationCount(log)
		// A proposal object that is NEVER passed to the producer: no action executed.
		const proposal = { proposedTool: "dafny", proposedArgv: ["--version"], executed: false }
		expect(proposal.executed).toBe(false)
		const attemptsDelta = attemptSnapshot() - attemptsBefore
		const startsDelta = invocationCount(log) - startsBefore

		expect(attemptsDelta).toBe(0)
		expect(startsDelta).toBe(0)

		emitEvidence({ case: "PROPOSED_BUT_UNEXECUTED", attemptsDelta, startsDelta })
	})
})
