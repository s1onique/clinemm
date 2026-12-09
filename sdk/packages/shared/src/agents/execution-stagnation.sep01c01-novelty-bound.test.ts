/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — P0-01: BOUNDED NOVELTY AUTHORITY.
 *
 * THE DEFECT UNDER PROBE
 * ----------------------
 * SEP-01 gave the stagnation streak a discharge path: a round whose
 * observation identities were all NEW relative to the episode's accumulated
 * evidence counted as an "observation advance" and RESET the streak.
 *
 * The observation identity is an OPAQUE CONTENT DIGEST. Digest inequality
 * establishes that the bytes DIFFER — never that the observation was
 * USEFUL, RELEVANT or ADVANCING. A trajectory that reads unrelated content
 * forever therefore produces a NEW digest on every round, discharges the
 * streak on every round, and never reaches the stagnation threshold at all:
 * the recovery allowance is never spent because the streak never becomes
 * eligible for an injection.
 *
 * THE BOUNDED TREATMENT
 * ---------------------
 * Novelty MAY grant a BOUNDED recognition — a grace that lets a legitimate
 * reconnaissance round continue — but novelty alone MUST NOT grant UNLIMITED
 * exemption from stagnation enforcement.
 *
 * The bound implemented in production is:
 *
 *   - a NOVELTY ADVANCE does not reset the streak to ZERO. It leaves the
 *     streak at its current value and consumes ONE unit of a dedicated,
 *     FINITE novelty allowance;
 *   - once that allowance is spent, a novel round is charged to the streak
 *     like any other unproductive round, so the threshold becomes reachable
 *     and the incumbent recovery machinery takes over.
 *
 * The allowance is therefore NOT automatically renewed by the very novelty
 * event that consumes it, and a trajectory cannot obtain unbounded
 * continuation by reading unrelated content.
 *
 * WHAT THIS FILE IS
 * -----------------
 * A witness against the PURE production decision function
 * (`foldExecutionRound` / `decideExecutionStagnation`), which is the seam
 * where the streak, the episode allowance and the run ceiling are decided.
 * The runtime's own terminal authority is a pure consumer of that decision,
 * so the decision IS the authority boundary for "can novelty buy
 * continuation?".
 *
 * NO MODEL REQUEST, NO NETWORK REQUEST, NO SEMANTIC ORACLE is involved: the
 * identities are OPAQUE DIGESTS and the witness never judges usefulness.
 */

import {
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	foldExecutionRound,
	remainingObservationNoveltyAdvances,
	resolveObservationNoveltyAllowance,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
} from "./execution-stagnation";
import { describe, expect, it } from "vitest";

/** The PRODUCTION policy (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** One unproductive inspection round carrying the given observation identities. */
function inspectedRound(observationIds: readonly string[]): ExecutionRoundObservation {
	return {
		productivity: "inspected",
		toolNames: ["read_files"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds,
	};
}

/**
 * The scenario under probe: a trajectory that reads UNRELATED content on
 * every round. Every round's observation is genuinely NEW (the digest
 * differs), and every round is objectively IRRELEVANT to the objective —
 * which is precisely the case no digest-based discriminator can separate
 * from legitimate reconnaissance.
 */
function novelIrrelevantTrajectory(rounds: number): {
	readonly final: ExecutionStagnationAccounting;
	readonly injections: number;
	readonly streakPeak: number;
} {
	let accounting = createExecutionStagnationAccounting();
	let injections = 0;
	let streakPeak = 0;
	for (let index = 0; index < rounds; index += 1) {
		// A CONTINUALLY NOVEL but IRRELEVANT observation: a distinct digest
		// on every round, carrying no information about the objective.
		accounting = foldExecutionRound(
			accounting,
			inspectedRound([`novel-irrelevant-${index}`]),
		);
		streakPeak = Math.max(streakPeak, accounting.unproductiveRounds);
		const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
		if (decision.kind === "inject") {
			injections += 1;
			// The production runtime applies the injection: the episode
			// counter advances and the streak restarts.
			accounting = {
				...accounting,
				unproductiveRounds: 0,
				instructionsInjected: accounting.instructionsInjected + 1,
				runInstructionsInjected: accounting.runInstructionsInjected + 1,
			};
		}
	}
	return { final: accounting, injections, streakPeak };
}

describe("SEP-01-C01 P0-01 — bounded novelty authority", () => {
	it("a continually NOVEL but IRRELEVANT sequence cannot evade stagnation enforcement indefinitely", () => {
		// A LONG novelty sequence: far more rounds than the threshold.
		const outcome = novelIrrelevantTrajectory(200);

		// THE BOUND.
		//
		// Novelty may grant a BOUNDED grace, so the run may legitimately
		// continue for a while. It may NOT continue indefinitely: the
		// recovery machinery MUST become reachable, so the corrective
		// instruction is actually delivered and the run-scoped ceiling is
		// actually consumed.
		//
		// Before the correction the streak was reset to zero on EVERY
		// novel round, so the threshold was NEVER reached, no instruction
		// was ever injected, and the run continued for all 200 rounds.
		expect(outcome.injections).toBeGreaterThan(0);

		// The streak must be able to CLIMB under a novelty sequence. If
		// novelty kept resetting the streak to zero, the peak would stay at
		// zero and the threshold would never be approached.
		expect(outcome.streakPeak).toBeGreaterThan(0);

		// The run-scoped ceiling is CONSUMED by the sequence. An allowance
		// that is never spent is an unbounded allowance.
		expect(outcome.final.runInstructionsInjected).toBeGreaterThan(0);

		// The run-scoped ceiling is the ABSOLUTE containment envelope and
		// is never replenished, so the sequence cannot obtain unbounded
		// corrective guidance.
		expect(outcome.final.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});

	it("the novelty allowance is FINITE and is NOT automatically renewed by the novelty event that consumes it", () => {
		// The bound must be a FIXED, FINITE quantity derived from the
		// production policy — not a counter that a novel round increments
		// forever.
		const accounting = createExecutionStagnationAccounting();
		expect(accounting.noveltyAdvances).toBe(0);
		expect(
			resolveObservationNoveltyAllowance(PRODUCTION_POLICY),
		).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold);
		expect(
			Number.isFinite(
				remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
			),
		).toBe(true);
	});

	it("a novelty advance is a BOUNDED grace, not an unlimited exemption", () => {
		// Establish one unproductive round.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["a"]),
		);
		expect(accounting.unproductiveRounds).toBe(1);

		// A NOVEL observation. It receives the RECOGNITION (the streak is
		// reset, so a legitimate bounded reconnaissance round is not charged
		// to the stagnation debt) — but it CONSUMES one unit of the finite
		// novelty allowance.
		//
		// The bound is the allowance, not the streak value: the advance may
		// reset the streak only a FINITE number of times.
		accounting = foldExecutionRound(accounting, inspectedRound(["b"]), PRODUCTION_POLICY);
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(1);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(resolveObservationNoveltyAllowance(PRODUCTION_POLICY) - 1);
	});

	it("the allowance is FINITE: the graces are exhausted and further novel rounds are charged to the streak", () => {
		// Establish the streak, then drive novel observations until the
		// episode's allowance is spent.
		//
		// NOTE: an advance RESETS the streak, and a round that follows a
		// reset cannot itself be an advance (there is no previous
		// unproductive round to differ from). So the graces are consumed on
		// ALTERNATING rounds, and the streak climbs by one on each of the
		// rounds in between. That is the intended shape: the streak keeps
		// climbing through the reconnaissance, so the incumbent threshold
		// stays reachable.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["seed"]),
			PRODUCTION_POLICY,
		);
		const allowance = resolveObservationNoveltyAllowance(PRODUCTION_POLICY);
		let rounds = 0;
		while (
			accounting.noveltyAdvances < allowance &&
			rounds < allowance * 4
		) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${rounds}`]),
				PRODUCTION_POLICY,
			);
			rounds += 1;
		}
		expect(accounting.noveltyAdvances).toBe(allowance);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(0);

		// The allowance is now SPENT. A further novel observation is
		// charged to the streak like any other unproductive round: the
		// grace is exhausted and the incumbent threshold becomes
		// reachable.
		const before = accounting.unproductiveRounds;
		accounting = foldExecutionRound(
			accounting,
			inspectedRound(["novel-after"]),
			PRODUCTION_POLICY,
		);
		expect(accounting.unproductiveRounds).toBe(before + 1);
		expect(accounting.noveltyAdvances).toBe(allowance);
	});

	it("the run-scoped ceiling is never replenished by novelty", () => {
		const outcome = novelIrrelevantTrajectory(200);
		// The absolute ceiling bounds the WHOLE run. A novelty sequence
		// that consumed the ceiling must not be able to exceed it.
		expect(outcome.final.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});
});
