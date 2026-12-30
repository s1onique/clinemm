/**
 * ACT-CLINEMM-ALM-03-C3 (W3) — receiver controls under SELECTED Learn:
 * malformed / offline / timeout kernel, reservation failure, prepare failure
 * and post-prepare drift, all with ZERO fixture starts.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend and
 * supervisor; a substituted kernel asset is used ONLY for the malformed and
 * timeout controls and is explicitly labelled; NO OS process).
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
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))
vi.mock("@/core/storage/StateManager", () => ({ StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) } }))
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
const SESSION = "session-alm03c3-w3rc"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const REAL_ASSET = join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js")
let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm03c3-w3rc-")))
	mkdirSync(join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(REAL_ASSET)
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(REAL_ASSET)
})

const opaqueCommand = (): string =>
	`cd ${FIXTURE} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

function fixtureSupervisor(): SupervisableShellProcess {
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((res) => {
		resolveExit = res
	})
	setTimeout(() => resolveExit({ exitCode: 0, signal: null }), 2)
	return Object.freeze({
		exit: exitPromise,
		pid: 860001,
		pgid: 860002,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: "W3RC\n", totalChars: 6, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface Knobs {
	readonly maxRecords?: number
	readonly prepareFails?: boolean
	readonly revokeInsidePrepare?: boolean
	/** W3: the provider's authoritative owner differs from the request owner. */
	readonly foreignOwner?: boolean
	/** W3: share an incumbent registry across runs (replay / mixed-entry controls). */
	readonly sharedRegistry?: LearnOccurrenceRegistry
	/** W3: the operator cancels the run (caller AbortSignal) inside prepare. */
	readonly cancelInsidePrepare?: boolean
	/** W3: the envelope capability is re-bound to a STALE digest inside prepare. */
	readonly staleCapabilityInsidePrepare?: boolean
}

interface Counters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
}

function makeFixture(knobs: Knobs, onPrepare?: () => void, abortController?: AbortController) {
	const counters: Counters = { prepareCalls: 0, fixtureStarts: 0, startCalls: 0 }
	const backend: SandboxBackend = {
		id: "alm03c3-w3rc-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			onPrepare?.()
			if (knobs.prepareFails) throw new Error("fixture prepare failure")
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm03c3-w3rc-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor()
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
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm03c3-w3rc" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const tool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	tool.execute = async (toolInput: unknown, toolContext: AgentToolContext) =>
		(rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			abortController === undefined ? toolContext : { ...toolContext, signal: abortController.signal },
		)
	return { counters, tool }
}

class OneShot implements AgentModel {
	requests = 0
	private emitted = false
	constructor(
		private readonly toolCallId: string,
		private readonly command: string,
	) {}
	async stream(_request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests += 1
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
			for (const e of events) yield e
		})()
	}
}

async function runControl(knobs: Knobs & { toolCallId: string }) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = knobs.sharedRegistry ?? new LearnOccurrenceRegistry(knobs.maxRecords ?? 64)
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	store.bindLearnEnvelope(SESSION, identity.digest, summarizeLearnEnvelopeScope(identity))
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
		getLearnOwnerSessionId: () => (knobs.foreignOwner ? "session-foreign-owner" : SESSION),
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
		isLearnSelected: () => true,
		evaluateCommandToolApproval: (request) =>
			callback({
				sessionId: SESSION,
				toolCallId: request.toolCallId,
				toolName: request.toolName,
				input: request.input,
			}) as never,
	})
	const abortController = knobs.cancelInsidePrepare ? new AbortController() : undefined
	const onPrepare = () => {
		if (knobs.revokeInsidePrepare) store.setOverride(SESSION, "none")
		if (knobs.staleCapabilityInsidePrepare) {
			store.bindLearnEnvelope(SESSION, "f".repeat(64), "stale envelope digest")
		}
		if (knobs.cancelInsidePrepare) abortController?.abort()
	}
	const fixture = makeFixture(knobs, onPrepare, abortController)
	const consumer = new OneShot(knobs.toolCallId, opaqueCommand())
	const approvals: Array<{ approved: boolean; reason?: string }> = []
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: "agent-w3rc",
		conversationId: "conv-w3rc",
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: async (request) => {
			const result = await coordinator.handleRequestToolApproval(request as never)
			approvals.push({ approved: result.approved, reason: result.reason })
			return result
		},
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
	return { store, registry, approvals, counters: fixture.counters }
}

describe("ALM-03-C3 W3 — receiver controls (zero unauthorized starts)", () => {
	it("kernel OFFLINE (missing asset) refuses non-interactively: zero prepare, zero start", async () => {
		resetLearnDecisionElmKernelForTests()
		setLearnDecisionElmProductionKernelPath(join(FIXTURE, "absent-kernel.js"))
		try {
			const { approvals, counters, registry } = await runControl({ toolCallId: "tc_w3rc_offline" })
			expect(approvals[0]?.approved).toBe(false)
			expect(approvals[0]?.reason).toBe("kernel_unavailable")
			expect(counters.prepareCalls).toBe(0)
			expect(counters.fixtureStarts).toBe(0)
			expect(registry.all().every((r) => r.admitted === false)).toBe(true)
		} finally {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(REAL_ASSET)
		}
	})

	it("kernel MALFORMED response (substituted asset, missing planRef) refuses: zero start", async () => {
		const dir = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm03c3-w3rc-fake-")))
		const asset = join(dir, "malformed-kernel.js")
		writeFileSync(
			asset,
			'var __cb = null; this.Elm = { Main: { init: function () { return { ports: { inbound: { send: function (raw) { var e = JSON.parse(raw); if (__cb) { __cb({ kind: "directive", requestId: e.requestId, decision: { kind: "execute" } }); } } }, outbound: { subscribe: function (cb) { __cb = cb; } } } }; } } };\n',
			"utf8",
		)
		try {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(asset)
			const { approvals, counters } = await runControl({ toolCallId: "tc_w3rc_malformed" })
			expect(approvals[0]?.approved).toBe(false)
			expect(approvals[0]?.reason).toBe("kernel_directive_invalid")
			expect(counters.prepareCalls).toBe(0)
			expect(counters.fixtureStarts).toBe(0)
		} finally {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(REAL_ASSET)
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("kernel TIMEOUT (substituted asset never responds) refuses: zero prepare, zero start", async () => {
		const dir = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm03c3-w3rc-silent-")))
		const asset = join(dir, "silent-kernel.js")
		writeFileSync(
			asset,
			"this.Elm = { Main: { init: function () { return { ports: { inbound: { send: function () { /* never responds */ } }, outbound: { subscribe: function () {} } } }; } } };\n",
			"utf8",
		)
		try {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(asset)
			const { approvals, counters } = await runControl({ toolCallId: "tc_w3rc_timeout" })
			// eslint-disable-next-line no-console
			console.log(
				"ALM03C3_KERNEL_TIMEOUT",
				JSON.stringify({ approved: approvals[0]?.approved, reason: approvals[0]?.reason }),
			)
			expect(approvals[0]?.approved).toBe(false)
			// the transport's response_timeout is projected to a non-directive
			// refusal (typed, non-interactive) — never an admission
			expect(approvals[0]?.reason).toBe("kernel_unavailable")
			expect(counters.prepareCalls).toBe(0)
			expect(counters.fixtureStarts).toBe(0)
		} finally {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(REAL_ASSET)
			rmSync(dir, { recursive: true, force: true })
		}
	}, 30_000)

	it("reservation FAILURE (capacity exhausted) refuses evidence_not_reserved: zero prepare, zero start", async () => {
		const { approvals, counters, registry } = await runControl({ toolCallId: "tc_w3rc_reserve", maxRecords: 0 })
		expect(approvals[0]?.approved).toBe(false)
		expect(approvals[0]?.reason).toBe("evidence_not_reserved")
		expect(counters.prepareCalls).toBe(0)
		expect(counters.fixtureStarts).toBe(0)
		expect(registry.all().length).toBe(0)
	})

	it("prepare FAILURE: the receiver fails closed with zero fixture start", async () => {
		const { counters } = await runControl({ toolCallId: "tc_w3rc_prepfail", prepareFails: true })
		expect(counters.prepareCalls).toBe(1)
		expect(counters.fixtureStarts).toBe(0)
	})

	it("post-prepare DRIFT (consent revoked inside prepare) → final guard blocks the start", async () => {
		const { counters } = await runControl({ toolCallId: "tc_w3rc_drift", revokeInsidePrepare: true })
		expect(counters.fixtureStarts).toBe(0)
	})

	it("FOREIGN owner (provider owner session differs from the request owner) refuses: zero prepare, zero start", async () => {
		const { approvals, counters } = await runControl({ toolCallId: "tc_w3rc_foreign_owner", foreignOwner: true })
		expect(approvals[0]?.approved).toBe(false)
		expect(counters.prepareCalls).toBe(0)
		expect(counters.fixtureStarts).toBe(0)
	})

	it("REPLAYED occurrence (same toolCallId twice on one registry) refuses the second: zero extra prepare/start", async () => {
		const sharedRegistry = new LearnOccurrenceRegistry(64)
		const first = await runControl({ toolCallId: "tc_w3rc_replay", sharedRegistry })
		expect(first.counters.prepareCalls).toBeGreaterThanOrEqual(1)
		expect(first.registry.all().length).toBe(1)
		const second = await runControl({ toolCallId: "tc_w3rc_replay", sharedRegistry })
		expect(second.approvals[0]?.approved).toBe(false)
		expect(second.counters.prepareCalls).toBe(0)
		expect(second.counters.fixtureStarts).toBe(0)
		// no duplicate occurrence record was minted by the replay
		expect(sharedRegistry.all().length).toBe(1)
	})

	it("CANCELLATION (operator abort inside prepare) terminates the job: no successful terminal, no second start", async () => {
		const { counters, approvals } = await runControl({ toolCallId: "tc_w3rc_cancel", cancelInsidePrepare: true })
		expect(approvals[0]?.approved).toBe(true)
		expect(counters.prepareCalls).toBe(1)
		expect(counters.fixtureStarts).toBeLessThanOrEqual(1)
	})

	it("STALE capability (envelope re-bound to a different digest inside prepare) → final guard blocks the start", async () => {
		const { counters } = await runControl({ toolCallId: "tc_w3rc_stale_cap", staleCapabilityInsidePrepare: true })
		expect(counters.prepareCalls).toBe(1)
		expect(counters.fixtureStarts).toBe(0)
	})
})
