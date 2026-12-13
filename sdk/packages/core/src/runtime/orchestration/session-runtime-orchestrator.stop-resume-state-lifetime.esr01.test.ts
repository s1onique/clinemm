/**
 * ACT-CLINEMM-EXECUTION-STOP-AND-RESUME-RECON-01 (ESR-01) — W3 CONNECTED
 * STOP / RESUME WITNESS, W4 CAUSAL DISCRIMINATOR + NECESSITY ABLATION.
 *
 * WHAT THIS EXERCISES (production seam, no mocks of the authority under test)
 * -------------------------------------------------------------------------
 *   - the REAL `SessionRuntime` orchestrator (the same object the production
 *     host calls `run()` / `continue()` on);
 *   - the REAL `LoopDetectionTracker` with the INCUMBENT thresholds
 *     (`softThreshold: 3`, `hardThreshold: 5`) — no threshold is lowered;
 *   - the REAL `tool-started` adjudication boundary
 *     (`inspectLoopForToolCall`) and the REAL
 *     `abort(message, "loop_detector_escalation")` writer;
 *   - the REAL `AgentRuntime` (`createAgentRuntime`) — only its MODEL is
 *     scripted, which is how the incumbent suite drives it
 *     (`session-runtime-orchestrator.test.ts` "real AgentRuntime smoke");
 *   - the REAL operator Resume entry point, `SessionRuntime.continue()`, which
 *     is exactly what `local-runtime-host.ts` calls when
 *     `shouldContinue = session.started || agent.getMessages().length > 0`.
 *
 * WHAT THIS DOES NOT CLAIM
 * ------------------------
 *   - NOT a live-provider reproduction (the model is scripted);
 *   - NOT an operator-experience judgement;
 *   - NOT a claim that the historical stop was illegitimate.
 *
 * THE HISTORICAL SHAPE THIS MODELS
 * --------------------------------
 * Incident `manual-incident-mxjqp61u-1-adbhcf` (source HEAD 497eb5620):
 *
 *   epoch 19 `run_rvjou7D9` ended at iteration 83 with 5 consecutive identical
 *   `command`-category calls (trace seq 8366/8376/8386/8396/8407, all
 *   fingerprint `10fa6883…`) — a legitimate hard escalation at the incumbent
 *   threshold of 5.
 *
 *   epoch 20 `run_vvmljKp-` then recorded ONE model request, ONE tool start
 *   (trace seq 8420, the SAME fingerprint `10fa6883…`) and ZERO tool finishes,
 *   and escalated again at ITERATION 1 (trace seq 8419).
 *
 * A single call cannot reach a threshold of five from a zero counter, so the
 * resumed epoch's escalation is only possible if the repetition counter
 * survived the Resume boundary.
 *
 * SHARED OBLIGATION
 * -----------------
 * State that is scoped to an EXECUTION EPOCH must not decide the fate of a NEW
 * execution epoch. State that is genuinely TASK-GLOBAL (budgets, allowances,
 * operator Stop) must not be reset by a boundary.
 *
 * ESR-01-C1 CORRECTION — WHAT EACH WITNESS ACTUALLY IS
 * ----------------------------------------------------
 * ESR-01's W3.2 was described as the incident's reproduction. It is NOT: it
 * runs `HARD_THRESHOLD - 1` identical calls, lets the epoch finish NORMALLY
 * (`null` in the turn script), and only then resumes. That is a
 * NORMAL-COMPLETION CONTINUATION witness — a genuine and useful
 * cross-boundary repetition-retention characterization, but not the
 * historical trajectory, whose preceding execution TERMINATED ABNORMALLY.
 *
 * `W1.1` below is the ACTUAL interrupted-Resume witness: a genuine
 * intra-epoch hard escalation aborts the run at the incumbent threshold,
 * the production Resume entry point (`continue()`) is invoked on that
 * interrupted session, and the FIRST post-Resume identical call is
 * adjudicated against the RETAINED counter.
 *
 * `W2` is the RESET-SPECIFIC NECESSITY ablation: the Resume entry point is
 * held CONSTANT (`continue()` in all three cells) and the ONLY changed
 * variable is the implicated loop-tracker reset — A (omitted), B
 * (introduced), A′ (omitted again). The earlier `run()` vs `continue()`
 * comparison (W4.1/W4.2) established ENTRY-POINT dependence only.
 */
import { createAgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents";
import type {
	AgentConfig,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	SessionRuntime,
	type SessionRuntimeOrchestratorDeps,
} from "./session-runtime-orchestrator";

// ---------------------------------------------------------------------------
// Incumbent production thresholds (loop-detection.ts DEFAULT_CONFIG).
// ---------------------------------------------------------------------------
const SOFT_THRESHOLD = 3;
const HARD_THRESHOLD = 5;

/**
 * The repeated observation the incident model actually issued: an immediate
 * (non-waiting) read of a job identity. `waitMs: 0` is the fast, equal-length,
 * non-eligible read shape — an AUTHORIZED WAITING observation is a different
 * shape and is deliberately NOT what this witness models.
 */
const REPEATED_INPUT = { jobId: "cmd_esr01repeated00", waitMs: 0 } as const;
const PROJECTIVE_INPUT = { jobId: "cmd_esr01productiv00", waitMs: 0 } as const;
const OBSERVATION_TOOL = "command_status";

interface CollectedObservations {
	readonly sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	readonly aborts: ModelBehaviorTraceObservation[];
	readonly loopVerdicts: ModelBehaviorTraceObservation[];
}

function makeCollectingSink(): CollectedObservations {
	const aborts: ModelBehaviorTraceObservation[] = [];
	const loopVerdicts: ModelBehaviorTraceObservation[] = [];
	const sink = {
		onModelRequestStart: () => {},
		onModelRequestFinish: () => {},
		onModelRequestError: () => {},
		onModelRequestAbort: () => {},
		onRunAbortRequested: (observation: ModelBehaviorTraceObservation) => {
			aborts.push(observation);
		},
		onLoopVerdict: (observation: ModelBehaviorTraceObservation) => {
			loopVerdicts.push(observation);
		},
	};
	return { sink, aborts, loopVerdicts };
}

/**
 * A scripted model driven by an explicit TURN SCRIPT. Each entry is the input
 * the model requests for that turn; once the script is exhausted the model
 * finishes cleanly.
 *
 * The instance PERSISTS across `run()` / `continue()` within one harness, so
 * the turn index keeps advancing across an execution-epoch boundary — which is
 * what lets a witness distinguish "the resumed epoch repeats what the previous
 * epoch was doing" from "the resumed epoch does something new".
 *
 * Nothing about the loop detector is scripted here.
 */
function makeTurnScriptedModel(
	script: readonly (Record<string, unknown> | null)[],
	onRequest?: () => void,
	failure?: { readonly turn: number; readonly message: string },
): AgentModel {
	let turn = 0;
	return {
		async stream(
			_request: AgentModelRequest,
		): Promise<AsyncIterable<AgentModelEvent>> {
			onRequest?.();
			turn += 1;
			const thisTurn = turn;
			// ESR-R01 INTERNAL-CONTINUATION CONTROL: fail ONE model attempt so
			// the production auth-retry path (`executeRunWithAuthRetry` ->
			// `executeRunInternal({ isContinue: true })`) re-enters the SAME
			// execution epoch. Nothing about the loop detector is scripted.
			if (failure !== undefined && thisTurn === failure.turn) {
				throw new Error(failure.message);
			}
			return (async function* () {
				const input = script[thisTurn - 1];
				if (input !== undefined && input !== null) {
					yield {
						type: "tool-call-delta",
						toolCallId: `call_esr01_${thisTurn}`,
						toolName: OBSERVATION_TOOL,
						index: 0,
						inputText: JSON.stringify(input),
					} as unknown as AgentModelEvent;
					yield {
						type: "finish",
						reason: "tool_use",
					} as unknown as AgentModelEvent;
					return;
				}
				yield {
					type: "text-delta",
					text: "observation sequence complete",
				} as unknown as AgentModelEvent;
				yield {
					type: "finish",
					reason: "stop",
				} as unknown as AgentModelEvent;
			})();
		},
	};
}

/**
 * The repeated observation operation. It genuinely EXECUTES (it is not skipped)
 * and returns a successful, equal-length result — the incumbent "fast repeated
 * successful read" shape.
 */
function makeObservationTool(executions: string[]): AgentTool {
	return {
		name: OBSERVATION_TOOL,
		description: "read the status of a command job",
		inputSchema: {
			type: "object",
			properties: {
				jobId: { type: "string" },
				waitMs: { type: "number" },
			},
			required: ["jobId"],
		},
		execute: async (input: unknown) => {
			executions.push(OBSERVATION_TOOL);
			return {
				output: JSON.stringify({
					status: "running",
					input: input as Record<string, unknown>,
				}),
			};
		},
	} as unknown as AgentTool;
}

interface Harness {
	readonly session: SessionRuntime;
	readonly aborts: ModelBehaviorTraceObservation[];
	readonly executions: string[];
	/** Total model requests the RUNTIME actually issued. */
	modelRequests(): number;
	/** How many times the production auth-retry consulted `onAuthError`. */
	onAuthErrorCalls(): number;
}

/**
 * Build the REAL production stack:
 *
 *   SessionRuntime (real) -> createAgentRuntime (real) -> scripted model.
 *
 * `createAgentRuntimeImpl` is the INCUMBENT test seam documented on
 * `SessionRuntimeOrchestratorDeps` ("Test hook: override the AgentRuntime
 * factory. Production callers leave this undefined and get the real
 * createAgentRuntime"). Only the MODEL is injected; the runtime, the session
 * orchestrator, the loop tracker and the abort writer are production objects.
 */
function makeHarness(config: {
	readonly script: readonly (Record<string, unknown> | null)[];
	/**
	 * ESR-R01 TASK-GLOBAL AUTHORITY CONTROL: the SAME production envelope
	 * instance the task authority would own, passed through `AgentConfig` ->
	 * `createAgentRuntimeConfig` -> `AgentRuntime`.
	 */
	readonly resourceBudget?: ResourceAdmissionEnvelope;
	/** Production auth-retry hook (`AgentConfig.onAuthError`). */
	readonly onAuthError?: () => Promise<boolean>;
	/** Fail exactly ONE model attempt (turn) with this error message. */
	readonly failure?: { readonly turn: number; readonly message: string };
}): Harness {
	const { sink, aborts } = makeCollectingSink();
	const executions: string[] = [];
	let requestCount = 0;
	let authErrorCalls = 0;

	// ONE model instance for the whole harness: its turn index advances
	// across the execution-epoch boundary, exactly as a real provider
	// conversation does.
	const model = makeTurnScriptedModel(
		config.script,
		() => {
			requestCount += 1;
		},
		config.failure,
	);

	const agentConfig: AgentConfig = {
		providerId: "test-provider",
		modelId: "test-model",
		systemPrompt: "test prompt",
		tools: [makeObservationTool(executions)],
		modelBehaviorTraceSink: sink,
		// The INCUMBENT production policy. No threshold is lowered: the
		// witness must reproduce the incident shape at the real default.
		execution: {
			loopDetection: {
				softThreshold: SOFT_THRESHOLD,
				hardThreshold: HARD_THRESHOLD,
			},
		},
		// ESR-R01: the production envelope and auth-retry hook are supplied
		// ONLY by the controls that need them, so every other witness keeps
		// the default (containment OFF) configuration.
		...(config.resourceBudget !== undefined
			? { resourceBudget: config.resourceBudget }
			: {}),
		...(config.onAuthError !== undefined
			? {
					onAuthError: async () => {
						authErrorCalls += 1;
						return config.onAuthError?.() ?? false;
					},
				}
			: {}),
	} as unknown as AgentConfig;

	const deps: SessionRuntimeOrchestratorDeps = {
		modelBehaviorTraceSink: sink,
		createAgentRuntimeImpl: (runtimeConfig) =>
			createAgentRuntime({ ...runtimeConfig, model }),
	};

	return {
		session: new SessionRuntime(agentConfig, deps),
		aborts,
		executions,
		modelRequests: () => requestCount,
		onAuthErrorCalls: () => authErrorCalls,
	};
}

/** `n` consecutive requests of the SAME observation input. */
const repeated = (n: number, input: Record<string, unknown> = REPEATED_INPUT) =>
	Array.from({ length: n }, () => input);

const loopEscalations = (aborts: ModelBehaviorTraceObservation[]) =>
	aborts.filter(
		(observation) =>
			(observation.payload as { abortOrigin?: string } | undefined)
				?.abortOrigin === "loop_detector_escalation",
	);

/**
 * The `abortReason` string each `loop_detector_escalation` record retained.
 *
 * This is the ONLY place the tracker's actual counter value at the
 * adjudication leaves the production object, so it is the honest observable
 * for "what count decided this epoch's fate".
 */
const escalationReasons = (aborts: ModelBehaviorTraceObservation[]) =>
	loopEscalations(aborts).map(
		(observation) =>
			(observation.payload as { abortReason?: string } | undefined)
				?.abortReason ?? "",
	);

/**
 * HISTORICAL EVIDENCE — the ESR-01-C1 W2 ABLATION SEAM, now RETIRED.
 * ------------------------------------------------------------------
 * ESR-01-C1 established reset-specific necessity with a THREE-CELL ablation
 * (A omitted / B the tracker's own `reset()` introduced / A′ omitted again),
 * holding the Resume entry point CONSTANT at `continue()` and changing ONLY
 * the implicated tracker reset. With no production seam that performed
 * "reset the loop tracker and nothing else", it reached the session-owned
 * tracker through a type-erasing cast and called the tracker's OWN incumbent
 * `reset()`. It was NEVER a counter seed: nothing was written into
 * `lastToolName`, `lastToolSignature` or `consecutiveIdenticalCount`; it only
 * removed the retained episode-local repetition state. Result: the erroneous
 * first-round escalation appeared (A), disappeared (B) and returned (A′).
 *
 * ESR-R01 moved that reset INTO PRODUCTION (`SessionRuntime.continue()`), so
 * the A/B/A′ instrument and its helper are retired: a test-only reset left on
 * the permanent path would let the suite compensate for an omitted production
 * reset. The necessity ablation is now performed on the PRODUCTION SOURCE
 * (the one production call line temporarily removed, no test change) — a
 * stronger instrument, because it ablates what actually ships.
 */

describe("ESR-01: stop / Resume state-lifetime at the production seam", () => {
	it("W3.1 (ESR-W01/W02): an intra-epoch repetition stops at the INCUMBENT threshold of five", async () => {
		// The legitimate initial interruption. Five consecutive identical
		// observations inside ONE execution epoch must still escalate — the
		// loop authority is NOT weakened by anything this ACT establishes.
		const harness = makeHarness({ script: repeated(HARD_THRESHOLD + 3) });

		await harness.session.run("poll the job until it is ready");

		const escalations = loopEscalations(harness.aborts);
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing.
		expect(escalations).toHaveLength(1);
		// The stop reached the AUTHORITATIVE decision seam carrying the
		// typed origin. `stopAuthority` is `unclassified` for the loop
		// writer, exactly as the historical archive recorded it.
		expect(escalations[0]?.payload).toMatchObject({
			abortOrigin: "loop_detector_escalation",
			stopAuthority: "unclassified",
			stopReason: "unclassified",
		});
		// The escalation fires AT the fifth adjudication, so the run is cut
		// short there: the 5 calls that were already dispatched execute, and
		// the three further scripted calls are NEVER reached. (The abort is
		// asynchronous, so the fifth call does enter execution — which is
		// exactly the archive's shape: a `tool_start` with no `tool_finish`.)
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
		expect(harness.modelRequests()).toBe(HARD_THRESHOLD);
	});

	it("W3.2 (ESR-W03/W04, RETARGETED BY ESR-R01): NORMAL-completion continuation — Resume starts a FRESH repetition episode", async () => {
		// HISTORICAL CHARACTERIZATION, RETARGETED.
		//
		// Before ESR-R01 this witness FAILED the state-lifetime contract: the
		// preceding epoch finished NORMALLY with FOUR identical observations
		// (counter left at 4, no stop occurred), and the resumed epoch's
		// single identical call was adjudicated against that RETAINED count
		// and escalated immediately. That observed pre-repair behaviour is
		// preserved as history in this comment, not as an assertion: the
		// normal test suite must not carry intentionally failing assertions
		// of obsolete behaviour.
		//
		// The corrected contract: a legitimately admitted new execution epoch
		// counts its first identical observation from ONE. This is NOT the
		// historical abnormal-termination trajectory — R1 is.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, REPEATED_INPUT],
		});

		await harness.session.run("first epoch");
		expect(loopEscalations(harness.aborts)).toEqual([]);
		const executionsBeforeResume = harness.executions.length;
		expect(executionsBeforeResume).toBe(HARD_THRESHOLD - 1);

		// OPERATOR RESUME. `continue()` is the exact method the production
		// host invokes when the operator resumes a started session
		// (`local-runtime-host.ts`: `shouldContinue`
		// -> `session.agent.continue(...)`).
		const resumed = await harness.session.continue();

		// NO stale-counter escalation: the first epoch contributed none, and
		// the fresh episode contributes none either.
		expect(loopEscalations(harness.aborts)).toEqual([]);
		// The identical post-Resume observation genuinely executed, and the
		// resumed epoch reached its legitimate terminal outcome.
		expect(harness.executions.length - executionsBeforeResume).toBe(1);
		expect(resumed.finishReason).toBe("completed");
	});

	it("W4.1 (ESR-W05/W06, RETARGETED BY ESR-R01): entry-point EQUIVALENCE — neither entry reterminates on a stale count", async () => {
		// HISTORICAL CHARACTERIZATION, RETARGETED.
		//
		// ESR-01 used this pair as an ENTRY-POINT ablation: `run()` reset the
		// tracker (`resetConversationBoundaryTrackers()` -> `loopTracker
		// .reset()`) while `continue()` did not, so the SAME repetition
		// reterminated through `continue()` (former W4.2) and continued
		// through `run()` (former W4.1). That asymmetry WAS the defect, and
		// it is exactly why the repair belongs at the Resume boundary rather
		// than at `run()`.
		//
		// After ESR-R01 both entries start a FRESH repetition episode, so the
		// pair now asserts EQUIVALENCE: same script, same incumbent
		// thresholds, same tracker, same real runtime — only the entry
		// differs, and neither reterminates.
		const throughRun = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, REPEATED_INPUT],
		});

		await throughRun.session.run("first epoch");
		expect(loopEscalations(throughRun.aborts)).toEqual([]);

		await throughRun.session.run("second epoch");

		// The counter restarted, so the second epoch's single identical call
		// is counted from ONE and does not escalate.
		expect(loopEscalations(throughRun.aborts)).toEqual([]);
		expect(throughRun.executions).toHaveLength(HARD_THRESHOLD);

		// ---- the Resume half that used to reterminate --------------------
		const throughContinue = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, REPEATED_INPUT],
		});

		await throughContinue.session.run("first epoch");
		expect(loopEscalations(throughContinue.aborts)).toEqual([]);

		const resumed = await throughContinue.session.continue();
		expect(loopEscalations(throughContinue.aborts)).toEqual([]);
		expect(throughContinue.executions).toHaveLength(HARD_THRESHOLD);
		expect(resumed.finishReason).toBe("completed");
	});

	it("C02 (ESR-W10): a genuinely PRODUCTIVE post-Resume action continues normally", async () => {
		// STATE-LIFETIME CONTRACT. Resume must continue when continuation is
		// legitimately authorized. The resumed epoch asks a DIFFERENT
		// question, so it is not repeating anything.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, PROJECTIVE_INPUT],
		});

		await harness.session.run("first epoch");
		expect(loopEscalations(harness.aborts)).toEqual([]);

		await harness.session.continue();

		// No escalation, and the productive post-Resume observation really
		// executed.
		expect(loopEscalations(harness.aborts)).toEqual([]);
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
	});
});

// ---------------------------------------------------------------------------
// ESR-01-C1 — the ACTUAL interrupted-Resume trajectory and RESET-SPECIFIC
// NECESSITY.
//
// These witnesses close the two causal conditions ESR-01 left open:
//
//   (1) the preceding execution must genuinely TERMINATE ABNORMALLY (a real
//       intra-epoch hard escalation), not finish normally — W3.2's gap; and
//   (2) the causal variable must be the IMPLICATED TRACKER RESET, with the
//       ACTUAL Resume entry point held constant — W4.1/W4.2's gap.
//
// No production source is changed. No committed state is manufactured and no
// repetition counter is seeded: the counter that decides the resumed epoch's
// fate is the one the PRODUCTION tracker accumulated in the interrupted epoch.
// ---------------------------------------------------------------------------

/** A script whose every turn requests the SAME observation, past the threshold. */
const interruptedScript = () => repeated(HARD_THRESHOLD + 3);

describe("ESR-01-C1: actual interrupted Resume and reset-specific necessity", () => {
	it("W1.1 (C1-W01..W04): a GENUINE intra-epoch hard escalation, then production continue() reterminates on the FIRST post-Resume call", async () => {
		const harness = makeHarness({ script: interruptedScript() });

		// ---- EPOCH 1: the ACTUAL interruption ---------------------------
		// Five consecutive identical calls inside ONE execution epoch must
		// escalate at the INCUMBENT threshold of five. This execution does
		// NOT finish normally.
		const interrupted = await harness.session.run(
			"poll the job until it is ready",
		);

		const preResumeEscalations = loopEscalations(harness.aborts);
		expect(preResumeEscalations).toHaveLength(1);
		// The actual runtime TERMINAL OUTCOME, not a normal finish.
		expect(interrupted.finishReason).toBe("aborted");
		// The escalation fired AT the fifth adjudication: five model
		// requests and five tool starts, and the further scripted calls are
		// never reached.
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
		const requestsBeforeResume = harness.modelRequests();
		expect(requestsBeforeResume).toBe(HARD_THRESHOLD);
		// The count that decided epoch 1's fate, from production.
		expect(escalationReasons(harness.aborts)[0]).toContain(
			`Detected ${HARD_THRESHOLD} consecutive identical calls`,
		);

		// ---- OPERATOR RESUME through the PRODUCTION entry point --------
		const resumed = await harness.session.continue();

		// ---- THE POST-RESUME AUTHORITY DECISION -------------------------
		// The resumed epoch's FIRST adjudication is counted from ONE, so the
		// interrupted epoch's RETAINED five can no longer decide its fate.
		// (Pre-repair this same step observed a SECOND escalation carrying
		// "Detected 6 consecutive identical calls" at iterations = 1.)
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		expect(escalationReasons(harness.aborts)).toHaveLength(1);

		// The identical post-Resume observation genuinely EXECUTED, and the
		// resumed epoch ran its remaining scripted observations to a
		// legitimate terminal outcome.
		expect(harness.executions.length - HARD_THRESHOLD).toBe(
			interruptedScript().length - HARD_THRESHOLD,
		);
		expect(harness.modelRequests()).toBeGreaterThan(requestsBeforeResume);
		expect(resumed.finishReason).toBe("completed");
	});

	it("C02b (C1-W08 CONTROL): after a GENUINE interruption, a DIFFERENT post-Resume observation does NOT trigger the retained heuristic", async () => {
		// CONSERVATION OF THE HEURISTIC'S MEANING. The retained state is
		// SIGNATURE-scoped: it is not a blanket "the next call always
		// escalates". A resumed epoch that asks a genuinely DIFFERENT
		// question must be adjudicated from a fresh run of one.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD), PROJECTIVE_INPUT],
		});

		const interrupted = await harness.session.run("poll the job");
		expect(interrupted.finishReason).toBe("aborted");
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		const executionsBeforeResume = harness.executions.length;
		expect(executionsBeforeResume).toBe(HARD_THRESHOLD);

		const resumed = await harness.session.continue();

		// No second escalation, and the different post-Resume observation
		// really executed — then the script is exhausted and the resumed
		// epoch finishes normally.
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		expect(resumed.finishReason).toBe("completed");
		expect(harness.executions.length - executionsBeforeResume).toBe(1);
	});

	it("C01b (C1-W07 CONTROL): a FRESH execution still escalates on five genuinely consecutive identical calls", async () => {
		// The loop authority is NOT weakened by anything this ACT
		// establishes. A brand-new session's five consecutive identical
		// calls still escalate at the incumbent threshold.
		const harness = makeHarness({ script: interruptedScript() });

		const fresh = await harness.session.run("poll a fresh execution");

		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		expect(fresh.finishReason).toBe("aborted");
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
		expect(escalationReasons(harness.aborts)[0]).toContain(
			`Detected ${HARD_THRESHOLD} consecutive identical calls`,
		);
	});

	// ESR-R01: the former "W2 RESET-SPECIFIC NECESSITY" three-cell ablation
	// has been RETIRED from this suite. Its historical result and the reason
	// the instrument moved are recorded where the test-only
	// `resetSessionLoopTracker` helper used to live (above). Necessity is now
	// demonstrated on the PRODUCTION SOURCE: the single `this.loopTracker
	// .reset()` line in `continue()` is removed in place and R1 is re-run
	// (RED), then restored (GREEN). Keeping a test-only reset on the permanent
	// path would let the suite compensate for an omitted production reset.

	it("C03b (C1-W09 CONTROL, RETARGETED BY ESR-R01): REPEATED Resume — every epoch counts from a FRESH episode and grants NO allowance", async () => {
		// A Resume is not an allowance, and a fresh episode is not a weaker
		// detector. Three consecutive Resumes of the same interrupted session
		// each provide FIVE new consecutive identical calls, so every epoch
		// re-escalates — but each from a count of FIVE, never from the
		// ever-increasing retained count (6, 7, 8) the pre-repair
		// characterization recorded.
		//
		// This is simultaneously the RESUMED GENUINE LOOP control: a real
		// repetition inside a resumed epoch still trips the incumbent
		// threshold, so the repair resets an EPISODE, not the enforcement.
		const harness = makeHarness({
			script: repeated(HARD_THRESHOLD * (1 + 3)),
		});

		const interrupted = await harness.session.run("poll the job");
		expect(interrupted.finishReason).toBe("aborted");
		expect(escalationReasons(harness.aborts)).toHaveLength(1);

		const outcomes: string[] = [];
		for (let resume = 1; resume <= 3; resume++) {
			const result = await harness.session.continue();
			outcomes.push(result.finishReason);
		}

		expect(outcomes).toEqual(["aborted", "aborted", "aborted"]);
		// FOUR escalations: the interrupted epoch plus one per Resume.
		const reasons = escalationReasons(harness.aborts);
		expect(reasons).toHaveLength(1 + 3);
		// EVERY epoch escalated at the INCUMBENT threshold, counted from its
		// own first observation: no inherited count and no allowance.
		for (const reason of reasons) {
			expect(reason).toContain(
				`Detected ${HARD_THRESHOLD} consecutive identical calls`,
			);
		}
		// Each epoch dispatched exactly the threshold's worth of calls.
		expect(harness.executions).toHaveLength(HARD_THRESHOLD * (1 + 3));
	});
});

// ---------------------------------------------------------------------------
// ESR-R01 — EPOCH-LOCAL LOOP-TRACKER LIFECYCLE (permanent regression).
//
// THE CONTRACT THIS ASSERTS
// -------------------------
// Consecutive-repetition state is EXECUTION-EPOCH scoped. State that is
// genuinely TASK-GLOBAL (resource entitlement, recovery accounting, operator
// Stop) must survive a Resume; a repetition EPISODE must not. A new execution
// epoch that the runtime legitimately admits through the production Resume
// entry point starts a FRESH repetition episode, so its FIRST identical
// observation is counted from one — not from the completed epoch's count.
//
// WHY THIS IS THE HISTORICAL INCIDENT'S SHAPE
// -------------------------------------------
// Incident `manual-incident-mxjqp61u-1-adbhcf`: epoch 19 escalated at the
// incumbent threshold of five and ABORTED; epoch 20, entered through Resume,
// escalated at ITERATION 1 on a single tool start. A counter that starts at
// zero cannot reach five on one call, so the resumed escalation was possible
// only because the repetition counter survived the Resume boundary.
//
// This witness is NOT a seeding of the counter and does not reach into the
// tracker: the count that decided the interrupted epoch's fate is the one the
// PRODUCTION tracker accumulated, and the resumed epoch is driven through the
// production `continue()` entry point the host uses. The production
// implementation must supply the reset — nothing here compensates for it.
// ---------------------------------------------------------------------------

describe("ESR-R01: epoch-local repetition state across a legitimately admitted Resume", () => {
	it("R1: an interrupted epoch's repetition episode does not decide the resumed epoch", async () => {
		// Epoch 1 issues five genuinely consecutive identical observations
		// (the incumbent hard threshold) and is therefore interrupted; the
		// resumed epoch asks the SAME question exactly once more and then
		// finishes normally.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD), REPEATED_INPUT, null],
		});

		// ---- 1. GENUINE FIRST-EPOCH HARD ESCALATION ---------------------
		const interrupted = await harness.session.run(
			"poll the job until it is ready",
		);
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		expect(escalationReasons(harness.aborts)[0]).toContain(
			`Detected ${HARD_THRESHOLD} consecutive identical calls`,
		);
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
		const requestsBeforeResume = harness.modelRequests();
		expect(requestsBeforeResume).toBe(HARD_THRESHOLD);

		// ---- 2. ACTUAL ABNORMAL TERMINAL OUTCOME ------------------------
		// The epoch did not finish normally; it was stopped by the runtime.
		expect(interrupted.finishReason).toBe("aborted");

		// ---- 3. LEGITIMATE CONTINUATION OF THE SAME SESSION -------------
		// The exact production Resume entry point (`local-runtime-host.ts`
		// calls `session.agent.continue(...)` for a started session).
		const resumed = await harness.session.continue();

		// ---- 4. NO STALE-COUNTER ESCALATION ON THE FIRST IDENTICAL CALL -
		// The interrupted epoch's single escalation remains the ONLY one. A
		// retained episode would have produced a second escalation here at a
		// count of `HARD_THRESHOLD + 1`.
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
		expect(escalationReasons(harness.aborts)).toHaveLength(1);

		// ---- 5. THE OBSERVATION GENUINELY ENTERS EXECUTION --------------
		// The post-Resume observation is not suppressed: it is dispatched and
		// its result is produced, so the resumed epoch is a real execution.
		expect(harness.executions.length - HARD_THRESHOLD).toBe(1);
		// Two post-Resume model requests: the one that issued the identical
		// observation and the one that finished the epoch.
		expect(harness.modelRequests() - requestsBeforeResume).toBe(2);

		// ---- 6. LEGITIMATE TERMINAL OUTCOME -----------------------------
		expect(resumed.finishReason).toBe("completed");
	});
});

// ---------------------------------------------------------------------------
// ESR-R01 — TASK-GLOBAL AUTHORITY and INTERNAL-CONTINUATION conservation.
//
// The repair resets a REPETITION EPISODE. It must not touch anything
// TASK-GLOBAL, and it must not hand an INTERNAL continuation a detector-reset
// exemption. Both are measured here in the applicable production
// configuration (real SessionRuntime -> real createAgentRuntimeConfig -> real
// AgentRuntime), not from loop counts alone.
// ---------------------------------------------------------------------------

describe("ESR-R01: task-global authority and internal continuation conservation", () => {
	it("C04 (TASK-GLOBAL AUTHORITY): an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished", async () => {
		// The REAL task-global envelope (`ResourceAdmissionEnvelope`), exactly
		// as the task authority owns it, passed through
		// `AgentConfig.resourceBudget` -> `createAgentRuntimeConfig` ->
		// `AgentRuntime`. Its entitlement is the incumbent hard threshold, so
		// the interrupted epoch consumes ALL of it.
		const budget = new ResourceAdmissionEnvelope({
			maxLogicalRequests: HARD_THRESHOLD,
		});
		const harness = makeHarness({
			script: repeated(HARD_THRESHOLD + 6),
			resourceBudget: budget,
		});

		const interrupted = await harness.session.run("poll the job");
		expect(interrupted.finishReason).toBe("aborted");
		expect(loopEscalations(harness.aborts)).toHaveLength(1);

		// MEASURED task-global consumption, read from the production envelope.
		expect(budget.snapshot().logicalRequests).toBe(HARD_THRESHOLD);
		expect(budget.exhausted).toBe(true);

		const requestsBeforeResume = harness.modelRequests();
		const executionsBeforeResume = harness.executions.length;

		// THREE Resumes of the exhausted task. Each must be REFUSED by the
		// authoritative admission seam, whichever truthful non-success shape
		// the run path surfaces (a denied admission result, or the typed
		// rejection).
		const outcomes: Array<"denied" | "admitted"> = [];
		for (let resume = 1; resume <= 3; resume++) {
			try {
				const result = await harness.session.continue();
				outcomes.push(
					result.finishReason === "error" &&
						result.text.includes("Inference admission denied")
						? "denied"
						: "admitted",
				);
			} catch (error) {
				outcomes.push(
					error instanceof Error &&
						error.message.includes("Inference admission denied")
						? "denied"
						: "admitted",
				);
			}
		}
		expect(outcomes).toEqual(["denied", "denied", "denied"]);

		// NO provider dispatch and NO tool execution in any resumed epoch.
		expect(harness.modelRequests()).toBe(requestsBeforeResume);
		expect(harness.executions.length).toBe(executionsBeforeResume);
		// A Resume grants NO new entitlement: consumption is unchanged.
		expect(budget.snapshot().logicalRequests).toBe(HARD_THRESHOLD);
		expect(budget.exhausted).toBe(true);
	});

	it("C05 (INTERNAL CONTINUATION CONSERVATION): an auth-retried attempt keeps its repetition episode", async () => {
		// Three identical calls are issued in the first attempt; the FOURTH
		// model attempt fails with an auth-like error. The PRODUCTION
		// auth-retry (`executeRunWithAuthRetry` -> `executeRunInternal({
		// isContinue: true })`) then re-enters the SAME execution epoch with
		// refreshed credentials and never passes through `continue()`.
		//
		// If an internal continuation obtained a detector reset, the retried
		// attempt would restart at ONE and this epoch could no longer reach
		// the incumbent threshold. The load-bearing observation is that the
		// epoch still escalates AT FIVE, counted ACROSS the retried attempt.
		const harness = makeHarness({
			script: repeated(HARD_THRESHOLD + 3),
			failure: {
				turn: HARD_THRESHOLD - 1,
				message:
					"Unauthorized: Please make sure you're using the latest version of Cline and re-authenticate your Cline account.",
			},
			onAuthError: async () => true,
		});

		const result = await harness.session.run("poll the job");

		// The production internal continuation actually happened.
		expect(harness.onAuthErrorCalls()).toBe(1);
		// The repetition episode SURVIVED it.
		const reasons = escalationReasons(harness.aborts);
		expect(reasons).toHaveLength(1);
		expect(reasons[0]).toContain(
			`Detected ${HARD_THRESHOLD} consecutive identical calls`,
		);
		expect(result.finishReason).toBe("aborted");
		// Three calls before the failed attempt, two in the retried attempt
		// (the fifth escalates after it was dispatched).
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
	});
});

