/**
 * ACT-CLINEMM-TDP-03-C2-ACCOUNTING-INTEGRITY-AND-PRODUCTION-COMPOSITION-CLOSURE-01.
 *
 * W1 — the FIVE reproduced accounting defects (R01–R05) as executable witnesses
 * against the corrected bounded attribution store.
 *
 * EVIDENCE CLASS: SYNTHETIC (isolated finite contract — the store contract only;
 * no runtime, no provider, no incident export). Each test records the reviewer's
 * predecessor observation in its comment and asserts the corrected outcome.
 */

import { describe, expect, it } from "vitest"
import {
	type DispatchAttributionScope,
	DispatchAttributionStore,
	knownMetric,
	type LogicalInvocationKey,
	summarizeAttribution,
	type UsageReceipt,
} from "../task-work-ledger/dispatch-attribution"

const SCOPE: DispatchAttributionScope = { sessionId: "s", taskId: "t", observationEpoch: 0 }

function key(prep: string, overrides: Partial<LogicalInvocationKey> = {}): LogicalInvocationKey {
	return {
		sessionId: "s",
		taskId: "t",
		observationEpoch: 0,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: prep,
		...overrides,
	}
}

function receipt(k: LogicalInvocationKey, overrides: Partial<UsageReceipt> = {}): UsageReceipt {
	return {
		receiptId: "r-1",
		receiptRevision: "1",
		key: k,
		providerAttemptId: null,
		serviceDurationMs: knownMetric(50),
		finality: "final",
		revisionSemantics: "cumulative_replacement",
		metrics: {
			inputTokens: knownMetric(10),
			outputTokens: knownMetric(5),
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "logical",
			semantics: "provider_reported",
			providerId: null,
		},
		...overrides,
	}
}

function store(options = {}) {
	return new DispatchAttributionStore(SCOPE, options)
}

function capture(s: DispatchAttributionStore, k: LogicalInvocationKey, owner: string | null = "A") {
	return s.captureDispatch({
		key: k,
		committedLedgerRevision: 3,
		activeItemId: owner,
		bindingReadable: true,
		boundAtMonotonicMs: 10,
	})
}

function inputReport(s: DispatchAttributionStore) {
	return summarizeAttribution(s.project()).find((r) => r.metric === "inputTokens")
}

// ---------------------------------------------------------------------------
// R01 — Conflict and exact known contribution
// ---------------------------------------------------------------------------
describe("R01 conflict cannot remain certified exact known usage", () => {
	it("disputed same-id/same-revision quantity is omitted from known subtotal (unknown conserved) while unaffected invocations stay", () => {
		// predecessor: prior value 10 remained an exact known subtotal
		const s = store()
		const k = key("req-1")
		capture(s, k, "A")
		capture(s, key("req-2"), "A")
		// unaffected invocation keeps a certified known value
		expect(s.admitReceipt(receipt(key("req-2"), { receiptId: "r-2" })).kind).toBe("applied")
		// identified replay is idempotent
		expect(s.admitReceipt(receipt(k)).kind).toBe("applied")
		expect(s.admitReceipt(receipt(k)).kind).toBe("duplicate")
		// same id + revision, DIFFERENT content is a classified conflict
		const conflict = s.admitReceipt(receipt(k, { metrics: { ...receipt(k).metrics, inputTokens: knownMetric(99) } }))
		expect(conflict.kind).toBe("conflict")
		const report = inputReport(s)
		// the disputed invocation is UNKNOWN, not a certified known value
		expect(report?.eligibleUnique).toBe(2)
		expect(report?.unknownCount).toBe(1)
		expect(report?.knownCount).toBe(1)
		// the affected metric is omitted from the certified known subtotal; the
		// unaffected invocation still contributes its known 10
		expect(report?.partitions[0]?.populationSubtotal.value).toBe(10)
		expect(report?.unknownReason).toBe("receipt_ambiguous")
		expect(report?.coverage).toBe("partial")
	})

	it("a disputed physical attempt is marked disputed and is not a certified attempt", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k, "A")
		const att = receipt(k, {
			receiptId: "att-1",
			providerAttemptId: "pa-1",
			metrics: { ...receipt(k).metrics, basis: "attempt", inputTokens: knownMetric(500) },
		})
		s.certifyAttemptSubmission(k, "pa-1")
		expect(s.admitReceipt(att).kind).toBe("applied")
		expect(s.coverage().attemptsRetained).toBe(1)
		// conflicting content for the same attempt identity/revision
		const conflict = s.admitReceipt(
			receipt(k, {
				receiptId: "att-1",
				providerAttemptId: "pa-1",
				metrics: { ...receipt(k).metrics, basis: "attempt", inputTokens: knownMetric(777) },
			}),
		)
		expect(conflict.kind).toBe("conflict")
		expect(s.coverage().attemptsDisputed).toBe(1)
		// C6 — the disputed submission STAYS in the population (attemptCount=1) but
		// its value is removed from the known subtotal and counted unknown.
		expect(s.project().invocations[0]?.attemptCount).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R02 — Degraded identity knowledge is not certified uniqueness
// ---------------------------------------------------------------------------
describe("R02 lost identity cannot regain certified uniqueness", () => {
	it("after tombstone loss an oblivious replay under another owner is refused and disclosed, not counted", () => {
		// predecessor: old invocation admitted with unverified_after_identity_loss,
		// new owner B, still counted eligibleUnique=1 known subtotal 10
		const s = store({ capacityInvocations: 1, capacityEvictedTombstones: 1 })
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A") // evicts req-1 -> tombstone[req-1]
		capture(s, key("req-3"), "A") // evicts req-2 -> tombstone overflows -> degraded
		expect(s.coverage().identityCoverage).toBe("degraded")
		const replay = capture(s, key("req-1"), "B")
		expect(replay).toBeNull()
		expect(s.coverage().uncertainObservations).toBe(1)
		// the forgotten identity is NOT revived as a certified invocation
		expect(s.recordFor(key("req-1"))).toBeNull()
		// a late receipt matching that key cannot attach to a certified invocation
		expect(s.admitReceipt(receipt(key("req-1"))).kind).toBe("unmatched")
		// the retained verified record (req-3) is the only eligible invocation
		expect(inputReport(s)?.eligibleUnique).toBe(1)
		expect(inputReport(s)?.knownCount).toBe(0)
		expect(inputReport(s)?.replayDetection).toBe("degraded")
		expect(inputReport(s)?.coverage).toBe("partial")
	})

	it("a genuinely new observation after degraded knowledge is refused, not silently counted", () => {
		const s = store({ capacityInvocations: 1, capacityEvictedTombstones: 1 })
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		capture(s, key("req-3"), "A") // degraded
		const fresh = capture(s, key("req-NEW"), "C")
		expect(fresh).toBeNull()
		expect(s.coverage().uncertainObservations).toBe(1)
	})

	it("duplicate still-retained and still-remembered evicted keys remain explicit; no cross-epoch reuse", () => {
		const s = store({ capacityInvocations: 2 })
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		// duplicate still-retained key
		expect(capture(s, key("req-1"), "A")).toBeNull()
		expect(s.coverage().duplicateCaptures).toBe(1)
		// cross-epoch capture is foreign scope
		expect(capture(s, key("req-X", { observationEpoch: 1 }), "A")).toBeNull()
		expect(s.coverage().foreignScopeCaptures).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R03 — Revision ordering, finality and source semantics
// ---------------------------------------------------------------------------
describe("R03 ordering and finality must be source-certified", () => {
	it("an older/unordered revision cannot replace a certified newer/final quantity", () => {
		// predecessor: effective 30 replaced by 20 where supplied ordinal makes it older
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(receipt(k, { receiptRevision: "1", revisionOrdinal: knownMetric(1), revisionOrderCertified: true }))
		const newer = s.admitReceipt(
			receipt(k, {
				receiptRevision: "2",
				revisionOrdinal: knownMetric(3),
				revisionOrderCertified: true,
				metrics: { ...receipt(k).metrics, inputTokens: knownMetric(30) },
			}),
		)
		expect(newer.kind).toBe("update_applied")
		expect(inputReport(s)?.partitions[0]?.populationSubtotal.value).toBe(30)
		// an OLDER (lower ordinal) revision must NOT regress the value to 20
		const older = s.admitReceipt(
			receipt(k, {
				receiptRevision: "3",
				revisionOrdinal: knownMetric(2),
				revisionOrderCertified: true,
				metrics: { ...receipt(k).metrics, inputTokens: knownMetric(20) },
			}),
		)
		expect(older.kind).toBe("unsupported_semantics")
		expect(inputReport(s)?.partitions[0]?.populationSubtotal.value).toBe(30)
	})

	it("an UNCERTIFIED (unorderable) revision cannot masquerade as authoritative", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(receipt(k, { receiptRevision: "1" }))
		const unordered = s.admitReceipt(
			receipt(k, { receiptRevision: "2", metrics: { ...receipt(k).metrics, inputTokens: knownMetric(20) } }),
		)
		expect(unordered.kind).toBe("unsupported_semantics")
		const report = inputReport(s)
		expect(report?.knownCount).toBe(0)
		expect(report?.unknownReason).toBe("receipt_ambiguous")
	})

	it("a provisional receipt cannot supersede a certified final one", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(
			receipt(k, {
				receiptRevision: "1",
				revisionOrdinal: knownMetric(1),
				revisionOrderCertified: true,
				finality: "final",
			}),
		)
		const provisional = s.admitReceipt(
			receipt(k, {
				receiptRevision: "2",
				revisionOrdinal: knownMetric(2),
				revisionOrderCertified: true,
				finality: "provisional",
				metrics: { ...receipt(k).metrics, inputTokens: knownMetric(40) },
			}),
		)
		expect(provisional.kind).toBe("unsupported_semantics")
		expect(inputReport(s)?.partitions[0]?.populationSubtotal.value).toBe(10)
	})

	it("known zero final usage is a value (not absence) and unknown final usage keeps the invocation eligible", () => {
		const s = store()
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		s.admitReceipt(
			receipt(key("req-1"), {
				receiptId: "rz",
				metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(0) },
			}),
		)
		s.admitReceipt(
			receipt(key("req-2"), {
				receiptId: "ru",
				finality: "final",
				metrics: { ...receipt(key("req-2")).metrics, inputTokens: { known: false } },
			}),
		)
		const report = inputReport(s)
		expect(report?.eligibleUnique).toBe(2)
		expect(report?.knownCount).toBe(1)
		expect(report?.unknownCount).toBe(1)
		expect(report?.partitions[0]?.populationSubtotal.value).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R04 — Count namespaces and checked arithmetic
// ---------------------------------------------------------------------------
describe("R04 retained attempt count reflects the current retained population", () => {
	it("an evicted invocation drops its retained attempts to 0 while historical counts stay separate", () => {
		// predecessor: attemptsRetained=1 but actual retained attempt sum was 0
		const s = store({ capacityInvocations: 1 })
		const kA = key("req-1")
		capture(s, kA, "A")
		s.certifyAttemptSubmission(kA, "pa-1")
		expect(
			s.admitReceipt(
				receipt(kA, {
					receiptId: "att-1",
					providerAttemptId: "pa-1",
					metrics: { ...receipt(kA).metrics, basis: "attempt", inputTokens: knownMetric(40) },
				}),
			).kind,
		).toBe("applied")
		expect(s.coverage().attemptsRetained).toBe(1)
		capture(s, key("req-2"), "B")
		expect(s.coverage().attemptsRetained).toBe(0)
		expect(s.coverage().attemptsAdmitted).toBe(1)
		expect(s.coverage().attemptsEvicted).toBe(1)
	})

	it("multiple attempts are counted per retained invocation and dropped together on eviction", () => {
		const s = store({ capacityInvocations: 1 })
		const kA = key("req-1")
		capture(s, kA, "A")
		for (let i = 0; i < 3; i += 1) {
			s.certifyAttemptSubmission(kA, `pa-${i}`)
			s.admitReceipt(
				receipt(kA, {
					receiptId: `att-${i}`,
					providerAttemptId: `pa-${i}`,
					metrics: { ...receipt(kA).metrics, basis: "attempt", inputTokens: knownMetric(10 + i) },
				}),
			)
		}
		expect(s.coverage().attemptsRetained).toBe(3)
		expect(s.project().invocations[0]?.attemptCount).toBe(3)
		capture(s, key("req-2"), "B")
		expect(s.coverage().attemptsRetained).toBe(0)
		expect(s.coverage().attemptsEvicted).toBe(3)
	})

	it("logical invocation counts and attempt counts stay independent (no mixing into a logical total)", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(receipt(k))
		s.admitReceipt(
			receipt(k, {
				receiptId: "att-x",
				providerAttemptId: "pa-x",
				metrics: { ...receipt(k).metrics, basis: "attempt", inputTokens: knownMetric(600) },
			}),
		)
		const report = inputReport(s)
		expect(report?.eligibleUnique).toBe(1)
		expect(report?.partitions[0]?.populationSubtotal.value).toBe(10)
		expect(report?.attemptBasisIncluded).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// R05 — Closed basis and structural admission
// ---------------------------------------------------------------------------
describe("R05 an invalid/unknown accounting basis is refused, never normalized to logical", () => {
	it("a malformed basis is refused at admission (invalid_input) and creates no logical contribution", () => {
		// predecessor: invalid basis admitted as logical, known subtotal 10
		const s = store()
		const k = key("req-1")
		capture(s, k)
		const bad = receipt(k, {
			metrics: { ...receipt(k).metrics, basis: "garbage" as unknown as UsageReceipt["metrics"]["basis"] },
		})
		const res = s.admitReceipt(bad)
		expect(res.kind).toBe("invalid_input")
		expect(res.kind === "invalid_input" && res.reason).toBe("receipt_invalid")
		const report = inputReport(s)
		expect(report?.knownCount).toBe(0)
		expect(report?.unknownCount).toBe(1)
		expect(report?.partitions).toHaveLength(0)
	})

	it("a missing/undefined basis is refused (not defaulted to logical)", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		const metrics = receipt(k).metrics as unknown as Record<string, unknown>
		delete metrics.basis
		const res = s.admitReceipt(receipt(k, { metrics: metrics as unknown as UsageReceipt["metrics"] }))
		expect(res.kind).toBe("invalid_input")
	})

	it("an attempt-basis receipt without an attempt identity is refused; valid logical/attempt cases still work", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		const noId = s.admitReceipt(
			receipt(k, {
				receiptId: "att-noid",
				metrics: { ...receipt(k).metrics, basis: "attempt" },
			}),
		)
		expect(noId.kind).toBe("invalid_input")
		expect(noId.kind === "invalid_input" && noId.reason).toBe("attempt_basis_without_attempt_identity")
		// valid logical
		expect(s.admitReceipt(receipt(k)).kind).toBe("applied")
		// valid attempt
		s.certifyAttemptSubmission(k, "pa-ok")
		expect(
			s.admitReceipt(
				receipt(k, {
					receiptId: "att-ok",
					providerAttemptId: "pa-ok",
					metrics: { ...receipt(k).metrics, basis: "attempt", inputTokens: knownMetric(70) },
				}),
			).kind,
		).toBe("applied")
		expect(inputReport(s)?.partitions[0]?.populationSubtotal.value).toBe(10)
	})

	it("wrong scope and invalid receipt structure are refused without changing certified state", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		expect(s.admitReceipt(receipt(k, { key: key("req-1", { sessionId: "other" }) })).kind).toBe("foreign_scope")
		// missing required identity structure
		expect(s.admitReceipt({ ...receipt(k), receiptId: "" } as unknown as UsageReceipt).kind).toBe("invalid_input")
		expect(inputReport(s)?.eligibleUnique).toBe(1)
		expect(inputReport(s)?.knownCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// Conservation contract (retained)
// ---------------------------------------------------------------------------
describe("Conservation contract preserved (same unit/basis/semantics)", () => {
	it("eligibleUnique partitions into known+unknown and the known subtotal equals the disjoint bucket sum", () => {
		const s = store()
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		capture(s, key("req-3"), "B")
		capture(s, key("req-4"), null) // ownerless
		s.admitReceipt(
			receipt(key("req-1"), {
				receiptId: "r1",
				metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(11) },
			}),
		)
		s.admitReceipt(
			receipt(key("req-2"), {
				receiptId: "r2",
				metrics: { ...receipt(key("req-2")).metrics, inputTokens: knownMetric(13) },
			}),
		)
		s.admitReceipt(
			receipt(key("req-3"), {
				receiptId: "r3",
				metrics: { ...receipt(key("req-3")).metrics, inputTokens: knownMetric(17) },
			}),
		)
		// req-4 has no receipt -> unknown, still eligible
		const report = inputReport(s)
		expect(report?.eligibleUnique).toBe(4)
		expect(report?.knownCount).toBe(3)
		expect(report?.unknownCount).toBe(1)
		expect((report?.knownCount ?? 0) + (report?.unknownCount ?? 0)).toBe(report?.eligibleUnique)
		const partition = report?.partitions[0]
		expect(partition?.populationSubtotal.value).toBe(11 + 13 + 17)
		const bucketSum =
			(partition?.owned ?? []).reduce((sum, b) => sum + (b.subtotal.value ?? 0), 0) +
			(partition?.ownerlessKnown.value ?? 0) +
			(partition?.unattributedKnown.value ?? 0)
		expect(bucketSum).toBe(partition?.populationSubtotal.value)
	})
})
