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

import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	type ExecutionRoundObservation,
	foldExecutionRound,
	isCanonicalObservationDigest,
	readVerifiedObservationFact,
	readVerifiedObservationIdentities,
	resolveObservationNoveltyAllowance,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "./execution-stagnation";

/** The PRODUCTION policy (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/**
 * A CANONICAL SHA-256 hex digest.
 *
 * SEP-01-C01 (P1-04): the observation identity reader now enforces the
 * producer's own digest contract at the trusted boundary, so a witness that
 * exercises the reader must use a well-formed identity.
 */
const CANONICAL_DIGEST_A =
	"ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb";

/** A SECOND canonical digest, distinct from {@link CANONICAL_DIGEST_A}. */
const CANONICAL_DIGEST_B =
	"3e23e8160039594a33894f6564e1b1348bbd7a0088d42c4acb73eeaed59c009d";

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
		accounting = foldExecutionRound(accounting, observation);
	}
	return accounting;
}

describe("SEP-01-C01 P0-04 — productivity and failure precedence", () => {
	it("RED: a FAILED round with a novel observation does NOT reset the streak", () => {
		// ESPC-02: the FIRST trusted observation of a run now establishes
		// new evidence, so the seed observation is an ADVANCE. The streak is
		// therefore established by a round that produced NO observation fact
		// (a fact-less inspection), which is the case that is genuinely
		// charged.
		const before = foldAll([
			round("inspected", ["seed"]),
			round("inspected"),
		]);
		expect(before.unproductiveRounds).toBe(1);

		// A FAILED round that also carries an otherwise-eligible NOVEL
		// observation. The incumbent verdict is "failed": the experiment ran
		// and failed. A novel observation must NOT override that verdict.
		const after = foldAll([
			round("inspected", ["seed"]),
			round("inspected"),
			round("failed", ["novel-in-a-failed-round"]),
		]);
		expect(after.unproductiveRounds).toBe(2);
		// No reconnaissance grace was consumed by the failed round.
		expect(after.noveltyAdvances).toBe(before.noveltyAdvances);
	});

	it("a failed round never consumes the novelty allowance", () => {
		// ESPC-02: the first trusted observation advances (one grace), so the
		// FACT-LEVEL claim is that the FAILED rounds consume NOTHING beyond
		// that first, genuinely-new observation.
		const seeded = foldAll([round("inspected", ["seed"])]);
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("failed", ["novel-1"]),
			round("failed", ["novel-2"]),
			round("failed", ["novel-3"]),
		]);
		expect(accounting.noveltyAdvances).toBe(seeded.noveltyAdvances);
		expect(accounting.unproductiveRounds).toBe(3);
	});

	it("an IDLE round with a novel observation does not reset the streak", () => {
		// An idle round established no observation and made no progress; the
		// novelty treatment does not apply to it.
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("idle", ["novel-in-an-idle-round"]),
		]);
		expect(accounting.unproductiveRounds).toBe(1);
		expect(accounting.noveltyAdvances).toBe(1);
	});

	it("a round with NO observation is charged to the streak", () => {
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("inspected"),
		]);
		expect(accounting.unproductiveRounds).toBe(1);
		expect(accounting.noveltyAdvances).toBe(1);
	});

	it("the incumbent PRODUCIVE verdicts still reset the streak and resolve the episode", () => {
		for (const productivity of ["edited", "executed", "awaiting"] as const) {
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
		//
		// ESPC-02: the first trusted observation of the run now advances too,
		// so both folds are advances: the streak stays at 0 and TWO graces
		// are consumed (one per advancing round).
		const accounting = foldAll([
			round("inspected", ["seed"]),
			round("inspected", ["novel"]),
		]);
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(2);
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

	it("P1-04: a NON-CANONICAL identity establishes NOTHING", () => {
		// THE DIGEST CONTRACT, ENFORCED AT THE TRUSTED BOUNDARY.
		//
		// The predecessor accepted ANY nonempty string as an observation
		// identity. But digest INEQUALITY is the discriminator the whole
		// mechanism rests on, so an identity that is not a well-formed
		// SHA-256 hex digest cannot establish that two observations differ
		// or that they match.
		//
		// Every one of these is a NONEMPTY STRING that the predecessor
		// accepted and that now establishes NOTHING.
		const rejected: readonly unknown[] = [
			// Not 64 characters.
			"claimed-observation",
			"a".repeat(63),
			"a".repeat(65),
			// Not lowercase hexadecimal.
			"A".repeat(64),
			`${"a".repeat(63)}Z`,
			`${"a".repeat(63)}-`,
			// Whitespace-padded but otherwise digest-shaped.
			` ${"a".repeat(64)}`,
			// A digest of the WRONG algorithm's shape.
			"a".repeat(32),
			"a".repeat(128),
		];
		for (const identity of rejected) {
			expect(
				readVerifiedObservationIdentities({
					observation: { observationId: identity },
				}),
			).toEqual([]);
			expect(
				readVerifiedObservationFact({
					observation: { observationId: identity },
				}),
			).toBeUndefined();
		}

		// The canonical digest IS accepted, and the contract predicate
		// agrees with the reader.
		expect(isCanonicalObservationDigest(CANONICAL_DIGEST_A)).toBe(true);
		expect(
			readVerifiedObservationIdentities({
				observation: { observationId: CANONICAL_DIGEST_A },
			}),
		).toEqual([CANONICAL_DIGEST_A]);
		expect(
			readVerifiedObservationFact({
				observation: { observationId: CANONICAL_DIGEST_A },
			}),
		).toEqual({ observationId: CANONICAL_DIGEST_A });
	});

	it("P1-04: a FAILED operation's observation establishes NOTHING", () => {
		// THE OPERATION-POLARITY RULE.
		//
		// An operation that did not SUCCEED produced no observation, so the
		// fact riding on its envelope asserts nothing. The `success` flag is
		// the production envelope's own polarity field, so this is read by
		// DATA SHAPE, not by a host-specific name.
		const failed = readVerifiedObservationIdentities({
			success: false,
			observation: { observationId: CANONICAL_DIGEST_A },
		});
		expect(failed).toEqual([]);
		expect(
			readVerifiedObservationFact({
				success: false,
				observation: { observationId: CANONICAL_DIGEST_A },
			}),
		).toBeUndefined();

		// A SUCCEEDED operation's observation IS established.
		const succeeded = readVerifiedObservationIdentities({
			success: true,
			observation: { observationId: CANONICAL_DIGEST_A },
		});
		expect(succeeded).toEqual([CANONICAL_DIGEST_A]);
	});

	it("P1-04: a batch's FAILED operations contribute NOTHING while its SUCCEEDED ones are conserved", () => {
		// THE BATCH DIMENSION.
		//
		// The production read and search tools are BATCH tools: one
		// invocation carries one operation result per operation. A batch
		// that mixes a failed operation with successful ones must
		// contribute ONLY the successful operations' identities, and the
		// failed operation's identity must not buy a grace.
		const batch = [
			{
				query: "read:a.ts",
				result: "content of a.ts",
				success: true,
				observation: { observationId: CANONICAL_DIGEST_A },
			},
			{
				query: "read:missing.ts",
				error: "ENOENT",
				success: false,
				// A FAILED operation that nevertheless carries a fact: the
				// fact asserts NOTHING and contributes no identity.
				observation: { observationId: CANONICAL_DIGEST_B },
			},
			{
				query: "read:b.ts",
				result: "content of b.ts",
				success: true,
				observation: { observationId: CANONICAL_DIGEST_B },
			},
		];
		const identities = readVerifiedObservationIdentities(batch);
		// Only the SUCCEEDED operations contribute — and note that the
		// failed operation's identity (CANONICAL_DIGEST_B) is present
		// because the THIRD operation legitimately reported it, not
		// because the second operation did.
		expect(identities).toEqual([CANONICAL_DIGEST_A, CANONICAL_DIGEST_B]);

		// The FAILED operation alone contributes nothing.
		expect(readVerifiedObservationIdentities([batch[1]])).toEqual([]);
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
		//
		// SEP-01-C01 (P1-04): the identity used here is a CANONICAL
		// SHA-256 hex digest, because the reader now enforces the
		// producer's own digest contract at the trusted boundary. A
		// well-formed digest read from an untrusted producer still carries
		// NO AUTHORITY — the authority is what the runtime withholds, and
		// that is established by the producer allow-list above, not by the
		// reader.
		const claimed = readVerifiedObservationIdentities({
			observation: { observationId: CANONICAL_DIGEST_A },
		});
		// The reader itself is shape-based, so the CLAIM is well-formed;
		// the AUTHORITY is what the runtime withholds, and that is
		// established by the producer allow-list above.
		expect(claimed).toEqual([CANONICAL_DIGEST_A]);
	});

	it("a RECOVERY INJECTION advances the episode and run counters exactly once", () => {
		// The injection is the incumbent recovery event: it advances the
		// EPISODE-scoped counter and the RUN-scoped ceiling, and it starts
		// a fresh streak.
		//
		// ESPC-01: the novelty allowance is NOT replenished at the injection
		// boundary. The predecessor reset it there, which made the grace
		// budget grow with the number of corrective instructions the run
		// received and let a long advancing reconnaissance be charged to
		// the stagnation debt in proportion to its own length. The counter
		// is RUN-SCOPED and is conserved here, exactly as it is conserved
		// on every other path.
		//
		// The SAME observation is repeated, so the rounds are charged to the
		// streak rather than recognised as advances, and the streak reaches
		// the incumbent threshold.
		//
		// ESPC-02: the FIRST observation of an identity is new evidence, so
		// the run needs `threshold + 1` folded rounds to reach the threshold
		// (the first advances, the remaining `threshold` are repetitions and
		// are charged in full).
		let accounting = createExecutionStagnationAccounting();
		for (
			let index = 0;
			index < PRODUCTION_POLICY.unproductiveRoundThreshold + 1;
			index += 1
		) {
			accounting = foldExecutionRound(
				accounting,
				round("inspected", ["repeated-observation"]),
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
		// The novelty allowance is CONSERVED at the injection boundary.
		expect(applied.noveltyAdvances).toBe(accounting.noveltyAdvances);
	});
});
