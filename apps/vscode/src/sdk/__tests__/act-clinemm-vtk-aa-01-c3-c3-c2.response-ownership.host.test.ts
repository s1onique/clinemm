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

import { reportBug } from "@core/controller/slash/reportBug"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { StringRequest } from "@shared/proto/cline/common"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
import { createClineAPI } from "@/exports"
import { approvalRequestIdentityMatches, mintApprovalRequestId } from "../approval-request-identity"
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

function askCards(state: ExtensionState): Array<{ ts?: number; ask?: string; text?: string; approvalRequestId?: string }> {
	return (state.clineMessages ?? []).filter((m) => m.type === "ask")
}

/**
 * Open a fresh manual pending for `toolCallId` on the real runtime and return
 * the live occurrence's authoritative identity (messageTs + host-issued
 * approvalRequestId of its ask card) and the pending run promise. No sleeps:
 * waits on the real state publication.
 */
async function openPending(
	seam: HostSeam,
	toolCallId: string,
	command: string,
): Promise<{ run: Promise<{ status: string }>; messageTs: number; command: string; approvalRequestId: string }> {
	seam.setNextPostLabel(`${toolCallId}_pending`)
	const before = seam.frames.length
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
	const run = runtime.run(`pending ${toolCallId}`)
	await seam.waitForFrames(before + 1)
	const frame = seam.frames[seam.frames.length - 1]!
	expect(frame.label).toBe(`${toolCallId}_pending`)
	const state = JSON.parse(frame.stateJson) as ExtensionState
	const matchingAsks = askCards(state).filter((m) => m.ask === "command" && m.text === command)
	expect(matchingAsks.length).toBeGreaterThan(0)
	// the live pending is the LATEST matching ask row (distinct occurrences may
	// legitimately share the same command text)
	const ask = matchingAsks[matchingAsks.length - 1]
	const messageTs = ask!.ts as number
	expect(typeof messageTs).toBe("number")
	const approvalRequestId = ask!.approvalRequestId
	expect(typeof approvalRequestId).toBe("string")
	expect(approvalRequestId!.length).toBeGreaterThan(0)
	expect(state.turnState?.phase).toBe("awaiting_approval")
	return { run, messageTs, command, approvalRequestId: approvalRequestId! }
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
			const ownerAfterStaleYes = seam.pendingApprovalOwner()
			expect(ownerAfterStaleYes?.toolCallId, "R16_STALE_YES_CLEARED_FRESH_PENDING_B").toBe(toolCallIdB)
			expect(ownerAfterStaleYes?.messageTs, "R16_STALE_YES_CLEARED_FRESH_PENDING_B").toBe(B.messageTs)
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
			const ownerAfterStaleNo = seam.pendingApprovalOwner()
			expect(ownerAfterStaleNo?.toolCallId, "R16_STALE_NO_CLEARED_FRESH_PENDING_B").toBe(toolCallIdB)
			expect(ownerAfterStaleNo?.messageTs, "R16_STALE_NO_CLEARED_FRESH_PENDING_B").toBe(B.messageTs)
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

	it("ID-MISSING / malformed: legacy identity-less and malformed YES/NO cannot settle a pending command; matching response still works", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2c1-id-missing")
		try {
			const toolCallId = "tc_aa01c3c3c2c1_IDMISS"
			const command = `head -20 ${seam.pkgPath}`
			const A = await openPending(seam, toolCallId, command)

			// legacy identity-less wire shape
			await seam.deliverIngressRequest(AskResponseRequest.create({ responseType: "yesButtonClicked" }))
			await seam.deliverIngressRequest(AskResponseRequest.create({ responseType: "noButtonClicked" }))
			// explicit-empty and malformed identity
			await seam.deliverIngressRequest(
				AskResponseRequest.create({ responseType: "yesButtonClicked", approvalRequestId: "" }),
			)
			await seam.deliverIngressRequest(
				AskResponseRequest.create({ responseType: "noButtonClicked", approvalRequestId: "not-an-identity" }),
			)

			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId, messageTs: A.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)

			// the correctly bound response still settles and dispatches once
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: A.approvalRequestId,
				}),
			)
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("ID-FOREIGN / lifecycle: bound response from another owner, task, or epoch incarnation is inert on the active pending", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2c1-id-foreign")
		try {
			const toolCallId = "tc_aa01c3c3c2c1_IDFOREIGN"
			const command = `head -20 ${seam.pkgPath}`
			const A = await openPending(seam, toolCallId, command)

			const foreignIds = [
				mintApprovalRequestId({ sessionId: "other-task", epoch: 0, messageTs: A.messageTs, toolCallId }),
				mintApprovalRequestId({
					sessionId: "task-aa01-c3c3c2c1-id-foreign",
					epoch: seam.minter.epoch + 1,
					messageTs: A.messageTs,
					toolCallId,
				}),
				mintApprovalRequestId({
					sessionId: "task-aa01-c3c3c2c1-id-foreign",
					epoch: seam.minter.epoch,
					messageTs: A.messageTs + 1,
					toolCallId,
				}),
				mintApprovalRequestId({
					sessionId: "task-aa01-c3c3c2c1-id-foreign",
					epoch: seam.minter.epoch,
					messageTs: A.messageTs,
					toolCallId: "tc_foreign_owner",
				}),
			]
			for (const foreign of foreignIds) {
				expect(foreign).not.toBe(A.approvalRequestId)
				await seam.deliverIngressRequest(
					AskResponseRequest.create({ responseType: "yesButtonClicked", approvalRequestId: foreign }),
				)
			}

			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId, messageTs: A.messageTs })
			expect(seam.executorInvocations).toHaveLength(0)

			// matching response still settles (rejected) with zero admission
			await seam.deliverIngress("noButtonClicked")
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallId)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("ID-EMIT: emitted request captures A at emission, survives serialization, and is inert when delivered while B is pending", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2c1-id-emit")
		try {
			const toolCallIdA = "tc_aa01c3c3c2c1_IDEMIT_A"
			const toolCallIdB = "tc_aa01c3c3c2c1_IDEMIT_B"
			const commandA = `head -20 ${seam.pkgPath}`
			const commandB = `cat ${seam.pkgPath}`

			const A = await openPending(seam, toolCallIdA, commandA)
			const canonicalA = seam.buildCanonicalResponse("yesButtonClicked")
			expect(canonicalA.approvalRequestId).toBe(A.approvalRequestId)
			// exact serialized wire bytes captured at the original action
			const serializedA = AskResponseRequest.encode(canonicalA).finish()

			await seam.deliverIngressRequest(AskResponseRequest.decode(serializedA))
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdA)).toBe(1)

			const B = await openPending(seam, toolCallIdB, commandB)
			expect(B.messageTs).not.toBe(A.messageTs)
			expect(B.approvalRequestId).not.toBe(A.approvalRequestId)

			// deliver the EXACT serialized bytes captured for A while B is pending
			await seam.deliverIngressRequest(AskResponseRequest.decode(serializedA))
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(admissionsFor(seam, toolCallIdB)).toBe(0)

			// fresh B response (captured while B is actionable) dispatches exactly once
			await seam.deliverIngressRequest(seam.buildCanonicalResponse("yesButtonClicked"))
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("ID-API: pressPrimaryButton/pressSecondaryButton bind the live pending at invocation entry; reportBug cannot approve an unrelated pending command", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2c1-id-api")
		try {
			const controllerStub = {
				task: seam.task,
				capturePendingApprovalRequestId: () => seam.coordinator.capturePendingApprovalRequestId(),
			}
			const api = createClineAPI(controllerStub as never)

			// pressPrimaryButton: trusted synchronous invocation captures the live pending A
			const toolCallIdA = "tc_aa01c3c3c2c1_IDAPI_A"
			const A = await openPending(seam, toolCallIdA, `head -20 ${seam.pkgPath}`)
			await api.pressPrimaryButton()
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdA)).toBe(1)

			// pressSecondaryButton: rejects the live pending B without dispatch
			const toolCallIdB = "tc_aa01c3c3c2c1_IDAPI_B"
			const B = await openPending(seam, toolCallIdB, `cat ${seam.pkgPath}`)
			await api.pressSecondaryButton()
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(0)

			// reportBug is the unrelated `report_bug` non-command route: it must NOT
			// approve the pending command C (no blind current-slot approval)
			const toolCallIdC = "tc_aa01c3c3c2c1_IDAPI_C"
			const C = await openPending(seam, toolCallIdC, `cat ${seam.pkgPath}`)
			expect(C.messageTs).not.toBe(B.messageTs)
			await reportBug(controllerStub as never, StringRequest.create({ value: "" }))
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdC, messageTs: C.messageTs })
			expect(admissionsFor(seam, toolCallIdC)).toBe(0)

			// a properly bound response still settles C (rejected, zero admission)
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "noButtonClicked",
					approvalRequestId: C.approvalRequestId,
				}),
			)
			const resultC = await C.run
			expect(resultC.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdC)).toBe(0)
		} finally {
			seam.cleanup()
		}
	})

	it("ID-WIRE: old-shape parse, missing field, new-shape round trip, presence/malformed, generated tag consistency", () => {
		// old-shape: no approvalRequestId field at all
		const legacy = AskResponseRequest.create({ responseType: "yesButtonClicked", text: "legacy" })
		const legacyBytes = AskResponseRequest.encode(legacy).finish()
		const decodedLegacy = AskResponseRequest.decode(legacyBytes)
		expect(decodedLegacy.responseType).toBe("yesButtonClicked")
		expect(decodedLegacy.text).toBe("legacy")
		expect(decodedLegacy.approvalRequestId).toBeUndefined()

		// new-shape round trip
		const identity = mintApprovalRequestId({ sessionId: "s", epoch: 0, messageTs: 42, toolCallId: "tc" })
		const bound = AskResponseRequest.create({ responseType: "noButtonClicked", approvalRequestId: identity })
		const boundBytes = AskResponseRequest.encode(bound).finish()
		const decodedBound = AskResponseRequest.decode(boundBytes)
		expect(decodedBound.approvalRequestId).toBe(identity)

		// generated tag consistency: field 6, wire type 2 -> tag 50 (0x32)
		const onlyIdentity = AskResponseRequest.encode(AskResponseRequest.create({ approvalRequestId: "x" })).finish()
		expect(onlyIdentity[0]).toBe(50)

		// explicit presence of an empty value decodes as present-but-empty, never authorized
		const emptyPresence = AskResponseRequest.decode(
			AskResponseRequest.encode(AskResponseRequest.create({ approvalRequestId: "" })).finish(),
		)
		expect(emptyPresence.approvalRequestId).toBe("")
		expect(approvalRequestIdentityMatches(identity, emptyPresence.approvalRequestId)).toBe(false)
		expect(approvalRequestIdentityMatches(identity, undefined)).toBe(false)
		expect(approvalRequestIdentityMatches(identity, "   ")).toBe(false)
		expect(approvalRequestIdentityMatches(identity, "malformed")).toBe(false)
		expect(approvalRequestIdentityMatches(identity, identity)).toBe(true)
		expect(approvalRequestIdentityMatches(undefined, undefined)).toBe(false)
		expect(approvalRequestIdentityMatches("", "")).toBe(false)

		// JSON shape round trip (camelCase and snake_case)
		const json = AskResponseRequest.toJSON(bound) as { approvalRequestId?: string }
		expect(json.approvalRequestId).toBe(identity)
		expect(AskResponseRequest.fromJSON(json).approvalRequestId).toBe(identity)
		expect(AskResponseRequest.fromJSON({ approval_request_id: identity }).approvalRequestId).toBe(identity)
	})

	it("ID-CARDINALITY: matching response consumes once; duplicates cannot add dispatch; distinct same-text occurrence stays dispatchable", async () => {
		const seam = await buildHostSeam("task-aa01-c3c3c2c1-id-cardinality")
		try {
			const cmdSame = `cat ${seam.pkgPath}`
			const toolCallIdA = "tc_aa01c3c3c2c1_IDCARD_A"
			const A = await openPending(seam, toolCallIdA, cmdSame)
			const emittedA = seam.buildCanonicalResponse("yesButtonClicked")
			expect(emittedA.approvalRequestId).toBe(A.approvalRequestId)
			await seam.deliverIngressRequest(emittedA)
			const resultA = await A.run
			expect(resultA.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdA)).toBe(1)

			// duplicate matching response after settlement: no pending -> no extra dispatch
			await seam.deliverIngressRequest(emittedA)
			expect(seam.executorInvocations).toHaveLength(1)

			// distinct legitimate SAME-TEXT occurrence B stays dispatchable with its own identity
			const toolCallIdB = "tc_aa01c3c3c2c1_IDCARD_B"
			const B = await openPending(seam, toolCallIdB, cmdSame)
			expect(B.messageTs).not.toBe(A.messageTs)
			expect(B.approvalRequestId).not.toBe(A.approvalRequestId)

			// stale duplicate of A while B pending is inert
			await seam.deliverIngressRequest(emittedA)
			expect(seam.pendingApprovalOwner()).toMatchObject({ toolCallId: toolCallIdB, messageTs: B.messageTs })
			expect(admissionsFor(seam, toolCallIdB)).toBe(0)

			const emittedB = seam.buildCanonicalResponse("yesButtonClicked")
			expect(emittedB.approvalRequestId).toBe(B.approvalRequestId)
			await seam.deliverIngressRequest(emittedB)
			const resultB = await B.run
			expect(resultB.status).toBe("completed")
			expect(admissionsFor(seam, toolCallIdB)).toBe(1)

			// duplicate B response after settlement
			await seam.deliverIngressRequest(emittedB)
			expect(seam.executorInvocations).toHaveLength(2)
			expect(admissionsFor(seam, toolCallIdA)).toBe(1)
		} finally {
			seam.cleanup()
		}
	})
})
