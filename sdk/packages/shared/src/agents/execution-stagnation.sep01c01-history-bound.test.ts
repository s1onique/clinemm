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

import { describe, expect, it } from "vitest";
import {
	createExecutionStagnationAccounting,
	type ExecutionRoundObservation,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	MAX_RETAINED_OBSERVATION_IDS,
} from "./execution-stagnation";

/** The PRODUCTION policy (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** One unproductive inspection round carrying the given observation identities. */
function inspectedRound(
	observationIds: readonly string[],
): ExecutionRoundObservation {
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

	it("P1-02: the RETAINED UNION is ALSO explicitly bounded and saturates", () => {
		// THE DEFECT THIS WITNESS CLOSES.
		//
		// `seenObservationIds` was bounded at 32, but the RETAINED UNION
		// (`observationIds`) was NOT: every fold computed
		//
		//   observationIds: [...new Set([...accounting.observationIds, ...round])]
		//
		// which is an APPEND, so the union grew by one identity per round
		// for the whole episode. 500 rounds produced a 500-entry collection.
		//
		// The union duplicated the episode evidence that `seenObservationIds`
		// already held, and it was UNBOUNDED.
		const long = driveNovelSequence(500);
		const short = driveNovelSequence(50);

		// The retained union must SATURATE: a longer sequence must not
		// hold more than a shorter one.
		expect(long.reference).toBe(short.reference);
		expect(long.reference).toBeLessThanOrEqual(MAX_RETAINED_OBSERVATION_IDS);

		// And it must be bounded in the ABSTRACT too, not merely equal
		// across two lengths.
		expect(long.reference).toBe(MAX_RETAINED_OBSERVATION_IDS);
	});

	it("P1-02: BOTH retained collections saturate under a single oversized BATCH", () => {
		// The batch dimension is the sharper case. The production read and
		// search tools are BATCH tools: ONE invocation may report hundreds
		// of distinct observation identities in a single round.
		//
		// The predecessor appended the whole batch to the retained union, so
		// ONE fold could produce an arbitrarily large collection.
		let accounting = createExecutionStagnationAccounting();
		const batch = Array.from({ length: 500 }, (_, index) => `batch-${index}`);
		accounting = foldExecutionRound(accounting, inspectedRound(batch));

		// BOTH retained collections are bounded.
		expect(accounting.seenObservationIds.length).toBeLessThanOrEqual(
			MAX_RETAINED_OBSERVATION_IDS,
		);
		expect(accounting.observationIds.length).toBeLessThanOrEqual(
			MAX_RETAINED_OBSERVATION_IDS,
		);
		expect(accounting.seenObservationIds.length).toBe(
			MAX_RETAINED_OBSERVATION_IDS,
		);
		expect(accounting.observationIds.length).toBe(MAX_RETAINED_OBSERVATION_IDS);
	});

	it("P1-02: the batch's COMPLETE evidence is preserved during the CURRENT decision", () => {
		// The bound applies to the RETAINED union, NEVER to the round's own
		// input. A batch that carries a REPEATED observation must still be
		// recognised as a repetition, even though the retained union keeps
		// only the most recent window.
		//
		// Establish a streak, then present a batch that mixes a novel
		// identity with one the episode has already seen. The mixed batch
		// must NOT be an advance: the comparison consults the round's own
		// COMPLETE identity set.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["established"]),
		);
		// ESPC-02: the FIRST trusted observation of the run establishes new
		// evidence, so the seed round is an ADVANCE. The streak is established
		// by a following round that produced NO observation fact.
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(1);
		accounting = foldExecutionRound(accounting, inspectedRound([]));
		expect(accounting.unproductiveRounds).toBe(1);

		// ESPC-03 (B02) — DOCUMENTED BEFORE/AFTER REQUIREMENT CHANGE.
		//
		// BEFORE: the all-identities-new predicate rejected a mixed batch (one
		// known + many new) as a repetition, so this batch was charged to the
		// streak (unproductiveRounds 2, noveltyAdvances stayed 1). A single
		// reread annihilated the evidence of independent novelty.
		//
		// AFTER: novelty is established whenever AT LEAST ONE admitted
		// identity is absent from the retained comparison histories. The
		// round's own COMPLETE identity set is consulted before any retention
		// trimming, so placing the KNOWN identity FIRST and the new identities
		// after it demonstrates that the whole set (not merely the first
		// entry) is consulted: this mixed batch is now an ADVANCE.
		const batch = ["established"];
		for (let index = 0; index < 100; index += 1) {
			batch.push(`batch-${index}`);
		}
		const beforeNovelty = accounting.noveltyAdvances;
		accounting = foldExecutionRound(accounting, inspectedRound(batch));

		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(beforeNovelty + 1);
	});

	it("P1-02: eviction CANNOT replenish the novelty grace", () => {
		// Eviction can only make an OLD observation look NEW again, so it
		// can at worst cost a missed repeat detection. It must NEVER create
		// novelty authority.
		//
		// This witness saturates BOTH retained collections — and then keeps
		// going, so that eviction is actively happening — and asserts that
		// the number of graces granted stays within the finite bound.
		//
		// ESPC-01: THE BOUND IS THE WHOLE-RUN RECONNAISSANCE CONTINUATION
		// ALLOWANCE. The predecessor bounded the graces by the PER-EPISODE
		// novelty allowance and reset that counter at every injection
		// boundary, so the grace budget grew with the number of corrective
		// instructions the run received. The bound is now a single
		// whole-run number that no injection can replenish, so eviction
		// cannot replenish it either.
		let accounting = createExecutionStagnationAccounting();
		let graces = 0;
		for (let index = 0; index < 400; index += 1) {
			const before = accounting;
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${index}`]),
			);
			if (accounting.noveltyAdvances > before.noveltyAdvances) {
				graces += 1;
			}
			// Both collections are saturated well before the end.
			expect(accounting.seenObservationIds.length).toBeLessThanOrEqual(
				MAX_RETAINED_OBSERVATION_IDS,
			);
			expect(accounting.observationIds.length).toBeLessThanOrEqual(
				MAX_RETAINED_OBSERVATION_IDS,
			);
		}

		// The grace budget is the SEPARATE, finite counter. Eviction never
		// increases it.
		expect(graces).toBeLessThanOrEqual(MAX_RECONNAISSANCE_CONTINUATION_ROUNDS);
		expect(accounting.noveltyAdvances).toBeLessThanOrEqual(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
		);
		expect(accounting.noveltyAdvances).toBe(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
		);
	});

	it("the history does NOT accumulate duplicates", () => {
		// The SAME observation repeated on every round. The history must
		// hold ONE entry for it, not one per round.
		let accounting = createExecutionStagnationAccounting();
		for (let index = 0; index < 200; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound(["identical-observation"]),
			);
		}
		expect(accounting.seenObservationIds.length).toBe(1);
	});

	it("repeat detection is PRESERVED: a repeated observation is still recognised as a repetition", () => {
		// ESPC-02: the FIRST trusted observation of the run establishes new
		// evidence, so the seed round is an ADVANCE. The streak is then
		// established by a round that produced NO observation fact.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["first"]),
		);
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(1);
		accounting = foldExecutionRound(accounting, inspectedRound([]));
		expect(accounting.unproductiveRounds).toBe(1);

		// ESPC-03 (B03) — DOCUMENTED BEFORE/AFTER REQUIREMENT CHANGE.
		//
		// BEFORE: an advancing round HELD the streak constant (it stayed 1),
		// so a fact-less round followed by an advance left the consecutive
		// counter climbing across a break.
		//
		// AFTER: an advancing inspection with available grace is not a
		// non-advancing round, so it RESETS the consecutive streak to zero. The
		// grace is still consumed exactly once.
		accounting = foldExecutionRound(accounting, inspectedRound(["second"]));
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(2);

		// The SAME observation as an earlier round is NOT an advance: the
		// streak is charged. This is the required repeat-detection
		// behaviour and the bound must not destroy it.
		accounting = foldExecutionRound(accounting, inspectedRound(["first"]));
		expect(accounting.unproductiveRounds).toBe(1);
	});

	it("saturation or eviction cannot create unlimited novelty authority", () => {
		// The history saturating does NOT grant further graces: the
		// allowance is a SEPARATE, finite counter, and a saturated history
		// never increases it.
		//
		// ESPC-01: the finite bound is the WHOLE-RUN reconnaissance
		// continuation allowance, which no injection and no eviction can
		// replenish.
		let accounting = createExecutionStagnationAccounting();
		let peakNovelty = 0;
		for (let index = 0; index < 300; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${index}`]),
			);
			peakNovelty = Math.max(peakNovelty, accounting.noveltyAdvances);
		}
		expect(peakNovelty).toBeLessThanOrEqual(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
		);
		expect(accounting.noveltyAdvances).toBeLessThanOrEqual(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
		);
	});

	it("the ownership boundary is explicit: a PRODUCTIVE round resets the STREAK and the comparison reference", () => {
		// Accumulate some history.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["a"]),
		);
		accounting = foldExecutionRound(accounting, inspectedRound(["b"]));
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
		accounting = foldExecutionRound(accounting, {
			productivity: "executed",
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		});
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
			);
		}
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(0);
	});
});
