/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — W1 RED witness.
 *
 * PRODUCTION SEAM. This drives the REAL `SessionRuntime` orchestrator with the
 * REAL `LoopDetectionTracker`, the REAL `tool-started` adjudication boundary
 * and the REAL `abort(message, "loop_detector_escalation")` writer. Nothing
 * about the detector is stubbed or re-implemented.
 *
 * INCIDENT CLASS. HISTORICAL INCIDENT ATTRIBUTION IS PARTIAL: the job
 * identifier below is a MODELLING ARTEFACT of the observed argument
 * fingerprint. The association between that fingerprint and any particular
 * historical job is NOT established fact and is NOT claimed by this suite.
 *
 * An authorized, in-budget observation of a genuinely running
 * background job is requested repeatedly with identical arguments. Because
 * `toolCallSignature` is pure syntax over the raw input, each poll produces an
 * identical `(toolName, signature)` pair, so `consecutiveIdenticalCount`
 * advances toward `hardThreshold` regardless of job liveness.
 *
 * INTENDED INVARIANT (I01). An authorized observation of a live background job,
 * within existing execution and observation budgets, must NOT trigger ordinary
 * repeated-call hard escalation solely because its arguments repeat.
 *
 * This witness asserts the INTENDED invariant, so it FAILS on incumbent source
 * for exactly the expected reason: a `loop_detector_escalation` abort is
 * recorded and the run is interrupted before the fifth observation reaches its
 * legitimate execution boundary.
 *
 * EVIDENCE CLASSIFICATION (AOL-01 C1 CORRECTION-01).
 *
 * ESTABLISHED by this suite:
 *   LOOP_ADJUDICATION_CAUSALITY_ESTABLISHED
 *   — the repeated-call escalation is produced by the REAL loop-detection
 *   adjudication boundary of the REAL `SessionRuntime` orchestrator, using the
 *   REAL `LoopDetectionTracker`, the REAL `tool-started` boundary and the REAL
 *   abort writer. The causal chain from "identical observation arguments" to
 *   "loop_detector_escalation abort" is established by execution.
 *
 * NOT ESTABLISHED by this suite (it does not claim them):
 *   - connected command execution (no real job is ever launched),
 *   - real cancellation semantics (the abort is issued by a test-owned fake),
 *   - real ownership authority (the eligibility predicate is test-owned),
 *   - real terminal-result delivery (the tool output is a scripted string),
 *   - TWL conservation (no work-plane authority is involved).
 *
 * This suite uses a FAKE `AgentRuntime` (scripted event emission), SCRIPTED tool
 * events, a TEST-OWNED eligibility callback, a SIMULATED job lifecycle and a
 * PREDETERMINED cancellation behaviour. The production eligibility adapter and
 * the production job authority are NOT exercised here. See
 * `apps/vscode/src/sdk/command-job-manager.async-observation-authority.aol01.test.ts`
 * (production predicate) and the connected witness for the composition.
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
// The PRODUCTION observation operation shape.
//
// `command_status` is the real observation operation
// (apps/vscode/src/sdk/command-status-tool.ts): input `{ jobId, waitMs }`,
// `required: ["jobId"]`. The incident's repeated argument fingerprint is
// modelled by repeating this exact input.
// ---------------------------------------------------------------------------

const LIVE_JOB_ID = "cmd_mxanas5691k1i36x";
const OBSERVATION_INPUT = { jobId: LIVE_JOB_ID, waitMs: 30000 } as const;
const OBSERVATION_TOOL = "command_status";

/** Incumbent production thresholds (loop-detection.ts DEFAULT_CONFIG). */
const SOFT_THRESHOLD = 3;
const HARD_THRESHOLD = 5;

/** The number of consecutive identical observations the witness issues. */
const OBSERVATION_COUNT = HARD_THRESHOLD;

// ---------------------------------------------------------------------------
// Authoritative job-authority stand-in.
//
// Mirrors the predicates `CommandJobManager` actually owns
// (apps/vscode/src/sdk/command-job-manager.ts): liveness (`isJobActive`),
// launch-time ownership (`ownerSessionId`) and deadline validity
// (`deadlineAtMs` -> `deadlineRemainingMs`). The host supplies this to the
// orchestrator; the orchestrator must NOT invent eligibility itself (I11).
// ---------------------------------------------------------------------------

interface JobAuthority {
	isLive(jobId: string): boolean;
	isOwnedByActiveSession(jobId: string): boolean;
	isWithinDeadline(jobId: string): boolean;
}

const AUTHORITATIVE_LIVE_JOB: JobAuthority = {
	isLive: (jobId) => jobId === LIVE_JOB_ID,
	isOwnedByActiveSession: (jobId) => jobId === LIVE_JOB_ID,
	isWithinDeadline: (jobId) => jobId === LIVE_JOB_ID,
};

/**
 * The host-supplied eligibility predicate.
 *
 * TRUE only for an authorized observation of a live, owned, in-budget job.
 * It is derived from AUTHORITY, never from the tool name alone, never from a
 * model-supplied `status: running` field, and never from prior success (I03).
 */
function isAuthorizedBoundedObservation(call: {
	name: string;
	input: unknown;
}): boolean {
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
		AUTHORITATIVE_LIVE_JOB.isLive(jobId) &&
		AUTHORITATIVE_LIVE_JOB.isOwnedByActiveSession(jobId) &&
		AUTHORITATIVE_LIVE_JOB.isWithinDeadline(jobId)
	);
}

// ---------------------------------------------------------------------------
// Runtime fixtures
// ---------------------------------------------------------------------------

function makeSnapshot(): AgentRuntimeStateSnapshot {
	return {
		agentId: "agent_aol01",
		runId: "run_d9mWGm86",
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
			input: OBSERVATION_INPUT,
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
 * rather than being a silent no-op. `started` / `finished` therefore record how
 * far the run actually got.
 */
function makeFakeRuntime(events: AgentRuntimeEvent[]): CapturedRuntime {
	const listeners = new Set<(event: AgentRuntimeEvent) => void>();
	const aborts: AbortRecord[] = [];
	const started: string[] = [];
	const finished: string[] = [];
	let aborted = false;

	const baseResult = {
		agentId: "agent_aol01",
		runId: "run_d9mWGm86",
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

/** Five consecutive IDENTICAL observation calls of the same live job. */
function observationEventStream(): AgentRuntimeEvent[] {
	const events: AgentRuntimeEvent[] = [];
	for (let i = 1; i <= OBSERVATION_COUNT; i++) {
		const id = `tc-obs-${i}`;
		events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
		events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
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
 *
 * The predicate is supplied through a spread so that incumbent source — which
 * does not yet consume it — still constructs and runs. That is the point: the
 * RED must exercise the incumbent adjudication, not fail to build.
 */
function makeRuntime(events: AgentRuntimeEvent[]): {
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
	const hostSuppliedAuthority = {
		isAuthorizedBoundedObservation,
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
				...hostSuppliedAuthority,
			},
			modelBehaviorTraceSink: sink,
		},
		deps,
	);
	return { session, captured, observations };
}

// ---------------------------------------------------------------------------
// W1 RED witness
// ---------------------------------------------------------------------------

describe("AOL-01 W1 — authorized async observation vs loop escalation", () => {
	it("RED: five identical observations of an authorized live in-budget job must not trigger loop-detector escalation", async () => {
		const { session, captured } = makeRuntime(observationEventStream());

		await session.run("observe the running background job");

		// I01 — no loop-detector-origin abort for the qualifying sequence.
		const loopDetectorAborts = captured.aborts.filter(
			(abort) => abort.origin === "loop_detector_escalation",
		);
		expect(loopDetectorAborts).toEqual([]);

		// The run must not be interrupted by the detector: every observation
		// reaches its legitimate execution boundary. The fifth observation is
		// the one the incumbent hard threshold rejects, so this fails on
		// incumbent source for exactly the expected reason.
		expect(captured.started).toHaveLength(OBSERVATION_COUNT);
		expect(captured.finished).toHaveLength(OBSERVATION_COUNT);
	});

	it("CONTROL: ordinary repeated calls still reach the incumbent hard threshold", async () => {
		// An ordinary pathological repetition of a NON-observation action.
		// This must retain its incumbent escalation behaviour (I02).
		const events: AgentRuntimeEvent[] = [];
		for (let i = 1; i <= HARD_THRESHOLD; i++) {
			const id = `tc-ord-${i}`;
			events.push(toolStartedEvent(id, "read_file", { path: "/same.ts" }));
			events.push(toolFinishedEvent(id, "read_file"));
		}
		const { session, captured } = makeRuntime(events);

		await session.run("repeat an ordinary action");

		const loopDetectorAborts = captured.aborts.filter(
			(abort) => abort.origin === "loop_detector_escalation",
		);
		expect(loopDetectorAborts).toHaveLength(1);
		// The ordinary path is interrupted exactly at the hard threshold.
		expect(captured.finished).toHaveLength(HARD_THRESHOLD - 1);
	});

	// ---------------------------------------------------------------------------
	// W2 — counterfactual discriminator (test-owned; NOT production code)
	//
	// W2.2: change ONLY the disputed loop-adjudication decision and hold
	// everything else constant — scripted event stream, observation requests,
	// job identity, ownership, deadline, job lifecycle, cancellation config,
	// TWL config (the latter two are not exercised at this seam).
	//
	// In this witness the ONLY tool calls are the disputed observations, so
	// removing the adjudication for the run removes exactly the disputed
	// decisions. This is a NECESSITY discriminator, not a repair proposal: a
	// blanket detector disable is explicitly prohibited as production code
	// (W3.5) and is not committed as such.
	// ---------------------------------------------------------------------------

	describe("AOL-01 W2 — counterfactual necessity discriminator", () => {
		it("COUNTERFACTUAL: with the disputed adjudication removed, the same observation sequence executes and the runtime continues", async () => {
			const events = observationEventStream();
			const captured = makeFakeRuntime(events);
			const { sink } = makeCollectingSink();
			const deps: SessionRuntimeOrchestratorDeps = {
				createAgentRuntimeImpl: () => captured.runtime,
				modelBehaviorTraceSink: sink,
			};
			// The ONLY delta from the RED witness: the disputed adjudication is
			// not applied. Everything else is identical.
			const session = new SessionRuntime(
				{
					providerId: "test-provider",
					modelId: "test-model",
					systemPrompt: "test prompt",
					tools: [],
					execution: { loopDetection: false },
					modelBehaviorTraceSink: sink,
				},
				deps,
			);

			await session.run("observe the running background job");

			// The observation reaches its legitimate execution boundary.
			expect(captured.started).toHaveLength(OBSERVATION_COUNT);
			expect(captured.finished).toHaveLength(OBSERVATION_COUNT);

			// No OTHER authority independently interrupts the run: this is what
			// makes the loop adjudication the necessary cause rather than merely
			// a correlate of the interruption.
			expect(captured.aborts).toEqual([]);
		});

		it("NECESSITY / ABLATION: with no eligibility authority supplied, the incumbent adjudication applies and the failure reappears", async () => {
			// Post-repair ablation (W4.5). Identical to the RED witness in every
			// respect EXCEPT that the host supplies NO eligibility predicate, so
			// the incumbent adjudication is in force.
			//
			// This is the fail-closed path (I11): absent authority must never
			// produce an exemption. It also preserves the W2 necessity claim in
			// the post-repair world — removing the bounded repair reproduces the
			// original RED.
			const captured = makeFakeRuntime(observationEventStream());
			const { sink } = makeCollectingSink();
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
					// Thresholds unchanged; NO `isAuthorizedBoundedObservation`.
					execution: {
						loopDetection: {
							softThreshold: SOFT_THRESHOLD,
							hardThreshold: HARD_THRESHOLD,
						},
					},
					modelBehaviorTraceSink: sink,
				},
				deps,
			);

			await session.run("observe the running background job");

			const loopDetectorAborts = captured.aborts.filter(
				(abort) => abort.origin === "loop_detector_escalation",
			);
			expect(loopDetectorAborts).toHaveLength(1);
			expect(captured.finished).toHaveLength(OBSERVATION_COUNT - 1);
		});
	});

	// ---------------------------------------------------------------------------
	// W4 — adversarial conservation witnesses (A01-A30 matrix, core seam).
	//
	// These exercise the REAL adjudication boundary. Rows requiring the REAL
	// `CommandJobManager` (unknown job, foreign owner, expired deadline, terminal
	// transition) belong to the manager-level suite; rows the production
	// architecture does not support are recorded NOT_APPLICABLE in the W4 evidence
	// artifact rather than fabricated.
	// ---------------------------------------------------------------------------

	describe("AOL-01 W4 — adversarial conservation", () => {
		/**
		 * A21 — NO COUNTER-LAUNDERING (I10).
		 *
		 * Inserting a legitimate eligible observation between pathological repeated
		 * ORDINARY actions must NOT reset or launder the ordinary counter. The
		 * eligible call leaves detector state untouched, so the ordinary repetition
		 * must still reach the incumbent hard threshold on the 5th ORDINARY call.
		 */
		it("A21: an eligible observation interleaved with ordinary repetition does NOT launder the counter", async () => {
			const events: AgentRuntimeEvent[] = [];
			// Two ordinary repetitions (count -> 2).
			for (let i = 1; i <= 2; i++) {
				const id = `tc-ord-a${i}`;
				events.push(toolStartedEvent(id, "read_file", { path: "/same.ts" }));
				events.push(toolFinishedEvent(id, "read_file"));
			}
			// One ELIGIBLE observation in the middle — must not reset anything.
			events.push(
				toolStartedEvent("tc-obs-mid", OBSERVATION_TOOL, OBSERVATION_INPUT),
			);
			events.push(toolFinishedEvent("tc-obs-mid", OBSERVATION_TOOL));
			// Three more ordinary repetitions (count -> 5 => hard escalation).
			for (let i = 3; i <= HARD_THRESHOLD; i++) {
				const id = `tc-ord-a${i}`;
				events.push(toolStartedEvent(id, "read_file", { path: "/same.ts" }));
				events.push(toolFinishedEvent(id, "read_file"));
			}

			const { session, captured } = makeRuntime(events);
			await session.run("interleave an observation with ordinary repetition");

			// The incumbent escalation STILL fires — the observation did not launder.
			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});

		/** A01 — ordinary repeated SUCCESSFUL action retains incumbent escalation. */
		it("A01: ordinary repeated successful action retains incumbent escalation", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a01-${i}`;
				events.push(toolStartedEvent(id, "read_file", { path: "/a01.ts" }));
				events.push(toolFinishedEvent(id, "read_file"));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("repeat a successful action");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});

		/**
		 * A03 — repeated COMMAND LAUNCH is not an observation.
		 *
		 * Launching the same background command repeatedly is an ordinary repeated
		 * attempt to PERFORM an action, never an attempt to learn an outcome.
		 */
		it("A03: repeated command launch receives NO asynchronous-observation treatment", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a03-${i}`;
				events.push(
					toolStartedEvent(id, "run_commands", { commands: ["sleep 1"] }),
				);
				events.push(toolFinishedEvent(id, "run_commands"));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("repeatedly launch the same command");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});

		/**
		 * A22 — a tool NAME resembling an observation operation grants nothing.
		 * The predicate is authority-derived; a lookalike name is never sufficient.
		 */
		it("A22: a tool name resembling an observation operation is NOT exempt", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a22-${i}`;
				events.push(
					toolStartedEvent(id, "wait_for_job_status", { jobId: LIVE_JOB_ID }),
				);
				events.push(toolFinishedEvent(id, "wait_for_job_status"));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("poll via a lookalike tool name");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});

		/**
		 * A23 — a MODEL-GENERATED fake running status cannot grant eligibility.
		 *
		 * Job identity is resolved from authority, never from a model-supplied
		 * `status: "running"` field. An unknown jobId fails closed even when the
		 * model asserts the job is running.
		 */
		it("A23: a model-supplied running status on an unknown job cannot grant eligibility", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a23-${i}`;
				events.push(
					toolStartedEvent(id, OBSERVATION_TOOL, {
						jobId: "cmd_model_invented",
						status: "running",
						waitMs: 30000,
					}),
				);
				events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("observe an invented job id");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});

		/**
		 * A30 — ordinary hard escalation AFTER a valid observation preserves abort
		 * origin and interruption semantics, and the observation itself is not
		 * retroactively interrupted.
		 */
		it("A30: ordinary hard escalation after a valid observation preserves abort origin", async () => {
			const events: AgentRuntimeEvent[] = [];
			events.push(
				toolStartedEvent("tc-obs-first", OBSERVATION_TOOL, OBSERVATION_INPUT),
			);
			events.push(toolFinishedEvent("tc-obs-first", OBSERVATION_TOOL));
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a30-${i}`;
				events.push(toolStartedEvent(id, "read_file", { path: "/a30.ts" }));
				events.push(toolFinishedEvent(id, "read_file"));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("observe then repeat pathologically");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
			expect(captured.started).toContain("tc-obs-first");
			expect(captured.finished).toContain("tc-obs-first");
		});

		/**
		 * A05 — TWENTY bounded observations of the same running job.
		 *
		 * The witness must genuinely cross the incumbent hard threshold many times
		 * over. Twenty is well past `hardThreshold` (5); no production deadline or
		 * threshold was extended to make this run — the job is a controlled
		 * fixture and the detector thresholds are the incumbent defaults.
		 */
		it("A05: twenty bounded observations of the same running job are not interrupted", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= 20; i++) {
				const id = `tc-a05-${i}`;
				events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
				events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("observe the same running job twenty times");

			// No signature-only interruption, and every observation executed.
			expect(captured.aborts).toEqual([]);
			expect(captured.started).toHaveLength(20);
			expect(captured.finished).toHaveLength(20);
		});

		/**
		 * A29 — INVALID observation arguments gain no eligibility.
		 *
		 * A call that does not carry an authoritative job identity must be
		 * adjudicated ordinarily. Existing validation is preserved; the runtime
		 * never invents an exemption from a malformed request.
		 */
		it("A29: invalid observation arguments receive no eligibility", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-a29-${i}`;
				// No `jobId` at all — not an authoritative observation target.
				events.push(toolStartedEvent(id, OBSERVATION_TOOL, { waitMs: 30000 }));
				events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
			}
			const { session, captured } = makeRuntime(events);
			await session.run("observe with invalid arguments");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});
	});

	// ---------------------------------------------------------------------------
	// W4 — terminal-transition conservation (A12 / A15).
	//
	// The eligibility predicate is state-aware here: the job is `running` for the
	// first observations and then becomes terminal. This models the real
	// `running -> terminal` transition between consecutive observations.
	// ---------------------------------------------------------------------------

	describe("AOL-01 W4 — terminal transition conservation", () => {
		/** Build a session whose predicate consults a mutable job lifecycle. */
		function makeTransitionRuntime(
			events: AgentRuntimeEvent[],
			isRunning: () => boolean,
		): { session: SessionRuntime; captured: CapturedRuntime } {
			const captured = makeFakeRuntime(events);
			const { sink } = makeCollectingSink();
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
						// Authority-derived: eligibility depends on the REAL
						// lifecycle state, not on the tool name or the arguments.
						isAuthorizedBoundedObservation: (call) => {
							if (call.name !== OBSERVATION_TOOL) return false;
							const input = call.input;
							if (typeof input !== "object" || input === null) return false;
							const jobId = (input as { jobId?: unknown }).jobId;
							if (typeof jobId !== "string" || jobId.length === 0) return false;
							return jobId === LIVE_JOB_ID && isRunning();
						},
					},
					modelBehaviorTraceSink: sink,
				},
				deps,
			);
			return { session, captured };
		}

		/**
		 * A12 — running -> terminal between consecutive observations.
		 *
		 * Four identical observations while the job is running (eligible), then the
		 * job becomes terminal and the agent observes it once more. The terminal
		 * observation must still execute: the agent obtains its legitimate terminal
		 * result rather than being blocked because the preceding running polls had
		 * identical signatures.
		 */
		it("A12: a legitimate terminal observation after identical running polls still executes", async () => {
			// Deterministic running -> terminal transition: the job is `running`
			// for the first four observations and terminal from the fifth onward.
			// Counting adjudications (rather than mutating a flag mid-stream) keeps
			// the transition exact and reproducible.
			let adjudications = 0;
			const isRunning = (): boolean => {
				adjudications += 1;
				return adjudications <= 4;
			};

			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= 4; i++) {
				const id = `tc-run-${i}`;
				events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
				events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
			}
			// The job has become terminal; this observation is NOT eligible.
			events.push(
				toolStartedEvent("tc-terminal", OBSERVATION_TOOL, OBSERVATION_INPUT),
			);
			events.push(toolFinishedEvent("tc-terminal", OBSERVATION_TOOL));

			const { session, captured } = makeTransitionRuntime(events, isRunning);
			await session.run("observe running then terminal");

			// The eligible running polls left the ordinary counter untouched, so the
			// terminal observation starts from the incumbent base and executes —
			// the agent obtains its legitimate terminal result rather than being
			// blocked because the preceding running polls had identical signatures.
			expect(captured.started).toContain("tc-terminal");
			expect(captured.finished).toContain("tc-terminal");
			// No false escalation was produced by the identical running polls.
			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(0);
		});

		/**
		 * A15 — repeated ALREADY-CONSUMED terminal observations receive no
		 * unlimited continuation privilege. Once the job is terminal, eligibility
		 * stops and ordinary detector treatment resumes, so a pathological
		 * repetition of terminal observations still escalates.
		 */
		it("A15: repeated terminal observations do not receive unlimited continuation", async () => {
			const events: AgentRuntimeEvent[] = [];
			for (let i = 1; i <= HARD_THRESHOLD; i++) {
				const id = `tc-term-${i}`;
				events.push(toolStartedEvent(id, OBSERVATION_TOOL, OBSERVATION_INPUT));
				events.push(toolFinishedEvent(id, OBSERVATION_TOOL));
			}
			// Job is terminal for the whole sequence => never eligible.
			const { session, captured } = makeTransitionRuntime(events, () => false);
			await session.run("repeatedly observe a terminal job");

			expect(
				captured.aborts.filter((a) => a.origin === "loop_detector_escalation"),
			).toHaveLength(1);
		});
	});
});
