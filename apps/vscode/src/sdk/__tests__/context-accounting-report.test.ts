/**
 * ACT-CLINEMM-CTX-01 — pure boundary-vector witnesses for the host-owned
 * context-accounting module (`context-accounting-report.ts`).
 *
 * These exercise the PRODUCTION functions directly (never a test replica):
 *   - the accounting reducer/admission (`recordContextAccountingObservation`),
 *   - the three-valued occupancy authority reader (CMP09),
 *   - the bounded registry + host terminal cut,
 *   - the deterministic ASCII renderer + arithmetic.
 *
 * Load-bearing contract asserted:
 *   - occupancy is NEVER derived from cumulative expenditure and the aggregate
 *     is never substituted for occupancy on a retry;
 *   - unknown/missing is NEVER a measured zero and renders an explicit
 *     unavailable with no invented bar;
 *   - identical content with a distinct occurrence key is distinct, a repeated
 *     key is idempotent;
 *   - unknown capacity means no percentage; over-window is stated, not clamped;
 *   - a late occurrence after the terminal cut cannot mutate the frozen report.
 */

import { buildPhysicalRequestOccupancy } from "@cline/llms"
import type { ClineContextAccountingSnapshot } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	formatCount,
	occupancyPercentage,
	recordContextAccountingCompaction,
	recordContextAccountingObservation,
	releaseContextAccountingScope,
	renderBar,
	renderContextAccountingSection,
	resolveContextAccountingReportForSession,
} from "../context-accounting-report"

let seq = 0
function scope(): string {
	seq += 1
	const value = `CTX-PURE-SCOPE-${seq}`
	// ACT-CLINEMM-CTX-01-C2 (D01/D02): an observational scope is admitted ONLY
	// by the OWNER lifecycle, never by an observation. Each test scope is a
	// fresh accepted incarnation, so it is authorised here exactly as the real
	// receiving seam authorises an accepted turn-start occurrence.
	authorizeContextAccountingScope(value)
	return value
}

describe("ACT-CLINEMM-CTX-01 pure renderer arithmetic", () => {
	it("formats counts deterministically with grouping and never uses locale", () => {
		expect(formatCount(0)).toBe("0")
		expect(formatCount(8000)).toBe("8,000")
		expect(formatCount(76800)).toBe("76,800")
		expect(formatCount(1840000)).toBe("1,840,000")
		expect(formatCount(128000)).toBe("128,000")
	})

	it("floors the occupancy percentage and never clamps an over-window input", () => {
		expect(occupancyPercentage(76800, 128000)).toBe(60)
		expect(occupancyPercentage(115200, 128000)).toBe(90)
		expect(occupancyPercentage(128000, 128000)).toBe(100)
		expect(occupancyPercentage(150000, 128000)).toBe(117)
		expect(occupancyPercentage(1000, 0)).toBe(0)
	})

	it("renders a fixed-width ASCII bar and states overflow explicitly", () => {
		const bar = renderBar(60, 76800, 128000)
		expect(bar).toBe(`[${"#".repeat(12)}${".".repeat(8)}]`)
		expect(bar).toMatch(/^\[[#.]{20}\]/)
		const overBar = renderBar(117, 150000, 128000)
		expect(overBar).toContain("over window (+22,000)")
	})
})

describe("ACT-CLINEMM-CTX-01 reducer: occupancy vs expenditure, unknown, idempotency", () => {
	it("keeps occupancy (served 90) distinct from aggregate expenditure (170) on a retry", () => {
		const s = scope()
		// The REAL normalized occupancy contract: two physical attempts, the
		// SERVED attempt's prompt was 90. Aggregate expenditure (170) is a
		// different quantity carried as reported input.
		const authority = buildPhysicalRequestOccupancy({ attemptCount: 2, servedInputTokens: 90 })
		recordContextAccountingObservation(s, {
			occurrenceKey: `${s}#1`,
			reportedInputTotal: 170,
			requestOccupancy: authority,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.coverage).toBe("complete")
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.occupancy.lastValue).toBe(90)
		expect(report.snapshot.occupancy.peakValue).toBe(90)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(170)
		expect(report.markdown).toContain("- final request occupancy: 90 (18%)")
		expect(report.markdown).toContain("- last known occupancy (historical): 90 (18%)")
		expect(report.markdown).toContain("- reported input total (inclusive): 170")
	})

	it("renders an explicit unavailable (NOT zero, NO bar) when occupancy is unknown", () => {
		const s = scope()
		recordContextAccountingObservation(s, {
			occurrenceKey: `${s}#1`,
			reportedInputTotal: 42,
			requestOccupancy: { state: "unknown", attemptCount: 3 },
		})
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.lastValue).toBeNull()
		expect(report.markdown).toContain("- final request occupancy: unavailable")
		expect(report.markdown).toContain("- peak observed occupancy: unavailable")
		expect(report.markdown).not.toContain("[#")
	})

	it("treats a contradictory authority (single with attemptCount 3) as a denial, not occupancy", () => {
		const s = scope()
		recordContextAccountingObservation(s, {
			occurrenceKey: `${s}#1`,
			reportedInputTotal: 170,
			requestOccupancy: { state: "single", value: 170, attemptCount: 3 },
		})
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.lastValue).toBeNull()
	})

	it("counts identical content with distinct occurrence keys as distinct requests", () => {
		const s = scope()
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#2`, reportedInputTotal: 100 })
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.logicalRequests).toBe(2)
	})

	it("is idempotent for a repeated delivery of the same occurrence key", () => {
		const s = scope()
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.logicalRequests).toBe(1)
	})

	it("records committed compactions from real events by identity, once each", () => {
		const s = scope()
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		recordContextAccountingCompaction(s, `${s}/compaction-1`)
		recordContextAccountingCompaction(s, `${s}/compaction-1`)
		recordContextAccountingCompaction(s, `${s}/compaction-2`)
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.compaction.coverage).toBe("available")
		expect(report.snapshot.compaction.committedCount).toBe(2)
	})

	it("reports the compaction metric unavailable when no committed identity is observable", () => {
		const s = scope()
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		recordContextAccountingCompaction(s)
		recordContextAccountingCompaction(s)
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.snapshot.compaction.coverage).toBe("unavailable")
		expect(report.snapshot.compaction.committedCount).toBeNull()
		expect(report.markdown).toContain("- committed compactions: unavailable")
	})
})

describe("ACT-CLINEMM-CTX-01 bounded registry + terminal cut", () => {
	it("returns an explicit unavailable report for an unobserved scope (never zero-filled)", () => {
		const s = scope()
		const report = resolveContextAccountingReportForSession(s)
		expect(report.coverage).toBe("unavailable")
		expect(report.snapshot.reportedInput.inclusiveTotal).toBeNull()
		expect(report.markdown).toContain("- reported input total (inclusive): unavailable")
		expect(report.markdown).toContain("- coverage: unavailable")
	})

	it("a late occurrence after the terminal cut cannot mutate the frozen report", () => {
		const s = scope()
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#1`, reportedInputTotal: 100 })
		const cut = cutHostContextAccountingReportForSession(s)
		recordContextAccountingObservation(s, { occurrenceKey: `${s}#2`, reportedInputTotal: 999 })
		expect(cut.snapshot.logicalRequests).toBe(1)
		expect(cut.snapshot.reportedInput.inclusiveTotal).toBe(100)
	})

	it("isolates subjects: another scope's data never leaks into this snapshot", () => {
		const a = scope()
		const b = scope()
		recordContextAccountingObservation(a, { occurrenceKey: `${a}#1`, reportedInputTotal: 100 })
		recordContextAccountingObservation(b, { occurrenceKey: `${b}#1`, reportedInputTotal: 77777 })
		const reportA = cutHostContextAccountingReportForSession(a)
		expect(reportA.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(reportA.snapshot.logicalRequests).toBe(1)
		releaseContextAccountingScope(b)
	})

	it("renders capacity unknown with no percentage, composition as a separate plane", () => {
		const s = scope()
		recordContextAccountingObservation(s, {
			occurrenceKey: `${s}#1`,
			reportedInputTotal: 500,
			requestOccupancy: { state: "single", value: 400, attemptCount: 1 },
			compositionEstimateTokens: 333,
		})
		const report = cutHostContextAccountingReportForSession(s)
		expect(report.markdown).toContain("- window (effective capacity): unavailable")
		expect(report.markdown).toContain("- final request occupancy: 400 (capacity unknown; no percentage)")
		expect(report.markdown).toContain("- composition estimate (separate plane): 333")
	})

	it("never throws on a malformed observation or blank scope", () => {
		expect(() => recordContextAccountingObservation("", { occurrenceKey: "x" })).not.toThrow()
		expect(() => recordContextAccountingObservation("  ", { occurrenceKey: "x", reportedInputTotal: 1 })).not.toThrow()
	})

	it("renderer is total over a minimal unavailable snapshot", () => {
		const snapshot: ClineContextAccountingSnapshot = {
			schemaVersion: 2,
			scopeId: "x",
			coverage: "unavailable",
			overflow: 0,
			logicalRequests: 0,
			logicalRequestsCoverage: "unavailable",
			reportedInput: { coverage: "unavailable", inclusiveTotal: null, cacheReadTotal: null, cacheWriteTotal: null },
			occupancy: {
				coverage: "unavailable",
				finalValue: null,
				finalModelId: null,
				finalCapacity: null,
				lastValue: null,
				lastModelId: null,
				lastCapacity: null,
				peakValue: null,
				peakRequestIdentity: null,
				peakModelId: null,
				peakCapacity: null,
				knownObservations: 0,
				unknownObservations: 0,
			},
			capacity: { coverage: "unavailable", value: null, modelId: null },
			composition: { coverage: "unavailable", estimateTokens: null },
			compaction: { coverage: "unavailable", committedCount: null },
		}
		const markdown = renderContextAccountingSection(snapshot)
		expect(markdown).toContain("**Context telemetry**")
		expect(markdown).toContain("- final request occupancy: unavailable")
		expect(markdown).toContain("- logical requests: unavailable")
		expect(markdown).toContain("- committed compactions: unavailable")
		expect(markdown).not.toContain("[#")
	})
})
