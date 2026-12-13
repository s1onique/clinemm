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
import { createAgentRuntime } from "@cline/agents";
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
): AgentModel {
	let turn = 0;
	return {
		async stream(
			_request: AgentModelRequest,
		): Promise<AsyncIterable<AgentModelEvent>> {
			onRequest?.();
			turn += 1;
			const thisTurn = turn;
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
}): Harness {
	const { sink, aborts } = makeCollectingSink();
	const executions: string[] = [];
	let requestCount = 0;

	// ONE model instance for the whole harness: its turn index advances
	// across the execution-epoch boundary, exactly as a real provider
	// conversation does.
	const model = makeTurnScriptedModel(config.script, () => {
		requestCount += 1;
	});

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
 * W2 ABLATION SEAM — the SESSION-OWNED production `LoopDetectionTracker`,
 * reached only to call its OWN incumbent `reset()`.
 *
 * WHY A CAST IS LEGITIMATE HERE AND NOWHERE ELSE
 * ----------------------------------------------
 * W2 must hold the ACTUAL Resume entry point (`continue()`) and every
 * unrelated authority input CONSTANT, and change ONLY the implicated
 * tracker reset. There is no incumbent seam that performs "reset the loop
 * tracker and nothing else", and this ACT is forbidden from introducing a
 * PERMANENT testing API. So the ablation uses the production tracker's own
 * existing `reset()` — the exact narrower repair surface under
 * consideration — through the existing type-erasing test cast pattern the
 * incumbent suites already use for private reach-in probes.
 *
 * It is NOT a counter seed: nothing is written into `lastToolName`,
 * `lastToolSignature` or `consecutiveIdenticalCount`. It only REMOVES the
 * retained episode-local repetition state, which is precisely the
 * ablated variable.
 */
function resetSessionLoopTracker(session: SessionRuntime): void {
	(
		session as unknown as { readonly loopTracker: { reset(): void } }
	).loopTracker.reset();
}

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

	it("W3.2 (ESR-W03/W04 RETAINED CHARACTERIZATION): NORMAL-completion continuation — Resume reterminates on the FIRST post-Resume call", async () => {
		// RETAINED CROSS-BOUNDARY REPETITION-RETENTION CHARACTERIZATION.
		//
		// This is NOT the historical interrupted-Resume reproduction: the
		// preceding epoch here finishes NORMALLY (`null` = clean finish), so
		// no execution ever terminated abnormally. It is retained because it
		// isolates counter SURVIVAL across the production Resume boundary
		// with no stop in the picture at all — a necessary but NOT
		// sufficient condition of the historical shape. The ACTUAL
		// abnormal-termination trajectory is W1.1 below.
		//
		// Epoch 1 issues FOUR identical observations and then ends
		// NORMALLY, so the repetition counter is left at 4 and no stop
		// occurs.
		//
		// The resumed epoch then asks the SAME question ONE more time.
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
		await harness.session.continue();

		const escalations = loopEscalations(harness.aborts);
		// IMMEDIATE RETERMINATION. A SINGLE call in the resumed epoch cannot
		// reach a threshold of five from a zero counter. It escalated, so the
		// repetition counter survived the Resume boundary.
		expect(escalations).toHaveLength(1);
		// The resumed epoch dispatched EXACTLY ONE call before being stopped —
		// the historical epoch-20 shape (1 tool start, 0 tool finishes).
		expect(harness.executions.length - executionsBeforeResume).toBe(1);
	});

	it("W4.1 (ESR-W05/W06 NECESSITY): the SAME repetition across the SAME boundary does NOT reterminate through run()", async () => {
		// ABLATION. Every input is identical to W3.2 — same repeated
		// observation, same incumbent thresholds, same loop tracker, same
		// real runtime, same turn script. The ONLY changed variable is the
		// boundary entry point: `run()` instead of `continue()`.
		//
		// `run()` calls `resetConversationBoundaryTrackers()` ->
		// `loopTracker.reset()`. `continue()` does not.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, REPEATED_INPUT],
		});

		await harness.session.run("first epoch");
		expect(loopEscalations(harness.aborts)).toEqual([]);

		await harness.session.run("second epoch");

		// The counter restarted, so the resumed epoch's single identical call
		// is counted from ONE and does not escalate. The behaviour DISAPPEARS
		// when only the boundary entry changes.
		expect(loopEscalations(harness.aborts)).toEqual([]);
		expect(harness.executions).toHaveLength(HARD_THRESHOLD);
	});

	it("W4.2 (ESR-W06 RESTORE): restoring the continue() entry point RETURNS the retermination", async () => {
		// The other half of necessity: with the causal condition restored,
		// the behaviour returns.
		const harness = makeHarness({
			script: [...repeated(HARD_THRESHOLD - 1), null, REPEATED_INPUT],
		});

		await harness.session.run("first epoch");
		expect(loopEscalations(harness.aborts)).toEqual([]);

		await harness.session.continue();
		expect(loopEscalations(harness.aborts)).toHaveLength(1);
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

		// EXACTLY ONE post-Resume model request and EXACTLY ONE post-Resume
		// tool call: the historical epoch-20 shape — one model request, one
		// tool start, no tool finish.
		expect(harness.modelRequests() - requestsBeforeResume).toBe(1);
		expect(harness.executions.length - HARD_THRESHOLD).toBe(1);

		// ---- THE ACTUAL POST-RESUME AUTHORITY DECISION ------------------
		// The resumed epoch's FIRST adjudication escalated, so the resumed
		// run terminated again. A counter that starts from zero cannot
		// reach five on ONE call.
		expect(loopEscalations(harness.aborts)).toHaveLength(2);
		expect(resumed.finishReason).toBe("aborted");
		expect(resumed.iterations).toBe(1);

		// THE EXACT COUNTER VALUE AT THE DECISION, from production: the
		// resumed adjudication saw the RETAINED five plus its own call. This
		// is the archive's deduced value made observable — not seeded here,
		// accumulated by the tracker in the interrupted epoch.
		expect(escalationReasons(harness.aborts)[1]).toContain(
			`Detected ${HARD_THRESHOLD + 1} consecutive identical calls`,
		);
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

	it("W2 (C1-W05/W06): RESET-SPECIFIC NECESSITY — the erroneous first-round escalation appears, disappears and returns with ONLY the implicated tracker reset changed", async () => {
		// THE ABLATION. The Resume entry point is `continue()` in ALL THREE
		// cells, and every other authority input is identical: same
		// observation, same incumbent thresholds, same production tracker,
		// same real runtime, same turn script, same interrupted epoch.
		//
		// A  — incumbent Resume, the implicated reset OMITTED.
		// B  — the SAME Resume with ONLY the implicated tracker reset.
		// A′ — the incumbent omission RESTORED.
		//
		// The earlier run()-vs-continue() comparison (W4.1/W4.2) changed the
		// BOUNDARY ENTRY POINT, so it established entry-point dependence
		// only. This one holds the entry point constant and changes nothing
		// but the reset.

		// ---- A: incumbent Resume (reset omitted) -----------------------
		const a = makeHarness({ script: interruptedScript() });
		const aInterrupted = await a.session.run("poll the job");
		expect(aInterrupted.finishReason).toBe("aborted");
		const aBefore = loopEscalations(a.aborts).length;
		expect(aBefore).toBe(1);
		const aResumed = await a.session.continue();
		const aPostResumeEscalations =
			loopEscalations(a.aborts).length - aBefore;

		// ---- B: same Resume, ONLY the tracker reset introduced ---------
		const b = makeHarness({ script: interruptedScript() });
		const bInterrupted = await b.session.run("poll the job");
		expect(bInterrupted.finishReason).toBe("aborted");
		const bBefore = loopEscalations(b.aborts).length;
		expect(bBefore).toBe(1);
		resetSessionLoopTracker(b.session);
		const bResumed = await b.session.continue();
		const bPostResumeEscalations =
			loopEscalations(b.aborts).length - bBefore;

		// ---- A′: incumbent omission restored ---------------------------
		const aPrime = makeHarness({ script: interruptedScript() });
		const aPrimeInterrupted = await aPrime.session.run("poll the job");
		expect(aPrimeInterrupted.finishReason).toBe("aborted");
		const aPrimeBefore = loopEscalations(aPrime.aborts).length;
		expect(aPrimeBefore).toBe(1);
		const aPrimeResumed = await aPrime.session.continue();
		const aPrimePostResumeEscalations =
			loopEscalations(aPrime.aborts).length - aPrimeBefore;

		// ---- THE DISCRIMINATOR -----------------------------------------
		// APPEARS: the incumbent Resume reterminates on its first call.
		expect(aPostResumeEscalations).toBe(1);
		expect(aResumed.finishReason).toBe("aborted");
		expect(aResumed.iterations).toBe(1);

		// DISAPPEARS: with ONLY the tracker reset introduced, the identical
		// Resume continues instead of escalating.
		expect(bPostResumeEscalations).toBe(0);
		expect(bResumed.finishReason).toBe("completed");
		// The reset removed ONLY the episode-local repetition state: the
		// resumed epoch really ran its remaining scripted observations.
		expect(b.executions.length - HARD_THRESHOLD).toBe(
			interruptedScript().length - HARD_THRESHOLD,
		);

		// RETURNS: restoring the omission restores the escalation.
		expect(aPrimePostResumeEscalations).toBe(1);
		expect(aPrimeResumed.finishReason).toBe("aborted");
		expect(aPrimeResumed.iterations).toBe(1);
	});

	it("C03b (C1-W09 CONTROL): REPEATED Resume reterminates every time and replenishes NO allowance", async () => {
		// A Resume is not an allowance. Three consecutive Resumes of the
		// same interrupted session each reterminate on their FIRST call, and
		// the retained count STRICTLY INCREASES (6, 7, 8) — so the boundary
		// neither grants an execution allowance nor silently re-arms the
		// heuristic. The count is the one the production tracker accumulated;
		// nothing is seeded here.
		const harness = makeHarness({ script: repeated(HARD_THRESHOLD + 6) });

		const interrupted = await harness.session.run("poll the job");
		expect(interrupted.finishReason).toBe("aborted");
		expect(escalationReasons(harness.aborts)).toHaveLength(1);

		const outcomes: string[] = [];
		for (let resume = 1; resume <= 3; resume++) {
			const result = await harness.session.continue();
			outcomes.push(result.finishReason);
		}

		expect(outcomes).toEqual(["aborted", "aborted", "aborted"]);
		// FOUR escalations total: the interrupted epoch plus one per Resume.
		expect(loopEscalations(harness.aborts)).toHaveLength(1 + 3);
		const reasons = escalationReasons(harness.aborts);
		expect(reasons[1]).toContain(
			`Detected ${HARD_THRESHOLD + 1} consecutive identical calls`,
		);
		expect(reasons[2]).toContain(
			`Detected ${HARD_THRESHOLD + 2} consecutive identical calls`,
		);
		expect(reasons[3]).toContain(
			`Detected ${HARD_THRESHOLD + 3} consecutive identical calls`,
		);
	});
});

