/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C09 REMAINDER: AUTHORIZATION-TO-COMMIT CHANGE
 * AND NO DUPLICATE EFFECTIVE COMPLETION AT THE REAL COORDINATOR COMMIT SEAM.
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): the D08
 *     `SdkSessionEventCoordinator.handleSessionEvent` turn-complete commit path
 *     (the real `agent_event` `done` handling → `checkElmCompletionAuthority`
 *     → phase write `session-event-turn-complete-completed` / marker
 *     promotion), the REAL Elm completion authority
 *     (`getElmAuthorityCompletionDecision` driven by the REAL kernel through
 *     `enqueueElmAuthorityRecord`/`flushElmAuthorityForSession`) and the real
 *     `TurnStateTracker` / `MessageTranslatorState` / phase-write sink.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1)              <-> `run_turn_started` authority record (a run is
 *                             active: the real Elm hold reason `active_run`)
 *                             for owner scope A (one real D08 coordinator
 *                             harness / session).
 *   Admit(2)              <-> a SECOND OWNER SCOPE: the model scope identity is
 *                             (owner, gen) and the production owner identity is
 *                             the session, so the second owner is a second real
 *                             D08 coordinator harness (fresh turn-phase state)
 *                             entering with `task_started` + `run_turn_started`.
 *   RunEnd(g, actor)      <-> `agent_turn_done` authority record.
 *   Authorize(actor)      <-> the REAL Elm decision is `authorize` (the hold
 *                             list is empty) — the model's `authorized` becomes
 *                             true exactly when the authorizing decision is
 *                             consulted with `CompletionAuthorized` true.
 *   RegisterObligation    <-> `terminal_committed` authority record (job owned):
 *   + BackgroundJobStarted     the real Elm hold reasons become
 *                             `unconsumed_terminal_observation` +
 *                             `running_background_job`.
 *   Commit(actor, gen)    <-> an `agent_event` `done` (completion attempt) when
 *                             the Elm decision is `authorize`: the coordinator
 *                             writes the phase `completed` (writer
 *                             `session-event-turn-complete-completed`) and
 *                             promotes the completion authority marker. When
 *                             the decision is `hold` (or a hold appears between
 *                             authorization and commit) NO completed phase is
 *                             written — the authorization-to-commit change is
 *                             refused.
 *   Observe(owner,job,job) + <-> `notify_consume_enter` authority record: the
 *   BackgroundJobEnded         real Elm hold reasons drop back to empty.
 *
 * DECLARED ROW: `step|holds=<n>|auth=<0|1>|commits=<n>` where
 *   holds   = model `|HoldReasons|` / production the real Elm decision's
 *             holdReasons count (0 when the decision is `authorize`);
 *   auth    = model `CompletionAuthorized(st)` / production decision kind is
 *             `authorize`;
 *   commits = model `commits` / production count of EFFECTIVE completion
 *             transitions: a phase `completed` write (writer
 *             `session-event-turn-complete-completed`) whose PRIOR tracked turn
 *             phase was NOT already `completed`.
 *
 * DECLARED ABSTRACTION GAP (duplicate-completion replay): the model's Commit is
 * once-per-scope (`completedScopes`), so a same-scope duplicate Commit is a
 * no-op. The production phase-write sink is NOT keyed by scope: a replayed
 * `agent_event` `done` in the same already-completed scope re-writes the
 * `completed` phase (a redundant, state-idempotent second write — recorded in
 * the evidence `completedWriters` list as two entries at s8/s13). The model's
 * "no duplicate EFFECTIVE completion" is therefore measured at the production
 * EFFECTIVE transition (non-`completed` -> `completed`), which is 1 at s8 and 2
 * at s13 after the second owner scope committed — an identity with the model
 * `commits` counter.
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
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	isElmAuthorityAvailable,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "@/sdk/completion-authority-elm-authority-runtime"
import { PendingPromptsController } from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"
import { resetCompletionContinuationUpstreamForTests } from "../completion-continuation-upstream-runtime"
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
const REAL_COMPLETION_KERNEL_PATH = join(REPO, "apps/vscode/elm/completion-authority/vendor/completion-authority.js")
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}
const SCENARIO = "SCN_C09_COMMIT_AUTHORIZATION"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12", "s13"] as const
const PUB_SCENARIO = "SCN_C09_PUBLICATION_AUTHORITY"
const PUB_STEPS = Array.from({ length: 15 }, (_, i) => `s${i}`) as readonly string[]

interface CommitRow {
	readonly step: string
	readonly holds: number
	readonly auth: number
	readonly commits: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: CommitRow): string => `${r.step}|holds=${r.holds}|auth=${r.auth}|commits=${r.commits}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|holds=", |HoldReasons(st)|, "|auth=", (if CompletionAuthorized(st) then 1 else 0), "|commits=", st.commits, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [RunEnd(1, 1)];`,
		`  var e3 := e2 + [Authorize(1)];`,
		`  var e4 := e3 + [RegisterObligation(10, 5), BackgroundJobStarted(1)];`,
		`  var e5 := e4 + [Commit(1, 1)];`,
		`  var e6 := e5 + [RecordReceipt(10), Observe(1, 10, 10), BackgroundJobEnded(1)];`,
		`  var e7 := e6 + [Commit(1, 1)];`,
		`  var e8 := e7 + [Commit(1, 1)];`,
		`  var e9 := e8 + [Admit(2)];`,
		`  var e10 := e9 + [RunEnd(2, 2)];`,
		`  var e11 := e10 + [Authorize(2)];`,
		`  var e12 := e11 + [Commit(2, 2)];`,
		`  var e13 := e12 + [Commit(2, 2)];`,
		`  G("${SCENARIO}", "s0", Init());`,
		`  G("${SCENARIO}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO}", "s8", Run(Init(), e8));`,
		`  G("${SCENARIO}", "s9", Run(Init(), e9));`,
		`  G("${SCENARIO}", "s10", Run(Init(), e10));`,
		`  G("${SCENARIO}", "s11", Run(Init(), e11));`,
		`  G("${SCENARIO}", "s12", Run(Init(), e12));`,
		`  G("${SCENARIO}", "s13", Run(Init(), e13));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: CommitRow[] | null = null

function runModelDriver(): CommitRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c09commit-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c09-commit-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c09-commit-driver.dfy", "-o", "tocac4c09commit"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c09commit.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: CommitRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 5) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, holdsPart, authPart, commitsPart] = parts as [string, string, string, string, string]
			if (scenario !== SCENARIO) throw new Error(`model row has unknown scenario: ${line}`)
			const h = /^holds=(\d+)$/.exec(holdsPart)
			const a = /^auth=(\d+)$/.exec(authPart)
			const c = /^commits=(\d+)$/.exec(commitsPart)
			if (!h || !a || !c) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({ step, holds: Number(h[1]), auth: Number(a[1]), commits: Number(c[1]) })
		}
		if (rows.length !== STEPS.length) {
			throw new Error(`model driver produced ${rows.length} rows, expected ${STEPS.length}`)
		}
		cachedModelRows = rows
		return rows
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

let cachedPubModelRows: string[] | null = null

/** Canonical model row `step|holds=<n>|auth=<0|1>|pubs=<n>` (pubs == model `commits`). */
function publicationModelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|holds=", |HoldReasons(st)|, "|auth=", (if CompletionAuthorized(st) then 1 else 0), "|pubs=", st.commits, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [RunEnd(1, 1)];`,
		`  var e3 := e2 + [Authorize(1)];`,
		`  var e4 := e3 + [RegisterObligation(10, 5), BackgroundJobStarted(1)];`,
		`  var e5 := e4 + [Commit(1, 1)];`,
		`  var e6 := e5 + [RecordReceipt(10), Observe(1, 10, 10), BackgroundJobEnded(1)];`,
		`  var e7 := e6 + [Commit(1, 1)];`,
		`  var e8 := e7 + [Commit(1, 1)];`,
		`  var e9 := e8 + [Admit(2)];`,
		`  var e10 := e9 + [RunEnd(2, 2)];`,
		`  var e11 := e10 + [Authorize(2)];`,
		`  var e12 := e11 + [Commit(2, 2)];`,
		`  var e13 := e12 + [Commit(1, 1)];`,
		`  var e14 := e13 + [Commit(2, 2)];`,
		`  G("${PUB_SCENARIO}", "s0", Init());`,
		`  G("${PUB_SCENARIO}", "s1", Run(Init(), e1));`,
		`  G("${PUB_SCENARIO}", "s2", Run(Init(), e2));`,
		`  G("${PUB_SCENARIO}", "s3", Run(Init(), e3));`,
		`  G("${PUB_SCENARIO}", "s4", Run(Init(), e4));`,
		`  G("${PUB_SCENARIO}", "s5", Run(Init(), e5));`,
		`  G("${PUB_SCENARIO}", "s6", Run(Init(), e6));`,
		`  G("${PUB_SCENARIO}", "s7", Run(Init(), e7));`,
		`  G("${PUB_SCENARIO}", "s8", Run(Init(), e8));`,
		`  G("${PUB_SCENARIO}", "s9", Run(Init(), e9));`,
		`  G("${PUB_SCENARIO}", "s10", Run(Init(), e10));`,
		`  G("${PUB_SCENARIO}", "s11", Run(Init(), e11));`,
		`  G("${PUB_SCENARIO}", "s12", Run(Init(), e12));`,
		`  G("${PUB_SCENARIO}", "s13", Run(Init(), e13));`,
		`  G("${PUB_SCENARIO}", "s14", Run(Init(), e14));`,
		`}`,
		``,
	].join("\n")
}

function runPublicationModelDriver(): string[] {
	if (cachedPubModelRows !== null) return cachedPubModelRows
	expect(hexOf(readFileSync(MODEL))).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c5-pub-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		writeFileSync(join(work, "toca-c5-pub-driver.dfy"), publicationModelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c5-pub-driver.dfy", "-o", "tocac5pub"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) throw new Error(`publication model build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		const exec = spawnSync(process.execPath, ["tocac5pub.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) throw new Error(`publication model run failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		const rows: string[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 5) throw new Error(`publication model row malformed: ${line}`)
			const [scenario, step] = parts as [string, string, string, string, string]
			if (scenario !== PUB_SCENARIO) throw new Error(`publication model row unknown scenario: ${line}`)
			if (step !== PUB_STEPS[rows.length]) throw new Error(`publication model row step out of order: ${line}`)
			rows.push(`${step}|${parts[2]}|${parts[3]}|${parts[4]}`)
		}
		if (rows.length !== PUB_STEPS.length) {
			throw new Error(`publication model produced ${rows.length} rows, expected ${PUB_STEPS.length}`)
		}
		cachedPubModelRows = rows
		return rows
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

const COMPLETED_WRITER = "session-event-turn-complete-completed"
const SCOPE_A = { sessionId: "session-toca-c4-c09commit-a", taskId: "task-toca-c4-c09commit-a" }
const SCOPE_B = { sessionId: "session-toca-c4-c09commit-b", taskId: "task-toca-c4-c09commit-b" }
const SESSION_ID = SCOPE_A.sessionId
const TASK_ID = SCOPE_A.taskId

interface CompletionCounter {
	effectiveCompleted: number
}

/**
 * ACT-CLINEMM-VTK-TOCA-01-C5 W2-resume A1 — ACTUAL PUBLICATION OBSERVATION.
 *
 * The C4 commit-authorization scenario measured `commits` at the effective
 * `setTurnPhase("completed")` edge (a phase write). C5 A1 requires the ACTUAL
 * authoritative publication: `messages.emitHookMessage` receiving the promoted
 * row carrying `isAuthoritativelyCompletedResult === true`, with identity and
 * cardinality. The two channels are kept SEPARATE:
 *
 *   - `appends`      = completion_result rows emitted via `appendAndEmit`
 *                      (the initial publication/emission of the completion
 *                      proposal — NOT authoritative), and
 *   - `publications` = rows emitted via `emitHookMessage` while carrying the
 *                      authoritative marker.
 *
 * A phase write / effective completion edge is NOT a publication. Connection
 * of these rows to any consumer beyond the `emitHookMessage` seam (webview
 * delivery) is explicitly unestablished by this witness.
 */
interface PublicationSink {
	appends: Array<{ ts: number; say: string; partial: boolean; text: string; marker: boolean }>
	publications: Array<{ ts: number; say: string; text: string; marker: boolean }>
}

interface QueueEntry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
	runtimeControlKind?: "completion_continuation_control"
}

interface C09Harness {
	readonly sessionId: string
	readonly taskId: string
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly phaseWrites: Array<{ phase: string; writerId: string; effective: boolean }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly completedCommits: () => number
}

async function flush(ticks = 40): Promise<void> {
	for (let i = 0; i < ticks; i += 1) await new Promise((r) => setTimeout(r, 1))
}

async function emitAuthorityRecord(sessionId: string, record: Record<string, unknown>): Promise<void> {
	enqueueElmAuthorityRecord(record)
	await flushElmAuthorityForSession(sessionId)
}

async function createHarness(
	scope: { sessionId: string; taskId: string },
	counter: CompletionCounter,
	sink?: PublicationSink,
	sharedMinter?: MessageIdMinter,
): Promise<C09Harness> {
	const minter = sharedMinter ?? new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: C09Harness["phaseWrites"] = []
	const runtimeErrors: C09Harness["runtimeErrors"] = []

	const queue = {
		sessionId: scope.sessionId,
		pendingPrompts: [] as QueueEntry[],
		aborting: false,
		drainingPendingPrompts: false,
		replayingQueuedPrompt: false,
		status: "running",
		agent: {
			canStartRun: () => false,
			notifyPendingUserMessage: () => {},
		},
	}

	const sessionEventsRef: { current?: SdkSessionEventCoordinator } = {}

	const controller = new PendingPromptsController({
		getSession: (sessionId: string) => (sessionId === scope.sessionId ? (queue as never) : undefined),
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
					sessionId: scope.sessionId,
					sdkHost: { send: () => Promise.resolve() },
					unsubscribe: () => undefined,
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
			setQueuedPromptCount: () => undefined,
		},
		messages: {
			appendAndEmit: (messages: unknown) => {
				if (!sink || !Array.isArray(messages)) return
				for (const raw of messages as Array<Record<string, unknown>>) {
					if (raw.say !== "completion_result") continue
					sink.appends.push({
						ts: Number(raw.ts),
						say: String(raw.say),
						partial: raw.partial === true,
						text: String(raw.text ?? ""),
						marker: raw.isAuthoritativelyCompletedResult === true,
					})
				}
			},
			emitHookMessage: (message: unknown) => {
				if (!sink) return
				const raw = (message ?? {}) as Record<string, unknown>
				if (raw.say !== "completion_result") return
				sink.publications.push({
					ts: Number(raw.ts),
					say: String(raw.say),
					text: String(raw.text ?? ""),
					marker: raw.isAuthoritativelyCompletedResult === true,
				})
			},
		},
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: scope.taskId }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			const writer = writerId ?? "unknown-legacy-writer"
			const prevPhase = tracker.currentPhase
			const effective = phase === "completed" && prevPhase !== "completed"
			phaseWrites.push({ phase, writerId: writer, effective })
			if (effective) counter.effectiveCompleted += 1
			tracker.setWithWriter(phase, anchorTs, { writerId: writer as never })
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
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getIrrecoverableOwnedTerminalJobIds: () => [],
		getUnrecoverableSettledOwnedTerminalJobIds: () => [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: () => Promise.resolve({ kind: "delivered" as const }),
		liveTools: () => ["command_status", "submit_and_exit"],
		taskTelemetry: {
			recordRuntimeError: (incident: { source: string; correlationId: string }) => {
				runtimeErrors.push({ source: incident.source, correlationId: incident.correlationId })
			},
		} as never,
	} as unknown as SdkSessionEventCoordinatorOptions)
	sessionEventsRef.current = sessionEvents

	return {
		sessionId: scope.sessionId,
		taskId: scope.taskId,
		sessionEvents,
		translatorState,
		tracker,
		phaseWrites,
		runtimeErrors,
		completedCommits: () => counter.effectiveCompleted,
	}
}

async function attemptCommit(h: C09Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: h.sessionId,
			event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

/** Project the ACTUAL real Elm decision (kind + holdReasons count) + ACTUAL committed completions. */
function actualRow(h: C09Harness, step: string): CommitRow {
	const decision = getElmAuthorityCompletionDecision(h.sessionId)
	if (decision.kind === "failure") {
		throw new Error(`UNEXPECTED_ELM_DECISION_FAILURE at ${step}: ${String((decision as { reason?: string }).reason)}`)
	}
	return {
		step,
		holds: decision.kind === "hold" ? decision.holdReasons.length : 0,
		auth: decision.kind === "authorize" ? 1 : 0,
		commits: h.completedCommits(),
	}
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C09 remainder — authorization-to-commit change and no duplicate effective completion", () => {
	let h: C09Harness
	const counter: CompletionCounter = { effectiveCompleted: 0 }

	beforeEach(async () => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		expect(isElmAuthorityAvailable()).toBe(true)
		counter.effectiveCompleted = 0
		h = await createHarness(SCOPE_A, counter)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
		resetElmAuthorityForTests()
	})

	it("SCN_C09_COMMIT_AUTHORIZATION — authorize, hold before commit refused, discharge commits once, duplicate refused, new generation commits once", async () => {
		const model = runModelDriver()
		const rows: CommitRow[] = []
		const evidence: Array<{ step: string; row: string; completedWriters: string }> = []
		const push = (step: string): void => {
			const row = actualRow(h, step)
			rows.push(row)
			evidence.push({
				step,
				row: canonicalRow(row),
				completedWriters: h.phaseWrites
					.filter((w) => w.phase === "completed")
					.map((w) => w.writerId)
					.join(","),
			})
		}

		// s0 — task_started only: no active run, no hold → real Elm decision authorize; no commit.
		await emitAuthorityRecord(SESSION_ID, { stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(actualRow(h, "s0").holds).toBe(0)
		expect(actualRow(h, "s0").auth).toBe(1)
		expect(h.completedCommits()).toBe(0)
		push("s0")

		// s1 — Admit(1): run_turn_started → real Elm hold active_run → not authorized.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "run_turn_started",
			sessionId: SESSION_ID,
			runId: "run-toca-c4-c09commit-1",
			origin: "explicit_user",
		})
		expect(actualRow(h, "s1").holds).toBe(1)
		push("s1")

		// s2 — RunEnd(1,1): agent_turn_done → holds cleared → authorized.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "agent_turn_done",
			sessionId: SESSION_ID,
			runId: "run-toca-c4-c09commit-1",
		})
		expect(actualRow(h, "s2").holds).toBe(0)
		push("s2")

		// s3 — Authorize(1): the real Elm decision is authorize (no state change).
		expect(actualRow(h, "s3").auth).toBe(1)
		push("s3")

		// s4 — RegisterObligation(10,5) + BackgroundJobStarted(1): terminal_committed
		// → the real Elm hold reasons become unconsumed_terminal_observation +
		// running_background_job (2 holds).
		await emitAuthorityRecord(SESSION_ID, {
			stage: "terminal_committed",
			sessionId: SESSION_ID,
			jobId: "job-toca-c4-c09commit-10",
			ownerId: "owner-toca-c4-c09commit",
			terminalKind: "owned",
		})
		expect(actualRow(h, "s4").holds).toBe(2)
		push("s4")

		// s5 — Commit(1,1) attempted WITH the hold present: the authorization-to-commit
		// change is REFUSED — the Elm decision is hold, NO completed phase is written.
		await attemptCommit(h)
		expect(actualRow(h, "s5").auth).toBe(0)
		expect(h.completedCommits()).toBe(0)
		expect(h.phaseWrites.filter((w) => w.phase === "completed").length).toBe(0)
		push("s5")

		// s6 — Observe(1,10,10) + BackgroundJobEnded(1): notify_consume_enter → holds cleared.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "notify_consume_enter",
			sessionId: SESSION_ID,
			jobId: "job-toca-c4-c09commit-10",
		})
		expect(actualRow(h, "s6").holds).toBe(0)
		expect(actualRow(h, "s6").auth).toBe(1)
		push("s6")

		// s7 — Commit(1,1): authorized → the real coordinator commits the completed
		// phase ONCE under writer session-event-turn-complete-completed.
		await attemptCommit(h)
		expect(h.completedCommits()).toBe(1)
		expect(h.phaseWrites.filter((w) => w.phase === "completed").every((w) => w.writerId === COMPLETED_WRITER)).toBe(true)
		push("s7")

		// s8 — duplicate Commit(1,1): NO second effective completion.
		await attemptCommit(h)
		expect(h.completedCommits()).toBe(1)
		push("s8")

		// s9 — Admit(2): a SECOND OWNER SCOPE enters (the model scope identity is
		// (owner, gen); the production owner identity is the session). A second
		// real D08 coordinator harness with a fresh turn-phase state receives
		// task_started + run_turn_started → active_run hold → not authorized;
		// the effective completion count is conserved across the two scopes.
		h = await createHarness(SCOPE_B, counter)
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "task_started",
			sessionId: SCOPE_B.sessionId,
			taskId: SCOPE_B.taskId,
		})
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "run_turn_started",
			sessionId: SCOPE_B.sessionId,
			runId: "run-toca-c4-c09commit-b1",
			origin: "explicit_user",
		})
		expect(actualRow(h, "s9").holds).toBe(1)
		expect(actualRow(h, "s9").auth).toBe(0)
		push("s9")

		// s10 — RunEnd(2,2): agent_turn_done → holds cleared → authorized.
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "agent_turn_done",
			sessionId: SCOPE_B.sessionId,
			runId: "run-toca-c4-c09commit-b1",
		})
		expect(actualRow(h, "s10").holds).toBe(0)
		push("s10")

		// s11 — Authorize(2): the real Elm decision is authorize.
		expect(actualRow(h, "s11").auth).toBe(1)
		push("s11")

		// s12 — Commit(2,2): the second owner scope commits ONCE (idle → completed,
		// an EFFECTIVE completion).
		await attemptCommit(h)
		expect(h.completedCommits()).toBe(2)
		push("s12")

		// s13 — duplicate Commit(2,2): NO third effective completion.
		await attemptCommit(h)
		expect(h.completedCommits()).toBe(2)
		push("s13")

		// Exact paired comparison (the model is never fitted to the observations).
		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// Explicit outcome discriminating assertions (retained):
		expect(rows[5]?.commits).toBe(0) // refused while hold present
		expect(rows[7]?.commits).toBe(1) // committed once after discharge
		expect(rows[8]?.commits).toBe(1) // duplicate refused
		expect(rows[12]?.commits).toBe(2) // second owner scope commits once
		expect(rows[13]?.commits).toBe(2) // duplicate refused

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C09_COMMIT_RESULT ${JSON.stringify({
				scenario: SCENARIO,
				model: model.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)
})

describe("ACT-CLINEMM-VTK-TOCA-01-C5 C09 — actual authoritative publication authority", () => {
	const sink: PublicationSink = { appends: [], publications: [] }
	const counter: CompletionCounter = { effectiveCompleted: 0 }
	// Production uses ONE process-wide MessageIdMinter; a per-harness minter would
	// fork `ts` identity across scopes. Share one so publication identity is real.
	let sharedMinter: MessageIdMinter
	let h: C09Harness

	beforeEach(async () => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		expect(isElmAuthorityAvailable()).toBe(true)
		sink.appends.length = 0
		sink.publications.length = 0
		counter.effectiveCompleted = 0
		sharedMinter = new MessageIdMinter()
		h = await createHarness(SCOPE_A, counter, sink, sharedMinter)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
		resetElmAuthorityForTests()
	})

	/** Model row: step|holds=<n>|auth=<0|1>|pubs=<n> (model pubs == st.commits). */
	const pubRow = (step: string): string => {
		const decision = getElmAuthorityCompletionDecision(h.sessionId)
		if (decision.kind === "failure") {
			throw new Error(`UNEXPECTED_ELM_DECISION_FAILURE at ${step}: ${String((decision as { reason?: string }).reason)}`)
		}
		const holds = decision.kind === "hold" ? decision.holdReasons.length : 0
		const auth = decision.kind === "authorize" ? 1 : 0
		const pubs = sink.publications.filter((p) => p.marker).length
		return `${step}|holds=${holds}|auth=${auth}|pubs=${pubs}`
	}

	let proposalCount = 0
	async function proposeCompletion(summary: string): Promise<void> {
		const toolCallId = `tc-pub-${++proposalCount}`
		h.translatorState.setStreamingToolContext("submit_and_exit", { summary })
		await h.sessionEvents.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: h.sessionId,
				event: {
					type: "content_start",
					contentType: "tool",
					toolName: "submit_and_exit",
					toolCallId,
					input: { summary },
				},
			},
		} as unknown as CoreSessionEvent)
		await h.sessionEvents.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: h.sessionId,
				event: { type: "content_end", contentType: "tool", toolName: "submit_and_exit", toolCallId, input: { summary } },
			},
		} as unknown as CoreSessionEvent)
		await flush()
	}

	async function sendDone(): Promise<void> {
		await h.sessionEvents.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: h.sessionId,
				event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
			},
		} as unknown as CoreSessionEvent)
		await flush()
	}

	it("SCN_C09_PUBLICATION_AUTHORITY — held-after-authorization refusal, one authoritative publication per authorized commit, replay and next-generation", async () => {
		const model = runPublicationModelDriver()
		const rows: string[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			const row = pubRow(step)
			rows.push(row)
			evidence.push({
				step,
				evidence: `row=${row};appends=${sink.appends.length};publications=${sink.publications.length};pubsTs=${sink.publications.map((p) => p.ts).join(",")}`,
			})
		}

		// s0 — task_started: no holds, authorize, no publication.
		await emitAuthorityRecord(SESSION_ID, { stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(sink.publications).toHaveLength(0)
		push("s0")

		// s1 — Admit(1): active run → active_run hold.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "run_turn_started",
			sessionId: SESSION_ID,
			runId: "run-toca-c5-pub-1",
			origin: "explicit_user",
		})
		expect(pubRow("s1")).toContain("holds=1")
		push("s1")

		// s2 — RunEnd(1,1): agent_turn_done → authorize.
		await emitAuthorityRecord(SESSION_ID, { stage: "agent_turn_done", sessionId: SESSION_ID, runId: "run-toca-c5-pub-1" })
		push("s2")

		// s3 — Authorize(1): no state change.
		push("s3")

		// s4 — RegisterObligation(10,5) + BackgroundJobStarted(1): terminal_committed
		// owned → unconsumed_terminal_observation + running_background_job.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "terminal_committed",
			sessionId: SESSION_ID,
			jobId: "job-toca-c5-pub-10",
			ownerId: "owner-toca-c5-pub",
			terminalKind: "owned",
		})
		expect(pubRow("s4")).toContain("holds=2")
		push("s4")

		// s5 — Commit(1,1) WITH the hold present: a real completion proposal is
		// emitted (appendAndEmit, non-authoritative) and the turn-complete is
		// REFUSED by the Elm authority → NO authoritative publication.
		await proposeCompletion("held-after-authorization attempt")
		await sendDone()
		expect(sink.publications.filter((p) => p.marker)).toHaveLength(0)
		expect(h.completedCommits()).toBe(0)
		push("s5")

		// s6 — Observe(1,10,10) + BackgroundJobEnded(1): notify_consume_enter → holds cleared.
		await emitAuthorityRecord(SESSION_ID, {
			stage: "notify_consume_enter",
			sessionId: SESSION_ID,
			jobId: "job-toca-c5-pub-10",
		})
		expect(pubRow("s6")).toContain("holds=0")
		push("s6")

		// s7 — Commit(1,1): authorized → the REAL commit promotes the accepted
		// completion row in place and emits EXACTLY ONE authoritative publication.
		await sendDone()
		expect(sink.publications).toHaveLength(1)
		const firstPublication = sink.publications[0]!
		expect(firstPublication.marker).toBe(true)
		expect(firstPublication.say).toBe("completion_result")
		const acceptedAppend = [...sink.appends].reverse().find((a) => a.partial === false)!
		expect(firstPublication.ts).toBe(acceptedAppend.ts)
		expect(firstPublication.text).toBe(acceptedAppend.text)
		push("s7")

		// s8 — same-owner/session replay BEFORE successor admission: the promotion
		// target was consumed at s7, so NO second authoritative publication.
		await sendDone()
		expect(sink.publications).toHaveLength(1)
		push("s8")

		// s9 — Admit(2): second owner scope admitted (fresh coordinator harness).
		h = await createHarness(SCOPE_B, counter, sink, sharedMinter)
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "task_started",
			sessionId: SCOPE_B.sessionId,
			taskId: SCOPE_B.taskId,
		})
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "run_turn_started",
			sessionId: SCOPE_B.sessionId,
			runId: "run-toca-c5-pub-b1",
			origin: "explicit_user",
		})
		expect(pubRow("s9")).toContain("holds=1")
		push("s9")

		// s10 — RunEnd(2,2): authorize.
		await emitAuthorityRecord(SCOPE_B.sessionId, {
			stage: "agent_turn_done",
			sessionId: SCOPE_B.sessionId,
			runId: "run-toca-c5-pub-b1",
		})
		push("s10")

		// s11 — Authorize(2).
		push("s11")

		// s12 — Commit(2,2): successor generation proposes and commits → exactly
		// one NEW authoritative publication with a distinct ts.
		await proposeCompletion("successor generation completion")
		await sendDone()
		expect(sink.publications).toHaveLength(2)
		const secondPublication = sink.publications[1]!
		expect(secondPublication.marker).toBe(true)
		expect(secondPublication.ts).not.toBe(firstPublication.ts)
		push("s12")

		// s13 — Commit(1,1) after successor admission: replay of the SUPERSEDED
		// owner/session scope → no new publication.
		const staleScope = await createHarness(SCOPE_A, { effectiveCompleted: 0 }, sink, sharedMinter)
		await staleScope.sessionEvents.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: staleScope.sessionId,
				event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
			},
		} as unknown as CoreSessionEvent)
		await flush()
		expect(sink.publications).toHaveLength(2)
		push("s13")

		// s14 — duplicate Commit(2,2): no third publication.
		await sendDone()
		expect(sink.publications).toHaveLength(2)
		push("s14")

		// Exact paired comparison against the byte-conserved formal model.
		expect(rows).toEqual(model)

		// Explicit discriminations retained.
		expect(rows[5]).toContain("pubs=0") // refused while held — no publication
		expect(rows[7]).toContain("pubs=1") // authorized commit publishes exactly once
		expect(rows[8]).toContain("pubs=1") // replay does not republish
		expect(rows[12]).toContain("pubs=2") // successor generation publishes once
		expect(rows[13]).toContain("pubs=2") // stale-owner replay does not publish
		expect(rows[14]).toContain("pubs=2") // duplicate does not publish

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C09_COMMIT_RESULT ${JSON.stringify({
				scenario: PUB_SCENARIO,
				model,
				prod: rows,
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)
})
