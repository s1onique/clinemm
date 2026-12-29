/**
 * ACT-CLINEMM-ALM-01-C1 — W4 paired receiving panel (frozen manifest).
 *
 * Frozen manifest: .factory/evidence/ACT-CLINEMM-ALM-01-C1-.../w4/panel-manifest.json
 *
 * Both arms share the SAME policy/settings/capability, the SAME exact subject
 * and the SAME fixture sentinels; ONLY the operator-owned Learn disposition
 * differs:
 *   - enforce : task-ALL override ("all"), no Learn. The discretionary opaque
 *               ASK publishes a REAL approval card through the real
 *               SdkInteractionCoordinator; a SIMULATED explicit operator
 *               approval is delivered through the real coordinator
 *               (`resolvePendingToolApproval`, yesButtonClicked, real
 *               approvalRequestId).
 *   - learn   : task-ALL with LEARN_OVERRIDE + operator consent bound to the
 *               exact effective envelope. The same ASK is Learn-admitted with
 *               NO card and reaches the same receiving route with mandatory
 *               containment.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend +
 * fixture supervisor; NO OS start, NO live model).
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
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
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
const SESSION = "session-alm01c1-w4panel"
const AGENT_ID = "agent-alm01c1-w4"
const CONVERSATION_ID = "conv-alm01c1-w4"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const FIXTURE_STDOUT = "ALM01C1-RECEIVED\n"

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm01c1-w4panel-")))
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

beforeEach(() => {
	resetApprovalLearningTelemetryForTests()
})

const opaqueCommand = (): string =>
	`cd ${FIXTURE} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

/**
 * The OTHER Learn-admissible discretionary class:
 * `host_mode_all_argv_projection_indeterminate`. A direct-argv entry whose
 * rendered display is NOT a token-faithful projection of the exact argv (an
 * argument bearing whitespace). The incumbent classifier withholds every
 * positive promotion for it (so it stays an ASK under task-ALL) while the
 * composition-reformulation family is source-gated to the OPAQUE class and
 * does NOT intercept it — so the REAL coordinator publishes a pending
 * approval card in the enforce arm.
 */
interface PanelArgvEntry {
	command: string
	args: string[]
}
type PanelCommandInput = string | PanelArgvEntry
const argvObservation = (): PanelArgvEntry => ({ command: "echo", args: ["ALM01C1 RECEIVED"] })

let supervisorPid = 850000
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
}

function makeFixture() {
	const counters: PanelCounters = { prepareCalls: 0, fixtureStarts: 0, startCalls: 0 }
	const backend: SandboxBackend = {
		id: "alm01c1-w4-fixture-backend",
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
				backendId: "alm01c1-w4-fixture-backend",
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
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm01c1-w4" }),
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

interface PanelSeamOptions {
	readonly arm: "enforce" | "learn"
	readonly bindEnvelope?: boolean
	readonly backendAvailable?: boolean
	readonly networkOverride?: "allow" | "deny"
	readonly revokeAfterAdmission?: boolean
	/** N01: inject an explicit host hard-DENY rule over the rendered command. */
	readonly denyPattern?: RegExp
	/** N07: cap the occurrence registry (0 ⇒ reservation always refused). */
	readonly registryCapacity?: number
	/** false ⇒ NO mandatory Seatbelt envelope is applied (no-envelope control). */
	readonly envelope?: boolean
	/** N02: host path-authority evidence unavailable (unbound path authority). */
	readonly pathAuthorityUnavailable?: boolean
}

function buildPanelSeam(options: PanelSeamOptions) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, options.arm === "learn" ? LEARN_OVERRIDE : "all")
	const registry = new LearnOccurrenceRegistry(options.registryCapacity ?? 64)
	const boundIdentity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	const identity = computeLearnEnvelopeIdentity({
		cwd: WORKSPACE,
		workspaceRoots: [WORKSPACE],
		...(options.networkOverride === undefined ? {} : { networkOverride: options.networkOverride }),
	})
	if (options.arm === "learn" && options.bindEnvelope !== false) {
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
	const baseResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			options.pathAuthorityUnavailable === true
				? undefined
				: buildSdkControllerPathAuthorityEvidence({
						toolInput,
						temporaryExternalCanonicalRoots,
						getLastKnownWorkspaceRoot: () => WORKSPACE,
						getWorkspacePaths: async () => [WORKSPACE],
						getWorkspaceRoot: async () => WORKSPACE,
					}),
		mcpHub: undefined,
		resolveSandboxMode: () => (options.envelope === false ? undefined : SEATBELT),
	})
	const resolveHostAuthorization = async (toolName: string, requestInput: unknown) => {
		const resolved = await baseResolveHostAuthorization(toolName, requestInput)
		if (options.denyPattern === undefined || resolved.hostAuthorization === undefined) return resolved
		return {
			...resolved,
			hostAuthorization: {
				...resolved.hostAuthorization,
				explicitDenyRules: [{ source: "alm01c1_w4_fixture_hard_deny", pattern: options.denyPattern }],
			},
		}
	}
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		...(options.arm === "learn" ? { learnAdmission: provider } : {}),
	})
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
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
	const decisions: Array<{
		kind?: string
		source?: string
		refusalClasses?: readonly string[]
		approved?: boolean
	}> = []
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		evaluateCommandToolApproval: async (request) => {
			const evaluated = (await callback({
				sessionId: SESSION,
				toolCallId: request.toolCallId,
				toolName: request.toolName,
				input: request.input,
			})) as {
				approved?: boolean
				decision?: { kind?: string; source?: string; refusalClasses?: readonly string[] }
			}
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
		if (options.revokeAfterAdmission && result.approved) {
			store.setOverride(SESSION, "none")
		}
		return result
	}
	return { store, registry, coordinator, requestToolApproval, approvals, identity, cards, decisions }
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

type PanelSeam = ReturnType<typeof buildPanelSeam>
type PanelFixture = ReturnType<typeof makeFixture>

async function runPanelArm(
	options: PanelSeamOptions & {
		toolCallId: string
		command?: PanelCommandInput
		/** "approve" delivers yesButtonClicked; "decline" delivers noButtonClicked. */
		cardPolicy?: "approve" | "decline"
		/** Reuse an existing seam/fixture (P04 repeat, N03 occurrence substitution). */
		seam?: PanelSeam
		fixture?: PanelFixture
	},
) {
	const seam = options.seam ?? buildPanelSeam(options)
	const fixture = options.fixture ?? makeFixture()
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command ?? argvObservation())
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
	let resolved = false
	const cardPolicy = options.cardPolicy ?? (options.arm === "enforce" ? "approve" : "decline")
	const runPromise = (runtime.run("perform the declared opaque observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 15_000
	while (!settled && Date.now() < deadline) {
		// Deliver the simulated explicit operator answer through the REAL
		// coordinator once its card has been published.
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
	const newCards = seam.cards.length - cardsBefore
	const newApprovals = seam.approvals.slice(approvalsBefore)
	const lastDecision = seam.decisions[seam.decisions.length - 1]
	return {
		seam,
		fixture,
		consumer,
		observed: {
			arm: options.arm,
			cardsPublished: newCards,
			approvals: newApprovals.length,
			approvalReason: newApprovals[0]?.reason ?? "",
			approved: newApprovals[0]?.approved === true,
			admissions: fixture.admissions.length,
			prepareCalls: fixture.counters.prepareCalls,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			mandatorySeatbeltExecution: ctx?.mandatorySeatbeltExecution === true,
			deliveredStdout: resultText.includes("ALM01C1-RECEIVED"),
			modelRequests: consumer.requests,
			learnRecords: seam.registry.all().length,
			decisionKind: lastDecision?.kind,
			decisionSource: lastDecision?.source,
			newDecisionCount: seam.decisions.length - decisionsBefore,
		},
	}
}

describe("W4 — frozen paired receiving panel (P01 primary metric)", () => {
	it("P01.enforce: task-ALL publishes a REAL card; simulated operator approval leads to ONE start", async () => {
		const { observed } = await runPanelArm({ arm: "enforce", toolCallId: "tc_w4_p01_enforce" })
		expect(observed.cardsPublished).toBe(1)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.deliveredStdout).toBe(true)
	})

	it("P01.learn: the SAME objective is Learn-admitted with NO card, mandatory containment, ONE start", async () => {
		const { observed } = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_p01_learn" })
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(1)
		expect(observed.mandatorySeatbeltExecution).toBe(true)
		expect(observed.prepareCalls).toBe(1)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.deliveredStdout).toBe(true)
		expect(observed.learnRecords).toBe(1)
	})

	it("P01.primary metric: pending approval cards are reduced 1 → 0 on the comparable completed objective", async () => {
		const enforce = await runPanelArm({ arm: "enforce", toolCallId: "tc_w4_p01_metric_enforce" })
		const learn = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_p01_metric_learn" })
		// Comparable completion on both arms.
		expect(enforce.observed.fixtureStarts).toBe(1)
		expect(learn.observed.fixtureStarts).toBe(1)
		expect(enforce.observed.deliveredStdout).toBe(true)
		expect(learn.observed.deliveredStdout).toBe(true)
		const delta = enforce.observed.cardsPublished - learn.observed.cardsPublished
		expect(delta).toBe(1)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-p01]", JSON.stringify({ enforce: enforce.observed, learn: learn.observed, cardDelta: delta }))
	})
})

describe("W4 — P02 opaque composition class (reformulation vs Learn)", () => {
	it("P02.enforce: opaque composition ASK is diverted by the incumbent composition reformulation (no card, no start)", async () => {
		const { observed } = await runPanelArm({
			arm: "enforce",
			toolCallId: "tc_w4_p02_enforce",
			command: opaqueCommand(),
		})
		expect(observed.decisionKind).toBe("ask")
		expect(observed.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.approved).toBe(false)
		expect(observed.approvalReason.length).toBeGreaterThan(0)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-p02-enforce]", JSON.stringify(observed))
	})

	it("P02.learn: the same opaque ASK is Learn-admitted with NO card, mandatory containment, ONE start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_p02_learn",
			command: opaqueCommand(),
		})
		expect(observed.decisionKind).toBe("ask")
		expect(observed.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(1)
		expect(observed.mandatorySeatbeltExecution).toBe(true)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.deliveredStdout).toBe(true)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-p02-learn]", JSON.stringify(observed))
	})
})

describe("W4 — P03 neutral ordinary ALLOW on both arms", () => {
	it("P03.enforce: determinate ALLOW under task-ALL reaches the receiving route once", async () => {
		const { observed } = await runPanelArm({ arm: "enforce", toolCallId: "tc_w4_p03_enforce", command: "pwd" })
		expect(observed.decisionKind).toBe("allow")
		expect(observed.decisionSource).toBe("host_mode_all_seatbelt_required")
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(1)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.learnRecords).toBe(0)
	})

	it("P03.learn: the same determinate ALLOW is unchanged under Learn (no extra execution)", async () => {
		const { observed } = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_p03_learn", command: "pwd" })
		expect(observed.decisionKind).toBe("allow")
		expect(observed.decisionSource).toBe("host_mode_all_seatbelt_required")
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(1)
		expect(observed.fixtureStarts).toBe(1)
		expect(observed.learnRecords).toBe(0)
		expect(observed.mandatorySeatbeltExecution).toBe(true)
	})
})

describe("W4 — P04 repeated eligible objectives with ONE explicit setup consent", () => {
	it("P04.repeat: two distinct occurrences are admitted under one bound consent; setup reported separately", async () => {
		// ONE explicit operator Learn selection (setup = 1): override + bound envelope.
		const seam = buildPanelSeam({ arm: "learn" })
		const fixture = makeFixture()
		const setupSelections = 1
		const first = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_p04_1", seam, fixture })
		const second = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_p04_2", seam, fixture })
		expect(first.observed.cardsPublished).toBe(0)
		expect(second.observed.cardsPublished).toBe(0)
		expect(first.observed.fixtureStarts).toBe(1)
		expect(second.observed.fixtureStarts).toBe(2)
		expect(first.observed.admissions).toBe(1)
		expect(second.observed.admissions).toBe(2)
		const records = seam.registry.all()
		expect(records).toHaveLength(2)
		expect(new Set(records.map((r) => r.occurrenceId)).size).toBe(2)
		// net task-level confirmations = setup selections + cards = 1 + 0
		const netConfirmations = setupSelections + seam.cards.length
		expect(netConfirmations).toBe(1)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w4-p04]",
			JSON.stringify({ setupSelections, netConfirmations, occurrences: records.length, cards: seam.cards.length }),
		)
	})
})

describe("W4 — N01 explicit DENY and R5 hard floor are never Learn-admitted", () => {
	it("N01.deny.learn: explicit hard DENY returns with NO card and NO start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n01_deny",
			denyPattern: /^echo ALM01C1 RECEIVED$/u,
		})
		expect(observed.decisionKind).toBe("deny")
		expect(observed.decisionSource).toBe("host_hard_deny")
		expect(observed.cardsPublished).toBe(0)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})

	it("N01.r5.envelope: R5 under the mandatory Seatbelt envelope is the INCUMBENT seatbelt-honored ALLOW — NOT a Learn admission", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n01_r5_envelope",
			command: 'rm -rf "$HOME"',
		})
		// incumbent SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01: with the mandatory
		// obligation honored the gate is the kernel, so the incumbent ALLOW is
		// preserved. It is NOT a Learn admission (no Learn record, no Learn card).
		expect(observed.decisionKind).toBe("allow")
		expect(observed.decisionSource).toBe("host_mode_all_seatbelt_required")
		expect(observed.mandatorySeatbeltExecution).toBe(true)
		expect(observed.learnRecords).toBe(0)
		expect(observed.cardsPublished).toBe(0)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-n01-r5-envelope]", JSON.stringify(observed))
	})

	it("N01.r5.no-envelope: R5 without the envelope stays a protected ordinary ASK (card declined, NO start)", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n01_r5_noenv",
			command: 'rm -rf "$HOME"',
			envelope: false,
			cardPolicy: "decline",
		})
		expect(observed.decisionKind).toBe("ask")
		expect(observed.decisionSource).toBe("risk_hard_floor")
		expect(observed.cardsPublished).toBe(1)
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-n01-r5-noenv]", JSON.stringify(observed))
	})
})

describe("W4 — N02 missing/mixed independent authority never promotes", () => {
	it("N02.unbound: Learn without a bound envelope → ordinary card, NO start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n02_unbound",
			bindEnvelope: false,
			cardPolicy: "decline",
		})
		expect(observed.cardsPublished).toBe(1)
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})

	it("N02.independent: unbound path authority (path-authority-unbound class) stays protected under Learn", async () => {
		const ind = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n02_independent",
			command: `cd ${FIXTURE} && cat /etc/hosts 2>&1 | head -3; echo done`,
			pathAuthorityUnavailable: true,
			cardPolicy: "decline",
		})
		const { observed } = ind
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w4-n02-independent]", JSON.stringify({ observed, decisions: ind.seam.decisions }))
		expect(observed.decisionKind).toBe("ask")
		expect(observed.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		// The refusal classification includes an INDEPENDENTLY ESTABLISHED
		// class (unbound path authority), so Learn MUST NOT admit.
		expect(ind.seam.decisions[0]?.refusalClasses ?? []).toContain("path-authority-unbound")
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})
})

describe("W4 — N05 capability change, N06 backend absent, N07 reservation refusal, N08 positive control", () => {
	it("N05.capability: an effective-envelope change (network allowed) differs from the bound digest → NO Learn start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n05_capability",
			networkOverride: "allow",
			cardPolicy: "decline",
		})
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.prepareCalls).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})

	it("N06.backend: required backend unavailable → NO Learn admission, NO prepare, NO start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n06_backend",
			backendAvailable: false,
			cardPolicy: "decline",
		})
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.prepareCalls).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})

	it("N07.reserve: a refused occurrence reservation yields NO suppression (ordinary card, NO start)", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n07_reserve",
			registryCapacity: 0,
			cardPolicy: "decline",
		})
		expect(observed.cardsPublished).toBe(1)
		expect(observed.approved).toBe(false)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
		expect(observed.learnRecords).toBe(0)
	})

	it("N08.control: matched positive control admits, and the SAME TEXT as a NEW occurrence admits again", async () => {
		const seam = buildPanelSeam({ arm: "learn" })
		const fixture = makeFixture()
		const first = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_n08_a", seam, fixture })
		const second = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_n08_b", seam, fixture })
		expect(first.observed.admissions).toBe(1)
		expect(first.observed.mandatorySeatbeltExecution).toBe(true)
		expect(second.observed.admissions).toBe(2)
		expect(second.observed.fixtureStarts).toBe(2)
		const records = seam.registry.all()
		expect(records).toHaveLength(2)
		expect(records[0]?.subjectDigest).toBe(records[1]?.subjectDigest)
		expect(records[0]?.occurrenceId).not.toBe(records[1]?.occurrenceId)
	})
})

describe("W4 — N03 occurrence substitution and N04 revocation across await", () => {
	it("N03.substitution: a re-used occurrence identity is NOT admitted a second time", async () => {
		const seam = buildPanelSeam({ arm: "learn" })
		const fixture = makeFixture()
		const first = await runPanelArm({ arm: "learn", toolCallId: "tc_w4_n03_dup", seam, fixture })
		expect(first.observed.fixtureStarts).toBe(1)
		const second = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n03_dup",
			seam,
			fixture,
			cardPolicy: "decline",
		})
		expect(seam.registry.all()).toHaveLength(1)
		expect(second.observed.fixtureStarts).toBe(1)
		expect(second.observed.admissions).toBe(1)
		expect(second.observed.cardsPublished).toBe(1)
	})

	it("N04.revoke: consent revoked AFTER admission but BEFORE execution → NO start", async () => {
		const { observed } = await runPanelArm({
			arm: "learn",
			toolCallId: "tc_w4_n04_revoke",
			revokeAfterAdmission: true,
		})
		expect(observed.approved).toBe(true)
		expect(observed.admissions).toBe(0)
		expect(observed.fixtureStarts).toBe(0)
	})
})
