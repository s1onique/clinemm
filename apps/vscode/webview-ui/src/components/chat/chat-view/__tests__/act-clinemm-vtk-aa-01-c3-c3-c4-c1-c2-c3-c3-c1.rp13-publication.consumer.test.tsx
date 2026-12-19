/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 (W1/W2) — RP-13 committed-webview
 * publication correspondence (QP-1..QP-5).
 *
 * Drives the REAL ExtensionStateContext subscription receiver with ACTUAL host
 * publication frames captured by the host producer
 * (`act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`),
 * asserts committed React state/actionability through the production selectors
 * (`getButtonConfigFromState`, `captureActionableApprovalRequestIdFromState`)
 * and serializes real `useMessageHandlers` decisions through the incumbent
 * transport replacement (exact `AskResponseRequest` protobuf bytes).
 *
 * Invocation modes (both must be explicit; the artifact subject is never
 * silently substituted):
 *   - historical_fixture: replay of the conserved `rp13run1` artifact
 *     (subject 23994f209cd7c6ff995059d4972b610d29d20f04 /
 *     b851fd6c63bf28155e1d62cd3b734808b2bd21f5). NOT a fresh current-subject
 *     receipt; the artifact predates the RP08-2 pre-NO frame.
 *   - fresh_pair: the current committed subject; expected HEAD/TREE are
 *     supplied explicitly by the independent paired runner, and the full phase
 *     roster including the RP08-2 pre-NO actionable frame is required.
 *
 * Environment:
 *   AA01_RP13_ARTIFACT_PATH, AA01_RP13_RUN_ID, AA01_RP13_MODE
 *   AA01_RP13_EXPECTED_HEAD/TREE (fresh_pair) or AA01_RP13_HISTORICAL_REPLAY=1
 *   AA01_RP13_CONSUMER_OUT (optional consumer observations artifact path)
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import {
	RP13_HISTORICAL_REQUIRED_FRAME_PHASES,
	type Rp13FrameRecord,
	type Rp13PublicationArtifact,
	rp13Frame,
	rp13OptionalFrame,
	validateRp13PublicationArtifact,
} from "@shared/aa01-rp13-publication-artifact"
import { captureActionableApprovalRequestIdFromState } from "@shared/approval-response-emission"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { act, cleanup, render, waitFor } from "@testing-library/react"
import { useEffect } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import { useChatState } from "../hooks/useChatState"
import { useMessageHandlers } from "../hooks/useMessageHandlers"
import { getButtonConfigFromState } from "../shared/buttonConfig"

const ARTIFACT_PATH = process.env.AA01_RP13_ARTIFACT_PATH
const RUN_ID = process.env.AA01_RP13_RUN_ID
const MODE = process.env.AA01_RP13_MODE
const CONSUMER_OUT = process.env.AA01_RP13_CONSUMER_OUT

/**
 * Exact historical provenance of the conserved rp13run1 host artifact. Used
 * ONLY when AA01_RP13_HISTORICAL_REPLAY=1 AND the invocation run id is
 * rp13run1; never accepted as a fresh subject-bound receipt.
 */
const HISTORICAL_RP13RUN1 = {
	runId: "rp13run1",
	head: "23994f209cd7c6ff995059d4972b610d29d20f04",
	tree: "b851fd6c63bf28155e1d62cd3b734808b2bd21f5",
} as const

function resolveExpectedInvocation(): {
	mode: "historical_fixture" | "fresh_pair"
	source: { head: string; tree: string; trackedClean: boolean }
	requiredPhases?: Record<string, readonly string[]>
} {
	const historical = process.env.AA01_RP13_HISTORICAL_REPLAY === "1"
	const head = (process.env.AA01_RP13_EXPECTED_HEAD ?? "").trim()
	const tree = (process.env.AA01_RP13_EXPECTED_TREE ?? "").trim()
	if (head && tree) {
		if (historical) {
			throw new Error("RP13: AA01_RP13_EXPECTED_HEAD/TREE and AA01_RP13_HISTORICAL_REPLAY are mutually exclusive")
		}
		if (MODE !== "fresh_pair") {
			throw new Error(`RP13: explicit expected subject requires AA01_RP13_MODE=fresh_pair (got ${String(MODE)})`)
		}
		if (RUN_ID === HISTORICAL_RP13RUN1.runId) {
			throw new Error("RP13: the historic rp13run1 artifact may not be relabelled as a fresh source-bound pair")
		}
		return { mode: "fresh_pair", source: { head, tree, trackedClean: true } }
	}
	if (historical) {
		if (RUN_ID !== HISTORICAL_RP13RUN1.runId) {
			throw new Error(`RP13: historical replay is only defined for rp13run1 (got ${String(RUN_ID)})`)
		}
		if (MODE !== "historical_fixture") {
			throw new Error(`RP13: historical replay requires AA01_RP13_MODE=historical_fixture (got ${String(MODE)})`)
		}
		return {
			mode: "historical_fixture",
			source: { head: HISTORICAL_RP13RUN1.head, tree: HISTORICAL_RP13RUN1.tree, trackedClean: true },
			requiredPhases: RP13_HISTORICAL_REQUIRED_FRAME_PHASES,
		}
	}
	throw new Error(
		"RP13: explicit invocation identity required — AA01_RP13_EXPECTED_HEAD/TREE (fresh_pair) or AA01_RP13_HISTORICAL_REPLAY=1 (historical_fixture)",
	)
}

const invocation = ARTIFACT_PATH && RUN_ID ? resolveExpectedInvocation() : undefined
const artifact: Rp13PublicationArtifact | undefined =
	ARTIFACT_PATH && RUN_ID
		? validateRp13PublicationArtifact(JSON.parse(readFileSync(ARTIFACT_PATH, "utf8")), {
				runId: RUN_ID,
				source: invocation!.source,
				...(invocation!.requiredPhases ? { requiredPhases: invocation!.requiredPhases } : {}),
			})
		: undefined
const artifactSha256 = ARTIFACT_PATH ? createHash("sha256").update(readFileSync(ARTIFACT_PATH)).digest("hex") : undefined

// ---------------------------------------------------------------------------
// Transport substitution: the single seam this harness owns. The REAL
// `useMessageHandlers` serializes an `AskResponseRequest`; the harness records
// its exact protobuf wire bytes and decodes them back with the authoritative
// generated codec.
// ---------------------------------------------------------------------------
let stateEmit: ((response: { stateJson?: string }) => void) | null = null

type EmittedEmission = {
	responseType: string
	approvalRequestId: string | null
	byteLength: number
	sha256: string
	bytesBase64: string
	role: string
	caseId: string
	phase: string
	handler: "current" | "held_render"
}

const emissions: EmittedEmission[] = []
let emissionTag: { caseId: string; phase: string; role: string; handler: "current" | "held_render" } = {
	caseId: "RP08-1",
	phase: "unlabelled",
	role: "unlabelled",
	handler: "current",
}
const sha256Of = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex")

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
				const decoded = AskResponseRequest.decode(bytes)
				emissions.push({
					responseType: decoded.responseType,
					approvalRequestId: decoded.approvalRequestId ?? null,
					byteLength: bytes.length,
					sha256: sha256Of(bytes),
					bytesBase64: Buffer.from(bytes).toString("base64"),
					...emissionTag,
				})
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

// ---------------------------------------------------------------------------
// The REAL committed receiver + real useMessageHandlers consumer.
// ---------------------------------------------------------------------------
type Snapshot = {
	handlers: ReturnType<typeof useMessageHandlers>
	chatState: ReturnType<typeof useChatState>
	state: ExtensionState
}
let committed: Snapshot | undefined
let committedVersion = 0

// The committed state is observed from a test-only post-commit effect (never
// by writing during render and never from inside a functional state updater).
function Harness(): null {
	const state = useExtensionState()
	const messages = state.clineMessages ?? []
	const chatState = useChatState(messages)
	const handlers = useMessageHandlers(messages, chatState)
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

function remountFresh(): void {
	cleanup()
	stateEmit = null
	committed = undefined
	committedVersion = 0
	mount()
}

function requireArtifact(): Rp13PublicationArtifact {
	if (artifact === undefined) {
		throw new Error(
			"RP13 artifact not provided (set AA01_RP13_ARTIFACT_PATH + AA01_RP13_RUN_ID + AA01_RP13_MODE via the paired runner)",
		)
	}
	return artifact
}

/**
 * Deliver ONE actual host wire frame through the real reception path and
 * await the post-commit observation. Re-delivery of an earlier frame is
 * explicitly TRANSPORT REPLAY PRESSURE, never a fabricated publication.
 */
async function deliverFrame(frame: Rp13FrameRecord): Promise<void> {
	if (stateEmit === null) {
		throw new Error("the real receiver has not subscribed yet")
	}
	const before = committedVersion
	await act(async () => {
		stateEmit?.({ stateJson: frame.stateJson })
	})
	await waitFor(() => {
		expect(committedVersion).toBeGreaterThan(before)
	})
}

const payloadState = (frame: Rp13FrameRecord): ExtensionState => JSON.parse(frame.stateJson) as ExtensionState

type QueuedPromptSnapshot = { id?: unknown; prompt?: unknown; delivery?: unknown; jobId?: unknown }

const queuedPromptsOf = (state: ExtensionState): QueuedPromptSnapshot[] => {
	const raw = (state as unknown as { queuedPrompts?: unknown }).queuedPrompts
	return Array.isArray(raw) ? (raw as QueuedPromptSnapshot[]) : []
}

const emptyDraft = { revision: 0, text: "", activeQuote: null, images: [] as string[], files: [] as string[] }

async function emitAction(
	handlers: Snapshot["handlers"],
	action: "approve" | "reject",
	tag: { caseId: string; phase: string; role: string; handler: "current" | "held_render" },
): Promise<EmittedEmission> {
	emissionTag = tag
	const before = emissions.length
	await act(async () => {
		await handlers.executeButtonAction({ type: action, draft: emptyDraft })
	})
	emissionTag = { caseId: "RP08-1", phase: "unlabelled", role: "unlabelled", handler: "current" }
	expect(emissions.length, `exactly one emission for ${tag.role}`).toBe(before + 1)
	return emissions[emissions.length - 1]!
}

const committedActionability = (): {
	actionable: string | undefined
	primaryAction?: string
	secondaryAction?: string
	enableButtons: boolean
} => {
	const view = committed?.state
	if (view === undefined) throw new Error("no committed view")
	const config = getButtonConfigFromState(view.clineMessages ?? [], view.turnState, "act", false)
	return {
		actionable: captureActionableApprovalRequestIdFromState(view.clineMessages ?? [], view.turnState),
		primaryAction: config.primaryAction,
		secondaryAction: config.secondaryAction,
		enableButtons: config.enableButtons,
	}
}

const committedAskRows = () => (committed?.state.clineMessages ?? []).filter((m) => m.type === "ask")

const observations: Array<Record<string, unknown>> = []

function writeConsumerOut(): void {
	if (!CONSUMER_OUT) return
	writeFileSync(
		CONSUMER_OUT,
		`${JSON.stringify(
			{
				actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1",
				mode: invocation?.mode ?? null,
				runId: RUN_ID ?? null,
				artifactPath: ARTIFACT_PATH ?? null,
				artifactSha256: artifactSha256 ?? null,
				subject: artifact?.subject ?? invocation?.source ?? null,
				emissions,
				observations,
			},
			null,
			"\t",
		)}\n`,
		"utf8",
	)
}

beforeEach(() => {
	stateEmit = null
	committed = undefined
	committedVersion = 0
	emissions.length = 0
	emissionTag = { caseId: "RP08-1", phase: "unlabelled", role: "unlabelled", handler: "current" }
})

afterEach(() => {
	writeConsumerOut()
	cleanup()
})

const describeQualification = artifact === undefined ? describe.skip : describe

describeQualification("RP-13 committed-webview publication correspondence (QP-1..QP-5)", () => {
	it("QP-1 RP13_HELD_PENDING_ACTIONABILITY: actual F1->F2->F3 frames keep M's own approval identity actionable and anchored; J/X queue acknowledgment borrows no authority", async () => {
		const a = requireArtifact()
		const f1 = rp13Frame(a, "RP08-1", "F1_M_pending")
		const f2 = rp13Frame(a, "RP08-1", "F2_J_terminal_held")
		const f3 = rp13Frame(a, "RP08-1", "F3_X_ordinary_queued")
		const mId = f1.actionableApprovalRequestId
		expect(mId, "F1 actual payload carries an actionable approval identity").toBeTruthy()
		expect(f1.turnPhase).toBe("awaiting_approval")
		const mTs = f1.anchorTs
		expect(typeof mTs, "F1 actual payload carries an approval anchor").toBe("number")

		mount()
		const seen: Array<Record<string, unknown>> = []
		for (const frame of [f1, f2, f3]) {
			await deliverFrame(frame)
			const view = committed!.state
			const act = committedActionability()
			expect(act.actionable, `${frame.phase}: actionable identity is M`).toBe(mId)
			expect(view.turnState?.phase, `${frame.phase}: committed turn phase`).toBe("awaiting_approval")
			expect(view.turnState?.anchorTs, `${frame.phase}: anchor stays on M`).toBe(mTs)
			expect(view.stateVersion, `${frame.phase}: committed revision is the frame's version`).toBe(frame.stateVersion)
			expect(act.primaryAction, `${frame.phase}: approve control offered`).toBe("approve")
			expect(act.secondaryAction, `${frame.phase}: reject control offered`).toBe("reject")
			expect(act.enableButtons, `${frame.phase}: approval buttons enabled`).toBe(true)

			const rows = committedAskRows()
			expect(rows, `${frame.phase}: exactly one actionable ask row`).toHaveLength(1)
			expect(rows[0]?.approvalRequestId).toBe(mId)
			expect(rows[0]?.ts).toBe(mTs)
			expect(rows[0]?.ask).toBe("command")

			// Published queue acknowledgment is OBSERVED from the payload — a
			// field absent from stateJson is never fabricated.
			const payload = payloadState(frame)
			expect(
				Array.isArray((payload as unknown as { queuedPrompts?: unknown }).queuedPrompts),
				`${frame.phase}: payload publishes queuedPrompts`,
			).toBe(true)
			expect(queuedPromptsOf(view), `${frame.phase}: committed queue projection equals the payload`).toEqual(
				queuedPromptsOf(payload),
			)
			seen.push({
				phase: frame.phase,
				stateVersion: view.stateVersion,
				actionable: act.actionable ?? null,
				primaryAction: act.primaryAction ?? null,
				queuedPromptIds: queuedPromptsOf(view).map((q) => q.id ?? null),
			})
		}
		// J (F2) and X (F3) are acknowledged only as queued entries: their
		// arrival adds no ask row and donates no approval identity.
		const ids1 = queuedPromptsOf(payloadState(f1)).map((q) => q.id)
		const ids2 = queuedPromptsOf(payloadState(f2)).map((q) => q.id)
		const ids3 = queuedPromptsOf(payloadState(f3)).map((q) => q.id)
		expect(ids1).toEqual([])
		expect(ids2).toHaveLength(1)
		expect(ids3).toHaveLength(2)
		expect(ids3[0]).toBe(ids2[0])
		expect(new Set(ids3).size, "J and X queue entries have distinct published ids").toBe(2)
		observations.push({ case: "QP-1", role: "RP13_HELD_PENDING_ACTIONABILITY", frames: seen })
	})

	it("QP-2 RP13_STALE_HELD_PUBLICATION: replaying actual F1/F2 while F3 is committed cannot roll back the committed revision/identity or M actionability; a real separately generated foreign task frame is held off by the version gate and originates no grant", async () => {
		const a = requireArtifact()
		const f1 = rp13Frame(a, "RP08-1", "F1_M_pending")
		const f2 = rp13Frame(a, "RP08-1", "F2_J_terminal_held")
		const f3 = rp13Frame(a, "RP08-1", "F3_X_ordinary_queued")
		const mId = f1.actionableApprovalRequestId
		const mTs = f1.anchorTs

		mount()
		await deliverFrame(f1)
		await deliverFrame(f2)
		await deliverFrame(f3)
		const committedVersionAtF3 = committed!.state.stateVersion
		expect(committedVersionAtF3).toBe(f3.stateVersion)
		expect(committedActionability().actionable).toBe(mId)

		// TRANSPORT REPLAY PRESSURE: actual earlier host frames re-delivered
		// through the real receiver while F3 is committed.
		const pressure: Array<Record<string, unknown>> = []
		for (const stale of [f1, f2]) {
			await deliverFrame(stale)
			const view = committed!.state
			const act = committedActionability()
			expect(view.stateVersion, `stale ${stale.phase}: committed revision not rolled back`).toBe(committedVersionAtF3)
			expect(view.turnState?.phase, `stale ${stale.phase}: phase conserved`).toBe("awaiting_approval")
			expect(view.turnState?.anchorTs, `stale ${stale.phase}: anchor conserved`).toBe(mTs)
			expect(act.actionable, `stale ${stale.phase}: M identity conserved`).toBe(mId)
			expect(act.primaryAction, `stale ${stale.phase}: approve control conserved`).toBe("approve")
			expect(act.secondaryAction, `stale ${stale.phase}: reject control conserved`).toBe("reject")
			pressure.push({
				replayed: stale.phase,
				committedStateVersion: view.stateVersion,
				actionable: act.actionable ?? null,
				observedQueuedPromptIds: queuedPromptsOf(view).map((q) => q.id ?? null),
			})
		}

		// Real separately generated frame from a DISTINCT lawfully bound task
		// (RP08-2 case, its own owner session and its own ask identity). The
		// historical fixture carries only the settled NO frame; a fresh
		// source-bound artifact also carries RP08-2's own pre-NO pending frame,
		// whose stateVersion is lower than RP08-1 F3 while the settled NO frame
		// may not be. Pick the highest-version RP08-2 frame that the committed
		// revision's version gate must still hold off.
		const foreignCandidates = ["F4_M_settled_no", "F1_M_pending"]
			.map((phase) => rp13OptionalFrame(a, "RP08-2", phase))
			.filter((frame): frame is Rp13FrameRecord => Boolean(frame))
			.filter((frame) => frame.stateVersion < committedVersionAtF3)
			.sort((left, right) => right.stateVersion - left.stateVersion)
		expect(
			foreignCandidates.length,
			"artifact family carries an RP08-2 frame below the committed RP08-1 F3 stateVersion",
		).toBeGreaterThan(0)
		const foreign = foreignCandidates[0]
		const foreignPayload = payloadState(foreign)
		const ownerSessions = Object.values(
			(foreignPayload as unknown as { backgroundCommandJobOwnerSessionIds?: Record<string, string> })
				.backgroundCommandJobOwnerSessionIds ?? {},
		)
		const ownOwnerSessions = Object.values(
			(payloadState(f3) as unknown as { backgroundCommandJobOwnerSessionIds?: Record<string, string> })
				.backgroundCommandJobOwnerSessionIds ?? {},
		)
		expect(ownerSessions.length, "foreign frame names its own job owner session").toBeGreaterThan(0)
		expect(ownerSessions, "foreign frame belongs to a distinct owner task").not.toEqual(ownOwnerSessions)
		expect(
			foreign.askRows?.some((r) => r.approvalRequestId !== null && r.approvalRequestId !== mId),
			"foreign frame carries its own distinct ask identity",
		).toBe(true)
		// The published ExtensionState carries no session/owner identity field;
		// the receiver's applicable guard is stateVersion/epoch gating.
		expect(Object.keys(foreignPayload)).not.toContain("sessionId")
		expect(Object.keys(foreignPayload)).not.toContain("taskId")

		// DELIVERED FOREIGN FRAME (real bytes from the distinct task). Observed
		// facts recorded honestly — this replay is an ARTIFACT-FAMILY SEQUENCE,
		// not a production sequence: the two cases were produced by two
		// independent host seams, each with its OWN MessageIdMinter starting at
		// epoch 0. In production one Controller/minter serves one WebviewProvider
		// (`new Controller(context)` in WebviewProvider.ts):
		//   - `stateVersion` is `minter.nextSeq()` sampled when the snapshot is
		//     assembled (SdkController.getStateToPostToWebview) and
		//     `turnState.seq` comes from the SAME minter (TurnStateTracker shares
		//     it), so a LOWER stateVersion cannot carry a HIGHER turnState.seq
		//     within one task;
		//   - across task boundaries the epoch is bumped synchronously
		//     (resetMessageTranslatorAndFence -> minter.bumpEpoch) and the
		//     receiver drops an older-epoch snapshot wholesale
		//     (applyStateSnapshot: snapshotEpoch < state.epoch -> return state).
		// Therefore a same-epoch foreign frame with lower stateVersion but
		// higher turnState.seq is excluded by source. The receiver's actual
		// guard boundary observed below: the snapshot revision is NOT replaced,
		// the turnState seq gate alone decides turnState; the accepted frame
		// originates NO actionable grant.
		await deliverFrame(foreign)
		const afterForeignStale = committed!.state
		const actAfterForeignStale = committedActionability()
		expect(afterForeignStale.stateVersion, "stale foreign frame did not replace committed revision").toBe(
			committedVersionAtF3,
		)
		expect(
			foreign.stateVersion,
			"artifact family cross-minter combination: the foreign frame carries a lower stateVersion than the committed revision",
		).toBeLessThan(committedVersionAtF3)

		// POSITIVE CONTROL on a FRESH receiver: the SAME real foreign frame is
		// accepted when its version is newer (version gate is the actual guard).
		// A settled foreign frame originates NO actionable grant; a pending
		// foreign frame originates ONLY its own distinct ask identity, never
		// the committed RP08-1 M identity.
		remountFresh()
		await deliverFrame(f1)
		expect(committed!.state.stateVersion).toBe(f1.stateVersion)
		await deliverFrame(foreign)
		const afterForeignFresh = committed!.state
		expect(afterForeignFresh.stateVersion, "foreign frame accepted on a fresh receiver by version gate").toBe(
			foreign.stateVersion,
		)
		const actAfterForeignFresh = committedActionability()
		if (foreign.phase === "F4_M_settled_no") {
			expect(afterForeignFresh.turnState?.phase, "accepted foreign frame is a settled phase").toBe("streaming")
			expect(
				actAfterForeignFresh.actionable,
				"accepted foreign settled frame originates no actionable identity",
			).toBeUndefined()
			expect(actAfterForeignFresh.primaryAction, "accepted foreign settled frame offers no approve control").not.toBe(
				"approve",
			)
		} else {
			expect(afterForeignFresh.turnState?.phase, "accepted foreign pending frame is actionable on its own").toBe(
				"awaiting_approval",
			)
			expect(actAfterForeignFresh.actionable, "accepted foreign pending frame carries its own distinct ask").toBe(
				foreign.actionableApprovalRequestId,
			)
			expect(actAfterForeignFresh.actionable, "accepted foreign pending frame never grants RP08-1 M identity").not.toBe(mId)
		}

		observations.push({
			case: "QP-2",
			role: "RP13_STALE_HELD_PUBLICATION",
			replayPressure: pressure,
			foreignFrame: { caseId: "RP08-2", phase: foreign.phase, stateVersion: foreign.stateVersion },
			foreignAfterStaleOnF3: {
				committedStateVersion: afterForeignStale.stateVersion,
				turnPhase: afterForeignStale.turnState?.phase ?? null,
				actionable: actAfterForeignStale.actionable ?? null,
				primaryAction: actAfterForeignStale.primaryAction ?? null,
				mAnchorBefore: mTs,
				mIdentityBefore: mId,
			},
			sourceDerivedExclusion:
				"same-epoch distinct-minter sequence (two independent host seams both at epoch 0) is not production-reachable: one Controller/minter per WebviewProvider; stateVersion = minter.nextSeq() at snapshot assembly and turnState.seq from the same minter; epoch bumped at every task boundary and older-epoch snapshots dropped wholesale",
			foreignAcceptedOnFresh: true,
			foreignActionableOnFresh: actAfterForeignFresh.actionable ?? null,
			foreignTurnPhaseOnFresh: afterForeignFresh.turnState?.phase ?? null,
		})
	})

	it("QP-3 RP13_STALE_PUBLICATION_ACTIONABILITY: after F4 settles M, replaying F1/F2/F3 yields no stale M actionable controls; the RP08-2 NO occurrence is driven from its own actionable frame when a fresh source-bound artifact supplies it", async () => {
		const a = requireArtifact()
		const f1 = rp13Frame(a, "RP08-1", "F1_M_pending")
		const f2 = rp13Frame(a, "RP08-1", "F2_J_terminal_held")
		const f3 = rp13Frame(a, "RP08-1", "F3_X_ordinary_queued")
		const f4 = rp13Frame(a, "RP08-1", "F4_M_settled")
		const mId = f1.actionableApprovalRequestId
		const mTs = f1.anchorTs

		mount()
		await deliverFrame(f1)
		await deliverFrame(f2)
		await deliverFrame(f3)
		await deliverFrame(f4)
		const settled = committed!.state
		const settledAct = committedActionability()
		expect(settled.stateVersion).toBe(f4.stateVersion)
		expect(settled.turnState?.phase, "F4: M settled phase committed").toBe("streaming")
		expect(settledAct.actionable, "F4: M is no longer the actionable approval").toBeUndefined()
		expect(settledAct.primaryAction, "F4: no approve control offered").not.toBe("approve")
		// The historical transcript row keeps its immutable identity; an old ask
		// text remaining in chat is not an actionable pending ask.
		const historicalM = (settled.clineMessages ?? []).find((m) => m.ts === mTs)
		expect(historicalM?.approvalRequestId, "historical M row keeps its immutable identity").toBe(mId)

		const staleResults: Array<Record<string, unknown>> = []
		for (const stale of [f1, f2, f3]) {
			await deliverFrame(stale)
			const view = committed!.state
			const act = committedActionability()
			expect(view.stateVersion, `stale ${stale.phase}: settled revision conserved`).toBe(f4.stateVersion)
			expect(view.turnState?.phase, `stale ${stale.phase}: settled phase conserved`).toBe("streaming")
			expect(act.actionable, `stale ${stale.phase}: no stale M actionable identity`).toBeUndefined()
			expect(act.primaryAction, `stale ${stale.phase}: no stale approve control`).not.toBe("approve")
			expect(act.secondaryAction, `stale ${stale.phase}: no stale reject control`).not.toBe("reject")
			staleResults.push({
				replayed: stale.phase,
				committedStateVersion: view.stateVersion,
				turnPhase: view.turnState?.phase ?? null,
				actionable: act.actionable ?? null,
				primaryAction: act.primaryAction ?? null,
			})
		}

		// NO case: only a fresh source-bound artifact carries the RP08-2
		// pre-NO actionable frame. The historical rp13run1 fixture does NOT;
		// record that gap honestly instead of claiming NO committed actionability.
		const noPending = rp13OptionalFrame(a, "RP08-2", "F1_M_pending")
		const noSettled = rp13Frame(a, "RP08-2", "F4_M_settled_no")
		if (noPending) {
			remountFresh()
			await deliverFrame(noPending)
			const noAct = committedActionability()
			const noId = noPending.actionableApprovalRequestId
			expect(noId, "RP08-2 pre-NO payload carries its own actionable identity").toBeTruthy()
			expect(noId, "RP08-2 M identity differs from RP08-1 M identity").not.toBe(mId)
			expect(noAct.actionable, "RP08-2 pre-NO pending is actionable").toBe(noId)
			expect(noAct.primaryAction).toBe("approve")
			expect(noAct.secondaryAction).toBe("reject")
			expect(committed!.state.turnState?.phase).toBe("awaiting_approval")
			expect(committed!.state.turnState?.anchorTs).toBe(noPending.anchorTs)

			await deliverFrame(noSettled)
			const afterNo = committed!.state
			const afterNoAct = committedActionability()
			expect(afterNo.stateVersion, "RP08-2 settled NO frame committed").toBe(noSettled.stateVersion)
			expect(afterNo.turnState?.phase, "RP08-2 NO settles the pending turn phase").not.toBe("awaiting_approval")
			expect(afterNoAct.actionable, "RP08-2 NO: no actionable approval identity remains").toBeUndefined()
			expect(afterNoAct.primaryAction, "RP08-2 NO: no approve control remains").not.toBe("approve")
			observations.push({
				case: "QP-3",
				role: "RP13_STALE_PUBLICATION_ACTIONABILITY",
				staleResults,
				noCase: {
					pendingIdentity: noId,
					settledStateVersion: afterNo.stateVersion,
					settledActionable: afterNoAct.actionable ?? null,
				},
			})
		} else {
			expect(invocation?.mode, "pre-NO frame absence is only defined for the historical fixture").toBe("historical_fixture")
			expect(RUN_ID).toBe(HISTORICAL_RP13RUN1.runId)
			observations.push({
				case: "QP-3",
				role: "RP13_STALE_PUBLICATION_ACTIONABILITY",
				staleResults,
				noCase: {
					status: "NOT_ESTABLISHED_IN_HISTORICAL_FIXTURE",
					reason: "the conserved rp13run1 artifact predates the RP08-2 pre-NO actionable frame; the fresh source-bound pair supplies it",
				},
			})
		}
	})

	it("QP-4 RP13_FRESH_PENDING_IDENTITY: F5 fresh A is actionable under its own identity; stale M frames cannot replace A's actionability or roll the approval identity back; F6 settles A with no phantom actionable approval", async () => {
		const a = requireArtifact()
		const f1 = rp13Frame(a, "RP08-1", "F1_M_pending")
		const f2 = rp13Frame(a, "RP08-1", "F2_J_terminal_held")
		const f3 = rp13Frame(a, "RP08-1", "F3_X_ordinary_queued")
		const f4 = rp13Frame(a, "RP08-1", "F4_M_settled")
		const f5 = rp13Frame(a, "RP08-1", "F5_A_awaits")
		const f6 = rp13Frame(a, "RP08-1", "F6_A_settled")
		const mId = f1.actionableApprovalRequestId
		const aId = f5.actionableApprovalRequestId
		const aTs = f5.anchorTs
		expect(aId, "F5 actual payload carries A's actionable identity").toBeTruthy()
		expect(aId, "A identity is distinct from M").not.toBe(mId)
		expect(typeof aTs, "F5 actual payload carries A's anchor").toBe("number")

		mount()
		for (const frame of [f1, f2, f3, f4, f5]) await deliverFrame(frame)
		const atF5 = committed!.state
		const actAtF5 = committedActionability()
		expect(atF5.stateVersion).toBe(f5.stateVersion)
		expect(atF5.turnState?.phase, "F5: A awaits approval").toBe("awaiting_approval")
		expect(atF5.turnState?.anchorTs, "F5: anchor is A's ts").toBe(aTs)
		expect(actAtF5.actionable, "F5: A's own actionable identity").toBe(aId)
		expect(actAtF5.primaryAction, "F5: approve control offered for A").toBe("approve")
		expect(actAtF5.secondaryAction, "F5: reject control offered for A").toBe("reject")
		expect(actAtF5.enableButtons).toBe(true)
		const rowsAtF5 = committedAskRows()
		expect(rowsAtF5.length, "F5: both transcript ask rows present").toBe(2)
		const anchoredRow = rowsAtF5.find((m) => m.ts === aTs)
		expect(anchoredRow?.approvalRequestId, "F5: anchored row carries A's identity").toBe(aId)

		const staleResults: Array<Record<string, unknown>> = []
		for (const stale of [f1, f2, f3, f4]) {
			await deliverFrame(stale)
			const view = committed!.state
			const act = committedActionability()
			expect(view.stateVersion, `stale ${stale.phase}: F5 revision conserved`).toBe(f5.stateVersion)
			expect(view.turnState?.phase, `stale ${stale.phase}: awaiting phase conserved`).toBe("awaiting_approval")
			expect(view.turnState?.anchorTs, `stale ${stale.phase}: A's anchor conserved`).toBe(aTs)
			expect(act.actionable, `stale ${stale.phase}: approval identity not rolled back to M`).toBe(aId)
			expect(act.actionable).not.toBe(mId)
			expect(act.primaryAction, `stale ${stale.phase}: approve control stays for A`).toBe("approve")
			expect(act.secondaryAction).toBe("reject")
			staleResults.push({
				replayed: stale.phase,
				committedStateVersion: view.stateVersion,
				anchorTs: view.turnState?.anchorTs ?? null,
				actionable: act.actionable ?? null,
				primaryAction: act.primaryAction ?? null,
			})
		}

		await deliverFrame(f6)
		const settled = committed!.state
		const settledAct = committedActionability()
		expect(settled.stateVersion).toBe(f6.stateVersion)
		expect(settled.turnState?.phase, "F6: A settled phase committed").toBe("streaming")
		expect(settledAct.actionable, "F6: no phantom actionable approval identity").toBeUndefined()
		expect(settledAct.primaryAction, "F6: no approve control remains").not.toBe("approve")
		expect(settledAct.secondaryAction, "F6: no reject control remains").not.toBe("reject")

		observations.push({
			case: "QP-4",
			role: "RP13_FRESH_PENDING_IDENTITY",
			aIdentity: aId,
			mIdentity: mId,
			staleResults,
			settled: { stateVersion: settled.stateVersion, actionable: settledAct.actionable ?? null },
		})
	})

	it("QP-5 RP13_RESPONSE_FRAME_IDENTITY: real useMessageHandlers approve/reject from genuine committed rows emits the exact committed occurrence identity and response type; consumer-emitted protobuf bytes equal the captured host-accepted response bytes at the same AskResponseRequest boundary", async () => {
		const a = requireArtifact()
		const f1 = rp13Frame(a, "RP08-1", "F1_M_pending")
		const f2 = rp13Frame(a, "RP08-1", "F2_J_terminal_held")
		const f3 = rp13Frame(a, "RP08-1", "F3_X_ordinary_queued")
		const f4 = rp13Frame(a, "RP08-1", "F4_M_settled")
		const f5 = rp13Frame(a, "RP08-1", "F5_A_awaits")
		const rp081 = a.cases.find((c) => c.caseId === "RP08-1")!
		const rp082 = a.cases.find((c) => c.caseId === "RP08-2")!
		const hostResponse = (caseRecord: typeof rp081, role: string) => {
			const found = (caseRecord.responses ?? []).find((r) => r.role === role)
			expect(found, `host artifact carries the captured response "${role}"`).toBeDefined()
			return found!
		}
		const hostM = hostResponse(rp081, "M")
		const hostStaleM = hostResponse(rp081, "M_stale_after_settle")
		const hostA = hostResponse(rp081, "A")
		const mId = f1.actionableApprovalRequestId
		const aId = f5.actionableApprovalRequestId

		mount()
		await deliverFrame(f1)
		await deliverFrame(f2)
		await deliverFrame(f3)
		const handlersAtF3 = committed!.handlers
		const mIdAtF3 = committedActionability().actionable
		expect(mIdAtF3, "F3 committed row resolves M's actionability").toBe(mId)

		// At F3 emit M YES from the genuine committed row.
		const mYes = await emitAction(committed!.handlers, "approve", {
			caseId: "RP08-1",
			phase: "F3_X_ordinary_queued",
			role: "M_YES",
			handler: "current",
		})
		expect(mYes.responseType, "F3 M YES response type").toBe("yesButtonClicked")
		expect(mYes.approvalRequestId, "F3 M YES targets M's identity").toBe(mId)
		expect(mYes.sha256, "consumer M YES bytes equal host-captured M YES bytes").toBe(hostM.sha256)
		expect(mYes.bytesBase64).toBe(hostM.bytesBase64)

		// Real reject action from the same genuine row.
		const mReject = await emitAction(committed!.handlers, "reject", {
			caseId: "RP08-1",
			phase: "F3_X_ordinary_queued",
			role: "M_REJECT",
			handler: "current",
		})
		expect(mReject.responseType, "F3 M reject response type").toBe("noButtonClicked")
		expect(mReject.approvalRequestId, "F3 M reject targets M's identity").toBe(mId)

		// UNRELATED PUBLICATION CONTROL while M is held: replay the ACTUAL F2
		// frame (genuine host bytes, unrelated queue/tail publication). The
		// committed row must still resolve M and emit M's identity — never a
		// manually set approval token.
		await deliverFrame(f2)
		expect(committed!.state.turnState?.anchorTs, "after unrelated F2 publication anchor is still M").toBe(f1.anchorTs)
		expect(committedActionability().actionable, "after unrelated F2 publication actionability is still M").toBe(mId)
		const mYesAfterUnrelated = await emitAction(committed!.handlers, "approve", {
			caseId: "RP08-1",
			phase: "F2_J_terminal_held",
			role: "M_YES_AFTER_UNRELATED_F2",
			handler: "current",
		})
		expect(mYesAfterUnrelated.responseType).toBe("yesButtonClicked")
		expect(mYesAfterUnrelated.approvalRequestId).toBe(mId)
		expect(mYesAfterUnrelated.sha256).toBe(hostM.sha256)

		// Advance to F5: A awaits under its own identity.
		await deliverFrame(f4)
		await deliverFrame(f5)
		const aIdAtF5 = committedActionability().actionable
		expect(aIdAtF5, "F5 committed row resolves A's actionability").toBe(aId)
		expect(aIdAtF5).not.toBe(mId)
		const aYes = await emitAction(committed!.handlers, "approve", {
			caseId: "RP08-1",
			phase: "F5_A_awaits",
			role: "A_YES",
			handler: "current",
		})
		expect(aYes.responseType, "F5 A YES response type").toBe("yesButtonClicked")
		expect(aYes.approvalRequestId, "F5 A YES targets A's identity").toBe(aId)
		expect(aYes.approvalRequestId).not.toBe(mId)
		expect(aYes.sha256, "consumer A YES bytes equal host-captured A YES bytes").toBe(hostA.sha256)
		expect(aYes.bytesBase64).toBe(hostA.bytesBase64)

		// DELAYED M PAYLOAD: the held-M handler closure captured at the F3
		// render still emits M's own payload while A is committed. The host
		// ingress refuses this stale donor against fresh A (host artifact:
		// reachedPending=false, admissionAfter=0); the consumer-emitted bytes
		// equal the host-captured stale M response bytes exactly.
		const delayedM = await emitAction(handlersAtF3, "approve", {
			caseId: "RP08-1",
			phase: "F5_A_awaits",
			role: "M_delayed_after_F5",
			handler: "held_render",
		})
		expect(delayedM.responseType).toBe("yesButtonClicked")
		expect(delayedM.approvalRequestId, "delayed M payload still targets M, not A").toBe(mId)
		expect(delayedM.approvalRequestId).not.toBe(aId)
		expect(delayedM.sha256, "delayed M payload equals host-captured stale-M bytes").toBe(hostStaleM.sha256)
		expect(delayedM.bytesBase64).toBe(hostStaleM.bytesBase64)
		expect(hostStaleM.reachedPending, "host artifact: stale M token reached no pending occurrence").toBe(false)
		// The delayed M emission did not mutate committed A actionability.
		expect(committedActionability().actionable, "delayed M payload did not change committed A actionability").toBe(aId)
		expect(committed!.state.turnState?.anchorTs).toBe(f5.anchorTs)

		// RP08-2 NO occurrence: its own actionable frame (fresh artifact only).
		const noPending = rp13OptionalFrame(a, "RP08-2", "F1_M_pending")
		if (noPending) {
			remountFresh()
			await deliverFrame(noPending)
			const noId = noPending.actionableApprovalRequestId
			const noIdAtCommit = committedActionability().actionable
			expect(noIdAtCommit, "RP08-2 committed row resolves its own M actionability").toBe(noId)
			expect(noIdAtCommit).not.toBe(mId)
			const hostNo = hostResponse(rp082, "M")
			expect(hostNo.responseType).toBe("noButtonClicked")
			const noEmit = await emitAction(committed!.handlers, "reject", {
				caseId: "RP08-2",
				phase: "F1_M_pending",
				role: "M_NO",
				handler: "current",
			})
			expect(noEmit.responseType, "RP08-2 M NO response type").toBe("noButtonClicked")
			expect(noEmit.approvalRequestId, "RP08-2 M NO targets its own M identity").toBe(noId)
			expect(noEmit.sha256, "consumer M NO bytes equal host-captured RP08-2 M NO bytes").toBe(hostNo.sha256)
			expect(noEmit.bytesBase64).toBe(hostNo.bytesBase64)
			observations.push({
				case: "QP-5",
				role: "RP13_RESPONSE_FRAME_IDENTITY",
				noCase: { identity: noId, responseType: noEmit.responseType, sha256: noEmit.sha256 },
			})
		} else {
			// Historical fixture: the conserved rp13run1 artifact predates the
			// RP08-2 pre-NO actionable frame. Record the gap honestly; the fresh
			// source-bound pair supplies the committed NO emission.
			expect(invocation?.mode).toBe("historical_fixture")
			observations.push({
				case: "QP-5",
				role: "RP13_RESPONSE_FRAME_IDENTITY",
				noCase: {
					status: "NOT_ESTABLISHED_IN_HISTORICAL_FIXTURE",
					reason: "the conserved rp13run1 artifact has no RP08-2 pre-NO actionable frame",
				},
			})
		}

		observations.push({
			case: "QP-5",
			role: "RP13_RESPONSE_FRAME_IDENTITY",
			emissions: emissions.map((e) => ({
				role: e.role,
				caseId: e.caseId,
				phase: e.phase,
				handler: e.handler,
				responseType: e.responseType,
				approvalRequestId: e.approvalRequestId,
				byteLength: e.byteLength,
				sha256: e.sha256,
			})),
			byteJoin: {
				mYesEqualsHost: mYes.sha256 === hostM.sha256,
				aYesEqualsHost: aYes.sha256 === hostA.sha256,
				delayedMEqualsHostStale: delayedM.sha256 === hostStaleM.sha256,
			},
		})
	})
})
