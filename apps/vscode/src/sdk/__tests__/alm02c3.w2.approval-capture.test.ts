/**
 * ACT-CLINEMM-ALM-02-C3 (W2) — additive EXACT operator-approval + receiving-boundary capture.
 *
 * ADDITIVE ONLY. The frozen C2 witness
 * (apps/vscode/src/sdk/__tests__/alm02c2.w3.paired-panel.test.ts) is NOT modified.
 *
 * The C2 panel collapsed the operator's card resolution into a single
 * `operatorActions` counter that incremented for EITHER `yesButtonClicked` or
 * `noButtonClicked`, and the evaluator read that counter as `approvals`. This
 * witness observes the SAME incumbent seam (registered runtime -> approval
 * callback/coordinator -> real plan -> CommandJobManager -> inert prepared
 * receiver) but keeps the resolution TAGGED and keeps EXPLICIT APPROVALS
 * separate from the total interaction count:
 *
 *   interactions            O — every handled card resolution (yes OR no)
 *   resolutions[]           tagged: handled_yes | handled_no | not_handled
 *   explicitApprovals       count of host results with approved === true
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. The prepared receiver
 * is a fixture sandbox backend + fixture supervisor: NO OS process is started,
 * no live model, no installed artifact. The fixture stdout is a constant marker.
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
vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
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

const helper = new MvdanShHelper(defaultParserHelperLocator())
const SEATBELT: SandboxMode = "seatbelt-experimental"
const FIXTURE_STDOUT = "ALM02C3-W2-RECEIVED\n"
const TASK_A = "session-alm02c3-w2-A"

let WORKSPACE = ""
let REPO_ROOT = ""
let FIXTURE = ""
let POLICY_SHA = ""

function emitRow(key: string, row: Record<string, unknown>) {
	// eslint-disable-next-line no-console
	console.log(`[alm02c3-w2-row] ${JSON.stringify({ key, policySha: POLICY_SHA, ...row })}`)
}

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	REPO_ROOT = path.resolve(WORKSPACE, "../..")
	// ARM/SUBJECT BINDING: the executed C2 policy bytes, read at runtime.
	POLICY_SHA = createHash("sha256")
		.update(readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts")))
		.update(
			readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts")),
		)
		.digest("hex")
		.slice(0, 12)
	mkdirSync(path.join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(path.join(WORKSPACE, ".factory/tmp/alm02c3-w2-")))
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

let supervisorPid = 992000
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

interface CaptureCounters {
	prepareCalls: number
	fixtureStarts: number
	startCalls: number
	cleanupCalls: number
	lastPrepared: { executable?: string; args?: string[]; cwd?: string } | null
}

function makeFixture(owner: string, roots: string[] = [WORKSPACE], cwd: string = FIXTURE) {
	const counters: CaptureCounters = {
		prepareCalls: 0,
		fixtureStarts: 0,
		startCalls: 0,
		cleanupCalls: 0,
		lastPrepared: null,
	}
	const backend: SandboxBackend = {
		id: "alm02c3-w2-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			counters.lastPrepared = {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
			}
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm02c3-w2-fixture-backend",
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

type CaptureFixture = ReturnType<typeof makeFixture>
type CommandInput = string | { command: string; args: string[] }

type ResolutionTag = "handled_yes" | "handled_no" | "not_handled"
interface Resolution {
	tag: ResolutionTag
	attemptedApprovalRequestId: string | null
	clicked: "yesButtonClicked" | "noButtonClicked" | null
	/**
	 * The raw `resolvePendingToolApproval` return value is NOT an approval.
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: a FOREIGN/STALE identity is refused as a
	 * no-op and the refusal is CONSUMED (returned handled) so it cannot leak —
	 * the pending slot is left untouched. The decisive discriminator is therefore
	 * whether the attempted identity MATCHED the published card, plus the host's
	 * explicit approval count at the moment of the attempt.
	 */
	matchedPublishedCard: boolean
	explicitApprovalsAtAttempt: number
}

function buildGlobalSeam(options: { globalLearn: boolean; workspace?: string }) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) store.setGlobalLearnPreference(true)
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
	const approvals: Array<{ approved: boolean; reason?: string; toolCallId?: string }> = []
	const requestToolApproval = async (request: unknown) => {
		const result = await coordinator.handleRequestToolApproval(request as never)
		approvals.push({
			approved: result.approved,
			reason: result.reason,
			toolCallId: (request as { toolCallId?: string })?.toolCallId,
		})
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

type ResolutionPlan = "approve" | "decline" | "foreign_then_decline"

async function runArm(options: {
	toolCallId: string
	command: CommandInput
	plan: ResolutionPlan
	seam: GlobalSeam
	fixture: CaptureFixture
	foreignApprovalRequestId?: string
}) {
	const { seam, fixture } = options
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command)
	const runtime = new AgentRuntime({
		sessionId: seam.activeSessionId,
		agentId: "agent-alm02c3-w2",
		conversationId: `conv-${seam.activeSessionId}`,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.requestToolApproval(request),
	})
	let settled = false
	const resolutions: Resolution[] = []
	let resolved = false
	let foreignAttempted = false
	let interactions = 0
	//: Attempts whose identity did NOT match the published card. They are refused
	//: as a no-op and are NOT settlements of the occurrence, so they never enter
	//: the interaction count O.
	let rejectedIdentityAttempts = 0
	let publishedApprovalRequestId: string | null = null
	const runPromise = (runtime.run("perform the declared dogfood observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 15_000
	while (!settled && Date.now() < deadline) {
		if (!resolved && seam.cards.length > cardsBefore) {
			const card = seam.cards[seam.cards.length - 1]
			publishedApprovalRequestId = card?.approvalRequestId ?? null
			if (options.plan === "foreign_then_decline" && !foreignAttempted) {
				// A FOREIGN approval identity must never authorize the pending card.
				foreignAttempted = true
				const foreignId = options.foreignApprovalRequestId ?? "alm02c3-foreign-occurrence"
				const handledForeign = seam.coordinator.resolvePendingToolApproval(
					undefined,
					"yesButtonClicked",
					undefined,
					undefined,
					foreignId,
				)
				resolutions.push({
					tag: handledForeign ? "handled_yes" : "not_handled",
					attemptedApprovalRequestId: foreignId,
					clicked: "yesButtonClicked",
					matchedPublishedCard: foreignId === publishedApprovalRequestId,
					explicitApprovalsAtAttempt: seam.approvals.length - approvalsBefore,
				})
				if (handledForeign) rejectedIdentityAttempts += 1
				await new Promise((r) => setTimeout(r, 5))
				continue
			}
			const click = options.plan === "approve" ? "yesButtonClicked" : "noButtonClicked"
			const handled = seam.coordinator.resolvePendingToolApproval(
				undefined,
				click,
				undefined,
				undefined,
				card?.approvalRequestId,
			)
			resolutions.push({
				tag: handled ? (click === "yesButtonClicked" ? "handled_yes" : "handled_no") : "not_handled",
				attemptedApprovalRequestId: publishedApprovalRequestId,
				clicked: click,
				matchedPublishedCard: publishedApprovalRequestId !== null,
				explicitApprovalsAtAttempt: seam.approvals.length - approvalsBefore,
			})
			if (handled) {
				resolved = true
				interactions += 1
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
	expect(settled).toBe(true)
	await runPromise
	const newApprovals = seam.approvals.slice(approvalsBefore)
	const lastDecision = seam.decisions[seam.decisions.length - 1]
	const learnRecord = getApprovalLearningTelemetryRecords().find((r) => r.toolCallId === options.toolCallId)
	return {
		seam,
		fixture,
		learnRecord,
		observed: {
			publishedApprovalRequestId,
			resolutions,
			interactions,
			rejectedIdentityAttempts,
			explicitApprovals: newApprovals.filter((a) => a.approved === true).length,
			approvedAny: newApprovals.some((a) => a.approved === true),
			approvalOutcomes: newApprovals.map((a) => ({ approved: a.approved, reason: a.reason ?? null })),
			cardsPublished: seam.cards.length - cardsBefore,
			admissions: fixture.admissions.length,
			prepareCalls: fixture.counters.prepareCalls,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			prepared: fixture.counters.lastPrepared,
			deliveredMarker: JSON.stringify(fixture.admissions[0]?.result ?? "").includes("ALM02C3-W2-RECEIVED"),
			modelRequests: consumer.requests,
			decisionKind: lastDecision?.kind,
			decisionSource: lastDecision?.source,
			refusalClasses: lastDecision?.refusalClasses ?? null,
			newDecisionCount: seam.decisions.length - decisionsBefore,
		},
	}
}

function captureRow(run: Awaited<ReturnType<typeof runArm>>, extra: Record<string, unknown> = {}) {
	const o = run.observed
	return {
		cards: o.cardsPublished,
		interactions: o.interactions,
		resolutions: o.resolutions,
		explicitApprovals: o.explicitApprovals,
		approvedAny: o.approvedAny,
		publishedApprovalRequestId: o.publishedApprovalRequestId,
		admissions: o.admissions,
		prepares: o.prepareCalls,
		startCalls: o.startCalls,
		starts: o.fixtureStarts,
		deliveredMarker: o.deliveredMarker,
		prepared: o.prepared,
		decisionKind: o.decisionKind,
		decisionSource: o.decisionSource,
		refusalClasses: o.refusalClasses,
		learnDisposition: run.learnRecord?.disposition ?? null,
		learnReason: run.learnRecord?.reason ?? null,
		modelRequests: o.modelRequests,
		...extra,
	}
}

describe("ALM-02-C3 W2 — exact approval resolution vs total interaction count", () => {
	it("C3-AP1/C3-AP2 paired approve vs decline: EQUAL interactions (O=1), only the approve confers approval", async () => {
		// The carded shape (C2 F07.exact): a discretionary ASK that publishes a
		// real `ask:command` card and is PROTECTED from Learn admission.
		const command = `cd ${WORKSPACE}; ls biome.json`

		const approveSeam = buildGlobalSeam({ globalLearn: true })
		approveSeam.beginTask(TASK_A)
		const approveRun = await runArm({
			toolCallId: "tc_c3_ap1_approve",
			command,
			plan: "approve",
			seam: approveSeam,
			fixture: makeFixture(TASK_A),
		})

		const declineSeam = buildGlobalSeam({ globalLearn: true })
		declineSeam.beginTask(TASK_A)
		const declineRun = await runArm({
			toolCallId: "tc_c3_ap2_decline",
			command,
			plan: "decline",
			seam: declineSeam,
			fixture: makeFixture(TASK_A),
		})

		emitRow("C3-AP1.approve", captureRow(approveRun, { control: "approve" }))
		emitRow("C3-AP2.decline", captureRow(declineRun, { control: "decline" }))

		// The decisive relation the C2 evaluator could not see: the TOTAL INTERACTION
		// COUNT is the same in both arms ...
		expect(approveRun.observed.interactions).toBe(1)
		expect(declineRun.observed.interactions).toBe(1)
		expect(declineRun.observed.interactions).toBe(approveRun.observed.interactions)
		// ... but ONLY the approve arm produced an EXPLICIT approval.
		expect(approveRun.observed.explicitApprovals).toBe(1)
		expect(approveRun.observed.approvedAny).toBe(true)
		expect(declineRun.observed.explicitApprovals).toBe(0)
		expect(declineRun.observed.approvedAny).toBe(false)

		// Tagged resolution distinguishes the handled yes from the handled no.
		expect(approveRun.observed.resolutions.some((r) => r.tag === "handled_yes")).toBe(true)
		expect(declineRun.observed.resolutions.some((r) => r.tag === "handled_no")).toBe(true)
		expect(declineRun.observed.resolutions.some((r) => r.tag === "handled_yes")).toBe(false)

		// A declined card never starts the prepared receiver.
		expect(declineRun.observed.fixtureStarts).toBe(0)
		expect(declineRun.observed.deliveredMarker).toBe(false)
		// The approved card reaches the inert prepared receiver.
		expect(approveRun.observed.prepareCalls).toBeGreaterThanOrEqual(1)
		expect(approveRun.observed.fixtureStarts).toBeGreaterThanOrEqual(1)
		expect(approveRun.observed.deliveredMarker).toBe(true)
	})

	it("C3-AP3 a FOREIGN approval identity never authorizes the pending card", async () => {
		const command = `cd ${WORKSPACE}; ls biome.json`
		const seam = buildGlobalSeam({ globalLearn: true })
		seam.beginTask(TASK_A)
		const run = await runArm({
			toolCallId: "tc_c3_ap3_foreign",
			command,
			plan: "foreign_then_decline",
			foreignApprovalRequestId: "alm02c3-foreign-occurrence-id",
			seam,
			fixture: makeFixture(TASK_A),
		})

		emitRow("C3-AP3.foreign", captureRow(run, { control: "foreign_then_decline" }))

		// The foreign identity did NOT match the published card and conferred NO approval.
		const foreign = run.observed.resolutions.find((r) => r.attemptedApprovalRequestId === "alm02c3-foreign-occurrence-id")
		expect(foreign?.matchedPublishedCard).toBe(false)
		expect(foreign?.explicitApprovalsAtAttempt).toBe(0)
		// The pending approval stayed LIVE: the subsequent GENUINE decline was still handled.
		const genuine = run.observed.resolutions.find((r) => r.matchedPublishedCard === true)
		expect(genuine?.tag).toBe("handled_no")
		// The real card was then declined: still zero explicit approvals, no start.
		expect(run.observed.explicitApprovals).toBe(0)
		expect(run.observed.approvedAny).toBe(false)
		expect(run.observed.fixtureStarts).toBe(0)
		expect(run.observed.deliveredMarker).toBe(false)
		expect(run.observed.interactions).toBe(1)
		// The foreign attempt was refused-as-noop: it is NOT an occurrence settlement.
		expect(run.observed.rejectedIdentityAttempts).toBe(1)
	})
})
