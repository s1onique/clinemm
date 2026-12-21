/**
 * ACT-CLINEMM-TDP-03-C1 — W2.3 correspondence harness.
 *
 * Each I01–I08 row maps ONE abstract obligation in
 * tools/formal-verification/verification/tdp03.dispatch-attribution.dfy to the
 * ACTUAL TypeScript functions that implement it, and executes them. The
 * abstract expectation is specified independently (not derived from the runtime
 * output): the test compares the runtime result with the abstract expectation.
 *
 * EVIDENCE CLASS: SYNTHETIC (pure finite contract correspondence). The real
 * production-seam witness for the dispatch boundary is a SEPARATE evidence file
 * (tdp03c1.dispatch-authority.discriminator.test.ts) and composes with this
 * through the same identity/admission/projection functions.
 */

import { describe, expect, it } from "vitest"
import {
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportDispatchAttributionEvidence,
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

/** Abstract expectation: known-subtotal = owned bucket sum + ownerless + unattributed. */
function bucketSumOf(partition: {
	owned: readonly { subtotal: { value: number | null } }[]
	ownerlessKnown: { value: number | null }
	unattributedKnown: { value: number | null }
}): number {
	return (
		partition.owned.reduce((sum, bucket) => sum + (bucket.subtotal.value ?? 0), 0) +
		(partition.ownerlessKnown.value ?? 0) +
		(partition.unattributedKnown.value ?? 0)
	)
}

// ---------------------------------------------------------------------------
// I01 DispatchBindingPreserved
// ---------------------------------------------------------------------------
describe("I01 DispatchBindingPreserved", () => {
	it("receipt admission, projection and later selection never relabel the frozen dispatch binding", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k, "A")
		s.admitReceipt(receipt(k))
		s.captureDispatch({
			key: key("req-2"),
			committedLedgerRevision: 9,
			activeItemId: "B",
			bindingReadable: true,
			boundAtMonotonicMs: 20,
		})
		const frozen = s.recordFor(k)
		expect(frozen?.ownerClassification).toBe("owned")
		expect(frozen?.ownerItemId).toBe("A")
		expect(frozen?.revisionKnown).toBe(true)
		expect(frozen?.committedLedgerRevision).toBe(3)
	})
	it("negative control: a receipt alone never creates a dispatch", () => {
		const s = store()
		expect(s.admitReceipt(receipt(key("req-ghost"))).kind).toBe("unmatched")
		expect(s.project().invocations).toHaveLength(0)
	})
})

// ---------------------------------------------------------------------------
// I02 ScopedReceiptAdmission
// ---------------------------------------------------------------------------
describe("I02 ScopedReceiptAdmission", () => {
	it("foreign scope and unmatched (same session/receiptId, different preparation id) cannot change state", () => {
		const s = store()
		capture(s, key("req-1"))
		const accountingOf = () =>
			summarizeAttribution(s.project()).map((r) => ({
				metric: r.metric,
				eligibleUnique: r.eligibleUnique,
				knownCount: r.knownCount,
				unknownCount: r.unknownCount,
				partitions: r.partitions,
			}))
		const before = JSON.stringify(accountingOf())
		expect(s.admitReceipt(receipt(key("req-1", { sessionId: "other" }))).kind).toBe("foreign_scope")
		expect(s.admitReceipt(receipt(key("req-2"))).kind).toBe("unmatched")
		// the certified accounting is UNCHANGED; only safe diagnostic counts moved
		expect(JSON.stringify(accountingOf())).toBe(before)
		expect(s.coverage().foreignScopeReceipts).toBe(1)
		expect(s.coverage().unmatchedReceipts).toBe(1)
	})
	it("negative control (predecessor global-rid dedup mismatch): same receiptId in a DIFFERENT full key is not treated as one invocation", () => {
		const s = store()
		capture(s, key("req-1"))
		capture(s, key("req-2"))
		expect(s.admitReceipt(receipt(key("req-1"))).kind).toBe("applied")
		expect(s.admitReceipt(receipt(key("req-2"))).kind).toBe("applied")
		// two distinct invocations counted independently
		expect(summarizeAttribution(s.project())[0]?.eligibleUnique).toBe(2)
	})
})

// ---------------------------------------------------------------------------
// I03 UniqueDeliveryAccounting
// ---------------------------------------------------------------------------
describe("I03 UniqueDeliveryAccounting", () => {
	it("identical replay is idempotent; same-id/same-revision conflict is classified and never double counted", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(receipt(k))
		expect(s.admitReceipt(receipt(k)).kind).toBe("duplicate")
		const conflict = s.admitReceipt(receipt(k, { metrics: { ...receipt(k).metrics, inputTokens: knownMetric(99) } }))
		expect(conflict.kind).toBe("conflict")
		// C2 R01 — the disputed quantity is NOT certified as an exact known
		// subtotal: the invocation is unknown (knownCount 0, unknown conserved).
		const report = summarizeAttribution(s.project())[0]
		expect(report?.knownCount).toBe(0)
		expect(report?.unknownCount).toBe(1)
		expect(report?.eligibleUnique).toBe(1)
		expect(report?.partitions).toHaveLength(0)
		expect(report?.unknownReason).toBe("receipt_ambiguous")
	})
	it("only a source-authorized revision update changes the effective contribution", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		// C2 R03 — a cumulative replacement requires a SOURCE-CERTIFIED ordinal
		// on both receipts; numeric revision strings alone are not authority.
		s.admitReceipt(receipt(k, { revisionOrdinal: knownMetric(1), revisionOrderCertified: true }))
		const ordered = s.admitReceipt(
			receipt(k, {
				receiptRevision: "2",
				revisionOrdinal: knownMetric(2),
				revisionOrderCertified: true,
				metrics: { ...receipt(k).metrics, inputTokens: knownMetric(25) },
			}),
		)
		expect(ordered.kind).toBe("update_applied")
		expect(summarizeAttribution(s.project())[0]?.partitions[0]?.populationSubtotal.value).toBe(25)
		// an UNCERTIFIED (unorderable) revision cannot replace a certified value
		const unordered = store()
		capture(unordered, k)
		unordered.admitReceipt(receipt(k))
		const refusedUnordered = unordered.admitReceipt(
			receipt(k, { receiptRevision: "2", metrics: { ...receipt(k).metrics, inputTokens: knownMetric(20) } }),
		)
		expect(refusedUnordered.kind).toBe("unsupported_semantics")
		const u = store()
		capture(u, k)
		u.admitReceipt(receipt(k, { revisionSemantics: "unsupported" }))
		const refused = u.admitReceipt(
			receipt(k, {
				receiptRevision: "2",
				revisionSemantics: "unsupported",
				metrics: { ...receipt(k).metrics, inputTokens: knownMetric(77) },
			}),
		)
		expect(refused.kind).toBe("unsupported_semantics")
		// an unsupported revision left the invocation AMBIGUOUS: no exact total is claimed
		const report = summarizeAttribution(u.project())[0]
		expect(report?.knownCount).toBe(0)
		expect(report?.partitions).toHaveLength(0)
		expect(report?.unknownReason).toBe("receipt_ambiguous")
		expect(report?.coverage).toBe("partial")
	})
})

// ---------------------------------------------------------------------------
// I04 LogicalAttemptSeparation
// ---------------------------------------------------------------------------
describe("I04 LogicalAttemptSeparation", () => {
	it("attempt rows do not create logical dispatches or double-count included usage; unknown logical usage stays eligible", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(receipt(k, { metrics: { ...receipt(k).metrics, inputTokens: knownMetric(10) } }))
		s.certifyAttemptSubmission(k, "pa-1")
		const attempt = s.admitReceipt(
			receipt(k, {
				receiptId: "att-1",
				providerAttemptId: "pa-1",
				metrics: { ...receipt(k).metrics, basis: "attempt", inputTokens: knownMetric(500) },
			}),
		)
		expect(attempt.kind).toBe("applied")
		const report = summarizeAttribution(s.project())[0]
		expect(report?.eligibleUnique).toBe(1)
		expect(report?.partitions[0]?.populationSubtotal.value).toBe(10)
		expect(report?.attemptBasisIncluded).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// I05 KnownUnknownPartition
// ---------------------------------------------------------------------------
describe("I05 KnownUnknownPartition", () => {
	it("known+unknown is exhaustive and disjoint; known zero is a value, absent is unknown", () => {
		const s = store()
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		s.admitReceipt(receipt(key("req-1"), { metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(0) } }))
		const report = summarizeAttribution(s.project()).find((r) => r.metric === "inputTokens")
		expect(report?.knownCount).toBe(1)
		expect(report?.unknownCount).toBe(1)
		expect((report?.knownCount ?? 0) + (report?.unknownCount ?? 0)).toBe(report?.eligibleUnique)
		// known zero contributes 0 but is counted as known
		expect(report?.partitions[0]?.populationSubtotal.value).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// I06 AttributionConservation
// ---------------------------------------------------------------------------
describe("I06 AttributionConservation", () => {
	it("independently summed population subtotal equals the disjoint owner/ownerless/unattributed bucket sum", () => {
		const s = store()
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		capture(s, key("req-3"), "B")
		capture(s, key("req-4"), null)
		s.admitReceipt(receipt(key("req-1"), { metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(11) } }))
		s.admitReceipt(receipt(key("req-2"), { metrics: { ...receipt(key("req-2")).metrics, inputTokens: knownMetric(13) } }))
		s.admitReceipt(receipt(key("req-3"), { metrics: { ...receipt(key("req-3")).metrics, inputTokens: knownMetric(17) } }))
		s.admitReceipt(receipt(key("req-4"), { metrics: { ...receipt(key("req-4")).metrics, inputTokens: knownMetric(19) } }))
		const partition = summarizeAttribution(s.project())[0]?.partitions[0]
		expect(partition?.populationSubtotal.value).toBe(11 + 13 + 17 + 19)
		expect(bucketSumOf(partition as never)).toBe(partition?.populationSubtotal.value)
	})
})

// ---------------------------------------------------------------------------
// I07 UsageBasisSoundness
// ---------------------------------------------------------------------------
describe("I07 UsageBasisSoundness", () => {
	it("reported and estimated populations are separate; a known field counts when another is unknown", () => {
		const s = store()
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		s.admitReceipt(
			receipt(key("req-1"), {
				metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(100), semantics: "provider_reported" },
			}),
		)
		s.admitReceipt(
			receipt(key("req-2"), {
				metrics: { ...receipt(key("req-2")).metrics, inputTokens: knownMetric(400), semantics: "estimated" },
			}),
		)
		const report = summarizeAttribution(s.project()).find((r) => r.metric === "inputTokens")
		expect(report?.partitions.find((p) => p.semantics === "provider_reported")?.populationSubtotal.value).toBe(100)
		expect(report?.partitions.find((p) => p.semantics === "estimated")?.populationSubtotal.value).toBe(400)
		// known field independent of a missing sibling field
		const s2 = store()
		capture(s2, key("req-1"), "A")
		s2.admitReceipt(
			receipt(key("req-1"), {
				metrics: { ...receipt(key("req-1")).metrics, inputTokens: knownMetric(8), outputTokens: { known: false } },
			}),
		)
		const reports = summarizeAttribution(s2.project())
		expect(reports.find((r) => r.metric === "inputTokens")?.knownCount).toBe(1)
		expect(reports.find((r) => r.metric === "outputTokens")?.unknownCount).toBe(1)
	})
	it("negative control (wrong-basis): cache categories are never added into an inclusive input total", () => {
		const s = store()
		const k = key("req-1")
		capture(s, k)
		s.admitReceipt(
			receipt(k, {
				metrics: {
					...receipt(k).metrics,
					inputTokens: knownMetric(100),
					cacheReadTokens: knownMetric(30),
					cacheBasis: "inclusive",
				},
			}),
		)
		// the input subtotal is the reported input value, never input+cache
		expect(summarizeAttribution(s.project())[0]?.partitions[0]?.populationSubtotal.value).toBe(100)
	})
})

// ---------------------------------------------------------------------------
// I08 CoverageAndOmission
// ---------------------------------------------------------------------------
describe("I08 CoverageAndOmission", () => {
	it("eviction omits and discloses coverage; an evicted identity cannot be revived as a new certified dispatch", () => {
		const s = store({ capacityInvocations: 2 })
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		capture(s, key("req-3"), "B")
		expect(s.coverage().recordsEvicted).toBe(1)
		expect(capture(s, key("req-1"), "A")).toBeNull()
		expect(s.coverage().evictedReplayRefused).toBe(1)
		const report = summarizeAttribution(s.project())[0]
		expect(report?.coverage).toBe("partial")
		expect(report?.omitted.recordsEvicted).toBe(1)
	})
	it("degraded identity coverage is exported truthfully and no misleading complete total is claimed", () => {
		const s = store({ capacityInvocations: 1, capacityEvictedTombstones: 1 })
		capture(s, key("req-1"), "A")
		capture(s, key("req-2"), "A")
		capture(s, key("req-3"), "A")
		const exported = exportDispatchAttributionEvidence(s.project(), 50000)
		expect(exported.kind).toBe("evidence")
		if (exported.kind !== "evidence") return
		expect(exported.replayDetection).toBe("degraded")
		const parsed = JSON.parse(exported.serialized) as {
			replayDetection: string
			metrics: Array<{ coverage: string; replayDetection: string }>
		}
		expect(parsed.replayDetection).toBe("degraded")
		expect(parsed.metrics.every((m) => m.coverage !== "complete_relative_to_retained")).toBe(true)
	})
})
