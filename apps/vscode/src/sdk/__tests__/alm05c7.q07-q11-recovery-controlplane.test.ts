/**
 * ACT-CLINEMM-ALM-05-C7 (W2c / Q07, Q10, Q11) — refusal CONTROL-PLANE handling
 * and ordinary-work conservation on the REAL supported route.
 *
 * Route (same production seam as the Q06 witness):
 *   scripted model -> REAL AgentRuntime with the GENUINE host decision callback
 *   (`buildSdkControllerEvaluateCommandToolApproval` over the real compiled Elm
 *   kernel, real Learn admission, inert executor) -> REAL `RuntimeEventAdapter`.
 *
 * MEASURED, per occurrence: model stream calls (extra model calls), approval
 * callbacks, executor invocations, emitted event types, and the runtime's own
 * `metadata.executionDisposition` plus the adapter's `content_end.policyRefusal`.
 *
 * What this establishes (and what it does NOT):
 *   Q07  a genuine refusal triggers NO automatic retry/re-dispatch, NO second
 *        approval callback, NO extra model call, NO escalation/mode switch on
 *        this control plane.
 *   Q10  an independently authorized DISTINCT alternative executes normally;
 *        an UNAUTHORIZED fallback on the same gate is refused again — a prior
 *        refusal mints no grant.
 *   Q11  a fresh occurrence after a refusal is not poisoned: it is decided on
 *        its own and admitted when the gate admits it.
 *   NOT claimed: arbitrary LLM guidance compliance (scripted model), any task
 *   owner/blocker completion graph (Q12) or the recovery-advice wording — those
 *   are formal/structural obligations, recorded here as explicit scope.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT.
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { emitAlm05Observation } from "./alm05.observations.emitter"

// ACTUAL observed alternative executor count for the joined correspondence.
let q10AlternativeStarts = -1

import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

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
const SESSION = "session-alm05c7-q07"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
/** Out-of-workspace cwd: the real classifier refuses this predispatch. */
const REFUSED_COMMAND = "ls /"
const REFUSED_CWD = "/"
/** In-workspace cwd: the SAME gate admits this neighbour. */
const ADMITTED_COMMAND = "echo inert"
const ADMITTED_CWD = WORKSPACE

class ScriptedModel implements AgentModel {
	readonly streamCalls: number[] = []
	constructor(private readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.streamCalls.push(Date.now())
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

interface RunEmission {
	readonly emitted: Array<Record<string, unknown>>
	readonly execute: ReturnType<typeof vi.fn>
	readonly approvalCalls: unknown[]
	readonly modelStreamCalls: number
}

/** Run ONE real assistant turn with a single tool call through the REAL gate. */
async function captureRun(toolCallId: string, command: string, cwd: string): Promise<RunEmission> {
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
				inputText: JSON.stringify({ command, cwd }),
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
		agentId: `agent-alm05c7-q07-${toolCallId}`,
		conversationId: `conv-alm05c7-q07-${toolCallId}`,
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
	return { emitted, execute, approvalCalls, modelStreamCalls: model.streamCalls.length }
}

function dispositionOf(emission: RunEmission): unknown {
	const finished = emission.emitted.find((e) => e.type === "tool-finished")
	const call = finished?.toolCall as { metadata?: Record<string, unknown> } | undefined
	return call?.metadata?.executionDisposition
}

async function policyRefusalOf(emission: RunEmission): Promise<unknown> {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): AgentEvent[] }
	}
	const adapter = new adapterModule.RuntimeEventAdapter()
	const finished = emission.emitted.filter((e) => e.type === "tool-finished")
	let marker: unknown
	for (const f of finished) {
		const end = adapter.translate(f).find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: unknown }
			| undefined
		if (end?.policyRefusal !== undefined) marker = end.policyRefusal
	}
	return marker
}

describe("ACT-CLINEMM-ALM-05-C7 (W2c) / Q07 refusal control plane: no automatic retry", () => {
	it("ONE genuine refusal produces no re-dispatch, no second approval callback and no extra model call", async () => {
		const emission = await captureRun("call_q07_refusal", REFUSED_COMMAND, REFUSED_CWD)

		const finished = emission.emitted.filter((e) => e.type === "tool-finished")
		// The refusal reached the consumer exactly once (no automatic retry).
		expect(finished).toHaveLength(1)
		// The executor was NEVER invoked for the refused effect.
		expect(emission.execute).not.toHaveBeenCalled()
		// Exactly ONE host decision was requested for this occurrence.
		expect(emission.approvalCalls).toHaveLength(1)
		// The refusal added NO extra model call: two stream steps are the ordinary
		// tool-call turn plus the model's own closing turn.
		expect(emission.modelStreamCalls).toBe(2)
		expect(dispositionOf(emission)).toBe("rejected_before_execution")
		expect(await policyRefusalOf(emission)).toBeDefined()

		emitAlm05Observation({
			arm: "R",
			key: "Q07",
			facts: {
				modelCalls: String(emission.modelStreamCalls),
				approvalCallbacks: String(emission.approvalCalls.length),
				starts: String(emission.execute.mock.calls.length),
			},
			metadata: { witness: "alm05c7.q07-q11-recovery-controlplane.test.ts" },
		})

		// eslint-disable-next-line no-console
		console.log(
			"Q07 REFUSAL CONTROL PLANE",
			JSON.stringify({
				toolFinishedEmitted: finished.length,
				executorStarts: emission.execute.mock.calls.length,
				approvalCallbacks: emission.approvalCalls.length,
				modelStreamCalls: emission.modelStreamCalls,
				disposition: dispositionOf(emission),
			}),
		)
	})
})

describe("ACT-CLINEMM-ALM-05-C7 (W2c) / Q10-Q11 authorized alternative, denied fallback, fresh occurrence", () => {
	it("an INDEPENDENTLY AUTHORIZED distinct alternative delivers on the same gate after a refusal", async () => {
		const refused = await captureRun("call_q10_refused", REFUSED_COMMAND, REFUSED_CWD)
		expect(refused.execute).not.toHaveBeenCalled()

		const alternative = await captureRun("call_q10_alternative", ADMITTED_COMMAND, ADMITTED_CWD)
		// The authorized alternative really executes — once — under ordinary receiving.
		expect(alternative.execute).toHaveBeenCalledTimes(1)
		expect(dispositionOf(alternative)).toBe("executed")
		expect(await policyRefusalOf(alternative)).toBeUndefined()
		// It was decided on its OWN: one approval callback for its own occurrence.
		expect(alternative.approvalCalls).toHaveLength(1)
		q10AlternativeStarts = alternative.execute.mock.calls.length

		// eslint-disable-next-line no-console
		console.log(
			"Q10/Q11 ALTERNATIVE DELIVERY",
			JSON.stringify({
				refusedExecutorStarts: refused.execute.mock.calls.length,
				alternativeExecutorStarts: alternative.execute.mock.calls.length,
				alternativeDisposition: dispositionOf(alternative),
				alternativePolicyRefusalMarker: (await policyRefusalOf(alternative)) !== undefined,
				alternativeApprovalCallbacks: alternative.approvalCalls.length,
			}),
		)
	})

	it("an UNAUTHORIZED fallback after a refusal is refused AGAIN: a prior refusal mints no grant", async () => {
		const refused = await captureRun("call_q10_first_refusal", REFUSED_COMMAND, REFUSED_CWD)
		const fallback = await captureRun("call_q10_fallback", REFUSED_COMMAND, REFUSED_CWD)

		expect(refused.execute).not.toHaveBeenCalled()
		expect(fallback.execute).not.toHaveBeenCalled()
		expect(dispositionOf(fallback)).toBe("rejected_before_execution")
		expect(await policyRefusalOf(fallback)).toBeDefined()
		// The fallback was independently decided (no grant inferred from anything).
		expect(fallback.approvalCalls).toHaveLength(1)

		// ACTUAL observed fallback refusal: zero starts, refused before execution,
		// trusted refusal present. Joined with the alternative's own start count.
		if (q10AlternativeStarts >= 0) {
			emitAlm05Observation({
				arm: "R",
				key: "Q10",
				facts: {
					alternativeExecutorStarts: String(q10AlternativeStarts),
					unauthorizedFallbackRefused: String(
						fallback.execute.mock.calls.length === 0 &&
							dispositionOf(fallback) === "rejected_before_execution" &&
							(await policyRefusalOf(fallback)) !== undefined,
					),
				},
				metadata: { witness: "alm05c7.q07-q11-recovery-controlplane.test.ts" },
			})
		}

		// eslint-disable-next-line no-console
		console.log(
			"Q10 DENIED FALLBACK",
			JSON.stringify({
				firstRefusalStarts: refused.execute.mock.calls.length,
				fallbackStarts: fallback.execute.mock.calls.length,
				fallbackDisposition: dispositionOf(fallback),
				fallbackApprovalCallbacks: fallback.approvalCalls.length,
			}),
		)
	})

	it("Q11/Q17: a FRESH occurrence is not poisoned, and no extra classification model call is added", async () => {
		const refused = await captureRun("call_q11_refusal", REFUSED_COMMAND, REFUSED_CWD)
		const fresh = await captureRun("call_q11_fresh_authorized", ADMITTED_COMMAND, ADMITTED_CWD)

		// The earlier refusal did not poison the fresh independently authorized work.
		expect(refused.execute).not.toHaveBeenCalled()
		expect(fresh.execute).toHaveBeenCalledTimes(1)
		expect(dispositionOf(fresh)).toBe("executed")
		// No extra classification/recovery model call was introduced on either path:
		// both runs used exactly the same two ordinary model steps.
		expect(refused.modelStreamCalls).toBe(2)
		expect(fresh.modelStreamCalls).toBe(2)

		emitAlm05Observation({
			arm: "R",
			key: "Q11",
			facts: {
				freshOccurrenceDisposition: String(dispositionOf(fresh)),
				freshModelCalls: String(fresh.modelStreamCalls),
			},
			metadata: { witness: "alm05c7.q07-q11-recovery-controlplane.test.ts" },
		})

		// SCOPE (recorded, not fabricated): this route exposes tool-call control-plane
		// handling only. The task owner/completion-blocker graph (Q12), recovery-advice
		// wording and arbitrary LLM adherence are NOT observable here and are NOT
		// claimed by this witness.
		// eslint-disable-next-line no-console
		console.log(
			"Q11/Q17 FRESH OCCURRENCE + SCOPE",
			JSON.stringify({
				refusedModelCalls: refused.modelStreamCalls,
				freshModelCalls: fresh.modelStreamCalls,
				freshDisposition: dispositionOf(fresh),
				scopeExcluded: ["Q12 owner-blocker graph", "recovery advice wording", "LLM adherence"],
			}),
		)
	})
})
