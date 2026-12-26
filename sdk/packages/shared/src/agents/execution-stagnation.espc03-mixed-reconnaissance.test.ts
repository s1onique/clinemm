/**
 * ACT-CLINEMM-ESPC-03-MIXED-RECONNAISSANCE-AND-STAGNATION-SEMANTICS-CLOSURE-01.
 *
 * THE RED / GREEN WITNESS FOR THE AFFECTED CLAUSES.
 *
 * F02 — the debt-preserving advance holds `unproductiveRounds` constant, so
 *       interleaving fact-less inspections with genuinely advancing trusted
 *       observations accumulates stagnation debt across breaks in a purported
 *       "consecutive" streak.
 * F03 — the all-identities-new predicate rejects a mixed batch containing one
 *       known and one genuinely new admitted observation: a reread annihilates
 *       the evidence of independent novelty.
 *
 * EVERYTHING BELOW IS THE REAL PRODUCTION SEAM
 * --------------------------------------------
 *   - the observations are produced by the REAL producer reader
 *     (`readVerifiedObservationIdentities`) over the REAL production envelope
 *     shape, so the producer-to-runtime path is exercised rather than
 *     simulated;
 *   - the fold is the REAL `foldExecutionRound`;
 *   - no model request, no network request and no semantic oracle is involved.
 *
 * NOTE ON RED/GREEN: the assertions state the REQUIRED contract (B02 / B03).
 * They are RED against the reviewed source and GREEN against the repaired one.
 */

import { describe, expect, it } from "vitest";
import {
	createExecutionStagnationAccounting,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	readVerifiedObservationIdentities,
} from "./execution-stagnation";

const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/** A well-formed canonical SHA-256 hex identity for the given content. */
function producerEnvelope(content: string): unknown {
	let accumulator = 0x811c9dc5;
	for (let index = 0; index < content.length; index += 1) {
		accumulator ^= content.charCodeAt(index);
		accumulator = Math.imul(accumulator, 0x01000193) >>> 0;
	}
	const observationId = accumulator.toString(16).padStart(8, "0").repeat(8);
	return [
		{
			success: true,
			observation: { observationId },
		},
	];
}

/** One inspected round whose evidence is the trusted producer's identities. */
function inspectedRound(content: string): ExecutionRoundObservation {
	const identities = readVerifiedObservationIdentities(
		producerEnvelope(content),
	);
	return {
		productivity: "inspected",
		toolNames: ["read_files"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: identities,
	};
}

/** A fact-less inspection round (a shell round that established no fact). */
function factLessInspection(): ExecutionRoundObservation {
	return {
		productivity: "inspected",
		toolNames: ["run_commands"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: readVerifiedObservationIdentities([
			{ success: true, stdout: "grep match" },
		]),
	};
}

describe("ESPC-03 / B03 — the consecutive streak must not accumulate debt across admitted advances", () => {
	it("resets the streak to zero on every advancing inspection with available grace", () => {
		expect(PRODUCTION_POLICY.unproductiveRoundThreshold).toBe(5);
		expect(MAX_RECONNAISSANCE_CONTINUATION_ROUNDS).toBeGreaterThan(4);

		// Nine inspected rounds alternating a fact-less shell round and four
		// DISTINCT trusted native observations.
		const trace: ExecutionRoundObservation[] = [
			factLessInspection(),
			inspectedRound("observation-one"),
			factLessInspection(),
			inspectedRound("observation-two"),
			factLessInspection(),
			inspectedRound("observation-three"),
			factLessInspection(),
			inspectedRound("observation-four"),
			factLessInspection(),
		];

		let accounting: ExecutionStagnationAccounting =
			createExecutionStagnationAccounting();
		const observedDebt: number[] = [];
		for (const round of trace) {
			accounting = foldExecutionRound(accounting, round);
			observedDebt.push(accounting.unproductiveRounds);
		}

		// THE REQUIRED CONTRACT (B03): true consecutive non-advancement. An
		// advancing inspection with available grace RESETS the streak, so the
		// debt must be 1,0,1,0,1,0,1,0,1 — never a monotone climb.
		expect(observedDebt).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1]);
		// Grace is consumed exactly once per advance, never replenished.
		expect(accounting.noveltyAdvances).toBe(4);
	});

	it("keeps the threshold reachable for a genuine repeated stall", () => {
		let accounting = createExecutionStagnationAccounting();
		const repeated = inspectedRound("same-observation");
		// Round 1 is legitimately novel (empty history, ESPC-02). Rounds 2..6
		// repeat the same identity, so they are the five consecutive
		// non-advancing rounds that must reach the threshold.
		let debtAfterRepeat = 0;
		for (let round = 0; round < 6; round += 1) {
			accounting = foldExecutionRound(accounting, repeated);
			debtAfterRepeat = accounting.unproductiveRounds;
		}
		expect(debtAfterRepeat).toBe(5);
	});
});

describe("ESPC-03 / B02 — a mixed batch with one known and one new identity is novel", () => {
	it("establishes novelty when at least one admitted identity is absent from retained history", () => {
		// Round 1 introduces identity A.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound("identity-A"),
		);
		const identityA = readVerifiedObservationIdentities(
			producerEnvelope("identity-A"),
		)[0];
		expect(identityA).toBeDefined();
		expect(accounting.seenObservationIds).toContain(identityA);

		// Round 2 is a MIXED batch: the known A plus a genuinely new B.
		const mixedRound: ExecutionRoundObservation = {
			productivity: "inspected",
			toolNames: ["read_files"],
			editAttempts: 0,
			successfulEdits: 0,
			observationIds: [
				...readVerifiedObservationIdentities(producerEnvelope("identity-A")),
				...readVerifiedObservationIdentities(producerEnvelope("identity-B")),
			],
		};
		const beforeNovelty = accounting.noveltyAdvances;
		const after = foldExecutionRound(accounting, mixedRound);

		// A known + new mixture must establish novelty (B02): the grace is
		// consumed and the streak resets, not held.
		expect(after.noveltyAdvances).toBe(beforeNovelty + 1);
		expect(after.unproductiveRounds).toBe(0);
	});

	it("treats an all-known repeat batch as non-advancing", () => {
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound("identity-C"),
		);
		const known = inspectedRound("identity-C");
		const before = accounting.noveltyAdvances;
		accounting = foldExecutionRound(accounting, known);
		// A repeat-only batch confers no novelty and advances the streak once.
		expect(accounting.noveltyAdvances).toBe(before);
		expect(accounting.unproductiveRounds).toBe(1);
	});
});
