/**
 * ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01
 *
 * THE OPERATOR-FACING DEFECT. The CONT05 execution showed TWO full-length
 * completion report bodies by default for ONE completion episode: an earlier
 * conclusion (written while a publication blocker was still open) and the final
 * conclusion. EAC-07 made the AUTHORITATIVE completion cardinality singular; it
 * did not make the VISIBLE presentation singular, because a non-authoritative
 * completion proposal still rendered its complete report body expanded.
 *
 * SHAPE DRIVEN HERE (the real production seam):
 *   background wake -> proposal A published -> authority HELD (A stays visible)
 *     -> pending prompt admitted -> runtime-control continuation persisted
 *     -> proposal B published -> authority COMMITS B.
 *
 * WHAT IS REAL: the real Elm completion-authority kernel, the real
 * `SdkSessionEventCoordinator` (publication, BCB filter, C10 commit, marker
 * promotion, supersession bookkeeping), the real `translateSessionEvent`, the
 * real `TurnStateTracker`, the real webview reducer `applyMessage`, the real
 * `sdkMessagesToDisplayClineMessages` restoration pair, and the real shared
 * presentation classifier `resolveCompletionReportPresentation`.
 *
 * WHAT IS CONTROLLED: the notify / pending-prompt boundary (this incident's own
 * subject) and the persisted runtime-control continuation record.
 *
 * EVIDENCE LEVEL: REAL_PRODUCTION_SEAM for translator/coordinator/reducer
 * measurements. The rendered-DOM witness lives in the webview test
 * `supersededCompletionPresentation.eac08.test.tsx` (a controlled-input
 * component witness, NOT a live dogfood run).
 */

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
import {
	resolveCompletionReportPresentation,
	resolveTerminalReportFraming,
} from "../../../webview-ui/src/components/chat/terminalReportFraming"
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

interface TranscriptMessage {
	role: "user" | "assistant"
	content: Array<Record<string, unknown>>
	metadata?: Record<string, unknown>
}

interface Metrics {
	PROPOSALS: number
	AUTHORITY_COMMITS: number
	AUTHORITATIVE_CARDS: number
	SUPERSEDED_DISCLOSURES: number
	FULL_BODIES_BY_DEFAULT: number
	RETAINED_BODIES: number
	RESTORED_AUTHORITATIVE_CARDS: number
	RESTORED_SUPERSEDED_DISCLOSURES: number
	RESTORED_FULL_BODIES_BY_DEFAULT: number
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: string
	uiState: () => ReplicaState
	transcript: TranscriptMessage[]
	metrics: Metrics
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isAuthoritativeCompletion = (m: ClineMessage): boolean =>
	isFinalizedCompletion(m) && m.isAuthoritativelyCompletedResult === true
/** A row that presents (or presented) a completion REPORT at all. */
const isCompletionReportRow = (m: ClineMessage): boolean => isFinalizedCompletion(m) || m.supersededCompletionReport === true

function makeHarness(opts: { sessionId: string; taskId: string }): Harness {
	const { sessionId, taskId } = opts
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const transcript: TranscriptMessage[] = [{ role: "user", content: [{ type: "text", text: "drive the task" }] }]
	let uiState: ReplicaState = createReplicaState()
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const metrics: Metrics = {
		PROPOSALS: 0,
		AUTHORITY_COMMITS: 0,
		AUTHORITATIVE_CARDS: 0,
		SUPERSEDED_DISCLOSURES: 0,
		FULL_BODIES_BY_DEFAULT: 0,
		RETAINED_BODIES: 0,
		RESTORED_AUTHORITATIVE_CARDS: 0,
		RESTORED_SUPERSEDED_DISCLOSURES: 0,
		RESTORED_FULL_BODIES_BY_DEFAULT: 0,
	}

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	// Production "created + persisted" channel: the REAL webview reducer is what
	// the UI actually commits (it upserts by `ts`, so an in-place re-publication
	// of the same row updates rather than appends).
	const ingest = (m: ClineMessage) => {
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
				metrics.AUTHORITY_COMMITS += 1
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => getElmAuthorityCompletionDecision(sid ?? sessionId),
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return { coordinator, tracker, translatorState, sessionId, uiState: () => uiState, transcript, metrics, control }
}

async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
	h.metrics.PROPOSALS += 1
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

async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

/** The durable record of the deferred submission, as production persists it. */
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
	;(h.transcript[h.transcript.length - 1] as { metadata?: Record<string, unknown> }).metadata = {
		runtimeAuthority: "host_runtime_control",
		kind: "completion_continuation_control",
	}
}

const liveRows = (h: Harness): ClineMessage[] => h.uiState().messages as unknown as ClineMessage[]

const restore = (h: Harness): ClineMessage[] =>
	sdkMessagesToDisplayClineMessages(h.transcript as unknown as MessageWithMetadata[], undefined, {
		finalTurnCompleted: true,
		cwd: "/repo",
	}) as unknown as ClineMessage[]

/**
 * The presentation classification of a row, using the SAME shared policy the
 * renderer uses. The settled phase is passed for BOTH paths, which is what makes
 * this a presentation comparison rather than a phase comparison.
 */
function classify(row: ClineMessage): string {
	return resolveCompletionReportPresentation({
		message: row as never,
		turnState: { phase: "completed" } as never,
		mode: "act" as never,
		supersededCompletionReport: row.supersededCompletionReport,
	})
}

/**
 * A completion report body is visible BY DEFAULT iff its presentation class
 * expands it on mount. A superseded report is a collapsed disclosure.
 */
function isFullBodyByDefault(row: ClineMessage): boolean {
	if (!isCompletionReportRow(row)) return false
	if (row.supersededCompletionReport === true) return false
	const kind = classify(row)
	return kind === "authoritative" || kind === "pending"
}

function measureLive(h: Harness): Metrics {
	const rows = liveRows(h)
	h.metrics.AUTHORITATIVE_CARDS = rows.filter(isAuthoritativeCompletion).length
	h.metrics.SUPERSEDED_DISCLOSURES = rows.filter((r) => r.supersededCompletionReport === true).length
	h.metrics.FULL_BODIES_BY_DEFAULT = rows.filter(isFullBodyByDefault).length
	h.metrics.RETAINED_BODIES = rows.filter(
		(r) => isCompletionReportRow(r) && typeof r.text === "string" && r.text.length > 0,
	).length
	return h.metrics
}

function measureRestored(h: Harness): Metrics {
	const rows = restore(h)
	h.metrics.RESTORED_AUTHORITATIVE_CARDS = rows.filter(
		(r) =>
			isCompletionReportRow(r) &&
			resolveTerminalReportFraming({
				message: r as never,
				turnState: { phase: "completed" } as never,
				mode: "act" as never,
			}) !== undefined,
	).length
	h.metrics.RESTORED_SUPERSEDED_DISCLOSURES = rows.filter((r) => r.supersededCompletionReport === true).length
	h.metrics.RESTORED_FULL_BODIES_BY_DEFAULT = rows.filter(isFullBodyByDefault).length
	return h.metrics
}

function report(name: string, m: Metrics, extra: Record<string, unknown>): void {
	// Evidence is EMITTED, not inferred: the terminal report quotes this line.
	process.stdout.write(`[EAC-08] ${name} ${JSON.stringify({ ...m, ...extra })}\n`)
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

const REPORT_A =
	"Report A: the publication blocker is still open and the terminal verification job is unresolved; delivery is NOT concluded."
const REPORT_B =
	"Report B: the two background results corroborate the recorded evidence, the ledger is terminal and delivery is concluded."

/**
 * The operator's defect sequence through the production seam:
 * background wake -> proposal A -> HELD -> pending prompt admitted ->
 * runtime-control continuation persisted -> proposal B -> COMMITTED.
 */
async function driveSequence(h: Harness, reportA: string, reportB: string): Promise<void> {
	h.control.activeNotifyJobIds.add(`cmd_${h.sessionId}_verify`)
	await submitCompletion(h, `tc_${h.sessionId}_a`, reportA)
	h.control.activeNotifyJobIds.delete(`cmd_${h.sessionId}_verify`)
	h.control.pendingPromptCount = 1
	await endTurn(h, reportA)

	h.control.pendingPromptCount = 0
	persistHeldCompletionControl(h)

	await submitCompletion(h, `tc_${h.sessionId}_b`, reportB)
	await endTurn(h, reportB)
}

describe("EAC-08 G01 — primary presentation RED/GREEN", () => {
	it("G01: exactly one default-expanded authoritative report; the earlier proposal is a retained collapsed disclosure (live and restored)", async () => {
		const h = makeHarness({ sessionId: "1797396704034_3mk1v", taskId: "1797396704034_3mk1v" })
		await driveSequence(h, REPORT_A, REPORT_B)
		const live = measureLive(h)
		const restoredMetrics = measureRestored(h)
		report("G01", live, {
			phase: h.tracker.currentPhase,
			restored: restoredMetrics,
			liveRows: liveRows(h)
				.filter(isCompletionReportRow)
				.map((r) => ({
					say: r.say,
					marker: r.isAuthoritativelyCompletedResult === true,
					superseded: r.supersededCompletionReport === true,
					classification: classify(r),
					text: (r.text ?? "").slice(0, 16),
				})),
			restoredRows: restore(h)
				.filter(isCompletionReportRow)
				.map((r) => ({
					say: r.say,
					marker: r.isAuthoritativelyCompletedResult === true,
					superseded: r.supersededCompletionReport === true,
					classification: classify(r),
					text: (r.text ?? "").slice(0, 16),
				})),
		})

		// --- AUTHORITY (unchanged: EAC-06 / EAC-07 conservation) --------------
		expect(live.PROPOSALS).toBe(2)
		expect(live.AUTHORITY_COMMITS).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
		expect(live.AUTHORITATIVE_CARDS).toBe(1)
		expect(liveRows(h).filter(isAuthoritativeCompletion)[0]?.text).toBe(REPORT_B)

		// --- PRESENTATION (EAC-08's subject) ---------------------------------
		// Exactly ONE full report body is visible by default: the authoritative one.
		expect(live.FULL_BODIES_BY_DEFAULT).toBe(1)
		// The earlier proposal is retained as a collapsed, classified disclosure.
		expect(live.SUPERSEDED_DISCLOSURES).toBe(1)
		const supersededLive = liveRows(h).find((r) => r.supersededCompletionReport === true)
		expect(supersededLive?.text).toBe(REPORT_A)
		expect(classify(supersededLive as ClineMessage)).toBe("superseded")
		expect(supersededLive?.isAuthoritativelyCompletedResult).toBeUndefined()
		// Content conservation: BOTH report bodies survive.
		expect(live.RETAINED_BODIES).toBe(2)

		// --- RESTORED convergence (same settled episode) ----------------------
		expect(restoredMetrics.RESTORED_AUTHORITATIVE_CARDS).toBe(1)
		expect(restoredMetrics.RESTORED_SUPERSEDED_DISCLOSURES).toBe(1)
		expect(restoredMetrics.RESTORED_FULL_BODIES_BY_DEFAULT).toBe(1)
		expect(restore(h).some((r) => r.text === REPORT_A)).toBe(true)
		expect(restore(h).some((r) => r.text === REPORT_B)).toBe(true)
	})
})

describe("EAC-08 G03 — adversarial conservation", () => {
	it("G03a (P06): identical report text is classified by IDENTITY, never by text", async () => {
		const h = makeHarness({ sessionId: "sess-eac08-identical", taskId: "sess-eac08-identical" })
		await driveSequence(h, REPORT_A, REPORT_A)
		const m = measureLive(h)
		measureRestored(h)
		report("G03a", m, {
			rows: liveRows(h)
				.filter(isCompletionReportRow)
				.map((r) => ({ superseded: r.supersededCompletionReport === true, classification: classify(r) })),
		})

		expect(m.AUTHORITY_COMMITS).toBe(1)
		expect(m.AUTHORITATIVE_CARDS).toBe(1)
		expect(m.FULL_BODIES_BY_DEFAULT).toBe(1)
		expect(m.SUPERSEDED_DISCLOSURES).toBe(1)
		expect(m.RETAINED_BODIES).toBe(2)
	})

	it("G03b (P01/P07/P14): a singular normal completion produces no supersession claim", async () => {
		const h = makeHarness({ sessionId: "sess-eac08-singular", taskId: "sess-eac08-singular" })
		await submitCompletion(h, "tc_singular", REPORT_B)
		await endTurn(h, REPORT_B)
		const m = measureLive(h)
		report("G03b", m, {
			rows: liveRows(h)
				.filter(isCompletionReportRow)
				.map((r) => ({ superseded: r.supersededCompletionReport === true, classification: classify(r) })),
		})

		expect(m.AUTHORITY_COMMITS).toBe(1)
		expect(liveRows(h).filter(isAuthoritativeCompletion)).toHaveLength(1)
		expect(liveRows(h).some((r) => r.supersededCompletionReport === true)).toBe(false)
		expect(m.FULL_BODIES_BY_DEFAULT).toBe(1)
	})

	it("G03c (P05): a still-HELD proposal with no committed successor is NOT relabelled as superseded", async () => {
		const h = makeHarness({ sessionId: "sess-eac08-held-only", taskId: "sess-eac08-held-only" })
		h.control.pendingPromptCount = 1
		await submitCompletion(h, "tc_held_only", REPORT_A)
		await endTurn(h, REPORT_A)
		persistHeldCompletionControl(h)

		const restored = restore(h)
		report("G03c", measureLive(h), {
			live: liveRows(h).map((r) => ({
				say: r.say,
				superseded: r.supersededCompletionReport === true,
				marker: r.isAuthoritativelyCompletedResult === true,
			})),
			restored: restored
				.filter(isCompletionReportRow)
				.map((r) => ({ superseded: r.supersededCompletionReport === true, classification: classify(r) })),
		})

		// No commit happened, so there is no supersession claim to make anywhere.
		expect(h.metrics.AUTHORITY_COMMITS).toBe(0)
		expect(liveRows(h).some((r) => r.supersededCompletionReport === true)).toBe(false)
		expect(restored.some((r) => r.supersededCompletionReport === true)).toBe(false)
		// And no fabricated success framing either.
		expect(restored.filter(isAuthoritativeCompletion)).toHaveLength(0)
	})
})
