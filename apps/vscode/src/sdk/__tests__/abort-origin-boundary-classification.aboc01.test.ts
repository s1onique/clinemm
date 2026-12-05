/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the TURN-OWNERSHIP-BOUNDARY
 * witness (P1).
 *
 * THE BOUNDARY CONSUMER
 * ---------------------
 * The turn-ownership boundary consumer that classifies a terminal run is
 * `SdkSessionEventCoordinator` (the authority that commits the turn phase),
 * fed by the REAL `MessageTranslatorState` + `translateSessionEvent` (which
 * carry the interruption classification across the translator).
 *
 * WHAT THIS WITNESSES
 * -------------------
 * That at THAT boundary the abort ORIGIN is classifiable from the
 * already-retained fact, and that the retained `abortOrigin` — and ONLY
 * that fact — distinguishes an operator-explicit abort from a
 * runtime-initiated one.
 *
 * The discriminator: the COARSE terminal fact is IDENTICAL for the two
 * origins (both are an interrupted run, and both commit the SAME phase
 * through the SAME writer). If the classification were derived from the
 * terminal status or from the phase write, the two cases would be
 * indistinguishable. Only the retained origin separates them.
 *
 * WHAT IT DOES NOT CLAIM
 * ----------------------
 *   - It does NOT authorize a successor dispatch. The phase write is
 *     IDENTICAL for both origins, which is exactly the point: this ACT
 *     classifies the origin; whether a successor may be dispatched for a
 *     given origin is a SEPARATE gate (P2) and remains unauthorized.
 *   - It does NOT promote P4 beyond the phase-write boundary.
 *
 * COMPOSITION (stated honestly)
 * -----------------------------
 *   - The REAL `SdkSessionEventCoordinator`, the REAL `TurnStateTracker`
 *     and the REAL translator are driven — none of them is stubbed.
 *   - The retention is the REAL SDK retention module (re-exported from the
 *     REAL SDK source by the `@cline/core` vitest stub), so the host
 *     adapter and the retention are the SAME implementation under test.
 *   - The ORIGIN PRODUCTION is witnessed separately, at the REAL runtime,
 *     in `sdk/packages/core/src/runtime/observability/
 *  sdk-abort-cause-origin-retention.correlation01.test.ts` and
 * `turn-abort-origin-classification.boundary01.test.ts`.
 */

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import type { TurnPhase } from "@shared/ExtensionMessage"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getRetainedAbortOriginClass } from "@/sdk/turn-abort-origin"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const ACTIVE_SESSION_ID = "1796456891265_dfx7i"
const ACTIVE_TASK_ID = "1796456891265_dfx7i"

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: ACTIVE_SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: ACTIVE_SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: ACTIVE_TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: writerId ?? "unknown-legacy-writer",
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return { coordinator, phaseWrites: () => [...phaseWrites] }
}

/**
 * Feed the REAL retention the record stream ONE interrupted run produced.
 */
function retainInterruptedRun(abortOrigin: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())

	const observe =
		(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
			const stored = recorder.record(
				event,
				{ sessionId: ACTIVE_SESSION_ID, runId: "run_abort_origin", modelRequestId: "req_1" },
				payload,
			)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}

	observe("model_request_start")({})
	observe("run_abort_requested")({ abortOrigin, initiator: "agent_runtime" })
	observe("run_terminated")({ status: "aborted", terminalPath: "observed_cancellation" })
}

/**
 * The RUNTIME INTERRUPTION the boundary sees: `done(reason: "aborted")`.
 */
async function emitInterruptedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: ACTIVE_SESSION_ID,
			event: { type: "done", reason: "aborted", text: "", iterations: 1 },
		},
	} as never)
}

beforeEach(() => {
	_resetSdkAbortCauseRetention()
})

describe("ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — turn-ownership-boundary classification (P1)", () => {
	it("classifies the two origins differently at the boundary, from the retained fact alone", async () => {
		// (a) OPERATOR-EXPLICIT abort.
		retainInterruptedRun("explicit_abort_request")
		const operatorHarness = makeHarness()
		await emitInterruptedTurnDone(operatorHarness)
		const operatorClass = getRetainedAbortOriginClass(ACTIVE_SESSION_ID)

		// (b) RUNTIME-INITIATED abort.
		_resetSdkAbortCauseRetention()
		retainInterruptedRun("runtime_controlled_stop")
		const runtimeHarness = makeHarness()
		await emitInterruptedTurnDone(runtimeHarness)
		const runtimeClass = getRetainedAbortOriginClass(ACTIVE_SESSION_ID)

		// (2) ORIGIN — the retained fact distinguishes the two.
		expect(operatorClass).toBe("operator_explicit_abort")
		expect(runtimeClass).toBe("runtime_internal_abort")
		expect(operatorClass).not.toBe(runtimeClass)

		// THE DISCRIMINATOR: the COARSE boundary facts are IDENTICAL for the
		// two origins. The interrupted run publishes the SAME phase through
		// the SAME writer in both cases, so neither the terminal status nor
		// the phase write can distinguish them — ONLY the retained origin
		// can. This is also why the origin classification authorizes
		// NOTHING on its own: the boundary behaviour is unchanged.
		expect(operatorHarness.phaseWrites()).toEqual(runtimeHarness.phaseWrites())
		expect(operatorHarness.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(1)
		expect(operatorHarness.phaseWrites()[0]?.writerId).toBe("session-event-turn-complete-interrupted-resumable")
		// No successor dispatch is introduced by the classification.
		expect(operatorHarness.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	it("does NOT classify from the terminal status: an absent origin stays unknown", () => {
		// A session with no retained abnormal termination has no origin.
		expect(getRetainedAbortOriginClass("session-never-aborted")).toBe("unknown")
	})
})
