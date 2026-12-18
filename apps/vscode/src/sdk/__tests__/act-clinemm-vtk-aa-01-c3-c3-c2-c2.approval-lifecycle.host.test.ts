/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 — approval identity lifecycle, per-call
 * response identity and same-occurrence admission (REAL_PRODUCTION_SEAM,
 * NOT_LIVE, dispatch admission only).
 */
import { askResponse as handleAskResponse } from "@core/controller/task/askResponse"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
import { mintApprovalRequestId } from "../approval-request-identity"
import { Controller as SdkController } from "../SdkController"
import { SdkFollowupCoordinator, type SdkFollowupCoordinatorOptions } from "../sdk-followup-coordinator"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { createTaskProxy } from "../task-proxy"
import { buildHostSeam, finishStep, type HostSeam, toolCallStep } from "./fixtures/aa01-c3-c3-c2-host-response-seam"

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

async function openPending(
	seam: HostSeam,
	toolCallId: string,
	command: string,
): Promise<{ run: Promise<{ status: string }>; messageTs: number; approvalRequestId: string }> {
	seam.setNextPostLabel(`${toolCallId}_pending`)
	const before = seam.frames.length
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
	const run = runtime.run(`pending ${toolCallId}`)
	await seam.waitForFrames(before + 1)
	const frame = seam.frames[seam.frames.length - 1]!
	expect(frame.label).toBe(`${toolCallId}_pending`)
	expect(frame.turnPhase).toBe("awaiting_approval")
	const state = JSON.parse(frame.stateJson) as { clineMessages?: ClineMessage[] }
	const asks = (state.clineMessages ?? []).filter((m) => m.type === "ask" && m.ask === "command" && m.text === command)
	expect(asks.length).toBeGreaterThan(0)
	const ask = asks[asks.length - 1]!
	expect(typeof ask.ts).toBe("number")
	expect(typeof ask.approvalRequestId).toBe("string")
	expect((ask.approvalRequestId ?? "").length).toBeGreaterThan(0)
	return { run, messageTs: ask.ts as number, approvalRequestId: ask.approvalRequestId! }
}

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

const decisionsFor = (seam: HostSeam, toolCallId: string) => seam.decisions.filter((d) => d.toolCallId === toolCallId)

describe("C2 F03a — TaskProxy per-call identity and correlated response type", () => {
	it("does not persist approvalRequestId in task state and pairs overlapping calls with their own identity", async () => {
		const captured: Array<{ responseType?: string; approvalRequestId?: string }> = []
		let releaseFirst: (() => void) | undefined
		const fixtureThis = {
			task: undefined as ReturnType<typeof createTaskProxy> | undefined,
			pendingStartRetry: undefined,
			interactions: { hasMatchingPendingToolApproval: () => true },
			cloud: { isCloudSessionId: () => false },
			turnStateTracker: { get: () => ({ phase: "awaiting_approval" }) },
			performCanonicalTurnStart: async (input: { responseType?: string; approvalRequestId?: string }) => {
				captured.push({ responseType: input.responseType, approvalRequestId: input.approvalRequestId })
				if (captured.length === 1) {
					await new Promise<void>((resolve) => {
						releaseFirst = resolve
					})
				}
			},
		}
		const askResponseFn = (
			SdkController.prototype as unknown as {
				askResponse: (
					this: unknown,
					prompt?: string,
					images?: string[],
					files?: string[],
					approvalRequestId?: string,
				) => Promise<void>
			}
		).askResponse
		const proxy = createTaskProxy(
			"task-f03a",
			(text, images, files, approvalRequestId) => askResponseFn.call(fixtureThis, text, images, files, approvalRequestId),
			async () => undefined,
		)
		fixtureThis.task = proxy

		const first = proxy.handleWebviewAskResponse("yesButtonClicked", undefined, undefined, undefined, "apv1.A")
		// second overlapping response overwrites taskState.askResponse while the
		// first call is still in flight
		const second = proxy.handleWebviewAskResponse("noButtonClicked", undefined, undefined, undefined, "apv1.B")

		expect("approvalRequestId" in proxy.taskState).toBe(false)
		// The first call captured its pair synchronously before the overwrite.
		expect(captured[0]).toEqual({ responseType: "yesButtonClicked", approvalRequestId: "apv1.A" })
		releaseFirst?.()
		await Promise.all([first, second])
		expect(captured[1]).toEqual({ responseType: "noButtonClicked", approvalRequestId: "apv1.B" })
	})
})

describe("C2 F03b — no-slot / unrelated-route conservation", () => {
	it("stale bound A YES while B pending conserves B, phase, decisions and queued follow-ups", async () => {
		const seam = await buildHostSeam("task-c2-f03b-pending-b")
		try {
			const A = await openPending(seam, "tc_c2_f03b_A", `head -20 ${seam.pkgPath}`)
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			await seam.deliverIngressRequest(canonicalAYes)
			await A.run
			expect(admissionsFor(seam, "tc_c2_f03b_A")).toBe(1)

			const B = await openPending(seam, "tc_c2_f03b_B", `cat ${seam.pkgPath}`)
			const before = {
				owner: seam.pendingApprovalOwner(),
				phase: seam.committedTurnState(),
				decisions: seam.decisions.length,
				admissions: seam.executorInvocations.length,
				queued: seam.queuedFollowUps.length,
			}
			await seam.deliverIngressRequest(canonicalAYes)
			expect(seam.pendingApprovalOwner()).toEqual(before.owner)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(B.approvalRequestId)
			expect(seam.committedTurnState()).toEqual(before.phase)
			expect(seam.decisions.length).toBe(before.decisions)
			expect(seam.executorInvocations.length).toBe(before.admissions)
			expect(seam.queuedFollowUps.length).toBe(before.queued)

			await seam.deliverIngress("yesButtonClicked")
			await B.run
			expect(admissionsFor(seam, "tc_c2_f03b_B")).toBe(1)
		} finally {
			seam.cleanup()
		}
	})

	it("stale bound decision after settlement with no pending approval: no follow-up, phase change or dispatch", async () => {
		const seam = await buildHostSeam("task-c2-f03b-settled")
		try {
			const A = await openPending(seam, "tc_c2_f03b_settled_A", `head -20 ${seam.pkgPath}`)
			const canonicalANo = seam.buildCanonicalResponse("noButtonClicked")
			await seam.deliverIngressRequest(canonicalANo)
			await A.run
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const before = {
				phase: seam.committedTurnState(),
				decisions: seam.decisions.length,
				admissions: seam.executorInvocations.length,
				queued: seam.queuedFollowUps.length,
			}
			await seam.deliverIngressRequest(canonicalANo)
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: canonicalANo.approvalRequestId,
				}),
			)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.committedTurnState()).toEqual(before.phase)
			expect(seam.decisions.length).toBe(before.decisions)
			expect(seam.executorInvocations.length).toBe(before.admissions)
			expect(seam.queuedFollowUps.length).toBe(before.queued)
		} finally {
			seam.cleanup()
		}
	})

	it("stale bound command decision cannot settle unrelated ask-question or enter follow-up authority; identity-less routes conserved", async () => {
		const interactions = {
			resolvePendingToolApproval: vi.fn(() => false),
			resolvePendingAskQuestion: vi.fn(() => false),
		}
		const fireAndForgetSend = vi.fn()
		const options = {
			stateManager: { getGlobalSettingsKey: vi.fn(() => "act") },
			interactions,
			sessions: {
				getActiveSession: vi.fn(() => ({ sessionId: "s1", isRunning: true, sdkHost: {} })),
				setRunning: vi.fn(),
				fireAndForgetSend,
				startNewSession: vi.fn(),
				endActiveSession: vi.fn(),
			},
			messages: { appendAndEmit: vi.fn(), emitSessionEvents: vi.fn() },
			taskHistory: { findHistoryItem: vi.fn(() => undefined) },
			sessionConfigBuilder: { build: vi.fn() },
			getTask: vi.fn(() => undefined),
			createTempSessionHost: vi.fn(),
			getWorkspaceRoot: vi.fn(async () => "/workspace"),
			loadInitialMessages: vi.fn(async () => []),
			buildStartSessionInput: vi.fn(() => ({ prompt: "start" })),
			resolveContextMentions: vi.fn(async (text: string) => text),
			isClineManagedProviderActive: vi.fn(() => false),
			emitClineAuthError: vi.fn(),
			resetMessageTranslator: vi.fn(),
			postStateToWebview: vi.fn(async () => undefined),
			runExclusive: vi.fn(async (operation: () => Promise<unknown>) => operation()),
			onResumeFailed: vi.fn(),
			onFollowUpAbandoned: vi.fn(),
		} as unknown as SdkFollowupCoordinatorOptions
		const coordinator = new SdkFollowupCoordinator(options)

		await coordinator.askResponse("", undefined, undefined, "yesButtonClicked", "awaiting_approval", "apv1.stale")
		expect(interactions.resolvePendingToolApproval).toHaveBeenCalledTimes(1)
		expect(interactions.resolvePendingAskQuestion).not.toHaveBeenCalled()
		expect(fireAndForgetSend).not.toHaveBeenCalled()
		expect(options.onFollowUpAbandoned).not.toHaveBeenCalled()

		// legacy identity-less messageResponse still queues as follow-up
		await coordinator.askResponse("hello", undefined, undefined, "messageResponse", "streaming")
		expect(fireAndForgetSend).toHaveBeenCalledTimes(1)
		// legacy identity-less YES (e.g. resume) still routes when not bound approval response
		await coordinator.askResponse("continue", undefined, undefined, "yesButtonClicked", "completed")
		expect(fireAndForgetSend).toHaveBeenCalledTimes(2)
	})

	it("SdkController.askResponse refuses stale bound decision BEFORE phase publication; matching decision proceeds", async () => {
		const setWithWriter = vi.fn((..._args: unknown[]) => undefined)
		const postStateToWebview = vi.fn(async () => undefined)
		const followupsAsk = vi.fn(async (_input: unknown) => undefined)
		const performCanonicalTurnStart = vi.fn(async (input: { responseType?: string; approvalRequestId?: string }) => {
			setWithWriter("streaming", undefined, { writerId: input.approvalRequestId ? "controller-ask-response" : "unknown" })
			await followupsAsk(input)
		})
		let matches = false
		const fixtureThis = {
			task: { taskId: "task-f03b", taskState: { askResponse: "yesButtonClicked" } },
			pendingStartRetry: undefined,
			interactions: { hasMatchingPendingToolApproval: () => matches },
			cloud: { isCloudSessionId: () => false },
			turnStateTracker: {
				get: () => ({ phase: "awaiting_approval", seq: 1 }),
				setWithWriter,
			},
			messageTranslatorState: { clearTurnOutcome: vi.fn() },
			writerIdentity: () => ({ writerId: "controller-ask-response" }),
			postStateToWebview,
			followups: { askResponse: followupsAsk },
			performCanonicalTurnStart,
			taskStateShadowWiring: undefined,
		}
		const askResponseFn = (
			SdkController.prototype as unknown as {
				askResponse: (
					this: unknown,
					prompt?: string,
					images?: string[],
					files?: string[],
					approvalRequestId?: string,
				) => Promise<void>
			}
		).askResponse

		await askResponseFn.call(fixtureThis, undefined, undefined, undefined, "apv1.stale")
		expect(performCanonicalTurnStart).not.toHaveBeenCalled()
		expect(setWithWriter).not.toHaveBeenCalled()
		expect(postStateToWebview).not.toHaveBeenCalled()
		expect(followupsAsk).not.toHaveBeenCalled()

		matches = true
		await askResponseFn.call(fixtureThis, undefined, undefined, undefined, "apv1.live")
		expect(performCanonicalTurnStart).toHaveBeenCalledTimes(1)
		expect(setWithWriter).toHaveBeenCalledTimes(1)
		expect(followupsAsk).toHaveBeenCalledTimes(1)
		expect(followupsAsk.mock.calls[0]?.[0]).toMatchObject({
			responseType: "yesButtonClicked",
			approvalRequestId: "apv1.live",
		})
	})
})

describe("C2 P08/A2 — host lifecycle ownership and non-reuse", () => {
	it("L1 real task switch A→B: A bound response cannot settle B; B own response works", async () => {
		const seamA = await buildHostSeam("task-c2-L1-A")
		const seamB = await buildHostSeam("task-c2-L1-B")
		try {
			const A = await openPending(seamA, "tc_c2_L1_A", `head -20 ${seamA.pkgPath}`)
			const canonicalAYes = seamA.buildCanonicalResponse("yesButtonClicked")
			expect(canonicalAYes.approvalRequestId).toBe(A.approvalRequestId)

			const B = await openPending(seamB, "tc_c2_L1_B", `cat ${seamB.pkgPath}`)
			await handleAskResponse({ task: seamB.task } as never, canonicalAYes)
			expect(seamB.pendingApprovalOwner()?.approvalRequestId).toBe(B.approvalRequestId)
			expect(seamB.executorInvocations).toHaveLength(0)
			expect(seamA.executorInvocations).toHaveLength(0)
			expect(seamB.committedTurnState()?.phase).toBe("awaiting_approval")

			await handleAskResponse({ task: seamB.task } as never, seamB.buildCanonicalResponse("yesButtonClicked"))
			await B.run
			expect(admissionsFor(seamB, "tc_c2_L1_B")).toBe(1)
			expect(admissionsFor(seamA, "tc_c2_L1_A")).toBe(0)
		} finally {
			seamA.cleanup()
			seamB.cleanup()
		}
	})

	it("L2 teardown/reset invalidates pending; later bound response has no effect and no resurrection", async () => {
		const seam = await buildHostSeam("task-c2-L2")
		try {
			const A = await openPending(seam, "tc_c2_L2_A", `head -20 ${seam.pkgPath}`)
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			seam.coordinator.clearPending("Task cancelled")
			await A.run
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			const queued = seam.queuedFollowUps.length
			const decisions = seam.decisions.length
			const phase = seam.committedTurnState()
			await seam.deliverIngressRequest(canonicalAYes)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
			expect(seam.queuedFollowUps.length).toBe(queued)
			expect(seam.decisions.length).toBe(decisions)
			expect(seam.executorInvocations).toHaveLength(0)
			expect(seam.committedTurnState()).toEqual(phase)
		} finally {
			seam.cleanup()
		}
	})

	it("L3 same logical task return: fresh epoch+minter identity, old identity inert, fresh positive", async () => {
		const seam = await buildHostSeam("task-c2-L3")
		try {
			const toolCallId = "tc_c2_L3_repeated"
			const command = `cat ${seam.pkgPath}`
			const first = await openPending(seam, toolCallId, command)
			await seam.deliverIngressRequest(seam.buildCanonicalResponse("yesButtonClicked"))
			await first.run
			expect(admissionsFor(seam, toolCallId)).toBe(1)

			seam.minter.bumpEpoch()
			const second = await openPending(seam, toolCallId, command)
			expect(second.messageTs).not.toBe(first.messageTs)
			expect(second.approvalRequestId).not.toBe(first.approvalRequestId)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(second.approvalRequestId)

			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: first.approvalRequestId,
				}),
			)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(second.approvalRequestId)
			expect(admissionsFor(seam, toolCallId)).toBe(1)

			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: second.approvalRequestId,
				}),
			)
			await second.run
			expect(admissionsFor(seam, toolCallId)).toBe(2)
		} finally {
			seam.cleanup()
		}
	})

	it("L4 in-flight owner rebinding: stale owner cannot mint or publish an actionable identity for the new owner", async () => {
		let currentSessionId = "session-old-owner"
		let releaseAsk: (() => void) | undefined
		const emitted: ClineMessage[] = []
		const pendingPhase: string[] = []
		const coordinator = new SdkInteractionCoordinator({
			messages: {
				appendAndEmit: (messages: ClineMessage[]) => {
					emitted.push(...messages)
				},
				emitSessionEvents: vi.fn(),
			},
			getSessionId: () => currentSessionId,
			setTurnPhase: (phase: string) => pendingPhase.push(phase),
			postStateToWebview: vi.fn(async () => undefined),
			onToolApprovalAsk: async () => {
				await new Promise<void>((resolve) => {
					releaseAsk = resolve
				})
			},
		} as never)

		const approvalPromise = coordinator.handleRequestToolApproval({
			agentId: "agent-1",
			conversationId: "session-old-owner",
			iteration: 1,
			toolName: "write_to_file",
			toolCallId: "call-L4",
			input: { path: "a.ts", content: "x" },
			policy: { enabled: true, autoApprove: false },
		} as never)
		let approvalError: unknown
		void approvalPromise.catch((error) => {
			approvalError = error
		})

		for (let i = 0; i < 500 && releaseAsk === undefined && approvalError === undefined; i++) {
			await new Promise((resolve) => setTimeout(resolve, 1))
		}
		if (approvalError !== undefined) {
			throw approvalError
		}
		expect(typeof releaseAsk).toBe("function")
		// keep the approval promise observed without awaiting its (user) settlement
		void approvalPromise.then(
			() => undefined,
			() => undefined,
		)
		currentSessionId = "session-new-owner"
		releaseAsk?.()
		// let the resumed continuation after the onToolApprovalAsk await run
		await new Promise((resolve) => setTimeout(resolve, 25))

		const requestId = mintApprovalRequestId({
			sessionId: "session-new-owner",
			epoch: 0,
			messageTs: 0,
			toolCallId: "call-L4",
		})
		expect(requestId).toContain(encodeURIComponent("session-new-owner"))
		// no ask row may be published as actionable for the new owner
		expect(emitted.some((m) => typeof m.approvalRequestId === "string")).toBe(false)
		expect(emitted.length).toBe(0)
		expect(pendingPhase).not.toContain("awaiting_approval")
	})
})

describe("C2 P09 — same-occurrence admission and exactly-once effect", () => {
	it("same occurrence cannot be admitted/dispatched twice while pending or after settlement", async () => {
		const seam = await buildHostSeam("task-c2-P09-dup")
		try {
			const toolCallId = "tc_c2_P09_dup"
			const A = await openPending(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			const queued = seam.queuedFollowUps.length

			const first = seam.deliverIngressRequest(canonicalAYes)
			const second = seam.deliverIngressRequest(canonicalAYes)
			await Promise.all([first, second])
			await A.run
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(seam.executor).toHaveBeenCalledTimes(1)
			expect(decisionsFor(seam, toolCallId)).toHaveLength(1)
			expect(seam.queuedFollowUps.length).toBe(queued)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			await seam.deliverIngressRequest(canonicalAYes)
			await seam.deliverIngressRequest(
				AskResponseRequest.create({ responseType: "noButtonClicked", approvalRequestId: A.approvalRequestId }),
			)
			expect(admissionsFor(seam, toolCallId)).toBe(1)
			expect(decisionsFor(seam, toolCallId)).toHaveLength(1)
			expect(seam.queuedFollowUps.length).toBe(queued)
		} finally {
			seam.cleanup()
		}
	})

	it("rejected terminal occurrence cannot be revived by a later matching YES", async () => {
		const seam = await buildHostSeam("task-c2-P09-terminal")
		try {
			const toolCallId = "tc_c2_P09_term"
			const A = await openPending(seam, toolCallId, `head -20 ${seam.pkgPath}`)
			const canonicalANo = seam.buildCanonicalResponse("noButtonClicked")
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			await seam.deliverIngressRequest(canonicalANo)
			await A.run
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(decisionsFor(seam, toolCallId)).toHaveLength(1)

			await seam.deliverIngressRequest(canonicalAYes)
			expect(admissionsFor(seam, toolCallId)).toBe(0)
			expect(decisionsFor(seam, toolCallId)).toHaveLength(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			seam.cleanup()
		}
	})

	it("two genuinely distinct same-text occurrences dispatched once each; stale/foreign cannot touch B", async () => {
		const seam = await buildHostSeam("task-c2-P09-distinct")
		try {
			const command = `cat ${seam.pkgPath}`
			const A = await openPending(seam, "tc_c2_P09_A", command)
			const canonicalAYes = seam.buildCanonicalResponse("yesButtonClicked")
			await seam.deliverIngressRequest(canonicalAYes)
			await A.run
			expect(admissionsFor(seam, "tc_c2_P09_A")).toBe(1)

			const B = await openPending(seam, "tc_c2_P09_B", command)
			expect(B.approvalRequestId).not.toBe(A.approvalRequestId)
			await seam.deliverIngressRequest(canonicalAYes)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(B.approvalRequestId)
			expect(admissionsFor(seam, "tc_c2_P09_B")).toBe(0)

			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: mintApprovalRequestId({
						sessionId: "task-c2-P09-distinct",
						epoch: seam.minter.epoch,
						messageTs: B.messageTs,
						toolCallId: "foreign-tool-call",
					}),
				}),
			)
			await seam.deliverIngressRequest(AskResponseRequest.create({ responseType: "yesButtonClicked" }))
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(B.approvalRequestId)

			await seam.deliverIngressRequest(seam.buildCanonicalResponse("yesButtonClicked"))
			await B.run
			expect(admissionsFor(seam, "tc_c2_P09_B")).toBe(1)
		} finally {
			seam.cleanup()
		}
	})
})
