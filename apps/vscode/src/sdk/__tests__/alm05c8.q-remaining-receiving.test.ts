/**
 * ACT-CLINEMM-ALM-05-C8 (W3a) — the remaining Q01-Q17 receiving arms that the
 * C5-C7 rosters did NOT close:
 *
 *   Q06  COMMAND-ARRAY form (`{ commands: [ ... ] }`, the shape the model
 *        contract already exposes) through the REAL host gate. C7 exercised
 *        only the parallel-tool-call form, one `{command, cwd}` per call. The
 *        array form is ONE occurrence whose entries are evaluated per-command
 *        and AGGREGATED by the real lattice (`aggregateLattice`: any deny ->
 *        deny), so a refused entry refuses the WHOLE occurrence before any
 *        dispatch. Verified here on the real gate.
 *
 *   Q06b/Q06c  dispatch-knowledge applicability. The runtime's disposition
 *        union is CLOSED to `"executed" | "rejected_before_execution"`
 *        (sdk/packages/shared/src/agents/types.ts). There is no `unknown` or
 *        `partial` disposition on this route, and the translator MUST NOT
 *        synthesize one from absence ("no synthesis" rule). The executable
 *        boundary is therefore the ABSENCE guard, not an invented state.
 *
 *   Q12  the closed, actor-neutral recovery directive the typed refusal
 *        carries (`authorized_alternative_or_report_blocker`) plus the
 *        actor-neutral "report its missing capability to the task owner"
 *        wording — the ACTUAL owner/blocker projection in production. No
 *        fabricated owner graph: the projection is a pure string.
 *
 *   Q14  the model-facing typed projection (`formatPolicyRefusalMessage` /
 *        `formatUnknownHostPolicyDenialMessage`) — neutral, advice-only, no
 *        "ask/clarify with user" imperative and no approval card.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (scripted model, inert
 * executor, no OS process, no live provider call).
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import {
	createPolicyRefusal,
	formatPolicyRefusalMessage,
	formatUnknownHostPolicyDenialMessage,
	POLICY_REFUSAL_RECOVERY,
} from "@cline/shared"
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
const SESSION = "session-alm05c8-q-remaining"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
/** Out-of-workspace cwd: the real classifier reports a NON-avoidable class. */
const REFUSED_COMMAND = "ls /"
/** In-workspace cwd: the SAME real gate admits this neighbour. */
const ADMITTED_COMMAND = "echo inert"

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

async function loadAdapter() {
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): AgentEvent[] }
	}
	return new adapterModule.RuntimeEventAdapter()
}

interface ArrayEmission {
	readonly emitted: Array<Record<string, unknown>>
	readonly execute: ReturnType<typeof vi.fn>
	readonly approvalCalls: unknown[]
}

/**
 * Run ONE real assistant turn that requests a SINGLE `run_commands` call whose
 * input is the COMMAND-ARRAY form `{ commands: [...] }` — the shape the
 * model-facing contract already exposes. ONE toolCallId ⇒ ONE occurrence.
 */
async function captureArrayForm(commands: string[]): Promise<ArrayEmission> {
	const callback = realHostDecisionCallback()
	const approvalCalls: unknown[] = []
	const counted = async (request: never) => {
		approvalCalls.push(request)
		return callback(request)
	}
	const execute = vi.fn(async (_input: unknown) => ({ ran: true }))
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_q06_array",
				toolName: "run_commands",
				inputText: JSON.stringify({ commands }),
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
		agentId: "agent-alm05c8-q-array",
		conversationId: "conv-alm05c8-q-array",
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

// ACTUAL observed counts for the joined correspondence (never the manifest's
// expected values): the refused and the admitted array occurrence.
let q06RefusedStarts = -1

function dispositionOf(emitted: Array<Record<string, unknown>>): unknown {
	const finished = emitted.find((e) => e.type === "tool-finished") as
		| { toolCall?: { metadata?: Record<string, unknown> } }
		| undefined
	return finished?.toolCall?.metadata?.executionDisposition
}

describe("ACT-CLINEMM-ALM-05-C8 (W3a) / remaining Q arms", () => {
	it("Q06 COMMAND-ARRAY: a refused entry refuses the WHOLE occurrence before any dispatch", async () => {
		const emission = await captureArrayForm([REFUSED_COMMAND, ADMITTED_COMMAND])

		// ONE occurrence ⇒ the real lattice aggregates: any deny ⇒ deny ⇒ the
		// call is refused BEFORE execution. Nothing ran, so no false
		// "whole-batch not_executed" claim is made — it is literally true.
		expect(emission.execute).not.toHaveBeenCalled()
		expect(dispositionOf(emission.emitted)).toBe("rejected_before_execution")

		// The adapter carries the trusted typed refusal on the terminal event.
		const adapter = await loadAdapter()
		const finished = emission.emitted.find((e) => e.type === "tool-finished")
		const end = adapter.translate(finished).find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: { reason?: string; executed?: boolean } }
			| undefined
		expect(end?.policyRefusal).toBeDefined()
		expect(end?.policyRefusal?.executed).toBe(false)

		// the ACTUAL refused-occurrence executor count (consumed by the joined run)
		q06RefusedStarts = emission.execute.mock.calls.length

		// eslint-disable-next-line no-console
		console.log(
			"Q06 COMMAND-ARRAY (mixed)",
			JSON.stringify({
				executorCalls: emission.execute.mock.calls.length,
				disposition: dispositionOf(emission.emitted),
				policyRefusalReason: end?.policyRefusal?.reason,
			}),
		)
	})

	it("Q06 COMMAND-ARRAY positive: an all-admitted array executes the occurrence once", async () => {
		const emission = await captureArrayForm([ADMITTED_COMMAND])
		expect(emission.execute).toHaveBeenCalledTimes(1)
		expect(dispositionOf(emission.emitted)).toBe("executed")
		// ACTUAL observed counts for the joined correspondence: the refused
		// occurrence (captured above) and the admitted one (captured here).
		if (q06RefusedStarts >= 0) {
			emitAlm05Observation({
				arm: "R",
				key: "Q06",
				facts: {
					refusedExecutorStarts: String(q06RefusedStarts),
					admittedExecutorStarts: String(emission.execute.mock.calls.length),
				},
				metadata: { witness: "alm05c8.q-remaining-receiving.test.ts", form: "command-array" },
			})
		}
		// eslint-disable-next-line no-console
		console.log(
			"Q06 COMMAND-ARRAY (admitted)",
			JSON.stringify({
				executorCalls: emission.execute.mock.calls.length,
				disposition: dispositionOf(emission.emitted),
			}),
		)
	})

	it("Q06b/Q06c APPLICABILITY: absence of a dispatch disposition is opaque — never synthesized", () => {
		// The runtime disposition union is CLOSED to "executed" |
		// "rejected_before_execution". There is NO unknown/partial member on
		// this route, so the executable boundary is the ABSENCE guard.
		for (const toolName of ["run_commands", "execute_command"] as const) {
			const state = new MessageTranslatorState()
			translate(state, {
				type: "content_start",
				contentType: "tool",
				toolName,
				toolCallId: "call_absent",
				input: { commands: [ADMITTED_COMMAND] },
			} as AgentEvent)
			const messages = translate(state, {
				type: "content_end",
				contentType: "tool",
				toolName,
				toolCallId: "call_absent",
				output: "ok",
				// executionDisposition deliberately ABSENT
			} as AgentEvent)
			const row = messages.find((m) => m.say === "command") as unknown as
				| { commandExecutionDisposition?: unknown; policyRefused?: unknown }
				| undefined
			expect(row).toBeDefined()
			// No synthesis: the row carries no dispatch claim and no trusted
			// refusal (absence is not "not executed", and not "executed" either).
			expect(row?.commandExecutionDisposition).toBeUndefined()
			expect(row?.policyRefused).toBeUndefined()
			// ACTUAL observed opaque absence: neither a dispatch claim nor a
			// trusted refusal was synthesized from the missing disposition.
			//
			// ACT-CLINEMM-ALM-05-C10 (W2b): this absence measurement is NO LONGER
			// the producer for R:Q06b / R:Q06c — it emitted the same
			// `absent_is_opaque` fact for both cells on different tool names.
			// R:Q06b is now observed at the real scoped mixed-batch owner
			// (alm05c7.q06-mixed-batch-dispatch.test.ts) and R:Q06c at the real
			// already-started backgrounded state
			// (alm05c10.w2b.q06b-c.witness.test.ts). The assertions below are
			// kept unchanged: absence must still synthesize nothing.
			expect(row?.commandExecutionDisposition).toBeUndefined()
			expect(row?.policyRefused).toBeUndefined()
		}
	})

	it("Q12/Q14: the typed refusal carries the closed actor-neutral owner/blocker directive", () => {
		const refusal = createPolicyRefusal("authority_not_established")
		expect(refusal).toBeDefined()
		expect(refusal?.recovery).toBe(POLICY_REFUSAL_RECOVERY)
		emitAlm05Observation({
			arm: "R",
			key: "Q12",
			facts: { recoveryDirective: String(refusal?.recovery) },
			metadata: { witness: "alm05c8.q-remaining-receiving.test.ts" },
		})
		expect(POLICY_REFUSAL_RECOVERY).toBe("authorized_alternative_or_report_blocker")
		// The model-facing rendering is neutral advice: it names the task-owner
		// blocker report and NEVER asks an unspecified user or opens a card.
		const message = formatPolicyRefusalMessage(refusal as never)
		expect(message).toContain("report its missing capability to the task owner")
		expect(message).toContain("Continue only with independently authorized alternatives.")
		expect(message.toLowerCase()).not.toContain("clarify with user")
		expect(message.toLowerCase()).not.toContain("ask the user")
		// The unknown-host-denial rendering stays neutral too.
		const unknown = formatUnknownHostPolicyDenialMessage()
		expect(unknown).toContain("report its missing capability to the task owner")
		expect(unknown.toLowerCase()).not.toContain("clarify with user")
	})
})
