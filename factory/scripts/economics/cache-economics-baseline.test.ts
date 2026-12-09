/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the W5 executable witnesses.
 *
 * These exercise the REAL cache economics baseline analyzer over the REAL
 * historical ClineMM captures that are committed in this repository, and pin
 * the accounting, the coverage and the FELT-01 control.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import path from "node:path"

import {
	accountCapturedUsage,
	analyseSessionCacheEconomics,
	buildCacheEconomicsBaseline,
	computeFelt01ArmAControl,
	FELT01_ARM_A_CONTROL,
	renderCacheBaselineSummary,
	type CapturedCacheRecord,
} from "./cache-economics-baseline"

const REPO_ROOT = path.resolve(import.meta.dir, "../../..")
const ARM_A = path.join(
	REPO_ROOT,
	"docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.export-member.jsonl",
)

/**
 * Reads the REAL historical capture: the per-attempt export member the
 * incumbent MC-01A ACT retained.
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
				cacheWriteTokens: record.payload?.cacheWriteTokens ?? null,
			},
		}))
}

describe("CE-01 W5 — the cache economics baseline over the real capture", () => {
	test("analyses the real FELT-01 Arm A capture", () => {
		const records = readArmA()
		expect(records.length).toBeGreaterThan(0)

		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})

		// The attempt partition is the incumbent's: the physical attempts and
		// the logical requests are both established.
		expect(session.physicalAttempts).toBe(records.length)
		expect(session.logicalRequests).toBe(records.length)
		expect(session.providerId).toBe("deepseek")
		expect(session.modelId).toBe("deepseek-flash")

		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
		// capture reports NO cache-write bucket, so the ordinary uncached
		// bucket is NOT established — it cannot be separated from the
		// unreported cache writes without inventing that write bucket as
		// zero. It therefore stays unavailable rather than understated.
		expect(session.tokens.ordinaryUncachedTokens).toBeUndefined()
		expect(session.tokens.cacheWriteTokens).toBeUndefined()
		// The NON-READ remainder is established: it still contains the
		// unreported cache writes, which is exactly why it is not the
		// ordinary uncached bucket.
		expect(session.tokens.nonReadTokens).toBe(
			session.tokens.totalInputTokens - session.tokens.cacheReadTokens,
		)
		// The share is TOKEN-WEIGHTED.
		expect(session.cacheReadShare).toBeCloseTo(
			session.tokens.cacheReadTokens / session.tokens.totalInputTokens,
			10,
		)
		// The coverage is COMPLETE for this capture.
		expect(session.coverage.state).toBe("COMPLETE")
		expect(session.coverage.attemptsWithKnownCacheAccounting).toBe(records.length)
		expect(session.coverage.attemptsWithoutKnownCacheAccounting).toBe(0)
	})

	test("builds a corpus baseline whose totals are token-weighted", () => {
		const records = readArmA()
		const session = analyseSessionCacheEconomics({
			sessionId: "1796468618932_wru9u",
			records,
		})
		const baseline = buildCacheEconomicsBaseline({
			generatedAt: "2026-09-12T00:00:00.000Z",
			sessions: [session],
		})
		expect(baseline.totals.sessionsAnalysed).toBe(1)
		expect(baseline.totals.totalInputTokens).toBe(session.tokens.totalInputTokens)
		expect(baseline.totals.cacheReadShare).toBeCloseTo(
			session.tokens.cacheReadTokens / session.tokens.totalInputTokens,
			10,
		)
		expect(renderCacheBaselineSummary(baseline)).toContain("Cache economics baseline")
	})

	test("preserves the FELT-01 Arm A control as a conditional historical estimate", () => {
		const control = computeFelt01ArmAControl()
		expect(control.cacheReadShare).toBe(757_568 / 884_288)
		expect(control.cacheReadShare * 100).toBeCloseTo(85.669827, 5)
		expect(control.nonReadTokens).toBe(126_720)
		// The specific capture that produced the control figures is NOT in the
		// analysed corpus, so the result is preserved as conditional.
		expect(control.status).toBe("CONDITIONAL_HISTORICAL_ESTIMATE")
		expect(FELT01_ARM_A_CONTROL.inputTokens).toBe(884_288)
		expect(FELT01_ARM_A_CONTROL.cacheReadTokens).toBe(757_568)
	})
})

describe("CE-01 W5 — the accounting contract", () => {
	test("treats an absent cache counter as unknown, never as zero", () => {
		const accounting = accountCapturedUsage({ inputTokens: 1_000, outputTokens: 10 })
		expect(accounting.cacheReadInputTokens).toBeUndefined()
		expect(accounting.cacheAvailability).toBe("PROVIDER_UNAVAILABLE")
	})

	test("establishes the inclusive total from the captured producer contract", () => {
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
		// captured `inputTokens` is the AI SDK's normalized INCLUSIVE total
		// (the provider's whole request size, with the cache reads already
		// inside it), so the total is established DIRECTLY and the cache
		// reads are NOT added to it a second time.
		const accounting = accountCapturedUsage({
			inputTokens: 1_000,
			outputTokens: 10,
			cacheReadTokens: 800,
			cacheWriteTokens: 100,
		})
		expect(accounting.totalInputTokens).toBe(1_000)
		expect(accounting.semantics).toBe("INCLUSIVE")
		// The non-read bucket is total - reads.
		expect(accounting.nonReadInputTokens).toBe(200)
		expect(accounting.anomalies).toHaveLength(0)
	})

	test("leaves the cost per accepted outcome undefined for zero outcomes", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				{
					observedAt: "2026-09-12T00:00:00.000Z",
					providerId: "p",
					modelId: "m",
					sessionId: "s1",
					modelRequestId: "r1",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 900,
						cacheWriteTokens: 0,
						totalCost: 0.5,
					},
				},
			],
			acceptedOutcome: {
				sessionId: "s1",
				acceptedOutcomeCount: 0,
				basis: "the capture established no accepted outcome",
			},
		})
		expect(session.acceptedOutcomeCount).toBe(0)
		expect(session.costPerAcceptedOutcome).toBeUndefined()
		expect(session.cost.provenance).toBe("PROVIDER_REPORTED")
	})

	test("computes the cost per accepted outcome when it is established", () => {
		const session = analyseSessionCacheEconomics({
			sessionId: "s1",
			records: [
				{
					observedAt: "2026-09-12T00:00:00.000Z",
					providerId: "p",
					modelId: "m",
					sessionId: "s1",
					modelRequestId: "r1",
					clineUsage: {
						inputTokens: 100,
						outputTokens: 10,
						cacheReadTokens: 900,
						cacheWriteTokens: 0,
						totalCost: 0.5,
					},
				},
			],
			acceptedOutcome: {
				sessionId: "s1",
				acceptedOutcomeCount: 2,
				basis: "two independently established accepted outcomes",
			},
		})
		expect(session.costPerAcceptedOutcome).toBeCloseTo(0.25, 10)
	})
})

