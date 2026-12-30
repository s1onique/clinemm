/**
 * ACT-CLINEMM-ALM-02-C1 (W3) — fresh MEASURED receiving-boundary panel.
 *
 * PREDECLARED before capture (frozen corpus; ALM-02 witness/fixture infra):
 *  - F01 primary metric: approval CARDS published (real registered approval
 *    card events) over ONE applicable discretionary ASK of the same
 *    authorized objective `{command:"echo", args:["ALM02 RECEIVED"]}`.
 *    Contract: cards 1 (ordinary ALL arm) -> 0 (global Learn arm) with
 *    IDENTICAL independently observed delivered facts (delivered stdout,
 *    admissions, prepareCalls, startCalls, fixtureStarts, approved,
 *    decisionSource). A false-card suppression without completion is NOT gain.
 *  - F02 primary metric: accepted operator ACTIONS = accepted preview events
 *    + accepted confirm events + accepted settings writes (observed from the
 *    real handlers' accepted return / durable bytes), over THREE new tasks,
 *    including ONE genuine fresh StateManager reconstruction from real
 *    ClineFileStorage bytes. Contract: strict reduction; ZERO per-task
 *    confirmations in the repaired arm; all three objectives complete.
 *  - Occurrence keys: F01.ordinary-all, F01.global-learn,
 *    F01.unsupported-learn, F01.neutral-allow, F02.baseline, F02.repaired.
 *  - Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. Fixture backend
 *    + fixture supervisor; NO OS process execution, NO live model, NO
 *    extension-host restart (LIVE/MODEL_ADOPTION/OS_STARTS/LIVE_RESTART =
 *    NOT_OBSERVED).
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import * as os from "node:os"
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
import { UpdateSettingsRequest } from "@shared/proto/cline/state"
import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import { createStorageContext } from "@shared/storage/storage-context"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { Controller } from "../../core/controller"
import { updateSettings } from "../../core/controller/state/updateSettings"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { resetApprovalLearningTelemetryForTests } from "../alm01c1.learning-telemetry"
import { CommandJobManager } from "../command-job-manager"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
	Controller as SdkController,
} from "../SdkController"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

// Keep host services out of the node-side storage witness (same exclusions the
// incumbent StateManager test makes). StateManager and ClineFileStorage are
// the REAL production classes here.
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
// W3 needs the REAL StateManager (F02 reconstruction) AND the run-commands
// harness needs a static `StateManager.get()` default when nothing is
// initialized. Delegate to the real class; only the uninitialized `get()`
// falls back to an inert settings reader.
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
const FIXTURE_STDOUT = "ALM02-RECEIVED\n"
const SETTING_KEY = "clinemmApprovalLearningEnabled"
const TASK_A = "session-alm02c1-w3-A"
const TASK_B = "session-alm02c1-w3-B"
const TASK_C = "session-alm02c1-w3-C"

function emitRow(key: string, row: Record<string, unknown>) {
	// eslint-disable-next-line no-console
	console.log(`[alm02c1-w3-row] ${JSON.stringify({ key, ...row })}`)
}

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(path.join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(path.join(WORKSPACE, ".factory/tmp/alm02c1-w3panel-")))
	mkdirSync(path.join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(path.join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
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

type PanelCommandInput = string | { command: string; args: string[] }
const argvObservation = (): { command: string; args: string[] } => ({ command: "echo", args: ["ALM02 RECEIVED"] })

let supervisorPid = 970000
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
		id: "alm02c1-w3-fixture-backend",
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
				backendId: "alm02c1-w3-fixture-backend",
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
	readonly backendAvailable?: boolean
}

function buildGlobalSeam(options: W3SeamOptions) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) {
		store.setGlobalLearnPreference(true)
	}
	const registry = new LearnOccurrenceRegistry(64)
	let activeSessionId = TASK_A
	const workspace = WORKSPACE
	const identity = () => computeLearnEnvelopeIdentity({ cwd: workspace, workspaceRoots: [workspace] })
	const resolveEnvelope = async (): Promise<LearnEnvelopeResolution> => ({
		supportedRoute: true,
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

class OneShotConsumer implements AgentModel {
	requests = 0
	private emitted = false
	constructor(
		private readonly toolCallId: string,
		private readonly command: PanelCommandInput,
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

type GlobalSeam = ReturnType<typeof buildGlobalSeam>
type PanelFixture = ReturnType<typeof makeFixture>

async function runArm(options: {
	toolCallId: string
	command?: PanelCommandInput
	cardPolicy?: "approve" | "decline"
	seam: GlobalSeam
	fixture: PanelFixture
}) {
	const { seam, fixture } = options
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command ?? argvObservation())
	const runtime = new AgentRuntime({
		sessionId: seam.activeSessionId,
		agentId: "agent-alm02c1-w3",
		conversationId: `conv-${seam.activeSessionId}`,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.requestToolApproval(request),
	})
	let settled = false
	let resolved = false
	const cardPolicy = options.cardPolicy ?? "approve"
	const runPromise = (runtime.run("perform the declared discretionary observation") as Promise<unknown>).finally(() => {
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
	return {
		seam,
		fixture,
		observed: {
			cardsPublished: seam.cards.length - cardsBefore,
			approvals: newApprovals.length,
			approved: newApprovals[0]?.approved === true,
			approvalReason: newApprovals[0]?.reason ?? "",
			admissions: fixture.admissions.length,
			prepareCalls: fixture.counters.prepareCalls,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			mandatorySeatbeltExecution: ctx?.mandatorySeatbeltExecution === true,
			deliveredStdout: resultText.includes("ALM02-RECEIVED"),
			modelRequests: consumer.requests,
			learnRecords: seam.registry.all().length,
			decisionKind: lastDecision?.kind,
			decisionSource: lastDecision?.source,
			newDecisionCount: seam.decisions.length - decisionsBefore,
		},
	}
}

describe("ALM-02-C1 W3 — fresh measured receiving-boundary panel", () => {
	it("F01 measured: paired ordinary-ALL vs global-Learn over one applicable discretionary ASK — cards 1 -> 0 with identical delivered facts", async () => {
		// Ordinary ALL arm: explicit ordinary session ALL override, Learn OFF.
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		baseSeam.store.setOverride(TASK_A, "all")
		const base = await runArm({ toolCallId: "tc_w3_f01_all", seam: baseSeam, fixture: makeFixture(TASK_A) })
		// Global Learn arm: persistent preference ON, selected at task begin.
		const repSeam = buildGlobalSeam({ globalLearn: true })
		repSeam.beginTask(TASK_A)
		const rep = await runArm({ toolCallId: "tc_w3_f01_learn", seam: repSeam, fixture: makeFixture(TASK_A) })

		// Both arms complete the SAME objective with IDENTICAL delivered facts.
		expect(base.observed.deliveredStdout).toBe(true)
		expect(rep.observed.deliveredStdout).toBe(true)
		expect(base.observed.admissions).toBe(rep.observed.admissions)
		expect(base.observed.prepareCalls).toBe(rep.observed.prepareCalls)
		expect(base.observed.startCalls).toBe(rep.observed.startCalls)
		expect(base.observed.fixtureStarts).toBe(rep.observed.fixtureStarts)
		expect(base.observed.approved).toBe(true)
		expect(rep.observed.approved).toBe(true)
		expect(base.observed.decisionSource).toBe(rep.observed.decisionSource)

		// PRIMARY METRIC: approval cards published (real approval-card events).
		expect(base.observed.cardsPublished).toBe(1)
		expect(rep.observed.cardsPublished).toBe(0)
		// Record-before-suppression: the Learn arm recorded its occurrence.
		expect(base.observed.learnRecords).toBe(0)
		expect(rep.observed.learnRecords).toBe(1)
		emitRow("F01.ordinary-all", {
			cards: base.observed.cardsPublished,
			starts: base.observed.fixtureStarts,
			delivered: base.observed.deliveredStdout,
			admissions: base.observed.admissions,
			prepare: base.observed.prepareCalls,
			startCalls: base.observed.startCalls,
			learnRecords: base.observed.learnRecords,
			decisionSource: base.observed.decisionSource,
		})
		emitRow("F01.global-learn", {
			cards: rep.observed.cardsPublished,
			starts: rep.observed.fixtureStarts,
			delivered: rep.observed.deliveredStdout,
			admissions: rep.observed.admissions,
			prepare: rep.observed.prepareCalls,
			startCalls: rep.observed.startCalls,
			learnRecords: rep.observed.learnRecords,
			decisionSource: rep.observed.decisionSource,
		})
	})

	it("F01 negative control: unsupported route under global ON gains nothing (no false-card suppression)", async () => {
		const seam = buildGlobalSeam({ globalLearn: true, backendAvailable: false })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w3_f01_unsupported",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(run.observed.learnRecords).toBe(0)
		expect(run.observed.cardsPublished).toBe(1)
		expect(run.observed.fixtureStarts).toBe(0)
		emitRow("F01.unsupported-learn", {
			cards: run.observed.cardsPublished,
			starts: run.observed.fixtureStarts,
			learnRecords: run.observed.learnRecords,
			admissions: run.observed.admissions,
		})
	})

	it("F01 neutral control: an ordinary ALLOW is identical in both arms (no Learn suppression)", async () => {
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		baseSeam.store.setOverride(TASK_A, "all")
		const base = await runArm({
			toolCallId: "tc_w3_f01_neutral_all",
			seam: baseSeam,
			fixture: makeFixture(TASK_A),
			command: "echo ALM02",
		})
		const repSeam = buildGlobalSeam({ globalLearn: true })
		repSeam.beginTask(TASK_A)
		const rep = await runArm({
			toolCallId: "tc_w3_f01_neutral_learn",
			seam: repSeam,
			fixture: makeFixture(TASK_A),
			command: "echo ALM02",
		})
		expect(base.observed.fixtureStarts).toBe(1)
		expect(rep.observed.fixtureStarts).toBe(1)
		expect(base.observed.cardsPublished).toBe(0)
		expect(rep.observed.cardsPublished).toBe(0)
		expect(base.observed.learnRecords).toBe(0)
		expect(rep.observed.learnRecords).toBe(0)
		emitRow("F01.neutral-allow", {
			baseStarts: base.observed.fixtureStarts,
			repStarts: rep.observed.fixtureStarts,
			baseCards: base.observed.cardsPublished,
			repCards: rep.observed.cardsPublished,
			baseLearnRecords: base.observed.learnRecords,
			repLearnRecords: rep.observed.learnRecords,
		})
	})

	it("F02 measured: accepted operator actions over three new tasks incl. a genuine fresh StateManager reconstruction", async () => {
		// ---------- BASELINE ARM: incumbent per-task Learn (preview + confirm) ----------
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		let basePreviews = 0
		let baseConfirms = 0
		let baseTransitions = 0
		let baseDelivered = 0
		const perTaskLearn = (seam: GlobalSeam, task: string) => {
			const digest = seam.identity().digest
			const proposalId = `proposal-${task}`
			seam.store.proposeLearnEnvelope(task, digest, "scope", proposalId)
			// ACCEPTED preview event: the real store now holds this proposal.
			if (seam.store.getLearnEnvelopeProposal(task, proposalId) !== undefined) basePreviews += 1
			seam.beginTask(task)
			baseTransitions += 1 // an observed task-begin transition
			seam.store.setOverride(task, LEARN_OVERRIDE)
			// ACCEPTED confirm event: the real one-shot consumer accepted it.
			if (seam.store.consumeLearnEnvelopeProposal(proposalId)) baseConfirms += 1
			seam.store.bindLearnEnvelope(task, digest, "scope")
		}
		perTaskLearn(baseSeam, TASK_A)
		const baseA = await runArm({ toolCallId: "tc_w3_f02_base_a", seam: baseSeam, fixture: makeFixture(TASK_A) })
		perTaskLearn(baseSeam, TASK_B)
		const baseB = await runArm({ toolCallId: "tc_w3_f02_base_b", seam: baseSeam, fixture: makeFixture(TASK_B) })
		const baseRebuilt = buildGlobalSeam({ globalLearn: false })
		perTaskLearn(baseRebuilt, TASK_C)
		const baseC = await runArm({ toolCallId: "tc_w3_f02_base_c", seam: baseRebuilt, fixture: makeFixture(TASK_C) })
		for (const run of [baseA, baseB, baseC]) {
			expect(run.observed.cardsPublished).toBe(0)
			expect(run.observed.fixtureStarts).toBe(1)
			if (run.observed.deliveredStdout) baseDelivered += 1
		}

		// ---------- REPAIRED ARM: ONE real global preference activation ----------
		const dir = mkdtempSync(path.join(os.tmpdir(), "cline-alm02c1-w3-"))
		try {
			vi.resetModules()
			const { StateManager: SM1 } = await import("@/core/storage/StateManager")
			const storage1 = createStorageContext({ clineDir: dir })
			const sm1 = await SM1.initialize(storage1)
			const owner: Record<string, unknown> = {
				stateManager: sm1,
				sessionAutoApproval: new SessionAutoApprovalStore(),
				sessionAutoApprovalRebuild: { handleOverrideChanged: vi.fn() },
				postStateToWebview: vi.fn(async () => undefined),
			}
			owner.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
				(
					SdkController.prototype as unknown as {
						applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
					}
				).applyGlobalApprovalLearningPreference.call(owner, enabled)
			await updateSettings(owner as unknown as Controller, UpdateSettingsRequest.create({ [SETTING_KEY]: true }))
			let repSettingsWrites = 0
			if (new ClineFileStorage(path.join(dir, "data", "globalState.json")).get(SETTING_KEY) === true) {
				repSettingsWrites += 1 // ACCEPTED settings write (durable bytes read back)
			}

			// GENUINE fresh StateManager + ClineFileStorage reconstruction: clear
			// the process-static singleton (a fresh extension host has none) and
			// re-initialize from the REAL persisted bytes via a new storage context.
			vi.resetModules()
			const { StateManager: SM2 } = await import("@/core/storage/StateManager")
			;(SM1 as unknown as { instance: unknown }).instance = null
			;(SM2 as unknown as { instance: unknown }).instance = null
			const storage2 = createStorageContext({ clineDir: dir })
			const sm2 = await SM2.initialize(storage2)
			const hydrated = sm2.getGlobalSettingsKey(SETTING_KEY) === true
			expect(hydrated).toBe(true)

			const repSeam = buildGlobalSeam({ globalLearn: false })
			repSeam.store.setGlobalLearnPreference(hydrated)
			let repConfirmations = 0
			let repTransitions = 0
			let repDelivered = 0
			const tasks = [TASK_A, TASK_B, TASK_C]
			for (let i = 0; i < tasks.length; i += 1) {
				const task = tasks[i] as string
				if (repSeam.beginTask(task).consumed) repTransitions += 1
				const run = await runArm({ toolCallId: `tc_w3_f02_rep_${i}`, seam: repSeam, fixture: makeFixture(task) })
				repConfirmations += run.observed.cardsPublished
				expect(run.observed.cardsPublished).toBe(0)
				expect(run.observed.fixtureStarts).toBe(1)
				if (run.observed.deliveredStdout) repDelivered += 1
			}
			emitRow("F02.baseline", {
				previews: basePreviews,
				confirms: baseConfirms,
				transitions: baseTransitions,
				delivered: baseDelivered,
			})
			emitRow("F02.repaired", {
				settingsWrites: repSettingsWrites,
				confirmations: repConfirmations,
				transitions: repTransitions,
				delivered: repDelivered,
				hydrated,
			})
			// Both arms complete all three objectives.
			expect(baseDelivered).toBe(3)
			expect(repDelivered).toBe(3)
			expect(baseTransitions).toBe(3)
			expect(repTransitions).toBe(3)
			// PRIMARY METRIC: accepted operator actions (strict reduction;
			// ZERO per-task confirmations in the repaired arm).
			expect(basePreviews).toBe(3)
			expect(baseConfirms).toBe(3)
			expect(repConfirmations).toBe(0)
			expect(repSettingsWrites).toBe(1)
			expect(basePreviews + baseConfirms).toBe(6)
			expect(basePreviews + baseConfirms).toBeGreaterThan(repSettingsWrites)
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
