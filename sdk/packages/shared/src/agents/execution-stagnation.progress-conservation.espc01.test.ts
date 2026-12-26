/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 (ESPC-01) —
 * THE PRODUCTION-SEAM QUALIFICATION WITNESSES.
 *
 * WHAT THIS FILE DOES
 * -------------------
 * It exercises the INCUMBENT production classifier (`foldExecutionRound`),
 * the INCUMBENT production recovery evaluator (`decideExecutionStagnation` +
 * `applyExecutionStagnationDecision`) and the INCUMBENT production terminal
 * authority (`decideExecutionStagnationTermination`) over the trajectories
 * the ACT names — NOT a replacement model and NOT a hand-written fold.
 *
 * THE DEFECT UNDER REPAIR
 * -----------------------
 * The incumbent terminated a run whose observations were CONTINUOUSLY NEW at
 * iteration 45 of a 147-round horizon, with the canonical reason
 * `execution_stagnation_recovery_exhausted`, episode recovery charges 2/2 and
 * run recovery charges 2/4. Every round had established genuinely new
 * evidence, so the termination was NOT a repetition finding: it was the
 * exhaustion of the reconnaissance grace being mistaken for proof of
 * stagnation.
 *
 * THE REPAIR
 * ----------
 * Three semantic separations, all in the incumbent accounting:
 *
 *   1. the NEW-EVIDENCE FACT is established independently of the novelty
 *      allowance, so an exhausted grace never converts new evidence into a
 *      repetition;
 *   2. an ADVANCING ROUND CARRIES NO STAGNATION DEBT — the streak is left
 *      unchanged rather than reset — so the debt is a function of the
 *      CONSECUTIVE NON-ADVANCING rounds and never of the run's length; and
 *   3. the reconnaissance grace is a WHOLE-RUN bound that no injection can
 *      replenish, so the number of graces a run may ever obtain is finite.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The real production policy constants and the real pure decision functions.
 * The observation identities are OPAQUE DIGESTS supplied by the trusted
 * producer path; NO MODEL REQUEST, NO NETWORK REQUEST and NO SEMANTIC ORACLE
 * is involved. The identities are synthetic VALUES, so they establish only
 * that the bytes differ — never that the observations were useful, which is
 * exactly the limitation the production bound acknowledges.
 */

import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionRoundObservation,
	type ExecutionRoundProductivity,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
	isCanonicalObservationDigest,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	readVerifiedObservationIdentities,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "./execution-stagnation";

/**
 * The INCUMBENT production policy shape used by the incident: threshold 5,
 * per-episode allowance 2, absolute run ceiling 4.
 *
 * These are the exact numbers the incident's abort payload reported. NO
 * policy value is changed by this ACT.
 */
const INCIDENT_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/** The authorized long-horizon reconnaissance length. */
const HORIZON = 147;

/** One observed round. */
function round(
	productivity: ExecutionRoundProductivity,
	observationIds?: readonly string[],
	toolNames: readonly string[] = ["run_commands"],
): ExecutionRoundObservation {
	return {
		productivity,
		toolNames,
		editAttempts: 0,
		successfulEdits: 0,
		...(observationIds !== undefined ? { observationIds } : {}),
	};
}

/**
 * Drive the REAL production seam over a trajectory and report what the
 * production authorities actually did.
 *
 * It folds every round through `foldExecutionRound`, asks the REAL injection
 * admission authority (`decideExecutionStagnation`), applies the REAL
 * recovery transition (`applyExecutionStagnationDecision`) and consults the
 * REAL terminal authority (`decideExecutionStagnationTermination`) — exactly
 * as the runtime does.
 */
function drive(
	makeObservation: (index: number) => ExecutionRoundObservation,
	horizon: number,
): {
	readonly terminated: boolean;
	readonly terminalIteration: number | undefined;
	readonly terminalReason: string | undefined;
	readonly injections: number;
	readonly graces: number;
	readonly streakPeak: number;
	readonly final: ExecutionStagnationAccounting;
} {
	let accounting = createExecutionStagnationAccounting();
	let terminated = false;
	let terminalIteration: number | undefined;
	let terminalReason: string | undefined;
	let injections = 0;
	let graces = 0;
	let streakPeak = 0;

	for (let index = 0; index < horizon; index += 1) {
		const observation = makeObservation(index);
		const before = accounting;
		const folded = foldExecutionRound(accounting, observation);
		if (folded.noveltyAdvances > before.noveltyAdvances) {
			graces += 1;
		}
		const decision = decideExecutionStagnation(folded, INCIDENT_POLICY);
		accounting = applyExecutionStagnationDecision(folded, decision);
		if (decision.kind === "inject") {
			injections += 1;
		}
		streakPeak = Math.max(streakPeak, accounting.unproductiveRounds);

		const terminal = decideExecutionStagnationTermination(
			{
				unproductiveRounds: accounting.unproductiveRounds,
				toolNames: accounting.toolNames,
				editAttempts: accounting.editAttempts,
				roundProductivity: observation.productivity,
				recoveryInstructionsInjected: accounting.instructionsInjected,
				runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
				// ACT-CLINEMM-ESPC-03-C1 (C02): the INDEPENDENT finite
				// containment of endless novel inspection, carried exactly as
				// the production runtime now carries it
				// (`buildTerminalAuthorityObservation`).
				exhaustedContinuationRounds:
					accounting.exhaustedContinuationRounds,
				// The R2 bounded-objective authority is absent in ordinary
				// production, so no intervention remains reachable once R1
				// is exhausted.
				authorizedInterventionReachable: false,
			},
			INCIDENT_POLICY,
		);
		if (terminal.kind === "terminate") {
			terminated = true;
			terminalIteration = index + 1;
			terminalReason = terminal.reason;
			break;
		}
	}

	return {
		terminated,
		terminalIteration,
		terminalReason,
		injections,
		graces,
		streakPeak,
		final: accounting,
	};
}

describe("ESPC-01 — A: long-horizon qualified reconnaissance continues", () => {
	it("continues through the full 147-round horizon with a continuously advancing observation stream", () => {
		const outcome = drive(
			(index) => round("inspected", [`obs-${index}`]),
			HORIZON,
		);

		// THE REPAIRED BEHAVIOUR.
		//
		// The incumbent terminated this trajectory at iteration 45. The
		// repaired composition does not terminate it at all: every round
		// established new evidence, so no round was charged a stagnation
		// debt and the incumbent threshold was never reached.
		expect(outcome.terminated).toBe(false);
		expect(outcome.terminalIteration).toBeUndefined();

		// The streak NEVER reached the incumbent threshold, so the terminal
		// authority's own threshold branch was never satisfied.
		expect(outcome.streakPeak).toBeLessThan(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);

		// The run was NEVER told to change course: the containment
		// machinery did not engage against a reconnaissance that was still
		// advancing. The predecessor injected twice and then terminated.
		expect(outcome.injections).toBe(0);

		// The recovery budget was NOT spent, so the run was not starved of
		// corrective guidance it could have used.
		expect(outcome.final.instructionsInjected).toBe(0);
		expect(outcome.final.runInstructionsInjected).toBe(0);

		// The reconnaissance graces were consumed on CONTIGUOUS rounds:
		// EVERY round advanced — including the FIRST one, which ESPC-02
		// established is new evidence when the episode has seen nothing yet.
		expect(outcome.graces).toBe(HORIZON);
	});
});

describe("ESPC-01 — B: repeated equivalent observations remain contained", () => {
	it("terminates with the canonical reason when the run keeps re-reading the same observation", () => {
		const outcome = drive(() => round("inspected", ["obs-same"]), 200);

		expect(outcome.terminated).toBe(true);
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);

		// A repetition is charged to the streak in full, so the streak
		// climbed to the incumbent threshold.
		expect(outcome.streakPeak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);

		// And NO grace was consumed by a repetition: a repeated
		// observation is not new evidence.
		//
		// ESPC-02: the FIRST occurrence of the identity is new evidence (the
		// episode had seen nothing), so exactly ONE grace is consumed; every
		// subsequent repetition is charged in full.
		expect(outcome.graces).toBe(1);
	});
});

describe("ESPC-01 — C: distinct arguments without new evidence remain contained", () => {
	it("terminates with the canonical reason when every command differs but no evidence does", () => {
		const outcome = drive(
			(index) => round("inspected", undefined, [`run_commands#${index}`]),
			200,
		);

		expect(outcome.terminated).toBe(true);
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(outcome.streakPeak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
		// Distinct tool ARGUMENTS bought no grace.
		expect(outcome.graces).toBe(0);
	});
});

describe("ESPC-01 — D: missing, malformed, failed and untrusted observation facts confer no progress authority", () => {
	it("confers NO progress authority on a round whose observation fact is absent", () => {
		const outcome = drive(() => round("inspected"), 200);

		expect(outcome.terminated).toBe(true);
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(outcome.graces).toBe(0);
	});

	it("confers NO progress authority on a MALFORMED observation fact", () => {
		// The trusted boundary validates the fact's SHAPE. A malformed
		// fact establishes nothing.
		expect(
			readVerifiedObservationIdentities({ observation: { observationId: 42 } }),
		).toEqual([]);
		expect(
			readVerifiedObservationIdentities({ observation: { observationId: "" } }),
		).toEqual([]);
		expect(readVerifiedObservationIdentities("not json")).toEqual([]);
		expect(readVerifiedObservationIdentities(undefined)).toEqual([]);
	});

	it("confers NO progress authority on a FAILED operation's observation", () => {
		// An operation that did not succeed produced no observation, so the
		// fact riding on its envelope asserts nothing.
		expect(
			readVerifiedObservationIdentities({
				success: false,
				observation: { observationId: "a".repeat(64) },
			}),
		).toEqual([]);
	});

	it("confers NO progress authority on a NON-CANONICAL identity", () => {
		// A digest-shaped identity that is not a well-formed SHA-256 hex
		// digest cannot establish that two observations differ or match.
		expect(
			readVerifiedObservationIdentities({
				observation: { observationId: "not-a-canonical-digest" },
			}),
		).toEqual([]);
		expect(isCanonicalObservationDigest("a".repeat(64))).toBe(true);
	});

	it("confers NO progress authority on an UNTRUSTED producer", () => {
		// Only the production observation tools may assert a fact.
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("read_files");
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("search_codebase");
		expect(TRUSTED_OBSERVATION_PRODUCERS).not.toContain(
			"not_a_trusted_observation_producer",
		);
	});
});

describe("ESPC-01 — E: novel but irrelevant observations cannot create unlimited execution", () => {
	it("terminates at the bound even though every observation was NEW", () => {
		// A CONTINUALLY NOVEL but IRRELEVANT observation sequence: a
		// distinct digest on every round, carrying no information about
		// the objective. This is precisely the case no digest-based
		// discriminator can separate from legitimate reconnaissance.
		//
		// The trajectory is given a horizon BEYOND the whole-run
		// reconnaissance continuation allowance, so the observed termination
		// is the bound's own effect and not the horizon's.
		const budget = MAX_RECONNAISSANCE_CONTINUATION_ROUNDS;
		const outcome = drive(
			(index) => round("inspected", [`novel-irrelevant-${index}`]),
			budget + 200,
		);

		expect(outcome.terminated).toBe(true);
		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (ESPC-01): this witness asserted the CANONICAL stagnation
		// reason for an every-round-NEW trajectory. That reason asserts
		// consecutive non-advancement the trajectory never exhibited.
		//
		// AFTER (ESPC-03-C1 / C02): the stop still fires at the incumbent
		// finite limit, but it NAMES the limit that binds — the
		// reconnaissance-continuation entitlement. The genuine-stall reason
		// is still asserted by the sibling "never advances at all" witness.
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
		);

		// The termination is BOUNDED: the run stopped far short of the
		// horizon it was given.
		expect(outcome.terminalIteration).toBeLessThan(budget + 200);

		// The reconnaissance mechanism was genuinely live: a grace was
		// actually granted before the finite entitlement was spent.
		expect(outcome.graces).toBeGreaterThan(0);
		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (ESPC-01): the all-novel sequence reached the stagnation
		// threshold and the recovery machinery injected, so this witness
		// asserted a delivered corrective instruction.
		//
		// AFTER (ESPC-03-C1 / C02): every round established NEW evidence, so
		// the consecutive streak is broken on every round and the recovery
		// machinery is never reached. Asserting a delivered recovery
		// opportunity here would assert something never observed. The stop
		// is still bounded and still fires — under the truthful
		// continuation-entitlement reason — and the absolute containment
		// envelope is untouched.
		expect(outcome.injections).toBe(0);
		expect(outcome.final.runInstructionsInjected).toBeLessThanOrEqual(
			INCIDENT_POLICY.maxTotalRecoveryInstructions ?? 0,
		);
	});
});

describe("ESPC-01 — F: continuous genuine stagnation still terminates", () => {
	it("terminates with the canonical reason when the run never advances at all", () => {
		const outcome = drive(() => round("inspected"), 200);

		expect(outcome.terminated).toBe(true);
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(outcome.streakPeak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
	});
});

describe("ESPC-01 — G: independent productive episodes do not inherit false stagnation debt", () => {
	it("starts a fresh episode after qualified progress and never reuses the old debt", () => {
		// Episode 1: FIVE non-advancing rounds reach the incumbent
		// threshold, so the runtime injects its corrective instruction.
		let accounting = createExecutionStagnationAccounting();
		for (let index = 0; index < 5; index += 1) {
			accounting = foldExecutionRound(accounting, round("inspected"));
		}
		const first = decideExecutionStagnation(accounting, INCIDENT_POLICY);
		expect(first.kind).toBe("inject");
		accounting = applyExecutionStagnationDecision(accounting, first);
		expect(accounting.runInstructionsInjected).toBe(1);

		// QUALIFIED PROGRESS resolves the episode: the episode's debt is
		// discharged and a fresh streak starts.
		accounting = foldExecutionRound(accounting, round("executed"));
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.unproductiveRounds).toBe(0);

		// Episode 2 gets its OWN allowance, and the RUN-wide ceiling is
		// never replenished by the progress that separated the episodes.
		for (let index = 0; index < 5; index += 1) {
			accounting = foldExecutionRound(accounting, round("inspected"));
		}
		const second = decideExecutionStagnation(accounting, INCIDENT_POLICY);
		expect(second.kind).toBe("inject");
		accounting = applyExecutionStagnationDecision(accounting, second);
		expect(accounting.runInstructionsInjected).toBe(2);

		// The independent containment envelope still strictly climbs.
		expect(accounting.runInstructionsInjected).toBeGreaterThan(
			accounting.instructionsInjected,
		);
	});
});

describe("ESPC-01 — H: exhausted recovery budgets remain enforceable for actual stagnation", () => {
	it("terminates the run once the episode allowance is spent on a real stall", () => {
		// A REAL stall: no observation is established, so every round is
		// charged to the streak and the episode allowance is consumed.
		const outcome = drive(() => round("inspected"), 200);

		expect(outcome.terminated).toBe(true);
		expect(outcome.terminalReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);

		// The PER-EPISODE allowance is what bounded this run: with no
		// qualified progress the episode never resolves, so the episode
		// allowance (2) is exhausted before the absolute run ceiling (4).
		expect(outcome.final.instructionsInjected).toBe(
			INCIDENT_POLICY.maxRecoveryInstructions,
		);
		expect(outcome.final.runInstructionsInjected).toBeLessThan(
			INCIDENT_POLICY.maxTotalRecoveryInstructions ?? 0,
		);
	});
});

describe("ESPC-01 — I: operator stop and independent hard resource limits remain authoritative", () => {
	it("does not terminate, so it can never pre-empt the operator's own stop", () => {
		// The stagnation authority is DISABLED for this assertion: an
		// operator stop must not depend on the stagnation mechanism at all.
		const disabledPolicy: ExecutionStagnationPolicy = {
			...INCIDENT_POLICY,
			enabled: false,
		};
		const decision = decideExecutionStagnationTermination(
			{
				unproductiveRounds: 100,
				toolNames: ["run_commands"],
				editAttempts: 0,
				roundProductivity: "inspected",
				recoveryInstructionsInjected: 0,
				runRecoveryInstructionsInjected: 0,
				authorizedInterventionReachable: false,
			},
			disabledPolicy,
		);
		expect(decision.kind).toBe("continue");
	});

	it("leaves the independent execution envelope's authority untouched", () => {
		// The stagnation authority speaks ONLY about the stagnation
		// condition. A successful execution is progress, so the stagnation
		// authority declines to terminate and the independent
		// execution-budget authority (EBQ-01) governs the run.
		const decision = decideExecutionStagnationTermination(
			{
				unproductiveRounds: 100,
				toolNames: ["run_commands"],
				editAttempts: 0,
				roundProductivity: "executed",
				recoveryInstructionsInjected: 0,
				runRecoveryInstructionsInjected: 0,
				authorizedInterventionReachable: false,
			},
			INCIDENT_POLICY,
		);
		expect(decision.kind).toBe("continue");
	});
});

describe("ESPC-01 — NECESSITY: the correction is load-bearing", () => {
	it("the predecessor's semantics restore the reproduced defect at iteration 45", () => {
		// THE ABLATION.
		//
		// The predecessor's four semantics are reproduced HERE, in the
		// witness, so the defect can be shown to follow from them:
		//
		//   (a) an advance RESET the streak to zero;
		//   (b) an advance required a PREVIOUS UNPRODUCTIVE ROUND to
		//       compare against, so graces were consumed on ALTERNATING
		//       rounds; and
		//   (c) an exhausted novelty allowance REFUSED to recognise an
		//       advance, so a novel round was charged to the streak as if
		//       it had repeated what the run had already seen; and
		//   (d) the novelty allowance was REPLENISHED at every injection
		//       boundary, so the grace budget grew with the number of
		//       corrective instructions the run received.
		//
		// Replaying the incumbent's own logic over the SAME 147-round
		// trajectory must reproduce the incumbent's OBSERVED terminal
		// iteration (45) and its accounting (episode 2/2, run 2/4). If it
		// does, the correction is NECESSARY and load-bearing rather than
		// incidental.
		const predecessorAllowance = INCIDENT_POLICY.unproductiveRoundThreshold;
		const seen = new Set<string>();
		let streak = 0;
		let noveltyAdvances = 0;
		let episodeCharges = 0;
		let runCharges = 0;
		let injections = 0;
		let terminalIteration: number | undefined;

		for (let index = 0; index < HORIZON; index += 1) {
			const identity = `obs-${index}`;
			const isNew = !seen.has(identity);
			seen.add(identity);

			// (c) the allowance gates the advance, and (b) the advance
			// requires a previous unproductive round.
			const advanced =
				isNew && noveltyAdvances < predecessorAllowance && streak > 0;

			if (advanced) {
				// (a) the advance RESET the streak.
				streak = 0;
				noveltyAdvances += 1;
			} else {
				streak += 1;
			}

			// The injection transition, and (d) its replenishment of the
			// novelty allowance.
			if (streak >= INCIDENT_POLICY.unproductiveRoundThreshold) {
				if (
					episodeCharges < (INCIDENT_POLICY.maxRecoveryInstructions ?? 0) &&
					runCharges < (INCIDENT_POLICY.maxTotalRecoveryInstructions ?? 0)
				) {
					streak = 0;
					episodeCharges += 1;
					runCharges += 1;
					injections += 1;
					// (d) THE REPLENISHMENT THAT MADE THE DEFECT
					// LOAD-BEARING.
					noveltyAdvances = 0;
				} else {
					terminalIteration = index + 1;
					break;
				}
			}
		}

		// THE INCUMBENT'S OBSERVED TRAJECTORY, REPRODUCED.
		expect(terminalIteration).toBe(45);
		expect(episodeCharges).toBe(2);
		expect(runCharges).toBe(2);
		expect(injections).toBe(2);

		// And the REPAIRED production seam does NOT reproduce it: the
		// same trajectory over the same 147-round horizon is NOT
		// terminated at all.
		const repaired = drive(
			(index) => round("inspected", [`obs-${index}`]),
			HORIZON,
		);
		expect(repaired.terminated).toBe(false);
		expect(repaired.terminalIteration).toBeUndefined();
	});
});
