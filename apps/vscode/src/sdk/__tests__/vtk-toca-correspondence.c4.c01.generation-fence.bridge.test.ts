/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C01 STALE-GENERATION PAIRED WITNESS.
 *
 * Requirement (C01): same/different-owner stale generation callbacks AFTER a
 * successor, a positive CURRENT callback, and phase/writer/generation
 * CONSERVED. Row vocabulary compares the ACTUAL generation, phase and writer
 * (never fixture constants).
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical authority row after each step.
 *   - REAL_PRODUCTION_SEAM (scripted transport — NOT live): the D08
 *     `SdkSessionEventCoordinator` + real `PendingPromptsController` queue +
 *     real `TurnStateTracker` phase/writer + real `BackgroundNotifyCoordinator`
 *     are driven through the SAME ordered microsteps. The generation is the
 *     coordinator's ACTUAL `bcbSuccessorAdmissionGeneration`; the phase/writer are
 *     the ACTUAL committed `TurnStateTracker` values.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1)                    <-> a `pending_prompt_submitted` admission that
 *                                   advances bcbSuccessorAdmissionGeneration by 1
 *                                   and writes `streaming` (writer
 *                                   `session-event-pending-prompt-submitted`).
 *   PhaseWrite(gen,7,1,Stalled) <-> the stalled-verdict publication applied at
 *                                   captured generation `gen` for owner 1,
 *                                   writing `error` (writer
 *                                   `session-event-bcb-blocked-stalled-no-progress`).
 *   PhaseWrite(gen,7,2,Stalled) <-> the SAME verdict applied with a FOREIGN
 *                                   captured owner (2) — production refuses it at
 *                                   the identity guard.
 *
 * DECLARED WRITER-IDENTITY TOKEN MAP (injective over the writers used here):
 *   "unknown-legacy-writer"                          -> 0
 *   "session-event-pending-prompt-submitted"         -> 1
 *   "session-event-bcb-blocked-stalled-no-progress"  -> 7
 * DECLARED PHASE MAP: production "idle" -> Idle, "streaming" -> Streaming,
 *   "error" -> Stalled.
 * DECLARED OWNER TOKEN: (SESSION_ID, TASK_ID) -> 1; a foreign owner -> 2.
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

const SESSION_ID = "sess-toca-c4-c01"
const TASK_ID = "task-toca-c4-c01"
// ACT-CLINEMM-VTK-TOCA-C6 — the ACTUAL run identity for the intended episode/run.
// Independent of the TOCA successor-admission generation and of the episode epoch.
// Transported exactly as the RuntimeEventAdapter emits it: `turn-started.snapshot.runId`
// -> legacy `iteration_start.runId`, and `run-finished.result.runId` -> legacy `done.runId`.
const RUN_ID = "run-toca-c4-c01"
const FOREIGN_RUN_ID = "run-toca-c4-c01-foreign"

const OWNER_TOKEN = 1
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

/** Structured authority row: actual generation, phase, writer token. */
interface AuthorityRow {
	readonly step: string
	readonly gen: number
	readonly phase: "Idle" | "Streaming" | "Stalled"
	readonly writer: number
}
interface AuthorityBlock {
	readonly scenario: string
	readonly rows: AuthorityRow[]
}
const SCENARIO_C01 = "SCN_C01_GENERATION_FENCE"
const C01_STEPS = ["s0", "s1", "s2", "s3", "s4", "s5"] as const

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")

function canonicalRow(r: AuthorityRow): string {
	return `${r.step}|gen=${r.gen}|phase=${r.phase}|writer=${r.writer}`
}

function modelDriverSource(): string {
	const s5Prefix = `[Admit(${OWNER_TOKEN}), PhaseWrite(${OWNER_TOKEN}, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled), Admit(${OWNER_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled), PhaseWrite(2, ${STALLED_WRITER_TOKEN}, 2, Stalled)]`
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`function PhaseName(p: Phase): string { if p == Idle then "Idle" else if p == Streaming then "Streaming" else "Stalled" }`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|gen=", st.gen, "|phase=", PhaseName(st.phase), "|writer=", st.writer, "\\n";`,
		`}`,
		`method Main() {`,
		`  G("${SCENARIO_C01}", "s0", Init());`,
		`  G("${SCENARIO_C01}", "s1", Run(Init(), [Admit(${OWNER_TOKEN})]));`,
		`  G("${SCENARIO_C01}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled)]));`,
		`  G("${SCENARIO_C01}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled), Admit(${OWNER_TOKEN})]));`,
		`  G("${SCENARIO_C01}", "s4", Run(Init(), [Admit(${OWNER_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled), Admit(${OWNER_TOKEN}), PhaseWrite(1, ${STALLED_WRITER_TOKEN}, ${OWNER_TOKEN}, Stalled)]));`,
		`  G("${SCENARIO_C01}", "s5", Run(Init(), ${s5Prefix}));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelBlocks: AuthorityBlock[] | null = null

function runModelDriver(): AuthorityBlock[] {
	if (cachedModelBlocks !== null) return cachedModelBlocks
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c01-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c01-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c01-driver.dfy", "-o", "tocac4c01"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c01.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		const rows: AuthorityRow[] = []
		for (const line of (exec.stdout ?? "").split(/\r?\n/)) {
			const parts = line.trim().split("|")
			if (parts.length !== 5) continue
			const [scenario, step, genPart, phasePart, writerPart] = parts as [string, string, string, string, string]
			if (scenario !== SCENARIO_C01) continue
			if (!/^s\d+$/.test(step)) throw new Error(`model row step malformed: ${line}`)
			const g = /^gen=(\d+)$/.exec(genPart)
			const p = /^phase=(Idle|Streaming|Stalled)$/.exec(phasePart)
			const w = /^writer=(\d+)$/.exec(writerPart)
			if (!g || !p || !w) throw new Error(`model row malformed: ${line}`)
			rows.push({ step, gen: Number(g[1]), phase: p[1] as AuthorityRow["phase"], writer: Number(w[1]) })
		}
		if (rows.length !== C01_STEPS.length) {
			throw new Error(`model driver produced ${rows.length} rows, expected ${C01_STEPS.length}`)
		}
		for (let i = 0; i < C01_STEPS.length; i += 1) {
			if (rows[i]!.step !== C01_STEPS[i]) {
				throw new Error(`model row ${i} is ${rows[i]!.step}, expected ${C01_STEPS[i]}`)
			}
		}
		cachedModelBlocks = [{ scenario: SCENARIO_C01, rows }]
		return cachedModelBlocks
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

interface C01Harness {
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
	readonly enqueued: Array<{ promptId: string; jobId?: string; runtimeControlKind?: string; delivery: string }>
	readonly drains: Array<{ promptId: string; jobId?: string }>
	readonly sends: Array<{ sessionId: string; prompt: string; jobId?: string; runtimeControlKind?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly transitions: Array<{ from: string; to: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly elmDecisions: Array<{ kind: string; reason: string | undefined }>
	readonly generation: () => number
	setCanStartRun: (value: boolean) => void
}

async function flush(ticks = 40): Promise<void> {
	for (let i = 0; i < ticks; i += 1) await new Promise((r) => setTimeout(r, 1))
}

function makeReceiptBackedHeld(notify: BackgroundNotifyCoordinator, tag: string): string {
	const jobId = `cmd_toca_c4_c01_${tag}`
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

async function createHarness(): Promise<C01Harness> {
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
	const phaseWrites: C01Harness["phaseWrites"] = []
	const transitions: C01Harness["transitions"] = []
	const runtimeErrors: C01Harness["runtimeErrors"] = []
	const elmDecisions: C01Harness["elmDecisions"] = []
	const enqueued: C01Harness["enqueued"] = []
	const drains: C01Harness["drains"] = []
	const sends: C01Harness["sends"] = []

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
		send: (input: {
			sessionId: string
			prompt: string
			jobId?: string
			runtimeControlKind?: "completion_continuation_control"
		}) => {
			sends.push({
				sessionId: input.sessionId,
				prompt: input.prompt,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				...(input.runtimeControlKind !== undefined ? { runtimeControlKind: input.runtimeControlKind } : {}),
			})
			return Promise.resolve({ finishReason: "stop" })
		},
		onEnqueue: (input: { promptId: string; jobId?: string; runtimeControlKind?: string; delivery: string }) => {
			enqueued.push({
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				...(input.runtimeControlKind !== undefined ? { runtimeControlKind: input.runtimeControlKind } : {}),
				delivery: input.delivery,
			})
		},
		onBeforeDrain: (input: { promptId: string; jobId?: string }) => {
			drains.push({ promptId: input.promptId, ...(input.jobId !== undefined ? { jobId: input.jobId } : {}) })
		},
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
			const from = tracker.currentPhase
			phaseWrites.push({ phase, writerId: writerId ?? "unknown-legacy-writer" })
			transitions.push({ from, to: phase, writerId: writerId ?? "unknown-legacy-writer" })
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		getElmCompletionAuthorityDecision: (sessionId?: string) => {
			const decision = getElmAuthorityCompletionDecision(sessionId ?? "")
			elmDecisions.push({ kind: decision.kind, reason: (decision as { reason?: string }).reason })
			return decision
		},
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
		runId: "run-toca-c4-c01",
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
		enqueued,
		drains,
		sends,
		phaseWrites,
		transitions,
		runtimeErrors,
		elmDecisions,
		generation: () =>
			(sessionEvents as unknown as { bcbSuccessorAdmissionGeneration: number }).bcbSuccessorAdmissionGeneration,
		setCanStartRun: (value: boolean) => {
			canStartRun = value
		},
	}
}

/**
 * ACT-CLINEMM-VTK-TOCA-C6 — bind the accepted current owner occurrence through
 * the ordinary coordinator ingress using the ACTUAL run identity of the run.
 * The `RuntimeEventAdapter` transports `turn-started.snapshot.runId` onto the
 * legacy `iteration_start.runId`; the coordinator's accepted-owner admission
 * contract (OPD-01-C3-C7/C8) admits an identified terminal ONLY against this
 * independently established owner.
 */
async function bindAcceptedOwnerStart(h: C01Harness, runId: string): Promise<void> {
	await h.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "iteration_start", iteration: 1, runId } as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

/**
 * ACT-CLINEMM-VTK-TOCA-C6 — the run's own terminal, carrying the SAME run
 * identity as its accepted start (`run-finished.result.runId` -> legacy
 * `done.runId`). Called without `runId`, it is the ANONYMOUS negative control.
 */
async function attemptCompletionWithBarrier(h: C01Harness, runId?: string): Promise<void> {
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

/** Number of C8 admission-boundary stale/unidentified terminal refusals logged. */
function admissionRefusalCount(): number {
	const warn = Logger.warn as unknown as { mock?: { calls?: unknown[][] } }
	const calls = warn.mock?.calls ?? []
	return calls.filter(
		(args) =>
			typeof args[0] === "string" && args[0].includes("stale/unidentified terminal rejected at the admission boundary"),
	).length
}

async function submitDrainPrompt(h: C01Harness): Promise<void> {
	await h.sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId: SESSION_ID },
	} as unknown as CoreSessionEvent)
	await flush()
}

function refusalLogged(): boolean {
	const warn = Logger.warn as unknown as { mock?: { calls?: unknown[][] } }
	const calls = warn.mock?.calls ?? []
	return calls.some(
		(args) =>
			typeof args[0] === "string" &&
			args[0].includes("delayed stalled_no_progress verdict refused") &&
			args[0].includes("successor run was admitted"),
	)
}

/** Project the ACTUAL committed tracker phase/writer into the authority row. */
function actualAuthorityRow(h: C01Harness, step: string): AuthorityRow {
	const phase = PHASE_MAP[h.tracker.currentPhase]
	if (phase === undefined) throw new Error(`UNMAPPED_PRODUCTION_PHASE: ${h.tracker.currentPhase}`)
	const writerRaw = h.tracker.currentWriterId as string
	const writer = WRITER_TOKEN_MAP[writerRaw]
	if (writer === undefined) throw new Error(`UNMAPPED_PRODUCTION_WRITER: ${writerRaw}`)
	return { step, gen: h.generation(), phase, writer }
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C01 — stale-generation paired witness", () => {
	let h: C01Harness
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

	it("SCN_C01_GENERATION_FENCE — stale callback fenced, current callback publishes, phase/writer/generation conserved", async () => {
		const model = runModelDriver()[0]!
		const rows: AuthorityRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			rows.push(actualAuthorityRow(h, step))
			evidence.push({ step, evidence: "INDEPENDENT_POSITIVE" })
		}

		// s0 — initial: no admission yet.
		expect(h.generation()).toBe(0)
		expect(h.tracker.currentPhase).toBe("idle")
		expect(h.tracker.currentWriterId).toBe("unknown-legacy-writer")
		push("s0")

		// s1 — Admit(1): ONE pending_prompt_submitted admission advances generation.
		makeReceiptBackedHeld(h.notify, "a")
		h.setCanStartRun(false)
		await submitDrainPrompt(h)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")
		push("s1")

		// s2 — positive CURRENT callback: stalled verdict applied at the CURRENT
		// generation → publishes once (error phase, blocked-stalled writer).
		//
		// ACT-CLINEMM-VTK-TOCA-C6 — negative controls BEFORE the accepted owner
		// start: (a) an ANONYMOUS terminal (no run identity) delivered in the
		// pending-start interval is refused at the C8 admission boundary and
		// never publishes; (b) after the owner is bound, a MISMATCHED run
		// identity is likewise refused. Neither perturbs the conserved
		// generation/phase/writer.
		const refusalsBeforeControls = admissionRefusalCount()
		await attemptCompletionWithBarrier(h)
		expect(admissionRefusalCount()).toBe(refusalsBeforeControls + 1)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")

		await bindAcceptedOwnerStart(h, RUN_ID)
		const refusalsAfterStart = admissionRefusalCount()
		await attemptCompletionWithBarrier(h, FOREIGN_RUN_ID)
		expect(admissionRefusalCount()).toBe(refusalsAfterStart + 1)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("streaming")

		// The accepted owner's OWN identified terminal reaches the real seam.
		await attemptCompletionWithBarrier(h, RUN_ID)
		await h.sessionEvents.reevaluateDeferredCompletionBarrier()
		await flush()
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(1)
		expect(h.generation()).toBe(1)
		expect(h.tracker.currentPhase).toBe("error")
		expect(h.tracker.currentWriterId).toBe("session-event-bcb-blocked-stalled-no-progress")
		push("s2")

		// s3 — SUCCESSOR admitted (same owner): generation advances, streaming
		// reasserted by the admission writer.
		h.setCanStartRun(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.generation()).toBe(2)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")
		push("s3")

		// s4 — SAME-OWNER STALE generation callback after successor: captured
		// predecessor generation (1) older than live (2) → FENCED (logged
		// refusal), phase/writer/generation conserved.
		const staleIdentity = {
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			enqueueEpoch: h.translatorState.getMinter().epoch,
			successorAdmissionGeneration: 1,
		}
		;(
			h.sessionEvents as unknown as {
				applyBlockedCompletionContinuationOutcome: (c: typeof staleIdentity, o: { kind: "stalled_no_progress" }) => void
			}
		).applyBlockedCompletionContinuationOutcome(staleIdentity, { kind: "stalled_no_progress" })
		await flush()
		expect(refusalLogged()).toBe(true)
		expect(h.generation()).toBe(2)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")
		push("s4")

		// s5 — DIFFERENT-OWNER control: captured owner (foreign session) differs →
		// identity guard refuses the publication; state conserved.
		const foreignIdentity = {
			sessionId: "sess-toca-c4-c01-foreign",
			taskId: TASK_ID,
			enqueueEpoch: h.translatorState.getMinter().epoch,
			successorAdmissionGeneration: h.generation(),
		}
		;(
			h.sessionEvents as unknown as {
				applyBlockedCompletionContinuationOutcome: (c: typeof foreignIdentity, o: { kind: "stalled_no_progress" }) => void
			}
		).applyBlockedCompletionContinuationOutcome(foreignIdentity, { kind: "stalled_no_progress" })
		await flush()
		expect(h.generation()).toBe(2)
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(1)
		push("s5")

		// Exact ordered equality against the independently compiled model.
		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C01_RESULT ${JSON.stringify({
				scenario: SCENARIO_C01,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
				ownerToken: OWNER_TOKEN,
			})}`,
		)
	}, 120_000)
})
