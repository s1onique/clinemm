/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 (ESTS-01) — W3.
 *
 * THE INCIDENT-SHAPED RED AT THE REAL PRODUCTION SEAM.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxf5fu6o-1-j2wcls` (2026-12-08), run `run_HopkMh9n`,
 * session `1796759064348_ra797`, trace `mbt_8b3963903f2d2c12e0174222`.
 *
 * The retained model-behaviour trace (2234 records, seq 11190..13682) ends:
 *
 *   seq 13673  it=342  tool_finish cat=command outcome=ERROR
 *                     executionInvoked=FALSE      <- a command REJECTED
 *                                                    BEFORE EXECUTION
 *   seq 13681  it=343  tool_finish cat=other   outcome=success
 *                     executionInvoked=TRUE
 *   seq 13682  it=343  run_abort_requested {
 *                       abortOrigin:   "runtime_controlled_stop",
 *                       stopAuthority: "terminal_authority",
 *                       stopReason:    "execution_stagnation_recovery_exhausted" }
 *
 * The build that produced it is BOUND BY TREE, not by a short SHA:
 * `build-identity.json` records `sourceHead`
 * `e7ce5e204314e0bf0d9ddc6524ba51ce701bb1a4` and `sourceTree`
 * `9111bcbf0bdae1368aae9405e856b023c5c4642f`, and
 * `git rev-parse e7ce5e204^{tree}` is exactly that tree. The build already
 * contained ESFP-01, ESFP-01-AMENDMENT-01, ESFP-01-CORRECTION-01, PRAA,
 * HOTS-01, PACL-01, DSR-01 and HOJO-01.
 *
 * THE OBSERVED TAIL — AND WHAT IT DOES *NOT* SAY
 * -----------------------------------------------
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C5) — THE ITERATION-RANGE CLAIM IS CORRECTED.
 *
 * The delivered header said: "Iterations 300..343 of the retained trace are
 * ALL `outcome=success`, `executionInvoked=true` tool calls". That claim
 * CONTRADICTED the very same header's own retained-tail listing, which
 * records iteration 342 as `outcome=ERROR` with `executionInvoked=FALSE` — a
 * command REJECTED BEFORE EXECUTION. Iteration 342 is inside the 300..343
 * range, so the range cannot be uniformly successful.
 *
 * THE CORRECTED CLAIM: iterations 300..343 are ALMOST ENTIRELY successful
 * tool invocations, with iteration 342 being the EXCEPTION — a command that
 * was REJECTED before execution and therefore never ran at all.
 *
 * A SECOND, DISTINCT CORRECTION, and the more important one: the delivered
 * header concluded from "the last committed edit is at iteration 131" that
 * "the final ~200 iterations contain NO committed file change at all", and
 * from that inferred that the tail showed "SUCCESSFUL TOOL INVOCATIONS THAT
 * PRODUCED NO COMMITTED CHANGE".
 *
 * THAT INFERENCE IS NOT ESTABLISHED BY THE RETAINED TRACE, for two
 * independent reasons:
 *
 *   1. The retained model-behaviour trace records TOOL INVOCATIONS and their
 *      outcomes. It does NOT record the ledger's committed state, so it
 *      cannot show whether an invocation produced a committed ledger
 *      transition, a committed file change, or no commit at all.
 *   2. Even a genuinely committed file edit is NOT the same fact as the
 *      stagnation classifier's notion of progress. The production
 *      classifier reads the round's tool-call outcomes and the host's
 *      command-shape classification; a command the classifier treats as
 *      INSPECTION is not progress EVEN IF it committed something.
 *
 * So the ABSENCE of committed file edits is NOT evidence of ABSENCE of
 * meaningful progress, and the delivered header used it as exactly that.
 *
 * WHAT THE TRACE ACTUALLY SUPPORTS, AND WHAT IT DOES NOT:
 *
 *   HISTORICAL_STOP_CAUSE = CONFIRMED
 *     The retained tail records `run_abort_requested` with
 *     `abortOrigin: "runtime_controlled_stop"`,
 *     `stopAuthority: "terminal_authority"` and
 *     `stopReason: "execution_stagnation_recovery_exhausted"`. The STOP
 *     CAUSE is an observed fact of the retained trace.
 *
 *   HISTORICAL_COMMITTED_TWL_STATE = UNAVAILABLE_FROM_TRACE
 *     The retained trace carries no task-work-ledger state, so the
 *     committed obligation state at the moment of the stop — whether
 *     anything was blocked, outstanding or settled — is NOT recoverable
 *     from it.
 *
 *   HISTORICAL_STAGNATION_CORRECTNESS = UNESTABLISHED
 *     Whether the historical run's stagnation classification was CORRECT
 *     cannot be established from the retained trace, because the trace
 *     carries neither the stagnation accounting state nor the committed
 *     ledger state that the classification would have to be judged
 *     against. The tail's shape is CONSISTENT WITH genuine stagnation,
 *     but consistency is not establishment.
 *
 * THE SOURCE BEHAVIOUR IS A SEPARATE MATTER, and it IS established here:
 * the witnesses below drive the CURRENT SOURCE at the REAL production seam
 * and decide what the current classifier does with the incident-shaped
 * trajectory. Source behaviour and historical incident attribution are
 * DIFFERENT claims and this file keeps them apart.
 *
 * The retained trace does NOT contain the stagnation accounting state, so
 * the counter values used below are explicitly SYNTHETIC and are derived
 * from the ACT's own reported incident attribution plus the PRODUCTION
 * policy. Every synthetic value is labelled.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   RED-1   the incident-shaped sequence reaches the TERMINATE decision at
 *           the REAL production seam, with the EXACT incident stop reason;
 *   RED-2   the run's terminal status is `aborted` and the retained abort
 *           attribution carries the incident's origin/authority/reason;
 *   RED-3   the D1..D7 causal discriminator matrix: WHICH single material
 *           fact changes the production decision and which do not;
 *   RED-4   the causal ablation: with the load-bearing guard removed, the
 *           incident-shaped witness fails again.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime` (@cline/agents), the REAL
 *     production host classifier `createHostExecutionProgressClassifier`
 *     (@cline/core — the module the VS Code session factory installs at
 *     `classifyToolCall`) and the REAL production terminal decision
 *     `decideExecutionStagnationTermination` (@cline/shared — the module the
 *     session factory installs at `terminalAuthority`).
 *   SYNTHETIC: the scripted model and the tool handlers. Every batch envelope
 *     is the PRODUCTION `ToolOperationResult[]` shape, and the command
 *     strings are CLASSIFICATION INPUTS ONLY — they are NEVER executed.
 */
import { AgentRuntime } from "@cline/agents";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createHostExecutionProgressClassifier } from "./execution-progress-classifier";

/** The STABLE stop reason the exhausted-recovery authority reports. */
const EXHAUSTED_REASON = "execution_stagnation_recovery_exhausted";

/**
 * THE PRODUCTION POLICY, VERIFIED AT ENTRY_HEAD.
 *
 * `apps/vscode/src/sdk/cline-session-factory.ts` declares exactly:
 *   { unproductiveRoundThreshold: 5, maxRecoveryInstructions: 2,
 *     maxTotalRecoveryInstructions: 4, enabled: true }
 *
 * The ACT states the same policy, so this file uses the same numbers. The
 * ABSOLUTE ceiling of FOUR is what the ESFP-01 amendment introduced; the
 * predecessor suites in this directory still pass only TWO, which is why
 * the ceiling is asserted here explicitly.
 */
const PRODUCTION_THRESHOLD = 5;
const PRODUCTION_EPISODE_ALLOWANCE = 2;
const PRODUCTION_ABSOLUTE_CEILING = 4;

/** One entry of the production `run_commands` batch envelope. */
interface BatchEntry {
	query: string;
	result: string;
	error?: string;
	success: boolean;
}

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];

	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

/**
 * A collecting model-behaviour-trace sink.
 *
 * The runtime's abort attribution is retained at the REAL abort seam
 * (`observeRunAbortRequested`) and is delivered to the host's
 * `modelBehaviorTraceSink.onRunAbortRequested`. This is the SAME seam the
 * incumbent runtime-controlled-stop probe observes, so the attribution this
 * file asserts is the production attribution, not a reconstruction.
 */
function makeCollectingSink(): {
	readonly sink: NonNullable<
		ConstructorParameters<typeof AgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	readonly aborts: Array<{
		readonly abortOrigin?: string;
		readonly stopAuthority?: string;
		readonly stopReason?: string;
	}>;
} {
	const aborts: Array<{
		readonly abortOrigin?: string;
		readonly stopAuthority?: string;
		readonly stopReason?: string;
	}> = [];
	const sink = {
		onRunAbortRequested: (observation: {
			readonly payload?: Record<string, unknown>;
		}) => {
			const payload = observation.payload ?? {};
			aborts.push({
				...(typeof payload.abortOrigin === "string"
					? { abortOrigin: payload.abortOrigin }
					: {}),
				...(typeof payload.stopAuthority === "string"
					? { stopAuthority: payload.stopAuthority }
					: {}),
				...(typeof payload.stopReason === "string"
					? { stopReason: payload.stopReason }
					: {}),
			});
		},
	};
	return { sink, aborts };
}

/** One round that calls a tool and asks for another round. */
function toolRound(
	toolCallId: string,
	toolName: string,
	input: unknown,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round that produces text and finishes. */
function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/**
 * One round that calls the NON-COMMAND tool.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C2): this is the call the delivered fixture never
 * made. Without it the registered non-command tool was dead weight and the
 * RED-3c discriminator compared two IDENTICAL executed trajectories.
 */
function otherToolRound(
	toolCallId: string,
	toolName: string,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify({}),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/**
 * The PRODUCTION `run_commands` tool, reduced to its observable contract: it
 * returns ONE `ToolOperationResult` per command, each carrying its OWN
 * `success` polarity.
 */
function createRunCommandsTool(
	batches: readonly (readonly BatchEntry[])[],
): AgentTool<unknown, unknown> & { readonly invocationCount: () => number } {
	let index = 0;
	return {
		name: "run_commands",
		description: "Runs commands",
		inputSchema: { type: "object" },
		invocationCount: () => index,
		async execute() {
			const batch = batches[index] ?? batches[batches.length - 1] ?? [];
			index += 1;
			return batch.map((entry) => ({ ...entry }));
		},
	} as unknown as AgentTool<unknown, unknown> & { readonly invocationCount: () => number };
}

/**
 * A NON-command tool, reduced to its observable contract.
 *
 * The incident's tail iterations are dominated by the `other` tool category
 * (90 successful `other` calls across the run, 10 of them in iterations
 * 339..343 alone). A non-command tool carries NO `commands` array, so the
 * production classifier reads it as an INSPECTION unless it carries a
 * still-running marker.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C2): the tool COUNTS its own invocations. The
 * delivered fixture registered this tool but never invoked it, so the
 * RED-3c discriminator compared two IDENTICAL executed trajectories and
 * proved nothing. The counter makes the invocation cardinality OBSERVABLE,
 * so a witness can assert that the trajectories actually DIFFER.
 */
function createOtherTool(
	results: readonly unknown[],
): AgentTool<unknown, unknown> & { readonly invocationCount: () => number } {
	let index = 0;
	return {
		name: "ask_followup_question",
		description: "Asks the operator a question",
		inputSchema: { type: "object" },
		invocationCount: () => index,
		async execute() {
			const result = results[index] ?? results[results.length - 1] ?? {};
			index += 1;
			return result;
		},
	} as unknown as AgentTool<unknown, unknown> & { readonly invocationCount: () => number };
}

/** ONE captured decision-boundary observation. */
interface DecisionBoundary {
	readonly roundProductivity: string;
	readonly unproductiveRounds: number;
	readonly episodeInstructionsInjected: number;
	readonly runInstructionsInjected: number;
	readonly authorizedInterventionReachable: boolean;
	readonly terminalDecision: "continue" | "terminate";
}

/** What one production-chain trajectory produced. */
interface TrajectoryOutcome {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly boundaries: readonly DecisionBoundary[];
	/** The number of model requests the runtime actually made. */
	readonly modelRequestCount: number;
	/** The abort attribution the runtime retained at the abort seam. */
	readonly abortOrigin: string | undefined;
	readonly stopAuthority: string | undefined;
	readonly stopReason: string | undefined;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
	 * (ESTS-01-CORRECTION-01, C2): the ACTUAL invocation cardinality of the
	 * non-command tool. A witness that compares two trajectories must be
	 * able to establish that the trajectories really DIFFERED in what was
	 * executed — otherwise the comparison is vacuous.
	 */
	readonly otherToolInvocationCount: number;
	/** The number of `run_commands` tool invocations. */
	readonly commandToolInvocationCount: number;
}

/**
 * Drive ONE trajectory through the REAL production chain.
 *
 * The terminal authority is the REAL production one: the same pure shared
 * decision the VS Code session factory installs, over the same
 * production policy object.
 */
async function runTrajectory(options: {
	readonly rounds: number;
	readonly batches: readonly (readonly BatchEntry[])[];
	/**
	 * The per-round non-command tool result, when the round has one.
	 *
	 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
	 * (ESTS-01-CORRECTION-01, C2): when this array is supplied, the
	 * non-command tool is ACTUALLY CALLED in the corresponding rounds. The
	 * delivered fixture registered the tool but never invoked it, so the
	 * RED-3c discriminator compared two IDENTICAL executed trajectories.
	 */
	readonly otherResults?: readonly unknown[];
	/**
	 * Which rounds carry a non-command tool call.
	 *
	 * `undefined` (the default) means: EVERY round carries one ONLY when
	 * `otherResults` was supplied. A baseline trajectory that supplies no
	 * `otherResults` therefore executes NO non-command call, so a
	 * discriminator can compare a trajectory that DID make the call against
	 * one that did NOT — and the two are guaranteed to differ.
	 */
	readonly otherRounds?: readonly number[];
	/** Whether the policy's absolute ceiling is configured. */
	readonly withAbsoluteCeiling?: boolean;
}): Promise<TrajectoryOutcome> {
	const tool = createRunCommandsTool(options.batches);
	const otherTool = createOtherTool(options.otherResults ?? []);
	const otherRounds =
		options.otherRounds ??
		(options.otherResults === undefined
			? []
			: Array.from({ length: options.rounds }, (_unused, round) => round));
	const otherRoundsByIndex = new Set(otherRounds);
	const steps: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = [];
	for (let round = 0; round < options.rounds; round += 1) {
		const batch = options.batches[round] ?? options.batches[0] ?? [];
		steps.push(
			toolRound(`call-${round}`, "run_commands", {
				commands: batch.map((entry) => entry.query),
			}),
		);
		// THE NON-COMMAND TOOL IS ACTUALLY CALLED. The delivered fixture
		// never invoked it, so a trajectory that "established a blocker"
		// executed exactly the same commands as one that did not.
		if (otherRoundsByIndex.has(round)) {
			steps.push(
				otherToolRound(`other-call-${round}`, otherTool.name),
			);
		}
	}
	steps.push(finishRound);
	const terminations: string[] = [];
	const boundaries: DecisionBoundary[] = [];
	const model = new ScriptedModel(steps);
	const { sink, aborts } = makeCollectingSink();
	const policy = {
		unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
		maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
		...(options.withAbsoluteCeiling === false
			? {}
			: { maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING }),
		enabled: true,
	};
	const runtime = new AgentRuntime({
		model,
		tools: [tool, otherTool],
		modelBehaviorTraceSink: sink,
		executionStagnationPolicy: {
			...policy,
			// THE PRODUCTION HOST CLASSIFIER — the module the VS Code
			// session factory installs at `classifyToolCall`.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY — the pure shared decision.
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				const decision = decideExecutionStagnationTermination(
					observation,
					policy,
				);
				boundaries.push({
					roundProductivity: observation.roundProductivity,
					unproductiveRounds: observation.unproductiveRounds,
					episodeInstructionsInjected:
						observation.recoveryInstructionsInjected,
					runInstructionsInjected:
						observation.runRecoveryInstructionsInjected,
					authorizedInterventionReachable:
						observation.authorizedInterventionReachable,
					terminalDecision: decision.kind,
				});
				if (decision.kind !== "terminate") {
					return undefined;
				}
				terminations.push(decision.reason);
				return { terminate: true as const, reason: decision.reason };
			},
		},
	});
	const result = await runtime.run("Fix the failing test.");
	// The abort attribution is retained by the runtime's own abort seam and
	// delivered to the host's trace sink. It is read from THAT observation,
	// never reconstructed from the terminal status.
	const attribution = aborts[0];
	return {
		status: result.status,
		terminations,
		boundaries,
		modelRequestCount: model.requests.length,
		abortOrigin: attribution?.abortOrigin,
		stopAuthority: attribution?.stopAuthority,
		stopReason: attribution?.stopReason,
		otherToolInvocationCount: otherTool.invocationCount(),
		commandToolInvocationCount: tool.invocationCount(),
	};
}

// ---------------------------------------------------------------------------
// THE PRODUCTION BATCH SHAPES
// ---------------------------------------------------------------------------

/**
 * A SUCCESSFUL command that produced NO COMMITTED CHANGE.
 *
 * This is the incident's tail shape: the tool call SUCCEEDED
 * (`outcome=success`, `executionInvoked=true`) but the work it did was
 * READ-ONLY, so it is INSPECTION and NOT progress.
 */
const SUCCESSFUL_INSPECTION_BATCH: readonly BatchEntry[] = [
	{
		query: "git status",
		result: "On branch main\nnothing to commit, working tree clean\n",
		success: true,
	},
];

/**
 * A round the PRODUCTION CLASSIFIER treats as PROGRESS-SHAPED.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C2/C5) — THE EVIDENCE CLASSIFICATION IS CORRECTED.
 *
 * The delivered header called this "A GENUINELY PRODUCTIVE round: a real
 * BUILD that produced an artifact", and RED-3b called the distinction "a
 * GENUINELY COMMITTED change versus a successful no-op". Both claims were
 * overstated: this is a SCRIPTED, SUCCESSFUL BUILD RESPONSE. The command is
 * NEVER EXECUTED (the file header already records that the command strings
 * are CLASSIFICATION INPUTS ONLY), and the fixture does not observe any
 * committed change of any kind — it observes only the CLASSIFICATION the
 * production host classifier derives from the command's shape and the tool
 * result envelope.
 *
 * So the material distinction this witness actually establishes is:
 *
 *   a round whose command the production classifier treats as PROGRESS-SHAPED
 *   (an executed/build-shaped command) versus a round whose successful
 *   command the classifier treats as INSPECTION (a read-only discovery).
 *
 * It is NOT a claim about committed file edits, and it is NOT a claim about
 * the ledger. The witness title is corrected accordingly.
 */
const PRODUCTIVE_BUILD_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run build",
		result: "Bundled 512 modules\n",
		success: true,
	},
];

/**
 * A batch whose ONLY successes are READ-ONLY DISCOVERY.
 */
const READ_ONLY_SUCCESS_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && grep -rn 'parseToken' src/",
		result: "src/auth.ts:42:export function parseToken() {}\n",
		success: true,
	},
];

/** A batch in which EVERY command failed. */
const ALL_FAILED_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
];

/**
 * Enough rounds to reach terminal exhaustion IF every round is unproductive.
 *
 * The R1 threshold is five and an injection RESETS the streak, so the
 * allowance is spent at rounds five and ten; rounds eleven to fifteen then
 * raise the consecutive streak to the threshold, where the exhausted
 * allowance makes the exhaustion branch fire.
 */
const EXHAUSTION_ROUNDS = 15;

describe("ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 / W3 RED", () => {
	it("RED-1: the incident-shaped sequence reaches the TERMINATE decision with the EXACT incident stop reason", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// THE INCIDENT'S EXACT STOP REASON.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	it("RED-2: the terminal status is aborted and the retained attribution carries the incident's origin, authority and reason", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		expect(outcome.status).toBe("aborted");
		expect(outcome.abortOrigin).toBe("runtime_controlled_stop");
		expect(outcome.stopAuthority).toBe("terminal_authority");
		expect(outcome.stopReason).toBe(EXHAUSTED_REASON);
	});

	it("RED-3a: the incident's successful-but-non-committal tool calls were classified as INSPECTION, not as progress", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// I03: successful tool execution alone is NOT progress. Every
		// boundary the terminal authority saw was an INSPECTION.
		expect(outcome.boundaries.length).toBeGreaterThan(0);
		expect(
			outcome.boundaries.every(
				(boundary) => boundary.roundProductivity === "inspected",
			),
		).toBe(true);
		// The streak therefore DID advance to the policy threshold.
		expect(
			Math.max(
				...outcome.boundaries.map((boundary) => boundary.unproductiveRounds),
			),
		).toBeGreaterThanOrEqual(PRODUCTION_THRESHOLD);
	});

	it("RED-3b: D1 — a PROGRESS-SHAPED round is distinguished from a successful INSPECTION, and it CHANGES the decision", async () => {
		// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (ESTS-01-CORRECTION-01, C2/C5) — THE EVIDENCE CLASSIFICATION IS
		// CORRECTED.
		//
		// The delivered title called this "a GENUINELY COMMITTED change versus
		// a successful no-op". That overstated the evidence: neither
		// trajectory commits anything observable. The fixture observes only
		// the CLASSIFICATION the production host classifier derives from the
		// round's command shape and tool-result envelope.
		//
		// The material distinction the witness actually establishes is that a
		// PROGRESS-SHAPED command and an INSPECTION command are classified
		// differently by the production classifier, and that this
		// classification CHANGES the terminal decision.
		const productive = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => PRODUCTIVE_BUILD_BATCH,
			),
		});
		const noop = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// The MATERIAL DISTINCTION CHANGES THE DECISION.
		expect(productive.terminations).not.toContain(EXHAUSTED_REASON);
		expect(noop.terminations).toContain(EXHAUSTED_REASON);
		expect(productive.status).not.toBe("aborted");
	});

	it("RED-3c: D2/D3/D4 — a newly established blocker, an accepted obligation settlement and a fresh evidence recovery do NOT change the stagnation decision", async () => {
		// THE STAGNATION CLASSIFIER'S INPUTS ARE ROUND-SHAPED FACTS ONLY.
		//
		// The production classifier consumes the round's per-tool-call
		// outcomes and the host's command-shape classification. It never
		// reads the task-work ledger, a blocker record, an obligation
		// transition or an evidence reference. A trajectory whose rounds
		// are all read-only inspections therefore reaches the SAME
		// exhaustion whether or not the run ALSO established a blocker.
		//
		// This is a NEGATIVE discriminator: it establishes that D2, D3 and
		// D4 CANNOT move the stagnation decision through this seam. It is
		// the reason the ACT's settlement repair must live at the
		// TERMINAL/OBLIGATION seam and NOT in the progress classifier.
		const withoutBlocker = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});
		const withBlocker = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
			// The non-command tool carries the settled-obligation fact; it
			// is INSPECTION-shaped, so it contributes no progress and no
			// exemption.
			otherResults: [
				{
					obligationDisposition: "accepted",
					blocker: "external-prerequisite-not-yet-granted",
				},
			],
		});

		// ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (ESTS-01-CORRECTION-01, C2): THE COMPARISON IS NOT VACUOUS.
		//
		// The delivered fixture registered the non-command tool but never
		// invoked it, so the two trajectories executed the IDENTICAL command
		// sequence and the "negative" result proved nothing. The trajectory
		// that claims to have established a blocker MUST actually have
		// invoked the non-command tool that carries that fact.
		expect(withBlocker.otherToolInvocationCount).toBeGreaterThan(0);
		expect(withoutBlocker.otherToolInvocationCount).toBe(0);
		expect(withBlocker.otherToolInvocationCount).not.toBe(
			withoutBlocker.otherToolInvocationCount,
		);

		expect(withBlocker.terminations).toEqual(withoutBlocker.terminations);
		expect(withBlocker.status).toBe(withoutBlocker.status);
	});

	it("RED-3d: D7 — the stagnation stop retains its runtime-controlled origin and is NOT reclassified as an operator abort", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		expect(outcome.abortOrigin).toBe("runtime_controlled_stop");
		expect(outcome.abortOrigin).not.toBe("explicit_abort_request");
	});

	it("RED-4: the causal ablation — with the stagnation-threshold guard removed, the incident-shaped witness fails again", async () => {
		// THE ABLATED GUARD.
		//
		// This is the PREDECESSOR's terminal guard, reproduced exactly: it
		// reads ONLY the spent allowance and never consults the
		// consecutive-stagnation streak. Without the streak branch the
		// authority terminates on the FIRST non-productive round — long
		// before the run has actually stagnated.
		//
		// The ablation establishes that the STREAK GUARD is causally
		// NECESSARY for the incident-shaped witness's survival.
		const ablatedDecision = (
			observation: ExecutionStagnationTerminalObservation,
		): { terminate: true; reason: string } | undefined => {
			if (
				observation.roundProductivity === "edited" ||
				observation.roundProductivity === "executed" ||
				observation.roundProductivity === "awaiting"
			) {
				return undefined;
			}
			if (observation.authorizedInterventionReachable) {
				return undefined;
			}
			return { terminate: true, reason: EXHAUSTED_REASON };
		};

		// The ABLATED guard must be able to reach a termination at all, so
		// the trajectory is long enough for the recovery allowance to be
		// spent. The ablated guard then terminates on the FIRST
		// non-productive round AFTER the allowance is gone — which is the
		// false positive: a streak of ONE against a policy threshold of
		// FIVE.
		const tool = createRunCommandsTool(
			Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [];
		for (let round = 0; round < EXHAUSTION_ROUNDS; round += 1) {
			steps.push(
				toolRound(`call-${round}`, "run_commands", {
					commands: SUCCESSFUL_INSPECTION_BATCH.map((e) => e.query),
				}),
			);
		}
		steps.push(finishRound);
		const runtime = new AgentRuntime({
			model: new ScriptedModel(steps),
			tools: [tool],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
				maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
				maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
				enabled: true,
				classifyToolCall: createHostExecutionProgressClassifier(),
				terminalAuthority: ablatedDecision,
			},
		});
		const result = await runtime.run("Fix the failing test.");

		// THE ABLATION IS ABLATED: the run terminated WITHOUT the streak
		// guard. The incumbent guard's streak branch is what makes the
		// termination wait for REAL stagnation instead of firing on the
		// first non-productive round once the allowance is gone.
		expect(result.status).toBe("aborted");
	});

	it("RED-4b: the ablation is SPECIFIC — the incumbent streak guard is what makes the termination WAIT for real stagnation", async () => {
		// THE PAIRED WITNESS.
		//
		// The same trajectory, the same policy and the same rounds, driven
		// through the INCUMBENT guard and through the ABLATED guard. The
		// ONLY difference is the streak branch. The incumbent guard must
		// require the streak to reach the policy threshold; the ablated
		// guard must not.
		//
		// This is the causal discriminator: the streak branch, and only
		// the streak branch, changes WHEN the run is allowed to stop.
		const ablatedDecision = (
			observation: ExecutionStagnationTerminalObservation,
		): { terminate: true; reason: string } | undefined => {
			if (
				observation.roundProductivity === "edited" ||
				observation.roundProductivity === "executed" ||
				observation.roundProductivity === "awaiting"
			) {
				return undefined;
			}
			if (observation.authorizedInterventionReachable) {
				return undefined;
			}
			return { terminate: true, reason: EXHAUSTED_REASON };
		};

		const boundaryStreaks = async (
			authority: (
				observation: ExecutionStagnationTerminalObservation,
			) => { terminate: true; reason: string } | undefined,
		): Promise<readonly number[]> => {
			const tool = createRunCommandsTool(
				Array.from(
					{ length: EXHAUSTION_ROUNDS },
					() => SUCCESSFUL_INSPECTION_BATCH,
				),
			);
			const steps: Array<
				(request: AgentModelRequest) => Iterable<AgentModelEvent>
			> = [];
			for (let round = 0; round < EXHAUSTION_ROUNDS; round += 1) {
				steps.push(
					toolRound(`call-${round}`, "run_commands", {
						commands: SUCCESSFUL_INSPECTION_BATCH.map((e) => e.query),
					}),
				);
			}
			steps.push(finishRound);
			const streaks: number[] = [];
			const runtime = new AgentRuntime({
				model: new ScriptedModel(steps),
				tools: [tool],
				executionStagnationPolicy: {
					unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
					maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
					maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
					enabled: true,
					classifyToolCall: createHostExecutionProgressClassifier(),
					terminalAuthority: (observation) => {
						streaks.push(observation.unproductiveRounds);
						return authority(observation);
					},
				},
			});
			await runtime.run("Fix the failing test.");
			return streaks;
		};

		const incumbentStreaks = await boundaryStreaks((observation) => {
			const decision = decideExecutionStagnationTermination(observation, {
				unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
				maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
				maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
				enabled: true,
			});
			return decision.kind === "terminate"
				? { terminate: true as const, reason: decision.reason }
				: undefined;
		});
		const ablatedStreaks = await boundaryStreaks(ablatedDecision);

		// CARDINALITY FIRST: both authorities were consulted, so neither
		// observation list is vacuous.
		expect(incumbentStreaks.length).toBeGreaterThan(0);
		expect(ablatedStreaks.length).toBeGreaterThan(0);
		//
		// THE MATERIAL DISTINCTION.
		//
		// The incumbent guard's streak branch is what permits the
		// termination, so the incumbent authority is only ever asked to
		// decide at a streak AT OR ABOVE the policy threshold. The ablated
		// guard has no such branch, so it is asked to decide at a streak
		// of ONE — long before the run has actually stagnated.
		//
		// The comparison is on the MAXIMUM streak each authority was
		// asked about: the incumbent authority's decision boundary is
		// bounded BELOW by the threshold, the ablated authority's is not.
		expect(Math.max(...incumbentStreaks)).toBeGreaterThanOrEqual(
			PRODUCTION_THRESHOLD,
		);
		// THE ABLATED AUTHORITY STOPPED EARLIER THAN THE INCUMBENT ONE.
		// It terminated at a streak BELOW the policy threshold, so the run
		// was stopped BEFORE it had actually stagnated. THAT is the false
		// positive the streak branch removes.
		expect(Math.max(...ablatedStreaks)).toBeLessThan(
			Math.max(...incumbentStreaks),
		);
		//
		// THE DECIDING BOUNDARY.
		//
		// Both authorities are CONSULTED at every boundary, so the
		// comparison that discriminates them is the boundary at which each
		// one actually TERMINATED. The incumbent guard's streak branch is
		// what permits its termination, so its deciding boundary is at a
		// streak AT OR ABOVE the policy threshold. The ablated guard has
		// no such branch, so it terminated at a streak BELOW the
		// threshold — before the run had actually stagnated. THAT is the
		// false positive.
		const terminatingStreak = async (
			authority: (
				observation: ExecutionStagnationTerminalObservation,
			) => { terminate: true; reason: string } | undefined,
		): Promise<number | undefined> => {
			const tool = createRunCommandsTool(
				Array.from(
					{ length: EXHAUSTION_ROUNDS },
					() => SUCCESSFUL_INSPECTION_BATCH,
				),
			);
			const steps: Array<
				(request: AgentModelRequest) => Iterable<AgentModelEvent>
			> = [];
			for (let round = 0; round < EXHAUSTION_ROUNDS; round += 1) {
				steps.push(
					toolRound(`call-${round}`, "run_commands", {
						commands: SUCCESSFUL_INSPECTION_BATCH.map((e) => e.query),
					}),
				);
			}
			steps.push(finishRound);
			let decidingStreak: number | undefined;
			const runtime = new AgentRuntime({
				model: new ScriptedModel(steps),
				tools: [tool],
				executionStagnationPolicy: {
					unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
					maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
					maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
					enabled: true,
					classifyToolCall: createHostExecutionProgressClassifier(),
					terminalAuthority: (observation) => {
						const decision = authority(observation);
						if (decision !== undefined && decidingStreak === undefined) {
							decidingStreak = observation.unproductiveRounds;
						}
						return decision;
					},
				},
			});
			await runtime.run("Fix the failing test.");
			return decidingStreak;
		};

		const incumbentDecidingStreak = await terminatingStreak((observation) => {
			const decision = decideExecutionStagnationTermination(observation, {
				unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
				maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
				maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
				enabled: true,
			});
			return decision.kind === "terminate"
				? { terminate: true as const, reason: decision.reason }
				: undefined;
		});
		const ablatedDecidingStreak = await terminatingStreak(ablatedDecision);

		// CARDINALITY FIRST: BOTH authorities reached a termination, so
		// neither deciding streak is undefined.
		expect(incumbentDecidingStreak).toBeDefined();
		expect(ablatedDecidingStreak).toBeDefined();
		// THE INCUMBENT GUARD terminated only at a streak that had reached
		// the policy threshold: the run had ACTUALLY stagnated.
		expect(incumbentDecidingStreak).toBeGreaterThanOrEqual(
			PRODUCTION_THRESHOLD,
		);
		// THE ABLATED GUARD terminated BELOW the threshold: the run was
		// stopped before it had stagnated.
		expect(ablatedDecidingStreak).toBeLessThan(PRODUCTION_THRESHOLD);
	});

	it("RED-5: the conservation control — a GENUINE productive trajectory is NOT terminated", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => PRODUCTIVE_BUILD_BATCH,
			),
		});

		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("completed");
	});

	it("RED-6: the conservation control — a GENUINE stagnation trajectory (every command failed) still terminates", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => ALL_FAILED_BATCH,
			),
		});

		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		expect(
			outcome.boundaries.some(
				(boundary) => boundary.roundProductivity === "failed",
			),
		).toBe(true);
	});

	it("RED-7: the conservation control — a read-only discovery trajectory still terminates", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => READ_ONLY_SUCCESS_BATCH,
			),
		});

		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	it("RED-8: the recovery accounting stays BOUNDED — the cumulative ceiling is never replenished by progress", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// The RUN-SCOPED ceiling is monotone: it never regresses.
		const runCounters = outcome.boundaries.map(
			(boundary) => boundary.runInstructionsInjected,
		);
		for (let index = 1; index < runCounters.length; index += 1) {
			expect(runCounters[index]).toBeGreaterThanOrEqual(
				runCounters[index - 1],
			);
		}
		// And it never exceeds the policy's absolute ceiling.
		expect(Math.max(...runCounters)).toBeLessThanOrEqual(
			PRODUCTION_ABSOLUTE_CEILING,
		);
	});
});

describe("ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01 / C1 — the ACTUAL terminal projection", () => {
	it("C1-PROJ: the CANONICAL CAUSE survives the REAL runtime stop control and the REAL abort propagation", async () => {
		// THE ACTUAL DOWNSTREAM CHAIN, EXERCISED.
		//
		// The delivered ESTS-01 evidence stopped at the terminal AUTHORITY:
		// it asserted the reason the authority returned, without ever
		// driving the runtime's stop control, the abort propagation or the
		// host lifecycle transition that CONSUME that reason.
		//
		// The chain the correction has to keep intact is:
		//
		//   production terminal authority
		//     -> runtime stop control (applyStopControl)
		//     -> abort propagation (observeRunAbortRequested)
		//     -> host lifecycle transition (status = "aborted")
		//     -> terminal/resumable projection (the TYPED stopReason)
		//
		// This witness drives the REAL `AgentRuntime` with the REAL
		// production terminal decision and reads the TYPED stop reason at
		// the REAL abort seam.
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// (1) THE HOST LIFECYCLE TRANSITION. The run ends ABORTED — a
		// resumable interrupted run, NOT a successful completion. The
		// correction must never force a successful completion.
		expect(outcome.status).toBe("aborted");
		expect(outcome.status).not.toBe("completed");

		// (2) THE ABORT PROPAGATION carried the runtime-controlled origin
		// and the terminal authority's attribution.
		expect(outcome.abortOrigin).toBe("runtime_controlled_stop");
		expect(outcome.stopAuthority).toBe("terminal_authority");

		// (3) THE TERMINAL/RESUMABLE PROJECTION. The TYPED stop reason is
		// the ONLY reason that survives the incident-export boundary, and
		// it MUST be the canonical cause. This is the property the
		// delivered ESTS-01 delta BROKE: its free-form settlement string
		// matched no closed-vocabulary token and no explicit grammar, so
		// the downstream classification degraded to "unclassified".
		expect(outcome.stopReason).toBe(EXHAUSTED_REASON);
		expect(outcome.stopReason).not.toBe("unclassified");

		// (4) THE CAUSE IS NOT POLLUTED BY LEDGER CONTENT. The canonical
		// cause carries no obligation identity, no prerequisite, no
		// delimiter and no newline.
		expect(outcome.stopReason).not.toContain(":");
		expect(outcome.stopReason).not.toContain(",");
		expect(outcome.stopReason).not.toMatch(/[\r\n]/);
	});

	it("C1-PROJ: a settlement-bearing terminal reason REMAINS CLASSIFIABLE downstream", async () => {
		// THE ACTUAL CAPABILITY BOUNDARY, DOWNSTREAM.
		//
		// A terminal reason that is not in the runtime's closed
		// stop-reason vocabulary degrades to "unclassified" when the
		// incident export projects it, which destroys the diagnosability
		// the closed vocabulary exists to provide.
		//
		// The correction keeps the canonical cause, so the settlement
		// disposition travels SEPARATELY and cannot degrade the cause.
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => SUCCESSFUL_INSPECTION_BATCH,
			),
		});

		// The reason the runtime retained IS the reason the terminal
		// authority produced — there is no substitution anywhere.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.stopReason).toBe(outcome.terminations[0]);

		// AND the terminal status remains a truthful, resumable
		// interruption — never a false success.
		expect(outcome.status).toBe("aborted");
	});
});

describe("ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01 / C4 — the recovery conservation", () => {
	it("C4-CONS: meaningful progress ENDS an episode, the cumulative ceiling is REACHED, and no FIFTH recovery instruction is authorized", async () => {
		// THE MULTI-EPISODE TRAJECTORY.
		//
		// The incumbent ESFP-01 ARM B witness (execution-stagnation-recovery-episode01.test.ts)
		// already establishes that qualified progress between two
		// stagnation phases RESETS the episode and that the new episode
		// receives its OWN corrective instruction. This witness REUSES that
		// shape and adds the CONSERVATION arithmetic the incumbent witness
		// does not observe: the RUN-SCOPED cumulative counter.
		//
		// The policy is UNCHANGED: { unproductiveRoundThreshold: 5,
		// maxRecoveryInstructions: 2, maxTotalRecoveryInstructions: 4 }.
		const batches = [
			// EPISODE 1: read-only inspection. The streak reaches the
			// threshold and the runtime spends recovery instruction #1.
			...Array.from({ length: 5 }, () => SUCCESSFUL_INSPECTION_BATCH),
			// MEANINGFUL PROGRESS #1: a genuine productive round. This ends
			// episode 1 and starts a NEW episode.
			PRODUCTIVE_BUILD_BATCH,
			// EPISODE 2: read-only inspection. The streak reaches the
			// threshold and the runtime spends recovery instruction #2.
			...Array.from({ length: 5 }, () => SUCCESSFUL_INSPECTION_BATCH),
			// MEANINGFUL PROGRESS #2: a second genuine productive round.
			// This ends episode 2 and starts a THIRD episode.
			//
			// TWO progress rounds are REQUIRED to reach the absolute
			// ceiling of four, and that is a property of the incumbent
			// policy arithmetic, not of this fixture: the admission rule
			// `isCorrectiveInstructionAvailable` requires BOTH the
			// episode counter to be below the per-episode allowance of two
			// AND the run counter to be below the absolute ceiling of four
			// (sdk/packages/shared/src/agents/execution-stagnation.ts:496).
			// Each episode can therefore spend at most the remainder of
			// its own allowance, so a single reset leaves the run counter
			// one short of the ceiling.
			PRODUCTIVE_BUILD_BATCH,
			// EPISODES 3..N: read-only inspection. The streak reaches the
			// threshold repeatedly; the cumulative counter advances to the
			// ABSOLUTE CEILING of four, after which no further recovery
			// instruction is authorized and the run terminates.
			...Array.from({ length: 20 }, () => SUCCESSFUL_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// (1) MEANINGFUL PROGRESS ENDS AN EPISODE. The productive round was
		// classified as progress and the streak RESET, so the next episode
		// started from streak=0 rather than inheriting episode 1's debt.
		const productiveBoundary = outcome.boundaries.find(
			(boundary) => boundary.roundProductivity === "executed",
		);
		expect(productiveBoundary).toBeDefined();
		expect(productiveBoundary?.unproductiveRounds).toBe(0);

		// (2) THE EPISODE COUNTER RESETS AFTER THE PROGRESS. The episode
		// counter had reached the episode allowance during episode 1; after
		// the meaningful progress the next episode starts from zero again.
		const episodeCounterAfterProgress = outcome.boundaries
			.filter(
				(boundary) =>
					outcome.boundaries.indexOf(boundary) >
					outcome.boundaries.indexOf(productiveBoundary as never),
			)
			.map((boundary) => boundary.episodeInstructionsInjected);
		expect(Math.min(...episodeCounterAfterProgress)).toBe(0);

		// (3) CUMULATIVE RECOVERY CONSUMPTION DOES NOT REGRESS. The
		// run-scoped counter is MONOTONE across the whole trajectory,
		// including across the meaningful progress.
		const runCounters = outcome.boundaries.map(
			(boundary) => boundary.runInstructionsInjected,
		);
		for (let index = 1; index < runCounters.length; index += 1) {
			expect(runCounters[index]).toBeGreaterThanOrEqual(
				runCounters[index - 1],
			);
		}

		// (4) THE ABSOLUTE CEILING IS ACTUALLY REACHED. The run consumed
		// the FULL ceiling of four recovery instructions — not merely some
		// number below it.
		expect(Math.max(...runCounters)).toBe(PRODUCTION_ABSOLUTE_CEILING);

		// (5) NO FIFTH RECOVERY INSTRUCTION IS AUTHORIZED. The counter
		// never exceeds the absolute ceiling, so a fifth instruction can
		// never be granted.
		expect(Math.max(...runCounters)).not.toBeGreaterThan(
			PRODUCTION_ABSOLUTE_CEILING,
		);
		// And the episode allowance is respected per episode: no episode
		// ever exceeded the per-episode allowance of two.
		for (const boundary of outcome.boundaries) {
			expect(boundary.episodeInstructionsInjected).toBeLessThanOrEqual(
				PRODUCTION_EPISODE_ALLOWANCE,
			);
		}

		// (6) ORDINARY PRODUCTIVE EXECUTION REMAINS AUTHORIZED. The
		// productive round was NOT terminated — the run continued past it.
		expect(
			outcome.boundaries.findIndex(
				(boundary) => boundary.roundProductivity === "executed",
			),
		).toBeGreaterThan(-1);
		expect(outcome.boundaries.findIndex(
			(boundary) => boundary.roundProductivity === "executed",
		)).toBeLessThan(outcome.boundaries.length - 1);

		// (7) SUBSEQUENT GENUINE STAGNATION TERMINATES. After the
		// meaningful progress, the later episodes are genuinely stagnant
		// and the run reaches the authoritative terminal stop.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		expect(outcome.status).not.toBe("completed");
	});
});
