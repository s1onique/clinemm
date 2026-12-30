/**
 * ACT-CLINEMM-ALM-02-C4 (W1) — additive OBSERVED-TRACE witness.
 *
 * ADDITIVE ONLY. The frozen C2 witness (alm02c2.w3.paired-panel.test.ts) and the
 * frozen C3 witness (alm02c3.w2.approval-capture.test.ts) are NOT modified.
 *
 * Drives the SAME incumbent seam as C2/C3 (registered run_commands -> real policy
 * / approval callback -> interaction coordinator -> real plan ->
 * CommandJobManager.prepare/start/spawnFactory -> inert fixture receiver) and
 * observes, per occurrence:
 *   - occurrence / session / task / invocation identity,
 *   - the ordinary shadow verdict + source + refusal classes and the actual
 *     Learn disposition + reason,
 *   - ACTUAL `LearnOccurrenceRegistry.reserve(...)` attempts through the
 *     provider callback (draft + returned record or undefined), including the
 *     measured event ORDINAL of the attempt,
 *   - card publication + exact approvalRequestId, tagged resolutions kept
 *     separate from the total interaction count O, actual positive approvals,
 *   - prepare attempts / failures / completed prepared invocation subject,
 *   - manager start calls, fixture receiver starts and the delivered marker,
 *   - measured event ordinals for reservation / prepare / start chronology.
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. The prepared receiver
 * is a fixture sandbox backend + fixture supervisor: NO OS process is started,
 * no live model, no installed artifact. The fixture stdout is a constant marker
 * that establishes DELIVERY ONLY, never success of the original shell objective.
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
const FIXTURE_STDOUT = "ALM02C4-W1-RECEIVED\n"
const TASK_A = "session-alm02c4-w1-A"

let WORKSPACE = ""
let REPO_ROOT = ""
let FIXTURE = ""
let POLICY_SHA = ""

// One monotonic ordinal per observed event, so chronology is MEASURED (never
// assumed from the order of the code that reports it).
let SEQ = 0
function nextSeq(): number {
	SEQ += 1
	return SEQ
}

const EMITTED = new Set<string>()
function emitRow(key: string, row: Record<string, unknown>) {
	if (EMITTED.has(key)) throw new Error(`row ${key} emitted twice`)
	EMITTED.add(key)
	// eslint-disable-next-line no-console
	console.log(`[alm02c4-w1-row] ${JSON.stringify({ key, policySha: POLICY_SHA, ...row })}`)
}

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	REPO_ROOT = path.resolve(WORKSPACE, "../..")
	POLICY_SHA = createHash("sha256")
		.update(readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts")))
		.update(
			readFileSync(path.join(REPO_ROOT, "sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts")),
		)
		.digest("hex")
		.slice(0, 12)
	mkdirSync(path.join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(path.join(WORKSPACE, ".factory/tmp/alm02c4-w1-")))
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

let supervisorPid = 993000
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

interface TraceCounters {
	prepareAttempts: number
	prepareFailures: number
	preparedInvocations: Array<{ executable?: string; args?: string[]; cwd?: string }>
	startCalls: number
	fixtureStarts: number
	cleanupCalls: number
	order: {
		prepareSeq: number | null
		startSeq: number | null
		spawnSeq: number | null
		admissionSeq: number | null
	}
}

function makeFixture(
	owner: string,
	roots: string[] = [WORKSPACE],
	cwd: string = FIXTURE,
	options: { prepareFails?: boolean } = {},
) {
	const counters: TraceCounters = {
		prepareAttempts: 0,
		prepareFailures: 0,
		preparedInvocations: [],
		startCalls: 0,
		fixtureStarts: 0,
		cleanupCalls: 0,
		order: { prepareSeq: null, startSeq: null, spawnSeq: null, admissionSeq: null },
	}
	const backend: SandboxBackend = {
		id: "alm02c4-w1-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareAttempts += 1
			if (counters.order.prepareSeq === null) counters.order.prepareSeq = nextSeq()
			if (options.prepareFails === true) {
				counters.prepareFailures += 1
				throw new Error("alm02c4-w1-fixture-prepare-failed")
			}
			counters.preparedInvocations.push({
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
				backendId: "alm02c4-w1-fixture-backend",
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
			if (counters.order.spawnSeq === null) counters.order.spawnSeq = nextSeq()
			return fixtureSupervisor(FIXTURE_STDOUT)
		},
		sandboxBackendResolver: async () => backend,
		experimentalSandboxWorkspaceRoots: roots,
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		if (counters.order.startSeq === null) counters.order.startSeq = nextSeq()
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
		if (counters.order.admissionSeq === null) counters.order.admissionSeq = nextSeq()
		admissions.push({ toolCallId: (toolContext as { toolCallId?: string }).toolCallId, context: toolContext, result })
		return result
	}) as typeof rawTool.execute
	return { manager, counters, tool: countedTool, admissions }
}

type TraceFixture = ReturnType<typeof makeFixture>
type CommandInput = string | { command: string; args: string[] }

type ResolutionTag = "handled_yes" | "handled_no" | "not_handled"
interface Resolution {
	tag: ResolutionTag
	attemptedApprovalRequestId: string | null
	clicked: "yesButtonClicked" | "noButtonClicked" | null
	matchedPublishedCard: boolean
	explicitApprovalsAtAttempt: number
	seq: number
}

interface ReservationObservation {
	seq: number
	sessionId: string
	toolCallId: string
	subjectDigest: string
	disposition: string
	reason: string
	admitted: boolean
	returned: boolean
	occurrenceId: string | null
	sequence: number | null
}

function buildTraceSeam(options: { globalLearn: boolean; workspace?: string; registryMaxRecords?: number }) {
	const store = new SessionAutoApprovalStore()
	if (options.globalLearn) store.setGlobalLearnPreference(true)
	const registry = new LearnOccurrenceRegistry(options.registryMaxRecords ?? 64)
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
	const reservations: ReservationObservation[] = []
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(activeSessionId),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(activeSessionId),
		resolveEffectiveEnvelope: resolveEnvelope,
		reserveOccurrence: (draft) => {
			const seq = nextSeq()
			const record = registry.reserve(draft)
			reservations.push({
				seq,
				sessionId: draft.sessionId,
				toolCallId: draft.toolCallId,
				subjectDigest: draft.subjectDigest,
				disposition: draft.disposition,
				reason: draft.reason,
				admitted: draft.admitted,
				returned: record !== undefined,
				occurrenceId: record?.occurrenceId ?? null,
				sequence: record?.sequence ?? null,
			})
			return record
		},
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
	const cards: Array<{ ts?: number; ask?: string; approvalRequestId?: string; seq: number }> = []
	const rawAppend = messages.appendAndEmit.bind(messages)
	;(messages as unknown as { appendAndEmit: (m: unknown[], e: unknown) => void }).appendAndEmit = (
		appended: unknown[],
		event: unknown,
	) => {
		for (const message of appended) {
			const row = message as { type?: string; ask?: string; approvalRequestId?: string; ts?: number }
			if (row.type === "ask" && row.ask === "command") {
				cards.push({ ts: row.ts, ask: row.ask, approvalRequestId: row.approvalRequestId, seq: nextSeq() })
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
	const stateSnapshot = (sessionId: string) => {
		const token = store.getLearnConsentToken(sessionId)
		const binding = store.getLearnEnvelopeBinding(sessionId)
		return {
			globalLearnPreference: store.isGlobalLearnEnabled(),
			authorityGeneration: store.getAuthorityGeneration(),
			consentTokenGeneration: token?.generation ?? null,
			learnEnvelopeBound: binding !== undefined,
		}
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
		reservations,
		stateSnapshot,
		get activeSessionId() {
			return activeSessionId
		},
	}
}

type TraceSeam = ReturnType<typeof buildTraceSeam>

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
	seam: TraceSeam
	fixture: TraceFixture
	foreignApprovalRequestId?: string
}) {
	const { seam, fixture } = options
	const cardsBefore = seam.cards.length
	const approvalsBefore = seam.approvals.length
	const decisionsBefore = seam.decisions.length
	const reservationsBefore = seam.reservations.length
	const consumer = new OneShotConsumer(options.toolCallId, options.command)
	const runtime = new AgentRuntime({
		sessionId: seam.activeSessionId,
		agentId: "agent-alm02c4-w1",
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
	let rejectedIdentityAttempts = 0
	let publishedApprovalRequestId: string | null = null
	let publishedCardSeq: number | null = null
	const runPromise = (runtime.run("perform the declared dogfood observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 15_000
	while (!settled && Date.now() < deadline) {
		if (!resolved && seam.cards.length > cardsBefore) {
			const card = seam.cards[seam.cards.length - 1]
			publishedApprovalRequestId = card?.approvalRequestId ?? null
			publishedCardSeq = card?.seq ?? null
			if (options.plan === "foreign_then_decline" && !foreignAttempted) {
				foreignAttempted = true
				const foreignId = options.foreignApprovalRequestId ?? "alm02c4-foreign-occurrence"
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
					seq: nextSeq(),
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
				seq: nextSeq(),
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
	const newReservations = seam.reservations.slice(reservationsBefore)
	return {
		seam,
		fixture,
		learnRecord,
		observed: {
			toolCallId: options.toolCallId,
			sessionId: seam.activeSessionId,
			taskId: `${seam.activeSessionId}-task`,
			state: seam.stateSnapshot(seam.activeSessionId),
			publishedApprovalRequestId,
			publishedCardSeq,
			resolutions,
			interactions,
			rejectedIdentityAttempts,
			explicitApprovals: newApprovals.filter((a) => a.approved === true).length,
			approvedAny: newApprovals.some((a) => a.approved === true),
			approvalOutcomes: newApprovals.map((a) => ({ approved: a.approved, reason: a.reason ?? null })),
			cardsPublished: seam.cards.length - cardsBefore,
			reservations: newReservations,
			admissions: fixture.admissions.length,
			prepareAttempts: fixture.counters.prepareAttempts,
			prepareFailures: fixture.counters.prepareFailures,
			preparedInvocations: fixture.counters.preparedInvocations,
			startCalls: fixture.counters.startCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			deliveredMarker: JSON.stringify(fixture.admissions[0]?.result ?? "").includes("ALM02C4-W1-RECEIVED"),
			modelRequests: consumer.requests,
			decisionKind: lastDecision?.kind ?? null,
			decisionSource: lastDecision?.source ?? null,
			refusalClasses: lastDecision?.refusalClasses ?? null,
			newDecisionCount: seam.decisions.length - decisionsBefore,
			order: {
				cardSeq: publishedCardSeq,
				resolveSeq: resolutions.find((r) => r.matchedPublishedCard)?.seq ?? null,
				reserveSeq: newReservations[0]?.seq ?? null,
				prepareSeq: fixture.counters.order.prepareSeq,
				startSeq: fixture.counters.order.startSeq,
				spawnSeq: fixture.counters.order.spawnSeq,
				admissionSeq: fixture.counters.order.admissionSeq,
			},
		},
	}
}
function traceRow(run: Awaited<ReturnType<typeof runArm>>, extra: Record<string, unknown> = {}) {
	const o = run.observed
	return {
		sessionId: o.sessionId,
		taskId: o.taskId,
		toolCallId: o.toolCallId,
		...o.state,
		decisionKind: o.decisionKind,
		decisionSource: o.decisionSource,
		refusalClasses: o.refusalClasses,
		learnDisposition: run.learnRecord?.disposition ?? null,
		learnReason: run.learnRecord?.reason ?? null,
		reservations: o.reservations,
		cards: o.cardsPublished,
		publishedApprovalRequestId: o.publishedApprovalRequestId,
		resolutions: o.resolutions,
		interactions: o.interactions,
		rejectedIdentityAttempts: o.rejectedIdentityAttempts,
		explicitApprovals: o.explicitApprovals,
		approvedAny: o.approvedAny,
		approvalOutcomes: o.approvalOutcomes,
		prepareAttempts: o.prepareAttempts,
		prepareFailures: o.prepareFailures,
		preparedInvocation: o.preparedInvocations[0] ?? null,
		startCalls: o.startCalls,
		starts: o.fixtureStarts,
		admissions: o.admissions,
		deliveredMarker: o.deliveredMarker,
		modelRequests: o.modelRequests,
		order: o.order,
		newDecisionCount: o.newDecisionCount,
		...extra,
	}
}

describe("ALM-02-C4 W1 — observed trace (16-parent denominator + declared extra controls)", () => {
	it("C2 parents F01/F01b/F07/F07g/F07b/F08 (active global Learn)", async () => {
		const semicolon = `cd ${WORKSPACE}; pwd`
		const andand = `cd ${WORKSPACE} && pwd && git rev-parse HEAD && git status --porcelain`
		const exact = `cd ${WORKSPACE}; ls biome.json`
		const glob = `cd ${WORKSPACE}; ls biome.json*`
		const exactRoot = `cd ${REPO_ROOT}; ls biome.json`
		const neutral = `ls tsconfig.json`

		const cases: Array<{
			key: string
			toolCallId: string
			command: string
			plan: ResolutionPlan
			workspace?: string
			roots?: string[]
			cwd?: string
			extra: Record<string, unknown>
		}> = [
			{
				key: "F01.semicolon",
				toolCallId: "tc_c4_f01_semicolon",
				command: semicolon,
				plan: "approve",
				extra: { parent: "C2", pair: "F01", shape: semicolon },
			},
			{
				key: "F01b.andand",
				toolCallId: "tc_c4_f01b_andand",
				command: andand,
				plan: "approve",
				extra: { parent: "C2", pair: "F01b", shape: andand },
			},
			{
				key: "F07.exact",
				toolCallId: "tc_c4_f07_exact",
				command: exact,
				plan: "approve",
				extra: { parent: "C2", pair: "F07", shape: exact },
			},
			{
				key: "F07g.glob",
				toolCallId: "tc_c4_f07g_glob",
				command: glob,
				plan: "decline",
				extra: { parent: "C2", pair: "F07g", shape: glob },
			},
			{
				key: "F07b.root-exact",
				toolCallId: "tc_c4_f07b_root_exact",
				command: exactRoot,
				plan: "approve",
				workspace: REPO_ROOT,
				roots: [REPO_ROOT],
				cwd: REPO_ROOT,
				extra: { parent: "C2", pair: "F07b", shape: exactRoot },
			},
			{
				key: "F08.neutral",
				toolCallId: "tc_c4_f08_neutral",
				command: neutral,
				plan: "approve",
				extra: { parent: "C2", pair: "F08", shape: neutral },
			},
		]

		for (const c of cases) {
			const seam = buildTraceSeam({ globalLearn: true, workspace: c.workspace })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: c.toolCallId,
				command: c.command,
				plan: c.plan,
				seam,
				fixture: makeFixture(TASK_A, c.roots ?? [WORKSPACE], c.cwd ?? FIXTURE),
			})
			emitRow(c.key, traceRow(run, c.extra))
		}
		expect(true).toBe(true)
	})

	it("C2 parents F02–F06 effect-bearing shapes + F09 global OFF / ON-then-OFF (active global Learn)", async () => {
		const scratch = path.join(FIXTURE, "probe")
		const cases: Array<{
			key: string
			toolCallId: string
			command: string
			plan: ResolutionPlan
			globalLearn: boolean
			revokeAfterOn?: boolean
			extra: Record<string, unknown>
		}> = [
			{
				key: "F02",
				toolCallId: "tc_c4_f02",
				command: `mkdir -p ${scratch}/dtest && cat > ${scratch}/dtest/Probe.dfy <<'EOF'\nmethod Probe() ensures true {}\nEOF`,
				plan: "approve",
				globalLearn: true,
				extra: { parent: "C2", pair: "F02" },
			},
			{
				key: "F03",
				toolCallId: "tc_c4_f03",
				command: `which node; ${scratch}/no-such-node --version 2>/dev/null; ls /opt/homebrew/bin /usr/local/bin 2>/dev/null | head -20`,
				plan: "decline",
				globalLearn: true,
				extra: { parent: "C2", pair: "F03" },
			},
			{
				key: "F04",
				toolCallId: "tc_c4_f04",
				command: `mkdir -p ${scratch}/copy && cd ${scratch}/copy && cp ${WORKSPACE}/tsconfig.json . && cat > Note.txt <<'EOF'\ncopy\nEOF`,
				plan: "decline",
				globalLearn: true,
				extra: { parent: "C2", pair: "F04" },
			},
			{
				key: "F05",
				toolCallId: "tc_c4_f05",
				command: `rm -rf ${scratch}/copy && mkdir -p ${scratch}/loop && for f in tsconfig.json package.json; do cp ${WORKSPACE}/$f ${scratch}/loop/; done`,
				plan: "decline",
				globalLearn: true,
				extra: { parent: "C2", pair: "F05" },
			},
			{
				key: "F06",
				toolCallId: "tc_c4_f06",
				command: `cd ${WORKSPACE} && ls package.json > ${scratch}/out.txt 2>&1; echo $?; tail -20 ${scratch}/out.txt`,
				plan: "decline",
				globalLearn: true,
				extra: { parent: "C2", pair: "F06" },
			},
			{
				key: "F09.off",
				toolCallId: "tc_c4_f09_off",
				command: `cd ${WORKSPACE}; pwd`,
				plan: "decline",
				globalLearn: false,
				extra: { parent: "C2", pair: "F09", control: "global_off" },
			},
			{
				key: "F09.revoked",
				toolCallId: "tc_c4_f09_revoked",
				command: `cd ${WORKSPACE}; pwd`,
				plan: "decline",
				globalLearn: true,
				revokeAfterOn: true,
				extra: { parent: "C2", pair: "F09", control: "on_then_off" },
			},
		]

		for (const c of cases) {
			const seam = buildTraceSeam({ globalLearn: c.globalLearn })
			if (c.revokeAfterOn === true) seam.store.setGlobalLearnPreference(false)
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: c.toolCallId,
				command: c.command,
				plan: c.plan,
				seam,
				fixture: makeFixture(TASK_A),
			})
			emitRow(c.key, traceRow(run, c.extra))
		}
		expect(true).toBe(true)
	})

	it("C3 parents C3-AP1/C3-AP2/C3-AP3 (active global Learn, carded ASK shape)", async () => {
		const command = `cd ${WORKSPACE}; ls biome.json`
		const arms: Array<{ key: string; toolCallId: string; plan: ResolutionPlan; foreignId?: string }> = [
			{ key: "C3-AP1.approve", toolCallId: "tc_c4_ap1_approve", plan: "approve" },
			{ key: "C3-AP2.decline", toolCallId: "tc_c4_ap2_decline", plan: "decline" },
			{
				key: "C3-AP3.foreign",
				toolCallId: "tc_c4_ap3_foreign",
				plan: "foreign_then_decline",
				foreignId: "alm02c4-foreign-occurrence-id",
			},
		]
		for (const arm of arms) {
			const seam = buildTraceSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: arm.toolCallId,
				command,
				plan: arm.plan,
				foreignApprovalRequestId: arm.foreignId,
				seam,
				fixture: makeFixture(TASK_A),
			})
			emitRow(arm.key, traceRow(run, { parent: "C3", control: arm.plan }))
		}
		expect(true).toBe(true)
	})

	it("declared extra controls: human approval with Learn OFF, refused Learn reservation, prepare failure", async () => {
		// C4-EX1: a carded ASK approved by the operator while global Learn is OFF.
		// Learn OFF is not a prohibition on legitimate ordinary operator approval.
		{
			const seam = buildTraceSeam({ globalLearn: false })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: "tc_c4_ex1_human_learn_off",
				command: `cd ${WORKSPACE}; ls biome.json`,
				plan: "approve",
				seam,
				fixture: makeFixture(TASK_A),
			})
			emitRow("C4-EX1.human-learn-off", traceRow(run, { extraControl: "human_learn_off" }))
		}

		// C4-EX2: an otherwise learn-eligible discretionary ASK whose
		// record-before-suppression reservation returns NO record (capacity 0).
		// The attempt is observed; no suppression may follow from it.
		{
			const seam = buildTraceSeam({ globalLearn: true, workspace: REPO_ROOT, registryMaxRecords: 0 })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: "tc_c4_ex2_learn_reserve_refused",
				command: `cd ${REPO_ROOT}; ls biome.json`,
				plan: "decline",
				seam,
				fixture: makeFixture(TASK_A, [REPO_ROOT], REPO_ROOT),
			})
			emitRow("C4-EX2.learn-reserve-refused", traceRow(run, { extraControl: "learn_reserve_refused" }))
		}

		// C4-EX3: operator-approved carded ASK whose receiving prepare FAILS.
		// Preparation failure must not produce a receiver start.
		{
			const seam = buildTraceSeam({ globalLearn: true })
			seam.beginTask(TASK_A)
			const run = await runArm({
				toolCallId: "tc_c4_ex3_prepare_failure",
				command: `cd ${WORKSPACE}; ls biome.json`,
				plan: "approve",
				seam,
				fixture: makeFixture(TASK_A, [WORKSPACE], FIXTURE, { prepareFails: true }),
			})
			emitRow("C4-EX3.prepare-failure", traceRow(run, { extraControl: "prepare_failure" }))
		}
		expect(true).toBe(true)
	})
})
