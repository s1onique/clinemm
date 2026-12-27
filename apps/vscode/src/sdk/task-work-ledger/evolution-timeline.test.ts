/**
 * ACT-CLINEMM-TDP-02-C1 — corrected bounded timeline module tests (R01–R08).
 *
 * EVIDENCE CLASS: SYNTHETIC (pure module, no production seam). Production-seam
 * witnesses live in task-work-ledger.evolution-timeline.tdp02.test.ts.
 */

import { describe, expect, it } from "vitest"
import {
	applyEvolutionTimelineBudget,
	classifyTwlOperationFamily,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	serializeTwlEvolutionTimelineWindow,
	TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN,
	TWL_EVOLUTION_TIMELINE_MAX_RETAIN,
	TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "./evolution-timeline"

function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error(`expected available window, got unavailable: ${r.reason}`)
	return r
}

describe("ACT-CLINEMM-TDP-02-C1 — allowlisted operation families (privacy)", () => {
	it("maps known tags and collapses unknown/free-form tags to `other`", () => {
		expect(classifyTwlOperationFamily("propose_breakdown")).toBe("propose_breakdown")
		expect(classifyTwlOperationFamily("select_item")).toBe("select_item")
		expect(classifyTwlOperationFamily("SECRET sk-live-abc123 <script>")).toBe("other")
		expect(classifyTwlOperationFamily(undefined)).toBe("other")
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — certified commit vs non-commit taxonomy", () => {
	it("classifies acknowledged and reconciled commits distinctly and never counts a refusal/not_persisted as a commit", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "ack-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
		})
		rec.recordCommitted({
			reconciled: true,
			transitionId: "rec-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
		})
		rec.recordNonCommitted({ eventClass: "refused", family: "select_item", beforeRevision: 2, afterRevision: 2 })
		rec.recordNonCommitted({ eventClass: "not_persisted", family: "record_round", beforeRevision: 2, afterRevision: 2 })
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(w.events.map((e) => e.eventClass)).toEqual([
			"committed_acknowledged",
			"committed_reconciled",
			"refused",
			"not_persisted",
		])
		expect(w.counts.uniqueCommits).toBe(2)
		expect(w.counts.deliveries).toBe(4)
		expect(w.coverage.timelineObservation).toBe("complete_window")
		expect(w.coverage.graphJoin).toBe("unavailable")
		expect(w.coverage.uniqueCommits).toBe("exact")
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — idempotent dedup and conflict detection (R05)", () => {
	it("counts a repeated delivery of the same commit once, keeps distinct commits", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-2",
			beforeRevision: 1,
			afterRevision: 2,
			family: "checkpoint_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(w.events.length).toBe(2)
		expect(w.counts.deliveries).toBe(3)
		expect(w.counts.duplicates).toBe(1)
		expect(w.counts.uniqueCommits).toBe(2)
		expect(w.coverage.timelineObservation).toBe("complete_window")
	})

	it("flags a conflicting identity at the same transition as invalid evidence (rejected, counted)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 5,
			afterRevision: 6,
			family: "select_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("conflicting")
		expect(w.coverage.reasons).toContain("conflicting_committed_identity")
		expect(w.counts.conflicts).toBe(1)
		expect(w.events.length).toBe(1)
	})

	it("does not inflate uniqueCommits for a missing identity; reports an explicit lower bound (R05)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({ reconciled: false, transitionId: null, beforeRevision: 0, afterRevision: 1, family: "select_item" })
		rec.recordCommitted({ reconciled: false, transitionId: null, beforeRevision: 0, afterRevision: 1, family: "select_item" })
		const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(w.counts.uniqueCommits).toBe(0)
		expect(w.counts.commitsWithoutIdentity).toBe(2)
		expect(w.coverage.uniqueCommits).toBe("lower_bound")
		expect(w.events[0]?.identityStatus).toBe("unavailable")
		expect(w.events[0]?.transitionAlias).toBeNull()
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — bounded retention and coverage (R04/R06/R08)", () => {
	it("caps the retained ring at the configured cap, reports retention_truncated and eviction count", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 3 })
		for (let i = 0; i < 5; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-${i}`,
				beforeRevision: i + 1,
				afterRevision: i + 2,
				family: "record_round",
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 6, snapshotOrigin: "live" }))
		expect(w.events.length).toBe(3)
		expect(w.counts.retained).toBe(3)
		expect(w.counts.evicted).toBe(2)
		expect(w.counts.uniqueEvents).toBe(5)
		expect(w.coverage.timelineObservation).toBe("retention_truncated")
		// Conservation: uniqueEvents = retained + evicted.
		expect(w.counts.uniqueEvents).toBe(w.counts.retained + w.counts.evicted)
	})

	it("clamps the retained cap and export budget (non-finite -> default) (R08)", () => {
		const def = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		expect(asWindow(def.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })).limits.retainedCap).toBe(
			TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN,
		)
		const huge = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 99999 })
		expect(asWindow(huge.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })).limits.retainedCap).toBe(
			TWL_EVOLUTION_TIMELINE_MAX_RETAIN,
		)
		const nan = createTwlEvolutionTimelineRecorder({
			sessionId: "S",
			taskId: "T",
			retainedCap: Number.NaN,
			exportByteBudget: Infinity,
		})
		const nl = asWindow(nan.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })).limits
		expect(nl.retainedCap).toBe(TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN)
		expect(Number.isFinite(nl.exportByteBudget)).toBe(true)
	})

	it("reports unavailable snapshot as an OUTER unavailable result (R06) and restored baseline as partial history (R04)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		// An established empty window at revision 0 IS a complete task history.
		const live = asWindow(rec.freeze({ snapshotRevision: 0, snapshotOrigin: "live" }))
		expect(live.coverage.timelineObservation).toBe("known_empty")
		expect(live.coverage.taskHistory).toBe("complete")
		// An unavailable snapshot is a typed OUTER unavailable result — never a
		// window claiming contradictory zero counts or known-empty history.
		const unavail = rec.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
		expect(unavail.available).toBe(false)
		if (unavail.available === false) expect(unavail.reason).toBe("snapshot_unavailable")
		expect("events" in unavail).toBe(false)
		rec.recordBaselineLoaded({ revision: 17 })
		const restored = asWindow(rec.freeze({ snapshotRevision: 17, snapshotOrigin: "live" }))
		expect(restored.coverage.timelineObservation).toBe("partial_history")
		expect(restored.coverage.taskHistory).toBe("partial")
		expect(restored.coverage.reasons).toContain("restored_baseline_prior_history_unknown")
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — cut validation (R02)", () => {
	it("rejects a mismatched snapshot cut (future certified event) as typed unavailable", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-2",
			beforeRevision: 2,
			afterRevision: 3,
			family: "select_item",
		})
		const bad = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
		expect(bad.available).toBe(false)
		if (bad.available === false) expect(bad.reason).toBe("snapshot_cut_mismatch")
		const ok = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
		// The cut is valid (no future event), but the chain starts at revision 1
		// with no observed origin at 0 — an unknown prefix cannot claim complete
		// history (C2-R02).
		expect(ok.endRevision).toBe(3)
		expect(ok.coverage.timelineObservation).toBe("partial_history")
		expect(ok.coverage.reasons).toContain("unobserved_prefix")
	})

	it("does not count a candidate revision as a committed endpoint (R02)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordNonCommitted({
			eventClass: "commit_unresolved",
			family: "decompose_item",
			beforeRevision: 1,
			afterRevision: 1,
			candidateRevision: 2,
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(w.endRevision).toBe(1)
		expect(w.events[1]?.candidateRevision).toBe(2)
		expect(w.events[1]?.afterRevision).toBe(1)
		expect(w.coverage.reasons).toContain("candidate_revision_separately_typed")
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — exact UTF-8 budget and structural privacy (R01/R03/R06)", () => {
	it("omits deterministically to fit the budget with conserved counts and exact bytes", () => {
		// ACT-CLINEMM-RCT-01-C1-C1 (R05-A): the predecessor kept only the NEWEST
		// events (tail-only). Retention is now PRIORITY-ordered: the first
		// decomposition anchor and the later decompositions are protected before
		// generic recency, so the emitted subset is no longer simply the tail.
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
		for (let i = 0; i < 20; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-${i}`,
				beforeRevision: i + 1,
				afterRevision: i + 2,
				family: "propose_breakdown",
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 21, snapshotOrigin: "live" }))
		expect(w.truncatedForExport).toBe(true)
		expect(w.counts.omittedForExport).toBeGreaterThan(0)
		expect(w.counts.retained).toBe(20)
		expect(w.counts.retained).toBe(w.counts.emittedEvents + w.counts.omittedForExport)
		expect(w.counts.emittedEvents).toBe(w.events.length)
		expect(exactUtf8ByteLength(w)).toBeLessThanOrEqual(2048)
		// The first decomposition anchor survives saturation; ordinals stay
		// strictly ascending and unique.
		const ordinals = w.events.map((e) => e.ordinal)
		expect(ordinals[0]).toBe(1)
		expect([...ordinals].sort((a, b) => a - b)).toEqual(ordinals)
		expect(new Set(ordinals).size).toBe(ordinals.length)
		expect(w.coverage.reasons).toContain("priority_retention_applied")
		expect(serializeTwlEvolutionTimelineWindow(w)).toBe(JSON.stringify(w))
	})

	it("returns typed unavailable (no oversized window) when the minimum envelope cannot fit (R01/R06)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "select_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		const tiny = applyEvolutionTimelineBudget(w, 1)
		expect(tiny.available).toBe(false)
		if (tiny.available === false) expect(tiny.reason).toBe("export_budget_exceeds_minimum_envelope")
		expect("events" in tiny).toBe(false)
	})

	it("never emits a raw model-authored affected reference; presents capture-local aliases (R03)", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
			affectedRefs: ["RAW-MODEL-SECRET-ITEM-NAME", "x".repeat(200)],
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		const serialized = JSON.stringify(w)
		expect(serialized.includes("RAW-MODEL-SECRET-ITEM-NAME")).toBe(false)
		expect(serialized.includes("x".repeat(100))).toBe(false)
		expect(w.events[0]?.affectedRefs[0]).toMatch(/^rf-\d+$/)
		// The over-long reference is unjoinable and omitted.
		expect(w.events[0]?.affectedRefsOmitted).toBe(1)
		expect(w.coverage.reasons).toContain("affected_reference_unjoinable")
		expect(w.coverage.graphJoin).toBe("unavailable")
	})

	it("carries the schema version and an opaque transition alias, never the raw identity", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "RAW-INTERNAL-IDENTITY-SECRET",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(w.schemaVersion).toBe(TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION)
		expect(w.events[0]?.transitionAlias).toMatch(/^tr-\d+$/)
		expect(JSON.stringify(w).includes("RAW-INTERNAL-IDENTITY-SECRET")).toBe(false)
	})
})

describe("ACT-CLINEMM-TDP-02-C2 — certification, continuity and completeness (R02/R03/R04)", () => {
	it("R02: a missing suffix (commit ends at 1, cut at 9) cannot claim complete history", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 9, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).not.toBe("complete_window")
		expect(w.coverage.taskHistory).not.toBe("complete")
		expect(w.coverage.reasons).toContain("unobserved_suffix")
	})

	it("R02: a known-empty recorder frozen at a nonzero revision does not claim complete task history", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		const w = asWindow(rec.freeze({ snapshotRevision: 17, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("partial_history")
		expect(w.coverage.taskHistory).toBe("partial")
		expect(w.coverage.reasons).toContain("unknown_origin")
		expect(w.coverage.reasons).toContain("unobserved_suffix")
	})

	it("R03: a non-contiguous committed chain (0->1 and 4->5 at cut 5) is not complete history", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-2",
			beforeRevision: 4,
			afterRevision: 5,
			family: "select_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 5, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("partial_history")
		expect(w.coverage.taskHistory).toBe("partial")
		expect(w.coverage.reasons).toContain("commit_chain_gap")
		expect(w.endRevision).toBe(5)
	})

	it("R03: a genuine contiguous chain 0->1->2 at cut 2 IS complete history", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		rec.recordCommitted({
			reconciled: true,
			transitionId: "tr-2",
			beforeRevision: 1,
			afterRevision: 2,
			family: "decompose_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("complete_window")
		expect(w.coverage.taskHistory).toBe("complete")
		expect(w.coverage.emittedHistory).toBe("complete")
		expect(w.startRevision).toBe(0)
		expect(w.endRevision).toBe(2)
	})

	it("R04: byte-budget omission separates observation completeness from emitted completeness", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
		for (let i = 0; i < 20; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-${i}`,
				beforeRevision: i,
				afterRevision: i + 1,
				family: "propose_breakdown",
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 20, snapshotOrigin: "live" }))
		expect(w.truncatedForExport).toBe(true)
		expect(w.counts.omittedForExport).toBeGreaterThan(0)
		// The observation window was complete before serialization; the EMITTED
		// record is not full history.
		expect(w.coverage.timelineObservation).toBe("complete_window")
		expect(w.coverage.taskHistory).toBe("partial")
		expect(w.coverage.emittedHistory).toBe("partial")
		expect(w.coverage.reasons).toContain("emitted_history_truncated")
		expect(w.counts.retained).toBe(w.counts.emittedEvents + w.counts.omittedForExport)
	})
})

describe("ACT-CLINEMM-TDP-02-C2 — immutability and outer unavailable (R05/R06)", () => {
	it("R05: mutating a returned scope does not alter the recorder or a later capture", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T-original" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const first = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		// Benign fixture mutation by an adversarial consumer.
		;(first.scope as { taskId: string }).taskId = "T-MUTATED"
		const second = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(second.scope.taskId).toBe("T-original")
		expect(first.scope.taskId).toBe("T-MUTATED")
	})

	it("R05: byte-budget saturation retains the FIRST acknowledged decomposition anchor, not tail-only newest", () => {
		// ACT-CLINEMM-RCT-01 W4 (R05): the predecessor dropped oldest events
		// first, so a saturated export lost the INITIAL acknowledged
		// decomposition (the single most load-bearing structural anchor).
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
		// Ordinal 1 = the first acknowledged decomposition (propose_breakdown).
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-init",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
		})
		// Then enough round noise to saturate the byte budget.
		for (let i = 0; i < 24; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-round-${i}`,
				beforeRevision: i + 1,
				afterRevision: i + 2,
				family: "record_round",
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 25, snapshotOrigin: "live" }))
		expect(w.truncatedForExport).toBe(true)
		expect(w.counts.omittedForExport).toBeGreaterThan(0)
		// Conservation still holds.
		expect(w.counts.retained).toBe(w.counts.emittedEvents + w.counts.omittedForExport)
		// The initial decomposition anchor (ordinal 1) MUST survive saturation.
		const anchors = w.events.filter((e) => e.ordinal === 1)
		expect(anchors.length).toBe(1)
		expect(anchors[0]?.family).toBe("propose_breakdown")
		// Ordinal order of the exported records is still strictly ascending.
		const ordinals = w.events.map((e) => e.ordinal)
		expect([...ordinals].sort((a, b) => a - b)).toEqual(ordinals)
		// Exact UTF-8 budget is still respected.
		expect(exactUtf8ByteLength(w)).toBeLessThanOrEqual(2048)
	})

	it("R05: byte-budget saturation retains the latest critical refusal/recovery anchor", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 2048 })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-init",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
		})
		// A critical refusal happens early, then many noisy commits follow.
		rec.recordNonCommitted({
			eventClass: "refused",
			family: "attest_semantic_completion",
			beforeRevision: 1,
			afterRevision: 1,
			candidateRevision: 2,
		})
		for (let i = 0; i < 24; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-round-${i}`,
				beforeRevision: i + 1,
				afterRevision: i + 2,
				family: "record_round",
			})
		}
		const w = asWindow(rec.freeze({ snapshotRevision: 25, snapshotOrigin: "live" }))
		expect(w.truncatedForExport).toBe(true)
		const refused = w.events.filter((e) => e.eventClass === "refused")
		expect(refused.length).toBe(1)
	})

	it("R06: freezing an unavailable snapshot after an observed commit returns outer unavailable, not vanishing counts", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const unavail = rec.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
		expect(unavail.available).toBe(false)
		if (unavail.available === false) expect(unavail.reason).toBe("snapshot_unavailable")
		expect("counts" in unavail).toBe(false)
		// The next successful freeze still reflects the observed commit.
		const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(w.counts.deliveries).toBe(1)
		expect(w.counts.retained).toBe(1)
	})
})
