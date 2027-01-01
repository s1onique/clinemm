/**
 * ACT-CLINEMM-ALM-05-C8 (W1 / R1 / Q08) — terminal-delivery REPLAY IDEMPOTENCE at
 * the ACTUAL receiving/settlement owner.
 *
 * C7 (alm05c7.q08-terminal-replay-receiving.test.ts) MEASURED the duplicate:
 * one delivery of the real emitted terminal commits 1 `say:"command"` row,
 * and re-delivering the SAME terminal commits 2 rows with distinct `ts`.
 * C7 asserted `afterSecond >= 1` (a measurement, not an invariant).
 *
 * This witness asserts the EXACT IDEMPOTENCE invariant at the owner:
 *   - first delivery  -> exactly ONE committed command row
 *   - same-occurrence re-delivery -> STILL exactly ONE committed command row
 * while preserving the legitimate controls (a genuinely NEW occurrence, a
 * partial->terminal in-place update, and identical text for two DISTINCT
 * occurrences).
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
const SESSION = "session-alm05c8-q08"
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

interface Row {
	ts: number
	say?: string
	text?: string
	partial?: boolean
	policyRefused?: boolean
	commandExecutionDisposition?: string
}

interface ReceivingOwner {
	readonly coordinator: SdkSessionEventCoordinator
	readonly task: ReturnType<typeof createTaskProxy>
	readonly messageTranslatorState: MessageTranslatorState
	committedRows(): Row[]
	commandRows(): Row[]
}

/** The ACTUAL production receiving owner (coordinator + message coordinator + MessageStateHandler). */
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
	const committedRows = () => task.messageStateHandler.getClineMessages() as unknown as Row[]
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
		agentId: `agent-alm05c8-q08-${toolCallId}`,
		conversationId: `conv-alm05c8-q08-${toolCallId}`,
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

/** Deliver the complete real relevant stream (started then terminal) once. */
async function deliverComplete(
	owner: ReceivingOwner,
	adapter: { translate(event: unknown): AgentEvent[] },
	emission: Emission,
): Promise<AgentEvent[]> {
	const terminalEvents: AgentEvent[] = []
	for (const started of emission.emitted.filter((e) => e.type === "tool-started")) {
		for (const event of adapter.translate(started)) await deliver(owner, event)
	}
	for (const finished of emission.emitted.filter((e) => e.type === "tool-finished")) {
		for (const event of adapter.translate(finished)) {
			terminalEvents.push(event)
			await deliver(owner, event)
		}
	}
	return terminalEvents
}

describe("ACT-CLINEMM-ALM-05-C8 (R1) / Q08 replay idempotence at the real receiving owner", () => {
	it("INVARIANT: same-occurrence terminal re-delivery does NOT commit a second command row", async () => {
		const emission = await captureHostEmission("call_c8_duplicate")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const toolFinished = emission.emitted.filter((e) => e.type === "tool-finished")
		expect(toolFinished).toHaveLength(1)

		const terminalEvents = await deliverComplete(owner, adapter, emission)
		const afterFirst = owner.commandRows().length

		// Re-deliver the EXACT SAME terminal event(s): the duplicate under test.
		for (const event of terminalEvents) await deliver(owner, event)
		const afterSecond = owner.commandRows().length

		// Upstream cardinality is unchanged: one producer terminal, one approval,
		// zero executor starts. Any duplicate is a DOWNSTREAM receiving artefact.
		expect(emission.execute).not.toHaveBeenCalled()
		expect(emission.approvalCalls.length).toBe(1)

		// EXACT idempotence at the owner.
		expect(afterFirst).toBe(1)
		expect(afterSecond).toBe(1)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterFirst: String(afterFirst), afterSecond: String(afterSecond) },
			metadata: { witness: "alm05c8.q08-replay-idempotence.test.ts" },
		})

		// The surviving row stays truthful.
		const rows = owner.commandRows()
		expect(rows[0].policyRefused).toBe(true)
		expect(rows[0].commandExecutionDisposition).toBe("rejected_before_execution")
		expect(rows[0].partial).not.toBe(true)
	})

	it("CONTROL (new occurrence): a DIFFERENT toolCallId commits its own row", async () => {
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		for (const callId of ["call_c8_occ_a", "call_c8_occ_b"]) {
			const emission = await captureHostEmission(callId)
			await deliverComplete(owner, adapter, emission)
		}

		const rows = owner.commandRows()
		expect(rows).toHaveLength(2)
		expect(new Set(rows.map((r) => r.ts)).size).toBe(2)
		expect(rows.every((r) => r.policyRefused === true)).toBe(true)
	})

	it("CONTROL (identical text, distinct occurrences): NOT collapsed", async () => {
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		for (const callId of ["call_c8_sametext_a", "call_c8_sametext_b"]) {
			const emission = await captureHostEmission(callId)
			await deliverComplete(owner, adapter, emission)
		}

		// Same COMMAND text, two genuinely distinct occurrences -> two rows.
		const rows = owner.commandRows()
		expect(rows).toHaveLength(2)
		expect(rows[0].text).toBe(rows[1].text)
	})

	it("CONTROL (lifecycle): partial -> terminal replaces in place — ONE row", async () => {
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()
		const emission = await captureHostEmission("call_c8_partial")

		for (const started of emission.emitted.filter((e) => e.type === "tool-started")) {
			for (const event of adapter.translate(started)) await deliver(owner, event)
		}
		const afterStart = owner.commandRows().length
		for (const finished of emission.emitted.filter((e) => e.type === "tool-finished")) {
			for (const event of adapter.translate(finished)) await deliver(owner, event)
		}
		const afterTerminal = owner.commandRows().length

		expect(afterTerminal).toBe(1)
		expect(afterStart).toBeLessThanOrEqual(1)
		expect(owner.commandRows()[0].partial).not.toBe(true)
	})
})
