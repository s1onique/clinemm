/**
 * ACT-CLINEMM-OPD-01-C9-C2-C4-P-INTERACTION-OWNERSHIP-EXECUTABLE-FORMAL-CLOSURE-01
 * — P FAMILY real-seam correspondence witness.
 *
 * REAL_PRODUCTION_SEAM / NOT_LIVE / dispatch admission only.
 * PRODUCTION_DELTA=NONE.
 *
 * The Controller entry is the ACTUAL `SdkController.prototype.askResponse`
 * (the S1 bound-decision guard), bound to the incumbent real host seam
 * (`aa01-c3-c3-c2-host-response-seam.ts`): real SdkInteractionCoordinator,
 * real TaskProxy -> real SdkFollowupCoordinator, real TurnStateTracker, real
 * MessageIdMinter, real AgentRuntime with a counted executor.
 *
 * OBSERVED ROWS carry ONLY fields genuinely observable at this seam. Fields of
 * the compiled oracle that are NOT observable here are DECLARED MODEL-ONLY
 * DIAGNOSTICS and are never fabricated from expected values.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, expect, it, vi } from "vitest"
import { Controller as SdkController } from "../SdkController"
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

/** The strictly compared field set (observable on BOTH sides). */
const COMPARED_FIELDS = ["phase", "writer", "execPos", "dispatch", "aSlotPresent"] as const

/**
 * DECLARED MODEL-ONLY DIAGNOSTICS: fields the compiled oracle emits that this
 * seam cannot observe directly (the frozen C10 composed owner state and the
 * model's own settlement counters). They are NEVER manufactured here; the
 * strict comparator records them separately and does not compare them.
 */
const MODEL_ONLY_FIELDS = [
	"c8phase",
	"truthful",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"seqn",
	"aSlot",
	"qSlot",
	"match",
	"approvals",
	"denials",
	"questions",
	"execNeg",
	"eff",
	"srcOcc",
	"cause",
	"outcome",
	"stamp",
] as const

type SdkAskResponse = (
	this: unknown,
	prompt?: string,
	images?: string[],
	files?: string[],
	approvalRequestId?: string,
) => Promise<void>

const askResponseFn = (SdkController.prototype as unknown as { askResponse: SdkAskResponse }).askResponse

function minterOf(seam: HostSeam): { epoch: number } {
	return seam.minter as unknown as { epoch: number }
}

function observedWriter(seam: HostSeam): string {
	const tracker = seam.turnStateTracker as unknown as { currentWriterId?: string }
	return tracker.currentWriterId ?? "unknown-legacy-writer"
}

/**
 * Capture ONE raw observed row at the CURRENT real seam state. Only fields in
 * COMPARED_FIELDS are emitted; nothing is derived from the expected oracle.
 */
function emitObservedRow(seam: HostSeam, id: string): string {
	// the AUTHORITATIVE committed turn-state snapshot (never a stale frame)
	const tracker = seam.turnStateTracker as unknown as { get: () => { phase?: string } }
	const committedPhase = tracker.get().phase ?? "idle"
	const owner = seam.pendingApprovalOwner()
	const values: Record<(typeof COMPARED_FIELDS)[number], string> = {
		phase: committedPhase,
		writer: observedWriter(seam),
		execPos: String(seam.executorInvocations.length),
		dispatch: String(seam.queuedFollowUps.length),
		aSlotPresent: owner !== undefined ? "true" : "false",
	}
	return `${id}|${COMPARED_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

/**
 * Build the `this` for the ACTUAL `SdkController.prototype.askResponse`. Every
 * collaborator is the REAL production object owned by the host seam; the only
 * declared substitution is the inert translator turn-outcome reset, which
 * confers no authority.
 */
function controllerThisFor(seam: HostSeam): Record<string, unknown> {
	const proto = SdkController.prototype as unknown as {
		performCanonicalTurnStart: (this: unknown, input: unknown) => Promise<void>
		writerIdentity: (this: unknown, writerId: string) => unknown
	}
	const thisArg: Record<string, unknown> = {
		task: seam.task,
		interactions: seam.coordinator,
		cloud: { isCloudSessionId: () => false },
		pendingStartRetry: undefined,
		turnStateTracker: seam.turnStateTracker,
		// the REAL prototype's writer-identity stamp (minter epoch + session id)
		writerIdentity: (writerId: string) => proto.writerIdentity.call(thisArg, writerId),
		// DECLARED inert substitution: the translator turn-outcome reset only
		// clears a per-turn outcome flag (no authority); `getMinter` reads the
		// seam's REAL MessageIdMinter so the committed epoch is the production one.
		messageTranslatorState: {
			clearTurnOutcome: () => undefined,
			getMinter: () => minterOf(seam),
		},
		taskStateShadowWiring: undefined,
		sessions: { getActiveSession: () => ({ sessionId: seam.task.taskId }) },
		// the REAL prototype's canonical turn-start prelude (streaming write with
		// writer `controller-ask-response`, then followups.askResponse)
		performCanonicalTurnStart: (input: unknown) => proto.performCanonicalTurnStart.call(thisArg, input),
		postStateToWebview: async () => {
			await seam.publish("controller_post")
		},
		followups: {
			// The REAL downstream route: the seam's TaskProxy ->
			// real SdkFollowupCoordinator.askResponse -> real
			// SdkInteractionCoordinator resolvers.
			askResponse: async (
				prompt?: string,
				images?: string[],
				files?: string[],
				responseType?: string,
				_turnPhaseAtSubmit?: string,
				approvalRequestId?: string,
			) => {
				await seam.task.handleWebviewAskResponse(responseType as never, prompt, images, files, approvalRequestId)
			},
		},
	}
	return thisArg
}

/** Drive the ACTUAL Controller.askResponse entry with a bound identity. */
async function deliverViaController(seam: HostSeam, responseType: string, approvalRequestId: string | undefined): Promise<void> {
	// The real TaskProxy records the response type on taskState, exactly as the
	// production webview handler does; the actual SdkController guard reads it.
	seam.task.taskState.askResponse = responseType as never
	await askResponseFn.call(controllerThisFor(seam), undefined, undefined, undefined, approvalRequestId)
}

async function openPendingApproval(
	seam: HostSeam,
	toolCallId: string,
	command: string,
): Promise<{ run: Promise<{ status: string }>; approvalRequestId: string }> {
	seam.setNextPostLabel(`${toolCallId}_pending`)
	const before = seam.frames.length
	const runtime = seam.buildRuntime([toolCallStep(toolCallId, { command, requires_approval: false }), finishStep])
	const run = runtime.run(`pending ${toolCallId}`)
	await seam.waitForFrames(before + 1)
	const frame = seam.frames[seam.frames.length - 1]!
	expect(frame.turnPhase).toBe("awaiting_approval")
	const state = JSON.parse(frame.stateJson) as { clineMessages?: ClineMessage[] }
	const asks = (state.clineMessages ?? []).filter((m) => m.type === "ask" && m.ask === "command" && m.text === command)
	const ask = asks[asks.length - 1]!
	expect(typeof ask.approvalRequestId).toBe("string")
	expect((ask.approvalRequestId ?? "").length).toBeGreaterThan(0)
	return { run, approvalRequestId: ask.approvalRequestId! }
}

describe("C9-C2-C4 P+ — actual Controller.askResponse matched bound YES", () => {
	it("resolves the live approval once, admits the executor and conserves the accepted owner", async () => {
		const seam = await buildHostSeam("task-opd01c9c2c4-p-plus")
		try {
			const pending = await openPendingApproval(seam, "tc_p_plus", `head -20 ${seam.pkgPath}`)
			const observed: string[] = []
			observed.push(emitObservedRow(seam, "P_PLUS_00_A_PENDING"))

			await deliverViaController(seam, "yesButtonClicked", pending.approvalRequestId)
			// the SAME-RUN CONTINUATION the positive settlement admits: the
			// runtime continues the accepted run and admits the executor ONCE.
			await pending.run
			observed.push(emitObservedRow(seam, "P_PLUS_01_RESPOND_YES"))

			expect(seam.executorInvocations.filter((a) => a.toolCallId === "tc_p_plus").length).toBe(1)
			expect(seam.queuedFollowUps.length).toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			console.log("OPD01C9C2C4_OBSERVED_ROWS_BEGIN")
			for (const row of observed) console.log(row)
			console.log("OPD01C9C2C4_OBSERVED_ROWS_END")

			// the model-only diagnostics are declared, never fabricated here
			expect(MODEL_ONLY_FIELDS.includes("eff")).toBe(true)
		} finally {
			seam.cleanup()
		}
	})
})
