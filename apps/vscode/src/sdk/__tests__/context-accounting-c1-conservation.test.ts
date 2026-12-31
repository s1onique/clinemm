/**
 * ACT-CLINEMM-CTX-01-C1 — EXECUTABLE ACCOUNTING CONSERVATION WITNESSES.
 *
 * These drive the REAL production functions of
 * `apps/vscode/src/sdk/context-accounting-report.ts` with synthetic
 * observations and assert the C1 successor contract for the reproduced
 * preimage defects R01–R06 and R11 plus the localized contract checks
 * (Q12, Q13, Q15, Q18, Q19, Q20). Each witness states what it establishes and
 * what it does NOT claim.
 *
 * NOT claimed: these are reducer/API witnesses with synthetic inputs. Live
 * provider, SDK-transport and UI rendering are witnessed elsewhere.
 */
import { describe, expect, it } from "vitest"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	formatCount,
	occupancyPercentage,
	recordContextAccountingObservation,
	releaseContextAccountingScope,
	renderBar,
	resolveContextAccountingReportForSession,
} from "../context-accounting-report"

/** K from the reviewed preimage: a valid single-attempt occupancy. */
const K = { state: "single", attemptCount: 1, value: 90 } as const

let seq = 0
function subject(tag: string): string {
	seq += 1
	const value = `CTXC1-${tag}-${seq}`
	// ACT-CLINEMM-CTX-01-C2 (D01/D02): an observational scope is admitted ONLY
	// by the OWNER lifecycle, never by an observation. Each subject here is a
	// fresh accepted incarnation, authorised exactly as the real receiving seam
	// authorises an accepted turn-start occurrence.
	authorizeContextAccountingScope(value)
	return value
}

describe("Q01 (R01) the final request is reported on its own", () => {
	it("a known old request plus an unknown final request is PARTIAL, never complete", () => {
		const sc = subject("q01")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#old`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
			modelId: "model-old",
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#new`,
			reportedInputTotal: 200,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		// The overall coverage is PARTIAL: the final request was not positively
		// observed on the occupancy/capacity planes.
		expect(report.coverage).toBe("partial")
		expect(report.snapshot.occupancy.coverage).toBe("partial")
		expect(report.snapshot.capacity.coverage).toBe("partial")
		// The FINAL request's own occupancy is UNKNOWN — never back-filled.
		expect(report.snapshot.occupancy.finalValue).toBeNull()
		expect(report.snapshot.occupancy.finalCapacity).toBeNull()
		expect(report.markdown).toContain("- final request occupancy: unknown")
		// The last KNOWN observation is retained, honestly labelled historical.
		expect(report.snapshot.occupancy.lastValue).toBe(90)
		expect(report.markdown).toContain("- last known occupancy (historical): 90 (18%)")
		expect(report.snapshot.occupancy.peakValue).toBe(90)
		expect(report.markdown).toContain("- peak observed occupancy: 90 (18%), partial coverage")
		expect(report.snapshot.logicalRequests).toBe(2)
	})

	it("a fully observed final request stays COMPLETE", () => {
		const sc = subject("q01b")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#only`,
			reportedInputTotal: 170,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.coverage).toBe("complete")
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.markdown).toContain("- final request occupancy: 90 (18%) | [####................]")
	})
})

describe("Q02 (R02) a closed incarnation cannot reopen", () => {
	it("rejects late intake and returns the SAME snapshot on a repeat cut", () => {
		const sc = subject("q02")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 100 })
		const first = cutHostContextAccountingReportForSession(sc)
		// A late delivery of the SAME subject after the terminal cut.
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#2`, reportedInputTotal: 999 })
		const second = cutHostContextAccountingReportForSession(sc)
		expect(first.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(second.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(second.snapshot.logicalRequests).toBe(1)
		// the emitted report is stable: identical markdown
		expect(second.markdown).toBe(first.markdown)
	})

	it("a peek after the cut does not reopen the subject either", () => {
		const sc = subject("q02b")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 100 })
		const cut = cutHostContextAccountingReportForSession(sc)
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#2`, reportedInputTotal: 999 })
		const peeked = resolveContextAccountingReportForSession(sc)
		expect(peeked.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(peeked.markdown).toBe(cut.markdown)
	})
})

describe("Q03 (R03) the preterminal resolver is pure", () => {
	it("does not freeze the reducer, so the terminal cut includes a later occurrence", () => {
		const sc = subject("q03")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 100 })
		const peeked = resolveContextAccountingReportForSession(sc)
		expect(peeked.snapshot.reportedInput.inclusiveTotal).toBe(100)
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#2`, reportedInputTotal: 999 })
		const cut = cutHostContextAccountingReportForSession(sc)
		expect(cut.snapshot.reportedInput.inclusiveTotal).toBe(999)
		expect(cut.snapshot.logicalRequests).toBe(2)
		// the peek is still a projection of its own time, not a frozen receipt
		const peekedAfter = resolveContextAccountingReportForSession(sc)
		expect(peekedAfter.snapshot.reportedInput.inclusiveTotal).toBe(999)
	})
})

describe("Q04 (R04) lawful same-occurrence enrichment, once", () => {
	it("admits a complementary later stage without adding a count", () => {
		const sc = subject("q04")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			reportedInputTotal: 100,
			stage: "usage",
		})
		// the SAME occurrence, enriched by a later stage with occupancy/capacity
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
			modelId: "model-A",
			stage: "settlement",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(1)
		expect(report.snapshot.occupancy.coverage).toBe("available")
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.capacity.coverage).toBe("available")
		expect(report.coverage).toBe("complete")
	})

	it("a CONFLICTING duplicate never escalates coverage", () => {
		const sc = subject("q04b")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			reportedInputTotal: 100,
			requestOccupancy: K,
			effectiveCapacity: 500,
			stage: "usage",
		})
		// a second stage claims a DIFFERENT occupancy for the same occurrence
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			requestOccupancy: { state: "single", attemptCount: 1, value: 400 },
			stage: "settlement",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		// the conflict is retained conservatively: coverage is NOT complete
		expect(report.coverage).not.toBe("complete")
		expect(report.snapshot.occupancy.coverage).toBe("partial")
		expect(report.snapshot.logicalRequests).toBe(1)
	})
})

describe("Q05 (R05) an unobserved scope is unavailable, never a measured zero", () => {
	it("renders unavailable for every count and invents no bar", () => {
		const sc = subject("q05")
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.coverage).toBe("unavailable")
		expect(report.snapshot.logicalRequestsCoverage).toBe("unavailable")
		expect(report.snapshot.compaction.coverage).toBe("unavailable")
		expect(report.markdown).toContain("- logical requests: unavailable")
		expect(report.markdown).toContain("- committed compactions: unavailable")
		expect(report.markdown).not.toContain("logical requests: 0")
		expect(report.markdown).not.toContain("committed compactions: 0")
		expect(report.markdown).not.toContain("[#")
	})
})

describe("Q06 (R06) bound loss invalidates completeness", () => {
	it("reports overflow and a PARTIAL lower bound at the 4,096 occurrence bound", () => {
		const sc = subject("q06")
		for (let i = 0; i < 4097; i += 1) {
			recordContextAccountingObservation(sc, {
				occurrenceKey: `${sc}#${i}`,
				reportedInputTotal: 10 + i,
				requestOccupancy: K,
				effectiveCapacity: 500,
			})
		}
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.overflow).toBe(1)
		expect(report.coverage).toBe("partial")
		expect(report.snapshot.occupancy.coverage).toBe("partial")
		expect(report.snapshot.capacity.coverage).toBe("partial")
		expect(report.snapshot.logicalRequests).toBe(4096)
		expect(report.snapshot.logicalRequestsCoverage).toBe("partial")
		expect(report.markdown).toContain("- logical requests: 4096 (partial coverage)")
		expect(report.markdown).toContain("- overflow: 1 observation(s) could not be deduplicated (partial)")
		// the retained known observations are still a labelled lower bound
		expect(report.snapshot.occupancy.peakValue).toBe(90)
		expect(report.markdown).toContain("- peak observed occupancy: 90 (18%), partial coverage")
	})
})

describe("Q12 the three-valued occupancy authority is never collapsed", () => {
	function reportWithAuthority(sc: string, authority: unknown) {
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#1`,
			reportedInputTotal: 170,
			requestOccupancy: authority as never,
			effectiveCapacity: 500,
		})
		return cutHostContextAccountingReportForSession(sc)
	}

	it("a valid `single` authority grants its OWN value, never the aggregate", () => {
		const sc = subject("q12a")
		const report = reportWithAuthority(sc, { state: "single", attemptCount: 1, value: 90 })
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(170)
		expect(report.snapshot.occupancy.finalValue).not.toBe(170)
	})

	it("a valid `known` retry authority is the SERVED attempt (90), not the 170 aggregate", () => {
		const sc = subject("q12b")
		const report = reportWithAuthority(sc, { state: "known", attemptCount: 2, value: 90 })
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(170)
		expect(report.markdown).toContain("- final request occupancy: 90 (18%)")
		expect(report.markdown).toContain("- reported input total (inclusive): 170")
	})

	it("an explicit DENIAL (`unknown`) yields no occupancy and NO aggregate fallback", () => {
		const sc = subject("q12c")
		const report = reportWithAuthority(sc, { state: "unknown", attemptCount: 3 })
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.finalValue).toBeNull()
		expect(report.snapshot.occupancy.knownObservations).toBe(0)
		expect(report.snapshot.occupancy.unknownObservations).toBe(1)
		expect(report.markdown).toContain("- final request occupancy: unavailable")
		expect(report.markdown).not.toContain("[#")
	})

	it("an ABSENT authority yields no occupancy and NO aggregate fallback", () => {
		const sc = subject("q12d")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#1`,
			reportedInputTotal: 170,
			effectiveCapacity: 500,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.finalValue).toBeNull()
		expect(report.markdown).not.toContain("[#")
	})

	it("a contradictory cardinality is DENIED, not honoured", () => {
		const sc = subject("q12e")
		const report = reportWithAuthority(sc, { state: "single", attemptCount: 3, value: 170 })
		expect(report.snapshot.occupancy.finalValue).toBeNull()
		expect(report.snapshot.occupancy.unknownObservations).toBe(1)
	})

	it("an invalid value is DENIED and a fractional input is REJECTED", () => {
		const sc = subject("q12f")
		const report = reportWithAuthority(sc, { state: "single", attemptCount: 1, value: -5 })
		expect(report.snapshot.occupancy.finalValue).toBeNull()

		const sc2 = subject("q12g")
		recordContextAccountingObservation(sc2, {
			occurrenceKey: `${sc2}#1`,
			reportedInputTotal: 100.9,
			requestOccupancy: { state: "single", attemptCount: 1, value: 90.4 },
			effectiveCapacity: 500,
		})
		const report2 = cutHostContextAccountingReportForSession(sc2)
		expect(report2.snapshot.reportedInput.inclusiveTotal).toBeNull()
		expect(report2.snapshot.occupancy.finalValue).toBeNull()
	})
})

describe("Q13 distinct occurrences with identical content stay distinct", () => {
	it("two identical payloads under different occurrence identities are two requests", () => {
		const sc = subject("q13")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#a`, reportedInputTotal: 100 })
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#b`, reportedInputTotal: 100 })
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(2)
	})

	it("a repeated delivery of ONE identity is idempotent", () => {
		const sc = subject("q13b")
		for (let i = 0; i < 4; i += 1) {
			recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#a`, reportedInputTotal: 100 })
		}
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(1)
	})

	it("an UNIDENTIFIED delivery can never become a logical-request count", () => {
		const sc = subject("q13c")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#unidentified#1`,
			identified: false,
			reportedInputTotal: 1840,
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequestsCoverage).toBe("unavailable")
		expect(report.markdown).toContain("- logical requests: unavailable")
		// the measurement plane is still observed
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(1840)
	})
})

describe("Q15 the bounded scope registry never silently resets a subject", () => {
	it("an EVICTED live subject is remembered: re-admission is a PARTIAL lower bound", () => {
		const scopes: string[] = []
		for (let i = 0; i < 65; i += 1) scopes.push(subject("q15"))
		for (let i = 0; i < 65; i += 1) {
			recordContextAccountingObservation(scopes[i], {
				occurrenceKey: `${scopes[i]}#1`,
				reportedInputTotal: 100,
				requestOccupancy: K,
				effectiveCapacity: 500,
			})
		}
		// scope 0 was evicted by the 64-scope bound; a re-admission must NOT
		// look like a fresh, complete subject.
		recordContextAccountingObservation(scopes[0], {
			occurrenceKey: `${scopes[0]}#late`,
			reportedInputTotal: 5,
			requestOccupancy: K,
			effectiveCapacity: 500,
		})
		const again = cutHostContextAccountingReportForSession(scopes[0])
		expect(again.snapshot.logicalRequests).toBe(1)
		expect(again.coverage).not.toBe("complete")
		expect(again.snapshot.logicalRequestsCoverage).toBe("partial")
		for (const sc of scopes) releaseContextAccountingScope(sc)
	})
})

describe("Q18 model and capacity association", () => {
	it("associates the peak with its OWN model and capacity", () => {
		const sc = subject("q18")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#a`,
			reportedInputTotal: 100,
			requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
			effectiveCapacity: 1000,
			modelId: "model-A",
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#b`,
			reportedInputTotal: 200,
			requestOccupancy: { state: "single", attemptCount: 1, value: 500 },
			effectiveCapacity: 2000,
			modelId: "model-B",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.occupancy.peakValue).toBe(500)
		expect(report.snapshot.occupancy.peakModelId).toBe("model-B")
		expect(report.snapshot.occupancy.peakCapacity).toBe(2000)
		expect(report.snapshot.occupancy.peakRequestIdentity).toBe(`${sc}#b`)
		expect(report.markdown).toContain("- peak observed occupancy: 500 (25%), complete coverage")
	})
})

describe("Q19 deterministic, overflow-safe arithmetic", () => {
	it("floors the percentage and never clamps over-window", () => {
		expect(occupancyPercentage(76800, 128000)).toBe(60)
		expect(occupancyPercentage(115200, 128000)).toBe(90)
		expect(occupancyPercentage(128000, 128000)).toBe(100)
		expect(occupancyPercentage(150000, 128000)).toBe(117)
		expect(occupancyPercentage(1000, 0)).toBe(0)
	})

	it("stays exact at values where a naive value*100 would lose precision", () => {
		const big = Number.MAX_SAFE_INTEGER
		expect(occupancyPercentage(big, big)).toBe(100)
		expect(occupancyPercentage(Math.floor(big / 2), big)).toBe(49)
	})

	it("renders a fixed-width bar and states overflow explicitly", () => {
		const bar = renderBar(60, 76800, 128000)
		expect(bar).toBe(`[${"#".repeat(12)}${".".repeat(8)}]`)
		expect(bar).toMatch(/^\[[#.]{20}\]/)
		expect(renderBar(117, 150000, 128000)).toContain("over window (+22,000)")
	})

	it("formats counts deterministically without locale", () => {
		expect(formatCount(0)).toBe("0")
		expect(formatCount(8000)).toBe("8,000")
		expect(formatCount(1840000)).toBe("1,840,000")
		expect(formatCount(Number.NaN)).toBe("unknown")
	})
})

describe("Q14 complementary out-of-order stages", () => {
	it("a later stage supplying the occupancy completes the earlier expense-only stage", () => {
		const sc = subject("q14")
		// settlement arrives FIRST, the usage/settlement pair arrives out of order
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
			effectiveCapacity: 500,
			stage: "settlement",
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			reportedInputTotal: 100,
			stage: "usage",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.logicalRequests).toBe(1)
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(100)
		expect(report.coverage).toBe("complete")
	})

	it("a denial is never overwritten by a later weaker delivery", () => {
		const sc = subject("q14b")
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			requestOccupancy: { state: "unknown", attemptCount: 3 },
			stage: "usage",
		})
		recordContextAccountingObservation(sc, {
			occurrenceKey: `${sc}#X`,
			reportedInputTotal: 100,
			stage: "settlement",
		})
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.occupancy.finalValue).toBeNull()
		expect(report.snapshot.occupancy.coverage).toBe("unavailable")
		expect(report.snapshot.occupancy.unknownObservations).toBe(1)
	})
})

describe("Q16 subject lifetime: session x incarnation isolation", () => {
	it("two incarnations in ONE session never share an accumulator", () => {
		const session = subject("q16s")
		authorizeContextAccountingScope(session, "incarnation-A")
		authorizeContextAccountingScope(session, "incarnation-B")
		recordContextAccountingObservation(session, { occurrenceKey: `${session}/A#1`, reportedInputTotal: 111 }, "incarnation-A")
		recordContextAccountingObservation(session, { occurrenceKey: `${session}/B#1`, reportedInputTotal: 222 }, "incarnation-B")
		const a = cutHostContextAccountingReportForSession(session, "incarnation-A")
		const b = cutHostContextAccountingReportForSession(session, "incarnation-B")
		expect(a.snapshot.reportedInput.inclusiveTotal).toBe(111)
		expect(b.snapshot.reportedInput.inclusiveTotal).toBe(222)
		expect(a.snapshot.logicalRequests).toBe(1)
		expect(b.snapshot.logicalRequests).toBe(1)
	})

	it("a stale event from a RELEASED incarnation is rejected", () => {
		const session = subject("q16r")
		authorizeContextAccountingScope(session, "incarnation-A")
		recordContextAccountingObservation(session, { occurrenceKey: `${session}/A#1`, reportedInputTotal: 111 }, "incarnation-A")
		const before = cutHostContextAccountingReportForSession(session, "incarnation-A")
		expect(before.snapshot.reportedInput.inclusiveTotal).toBe(111)
		// the incarnation ended; a late delivery cannot reopen it
		recordContextAccountingObservation(session, { occurrenceKey: `${session}/A#2`, reportedInputTotal: 999 }, "incarnation-A")
		const after = cutHostContextAccountingReportForSession(session, "incarnation-A")
		expect(after.snapshot.reportedInput.inclusiveTotal).toBe(111)
	})

	it("a foreign session/incarnation subject is independent", () => {
		const mine = subject("q16m")
		const foreign = subject("q16f")
		// The FOREIGN subject is deliberately NOT authorised: an un-admitted
		// incarnation stays observationally closed (unavailable), so no delivery
		// for it can ever be admitted.
		authorizeContextAccountingScope(mine, "inc-1")
		recordContextAccountingObservation(mine, { occurrenceKey: `${mine}#1`, reportedInputTotal: 10 }, "inc-1")
		const mineReport = cutHostContextAccountingReportForSession(mine, "inc-1")
		const foreignReport = cutHostContextAccountingReportForSession(foreign, "inc-1")
		expect(mineReport.snapshot.reportedInput.inclusiveTotal).toBe(10)
		expect(foreignReport.coverage).toBe("unavailable")
		expect(foreignReport.snapshot.reportedInput.inclusiveTotal).toBeNull()
	})
})

describe("Q17 reported-input conservation", () => {
	it("repeated cumulative updates keep the maximum, never a sum", () => {
		const sc = subject("q17")
		// cumulative totals: 500 -> 900 -> 1840
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 500 })
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#2`, reportedInputTotal: 900 })
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#3`, reportedInputTotal: 1840 })
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(1840)
		expect(report.snapshot.logicalRequests).toBe(3)
	})

	it("a repeated delivery of one cumulative update does not double count", () => {
		const sc = subject("q17b")
		for (let i = 0; i < 5; i += 1) {
			recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 500 })
		}
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(500)
		expect(report.snapshot.logicalRequests).toBe(1)
	})

	it("a genuine zero is a measured value, distinct from unavailable", () => {
		const sc = subject("q17c")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 0 })
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.reportedInput.coverage).toBe("available")
		expect(report.snapshot.reportedInput.inclusiveTotal).toBe(0)
		expect(report.markdown).toContain("- reported input total (inclusive): 0")
	})

	it("an absent cache counter stays unavailable, never a fabricated zero", () => {
		const sc = subject("q17d")
		recordContextAccountingObservation(sc, { occurrenceKey: `${sc}#1`, reportedInputTotal: 100 })
		const report = cutHostContextAccountingReportForSession(sc)
		expect(report.snapshot.reportedInput.cacheReadTotal).toBeNull()
		expect(report.snapshot.reportedInput.cacheWriteTotal).toBeNull()
	})
})
