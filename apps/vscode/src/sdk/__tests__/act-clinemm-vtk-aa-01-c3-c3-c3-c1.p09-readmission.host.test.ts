/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W1) — P09 same-occurrence re-admission
 * closure at the REAL runtime ingress.
 *
 * Reuses the shared authentic host seam
 * (`fixtures/aa01-c3-c3-c2-host-response-seam.ts`) which wires the REAL
 * production authorization closures, the real `SdkInteractionCoordinator`,
 * the real webview RPC ingress, and a counted executor behind `AgentRuntime`.
 *
 * Driven through the ACTUAL production runtime ingress:
 * `AgentRuntime.run` -> model stream assembly (tool-call-delta coalescing by
 * `toolCallId`) -> `executeToolCalls` -> `prepareToolExecution` ->
 * `requestToolApproval` -> `SdkInteractionCoordinator.handleRequestToolApproval`
 * -> real authority evaluation -> `executePreparedTool` -> counted
 * `prepared.tool.execute`. No test-local admission authority is used.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only —
 * no OS process launch or live extension behaviour is claimed.
 *
 * Declared substitutions: model provider transport (ScriptedModel), OS command
 * executor (counted executor), fixture `this` for SdkController prototype
 * methods, inert StateManager reader, stable active-session read, and the
 * rebuild coordinator `handleOverrideChanged` (idle-deferred in production).
 */

import type { AgentModelEvent } from "@cline/shared"
import { approvalRequestIdFields } from "@shared/approval-response-emission"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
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

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

/** Deterministic wait for the committed AWAITING_APPROVAL frame with a pending owner. */
const waitForPendingApproval = async (seam: HostSeam): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 400; guard++) {
		const owner = seam.pendingApprovalOwner()
		const last = seam.frames[seam.frames.length - 1]
		if (owner && last?.turnPhase === "awaiting_approval") {
			return owner
		}
		await seam.waitForFrames(seam.frames.length + 1)
	}
	throw new Error("no awaiting_approval frame with a pending owner was observed")
}

/** Wait for a NEW pending whose identity differs from a previous one. */
const waitForPendingApprovalAfter = async (
	seam: HostSeam,
	previousApprovalRequestId: string | undefined,
): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 400; guard++) {
		const owner = seam.pendingApprovalOwner()
		const last = seam.frames[seam.frames.length - 1]
		if (owner && owner.approvalRequestId !== previousApprovalRequestId && last?.turnPhase === "awaiting_approval") {
			return owner
		}
		await seam.waitForFrames(seam.frames.length + 1)
	}
	throw new Error("no NEW awaiting_approval frame with a distinct pending owner was observed")
}

const runOne = (seam: HostSeam, toolCallId: string, command: string) => {
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
	return runtime.run(`occurrence ${toolCallId}`)
}

/**
 * A model step that emits the SAME stable `toolCallId` twice in one stream.
 * This is the reachable protocol-level repeated event: the runtime assembles
 * tool calls keyed by `toolCallId`, so a repeated delta for the same key must
 * coalesce into ONE occurrence, never two admissions.
 */
const duplicateToolCallStep = (toolCallId: string, input: unknown, toolName = "run_commands"): (() => AgentModelEvent[]) => {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, input },
		{ type: "tool-call-delta", toolCallId, toolName, input },
		{ type: "finish", reason: "tool-calls" },
	]
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2 (W1 cohort 2a — RP-09): ONE genuine
 * model response that emits TWO complete `tool-call-delta` events with
 * DISTINCT `toolCallId`s and IDENTICAL valid command text, followed by
 * `finish: tool-calls`.
 *
 * `ScriptedModel.stream()` yields exactly the events of ONE `step()` — so both
 * deltas are by construction part of ONE model response/stream. The runtime
 * assembles tool calls keyed by `toolCallId` (`AgentRuntime` stream assembly),
 * so two distinct ids must remain TWO occurrences even though their input text
 * is byte-identical.
 */
const sameStreamDistinctStep = (
	toolCallIds: readonly [string, string],
	input: unknown,
	toolName = "run_commands",
): (() => AgentModelEvent[]) => {
	return () => [
		{ type: "tool-call-delta", toolCallId: toolCallIds[0], toolName, input },
		{ type: "tool-call-delta", toolCallId: toolCallIds[1], toolName, input },
		{ type: "finish", reason: "tool-calls" },
	]
}

const boundResponse = (responseType: "yesButtonClicked" | "noButtonClicked", approvalRequestId: string | undefined) =>
	AskResponseRequest.create({
		responseType,
		...approvalRequestIdFields(approvalRequestId),
	})

describe("C3-C3-C3-C1 W1 — P09 same-occurrence admission closure", () => {
	it("A09-1 manual positive: single occurrence A becomes owned pending with zero invocations; matching bound YES admits exactly one", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-1")
		try {
			expect(seam.persistedSettings().actions.executeSafeCommands).toBe(false)
			expect(seam.boundOverride()).toBe("none")
			const toolCallId = "tc_a09_1"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(owner.approvalRequestId).toBeTruthy()
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			await seam.deliverIngress("yesButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("A09-2 re-entry while pending: repeated same-key tool-call event coalesces to ONE occurrence, pending is unchanged, exactly one invocation on YES", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-2")
		try {
			const toolCallId = "tc_a09_2"
			const runtime = seam.buildRuntime([
				duplicateToolCallStep(toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const run = runtime.run("duplicate same-key delta pending")
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(owner.approvalRequestId).toBeTruthy()
			// exactly one admission attempt for the coalesced occurrence, zero invocations
			expect(seam.decisions.filter((d) => d.toolCallId === toolCallId)).toHaveLength(1)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			// the pending slot is not replaced by the repeated event
			const ownerAgain = seam.pendingApprovalOwner()
			expect(ownerAgain?.approvalRequestId).toBe(owner.approvalRequestId)
			expect(ownerAgain?.messageTs).toBe(owner.messageTs)

			await seam.deliverIngress("yesButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("A09-2b repeated toolCallId in a NEW turn allocates a DISTINCT occurrence (fresh approvalRequestId), not re-admission of A", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-2b")
		try {
			const toolCallId = "tc_a09_2b_reuse"
			const runA = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			await seam.deliverIngress("noButtonClicked")
			await runA
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			// a NEW protocol turn reusing the SAME toolCallId + text
			const runB = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const ownerB = await waitForPendingApprovalAfter(seam, ownerA.approvalRequestId)
			expect(ownerB.toolCallId).toBe(toolCallId)
			expect(ownerB.approvalRequestId).not.toBe(ownerA.approvalRequestId)
			expect(ownerB.messageTs).not.toBe(ownerA.messageTs)

			// the OLD occurrence's bound YES cannot settle the NEW occurrence
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(ownerB.approvalRequestId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolCallId)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("A09-3 re-entry after dispatch: duplicate bound responses cannot re-admit the dispatched occurrence", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-3")
		try {
			const toolCallId = "tc_a09_3"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			await seam.deliverIngress("yesButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			const settledOwner = owner
			// repeated admission/response ingress for the settled occurrence is inert
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", settledOwner.approvalRequestId))
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", settledOwner.approvalRequestId))
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
			expect(seam.pendingApprovalOwner(), "A09_3_SETTLED_OCCURRENCE_SLOT_STILL_LIVE").toBeUndefined()
			// no new decision record was created
			expect(seam.decisions.filter((d) => d.toolCallId === toolCallId)).toHaveLength(1)
		} finally {
			seam.cleanup()
		}
	})

	it("A09-4 rejection terminal: matching NO settles A with zero invocations; late YES cannot revive; genuine new B proceeds independently", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-4")
		try {
			const toolA = "tc_a09_4_a"
			const runA = runOne(seam, toolA, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			await seam.deliverIngress("noButtonClicked")
			await runA
			expect(admissionsFor(seam, toolA)).toBe(0)
			expect(seam.decisions.filter((d) => d.toolCallId === toolA)).toHaveLength(1)

			// late YES bound to the rejected occurrence is inert
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			expect(admissionsFor(seam, toolA)).toBe(0)
			expect(seam.executor).toHaveBeenCalledTimes(0)

			// genuine new B proceeds independently
			const toolB = "tc_a09_4_b"
			const runB = runOne(seam, toolB, `head -20 ${seam.pkgPath}`)
			const ownerB = await waitForPendingApprovalAfter(seam, ownerA.approvalRequestId)
			expect(ownerB.toolCallId).toBe(toolB)
			expect(ownerB.approvalRequestId).not.toBe(ownerA.approvalRequestId)
			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolA)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("A09-5 terminal invalidation: host cancel before dispatch invalidates A; old bound reply cannot invoke A; fresh B in a new owner/incarnation admits once", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-5")
		try {
			const toolA = "tc_a09_5_a"
			const runA = runOne(seam, toolA, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			const epochBefore = seam.minter.epoch

			// real host cancel ingress: clearPending + epoch fence
			await seam.hostCancelTask()
			await runA
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(admissionsFor(seam, toolA)).toBe(0)

			// old bound reply cannot invoke the invalidated occurrence
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			expect(admissionsFor(seam, toolA)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// a fresh lawful owner/incarnation may admit a fresh B under fresh ALL
			seam.switchActiveOwner("task-c3c3c3c1-a09-5-b")
			await seam.driveSessionAutoApprovalOverride("all")
			const toolB = "tc_a09_5_b"
			const runB = runOne(seam, toolB, `cat ${seam.pkgPath}`)
			await runB
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolA)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("A09-6 key substitution: occurrence identity is host-minted (fresh monotonic messageTs), so a changed-fingerprint occurrence gets a DIFFERENT key and the old key is inert", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-6")
		try {
			const toolCallId = "tc_a09_6"
			// occurrence A: command 1
			const runA = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			await seam.deliverIngress("noButtonClicked")
			await runA

			// reusing the SAME stable toolCallId with a DIFFERENT command fingerprint
			const runB = runOne(seam, toolCallId, `cat ${seam.pkgPath}`)
			const ownerB = await waitForPendingApprovalAfter(seam, ownerA.approvalRequestId)
			expect(ownerB.toolCallId).toBe(toolCallId)
			// the host mints a NEW identity (fresh messageTs): key substitution is refused
			expect(ownerB.approvalRequestId).not.toBe(ownerA.approvalRequestId)
			expect(ownerB.messageTs).not.toBe(ownerA.messageTs)

			// A's old bound YES cannot admit the substituted-fingerprint occurrence
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(ownerB.approvalRequestId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			// the substituted occurrence's own bound YES admits it once
			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executorInvocations[0]?.input).toMatchObject({ command: `cat ${seam.pkgPath}` })
		} finally {
			seam.cleanup()
		}
	})

	it("A09-7 distinct same-text positive: two genuinely distinct admitted occurrences with identical text each execute exactly once", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-7")
		try {
			const command = `cat ${seam.pkgPath}`
			const toolA = "tc_a09_7_a"
			const toolB = "tc_a09_7_b"
			const runtime = seam.buildRuntime([
				toolCallStep(toolA, { command, requires_approval: false }),
				toolCallStep(toolB, { command, requires_approval: false }),
				finishStep,
			])
			const run = runtime.run("two same-text occurrences in one batch")

			const ownerA = await waitForPendingApproval(seam)
			expect(ownerA.toolCallId).toBe(toolA)
			await seam.deliverIngress("yesButtonClicked")

			const ownerB = await waitForPendingApprovalAfter(seam, ownerA.approvalRequestId)
			expect(ownerB.toolCallId).toBe(toolB)
			expect(ownerB.approvalRequestId).not.toBe(ownerA.approvalRequestId)
			await seam.deliverIngress("yesButtonClicked")

			await run
			expect(admissionsFor(seam, toolA)).toBe(1)
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(2)
			expect(new Set(seam.executorInvocations.map((i) => i.toolCallId))).toEqual(new Set([toolA, toolB]))
		} finally {
			seam.cleanup()
		}
	})

	it("A09-8 auto positive and duplicate: scoped ALL auto-admits an eligible occurrence once with zero own pending; repeated same-key event does not double-admit; fresh B positive", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-8")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			const toolCallId = "tc_a09_8_dup"
			const runtime = seam.buildRuntime([
				duplicateToolCallStep(toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtime.run("auto duplicate same-key event")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.decisions.filter((d) => d.toolCallId === toolCallId)).toHaveLength(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// fresh B positive under the same valid scoped authority
			const toolB = "tc_a09_8_b"
			const runB = runOne(seam, toolB, `cat ${seam.pkgPath}`)
			await runB
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("A09-9 same-stream distinct identity: ONE model response with two complete tool-call deltas of distinct toolCallIds and IDENTICAL command text admits two distinct occurrences exactly once each under bound scoped ALL", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-9")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride(), "RP09_SAME_STREAM_SCOPED_ALL_BOUND").toBe("all")

			const command = `head -20 ${seam.pkgPath}`
			const toolA = "tc_a09_9_a"
			const toolB = "tc_a09_9_b"
			// ONE model response: both deltas come from the same ScriptedModel
			// step, so they are emitted in ONE stream (never two requests).
			let modelResponses = 0
			const step = sameStreamDistinctStep([toolA, toolB], { command, requires_approval: false })
			const runtime = seam.buildRuntime([
				() => {
					modelResponses += 1
					return step()
				},
				finishStep,
			])
			await runtime.run("one response, two distinct tool calls, identical text")
			expect(modelResponses, "RP09_SAME_STREAM_ONE_GENUINE_MODEL_RESPONSE").toBe(1)

			// both distinct occurrences were admitted, each exactly once
			expect(seam.executorInvocations.length, "RP09_SAME_STREAM_DISTINCT_OCCURRENCE_COUNT").toBe(2)
			expect(
				new Set(seam.executorInvocations.map((i) => i.toolCallId)),
				"RP09_SAME_STREAM_DISTINCT_OCCURRENCE_IDENTITY",
			).toEqual(new Set([toolA, toolB]))
			expect(admissionsFor(seam, toolA), "RP09_SAME_STREAM_OCCURRENCE_A_ADMITTED_ONCE").toBe(1)
			expect(admissionsFor(seam, toolB), "RP09_SAME_STREAM_OCCURRENCE_B_ADMITTED_ONCE").toBe(1)
			// each occurrence carries the SAME command bytes (identity is not text)
			for (const invocation of seam.executorInvocations) {
				expect(invocation.input, "RP09_SAME_STREAM_IDENTICAL_COMMAND_TEXT").toMatchObject({ command })
			}
			// no own pending: the selected scoped ALL authority admitted both directly
			expect(seam.pendingApprovalOwner(), "RP09_SAME_STREAM_NO_OWN_PENDING").toBeUndefined()
			// the ACTUAL selected authority evaluated each distinct occurrence once
			expect(
				seam.decisions.filter((d) => d.toolCallId === toolA),
				"RP09_SAME_STREAM_OCCURRENCE_A_SINGLE_AUTHORITY_EVALUATION",
			).toHaveLength(1)
			expect(
				seam.decisions.filter((d) => d.toolCallId === toolB),
				"RP09_SAME_STREAM_OCCURRENCE_B_SINGLE_AUTHORITY_EVALUATION",
			).toHaveLength(1)
			expect(
				seam.decisions.filter((d) => d.approved === true).length,
				"RP09_SAME_STREAM_SELECTED_AUTHORITY_APPROVED_BOTH",
			).toBe(2)
		} finally {
			seam.cleanup()
		}
	})
})
