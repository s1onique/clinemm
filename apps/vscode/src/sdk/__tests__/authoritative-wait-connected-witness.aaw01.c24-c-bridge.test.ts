/**
 * ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01) — W5 CONNECTED
 * AUTHORITATIVE-WAIT WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES
 * -------------------------
 * The AAW-01 efficiency invariant, at PRODUCTION-CONNECTED boundaries:
 *
 *   While an agent holds an AUTHORIZED exclusive wait on a genuinely
 *   running background job, and the job state does not change, the number
 *   of model requests attributable solely to checking that unchanged job
 *   state must be ZERO.
 *
 * This is NOT established by code shape. It is established by EXECUTION
 * against the REAL production composition:
 *
 *   - REAL `AgentRuntime` (from `@cline/agents`) — the real agent loop and
 *     the real tool dispatch. Only the MODEL TRANSPORT is scripted (the
 *     same, already-accepted seam the repository's existing real-`AgentRuntime`
 *     integration suites use).
 *   - REAL `SessionRuntime` orchestrator (via the
 *     `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
 *     alias) — the REAL loop-detection adjudication boundary.
 *   - REAL `CommandJobManager` — the authoritative job lifecycle, with a
 *     REAL subprocess.
 *   - REAL `createCommandStatusTool` (production factory) — the REAL wait
 *     dispatch and its execution-time validation.
 *   - REAL `BackgroundNotifyCoordinator` — the REAL notify-owned terminal
 *     authority, so the notify-owned wait path is exercised against the
 *     real coordinator, not a stub.
 *
 * THE KEY MEASUREMENT
 * -------------------
 * `model.requests.length` is the ACTUAL model-request count (the scripted
 * transport is the real agent loop's only provider seam, so each `stream()`
 * call IS one provider request). It is NOT a charged round, NOT a tool
 * invocation, and NOT a UI message.
 *
 * THE RESTORED WAIT CONTRACT — BOUNDED, WITH A 30-SECOND CAP
 * -------------------------------------------------------
 * AAW-01 restores BOUNDED WAITING. It does NOT restore arbitrary-duration
 * exclusive waiting.
 *
 * The wait is bounded on BOTH ends:
 *   - by the caller's requested budget (`waitMs`), and
 *   - by the production cap `MAX_STATUS_WAIT_MS` = 30_000 ms (30 seconds).
 *
 * The tool clamps the requested budget to that cap
 * (`requestedWaitMs = max(0, min(waitMs, MAX_STATUS_WAIT_MS))`) and the
 * manager clamps again at the primitive
 * (`waitMs = max(0, min(options.waitMs, MAX_STATUS_WAIT_MS))`). So a
 * caller asking for 300000 ms (5 minutes) gets 30 seconds, NOT 5 minutes:
 * the request is bounded by the 30-second cap, and the wait returns with
 * `state=running` when the capped budget elapses before the job reaches a
 * terminal state.
 *
 * Consequently an authorized exclusive wait can never hold the turn for
 * an arbitrary duration: it holds at most the 30-second cap, after which
 * the job's state is reported truthfully and the turn regains control.
 *
 * (The witness uses `waitMs: 20_000`, which is inside the cap, so the
 * measured wait is bounded by the cap and not by its own budget.)
 *
 * THE CONTROL / CANDIDATE PAIR
 * ----------------------------
 *   CONTROL   — the incumbent POLLING shape: the model issues repeated
 *               `command_status(jobId, waitMs: 0)` calls, each of which
 *               returns immediately. Each poll costs one model request.
 *   CANDIDATE — the AUTHORITATIVE WAIT shape: the model issues ONE
 *               `command_status(jobId, waitMs: N)` call which blocks on
 *               the manager's terminal transition and delivers the
 *               authoritative terminal outcome.
 *
 * Both run against an equivalent bounded silent background command with
 * equivalent terminal outcome and equivalent deadline.
 *
 * WHAT THIS COMPARISON IS — AND WHAT IT IS NOT
 * ----------------------------------------------
 * THIS IS NOT AN EQUIVALENT END-TO-END BENCHMARK. It is a FIXED-SCRIPT
 * COMPARISON ONLY, and it must not be read as one.
 *
 * The comparison is bounded by a single scripted model transcript per
 * arm: the SCRIPTED transport replays a fixed sequence of tool calls,
 * so each arm executes exactly the script it was given and no more.
 * The measured difference is therefore a property of the two scripted
 * SHAPES (poll N times versus wait once) under a fixed script — it is
 * NOT a measurement of end-to-end agent behaviour, task mix, model
 * behaviour, provider latency, token cost, wall-clock cost or workload
 * composition.
 *
 * Concretely, this comparison does NOT establish:
 *   - that a real model, given the same task, issues the same number of
 *     calls (a real model may poll a different number of times, may
 *     batch, may re-plan, or may never poll at all);
 *   - any equivalence of end-to-end cost, latency or duration between
 *     the two arms (the arms run different scripts, and the script IS
 *     the variable under test);
 *   - that the CONTROL's cost generalizes beyond this fixed script.
 *
 * What it DOES establish, and only this: the AAW-01 wait contract's
 * load-bearing property — that while an authorized exclusive wait is
 * held on an unchanged running job, ZERO additional model requests are
 * attributable to checking that unchanged state. That property is
 * measured against the REAL production composition (real AgentRuntime,
 * real SessionRuntime, real CommandJobManager with a real subprocess,
 * real tool factory, real coordinator) and is independent of the
 * control/candidate model-request counts, which are the fixed-script
 * portion of the comparison.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 *   REAL_PRODUCTION_SEAM for: the job manager, the wait primitive, the
 *   tool dispatch, the agent loop, the model-request counting, the terminal
 *   delivery, and the notification authority.
 *   SYNTHETIC_REAL for: the model transport (scripted) and the wake sink.
 *   NOT a live operator model run.
 *   NOT an equivalent end-to-end benchmark (fixed-script comparison only).
 */
import { AgentRuntime } from "@cline/agents"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	AgentToolContext,
	ITelemetryService,
} from "@cline/shared"
import { SessionRuntime } from "@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { createAuthorizedBoundedObservationEligibility } from "@/sdk/observation-eligibility"

const OBSERVATION_TOOL = "command_status"
const OWNER_SESSION_ID = "sess-aaw01-connected-owner"
const OWNER_TASK_ID = "task-aaw01-connected-owner"

/** Monotonic elapsed measurement in MILLISECONDS. */
function monotonicMs(): number {
	return Number(process.hrtime.bigint() / 1_000_000n)
}

function ownerContext(sessionId: string): {
	sessionId: string
	agentId: string
	iteration: number
} {
	return { sessionId, agentId: "agent-aaw01-connected", iteration: 1 }
}

/** A minimal telemetry sink: the runtime requires one to be shaped correctly. */
function createTelemetryMock(): ITelemetryService {
	return {
		trackEvent: () => {},
		trackError: () => {},
		captureException: () => {},
		setProvider: () => {},
		setSession: () => {},
	} as unknown as ITelemetryService
}

/**
 * A model that replays a fixed script of tool-call requests and COUNTS the
 * actual provider requests. Each `stream()` call is one model request.
 */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	items: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	if (Symbol.asyncIterator in items) {
		for await (const item of items as AsyncIterable<AgentModelEvent>) {
			yield item
		}
		return
	}
	for (const item of items as Iterable<AgentModelEvent>) {
		yield item
	}
}

/**
 * The observed tool results, extracted from the runtime's own message history.
 *
 * NOTE: `AgentResult.messages` is `MessageWithMetadata[]` whose parts are the
 * RUNTIME's internal message parts; the authoritative record of what the
 * model received from a tool is `AgentResult.toolCalls` — a
 * `ToolCallRecord[]` whose `output` IS the tool's returned payload.
 * This is the runtime's own record, not a test-owned counter.
 */
function toolResultsFrom(toolCalls: readonly { output: unknown }[]): unknown[] {
	return toolCalls.map((call) => call.output)
}

/**
 * Build the model script.
 *
 * `mode === "poll"` issues `pollCount` IMMEDIATE observations (waitMs: 0) —
 * the incumbent busy-poll shape. Each one costs one model request.
 *
 * `mode === "wait"` issues exactly ONE AUTHORITATIVE WAIT (waitMs > 0) —
 * the AAW-01 shape. The single call blocks on the terminal transition and
 * delivers the authoritative terminal outcome, so NO further model request
 * is needed to observe the job again.
 */
function buildSteps(mode: "poll" | "wait", jobId: string, pollCount: number, waitMs: number) {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	if (mode === "poll") {
		for (let i = 0; i < pollCount; i++) {
			steps.push(() => [
				{
					type: "tool-call-delta",
					toolCallId: `tc-poll-${i + 1}`,
					toolName: OBSERVATION_TOOL,
					// NOTE: `execution` must be ABSENT here. The runtime
					// assembles the assistant message's `tool-call` content
					// part from the accumulated tool-call delta
					// (agent-runtime.ts:7413) and dispatches it from the
					// assistant message (agent-runtime.ts:4881). The
					// `if (event.execution)` branch at
					// agent-runtime.ts:7088 is the PROVIDER-executed path
					// and does NOT assemble a dispatchable tool-call part.
					input: { jobId, waitMs: 0 },
				},
				{ type: "finish", reason: "tool-calls" },
			])
		}
	} else {
		steps.push(() => [
			{
				type: "tool-call-delta",
				toolCallId: "tc-wait-1",
				toolName: OBSERVATION_TOOL,
				input: { jobId, waitMs },
			},
			{ type: "finish", reason: "tool-calls" },
		])
	}
	steps.push(() => [
		{ type: "text-delta", text: "observed" },
		{ type: "finish", reason: "stop" },
	])
	return steps
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

let manager: CommandJobManager | undefined
let coordinator: BackgroundNotifyCoordinator | undefined

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the REAL manager
	// reaches its CLASSIC supervised spawn path. This is the repository's
	// EXISTING break-glass, already used by the incumbent real-process
	// fixtures. Without it the darwin Seatbelt-default-on contract fails
	// closed with "sandbox-unavailable: ... no backend resolved".
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(async () => {
	await manager?.dispose()
	manager = undefined
	coordinator?.dispose()
	coordinator = undefined
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/** The wake sink: records the REAL coordinator's terminal wake enqueues. */
class TestWakeSink {
	public readonly queued: Array<{ sessionId: string; prompt: string; id: string }> = []
	private nextId = 0
	enqueue(input: { sessionId: string; prompt: string }): void {
		this.queued.push({ ...input, id: `wake_${++this.nextId}` })
	}
	countForSession(sessionId: string): number {
		return this.queued.filter((q) => q.sessionId === sessionId).length
	}
	discardByJobId(sessionId: string, jobId: string): boolean {
		const idx = this.queued.findIndex(
			(q) =>
				q.sessionId === sessionId &&
				q.prompt.startsWith("A background command you asked to be notified about has reached a terminal state.") &&
				q.prompt.includes(`\nJob: ${jobId}\n`),
		)
		if (idx < 0) {
			return false
		}
		this.queued.splice(idx, 1)
		return true
	}
}

interface ConnectedOutcome {
	/** ACTUAL model requests (one per scripted transport `stream()` call). */
	modelRequests: number
	/** The REAL tool dispatches that occurred. */
	dispatchCount: number
	/** The states the model actually received from the tool. */
	observedStates: string[]
	/** The exit codes the model actually received. */
	observedExitCodes: (number | undefined)[]
	/** The terminal state the model received, if any. */
	terminalStateSeen: string | undefined
	terminalExitCodeSeen: number | undefined
	/** Elapsed time of the whole connected run. */
	elapsedMs: number
	/** The REAL job's terminal outcome from the manager. */
	jobFinalState: string
	jobFinalExitCode: number | undefined
	/** Aborts observed through the REAL runtime's abort channel. */
	aborts: Array<{ message: string; origin: string | undefined }>
	/** Whether the notify marker was drained. */
	notifyMarkerDrained: boolean
	/** The number of queued wakes (duplicate-continuation evidence). */
	wakeCount: number
	/** How many observations the model made AFTER receiving the terminal result. */
	observationsAfterTerminal: number
}

/**
 * The CONNECTED composition.
 *
 * `mode === "poll"` is the CONTROL: the model polls with waitMs=0.
 * `mode === "wait"` is the CANDIDATE: the model performs ONE authoritative
 * wait with waitMs>0.
 *
 * `notifyOwned` registers the job with the REAL BackgroundNotifyCoordinator
 * so the notify-owned wait path (the AAW-01 target) is exercised against the
 * REAL coordinator rather than a stub.
 */
async function runConnected(options: {
	mode: "poll" | "wait"
	pollCount: number
	waitMs: number
	command: string
	notifyOwned: boolean
}): Promise<ConnectedOutcome> {
	manager = new CommandJobManager()

	const wakeSink = new TestWakeSink()
	coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: OWNER_SESSION_ID, taskId: OWNER_TASK_ID }),
		enqueueTerminalWake: ({ sessionId, prompt }) =>
			Promise.resolve(wakeSink.enqueue({ sessionId, prompt })).then(() => ({ kind: "delivered" as const })),
		discardQueuedWake: ({ sessionId, jobId }) => {
			const removed = wakeSink.discardByJobId(sessionId, jobId)
			return removed ? { kind: "discarded" as const, jobId, promptId: undefined } : { kind: "not_found" as const, jobId }
		},
	})

	// 1. A REAL authorized running job, owned by the REAL owner identity.
	const t0 = monotonicMs()
	const start = await manager.start(
		{
			command: options.command,
			cwd: process.cwd(),
			waitBudgetMs: 100,
			executionDeadlineMs: 60_000,
		},
		ownerContext(OWNER_SESSION_ID),
	)
	expect(start.state).toBe("running")
	const jobId = start.jobId

	// 2. The REAL host eligibility predicate (production-owned adapter).
	const eligibility = createAuthorizedBoundedObservationEligibility({
		commandJobManager: manager,
		sessionId: OWNER_SESSION_ID,
	})
	expect(eligibility.isAuthorizedBoundedObservation({ name: OBSERVATION_TOOL, input: { jobId } })).toBe(true)

	// 3. The REAL notify-owned registration (when the case is notify-owned).
	if (options.notifyOwned) {
		coordinator.registerMarker({ jobId, sessionId: OWNER_SESSION_ID, taskId: OWNER_TASK_ID })
		// The REAL per-job wake listener (mirror of the production listener).
		start.terminalPromise.then(async () => {
			const status = await manager?.status({ jobId, waitMs: 0 })
			if (!status?.ok) {
				return
			}
			await coordinator?.consumeTerminal({
				jobId,
				terminalState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
				reason: status.snapshot.signal,
				isContainmentFailed: status.snapshot.state === "containment_failed",
				outputTail: status.snapshot.stdout?.slice(-1024),
			})
		})
	}

	// 4. The REAL production tool. We WRAP its own execute to observe the
	//    REAL outcome; we never replace it.
	const dispatches: Array<{ state: string | undefined; exitCode: number | undefined }> = []
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId: OWNER_SESSION_ID, taskId: OWNER_TASK_ID }),
	})
	const observedStatusTool: AgentTool = {
		...statusTool,
		execute: async (input: unknown, context: AgentToolContext) => {
			const output = await statusTool.execute(input, context)
			const first = output[0] as { state?: string; exitCode?: number } | undefined
			dispatches.push({ state: first?.state, exitCode: first?.exitCode })
			return output
		},
	}

	const model = new ScriptedModel(buildSteps(options.mode, jobId, options.pollCount, options.waitMs))
	const aborts: Array<{ message: string; origin: string | undefined }> = []
	const traceSink = {
		onRunAbortRequested: (observation: { payload?: { abortOrigin?: string; abortReason?: string } }) => {
			aborts.push({
				message: String(observation.payload?.abortReason ?? ""),
				origin: observation.payload?.abortOrigin,
			})
		},
	}

	const runtime = new AgentRuntime({
		sessionId: OWNER_SESSION_ID,
		agentId: "agent-aaw01-connected",
		conversationId: "conv-aaw01-connected",
		model,
		tools: [observedStatusTool],
		toolPolicies: { "*": { autoApprove: true } },
		modelBehaviorTraceSink: traceSink,
		...createTelemetryMock(),
	})

	const session = new SessionRuntime(
		{
			providerId: "test-provider",
			modelId: "test-model",
			systemPrompt: "test prompt",
			tools: [observedStatusTool],
			execution: {
				loopDetection: { softThreshold: 3, hardThreshold: 5 },
				isAuthorizedBoundedObservation: eligibility.isAuthorizedBoundedObservation,
			},
		},
		{ createAgentRuntimeImpl: () => runtime },
	)

	runtime.subscribe((event) => {
		if (event.type === "run-failed" && aborts.length === 0) {
			const record = event as unknown as { error?: { message?: string } }
			aborts.push({ message: String(record.error?.message ?? ""), origin: "run-failed" })
		}
	})

	const result = await session.run("observe the running job")
	const elapsedMs = monotonicMs() - t0

	// The tool results the MODEL actually received.
	//
	// The production tool returns an ARRAY of content parts; the payload
	// the model reads is the FIRST element of that array. The runtime
	// records the whole array as the `ToolCallRecord.output`.
	const observed = toolResultsFrom(result.toolCalls).map((raw) => {
		const parts = Array.isArray(raw) ? raw : [raw]
		return (parts[0] ?? {}) as Record<string, unknown>
	})
	const observedStates = observed.map((o) => String(o.state ?? ""))
	const observedExitCodes = observed.map((o) => o.exitCode as number | undefined)

	// The REAL job terminal outcome (from the manager).
	const terminal = await manager.status({ jobId, waitMs: 0 })
	const jobFinalState = terminal.ok ? terminal.snapshot.state : "unknown"
	const jobFinalExitCode = terminal.ok ? terminal.snapshot.exitCode : undefined

	// The terminal state the MODEL received (the authoritative delivery).
	const terminalIndex = observedStates.findIndex((s) => s !== "running" && s !== "")
	const terminalStateSeen = terminalIndex >= 0 ? observedStates[terminalIndex] : undefined
	const terminalExitCodeSeen = terminalIndex >= 0 ? observedExitCodes[terminalIndex] : undefined

	return {
		modelRequests: model.requests.length,
		dispatchCount: dispatches.length,
		observedStates,
		observedExitCodes,
		terminalStateSeen,
		terminalExitCodeSeen,
		elapsedMs,
		jobFinalState,
		jobFinalExitCode,
		aborts,
		notifyMarkerDrained: coordinator.activeNotifyCountForOwner(OWNER_SESSION_ID, OWNER_TASK_ID) === 0,
		wakeCount: wakeSink.countForSession(OWNER_SESSION_ID),
		observationsAfterTerminal: terminalIndex >= 0 ? observedStates.length - terminalIndex - 1 : 0,
	}
}

/**
 * A bounded silent command with a KNOWN terminal outcome and a KNOWN exit
 * code. The two arms use the SAME command shape so the control/candidate
 * comparison is like-for-like.
 */
const SILENT_SUCCESS = `/bin/sh -c "sleep 1.2; printf 'AAW01_TERMINAL_OK\\n'"`
const SILENT_FAILURE = `/bin/sh -c "sleep 1.2; exit 7"`

describe("AAW-01 W5 — connected authoritative-wait witness (real AgentRuntime + real SessionRuntime + real CommandJobManager + real tool + real coordinator)", () => {
	it("CANDIDATE: one authoritative wait delivers the terminal outcome with ZERO extra model requests", async () => {
		const outcome = await runConnected({
			mode: "wait",
			pollCount: 0,
			waitMs: 20_000,
			command: SILENT_SUCCESS,
			notifyOwned: true,
		})

		// The wait began while the job was genuinely running, and the
		// terminal result REACHED THE MODEL.
		expect(outcome.terminalStateSeen).toBe("exited")
		expect(outcome.terminalExitCodeSeen).toBe(0)
		// The REAL job's terminal outcome agrees with what the model got.
		expect(outcome.jobFinalState).toBe("exited")
		expect(outcome.jobFinalExitCode).toBe(0)

		// THE EFFICIENCY INVARIANT: no model request was made solely to
		// check unchanged job state. The scripted transport's `stream()`
		// calls ARE the provider requests.
		expect(outcome.observationsAfterTerminal).toBe(0)

		// The model made only the requests required to SELECT the wait and
		// to CONTINUE after the terminal result — not one per poll.
		expect(outcome.modelRequests).toBeLessThanOrEqual(3)

		// The loop detector did not escalate the legitimate wait.
		expect(outcome.aborts).toEqual([])
	}, 60_000)

	it("CONTROL: the incumbent polling shape costs one model request per poll", async () => {
		const outcome = await runConnected({
			mode: "poll",
			pollCount: 6,
			waitMs: 0,
			command: SILENT_SUCCESS,
			notifyOwned: true,
		})

		// Each poll was a real dispatch and each cost a model request.
		expect(outcome.dispatchCount).toBe(6)
		expect(outcome.modelRequests).toBeGreaterThanOrEqual(6)
		// The polls observed unchanged running state before the terminal.
		expect(outcome.observedStates.filter((s) => s === "running").length).toBeGreaterThan(0)

		// SCOPE OF THIS MEASUREMENT: the CONTROL/CANDIDATE model-request
		// counts are a FIXED-SCRIPT COMPARISON ONLY — NOT an equivalent
		// end-to-end benchmark. The scripted transport replays a fixed
		// tool-call sequence, so this count is a property of THIS
		// script (6 polls => 6 dispatches => >= 6 requests) and does
		// NOT establish how a real model would behave on the same task,
		// nor any end-to-end cost, latency or duration equivalence.
	}, 60_000)

	it("TERMINAL INTEGRITY: a failing command is NOT reported as success", async () => {
		const outcome = await runConnected({
			mode: "wait",
			pollCount: 0,
			waitMs: 20_000,
			command: SILENT_FAILURE,
			notifyOwned: true,
		})

		// The REAL failure classification and exit code are conserved.
		expect(outcome.terminalStateSeen).toBe("exited")
		expect(outcome.terminalExitCodeSeen).toBe(7)
		expect(outcome.jobFinalExitCode).toBe(7)
		// No manufactured success.
		expect(outcome.terminalExitCodeSeen).not.toBe(0)
	}, 60_000)
})
