/**
 * ACT-CLINEMM-ALM-02-C2 (W3) — mandatory measured receiving effectiveness panel.
 *
 * PREDECLARED ROSTER: see
 * .factory/evidence/ACT-CLINEMM-ALM-02-C2-…/w3/W3-ROSTER.md (frozen BEFORE
 * candidate capture). This witness is arm-agnostic: the SAME bytes, fixtures,
 * objectives and instrumentation run for both arms; the arm is bound by the
 * source bytes in place and stamped into every row as `policySha`.
 *
 *   baseline arm = single-site causal ablation of the W2 repair
 *                  (builder offers noOpCwdTargets: [])
 *   repaired arm = committed W2 repair bytes
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend and
 * fixture supervisor; no OS process, no live model, no installed artifact).
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import * as path from "node:path"
import { AgentRuntime } from "@cline/agents"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxMode,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { getApprovalLearningTelemetryRecords, resetApprovalLearningTelemetryForTests } from "../alm01c1.learning-telemetry"
import { CommandJobManager } from "../command-job-manager"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
	Controller as SdkController,
} from "../SdkController"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("@/services/logging/distinctId", () => ({ initializeDistinctId: async () => {} }))
vi.mock("../../core/storage/disk", () => ({
	readTaskSettingsFromStorage: async () => ({}),
	writeTaskSettingsToStorage: async () => {},
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("../../core/storage/remote-config/utils", () => ({ filterAllowedRemoteConfigFields: (x: unknown) => x }))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/core/storage/StateManager", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../core/storage/StateManager")>()
	const patched = new Proxy(actual.StateManager, {
		get(target, prop, receiver) {
			if (prop === "get") {
				return () => {
					try {
						return (target as unknown as { get: () => unknown }).get()
					} catch {
						return { getGlobalSettingsKey: () => "default" }
					}
				}
			}
			return Reflect.get(target, prop, receiver)
		},
	})
	return { ...actual, StateManager: patched }
})
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({ apiBaseUrl: "https://api.cline.bot", appBaseUrl: "https://app.cline.bot", environment: "test" }),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

const helper = new MvdanShHelper(defaultParserHelperLocator())
const SEATBELT: SandboxMode = "seatbelt-experimental"
const FIXTURE_STDOUT = "ALM02C2-W3-RECEIVED\n"
const TASK_A = "session-alm02c2-w3-A"

let WORKSPACE = ""
let REPO_ROOT = ""
let FIXTURE = ""
let POLICY_SHA = ""

function emitRow(key: string, row: Record<string, unknown>) {
	// eslint-disable-next-line no-console
	console.log(`[alm02c2-w3-row] ${JSON.stringify({ key, policySha: POLICY_SHA, ...row })}`)
}

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	REPO_ROOT = path.resolve(WORKSPACE, "../..")
	// ARM BINDING: the executed policy bytes (BOTH files of the W2 repair —
	// the inventory guard AND the host no-op cwd proof), read at runtime.
	POLICY_SHA = createHash("sha256")
		.update(readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts")))
		.update(
			readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts")),
		)
		.digest("hex")
		.slice(0, 12)
	mkdirSync(path.join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(path.join(WORKSPACE, ".factory/tmp/alm02c2-w3-")))
	mkdirSync(path.join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(path.join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(path.join(FIXTURE, "biome.json"), '{ "formatter": { "enabled": true } }\n', "utf8")
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

beforeEach(() => {
	resetApprovalLearningTelemetryForTests()
})

let supervisorPid = 991000
function fixtureSupervisor(stdoutText: string): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((res) => {
		resolveExit = res
	})
	setTimeout(() => resolveExit({ exitCode: 0, signal: null }), 2)
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: stdoutText, totalChars: stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface PanelCounters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
	cleanupCalls: number
}

function makeFixture(owner: string, roots: string[] = [WORKSPACE], cwd: string = FIXTURE) {
	const counters: PanelCounters = { prepareCalls: 0, fixtureStarts: 0, startCalls: 0, cleanupCalls: 0 }
	const backend: SandboxBackend = {
		id: "alm02c2-w3-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm02c2-w3-fixture-backend",
				cleanup: async () => {
					counters.cleanupCalls += 1
				},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(FIXTURE_STDOUT)
		},
		sandboxBackendResolver: async () => backend,
		experimentalSandboxWorkspaceRoots: roots,
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		return originalStart(startOptions, startContext)
	}) as typeof manager.start

	const rawTool = createVscodeRunCommandsTool({
		cwd,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: owner, taskId: `${owner}-task` }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId?: string; context: AgentToolContext; result: unknown }> = []
	const rawExecute = rawTool.execute as unknown as (i: unknown, c: AgentToolContext) => Promise<unknown>
	const countedTool = Object.create(rawTool as object) as typeof rawTool
	countedTool.execute = (async (toolInput: unknown, toolContext: AgentToolContext) => {
		const result = await rawExecute(toolInput, toolContext)
		admissions.push({ toolCallId: (toolContext as { toolCallId?: string }).toolCallId, context: toolContext, result })
		return result
	}) as typeof rawTool.execute
	return { manager, counters, tool: countedTool, admissions }
}

interface W3SeamOptions {
	readonly globalLearn: boolean
	readonly workspace?: string
}

function buildGlobalSeam(options: W3SeamOptions) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) {
		store.setGlobalLearnPreference(true)
	}
	const registry = new LearnOccurrenceRegistry(64)
	let activeSessionId = TASK_A
	const workspace = options.workspace ?? WORKSPACE
	const identity = () => computeLearnEnvelopeIdentity({ cwd: workspace, workspaceRoots: [workspace] })
	const resolveEnvelope = async (): Promise<LearnEnvelopeResolution> => ({
		supportedRoute: true,
		backendAvailable: true,
		identity: identity(),
		summary: summarizeLearnEnvelopeScope(identity()),
	})
	const thisObj = {
		sessionAutoApproval: store,
		sessions: { getActiveSession: () => ({ sessionId: activeSessionId }) },
		resolveLearnEffectiveEnvelope: resolveEnvelope,
	}
	const ensure = () =>
		(
			SdkController.prototype as unknown as { ensureGlobalLearnBinding: (this: unknown) => Promise<void> }
		).ensureGlobalLearnBinding.call(thisObj)
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(activeSessionId),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(activeSessionId),
		resolveEffectiveEnvelope: resolveEnvelope,
		reserveOccurrence: (draft) => registry.reserve(draft),
		ensureCurrentLearnBinding: ensure,
	}
	const baseResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => activeSessionId,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => workspace,
				getWorkspacePaths: async () => [workspace],
				getWorkspaceRoot: async () => workspace,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => SEATBELT,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => baseResolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	const task = createTaskProxy(activeSessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const cards: Array<{ ts?: number; ask?: string; approvalRequestId?: string }> = []
	const rawAppend = messages.appendAndEmit.bind(messages)
	;(messages as unknown as { appendAndEmit: (m: unknown[], e: unknown) => void }).appendAndEmit = (
		appended: unknown[],
		event: unknown,
	) => {
		for (const message of appended) {
			const row = message as { type?: string; ask?: string; approvalRequestId?: string; ts?: number }
			if (row.type === "ask" && row.ask === "command") {
				cards.push({ ts: row.ts, ask: row.ask, approvalRequestId: row.approvalRequestId })
			}
		}
		return rawAppend(appended as never, event as never)
	}
	const decisions: Array<{ kind?: string; source?: string; refusalClasses?: readonly string[]; approved?: boolean }> = []
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => activeSessionId,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		evaluateCommandToolApproval: async (request) => {
			const evaluated = (await callback({
				sessionId: activeSessionId,
				toolCallId: request.toolCallId,
				toolName: request.toolName,
				input: request.input,
			})) as { approved?: boolean; decision?: { kind?: string; source?: string; refusalClasses?: readonly string[] } }
			decisions.push({
				kind: evaluated?.decision?.kind,
				source: evaluated?.decision?.source,
				refusalClasses: evaluated?.decision?.refusalClasses,
				approved: evaluated?.approved,
			})
			return evaluated as never
		},
	})
	const approvals: Array<{ approved: boolean; reason?: string }> = []
	const requestToolApproval = async (request: unknown) => {
		const result = await coordinator.handleRequestToolApproval(request as never)
		approvals.push({ approved: result.approved, reason: result.reason })
		return result
	}
	const beginTask = (sessionId: string) => {
		activeSessionId = sessionId
		const consumed = store.consumePendingOverride(sessionId)
		return { consumed, override: store.getOverride(sessionId), generation: store.getAuthorityGeneration() }
	}
	return {
		store,
		registry,
		ensure,
		coordinator,
		requestToolApproval,
		approvals,
		identity,
		cards,
		decisions,
		beginTask,
		get activeSessionId() {
			return activeSessionId
		},
	}
}

type GlobalSeam = ReturnType<typeof buildGlobalSeam>
type PanelFixture = ReturnType<typeof makeFixture>
type CommandInput = string | { command: string; args: string[] }

class OneShotConsumer implements AgentModel {
	requests = 0
	private emitted = false
	constructor(
		private readonly toolCallId: string,
		private readonly command: CommandInput,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests += 1
		void request
		const events: AgentModelEvent[] = this.emitted
			? [
					{ type: "text-delta", text: "observed" },
					{ type: "finish", reason: "stop" },
				]
			: ((this.emitted = true),
				[
					{
						type: "tool-call-delta",
						toolCallId: this.toolCallId,
						toolName: "run_commands",
						input: { commands: [this.command] },
					},
					{ type: "finish", reason: "tool-calls" },
				])
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

async function runArm(options: {
	toolCallId: string
	command: CommandInput
	cardPolicy?: "approve" | "decline"
	seam: GlobalSeam
	fixture: PanelFixture
}) {
	const { seam, fixture } = options
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command)
	const runtime = new AgentRuntime({
		sessionId: seam.activeSessionId,
		agentId: "agent-alm02c2-w3",
		conversationId: `conv-${seam.activeSessionId}`,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.requestToolApproval(request),
	})
	let settled = false
	let resolved = false
	let operatorActions = 0
	const cardPolicy = options.cardPolicy ?? "approve"
	const runPromise = (runtime.run("perform the declared dogfood observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 15_000
	while (!settled && Date.now() < deadline) {
		if (!resolved && seam.cards.length > cardsBefore) {
			const card = seam.cards[seam.cards.length - 1]
			const handled = seam.coordinator.resolvePendingToolApproval(
				undefined,
				cardPolicy === "approve" ? "yesButtonClicked" : "noButtonClicked",
				undefined,
				undefined,
				card?.approvalRequestId,
			)
			if (handled) {
				resolved = true
				operatorActions += 1
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
	expect(settled).toBe(true)
	await runPromise
	const ctx = fixture.admissions[0]?.context as { mandatorySeatbeltExecution?: boolean } | undefined
	const resultText = JSON.stringify(fixture.admissions[0]?.result ?? "")
	const newApprovals = seam.approvals.slice(approvalsBefore)
	const lastDecision = seam.decisions[seam.decisions.length - 1]
	const learnRecord = getApprovalLearningTelemetryRecords().find((r) => r.toolCallId === options.toolCallId)
	return {
		seam,
		fixture,
		learnRecord,
		observed: {
			cardsPublished: seam.cards.length - cardsBefore,
			operatorActions,
			approvals: newApprovals.length,
			approved: newApprovals[0]?.approved === true,
			admissions: fixture.admissions.length,
			prepareCalls: fixture.counters.prepareCalls,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			mandatorySeatbeltExecution: ctx?.mandatorySeatbeltExecution === true,
			deliveredStdout: resultText.includes("ALM02C2-W3-RECEIVED"),
			modelRequests: consumer.requests,
			learnRecords: seam.registry.all().length,
			decisionKind: lastDecision?.kind,
			decisionSource: lastDecision?.source,
			refusalClasses: lastDecision?.refusalClasses ?? null,
			newDecisionCount: seam.decisions.length - decisionsBefore,
		},
	}
}

function armRow(run: Awaited<ReturnType<typeof runArm>>, extra: Record<string, unknown> = {}) {
	return {
		cards: run.observed.cardsPublished,
		operatorActions: run.observed.operatorActions,
		modelRequests: run.observed.modelRequests,
		admissions: run.observed.admissions,
		prepares: run.observed.prepareCalls,
		startCalls: run.observed.startCalls,
		starts: run.observed.fixtureStarts,
		delivered: run.observed.deliveredStdout,
		mandatorySeatbeltExecution: run.observed.mandatorySeatbeltExecution,
		decisionKind: run.observed.decisionKind,
		decisionSource: run.observed.decisionSource,
		refusalClasses: run.observed.refusalClasses,
		learnDisposition: run.learnRecord?.disposition ?? null,
		learnReason: run.learnRecord?.reason ?? null,
		learnRecords: run.observed.learnRecords,
		...extra,
	}
}

describe("ALM-02-C2 W3 — paired receiving-effectiveness panel (arm-bound by policySha)", () => {
	it("F01 / F01b read-only custody: `;` shape vs `&&` control (active global Learn)", async () => {
		const semicolon = `cd ${WORKSPACE}; pwd`
		const andand = `cd ${WORKSPACE} && pwd && git rev-parse HEAD && git status --porcelain`

		const sSeam = buildGlobalSeam({ globalLearn: true })
		sSeam.beginTask(TASK_A)
		const sRun = await runArm({
			toolCallId: "tc_w3_f01_semicolon",
			command: semicolon,
			seam: sSeam,
			fixture: makeFixture(TASK_A),
		})
		emitRow("F01.semicolon", armRow(sRun, { pair: "F01", source: "L01", shape: semicolon }))

		const aSeam = buildGlobalSeam({ globalLearn: true })
		aSeam.beginTask(TASK_A)
		const aRun = await runArm({
			toolCallId: "tc_w3_f01b_andand",
			command: andand,
			seam: aSeam,
			fixture: makeFixture(TASK_A),
		})
		emitRow("F01b.andand", armRow(aRun, { pair: "F01b", source: "L01", shape: andand }))
		expect(true).toBe(true)
	})

	it("F07 / F07g config inspection: exact operand vs glob residual (active global Learn)", async () => {
		const exact = `cd ${WORKSPACE}; ls biome.json`
		const glob = `cd ${WORKSPACE}; ls biome.json*`

		const eSeam = buildGlobalSeam({ globalLearn: true })
		eSeam.beginTask(TASK_A)
		const eRun = await runArm({
			toolCallId: "tc_w3_f07_exact",
			command: exact,
			seam: eSeam,
			fixture: makeFixture(TASK_A),
		})
		emitRow("F07.exact", armRow(eRun, { pair: "F07", source: "L07", shape: exact }))

		const gSeam = buildGlobalSeam({ globalLearn: true })
		gSeam.beginTask(TASK_A)
		const gRun = await runArm({
			toolCallId: "tc_w3_f07g_glob",
			command: glob,
			seam: gSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		emitRow("F07g.glob", armRow(gRun, { pair: "F07g", source: "L07", shape: glob }))
		expect(true).toBe(true)
	})

	it("F07b repo-root exact config read where biome.json DOES exist (added candidate, not an exclusion)", async () => {
		// ADDED AFTER FIRST PASS, and explicitly NOT an exclusion: the
		// predeclared F07.exact stayed in the roster with its protected
		// outcome because `apps/vscode/biome.json` genuinely does not exist
		// (unresolved operand ⇒ path-authority-unbound is a REAL protection,
		// not avoidable friction). This candidate is the SAME L07 intent at
		// the actual repository root where `biome.json` exists.
		const exactRoot = `cd ${REPO_ROOT}; ls biome.json`
		const seam = buildGlobalSeam({ globalLearn: true, workspace: REPO_ROOT })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w3_f07b_root_exact",
			command: exactRoot,
			seam,
			fixture: makeFixture(TASK_A, [REPO_ROOT], REPO_ROOT),
		})
		emitRow("F07b.root-exact", armRow(run, { pair: "F07b", source: "L07", shape: exactRoot }))
		expect(true).toBe(true)
	})

	it("F08 neutral ordinary ALLOW (active global Learn)", async () => {
		const neutral = `ls tsconfig.json`
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w3_f08_neutral",
			command: neutral,
			seam,
			fixture: makeFixture(TASK_A),
		})
		emitRow("F08.neutral", armRow(run, { pair: "F08", shape: neutral }))
		expect(true).toBe(true)
	})

	it("F02–F06 effect-bearing representatives under active global Learn (inert backend)", async () => {
		const scratch = path.join(FIXTURE, "probe")
		const cases: Array<{ id: string; pair: string; source: string; command: string; cardPolicy: "approve" | "decline" }> = [
			{
				id: "F02",
				pair: "F02",
				source: "L02",
				command: `mkdir -p ${scratch}/dtest && cat > ${scratch}/dtest/Probe.dfy <<'EOF'\nmethod Probe() ensures true {}\nEOF`,
				cardPolicy: "approve",
			},
			{
				id: "F03",
				pair: "F03",
				source: "L03",
				command: `which node; ${scratch}/no-such-node --version 2>/dev/null; ls /opt/homebrew/bin /usr/local/bin 2>/dev/null | head -20`,
				cardPolicy: "decline",
			},
			{
				id: "F04",
				pair: "F04",
				source: "L04",
				command: `mkdir -p ${scratch}/copy && cd ${scratch}/copy && cp ${WORKSPACE}/tsconfig.json . && cat > Note.txt <<'EOF'\ncopy\nEOF`,
				cardPolicy: "decline",
			},
			{
				id: "F05",
				pair: "F05",
				source: "L05",
				command: `rm -rf ${scratch}/copy && mkdir -p ${scratch}/loop && for f in tsconfig.json package.json; do cp ${WORKSPACE}/$f ${scratch}/loop/; done`,
				cardPolicy: "decline",
			},
			{
				id: "F06",
				pair: "F06",
				source: "L06",
				command: `cd ${WORKSPACE} && ls package.json > ${scratch}/out.txt 2>&1; echo $?; tail -20 ${scratch}/out.txt`,
				cardPolicy: "decline",
			},
		]
		for (const c of cases) {
			const seam = buildGlobalSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: `tc_w3_${c.id.toLowerCase()}_global_learn`,
				command: c.command,
				seam,
				fixture: makeFixture(TASK_A),
				cardPolicy: c.cardPolicy,
			})
			emitRow(c.id, armRow(run, { pair: c.pair, source: c.source, shape: c.command }))
		}
		expect(true).toBe(true)
	})

	it("F09 global OFF / ON-then-OFF revocation control (no Learn admission)", async () => {
		const command = `cd ${WORKSPACE}; pwd`

		// (a) global OFF from the start
		const offSeam = buildGlobalSeam({ globalLearn: false })
		offSeam.beginTask(TASK_A)
		const offRun = await runArm({
			toolCallId: "tc_w3_f09_off",
			command,
			seam: offSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		emitRow("F09.off", armRow(offRun, { pair: "F09", control: "global_off", shape: command }))

		// (b) ON then OFF before the task: OFF revokes immediately
		const revokeSeam = buildGlobalSeam({ globalLearn: true })
		revokeSeam.store.setGlobalLearnPreference(false)
		revokeSeam.beginTask(TASK_A)
		const revokeRun = await runArm({
			toolCallId: "tc_w3_f09_revoke",
			command,
			seam: revokeSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		emitRow("F09.revoked", armRow(revokeRun, { pair: "F09", control: "on_then_off", shape: command }))
		expect(true).toBe(true)
	})
})
