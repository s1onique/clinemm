/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W1) — the MALFORMED
 * INPUT REGRESSION suite for the task-header progress projection.
 *
 * WHAT IS QUALIFIED HERE. The production projection
 * (`deriveTwlProgress`) is a PURE function of the kernel's operator
 * projection. These tests feed it MALFORMED projections — the shapes a
 * broken or truncated kernel publication can take — and pin the honest
 * outcome for each one:
 *
 *   1. A MISSING count must not become a fabricated ZERO: the measurement
 *      is explicitly UNAVAILABLE and no determinate ratio is published.
 *   2. A SETTLEMENT that exceeds the TOTAL must not render as 150%: the
 *      accounting is reported as a defect and no ratio is published. The
 *      invalid value is never CLAMPED into an apparently valid percentage.
 *   3. A NEGATIVE count must not render as -50%: it is invalid accounting,
 *      reported as a defect, and never published as a measurement.
 *   4. INVALID ACCOUNTING that is arithmetically self-consistent (the
 *      conservation check alone cannot see it) must still be DETECTED — the
 *      anomaly detection must not be escapable.
 *
 * THE RED WITNESSES. Each test below was reproduced as a FAILURE against the
 * previous implementation, which:
 *   - replaced an unreadable count with `0` (fabricating a determinate
 *     progress bar from a missing measurement),
 *   - published `settled / total` without validating it (150%),
 *   - published a negative count as a ratio (-50%),
 *   - ran its conservation check only when `total > 0` and never checked a
 *     count's sign, so invalid accounting escaped anomaly detection.
 *
 * These are REAL counterexamples against the production projection — the
 * only thing under test is the production function itself.
 */

import { describe, expect, it } from "vitest"
import type { TWLProjectionJson } from "./elm-bridge"
import { deriveTwlProgress } from "./progress-projection"

/** A well-formed kernel projection, used as the base of every counterexample. */
function baseProjection(overrides: Partial<TWLProjectionJson> = {}): TWLProjectionJson {
	return {
		schemaVersion: 1,
		sessionId: "session-malformed",
		taskId: "task-malformed",
		revision: 7,
		activeObjective: "deliver the report",
		verifiedCount: 1,
		attestedCount: 1,
		withdrawnCount: 0,
		decomposedCount: 0,
		totalCount: 4,
		roundsUsed: 1,
		roundLimit: 8,
		completionPolicy: "host_verification_only",
		outstandingCount: 2,
		blockedCount: 0,
		currentItem: "child",
		currentCheckpoint: null,
		suspended: false,
		terminal: null,
		mandatoryOutstanding: ["a", "b"],
		...overrides,
	}
}

/** The numeric value of a measurement, or `null` when it is unavailable. */
function countOf(measurement: { readonly status: "known" | "unavailable"; readonly value?: number }): number | null {
	return measurement.status === "known" ? (measurement.value ?? null) : null
}

/** How many times the RULE-6 aggregate-feasibility diagnostic appears. */
function ruleSixCount(anomalies: readonly string[]): number {
	return anomalies.filter((code) => code === "obligation_counts_do_not_conserve").length
}

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W1) / malformed input", () => {
	it("W1-R1: a MISSING verified count is UNAVAILABLE, never a fabricated zero and never a determinate ratio", () => {
		const projection = baseProjection()
		// A truncated / broken kernel publication: the verified count is
		// simply not there.
		delete (projection as Partial<TWLProjectionJson>).verifiedCount
		const progress = deriveTwlProgress(projection)
		// The measurement is explicitly unavailable, carrying the reason.
		expect(progress.obligations.verified.status).toBe("unavailable")
		expect(countOf(progress.obligations.verified)).toBeNull()
		// The settlement cannot be computed either — it is NOT published as
		// a determinate ratio built on a fabricated zero.
		expect(progress.settlement.status).toBe("unavailable")
		// The defect is reported.
		expect(progress.anomalies).toContain("verified_count_unreadable")
	})

	it("W1-R2: a settlement that EXCEEDS the total is a defect, never a 150% bar", () => {
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 3, attestedCount: 0, withdrawnCount: 0, outstandingCount: 0, totalCount: 2 }),
		)
		// The over-full settlement is reported as a defect...
		expect(progress.anomalies).toContain("settlement_exceeds_total")
		// ...and NO determinate ratio is published. The invalid value is
		// never clamped into an apparently valid percentage.
		expect(progress.settlement.status).toBe("unavailable")
		if (progress.settlement.status === "known") {
			expect(progress.settlement.percent).toBeLessThanOrEqual(100)
		}
	})

	it("W1-R3: a NEGATIVE count is invalid accounting, never a -50% bar", () => {
		const progress = deriveTwlProgress(baseProjection({ verifiedCount: -1, attestedCount: 0 }))
		// The negative count is not a measurement.
		expect(progress.obligations.verified.status).toBe("unavailable")
		expect(countOf(progress.obligations.verified)).toBeNull()
		// It is reported as a defect...
		expect(progress.anomalies).toContain("verified_count_unreadable:negative")
		// ...and no determinate ratio is published over it.
		expect(progress.settlement.status).toBe("unavailable")
	})

	it("W1-R4: invalid accounting that the conservation check alone CANNOT see is still DETECTED", () => {
		// The buckets are arithmetically self-consistent
		// (-2 + 0 + 7 === 5), so a pure conservation check passes them. The
		// accounting is nevertheless invalid: a count is negative. The
		// anomaly detection must not be escapable.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: -2, attestedCount: 0, withdrawnCount: 0, outstandingCount: 7, totalCount: 5 }),
		)
		expect(progress.anomalies.length).toBeGreaterThan(0)
		expect(progress.anomalies).toContain("verified_count_unreadable:negative")
		// And it is never published as apparently valid progress.
		expect(progress.settlement.status).toBe("unavailable")
	})

	it("W1-R5: a total of zero is an unavailable measurement, never a 0% bar", () => {
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 0, attestedCount: 0, withdrawnCount: 0, outstandingCount: 0, totalCount: 0 }),
		)
		// 0/0 is not a fraction: there is nothing to be a fraction of.
		expect(progress.settlement.status).toBe("unavailable")
		if (progress.settlement.status === "unavailable") {
			expect(progress.settlement.reason).toBe("no_obligations")
		}
	})

	it("W1-R6: a well-formed projection still publishes a determinate settlement", () => {
		// The counterexamples above must not degrade the HONEST case: a
		// conserving, non-negative projection still publishes a ratio.
		const progress = deriveTwlProgress(baseProjection())
		expect(progress.anomalies).toEqual([])
		expect(progress.settlement.status).toBe("known")
		if (progress.settlement.status === "known") {
			expect(progress.settlement.ratio).toBe(0.5)
			expect(progress.settlement.percent).toBe(50)
		}
	})

	it("W1-R7: an UNAVAILABLE AUTHORITY never publishes a known settlement", () => {
		// A missing revision means the committed model could not be read at
		// all: there is nothing to measure. The counts may still be readable,
		// but a ratio derived from an unreadable model would be a
		// fabrication, not an observation.
		const projection = baseProjection()
		delete (projection as Partial<TWLProjectionJson>).revision
		const progress = deriveTwlProgress(projection)
		expect(progress.authority).toBe("unavailable")
		// The settlement is explicitly refused, never published as known.
		expect(progress.settlement.status).toBe("unavailable")
		if (progress.settlement.status === "unavailable") {
			expect(progress.settlement.reason).toBe("authority_unavailable")
		}
	})

	it("W1-R8: a well-formed projection over a readable model still publishes a determinate settlement", () => {
		// The authority gate must not be over-broad: a readable model with
		// conserving accounting still publishes its ratio.
		const progress = deriveTwlProgress(baseProjection())
		expect(progress.authority).toBe("available")
		expect(progress.settlement.status).toBe("known")
	})
})

describe("ACT-CLINEMM-TWLP-01-C1 / rule 6 aggregate-feasibility cardinality", () => {
	it("C1-Q03a: a FEASIBLE OVERLAP (D + O > N, each bucket bounded) raises NO rule-6 anomaly", () => {
		// settled = 1 + 1 = 2, withdrawn = 0 => D = 2; O = 3; N = 4.
		// D <= N, O <= N and D + O = 5 >= N: the buckets overlap legitimately.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 1, attestedCount: 1, withdrawnCount: 0, outstandingCount: 3, totalCount: 4 }),
		)
		expect(ruleSixCount(progress.anomalies)).toBe(0)
		expect(progress.anomalies).toEqual([])
		expect(progress.settlement.status).toBe("known")
		if (progress.settlement.status === "known") {
			expect(progress.settlement.ratio).toBe(0.5)
		}
	})

	it("C1-Q03b (dispositions > N): the rule-6 diagnostic is emitted exactly once", () => {
		// settled = 3 + 2 = 5 > total 4; outstanding 1 is bounded.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 3, attestedCount: 2, withdrawnCount: 0, outstandingCount: 1, totalCount: 4 }),
		)
		expect(ruleSixCount(progress.anomalies)).toBe(1)
	})

	it("C1-Q03b (outstanding > N): the rule-6 diagnostic is emitted exactly once", () => {
		// settled = 2 <= total 4; outstanding 5 > total 4.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 1, attestedCount: 1, withdrawnCount: 0, outstandingCount: 5, totalCount: 4 }),
		)
		expect(ruleSixCount(progress.anomalies)).toBe(1)
	})

	it("C1-Q03b (D + O < N): the rule-6 diagnostic is emitted exactly once", () => {
		// settled = 2, withdrawn = 0 => D = 2; O = 1; N = 4; D + O = 3 < 4.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 1, attestedCount: 1, withdrawnCount: 0, outstandingCount: 1, totalCount: 4 }),
		)
		expect(ruleSixCount(progress.anomalies)).toBe(1)
	})

	it("C1-Q03c: TWO aggregate bounds violated at once emit the rule-6 code EXACTLY ONCE", () => {
		// dispositions = 3 + 2 = 5 > total 4 AND outstanding = 5 > total 4. The
		// pre-C1 implementation pushed the SAME code from two separate branches;
		// the corrected implementation emits it once.
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 3, attestedCount: 2, withdrawnCount: 0, outstandingCount: 5, totalCount: 4 }),
		)
		expect(ruleSixCount(progress.anomalies)).toBe(1)
	})

	it("C1-Q03d: exactly partitioned valid counts keep the rule-6 anomaly ABSENT and the measurement valid", () => {
		// settled = 2, withdrawn = 0 => D = 2; O = 2; N = 4; D + O = N.
		const progress = deriveTwlProgress(baseProjection())
		expect(ruleSixCount(progress.anomalies)).toBe(0)
		expect(progress.anomalies).toEqual([])
		expect(progress.settlement.status).toBe("known")
		if (progress.settlement.status === "known") {
			expect(progress.settlement.ratio).toBe(0.5)
			expect(progress.settlement.percent).toBe(50)
		}
	})

	it("C1-Q03e: an unreadable participating count skips rule 6 truthfully (no imputed zero, no false measurement)", () => {
		const projection = baseProjection()
		delete (projection as Partial<TWLProjectionJson>).outstandingCount
		const progress = deriveTwlProgress(projection)
		// Rule 6 does not fire over an UNREADABLE count...
		expect(ruleSixCount(progress.anomalies)).toBe(0)
		// ...the missing count is NEVER imputed as zero...
		expect(progress.obligations.outstanding.status).toBe("unavailable")
		expect(countOf(progress.obligations.outstanding)).toBeNull()
		// ...and no determinate measurement is published over the defect.
		expect(progress.settlement.status).toBe("unavailable")
	})
})
