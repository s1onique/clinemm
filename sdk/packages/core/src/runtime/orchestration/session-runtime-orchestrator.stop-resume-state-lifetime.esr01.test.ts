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
	readonly script: readonly Record<string, unknown>[];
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

	it("W3.2 (ESR-W03/W04): Resume via the PRODUCTION continue() path reterminates on the FIRST post-Resume call", async () => {
		// THE INCIDENT SHAPE. Epoch 1 issues FOUR identical observations and
		// then ends NORMALLY (`null` = clean finish), so the repetition
		// counter is left ARMED at 4 but no stop occurs — exactly how epoch 19
		// ended: four identical calls since the last break.
		//
		// The resumed epoch then asks the SAME question ONE more time, which
		// is the historical epoch-20 shape (one tool call, no tool finish).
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
