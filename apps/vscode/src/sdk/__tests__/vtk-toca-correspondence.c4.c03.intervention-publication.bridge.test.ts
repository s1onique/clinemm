/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C03 CANONICAL INTERVENTION IDENTITY AND DEDUPE
 * AT THE PUBLICATION BOUNDARY.
 *
 * Requirement (C03): canonical intervention identity and dedupe at the
 * publication boundary; a valid NEW EPISODE admits an intervention. Rows
 * compare the ACTUAL generation, committed phase/writer, ACTUAL effective
 * publication count and ACTUAL marker reason (never fixture constants).
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted transport — NOT live): the D08
 *     `SdkSessionEventCoordinator` publication choke point
 *     `applyBlockedCompletionContinuationOutcome` (the single publication site
 *     for every typed blocked verdict), its real deferred-completion-barrier
 *     marker, the real `recordBlockedOutcomeStalledNoProgress` production
 *     counter (`getCompletionContinuationUpstreamCounters`), the real
 *     `TurnStateTracker` phase/writer and the real `PendingPromptsController`
 *     admission path are driven through the SAME ordered microsteps.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1)                    <-> a `pending_prompt_submitted` admission that
 *                                   advances bcbSuccessorAdmissionGeneration by 1
 *                                   and writes `streaming` (writer
 *                                   `session-event-pending-prompt-submitted`).
 *   RegisterObligation(10,5)    <-> `recordNonNotifyTerminalObservation` +
 *                                   `recordTerminalReceiptFromLifecycle` for the
 *                                   held receipt-backed job (owner-bound).
 *   Observe(1,10,10)            <-> the REAL `consumeTerminalReceipt` consume of
 *                                   that job's receipt PLUS the episode epoch
 *                                   advance (`minter.bumpEpoch()`, the production
 *                                   epoch fence used at boundary transitions by
 *                                   SdkController.raiseCancelFence /
 *                                   resetMessageTranslatorAndFence). The model's
 *                                   `epoch` is the abstract episode epoch; in
 *                                   production the marker epoch is that fence.
 *   PublishIntervention(g,o,e,r) <-> `applyBlockedCompletionContinuationOutcome`
 *                                   with `{kind:"stalled_no_progress"}` and the
 *                                   captured `{sessionId, taskId, enqueueEpoch,
 *                                   successorAdmissionGeneration}` identity. The
 *                                   publication's lifecycle disposition (the
 *                                   `error` phase / blocked-stalled writer written
 *                                   by the SAME production call) is the composite
 *                                   `PhaseWrite(g,7,o,Stalled)` applied with it
 *                                   ONLY when the model's publish is effective
 *                                   (the production call returns before writing
 *                                   the phase on a refused/duplicate attempt).
 *
 * DECLARED WRITER-IDENTITY TOKEN MAP (injective over the writers used here):
 *   "unknown-legacy-writer"                          -> 0
 *   "session-event-pending-prompt-submitted"         -> 1
 *   "session-event-bcb-blocked-stalled-no-progress"  -> 7
 * DECLARED PHASE MAP: production "idle" -> Idle, "streaming" -> Streaming,
 *   "error" -> Stalled.
 * DECLARED OWNER TOKEN: (SESSION_ID, TASK_ID) -> 1; a foreign owner -> 2.
 * DECLARED REASON TOKEN: marker reason undefined -> 0,
 *   "stalled_no_progress" -> 1.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	isElmAuthorityAvailable,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "@/sdk/completion-authority-elm-authority-runtime"
import { Logger } from "@/shared/services/Logger"
import { PendingPromptsController } from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"
import {
	getCompletionContinuationUpstreamCounters,
	resetCompletionContinuationUpstreamForTests,
} from "../completion-continuation-upstream-runtime"
import { applyCompletionContinuationUpstreamDiagnosticProfile } from "../dogfood-diagnostic-profile"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import type { SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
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

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..", "..", "..")
const MODEL = join(REPO, "tools/formal-verification/verification/vtk_toca.terminal-authority.dfy")
const MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}
const REAL_COMPLETION_KERNEL_PATH = join(
	HERE,
	"..",
	"..",
	"..",
	"elm",
	"completion-authority",
	"vendor",
	"completion-authority.js",
)

const SESSION_ID = "sess-toca-c4-c03"
const TASK_ID = "task-toca-c4-c03"
const FOREIGN_SESSION_ID = "sess-toca-c4-c03-foreign"

// ACT-CLINEMM-VTK-TOCA-C6 — the ACTUAL run identity of the intended episode/run.
// Independent of the TOCA successor-admission generation and of the episode epoch.
const RUN_ID = "run-toca-c4-c03"
const FOREIGN_RUN_ID = "run-toca-c4-c03-foreign"
const NEW_EPISODE_RUN_ID = "run-toca-c4-c03-episode-2"

const OWNER_TOKEN = 1
const JOB_A_TOKEN = 10
const JOB_B_TOKEN = 11
const STALLED_REASON_TOKEN = 1
const STALLED_WRITER_TOKEN = 7
const WRITER_TOKEN_MAP: Readonly<Record<string, number>> = {
	"unknown-legacy-writer": 0,
	"session-event-pending-prompt-submitted": 1,
	"session-event-bcb-blocked-stalled-no-progress": STALLED_WRITER_TOKEN,
}
const PHASE_MAP: Readonly<Record<string, "Idle" | "Streaming" | "Stalled">> = {
	idle: "Idle",
	streaming: "Streaming",
	error: "Stalled",
}
const REASON_TOKEN_MAP: Readonly<Record<string, number>> = {
	stalled_no_progress: STALLED_REASON_TOKEN,
}

/** Structured authority row: actual generation/phase/writer/publication/reason. */
interface InterventionRow {
	readonly step: string
	readonly gen: number
	readonly phase: "Idle" | "Streaming" | "Stalled"
	readonly writer: number
	readonly publishes: number
	readonly reason: number
}
interface AuthorityBlock {
	readonly scenario: string
	readonly rows: InterventionRow[]
}
const SCENARIO_PUBLICATION = "SCN_C03_INTERVENTION_PUBLICATION"
const SCENARIO_NEW_EPISODE = "SCN_C03_NEW_EPISODE_ADMITS"
const PUBLICATION_STEPS = ["s0", "s1", "s2", "s3", "s4", "s5"] as const
const NEW_EPISODE_STEPS = ["s0", "s1", "s2", "s3"] as const
const ALL_STEPS: Readonly<Record<string, readonly string[]>> = {
	[SCENARIO_PUBLICATION]: PUBLICATION_STEPS,
	[SCENARIO_NEW_EPISODE]: NEW_EPISODE_STEPS,
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")

function canonicalRow(r: InterventionRow): string {
	return `${r.step}|gen=${r.gen}|phase=${r.phase}|writer=${r.writer}|publishes=${r.publishes}|reason=${r.reason}`
}

function modelDriverSource(): string {
	const pub1 = `[Admit(${OWNER_TOKEN}), PublishIntervention(1, ${OWNER_TOKEN}, 0, ${STALLED_REASON_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled)]`
	const pubDup = `${pub1.slice(0, -1)}, PublishIntervention(1, ${OWNER_TOKEN}, 0, ${STALLED_REASON_TOKEN})]`
	const pubStale = `${pubDup.slice(0, -1)}, PublishIntervention(0, ${OWNER_TOKEN}, 0, ${STALLED_REASON_TOKEN})]`
	const pubForeign = `${pubStale.slice(0, -1)}, PublishIntervention(1, 2, 0, ${STALLED_REASON_TOKEN})]`
	const ep0 = `[Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_A_TOKEN}, 5), RegisterObligation(${JOB_B_TOKEN}, 6)]`
	const ep1 = `${ep0.slice(0, -1)}, RecordReceipt(${JOB_A_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_A_TOKEN}, ${JOB_A_TOKEN})]`
	const ep2 = `${ep1.slice(0, -1)}, PublishIntervention(1, ${OWNER_TOKEN}, 1, ${STALLED_REASON_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled)]`
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`function PhaseName(p: Phase): string { if p == Idle then "Idle" else if p == Streaming then "Streaming" else "Stalled" }`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|gen=", st.gen, "|phase=", PhaseName(st.phase), "|writer=", st.writer, "|publishes=", st.publishes, "|reason=", st.markerReason, "\\n";`,
		`}`,
		`method Main() {`,
		`  G("${SCENARIO_PUBLICATION}", "s0", Init());`,
		`  G("${SCENARIO_PUBLICATION}", "s1", Run(Init(), [Admit(${OWNER_TOKEN})]));`,
		`  G("${SCENARIO_PUBLICATION}", "s2", Run(Init(), ${pub1}));`,
		`  G("${SCENARIO_PUBLICATION}", "s3", Run(Init(), ${pubDup}));`,
		`  G("${SCENARIO_PUBLICATION}", "s4", Run(Init(), ${pubStale}));`,
		`  G("${SCENARIO_PUBLICATION}", "s5", Run(Init(), ${pubForeign}));`,
		`  G("${SCENARIO_NEW_EPISODE}", "s0", Init());`,
		`  G("${SCENARIO_NEW_EPISODE}", "s1", Run(Init(), ${ep0}));`,
		`  G("${SCENARIO_NEW_EPISODE}", "s2", Run(Init(), ${ep1}));`,
		`  G("${SCENARIO_NEW_EPISODE}", "s3", Run(Init(), ${ep2}));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelBlocks: AuthorityBlock[] | null = null

function runModelDriver(): AuthorityBlock[] {
	if (cachedModelBlocks !== null) return cachedModelBlocks
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c03-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c03-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c03-driver.dfy", "-o", "tocac4c03"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c03.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: every non-empty protocol line is a row; unknown or
		// malformed rows are REJECTED (never silently dropped).
		const blocks: Record<string, InterventionRow[]> = {}
		const seenSteps: Record<string, string[]> = {}
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 7) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, genPart, phasePart, writerPart, publishesPart, reasonPart] = parts as [
				string,
				string,
				string,
				string,
				string,
				string,
				string,
			]
			const steps = ALL_STEPS[scenario]
			if (steps === undefined) throw new Error(`model row has unknown scenario: ${line}`)
			if (!/^s\d+$/.test(step)) throw new Error(`model row step malformed: ${line}`)
			const g = /^gen=(\d+)$/.exec(genPart)
			const p = /^phase=(Idle|Streaming|Stalled)$/.exec(phasePart)
			const w = /^writer=(\d+)$/.exec(writerPart)
			const n = /^publishes=(\d+)$/.exec(publishesPart)
			const r = /^reason=(\d+)$/.exec(reasonPart)
			if (!g || !p || !w || !n || !r) throw new Error(`model row malformed: ${line}`)
			const blockRows = (blocks[scenario] ??= [])
			const blockSteps = (seenSteps[scenario] ??= [])
			if (blockSteps.includes(step)) throw new Error(`model row duplicate step: ${line}`)
			blockSteps.push(step)
			if (blockSteps[blockSteps.length - 1] !== steps[blockSteps.length - 1]) {
				throw new Error(`model row step out of declared order: ${line}`)
			}
			blockRows.push({
				step,
				gen: Number(g[1]),
				phase: p[1] as InterventionRow["phase"],
				writer: Number(w[1]),
				publishes: Number(n[1]),
				reason: Number(r[1]),
			})
		}
		const result: AuthorityBlock[] = []
		for (const scenario of [SCENARIO_PUBLICATION, SCENARIO_NEW_EPISODE]) {
			const rows = blocks[scenario]
			const steps = ALL_STEPS[scenario]!
			if (rows === undefined) throw new Error(`model driver produced no rows for ${scenario}`)
			if (rows.length !== steps.length) {
				throw new Error(`model driver produced ${rows.length} rows for ${scenario}, expected ${steps.length}`)
			}
			result.push({ scenario, rows })
		}
		cachedModelBlocks = result
		return result
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

interface QueueEntry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
	runtimeControlKind?: "completion_continuation_control"
}

interface C03Harness {
	readonly notify: BackgroundNotifyCoordinator
	readonly manager: CommandJobManager
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly controller: PendingPromptsController
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly queue: {
		sessionId: string
		pendingPrompts: QueueEntry[]
		aborting: boolean
		drainingPendingPrompts: boolean
		replayingQueuedPrompt: boolean
		status: string
	}
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly generation: () => number
	readonly epoch: () => number
	readonly publishes: () => number
	readonly markerReasonToken: () => number
	readonly applyBlockedOutcome: (captured: {
		sessionId: string
		taskId: string | undefined
		enqueueEpoch: number
		successorAdmissionGeneration?: number
	}) => void
	setCanStartRun: (value: boolean) => void
}

async function flush(ticks = 40): Promise<void> {
	for (let i = 0; i < ticks; i += 1) await new Promise((r) => setTimeout(r, 1))
}

function makeReceiptBackedHeld(notify: BackgroundNotifyCoordinator, jobId: string): string {
	expect(notify.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("recorded")
	expect(
		recordTerminalReceiptFromLifecycle(notify, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		}).kind,
	).toBe("recorded")
	return jobId
}

async function createHarness(): Promise<C03Harness> {
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
	})

	const minter = new MessageIdMinter()
	const manager = new CommandJobManager({ maxTerminalJobs: 2 })
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: C03Harness["phaseWrites"] = []
	const runtimeErrors: C03Harness["runtimeErrors"] = []

	let canStartRun = false
	const queue = {
		sessionId: SESSION_ID,
		pendingPrompts: [] as QueueEntry[],
		aborting: false,
		drainingPendingPrompts: false,
		replayingQueuedPrompt: false,
		status: "running",
		agent: {
			canStartRun: () => canStartRun,
			notifyPendingUserMessage: () => {},
		},
	}

	const sessionEventsRef: { current?: SdkSessionEventCoordinator } = {}

	const controller = new PendingPromptsController({
		getSession: (sessionId: string) => (sessionId === SESSION_ID ? (queue as never) : undefined),
		emit: (event: CoreSessionEvent) => {
			if (sessionEventsRef.current) void sessionEventsRef.current.handleSessionEvent(event)
		},
		send: () => Promise.resolve({ finishReason: "stop" }),
		onEnqueue: () => {},
		onBeforeDrain: () => {},
		onBeforeDispatch: () => {},
	} as never)

	const sessionEvents = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: { send: () => Promise.resolve() },
					unsubscribe: () => undefined,
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
			setQueuedPromptCount: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId: writerId ?? "unknown-legacy-writer" })
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		getElmCompletionAuthorityDecision: (sessionId?: string) => getElmAuthorityCompletionDecision(sessionId ?? ""),
		flushElmAuthorityForSession: (sessionId: string) => flushElmAuthorityForSession(sessionId),
		pendingPromptsController: controller as never,
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: queue.pendingPrompts.length }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
		getUnconsumedOwnedTerminalJobIds: () => notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		getIrrecoverableOwnedTerminalJobIds: () => notify.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID),
		getUnrecoverableSettledOwnedTerminalJobIds: () => [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: (input: {
			sessionId: string
			taskId: string | undefined
			heldJobIds: readonly string[]
		}) => {
			controller.enqueue(SESSION_ID, {
				prompt: `continuation:${input.heldJobIds.join(",")}`,
				delivery: "queue",
				jobId: input.heldJobIds[0],
				runtimeControlKind: "completion_continuation_control",
			})
			return Promise.resolve({ kind: "delivered" as const })
		},
		liveTools: () => ["command_status", "submit_and_exit"],
		taskTelemetry: {
			recordRuntimeError: (incident: { source: string; correlationId: string }) => {
				runtimeErrors.push({ source: incident.source, correlationId: incident.correlationId })
			},
		} as never,
	} as unknown as SdkSessionEventCoordinatorOptions)
	sessionEventsRef.current = sessionEvents

	await enqueueElmAuthorityRecord({ stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
	await enqueueElmAuthorityRecord({
		stage: "run_turn_started",
		sessionId: SESSION_ID,
		runId: "run-toca-c4-c03",
		origin: "explicit_user",
	})

	return {
		notify,
		manager,
		sessionEvents,
		controller,
		translatorState,
		tracker,
		queue,
		phaseWrites,
		runtimeErrors,
		generation: () =>
			(sessionEvents as unknown as { bcbSuccessorAdmissionGeneration: number }).bcbSuccessorAdmissionGeneration,
		epoch: () => translatorState.getMinter().epoch,
		publishes: () => getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0,
		markerReasonToken: () => {
			const marker = sessionEvents.getCurrentDeferredCompletionBarrier()
			if (marker?.reason === undefined) return 0
			const token = REASON_TOKEN_MAP[marker.reason]
			if (token === undefined) throw new Error(`UNMAPPED_PRODUCTION_REASON: ${marker.reason}`)
			return token
		},
		applyBlockedOutcome: (captured) => {
			;(
				sessionEvents as unknown as {
					applyBlockedCompletionContinuationOutcome: (c: typeof captured, o: { kind: "stalled_no_progress" }) => void
				}
			).applyBlockedCompletionContinuationOutcome(captured, { kind: "stalled_no_progress" })
		},
		setCanStartRun: (value: boolean) => {
			canStartRun = value
		},
	}
}

/**
 * ACT-CLINEMM-VTK-TOCA-C6 — bind the accepted owner to an independently
 * established run identity through the legitimate production ingress. The
 * runtime's accepted-owner admission (OPD-01-C3-C7/C8) admits an identified
 * terminal ONLY against this owner; the start carries the runtime's own
 * `runId` (legacy `iteration_start.runId`).
 */
async function bindAcceptedOwnerStart(h: C03Harness, runId: string): Promise<void> {
	await h.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "iteration_start", iteration: 1, runId } as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

/** Number of C8 admission-boundary stale/unidentified terminal refusals logged. */
function admissionRefusalCount(): number {
	const warn = Logger.warn as unknown as { mock?: { calls?: unknown[][] } }
	const calls = warn.mock?.calls ?? []
	return calls.filter(
		(args) =>
			typeof args[0] === "string" && args[0].includes("stale/unidentified terminal rejected at the admission boundary"),
	).length
}

/**
 * ACT-CLINEMM-VTK-TOCA-C6 — the run's own terminal carrying the SAME run
 * identity as its accepted start (`run-finished.result.runId` -> legacy
 * `done.runId`). Called without `runId`, it is the ANONYMOUS negative control.
 */
async function attemptCompletionWithBarrier(h: C03Harness, runId?: string): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: {
				type: "done",
				reason: "completed",
				text: "Task completed.",
				iterations: 1,
				...(runId !== undefined ? { runId } : {}),
			} as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

async function submitDrainPrompt(h: C03Harness): Promise<void> {
	await h.sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId: SESSION_ID },
	} as unknown as CoreSessionEvent)
	await flush()
}

/** Project the ACTUAL committed tracker phase/writer + generation + counter + marker reason. */
function actualRow(h: C03Harness, step: string): InterventionRow {
	const phase = PHASE_MAP[h.tracker.currentPhase]
	if (phase === undefined) throw new Error(`UNMAPPED_PRODUCTION_PHASE: ${h.tracker.currentPhase}`)
	const writerRaw = h.tracker.currentWriterId as string
	const writer = WRITER_TOKEN_MAP[writerRaw]
	if (writer === undefined) throw new Error(`UNMAPPED_PRODUCTION_WRITER: ${writerRaw}`)
	return { step, gen: h.generation(), phase, writer, publishes: h.publishes(), reason: h.markerReasonToken() }
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C03 — canonical intervention identity + dedupe at publication boundary", () => {
	let h: C03Harness
	const originalSandbox = process.env.CLIENMM_EXPERIMENTAL_SANDBOX

	beforeEach(async () => {
		process.env.CLIENMM_EXPERIMENTAL_SANDBOX = "off"
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		expect(isElmAuthorityAvailable()).toBe(true)
		vi.mocked(Logger.warn).mockClear()
		h = await createHarness()
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
		resetElmAuthorityForTests()
		try {
			h.notify.dispose()
		} catch {
			// best effort
		}
		if (originalSandbox === undefined) delete process.env.CLIENMM_EXPERIMENTAL_SANDBOX
		else process.env.CLIENMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("SCN_C03_INTERVENTION_PUBLICATION — one effective publication per canonical key; duplicate/stale/foreign refused", async () => {
		const model = runModelDriver()[0]!
		const rows: InterventionRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			rows.push(actualRow(h, step))
			evidence.push({ step, evidence: "INDEPENDENT_POSITIVE" })
		}

		// s0 — initial: no admission, no publication.
		expect(h.generation()).toBe(0)
		expect(h.tracker.currentPhase).toBe("idle")
		expect(h.tracker.currentWriterId).toBe("unknown-legacy-writer")
		expect(h.publishes()).toBe(0)
		expect(h.markerReasonToken()).toBe(0)
		push("s0")

		// s1 — Admit(1): ONE pending_prompt_submitted admission advances generation.
		makeReceiptBackedHeld(h.notify, "cmd_toca_c4_c03_a")
		h.setCanStartRun(false)
		await submitDrainPrompt(h)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")
		expect(h.publishes()).toBe(0)
		push("s1")

		// s2 — PublishIntervention(1,1,0,1): the CURRENT captured identity publishes
		// ONCE — production counter +1, marker reason stamped, lifecycle phase written.
		//
		// ACT-CLINEMM-VTK-TOCA-C6 — negative controls BEFORE the accepted owner
		// start: an ANONYMOUS terminal in the pending-start interval and, after
		// the owner is bound, a MISMATCHED run identity are both refused at the
		// C8 admission boundary and never publish. Neither perturbs generation,
		// phase or the publication counter.
		const refusalsBeforeControls = admissionRefusalCount()
		await attemptCompletionWithBarrier(h)
		expect(admissionRefusalCount()).toBe(refusalsBeforeControls + 1)
		expect(h.publishes()).toBe(0)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")

		await bindAcceptedOwnerStart(h, RUN_ID)
		const refusalsAfterStart = admissionRefusalCount()
		await attemptCompletionWithBarrier(h, FOREIGN_RUN_ID)
		expect(admissionRefusalCount()).toBe(refusalsAfterStart + 1)
		expect(h.publishes()).toBe(0)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")

		// The accepted owner's OWN identified terminal reaches the real seam.
		await attemptCompletionWithBarrier(h, RUN_ID)
		await h.sessionEvents.reevaluateDeferredCompletionBarrier()
		await flush()
		expect(h.publishes()).toBe(1)
		expect(h.markerReasonToken()).toBe(STALLED_REASON_TOKEN)
		expect(h.tracker.currentPhase).toBe("error")
		expect(h.tracker.currentWriterId).toBe("session-event-bcb-blocked-stalled-no-progress")
		push("s2")

		// s3 — DUPLICATE publication of the SAME canonical key: the production
		// dedupe (marker reason === reason) refuses re-stamp and re-increment.
		h.applyBlockedOutcome({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			enqueueEpoch: h.epoch(),
			successorAdmissionGeneration: h.generation(),
		})
		await flush()
		expect(h.publishes()).toBe(1)
		expect(h.tracker.currentPhase).toBe("error")
		expect(h.tracker.currentWriterId).toBe("session-event-bcb-blocked-stalled-no-progress")
		push("s3")

		// s4 — STALE captured generation: the generation fence refuses the obsolete
		// publication (captured 0 < live 1); state conserved.
		h.applyBlockedOutcome({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			enqueueEpoch: h.epoch(),
			successorAdmissionGeneration: 0,
		})
		await flush()
		expect(h.publishes()).toBe(1)
		push("s4")

		// s5 — FOREIGN owner control: captured session differs from the marker
		// identity the helper owns → identity guard refuses; state conserved.
		h.applyBlockedOutcome({
			sessionId: FOREIGN_SESSION_ID,
			taskId: TASK_ID,
			enqueueEpoch: h.epoch(),
			successorAdmissionGeneration: h.generation(),
		})
		await flush()
		expect(h.publishes()).toBe(1)
		push("s5")

		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C03_RESULT ${JSON.stringify({
				scenario: SCENARIO_PUBLICATION,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)

	it("SCN_C03_NEW_EPISODE_ADMITS — a genuinely new episode (epoch advance) admits a fresh canonical publication", async () => {
		const model = runModelDriver()[1]!
		const rows: InterventionRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			rows.push(actualRow(h, step))
			evidence.push({ step, evidence: "INDEPENDENT_POSITIVE" })
		}

		// s0 — initial.
		expect(h.generation()).toBe(0)
		expect(h.publishes()).toBe(0)
		expect(h.markerReasonToken()).toBe(0)
		push("s0")

		// s1 — Admit(1) + two receipt-backed held obligations (10, 11).
		const jobA = makeReceiptBackedHeld(h.notify, "cmd_toca_c4_c03_ep_a")
		makeReceiptBackedHeld(h.notify, "cmd_toca_c4_c03_ep_b")
		h.setCanStartRun(false)
		await submitDrainPrompt(h)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.publishes()).toBe(0)
		push("s1")

		// s2 — Observe(1,10,10): the held receipt for job 10 is settled through the
		// REAL consume disposition; the episode epoch advances (minter fence).
		const consumed = h.notify.consumeTerminalReceipt({ jobId: jobA, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(consumed).toBeDefined()
		h.translatorState.getMinter().bumpEpoch()
		expect(h.epoch()).toBe(1)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.publishes()).toBe(0)
		push("s2")

		// s3 — PublishIntervention(1,1,1,1): the NEW episode's canonical key is
		// distinct (epoch 1), so the publication is ADMITTED: counter +1, reason
		// stamped, lifecycle phase written by the same production call.
		//
		// ACT-CLINEMM-VTK-TOCA-C6 — the new episode binds its OWN accepted owner
		// run identity (NEW_EPISODE_RUN_ID, distinct from RUN_ID) through the
		// legitimate ingress; the negative control (anonymous terminal) is
		// refused and never advances the publication counter.
		const refusalsBeforeNewEpisode = admissionRefusalCount()
		await attemptCompletionWithBarrier(h)
		expect(admissionRefusalCount()).toBe(refusalsBeforeNewEpisode + 1)
		expect(h.publishes()).toBe(0)
		expect(h.epoch()).toBe(1)

		await bindAcceptedOwnerStart(h, NEW_EPISODE_RUN_ID)
		await attemptCompletionWithBarrier(h, NEW_EPISODE_RUN_ID)
		await h.sessionEvents.reevaluateDeferredCompletionBarrier()
		await flush()
		expect(h.publishes()).toBe(1)
		expect(h.markerReasonToken()).toBe(STALLED_REASON_TOKEN)
		expect(h.tracker.currentPhase).toBe("error")
		expect(h.tracker.currentWriterId).toBe("session-event-bcb-blocked-stalled-no-progress")
		push("s3")

		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C03_RESULT ${JSON.stringify({
				scenario: SCENARIO_NEW_EPISODE,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)
})
