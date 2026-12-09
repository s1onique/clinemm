/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the W6 RED/GREEN
 * witnesses for the CORRECTED ECONOMIC PROVENANCE.
 *
 * These exercise the REAL incumbent economics analyzer over REPRESENTATIVE
 * captures. They pin the economic-provenance defects the ACT enumerates:
 *
 *   - a PARTIAL reported-cost sum must not be published as a COMPLETE
 *     execution cost;
 *   - a provider-reported cost must not be labelled an ESTIMATED cost;
 *   - one model's rates must not be applied to another model's attempts;
 *   - an input-only cost must not be published as a COMPLETE execution cost;
 *   - a cost per accepted outcome must not be published with an incomplete
 *     execution cost or unbound outcome evidence.
 */
import { describe, expect, test } from "bun:test"

import {
	analyseSessionCacheEconomics,
	buildCacheEconomicsBaseline,
	type CapturedCacheRecord,
} from "./cache-economics-baseline"

const record = (
	overrides: Partial<CapturedCacheRecord> & {
		clineUsage?: CapturedCacheRecord["clineUsage"]
	} = {},
): CapturedCacheRecord => ({
	observedAt: "2026-09-12T00:00:00.000Z",
	providerId: "deepseek",
	modelId: "deepseek-flash",
	sessionId: "s1",
	modelRequestId: "mr1",
	iteration: 1,
	clineUsage: {
		inputTokens: 100,
		outputTokens: 10,
		cacheReadTokens: 800,
		cacheWriteTokens: 100,
		totalCost: null,
	},
	...overrides,
})

describe("CE-01-C01 — the corrected economic provenance", () => {
	test("does not publish a PARTIAL reported-cost sum as a complete execution cost", () => {
		// One attempt reported a cost; the other did not. The reported-cost
		// sum therefore covers only PART of the attempt population, so it is
		// not the session's complete execution cost.
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				record({
					modelRequestId: "mr1",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: 0.5,
					},
				}),
				record({
					modelRequestId: "mr2",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: null,
					},
				}),
			],
		})

		// The partial sum is NOT published as a complete execution cost.
		expect(session.cost.providerReportedCost).toBeUndefined()
		expect(session.cost.provenance).not.toBe("PROVIDER_REPORTED")
	})

	test("does not label a provider-reported cost as an ESTIMATED cost", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				record({
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: 0.5,
					},
				}),
			],
		})
		// A provider-REPORTED cost is reported as reported, never as an
		// estimate from a pricing snapshot.
		expect(session.cost.providerReportedCost).toBe(0.5)
		expect(session.cost.estimatedCost).toBeUndefined()
		expect(session.cost.provenance).toBe("PROVIDER_REPORTED")
	})


	test("does not treat an input-only cost as a COMPLETE execution cost", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				record({
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: null,
					},
				}),
			],
			pricing: {
				uncachedInputRate: 3,
				cacheReadRate: 0.3,
				cacheWriteRate: 3.75,
				outputRate: 15,
				currency: "USD",
				pricingSource: "test-snapshot",
			},
		})
		// The captured `inputTokens` is the INCLUSIVE total, so the ordinary
		// uncached bucket is NOT established from it alone: the non-read
		// remainder cannot be split into "ordinary uncached" and "cache
		// writes" without inventing a write count.
		//
		// The estimated input cost needs that bucket, so it is SUPPRESSED
		// rather than published from an understated denominator. The
		// counterfactual — the inclusive total priced with NO cache — needs
		// only the total, so it remains computable.
		expect(session.cost.estimatedCost).toBeUndefined()
		expect(session.cost.hypotheticalNoCacheInputCost).toBeDefined()
		expect(session.cost.providerReportedCost).toBeUndefined()
		// The pricing snapshot IS applicable, so the provenance names the
		// estimate source — but the input cost itself is suppressed, so no
		// estimated cost figure is published.
		expect(session.cost.provenance).toBe("ESTIMATED_FROM_PRICING")
	})

	test("does not publish a cost per accepted outcome with an incomplete execution cost", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				record({
					modelRequestId: "mr1",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: 0.5,
					},
				}),
				record({
					modelRequestId: "mr2",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 800,
						cacheWriteTokens: 100,
						totalCost: null,
					},
				}),
			],
			acceptedOutcome: {
				sessionId: "s1",
				acceptedOutcomeCount: 3,
				basis: "an independently established outcome count",
			},
		})
		// The execution cost is incomplete, so the cost per outcome is
		// suppressed rather than published from an incomplete denominator.
		expect(session.costPerAcceptedOutcome).toBeUndefined()
		expect(session.acceptedOutcomeCount).toBe(3)
	})

	test("does not publish a cost per accepted outcome without bound outcome evidence", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [record()],
		})
		expect(session.costPerAcceptedOutcome).toBeUndefined()
		expect(session.acceptedOutcomeCount).toBeNull()
	})

	test("does not apply one model's rates to another model's attempts", () => {
		// The session's attempts span TWO models. A single pricing snapshot
		// cannot be applied across both, so the estimated cost is SUPPRESSED.
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				record({ modelId: "model-a", modelRequestId: "mr1" }),
				record({ modelId: "model-b", modelRequestId: "mr2" }),
			],
			pricing: {
				uncachedInputRate: 3,
				cacheReadRate: 0.3,
				cacheWriteRate: 3.75,
				currency: "USD",
				pricingSource: "test-snapshot",
			},
		})
		expect(session.cost.estimatedCost).toBeUndefined()
		expect(session.cost.provenance).toBe("UNAVAILABLE")
	})

	test("reconciles the corpus totals against the session attempt populations", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [record(), record({ modelRequestId: "mr2", iteration: 2 })],
		})
		const baseline = buildCacheEconomicsBaseline({
			generatedAt: "2026-09-12T00:00:00.000Z",
			sessions: [session],
		})
		expect(baseline.totals.physicalAttempts).toBe(session.physicalAttempts)
		expect(baseline.totals.logicalRequests).toBe(session.logicalRequests)
		expect(baseline.totals.totalInputTokens).toBe(session.tokens.totalInputTokens)
	})
})
