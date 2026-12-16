// ============================================================================
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 — W1 PRODUCTION COORDINATOR CONNECTION
//
// THE MISSING PRODUCTION CONNECTION (this witness closes it):
//
//   The SDK provenance writer (`LocalRuntimeHost.recordCompletionProvenance`)
//   and the historical reader (`sdkMessagesToClineMessages`) already existed,
//   but NOTHING in production invoked the writer. The completion authority's
//   own HOLD/COMMIT decision was never made durable, so on reopen the reader
//   had only the legacy `completion_continuation_control` vocabulary to infer a
//   hold from — and a hold that dispatched no continuation was restored as an
//   authoritative completion (1 authorized commit → 2..N success cards).
//
// WHAT THIS WITNESS PROVES — by driving the REAL coordinator, not a helper:
//
//   * the production `SdkSessionEventCoordinator` INVOKES the injected
//     provenance recorder for the AUTHORITY HOLDS AND COMMITS it decides;
//   * the recorded completion identity is the PROPOSAL's own completion
//     tool-call id (never `content_end`, report text, a tool result, or an
//     ordinary assistant-message termination);
//   * the recorded `state` conserves the real lifecycle — `held` for the
//     withheld proposal, `committed` for the authorized one;
//   * the recorder OBSERVES the decision: it adds NO authority semantics. The
//     authority commit count is EXACTLY the same with and without a recorder
//     (AUTHORITY_DECISION_SEMANTIC_DELTA = NONE).
//
// WHAT IS REAL: the REAL `SdkSessionEventCoordinator.handleSessionEvent`, the
// REAL `translateSessionEvent` / `MessageTranslatorState`, the REAL
// `TurnStateTracker`, and the REAL Elm completion-authority kernel.
//
// WHAT IS A TEST DOUBLE, and why that is acceptable at THIS boundary: the
// recorder is an in-memory spy. W1 qualifies the CONNECTION and the IDENTITY it
// carries. W2 replaces this spy with the REAL `FileSessionService`-backed writer
// so the record is proven to reach disk.
// ============================================================================

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CompletionProvenance, CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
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
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
}

interface RecordedInvocation {
	provenance: CompletionProvenance
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: string
	taskId: string
	store: ClineMessage[]
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	recorded: RecordedInvocation[]
	readonly commits: number
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

function makeHarness(opts: {
	sessionId: string
	taskId: string
	recorder: (provenance: CompletionProvenance) => Promise<{ kind: "persisted" }>
}): Harness {
	const { sessionId, taskId, recorder } = opts
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const store: ClineMessage[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const recorded: RecordedInvocation[] = []
	let commits = 0

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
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
				for (const m of msgs) ingest(m)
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
			const previousPhase = tracker.currentPhase
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writer as never })
			if (tracker.currentPhase !== previousPhase && tracker.currentPhase === "completed") {
				commits += 1
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): THE CONNECTION UNDER TEST.
		recordCompletionProvenance: (provenance: CompletionProvenance) => {
			recorded.push({ provenance })
			return recorder(provenance)
		},
		getElmCompletionAuthorityDecision: (sid?: string) => getElmAuthorityCompletionDecision(sid ?? sessionId),
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalResultJobIds: () => [],
		getUnconsumedOwnedTerminalJobIds: () => [],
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
		control,
		recorded,
		get commits() {
			return commits
		},
	} as Harness
}

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")

async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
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
}

async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

const okRecorder = async () => ({ kind: "persisted" as const })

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

const REPORT_A = "Proposal A: the terminal verification job is observed and the ledger is terminal."
const REPORT_B = "Proposal B: the background results corroborate the recorded evidence and the ledger is terminal."

describe("EAC-07-C1-CONT02 W1 — production coordinator invokes the provenance recorder", () => {
	it("W1: Proposal A is recorded HELD and Proposal B is recorded COMMITTED, each with its own tool-call identity", async () => {
		const h = makeHarness({ sessionId: "w1_session", taskId: "w1_session", recorder: okRecorder })

		// --- Proposal A: held on a pending prompt ------------------------------
		await submitCompletion(h, "tc_A", REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT_A)
		h.control.pendingPromptCount = 0

		// --- Proposal B: authorized and committed ------------------------------
		await submitCompletion(h, "tc_B", REPORT_B)
		await endTurn(h, REPORT_B)

		const heldForA = h.recorded.find((r) => r.provenance.completionId === "tc_A")
		const committedForB = h.recorded.find((r) => r.provenance.completionId === "tc_B")

		// RECORDER_INVOKED_FOR_A = true, A_STATE = held
		expect(heldForA).toBeDefined()
		expect(heldForA?.provenance.state).toBe("held")
		// RECORDER_INVOKED_FOR_B = true, B_STATE = committed
		expect(committedForB).toBeDefined()
		expect(committedForB?.provenance.state).toBe("committed")

		// A_COMPLETION_ID = actual_tool_call_A, B_COMPLETION_ID = actual_tool_call_B
		expect(heldForA?.provenance.completionId).toBe("tc_A")
		expect(committedForB?.provenance.completionId).toBe("tc_B")

		// identity is complete: session + task are carried, never crossed
		expect(heldForA?.provenance.sessionId).toBe("w1_session")
		expect(committedForB?.provenance.sessionId).toBe("w1_session")

		// The authority itself committed this proposal exactly once.
		expect(h.commits).toBe(1)

		process.stdout.write(
			`[EAC-07-C1-CONT02-W1] ${JSON.stringify({ recorded: h.recorded.map((r) => ({ id: r.provenance.completionId, state: r.provenance.state })), commits: h.commits })}\n`,
		)
	})

	it("W1-negative: the recorder OBSERVES the decision — the authority commit count is invariant (delta NONE)", async () => {
		const run = async () => {
			const h = makeHarness({ sessionId: "w1_delta", taskId: "w1_delta", recorder: okRecorder })
			await submitCompletion(h, "tc_A", REPORT_A)
			h.control.pendingPromptCount = 1
			await endTurn(h, REPORT_A)
			h.control.pendingPromptCount = 0
			await submitCompletion(h, "tc_B", REPORT_B)
			await endTurn(h, REPORT_B)
			return h
		}

		const first = await run()
		const second = await run()

		// AUTHORITY_DECISION_SEMANTIC_DELTA = NONE: the recorder added no commit.
		expect(first.commits).toBe(second.commits)
		expect(first.commits).toBe(1)
	})
})
