/**
 * ACT-CLINEMM-CTX-01-C2 (C2-COVERAGE, D03/D04/D05) — TRUTHFUL COMPLETENESS AND
 * EXPENDITURE COVERAGE.
 *
 * REAL production exports of `context-accounting-report.ts` driven with
 * synthetic observations (REAL_PRODUCTION_SEAM reducer/API witnesses; NOT live
 * provider or UI measurement).
 */
import { describe, expect, it } from "vitest"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	recordContextAccountingObservation,
} from "../context-accounting-report"

const K = { state: "single", attemptCount: 1, value: 90 } as const

let seq = 0
function subject(tag: string): string {
	seq += 1
	const value = `CTXC2-COV-${tag}-${seq}`
	authorizeContextAccountingScope(value)
	return value
}

describe("C2-Q07 (D03) an unidentified delivery cannot make the report complete", () => {
	it("overall is NOT complete and no exact logical-request count is claimed", () => {
		const sc = subject("q07")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#unidentified`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
			identified: false,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		// The measured planes are still retained...
		expect(report.snapshot.occupancy.coverage).toBe("available")
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(100)
		// ...but overall completeness and the exact logical count are NOT claimed.
		expect(report.coverage).not.toBe("complete")
		expect(report.coverage).toBe("partial")
		expect(report.snapshot.logicalRequestsCoverage).toBe("unavailable")
	})
})

describe("C2-Q08 identity provenance", () => {
	it("equal payload with two REAL distinct identities stays two logical requests", () => {
		const sc = subject("q08a")
		const payload = { reportedInputTotal: 60, requestOccupancy: K, effectiveCapacity: 500 }
		recordContextAccountingObservation(sc, { ...payload, occurrenceKey: `${sc}#A` })
		recordContextAccountingObservation(sc, { ...payload, occurrenceKey: `${sc}#B` })
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(2)
		expect(report.snapshot.logicalRequestsCoverage).toBe("available")
	})

	it("a duplicated identified delivery is idempotent (one request)", () => {
		const sc = subject("q08b")
		const obs = { occurrenceKey: `${sc}#A`, reportedInputTotal: 60, requestOccupancy: K, effectiveCapacity: 500 }
		recordContextAccountingObservation(sc, obs)
		recordContextAccountingObservation(sc, obs)
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(1)
		expect(report.snapshot.logicalRequestsCoverage).toBe("available")
	})

	it("MIXED identified/unidentified provenance degrades to unavailable count", () => {
		const sc = subject("q08c")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#identified`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#unidentified`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
			identified: false,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequestsCoverage).toBe("unavailable")
		expect(report.coverage).not.toBe("complete")
	})
})

describe("C2-Q09 (D04) a missing FINAL cumulative observation is not an exact total", () => {
	it("an older 100 stays a partial observation, never the exact terminal total", () => {
		const sc = subject("q09")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#a`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#b`,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.coverage).toBe("partial")
		expect(report.snapshot.reportedInput.coverage).toBe("partial")
		// The observed 100 is retained but explicitly NOT exact.
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(100)
	})
})

describe("C2-Q10 zero vs unavailable and authoritative continuity", () => {
	it("a genuine zero is measured; a missing observation is unavailable", () => {
		const zero = subject("q10a")
		recordContextAccountingObservation(zero, {
			occurrenceKey: `${zero}#1`,
			reportedInputTotal: 0,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const zeroReport = cutHostContextAccountingReportForSession(zero)
		expect(zeroReport.snapshot.reportedInput.coverage).toBe("available")
		expect(zeroReport.snapshot.reportedInput.inclusiveTotal).toBe(0)
		expect(zeroReport.coverage).toBe("complete")

		const missing = subject("q10b")
		recordContextAccountingObservation(missing, {
			occurrenceKey: `${missing}#1`,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const missingReport = cutHostContextAccountingReportForSession(missing)
		expect(missingReport.snapshot.reportedInput.coverage).toBe("unavailable")
		expect(missingReport.snapshot.reportedInput.inclusiveTotal).toBeNull()
	})

	it("a later authoritative cumulative observation restores exact completeness", () => {
		const sc = subject("q10c")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#a`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#b`,
			reportedInputTotal: 250,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.reportedInput.coverage).toBe("available")
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(250)
		expect(report.coverage).toBe("complete")
	})
})

describe("C2-Q11 (D05) a reset/decreasing cumulative counter is never an exact maximum", () => {
	it("5000 then 10 degrades to partial — no false exact 5000 and no cross-epoch sum", () => {
		const sc = subject("q11")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#a`,
			reportedInputTotal: 5000,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#b`,
			reportedInputTotal: 10,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.coverage).toBe("partial")
		expect(report.snapshot.reportedInput.coverage).toBe("partial")
		expect(report.snapshot.reportedInput.inclusiveTotal).not.toBe(5010)
	})
})

describe("C2-Q12 ordered cumulative sequences and enrichment", () => {
	it("a monotone increasing sequence stays exact", () => {
		const sc = subject("q12a")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#1`,
			reportedInputTotal: 500,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#2`,
			reportedInputTotal: 900,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#3`,
			reportedInputTotal: 1840,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(3)
		expect(report.snapshot.reportedInput.coverage).toBe("available")
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(1840)
		expect(report.coverage).toBe("complete")
	})

	it("same-occurrence complementary enrichment adds no count", () => {
		const sc = subject("q12b")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#1`,
			reportedInputTotal: 100,
			stage: "usage",
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#1`,
			requestOccupancy: K,
			effectiveCapacity: 500,
			stage: "settlement",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(1)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(report.snapshot.occupancy.finalValue).toBe(90)
	})
})
