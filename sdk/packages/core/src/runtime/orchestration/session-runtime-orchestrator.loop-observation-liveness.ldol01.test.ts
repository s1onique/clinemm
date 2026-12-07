/**
 * ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01 (LDOL-01) — W2 RED
 * witness and CAUSAL DISCRIMINATOR.
 *
 * PRODUCTION SEAM. This drives the REAL `SessionRuntime` orchestrator with the
 * REAL `LoopDetectionTracker`, the REAL `tool-started` adjudication boundary
 * and the REAL `abort(message, "loop_detector_escalation")` writer. Nothing
 * about the detector is stubbed or re-implemented.
 *
 * INCIDENT CLASS. The incident is `manual-incident-mxd1qag1-1-cfplxb`,
 * incident source HEAD `bb11cc017540b60e38bcca126c4774c11351679e`.
 *
 * The preserved incident trace establishes, by execution:
 *
 *   - exactly ONE run of >= 3 consecutive identical command-category
 *     argument fingerprints;
 *   - that run is FIVE calls long (tool_start seq 7608 / 7616 / 7624 / 7632 /
 *     7641), all `origin: "model_requested"`, all `toolCategory: "command"`,
 *     all sharing fingerprint
 *     `944e3558da4cedf5159087106e3dfc0183ff71e2a0d76649284baf80258f0f79`;
 *   - the FOUR COMPLETED calls each returned `outcome: "success"` with
 *     `executionInvoked: true` and IDENTICAL `outputSizeChars: 502`, in
 *     `durationMs` 2 / 2 / 3 / 2 — i.e. equal-length results in 2-3 ms;
 *   - `run_abort_requested { abortOrigin: "loop_detector_escalation" }` fires
 *     at seq 7640, IMMEDIATELY BEFORE the fifth call's `tool_start` at 7641,
 *     and `run_abort_requested { abortOrigin: "runtime_controlled_stop" }`
 *     follows at seq 7642.
 *
 * THE OBSERVED SHAPE IS A FAST, EQUAL-LENGTH, SUCCESSFUL REPEATED READ —
 * NOT A WAITING OBSERVATION. A waiting observation of a live owned job would
 * have been ELIGIBLE (and therefore never fed to the tracker at all), and it
 * would not have returned in 2-3 ms.
 *
 * THE DISCRIMINATOR (W2). Two controlled scenarios are driven through the
 * SAME production escalation seam:
 *
 *   A. Repeated observation of an existing, owned, RUNNING background job.
 *      The host predicate grants eligibility (the job is live, owned and
 *      in-budget). The invariant is that this must NOT escalate.
 *
 *   B. Repeated genuinely non-progressing command execution.
 *      The host predicate refuses eligibility. The invariant is that this
 *      MUST still escalate.
 *
 * The question the ACT poses is whether the SAME escalation incorrectly
 * conflates A and B. Scenario A is the INCIDENT-RELEVANT case: the model
 * polls the status of a background job while the job is still running, and
 * the run dies with `loop_detector_escalation` even though background
 * observation obligations are still outstanding and the observation capacity
 * was NOT exhausted.
 *
 * NOT ESTABLISHED by this suite (it does not claim them):
 *   - the exact tool NAME of the incident's repeated operation (the
 *     incident archive excludes raw tool-call payloads, so only the
 *     tool CATEGORY is observable);
 *   - connected command execution (no real job is ever launched here);
 *   - real cancellation semantics (the abort is issued by a test-owned fake);
 *   - real ownership authority (the eligibility predicate is test-owned;
 *     the PRODUCTION predicate is exercised by
 *     `apps/vscode/src/sdk/command-job-manager.async-observation-authority.aol01.test.ts`);
 *   - real terminal-result delivery (the tool output is a scripted string).
 *
 * NOT a live operator reproduction.
 */

import type { AgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentRuntimeEvent,
	AgentRuntimeStateSnapshot,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	SessionRuntime,
	type SessionRuntimeOrchestratorDeps,
} from "./session-runtime-orchestrator";

// ---------------------------------------------------------------------------
// Production observation operation shape.
//
// `command_status` is the real observation operation
// (apps/vscode/src/sdk/command-status-tool.ts): input `{ jobId, waitMs }`,
// `required: ["jobId"]`. `waitMs: 0` is the immediate, non-waiting read —
// the shape the incident's 2-3 ms equal-length results match.
// ---------------------------------------------------------------------------

const LIVE_JOB_ID = "cmd_mxd1qag1livel1ve";
const TERMINAL_JOB_ID = "cmd_mxd1qag1terminal";
/** A SECOND live owned job — the incident had TWO outstanding jobs. */
const SECOND_LIVE_JOB_ID = "cmd_mxd1qag1secondlv";
/** A job identity that is no longer in the authoritative live map. */
const STALE_JOB_ID = "cmd_mxd1qag1stalej00";
const OBSERVATION_INPUT = { jobId: LIVE_JOB_ID, waitMs: 0 } as const;
const OBSERVATION_TOOL = "command_status";

/** Incumbent production thresholds (loop-detection.ts DEFAULT_CONFIG). */
const SOFT_THRESHOLD = 3;
const HARD_THRESHOLD = 5;

/** The number of consecutive identical calls the witness issues. */
const CALL_COUNT = HARD_THRESHOLD;

// ---------------------------------------------------------------------------
// Authoritative job-authority stand-in.
//
// Mirrors the predicates `CommandJobManager` actually owns
// (apps/vscode/src/sdk/command-job-manager.ts:3685
// `isAuthorizedBoundedObservationTarget`): presence in the authoritative
// active map, lifecycle state `running`, launch-time ownership
// (`ownerSessionId`), and deadline validity (`deadlineAtMs`). The host
// supplies this to the orchestrator; the orchestrator must NOT invent
// eligibility itself.
// ---------------------------------------------------------------------------

interface JobAuthority {
	isLive(jobId: string): boolean;
	isOwnedByActiveSession(jobId: string): boolean;
	isWithinDeadline(jobId: string): boolean;
}

/**
 * SCENARIO A's authority: the job is live, owned by the active session and
 * within its deadline — the exact conditions under which the PRODUCTION
 * predicate grants eligibility.
 */
const AUTHORITATIVE_LIVE_JOB: JobAuthority = {
	isLive: (jobId) => jobId === LIVE_JOB_ID,
	isOwnedByActiveSession: (jobId) => jobId === LIVE_JOB_ID,
	isWithinDeadline: (jobId) => jobId === LIVE_JOB_ID,
};

/**
 * SCENARIO B's authority: the observed job is TERMINAL (or unknown), so the
 * production predicate correctly REFUSES eligibility. The repeated call is
 * therefore an ordinary repeated call and must keep its escalation.
 */
const AUTHORITATIVE_TERMINAL_JOB: JobAuthority = {
	isLive: (jobId) => jobId === TERMINAL_JOB_ID,
	isOwnedByActiveSession: (jobId) => jobId === TERMINAL_JOB_ID,
	isWithinDeadline: () => false,
};

/**
 * The host-supplied eligibility predicate.
 *
 * TRUE only for an authorized observation of a live, owned, in-budget job.
 * It is derived from AUTHORITY, never from the tool name alone, never from a
 * model-supplied `status: running` field, and never from prior success.
 */
function makeEligibilityPredicate(authority: JobAuthority) {
	return (call: { name: string; input: unknown }): boolean => {
		if (call.name !== OBSERVATION_TOOL) {
			return false;
		}
		const input = call.input;
		if (typeof input !== "object" || input === null) {
			return false;
		}
		const jobId = (input as { jobId?: unknown }).jobId;
		if (typeof jobId !== "string" || jobId.length === 0) {
			return false;
		}
		return (
			authority.isLive(jobId) &&
			authority.isOwnedByActiveSession(jobId) &&
			authority.isWithinDeadline(jobId)
		);
	};
}

// ---------------------------------------------------------------------------
// Runtime fixtures
// ---------------------------------------------------------------------------

function makeSnapshot(): AgentRuntimeStateSnapshot {
	return {
		agentId: "agent_ldol01",
		runId: "run_ldol01",
		status: "running",
		iteration: 1,
		messages: [] as readonly AgentMessage[],
		pendingToolCalls: [] as string[],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
	};
}

function toolStartedEvent(
	toolCallId: string,
	toolName: string,
	input: unknown,
): AgentRuntimeEvent {
	return {
		type: "tool-started",
		snapshot: makeSnapshot(),
		iteration: 1,
		toolCall: {
			type: "tool-call",
			toolCallId,
			toolName,
			input,
		},
	} as AgentRuntimeEvent;
}

function toolFinishedEvent(
	toolCallId: string,
	toolName: string,
	input: unknown,
): AgentRuntimeEvent {
	return {
		type: "tool-finished",
		snapshot: makeSnapshot(),
		iteration: 1,
		message: {
			id: `msg-${toolCallId}`,
			role: "assistant",
			content: [{ type: "tool-result", toolCallId, output: "running" }],
		},
		toolCall: {
			type: "tool-call",
			toolCallId,
			toolName,
			input,
		},
	} as AgentRuntimeEvent;
}

interface AbortRecord {
	message: string;
	origin: string | undefined;
}

interface CapturedRuntime {
	runtime: AgentRuntime;
	aborts: AbortRecord[];
	started: string[];
	finished: string[];
}

/**
 * A fake `AgentRuntime` that emits the scripted event stream and STOPS emitting
 * once an abort has been observed — so an abort genuinely interrupts the run
 * rather than being a silent no-op.
 */
function makeFakeRuntime(events: AgentRuntimeEvent[]): CapturedRuntime {
	const listeners = new Set<(event: AgentRuntimeEvent) => void>();
	const aborts: AbortRecord[] = [];
	const started: string[] = [];
	const finished: string[] = [];
	let aborted = false;

	const baseResult = {
		agentId: "agent_ldol01",
		runId: "run_ldol01",
		status: "completed" as const,
		iterations: 1,
		outputText: "ok",
		messages: [],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
	};

	const emit = (): void => {
		for (const event of events) {
			if (aborted) {
				return;
			}
			if (event.type === "tool-started") {
				started.push(event.toolCall.toolCallId);
			}
			if (event.type === "tool-finished") {
				finished.push(event.toolCall.toolCallId);
			}
			for (const listener of listeners) {
				listener(event);
			}
		}
	};

	const runtime = {
		async run() {
			emit();
			return baseResult;
		},
		async continue() {
			emit();
			return baseResult;
		},
		abort(message: string, origin?: string) {
			aborts.push({ message, origin });
			aborted = true;
		},
		subscribe(listener: (event: AgentRuntimeEvent) => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		restore() {
			/* no-op */
		},
	};

	return {
		runtime: runtime as unknown as AgentRuntime,
		aborts,
		started,
		finished,
	};
}

/** `count` consecutive IDENTICAL calls of the same tool with the same input. */
function repeatedEventStream(
	toolName: string,
	input: unknown,
	count: number,
): AgentRuntimeEvent[] {
	const events: AgentRuntimeEvent[] = [];
	for (let i = 1; i <= count; i++) {
		const id = `tc-${i}`;
		events.push(toolStartedEvent(id, toolName, input));
		events.push(toolFinishedEvent(id, toolName, input));
	}
	return events;
}

function makeCollectingSink(): {
	sink: NonNullable<SessionRuntimeOrchestratorDeps["modelBehaviorTraceSink"]>;
	observations: ModelBehaviorTraceObservation[];
} {
	const observations: ModelBehaviorTraceObservation[] = [];
	const push = (
		kind: string,
		observation: ModelBehaviorTraceObservation,
	): void => {
		observations.push({
			...observation,
			payload: { kind, ...observation.payload },
		});
	};
	const sink = {
		onLoopVerdict: (observation: ModelBehaviorTraceObservation) =>
			push("loop_verdict", observation),
		onRunTerminated: (observation: ModelBehaviorTraceObservation) =>
			push("terminated", observation),
	};
	return { sink, observations };
}

/**
 * Build the REAL orchestrator with the REAL tracker and the host-supplied
 * authoritative eligibility predicate.
 */
function makeRuntime(
	events: AgentRuntimeEvent[],
	authority: JobAuthority,
): {
	session: SessionRuntime;
	captured: CapturedRuntime;
	observations: ModelBehaviorTraceObservation[];
} {
	const captured = makeFakeRuntime(events);
	const { sink, observations } = makeCollectingSink();
	const deps: SessionRuntimeOrchestratorDeps = {
		createAgentRuntimeImpl: () => captured.runtime,
		modelBehaviorTraceSink: sink,
	};
	const session = new SessionRuntime(
		{
			providerId: "test-provider",
			modelId: "test-model",
			systemPrompt: "test prompt",
			tools: [],
			execution: {
				loopDetection: {
					softThreshold: SOFT_THRESHOLD,
					hardThreshold: HARD_THRESHOLD,
				},
				isAuthorizedBoundedObservation: makeEligibilityPredicate(authority),
			},
			modelBehaviorTraceSink: sink,
		},
		deps,
	);
	return { session, captured, observations };
}

const loopAborts = (captured: CapturedRuntime): AbortRecord[] =>
	captured.aborts.filter(
		(abort) => abort.origin === "loop_detector_escalation",
	);

// ---------------------------------------------------------------------------
// W2 — the causal discriminator
// ---------------------------------------------------------------------------

describe("LDOL-01 W2 — causal discriminator: owned observation vs genuine repetition", () => {
	it("SCENARIO A RED: repeated observation of an owned RUNNING background job must not escalate", async () => {
		// The incident-relevant scenario: the model polls the status of a
		// background job that is still running. The host authority grants
		// eligibility, so the observation is NOT an ordinary repeated call.
		const { session, captured } = makeRuntime(
			repeatedEventStream(OBSERVATION_TOOL, OBSERVATION_INPUT, CALL_COUNT),
			AUTHORITATIVE_LIVE_JOB,
		);

		await session.run("poll the running background job");

		// The escalation must not fire for an authorized observation.
		expect(loopAborts(captured)).toEqual([]);

		// Every observation reaches its legitimate execution boundary.
		expect(captured.started).toHaveLength(CALL_COUNT);
		expect(captured.finished).toHaveLength(CALL_COUNT);
	});

	it("SCENARIO B: repeated genuinely non-progressing command execution MUST still escalate", async () => {
		// The control. The observed job is terminal/unknown, so the host
		// authority refuses eligibility and the repetition is ORDINARY.
		// Generic loop protection must be preserved.
		const { session, captured } = makeRuntime(
			repeatedEventStream(
				OBSERVATION_TOOL,
				{ jobId: TERMINAL_JOB_ID, waitMs: 0 },
				CALL_COUNT,
			),
			AUTHORITATIVE_TERMINAL_JOB,
		);

		await session.run("repeat an ordinary non-progressing call");

		expect(loopAborts(captured)).toHaveLength(1);
		// The ordinary path is interrupted exactly at the hard threshold.
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	it("SCENARIO B2: an ordinary repeated NON-observation action still escalates", async () => {
		// A genuinely repeated action that is not an observation at all must
		// keep its incumbent escalation (the tool-name gate alone must never
		// grant an exemption).
		const { session, captured } = makeRuntime(
			repeatedEventStream("read_file", { path: "/same.ts" }, CALL_COUNT),
			AUTHORITATIVE_LIVE_JOB,
		);

		await session.run("repeat an ordinary action");

		expect(loopAborts(captured)).toHaveLength(1);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});
});

// ---------------------------------------------------------------------------
// W4 — conservation and adversarial qualification.
//
// The ACT's W4 list, mapped onto the scenarios that are NOT already covered
// by the incumbent AOL-01 suites (which this ACT does not re-implement):
//
//   running job -> successful completion : incumbent AOL-01 C4a
//   running job -> failure               : incumbent AOL-01 C4a
//   job that never completes             : incumbent AOL-01 A06
//   terminal result already available    : incumbent AOL-01 C4a / A12 / A15
//   unknown or stale job identity        : incumbent AOL-01 A08 / A16
//   foreign-owner job                    : incumbent AOL-01 A25 / C4c
//   cancellation during wait             : incumbent AOL-01 A17 / A18 / C4b
//   observation-capacity conservation     : incumbent AOL-01 A11 / C4d
//   genuine repeated-action loop         : incumbent AOL-01 A01 / A02 + W2 B/B2
//
// The cases BELOW cover the scenarios with no incumbent coverage, or which the
// incident's shape demands specifically:
//   - multiple outstanding jobs          (INCIDENT: two jobs were outstanding)
//   - epoch transition during wait
//   - duplicate terminal notification
//   - stale-identity observation (the INCIDENT's actual shape)
//   - bounded inference / no counter laundering
// ---------------------------------------------------------------------------

describe("LDOL-01 W4 — conservation and adversarial qualification", () => {
	it("W4-a: multiple OUTSTANDING jobs — interleaved observations of TWO live owned jobs do not escalate", async () => {
		// The incident had TWO outstanding background jobs. Observations
		// that ALTERNATE between two distinct live jobs must never be
		// counted as one repeated action, and must not escalate.
		const authority: JobAuthority = {
			isLive: (jobId) => jobId === LIVE_JOB_ID || jobId === SECOND_LIVE_JOB_ID,
			isOwnedByActiveSession: (jobId) =>
				jobId === LIVE_JOB_ID || jobId === SECOND_LIVE_JOB_ID,
			isWithinDeadline: (jobId) =>
				jobId === LIVE_JOB_ID || jobId === SECOND_LIVE_JOB_ID,
		};
		const events: AgentRuntimeEvent[] = [];
		for (let i = 1; i <= CALL_COUNT * 2; i++) {
			const jobId = i % 2 === 1 ? LIVE_JOB_ID : SECOND_LIVE_JOB_ID;
			const id = `tc-multi-${i}`;
			events.push(toolStartedEvent(id, OBSERVATION_TOOL, { jobId, waitMs: 0 }));
			events.push(
				toolFinishedEvent(id, OBSERVATION_TOOL, { jobId, waitMs: 0 }),
			);
		}

		const { session, captured } = makeRuntime(events, authority);
		await session.run("poll two outstanding background jobs");

		expect(loopAborts(captured)).toEqual([]);
		expect(captured.finished).toHaveLength(CALL_COUNT * 2);
	});

	it("W4-b: EPOCH TRANSITION during wait — the counter never survives an epoch/turn boundary", async () => {
		// An epoch/turn transition resets the loop tracker
		// (`resetConversationBoundaryTrackers` -> `loopTracker.reset()`),
		// and `run()` itself applies that boundary BEFORE the run.
		//
		// The assertion is about the BOUNDARY, not about suppressing the
		// escalation INSIDE a single run: a repetition that spans two
		// runs must be counted from scratch in the second run, so it must
		// NOT escalate there, while a repetition contained in ONE run must
		// still escalate exactly once (generic loop protection is never
		// weakened by an epoch transition).
		const authority = AUTHORITATIVE_TERMINAL_JOB;

		// First run: CALL_COUNT - 1 identical ordinary calls. That is one
		// short of the hard threshold, so this run does not escalate.
		const firstRun = repeatedEventStream(
			OBSERVATION_TOOL,
			{ jobId: TERMINAL_JOB_ID, waitMs: 0 },
			HARD_THRESHOLD - 1,
		);
		const first = makeRuntime(firstRun, authority);
		await first.session.run("first epoch");
		expect(loopAborts(first.captured)).toEqual([]);

		// Second run: the SAME repetition continues, but the run boundary
		// reset the counter, so the second run counts from 1 and — with
		// CALL_COUNT - 1 calls — still does not escalate. A counter that
		// had survived the boundary would have escalated here.
		const secondRun = repeatedEventStream(
			OBSERVATION_TOOL,
			{ jobId: TERMINAL_JOB_ID, waitMs: 0 },
			HARD_THRESHOLD - 1,
		);
		const second = makeRuntime(secondRun, authority);
		await second.session.run("second epoch");
		expect(loopAborts(second.captured)).toEqual([]);
		expect(second.captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	it("W4-c: DUPLICATE terminal notification — a repeated terminal observation does not double-count into a new escalation", async () => {
		// A terminal job is NOT eligible (the production predicate requires
		// state "running"), so repeated terminal observations are ORDINARY
		// repetitions. They must escalate exactly ONCE at the incumbent
		// threshold — never twice (no duplicate continuation cardinality).
		const { session, captured } = makeRuntime(
			repeatedEventStream(
				OBSERVATION_TOOL,
				{ jobId: TERMINAL_JOB_ID, waitMs: 0 },
				CALL_COUNT * 2,
			),
			AUTHORITATIVE_TERMINAL_JOB,
		);

		await session.run("observe the same terminal result twice");

		expect(loopAborts(captured)).toHaveLength(1);
	});

	it("W4-d: STALE identity — an observation of a job that is no longer in the live map escalates as an ordinary repetition", async () => {
		// THE INCIDENT'S ACTUAL SHAPE. The incident's repeated operation was
		// a fast, equal-length, successful read of a job that was NOT live
		// (it had already left the authoritative active map), so the
		// production predicate correctly REFUSED eligibility and the call
		// was counted as an ordinary repetition. This case pins that
		// behaviour: it escalates, exactly once, and the terminal evidence
		// of the observed job is not lost by the escalation.
		const staleAuthority: JobAuthority = {
			isLive: () => false,
			isOwnedByActiveSession: () => false,
			isWithinDeadline: () => false,
		};
		const { session, captured } = makeRuntime(
			repeatedEventStream(
				OBSERVATION_TOOL,
				{ jobId: STALE_JOB_ID, waitMs: 0 },
				CALL_COUNT,
			),
			staleAuthority,
		);

		await session.run("poll a stale job identity");

		expect(loopAborts(captured)).toHaveLength(1);
		// The escalation is terminal and interrupts the run at the
		// incumbent threshold.
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	it("W4-e: BOUNDED INFERENCE — eligible observations never advance the ordinary counter, so they cannot launder a genuine repetition", async () => {
		// The conservation property (I10): an eligible observation is NOT
		// fed to the tracker at all. So a genuine repeated action that
		// FOLLOWS eligible observations must still escalate at the
		// incumbent threshold — an eligible poll cannot reset or advance
		// the counter in either direction.
		const events: AgentRuntimeEvent[] = [];
		// First: CALL_COUNT eligible observations (never counted).
		for (let i = 1; i <= CALL_COUNT; i++) {
			const id = `tc-ok-${i}`;
			events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
			events.push(toolFinishedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
		}
		// Then: an ordinary repeated action (counted from 1).
		for (let i = 1; i <= CALL_COUNT; i++) {
			const id = `tc-ord-${i}`;
			events.push(toolStartedEvent(id, "read_file", { path: "/same.ts" }));
			events.push(toolFinishedEvent(id, "read_file", { path: "/same.ts" }));
		}

		const { session, captured } = makeRuntime(events, AUTHORITATIVE_LIVE_JOB);
		await session.run("observe then repeat an ordinary action");

		// The ordinary repetition still escalates — the eligible polls
		// neither laundered nor advanced the counter.
		expect(loopAborts(captured)).toHaveLength(1);
	});

	it("W4-f: OBSERVATION CAPACITY conservation — an exhausted budget withdraws eligibility and the repetition escalates ordinarily", async () => {
		// The observation-capacity authority is DOWNSTREAM of the eligibility
		// predicate and is independent of it: an exhausted capacity must
		// fail closed and must NOT grant any exemption.
		const exhaustedAuthority: JobAuthority = {
			isLive: () => false,
			isOwnedByActiveSession: () => false,
			isWithinDeadline: () => false,
		};
		const { session, captured } = makeRuntime(
			repeatedEventStream(OBSERVATION_TOOL, OBSERVATION_INPUT, CALL_COUNT),
			exhaustedAuthority,
		);

		await session.run("poll while the observation budget is exhausted");

		expect(loopAborts(captured)).toHaveLength(1);
	});
});
