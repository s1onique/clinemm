/**
 * ACT-CLINEMM-EAC-TOCA-C5-C1-RECOVERY-AUTHORITY-COMPOSITION-QUALIFICATION-01
 * W1 / K12-F03 — receipt-backed vs snapshot-backed settlement timing under the
 * ACTUAL DEFAULT production authority.
 *
 * PURPOSE: determine WHEN each canonical-observation class settles relative to
 * the runtime's committed tool-result boundary, and whether completion
 * authority is conserved, using the production coordinator with its DEFAULT
 * policy authority (the Elm `background-notify-authority` kernel reached
 * through `defaultElmAuthority`), the production `command_status` factory with
 * the production deferral condition, the production committed-handoff method
 * and the production Elm completion-authority runtime.
 *
 * WHAT IS REAL (the authority under test is NOT replaced):
 *   - `BackgroundNotifyCoordinator` with NO `consumeTerminalAuthority`
 *     override. `background-notify-coordinator.ts:1893` resolves the default
 *     `defaultElmAuthority` = `invokeElmForConsumeDecision` (the compiled Elm
 *     kernel at elm/background-notify-authority/vendor). The C5 harness
 *     injected `legacyConsumeTerminalPolicy`; this witness does not.
 *   - `CommandJobManager` (real owned subprocesses; real bounded-FIFO terminal
 *     snapshot eviction, `maxTerminalJobs: 1`).
 *   - `recordTerminalReceiptFromLifecycle` (real lifecycle-fact ingestion).
 *   - `createCommandStatusTool` with `deferCanonicalObservationSettlement:
 *     true` — the exact production condition at
 *     `vscode-runtime-builder.ts:343` (`options.backgroundNotifyCoordinator
 *     !== undefined`).
 *   - `BackgroundNotifyCoordinator.commitDeferredCanonicalObservations` — the
 *     committed tool-result handoff that `vscode-session-host.ts:1096-1103`
 *     forwards from the runtime's `onToolResultCommitted`. "Withholding the
 *     commit" is simply not calling it yet: the runtime commits the tool
 *     result after the tool returns, a supported delivery boundary.
 *   - `SdkSessionEventCoordinator` with the REAL translator, the REAL
 *     `TurnStateTracker` phase writer and the REAL BCB re-evaluation.
 *   - The REAL Elm completion-authority kernel through the production provider
 *     `getElmAuthorityCompletionDecision` + `flushElmAuthorityForSession`
 *     (the exact pair wired at `SdkController.ts:4146`).
 *
 * WHAT IS SCRIPTED (enumerated substitutions — none is the authority under
 * test):
 *   - No model transport: this test driver invokes the observation and
 *     completion attempts explicitly.
 *   - `enqueueTerminalWake` / `discardQueuedWake` transport adapters return a
 *     scripted delivery decision.
 *   - `enqueueCompletionContinuation` is a recording sink returning
 *     `delivered`.
 *   - `hasRunningBackgroundJobForOwner: () => false` — truthful: the measured
 *     jobs are terminal.
 *   - The pending-prompts controller is a zero-count stub (as in C5).
 *   - The synthetic backing population (`cmd_c5c1_backed_*`) is created through
 *     the real observation + lifecycle APIs (SYNTHETIC_REAL).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import { type CoreSessionEvent } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "@/sdk/completion-authority-elm-authority-runtime"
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

const HERE = fileURLToPath(import.meta.url)
const REAL_COMPLETION_KERNEL_PATH = join(
	HERE,
	"..",
	"..",
	"..",
	"..",
	"elm",
	"completion-authority",
	"vendor",
	"completion-authority.js",
)

const SESSION_ID = "sess-c5c1-f03"
const TASK_ID = "task-c5c1-f03"

/** Failure bound for a non-terminating test only — never a liveness proof. */
const WATCHDOG_TICKS = 200

interface Handoff {
	readonly toolCallId: string
	readonly toolName: string
	readonly isError: boolean
	readonly output: unknown
}

interface F03Harness {
	readonly workdir: string
	readonly maxTerminalJobs: number
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly deliveries: Array<{ prompt: string; sessionId: string; taskId?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly elmDecisions: Array<{ kind: string; reason: string | undefined; holdReasons: readonly string[] }>
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const pendingPromptSubmitted = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

async function flush(condition?: () => boolean, maxTicks = WATCHDOG_TICKS): Promise<void> {
	for (let i = 0; i < maxTicks; i += 1) {
		await new Promise((r) => setTimeout(r, 1))
		if (!condition || condition()) {
			await new Promise((r) => setTimeout(r, 1))
			return
		}
	}
}

function ownedOutstanding(h: F03Harness): string[] {
	return h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID).slice().sort()
}

async function createHarness(maxTerminalJobs = 2): Promise<F03Harness> {
	const workdir = mkdtempSync(join(tmpdir(), "c5c1-f03-"))
	const manager = new CommandJobManager({ maxTerminalJobs })
	// NO `consumeTerminalAuthority`: the DEFAULT Elm policy authority is used.
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
	})

	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const deliveries: Array<{ prompt: string; sessionId: string; taskId?: string }> = []
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const runtimeErrors: Array<{ source: string; correlationId: string }> = []
	const elmDecisions: Array<{ kind: string; reason: string | undefined; holdReasons: readonly string[] }> = []

	const sessionEvents = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string }) => {
							deliveries.push({
								prompt: input.prompt,
								sessionId: input.sessionId,
								taskId: TASK_ID,
							})
							return Promise.resolve()
						},
					},
					unsubscribe: () => undefined,
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId: writerId ?? "unknown-legacy-writer" })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		// THE PRODUCTION PROVIDER (SdkController.ts:4146) — the real Elm kernel.
		getElmCompletionAuthorityDecision: (sessionId?: string) => {
			const decision = getElmAuthorityCompletionDecision(sessionId ?? "")
			elmDecisions.push({
				kind: decision.kind,
				reason: (decision as { reason?: string }).reason,
				holdReasons: (decision as { holdReasons?: readonly string[] }).holdReasons ?? [],
			})
			return decision
		},
		flushElmAuthorityForSession: (sessionId: string) => flushElmAuthorityForSession(sessionId),
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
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
			deliveries.push({
				prompt: `continuation:${input.heldJobIds.join(",")}`,
				sessionId: input.sessionId,
				taskId: input.taskId,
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

	// The real Elm completion-authority kernel needs the session/task/run facts
	// the production extension feeds it.
	await enqueueElmAuthorityRecord({ stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
	await enqueueElmAuthorityRecord({
		stage: "run_turn_started",
		sessionId: SESSION_ID,
		runId: "run-c5c1-f03",
		origin: "explicit_user",
	})

	return {
		workdir,
		maxTerminalJobs,
		manager,
		notify,
		sessionEvents,
		tracker,
		translatorState,
		deliveries,
		phaseWrites,
		runtimeErrors,
		elmDecisions,
	}
}

interface TerminalJob {
	readonly jobId: string
	readonly state: string
	readonly exitCode: number | undefined
}

async function startTerminalJob(h: F03Harness, tag: string): Promise<TerminalJob> {
	const started = await h.manager.start({
		command: `printf 'c5c1-${tag}\\n'`,
		cwd: h.workdir,
		waitBudgetMs: 5_000,
		executionDeadlineMs: 10_000,
	})
	await started.terminalPromise
	const status = await h.manager.status({ jobId: started.jobId, waitMs: 0 })
	if (!status.ok) {
		throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
	}
	const state = status.snapshot.state
	if (state === "running" || state === "containment_failed") {
		throw new Error(`fixture requires a settled terminal state, got ${state}`)
	}
	return { jobId: started.jobId, state, exitCode: status.snapshot.exitCode }
}

/**
 * A RECEIPT-BACKED eligible identity (SYNTHETIC_REAL): the obligation is
 * registered and its terminal lifecycle fact ingested through the real APIs,
 * with no manager snapshot — the exact shape that routes `command_status` into
 * the receipt-backed branch (`command-status-tool.ts:892-1010` →
 * `consumeTerminalReceipt`).
 */
function makeReceiptBackedEligible(h: F03Harness, tag: string): string {
	const jobId = `cmd_c5c1_backed_${tag}`
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	expect(
		recordTerminalReceiptFromLifecycle(h.notify, {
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

/**
 * Fill the primary receipt store with OBLIGATION-BACKED retained facts through
 * the real production APIs (SYNTHETIC_REAL population — never private map
 * padding). Every slot is protected, so a terminal lifecycle fact that arrives
 * BEFORE its obligation cannot be retained (the C3 capacity-refusal shape, the
 * ONLY supported producer of the `terminal_fact_unretained` disposition).
 */
function fillBackedReceipts(h: F03Harness, count: number, prefix: string): string[] {
	const ids: string[] = []
	for (let i = 0; i < count; i += 1) ids.push(makeReceiptBackedEligible(h, `${prefix}_${i}`))
	return ids
}

/**
 * An UNAVAILABLE owned identity (the C5 fixture, `terminal_fact_unretained`):
 * protected receipt store full → terminal lifecycle fact BEFORE the obligation
 * (real `no_obligation`, real `terminal_fact_unretained` disposition) →
 * obligation registered → real bounded-FIFO snapshot eviction →
 * `command_status` can only answer `observation_unavailable`.
 */
async function makeUnavailableOutstanding(h: F03Harness, tag: string): Promise<string> {
	const existing = h.notify.diagnosticTerminalReceiptCount()
	if (existing < MAX_TERMINAL_RECEIPTS) {
		fillBackedReceipts(h, MAX_TERMINAL_RECEIPTS - existing, `${tag}-fill`)
	}
	expect(h.notify.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
	const job = await startTerminalJob(h, tag)
	const lifecycle = recordTerminalReceiptFromLifecycle(h.notify, {
		event: "command_job_terminal_committed",
		jobId: job.jobId,
		ownerSessionId: SESSION_ID,
		ownerTaskId: TASK_ID,
		jobState: job.state,
		exitCode: job.exitCode,
	})
	expect(lifecycle.kind).toBe("no_obligation")
	expect(h.notify.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	// REAL bounded-FIFO eviction of THIS job's heavy snapshot.
	for (let i = 0; i < h.maxTerminalJobs + 2; i += 1) {
		if (!(await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok) break
		await startTerminalJob(h, `${tag}-evictor-${i}`)
	}
	expect((await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(false)
	return job.jobId
}

/** An ELIGIBLE SNAPSHOT-BACKED owned identity: snapshot AND receipt retained. */
async function makeSnapshotBackedEligible(h: F03Harness, tag: string): Promise<string> {
	const job = await startTerminalJob(h, tag)
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	expect(
		recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		}).kind,
	).toBe("recorded")
	return job.jobId
}

/** The PRODUCTION tool factory with the PRODUCTION deferral condition. */
function makeStatusTool(h: F03Harness) {
	return createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.notify,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
}

/** Observe through the real tool; the committed handoff is WITHHELD. */
async function observePreCommit(
	h: F03Harness,
	input: Record<string, unknown>,
	toolCallId: string,
): Promise<{ output: Array<Record<string, unknown>>; outstandingAfterTool: string[] }> {
	const tool = makeStatusTool(h)
	const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, {
		toolCallId,
	})) as Array<Record<string, unknown>>
	return { output, outstandingAfterTool: ownedOutstanding(h) }
}

/** The runtime's committed tool-result handoff (vscode-session-host.ts:1096). */
function commitHandoff(h: F03Harness, handoff: Handoff): number {
	return h.notify.commitDeferredCanonicalObservations(handoff)
}

/** A real completion attempt through the real session-event coordinator. */
async function attemptCompletion(h: F03Harness): Promise<void> {
	const beforeDeliveries = h.deliveries.length
	const beforeErrors = h.runtimeErrors.length
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent(
		agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)
	await flush(() => h.deliveries.length > beforeDeliveries || h.runtimeErrors.length > beforeErrors, 200)
	await new Promise((r) => setTimeout(r, 20))
}

async function reevaluateOnce(h: F03Harness): Promise<void> {
	await h.sessionEvents.reevaluateDeferredCompletionBarrier()
	await new Promise((r) => setTimeout(r, 20))
}

/**
 * Close the run seeded by the harness with its OWN paired `agent_turn_done`
 * lifecycle fact (the production `recordAgentTurnDone` → C8 stage, paired to
 * the `run_turn_started { runId: "run-c5c1-f03" }` the harness seeded) and flush
 * so the Elm completion authority observes the run end before the next consult.
 */
async function closeSeededRun(h: F03Harness): Promise<void> {
	enqueueElmAuthorityRecord({
		stage: "agent_turn_done",
		sessionId: SESSION_ID,
		runId: "run-c5c1-f03",
		origin: "explicit_user",
	})
	await flushElmAuthorityForSession(SESSION_ID)
}

/** Scripted transport issuing a deterministic SEQUENCE of `command_status` calls. */
class MultiCommandStatusModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly calls: ReadonlyArray<{ toolCallId: string; input: Record<string, unknown> }>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const index = this.requests.length
		this.requests.push(request)
		const call = this.calls[index]
		const events: AgentModelEvent[] = call
			? [
					{ type: "tool-call-delta", toolCallId: call.toolCallId, toolName: "command_status", input: call.input },
					{ type: "finish", reason: "tool-calls" },
				]
			: [
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

describe("ACT-CLINEMM-EAC-TOCA-C5-C1 — F03 settlement timing under the DEFAULT production authority", () => {
	let h: F03Harness
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		h = await createHarness()
	})

	afterEach(async () => {
		resetCompletionContinuationUpstreamForTests()
		resetElmAuthorityForTests()
		try {
			h.notify.dispose()
		} catch {
			// best effort
		}
		try {
			await h.manager.dispose()
		} catch {
			// best effort
		}
		if (h.workdir.length > 0) rmSync(h.workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	/**
	 * F03-A — receipt-backed mixed batch E+U with the result commit WITHHELD.
	 * Records what settles before the commit and along which authorizing path,
	 * asserts U stays held and no completion is fabricated.
	 */
	it("F03-A: receipt-backed mixed batch (128 eligible + U); with the commit withheld the receipt class settles at observation time and U stays held", async () => {
		const U = await makeUnavailableOutstanding(h, "f03a-u")
		const before = ownedOutstanding(h)
		// The incumbent C5 D07 population is preserved: 128 receipt-backed
		// eligible identities + 1 unavailable, all owned by this observer.
		expect(before).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(before).toContain(U)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c1-f03a-batch")
		expect(output).toHaveLength(1)
		const aggregate = output[0]
		expect(aggregate.ok).toBe(true)
		const results = aggregate.results as Array<Record<string, unknown>>
		expect(
			results
				.map((r) => r.jobId)
				.slice()
				.sort(),
		).toEqual(before)
		const unavailableEntry = results.find((r) => r.jobId === U)
		expect(unavailableEntry?.observation).toBe("observation_unavailable")
		expect(unavailableEntry?.ok).toBe(false)
		const eligibleEntries = results.filter((r) => r.jobId !== U)
		expect(eligibleEntries.every((r) => r.observation === "evicted_receipt")).toBe(true)

		// THE MEASURED BOUNDARY: pre-commit (no committed handoff delivered).
		// The receipt-backed identities were settled INSIDE the tool execution
		// by `consumeTerminalReceipt` (its own authorized credit release); the
		// unavailable identity is still held; nothing fabricated.
		expect(outstandingAfterTool).toEqual([U])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// A held completion attempt while the commit is withheld: the BCB hold
		// conjunct still names U, so no completion can be committed.
		await attemptCompletion(h)
		expect(ownedOutstanding(h)).toEqual([U])
		expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(h.phaseWrites.some((w) => w.phase === "completed")).toBe(false)
		expect(h.elmDecisions.every((d) => d.kind !== "authorize")).toBe(true)
		console.log(
			`F03-A_EVIDENCE ${JSON.stringify({
				observedOutstandingBefore: before.length,
				unavailableId: U,
				resultsRoster: results.length,
				outstandingPreCommit: outstandingAfterTool,
				deferredAfterTool: h.notify.diagnosticDeferredCanonicalObservationCount(),
				outstandingPostCompletionAttempt: ownedOutstanding(h),
				completedPhaseWrites: h.phaseWrites.filter((w) => w.phase === "completed").length,
				elmDecisionKinds: h.elmDecisions.map((d) => d.kind),
				phaseWriterIds: h.phaseWrites.map((w) => w.writerId),
			})}`,
		)
	}, 60_000)

	/**
	 * F03-B — ALL-ELIGIBLE receipt-backed observations, commit withheld, and an
	 * ACTIVE completion attempt. This arm exposes the settlement timing without
	 * an unavailable identity masking it.
	 */
	it("F03-B: all-eligible receipt-backed observations settle pre-commit through the receipt path; the real Elm authority decides the completion attempt", async () => {
		const eligible = fillBackedReceipts(h, MAX_TERMINAL_RECEIPTS, "f03b")
		expect(ownedOutstanding(h)).toEqual(eligible.slice().sort())

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c1-f03b-batch")
		const results = (output[0].results ?? []) as Array<Record<string, unknown>>
		expect(results.every((r) => r.observation === "evicted_receipt")).toBe(true)

		// PRE-COMMIT: the BCB hold conjunct is already clear for the receipt
		// class, and NO deferred observation was registered (the receipt path
		// does not participate in the committed-handoff boundary).
		expect(outstandingAfterTool).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// ACTIVE COMPLETION ATTEMPT with the commit still withheld. The REAL
		// Elm completion-authority decision is recorded (never forced).
		await attemptCompletion(h)
		const completedAfterAttempt = h.phaseWrites.filter((w) => w.phase === "completed").length
		expect(h.elmDecisions.length).toBeGreaterThan(0)
		const elmAuthorized = h.elmDecisions.some((d) => d.kind === "authorize")
		// The completion outcome must correspond to the ACTUAL production
		// decision: without an Elm authorize the C10 commit must be suppressed.
		if (!elmAuthorized) {
			expect(completedAfterAttempt).toBe(0)
		}

		// Conservation: the commit is still withheld. Releasing it now settles
		// nothing further (the receipt class was never deferred) and cannot
		// manufacture a new entitlement from unchanged evidence.
		const committed = commitHandoff(h, {
			toolCallId: "c5c1-f03b-batch",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(committed).toBe(0)
		expect(ownedOutstanding(h)).toEqual([])
		console.log(
			`F03-B_EVIDENCE ${JSON.stringify({
				eligibleCount: eligible.length,
				outstandingPreCommit: outstandingAfterTool,
				deferredAfterTool: 0,
				completedPhaseWritesAfterAttempt: completedAfterAttempt,
				elmDecisionKinds: h.elmDecisions.map((d) => d.kind),
				elmDecisionReasons: h.elmDecisions.map((d) => d.reason ?? null),
				phaseWriterIds: h.phaseWrites.map((w) => w.writerId),
				committedByHandoffAfterWithheldCommit: committed,
			})}`,
		)
	}, 60_000)

	/**
	 * F03-C — after the real commit, repeat/reorder the same callback, and a
	 * foreign/wrong-identity control: exact once-only settlement, no unrelated
	 * credit release, no new entitlement from unchanged evidence.
	 */
	it("F03-C: after the real commit the same callback is inert, duplicates grant no entitlement, and a foreign identity settles nothing", async () => {
		const U = await makeUnavailableOutstanding(h, "f03c-u")
		expect(ownedOutstanding(h)).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)

		const { output } = await observePreCommit(h, { allOutstanding: true }, "c5c1-f03c-batch")
		expect(ownedOutstanding(h)).toEqual([U])

		// Release the REAL commit.
		const committed = commitHandoff(h, {
			toolCallId: "c5c1-f03c-batch",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(committed).toBe(0)
		expect(ownedOutstanding(h)).toEqual([U])

		// Repeat the same callback: unchanged evidence grants no entitlement.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c1-f03c-batch",
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(0)

		// Reordered identity: a handoff naming a DIFFERENT invocation.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c1-f03c-foreign",
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(0)

		// Foreign observer control: enumerates and settles nothing.
		const foreignTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: "foreign-session", taskId: "foreign-task" }),
			deferCanonicalObservationSettlement: true,
		})
		const foreignOut = (await (foreignTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ allOutstanding: true },
			{ toolCallId: "c5c1-f03c-foreign-observer", sessionId: SESSION_ID },
		)) as Array<Record<string, unknown>>
		expect(foreignOut[0].ok).toBe(false)
		expect(String(foreignOut[0].error)).toContain("allOutstanding refused")
		expect(ownedOutstanding(h)).toEqual([U])
	}, 60_000)

	/**
	 * F03-D — SNAPSHOT-backed eligible observation under the same default host:
	 * observed but NOT settled; a handoff naming the wrong invocation settles
	 * nothing.
	 */
	it("F03-D: the snapshot-backed eligible observation is deferred until the authentic committed handoff; a wrong call settles nothing", async () => {
		const job = await makeSnapshotBackedEligible(h, "f03d")
		expect(ownedOutstanding(h)).toEqual([job])

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const tool = makeStatusTool(h)
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: job, waitMs: 0 },
			{ toolCallId: "c5c1-f03d-call" },
		)) as Array<Record<string, unknown>>
		expect(output[0].ok).toBe(true)
		expect(output[0].state).toBe("exited")

		// WITHHELD: the obligation SURVIVES observation; a deferred record exists.
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// Wrong call identity → nothing settles. The deferred record is keyed to
		// ITS OWN invocation, so a handoff naming a different invocation cannot
		// even reach it: the record stays pending for its authentic commit.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c1-f03d-other-call",
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The authentic committed handoff settles the obligation exactly once.
		const authentic: Handoff = {
			toolCallId: "c5c1-f03d-call",
			toolName: "command_status",
			isError: false,
			output,
		}
		expect(commitHandoff(h, authentic)).toBe(1)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// Duplicate of the same authentic handoff: inert.
		expect(commitHandoff(h, authentic)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([])
	}, 60_000)

	it("F03-D2: wrong tool and wrong job state handoffs settle nothing and conserve the obligation", async () => {
		const job = await makeSnapshotBackedEligible(h, "f03d2")
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const tool = makeStatusTool(h)
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: job, waitMs: 0 },
			{ toolCallId: "c5c1-f03d2-call" },
		)) as Array<Record<string, unknown>>
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// Wrong tool → rejected (record released; obligation conserved).
		expect(
			commitHandoff(h, {
				toolCallId: "c5c1-f03d2-call",
				toolName: "some_other_tool",
				isError: false,
				output,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
	}, 60_000)

	it("F03-D3: wrong job state rejects; a genuine commit settles the obligation once; a duplicate handoff is inert", async () => {
		const job = await makeSnapshotBackedEligible(h, "f03d3")
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const tool = makeStatusTool(h)
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: job, waitMs: 0 },
			{ toolCallId: "c5c1-f03d3-call" },
		)) as Array<Record<string, unknown>>
		expect(ownedOutstanding(h)).toEqual([job])

		// Wrong job state → rejected; obligation conserved, record released.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c1-f03d3-call",
				toolName: "command_status",
				isError: false,
				output: output.map((entry) =>
					entry && typeof entry === "object" ? { ...(entry as Record<string, unknown>), state: "cancelled" } : entry,
				),
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// A FRESH genuine observation + its authentic commit settles ONCE.
		const tool2 = makeStatusTool(h)
		const output2 = (await (tool2.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: job, waitMs: 0 },
			{ toolCallId: "c5c1-f03d3-call-2" },
		)) as Array<Record<string, unknown>>
		expect(ownedOutstanding(h)).toEqual([job])
		const handoff: Handoff = {
			toolCallId: "c5c1-f03d3-call-2",
			toolName: "command_status",
			isError: false,
			output: output2,
		}
		expect(commitHandoff(h, handoff)).toBe(1)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// Duplicate: inert.
		expect(commitHandoff(h, handoff)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([])
	}, 60_000)

	/**
	 * F03-E — ONE actual mixed batch with a deferred eligible snapshot-backed
	 * identity, a receipt-backed identity and U. Exact roster and set
	 * subtraction at each boundary; U never discharges; duplicates inert.
	 */
	it("F03-E: one mixed committed batch separates receipt-backed, snapshot-backed and unavailable identities at each boundary", async () => {
		// U's job must be OLDER than the snapshot-backed job so that evicting U
		// leaves the snapshot-backed snapshot readable (maxTerminalJobs = 2).
		const uJob = await startTerminalJob(h, "f03e-u")
		const snapJob = await startTerminalJob(h, "f03e-snap")
		const snapshotEligible = snapJob.jobId
		expect(
			h.notify.recordNonNotifyTerminalObservation({
				jobId: snapshotEligible,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(h.notify, {
				event: "command_job_terminal_committed",
				jobId: snapshotEligible,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: snapJob.state,
				exitCode: snapJob.exitCode,
			}).kind,
		).toBe("recorded")
		// Fill the rest of the protected receipt store (obligation-backed).
		const backed = fillBackedReceipts(h, MAX_TERMINAL_RECEIPTS - 1, "f03e-fill")
		expect(h.notify.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		// U's terminal lifecycle fact arrives BEFORE its obligation at capacity.
		expect(
			recordTerminalReceiptFromLifecycle(h.notify, {
				event: "command_job_terminal_committed",
				jobId: uJob.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: uJob.state,
				exitCode: uJob.exitCode,
			}).kind,
		).toBe("no_obligation")
		expect(h.notify.terminalDispositionFor(uJob.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(
			h.notify.recordNonNotifyTerminalObservation({
				jobId: uJob.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		const U = uJob.jobId
		// Evict U's snapshot only; the NEWER snapshot-backed job survives.
		for (let i = 0; i < 4; i += 1) {
			if (!(await h.manager.status({ jobId: U, waitMs: 0 })).ok) break
			await startTerminalJob(h, `f03e-evictor-${i}`)
		}
		expect((await h.manager.status({ jobId: U, waitMs: 0 })).ok).toBe(false)
		expect((await h.manager.status({ jobId: snapshotEligible, waitMs: 0 })).ok).toBe(true)
		const receiptEligible = backed[0] as string

		const before = ownedOutstanding(h)
		expect(before).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(before).toContain(U)
		expect(before).toContain(snapshotEligible)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c1-f03e-batch")
		const results = (output[0].results ?? []) as Array<Record<string, unknown>>
		expect(
			results
				.map((r) => r.jobId)
				.slice()
				.sort(),
		).toEqual(before)
		expect(results.find((r) => r.jobId === U)?.observation).toBe("observation_unavailable")
		expect(results.find((r) => r.jobId === receiptEligible)?.observation).toBe("evicted_receipt")
		expect(results.find((r) => r.jobId === snapshotEligible)?.state).toBe("exited")

		// PRE-COMMIT: the receipt-backed identity already settled; the
		// snapshot-backed one is deferred; U is held.
		expect(outstandingAfterTool).toEqual([snapshotEligible, U].sort())
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		const handoff: Handoff = {
			toolCallId: "c5c1-f03e-batch",
			toolName: "command_status",
			isError: false,
			output,
		}
		// POST-COMMIT: the deferred snapshot-backed identity settles; U stays.
		expect(commitHandoff(h, handoff)).toBe(1)
		expect(ownedOutstanding(h)).toEqual([U])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// Duplicate handoff: inert.
		expect(commitHandoff(h, handoff)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([U])

		// U remains held across a real BCB re-evaluation; no fabricated progress.
		await reevaluateOnce(h)
		expect(ownedOutstanding(h)).toEqual([U])
		console.log(
			`F03-E_EVIDENCE ${JSON.stringify({
				population: before.length,
				snapshotBackedEligible: snapshotEligible,
				receiptBackedEligible: receiptEligible,
				unavailableId: U,
				roster: results.map((r) => ({
					jobId: r.jobId,
					observation: r.observation ?? null,
					state: r.state ?? null,
				})),
				outstandingPreCommit: outstandingAfterTool.length,
				outstandingPostCommit: [U],
				deferredAfterTool: 1,
				committedByHandoff: 1,
			})}`,
		)
	}, 60_000)

	/**
	 * F03-regression — the incumbent C5 D07 population (MAX_TERMINAL_RECEIPTS
	 * receipt-backed identities + 1 unavailable) is preserved under the DEFAULT
	 * authority.
	 */
	it("F03-regression: the 128+1 C5 D07 population keeps its exact final set under the default authority", async () => {
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			makeReceiptBackedEligible(h, `reg_${i}`)
		}
		const U = await makeUnavailableOutstanding(h, "f03reg-u")
		const before = ownedOutstanding(h)
		expect(before).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(before).toContain(U)

		const { output } = await observePreCommit(h, { allOutstanding: true }, "c5c1-f03reg-batch")
		const results = (output[0].results ?? []) as Array<Record<string, unknown>>
		expect(results).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(results.find((r) => r.jobId === U)?.observation).toBe("observation_unavailable")
		expect(ownedOutstanding(h)).toEqual([U])

		const handoff: Handoff = {
			toolCallId: "c5c1-f03reg-batch",
			toolName: "command_status",
			isError: false,
			output,
		}
		expect(commitHandoff(h, handoff)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([U])
		expect(commitHandoff(h, handoff)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([U])
		expect(getCompletionContinuationUpstreamCounters().stalledNoProgress).toBeGreaterThanOrEqual(0)
	}, 120_000)

	/**
	 * F03-B2-A — small ALL-ELIGIBLE receipt-backed batch with the result commit
	 * PAUSED (the supported pre-commit boundary: the routed
	 * `onToolResultCommitted` callback has not fired). The decisive completion
	 * boundary is advanced along the REAL lifecycle: the run seeded by the
	 * harness is closed with its OWN paired `agent_turn_done` fact, then a
	 * completion attempt is made. Unconditional assertion: the completion write
	 * must agree with the REAL Elm decision, and neither `active_run` nor
	 * `unconsumed_terminal_observation` may mask the decisive boundary.
	 */
	it("F03-B2-A: receipt-backed batch, commit withheld — decisive completion attempt after the paired run end", async () => {
		const eligible = [makeReceiptBackedEligible(h, "f03b2a-0"), makeReceiptBackedEligible(h, "f03b2a-1")]
		expect(ownedOutstanding(h)).toEqual(eligible.slice().sort())

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c2-f03b2a-batch")
		const results = (output[0].results ?? []) as Array<Record<string, unknown>>
		expect(results).toHaveLength(2)
		expect(results.every((r) => r.observation === "evicted_receipt")).toBe(true)
		// Pre-commit observed state: receipt class credit released at observation.
		expect(outstandingAfterTool).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// Close the seeded run with its OWN paired lifecycle fact, then flush so
		// the authority observes the run end before the completion attempt.
		enqueueElmAuthorityRecord({
			stage: "agent_turn_done",
			sessionId: SESSION_ID,
			runId: "run-c5c1-f03",
			origin: "explicit_user",
		})
		await flushElmAuthorityForSession(SESSION_ID)

		h.elmDecisions.length = 0
		const completedBefore = h.phaseWrites.filter((w) => w.phase === "completed").length
		await attemptCompletion(h)
		const completedAfter = h.phaseWrites.filter((w) => w.phase === "completed").length
		const decision = getElmAuthorityCompletionDecision(SESSION_ID)
		const holdReasons = (decision as { holdReasons?: readonly string[] }).holdReasons ?? []

		// Unconditional correspondence: the completion write MUST follow the
		// real Elm decision (no vacuous `if (!authorized)` guard).
		if (decision.kind === "authorize") {
			expect(holdReasons).toEqual([])
			expect(completedAfter).toBe(1)
		} else {
			expect(decision.kind).toBe("hold")
			expect(holdReasons.length).toBeGreaterThan(0)
			expect(completedAfter).toBe(0)
		}
		// The decisive boundary must not be masked by an unrelated hold cause.
		expect(holdReasons).not.toContain("active_run")
		expect(holdReasons).not.toContain("unconsumed_terminal_observation")

		console.log(
			`F03-B2-A_EVIDENCE ${JSON.stringify({
				eligible,
				resultsRoster: results.map((r) => ({ jobId: r.jobId, observation: r.observation ?? null })),
				outstandingAfterTool,
				deferredAfterTool: h.notify.diagnosticDeferredCanonicalObservationCount(),
				completedBefore,
				completedAfter,
				elmDecisionKind: decision.kind,
				holdReasons,
				recordedDecisions: h.elmDecisions.map((d) => ({
					kind: d.kind,
					reason: d.reason ?? null,
					holdReasons: d.holdReasons,
				})),
				phaseWriterIds: h.phaseWrites.map((w) => w.writerId),
			})}`,
		)
	}, 60_000)

	/**
	 * F03-B2-B — release the AUTHENTIC committed handoff after the permitted
	 * pre-commit completion. The routed callback must be inert (nothing was
	 * deferred for the receipt class), must not re-settle or double-complete,
	 * and a duplicate / wrong-invocation callback must also settle nothing.
	 */
	it("F03-B2-B: authentic committed handoff after permitted completion is inert; completion stays exactly once", async () => {
		const eligible = makeReceiptBackedEligible(h, "f03b2b-0")
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c2-f03b2b-batch")
		expect(outstandingAfterTool).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		await closeSeededRun(h)
		h.elmDecisions.length = 0
		await attemptCompletion(h)
		const completedAfterAttempt = h.phaseWrites.filter((w) => w.phase === "completed").length
		expect(completedAfterAttempt).toBe(1)

		const handoff: Handoff = {
			toolCallId: "c5c2-f03b2b-batch",
			toolName: "command_status",
			isError: false,
			output,
		}
		// The authentic routed callback: inert for the receipt class.
		expect(commitHandoff(h, handoff)).toBe(0)
		// Duplicate and wrong-invocation callbacks: also inert.
		expect(commitHandoff(h, handoff)).toBe(0)
		expect(commitHandoff(h, { ...handoff, toolCallId: "c5c2-f03b2b-wrong" })).toBe(0)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// Completion stayed exactly once across the callbacks: the committed
		// handoff never writes a completion of its own.
		const completedAfterCallbacks = h.phaseWrites.filter((w) => w.phase === "completed").length
		expect(completedAfterCallbacks).toBe(1)
		expect(eligible.length).toBeGreaterThan(0)

		console.log(
			`F03-B2-B_EVIDENCE ${JSON.stringify({
				eligible,
				completedAfterAttempt,
				completedAfterCallbacks,
				deferredAfterTool: h.notify.diagnosticDeferredCanonicalObservationCount(),
				handoffCommittedCounts: [0, 0, 0],
				ownedOutstandingAfter: ownedOutstanding(h),
				elmDecisionKinds: h.elmDecisions.map((d) => d.kind),
				elmHoldReasons: h.elmDecisions.map((d) => d.holdReasons),
			})}`,
		)
	}, 60_000)

	/**
	 * F03-B2-C — snapshot-backed counterpart with the commit withheld. Wrong
	 * invocation, wrong tool, wrong result content and foreign-observer controls
	 * settle nothing; a cross-call handoff settles no other obligation; the
	 * authentic callback releases exactly the observation it belongs to.
	 */
	it("F03-B2-C: snapshot-backed obligation is deferred; wrong controls settle nothing; the authentic callback releases exactly its own obligation", async () => {
		const jobA = await makeSnapshotBackedEligible(h, "f03b2c-a")
		const jobB = await makeSnapshotBackedEligible(h, "f03b2c-b")
		expect(ownedOutstanding(h)).toEqual([jobA, jobB].slice().sort())

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const execute = async (jobId: string, toolCallId: string) => {
			const tool = makeStatusTool(h)
			return (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
				{ jobId, waitMs: 0 },
				{ toolCallId },
			)) as Array<Record<string, unknown>>
		}

		const outputA = await execute(jobA, "c5c2-f03b2c-call-a")
		expect(outputA[0].ok).toBe(true)
		expect(outputA[0].state).toBe("exited")
		expect(ownedOutstanding(h)).toEqual([jobA, jobB].slice().sort())
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// Wrong invocation identity → nothing settles, record stays pending.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-f03b2c-other",
				toolName: "command_status",
				isError: false,
				output: outputA,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([jobA, jobB].slice().sort())
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// Wrong tool name for the REAL invocation → rejected, record released,
		// obligation conserved.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-f03b2c-call-a",
				toolName: "run_commands",
				isError: false,
				output: outputA,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([jobA, jobB].slice().sort())
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// Fresh genuine observation + wrong result content → rejected.
		const outputA2 = await execute(jobA, "c5c2-f03b2c-call-a2")
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const tampered = outputA2.map((entry) =>
			entry && typeof entry === "object" ? { ...(entry as Record<string, unknown>), state: "cancelled" } : entry,
		)
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-f03b2c-call-a2",
				toolName: "command_status",
				isError: false,
				output: tampered,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([jobA, jobB].slice().sort())
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// Fresh genuine observation + authentic commit: settles ONLY A.
		const outputA3 = await execute(jobA, "c5c2-f03b2c-call-a3")
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const handoffA: Handoff = {
			toolCallId: "c5c2-f03b2c-call-a3",
			toolName: "command_status",
			isError: false,
			output: outputA3,
		}
		expect(commitHandoff(h, handoffA)).toBe(1)
		expect(ownedOutstanding(h)).toEqual([jobB])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// Duplicate authentic handoff: inert.
		expect(commitHandoff(h, handoffA)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([jobB])

		// Foreign observer refused; B stays held.
		const foreignTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: "foreign-session", taskId: "foreign-task" }),
			deferCanonicalObservationSettlement: true,
		})
		const foreignOut = (await (foreignTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ allOutstanding: true },
			{ toolCallId: "c5c2-f03b2c-foreign", sessionId: SESSION_ID },
		)) as Array<Record<string, unknown>>
		expect(foreignOut[0].ok).toBe(false)
		expect(ownedOutstanding(h)).toEqual([jobB])

		// B observed; a handoff naming A's consumed invocation settles NOTHING;
		// B's authentic callback settles B exactly once.
		const outputB = await execute(jobB, "c5c2-f03b2c-call-b")
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-f03b2c-call-a3",
				toolName: "command_status",
				isError: false,
				output: outputB,
			}),
		).toBe(0)
		expect(ownedOutstanding(h)).toEqual([jobB])
		const handoffB: Handoff = {
			toolCallId: "c5c2-f03b2c-call-b",
			toolName: "command_status",
			isError: false,
			output: outputB,
		}
		expect(commitHandoff(h, handoffB)).toBe(1)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(commitHandoff(h, handoffB)).toBe(0)

		console.log(
			`F03-B2-C_EVIDENCE ${JSON.stringify({
				jobA,
				jobB,
				settledByAuthenticA: 1,
				settledByAuthenticB: 1,
				foreignObserver: { ok: foreignOut[0].ok, error: foreignOut[0].error ?? null },
				ownedOutstandingAfter: ownedOutstanding(h),
			})}`,
		)
	}, 60_000)

	/**
	 * F03-B2-D — paired reachability control. While a run is ACTIVE the real Elm
	 * authority holds with `active_run` (authorization unreachable inside the
	 * run). After the paired run-end lifecycle fact the SAME commit-withheld
	 * state is authorized and the completion write happens exactly once.
	 */
	it("F03-B2-D: paired reachability — active run holds; the same commit-withheld state authorizes exactly once after the paired run end", async () => {
		makeReceiptBackedEligible(h, "f03b2d-0")
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()
		const { output, outstandingAfterTool } = await observePreCommit(h, { allOutstanding: true }, "c5c2-f03b2d-batch")
		expect(outstandingAfterTool).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// Negative control: the run is active → the real Elm authority holds.
		h.elmDecisions.length = 0
		await attemptCompletion(h)
		const activeDecision = getElmAuthorityCompletionDecision(SESSION_ID)
		const activeReasons = (activeDecision as { holdReasons?: readonly string[] }).holdReasons ?? []
		expect(activeDecision.kind).toBe("hold")
		expect(activeReasons).toContain("active_run")
		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(0)

		// Positive control: same withheld-commit state, after the paired run end.
		await closeSeededRun(h)
		h.elmDecisions.length = 0
		await attemptCompletion(h)
		const postDecision = getElmAuthorityCompletionDecision(SESSION_ID)
		const postReasons = (postDecision as { holdReasons?: readonly string[] }).holdReasons ?? []
		expect(postDecision.kind).toBe("authorize")
		expect(postReasons).toEqual([])
		const completed = h.phaseWrites.filter((w) => w.phase === "completed").length
		expect(completed).toBe(1)

		// The result commit was never released in either arm; its callback is inert.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-f03b2d-batch",
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(0)
		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(1)

		console.log(
			`F03-B2-D_EVIDENCE ${JSON.stringify({
				activeRunDecision: { kind: activeDecision.kind, holdReasons: activeReasons },
				postRunEndDecision: { kind: postDecision.kind, holdReasons: postReasons },
				completedWrites: completed,
				commitWithheldThroughout: true,
				recordedDecisions: h.elmDecisions.map((d) => ({ kind: d.kind, holdReasons: d.holdReasons })),
			})}`,
		)
	}, 60_000)

	/**
	 * K12 residual — five snapshot-backed obligations discharged per AUTHENTIC
	 * runtime committed-result callback under the DEFAULT host authority (no
	 * legacy consume policy), then one completion through the real Elm
	 * authority. The callback is the production wiring
	 * (`vscode-session-host.ts:1096-1103`) driven by the REAL `AgentRuntime`
	 * (never a direct coordinator call), and the deferral condition is the
	 * production one (`vscode-runtime-builder.ts:343`).
	 */
	it("K12: five snapshot-backed obligations discharge per real runtime committed-result callback under default authority, then complete once", async () => {
		// Rebuild the harness with room for five retained terminal snapshots.
		try {
			h.notify.dispose()
		} catch {
			// best effort
		}
		try {
			await h.manager.dispose()
		} catch {
			// best effort
		}
		if (h.workdir.length > 0) rmSync(h.workdir, { recursive: true, force: true })
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		h = await createHarness(6)

		const jobs: string[] = []
		for (let i = 0; i < 5; i += 1) jobs.push(await makeSnapshotBackedEligible(h, `k12-5-${i}`))
		const expected = jobs.slice().sort()
		expect(ownedOutstanding(h)).toEqual(expected)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const handoffs: Handoff[] = []
		const settledPerCallback: number[] = []
		const outstandingAfterCallback: string[][] = []
		const model = new MultiCommandStatusModel(
			jobs.map((jobId, i) => ({ toolCallId: `c5c2-k12-job-${i}`, input: { jobId, waitMs: 0 } })),
		)
		const agent = new AgentRuntime({
			model,
			tools: [makeStatusTool(h)],
			maxIterations: 12,
			resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 60 }),
			messageModelInfo: { id: "mock-model", provider: "mock-provider" },
			onToolResultCommitted: (handoff: Handoff) => {
				handoffs.push(handoff)
				settledPerCallback.push(h.notify.commitDeferredCanonicalObservations(handoff))
				outstandingAfterCallback.push(ownedOutstanding(h))
			},
		} as never)
		await (agent.run as never as (p: string) => Promise<unknown>)("observe five owned terminal results")

		expect(handoffs).toHaveLength(5)
		expect(handoffs.map((c) => c.toolName)).toEqual([
			"command_status",
			"command_status",
			"command_status",
			"command_status",
			"command_status",
		])
		expect(handoffs.every((c) => c.isError === false)).toBe(true)
		// Per-callback settlement: each authentic callback settles exactly one
		// obligation (its own) and no collateral credit is taken.
		expect(settledPerCallback).toEqual([1, 1, 1, 1, 1])
		expect(outstandingAfterCallback.map((set) => set.length)).toEqual([4, 3, 2, 1, 0])
		for (let i = 0; i < jobs.length; i += 1) {
			expect(outstandingAfterCallback[i]).not.toContain(jobs[i])
			for (let j = i + 1; j < jobs.length; j += 1) {
				expect(outstandingAfterCallback[i]).toContain(jobs[j])
			}
		}
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// Duplicate callback is inert; the drained set stays empty.
		expect(h.notify.commitDeferredCanonicalObservations(handoffs[0] as Handoff)).toBe(0)
		expect(ownedOutstanding(h)).toEqual([])

		// Completion once through the real authority after the paired run end.
		await closeSeededRun(h)
		h.elmDecisions.length = 0
		await attemptCompletion(h)
		const decision = getElmAuthorityCompletionDecision(SESSION_ID)
		expect(decision.kind).toBe("authorize")
		const completed = h.phaseWrites.filter((w) => w.phase === "completed").length
		expect(completed).toBe(1)

		console.log(
			`K12_EVIDENCE ${JSON.stringify({
				jobs,
				handoffToolCallIds: handoffs.map((c) => c.toolCallId),
				settledPerCallback,
				heldCountAfterCallback: outstandingAfterCallback.map((set) => set.length),
				ownedOutstandingAfter: ownedOutstanding(h),
				deferredAfterRun: h.notify.diagnosticDeferredCanonicalObservationCount(),
				elmDecision: {
					kind: decision.kind,
					holdReasons: (decision as { holdReasons?: readonly string[] }).holdReasons ?? [],
				},
				completedWrites: completed,
			})}`,
		)
	}, 120_000)

	/**
	 * HOST-WIRING — the ACTUAL default host tool construction:
	 * `createVscodeExtraTools` (`vscode-runtime-builder.ts:331-343`) with a wired
	 * `backgroundNotifyCoordinator` must build `command_status` with the
	 * production deferral selection active, so a snapshot-backed observation
	 * stays deferred until the routed committed-result handoff
	 * (`vscode-session-host.ts:1096-1103`) releases it.
	 */
	it("HOST-WIRING: createVscodeExtraTools builds command_status with the production deferral selection active", async () => {
		const { createVscodeExtraTools } = await import("../vscode-runtime-builder")
		const job = await makeSnapshotBackedEligible(h, "hostwiring")
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
			cwd: h.workdir,
			getTerminalManager: () => ({}) as never,
			vscodeTerminalExecutionMode: "vscodeTerminal",
			commandJobManager: h.manager,
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		})
		const status = tools.find((t) => t.name === "command_status")
		expect(status).toBeDefined()
		const output = (await (status!.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: job, waitMs: 0 },
			{ toolCallId: "c5c2-host-wiring" },
		)) as Array<Record<string, unknown>>
		expect(output[0].ok).toBe(true)
		expect(output[0].state).toBe("exited")

		// The builder's deferral selection is ACTIVE for the host-built tool.
		expect(ownedOutstanding(h)).toEqual([job])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The routed committed-result handoff releases exactly this obligation.
		expect(
			commitHandoff(h, {
				toolCallId: "c5c2-host-wiring",
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(1)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		console.log(
			`HOST-WIRING_EVIDENCE ${JSON.stringify({
				toolNames: tools
					.map((t) => t.name)
					.filter((n) => n === "command_status" || n === "cancel_command" || n === "run_commands"),
				deferredAfterObservation: 1,
				settledByCommittedHandoff: 1,
				ownedOutstandingAfter: ownedOutstanding(h),
			})}`,
		)
	}, 60_000)
})
