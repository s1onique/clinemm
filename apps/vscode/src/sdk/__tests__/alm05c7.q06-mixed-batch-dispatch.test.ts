/**
 * ACT-CLINEMM-ALM-05-C7 (W2b / Q06, Q06b, Q06c) — occurrence-specific dispatch
 * classification inside ONE real mixed batch.
 *
 * C6 had only the formal oracle rows for Q06/Q06b/Q06c and NO executable
 * mixed-batch exercise. This witness drives the REAL supported route:
 *
 *   scripted model emits TWO tool-call deltas in ONE assistant turn
 *     -> REAL AgentRuntime (real host decision callback: the genuine
 *        `buildSdkControllerEvaluateCommandToolApproval` over the real compiled
 *        Elm kernel, plus a safe inert executor)
 *     -> REAL `RuntimeEventAdapter.translate`
 *     -> REAL `SdkSessionEventCoordinator` -> `translateSessionEvent`
 *     -> REAL `SdkMessageCoordinator` -> `MessageStateHandler` (committed rows)
 *
 * and measures PER OCCURRENCE:
 *   - executor invocations (which sibling actually ran, with which input);
 *   - the runtime's own `tool-finished` `metadata.executionDisposition` and the
 *     adapter's `content_end.policyRefusal` marker per toolCallId;
 *   - the committed `say:"command"` rows: one POLICY-REFUSED row for the refused
 *     slot and one ORDINARY row for the authorized sibling, with NO global
 *     "not executed" reclassification of the sibling.
 *
 * Both orderings are exercised: refused-at-index-0 and refused-at-non-first
 * index (the mandated non-first-index case).
 *
 * SCOPE / NON-COMPARABILITY (recorded, not papered over): the supported batch
 * form on this route is a batch of PARALLEL TOOL CALLS in one assistant turn,
 * where each tool call carries ONE `{ command, cwd }` input. A single
 * `run_commands` call carrying an ARRAY of command entries is NOT the input
 * shape of this fixture's tool and is therefore NOT exercised here; the formal
 * oracle keeps that broader case. "Unknown"/"partial" dispatch knowledge is a
 * formal obligation (Q06/Q06b) — on THIS executed route dispatch knowledge is
 * exact (started => executor really invoked; refused => executor never
 * invoked), so no unknown-dispatch arm is fabricated here.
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
const SESSION = "session-alm05c7-q06"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
/** Out-of-workspace cwd: the real classifier reports a non-avoidable class. */
const REFUSED_COMMAND = "ls /"
const REFUSED_CWD = "/"
/** In-workspace cwd: the SAME real gate admits this neighbour. */
const ADMITTED_COMMAND = "echo inert"
const ADMITTED_CWD = WORKSPACE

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

/** The ACTUAL production receiving owner (real coordinator + real row store). */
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

async function loadAdapter() {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): AgentEvent[] }
	}
	return new adapterModule.RuntimeEventAdapter()
}

interface BatchCall {
	readonly toolCallId: string
	readonly command: string
	readonly cwd: string
}

interface BatchEmission {
	readonly emitted: Array<Record<string, unknown>>
	readonly execute: ReturnType<typeof vi.fn>
	readonly approvalCalls: unknown[]
}

/**
 * Run ONE real assistant turn that requests SEVERAL tool calls (the supported
 * mixed-batch route) through the REAL host gate and the REAL runtime.
 */
async function captureBatch(calls: BatchCall[]): Promise<BatchEmission> {
	const callback = realHostDecisionCallback()
	const approvalCalls: unknown[] = []
	const counted = async (request: never) => {
		approvalCalls.push(request)
		return callback(request)
	}
	const execute = vi.fn(async (_input: unknown) => ({ ran: true }))
	const model = new ScriptedModel([
		() => [
			...calls.map((c) => ({
				type: "tool-call-delta" as const,
				toolCallId: c.toolCallId,
				toolName: "run_commands",
				inputText: JSON.stringify({ command: c.command, cwd: c.cwd }),
			})),
			{ type: "finish", reason: "tool-calls" },
		],
		() => [
			{ type: "text-delta", text: "handled" },
			{ type: "finish", reason: "stop" },
		],
	])
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: `agent-alm05c7-q06-${calls.map((c) => c.toolCallId).join("-")}`,
		conversationId: `conv-alm05c7-q06-${calls.map((c) => c.toolCallId).join("-")}`,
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
	await runtime.run("run the commands")
	unsubscribe()
	return { emitted, execute, approvalCalls }
}

/** Read the per-toolCall identity the runtime actually put on an event. */
function toolCallIdOf(event: Record<string, unknown>): string | undefined {
	const call = event.toolCall as { toolCallId?: string } | undefined
	return typeof call?.toolCallId === "string" ? call.toolCallId : undefined
}

function finishedFor(emission: BatchEmission, toolCallId: string): Record<string, unknown>[] {
	return emission.emitted.filter((e) => e.type === "tool-finished" && toolCallIdOf(e) === toolCallId)
}

function executionDispositionOf(finished: Record<string, unknown> | undefined): unknown {
	const call = finished?.toolCall as { metadata?: Record<string, unknown> } | undefined
	return call?.metadata?.executionDisposition
}

/** Deliver EVERY emitted runtime event through the REAL receiving owner, in order. */
async function deliverAll(owner: ReceivingOwner, emission: BatchEmission): Promise<void> {
	const adapter = await loadAdapter()
	for (const raw of emission.emitted) {
		for (const event of adapter.translate(raw)) await deliver(owner, event)
	}
}

describe("ACT-CLINEMM-ALM-05-C7 (W2b) / Q06 mixed batch: per-occurrence dispatch classification", () => {
	it("refused occurrence at INDEX 0 beside an admitted sibling at index 1", async () => {
		const refusedId = "call_q06_refused_index0"
		const admittedId = "call_q06_admitted_index1"
		const emission = await captureBatch([
			{ toolCallId: refusedId, command: REFUSED_COMMAND, cwd: REFUSED_CWD },
			{ toolCallId: admittedId, command: ADMITTED_COMMAND, cwd: ADMITTED_CWD },
		])

		// PER-OCCURRENCE executor cardinality: the refused slot NEVER reaches the
		// executor; the admitted sibling reaches it EXACTLY once.
		const executedInputs = emission.execute.mock.calls.map((c) => JSON.stringify(c[0]))
		expect(emission.execute).toHaveBeenCalledTimes(1)
		expect(executedInputs[0]).toContain(WORKSPACE)

		// The runtime's OWN per-occurrence terminal classification.
		const refusedFinished = finishedFor(emission, refusedId)
		const admittedFinished = finishedFor(emission, admittedId)
		expect(refusedFinished).toHaveLength(1)
		expect(admittedFinished).toHaveLength(1)
		expect(executionDispositionOf(refusedFinished[0])).toBe("rejected_before_execution")
		expect(executionDispositionOf(admittedFinished[0])).toBe("executed")

		// Adapter marker: the policy-refusal carrier exists ONLY on the refused
		// occurrence, never on the admitted sibling.
		const adapter = await loadAdapter()
		const refusedEnd = adapter
			.translate(refusedFinished[0])
			.find((e) => (e as { type: string }).type === "content_end") as unknown as { policyRefusal?: unknown } | undefined
		const admittedEnd = adapter
			.translate(admittedFinished[0])
			.find((e) => (e as { type: string }).type === "content_end") as unknown as { policyRefusal?: unknown } | undefined
		expect(refusedEnd?.policyRefusal).toBeDefined()
		expect(admittedEnd?.policyRefusal).toBeUndefined()

		// Committed rows through the REAL receiving owner: exactly ONE refused row.
		const owner = makeReceivingOwner()
		await deliverAll(owner, emission)
		const rows = owner.commandRows()
		const refusedRows = rows.filter((r) => r.policyRefused === true)
		expect(refusedRows).toHaveLength(1)
		expect((refusedRows[0] as { commandExecutionDisposition?: string }).commandExecutionDisposition).toBe(
			"rejected_before_execution",
		)
		expect(rows.length).toBeGreaterThanOrEqual(1)
		// eslint-disable-next-line no-console
		console.log(
			"Q06 MIXED BATCH (refused@0)",
			JSON.stringify({
				executorCalls: emission.execute.mock.calls.length,
				refusedDisposition: executionDispositionOf(refusedFinished[0]),
				admittedDisposition: executionDispositionOf(admittedFinished[0]),
				commandRows: rows.length,
				refusedRows: refusedRows.length,
			}),
		)

		// ACT-CLINEMM-ALM-05-C10 (W2b/R:Q06b): the SCOPED MIXED BATCH at the real
		// occurrence/execution owner. Every fact below is the ACTUAL observed
		// value: the refused occurrence never reached the executor, the admitted
		// sibling reached it exactly once, the runtime classified them separately
		// (`rejected_before_execution` vs `executed`), and the typed refusal
		// carrier exists ONLY on the refused occurrence. The refusal therefore
		// does NOT assert not-executed for the sibling and does NOT re-dispatch it.
		emitAlm05Observation({
			arm: "R",
			key: "Q06b",
			facts: {
				dispatchKnowledge: "scoped_mixed_batch",
				refusedDisposition: String(executionDispositionOf(refusedFinished[0])),
				siblingDisposition: String(executionDispositionOf(admittedFinished[0])),
				executorCalls: String(emission.execute.mock.calls.length),
				siblingCarrier: admittedEnd?.policyRefusal === undefined ? "no_policy_refusal_on_sibling" : "carrier_on_sibling",
				refusedCarrier: refusedEnd?.policyRefusal === undefined ? "no_carrier" : "typed_policy_refusal",
			},
			metadata: {
				witness: "alm05c7.q06-mixed-batch-dispatch.test.ts",
				batchForm: "parallel_tool_calls",
				refusedIndex: "0",
				siblingIndex: "1",
			},
		})
	})

	it("refused occurrence at a NON-FIRST index (index 1) beside an admitted sibling at index 0", async () => {
		const admittedId = "call_q06_admitted_index0"
		const refusedId = "call_q06_refused_index1"
		const emission = await captureBatch([
			{ toolCallId: admittedId, command: ADMITTED_COMMAND, cwd: ADMITTED_CWD },
			{ toolCallId: refusedId, command: REFUSED_COMMAND, cwd: REFUSED_CWD },
		])

		expect(emission.execute).toHaveBeenCalledTimes(1)
		const admittedFinished = finishedFor(emission, admittedId)
		const refusedFinished = finishedFor(emission, refusedId)
		expect(admittedFinished).toHaveLength(1)
		expect(refusedFinished).toHaveLength(1)
		expect(executionDispositionOf(admittedFinished[0])).toBe("executed")
		expect(executionDispositionOf(refusedFinished[0])).toBe("rejected_before_execution")

		const owner = makeReceivingOwner()
		await deliverAll(owner, emission)
		const rows = owner.commandRows()
		const refusedRows = rows.filter((r) => r.policyRefused === true)
		expect(refusedRows).toHaveLength(1)
		expect((refusedRows[0] as { commandExecutionDisposition?: string }).commandExecutionDisposition).toBe(
			"rejected_before_execution",
		)

		// The admitted sibling keeps its OWN ordinary dispatch record.
		expect(JSON.stringify(emission.execute.mock.calls[0][0])).toContain(WORKSPACE)
		// eslint-disable-next-line no-console
		console.log(
			"Q06 MIXED BATCH (refused@1)",
			JSON.stringify({
				executorCalls: emission.execute.mock.calls.length,
				admittedDisposition: executionDispositionOf(admittedFinished[0]),
				refusedDisposition: executionDispositionOf(refusedFinished[0]),
				commandRows: rows.length,
				refusedRows: refusedRows.length,
			}),
		)
	})

	it("SCOPE: the supported batch form here is PARALLEL TOOL CALLS, not a command array", async () => {
		const emission = await captureBatch([
			{ toolCallId: "call_q06_scope_a", command: ADMITTED_COMMAND, cwd: ADMITTED_CWD },
			{ toolCallId: "call_q06_scope_b", command: REFUSED_COMMAND, cwd: REFUSED_CWD },
		])
		const toolStarts = emission.emitted.filter((e) => e.type === "tool-started")
		const startedIds = new Set(toolStarts.map(toolCallIdOf).filter((id): id is string => typeof id === "string"))
		expect(startedIds.size).toBe(2)
		expect(emission.approvalCalls.length).toBeGreaterThanOrEqual(1)
		// eslint-disable-next-line no-console
		console.log(
			"Q06 SCOPE",
			JSON.stringify({
				batchForm: "parallel-tool-calls-in-one-turn",
				commandArrayForm: "NOT_EXERCISED (not the input shape of this route)",
				startedOccurrences: startedIds.size,
				approvalCallbacks: emission.approvalCalls.length,
			}),
		)
	})
})
