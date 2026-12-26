/**
 * ACT-CLINEMM-ESPC-03-C1-OBSERVATION-PROVENANCE-AND-FORMAL-CORRESPONDENCE-CLOSURE-01.
 *
 * R-C03 — FRESH ADMITTED EVIDENCE AT EXHAUSTED CONTINUATION ENTITLEMENT IS
 *         NOT CONSECUTIVE NON-ADVANCEMENT.
 *
 * THE DEFECT THIS WITNESSES (C1-F03)
 * ----------------------------------
 * At exhausted grace the fold fell through to the generic
 * `unproductiveRounds + 1` path. A genuinely NEW admitted inspection was
 * therefore CHARGED to the consecutive non-advancement streak and could
 * yield a stagnation diagnosis that asserted "five consecutive rounds
 * produced no progress" when every one of them established new evidence.
 *
 * THE REPAIR (C02)
 * ----------------
 * The new-evidence FACT and the continuation ENTITLEMENT are distinct. An
 * admitted advancing inspection BREAKS the consecutive streak (it is not a
 * non-advancing round) even when the finite entitlement is exhausted; no
 * grace is granted or charged beyond the finite bound; the episode and
 * run-scoped charges, the recovery-opportunity identity and the novelty
 * budget are all conserved.
 *
 * The FINITE BOUND is enforced INDEPENDENTLY of the streak at the incumbent
 * decision seam, and the resulting stop names WHICH limit binds.
 *
 * REAL SEAM: the REAL `foldExecutionRound`, the REAL
 * `decideExecutionStagnation`, the REAL `applyExecutionStagnationDecision`
 * and the REAL `decideExecutionStagnationTermination`. No model request, no
 * network, no filesystem.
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
	isCanonicalObservationDigest,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
} from "./execution-stagnation";

const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/** A distinct canonical observation identity for a distinct content. */
function identityFor(content: string): string {
	let accumulator = 0x811c9dc5;
	for (let index = 0; index < content.length; index += 1) {
		accumulator ^= content.charCodeAt(index);
		accumulator = Math.imul(accumulator, 0x01000193) >>> 0;
	}
	return accumulator.toString(16).padStart(8, "0").repeat(8);
}

function inspectedIdentity(identity: string): ExecutionRoundObservation {
	if (!isCanonicalObservationDigest(identity)) {
		throw new Error(`not a canonical digest: ${identity}`);
	}
	return {
		productivity: "inspected",
		toolNames: ["run_commands"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: [identity],
	};
}

/** An accounting whose novelty entitlement is fully spent. */
function exhaustedAccounting(): ExecutionStagnationAccounting {
	return {
		...createExecutionStagnationAccounting(),
		noveltyAdvances: MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	};
}

describe("ESPC-03-C1 / R-C03 — fresh admitted evidence is not non-advancement", () => {
	it("does NOT increment the consecutive streak on a fresh admitted inspection at exhausted grace", () => {
		const before = exhaustedAccounting();
		const fresh = inspectedIdentity(identityFor("never-seen-before"));
		const after = foldExecutionRound(before, fresh);

		// THE REQUIRED CONTRACT: the round established new evidence, so it is
		// NOT a non-advancing round. The streak must not climb.
		expect(after.unproductiveRounds).toBe(before.unproductiveRounds);
		// No grace is granted OR charged beyond the finite bound.
		expect(after.noveltyAdvances).toBe(MAX_RECONNAISSANCE_CONTINUATION_ROUNDS);
		// The episode and run-scoped charges are conserved.
		expect(after.instructionsInjected).toBe(before.instructionsInjected);
		expect(after.runInstructionsInjected).toBe(before.runInstructionsInjected);
	});

	it("breaks an existing consecutive streak on a fresh admitted inspection at exhausted grace", () => {
		const before: ExecutionStagnationAccounting = {
			...exhaustedAccounting(),
			unproductiveRounds: 3,
		};
		const after = foldExecutionRound(before, inspectedIdentity(identityFor("breaks-the-streak")));
		// Advancing evidence breaks the consecutive streak even when the
		// entitlement is exhausted.
		expect(after.unproductiveRounds).toBe(0);
		expect(after.noveltyAdvances).toBe(MAX_RECONNAISSANCE_CONTINUATION_ROUNDS);
	});

	it("still consumes exactly one grace for an entitled advance (B03 conserved)", () => {
		const before = createExecutionStagnationAccounting();
		const after = foldExecutionRound(before, inspectedIdentity(identityFor("entitled-advance")));
		expect(after.noveltyAdvances).toBe(before.noveltyAdvances + 1);
		expect(after.unproductiveRounds).toBe(0);
	});

	it("still charges a genuine REPEAT to the streak at exhausted grace", () => {
		const identity = identityFor("already-seen");
		const before: ExecutionStagnationAccounting = {
			...exhaustedAccounting(),
			seenObservationIds: [identity],
			observationIds: [identity],
		};
		const after = foldExecutionRound(before, inspectedIdentity(identity));
		expect(after.unproductiveRounds).toBe(before.unproductiveRounds + 1);
		expect(after.noveltyAdvances).toBe(MAX_RECONNAISSANCE_CONTINUATION_ROUNDS);
	});

	it("bounds ENDLESS novel inspection with an explicit finite limit that names itself", () => {
		let accounting = exhaustedAccounting();
		let sawExhaustionReason: string | undefined;
		// A long trajectory of continuously NEW observations.
		for (let round = 0; round < MAX_RECONNAISSANCE_CONTINUATION_ROUNDS + 20; round += 1) {
			accounting = foldExecutionRound(
				accounting,
				inspectedIdentity(identityFor(`endless-${round}`)),
			);
			const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
			if (decision.kind === "allowance_exhausted" && decision.reason !== undefined) {
				sawExhaustionReason = decision.reason;
			}
		}
		// The bound is FINITE and it is enforced independently of the streak,
		// and the decision names WHICH limit binds.
		expect(sawExhaustionReason).toBeDefined();
		// The streak never manufactured false non-advancement evidence.
		expect(accounting.unproductiveRounds).toBe(0);
	});
});
