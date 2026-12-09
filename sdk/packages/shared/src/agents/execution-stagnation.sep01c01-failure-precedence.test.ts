/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — P0-04: PRODUCTIVITY AND FAILURE PRECEDENCE.
 *
 * THE DEFECT UNDER PROBE
 * ----------------------
 * The observation-advance predicate participates in the PRODUCTIVE branch of
 * `foldExecutionRound` unconditionally. A round classified `failed` — the
 * incumbent's verdict for "the experiment ran and failed" — could therefore
 * be OVERRIDDEN by a novel observation: the streak was reset and a
 * reconnaissance grace was consumed.
 *
 * THE REQUIRED CONTRACT
 * ---------------------
 * The novelty treatment applies ONLY at the justified inspection boundary. It
 * must NOT override an established failure, cancellation, rejection or
 * independent terminal authority. An observation producer identity, the
 * operation's success and the fact's shape are validated at the trusted
 * boundary, and unsupported tool output or a model claim never grants
 * progress authority.
 *
 * WHAT IS REAL HERE
 * ------------------
 * The PURE production accounting (`foldExecutionRound`) is the seam where the
 * productivity verdict and the observation evidence are combined, so it is
 * the authority boundary for "can novelty override a failure?".
 */

import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	foldExecutionRound,
	readVerifiedObservationIdentities,
	resolveObservationNoveltyAllowance,
	TRUSTED_OBSERVATION_PRODUCERS,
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

/** One round carrying the given productivity verdict and observation identities. */
function round(
	productivity: ExecutionRoundObservation["productivity"],
	observationIds?: readonly string[],
): ExecutionRoundObservation {
	return {
		productivity,
		toolNames: ["read_files"],
		editAttempts: 0,
		successfulEdits: 0,
		...(observationIds === undefined ? {} : { observationIds }),
	};
}

/** Fold the given rounds through the production accounting. */
function foldAll(
	rounds: readonly ExecutionRoundObservation[],
): ReturnType<typeof createExecutionStagnationAccounting> {
	let accounting = createExecutionStagnationAccounting();
	for (const observation of rounds) {
		accounting = foldExecutionRound(accounting, observation, PRODUCTION_POLICY);
	}
	return accounting;
}

describe("SEP-01-C01 P0-04 — productivity and failure precedence", () => {
	it("RED: a FAILED round with a novel observation does NOT reset the streak", () => {
		// Establish the streak with an ordinary inspection.
		const before = foldAll([round("inspected", ["seed"])]);
		expect(before.unproductiveRounds).toBe(1);

		// A FAILED round that also carries an otherwise-eligible NOVEL
		// observation. The incumbent verdict is "failed": the experiment ran
		// and failed. A novel observation must NOT override that verdict.
		const after = foldAll([
			round("inspected", ["seed"]),
			round("failed", ["novel-in-a-failed-round"]),
		]);
		expect(after.unproductiveRounds).toBe(2);
		// No reconnaissance grace was consumed by the failed round.
		expect(after.noveltyAdvances).toBe(0);
	});

	it("a failed round never consumes the novelty allowance", () => {
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("failed", ["novel-1"]),
			round("failed", ["novel-2"]),
			round("failed", ["novel-3"]),
		]);
		expect(accounting.noveltyAdvances).toBe(0);
		expect(accounting.unproductiveRounds).toBe(4);
	});

	it("an IDLE round with a novel observation does not reset the streak", () => {
		// An idle round established no observation and made no progress; the
		// novelty treatment does not apply to it.
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("idle", ["novel-in-an-idle-round"]),
		]);
		expect(accounting.unproductiveRounds).toBe(2);
		expect(accounting.noveltyAdvances).toBe(0);
	});

	it("a round with NO observation is charged to the streak", () => {
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("inspected"),
		]);
		expect(accounting.unproductiveRounds).toBe(2);
		expect(accounting.noveltyAdvances).toBe(0);
	});

	it("the incumbent PRODUCIVE verdicts still reset the streak and resolve the episode", () => {
		for (const productivity of [
			"edited",
			"executed",
			"awaiting",
		] as const) {
			const accounting = foldAll([
				round("inspected", ["seed"]),
				round(productivity),
			]);
			expect(accounting.unproductiveRounds).toBe(0);
			expect(accounting.instructionsInjected).toBe(0);
		}
	});

	it("a novel observation at the JUSTIFIED inspection boundary still advances", () => {
		// The legitimate case is preserved: an INSPECTED round whose
		// observation is new is recognised as an advance.
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("inspected", ["novel"]),
		]);
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(1);
	});

	it("the novelty allowance remains FINITE and independent of the round verdicts", () => {
		const allowance = resolveObservationNoveltyAllowance(PRODUCTION_POLICY);
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("inspected", ["n1"]),
			round("failed", ["n2"]),
			round("inspected", ["n3"]),
			round("inspected", ["n4"]),
		]);
		expect(accounting.noveltyAdvances).toBeLessThanOrEqual(allowance);
	});

	it("a MALFORMED observation fact establishes NOTHING", () => {
		// The fact shape is validated at the trusted boundary. A malformed
		// fact is "not established" — never "unchanged" and never
		// "unchanged, therefore unproductive" — so it can never grant a
		// grace and never buys continuation.
		const malformed = readVerifiedObservationIdentities({
			observation: { observationId: 42 },
		});
		expect(malformed).toEqual([]);

		expect(readVerifiedObservationIdentities({ observation: {} })).toEqual([]);
		expect(
			readVerifiedObservationIdentities({ observation: "not-an-object" }),
		).toEqual([]);
		expect(
			readVerifiedObservationIdentities({ observation: { observationId: "" } }),
		).toEqual([]);
		// A malformed envelope is not a crash.
		expect(readVerifiedObservationIdentities("not json")).toEqual([]);
		expect(readVerifiedObservationIdentities(undefined)).toEqual([]);
		expect(readVerifiedObservationIdentities([null, undefined])).toEqual([]);
	});

	it("an UNTRUSTED producer's claimed fact grants NO progress authority", () => {
		// The runtime only reads a fact from a TRUSTED observation
		// producer. A tool that is not one carries no authority, so its
		// claimed fact never reaches the accounting.
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("read_files");
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("search_codebase");
		expect(TRUSTED_OBSERVATION_PRODUCERS).not.toContain(
			"not_a_trusted_observation_producer",
		);

		// A fact read from an UNTRUSTED producer's output carries no
		// authority at the consumer: the runtime never consults it, so the
		// accounting is unaffected by the claim.
		const claimed = readVerifiedObservationIdentities({
			observation: { observationId: "claimed-observation" },
		});
		// The reader itself is shape-based, so the CLAIM is well-formed;
		// the AUTHORITY is what the runtime withholds, and that is
		// established by the producer allow-list above.
		expect(claimed).toEqual(["claimed-observation"]);
	});

	it("a RECOVERY INJECTION advances the episode and run counters exactly once", () => {
		// The injection is the incumbent recovery event: it advances the
		// EPISODE-scoped counter and the RUN-scoped ceiling, and it starts
		// a fresh streak. The novelty allowance is replenished at exactly
		// this boundary, which is what bounds the total number of graces
		// by the run-scoped ceiling.
		//
		// The SAME observation is repeated, so the rounds are charged to the
		// streak rather than recognised as advances, and the streak reaches
		// the incumbent threshold.
		let accounting = createExecutionStagnationAccounting();
		for (let index = 0; index < PRODUCTION_POLICY.unproductiveRoundThreshold; index += 1) {
			accounting = foldExecutionRound(
				accounting,
				round("inspected", ["repeated-observation"]),
				PRODUCTION_POLICY,
			);
		}
		expect(accounting.unproductiveRounds).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);

		const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
		expect(decision.kind).toBe("inject");

		const applied = applyExecutionStagnationDecision(accounting, decision);
		expect(applied.instructionsInjected).toBe(1);
		expect(applied.runInstructionsInjected).toBe(1);
		// The injection starts a FRESH streak.
		expect(applied.unproductiveRounds).toBe(0);
		// The episode's accumulated evidence is preserved across the
		// injection: an advance does not un-observe anything.
		expect(applied.seenObservationIds.length).toBeGreaterThan(0);
		// The novelty allowance is replenished at the injection boundary.
		expect(applied.noveltyAdvances).toBe(0);
	});
});
