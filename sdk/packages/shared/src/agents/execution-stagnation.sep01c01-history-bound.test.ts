/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — P0-02: OBSERVATION HISTORY BOUNDS.
 *
 * THE DEFECT UNDER PROBE
 * ----------------------
 * SEP-01's `seenObservationIds` is the episode's accumulated observation
 * evidence. It is appended to on every unproductive fold and preserved
 * across an observation advance.
 *
 * The threshold does NOT bound its cardinality, because an observation
 * advance DISCHARGES the threshold-counted streak: a long novelty sequence
 * therefore accumulated one identity per round forever, and the history grew
 * without limit. The non-advance fold path appended WITHOUT deduplication,
 * so a trajectory that repeated the SAME observation grew the history by one
 * entry per round as well.
 *
 * THE REQUIRED CONTRACT
 * ---------------------
 *   - a REAL finite retention bound;
 *   - NO duplicate accumulation;
 *   - EXPLICIT ownership and reset boundaries;
 *   - the REQUIRED repeat-detection behaviour preserved (a repeated
 *     observation is still recognised as a repetition);
 *   - saturation or eviction CANNOT create unlimited novelty authority;
 *   - cumulative recovery accounting preserved.
 *
 * WHAT THIS FILE IS
 * -----------------
 * A witness against the PURE production accounting
 * (`foldExecutionRound` / `createExecutionStagnationAccounting`), which is
 * where the history lives.
 *
 * NO MODEL REQUEST, NO NETWORK REQUEST, NO SEMANTIC ORACLE is involved.
 */

import {
	createExecutionStagnationAccounting,
	foldExecutionRound,
	MAX_RETAINED_OBSERVATION_IDS,
	resolveObservationNoveltyAllowance,
	type ExecutionRoundObservation,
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
 * Drive a long sequence of NOVEL observation rounds and report the observed
 * history cardinality.
 */
function driveNovelSequence(rounds: number): {
	readonly seen: number;
	readonly reference: number;
} {
	let accounting = createExecutionStagnationAccounting();
	for (let index = 0; index < rounds; index += 1) {
		accounting = foldExecutionRound(
			accounting,
			inspectedRound([`novel-${index}`]),
			PRODUCTION_POLICY,
		);
	}
	return {
		seen: accounting.seenObservationIds.length,
		reference: accounting.observationIds.length,
	};
}

describe("SEP-01-C01 P0-02 — observation history bounds", () => {
	it("the observation history has a REAL finite retention bound under a long novelty sequence", () => {
		// A LONG novelty sequence: far more rounds than the threshold.
		const long = driveNovelSequence(500);

		// THE BOUND.
		//
		// The history must NOT grow with the number of rounds. A bound that
		// is merely "some constant" is only meaningful if the cardinality
		// actually saturates at it, so the witness asserts the saturation
		// directly: a sequence of 500 rounds and a sequence of 50 rounds
		// must hold the SAME cardinality.
		const short = driveNovelSequence(50);
		expect(long.seen).toBe(short.seen);
		expect(long.seen).toBeLessThanOrEqual(MAX_RETAINED_OBSERVATION_IDS);
	});

	it("the history does NOT accumulate duplicates", () => {
		// The SAME observation repeated on every round. The history must
		// hold ONE entry for it, not one per round.
		let accounting = createExecutionStagnationAccounting();
		for (let index = 0; index < 200; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound(["identical-observation"]),
				PRODUCTION_POLICY,
			);
		}
		expect(accounting.seenObservationIds.length).toBe(1);
	});

	it("repeat detection is PRESERVED: a repeated observation is still recognised as a repetition", () => {
		// Establish the streak with one observation.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["first"]),
			PRODUCTION_POLICY,
		);
		expect(accounting.unproductiveRounds).toBe(1);

		// A NOVEL observation is an advance: the streak resets.
		accounting = foldExecutionRound(
			accounting,
			inspectedRound(["second"]),
			PRODUCTION_POLICY,
		);
		expect(accounting.unproductiveRounds).toBe(0);

		// The SAME observation as an earlier round is NOT an advance: the
		// streak is charged. This is the required repeat-detection
		// behaviour and the bound must not destroy it.
		accounting = foldExecutionRound(
			accounting,
			inspectedRound(["first"]),
			PRODUCTION_POLICY,
		);
		expect(accounting.unproductiveRounds).toBe(1);
	});

	it("saturation or eviction cannot create unlimited novelty authority", () => {
		// The history saturating does NOT grant further graces: the
		// allowance is a SEPARATE, finite counter, and a saturated history
		// never increases it.
		let accounting = createExecutionStagnationAccounting();
		let peakNovelty = 0;
		for (let index = 0; index < 300; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${index}`]),
				PRODUCTION_POLICY,
			);
			peakNovelty = Math.max(peakNovelty, accounting.noveltyAdvances);
		}
		expect(peakNovelty).toBeLessThanOrEqual(
			resolveObservationNoveltyAllowance(PRODUCTION_POLICY),
		);
		expect(accounting.noveltyAdvances).toBeLessThanOrEqual(
			resolveObservationNoveltyAllowance(PRODUCTION_POLICY),
		);
	});

	it("the ownership boundary is explicit: a PRODUCTIVE round resets the STREAK and the comparison reference", () => {
		// Accumulate some history.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["a"]),
			PRODUCTION_POLICY,
		);
		accounting = foldExecutionRound(
			accounting,
			inspectedRound(["b"]),
			PRODUCTION_POLICY,
		);
		expect(accounting.seenObservationIds.length).toBeGreaterThan(0);

		// A PRODUCTIVE round RESOLVES the episode: the streak resets and
		// the COMPARISON REFERENCE (the per-round identities) is released,
		// because a resolved streak keeps no reference.
		//
		// The EPISODE's accumulated evidence is deliberately PRESERVED
		// (SEP-01): a productive round does not un-observe anything, so a
		// later round that repeats one of those observations is still
		// recognised as a repetition. What the bound guarantees is that
		// the preserved evidence stays INSIDE the retention window.
		accounting = foldExecutionRound(
			accounting,
			{
				productivity: "executed",
				toolNames: ["run_commands"],
				editAttempts: 0,
				successfulEdits: 0,
			},
			PRODUCTION_POLICY,
		);
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.observationIds.length).toBe(0);
		expect(accounting.seenObservationIds.length).toBeLessThanOrEqual(
			MAX_RETAINED_OBSERVATION_IDS,
		);
		// The episode's instruction debt IS discharged by progress, while
		// the run-scoped ceiling is conserved.
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(0);
	});

	it("the cumulative recovery accounting is preserved", () => {
		// The history bound must never touch the recovery counters: the
		// episode's instruction count and the run's ceiling are the
		// incumbent authority and are unaffected by observation history.
		let accounting = createExecutionStagnationAccounting();
		for (let index = 0; index < 300; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${index}`]),
				PRODUCTION_POLICY,
			);
		}
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(0);
	});
});
