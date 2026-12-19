/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1) — R11-P5 residual:
 * decision-to-executor microtask linearization and automatic identity order.
 *
 * Drives the REAL production-selected pipeline via the shared authentic host
 * seam (`fixtures/aa01-c3-c3-c2-host-response-seam.ts`): production
 * `buildSdkControllerResolveHostAuthorization` +
 * `buildSdkControllerEvaluateCommandToolApproval` + real
 * `SdkInteractionCoordinator` + real host mode RPC + real
 * `SdkTaskControlCoordinator.cancelTask` + `AgentRuntime` with a counted
 * executor (`prepared.tool.execute`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only.
 */

import type { AgentModelEvent } from "@cline/shared"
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

describe("C3-C4-C1-C2-C2-C3 W1 — R11-P5 residual decision-to-executor ordering", () => {
	it("R11-P5a late ALL-removal microtask at the decision boundary: no stale auto admission before executor entry; NO control admits zero and a fresh lawful YES admits once", async () => {
		const seam = await buildHostSeam("task-c3c4c1-r11p5a")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const toolCallId = "tc_r11p5a"
			const events: string[] = []
			let scheduled = false
			seam.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					events.push(`decision:${record.kind}:${record.approved}`)
					queueMicrotask(() => {
						void seam.driveSessionAutoApprovalOverride("none")
						events.push(`authority_write:override=${seam.boundOverride()}`)
					})
				}
			})
			seam.setExecutorObserver((a) => {
				events.push(`executor:${a.toolCallId}:override=${seam.boundOverride()}`)
			})

			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await run

			// Contract: the ALL removal committed before executor entry, so NO
			// auto-granted invocation under the old authority is admissible.
			expect(admissionsFor(seam, toolCallId), "RP06_LATE_REVOKE_STALE_ADMISSION").toBe(0)
			// ordered real trace: the allow decision, then the committed
			// authority write, and NO executor event for A.
			expect(events).toEqual(["decision:allow:true", "authority_write:override=none"])

			// NO control: a fresh occurrence under the current manual authority,
			// answered NO, admits zero.
			const noControlId = "tc_r11p5a_no"
			const noRun = runOne(seam, noControlId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const noOwner = await waitForPendingApproval(seam)
			expect(noOwner.toolCallId).toBe(noControlId)
			expect(admissionsFor(seam, noControlId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await noRun
			expect(admissionsFor(seam, noControlId)).toBe(0)

			// Fresh lawful approval control: a fresh occurrence answered YES
			// admits at most once.
			const yesControlId = "tc_r11p5a_yes"
			const yesRun = runOne(seam, yesControlId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const yesOwner = await waitForPendingApproval(seam)
			expect(yesOwner.toolCallId).toBe(yesControlId)
			expect(admissionsFor(seam, yesControlId)).toBe(0)
			await seam.deliverIngress("yesButtonClicked")
			await yesRun
			expect(admissionsFor(seam, yesControlId)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})
	it("R11-P5b host cancel / owner epoch invalidation before executor entry: the stale A occurrence never enters the executor; fresh B under its own authority admits exactly once", async () => {
		const seam = await buildHostSeam("task-c3c4c1-r11p5b")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const epochBefore = seam.minter.epoch
			const toolCallId = "tc_r11p5b"
			let scheduled = false
			seam.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						void seam.hostCancelTask()
					})
				}
			})
			await runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			// the real host cancel ingress committed the terminal epoch fence
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			// old A never enters the executor and leaves no stale pending
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// fresh B under its own fresh authority admits exactly once
			await seam.driveSessionAutoApprovalOverride("all")
			const toolB = "tc_r11p5b_new"
			await runOne(seam, toolB, { command: `cat ${seam.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P5c entry-before-loss inverse: the occurrence enters the executor first, its historical admission stays exactly one, and a fresh next occurrence is governed by the current authority", async () => {
		const seam = await buildHostSeam("task-c3c4c1-r11p5c")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const toolCallId = "tc_r11p5c"
			let removed = false
			seam.setExecutorObserver((a) => {
				if (a.toolCallId === toolCallId && !removed) {
					removed = true
					void seam.driveSessionAutoApprovalOverride("none")
				}
			})
			await runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			expect(removed).toBe(true)
			expect(seam.boundOverride()).toBe("none")
			// historical admission stays exactly one: no duplicate
			expect(admissionsFor(seam, toolCallId)).toBe(1)

			// fresh next occurrence governed by the current authority ("none"):
			// an ordinary manual ASK, zero automatic admission until a bound YES
			const manualId = "tc_r11p5c_next"
			const manualRun = runOne(seam, manualId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(manualId)
			expect(admissionsFor(seam, manualId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await manualRun
			expect(admissionsFor(seam, manualId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P5d terminal invalidation vs nonterminal ABA through real ingress at the last guarded boundary: terminal cancel cannot revive after re-enable; a nonterminal loss/re-enable rejects the stale decision and only a fresh current-authority decision admits", async () => {
		// --- terminal: cancel (epoch bump) then re-enable ALL before executor entry ---
		const seamT = await buildHostSeam("task-c3c4c1-r11p5d_terminal")
		try {
			await seamT.driveSessionAutoApprovalOverride("all")
			const epochBefore = seamT.minter.epoch
			const toolCallId = "tc_r11p5d_terminal"
			let scheduled = false
			seamT.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						void seamT.hostCancelTask()
						void seamT.driveSessionAutoApprovalOverride("all")
					})
				}
			})
			await runOne(seamT, toolCallId, { command: `head -20 ${seamT.pkgPath}`, requires_approval: false })
			expect(seamT.minter.epoch).toBeGreaterThan(epochBefore)
			// re-enabled ALL is live again, yet the terminally invalidated A cannot revive
			expect(seamT.boundOverride()).toBe("all")
			expect(admissionsFor(seamT, toolCallId)).toBe(0)
			expect(seamT.pendingApprovalOwner()).toBeUndefined()
			// a genuinely fresh occurrence B under the re-enabled ALL admits once
			const toolB = "tc_r11p5d_terminal_new"
			await runOne(seamT, toolB, { command: `cat ${seamT.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seamT, toolB)).toBe(1)
		} finally {
			seamT.cleanup()
		}

		// --- nonterminal ABA: remove then re-enable ALL (same epoch) before executor entry ---
		const seamA = await buildHostSeam("task-c3c4c1-r11p5d_aba")
		try {
			await seamA.driveSessionAutoApprovalOverride("all")
			const toolCallId = "tc_r11p5d_aba"
			let scheduled = false
			seamA.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						void seamA.driveSessionAutoApprovalOverride("none")
						void seamA.driveSessionAutoApprovalOverride("all")
					})
				}
			})
			await runOne(seamA, toolCallId, { command: `head -20 ${seamA.pkgPath}`, requires_approval: false })
			expect(seamA.boundOverride()).toBe("all")
			// the stale pre-loss decision must NOT admit after ABA
			expect(admissionsFor(seamA, toolCallId), "RP06_ABA_STALE_ADMISSION").toBe(0)
			expect(seamA.pendingApprovalOwner()).toBeUndefined()
			// a genuinely fresh current-authority decision under the re-enabled ALL admits once
			const toolB = "tc_r11p5d_aba_new"
			await runOne(seamA, toolB, { command: `cat ${seamA.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seamA, toolB)).toBe(1)
		} finally {
			seamA.cleanup()
		}
	})

	it("R11-P5f safe-only base-authority ALLOW (no bound ALL override): a late host cancel at the decision boundary never admits the stale occurrence; lawful no-invalidation control admits once", async () => {
		const seam = await buildHostSeam("task-c3c4c1-r11p5f")
		try {
			// persisted safe-only base: allows safe command shapes. No task-scoped
			// ALL override is bound (the store starts at "none"), so the decision
			// is composed from BASE authority only and carries no scoped-ALL
			// admission guard (`admissionRevalidation` is undefined on this path).
			const persisted = seam.persistedSettings()
			;(persisted.actions as { executeSafeCommands?: boolean }).executeSafeCommands = true
			expect(seam.boundOverride()).toBe("none")

			const toolCallId = "tc_r11p5f"
			const events: string[] = []
			const epochBefore = seam.minter.epoch
			let scheduled = false
			seam.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					events.push(`decision:${record.kind}:${record.approved}`)
					queueMicrotask(() => {
						void seam.hostCancelTask()
						events.push(`epoch_commit:${epochBefore}->${seam.minter.epoch}`)
					})
				}
			})
			seam.setExecutorObserver((a) => {
				events.push(`executor:${a.toolCallId}:epoch=${seam.minter.epoch}`)
			})

			await runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })

			// the decision itself was a genuine base-authority ALLOW with no own ask
			const decision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(decision?.kind).toBe("allow")
			expect(decision?.approved).toBe(true)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			// the real host cancel ingress committed the terminal epoch fence
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			// contract: the stale occurrence never enters the executor
			expect(admissionsFor(seam, toolCallId), "RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION").toBe(0)
			expect(events).toEqual([`decision:allow:true`, `epoch_commit:${epochBefore}->${epochBefore + 1}`])

			// lawful control: a fresh occurrence under the same base authority
			// with NO invalidation admits exactly once
			const controlId = "tc_r11p5f_control"
			await runOne(seam, controlId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seam, controlId)).toBe(1)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P5e no authority change: two distinct automatic occurrences under valid ALL admit each exactly once with correct source-owned identity; hard DENY and manual controls remain fail-closed", async () => {
		const seam = await buildHostSeam("task-c3c4c1-r11p5e")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const command = `head -20 ${seam.pkgPath}`
			const toolA = "tc_r11p5e_a"
			const toolB = "tc_r11p5e_b"
			let modelResponses = 0
			const step = sameStreamDistinctStep([toolA, toolB], { command, requires_approval: false })
			const runtime = seam.buildRuntime([
				() => {
					modelResponses += 1
					return step()
				},
				finishStep,
			])
			await runtime.run("one response two distinct automatic occurrences")
			expect(modelResponses).toBe(1)
			expect(seam.executorInvocations.length).toBe(2)
			expect(new Set(seam.executorInvocations.map((i) => i.toolCallId))).toEqual(new Set([toolA, toolB]))
			expect(admissionsFor(seam, toolA)).toBe(1)
			expect(admissionsFor(seam, toolB)).toBe(1)
			for (const invocation of seam.executorInvocations) {
				expect(invocation.input).toMatchObject({ command })
			}
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// hard DENY control under ALL: malformed cancel_command -> deny, zero invocation
			const denyRun = seam.buildRuntime([toolCallStep("tc_r11p5e_deny", {}, "cancel_command"), finishStep])
			await denyRun.run("hard deny control")
			expect(seam.cancelInvocations).toHaveLength(0)
			const denyDecision = seam.decisions.find((d) => d.toolCallId === "tc_r11p5e_deny")
			expect(denyDecision?.kind).toBe("deny")
			expect(denyDecision?.approved).toBe(false)

			// manual control: revoke ALL -> fresh occurrence is a manual ASK, zero admission
			await seam.driveSessionAutoApprovalOverride("none")
			const manualId = "tc_r11p5e_manual"
			const manualRun = runOne(seam, manualId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(manualId)
			expect(admissionsFor(seam, manualId)).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await manualRun
			expect(admissionsFor(seam, manualId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})
})
