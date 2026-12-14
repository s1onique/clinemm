/**
 * ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01-C1 (TODC-01-C1)
 *
 * W1 / W2 — the LIVE-versus-RESTORED terminal-completion-message
 * discriminator.
 *
 * The incident (`manual-incident-mxn3z2vp-1-9x1npj`, runtime instance
 * `extension-host-13984-mxn3ko1t`, task `1797242474061_m1c82`, epoch 2)
 * recorded, inside 30 milliseconds:
 *
 *   10:06:44.360  the last model-requested tool FINISHES (iteration 85)
 *   10:06:44.362  runtime-controlled abort
 *                 (`execution_stagnation_recovery_undelivered`)
 *   10:06:44.392  the host COMMITS the completed phase
 *                 (`session-event-turn-complete-completed`)
 *
 * The header therefore rendered `Complete` while the conversation showed no
 * final completion report; reopening the task DID show one. That is a
 * live-projection-versus-restored-projection divergence, so the observable
 * seam to discriminate is the MESSAGE PROJECTION, not the phase authority:
 *
 *   live      : `translateSessionEvent(agent_event)` — the rows the webview
 *               receives while the turn runs;
 *   restored  : `sdkMessagesToClineMessages(persisted)` — the rows a reopened
 *               task renders from the durable SDK transcript.
 *
 * The production fact under test: the authoritative terminal row is emitted
 * at the completion tool's `content_end`. `content_start` only emits the
 * PARTIAL `say:"completion_result"` placeholder. A runtime-owned abort that
 * races the completion tool publishes the partial row and never finalizes it,
 * while the durable transcript (assistant `tool_use` + `tool_result`) still
 * restores a FINAL, authorized row.
 *
 * DELIBERATELY NOT ASSERTED HERE (outside this witness's authority):
 *   - that the host should have committed completion (that is the phase
 *     authority's decision, conserved by the EAC/PTAD/BCB suites);
 *   - that an abort may manufacture a completion (D4 below pins the
 *     opposite: an abort with NO completion payload stays empty).
 */

import type { CoreSessionEvent } from "@cline/core"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, sdkMessagesToClineMessages, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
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
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

interface Row {
	ts: number
	type: "say" | "ask"
	say?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
}

const SESSION = "1797242474061_m1c82"
const SUMMARY = "TODC-01-C1 final report: the drain invariant is qualified."

const agentEvent = (event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId: SESSION, event } }) as CoreSessionEvent

/**
 * The production live store: `appendAndEmit` with the production
 * upsert-by-`ts` semantics (a re-publication of the same `ts` — the C10
 * commit's authority promotion — replaces the row in place).
 */
class LiveStore {
	private rowList: Row[] = []
	private readonly state = new MessageTranslatorState(new MessageIdMinter())

	push(event: Record<string, unknown>): void {
		const { messages } = translateSessionEvent(agentEvent(event), this.state)
		for (const message of messages as unknown as Row[]) {
			const index = this.rowList.findIndex((row) => row.ts === message.ts)
			if (index >= 0) {
				this.rowList[index] = message
			} else {
				this.rowList.push(message)
			}
		}
	}

	get rows(): Row[] {
		return this.rowList
	}

	completions(): Row[] {
		return this.rowList.filter((row) => row.say === "completion_result")
	}
}

/** The completion payload the model submitted (iteration 85's tool call). */
const completionStart = (): Record<string, unknown> => ({
	type: "content_start",
	contentType: "tool",
	toolName: "submit_and_exit",
	toolCallId: "tc-tcpub01-submit",
	input: { summary: SUMMARY },
})

const completionEnd = (): Record<string, unknown> => ({
	type: "content_end",
	contentType: "tool",
	toolName: "submit_and_exit",
	toolCallId: "tc-tcpub01-submit",
	output: "acknowledged",
})

const assistantText = (): Record<string, unknown> => ({
	type: "content_start",
	contentType: "text",
	text: "Here is the final report.",
})

const done = (reason: "completed" | "aborted"): Record<string, unknown> => ({
	type: "done",
	reason,
	text: SUMMARY,
})

const isFinalized = (row: Row): boolean => row.partial !== true

describe("TODC-01-C1 W1/W2 — live versus restored completion-message projection", () => {
	it("D1 (control) — an ordinary successful completion publishes ONE finalized completion row", () => {
		const live = new LiveStore()
		live.push(assistantText())
		live.push(completionStart())
		live.push(completionEnd())
		live.push(done("completed"))

		const completions = live.completions()
		expect(completions).toHaveLength(1)
		expect(isFinalized(completions[0])).toBe(true)
		expect(completions[0].text).toBe(SUMMARY)
	})

	it("D5 — an abort AFTER the completion payload was submitted leaves the live row PARTIAL (never finalized)", () => {
		const live = new LiveStore()
		live.push(assistantText())
		live.push(completionStart())
		// The runtime abort races the tool's content_end: it never arrives.
		live.push(done("aborted"))

		const completions = live.completions()
		// The completion payload DID reach the live projection …
		expect(completions).toHaveLength(1)
		expect(completions[0].text).toBe(SUMMARY)
		// … but it is still the content_start placeholder: no canonical
		// terminal row was ever published for this turn.
		expect(completions[0].partial).toBe(true)
	})

	it("D5-R — the SAME persisted turn restores a FINALIZED, authorized completion row", () => {
		// The durable transcript the runtime writes for the aborted turn: the
		// assistant tool_use and its tool_result both survive the abort.
		const persisted = [
			{ role: "user", content: [{ type: "text", text: "drive the task to completion" }] },
			{ role: "assistant", content: [{ type: "text", text: "Here is the final report." }] },
			{
				role: "assistant",
				content: [{ type: "tool_use", id: "tc-tcpub01-submit", name: "submit_and_exit", input: { summary: SUMMARY } }],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "tc-tcpub01-submit",
						content: [{ type: "text", text: "acknowledged" }],
					},
				],
			},
		]

		const restored = sdkMessagesToClineMessages(persisted as never, new MessageIdMinter()) as unknown as Row[]
		const completions = restored.filter((row) => row.say === "completion_result")

		expect(completions).toHaveLength(1)
		// The restoration path finalizes the row …
		expect(isFinalized(completions[0])).toBe(true)
		expect(completions[0].text).toBe(SUMMARY)
		// … and stamps the authoritative marker the live aborted path withholds.
		expect(completions[0].isAuthoritativelyCompletedResult).toBe(true)
	})

	it("D4 — an abort with NO completion payload manufactures no completion row", () => {
		const live = new LiveStore()
		live.push(assistantText())
		live.push({
			type: "content_start",
			contentType: "tool",
			toolName: "command_status",
			toolCallId: "tc-tcpub01-status",
			input: { job_id: "cmd_mxn3ruhyh56lb2b5" },
		})
		live.push(done("aborted"))

		expect(live.completions()).toHaveLength(0)
	})
})

// ───────────────────────────────────────────────────────────────────────
// The coordinator seam: publication + the C10 commit's authority promotion
// ───────────────────────────────────────────────────────────────────────

function upsert(rows: Row[], messages: readonly Row[]): void {
	for (const message of messages) {
		const index = rows.findIndex((row) => row.ts === message.ts)
		if (index >= 0) {
			rows[index] = message
		} else {
			rows.push(message)
		}
	}
}

interface CoordinatorHarness {
	coordinator: SdkSessionEventCoordinator
	storedRows: Row[]
	completionCommitCount: () => number
}

/**
 * The production coordinator with the production publication channels:
 * `appendAndEmit` (new rows) and `emitHookMessage` (in-place updates — the
 * channel the C10 commit promotes the completion authority through).
 */
function makeCoordinatorHarness(): CoordinatorHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const storedRows: Row[] = []
	let completionCommitCount = 0

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION,
				sdkHost: {} as never,
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		},
		messages: {
			appendAndEmit: ((messages: Row[]) => {
				upsert(storedRows, messages)
			}) as never,
			emitHookMessage: ((message: Row) => {
				upsert(storedRows, [message])
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: "task-tcpub01" }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId: string) => {
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writerId as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "tcpub01-test-authorize" }),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		getLaunchedBackgroundJobIds: () => [],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return { coordinator, storedRows, completionCommitCount: () => completionCommitCount }
}

describe("TODC-01-C1 W3 — a COMMIT must finalize the live completion row", () => {
	it("C1 (control) — a plain abort neither commits nor authorizes a live completion row", async () => {
		const harness = makeCoordinatorHarness()

		await harness.coordinator.handleSessionEvent(agentEvent(assistantText()))
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))
		// The runtime abort races content_end: the finalized terminal row is
		// never emitted, but the attempt WAS seen at content_start.
		await harness.coordinator.handleSessionEvent(agentEvent(done("aborted")))

		const completions = harness.storedRows.filter((row) => row.say === "completion_result")
		expect(completions).toHaveLength(1)
		expect(completions[0].text).toBe(SUMMARY)

		// MEASURED CONTROL against the CURRENT source: a plain
		// `done(reason:"aborted")` does NOT commit the completed phase, so
		// nothing may claim authority. The incident's commit (writer
		// `session-event-turn-complete-completed`, 10:06:44.392Z — 30 ms after
		// the abort) therefore came from a seam this witness does not reach:
		// the completion-authority release of the deferred barrier, whose
		// message-publication boundary the archive does not observe.
		expect(harness.completionCommitCount()).toBe(0)
		// The accepted payload survives as the PARTIAL placeholder: the abort
		// neither discards it nor manufactures a successful completion.
		expect(completions[0].partial).toBe(true)
		expect(completions[0].isAuthoritativelyCompletedResult).toBeUndefined()
	})
})
