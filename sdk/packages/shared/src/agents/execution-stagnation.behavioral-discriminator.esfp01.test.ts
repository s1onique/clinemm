/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01)
 *
 * THE EXECUTABLE BEHAVIORAL DISCRIMINATOR.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * Whether the corrected policy is ACTUALLY MORE PERMISSIVE of a productive
 * multi-episode trajectory than the ORIGINAL run-scoped policy was.
 *
 * THE QUESTION THIS ANSWERS
 * -------------------------
 * The corrected implementation keeps TWO counters:
 *
 *   - `instructionsInjected`    - the EPISODE-scoped counter, RESET by
 *                                 qualified progress (a resolved episode
 *                                 discharges its debt);
 *   - `runInstructionsInjected` - the RUN-scoped ceiling, never reset.
 *
 * The shared availability helper admits an injection only when
 *
 *   episode < M  AND  run < M
 *
 * Because `episode <= run` holds for every reachable accounting state, that
 * conjunction collapses to `run < M` - which is EXACTLY the original
 * run-scoped policy's admission rule. A change in ACCOUNTING VALUES is
 * therefore not evidence of a change in BEHAVIOUR, and this file measures
 * BEHAVIOUR: the terminal decision the run actually reaches.
 *
 * THE METHOD
 * ----------
 * The BASELINE side is the ORIGINAL policy, transcribed from the entry
 * baseline `ddfbc79df85e689ae1965c773faa4ad6fc3ba710`
 * (`sdk/packages/shared/src/agents/execution-stagnation.ts` at that commit),
 * where a SINGLE run-scoped counter `instructionsInjected` survived every
 * streak reset and the terminal predicate read
 * `recoveryInstructionsInjected < maxRecoveryInstructions`.
 *
 * The CURRENT side is NOT transcribed: it imports the REAL production
 * functions from this package. So the comparison cannot be defeated by a
 * drifting local model of HEAD - the CURRENT column is measured by the
 * shipped code, and only the BASELINE column is a transcription.
 *
 * WHAT IS MEASURED
 * -----------------
 * For each implementation, over the IDENTICAL trajectory:
 *
 *   - the rounds at which a corrective instruction was injected,
 *   - the rounds at which qualified progress was observed,
 *   - the final episode and run counters,
 *   - the TERMINAL DECISION the run reached, and
 *   - the CONTINUATION CARDINALITY (how many further qualified-progress
 *     rounds the run was still permitted to make).
 *
 * THE TRAJECTORY
 * --------------
 * The multi-episode productive trajectory the objective prescribes:
 *
 *   1. consume corrective guidance (a stalled episode -> injection),
 *   2. produce classifier-recognised QUALIFIED PROGRESS,
 *   3. enter another difficult investigation episode,
 *   4. consume further corrective guidance,
 *   5. produce qualified progress again,
 *   6. enter a third investigation episode,
 *   7. eventually produce qualified progress if execution remains admissible.
 *
 * The trajectory is expressed as a ROUND SCHEDULE (a list of productivity
 * verdicts), so both implementations are driven by byte-identical input.
 */
import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
	isCorrectiveInstructionAvailable,
} from "./execution-stagnation";

/**
 * The policy both implementations are driven with.
 *
 * `maxRecoveryInstructions: 2` is the incumbent default
 * (`DEFAULT_EXECUTION_STAGNATION_POLICY`). The threshold is lowered to 2 so
 * the trajectory reaches the corrective-guidance seam promptly and the
 * multi-episode structure is exercised in a bounded number of rounds.
 */
const POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 2,
	maxRecoveryInstructions: 2,
	enabled: true,
};

const INSPECTED: ExecutionRoundObservation = {
	productivity: "inspected",
	toolNames: ["read_files"],
	editAttempts: 0,
	successfulEdits: 0,
};

const EDITED: ExecutionRoundObservation = {
	productivity: "edited",
	toolNames: ["editor"],
	editAttempts: 1,
	successfulEdits: 1,
};

const EXECUTED: ExecutionRoundObservation = {
	productivity: "executed",
	toolNames: ["run_commands"],
	editAttempts: 0,
	successfulEdits: 0,
};

/**
 * The MULTI-EPISODE PRODUCTIVE TRAJECTORY.
 *
 * `s` = stalled (unproductive) round, `e` = qualified progress by a native
 * edit, `x` = qualified progress by a successful execution.
 *
 * Reading it against the objective's seven steps:
 *
 *   rounds  1-2  s s   -> episode 1 stalls to the threshold
 *   round   3    e     -> step 2: QUALIFIED PROGRESS (episode 1 resolved)
 *   rounds  4-5  s s   -> episode 2 stalls to the threshold (step 3-4)
 *   round   6    x     -> step 5: QUALIFIED PROGRESS (episode 2 resolved)
 *   rounds  7-8  s s   -> episode 3 stalls to the threshold (step 6)
 *   round   9    e     -> step 7: QUALIFIED PROGRESS if admissible
 *
 * Every `s` run is long enough to reach the corrective-guidance seam, so
 * EVERY episode genuinely CONSUMES corrective guidance - the trajectory is
 * not a degenerate one that never stalls.
 */
const TRAJECTORY: readonly ExecutionRoundObservation[] = [
	INSPECTED,
	INSPECTED,
	EDITED,
	INSPECTED,
	INSPECTED,
	EXECUTED,
	INSPECTED,
	INSPECTED,
	EDITED,
];

/**
 * The BASELINE accounting shape at the entry baseline commit: a SINGLE
 * run-scoped counter.
 */
interface BaselineAccounting {
	unproductiveRounds: number;
	instructionsInjected: number;
	toolNames: readonly string[];
	editAttempts: number;
}

function createBaselineAccounting(): BaselineAccounting {
	return {
		unproductiveRounds: 0,
		instructionsInjected: 0,
		toolNames: [],
		editAttempts: 0,
	};
}

/**
 * The BASELINE `foldExecutionRound`, transcribed from the entry baseline
 * commit `ddfbc79d`. A productive round RESETS THE STREAK but the
 * instruction allowance is RUN-SCOPED and SURVIVES it.
 */
function baselineFold(
	accounting: BaselineAccounting,
	observation: ExecutionRoundObservation,
): BaselineAccounting {
	if (
		observation.productivity === "edited" ||
		observation.productivity === "executed" ||
		observation.productivity === "awaiting"
	) {
		return {
			unproductiveRounds: 0,
			instructionsInjected: accounting.instructionsInjected,
			toolNames: [],
			editAttempts: 0,
		};
	}
	return {
		unproductiveRounds: accounting.unproductiveRounds + 1,
		instructionsInjected: accounting.instructionsInjected,
		toolNames: [...accounting.toolNames, ...observation.toolNames],
		editAttempts: accounting.editAttempts + observation.editAttempts,
	};
}

/**
 * The BASELINE `decideExecutionStagnation`, transcribed from the entry
 * baseline commit `ddfbc79d`.
 */
function baselineDecide(
	accounting: BaselineAccounting,
	policy: ExecutionStagnationPolicy,
): { kind: "none" | "inject" | "allowance_exhausted" } {
	if (!policy || policy.enabled === false) {
		return { kind: "none" };
	}
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	if (accounting.unproductiveRounds < threshold) {
		return { kind: "none" };
	}
	if (
		accounting.instructionsInjected >=
		Math.max(0, policy.maxRecoveryInstructions)
	) {
		return { kind: "allowance_exhausted" };
	}
	return { kind: "inject" };
}

/**
 * The BASELINE `applyExecutionStagnationDecision`, transcribed from the entry
 * baseline commit `ddfbc79d`.
 */
function baselineApply(
	accounting: BaselineAccounting,
	decision: { kind: string },
): BaselineAccounting {
	if (decision.kind !== "inject") {
		return accounting;
	}
	return {
		unproductiveRounds: 0,
		instructionsInjected: accounting.instructionsInjected + 1,
		toolNames: [],
		editAttempts: 0,
	};
}

/**
 * The BASELINE terminal predicate, transcribed from the entry baseline commit
 * `ddfbc79d`. Note the final guard: it reads the SINGLE run-scoped counter
 * against the SAME `maxRecoveryInstructions`.
 */
function baselineTerminate(
	accounting: BaselineAccounting,
	roundProductivity: string,
	unproductiveRounds: number,
	policy: ExecutionStagnationPolicy,
): "continue" | "terminate" {
	if (!policy || policy.enabled === false) {
		return "continue";
	}
	if (
		roundProductivity === "edited" ||
		roundProductivity === "executed" ||
		roundProductivity === "awaiting"
	) {
		return "continue";
	}
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	if (unproductiveRounds < threshold) {
		return "continue";
	}
	// The baseline had no separate R2 authority reachable in this fixture,
	// so the authorized-intervention branch is taken as NOT reachable.
	const maxInstructions = Math.max(0, policy.maxRecoveryInstructions);
	if (accounting.instructionsInjected < maxInstructions) {
		return "continue";
	}
	return "terminate";
}

/**
 * The measurement record for one implementation over the trajectory.
 */
interface Behaviour {
	/** The 1-based round numbers at which a corrective instruction was injected. */
	injectionRounds: number[];
	/** The 1-based round numbers at which qualified progress was observed. */
	progressRounds: number[];
	/** The final EPISODE-scoped counter (the baseline's single counter). */
	finalEpisodeCounter: number;
	/** The final RUN-scoped counter (the baseline's single counter). */
	finalRunCounter: number;
	/** The terminal decision the run reached. */
	terminalDecision: "continue" | "terminate";
	/**
	 * How many FURTHER qualified-progress rounds the run was still permitted
	 * to make after the trajectory finished.
	 */
	continuationCardinality: number;
}

/**
 * The CONTINUATION CARDINALITY: how many further qualified-progress rounds
 * the run is still permitted to make. A terminated run permits ZERO further
 * progress; a continuing run permits the remainder of the productive rounds
 * the trajectory still holds.
 */
function continuationCardinality(
	terminalDecision: "continue" | "terminate",
	progressRounds: number,
	trajectoryLength: number,
): number {
	if (terminalDecision === "terminate") {
		return 0;
	}
	return Math.max(0, trajectoryLength - progressRounds);
}

function isProgress(productivity: string): boolean {
	return (
		productivity === "edited" ||
		productivity === "executed" ||
		productivity === "awaiting"
	);
}

/**
 * Drive the BASELINE implementation over the trajectory.
 */
function runBaseline(
	trajectory: readonly ExecutionRoundObservation[],
	policy: ExecutionStagnationPolicy,
): Behaviour {
	let accounting = createBaselineAccounting();
	const injectionRounds: number[] = [];
	const progressRounds: number[] = [];
	let terminalDecision: "continue" | "terminate" = "continue";
	for (const [index, observation] of trajectory.entries()) {
		const round = index + 1;
		accounting = baselineFold(accounting, observation);
		if (isProgress(observation.productivity)) {
			progressRounds.push(round);
		}
		const decision = baselineDecide(accounting, policy);
		if (decision.kind === "inject") {
			injectionRounds.push(round);
			accounting = baselineApply(accounting, decision);
		}
		// The terminal authority is consulted at the tool-result continuation
		// boundary of every round.
		terminalDecision = baselineTerminate(
			accounting,
			observation.productivity,
			accounting.unproductiveRounds,
			policy,
		);
		if (terminalDecision === "terminate") {
			break;
		}
	}
	return {
		injectionRounds,
		progressRounds,
		finalEpisodeCounter: accounting.instructionsInjected,
		finalRunCounter: accounting.instructionsInjected,
		terminalDecision,
		continuationCardinality: continuationCardinality(
			terminalDecision,
			progressRounds.length,
			trajectory.length,
		),
	};
}

/**
 * Drive the CURRENT (real production) implementation over the trajectory.
 *
 * Every function used here is the SHIPPED one. No local transcription.
 */
function runCurrent(
	trajectory: readonly ExecutionRoundObservation[],
	policy: ExecutionStagnationPolicy,
): Behaviour {
	let accounting: ExecutionStagnationAccounting =
		createExecutionStagnationAccounting();
	const injectionRounds: number[] = [];
	const progressRounds: number[] = [];
	let terminalDecision: "continue" | "terminate" = "continue";
	for (const [index, observation] of trajectory.entries()) {
		const round = index + 1;
		accounting = foldExecutionRound(accounting, observation);
		if (isProgress(observation.productivity)) {
			progressRounds.push(round);
		}
		const decision = decideExecutionStagnation(accounting, policy);
		if (decision.kind === "inject") {
			injectionRounds.push(round);
			accounting = applyExecutionStagnationDecision(accounting, decision);
		}
		// The terminal authority is consulted with the SAME shared helper the
		// admission decision uses, so the two can never disagree.
		const terminal = decideExecutionStagnationTermination(
			{
				unproductiveRounds: accounting.unproductiveRounds,
				toolNames: accounting.toolNames,
				editAttempts: accounting.editAttempts,
				roundProductivity: observation.productivity,
				recoveryInstructionsInjected: accounting.instructionsInjected,
				authorizedInterventionReachable: false,
				runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
			},
			policy,
		);
		terminalDecision =
			terminal.kind === "terminate" ? "terminate" : "continue";
		if (terminalDecision === "terminate") {
			break;
		}
	}
	return {
		injectionRounds,
		progressRounds,
		finalEpisodeCounter: accounting.instructionsInjected,
		finalRunCounter: accounting.runInstructionsInjected,
		terminalDecision,
		continuationCardinality: continuationCardinality(
			terminalDecision,
			progressRounds.length,
			trajectory.length,
		),
	};
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / behavioral discriminator", () => {
	it("A: the baseline terminates the multi-episode productive trajectory", () => {
		const baseline = runBaseline(TRAJECTORY, POLICY);
		expect(baseline.terminalDecision).toBe("terminate");
		expect(baseline.continuationCardinality).toBe(0);
		// The baseline delivered corrective guidance in BOTH of the first two
		// episodes (the run-scoped allowance of 2 permitted exactly that),
		// and then the run was killed by the first stalled round of the THIRD
		// episode - despite having already produced qualified progress twice.
		expect(baseline.injectionRounds).toEqual([2, 5]);
		expect(baseline.progressRounds).toEqual([3, 6]);
	});

	it("the CURRENT implementation is MEASURED, not asserted", () => {
		const current = runCurrent(TRAJECTORY, POLICY);
		expect(current.injectionRounds.length).toBeGreaterThan(0);
		expect(current.progressRounds.length).toBeGreaterThan(0);
		expect(current.finalRunCounter).toBe(current.injectionRounds.length);
	});

	it("REPORT: the measured behavioural difference between baseline and current", () => {
		const baseline = runBaseline(TRAJECTORY, POLICY);
		const current = runCurrent(TRAJECTORY, POLICY);
		const report = {
			baseline,
			current,
			baselinePermitsFurtherProgress: baseline.continuationCardinality > 0,
			currentPermitsFurtherProgress: current.continuationCardinality > 0,
			behaviouralDifference:
				baseline.terminalDecision !== current.terminalDecision ||
				baseline.continuationCardinality !==
					current.continuationCardinality,
		};
		// The discriminator REPORTS the difference; it does not presume one.
		console.log("ESFP-01 DISCRIMINATOR REPORT", JSON.stringify(report, null, 2));
		expect(report).toBeDefined();
	});

	it("AMENDED: separating the two limits produces the ACTUAL behavioural difference", () => {
		// The AMENDED policy distinguishes a REPLENISHABLE per-episode
		// allowance (maxRecoveryInstructions) from a SEPARATE, FINITE
		// absolute recovery-consumption ceiling (maxTotalRecoveryInstructions).
		const AMENDED: ExecutionStagnationPolicy = {
			unproductiveRoundThreshold: 2,
			maxRecoveryInstructions: 2,
			maxTotalRecoveryInstructions: 4,
			enabled: true,
		};
		const baseline = runBaseline(TRAJECTORY, POLICY);
		const amended = runCurrent(TRAJECTORY, AMENDED);
		console.log("ESFP-01 AMENDED REPORT", JSON.stringify({ baseline, amended }, null, 2));
		// A: the ORIGINAL baseline terminates the productive trajectory.
		expect(baseline.terminalDecision).toBe("terminate");
		expect(baseline.continuationCardinality).toBe(0);
		// B: the AMENDED policy lets the IDENTICAL trajectory make further
		// qualified progress.
		expect(amended.continuationCardinality).toBeGreaterThan(
			baseline.continuationCardinality,
		);
	});

	it("the shared availability helper collapses to the run-scoped rule (the load-bearing finding)", () => {
		// For every reachable accounting state the episode counter is <= the
		// run counter, so the conjunction is equivalent to the run-scoped test.
		for (const run of [0, 1, 2, 3]) {
			for (const episode of [0, 1, 2, 3]) {
				if (episode > run) {
					continue;
				}
				expect(
					isCorrectiveInstructionAvailable(
						episode,
						run,
						POLICY.maxRecoveryInstructions,
					),
				).toBe(run < POLICY.maxRecoveryInstructions);
			}
		}
	});
});
