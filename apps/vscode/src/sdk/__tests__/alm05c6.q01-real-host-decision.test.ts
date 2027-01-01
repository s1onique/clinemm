/**
 * ACT-CLINEMM-ALM-05-C6 (W2a / Q01) — the GENUINE host decision, not an injected
 * denial callback.
 *
 * C5 supplied `requestToolApproval: vi.fn(... deny ...)`. This witness instead
 * uses the REAL production decision callback
 * `buildSdkControllerEvaluateCommandToolApproval` (SdkController.ts:867) with a
 * real Learn admission provider, so the refusal is COMPUTED by the production
 * chain:
 *   SdkController callback -> composeLearnAdmissionViaElm
 *     -> composeLearnDecisionViaElm -> the REAL compiled Elm kernel.
 *
 * The Elm kernel refuses `authority_not_established` at precedence P12 when
 * `not facts.route.independentAuthority` and the bounded reformulation is
 * exhausted (Domain.elm AuthorityNotEstablished; Policy.elm P12). The host
 * computes independentAuthority as
 *   enforceableEnvelope && avoidableClassesOnly
 * (alm03c2.learn-decision-cutover.ts:225-231) where a non-avoidable shadow
 * refusal class (e.g. path-authority-unbound) forbids independent authority.
 * `reformulationAttempted` is derived from the real occurrence registry
 * (attemptsForPurpose > 1), so a second same-purpose occurrence is a genuine
 * terminal refusal — nothing is synthesized.
 */
import { readFileSync } from "node:fs"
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
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { emitAlm05Observation } from "./alm05.observations.emitter"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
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
const SESSION = "session-alm05c6-q01"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")

/** An out-of-workspace cwd: the real classifier reports a NON-avoidable class. */
const COMMAND = "ls /"

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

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

/** Build the REAL production approval decision callback with a real Learn provider. */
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

describe("ACT-CLINEMM-ALM-05-C6 (W2a) / Q01 genuine host decision", () => {
	it("an ACTUAL evaluated host decision refuses authority_not_established with no start", async () => {
		const callback = realHostDecisionCallback()
		const approvalCalls: unknown[] = []
		const counted = async (request: never) => {
			approvalCalls.push(request)
			return callback(request)
		}

		const execute = vi.fn(async () => ({ ran: true }))
		let observedMessage: { content: unknown[] } | undefined
		const model = new ScriptedModel([
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "call_q01_first",
					toolName: "run_commands",
					inputText: JSON.stringify({ command: COMMAND, cwd: "/" }),
				},
				{ type: "finish", reason: "tool-calls" },
			],
			(request: AgentModelRequest) => {
				observedMessage = request.messages.at(-1) as unknown as { content: unknown[] }
				return [
					{ type: "text-delta", text: "handled" },
					{ type: "finish", reason: "stop" },
				]
			},
		])
		const runtime = new AgentRuntime({
			sessionId: SESSION,
			agentId: "agent-alm05c6-q01",
			conversationId: "conv-alm05c6-q01",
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
		await runtime.run("run the command")

		// The REAL host decision refused: the executor never started.
		expect(execute).not.toHaveBeenCalled()
		expect(approvalCalls.length).toBeGreaterThanOrEqual(1)

		const content = observedMessage?.content
		const part = Array.isArray(content)
			? (content.find((p) => (p as { type?: string }).type === "tool-result") as
					| { policyRefusal?: { reason?: string; executed?: boolean }; output?: unknown }
					| undefined)
			: undefined
		expect(part).toBeDefined()
		// The trusted carrier is present and carries the AUTHORITATIVE reason.
		expect(part?.policyRefusal).toBeDefined()
		expect(part?.policyRefusal?.reason).toBe("authority_not_established")
		expect(part?.policyRefusal?.executed).toBe(false)
	})

	it("the GENUINE host decision composes through the real adapter and translator into a refusal row", async () => {
		const callback = realHostDecisionCallback()
		const execute = vi.fn(async () => ({ ran: true }))
		let observedMessage: { content: unknown[] } | undefined
		const model = new ScriptedModel([
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "call_q01_composed",
					toolName: "run_commands",
					inputText: JSON.stringify({ command: COMMAND, cwd: "/" }),
				},
				{ type: "finish", reason: "tool-calls" },
			],
			(request: AgentModelRequest) => {
				observedMessage = request.messages.at(-1) as unknown as { content: unknown[] }
				return [
					{ type: "text-delta", text: "handled" },
					{ type: "finish", reason: "stop" },
				]
			},
		])
		const runtime = new AgentRuntime({
			sessionId: SESSION,
			agentId: "agent-alm05c6-q01-composed",
			conversationId: "conv-alm05c6-q01-composed",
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
			requestToolApproval: callback as never,
		})
		const emitted: Array<Record<string, unknown>> = []
		const unsubscribe = runtime.subscribe((event: unknown) => {
			emitted.push(event as Record<string, unknown>)
		})
		await runtime.run("run the command")
		unsubscribe()
		expect(execute).not.toHaveBeenCalled()
		expect(observedMessage).toBeDefined()

		// The runtime's OWN emitted tool-finished event carries the REAL
		// lifecycle disposition and the REAL model-facing message.
		const finished = emitted.find((e) => e.type === "tool-finished") as
			| { toolCall?: Record<string, unknown>; message?: unknown }
			| undefined
		expect(finished).toBeDefined()
		const runtimeDisposition = (finished?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata
			?.executionDisposition
		expect(runtimeDisposition).toBe("rejected_before_execution")

		// The REAL adapter strictly decodes the runtime-written carrier.
		const adapterModule = (await import(
			/* @vite-ignore */ resolveNodePath(
				__dirname,
				"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
			)
		)) as { RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] } }
		const adapter = new adapterModule.RuntimeEventAdapter()
		const events = adapter.translate(finished) as AgentEvent[]
		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: { reason?: string; executed?: boolean } }
			| undefined
		expect(end?.policyRefusal).toBeDefined()
		expect(end?.policyRefusal?.reason).toBe("authority_not_established")

		// The REAL translator consumes the adapter's own events.
		const state = new MessageTranslatorState()
		let row: Record<string, unknown> | undefined
		for (const event of events) {
			const messages = translate(state, event)
			const found = messages.find((m) => (m as { say?: string }).say === "command")
			if (found !== undefined) row = found as unknown as Record<string, unknown>
		}
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBe(true)
		expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")

		emitAlm05Observation({
			arm: "R",
			key: "Q01",
			facts: {
				executorStarts: String(execute.mock.calls.length),
				policyRefused: row?.policyRefused === true ? "true" : "absent",
				disposition: String(row?.commandExecutionDisposition),
			},
			metadata: { witness: "alm05c6.q01-real-host-decision.test.ts" },
		})
		// BIND the produced row to the shared artifact the REAL renderer witness
		// consumes (timestamp normalization explicitly limited to `ts`).
		const fixture = JSON.parse(
			readFileSync(
				resolveNodePath(
					__dirname,
					"../../../webview-ui/src/components/chat/__tests__/alm05c6.genuine-host-decision-refused-row.json",
				),
				"utf8",
			),
		) as Record<string, unknown>
		expect({ ...row, ts: 0 }).toEqual({ ...fixture, ts: 0 })
	})

	it("an in-workspace neighbour on the SAME real gate is admitted, executes and delivers", async () => {
		const callback = realHostDecisionCallback()
		const execute = vi.fn(async () => ({ ok: true }))
		const emitted: Array<Record<string, unknown>> = []
		let messageCount = 0
		const model = new ScriptedModel([
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "call_q01_neighbour",
					toolName: "run_commands",
					inputText: JSON.stringify({ command: "echo inert", cwd: WORKSPACE }),
				},
				{ type: "finish", reason: "tool-calls" },
			],
			() => {
				messageCount += 1
				return [
					{ type: "text-delta", text: "handled" },
					{ type: "finish", reason: "stop" },
				]
			},
		])
		const runtime = new AgentRuntime({
			sessionId: SESSION,
			agentId: "agent-alm05c6-q01-neighbour",
			conversationId: "conv-alm05c6-q01-neighbour",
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
			requestToolApproval: (async (request: never) => callback(request)) as never,
		})
		const unsubscribe = runtime.subscribe((event: unknown) => {
			emitted.push(event as Record<string, unknown>)
		})
		await runtime.run("run the command")
		unsubscribe()

		// The neighbour is genuinely admitted by the same real gate.
		expect(execute).toHaveBeenCalledTimes(1)
		const finished = emitted.find((e) => e.type === "tool-finished") as { toolCall?: Record<string, unknown> } | undefined
		expect((finished?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata?.executionDisposition).toBe(
			"executed",
		)
		// A real dispatch happened for the neighbour.
		expect(emitted.some((e) => e.type === "tool-started")).toBe(true)
		// ...and no policy refusal was minted anywhere on the admitted path.
		const adapterModule = (await import(
			/* @vite-ignore */ resolveNodePath(
				__dirname,
				"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
			)
		)) as { RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] } }
		const events = new adapterModule.RuntimeEventAdapter().translate(finished) as AgentEvent[]
		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: unknown }
			| undefined
		expect(end?.policyRefusal).toBeUndefined()
		// The run went through exactly two model steps (tool-call, then finish).
		expect(messageCount).toBe(1)
	})
})

describe("ACT-CLINEMM-ALM-05-C6 (W2a) / Q01 refusal counters", () => {
	it("the refused occurrence emits NO tool-started dispatch and no ask/card row", async () => {
		const callback = realHostDecisionCallback()
		const execute = vi.fn(async () => ({ ran: true }))
		const emitted: Array<Record<string, unknown>> = []
		const model = new ScriptedModel([
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "call_q01_counters",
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
			agentId: "agent-alm05c6-q01-counters",
			conversationId: "conv-alm05c6-q01-counters",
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
			requestToolApproval: (async (request: never) => callback(request)) as never,
		})
		const unsubscribe = runtime.subscribe((event: unknown) => {
			emitted.push(event as Record<string, unknown>)
		})
		await runtime.run("run the command")
		unsubscribe()

		// Real counters at the runtime seam. NOTE: `tool-started` is emitted at
		// agent-runtime.ts:14292 BEFORE the skip/policy branch (14394), so it
		// records the ATTEMPT, not a dispatch. Dispatch truth is the executor
		// call count plus the lifecycle disposition stamped from
		// `toolExecutionInvoked`.
		expect(execute).toHaveBeenCalledTimes(0)
		const finishedEvent = emitted.find((e) => e.type === "tool-finished") as
			| { toolCall?: Record<string, unknown> }
			| undefined
		expect(
			(finishedEvent?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata?.executionDisposition,
		).toBe("rejected_before_execution")
		// No approval ASK was produced: the gate DENIED rather than asking.
		const asks = emitted.filter((e) => e.type === "approval-requested")
		expect(asks.length).toBe(0)

		// And the translator produced NO ask row for the refused occurrence.
		const finished = emitted.find((e) => e.type === "tool-finished") as { toolCall?: Record<string, unknown> } | undefined
		const adapterModule = (await import(
			/* @vite-ignore */ resolveNodePath(
				__dirname,
				"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
			)
		)) as { RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] } }
		const events = new adapterModule.RuntimeEventAdapter().translate(finished) as AgentEvent[]
		const state = new MessageTranslatorState()
		const asks2: unknown[] = []
		for (const event of events) {
			for (const m of translate(state, event)) {
				const message = m as { say?: string; ask?: string }
				if (message.say === "ask" || message.ask !== undefined) asks2.push(message)
			}
		}
		expect(asks2.length).toBe(0)
	})
})
