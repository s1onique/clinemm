/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the W1 RED/GREEN
 * witnesses for the CORRECTED canonical accounting.
 *
 * These exercise the REAL canonical accounting module at the REAL seam with
 * REPRESENTATIVE provider payloads taken from the contracts already visible in
 * this repository. They are the decisive executable evidence for the corrected
 * accounting semantics.
 *
 * THE SIX REQUIRED CASES
 * ----------------------
 *   A. Disjoint U=100, R=800, W=unknown, NO independent total → share UNAVAILABLE.
 *   B. Independent inclusive total=1000, R=800, W=unknown → share 80%;
 *      U unknown unless the provider contract establishes it.
 *   C. Contradictory partition → NO share.
 *   D. Local expert-cache / full-response-cache observation → NO contribution to
 *      the provider prompt-cache share.
 *   E. Valid observation + invalid observation → TRUTHFUL PARTIAL coverage.
 *   F. Duplicate valid receipt → ONE contribution and COMPLETE accounting for the
 *      deduplicated population.
 */
import { describe, expect, it } from "vitest"

import {
	aggregateSessionCacheAccounting,
	computeCacheReadShare,
	normalizeCacheAccounting,
	type CacheAccountingAttempt,
} from "./cache-economics-accounting"

describe("CE-01-C01 case A — a DISJOINT partition with an UNKNOWN cache write has NO established denominator", () => {
	it("does not derive an inclusive total from a DISJOINT partition whose write count is unknown", () => {
		// U=100, R=800, W=unknown. The provider reports its OWN uncached bucket
		// (DISJOINT), so the total IS established: 100 + 800 + unknown-write.
		// Without the write count the inclusive total is NOT established, so
		// there is NO denominator and therefore NO share.
		const accounting = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: undefined,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: undefined,
				reportedUncachedInputTokens: 100,
			},
		})
		// The DISJOINT partition cannot sum to a total that is not established.
		expect(accounting.totalInputTokens).toBeUndefined()
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("does not silently turn a missing cache write into a zero in a derived total", () => {
		// The producer seam publishes DISJOINT buckets; when the write bucket is
		// ABSENT the derived inclusive total must not absorb it as zero.
		const accounting = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: undefined,
				reportedUncachedInputTokens: 100,
			},
		})
		expect(accounting.cacheWriteInputTokens).toBeUndefined()
		expect(accounting.source.cacheWriteInputTokens).toBe("UNKNOWN")
		expect(accounting.totalInputTokens).toBeUndefined()
	})

	it("rejects a DISJOINT partition that does not sum, and yields no share", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1_000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
				reportedUncachedInputTokens: 50,
			},
		})
		expect(accounting.anomalies.map((a) => a.kind)).toContain("PARTITION_DOES_NOT_SUM")
		expect(accounting.cacheAvailability).toBe("CONTRADICTORY")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})
})


describe("CE-01-C01 case B — an INDEPENDENT inclusive total establishes the denominator", () => {
	it("publishes the 80% share and keeps the ordinary uncached count unknown", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: {
				totalInputTokens: 1_000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: undefined,
			},
		})
		expect(computeCacheReadShare(accounting).share).toBeCloseTo(0.8, 10)
		// The ordinary uncached bucket is NOT established by an INCLUSIVE
		// contract with an unknown write count: the inclusive total contains the
		// writes, so total - read = non-read (which ALSO contains the writes).
		expect(accounting.cacheWriteInputTokens).toBeUndefined()
		expect(accounting.source.cacheWriteInputTokens).toBe("UNKNOWN")
		expect(accounting.nonReadInputTokens).toBe(200)
		expect(accounting.source.nonReadInputTokens).toBe("DERIVED")
	})
})

describe("CE-01-C01 case C — a contradictory partition yields no share", () => {
	it("rejects cache reads that exceed the total input", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 1_200 },
		})
		expect(accounting.cacheAvailability).toBe("CONTRADICTORY")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("rejects a DISJOINT partition that does not sum to the reported total", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1_000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
				reportedUncachedInputTokens: 50,
			},
		})
		expect(accounting.anomalies.map((a) => a.kind)).toContain("PARTITION_DOES_NOT_SUM")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})
})

describe("CE-01-C01 case D — non-prompt-cache mechanisms contribute nothing to the prompt-cache share", () => {
	it("excludes a local GPU expert-cache observation", () => {
		const accounting = normalizeCacheAccounting({
			mechanism: "LOCAL_GPU_EXPERT_CACHE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		expect(accounting.cacheAvailability).toBe("LIVE_UNOBSERVABLE")
		expect(accounting.anomalies.map((a) => a.kind)).toContain(
			"LOCAL_MECHANISM_WITH_PROMPT_CACHE_COUNTERS",
		)
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("excludes a local prefix-cache reuse observation", () => {
		const accounting = normalizeCacheAccounting({
			mechanism: "LOCAL_PREFIX_CACHE_REUSE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		expect(accounting.cacheAvailability).toBe("LIVE_UNOBSERVABLE")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("excludes a full-response cache hit from the provider prompt-cache share", () => {
		const accounting = normalizeCacheAccounting({
			mechanism: "FULL_RESPONSE_CACHE_HIT",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		expect(accounting.mechanism).toBe("FULL_RESPONSE_CACHE_HIT")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("keeps a non-prompt-cache observation out of the session aggregate", () => {
		const local: CacheAccountingAttempt = {
			receiptId: "r-local",
			accounting: normalizeCacheAccounting({
				mechanism: "LOCAL_GPU_EXPERT_CACHE",
				counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
			}),
		}
		const session = aggregateSessionCacheAccounting([local])
		expect(session.totalCacheReadInputTokens).toBe(0)
		expect(session.totalInputTokens).toBe(0)
		expect(session.sessionCacheReadShare).toBeUndefined()
	})
})

describe("CE-01-C01 case E — a valid observation beside an invalid one gives truthful partial coverage", () => {
	const valid: CacheAccountingAttempt = {
		receiptId: "r-valid",
		accounting: normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		}),
	}
	const invalid: CacheAccountingAttempt = {
		receiptId: "r-invalid",
		accounting: normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 1_200 },
		}),
	}

	it("keeps the aggregate PARTIAL and excludes the invalid attempt", () => {
		const session = aggregateSessionCacheAccounting([valid, invalid])
		expect(session.coverage).toBe("PARTIAL")
		expect(session.availability).toBe("PARTIAL")
		expect(session.totalCacheReadInputTokens).toBe(800)
		expect(session.totalInputTokens).toBe(1_000)
		expect(session.sessionCacheReadShare).toBeCloseTo(0.8, 10)
		// The invalid attempt is NOT counted as a known measurement.
		expect(session.attemptsWithKnownCacheAccounting).toBe(1)
		expect(session.attemptsWithoutKnownCacheAccounting).toBe(1)
	})
})

describe("CE-01-C01 case F — a duplicate valid receipt contributes once and the deduplicated population is complete", () => {
	const attempt = (receiptId: string): CacheAccountingAttempt => ({
		receiptId,
		accounting: normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		}),
	})

	it("counts the duplicate once", () => {
		const session = aggregateSessionCacheAccounting([attempt("r1"), attempt("r1")])
		expect(session.totalCacheReadInputTokens).toBe(800)
		expect(session.totalInputTokens).toBe(1_000)
		expect(session.anomalies.map((a) => a.kind)).toContain("DUPLICATE_RECEIPT")
	})

	it("reports COMPLETE coverage for the deduplicated population", () => {
		const session = aggregateSessionCacheAccounting([attempt("r1"), attempt("r1")])
		// The duplicate is ONE usage: the population it represents is fully
		// accounted for, so the coverage is COMPLETE, not PARTIAL.
		expect(session.coverage).toBe("COMPLETE")
		expect(session.availability).toBe("AVAILABLE")
		expect(session.attemptsWithKnownCacheAccounting).toBe(1)
		expect(session.attemptsWithoutKnownCacheAccounting).toBe(0)
	})
})

