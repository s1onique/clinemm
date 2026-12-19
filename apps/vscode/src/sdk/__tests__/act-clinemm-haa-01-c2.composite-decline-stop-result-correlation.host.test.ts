/**
 * ACT-CLINEMM-HAA-01-C2 — Composite Decline, Explicit Stop and Result Correlation.
 *
 * Integrated production-seam witness built on the REAL composite route:
 *
 *   model-issued multi-occurrence batch
 *     -> REAL AgentRuntime.executeToolCalls (prepare-all sequentially, then
 *        execute by executionMode: sequential OR parallel group Promise.all)
 *     -> REAL createShellTool (real normalizeRunCommandsToolInput + strict zod
 *        validateInput)
 *     -> REAL SdkInteractionCoordinator occurrence-bound approval authority
 *     -> REAL webview response ingress (core/controller/task/askResponse)
 *     -> REAL TaskControl cancel ingress (SdkTaskControlCoordinator.cancelTask)
 *     -> REAL occurrence-bound tool-result part (toolCallId / isError)
 *     -> counted terminal executor (declared substitution; spawns nothing)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE.
 * Controlled substitutions (declared): scripted model transport; counted shell
 * executor (records the command, spawns nothing, returns distinct literals);
 * fixture `this` for SdkController prototype publisher and inert StateManager
 * reader; mocked @core/storage/disk.saveClineMessages.
 */
import { AgentRuntime } from "@cline/agents"
import { createShellTool } from "@cline/core"
import type { AgentModelEvent, AgentToolContext } from "@cline/shared"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
import { __resetV2CaptureForTests, v2CommandDigest } from "../v2-capture"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	ScriptedModel,
} from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

type ShellAdmission = {
	toolCallId: string
	command: unknown
	cwd: string
	context: AgentToolContext
}

type OutcomeRecord = { toolCallId: string; toolName: string; kind: string; reason?: string }

type ShellBatchRoute = {
	runtime: AgentRuntime
	admissions: ShellAdmission[]
	executor: ReturnType<typeof vi.fn>
	model: ScriptedModel
	outcomes: OutcomeRecord[]
	approvals: Array<{ toolCallId?: string; approved: boolean; hasAdmissionRevalidation: boolean }>
	guardCalls: Array<{ toolCallId?: string; value: boolean; epoch: number }>
}

type ExecutorControl = {
	/** Per-command await barrier invoked BEFORE the executor returns. */
	onCommand?: (command: string, context: AgentToolContext) => Promise<void> | void
}

type OutcomeControl = {
	/** Fires as each typed runtime outcome is reported (settlement order). */
	onOutcome?: (toolCallId: string) => void
}

/** One model step that emits SEVERAL tool-call occurrences in a single batch. */
function batchToolCallStep(
	calls: Array<{ toolCallId: string; input: unknown; toolName?: string }>,
): () => AgentModelEvent[] {
	return () => [
		...calls.map((c) => ({
			type: "tool-call-delta" as const,
			toolCallId: c.toolCallId,
			toolName: c.toolName ?? "run_commands",
			input: c.input,
		})),
		{ type: "finish" as const, reason: "tool-calls" as const },
	]
}

function buildShellBatchRuntime(
	seam: HostSeam,
	steps: Array<() => AgentModelEvent[]>,
	options: {
		toolExecution?: "sequential" | "parallel"
		executorControl?: ExecutorControl
		outcomeControl?: OutcomeControl
	} = {},
): ShellBatchRoute {
	const admissions: ShellAdmission[] = []
	const outcomes: OutcomeRecord[] = []
	const approvals: Array<{ toolCallId?: string; approved: boolean; hasAdmissionRevalidation: boolean }> = []
	const guardCalls: Array<{ toolCallId?: string; value: boolean; epoch: number }> = []
	const executor = vi.fn(async (command: unknown, cwd: string, context: AgentToolContext) => {
		const commandText = typeof command === "string" ? command : JSON.stringify(command)
		admissions.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			command,
			cwd,
			context,
		})
		await options.executorControl?.onCommand?.(commandText, context)
		return `out:${commandText}`
	})
	const tool = createShellTool(executor as never, { cwd: seam.workspaceRoot })
	const model = new ScriptedModel(steps)
	const config: Record<string, unknown> = {
		sessionId: seam.currentSessionId(),
		agentId: "agent-haa01-c2",
		conversationId: "conv-haa01-c2",
		model,
		tools: [tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: async (request: Parameters<typeof seam.coordinator.handleRequestToolApproval>[0]) => {
			const res = await seam.coordinator.handleRequestToolApproval(request)
			const origGuard = (res as { admissionRevalidation?: () => boolean }).admissionRevalidation
			approvals.push({
				toolCallId: request.toolCallId,
				approved: Boolean((res as { approved?: boolean }).approved),
				hasAdmissionRevalidation: typeof origGuard === "function",
			})
			if (typeof origGuard === "function") {
				;(res as { admissionRevalidation?: () => boolean }).admissionRevalidation = () => {
					const value = origGuard()
					guardCalls.push({ toolCallId: request.toolCallId, value, epoch: seam.minter.epoch })
					return value
				}
			}
			return res
		},
		hooks: {
			onToolRuntimeOutcome: ({
				toolCall,
				outcome,
			}: {
				toolCall: { toolCallId: string; toolName: string }
				outcome: { kind: string; reason?: string }
			}) => {
				outcomes.push({
					toolCallId: toolCall.toolCallId,
					toolName: toolCall.toolName,
					kind: outcome.kind,
					reason: outcome.reason,
				})
				options.outcomeControl?.onOutcome?.(toolCall.toolCallId)
			},
		},
	}
	if (options.toolExecution) config.toolExecution = options.toolExecution
	const runtime = new AgentRuntime(config as never)
	return { runtime, admissions, executor, model, outcomes, approvals, guardCalls }
}

const admissionsFor = (route: ShellBatchRoute, toolCallId: string): number =>
	route.admissions.filter((a) => a.toolCallId === toolCallId).length

function collectToolResultParts(
	runtime: AgentRuntime,
): Array<{ toolCallId?: string; isError?: boolean; output?: unknown }> {
	const toolMessages = runtime.snapshot().messages.filter((m) => m.role === "tool")
	return toolMessages.flatMap((m) =>
		m.content.filter((p) => (p as { type?: string }).type === "tool-result"),
	) as Array<{ toolCallId?: string; isError?: boolean; output?: unknown }>
}

const partFor = (
	parts: Array<{ toolCallId?: string; isError?: boolean; output?: unknown }>,
	toolCallId: string,
) => parts.find((p) => p.toolCallId === toolCallId)

/**
 * Bounded wait for the coordinator to publish a pending tool-approval owner for
 * `toolCallId` (optionally with a fresh identity distinct from `notId`).
 * A progressive wait — NOT a sleep used to prove ordering.
 */
async function waitForPendingOwner(
	seam: HostSeam,
	toolCallId: string,
	notId?: string,
): Promise<PendingApprovalOwner> {
	for (let guard = 0; guard < 4000; guard++) {
		const owner = seam.pendingApprovalOwner()
		if (owner && owner.toolCallId === toolCallId && (!notId || owner.approvalRequestId !== notId)) {
			return owner
		}
		await new Promise<void>((resolveTick) => setTimeout(resolveTick, 0))
	}
	throw new Error(`pending approval owner not observed for ${toolCallId}`)
}

/** Deliver a canonical bound YES/NO through the REAL webview response ingress. */
async function deliverOwnResponse(
	seam: HostSeam,
	responseType: "yesButtonClicked" | "noButtonClicked",
	approvalRequestId: string,
): Promise<void> {
	await seam.deliverIngressRequest(AskResponseRequest.create({ responseType, approvalRequestId }))
}

const commandOf = (adm: ShellAdmission): string =>
	typeof adm.command === "string" ? adm.command : JSON.stringify(adm.command)

/** Deterministic deferred (resolved explicitly by the witness, not by time). */
function deferred(): { promise: Promise<void>; resolve: () => void } {
	let resolve!: () => void
	const promise = new Promise<void>((r) => {
		resolve = r
	})
	return { promise, resolve }
}


describe("ACT-CLINEMM-HAA-01-C2 W0 — composite batch scheduling mode and effect ownership", () => {
	it("C2-CHECKPOINT: real two-occurrence batch runs the actual scheduler mode, admits each once with distinguishable results, occurrence-correlated", async () => {
		const seam = await buildHostSeam("task-haa01c2-checkpoint")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			const tcA = "tc_c2_ckpt_a"
			const tcB = "tc_c2_ckpt_b"
			const cmdA = `echo c2-ckpt-A-${seam.pkgPath}`
			const cmdB = `echo c2-ckpt-B-${seam.pkgPath}`
			// Default runtime toolExecution is "sequential" (agent-runtime.ts:2766).
			const route = buildShellBatchRuntime(
				seam,
				[
					batchToolCallStep([
						{ toolCallId: tcA, input: { commands: [cmdA] } },
						{ toolCallId: tcB, input: { commands: [cmdB] } },
					]),
					finishStep,
				],
				{ toolExecution: "sequential" },
			)
			const result = await route.runtime.run("c2 checkpoint batch")
			expect(result.status).toBe("completed")

			// Actual scheduler mode observed: default sequential -> both admitted once, in source order.
			expect(route.admissions.map((a) => a.toolCallId)).toEqual([tcA, tcB])
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(1)
			expect(commandOf(route.admissions[0])).toBe(cmdA)
			expect(commandOf(route.admissions[1])).toBe(cmdB)

			// Two distinguishable literal outcomes, each correlated to its own occurrence.
			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(2)
			const partA = partFor(parts, tcA)
			const partB = partFor(parts, tcB)
			expect(partA, "A_RESULT_PRESENT").toBeDefined()
			expect(partB, "B_RESULT_PRESENT").toBeDefined()
			expect(partA?.isError).toBeFalsy()
			expect(partB?.isError).toBeFalsy()
			expect(JSON.stringify(partA?.output)).toContain("c2-ckpt-A-")
			expect(JSON.stringify(partB?.output)).toContain("c2-ckpt-B-")
			expect(JSON.stringify(partA?.output)).not.toContain("c2-ckpt-B-")
		} finally {
			seam.cleanup()
		}
	})
})


describe("ACT-CLINEMM-HAA-01-C2 W1 — R09 real composite decline", () => {
	it("C2-R09a: two-occurrence batch; A pending ASK receives own NO -> 0 A effects + denied result; B independent own YES -> 1 B effect + B result; no A->B transfer", async () => {
		const seam = await buildHostSeam("task-haa01c2-r09a")
		try {
			const tcA = "tc_c2_r09a_A"
			const tcB = "tc_c2_r09a_B"
			const cmdA = `echo c2-r09a-A-${seam.pkgPath}`
			const cmdB = `echo c2-r09a-B-${seam.pkgPath}`
			const route = buildShellBatchRuntime(seam, [
				batchToolCallStep([
					{ toolCallId: tcA, input: { commands: [cmdA] } },
					{ toolCallId: tcB, input: { commands: [cmdB] } },
				]),
				finishStep,
			])
			const run = route.runtime.run("r09a composite decline")

			// A opens a genuine pending ASK (prepare(A) awaits approval; B not yet prepared).
			const ownerA = await waitForPendingOwner(seam, tcA)
			expect(ownerA.approvalRequestId).toBeDefined()
			expect(admissionsFor(route, tcA)).toBe(0)
			expect(admissionsFor(route, tcB)).toBe(0)
			expect(seam.decisions).toHaveLength(1)
			expect(seam.decisions[0]).toMatchObject({ toolCallId: tcA, kind: "ask" })

			// A receives its own NO through the real ingress.
			await deliverOwnResponse(seam, "noButtonClicked", ownerA.approvalRequestId!)

			// B now opens its OWN independent pending (distinct identity).
			const ownerB = await waitForPendingOwner(seam, tcB, ownerA.approvalRequestId)
			expect(ownerB.approvalRequestId).not.toBe(ownerA.approvalRequestId)
			expect(seam.decisions).toHaveLength(2)
			expect(seam.decisions[1]).toMatchObject({ toolCallId: tcB, kind: "ask" })

			// B receives its own YES.
			await deliverOwnResponse(seam, "yesButtonClicked", ownerB.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")

			// A declined: zero admitted effects; denied/error result.
			expect(admissionsFor(route, tcA)).toBe(0)
			// B admitted exactly once with B's own command; own correlated result.
			expect(admissionsFor(route, tcB)).toBe(1)
			expect(commandOf(route.admissions[0])).toBe(cmdB)
			expect(route.admissions[0].toolCallId).toBe(tcB)

			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(2)
			const partA = partFor(parts, tcA)
			const partB = partFor(parts, tcB)
			expect(partA?.isError).toBe(true)
			expect(partB?.isError).toBeFalsy()
			expect(JSON.stringify(partB?.output)).toContain("c2-r09a-B-")
		} finally {
			seam.cleanup()
		}
	})
})


	it("C2-R09b: own YES positive (1 admission, success) vs ordinary controlled executor failure after legitimate admission; distinct from policy denial (control_plane)", async () => {
		// (1) POSITIVE: A own YES -> 1 admission, success outcome.
		const posSeam = await buildHostSeam("task-haa01c2-r09b-pos")
		try {
			const tcA = "tc_c2_r09b_pos_A"
			const tcB = "tc_c2_r09b_pos_B"
			const route = buildShellBatchRuntime(posSeam, [
				batchToolCallStep([
					{ toolCallId: tcA, input: { commands: [`echo c2-r09b-pos-A`] } },
					{ toolCallId: tcB, input: { commands: [`echo c2-r09b-pos-B`] } },
				]),
				finishStep,
			])
			const run = route.runtime.run("r09b positive")
			const ownerA = await waitForPendingOwner(posSeam, tcA)
			await deliverOwnResponse(posSeam, "yesButtonClicked", ownerA.approvalRequestId!)
			const ownerB = await waitForPendingOwner(posSeam, tcB, ownerA.approvalRequestId)
			await deliverOwnResponse(posSeam, "yesButtonClicked", ownerB.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(1)
			expect(route.outcomes.find((o) => o.toolCallId === tcA)?.kind).toBe("success")
			expect(partFor(collectToolResultParts(route.runtime), tcA)?.isError).toBeFalsy()
		} finally {
			posSeam.cleanup()
		}

		// (2) ORDINARY FAILURE: A own YES -> 1 admission (invoked) -> controlled executor throw.
		const failSeam = await buildHostSeam("task-haa01c2-r09b-fail")
		try {
			const tcA = "tc_c2_r09b_fail_A"
			const executor = vi.fn(async (command: unknown, _cwd: string, context: AgentToolContext) => {
				const text = typeof command === "string" ? command : JSON.stringify(command)
				if (text.includes("c2-r09b-fail-A")) throw new Error("controlled-executor-failure")
				return `out:${text}`
			})
			const tool = createShellTool(executor as never, { cwd: failSeam.workspaceRoot })
			const outcomes: OutcomeRecord[] = []
			const runtime = new AgentRuntime({
				sessionId: failSeam.currentSessionId(),
				agentId: "agent-haa01c2-r09b-fail",
				conversationId: "conv-haa01c2-r09b-fail",
				model: new ScriptedModel([
					batchToolCallStep([{ toolCallId: tcA, input: { commands: [`echo c2-r09b-fail-A`] } }]),
					finishStep,
				]),
				tools: [tool],
				toolPolicies: { "*": { autoApprove: false } },
				requestToolApproval: (request: Parameters<typeof failSeam.coordinator.handleRequestToolApproval>[0]) =>
					failSeam.coordinator.handleRequestToolApproval(request),
				hooks: {
					onToolRuntimeOutcome: ({
						toolCall,
						outcome,
					}: {
						toolCall: { toolCallId: string; toolName: string }
						outcome: { kind: string; reason?: string }
					}) => {
						outcomes.push({ toolCallId: toolCall.toolCallId, toolName: toolCall.toolName, kind: outcome.kind, reason: outcome.reason })
					},
				},
			} as never)
			const run = runtime.run("r09b failure")
			const ownerA = await waitForPendingOwner(failSeam, tcA)
			await deliverOwnResponse(failSeam, "yesButtonClicked", ownerA.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(executor).toHaveBeenCalledTimes(1)
			const failPart = partFor(collectToolResultParts(runtime), tcA)
			// HONEST REPRESENTATION (source-derived): the REAL createShellTool
			// catches the executor throw and encodes the command failure in its
			// structured operation result (`success:false` + `error` text). The
			// coarse runtime `isError` flag stays falsy, so the runtime's typed
			// outcome classifier (no throw escaped, isError falsy) reports `success`.
			const failOutput = JSON.stringify(failPart?.output)
			expect(failOutput).toContain('"success":false')
			expect(failOutput).toContain("Command failed")
			expect(failPart?.isError).toBeFalsy()
			expect(outcomes.find((o) => o.toolCallId === tcA)?.kind).toBe("success")
			// Distinguishable from a policy denial: this one WAS admitted (1 effect).
			expect(failOutput).not.toContain("not approved")
		} finally {
			failSeam.cleanup()
		}

		// (3) POLICY DENIAL contrast: A own NO -> 0 admissions, typed outcome `control_plane`.
		const denySeam = await buildHostSeam("task-haa01c2-r09b-deny")
		try {
			const tcA = "tc_c2_r09b_deny_A"
			const route = buildShellBatchRuntime(denySeam, [
				batchToolCallStep([{ toolCallId: tcA, input: { commands: [`echo c2-r09b-deny-A`] } }]),
				finishStep,
			])
			const run = route.runtime.run("r09b denial")
			const ownerA = await waitForPendingOwner(denySeam, tcA)
			await deliverOwnResponse(denySeam, "noButtonClicked", ownerA.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcA)).toBe(0)
			expect(route.outcomes.find((o) => o.toolCallId === tcA)?.kind).toBe("control_plane")
			expect(partFor(collectToolResultParts(route.runtime), tcA)?.isError).toBe(true)
		} finally {
			denySeam.cleanup()
		}
	})

	it("C2-R09c: production serializes preparation (single pending slot); later-pending B pending while stale A YES is delivered -> inert (isolation); fresh own B YES admits once", async () => {
		const seam = await buildHostSeam("task-haa01c2-r09c")
		try {
			const tcA = "tc_c2_r09c_A"
			const tcB = "tc_c2_r09c_B"
			const route = buildShellBatchRuntime(seam, [
				batchToolCallStep([
					{ toolCallId: tcA, input: { commands: [`echo c2-r09c-A`] } },
					{ toolCallId: tcB, input: { commands: [`echo c2-r09c-B`] } },
				]),
				finishStep,
			])
			const run = route.runtime.run("r09c isolation")
			const ownerA = await waitForPendingOwner(seam, tcA)
			// Only ONE pending approval slot exists (real coordinator) — no simultaneous second pending.
			expect(seam.pendingApprovalOwner()?.toolCallId).toBe(tcA)
			const staleAYes = AskResponseRequest.create({
				responseType: "yesButtonClicked",
				approvalRequestId: ownerA.approvalRequestId,
			})
			// Advance preparation to B by declining A with its own NO.
			await deliverOwnResponse(seam, "noButtonClicked", ownerA.approvalRequestId!)
			const ownerB = await waitForPendingOwner(seam, tcB, ownerA.approvalRequestId)
			const decisionsBeforeStale = seam.decisions.length
			// Deliver the stale A response while B is pending -> coordinator identity mismatch -> inert.
			await seam.deliverIngressRequest(staleAYes)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: tcB, messageTs: ownerB.messageTs })
			expect(admissionsFor(route, tcB)).toBe(0)
			expect(seam.decisions).toHaveLength(decisionsBeforeStale)
			// Fresh own B YES admits B exactly once; A stays at 0.
			await deliverOwnResponse(seam, "yesButtonClicked", ownerB.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcB)).toBe(1)
			expect(admissionsFor(route, tcA)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

type StopFenceInfo = { source: "cancel_fence" | "owner_switch"; epoch: number }

describe("ACT-CLINEMM-HAA-01-C2 W2 — R10 explicit stop and async admissions", () => {
	it("C2-R10a baseline: sequential batch; A admitted/running at barrier while B is genuinely not-yet-admitted; release without stop -> B executes once, results settle", async () => {
		const seam = await buildHostSeam("task-haa01c2-r10a")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const tcA = "tc_c2_r10a_A"
			const tcB = "tc_c2_r10a_B"
			const aAdmitted = deferred()
			const aRelease = deferred()
			const route = buildShellBatchRuntime(
				seam,
				[
					batchToolCallStep([
						{ toolCallId: tcA, input: { commands: ["echo c2-r10a-A"] } },
						{ toolCallId: tcB, input: { commands: ["echo c2-r10a-B"] } },
					]),
					finishStep,
				],
				{
					toolExecution: "sequential",
					executorControl: {
						onCommand: async (command) => {
							if (command.includes("c2-r10a-A")) {
								aAdmitted.resolve()
								await aRelease.promise
							}
						},
					},
				},
			)
			const run = route.runtime.run("r10a baseline")
			await aAdmitted.promise
			// Actual admission transition observed: A admitted, B NOT yet admitted (sequential gate).
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(0)
			aRelease.resolve()
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("C2-R10b accepted stop: while A admitted/running and B not-yet-admitted, accept explicit stop via real cancel ingress before releasing A's barrier -> B never admitted (epoch-fence admission invalidation), A honest", async () => {
		const seam = await buildHostSeam("task-haa01c2-r10b")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			let fence: StopFenceInfo | undefined
			seam.setEpochFenceObserver((info) => {
				fence = info
			})
			const epochBefore = seam.minter.epoch
			const tcA = "tc_c2_r10b_A"
			const tcB = "tc_c2_r10b_B"
			const aAdmitted = deferred()
			const aRelease = deferred()
			const probe: Array<{ ev: string; id?: string; epoch: number }> = []
			seam.setDecisionObserver((record) => {
				probe.push({ ev: "decision", id: record.toolCallId, epoch: seam.minter.epoch })
			})
			seam.setExecutorObserver((adm) => {
				probe.push({ ev: "admission", id: adm.toolCallId, epoch: seam.minter.epoch })
			})
			const route = buildShellBatchRuntime(
				seam,
				[
					batchToolCallStep([
						{ toolCallId: tcA, input: { commands: ["echo c2-r10b-A"] } },
						{ toolCallId: tcB, input: { commands: ["echo c2-r10b-B"] } },
					]),
					finishStep,
				],
				{
					toolExecution: "sequential",
					executorControl: {
						onCommand: async (command) => {
							if (command.includes("c2-r10b-A")) {
								aAdmitted.resolve()
								await aRelease.promise
							}
						},
					},
				},
			)
			const run = route.runtime.run("r10b accepted stop")
			await aAdmitted.promise
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(0)
			// Accept explicit stop through the REAL host cancel ingress BEFORE releasing A.
			await seam.hostCancelTask()
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			expect(fence?.source).toBe("cancel_fence")
			aRelease.resolve()
			const result = await run
			expect(result.status).toBe("completed")
			// Observed admission-transition discriminator (NOT just eventual counts):
			// the runtime invoked the approval-attached admission guard for EACH
			// occurrence. A's guard ran at epoch 0 and returned true; B's guard ran
			// AFTER the accepted stop (epoch 1) and returned false -> fail closed.
			const guardA = route.guardCalls.find((g) => g.toolCallId === tcA)
			const guardB = route.guardCalls.find((g) => g.toolCallId === tcB)
			expect(guardA?.value).toBe(true)
			expect(guardA?.epoch).toBe(epochBefore)
			expect(guardB?.value).toBe(false)
			expect(guardB?.epoch).toBeGreaterThan(epochBefore)
			// A was already admitted: it finishes honestly (already-admitted work is not undone).
			expect(admissionsFor(route, tcA)).toBe(1)
			// B was genuinely not yet admitted when the stop was accepted: zero further B admissions.
			expect(admissionsFor(route, tcB)).toBe(0)
			const parts = collectToolResultParts(route.runtime)
			const partA = partFor(parts, tcA)
			const partB = partFor(parts, tcB)
			// Already-admitted A still settles its legitimate terminal fact.
			expect(partA?.isError).toBeFalsy()
			// Its effect and result are honest: A actually ran once.
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(JSON.stringify(partA?.output)).toContain("out:echo c2-r10b-A")
			// B fails closed with the incumbent admission-invalidation disposition
			// (a CONTROL-PLANE decline, not an ordinary tool failure).
			expect(partB?.isError).toBe(true)
			expect(JSON.stringify(partB?.output)).toContain("admission_authority_invalidated")
			expect(route.outcomes.find((o) => o.toolCallId === tcB)?.kind).toBe("control_plane")
		} finally {
			seam.setEpochFenceObserver(undefined)
			seam.setDecisionObserver(undefined)
			seam.setExecutorObserver(undefined)
			seam.cleanup()
		}
	})
})

describe("ACT-CLINEMM-HAA-01-C2 W2 (cont.) — R10c late approval after accepted stop", () => {
	it("C2-R10c: stop accepted while an occurrence is pending approval denies it; a LATE YES for the cleared approval identity is inert — zero admissions, honest denied result", async () => {
		const seam = await buildHostSeam("task-haa01c2-r10c")
		try {
			const tcA = "tc_c2_r10c_A"
			const route = buildShellBatchRuntime(seam, [
				batchToolCallStep([{ toolCallId: tcA, input: { commands: ["echo c2-r10c-A"] } }]),
				finishStep,
			])
			const run = route.runtime.run("r10c late approval after stop")
			const ownerA = await waitForPendingOwner(seam, tcA)
			expect(ownerA.approvalRequestId).toBeDefined()
			expect(admissionsFor(route, tcA)).toBe(0)
			const epochBefore = seam.minter.epoch
			// Accept stop through the REAL cancel ingress while A is pending:
			// clearPending denies the pending approval and raises the epoch fence.
			await seam.hostCancelTask()
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			// LATE YES for the now-cleared approval identity: inert, no new admission.
			await deliverOwnResponse(seam, "yesButtonClicked", ownerA.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcA)).toBe(0)
			const partA = partFor(collectToolResultParts(route.runtime), tcA)
			expect(partA?.isError).toBe(true)
		} finally {
			seam.cleanup()
		}
	})
})

describe("ACT-CLINEMM-HAA-01-C2 W3 — R11 result occurrence correlation (parallel group)", () => {
	it("C2-R11a ordered completion control: parallel group, A settles then B; each result correlated to its own occurrence with distinguishable literals, no loss/duplication", async () => {
		const seam = await buildHostSeam("task-haa01c2-r11a")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const tcA = "tc_c2_r11a_A"
			const tcB = "tc_c2_r11a_B"
			const order: string[] = []
			const bGate = deferred()
			const route = buildShellBatchRuntime(
				seam,
				[
					batchToolCallStep([
						{ toolCallId: tcA, input: { commands: ["echo c2-r11a-A"] } },
						{ toolCallId: tcB, input: { commands: ["echo c2-r11a-B"] } },
					]),
					finishStep,
				],
				{
					toolExecution: "parallel",
					executorControl: {
						onCommand: async (command) => {
							if (command.includes("c2-r11a-B")) await bGate.promise
						},
					},
					outcomeControl: {
						onOutcome: (id) => {
							order.push(id)
							if (id === tcA) bGate.resolve()
						},
					},
				},
			)
			const result = await route.runtime.run("r11a ordered completion")
			expect(result.status).toBe("completed")
			// Observed settlement order (real hook), not assumed.
			expect(order).toEqual([tcA, tcB])
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(1)
			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(2)
			const partA = partFor(parts, tcA)
			const partB = partFor(parts, tcB)
			expect(partA?.isError).toBeFalsy()
			expect(partB?.isError).toBeFalsy()
			expect(JSON.stringify(partA?.output)).toContain("c2-r11a-A")
			expect(JSON.stringify(partB?.output)).toContain("c2-r11a-B")
			expect(JSON.stringify(partA?.output)).not.toContain("c2-r11a-B")
			expect(JSON.stringify(partB?.output)).not.toContain("c2-r11a-A")
		} finally {
			seam.cleanup()
		}
	})

	it("C2-R11b controlled reverse completion: B settles before A (barriers + observed hook); each result stays correlated to its own occurrence, no loss/duplication", async () => {
		const seam = await buildHostSeam("task-haa01c2-r11b")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const tcA = "tc_c2_r11b_A"
			const tcB = "tc_c2_r11b_B"
			const order: string[] = []
			const aGate = deferred()
			const route = buildShellBatchRuntime(
				seam,
				[
					batchToolCallStep([
						{ toolCallId: tcA, input: { commands: ["echo c2-r11b-A"] } },
						{ toolCallId: tcB, input: { commands: ["echo c2-r11b-B"] } },
					]),
					finishStep,
				],
				{
					toolExecution: "parallel",
					executorControl: {
						onCommand: async (command) => {
							if (command.includes("c2-r11b-A")) await aGate.promise
						},
					},
					outcomeControl: {
						onOutcome: (id) => {
							order.push(id)
							if (id === tcB) aGate.resolve()
						},
					},
				},
			)
			const result = await route.runtime.run("r11b reverse completion")
			expect(result.status).toBe("completed")
			// Observed reverse settlement order: B before A.
			expect(order).toEqual([tcB, tcA])
			expect(admissionsFor(route, tcA)).toBe(1)
			expect(admissionsFor(route, tcB)).toBe(1)
			const parts = collectToolResultParts(route.runtime)
			// No loss / no duplication: exactly one result per occurrence.
			expect(parts).toHaveLength(2)
			const partA = partFor(parts, tcA)
			const partB = partFor(parts, tcB)
			expect(partA?.isError).toBeFalsy()
			expect(partB?.isError).toBeFalsy()
			// Each result belongs to its OWN occurrence despite reverse completion.
			expect(JSON.stringify(partA?.output)).toContain("c2-r11b-A")
			expect(JSON.stringify(partA?.output)).not.toContain("c2-r11b-B")
			expect(JSON.stringify(partB?.output)).toContain("c2-r11b-B")
			expect(JSON.stringify(partB?.output)).not.toContain("c2-r11b-A")
		} finally {
			seam.cleanup()
		}
	})

	it("C2-R11c duplicate response ingress: the SAME own YES delivered twice admits once (no second effect / no duplicate result)", async () => {
		const seam = await buildHostSeam("task-haa01c2-r11c")
		try {
			const tcA = "tc_c2_r11c_A"
			const route = buildShellBatchRuntime(seam, [
				batchToolCallStep([{ toolCallId: tcA, input: { commands: ["echo c2-r11c-A"] } }]),
				finishStep,
			])
			const run = route.runtime.run("r11c duplicate response")
			const ownerA = await waitForPendingOwner(seam, tcA)
			await deliverOwnResponse(seam, "yesButtonClicked", ownerA.approvalRequestId!)
			// Duplicate delivery of the SAME approval identity after consumption.
			await deliverOwnResponse(seam, "yesButtonClicked", ownerA.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, tcA)).toBe(1)
			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(1)
		} finally {
			seam.cleanup()
		}
	})
})

describe("ACT-CLINEMM-HAA-01-C2 W4 — C1 residue: V2 audit correlation across two distinguishable occurrences", () => {
	it("C2-AUDIT: two distinguishable occurrences emit per-occurrence approval.entry/terminal V2 records with distinct correlations + digests and cardinality 2; hostDecision.compose present for each", async () => {
		const seam = await buildHostSeam("task-haa01c2-audit")
		const capturePath = join(seam.insideDir, "v2-capture.jsonl")
		process.env.CLINEMM_CAPTURE_V2_PATH = capturePath
		__resetV2CaptureForTests()
		try {
			const tcA = "tc_c2_audit_A"
			const tcB = "tc_c2_audit_B"
			const route = buildShellBatchRuntime(seam, [
				batchToolCallStep([
					{ toolCallId: tcA, input: { commands: ["echo c2-audit-A"] } },
					{ toolCallId: tcB, input: { commands: ["echo c2-audit-B"] } },
				]),
				finishStep,
			])
			const run = route.runtime.run("c2 audit correlation")
			const ownerA = await waitForPendingOwner(seam, tcA)
			await deliverOwnResponse(seam, "yesButtonClicked", ownerA.approvalRequestId!)
			const ownerB = await waitForPendingOwner(seam, tcB, ownerA.approvalRequestId)
			await deliverOwnResponse(seam, "yesButtonClicked", ownerB.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")

			expect(existsSync(capturePath), "V2_CAPTURE_FILE_WRITTEN").toBe(true)
			const records = readFileSync(capturePath, "utf8")
				.split("\n")
				.filter((l) => l.trim().length > 0)
				.map((l) => JSON.parse(l) as { codePoint: string; correlationId: string; commandDigest: string })

			// Per-occurrence cardinality: exactly one entry + one terminal per request (2 total).
			const entries = records.filter((r) => r.codePoint === "approval.entry.v2")
			const terminals = records.filter((r) => r.codePoint === "approval.terminal.v2")
			expect(entries).toHaveLength(2)
			expect(terminals).toHaveLength(2)

			// Two distinguishable digests (cross-association detectable).
			const digestA = v2CommandDigest({ commands: ["echo c2-audit-A"] })
			const digestB = v2CommandDigest({ commands: ["echo c2-audit-B"] })
			expect(digestA).not.toBe(digestB)
			const entryA = entries.find((e) => e.commandDigest === digestA)
			const entryB = entries.find((e) => e.commandDigest === digestB)
			expect(entryA, "AUDIT_ENTRY_A").toBeDefined()
			expect(entryB, "AUDIT_ENTRY_B").toBeDefined()
			// Distinct per-occurrence correlations.
			expect(entryA!.correlationId).not.toBe(entryB!.correlationId)
			// Each entry pairs with exactly one terminal sharing the same correlationId + digest.
			for (const entry of [entryA!, entryB!]) {
				const paired = terminals.filter((t) => t.correlationId === entry.correlationId)
				expect(paired).toHaveLength(1)
				expect(paired[0].commandDigest).toBe(entry.commandDigest)
			}
			// hostDecision.compose.v2 emitted for the two occurrences.
			expect(records.filter((r) => r.codePoint === "hostDecision.compose.v2").length).toBeGreaterThanOrEqual(2)
		} finally {
			delete process.env.CLINEMM_CAPTURE_V2_PATH
			__resetV2CaptureForTests()
			seam.cleanup()
		}
	})
})


