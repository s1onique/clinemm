/**
 * ACT-CLINEMM-EAC-TOCA-C5-BOUNDED-RECOVERY-AND-INTERVENTION-QUALIFICATION-01
 * — W1 / D05-K10: actual repeated-unavailable recovery and intervention through
 * the REAL BCB consumers.
 *
 * PURPOSE: drive the REAL `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier`
 * (the BCB re-evaluation consumer) and its `enqueueCompletionContinuationIfHeld`
 * continuation-admission path over an ACTUAL owned command job whose terminal
 * observation is unavailable, and observe the production recovery policy that
 * bounds the no-progress loop and publishes the intervention.
 *
 * WHAT IS REAL (no production logic is copied into a test-only evaluator):
 *   - `BackgroundNotifyCoordinator` (real outstanding-observation obligation
 *     bookkeeping, real terminal dispositions, real deferred-settlement store).
 *   - `CommandJobManager` (real subprocesses; real bounded-FIFO terminal
 *     snapshot eviction — the supported lifecycle/retention mechanism that
 *     makes the terminal observation unavailable).
 *   - `recordTerminalReceiptFromLifecycle` (real lifecycle fact ingestion).
 *   - `createCommandStatusTool(... deferCanonicalObservationSettlement: true)`
 *     + `commitDeferredCanonicalObservations` (real observation and real
 *     committed-handoff boundary).
 *   - `SdkSessionEventCoordinator` with the REAL translator
 *     (`translateSessionEvent` / `MessageTranslatorState`), the REAL
 *     `TurnStateTracker` phase writer and the REAL Elm continuation-control /
 *     deferred-completion-barrier kernels (through
 *     `pickContinuationDirectiveForPublication` and the E3.1 consult).
 *
 * WHAT IS SCRIPTED (enumerated substitutions):
 *   - The MODEL TRANSPORT is absent: the "provider" is this test driver, which
 *     re-issues the completion attempt and the `command_status` observation of
 *     the SAME unresolved job every time it is admitted. It never voluntarily
 *     stops; termination must come from the production policy.
 *   - The completion-authority Elm provider is injected as the incumbent
 *     AUTHORIZE decision (`getElmCompletionAuthorityDecision`), exactly as the
 *     incumbent bctl01 / eac-toca harnesses do.
 *   - The continuation sink (`enqueueCompletionContinuation`) records the
 *     ACCEPTED delivery and returns `delivered`; the successor admission is the
 *     real `pending_prompt_submitted` event with the real
 *     `runtimeControlKind: "completion_continuation_control"` stamp.
 *   - `hasRunningBackgroundJobForOwner: () => false` — truthful: the measured
 *     jobs are terminal.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (scripted provider transport — NOT live).
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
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


const SESSION_ID = "sess-c5-recovery"
const TASK_ID = "task-c5-recovery"

/**
 * TEST WATCHDOG ONLY. It is a failure bound for a non-terminating test, never
 * a production liveness mechanism and never the asserted recovery bound. The
 * asserted bound is the production policy's own decision (see D05-A/D05-D).
 */
const WATCHDOG_TICKS = 120

interface Handoff {
	readonly toolCallId: string
	readonly toolName: string
	readonly isError: boolean
	readonly output: unknown
}

interface C5Harness {
	readonly workdir: string
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly enqueueAttempts: Array<{ heldJobIds: readonly string[]; sessionId: string }>
	readonly deliveries: Array<{ prompt: string; sessionId: string; taskId?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly successorAdmissions: number[]
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

/** The production turn-start event (writer `session-event-pending-prompt-submitted`). */
const pendingPromptSubmitted = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

/**
 * The BCB's OWN continuation re-entry (the successor ADMISSION event). Exact
 * shape delivered by the production continuation sink: the
 * `runtimeControlKind: "completion_continuation_control"` stamp is the origin
 * discriminator the BCB hold consults.
 */
const pendingPromptSubmittedContinuation = (sessionId: string): CoreSessionEvent =>
	({
		type: "pending_prompt_submitted",
		payload: {
			sessionId,
			id: "pending-c5-continuation",
			prompt: "continue",
			delivery: "queue",
			attachmentCount: 0,
			runtimeControlKind: "completion_continuation_control",
		},
	}) as unknown as CoreSessionEvent

async function flush(condition?: () => boolean, maxTicks = WATCHDOG_TICKS): Promise<void> {
	for (let i = 0; i < maxTicks; i += 1) {
		await new Promise((r) => setTimeout(r, 1))
		if (!condition || condition()) {
			await new Promise((r) => setTimeout(r, 1))
			return
		}
	}
}

function ownedOutstanding(h: C5Harness): string[] {
	return h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID).slice().sort()
}

async function createHarness(): Promise<C5Harness> {
	const workdir = mkdtempSync(join(tmpdir(), "c5-recovery-"))
	const manager = new CommandJobManager({ maxTerminalJobs: 1 })
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const enqueueAttempts: Array<{ heldJobIds: readonly string[]; sessionId: string }> = []
	const deliveries: Array<{ prompt: string; sessionId: string; taskId?: string }> = []
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const runtimeErrors: Array<{ source: string; correlationId: string }> = []
	const successorAdmissions: number[] = []

	const sessionEvents = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string; delivery: "queue" }) => {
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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" as const, reason: "c5-authorize" }),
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
		getUnconsumedOwnedTerminalResultCount: () =>
			notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
		getUnconsumedOwnedTerminalJobIds: () =>
			notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		getIrrecoverableOwnedTerminalJobIds: () =>
			notify.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID),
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
			enqueueAttempts.push({ heldJobIds: [...input.heldJobIds], sessionId: input.sessionId })
			deliveries.push({
				prompt: `mock:${input.heldJobIds.join(",")}`,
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

	return {
		workdir,
		manager,
		notify,
		sessionEvents,
		tracker,
		translatorState,
		enqueueAttempts,
		deliveries,
		phaseWrites,
		runtimeErrors,
		successorAdmissions,
	}
}


interface TerminalJob {
	readonly jobId: string
	readonly state: string
	readonly exitCode: number | undefined
}

async function startTerminalJob(h: C5Harness, tag: string): Promise<TerminalJob> {
	const started = await h.manager.start({
		command: `printf 'c5-${tag}\\n'`,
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
 * Fill the primary receipt store with OBLIGATION-BACKED retained facts through
 * the real production APIs (SYNTHETIC_REAL population, never private map
 * padding). This is the C3/C4 capacity-refusal shape: a fact that arrives
 * BEFORE its obligation cannot be retained while every slot is protected.
 */
function fillBackedReceipts(h: C5Harness): void {
	for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
		const jobId = `cmd_c5_backed_${i}`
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
	}
	expect(h.notify.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
}

/**
 * Produce an ACTUAL owned job whose terminal observation is unavailable through
 * the supported lifecycle/retention mechanism:
 *   protected receipt store full → terminal lifecycle fact BEFORE the
 *   obligation (real `no_obligation`, real `terminal_fact_unretained`
 *   disposition) → obligation registered → real bounded-FIFO snapshot
 *   eviction → `command_status` can only answer `observation_unavailable`.
 */
async function makeUnavailableOutstanding(h: C5Harness, tag: string): Promise<string> {
	fillBackedReceipts(h)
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
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	expect(h.notify.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")
	// REAL bounded-FIFO eviction by a newcomer job.
	await startTerminalJob(h, `${tag}-evictor`)
	expect((await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(false)
	return job.jobId
}

/** Produce an ACTUAL owned job whose terminal evidence IS retained and eligible. */
async function makeEligibleOutstanding(h: C5Harness, tag: string): Promise<string> {
	const job = await startTerminalJob(h, tag)
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	const lifecycle = recordTerminalReceiptFromLifecycle(h.notify, {
		event: "command_job_terminal_committed",
		jobId: job.jobId,
		ownerSessionId: SESSION_ID,
		ownerTaskId: TASK_ID,
		jobState: job.state,
		exitCode: job.exitCode,
	})
	expect(lifecycle.kind).toBe("recorded")
	return job.jobId
}

/** The provider's `command_status` call, through the REAL tool + REAL committed handoff. */
async function observeThroughRealTool(
	h: C5Harness,
	jobId: string,
	toolCallId: string,
): Promise<{ record: Record<string, unknown>; settled: number }> {
	const tool = createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.notify,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as Array<
		Record<string, unknown>
	>
	const record = output[0] ?? {}
	const handoff: Handoff = {
		toolCallId,
		toolName: "command_status",
		isError: false,
		output,
	}
	const settled = h.notify.commitDeferredCanonicalObservations(handoff)
	return { record, settled }
}

/** The provider's completion attempt (the `submit_and_exit` / `done` shape). */
async function attemptCompletion(h: C5Harness): Promise<void> {
	const beforeDeliveries = h.deliveries.length
	const beforeErrors = h.runtimeErrors.length
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent(
		agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)
	await flush(
		() => h.deliveries.length > beforeDeliveries || h.runtimeErrors.length > beforeErrors,
		200,
	)
	await new Promise((r) => setTimeout(r, 10))
}

/** One real BCB re-evaluation; waits for the production decision to land. */
async function reevaluateOnce(h: C5Harness): Promise<void> {
	const beforeDeliveries = h.deliveries.length
	const beforeErrors = h.runtimeErrors.length
	await h.sessionEvents.reevaluateDeferredCompletionBarrier()
	await flush(
		() => h.deliveries.length > beforeDeliveries || h.runtimeErrors.length > beforeErrors,
		200,
	)
	await new Promise((r) => setTimeout(r, 10))
}


describe("ACT-CLINEMM-EAC-TOCA-C5 — D05/K10 actual repeated-unavailable recovery through the real BCB consumers", () => {
	let h: C5Harness
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		h = await createHarness()
	})

	afterEach(async () => {
		resetCompletionContinuationUpstreamForTests()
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
	 * D05-A — persistent unavailable observation; the provider always requests
	 * again. The production recovery policy must bound the continuation,
	 * publish an actionable intervention, retain the obligation, and stop
	 * autonomous no-progress readmission.
	 *
	 * Frozen bound (discovered from source before measuring):
	 *   unit = ADMITTED no-progress continuation for an UNCHANGED held-set
	 *   snapshot within one (sessionId, taskId, epoch) continuation episode.
	 *   Policy source: Elm `Policy.classifyHeldSetProgress` +
	 *   `Policy.decide` P2 (`NoProgress` / `PassiveAccumulation` ->
	 *   `FailClosed StalledNoProgress`) at
	 *   apps/vscode/elm/completion-continuation-control/src/Policy.elm, hosted
	 *   at sdk-session-event-coordinator.ts `enqueueCompletionContinuationIfHeld`
	 *   (prior vs current sorted held-set snapshots). Bound = ONE admitted
	 *   no-progress attempt; the SECOND reevaluation over the same held set is
	 *   the at-bound decision that terminates autonomous readmission.
	 */
	it("D05-A: repeated unavailable observation is bounded by the production policy, publishes one intervention, retains the obligation and stops autonomous readmission", async () => {
		const jobId = await makeUnavailableOutstanding(h, "d05a")
		const outstandingBefore = ownedOutstanding(h)
		expect(outstandingBefore).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(outstandingBefore).toContain(jobId)

		// Establish the turn, then the completion attempt that registers the BCB hold.
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()
		// The `done` event itself drives the production re-evaluation
		// (`notifyAgentTurnDone` -> `reevaluateDeferredCompletionBarrier`).
		await attemptCompletion(h)

		// --- BELOW THE BOUND: the first admissible reevaluation admits ONE continuation.
		expect(h.enqueueAttempts).toHaveLength(1)
		expect(h.enqueueAttempts[0].heldJobIds.slice().sort()).toEqual(outstandingBefore)
		expect(h.deliveries).toHaveLength(1)
		expect(h.runtimeErrors.map((e) => `${e.source}@${e.correlationId}`)).toEqual([])

		// The provider is admitted and requests the SAME unresolved observation again.
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmittedContinuation(SESSION_ID))
		await flush()
		const firstObserve = await observeThroughRealTool(h, jobId, "c5-d05a-obs-1")
		expect(firstObserve.record.observation).toBe("observation_unavailable")
		expect(firstObserve.record.ok).toBe(false)
		expect(firstObserve.record.state).toBeUndefined()
		expect(firstObserve.record.exitCode).toBeUndefined()
		expect(firstObserve.settled).toBe(0)
		expect(ownedOutstanding(h)).toEqual(outstandingBefore)

		// --- AT THE BOUND: unchanged held set, provider asks again; policy terminates.
		await attemptCompletion(h)

		expect(h.enqueueAttempts).toHaveLength(1) // no second admitted attempt
		expect(h.deliveries).toHaveLength(1) // no second continuation delivered
		expect(h.runtimeErrors).toHaveLength(1)
		expect(h.runtimeErrors[0].source).toBe("completion-continuation-stalled")
		const epoch = h.translatorState.getMinter().epoch
		expect(h.runtimeErrors[0].correlationId).toBe(`${SESSION_ID}|${TASK_ID}|${epoch}`)

		// Actionable intervention: the existing blocked lifecycle phase, once.
		const errorWrites = h.phaseWrites.filter((w) => w.phase === "error")
		expect(errorWrites).toHaveLength(1)
		expect(errorWrites[0].writerId).toBe("session-event-bcb-blocked-stalled-no-progress")

		// Obligation conserved; no completion synthesized; no active job killed.
		expect(ownedOutstanding(h)).toEqual(outstandingBefore)
		expect(h.phaseWrites.some((w) => w.phase === "completed")).toBe(false)

		// Production-readable counters corroborate the policy decision.
		const counters = getCompletionContinuationUpstreamCounters()
		expect(counters.stalledNoProgress).toBe(1)
		expect(counters.blockedOutcomeStalledNoProgress).toBe(1)
		expect(counters.dedupePermitted).toBe(1)
	})

	/**
	 * D05-B — repeated/duplicate reevaluations and delivery attempts for
	 * unchanged evidence. No extra recovery entitlement, no duplicate
	 * intervention for the same recovery epoch, no fabricated progress.
	 */
	it("D05-B: duplicate reevaluations and duplicate delivery attempts over unchanged unavailable evidence grant no extra entitlement and publish no duplicate intervention", async () => {
		const jobId = await makeUnavailableOutstanding(h, "d05b")
		const outstandingBefore = ownedOutstanding(h)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()
		await attemptCompletion(h)
		expect(h.deliveries).toHaveLength(1)
		expect(h.enqueueAttempts).toHaveLength(1)

		// Duplicate observations + duplicate commits of the same unavailable evidence.
		const first = await observeThroughRealTool(h, jobId, "c5-d05b-obs-1")
		expect(first.record.observation).toBe("observation_unavailable")
		expect(first.settled).toBe(0)
		const second = await observeThroughRealTool(h, jobId, "c5-d05b-obs-1")
		expect(second.record.observation).toBe("observation_unavailable")
		expect(second.settled).toBe(0)
		// A duplicate committed handoff for the SAME invocation settles nothing.
		const tool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const output = (await tool.execute(
			{ jobId, waitMs: 0 },
			{ toolCallId: "c5-d05b-obs-1" } as never,
		)) as unknown
		const duplicateCommit = h.notify.commitDeferredCanonicalObservations({
			toolCallId: "c5-d05b-obs-1",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(duplicateCommit).toBe(0)
		expect(ownedOutstanding(h)).toEqual(outstandingBefore) // no fabricated progress

		// FOUR duplicate reevaluations over the unchanged held set.
		await reevaluateOnce(h)
		await reevaluateOnce(h)
		await reevaluateOnce(h)
		await reevaluateOnce(h)

		expect(h.enqueueAttempts).toHaveLength(1) // no extra recovery entitlement
		expect(h.deliveries).toHaveLength(1) // no extra continuation delivered
		expect(h.runtimeErrors).toHaveLength(1) // ONE intervention for this recovery epoch
		expect(h.phaseWrites.filter((w) => w.phase === "error")).toHaveLength(1)
		expect(ownedOutstanding(h)).toEqual(outstandingBefore)

		const counters = getCompletionContinuationUpstreamCounters()
		expect(counters.stalledNoProgress).toBe(4)
		expect(counters.blockedOutcomeStalledNoProgress).toBe(1) // idempotent publication
		expect(counters.dedupePermitted).toBe(1)
	})

	/**
	 * D05-C — positive control: normal eligible terminal evidence through the
	 * SAME BCB path. Legitimate settlement/progress, no false intervention, no
	 * unrelated authority revoked.
	 */
	it("D05-C: eligible terminal evidence settles through the same BCB path and releases completion without any false intervention", async () => {
		const jobId = await makeEligibleOutstanding(h, "d05c")
		expect(ownedOutstanding(h)).toEqual([jobId])

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()
		await attemptCompletion(h)
		expect(h.deliveries).toHaveLength(1)
		expect(h.runtimeErrors).toEqual([])

		// The provider is admitted and observes the eligible terminal evidence.
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmittedContinuation(SESSION_ID))
		await flush()
		const observed = await observeThroughRealTool(h, jobId, "c5-d05c-obs-1")
		expect(observed.record.ok).toBe(true)
		expect(observed.record.state).toBe("exited")
		expect(observed.record.exitCode).toBe(0)
		expect(observed.settled).toBe(1)
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// The completion attempt now releases the held completion (legitimate).
		await attemptCompletion(h)

		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(1)
		expect(h.phaseWrites.filter((w) => w.phase === "error")).toHaveLength(0)
		expect(h.runtimeErrors).toEqual([])
		expect(h.enqueueAttempts).toHaveLength(1) // no extra continuation needed
		expect(ownedOutstanding(h)).toEqual([])
		expect(h.tracker.currentPhase).toBe("completed")
	})

	/**
	 * D05-D — bound boundary and stale/already-enqueued continuation after the
	 * intervention, using the actual admissible scheduling. Exact below / at /
	 * above-bound decisions; no unauthorized successor admitted after the
	 * intervention; no false task completion.
	 */
	it("D05-D: exact below/at/above-bound decisions and an already-enqueued continuation drained after intervention admits no new successor", async () => {
		const jobId = await makeUnavailableOutstanding(h, "d05d")
		const outstandingBefore = ownedOutstanding(h)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))
		await flush()

		// BELOW BOUND (admitted attempts = 0 -> 1): the first reevaluation admits.
		await attemptCompletion(h)
		expect(h.deliveries).toHaveLength(1)
		expect(h.runtimeErrors).toEqual([])

		// AT BOUND (admitted attempts = 1): unchanged held set terminates admission.
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmittedContinuation(SESSION_ID))
		await flush()
		const admitted = await observeThroughRealTool(h, jobId, "c5-d05d-obs-1")
		expect(admitted.settled).toBe(0)
		await attemptCompletion(h)
		expect(h.enqueueAttempts).toHaveLength(1)
		expect(h.deliveries).toHaveLength(1)
		expect(h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled")).toHaveLength(1)
		expect(h.phaseWrites.filter((w) => w.phase === "error")).toHaveLength(1)

		// ABOVE BOUND (admitted attempts = 1, repeated decisions): no further admission.
		await reevaluateOnce(h)
		await reevaluateOnce(h)
		await reevaluateOnce(h)
		expect(h.enqueueAttempts).toHaveLength(1)
		expect(h.deliveries).toHaveLength(1)
		expect(h.phaseWrites.filter((w) => w.phase === "error")).toHaveLength(1)

		// STALE / ALREADY-ENQUEUED CONTINUATION after the intervention: the
		// continuation enqueued BEFORE the intervention drains. It is a
		// legitimate admission event, but it must NOT grant a new continuation,
		// must NOT complete the task, and the obligation stays held.
		await h.sessionEvents.handleSessionEvent(pendingPromptSubmittedContinuation(SESSION_ID))
		await flush()
		const staleObserve = await observeThroughRealTool(h, jobId, "c5-d05d-obs-2")
		expect(staleObserve.record.observation).toBe("observation_unavailable")
		expect(staleObserve.settled).toBe(0)
		expect(ownedOutstanding(h)).toEqual(outstandingBefore)

		await attemptCompletion(h)
		expect(h.enqueueAttempts).toHaveLength(1) // no unauthorized successor admitted
		expect(h.deliveries).toHaveLength(1)
		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(0) // no false completion
		expect(h.runtimeErrors).toHaveLength(1) // no duplicate intervention for the same epoch
		expect(ownedOutstanding(h)).toEqual(outstandingBefore)
	})

	/**
	 * D07 / F03 (corrected) — ONE `command_status({ allOutstanding: true })`
	 * invocation, ONE actual result batch and ONE committed handoff containing
	 * BOTH an eligible identity E and the unavailable identity U. With initial
	 * outstanding set S, the final set is exactly S minus the legitimately
	 * settled eligible identities; U and unrelated identities remain. A
	 * duplicate batch is idempotent; a foreign observer is refused.
	 */
	it("D07: one allOutstanding invocation returns eligible identities and the unavailable U in the SAME batch; only the eligible set settles", async () => {
		const unavailableId = await makeUnavailableOutstanding(h, "d07-u")
		const outstandingBefore = ownedOutstanding(h)
		expect(outstandingBefore).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)
		expect(outstandingBefore).toContain(unavailableId)
		const eligible = outstandingBefore.filter((id) => id !== unavailableId)
		expect(eligible).toHaveLength(MAX_TERMINAL_RECEIPTS)

		const tool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const output = (await tool.execute(
			{ allOutstanding: true },
			{ toolCallId: "c5-d07-batch" } as never,
		)) as Array<Record<string, unknown>>
		// ONE invocation, ONE aggregate result batch.
		expect(output).toHaveLength(1)
		const aggregate = output[0]
		expect(aggregate.ok).toBe(true)
		expect(aggregate.allOutstanding).toBe(true)
		const results = aggregate.results as Array<Record<string, unknown>>
		// BOTH members were returned by THAT invocation, with exact identities.
		expect(results).toHaveLength(outstandingBefore.length)
		expect(results.map((r) => r.jobId).slice().sort()).toEqual(outstandingBefore)
		const unavailableEntry = results.find((r) => r.jobId === unavailableId)
		expect(unavailableEntry?.observation).toBe("observation_unavailable")
		expect(unavailableEntry?.ok).toBe(false)
		expect(unavailableEntry?.state).toBeUndefined()
		const eligibleEntries = results.filter((r) => r.jobId !== unavailableId)
		expect(eligibleEntries.every((r) => r.ok === true)).toBe(true)
		// The eligible identities were settled by the SAME invocation (the
		// receipt-backed observation path settles through its own authorized
		// credit release), so the outstanding set is already exactly S minus the
		// legitimately settled eligible identities.
		expect(ownedOutstanding(h)).toEqual([unavailableId])

		// ONE committed handoff of that batch is idempotent: nothing further to
		// settle, U and the unrelated identities remain held.
		const settled = h.notify.commitDeferredCanonicalObservations({
			toolCallId: "c5-d07-batch",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(settled).toBe(0)
		expect(ownedOutstanding(h)).toEqual([unavailableId])

		// Duplicate batch commit is idempotent.
		const duplicate = h.notify.commitDeferredCanonicalObservations({
			toolCallId: "c5-d07-batch",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(duplicate).toBe(0)
		expect(ownedOutstanding(h)).toEqual([unavailableId])

		// Foreign observer control: the invoking session is not the resolved
		// owner → refused, enumerates and settles nothing.
		const foreignTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: "foreign-session", taskId: "foreign-task" }),
			deferCanonicalObservationSettlement: true,
		})
		const foreignOut = (await foreignTool.execute(
			{ allOutstanding: true },
			{ toolCallId: "c5-d07-foreign", sessionId: SESSION_ID } as never,
		)) as Array<Record<string, unknown>>
		expect(foreignOut[0].ok).toBe(false)
		expect(String(foreignOut[0].error)).toContain("allOutstanding refused")
		expect(ownedOutstanding(h)).toEqual([unavailableId])
	})
})

