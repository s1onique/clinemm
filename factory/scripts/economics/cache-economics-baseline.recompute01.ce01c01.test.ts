/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the W7
 * BASELINE RECOMPUTATION witnesses over the SAME available MC-01A corpus.
 *
 * THE FACTS ESTABLISHED BY EXECUTION (not assumption)
 * ---------------------------------------------------
 * The MC-01A export member
 * (docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.export-member.jsonl)
 * carries 40 `model_request_finish` records whose payload keys are exactly:
 *
 *     inputTokens, outputTokens, cacheReadTokens, providerReportedReasoningTokens
 *
 * It carries NO `cacheWriteTokens`, NO `totalInputTokens` and NO `totalCost`
 * on ANY record.
 *
 * THE PRODUCER CONTRACT. The `inputTokens` field is the AI SDK's normalized
 * `inputTokens.total` (see sdk/packages/llms/src/providers/ai-sdk.ts, which
 * reads `getNestedUsageValue(usage, "inputTokens", "total")` and falls back to
 * `input_tokens` / `prompt_tokens`). That is the INCLUSIVE total: the
 * provider's whole request size, with the cache reads already inside it.
 *
 * THE CONSEQUENCE. The inclusive denominator IS established by the original
 * producer contract, and it is established by the INCLUSIVE reading — the
 * denominator is the provider's own reported request size. The corpus's
 * cache-read share is therefore the ratio of the reported cache-read tokens
 * to the reported inclusive request size.
 *
 * The prior report's 49.5% is NOT reproduced by this corpus, and it is not
 * preserved merely to conserve the previous report.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import path from "node:path"

import {
	analyseSessionCacheEconomics,
	buildCacheEconomicsBaseline,
	type CapturedCacheRecord,
} from "./cache-economics-baseline"

const REPO_ROOT = path.resolve(import.meta.dir, "../../..")
const ARM_A = path.join(
	REPO_ROOT,
	"docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.export-member.jsonl",
)

/**
 * Reads the REAL historical capture: the per-attempt export member the
 * incumbent MC-01A ACT retained. The payload is read WHOLE, so an absent
 * counter stays absent — never a zero.
 */
const readArmA = (): CapturedCacheRecord[] => {
	const lines = readFileSync(ARM_A, "utf8").trim().split("\n")
	return lines
		.map((line) => JSON.parse(line))
		.filter((record) => record.event === "model_request_finish")
		.map((record) => ({
			observedAt: record.timestamp as string,
			providerId: record.providerId as string,
			modelId: record.modelId as string,
			sessionId: record.sessionId as string,
			modelRequestId: record.modelRequestId as string,
			iteration: (record.iteration ?? null) as number | null,
			clineUsage: {
				inputTokens: record.payload?.inputTokens ?? null,
				outputTokens: record.payload?.outputTokens ?? null,
				cacheReadTokens: record.payload?.cacheReadTokens ?? null,
				// The corpus reports NO cache-write bucket. It stays ABSENT:
				// it is never read as an observed zero.
				cacheWriteTokens: record.payload?.cacheWriteTokens ?? null,
				totalCost: record.payload?.totalCost ?? null,
			},
		}))
}

describe("CE-01-C01 W7 — the recomputed MC-01A baseline", () => {
	test("the corpus carries no cache-write bucket, so the write total stays unavailable", () => {
		const records = readArmA()
		expect(records.length).toBeGreaterThan(0)
		// Every record's write bucket is ABSENT.
		for (const record of records) {
			expect(record.clineUsage?.cacheWriteTokens ?? null).toBeNull()
		}
	})

	test("recomputes the cache-read share on the INCLUSIVE denominator", () => {
		const records = readArmA()
		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})

		// The inclusive total is the corpus's own reported request size.
		const inclusiveTotal = records.reduce(
			(sum, record) => sum + (record.clineUsage?.inputTokens ?? 0),
			0,
		)
		const cacheReads = records.reduce(
			(sum, record) => sum + (record.clineUsage?.cacheReadTokens ?? 0),
			0,
		)
		expect(session.tokens.totalInputTokens).toBe(inclusiveTotal)
		expect(session.tokens.cacheReadTokens).toBe(cacheReads)
		expect(session.cacheReadShare).toBeCloseTo(cacheReads / inclusiveTotal, 10)
	})

	test("does NOT preserve the previous report's 49.5% merely to conserve it", () => {
		const records = readArmA()
		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})
		// The recomputed share is a DIFFERENT figure from the prior report's
		// 49.5%. The recomputation follows the corpus, not the prior report.
		expect(session.cacheReadShare! * 100).not.toBeCloseTo(49.5, 1)
	})

	test("publishes the known counters and the coverage honestly", () => {
		const records = readArmA()
		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})
		const baseline = buildCacheEconomicsBaseline({
			generatedAt: "2026-09-12T00:00:00.000Z",
			sessions: [session],
		})

		// The attempt partition is FEM's incumbent one.
		expect(baseline.totals.physicalAttempts).toBe(records.length)
		expect(baseline.totals.logicalRequests).toBe(session.logicalRequests)
		// The corpus totals are token-weighted over the eligible population.
		expect(baseline.totals.totalInputTokens).toBe(session.tokens.totalInputTokens)
		expect(baseline.totals.cacheReadShare).toBeCloseTo(
			session.tokens.cacheReadTokens / session.tokens.totalInputTokens,
			10,
		)
		// The write bucket was never reported, so the corpus write total is
		// NOT published.
		expect(baseline.totals.totalCacheWriteTokens).toBeUndefined()
	})

	test("publishes no cost figure for a corpus that reported no cost", () => {
		const records = readArmA()
		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})
		// The corpus reports NO cost on any record, so no cost figure and no
		// cost-per-outcome figure is published.
		expect(session.cost.providerReportedCost).toBeUndefined()
		expect(session.cost.estimatedCost).toBeUndefined()
		expect(session.cost.provenance).toBe("UNAVAILABLE")
		expect(session.costPerAcceptedOutcome).toBeUndefined()
	})
})
