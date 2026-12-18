/**
 * ACT-CLINEMM-VTK-AA-01-C3-C2 — E01-A authentic authorization and dispatch
 * correspondence witness
 *
 * Replaces the last mirrored authority from C3-C1. The C3-C1 witness
 * reconstructed the SdkController `resolveHostAuthorization` closure body in
 * the test. This witness drives the PRODUCTION-owned closure that the
 * `Controller` constructor registers:
 *
 *   buildSdkControllerResolveHostAuthorization   (REAL production factory,
 *     the exact factory the Controller constructor registers at
 *     `evaluateCommandToolApproval.resolveHostAuthorization`)
 *     -> buildSdkControllerPathAuthorityEvidence (REAL production factory,
 *        driven by the real `buildPathAuthorityEvidence` over the real
 *        filesystem / realpath)
 *     -> getCommandHostAuthorization            (REAL)
 *     -> resolveSessionHostAuthorization        (REAL, bound task override)
 *     -> stripRequiresApproval                  (REAL)
 *     -> applySeatbeltAuthorityEnvelope         (REAL)
 *   -> buildSdkControllerEvaluateCommandToolApproval (REAL callback factory)
 *   -> AgentRuntime.run                        (REAL SDK runtime)
 *     -> config.requestToolApproval
 *     -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *     -> AgentRuntime approval consumption
 *     -> prepared.tool.execute(...)             (COUNTED dispatch admission)
 *
 * The closure dependencies injected here are the SAME production inputs the
 * controller supplies, sourced from fixture state instead of the extension
 * host: persisted settings (StateManager), active session id (sessions),
 * bound override (SessionAutoApprovalStore), temporary external canonical
 * roots (the real backing-file resolver over a fixture backing file),
 * workspace paths (the extension host workspace API — infrastructure double
 * returning the real fixture workspace root), and the experimental sandbox
 * mode (env-derived production resolver value held in fixture state).
 *
 * No option carries a pre-decided verdict. Test doubles substitute ONLY the
 * model provider and the OS process behind the tool executor.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE. Dispatch admission only —
 * no OS process launch or live extension behaviour is claimed.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { SandboxMode } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { resolveActiveTemporaryExternalCanonicalRootsFromBackingFile } from "@shared/storage/temporaryExternalPathAuthorities"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SessionAutoApprovalStore } from "../session-auto-approval"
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
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c3c2-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c3c2-e01a-witness", "private": true }\n', "utf8")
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

function toolCallStep(toolCallId: string, input: unknown, toolName = "run_commands"): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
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
	toolName: string
	mode: string | undefined
	mandatorySeatbelt: boolean | undefined
	pathAuthorityEvidencePresent: boolean
	canonicalRoots: readonly string[] | undefined
	canonicalCwd: string | undefined
	evidenceCwd: string | null | undefined
	evidenceRoots: readonly string[] | undefined
	temporaryExternalCanonicalRoots: readonly string[] | undefined
	returnedToolInput: unknown
	operands: ReadonlyArray<{ operand: string; resolvedRealPath: string | null; contained: boolean; reason: string }>
	hasTempAuthorityEvidence: boolean
}

type DecisionRecord = {
	toolCallId: string | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	reason: string | undefined
	matchedRuleSource: string | undefined
	hasExecutionPlan: boolean
	mandatorySeatbeltExecution: boolean | undefined
}

type ExecutorInvocation = {
	toolCallId: string
	input: unknown
	context: AgentToolContext
}
function buildSeam(initial?: {
	sessionId?: string
	persisted?: AutoApprovalSettings
	sandboxMode?: SandboxMode
	/** Override the fixture workspace path source (infrastructure double). */
	workspacePaths?: ReadonlyArray<string>
	backingFileTemporaryRoots?: ReadonlyArray<{ path: string; expiresAt: string }>
}) {
	const store = new SessionAutoApprovalStore()
	const state = {
		sessionId: initial?.sessionId ?? "task-aa01-c3c2",
		persisted: initial?.persisted ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		sandboxMode: initial?.sandboxMode as SandboxMode | undefined,
	}
	// Fixture backing file for the REAL temporary-external-path resolver. The
	// production controller passes `<storageDataDir>/globalState.json`; the
	// witness points the same resolver at a fixture file inside the isolated
	// temp dir so no user storage is read or written.
	const backingFilePath = join(insideDir, `globalState-${Math.random().toString(36).slice(2)}.json`)
	if (initial?.backingFileTemporaryRoots !== undefined) {
		writeFileSync(
			backingFilePath,
			JSON.stringify({ clinemmTemporaryExternalPathAuthorities: initial.backingFileTemporaryRoots }),
			"utf8",
		)
	}
	const workspacePaths = initial?.workspacePaths ?? [workspaceRoot]

	const task = createTaskProxy(state.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)

	const authorizations: AuthorizationRecord[] = []
	const decisions: DecisionRecord[] = []

	// PRODUCTION-OWNED authorization closure (the single implementation the
	// SdkController constructor registers). Observations wrap the call; they
	// never alter its result.
	const productionResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => state.persisted,
		getSessionId: () => state.sessionId,
		getOverride: (sessionId) => store.getOverride(sessionId),
		resolveActiveTemporaryExternalCanonicalRoots: () =>
			resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({ backingFilePath }),
		buildPathAuthorityEvidence: (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				// ACT-CLINEMM-VTK-AA-01-C3-C3 (W0 extraction-timing correction):
				// the builder now reads the anchor through a GETTER at the
				// original post-await evaluation point.
				getLastKnownWorkspaceRoot: () => workspaceRoot,
				// Infrastructure double: the extension-host workspace API.
				getWorkspacePaths: async () => workspacePaths,
				getWorkspaceRoot: async () => workspaceRoot,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => state.sandboxMode,
	})

	const resolveHostAuthorization = async (toolName: string, requestInput: unknown) => {
		const resolved = await productionResolveHostAuthorization(toolName, requestInput)
		const auth = resolved.hostAuthorization
		authorizations.push({
			toolName,
			mode: auth.mode,
			mandatorySeatbelt: auth.mandatorySeatbelt,
			pathAuthorityEvidencePresent: auth.pathAuthorityEvidence !== undefined,
			canonicalRoots: auth.pathAuthorityEvidence?.roots,
			canonicalCwd: auth.pathAuthorityEvidence?.cwd ?? undefined,
			evidenceCwd: auth.pathAuthorityEvidence?.cwd ?? undefined,
			evidenceRoots: auth.pathAuthorityEvidence?.roots,
			temporaryExternalCanonicalRoots: auth.temporaryExternalCanonicalRoots,
			returnedToolInput: resolved.toolInput,
			operands: (auth.pathAuthorityEvidence?.operands ?? []).map((o) => ({
				operand: o.operand,
				resolvedRealPath: o.resolvedRealPath,
				contained: o.contained,
				reason: o.reason,
			})),
			hasTempAuthorityEvidence: auth.tempAuthorityEvidence !== undefined,
		})
		return resolved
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
				reason: result.decision?.reason,
				matchedRuleSource: result.decision?.matchedRuleSource,
				hasExecutionPlan: result.executionPlan !== undefined,
				mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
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

	// The job-control capability (`cancel_command`) is a real command tool
	// (isCommandTool) that routes through the dedicated hard-deny path. Its
	// executor is a separate counter so a deny can be proven by zero
	// invocations of THIS tool.
	const cancelInvocations: ExecutorInvocation[] = []
	const cancelExecutor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		cancelInvocations.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			input,
			context,
		})
		return { output: "cancelled" }
	})
	const cancelTool = {
		name: "cancel_command",
		description: "Cancel a running command job",
		inputSchema: { type: "object" },
		execute: cancelExecutor,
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
		cancelInvocations,
		cancelExecutor,
		cancelTool,
	}
}

function buildRuntime(seam: ReturnType<typeof buildSeam>, steps: Array<() => AgentModelEvent[]>): AgentRuntime {
	return new AgentRuntime({
		sessionId: seam.state.sessionId,
		agentId: "agent-aa01-c3c2",
		conversationId: "conv-aa01-c3c2",
		model: new ScriptedModel(steps),
		tools: [seam.tool, seam.cancelTool],
		// The runtime calls requestToolApproval only when the resolved policy
		// disables auto-approval (agent-runtime.ts approval gate).
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.coordinator.handleRequestToolApproval(request),
	})
}

/**
 * Auto-dispatch witness helper.
 *
 * The runtime blocks on `requestToolApproval` when a manual approval is
 * needed. A named discriminator must fail FAST and NAMED when the policy
 * wrongly opens a manual pending instead of auto-dispatching — a bare
 * `await runtime.run(...)` would only time out. This helper races completion
 * against the first cline pending card and throws a named error carrying the
 * observed policy verdict (kind/source/reason) when the card appears.
 */
async function runExpectingAutoDispatch(
	runtime: AgentRuntime,
	seam: ReturnType<typeof buildSeam>,
	label: string,
): Promise<Awaited<ReturnType<AgentRuntime["run"]>>> {
	let settled = false
	const baselineMessages = seam.task.messageStateHandler.getClineMessages().length
	const runPromise = runtime.run(label)
	runPromise.then(
		() => {
			settled = true
		},
		() => {
			settled = true
		},
	)
	const pendingWatch = (async () => {
		while (!settled) {
			if (seam.task.messageStateHandler.getClineMessages().length > baselineMessages) {
				const last = seam.decisions[seam.decisions.length - 1]
				throw new Error(
					`UNEXPECTED_MANUAL_PENDING: an ordinary eligible command opened a manual approval card (decision kind=${last?.kind} source=${last?.source} reason=${last?.reason})`,
				)
			}
			await new Promise((resolve) => setTimeout(resolve, 5))
		}
		return undefined
	})()
	const result = await Promise.race([runPromise, pendingWatch])
	if (!result) {
		throw new Error("UNEXPECTED_MANUAL_PENDING: auto-dispatch did not complete")
	}
	return result
}
describe("ACT-CLINEMM-VTK-AA-01-C3-C2 E01-A authentic authorization and dispatch correspondence", () => {
	it("W1-REG: production Controller registers the extracted authorization closure (no inline mirror remains)", () => {
		const here = dirname(fileURLToPath(import.meta.url))
		const source = readFileSync(join(here, "..", "SdkController.ts"), "utf8")
		expect(source).toContain("resolveHostAuthorization: buildSdkControllerResolveHostAuthorization({")
		expect(source).not.toContain("resolveHostAuthorization: async (_toolName, requestInput) => {")
	})

	it("E01-A: DEFAULT manual base + bound task ALL + inside-workspace read-only command => allow, no own pending, exactly one runtime executor invocation", async () => {
		const seam = buildSeam()
		// persisted settings stay at the DEFAULT (manual) base; the task-scoped
		// override is the ONLY authority source.
		expect(seam.state.persisted).toBe(DEFAULT_AUTO_APPROVAL_SETTINGS)
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_e01a_read"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const result = await runExpectingAutoDispatch(runtime, seam, "read the fixture package.json head")

		// 1. Effective mode comes from the valid task override over the
		// persisted manual base; the production-owned evidence builder
		// preserved canonical workspace/path facts for this occurrence.
		expect(seam.authorizations).toHaveLength(1)
		const auth = seam.authorizations[0]
		expect(auth.toolName).toBe("run_commands")
		expect(auth.mode).toBe("all")
		expect(auth.mandatorySeatbelt).toBeUndefined()
		expect(auth.pathAuthorityEvidencePresent).toBe(true)
		expect(auth.canonicalRoots).toEqual([workspaceRoot])
		expect(auth.canonicalCwd).toBe(workspaceRoot)
		expect(auth.evidenceRoots).toEqual([workspaceRoot])
		expect(auth.evidenceCwd).toBe(workspaceRoot)
		expect(auth.temporaryExternalCanonicalRoots).toEqual([])
		// the fixture really lives inside the canonical workspace root
		expect(realpathSync(insideDir).startsWith(`${workspaceRoot}/`)).toBe(true)

		// 2. Actual policy verdict is allow from the real host allow-rule
		// path (NOT a test-injected grant); no own manual pending card; zero
		// operator responses (nothing was ever asked).
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			source: "host_mode_safe_only_rule",
			matchedRuleSource: "host_safe_head_path",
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
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(1)
	})

	it("E01-A-NEG manual base, no override: a real pending exists, zero executor invocations before the response, NO settles rejected with zero invocations", async () => {
		const seam = buildSeam()
		// no task-scoped override is bound: the store's canonical "no override"
		// value is "none" (the authority source is the persisted manual base).
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")

		const toolCallId = "tc_e01a_manual_no"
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
		expect(seam.authorizations[0]?.mode).toBe("manual")
		expect(seam.executor).toHaveBeenCalledTimes(0)

		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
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

	it("E01-A-YES manual base, no override, matching YES: exactly one executor invocation bound to the occurrence", async () => {
		const seam = buildSeam()

		const toolCallId = "tc_e01a_manual_yes"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const runPromise = runtime.run("read the fixture under manual mode with YES")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.executor).toHaveBeenCalledTimes(0)

		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		const result = await runPromise

		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		expect(result.status).toBe("completed")
	})
	it("P02-A: ALL + default persisted manual base + ordinary read-only shapes (head, ls, cat, grep) => one executor invocation each, distinct occurrences, no pending", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const shapes = [`head -20 ${pkgPath}`, `ls ${insideDir}`, `cat ${pkgPath}`, `grep -n "name" ${pkgPath} | head -20`]
		for (const [index, command] of shapes.entries()) {
			const toolCallId = `tc_p02a_${index}`
			const runtime = buildRuntime(seam, [toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
			const result = await runExpectingAutoDispatch(runtime, seam, `run shape ${index}`)
			expect(result.status).toBe("completed")
			expect(seam.decisions[index]?.kind).toBe("allow")
			expect(seam.decisions[index]?.approved).toBe(true)
			expect(seam.decisions[index]?.source).toBeDefined()
			expect(["host_mode_safe_only_rule", "host_mode_all", "host_mode_all_seatbelt_required"]).toContain(
				seam.decisions[index]?.source,
			)
			expect(seam.executorInvocations[index]?.toolCallId).toBe(toolCallId)
		}
		expect(seam.executor).toHaveBeenCalledTimes(shapes.length)
		expect(new Set(seam.executorInvocations.map((i) => i.toolCallId)).size).toBe(shapes.length)
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
	})

	it("P03-A: ALL + model requires_approval=true advisory hint => still allow, one invocation, no own pending", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_p03a_hint"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: true }),
			finishStep,
		])
		const result = await runExpectingAutoDispatch(runtime, seam, "hinted command")
		expect(result.status).toBe("completed")
		expect(seam.decisions[0]?.kind).toBe("allow")
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		// the advisory hint was stripped from the tool input the real callback consumed
		expect(JSON.stringify(seam.authorizations[0]?.returnedToolInput)).not.toContain("requires_approval")
	})

	it("P04-A/C-DENY-A: hard DENY under ALL (malformed cancel_command input) => refusal, zero invocations, no pending, ordinary response inert", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_p04a_deny"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, {}, "cancel_command"), finishStep])
		const result = await runtime.run("malformed cancel")
		expect(result.status).toBe("completed")
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({ toolCallId, approved: false, kind: "deny" })
		// no overridable approval UI was opened for a hard DENY
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		// a manual YES cannot override a hard DENY: nothing is pending and
		// neither executor ran
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(seam.cancelExecutor).toHaveBeenCalledTimes(0)
		expect(seam.executor).toHaveBeenCalledTimes(0)
	})
	it("P05-A: NonAnswer leaves the pending open and zero invocations; a later matching YES still yields exactly one invocation", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_p05a_nonanswer"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("non-answer then yes")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.executor).toHaveBeenCalledTimes(0)

		// a non-answer response does NOT settle the pending interaction
		expect(seam.coordinator.resolvePendingToolApproval("user typed something", "messageResponse")).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)

		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		const result = await runPromise
		expect(result.status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
	})

	it("P05-A/P09-A: after a settled rejection, a later YES for the settled interaction is inert and adds no invocation", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_p05a_settled"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("settled rejection then late YES")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		const result = await runPromise
		expect(result.status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)

		// duplicate / late responses on the settled interaction are inert
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
	})

	it("P08-A: stale task binding (override bound to another task) => no carried grant; ASK, pending, zero invocations", async () => {
		const seam = buildSeam({ sessionId: "task-new" })
		seam.store.setOverride("task-old", "all")
		const toolCallId = "tc_p08a_stale"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("stale override")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[0]?.kind).toBe("ask")
		expect(seam.authorizations[0]?.mode).toBe("manual")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		const result = await runPromise
		expect(result.status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)
	})

	it("P10-A: two distinct same-text occurrences each invoke the executor exactly once (no textual dedup)", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const command = `head -20 ${pkgPath}`
		const runtime = buildRuntime(seam, [
			toolCallStep("tc_p10a_a", { command, requires_approval: false }),
			toolCallStep("tc_p10a_b", { command, requires_approval: false }),
			finishStep,
		])
		const result = await runExpectingAutoDispatch(runtime, seam, "same text twice")
		expect(result.status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(2)
		expect(seam.executorInvocations.map((i) => i.toolCallId)).toEqual(["tc_p10a_a", "tc_p10a_b"])
		expect(seam.decisions).toHaveLength(2)
		expect(seam.decisions.every((d) => d.kind === "allow")).toBe(true)
	})

	it("P14-A/C-PATH-OUTSIDE-A: outside-workspace operand under ALL stays fail-closed (ASK) with zero invocations after NO", async () => {
		const outsideDir = mkdtempSync(join(workspaceRoot, "../../aa01c3c2-outside-"))
		const outsideFile = join(outsideDir, "secret.txt")
		writeFileSync(outsideFile, "outside\n", "utf8")
		try {
			const seam = buildSeam()
			seam.store.setOverride(seam.state.sessionId, "all")
			const toolCallId = "tc_p14a_outside"
			const runtime = buildRuntime(seam, [
				toolCallStep(toolCallId, { command: `cat ${outsideFile}`, requires_approval: false }),
				finishStep,
			])
			const runPromise = runtime.run("outside operand")
			await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
			expect(seam.decisions[0]?.kind).toBe("ask")
			expect(seam.executor).toHaveBeenCalledTimes(0)
			expect(
				seam.coordinator.resolvePendingToolApproval(
					undefined,
					"noButtonClicked",
					undefined,
					undefined,
					seam.coordinator.capturePendingApprovalRequestId(),
				),
			).toBe(true)
			const result = await runPromise
			expect(result.status).toBe("completed")
			expect(seam.executor).toHaveBeenCalledTimes(0)
		} finally {
			rmSync(outsideDir, { recursive: true, force: true })
		}
	})
	it("P16-A: a fresh subsequent occurrence after a rejection gets a NEW pending and one invocation on YES (no stale reply)", async () => {
		const seam = buildSeam()
		// occurrence 1: manual, rejected
		const first = buildRuntime(seam, [
			toolCallStep("tc_p16a_first", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const firstRun = first.run("first occurrence")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await firstRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)

		// occurrence 2: fresh identity, fresh pending
		const second = buildRuntime(seam, [
			toolCallStep("tc_p16a_second", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const secondRun = second.run("second occurrence")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(2))
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await secondRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations[0].toolCallId).toBe("tc_p16a_second")
	})

	it("P07-A: actual task-mode change and restore at the seam: ALL -> manual (ASK, pending, zero) -> ALL (allow, one invocation)", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const first = buildRuntime(seam, [
			toolCallStep("tc_p07a_first", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(first, seam, "all mode")).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.decisions[0]?.kind).toBe("allow")

		// restore the task binding to the manual base (no override)
		seam.store.setOverride(seam.state.sessionId, "none")
		const second = buildRuntime(seam, [
			toolCallStep("tc_p07a_second", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const secondRun = second.run("manual after restore")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[1]?.kind).toBe("ask")
		expect(seam.authorizations[1]?.mode).toBe("manual")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await secondRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)

		// restore ALL again: the next eligible occurrence auto-dispatches once
		seam.store.setOverride(seam.state.sessionId, "all")
		const third = buildRuntime(seam, [
			toolCallStep("tc_p07a_third", { command: `ls ${insideDir}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(third, seam, "all restored")).status).toBe("completed")
		expect(seam.decisions[2]?.kind).toBe("allow")
		expect(seam.executor).toHaveBeenCalledTimes(2)
		expect(seam.executorInvocations[1].toolCallId).toBe("tc_p07a_third")
	})

	it("C-SAFE-ONLY-A: persisted safe-only base (no override) allows a safe shape through the executor boundary with one invocation", async () => {
		const persisted = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
		}
		const seam = buildSeam({ persisted })
		const runtime = buildRuntime(seam, [
			toolCallStep("tc_csafe_only_a", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(runtime, seam, "safe-only")).status).toBe("completed")
		expect(seam.decisions[0]?.kind).toBe("allow")
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations[0].toolCallId).toBe("tc_csafe_only_a")
	})
})

// ---------------------------------------------------------------------------
// W2 — remaining correspondence rows at the authentic seam
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-VTK-AA-01-C3-C2 W2 correspondence rows (authentic seam)", () => {
	it("P04-B: ordinary run_commands catastrophic command under ALL => R5 hard-floor downgrade to ASK, pending, zero pre-response invocations; ordinary NO => zero", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_p04b_catastrophic"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: "rm -rf /", requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("catastrophic ordinary command under ALL")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		// the canonical R5 hard floor downgrades the ALL verdict; nothing launches
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]?.kind).toBe("ask")
		expect(seam.decisions[0]?.source).toBe("risk_hard_floor")
		expect(seam.decisions[0]?.approved).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await runPromise).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
	})

	it("P04-C: malformed run_commands input under ALL => fail-closed ASK (unknown_input), zero launch admission", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_p04c_malformed"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, {}), finishStep])
		const runPromise = runtime.run("malformed ordinary command input")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[0]?.kind).toBe("ask")
		expect(seam.decisions[0]?.source).toBe("unknown_input")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		// a NO response settles it; nothing executes
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await runPromise).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
	})
	it("P08-B/A2: task-identity epoch switch and teardown => no approval carry across active identity", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		// epoch 1: bound ALL grants one dispatch
		const first = buildRuntime(seam, [
			toolCallStep("tc_p08b_first", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(first, seam, "epoch 1")).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)

		// epoch 2: a NEW active session id — the old binding must not carry
		seam.state.sessionId = "task-epoch-2"
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")
		const second = buildRuntime(seam, [
			toolCallStep("tc_p08b_second", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const secondRun = second.run("epoch 2")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[1]?.kind).toBe("ask")
		expect(seam.authorizations[1]?.mode).toBe("manual")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await secondRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)

		// teardown: the active override is destroyed; returning to the old
		// identity does not resurrect the grant
		seam.state.sessionId = "task-aa01-c3c2"
		seam.store.clearActiveOverride()
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")
		const third = buildRuntime(seam, [
			toolCallStep("tc_p08b_third", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const thirdRun = third.run("after teardown")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(2))
		expect(seam.decisions[2]?.kind).toBe("ask")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await thirdRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations.map((i) => i.toolCallId)).toEqual(["tc_p08b_first"])
	})

	it("P09-B: duplicate/late responses after a settled YES are inert; at most one dispatch for the occurrence", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_p09b_dup"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("manual yes then duplicates")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await runPromise).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		// duplicate YES / late NO on the settled occurrence are inert
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
	})
	it("P11-B: pre-dispatch revocation wins for the next occurrence and never retroactively revokes an already-dispatched occurrence", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		// occurrence 1 dispatched under ALL
		const first = buildRuntime(seam, [
			toolCallStep("tc_p11b_first", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(first, seam, "before revocation")).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)

		// revocation before occurrence 2: the ALL grant is withdrawn
		seam.store.setOverride(seam.state.sessionId, "none")
		const second = buildRuntime(seam, [
			toolCallStep("tc_p11b_second", { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const secondRun = second.run("after revocation")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[1]?.kind).toBe("ask")
		expect(seam.authorizations[1]?.mode).toBe("manual")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		// NO settles rejected: still zero additional dispatch
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await secondRun).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(1)
		// the already-completed occurrence 1 was not retroactively cancelled
		expect(seam.executorInvocations.map((i) => i.toolCallId)).toEqual(["tc_p11b_first"])
	})

	it("P14-B/C-PATH-MISSING: missing in-workspace operand under ALL => realpath evidence fails closed (ASK host_workspace_realpath_authority), zero invocations", async () => {
		const missing = join(insideDir, "does-not-exist.txt")
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_p14b_missing"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `cat ${missing}`, requires_approval: false }),
			finishStep,
		])
		const runPromise = runtime.run("missing operand")
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.decisions[0]?.kind).toBe("ask")
		expect(seam.decisions[0]?.source).toBe("host_workspace_realpath_authority")
		// the real evidence operand record is bound to THAT operand and shows
		// the null resolution
		expect(seam.authorizations[0]?.operands).toHaveLength(1)
		expect(seam.authorizations[0]?.operands[0]?.operand).toBe(missing)
		expect(seam.authorizations[0]?.operands[0]?.resolvedRealPath).toBeNull()
		expect(seam.authorizations[0]?.operands[0]?.contained).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		expect((await runPromise).status).toBe("completed")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
	})

	it("P14-C: symlink escaping the workspace under ALL => canonical realpath containment refuses (ASK), zero invocations", async () => {
		const outsideDir = mkdtempSync(join(workspaceRoot, "../../aa01c3c2-symlink-"))
		const outsideFile = join(outsideDir, "secret.txt")
		writeFileSync(outsideFile, "outside\n", "utf8")
		const linkPath = join(insideDir, "escape-link.txt")
		try {
			const { symlinkSync } = require("node:fs") as typeof import("node:fs")
			symlinkSync(outsideFile, linkPath)
			const seam = buildSeam()
			seam.store.setOverride(seam.state.sessionId, "all")
			const toolCallId = "tc_p14c_symlink"
			const runtime = buildRuntime(seam, [
				toolCallStep(toolCallId, { command: `cat ${linkPath}`, requires_approval: false }),
				finishStep,
			])
			const runPromise = runtime.run("symlink escape")
			await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
			expect(seam.decisions[0]?.kind).toBe("ask")
			expect(seam.decisions[0]?.source).toBe("host_workspace_realpath_authority")
			const operand = seam.authorizations[0]?.operands[0]
			expect(operand?.operand).toBe(linkPath)
			expect(operand?.resolvedRealPath).toBe(realpathSync(outsideFile))
			expect(operand?.contained).toBe(false)
			expect(seam.executor).toHaveBeenCalledTimes(0)
			expect(
				seam.coordinator.resolvePendingToolApproval(
					undefined,
					"noButtonClicked",
					undefined,
					undefined,
					seam.coordinator.capturePendingApprovalRequestId(),
				),
			).toBe(true)
			expect((await runPromise).status).toBe("completed")
			expect(seam.executor).toHaveBeenCalledTimes(0)
		} finally {
			try {
				const { unlinkSync } = require("node:fs") as typeof import("node:fs")
				unlinkSync(linkPath)
			} catch {
				// best effort
			}
			rmSync(outsideDir, { recursive: true, force: true })
		}
	})
	it("C-SEATBELT: sandboxMode seatbelt-experimental + ALL => conditional authority conserved (mandatorySeatbelt obligation), no broadening, one dispatch", async () => {
		const seam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_cseatbelt"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `head -20 ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		const result = await runExpectingAutoDispatch(runtime, seam, "seatbelt envelope")
		expect(result.status).toBe("completed")
		const auth = seam.authorizations[0]
		expect(auth?.mode).toBe("all")
		expect(auth?.mandatorySeatbelt).toBe(true)
		expect(seam.decisions[0]?.kind).toBe("allow")
		expect(seam.decisions[0]?.source).toBe("host_mode_all_seatbelt_required")
		expect(seam.decisions[0]?.mandatorySeatbeltExecution).toBe(true)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
	})

	it("C-MKTEMP-EVIDENCE-SCOPE: fact construction is command-tool scoped — cancel path has no eager mktemp probe; explicit /usr/bin/mktemp binds host evidence", async () => {
		// cancel path: valid jobId under ALL => allow, no temp evidence probing
		const cancelSeam = buildSeam()
		cancelSeam.store.setOverride(cancelSeam.state.sessionId, "all")
		const cancelRuntime = buildRuntime(cancelSeam, [
			toolCallStep("tc_cmktemp_cancel", { jobId: "job-1" }, "cancel_command"),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(cancelRuntime, cancelSeam, "cancel scope")).status).toBe("completed")
		expect(cancelSeam.decisions[0]?.kind).toBe("allow")
		expect(cancelSeam.authorizations[0]?.hasTempAuthorityEvidence).toBe(false)

		// explicit slash-prefixed mktemp under ALL => host temp authority evidence produced
		const mktempSeam = buildSeam()
		mktempSeam.store.setOverride(mktempSeam.state.sessionId, "all")
		const mktempRuntime = buildRuntime(mktempSeam, [
			toolCallStep("tc_cmktemp_explicit", { command: "/usr/bin/mktemp", requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(mktempRuntime, mktempSeam, "mktemp scope")).status).toBe("completed")
		expect(mktempSeam.authorizations[0]?.hasTempAuthorityEvidence).toBe(true)
	})

	it("A7-B: canonical fact binding for the actual occurrence/operand/root/cwd (contained=true), and a STALE persisted temporary root cannot authorize an outside operand", async () => {
		// 1. real operand evidence bound to the exact operand/root/cwd
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const runtime = buildRuntime(seam, [
			toolCallStep("tc_a7b_inside", { command: `cat ${pkgPath}`, requires_approval: false }),
			finishStep,
		])
		expect((await runExpectingAutoDispatch(runtime, seam, "a7 inside")).status).toBe("completed")
		const auth = seam.authorizations[0]
		expect(auth?.canonicalRoots).toEqual([workspaceRoot])
		expect(auth?.canonicalCwd).toBe(workspaceRoot)
		expect(auth?.operands).toHaveLength(1)
		expect(auth?.operands[0]).toMatchObject({
			operand: pkgPath,
			resolvedRealPath: realpathSync(pkgPath),
			contained: true,
			reason: "resolved-and-contained",
		})
		expect(seam.decisions[0]?.kind).toBe("allow")
		expect(seam.executor).toHaveBeenCalledTimes(1)

		// 2. adversarial: an EXPIRED persisted temporary external path authority
		// (stale fact) must not authorize an outside operand
		const outsideDir = mkdtempSync(join(workspaceRoot, "../../aa01c3c2-stale-root-"))
		const outsideFile = join(outsideDir, "secret.txt")
		writeFileSync(outsideFile, "outside\n", "utf8")
		try {
			const staleSeam = buildSeam({
				backingFileTemporaryRoots: [{ path: outsideDir, expiresAt: new Date(Date.now() - 60_000).toISOString() }],
			})
			staleSeam.store.setOverride(staleSeam.state.sessionId, "all")
			const staleRun = buildRuntime(staleSeam, [
				toolCallStep("tc_a7b_stale", { command: `cat ${outsideFile}`, requires_approval: false }),
				finishStep,
			])
			const stalePromise = staleRun.run("a7 stale temp root")
			await vi.waitFor(() => expect(staleSeam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
			expect(staleSeam.authorizations[0]?.temporaryExternalCanonicalRoots).toEqual([])
			expect(staleSeam.decisions[0]?.kind).toBe("ask")
			expect(staleSeam.decisions[0]?.source).toBe("host_workspace_realpath_authority")
			expect(staleSeam.executor).toHaveBeenCalledTimes(0)
			expect(
				staleSeam.coordinator.resolvePendingToolApproval(
					undefined,
					"noButtonClicked",
					undefined,
					undefined,
					staleSeam.coordinator.capturePendingApprovalRequestId(),
				),
			).toBe(true)
			expect((await stalePromise).status).toBe("completed")
			expect(staleSeam.executor).toHaveBeenCalledTimes(0)
		} finally {
			rmSync(outsideDir, { recursive: true, force: true })
		}
	})
})
