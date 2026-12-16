// ============================================================================
// ACT-CLINEMM-EAC-06 — TERMINAL PUBLICATION CONSERVATION
//
// THE INCIDENT (manual-incident-mxpo5n54-1-1zxtq5, session 1797396704034_3mk1v,
// epoch 2, runtime source ae311db34):
//
//   05:00:24 / 05:02:27  two background terminal wakes created
//   05:03:35.925         submit_and_exit #1  ("… — terminal summary")   held
//   05:03:35.970         completion authority withheld / pending_prompt
//   05:03:41.191         submit_and_exit #2  ("… — final conclusion")   not held
//   05:03:41.223         completion authorized and committed
//
// RECOVERED REPORT IDENTITY (persisted SDK session, REAL):
//   report A = assistant content block `chatcmpl-tool-a5a75316ba01f17c`
//   report B = assistant content block `chatcmpl-tool-bb802eacadd41a15`
//   BOTH are completion-tool (`submit_and_exit`) proposals — NOT ordinary
//   assistant prose — so this witness drives the completion PROPOSAL seam.
//
// The required invariant is publication conservation for ONE logical
// completion identity `c`:
//
//   I01 authoritative commits      A(c) <= 1
//   I02 authoritative publications P(c) <= 1
//   I05 a held proposal never becomes an authoritative terminal report
//   I07 replay/rehydration cannot increase the authoritative cardinality
//   I08 the superseded proposal's content is conserved, not deleted
//
// Multiple PROVISIONAL completion submissions are legitimate. The oracle is the
// AUTHORITATIVE terminal publication cardinality plus the VISIBLE terminal
// report cardinality — the completed-phase commitment count is 1 in both the
// healthy and the amplified shape and therefore cannot discriminate.
//
// WHAT IS REAL (no substitution of a load-bearing seam):
//   - the REAL Elm completion-authority kernel (hold/authorize are its own
//     decisions, driven through the production CCARD stages);
//   - the REAL `SdkSessionEventCoordinator.handleSessionEvent` — message
//     materialization, publication, the C10 barrier, the commit and
//     `promoteCompletionAuthorityMarker`;
//   - the REAL `translateSessionEvent` / `MessageTranslatorState`;
//   - the REAL `TurnStateTracker`;
//   - the REAL webview reducer `applyMessage`;
//   - the REAL `sdkMessagesToDisplayClineMessages` restoration pairing that
//     `SdkTaskHistory.getClineMessages` uses, and the REAL webview framing
//     predicate `resolveTerminalReportFraming`.
//
// WHAT IS CONTROLLED: the notify / pending-prompt boundary that production
// reads through the coordinator's option bag, and the persisted
// runtime-control continuation record. Those ARE the incident's subject, so
// they are driven explicitly and measured — never stubbed out of existence.
//
// STATUS AT ENTRY (measured, recorded honestly): the incident shape is
// CONSERVED on this subject — 2 proposals, 1 authority commit, 1 visible
// terminal report, 1 authoritative report after reopen. These witnesses are
// therefore NOT_REPRODUCED regression LOCKS, not a manufactured RED. The
// distinct residual shape (a hold that persists no continuation record) is
// pinned separately by `execution-authority-convergence02a…R02`.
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
}

interface TranscriptMessage {
	role: "user" | "assistant"
	content: Array<Record<string, unknown>>
}

interface Metrics {
	COMPLETION_PROPOSALS: number
	AUTHORITY_DECISIONS: string[]
	AUTHORITY_COMMITS: number
	COMPLETION_PUBLICATIONS: number
	AUTHORITATIVE_VISIBLE_REPORTS: number
	HYDRATED_AUTHORITATIVE_REPORTS: number
	HYDRATED_FRAMED_REPORTS: number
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
	control: {
		activeNotifyJobIds: Set<string>
		pendingPromptCount: number
	}
	decisionReasons: string[]
	lastDecision: () => string
	unconsumedTerminalJobIds: string[]
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isAuthoritativeCompletion = (m: ClineMessage): boolean =>
	isFinalizedCompletion(m) && m.isAuthoritativelyCompletedResult === true

function newMetrics(): Metrics {
	return {
		COMPLETION_PROPOSALS: 0,
		AUTHORITY_DECISIONS: [],
		AUTHORITY_COMMITS: 0,
		COMPLETION_PUBLICATIONS: 0,
		AUTHORITATIVE_VISIBLE_REPORTS: 0,
		HYDRATED_AUTHORITATIVE_REPORTS: 0,
		HYDRATED_FRAMED_REPORTS: 0,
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

	// Production "created + persisted" channel: store upsert by `ts` (the
	// MessageStateHandler.addMessages semantics) plus the REAL webview reducer
	// application — what the UI actually commits.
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
					if (isFinalizedCompletion(m)) metrics.COMPLETION_PUBLICATIONS += 1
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
				metrics.AUTHORITY_COMMITS += 1
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => {
			const decision = getElmAuthorityCompletionDecision(sid ?? sessionId)
			lastDecision = decision.kind
			decisionReasons.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			metrics.AUTHORITY_DECISIONS.push(decision.kind)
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

/**
 * ONE completion PROPOSAL through the canonical seam: `content_start`
 * materializes the partial `say:"completion_result"` row and `content_end`
 * finalizes it. Neither step is an authorization.
 */
async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
	h.metrics.COMPLETION_PROPOSALS += 1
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
	h.transcript.push({
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { summary } }],
	})
	h.transcript.push({
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: [{ type: "text", text: "acknowledged" }] }],
	})
}

/** Turn end: where the C10 completion commit is decided. */
async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

/**
 * The DURABLE record of the held submission: the runtime-control continuation
 * user message the production runtime persists when a completion attempt is
 * deferred. It is the marker the restoration reader consumes to classify the
 * held attempt (`completion_continuation_control`, `sdkMessagesToClineMessages`).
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

function liveRows(h: Harness): ClineMessage[] {
	return h.uiState().messages as unknown as ClineMessage[]
}

function restore(h: Harness): ClineMessage[] {
	return sdkMessagesToDisplayClineMessages(h.transcript as unknown as MessageWithMetadata[], undefined, {
		finalTurnCompleted: true,
		cwd: "/repo",
	}) as unknown as ClineMessage[]
}

function measure(h: Harness): Metrics {
	const m = h.metrics
	m.AUTHORITATIVE_VISIBLE_REPORTS = liveRows(h).filter(isAuthoritativeCompletion).length
	const restored = restore(h)
	m.HYDRATED_AUTHORITATIVE_REPORTS = restored.filter(isAuthoritativeCompletion).length
	m.HYDRATED_FRAMED_REPORTS = restored.filter(
		(row) =>
			resolveTerminalReportFraming({
				message: row as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
			}) !== undefined,
	).length
	return m
}

function report(name: string, m: Metrics, extra: Record<string, unknown>): void {
	// Evidence is emitted, not inferred: the terminal report quotes this line.
	process.stdout.write(`[EAC-06] ${name} ${JSON.stringify({ ...m, ...extra })}\n`)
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

// Sanitized from the incident's two report summaries. The strings are SEARCH
// ANCHORS for the historical identity, never runtime identity keys.
const REPORT_A = "Report A (terminal summary): the terminal verification job is observed and the ledger is terminal."
const REPORT_B =
	"Report B (final conclusion): the two background results corroborate the recorded evidence and the ledger is terminal."

/**
 * Drive the exact incident sequence through the production seam.
 *
 *   background terminal wake -> completion proposal A -> HELD
 *     -> pending prompt admitted -> runtime-control continuation persisted
 *     -> completion proposal B -> AUTHORITATIVE COMMIT
 */
async function driveIncidentSequence(h: Harness, reportA: string, reportB: string): Promise<void> {
	// The incident's first attempt was held with `suppress_originating_completion`:
	// one notify-owned job launched by this turn still had live wake authority.
	h.control.activeNotifyJobIds.add(`cmd_${h.sessionId}_verify`)

	// --- completion proposal #1 (report A) -------------------------------
	await submitCompletion(h, `tc_${h.sessionId}_a`, reportA)
	// The background wake authority settled, but a PENDING PROMPT remained —
	// the incident's hold reason at proposal #1 was `pending_prompt`.
	h.control.activeNotifyJobIds.delete(`cmd_${h.sessionId}_verify`)
	h.control.pendingPromptCount = 1
	await endTurn(h, reportA)

	// --- the pending prompt is admitted; the continuation is consumed -----
	h.control.pendingPromptCount = 0
	persistHeldCompletionControl(h)

	// --- completion proposal #2 (report B) -------------------------------
	await submitCompletion(h, `tc_${h.sessionId}_b`, reportB)
	await endTurn(h, reportB)
}

// ---------------------------------------------------------------------------
// E01 — the exact reduced incident: two proposals, ONE authoritative report.
// ---------------------------------------------------------------------------
describe("E01 — incident shape: held proposal then authorized completion", () => {
	it("E01: two proposals, one authority commit, one authoritative terminal report live and after reopen", async () => {
		const h = makeHarness({ sessionId: "1797396704034_3mk1v", taskId: "1797396704034_3mk1v" })
		await driveIncidentSequence(h, REPORT_A, REPORT_B)

		const m = measure(h)
		const restored = restore(h)
		report("E01", m, {
			phase: h.tracker.currentPhase,
			decisionReasons: h.decisionReasons,
			visibleCompletionRows: liveRows(h)
				.filter(isFinalizedCompletion)
				.map((r) => ({
					ts: r.ts,
					marker: r.isAuthoritativelyCompletedResult === true,
					text: (r.text ?? "").slice(0, 18),
				})),
			supersededConserved: liveRows(h).some((r) => r.text === REPORT_A),
			hydratedRows: restored.filter(isFinalizedCompletion).map((r) => ({
				marker: r.isAuthoritativelyCompletedResult === true,
				text: (r.text ?? "").slice(0, 18),
			})),
			measuredProviderRequests: "NOT_EXECUTED",
		})

		// Two PROVISIONAL proposals are legitimate (I10: they are not merged).
		expect(m.COMPLETION_PROPOSALS).toBe(2)
		// I01: at most one authoritative completion commit.
		expect(m.AUTHORITY_COMMITS).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
		// I02: at most one authoritative terminal report, live.
		expect(m.AUTHORITATIVE_VISIBLE_REPORTS).toBe(1)
		expect(liveRows(h).filter(isAuthoritativeCompletion)[0]?.text).toBe(REPORT_B)

		// I05: the held proposal A never becomes an authoritative terminal
		// report — it is demoted to ordinary assistant content.
		const superseded = liveRows(h).filter((r) => r.text === REPORT_A)
		expect(superseded).toHaveLength(1)
		expect(superseded[0]?.say).toBe("text")
		expect(superseded[0]?.isAuthoritativelyCompletedResult).toBeUndefined()

		// I07: reopening cannot increase the AUTHORITATIVE cardinality.
		expect(m.HYDRATED_AUTHORITATIVE_REPORTS).toBe(1)
		expect(restored.filter(isAuthoritativeCompletion)[0]?.text).toBe(REPORT_B)
		// The webview's OWN terminal framing predicate agrees: one terminal row.
		expect(m.HYDRATED_FRAMED_REPORTS).toBe(1)
		// I08: report A's text is conserved verbatim across restoration.
		expect(restored.some((r) => r.text === REPORT_A)).toBe(true)
		expect(restored.some((r) => r.text === REPORT_B)).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// E02 — T12: identical wording must not be deduplicated by text.
// ---------------------------------------------------------------------------
describe("E02 — no text-based suppression", () => {
	it("E02: two proposals with IDENTICAL text still yield one authoritative report and conserve both", async () => {
		const h = makeHarness({ sessionId: "sess-eac06-identical", taskId: "task-eac06-identical" })
		await driveIncidentSequence(h, REPORT_A, REPORT_A)

		const m = measure(h)
		report("E02", m, {
			phase: h.tracker.currentPhase,
			decisionReasons: h.decisionReasons,
			identicalText: true,
		})

		// The conservation decision is STRUCTURAL (authority), not lexical.
		expect(m.COMPLETION_PROPOSALS).toBe(2)
		expect(m.AUTHORITY_COMMITS).toBe(1)
		expect(m.AUTHORITATIVE_VISIBLE_REPORTS).toBe(1)
		expect(m.HYDRATED_AUTHORITATIVE_REPORTS).toBe(1)
		expect(m.HYDRATED_FRAMED_REPORTS).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// E03 — A06: distinct logical completions are not suppressed across identity.
// ---------------------------------------------------------------------------
describe("E03 — completion identity isolation", () => {
	it("E03: two distinct completions each keep their own single authoritative report", async () => {
		const first = makeHarness({ sessionId: "sess-eac06-one", taskId: "task-eac06-one" })
		await driveIncidentSequence(first, REPORT_A, REPORT_B)
		const mFirst = measure(first)

		const second = makeHarness({ sessionId: "sess-eac06-two", taskId: "task-eac06-two" })
		await driveIncidentSequence(second, REPORT_A, REPORT_B)
		const mSecond = measure(second)

		report("E03", mFirst, {
			second: {
				AUTHORITY_COMMITS: mSecond.AUTHORITY_COMMITS,
				AUTHORITATIVE_VISIBLE_REPORTS: mSecond.AUTHORITATIVE_VISIBLE_REPORTS,
				HYDRATED_AUTHORITATIVE_REPORTS: mSecond.HYDRATED_AUTHORITATIVE_REPORTS,
			},
		})

		// I10: neither completion is merged into, or suppressed by, the other.
		for (const m of [mFirst, mSecond]) {
			expect(m.AUTHORITY_COMMITS).toBe(1)
			expect(m.AUTHORITATIVE_VISIBLE_REPORTS).toBe(1)
			expect(m.HYDRATED_AUTHORITATIVE_REPORTS).toBe(1)
		}
	})
})
