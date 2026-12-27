/**
 * ACT-CLINEMM-RCT-01-C2-C1 — X04 (pure extraction table) and X05 (bounded
 * recorder observation).
 *
 * EVIDENCE CLASS: PURE_UNIT for the extraction rows; SYNTHETIC_REAL for the
 * recorder rows (real recorder instance, synthetic stimulus). The expected
 * identity sets here are stated INDEPENDENTLY of the helper: each row writes
 * down what the field/relation contract requires and compares.
 */
import { describe, expect, it } from "vitest"
import { extractAffectedItemIdentities } from "./affected-references"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	serializeTwlEvolutionTimelineWindow,
	TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS,
	TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS,
	type TwlEvolutionTimelineWindow,
} from "./evolution-timeline"

function item(itemId: string, overrides: Partial<TWLWorkItemJson> = {}): TWLWorkItemJson {
	return {
		itemId,
		parentItemId: null,
		title: `title-${itemId}`,
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond-${itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		assuranceRequirement: "semantic",
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		...overrides,
	}
}

function snapshot(revision: number, items: TWLWorkItemJson[], overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	return {
		schemaVersion: 4,
		sessionId: "S",
		taskId: "T",
		revision,
		status: { kind: "active" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 3 },
		suspended: false,
		lastTransitionId: `tr-${revision}`,
		terminalReason: null,
		completionPolicy: "semantic_attestation_authorized",
		...overrides,
	}
}

const extract = (before: TWLSnapshotJson | null, after: TWLSnapshotJson | null) =>
	extractAffectedItemIdentities({ kind: "acknowledged", before, after })

describe("ACT-CLINEMM-RCT-01-C2-C1 — X04: pure extraction table", () => {
	it("X04a: added and removed identities are affected", () => {
		const before = snapshot(1, [item("a"), item("b")])
		const after = snapshot(2, [item("a"), item("c")])
		expect(extract(before, after)).toMatchObject({ status: "known", identities: ["b", "c"] })
	})

	it("X04b: an identical endpoint pair is a CERTIFIED KNOWN-EMPTY set, distinct from unknown", () => {
		const before = snapshot(1, [item("a"), item("b")])
		const after = snapshot(2, [item("a"), item("b")])
		expect(extract(before, after)).toMatchObject({ status: "known", identities: [] })
		// the same comparison without a valid before endpoint is UNKNOWN, never empty
		expect(extract(null, after).status).toBe("unavailable")
	})

	it("X04c: a SAME-COUNT edge rewire affects BOTH endpoints, not merely an edge count", () => {
		const before = snapshot(1, [item("a", { dependencies: ["b"] }), item("b"), item("c")])
		const after = snapshot(2, [item("a", { dependencies: ["c"] }), item("b"), item("c")])
		expect(extract(before, after)).toMatchObject({ status: "known", identities: ["a", "b", "c"] })
	})

	it("X04d: a relation REMOVAL affects both endpoints; an unrelated item stays excluded", () => {
		const before = snapshot(1, [item("a", { parentItemId: "root" }), item("root"), item("z")])
		const after = snapshot(2, [item("a"), item("root"), item("z")])
		expect(extract(before, after)).toMatchObject({ status: "known", identities: ["a", "root"] })
	})

	it("X04e: an owner change implicates the old AND new existing owner; a quantum-only change implicates nobody", () => {
		const before = snapshot(1, [item("a"), item("b")], { activeItemId: "a" })
		const after = snapshot(2, [item("a"), item("b")], { activeItemId: "b" })
		expect(extract(before, after)).toMatchObject({ status: "known", identities: ["a", "b"] })
		const quantumOnly = snapshot(2, [item("a"), item("b")], {
			activeItemId: "a",
			quantum: { roundsUsed: 2, roundLimit: 3 },
		})
		expect(extract(before, quantumOnly)).toMatchObject({ status: "known", identities: [] })
	})

	it("X04f: per-item facts are quiet unless the AUTHORITATIVE value changed", () => {
		const before = snapshot(1, [item("a"), item("b", { blockers: [] })])
		const after = snapshot(2, [item("a"), item("b", { blockers: ["blocked"] })])
		expect(extract(before, after)).toMatchObject({ status: "known", identities: ["b"] })
		const counted = snapshot(2, [item("a", { chargedRoundIds: ["r1"] }), item("b")])
		expect(extract(before, counted)).toMatchObject({ status: "known", identities: ["a"] })
	})

	it("X04g: array order and JSON property order never change the answer (permutation invariance)", () => {
		const before = snapshot(1, [item("a", { dependencies: ["b", "c"] }), item("b"), item("c")])
		const afterItems = [item("a", { dependencies: ["c", "b"] }), item("c"), item("b")]
		const reordered = snapshot(2, afterItems)
		const propReordered = snapshot(
			2,
			afterItems.map((i) => ({ ...i })),
		)
		expect(extract(before, reordered)).toEqual(extract(before, propReordered))
		expect(extract(before, propReordered)).toMatchObject({ status: "known", identities: [] })
	})

	it("X04h: malformed inputs FAIL CLOSED to unknown — never a certified empty set", () => {
		const good = snapshot(1, [item("a")])
		expect(extract(good, snapshot(2, [item("a"), item("a")])).status).toBe("unavailable")
		expect(extract(good, snapshot(2, [item("a"), item("")])).status).toBe("unavailable")
		expect(extract(good, snapshot(2, [item("a")], { sessionId: "OTHER" })).status).toBe("unavailable")
		expect(extract(good, snapshot(1, [item("a")])).status).toBe("unavailable")
		expect(extract(good, null).status).toBe("unavailable")
		// maintained allocation counters with a missing item counter: unestablished fact
		expect(extract(good, snapshot(2, [item("a")], { allocationTracking: true })).status).toBe("unavailable")
		// a legacy snapshot (no allocationTracking) is truthfully compared, not refused
		expect(extract(good, snapshot(2, [item("a")])).status).toBe("known")
	})

	it("X04i: baseline/initialize is explicitly NOT APPLICABLE — not a zero claim", () => {
		const after = snapshot(1, [item("root")])
		const r = extractAffectedItemIdentities({ kind: "not_applicable", before: null, after })
		expect(r.status).toBe("not_applicable")
		expect(r.identities).toEqual([])
		expect(r.status).not.toBe("known")
	})

	describe("ACT-CLINEMM-RCT-01-C2-C1 — X05: bounded recorder observation", () => {
		it("X05a: dedupe-before-cap yields the exact known partition emitted + omitted", () => {
			const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
			const distinct = Array.from({ length: 11 }, (_, i) => `id-${String(i).padStart(2, "0")}`)
			// repeated identities must NOT consume cap slots
			rec.recordCommitted({
				reconciled: false,
				transitionId: "tr-x1",
				beforeRevision: 0,
				afterRevision: 1,
				family: "decompose_item",
				affectedStatus: "known",
				affectedRefs: [...distinct, ...distinct, "id-00", "id-01"],
			})
			const w = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
			expect(w.available).toBe(true)
			if (w.available !== true) return
			const e = w.events[0]!
			expect(e.affectedStatus).toBe("known")
			expect(e.affectedRefs.length).toBe(TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS)
			// exact partition: 11 distinct = 8 emitted + 3 omitted
			expect(e.affectedRefs.length + e.affectedRefsOmitted).toBe(11)
			expect(e.affectedRefsOmitted).toBe(3)
			expect(new Set(e.affectedRefs).size).toBe(e.affectedRefs.length)
			expect(w.coverage.graphJoin).toBe("unavailable")
		})

		it("X05b: deterministic aliases independent of input order; no raw identity is serialized", () => {
			const build = (order: readonly string[]) => {
				const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
				rec.recordCommitted({
					reconciled: false,
					transitionId: "tr-x2",
					beforeRevision: 0,
					afterRevision: 1,
					family: "decompose_item",
					affectedStatus: "known",
					affectedRefs: order,
				})
				const w = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
				if (w.available !== true) throw new Error("expected available window")
				return w
			}
			const forward = build(["id-a", "id-b", "id-c"])
			const reversed = build(["id-c", "id-b", "id-a"])
			expect(forward.events[0]!.affectedRefs).toEqual(reversed.events[0]!.affectedRefs)
			const serialized = serializeTwlEvolutionTimelineWindow(forward)
			for (const raw of ["id-a", "id-b", "id-c"]) expect(serialized).not.toContain(raw)
			for (const alias of forward.events[0]!.affectedRefs) expect(alias).toMatch(/^rf-\d+$/)
		})

		it("X05c: an overlong/multibyte identity is omitted and COUNTED, never emitted or upgraded", () => {
			const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
			const overlong = "é".repeat(TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS + 1)
			rec.recordCommitted({
				reconciled: false,
				transitionId: "tr-x3",
				beforeRevision: 0,
				afterRevision: 1,
				family: "decompose_item",
				affectedStatus: "known",
				affectedRefs: ["ok-id", overlong],
			})
			const w = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
			if (w.available !== true) throw new Error("expected available window")
			const e = w.events[0]!
			expect(e.affectedRefs.length).toBe(1)
			expect(e.affectedRefsOmitted).toBe(1)
			expect(w.coverage.reasons).toContain("affected_reference_unjoinable")
			expect(serializeTwlEvolutionTimelineWindow(w)).not.toContain("é")
		})

		it("X05d: a duplicate delivery is idempotent; a conflicting affected observation is classified, not overwritten", () => {
			const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
			const base = {
				reconciled: false,
				transitionId: "tr-x4",
				beforeRevision: 0,
				afterRevision: 1,
				family: "decompose_item" as const,
			}
			rec.recordCommitted({ ...base, affectedStatus: "known", affectedRefs: ["a", "b"] })
			rec.recordCommitted({ ...base, affectedStatus: "known", affectedRefs: ["b", "a"] })
			// a later delivery that would UPGRADE the evidence is a conflict, not a repair
			rec.recordCommitted({ ...base, affectedStatus: "known", affectedRefs: ["a", "b", "c"] })
			const w = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
			if (w.available !== true) throw new Error("expected available window")
			expect(w.events.length).toBe(1)
			expect(w.counts.duplicates).toBe(1)
			expect(w.counts.conflicts).toBe(1)
			expect(w.events[0]!.affectedRefs.length).toBe(2)
			expect(w.events[0]!.affectedRefsOmitted).toBe(0)
			expect(w.coverage.reasons).toContain("conflicting_committed_identity")
		})

		it("X05e: an unavailable delivery never invents a set; known-empty is a different statement", () => {
			const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
			rec.recordCommitted({
				reconciled: false,
				transitionId: "tr-x5",
				beforeRevision: 0,
				afterRevision: 1,
				family: "decompose_item",
				affectedStatus: "unavailable",
				affectedRefs: ["must-not-appear"],
			})
			rec.recordCommitted({
				reconciled: false,
				transitionId: "tr-x6",
				beforeRevision: 1,
				afterRevision: 2,
				family: "decompose_item",
				affectedStatus: "known",
				affectedRefs: [],
			})
			const w = rec.freeze({ snapshotRevision: 2, snapshotOrigin: "live" })
			if (w.available !== true) throw new Error("expected available window")
			expect(w.events[0]!.affectedStatus).toBe("unavailable")
			expect(w.events[0]!.affectedRefs.length).toBe(0)
			expect(w.events[0]!.affectedRefsOmitted).toBe(0)
			expect(w.events[1]!.affectedStatus).toBe("known")
			expect(w.events[1]!.affectedRefs.length).toBe(0)
		})

		it("X05f: whole-envelope UTF-8 budgeting stays truthful; a repeated budget never restores evidence", () => {
			const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
			for (let i = 0; i < 6; i += 1) {
				rec.recordCommitted({
					reconciled: false,
					transitionId: `tr-b${i}`,
					beforeRevision: i,
					afterRevision: i + 1,
					family: i === 0 ? "propose_breakdown" : "decompose_item",
					affectedStatus: "known",
					affectedRefs: ["id-a", "id-b", "id-c"],
				})
			}
			const base = rec.freeze({ snapshotRevision: 6, snapshotOrigin: "live" })
			if (base.available !== true) throw new Error("expected available window")
			expect(exactUtf8ByteLength(base)).toBeLessThanOrEqual(128 * 1024)
			const tight = applyEvolutionTimelineBudget(base, 1200)
			if (tight.available !== true) throw new Error("expected available window")
			expect(exactUtf8ByteLength(tight)).toBeLessThanOrEqual(1200)
			expect(tight.counts.retained).toBe(tight.counts.emittedEvents + tight.counts.omittedForExport)
			// repeated budget can only omit more, never restore
			const again = applyEvolutionTimelineBudget(tight, 1200)
			if (again.available !== true) throw new Error("expected available window")
			expect(again.events.length).toBeLessThanOrEqual(tight.events.length)
			expect(tight.events.length).toBeLessThan(base.events.length)
			const w: TwlEvolutionTimelineWindow = again
			expect(w.coverage.graphJoin).toBe("unavailable")
		})
	})

	it("X04j: legacy unknown allocation counters are distinct from a committed zero", () => {
		const before = snapshot(1, [item("a")])
		const zeroed = snapshot(2, [item("a", { expiryCount: 0, renewalCount: 0, renewalPending: false })])
		expect(extract(before, zeroed)).toMatchObject({ status: "known", identities: ["a"] })
	})
})
