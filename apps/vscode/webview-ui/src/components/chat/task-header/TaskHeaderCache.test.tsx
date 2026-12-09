/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the W3 executable witnesses.
 *
 * These exercise the REAL host-side cache telemetry projection over the REAL
 * incumbent message-stream shape, and pin the truthfulness states the ACT
 * requires of the compact Cache section.
 */
import { describe, expect, it } from "vitest"

import type { ClineMessage } from "@shared/ExtensionMessage"

import {
	lastAttemptCacheReadShare,
	projectCacheAttempt,
	projectCacheTelemetry,
} from "@shared/cacheTelemetryProjection"

const usageMessage = (payload: Record<string, unknown>, ts: number): ClineMessage =>
	({
		type: "say",
		say: "api_req_started",
		text: JSON.stringify(payload),
		ts,
	}) as unknown as ClineMessage

describe("CE-01 W3 — the compact Cache section", () => {
	it("renders the token-weighted session share with the compact buckets", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 126_720, tokensOut: 100, cacheReads: 757_568, cacheWrites: 0 }, 1),
		])
		expect(projection.section.text).toBe("Cache 85.7% · R 758K · U 127K · W 0")
		expect(projection.section.coverage).toBe("COMPLETE")
		expect(projection.session.sessionCacheReadShare).toBeCloseTo(757_568 / 884_288, 10)
	})

	it("renders a genuinely measured zero", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 1_000, tokensOut: 10, cacheReads: 0, cacheWrites: 0 }, 1),
		])
		expect(projection.section.text).toBe("Cache 0.0% · R 0 · U 1.0K · W 0")
	})

	it("renders an unavailable section when no cache counter was reported", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 1_000, tokensOut: 10 }, 1),
		])
		expect(projection.section.text).toBe("Cache —")
		expect(projection.section.coverage).toBe("UNAVAILABLE")
		expect(projection.session.sessionCacheReadShare).toBeUndefined()
	})

	it("marks a partial aggregate", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 143, tokensOut: 10, cacheReads: 857, cacheWrites: 0 }, 1),
			usageMessage({ tokensIn: 2_000, tokensOut: 10 }, 2),
		])
		expect(projection.section.text).toBe("Cache 85.7%* · R 857 · U — · W —")
		expect(projection.section.coverage).toBe("PARTIAL")
		expect(projection.session.attemptsWithoutKnownCacheAccounting).toBe(1)
	})

	it("separates the last attempt share from the session aggregate", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 900, tokensOut: 10, cacheReads: 100, cacheWrites: 0 }, 1),
			usageMessage({ tokensIn: 100, tokensOut: 10, cacheReads: 900, cacheWrites: 0 }, 2),
		])
		// The session aggregate is token-weighted across both attempts.
		expect(projection.section.share).toBeCloseTo(1_000 / 2_000, 10)
		// The LAST attempt is the fully cached one.
		expect(lastAttemptCacheReadShare(projection)).toBeCloseTo(0.9, 10)
		expect(projection.section.lastAttemptShare).toBeCloseTo(0.9, 10)
	})

	it("reports the coverage figures separately", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 100, tokensOut: 10, cacheReads: 900, cacheWrites: 0 }, 1),
			usageMessage({ tokensIn: 2_000, tokensOut: 10 }, 2),
		])
		expect(projection.session.attemptsWithKnownCacheAccounting).toBe(1)
		expect(projection.session.attemptsWithoutKnownCacheAccounting).toBe(1)
		expect(projection.session.attemptsWithKnownInputTokens).toBe(2)
		expect(projection.attemptCount).toBe(2)
	})

	it("replaces the session aggregate when the session is reset", () => {
		const first = projectCacheTelemetry([
			usageMessage({ tokensIn: 100, tokensOut: 10, cacheReads: 900, cacheWrites: 0 }, 1),
		])
		expect(first.section.text).toContain("90.0%")

		// A reset session starts from an empty stream: the projection reports
		// an UNAVAILABLE section rather than the previous session's value.
		const reset = projectCacheTelemetry([])
		expect(reset.section.text).toBe("Cache —")
		expect(reset.session.sessionCacheReadShare).toBeUndefined()
	})

	it("conserves the projection against the incumbent token buckets", () => {
		const projection = projectCacheTelemetry([
			usageMessage({ tokensIn: 100, tokensOut: 10, cacheReads: 900, cacheWrites: 50 }, 1),
		])
		// totalInput = tokensIn + cacheReads + cacheWrites = 1 050
		expect(projection.session.totalInputTokens).toBe(1_050)
		expect(projection.session.totalCacheReadInputTokens).toBe(900)
	})

	it("tolerates a malformed usage payload", () => {
		const projection = projectCacheTelemetry([
			{ type: "say", say: "api_req_started", text: "{not json", ts: 1 } as unknown as ClineMessage,
			usageMessage({ tokensIn: 100, tokensOut: 10, cacheReads: 900, cacheWrites: 0 }, 2),
		])
		expect(projection.attemptCount).toBe(1)
		expect(projection.section.text).toContain("90.0%")
	})
})

describe("CE-01 W3 — the attempt projection", () => {
	it("keeps an absent cache-read counter UNKNOWN", () => {
		const accounting = projectCacheAttempt({ tokensIn: 1_000, tokensOut: 10 })
		expect(accounting.cacheReadInputTokens).toBeUndefined()
		expect(accounting.cacheAvailability).toBe("PROVIDER_UNAVAILABLE")
	})

	it("establishes the disjoint partition from the producer buckets", () => {
		const accounting = projectCacheAttempt({
			tokensIn: 100,
			tokensOut: 10,
			cacheReads: 800,
			cacheWrites: 100,
		})
		expect(accounting.semantics).toBe("DISJOINT")
		expect(accounting.totalInputTokens).toBe(1_000)
		expect(accounting.ordinaryUncachedInputTokens).toBe(100)
		expect(accounting.nonReadInputTokens).toBe(200)
		expect(accounting.anomalies).toHaveLength(0)
	})
})
