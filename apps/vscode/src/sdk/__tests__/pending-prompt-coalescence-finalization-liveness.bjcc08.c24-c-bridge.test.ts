/**
 * ACT-CLINEMM-BJCC-08 — PENDING-PROMPT FINALIZATION LIVENESS.
 *
 * THE QUESTION
 * ------------
 * After every REQUIRED terminal observation has been delivered, the background
 * barrier is clear, no run is active and the host queue is EMPTY, why does the
 * Elm completion authority keep withholding the authoritative completed phase
 * on `pending_prompt` forever — with NO further provider request?
 *
 * THE INCIDENT SHAPE (manual-incident-mxpkr6dr-1-gyr3n0, session
 * 1797391493030_7osca, epoch 4, runtime source 48d2d9651):
 *
 *   03:30:28.983  completion_attempt HELD  suppress_originating_completion
 *                 (outstandingAutonomousWork=true, unconsumed terminals 0)
 *   03:30:29.050  completion_authority WITHHELD  elmReason=pending_prompt
 *   03:30:32.769  completion_attempt not held     holdReason=none
 *   03:30:32.782  completion_authority WITHHELD  elmReason=active_run
 *   03:30:32.810  marker_clearance RELEASED       ownerStillRunning=false
 *   03:30:32.810  completion_authority WITHHELD  elmReason=pending_prompt
 *   ... 109 s with no further provider request and no completed-phase commit.
 *
 * Two managed verification jobs terminated, two terminal wakes were created and
 * exactly ONE successor provider request ran.
 *
 * THE CHAIN EXERCISED (no substitution of a load-bearing seam)
 * ------------------------------------------------------------
 *   REAL `PendingPromptsController` (the host's own turn queue)
 *     -> REAL `PendingPromptService.shiftCoalescedTerminalWakes` (the
 *        incumbent BJCC-05-C1 / NTSC01 coalescence, untouched here)
 *     -> the PRODUCTION capture object
 *        (`createProductionPendingPromptCapture`, the exact object
 *        `vscode-session-host.ts` hands to `LocalRuntimeHost`)
 *     -> the REAL `captureContinuationCardinalityAuthorityRecord` gate
 *     -> the REAL `enqueueElmAuthorityRecord` seam
 *     -> the REAL compiled Elm authority kernel
 *     -> the REAL decoded completion decision
 *
 * The canonical `run-started` -> `continuation_started` join is the REAL
 * `subscribeCanonicalRuntimeEventsToShadow`, so the prompt/run correlation is
 * produced exactly as production produces it.
 *
 * The ONLY substituted component is the model/dispatch transport (the `send`
 * dependency of the queue controller). NOTHING increments a provider-dispatch
 * counter by hand and NOTHING writes a completed phase or authority marker.
 *
 * ARMS
 * ----
 *   A  ONE required terminal wake (control).
 *   B  TWO compatible terminal wakes delivered together (the incident).
 *   C  Already-settled observations must not produce redundant inference.
 *   D  A genuine operator prompt still queued keeps the hold.
 *   E  Autonomous completion re-evaluation after ACTUAL run retirement.
 */

import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { PendingPromptsController } from "@cline-internal/core/runtime/turn-queue/pending-prompt-service"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "@/sdk/canonical-event-subscription"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "@/sdk/completion-authority-elm-authority-runtime"
import {
	clearContinuationCardinalityAuthorityCapture,
	getContinuationCardinalityAuthorityCaptureRecords,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { createProductionPendingPromptCapture } from "@/sdk/continuation-cardinality-authority.session-host-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")
const kernelAvailable = existsSync(REAL_KERNEL_PATH)

const TASK_ID = "task-bjcc08-liveness"
const WAKE_PREFIX = "[BACKGROUND TERMINAL WAKE]"

function wakePrompt(jobId: string): string {
	return `${WAKE_PREFIX}\nJob: ${jobId}\nState: exited (code 0)`
}

interface Observed {
	readonly stage: string
	readonly promptId?: string
	readonly jobId?: string
	readonly runId?: string
}

/**
 * A deterministic run transport.
 *
 * `send` is the queue controller's dispatch dependency — the ONE substituted
 * component. It publishes the canonical `run-started` (so the REAL
 * continuation_started join runs) and then reports the turn's own completion
 * through the production `onAgentTurnDone` capture, exactly as
 * `LocalRuntimeHost` does at the end of `runTurn`.
 */
function makeTransport(sessionId: string, options: { rejectDispatchAttempts?: number } = {}) {
	// `LocalRuntimeHost.subscribeRuntimeEvents` fans out as
	// `(sessionId, event)` (local-runtime-host.ts:1971-1992). The listener
	// contract is TWO arguments; publishing one argument makes the production
	// `subscribeCanonicalRuntimeEventsToShadow` callback read the sessionId as
	// the event.
	type Listener = (evtSessionId: string, event: { type: string; snapshot?: { runId?: string } }) => void
	const listeners = new Set<Listener>()
	// ACT-CLINEMM-BJCC-08 (Q1): every SCHEDULING ATTEMPT is recorded before a
	// run can exist. `dispatches` keeps its incumbent meaning — the attempts
	// that were ADMITTED and reached a run.
	const attempts: string[] = []
	const dispatches: string[] = []
	const turns: Array<{ runId: string; jobId?: string }> = []
	let runCounter = 0
	let rejectionsRemaining = options.rejectDispatchAttempts ?? 0

	const publish = (event: { type: string; snapshot?: { runId?: string } }) => {
		for (const listener of listeners) listener(sessionId, event)
	}

	const capture = createProductionPendingPromptCapture()

	const send = vi.fn(async (input: { sessionId: string; prompt: string; jobId?: string }) => {
		attempts.push(input.prompt)
		if (rejectionsRemaining > 0) {
			// The dispatch is REFUSED before the runtime creates any run: no
			// canonical `run-started` and no `agent_turn_done` is ever
			// published for this attempt.
			rejectionsRemaining -= 1
			throw new Error("dispatch rejected before run-started")
		}
		dispatches.push(input.prompt)
		runCounter += 1
		const runId = `run-bjcc08-${runCounter}`
		publish({ type: "run-started", snapshot: { runId } })
		turns.push({ runId, ...(input.jobId !== undefined ? { jobId: input.jobId } : {}) })
		// The turn ends: the production capture routes `agent_turn_done` into
		// the completion authority, which is what consumes the running prompt.
		capture.onAgentTurnDone?.({
			sessionId,
			finishReason: "completed",
			delivery: undefined,
			...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
		})
		return { ok: true }
	})

	return {
		capture,
		send,
		attempts,
		dispatches,
		turns,
		subscribeRuntimeEvents: (listener: Listener) => {
			listeners.add(listener)
			return () => listeners.delete(listener)
		},
	}
}

interface Harness {
	controller: PendingPromptsController
	transport: ReturnType<typeof makeTransport>
	startRunAdmission: () => void
	stopRunAdmission: () => void
	events: () => Observed[]
	queued: () => string[]
	decide: () => ReturnType<typeof getElmAuthorityCompletionDecision>
}

async function makeHarness(sessionId: string, options: { rejectDispatchAttempts?: number } = {}): Promise<Harness> {
	const transport = makeTransport(sessionId, options)
	let admission = false
	const session: Record<string, unknown> = {
		sessionId,
		pendingPrompts: [],
		aborting: false,
		drainingPendingPrompts: false,
		replayingQueuedPrompt: false,
		status: "ready",
		agent: {
			canStartRun: () => admission,
			notifyPendingUserMessage: () => {},
		},
	}

	const controller = new PendingPromptsController({
		getSession: (id: string) => (id === sessionId ? (session as never) : undefined),
		emit: () => {},
		send: transport.send as never,
		onEnqueue: transport.capture.onEnqueue,
		onBeforeDrain: transport.capture.onBeforeDrain,
		onBeforeDispatch: transport.capture.onBeforeDispatch,
	})

	// THE REAL PRODUCTION JOIN: canonical `run-started` -> `continuation_started`.
	subscribeCanonicalRuntimeEventsToShadow(
		{ subscribeRuntimeEvents: transport.subscribeRuntimeEvents as never },
		{
			recorder: {} as never,
			recorderCounts: () => ({}) as never,
			records: () => [],
			observeCanonicalRuntimeEvent: () => {},
			resetForNewTask: () => {},
			dispose: () => {},
			fenceCanonicalRunForContinuation: () => {},
			coordinator: {} as never,
		},
		sessionId,
	)

	// The originating turn exists (it is what launched the managed jobs).
	await enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId: TASK_ID })
	await enqueueElmAuthorityRecord({
		stage: "run_turn_started",
		sessionId,
		runId: "run-bjcc08-origin",
		origin: "explicit_user",
	})
	await enqueueElmAuthorityRecord({ stage: "agent_turn_done", sessionId, runId: "run-bjcc08-origin" })
	await flushElmAuthorityForSession(sessionId)

	return {
		controller,
		transport,
		startRunAdmission: () => {
			admission = true
		},
		stopRunAdmission: () => {
			admission = false
		},
		events: () =>
			getContinuationCardinalityAuthorityCaptureRecords()
				.filter((r) => r.sessionId === sessionId)
				.map((r) => ({
					stage: r.stage,
					...(r.promptId !== undefined ? { promptId: r.promptId } : {}),
					...(r.jobId !== undefined ? { jobId: r.jobId } : {}),
					...(r.runId !== undefined ? { runId: r.runId } : {}),
				})),
		queued: () => controller.list(sessionId).map((p: { id: string }) => p.id),
		decide: () => getElmAuthorityCompletionDecision(sessionId),
	}
}

function holdReasons(decision: ReturnType<typeof getElmAuthorityCompletionDecision>): readonly string[] {
	return decision.kind === "hold" ? (decision.holdReasons ?? []) : []
}

/** Exact queue / observation identities at each transition. */
function report(arm: string, h: Harness, extra: Record<string, unknown>): void {
	process.stdout.write(
		`[BJCC-08] ${arm} ${JSON.stringify({
			dispatches: h.transport.dispatches.length,
			turns: h.transport.turns,
			queued: h.queued(),
			decision: h.decide(),
			holdReasons: holdReasons(h.decide()),
			stages: h.events().map((e) => `${e.stage}${e.promptId ? `:${e.promptId}` : ""}${e.runId ? `@${e.runId}` : ""}`),
			...extra,
		})}\n`,
	)
}

async function waitForMicrotasks(count = 8): Promise<void> {
	for (let i = 0; i < count; i++) await new Promise((r) => setImmediate(r))
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
	setContinuationCardinalityAuthorityCaptureEnabled(true)
	clearContinuationCardinalityAuthorityCapture()
})

afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	setContinuationCardinalityAuthorityCaptureEnabled(false)
	clearContinuationCardinalityAuthorityCapture()
	resetElmAuthorityForTests()
})

describe("ACT-CLINEMM-BJCC-08 — pending-prompt finalization liveness", () => {
	it.runIf(kernelAvailable)("A: one required terminal wake finalizes with no pending_prompt hold", async () => {
		const sid = "sess-bjcc08-arm-a"
		const h = await makeHarness(sid)
		h.controller.enqueue(sid, {
			prompt: wakePrompt("cmd_bjcc08_verify_1"),
			delivery: "queue",
			jobId: "cmd_bjcc08_verify_1",
		})
		await waitForMicrotasks()

		h.startRunAdmission()
		await h.controller.drain(sid)
		await waitForMicrotasks()
		await flushElmAuthorityForSession(sid)

		expect(h.transport.dispatches).toHaveLength(1)
		expect(h.queued()).toEqual([])
		expect(holdReasons(h.decide())).not.toContain("pending_prompt")
	})

	it.runIf(kernelAvailable)(
		"B: two compatible terminal wakes delivered together must not strand a pending_prompt hold",
		async () => {
			const sid = "sess-bjcc08-arm-b"
			const h = await makeHarness(sid)
			h.controller.enqueue(sid, {
				prompt: wakePrompt("cmd_bjcc08_verify_1"),
				delivery: "queue",
				jobId: "cmd_bjcc08_verify_1",
			})
			h.controller.enqueue(sid, {
				prompt: wakePrompt("cmd_bjcc08_verify_2"),
				delivery: "queue",
				jobId: "cmd_bjcc08_verify_2",
			})
			await waitForMicrotasks()

			// TWO wakes, TWO enqueue observations, TWO queue entries.
			expect(h.queued()).toHaveLength(2)
			expect(h.events().filter((e) => e.stage === "pending_prompt_enqueued")).toHaveLength(2)

			// THE SCHEDULER ADMITS THE PENDING WORK (the real coalescing drain).
			h.startRunAdmission()
			await h.controller.drain(sid)
			await waitForMicrotasks()
			await flushElmAuthorityForSession(sid)

			// EXACTLY ONE successor provider request, and an EMPTY host queue.
			expect(h.transport.dispatches).toHaveLength(1)
			expect(h.queued()).toEqual([])

			// THE RUN RETIRED: no active run and no required observation left.
			const reasons = holdReasons(h.decide())
			expect(reasons).not.toContain("active_run")
			expect(reasons).not.toContain("unconsumed_terminal_observation")

			// THE ORACLE: nothing legitimate is pending, so completion must be
			// AUTHORIZED. A `pending_prompt` hold here is the incident's defect.
			expect(h.decide().kind).toBe("authorize")
		},
	)

	it.runIf(kernelAvailable)("C: an already-delivered coalesced batch produces no redundant dispatch", async () => {
		const sid = "sess-bjcc08-arm-c"
		const h = await makeHarness(sid)
		for (const jobId of ["cmd_bjcc08_verify_1", "cmd_bjcc08_verify_2"]) {
			h.controller.enqueue(sid, { prompt: wakePrompt(jobId), delivery: "queue", jobId })
		}
		await waitForMicrotasks()

		h.startRunAdmission()
		await h.controller.drain(sid)
		await waitForMicrotasks()
		await h.controller.drain(sid)
		await waitForMicrotasks()

		expect(h.transport.dispatches).toHaveLength(1)
		expect(h.queued()).toEqual([])
	})

	it.runIf(kernelAvailable)("D: a genuine operator prompt still pending preserves the completion hold", async () => {
		const sid = "sess-bjcc08-arm-d"
		const h = await makeHarness(sid)
		for (const jobId of ["cmd_bjcc08_verify_1", "cmd_bjcc08_verify_2"]) {
			h.controller.enqueue(sid, { prompt: wakePrompt(jobId), delivery: "queue", jobId })
		}
		await waitForMicrotasks()

		h.startRunAdmission()
		await h.controller.drain(sid)
		await waitForMicrotasks()

		// The operator's own follow-up arrives while NO run may be admitted
		// (the queue's own `canStartRun` gate), so it stays legitimately
		// pending and must keep withholding completion.
		h.stopRunAdmission()
		h.controller.enqueue(sid, { prompt: "please also fix the lint error", delivery: "queue" })
		await waitForMicrotasks()
		await flushElmAuthorityForSession(sid)

		report("D", h, { operatorPromptConserved: h.queued().length === 1 })

		// The operator prompt is CONSERVED verbatim in the queue.
		expect(h.queued()).toHaveLength(1)
		// ... and it legitimately withholds completion.
		expect(holdReasons(h.decide())).toContain("pending_prompt")
	})

	it.runIf(kernelAvailable)(
		"E: after actual run retirement, autonomous re-evaluation reaches an authorized completion",
		async () => {
			const sid = "sess-bjcc08-arm-e"
			const h = await makeHarness(sid)
			h.controller.enqueue(sid, {
				prompt: wakePrompt("cmd_bjcc08_verify_1"),
				delivery: "queue",
				jobId: "cmd_bjcc08_verify_1",
			})
			await waitForMicrotasks()

			h.startRunAdmission()
			await h.controller.drain(sid)
			await waitForMicrotasks()

			// The run retired (the transport reported agent_turn_done).
			h.stopRunAdmission()
			// Every authorised re-evaluation trigger re-reads the same authority.
			for (let i = 0; i < 3; i++) {
				await flushElmAuthorityForSession(sid)
				expect(h.decide().kind).toBe("authorize")
			}
		},
	)

	it.runIf(kernelAvailable)(
		"F: a rejected scheduling attempt re-admits its requeued batch and the retry correlates exactly that batch",
		async () => {
			const sid = "sess-bjcc08-arm-f"
			const h = await makeHarness(sid, { rejectDispatchAttempts: 1 })
			h.controller.enqueue(sid, { prompt: wakePrompt("cmd_bjcc08_f_1"), delivery: "queue", jobId: "cmd_bjcc08_f_1" })
			h.controller.enqueue(sid, { prompt: wakePrompt("cmd_bjcc08_f_2"), delivery: "queue", jobId: "cmd_bjcc08_f_2" })
			await waitForMicrotasks()
			const batchIds = h.queued()
			expect(batchIds).toHaveLength(2)

			// ATTEMPT 1 — refused BEFORE the runtime ever created a run.
			h.startRunAdmission()
			await h.controller.drain(sid)
			await waitForMicrotasks()

			expect(h.transport.attempts).toHaveLength(1)
			expect(h.transport.turns).toHaveLength(0)
			// Nothing may be correlated with a run that never started, and the
			// dispatch produced exactly ONE C6 observation.
			expect(h.events().filter((e) => e.stage === "continuation_started")).toHaveLength(0)
			expect(h.events().filter((e) => e.stage === "continuation_scheduled")).toHaveLength(1)

			// The legitimate requeued entry survives intact, payload and all.
			expect(h.queued()).toEqual([batchIds[0]])
			const requeued = h.controller.list(sid)[0]
			expect(requeued?.prompt).toContain("cmd_bjcc08_f_1")
			expect(requeued?.prompt).toContain("cmd_bjcc08_f_2")

			// ATTEMPT 2 — a DISTINCT scheduling attempt for the SAME session.
			// The requeued batch is genuinely admitted by the run that starts.
			await h.controller.drain(sid)
			await waitForMicrotasks()
			await flushElmAuthorityForSession(sid)

			expect(h.transport.attempts).toHaveLength(2)
			expect(h.transport.turns).toHaveLength(1)
			expect(h.events().filter((e) => e.stage === "continuation_scheduled")).toHaveLength(2)

			const runId = h.transport.turns[0]?.runId
			const correlated = h
				.events()
				.filter((e) => e.stage === "continuation_started" && e.runId === runId)
				.map((e) => e.promptId)
			expect([...correlated].sort()).toEqual([...batchIds].sort())
			expect(h.queued()).toEqual([])
		},
	)

	it.runIf(kernelAvailable)(
		"G: identities retired by a rejected attempt are NOT correlated with a later run that never admitted them",
		async () => {
			const sid = "sess-bjcc08-arm-g"
			const h = await makeHarness(sid, { rejectDispatchAttempts: 1 })
			h.controller.enqueue(sid, { prompt: wakePrompt("cmd_bjcc08_g_1"), delivery: "queue", jobId: "cmd_bjcc08_g_1" })
			h.controller.enqueue(sid, { prompt: wakePrompt("cmd_bjcc08_g_2"), delivery: "queue", jobId: "cmd_bjcc08_g_2" })
			await waitForMicrotasks()
			const retiredByRejectedAttempt = h.queued()
			expect(retiredByRejectedAttempt).toHaveLength(2)

			// ATTEMPT 1 — rejected before run-started.
			h.startRunAdmission()
			await h.controller.drain(sid)
			await waitForMicrotasks()
			expect(h.transport.turns).toHaveLength(0)

			// A legitimate host-queue mutation retires the requeued batch
			// WITHOUT any run: it is neither admitted nor started.
			h.stopRunAdmission()
			const requeuedId = h.queued()[0]
			expect(requeuedId).toBeDefined()
			expect(h.controller.delete({ sessionId: sid, promptId: requeuedId as string }).removed).toBe(true)
			expect(h.queued()).toEqual([])
			await waitForMicrotasks()

			// ATTEMPT 2 — a DISTINCT scheduling attempt for the SAME session
			// that admits ONLY the new wake.
			h.controller.enqueue(sid, { prompt: wakePrompt("cmd_bjcc08_g_3"), delivery: "queue", jobId: "cmd_bjcc08_g_3" })
			const admittedId = h.queued()[0]
			expect(admittedId).toBeDefined()
			await waitForMicrotasks()
			h.startRunAdmission()
			await h.controller.drain(sid)
			await waitForMicrotasks()
			await flushElmAuthorityForSession(sid)

			expect(h.transport.turns).toHaveLength(1)
			const runId = h.transport.turns[0]?.runId
			const correlated = h
				.events()
				.filter((e) => e.stage === "continuation_started" && e.runId === runId)
				.map((e) => e.promptId)

			report("G", h, { correlated, retiredByRejectedAttempt, admittedId })

			// ONLY the identity genuinely admitted into THIS run.
			expect(correlated).toEqual([admittedId])
			for (const staleId of retiredByRejectedAttempt) {
				expect(correlated).not.toContain(staleId)
			}
		},
	)
})
