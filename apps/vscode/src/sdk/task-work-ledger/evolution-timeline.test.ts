/**
 * ACT-CLINEMM-TDP-02 — pure bounded timeline module tests.
 *
 * EVIDENCE CLASS: SYNTHETIC (pure module, no production seam).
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
} from "./evolution-timeline"

describe("ACT-CLINEMM-TDP-02 — allowlisted operation families (privacy)", () => {
	it("maps known tags and collapses unknown/free-form tags to `other`", () => {
		expect(classifyTwlOperationFamily("propose_breakdown")).toBe("propose_breakdown")
		expect(classifyTwlOperationFamily("select_item")).toBe("select_item")
		expect(classifyTwlOperationFamily("SECRET sk-live-abc123 <script>")).toBe("other")
		expect(classifyTwlOperationFamily(undefined)).toBe("other")
	})
})

describe("ACT-CLINEMM-TDP-02 — certified commit vs non-commit taxonomy", () => {
	it("classifies acknowledged and reconciled commits distinctly and never counts a refusal/not_persisted as a commit", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-ack-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
		})
		rec.recordCommitted({
			reconciled: true,
			transitionId: "tr-rec-1",
			beforeRevision: 2,
			afterRevision: 3,
			family: "propose_breakdown",
		})
		rec.recordNonCommitted({ eventClass: "refused", family: "select_item", beforeRevision: 3, afterRevision: 3 })
		rec.recordNonCommitted({ eventClass: "not_persisted", family: "record_round", beforeRevision: 3, afterRevision: 3 })
		const w = rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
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
	})
})

describe("ACT-CLINEMM-TDP-02 — idempotent dedup and conflict detection", () => {
	it("counts a repeated delivery of the same commit once, keeps distinct commits", () => {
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
			family: "checkpoint_item",
		})
		const w = rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" })
		expect(w.events.length).toBe(2)
		expect(w.counts.deliveries).toBe(3)
		expect(w.counts.uniqueCommits).toBe(2)
		expect(w.coverage.timelineObservation).toBe("complete_window")
	})

	it("flags a conflicting identity at the same transition as invalid evidence", () => {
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
			transitionId: "tr-1",
			beforeRevision: 5,
			afterRevision: 6,
			family: "select_item",
		})
		const w = rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
		expect(w.coverage.timelineObservation).toBe("conflicting")
		expect(w.coverage.reasons).toContain("conflicting_committed_identity")
	})
})

describe("ACT-CLINEMM-TDP-02 — bounded retention and coverage", () => {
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
		const w = rec.freeze({ snapshotRevision: 6, snapshotOrigin: "live" })
		expect(w.events.length).toBe(3)
		expect(w.counts.retained).toBe(3)
		expect(w.counts.evicted).toBe(2)
		expect(w.counts.uniqueEvents).toBe(5)
		expect(w.coverage.timelineObservation).toBe("retention_truncated")
	})

	it("clamps the retained cap to the hard ceiling and defaults to the default", () => {
		const def = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		expect(def.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }).limits.retainedCap).toBe(
			TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN,
		)
		const huge = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 99999 })
		expect(huge.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }).limits.retainedCap).toBe(
			TWL_EVOLUTION_TIMELINE_MAX_RETAIN,
		)
	})

	it("reports known_empty distinct from an unavailable snapshot cut", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		const live = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
		expect(live.counts.retained).toBe(0)
		expect(live.coverage.timelineObservation).toBe("known_empty")
		const unavail = rec.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
		expect(unavail.coverage.reasons).toContain("snapshot_unavailable")
	})
})

describe("ACT-CLINEMM-TDP-02 — exact UTF-8 byte budget", () => {
	it("drops oldest events deterministically with explicit omission to fit the budget", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", retainedCap: 50, exportByteBudget: 900 })
		for (let i = 0; i < 20; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-${i}`,
				beforeRevision: i + 1,
				afterRevision: i + 2,
				family: "propose_breakdown",
			})
		}
		const w = rec.freeze({ snapshotRevision: 21, snapshotOrigin: "live" })
		expect(w.truncatedForExport).toBe(true)
		expect(w.counts.omittedForExport).toBeGreaterThan(0)
		expect(w.counts.retained).toBe(20)
		expect(w.events.length + w.counts.omittedForExport).toBe(20)
		expect(exactUtf8ByteLength(w)).toBeLessThanOrEqual(900)
		const ordinals = w.events.map((e) => e.ordinal)
		expect(ordinals[ordinals.length - 1]).toBe(20)
		expect(serializeTwlEvolutionTimelineWindow(w)).toBe(JSON.stringify(w))
	})

	it("fails closed to a typed unavailable reason when even the minimum envelope does not fit", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "select_item",
		})
		const w = rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
		const tiny = applyEvolutionTimelineBudget(w, 1)
		expect(tiny.events.length).toBe(0)
		expect(tiny.coverage.timelineObservation).toBe("unavailable")
		expect(tiny.coverage.reasons).toContain("export_budget_exceeds_minimum_envelope")
	})

	it("carries the schema version and no raw model text in an event", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
			affectedRefs: ["x".repeat(200)],
		})
		const w = rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
		expect(w.schemaVersion).toBe(TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION)
		expect(w.events[0]?.transitionAlias).toMatch(/^tr-\d+$/)
		expect((w.events[0]?.affectedRefs[0] ?? "").length).toBeLessThanOrEqual(64)
	})
})
