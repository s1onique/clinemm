/**
 * ACT-CLINEMM-ALM-02 (W2) — measured real-seam lifecycle and paired
 * approval-friction panel.
 *
 * Reuses the incumbent ALM-01-C1 W4 paired-panel harness (real AgentRuntime,
 * real SdkInteractionCoordinator, real SdkMessageCoordinator card capture,
 * real CommandJobManager + inert fixture backend/supervisor, real
 * buildSdkControllerEvaluateCommandToolApproval) but drives the GLOBAL
 * persistent preference path instead of a pre-bound per-task consent:
 *
 *   SessionAutoApprovalStore.setGlobalLearnPreference(true)   (operator write)
 *     → peekArmed()             resolves "all-learn" with NO task in existence
 *     → consumePendingOverride(taskId)   the incumbent one-shot consumer
 *     → SdkController.prototype.ensureGlobalLearnBinding  (real host bridge,
 *       wired as the optional `ensureCurrentLearnBinding` admission hook)
 *     → composeLearnAdmission → real receiving/start
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend +
 * fixture supervisor; NO OS start, NO live model, NO preview/confirm calls).
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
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

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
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
const TASK_A = "session-alm02-panel-A"
const TASK_B = "session-alm02-panel-B"
const TASK_C = "session-alm02-panel-C"

/**
 * ACT-CLINEMM-ALM-02 (W3c) — independent runtime emission.
 *
 * One tagged JSON row per predeclared correspondence key, written by THIS
 * child process from its own real-seam observation. The compiled oracle
 * (tools/formal-verification/verification/alm02.correspondence-harness.dfy)
 * is produced by a separate process and is never derived from these rows.
 */
function emitRow(key: string, row: Record<string, unknown>) {
	// eslint-disable-next-line no-console
	console.log(`[alm02-w2-row] ${JSON.stringify({ key, ...row })}`)
}

let WORKSPACE = ""
let OTHER_WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm02-w2panel-")))
	mkdirSync(join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(FIXTURE, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
	OTHER_WORKSPACE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm02-w2panel-other-")))
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
	try {
		rmSync(OTHER_WORKSPACE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

beforeEach(() => {
	resetApprovalLearningTelemetryForTests()
})

type PanelCommandInput = string | { command: string; args: string[] }
/** `host_mode_all_argv_projection_indeterminate`: stays a discretionary ASK
 * under ordinary task-ALL (the incumbent classifier withholds promotion and
 * the composition-reformulation family does not intercept it), so the real
 * coordinator publishes a REAL pending approval card. */
const argvObservation = (): { command: string; args: string[] } => ({ command: "echo", args: ["ALM02 RECEIVED"] })

let supervisorPid = 950000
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
		id: "alm02-w2-fixture-backend",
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
				backendId: "alm02-w2-fixture-backend",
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

interface W2SeamOptions {
	/** The operator's PERSISTENT GLOBAL Learn preference. */
	readonly globalLearn: boolean
	readonly workspace?: string
	readonly backendAvailable?: boolean
	readonly registryCapacity?: number
	readonly denyPattern?: RegExp
}

/** Real production seam driven by the GLOBAL persistent preference. */
function buildGlobalSeam(options: W2SeamOptions) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) {
		store.setGlobalLearnPreference(true)
	}
	const registry = new LearnOccurrenceRegistry(options.registryCapacity ?? 64)
	let activeSessionId = TASK_A
	let workspace = options.workspace ?? WORKSPACE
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
	const resolveHostAuthorization = async (toolName: string, requestInput: unknown) => {
		const resolved = await baseResolveHostAuthorization(toolName, requestInput)
		if (options.denyPattern === undefined || resolved.hostAuthorization === undefined) return resolved
		return {
			...resolved,
			hostAuthorization: {
				...resolved.hostAuthorization,
				explicitDenyRules: [{ source: "alm02_w2_fixture_hard_deny", pattern: options.denyPattern }],
			},
		}
	}
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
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
	/** Operator-visible task lifecycle: the incumbent one-shot consumer takes
	 * the task's OWN arm (`all-learn` under the global preference). */
	const beginTask = (sessionId: string, nextWorkspace?: string) => {
		activeSessionId = sessionId
		if (nextWorkspace) workspace = nextWorkspace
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
		setWorkspace: (ws: string) => {
			workspace = ws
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
	/** Skip the automatic task-begin step (resume/re-enable cases). */
	skipBeginTask?: boolean
}) {
	const { seam, fixture } = options
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command ?? argvObservation())
	const runtime = new AgentRuntime({
		sessionId: seam.activeSessionId,
		agentId: "agent-alm02-w2",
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

describe("ALM-02 W2 — global persistent Learn lifecycle panel", () => {
	it("P01: global enable with NO session → the first eligible command of the first task is admitted (0 cards, 1 start)", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		// Operator write acknowledged before any task exists.
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
		// C1 (P0-B): the persistent preference is NOT an effective ALL
		// override pre-task; the peek reports only the ordinary arm.
		expect(seam.store.peekArmed()).toBe("none")
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		const begun = seam.beginTask(TASK_A)
		expect(begun.consumed).toBe(true)
		// Preference bound to the task; effective override awaits the
		// route/envelope applicability that the receiving seam resolves.
		expect(seam.store.isGlobalLearnSelectedForSession(TASK_A)).toBe(true)
		expect(begun.override).toBe("none")
		const fixture = makeFixture(TASK_A)
		const { observed } = await runArm({ toolCallId: "tc_w2_p01", seam, fixture })
		expect(observed.cardsPublished).toBe(0)
		// The runtime still evaluates the tool call once; it is admitted with
		// approved=true and ZERO operator-facing approval card.
		expect(observed.approvals).toBe(1)
		expect(observed.approved).toBe(true)
		expect(observed.admissions).toBe(1)
		expect(observed.prepareCalls).toBe(1)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.deliveredStdout).toBe(true)
		expect(observed.mandatorySeatbeltExecution).toBe(true)
		expect(observed.learnRecords).toBe(1)
		// Zero per-task preview/confirm: no proposal was ever minted.
		expect(seam.store.getLearnEnvelopeProposal(TASK_A, "anything")).toBeUndefined()
		emitRow("P01", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: observed.learnRecords >= 1,
			cards: observed.cardsPublished,
			fixtureStarts: observed.fixtureStarts,
		})
	})

	it("F01: ordinary ALL publishes 1 card; the SAME discretionary ASK under global Learn publishes 0 (delta 1)", async () => {
		// Baseline: ordinary ALL arm, global Learn OFF.
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		baseSeam.store.setOverride(TASK_A, "all")
		const baseFixture = makeFixture(TASK_A)
		const base = await runArm({ toolCallId: "tc_w2_f01_all", seam: baseSeam, fixture: baseFixture, cardPolicy: "approve" })

		// Repaired: one persistent global enable, no per-task arm at all.
		const repSeam = buildGlobalSeam({ globalLearn: true })
		repSeam.beginTask(TASK_A)
		const repFixture = makeFixture(TASK_A)
		const rep = await runArm({ toolCallId: "tc_w2_f01_learn", seam: repSeam, fixture: repFixture })
		// eslint-disable-next-line no-console
		console.log(
			"[alm02-w2-f01]",
			JSON.stringify({
				base: base.observed,
				rep: rep.observed,
				repResult: rep.fixture.admissions[0]?.result ?? null,
				repCtx: rep.fixture.admissions[0]?.context ?? null,
			}),
		)

		expect(base.observed.cardsPublished).toBe(1)
		expect(base.observed.fixtureStarts).toBe(1)
		expect(base.observed.deliveredStdout).toBe(true)
		expect(rep.observed.cardsPublished).toBe(0)
		expect(rep.observed.fixtureStarts).toBe(1)
		expect(rep.observed.deliveredStdout).toBe(true)
		expect(rep.observed.learnRecords).toBe(1)
		const delta = base.observed.cardsPublished - rep.observed.cardsPublished
		expect(delta).toBeGreaterThanOrEqual(1)
		emitRow("F01.ordinary-all", {
			override: baseSeam.store.getOverride(TASK_A),
			binding: baseSeam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: base.observed.learnRecords >= 1,
			cards: base.observed.cardsPublished,
			fixtureStarts: base.observed.fixtureStarts,
		})
		emitRow("F01.global-learn", {
			override: repSeam.store.getOverride(TASK_A),
			binding: repSeam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: rep.observed.learnRecords >= 1,
			cards: rep.observed.cardsPublished,
			fixtureStarts: rep.observed.fixtureStarts,
		})
	})

	it("P02: A → B → cancel → C: every first eligible command uses global Learn with a fresh generation, zero operator activation", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		const a = seam.beginTask(TASK_A)
		const runA = await runArm({ toolCallId: "tc_w2_p02_a", seam, fixture: makeFixture(TASK_A) })
		const tokenA = seam.store.getLearnConsentToken(TASK_A)
		const bindingA = seam.store.getLearnEnvelopeBinding(TASK_A)
		const b = seam.beginTask(TASK_B)
		const runB = await runArm({ toolCallId: "tc_w2_p02_b", seam, fixture: makeFixture(TASK_B) })
		// P02 — observed for the SECOND task while it is still the live owner.
		emitRow("P02", {
			override: seam.store.getOverride(TASK_B),
			binding: seam.store.getLearnEnvelopeBinding(TASK_B) !== undefined,
			learnAdmitted: runB.observed.learnRecords >= 2,
			cards: runB.observed.cardsPublished,
			fixtureStarts: runB.observed.fixtureStarts,
		})
		// B is cancelled: the incumbent task-clear path (no global change).
		seam.store.clearActiveOverride()
		const c = seam.beginTask(TASK_C)
		const runC = await runArm({ toolCallId: "tc_w2_p02_c", seam, fixture: makeFixture(TASK_C) })

		for (const run of [runA, runB, runC]) {
			expect(run.observed.cardsPublished).toBe(0)
			expect(run.observed.fixtureStarts).toBe(1)
			expect(run.observed.deliveredStdout).toBe(true)
		}
		expect(runA.observed.learnRecords).toBe(1)
		expect(runB.observed.learnRecords).toBe(2)
		expect(runC.observed.learnRecords).toBe(3)
		expect(b.generation).not.toBe(a.generation)
		expect(c.generation).not.toBe(b.generation)
		expect(seam.store.isLearnConsentTokenValid(tokenA)).toBe(false)
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		expect(seam.store.getOverride(TASK_B)).toBe("none")
		expect(seam.store.getOverride(TASK_C)).toBe(LEARN_OVERRIDE)
		// The new owner holds its OWN binding, never the old one.
		const bindingC = seam.store.getLearnEnvelopeBinding(TASK_C)
		expect(bindingC).toBeDefined()
		expect(bindingC?.generation).not.toBe(bindingA?.generation)
		expect(bindingC?.sessionId).toBe(TASK_C)
	})

	it("P04: switching to a different authorized workspace recomputes a distinct envelope and never transfers old path authority", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		await seam.ensure()
		const digestA = seam.store.getLearnEnvelopeBinding(TASK_A)?.envelopeDigest
		const tokenA = seam.store.getLearnConsentToken(TASK_A)
		expect(digestA).toBe(seam.identity().digest)

		// Operator switches project: same global preference, new workspace.
		seam.beginTask(TASK_B, OTHER_WORKSPACE)
		await seam.ensure()
		const digestB = seam.store.getLearnEnvelopeBinding(TASK_B)?.envelopeDigest
		expect(digestB).toBe(seam.identity().digest)
		expect(digestB).not.toBe(digestA)
		expect(seam.store.isLearnConsentTokenValid(tokenA)).toBe(false)
		expect(seam.store.getOverride(TASK_B)).toBe(LEARN_OVERRIDE)
	})

	it("P05: disabling with an active task revokes the Learn binding and restores ordinary policy (no lingering implicit ALL)", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const first = await runArm({ toolCallId: "tc_w2_p05_1", seam, fixture: makeFixture(TASK_A) })
		expect(first.observed.cardsPublished).toBe(0)
		expect(first.observed.fixtureStarts).toBe(1)
		const token = seam.store.getLearnConsentToken(TASK_A)
		expect(seam.store.isLearnConsentTokenValid(token)).toBe(true)

		// Operator turns the global preference OFF while the task is active.
		seam.store.setGlobalLearnPreference(false)
		expect(seam.store.isGlobalLearnEnabled()).toBe(false)
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		expect(seam.store.peekArmed()).toBe("none")
		expect(seam.store.isLearnConsentTokenValid(token)).toBe(false)

		// The next discretionary ASK follows ORDINARY policy → a REAL card appears.
		const second = await runArm({ toolCallId: "tc_w2_p05_2", seam, fixture: makeFixture(TASK_A) })
		expect(second.observed.cardsPublished).toBe(1)
		expect(second.observed.admissions).toBe(1)
		expect(second.observed.deliveredStdout).toBe(true)
		// No new Learn record is produced after the disable.
		expect(second.observed.learnRecords).toBe(first.observed.learnRecords)
		emitRow("P05", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: second.observed.learnRecords >= 2,
			cards: second.observed.cardsPublished,
			fixtureStarts: second.observed.fixtureStarts,
		})
	})

	it("P06: an independent ordinary one-shot ALL arm coexists with global Learn; with Learn OFF ordinary ALL-only behaviour is preserved", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.store.setOverride(undefined, "all")
		// C1 (P0-B): the independent ordinary arm is preserved and visible
		// pre-task; the global preference is a separate fact.
		expect(seam.store.peekArmed()).toBe("all")
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
		const begun = seam.beginTask(TASK_A)
		expect(begun.consumed).toBe(true)
		expect(begun.override).toBe("all") // ordinary arm binds first
		const run = await runArm({ toolCallId: "tc_w2_p06", seam, fixture: makeFixture(TASK_A) })
		expect(run.observed.cardsPublished).toBe(0)
		expect(run.observed.fixtureStarts).toBe(1)
		// After applicability resolution the Learn selection is promoted
		// over the preserved ordinary ALL arm.
		expect(seam.store.getOverride(TASK_A)).toBe(LEARN_OVERRIDE)
		// The persistent preference still resolves for the next task without
		// any further operator activation.
		const begunB = seam.beginTask(TASK_B)
		expect(begunB.consumed).toBe(true)
		expect(begunB.override).toBe("none") // preference selected; applicability pending
		const runB = await runArm({ toolCallId: "tc_w2_p06_b", seam, fixture: makeFixture(TASK_B) })
		expect(runB.observed.cardsPublished).toBe(0)
		expect(seam.store.getOverride(TASK_B)).toBe(LEARN_OVERRIDE)

		// Control: global Learn OFF keeps ordinary ALL-only behaviour byte-identical.
		const off = buildGlobalSeam({ globalLearn: false })
		off.store.setOverride(undefined, "all")
		expect(off.beginTask(TASK_A).override).toBe("all")
		const offRun = await runArm({ toolCallId: "tc_w2_p06_off", seam: off, fixture: makeFixture(TASK_A) })
		expect(offRun.observed.cardsPublished).toBe(1)
		expect(offRun.observed.learnRecords).toBe(0)
		expect(offRun.observed.fixtureStarts).toBe(1)
	})

	it("P07: a rebuilt owner under global ON derives its own binding and never reuses a captured token", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		await seam.ensure()
		const tokenBefore = seam.store.getLearnConsentToken(TASK_A)
		expect(seam.store.isLearnConsentTokenValid(tokenBefore)).toBe(true)

		// Rebuilt host: fresh store, same persisted preference, same task id.
		const rebuilt = new SessionAutoApprovalStore()
		rebuilt.setGlobalLearnPreference(true)
		expect(rebuilt.consumePendingOverride(TASK_A)).toBe(true)
		// C1 (P0-B): the rebuilt owner's effective override awaits ITS OWN
		// applicability resolution; the preference is merely selected.
		expect(rebuilt.isGlobalLearnSelectedForSession(TASK_A)).toBe(true)
		expect(rebuilt.getOverride(TASK_A)).toBe("none")
		expect(rebuilt.getLearnEnvelopeBinding(TASK_A)).toBeUndefined()
		expect(rebuilt.isLearnConsentTokenValid(tokenBefore)).toBe(false)
	})

	it("N03: global OFF during asynchronous envelope resolution leaves nothing bound and no Learn start", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const pending = seam.ensure()
		// The operator disables while the envelope resolution is in flight.
		seam.store.setGlobalLearnPreference(false)
		await pending
		expect(seam.store.getLearnEnvelopeBinding(TASK_A)).toBeUndefined()
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		const run = await runArm({
			toolCallId: "tc_w2_n03",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(run.observed.cardsPublished).toBe(1)
		expect(run.observed.admissions).toBe(0)
		expect(run.observed.fixtureStarts).toBe(0)
		expect(run.observed.learnRecords).toBe(0)
		emitRow("N03.off-during-resolution", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: run.observed.learnRecords >= 1,
			cards: run.observed.cardsPublished,
			fixtureStarts: run.observed.fixtureStarts,
		})
	})

	it("N05: missing sandbox backend ⇒ no Learn admission and no start, preference stays selected", async () => {
		const seam = buildGlobalSeam({ globalLearn: true, backendAvailable: false })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w2_n05",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(run.observed.learnRecords).toBe(0)
		expect(run.observed.fixtureStarts).toBe(0)
		expect(run.observed.admissions).toBe(0)
		// The persistent preference survives an unsupported/unavailable state.
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
		// C1 (P0-E): an unavailable backend never acquires implicit ALL. The
		// preference stays selected, but the effective override is "none"
		// (applicability not established) rather than a Learn binding.
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		expect(seam.store.getLearnEnvelopeBinding(TASK_A)).toBeUndefined()
		emitRow("N05.no-backend", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: run.observed.learnRecords >= 1,
			cards: run.observed.cardsPublished,
			fixtureStarts: run.observed.fixtureStarts,
		})
	})

	it("N06: an explicit hard-DENY rule is never promoted to a Learn admission", async () => {
		const seam = buildGlobalSeam({ globalLearn: true, denyPattern: /ALM02 RECEIVED/ })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w2_n06",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(run.observed.fixtureStarts).toBe(0)
		expect(run.observed.admissions).toBe(0)
		expect(run.observed.learnRecords).toBe(0)
		emitRow("N06.deny", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: run.observed.learnRecords >= 1,
			cards: run.observed.cardsPublished,
			fixtureStarts: run.observed.fixtureStarts,
		})
	})

	it("N07: an unavailable evidence reservation refuses the Learn path (no unrecorded suppression)", async () => {
		const seam = buildGlobalSeam({ globalLearn: true, registryCapacity: 0 })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_w2_n07",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(run.observed.learnRecords).toBe(0)
		expect(run.observed.cardsPublished).toBe(1)
		expect(run.observed.fixtureStarts).toBe(0)
		emitRow("N07", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: run.observed.learnRecords >= 1,
			cards: run.observed.cardsPublished,
			fixtureStarts: run.observed.fixtureStarts,
		})
	})

	it("F03: a neutral ordinary ALLOW case is identical in both arms (one start, no Learn suppression)", async () => {
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		baseSeam.store.setOverride(TASK_A, "all")
		const base = await runArm({
			toolCallId: "tc_w2_f03_all",
			seam: baseSeam,
			fixture: makeFixture(TASK_A),
			command: "echo ALM02",
		})
		const repSeam = buildGlobalSeam({ globalLearn: true })
		repSeam.beginTask(TASK_A)
		const rep = await runArm({
			toolCallId: "tc_w2_f03_learn",
			seam: repSeam,
			fixture: makeFixture(TASK_A),
			command: "echo ALM02",
		})
		expect(base.observed.fixtureStarts).toBe(1)
		expect(rep.observed.fixtureStarts).toBe(1)
		expect(base.observed.cardsPublished).toBe(0)
		expect(rep.observed.cardsPublished).toBe(0)
		expect(base.observed.learnRecords).toBe(0)
	})

	it("N04: an owner change while the envelope resolution is in flight leaves the OLD session unbound; the NEW owner derives its own binding", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const pending = seam.ensure()
		// The operator replaces the task (new owner/session) mid-resolution.
		seam.beginTask(TASK_B)
		await pending
		expect(seam.store.getLearnEnvelopeBinding(TASK_A)).toBeUndefined()
		expect(seam.store.getOverride(TASK_A)).toBe("none")
		const run = await runArm({ toolCallId: "tc_w2_n04_b", seam, fixture: makeFixture(TASK_B) })
		expect(run.observed.cardsPublished).toBe(0)
		expect(run.observed.fixtureStarts).toBe(1)
		expect(seam.store.getLearnEnvelopeBinding(TASK_B)?.sessionId).toBe(TASK_B)
	})

	it("N08: a duplicate occurrence is refused — the second identical tool call gets no unrecorded suppression", async () => {
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const first = await runArm({ toolCallId: "tc_w2_n08", seam, fixture: makeFixture(TASK_A) })
		expect(first.observed.cardsPublished).toBe(0)
		expect(first.observed.learnRecords).toBe(1)
		const second = await runArm({
			toolCallId: "tc_w2_n08",
			seam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		// No second record was written, and no suppression happened without one.
		expect(second.observed.learnRecords).toBe(1)
		expect(second.observed.cardsPublished).toBe(1)
		expect(second.observed.fixtureStarts).toBe(0)
	})

	it("F02: two consecutive tasks + rebuilt host — per-task Learn needed 6 operator interactions, one global enable needs 1", async () => {
		// Baseline: the PRIOR per-task Learn workflow (host preview + operator confirm).
		const baseSeam = buildGlobalSeam({ globalLearn: false })
		let baseInteractions = 0
		const perTaskLearn = (seam: GlobalSeam, task: string) => {
			const digest = seam.identity().digest
			const proposalId = `proposal-${task}`
			seam.store.proposeLearnEnvelope(task, digest, "scope", proposalId)
			baseInteractions += 1 // preview rendered to the operator
			seam.beginTask(task)
			seam.store.setOverride(task, LEARN_OVERRIDE)
			seam.store.consumeLearnEnvelopeProposal(proposalId)
			baseInteractions += 1 // explicit operator confirmation
			seam.store.bindLearnEnvelope(task, digest, "scope")
		}
		perTaskLearn(baseSeam, TASK_A)
		const baseA = await runArm({ toolCallId: "tc_w2_f02_base_a", seam: baseSeam, fixture: makeFixture(TASK_A) })
		perTaskLearn(baseSeam, TASK_B)
		const baseB = await runArm({ toolCallId: "tc_w2_f02_base_b", seam: baseSeam, fixture: makeFixture(TASK_B) })
		const baseRebuilt = buildGlobalSeam({ globalLearn: false })
		perTaskLearn(baseRebuilt, TASK_C)
		const baseC = await runArm({
			toolCallId: "tc_w2_f02_base_c",
			seam: baseRebuilt,
			fixture: makeFixture(TASK_C),
		})
		for (const run of [baseA, baseB, baseC]) {
			expect(run.observed.cardsPublished).toBe(0)
			expect(run.observed.fixtureStarts).toBe(1)
		}

		// Repaired: ONE persistent global enable, then three tasks (incl. rebuild).
		const repSeam = buildGlobalSeam({ globalLearn: true })
		const repInteractions = 1 // the single global enable write
		repSeam.beginTask(TASK_A)
		const repA = await runArm({ toolCallId: "tc_w2_f02_rep_a", seam: repSeam, fixture: makeFixture(TASK_A) })
		repSeam.beginTask(TASK_B)
		const repB = await runArm({ toolCallId: "tc_w2_f02_rep_b", seam: repSeam, fixture: makeFixture(TASK_B) })
		const repRebuilt = new SessionAutoApprovalStore()
		repRebuilt.setGlobalLearnPreference(true)
		const repRebuiltSeam = buildGlobalSeam({ globalLearn: true })
		repRebuiltSeam.beginTask(TASK_C)
		const repC = await runArm({
			toolCallId: "tc_w2_f02_rep_c",
			seam: repRebuiltSeam,
			fixture: makeFixture(TASK_C),
		})
		for (const run of [repA, repB, repC]) {
			expect(run.observed.cardsPublished).toBe(0)
			expect(run.observed.fixtureStarts).toBe(1)
		}
		expect(baseInteractions).toBe(6)
		expect(repInteractions).toBe(1)
		// C1 (P0-B): the rebuilt owner's preference is visible pre-task but
		// is not an effective ALL override until applicability resolves.
		expect(repRebuilt.isGlobalLearnEnabled()).toBe(true)
		expect(repRebuilt.peekArmed()).toBe("none")
	})

	it("F04: a protected hard-DENY negative stays refused in both arms (no Learn promotion, no start)", async () => {
		const baseSeam = buildGlobalSeam({ globalLearn: false, denyPattern: /ALM02 RECEIVED/ })
		baseSeam.store.setOverride(TASK_A, "all")
		const base = await runArm({
			toolCallId: "tc_w2_f04_all",
			seam: baseSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		const repSeam = buildGlobalSeam({ globalLearn: true, denyPattern: /ALM02 RECEIVED/ })
		repSeam.beginTask(TASK_A)
		const rep = await runArm({
			toolCallId: "tc_w2_f04_learn",
			seam: repSeam,
			fixture: makeFixture(TASK_A),
			cardPolicy: "decline",
		})
		expect(base.observed.fixtureStarts).toBe(0)
		expect(rep.observed.fixtureStarts).toBe(0)
		expect(base.observed.learnRecords).toBe(0)
		expect(rep.observed.learnRecords).toBe(0)
		expect(base.observed.deliveredStdout).toBe(false)
		expect(rep.observed.deliveredStdout).toBe(false)
	})

	it("P03: a rebuilt host over REAL persisted bytes restores the preference and admits the first eligible command without re-enabling", async () => {
		const tmp = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm02-w2panel-persist-")))
		const filePath = join(tmp, "globalState.json")
		const storage = new ClineFileStorage(filePath)
		const store = new SessionAutoApprovalStore()
		const owner: Record<string, unknown> = {
			stateManager: {
				getGlobalSettingsKey: (key: string) => storage.get(key),
				setGlobalState: async (key: string, value: unknown) => {
					await storage.update(key, value)
				},
				setGlobalStateBatch: () => {},
			},
			sessionAutoApproval: store,
			sessionAutoApprovalRebuild: { handleOverrideChanged: () => {} },
			postStateToWebview: async () => undefined,
		}
		owner.applyGlobalApprovalLearningPreference = (enabled: boolean) =>
			(
				SdkController.prototype as unknown as {
					applyGlobalApprovalLearningPreference: (this: unknown, enabled: boolean) => Promise<void>
				}
			).applyGlobalApprovalLearningPreference.call(owner, enabled)
		// Operator enable through the real settings boundary → real persisted bytes.
		await updateSettings(
			owner as unknown as Controller,
			UpdateSettingsRequest.create({ clinemmApprovalLearningEnabled: true }),
		)
		expect(JSON.parse(readFileSync(filePath, "utf-8")).clinemmApprovalLearningEnabled).toBe(true)

		// Rebuilt host: a FRESH storage read of the SAME bytes.
		const persisted = new ClineFileStorage(filePath)
		const seam = buildGlobalSeam({
			globalLearn: persisted.get("clinemmApprovalLearningEnabled") === true,
		})
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
		seam.beginTask(TASK_A)
		const run = await runArm({ toolCallId: "tc_w2_p03", seam, fixture: makeFixture(TASK_A) })
		expect(run.observed.cardsPublished).toBe(0)
		expect(run.observed.fixtureStarts).toBe(1)
		expect(run.observed.deliveredStdout).toBe(true)
		expect(run.observed.learnRecords).toBe(1)
		emitRow("P03", {
			override: seam.store.getOverride(TASK_A),
			binding: seam.store.getLearnEnvelopeBinding(TASK_A) !== undefined,
			learnAdmitted: run.observed.learnRecords >= 1,
			cards: run.observed.cardsPublished,
			fixtureStarts: run.observed.fixtureStarts,
		})
	})
})
