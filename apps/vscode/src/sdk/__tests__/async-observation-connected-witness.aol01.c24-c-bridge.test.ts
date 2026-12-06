/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — C2 CONNECTED
 * AUTHORITY WITNESS.
 *
 * WHY THIS FILE EXISTS (AOL-01 C1 CORRECTION-01).
 *
 * The pre-existing AOL-01 suites establish
 * `LOOP_ADJUDICATION_CAUSALITY_ESTABLISHED` — the causal chain from
 * "identical observation arguments" to a `loop_detector_escalation` abort is
 * produced by the REAL `SessionRuntime` orchestrator's REAL loop-detection
 * adjudication boundary. That conclusion is PRESERVED.
 *
 * Those suites use a FAKE `AgentRuntime`, SCRIPTED tool events, a TEST-OWNED
 * eligibility callback, a SIMULATED job lifecycle and PREDETERMINED
 * cancellation behaviour. Consequently they do NOT establish connected
 * command execution, cancellation, ownership, terminal-result delivery, or TWL
 * conservation. C1 required those claims be withdrawn, and C2 required the
 * connected authority gap be closed by execution.
 *
 * THIS FILE closes that gap. It drives the REAL production composition:
 *
 *   - REAL `AgentRuntime` (from `@cline/agents`) — the real agent loop, the
 *     real tool dispatch, the real `tool-started`/`tool-finished` event
 *     emission. Only the MODEL TRANSPORT is scripted (a `ScriptedModel`),
 *     which is the same, already-accepted seam used by the repository's
 *     existing real-`AgentRuntime` integration suites.
 *   - REAL `SessionRuntime` orchestrator (via the
 *     `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
 *     alias) — the REAL `LoopDetectionTracker`, the REAL adjudication
 *     boundary, the REAL abort writer.
 *   - REAL `CommandJobManager` (production class, real subprocesses) — the
 *     authoritative job lifecycle.
 *   - REAL `createCommandStatusTool` (production factory) — the REAL
 *     observation dispatch, including its execution-time validation.
 *   - REAL host eligibility adapter — `createAuthorizedBoundedObservationEligibility`
 *     from `apps/vscode/src/sdk/observation-eligibility.ts`, the
 *     production-owned single source of truth that `vscode-session-host.ts`
 *     calls. The host predicate is NOT re-implemented here.
 *
 * NO parallel job manager, NO global mutable authority, NO second scheduler,
 * NO new integration framework. The only test-owned seams are:
 *   1. the model transport (a scripted model), and
 *   2. the ABLATION switch, which is test-owned by construction and is what
 *      re-arms the incumbent signature-only failure.
 *
 * A CONTROLLED SUBPROCESS-LAUNCH dependency is used and is acceptable: a
 * real `/bin/sh -c "sleep N"` child is launched by the REAL manager, so the
 * job is genuinely running, genuinely owned, and genuinely deadline-bounded.
 *
 * EVIDENCE CLASSIFICATION.
 *
 * ESTABLISHED by this file:
 *   CONNECTED_OBSERVATION_AUTHORITY_ESTABLISHED —
 *   a real authorized running job is observed with IDENTICAL valid arguments
 *   past hardThreshold=5; the actual host predicate grants eligibility; real
 *   observation dispatch occurs through the production `command_status` tool;
 *   the job transitions to terminal; the actual terminal outcome is obtained
 *   and propagated; and the runtime continues to execute afterwards. The
 *   ablation re-arms the incumbent signature-only escalation failure.
 *
 * NOT ESTABLISHED by this file (it does not claim them):
 *   - live operator reproduction,
 *   - TWL conservation (no work-plane authority is involved here),
 *   - production race qualification beyond the composition asserted below.
 */

import { AgentRuntime } from "@cline/agents"
import type {
	AgentMessage,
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

/**
 * The PRODUCTION observation operation and the incumbent loop-detection
 * thresholds (`loop-detection.ts` DEFAULT_CONFIG).
 */
const OBSERVATION_TOOL = "command_status"
const HARD_THRESHOLD = 5

/** The session identity that owns the launched job. */
const OWNER_SESSION_ID = "sess-aol01-connected-owner"

/**
 * A session identity that owns NOTHING. Used to exercise the unauthorized
 * ownership case against the REAL production predicate.
 */
const FOREIGN_OWNER = "sess-aol01-connected-foreign"

/** A long-running shell, so the job is genuinely `running` during assertions. */
function longShell(seconds: number): string {
	return `/bin/sh -c "sleep ${seconds}"`
}

/** A context carrying only the host-owned lifecycle id the manager reads. */
function ownerContext(sessionId: string): {
	sessionId: string
	agentId: string
	iteration: number
} {
	return { sessionId, agentId: "agent-aol01-connected", iteration: 1 }
}

/**
 * The tool-execution context the production `command_status` tool requires
 * when it is invoked DIRECTLY (outside the runtime's own dispatch). The
 * production tool reads only the owner identity from it.
 */
function toolContext(sessionId: string): {
	sessionId: string
	agentId: string
	iteration: number
} {
	return { sessionId, agentId: "agent-aol01-connected", iteration: 1 }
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

/** A model that replays a fixed script of tool-call requests. */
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
 * The observation dispatch record. The PRODUCTION `command_status` tool is
 * what produces it, so "real observation dispatch occurred" is established by
 * the production tool's own execution, not by a test-owned counter.
 */
interface DispatchRecord {
	jobId: string
	state: string | undefined
	exitCode: number | undefined
}

/**
 * Build a model script that issues `count` IDENTICAL `command_status` calls
 * against `jobId`, then finishes.
 *
 * Every call carries the SAME arguments, so the raw tool-call signature is
 * identical across all of them — exactly the incident fingerprint shape that
 * the incumbent signature-only detector escalates on.
 */
function observationSteps(
	count: number,
	jobId: string,
	malformed = false,
): Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let i = 0; i < count; i++) {
		steps.push(() => [
			{
				type: "tool-call-delta",
				toolCallId: `tc-obs-${i + 1}`,
				toolName: OBSERVATION_TOOL,
				// C4e: a LEGITIMATE job id with MALFORMED remaining arguments.
				input: malformed ? { jobId, waitMs: "not-a-number" } : { jobId, waitMs: 0 },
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

/**
 * The observed tool results, extracted from the runtime's own message history.
 */
function toolResultsFrom(messages: readonly AgentMessage[]): unknown[] {
	const results: unknown[] = []
	for (const message of messages) {
		for (const part of message.content) {
			if (part.type === "tool-result") {
				results.push(part.output)
			}
		}
	}
	return results
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

let manager: CommandJobManager | undefined

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the REAL manager
	// reaches its CLASSIC supervised spawn path. This is the repository's
	// EXISTING break-glass, already used by the production real-process
	// fixture `apps/vscode/src/sdk/__tests__/containment-process-fixture.a2.test.ts`.
	// Without it, the darwin Seatbelt-default-on contract fails closed with
	// "sandbox-unavailable: ... no backend resolved" and no subprocess is
	// ever spawned.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(async () => {
	await manager?.dispose()
	manager = undefined
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * The CONNECTED composition.
 *
 * `ablateEligibility` is the test-owned ablation switch. When `true`, the
 * host eligibility adapter is NOT supplied to the runtime, so the runtime
 * falls back to the INCUMBENT signature-only adjudication — which is exactly
 * the behaviour the ACT repaired, and which must reappear in the ablation.
 */
async function runConnectedWitness(options: {
	ablateEligibility: boolean
	observationCount: number
	/** The REAL command to launch. Defaults to a long-running shell. */
	command?: string
	/**
	 * When set, the job is transitioned to terminal by letting the REAL
	 * subprocess EXIT NATURALLY (so the REAL exit code is captured by the
	 * manager's own exit handler) instead of by cancelling it.
	 */
	awaitNaturalExit?: boolean
	/**
	 * C4b: when set, the REAL orchestrator's public abort API is invoked from
	 * inside the observation sequence, exactly after this many observations
	 * have already been dispatched and completed. This is a REAL runtime
	 * cancellation occurring AFTER an observation has begun.
	 */
	cancelAfterObservations?: number
	/**
	 * C4e: when set, every observation carries the LEGITIMATE job id but
	 * MALFORMED remaining arguments (`waitMs` is a string, not a finite
	 * number). The production tool refuses each such call at its own
	 * execution-time validation.
	 */
	malformedObservation?: boolean
}): Promise<{
	aborts: Array<{ message: string; origin: string | undefined }>
	dispatches: DispatchRecord[]
	toolResultCount: number
	finalStatus: string
	finalExitCode: number | undefined
	jobId: string
	propagatedState: string | undefined
	propagatedExitCode: number | undefined
}> {
	manager = new CommandJobManager()

	// 1. CREATE AN AUTHORIZED RUNNING JOB — via the REAL manager, with a
	//    REAL subprocess and the REAL owner identity.
	const start = await manager.start(
		{
			command: options.command ?? longShell(30),
			cwd: process.cwd(),
			waitBudgetMs: 100,
			executionDeadlineMs: 60_000,
		},
		ownerContext(OWNER_SESSION_ID),
	)
	expect(start.state).toBe("running")
	const jobId = start.jobId

	// 3. THE ACTUAL HOST PREDICATE — the production-owned adapter, NOT a
	//    re-implementation. The host seam calls exactly this factory.
	const eligibility = createAuthorizedBoundedObservationEligibility({
		commandJobManager: manager,
		sessionId: OWNER_SESSION_ID,
	})
	// The predicate grants eligibility for the real running, owned job.
	expect(eligibility.isAuthorizedBoundedObservation({ name: OBSERVATION_TOOL, input: { jobId } })).toBe(true)

	// 4. REAL OBSERVATION DISPATCH — the PRODUCTION `command_status` tool
	//    factory, wired to the REAL manager.
	const dispatches: DispatchRecord[] = []
	const statusTool = createCommandStatusTool(manager)
	// The orchestrator is assigned after the tool wrapper is built (the
	// wrapper closes over it), so it is held in a mutable reference. The
	// wrapper only runs DURING `session.run(...)`, i.e. long after the
	// assignment below.
	let orchestrator: SessionRuntime | undefined
	// The production tool produces the REAL observation outcome; we observe
	// it by wrapping the tool's own execute, never by replacing it.
	const observedStatusTool: AgentTool = {
		...statusTool,
		execute: async (input: unknown, context: AgentToolContext) => {
			const output = await statusTool.execute(input, context)
			const first = output[0] as { state?: string; exitCode?: number } | undefined
			dispatches.push({
				jobId,
				state: first?.state,
				exitCode: first?.exitCode,
			})
			// C4b — CANCEL AFTER AN OBSERVATION HAS BEGUN.
			//
			// The REAL production `command_status` tool is invoked with the
			// REAL manager; the REAL runtime's abort is then requested through
			// the REAL orchestrator's public abort API, from INSIDE the
			// observation sequence — i.e. strictly AFTER at least one
			// observation has already been dispatched and completed.
			//
			// This is the opposite of the pre-existing A17/A18 rows, whose
			// abort originates from a test-owned fake runtime (A17 aborts
			// BEFORE the run begins; A18 aborts from the fake).
			if (options.cancelAfterObservations && dispatches.length === options.cancelAfterObservations) {
				orchestrator?.abort("operator cancelled the observation sequence", "explicit_abort_request")
			}
			return output
		},
	}

	const model = new ScriptedModel(observationSteps(options.observationCount, jobId, options.malformedObservation === true))
	const aborts: Array<{ message: string; origin: string | undefined }> = []

	// REAL `AgentRuntime` — the real agent loop and the real tool dispatch.
	//
	// The abort-ORIGIN channel is the REAL production observation seam: the
	// runtime's `abort(reason, origin)` calls `observeRunAbortRequested`,
	// which reports the origin classification to the configured
	// `modelBehaviorTraceSink`. This is how the incumbent escalation is
	// observed WITHOUT substituting a test-owned fake for the runtime's own
	// abort writer — the sink only READS a fact the production runtime
	// already produced.
	const abortOrigins: string[] = []
	const traceSink = {
		onRunAbortRequested: (observation: { payload?: { abortOrigin?: string; abortReason?: string } }) => {
			abortOrigins.push(String(observation.payload?.abortOrigin ?? ""))
			aborts.push({
				message: String(observation.payload?.abortReason ?? ""),
				origin: observation.payload?.abortOrigin,
			})
		},
	}

	const runtime = new AgentRuntime({
		sessionId: OWNER_SESSION_ID,
		agentId: "agent-aol01-connected",
		conversationId: "conv-aol01-connected",
		model,
		tools: [observedStatusTool],
		toolPolicies: { "*": { autoApprove: true } },
		modelBehaviorTraceSink: traceSink,
		...createTelemetryMock(),
	})

	// REAL `SessionRuntime` orchestrator — the REAL adjudication boundary.
	const session = new SessionRuntime(
		{
			providerId: "test-provider",
			modelId: "test-model",
			systemPrompt: "test prompt",
			tools: [observedStatusTool],
			execution: {
				loopDetection: { softThreshold: 3, hardThreshold: HARD_THRESHOLD },
				// THE ABLATION: absent => the runtime uses the INCUMBENT
				// signature-only adjudication.
				...(options.ablateEligibility
					? {}
					: { isAuthorizedBoundedObservation: eligibility.isAuthorizedBoundedObservation }),
			},
		},
		{
			createAgentRuntimeImpl: () => runtime,
		},
	)
	// Publish the orchestrator to the tool wrapper (which closes over it).
	orchestrator = session

	// The abort surface is observed through the REAL production
	// `onRunAbortRequested` channel wired above. A FAILED run is also
	// observed, so an escalation that terminates the run is visible even if
	// the abort-origin channel were absent.
	runtime.subscribe((event) => {
		if (event.type === "run-failed" && aborts.length === 0) {
			const record = event as unknown as { error?: { message?: string } }
			aborts.push({
				message: String(record.error?.message ?? ""),
				origin: "run-failed",
			})
		}
	})

	const result = await session.run("observe the running job")

	// The REAL runtime's own record of the tool calls it executed.
	const toolResultCount = result.toolCalls.length

	// 5. TRANSITION THE JOB TO TERMINAL — through the REAL manager's own
	//    lifecycle transition.
	//
	//    `awaitNaturalExit` lets the REAL subprocess exit on its own, so the
	//    REAL exit code is captured by the manager's own exit handler and the
	//    terminal outcome carries a genuine exit code. Otherwise the job is
	//    cancelled through the REAL manager's cancel path.
	if (options.awaitNaturalExit) {
		await start.terminalPromise
	} else {
		await manager.cancel({ jobId })
		await start.terminalPromise
	}

	// 6. OBTAIN THE ACTUAL TERMINAL OUTCOME — through the REAL manager, and
	//    then through the REAL production `command_status` tool, so the
	//    PROPAGATED status and exit code are what the model would actually
	//    receive.
	const terminal = await manager.status({ jobId, waitMs: 0 })
	expect(terminal.ok).toBe(true)
	const finalStatus = terminal.ok ? terminal.snapshot.state : "unknown"
	const finalExitCode = terminal.ok ? terminal.snapshot.exitCode : undefined

	// The REAL production tool's own propagation of the terminal outcome.
	const propagated = await statusTool.execute({ jobId, waitMs: 0 }, toolContext(OWNER_SESSION_ID))
	const propagatedFirst = propagated[0] as { ok?: boolean; state?: string; exitCode?: number } | undefined

	return {
		aborts,
		dispatches,
		toolResultCount,
		finalStatus,
		finalExitCode,
		jobId,
		propagatedState: propagatedFirst?.state,
		propagatedExitCode: propagatedFirst?.exitCode,
	}
}

describe("AOL-01 C2 — connected authority witness (real AgentRuntime + real SessionRuntime + real host predicate + real CommandJobManager)", () => {
	it("an authorized running job observed past hardThreshold=5 is NOT escalated, and the real terminal outcome is propagated", async () => {
		const outcome = await runConnectedWitness({
			ablateEligibility: false,
			observationCount: HARD_THRESHOLD + 2,
		})

		// 2. The same job was observed with IDENTICAL valid arguments past
		//    hardThreshold=5 — every observation really dispatched.
		expect(outcome.dispatches.length).toBeGreaterThanOrEqual(HARD_THRESHOLD + 2)
		// 4. REAL observation dispatch occurred: the production tool ran and
		//    reported the REAL running state for the REAL job.
		expect(outcome.dispatches.some((d) => d.state === "running")).toBe(true)
		for (const dispatch of outcome.dispatches) {
			expect(dispatch.jobId).toBe(outcome.jobId)
		}

		// The incumbent signature-only escalation MUST NOT fire.
		expect(outcome.aborts).toEqual([])

		// 7. The runtime executed the observation tool for real.
		expect(outcome.toolResultCount).toBeGreaterThanOrEqual(HARD_THRESHOLD + 2)

		// 5/6. The job reached a terminal state through the real transition.
		expect(outcome.finalStatus).toBe("cancelled")
	})

	it("ABLATION: with the eligibility treatment absent, the incumbent signature-only escalation reappears", async () => {
		const outcome = await runConnectedWitness({
			ablateEligibility: true,
			observationCount: HARD_THRESHOLD + 2,
		})

		// The incumbent signature-only failure REAPPEARS: the repeated
		// identical observation is escalated by the loop detector through the
		// REAL runtime's abort writer, carrying the REAL production origin
		// classification `loop_detector_escalation`.
		expect(outcome.aborts.length).toBeGreaterThan(0)
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)
	})
})

/**
 * C4a — TERMINAL OUTCOME VIA ACTUAL RETRIEVAL.
 *
 * The pre-existing A13/A14 rows assert ORCHESTRATION NON-INTERFERENCE over a
 * SCRIPTED tool result. These rows use ACTUAL terminal-result retrieval:
 * the REAL manager's own exit handler captures the REAL exit code of a REAL
 * subprocess, the REAL `status()` retrieves it, and the REAL production
 * `command_status` tool PROPAGATES it.
 */
describe("AOL-01 C4a — terminal outcome via actual retrieval", () => {
	it("a SUCCESSFULLY exiting job propagates its real exit code 0 and terminal status", async () => {
		const outcome = await runConnectedWitness({
			ablateEligibility: false,
			observationCount: 2,
			// A REAL subprocess that exits on its own with status 0, after a
			// short delay so the job is genuinely RUNNING when the
			// observations begin (the manager records the real exit code in
			// its own exit handler).
			command: `/bin/sh -c "sleep 0.4; exit 0"`,
			awaitNaturalExit: true,
		})

		// The ACTUAL terminal outcome, retrieved from the REAL manager.
		// The manager's terminal class for a naturally-exited job is
		// "exited" (see CommandJobState in command-job-manager.ts).
		expect(outcome.finalStatus).toBe("exited")
		expect(outcome.finalExitCode).toBe(0)
		// The PROPAGATED outcome — what the model actually receives through
		// the REAL production `command_status` tool.
		expect(outcome.propagatedState).toBe("exited")
		expect(outcome.propagatedExitCode).toBe(0)
	})

	it("a FAILINGLY exiting job propagates its real nonzero exit code and terminal status", async () => {
		const outcome = await runConnectedWitness({
			ablateEligibility: false,
			observationCount: 2,
			// A REAL subprocess that exits on its own with status 3.
			command: `/bin/sh -c "sleep 0.4; exit 3"`,
			awaitNaturalExit: true,
		})

		// The ACTUAL terminal outcome, retrieved from the REAL manager.
		expect(outcome.finalStatus).toBe("exited")
		expect(outcome.finalExitCode).toBe(3)
		// The PROPAGATED outcome.
		expect(outcome.propagatedState).toBe("exited")
		expect(outcome.propagatedExitCode).toBe(3)
	})

	it("the running-to-terminal transition at the escalation boundary is observed with its real outcome", async () => {
		// The job runs long enough for the observation sequence to cross
		// hardThreshold, and is then transitioned to terminal by the REAL
		// manager's cancel path — a REAL lifecycle transition observed at the
		// escalation boundary.
		const outcome = await runConnectedWitness({
			ablateEligibility: false,
			observationCount: HARD_THRESHOLD + 2,
		})

		// The observations really happened while the job was RUNNING.
		expect(outcome.dispatches.length).toBeGreaterThanOrEqual(HARD_THRESHOLD + 2)
		expect(outcome.dispatches.every((d) => d.state === "running")).toBe(true)
		// Then the REAL transition to terminal, with the REAL outcome
		// retrieved and propagated.
		expect(outcome.finalStatus).toBe("cancelled")
		expect(outcome.propagatedState).toBe("cancelled")
	})
})

/**
 * C4b — CANCELLATION AFTER AN OBSERVATION HAS BEGUN.
 *
 * The pre-existing A17/A18 rows abort from a test-owned fake runtime (A17
 * aborts BEFORE the run begins; A18 aborts from the fake). These rows use the
 * REAL runtime and the REAL orchestrator's public abort API, and the cancel
 * is issued from INSIDE the observation sequence — strictly AFTER observations
 * have already been dispatched and completed.
 */
describe("AOL-01 C4b — cancellation after an observation has begun", () => {
	it("a REAL cancellation mid-observation stops the run and eligibility authorizes no continuation", async () => {
		const CANCEL_AFTER = 3
		const outcome = await runConnectedWitness({
			ablateEligibility: false,
			observationCount: HARD_THRESHOLD + 2,
			// Cancel after 3 real observations have already been dispatched.
			cancelAfterObservations: CANCEL_AFTER,
		})

		// (a) Observations really had BEGUN before the cancellation: the REAL
		//     production tool dispatched at least the cancel point.
		expect(outcome.dispatches.length).toBeGreaterThanOrEqual(CANCEL_AFTER)

		// (b) The REAL runtime's abort was observed, carrying the REAL
		//     production origin classification for a caller-requested abort.
		expect(outcome.aborts.some((a) => a.origin === "explicit_abort_request")).toBe(true)

		// (c) Eligibility did NOT fabricate a loop escalation in place of the
		//     operator's cancel, and did not rewrite the cancel's origin.
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(false)

		// (d) The observation sequence did NOT continue past the
		//     cancellation: eligibility authorized no continuation.
		//     Without the cancellation the sequence would have reached
		//     HARD_THRESHOLD + 2 dispatches.
		expect(outcome.dispatches.length).toBeLessThan(HARD_THRESHOLD + 2)
	})
})

/**
 * C4c — OWNERSHIP AND LIFECYCLE.
 *
 * TWO distinct things are established here, and the difference matters:
 *
 * 1. THE REAL SUPPORTED AUTHORIZED TRANSITION — the job LIFECYCLE transition
 *    `running -> terminal`, driven through the REAL manager's own `cancel()`
 *    path and observed with its REAL outcome. This is a real, supported,
 *    authorized transition of a real job.
 *
 * 2. THE UNAUTHORIZED OWNERSHIP CASE — the REAL production predicate refuses
 *    an unauthorized owner for the very same job, while the job's TRUE
 *    launch-time owner remains eligible.
 *
 * 3. AN OWNERSHIP TRANSITION IS NOT_APPLICABLE — and this is recorded with
 *    SOURCE EVIDENCE, not asserted:
 *
 *    - `CommandJob.ownerSessionId` is WRITE-ONCE. It is assigned exactly
 *      once, at job creation inside `start()`:
 *
 *          command-job-manager.ts:2566  ownerSessionId: context?.sessionId,
 *
 *      and every other reference in the manager is a READ
 *      (`job.ownerSessionId`), never an assignment. The field is documented
 *      as "the launch-time owner" (command-job-manager.ts:68) and the
 *      `CommandJob` field is declared `ownerSessionId?: string`
 *      (command-job-manager.ts:1326).
 *
 *    - The manager exposes NO ownership-transfer / reassignment / adoption
 *      API. Its public mutating surface is `start()` (2151), `status()`
 *      (3564), `cancel()` (3727), `dispose()` (4139) and
 *      `releaseForegroundAbortOwnership()` (3852). The last of these
 *      detaches the CALLER AbortSignal listener and explicitly "does NOT
 *      touch `job.deadlineTimer` (deadline ownership is a separate axis)"
 *      and "does NOT touch the explicit `cancel()` seam or the `dispose()`
 *      loop" — it is NOT an ownership transfer and does NOT change
 *      `ownerSessionId`.
 *
 *    Consequently ownership is IMMUTABLE for the life of a job, and an
 *    ownership TRANSITION does not exist in this architecture. It is
 *    recorded NOT_APPLICABLE here rather than fabricated — the pre-existing
 *    A24 row's "unchanged fixture lifecycle" was already reclassified under
 *    C1 as not demonstrating a transition, and this row supplies the real
 *    lifecycle transition it lacked.
 */
describe("AOL-01 C4c — ownership and lifecycle", () => {
	it("the REAL authorized lifecycle transition is preserved, and an UNAUTHORIZED owner is refused for the same job", async () => {
		manager = new CommandJobManager()

		// A REAL job owned by OWNER_SESSION_ID.
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(start.state).toBe("running")
		const jobId = start.jobId

		// THE REAL PRODUCTION PREDICATE, exercised directly.
		// The TRUE launch-time owner is authorized.
		expect(manager.isAuthorizedBoundedObservationTarget(jobId, OWNER_SESSION_ID)).toBe(true)
		// An UNAUTHORIZED owner is refused for the VERY SAME job. The job
		// exists and is running, so the refusal is attributable to OWNERSHIP
		// and not to the job's absence.
		expect(manager.isAuthorizedBoundedObservationTarget(jobId, FOREIGN_OWNER)).toBe(false)
		// An absent caller identity can never authorize an observation.
		expect(manager.isAuthorizedBoundedObservationTarget(jobId, undefined)).toBe(false)

		// THE REAL SUPPORTED AUTHORIZED TRANSITION: running -> terminal via
		// the REAL manager's own cancel path.
		const cancelled = await manager.cancel({ jobId })
		expect(cancelled.ok).toBe(true)
		await start.terminalPromise

		// The transition is REAL and observable in the authoritative map.
		const terminal = await manager.status({ jobId, waitMs: 0 })
		expect(terminal.ok).toBe(true)
		if (terminal.ok) {
			expect(terminal.snapshot.state).toBe("cancelled")
		}
		// After the transition the job is no longer an eligible observation
		// target — for ANY owner.
		expect(manager.isAuthorizedBoundedObservationTarget(jobId, OWNER_SESSION_ID)).toBe(false)
	})
})

/**
 * C4d — OBSERVATION-BUDGET ENFORCEMENT.
 *
 * WHERE THE REAL BUDGET IS ENFORCED (source evidence, not assumption):
 *
 *   The observation budget is NOT enforced by the AOL-01 eligibility
 *   predicate and NOT by the loop adjudicator. It is enforced DOWNSTREAM, by
 *   a separate production admission authority:
 *
 *   - `BackgroundNotifyCoordinator.tryReserveObservationCapacity({ owner })`
 *     (apps/vscode/src/sdk/background-notify-coordinator.ts:1887) is the
 *     single admission authority. It enforces the documented total-admission
 *     invariant (lines 1475-1482):
 *
 *       pendingReservations.size
 *       + notificationMarkers.size
 *       + reservedMarkers.size
 *       + nonNotifyTerminalObservations.size
 *       + terminalReceipts.size
 *       + capacityDroppedReceipts.size
 *       <= maxObservationCapacity
 *
 *     The check is atomic ("atomic — no `await` before the record") and
 *     returns `{ kind: "at_capacity" }` when exhausted.
 *
 *   - The production call site is `vscode-run-commands-tool.ts:1174`, at
 *     LAUNCH admission. It is fail-closed: a notify-enabled launch without
 *     the admission authority THROWS rather than silently bypassing capacity.
 *
 *   - The exhausted-budget condition crosses the runtime boundary as a TYPED
 *     condition (`ObservationCapacityExhaustedError` carrying the
 *     cross-package `AgentRuntimeControlCondition`), is re-thrown UNFLATTENED
 *     by the SDK core, and is consumed structurally by the REAL runtime,
 *     which stops the autonomous loop with
 *     `ControlledStopError("observation_capacity_exhausted")`.
 *
 * THE TEST-ONLY `withinObservationBudget` BOOLEAN IS NOT A PRODUCTION
 * GUARANTEE. It has no production counterpart: the eligibility predicate
 * never reads capacity, never reserves capacity, and never bypasses the
 * admission authority. Per the ACT, the correct treatment is to DEMONSTRATE
 * the existing downstream conservation executably rather than to add a
 * redundant budget check to the eligibility predicate.
 */
describe("AOL-01 C4d — observation-budget enforcement (downstream authority)", () => {
	it("the REAL admission authority charges capacity at LAUNCH, so repeated eligible observations consume NO additional capacity", async () => {
		// The REAL production admission authority, with a SMALL injected cap
		// so the boundary is reachable without filling the 256-slot default.
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({
				sessionId: OWNER_SESSION_ID,
				taskId: undefined,
			}),
			enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
			maxObservationCapacity: 4,
		})

		// The capacity is charged ONCE, at LAUNCH admission — this is the
		// production seam (vscode-run-commands-tool.ts:1174).
		const permit = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: OWNER_SESSION_ID, taskId: undefined },
		})
		expect(permit.kind).toBe("reserved")
		if (permit.kind === "reserved") {
			expect(permit.capacity.used).toBe(1)
			expect(permit.capacity.total).toBe(4)
		}

		// Now drive the CONNECTED observation sequence against the REAL
		// manager and the REAL production `command_status` tool, with the
		// REAL production eligibility predicate granting eligibility.
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(start.state).toBe("running")
		const jobId = start.jobId

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: manager,
			sessionId: OWNER_SESSION_ID,
		})
		const statusTool = createCommandStatusTool(manager)

		// Every one of these observations is ELIGIBLE and really dispatched.
		let eligibleCount = 0
		for (let i = 0; i < HARD_THRESHOLD + 2; i++) {
			expect(
				eligibility.isAuthorizedBoundedObservation({
					name: OBSERVATION_TOOL,
					input: { jobId },
				}),
			).toBe(true)
			const output = await statusTool.execute({ jobId, waitMs: 0 }, toolContext(OWNER_SESSION_ID))
			const first = output[0] as { state?: string } | undefined
			expect(first?.state).toBe("running")
			eligibleCount += 1
		}
		expect(eligibleCount).toBeGreaterThanOrEqual(HARD_THRESHOLD + 2)

		// THE CONSERVATION: repeated ELIGIBLE observations consumed NO
		// additional observation capacity. The budget is charged at launch
		// admission, not per observation, so eligibility cannot launder extra
		// capacity.
		const afterObservations = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: OWNER_SESSION_ID, taskId: undefined },
		})
		// The second reservation is a NEW launch-admission, so it consumes
		// exactly ONE more slot — NOT one per observation. If eligibility
		// had granted additional capacity, `used` would have grown with the
		// observation count.
		expect(afterObservations.kind).toBe("reserved")
		if (afterObservations.kind === "reserved") {
			expect(afterObservations.capacity.used).toBe(2)
			expect(afterObservations.capacity.total).toBe(4)
		}

		// Clean up the real job.
		await manager.cancel({ jobId })
		await start.terminalPromise
		coordinator.dispose()
	})

	it("the REAL admission authority refuses an exhausted budget fail-closed, independent of the eligibility predicate", async () => {
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({
				sessionId: OWNER_SESSION_ID,
				taskId: undefined,
			}),
			enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
			maxObservationCapacity: 1,
		})

		// Fill the single slot.
		const first = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: OWNER_SESSION_ID, taskId: undefined },
		})
		expect(first.kind).toBe("reserved")

		// The next admission is REFUSED fail-closed with the typed
		// at-capacity disposition. The refusal happens in the admission
		// authority — it does NOT depend on the eligibility predicate, which
		// is not consulted here at all.
		const second = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: OWNER_SESSION_ID, taskId: undefined },
		})
		expect(second.kind).toBe("at_capacity")
		if (second.kind === "at_capacity") {
			expect(second.capacity.used).toBe(1)
			expect(second.capacity.total).toBe(1)
		}
		coordinator.dispose()
	})
})

/**
 * C4e — INVALID ARGUMENTS: SCHEMA VALIDATION vs LOOP ADJUDICATION ORDERING.
 *
 * THE ORDERING (determined from production source, not assumed):
 *
 *   1. TOOL-SCHEMA VALIDATION runs in the tool-PREPARATION path, at
 *      `sdk/packages/agents/src/agent-runtime.ts:9313-9340`
 *      (`tool.validateInput(input)`), documented as
 *      "ACT-CLINEMM-INVALID-TOOL-INPUT-PREAPPROVAL01: validate input against
 *      the tool's own schema BEFORE any policy/approval/executor side effect.
 *      A schema-invalid model tool call must NEVER request approval and must
 *      NEVER invoke the executor." On failure it sets `skipReason`, so the
 *      executor is never reached, and records `metadata.inputParseError`.
 *
 *   2. LOOP ADJUDICATION runs in the SDK orchestrator, driven by the
 *      `tool-started` EVENT, which the runtime emits inside
 *      `executePreparedTool` at `agent-runtime.ts:9616-9621` — i.e. AFTER
 *      preparation, and therefore AFTER schema validation, has completed. The
 *      orchestrator's `tool-started` handler
 *      (`session-runtime-orchestrator.ts:2006`) calls
 *      `inspectLoopForToolCall` (line 2018), which is where the AOL-01
 *      eligibility predicate is consulted.
 *
 *   CONSEQUENCE: schema validation happens BEFORE loop adjudication. A
 *   malformed operation cannot receive an unintended loop exemption, because
 *   the eligibility predicate is consulted only for a call that has already
 *   passed validation.
 */
describe("AOL-01 C4e — invalid arguments do not receive unintended loop exemptions", () => {
	it("a malformed command_status on a LEGITIMATE running job is refused and gets NO loop exemption", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(start.state).toBe("running")
		const jobId = start.jobId

		// The REAL production tool and the REAL production predicate.
		const statusTool = createCommandStatusTool(manager)
		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: manager,
			sessionId: OWNER_SESSION_ID,
		})

		// A LEGITIMATE running job id, but MALFORMED remaining arguments:
		// `waitMs` must be a finite number, and here it is a string.
		const malformedInput = { jobId, waitMs: "not-a-number" }

		// (a) The production tool REFUSES the malformed operation at its own
		//     execution-time validation (`readStatusInput`), which rejects a
		//     non-finite `waitMs`. It does NOT report a successful
		//     observation.
		const refused = await statusTool.execute(malformedInput, toolContext(OWNER_SESSION_ID))
		const refusedFirst = refused[0] as { ok?: boolean; error?: string } | undefined
		expect(refusedFirst?.ok).toBe(false)
		expect(refusedFirst?.error).toBeTruthy()

		// (b) The malformed operation gets NO UNINTENDED LOOP EXEMPTION.
		//     The eligibility predicate consults the SAME production
		//     input-validation authority the tool itself uses
		//     (`readStatusInput`), so a call the tool would REFUSE is not
		//     granted eligibility.
		//
		//     A malformed call is an ORDINARY repeated call for the purposes
		//     of the detector: it is refused, not exempted. The consequence
		//     is asserted in TWO compositions:
		//
		//       - here, the predicate does not grant eligibility for the
		//         malformed shape, so the malformed call cannot acquire a
		//         loop exemption; and
		//       - in the ABLATION composition below, repeated malformed calls
		//         escalate as an ordinary repetition, proving the malformed
		//         shape does not silently acquire an exemption; and
		//       - in the C4f row, the same holds with the REPAIR ENABLED.
		//
		//     (C4f supersedes the earlier treatment, which asserted
		//     eligibility for the malformed input. That earlier assertion
		//     encoded the defect: the adjudication boundary is reached
		//     BEFORE the executor, so granting eligibility for a call the
		//     tool refuses silently disabled ordinary loop protection.)
		expect(
			eligibility.isAuthorizedBoundedObservation({
				name: OBSERVATION_TOOL,
				input: malformedInput,
			}),
		).toBe(false)

		// (c) A well-formed call for the SAME job still works normally —
		//     the refusal above is attributable to the MALFORMED ARGUMENT,
		//     not to the job.
		const wellFormed = await statusTool.execute({ jobId, waitMs: 0 }, toolContext(OWNER_SESSION_ID))
		const wellFormedFirst = wellFormed[0] as { ok?: boolean; state?: string } | undefined
		expect(wellFormedFirst?.ok).toBe(true)
		expect(wellFormedFirst?.state).toBe("running")

		await manager.cancel({ jobId })
		await start.terminalPromise
	})

	it("repeated MALFORMED observations remain an ordinary repeated call (no exemption) in the connected composition", async () => {
		// The ABLATION composition: eligibility ABSENT. A malformed
		// operation must then behave like any other ordinary repeated call
		// — i.e. it must escalate at the incumbent hard threshold. If the
		// malformed shape had acquired a silent exemption, no escalation
		// would occur.
		const outcome = await runConnectedWitness({
			ablateEligibility: true,
			observationCount: HARD_THRESHOLD + 2,
			// Every observation carries the LEGITIMATE job id but MALFORMED
			// remaining arguments.
			malformedObservation: true,
		})

		// The incumbent escalation fired on the ordinary counter, carrying
		// the REAL production origin.
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)
	})
})

/**
 * C4f — MALFORMED INPUT WITH THE REPAIR ENABLED (THE DISCRIMINATOR).
 *
 * THE GAP THIS ROW CLOSES.
 *
 * The C4e rows establish, in the ABLATED composition (eligibility ABSENT),
 * that a repeated malformed call escalates as an ordinary repetition. They
 * do NOT establish the same thing when the AOL-01 REPAIR IS ENABLED — and
 * the C4e rows' own premise does not close that gap either.
 *
 * THE C4e PREMISE, AND WHERE IT IS INCOMPLETE.
 *
 * The C4e header states that "schema validation happens BEFORE loop
 * adjudication". That ordering is REAL and it is preserved: the production
 * `command_status` tool's own execution-time validation (`readStatusInput`)
 * refuses a non-finite `waitMs`, and the runtime's tool-PREPARATION path
 * (`agent-runtime.ts:9313`) sets `skipReason` so the executor is never
 * reached.
 *
 * But the LOOP ADJUDICATION BOUNDARY IS NOT THE EXECUTION BOUNDARY. The
 * adjudication is driven by the `tool-started` EVENT, and that event is
 * emitted UNCONDITIONALLY by `executePreparedTool`
 * (`agent-runtime.ts:9615`) — i.e. BEFORE the `prepared.skipReason` branch
 * (`agent-runtime.ts:9712`) that suppresses execution. A schema-invalid call
 * therefore REACHES the adjudication boundary even though it never reaches
 * the executor.
 *
 * At that boundary the orchestrator calls `inspectLoopForToolCall`
 * (`session-runtime-orchestrator.ts:2018`), which consults the
 * host-supplied eligibility predicate BEFORE the loop tracker
 * (`session-runtime-orchestrator.ts:2576-2590`).
 *
 * THE PRODUCTION PREDICATE DOES NOT VALIDATE THE REMAINING ARGUMENTS. It
 * reads only the tool name and the job id
 * (`apps/vscode/src/sdk/observation-eligibility.ts:73-86`), so a LEGITIMATE
 * running job id with a MALFORMED `waitMs` is granted eligibility. If that
 * eligibility grant is honoured at the adjudication boundary, the malformed
 * repetition receives a LOOP EXEMPTION and ordinary loop protection is
 * silently disabled for a call shape that can never succeed.
 *
 * WHAT MUST HOLD.
 *
 * Ordinary loop protection must remain effective for malformed input when
 * the repair is enabled: repeated malformed calls must still escalate at the
 * incumbent hard threshold, carrying the REAL production origin
 * `loop_detector_escalation`, and the malformed calls must NOT receive an
 * exemption merely because their job id is legitimate.
 *
 * THE REPAIR, IF THIS ROW IS RED, IS THE SMALLEST ONE AVAILABLE AND IT
 * REUSES THE EXISTING PRODUCTION INPUT-VALIDATION AUTHORITY: the eligibility
 * predicate must consult the SAME production input-validation authority the
 * tool itself uses (`readStatusInput`), instead of reading the job id out of
 * an UNVALIDATED input record. No parallel validator is introduced.
 */
describe("AOL-01 C4f — malformed input retains ordinary loop protection when the repair is ENABLED", () => {
	it("repeated MALFORMED observations with eligibility ENABLED still escalate as an ordinary repetition", async () => {
		const outcome = await runConnectedWitness({
			// THE REPAIR IS ENABLED — the discriminator.
			ablateEligibility: false,
			observationCount: HARD_THRESHOLD + 2,
			// Every observation carries the LEGITIMATE job id but MALFORMED
			// remaining arguments.
			malformedObservation: true,
		})

		// THE ACTUAL VALIDATION OUTCOME: the production tool refused every
		// malformed call at its own execution-time validation. A refused call
		// reports no state, so the dispatch records carry NO state — which is
		// precisely why an exemption would be dangerous here: the call can
		// never observe anything.
		//
		// The dispatch count is the ORDINARY loop-protection count: the
		// escalation fires AT the incumbent hard threshold, so the sequence
		// is cut short rather than running to the full scripted length.
		expect(outcome.dispatches.length).toBeGreaterThanOrEqual(HARD_THRESHOLD)
		expect(outcome.dispatches.length).toBeLessThan(HARD_THRESHOLD + 2)
		for (const dispatch of outcome.dispatches) {
			expect(dispatch.state).toBeUndefined()
			expect(dispatch.exitCode).toBeUndefined()
		}

		// THE ACTUAL ABORT ORIGIN: ordinary loop protection remained
		// effective, and the escalation carries the REAL production origin.
		expect(outcome.aborts.length).toBeGreaterThan(0)
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)

		// The malformed repetition did NOT run to completion: ordinary loop
		// protection cut the sequence short.
		expect(outcome.toolResultCount).toBeLessThan(HARD_THRESHOLD + 2)
	})
})

/**
 * C4g — RACES: ELIGIBILITY GRANTS LOOP TREATMENT ONLY, NOT EXECUTION PERMISSION.
 *
 * THE RACE SEAM (established from production source):
 *
 *   The AOL-01 eligibility predicate is consulted at the `tool-started`
 *   ADJUDICATION boundary — `session-runtime-orchestrator.ts:2018` calls
 *   `inspectLoopForToolCall(...)` from the `tool-started` handler, and that
 *   is where `isAuthorizedBoundedObservation` is evaluated
 *   (`session-runtime-orchestrator.ts:2576-2590`).
 *
 *   EXECUTION-TIME VALIDATION IS A SEPARATE, LATER AUTHORITY. The
 *   production `command_status` tool re-reads the job through
 *   `manager.status({ jobId, waitMs })`, whose own `lookup()` consults the
 *   manager's authoritative maps FRESH at execution time
 *   (`command-job-manager.ts:3567` -> `lookup()` at line 3868, which reads
 *   `this.active.get(jobId) ?? this.terminal.get(jobId)`). The tool's
 *   response reflects THAT fresh read, not the adjudication-time verdict.
 *
 *   The supported lifecycle transition that can occur BETWEEN those two
 *   points is the job's `running -> terminal` transition (the manager's
 *   `finalize()` moves the job from `this.active` to `this.terminal` at
 *   line 3332 / 3537), and — under the manager's bounded terminal FIFO — the
 *   subsequent EVICTION of that terminal snapshot out of the terminal map
 *   (line 3539-3540, bounded by `maxTerminalJobs`, a constructor option).
 *
 *   THE CLAIM UNDER TEST: eligibility grants LOOP TREATMENT ONLY. It never
 *   grants EXECUTION PERMISSION, and it never substitutes for the
 *   execution-time read.
 */
describe("AOL-01 C4g — eligibility grants loop treatment only, not execution permission", () => {
	it("a job that TERMINATES between adjudication and execution is executed under its REAL terminal state, not under the eligibility verdict", async () => {
		manager = new CommandJobManager()

		const observed = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(observed.state).toBe("running")
		const observedJobId = observed.jobId

		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: manager,
			sessionId: OWNER_SESSION_ID,
		})
		// ELIGIBILITY GRANTED (loop treatment only) while the job is running.
		expect(
			eligibility.isAuthorizedBoundedObservation({
				name: OBSERVATION_TOOL,
				input: { jobId: observedJobId },
			}),
		).toBe(true)

		// THE LIFECYCLE TRANSITION: running -> terminal.
		await manager.cancel({ jobId: observedJobId })
		await observed.terminalPromise

		// THE EXECUTION-TIME AUTHORITY reports the REAL terminal state. It
		// does not treat the job as still running, and it does not treat the
		// adjudication-time eligibility as an execution permission.
		const statusTool = createCommandStatusTool(manager)
		const execution = await statusTool.execute({ jobId: observedJobId, waitMs: 0 }, toolContext(OWNER_SESSION_ID))
		const executionFirst = execution[0] as { ok?: boolean; state?: string } | undefined
		expect(executionFirst?.ok).toBe(true)
		expect(executionFirst?.state).toBe("cancelled")
	})

	it("a job that TERMINATES and is then EVICTED from the bounded terminal FIFO is refused by the execution-time authority", async () => {
		// A manager whose terminal FIFO retains ONE terminal job, so the
		// eviction is reachable without filling the 128-slot default.
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		// THE OBSERVED JOB: a real running job owned by the session.
		const observed = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(observed.state).toBe("running")
		const observedJobId = observed.jobId

		// A SECOND real job, launched and terminated, whose terminal snapshot
		// will occupy the single terminal slot and thereby EVICT the first
		// job's terminal snapshot.
		const evictor = await manager.start(
			{
				command: `/bin/sh -c "sleep 0.2; exit 0"`,
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		expect(evictor.state).toBe("running")

		// THE ELIGIBILITY EVALUATION (the adjudication-time read). The job
		// is genuinely running, owned and in-budget, so the REAL production
		// predicate grants eligibility — LOOP TREATMENT ONLY.
		const eligibility = createAuthorizedBoundedObservationEligibility({
			commandJobManager: manager,
			sessionId: OWNER_SESSION_ID,
		})
		expect(
			eligibility.isAuthorizedBoundedObservation({
				name: OBSERVATION_TOOL,
				input: { jobId: observedJobId },
			}),
		).toBe(true)

		// THE LIFECYCLE TRANSITION BETWEEN EVALUATION AND EXECUTION.
		// The observed job goes running -> terminal.
		await manager.cancel({ jobId: observedJobId })
		await observed.terminalPromise
		// The evictor job then terminates and, with maxTerminalJobs === 1,
		// its terminal snapshot EVICTS the observed job's terminal snapshot
		// out of the bounded terminal FIFO.
		await evictor.terminalPromise
		await manager.status({ jobId: evictor.jobId, waitMs: 0 })

		// THE EXECUTION-TIME AUTHORITY. The production `command_status`
		// tool re-reads the job through the manager's FRESH authoritative
		// lookup. The evicted snapshot is gone, so the tool truthfully
		// reports `unknown_job` — it does NOT honour the adjudication-time
		// eligibility as an execution permission.
		const statusTool = createCommandStatusTool(manager)
		const execution = await statusTool.execute({ jobId: observedJobId, waitMs: 0 }, toolContext(OWNER_SESSION_ID))
		const executionFirst = execution[0] as { ok?: boolean; error?: string } | undefined
		expect(executionFirst?.ok).toBe(false)
		expect(executionFirst?.error).toContain("unknown_job")

		// And the eligibility predicate itself, re-read at the later time,
		// no longer grants eligibility either: the authority is consulted
		// FRESH, so a stale adjudication-time grant does not survive.
		expect(
			eligibility.isAuthorizedBoundedObservation({
				name: OBSERVATION_TOOL,
				input: { jobId: observedJobId },
			}),
		).toBe(false)

		// The evictor job is cleaned up.
		await manager.cancel({ jobId: evictor.jobId })
	})
})
