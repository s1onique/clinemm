/**
 * ACT-CLINEMM-AA-05-34-C8 — W1a E08 NATIVE RECEIVING-PATH EXIT DISCRIMINATOR.
 *
 * QUALIFICATION-ONLY, test-owned observation plumbing. PRODUCTION_DELTA=NONE:
 * no production module is modified. This file drives the EXISTING production
 * receiving seam (`createVscodeExtraTools` -> `run_commands` -> the native
 * terminal receiving branch in `vscode-run-commands-tool.ts`) with an inert
 * terminal and the C7 test-owned call-through attempt observer, and OBSERVES
 * the actual returned output for two terminal outcomes on the SAME fact setup:
 *
 *   EXIT_1 — the native nonzero-exit receiving branch. The ACTUAL output is
 *            expected (and asserted) to carry ONE dafny readiness diagnostic
 *            line with readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED,
 *            and the native outcome must remain a FAILURE (CommandExitError).
 *   EXIT_0 — supporting negative/rendering control on the SAME fact setup:
 *            the actual successful output carries NO additive readiness
 *            diagnostic; the observed tokens are the typed ABSENT / ABSENT.
 *
 * The observation is the REAL receiving arm. The terminal outcome is simulated
 * (inert terminal), so the evidence class is SYNTHETIC_REAL — NOT LIVE.
 *
 * Measured intervals (after setup): actual verification attempt/start deltas
 * read through the C7 observer (call-through child-process attempt log) and the
 * fixture's own append-only launch sentinel. Setup is counted separately.
 *
 * A tiny raw evidence JSON is written ONLY when `AA0534C8_W1A_OUT` is set.
 */
import { EventEmitter } from "node:events"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { CommandExitError } from "@cline/core"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"
import { resolveToolchainConfigurationRevision, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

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

const mcpHubStub = { getServers: () => [] as never[] } as never
const WORKSPACE_ROOT = "/workspace"
const TOOL_CONTEXT = { agentId: "aa0534c8-e08", conversationId: "aa0534c8", iteration: 1 } as unknown as AgentToolContext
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
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c8-e08-"))
	createdFixtures.push(dir)
	return dir
}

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

/** C7 observer: synchronous count of ACTUAL fixed-check child-process CALL ATTEMPTS. */
function attemptSnapshot(): number {
	return attemptLog.length
}

/** Inert receiving terminal: it decides its own environment (the real seam). */
function createInertTerminalManager(exitCode: number) {
	const completion = { exitCode }
	const emitter = new EventEmitter()
	const promise = new Promise<void>((resolve) => {
		setTimeout(() => {
			emitter.emit("line", "inert-terminal-output")
			emitter.emit("completed", completion)
			emitter.emit("continue")
			resolve()
		}, 0)
	})
	const proc = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => completion,
		detach: () => {},
	})
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }),
		runCommand: () => proc,
	}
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

function emitEvidence(payload: Record<string, unknown>): void {
	const out = process.env.AA0534C8_W1A_OUT
	if (!out) return
	w1aEvidenceCases.push(payload)
	mkdirSync(path.dirname(out), { recursive: true })
	writeFileSync(out, `${JSON.stringify({ act: "AA-05-34-C8", probe: "W1a", cases: w1aEvidenceCases }, null, 2)}\n`, "utf8")
}

interface NativeRunOutcome {
	readonly nativeFailure: boolean
	readonly exitCode?: number
	readonly text: string
	readonly readinessLines: string[]
	readonly readiness: string
	readonly reason: string
	readonly attemptsDelta: number
	readonly startsDelta: number
}

async function runNativeReceiving(input: {
	readonly owner: string
	readonly caseName: string
	readonly exitCode: number
	readonly command: string
}): Promise<NativeRunOutcome> {
	const s = makeProducer(input.owner)
	const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")

	// SETUP (counted separately): one independently accepted host-positive dafny
	// observation through the real producer seam.
	const verify = await s.producer.verify(
		mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: s.context }),
	)
	expect(verify.results.find((r) => r.tool === "dafny")?.outcome).toBe("VERIFIED_AVAILABLE")
	expect(invocationCount(log)).toBe(1)

	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createInertTerminalManager(input.exitCode) as never,
		toolchainReadinessObservationProvider: s.provider,
		toolchainExecutionEnvironmentProvider: s.executionEnvironment,
	})
	const tool = tools.find((candidate) => candidate.name === "run_commands")
	if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")

	// MEASURED INTERVAL (after setup).
	const attemptsBefore = attemptSnapshot()
	const startsBefore = invocationCount(log)
	let text = ""
	let nativeFailure = false
	let exitCode: number | undefined
	try {
		const results = await tool.execute({ commands: [input.command] }, TOOL_CONTEXT)
		text = JSON.stringify(results)
		// The shell-tool wrapper reports a native nonzero exit as a FAILED result
		// entry (`success:false` plus the `Command exited with code N` error), and
		// the native receiving diagnostics ride in that entry's `result` text.
		const entries = Array.isArray(results) ? (results as Array<Record<string, unknown>>) : []
		const failed = entries.filter((e) => e.success === false)
		if (failed.length > 0) {
			nativeFailure = true
			const errText = String(failed[0].error ?? "")
			const m = /Command exited with code (\d+)/.exec(errText)
			if (m) exitCode = Number(m[1])
		}
	} catch (error) {
		if (error instanceof CommandExitError) {
			nativeFailure = true
			const ce = error as { output?: string; exitCode?: number }
			exitCode = ce.exitCode
			text = `${ce.output ?? ""}\n[Command exited with code ${ce.exitCode}]`
		} else {
			throw error
		}
	}
	const attemptsDelta = attemptSnapshot() - attemptsBefore
	const startsDelta = invocationCount(log) - startsBefore

	const readinessLines = text.split(/\n|\\n/).filter((l) => l.includes("tool=dafny ") && l.includes("readiness="))
	const line = readinessLines[0] ?? ""
	const tokenOf = (field: string): string => {
		const match = new RegExp(`${field}=([A-Z_]+)`).exec(line)
		return match?.[1] ?? "ABSENT"
	}
	emitEvidence({
		case: input.caseName,
		nativeFailure,
		exitCode: exitCode ?? null,
		readiness: tokenOf("readiness"),
		reason: tokenOf("reason"),
		readinessDiagnosticLines: readinessLines.length,
		readinessLine: readinessLines[0] ?? null,
		attemptsDelta,
		startsDelta,
		rawTextHead: text.slice(0, 2000),
	})
	return {
		nativeFailure,
		exitCode,
		text,
		readinessLines,
		readiness: tokenOf("readiness"),
		reason: tokenOf("reason"),
		attemptsDelta,
		startsDelta,
	}
}

describe("AA-05-34-C8 W1a — E08 native receiving-path exit discriminator", () => {
	it("EXIT_1: native nonzero exit appends ONE dafny readiness diagnostic (UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED) and remains a failure", async () => {
		const observed = await runNativeReceiving({
			owner: "aa0534c8-w1a-exit1",
			caseName: "NATIVE_NONZERO_EXIT",
			exitCode: 1,
			command: "echo inert",
		})

		// The native outcome MUST remain a failure at exit code 1.
		expect(observed.nativeFailure).toBe(true)
		expect(observed.exitCode).toBe(1)
		// Exactly ONE additive dafny readiness diagnostic line is present.
		expect(observed.readinessLines).toHaveLength(1)
		expect(observed.readiness).toBe("UNKNOWN")
		expect(observed.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")
		// No positive native readiness leaks: the observed token is not a ready/known state.
		expect(observed.readiness).not.toBe("KNOWN_AVAILABLE")
		// Measured interval: no extra verification attempts or fixture starts.
		expect(observed.attemptsDelta).toBe(0)
		expect(observed.startsDelta).toBe(0)
	})

	it("EXIT_0: the same fact setup succeeds with NO additive readiness diagnostic (typed ABSENT / ABSENT)", async () => {
		const observed = await runNativeReceiving({
			owner: "aa0534c8-w1a-exit0",
			caseName: "NATIVE_ZERO_EXIT",
			exitCode: 0,
			command: "echo inert",
		})

		// Supporting negative/rendering control: the successful path throws nothing.
		expect(observed.nativeFailure).toBe(false)
		expect(observed.exitCode).toBeUndefined()
		// No additive readiness diagnostic line is rendered on the success path.
		expect(observed.readinessLines).toHaveLength(0)
		expect(observed.readiness).toBe("ABSENT")
		expect(observed.reason).toBe("ABSENT")
		expect(observed.attemptsDelta).toBe(0)
		expect(observed.startsDelta).toBe(0)
	})
})
