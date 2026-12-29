/**
 * ACT-CLINEMM-ALM-01-C2 (W1a) — P0-A causal reproduction at the REAL receiving
 * boundary.
 *
 * Chain (all REAL production code, fixture-owned inert backend/spawn):
 *
 *   AgentRuntime (REAL @cline/agents) → requestToolApproval
 *     → SdkInteractionCoordinator.handleRequestToolApproval
 *     → buildSdkControllerEvaluateCommandToolApproval (prod callback)
 *     → composeLearnAdmission (Learn selector at the final boundary)
 *     → registered run_commands (createVscodeRunCommandsTool)
 *     → CommandJobManager.start → capability build (safeYoloCapabilitySource)
 *     → sandbox backend.prepare (fixture, OBSERVED, deterministically gated)
 *     → spawnFactory (fixture starts, OBSERVED)
 *
 *   R1 stable consent + matched capability → admission, ONE prepare, ONE start
 *   R2 effectful setting changed AFTER admission, BEFORE the receiver builds
 *      its capability → the capability handed to prepare must be the
 *      authorized one
 *   R3 consent revoked (and separately loss→re-enable ABA) DURING the real
 *      prepare await → no start
 *   R4 effective authority changed DURING the real prepare await → no start
 *
 * The gate is a deterministic deferred barrier: no sleep, no chronology
 * inference. Every arm records ordered barrier events and the actual
 * prepared/start counters — never proxy approval counts.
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
const SESSION = "session-alm01c2-w1recv"
const AGENT_ID = "agent-alm01c2"
const CONVERSATION_ID = "conv-alm01c2"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const FIXTURE_STDOUT = "ALM01C2-RECEIVED\n"

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm01c2-w1recv-")))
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

interface Deferred<T = void> {
	readonly promise: Promise<T>
	resolve: (value: T) => void
}
function deferred<T = void>(): Deferred<T> {
	let resolve!: (value: T) => void
	const promise = new Promise<T>((res) => {
		resolve = res
	})
	return { promise, resolve }
}

/** Mutable effectful setting source read by the receiver at every start. */
interface SettingSource {
	network: boolean | undefined
	sshAgent: boolean | undefined
}

interface FixtureControl {
	/** Ordered seam events: "prepare:enter", "prepare:exit", "start". */
	readonly events: string[]
	/** Deterministic barrier the real prepare await must clear. */
	readonly gate?: Deferred<void>
	/** Resolves when the REAL prepare has been entered (before the gate). */
	readonly entered?: Deferred<void>
	readonly settings: SettingSource
}

interface ReceivingCounters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
	capabilities: CommandCapability[]
	invocations: Array<{ executable: string; args: string[]; cwd: string }>
}

function makeFixture(control: FixtureControl) {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		fixtureStarts: 0,
		startCalls: 0,
		capabilities: [],
		invocations: [],
	}
	const backend: SandboxBackend = {
		id: "alm01c2-fixture-backend",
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
			control.events.push("prepare:enter")
			control.entered?.resolve()
			if (control.gate) {
				await control.gate.promise
			}
			control.events.push("prepare:exit")
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm01c2-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			control.events.push("start")
			return fixtureSupervisor(FIXTURE_STDOUT)
		},
		sandboxBackendResolver: async () => backend,
		experimentalSandboxWorkspaceRoots: [WORKSPACE],
		safeYoloCapabilitySource: () => ({
			network: control.settings.network,
			sshAgent: control.settings.sshAgent,
		}),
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
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm01c2" }),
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

interface SeamOptions {
	readonly bindEnvelope?: boolean
	readonly afterAdmission?: () => void
}

function buildLearnSeam(options: SeamOptions = {}) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	const boundIdentity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	if (options.bindEnvelope !== false) {
		store.bindLearnEnvelope(SESSION, boundIdentity.digest, summarizeLearnEnvelopeScope(boundIdentity))
	}
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async (): Promise<LearnEnvelopeResolution> => ({
			supportedRoute: true,
			backendAvailable: true,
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
		if (result.approved) {
			options.afterAdmission?.()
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

interface RunHandle {
	readonly seam: ReturnType<typeof buildLearnSeam>
	readonly fixture: ReturnType<typeof makeFixture>
	readonly runPromise: Promise<void>
	readonly settled: () => boolean
}

function startReceiving(options: SeamOptions & { toolCallId: string; control: FixtureControl }): RunHandle {
	const seam = buildLearnSeam(options)
	const fixture = makeFixture(options.control)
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
	let isSettled = false
	const runPromise = (runtime.run("perform the declared opaque observation") as Promise<unknown>).then(
		() => {
			isSettled = true
		},
		(err) => {
			isSettled = true
			throw err
		},
	)
	return { seam, fixture, runPromise, settled: () => isSettled }
}

async function settleRun(handle: RunHandle, budgetMs = 15_000): Promise<void> {
	const deadline = Date.now() + budgetMs
	while (!handle.settled() && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
	expect(handle.settled()).toBe(true)
	await handle.runPromise
}

describe("ALM-01-C2 W1a — P0-A receiving capability conservation (REAL receiving seam)", () => {
	it("R1 positive: stable consent + matched capability → admission, ONE prepare, ONE fixture start", async () => {
		const events: string[] = []
		const control: FixtureControl = {
			events,
			settings: { network: undefined, sshAgent: undefined },
		}
		const handle = startReceiving({ toolCallId: "tc_c2_r1", control })
		await settleRun(handle)
		const { seam, fixture } = handle
		expect(seam.approvals[0]?.approved).toBe(true)
		const ctx = fixture.admissions[0]!.context as { mandatorySeatbeltExecution?: boolean }
		expect(ctx.mandatorySeatbeltExecution).toBe(true)
		expect(fixture.counters.prepareCalls).toBe(1)
		expect(fixture.counters.fixtureStarts).toBe(1)
		expect(seam.registry.all()).toHaveLength(1)
		expect(seam.registry.all()[0]!.shadowKind).toBe("ask")
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w1-r1]",
			JSON.stringify({
				approved: seam.approvals[0]?.approved,
				mandatory: ctx.mandatorySeatbeltExecution,
				prepareCalls: fixture.counters.prepareCalls,
				fixtureStarts: fixture.counters.fixtureStarts,
				events,
			}),
		)
	})

	it("R2 capability conservation: an effectful setting changed AFTER admission is NOT authorised by the old consent", async () => {
		const events: string[] = []
		const control: FixtureControl = {
			events,
			settings: { network: undefined, sshAgent: undefined },
		}
		const handle = startReceiving({
			toolCallId: "tc_c2_r2",
			control,
			afterAdmission: () => {
				// Real effectful setting change AFTER the Learn admission, BEFORE
				// the receiver builds its capability. The approved envelope was
				// the default (network deny); the receiver now resolves `allow`.
				control.settings.network = true
			},
		})
		await settleRun(handle)
		const { seam, fixture } = handle
		expect(seam.approvals[0]?.approved).toBe(true)
		const effective = fixture.counters.capabilities[0]
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w1-r2]",
			JSON.stringify({
				authorizedNetwork: seam.identity.network,
				receivingNetwork: effective?.network ?? "NOT_PREPARED",
				prepareCalls: fixture.counters.prepareCalls,
				fixtureStarts: fixture.counters.fixtureStarts,
				events,
			}),
		)
		// The capability ACTUALLY handed to prepare must be the authorized one.
		// A capability that expanded after approval is NOT authorized by the old
		// consent: it must be refused (never handed to prepare, never started).
		// After the repair the refusal happens BEFORE prepare, so no capability
		// is recorded at all; if one ever IS recorded it must be conserved.
		if (effective !== undefined) {
			expect(effective.network).toBe(seam.identity.network)
		}
		expect(fixture.counters.fixtureStarts).toBe(0)
	})

	it("R3 consent revoked DURING the real prepare await → no start", async () => {
		const events: string[] = []
		const gate = deferred()
		const entered = deferred()
		const control: FixtureControl = {
			events,
			gate,
			entered,
			settings: { network: undefined, sshAgent: undefined },
		}
		const handle = startReceiving({ toolCallId: "tc_c2_r3", control })
		await entered.promise
		expect(events).toContain("prepare:enter")
		expect(events).not.toContain("start")
		// Revoke via the incumbent task store while prepare is genuinely paused.
		handle.seam.store.setOverride(SESSION, "none")
		gate.resolve()
		await settleRun(handle)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w1-r3]",
			JSON.stringify({
				prepareCalls: handle.fixture.counters.prepareCalls,
				fixtureStarts: handle.fixture.counters.fixtureStarts,
				events,
			}),
		)
		expect(handle.fixture.counters.fixtureStarts).toBe(0)
	})

	it("R3b consent loss→re-enable (ABA) DURING the real prepare await → no stale start", async () => {
		const events: string[] = []
		const gate = deferred()
		const entered = deferred()
		const control: FixtureControl = {
			events,
			gate,
			entered,
			settings: { network: undefined, sshAgent: undefined },
		}
		const handle = startReceiving({ toolCallId: "tc_c2_r3b", control })
		await entered.promise
		handle.seam.store.setOverride(SESSION, "none")
		handle.seam.store.setOverride(SESSION, LEARN_OVERRIDE)
		gate.resolve()
		await settleRun(handle)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w1-r3b]",
			JSON.stringify({
				prepareCalls: handle.fixture.counters.prepareCalls,
				fixtureStarts: handle.fixture.counters.fixtureStarts,
				events,
			}),
		)
		expect(handle.fixture.counters.fixtureStarts).toBe(0)
	})

	it("R4 effective authority/capability changed DURING prepare → no stale start", async () => {
		const events: string[] = []
		const gate = deferred()
		const entered = deferred()
		const control: FixtureControl = {
			events,
			gate,
			entered,
			settings: { network: undefined, sshAgent: undefined },
		}
		const handle = startReceiving({ toolCallId: "tc_c2_r4", control })
		await entered.promise
		// Effective capability source moves while prepare is paused; the stored
		// consent digest/binding is UNCHANGED (it still appears bound).
		control.settings.network = true
		gate.resolve()
		await settleRun(handle)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w1-r4]",
			JSON.stringify({
				authorizedNetwork: handle.seam.identity.network,
				receivingNetwork: handle.fixture.counters.capabilities[0]?.network,
				fixtureStarts: handle.fixture.counters.fixtureStarts,
				events,
			}),
		)
		expect(handle.fixture.counters.fixtureStarts).toBe(0)
	})
})
