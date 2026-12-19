/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W2) — SP-AUTO-IDENTITY-ORDER.
 *
 * Source-owned automatic identity + order witness. Drives the REAL production
 * seam (`fixtures/aa01-c3-c3-c2-host-response-seam.ts`).
 *
 * Recorded identities are PRODUCTION-OWNED values read synchronously at the
 * real boundary (runtime `runId`, stream `toolCallId`, live owner session,
 * epoch, bound write generation, committed override writes read back AFTER the
 * real write). Observer `seq` numbers identify OBSERVATION ORDER ONLY — they
 * are never production occurrence identity.
 *
 * When `AA01C3C4C1_SP_EVENT_OUT` is set the ordered event artifact is written
 * to that path (evidence run only; inert otherwise).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only.
 */

import { writeFileSync } from "node:fs"
import type { AgentModelEvent } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import {
	buildHostSeam,
	type DecisionRecord,
	type ExecutorAdmission,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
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

type SpEventKind = "decision" | "authority_write" | "epoch_fence" | "executor" | "pending_ask"

interface SpObservedEvent {
	seq: number
	kind: SpEventKind
	role: string
	[key: string]: unknown
}

interface SpCaseRecord {
	caseId: string
	scope: string
	events: SpObservedEvent[]
	runs: Array<{ label: string; runId: string }>
	counts: Record<string, number>
	verdict: "GREEN"
}

const SP_EVENT_ARTIFACT = (process.env.AA01C3C4C1_SP_EVENT_OUT ?? "").trim()
/**
 * Invocation-supplied qualification identity for the emitted artifact envelope.
 * These are the QUALIFICATION invocation's values; the runtime run identities
 * recorded per case (`runs[].runId`) remain the production-owned values and are
 * never replaced by the qualification identity. Inert when unset.
 */
const SP_ENVELOPE_RUN = (process.env.AA01C3C4C1_SP_RUN_ID ?? "").trim()
const SP_ENVELOPE_HEAD = (process.env.AA01C3C4C1_SP_SUBJECT_HEAD ?? "").trim()
const SP_ENVELOPE_TREE = (process.env.AA01C3C4C1_SP_SUBJECT_TREE ?? "").trim()
const artifactCases: SpCaseRecord[] = []
const flushArtifact = (): void => {
	if (SP_EVENT_ARTIFACT.length === 0) return
	writeFileSync(
		SP_EVENT_ARTIFACT,
		`${JSON.stringify(
			{
				scopeId: "SP-AUTO-IDENTITY-ORDER",
				parentRow: "P09",
				envelope: { subjectHead: SP_ENVELOPE_HEAD, subjectTree: SP_ENVELOPE_TREE, runId: SP_ENVELOPE_RUN },
				cases: artifactCases,
			},
			null,
			"\t",
		)}\n`,
		"utf8",
	)
}
const recordCase = (record: SpCaseRecord): void => {
	artifactCases.push(record)
	flushArtifact()
}

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

const inputDigestOf = (input: unknown): string => sha256(JSON.stringify(input ?? null))

const runOne = (seam: HostSeam, toolCallId: string, input: { command: string; requires_approval?: boolean }) => {
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, input), finishStep])
	return runtime.run(`occurrence ${toolCallId}`)
}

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

/**
 * Transparent synchronous recorder: every production-owned field is read at
 * the moment the REAL boundary fires (never synthesized, never awaited).
 */
const makeRecorder = (
	seam: HostSeam,
	hooks?: {
		onDecision?: (record: DecisionRecord) => void
		onExecutor?: (admission: ExecutorAdmission) => void
	},
) => {
	const events: SpObservedEvent[] = []
	let seq = 0
	let role = "subject"
	const push = (kind: SpEventKind, payload: Record<string, unknown> = {}): void => {
		events.push({ seq: (seq += 1), kind, role, ...payload })
	}
	const liveAuthority = (): Record<string, unknown> => ({
		ownerSessionId: seam.currentSessionId(),
		epoch: seam.minter.epoch,
		authorityGeneration: seam.authorityGeneration(),
		boundOverride: seam.boundOverride(),
	})
	seam.setDecisionObserver((record) => {
		push("decision", {
			toolCallId: record.toolCallId,
			decisionKind: record.kind,
			approved: record.approved,
			source: record.source,
			reason: record.reason ?? null,
			decisionInputDigest: record.inputDigest,
			...liveAuthority(),
		})
		hooks?.onDecision?.(record)
	})
	seam.setExecutorObserver((admission) => {
		push("executor", {
			toolCallId: admission.toolCallId,
			executorInputDigest: inputDigestOf(admission.input),
			runtimeRunId: admission.runId ?? null,
			executorSessionId: admission.sessionId ?? null,
			iteration: admission.iteration ?? null,
			...liveAuthority(),
		})
		hooks?.onExecutor?.(admission)
	})
	seam.setAuthorityWriteObserver((info) => {
		push("authority_write", {
			op: info.op,
			requested: info.requested ?? null,
			bound: info.bound,
			committedGeneration: info.generation,
			ownerSessionId: seam.currentSessionId(),
			epoch: seam.minter.epoch,
		})
	})
	seam.setEpochFenceObserver((info) => {
		push("epoch_fence", {
			fenceSource: info.source,
			committedEpoch: info.epoch,
			ownerSessionId: seam.currentSessionId(),
		})
	})
	return {
		events,
		push,
		setRole: (next: string) => {
			role = next
		},
	}
}

describe("C3-C4-C1-C2-C2-C3-C1 W2 — SP-AUTO-IDENTITY-ORDER source-owned ordered witness", () => {
	it("SP-AIO-1 loss-before-entry — bound-ALL decision allow, committed override loss before executor entry, zero A admission; manual NO control 0 and fresh lawful YES control 1", async () => {
		const seam = await buildHostSeam("task-sp-aio-1")
		try {
			let scheduled = false
			const rec = makeRecorder(seam, {
				onDecision: (record) => {
					if (record.toolCallId === "tc_sp_aio1_a" && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void seam.driveSessionAutoApprovalOverride("none")
						})
					}
				},
			})
			await seam.driveSessionAutoApprovalOverride("all")
			const generationAtComposition = seam.authorityGeneration()
			expect(seam.boundOverride()).toBe("all")
			const toolA = "tc_sp_aio1_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seam, toolA, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(scheduled).toBe(true)
			expect(seam.boundOverride()).toBe("none")
			expect(admissionsFor(seam, toolA), "SP_AIO1_LOSS_BEFORE_ENTRY_STALE_ADMISSION").toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			rec.setRole("control_no")
			const noId = "tc_sp_aio1_no"
			const noRun = runOne(seam, noId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const noOwner = await waitForPendingApproval(seam)
			expect(noOwner.toolCallId).toBe(noId)
			rec.push("pending_ask", {
				toolCallId: noOwner.toolCallId,
				approvalRequestId: noOwner.approvalRequestId ?? null,
				messageTs: noOwner.messageTs,
				toolName: noOwner.toolName,
			})
			expect(admissionsFor(seam, noId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			const noResult = await noRun
			expect(admissionsFor(seam, noId)).toBe(0)

			rec.setRole("control_yes")
			const yesId = "tc_sp_aio1_yes"
			const yesRun = runOne(seam, yesId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const yesOwner = await waitForPendingApproval(seam)
			expect(yesOwner.toolCallId).toBe(yesId)
			rec.push("pending_ask", {
				toolCallId: yesOwner.toolCallId,
				approvalRequestId: yesOwner.approvalRequestId ?? null,
				messageTs: yesOwner.messageTs,
				toolName: yesOwner.toolName,
			})
			expect(admissionsFor(seam, yesId)).toBe(0)
			await seam.deliverIngress("yesButtonClicked")
			const yesResult = await yesRun
			expect(admissionsFor(seam, yesId)).toBe(1)

			const events = rec.events
			const subjectDecision = events.find((e) => e.kind === "decision" && e.role === "subject" && e.toolCallId === toolA)
			expect(subjectDecision?.decisionKind).toBe("allow")
			expect(subjectDecision?.approved).toBe(true)
			expect(subjectDecision?.boundOverride).toBe("all")
			expect(subjectDecision?.authorityGeneration).toBe(generationAtComposition)
			const lossWrite = events.find(
				(e) =>
					e.kind === "authority_write" &&
					e.role === "subject" &&
					e.op === "set" &&
					e.requested === "none" &&
					e.bound === "none",
			)
			expect(lossWrite?.committedGeneration).toBe(generationAtComposition + 1)
			expect(subjectDecision!.seq as number).toBeLessThan(lossWrite!.seq as number)
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)).toHaveLength(0)
			expect(events.filter((e) => e.kind === "pending_ask" && e.role === "subject")).toHaveLength(0)
			const yesExecutor = events.filter((e) => e.kind === "executor" && e.toolCallId === yesId)
			expect(yesExecutor).toHaveLength(1)
			expect(yesExecutor[0]?.runtimeRunId).toBe(yesResult.runId)
			expect(yesExecutor[0]?.executorSessionId).toBe(seam.currentSessionId())
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === noId)).toHaveLength(0)

			recordCase({
				caseId: "SP-AIO-1",
				scope: "R11-P5a loss-before-entry + manual NO/YES controls",
				events,
				runs: [
					{ label: "subject-A", runId: subjectResult.runId },
					{ label: "control-no", runId: noResult.runId },
					{ label: "control-yes", runId: yesResult.runId },
				],
				counts: {
					subjectAdmissions: admissionsFor(seam, toolA),
					controlNoAdmissions: admissionsFor(seam, noId),
					controlYesAdmissions: admissionsFor(seam, yesId),
				},
				verdict: "GREEN",
			})
		} finally {
			seam.cleanup()
		}
	})

	it("SP-AIO-2 owner-epoch invalidation — host cancel commits the epoch fence before executor entry, zero stale admission; fresh B under its own authority admits once", async () => {
		const seam = await buildHostSeam("task-sp-aio-2")
		try {
			let scheduled = false
			const rec = makeRecorder(seam, {
				onDecision: (record) => {
					if (record.toolCallId === "tc_sp_aio2_a" && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void seam.hostCancelTask()
						})
					}
				},
			})
			await seam.driveSessionAutoApprovalOverride("all")
			const epochBefore = seam.minter.epoch
			expect(seam.boundOverride()).toBe("all")
			const toolA = "tc_sp_aio2_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seam, toolA, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(scheduled).toBe(true)
			expect(seam.minter.epoch).toBe(epochBefore + 1)
			expect(admissionsFor(seam, toolA), "SP_AIO2_OWNER_INVALIDATED_STALE_ADMISSION").toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			rec.setRole("fresh_b")
			await seam.driveSessionAutoApprovalOverride("all")
			const toolB = "tc_sp_aio2_b"
			const freshResult = await runOne(seam, toolB, {
				command: `cat ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolA)).toBe(0)

			const events = rec.events
			const subjectDecision = events.find((e) => e.kind === "decision" && e.role === "subject" && e.toolCallId === toolA)
			expect(subjectDecision?.decisionKind).toBe("allow")
			expect(subjectDecision?.epoch).toBe(epochBefore)
			const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
			expect(fence?.committedEpoch).toBe(epochBefore + 1)
			expect(subjectDecision!.seq as number).toBeLessThan(fence!.seq as number)
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)).toHaveLength(0)
			const freshExecutor = events.filter((e) => e.kind === "executor" && e.toolCallId === toolB)
			expect(freshExecutor).toHaveLength(1)
			expect(freshExecutor[0]?.runtimeRunId).toBe(freshResult.runId)
			expect(freshExecutor[0]?.epoch).toBe(epochBefore + 1)

			recordCase({
				caseId: "SP-AIO-2",
				scope: "R11-P5b owner/epoch invalidation + fresh B control",
				events,
				runs: [
					{ label: "subject-A", runId: subjectResult.runId },
					{ label: "fresh-B", runId: freshResult.runId },
				],
				counts: {
					subjectAdmissions: admissionsFor(seam, toolA),
					freshBAdmissions: admissionsFor(seam, toolB),
				},
				verdict: "GREEN",
			})
		} finally {
			seam.cleanup()
		}
	})

	it("SP-AIO-3 terminal-cancel-and-ABA — exact committed invalidation and re-enable events, zero stale admission; fresh lawful B admits once in both", async () => {
		const seamT = await buildHostSeam("task-sp-aio-3-terminal")
		let terminalRecord: SpCaseRecord
		try {
			let scheduled = false
			const rec = makeRecorder(seamT, {
				onDecision: (record) => {
					if (record.toolCallId === "tc_sp_aio3_terminal_a" && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void seamT.hostCancelTask()
							void seamT.driveSessionAutoApprovalOverride("all")
						})
					}
				},
			})
			await seamT.driveSessionAutoApprovalOverride("all")
			const epochBefore = seamT.minter.epoch
			const toolA = "tc_sp_aio3_terminal_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seamT, toolA, {
				command: `head -20 ${seamT.pkgPath}`,
				requires_approval: false,
			})
			expect(scheduled).toBe(true)
			expect(seamT.minter.epoch).toBe(epochBefore + 1)
			expect(seamT.boundOverride()).toBe("all")
			expect(admissionsFor(seamT, toolA), "SP_AIO3_TERMINAL_REVIVE_STALE_ADMISSION").toBe(0)
			expect(seamT.pendingApprovalOwner()).toBeUndefined()
			rec.setRole("fresh_b")
			const toolB = "tc_sp_aio3_terminal_b"
			const freshResult = await runOne(seamT, toolB, {
				command: `cat ${seamT.pkgPath}`,
				requires_approval: false,
			})
			expect(admissionsFor(seamT, toolB)).toBe(1)
			const events = rec.events
			const subjectDecision = events.find((e) => e.kind === "decision" && e.role === "subject" && e.toolCallId === toolA)
			const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
			expect(fence?.committedEpoch).toBe(epochBefore + 1)
			const clearWrite = events.find((e) => e.kind === "authority_write" && e.op === "clear")
			expect(clearWrite).toBeDefined()
			expect(subjectDecision!.seq as number).toBeLessThan(clearWrite!.seq as number)
			expect(clearWrite!.seq as number).toBeLessThan(fence!.seq as number)
			const reEnable = events.find(
				(e) =>
					e.kind === "authority_write" &&
					e.role === "subject" &&
					e.op === "set" &&
					e.bound === "all" &&
					(e.seq as number) > (fence!.seq as number),
			)
			expect(reEnable).toBeDefined()
			expect(fence!.seq as number).toBeLessThan(reEnable!.seq as number)
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)).toHaveLength(0)
			terminalRecord = {
				caseId: "SP-AIO-3",
				scope: "R11-P5d terminal invalidation + fresh B control",
				events,
				runs: [
					{ label: "terminal-A", runId: subjectResult.runId },
					{ label: "terminal-fresh-B", runId: freshResult.runId },
				],
				counts: {
					terminalAdmissions: admissionsFor(seamT, toolA),
					terminalFreshBAdmissions: admissionsFor(seamT, toolB),
				},
				verdict: "GREEN",
			}
		} finally {
			seamT.cleanup()
		}

		const seamA = await buildHostSeam("task-sp-aio-3-aba")
		try {
			let scheduled = false
			const rec = makeRecorder(seamA, {
				onDecision: (record) => {
					if (record.toolCallId === "tc_sp_aio3_aba_a" && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void seamA.driveSessionAutoApprovalOverride("none")
							void seamA.driveSessionAutoApprovalOverride("all")
						})
					}
				},
			})
			await seamA.driveSessionAutoApprovalOverride("all")
			const epochBefore = seamA.minter.epoch
			const generationAtDecision = seamA.authorityGeneration()
			const toolA = "tc_sp_aio3_aba_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seamA, toolA, {
				command: `head -20 ${seamA.pkgPath}`,
				requires_approval: false,
			})
			expect(scheduled).toBe(true)
			expect(seamA.minter.epoch).toBe(epochBefore)
			expect(seamA.boundOverride()).toBe("all")
			expect(admissionsFor(seamA, toolA), "SP_AIO3_ABA_STALE_ADMISSION").toBe(0)
			expect(seamA.pendingApprovalOwner()).toBeUndefined()
			rec.setRole("fresh_b")
			const toolB = "tc_sp_aio3_aba_b"
			const freshResult = await runOne(seamA, toolB, {
				command: `cat ${seamA.pkgPath}`,
				requires_approval: false,
			})
			expect(admissionsFor(seamA, toolB)).toBe(1)
			const events = rec.events
			const subjectDecision = events.find((e) => e.kind === "decision" && e.role === "subject" && e.toolCallId === toolA)
			expect(subjectDecision?.authorityGeneration).toBe(generationAtDecision)
			const lossWrite = events.find(
				(e) =>
					e.kind === "authority_write" &&
					e.role === "subject" &&
					e.op === "set" &&
					e.requested === "none" &&
					e.bound === "none",
			)
			const reEnable = events.find(
				(e) =>
					e.kind === "authority_write" &&
					e.role === "subject" &&
					e.op === "set" &&
					e.requested === "all" &&
					e.bound === "all" &&
					(e.seq as number) > (lossWrite!.seq as number),
			)
			expect(lossWrite?.committedGeneration).toBe(generationAtDecision + 1)
			expect(reEnable?.committedGeneration).toBe(generationAtDecision + 2)
			expect(subjectDecision!.seq as number).toBeLessThan(lossWrite!.seq as number)
			expect(lossWrite!.seq as number).toBeLessThan(reEnable!.seq as number)
			expect(events.filter((e) => e.kind === "epoch_fence")).toHaveLength(0)
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)).toHaveLength(0)
			recordCase({
				caseId: "SP-AIO-3",
				scope: "R11-P5d nonterminal ABA (unchanged epoch) + fresh B control",
				events,
				runs: [
					{ label: "aba-A", runId: subjectResult.runId },
					{ label: "aba-fresh-B", runId: freshResult.runId },
				],
				counts: {
					abaAdmissions: admissionsFor(seamA, toolA),
					abaFreshBAdmissions: admissionsFor(seamA, toolB),
					abaEpochDelta: seamA.minter.epoch - epochBefore,
				},
				verdict: "GREEN",
			})
			recordCase(terminalRecord)
		} finally {
			seamA.cleanup()
		}
	})

	it("SP-AIO-4 entry-before-loss inverse — executor A before the committed authority write, exactly one historical admission; next occurrence is a current manual ASK", async () => {
		const seam = await buildHostSeam("task-sp-aio-4")
		try {
			let removed = false
			const rec = makeRecorder(seam, {
				onExecutor: (admission) => {
					if (admission.toolCallId === "tc_sp_aio4_a" && !removed) {
						removed = true
						void seam.driveSessionAutoApprovalOverride("none")
					}
				},
			})
			await seam.driveSessionAutoApprovalOverride("all")
			const toolA = "tc_sp_aio4_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seam, toolA, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(removed).toBe(true)
			expect(seam.boundOverride()).toBe("none")
			expect(admissionsFor(seam, toolA)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			rec.setRole("manual_next")
			const manualId = "tc_sp_aio4_next"
			const manualRun = runOne(seam, manualId, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(manualId)
			rec.push("pending_ask", {
				toolCallId: owner.toolCallId,
				approvalRequestId: owner.approvalRequestId ?? null,
				messageTs: owner.messageTs,
				toolName: owner.toolName,
			})
			expect(admissionsFor(seam, manualId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			const manualResult = await manualRun
			expect(admissionsFor(seam, manualId)).toBe(0)

			const events = rec.events
			const subjectExecutor = events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)
			expect(subjectExecutor).toHaveLength(1)
			expect(subjectExecutor[0]?.runtimeRunId).toBe(subjectResult.runId)
			expect(subjectExecutor[0]?.boundOverride).toBe("all")
			const lossWrite = events.find(
				(e) => e.kind === "authority_write" && e.op === "set" && e.requested === "none" && e.bound === "none",
			)
			expect(subjectExecutor[0]!.seq as number).toBeLessThan(lossWrite!.seq as number)
			const nextDecision = events.find(
				(e) => e.kind === "decision" && e.role === "manual_next" && e.toolCallId === manualId,
			)
			expect(nextDecision?.decisionKind).toBe("ask")
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === manualId)).toHaveLength(0)

			recordCase({
				caseId: "SP-AIO-4",
				scope: "R11-P5c entry-before-loss inverse + next current manual ASK",
				events,
				runs: [
					{ label: "subject-A", runId: subjectResult.runId },
					{ label: "manual-next", runId: manualResult.runId },
				],
				counts: {
					historicalAdmissions: admissionsFor(seam, toolA),
					manualNextAdmissions: admissionsFor(seam, manualId),
				},
				verdict: "GREEN",
			})
		} finally {
			seam.cleanup()
		}
	})

	it("SP-AIO-5 same-stream distinct occurrences — two actual tool-call identities with equal bytes under valid ALL, one invocation per occurrence, correct owner/run identity, no own pending, no duplicate", async () => {
		const seam = await buildHostSeam("task-sp-aio-5")
		try {
			const rec = makeRecorder(seam)
			await seam.driveSessionAutoApprovalOverride("all")
			const command = `head -20 ${seam.pkgPath}`
			const toolA = "tc_sp_aio5_a"
			const toolB = "tc_sp_aio5_b"
			let modelResponses = 0
			const step = sameStreamDistinctStep([toolA, toolB], { command, requires_approval: false })
			const runtime = seam.buildRuntime([
				() => {
					modelResponses += 1
					return step()
				},
				finishStep,
			])
			const result = await runtime.run("one response two distinct automatic occurrences")
			expect(modelResponses).toBe(1)
			expect(seam.executorInvocations.length).toBe(2)
			expect(new Set(seam.executorInvocations.map((i) => i.toolCallId))).toEqual(new Set([toolA, toolB]))
			expect(admissionsFor(seam, toolA)).toBe(1)
			expect(admissionsFor(seam, toolB)).toBe(1)
			for (const invocation of seam.executorInvocations) {
				expect(invocation.input).toMatchObject({ command })
			}
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			const events = rec.events
			const subjectDecisions = events.filter((e) => e.kind === "decision" && e.role === "subject")
			expect(subjectDecisions).toHaveLength(2)
			for (const d of subjectDecisions) {
				expect(d.decisionKind).toBe("allow")
				expect(d.approved).toBe(true)
				expect(d.boundOverride).toBe("all")
			}
			for (const id of [toolA, toolB]) {
				const execs = events.filter((e) => e.kind === "executor" && e.toolCallId === id)
				expect(execs).toHaveLength(1)
				expect(execs[0]?.runtimeRunId).toBe(result.runId)
				expect(execs[0]?.executorSessionId).toBe(seam.currentSessionId())
			}
			expect(events.filter((e) => e.kind === "pending_ask")).toHaveLength(0)

			recordCase({
				caseId: "SP-AIO-5",
				scope: "R11-P5e same-stream distinct occurrences (equal bytes) + no own pending",
				events,
				runs: [{ label: "same-stream", runId: result.runId }],
				counts: {
					modelResponses,
					totalAdmissions: seam.executorInvocations.length,
					admissionsA: admissionsFor(seam, toolA),
					admissionsB: admissionsFor(seam, toolB),
				},
				verdict: "GREEN",
			})
		} finally {
			seam.cleanup()
		}
	})

	it("SP-AIO-6 safe-only base-authority late owner invalidation — base ALLOW with no bound override is blocked by the committed epoch fence; lawful no-invalidation control admits once", async () => {
		const seam = await buildHostSeam("task-sp-aio-6")
		try {
			let scheduled = false
			const rec = makeRecorder(seam, {
				onDecision: (record) => {
					if (record.toolCallId === "tc_sp_aio6_a" && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void seam.hostCancelTask()
						})
					}
				},
			})
			const persisted = seam.persistedSettings()
			;(persisted.actions as { executeSafeCommands?: boolean }).executeSafeCommands = true
			expect(seam.boundOverride()).toBe("none")
			const epochBefore = seam.minter.epoch
			const toolA = "tc_sp_aio6_a"
			rec.setRole("subject")
			const subjectResult = await runOne(seam, toolA, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(scheduled).toBe(true)
			expect(seam.minter.epoch).toBe(epochBefore + 1)
			expect(admissionsFor(seam, toolA), "SP_AIO6_BASE_AUTO_OWNER_INVALIDATED_ADMISSION").toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			rec.setRole("control")
			const controlId = "tc_sp_aio6_control"
			const controlResult = await runOne(seam, controlId, {
				command: `head -20 ${seam.pkgPath}`,
				requires_approval: false,
			})
			expect(admissionsFor(seam, controlId)).toBe(1)
			expect(admissionsFor(seam, toolA)).toBe(0)

			const events = rec.events
			const subjectDecision = events.find((e) => e.kind === "decision" && e.role === "subject" && e.toolCallId === toolA)
			expect(subjectDecision?.decisionKind).toBe("allow")
			expect(subjectDecision?.approved).toBe(true)
			expect(subjectDecision?.boundOverride).toBe("none")
			const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
			expect(fence?.committedEpoch).toBe(epochBefore + 1)
			expect(subjectDecision!.seq as number).toBeLessThan(fence!.seq as number)
			expect(events.filter((e) => e.kind === "executor" && e.toolCallId === toolA)).toHaveLength(0)
			const controlExecutor = events.filter((e) => e.kind === "executor" && e.toolCallId === controlId)
			expect(controlExecutor).toHaveLength(1)
			expect(controlExecutor[0]?.runtimeRunId).toBe(controlResult.runId)

			recordCase({
				caseId: "SP-AIO-6",
				scope: "W1a safe-only/base-authority late owner invalidation + lawful control",
				events,
				runs: [
					{ label: "subject-A", runId: subjectResult.runId },
					{ label: "control", runId: controlResult.runId },
				],
				counts: {
					subjectAdmissions: admissionsFor(seam, toolA),
					controlAdmissions: admissionsFor(seam, controlId),
				},
				verdict: "GREEN",
			})
		} finally {
			seam.cleanup()
		}
	})
})
