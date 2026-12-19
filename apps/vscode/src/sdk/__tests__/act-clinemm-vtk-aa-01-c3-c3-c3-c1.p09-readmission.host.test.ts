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

import { writeFileSync } from "node:fs"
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

/**
 * Wait for a NEW pending whose host-minted `messageTs` differs from a previous
 * one. ACT-CLINEMM-VTK-AA-01-C3-C3-C1-C2-C2-C2 (RP-12): the occurrence identity
 * is host-minted per occurrence; waiting on the fresh messageTs (never on the
 * approvalRequestId) keeps the wait itself independent of the binding under
 * test, so a mutant that collapses identity is still reached by the witness.
 */
const waitForPendingApprovalAfterMessageTs = async (
	seam: HostSeam,
	previousMessageTs: number | undefined,
): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 400; guard++) {
		const owner = seam.pendingApprovalOwner()
		const last = seam.frames[seam.frames.length - 1]
		if (owner && owner.messageTs !== previousMessageTs && last?.turnPhase === "awaiting_approval") {
			return owner
		}
		await seam.waitForFrames(seam.frames.length + 1)
	}
	throw new Error("no NEW awaiting_approval frame with a distinct pending messageTs was observed")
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

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — MINIMAL TEST-ONLY EFFECT SIDECAR
 * for RP-14 (M20b). ADDITIVE OBSERVER ONLY: written exclusively when the
 * invocation supplies `AA01C3C4C1_RP14_EFFECT_OUT`. No production code is
 * instrumented, no assertion above is relaxed, and the emitted facts are the
 * same effect counts / identities the cases already assert. Every entry is
 * bound to the invocation-supplied run id and subject identity.
 */
const RP14_EFFECT_OUT = (process.env.AA01C3C4C1_RP14_EFFECT_OUT ?? "").trim()
interface Rp14EffectRecord {
	readonly caseId: string
	readonly verdict: "GREEN"
	readonly effects: Readonly<Record<string, number | boolean | string>>
	readonly identities: Readonly<Record<string, string>>
}
const rp14EffectCases: Rp14EffectRecord[] = []
const recordRp14Effect = (record: Rp14EffectRecord): void => {
	if (RP14_EFFECT_OUT.length === 0) return
	const runId = (process.env.AA01C3C4C1_RUN_ID ?? "").trim()
	const head = (process.env.AA01C3C4C1_SUBJECT_HEAD ?? "").trim()
	const tree = (process.env.AA01C3C4C1_SUBJECT_TREE ?? "").trim()
	if (runId.length === 0 || head.length === 0 || tree.length === 0) {
		throw new Error("RP14 effect artifact production requires explicit AA01C3C4C1_RUN_ID / SUBJECT_HEAD / SUBJECT_TREE")
	}
	rp14EffectCases.push(record)
	writeFileSync(
		RP14_EFFECT_OUT,
		`${JSON.stringify(
			{
				scopeId: "RP14-FRESH-OCCURRENCE-ADMISSIBLE",
				proofFamily: "M20b",
				actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2",
				runId,
				subject: { head, tree },
				cases: rp14EffectCases,
			},
			null,
			"\t",
		)}\n`,
		"utf8",
	)
}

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

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 (W2 — RP-11): rejection is TERMINAL
	 * for the rejected occurrence. The JOINED sequence — not a NO-to-YES decision
	 * inversion:
	 *   pending A (manual) -> matching NO settles rejected (zero A admission) ->
	 *   delayed/repeated bound YES(A) with NO live slot neither dispatches A nor
	 *   promotes a generic follow-up/queue -> genuinely new B pending keeps its
	 *   own identity against stale A tokens -> matching YES(B) admits B exactly
	 *   once and never A.
	 */
	it("A09-10 rejection terminality: matching NO settles A (zero admission); delayed bound YES(A) with no live slot neither dispatches A nor promotes a generic follow-up; fresh B keeps its identity against stale A tokens and admits exactly once on its own YES", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-10")
		try {
			const toolA = "tc_a09_10_a"
			const runA = runOne(seam, toolA, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			expect(ownerA.toolCallId, "RP11_PENDING_A_TOOLCALL").toBe(toolA)
			expect(ownerA.approvalRequestId, "RP11_PENDING_A_HOST_IDENTITY").toBeTruthy()
			expect(admissionsFor(seam, toolA), "RP11_PENDING_A_ZERO_ADMISSION").toBe(0)

			// matching NO through the actual ingress settles A rejected
			await seam.deliverIngress("noButtonClicked")
			await runA
			expect(admissionsFor(seam, toolA), "RP11_REJECTED_A_ADMISSION_COUNT").toBe(0)
			expect(seam.pendingApprovalOwner(), "RP11_REJECTED_PENDING_SETTLED").toBeUndefined()

			// delayed/repeated bound YES(A) (and a bound NO(A)) with NO live slot
			const queuedBefore = seam.queuedFollowUps.length
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", ownerA.approvalRequestId))
			expect(admissionsFor(seam, toolA), "RP11_STALE_BOUND_A_NO_DISPATCH").toBe(0)
			expect(seam.executor, "RP11_STALE_BOUND_A_NO_EXECUTOR").toHaveBeenCalledTimes(0)
			expect(seam.queuedFollowUps.length, "RP11_STALE_BOUND_RESPONSE_ROUTE").toBe(queuedBefore)
			expect(seam.pendingApprovalOwner(), "RP11_STALE_BOUND_NO_PENDING_PROMOTION").toBeUndefined()

			// genuinely new B pending: distinct identity, zero admission until authorized
			const toolB = "tc_a09_10_b"
			const runB = runOne(seam, toolB, `cat ${seam.pkgPath}`)
			const ownerB = await waitForPendingApprovalAfterMessageTs(seam, ownerA.messageTs)
			expect(ownerB.toolCallId, "RP11_FRESH_B_PENDING_CONSERVED").toBe(toolB)
			expect(ownerB.approvalRequestId, "RP11_FRESH_B_PENDING_CONSERVED").not.toBe(ownerA.approvalRequestId)
			expect(admissionsFor(seam, toolB), "RP11_FRESH_B_ZERO_ADMISSION").toBe(0)

			// delayed bound YES(A) and NO(A) while B is pending: B unchanged, no admission
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", ownerA.approvalRequestId))
			const stillB = seam.pendingApprovalOwner()
			expect(stillB?.approvalRequestId, "RP11_FRESH_B_PENDING_CONSERVED").toBe(ownerB.approvalRequestId)
			expect(stillB?.toolCallId, "RP11_FRESH_B_PENDING_CONSERVED").toBe(toolB)
			expect(stillB?.messageTs, "RP11_FRESH_B_PENDING_CONSERVED").toBe(ownerB.messageTs)
			expect(admissionsFor(seam, toolA), "RP11_NO_A_ADMISSION_WHILE_B_PENDING").toBe(0)
			expect(admissionsFor(seam, toolB), "RP11_NO_B_ADMISSION_BEFORE_AUTHORIZATION").toBe(0)

			// matching YES(B) admits B exactly once and never A
			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolB), "RP11_FRESH_B_ADMITTED_ONCE").toBe(1)
			expect(admissionsFor(seam, toolA), "RP11_NEVER_A").toBe(0)
			expect(seam.executor, "RP11_EXACTLY_ONE_EXECUTOR").toHaveBeenCalledTimes(1)
			expect(seam.executorInvocations[0]?.toolCallId, "RP11_FRESH_B_EXECUTOR_IDENTITY").toBe(toolB)
			expect(seam.pendingApprovalOwner(), "RP11_FINAL_PENDING_SETTLED").toBeUndefined()
			// ACT-C7-C2: test-only RP-14 effect sidecar (ADDITIVE OBSERVER ONLY).
			recordRp14Effect({
				caseId: "A09-10",
				verdict: "GREEN",
				effects: {
					rejectedAAdmissions: admissionsFor(seam, toolA),
					staleBoundQueuedDelta: seam.queuedFollowUps.length - queuedBefore,
					freshBAdmissions: admissionsFor(seam, toolB),
					executorInvocations: seam.executorInvocations.length,
					freshBIdentityDistinct: ownerB.approvalRequestId !== ownerA.approvalRequestId,
					finalPendingSettled: seam.pendingApprovalOwner() === undefined,
				},
				identities: {
					aApprovalRequestId: ownerA.approvalRequestId ?? "",
					bApprovalRequestId: ownerB.approvalRequestId ?? "",
				},
			})
		} finally {
			seam.cleanup()
		}
	})

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 (W2 — RP-12): IMMUTABLE occurrence
	 * identity binding. A shared string `toolCallId` is NOT the full occurrence
	 * identity: the host mints a fresh monotonic `messageTs` and derives a fresh
	 * `approvalRequestId` per lawful emission.
	 */
	it("A09-11 immutable occurrence identity: two lawful fresh occurrences with the SAME toolCallId and DIFFERENT command bytes get distinct host-minted messageTs + approvalRequestId; the old A token cannot touch B or admit B's input; B stays actionable with its exact current input and its own token admits it exactly once", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-11")
		try {
			const toolCallId = "tc_a09_11"
			const commandA = `head -20 ${seam.pkgPath}`
			const commandB = `cat ${seam.pkgPath}`

			const runA = runOne(seam, toolCallId, commandA)
			const ownerA = await waitForPendingApproval(seam)
			expect(ownerA.approvalRequestId, "RP12_FRESH_HOST_IDENTITY").toBeTruthy()
			await seam.deliverIngress("noButtonClicked")
			await runA
			const rejectedAAdmissions = admissionsFor(seam, toolCallId)
			expect(rejectedAAdmissions, "RP12_REJECTED_A_ADMISSION_COUNT").toBe(0)

			// a SECOND lawful emission reusing the SAME stable toolCallId, DIFFERENT bytes
			const runB = runOne(seam, toolCallId, commandB)
			const ownerB = await waitForPendingApprovalAfterMessageTs(seam, ownerA.messageTs)
			expect(ownerB.toolCallId, "RP12_FRESH_HOST_IDENTITY").toBe(toolCallId)
			// host-minted identity differs across fresh occurrences
			expect(ownerB.messageTs, "RP12_FRESH_HOST_IDENTITY").not.toBe(ownerA.messageTs)
			expect(ownerB.approvalRequestId, "RP12_FRESH_HOST_IDENTITY").not.toBe(ownerA.approvalRequestId)
			expect(admissionsFor(seam, toolCallId), "RP12_FRESH_B_ZERO_ADMISSION").toBe(0)

			// correlate owner/session/epoch + messageTs + toolCallId in the identity
			const partsB = (ownerB.approvalRequestId ?? "").split(".")
			expect(partsB[0], "RP12_FRESH_HOST_IDENTITY").toBe("apv1")
			expect(decodeURIComponent(partsB[1] ?? ""), "RP12_FRESH_HOST_IDENTITY").toBe(seam.currentSessionId())
			expect(partsB[2], "RP12_FRESH_HOST_IDENTITY").toBe(String(seam.minter.epoch))
			expect(partsB[3], "RP12_FRESH_HOST_IDENTITY").toBe(String(ownerB.messageTs))
			expect(decodeURIComponent(partsB[4] ?? ""), "RP12_FRESH_HOST_IDENTITY").toBe(toolCallId)

			// the OLD A token cannot affect B or admit B's input
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerA.approvalRequestId))
			const afterOld = seam.pendingApprovalOwner()
			expect(afterOld?.approvalRequestId, "RP12_FOREIGN_TOKEN_PENDING_CONSERVED").toBe(ownerB.approvalRequestId)
			expect(afterOld?.toolCallId, "RP12_FOREIGN_TOKEN_PENDING_CONSERVED").toBe(toolCallId)
			expect(afterOld?.messageTs, "RP12_FOREIGN_TOKEN_PENDING_CONSERVED").toBe(ownerB.messageTs)
			expect(admissionsFor(seam, toolCallId), "RP12_FOREIGN_TOKEN_PENDING_CONSERVED").toBe(0)

			// B remains actionable and immutable with EXACTLY its current input
			expect(seam.pendingApprovalOwner()?.approvalRequestId, "RP12_B_FRESH_IDENTITY_STILL_LIVE").toBe(
				ownerB.approvalRequestId,
			)
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", ownerB.approvalRequestId))
			await runB
			expect(admissionsFor(seam, toolCallId), "RP12_BOUND_EXECUTOR_INPUT").toBe(1)
			expect(seam.executorInvocations[0]?.input, "RP12_BOUND_EXECUTOR_INPUT").toMatchObject({ command: commandB })
			expect(seam.executor, "RP12_BOUND_EXACTLY_ONCE").toHaveBeenCalledTimes(1)
			expect(seam.pendingApprovalOwner(), "RP12_FINAL_PENDING_SETTLED").toBeUndefined()
			// ACT-C7-C2: test-only RP-14 effect sidecar (ADDITIVE OBSERVER ONLY).
			recordRp14Effect({
				caseId: "A09-11",
				verdict: "GREEN",
				effects: {
					rejectedAAdmissions: rejectedAAdmissions,
					freshBAdmissions: admissionsFor(seam, toolCallId) - rejectedAAdmissions,
					executorInvocations: seam.executorInvocations.length,
					freshIdentityDistinct:
						ownerB.approvalRequestId !== ownerA.approvalRequestId && ownerB.messageTs !== ownerA.messageTs,
					pendingConservedAfterForeignToken: afterOld?.approvalRequestId === ownerB.approvalRequestId,
				},
				identities: {
					aApprovalRequestId: ownerA.approvalRequestId ?? "",
					bApprovalRequestId: ownerB.approvalRequestId ?? "",
				},
			})
		} finally {
			seam.cleanup()
		}
	})

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 (W2 — RP-14): a rejection does not
	 * POISON a fresh lawful occurrence. A genuinely distinct B after rejected A
	 * is evaluated on B's OWN current authority (never A's rejection), admits
	 * exactly once on its own authority, and A remains terminal.
	 */
	it("A09-12 rejection does not poison a fresh lawful occurrence: matching NO yields zero A admission; a genuinely new B is evaluated on B's own authority (manual ASK then own bound YES admits once; a valid scoped ALL admits a later fresh C once with no own pending); A stays terminal", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-a09-12")
		try {
			const toolA = "tc_a09_12_a"
			const runA = runOne(seam, toolA, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			await seam.deliverIngress("noButtonClicked")
			await runA
			expect(admissionsFor(seam, toolA), "RP14_REJECTED_A_ZERO_ADMISSION").toBe(0)
			expect(seam.pendingApprovalOwner(), "RP14_REJECTED_A_PENDING_SETTLED").toBeUndefined()
			expect(
				seam.decisions.filter((d) => d.toolCallId === toolA),
				"RP14_REJECTED_A_EVALUATED_ONCE",
			).toHaveLength(1)

			// genuinely new B under lawful manual approval, on B's own authority
			const toolB = "tc_a09_12_b"
			const commandB = `cat ${seam.pkgPath}`
			const runB = runOne(seam, toolB, commandB)
			const ownerB = await waitForPendingApprovalAfterMessageTs(seam, ownerA.messageTs)
			expect(ownerB.toolCallId, "RP14_FRESH_B_IDENTITY").toBe(toolB)
			expect(ownerB.approvalRequestId, "RP14_FRESH_B_IDENTITY").not.toBe(ownerA.approvalRequestId)
			expect(
				seam.decisions.filter((d) => d.toolCallId === toolB),
				"RP14_FRESH_B_AUTHORITY_EVALUATED",
			).toHaveLength(1)
			expect(admissionsFor(seam, toolB), "RP14_FRESH_B_ZERO_ADMISSION_BEFORE_YES").toBe(0)

			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolB), "RP14_FRESH_B_ADMISSION").toBe(1)
			expect(admissionsFor(seam, toolA), "RP14_NO_REJECTED_A_REVIVAL").toBe(0)
			expect(seam.executorInvocations[0]?.input, "RP14_FRESH_B_CURRENT_INPUT").toMatchObject({ command: commandB })
			expect(seam.pendingApprovalOwner(), "RP14_FRESH_B_SETTLED").toBeUndefined()

			// valid scoped ALL control: a further fresh C is admitted by its own authority
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride(), "RP14_SCOPED_ALL_BOUND").toBe("all")
			const toolC = "tc_a09_12_c"
			const runC = runOne(seam, toolC, `cat ${seam.pkgPath}`)
			await runC
			expect(admissionsFor(seam, toolC), "RP14_FRESH_C_ADMISSION").toBe(1)
			expect(admissionsFor(seam, toolA), "RP14_NO_REJECTED_A_REVIVAL").toBe(0)
			expect(seam.executor, "RP14_EXACT_EXECUTOR_COUNT").toHaveBeenCalledTimes(2)
			expect(seam.pendingApprovalOwner(), "RP14_FRESH_C_NO_OWN_PENDING").toBeUndefined()
			// ACT-C7-C2: test-only RP-14 effect sidecar (ADDITIVE OBSERVER ONLY).
			recordRp14Effect({
				caseId: "A09-12",
				verdict: "GREEN",
				effects: {
					rejectedAAdmissions: admissionsFor(seam, toolA),
					freshBAdmissions: admissionsFor(seam, toolB),
					freshCAdmissions: admissionsFor(seam, toolC),
					executorInvocations: seam.executorInvocations.length,
					freshBIdentityDistinct: ownerB.approvalRequestId !== ownerA.approvalRequestId,
				},
				identities: {
					aApprovalRequestId: ownerA.approvalRequestId ?? "",
					bApprovalRequestId: ownerB.approvalRequestId ?? "",
				},
			})
		} finally {
			seam.cleanup()
		}
	})
})
