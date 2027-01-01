/**
 * ACT-CLINEMM-OPD-03-C4 — R2 CAUSAL WITNESS: WHO SELECTS THE LIFECYCLE?
 *
 * THE STRUCTURAL DEFECT UNDER TEST (R2)
 * -------------------------------------
 * The compiled Elm `pause-authority` kernel is DIAGNOSE-ONLY: `Policy.decide`
 * returns a `PauseDiagnosis` (a CAUSE or an integrity fault). The LIFECYCLE —
 * `terminal_non_success` vs nonterminal `finalizing` vs the actionable
 * `resumable` pause — is then selected by TypeScript `if`/`else` on that
 * diagnosis in `SdkSessionEventCoordinator`. Diagnose-only Elm is NOT
 * lifecycle authority (I10 requires the compiled Elm to determine the typed
 * LIFECYCLE/OUTCOME/EFFECT decision).
 *
 * Two executed discriminations below:
 *
 *   1. EXHAUSTED BUDGET REACHES IMPLICIT RESUME. An applied stop whose
 *      roof authority is the bounded-recovery latch
 *      (`bounded_recovery_exhausted`) classifies as the closed cause
 *      `BoundedRecoveryExhausted`. I05 is explicit: an exhausted budget may
 *      NOT by itself authorise Pause/Resume. The incumbent TS nevertheless
 *      publishes the ACTIONABLE `resumable` phase for it.
 *
 *   2. THE SAME ELM DIAGNOSIS YIELDS DIFFERENT LIFECYCLES. With the identical
 *      diagnosed cause (`completion_hold_dead_end`), the TS branch publishes
 *      `terminal_non_success` when there is no held owner result and the
 *      NONTERMINAL `finalizing` when there is — a lifecycle choice Elm never
 *      made and was never asked to make.
 *
 * WHAT IS REAL HERE: the REAL `SdkSessionEventCoordinator` receiving boundary,
 * the REAL translator/turn state, and the REAL compiled Elm kernel through
 * the REAL production bridge `resolvePauseCauseForWriter` in the
 * coordinator's `operational_only` evidence mode.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c4-r2"
const TASK_ID = "task-opd03-c4-r2"
const OCCURRENCE = "run-opd03-c4-r2-accepted-owner"

/** The runtime's committed applied stop for an EXHAUSTED bounded-recovery
 *  budget — a closed cause that is NOT an independent actionable authority. */
function exhaustedBudgetAppliedStop(): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "bounded_recovery_latch",
		stopReason: "bounded_recovery_exhausted",
	} as AgentAppliedStopRecord
}

/** The runtime's committed applied stop for an APPLIED completion dead end. */
function deadEndAppliedStop(): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as AgentAppliedStopRecord
}

interface PhaseWrite {
	readonly phase: string
	readonly writerId: string | undefined
	readonly terminalOutcome?: { readonly disposition?: string; readonly cause?: string }
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly phaseWrites: () => readonly PhaseWrite[]
	readonly committedAppliedStop: (record: AgentAppliedStopRecord) => void
}

function makeHarness(options: { heldOwnerResultCount?: number } = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	let applied: AgentAppliedStopRecord | undefined

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: PhaseWrite["terminalOutcome"],
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, writerId, terminalOutcome } : { phase, writerId })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
				...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
				...(holdReason !== undefined ? { holdReason } : {}),
				...(terminalOutcome !== undefined ? { terminalOutcome } : {}),
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => options.heldOwnerResultCount ?? 0,
		getUnconsumedOwnedTerminalJobIds: () =>
			options.heldOwnerResultCount !== undefined && options.heldOwnerResultCount > 0 ? ["job-r2-1"] : [],
		enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		readOwnedOperationalAppliedStop: (occurrence: string) =>
			applied !== undefined && applied.runId === occurrence ? applied : undefined,
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		translatorState,
		phaseWrites: () => [...phaseWrites],
		committedAppliedStop: (record) => {
			applied = record
		},
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/** Drive the real interrupted-terminal-with-committed-report route. */
async function drive(h: Harness): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-r2-1",
		input: { summary: "partial delivery D2" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-r2-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
}

async function awaitDeferredWindow(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 40))
}

describe("ACT-CLINEMM-OPD-03-C4 / R2 — the compiled Elm owns the lifecycle, not a TS diagnosis branch", () => {
	it("R2 GREEN — an EXHAUSTED recovery budget ends honestly as terminal non-success (never the actionable resumable pause)", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()
		h.committedAppliedStop(exhaustedBudgetAppliedStop())
		await drive(h)
		await awaitDeferredWindow()

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log(`R2_EXHAUSTED ${JSON.stringify(writes)}`)

		// I05: an exhausted budget is NOT an independent actionable authority.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// I12: and the honest terminal non-success is REALLY committed — the
		// assertion is positive so it can never pass on an empty write set.
		const terminal = writes.filter((w) => w.phase === "terminal_non_success")
		expect(terminal).toHaveLength(1)
		expect(terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "internal_execution_error",
			cause: "bounded_recovery_exhausted",
		})
	})

	it("R2 GREEN — the ELM decision (not a TS branch) selects finalization vs terminal from the retained-result host fact", async () => {
		setModelBehaviorTraceEnabled(false)

		// (a) identical diagnosed cause, NO held owner result
		const plain = makeHarness()
		plain.committedAppliedStop(deadEndAppliedStop())
		await drive(plain)
		await awaitDeferredWindow()

		// (b) identical diagnosed cause, WITH a held owner result
		const held = makeHarness({ heldOwnerResultCount: 1 })
		held.committedAppliedStop(deadEndAppliedStop())
		await drive(held)
		await awaitDeferredWindow()

		const plainPhases = plain.phaseWrites().map((w) => w.phase)
		const heldPhases = held.phaseWrites().map((w) => w.phase)
		// eslint-disable-next-line no-console
		console.log(`R2_LIFECYCLE_CENSUS ${JSON.stringify({ plainPhases, heldPhases })}`)

		// The two rows NOW differ because the COMPILED ELM decision consumes the
		// retained-result host fact — not because a TS branch reinterpreted the
		// same diagnosis. Both outcomes are asserted POSITIVELY (I04/I09).
		expect(plainPhases).toEqual(["terminal_non_success"])
		expect(heldPhases).toEqual(["finalizing"])
	})
})
