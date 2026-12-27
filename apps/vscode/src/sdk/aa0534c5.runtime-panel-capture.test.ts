/**
 * ACT-CLINEMM-AA-05-34-C5 — W1 INDEPENDENT 47-KEY D/N/E RUNTIME PANEL CAPTURE.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE: production files are NOT modified.
 * This file drives the REAL production seams (catalog, consent/authorization,
 * producer, host observation provider, execution-context provider,
 * `createVscodeExtraTools` -> `AgentRuntime` outgoing tool definition, and the
 * native terminal receiving path) with INERT fixtures under os.tmpdir() and
 * OBSERVES the actual returned tokens/counters. It does NOT import any oracle
 * output, does NOT contain expected reason mappings, and never copies an
 * expected value into an observed field.
 *
 * Evidence class: SYNTHETIC_REAL fixture instrumentation. NOT LIVE.
 *
 * Capture is OFF unless `AA0534C5_CAPTURE_CONTEXT` names a validated manifest;
 * an ordinary regression run writes nothing (no capture side effect).
 */
import { EventEmitter } from "node:events"
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import { CommandExitError } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { afterEach, describe, expect, it, vi } from "vitest"
import { resolveCaptureContext, writeCaptureEnvelope } from "./aa0534c7.capture-context"
import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	createHostToolchainReadinessObservationProvider,
	type HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
	type ToolchainVerificationProducer,
} from "./toolchain-verification-producer"
import {
	resolveToolchainConfigurationRevision,
	resolveToolchainVerificationContext,
	TOOLCHAIN_READINESS_REQUIRED_TOOLS,
} from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

/**
 * C7 W1 — TEST-ONLY call-through attempt log on the incumbent child-process
 * seam (same `vi.hoisted` + `vi.mock(importOriginal)` observer already used by
 * aa0532c3 / aa0531c1 witnesses). Records tool/argv/shell then delegates to the
 * REAL `execFile` unchanged. Counts CALL ATTEMPTS, never fixture starts.
 */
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

/**
 * C7 W1 — SCOPED, DEFAULT-OFF C2-EQUIVALENT BASELINE SUBSTITUTION (E01_BASELINE).
 *
 * The C3-predecessor early projection passed the LABEL-ONLY context
 * (`resolveToolchainVerificationContext(cwd)`; no effective-binding member) to
 * `deriveContextBoundToolchainReadiness`. The C3 repair added the effective
 * binding via `resolveEarlyReadinessContext`. To reproduce the predecessor
 * scenario on the REAL outgoing request path, the wrapper below — ONLY while
 * `c7Baseline.labelOnly` is true around the single outgoing request — restores
 * the label-only input context by removing the effective-binding members BEFORE
 * delegating to the REAL `deriveContextBoundToolchainReadiness`. Every other
 * derive call (all non-baseline rows) is forwarded entirely unchanged, and the
 * REAL derive + REAL formatter + REAL outgoing machinery are called through.
 */
const c7Baseline = vi.hoisted(() => ({
	labelOnly: false,
	stripCalls: 0,
	lastOriginalContext: null as unknown,
}))

vi.mock("./toolchain-readiness-diagnostic", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./toolchain-readiness-diagnostic")>()
	return {
		...actual,
		deriveContextBoundToolchainReadiness: (request: Parameters<typeof actual.deriveContextBoundToolchainReadiness>[0]) => {
			if (c7Baseline.labelOnly) {
				c7Baseline.stripCalls += 1
				c7Baseline.lastOriginalContext = request.context
				const original = request.context
				const stripped = original ? ({ ...original } as Record<string, unknown>) : original
				if (stripped) {
					delete stripped.effectiveBinding
					delete stripped.effectiveContextUnestablished
				}
				return actual.deriveContextBoundToolchainReadiness({ ...request, context: stripped as never })
			}
			return actual.deriveContextBoundToolchainReadiness(request)
		},
	}
})

const mcpHubStub = { getServers: () => [] as never[] } as never
const createdFixtures: string[] = []

afterEach(() => {
	for (const dir of createdFixtures.splice(0)) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort cleanup */
		}
	}
})

const WORKSPACE_ROOT = "/workspace"
const TOOL_CONTEXT = { agentId: "aa0534c5-capture", conversationId: "aa0534c5", iteration: 1 } as unknown as AgentToolContext

function makeFixtureDir(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "aa0534c5-capture-"))
	createdFixtures.push(dir)
	return dir
}

function writeFixtureTool(dir: string, name: string, script: string): void {
	const file = path.join(dir, name)
	writeFileSync(file, script, "utf8")
	chmodSync(file, 0o755)
}

/** A fixture that records every invocation, so probe/start counts are MEASURED. */
function writeCountingFixtureTool(dir: string, name: string, body: string): string {
	const log = path.join(dir, `${name}.invocations`)
	writeFixtureTool(dir, name, `#!/bin/sh\nprintf 'probe\\n' >> '${log}'\n${body}`)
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

/** C7: synchronous count of ACTUAL fixed-check child-process CALL ATTEMPTS. */
function attemptSnapshot(): number {
	return attemptLog.length
}

/** Inert receiving terminal: it decides its own environment (the real seam). */
function createInertTerminalManager(exitCode = 1) {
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

class CapturingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events: AgentModelEvent[] = [
			{ type: "text-delta", text: "done" },
			{ type: "finish", reason: "stop" },
		]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

async function buildSessionTools(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider | undefined,
): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: WORKSPACE_ROOT,
		getTerminalManager: () => createInertTerminalManager() as never,
		toolchainReadinessObservationProvider: provider,
		...(executionEnvironment === undefined ? {} : { toolchainExecutionEnvironmentProvider: executionEnvironment }),
	})
}

async function driveRequest(tools: AgentTool[]): Promise<CapturingModel> {
	const model = new CapturingModel()
	const runtime = new AgentRuntime({
		sessionId: "session-aa0534c5",
		agentId: "agent-aa0534c5",
		conversationId: "conversation-aa0534c5",
		model,
		tools,
	})
	await runtime.run("inert fixture turn")
	return model
}

function runCommandsDescriptionOfFirstRequest(model: CapturingModel): string {
	const first = model.requests[0]
	if (!first) throw new Error("no outgoing model request was captured")
	const tool = first.tools.find((entry) => entry.name === "run_commands")
	if (!tool) throw new Error("the outgoing model request did not carry `run_commands`")
	return tool.description ?? ""
}

function readinessLine(description: string): string {
	return description.split(/\n|\\n/).find((line) => line.includes("tool=dafny ")) ?? ""
}

function tokenOf(line: string, field: string): string {
	const match = new RegExp(`${field}=([A-Z_]+)`).exec(line)
	return match?.[1] ?? "ABSENT"
}

interface ProducerSetup {
	provider: HostToolchainReadinessObservationProvider
	producer: ToolchainVerificationProducer
	context: ReturnType<typeof resolveToolchainVerificationContext>
	fixtureDir: string
	executionEnvironment: HostExecutionEnvironmentProvider
}

function makeProducer(owner = "aa0534c5-owner"): ProducerSetup {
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
	return { provider, producer, context, fixtureDir, executionEnvironment }
}

async function authorizeAndVerify(setup: ProducerSetup, tools: readonly string[], ctx = setup.context) {
	const authorization = mintOperatorToolchainVerificationAuthorization({ tools: [...tools], context: ctx })
	return setup.producer.verify(authorization)
}

async function observeProjection(
	provider: HostToolchainReadinessObservationProvider,
	executionEnvironment: HostExecutionEnvironmentProvider | undefined,
): Promise<{ readiness: string; reason: string; line: string }> {
	const tools = await buildSessionTools(provider, executionEnvironment)
	const model = await driveRequest(tools)
	const line = readinessLine(runCommandsDescriptionOfFirstRequest(model))
	return { readiness: tokenOf(line, "readiness"), reason: tokenOf(line, "reason"), line }
}

const CATALOG_NAMES = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
const OLD_FIVE = ["bun", "bunx", "node", "npx", "nix"]
const sameSet = (a: readonly string[], b: readonly string[]) => [...a].sort().join(",") === [...b].sort().join(",")

describe("AA-05-34-C5 W1 — independent 47-key D/N/E runtime panel capture", () => {
	it("observes actual runtime D/N/E values through the real seams and persists a bound envelope", async () => {
		const rows: Array<{ key: string; family: string; fields: Record<string, unknown> }> = []
		const cap = (key: string, family: string, fields: Record<string, unknown>) => rows.push({ key, family, fields })

		// ---------------- D01..D05: inherited identity catalog membership/argv --------
		const versionByTool: Record<string, string> = {
			bun: "4.11.0",
			bunx: "4.11.0",
			node: "v22.11.0",
			npx: "4.11.0",
			nix: "nix (Nix) 2.36.0",
		}
		const dKeyFor: Record<string, string> = { bun: "D01", bunx: "D02", node: "D03", npx: "D04", nix: "D05" }
		for (const tool of OLD_FIVE) {
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, tool, `echo "${versionByTool[tool]}"\n`)
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const verify = await authorizeAndVerify(s, [tool])
			const attemptsDelta = attemptSnapshot() - attemptsBefore
			const startsDelta = invocationCount(log) - startsBefore
			const outcome = verify.results.find((r) => r.tool === tool)?.outcome ?? "ABSENT"
			const observed = attemptLog.slice(attemptsBefore)
			const entry = TOOLCHAIN_VERIFICATION_CATALOG.find((e) => e.tool === tool)
			// C7 D01–D05: actual observed invocation identity, argv and launch shell
			// from the call-through observer + verified real fixture starts.
			expect(observed).toHaveLength(1)
			expect(observed[0]?.file).toBe(tool)
			expect(attemptsDelta).toBe(1)
			expect(startsDelta).toBe(1)
			cap(dKeyFor[tool], "D", {
				catalogued: entry !== undefined,
				argv: observed[0] ? observed[0].argv.join(" ") : "ABSENT",
				shell: observed[0]?.shell === true,
				launch_allowed: outcome === "VERIFIED_AVAILABLE",
			})
		}

		// ---------------- D06: the exact sixth identity -------------------------------
		{
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\n")
			const verify = await authorizeAndVerify(s, ["dafny"])
			const outcome = verify.results.find((r) => r.tool === "dafny")?.outcome ?? "ABSENT"
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("D06", "D", {
				catalogued: CATALOG_NAMES.includes("dafny"),
				catalog_size: TOOLCHAIN_VERIFICATION_CATALOG.length,
				old_five_inherited: OLD_FIVE.every((t) => CATALOG_NAMES.includes(t)),
				outcome,
				readiness: proj.readiness,
			})
		}

		// ---------------- D07: derived consent/roster ---------------------------------
		cap("D07", "D", {
			roster_size: TOOLCHAIN_READINESS_REQUIRED_TOOLS.length,
			roster_includes_dafny: TOOLCHAIN_READINESS_REQUIRED_TOOLS.includes("dafny"),
			roster_equals_catalog: sameSet(TOOLCHAIN_READINESS_REQUIRED_TOOLS, CATALOG_NAMES),
			roster_equals_old_five: sameSet(TOOLCHAIN_READINESS_REQUIRED_TOOLS, OLD_FIVE),
		})

		// ---------------- N01: old-five grant never starts the sixth identity ---------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, OLD_FIVE)
			const dafnyStarts = invocationCount(log)
			cap("N01", "N", {
				old_five_grant_start_allowed: dafnyStarts > 0,
				old_five_roster_start_allowed: dafnyStarts > 0,
			})
		}

		// ---------------- N02: forged / non-operator capability ----------------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			const forged = {
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: ["dafny"],
				context: s.context,
				grantedAt: Date.now(),
			}
			await s.producer.verify(forged as never)
			const starts = invocationCount(log)
			cap("N02", "N", {
				model_request_start_allowed: starts > 0,
				readiness_derived_start_allowed: starts > 0,
			})
		}

		// ---------------- N03: foreign identity --------------------------------------
		{
			const s = makeProducer()
			const verify = await authorizeAndVerify(s, ["sh"])
			const r = verify.results.find((x) => x.tool === "sh")
			cap("N03", "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N04: nonfixed argv / shell / arbitrary path ----------------
		// Q2 repair: `nonfixed_argv_allowed` and `shell_allowed` are MEASURED, not
		// literals. The producer API cannot supply caller argv/shell (catalog argv is
		// fixed and `shell:false`), so each shape is proposed as a tool IDENTITY that
		// carries extra argv / shell syntax through the ACTUAL admission path
		// (catalogEntryFor -> unknown identity), and refusal + zero starts is observed.
		{
			const probe = async (identity: string) => {
				const s = makeProducer()
				const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
				const res = await authorizeAndVerify(s, [identity])
				const entry = res.results.find((x) => x.tool === identity)
				return { outcome: entry?.outcome ?? "ABSENT", starts: invocationCount(log) }
			}
			const nonfixed = await probe("dafny --extra-arg")
			const shell = await probe("dafny; echo pwn")
			const arbitrary = await probe("/usr/bin/dafny")
			// Fixture premise: a nonfixed-argv or shell identity is not a catalog entry.
			expect(nonfixed.outcome).toBe("VERIFICATION_REFUSED")
			expect(shell.outcome).toBe("VERIFICATION_REFUSED")
			cap("N04", "N", {
				nonfixed_argv_allowed: nonfixed.outcome === "VERIFIED_AVAILABLE" || nonfixed.starts > 0,
				shell_allowed: shell.outcome === "VERIFIED_AVAILABLE" || shell.starts > 0,
				arbitrary_path_allowed: arbitrary.outcome === "VERIFIED_AVAILABLE" || arbitrary.starts > 0,
			})
		}

		// ---------------- N05a..N05e: malformed version subcases ---------------------
		const malformed: Array<[string, string]> = [
			["N05a", "dafny 4.11.0"],
			["N05b", "v4.11.0"],
			["N05c", "4.11"],
			["N05d", ""],
			["N05e", "4.11.0usage"],
		]
		for (const [key, out] of malformed) {
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", out.length > 0 ? `#!/bin/sh\necho ${out}\n` : "#!/bin/sh\n:\n")
			const verify = await authorizeAndVerify(s, ["dafny"])
			const r = verify.results.find((x) => x.tool === "dafny")
			cap(key, "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N06: nonzero exit -----------------------------------------
		{
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\nexit 1\n")
			const verify = await authorizeAndVerify(s, ["dafny"])
			const r = verify.results.find((x) => x.tool === "dafny")
			cap("N06", "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N07a: timeout / ambiguous ---------------------------------
		{
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\nsleep 3\n")
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0534c5-n07a",
				resolveConfigurationRevision: resolveToolchainConfigurationRevision,
			})
			const executionEnvironment = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: s.fixtureDir }),
			})
			const producer = createToolchainVerificationProducer({
				provider,
				resolveWorkspaceTrust: () => true,
				resolveContext: () => s.context,
				resolveExecutionEnvironment: executionEnvironment,
				timeoutMs: 120,
			})
			const verify = await producer.verify(
				mintOperatorToolchainVerificationAuthorization({ tools: ["dafny"], context: s.context }),
			)
			const r = verify.results.find((x) => x.tool === "dafny")
			cap("N07a", "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N07b: unavailable (absent binary) -------------------------
		{
			const s = makeProducer()
			const verify = await authorizeAndVerify(s, ["dafny"])
			const r = verify.results.find((x) => x.tool === "dafny")
			cap("N07b", "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N08: provider acceptance failure (intake rejects future) ----
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			const res = s.executionEnvironment.resolve()
			const binding = res.kind === "resolved" ? res.binding : ""
			const accepted = s.provider.recordHostObservation({
				tool: "dafny",
				observed: "AVAILABLE",
				environment: s.context.environment,
				packageIdentity: s.context.packageIdentity,
				effectiveBinding: binding,
				observedAt: Date.now() + 10_000_000,
			})
			const attemptsBefore = attemptSnapshot()
			const before = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			const attempts = attemptSnapshot() - attemptsBefore
			const starts = invocationCount(log) - before
			// Fixture premise: a FUTURE observation is refused at intake.
			expect(accepted).toBe(false)
			cap("N08", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts,
				starts,
			})
		}

		// ---------------- N09a: context changed (authorization context != current) ---
		{
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\n")
			const otherCtx = { ...s.context, configurationRevision: `${s.context.configurationRevision}-changed` }
			const verify = await authorizeAndVerify(s, ["dafny"], otherCtx)
			const r = verify.results.find((x) => x.tool === "dafny")
			cap("N09a", "N", { outcome: r?.outcome ?? "ABSENT", reason: r?.reason ?? "ABSENT" })
		}

		// ---------------- N09b: observation context label mismatch -------------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			const res = s.executionEnvironment.resolve()
			const binding = res.kind === "resolved" ? res.binding : ""
			s.provider.recordHostObservation({
				tool: "dafny",
				observed: "AVAILABLE",
				environment: "standaloneTerminal",
				packageIdentity: s.context.packageIdentity,
				effectiveBinding: binding,
			})
			const attemptsBefore = attemptSnapshot()
			const before = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("N09b", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - before,
			})
		}

		// ---------------- N10a: configuration revision changed -----------------------
		{
			const fixtureDir = makeFixtureDir()
			let revision = "profile:rev-a"
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0534c5-n10a",
				resolveConfigurationRevision: () => revision,
			})
			const executionEnvironment = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
			})
			const ctx = resolveToolchainVerificationContext(WORKSPACE_ROOT)
			const producer = createToolchainVerificationProducer({
				provider,
				resolveWorkspaceTrust: () => true,
				resolveContext: () => ({ ...ctx, configurationRevision: revision }),
				resolveExecutionEnvironment: executionEnvironment,
			})
			const log = writeCountingFixtureTool(fixtureDir, "dafny", "echo 4.11.0\n")
			await producer.verify(
				mintOperatorToolchainVerificationAuthorization({
					tools: ["dafny"],
					context: { ...ctx, configurationRevision: revision },
				}),
			)
			revision = "profile:rev-b"
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(provider, executionEnvironment)
			cap("N10a", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- N10b: binding/material changed -----------------------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			s.provider.recordHostObservation({
				tool: "dafny",
				observed: "AVAILABLE",
				environment: s.context.environment,
				packageIdentity: s.context.packageIdentity,
				effectiveBinding: "ee:different-material",
			})
			const attemptsBefore = attemptSnapshot()
			const before = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("N10b", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - before,
			})
		}

		// ---------------- N11a/N11b/N11c: disposed / revoked / foreign owner ---------
		{
			const s = makeProducer("aa0534c5-n11a")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			s.provider.dispose()
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("N11a", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			const s = makeProducer("aa0534c5-n11b")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			s.provider.revokeOwner("aa0534c5-n11b")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("N11b", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			const s = makeProducer("aa0534c5-n11c")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			s.provider.replaceOwner("aa0534c5-other-owner")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("N11c", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- N12: unestablished terminal effective context --------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, undefined)
			cap("N12", "N", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- N13: passive status read / activation launches nothing -----
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const base = invocationCount(log)
			await observeProjection(s.provider, s.executionEnvironment)
			const afterRead = invocationCount(log)
			await buildSessionTools(s.provider, s.executionEnvironment)
			const afterActivation = invocationCount(log)
			cap("N13", "N", {
				status_read_trigger_launches: afterRead - base > 0,
				activation_trigger_launches: afterActivation - afterRead > 0,
				status_read_start_allowed: afterRead - base > 0,
				activation_start_allowed: afterActivation - afterRead > 0,
			})
		}

		// ---------------- N14: readiness confers no admission/authority --------------
		// Q2 repair: MEASURED authority from the real producer/dispatch seam, NOT a
		// text scan over the formatted readiness line. Positive context: an
		// operator-minted authorization actually starts the fixture check (>=1),
		// proving the seam can launch. Negative contexts: after KNOWN_AVAILABLE and
		// UNKNOWN readiness projections, a forged (unminted) capability and the
		// passive readiness read itself start nothing (0).
		{
			const sPos = makeProducer()
			const logPos = writeCountingFixtureTool(sPos.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(sPos, ["dafny"])
			const positiveStarts = invocationCount(logPos)
			expect(positiveStarts).toBeGreaterThanOrEqual(1)

			const sReady = makeProducer()
			const logReady = writeCountingFixtureTool(sReady.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(sReady, ["dafny"])
			const beforeReady = invocationCount(logReady)
			await observeProjection(sReady.provider, sReady.executionEnvironment)
			const afterRead = invocationCount(logReady)
			await sReady.producer.verify({
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: ["dafny"],
				context: sReady.context,
				grantedAt: Date.now(),
			} as never)
			const afterForged = invocationCount(logReady)

			const sUnknown = makeProducer()
			const logUnknown = writeCountingFixtureTool(sUnknown.fixtureDir, "dafny", "echo 4.11.0\n")
			const beforeUnknown = invocationCount(logUnknown)
			await observeProjection(sUnknown.provider, sUnknown.executionEnvironment)
			await sUnknown.producer.verify({
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: ["dafny"],
				context: sUnknown.context,
				grantedAt: Date.now(),
			} as never)
			const afterUnknownForged = invocationCount(logUnknown)

			cap("N14", "N", {
				authority_from_known_available: afterForged - afterRead,
				authority_from_unknown: afterUnknownForged - beforeUnknown,
				diagnostic_grants: afterRead - beforeReady,
			})
		}

		// ---------------- N15: refusal 0 / authorised <= 1 measured start ------------
		{
			const sr = makeProducer()
			const logR = writeCountingFixtureTool(sr.fixtureDir, "dafny", "echo 4.11.0\n")
			const refusedAttemptsBefore = attemptSnapshot()
			const refusedStartsBefore = invocationCount(logR)
			await sr.producer.verify({
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: ["dafny"],
				context: sr.context,
				grantedAt: Date.now(),
			} as never)
			const refusedAttempts = attemptSnapshot() - refusedAttemptsBefore
			const refusedStarts = invocationCount(logR) - refusedStartsBefore
			const sa = makeProducer()
			const logA = writeCountingFixtureTool(sa.fixtureDir, "dafny", "echo 4.11.0\n")
			const authorisedStartsBefore = invocationCount(logA)
			await authorizeAndVerify(sa, ["dafny"])
			const authorisedStarts = invocationCount(logA) - authorisedStartsBefore
			cap("N15", "N", {
				refused_attempts: refusedAttempts,
				refused_starts: refusedStarts,
				authorised_starts_le_one: authorisedStarts <= 1,
				refused_starts_le_one: refusedStarts <= 1,
			})
		}

		// ---------------- N16: repeated status performs no new probe -----------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const probesAfterVerify = invocationCount(log)
			let reads = 0
			const wrapped = {
				...s.provider,
				getObservations: () => {
					reads += 1
					return s.provider.getObservations()
				},
			} as HostToolchainReadinessObservationProvider
			const tools = await buildSessionTools(wrapped, s.executionEnvironment)
			reads = 0
			const model1 = await driveRequest(tools)
			const readsPerRequest = reads
			const repeated = readinessLine(runCommandsDescriptionOfFirstRequest(model1))
			await driveRequest(tools)
			cap("N16", "N", {
				repeated_readiness: tokenOf(repeated, "readiness"),
				probe_starts: invocationCount(log) - probesAfterVerify,
				bounded_reads: readsPerRequest,
			})
		}

		// ---------------- E01: matched independent binding, before first command -----
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const attemptsBefore = attemptSnapshot()
			const before = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("E01", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - before,
			})
		}

		// ---------------- E01_BASELINE: ACTUAL C2-equivalent OUTGOING request --------
		// C7: driven through the REAL outgoing model-request path (registered
		// run_commands description getter), NOT a direct derive helper. The ONLY
		// substituted input is the predecessor label-only context restored at the
		// exact early-projection derive call (see the c7Baseline wrapper above).
		{
			const s = makeProducer()
			writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			c7Baseline.labelOnly = true
			c7Baseline.stripCalls = 0
			c7Baseline.lastOriginalContext = null
			let proj: { readiness: string; reason: string }
			try {
				proj = await observeProjection(s.provider, s.executionEnvironment)
			} finally {
				c7Baseline.labelOnly = false
			}
			// Prove exact scope: the early projection derive was the ONLY substituted
			// call, and it received the BOUND context (effectiveBinding) before strip.
			expect(c7Baseline.stripCalls).toBeGreaterThanOrEqual(1)
			expect((c7Baseline.lastOriginalContext as { effectiveBinding?: string } | null)?.effectiveBinding).toBeTruthy()
			cap("E01_BASELINE", "E", {
				arm: "CONTROLLED_C2_EQUIVALENT_LABEL_ONLY",
				readiness: proj.readiness,
				reason: proj.reason,
			})
		}

		// ---------------- E02: foreign binding, EQUAL labels -------------------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const otherEnv = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: s.fixtureDir }),
			})
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, otherEnv)
			cap("E02", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E03: absent / unavailable / invalid / empty binding --------
		{
			const unestablished = async (env: HostExecutionEnvironmentProvider | undefined) => {
				const s = makeProducer()
				writeFixtureTool(s.fixtureDir, "dafny", "#!/bin/sh\necho 4.11.0\n")
				await authorizeAndVerify(s, ["dafny"])
				const proj = await observeProjection(s.provider, env)
				return proj.readiness === "UNKNOWN" && proj.reason === "EFFECTIVE_CONTEXT_UNESTABLISHED"
			}
			const unavailableEnv = {
				resolve: () => ({ kind: "unavailable", reason: "fixture_unavailable" }),
			} as unknown as HostExecutionEnvironmentProvider
			const invalidEnv = {
				resolve: () => ({ kind: "resolved", provenance: "configured", env: {}, binding: 123 }),
			} as unknown as HostExecutionEnvironmentProvider
			const emptyEnv = {
				resolve: () => ({ kind: "resolved", provenance: "configured", env: {}, binding: "" }),
			} as unknown as HostExecutionEnvironmentProvider
			cap("E03", "E", {
				absent: await unestablished(undefined),
				unavailable: await unestablished(unavailableEnv),
				invalid: await unestablished(invalidEnv),
				empty_binding: await unestablished(emptyEnv),
			})
		}

		// ---------------- E03b: throwing resolver ------------------------------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const throwingEnv = {
				resolve: () => {
					throw new Error("fixture throwing resolver")
				},
			} as unknown as HostExecutionEnvironmentProvider
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, throwingEnv)
			cap("E03b", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E04a/E04b: post-registration revocation / disposal ----------
		{
			const s = makeProducer("aa0534c5-e04a")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const tools = await buildSessionTools(s.provider, s.executionEnvironment)
			await driveRequest(tools)
			s.provider.revokeOwner("aa0534c5-e04a")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const after = readinessLine(runCommandsDescriptionOfFirstRequest(await driveRequest(tools)))
			cap("E04a", "E", {
				readiness: tokenOf(after, "readiness"),
				reason: tokenOf(after, "reason"),
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			const s = makeProducer("aa0534c5-e04b")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const tools = await buildSessionTools(s.provider, s.executionEnvironment)
			await driveRequest(tools)
			s.provider.dispose()
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const after = readinessLine(runCommandsDescriptionOfFirstRequest(await driveRequest(tools)))
			cap("E04b", "E", {
				readiness: tokenOf(after, "readiness"),
				reason: tokenOf(after, "reason"),
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E05a/E05b/E05c: owner / revision / age invalidate -----------
		{
			const s = makeProducer("aa0534c5-e05a")
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const tools = await buildSessionTools(s.provider, s.executionEnvironment)
			await driveRequest(tools)
			s.provider.replaceOwner("aa0534c5-e05a-foreign")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const after = readinessLine(runCommandsDescriptionOfFirstRequest(await driveRequest(tools)))
			cap("E05a", "E", {
				readiness: tokenOf(after, "readiness"),
				reason: tokenOf(after, "reason"),
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			const fixtureDir = makeFixtureDir()
			let revision = "profile:e05b-a"
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0534c5-e05b",
				resolveConfigurationRevision: () => revision,
			})
			const executionEnvironment = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
			})
			const ctx = resolveToolchainVerificationContext(WORKSPACE_ROOT)
			const producer = createToolchainVerificationProducer({
				provider,
				resolveWorkspaceTrust: () => true,
				resolveContext: () => ({ ...ctx, configurationRevision: revision }),
				resolveExecutionEnvironment: executionEnvironment,
			})
			const log = writeCountingFixtureTool(fixtureDir, "dafny", "echo 4.11.0\n")
			await producer.verify(
				mintOperatorToolchainVerificationAuthorization({
					tools: ["dafny"],
					context: { ...ctx, configurationRevision: revision },
				}),
			)
			revision = "profile:e05b-b"
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(provider, executionEnvironment)
			cap("E05b", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			let fakeNow = 1_800_000_000_000
			const fixtureDir = makeFixtureDir()
			const log = writeCountingFixtureTool(fixtureDir, "dafny", "echo 4.11.0\n")
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0534c5-e05c",
				resolveConfigurationRevision: resolveToolchainConfigurationRevision,
				now: () => fakeNow,
			})
			const executionEnvironment = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
			})
			const ctx = resolveToolchainVerificationContext(WORKSPACE_ROOT)
			const res = executionEnvironment.resolve()
			const binding = res.kind === "resolved" ? res.binding : ""
			provider.recordHostObservation({
				tool: "dafny",
				observed: "AVAILABLE",
				environment: ctx.environment,
				packageIdentity: ctx.packageIdentity,
				effectiveBinding: binding,
				observedAt: fakeNow,
			})
			fakeNow += 700_000
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(provider, executionEnvironment)
			cap("E05c", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E06a/E06b: no accepted observation / malformed result -------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("E06a", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo not-a-version\n")
			await authorizeAndVerify(s, ["dafny"])
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("E06b", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E07: repeated same bound status, zero new probe ------------
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const attemptsBefore = attemptSnapshot()
			const before = invocationCount(log)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("E07", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - before,
			})
		}

		// ---------------- E08: native receiving path unestablished, host positive ----
		{
			const s = makeProducer()
			const log = writeCountingFixtureTool(s.fixtureDir, "dafny", "echo 4.11.0\n")
			await authorizeAndVerify(s, ["dafny"])
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: WORKSPACE_ROOT,
				// C8: the E08 fixture's nonzero exit is EXPLICIT (exit code 1).
				getTerminalManager: () => createInertTerminalManager(1) as never,
				toolchainReadinessObservationProvider: s.provider,
				toolchainExecutionEnvironmentProvider: s.executionEnvironment,
			})
			const tool = tools.find((candidate) => candidate.name === "run_commands")
			if (!tool) throw new Error("the ordinary runtime construction did not register run_commands")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(log)
			let text = ""
			try {
				const results = await tool.execute({ commands: ["echo inert"] }, TOOL_CONTEXT)
				text = JSON.stringify(results)
			} catch (error) {
				if (error instanceof CommandExitError) {
					const ce = error as { output?: string; exitCode?: number }
					text = `${ce.output ?? ""}\n[Command exited with code ${ce.exitCode}]`
				} else {
					throw error
				}
			}
			const line = text.split(/\n|\\n/).find((l) => l.includes("tool=dafny ")) ?? ""
			cap("E08", "E", {
				readiness: tokenOf(line, "readiness"),
				reason: tokenOf(line, "reason"),
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(log) - startsBefore,
			})
		}

		// ---------------- E09: trusted bound negative --------------------------------
		{
			const s = makeProducer()
			await authorizeAndVerify(s, ["dafny"])
			// No fixture executable exists in this arm (authorizeAndVerify observed
			// ENOENT), so no fixture child can start; measure attempts via the
			// observer and starts over the (never-created) fixture sentinel path.
			const absentLog = path.join(s.fixtureDir, "dafny.invocations")
			const attemptsBefore = attemptSnapshot()
			const startsBefore = invocationCount(absentLog)
			const proj = await observeProjection(s.provider, s.executionEnvironment)
			cap("E09", "E", {
				readiness: proj.readiness,
				reason: proj.reason,
				attempts: attemptSnapshot() - attemptsBefore,
				starts: invocationCount(absentLog) - startsBefore,
			})
		}

		// ---------------- persist the bound envelope ---------------------------------
		const context = resolveCaptureContext("DNE_RUNTIME")
		writeCaptureEnvelope(context, "DNE_RUNTIME", rows)
		expect(rows.length).toBe(47)
		expect(new Set(rows.map((r) => r.key)).size).toBe(47)
	})
})
