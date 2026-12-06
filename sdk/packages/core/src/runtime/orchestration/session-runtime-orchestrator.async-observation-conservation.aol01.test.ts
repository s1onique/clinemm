/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — W4 conservation.
 *
 * PRODUCTION SEAM. Drives the REAL `SessionRuntime` orchestrator with the REAL
 * `LoopDetectionTracker`, the REAL `tool-started` adjudication boundary and the
 * REAL `abort(message, origin)` writer.
 *
 * This file supplies the W4.1 matrix rows the primary AOL-01 suite does not
 * already cover, and specifically the rows backing the REQUIRED W4 exit gates:
 *
 *   CANCELLATION_CONSERVED          -> A17, A18
 *   TERMINAL_OBSERVATION_CONSERVED  -> A13, A14
 *   OBSERVATION_AUTHORITY_CONSERVED -> A11, A16, A24, A25
 *   ORDINARY_LOOP_PROTECTION_CONSERVED -> A02
 *
 * READ THAT LIST AS A ROW INVENTORY, NOT AS A SET OF ESTABLISHED GATES.
 *
 * The four names above are the names of the REQUIRED W4 exit GATES. This
 * suite supplies MATRIX ROWS towards them, but — because it runs on a FAKE
 * `AgentRuntime` with a TEST-OWNED eligibility callback and a SIMULATED job
 * lifecycle — the rows it supplies establish ORCHESTRATION NON-INTERFERENCE
 * ONLY, at the level stated below. The gates themselves are established by
 * the CONNECTED suites, not by this one:
 *
 *   - CANCELLATION_CONSERVED          -> connected witness
 *     (apps/vscode/src/sdk/__tests__/async-observation-connected-witness.aol01.c24-c-bridge.test.ts)
 *   - TERMINAL_OBSERVATION_CONSERVED  -> connected witness (same file)
 *   - OBSERVATION_AUTHORITY_CONSERVED -> the production manager suite
 *     (apps/vscode/src/sdk/command-job-manager.async-observation-authority.aol01.test.ts)
 *   - ORDINARY_LOOP_PROTECTION_CONSERVED -> this suite DOES establish it at
 *     detector level: A02 shows the incumbent escalation is retained for an
 *     ordinary repeated FAILED action.
 *
 * EVIDENCE CLASSIFICATION (AOL-01 C1 CORRECTION-01).
 *
 * ESTABLISHED by this suite:
 *   LOOP_ADJUDICATION_CAUSALITY_ESTABLISHED
 *   — the adjudication outcome (eligible call bypasses the tracker; ineligible
 *   call accumulates the incumbent counters and escalates) is produced by the
 *   REAL `SessionRuntime` orchestrator with the REAL `LoopDetectionTracker`,
 *   the REAL `tool-started` boundary and the REAL abort writer.
 *
 * NOT ESTABLISHED by this suite (it does not claim them):
 *   - connected command execution: no real job is launched and no real
 *     `command_status` dispatch occurs. The tool RESULT is a scripted string
 *     (`"state: failed, exitCode: 2"`), NOT a retrieved terminal result, so
 *     A13/A14 assert ORCHESTRATION NON-INTERFERENCE only — they do NOT assert
 *     propagation of a production-retrieved status/exit code.
 *   - real cancellation: the abort originates from the test-owned fake runtime,
 *     not from a real runtime or job cancellation. A17 aborts BEFORE the run
 *     begins and A18 aborts from the test-owned fake; neither exercises a
 *     cancellation that occurs AFTER an observation has begun.
 *   - real ownership authority: the eligibility predicate is test-owned and
 *     the "lifecycle" is a mutable test object, not the production job
 *     authority. A24 is an UNCHANGED fixture lifecycle and therefore does NOT
 *     demonstrate a lifecycle TRANSITION; A25 exercises the predicate's
 *     revocation branch, not a production ownership transition.
 *   - observation-budget enforcement: `withinObservationBudget` is a test-only
 *     boolean. A11 demonstrates that ELIGIBILITY WITHDRAWS when that boolean is
 *     false; it does NOT establish where or how production conserves the
 *     observation budget.
 *   - TWL conservation and production race qualification: not exercised.
 *
 * This suite uses a FAKE `AgentRuntime` (scripted event emission), SCRIPTED tool
 * events, a TEST-OWNED eligibility callback, a SIMULATED job lifecycle and a
 * PREDETERMINED cancellation behaviour.
 *
 * NOT a live operator reproduction.
 */

import type { AgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentRuntimeEvent,
	AgentRuntimeStateSnapshot,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	SessionRuntime,
	type SessionRuntimeOrchestratorDeps,
} from "./session-runtime-orchestrator";

const LIVE_JOB_ID = "cmd_aol01_conservation";
const OBSERVATION_TOOL = "command_status";
const OBSERVATION_INPUT = { jobId: LIVE_JOB_ID, waitMs: 30000 } as const;

const SOFT_THRESHOLD = 3;
const HARD_THRESHOLD = 5;

function makeSnapshot(): AgentRuntimeStateSnapshot {
	return {
		agentId: "agent_aol01c",
		runId: "run_aol01c",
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
		toolCall: { type: "tool-call", toolCallId, toolName, input },
	} as AgentRuntimeEvent;
}

function toolFinishedEvent(
	toolCallId: string,
	toolName: string,
	output = "running",
): AgentRuntimeEvent {
	return {
		type: "tool-finished",
		snapshot: makeSnapshot(),
		iteration: 1,
		message: {
			id: `msg-${toolCallId}`,
			role: "assistant",
			content: [{ type: "tool-result", toolCallId, output }],
		},
		toolCall: {
			type: "tool-call",
			toolCallId,
			toolName,
			input: OBSERVATION_INPUT,
		},
	} as AgentRuntimeEvent;
}

interface AbortRecord {
	message: string;
	origin: string | undefined;
}

interface Captured {
	runtime: AgentRuntime;
	aborts: AbortRecord[];
	started: string[];
	finished: string[];
	/** Invoke the scripted stream again (overlapping/concurrent drive). */
	emit: () => void;
}

function makeFakeRuntime(events: AgentRuntimeEvent[]): Captured {
	const listeners = new Set<(event: AgentRuntimeEvent) => void>();
	const aborts: AbortRecord[] = [];
	const started: string[] = [];
	const finished: string[] = [];
	let aborted = false;

	const baseResult = {
		agentId: "agent_aol01c",
		runId: "run_aol01c",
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
			if (aborted) return;
			if (event.type === "tool-started") started.push(event.toolCall.toolCallId);
			if (event.type === "tool-finished") finished.push(event.toolCall.toolCallId);
			for (const listener of listeners) listener(event);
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

	return { runtime: runtime as unknown as AgentRuntime, aborts, started, finished, emit };
}

/** Mutable authoritative job lifecycle consulted by the host predicate. */
interface JobLifecycle {
	known: boolean;
	running: boolean;
	owned: boolean;
	withinDeadline: boolean;
	withinObservationBudget: boolean;
}

function makeEligibleLifecycle(): JobLifecycle {
	return {
		known: true,
		running: true,
		owned: true,
		withinDeadline: true,
		withinObservationBudget: true,
	};
}

/**
 * Build the REAL orchestrator with an authority-derived predicate consulting a
 * mutable lifecycle. Every predicate is answered by lifecycle authority — never
 * by the tool name alone, never by a model-supplied field.
 */
function makeRuntime(
	events: AgentRuntimeEvent[],
	lifecycle: JobLifecycle,
): { session: SessionRuntime; captured: Captured } {
	const captured = makeFakeRuntime(events);
	const deps: SessionRuntimeOrchestratorDeps = {
		createAgentRuntimeImpl: () => captured.runtime,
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
				isAuthorizedBoundedObservation: (call) => {
					if (call.name !== OBSERVATION_TOOL) return false;
					const input = call.input;
					if (typeof input !== "object" || input === null) return false;
					const jobId = (input as { jobId?: unknown }).jobId;
					if (typeof jobId !== "string" || jobId.length === 0) return false;
					if (jobId !== LIVE_JOB_ID) return false;
					return (
						lifecycle.known &&
						lifecycle.running &&
						lifecycle.owned &&
						lifecycle.withinDeadline &&
						lifecycle.withinObservationBudget
					);
				},
			},
		},
		deps,
	);
	return { session, captured };
}

/** N consecutive identical observation calls of the same job. */
function observationStream(count: number, output = "running"): AgentRuntimeEvent[] {
	const events: AgentRuntimeEvent[] = [];
	for (let i = 1; i <= count; i++) {
		const id = `tc-obs-${i}`;
		events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
		events.push(toolFinishedEvent(id, OBSERVATION_TOOL, output));
	}
	return events;
}

function ordinaryStream(count: number, output: string): AgentRuntimeEvent[] {
	const events: AgentRuntimeEvent[] = [];
	for (let i = 1; i <= count; i++) {
		const id = `tc-ord-${i}`;
		events.push(toolStartedEvent(id, "read_file", { path: "/same.ts" }));
		events.push(toolFinishedEvent(id, "read_file", output));
	}
	return events;
}

const loopAborts = (c: Captured): AbortRecord[] =>
	c.aborts.filter((a) => a.origin === "loop_detector_escalation");

describe("AOL-01 W4 — cancellation conservation", () => {
	/**
	 * A17 — explicit operator cancellation remains effective.
	 *
	 * The repair grants LOOP-TREATMENT ONLY and is consulted at adjudication
	 * only. An eligible observation must never intercept, delay or swallow an
	 * abort another authority legitimately authorized.
	 */
	it("A17: an operator cancel during an eligible observation sequence still aborts and stops the run", async () => {
		const captured = makeFakeRuntime(observationStream(HARD_THRESHOLD));
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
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
					// Every observation is eligible, so the ONLY thing that can
					// stop the run is the external cancel.
					isAuthorizedBoundedObservation: () => true,
				},
			},
			deps,
		);

		captured.runtime.abort("operator cancelled", "explicit_abort_request");

		await session.run("observe while the operator cancels");

		// The operator's abort is retained with its OWN origin — not rewritten
		// to a loop origin and not suppressed by observation eligibility.
		expect(captured.aborts.some((a) => a.origin === "explicit_abort_request")).toBe(true);
		// No loop-detector abort was fabricated.
		expect(loopAborts(captured)).toHaveLength(0);
		// Cancellation remained EFFECTIVE: nothing executed after the abort.
		expect(captured.started).toHaveLength(0);
	});

	/**
	 * A18 — cancellation DURING observation grants no unauthorized continuation.
	 *
	 * Eligibility established, then the operator cancels mid-sequence. The
	 * observation's loop treatment must not permit continuation past the cancel.
	 */
	it("A18: cancelling mid-sequence stops the run even though earlier observations were eligible", async () => {
		const captured = makeFakeRuntime(observationStream(HARD_THRESHOLD));
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
		};

		let adjudicated = 0;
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
					isAuthorizedBoundedObservation: () => {
						adjudicated += 1;
						// Cancel after the second observation is adjudicated.
						if (adjudicated === 2) {
							captured.runtime.abort("operator cancelled", "explicit_abort_request");
						}
						return true;
					},
				},
			},
			deps,
		);

		await session.run("observe, then get cancelled mid-sequence");

		expect(captured.aborts.some((a) => a.origin === "explicit_abort_request")).toBe(true);
		// No unauthorized continuation past the cancel.
		expect(captured.finished.length).toBeLessThan(HARD_THRESHOLD);
		// The cancel is not misattributed to the loop detector.
		expect(loopAborts(captured)).toHaveLength(0);
	});
});

describe("AOL-01 W4 — terminal observation conservation", () => {
	/**
	 * A13 — a terminal result carrying a NONZERO exit conserves the exact failure
	 * outcome. Eligibility never rewrites a terminal classification.
	 */
	it("A13: a terminal observation with a nonzero exit still executes and is not specially treated", async () => {
		const captured = makeFakeRuntime(
			observationStream(HARD_THRESHOLD, "state: failed, exitCode: 2"),
		);
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
		};
		let adjudications = 0;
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
					// Running for four polls, terminal from the fifth onward.
					isAuthorizedBoundedObservation: () => {
						adjudications += 1;
						return adjudications <= 4;
					},
				},
			},
			deps,
		);

		await session.run("observe running then a failed terminal");

		// The terminal observation executed: the agent obtains its legitimate
		// failure outcome rather than being blocked by the identical running polls.
		expect(captured.started).toHaveLength(HARD_THRESHOLD);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD);
		expect(loopAborts(captured)).toHaveLength(0);
	});

	/**
	 * A14 — a terminal result with a ZERO exit conserves the exact success
	 * outcome, identically to the failure case.
	 */
	it("A14: a terminal observation with a zero exit still executes and is not specially treated", async () => {
		const captured = makeFakeRuntime(
			observationStream(HARD_THRESHOLD, "state: completed, exitCode: 0"),
		);
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
		};
		let adjudications = 0;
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
					isAuthorizedBoundedObservation: () => {
						adjudications += 1;
						return adjudications <= 4;
					},
				},
			},
			deps,
		);

		await session.run("observe running then a successful terminal");

		expect(captured.started).toHaveLength(HARD_THRESHOLD);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD);
		expect(loopAborts(captured)).toHaveLength(0);
	});
});

describe("AOL-01 W4 — ordinary loop protection conservation", () => {
	/**
	 * A02 — an ordinary repeated FAILED action retains incumbent escalation. The
	 * repair must not become weaker for failures than for successes.
	 */
	it("A02: an ordinary repeated FAILED action retains incumbent escalation", async () => {
		const lifecycle = makeEligibleLifecycle();
		const { session, captured } = makeRuntime(
			ordinaryStream(HARD_THRESHOLD, "error: tool failed"),
			lifecycle,
		);

		await session.run("repeat a failing action");

		expect(loopAborts(captured)).toHaveLength(1);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});
});

describe("AOL-01 W4 — observation authority conservation", () => {
	/**
	 * A16 — an EVICTED or reclaimed job receives no eligibility. Authority
	 * absence fails closed to incumbent behavior.
	 */
	it("A16: an evicted or reclaimed job is adjudicated ordinarily", async () => {
		const lifecycle = makeEligibleLifecycle();
		lifecycle.known = false;
		const { session, captured } = makeRuntime(observationStream(HARD_THRESHOLD), lifecycle);

		await session.run("observe an evicted job");

		expect(loopAborts(captured)).toHaveLength(1);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	/**
	 * A11 — an exhausted observation budget withdraws eligibility. Bounded
	 * waiting is not permission for indefinite execution.
	 */
	it("A11: an exhausted observation budget withdraws eligibility", async () => {
		const lifecycle = makeEligibleLifecycle();
		lifecycle.withinObservationBudget = false;
		const { session, captured } = makeRuntime(observationStream(HARD_THRESHOLD), lifecycle);

		await session.run("observe past the observation budget");

		expect(loopAborts(captured)).toHaveLength(1);
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	/**
	 * A24 — observation across an AUTHORIZED lifecycle transition preserves the
	 * incumbent continuation contract. A job that stays owned and in-budget
	 * remains observable; nothing about the transition revokes eligibility.
	 */
	it("A24: an authorized lifecycle transition preserves continued eligibility", async () => {
		const lifecycle = makeEligibleLifecycle();
		const { session, captured } = makeRuntime(observationStream(20), lifecycle);

		await session.run("observe across an authorized transition");

		expect(captured.aborts).toEqual([]);
		expect(captured.started).toHaveLength(20);
		expect(captured.finished).toHaveLength(20);
	});

	/**
	 * A25 — observation across an UNAUTHORIZED lifecycle transition preserves
	 * the incumbent ownership restriction. Revoked ownership withdraws
	 * eligibility immediately and ordinary adjudication resumes.
	 */
	it("A25: revoked ownership withdraws eligibility and ordinary adjudication resumes", async () => {
		// Two eligible polls, then ownership is revoked. The remaining
		// observations must accumulate ORDINARILY and reach the incumbent hard
		// threshold, so the stream must carry HARD_THRESHOLD ordinary calls
		// AFTER the eligible ones — otherwise the witness would under-count and
		// could never reach the threshold.
		const captured = makeFakeRuntime(observationStream(2 + HARD_THRESHOLD));
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
		};
		let adjudications = 0;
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
					// Ownership is revoked after the second observation.
					isAuthorizedBoundedObservation: () => {
						adjudications += 1;
						return adjudications <= 2;
					},
				},
			},
			deps,
		);

		await session.run("observe across an ownership revocation");

		// Eligibility withdrawn: the remaining identical observations accumulate
		// ordinarily and reach the incumbent hard threshold.
		expect(loopAborts(captured)).toHaveLength(1);
	});
});

describe("AOL-01 W4 — silent job and overlapping observation", () => {
	/**
	 * A06 — a job that emits NO output during the waiting interval remains
	 * eligible within budget. No progress event is manufactured to satisfy the
	 * detector.
	 */
	it("A06: a silent running job remains eligible without any output", async () => {
		const lifecycle = makeEligibleLifecycle();
		const { session, captured } = makeRuntime(observationStream(20, ""), lifecycle);

		await session.run("observe a silent running job");

		expect(captured.aborts).toEqual([]);
		expect(captured.started).toHaveLength(20);
		expect(captured.finished).toHaveLength(20);
	});

	/**
	 * A07 — a job that DOES emit output preserves normal observation semantics:
	 * eligibility is unaffected by output presence.
	 */
	it("A07: a job emitting output preserves normal observation semantics", async () => {
		const lifecycle = makeEligibleLifecycle();
		const { session, captured } = makeRuntime(
			observationStream(20, "compiling... tsc --noEmit"),
			lifecycle,
		);

		await session.run("observe a job that emits output");

		expect(captured.aborts).toEqual([]);
		expect(captured.started).toHaveLength(20);
		expect(captured.finished).toHaveLength(20);
	});

	/**
	 * A28 — overlapping observation drives must not corrupt detector state or
	 * lifecycle ownership, and must not produce a false escalation.
	 */
	it("A28: overlapping observation drives do not corrupt state or produce false escalation", async () => {
		const lifecycle = makeEligibleLifecycle();
		const captured = makeFakeRuntime(observationStream(10));
		const deps: SessionRuntimeOrchestratorDeps = {
			createAgentRuntimeImpl: () => captured.runtime,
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
					isAuthorizedBoundedObservation: () =>
						lifecycle.known &&
						lifecycle.running &&
						lifecycle.owned &&
						lifecycle.withinDeadline,
				},
			},
			deps,
		);

		await Promise.all([
			session.run("overlapping drive A"),
			Promise.resolve().then(() => captured.emit()),
		]);

		expect(loopAborts(captured)).toHaveLength(0);
		expect(captured.started.length).toBeGreaterThanOrEqual(10);
	});
});
