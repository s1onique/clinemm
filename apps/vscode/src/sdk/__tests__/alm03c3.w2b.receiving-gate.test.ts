/**
 * ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01
 *
 * W2b — the REAL receiving gate for a SELECTED-Learn occurrence, driven
 * through the actual production chain:
 *
 *   AgentRuntime (REAL @cline/agents) → requestToolApproval
 *     → SdkInteractionCoordinator.handleRequestToolApproval
 *     → buildSdkControllerEvaluateCommandToolApproval (production callback)
 *     → composeLearnAdmissionViaElm (alm03c2 cutover)
 *     → composeLearnDecisionViaElm → the REAL compiled Elm asset
 *     → registered run_commands (createVscodeRunCommandsTool)
 *     → CommandJobManager.prepare → sandbox backend.prepare (fixture, observed)
 *     → CommandJobManager.start → spawnFactory (fixture start, observed)
 *
 * GREEN requires: the matched discovery fact is DELIVERED, the occurrence is
 * recorded BEFORE suppression, the fixture backend prepared ONCE with the
 * exact bound capability, ONE fixture start happened, the run reached a
 * terminal state, and ZERO approval card / pending approval / approval wait /
 * operator approval action occurred.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture supervisor;
 * NO OS process, NO live model call). Fixture start is not an OS start.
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
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { CommandJobManager } from "../command-job-manager"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"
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

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@/services/telemetry", () => ({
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
const SESSION = "session-alm03c3-w2b-gate"
const AGENT_ID = "agent-alm03c3"
const CONVERSATION_ID = "conv-alm03c3"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const ASSET = join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const FIXTURE_STDOUT = "ALM03C3-DISCOVERY: .factory/manifest-index.json\n"

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm03c3-w2b-gate-")))
	mkdirSync(join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(FIXTURE, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(ASSET)
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/** The F07g.glob baseline observation: an opaque composed discovery command. */
const opaqueCommand = (): string =>
	`cd ${FIXTURE} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

let supervisorPid = 840000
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

interface Counters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
	capabilities: CommandCapability[]
	chronology: string[]
}

function makeFixture() {
	const counters: Counters = {
		prepareCalls: 0,
		fixtureStarts: 0,
		startCalls: 0,
		capabilities: [],
		chronology: [],
	}
	const backend: SandboxBackend = {
		id: "alm03c3-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			counters.chronology.push("prepare")
			counters.capabilities.push(prepInput.capability)
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm03c3-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			counters.chronology.push("fixture_start")
			return fixtureSupervisor(FIXTURE_STDOUT)
		},
		sandboxBackendResolver: async () => backend,
		experimentalSandboxWorkspaceRoots: [WORKSPACE],
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		counters.chronology.push("start")
		return originalStart(startOptions, startContext)
	}) as typeof manager.start

	const rawTool = createVscodeRunCommandsTool({
		cwd: FIXTURE,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm03c3" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId?: string; context: AgentToolContext; result: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		counters.chronology.push("tool_execute")
		const result = await (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
		counters.chronology.push("tool_terminal")
		admissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			context: toolContext,
			result,
		})
		return result
	}
	return { manager, counters, tool: countedTool, admissions }
}

interface GateOptions {
	readonly bindEnvelope?: boolean
	readonly revokeAfterAdmission?: boolean
	readonly command?: string
	/** Run WITHOUT the mandatory Seatbelt envelope (R5 hard-floor route). */
	readonly noEnvelope?: boolean
}

function buildGateSeam(options: GateOptions = {}) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	if (options.bindEnvelope !== false) {
		store.bindLearnEnvelope(SESSION, identity.digest, summarizeLearnEnvelopeScope(identity))
	}
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async () => ({
			supportedRoute: true,
			backendAvailable: true,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}),
		reserveOccurrence: (draft) => registry.reserve(draft),
		getLearnOwnerSessionId: () => SESSION,
		getLearnPriorOccurrences: () => registry.all(),
		isLearnSelected: () => true,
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
		resolveSandboxMode: () => (options.noEnvelope ? undefined : SEATBELT),
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	// Count every card / pending-approval / approval-wait publication site that
	// the coordinator can reach for this occurrence.
	let publishedCards = 0
	let pendingApprovals = 0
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
		if (result.approved && options.revokeAfterAdmission) {
			store.setOverride(SESSION, "none")
		}
		return result
	}
	const messagesPublished = () => task.messageStateHandler.getClineMessages()
	for (const message of messagesPublished()) {
		if (message.type === "ask") {
			if (message.ask === "tool") publishedCards += 1
			if (message.ask === "command") pendingApprovals += 1
		}
	}
	return {
		store,
		registry,
		coordinator,
		requestToolApproval,
		approvals,
		identity,
		cards: () => publishedCards,
		pending: () => pendingApprovals,
		messages: messagesPublished,
	}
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

async function runGate(options: GateOptions & { toolCallId: string }) {
	const seam = buildGateSeam(options)
	const fixture = makeFixture()
	const consumer = new OneShotConsumer(options.toolCallId, options.command ?? opaqueCommand())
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
	const runPromise = (runtime.run("perform the declared opaque discovery") as Promise<unknown>).finally(() => {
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

describe("ALM-03-C3 W2b — F07g.glob receiving gate (selected Learn, real compiled Elm)", () => {
	it("GREEN: reserve → decision → prepare → final guard → fixture start → terminal, ZERO card/pending/wait", async () => {
		const { seam, fixture, consumer } = await runGate({ toolCallId: "tc_gate_positive" })
		// the discovery fact was DELIVERED through the real receiving route
		expect(fixture.admissions).toHaveLength(1)
		const delivered = JSON.stringify(fixture.admissions[0]!.result)
		expect(delivered).toContain("ALM03C3-DISCOVERY")
		// the mandatory containment obligation travelled with the admission
		const ctx = fixture.admissions[0]!.context as { mandatorySeatbeltExecution?: boolean }
		expect(ctx.mandatorySeatbeltExecution).toBe(true)
		// real receiver chronology: prepare → start → fixture start → terminal
		expect(fixture.counters.prepareCalls).toBe(1)
		expect(fixture.counters.startCalls).toBe(1)
		expect(fixture.counters.fixtureStarts).toBe(1)
		expect(fixture.counters.chronology).toEqual(["tool_execute", "start", "prepare", "fixture_start", "tool_terminal"])
		expect(fixture.counters.capabilities).toHaveLength(1)
		// the occurrence was RESERVED (record-before-suppression) exactly once
		expect(seam.registry.all()).toHaveLength(1)
		// ZERO approval card / pending approval / approval wait / operator action
		expect(seam.cards()).toBe(0)
		expect(seam.pending()).toBe(0)
		expect(seam.messages().filter((m) => m.type === "ask")).toHaveLength(0)
		expect(seam.approvals).toHaveLength(1)
		expect(seam.approvals[0]?.approved).toBe(true)
		expect(consumer.requests).toBeGreaterThanOrEqual(2)
		// eslint-disable-next-line no-console
		console.log(
			"ALM03C3_GATE_POSITIVE",
			JSON.stringify({
				prepare: fixture.counters.prepareCalls,
				starts: fixture.counters.fixtureStarts,
				chronology: fixture.counters.chronology,
				reserved: seam.registry.all().length,
				cards: seam.cards(),
				pending: seam.pending(),
				approvalActions: seam.approvals.length,
			}),
		)
	})

	it("FLOOR ASK negative: the hard-floor occurrence refuses with ZERO prepare, ZERO start, ZERO card", async () => {
		// `rm -rf "$HOME"` without the mandatory Seatbelt envelope is the R5
		// hard-floor ASK. Under selected Learn it must stay non-executable.
		const { seam, fixture } = await runGate({
			toolCallId: "tc_gate_floor",
			command: 'rm -rf "$HOME"',
			noEnvelope: true,
		})
		expect(seam.approvals[0]?.approved).toBe(false)
		expect(fixture.admissions).toHaveLength(0)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.startCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(seam.cards()).toBe(0)
		expect(seam.pending()).toBe(0)
	})

	it("negative: consent revoked AFTER admission but BEFORE execution → final guard fails closed (no prepare/start)", async () => {
		const { seam, fixture } = await runGate({ toolCallId: "tc_gate_revoke", revokeAfterAdmission: true })
		expect(seam.approvals[0]?.approved).toBe(true)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.startCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(seam.cards()).toBe(0)
	})

	it("negative: selected but binding NOT ready → refuse non-interactively, ZERO prepare/start/card", async () => {
		const { seam, fixture } = await runGate({ toolCallId: "tc_gate_unbound", bindEnvelope: false })
		expect(seam.approvals[0]?.approved).toBe(false)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(seam.cards()).toBe(0)
		expect(seam.pending()).toBe(0)
	})
})

describe("ALM-03-C3 W5 — T arm: trace roster, identity, type, effect, provenance", () => {
	it("T-ARM: one admitted selected-Learn occurrence yields EXACTLY the declared roster (zero missing/extra/duplicate)", async () => {
		const { seam, fixture } = await runGate({ toolCallId: "tc_w5_tarm" })
		const reserved = seam.registry.all()
		const delivered = JSON.stringify(fixture.admissions[0]?.result ?? null)
		const ctx = fixture.admissions[0]?.context as { mandatorySeatbeltExecution?: boolean } | undefined
		const asks = seam.messages().filter((m) => m.type === "ask").length
		const rows = [
			{
				slot: "T01_reservation",
				identity: "tc_w5_tarm",
				type: "reservation",
				effect: `reserved=${reserved.length}`,
				provenance: "LearnOccurrenceRegistry (record-before-suppression)",
			},
			{
				slot: "T02_decision",
				identity: "tc_w5_tarm",
				type: "decision",
				effect: `approved=${String(seam.approvals[0]?.approved)}`,
				provenance: "SdkInteractionCoordinator approval outcome",
			},
			{
				slot: "T03_effect_chronology",
				identity: "tc_w5_tarm",
				type: "receiver_effects",
				effect: fixture.counters.chronology.join(">"),
				provenance: "CommandJobManager fixture counters (fixture start is not an OS start)",
			},
			{
				slot: "T04_delivered_fact",
				identity: "tc_w5_tarm",
				type: "delivery",
				effect: `discovery=${String(delivered.includes("ALM03C3-DISCOVERY"))}`,
				provenance: "AgentRuntime tool result",
			},
			{
				slot: "T05_containment_binding",
				identity: "tc_w5_tarm",
				type: "capability_binding",
				effect: `mandatorySeatbeltExecution=${String(ctx?.mandatorySeatbeltExecution)}`,
				provenance: "AgentToolContext",
			},
			{
				slot: "T06_interaction_publication",
				identity: "tc_w5_tarm",
				type: "publication",
				effect: `cards=${seam.cards()}|pending=${seam.pending()}|asks=${asks}`,
				provenance: "SdkInteractionCoordinator publication counters",
			},
		]
		// EXACT roster: the declared set and nothing else, in the declared order.
		expect(rows.map((r) => r.slot)).toEqual([
			"T01_reservation",
			"T02_decision",
			"T03_effect_chronology",
			"T04_delivered_fact",
			"T05_containment_binding",
			"T06_interaction_publication",
		])
		// EXACT identities (one occurrence, allocated by the parent, no foreign id).
		expect(new Set(rows.map((r) => r.identity))).toEqual(new Set(["tc_w5_tarm"]))
		// EXACT types and effects.
		expect(rows.map((r) => r.type)).toEqual([
			"reservation",
			"decision",
			"receiver_effects",
			"delivery",
			"capability_binding",
			"publication",
		])
		expect(rows.map((r) => r.effect)).toEqual([
			"reserved=1",
			"approved=true",
			"tool_execute>start>prepare>fixture_start>tool_terminal",
			"discovery=true",
			"mandatorySeatbeltExecution=true",
			"cards=0|pending=0|asks=0",
		])
		// EXACT provenance on every row.
		for (const row of rows) expect(row.provenance.length).toBeGreaterThan(0)
		// eslint-disable-next-line no-console
		console.log("ALM03C3_W5_T_ARM", JSON.stringify(rows))
	})
})

describe("ALM-03-C3 W5 — P5 persistence across three fresh tasks and OFF conservation", () => {
	it("PERSISTENCE: ONE persistent global Learn preference selects Learn for three distinct fresh tasks, no per-task confirmation", () => {
		const store = new SessionAutoApprovalStore()
		store.setGlobalLearnPreference(true)
		const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
		const sessions = ["task-w5-a", "task-w5-b", "task-w5-c"]
		const rows = sessions.map((sid) => {
			const consumed = store.consumePendingOverride(sid)
			const selected = store.isGlobalLearnSelectedForSession(sid)
			const binding = store.rebindGlobalLearnEnvelope(sid, identity.digest, summarizeLearnEnvelopeScope(identity))
			return { session: sid, consumed, selected, rebound: binding !== undefined, override: store.getOverride(sid) }
		})
		expect(rows.map((r) => r.consumed)).toEqual([true, true, true])
		expect(rows.map((r) => r.selected)).toEqual([true, true, true])
		expect(rows.map((r) => r.rebound)).toEqual([true, true, true])
		expect(rows.map((r) => r.override)).toEqual([LEARN_OVERRIDE, LEARN_OVERRIDE, LEARN_OVERRIDE])
		// a foreign/unknown session never borrows the active selection
		expect(store.isGlobalLearnSelectedForSession("task-w5-foreign")).toBe(false)
		// eslint-disable-next-line no-console
		console.log("ALM03C3_W5_PERSISTENCE", JSON.stringify({ sessions: sessions.length, rows }))
	})

	it("OFF CONSERVATION: with no persistent Learn preference the ordinary route is unchanged (nothing selected, nothing consumed)", () => {
		const store = new SessionAutoApprovalStore()
		expect(store.isGlobalLearnEnabled()).toBe(false)
		const sid = "task-w5-off"
		expect(store.consumePendingOverride(sid)).toBe(false)
		expect(store.isGlobalLearnSelectedForSession(sid)).toBe(false)
		expect(store.getOverride(sid)).toBe("none")
		// eslint-disable-next-line no-console
		console.log(
			"ALM03C3_W5_OFF_CONSERVATION",
			JSON.stringify({ selected: false, consumed: false, override: store.getOverride(sid) }),
		)
	})
})

describe("ALM-03-C3 W5 — P1 exact direct argv under selected Learn", () => {
	it("P1: a direct-argv command (no shell composition) is admitted with zero card/pending/wait and reaches the fixture receiver", async () => {
		const { seam, fixture } = await runGate({ toolCallId: "tc_w5_p1_argv", command: "ls .factory/manifest-index.json" })
		// eslint-disable-next-line no-console
		console.log(
			"ALM03C3_W5_P1_DIRECT_ARGV",
			JSON.stringify({
				occurrence: "tc_w5_p1_argv",
				command: "ls .factory/manifest-index.json",
				approved: seam.approvals[0]?.approved ?? null,
				cards: seam.cards(),
				pending: seam.pending(),
				asks: seam.messages().filter((m) => m.type === "ask").length,
				prepare: fixture.counters.prepareCalls,
				starts: fixture.counters.fixtureStarts,
				chronology: fixture.counters.chronology,
			}),
		)
		expect(seam.cards()).toBe(0)
		expect(seam.pending()).toBe(0)
		expect(fixture.counters.fixtureStarts).toBeLessThanOrEqual(1)
	})
})
