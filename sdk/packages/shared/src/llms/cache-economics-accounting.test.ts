/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the W1 executable witnesses.
 *
 * These exercise the REAL canonical accounting module with REPRESENTATIVE
 * provider payloads taken from the contracts already visible in this
 * repository. They are the decisive executable evidence for the accounting
 * semantics, and they cover the adversarial witnesses the ACT enumerates.
 */
import { describe, expect, it } from "vitest"

import {
	aggregateSessionCacheAccounting,
	computeCacheEconomics,
	computeCacheReadShare,
	deriveInputAccountingSemantics,
	formatCompactCacheHeader,
	formatCompactTokenCount,
	normalizeCacheAccounting,
	type CacheAccountingAttempt,
	type CachePricingRates,
} from "./cache-economics-accounting"

const ANTHROPIC_RATES: CachePricingRates = {
	uncachedInputRate: 3,
	cacheReadRate: 0.3,
	cacheWriteRate: 3.75,
	outputRate: 15,
	currency: "USD",
	pricingSource: "test-pricing-snapshot",
}

describe("CE-01 W1 — provider accounting semantics", () => {
	it("derives DISJOINT only when the provider reports its own uncached bucket", () => {
		expect(
			deriveInputAccountingSemantics({ noCacheTokens: 120, cacheReadTokens: 880 }),
		).toBe("DISJOINT")
		expect(deriveInputAccountingSemantics({ cacheReadTokens: 880 })).toBe("INCLUSIVE")
		expect(deriveInputAccountingSemantics({})).toBe("INCLUSIVE_NO_CACHE_READS")
	})

	it("normalizes an Anthropic DISJOINT payload", () => {
		const a = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
				reportedUncachedInputTokens: 100,
			},
		})
		expect(a.semantics).toBe("DISJOINT")
		expect(a.cacheReadInputTokens).toBe(800)
		expect(a.cacheWriteInputTokens).toBe(100)
		expect(a.ordinaryUncachedInputTokens).toBe(100)
		expect(a.nonReadInputTokens).toBe(200)
		expect(a.source.ordinaryUncachedInputTokens).toBe("OBSERVED")
		expect(a.anomalies).toHaveLength(0)
	})

	it("normalizes an OpenAI-compatible INCLUSIVE payload without double subtraction", () => {
		const a = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1000, cacheReadInputTokens: 800 },
		})
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): with the
		// cache-write count UNKNOWN, the ordinary uncached bucket is NOT
		// established: `total - cacheRead` is the NON-READ remainder, which
		// still contains the unreported cache writes. Publishing it as the
		// ordinary uncached bucket would absorb the unreported writes as
		// zero.
		expect(a.ordinaryUncachedInputTokens).toBeUndefined()
		expect(a.nonReadInputTokens).toBe(200)
		expect(a.source.ordinaryUncachedInputTokens).toBe("UNKNOWN")
		expect(a.source.nonReadInputTokens).toBe("DERIVED")
		// The cache reads were subtracted EXACTLY ONCE.
		expect(a.nonReadInputTokens! + a.cacheReadInputTokens!).toBe(a.totalInputTokens!)
	})

	it("derives the ordinary uncached bucket when the cache-write count is KNOWN", () => {
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): with the
		// cache-write count known, the provider contract establishes the
		// categories as mutually exclusive, so:
		//
		//     ordinaryUncached = total - cacheRead - cacheWrite
		const a = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: {
				totalInputTokens: 1000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
			},
		})
		expect(a.ordinaryUncachedInputTokens).toBe(100)
		expect(a.nonReadInputTokens).toBe(200)
		expect(a.source.ordinaryUncachedInputTokens).toBe("DERIVED")
		expect(a.anomalies).toHaveLength(0)
	})

	it("rejects a CONTRADICTORY INCLUSIVE partition", () => {
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): a
		// partition that does not sum is rejected outright — no share, no
		// cost, never a plausible but false percentage.
		const a = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: {
				totalInputTokens: 1000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
				reportedUncachedInputTokens: 200,
			},
		})
		expect(a.cacheAvailability).toBe("CONTRADICTORY")
		expect(a.anomalies.map((x) => x.kind)).toContain("PARTITION_DOES_NOT_SUM")
		expect(computeCacheReadShare(a).share).toBeUndefined()
	})

	it("keeps an unreported cache-read counter UNKNOWN rather than zero", () => {
		const a = normalizeCacheAccounting({
			counters: { totalInputTokens: 1000 },
		})
		expect(a.cacheReadInputTokens).toBeUndefined()
		expect(a.cacheAvailability).toBe("PROVIDER_UNAVAILABLE")
		expect(computeCacheReadShare(a).share).toBeUndefined()
	})

	it("distinguishes a genuinely measured zero from an unknown", () => {
		const a = normalizeCacheAccounting({
			counters: {
				totalInputTokens: 1000,
				cacheReadInputTokens: 0,
				cacheWriteInputTokens: 0,
			},
		})
		expect(a.cacheAvailability).toBe("MEASURED_ZERO")
		expect(computeCacheReadShare(a).share).toBe(0)
	})

	it("never infers a cache-write count", () => {
		const a = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1000, cacheReadInputTokens: 800 },
		})
		expect(a.cacheWriteInputTokens).toBeUndefined()
		expect(a.source.cacheWriteInputTokens).toBe("UNKNOWN")
	})

	it("rejects cache reads that exceed the total input", () => {
		const a = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1000, cacheReadInputTokens: 1200 },
		})
		expect(a.cacheAvailability).toBe("CONTRADICTORY")
		expect(a.anomalies.map((x) => x.kind)).toContain("CACHE_READS_EXCEED_TOTAL_INPUT")
		// No plausible but false percentage.
		expect(computeCacheReadShare(a).share).toBeUndefined()
	})

	it("reports a DISJOINT partition that does not sum", () => {
		const a = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1000,
				cacheReadInputTokens: 800,
				cacheWriteInputTokens: 100,
				reportedUncachedInputTokens: 50,
			},
		})
		expect(a.anomalies.map((x) => x.kind)).toContain("PARTITION_DOES_NOT_SUM")
	})

	it("rejects a negative counter", () => {
		const a = normalizeCacheAccounting({
			counters: { totalInputTokens: -5, cacheReadInputTokens: 10 },
		})
		expect(a.anomalies.map((x) => x.kind)).toContain("NEGATIVE_COUNTER")
		expect(a.totalInputTokens).toBeUndefined()
	})

	it("keeps local cache metrics out of the prompt-cache accounting", () => {
		const a = normalizeCacheAccounting({
			mechanism: "LOCAL_PREFIX_CACHE_REUSE",
			counters: { totalInputTokens: 1000, cacheReadInputTokens: 800 },
		})
		expect(a.cacheAvailability).toBe("LIVE_UNOBSERVABLE")
		expect(a.anomalies.map((x) => x.kind)).toContain(
			"LOCAL_MECHANISM_WITH_PROMPT_CACHE_COUNTERS",
		)
	})

	it("gives a zero-token request no defined share", () => {
		const a = normalizeCacheAccounting({
			counters: { totalInputTokens: 0, cacheReadInputTokens: 0 },
		})
		expect(computeCacheReadShare(a).share).toBeUndefined()
	})
})

describe("CE-01 W1 — session aggregation", () => {
	const attempt = (
		receiptId: string,
		total: number,
		read: number,
	): CacheAccountingAttempt => ({
		receiptId,
		accounting: normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: total, cacheReadInputTokens: read },
		}),
	})

	it("weights the session share by tokens, not by averaging percentages", () => {
		// 10% on 1 000 tokens and 90% on 100 000 tokens.
		// The arithmetic mean of the two percentages is 50%.
		// The token-weighted share is (100 + 90 000) / 101 000.
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 100),
			attempt("r2", 100_000, 90_000),
		])
		expect(session.sessionCacheReadShare).toBeCloseTo(90_100 / 101_000, 10)
		expect(session.sessionCacheReadShare).not.toBeCloseTo(0.5, 3)
	})

	it("counts a duplicate receipt once", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 800),
			attempt("r1", 1_000, 800),
		])
		expect(session.totalCacheReadInputTokens).toBe(800)
		expect(session.totalInputTokens).toBe(1_000)
		expect(session.anomalies.map((x) => x.kind)).toContain("DUPLICATE_RECEIPT")
	})

	it("keeps a retried attempt with a distinct receipt visible", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 800),
			attempt("r2", 1_000, 800),
		])
		expect(session.totalCacheReadInputTokens).toBe(1_600)
		expect(session.totalInputTokens).toBe(2_000)
		expect(session.anomalies).toHaveLength(0)
	})

	it("reports partial coverage when an attempt has no known cache accounting", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 800),
			{
				receiptId: "r2",
				accounting: normalizeCacheAccounting({ counters: { totalInputTokens: 2_000 } }),
			},
		])
		expect(session.coverage).toBe("PARTIAL")
		expect(session.attemptsWithKnownCacheAccounting).toBe(1)
		expect(session.attemptsWithoutKnownCacheAccounting).toBe(1)
		expect(session.attemptsWithKnownInputTokens).toBe(2)
		// The unknown attempt is EXCLUDED from the numerator and denominator.
		expect(session.totalInputTokens).toBe(1_000)
	})

	it("reports an unavailable aggregate when nothing is known", () => {
		const session = aggregateSessionCacheAccounting([
			{
				receiptId: "r1",
				accounting: normalizeCacheAccounting({ counters: { totalInputTokens: 100 } }),
			},
		])
		expect(session.sessionCacheReadShare).toBeUndefined()
		expect(session.availability).toBe("PROVIDER_UNAVAILABLE")
	})
})

describe("CE-01 W1 — economics", () => {
	it("computes the input cost from the disjoint categories", () => {
		const a = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1_000_000,
				cacheReadInputTokens: 800_000,
				cacheWriteInputTokens: 100_000,
				reportedUncachedInputTokens: 100_000,
			},
		})
		const economics = computeCacheEconomics(a, ANTHROPIC_RATES)
		// 100 000 × $3 + 800 000 × $0.30 + 100 000 × $3.75 per million
		expect(economics.observedInputCost).toBeCloseTo(
			0.1 * 3 + 0.8 * 0.3 + 0.1 * 3.75,
			10,
		)
		expect(economics.hypotheticalNoCacheInputCost).toBeCloseTo(1 * 3, 10)
		expect(economics.estimatedNetCacheBenefit).toBeCloseTo(
			3 - (0.3 + 0.24 + 0.375),
			10,
		)
		expect(economics.provenance).toBe("ESTIMATED_FROM_PRICING")
	})

	it("preserves a NEGATIVE net benefit when the cache write costs more", () => {
		// 900 000 written, 100 000 read, 0 uncached.
		const a = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1_000_000,
				cacheReadInputTokens: 100_000,
				cacheWriteInputTokens: 900_000,
				reportedUncachedInputTokens: 0,
			},
		})
		const economics = computeCacheEconomics(a, ANTHROPIC_RATES)
		expect(economics.estimatedNetCacheBenefit).toBeLessThan(0)
	})

	it("prefers the provider-reported cost over an estimate", () => {
		const a = normalizeCacheAccounting({
			counters: {
				totalInputTokens: 1_000,
				cacheReadInputTokens: 800,
				providerReportedCost: 0.123,
			},
		})
		const economics = computeCacheEconomics(a, ANTHROPIC_RATES)
		expect(economics.observedTotalCost).toBe(0.123)
		expect(economics.provenance).toBe("PROVIDER_REPORTED")
	})

	it("does not fabricate an input cost when a category is unknown", () => {
		const a = normalizeCacheAccounting({
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		const economics = computeCacheEconomics(a, ANTHROPIC_RATES)
		expect(economics.observedInputCost).toBeUndefined()
		expect(economics.estimatedNetCacheBenefit).toBeUndefined()
	})
})

describe("CE-01 W1 — compact header formatting", () => {
	it("formats the compact token counts", () => {
		expect(formatCompactTokenCount(758_123)).toBe("758K")
		expect(formatCompactTokenCount(127_456)).toBe("127K")
		expect(formatCompactTokenCount(0)).toBe("0")
		expect(formatCompactTokenCount(undefined)).toBe("—")
	})

	it("renders the complete aggregate", () => {
		const session = aggregateSessionCacheAccounting([
			{
				receiptId: "r1",
				accounting: normalizeCacheAccounting({
					semantics: "DISJOINT",
					counters: {
						totalInputTokens: 884_288,
						cacheReadInputTokens: 757_568,
						cacheWriteInputTokens: 0,
						reportedUncachedInputTokens: 126_720,
					},
				}),
			},
		])
		const header = formatCompactCacheHeader(session)
		expect(header.text).toBe("Cache 85.7% · R 758K · U 127K · W 0")
		expect(header.coverage).toBe("COMPLETE")
	})

	it("renders an unavailable aggregate as unavailable", () => {
		const session = aggregateSessionCacheAccounting([])
		const header = formatCompactCacheHeader(session)
		expect(header.text).toBe("Cache —")
		expect(header.coverage).toBe("UNAVAILABLE")
	})

	it("marks a partial aggregate and keeps an unknown uncached bucket unavailable", () => {
		const session = aggregateSessionCacheAccounting([
			{
				receiptId: "r1",
				accounting: normalizeCacheAccounting({
					semantics: "INCLUSIVE",
					counters: { totalInputTokens: 1_000, cacheReadInputTokens: 857 },
				}),
			},
			{
				receiptId: "r2",
				accounting: normalizeCacheAccounting({ counters: { totalInputTokens: 2_000 } }),
			},
		])
		const header = formatCompactCacheHeader(session)
		expect(header.text).toBe("Cache 85.7%* · R 857 · U — · W —")
		expect(header.coverage).toBe("PARTIAL")
	})

	it("separates the last attempt share from the session aggregate", () => {
		const first = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 100 },
		})
		const second = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 900 },
		})
		const session = aggregateSessionCacheAccounting([
			{ receiptId: "r1", accounting: first },
			{ receiptId: "r2", accounting: second },
		])
		const header = formatCompactCacheHeader(session, second)
		expect(header.share).toBeCloseTo(0.5, 10)
		expect(header.lastAttemptShare).toBeCloseTo(0.9, 10)
	})
})
