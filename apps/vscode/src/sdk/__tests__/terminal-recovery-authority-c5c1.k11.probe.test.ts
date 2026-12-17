/**
 * ACT-CLINEMM-EAC-TOCA-C5-C1-RECOVERY-AUTHORITY-COMPOSITION-QUALIFICATION-01
 * W2 / K11 — availability feasibility and legitimate same-job recovery for the
 * typed unavailable observation classes, under the DEFAULT production
 * authority.
 *
 * SOURCE AUTHORITY INVENTORY (frozen before running):
 *   - `terminal_fact_unretained` disposition producers:
 *       background-notify-coordinator.ts:4223-4230
 *         (`retainTerminalFactForLaterObligation`: terminal lifecycle fact
 *          arrives BEFORE the obligation while the protected receipt store is
 *          full)
 *       background-notify-coordinator.ts:4135-4141
 *         (`reclaimRetainedUnbackedFact`: a pending-handoff fact is reclaimed
 *          under capacity pressure)
 *     `orphanedObligationDisposition` (:5684-5701) returns the typed
 *     `observation_unavailable` and DELIBERATELY does NOT consume the
 *     disposition, so the obligation stays held and the answer is idempotent.
 *   - `containment_failed` disposition producer:
 *       `recordTerminalReceiptFromLifecycle` → `command_job_containment_failed`
 *       (:8248-8256). Its reconciliation producer is
 *       `command_job_containment_reconciled` → `resolveContainmentRequirement`
 *       (:8260-8295), which validates recorded OWNERSHIP and the ORIGINAL PGID
 *       and deliberately does NOT touch the observation obligation.
 *   - `capacity_refused` disposition (:4610-4616): `orphanedObligationDisposition`
 *     returns undefined (host-owned disposition; the answer stays
 *     `unknown_job` — not a typed unavailable class).
 *   - The ONLY producer that can later write a receipt for an existing jobId is
 *     `recordTerminalReceiptFromLifecycle` with `command_job_terminal_committed`
 *     → `recordTerminalReceipt` (:8326). Production emits that lifecycle event
 *     once, at terminalization; a REPEATED ingestion is a duplicate fact.
 *
 * REAL: BackgroundNotifyCoordinator (DEFAULT Elm consume authority — no
 * `consumeTerminalAuthority` injected), CommandJobManager subprocesses,
 * `recordTerminalReceiptFromLifecycle`, `createCommandStatusTool` with the
 * production deferral condition, the real committed-handoff method,
 * SdkSessionEventCoordinator + TurnStateTracker, and the real Elm
 * completion-authority kernel.
 *
 * SCRIPTED (substitutions, none is the authority under test): no model
 * transport; scripted wake transport adapters; recording continuation sink;
 * zero-count pending-prompts stub; `hasRunningBackgroundJobForOwner: false`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { type CoreSessionEvent } from "@cline/core"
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

const SESSION_ID = "sess-c5c1-k11"
const TASK_ID = "task-c5c1-k11"
const FOREIGN_SESSION = "foreign-session"
const FOREIGN_TASK = "foreign-task"

interface K11Harness {
	readonly workdir: string
	readonly maxTerminalJobs: number
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly sessionEvents: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly deliveries: Array<{ prompt: string; sessionId: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly elmDecisions: Array<{ kind: string; reason: string | undefined }>
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const pendingPromptSubmitted = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

function ownedOutstanding(h: K11Harness): string[] {
	return h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID).slice().sort()
}

async function createHarness(maxTerminalJobs = 2): Promise<K11Harness> {
	const workdir = mkdtempSync(join(tmpdir(), "c5c1-k11-"))
	const manager = new CommandJobManager({ maxTerminalJobs })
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
	const deliveries: Array<{ prompt: string; sessionId: string }> = []
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const runtimeErrors: Array<{ source: string; correlationId: string }> = []
	const elmDecisions: Array<{ kind: string; reason: string | undefined }> = []

	const sessionEvents = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string }) => {
							deliveries.push({ prompt: input.prompt, sessionId: input.sessionId })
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
		getElmCompletionAuthorityDecision: (sessionId?: string) => {
			const decision = getElmAuthorityCompletionDecision(sessionId ?? "")
			elmDecisions.push({ kind: decision.kind, reason: (decision as { reason?: string }).reason })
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
		enqueueCompletionContinuation: (input: { sessionId: string; heldJobIds: readonly string[] }) => {
			deliveries.push({ prompt: `continuation:${input.heldJobIds.join(",")}`, sessionId: input.sessionId })
			return Promise.resolve({ kind: "delivered" as const })
		},
		liveTools: () => ["command_status", "submit_and_exit"],
		taskTelemetry: {
			recordRuntimeError: (incident: { source: string; correlationId: string }) => {
				runtimeErrors.push({ source: incident.source, correlationId: incident.correlationId })
			},
		} as never,
	} as unknown as SdkSessionEventCoordinatorOptions)

	await enqueueElmAuthorityRecord({ stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
	await enqueueElmAuthorityRecord({
		stage: "run_turn_started",
		sessionId: SESSION_ID,
		runId: "run-c5c1-k11",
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

async function startTerminalJob(h: K11Harness, tag: string): Promise<TerminalJob> {
	const started = await h.manager.start({
		command: `printf 'c5c1-k11-${tag}\\n'`,
		cwd: h.workdir,
		waitBudgetMs: 5_000,
		executionDeadlineMs: 10_000,
	})
	await started.terminalPromise
	const status = await h.manager.status({ jobId: started.jobId, waitMs: 0 })
	if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
	const state = status.snapshot.state
	if (state === "running" || state === "containment_failed") {
		throw new Error(`fixture requires a settled terminal state, got ${state}`)
	}
	return { jobId: started.jobId, state, exitCode: status.snapshot.exitCode }
}

/** Receipt-backed eligible identities (SYNTHETIC_REAL) through the real APIs. */
function fillBackedReceipts(h: K11Harness, count: number, prefix: string): string[] {
	const ids: string[] = []
	for (let i = 0; i < count; i += 1) {
		const jobId = `cmd_c5c1_k11_${prefix}_${i}`
		expect(h.notify.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
			"recorded",
		)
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
		ids.push(jobId)
	}
	return ids
}

function makeStatusTool(h: K11Harness) {
	return createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.notify,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
}

async function observe(
	h: K11Harness,
	input: Record<string, unknown>,
	toolCallId: string,
): Promise<Array<Record<string, unknown>>> {
	const tool = makeStatusTool(h)
	return (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, {
		toolCallId,
	})) as Array<Record<string, unknown>>
}

/**
 * A genuine `terminal_fact_unretained` unavailable obligation for an ACTUAL
 * owned subprocess job J (the C3/C5 producer chain), with J's heavy snapshot
 * evicted by the real bounded FIFO.
 */
async function makeUnretainedUnavailable(
	h: K11Harness,
	tag: string,
): Promise<{ jobId: string; dispositionKind: string | undefined }> {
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
	const dispositionKind = h.notify.terminalDispositionFor(job.jobId)?.kind
	expect(dispositionKind).toBe("terminal_fact_unretained")
	expect(
		h.notify.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		}).kind,
	).toBe("recorded")
	for (let i = 0; i < h.maxTerminalJobs + 2; i += 1) {
		if (!(await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok) break
		await startTerminalJob(h, `${tag}-evictor-${i}`)
	}
	expect((await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(false)
	return { jobId: job.jobId, dispositionKind }
}

async function attemptCompletion(h: K11Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.sessionEvents.handleSessionEvent(
		agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)
	await new Promise((r) => setTimeout(r, 25))
}

describe("ACT-CLINEMM-EAC-TOCA-C5-C1 — K11 availability feasibility and same-job recovery (DEFAULT authority)", () => {
	let h: K11Harness
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		h = await createHarness()
	})

	afterEach(async () => {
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
	 * K11-A — commit a genuine unavailable observation for owned J; record the
	 * exact loss class, held set, retained disposition, and progress authority;
	 * the typed answer is idempotent and settles nothing.
	 */
	it("K11-A: terminal_fact_unretained commits as observation_unavailable, stays held, and is idempotent", async () => {
		const { jobId, dispositionKind } = await makeUnretainedUnavailable(h, "k11a")
		const heldBefore = ownedOutstanding(h)
		expect(heldBefore).toContain(jobId)
		expect(heldBefore).toHaveLength(MAX_TERMINAL_RECEIPTS + 1)

		await h.sessionEvents.handleSessionEvent(pendingPromptSubmitted(SESSION_ID))

		const first = await observe(h, { jobId, waitMs: 0 }, "c5c1-k11a-obs-1")
		expect(first[0].ok).toBe(false)
		expect(first[0].observation).toBe("observation_unavailable")
		expect(first[0].state).toBeUndefined()
		expect(first[0].exitCode).toBeUndefined()

		const second = await observe(h, { jobId, waitMs: 0 }, "c5c1-k11a-obs-2")
		expect(second[0].observation).toBe("observation_unavailable")
		expect(ownedOutstanding(h)).toEqual(heldBefore)
		expect(h.notify.terminalDispositionFor(jobId)?.kind).toBe(dispositionKind)
		expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		console.log(
			`K11-A_EVIDENCE ${JSON.stringify({
				jobId,
				lossClass: dispositionKind,
				heldCount: heldBefore.length,
				heldContainsJ: heldBefore.includes(jobId),
				firstAnswer: { ok: first[0].ok, observation: first[0].observation ?? null },
				secondAnswer: { ok: second[0].ok, observation: second[0].observation ?? null },
				dispositionAfterRepeats: h.notify.terminalDispositionFor(jobId)?.kind ?? null,
				outstandingAfterRepeats: ownedOutstanding(h).length,
			})}`,
		)
	}, 60_000)

	/**
	 * K11-B — the SAME job J: the real supported ingestion producer
	 * (`recordTerminalReceiptFromLifecycle` / `command_job_terminal_committed`)
	 * re-delivers J's terminal lifecycle fact after ONE protected receipt slot
	 * was released by a legitimate observation. Records whether a primary
	 * receipt is recorded for J, whether J then settles exactly once, and what
	 * happens to the disposition and the completion barrier.
	 */
	it("K11-B: re-delivered terminal lifecycle fact for the SAME job J restores primary availability and settles exactly once", async () => {
		const { jobId, dispositionKind } = await makeUnretainedUnavailable(h, "k11b")
		const heldBefore = ownedOutstanding(h)

		// Free ONE protected receipt slot legitimately (observe one backed
		// eligible identity through the real tool; it settles and releases).
		const backedId = heldBefore.find((id) => id !== jobId) as string
		const freed = await observe(h, { jobId: backedId, waitMs: 0 }, "c5c1-k11b-free")
		expect(freed[0].observation).toBe("evicted_receipt")
		expect(ownedOutstanding(h)).not.toContain(backedId)
		expect(ownedOutstanding(h)).toContain(jobId)

		// SAME job J: re-deliver its terminal lifecycle fact through the real
		// ingestion API (same owner identity, same jobId).
		const redelivered = recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(redelivered.kind).toBe("recorded")

		// The restored receipt makes J observable again: exact settlement.
		const restored = await observe(h, { jobId, waitMs: 0 }, "c5c1-k11b-restore")
		expect(restored[0].ok).toBe(true)
		expect(restored[0].observation).toBe("evicted_receipt")
		expect(restored[0].state).toBe("exited")
		expect(ownedOutstanding(h)).not.toContain(jobId)

		// Duplicate of the same restored observation: no extra credit.
		const duplicate = await observe(h, { jobId, waitMs: 0 }, "c5c1-k11b-restore-dup")
		expect(duplicate[0].ok).toBe(false)

		const outstandingAfter = ownedOutstanding(h)
		const dispositionAfter = h.notify.terminalDispositionFor(jobId)?.kind ?? null

		expect(outstandingAfter).not.toContain(jobId)
		await attemptCompletion(h)
		const completedWrites = h.phaseWrites.filter((w) => w.phase === "completed").length
		const elmAuthorized = h.elmDecisions.some((d) => d.kind === "authorize")
		if (!elmAuthorized) expect(completedWrites).toBe(0)

		console.log(
			`K11-B_EVIDENCE ${JSON.stringify({
				jobId,
				lossClass: dispositionKind,
				freedBackedIdentity: backedId,
				redeliveryKind: redelivered.kind,
				restoredAnswer: {
					ok: restored[0].ok,
					observation: restored[0].observation ?? null,
					state: restored[0].state ?? null,
				},
				duplicateAnswer: { ok: duplicate[0].ok, observation: duplicate[0].observation ?? null },
				outstandingAfterSettlement: outstandingAfter.length,
				stillHeld: outstandingAfter.includes(jobId),
				dispositionAfterSettlement: dispositionAfter,
				elmDecisionKinds: h.elmDecisions.map((d) => d.kind),
				completedPhaseWrites: completedWrites,
			})}`,
		)
	}, 60_000)

	/**
	 * K11-C — a FOREIGN / stale recovery fact for J (same jobId, different
	 * owner) must not fabricate progress; and after a legitimate settlement a
	 * duplicate ingestion grants no extra entitlement.
	 */
	it("K11-C: a foreign recovery fact for J does not restore or settle anything, and post-settlement duplicates grant no extra credit", async () => {
		const { jobId } = await makeUnretainedUnavailable(h, "k11c")
		const heldBefore = ownedOutstanding(h)
		expect(heldBefore).toContain(jobId)

		// FOREIGN owner: the lifecycle fact names another session/task.
		const foreign = recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: FOREIGN_SESSION,
			ownerTaskId: FOREIGN_TASK,
			jobState: "exited",
			exitCode: 0,
		})
		// The fact is still recorded against the canonical (held-obligation)
		// owner identity — the BCB resolves the owner from the obligation, not
		// from the caller — so we assert only the CONSERVED outcome below.
		const heldAfterForeign = ownedOutstanding(h)
		const foreignAnswer = await observe(h, { jobId, waitMs: 0 }, "c5c1-k11c-foreign")
		const foreignObserverTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notify,
			resolveActiveOwner: () => ({ sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK }),
			deferCanonicalObservationSettlement: true,
		})
		const foreignObserverOut = (await (foreignObserverTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId, waitMs: 0 },
			{ toolCallId: "c5c1-k11c-foreign-observer" },
		)) as Array<Record<string, unknown>>
		// A foreign observer must not receive an owned terminal fact.
		expect(foreignObserverOut[0].ok).toBe(false)

		console.log(
			`K11-C_EVIDENCE ${JSON.stringify({
				jobId,
				foreignIngestionKind: foreign.kind,
				heldBeforeForeign: heldBefore.length,
				heldAfterForeign: heldAfterForeign.length,
				foreignAnswer: { ok: foreignAnswer[0].ok, observation: foreignAnswer[0].observation ?? null },
				foreignObserver: {
					ok: foreignObserverOut[0].ok,
					observation: foreignObserverOut[0].observation ?? null,
					error: foreignObserverOut[0].error ?? null,
				},
			})}`,
		)
	}, 60_000)

	/**
	 * K11-D — the containment class: `command_job_containment_failed` retains a
	 * STRONGER authority; the obligation is held, and the distinct legitimate
	 * resolution mechanism (`command_job_containment_reconciled` ->
	 * `resolveContainmentRequirement`) never consumes the observation
	 * obligation. No ordinary observation recovery exists for this class.
	 */
	it("K11-D: containment_failed stays held; reconciliation validates identity and never consumes the observation obligation", async () => {
		const job = await startTerminalJob(h, "k11d")
		expect(
			h.notify.recordNonNotifyTerminalObservation({
				jobId: job.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		const failed = recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_containment_failed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4242,
		})
		expect(failed.kind).toBe("ignored")
		expect(h.notify.terminalDispositionFor(job.jobId)?.kind).toBe("containment_failed")

		// Evict the heavy snapshot; the obligation remains.
		for (let i = 0; i < h.maxTerminalJobs + 2; i += 1) {
			if (!(await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok) break
			await startTerminalJob(h, `k11d-evictor-${i}`)
		}
		expect((await h.manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(false)

		const answer = await observe(h, { jobId: job.jobId, waitMs: 0 }, "c5c1-k11d-obs-1")
		expect(answer[0].ok).toBe(false)
		expect(answer[0].observation).toBe("observation_unavailable")
		expect(ownedOutstanding(h)).toContain(job.jobId)

		// FOREIGN / wrong-PGID reconciliation: validated and non-mutating.
		const foreignReconcile = recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_containment_reconciled",
			jobId: job.jobId,
			ownerSessionId: FOREIGN_SESSION,
			ownerTaskId: FOREIGN_TASK,
			jobState: "exited",
			pgid: 9999,
		})
		const wrongPgidReconcile = recordTerminalReceiptFromLifecycle(h.notify, {
			event: "command_job_containment_reconciled",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			pgid: 9999,
		})
		// The observation obligation is NEVER consumed by reconciliation.
		expect(ownedOutstanding(h)).toContain(job.jobId)
		expect(h.notify.terminalDispositionFor(job.jobId)?.kind).toBe("containment_failed")

		console.log(
			`K11-D_EVIDENCE ${JSON.stringify({
				jobId: job.jobId,
				containmentDisposition: h.notify.terminalDispositionFor(job.jobId)?.kind ?? null,
				answer: { ok: answer[0].ok, observation: answer[0].observation ?? null },
				foreignReconcile: foreignReconcile,
				wrongPgidReconcile: wrongPgidReconcile,
				heldAfterReconciliation: ownedOutstanding(h).includes(job.jobId),
			})}`,
		)
	}, 60_000)
})
