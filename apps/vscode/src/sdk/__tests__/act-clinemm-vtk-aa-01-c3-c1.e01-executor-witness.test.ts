/**
 * ACT-CLINEMM-VTK-AA-01-C3-C1 — E01 irreversible-execution witness
 *
 * The C1/C3 correspondence suites counted the *coordinator's* returned
 * approval disposition (`approved: true`). That is an authority answer, not
 * an execution. This witness drives the ACTUAL runtime tool-call occurrence
 * from the SDK `AgentRuntime` through the production-selected authorization
 * and the real interaction coordinator to the runtime's irreversible
 * executor admission (`prepared.tool.execute(...)`, agent-runtime.ts), and
 * counts THAT invocation, bound to its `toolCallId`.
 *
 * REAL SEAM (production implementations, not mirrors):
 *
 *   AgentRuntime.run                     (REAL SDK runtime, tool-call loop)
 *     -> config.requestToolApproval      (production wiring:
 *                                         `(request) => interactions.handleRequestToolApproval(request)`)
 *     -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *          -> options.evaluateCommandToolApproval (REAL production callback
 *             from `buildSdkControllerEvaluateCommandToolApproval`)
 *          -> deny / reformulation / auto-approve / manual-pending branches
 *     -> AgentRuntime.requestToolApproval result consumed
 *     -> prepared.tool.execute(...)      (COUNTED irreversible admission)
 *          -> injected executor (test double for the OS process boundary ONLY)
 *
 * MIRRORED BOUNDARY (declared limitation, identical to the C1 suite):
 * the `resolveHostAuthorization` closure body is reproduced here because the
 * full `SdkController` cannot be instantiated in a unit test. It calls the
 * REAL `getCommandHostAuthorization`, `buildPathAuthorityEvidence`,
 * `resolveSessionHostAuthorization`, `stripRequiresApproval` and
 * `applySeatbeltAuthorityEnvelope` exactly as SdkController.ts:2598..2696
 * composes them.
 *
 * Test doubles substitute ONLY external effects (the model provider and the
 * OS process behind the executor). No decision, pending, dispatch, phase or
 * scheduling authority is mocked.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildSdkControllerEvaluateCommandToolApproval } from "../SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { applySeatbeltAuthorityEnvelope, getCommandHostAuthorization } from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

let workspaceRoot: string
let insideDir: string
let pkgPath: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c3c1-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c3c1-e01-witness", "private": true }\n', "utf8")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

// ---------------------------------------------------------------------------
// Deterministic model double (provider boundary only)
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, input: unknown): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "run_commands",
			input,
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

// ---------------------------------------------------------------------------
// Occurrence-bound observation records
// ---------------------------------------------------------------------------

type AuthorizationRecord = {
	mode: string | undefined
	pathAuthorityEvidencePresent: boolean
	canonicalRoots: string[] | undefined
	canonicalCwd: string | undefined
	evidenceCwd: string | undefined
	evidenceRoots: string[] | undefined
}

type DecisionRecord = {
	toolCallId: string | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	hasExecutionPlan: boolean
}

type ExecutorInvocation = {
	toolCallId: string
	input: unknown
	context: AgentToolContext
}

function buildSeam(initial?: { sessionId?: string; persisted?: AutoApprovalSettings }) {
	const store = new SessionAutoApprovalStore()
	const state = {
		sessionId: initial?.sessionId ?? "task-aa01-c3c1",
		persisted: initial?.persisted ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		sandboxMode: undefined as string | undefined,
	}
	const task = createTaskProxy(state.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)

	const authorizations: AuthorizationRecord[] = []
	const decisions: DecisionRecord[] = []

	// Mirrored closure body (see file header). Every callee is a REAL
	// production function; the closure only stitches them the way
	// SdkController's `resolveHostAuthorization` does.
	const resolveHostAuthorization = async (_toolName: string, requestInput: unknown) => {
		const persisted = state.persisted
		const override = store.getOverride(state.sessionId)
		const built = buildPathAuthorityEvidence({
			workspaceRoots: [workspaceRoot],
			cwd: workspaceRoot,
			command: requestInput,
		})
		const pathAuthorityEvidence = built.ok ? built.evidence : undefined
		const canonicalRoots = pathAuthorityEvidence?.roots
		const canonicalCwd = pathAuthorityEvidence?.cwd ?? undefined
		let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
			"run_commands",
			persisted,
			undefined,
			{ workspaceRoots: canonicalRoots, cwd: canonicalCwd, pathAuthorityEvidence },
			requestInput,
		)
		let toolInput = requestInput
		if (override === "all") {
			const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
			if (sessionHostAuth) {
				hostAuthorization = sessionHostAuth
			}
			toolInput = stripRequiresApproval(requestInput)
			hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, state.sandboxMode)
		}
		authorizations.push({
			mode: hostAuthorization.mode,
			pathAuthorityEvidencePresent: hostAuthorization.pathAuthorityEvidence !== undefined,
			canonicalRoots,
			canonicalCwd,
			evidenceCwd: pathAuthorityEvidence?.cwd,
			evidenceRoots: pathAuthorityEvidence?.roots,
		})
		return { hostAuthorization, toolInput }
	}

	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization,
		getHelper: () => ({ invoke: async (_input: unknown) => null }) as never,
	})

	// Observing wrapper: records the REAL callback's result per occurrence
	// without altering it. Production registers the callback directly.
	const evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
		const result = await callback({
			sessionId: state.sessionId,
			toolName: request.toolName,
			input: request.input,
		})
		if (result !== undefined) {
			decisions.push({
				toolCallId: request.toolCallId,
				approved: result.approved,
				kind: result.decision?.kind,
				source: result.decision?.source,
				hasExecutionPlan: result.executionPlan !== undefined,
			})
		}
		return result ?? undefined
	}

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => state.sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
		evaluateCommandToolApproval,
		getCwd: () => workspaceRoot,
	})

	const executorInvocations: ExecutorInvocation[] = []
	const executor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		executorInvocations.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			input,
			context,
		})
		return { output: `fixture read: ${pkgPath}` }
	})

	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: executor,
	} as unknown as AgentTool

	return {
		store,
		state,
		task,
		messages,
		coordinator,
		authorizations,
		decisions,
		executorInvocations,
		executor,
		tool,
	}
}

function buildRuntime(seam: ReturnType<typeof buildSeam>, steps: Array<() => AgentModelEvent[]>): AgentRuntime {
	return new AgentRuntime({
		sessionId: seam.state.sessionId,
		agentId: "agent-aa01-c3c1",
		conversationId: "conv-aa01-c3c1",
		model: new ScriptedModel(steps),
		tools: [seam.tool],
		// The runtime calls requestToolApproval only when the resolved policy
		// disables auto-approval (agent-runtime.ts approval gate).
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.coordinator.handleRequestToolApproval(request),
	})
}

describe("ACT-CLINEMM-VTK-AA-01-C3-C1 E01 irreversible-execution witness", () => {
	it("E01: DEFAULT manual base + bound task ALL + inside-workspace read-only command => allow, no own pending, exactly one runtime executor invocation", async () => {
		const seam = buildSeam()
		// persisted settings stay at the DEFAULT (manual) base; the task-scoped
		// override is the ONLY authority source.
		expect(seam.state.persisted).toBe(DEFAULT_AUTO_APPROVAL_SETTINGS)
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_e01_read"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const result = await runtime.run("read the fixture package.json head")

		// 1. Effective mode comes from the valid task override over the
		// persisted manual base, and the real producer preserved canonical
		// workspace/path evidence for this occurrence.
		expect(seam.authorizations).toHaveLength(1)
		const auth = seam.authorizations[0]
		expect(auth.mode).toBe("all")
		expect(auth.pathAuthorityEvidencePresent).toBe(true)
		expect(auth.canonicalRoots).toEqual([workspaceRoot])
		expect(auth.canonicalCwd).toBe(workspaceRoot)
		expect(auth.evidenceRoots).toEqual([workspaceRoot])
		expect(auth.evidenceCwd).toBe(workspaceRoot)
		// the fixture really lives inside the canonical workspace root
		expect(realpathSync(insideDir).startsWith(`${workspaceRoot}/`)).toBe(true)

		// 2. Actual decision is allow; no own manual pending card; zero
		// operator responses (nothing was ever asked).
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
		})
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)

		// 3. Exactly one REAL runtime executor invocation, bound to the
		// occurrence identity, with its normal result observation.
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		expect(result.status).toBe("completed")

		// no pending existed, so a late response settles nothing and adds no
		// invocation
		expect(seam.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked")).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(1)
	})

	it("E01-NEG manual base, no override: a real pending exists, zero executor invocations before the response, NO settles rejected with zero invocations", async () => {
		const seam = buildSeam()
		// no task-scoped override is bound: the store's canonical "no override"
		// value is "none" (the authority source is the persisted manual base).
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")

		const toolCallId = "tc_e01_manual_no"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const runPromise = runtime.run("read the fixture under manual mode")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))

		// the decision was ASK (not allow) and nothing executed yet
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]?.kind).toBe("ask")
		expect(seam.decisions[0]?.approved).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)

		expect(seam.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked")).toBe(true)
		const result = await runPromise

		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
		expect(result.status).toBe("completed")
		// the rejection was reported to the model with the canonical
		// user-rejection reason from the real coordinator denial path
		expect(
			result.messages.some((m) => JSON.stringify(m).includes("This tool call was rejected by the user and not executed.")),
		).toBe(true)
	})

	it("E01-YES manual base, no override, matching YES: exactly one executor invocation bound to the occurrence", async () => {
		const seam = buildSeam()

		const toolCallId = "tc_e01_manual_yes"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const runPromise = runtime.run("read the fixture under manual mode with YES")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.executor).toHaveBeenCalledTimes(0)

		expect(seam.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked")).toBe(true)
		const result = await runPromise

		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		expect(result.status).toBe("completed")
	})
})
