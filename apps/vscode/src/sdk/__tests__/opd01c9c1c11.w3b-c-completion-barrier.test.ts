// ============================================================================
// ACT-CLINEMM-VCC-03I — COMPLETION-INTENT CONSERVATION DISCRIMINATOR (I01/I02)
//
// QUESTION (test-only causal discriminator; ZERO production semantic delta):
//
//   When a valid first `submit_and_exit` completion candidate is temporarily
//   HELD for a legitimate background continuation (BCB/ELM `pending_prompt`),
//   is that candidate CONSERVED and REVALIDATED once the continuation ends —
//   or is it lost / invalidated / made unusable so that a SECOND model-generated
//   completion submission becomes necessary?
//
// THE MATCHED PAIR:
//
//   I01  one real `submit_and_exit`, no pending prompts, no autonomous work
//        -> one authoritative commitment + one visible terminal report.
//   I02  the SAME substantive candidate, one real `submit_and_exit`, held by
//        the real BCB/ELM hold path for a genuine background notification; the
//        notification is drained and the naturally admitted continuation runs
//        and ends normally WITHOUT a second submission.
//
// WHAT IS REAL (the completion authority itself — no substitution):
//   - the REAL Elm completion-authority kernel (`completion-authority.js`),
//     whose hold/authorize directives are the decisions under test;
//   - the REAL `SdkSessionEventCoordinator.handleSessionEvent` — the message
//     producer, the C9/C10 completion capture, the deferred barrier marker,
//     `reevaluateDeferredCompletionBarrier`, the `completed` phase commit and
//     `promoteCompletionAuthorityMarker`;
//   - the REAL `translateSessionEvent` / `MessageTranslatorState` (the
//     materialization of the `submit_and_exit` candidate row);
//   - the REAL `TurnStateTracker` (the authoritative phase);
//   - the REAL webview reducer `applyMessage` (what the UI actually commits).
//
// WHAT IS CONTROLLED (reported explicitly): the notify / pending-prompt
// boundary that production reads through the coordinator's option bag — the
// SAME predicates production reads — and the precondition inputs
// (`hasRunningBackgroundJobForOwner`, unconsumed terminal observations).
// No model transport is invoked: a "submission" here is the incumbent
// BJCC-07-C1 representation of one `submit_and_exit` tool invocation.
//
// OBSERVED RESULT (VCC-03I witness, current source):
//
//   I01  1 submission -> authorize:no_hold_reasons -> phase `completed`
//        -> 1 authoritative commit -> the ORIGINAL candidate row (ts=1)
//        carries `isAuthoritativelyCompletedResult: true`.
//
//   I02  1 submission -> BCB hold (phase `resumable`, barrier marker live)
//        -> continuation turn (`pending_prompt_submitted`) -> the continuation
//        ends normally WITHOUT a second submission -> `notifyAgentTurnDone`
//        -> ELM `authorize:no_hold_reasons` -> phase `completed`
//        -> 1 authoritative commit, 0 extra submissions ...
//        ... BUT the original candidate row is NOT promoted: it carries NO
//        `isAuthoritativelyCompletedResult`. The commit happened; the accepted
//        candidate was made unavailable for authoritative publication.
//
//   I02-R (rescue arm) the same stimuli plus ONE fresh genuine
//        `submit_and_exit` in the continuation turn -> the FRESH row (ts=3) is
//        the one promoted to authoritative; the ORIGINAL row (ts=1) is not.
//
// FIRST FAILED / UNAVAILABLE TRANSITION:
//   `pending_prompt_submitted` (the legitimate continuation's turn start)
//   clears `pendingCompletionAuthorityRow` (sdk-session-event-coordinator.ts
//   L5384-5394, C9C10CDAP01 turn-scoped clearing) while the deferred barrier
//   marker — which carries NO candidate payload — survives. The later deferred
//   commit's `promoteCompletionAuthorityMarker` (L2345-2352) therefore finds
//   `published === undefined` and returns without promoting: the authorized
//   completion publishes no authoritative terminal report, and a fresh
//   submission is what produces the "Completed" presentation.
// ============================================================================

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	applyMessage,
	createReplicaState,
	type ReplicaState,
} from "../../../webview-ui/src/components/chat/chat-view/messageReducer"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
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

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
	epoch?: number
	seq?: number
}

interface Metrics {
	COMPLETION_SUBMISSIONS: number
	CONTINUATION_DISPATCHES: number
	COMPLETION_MESSAGE_PUBLICATIONS: number
	VISIBLE_TERMINAL_REPORTS: number
	AUTHORITATIVE_COMPLETION_COMMITMENTS: number
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: string
	taskId: string
	store: ClineMessage[]
	uiState: () => ReplicaState
	metrics: Metrics
	/** The incident's live notify / pending-prompt boundary (test-wire adapter). */
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	decisionReasons: string[]
	unconsumedTerminalJobIds: string[]
	/** Every `setTurnPhase` effect as production requested it (writer included). */
	phaseHistory: Array<{ phase: string; writer: string }>
	/** W3b C: every continuation REQUEST delivered through the wired callback. */
	continuationRequests: Array<{ sessionId: string; taskId: string | undefined; heldJobIds: readonly string[] }>
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true

function makeHarness(opts: { sessionId: string; taskId: string }): Harness {
	const { sessionId, taskId } = opts
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const metrics: Metrics = {
		COMPLETION_SUBMISSIONS: 0,
		CONTINUATION_DISPATCHES: 0,
		COMPLETION_MESSAGE_PUBLICATIONS: 0,
		VISIBLE_TERMINAL_REPORTS: 0,
		AUTHORITATIVE_COMPLETION_COMMITMENTS: 0,
	}
	const store: ClineMessage[] = []
	let uiState: ReplicaState = createReplicaState()
	const decisionReasons: string[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const unconsumedTerminalJobIds: string[] = []
	const phaseHistory: Array<{ phase: string; writer: string }> = []
	const continuationRequests: Array<{ sessionId: string; taskId: string | undefined; heldJobIds: readonly string[] }> = []

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
		uiState = applyMessage(uiState, m as never)
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId,
				sdkHost: {} as never,
				unsubscribe: vi.fn(),
				startResult: { sessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: {
			appendAndEmit: ((msgs: ClineMessage[]) => {
				for (const m of msgs) {
					if (isFinalizedCompletion(m)) metrics.COMPLETION_MESSAGE_PUBLICATIONS += 1
					ingest(m)
				}
			}) as never,
			emitHookMessage: ((m: ClineMessage) => {
				ingest(m)
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			const writer = String(writerId ?? "unknown-legacy-writer")
			phaseHistory.push({ phase, writer })
			const previousPhase = tracker.currentPhase
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writer as never })
			if (tracker.currentPhase !== previousPhase && tracker.currentPhase === "completed") {
				metrics.AUTHORITATIVE_COMPLETION_COMMITMENTS += 1
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => {
			const decision = getElmAuthorityCompletionDecision(sid ?? sessionId)
			decisionReasons.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			return decision
		},
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => unconsumedTerminalJobIds.length,
		getUnconsumedOwnedTerminalJobIds: () => unconsumedTerminalJobIds.slice(),
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
		// W3b C: the production continuation REQUEST adapter (mirrors the
		// SdkController enqueueCompletionContinuation -> sdkHost.send shape).
		enqueueCompletionContinuation: (input: {
			sessionId: string
			taskId: string | undefined
			heldJobIds: readonly string[]
		}) => {
			continuationRequests.push({
				sessionId: input.sessionId,
				taskId: input.taskId,
				heldJobIds: [...input.heldJobIds],
			})
			return Promise.resolve({ kind: "delivered" as const })
		},
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		sessionId,
		taskId,
		store,
		uiState: () => uiState,
		metrics,
		control,
		decisionReasons,
		unconsumedTerminalJobIds,
		phaseHistory,
		continuationRequests,
	}
}

const isCompletionShaped = (r: ClineMessage): boolean => r.say === "completion_result" || r.ask === "completion_result"

/**
 * ONE real completion SUBMISSION (the incumbent BJCC-07-C1 representation).
 * Returns the row THIS submission materialized (identity by `ts`, computed as
 * the completion-shaped row that did not exist before the call), so a second
 * submission with identical text is still individually identifiable.
 */
async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<ClineMessage | undefined> {
	h.metrics.COMPLETION_SUBMISSIONS += 1
	const before = new Set(h.store.filter(isCompletionShaped).map((r) => r.ts))
	h.translatorState.setStreamingToolContext("submit_and_exit", { summary })
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, {
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, {
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	// The candidate row as materialized by the REAL translator, captured by its
	// ORIGINAL identity (`ts`) so a later observation can be joined causally.
	// Identity is the row THIS submission created (not a text match), so an
	// identical-text second submission still has its own identity.
	const created = h.store.filter((r) => isCompletionShaped(r) && !before.has(r.ts))
	return created.length > 0 ? created[created.length - 1] : undefined
}

/** The REAL production turn-start event a drained pending prompt emits. */
const pendingPromptSubmittedEvent = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

/** The naturally admitted continuation run: text-only, no completion tool. */
async function continuationTurn(h: Harness, text: string): Promise<void> {
	h.metrics.CONTINUATION_DISPATCHES += 1
	await h.coordinator.handleSessionEvent(pendingPromptSubmittedEvent(h.sessionId))
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "content_start", contentType: "text", text: "" }))
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "content_end", contentType: "text", text }))
}

async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

function liveRows(h: Harness): ClineMessage[] {
	return h.uiState().messages as unknown as ClineMessage[]
}

function measure(h: Harness): Metrics {
	h.metrics.VISIBLE_TERMINAL_REPORTS = liveRows(h).filter(isFinalizedCompletion).length
	return h.metrics
}

function completionRows(h: Harness): Array<Record<string, unknown>> {
	return liveRows(h).map((r) => ({
		ts: r.ts,
		say: r.say,
		partial: r.partial,
		authoritative: r.isAuthoritativelyCompletedResult,
		text: (r.text ?? "").slice(0, 24),
	}))
}

/** Read-only introspection (test-wire adapter): is the deferred barrier marker live? */
function markerLive(h: Harness): boolean {
	return (h.coordinator as unknown as { deferredCompletionBarrier?: unknown }).deferredCompletionBarrier !== undefined
}

function report(name: string, payload: Record<string, unknown>): void {
	process.stdout.write(`[VCC-03I] ${name} ${JSON.stringify(payload)}\n`)
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	resetElmAuthorityForTests()
})

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 -- W3b C
//
// The DISTINCT `deferredCompletionBarrier` source object: requested / applied /
// control observation through the REAL production seam.
//
// This delta REUSES the incumbent VCC-03I harness verbatim (REAL Elm completion
// authority kernel, REAL SdkSessionEventCoordinator, REAL translator, REAL
// TurnStateTracker, REAL webview reducer) and adds only the production
// continuation-REQUEST adapter plus the observation rows.
// ============================================================================

const W3BC_REPORT = "W3b C: the task is complete; the queued background notification reports no new work."

const w3bcJson = (value: unknown): string => JSON.stringify(value)

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b C -- completion barrier requested/applied/control", () => {
	it("CONTROL -- no barrier: the production continuation trigger delivers NO request and applies NO completion", async () => {
		const h = makeHarness({ sessionId: "sess-c11-w3bc-control", taskId: "task-c11-w3bc-control" })
		const barrierBefore = markerLive(h)
		const commitsBefore = measure(h).AUTHORITATIVE_COMPLETION_COMMITMENTS
		expect(barrierBefore).toBe(false)

		const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(h.sessionId, 1, h.taskId)
		const after = measure(h)
		process.stdout.write(
			`OPD01C9C1C11_W3BC_CONTROL=${w3bcJson({
				barrierBefore,
				kind: outcome.kind,
				requests: h.continuationRequests.length,
				phase: h.tracker.currentPhase,
				commitsBefore,
				commitsAfter: after.AUTHORITATIVE_COMPLETION_COMMITMENTS,
			})}\n`,
		)
		expect(h.continuationRequests.length).toBe(0)
		expect(after.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(commitsBefore)
		expect(h.tracker.currentPhase).not.toBe("completed")
	})

	it("REQUESTED -- a held submit_and_exit deposits the barrier; the continuation is REQUESTED without applying the settlement", async () => {
		const h = makeHarness({ sessionId: "sess-c11-w3bc-requested", taskId: "task-c11-w3bc-requested" })
		h.control.activeNotifyJobIds.add("cmd_c11_w3bc_bg")
		await submitCompletion(h, "tc-c11-w3bc-a", W3BC_REPORT)
		const afterSubmit = { phase: h.tracker.currentPhase, barrier: markerLive(h) }

		// the genuine hold: the notification retires but a pending prompt is owed
		h.control.pendingPromptCount = 1
		await endTurn(h, W3BC_REPORT)
		const afterHold = { phase: h.tracker.currentPhase, barrier: markerLive(h) }

		// a host-owned terminal fact is owed (unconsumed) -> trigger eligible
		h.unconsumedTerminalJobIds.push("cmd_c11_w3bc_bg")
		const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
			h.sessionId,
			h.unconsumedTerminalJobIds.length,
			h.taskId,
		)
		const m = measure(h)
		process.stdout.write(
			`OPD01C9C1C11_W3BC_REQUESTED=${w3bcJson({
				afterSubmit,
				afterHold,
				kind: outcome.kind,
				requests: h.continuationRequests.length,
				heldJobIds: h.continuationRequests[0]?.heldJobIds ?? [],
				phaseAfter: h.tracker.currentPhase,
				commits: m.AUTHORITATIVE_COMPLETION_COMMITMENTS,
			})}\n`,
		)
		// the REQUEST path must never apply the terminal settlement itself
		expect(m.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(0)
		expect(h.tracker.currentPhase).not.toBe("completed")
	})

	it("APPLIED -- a legitimately closed barrier applies the settlement at most once", async () => {
		const h = makeHarness({ sessionId: "sess-c11-w3bc-applied", taskId: "task-c11-w3bc-applied" })
		h.control.activeNotifyJobIds.add("cmd_c11_w3bc_bg2")
		await submitCompletion(h, "tc-c11-w3bc-b", W3BC_REPORT)
		h.control.activeNotifyJobIds.delete("cmd_c11_w3bc_bg2")
		h.control.pendingPromptCount = 1
		await endTurn(h, W3BC_REPORT)
		const heldPhase = h.tracker.currentPhase
		const heldBarrier = markerLive(h)

		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: nothing further to do.")
		await endTurn(h, "Continuation: nothing further to do.")
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const m = measure(h)
		process.stdout.write(
			`OPD01C9C1C11_W3BC_APPLIED=${w3bcJson({
				heldPhase,
				heldBarrier,
				phase: h.tracker.currentPhase,
				barrier: markerLive(h),
				commits: m.AUTHORITATIVE_COMPLETION_COMMITMENTS,
				submissions: m.COMPLETION_SUBMISSIONS,
			})}\n`,
		)
		expect(m.COMPLETION_SUBMISSIONS).toBe(1)
		expect(m.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBeLessThanOrEqual(1)
		expect(h.tracker.currentPhase).toBe("completed")
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b C -- publication multiplicity and requested-only vs applied", () => {
	it("MULTIPLICITY -- the applied settlement publishes once per occurrence; a repeated same-occurrence reevaluation adds no second publication", async () => {
		const h = makeHarness({ sessionId: "sess-c11-w3bc-mult", taskId: "task-c11-w3bc-mult" })
		h.control.activeNotifyJobIds.add("cmd_c11_w3bc_mult")
		await submitCompletion(h, "tc-c11-w3bc-m", W3BC_REPORT)
		h.control.activeNotifyJobIds.delete("cmd_c11_w3bc_mult")
		h.control.pendingPromptCount = 1
		await endTurn(h, W3BC_REPORT)
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: nothing further to do.")
		await endTurn(h, "Continuation: nothing further to do.")
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const completedFirst = h.phaseHistory.filter((p) => p.phase === "completed")
		const m1 = measure(h)

		// the same-occurrence repeat through the SAME production entry point
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		const completedRepeat = h.phaseHistory.filter((p) => p.phase === "completed")
		const m2 = measure(h)

		process.stdout.write(
			`OPD01C9C1C11_W3BC_MULTIPLICITY=${w3bcJson({
				completedFirst: completedFirst.length,
				completedRepeat: completedRepeat.length,
				writers: completedFirst.map((p) => p.writer),
				commitsFirst: m1.AUTHORITATIVE_COMPLETION_COMMITMENTS,
				commitsRepeat: m2.AUTHORITATIVE_COMPLETION_COMMITMENTS,
				submissions: m2.COMPLETION_SUBMISSIONS,
			})}\n`,
		)
		// exactly ONE effective publication for the occurrence; the repeat is a no-op
		expect(completedFirst.length).toBe(1)
		expect(completedRepeat.length).toBe(1)
		expect(m2.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBeLessThanOrEqual(1)
		expect(m2.COMPLETION_SUBMISSIONS).toBe(1)
	})

	it("REQUESTED-ONLY vs APPLIED -- the continuation REQUEST carries zero completed publications; the applied settlement carries exactly one", async () => {
		// requested-only arm
		const hr = makeHarness({ sessionId: "sess-c11-w3bc-ro", taskId: "task-c11-w3bc-ro" })
		hr.control.activeNotifyJobIds.add("cmd_c11_w3bc_ro")
		await submitCompletion(hr, "tc-c11-w3bc-ro", W3BC_REPORT)
		hr.control.pendingPromptCount = 1
		await endTurn(hr, W3BC_REPORT)
		hr.unconsumedTerminalJobIds.push("cmd_c11_w3bc_ro")
		const outcome = await hr.coordinator.enqueueCompletionContinuationIfHeld(
			hr.sessionId,
			hr.unconsumedTerminalJobIds.length,
			hr.taskId,
		)
		const requestedCompleted = hr.phaseHistory.filter((p) => p.phase === "completed").length
		const requestedRequests = hr.continuationRequests.length

		// applied arm -- an INDEPENDENT harness, no request involved
		const ha = makeHarness({ sessionId: "sess-c11-w3bc-ap", taskId: "task-c11-w3bc-ap" })
		ha.control.activeNotifyJobIds.add("cmd_c11_w3bc_ap")
		await submitCompletion(ha, "tc-c11-w3bc-ap", W3BC_REPORT)
		ha.control.activeNotifyJobIds.delete("cmd_c11_w3bc_ap")
		ha.control.pendingPromptCount = 1
		await endTurn(ha, W3BC_REPORT)
		ha.control.pendingPromptCount = 0
		await continuationTurn(ha, "Continuation: nothing further to do.")
		await endTurn(ha, "Continuation: nothing further to do.")
		await ha.coordinator.notifyAgentTurnDone(ha.sessionId)
		const appliedCompleted = ha.phaseHistory.filter((p) => p.phase === "completed").length
		const appliedRequests = ha.continuationRequests.length

		process.stdout.write(
			`OPD01C9C1C11_W3BC_REQUESTED_ONLY_VS_APPLIED=${w3bcJson({
				requestedKind: outcome.kind,
				requestedRequests,
				requestedCompleted,
				appliedRequests,
				appliedCompleted,
			})}\n`,
		)
		// a REQUEST is not an applied terminal settlement
		expect(requestedRequests).toBe(1)
		expect(requestedCompleted).toBe(0)
		// the independently applied settlement publishes exactly one completed
		expect(appliedRequests).toBe(0)
		expect(appliedCompleted).toBe(1)
	})
})

// ============================================================================
// W3b B -- COMPLETED authoritative branch probe F. Probe C showed the marker is
// NOT deposited when submitCompletion already committed the response. So the
// deposit must happen on an EARLIER turn with NO committed response and
// outstanding autonomous work, and only then the completion commit.
// ============================================================================
function q5ContinuationState(h: Harness): Record<string, unknown> | undefined {
	return (h.coordinator as unknown as { deferredContinuation?: Record<string, unknown> }).deferredContinuation
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b B (completed) probe F", () => {
	it("probe F: deposit Q5 on a no-response turn, then apply the completed commit", async () => {
		const h = makeHarness({ sessionId: "sess-c11-w3bb-f", taskId: "task-c11-w3bb-f" })

		// outstanding autonomous work, NO committed response yet
		h.control.activeNotifyJobIds.add("cmd_c11_w3bb_f")
		await endTurn(h, "Work in progress; the background notification is still outstanding.")
		const afterFirstTurn = {
			phase: h.tracker.currentPhase,
			q5: q5ContinuationState(h) !== undefined,
			barrier: markerLive(h),
		}

		// now the completion candidate + its terminal
		await submitCompletion(h, "tc-c11-w3bb-f", W3BC_REPORT)
		const afterSubmit = {
			phase: h.tracker.currentPhase,
			q5: q5ContinuationState(h) !== undefined,
			barrier: markerLive(h),
		}

		h.control.activeNotifyJobIds.delete("cmd_c11_w3bb_f")
		await endTurn(h, W3BC_REPORT)
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const m = measure(h)
		const afterCommit = {
			phase: h.tracker.currentPhase,
			q5: q5ContinuationState(h) !== undefined,
			barrier: markerLive(h),
			commits: m.AUTHORITATIVE_COMPLETION_COMMITMENTS,
			submissions: m.COMPLETION_SUBMISSIONS,
			seq: h.phaseHistory.length,
		}
		process.stdout.write(`OPD01C9C1C11_W3BB_COMPLETED=${w3bcJson({ afterFirstTurn, afterSubmit, afterCommit })}\n`)
		// the real Q5 marker was deposited on a no-response turn with outstanding work
		expect(afterFirstTurn.q5).toBe(true)
		// the authoritative completed commit happened
		expect(afterCommit.phase).toBe("completed")
		expect(afterCommit.commits).toBe(1)
		expect(afterCommit.submissions).toBe(1)
		// the Q5 marker SURVIVED the completed commit (not discarded by it)
		expect(afterCommit.q5).toBe(true)
	})
})

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- F6 "completed marker SURVIVED"
// PROVENANCE row.
//
// The ACT requires the SURVIVAL to be established by its branch/provenance, not
// asserted from the phase alone: the Q5 marker must be observed PRESENT before
// the authoritative completed commit and still PRESENT after it, on the SAME
// harness, with the actual writer/commit evidence carried in the row.
// ============================================================================
interface C13SurvivalRow {
	id: string
	markerBeforeCommit: string
	markerAfterCommit: string
	phaseBeforeCommit: string
	phaseAfterCommit: string
	completedWriter: string
	commits: string
	submissions: string
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F6 -- completed marker SURVIVED provenance", () => {
	it("C13-F6-SURVIVED: the Q5 marker is PRESENT before the authoritative completed commit and still PRESENT after it (survival proven by before/after provenance, never by the phase label)", async () => {
		const h = makeHarness({ sessionId: "sess-c13-f6-surv", taskId: "task-c13-f6-surv" })
		h.control.activeNotifyJobIds.add("cmd_c13_f6_surv")
		await endTurn(h, "Work in progress; the background notification is still outstanding.")
		const markerAfterDeposit = q5ContinuationState(h) !== undefined
		expect(markerAfterDeposit).toBe(true)

		await submitCompletion(h, "tc-c13-f6-surv", W3BC_REPORT)
		h.control.activeNotifyJobIds.delete("cmd_c13_f6_surv")
		await endTurn(h, W3BC_REPORT)

		// provenance BEFORE the authoritative completed commit
		const markerBeforeCommit = q5ContinuationState(h) !== undefined
		const phaseBeforeCommit = h.tracker.currentPhase
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const m = measure(h)
		const completed = h.phaseHistory.filter((p) => p.phase === "completed")
		const row: C13SurvivalRow = {
			id: "C13_F6_COMPLETED_MARKER_SURVIVED",
			markerBeforeCommit: String(markerBeforeCommit),
			markerAfterCommit: String(q5ContinuationState(h) !== undefined),
			phaseBeforeCommit: String(phaseBeforeCommit),
			phaseAfterCommit: String(h.tracker.currentPhase),
			completedWriter: completed[completed.length - 1]?.writer ?? "<none>",
			commits: String(m.AUTHORITATIVE_COMPLETION_COMMITMENTS),
			submissions: String(m.COMPLETION_SUBMISSIONS),
		}
		process.stdout.write(`OPD01C9C1C13_F6_SURVIVED=${w3bcJson(row)}\n`)

		// the marker SURVIVED the authoritative completed commit, proven by
		// before/after provenance on the same harness
		expect(row.markerBeforeCommit).toBe("true")
		expect(row.markerAfterCommit).toBe("true")
		// the completed commit really happened, with its observed writer
		expect(row.phaseAfterCommit).toBe("completed")
		expect(row.commits).toBe("1")
		expect(row.submissions).toBe("1")
		expect(row.completedWriter).not.toBe("<none>")

		// C13 strict roster for this observer row: fail closed on missing,
		// extra or duplicate ids, and report the counts the row actually earned.
		const C13_SURVIVED_REQUIRED_ROSTER = ["C13_F6_COMPLETED_MARKER_SURVIVED"] as const
		const emittedIds = [row.id]
		const missing = C13_SURVIVED_REQUIRED_ROSTER.filter((id) => !emittedIds.includes(id))
		const extra = emittedIds.filter((id) => !(C13_SURVIVED_REQUIRED_ROSTER as readonly string[]).includes(id))
		const duplicateIds = emittedIds.filter((id, index) => emittedIds.indexOf(id) !== index)
		const survivedRoster = {
			required: C13_SURVIVED_REQUIRED_ROSTER.length,
			executed: emittedIds.length,
			compared: emittedIds.length - missing.length,
			passed:
				extra.length === 0 && duplicateIds.length === 0 && missing.length === 0 ? emittedIds.length - missing.length : 0,
			missing,
			extra,
			duplicateIds,
		}
		process.stdout.write(`OPD01C9C1C13_SURVIVED_ROSTER=${w3bcJson(survivedRoster)}\n`)

		expect(survivedRoster.missing).toEqual([])
		expect(survivedRoster.extra).toEqual([])
		expect(survivedRoster.duplicateIds).toEqual([])
		expect(survivedRoster.required).toBe(1)
		expect(survivedRoster.executed).toBe(survivedRoster.required)
		expect(survivedRoster.compared).toBe(survivedRoster.required)
		expect(survivedRoster.passed).toBe(survivedRoster.required)
	})
})

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- VCC-03I completion-barrier rows
// (C13 successor addition INSIDE the incumbent witness: the harness above is
// reused in place, never copied into another file).
//
// The completion barrier is a DIFFERENT mechanism from the Q5
// deferred-continuation release, so its rows are emitted SEPARATELY: a
// requested continuation carries ZERO applied settlements, an independently
// applied settlement carries exactly ONE, a same-occurrence repeat adds none,
// and a no-request control settles nothing at all. Every row carries the
// ACTUAL committed writer observed in the harness phase history.
// ============================================================================
interface C13BarrierRow {
	id: string
	settlements: string
	requests: string
	writer: string
	submissions: string
}

function c13BarrierRow(
	id: string,
	h: Harness,
	requests: number,
	beforeSettlements: number,
): { row: C13BarrierRow; afterSettlements: number } {
	const completed = h.phaseHistory.filter((p) => p.phase === "completed")
	const m = measure(h)
	const row: C13BarrierRow = {
		id,
		settlements: String(completed.length - beforeSettlements),
		requests: String(requests),
		writer: completed[completed.length - 1]?.writer ?? "<none>",
		submissions: String(m.COMPLETION_SUBMISSIONS),
	}
	return { row, afterSettlements: completed.length }
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 VCC-03I -- completion-barrier roster (distinct from the Q5 deferred release)", () => {
	it("C13-VCC03I: requested-only = 0 applied settlements, independently applied = 1, same-occurrence repeat adds none, no-request control = 0", async () => {
		// ---- requested-only arm: a REQUEST is not an applied settlement ----
		const hr = makeHarness({ sessionId: "sess-c13-vcc-ro", taskId: "task-c13-vcc-ro" })
		hr.control.activeNotifyJobIds.add("cmd_c13_vcc_ro")
		await submitCompletion(hr, "tc-c13-vcc-ro", W3BC_REPORT)
		hr.control.pendingPromptCount = 1
		await endTurn(hr, W3BC_REPORT)
		hr.unconsumedTerminalJobIds.push("cmd_c13_vcc_ro")
		const requestedOutcome = await hr.coordinator.enqueueCompletionContinuationIfHeld(
			hr.sessionId,
			hr.unconsumedTerminalJobIds.length,
			hr.taskId,
		)
		const requestedBefore = hr.phaseHistory.filter((p) => p.phase === "completed").length
		const requested = c13BarrierRow("C13_VCC03I_REQUESTED_ONLY", hr, hr.continuationRequests.length, requestedBefore)

		// ---- independently applied arm: no request involved ----
		const ha = makeHarness({ sessionId: "sess-c13-vcc-ap", taskId: "task-c13-vcc-ap" })
		ha.control.activeNotifyJobIds.add("cmd_c13_vcc_ap")
		await submitCompletion(ha, "tc-c13-vcc-ap", W3BC_REPORT)
		ha.control.activeNotifyJobIds.delete("cmd_c13_vcc_ap")
		ha.control.pendingPromptCount = 1
		await endTurn(ha, W3BC_REPORT)
		ha.control.pendingPromptCount = 0
		await continuationTurn(ha, "Continuation: nothing further to do.")
		await endTurn(ha, "Continuation: nothing further to do.")
		await ha.coordinator.notifyAgentTurnDone(ha.sessionId)
		const applied = c13BarrierRow("C13_VCC03I_APPLIED", ha, ha.continuationRequests.length, 0)
		const appliedAfterFirst = applied.row.settlements

		// ---- same-occurrence repeat through the SAME production entry point ----
		await ha.coordinator.notifyAgentTurnDone(ha.sessionId)
		const repeat = c13BarrierRow(
			"C13_VCC03I_SAME_OCCURRENCE_REPEAT",
			ha,
			ha.continuationRequests.length,
			applied.afterSettlements,
		)

		// ---- control: no completion request at all ----
		const hc = makeHarness({ sessionId: "sess-c13-vcc-ctl", taskId: "task-c13-vcc-ctl" })
		const control = c13BarrierRow("C13_VCC03I_NO_REQUEST_CONTROL", hc, hc.continuationRequests.length, 0)

		const C13_W3BC_REQUIRED_ROSTER = [
			"C13_VCC03I_REQUESTED_ONLY",
			"C13_VCC03I_APPLIED",
			"C13_VCC03I_SAME_OCCURRENCE_REPEAT",
			"C13_VCC03I_NO_REQUEST_CONTROL",
		] as const

		const roster = {
			C13_VCC03I_REQUESTED_ONLY: requested.row,
			C13_VCC03I_APPLIED: applied.row,
			C13_VCC03I_SAME_OCCURRENCE_REPEAT: repeat.row,
			C13_VCC03I_NO_REQUEST_CONTROL: control.row,
			requestedOutcome: requestedOutcome.kind,
		}
		process.stdout.write(`OPD01C9C1C13_W3BC_ROSTER=${w3bcJson(roster)}\n`)

		// the REQUEST carries ZERO applied settlements
		expect(requested.row.requests).toBe("1")
		expect(requested.row.settlements).toBe("0")
		expect(requested.row.writer).toBe("<none>")
		// the independently applied settlement publishes exactly ONE, and its
		// AUTHORITY is the observed writer identity registered by the shared
		// writer-derived classifier (never the phase label)
		expect(applied.row.requests).toBe("0")
		expect(appliedAfterFirst).toBe("1")
		expect(applied.row.writer).toBe("session-event-turn-complete-completed")
		// the same-occurrence repeat adds NOTHING further
		expect(repeat.row.settlements).toBe("0")
		expect(repeat.row.writer).toBe(applied.row.writer)
		// the no-request control settles nothing
		expect(control.row.requests).toBe("0")
		expect(control.row.settlements).toBe("0")
		expect(control.row.writer).toBe("<none>")
	})
})
