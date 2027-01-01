/**
 * ACT-CLINEMM-ALM-05-C6 (W2c / Q08, Q09) — duplicate delivery and settlement
 * idempotence at the REAL seams.
 *
 * ISOLATED DIAGNOSTIC PROBE (C7 W0c curation): the original C6 probe file was
 * `alm05c6.q08-q09-replay.test.ts`. It was renamed to `.probe.ts` so that the
 * default vitest discovery (`src/sdk/**\/*.test.ts`) EXCLUDES it: it recorded
 * `commandRows: 2`, `distinctCommandTs: 2` as a CHARACTERIZATION of downstream
 * translator row candidates, with the only assertion being
 * `expect(summary).toBeDefined()`. That is NOT a passing correctness invariant
 * and it is NOT a proof that Q08/Q09 are closed.
 *
 * The terminal message is produced by the REAL production host decision
 * (`buildSdkControllerEvaluateCommandToolApproval`) and captured from the
 * runtime's OWN `runtime.subscribe()` emission — not hand-built. It is then
 * fed twice through the REAL `RuntimeEventAdapter` and the REAL translator,
 * recording emitted event counts, row identity (`ts`) and terminal cardinality.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (no OS process, no
 * live provider call).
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
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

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
const SESSION = "session-alm05c6-q08"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
/** Out-of-workspace cwd: the REAL classifier reports a non-avoidable class. */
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
/** Run the REAL host gate to a predispatch refusal; capture the runtime's own terminal event. */
async function captureHostTerminalMessage(toolCallId: string) {
	const callback = realHostDecisionCallback()
	const execute = vi.fn(async () => ({ ran: true }))
	let observedMessage: { content: unknown[] } | undefined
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
		agentId: `agent-alm05c6-q08-${toolCallId}`,
		conversationId: `conv-alm05c6-q08-${toolCallId}`,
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
	const emitted: Array<Record<string, unknown>> = []
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()
	const finished = emitted.find((e) => e.type === "tool-finished") as
		| { toolCall?: Record<string, unknown>; message?: unknown }
		| undefined
	return { finished, execute, emitted, observedMessage }
}

async function loadAdapter() {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] }
	}
	return new adapterModule.RuntimeEventAdapter()
}

describe("ACT-CLINEMM-ALM-05-C6 (W2c) / Q08 duplicate delivery", () => {
	it("PROBE: record what a replayed terminal message does through the real adapter/translator", async () => {
		const { finished, execute } = await captureHostTerminalMessage("call_q08_probe")
		expect(execute).not.toHaveBeenCalled()
		expect(finished).toBeDefined()

		const adapter = await loadAdapter()
		const pass1 = adapter.translate(finished) as AgentEvent[]
		const pass2 = adapter.translate(finished) as AgentEvent[]

		const state = new MessageTranslatorState()
		const rows1: Array<Record<string, unknown>> = []
		for (const event of pass1) {
			for (const message of translate(state, event)) rows1.push(message as unknown as Record<string, unknown>)
		}
		const rows2: Array<Record<string, unknown>> = []
		for (const event of pass2) {
			for (const message of translate(state, event)) rows2.push(message as unknown as Record<string, unknown>)
		}

		const summary = {
			adapterEventsPass1: pass1.length,
			adapterEventsPass2: pass2.length,
			rows1: rows1.map((r) => ({ ts: r.ts, say: r.say, partial: r.partial, policyRefused: r.policyRefused })),
			rows2: rows2.map((r) => ({ ts: r.ts, say: r.say, partial: r.partial, policyRefused: r.policyRefused })),
			fullRows: [...rows1, ...rows2],
			commandRows: [...rows1, ...rows2].filter((r) => r.say === "command").length,
			distinctCommandTs: new Set([...rows1, ...rows2].filter((r) => r.say === "command").map((r) => r.ts)).size,
		}
		// eslint-disable-next-line no-console
		console.log("Q08 PROBE", JSON.stringify(summary, null, 2))
		expect(summary).toBeDefined()
	})
})
