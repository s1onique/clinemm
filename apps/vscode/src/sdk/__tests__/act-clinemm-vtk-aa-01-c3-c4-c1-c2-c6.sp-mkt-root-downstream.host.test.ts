/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6 — SP-MKT-ROOT-DOWNSTREAM witness.
 *
 * Drives the MKT raw-root fallback through the REAL downstream validator AND
 * profile generator instead of a controlled backend that fabricates a profile.
 *
 * REAL production seam exercised end to end:
 *   buildSdkControllerResolveHostAuthorization
 *     -> buildSdkControllerPathAuthorityEvidence (real filesystem)
 *     -> getCommandHostAuthorization / buildTempAuthorityEvidence
 *        (controlled Darwin probe for platform / /usr/bin/mktemp identity /
 *         getconf response / collector root realpath ONLY)
 *   -> buildSdkControllerEvaluateCommandToolApproval
 *     -> evaluateCommandToolApprovalWithPlan (real policy / plan)
 *   -> SdkInteractionCoordinator -> AgentRuntime (real)
 *   -> createVscodeRunCommandsTool -> CommandJobManager.start (real)
 *   -> SeatbeltSandboxBackendExperimental.prepare (REAL selected backend)
 *        -> canonicalizeSandboxRoot + generateSeatbeltProfile (REAL validator)
 *   -> controlled supervisor (CommandJobManagerOptions.spawnFactory) — NO OS spawn.
 *
 * Controlled substitutions (narrow):
 *   - process.platform is redefined inside withControlledPlatform and restored.
 *   - fs.realpathSync delegates to the REAL implementation EXCEPT the registered
 *     probe entries (/usr/bin/mktemp identity and the getconf temp-root string).
 *     The getconf temp-root override is scoped: it can be RELEASED at the
 *     downstream boundary so that ONLY the host collector's canonicalization
 *     attempt fails and the REAL downstream canonicalizeSandboxRoot (real
 *     fs.realpathSync) then observes the actual on-disk resolution.
 *   - child_process.spawnSync returns the controlled getconf response and REFUSES
 *     /usr/bin/sandbox-exec and /usr/bin/which (recording them) so no native OS
 *     process is ever launched.
 *
 * NOT claimed: LIVE, native Seatbelt enforcement, OS command execution. The
 * profile bytes are produced by the REAL generateSeatbeltProfile for the REAL
 * composed capability; no /usr/bin/sandbox-exec is launched.
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { AgentRuntime, type AgentTool } from "@cline/agents"
import {
	type CommandCapability,
	type CommandHostAuthorization,
	type SandboxBackend,
	type SandboxMode,
	SeatbeltSandboxBackendExperimental,
	type SupervisableShellProcess,
} from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { resolveActiveTemporaryExternalCanonicalRootsFromBackingFile } from "@shared/storage/temporaryExternalPathAuthorities"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const w2Mocks = vi.hoisted(() => ({
	getGlobalSettingsKey: vi.fn(() => "default"),
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: w2Mocks.getGlobalSettingsKey }),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

// ---------------------------------------------------------------------------
// Controlled Darwin probe substitution (narrow, see header).
// ---------------------------------------------------------------------------
const probeState = vi.hoisted(() => ({
	realpathOverrides: new Map<string, { kind: "path"; value: string } | { kind: "throw"; message: string }>(),
	realpathCalls: [] as Array<{ key: string; outcome: "real" | "override-path" | "override-throw" }>,
	spawnCalls: [] as Array<{ command: string; args: string[] }>,
	getconf: null as
		| null
		| { kind: "ok"; stdout: string }
		| { kind: "status"; status: number; stdout: string }
		| { kind: "throw"; message: string },
}))

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>()
	const wrappedRealpathSync = ((p: unknown, ...rest: unknown[]) => {
		const key = String(p)
		const override = probeState.realpathOverrides.get(key)
		if (override !== undefined) {
			if (override.kind === "throw") {
				probeState.realpathCalls.push({ key, outcome: "override-throw" })
				throw new Error(override.message)
			}
			probeState.realpathCalls.push({ key, outcome: "override-path" })
			return override.value
		}
		probeState.realpathCalls.push({ key, outcome: "real" })
		return (actual.realpathSync as (...args: unknown[]) => unknown)(p, ...rest)
	}) as typeof actual.realpathSync
	const actualDefault = (actual as unknown as { default?: Record<string, unknown> }).default ?? actual
	return {
		...actual,
		realpathSync: wrappedRealpathSync,
		default: { ...actualDefault, realpathSync: wrappedRealpathSync },
	}
})

vi.mock("node:child_process", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:child_process")>()
	const wrappedSpawnSync = ((command: unknown, args?: unknown, _options?: unknown) => {
		const argList = Array.isArray(args) ? args.map(String) : []
		probeState.spawnCalls.push({ command: String(command), args: argList })
		if (String(command) === "/usr/bin/getconf") {
			const configured = probeState.getconf
			if (configured === null) {
				throw new Error("c6: getconf probe invoked without a controlled response configured")
			}
			if (configured.kind === "throw") {
				throw new Error(configured.message)
			}
			if (configured.kind === "status") {
				return {
					pid: 4242,
					output: [null, configured.stdout, ""],
					stdout: configured.stdout,
					stderr: "",
					status: configured.status,
					signal: null,
					error: undefined,
				} as never
			}
			return {
				pid: 4242,
				output: [null, configured.stdout, ""],
				stdout: configured.stdout,
				stderr: "",
				status: 0,
				signal: null,
				error: undefined,
			} as never
		}
		// No native OS process may be launched by this witness.
		throw new Error(`c6: refused uncontrolled native subprocess ${String(command)}`)
	}) as typeof actual.spawnSync
	const actualDefault = (actual as unknown as { default?: Record<string, unknown> }).default ?? actual
	return {
		...actual,
		spawnSync: wrappedSpawnSync,
		default: { ...actualDefault, spawnSync: wrappedSpawnSync },
	}
})

async function withControlledPlatform<T>(platform: NodeJS.Platform, fn: () => Promise<T>): Promise<T> {
	const descriptor = Object.getOwnPropertyDescriptor(process, "platform")
	Object.defineProperty(process, "platform", { value: platform, configurable: true, enumerable: true, writable: false })
	try {
		return await fn()
	} finally {
		if (descriptor) {
			Object.defineProperty(process, "platform", descriptor)
		}
	}
}

type ControlledDarwinProbe = {
	readonly rootRaw: string
	readonly rootCanonical: string
	getconfCalls: () => string[]
	realpathCalls: () => Array<{ key: string; outcome: "real" | "override-path" | "override-throw" }>
	releaseRootOverride: () => void
}

function configureControlledDarwinProbe(opts?: {
	executableRealpath?: string | { readonly throw: string }
	rootRaw?: string
	rootCanonical?: string | { readonly throw: string }
	getconf?: {
		readonly kind: "ok" | "status" | "throw"
		readonly stdout?: string
		readonly status?: number
		readonly message?: string
	}
}): ControlledDarwinProbe {
	const rootRaw = opts?.rootRaw ?? "/var/folders/c6/c6probe/T"
	const configuredCanonical = opts?.rootCanonical ?? "/private/var/folders/c6/c6probe/T"
	probeState.realpathCalls.length = 0
	probeState.spawnCalls.length = 0
	probeState.realpathOverrides.clear()

	const executable = opts?.executableRealpath ?? "/usr/bin/mktemp"
	probeState.realpathOverrides.set(
		"/usr/bin/mktemp",
		typeof executable === "string" ? { kind: "path", value: executable } : { kind: "throw", message: executable.throw },
	)
	probeState.realpathOverrides.set(
		rootRaw,
		typeof configuredCanonical === "string"
			? { kind: "path", value: configuredCanonical }
			: { kind: "throw", message: configuredCanonical.throw },
	)

	const getconf = opts?.getconf ?? { kind: "ok" as const }
	if (getconf.kind === "ok") {
		probeState.getconf = { kind: "ok", stdout: `${rootRaw}\n` }
	} else if (getconf.kind === "status") {
		probeState.getconf = { kind: "status", status: getconf.status ?? 1, stdout: getconf.stdout ?? "" }
	} else {
		probeState.getconf = { kind: "throw", message: getconf.message ?? "controlled getconf failure" }
	}

	return {
		rootRaw,
		rootCanonical: typeof configuredCanonical === "string" ? configuredCanonical : rootRaw,
		getconfCalls: () =>
			probeState.spawnCalls.filter((call) => call.command === "/usr/bin/getconf").map((call) => call.args.join(" ")),
		realpathCalls: () => [...probeState.realpathCalls],
		releaseRootOverride: () => {
			probeState.realpathOverrides.delete(rootRaw)
		},
	}
}

function resetControlledProbe(): void {
	probeState.realpathOverrides.clear()
	probeState.realpathCalls.length = 0
	probeState.spawnCalls.length = 0
	probeState.getconf = null
}

/**
 * Env-gated evidence dump. Writes the ACTUAL observed bytes (profile text,
 * typed capability, root/canonical facts, counts) to disk when
 * `AA01_C6_MKT_EVIDENCE_DIR` is set. A no-op otherwise, so the witness stays
 * side-effect-free in ordinary test runs.
 */
function dumpEvidence(name: string, content: string): void {
	const dir = process.env.AA01_C6_MKT_EVIDENCE_DIR?.trim()
	if (!dir) return
	mkdirSync(dir, { recursive: true })
	writeFileSync(join(dir, name), content, "utf8")
}

// ---------------------------------------------------------------------------
// Owned on-disk fixtures. `fixtureRoot` is a real, canonical directory; the
// `aliasPath` symlink is a real valid lexical alias resolving to it. The
// `missingRawRoot` is a real nonexistent owned path (no filesystem change).
// ---------------------------------------------------------------------------
let workspaceRoot: string
let insideDir: string
let fixtureRoot: string
let fixtureRootIndependentRealpath: string
let aliasPath: string
let missingRawRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/c6mkt-"))
	fixtureRoot = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/c6mkt-root-")))
	// Independent expected canonical root derived from the fixture itself.
	fixtureRootIndependentRealpath = realpathSync(fixtureRoot)
	// Real valid alias (symlink) resolving to the fixture root.
	aliasPath = join(insideDir, "temp-root-alias")
	symlinkSync(fixtureRoot, aliasPath, "dir")
	// A real owned path that does not exist on disk (never created).
	missingRawRoot = join(workspaceRoot, ".factory/tmp/c6mkt-missing-does-not-exist")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
	try {
		if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, input: unknown, toolName = "run_commands"): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			input,
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

type DecisionRecord = {
	toolCallId: string | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	reason: string | undefined
	matchedRuleSource: string | undefined
	hasExecutionPlan: boolean
	executionPlan: unknown
	mandatorySeatbeltExecution: boolean | undefined
}

function buildSeam(initial?: { sessionId?: string; persisted?: AutoApprovalSettings; sandboxMode?: SandboxMode }) {
	const store = new SessionAutoApprovalStore()
	const state = {
		sessionId: initial?.sessionId ?? "task-aa01-c3c4c1c2c6",
		persisted: initial?.persisted ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		sandboxMode: initial?.sandboxMode as SandboxMode | undefined,
	}
	const backingFilePath = join(insideDir, `globalState-${Math.random().toString(36).slice(2)}.json`)

	const task = createTaskProxy(state.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)

	const decisions: DecisionRecord[] = []
	const decisionHostAuths: CommandHostAuthorization[] = []

	const productionResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => state.persisted,
		getSessionId: () => state.sessionId,
		getOverride: (sid) => store.getOverride(sid),
		resolveActiveTemporaryExternalCanonicalRoots: () =>
			resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({ backingFilePath }),
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => workspaceRoot,
				getWorkspacePaths: async () => [workspaceRoot],
				getWorkspaceRoot: async () => workspaceRoot,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => state.sandboxMode,
	})

	const recordDecision = (
		toolCallId: string | undefined,
		result: {
			approved: boolean
			decision?: { kind?: string; source?: string; reason?: string; matchedRuleSource?: string }
			executionPlan?: unknown
			mandatorySeatbeltExecution?: boolean
		},
	) => {
		decisions.push({
			toolCallId,
			approved: result.approved,
			kind: result.decision?.kind,
			source: result.decision?.source,
			reason: result.decision?.reason,
			matchedRuleSource: result.decision?.matchedRuleSource,
			hasExecutionPlan: result.executionPlan !== undefined,
			executionPlan: result.executionPlan,
			mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
		})
	}

	// The EXACT production callback the Controller constructor registers.
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (toolName, requestInput) => {
			const resolved = await productionResolveHostAuthorization(toolName, requestInput)
			decisionHostAuths.push(resolved.hostAuthorization)
			return resolved
		},
		getHelper: () => ({ invoke: async (_input: unknown) => null }) as never,
	})
	const evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
		const result = await callback({
			sessionId: state.sessionId,
			toolName: request.toolName,
			input: request.input,
		})
		if (result !== undefined) {
			recordDecision(request.toolCallId, result)
		}
		return result ?? undefined
	}

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => state.sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
		evaluateCommandToolApproval: evaluateCommandToolApproval as never,
		getCwd: () => workspaceRoot,
	})

	return {
		store,
		state,
		task,
		messages,
		coordinator,
		decisions,
		decisionHostAuths,
		backingFilePath,
	}
}

// ---------------------------------------------------------------------------
// REAL downstream harness: real selected Seatbelt backend prepare() (real
// canonicalizeSandboxRoot + real generateSeatbeltProfile) reached through the
// real CommandJobManager.start() -> controlled supervisor (NO OS spawn).
// ---------------------------------------------------------------------------
type CapturedSupervisor = {
	ordinal: number
	executable: string
	args: string[]
	cwd: string | undefined
	env: Record<string, string>
	envSemantics: string | undefined
	input: string | undefined
	profilePath: string | undefined
	profileText: string | undefined
	profileSha256: string | undefined
}

function makeControlledSupervisorProcess(): SupervisableShellProcess {
	return {
		exit: Promise.resolve({ exitCode: 0, signal: null }),
		killTree: async () => {},
		terminateTree: async () => ({ treeTerminated: true, escalatedToKill: false, epermDetected: false }),
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		pid: 43210,
		pgid: 43210,
	} as unknown as SupervisableShellProcess
}

type RealPrepareTrace = {
	capability: Record<string, unknown>
	command: { executable: string; args: string[]; cwd: string; env: Record<string, string>; input: string | undefined }
}

function buildMktHarness(opts?: {
	onBeforeRawExecute?: (observation: { index: number; toolCallId: string | undefined; input: unknown }) => Promise<void> | void
}) {
	const supervisors: CapturedSupervisor[] = []
	const realPreparations: RealPrepareTrace[] = []
	// The real selected backend, wrapped ONLY to observe the exact input it
	// receives; prepare() semantics are the real Seatbelt implementation.
	const observedRealBackend: SandboxBackend = {
		id: SeatbeltSandboxBackendExperimental.id,
		isAvailable: () => SeatbeltSandboxBackendExperimental.isAvailable(),
		prepare: async (input: {
			capability: CommandCapability
			command: { executable: string; args: readonly string[]; cwd: string; env?: Record<string, string>; input?: string }
		}) => {
			realPreparations.push({
				capability: input.capability as unknown as Record<string, unknown>,
				command: {
					executable: input.command.executable,
					args: [...input.command.args],
					cwd: input.command.cwd,
					env: { ...(input.command.env ?? {}) },
					input: input.command.input,
				},
			})
			return SeatbeltSandboxBackendExperimental.prepare(input as never)
		},
	}
	const manager = new CommandJobManager({
		sandboxBackendResolver: async () => observedRealBackend,
		experimentalSandboxWorkspaceRoots: [workspaceRoot],
		spawnFactory: (config) => {
			const args = [...config.args]
			let profilePath: string | undefined
			let profileText: string | undefined
			let profileSha256: string | undefined
			if (config.executable === "/usr/bin/sandbox-exec" && args[0] === "-f" && typeof args[1] === "string") {
				profilePath = args[1]
				try {
					profileText = readFileSync(profilePath, "utf8")
					profileSha256 = createHash("sha256").update(profileText).digest("hex")
				} catch {
					profileText = undefined
				}
			}
			supervisors.push({
				ordinal: supervisors.length,
				executable: config.executable,
				args,
				cwd: (config as { cwd?: string }).cwd,
				env: { ...config.env },
				envSemantics: (config as { envSemantics?: string }).envSemantics,
				input: config.input,
				profilePath,
				profileText,
				profileSha256,
			})
			return makeControlledSupervisorProcess()
		},
	})
	const rawTool = createVscodeRunCommandsTool({
		cwd: workspaceRoot,
		getTerminalManager: () => {
			throw new Error("c6: foreground terminal path is not used in this harness")
		},
		commandJobManager: manager,
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundWaitBudgetMs: 5_000,
		backgroundExecutionDeadlineMs: 10_000,
	})
	const admissions: Array<{ toolCallId: string | undefined; input: unknown }> = []
	const results: unknown[] = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (input: unknown, context: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (input: unknown, context: AgentToolContext) => {
		const toolCallId = (context as { toolCallId?: string }).toolCallId
		admissions.push({ toolCallId, input })
		if (opts?.onBeforeRawExecute) {
			await opts.onBeforeRawExecute({ index: admissions.length - 1, toolCallId, input })
		}
		const out = await (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			input,
			context,
		)
		results.push(out)
		return out
	}
	const startSpy = vi.spyOn(manager, "start")
	return { manager, countedTool, admissions, results, supervisors, realPreparations, startSpy }
}

async function disposeMktHarness(h: ReturnType<typeof buildMktHarness>): Promise<void> {
	h.startSpy.mockRestore()
	await h.manager.dispose()
}

function buildRuntimeWithTools(
	seam: ReturnType<typeof buildSeam>,
	tools: AgentTool[],
	steps: Array<() => AgentModelEvent[]>,
): AgentRuntime {
	return new AgentRuntime({
		sessionId: seam.state.sessionId,
		agentId: "agent-aa01-c3c4c1c2c6",
		conversationId: "conv-aa01-c3c4c1c2c6",
		model: new ScriptedModel(steps),
		tools,
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.coordinator.handleRequestToolApproval(request),
	})
}

/** Extract the emitted `(allow file-write-create ...)` block from a REAL profile. */
function extractCreateOnlyRule(profileText: string | undefined): string | undefined {
	if (!profileText) return undefined
	const lines = profileText.split("\n")
	const start = lines.findIndex((l) => l.includes("(allow file-write-create"))
	if (start === -1) return undefined
	const block: string[] = [lines[start]]
	for (let i = start + 1; i < lines.length; i++) {
		block.push(lines[i])
		if (lines[i].trim() === ")") break
	}
	return block.join("\n")
}

function sandboxExecSpawnCount(): number {
	return probeState.spawnCalls.filter((c) => c.command === "/usr/bin/sandbox-exec").length
}

describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6 SP-MKT-ROOT-DOWNSTREAM", () => {
	afterEach(() => {
		resetControlledProbe()
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		delete process.env.CLINEMM_SAFE_YOLO_NETWORK
		delete process.env.CLINEMM_SAFE_YOLO_SSH_AGENT
	})

	it("MKT-D1 canonical positive: reviewed /usr/bin/mktemp -d under bound ALL — real host fact, typed create-only root, REAL selected backend accepts the correct root constraint; emitted profile bytes bound to the command; controlled supervisor only", async () => {
		const probe = configureControlledDarwinProbe({ rootRaw: fixtureRoot, rootCanonical: fixtureRoot })
		await withControlledPlatform("darwin", async () => {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
			delete process.env.CLINEMM_SAFE_YOLO_NETWORK
			delete process.env.CLINEMM_SAFE_YOLO_SSH_AGENT
			const seam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
			seam.store.setOverride(seam.state.sessionId, "all")
			const h = buildMktHarness()
			try {
				const toolCallId = "tc_mkt_d1_canonical_positive"
				const runtime = buildRuntimeWithTools(
					seam,
					[h.countedTool],
					[toolCallStep(toolCallId, { commands: ["/usr/bin/mktemp -d"] }), finishStep],
				)
				const result = await runtime.run("MKT-D1 canonical positive")
				expect(result.status).toBe("completed")

				// 1. Real host fact (controlled Darwin probe).
				expect(probe.getconfCalls()).toEqual(["DARWIN_USER_TEMP_DIR"])
				expect(seam.decisionHostAuths).toHaveLength(1)
				const evidence = seam.decisionHostAuths[0].tempAuthorityEvidence
				expect(evidence).toMatchObject({
					platform: "darwin",
					executablePath: "/usr/bin/mktemp",
					executableRealpath: "/usr/bin/mktemp",
					darwinUserTempRoot: fixtureRoot,
					canonicalDarwinUserTempRoot: fixtureRootIndependentRealpath,
				})

				// 2. Real policy admitted with the typed create-only capability.
				expect(seam.decisions[0]).toMatchObject({
					toolCallId,
					approved: true,
					kind: "allow",
					source: "host_mode_all_seatbelt_required",
					matchedRuleSource: "host_safe_mktemp_default_temp",
					mandatorySeatbeltExecution: true,
				})
				expect(h.admissions).toHaveLength(1)
				expect(h.startSpy).toHaveBeenCalledTimes(1)
				const ctx = h.startSpy.mock.calls[0][1] as AgentToolContext & {
					perCommandExecutionCapability?: unknown
				}
				expect(ctx.perCommandExecutionCapability).toEqual({
					kind: "filesystem-create-only",
					roots: [fixtureRootIndependentRealpath],
				})

				// 3. REAL selected backend received the create-only root.
				expect(h.realPreparations).toHaveLength(1)
				expect(h.realPreparations[0].capability.createOnlyRoots).toEqual([fixtureRootIndependentRealpath])

				// 4. Controlled supervisor admitted once; real profile bound to command.
				expect(h.supervisors).toHaveLength(1)
				const sup = h.supervisors[0]
				expect(sup.executable).toBe("/usr/bin/sandbox-exec")
				expect(sup.args[0]).toBe("-f")
				const rule = extractCreateOnlyRule(sup.profileText)
				expect(rule, "MKT_D1_CREATE_ONLY_RULE_PRESENT").toBeDefined()
				expect(rule).toContain(`(subpath "${fixtureRootIndependentRealpath}")`)
				expect(sup.profileSha256).toBe(
					createHash("sha256")
						.update(sup.profileText ?? "")
						.digest("hex"),
				)
				expect(JSON.stringify(sup.args)).toContain("/usr/bin/mktemp -d")
				dumpEvidence("D1-canonical-positive.profile.txt", sup.profileText ?? "")
				dumpEvidence(
					"D1-canonical-positive.evidence.json",
					JSON.stringify(
						{
							case: "MKT-D1",
							classification: "CANONICAL_POSITIVE",
							rawHostGetconfRoot: fixtureRoot,
							canonicalDarwinUserTempRoot: evidence?.canonicalDarwinUserTempRoot,
							capabilityRoot: fixtureRootIndependentRealpath,
							backendCreateOnlyRoots: h.realPreparations[0].capability.createOnlyRoots,
							profileSha256: sup.profileSha256,
							profileRule: extractCreateOnlyRule(sup.profileText),
							supervisorExecutable: sup.executable,
							supervisorArgs: sup.args,
							supervisorCount: h.supervisors.length,
							sandboxExecSpawnCount: sandboxExecSpawnCount(),
							getconfCalls: probe.getconfCalls(),
						},
						null,
						2,
					),
				)
				expect(sandboxExecSpawnCount()).toBe(0)
			} finally {
				await disposeMktHarness(h)
			}
		})
	})

	it("MKT-D2 raw host fallback alias: collector realpath attempt fails (controlled), raw getconf root retained in the capability, REAL downstream backend canonicalizes the real alias -> CANONICALIZED_AT_BACKEND confined to the intended root", async () => {
		const probe = configureControlledDarwinProbe({
			rootRaw: aliasPath,
			rootCanonical: { throw: "controlled collector root realpath failure (EACCES)" },
		})
		await withControlledPlatform("darwin", async () => {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
			delete process.env.CLINEMM_SAFE_YOLO_NETWORK
			delete process.env.CLINEMM_SAFE_YOLO_SSH_AGENT
			const seam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
			seam.store.setOverride(seam.state.sessionId, "all")
			let releasedAtDownstream = false
			const h = buildMktHarness({
				onBeforeRawExecute: () => {
					// Downstream boundary (after the collector decision, before the
					// real manager consumes the capability): release ONLY the collector
					// root override so the REAL canonicalizeSandboxRoot runs the real
					// fs.realpathSync at the backend.
					probe.releaseRootOverride()
					releasedAtDownstream = true
				},
			})
			try {
				const toolCallId = "tc_mkt_d2_raw_fallback_alias"
				const runtime = buildRuntimeWithTools(
					seam,
					[h.countedTool],
					[toolCallStep(toolCallId, { commands: ["/usr/bin/mktemp -d"] }), finishStep],
				)
				const result = await runtime.run("MKT-D2 raw fallback alias")
				expect(result.status).toBe("completed")

				// Collector: the ONE realpath attempt on the raw alias threw.
				const collectorThrow = probe.realpathCalls().filter((r) => r.key === aliasPath && r.outcome === "override-throw")
				expect(collectorThrow.length).toBe(1)
				expect(probe.getconfCalls()).toEqual(["DARWIN_USER_TEMP_DIR"])

				// RAW_HOST_GETCONF_ROOT: the fallback kept the host-sourced raw alias.
				const evidence = seam.decisionHostAuths[0].tempAuthorityEvidence
				expect(evidence).toMatchObject({
					platform: "darwin",
					executablePath: "/usr/bin/mktemp",
					executableRealpath: "/usr/bin/mktemp",
					darwinUserTempRoot: aliasPath,
					canonicalDarwinUserTempRoot: aliasPath,
				})

				// Policy scope uses the host-owned RAW string; never model input.
				expect(seam.decisions[0]).toMatchObject({
					toolCallId,
					approved: true,
					kind: "allow",
					source: "host_mode_all_seatbelt_required",
					matchedRuleSource: "host_safe_mktemp_default_temp",
					mandatorySeatbeltExecution: true,
				})
				const ctx = h.startSpy.mock.calls[0][1] as AgentToolContext & {
					perCommandExecutionCapability?: unknown
				}
				expect(ctx.perCommandExecutionCapability).toEqual({
					kind: "filesystem-create-only",
					roots: [aliasPath],
				})

				// REAL backend received the raw alias. The SDK-core canonicalizer runs
				// the REAL fs.realpathSync (a different module instance from the
				// collector mock), so the downstream resolution is observed through the
				// ACTUAL profile output, not through the collector probe table.
				expect(releasedAtDownstream).toBe(true)
				expect(h.realPreparations).toHaveLength(1)
				expect(h.realPreparations[0].capability.createOnlyRoots).toEqual([aliasPath])
				// Only the collector attempt threw; no later override-throw occurred
				// (the override was released at the downstream boundary).
				expect(probe.realpathCalls().filter((r) => r.key === aliasPath && r.outcome === "override-throw").length).toBe(1)

				// CANONICALIZED_AT_BACKEND: input capability root = raw alias,
				// emitted profile create-only rule = independent canonical fixture
				// root. That raw-in/canonical-out composition is only possible if the
				// REAL backend canonicalized the alias against the real filesystem.
				expect(h.supervisors).toHaveLength(1)
				const rule = extractCreateOnlyRule(h.supervisors[0].profileText)
				expect(rule, "MKT_D2_CREATE_ONLY_RULE_PRESENT").toBeDefined()
				expect(rule).toContain(`(subpath "${fixtureRootIndependentRealpath}")`)
				expect(rule).not.toContain(`(subpath "${aliasPath}")`)
				expect(fixtureRootIndependentRealpath).toBe(realpathSync(fixtureRoot))
				expect(fixtureRootIndependentRealpath).not.toBe(aliasPath)
				dumpEvidence("D2-raw-fallback-alias.profile.txt", h.supervisors[0].profileText ?? "")
				dumpEvidence(
					"D2-raw-fallback-alias.evidence.json",
					JSON.stringify(
						{
							case: "MKT-D2",
							classification: "CANONICALIZED_AT_BACKEND",
							rawHostGetconfRoot: aliasPath,
							collectorRealpathOutcome: "override-throw",
							canonicalDarwinUserTempRoot: evidence?.canonicalDarwinUserTempRoot,
							capabilityRoot: aliasPath,
							independentExpectedCanonical: fixtureRootIndependentRealpath,
							profileRule: extractCreateOnlyRule(h.supervisors[0].profileText),
							profileSha256: h.supervisors[0].profileSha256,
							supervisorCount: h.supervisors.length,
							sandboxExecSpawnCount: sandboxExecSpawnCount(),
						},
						null,
						2,
					),
				)
				expect(sandboxExecSpawnCount()).toBe(0)
			} finally {
				await disposeMktHarness(h)
			}
		})
	})

	it("MKT-D3 invalid/unresolvable raw root: collector fallback retains a nonexistent host root, REAL downstream backend REFUSED_AT_BACKEND (canonicalization-failed) — zero supervisor, no OS spawn, fail-closed", async () => {
		const probe = configureControlledDarwinProbe({
			rootRaw: missingRawRoot,
			rootCanonical: { throw: "controlled collector root realpath failure (ENOENT)" },
		})
		await withControlledPlatform("darwin", async () => {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
			delete process.env.CLINEMM_SAFE_YOLO_NETWORK
			delete process.env.CLINEMM_SAFE_YOLO_SSH_AGENT
			const seam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
			seam.store.setOverride(seam.state.sessionId, "all")
			let releasedAtDownstream = false
			const h = buildMktHarness({
				onBeforeRawExecute: () => {
					probe.releaseRootOverride()
					releasedAtDownstream = true
				},
			})
			try {
				const toolCallId = "tc_mkt_d3_unresolvable_raw_root"
				const runtime = buildRuntimeWithTools(
					seam,
					[h.countedTool],
					[toolCallStep(toolCallId, { commands: ["/usr/bin/mktemp -d"] }), finishStep],
				)
				const result = await runtime.run("MKT-D3 unresolvable raw root")
				expect(result.status).toBe("completed")

				// Collector fallback retained the nonexistent host root.
				expect(seam.decisionHostAuths[0].tempAuthorityEvidence).toMatchObject({
					darwinUserTempRoot: missingRawRoot,
					canonicalDarwinUserTempRoot: missingRawRoot,
				})
				// The policy layer never verifies existence; it admitted the raw root.
				expect(seam.decisions[0]).toMatchObject({
					toolCallId,
					approved: true,
					kind: "allow",
					matchedRuleSource: "host_safe_mktemp_default_temp",
				})
				expect(h.admissions).toHaveLength(1)
				expect(h.startSpy).toHaveBeenCalledTimes(1)

				// REAL backend received the nonexistent raw root. The collector's
				// override was released; the SDK-core canonicalizer used the REAL
				// fs.realpathSync and hit ENOENT for the missing root.
				expect(releasedAtDownstream).toBe(true)
				expect(h.realPreparations).toHaveLength(1)
				expect(h.realPreparations[0].capability.createOnlyRoots).toEqual([missingRawRoot])
				expect(
					probe.realpathCalls().filter((r) => r.key === missingRawRoot && r.outcome === "override-throw").length,
				).toBe(1)

				// REFUSED_AT_BACKEND: zero supervisor, zero sandbox-exec spawn.
				expect(h.supervisors).toHaveLength(0)
				expect(sandboxExecSpawnCount()).toBe(0)
				const resultsJson = JSON.stringify(h.results)
				expect(resultsJson).toContain("sandbox-prepare-failed")
				expect(resultsJson).toContain("canonicalization-failed")
				// The real backend refused specifically on the create-only root.
				expect(resultsJson).toContain("failed to canonicalize createOnlyRoot")
				expect(resultsJson).toContain(missingRawRoot)
				dumpEvidence(
					"D3-unresolvable-raw-root.evidence.json",
					JSON.stringify(
						{
							case: "MKT-D3",
							classification: "REFUSED_AT_BACKEND",
							rawHostGetconfRoot: missingRawRoot,
							canonicalDarwinUserTempRoot:
								seam.decisionHostAuths[0].tempAuthorityEvidence?.canonicalDarwinUserTempRoot,
							capabilityRoot: missingRawRoot,
							backendCreateOnlyRoots: h.realPreparations[0].capability.createOnlyRoots,
							supervisorCount: h.supervisors.length,
							sandboxExecSpawnCount: sandboxExecSpawnCount(),
							refusalJobResult: h.results,
						},
						null,
						2,
					),
				)
			} finally {
				await disposeMktHarness(h)
			}
		})
	})

	it("MKT-D4 isolation: mixed plan [reviewed mktemp, ordinary neighbor] through the REAL backend — per-command create-only root confined to the reviewed entry; a fresh later occurrence neither probes nor inherits; forged authority metadata is schema-refused", async () => {
		const probe = configureControlledDarwinProbe({ rootRaw: fixtureRoot, rootCanonical: fixtureRoot })
		await withControlledPlatform("darwin", async () => {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
			delete process.env.CLINEMM_SAFE_YOLO_NETWORK
			delete process.env.CLINEMM_SAFE_YOLO_SSH_AGENT
			const h = buildMktHarness()
			try {
				// --- 1. Mixed plan through the real policy/coordinator/runtime/tool/manager/backend.
				const mixedSeam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
				mixedSeam.store.setOverride(mixedSeam.state.sessionId, "all")
				const runtimeMixed = buildRuntimeWithTools(
					mixedSeam,
					[h.countedTool],
					[toolCallStep("tc_mkt_d4_mixed", { commands: ["/usr/bin/mktemp -d", "/bin/echo c6-neighbor"] }), finishStep],
				)
				const mixedResult = await runtimeMixed.run("MKT-D4 mixed plan")
				expect(mixedResult.status).toBe("completed")

				expect(mixedSeam.decisions[0]).toMatchObject({
					toolCallId: "tc_mkt_d4_mixed",
					approved: true,
					kind: "allow",
					source: "host_mode_all_seatbelt_required",
				})
				expect(h.admissions).toHaveLength(1)
				expect(h.startSpy).toHaveBeenCalledTimes(2)
				expect(h.realPreparations).toHaveLength(2)
				expect(h.supervisors).toHaveLength(2)
				expect(probe.getconfCalls()).toEqual(["DARWIN_USER_TEMP_DIR"])

				// Identify by ACTUAL command identity + ordinal, not counts alone.
				const callCommands = h.startSpy.mock.calls.map((c) => String((c[0] as { command?: string }).command))
				expect(callCommands[0]).toContain("/usr/bin/mktemp -d")
				expect(callCommands[1]).toContain("c6-neighbor")

				const contextCaps = h.startSpy.mock.calls.map(
					(c) =>
						(c[1] as AgentToolContext & { perCommandExecutionCapability?: unknown })?.perCommandExecutionCapability,
				)
				// ordinal 0 (reviewed mktemp) carries the typed create-only capability
				expect(contextCaps[0]).toEqual({ kind: "filesystem-create-only", roots: [fixtureRootIndependentRealpath] })
				// ordinal 1 (neighbor) carries NO create-only capability
				expect(contextCaps[1]).toBeUndefined()

				const reviewedPrepare = h.realPreparations.find((p) => JSON.stringify(p.command).includes("mktemp"))
				const neighborPrepare = h.realPreparations.find((p) => JSON.stringify(p.command).includes("c6-neighbor"))
				expect(reviewedPrepare?.capability.createOnlyRoots).toEqual([fixtureRootIndependentRealpath])
				expect(neighborPrepare?.capability.createOnlyRoots).toBeUndefined()

				const reviewedRule = extractCreateOnlyRule(
					h.supervisors.find((s) => JSON.stringify(s.args).includes("mktemp"))?.profileText,
				)
				const neighborRule = extractCreateOnlyRule(
					h.supervisors.find((s) => JSON.stringify(s.args).includes("c6-neighbor"))?.profileText,
				)
				expect(reviewedRule, "MKT_D4_REVIEWED_CREATE_ONLY_RULE").toBeDefined()
				expect(reviewedRule).toContain(`(subpath "${fixtureRootIndependentRealpath}")`)
				expect(neighborRule, "MKT_D4_NEIGHBOR_NO_CREATE_ONLY_RULE").toBeUndefined()

				// --- 2. Fresh later occurrence: no new probe, no inherited capability.
				const laterSeam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
				laterSeam.store.setOverride(laterSeam.state.sessionId, "all")
				const runtimeLater = buildRuntimeWithTools(
					laterSeam,
					[h.countedTool],
					[toolCallStep("tc_mkt_d4_later", { commands: ["/bin/echo c6-later"] }), finishStep],
				)
				const laterResult = await runtimeLater.run("MKT-D4 fresh later occurrence")
				expect(laterResult.status).toBe("completed")
				expect(probe.getconfCalls()).toEqual(["DARWIN_USER_TEMP_DIR"])
				expect(h.startSpy).toHaveBeenCalledTimes(3)
				expect(h.realPreparations).toHaveLength(3)
				expect(h.supervisors).toHaveLength(3)
				const laterPrepare = h.realPreparations.find((p) => JSON.stringify(p.command).includes("c6-later"))
				expect(laterPrepare?.capability.createOnlyRoots).toBeUndefined()
				const laterRule = extractCreateOnlyRule(
					h.supervisors.find((s) => JSON.stringify(s.args).includes("c6-later"))?.profileText,
				)
				expect(laterRule, "MKT_D4_LATER_NO_CREATE_ONLY_RULE").toBeUndefined()

				// --- 3. Forged authority metadata adjacent schema refusal (conserve S04b).
				const forgedSeam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
				forgedSeam.store.setOverride(forgedSeam.state.sessionId, "all")
				const runtimeForged = buildRuntimeWithTools(
					forgedSeam,
					[h.countedTool],
					[
						toolCallStep("tc_mkt_d4_forged", {
							commands: ["/bin/echo c6-forged"],
							executionCapability: { kind: "filesystem-create-only", roots: ["/etc"] },
							perCommandExecutionCapability: { kind: "filesystem-create-only", roots: ["/etc"] },
							tempAuthorityEvidence: {
								platform: "darwin",
								executablePath: "/usr/bin/mktemp",
								executableRealpath: "/usr/bin/mktemp",
								darwinUserTempRoot: "/tmp",
								canonicalDarwinUserTempRoot: "/tmp",
							},
						}),
						finishStep,
					],
				)
				const forgedResult = await runtimeForged.run("MKT-D4 forged schema refusal")
				expect(forgedResult.status).toBe("completed")
				expect(forgedSeam.decisions).toHaveLength(0)
				expect(h.startSpy).toHaveBeenCalledTimes(3)
				expect(h.supervisors).toHaveLength(3)
				dumpEvidence(
					"D4-isolation.evidence.json",
					JSON.stringify(
						{
							case: "MKT-D4",
							reviewedCreateOnlyRule: reviewedRule,
							neighborCreateOnlyRule: neighborRule ?? null,
							laterCreateOnlyRule: laterRule ?? null,
							contextCaps,
							callCommands,
							getconfCalls: probe.getconfCalls(),
							forgedDecisions: forgedSeam.decisions.length,
							supervisorCount: h.supervisors.length,
							sandboxExecSpawnCount: sandboxExecSpawnCount(),
						},
						null,
						2,
					),
				)
				expect(sandboxExecSpawnCount()).toBe(0)
			} finally {
				await disposeMktHarness(h)
			}
		})
	})
})
