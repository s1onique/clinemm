/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (W1) — REAL webview emitter witness.
 *
 * Mounts the REAL `useMessageHandlers` hook through the REAL
 * ExtensionStateContext reception path with EXACT host-produced wire frames
 * (produced by act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.frames.host.test.ts).
 * The external transport is substituted (this harness). The serialized
 * AskResponseRequest is round-tripped through the real protobuf encode/decode.
 *
 * Qualification route provides AA01_C2_FRAMES_PATH / AA01_C2_RUN_ID; the
 * ordinary default suite skips these qualification cases when no artifact is
 * provided and must not fail.
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { type EmitterFramesArtifact, validateEmitterFramesArtifact } from "@shared/aa01-c3c3c2-projection-artifact"
import { captureActionableApprovalRequestIdFromState } from "@shared/approval-response-emission"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { act, render, waitFor } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import { useChatState } from "../hooks/useChatState"
import { useMessageHandlers } from "../hooks/useMessageHandlers"
import { getButtonConfigFromState } from "../shared/buttonConfig"

const ARTIFACT_PATH = process.env.AA01_C2_FRAMES_PATH
const RUN_ID = process.env.AA01_C2_RUN_ID
const REPO_ROOT = path.resolve(__dirname, "../../../../../../../..")

// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W3): the consumer validates the artifact
// against the CURRENT committed source subject (head + tree + trackedClean)
// through the SAME shared contract the host producer writes. A missing /
// altered / wrong-subject / wrong-run artifact throws BEFORE any assertion.
function currentGitIdentity(): { head: string; tree: string; trackedClean: boolean } {
	const exec = (args: string[]): string => execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	const porcelain = exec(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: exec(["rev-parse", "HEAD"]),
		tree: exec(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

const artifact: EmitterFramesArtifact | undefined =
	ARTIFACT_PATH && RUN_ID
		? validateEmitterFramesArtifact(JSON.parse(readFileSync(ARTIFACT_PATH, "utf8")), {
				runId: RUN_ID,
				source: currentGitIdentity(),
			})
		: undefined

let stateEmit: ((response: { stateJson?: string }) => void) | null = null
const decodedEmissions: AskResponseRequest[] = []

vi.mock("@/services/grpc-client", () => {
	const makeService = (overrides: Record<string, unknown> = {}): Record<string, unknown> =>
		new Proxy(overrides, {
			get: (target, prop) => {
				if (prop in target) return target[prop as string]
				if (prop === "subscribeToState") {
					return (
						_request: unknown,
						handlers: { onResponse: (response: { stateJson?: string }) => void },
					): (() => void) => {
						stateEmit = (response) => handlers.onResponse(response)
						return () => {
							stateEmit = null
						}
					}
				}
				if (typeof prop === "string" && prop.startsWith("subscribe")) return () => () => {}
				return () => Promise.resolve(undefined)
			},
		})
	return {
		StateServiceClient: makeService(),
		UiServiceClient: makeService(),
		TaskServiceClient: makeService({
			askResponse: async (request: AskResponseRequest): Promise<void> => {
				const bytes = AskResponseRequest.encode(request).finish()
				decodedEmissions.push(AskResponseRequest.decode(bytes))
			},
		}),
		ModelsServiceClient: makeService(),
		McpServiceClient: makeService(),
		AccountServiceClient: makeService(),
		SlashServiceClient: makeService(),
		HookServiceClient: makeService(),
		TerminalServiceClient: makeService(),
		CheckpointsServiceClient: makeService(),
	}
})

type Snapshot = {
	handlers: ReturnType<typeof useMessageHandlers>
	chatState: ReturnType<typeof useChatState>
	state: ExtensionState
}
let committed: Snapshot | undefined
let committedVersion = 0
let latestHandlers: Snapshot["handlers"] | undefined

function Harness(): null {
	const state = useExtensionState()
	const messages = state.clineMessages ?? []
	const chatState = useChatState(messages)
	const handlers = useMessageHandlers(messages, chatState)
	latestHandlers = handlers
	useEffect(() => {
		committed = { handlers, chatState, state }
		committedVersion += 1
	}, [handlers, chatState, state])
	return null
}

function mount(): void {
	render(
		<ExtensionStateContextProvider>
			<Harness />
		</ExtensionStateContextProvider>,
	)
}

async function deliver(label: string): Promise<void> {
	const frame = artifact?.frames.find((entry) => entry.label === label)
	if (!frame) throw new Error(`artifact has no frame "${label}"`)
	if (!stateEmit) throw new Error("real receiver not subscribed yet")
	const before = committedVersion
	await act(async () => {
		stateEmit?.({ stateJson: frame.stateJson })
	})
	await waitFor(() => {
		expect(committedVersion).toBeGreaterThan(before)
	})
}

beforeEach(() => {
	stateEmit = null
	committed = undefined
	committedVersion = 0
	latestHandlers = undefined
	decodedEmissions.length = 0
})

const describeQualification = artifact === undefined ? describe.skip : describe

const emptyDraft = { revision: 0, text: "", activeQuote: null, images: [] as string[], files: [] as string[] }

describeQualification("C2 W1 real webview emitter (useMessageHandlers + host frames)", () => {
	it("E1: normal approve emits the actionable A occurrence identity on the real serialized wire request", async () => {
		const A = artifact!.identities.occurrenceA
		mount()
		await deliver("E1_A_pending")
		expect(committed?.state.turnState?.phase).toBe("awaiting_approval")
		expect(committed?.state.turnState?.anchorTs).toBe(A.messageTs)

		await act(async () => {
			await committed!.handlers.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(1)
		const decoded = decodedEmissions[0]!
		expect(decoded.responseType).toBe("yesButtonClicked")
		expect(decoded.approvalRequestId).toBe(A.approvalRequestId)
	})

	it("E2: reject and awaiting-approval rejection-with-feedback preserve A identity, text, images and files", async () => {
		const A = artifact!.identities.occurrenceA
		mount()
		await deliver("E1_A_pending")

		await act(async () => {
			await committed!.handlers.executeButtonAction({
				type: "reject",
				draft: { revision: 2, text: "denied", activeQuote: "quoted", images: ["img://a"], files: ["/tmp/f"] },
			})
		})
		expect(decodedEmissions).toHaveLength(1)
		const reject = decodedEmissions[0]!
		expect(reject.responseType).toBe("noButtonClicked")
		expect(reject.approvalRequestId).toBe(A.approvalRequestId)
		expect(reject.text).toContain("denied")
		expect(reject.text).toContain("quoted")
		expect(reject.images).toEqual(["img://a"])
		expect(reject.files).toEqual(["/tmp/f"])

		// awaiting-approval feedback route emits identity from the anchored ask
		await act(async () => {
			await committed!.handlers.handleSendMessage("please explain", ["img://b"], ["/tmp/g"])
		})
		expect(decodedEmissions).toHaveLength(2)
		const feedback = decodedEmissions[1]!
		expect(feedback.responseType).toBe("noButtonClicked")
		expect(feedback.approvalRequestId).toBe(A.approvalRequestId)
		expect(feedback.text).toBe("please explain")
		expect(feedback.images).toEqual(["img://b"])
		expect(feedback.files).toEqual(["/tmp/g"])
	})

	it("E3: unrelated trailing transcript row while turnState still anchors A emits A identity, not undefined/tail", async () => {
		const A = artifact!.identities.occurrenceA
		mount()
		await deliver("E3_A_pending_trailing")
		const snap = committed!
		expect(snap.state.turnState?.phase).toBe("awaiting_approval")
		expect(snap.state.turnState?.anchorTs).toBe(A.messageTs)
		const lastMessage = snap.chatState.lastMessage
		expect(lastMessage?.ts).not.toBe(A.messageTs)
		expect(lastMessage?.approvalRequestId).toBeUndefined()

		await act(async () => {
			await snap.handlers.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(1)
		expect(decodedEmissions[0]!.approvalRequestId).toBe(A.approvalRequestId)
	})

	it("E4: a handler captured for A keeps emitting A identity after the committed state moves to newer pending B", async () => {
		const A = artifact!.identities.occurrenceA
		const B = artifact!.identities.occurrenceB
		mount()
		await deliver("E1_A_pending")
		const handlersA = committed!.handlers
		await deliver("E4_B_pending")
		const snapB = committed!
		expect(snapB.state.turnState?.anchorTs).toBe(B.messageTs)

		// delayed original emission using the handler closure from the A render
		await act(async () => {
			await handlersA.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(1)
		expect(decodedEmissions[0]!.approvalRequestId).toBe(A.approvalRequestId)
		expect(decodedEmissions[0]!.approvalRequestId).not.toBe(B.approvalRequestId)

		// current handler for B emits B's own matching identity
		await act(async () => {
			await snapB.handlers.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(2)
		expect(decodedEmissions[1]!.approvalRequestId).toBe(B.approvalRequestId)
	})

	it("E5: absent/malformed actionable target fails closed with no fabricated identity", async () => {
		mount()
		await deliver("E1_A_pending")
		const snap = committed!
		const A = artifact!.identities.occurrenceA
		// malformed target negative control: state anchored on a row with empty identity
		const messages = (snap.state.clineMessages ?? []).map((m) =>
			m.ts === A.messageTs ? { ...m, approvalRequestId: "   " } : m,
		)
		expect(decodedEmissions).toHaveLength(0)
		// exercise the production resolver directly for the malformed/absent anchor
		const { captureActionableApprovalRequestIdFromState } = await import("@shared/approval-response-emission")
		expect(
			captureActionableApprovalRequestIdFromState(messages, { phase: "awaiting_approval", anchorTs: A.messageTs, seq: 1 }),
		).toBeUndefined()
		// turnState without anchor cannot name an actionable target
		expect(
			captureActionableApprovalRequestIdFromState(snap.state.clineMessages ?? [], { phase: "awaiting_approval", seq: 1 }),
		).toBeUndefined()
		// anchor pointing at a missing row fails closed
		expect(
			captureActionableApprovalRequestIdFromState(snap.state.clineMessages ?? [], {
				phase: "awaiting_approval",
				anchorTs: 999999,
				seq: 1,
			}),
		).toBeUndefined()
	})

	it("E6: old identity-less non-command routes conserve behavior (no approvalRequestId stamped)", async () => {
		mount()
		await deliver("E1_A_pending")
		const snap = committed!
		// non-command messageResponse via no-clineAsk follow-up path stays identity-less;
		// compose a non-approval state: select the frame without approval turnState by
		// using real frame parsed and clearing turnState only for legacy route control
		const legacyState = { ...snap.state, turnState: undefined, clineMessages: snap.state.clineMessages }
		const { captureActionableApprovalRequestIdFromState, resolveActionableApprovalMessage } = await import(
			"@shared/approval-response-emission"
		)
		const list = legacyState.clineMessages ?? []
		const resolved = resolveActionableApprovalMessage(list, undefined)
		expect(resolved?.ts).toBe(list.at(-1)?.ts)
		// legacy tail row is the ask row here and carries its identity only for ask rows
		expect(captureActionableApprovalRequestIdFromState(list, undefined)).toBe(
			artifact!.identities.occurrenceA.approvalRequestId,
		)
		// non-ask tail row yields no identity (non-command routes stay identity-less)
		const nonAskTail = [...list, { ts: 999999, type: "say" as const, say: "text" as const, text: "hi" }]
		expect(captureActionableApprovalRequestIdFromState(nonAskTail, undefined)).toBeUndefined()
	})
})

describeQualification("C3-C3-C4 W3 real webview receiver — P12/P13 background terminal ingress frames", () => {
	it("B12-1: host state emitted after authentic J terminal + auto A has no inherited actionable pending approval", async () => {
		mount()
		await deliver("B12_A_auto_after_J_terminal")
		const snap = committed!
		expect(snap.state.turnState?.phase).not.toBe("awaiting_approval")
		expect(
			captureActionableApprovalRequestIdFromState(snap.state.clineMessages ?? [], snap.state.turnState),
			"no actionable approval identity is offered for auto-admitted A",
		).toBeUndefined()
		const cfg = getButtonConfigFromState(snap.state.clineMessages ?? [], snap.state.turnState, "act", false)
		expect(cfg.enableButtons || cfg.sendingDisabled, "real button config is produced from committed state").toBeTruthy()
		expect(decodedEmissions).toHaveLength(0)
	})

	it("B13-4: lawful independent M remains actionable and bound while auto-admitted X is emitted; emitting M's decision carries M identity", async () => {
		const M = artifact!.identities.occurrenceM
		mount()
		await deliver("B12_A_auto_while_M_pending")
		const snap = committed!
		expect(snap.state.turnState?.phase).toBe("awaiting_approval")
		expect(snap.state.turnState?.anchorTs).toBe(M.messageTs)
		expect(captureActionableApprovalRequestIdFromState(snap.state.clineMessages ?? [], snap.state.turnState)).toBe(
			M.approvalRequestId,
		)
		const cfg = getButtonConfigFromState(snap.state.clineMessages ?? [], snap.state.turnState, "act", false)
		expect(cfg.enableButtons, "actionable approval buttons present for M").toBe(true)

		await act(async () => {
			await snap.handlers.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(1)
		expect(decodedEmissions[0]!.approvalRequestId, "emission bound to M, not to the auto occurrence").toBe(
			M.approvalRequestId,
		)
		expect(decodedEmissions[0]!.responseType).toBe("yesButtonClicked")
	})

	it("B13-1/B13-2: current M stays actionable and bound after J's authentic terminal publication", async () => {
		const M = artifact!.identities.occurrenceM
		mount()
		await deliver("B13_M_pending_after_J_terminal")
		const snap = committed!
		expect(snap.state.turnState?.phase).toBe("awaiting_approval")
		expect(snap.state.turnState?.anchorTs).toBe(M.messageTs)
		expect(captureActionableApprovalRequestIdFromState(snap.state.clineMessages ?? [], snap.state.turnState)).toBe(
			M.approvalRequestId,
		)
		const mRow = (snap.state.clineMessages ?? []).find((m) => m.ts === M.messageTs)
		expect(mRow?.type).toBe("ask")
		expect(mRow?.ask).toBe("command")
		expect(mRow?.text).toBe(M.command)
		expect(mRow?.approvalRequestId).toBe(M.approvalRequestId)
		const cfg = getButtonConfigFromState(snap.state.clineMessages ?? [], snap.state.turnState, "act", false)
		expect(cfg.enableButtons).toBe(true)
		expect(decodedEmissions).toHaveLength(0)

		await act(async () => {
			await snap.handlers.executeButtonAction({ type: "approve", draft: emptyDraft })
		})
		expect(decodedEmissions).toHaveLength(1)
		expect(decodedEmissions[0]!.responseType).toBe("yesButtonClicked")
		expect(decodedEmissions[0]!.approvalRequestId, "decision settles M rather than J").toBe(M.approvalRequestId)
	})

	it("B13-3: settled M is not actionable and a stale replay frame cannot resurrect M", async () => {
		const M = artifact!.identities.occurrenceM
		mount()
		await deliver("B13_M_settled")
		const settled = committed!
		expect(settled.state.turnState?.phase).not.toBe("awaiting_approval")
		expect(
			captureActionableApprovalRequestIdFromState(settled.state.clineMessages ?? [], settled.state.turnState),
		).toBeUndefined()
		const settledRow = (settled.state.clineMessages ?? []).find((m) => m.ts === M.messageTs)
		expect(settledRow?.approvalRequestId, "M's transcript row keeps its immutable identity").toBe(M.approvalRequestId)
		const cfgSettled = getButtonConfigFromState(settled.state.clineMessages ?? [], settled.state.turnState, "act", false)
		expect(
			cfgSettled.primaryAction === "approve" || cfgSettled.primaryText === "Approve",
			"approval buttons no longer offered",
		).toBe(false)

		await deliver("B13_M_settled_stale_replay")
		const replayed = committed!
		expect(replayed.state.turnState?.phase).not.toBe("awaiting_approval")
		expect(
			captureActionableApprovalRequestIdFromState(replayed.state.clineMessages ?? [], replayed.state.turnState),
			"stale replay cannot resurrect settled M",
		).toBeUndefined()
		expect(decodedEmissions).toHaveLength(0)
	})
})
