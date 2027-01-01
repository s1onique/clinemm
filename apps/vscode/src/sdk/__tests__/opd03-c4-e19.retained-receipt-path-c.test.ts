/**
 * ACT-CLINEMM-OPD-03-C4 — E19: SECOND INCIDENT ANALOGUE — a GENUINE RETAINED
 * OWNER RECEIPT with DEFERRED FINALIZATION and NO MATCHING APPLIED TERMINAL at
 * the real host boundary.
 *
 * REQUIRED OUTCOME: "C1 enqueue-only result is insufficient; residual RED
 * premature terminal or actual fault fallback; GREEN nonterminal finalization
 * before actual owner-bound Path C consumption, terminal only after lawful
 * release/fence, no false pause/Resume, no false success, exact residual
 * preserved."
 *
 * WHAT IS REAL (the authority under test is NOT replaced):
 *   - `BackgroundNotifyCoordinator` — the real owner-scoped obligation and
 *     receipt store. The obligation and the terminal lifecycle fact are
 *     ingested through the PRODUCTION APIs
 *     (`recordNonNotifyTerminalObservation` + `recordTerminalReceiptFromLifecycle`),
 *     so the held-result host facts the coordinator reads are the REAL
 *     production accounting (`unconsumedTerminalCountForOwner` /
 *     `unconsumedOwnedTerminalJobIdsForOwner`) — never a hand-written counter
 *     or a harness-local held array. An enqueue-only result would not create
 *     this accounting.
 *   - The real Path C consumption (`consumeTerminalReceipt`) is the LAWFUL
 *     RELEASE: only it clears the obligation, and it is owner-fenced
 *     (a foreign owner gets `owner_mismatch` and the obligation is unchanged).
 *   - `SdkSessionEventCoordinator` with the real translator and the real
 *     `TurnStateTracker` phase writer, and the compiled Elm lifecycle kernel
 *     through the production provider.
 *
 * WHAT IS SCRIPTED (enumerated substitutions — none is the authority under
 * test): no model transport; the continuation sink records and returns
 * `delivered`; and `readOwnedOperationalAppliedStop` returns `undefined` ON
 * PURPOSE — E19's premise is that NO matching applied terminal is established
 * at the host boundary.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (real receipt accounting).
 */

import { describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c4-e19"
const TASK_ID = "task-opd03-c4-e19"
const OCCURRENCE = "run-opd03-c4-e19-accepted-owner"
const OWNED_JOB_ID = "cmd_e19_owned_retained"
const FOREIGN_SESSION = "session-opd03-c4-e19-foreign-owner"

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

function makeHarness(mode: "owned" | "foreign") {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const continuation = vi.fn(async () => ({ kind: "delivered" as const }))

	/** The REAL owner-scoped obligation + receipt store. */
	const ownerSession = mode === "owned" ? SESSION_ID : FOREIGN_SESSION
	const jobId = mode === "owned" ? OWNED_JOB_ID : "cmd_e19_foreign_retained"
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
	})
	// PRODUCTION APIs only — an enqueue-only result would create none of this.
	const observation = notify.recordNonNotifyTerminalObservation({
		jobId,
		sessionId: ownerSession,
		taskId: TASK_ID,
	})
	const receipt = recordTerminalReceiptFromLifecycle(notify, {
		event: "command_job_terminal_committed",
		jobId,
		ownerSessionId: ownerSession,
		ownerTaskId: TASK_ID,
		jobState: "exited",
		exitCode: 0,
	})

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
			phaseWrites.push(terminalOutcome !== undefined ? { phase, terminalOutcome } : { phase })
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
		// The REAL production owner-scoped accounting — not a counter stub.
		getUnconsumedOwnedTerminalResultCount: (sessionId: string) => notify.unconsumedTerminalCountForOwner(sessionId, TASK_ID),
		getUnconsumedOwnedTerminalJobIds: (sessionId: string, taskId: string | undefined) =>
			notify.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId ?? TASK_ID),
		enqueueCompletionContinuation: continuation as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// E19 PREMISE: NO matching applied terminal at the real host boundary.
		// ACT-CLINEMM-OPD-03-C6 — BC: the test-only delayed-observation supplier
		// is REMOVED from production, so this premise is now carried by the REAL
		// carrier alone: the terminal event itself carries no applied-stop fact.
	} as never)

	return {
		coordinator,
		notify,
		jobId,
		observation,
		receipt,
		phaseWrites: () => [...phaseWrites],
		continuationDispatches: () => continuation.mock.calls.length,
	}
}

async function deliver(h: ReturnType<typeof makeHarness>, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

async function driveIncident(h: ReturnType<typeof makeHarness>): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e19-1",
		input: { summary: "partial delivery" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e19-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
	await new Promise((resolve) => setTimeout(resolve, 80))
}

describe("ACT-CLINEMM-OPD-03-C4 / E19 — retained owner receipt, ordered finalization, Path C release", () => {
	it("E19 — finalizes nonterminal while the REAL receipt is retained; terminal only after the owner-bound Path C consumption", async () => {
		setModelBehaviorTraceEnabled(false)
		const owned = makeHarness("owned")

		// 0. The retained obligation is a REAL production fact, not an enqueue.
		expect(owned.observation).toEqual({ kind: "recorded" })
		expect(owned.receipt).toMatchObject({ kind: "recorded" })
		expect(owned.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(owned.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain(OWNED_JOB_ID)

		// 1. Incident: no matching applied terminal at the host boundary, but a
		// genuine OWNED retained result + an authorized continuation.
		await driveIncident(owned)

		// 2. NONTERMINAL finalization only, and the retained result is NOT
		// consumed, abandoned or rerun.
		const firstPass = owned.phaseWrites()
		expect(firstPass.some((w) => w.phase === "finalizing")).toBe(true)
		expect(firstPass.filter((w) => w.terminalOutcome !== undefined)).toHaveLength(0)
		expect(firstPass.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(owned.continuationDispatches()).toBe(1)
		expect(owned.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// 3. A FOREIGN owner cannot drain this receipt (owner fencing).
		const foreignAttempt = owned.notify.consumeTerminalReceipt({
			jobId: OWNED_JOB_ID,
			sessionId: FOREIGN_SESSION,
			taskId: TASK_ID,
		})
		expect(foreignAttempt.kind).toBe("owner_mismatch")
		expect(owned.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// 4. The REAL lawful release: owner-bound Path C consumption.
		const consumed = owned.notify.consumeTerminalReceipt({
			jobId: OWNED_JOB_ID,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(consumed.kind).toBe("resolved")
		expect(owned.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(owned.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toHaveLength(0)

		// 5. Terminal only AFTER the lawful release.
		await deliver(owned, { type: "done", reason: "aborted", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 80))
		const afterRelease = owned.phaseWrites()
		const terminal = afterRelease.filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBeGreaterThanOrEqual(1)
		expect(terminal[0]?.terminalOutcome?.kind).toBe("terminal_non_success")
		expect(afterRelease.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(afterRelease.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(owned.continuationDispatches()).toBe(1)

		// 6. A FOREIGN owner's retained receipt is never this occurrence's
		// authority: no finalization, no dispatch, no consumption.
		const foreign = makeHarness("foreign")
		await driveIncident(foreign)
		// eslint-disable-next-line no-console
		console.log(
			`E19_CENSUS ${JSON.stringify({
				ownedFirstPass: firstPass,
				ownedAfterRelease: afterRelease,
				ownedDispatches: owned.continuationDispatches(),
				foreignWrites: foreign.phaseWrites(),
				foreignDispatches: foreign.continuationDispatches(),
				foreignRetained: foreign.notify.unconsumedTerminalCountForOwner(FOREIGN_SESSION, TASK_ID),
			})}`,
		)
		expect(foreign.phaseWrites().some((w) => w.phase === "finalizing")).toBe(false)
		expect(foreign.continuationDispatches()).toBe(0)
		expect(foreign.notify.unconsumedTerminalCountForOwner(FOREIGN_SESSION, TASK_ID)).toBe(1)
		expect(foreign.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})
})
