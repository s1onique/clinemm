/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2) — parser-helper-boundary authority
 * revalidation and decision-to-dispatch linearization.
 *
 * Drives the REAL production-selected pipeline via the shared authentic host
 * seam (`fixtures/aa01-c3-c3-c2-host-response-seam.ts`): production
 * `buildSdkControllerResolveHostAuthorization` +
 * `buildSdkControllerEvaluateCommandToolApproval` + real
 * `SdkInteractionCoordinator` + real host mode RPC + real
 * `SdkTaskControlCoordinator.cancelTask` + `AgentRuntime` with a counted
 * executor (`prepared.tool.execute`).
 *
 * The parser helper body is a declared substitution (`invoke` returns null),
 * but the REAL authority evaluation and plan consumption still run. A
 * deterministic deferred parser-helper gate (`setParserHelperGate`) pauses the
 * production evaluation at the REAL `await helper.invoke(...)` boundary.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only.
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

const runOne = (seam: HostSeam, toolCallId: string, input: { command: string; requires_approval?: boolean }) => {
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, input), finishStep])
	return runtime.run(`occurrence ${toolCallId}`)
}

/** Install a deterministic deferred gate at the REAL parser-helper await. */
const installParserHelperGate = (seam: HostSeam) => {
	let enteredResolve: (() => void) | undefined
	const entered = new Promise<void>((resolve) => {
		enteredResolve = resolve
	})
	let release: (() => void) | undefined
	seam.setParserHelperGate(async () => {
		enteredResolve?.()
		await new Promise<void>((resolve) => {
			release = resolve
		})
	})
	return {
		entered,
		release: () => {
			seam.setParserHelperGate(undefined)
			release?.()
		},
	}
}

const boundResponse = (responseType: "yesButtonClicked" | "noButtonClicked", approvalRequestId: string | undefined) =>
	AskResponseRequest.create({ responseType, ...approvalRequestIdFields(approvalRequestId) })

describe("C3-C3-C3-C1 W2 — R11-P parser-helper-boundary authority revalidation", () => {
	it("R11-P1 parser await revoke wins: revocation through the real host ingress while paused in the parser-helper await reverts to the base manual authority (zero auto admission, lawful ASK owned by A)", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p1")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const gate = installParserHelperGate(seam)

			const toolCallId = "tc_r11p1"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: true })
			await gate.entered
			// the real parser helper was invoked once, on the STRIPPED frozen input
			expect(seam.parserHelperInvocations()).toBe(1)
			expect(JSON.stringify(seam.parserHelperInputs()[0])).not.toContain("requires_approval")
			// the decision has not been made yet (paused inside the real await)
			expect(seam.decisions.filter((d) => d.toolCallId === toolCallId)).toHaveLength(0)
			expect(admissionsFor(seam, toolCallId)).toBe(0)

			// revoke ALL through the REAL host mode ingress before release
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			gate.release()

			// contract: no auto invocation; the occurrence falls to a lawful manual
			// ASK owned by the current occurrence A
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(owner.approvalRequestId).toBeTruthy()
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			const decision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(decision?.approved).toBe(false)
			expect(decision?.kind).toBe("ask")

			// zero admissions until its proper fresh authorization
			await seam.deliverIngress("noButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P1b original-input discrimination: under a safe-only base, revocation at the parser await decides with the ORIGINAL unstripped input (requires_approval=true escalates base allow to a manual ASK)", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p1b")
		try {
			// persisted base: safe-only allows safe shapes
			const persisted = seam.persistedSettings()
			;(persisted.actions as { executeSafeCommands?: boolean }).executeSafeCommands = true
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const gate = installParserHelperGate(seam)

			const toolCallId = "tc_r11p1b"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: true })
			await gate.entered
			await seam.driveSessionAutoApprovalOverride("none")
			gate.release()

			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe(toolCallId)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			// the ORIGINAL input carried requires_approval=true: with the base
			// safe-only authority this escalates the safe allow to an ASK
			// (model_escalation). If the stripped input had been applied the
			// base would allow and auto-dispatch.
			const decision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(decision?.approved).toBe(false)
			expect(decision?.kind).toBe("ask")
			expect(decision?.source).toBe("model_escalation")

			await seam.deliverIngress("noButtonClicked")
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P2 unchanged authority positive: paused parser await with NO invalidation retains valid scoped ALL eligibility and invokes once with zero own pending; hard-deny and ordinary-manual controls conserved", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p2")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const gate = installParserHelperGate(seam)
			const toolCallId = "tc_r11p2"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: true })
			await gate.entered
			gate.release()
			await run
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const d = seam.decisions.find((x) => x.toolCallId === toolCallId)
			expect(d?.kind).toBe("allow")
			expect(d?.approved).toBe(true)

			// hard deny control under ALL: malformed cancel_command -> deny, zero invocation
			const denyRuntime = seam.buildRuntime([toolCallStep("tc_r11p2_deny", {}, "cancel_command"), finishStep])
			await denyRuntime.run("hard deny control")
			expect(admissionsFor(seam, "tc_r11p2_deny")).toBe(0)
			expect(seam.cancelInvocations).toHaveLength(0)
			const denyDecision = seam.decisions.find((x) => x.toolCallId === "tc_r11p2_deny")
			expect(denyDecision?.kind).toBe("deny")
			expect(denyDecision?.approved).toBe(false)

			// ordinary manual control: revoke ALL -> fresh occurrence is a manual ASK, zero admission
			await seam.driveSessionAutoApprovalOverride("none")
			const manualRun = runOne(seam, "tc_r11p2_manual", { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe("tc_r11p2_manual")
			expect(admissionsFor(seam, "tc_r11p2_manual")).toBe(0)
			await seam.deliverIngress("noButtonClicked")
			await manualRun
			expect(admissionsFor(seam, "tc_r11p2_manual")).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P3 owner/incarnation invalidation at the parser await: an active owner switch makes the old A publish/grant/dispatch nothing; a fresh B under the new owner admits once", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p3")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			const epochBefore = seam.minter.epoch
			const gate = installParserHelperGate(seam)

			const toolCallId = "tc_r11p3_old"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await gate.entered
			// real owner switch: active session id moves + epoch fence bumps
			seam.switchActiveOwner("task-c3c3c3c1-r11p3-successor")
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			gate.release()
			await run

			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const oldDecision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(oldDecision?.approved).not.toBe(true)

			// fresh B under the new owner/incarnation admits once under fresh scoped ALL
			await seam.driveSessionAutoApprovalOverride("all")
			const toolB = "tc_r11p3_new"
			await runOne(seam, toolB, { command: `cat ${seam.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seam, toolB)).toBe(1)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P3b real host cancel (epoch fence, same session) at the parser await: the cancelled occurrence must not grant/dispatch under the stale grant", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p3b")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const epochBefore = seam.minter.epoch
			const gate = installParserHelperGate(seam)
			const toolCallId = "tc_r11p3b"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await gate.entered
			// real host cancel ingress at the parser await: clearPending + epoch fence
			await seam.hostCancelTask()
			expect(seam.minter.epoch).toBeGreaterThan(epochBefore)
			gate.release()
			await run
			// the occurrence was cancelled by the epoch/owner-incarnation move:
			// no dispatch may be granted under the stale pre-cancel authority
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P4 revoke then re-enable (ABA) during the parser await: the decision is freshly made under the CURRENT live authority (no consumption of the revoked snapshot); terminal cancellation is distinct", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p4")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const gate = installParserHelperGate(seam)
			const toolCallId = "tc_r11p4"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await gate.entered
			// withdraw then re-enable ALL while evaluation is paused (ABA)
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			gate.release()
			await run
			// incumbent contract: a withdrawal before Decide is a CONTEXT change,
			// not an occurrence-terminal Revoke. The freshly live ALL at the
			// decision boundary authorizes ONE admission (no terminal grant
			// consumed; A was still owned-active).
			const decision = seam.decisions.find((d) => d.toolCallId === toolCallId)
			expect(decision?.approved).toBe(true)
			expect(decision?.kind).toBe("allow")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P4b terminal cancellation during the parser await is distinct from ABA: the cancelled occurrence cannot be re-admitted by re-enabling ALL", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p4b")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const gate = installParserHelperGate(seam)
			const toolCallId = "tc_r11p4b"
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await gate.entered
			// terminal cancellation of the occurrence (real host cancel ingress)
			await seam.hostCancelTask()
			// re-enable ALL before release
			await seam.driveSessionAutoApprovalOverride("all")
			gate.release()
			await run
			// A was terminally invalidated: re-enabling authority cannot revive it
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			// a fresh lawful occurrence B may still admit once under the live ALL
			const toolB = "tc_r11p4b_new"
			await runOne(seam, toolB, { command: `cat ${seam.pkgPath}`, requires_approval: false })
			expect(admissionsFor(seam, toolB)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("R11-P5 decision-to-executor linearization: no macrotask suspension exists between the decision and the counted admission, so a real ingress scheduled after the decision cannot interleave before dispatch", async () => {
		const seam = await buildHostSeam("task-c3c3c3c1-r11p5")
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const toolCallId = "tc_r11p5"
			// Schedule a REAL host-ingress revocation as a macrotask (setTimeout 0)
			// in the same turn the occurrence starts. If the decision-to-dispatch
			// segment yields to the macrotask queue, the revocation would land
			// before the executor call and the admission would be suppressed.
			let scheduledRevoke: Promise<void> | undefined
			const timer = setTimeout(() => {
				scheduledRevoke = seam.driveSessionAutoApprovalOverride("none")
			}, 0)
			const run = runOne(seam, toolCallId, { command: `head -20 ${seam.pkgPath}`, requires_approval: false })
			await run
			// the decision+dispatch ran in one microtask drain before the
			// scheduled macrotask could fire: the revocation has NOT run yet
			// and exactly ONE admission was committed.
			expect(scheduledRevoke).toBeUndefined()
			expect(seam.boundOverride()).toBe("all")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
			clearTimeout(timer)
			// inverse order: a revocation driven AFTER the admitted dispatch
			// through the real host ingress conserves the committed admission.
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
		} finally {
			seam.cleanup()
		}
	})
})
