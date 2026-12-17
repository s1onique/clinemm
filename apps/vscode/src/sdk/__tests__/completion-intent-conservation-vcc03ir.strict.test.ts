// ============================================================================
// ACT-CLINEMM-VCC-03I-R — COMPLETION-INTENT CONSERVATION, STRICT ORACLE
//
// BOUNDED CAUSAL REPAIR of the VCC-03I D1 defect:
//
//   A valid `submit_and_exit` completion candidate held by the incumbent BCB
//   hold ("pending prompt" outstanding) must remain AVAILABLE for the
//   AUTHORIZED deferred publication when its identity and validity survive the
//   legitimate continuation turn. The continuation must not need a new
//   model-generated completion to restore the missing promotion target.
//
// REAL seams (no substitution): the Elm completion-authority kernel
// (`completion-authority.js`), `SdkSessionEventCoordinator.handleSessionEvent`,
// `MessageTranslatorState` / `translateSessionEvent` (materializes the
// `completion_result` candidate row), `TurnStateTracker`, and the webview
// `applyMessage` reducer.
//
// CONTROLLED (reported): the notify / pending-prompt boundary that production
// reads through the coordinator's own option bag, and the precondition inputs
// (`hasRunningBackgroundJobForOwner`, unconsumed terminal observations). No
// provider request is issued — a "submission" is the incumbent BJCC-07-C1
// representation of ONE `submit_and_exit` tool invocation.
//
// ORACLE BOUNDARY (reported honestly): `AUTHORITATIVE_COMPLETION_COMMITMENTS`
// is the count of completed-phase TRANSITIONS (the phase-transition proxy).
// No independently observable authoritative commit receipt/event is produced
// by this fixture; authoritative promotion is additionally asserted through
// the EXACT emitted promotion message and the exact authoritative row identity.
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
	supersededCompletionReport?: boolean
}

interface Metrics {
	COMPLETION_SUBMISSIONS: number
	CONTINUATION_DISPATCHES: number
	COMPLETION_MESSAGE_PUBLICATIONS: number
	VISIBLE_TERMINAL_REPORTS: number
	/** Phase-transition PROXY for the authoritative commit (see header). */
	AUTHORITATIVE_COMPLETION_COMMITMENTS: number
	/** Exact authoritative-marker emission cardinality (publication channel). */
	AUTHORITATIVE_MARKER_EMISSIONS: number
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
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	decisionReasons: string[]
	unconsumedTerminalJobIds: string[]
	phaseHistory: Array<{ phase: string; writer: string }>
	/** Every message the coordinator published on any channel, in order. */
	emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }>
	/** Writable authority inputs the production predicates read. */
	inputs: { runningBackgroundJobForOwner: boolean; taskId: string }
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isCompletionShaped = (r: ClineMessage): boolean => r.say === "completion_result" || r.ask === "completion_result"
const isAuthoritativeCompletion = (r: ClineMessage): boolean =>
	r.isAuthoritativelyCompletedResult === true && isCompletionShaped(r)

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
		AUTHORITATIVE_MARKER_EMISSIONS: 0,
	}
	const store: ClineMessage[] = []
	let uiState: ReplicaState = createReplicaState()
	const decisionReasons: string[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const unconsumedTerminalJobIds: string[] = []
	const phaseHistory: Array<{ phase: string; writer: string }> = []
	const emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }> = []
	const inputs = { runningBackgroundJobForOwner: false, taskId }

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
					emissions.push({ channel: "publish", row: m })
					ingest(m)
				}
			}) as never,
			emitHookMessage: ((m: ClineMessage) => {
				if (m.isAuthoritativelyCompletedResult === true) metrics.AUTHORITATIVE_MARKER_EMISSIONS += 1
				emissions.push({ channel: "hook", row: m })
				ingest(m)
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: inputs.taskId }) as never,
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
		hasRunningBackgroundJobForOwner: () => inputs.runningBackgroundJobForOwner,
		getUnconsumedOwnedTerminalResultCount: () => unconsumedTerminalJobIds.length,
		getUnconsumedOwnedTerminalJobIds: () => unconsumedTerminalJobIds.slice(),
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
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
		emissions,
		inputs,
	}
}

/** ONE represented `submit_and_exit` submission; returns the row it materialized. */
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
	const created = h.store.filter((r) => isCompletionShaped(r) && !before.has(r.ts))
	return created.length > 0 ? created[created.length - 1] : undefined
}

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

function liveRow(h: Harness, ts: number | undefined): ClineMessage | undefined {
	return liveRows(h).find((r) => r.ts === ts)
}

/** Read-only introspection: is the deferred barrier marker live? */
function markerLive(h: Harness): boolean {
	return (h.coordinator as unknown as { deferredCompletionBarrier?: unknown }).deferredCompletionBarrier !== undefined
}

/** Read-only introspection: the retained promotion target identity, if any. */
function pendingTargetTs(h: Harness): number | undefined {
	return (h.coordinator as unknown as { pendingCompletionAuthorityRow?: { ts?: number } }).pendingCompletionAuthorityRow?.ts
}

function authoritativeRows(h: Harness): ClineMessage[] {
	return liveRows(h).filter(isAuthoritativeCompletion)
}

function measure(h: Harness): Metrics {
	h.metrics.VISIBLE_TERMINAL_REPORTS = liveRows(h).filter(isFinalizedCompletion).length
	return h.metrics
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

const REPORT =
	"Report (VCC-03I-R): the task is complete; the queued background notification reports no new work and changes no prerequisite of this report."
const NOTIFY_JOB_ID = "cmd_vcc03ir_bg_notify"

describe("VCC-03I-R — completion-intent conservation (strict oracle)", () => {
	it("R01 — immediate valid completion: original identity, full payload, singular effects, no residual ownership", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r01", taskId: "task-vcc03ir-r01" })

		const candidate = await submitCompletion(h, "tc-vcc03ir-r01-a", REPORT)
		const candidateIdentity = candidate?.ts
		expect(candidateIdentity).toBeDefined()
		expect(candidate?.say).toBe("completion_result")
		expect(candidate?.partial).toBe(false)

		await endTurn(h, REPORT)

		const m = measure(h)
		const authoritative = authoritativeRows(h)

		expect(m.COMPLETION_SUBMISSIONS).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(m.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(1)
		expect(authoritative.map((r) => r.ts)).toEqual([candidateIdentity])
		expect(authoritative[0]?.text).toBe(REPORT)
		expect(authoritative[0]?.isAuthoritativelyCompletedResult).toBe(true)
		expect(m.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
		// no residual deferred ownership or promotion target after the commit
		expect(markerLive(h)).toBe(false)
		expect(pendingTargetTs(h)).toBeUndefined()
	})

	it("R02 — held completion + legitimate notification continuation (no new submission): the ORIGINAL candidate is promoted authoritatively", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r02", taskId: "task-vcc03ir-r02" })

		// The genuine background notification is outstanding (unobserved) at the
		// first submission: the notify marker is still active.
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)

		// --- the ONE represented submit_and_exit ------------------------------
		const candidate = await submitCompletion(h, "tc-vcc03ir-r02-a", REPORT)
		const candidateIdentity = candidate?.ts
		expect(candidateIdentity).toBeDefined()
		expect(candidate?.say).toBe("completion_result")
		expect(candidate?.partial).toBe(false)
		// the candidate exists BEFORE the hold, with its full payload
		expect(liveRow(h, candidateIdentity)?.text).toBe(REPORT)

		// --- the hold: the pending prompt is admitted before the turn completes
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)

		// the GENUINE hold occurred: resumable, expected writer, deferred marker live
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseHistory.some((p) => p.phase === "resumable" && p.writer === "session-event-bcb-hold-resumable")).toBe(true)
		expect(markerLive(h)).toBe(true)
		// the held candidate is still in the live transcript, unpromoted
		expect(liveRow(h, candidateIdentity)?.text).toBe(REPORT)
		expect(liveRow(h, candidateIdentity)?.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(authoritativeRows(h)).toEqual([])

		// --- the notification is drained and the continuation runs naturally --
		// The continuation processes the notification and ends normally WITHOUT
		// submitting another completion.
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: the background notification reported no new work; nothing further to do.")
		await endTurn(h, "Continuation: the background notification reported no new work; nothing further to do.")
		// no second submission, no premature promotion while the barrier is live
		expect(h.metrics.COMPLETION_SUBMISSIONS).toBe(1)
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// --- the incumbent completion re-evaluation: the PRODUCTION entry point
		//     the SdkController calls after `runTurn` resolves.
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const m = measure(h)
		const authoritative = authoritativeRows(h)

		// PRE-PROMOTION prerequisites (all must pass for the RED to be honest)
		expect(m.COMPLETION_SUBMISSIONS).toBe(1)
		expect(h.metrics.CONTINUATION_DISPATCHES).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(h.decisionReasons).toContain("authorize:no_hold_reasons")
		expect(m.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(1) // phase-transition PROXY
		expect(markerLive(h)).toBe(false)

		// THE STRICT INVARIANT: the ORIGINAL candidate is the single authoritative row
		const original = liveRow(h, candidateIdentity)
		expect(original?.text).toBe(REPORT)
		expect(original?.isAuthoritativelyCompletedResult).toBe(true)
		expect(m.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
		expect(authoritative.map((r) => r.ts)).toEqual([candidateIdentity])
		// no residual deferred ownership after the authorized commit
		expect(pendingTargetTs(h)).toBeUndefined()
	})

	it("R03 — repeated non-invalidating continuations and repeated withheld decisions retain the SAME candidate until final authorization", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r03", taskId: "task-vcc03ir-r03" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const candidate = await submitCompletion(h, "tc-vcc03ir-r03-a", REPORT)
		const candidateIdentity = candidate?.ts
		expect(candidateIdentity).toBeDefined()

		// the hold: BCB (pending prompt outstanding)
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		expect(markerLive(h)).toBe(true)

		// continuation #1 ends normally, no submission, no promotion
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation 1: notification drained, no new work.")
		await endTurn(h, "Continuation 1: notification drained, no new work.")
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// withheld re-evaluation #1: another prompt is still queued
		h.control.pendingPromptCount = 1
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h)).toEqual([])
		expect(h.tracker.currentPhase).not.toBe("completed")
		expect(markerLive(h)).toBe(true)

		// continuation #2 ends normally; still no promotion
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation 2: second notification drained.")
		await endTurn(h, "Continuation 2: second notification drained.")
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// withheld re-evaluation #2
		h.control.pendingPromptCount = 1
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// continuation #3 drains and ends normally; still no promotion
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation 3: drained; nothing further to do.")
		await endTurn(h, "Continuation 3: drained; nothing further to do.")
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		expect(h.metrics.COMPLETION_SUBMISSIONS).toBe(1)
		expect(h.metrics.CONTINUATION_DISPATCHES).toBe(3)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(markerLive(h)).toBe(false)
		const authoritative = authoritativeRows(h)
		expect(authoritative.map((r) => r.ts)).toEqual([candidateIdentity])
		expect(authoritative[0]?.text).toBe(REPORT)
		expect(measure(h).AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
	})

	it("R04 — genuine new work producing a fresh candidate supersedes the held one: the original is never promoted merely because blockers clear", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r04", taskId: "task-vcc03ir-r04" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const original = await submitCompletion(h, "tc-vcc03ir-r04-a", REPORT)
		const originalIdentity = original?.ts
		expect(originalIdentity).toBeDefined()

		// hold: the held candidate is owned by the live barrier
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		expect(markerLive(h)).toBe(true)

		// GENUINE NEW WORK: the continuation produces a FRESH completion candidate
		// with DIFFERENT substantive content while the barrier still holds.
		const FRESH_REPORT =
			"Report (VCC-03I-R, superseding): the queued work produced new evidence; this is the current report of the task."
		h.control.pendingPromptCount = 0
		await h.coordinator.handleSessionEvent(pendingPromptSubmittedEvent(h.sessionId))
		await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "content_start", contentType: "text", text: "" }))
		const fresh = await submitCompletion(h, "tc-vcc03ir-r04-b", FRESH_REPORT)
		const freshIdentity = fresh?.ts
		expect(freshIdentity).toBeDefined()
		expect(freshIdentity).not.toBe(originalIdentity)
		h.control.pendingPromptCount = 1
		await h.coordinator.handleSessionEvent(
			agentEvent(h.sessionId, { type: "content_end", contentType: "text", text: FRESH_REPORT }),
		)
		await endTurn(h, FRESH_REPORT)
		expect(markerLive(h)).toBe(true)
		expect(authoritativeRows(h)).toEqual([])

		// blockers clear -> the barrier releases -> the AUTHORIZED commit promotes
		// ONLY the fresh candidate; the original held candidate was superseded.
		h.control.pendingPromptCount = 0
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const authoritative = authoritativeRows(h)
		expect(authoritative.map((r) => r.ts)).toEqual([freshIdentity])
		expect(authoritative[0]?.text).toBe(FRESH_REPORT)
		const originalRow = liveRow(h, originalIdentity)
		expect(originalRow?.text).toBe(REPORT) // substantive text preserved verbatim
		expect(originalRow?.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(originalRow?.supersededCompletionReport).toBe(true)
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
	})

	it("R05 — real held-authority decisions (active run / unconsumed terminal result / pending prompt) withhold commit and promotion; the retained candidate is promoted once cleared", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r05", taskId: "task-vcc03ir-r05" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const candidate = await submitCompletion(h, "tc-vcc03ir-r05-a", REPORT)
		const candidateIdentity = candidate?.ts
		expect(candidateIdentity).toBeDefined()

		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		expect(markerLive(h)).toBe(true)
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")

		// (a) an ACTIVE owner run is a genuine blocker
		h.inputs.runningBackgroundJobForOwner = true
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h)).toEqual([])
		expect(h.tracker.currentPhase).not.toBe("completed")
		expect(markerLive(h)).toBe(true)

		// (b) an UNCONSUMED owned terminal result is a genuine blocker
		h.inputs.runningBackgroundJobForOwner = false
		h.unconsumedTerminalJobIds.push("cmd_vcc03ir_terminal")
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// (c) a pending prompt is a genuine blocker
		h.unconsumedTerminalJobIds.length = 0
		h.control.pendingPromptCount = 1
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h)).toEqual([])
		expect(markerLive(h)).toBe(true)

		// all blockers cleared -> the SAME retained candidate is promoted once
		h.control.pendingPromptCount = 0
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h).map((r) => r.ts)).toEqual([candidateIdentity])
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
		expect(markerLive(h)).toBe(false)
	})

	it("R06 — owner / task / epoch change retires the held candidate: a foreign reevaluation cannot promote it", async () => {
		const heldSetup = async (sessionId: string, taskId: string) => {
			const h = makeHarness({ sessionId, taskId })
			h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
			const candidate = await submitCompletion(h, `tc-${taskId}-a`, REPORT)
			const candidateIdentity = candidate?.ts
			expect(candidateIdentity).toBeDefined()
			h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
			h.control.pendingPromptCount = 1
			await endTurn(h, REPORT)
			expect(markerLive(h)).toBe(true)
			h.control.pendingPromptCount = 0
			await continuationTurn(h, "Continuation: notification drained.")
			await endTurn(h, "Continuation: notification drained.")
			return { h, candidateIdentity }
		}

		// (a) EPOCH fence advances (new task boundary / render): the marker is foreign
		const epochCase = await heldSetup("sess-vcc03ir-r06a", "task-vcc03ir-r06a")
		epochCase.h.translatorState.getMinter().bumpEpoch()
		await epochCase.h.coordinator.notifyAgentTurnDone(epochCase.h.sessionId)
		expect(authoritativeRows(epochCase.h)).toEqual([])
		expect(markerLive(epochCase.h)).toBe(false)
		expect(epochCase.h.tracker.currentPhase).not.toBe("completed")
		const epochRow = liveRow(epochCase.h, epochCase.candidateIdentity)
		expect(epochRow?.text).toBe(REPORT) // the row keeps its text; it is not promoted
		expect(epochRow?.isAuthoritativelyCompletedResult).toBeUndefined()
		// the candidate was RETIRED with the marker: no later reevaluation resurrects it
		await epochCase.h.coordinator.notifyAgentTurnDone(epochCase.h.sessionId)
		expect(authoritativeRows(epochCase.h)).toEqual([])
		expect(epochCase.h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(0)

		// (b) TASK identity changes: the barrier no longer belongs to this owner
		const taskCase = await heldSetup("sess-vcc03ir-r06b", "task-vcc03ir-r06b")
		taskCase.h.inputs.taskId = "task-vcc03ir-r06b-other"
		await taskCase.h.coordinator.notifyAgentTurnDone(taskCase.h.sessionId)
		expect(authoritativeRows(taskCase.h)).toEqual([])
		expect(markerLive(taskCase.h)).toBe(false)
		expect(taskCase.h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(0)
	})

	it("R07 — a fresh submission in the continuation wins under the incumbent supersession policy: at most ONE authoritative row", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r07", taskId: "task-vcc03ir-r07" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const original = await submitCompletion(h, "tc-vcc03ir-r07-a", REPORT)
		const originalIdentity = original?.ts
		expect(originalIdentity).toBeDefined()
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		expect(markerLive(h)).toBe(true)

		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: the background notification reported no new work; nothing further to do.")

		// THE RESCUE ARM: a fresh genuine submission with IDENTICAL text (new
		// identity). Supersession is by IDENTITY, never by text equivalence.
		const fresh = await submitCompletion(h, "tc-vcc03ir-r07-b", REPORT)
		const freshIdentity = fresh?.ts
		expect(freshIdentity).toBeDefined()
		expect(freshIdentity).not.toBe(originalIdentity)
		await endTurn(h, REPORT)
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		const authoritative = authoritativeRows(h)
		expect(authoritative.map((r) => r.ts)).toEqual([freshIdentity])
		expect(authoritative[0]?.text).toBe(REPORT)
		const originalRow = liveRow(h, originalIdentity)
		expect(originalRow?.text).toBe(REPORT)
		expect(originalRow?.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(originalRow?.supersededCompletionReport).toBe(true)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
		expect(h.metrics.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(1)
	})

	it("R08 — duplicate reevaluation after the authorized commit: identical effect and authoritative identity, no duplicate publication", async () => {
		const h = makeHarness({ sessionId: "sess-vcc03ir-r08", taskId: "task-vcc03ir-r08" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const candidate = await submitCompletion(h, "tc-vcc03ir-r08-a", REPORT)
		const candidateIdentity = candidate?.ts
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		expect(authoritativeRows(h).map((r) => r.ts)).toEqual([candidateIdentity])
		const emissionsAfterCommit = h.metrics.AUTHORITATIVE_MARKER_EMISSIONS
		expect(emissionsAfterCommit).toBe(1)

		// duplicate re-evaluation of the SAME authorisation: the barrier is gone
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		expect(authoritativeRows(h).map((r) => r.ts)).toEqual([candidateIdentity])
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(emissionsAfterCommit)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(h.metrics.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(1)
		expect(markerLive(h)).toBe(false)

		// a LATE turn-complete event after the commit does not duplicate the effect
		await endTurn(h, REPORT)
		expect(authoritativeRows(h).map((r) => r.ts)).toEqual([candidateIdentity])
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(emissionsAfterCommit)
	})

	it("R09 — successful commit retires pending ownership; a legitimate candidate-less completion is unaffected", async () => {
		// (a) candidate-less completion: the agent stops without a completion tool
		const bare = makeHarness({ sessionId: "sess-vcc03ir-r09a", taskId: "task-vcc03ir-r09a" })
		await bare.coordinator.handleSessionEvent(pendingPromptSubmittedEvent(bare.sessionId))
		await bare.coordinator.handleSessionEvent(
			agentEvent(bare.sessionId, { type: "content_start", contentType: "text", text: "" }),
		)
		await bare.coordinator.handleSessionEvent(
			agentEvent(bare.sessionId, { type: "content_end", contentType: "text", text: "Nothing to submit." }),
		)
		await endTurn(bare, "Nothing to submit.")
		await bare.coordinator.notifyAgentTurnDone(bare.sessionId)
		expect(authoritativeRows(bare)).toEqual([])
		expect(markerLive(bare)).toBe(false)
		expect(bare.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(0)
		expect(bare.tracker.currentPhase).not.toBe("completed")

		// (b) an authorized deferred commit RETIRES the held ownership entirely
		const h = makeHarness({ sessionId: "sess-vcc03ir-r09b", taskId: "task-vcc03ir-r09b" })
		h.control.activeNotifyJobIds.add(NOTIFY_JOB_ID)
		const candidate = await submitCompletion(h, "tc-vcc03ir-r09b-a", REPORT)
		h.control.activeNotifyJobIds.delete(NOTIFY_JOB_ID)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT)
		h.control.pendingPromptCount = 0
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")
		await h.coordinator.notifyAgentTurnDone(h.sessionId)

		expect(authoritativeRows(h).map((r) => r.ts)).toEqual([candidate?.ts])
		expect(markerLive(h)).toBe(false)
		expect(pendingTargetTs(h)).toBeUndefined()
		expect(h.metrics.AUTHORITATIVE_MARKER_EMISSIONS).toBe(1)
	})
})
