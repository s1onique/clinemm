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
	({ type: "agent_event", payload: { sessionId: SESSION, event } }) as unknown as CoreSessionEvent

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
	/**
	 * The INCUMBENT BCB01 authority predicates, mutable so a witness can make
	 * an obligation genuinely arrive/disappear through the production
	 * providers rather than by injecting barrier state.
	 */
	gates: {
		unconsumed: number
		pendingPrompts: number
		ownedJobsRunning: number
		/** Authoritative containment classification, exactly as SdkController wires it. */
		jobStates: Record<string, string>
		jobOwners: Record<string, string | undefined>
		/** The Elm completion-authority verdict for the next consult. */
		elmHold: boolean
	}
	/** Every actual publication operation the coordinator performed. */
	publications: {
		appends: number
		hookUpdates: number
		appendedRows: Row[][]
		hookRows: Row[]
	}
	/** Every terminal-phase write, in order, with its production writer id. */
	phaseWrites: { phase: string; writerId: string }[]
	currentPhase: () => string | undefined
	setRunningCalls: boolean[]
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
	const gates: CoordinatorHarness["gates"] = {
		unconsumed: 0,
		pendingPrompts: 0,
		ownedJobsRunning: 0,
		jobStates: {},
		jobOwners: {},
		elmHold: false,
	}
	const publications: CoordinatorHarness["publications"] = {
		appends: 0,
		hookUpdates: 0,
		appendedRows: [],
		hookRows: [],
	}
	const phaseWrites: CoordinatorHarness["phaseWrites"] = []
	const setRunningCalls: boolean[] = []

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
			setRunning: ((running: boolean) => {
				setRunningCalls.push(running)
			}) as never,
		},
		messages: {
			appendAndEmit: ((messages: Row[]) => {
				publications.appends += 1
				publications.appendedRows.push(messages.map((m) => ({ ...m })))
				upsert(storedRows, messages)
			}) as never,
			emitHookMessage: ((message: Row) => {
				publications.hookUpdates += 1
				publications.hookRows.push({ ...message })
				upsert(storedRows, [message])
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: "task-tcpub01" }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId: string) => {
			phaseWrites.push({ phase, writerId })
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writerId as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () =>
			gates.elmHold
				? ({ kind: "hold", reason: "tcpub01-test-hold", holdReasons: ["tcpub01-test-hold"] } as const)
				: ({ kind: "authorize", reason: "tcpub01-test-authorize" } as const),
		// The authoritative containment inputs, wired exactly as SdkController
		// wires them — the same owner-scoped classifier the completion
		// authority consults at both the C10 and the deferred-commit boundary.
		getBackgroundCommandJobStates: () => gates.jobStates,
		getBackgroundCommandJobOwners: () => gates.jobOwners,
		hasRunningBackgroundJobForOwner: () => gates.ownedJobsRunning > 0,
		getUnconsumedOwnedTerminalResultCount: () => gates.unconsumed,
		getPendingPromptCount: () => ({ available: true as const, count: gates.pendingPrompts }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		getLaunchedBackgroundJobIds: () => [],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		storedRows,
		completionCommitCount: () => completionCommitCount,
		gates,
		publications,
		phaseWrites,
		currentPhase: () => tracker.currentPhase,
		setRunningCalls,
	}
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

// ───────────────────────────────────────────────────────────────────────
// W1 — the MISSING committed transition: a deferred completion that is
// legitimately released by the incumbent barrier and then COMMITS.
//
// The trajectory is driven entirely through production seams:
//   * the completion payload arrives as a real `content_start` event (the
//     translator sets `attemptCompletionSeen` itself — nothing here sets a
//     terminal-response marker by hand);
//   * the deferral is registered by the C10 barrier's OWN hold branch,
//     because the incumbent BCB01 predicate reports an owned terminal result
//     the model has not observed yet;
//   * the release is the incumbent `reevaluateDeferredCompletionBarrier`.
// ───────────────────────────────────────────────────────────────────────

const completionRows = (rows: readonly Row[]): Row[] => rows.filter((row) => row.say === "completion_result")

describe("TODC-01-C1-A1 W1 — deferred completion: authority, phase and publication", () => {
	it("R1 — a DEFERRED completion that later COMMITS publishes a FINALIZED authoritative row", async () => {
		const harness = makeCoordinatorHarness()

		// 1. Completion payload submitted. The translator publishes the
		//    PARTIAL placeholder at `content_start`; that is the production
		//    behaviour D5 already pins, and it is NOT manufactured here.
		await harness.coordinator.handleSessionEvent(agentEvent(assistantText()))
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))

		const beforeDeferral = completionRows(harness.storedRows)
		expect(beforeDeferral).toHaveLength(1)
		expect(beforeDeferral[0].text).toBe(SUMMARY)
		expect(beforeDeferral[0].partial).toBe(true)

		// 2. Completion legitimately DEFERRED. An owned terminal result exists
		//    that the model has not observed yet, so the C10 publication filter
		//    applies to the FINALIZED row the completion tool now emits.
		harness.gates.unconsumed = 1
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))

		// The finalized row never reached the live store: the filter removed it.
		const afterEnd = completionRows(harness.storedRows)
		expect(afterEnd).toHaveLength(1)
		expect(afterEnd[0].partial).toBe(true)

		// 3. The turn-end completion attempt is HELD by the barrier's own
		//    registration branch (deferred, not accepted, not refused).
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))

		// Exact completion-attempt identity.
		const barrier = harness.coordinator.getCurrentDeferredCompletionBarrier()
		expect(barrier?.sessionId).toBe(SESSION)
		expect(barrier?.taskId).toBe("task-tcpub01")
		expect(harness.completionCommitCount()).toBe(0)
		expect(harness.currentPhase()).not.toBe("completed")

		// 4. The held obligation resolves (the terminal fact is observed). The
		//    INCUMBENT release path re-evaluates the barrier.
		harness.gates.unconsumed = 0
		await harness.coordinator.reevaluateDeferredCompletionBarrier()

		// 5. Authority AUTHORIZED the completion: exactly one semantic
		//    completion commit, written by the production deferred writer.
		expect(harness.completionCommitCount()).toBe(1)
		expect(harness.currentPhase()).toBe("completed")
		expect(harness.phaseWrites.at(-1)?.writerId).toBe("session-event-turn-complete-completed")
		expect(harness.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

		// 6. The published row. The completion COMMITTED, so the accepted
		//    payload must present as a FINALIZED authoritative row — exactly
		//    the semantics the restored projection already gives it (D5-R).
		const published = completionRows(harness.storedRows)
		expect(published).toHaveLength(1)
		expect(published[0].text).toBe(SUMMARY)
		expect(published[0].partial).toBe(false)
		expect(published[0].isAuthoritativelyCompletedResult).toBe(true)
	})
})

// ───────────────────────────────────────────────────────────────────────
// W2 — containment and recoverability discriminator.
//
// All three arms are driven through the INCUMBENT completion authority only:
// the C10 hold predicate, the owner-scoped containment classifier
// (`getBackgroundCommandJobStates` / `getBackgroundCommandJobOwners`, wired
// exactly as SdkController wires them) and `reevaluateDeferredCompletionBarrier`.
// ───────────────────────────────────────────────────────────────────────
describe("TODC-01-C1-A1 W2 — containment and recoverability", () => {
	const OWN_JOB = "J-c1a1-containment"

	it("W2-A — an observable but NOT-yet-observed terminal result DEFERS completion", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))

		harness.gates.unconsumed = 1
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))

		// Deferred by the held-obligation conjunct, not refused.
		expect(harness.completionCommitCount()).toBe(0)
		expect(harness.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

		// The fact becomes OBSERVED → the incumbent release authorizes it.
		harness.gates.unconsumed = 0
		await harness.coordinator.reevaluateDeferredCompletionBarrier()

		expect(harness.completionCommitCount()).toBe(1)
		expect(harness.currentPhase()).toBe("completed")
	})

	it("W2-B — an already-observed result with UNRESOLVED containment cannot be released by observation", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))

		// The terminal result was already observed (nothing left to observe) …
		harness.gates.unconsumed = 0
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))

		// … but the process group was NEVER proven gone.
		harness.gates.jobStates = { [OWN_JOB]: "containment_failed" }
		harness.gates.jobOwners = { [OWN_JOB]: SESSION }

		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))
		expect(harness.completionCommitCount()).toBe(0)
		expect(harness.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

		// The runtime can re-prescribe observation as often as it likes: the
		// guard is NOT an observation obligation, so no amount of re-evaluation
		// resolves it. This is the honest discriminator for arm B.
		for (let attempt = 0; attempt < 3; attempt += 1) {
			await harness.coordinator.reevaluateDeferredCompletionBarrier()
		}
		expect(harness.completionCommitCount()).toBe(0)
		expect(harness.currentPhase()).not.toBe("completed")
		// The unresolved containment authority is CONSERVED, never silently
		// removed by termination or by repeated re-evaluation.
		expect(harness.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		// And the accepted payload is not presented as an authoritative result.
		const rows = completionRows(harness.storedRows)
		expect(rows.every((row) => row.isAuthoritativelyCompletedResult === undefined)).toBe(true)
	})

	it("W2-C — containment subsequently PROVEN gone releases the held completion", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))

		harness.gates.jobStates = { [OWN_JOB]: "containment_failed" }
		harness.gates.jobOwners = { [OWN_JOB]: SESSION }
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))
		expect(harness.completionCommitCount()).toBe(0)

		// The postcondition is finally proven: the job is gone.
		harness.gates.jobStates = { [OWN_JOB]: "gone" }
		await harness.coordinator.reevaluateDeferredCompletionBarrier()

		expect(harness.completionCommitCount()).toBe(1)
		expect(harness.currentPhase()).toBe("completed")
		const rows = completionRows(harness.storedRows)
		expect(rows).toHaveLength(1)
		expect(rows[0].partial).toBe(false)
		expect(rows[0].isAuthoritativelyCompletedResult).toBe(true)
	})
})

// ───────────────────────────────────────────────────────────────────────
// W3 — restoration counterfactual.
//
// The restored projection is the INCUMBENT one (`sdkMessagesToClineMessages`
// over the durable transcript). It is compared with the live projection the
// exercises above actually produced, per disposition. A generic tool
// acknowledgment is never treated as completion authority: only the
// authoritative marker is.
// ───────────────────────────────────────────────────────────────────────
const persistedTurn = () => [
	{ role: "user", content: [{ type: "text", text: "drive the task to completion" }] },
	{ role: "assistant", content: [{ type: "text", text: "Here is the final report." }] },
	{
		role: "assistant",
		content: [{ type: "tool_use", id: "tc-tcpub01-submit", name: "submit_and_exit", input: { summary: SUMMARY } }],
	},
	{
		role: "user",
		content: [{ type: "tool_result", tool_use_id: "tc-tcpub01-submit", content: [{ type: "text", text: "acknowledged" }] }],
	},
]

const restoredCompletions = (): Row[] =>
	(sdkMessagesToClineMessages(persistedTurn() as never, new MessageIdMinter()) as unknown as Row[]).filter(
		(row) => row.say === "completion_result",
	)

describe("TODC-01-C1-A1 W3 — live versus restored projection per disposition", () => {
	it("W3-1 — genuinely AUTHORIZED completion agrees across live and restored", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))

		expect(harness.completionCommitCount()).toBe(1)
		const live = completionRows(harness.storedRows)
		const restored = restoredCompletions()
		expect(live).toHaveLength(1)
		expect(restored).toHaveLength(1)
		expect(live[0].partial).toBe(restored[0].partial)
		expect(live[0].isAuthoritativelyCompletedResult).toBe(restored[0].isAuthoritativelyCompletedResult)
	})

	it("W3-2 — DEFERRED then AUTHORIZED completion agrees across live and restored", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))
		harness.gates.unconsumed = 1
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))
		harness.gates.unconsumed = 0
		await harness.coordinator.reevaluateDeferredCompletionBarrier()

		expect(harness.completionCommitCount()).toBe(1)
		const live = completionRows(harness.storedRows)
		const restored = restoredCompletions()
		expect(live[0].partial).toBe(restored[0].partial)
		expect(live[0].isAuthoritativelyCompletedResult).toBe(restored[0].isAuthoritativelyCompletedResult)
	})

	it("W3-3 — a REFUSED completion withholds live authority (a tool acknowledgment is not authority)", async () => {
		const harness = makeCoordinatorHarness()
		harness.gates.elmHold = true
		await harness.coordinator.handleSessionEvent(agentEvent(completionStart()))
		await harness.coordinator.handleSessionEvent(agentEvent(completionEnd()))
		await harness.coordinator.handleSessionEvent(agentEvent(done("completed")))

		// Refused: the authority held, so nothing committed and no marker exists.
		expect(harness.completionCommitCount()).toBe(0)
		expect(harness.currentPhase()).not.toBe("completed")
		const live = completionRows(harness.storedRows)
		expect(live).toHaveLength(1)
		// The durable transcript DOES carry the tool_result "acknowledged", yet
		// the live projection withholds completion authority: the refusal is
		// conserved, so an acknowledgment is not mistaken for authority.
		expect(live[0].isAuthoritativelyCompletedResult).toBeUndefined()
	})

	it("W3-4 — an abort with NO completion payload manufactures nothing", async () => {
		const harness = makeCoordinatorHarness()
		await harness.coordinator.handleSessionEvent(agentEvent(assistantText()))
		await harness.coordinator.handleSessionEvent(agentEvent(done("aborted")))

		expect(completionRows(harness.storedRows)).toHaveLength(0)
		expect(harness.completionCommitCount()).toBe(0)
	})
})
