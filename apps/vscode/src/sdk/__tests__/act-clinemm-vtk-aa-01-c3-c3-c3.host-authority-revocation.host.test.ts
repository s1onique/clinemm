/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3 — host authority revocation and dispatch
 * admission (REAL_PRODUCTION_SEAM, NOT_LIVE, dispatch admission only).
 *
 * Reuses the shared authentic host seam (fixtures/aa01-c3-c3-c2-host-response-seam
 * .ts) which wires the REAL production authorization closures, the real
 * SdkInteractionCoordinator, the real webview RPC ingress and a counted
 * executor behind AgentRuntime.
 *
 * Substituted (declared): model provider transport (ScriptedModel), OS command
 * executor (counted executor), fixture `this` for SdkController prototype
 * methods, inert StateManager reader, stable active-session read, and the
 * rebuild coordinator `handleOverrideChanged` (idle-deferred in production).
 */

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

/**
 * Deterministic wait for the committed AWAITING_APPROVAL frame carrying a live
 * pending owner. `seam.waitForFrames(1)` returns on the pre-existing
 * subscription frame, so the witness advances on a NEW frame instead.
 */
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

const runOne = (seam: HostSeam, toolCallId: string, command: string) => {
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
	return runtime.run(`occurrence ${toolCallId}`)
}

describe("C3 P07 — actual host task-mode ingress", () => {
	it("P07-1 DEFAULT persisted manual + no bound override → genuine ASK, zero admission without approval", async () => {
		const seam = await buildHostSeam("task-c3-p07-manual")
		try {
			expect(seam.persistedSettings().actions.executeSafeCommands).toBe(false)
			expect(seam.boundOverride()).toBe("none")
			const toolCallId = "tc_c3_p07_manual"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(owner.approvalRequestId).toBeTruthy()
			expect(seam.committedTurnState()?.phase).toBe("awaiting_approval")
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.decisions.some((d) => d.toolCallId === toolCallId && d.approved === false)).toBe(true)
		} finally {
			seam.cleanup()
		}
	})

	it("P07-2 actual task-scoped ALL ingress → legitimate eligible command auto-admits once, zero own pending", async () => {
		const seam = await buildHostSeam("task-c3-p07-all")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			expect(seam.overrideRebuildCalls.length).toBe(1)
			const toolCallId = "tc_c3_p07_all"
			await runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const d = seam.decisions.find((x) => x.toolCallId === toolCallId)
			expect(d?.approved).toBe(true)
			expect(d?.kind).toBe("allow")
		} finally {
			seam.cleanup()
		}
	})

	it("P07-3 actual revoke ingress → manual resumes, no implicit persistent widening", async () => {
		const seam = await buildHostSeam("task-c3-p07-revoke")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			expect(seam.overrideRebuildCalls.length).toBe(2)
			expect(seam.overrideRebuildCalls[1]).toEqual({ prev: "all" })
			// no persistent settings widening
			expect(seam.persistedSettings().actions.executeSafeCommands).toBe(false)
			const toolCallId = "tc_c3_p07_revoked"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("P07-4 fresh valid scoped ALL after restore → one legitimate fresh admission", async () => {
		const seam = await buildHostSeam("task-c3-p07-fresh-all")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			await seam.driveSessionAutoApprovalOverride("none")
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const toolCallId = "tc_c3_p07_fresh"
			await runOne(seam, toolCallId, `cat ${seam.pkgPath}`)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})
})

describe("C3 P11 — current-occurrence revocation before dispatch", () => {
	it("R11-1 auto path: revocation through the real ingress after the authority snapshot at the real await must not stale-dispatch", async () => {
		const seam = await buildHostSeam("task-c3-r11-1")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			let gateEnteredResolve: (() => void) | undefined
			const gateEntered = new Promise<void>((r) => {
				gateEnteredResolve = r
			})
			let releaseGate: (() => void) | undefined
			seam.setPathAuthorityGate(async () => {
				gateEnteredResolve?.()
				await new Promise<void>((r) => {
					releaseGate = r
				})
			})

			const toolCallId = "tc_c3_r11_1"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			await gateEntered
			// The authority evaluation has started and reached its real async
			// boundary. Revoke A through the REAL host ingress before the
			// irreversible dispatch boundary.
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			seam.setPathAuthorityGate(undefined)
			releaseGate?.()

			// Contract (frozen model: Compose(base, overrideValid=false) => base =>
			// OrdinaryAsk; AA08_PreDispatchRevokeBlocks): a revocation that wins the
			// ordering must not allow a stale automatic dispatch. The occurrence
			// falls to a genuine manual ASK with zero admissions.
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			await seam.deliverIngress("noButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-4 dispatch wins: revocation after the committed admission cannot erase it and adds no extra admission", async () => {
		const seam = await buildHostSeam("task-c3-r11-4")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const toolCallId = "tc_c3_r11_4"
			await runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			// inverse order: revoke AFTER the committed admission
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-5 fresh positive: under new valid authority a fresh eligible occurrence dispatches once", async () => {
		const seam = await buildHostSeam("task-c3-r11-5")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			await seam.driveSessionAutoApprovalOverride("none")
			await seam.driveSessionAutoApprovalOverride("all")
			const toolCallId = "tc_c3_r11_5"
			await runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-2 manual path: teardown/revocation before dispatch cannot admit the old occurrence", async () => {
		const seam = await buildHostSeam("task-c3-r11-2")
		try {
			expect(seam.boundOverride()).toBe("none")
			const toolCallId = "tc_c3_r11_2"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			seam.coordinator.clearPending("Task cancelled")
			await run
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			// a late stale YES for the cancelled occurrence cannot admit it
			await seam.deliverIngress("yesButtonClicked")
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-3 actual owner switch during evaluation: old-owner ALL snapshot cannot grant or dispatch under the new active owner", async () => {
		const seam = await buildHostSeam("task-c3-r11-3")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const epochBefore = seam.minter.epoch

			let gateEnteredResolve: (() => void) | undefined
			const gateEntered = new Promise<void>((r) => {
				gateEnteredResolve = r
			})
			let releaseGate: (() => void) | undefined
			seam.setPathAuthorityGate(async () => {
				gateEnteredResolve?.()
				await new Promise<void>((r) => {
					releaseGate = r
				})
			})

			const toolCallId = "tc_c3_r11_3"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			await gateEntered
			// REAL host owner switch while the authority evaluation is suspended:
			// the active session id moves to the new owner AND the epoch fence bumps
			// (frozen model `SwitchIdentity`).
			seam.switchActiveOwner("task-c3-r11-3-successor")
			expect(seam.currentSessionId()).toBe("task-c3-r11-3-successor")
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			seam.setPathAuthorityGate(undefined)
			releaseGate?.()

			await run
			// The old owner's ALL snapshot is not the new owner's authority and the
			// occurrence is not the new owner's occurrence: no dispatch, and no stale
			// approval publication under the new active owner.
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const decision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(decision?.approved).not.toBe(true)
		} finally {
			seam.cleanup()
		}
	})
})

const boundResponse = (responseType: "yesButtonClicked" | "noButtonClicked", approvalRequestId: string | undefined) =>
	AskResponseRequest.create({
		responseType,
		...approvalRequestIdFields(approvalRequestId),
	})

describe("C3 W2 — actual P08/A2 host lifecycle composition", () => {
	it("L1-H host cancel + owner switch: old A bound response is inert, B has fresh identity and own dispatch, no borrowed override", async () => {
		const seam = await buildHostSeam("task-c3-l1h")
		try {
			const toolCallIdA = "tc_c3_l1h_a"
			const runA = runOne(seam, toolCallIdA, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			expect(ownerA.toolCallId).toBe(toolCallIdA)
			const idA = ownerA.approvalRequestId
			expect(idA).toBeTruthy()

			// real host cancel ingress tears down A (clearPending + fence)
			await seam.hostCancelTask()
			await runA
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(admissionsFor(seam, toolCallIdA)).toBe(0)

			// switch to actual owner B: no borrowed override
			seam.switchActiveOwner("task-c3-l1h-b")
			expect(seam.currentSessionId()).toBe("task-c3-l1h-b")
			expect(seam.boundOverride()).toBe("none")

			const toolCallIdB = "tc_c3_l1h_b"
			const runB = runOne(seam, toolCallIdB, `head -20 ${seam.pkgPath}`)
			const ownerB = await waitForPendingApproval(seam)
			expect(ownerB.toolCallId).toBe(toolCallIdB)
			expect(ownerB.approvalRequestId).toBeTruthy()
			expect(ownerB.approvalRequestId).not.toBe(idA)

			// incoming old A bound response is inert while B is pending
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", idA))
			expect(seam.pendingApprovalOwner()?.toolCallId).toBe(toolCallIdB)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(ownerB.approvalRequestId)
			expect(admissionsFor(seam, toolCallIdA)).toBe(0)
			expect(admissionsFor(seam, toolCallIdB)).toBe(0)

			// B's own bound YES dispatches exactly once
			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)
			expect(admissionsFor(seam, toolCallIdA)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("L2-H actual host cancel invalidates the pending occurrence; a late bound response cannot revive it", async () => {
		const seam = await buildHostSeam("task-c3-l2h")
		try {
			const toolCallId = "tc_c3_l2h"
			const run = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			const epochBefore = seam.minter.epoch

			await seam.hostCancelTask()
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", owner.approvalRequestId))
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.queuedFollowUps.length).toBe(0)
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("L3-H resume same logical task after cancel: epoch fence prevents identity reuse; old token cannot settle the new occurrence", async () => {
		const seam = await buildHostSeam("task-c3-l3h")
		try {
			const toolCallId = "tc_c3_l3h"
			const runA = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const ownerA = await waitForPendingApproval(seam)
			expect(ownerA.toolCallId).toBe(toolCallId)
			const idA = ownerA.approvalRequestId
			const epochBefore = seam.minter.epoch

			await seam.hostCancelTask()
			await runA
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)

			// resume the SAME logical task (same sessionId, same toolCallId, same text)
			const runB = runOne(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const ownerB = await waitForPendingApproval(seam)
			expect(ownerB.approvalRequestId).toBeTruthy()
			expect(ownerB.approvalRequestId).not.toBe(idA)
			expect(ownerB.messageTs).not.toBe(ownerA.messageTs)

			// old token cannot settle the new occurrence
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", idA))
			expect(seam.pendingApprovalOwner()?.toolCallId).toBe(toolCallId)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(ownerB.approvalRequestId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			// fresh valid token dispatches once
			await seam.deliverIngress("yesButtonClicked")
			await runB
			expect(admissionsFor(seam, toolCallId)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})
})
