/**
 * ACT-CLINEMM-RCT-01-C1-C1 — R05-A retention priority, feasible-event
 * fallback, truthful origin classification and required envelope metadata.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — the actual bounded recorder, the actual
 * production selector (`applyEvolutionTimelineBudget`) and the actual
 * whole-record serializer (exact UTF-8 JSON), driven by synthetic harmless
 * inputs. NOT LIVE, not a connected kernel capture.
 */

import { describe, expect, it } from "vitest"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	serializeTwlEvolutionTimelineWindow,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "./evolution-timeline"

const ORIGIN_TOKENS = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
] as const
type OriginToken = (typeof ORIGIN_TOKENS)[number]

const PRIORITY_APPLIED = "priority_retention_applied"
const PRIORITY_NOT_RETAINED = "priority_anchors_not_retained"
const OMITTED_REASON = "export_byte_budget_omitted"
const TRUNCATED_REASON = "emitted_history_truncated"
const METADATA_TOKENS = new Set<string>([
	...ORIGIN_TOKENS,
	PRIORITY_APPLIED,
	PRIORITY_NOT_RETAINED,
	OMITTED_REASON,
	TRUNCATED_REASON,
])

function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error(`expected available window, got unavailable: ${r.reason}`)
	return r
}

function originTokensOf(w: TwlEvolutionTimelineWindow): OriginToken[] {
	return ORIGIN_TOKENS.filter((t) => w.coverage.reasons.includes(t))
}

function originTokenOf(w: TwlEvolutionTimelineWindow): OriginToken | null {
	const tokens = originTokensOf(w)
	return tokens.length === 1 ? (tokens[0] as OriginToken) : null
}

/**
 * INDEPENDENT cost/admission oracle. It does NOT call the selector: it builds
 * the exact whole-record envelope the contract requires for an emitted subset
 * (events + conserved counts + REQUIRED metadata) and measures its exact
 * serialized UTF-8 size.
 */
function oracleBytes(
	base: TwlEvolutionTimelineWindow,
	keepIndices: readonly number[],
	required: {
		readonly origin: OriginToken
		readonly priority: typeof PRIORITY_APPLIED | typeof PRIORITY_NOT_RETAINED | null
	},
): number {
	const events = keepIndices.map((i) => base.events[i]!).map((e) => ({ ...e, affectedRefs: [...e.affectedRefs] }))
	const omitted = base.counts.retained - events.length
	const carried = base.coverage.reasons.filter((r) => !METADATA_TOKENS.has(r))
	const reasons = [
		...new Set([
			...carried,
			OMITTED_REASON,
			TRUNCATED_REASON,
			...(required.priority === null ? [] : [required.priority]),
			required.origin,
		]),
	]
	const envelope: TwlEvolutionTimelineWindow = {
		...base,
		events,
		lowerOrdinal: events.length > 0 ? events[0]!.ordinal : null,
		upperOrdinal: events.length > 0 ? events[events.length - 1]!.ordinal : null,
		counts: { ...base.counts, emittedEvents: events.length, omittedForExport: omitted },
		coverage: {
			...base.coverage,
			taskHistory: omitted > 0 && base.coverage.taskHistory === "complete" ? "partial" : base.coverage.taskHistory,
			emittedHistory: omitted > 0 && base.coverage.emittedHistory === "complete" ? "partial" : base.coverage.emittedHistory,
			reasons,
		},
		truncatedForExport: omitted > 0,
	}
	return exactUtf8ByteLength(envelope)
}

/** Contract invariants that hold for EVERY emitted retention outcome. */
function assertTruthfulEnvelope(outcome: TwlEvolutionTimelineWindow, cap: number): void {
	expect(exactUtf8ByteLength(outcome)).toBeLessThanOrEqual(cap)
	expect(serializeTwlEvolutionTimelineWindow(outcome)).toBe(JSON.stringify(outcome))
	const ordinals = outcome.events.map((e) => e.ordinal)
	expect(new Set(ordinals).size).toBe(ordinals.length)
	expect([...ordinals].sort((a, b) => a - b)).toEqual(ordinals)
	expect(outcome.counts.retained).toBe(outcome.counts.emittedEvents + outcome.counts.omittedForExport)
	expect(outcome.counts.emittedEvents).toBe(ordinals.length)
	// Exactly ONE origin status is always present — never optional, never two.
	expect(originTokensOf(outcome).length).toBe(1)
	// The CURRENT priority outcome is unambiguous: at most ONE token, and
	// exactly one whenever anything was omitted (never stale + current together,
	// never a duplicated current token across a rebudget).
	const applied = outcome.coverage.reasons.filter((r) => r === PRIORITY_APPLIED).length
	const notRetained = outcome.coverage.reasons.filter((r) => r === PRIORITY_NOT_RETAINED).length
	expect(applied + notRetained).toBeLessThanOrEqual(1)
	if (outcome.counts.omittedForExport > 0) {
		expect(outcome.coverage.reasons).toContain(OMITTED_REASON)
		expect(outcome.coverage.reasons).toContain(TRUNCATED_REASON)
		expect(applied + notRetained).toBe(1)
	}
}

function frozenAnchorWindow(): TwlEvolutionTimelineWindow {
	const rec = createTwlEvolutionTimelineRecorder({
		sessionId: "S",
		taskId: "T",
		retainedCap: 50,
		exportByteBudget: 128 * 1024,
	})
	rec.recordCommitted({
		reconciled: false,
		transitionId: "tr-1",
		beforeRevision: 0,
		afterRevision: 1,
		family: "propose_breakdown",
		affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
	})
	rec.recordCommitted({
		reconciled: false,
		transitionId: "tr-2",
		beforeRevision: 1,
		afterRevision: 2,
		family: "record_round",
	})
	return asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
}

describe("ACT-CLINEMM-RCT-01-C1-C1 A1 — a single infeasible anchor never suppresses affordable evidence", () => {
	it("selects the affordable ordinary event when the oversized anchor cannot fit", () => {
		const base = frozenAnchorWindow()
		expect(base.events.map((e) => e.family)).toEqual(["propose_breakdown", "record_round"])
		// The oversized anchor envelope (complete metadata) must NOT fit...
		const anchorCost = oracleBytes(base, [0], { origin: "origin_known_original", priority: PRIORITY_APPLIED })
		// ...while the ordinary lower-priority event envelope truthfully does.
		const ordinaryCost = oracleBytes(base, [1], {
			origin: "origin_omitted_for_export",
			priority: PRIORITY_NOT_RETAINED,
		})
		expect(ordinaryCost).toBeLessThan(anchorCost)
		// Budget admits the ordinary event only: the anchor is infeasible.
		const budget = ordinaryCost
		expect(anchorCost).toBeGreaterThan(budget)
		const out = asWindow(applyEvolutionTimelineBudget(base, budget))
		assertTruthfulEnvelope(out, budget)
		// The lower-priority feasible event is emitted; the infeasible anchor is not.
		expect(out.events.map((e) => e.ordinal)).toEqual([2])
		expect(out.events[0]?.family).toBe("record_round")
		expect(out.counts.omittedForExport).toBe(1)
		expect(out.events.length).toBeGreaterThan(0)
	})

	it("keeps the anchor whenever it is affordable and adds later feasible events greedily", () => {
		const base = frozenAnchorWindow()
		const bothCost = oracleBytes(base, [0, 1], { origin: "origin_known_original", priority: PRIORITY_APPLIED })
		const out = asWindow(applyEvolutionTimelineBudget(base, exactUtf8ByteLength(base)))
		// Full fit returns the unchanged authoritative window.
		expect(out).toEqual(base)
		expect(originTokenOf(out)).toBe("origin_known_original")
		const clipped = asWindow(applyEvolutionTimelineBudget(base, bothCost))
		assertTruthfulEnvelope(clipped, bothCost)
		expect(clipped.events.map((e) => e.ordinal)).toEqual([1, 2])
		expect(clipped.counts.omittedForExport).toBe(0)
	})
})

describe("ACT-CLINEMM-RCT-01-C1-C1 A2 — required metadata is part of fit, never optional", () => {
	it("never emits an anchor while silently dropping priority_retention_applied", () => {
		const base = frozenAnchorWindow()
		const anchorCost = oracleBytes(base, [0], { origin: "origin_known_original", priority: PRIORITY_APPLIED })
		// Boundary sweep: anchor envelope cost -1 / cost / cost +1.
		for (const cap of [anchorCost - 1, anchorCost, anchorCost + 1]) {
			const out = asWindow(applyEvolutionTimelineBudget(base, cap))
			assertTruthfulEnvelope(out, cap)
			const keptAnchor = out.events.some((e) => e.ordinal === 1)
			if (keptAnchor && out.counts.omittedForExport > 0) {
				// A retained anchor on a truncated outcome MUST carry the metadata.
				expect(out.coverage.reasons).toContain(PRIORITY_APPLIED)
				expect(originTokenOf(out)).toBe("origin_known_original")
			}
		}
	})

	it("rejects a cap below the truthful minimum envelope with typed unavailability (no oversized object)", () => {
		const base = frozenAnchorWindow()
		const emptyCost = oracleBytes(base, [], { origin: "origin_omitted_for_export", priority: PRIORITY_NOT_RETAINED })
		const tooSmall = applyEvolutionTimelineBudget(base, emptyCost - 1)
		expect(tooSmall.available).toBe(false)
		if (tooSmall.available === false) expect(tooSmall.reason).toBe("export_budget_exceeds_minimum_envelope")
		expect("events" in tooSmall).toBe(false)
		const atMinimum = asWindow(applyEvolutionTimelineBudget(base, emptyCost))
		assertTruthfulEnvelope(atMinimum, emptyCost)
		expect(atMinimum.events.length).toBe(0)
		expect(originTokenOf(atMinimum)).toBe("origin_omitted_for_export")
	})

	it("is idempotent under a repeated budget and never restores a dropped event", () => {
		const base = frozenAnchorWindow()
		const budget = oracleBytes(base, [1], { origin: "origin_omitted_for_export", priority: PRIORITY_NOT_RETAINED })
		const once = asWindow(applyEvolutionTimelineBudget(base, budget))
		const twice = asWindow(applyEvolutionTimelineBudget(once, budget))
		expect(twice.events.map((e) => e.ordinal)).toEqual(once.events.map((e) => e.ordinal))
		expect(originTokenOf(twice)).not.toBe("origin_known_original")
		expect(twice.counts.omittedForExport).toBeGreaterThanOrEqual(once.counts.omittedForExport)
	})
})

describe("ACT-CLINEMM-RCT-01-C1-C1 A3 — truthful origin knowledge after eviction/restoration", () => {
	function evictedOriginWindow(): TwlEvolutionTimelineWindow {
		const rec = createTwlEvolutionTimelineRecorder({
			sessionId: "S",
			taskId: "T",
			retainedCap: 3,
			exportByteBudget: 128 * 1024,
		})
		rec.recordCommitted({ reconciled: false, transitionId: "t1", beforeRevision: 0, afterRevision: 1, family: "initialize" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "t2",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "t3",
			beforeRevision: 2,
			afterRevision: 3,
			family: "record_round",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "t4",
			beforeRevision: 3,
			afterRevision: 4,
			family: "record_round",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "t5",
			beforeRevision: 4,
			afterRevision: 5,
			family: "decompose_item",
		})
		return asWindow(rec.freeze({ snapshotRevision: 5, snapshotOrigin: "live" }))
	}

	it("does not promote the earliest retained decomposition to the historical origin after eviction", () => {
		const w = evictedOriginWindow()
		expect(w.counts.evicted).toBe(2)
		expect(w.events.map((e) => e.family)).toEqual(["record_round", "record_round", "decompose_item"])
		// The observation evicted the prefix: the retained decompose_item is the
		// EARLIEST RETAINED, never the known original.
		expect(originTokenOf(w)).toBe("origin_earliest_retained")
		expect(originTokenOf(w)).not.toBe("origin_known_original")
		// Full-fit outcome keeps that truth.
		const full = asWindow(applyEvolutionTimelineBudget(w, exactUtf8ByteLength(w)))
		expect(originTokenOf(full)).toBe("origin_earliest_retained")
	})

	it("reports omitted-for-export rather than claiming no decomposition was observed", () => {
		const w = evictedOriginWindow()
		// The truthful minimum (empty) envelope admits no event at all, so the
		// retained decompose_item is dropped for export, not reported absent.
		const tight = oracleBytes(w, [], { origin: "origin_omitted_for_export", priority: PRIORITY_NOT_RETAINED })
		const out = asWindow(applyEvolutionTimelineBudget(w, tight))
		assertTruthfulEnvelope(out, tight)
		expect(out.events.some((e) => e.family === "decompose_item")).toBe(false)
		expect(originTokenOf(out)).toBe("origin_omitted_for_export")
	})

	it("reports known-absent decomposition only for a complete observation with no decomposition", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({ reconciled: false, transitionId: "t1", beforeRevision: 0, afterRevision: 1, family: "initialize" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "t2",
			beforeRevision: 1,
			afterRevision: 2,
			family: "record_round",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" }))
		expect(originTokenOf(w)).toBe("origin_no_decomposition_observed")
	})

	it("reports unknown prior history for a restored baseline and for an unobserved prefix", () => {
		const restored = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		restored.recordBaselineLoaded({ revision: 17 })
		const rw = asWindow(restored.freeze({ snapshotRevision: 17, snapshotOrigin: "live" }))
		expect(originTokenOf(rw)).toBe("origin_unknown_prior_history")

		const partial = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		partial.recordCommitted({
			reconciled: false,
			transitionId: "p1",
			beforeRevision: 4,
			afterRevision: 5,
			family: "record_round",
		})
		const pw = asWindow(partial.freeze({ snapshotRevision: 5, snapshotOrigin: "live" }))
		expect(originTokenOf(pw)).toBe("origin_unknown_prior_history")
	})
})

describe("ACT-CLINEMM-RCT-01-C1-C1 A4 — separate structural, refusal/recovery and terminal classes", () => {
	const CAP = 2048

	function counterexampleWindow(): TwlEvolutionTimelineWindow {
		const rec = createTwlEvolutionTimelineRecorder({
			sessionId: "S",
			taskId: "T",
			retainedCap: 50,
			exportByteBudget: 128 * 1024,
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-init",
			beforeRevision: 0,
			afterRevision: 1,
			family: "initialize",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-breakdown",
			beforeRevision: 1,
			afterRevision: 2,
			family: "propose_breakdown",
		})
		rec.recordNonCommitted({
			eventClass: "refused",
			family: "attest_semantic_completion",
			beforeRevision: 2,
			afterRevision: 2,
			candidateRevision: 3,
		})
		for (let i = 0; i < 24; i += 1) {
			rec.recordCommitted({
				reconciled: false,
				transitionId: `tr-round-${i}`,
				beforeRevision: i + 2,
				afterRevision: i + 3,
				family: "record_round",
			})
		}
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-terminal",
			beforeRevision: 26,
			afterRevision: 27,
			family: "evaluate_completion",
		})
		return asWindow(rec.freeze({ snapshotRevision: 27, snapshotOrigin: "live" }))
	}

	it("retains first decomposition, latest refusal and authoritative terminal under saturation", () => {
		const base = counterexampleWindow()
		expect(base.events.length).toBe(28)
		const out = asWindow(applyEvolutionTimelineBudget(base, CAP))
		assertTruthfulEnvelope(out, CAP)
		const ordinals = out.events.map((e) => e.ordinal)
		// ordinal 1 initialize (not decomposition), 2 propose_breakdown,
		// 3 refused, 4..27 record_round, 28 committed evaluate_completion.
		expect(ordinals).toContain(2)
		expect(ordinals).toContain(3)
		expect(ordinals).toContain(28)
		expect(ordinals).not.toContain(1)
		expect(out.coverage.reasons).toContain(PRIORITY_APPLIED)
		expect(originTokenOf(out)).toBe("origin_known_original")
		// Terminal class is distinct from the refusal class: the refused attempt
		// at ordinal 3 is never the terminal anchor.
		expect(out.events.find((e) => e.ordinal === 3)?.eventClass).toBe("refused")
		expect(out.events.find((e) => e.ordinal === 28)?.eventClass).toBe("committed_acknowledged")
	})

	it("treats a refused terminal-family attempt and a non-advancing commit as non-terminal", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({ reconciled: false, transitionId: "c1", beforeRevision: 0, afterRevision: 1, family: "initialize" })
		rec.recordNonCommitted({
			eventClass: "refused",
			family: "evaluate_completion",
			beforeRevision: 1,
			afterRevision: 1,
		})
		// A committed observation that did NOT advance the revision carries no
		// terminal authority.
		rec.recordCommitted({
			reconciled: false,
			transitionId: "c2",
			beforeRevision: 1,
			afterRevision: 1,
			family: "evaluate_completion",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		// A non-advancing (malformed) committed pseudo-commit means the whole-cut
		// observation is NOT complete (chainOk=false -> partial_history), so a
		// POSITIVE no-decomposition absence cannot be asserted. Conservative
		// downgrade to unknown prior history (R05-A-C1 R1 malformed-event negative).
		expect(originTokenOf(w)).toBe("origin_unknown_prior_history")
		// Under a tight budget the refusal/recovery anchor survives; no terminal
		// anchor is invented from a family name alone.
		const tight = asWindow(applyEvolutionTimelineBudget(w, 1200))
		assertTruthfulEnvelope(tight, 1200)
		expect(tight.events.some((e) => e.ordinal === 2)).toBe(true)
	})
})

describe("ACT-CLINEMM-RCT-01-C1-C1-C1 W1 — reproduced origin/rebudget semantics (R1–R4)", () => {
	it("R1: does not certify the historical original when a revision gap precedes the first substantive decomposition", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r1-init",
			beforeRevision: 0,
			afterRevision: 1,
			family: "initialize",
		})
		// Revision 1 -> 2 is MISSING: the prefix through the first substantive
		// event (the decompose_item 2 -> 3) is NOT contiguous.
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r1-dec",
			beforeRevision: 2,
			afterRevision: 3,
			family: "decompose_item",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("partial_history")
		expect(w.coverage.reasons).toContain("commit_chain_gap")
		// A gap before the first observed structural event leaves the historical
		// first unproven: it is at best the earliest RETAINED one.
		expect(originTokenOf(w)).not.toBe("origin_known_original")
		expect(originTokenOf(w)).toBe("origin_earliest_retained")
	})

	it("R1 negative: observer failure or a conflicting delivery never certify the original", () => {
		const failed = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		failed.recordCommitted({
			reconciled: false,
			transitionId: "f1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
		})
		failed.markObserverFailed("controlled")
		const fw = asWindow(failed.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(originTokenOf(fw)).not.toBe("origin_known_original")

		const conflict = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		conflict.recordCommitted({
			reconciled: false,
			transitionId: "c1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
		})
		// A conflicting redelivery of the SAME identity (different endpoints).
		conflict.recordCommitted({
			reconciled: false,
			transitionId: "c1",
			beforeRevision: 0,
			afterRevision: 9,
			family: "propose_breakdown",
		})
		const cw = asWindow(conflict.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
		expect(cw.coverage.timelineObservation).toBe("conflicting")
		expect(originTokenOf(cw)).not.toBe("origin_known_original")
	})

	it("R2: does not claim positive absence of decomposition when the observation has an unobserved suffix", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r2-init",
			beforeRevision: 0,
			afterRevision: 1,
			family: "initialize",
		})
		const w = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
		expect(w.coverage.timelineObservation).toBe("partial_history")
		expect(w.coverage.reasons).toContain("unobserved_suffix")
		// The unobserved suffix may contain a decomposition, so a positive
		// whole-cut absence cannot be asserted: history is UNKNOWN, not absent.
		expect(originTokenOf(w)).not.toBe("origin_no_decomposition_observed")
		expect(originTokenOf(w)).toBe("origin_unknown_prior_history")
	})

	it("R3: never certifies known_original when the actual original is omitted and only a later decomposition survives", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r3-bd",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
			affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r3-dec",
			beforeRevision: 1,
			afterRevision: 2,
			family: "decompose_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r3-rr",
			beforeRevision: 2,
			afterRevision: 3,
			family: "record_round",
		})
		const base = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
		expect(originTokenOf(base)).toBe("origin_known_original")
		// Derive the separating threshold from ACTUAL complete candidate costs: the
		// later decompose_item (ordinal 2) alone is cheaper than the original
		// propose_breakdown carrying eight affected refs (ordinal 1) alone.
		const laterOnly = oracleBytes(base, [1], { origin: "origin_omitted_for_export", priority: PRIORITY_APPLIED })
		const originalOnly = oracleBytes(base, [0], { origin: "origin_known_original", priority: PRIORITY_APPLIED })
		expect(originalOnly).toBeGreaterThan(laterOnly)
		const out = asWindow(applyEvolutionTimelineBudget(base, laterOnly))
		assertTruthfulEnvelope(out, laterOnly)
		// The later decomposition is emitted; the actual original is omitted.
		expect(out.events.map((e) => e.ordinal)).toEqual([2])
		expect(out.counts.omittedForExport).toBeGreaterThan(0)
		// A later event can never stand in for the omitted original.
		expect(originTokenOf(out)).not.toBe("origin_known_original")
		expect(originTokenOf(out)).toBe("origin_omitted_for_export")
	})

	it("R4: carries exactly one unambiguous current priority outcome on a tighter rebudget", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r4-bd",
			beforeRevision: 0,
			afterRevision: 1,
			family: "propose_breakdown",
			affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r4-dec",
			beforeRevision: 1,
			afterRevision: 2,
			family: "decompose_item",
		})
		rec.recordCommitted({
			reconciled: false,
			transitionId: "r4-rr",
			beforeRevision: 2,
			afterRevision: 3,
			family: "record_round",
		})
		const base = asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
		// ACT-CLINEMM-RCT-01-C2-C1: the additive affected-evidence status enlarged
		// every event envelope, so the separating caps are RE-EVALUATED from the
		// actual complete candidate cost (exactly as R3 above does) instead of a
		// magic byte count. The assertions below are UNCHANGED and still exact.
		const twoEventCap = oracleBytes(base, [0, 1], {
			origin: "origin_known_original",
			priority: PRIORITY_APPLIED,
		})
		const first = asWindow(applyEvolutionTimelineBudget(base, twoEventCap))
		assertTruthfulEnvelope(first, twoEventCap)
		expect(first.events.map((e) => e.ordinal)).toEqual([1, 2])
		expect(first.coverage.reasons).toContain(PRIORITY_APPLIED)
		expect(first.coverage.reasons).not.toContain(PRIORITY_NOT_RETAINED)
		expect(originTokenOf(first)).toBe("origin_known_original")
		// Rebudget the ALREADY-truncated outcome under a tighter cap: the exact
		// truthful MINIMUM envelope, which admits no event at all.
		const minEnvelopeCap = oracleBytes(first, [], {
			origin: "origin_omitted_for_export",
			priority: PRIORITY_NOT_RETAINED,
		})
		const rebudget = asWindow(applyEvolutionTimelineBudget(first, minEnvelopeCap))
		assertTruthfulEnvelope(rebudget, minEnvelopeCap)
		expect(rebudget.events.length).toBe(0)
		const applied = rebudget.coverage.reasons.filter((r) => r === PRIORITY_APPLIED).length
		const notRetained = rebudget.coverage.reasons.filter((r) => r === PRIORITY_NOT_RETAINED).length
		// Exactly one CURRENT, unambiguous priority outcome — no stale contradiction.
		expect(applied + notRetained).toBe(1)
		expect(notRetained).toBe(1)
		expect(applied).toBe(0)
		// Cumulative omission and conservation are preserved; origin is not upgraded.
		expect(rebudget.counts.retained).toBe(rebudget.counts.emittedEvents + rebudget.counts.omittedForExport)
		expect(originTokenOf(rebudget)).toBe("origin_omitted_for_export")
	})
})
