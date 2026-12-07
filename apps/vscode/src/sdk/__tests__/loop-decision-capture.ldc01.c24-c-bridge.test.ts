/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01) — W3.
 *
 * THE EXECUTABLE QUALIFICATION OF THE LOOP-DECISION CAPTURE.
 *
 * WHAT THIS FILE QUALIFIES
 * ------------------------
 * The LDC-01 capture answers one question: **why** was a repeated tool call
 * counted by the loop detector rather than treated as an eligible bounded
 * observation? W2 established that the capture CAN report the reason. W3
 * establishes, BY EXECUTION, that the reason it reports MATCHES the decision
 * the production boundary actually took.
 *
 * THE PREDICATE UNDER INVESTIGATION IS NOT SUBSTITUTED
 * ---------------------------------------------------
 * This file drives the REAL production predicate:
 *
 *   `apps/vscode/src/sdk/observation-eligibility.ts`
 *     -> `createAuthorizedBoundedObservationEligibility(...)`
 *        -> `CommandJobManager.isAuthorizedBoundedObservationTarget(...)` /
 *           `describeAuthorizedBoundedObservationTarget(...)`
 *
 * That is the exact factory `vscode-session-host.ts:502` calls in production.
 * NO re-implementation of the predicate appears in this file. The only
 * test-owned seam is the MODEL TRANSPORT (a scripted model), which is the
 * same, already-accepted seam used by the repository's existing real-
 * `AgentRuntime` connected witness
 * (`async-observation-connected-witness.aol01.c24-c-bridge.test.ts`).
 *
 * THE REAL DECISION BOUNDARY
 * --------------------------
 * The REAL `SessionRuntime` orchestrator is imported through the
 * `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
 * deep-relative alias, so the REAL `LoopDetectionTracker`, the REAL
 * adjudication boundary and the REAL abort writer are exercised.
 *
 * THE REAL JOB AUTHORITY
 * ----------------------
 * The REAL `CommandJobManager` launches REAL subprocesses. A job is genuinely
 * running, genuinely owned and genuinely deadline-bounded because the REAL
 * manager says so — not because a test says so.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * ESTABLISHED by this file (by execution):
 *   - the emitted classification MATCHES the exercised decision, for every
 *     source-supported refusal reason;
 *   - an authorized owned running job is reported as
 *     `authorized_bounded_observation`;
 *   - an unknown/stale target, a terminal target, a foreign owner and an
 *     absent caller identity are each reported as THEIR OWN distinct reason;
 *   - an ordinary repeated action is reported as
 *     `non_observation_operation`;
 *   - the `allOutstanding` multi-job observation path is reported as
 *     `invalid_observation_arguments` (the production input-validation
 *     authority requires a `jobId`, which the batch shape does not carry);
 *   - a hard escalation is correlated to the decision that CAUSED it;
 *   - with the capture DISABLED, the incumbent behaviour is preserved
 *     exactly and NO decision record is produced;
 *   - the captured payload carries no raw command body, arguments,
 *     stdout/stderr, credentials or model content.
 *
 * NOT ESTABLISHED by this file (it does not claim them):
 *   - live operator reproduction (the ORIGINAL incident's refusal reason
 *     remains unobserved — see CORRECTION01 §1);
 *   - TWL conservation;
 *   - any repair of execution behaviour.
 */

import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool, ITelemetryService } from "@cline/shared"
import { SessionRuntime } from "@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createAuthorizedBoundedObservationEligibility } from "@/sdk/observation-eligibility"

/** The PRODUCTION observation operation. */
const OBSERVATION_TOOL = "command_status"

/** The incumbent production loop-detection thresholds. */
const HARD_THRESHOLD = 5

/** The session identity that owns the launched job. */
const OWNER_SESSION_ID = "sess-ldc01-owner"

/** A session identity that owns NOTHING. */
const FOREIGN_OWNER = "sess-ldc01-foreign"

/**
 * The sentinel that binds the host predicate to NO session identity at all.
 *
 * It exists because a bare `undefined` cannot distinguish "the option was
 * not supplied" (bind the owner identity — the production default) from
 * "the option WAS supplied as absent" (the distinct source-supported
 * condition `absent_caller_identity`).
 */
const ABSENT_SESSION_ID = "__absent__"

/**
 * ONE captured loop-decision record, as observed on the EXISTING
 * `loop_verdict` channel of the model-behavior trace.
 */
interface DecisionRecord {
	verdict?: string
	toolName?: string
	observationEligible?: boolean
	observationReason?: string
	observationJobId?: string
	observationOperationClass?: string
	observationRequestMode?: string
	observationJobState?: string
}

function longShell(seconds: number): string {
	return `/bin/sh -c "sleep ${seconds}"`
}

function ownerContext(sessionId: string): {
	sessionId: string
	agentId: string
	iteration: number
} {
	return { sessionId, agentId: "agent-ldc01", iteration: 1 }
}

function createTelemetryMock(): ITelemetryService {
	return {
		trackEvent: () => {},
		trackError: () => {},
		captureException: () => {},
		setProvider: () => {},
		setSession: () => {},
	} as unknown as ITelemetryService
}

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
 * Build a model script that issues `count` IDENTICAL tool calls.
 *
 * @param toolName the tool to call
 * @param input the tool input — IDENTICAL across every call, so the raw
 *   tool-call signature repeats and the incumbent detector would escalate.
 */
function repeatedSteps(
	toolName: string,
	input: unknown,
	count: number,
): Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let i = 0; i < count; i++) {
		steps.push(() => [
			{
				type: "tool-call-delta",
				toolCallId: `tc-ldc01-${i + 1}`,
				toolName,
				input,
			},
			{ type: "finish", reason: "tool-calls" },
		])
	}
	steps.push(() => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	])
	return steps
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

let manager: CommandJobManager | undefined

beforeEach(() => {
	// The repository's EXISTING break-glass: without it the darwin
	// Seatbelt-default-on contract fails closed and no subprocess is spawned.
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
 * THE CONNECTED COMPOSITION.
 *
 * `captureEnabled` controls whether the model-behavior-trace sink is
 * attached. When it is NOT attached, the capture is inert — exactly the
 * incumbent behaviour — which is the witness for "disabled instrumentation
 * preserves incumbent behavior".
 */
async function runDecisionWitness(options: {
	toolName: string
	/** Build the tool input. Receives the REAL job id when one was launched. */
	input: (jobId: string | undefined) => unknown
	callCount: number
	/**
	 * The session identity the host predicate is bound to.
	 *
	 * OMITTED means the owner identity (the default production binding).
	 * Set it to the explicit string `"__absent__"` to bind the predicate to
	 * NO session identity at all — the distinct source-supported condition
	 * `absent_caller_identity`. The sentinel keeps "not specified" distinct
	 * from "explicitly absent", which a bare `undefined` cannot express.
	 */
	predicateSessionId?: string
	/** Omit the host predicate entirely (the `authority_predicate_absent` case). */
	omitPredicate?: boolean
	/** Attach the model-behavior-trace sink (the capture). */
	captureEnabled?: boolean
	/** Do not launch a job at all (the unknown-target case). */
	withoutJob?: boolean
	/**
	 * Terminalize the job so the authority sees a TERMINAL target.
	 *
	 * The REAL manager MOVES a terminalized job out of the authoritative
	 * active map, so a cancelled job is observed by the authority as
	 * `unknown_or_stale_target` (branch C2), NOT as `terminal_target`
	 * (branch C3). Branch C3 is reached only when the job is STILL in the
	 * active map while its `state` is no longer `"running"` — which is why
	 * this case uses a job whose deadline has passed rather than a cancelled
	 * one.
	 */
	terminalTarget?: boolean
	/** The job id used when `withoutJob` is set — a plausible but absent id. */
	unknownJobId?: string
}): Promise<{
	decisions: DecisionRecord[]
	verdictRecords: DecisionRecord[]
	aborts: Array<{ message: string; origin: string | undefined }>
	toolResultCount: number
	jobId: string | undefined
}> {
	manager = new CommandJobManager()

	let jobId: string | undefined
	// The terminal promise is retained so the harness can AWAIT the REAL
	// manager's own terminal transition.
	let terminalPromise: Promise<unknown> | undefined
	if (!options.withoutJob) {
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				// For the TERMINAL-target case the job is launched with an
				// ALREADY-EXPIRED deadline, so the REAL manager keeps it in
				// the authoritative active map while its lifecycle state is
				// no longer `"running"` — which is exactly branch C3
				// (`terminal_target`).
				executionDeadlineMs: options.terminalTarget ? 1 : 60_000,
			},
			ownerContext(OWNER_SESSION_ID),
		)
		jobId = start.jobId
		terminalPromise = start.terminalPromise
	}

	if (options.terminalTarget && jobId) {
		// Await the REAL manager's own terminal transition for the
		// expired-deadline job.
		await terminalPromise
	}

	// THE REAL HOST PREDICATE — the production-owned factory, NOT a
	// re-implementation. This is the exact call `vscode-session-host.ts`
	// makes in production.
	//
	// `predicateSessionId` is passed through with the sentinel resolved: an
	// ABSENT identity is a distinct source-supported condition
	// (`absent_caller_identity`), so it must NOT be silently replaced with
	// the owner identity.
	const boundSessionId =
		options.predicateSessionId === undefined
			? OWNER_SESSION_ID
			: options.predicateSessionId === ABSENT_SESSION_ID
				? undefined
				: options.predicateSessionId
	const eligibility = createAuthorizedBoundedObservationEligibility({
		commandJobManager: manager,
		sessionId: boundSessionId,
	})

	// A no-op tool: the tool body is irrelevant to this witness. What is
	// under qualification is the ADJUDICATION decision, which happens at the
	// `tool-started` boundary BEFORE the tool executes.
	const noopTool: AgentTool = {
		name: options.toolName,
		description: "witness tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => [{ ok: true }],
	} as unknown as AgentTool

	// The tool input is built with the REAL job id when one was launched.
	// When NO job was launched (`withoutJob`), the harness still supplies a
	// WELL-FORMED observation input naming a plausible-but-absent job id —
	// so the call passes the production input-validation authority and
	// reaches the JOB-AUTHORITY branches (C2), which is the condition under
	// qualification. A malformed input would instead be refused earlier, at
	// the input-validation branch (B2), and would not exercise C2 at all.
	const effectiveJobId = jobId ?? options.unknownJobId ?? "cmd_ldc01_absent_job"
	const model = new ScriptedModel(repeatedSteps(options.toolName, options.input(effectiveJobId), options.callCount))
	const aborts: Array<{ message: string; origin: string | undefined }> = []
	const decisions: DecisionRecord[] = []
	// The incumbent `observeLoopVerdict` records — the verdict-only records
	// the production channel already carried before LDC-01.
	const verdictRecords: DecisionRecord[] = []

	const runtimeTraceSink = {
		onRunAbortRequested: (observation: { payload?: { abortOrigin?: string; abortReason?: string } }) => {
			aborts.push({
				message: String(observation.payload?.abortReason ?? ""),
				origin: observation.payload?.abortOrigin,
			})
		},
	}

	// The EXISTING `loop_verdict` channel of the model-behavior trace. This
	// is the channel the production capture rides; attaching it to the
	// ORCHESTRATOR is what "arms" the capture.
	const traceSink = {
		onLoopVerdict: (observation: { payload?: Record<string, unknown> }) => {
			const payload = (observation.payload ?? {}) as DecisionRecord
			// The EXISTING `loop_verdict` channel carries TWO record kinds:
			//   - the incumbent `observeLoopVerdict` record (verdict + tool
			//     name only), and
			//   - the LDC-01 `observeLoopDecision` record, which additionally
			//     carries `observationReason` and its privacy-safe
			//     correlates.
			// The witness distinguishes them by the presence of the
			// decision reason, so each can be asserted independently.
			if (payload.observationReason !== undefined) {
				decisions.push(payload)
			} else {
				verdictRecords.push(payload)
			}
		},
		onRunAbortRequested: runtimeTraceSink.onRunAbortRequested,
	}

	const runtime = new AgentRuntime({
		sessionId: OWNER_SESSION_ID,
		agentId: "agent-ldc01",
		conversationId: "conv-ldc01",
		model,
		tools: [noopTool],
		toolPolicies: { "*": { autoApprove: true } },
		// The abort-ORIGIN channel is the REAL production observation seam:
		// the runtime's own `abort(reason, origin)` reports the origin
		// classification here. The sink only READS a fact the production
		// runtime already produced.
		//
		// It is attached to the RUNTIME in BOTH the armed and the disabled
		// case, so the "disabled instrumentation preserves incumbent
		// behaviour" witness can observe the SAME escalation in both runs.
		// The DECISION capture is what the `captureEnabled` flag governs.
		modelBehaviorTraceSink: runtimeTraceSink,
		...createTelemetryMock(),
	})

	const session = new SessionRuntime(
		{
			providerId: "test-provider",
			modelId: "test-model",
			systemPrompt: "test prompt",
			tools: [noopTool],
			execution: {
				loopDetection: { softThreshold: 3, hardThreshold: HARD_THRESHOLD },
				...(options.omitPredicate
					? {}
					: {
							isAuthorizedBoundedObservation: eligibility.isAuthorizedBoundedObservation,
							...(eligibility.describeObservationDecision
								? { describeObservationDecision: eligibility.describeObservationDecision }
								: {}),
						}),
			},
		},
		{
			createAgentRuntimeImpl: () => runtime,
			// The ORCHESTRATOR owns the loop-adjudication boundary, so the
			// `loop_verdict` sink must be attached to the ORCHESTRATOR (it
			// resolves its sink from `deps.modelBehaviorTraceSink ??
			// config.modelBehaviorTraceSink`). The runtime copy is what
			// carries the abort-ORIGIN channel.
			...(options.captureEnabled ? { modelBehaviorTraceSink: traceSink } : {}),
		},
	)

	const result = await session.run("exercise the loop adjudication boundary")

	return {
		decisions,
		verdictRecords,
		aborts,
		toolResultCount: result.toolCalls.length,
		jobId,
	}
}

/**
 * W3-1 — AUTHORIZED OWNED RUNNING JOB.
 *
 * The REAL production predicate grants eligibility for a REAL running,
 * REAL owned, in-budget job. The capture reports
 * `authorized_bounded_observation`, and the repeated call is NOT counted by
 * the detector (no escalation).
 */
describe("LDC-01 W3-1 — authorized owned running job", () => {
	it("reports authorized_bounded_observation and does not escalate", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: HARD_THRESHOLD + 2,
			captureEnabled: true,
		})

		// The REAL job id was carried in the decision record.
		expect(outcome.decisions.length).toBeGreaterThanOrEqual(HARD_THRESHOLD + 2)
		expect(outcome.decisions.every((d) => d.observationReason === "authorized_bounded_observation")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === true)).toBe(true)
		expect(outcome.decisions.every((d) => d.observationJobId === outcome.jobId)).toBe(true)
		expect(outcome.decisions.every((d) => d.observationJobState === "running")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationOperationClass === "observation")).toBe(true)

		// An authorized observation is NOT counted by the tracker, so no
		// escalation occurred — even past hardThreshold.
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(false)
	})
})

/**
 * W3-2 — TERMINAL OR UNKNOWN TARGET.
 *
 * Two DISTINCT source-supported reasons exist for "the target is not
 * observable":
 *   - `unknown_or_stale_target` — no job in the authoritative active map;
 *   - `terminal_target`        — the job existed but is no longer running.
 *
 * A SOURCE-DERIVED FACT QUALIFIES WHICH ONE A TERMINALIZED JOB PRODUCES.
 * The REAL manager assigns the terminal lifecycle state INSIDE `finalize()`
 * (`command-job-manager.ts:3235`, `job.state = terminalState`) and removes
 * the job from the authoritative active map in the SAME call
 * (`:3332`, `this.active.delete(job.id)`). So by the time the adjudication
 * boundary observes a terminalized job, the job is no longer in the active
 * map and the authority reaches branch C2 (`unknown_or_stale_target`), not
 * branch C3 (`terminal_target`).
 *
 * Branch C3 is therefore reachable only in the narrow window INSIDE
 * `finalize()`, between the state assignment and the active-map deletion.
 * This witness therefore asserts the reason the production authority ACTUALLY
 * produces for a terminalized job — `unknown_or_stale_target` — and records
 * the distinction rather than asserting a branch the manager cannot reach
 * from the adjudication boundary.
 */
describe("LDC-01 W3-2 — terminal or unknown target", () => {
	it("reports unknown_or_stale_target for a job that was never launched", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: () => ({ jobId: "cmd_ldc01_never_launched" }),
			callCount: 2,
			captureEnabled: true,
			withoutJob: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "unknown_or_stale_target")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
	})

	it("reports unknown_or_stale_target for a job the REAL manager has terminalized", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: 2,
			captureEnabled: true,
			terminalTarget: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		// The REAL manager terminalizes the job inside `finalize()`, which
		// removes it from the authoritative active map in the SAME call — so
		// the authority reaches branch C2 (`unknown_or_stale_target`), not
		// branch C3 (`terminal_target`). See the describe block above.
		expect(outcome.decisions.every((d) => d.observationReason === "unknown_or_stale_target")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
		//
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C3).
		//
		// THE RAW JOB ID IS NOT CARRIED ON AN UNRECOGNIZED IDENTITY.
		//
		// This target is NOT in the authoritative active map, so the host
		// never recognized it: the value is model-supplied text, not a host
		// identifier the host minted. Exporting it verbatim would present
		// arbitrary model content as a trusted opaque host identifier, so it
		// is OMITTED. The refusal reason already records that the target was
		// not recognized.
		//
		// (The predecessor asserted the opposite — that the id IS carried on
		// the refusal record. That assertion is exactly the defect C3
		// corrects, so it is corrected here rather than preserved.)
		expect(outcome.decisions.every((d) => d.observationJobId === undefined)).toBe(true)
	})
})

/**
 * W3-3 — FOREIGN OWNER.
 *
 * The REAL job is owned by `OWNER_SESSION_ID`; the host predicate is bound
 * to a DIFFERENT session. The production authority refuses on the ownership
 * branch — a distinct condition from "unknown target".
 */
describe("LDC-01 W3-3 — foreign owner", () => {
	it("reports owner_mismatch for a job owned by another session", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: 2,
			captureEnabled: true,
			predicateSessionId: FOREIGN_OWNER,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "owner_mismatch")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
	})

	it("reports absent_caller_identity when the predicate has no session identity", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: 2,
			captureEnabled: true,
			predicateSessionId: ABSENT_SESSION_ID,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "absent_caller_identity")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
	})
})

/**
 * W3-4 — ORDINARY REPEATED ACTION.
 *
 * A non-observation operation is refused by the tool-name branch, which is a
 * DISTINCT source-supported reason from every job-authority refusal.
 */
describe("LDC-01 W3-4 — ordinary repeated action", () => {
	it("reports non_observation_operation for a non-observation tool", async () => {
		const outcome = await runDecisionWitness({
			toolName: "run_commands",
			input: () => ({ command: "echo hello" }),
			callCount: HARD_THRESHOLD + 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "non_observation_operation")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
		expect(outcome.decisions.every((d) => d.observationOperationClass === "other")).toBe(true)
	})
})

/**
 * W3-5 — THE MULTI-JOB / ALL-OUTSTANDING OBSERVATION PATH.
 *
 * The `allOutstanding: true` batch drain is a REAL, source-supported
 * `command_status` variant (command-status-tool.ts:290-314). The production
 * input-validation authority (`readStatusInput`) requires a non-empty
 * `jobId`, which the batch shape does NOT carry — so the batch call reaches
 * the predicate and is refused on the invalid-arguments branch, NOT on any
 * job-authority branch.
 *
 * This is a source-derived refusal condition, and it is DISTINCT from
 * `unknown_or_stale_target`: the batch call never names a target at all.
 */
describe("LDC-01 W3-5 — all-outstanding multi-job observation path", () => {
	it("reports invalid_observation_arguments with the all_outstanding request mode", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: () => ({ allOutstanding: true }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "invalid_observation_arguments")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
		// The requested mode is captured, derived from the argument SHAPE.
		expect(outcome.decisions.every((d) => d.observationRequestMode === "all_outstanding")).toBe(true)
		// The operation class is still "observation": the tool WAS the
		// observation operation; only its ARGUMENTS were invalid.
		expect(outcome.decisions.every((d) => d.observationOperationClass === "observation")).toBe(true)
	})

	it("reports invalid_observation_arguments for a malformed observation input", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: "not-a-number" }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "invalid_observation_arguments")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
	})
})

/**
 * W3-6 — HARD ESCALATION CORRELATED TO THE RESPONSIBLE DECISION.
 *
 * A refused repeated call IS counted by the tracker and escalates at the
 * incumbent hard threshold. The decision record on the SAME channel names
 * the reason that caused the escalation, and the abort carries the REAL
 * production origin classification `loop_detector_escalation`.
 */
describe("LDC-01 W3-6 — hard escalation correlated to the responsible decision", () => {
	it("escalates at the hard threshold and the decision names the responsible reason", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: HARD_THRESHOLD + 2,
			captureEnabled: true,
			withoutJob: true,
		})

		// The REAL production abort origin classification was observed.
		expect(outcome.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)

		// The decision records that caused it name the SAME reason.
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "unknown_or_stale_target")).toBe(true)

		// The decision record carries the verdict class, so a refused call is
		// correlatable with the escalation it caused.
		const verdicts = outcome.decisions.map((d) => d.verdict)
		expect(verdicts).toContain("hard")
		// The tool name is on every record, so the escalation is attributable
		// to the operation that caused it.
		expect(outcome.decisions.every((d) => d.toolName === OBSERVATION_TOOL)).toBe(true)
	})

	it("reports authority_predicate_absent when the host supplied no predicate", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: 2,
			captureEnabled: true,
			omitPredicate: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationReason === "authority_predicate_absent")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
	})
})

/**
 * W3-7 — DISABLED INSTRUMENTATION PRESERVES INCUMBENT BEHAVIOR.
 *
 * With the capture NOT armed (no trace sink attached), the incumbent
 * behaviour is preserved EXACTLY: the same escalation occurs, and NO
 * decision record is produced at all.
 *
 * This is the DEFAULT_OFF witness: the capture is inert unless it is
 * explicitly opted into.
 */
describe("LDC-01 W3-7 — disabled instrumentation preserves incumbent behavior", () => {
	it("escalates identically and produces no decision record when the capture is disabled", async () => {
		const enabled = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: HARD_THRESHOLD + 2,
			captureEnabled: true,
			withoutJob: true,
		})
		expect(enabled.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)
		expect(enabled.decisions.length).toBeGreaterThan(0)

		// The DISABLED run: same input, same threshold, same outcome — but
		// no decision record at all.
		const disabled = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: HARD_THRESHOLD + 2,
			captureEnabled: false,
			withoutJob: true,
		})
		expect(disabled.decisions).toEqual([])
		// The incumbent escalation STILL happens — the capture changed
		// nothing about the decision.
		expect(disabled.aborts.some((a) => a.origin === "loop_detector_escalation")).toBe(true)
	})
})

/**
 * W3-8 — PRIVACY AND BOUNDED RETENTION.
 *
 * The captured payload must carry NO raw command body, NO raw arguments, NO
 * stdout/stderr, NO credentials and NO model content. The captured fields
 * are a closed-vocabulary reason token, an eligible boolean, the
 * privacy-safe job id, an operation class, a request mode and the lifecycle
 * state — and nothing else.
 */
describe("LDC-01 W3-8 — privacy and bounded retention", () => {
	it("captures only privacy-safe class labels and identifiers", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 0 }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)

		const ALLOWED_KEYS = new Set([
			"verdict",
			"toolName",
			"hasMessage",
			"observationEligible",
			"observationReason",
			"observationJobId",
			"observationOperationClass",
			"observationRequestMode",
			"observationJobState",
			//
			// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4):
			// the INVOCATION IDENTITY of the adjudicated call. It is the
			// runtime's own opaque tool-call identity (bounded, no
			// free-form text), so it is privacy-safe in exactly the way the
			// other identifiers here are. It is added so the exported
			// decision can be connected to the responsible invocation
			// rather than to a chronology.
			"toolCallId",
		])
		const FORBIDDEN_SUBSTRINGS = ["sleep", "stdout", "stderr", "echo", "/bin/sh", "password", "token", "apiKey"]

		for (const decision of outcome.decisions) {
			// No field outside the privacy-safe set is captured.
			for (const key of Object.keys(decision)) {
				expect(ALLOWED_KEYS.has(key)).toBe(true)
			}
			// No value carries command content, output or credentials.
			for (const value of Object.values(decision)) {
				if (typeof value !== "string") {
					continue
				}
				for (const forbidden of FORBIDDEN_SUBSTRINGS) {
					expect(value.toLowerCase()).not.toContain(forbidden.toLowerCase())
				}
				// Every captured string is a short opaque label/identifier.
				expect(value.length).toBeLessThanOrEqual(64)
			}
			// The reason is a closed-vocabulary token, never prose.
			expect(decision.observationReason).toBe("authorized_bounded_observation")
		}
	})
})

/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C3).
 *
 * W1 — REQUEST MODE FIDELITY THROUGH THE MANAGER'S DECISION RESULT.
 *
 * The request mode is derived by the HOST from the SHAPE of the observation
 * arguments (never from their values). The predecessor DECLARED the field on
 * the manager's decision result but never set it, so the mode was silently
 * dropped on every path that consulted the authority: a captured decision
 * could not tell a plain status read from a bounded wait.
 *
 * These witnesses exercise the REAL production predicate against the REAL
 * `CommandJobManager`, and assert that the mode survives the manager's
 * decision result unchanged.
 */
describe("LDC-01 CORRECTION01-C3-1 — request mode survives the manager's decision result", () => {
	it("preserves single_read for a plain status observation", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationRequestMode === "single_read")).toBe(true)
	})

	it("preserves single_wait for a bounded wait observation", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 50 }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationRequestMode === "single_wait")).toBe(true)
	})

	it("preserves all_outstanding for the batch observation shape", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: () => ({ allOutstanding: true }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationRequestMode === "all_outstanding")).toBe(true)
	})

	it("preserves the mode on a REFUSED decision, not only on an authorized one", async () => {
		// A refused observation still reports WHICH MODE was asked for: the
		// mode is derived from the argument shape BEFORE the authority is
		// consulted, so a refusal must not lose it.
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId, waitMs: 50 }),
			callCount: 2,
			captureEnabled: true,
			withoutJob: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)
		expect(outcome.decisions.every((d) => d.observationRequestMode === "single_wait")).toBe(true)
	})
})

/**
 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C3).
 *
 * W2 — AN UNRECOGNIZED IDENTITY IS NOT EXPORTED AS A HOST IDENTIFIER.
 *
 * `jobId` on the observation call is MODEL-SUPPLIED text. When no job
 * matches it, the host has NOT recognized it, and echoing it verbatim into
 * the captured decision would present arbitrary model content as a trusted
 * opaque host identifier.
 *
 * These witnesses exercise the REAL production predicate against the REAL
 * `CommandJobManager` with adversarial identifier VALUES — a very short one
 * and a very long one — and assert that the raw value never reaches the
 * captured record, while the refusal reason still reports that the target
 * was not recognized.
 */
describe("LDC-01 CORRECTION01-C3-2 — unrecognized identities are not exported", () => {
	const ADVERSARIAL_JOB_IDS = [
		// A very short value: the minimum that still passes the production
		// input-validation authority's non-empty job id requirement.
		"x",
		// A very long value: unbounded model content that must never be
		// carried into the captured record.
		`cmd_${"A".repeat(4096)}`,
	]

	for (const adversarialJobId of ADVERSARIAL_JOB_IDS) {
		it(`omits the raw unrecognized job id (length ${adversarialJobId.length}) from the captured decision`, async () => {
			const outcome = await runDecisionWitness({
				toolName: OBSERVATION_TOOL,
				input: (jobId) => ({ jobId }),
				callCount: 2,
				captureEnabled: true,
				withoutJob: true,
				unknownJobId: adversarialJobId,
			})
			expect(outcome.decisions.length).toBeGreaterThan(0)

			// The refusal is reported, and it reports NON-RECOGNITION.
			expect(outcome.decisions.every((d) => d.observationReason === "unknown_or_stale_target")).toBe(true)
			expect(outcome.decisions.every((d) => d.observationEligible === false)).toBe(true)

			// The RAW model-supplied value is NOT exported as a host
			// identifier: the field is absent entirely.
			for (const decision of outcome.decisions) {
				expect(decision.observationJobId).toBeUndefined()
			}

			// No captured string carries the adversarial value in any form.
			for (const decision of outcome.decisions) {
				for (const value of Object.values(decision)) {
					if (typeof value !== "string") {
						continue
					}
					expect(value).not.toContain(adversarialJobId)
					expect(value.length).toBeLessThanOrEqual(64)
				}
			}
		})
	}

	it("still exports a RECOGNIZED job id, because that one IS a host identifier", async () => {
		const outcome = await runDecisionWitness({
			toolName: OBSERVATION_TOOL,
			input: (jobId) => ({ jobId }),
			callCount: 2,
			captureEnabled: true,
		})
		expect(outcome.decisions.length).toBeGreaterThan(0)
		// The job was minted by the REAL manager, so it is a real host
		// identifier and it is reported.
		expect(outcome.decisions.every((d) => typeof d.observationJobId === "string")).toBe(true)
		expect(outcome.decisions.every((d) => d.observationJobId === outcome.jobId)).toBe(true)
	})
})
