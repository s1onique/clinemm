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
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { act, render, waitFor } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import { useChatState } from "../hooks/useChatState"
import { useMessageHandlers } from "../hooks/useMessageHandlers"

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex")
const ARTIFACT_PATH = process.env.AA01_C2_FRAMES_PATH
const RUN_ID = process.env.AA01_C2_RUN_ID

type Frame = { label: string; stateJson: string; sha256: string }
type Artifact = {
	runId: string
	identities: {
		sessionId: string
		occurrenceA: { toolCallId: string; messageTs: number; command: string; approvalRequestId: string }
		occurrenceB: { toolCallId: string; messageTs: number; command: string; approvalRequestId: string }
	}
	frames: Frame[]
}
function loadArtifact(): Artifact | undefined {
	if (!ARTIFACT_PATH || !RUN_ID) return undefined
	const parsed = JSON.parse(readFileSync(ARTIFACT_PATH, "utf8")) as Artifact
	if (parsed.runId !== RUN_ID) throw new Error("c2 emitter artifact run id mismatch")
	for (const frame of parsed.frames) {
		if (sha256(frame.stateJson) !== frame.sha256) throw new Error(`c2 frame ${frame.label} bytes altered`)
	}
	return parsed
}
const artifact = loadArtifact()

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
