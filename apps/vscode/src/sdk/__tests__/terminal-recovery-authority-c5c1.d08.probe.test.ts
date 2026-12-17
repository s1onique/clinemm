/**
 * ACT-CLINEMM-EAC-TOCA-C5-C1-RECOVERY-AUTHORITY-COMPOSITION-QUALIFICATION-01
 * W3 / D08 — ACTUAL pending-prompt queue drainage and successor generation
 * authority correlation under the DEFAULT production authority.
 *
 * REAL SEAM (the queue is NOT reconstructed):
 *   - `PendingPromptsController` from the SDK core
 *     (sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts):
 *     the real `enqueue` (C4), the real `scheduleDrain` / `drain`
 *     (C5 onBeforeDrain, C6 onBeforeDispatch), the real `emitSubmitted` →
 *     `pending_prompt_submitted` (which forwards the structural
 *     `runtimeControlKind` discriminator) and the real dedupe/drain semantics.
 *   - `SdkSessionEventCoordinator` (real BCB hold, real
 *     `reevaluateDeferredCompletionBarrier`, real
 *     `enqueueCompletionContinuationIfHeld` with the real Elm
 *     continuation-control + deferred-completion-barrier kernels), real
 *     `TurnStateTracker` phase writer, real Elm completion-authority kernel.
 *   - `BackgroundNotifyCoordinator` with its DEFAULT Elm consume authority.
 *
 * SCRIPTED (substitutions, none is the authority under test): no model
 * transport; `send` records the ADMISSION and resolves; `agent.canStartRun()`
 * is the explicit SCHEDULING BARRIER the witness controls to keep an entry
 * QUEUED before drainage.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
 */

import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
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

const SESSION_ID = "sess-c5c1-d08"
const TASK_ID = "task-c5c1-d08"

interface QueueEntry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
	runtimeControlKind?: "completion_continuation_control"
	coalescedPromptIds?: readonly string[]
}

interface D08Harness {
	readonly notify: BackgroundNotifyCoordinator
	readonly manager: CommandJobManager
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly controller: PendingPromptsController
	readonly translatorState: MessageTranslatorState
	readonly queue: {
		sessionId: string
		pendingPrompts: QueueEntry[]
		aborting: boolean
		drainingPendingPrompts: boolean
		replayingQueuedPrompt: boolean
		status: string
	}
	readonly enqueued: Array<{ promptId: string; jobId?: string; runtimeControlKind?: string; delivery: string }>
	readonly drains: Array<{ promptId: string; jobId?: string; runtimeControlKind?: string; delivery: string }>
	readonly dispatches: Array<{ promptId: string; jobId?: string; runtimeControlKind?: string }>
	readonly sends: Array<{ sessionId: string; prompt: string; jobId?: string; runtimeControlKind?: string }>
	readonly emitted: Array<{ type: string; runtimeControlKind?: string; sessionId?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly elmDecisions: Array<{ kind: string; reason: string | undefined }>
	setCanStartRun: (value: boolean) => void
}

async function flush(ticks = 40): Promise<void> {
	for (let i = 0; i < ticks; i += 1) await new Promise((r) => setTimeout(r, 1))
}

function makeReceiptBackedHeld(notify: BackgroundNotifyCoordinator, tag: string): string {
	const jobId = `cmd_c5c1_d08_${tag}`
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

async function createHarness(): Promise<D08Harness> {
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
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const runtimeErrors: Array<{ source: string; correlationId: string }> = []
	const elmDecisions: Array<{ kind: string; reason: string | undefined }> = []
	const enqueued: D08Harness["enqueued"] = []
	const drains: D08Harness["drains"] = []
	const dispatches: D08Harness["dispatches"] = []
	const sends: D08Harness["sends"] = []
	const emitted: D08Harness["emitted"] = []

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
			const payload = (event as unknown as { payload?: Record<string, unknown> }).payload ?? {}
			emitted.push({
				type: (event as unknown as { type: string }).type,
				...(typeof payload.runtimeControlKind === "string" ? { runtimeControlKind: payload.runtimeControlKind } : {}),
				...(typeof payload.sessionId === "string" ? { sessionId: payload.sessionId } : {}),
			})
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
		onBeforeDrain: (input: { promptId: string; jobId?: string; runtimeControlKind?: string; delivery: string }) => {
			drains.push({
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				...(input.runtimeControlKind !== undefined ? { runtimeControlKind: input.runtimeControlKind } : {}),
				delivery: input.delivery,
			})
		},
		onBeforeDispatch: (input: { promptId: string; jobId?: string; runtimeControlKind?: string }) => {
			dispatches.push({
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				...(input.runtimeControlKind !== undefined ? { runtimeControlKind: input.runtimeControlKind } : {}),
			})
		},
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
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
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
		// The continuation is admitted into the ACTUAL pending-prompt queue with
		// the structural origin stamp (production sink shape).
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
		runId: "run-c5c1-d08",
		origin: "explicit_user",
	})

	return {
		notify,
		manager,
		sessionEvents,
		controller,
		translatorState,
		queue,
		enqueued,
		drains,
		dispatches,
		sends,
		emitted,
		phaseWrites,
		runtimeErrors,
		elmDecisions,
		setCanStartRun: (value: boolean) => {
			canStartRun = value
		},
	}
}

async function attemptCompletionWithBarrier(h: D08Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
		},
	} as unknown as CoreSessionEvent)
	await flush()
}

async function reevaluate(h: D08Harness): Promise<void> {
	await h.sessionEvents.reevaluateDeferredCompletionBarrier()
	await flush()
}

/** Observe through the PRODUCTION tool factory with the PRODUCTION deferral condition. */
async function observeJobs(
	h: D08Harness,
	input: Record<string, unknown>,
	toolCallId: string,
): Promise<Array<Record<string, unknown>>> {
	const tool = createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.notify,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	return (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, {
		toolCallId,
	})) as Array<Record<string, unknown>>
}

async function submitDrainPrompt(h: D08Harness): Promise<void> {
	await h.sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId: SESSION_ID },
	} as unknown as CoreSessionEvent)
	await flush()
}

describe("ACT-CLINEMM-EAC-TOCA-C5-C1 — D08 actual pending-prompt queue drainage and successor authority", () => {
	let h: D08Harness
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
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
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("D08-A: a continuation stays QUEUED before drainage; the intervention publishes once and no new successor is admitted", async () => {
		const held = makeReceiptBackedHeld(h.notify, "a")
		h.setCanStartRun(false) // SCHEDULING BARRIER: drain is refused

		await submitDrainPrompt(h)

		await attemptCompletionWithBarrier(h)
		expect(h.enqueued).toHaveLength(1)
		expect(h.enqueued[0].runtimeControlKind).toBe("completion_continuation_control")
		expect(h.enqueued[0].jobId).toBe(held)
		// STILL QUEUED: `scheduleDrain` refuses while the agent cannot start a run.
		expect(h.queue.pendingPrompts).toHaveLength(1)
		expect(h.sends).toHaveLength(0)
		expect(h.drains).toHaveLength(0)

		// Intervention BEFORE the drain: unchanged held set → one stalled verdict.
		await reevaluate(h)
		await attemptCompletionWithBarrier(h)
		expect(h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled")).toHaveLength(1)
		expect(h.phaseWrites.filter((w) => w.phase === "error")).toHaveLength(1)
		// No NEW successor: the queue still holds exactly the ONE previously
		// authorized admission.
		expect(h.enqueued).toHaveLength(1)
		expect(h.queue.pendingPrompts).toHaveLength(1)

		// Release the scheduling barrier: the previously authorized entry drains
		// and is admitted EXACTLY ONCE.
		h.setCanStartRun(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.drains).toHaveLength(1)
		expect(h.dispatches).toHaveLength(1)
		expect(h.sends).toHaveLength(1)
		expect(h.sends[0].runtimeControlKind).toBe("completion_continuation_control")
		expect(h.queue.pendingPrompts).toHaveLength(0)
		expect(
			h.emitted.filter(
				(e) => e.type === "pending_prompt_submitted" && e.runtimeControlKind === "completion_continuation_control",
			),
		).toHaveLength(1)

		console.log(
			`D08-A_EVIDENCE ${JSON.stringify({
				heldJobId: held,
				enqueued: h.enqueued.length,
				stalledInterventions: h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled").length,
				errorPhaseWrites: h.phaseWrites.filter((w) => w.phase === "error").length,
				completedPhaseWrites: h.phaseWrites.filter((w) => w.phase === "completed").length,
				drains: h.drains.length,
				dispatches: h.dispatches.length,
				sends: h.sends.length,
				queuedAfterDrain: h.queue.pendingPrompts.length,
			})}`,
		)
	}, 60_000)

	/**
	 * D08-B — a legitimate successor is admitted under production authority;
	 * a LATE predecessor terminal/stalled verdict must not revoke or duplicate
	 * the admitted successor, and the authorized successor keeps its authority.
	 */
	it("D08-B: after the successor admission a late predecessor verdict neither re-enqueues nor revokes; successor authority conserved", async () => {
		const held = makeReceiptBackedHeld(h.notify, "b")
		h.setCanStartRun(false)
		await submitDrainPrompt(h)
		await attemptCompletionWithBarrier(h)
		expect(h.enqueued).toHaveLength(1)
		expect(h.queue.pendingPrompts).toHaveLength(1)
		const streamingBeforeAdmission = h.phaseWrites.filter(
			(w) => w.phase === "streaming" && w.writerId === "session-event-pending-prompt-submitted",
		).length

		// Release the scheduling barrier → the ONE authorized successor admits.
		h.setCanStartRun(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.sends).toHaveLength(1)
		const admittedPromptId = h.drains[0].promptId
		const admittedJobId = h.sends[0].jobId
		expect(admittedJobId).toBe(held)
		// The host-owned continuation admission wrote EXACTLY ONE new streaming
		// phase (the writer is `session-event-pending-prompt-submitted`).
		const streamingAfterAdmission = h.phaseWrites.filter(
			(w) => w.phase === "streaming" && w.writerId === "session-event-pending-prompt-submitted",
		).length
		expect(streamingAfterAdmission).toBe(streamingBeforeAdmission + 1)
		const errorsAfterAdmission = h.phaseWrites.filter((w) => w.phase === "error").length

		// LATE predecessor verdict: a stalled reevaluation + a duplicate terminal
		// completion attempt AFTER the successor was already admitted.
		await reevaluate(h)
		await attemptCompletionWithBarrier(h)
		await reevaluate(h)

		// Cardinality: no second successor, no second admission, queue empty.
		expect(h.enqueued).toHaveLength(1)
		expect(h.sends).toHaveLength(1)
		expect(h.drains).toHaveLength(1)
		expect(h.queue.pendingPrompts).toHaveLength(0)
		expect(h.drains[0].promptId).toBe(admittedPromptId)
		// No false completion. The late verdict is the ONE stalled intervention
		// for the still-unsettled held obligation (C5 D05: one per unchanged
		// held-set episode) — it does NOT revoke the admitted successor's
		// authority: the streaming admission write is NOT demoted or repeated.
		expect(h.phaseWrites.some((w) => w.phase === "completed")).toBe(false)
		expect(h.phaseWrites.filter((w) => w.phase === "error").length).toBe(1)
		expect(
			h.phaseWrites.filter((w) => w.phase === "streaming" && w.writerId === "session-event-pending-prompt-submitted"),
		).toHaveLength(streamingAfterAdmission)
		expect(h.elmDecisions.every((d) => d.kind !== "authorize")).toBe(true)

		console.log(
			`D08-B_EVIDENCE ${JSON.stringify({
				heldJobId: held,
				admittedPromptId,
				admittedJobId,
				enqueued: h.enqueued.length,
				drains: h.drains.length,
				sends: h.sends.length,
				queuedAfterLateVerdict: h.queue.pendingPrompts.length,
				streamingWrites: h.phaseWrites.filter(
					(w) => w.phase === "streaming" && w.writerId === "session-event-pending-prompt-submitted",
				).length,
				completedWrites: h.phaseWrites.filter((w) => w.phase === "completed").length,
				errorWrites: h.phaseWrites.filter((w) => w.phase === "error").length,
				stalledInterventions: h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled").length,
			})}`,
		)
	}, 60_000)

	/**
	 * D08-C — duplicate enqueue and reverse delivery order, a stale predecessor
	 * callback BEFORE the successor observation/commit, and a FOREIGN owner
	 * control: exact admission cardinality, no false progress, no wrong-owner
	 * credit.
	 */
	it("D08-C: duplicate enqueue dedupes, a stale predecessor callback after successor commit grants nothing, foreign owner gets no credit", async () => {
		const held = makeReceiptBackedHeld(h.notify, "c")
		const foreignJobId = "cmd_c5c1_d08_foreign"
		expect(
			recordTerminalReceiptFromLifecycle(h.notify, {
				event: "command_job_terminal_committed",
				jobId: foreignJobId,
				ownerSessionId: "sess-other-owner",
				ownerTaskId: "task-other-owner",
				jobState: "exited",
				exitCode: 0,
			}).kind,
		).toBe("no_obligation")

		h.setCanStartRun(false)
		await submitDrainPrompt(h)

		// The continuation enqueued TWICE with the identical prompt text: the
		// real queue dedupes by prompt, so the queue holds ONE entry.
		await attemptCompletionWithBarrier(h)
		expect(h.queue.pendingPrompts).toHaveLength(1)
		const duplicate = h.enqueued.length
		h.controller.enqueue(SESSION_ID, {
			prompt: `continuation:${held}`,
			delivery: "queue",
			jobId: held,
			runtimeControlKind: "completion_continuation_control",
		})
		await flush()
		expect(h.enqueued.length).toBe(duplicate + 1)
		expect(h.queue.pendingPrompts).toHaveLength(1)

		// Reverse delivery order: the stale predecessor completion verdict is
		// delivered BEFORE the successor drains.
		await attemptCompletionWithBarrier(h)
		expect(h.queue.pendingPrompts).toHaveLength(1)
		expect(h.sends).toHaveLength(0)

		// Drain: EXACTLY ONE admission for the deduped entry.
		h.setCanStartRun(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.drains).toHaveLength(1)
		expect(h.dispatches).toHaveLength(1)
		expect(h.sends).toHaveLength(1)
		expect(h.queue.pendingPrompts).toHaveLength(0)

		// Re-deliver the successor's own submitted event (duplicate delivery)
		// and a stale predecessor callback AFTER the successor admission.
		await h.sessionEvents.handleSessionEvent({
			type: "pending_prompt_submitted",
			payload: { sessionId: SESSION_ID, runtimeControlKind: "completion_continuation_control" },
		} as unknown as CoreSessionEvent)
		await flush()
		await attemptCompletionWithBarrier(h)
		await reevaluate(h)

		expect(h.sends).toHaveLength(1)
		expect(h.drains).toHaveLength(1)
		expect(h.queue.pendingPrompts).toHaveLength(0)
		expect(h.phaseWrites.some((w) => w.phase === "completed")).toBe(false)
		// The FOREIGN receipt granted this owner no credit and no obligation.
		expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([held])
		expect(h.notify.terminalDispositionFor(foreignJobId)).toBeUndefined()

		console.log(
			`D08-C_EVIDENCE ${JSON.stringify({
				heldJobId: held,
				foreignJobId,
				enqueueHookFires: h.enqueued.length,
				queueAfterDuplicate: 1,
				drains: h.drains.length,
				dispatches: h.dispatches.length,
				sends: h.sends.length,
				ownedOutstanding: h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
				foreignDisposition: h.notify.terminalDispositionFor(foreignJobId) ?? null,
				completedWrites: h.phaseWrites.filter((w) => w.phase === "completed").length,
			})}`,
		)
	}, 60_000)

	/**
	 * D08-D — positive control: after the stalled episode, a legitimate NEW
	 * episode (an independent user prompt through the real queue) is admitted
	 * and a genuine HELD-SET CONTRACTION (one owned identity observed through
	 * the real production tool) grants a FRESH continuation entitlement that is
	 * enqueued, drained and admitted. No blanket disabling of recovery.
	 */
	it("D08-D: after a stalled episode an independent user prompt admits normally and a held-set contraction grants a fresh continuation entitlement that is admitted", async () => {
		const heldA = makeReceiptBackedHeld(h.notify, "d_a")
		const heldB = makeReceiptBackedHeld(h.notify, "d_b")
		h.setCanStartRun(false)
		await submitDrainPrompt(h)
		await attemptCompletionWithBarrier(h)
		expect(h.enqueued).toHaveLength(1)
		// Close the episode with the unchanged held set → one stalled verdict.
		await reevaluate(h)
		await attemptCompletionWithBarrier(h)
		expect(h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled")).toHaveLength(1)
		expect(h.enqueued).toHaveLength(1)
		// An unchanged held set grants NO fresh entitlement (dedupe/stall).
		expect(h.enqueued).toHaveLength(1)

		// POSITIVE CONTROL 1: an independent USER prompt (no runtimeControlKind)
		// through the real queue. The queue ALSO still holds the previously
		// authorized continuation entry (that admission remains LEGAL), so the
		// drain admits BOTH — each exactly once.
		h.controller.enqueue(SESSION_ID, { prompt: "user follow-up", delivery: "queue" })
		h.setCanStartRun(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.drains).toHaveLength(2)
		expect(h.sends).toHaveLength(2)
		const continuationSends = h.sends.filter((s) => s.runtimeControlKind === "completion_continuation_control")
		const userSends = h.sends.filter((s) => s.runtimeControlKind === undefined)
		expect(continuationSends).toHaveLength(1)
		expect(userSends).toHaveLength(1)
		expect(continuationSends[0].jobId).toBe(heldA)
		expect(userSends[0].prompt).toBe("user follow-up")
		expect(h.queue.pendingPrompts).toHaveLength(0)
		const enqueuedBeforeContraction = h.enqueued.length

		// POSITIVE CONTROL 2 — GENUINE HELD-SET CONTRACTION: ONE owned identity
		// is observed through the real production tool by explicit `jobId`, so
		// the receipt-backed identity settles at OBSERVATION time and the held
		// set contracts from [heldA, heldB] to [heldB].
		const output = await observeJobs(h, { jobId: heldA }, "c5c1-d08d-contract")
		const observation = (output[0] ?? {}) as Record<string, unknown>
		console.log(`D08-D_OBSERVATION ${JSON.stringify(observation)}`)
		await flush()
		expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([heldB])

		// The contraction is REAL progress → the continuation entitlement is
		// granted again: one new continuation enqueued, drained and admitted.
		await attemptCompletionWithBarrier(h)
		await flush()
		const enqueuedAfterContraction = h.enqueued.length
		expect(enqueuedAfterContraction).toBeGreaterThan(enqueuedBeforeContraction)
		expect(h.sends.length).toBeGreaterThan(2)
		const lastSend = h.sends[h.sends.length - 1]
		expect(lastSend.runtimeControlKind).toBe("completion_continuation_control")
		expect(h.queue.pendingPrompts).toHaveLength(0)
		// No completion was fabricated by the reset.
		expect(h.phaseWrites.some((w) => w.phase === "completed")).toBe(false)
		expect(h.elmDecisions.every((d) => d.kind !== "authorize")).toBe(true)

		console.log(
			`D08-D_EVIDENCE ${JSON.stringify({
				heldA,
				heldB,
				observationRoster: [
					{
						jobId: observation.jobId,
						observation: observation.observation,
						ok: observation.ok,
					},
				],
				ownedOutstandingAfterContraction: h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
				stalledInterventions: h.runtimeErrors.filter((e) => e.source === "completion-continuation-stalled").length,
				enqueuedBeforeContraction,
				enqueuedAfterContraction,
				drains: h.drains.length,
				sends: h.sends.map((s) => ({
					prompt: s.prompt.slice(0, 32),
					jobId: s.jobId ?? null,
					runtimeControlKind: s.runtimeControlKind ?? null,
				})),
				queuedAtEnd: h.queue.pendingPrompts.length,
				completedWrites: h.phaseWrites.filter((w) => w.phase === "completed").length,
				elmDecisionKinds: h.elmDecisions.map((d) => d.kind),
			})}`,
		)
	}, 60_000)
})
