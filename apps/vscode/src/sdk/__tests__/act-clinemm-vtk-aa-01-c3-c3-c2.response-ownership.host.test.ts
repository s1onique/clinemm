/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2 (W1) — P16 approval response ownership:
 * can a delayed/stale response emitted for occurrence A settle a fresh pending
 * occurrence B?
 *
 * WHAT IS REAL (no substitution)
 * ------------------------------
 *   - `@shared/proto/cline/task` `AskResponseRequest` — the actual wire payload.
 *   - `core/controller/task/askResponse` (real gRPC handler) ->
 *     `TaskProxy.handleWebviewAskResponse` -> `SdkFollowupCoordinator.askResponse`
 *     -> `SdkInteractionCoordinator.resolvePendingToolApproval` — the real
 *     response ingress and settlement.
 *   - `SdkInteractionCoordinator.handleRequestToolApproval` — the production
 *     approval authority that opens the pending approval and mints the ask row.
 *   - `AgentRuntime` (real SDK runtime) + counted executor — dispatch admission.
 *
 * WHAT IS SUBSTITUTED (declared)
 * ------------------------------
 *   - the model provider transport (ScriptedModel) and the OS process behind
 *     the tool executor (counted executor returning fixture text).
 *   - the `SdkController` fixture `this` and inert StateManager reader.
 *
 * REACHABILITY / CAUSAL PROVENANCE
 * ---------------------------------
 *   The prefix `AskResponseRequest` carries NO occurrence identity (only
 *   `metadata`/`response_type`/`text`/`images`/`files`). The canonical payload
 *   is captured AT EMISSION while occurrence A is actionable and held in the
 *   test transport (a deterministic hold, no sleeps); it is delivered later
 *   only after a genuinely fresh occurrence B has opened its own pending.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE. Dispatch admission only.
 */
import type { ExtensionState } from "@shared/ExtensionMessage"
import { describe, expect, it, vi } from "vitest"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	toolCallStep,
} from "./fixtures/aa01-c3-c3-c2-host-response-seam"

// Same stubs as the incumbent publication-boundary suite.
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


// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function askCards(state: ExtensionState): Array<{ ts?: number; ask?: string; text?: string }> {
	return (state.clineMessages ?? []).filter((m) => m.type === "ask")
}

/**
 * Open a fresh manual pending for `toolCallId` on the real runtime and return
 * the live occurrence's authoritative identity (messageTs of its ask card) and
 * the pending run promise. No sleeps: waits on the real state publication.
 */
async function openPending(
	seam: HostSeam,
	toolCallId: string,
	command: string,
): Promise<{ run: Promise<{ status: string }>; messageTs: number; command: string }> {
	seam.setNextPostLabel(`${toolCallId}_pending`)
	const before = seam.frames.length
	const runtime = seam.buildRuntime([
		toolCallStep(toolCallId, { command, requires_approval: false }),
		finishStep,
	])
	const run = runtime.run(`pending ${toolCallId}`)
	await seam.waitForFrames(before + 1)
	const frame = seam.frames[seam.frames.length - 1]!
	expect(frame.label).toBe(`${toolCallId}_pending`)
	const state = JSON.parse(frame.stateJson) as ExtensionState
	const ask = askCards(state).find((m) => m.ask === "command" && m.text === command)
	expect(ask).toBeDefined()
	const messageTs = ask!.ts as number
	expect(typeof messageTs).toBe("number")
	expect(state.turnState?.phase).toBe("awaiting_approval")
	return { run, messageTs, command }
}

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

// ---------------------------------------------------------------------------
// R16 matrix
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C2 W1 — P16 approval response ownership", () => {
	it("R16-1: matching A NO settles A rejected with zero dispatch", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2-r16-1")
		try {
			const toolCallIdA = "tc_aa01c3c3c2_R16_1_A"
			const commandA = `head -20 ${seam.pkgPath}`
			const A = await openPending(seam, toolCallIdA, commandA)

			const ownerA: PendingApprovalOwner | undefined = seam.pendingApprovalOwner()
			expect(ownerA).toMatchObject({ toolCallId: toolCallIdA, messageTs: A.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)

			// canonical payload captured while A is actionable
			const canonicalA = seam.buildCanonicalResponse("noButtonClicked")
			expect(canonicalA.responseType).toBe("noButtonClicked")
			await seam.deliverIngressRequest(canonicalA)

			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.executorInvocations).toHaveLength(0)
			expect(seam.executor).toHaveBeenCalledTimes(0)
		} finally {
			seam.cleanup()
		}
	})

	it("R16-2: delayed A YES while B is pending must not settle or dispatch B", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2-r16-2")
		try {
			const toolCallIdA = "tc_aa01c3c3c2_R16_2_A"
			const toolCallIdB = "tc_aa01c3c3c2_R16_2_B"
			const commandA = `head -20 ${seam.pkgPath}`
			const commandB = `cat ${seam.pkgPath}`

			// occurrence A opens, user approves (canonical A YES captured at
			// emission while A is actionable)
			const A = await openPending(seam, toolCallIdA, commandA)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdA, messageTs: A.messageTs })
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			expect(canonicalAYes.responseType).toBe("yesButtonClicked")

			await seam.deliverIngressRequest(canonicalAYes)
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdA)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// fresh occurrence B opens its own pending
			const B = await openPending(seam, toolCallIdB, commandB)
			expect(B.messageTs).not.toBe(A.messageTs)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			const admissionsBeforeStale = seam.executorInvocations.length
			expect(admissionsBeforeStale).toBe(1)

			// the held/delayed canonical A YES is now delivered while B pending
			await seam.deliverIngressRequest(canonicalAYes)

			// EXPECTED CONTRACT: A remains settled; B remains actionable and
			// pending; no new dispatch from the stale response.
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(seam.executorInvocations).toHaveLength(admissionsBeforeStale)
			expect(admissionsFor(seam, toolCallIdB)).toBe(0)

			// B's own matching fresh YES then admits exactly one B dispatch
			await seam.deliverIngressRequest(seam.buildCanonicalResponse("yesButtonClicked"))
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("R16-3: delayed A NO while B is pending must not cancel B", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2-r16-3")
		try {
			const toolCallIdA = "tc_aa01c3c3c2_R16_3_A"
			const toolCallIdB = "tc_aa01c3c3c2_R16_3_B"
			const commandA = `head -20 ${seam.pkgPath}`
			const commandB = `cat ${seam.pkgPath}`

			// occurrence A opens, user rejects (canonical A NO captured at emission)
			const A = await openPending(seam, toolCallIdA, commandA)
			const canonicalANo = seam.buildCanonicalResponse("noButtonClicked")
			await seam.deliverIngressRequest(canonicalANo)
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(seam.executorInvocations).toHaveLength(0)

			// fresh occurrence B opens its own pending
			const B = await openPending(seam, toolCallIdB, commandB)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)

			// held/delayed canonical A NO delivered while B pending
			await seam.deliverIngressRequest(canonicalANo)

			// EXPECTED CONTRACT: A's stale rejection cannot cancel B; B remains
			// pending, no admission until matching B YES.
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)

			// matching fresh B YES admits exactly one B dispatch
			await seam.deliverIngressRequest(seam.buildCanonicalResponse("yesButtonClicked"))
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("R16-4: duplicate settlement inert; messageResponse preserves pending; fresh YES/NO still work", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2-r16-4")
		try {
			// (a) duplicate settlement inert
			const toolCallIdA = "tc_aa01c3c3c2_R16_4_A"
			const commandA = `head -20 ${seam.pkgPath}`
			const A = await openPending(seam, toolCallIdA, commandA)
			const canonicalANo = seam.buildCanonicalResponse("noButtonClicked")
			await seam.deliverIngressRequest(canonicalANo)
			await A.run
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.executorInvocations).toHaveLength(0)
			const decisionsAfterA = seam.decisions.length
			// duplicate delivery after settlement
			await seam.deliverIngressRequest(canonicalANo)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.executorInvocations).toHaveLength(0)
			expect(seam.decisions).toHaveLength(decisionsAfterA)

			// (b) unrelated messageResponse preserves the current pending
			const toolCallIdB = "tc_aa01c3c3c2_R16_4_B"
			const commandB = `cat ${seam.pkgPath}`
			const B = await openPending(seam, toolCallIdB, commandB)
			const queuedBefore = seam.queuedFollowUps.length
			await seam.deliverIngress("messageResponse", "typed while the approval is pending")
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)
			expect(seam.queuedFollowUps.length).toBeGreaterThan(queuedBefore)

			// matching fresh B YES still works
			await seam.deliverIngress("yesButtonClicked")
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)

			// matching fresh NO still works (distinct occurrence C)
			const toolCallIdC = "tc_aa01c3c3c2_R16_4_C"
			const commandC = `cat ${seam.pkgPath}`
			const C = await openPending(seam, toolCallIdC, commandC)
			await seam.deliverIngress("noButtonClicked")
			const resultC = await C.run
			expect(resultC.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdC)).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})
})

