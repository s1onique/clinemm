/**
 * ACT-CLINEMM-HAA-01-C1 — Approval Revision and Dispatch Correspondence.
 *
 * Integrated production-seam witness: REAL `createShellTool` (real
 * normalizeRunCommandsToolInput + real zod validateInput) composed with the
 * REAL `SdkInteractionCoordinator` occurrence-bound approval authority and the
 * REAL webview response ingress, dispatched through the REAL `AgentRuntime`.
 *
 * Gap this ACT fills (parent HAA-01 vs incumbent VTK-AA):
 *   - parent HAA-01 R01/R03/R06 exercised the real shell tool + real evaluator
 *     but BYPASSED the interaction coordinator (direct evaluator callback);
 *   - incumbent VTK-AA response-ownership exercised the real coordinator +
 *     real ingress but through a permissive STUB `run_commands` tool with no
 *     canonicalizer/validator.
 * This witness composes both: real shell-tool canonicalization/validation ->
 * real coordinator ASK/identity/response ingress -> real policy/plan ->
 * counted terminal effect sink.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE.
 * Controlled substitutions (declared): scripted model transport; counted
 * shell executor (records command, spawns nothing); fixture `this` for the
 * SdkController prototype publisher and the inert StateManager reader;
 * unresolved ask-question resume transport is inert.
 */
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { createShellTool } from "@cline/core"
import type { AgentModelEvent, AgentToolContext } from "@cline/shared"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
import { mintApprovalRequestId } from "../approval-request-identity"
import { __resetV2CaptureForTests, v2CommandDigest } from "../v2-capture"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	ScriptedModel,
	sha256,
	toolCallStep,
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
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

type ShellAdmission = {
	toolCallId: string
	command: unknown
	cwd: string
	context: AgentToolContext
}

type ShellRoute = {
	runtime: AgentRuntime
	admissions: ShellAdmission[]
	executor: ReturnType<typeof vi.fn>
	model: ScriptedModel
}

/**
 * Build an `AgentRuntime` on the seam's REAL coordinator with the REAL
 * production `createShellTool` (canonicalizer + validator) and a counted
 * terminal effect sink. The executor records the command and spawns nothing.
 */
function buildShellRuntime(seam: HostSeam, steps: Array<() => AgentModelEvent[]>): ShellRoute {
	const admissions: ShellAdmission[] = []
	const executor = vi.fn(async (command: unknown, cwd: string, context: AgentToolContext) => {
		admissions.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			command,
			cwd,
			context,
		})
		return "c1-fixture-output"
	})
	const tool = createShellTool(executor as never, { cwd: seam.workspaceRoot })
	const model = new ScriptedModel(steps)
	const runtime = new AgentRuntime({
		sessionId: seam.currentSessionId(),
		agentId: "agent-haa01-c1",
		conversationId: "conv-haa01-c1",
		model,
		tools: [tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request: Parameters<typeof seam.coordinator.handleRequestToolApproval>[0]) =>
			seam.coordinator.handleRequestToolApproval(request),
	} as never)
	return { runtime, admissions, executor, model }
}

type Pending = ShellRoute & {
	run: Promise<{ status: string }>
	messageTs: number
	approvalRequestId: string
}

/** Open a genuine manual ASK on the real coordinator and return its live identity. */
async function openShellPending(seam: HostSeam, toolCallId: string, input: unknown): Promise<Pending> {
	const route = buildShellRuntime(seam, [toolCallStep(toolCallId, input), finishStep])
	seam.setNextPostLabel(`${toolCallId}_pending`)
	const before = seam.frames.length
	const run = route.runtime.run(`pending ${toolCallId}`)
	await seam.waitForFrames(before + 1)
	const owner = seam.pendingApprovalOwner()
	expect(owner, "SHELL_PENDING_OPENED").toBeDefined()
	expect(owner?.toolCallId).toBe(toolCallId)
	expect(owner?.messageTs).toBeDefined()
	expect(owner?.approvalRequestId).toBeDefined()
	return { ...route, run, messageTs: owner!.messageTs, approvalRequestId: owner!.approvalRequestId! }
}

const admissionsFor = (route: ShellRoute, toolCallId: string): number =>
	route.admissions.filter((a) => a.toolCallId === toolCallId).length

function collectToolResultParts(runtime: AgentRuntime): Array<{ toolCallId?: string; isError?: boolean }> {
	const toolMessages = runtime.snapshot().messages.filter((m) => m.role === "tool")
	return toolMessages.flatMap((m) =>
		m.content.filter((p) => (p as { type?: string }).type === "tool-result"),
	) as Array<{ toolCallId?: string; isError?: boolean }>
}

function findToolCallInput(model: ScriptedModel, toolCallId: string): unknown {
	for (const request of model.requests) {
		for (const message of request.messages) {
			for (const part of message.content) {
				const p = part as { type?: string; toolCallId?: string; input?: unknown }
				if (p.type === "tool-call" && p.toolCallId === toolCallId) {
					return p.input
				}
			}
		}
	}
	return undefined
}

/** Deliver a canonical bound YES/NO through the REAL webview response ingress. */
async function deliverOwnResponse(
	seam: HostSeam,
	responseType: "yesButtonClicked" | "noButtonClicked",
	approvalRequestId: string,
): Promise<void> {
	await seam.deliverIngressRequest(AskResponseRequest.create({ responseType, approvalRequestId }))
}

describe("ACT-CLINEMM-HAA-01-C1 W1 — R05 occurrence-bound approval and stale-response discrimination", () => {
	it("C1-R05a: genuine pending ASK -> 0 effects until own YES -> exactly one dispatch/result; genuine NO -> 0 effects, honest denial", async () => {
		const seam = await buildHostSeam("task-haa01c1-r05a")
		try {
			const toolCallIdA = "tc_c1_r05a_yes"
			const commandA = `head -20 ${seam.pkgPath}`
			const pendingA = await openShellPending(seam, toolCallIdA, { commands: [commandA] })
			// Genuine pending ASK for A: zero effects before any response.
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdA, messageTs: pendingA.messageTs })
			expect(pendingA.admissions).toHaveLength(0)

			// Correct own YES via the REAL webview response ingress.
			await deliverOwnResponse(seam, "yesButtonClicked", pendingA.approvalRequestId)
			const resultA = await pendingA.run
			expect(resultA.status).toBe("completed")
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			// Exactly one authorized dispatch carrying the canonical effective command.
			expect(pendingA.admissions).toHaveLength(1)
			expect(pendingA.admissions[0].toolCallId).toBe(toolCallIdA)
			expect(pendingA.admissions[0].command).toBe(commandA)
			// One terminal result, occurrence-correlated, success per the optional isError contract.
			const partsA = collectToolResultParts(pendingA.runtime)
			expect(partsA).toHaveLength(1)
			expect(partsA[0].toolCallId).toBe(toolCallIdA)
			expect(partsA[0].isError).toBeFalsy()

			// Genuine NO control: fresh occurrence, zero effects, honest denied outcome.
			const toolCallIdB = "tc_c1_r05a_no"
			const pendingB = await openShellPending(seam, toolCallIdB, { commands: [`cat ${seam.pkgPath}`] })
			expect(pendingB.admissions).toHaveLength(0)
			await deliverOwnResponse(seam, "noButtonClicked", pendingB.approvalRequestId)
			const resultB = await pendingB.run
			expect(resultB.status).toBe("completed")
			expect(pendingB.admissions).toHaveLength(0)
			const partsB = collectToolResultParts(pendingB.runtime)
			expect(partsB).toHaveLength(1)
			expect(partsB[0].toolCallId).toBe(toolCallIdB)
			expect(partsB[0].isError).toBe(true)
		} finally {
			seam.cleanup()
		}
	})

	it("C1-R05b: stale A response delivered to fresh pending B -> 0 B admissions, B stays pending; coordinator rejection vs pre-coordinator rejection distinguished; fresh B YES works", async () => {
		const seam = await buildHostSeam("task-haa01c1-r05b")
		try {
			// Occurrence A opens; capture the canonical A YES at emission while A
			// is actionable (emitter-captured identity, real wire payload).
			const toolCallIdA = "tc_c1_r05b_A"
			const commandA = `head -20 ${seam.pkgPath}`
			const pendingA = await openShellPending(seam, toolCallIdA, { commands: [commandA] })
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			expect(canonicalAYes.approvalRequestId).toBe(pendingA.approvalRequestId)
			await seam.deliverIngressRequest(canonicalAYes)
			const resultA = await pendingA.run
			expect(resultA.status).toBe("completed")
			expect(pendingA.admissions.filter((a) => a.toolCallId === toolCallIdA)).toHaveLength(1)

			// Fresh occurrence B opens its own pending (distinct identity).
			const toolCallIdB = "tc_c1_r05b_B"
			const commandB = `cat ${seam.pkgPath}`
			const pendingB = await openShellPending(seam, toolCallIdB, { commands: [commandB] })
			expect(pendingB.messageTs).not.toBe(pendingA.messageTs)
			expect(pendingB.approvalRequestId).not.toBe(pendingA.approvalRequestId)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: pendingB.messageTs })
			const decisionsAfterB = seam.decisions.length

			// Deliver the held stale A YES to the real ingress while B is pending.
			// COORDINATOR REJECTION: identity mismatch → handled no-op; B untouched.
			await seam.deliverIngressRequest(canonicalAYes)
			expect(
				seam.pendingApprovalOwner(),
				"R05B_STALE_A_YES_CLEARED_PENDING_B",
			).toMatchObject({ toolCallId: toolCallIdB, messageTs: pendingB.messageTs })
			expect(pendingB.admissions.filter((a) => a.toolCallId === toolCallIdB)).toHaveLength(0)
			expect(seam.decisions.length).toBe(decisionsAfterB)

			// MISMATCHED OWNER/SESSION identity (foreign request id) is likewise inert.
			const foreign = mintApprovalRequestId({
				sessionId: "other-owner",
				epoch: seam.minter.epoch,
				messageTs: pendingB.messageTs,
				toolCallId: toolCallIdB,
			})
			expect(foreign).not.toBe(pendingB.approvalRequestId)
			await seam.deliverIngressRequest(
				AskResponseRequest.create({ responseType: "yesButtonClicked", approvalRequestId: foreign }),
			)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: pendingB.messageTs })
			expect(pendingB.admissions.filter((a) => a.toolCallId === toolCallIdB)).toHaveLength(0)

			// FRESH own B YES then behaves correctly: exactly one B admission.
			await deliverOwnResponse(seam, "yesButtonClicked", pendingB.approvalRequestId)
			const resultB = await pendingB.run
			expect(resultB.status).toBe("completed")
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(pendingB.admissions.filter((a) => a.toolCallId === toolCallIdB)).toHaveLength(1)
		} finally {
			seam.cleanup()
		}
	})

	it("C1-R05c: replayed old YES through actual ingress after settlement / next occurrence -> no extra effect, no wrong settlement; pre-coordinator (no pending) rejection is a guarded no-op", async () => {
		const seam = await buildHostSeam("task-haa01c1-r05c")
		try {
			const toolCallIdA = "tc_c1_r05c_A"
			const commandA = `head -20 ${seam.pkgPath}`
			const pendingA = await openShellPending(seam, toolCallIdA, { commands: [commandA] })
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			await seam.deliverIngressRequest(canonicalAYes)
			await pendingA.run
			expect(pendingA.admissions.filter((a) => a.toolCallId === toolCallIdA)).toHaveLength(1)
			const admissionsAfterA = pendingA.admissions.length
			const decisionsAfterA = seam.decisions.length

			// PRE-COORDINATOR REJECTION (no pending at all after settlement):
			// resolvePendingToolApproval returns false (no live slot), then the
			// SdkFollowupCoordinator's isBoundApprovalDecisionResponse guard consumes
			// the bound decision as a handled no-op — it MUST NOT queue a follow-up
			// or re-settle anything.
			const queuedBefore = seam.queuedFollowUps.length
			await seam.deliverIngressRequest(canonicalAYes)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(pendingA.admissions).toHaveLength(admissionsAfterA)
			expect(seam.decisions).toHaveLength(decisionsAfterA)
			expect(seam.queuedFollowUps.length).toBe(queuedBefore)

			// Replay the old A YES while the NEXT occurrence B is pending: inert.
			const toolCallIdB = "tc_c1_r05c_B"
			const pendingB = await openShellPending(seam, toolCallIdB, { commands: [`cat ${seam.pkgPath}`] })
			await seam.deliverIngressRequest(canonicalAYes)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: pendingB.messageTs })
			expect(pendingB.admissions.filter((a) => a.toolCallId === toolCallIdB)).toHaveLength(0)

			// Fresh own B YES settles once; a duplicate B YES after settlement adds nothing.
			const canonicalBYes = seam.buildCanonicalResponse("yesButtonClicked")
			await seam.deliverIngressRequest(canonicalBYes)
			await pendingB.run
			expect(pendingB.admissions.filter((a) => a.toolCallId === toolCallIdB)).toHaveLength(1)
			const admissionsAfterB = pendingB.admissions.length
			await seam.deliverIngressRequest(canonicalBYes)
			expect(pendingB.admissions).toHaveLength(admissionsAfterB)
			expect(pendingA.admissions.filter((a) => a.toolCallId === toolCallIdA)).toHaveLength(1)
		} finally {
			seam.cleanup()
		}
	})
})

type PlanContext = AgentToolContext & {
	commandExecutionPlan?: {
		transformedInput?: { commands?: string[] }
		commands?: Array<{
			commandIndex?: number
			hardenedCommand?: string
			matchedRuleSource?: string
			profileSource?: string
		}>
	}
	executionCapability?: unknown
	mandatorySeatbeltExecution?: boolean
}

/** Deterministic wait for the committed AWAITING_APPROVAL frame with a live pending owner. */
const waitForPendingApproval = async (seam: HostSeam): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 200; guard++) {
		const owner = seam.pendingApprovalOwner()
		const last = seam.frames[seam.frames.length - 1]
		if (owner && last?.turnPhase === "awaiting_approval") {
			return owner
		}
		await seam.waitForFrames(seam.frames.length + 1)
	}
	throw new Error("no awaiting_approval frame with a pending owner was observed")
}

describe("ACT-CLINEMM-HAA-01-C1 W2 — R04/R07/R08 actual dispatch and constraint composition", () => {
	it("C1-R07a: canonical E under bound ALL -> allow + hardened executionPlan -> hardened argv and typed plan constraints at real selected shell consumer; one effect; identity conserved", async () => {
		const seam = await buildHostSeam("task-haa01c1-r07a")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			const toolCallId = "tc_c1_r07a"
			const route = buildShellRuntime(seam, [toolCallStep(toolCallId, { commands: ["git diff --stat"] }), finishStep])
			const result = await route.runtime.run("r07a authorized plan")

			expect(result.status).toBe("completed")
			// Real scoped policy decision.
			expect(seam.decisions).toHaveLength(1)
			expect(seam.decisions[0]).toMatchObject({ toolCallId, approved: true, kind: "allow" })
			// No ASK was opened (auto-allow).
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// Exactly one real effect, same identity as the decision.
			expect(route.admissions).toHaveLength(1)
			const admission = route.admissions[0]
			expect(admission.toolCallId).toBe(toolCallId)

			// Exact effective command consumed: the hardened argv, never raw E text.
			expect(typeof admission.command).toBe("string")
			const consumed = admission.command as string
			expect(consumed).not.toBe("git diff --stat")
			expect(consumed).toContain("--no-pager")
			expect(consumed).toContain("core.pager=cat")
			expect(consumed).toContain("core.fsmonitor=false")
			expect(consumed).toContain("core.hooksPath=/dev/null")
			expect(consumed).toContain("--no-ext-diff")
			expect(consumed).toContain("--no-textconv")
			// The hardening flags are interpolated BETWEEN the `diff` subcommand
			// and its `--stat` arg, so assert each token separately (the
			// incumbent X04-2 does the same).
			expect(consumed).toContain(" diff ")
			expect(consumed).toContain("--stat")

			// Typed plan/constraints present at the real consumer context.
			const ctx = admission.context as PlanContext
			expect(ctx.commandExecutionPlan).toBeDefined()
			expect(ctx.commandExecutionPlan?.transformedInput?.commands?.[0]).toBe(consumed)
			expect(ctx.commandExecutionPlan?.commands).toHaveLength(1)
			expect(ctx.commandExecutionPlan?.commands?.[0]).toMatchObject({
				commandIndex: 0,
				hardenedCommand: consumed,
				matchedRuleSource: "host_safe_git_diff",
				profileSource: "host_safe_git_diff_profile",
			})
			expect(ctx.executionCapability).toBeUndefined()
			expect(ctx.mandatorySeatbeltExecution).toBeFalsy()

			// Occurrence-bound result: one terminal part, same identity, success.
			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(1)
			expect(parts[0].toolCallId).toBe(toolCallId)
			expect(parts[0].isError).toBeFalsy()
		} finally {
			seam.cleanup()
		}
	})

	it("C1-R07b: authority fact (bound ALL) revoked through the real ingress after the authority snapshot at the real await -> stale decision cannot broaden effect (manual ASK, 0 admissions); unchanged positive admits once", async () => {
		// UNCHANGED POSITIVE: under bound ALL the same command admits once.
		const posSeam = await buildHostSeam("task-haa01c1-r07b-pos")
		try {
			await posSeam.driveSessionAutoApprovalOverride("all")
			expect(posSeam.boundOverride()).toBe("all")
			const posToolCallId = "tc_c1_r07b_pos"
			const posRoute = buildShellRuntime(posSeam, [
				toolCallStep(posToolCallId, { commands: [`head -20 ${posSeam.pkgPath}`] }),
				finishStep,
			])
			const posResult = await posRoute.runtime.run("r07b positive")
			expect(posResult.status).toBe("completed")
			expect(admissionsFor(posRoute, posToolCallId)).toBe(1)
			expect(posSeam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			posSeam.cleanup()
		}

		// CHANGED NEGATIVE: revoke the bound authority across the real async handoff.
		const seam = await buildHostSeam("task-haa01c1-r07b-neg")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			let gateEnteredResolve: (() => void) | undefined
			const gateEntered = new Promise<void>((r) => {
				gateEnteredResolve = r
			})
			let releaseGate: (() => void) | undefined
			// Deterministic barrier at the REAL authority-evaluation await
			// (`buildPathAuthorityEvidence`) AFTER the synchronous override
			// snapshot has already been read.
			seam.setPathAuthorityGate(async () => {
				gateEnteredResolve?.()
				await new Promise<void>((r) => {
					releaseGate = r
				})
			})

			const toolCallId = "tc_c1_r07b_neg"
			const route = buildShellRuntime(seam, [
				toolCallStep(toolCallId, { commands: [`head -20 ${seam.pkgPath}`] }),
				finishStep,
			])
			const run = route.runtime.run("r07b negative")
			await gateEntered
			// Revoke through the REAL host ingress before the irreversible
			// dispatch boundary.
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			seam.setPathAuthorityGate(undefined)
			releaseGate?.()

			// Incumbent contract: the revocation that wins the ordering does not
			// allow a stale automatic dispatch. The occurrence falls to a genuine
			// manual ASK with zero admissions.
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(admissionsFor(route, toolCallId)).toBe(0)

			await deliverOwnResponse(seam, "noButtonClicked", owner.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")
			expect(admissionsFor(route, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.setPathAuthorityGate(undefined)
			seam.cleanup()
		}
	})

	it("C1-R08: model-supplied approval hint on the shell route rejected by the strict schema before policy (0 decisions, 0 admissions, honest error); genuine hard DENY under broad ALL with a model hint yields deny + zero effects; ASK YES/NO controls and distinct-occurrence isolation reused from W1", async () => {
		// (a) Reachable schema ingress: model-provided `requires_approval` on the REAL shell tool.
		const seam = await buildHostSeam("task-haa01c1-r08-schema")
		try {
			const toolCallId = "tc_c1_r08_hint"
			const route = buildShellRuntime(seam, [
				toolCallStep(toolCallId, { commands: ["echo c1-r08"], requires_approval: true }),
				finishStep,
			])
			const result = await route.runtime.run("r08 schema guard")
			expect(result.status).toBe("completed")
			// Schema rejected the extra field BEFORE any policy decision.
			expect(seam.decisions).toHaveLength(0)
			expect(route.admissions).toHaveLength(0)
			// Honest error terminal result, not a success.
			const parts = collectToolResultParts(route.runtime)
			expect(parts).toHaveLength(1)
			expect(parts[0].toolCallId).toBe(toolCallId)
			expect(parts[0].isError).toBe(true)
		} finally {
			seam.cleanup()
		}

		// (b) Genuine hard DENY under broad ALL with a model-supplied hint
		// (incumbent cancel_command hard-deny route via the same coordinator/authority).
		const seamB = await buildHostSeam("task-haa01c1-r08-deny")
		try {
			await seamB.driveSessionAutoApprovalOverride("all")
			expect(seamB.boundOverride()).toBe("all")
			const toolCallId = "tc_c1_r08_deny"
			const runtime = seamB.buildRuntime([
				toolCallStep(toolCallId, { requires_approval: true }, "cancel_command"),
				finishStep,
			])
			const result = await runtime.run("r08 hard deny")
			expect(result.status).toBe("completed")
			expect(seamB.decisions).toHaveLength(1)
			expect(seamB.decisions[0]).toMatchObject({ toolCallId, approved: false, kind: "deny" })
			// No undeserved effect and no approval UI opened for a DENY.
			expect(seamB.cancelInvocations).toHaveLength(0)
			expect(seamB.executorInvocations).toHaveLength(0)
			expect(seamB.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seamB.cleanup()
		}
	})
})

describe("ACT-CLINEMM-HAA-01-C1 W3 — R06/I3 effective revision, result and representation", () => {
	it("C1-R06/I3: raw M -> canonical B at real decision -> one admission of B + occurrence-bound result; raw M preserved in model history; published transcript + production audit sink carry effective B", async () => {
		const seam = await buildHostSeam("task-haa01c1-r06")
		const capturePath = join(seam.insideDir, "v2-capture.jsonl")
		process.env.CLINEMM_CAPTURE_V2_PATH = capturePath
		__resetV2CaptureForTests()
		try {
			const toolCallId = "tc_c1_r06"
			// Immutable expected fixture literals (not a production-mutated object).
			const RAW_M = Object.freeze({ command: '["echo c1-r06-canonical"]' })
			const EXPECTED_B = Object.freeze({ commands: ["echo c1-r06-canonical"] })
			const expectedBDigest = sha256(JSON.stringify(EXPECTED_B))
			const rawMDigest = sha256(JSON.stringify(RAW_M))

			const pending = await openShellPending(seam, toolCallId, { ...RAW_M })

			// Real decision saw canonical B, not raw M.
			expect(seam.decisions).toHaveLength(1)
			expect(seam.decisions[0]).toMatchObject({ toolCallId, approved: false, kind: "ask" })
			expect(seam.decisions[0].inputDigest).toBe(expectedBDigest)
			expect(seam.decisions[0].inputDigest).not.toBe(rawMDigest)

			// Published transcript (session-event projection) carries effective B text.
			const askRows = seam.committedMessages().filter((m) => m.type === "ask" && m.ask === "command")
			expect(askRows.length).toBeGreaterThanOrEqual(1)
			const lastAsk = askRows[askRows.length - 1]
			expect(lastAsk.text).toBe("echo c1-r06-canonical")
			expect(lastAsk.text).not.toContain('["echo')

			// Own YES -> exactly one admission of B, occurrence-bound result.
			await deliverOwnResponse(seam, "yesButtonClicked", pending.approvalRequestId)
			const result = await pending.run
			expect(result.status).toBe("completed")
			expect(pending.admissions).toHaveLength(1)
			expect(pending.admissions[0].toolCallId).toBe(toolCallId)
			expect(pending.admissions[0].command).toBe("echo c1-r06-canonical")
			expect(pending.admissions[0].command).not.toBe(RAW_M.command)

			const parts = collectToolResultParts(pending.runtime)
			expect(parts).toHaveLength(1)
			expect(parts[0].toolCallId).toBe(toolCallId)
			expect(parts[0].isError).toBeFalsy()

			// Model-facing history preserves raw M as provenance.
			expect(findToolCallInput(pending.model, toolCallId)).toMatchObject({ command: RAW_M.command })

			// Production audit sink (v2 capture JSONL) carries effective B digest, not raw M.
			expect(existsSync(capturePath), "V2_CAPTURE_FILE_WRITTEN").toBe(true)
			const records = readFileSync(capturePath, "utf8")
				.split("\n")
				.filter((l) => l.trim().length > 0)
				.map((l) => JSON.parse(l) as { codePoint: string; correlationId: string; commandDigest: string })
			const entry = records.find((r) => r.codePoint === "approval.entry.v2")
			expect(entry, "APPROVAL_ENTRY_V2_PRESENT").toBeDefined()
			expect(entry?.commandDigest).toBe(v2CommandDigest(EXPECTED_B))
			expect(entry?.commandDigest).not.toBe(v2CommandDigest(RAW_M))
			expect(records.some((r) => r.codePoint === "approval.terminal.v2")).toBe(true)
			expect(records.some((r) => r.codePoint === "hostDecision.compose.v2")).toBe(true)
		} finally {
			delete process.env.CLINEMM_CAPTURE_V2_PATH
			__resetV2CaptureForTests()
			seam.cleanup()
		}
	})
})
