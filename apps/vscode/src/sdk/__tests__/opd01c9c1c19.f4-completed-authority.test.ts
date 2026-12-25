/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 COMPLETED-AUTHORITY
 * OBSERVATION (versioned successor witness; the C11 VCC-03I/w3b-c witness
 * bytes are PRESERVED byte-exact and are never mutated).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - SYNTHETIC_REAL / REAL_PRODUCTION_SEAM: the completion authority kernel
 *     (`completion-authority.js` Elm kernel), the `SdkSessionEventCoordinator`,
 *     the `translateSessionEvent` / `MessageTranslatorState` materialisation,
 *     the `TurnStateTracker` and the webview reducer are the REAL production
 *     objects. The stimulus is the incumbent BJCC-07-C1 representation of one
 *     `submit_and_exit` tool invocation (a synthetic stimulus, NOT a live
 *     model run). No model transport is invoked.
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 *
 * This witness observes ONLY the boundaries the F4 Completed/no-false-Completed
 * authority needs; it does NOT re-model the F6 completion-barrier bookkeeping.
 */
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
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	decisionReasons: string[]
	unconsumedTerminalJobIds: string[]
	phaseHistory: Array<{ phase: string; writer: string }>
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

/** ONE real completion SUBMISSION (the incumbent BJCC-07-C1 representation). */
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

/** The PARTIAL completion declaration: `content_start` ONLY (no content_end). */
async function submitCompletionPartial(h: Harness, toolCallId: string, summary: string): Promise<void> {
	h.metrics.COMPLETION_SUBMISSIONS += 1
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
// F4 OBSERVATION (read-only) for the Completed / no-false-Completed routes.
// ============================================================================
const F4C_PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
	error: "Error",
}
const F4C_C8_PROJECTION: Record<string, string> = {
	Idle: "Idle",
	Streaming: "Streaming",
	Resumable: "Resumable",
	Completed: "Completed",
	AwaitingFollowup: "Streaming",
	Error: "none",
}
const F4C_RELEASE_SETTLEMENT_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-resumable-straggler-preserve",
	"session-event-turn-complete-interrupted-resumable",
	"session-event-turn-complete-error",
	"session-event-turn-complete-completed",
	"session-event-turn-complete-containment-failed-resumable",
])
const F4C_ORDINARY_TERMINAL_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-awaiting-followup",
	"session-event-turn-complete-awaiting-followup-liveness",
])
function f4cIsTerminalSettlementWriter(writerId: string | null): boolean {
	if (writerId === null) return false
	return F4C_RELEASE_SETTLEMENT_WRITERS.has(writerId) || F4C_ORDINARY_TERMINAL_WRITERS.has(writerId)
}

interface F4CCommittedPublication {
	phase: string
	writerId: string | null
	seq: number
	cause: string | null
	sourceOccurrence: string | null
	settlement: boolean
}

class F4CompletedPublicationTracker {
	readonly publications: F4CCommittedPublication[] = []
	private unsubscribe: (() => void) | undefined
	attach(h: Harness): void {
		this.unsubscribe = h.tracker.subscribe(() => {
			const committed = h.tracker.get() as {
				phase: string
				pauseReason?: { cause?: string; sourceOccurrence?: string }
				seq: number
			}
			const writerId = (h.tracker as unknown as { currentWriterId?: string }).currentWriterId ?? null
			this.publications.push({
				phase: committed.phase,
				writerId,
				seq: committed.seq,
				cause: committed.pauseReason?.cause ?? null,
				sourceOccurrence: committed.pauseReason?.sourceOccurrence ?? null,
				settlement: f4cIsTerminalSettlementWriter(writerId),
			})
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	settlements(): number {
		return this.publications.filter((p) => p.settlement).length
	}
	raw(): number {
		return this.publications.length
	}
}

interface F4CSample {
	phase: string
	c8phase: string
	ownerBound: string
	ownerRun: string
	gen: string
	markerBound: string
	markerInterrupted: string
	errSeen: string
	recov: string
	committedResp: string
	cause: string
	srcOcc: string
	rawPubs: number
	eff: number
	completionCommits: number
	authRows: number
	stamp: number
}

function sampleCompleted(h: Harness, tracker: F4CompletedPublicationTracker): F4CSample {
	const committed = h.tracker.get() as {
		phase: string
		pauseReason?: { cause?: string; sourceOccurrence?: string }
		seq: number
	}
	const truthful = F4C_PHASE_BIJECTION[committed.phase] ?? committed.phase
	const coordinator = h.coordinator as unknown as {
		deferredContinuation?: { interrupted?: boolean }
		acceptedOwnerRunId?: string
		acceptedOwnerGeneration?: number
	}
	const marker = coordinator.deferredContinuation
	const pr = committed.pauseReason
	const m = measure(h)
	const authRows = h.store.filter((r) => r.isAuthoritativelyCompletedResult === true).length
	return {
		phase: truthful,
		c8phase: F4C_C8_PROJECTION[truthful] ?? truthful,
		ownerBound: String(coordinator.acceptedOwnerRunId !== undefined),
		ownerRun: coordinator.acceptedOwnerRunId === undefined ? "0" : "1",
		gen: String(coordinator.acceptedOwnerGeneration ?? 0),
		markerBound: String(marker !== undefined),
		markerInterrupted: marker === undefined ? "none" : String(marker.interrupted === true),
		errSeen: String(h.translatorState.wasErrorSeen()),
		recov: "none",
		committedResp: String(h.translatorState.wasTerminalResponseCommittedThisTurn()),
		cause: truthful === "Resumable" ? (pr?.cause ?? "unavailable") : "none",
		srcOcc: truthful === "Resumable" ? (pr?.sourceOccurrence === undefined ? "0" : "1") : "0",
		rawPubs: tracker.raw(),
		eff: tracker.settlements(),
		completionCommits: m.AUTHORITATIVE_COMPLETION_COMMITMENTS,
		authRows,
		stamp: committed.seq,
	}
}

function f4cRow(pre: F4CSample, post: F4CSample, writerTag: string): Record<string, string> {
	return {
		phase: post.phase,
		c8phase: post.c8phase,
		ownerBound: post.ownerBound,
		ownerRun: post.ownerRun,
		gen: post.gen,
		markerBound: post.markerBound,
		markerInterrupted: post.markerInterrupted,
		errSeen: post.errSeen,
		recov: post.recov,
		committedResp: post.committedResp,
		cause: post.cause,
		srcOcc: post.srcOcc,
		writerTag,
		pubsDelta: String(post.rawPubs - pre.rawPubs),
		rawPubs: String(post.rawPubs),
		effDelta: String(post.eff - pre.eff),
		effCount: String(post.eff),
		completionCommits: String(post.completionCommits),
		authRows: String(post.authRows),
		stamp: String(post.stamp),
	}
}

function committedWriterOfC(tracker: F4CompletedPublicationTracker, pre: F4CSample, post: F4CSample): string {
	if (post.rawPubs === pre.rawPubs) return "none"
	const pub = tracker.publications[tracker.publications.length - 1]
	return pub?.writerId ?? "none"
}

// ============================================================================
// TRACE C -- the COMPLETED authority probe (the incumbent probe F route).
// ============================================================================
const F4C_REPORT = "The task is complete; the queued background notification reports no new work."

async function runF4TraceC(observed: Record<string, Record<string, string>>): Promise<void> {
	const h = makeHarness({ sessionId: "sess-c19-f4-c", taskId: "task-c19-f4-c" })
	const tracker = new F4CompletedPublicationTracker()
	tracker.attach(h)
	try {
		h.control.activeNotifyJobIds.add("cmd_c19_f4_c")
		// C_00: the no-response turn with outstanding autonomous work.
		const pre0 = sampleCompleted(h, tracker)
		await endTurn(h, "Work in progress; the background notification is still outstanding.")
		const post0 = sampleCompleted(h, tracker)
		observed.C19_F4_C_00_NO_COMMITTED_RESPONSE = f4cRow(pre0, post0, committedWriterOfC(tracker, pre0, post0))

		// C_01: the REAL completion submission (content_start + content_end).
		const pre1 = sampleCompleted(h, tracker)
		await submitCompletion(h, "tc-c19-f4-c", F4C_REPORT)
		const post1 = sampleCompleted(h, tracker)
		observed.C19_F4_C_01_RESPONSE_SUBMISSION = f4cRow(pre1, post1, committedWriterOfC(tracker, pre1, post1))

		// C_02: the barrier clears and the coordinator commits `completed`.
		const pre2 = sampleCompleted(h, tracker)
		h.control.activeNotifyJobIds.delete("cmd_c19_f4_c")
		await endTurn(h, F4C_REPORT)
		await h.coordinator.notifyAgentTurnDone(h.sessionId)
		const post2 = sampleCompleted(h, tracker)
		observed.C19_F4_C_02_COMPLETED_COMMIT = f4cRow(pre2, post2, committedWriterOfC(tracker, pre2, post2))

		expect(post2.phase).toBe("Completed")
		expect(post2.completionCommits).toBe(1)
		expect(post2.authRows).toBeGreaterThanOrEqual(1)
	} finally {
		tracker.detach()
	}
}

// ============================================================================
// TRACE CP -- the INDEPENDENT incomplete / requested-only control.
// ============================================================================
async function runF4TraceCP(observed: Record<string, Record<string, string>>): Promise<void> {
	const h = makeHarness({ sessionId: "sess-c19-f4-cp", taskId: "task-c19-f4-cp" })
	const tracker = new F4CompletedPublicationTracker()
	tracker.attach(h)
	try {
		// CP_00: the partial completion declaration (`content_start` only).
		const pre0 = sampleCompleted(h, tracker)
		await submitCompletionPartial(h, "tc-c19-f4-cp", F4C_REPORT)
		const post0 = sampleCompleted(h, tracker)
		observed.C19_F4_CP_00_PARTIAL_OR_REQUESTED = f4cRow(pre0, post0, committedWriterOfC(tracker, pre0, post0))

		// CP_01: the turn resolves with NO committed terminal response.
		const pre1 = sampleCompleted(h, tracker)
		await endTurn(h, F4C_REPORT)
		const post1 = sampleCompleted(h, tracker)
		observed.C19_F4_CP_01_NO_FALSE_COMPLETED = f4cRow(pre1, post1, committedWriterOfC(tracker, pre1, post1))

		expect(post1.phase).not.toBe("Completed")
		expect(post1.completionCommits).toBe(0)
		expect(post1.authRows).toBe(0)
	} finally {
		tracker.detach()
	}
}

const F4C_ROW_IDS = [
	"C19_F4_C_00_NO_COMMITTED_RESPONSE",
	"C19_F4_C_01_RESPONSE_SUBMISSION",
	"C19_F4_C_02_COMPLETED_COMMIT",
	"C19_F4_CP_00_PARTIAL_OR_REQUESTED",
	"C19_F4_CP_01_NO_FALSE_COMPLETED",
] as const

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 F4 -- completed authority (Completed / no-false-Completed routes)", () => {
	it("emits the 5 real-seam F4 observed rows for the Completed probe and the partial/no-commit control", async () => {
		const observed: Record<string, Record<string, string>> = {}
		await runF4TraceC(observed)
		await runF4TraceCP(observed)

		const emitted = Object.keys(observed)
		expect(new Set(emitted).size).toBe(emitted.length)
		expect(emitted.sort()).toEqual([...F4C_ROW_IDS].sort())

		console.log("OPD01C9C1C19_F4_OBSERVED=" + JSON.stringify(observed))
	})
})
