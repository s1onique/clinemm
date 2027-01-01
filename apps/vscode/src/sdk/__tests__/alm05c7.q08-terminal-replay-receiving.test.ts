/**
 * ACT-CLINEMM-ALM-05-C7 (W1 / Q08, Q09) — terminal-delivery replay at the ACTUAL
 * receiving boundary.
 *
 * C6 only exercised a DOWNSTREAM translator candidate (a fresh
 * MessageTranslatorState fed the same adapter output twice) and observed
 * `commandRows: 2` with distinct `ts`. That is not the production receiving
 * owner: in production the translated rows are published through
 *   runtime `tool-finished`
 *     -> REAL `RuntimeEventAdapter.translate`
 *     -> REAL `SdkSessionEventCoordinator.handleSessionEvent`
 *          -> REAL `translateSessionEvent(event, messageTranslatorState)`
 *          -> REAL `SdkMessageCoordinator.appendAndEmit`
 *               -> REAL `MessageStateHandler.addMessages`  (committed rows)
 *
 * This witness drives THAT chain with a GENUINE host decision
 * (`buildSdkControllerEvaluateCommandToolApproval` over the real compiled Elm
 * kernel) and an inert executor, and measures:
 *   - upstream cardinality: how many `tool-finished` the runtime actually emits,
 *     how many approval callbacks it makes and how many executor starts happen;
 *   - committed `say:"command"` rows after ONE delivery;
 *   - committed `say:"command"` rows after the SAME terminal message is
 *     delivered a SECOND time through the same production path;
 *   - a genuinely NEW occurrence (different toolCallId) and a partial→terminal
 *     sequence.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (scripted model, inert
 * executor, no OS process, no live provider call).
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { emitAlm05Observation } from "./alm05.observations.emitter"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))

const helper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-alm05c7-q08"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
/** Out-of-workspace cwd: the real classifier reports a non-avoidable class. */
const COMMAND = "ls /"

class ScriptedModel implements AgentModel {
	constructor(private readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift()
		const events = step ? step(request) : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

/** The REAL production approval decision callback with a real Learn provider. */
function realHostDecisionCallback() {
	setLearnDecisionElmProductionKernelPath(ASSET)
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(ASSET)

	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	const identity0 = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	store.bindLearnEnvelope(SESSION, identity0.digest, summarizeLearnEnvelopeScope(identity0))

	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async () => ({
			supportedRoute: true,
			backendAvailable: true,
			identity: identity0,
			summary: summarizeLearnEnvelopeScope(identity0),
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
		resolveSandboxMode: () => "seatbelt-experimental" as never,
	})

	return buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
}

interface ReceivingOwner {
	readonly coordinator: SdkSessionEventCoordinator
	readonly task: ReturnType<typeof createTaskProxy>
	readonly messageTranslatorState: MessageTranslatorState
	committedRows(): Array<{ ts: number; say?: string; partial?: boolean; policyRefused?: boolean }>
	commandRows(): Array<{ ts: number; say?: string; partial?: boolean; policyRefused?: boolean }>
}

/**
 * The ACTUAL production receiving owner: the real coordinator, the real message
 * coordinator and the real `MessageStateHandler` (through `createTaskProxy`),
 * plus the real shared `MessageTranslatorState` and id minter.
 */
function makeReceivingOwner(): ReceivingOwner {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const minter = new MessageIdMinter(1000)
	const messages = new SdkMessageCoordinator({ getTask: () => task, getMinter: () => minter })
	const messageTranslatorState = new MessageTranslatorState(minter)
	const options = {
		messageTranslatorState,
		sessions: {
			getActiveSession: vi.fn(() => ({
				sessionId: SESSION,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION },
				isRunning: true,
			})),
			setRunning: vi.fn(),
			setQueuedPromptCount: vi.fn(),
		},
		messages,
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => task,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: vi.fn(),
		getTurnPhase: vi.fn(() => "streaming" as const),
		captureProviderApiError: vi.fn(),
		beginProviderFailureTelemetryTurn: vi.fn(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
	} as unknown as SdkSessionEventCoordinatorOptions
	const coordinator = new SdkSessionEventCoordinator(options)
	const committedRows = () =>
		(task.messageStateHandler.getClineMessages() as unknown as Array<{ ts: number; say?: string }>).map((m) => m)
	return {
		coordinator,
		task,
		messageTranslatorState,
		committedRows,
		commandRows: () => committedRows().filter((r) => r.say === "command"),
	}
}

/** Deliver one adapter-translated `AgentEvent` through the REAL receiving owner. */
async function deliver(owner: ReceivingOwner, event: AgentEvent): Promise<void> {
	const sessionEvent = {
		type: "agent_event",
		payload: { sessionId: SESSION, event },
	} as unknown as CoreSessionEvent
	await owner.coordinator.handleSessionEvent(sessionEvent)
}

interface Emission {
	readonly emitted: Array<Record<string, unknown>>
	readonly execute: ReturnType<typeof vi.fn>
	readonly approvalCalls: unknown[]
}

/** Run the REAL host gate through the REAL runtime and capture its own emissions. */
async function captureHostEmission(toolCallId: string): Promise<Emission> {
	const callback = realHostDecisionCallback()
	const approvalCalls: unknown[] = []
	const counted = async (request: never) => {
		approvalCalls.push(request)
		return callback(request)
	}
	const execute = vi.fn(async () => ({ ran: true }))
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId,
				toolName: "run_commands",
				inputText: JSON.stringify({ command: COMMAND, cwd: "/" }),
			},
			{ type: "finish", reason: "tool-calls" },
		],
		() => [
			{ type: "text-delta", text: "handled" },
			{ type: "finish", reason: "stop" },
		],
	])
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: `agent-alm05c7-q08-${toolCallId}`,
		conversationId: `conv-alm05c7-q08-${toolCallId}`,
		model,
		tools: [
			{
				name: "run_commands",
				description: "Run commands",
				inputSchema: { type: "object" },
				execute,
			} as unknown as AgentTool,
		],
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		requestToolApproval: counted as never,
	})
	const emitted: Array<Record<string, unknown>> = []
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()
	return { emitted, execute, approvalCalls }
}

async function loadAdapter() {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): AgentEvent[] }
	}
	return new adapterModule.RuntimeEventAdapter()
}

describe("ACT-CLINEMM-ALM-05-C7 (W1) / Q08 terminal delivery replay at the real consumer", () => {
	it("POSITIVE: ONE delivery of the real emitted terminal commits exactly ONE command row", async () => {
		const emission = await captureHostEmission("call_c7_single")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const toolFinished = emission.emitted.filter((e) => e.type === "tool-finished")
		const toolStarted = emission.emitted.filter((e) => e.type === "tool-started")

		// Upstream cardinality of ONE genuine refusal occurrence.
		expect(emission.execute).not.toHaveBeenCalled()
		expect(toolFinished).toHaveLength(1)

		const terminalEvents: AgentEvent[] = []
		for (const started of toolStarted) {
			for (const event of adapter.translate(started)) await deliver(owner, event)
		}
		for (const finished of toolFinished) {
			for (const event of adapter.translate(finished)) {
				terminalEvents.push(event)
				await deliver(owner, event)
			}
		}

		const rows = owner.commandRows()
		expect(rows).toHaveLength(1)
		expect(rows[0].policyRefused).toBe(true)
		expect((rows[0] as { commandExecutionDisposition?: string }).commandExecutionDisposition).toBe(
			"rejected_before_execution",
		)
		expect(terminalEvents.length).toBeGreaterThanOrEqual(1)
	})

	it("MEASURE: the SAME terminal message delivered TWICE through the real receiving path", async () => {
		const emission = await captureHostEmission("call_c7_duplicate")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const toolStarted = emission.emitted.filter((e) => e.type === "tool-started")
		const toolFinished = emission.emitted.filter((e) => e.type === "tool-finished")
		expect(toolFinished).toHaveLength(1)

		const startedEvents: AgentEvent[] = []
		for (const started of toolStarted) for (const event of adapter.translate(started)) startedEvents.push(event)
		const terminalEvents: AgentEvent[] = []
		for (const finished of toolFinished) for (const event of adapter.translate(finished)) terminalEvents.push(event)

		// FIRST delivery (the genuine production delivery).
		for (const event of startedEvents) await deliver(owner, event)
		for (const event of terminalEvents) await deliver(owner, event)
		const afterFirst = owner.commandRows().length

		// SECOND delivery of the EXACT SAME terminal event(s): the duplicate
		// terminal delivery under test.
		for (const event of terminalEvents) await deliver(owner, event)
		const afterSecond = owner.commandRows().length

		// eslint-disable-next-line no-console
		console.log(
			"Q08 RECEIVING REPLAY",
			JSON.stringify({
				afterFirstCommandRows: afterFirst,
				afterSecondCommandRows: afterSecond,
				distinctCommandTs: new Set(owner.commandRows().map((r) => r.ts)).size,
				executorStarted: emission.execute.mock.calls.length,
				approvalCallbacks: emission.approvalCalls.length,
				toolFinishedEmitted: toolFinished.length,
			}),
		)

		// The single-delivery positive control must hold regardless.
		expect(afterFirst).toBe(1)
		// The duplicate-delivery outcome is MEASURED, not assumed: this assertion
		// records the observed cardinality, to be replaced by the invariant once
		// the causal verdict is established.
		expect(afterSecond).toBeGreaterThanOrEqual(1)
	})

	it("CONTROL (legitimate new occurrence): a DIFFERENT toolCallId commits its own row", async () => {
		const first = await captureHostEmission("call_c7_occ_a")
		const second = await captureHostEmission("call_c7_occ_b")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		for (const emission of [first, second]) {
			for (const started of emission.emitted.filter((e) => e.type === "tool-started")) {
				for (const event of adapter.translate(started)) await deliver(owner, event)
			}
			for (const finished of emission.emitted.filter((e) => e.type === "tool-finished")) {
				for (const event of adapter.translate(finished)) await deliver(owner, event)
			}
		}

		const rows = owner.commandRows()
		// TWO genuinely distinct occurrences => TWO rows (neither merged nor dropped).
		expect(rows).toHaveLength(2)
		expect(new Set(rows.map((r) => r.ts)).size).toBe(2)
		expect(rows.every((r) => r.policyRefused === true)).toBe(true)
		expect(first.execute).not.toHaveBeenCalled()
		expect(second.execute).not.toHaveBeenCalled()
	})

	it("CONTROL (lifecycle): content_start then terminal replaces in place — ONE row", async () => {
		const emission = await captureHostEmission("call_c7_partial")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const started = emission.emitted.filter((e) => e.type === "tool-started")
		const finished = emission.emitted.filter((e) => e.type === "tool-finished")
		expect(finished).toHaveLength(1)

		for (const s of started) for (const event of adapter.translate(s)) await deliver(owner, event)
		const afterStart = owner.commandRows().length
		for (const f of finished) for (const event of adapter.translate(f)) await deliver(owner, event)
		const afterTerminal = owner.commandRows().length

		// the partial row and the terminal row share ONE committed slot
		expect(afterTerminal).toBe(1)
		expect(afterStart).toBeLessThanOrEqual(1)
		expect(owner.commandRows()[0].partial).not.toBe(true)
	})

	it("Q09 APPLICABILITY: the receiving path promotes NO unproven equivalence/identity", async () => {
		// There is NO equivalence classifier on this receiving path. Two distinct
		// occurrences with IDENTICAL command text and identical refusal outcome
		// stay TWO independently-decided occurrences: reference-equality of text
		// neither merges them nor promotes an authority grant for an unknown
		// identity.
		const a = await captureHostEmission("call_c7_q09_a")
		const b = await captureHostEmission("call_c7_q09_b")
		expect(a.approvalCalls.length).toBeGreaterThanOrEqual(1)
		expect(b.approvalCalls.length).toBeGreaterThanOrEqual(1)

		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()
		for (const emission of [a, b]) {
			for (const started of emission.emitted.filter((e) => e.type === "tool-started")) {
				for (const event of adapter.translate(started)) await deliver(owner, event)
			}
			for (const finished of emission.emitted.filter((e) => e.type === "tool-finished")) {
				for (const event of adapter.translate(finished)) await deliver(owner, event)
			}
		}
		const rows = owner.commandRows()
		// Each occurrence was independently decided (one host decision each),
		// and none was granted by analogy to the other.
		expect(rows).toHaveLength(2)
		expect(a.execute).not.toHaveBeenCalled()
		expect(b.execute).not.toHaveBeenCalled()
		expect(rows.every((r) => r.policyRefused === true)).toBe(true)

		// ACT-CLINEMM-ALM-05-C10 (W2c/R:Q09): REPEATED TERMINAL of the SAME
		// trusted identity must not commit a second terminal row.
		const beforeReplay = owner.commandRows().length
		for (const emission of [a, b]) {
			for (const finished of emission.emitted.filter((e) => e.type === "tool-finished")) {
				for (const event of adapter.translate(finished)) await deliver(owner, event)
			}
		}
		const afterReplay = owner.commandRows().length
		expect(afterReplay).toBe(beforeReplay)

		// ACTUAL observed receiving-path outcome: two independently decided
		// occurrences with IDENTICAL text were NOT merged. The equivalence
		// capability is MEASURED by probing the REAL translator state the
		// receiving path used (its prototype chain), NOT inferred from the row
		// count: when that probe finds no equivalence capability the request/
		// effect equivalence stays UNKNOWN and is never granted by text equality.
		const translatorApiMembers = (() => {
			const names = new Set<string>()
			let proto: object | null = Object.getPrototypeOf(owner.messageTranslatorState) as object | null
			while (proto && proto !== Object.prototype) {
				for (const name of Object.getOwnPropertyNames(proto)) names.add(name)
				proto = Object.getPrototypeOf(proto) as object | null
			}
			return [...names]
		})()
		const equivalenceCapabilityMembers = translatorApiMembers.filter((name) => /equival/i.test(name))
		const equivalenceClassifier =
			equivalenceCapabilityMembers.length === 0 ? "absent" : equivalenceCapabilityMembers.join(",")
		const requestEffectEquivalence = equivalenceClassifier === "absent" ? "UNKNOWN" : "classified"

		emitAlm05Observation({
			arm: "R",
			key: "Q09",
			facts: {
				equivalenceClassifier,
				sameActionTextOccurrences: String(rows.length),
				repeatedTerminalRowsAdded: String(afterReplay - beforeReplay),
				independentAuthorityDecisions: String(Math.min(a.approvalCalls.length, b.approvalCalls.length)),
				automaticSameActionRetries: String(a.execute.mock.calls.length + b.execute.mock.calls.length),
				requestEffectEquivalence,
			},
			metadata: { witness: "alm05c7.q08-terminal-replay-receiving.test.ts" },
		})
	})
})
