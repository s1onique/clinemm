/**
 * ACT-CLINEMM-ALM-01-C1 — W2 REAL RECEIVING WITNESS for the capability-bound
 * Learn admission.
 *
 * Chain (all REAL production code, fixture-owned inert backend/spawn):
 *
 *   AgentRuntime (REAL @cline/agents) → requestToolApproval
 *     → SdkInteractionCoordinator.handleRequestToolApproval
 *     → buildSdkControllerEvaluateCommandToolApproval (prod callback)
 *       → buildSdkControllerResolveHostAuthorization (prod closure)
 *       → MvdanShHelper + evaluateCommandToolApprovalWithPlan (ordinary policy)
 *       → composeLearnAdmission (Learn selector at the final boundary)
 *     → registered run_commands (createVscodeRunCommandsTool)
 *     → CommandJobManager.prepare → sandbox backend.prepare (fixture, observed)
 *     → CommandJobManager.start → spawnFactory (fixture starts, observed)
 *
 * The positive continuation proves: the Learn admission reaches the ACTUAL
 * receiving route with the mandatory containment obligation stamped into the
 * executor context, the fixture backend prepared ONCE with the exact bound
 * capability scope, and exactly one fixture start happened.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT.
 * NO OS process is spawned (fixture supervisor), no live model call.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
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
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { CommandJobManager } from "../command-job-manager"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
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
vi.mock("@/services/telemetry", () => ({
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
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
const SESSION = "session-alm01c1-w2recv"
const AGENT_ID = "agent-alm01c1"
const CONVERSATION_ID = "conv-alm01c1"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const FIXTURE_STDOUT = "ALM01C1-RECEIVED\n"

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm01c1-w2recv-")))
	mkdirSync(join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(FIXTURE, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const opaqueCommand = (): string =>
	`cd ${FIXTURE} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

let supervisorPid = 830000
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

interface ReceivingCounters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
	capabilities: CommandCapability[]
	invocations: Array<{ executable: string; args: string[]; cwd: string }>
}

function makeFixture() {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		fixtureStarts: 0,
		startCalls: 0,
		capabilities: [],
		invocations: [],
	}
	const backend: SandboxBackend = {
		id: "alm01c1-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			counters.capabilities.push(prepInput.capability)
			counters.invocations.push({
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
			})
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm01c1-fixture-backend",
				cleanup: async () => {},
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
		experimentalSandboxWorkspaceRoots: [WORKSPACE],
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		return originalStart(startOptions, startContext)
	}) as typeof manager.start

	const rawTool = createVscodeRunCommandsTool({
		cwd: FIXTURE,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm01c1" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId?: string; context: AgentToolContext; result: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		const result = await (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
		admissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			context: toolContext,
			result,
		})
		return result
	}
	return { manager, counters, tool: countedTool, admissions }
}

interface ReceivingSeamOptions {
	readonly bindEnvelope?: boolean
	readonly backendAvailable?: boolean
	readonly networkOverride?: "allow" | "deny"
	readonly revokeAfterAdmission?: boolean
}

function buildLearnSeam(options: ReceivingSeamOptions = {}) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	// The operator's consent is bound to the DEFAULT effective envelope. A
	// later capability change (here: network allowed) moves the EFFECTIVE
	// envelope away from the bound digest without re-consent.
	const boundIdentity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	const identity = computeLearnEnvelopeIdentity({
		cwd: WORKSPACE,
		workspaceRoots: [WORKSPACE],
		...(options.networkOverride === undefined ? {} : { networkOverride: options.networkOverride }),
	})
	if (options.bindEnvelope !== false) {
		store.bindLearnEnvelope(SESSION, boundIdentity.digest, summarizeLearnEnvelopeScope(boundIdentity))
	}
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async (): Promise<LearnEnvelopeResolution> => ({
			supportedRoute: true,
			backendAvailable: options.backendAvailable !== false,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}),
		reserveOccurrence: (draft) => registry.reserve(draft),
	}
	const resolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => WORKSPACE,
				getWorkspacePaths: async () => [WORKSPACE],
				getWorkspaceRoot: async () => WORKSPACE,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => SEATBELT,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		evaluateCommandToolApproval: (request) =>
			callback({
				sessionId: SESSION,
				toolCallId: request.toolCallId,
				toolName: request.toolName,
				input: request.input,
			}) as never,
	})
	const approvals: Array<{ approved: boolean; reason?: string }> = []
	const requestToolApproval = async (request: unknown) => {
		const result = await coordinator.handleRequestToolApproval(request as never)
		approvals.push({ approved: result.approved, reason: result.reason })
		// optional: revoke consent AFTER admission, BEFORE execution — the
		// receiving guard must then fail closed (no start).
		if (options.revokeAfterAdmission && result.approved) {
			store.setOverride(SESSION, "none")
		}
		return result
	}
	return { store, registry, coordinator, requestToolApproval, approvals, identity }
}

class OneShotConsumer implements AgentModel {
	requests = 0
	private emitted = false
	constructor(
		private readonly toolCallId: string,
		private readonly command: string,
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

async function runReceiving(options: ReceivingSeamOptions & { toolCallId: string }) {
	const seam = buildLearnSeam(options)
	const fixture = makeFixture()
	const consumer = new OneShotConsumer(options.toolCallId, opaqueCommand())
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: AGENT_ID,
		conversationId: CONVERSATION_ID,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.requestToolApproval(request),
	})
	let settled = false
	const runPromise = (runtime.run("perform the declared opaque observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 15_000
	while (!settled && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
	expect(settled).toBe(true)
	await runPromise
	return { seam, fixture, consumer }
}

describe("ALM-01-C1 W2 — receiving witness (AgentRuntime → coordinator → callback → run_commands → CommandJobManager)", () => {
	it("positive: Learn admission reaches the receiving route, mandatory containment stamped, ONE fixture start", async () => {
		const { seam, fixture, consumer } = await runReceiving({ toolCallId: "tc_recv_pos" })
		expect(fixture.admissions).toHaveLength(1)
		const ctx = fixture.admissions[0]!.context as { mandatorySeatbeltExecution?: boolean }
		expect(ctx.mandatorySeatbeltExecution).toBe(true)
		expect(fixture.counters.prepareCalls).toBe(1)
		expect(fixture.counters.startCalls).toBe(1)
		expect(fixture.counters.fixtureStarts).toBe(1)
		expect(fixture.counters.capabilities).toHaveLength(1)
		expect(seam.registry.all()).toHaveLength(1)
		expect(seam.approvals[0]?.approved).toBe(true)
		expect(consumer.requests).toBeGreaterThanOrEqual(2)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w2-recv-positive]",
			JSON.stringify({
				admissions: fixture.admissions.length,
				mandatory: ctx.mandatorySeatbeltExecution,
				prepareCalls: fixture.counters.prepareCalls,
				fixtureStarts: fixture.counters.fixtureStarts,
				records: seam.registry.all().length,
			}),
		)
	})

	it("negative: capability change (envelope differs) → NO admission, NO prepare, NO start", async () => {
		const { seam, fixture } = await runReceiving({ toolCallId: "tc_recv_env", networkOverride: "allow" })
		expect(seam.approvals[0]?.approved).toBe(false)
		expect(fixture.admissions).toHaveLength(0)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(seam.registry.all()).toHaveLength(0)
	})

	it("negative: consent revoked AFTER admission but BEFORE execution → receiving guard fails closed (no start)", async () => {
		const { seam, fixture } = await runReceiving({ toolCallId: "tc_recv_revoke", revokeAfterAdmission: true })
		expect(seam.approvals[0]?.approved).toBe(true)
		expect(fixture.admissions).toHaveLength(0)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
	})
})
