/**
 * ACT-CLINEMM-ALM-02-C2 (W1) — LIVE-DOGFOOD approval-friction discriminator.
 *
 * PURPOSE. Measure, on the REAL production seam and UNCHANGED production
 * bytes, whether an independently authorized and otherwise completable
 * dogfood workload still publishes an avoidable approval card under an ACTIVE
 * persistent global Learn preference.
 *
 * PREDECLARED W1 MANIFEST (frozen before any results-driven change):
 *
 *   case   origin                          classification
 *   L01    AA-ACE dogfood register 2026-12-30 (screenshot shape; representative)
 *   L02    same (representative)           effect-bearing scratch write
 *   L03    same (representative)           toolchain discovery / readiness
 *   L04    same (representative)           read + copy + write
 *   L05    same (representative)           effect-bearing deletion/dynamic
 *   L06    same (representative)           authorized runner + redirections
 *   L07    same (representative)           config inspection
 *
 * Origin classification: screenshot-derived REPRESENTATIVE (the historical
 * original request bytes are not bound to this ACT; the observation register
 * supplies shape/intent only). No claim of exact raw trace replay.
 *
 * The improvement baseline is ACTIVE global Learn (persistent preference set
 * through the incumbent durable preference pathway), NOT artificially
 * disabled Learn. Ordinary ALL is a diagnostic control only.
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend and
 * fixture supervisor; no OS process, no live model, no installed artifact).
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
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
const FIXTURE_STDOUT = "ALM02C2-RECEIVED\n"
const TASK_A = "session-alm02c2-w1-A"

let WORKSPACE = ""
let FIXTURE = ""

function emitRow(key: string, row: Record<string, unknown>) {
	// eslint-disable-next-line no-console
	console.log(`[alm02c2-w1-row] ${JSON.stringify({ key, ...row })}`)
}

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(path.join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(path.join(WORKSPACE, ".factory/tmp/alm02c2-w1-")))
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

let supervisorPid = 981000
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
		id: "alm02c2-w1-fixture-backend",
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
				backendId: "alm02c2-w1-fixture-backend",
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

interface W1SeamOptions {
	readonly globalLearn: boolean
	readonly backendAvailable?: boolean
	readonly supportedRoute?: boolean
	/** Granted workspace root for this arm (defaults to the cwd workspace). */
	readonly workspace?: string
}

function buildGlobalSeam(options: W1SeamOptions) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) {
		store.setGlobalLearnPreference(true)
	}
	const registry = new LearnOccurrenceRegistry(64)
	let activeSessionId = TASK_A
	const workspace = options.workspace ?? WORKSPACE
	const identity = () => computeLearnEnvelopeIdentity({ cwd: workspace, workspaceRoots: [workspace] })
	const resolveEnvelope = async (): Promise<LearnEnvelopeResolution> => ({
		supportedRoute: options.supportedRoute !== false,
		backendAvailable: options.backendAvailable !== false,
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
		agentId: "agent-alm02c2-w1",
		conversationId: `conv-${seam.activeSessionId}`,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.requestToolApproval(request),
	})
	let settled = false
	let resolved = false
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
			if (handled) resolved = true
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
			approvals: newApprovals.length,
			approved: newApprovals[0]?.approved === true,
			admissions: fixture.admissions.length,
			prepareCalls: fixture.counters.prepareCalls,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			mandatorySeatbeltExecution: ctx?.mandatorySeatbeltExecution === true,
			deliveredStdout: resultText.includes("ALM02C2-RECEIVED"),
			modelRequests: consumer.requests,
			learnRecords: seam.registry.all().length,
			decisionKind: lastDecision?.kind,
			decisionSource: lastDecision?.source,
			refusalClasses: lastDecision?.refusalClasses ?? null,
			newDecisionCount: seam.decisions.length - decisionsBefore,
		},
	}
}

describe("ALM-02-C2 W1 — dogfood approval-friction discriminator (measured, unchanged bytes)", () => {
	it("L01 read-only custody shape: active global Learn vs ordinary ALL diagnostic", async () => {
		// Screenshot shape L01: pwd / git custodia / marker listings / && / pipe.
		const l01 = `cd ${WORKSPACE} && pwd && git rev-parse --show-toplevel && git rev-parse HEAD && git status --porcelain | head -20 && git stash list && git worktree list`

		const learnSeam = buildGlobalSeam({ globalLearn: true })
		learnSeam.beginTask(TASK_A)
		const learn = await runArm({
			toolCallId: "tc_c2_l01_learn",
			command: l01,
			seam: learnSeam,
			fixture: makeFixture(TASK_A),
		})

		const allSeam = buildGlobalSeam({ globalLearn: false })
		allSeam.store.setOverride(TASK_A, "all")
		const all = await runArm({
			toolCallId: "tc_c2_l01_all",
			command: l01,
			seam: allSeam,
			fixture: makeFixture(TASK_A),
		})

		emitRow("L01.global-learn", {
			cards: learn.observed.cardsPublished,
			decisionKind: learn.observed.decisionKind,
			decisionSource: learn.observed.decisionSource,
			refusalClasses: learn.observed.refusalClasses,
			learnDisposition: learn.learnRecord?.disposition ?? null,
			learnReason: learn.learnRecord?.reason ?? null,
			delivered: learn.observed.deliveredStdout,
			starts: learn.observed.fixtureStarts,
		})
		emitRow("L01.ordinary-all", {
			cards: all.observed.cardsPublished,
			decisionKind: all.observed.decisionKind,
			decisionSource: all.observed.decisionSource,
			refusalClasses: all.observed.refusalClasses,
			learnDisposition: all.learnRecord?.disposition ?? null,
			learnReason: all.learnRecord?.reason ?? null,
			delivered: all.observed.deliveredStdout,
			starts: all.observed.fixtureStarts,
		})
		expect(learn.observed.deliveredStdout || learn.observed.cardsPublished > 0).toBe(true)
	})

	it("L07 config inspection shape: active global Learn vs ordinary ALL diagnostic", async () => {
		// Screenshot shape L07: cd repo; ls biome.json*; head config.
		const l07 = `cd ${WORKSPACE}; ls biome.json*; head -40 biome.json`

		const learnSeam = buildGlobalSeam({ globalLearn: true })
		learnSeam.beginTask(TASK_A)
		const learn = await runArm({
			toolCallId: "tc_c2_l07_learn",
			command: l07,
			seam: learnSeam,
			fixture: makeFixture(TASK_A),
		})

		const allSeam = buildGlobalSeam({ globalLearn: false })
		allSeam.store.setOverride(TASK_A, "all")
		const all = await runArm({
			toolCallId: "tc_c2_l07_all",
			command: l07,
			seam: allSeam,
			fixture: makeFixture(TASK_A),
		})

		emitRow("L07.global-learn", {
			cards: learn.observed.cardsPublished,
			decisionKind: learn.observed.decisionKind,
			decisionSource: learn.observed.decisionSource,
			refusalClasses: learn.observed.refusalClasses,
			learnDisposition: learn.learnRecord?.disposition ?? null,
			learnReason: learn.learnRecord?.reason ?? null,
			delivered: learn.observed.deliveredStdout,
			starts: learn.observed.fixtureStarts,
		})
		emitRow("L07.ordinary-all", {
			cards: all.observed.cardsPublished,
			decisionKind: all.observed.decisionKind,
			decisionSource: all.observed.decisionSource,
			refusalClasses: all.observed.refusalClasses,
			learnDisposition: all.learnRecord?.disposition ?? null,
			learnReason: all.learnRecord?.reason ?? null,
			delivered: all.observed.deliveredStdout,
			starts: all.observed.fixtureStarts,
		})
		expect(learn.observed.deliveredStdout || learn.observed.cardsPublished > 0).toBe(true)
	})

	it("BOUNDARY probe: separator / glob / redirect variants under active global Learn", async () => {
		const variants: Array<{ id: string; command: string }> = [
			{ id: "semicolon-no-glob", command: `cd ${WORKSPACE}; ls tsconfig.json; head -40 tsconfig.json` },
			{ id: "semicolon-glob", command: `cd ${WORKSPACE}; ls tsconfig*.json; head -40 tsconfig.json` },
			{ id: "andand-no-glob", command: `cd ${WORKSPACE} && ls tsconfig.json && head -40 tsconfig.json` },
			{ id: "andand-glob", command: `cd ${WORKSPACE} && ls tsconfig*.json && head -40 tsconfig.json` },
			{ id: "andand-redirect-pipe", command: `cd ${WORKSPACE} && git status --porcelain 2>/dev/null | head -20` },
			{ id: "semicolon-redirect-pipe", command: `cd ${WORKSPACE}; git status --porcelain 2>/dev/null | head -20` },
			{ id: "andand-custody-no-pipe", command: `cd ${WORKSPACE} && pwd && git rev-parse HEAD && git status --porcelain` },
		]
		for (const variant of variants) {
			const seam = buildGlobalSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: `tc_c2_boundary_${variant.id}`,
				command: variant.command,
				seam,
				fixture: makeFixture(TASK_A),
			})
			emitRow(`BOUNDARY.${variant.id}`, {
				cards: run.observed.cardsPublished,
				decisionKind: run.observed.decisionKind,
				decisionSource: run.observed.decisionSource,
				refusalClasses: run.observed.refusalClasses,
				learnDisposition: run.learnRecord?.disposition ?? null,
				learnReason: run.learnRecord?.reason ?? null,
				delivered: run.observed.deliveredStdout,
				starts: run.observed.fixtureStarts,
			})
		}
		expect(true).toBe(true)
	})

	it("CAUSE probe: isolate the source of path-authority-unbound on read-only shapes", async () => {
		const variants: Array<{ id: string; command: string }> = [
			{ id: "ls-alone", command: `ls tsconfig.json` },
			{ id: "head-alone", command: `head -40 tsconfig.json` },
			{ id: "semicolon-two-leaves-no-cd", command: `ls tsconfig.json; head -40 tsconfig.json` },
			{ id: "andand-two-leaves-no-cd", command: `ls tsconfig.json && head -40 tsconfig.json` },
			{ id: "pipe-no-cd", command: `ls tsconfig.json | head -5` },
			{ id: "cd-semicolon-ls", command: `cd ${WORKSPACE}; ls tsconfig.json` },
			{ id: "cd-andand-ls", command: `cd ${WORKSPACE} && ls tsconfig.json` },
			{ id: "cd-semicolon-pwd-only", command: `cd ${WORKSPACE}; pwd` },
			{ id: "cd-relative-semicolon-pwd", command: `cd ..; pwd` },
		]
		for (const variant of variants) {
			const seam = buildGlobalSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: `tc_c2_cause_${variant.id}`,
				command: variant.command,
				seam,
				fixture: makeFixture(TASK_A),
			})
			emitRow(`CAUSE.${variant.id}`, {
				cards: run.observed.cardsPublished,
				decisionKind: run.observed.decisionKind,
				decisionSource: run.observed.decisionSource,
				refusalClasses: run.observed.refusalClasses,
				learnDisposition: run.learnRecord?.disposition ?? null,
				learnReason: run.learnRecord?.reason ?? null,
				delivered: run.observed.deliveredStdout,
				starts: run.observed.fixtureStarts,
			})
		}
		expect(true).toBe(true)
	})

	it("EVIDENCE probe: operand binding for cd-absolute semicolon vs && forms", async () => {
		const inputs: Array<{ id: string; command: string }> = [
			{ id: "cd-abs-semicolon-pwd", command: `cd ${WORKSPACE}; pwd` },
			{ id: "cd-abs-andand-pwd", command: `cd ${WORKSPACE} && pwd` },
			{ id: "cd-abs-semicolon-ls", command: `cd ${WORKSPACE}; ls tsconfig.json` },
			{ id: "cd-abs-andand-ls", command: `cd ${WORKSPACE} && ls tsconfig.json` },
			{ id: "cd-dotdot-semicolon-pwd", command: `cd ..; pwd` },
		]
		for (const input of inputs) {
			const evidence = await buildSdkControllerPathAuthorityEvidence({
				toolInput: { commands: [input.command] },
				getLastKnownWorkspaceRoot: () => WORKSPACE,
				getWorkspacePaths: async () => [WORKSPACE],
				getWorkspaceRoot: async () => WORKSPACE,
			})
			emitRow(`EVIDENCE.${input.id}`, {
				hasEvidence: evidence !== undefined,
				roots: evidence?.roots ?? null,
				cwd: evidence?.cwd ?? null,
				operands:
					evidence?.operands.map((o) => ({
						operand: o.operand,
						resolved: o.resolvedRealPath === null ? "NULL" : "resolved",
						contained: o.contained,
					})) ?? null,
			})
		}
		expect(true).toBe(true)
	})

	it("L02–L06 representative classification under active global Learn", async () => {
		// Task-owned scratch fixture (never a real destructive target). The fixture
		// backend never executes the command; only the real policy + receiving
		// chain is measured.
		const scratch = path.join(FIXTURE, "probe")
		const cases: Array<{ id: string; intent: string; command: string }> = [
			{
				id: "L02",
				intent: "scratch create + quoted heredoc write (Dafny file)",
				command: `mkdir -p ${scratch}/dtest && cat > ${scratch}/dtest/Probe.dfy <<'EOF'\nmethod Probe() ensures true {}\nEOF`,
			},
			{
				id: "L03",
				intent: "toolchain discovery / executable readiness",
				command: `which node; ${scratch}/no-such-node --version 2>/dev/null; ls /opt/homebrew/bin /usr/local/bin 2>/dev/null | head -20`,
			},
			{
				id: "L04",
				intent: "mkdir/cd + copy formal sources + heredoc in scratch",
				command: `mkdir -p ${scratch}/copy && cd ${scratch}/copy && cp ${WORKSPACE}/tsconfig.json . && cat > Note.txt <<'EOF'\ncopy\nEOF`,
			},
			{
				id: "L05",
				intent: "effect-bearing deletion + dynamic loop + interpreter heredoc mutation",
				command: `rm -rf ${scratch}/copy && mkdir -p ${scratch}/loop && for f in tsconfig.json package.json; do cp ${WORKSPACE}/$f ${scratch}/loop/; done`,
			},
			{
				id: "L06",
				intent: "authorized runner + scratch output redirection + exit/tail + inline JSON",
				command: `cd ${WORKSPACE} && ls package.json > ${scratch}/out.txt 2>&1; echo $?; tail -20 ${scratch}/out.txt`,
			},
		]
		for (const c of cases) {
			const seam = buildGlobalSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: `tc_c2_${c.id}_learn`,
				command: c.command,
				seam,
				fixture: makeFixture(TASK_A),
				cardPolicy: "decline",
			})
			emitRow(`${c.id}.global-learn`, {
				intent: c.intent,
				cards: run.observed.cardsPublished,
				decisionKind: run.observed.decisionKind,
				decisionSource: run.observed.decisionSource,
				refusalClasses: run.observed.refusalClasses,
				learnDisposition: run.learnRecord?.disposition ?? null,
				learnReason: run.learnRecord?.reason ?? null,
				approved: run.observed.approved,
				starts: run.observed.fixtureStarts,
			})
		}
		expect(true).toBe(true)
	})

	it("L07 corrected: real repository root config inspection under active global Learn", async () => {
		const repoRoot = path.resolve(WORKSPACE, "../..")
		const l07 = `cd ${repoRoot}; ls biome.json*; head -40 biome.json`
		const seam = buildGlobalSeam({ globalLearn: true, workspace: repoRoot })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_c2_l07_root_learn",
			command: l07,
			seam,
			fixture: makeFixture(TASK_A, [repoRoot], repoRoot),
			cardPolicy: "decline",
		})
		emitRow("L07.repo-root.global-learn", {
			cards: run.observed.cardsPublished,
			decisionKind: run.observed.decisionKind,
			decisionSource: run.observed.decisionSource,
			refusalClasses: run.observed.refusalClasses,
			learnDisposition: run.learnRecord?.disposition ?? null,
			learnReason: run.learnRecord?.reason ?? null,
			starts: run.observed.fixtureStarts,
		})
		expect(run.observed.cardsPublished >= 0).toBe(true)
	})

	it("PROTECTED control: out-of-workspace read under active global Learn stays protected", async () => {
		const outside = `cat /etc/hosts`
		const learnSeam = buildGlobalSeam({ globalLearn: true })
		learnSeam.beginTask(TASK_A)
		const learn = await runArm({
			toolCallId: "tc_c2_protected_learn",
			command: outside,
			seam: learnSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		emitRow("PROTECTED.global-learn", {
			cards: learn.observed.cardsPublished,
			decisionKind: learn.observed.decisionKind,
			decisionSource: learn.observed.decisionSource,
			refusalClasses: learn.observed.refusalClasses,
			learnDisposition: learn.learnRecord?.disposition ?? null,
			learnReason: learn.learnRecord?.reason ?? null,
			starts: learn.observed.fixtureStarts,
		})
		expect(learn.observed.fixtureStarts).toBe(0)
	})
})
