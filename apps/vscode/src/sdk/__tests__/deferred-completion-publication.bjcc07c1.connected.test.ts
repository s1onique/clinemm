// ============================================================================
// ACT-CLINEMM-BJCC-07-C1 — DEFERRED COMPLETION REPORT PUBLICATION CONSERVATION
//
// THE INCIDENT (manual-incident-mxpj9hzm-3-4qcm22, session 1797389012730_7lfih,
// epoch 8, runtime source b705825a1):
//
//   02:48:07.758  background wake created
//   02:50:08.705  submit_and_exit #1                        (report A)
//   02:50:08.706  HOLD / suppress_originating_completion
//   02:50:08.743  background barrier released (0 unconsumed terminal
//                 observations, 0 unresolved containment failures)
//   02:50:08.753  HOLD / pending_prompt
//   02:50:08.931  successor provider request
//   02:50:14.900  submit_and_exit #2                        (report B, amended)
//   02:50:14.916  HOLD / active_run
//   02:50:14.934  completion authorized and committed
//
// The provider produced TWO substantively different reports for ONE logical
// task completion. The required invariant is:
//
//   ONE_LOGICAL_TASK_COMPLETION
//     -> ONE_AUTHORITATIVE_VISIBLE_COMPLETION_REPORT
//
// Multiple PROVISIONAL completion submissions are legitimate. The oracle is
// the ACTUAL USER-VISIBLE completion publication cardinality — NOT the
// authoritative completed-phase commitment count (which is 1 in both the
// healthy and the defective shape and therefore cannot discriminate).
//
// WHAT IS REAL (no substitution of a load-bearing seam):
//   - the REAL Elm completion-authority kernel (hold/authorize are the
//     kernel's own decisions);
//   - the REAL `SdkSessionEventCoordinator.handleSessionEvent` — message
//     materialization, the message-layer completion filter, publication, the
//     C10 commit and `promoteCompletionAuthorityMarker`;
//   - the REAL `translateSessionEvent` / `MessageTranslatorState`;
//   - the REAL `TurnStateTracker`;
//   - the REAL webview reducer `applyMessage`;
//   - the REAL `sdkMessagesToClineMessages` restoration path.
//
// WHAT IS CONTROLLED: the notify / pending-prompt boundary that production
// reads through the coordinator's option bag, and the terminal-observation
// identities. Those ARE the incident's subject, so they are driven explicitly
// and measured, never stubbed out of existence.
// ============================================================================

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CoreSessionEvent } from "@cline/core"
import type { MessageWithMetadata } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	applyMessage,
	createReplicaState,
	type ReplicaState,
} from "../../../webview-ui/src/components/chat/chat-view/messageReducer"
import { resolveTerminalReportFraming } from "../../../webview-ui/src/components/chat/terminalReportFraming"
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
import { sdkMessagesToDisplayClineMessages } from "../sdk-task-history"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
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

interface TranscriptMessage {
	role: "user" | "assistant"
	content: Array<Record<string, unknown>>
}

interface Metrics {
	COMPLETION_SUBMISSIONS: number
	/**
	 * REVIEW F4 CORRECTION: this counts SCRIPTED successor-dispatch events
	 * driven through the production coordinator. It is NOT a measured provider
	 * request: no model transport is invoked here, so this witness says nothing
	 * about real provider cardinality. The field is named for what it measures.
	 */
	SCRIPTED_SUCCESSOR_DISPATCHES: number
	COMPLETION_MESSAGE_CREATIONS: number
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
	transcript: TranscriptMessage[]
	metrics: Metrics
	/** The incident's live notify / pending-prompt boundary. */
	control: {
		activeNotifyJobIds: Set<string>
		pendingPromptCount: number
	}
	decisionReasons: string[]
	lastDecision: () => string
	/** Terminal observations the model has NOT yet been returned. */
	unconsumedTerminalJobIds: string[]
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isSuccessCard = (m: ClineMessage): boolean => isFinalizedCompletion(m) && m.isAuthoritativelyCompletedResult === true

function newMetrics(): Metrics {
	return {
		COMPLETION_SUBMISSIONS: 0,
		SCRIPTED_SUCCESSOR_DISPATCHES: 0,
		COMPLETION_MESSAGE_CREATIONS: 0,
		COMPLETION_MESSAGE_PUBLICATIONS: 0,
		VISIBLE_TERMINAL_REPORTS: 0,
		AUTHORITATIVE_COMPLETION_COMMITMENTS: 0,
	}
}

function makeHarness(opts: { sessionId: string; taskId: string }): Harness {
	const { sessionId, taskId } = opts
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const metrics = newMetrics()
	const store: ClineMessage[] = []
	const transcript: TranscriptMessage[] = [{ role: "user", content: [{ type: "text", text: "drive the task" }] }]
	let uiState: ReplicaState = createReplicaState()
	let lastDecision = "none"
	const decisionReasons: string[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const unconsumedTerminalJobIds: string[] = []

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	// Production "created + persisted" channel: store upsert by `ts`, plus the
	// REAL webview reducer application (what the UI actually commits).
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
			lastDecision = decision.kind
			decisionReasons.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			return decision
		},
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		// THE INCIDENT'S LIVE BOUNDARY, driven from `control` so the witness
		// exercises the SAME predicates production reads.
		hasRunningBackgroundJobForOwner: () => false,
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
		transcript,
		metrics,
		control,
		decisionReasons,
		lastDecision: () => lastDecision,
		unconsumedTerminalJobIds,
	}
}

/** ONE completion SUBMISSION: content_start materializes the partial row,
 *  content_end finalizes it. Neither step is an authorization. */
async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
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
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, {
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	h.metrics.COMPLETION_MESSAGE_CREATIONS += 1
	h.transcript.push({
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { summary } }],
	})
	h.transcript.push({
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: [{ type: "text", text: "acknowledged" }] }],
	})
}

/**
 * A SCRIPTED successor dispatch — the production coordinator is handed the same
 * event shape it receives when the runtime re-asks the model, but NO provider
 * transport is invoked and NO provider request is measured (review F4).
 */
async function scriptedSuccessorDispatch(h: Harness): Promise<void> {
	h.metrics.SCRIPTED_SUCCESSOR_DISPATCHES += 1
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "content_start", contentType: "text", text: "" }))
}

/**
 * The DURABLE record of the held submission: the runtime-control continuation
 * user message production persists when a completion attempt is deferred. It is
 * the marker the restoration reader consumes to classify attempt A as HELD
 * (`completion_continuation_control`, `sdkMessagesToClineMessages`).
 */
function persistHeldCompletionControl(h: Harness): void {
	h.transcript.push({
		role: "user",
		content: [
			{
				type: "text",
				text: "[runtime-control: completion_continuation_control] observe the terminal verification job before re-issuing completion",
			},
		],
	})
	;(h.transcript[h.transcript.length - 1] as unknown as { metadata: Record<string, unknown> }).metadata = {
		runtimeAuthority: "host_runtime_control",
		kind: "completion_continuation_control",
	}
}

/** Turn end: where the C10 completion commit is decided. */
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

function report(name: string, m: Metrics, extra: Record<string, unknown>): void {
	process.stdout.write(`[BJCC-07-C1] ${name} ${JSON.stringify({ ...m, ...extra })}\n`)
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

const REPORT_A = "Report A (provisional): the terminal verification job is observed and the ledger is terminal."
const REPORT_B =
	"Report B (amended): the terminal verification job is observed, the ledger is terminal, and the 0-value barrier is confirmed."

/**
 * W2 — THE INCIDENT SHAPE, through the REAL production completion-message
 * producer and the REAL webview display reader:
 *
 *   terminal verification job -> pending terminal wake -> TWL terminal
 *     -> submit_and_exit report A -> completion HELD
 *     -> pending prompt admitted -> additional result delivered
 *     -> submit_and_exit amended report B -> authoritative completion committed
 *
 * The oracle is the VISIBLE completion publication cardinality.
 */
describe("BJCC-07-C1 W2 — deferred completion report publication", () => {
	it("one logical task completion yields ONE authoritative visible completion report", async () => {
		const h = makeHarness({ sessionId: "sess-bjcc07c1", taskId: "task-bjcc07c1" })

		// THE TERMINAL VERIFICATION JOB + PENDING TERMINAL WAKE. The incident's
		// first attempt was held by `suppress_originating_completion`: the owned
		// job's notify marker was still active.
		h.control.activeNotifyJobIds.add("cmd_bjcc07c1_verify")

		// --- submit_and_exit #1 with report A -------------------------------
		await submitCompletion(h, "tc-bjcc07c1-a", REPORT_A)
		// The background barrier released (0 unconsumed terminal observations,
		// 0 unresolved containment failures) but a PENDING PROMPT remained.
		h.control.activeNotifyJobIds.delete("cmd_bjcc07c1_verify")
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT_A)

		// --- the pending prompt is admitted; a successor provider request runs
		h.control.pendingPromptCount = 0
		// Production persists the held submission as the runtime-control
		// continuation record; the restoration reader consumes it.
		persistHeldCompletionControl(h)
		await scriptedSuccessorDispatch(h)

		// --- submit_and_exit #2 with the AMENDED report B --------------------
		await submitCompletion(h, "tc-bjcc07c1-b", REPORT_B)
		await endTurn(h, REPORT_B)

		const m = measure(h)
		const visible = liveRows(h).filter(isFinalizedCompletion)
		report("W2", m, {
			phase: h.tracker.currentPhase,
			decisionReasons: h.decisionReasons,
			visibleTexts: visible.map((r) => (r.text ?? "").slice(0, 24)),
			successCardTs: liveRows(h)
				.filter(isSuccessCard)
				.map((r) => r.ts),
			rows: liveRows(h)
				.filter((r) => r.say === "completion_result")
				.map((r) => ({
					ts: r.ts,
					partial: r.partial,
					marker: r.isAuthoritativelyCompletedResult,
					text: (r.text ?? "").slice(0, 14),
				})),
			pendingPromptDisposition: "admitted",
		})

		// MEASURED: the authoritative commitment is exactly ONE.
		expect(m.AUTHORITATIVE_COMPLETION_COMMITMENTS).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
		// THE ORACLE: ONE logical completion -> ONE visible terminal report.
		expect(m.VISIBLE_TERMINAL_REPORTS).toBe(1)
		// THE CORRECTION IS CONSERVED: the surviving report is B, not A.
		expect(visible[0]?.text).toBe(REPORT_B)

		// --- REVIEW F2: the SUPERSEDED report is CONSERVED, not deleted ------
		// Report A must still exist as ordinary assistant text with its ORIGINAL
		// identity (`ts`) and its ORIGINAL, verbatim content.
		const supersededRows = liveRows(h).filter((r) => r.text === REPORT_A)
		expect(supersededRows).toHaveLength(1)
		expect(supersededRows[0]?.say).toBe("text")
		expect(supersededRows[0]?.partial).toBe(false)
		expect(supersededRows[0]?.isAuthoritativelyCompletedResult).toBeUndefined()

		// --- REVIEW F3: REOPEN the completed task through the REAL reader ----
		// `sdkMessagesToDisplayClineMessages` is the exact production pairing
		// `SdkTaskHistory.getClineMessages` uses to rebuild the chat surface from
		// the persisted transcript. Restoration is an INDEPENDENT lifecycle
		// boundary, so it is exercised here instead of merely claimed.
		const restored = sdkMessagesToDisplayClineMessages(h.transcript as unknown as MessageWithMetadata[], undefined, {
			finalTurnCompleted: true,
			cwd: "/repo",
		})
		const restoredAuthoritative = restored.filter(
			(m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true,
		)
		report("W2-restored", m, {
			restoredAuthoritative: restoredAuthoritative.map((r) => (r.text ?? "").slice(0, 18)),
			restoredCompletionRows: restored
				.filter((r) => r.say === "completion_result" && r.partial !== true)
				.map((r) => ({ ts: r.ts, marker: r.isAuthoritativelyCompletedResult, text: (r.text ?? "").slice(0, 14) })),
			restoredTextsConserved: {
				A: restored.some((r) => r.text === REPORT_A),
				B: restored.some((r) => r.text === REPORT_B),
			},
			measuredProviderRequests: "NOT_EXECUTED",
		})
		// ONE authoritative completion report after reopening, and it is B.
		expect(restoredAuthoritative).toHaveLength(1)
		expect(restoredAuthoritative[0]?.text).toBe(REPORT_B)
		// Both reports' TEXT survives restoration: the correction is conserved.
		expect(restored.some((r) => r.text === REPORT_A)).toBe(true)
		expect(restored.some((r) => r.text === REPORT_B)).toBe(true)
		// THE RENDERED TERMINAL-REPORT AUTHORITY (the webview's own "Completed"
		// framing predicate): exactly ONE restored row frames as a terminal
		// completion, and it is B.
		const framedRestored = restored.filter(
			(m) =>
				resolveTerminalReportFraming({
					message: m as never,
					turnState: { phase: "completed" } as never,
					mode: "act" as never,
				}) !== undefined,
		)
		expect(framedRestored).toHaveLength(1)
		expect(framedRestored[0]?.text).toBe(REPORT_B)
		// HONEST RESIDUAL (review F3, recorded not assumed): restoration rebuilds
		// the SUPERSEDED attempt from the persisted transcript, where it is still
		// the completion tool it was — it comes back as a NON-authoritative
		// `completion_result` row (no marker, no "Completed" framing), and report
		// A's text is conserved verbatim. The live demotion's `say:"text"` retype
		// is therefore a presentation-layer effect that restoration re-derives
		// from completion AUTHORITY rather than from message type. Reopening
		// therefore cannot resurrect a second AUTHORITATIVE completion report.
		const restoredCompletionRows = restored.filter((m) => m.say === "completion_result" && m.partial !== true)
		expect(restoredCompletionRows).toHaveLength(2)
		expect(restoredCompletionRows.filter((m) => m.isAuthoritativelyCompletedResult === true)).toHaveLength(1)
	})
})
