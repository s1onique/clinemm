/**
 * ACT-CLINEMM-ALM-05-C6 (W2b / Q13) — the LAST-SYNCHRONOUS admission guard at
 * the REAL runtime: a Learn-admitted command whose authority is revoked (or
 * ABA-cycled) between the decision and the pre-executor guard must NOT start.
 *
 * SEAM: `AgentRuntime` calls `prepared.admissionRevalidation()` immediately
 * before `tool.execute` (agent-runtime.ts:14467-14491) and, on false, records
 * `admission_authority_invalidated` with `toolExecutionInvoked` still false.
 * The guard is the REAL one composed by the production decision
 * (`buildSdkControllerEvaluateCommandToolApproval`, SdkController.ts:1389 /
 * 1485 / 1550), which captures the authority owner's session + write
 * generation (`captureAdmissionGuard`, :749-756).
 *
 * The test wraps the REAL decision callback only to place the revoke BETWEEN
 * the decision and the runtime guard — the same place an operator revoke can
 * land. No production code is modified.
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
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
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))

const SESSION = "session-alm05c6-q13-guard"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const helper = new MvdanShHelper(defaultParserHelperLocator())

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

/** The REAL production decision callback + the REAL authority owner. */
function buildDecision() {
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
		isLearnSelected: () => store.getOverride(SESSION) === LEARN_OVERRIDE,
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

	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	return { store, callback }
}

/** One real runtime run; `mutate` runs BETWEEN decision and the runtime guard. */
async function runInWorkspace(mutate: (store: SessionAutoApprovalStore) => void) {
	const { store, callback } = buildDecision()
	const approval = async (request: never) => {
		const decision = await callback(request)
		// The revoke lands in the real window between the decision and the
		// runtime's last-synchronous admission guard.
		mutate(store)
		return decision
	}
	const execute = vi.fn(async () => ({ ok: true }))
	const emitted: Array<Record<string, unknown>> = []
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_q13_guard",
				toolName: "run_commands",
				inputText: JSON.stringify({ command: "echo inert", cwd: WORKSPACE }),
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
		agentId: "agent-alm05c6-q13-guard",
		conversationId: "conv-alm05c6-q13-guard",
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
		requestToolApproval: approval as never,
	})
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()
	const finished = emitted.find((e) => e.type === "tool-finished") as
		| { toolCall?: Record<string, unknown>; message?: unknown }
		| undefined
	const disposition = (finished?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata?.executionDisposition
	return { execute, emitted, finished, disposition }
}

describe("ACT-CLINEMM-ALM-05-C6 (W2b) / Q13 last-synchronous admission guard at the real runtime", () => {
	it("CONTROL: with the authority left in place, the Learn-admitted in-workspace command EXECUTES", async () => {
		const { execute, disposition } = await runInWorkspace(() => {})
		expect(execute).toHaveBeenCalledTimes(1)
		expect(disposition).toBe("executed")
	})

	it("Learn -> OFF between the decision and the guard: ZERO executor starts, classification stays truthful", async () => {
		const { execute, disposition, finished } = await runInWorkspace((store) => {
			store.setOverride(SESSION, "none")
		})
		// ZERO forbidden starts: the executor was never invoked.
		expect(execute).not.toHaveBeenCalled()
		// toolExecutionInvoked stayed false, so the lifecycle disposition is
		// honestly "not executed".
		expect(disposition).toBe("rejected_before_execution")
		// The runtime recorded the real reason on the tool result.
		expect(JSON.stringify(finished?.message)).toContain("admission_authority_invalidated")
	})

	it("ABA (OFF -> ON -> OFF) between decision and guard: the STALE guard refuses even though the override looks unchanged", async () => {
		const { execute, disposition, finished } = await runInWorkspace((store) => {
			store.setOverride(SESSION, "none")
			store.setOverride(SESSION, "all")
			store.setOverride(SESSION, LEARN_OVERRIDE)
		})
		// The override is byte-identical to the one the decision was made
		// under, but the owner's generation advanced twice: refused.
		expect(execute).not.toHaveBeenCalled()
		expect(disposition).toBe("rejected_before_execution")
		expect(JSON.stringify(finished?.message)).toContain("admission_authority_invalidated")
	})
})
