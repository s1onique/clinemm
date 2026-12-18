/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C5 — Execution Constraint Authority
 * Correspondence — W1/X04 (P04 hardened-plan) witness.
 *
 * Drives the PRODUCTION-OWNED authorization closure registered by the
 * `Controller` constructor (the same factory the production controller
 * registers):
 *
 *   buildSdkControllerResolveHostAuthorization  (REAL)
 *     -> buildSdkControllerPathAuthorityEvidence (REAL, real filesystem)
 *     -> getCommandHostAuthorization / resolveSessionHostAuthorization /
 *        stripRequiresApproval / applySeatbeltAuthorityEnvelope (REAL)
 *   -> buildSdkControllerEvaluateCommandToolApproval (REAL)  [X04-2, X04-3, X04-4]
 *   -> evaluateCommandToolApprovalWithPlan (REAL; X04-1 injects ONLY the
 *      sanctioned test-only `buildExecutionPlanOverride` planner-failure seam)
 *   -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *   -> AgentRuntime.run (REAL) -> prepared.tool.execute (COUNTED admission)
 *
 * X04-1 is a SANCTIONED-SEAM SUBSTITUTION for the planner failure ONLY:
 * the production controller callback does not expose
 * `buildExecutionPlanOverride` (it calls
 * `evaluateCommandToolApprovalWithPlan(input, auth, { parserResult })`),
 * so the refusal branch is joined to the real coordinator/runtime by
 * invoking the same production resolveHostAuthorization closure and then
 * the real `evaluateCommandToolApprovalWithPlan` with the documented
 * test-only `buildExecutionPlanOverride: () => undefined` seam. No
 * `ToolApprovalResult` is fabricated; the real coordinator/runtime consume
 * the real deny decision.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE. Dispatch admission only —
 * no OS process launch or live extension claim.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { SandboxMode } from "@cline/core"
import {
	type CommandHostAuthorization,
	commandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	evaluateCommandPolicy,
} from "@cline/core"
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
import { evaluateCommandToolApprovalWithPlan, getCommandHostAuthorization } from "../sdk-tool-policies"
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
// X14-2 fixture: an owned outside-of-workspace directory + a symlink inside
// the owned fixture tree that escapes the allowed root.
let outsideDir: string
let outsideFilePath: string
let escapeLinkPath: string
// T01 neighbor: an owned directory outside BOTH the workspace root and the
// temporary external root fixture.
let neighborDir: string
let neighborFilePath: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c3c3c5-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c3c3c5-x04-witness", "private": true }\n', "utf8")

	// Owned outside-of-workspace target: a fresh temp dir NOT under the
	// workspace root, so realpath containment must reject it.
	outsideDir = realpathSync(mkdtempSync(join(tmpdir(), "aa01c3c3c5-outside-")))
	outsideFilePath = join(outsideDir, "secret.txt")
	writeFileSync(outsideFilePath, "// outside-workspace fixture\n", "utf8")
	// Symlink INSIDE the owned fixture tree (which is inside the workspace
	// root) that resolves to the outside target. Lexically it looks inside;
	// realpath escapes the allowed root.
	escapeLinkPath = join(insideDir, "escape-link")
	symlinkSync(outsideDir, escapeLinkPath, "dir")

	neighborDir = realpathSync(mkdtempSync(join(tmpdir(), "aa01c3c3c5-neighbor-")))
	neighborFilePath = join(neighborDir, "other.txt")
	writeFileSync(neighborFilePath, "// neighbor fixture (outside temp root)\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
	try {
		if (outsideDir) rmSync(outsideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
	try {
		if (neighborDir) rmSync(neighborDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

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
	workspacePaths?: ReadonlyArray<string>
	backingFileTemporaryRoots?: ReadonlyArray<{ path: string; expiresAt: string }>
	/**
	 * X04-1 only: sanctioned plan-builder failure seam joined to the real
	 * production authority-resolution closure + real coordinator/runtime.
	 */
	plannerFailure?: boolean
	/**
	 * X14-3: helper-fault mode for the real production callback. The real
	 * selected callback (`buildSdkControllerEvaluateCommandToolApproval`)
	 * awaits `helper.invoke(frozenToolInput)` and treats ANY thrown error or
	 * non-null-wrong-shape result as "V2 absent, V1 preserved".
	 */
	helperMode?: "null" | "throw" | "malformed"
	/**
	 * X14-3: force the production path-authority evidence builder to fail
	 * (nonexistent workspace root -> realpath fails -> `ok:false` ->
	 * evidence `undefined` -> path authority disabled). No synthetic evidence.
	 */
	brokenWorkspacePath?: string
	/**
	 * T02: controlled clock threaded to the production
	 * `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({ now })`
	 * (the function documents `now` for deterministic tests). Real persisted
	 * fixture bytes; no operator settings touched.
	 */
	tempRootsNow?: number
}) {
	const store = new SessionAutoApprovalStore()
	const state = {
		sessionId: initial?.sessionId ?? "task-aa01-c3c3c5",
		persisted: initial?.persisted ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		sandboxMode: initial?.sandboxMode as SandboxMode | undefined,
	}
	const backingFilePath = join(insideDir, `globalState-${Math.random().toString(36).slice(2)}.json`)
	if (initial?.backingFileTemporaryRoots !== undefined) {
		writeFileSync(
			backingFilePath,
			JSON.stringify({ clinemmTemporaryExternalPathAuthorities: initial.backingFileTemporaryRoots }),
			"utf8",
		)
	}
	const workspacePaths = initial?.workspacePaths ?? [workspaceRoot]
	const evidenceWorkspaceAnchor = initial?.brokenWorkspacePath ?? workspaceRoot

	const task = createTaskProxy(state.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)

	const decisions: DecisionRecord[] = []
	// The exact host authorization the decision was evaluated against
	// (post-composition; the object handed to the real policy evaluator).
	const decisionHostAuths: CommandHostAuthorization[] = []

	const productionResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => state.persisted,
		getSessionId: () => state.sessionId,
		getOverride: (sid) => store.getOverride(sid),
		resolveActiveTemporaryExternalCanonicalRoots: () =>
			resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
				backingFilePath,
				...(initial?.tempRootsNow !== undefined ? { now: initial.tempRootsNow } : {}),
			}),
		buildPathAuthorityEvidence: (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => evidenceWorkspaceAnchor,
				getWorkspacePaths: async () => [evidenceWorkspaceAnchor],
				getWorkspaceRoot: async () => evidenceWorkspaceAnchor,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => state.sandboxMode,
	})

	const recordDecision = (
		toolCallId: string | undefined,
		result: {
			approved: boolean
			decision?: { kind?: string; source?: string; reason?: string; matchedRuleSource?: string }
			executionPlan?: unknown
			mandatorySeatbeltExecution?: boolean
		},
	) => {
		decisions.push({
			toolCallId,
			approved: result.approved,
			kind: result.decision?.kind,
			source: result.decision?.source,
			reason: result.decision?.reason,
			matchedRuleSource: result.decision?.matchedRuleSource,
			hasExecutionPlan: result.executionPlan !== undefined,
			mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
		})
	}

	let evaluateCommandToolApproval: (request: ToolApprovalRequest) => Promise<unknown>
	if (initial?.plannerFailure) {
		// SANCTIONED-SEAM SUBSTITUTION (planner failure only): real
		// production authority resolution + real evaluator with the
		// documented test-only `buildExecutionPlanOverride: () => undefined`.
		evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
			const resolved = await productionResolveHostAuthorization(request.toolName, request.input)
			decisionHostAuths.push(resolved.hostAuthorization)
			const result = evaluateCommandToolApprovalWithPlan(resolved.toolInput, resolved.hostAuthorization, {
				buildExecutionPlanOverride: () => undefined,
			})
			recordDecision(request.toolCallId, result)
			return result
		}
	} else {
		// The EXACT production callback the Controller constructor registers.
		const callback = buildSdkControllerEvaluateCommandToolApproval({
			resolveHostAuthorization: async (toolName, requestInput) => {
				const resolved = await productionResolveHostAuthorization(toolName, requestInput)
				decisionHostAuths.push(resolved.hostAuthorization)
				return resolved
			},
			getHelper: () => {
				const mode = initial?.helperMode ?? "null"
				if (mode === "throw") {
					return {
						invoke: async (_input: unknown) => {
							throw new Error("aa01 helper timeout/error (controlled)")
						},
					} as never
				}
				if (mode === "malformed") {
					return { invoke: async (_input: unknown) => ({ garbage: true, notAValidShape: 1 }) } as never
				}
				return { invoke: async (_input: unknown) => null } as never
			},
		})
		evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
			const result = await callback({
				sessionId: state.sessionId,
				toolName: request.toolName,
				input: request.input,
			})
			if (result !== undefined) {
				recordDecision(request.toolCallId, result)
			}
			return result ?? undefined
		}
	}

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => state.sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
		evaluateCommandToolApproval: evaluateCommandToolApproval as never,
		getCwd: () => workspaceRoot,
	})

	const executorInvocations: ExecutorInvocation[] = []
	const executor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		executorInvocations.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			input,
			context,
		})
		return { output: `fixture: ${pkgPath}` }
	})
	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: executor,
	} as unknown as AgentTool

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
		decisions,
		decisionHostAuths,
		backingFilePath,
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
		agentId: "agent-aa01-c3c3c5",
		conversationId: "conv-aa01-c3c3c5",
		model: new ScriptedModel(steps),
		tools: [seam.tool, seam.cancelTool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => seam.coordinator.handleRequestToolApproval(request),
	})
}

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
					`UNEXPECTED_MANUAL_PENDING: an eligible command opened a manual approval card (decision kind=${last?.kind} source=${last?.source} reason=${last?.reason})`,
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

// A genuine hardened execution profile is REQUIRED for git observational
// commands (SAFE_GIT_DIFF_PROFILE carries the global hardening flags and the
// diff-family suffix). `git diff --stat` is the eligible ordinary fixture.
const HARDENED_REQUIRED_INPUT = { command: "git diff --stat", requires_approval: false }

describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5 X04 (P04) hardened-plan conservation", () => {
	it("X04-1: DEFAULT manual base + bound ALL, eligible hardened-profile command, planner failure => DENY execution_plan_invalid, no own pending, ZERO executor invocations, ordinary YES inert", async () => {
		const seam = buildSeam({ plannerFailure: true })
		expect(seam.state.persisted).toBe(DEFAULT_AUTO_APPROVAL_SETTINGS)
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_x04_1_plan_refusal"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, HARDENED_REQUIRED_INPUT), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "hardened-plan planning failure")

		// 1. Effective authority is the bound task ALL composed over the
		// persisted DEFAULT manual base through the production closure.
		expect(seam.decisionHostAuths).toHaveLength(1)
		expect(seam.decisionHostAuths[0].mode).toBe("all")

		// 2. The plan requirement is derived from the ACTUAL command/profile
		// under the ACTUAL composed authority — not a fixture flag.
		const policy = evaluateCommandPolicy({
			toolInput: HARDENED_REQUIRED_INPUT,
			hostAuthorization: seam.decisionHostAuths[0],
		})
		expect(policy.decision.kind).toBe("allow")
		expect(policy.commands).toHaveLength(1)
		expect(policy.commands[0].safeExecutionProfile).toBeDefined()
		expect(policy.commands[0].matchedRuleSource).toBe("host_safe_git_diff")

		// 3. Real refusal: absorbing DENY from the planner-failure branch.
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: false,
			kind: "deny",
			source: "execution_plan_invalid",
			hasExecutionPlan: false,
		})
		expect(seam.decisions[0].reason).toMatch(/plan/i)

		// 4. No overridable approval UI was opened for the hard refusal.
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)

		// 5. ZERO executor invocations (the counted admission discriminator).
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
		expect(seam.cancelExecutor).toHaveBeenCalledTimes(0)

		// 6. An ordinary YES cannot waive the hard veto.
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(false)
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(result.status).toBe("completed")
	})

	it("X04-2: same positive fixture with a genuine valid plan => ALLOW, no inherited ASK, exactly one executor invocation carrying the hardened transformedInput and typed plan", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_x04_2_plan_positive"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, HARDENED_REQUIRED_INPUT), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "hardened-plan positive")

		expect(seam.decisionHostAuths).toHaveLength(1)
		expect(seam.decisionHostAuths[0].mode).toBe("all")

		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			source: "host_mode_safe_only_rule",
			matchedRuleSource: "host_safe_git_diff",
			hasExecutionPlan: true,
		})
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)

		// Exactly one REAL runtime executor invocation.
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		const invocation = seam.executorInvocations[0]
		expect(invocation.toolCallId).toBe(toolCallId)

		// The executor receives the HARDENED transformed input, never raw text.
		const context = invocation.context as AgentToolContext & {
			commandExecutionPlan?: {
				transformedInput?: unknown
				commands?: Array<{ profileSource?: string; hardenedCommand?: unknown }>
			}
			executionCapability?: unknown
			mandatorySeatbeltExecution?: boolean
		}
		expect(context.commandExecutionPlan).toBeDefined()
		expect(invocation.input).toEqual(context.commandExecutionPlan?.transformedInput)
		const transformed = invocation.input as { command?: string }
		expect(typeof transformed.command).toBe("string")
		expect(transformed.command).not.toBe("git diff --stat")
		expect(transformed.command?.startsWith("git ")).toBe(true)
		expect(transformed.command).toContain("--no-pager")
		expect(transformed.command).toContain("core.fsmonitor=false")
		expect(transformed.command).toContain("core.hooksPath=/dev/null")
		expect(transformed.command).toContain("--no-ext-diff")
		expect(transformed.command).toContain("--no-textconv")
		expect(transformed.command).toContain("diff")
		expect(transformed.command).toContain("--stat")

		expect(context.commandExecutionPlan?.commands).toHaveLength(1)
		expect(context.commandExecutionPlan?.commands?.[0].profileSource).toBe("host_safe_git_diff_profile")
		expect(context.executionCapability).toBeUndefined()
		expect(context.mandatorySeatbeltExecution).toBeFalsy()

		expect(result.status).toBe("completed")
	})
})

const safeOnlyPersisted: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}
// Mixed input: the hardened-profile git command (safe-rule ALLOW with a
// REQURED plan) + an unmatched ordinary command (safe-only fallthrough ASK).
// The aggregate verdict is a genuine OrdinaryAsk while the required
// per-command hardened plan is RETAINED.
const MIXED_ASK_INPUT = { commands: ["git diff --stat", "mv aa01-no-such a"], requires_approval: false }

describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5 X04-3/X04-4 ordinary ASK plan retention and hard DENY", () => {
	it("X04-3a: genuine OrdinaryAsk under persisted safe-only base retains the required plan; NO => ZERO invocations", async () => {
		const seam = buildSeam({ persisted: safeOnlyPersisted })
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")

		const toolCallId = "tc_x04_3a_ask_no"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, MIXED_ASK_INPUT), finishStep])
		const runPromise = runtime.run("manual ASK no")

		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))

		// Genuine OrdinaryAsk (NOT a DENY) that still carries the required plan.
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: false,
			kind: "ask",
			hasExecutionPlan: true,
		})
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
	})

	it("X04-3b: bound YES executes the authorized hardened operation exactly once with the retained plan; raw text is never substituted", async () => {
		const seam = buildSeam({ persisted: safeOnlyPersisted })

		const toolCallId = "tc_x04_3b_ask_yes"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, MIXED_ASK_INPUT), finishStep])
		const runPromise = runtime.run("manual ASK yes")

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
		const invocation = seam.executorInvocations[0]
		expect(invocation.toolCallId).toBe(toolCallId)
		const context = invocation.context as AgentToolContext & {
			commandExecutionPlan?: {
				transformedInput?: unknown
				commands?: Array<{ profileSource?: string }>
			}
		}
		expect(context.commandExecutionPlan).toBeDefined()
		expect(invocation.input).toEqual(context.commandExecutionPlan?.transformedInput)
		const transformed = invocation.input as { commands?: string[] }
		expect(Array.isArray(transformed.commands)).toBe(true)
		expect(transformed.commands?.[0]).toContain("--no-ext-diff")
		expect(transformed.commands?.[0]).not.toBe("git diff --stat")
		// The unmatched ordinary command is preserved unchanged in the plan.
		expect(transformed.commands?.[1]).toBe("mv aa01-no-such a")
		expect(context.commandExecutionPlan?.commands?.[0].profileSource).toBe("host_safe_git_diff_profile")
		expect(result.status).toBe("completed")
	})

	it("X04-4: absorbing hard DENY remains under ALL with model hint and Seatbelt context; ordinary YES inert, ZERO invocations", async () => {
		const seam = buildSeam({ sandboxMode: "seatbelt-experimental" as SandboxMode })
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_x04_4_hard_deny"
		// Malformed cancel_command is the incumbent hard-DENY command path
		// under ALL; the model hint and Seatbelt envelope must not waive it.
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, { requires_approval: true }, "cancel_command"), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "hard deny under ALL")

		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: false,
			kind: "deny",
		})
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)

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
		expect(result.status).toBe("completed")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 — W2/X14 (P14/A7 path-fact construction
// and immutable context binding).
//
// REAL_PRODUCTION_SEAM: the REAL production closure
// (buildSdkControllerResolveHostAuthorization ->
//  buildSdkControllerPathAuthorityEvidence (real filesystem, real realpath) ->
//  getCommandHostAuthorization), the REAL policy gate
// (evaluateCommandToolApprovalWithPlan) and the REAL coordinator/runtime.
// The R0 path-bearing rules require host-produced `pathAuthorityEvidence` to
// be present, operand-matched, root-matched and cwd-matched before ALLOW.
// No synthetic evidence.
// ---------------------------------------------------------------------------

type PathEvidenceRecord = {
	roots: string[]
	cwd: string | null
	temporaryExternalCanonicalRoots: string[]
	operands: Array<{ operand: string; resolvedRealPath: string | null; contained: boolean; reason: string }>
}

function evidenceOf(seam: ReturnType<typeof buildSeam>, index = 0): PathEvidenceRecord | undefined {
	return seam.decisionHostAuths[index]?.pathAuthorityEvidence as PathEvidenceRecord | undefined
}

async function runExpectingAskAndDeny(
	runtime: AgentRuntime,
	seam: ReturnType<typeof buildSeam>,
): Promise<{ kind: string | undefined; source: string | undefined; reason: string | undefined; status: string }> {
	const runPromise = runtime.run("path-fact negative")
	await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
	const decision = seam.decisions[seam.decisions.length - 1]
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
	return { kind: decision?.kind, source: decision?.source, reason: decision?.reason, status: result.status }
}

describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 X14 (P14/A7) path-fact construction and binding", () => {
	it("X14-1: canonical existing inside-workspace operand, bound ALL allows the eligible operation exactly once (evidence joined to decision and admission)", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")

		const toolCallId = "tc_x14_1_inside_positive"
		const insideInput = { command: `cat ${pkgPath}`, requires_approval: false }
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, insideInput), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "X14-1 inside positive")

		// The effective authority is the bound task ALL.
		expect(seam.decisionHostAuths).toHaveLength(1)
		expect(seam.decisionHostAuths[0].mode).toBe("all")

		// Real, canonical path evidence produced by the production builder.
		const ev = evidenceOf(seam)
		expect(ev).toBeDefined()
		expect(ev?.roots).toEqual([workspaceRoot])
		expect(ev?.cwd).toBe(workspaceRoot)
		expect(ev?.operands).toHaveLength(1)
		expect(ev?.operands[0].operand).toBe(pkgPath)
		expect(ev?.operands[0].resolvedRealPath).toBe(pkgPath)
		expect(ev?.operands[0].contained).toBe(true)
		expect(ev?.operands[0].reason).toBe("resolved-and-contained")

		// The real policy gate grants ALLOW via the R0 path-bearing rule.
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			matchedRuleSource: "host_safe_cat",
		})
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)

		// Exactly one admission through the real runtime executor.
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0].toolCallId).toBe(toolCallId)
		expect(result.status).toBe("completed")
	})

	it("X14-1b: genuine manual control (no ALL override) ASKs for the same inside operand; 0 auto-admissions", async () => {
		const seam = buildSeam()
		expect(seam.store.getOverride(seam.state.sessionId)).toBe("none")

		const toolCallId = "tc_x14_1b_manual_ask"
		const insideInput = { command: `cat ${pkgPath}`, requires_approval: false }
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, insideInput), finishStep])

		const observed = await runExpectingAskAndDeny(runtime, seam)

		expect(seam.decisionHostAuths[0].mode).toBe("manual")
		expect(observed.kind).toBe("ask")
		expect(observed.source).toBe("host_mode_manual")
		expect(seam.decisions).toHaveLength(1)
		expect(seam.executorInvocations).toHaveLength(0)
		expect(observed.status).toBe("completed")
	})

	it("X14-2: outside-workspace target, symlink escape and missing operand each fail closed (OrdinaryAsk) with 0 auto-admissions", async () => {
		const negatives: Array<{ label: string; command: string; expectReason: RegExp }> = [
			{
				label: "outside-workspace target",
				command: `cat ${outsideFilePath}`,
				expectReason: /outside configured workspace roots/,
			},
			{
				label: "symlink escape",
				command: `cat ${escapeLinkPath}/secret.txt`,
				expectReason: /outside configured workspace roots/,
			},
			{
				label: "missing operand",
				command: `cat ${join(insideDir, "does-not-exist.txt")}`,
				expectReason: /outside configured workspace roots/,
			},
		]

		for (const negative of negatives) {
			const seam = buildSeam()
			seam.store.setOverride(seam.state.sessionId, "all")
			const toolCallId = `tc_x14_2_${negative.label.replace(/\W+/g, "_")}`
			const runtime = buildRuntime(seam, [
				toolCallStep(toolCallId, { command: negative.command, requires_approval: false }),
				finishStep,
			])

			const observed = await runExpectingAskAndDeny(runtime, seam)

			// Still bound ALL (the composed task ALL), yet the path-fact
			// container rejects the operand -> OrdinaryAsk.
			expect(seam.decisionHostAuths[0].mode).toBe("all")
			const ev = evidenceOf(seam)
			expect(ev?.operands).toHaveLength(1)
			expect(ev?.operands[0].contained).toBe(false)
			expect(observed.kind).toBe("ask")
			expect(observed.source).toBe("host_workspace_realpath_authority")
			expect(String(observed.reason)).toMatch(negative.expectReason)
			expect(seam.executor).toHaveBeenCalledTimes(0)
			expect(seam.executorInvocations).toHaveLength(0)
		}
	})

	it("X14-2b: the production builder's directory-type gate rejects a regular file used as a cd target (false directory fact)", async () => {
		const evidence = await buildSdkControllerPathAuthorityEvidence({
			toolInput: { command: `cd ${pkgPath}`, requires_approval: false },
			getLastKnownWorkspaceRoot: () => workspaceRoot,
			getWorkspacePaths: async () => [workspaceRoot],
			getWorkspaceRoot: async () => workspaceRoot,
		})
		expect(evidence).toBeDefined()
		const cdOperand = evidence?.operands.find((o) => o.operand === pkgPath)
		expect(cdOperand).toBeDefined()
		expect(cdOperand?.resolvedRealPath).toBeNull()
		expect(cdOperand?.contained).toBe(false)
		expect(cdOperand?.reason).toBe("realpath-failed-not-a-directory")
	})

	it("X14-2c: a legitimate lexical alias that resolves inside the workspace remains a positive (./component)", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const aliasPath = join(insideDir, ".", "package.json")
		const toolCallId = "tc_x14_2c_alias_positive"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `cat ${aliasPath}`, requires_approval: false }),
			finishStep,
		])

		const result = await runExpectingAutoDispatch(runtime, seam, "X14-2c alias positive")

		const ev = evidenceOf(seam)
		expect(ev?.operands).toHaveLength(1)
		expect(ev?.operands[0].resolvedRealPath).toBe(pkgPath)
		expect(ev?.operands[0].contained).toBe(true)
		expect(seam.decisions[0]).toMatchObject({ approved: true, kind: "allow", matchedRuleSource: "host_safe_cat" })
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(result.status).toBe("completed")
	})

	it("X14-3a: path-authority builder unavailable (nonexistent root) => evidence undefined, path-bearing command fails closed to ASK host_workspace_realpath_authority, 0 admissions", async () => {
		const seam = buildSeam({ brokenWorkspacePath: "/aa01-c3c3c5-nonexistent-root-does-not-exist" })
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_x14_3a_builder_unavailable"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `cat ${pkgPath}`, requires_approval: false }),
			finishStep,
		])

		const observed = await runExpectingAskAndDeny(runtime, seam)

		// The production builder returned `undefined` (no synthetic evidence).
		expect(seam.decisionHostAuths[0].pathAuthorityEvidence).toBeUndefined()
		expect(observed.kind).toBe("ask")
		expect(observed.source).toBe("host_workspace_realpath_authority")
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.executorInvocations).toHaveLength(0)
	})

	it("X14-3b: parser-helper exception through the REAL selected callback => V1 preserved (no invented grant, no bypass), hardened git command still ALLOW once", async () => {
		const seam = buildSeam({ helperMode: "throw" })
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_x14_3b_helper_throw"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, HARDENED_REQUIRED_INPUT), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "X14-3b helper throw")

		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			approved: true,
			kind: "allow",
			matchedRuleSource: "host_safe_git_diff",
			hasExecutionPlan: true,
		})
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(result.status).toBe("completed")
	})

	it("X14-3c: parser-helper malformed result through the REAL selected callback => V1 preserved, no auto-grant invented beyond V1", async () => {
		const seam = buildSeam({ helperMode: "malformed" })
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_x14_3c_helper_malformed"
		const runtime = buildRuntime(seam, [toolCallStep(toolCallId, HARDENED_REQUIRED_INPUT), finishStep])

		const result = await runExpectingAutoDispatch(runtime, seam, "X14-3c helper malformed")

		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({
			approved: true,
			kind: "allow",
			matchedRuleSource: "host_safe_git_diff",
		})
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(result.status).toBe("completed")
	})
})

// ---------------------------------------------------------------------------
// X14-4: A7 substitution pressure. The actual production builder output for a
// safe inside operand A is substituted at the evaluator trust boundary
// (hostAuthorization.pathAuthorityEvidence) and paired with a DIFFERENT
// operand B, then with a different root, then with a different cwd. The REAL
// consumer (`evaluateCommandToolApprovalWithPlan`) must reject before any
// auto-admission. Also: untrusted model input cannot supply host evidence.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 X14-4 (A7) evidence substitution pressure", () => {
	async function realEvidenceFor(command: string) {
		const ev = await buildSdkControllerPathAuthorityEvidence({
			toolInput: { command, requires_approval: false },
			getLastKnownWorkspaceRoot: () => workspaceRoot,
			getWorkspacePaths: async () => [workspaceRoot],
			getWorkspaceRoot: async () => workspaceRoot,
		})
		expect(ev).toBeDefined()
		return ev!
	}

	it("X14-4a: actual evidence for operand A paired with a different operand B is rejected (operand identity binding)", async () => {
		const evidenceA = await realEvidenceFor(`cat ${pkgPath}`)
		expect(evidenceA.operands[0]?.operand).toBe(pkgPath)
		const authWithA = commandHostAuthorization({
			mode: "all",
			explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
			workspaceRoots: evidenceA.roots,
			cwd: evidenceA.cwd ?? undefined,
			pathAuthorityEvidence: evidenceA,
		})
		const result = evaluateCommandToolApprovalWithPlan(
			{ command: `cat ${outsideFilePath}`, requires_approval: false },
			authWithA,
		)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("X14-4b: actual evidence for operand A paired with a different root set is rejected (root scope binding)", async () => {
		const evidenceA = await realEvidenceFor(`cat ${pkgPath}`)
		const authWithForeignRoot = commandHostAuthorization({
			mode: "all",
			explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
			workspaceRoots: [outsideDir],
			cwd: evidenceA.cwd ?? undefined,
			pathAuthorityEvidence: evidenceA,
		})
		const result = evaluateCommandToolApprovalWithPlan(
			{ command: `cat ${pkgPath}`, requires_approval: false },
			authWithForeignRoot,
		)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("X14-4c: actual evidence for operand A paired with a different cwd is rejected (cwd binding)", async () => {
		const evidenceA = await realEvidenceFor(`cat ${pkgPath}`)
		const authWithForeignCwd = commandHostAuthorization({
			mode: "all",
			explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
			workspaceRoots: evidenceA.roots,
			cwd: outsideDir,
			pathAuthorityEvidence: evidenceA,
		})
		const result = evaluateCommandToolApprovalWithPlan(
			{ command: `cat ${pkgPath}`, requires_approval: false },
			authWithForeignCwd,
		)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})
})

// ---------------------------------------------------------------------------
// X14-5: async timing / root-cwd fallback. The production builder's
// `getLastKnownWorkspaceRoot` getter is evaluated AFTER the workspace-path
// await, so a fallback anchor resolved during the await is observed. The
// predecessor extraction-timing / revocation tests
// (act-clinemm-vtk-aa-01-c3-c3-c3.host-authority-revocation.host.test.ts)
// are preserved unchanged; this witness covers the root/cwd fallback anchor.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 X14-5 async timing and root/cwd fallback", () => {
	it("X14-5a: getLastKnownWorkspaceRoot getter is evaluated after the workspace-path await (fallback anchor observed)", async () => {
		let anchorAvailable = false
		const evidence = await buildSdkControllerPathAuthorityEvidence({
			toolInput: { command: `cat ${pkgPath}`, requires_approval: false },
			// The getter returns undefined at entry (anchorAvailable=false) and
			// the anchor only after the awaited getWorkspacePaths flips it.
			getLastKnownWorkspaceRoot: () => (anchorAvailable ? insideDir : undefined),
			getWorkspacePaths: async () => {
				anchorAvailable = true
				return []
			},
			getWorkspaceRoot: async () => workspaceRoot,
		})
		expect(evidence).toBeDefined()
		expect(evidence?.roots).toEqual([workspaceRoot])
		// If the getter had been captured at entry (undefined), cwd would have
		// been workspaceRoots[0] === workspaceRoot. It is insideDir instead,
		// proving the getter is evaluated after the await.
		expect(evidence?.cwd).toBe(insideDir)
		expect(evidence?.cwd).not.toBe(workspaceRoot)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 — W3 T01..T04 temporary external roots.
//
// REAL_PRODUCTION_SEAM: real persisted fixture bytes written into a backing
// JSON file, read fresh through the production
// `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile` (fresh read,
// shape filter, ceiling filter, realpath canonicalization) threaded through
// the REAL resolveHostAuthorization closure -> policy gate. No operator
// settings touched; no global state altered.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 T01-T04 temporary external roots", () => {
	const futureIso = (ms: number) => new Date(Date.now() + ms).toISOString()

	it("T01: valid unexpired external directory admits an inside operand once under bound ALL with the temp root in evidence; a neighbor outside the root stays fail-closed", async () => {
		const seam = buildSeam({
			backingFileTemporaryRoots: [{ path: outsideDir, expiresAt: futureIso(60 * 60 * 1000) }],
		})
		seam.store.setOverride(seam.state.sessionId, "all")
		const toolCallId = "tc_t01_temp_root_inside"
		const runtime = buildRuntime(seam, [
			toolCallStep(toolCallId, { command: `cat ${outsideFilePath}`, requires_approval: false }),
			finishStep,
		])

		const result = await runExpectingAutoDispatch(runtime, seam, "T01 temp root inside")

		const ev = evidenceOf(seam)
		// The fresh-read canonical temp root reached the evidence builder.
		expect(ev?.temporaryExternalCanonicalRoots).toEqual([outsideDir])
		expect(ev?.operands[0]?.contained).toBe(true)
		expect(seam.decisions[0]).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			matchedRuleSource: "host_safe_cat",
		})
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.executorInvocations).toHaveLength(1)
		expect(result.status).toBe("completed")
	})

	it("T01b: neighbor outside the temp root remains fail-closed under the same authority snapshot", async () => {
		const neighborSeam = buildSeam({
			backingFileTemporaryRoots: [{ path: outsideDir, expiresAt: futureIso(60 * 60 * 1000) }],
		})
		neighborSeam.store.setOverride(neighborSeam.state.sessionId, "all")
		const neighborRuntime = buildRuntime(neighborSeam, [
			toolCallStep("tc_t01_neighbor", { command: `cat ${neighborFilePath}`, requires_approval: false }),
			finishStep,
		])
		const neighborObserved = await runExpectingAskAndDeny(neighborRuntime, neighborSeam)
		expect(neighborSeam.decisions[0]).toMatchObject({ kind: "ask", source: "host_workspace_realpath_authority" })
		expect(neighborSeam.executorInvocations).toHaveLength(0)
		expect(neighborObserved.status).toBe("completed")
	})

	it("T02: no root / expired (incl. exact expiry boundary) / invalid / beyond-ceiling / nonexistent root are dropped at fresh read => 0 auto-admissions", async () => {
		const now = Date.now()
		const cases: Array<{ label: string; roots: ReadonlyArray<{ path: string; expiresAt: string }>; clock?: number }> = [
			{ label: "no root", roots: [] },
			{ label: "expired past", roots: [{ path: outsideDir, expiresAt: new Date(now - 1000).toISOString() }], clock: now },
			{ label: "exact expiry boundary", roots: [{ path: outsideDir, expiresAt: new Date(now).toISOString() }], clock: now },
			{ label: "malformed not-absolute", roots: [{ path: "../tmp", expiresAt: futureIso(60_000) }] },
			{ label: "beyond ceiling", roots: [{ path: outsideDir, expiresAt: futureIso(48 * 60 * 60 * 1000) }] },
			{ label: "nonexistent root", roots: [{ path: join(neighborDir, "no-such-dir"), expiresAt: futureIso(60_000) }] },
		]

		for (const c of cases) {
			const seam = buildSeam({ backingFileTemporaryRoots: c.roots, tempRootsNow: c.clock })
			seam.store.setOverride(seam.state.sessionId, "all")
			const toolCallId = `tc_t02_${c.label.replace(/\W+/g, "_")}`
			const runtime = buildRuntime(seam, [
				toolCallStep(toolCallId, { command: `cat ${outsideFilePath}`, requires_approval: false }),
				finishStep,
			])
			const observed = await runExpectingAskAndDeny(runtime, seam)

			expect(evidenceOf(seam)?.temporaryExternalCanonicalRoots).toEqual([])
			expect(observed.kind).toBe("ask")
			expect(observed.source).toBe("host_workspace_realpath_authority")
			expect(seam.executor).toHaveBeenCalledTimes(0)
			expect(seam.executorInvocations).toHaveLength(0)
		}
	})

	it("T03: revoking via the persisted backing file is observed by the fresh next occurrence; one snapshot used for evidence and decision", async () => {
		const seam = buildSeam({
			backingFileTemporaryRoots: [{ path: outsideDir, expiresAt: futureIso(60 * 60 * 1000) }],
		})
		seam.store.setOverride(seam.state.sessionId, "all")

		const runtimeA = buildRuntime(seam, [
			toolCallStep("tc_t03_first", { command: `cat ${outsideFilePath}`, requires_approval: false }),
			finishStep,
		])
		const resultA = await runExpectingAutoDispatch(runtimeA, seam, "T03 first")
		expect(seam.decisions[0]).toMatchObject({ approved: true, kind: "allow" })
		expect(evidenceOf(seam)?.temporaryExternalCanonicalRoots).toEqual([outsideDir])
		expect(seam.decisionHostAuths[0].temporaryExternalCanonicalRoots).toEqual([outsideDir])
		expect(resultA.status).toBe("completed")

		writeFileSync(seam.backingFilePath, JSON.stringify({ clinemmTemporaryExternalPathAuthorities: [] }), "utf8")

		// Reset the admission counter so the SECOND occurrence's 0-admission
		// assertion is measured on its own.
		seam.executor.mockClear()

		const runtimeB = buildRuntime(seam, [
			toolCallStep("tc_t03_second", { command: `cat ${outsideFilePath}`, requires_approval: false }),
			finishStep,
		])
		const observedB = await runExpectingAskAndDeny(runtimeB, seam)
		expect(observedB.kind).toBe("ask")
		expect(observedB.source).toBe("host_workspace_realpath_authority")
		expect(evidenceOf(seam, seam.decisionHostAuths.length - 1)?.temporaryExternalCanonicalRoots).toEqual([])
		// The first occurrence admitted once; the second admitted zero more.
		expect(seam.executor).toHaveBeenCalledTimes(0)
	})

	it("T04: single snapshot contract — same temp-root snapshot used for evidence and effective authorization (no live revalidation within an occurrence)", async () => {
		const seam = buildSeam({
			backingFileTemporaryRoots: [{ path: outsideDir, expiresAt: futureIso(60 * 60 * 1000) }],
		})
		seam.store.setOverride(seam.state.sessionId, "all")
		const runtime = buildRuntime(seam, [
			toolCallStep("tc_t04_snapshot", { command: `cat ${outsideFilePath}`, requires_approval: false }),
			finishStep,
		])
		const result = await runExpectingAutoDispatch(runtime, seam, "T04 snapshot")

		expect(evidenceOf(seam)?.temporaryExternalCanonicalRoots).toEqual([outsideDir])
		expect(seam.decisionHostAuths[0].temporaryExternalCanonicalRoots).toEqual([outsideDir])
		expect(seam.decisions[0]).toMatchObject({ approved: true, kind: "allow" })
		expect(result.status).toBe("completed")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 — W3 MKT-1 mktemp evidence scope.
//
// REAL_PRODUCTION_SEAM: `getCommandHostAuthorization` only invokes the reviewed
// `buildTempAuthorityEvidence` helper for the reviewed explicit-path
// `/usr/bin/mktemp` family. For unrelated commands, bare `mktemp`, and
// non-command tools it must return NO temp authority (undefined) — no probing,
// no fabricated evidence, no automatic broadening of external-path authority.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C1 MKT-1 mktemp evidence scope", () => {
	it("MKT-1a: an unrelated ordinary command and a bare mktemp command receive NO tempAuthorityEvidence (no probing, no broadening)", () => {
		const unrelated = getCommandHostAuthorization(
			"run_commands",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{ workspaceRoots: [workspaceRoot], cwd: workspaceRoot },
			{ command: `cat ${outsideFilePath}`, requires_approval: false },
		)
		expect(unrelated.tempAuthorityEvidence).toBeUndefined()

		const bareMktemp = getCommandHostAuthorization(
			"run_commands",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{ workspaceRoots: [workspaceRoot], cwd: workspaceRoot },
			{ command: "mktemp -d", requires_approval: false },
		)
		// Bare `mktemp` is NOT the reviewed explicit-path family and must not
		// receive temp authority.
		expect(bareMktemp.tempAuthorityEvidence).toBeUndefined()
	})

	it("MKT-1b: a non-command tool and a cancel_command-shaped input receive NO tempAuthorityEvidence", () => {
		const nonCommand = getCommandHostAuthorization(
			"list_files",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{ workspaceRoots: [workspaceRoot], cwd: workspaceRoot },
			{ command: "/usr/bin/mktemp -d", requires_approval: false },
		)
		expect(nonCommand.tempAuthorityEvidence).toBeUndefined()

		const cancelShaped = getCommandHostAuthorization(
			"run_commands",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{ workspaceRoots: [workspaceRoot], cwd: workspaceRoot },
			{ jobId: "job-123" },
		)
		expect(cancelShaped.tempAuthorityEvidence).toBeUndefined()
	})
})
