/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4 — Panel A residual
 * correspondence witness (D02 / D13): the ACCEPTED completion report carries
 * the authoritative TASK timing, in the observed phase -> capture -> accepted
 * row order, and a NON-authorizing verdict publishes NO footer at all.
 *
 * WHAT IS REAL (nothing here re-implements a production algorithm)
 *   - `TaskTelemetryTracker` + `TurnStateTracker` -> the REAL OBS05 accounting,
 *     driven by the injected MONOTONIC clock (exact synthetic chronology), and
 *     fed by the coordinator's OWN phase commits.
 *   - `SdkSessionEventCoordinator.handleSessionEvent` -> the REAL event
 *     pipeline: `content_end` -> `done`.
 *   - `checkElmCompletionAuthority` -> the REAL C10 authority gate. Only an
 *     AUTHORIZE verdict reaches the commit effect; HOLD / FAILURE suppress it.
 *   - `captureTerminalTaskTimingForTracker` -> the ONE shared production
 *     composition. Its wall clock is read EXACTLY ONCE at the publication
 *     boundary.
 *   - `openTaskWorkLedgerBinding` -> the REAL TWL binding + compiled Elm kernel.
 *   - `resolveTerminalTelemetryReportForSession` -> the REAL production
 *     resolver (never injected).
 *
 * SYNTHETIC chronology + REAL_PRODUCTION_SEAM. Not LIVE.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import type { ElmCompletionAuthorityDecision } from "../completion-authority-elm-authority"
import { readUiMessages, taskDirPath } from "../legacy-state-reader"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkTaskControlCoordinator, type SdkTaskControlCoordinatorOptions } from "../sdk-task-control-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import { createTaskProxy, type TaskProxy } from "../task-proxy"
import { TaskTelemetryTracker } from "../task-telemetry-tracker"
import { bindSessionExecutionPolicy, clearSessionExecutionPolicy } from "../task-work-ledger/activation-policy"
import {
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { captureTerminalTaskTimingForTracker } from "../task-work-ledger/terminal-task-timing"
import { TWL_TERMINAL_TELEMETRY_FOOTER_HEADING } from "../task-work-ledger/terminal-telemetry-report"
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

// The real `SdkMessageCoordinator` imports the webview bridge; the bridge is not
// part of this witness (the persisted bytes are persisted where the real reader
// reads them), so only the OUTBOUND push is stubbed.
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

const SESSION_ID = "SESSION-C4-PANEL-A-COMPLETION"
const TASK_ID = "TASK-C4-PANEL-A-COMPLETION"
const TASK_STARTED_MS = 1_800_000_000_000
const MODEL_AUTHORED_REPORT = "Shipped the timing correspondence witness.\n\n- bounded\n- additive"

/** The injected MONOTONIC clock the real OBS05 accountant reads. */
class MonotonicClock {
	private current: number
	constructor(start = 0) {
		this.current = start
	}
	readonly now = (): number => this.current
	advance(ms: number): void {
		this.current += ms
	}
}

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "c4-panel-a-"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/**
 * Test-only writer tag. The production `TurnStateWriterId` union is closed and
 * deliberately has no test member; the tracker only records this tag for
 * provenance, so the identity function keeps the call sites readable.
 */
function testWriterId(id: string): string {
	return id
}

/**
 * The harness drives the REAL `TurnStateTracker`. The production writer-id
 * union is closed and has no test member, so the harness surface accepts any
 * writer tag; the tracker records it for provenance only and the phase it
 * commits is the real one.
 */
type HarnessTurnState = Omit<TurnStateTracker, "setWithWriter"> & {
	setWithWriter(
		phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
		anchorTs?: Parameters<TurnStateTracker["setWithWriter"]>[1],
		options?: { writerId?: string },
	): ReturnType<TurnStateTracker["setWithWriter"]>
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly telemetry: TaskTelemetryTracker
	readonly turnState: HarnessTurnState
	readonly emitted: ClineMessage[]
	/** OBSERVED order of the load-bearing boundary crossings. */
	readonly order: string[]
	readonly captureClockReads: () => number
	/** The injected MONOTONIC clock the real OBS05 accountant reads. */
	readonly monotonic: MonotonicClock
	/** The committed ledger REVISION at Admission — the settlement baseline. */
	readonly committedRevision: () => number
	/** The REAL production message store (real coordinator + real MessageStateHandler). */
	readonly store: SdkMessageCoordinator
	/** The rows the REAL message store holds for this task, in store order. */
	readonly persistedRows: () => ClineMessage[]
	/** Commit against the LIVE ledger binding of this session. */
	advanceLiveLedger: (reason: string) => Promise<number>
	setElmDecision: (decision: ElmCompletionAuthorityDecision) => void
	setPendingPromptCount: (count: number) => void
}

/**
 * The production TWL binding, the REAL tracker pair, and the REAL coordinator.
 *
 * `captureTerminalTaskTiming` is the ONE shared production composition — the
 * same function the production controller calls — fed the REAL tracker and an
 * injected wall clock, so the witness cannot construct a timing itself.
 */
async function makeHarness(opts: { nonTerminal?: boolean } = {}): Promise<Harness> {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	const binding = await openTaskWorkLedgerBinding({
		enabled: true,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		objective: "qualify the accepted-completion timing correspondence",
		// A non-terminal witness uses an UNSATISFIED condition, so the real
		// kernel legitimately keeps the ledger open.
		completionCondition: opts.nonTerminal ? `structure:${reportPath}:| R1 | ok || R2 | ok |` : `exists:${reportPath}`,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	expect(binding).not.toBeNull()
	await binding!.verifyItem("root")
	const completion = await binding!.coordinator.evaluateCompletion()
	if (opts.nonTerminal) {
		expect(completion.kind).not.toBe("committed")
		expect(binding!.coordinator.model().status.kind).not.toBe("terminal")
	} else {
		expect(binding!.coordinator.model().status.kind).toBe("terminal")
	}

	const monotonic = new MonotonicClock()
	const telemetry = new TaskTelemetryTracker(monotonic.now)
	const minter = new MessageIdMinter()
	const turnState = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	// The incumbent lifecycle owner feeds the REAL OBS05 accountant.
	turnState.subscribe((phase, anchorTs) => {
		telemetry.observeTurnPhase(phase, anchorTs)
	})
	telemetry.startTask(SESSION_ID, TASK_STARTED_MS)

	const emitted: ClineMessage[] = []
	const order: string[] = []
	let captureClockReads = 0
	let elmDecision: ElmCompletionAuthorityDecision = { kind: "authorize", reason: "c4-panel-a-authorize" }
	let pendingPromptCount = 0

	// THE REAL MESSAGE STORE: a real `TaskProxy` (real `MessageStateHandler`) and
	// the real production `SdkMessageCoordinator`. Every published row is
	// written through the REAL store path (`appendAndEmit` -> `appendMessages`
	// -> `MessageStateHandler.addMessages`, upserting by `ts`), and the promoted
	// completion row travels the REAL update channel (`emitHookMessage`).
	const storeTask = createTaskProxy(
		TASK_ID,
		async () => {},
		async () => {},
	)
	const store = new SdkMessageCoordinator({ getTask: () => storeTask })

	const options = {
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
		messages: {
			appendAndEmit: ((msgs: unknown[], event: unknown) => {
				for (const m of msgs as ClineMessage[]) emitted.push(m)
				store.appendAndEmit(msgs as ClineMessage[], event as never)
			}) as never,
			emitHookMessage: (m: ClineMessage) => {
				emitted.push(m)
				store.emitHookMessage(m)
			},
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
			writerId: Parameters<TurnStateTracker["setWithWriter"]>[2] extends { writerId?: infer W } ? W : never,
		) => {
			if (phase === "completed") order.push("phase:completed")
			return turnState.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "c4-panel-a-writer") as never })
		}) as never,
		getTurnPhase: () => turnState.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => elmDecision,
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true as const, count: pendingPromptCount }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		getLaunchedBackgroundJobIds: () => [],
		// DELIBERATELY OMITTED: `resolveTerminalTelemetryReport` (production
		// default). The coordinator must use its own production resolver.
		captureTerminalTaskTiming: (subject: string) =>
			captureTerminalTaskTimingForTracker(telemetry, subject, () => {
				captureClockReads += 1
				order.push("capture")
				return TASK_STARTED_MS + monotonic.now()
			}),
	} as unknown as SdkSessionEventCoordinatorOptions

	const coordinator = new SdkSessionEventCoordinator(options)

	return {
		coordinator,
		telemetry,
		turnState: turnState as unknown as HarnessTurnState,
		emitted,
		order,
		monotonic,
		store,
		persistedRows: () => storeTask.messageStateHandler.getClineMessages(),
		advanceLiveLedger: async (reason: string) => {
			await binding!.coordinator.cancel(reason)
			return binding!.coordinator.model().revision
		},
		committedRevision: () => binding!.coordinator.model().revision,
		captureClockReads: () => captureClockReads,
		setElmDecision(decision: ElmCompletionAuthorityDecision) {
			elmDecision = decision
		},
		setPendingPromptCount(count: number) {
			pendingPromptCount = count
		},
	}
}

const agentEvent = (event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId: SESSION_ID, event: event as never } }) as CoreSessionEvent

/** The completion tool's `content_start` — emits the PARTIAL row. */
async function driveContentStart(h: Harness, resultText: string, turnId = "turn-1"): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent({
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: `tc-${turnId}-submit`,
			input: { result: resultText },
		}),
	)
}

/** The completion tool's `content_end` — the canonical completion publication. */
async function driveContentEnd(h: Harness, resultText: string, turnId = "turn-1"): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent({
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: `tc-${turnId}-submit`,
			input: { result: resultText },
		}),
	)
}

/** The turn-end event — the C10 completion-commit barrier + Elm authority gate. */
async function driveDone(h: Harness, resultText: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent({ type: "done", reason: "completed", text: resultText, iterations: 1 }))
}

function countFooters(markdown: string): number {
	return markdown.split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
}

/** The finalized completion row as the host published it. */
function finalizedCompletionRow(h: Harness): ClineMessage | undefined {
	return [...h.emitted].reverse().find((m) => m.say === "completion_result" && m.partial !== true)
}

describe("C4 Panel A — accepted C10 completion carries real timing (D02/D13)", () => {
	it("publishes positive subject-bound timing in the observed phase -> capture -> row order", async () => {
		const h = await makeHarness()
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-a-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		expect(finalizedCompletionRow(h)).toBeDefined()
		const publishedTs = finalizedCompletionRow(h)!.ts

		// Exact synthetic chronology: the real OBS05 accountant accrues the
		// time between the phase commits driven by the coordinator itself.
		h.monotonic.advance(1_250)
		await driveDone(h, MODEL_AUTHORED_REPORT)

		const promoted = finalizedCompletionRow(h)
		expect(promoted).toBeDefined()
		expect(promoted!.isAuthoritativelyCompletedResult).toBe(true)
		// ROW IDENTITY: the SAME published row is promoted in place.
		expect(promoted!.ts).toBe(publishedTs)

		const report = promoted!.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(countFooters(report!.markdown)).toBe(1)

		// SUBJECT identity: the timing names THIS subject, not another.
		expect(report!.sessionId).toBe(SESSION_ID)
		const timing = report!.taskTiming
		expect(timing).toBeDefined()
		expect(timing!.scope).toBe("task")
		expect(timing!.taskId).toBe(SESSION_ID)
		expect(timing!.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())

		// THE DISCRIMINATING ASSERTION: the observation is POSITIVE (an
		// as-of-report observation of the authoritative OBS05 accounting
		// accrued by the real lifecycle owner), not merely "not unavailable".
		expect(timing!.durationAvailability).toBe("available")
		expect(timing!.duration).toEqual({
			elapsedMs: 1_250,
			activeMs: 1_250,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		// The rendered footer carries the same measured quantity.
		expect(report!.markdown).toContain("active 1s 250ms")

		// The capture clock was read EXACTLY ONCE at the publication boundary.
		expect(h.captureClockReads()).toBe(1)

		// OBSERVED boundary order: the phase commit precedes the capture.
		expect(h.order.indexOf("phase:completed")).toBeGreaterThanOrEqual(0)
		expect(h.order.indexOf("capture")).toBeGreaterThan(h.order.indexOf("phase:completed"))

		// The MODEL'S BYTES and the row identity are unchanged.
		expect(promoted!.text).toBe(MODEL_AUTHORED_REPORT)
		expect(promoted!.text).not.toContain(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING)
	})

	it("publishes NO footer when the Elm authority HOLDS the completion", async () => {
		const h = await makeHarness()
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-a-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		h.setElmDecision({ kind: "hold", reason: "c4-panel-a-hold", holdReasons: ["active_run"] })

		await driveDone(h, MODEL_AUTHORED_REPORT)

		// The commit effect was suppressed: no authoritative row, no footer.
		expect(h.emitted.find((m) => m.isAuthoritativelyCompletedResult === true)).toBeUndefined()
		expect(h.emitted.some((m) => m.terminalTelemetryReport !== undefined)).toBe(false)
		expect(h.captureClockReads()).toBe(0)
	})

	it("publishes NO footer when the Elm authority FAILS", async () => {
		const h = await makeHarness()
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-a-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		h.setElmDecision({
			kind: "failure",
			reason: "c4-panel-a-failure",
			classification: "elm_authority_unavailable",
		})

		await driveDone(h, MODEL_AUTHORED_REPORT)

		expect(h.emitted.find((m) => m.isAuthoritativelyCompletedResult === true)).toBeUndefined()
		expect(h.emitted.some((m) => m.terminalTelemetryReport !== undefined)).toBe(false)
		expect(h.captureClockReads()).toBe(0)
	})

	it("publishes NO footer while a prompt is pending (completion held)", async () => {
		const h = await makeHarness()
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-a-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		h.setPendingPromptCount(1)

		await driveDone(h, MODEL_AUTHORED_REPORT)

		expect(h.emitted.find((m) => m.isAuthoritativelyCompletedResult === true)).toBeUndefined()
		expect(h.emitted.some((m) => m.terminalTelemetryReport !== undefined)).toBe(false)
		expect(h.captureClockReads()).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// PANEL B — D03/D13 cancellation: the canonical cancelled/aborted row carries
// a POSITIVE subject-bound OBS05 capture, and later parked/resumed intervals
// cannot mutate the earlier report.
// ---------------------------------------------------------------------------

/** A ledger that stays NON-terminal, so cancellation is genuinely incomplete. */
function openNonTerminalBinding() {
	const reportPath = join(sessionsDir, "nonterminal.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	return openTaskWorkLedgerBinding({
		enabled: true,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		objective: "qualify the cancelled-outcome timing correspondence",
		// The condition the host evaluates is NOT satisfied: the real kernel
		// refuses the completion, so the ledger is legitimately non-terminal.
		completionCondition: `structure:${reportPath}:| R1 | ok || R2 | ok |`,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
}

interface CancelHarness {
	readonly control: SdkTaskControlCoordinator
	readonly emitted: ClineMessage[]
	readonly car: MonotonicClock
	readonly captureClockReads: () => number
	readonly order: string[]
}

function makeCancelControl(telemetry: TaskTelemetryTracker, car: MonotonicClock): CancelHarness {
	const emitted: ClineMessage[] = []
	const order: string[] = []
	let captureClockReads = 0

	const options = {
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: { abort: async () => {} },
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		},
		interactions: { clearPending: vi.fn() },
		messages: {
			appendAndEmit: (msgs: ClineMessage[]) => {
				for (const m of msgs) {
					if (m.ask === "resume_task") order.push("row:cancel")
					emitted.push(m)
				}
			},
			emitHookMessage: (m: ClineMessage) => emitted.push(m),
			finalizeMessagesForSave: (messages: ClineMessage[]) => messages,
		},
		taskHistory: {
			isLegacyTask: async () => false,
			getSessionStatus: async () => "completed",
			getClineMessages: async () => [],
		},
		taskOperationFence: { begin: () => 1, isCurrent: () => true } as never,
		getTask: () => undefined,
		setTask: vi.fn(),
		onAskResponse: async () => {},
		resetMessageTranslator: vi.fn(),
		postStateToWebview: async () => {},
		rebuilds: { runTaskTransition: vi.fn() } as never,
		clearTaskSettings: async () => {},
		setTurnPhase: vi.fn(),
		getTurnPhase: () => "streaming",
		raiseCancelFence: vi.fn(),
		// DELIBERATELY OMITTED: `resolveCancelledTerminalTelemetryReport`.
		captureTerminalTaskTiming: (subject: string) =>
			captureTerminalTaskTimingForTracker(telemetry, subject, () => {
				captureClockReads += 1
				order.push("capture")
				return TASK_STARTED_MS + car.now()
			}),
	} as unknown as SdkTaskControlCoordinatorOptions

	return {
		control: new SdkTaskControlCoordinator(options),
		emitted,
		car,
		captureClockReads: () => captureClockReads,
		order,
	}
}

/** The REAL OBS05 accountant + lifecycle owner, started for the SUBJECT. */
function makeTrackerClock(): { telemetry: TaskTelemetryTracker; turnState: HarnessTurnState; car: MonotonicClock } {
	const car = new MonotonicClock()
	const telemetry = new TaskTelemetryTracker(car.now)
	const turnState = new TurnStateTracker(new MessageIdMinter())
	turnState.subscribe((phase, anchorTs) => {
		telemetry.observeTurnPhase(phase, anchorTs)
	})
	telemetry.startTask(SESSION_ID, TASK_STARTED_MS)
	return { telemetry, turnState: turnState as unknown as HarnessTurnState, car }
}

describe("C4 Panel B — the cancelled/aborted row carries positive subject-bound timing (D03/D13)", () => {
	it("stamps the canonical cancel row with positive measured timing, captured once", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()
		expect(committed.status.kind).not.toBe("terminal")

		const { telemetry, turnState, car } = makeTrackerClock()
		turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-b-writer") })
		car.advance(2_000)

		const h = makeCancelControl(telemetry, car)
		await h.control.cancelTask()

		const cancelRow = h.emitted.find((m) => m.type === "ask" && m.ask === "resume_task")
		expect(cancelRow).toBeDefined()
		const report = cancelRow!.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report!.runtimeOutcome).toBe("aborted")
		expect(report!.availability).toBe("available")
		expect(report!.ledgerRevision).toBe(committed.revision)
		expect(report!.successfulCompletion).toBe(false)
		expect(report!.markdown).toContain("ledger not terminal")

		// The timing is POSITIVE and bound to the cancelled SUBJECT.
		const timing = report!.taskTiming
		expect(timing).toBeDefined()
		expect(timing!.scope).toBe("task")
		expect(timing!.taskId).toBe(SESSION_ID)
		expect(timing!.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(timing!.durationAvailability).toBe("available")
		expect(timing!.duration).toEqual({
			elapsedMs: 2_000,
			activeMs: 2_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})

		// Capture happened EXACTLY ONCE, at the cancellation boundary.
		expect(h.captureClockReads()).toBe(1)
		expect(h.order).toContain("capture")
		expect(countFooters(report!.markdown)).toBe(1)

		// The ledger was not mutated to manufacture a terminal report.
		expect(binding!.coordinator.model().revision).toBe(committed.revision)
	})

	it("a later parked/resumed interval cannot mutate the earlier report", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")

		const { telemetry, turnState, car } = makeTrackerClock()
		turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-b-writer") })
		car.advance(1_500)

		const h = makeCancelControl(telemetry, car)
		await h.control.cancelTask()

		const cancelRow = h.emitted.find((m) => m.type === "ask" && m.ask === "resume_task")!
		const report = cancelRow.terminalTelemetryReport!
		const reportBytes = JSON.stringify(report)
		const reportMarkdown = report.markdown
		expect(report.taskTiming?.duration).toEqual({
			elapsedMs: 1_500,
			activeMs: 1_500,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})

		// A LATER parked -> resumed interval on the SAME task accrues more
		// authoritative OBS05 time through the real lifecycle owner.
		car.advance(10_000)
		turnState.setWithWriter("awaiting_followup", undefined, { writerId: testWriterId("c4-panel-b-writer") })
		car.advance(5_000)
		turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-b-writer") })
		car.advance(1_000)

		// The LATER accounting really did move (positive witness that this is
		// not a vacuous comparison): a fresh capture sees the larger total.
		const fresh = captureTerminalTaskTimingForTracker(telemetry, SESSION_ID, () => TASK_STARTED_MS + car.now())
		expect(fresh?.duration?.elapsedMs).toBe(17_500)

		// ...and the EARLIER published report is byte-identical.
		expect(JSON.stringify(report)).toBe(reportBytes)
		expect(report.markdown).toBe(reportMarkdown)
		expect(report.taskTiming?.duration?.elapsedMs).toBe(1_500)
		expect(countFooters(report.markdown)).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// PANEL C — D04/D13 failure: the canonical ABNORMAL failure row carries
// subject-bound timing, and the timing publication changes neither the runtime
// outcome nor the Ledger settlement.
// ---------------------------------------------------------------------------

/** The host's own ABNORMAL terminal event (a genuinely terminal failure). */
async function driveErrorEvent(h: Harness, message: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent({ type: "error", error: new Error(message) }))
}

describe("C4 Panel C — the failed outcome carries subject-bound timing (D04/D13)", () => {
	it("stamps the canonical api_req_failed row with positive timing and leaves outcome and settlement unchanged", async () => {
		// A legitimately NON-terminal ledger, so the failure report is genuinely
		// incomplete and the settlement can be observed as UNCHANGED.
		const h = await makeHarness({ nonTerminal: true })
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-c-writer") })
		h.monotonic.advance(2_000)
		const settlementBefore = h.committedRevision()

		await driveErrorEvent(h, "provider exploded")

		const failureRow = h.emitted.find((m) => m.type === "ask" && m.ask === "api_req_failed")
		expect(failureRow).toBeDefined()
		const report = failureRow!.terminalTelemetryReport
		expect(report).toBeDefined()

		// The outcome is FAILED — not a completion and not a cancellation.
		expect(report!.runtimeOutcome).toBe("failed")
		expect(report!.availability).toBe("available")
		expect(report!.successfulCompletion).toBe(false)
		expect(report!.markdown).toContain("FAILED")
		expect(report!.markdown).toContain("incomplete telemetry")
		expect(countFooters(report!.markdown)).toBe(1)

		// SUBJECT-bound POSITIVE timing captured at the failure publication seam.
		const timing = report!.taskTiming
		expect(timing).toBeDefined()
		expect(timing!.scope).toBe("task")
		expect(timing!.taskId).toBe(SESSION_ID)
		expect(timing!.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(timing!.durationAvailability).toBe("available")
		expect(timing!.duration).toEqual({
			elapsedMs: 2_000,
			activeMs: 2_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(h.captureClockReads()).toBe(1)

		// The OUTCOME is unchanged: no completion authority was fabricated.
		expect(failureRow!.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(h.emitted.some((m) => m.say === "completion_result")).toBe(false)

		// The SETTLEMENT is unchanged: the ledger was not mutated.
		expect(h.committedRevision()).toBe(settlementBefore)
	})

	it("does not fabricate a terminal failure from a RECOVERABLE error", async () => {
		const h = await makeHarness({ nonTerminal: true })
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-c-writer") })

		await h.coordinator.handleSessionEvent(
			agentEvent({
				type: "error",
				error: new Error("1 tool call(s) failed: [run_commands]"),
				recoverable: true,
			}),
		)

		// No abnormal terminal row exists, so no timing is published at all.
		expect(h.emitted.some((m) => m.ask === "api_req_failed")).toBe(false)
		expect(h.emitted.some((m) => m.terminalTelemetryReport !== undefined)).toBe(false)
		expect(h.captureClockReads()).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// PANEL D — D05 continuation: the same task yields TWO distinct reports; the
// second timing is the CUMULATIVE OBS05 task accounting under unchanged
// semantics, and the FIRST report's metadata and Markdown stay byte-identical.
// ---------------------------------------------------------------------------

describe("C4 Panel D — a continuation yields a second distinct report with cumulative timing (D05)", () => {
	it("second report is cumulative; the first report's bytes stay identical", async () => {
		const h = await makeHarness()

		// ---- FIRST completion of the task ----
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-d-writer") })
		h.monotonic.advance(1_000)
		await driveContentStart(h, MODEL_AUTHORED_REPORT, "turn-1")
		await driveContentEnd(h, MODEL_AUTHORED_REPORT, "turn-1")
		await driveDone(h, MODEL_AUTHORED_REPORT)

		const firstAuthoritative = h.emitted.filter((m) => m.isAuthoritativelyCompletedResult === true)
		expect(firstAuthoritative).toHaveLength(1)
		const firstReport = firstAuthoritative[0].terminalTelemetryReport
		expect(firstReport).toBeDefined()
		expect(firstReport!.taskTiming?.duration).toEqual({
			elapsedMs: 1_000,
			activeMs: 1_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		const firstReportBytes = JSON.stringify(firstReport)
		const firstReportMarkdown = firstReport!.markdown

		// ---- CONTINUATION of the SAME task ----
		// `streaming` is an OBS05 CONTINUATION phase: it unfreezes the elapsed
		// clock while preserving the cumulative counters and the task start.
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-d-writer") })
		h.monotonic.advance(4_000)
		await driveContentStart(h, "Second report text.", "turn-2")
		await driveContentEnd(h, "Second report text.", "turn-2")
		await driveDone(h, "Second report text.")

		const authoritative = h.emitted.filter((m) => m.isAuthoritativelyCompletedResult === true)
		expect(authoritative).toHaveLength(2)
		const secondReport = authoritative[1].terminalTelemetryReport
		expect(secondReport).toBeDefined()

		// A DISTINCT report object with a DISTINCT capture anchor.
		expect(secondReport).not.toBe(firstReport)
		expect(secondReport!.taskTiming?.reportCapturedAt).not.toBe(firstReport!.taskTiming?.reportCapturedAt)

		// CUMULATIVE OBS05 task accounting: the same task's totals, not a
		// per-run delta. The task start anchor is unchanged.
		expect(secondReport!.taskTiming?.scope).toBe("task")
		expect(secondReport!.taskTiming?.taskId).toBe(SESSION_ID)
		expect(secondReport!.taskTiming?.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(secondReport!.taskTiming?.duration).toEqual({
			elapsedMs: 5_000,
			activeMs: 5_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(secondReport!.taskTiming!.duration!.elapsedMs).toBeGreaterThan(firstReport!.taskTiming!.duration!.elapsedMs)

		// The FIRST report's metadata and Markdown are byte-identical.
		expect(JSON.stringify(firstReport)).toBe(firstReportBytes)
		expect(firstReport!.markdown).toBe(firstReportMarkdown)
		expect(firstReport!.taskTiming?.duration?.elapsedMs).toBe(1_000)
		expect(countFooters(firstReport!.markdown)).toBe(1)
		expect(countFooters(secondReport!.markdown)).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// PANEL E — D06 identity / fence: a FOREIGN or STALE subject observation
// contributes NO anchor and NO duration, and it is the INCUMBENT SUBJECT
// MAPPING and the EXECUTION-EPOCH FENCE (not timestamp proximity) that
// discriminates.
// ---------------------------------------------------------------------------

const OTHER_SUBJECT = "SESSION-C4-PANEL-E-OTHER-SUBJECT"
const OTHER_TASK = "TASK-C4-PANEL-E-OTHER"

describe("C4 Panel E — subject identity and the execution-epoch fence (D06)", () => {
	it("a FOREIGN subject's observation contributes no anchor and no duration — even with an IDENTICAL task-start timestamp", () => {
		// Two REAL trackers, each bound to its OWN subject, each on its own
		// monotonic clock. The FOREIGN tracker is deliberately given the SAME
		// task-start timestamp as the subject, so timestamp proximity cannot
		// be the discriminator.
		const clockA = new MonotonicClock()
		const clockB = new MonotonicClock()
		const trackerA = new TaskTelemetryTracker(clockA.now)
		const trackerB = new TaskTelemetryTracker(clockB.now)
		trackerA.startTask(SESSION_ID, TASK_STARTED_MS)
		trackerB.startTask(OTHER_SUBJECT, TASK_STARTED_MS)
		trackerA.observeTurnPhase("streaming")
		trackerB.observeTurnPhase("streaming")
		clockA.advance(3_000)
		clockB.advance(9_000)

		// POSITIVE path: the OWN tracker supplies the subject's own timing.
		const own = captureTerminalTaskTimingForTracker(trackerA, SESSION_ID, () => TASK_STARTED_MS + 3_000)
		expect(own?.taskId).toBe(SESSION_ID)
		expect(own?.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(own?.duration).toEqual({
			elapsedMs: 3_000,
			activeMs: 3_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})

		// DISCRIMINATOR: the FOREIGN tracker, asked for THIS subject. The
		// incumbent subject mapping refuses, so NO anchor and NO duration
		// reach the report — even though its task-start timestamp is identical
		// and its elapsed total is larger.
		const foreign = captureTerminalTaskTimingForTracker(trackerB, SESSION_ID, () => TASK_STARTED_MS + 3_000)
		expect(foreign).toBeDefined()
		expect(foreign!.taskId).toBe(SESSION_ID)
		expect(foreign!.taskStartedAt).toBeNull()
		expect(foreign!.duration).toBeNull()
		expect(foreign!.durationAvailability).toBe("unavailable")
		// ...and the foreign tracker still answers for ITS OWN subject.
		const ownOfB = captureTerminalTaskTimingForTracker(trackerB, OTHER_SUBJECT, () => TASK_STARTED_MS + 9_000)
		expect(ownOfB?.taskStartedAt).toBe(new Date(TASK_STARTED_MS).toISOString())
		expect(ownOfB?.duration?.elapsedMs).toBe(9_000)
	})

	it("interleaved A/B trackers do not bleed into each other, and a rebind cannot lend the old subject a new task's start", () => {
		const clock = new MonotonicClock()
		const trackerA = new TaskTelemetryTracker(clock.now)
		const trackerB = new TaskTelemetryTracker(clock.now)
		trackerA.startTask(SESSION_ID, TASK_STARTED_MS)
		trackerB.startTask(OTHER_SUBJECT, TASK_STARTED_MS + 7_777)
		trackerA.observeTurnPhase("streaming")
		trackerB.observeTurnPhase("streaming")

		// Interleave: the two subjects accrue DIFFERENT totals on the SAME clock.
		clock.advance(1_000)
		trackerA.observeTurnPhase("awaiting_followup")
		clock.advance(2_000)
		trackerB.observeTurnPhase("awaiting_followup")
		clock.advance(4_000)

		const a = captureTerminalTaskTimingForTracker(trackerA, SESSION_ID, () => TASK_STARTED_MS + 7_000)
		const b = captureTerminalTaskTimingForTracker(trackerB, OTHER_SUBJECT, () => TASK_STARTED_MS + 7_000)
		// A: active 1000, waiting 6000. B: active 3000, waiting 4000.
		expect(a?.duration).toEqual({
			elapsedMs: 7_000,
			activeMs: 1_000,
			waitingMs: 6_000,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(b?.duration).toEqual({
			elapsedMs: 7_000,
			activeMs: 3_000,
			waitingMs: 4_000,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(a?.taskStartedAt).not.toBe(b?.taskStartedAt)

		// REBIND: the tracker is re-bound to a NEW task identity. The OLD
		// subject must not borrow the new task's start or duration.
		trackerA.startTask(OTHER_TASK, TASK_STARTED_MS + 50_000)
		const staleOld = captureTerminalTaskTimingForTracker(trackerA, SESSION_ID, () => TASK_STARTED_MS + 60_000)
		expect(staleOld?.taskId).toBe(SESSION_ID)
		expect(staleOld?.taskStartedAt).toBeNull()
		expect(staleOld?.duration).toBeNull()
		expect(staleOld?.durationAvailability).toBe("unavailable")
		// ...the new task gets its OWN identity and start.
		const rebound = captureTerminalTaskTimingForTracker(trackerA, OTHER_TASK, () => TASK_STARTED_MS + 60_000)
		expect(rebound?.taskStartedAt).toBe(new Date(TASK_STARTED_MS + 50_000).toISOString())
	})

	it("the EXECUTION-EPOCH FENCE excludes a stale phase write (not timestamp proximity)", () => {
		const fence = 7
		// POSITIVE CONTROL: the SAME write at the CURRENT epoch is accepted.
		const clock2 = new MonotonicClock()
		const tracker2 = new TaskTelemetryTracker(clock2.now, () => fence)
		tracker2.startTask(SESSION_ID, TASK_STARTED_MS)
		tracker2.observeTurnPhase("streaming", undefined, 7)
		clock2.advance(1_000)
		tracker2.observeTurnPhase("awaiting_followup", undefined, 7)
		clock2.advance(1_000)
		const accepted = captureTerminalTaskTimingForTracker(tracker2, SESSION_ID, () => TASK_STARTED_MS + 2_000)
		expect(accepted?.duration).toEqual({
			elapsedMs: 2_000,
			activeMs: 1_000,
			waitingMs: 1_000,
			unknownMs: 0,
			coverage: "complete",
		})

		// DISCRIMINATOR: a STALE execution-epoch write is EXCLUDED by the fence.
		const clock = new MonotonicClock()
		const tracker = new TaskTelemetryTracker(clock.now, () => fence)
		tracker.startTask(SESSION_ID, TASK_STARTED_MS)
		tracker.observeTurnPhase("streaming", undefined, 7)
		clock.advance(1_000)
		tracker.observeTurnPhase("awaiting_followup", undefined, 3) // stale epoch
		clock.advance(1_000)
		const excluded = captureTerminalTaskTimingForTracker(tracker, SESSION_ID, () => TASK_STARTED_MS + 2_000)
		// The interval stayed ACTIVE (the stale write did not reopen the accounting).
		expect(excluded?.duration).toEqual({
			elapsedMs: 2_000,
			activeMs: 2_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
	})
})

// ---------------------------------------------------------------------------
// PANEL F — D10 availability: the TWL-off branch emits NO footer and NO
// structured report (even when a valid timing exists); the required-but-
// unavailable branch stays EXPLICITLY unavailable; and the timing is
// INDEPENDENT of the Ledger accounting — it never changes its counts/outcome.
// ---------------------------------------------------------------------------

const OFF_SESSION = "SESSION-C4-PANEL-F-TWL-OFF"
const REQUIRED_UNAVAILABLE_SESSION = "SESSION-C4-PANEL-F-REQUIRED-UNAVAILABLE"

/** A valid, subject-bound timing observation for `subject`. */
function capturedTimingFor(subject: string, elapsedMs: number) {
	const clock = new MonotonicClock()
	const tracker = new TaskTelemetryTracker(clock.now)
	tracker.startTask(subject, TASK_STARTED_MS)
	tracker.observeTurnPhase("streaming")
	clock.advance(elapsedMs)
	return captureTerminalTaskTimingForTracker(tracker, subject, () => TASK_STARTED_MS + elapsedMs)
}

describe("C4 Panel F — availability branches and timing independence (D10)", () => {
	afterEach(() => {
		clearSessionExecutionPolicy(OFF_SESSION)
		clearSessionExecutionPolicy(REQUIRED_UNAVAILABLE_SESSION)
	})

	it("TWL POSITIVELY OFF emits NO footer and NO structured report — even with a valid timing", () => {
		bindSessionExecutionPolicy(OFF_SESSION, {
			taskWorkLedger: { enabled: false, source: "disabled_default" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationProfile: { profile: "none", source: "disabled_default" },
			providerId: null,
			modelId: null,
		})

		// No timing at all: positively OFF publishes nothing.
		expect(resolveTerminalTelemetryReportForSession(OFF_SESSION, "completed")).toBeUndefined()

		// A perfectly valid, subject-bound timing must NOT resurrect a report
		// (no new timing feature when TWL is off).
		const timing = capturedTimingFor(OFF_SESSION, 2_000)
		expect(timing?.duration?.elapsedMs).toBe(2_000)
		expect(resolveTerminalTelemetryReportForSession(OFF_SESSION, "completed", undefined, timing)).toBeUndefined()
		expect(resolveTerminalTelemetryReportForSession(OFF_SESSION, "aborted", undefined, timing)).toBeUndefined()
		expect(resolveTerminalTelemetryReportForSession(OFF_SESSION, "failed", undefined, timing)).toBeUndefined()
	})

	it("a required-but-unavailable ledger stays EXPLICITLY unavailable — never zero — with timing independently attributable", () => {
		bindSessionExecutionPolicy(REQUIRED_UNAVAILABLE_SESSION, {
			taskWorkLedger: { enabled: true, source: "environment" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationProfile: { profile: "none", source: "disabled_default" },
			providerId: null,
			modelId: null,
		})

		const bare = resolveTerminalTelemetryReportForSession(REQUIRED_UNAVAILABLE_SESSION, "completed")
		expect(bare).toBeDefined()
		expect(bare!.availability).toBe("unavailable")
		expect(bare!.counts).toBeNull()
		expect(bare!.ledgerRevision).toBeNull()
		expect(bare!.markdown).toContain("this is NOT zero")

		// The timing is INDEPENDENTLY attributable: the Ledger stays
		// unavailable while the measured task timing is reported.
		const timing = capturedTimingFor(REQUIRED_UNAVAILABLE_SESSION, 3_000)
		const withTiming = resolveTerminalTelemetryReportForSession(REQUIRED_UNAVAILABLE_SESSION, "completed", undefined, timing)
		expect(withTiming!.availability).toBe("unavailable")
		expect(withTiming!.counts).toBeNull()
		expect(withTiming!.ledgerRevision).toBeNull()
		expect(withTiming!.taskTiming?.duration).toEqual({
			elapsedMs: 3_000,
			activeMs: 3_000,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(withTiming!.markdown).toContain("this is NOT zero")
		expect(withTiming!.markdown).toContain("active 3s")
	})

	it("timing presence/absence never changes the Ledger counts or the outcome", async () => {
		const h = await makeHarness()
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-f-writer") })
		h.monotonic.advance(4_000)
		const timing = captureTerminalTaskTimingForTracker(h.telemetry, SESSION_ID, () => TASK_STARTED_MS + 4_000)
		expect(timing?.duration?.elapsedMs).toBe(4_000)

		const withoutTiming = resolveTerminalTelemetryReportForSession(SESSION_ID, "completed")
		const withTiming = resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, timing)
		expect(withoutTiming).toBeDefined()
		expect(withTiming).toBeDefined()

		// EXACT Ledger accounting equality: counts, revision, availability and
		// outcome are identical with and without a timing observation.
		expect(withTiming!.counts).toEqual(withoutTiming!.counts)
		expect(withTiming!.ledgerRevision).toBe(withoutTiming!.ledgerRevision)
		expect(withTiming!.availability).toBe(withoutTiming!.availability)
		expect(withTiming!.successfulCompletion).toBe(withoutTiming!.successfulCompletion)
		expect(withTiming!.runtimeOutcome).toBe(withoutTiming!.runtimeOutcome)
		expect(withTiming!.sessionId).toBe(withoutTiming!.sessionId)

		// Only the timing component differs.
		expect(withoutTiming!.taskTiming?.durationAvailability).toBe("unavailable")
		expect(withoutTiming!.taskTiming?.duration).toBeNull()
		expect(withTiming!.taskTiming?.durationAvailability).toBe("available")
		expect(withTiming!.taskTiming?.duration?.elapsedMs).toBe(4_000)
	})
})

// ---------------------------------------------------------------------------
// PANEL G — D11/D12: the ACCEPTED timing-bearing row is IMMUTABLE through the
// REAL message store, the REAL save composition, the REAL persisted-message
// reader and the REAL history-reopen (restore) consumer — AFTER the clock, the
// OBS05 accounting and the LIVE Ledger have moved on.
// ---------------------------------------------------------------------------

interface RestoreHarness {
	readonly control: SdkTaskControlCoordinator
	readonly restoredTask: () => TaskProxy | undefined
}

/**
 * The REAL history-reopen consumer (`SdkTaskControlCoordinator.showTaskWithId`)
 * reading through the REAL persisted-message reader (`readUiMessages`) and the
 * REAL save composition (`SdkMessageCoordinator.finalizeMessagesForSave`).
 *
 * Only the SDK lifecycle object and the publication sinks are replaced, and
 * `runTaskTransition` EXECUTES the transition callback — so the restore body
 * actually runs (a no-op transition would prove nothing).
 */
function makeRestoreControl(): RestoreHarness {
	let task: TaskProxy | undefined
	const finalizer = new SdkMessageCoordinator({ getTask: () => undefined })
	const options = {
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: { abort: async () => {} },
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
			endActiveSession: async () => {},
		},
		interactions: { clearPending: vi.fn() },
		messages: {
			appendAndEmit: vi.fn(),
			emitHookMessage: vi.fn(),
			finalizeMessagesForSave: (messages: ClineMessage[]) => finalizer.finalizeMessagesForSave(messages),
		},
		taskHistory: {
			findHistoryItem: async () => ({ id: TASK_ID, ts: 1, task: "c4 panel g restored task" }),
			isLegacyTask: async () => false,
			getSessionStatus: async () => "completed",
			// THE REAL PERSISTED-MESSAGE READER, at the REAL location.
			getClineMessages: async () => readUiMessages(TASK_ID, sessionsDir),
		},
		taskOperationFence: new TaskOperationFence(),
		getTask: () => undefined,
		setTask: (next: TaskProxy | undefined) => {
			task = next
		},
		onAskResponse: async () => {},
		resetMessageTranslator: vi.fn(),
		postStateToWebview: async () => {},
		rebuilds: {
			runTaskTransition: async <T>(operation: () => Promise<T>): Promise<T> => await operation(),
		},
		clearTaskSettings: async () => {},
		setTurnPhase: vi.fn(),
		getTurnPhase: () => "completed",
		raiseCancelFence: vi.fn(),
	} as unknown as SdkTaskControlCoordinatorOptions
	return { control: new SdkTaskControlCoordinator(options), restoredTask: () => task }
}

describe("C4 Panel G — the accepted timing row is immutable through the real store, reader and restore (D11/D12)", () => {
	it("persists the accepted timing row through the real message store, and keeps metadata and Markdown after the clock, OBS05 and the live Ledger advance", async () => {
		// A ledger that stays OPEN, so the LIVE ledger can genuinely advance
		// AFTER the accepted report was published.
		const h = await makeHarness({ nonTerminal: true })
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		const publishedTs = finalizedCompletionRow(h)!.ts
		h.monotonic.advance(1_250)
		await driveDone(h, MODEL_AUTHORED_REPORT)

		const accepted = finalizedCompletionRow(h)!
		expect(accepted.isAuthoritativelyCompletedResult).toBe(true)
		// ROW IDENTITY: the accepted row is the SAME published row.
		expect(accepted.ts).toBe(publishedTs)
		const original = accepted.terminalTelemetryReport!
		expect(original.taskTiming?.duration).toEqual({
			elapsedMs: 1_250,
			activeMs: 1_250,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		const originalBytes = JSON.stringify(original)
		const originalMarkdown = original.markdown
		expect(countFooters(originalMarkdown)).toBe(1)
		// Captured EXACTLY ONCE at the accepted publication boundary.
		expect(h.captureClockReads()).toBe(1)
		const headerBefore = JSON.stringify(h.turnState.get())

		// ---- 1. the REAL message store already holds the accepted row ----
		const storedRows = h.persistedRows()
		const storedAccepted = storedRows.find((m) => m.isAuthoritativelyCompletedResult === true)
		expect(storedAccepted).toBeDefined()
		expect(storedAccepted!.ts).toBe(publishedTs)
		expect(JSON.stringify(storedAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		expect(storedRows.filter((m) => m.terminalTelemetryReport !== undefined)).toHaveLength(1)

		// ---- 2. the REAL save composition -> the REAL persisted location ----
		const finalized = h.store.finalizeMessagesForSave(storedRows)
		mkdirSync(taskDirPath(TASK_ID, sessionsDir), { recursive: true })
		writeFileSync(join(taskDirPath(TASK_ID, sessionsDir), "ui_messages.json"), JSON.stringify(finalized, null, 2))

		// ---- 3. the REAL persisted-message reader ----
		const restoredRows = readUiMessages(TASK_ID, sessionsDir)
		const restoredReport = restoredRows.find((m) => m.isAuthoritativelyCompletedResult === true)?.terminalTelemetryReport
		expect(restoredReport).toBeDefined()
		expect(JSON.stringify(restoredReport)).toBe(originalBytes)
		expect(restoredReport!.markdown).toBe(originalMarkdown)
		expect(restoredReport!.ledgerRevision).toBe(original.ledgerRevision)
		expect(countFooters(restoredReport!.markdown)).toBe(1)

		// ---- 4. the REAL history-reopen (restore) consumer ----
		const reopen = makeRestoreControl()
		await reopen.control.showTaskWithId(TASK_ID)
		const reopenedTask = reopen.restoredTask()
		expect(reopenedTask).toBeDefined()
		const reopenedRows = reopenedTask!.messageStateHandler.getClineMessages()
		const reopenedAccepted = reopenedRows.find((m) => m.isAuthoritativelyCompletedResult === true)
		expect(reopenedAccepted).toBeDefined()
		expect(JSON.stringify(reopenedAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		expect(reopenedAccepted!.terminalTelemetryReport!.markdown).toBe(originalMarkdown)
		// The trailing resume ask the restore synthesizes carries NO telemetry,
		// and the whole restored transcript still holds exactly ONE footer.
		const resumeAsk = reopenedRows.find((m) => m.type === "ask" && m.ask === "resume_completed_task")
		expect(resumeAsk).toBeDefined()
		expect(resumeAsk!.terminalTelemetryReport).toBeUndefined()
		expect(reopenedRows.filter((m) => m.terminalTelemetryReport !== undefined)).toHaveLength(1)

		// ---- 5. an accessor read has NO header publication side effect ----
		expect(JSON.stringify(h.turnState.get())).toBe(headerBefore)

		// ---- 6. the CLOCK and the OBS05 accounting move on ----
		// The dormant gap between the terminal write and the later continuation
		// write belongs to NO interval under the incumbent OBS05 contract, so the
		// 9_000ms below is deliberately NOT accrued. The continuation then opens a
		// WAITING interval (`awaiting_followup` -> awaiting_followup) for 4_000ms
		// and a new active interval (`streaming`) at the end.
		h.monotonic.advance(9_000)
		h.turnState.setWithWriter("awaiting_followup", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		h.monotonic.advance(4_000)
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		// POSITIVE witness that the accounting really moved: a fresh capture sees
		// a LARGER total than the published 1_250ms report — the earlier report is
		// NOT the current total any more — while the dormant gap stays excluded.
		const fresh = captureTerminalTaskTimingForTracker(h.telemetry, SESSION_ID, () => TASK_STARTED_MS + h.monotonic.now())
		expect(fresh?.duration).toEqual({
			elapsedMs: 5_250,
			activeMs: 1_250,
			waitingMs: 4_000,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(fresh!.duration!.elapsedMs).toBeGreaterThan(original.taskTiming!.duration!.elapsedMs)

		// ---- 7. the LIVE Ledger advances (a REAL commit, a NEW revision) ----
		const advancedRevision = await h.advanceLiveLedger("c4-panel-g: advance the live ledger")
		expect(advancedRevision).not.toBe(original.ledgerRevision)
		const live = resolveTerminalTelemetryReportForSession(SESSION_ID, "completed")
		expect(live?.ledgerRevision).toBe(advancedRevision)
		expect(live?.markdown).not.toBe(originalMarkdown)

		// ---- 8. the PERSISTED and RESTORED row is STILL the original ----
		const rereadRows = readUiMessages(TASK_ID, sessionsDir)
		const rereadReport = rereadRows.find((m) => m.isAuthoritativelyCompletedResult === true)!.terminalTelemetryReport!
		expect(JSON.stringify(rereadReport)).toBe(originalBytes)
		expect(rereadReport.markdown).toBe(originalMarkdown)
		expect(rereadReport.ledgerRevision).toBe(original.ledgerRevision)
		expect(countFooters(rereadReport.markdown)).toBe(1)
		expect(rereadRows.filter((m) => m.terminalTelemetryReport !== undefined)).toHaveLength(1)
		// the store's own copy is byte-identical too
		expect(JSON.stringify(storedAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		// NO recapture happened for the OLD report (persist/read/restore/advance)
		expect(h.captureClockReads()).toBe(1)

		// ---- 9. duplicate publication through the REAL store upserts by ts ----
		h.store.appendMessages([storedAccepted!])
		const afterDuplicate = h.persistedRows().filter((m) => m.terminalTelemetryReport !== undefined)
		expect(afterDuplicate).toHaveLength(1)
		expect(countFooters(afterDuplicate[0].terminalTelemetryReport!.markdown)).toBe(1)
		expect(JSON.stringify(afterDuplicate[0].terminalTelemetryReport)).toBe(originalBytes)

		// ---- 10. the ACTUAL history reopen AFTER the advance ----
		// TWL C5 (W2): step 4 reopened the row BEFORE anything had moved. This
		// runs the REAL history-reopen consumer a SECOND time, on the ORIGINAL
		// on-disk row, AFTER the wall clock, the OBS05 accounting and the LIVE
		// Ledger have all genuinely advanced — the true chronology boundary.
		//
		// WHY THIS IS A REAL DISCRIMINATOR. `showTaskWithId` resolves the
		// persisted transcript through the REAL reader (`readUiMessages`) and
		// installs it into a NEW real `TaskProxy` / `MessageStateHandler`; it
		// runs neither the capture composition nor the report resolver. The
		// publishing coordinator's counter (`h.captureClockReads()`) therefore
		// observes only the PUBLISHING object, not this distinct restore
		// object — so the call-level discriminator here is the WALL CLOCK: for
		// the duration of the reopen the system `Date` is faked to a distinct
		// instant, so any restore-boundary re-sampling of `new Date()` would
		// have to surface THAT instant in the restored anchor, and any
		// regression to the newer fresh capture anchor would surface that one.
		const REOPEN_FAKE_SYSTEM_MS = Date.UTC(2031, 5, 1, 12, 0, 0)
		const reopenFakeAnchor = new Date(REOPEN_FAKE_SYSTEM_MS).toISOString()
		const originalAnchor = original.taskTiming!.reportCapturedAt!
		// Positive controls: the three anchors are genuinely DISTINCT, so the
		// assertions below cannot pass by coincidence.
		expect(originalAnchor).not.toBe(reopenFakeAnchor)
		expect(originalAnchor).not.toBe(fresh!.reportCapturedAt)
		expect(fresh!.reportCapturedAt).not.toBe(reopenFakeAnchor)

		let postAdvanceTask: TaskProxy | undefined
		vi.useFakeTimers({ toFake: ["Date"] })
		try {
			vi.setSystemTime(REOPEN_FAKE_SYSTEM_MS)
			const postAdvance = makeRestoreControl()
			await postAdvance.control.showTaskWithId(TASK_ID)
			postAdvanceTask = postAdvance.restoredTask()
		} finally {
			vi.useRealTimers()
		}

		// the restore body really ran: a NEW proxy with a REAL message-state
		// handler (never the pre-reopen closure / the old in-memory array)
		expect(postAdvanceTask).toBeDefined()
		expect(postAdvanceTask).not.toBe(reopenedTask)
		const postAdvanceRows = postAdvanceTask!.messageStateHandler.getClineMessages()
		const postAdvanceAccepted = postAdvanceRows.find((m) => m.isAuthoritativelyCompletedResult === true)
		expect(postAdvanceAccepted).toBeDefined()
		// SAME ORIGINAL ROW IDENTITY (timestamp), not a re-published row
		expect(postAdvanceAccepted!.ts).toBe(publishedTs)
		expect(postAdvanceAccepted!.type).toBe(accepted.type)
		expect(postAdvanceAccepted!.say).toBe(accepted.say)
		// BYTE-EXACT old report JSON, Markdown and ONE footer
		expect(JSON.stringify(postAdvanceAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.markdown).toBe(originalMarkdown)
		expect(countFooters(postAdvanceAccepted!.terminalTelemetryReport!.markdown)).toBe(1)
		// STRUCTURED timing survives: anchors, elapsed and coverage
		expect(postAdvanceAccepted!.terminalTelemetryReport!.taskTiming).toEqual(original.taskTiming)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).toBe(originalAnchor)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.taskTiming!.duration).toEqual({
			elapsedMs: 1_250,
			activeMs: 1_250,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		// the ORIGINAL Ledger revision, not the advanced one
		expect(postAdvanceAccepted!.terminalTelemetryReport!.ledgerRevision).toBe(original.ledgerRevision)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.ledgerRevision).not.toBe(advancedRevision)
		// NO recapture at the restore boundary: neither the faked reopen clock
		// nor the newer fresh-capture anchor reached the restored row
		expect(postAdvanceAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).not.toBe(reopenFakeAnchor)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).not.toBe(fresh!.reportCapturedAt)
		expect(postAdvanceAccepted!.terminalTelemetryReport!.markdown).not.toContain(reopenFakeAnchor)
		// no timing on the resume ask the restore synthesizes, one footer overall
		const postAdvanceResumeAsk = postAdvanceRows.find((m) => m.type === "ask" && m.ask === "resume_completed_task")
		expect(postAdvanceResumeAsk).toBeDefined()
		expect(postAdvanceResumeAsk!.terminalTelemetryReport).toBeUndefined()
		expect(postAdvanceRows.filter((m) => m.terminalTelemetryReport !== undefined)).toHaveLength(1)
		// the OLD bytes are STILL the on-disk bytes after the reopen
		const onDiskAfterAdvance = readUiMessages(TASK_ID, sessionsDir)
		const onDiskReport = onDiskAfterAdvance.find((m) => m.isAuthoritativelyCompletedResult === true)!.terminalTelemetryReport!
		expect(JSON.stringify(onDiskReport)).toBe(originalBytes)
		expect(onDiskReport.markdown).toBe(originalMarkdown)
		// the NEW live report is genuinely DIFFERENT, so a substitution of the
		// live value for the restored row cannot pass accidentally
		expect(live!.markdown).not.toBe(postAdvanceAccepted!.terminalTelemetryReport!.markdown)
		expect(live!.ledgerRevision).not.toBe(postAdvanceAccepted!.terminalTelemetryReport!.ledgerRevision)
		expect(live!.ledgerRevision).toBe(advancedRevision)
		// the publishing coordinator's capture composition was never re-invoked
		expect(h.captureClockReads()).toBe(1)
	})

	it("reopens the ORIGINAL accepted row with EXACTLY ONE reopen, strictly AFTER the clock, OBS05 and the Ledger advanced", async () => {
		// TWL C5 (W2) — the chronology discriminator ISOLATED. The panel above
		// reopens twice (before and after the advance); this witness performs
		// EXACTLY ONE real history reopen, strictly AFTER the wall clock, the
		// OBS05 accounting and the LIVE Ledger have advanced, so a
		// restore-boundary recapture cannot be masked by an earlier
		// pre-advance reopen.
		const h = await makeHarness({ nonTerminal: true })
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		await driveContentStart(h, MODEL_AUTHORED_REPORT)
		await driveContentEnd(h, MODEL_AUTHORED_REPORT)
		const publishedTs = finalizedCompletionRow(h)!.ts
		h.monotonic.advance(1_250)
		await driveDone(h, MODEL_AUTHORED_REPORT)

		const accepted = finalizedCompletionRow(h)!
		expect(accepted.isAuthoritativelyCompletedResult).toBe(true)
		const original = accepted.terminalTelemetryReport!
		const originalBytes = JSON.stringify(original)
		const originalMarkdown = original.markdown
		const originalAnchor = original.taskTiming!.reportCapturedAt!
		expect(original.taskTiming!.duration).toEqual({
			elapsedMs: 1_250,
			activeMs: 1_250,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(countFooters(originalMarkdown)).toBe(1)
		// captured EXACTLY ONCE at the accepted publication boundary
		expect(h.captureClockReads()).toBe(1)

		// the REAL save composition -> the REAL persisted location
		const storedRows = h.persistedRows()
		const storedAccepted = storedRows.find((m) => m.isAuthoritativelyCompletedResult === true)
		expect(storedAccepted).toBeDefined()
		expect(JSON.stringify(storedAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		const finalized = h.store.finalizeMessagesForSave(storedRows)
		mkdirSync(taskDirPath(TASK_ID, sessionsDir), { recursive: true })
		writeFileSync(join(taskDirPath(TASK_ID, sessionsDir), "ui_messages.json"), JSON.stringify(finalized, null, 2))

		// ---- the CLOCK and the OBS05 accounting move on ----
		h.monotonic.advance(9_000)
		h.turnState.setWithWriter("awaiting_followup", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		h.monotonic.advance(4_000)
		h.turnState.setWithWriter("streaming", undefined, { writerId: testWriterId("c4-panel-g-writer") })
		const fresh = captureTerminalTaskTimingForTracker(h.telemetry, SESSION_ID, () => TASK_STARTED_MS + h.monotonic.now())
		expect(fresh?.duration).toEqual({
			elapsedMs: 5_250,
			activeMs: 1_250,
			waitingMs: 4_000,
			unknownMs: 0,
			coverage: "complete",
		})
		expect(fresh!.duration!.elapsedMs).toBeGreaterThan(original.taskTiming!.duration!.elapsedMs)

		// ---- the LIVE Ledger advances (a REAL commit, a NEW revision) ----
		const advancedRevision = await h.advanceLiveLedger("c4-panel-g: isolated post-advance reopen")
		expect(advancedRevision).not.toBe(original.ledgerRevision)
		const live = resolveTerminalTelemetryReportForSession(SESSION_ID, "completed")
		expect(live?.ledgerRevision).toBe(advancedRevision)
		expect(live?.markdown).not.toBe(originalMarkdown)

		// ---- ONE actual history reopen, strictly AFTER all of the above ----
		// The system `Date` is faked to a distinct instant for the reopen, so a
		// restore-boundary re-sampling of `new Date()` MUST surface that instant
		// in the restored anchor; a regression to the newer fresh-capture anchor
		// must surface that one; only the ORIGINAL anchor can pass.
		const REOPEN_FAKE_SYSTEM_MS = Date.UTC(2031, 5, 1, 12, 0, 0)
		const reopenFakeAnchor = new Date(REOPEN_FAKE_SYSTEM_MS).toISOString()
		expect(originalAnchor).not.toBe(reopenFakeAnchor)
		expect(originalAnchor).not.toBe(fresh!.reportCapturedAt)
		expect(fresh!.reportCapturedAt).not.toBe(reopenFakeAnchor)
		let restored: TaskProxy | undefined
		vi.useFakeTimers({ toFake: ["Date"] })
		try {
			vi.setSystemTime(REOPEN_FAKE_SYSTEM_MS)
			const reopen = makeRestoreControl()
			await reopen.control.showTaskWithId(TASK_ID)
			restored = reopen.restoredTask()
		} finally {
			vi.useRealTimers()
		}

		expect(restored).toBeDefined()
		const restoredRows = restored!.messageStateHandler.getClineMessages()
		const restoredAccepted = restoredRows.find((m) => m.isAuthoritativelyCompletedResult === true)
		expect(restoredAccepted).toBeDefined()
		// SAME ORIGINAL ROW IDENTITY, byte-exact old report and ONE footer
		expect(restoredAccepted!.ts).toBe(publishedTs)
		expect(JSON.stringify(restoredAccepted!.terminalTelemetryReport)).toBe(originalBytes)
		expect(restoredAccepted!.terminalTelemetryReport!.markdown).toBe(originalMarkdown)
		expect(countFooters(restoredAccepted!.terminalTelemetryReport!.markdown)).toBe(1)
		// STRUCTURED timing including the ORIGINAL anchor, elapsed and coverage
		expect(restoredAccepted!.terminalTelemetryReport!.taskTiming).toEqual(original.taskTiming)
		expect(restoredAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).toBe(originalAnchor)
		expect(restoredAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).not.toBe(reopenFakeAnchor)
		expect(restoredAccepted!.terminalTelemetryReport!.taskTiming!.reportCapturedAt).not.toBe(fresh!.reportCapturedAt)
		expect(restoredAccepted!.terminalTelemetryReport!.taskTiming!.duration).toEqual({
			elapsedMs: 1_250,
			activeMs: 1_250,
			waitingMs: 0,
			unknownMs: 0,
			coverage: "complete",
		})
		// the ORIGINAL Ledger revision, not the advanced one
		expect(restoredAccepted!.terminalTelemetryReport!.ledgerRevision).toBe(original.ledgerRevision)
		expect(restoredAccepted!.terminalTelemetryReport!.ledgerRevision).not.toBe(advancedRevision)
		// no timing on the synthesized resume ask, one footer in the transcript
		const resumeAsk = restoredRows.find((m) => m.type === "ask" && m.ask === "resume_completed_task")
		expect(resumeAsk).toBeDefined()
		expect(resumeAsk!.terminalTelemetryReport).toBeUndefined()
		expect(restoredRows.filter((m) => m.terminalTelemetryReport !== undefined)).toHaveLength(1)
		// the OLD bytes are STILL the on-disk bytes
		const onDisk = readUiMessages(TASK_ID, sessionsDir).find((m) => m.isAuthoritativelyCompletedResult === true)!
			.terminalTelemetryReport!
		expect(JSON.stringify(onDisk)).toBe(originalBytes)
		expect(onDisk.markdown).toBe(originalMarkdown)
		// the NEW live report is genuinely DIFFERENT, so a substitution cannot pass
		expect(live!.markdown).not.toBe(restoredAccepted!.terminalTelemetryReport!.markdown)
		expect(live!.ledgerRevision).not.toBe(restoredAccepted!.terminalTelemetryReport!.ledgerRevision)
		// the publishing coordinator's capture composition was never re-invoked
		expect(h.captureClockReads()).toBe(1)
	})
})
