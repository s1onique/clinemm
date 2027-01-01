/**
 * ACT-CLINEMM-ALM-05-C9 (W3 / Q08) — terminal-replay LIFECYCLE scope discriminator.
 *
 * C8 (alm05c8.q08-replay-idempotence.test.ts) established the immediate
 * same-occurrence invariant at the real receiving owner: same-iteration
 * re-delivery of the SAME terminal event commits ONE `say:"command"` row.
 *
 * This witness MEASURES the SCOPE of that settlement memory at the real
 * lifecycle boundaries, and preserves the legitimate controls:
 *   - delayed re-delivery within the same iteration stays idempotent;
 *   - `iteration_start` (`state.reset()`) and a turn boundary
 *     (`pending_prompt_submitted` -> `clearTurnOutcome()`) clear the settlement
 *     memory by design — the measured consequence is recorded as a fact;
 *   - a genuinely NEW occurrence after a boundary, and a legitimate same-ID
 *     reuse in a NEW scope, each commit their own row;
 *   - upstream cardinality is unchanged: ONE producer `tool-finished`, ONE
 *     approval callback, zero executor starts.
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
const SESSION = "session-alm05c9-q08-replay-lifecycle"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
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
	readonly toolCallId: string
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
		agentId: `agent-alm05c9-q08-${toolCallId}`,
		conversationId: `conv-alm05c9-q08-${toolCallId}`,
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
	return { toolCallId, emitted, execute, approvalCalls }
}

async function loadAdapter() {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): AgentEvent[] }
	}
	return new adapterModule.RuntimeEventAdapter()
}

interface Delivered {
	readonly terminalEvents: readonly AgentEvent[]
	readonly terminalToolCallIds: readonly string[]
}

/**
 * Deliver the complete real relevant stream (started then terminal) once, and
 * RETURN the terminal events together with their REAL runtime tool-call
 * identities, so a caller can re-deliver the exact same occurrence without
 * re-running anything and without inventing a fixture label.
 */
async function deliverComplete(
	owner: ReceivingOwner,
	adapter: { translate(event: unknown): AgentEvent[] },
	emission: Emission,
): Promise<Delivered> {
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
	const terminalToolCallIds = terminalEvents
		.map((event) => (event as { toolCallId?: string }).toolCallId)
		.filter((id): id is string => typeof id === "string")
	return { terminalEvents, terminalToolCallIds }
}

describe("ACT-CLINEMM-ALM-05-C9 (W3) / Q08 terminal-replay LIFECYCLE scope", () => {
	it("INVARIANT: the owner marks the REAL occurrence during translation and the guard holds for an immediate replay", async () => {
		const emission = await captureHostEmission("call_c9_immediate")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const { terminalEvents, terminalToolCallIds } = await deliverComplete(owner, adapter, emission)
		// The occurrence identity is the runtime's own toolCallId, not a fixture label.
		expect(terminalToolCallIds.length).toBeGreaterThan(0)
		for (const id of terminalToolCallIds) {
			expect(owner.messageTranslatorState.isCommandTerminalSettled(id)).toBe(true)
		}
		const afterFirst = owner.commandRows().length

		for (const event of terminalEvents) await deliver(owner, event)
		const afterSecond = owner.commandRows().length

		expect(afterFirst).toBe(1)
		expect(afterSecond).toBe(1)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterFirst: String(afterFirst), afterSecond: String(afterSecond) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "immediate" },
		})
	})

	it("DELAYED within the same iteration: replay after intervening committed rows stays idempotent", async () => {
		const emission = await captureHostEmission("call_c9_delayed")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const { terminalEvents } = await deliverComplete(owner, adapter, emission)
		const afterFirst = owner.commandRows().length

		await deliver(owner, { type: "text-delta", text: "unrelated interim text" } as unknown as AgentEvent)

		for (const event of terminalEvents) await deliver(owner, event)
		const afterDelayedReplay = owner.commandRows().length

		expect(afterFirst).toBe(1)
		expect(afterDelayedReplay).toBe(1)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterDelayedReplay: String(afterDelayedReplay) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "delayed_same_iteration" },
		})
	})

	it("MEASURED SCOPE: the per-iteration reset() clears the settlement memory, so a replay afterwards is NOT recognised", async () => {
		const emission = await captureHostEmission("call_c9_after_reset")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const { terminalEvents, terminalToolCallIds } = await deliverComplete(owner, adapter, emission)
		const afterFirst = owner.commandRows().length
		for (const id of terminalToolCallIds) {
			expect(owner.messageTranslatorState.isCommandTerminalSettled(id)).toBe(true)
		}

		// the REAL per-iteration boundary operation performed by the owner
		owner.messageTranslatorState.reset()

		for (const id of terminalToolCallIds) {
			expect(owner.messageTranslatorState.isCommandTerminalSettled(id)).toBe(false)
		}

		for (const event of terminalEvents) await deliver(owner, event)
		const afterReplayAcrossReset = owner.commandRows().length

		// MEASURED FACT (recorded, not a defect claim): the guard does not reach
		// across an iteration boundary.
		expect(afterReplayAcrossReset).toBeGreaterThan(afterFirst)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterReplayAcrossReset: String(afterReplayAcrossReset) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "after_iteration_reset" },
		})
	})

	it("MEASURED SCOPE: clearTurnOutcome() at a turn boundary clears the settlement memory", async () => {
		const emission = await captureHostEmission("call_c9_after_turn")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()

		const { terminalEvents, terminalToolCallIds } = await deliverComplete(owner, adapter, emission)
		for (const id of terminalToolCallIds) {
			expect(owner.messageTranslatorState.isCommandTerminalSettled(id)).toBe(true)
		}

		owner.messageTranslatorState.clearTurnOutcome()

		for (const id of terminalToolCallIds) {
			expect(owner.messageTranslatorState.isCommandTerminalSettled(id)).toBe(false)
		}

		for (const event of terminalEvents) await deliver(owner, event)
		const afterTurnBoundaryReplay = owner.commandRows().length

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterTurnBoundaryReplay: String(afterTurnBoundaryReplay) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "after_turn_boundary" },
		})
	})

	it("LEGITIMATE CONTROL: a genuinely NEW occurrence (distinct real toolCallId) commits its OWN row", async () => {
		const first = await captureHostEmission("call_c9_legit_first")
		const adapter = await loadAdapter()
		const owner = makeReceivingOwner()
		await deliverComplete(owner, adapter, first)
		const afterFirstOccurrence = owner.commandRows().length

		const second = await captureHostEmission("call_c9_legit_second")
		await deliverComplete(owner, adapter, second)
		const afterSecondOccurrence = owner.commandRows().length

		expect(afterFirstOccurrence).toBe(1)
		expect(afterSecondOccurrence).toBe(2)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { afterSecondOccurrence: String(afterSecondOccurrence) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "new_occurrence" },
		})
	})

	it("LEGITIMATE CONTROL: the SAME toolCallId delivered into a NEW owner scope commits its own row there", async () => {
		const emission = await captureHostEmission("call_c9_same_id_rescope")
		const adapter = await loadAdapter()
		const ownerA = makeReceivingOwner()
		const ownerB = makeReceivingOwner()

		await deliverComplete(ownerA, adapter, emission)
		const rowsInScopeA = ownerA.commandRows().length

		// The SAME terminal event(s), with the SAME real tool-call identity, into a
		// genuinely different receiving scope. A scope-local settlement map must
		// not leak across scopes, and must not globally suppress a legitimate
		// reuse of the same id in a new scope.
		await deliverComplete(ownerB, adapter, emission)
		const rowsInScopeB = ownerB.commandRows().length

		expect(rowsInScopeA).toBe(1)
		expect(rowsInScopeB).toBe(1)

		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: { rowsInScopeA: String(rowsInScopeA), rowsInScopeB: String(rowsInScopeB) },
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "same_id_new_scope" },
		})
	})

	it("UPSTREAM CARDINALITY: one producer terminal event, one approval callback, zero executor starts", async () => {
		const emission = await captureHostEmission("call_c9_cardinality")
		expect(emission.emitted.filter((e) => e.type === "tool-finished")).toHaveLength(1)
		expect(emission.approvalCalls.length).toBe(1)
		expect(emission.execute).not.toHaveBeenCalled()

		// A single genuine refusal with ONE producer event is NOT upstream replay
		// proof; it establishes only that THIS path produces no duplicate event.
		emitAlm05Observation({
			arm: "R",
			key: "Q08",
			facts: {
				producerTerminals: String(emission.emitted.filter((e) => e.type === "tool-finished").length),
				approvalCallbacks: String(emission.approvalCalls.length),
				executorStarts: String(emission.execute.mock.calls.length),
			},
			metadata: { witness: "alm05c9.q08-replay-lifecycle.test.ts", scope: "upstream_cardinality" },
		})
	})
})
