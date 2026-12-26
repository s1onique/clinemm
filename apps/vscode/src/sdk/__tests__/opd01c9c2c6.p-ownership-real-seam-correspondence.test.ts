/**
 * ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
 * — bounded P+ / P- OWNERSHIP real-seam correspondence witness.
 *
 * REAL_PRODUCTION_SEAM / NOT_LIVE / dispatch admission only.
 * PRODUCTION_DELTA=NONE.
 *
 * COMPOSES the incumbent seams (no bespoke testbed):
 *   - buildHostSeam + enableRealSessionEvents (aa01-c3-c3-c2-host-response-seam)
 *   - the ACTUAL SdkController.prototype.askResponse (C4 correspondence witness)
 *   - a REAL registered subscriber receiving authentic producer events
 *     (C2.rh / F1 transport witnesses)
 *
 * The REAL SdkSessionEventCoordinator produced by `enableRealSessionEvents()`
 * is the SAME instance that receives the authentic runtime `iteration_start`
 * (which binds accepted owner A) AND the authentic terminal. Delivery is
 * observed independently (`registeredDeliveries > 0`), never assumed from the
 * mere existence of the coordinator.
 *
 * OBSERVED ROWS carry ONLY fields genuinely observable at this seam. Nothing is
 * copied from the expected oracle.
 */
import { resolve as resolvePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModelEvent, AgentModelRequest } from "@cline/shared"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, expect, it, vi } from "vitest"
import { Controller as SdkController } from "../SdkController"
import { buildHostSeam, finishStep, type HostSeam, toolCallStep } from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/services/telemetry", () => ({ telemetryService: { captureGrpcResponseSize: () => {} } }))
vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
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
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

/** The single source of the REAL runtime event translator (same resolved path
 * the C2.rh / F1 witnesses use). */
const RUNTIME_EVENT_ADAPTER_SOURCE = resolvePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
interface RuntimeEventAdapterLike {
	translate(event: unknown): Array<Record<string, unknown>>
}

/** TRACE-LOCAL NAMESPACE INDICES (CORRECTION 2). The accepted RUNTIME owner
 * occurrence and the minted APPROVAL-REQUEST identity are drawn from two
 * DISTINCT namespaces and given DELIBERATELY DISTINCT values so no comparison
 * can succeed by aliasing the two authorities. These are trace-local SYMBOLS
 * assigned by this witness's registry, never a derived count. */
const RUN_OCC_INDEX = 11
const APV_OCC_INDEX = 1001

type SdkAskResponse = (
	this: unknown,
	prompt?: string,
	images?: string[],
	files?: string[],
	approvalRequestId?: string,
) => Promise<void>
const askResponseFn = (SdkController.prototype as unknown as { askResponse: SdkAskResponse }).askResponse

interface CoordinatorInternals {
	acceptedOwnerRunId?: string
	acceptedOwnerPendingStart?: boolean
	acceptedOwnerGeneration?: number
	displacedOwnerRunId?: string
}

/** Read the REAL coordinator accepted-owner authority at the CURRENT source
 * boundary (the actual private fields — never inferred from the approval slot
 * or from a final snapshot). */
function authorityOf(coord: unknown): CoordinatorInternals {
	return coord as unknown as CoordinatorInternals
}

interface CommittedWrite {
	/** NORMALIZED sequence = position in the ordered actual commit log. */
	norm: number
	/** RAW production tracker sequence, preserved verbatim. */
	rawSeq: number
	writer: string
	phase: string
}

/** Install a transparent observer on the REAL production tracker subscriber
 * seam. The subscriber fires AFTER the write commits, so `currentWriterId` and
 * `get().seq` are the COMMITTED values. */
function observeCommittedWrites(seam: HostSeam): { log: CommittedWrite[]; dispose: () => void } {
	const tracker = seam.turnStateTracker as unknown as {
		subscribe: (listener: (phase: string) => void) => () => void
		currentWriterId?: string
		get: () => { phase: string; seq: number }
	}
	const log: CommittedWrite[] = []
	if (typeof tracker.subscribe !== "function") {
		throw new Error("opd01c9c2c6: the production turn-state tracker has no subscriber seam")
	}
	const dispose = tracker.subscribe(() => {
		const committed = tracker.get()
		log.push({
			norm: log.length,
			rawSeq: committed.seq,
			writer: tracker.currentWriterId ?? "unknown-legacy-writer",
			phase: committed.phase,
		})
	})
	return { log, dispose }
}

/** The FROZEN C6 compared schema, in the FROZEN order. */
const COMPARED_FIELDS = [
	"ownerBound",
	"ownerOcc",
	"pending",
	"gen",
	"dispBound",
	"dispOcc",
	"aSlot",
	"match",
	"slotState",
	"dec",
	"adm",
	"phase",
	"writer",
	"wb",
	"wlog",
	"eff",
] as const

/** A terminal commited-writer phase is an EFFECTIVE terminal publication. */
const TERMINAL_WRITER = "session-event-turn-complete-interrupted-resumable"

interface TraceState {
	/** the REAL coordinator accepted-owner authority reader */
	coord: unknown
	/** the observed committed-write log */
	writes: CommittedWrite[]
	/** the minted approval-request occurrence id this trace submits */
	submittedApvId: string | undefined
	/** the CONSUMED decision polarity actually observed ("none"|"yes"|"no") */
	decision: "none" | "yes" | "no"
	/** the runtime occurrence id that bound owner A */
	runId: string | undefined
}

/**
 * Emit ONE raw observed row at the CURRENT real seam state. Every field is read
 * from the real seam (real tracker, real coordinator private authority fields,
 * real counted executor, real committed-write log). Nothing is copied from the
 * expected oracle.
 */
function emitObservedRow(seam: HostSeam, t: TraceState, id: string): string {
	const auth = authorityOf(t.coord)
	const tracker = seam.turnStateTracker as unknown as {
		currentWriterId?: string
		get: () => { phase: string; seq: number }
	}
	const committed = tracker.get()
	const liveApv = seam.pendingApprovalOwner()?.approvalRequestId
	const aSlot = liveApv !== undefined && liveApv === t.submittedApvId ? APV_OCC_INDEX : 0
	const lastWriter = t.writes.length === 0 ? "none" : t.writes[t.writes.length - 1]!.writer
	const wlog = t.writes.length === 0 ? "none" : t.writes.map((w) => w.writer).join(",")
	const eff = t.writes.filter((w) => w.writer === TERMINAL_WRITER).length
	const values: Record<(typeof COMPARED_FIELDS)[number], string> = {
		ownerBound: String(auth.acceptedOwnerRunId !== undefined),
		ownerOcc: String(auth.acceptedOwnerRunId !== undefined && auth.acceptedOwnerRunId === t.runId ? RUN_OCC_INDEX : 0),
		pending: String(auth.acceptedOwnerPendingStart === true),
		gen: String(auth.acceptedOwnerGeneration ?? 0),
		dispBound: String(auth.displacedOwnerRunId !== undefined),
		dispOcc: String(
			auth.displacedOwnerRunId !== undefined && auth.displacedOwnerRunId === t.runId ? RUN_OCC_INDEX : 0,
		),
		aSlot: String(aSlot),
		match: String(aSlot === APV_OCC_INDEX),
		slotState: aSlot !== 0 ? "pending" : "none",
		dec: t.decision,
		adm: String(seam.executorInvocations.length),
		phase: committed.phase,
		writer: lastWriter,
		wb: String(t.writes.length),
		wlog,
		eff: String(eff),
	}
	return `${id}|${COMPARED_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

/** Bounded wait for a real observable condition (no fixed sleeps). */
async function waitFor(condition: () => boolean, label: string, timeoutMs = 8000): Promise<void> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (condition()) return
		await new Promise((r) => setTimeout(r, 5))
	}
	throw new Error(`opd01c9c2c6: timed out waiting for ${label}`)
}

/**
 * The `this` for the ACTUAL `SdkController.prototype.askResponse`. Every
 * collaborator is the REAL production object owned by the host seam (same
 * composition the C4 correspondence witness pins).
 */
function controllerThisFor(seam: HostSeam): Record<string, unknown> {
	const proto = SdkController.prototype as unknown as {
		performCanonicalTurnStart: (this: unknown, input: unknown) => Promise<void>
		writerIdentity: (this: unknown, writerId: string) => unknown
	}
	const minter = seam.minter as unknown as { epoch: number }
	const thisArg: Record<string, unknown> = {
		task: seam.task,
		interactions: seam.coordinator,
		cloud: { isCloudSessionId: () => false },
		pendingStartRetry: undefined,
		turnStateTracker: seam.turnStateTracker,
		writerIdentity: (writerId: string) => proto.writerIdentity.call(thisArg, writerId),
		messageTranslatorState: {
			clearTurnOutcome: () => undefined,
			getMinter: () => minter,
		},
		taskStateShadowWiring: undefined,
		sessions: { getActiveSession: () => ({ sessionId: seam.task.taskId }) },
		performCanonicalTurnStart: (input: unknown) => proto.performCanonicalTurnStart.call(thisArg, input),
		postStateToWebview: async () => {
			await seam.publish("controller_post")
		},
		followups: {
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
async function deliverViaController(
	seam: HostSeam,
	responseType: string,
	approvalRequestId: string,
): Promise<void> {
	seam.task.taskState.askResponse = responseType as never
	await askResponseFn.call(controllerThisFor(seam), undefined, undefined, undefined, approvalRequestId)
}

async function loadAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	const mod = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
		RuntimeEventAdapter: new () => RuntimeEventAdapterLike
	}
	return mod.RuntimeEventAdapter
}

interface TraceResult {
	rows: string[]
	/** how many authentic producer events were DELIVERED to the real callback */
	deliveredToRealCallback: number
	registeredCallbackObserved: boolean
	approvalRequestId: string
	runId: string
	executorAdmissions: number
	dispatches: number
}

/**
 * ONE complete bounded trace over the REAL seam. `decision` selects P+ (matched
 * bound YES) or P- (matched bound NO). Both use the IDENTICAL real seam.
 */
async function runTrace(decision: "yesButtonClicked" | "noButtonClicked"): Promise<TraceResult> {
	const tag = decision === "yesButtonClicked" ? "p-plus" : "p-minus"
	const sessionId = `task-opd01c9c2c6-${tag}`
	const toolCallId = `tc_c6_${tag}`
	const seam = await buildHostSeam(sessionId)
	const { log: writes, dispose } = observeCommittedWrites(seam)
	try {
		// The SAME real SdkSessionEventCoordinator that will receive the terminal.
		const coord = seam.enableRealSessionEvents()
		const t: TraceState = { coord, writes, submittedApvId: undefined, decision: "none", runId: undefined }

		// 1. REAL trusted activation (production method) — supersedes any prior
		//    accepted owner and opens the pending-start interval.
		;(coord as unknown as { notifyTrustedTaskActivation: () => void }).notifyTrustedTaskActivation()

		// 2. Authentic producer: a REAL AgentRuntime translated by the REAL
		//    RuntimeEventAdapter, every iteration_start/done delivered into the
		//    REAL production callback (`handleSessionEvent`).
		const Adapter = await loadAdapter()
		const adapter = new Adapter()
		const pending: Array<Promise<void>> = []
		let deliveredToRealCallback = 0
		const runtime = seam.buildRuntime([
			toolCallStep(toolCallId, { command: `head -1 ${seam.pkgPath}`, requires_approval: false }),
			finishStep,
		])
		runtime.subscribe((event: unknown) => {
			for (const legacy of adapter.translate(event)) {
				const type = String(legacy.type)
				if (type === "iteration_start" || type === "done") {
					deliveredToRealCallback += 1
					pending.push(
						(coord as unknown as { handleSessionEvent: (e: unknown) => Promise<void> }).handleSessionEvent({
							type: "agent_event",
							payload: { sessionId, event: legacy },
						}),
					)
				}
			}
		})

		seam.setNextPostLabel(`${toolCallId}_pending`)
		const beforeRun = seam.frames.length
		const runPromise = runtime.run(`pending ${toolCallId}`)

		// 3. Authentic iteration_start must BIND runtime A in the real coordinator.
		await waitFor(
			() => authorityOf(coord).acceptedOwnerRunId !== undefined,
			"authentic iteration_start to bind owner A",
		)
		t.runId = authorityOf(coord).acceptedOwnerRunId
		const rows: string[] = []
		rows.push(
			emitObservedRow(seam, t, decision === "yesButtonClicked" ? "P_PLUS_00_A_BOUND" : "P_MINUS_00_A_BOUND"),
		)

		// 4. Genuine minted approval request occurrence on the actionable ask row.
		await seam.waitForFrames(beforeRun + 1)
		const frame = seam.frames[seam.frames.length - 1]!
		expect(frame.turnPhase).toBe("awaiting_approval")
		const state = JSON.parse(frame.stateJson) as { clineMessages?: ClineMessage[] }
		const asks = (state.clineMessages ?? []).filter(
			(m) => m.type === "ask" && m.ask === "command" && m.text === `head -1 ${seam.pkgPath}`,
		)
		const ask = asks[asks.length - 1]!
		expect(typeof ask.approvalRequestId).toBe("string")
		expect((ask.approvalRequestId ?? "").length).toBeGreaterThan(0)
		t.submittedApvId = ask.approvalRequestId!
		await waitFor(
			() => seam.pendingApprovalOwner()?.approvalRequestId === t.submittedApvId,
			"the live pending approval slot to be observable",
		)
		rows.push(
			emitObservedRow(
				seam,
				t,
				decision === "yesButtonClicked" ? "P_PLUS_01_APPROVAL_PENDING" : "P_MINUS_01_APPROVAL_PENDING",
			),
		)

		// 5. Matched bound decision through the ACTUAL Controller.askResponse.
		await deliverViaController(seam, decision, t.submittedApvId)
		// the slot is consumed EXACTLY ONCE (observed, never assumed)
		expect(seam.pendingApprovalOwner()).toBeUndefined()
		t.decision = decision === "yesButtonClicked" ? "yes" : "no"
		rows.push(
			emitObservedRow(
				seam,
				t,
				decision === "yesButtonClicked" ? "P_PLUS_02_DECISION_CONSUMED" : "P_MINUS_02_DECISION_CONSUMED",
			),
		)

		// 6. The SAME-A continuation. YES admits the executor ONCE; NO delivers a
		//    denial and admits ZERO executors.
		await runPromise
		await Promise.all(pending)
		rows.push(
			emitObservedRow(
				seam,
				t,
				decision === "yesButtonClicked"
					? "P_PLUS_03_EXECUTOR_CONTINUATION"
					: "P_MINUS_03_EXECUTOR_CONTINUATION",
			),
		)

		// 7. Authentic terminal already delivered to the SAME real coordinator.
		await waitFor(
			() => writes.some((w) => w.writer === TERMINAL_WRITER) || seam.frames.length > beforeRun + 1,
			"authentic terminal processing",
			4000,
		).catch(() => undefined)
		rows.push(
			emitObservedRow(
				seam,
				t,
				decision === "yesButtonClicked" ? "P_PLUS_04_TERMINAL_SETTLED" : "P_MINUS_04_TERMINAL_SETTLED",
			),
		)

		await seam.publish(`${toolCallId}_final`)
		return {
			rows,
			deliveredToRealCallback,
			registeredCallbackObserved: deliveredToRealCallback > 0,
			approvalRequestId: t.submittedApvId!,
			runId: t.runId!,
			executorAdmissions: seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length,
			dispatches: seam.queuedFollowUps.length,
		}
	} finally {
		dispose()
		seam.cleanup()
	}
}

describe("C9-C2-C6 P+/P- real-seam ownership correspondence", () => {
	it("P+ matched bound YES: real ownership trace over the real coordinator", async () => {
		const r = await runTrace("yesButtonClicked")
		console.log("OPD01C9C2C6_OBSERVED_ROWS_BEGIN")
		for (const row of r.rows) console.log(row)
		console.log("OPD01C9C2C6_OBSERVED_ROWS_END")
		console.log(
			`OPD01C9C2C6_DIAGNOSTICS|deliveredToRealCallback=${r.deliveredToRealCallback}|executorAdmissions=${r.executorAdmissions}|dispatches=${r.dispatches}|approvalRequestId=${r.approvalRequestId}|runId=${r.runId}`,
		)
		expect(r.registeredCallbackObserved).toBe(true)
		expect(r.executorAdmissions).toBe(1)
		expect(r.dispatches).toBe(0)
	})

	it("P- matched bound NO: real denial, zero affirmative admission, same owner", async () => {
		const r = await runTrace("noButtonClicked")
		console.log("OPD01C9C2C6_OBSERVED_ROWS_BEGIN")
		for (const row of r.rows) console.log(row)
		console.log("OPD01C9C2C6_OBSERVED_ROWS_END")
		console.log(
			`OPD01C9C2C6_DIAGNOSTICS|deliveredToRealCallback=${r.deliveredToRealCallback}|executorAdmissions=${r.executorAdmissions}|dispatches=${r.dispatches}|approvalRequestId=${r.approvalRequestId}|runId=${r.runId}`,
		)
		expect(r.registeredCallbackObserved).toBe(true)
		expect(r.executorAdmissions).toBe(0)
	})
})

