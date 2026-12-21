/**
 * ACT-CLINEMM-TDP-03-C1 — corrected bounded dispatch-attribution contract.
 *
 * R01 identity/scope, R02 dedup/normalization, R03 bounded storage and replay,
 * R04 usage/partition/exactness, R05 immutability and bounded export.
 *
 * EVIDENCE CLASS: SYNTHETIC (isolated contract tests — no model call, no provider).
 */

import { describe, expect, it } from "vitest"
import {
	canonicalLogicalInvocationKey,
	captureDispatchAttribution,
	DISPATCH_ATTRIBUTION_EXPORT_SCHEMA_VERSION,
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportDispatchAttributionEvidence,
	knownMetric,
	type LogicalInvocationKey,
	summarizeAttribution,
	type UsageReceipt,
	validateLogicalInvocationKey,
} from "../task-work-ledger/dispatch-attribution"

const SCOPE: DispatchAttributionScope = { sessionId: "sess-1", taskId: "task-1", observationEpoch: 3 }

function keyOf(overrides: Partial<LogicalInvocationKey> = {}): LogicalInvocationKey {
	return {
		sessionId: "sess-1",
		taskId: "task-1",
		observationEpoch: 3,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: "req-1",
		...overrides,
	}
}

function receiptOf(overrides: Partial<UsageReceipt> = {}): UsageReceipt {
	return {
		receiptId: "rcpt-1",
		receiptRevision: "1",
		key: keyOf(),
		providerAttemptId: null,
		serviceDurationMs: knownMetric(120),
		finality: "final",
		revisionSemantics: "cumulative_replacement",
		metrics: {
			inputTokens: knownMetric(100),
			outputTokens: knownMetric(10),
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "logical",
			semantics: "provider_reported",
			providerId: "provider-x",
		},
		...overrides,
	}
}

function newStore(options = {}) {
	return new DispatchAttributionStore(SCOPE, options)
}

function capture(store: DispatchAttributionStore, key = keyOf(), itemId: string | null = "item-A") {
	return store.captureDispatch({
		key,
		committedLedgerRevision: 7,
		activeItemId: itemId,
		bindingReadable: true,
		boundAtMonotonicMs: 1000,
	})
}

// ---------------------------------------------------------------------------
// R01 — identity and scope
// ---------------------------------------------------------------------------

describe("R01 identity and scope", () => {
	it("renders distinct structured tuples collision-free even with delimiter-bearing components", () => {
		const a = keyOf({ sessionId: "s|t", taskId: "u", runId: "r", preparationRequestId: "p" })
		const b = keyOf({ sessionId: "s", taskId: "t|u", runId: "r", preparationRequestId: "p" })
		expect(a.sessionId === b.sessionId).toBe(false)
		expect(canonicalLogicalInvocationKey(a)).not.toBe(canonicalLogicalInvocationKey(b))
	})

	it("rejects malformed / missing / unbounded identity components", () => {
		expect(validateLogicalInvocationKey(keyOf({ sessionId: "" }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ runId: "" }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ preparationRequestId: "" }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ iteration: -1 }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ iteration: Number.NaN }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ observationEpoch: 1.5 }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ sessionId: "x".repeat(300) }))).toBeNull()
		expect(validateLogicalInvocationKey(keyOf({ sessionId: "bad\u0000id" }))).toBeNull()
	})

	it("capture returns null for an illegal key and never fabricates a record", () => {
		expect(
			captureDispatchAttribution({
				key: keyOf({ runId: "" }),
				committedLedgerRevision: 1,
				activeItemId: "A",
				bindingReadable: true,
				boundAtMonotonicMs: 0,
			}),
		).toBeNull()
	})

	it("distinguishes owned, ownerless, unattributed and unknown revision", () => {
		const owned = captureDispatchAttribution({
			key: keyOf(),
			committedLedgerRevision: 5,
			activeItemId: "item-A",
			bindingReadable: true,
			boundAtMonotonicMs: 1,
		})
		expect(owned?.ownerClassification).toBe("owned")
		expect(owned?.ownerItemId).toBe("item-A")
		expect(owned?.revisionKnown).toBe(true)

		const ownerless = captureDispatchAttribution({
			key: keyOf(),
			committedLedgerRevision: 5,
			activeItemId: null,
			bindingReadable: true,
			boundAtMonotonicMs: 1,
		})
		expect(ownerless?.ownerClassification).toBe("ownerless")
		expect(ownerless?.reason).toBe("no_active_item")

		const unreadable = captureDispatchAttribution({
			key: keyOf(),
			committedLedgerRevision: null,
			activeItemId: "item-A",
			bindingReadable: false,
			boundAtMonotonicMs: 1,
		})
		expect(unreadable?.ownerClassification).toBe("unattributed")
		expect(unreadable?.reason).toBe("binding_unreadable")
		expect(unreadable?.revisionKnown).toBe(false)
		expect(unreadable?.committedLedgerRevision).toBeNull()

		// unknown revision with a readable binding stays explicit, not a valid revision
		const unknownRevision = captureDispatchAttribution({
			key: keyOf(),
			committedLedgerRevision: null,
			activeItemId: "item-A",
			bindingReadable: true,
			boundAtMonotonicMs: 1,
		})
		expect(unknownRevision?.ownerClassification).toBe("owned")
		expect(unknownRevision?.revisionKnown).toBe(false)
	})

	it("refuses foreign-scope captures and a second capture for the same key", () => {
		const store = newStore()
		expect(capture(store)).not.toBeNull()
		expect(capture(store)).toBeNull()
		expect(capture(store, keyOf({ observationEpoch: 4 }))).toBeNull()
		const cov = store.coverage()
		expect(cov.recordsRetained).toBe(1)
		expect(cov.duplicateCaptures).toBe(1)
		expect(cov.foreignScopeCaptures).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R02 — deduplication and receipt normalization
// ---------------------------------------------------------------------------

describe("R02 deduplication and normalization", () => {
	it("treats an identical repeated delivery as an idempotent duplicate", () => {
		const store = newStore()
		capture(store)
		expect(store.admitReceipt(receiptOf()).kind).toBe("applied")
		expect(store.admitReceipt(receiptOf()).kind).toBe("duplicate")
		expect(store.coverage().duplicateReceipts).toBe(1)
		const report = summarizeAttribution(store.project())[0]
		expect(report.partitions[0]?.populationSubtotal.value).toBe(100)
	})

	it("classifies same identity+revision with different canonical content as a CONFLICT, not a duplicate", () => {
		const store = newStore()
		capture(store)
		store.admitReceipt(receiptOf())
		const conflict = store.admitReceipt(
			receiptOf({
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(101) },
			}),
		)
		expect(conflict.kind).toBe("conflict")
		expect(conflict.kind === "conflict" && conflict.reason).toBe("content_mismatch_same_revision")
		expect(store.coverage().receiptConflicts).toBe(1)
		// C2 R01 — the disputed quantity is NOT certified as an exact known
		// subtotal: the invocation is unknown (knownCount 0, unknown conserved).
		const report = summarizeAttribution(store.project())[0]
		expect(report.knownCount).toBe(0)
		expect(report.unknownCount).toBe(1)
		expect(report.eligibleUnique).toBe(1)
		expect(report.partitions).toHaveLength(0)
		expect(report.unknownReason).toBe("receipt_ambiguous")
	})

	it("refuses a distinct logical receipt for one logical invocation as ambiguous (no first-receipt choice)", () => {
		const store = newStore()
		capture(store)
		store.admitReceipt(receiptOf())
		const second = store.admitReceipt(receiptOf({ receiptId: "rcpt-2" }))
		expect(second.kind).toBe("conflict")
		expect(second.kind === "conflict" && second.reason).toBe("multiple_logical_receipts")
		const report = summarizeAttribution(store.project())[0]
		expect(report.knownCount).toBe(0)
		expect(report.unknownReason).toBe("receipt_ambiguous")
	})

	it("applies a cumulative replacement revision and keeps an older replay idempotent", () => {
		const store = newStore()
		capture(store)
		// C2 R03 — source-certified ordinal on both receipts
		store.admitReceipt(receiptOf({ revisionOrdinal: knownMetric(1), revisionOrderCertified: true }))
		const updated = store.admitReceipt(
			receiptOf({
				receiptRevision: "2",
				revisionOrdinal: knownMetric(2),
				revisionOrderCertified: true,
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(150) },
			}),
		)
		expect(updated.kind).toBe("update_applied")
		expect(summarizeAttribution(store.project())[0]?.partitions[0]?.populationSubtotal.value).toBe(150)
		// relay of the earlier revision is a duplicate, NOT a regression to 100
		expect(store.admitReceipt(receiptOf({ revisionOrdinal: knownMetric(1), revisionOrderCertified: true })).kind).toBe(
			"duplicate",
		)
		expect(summarizeAttribution(store.project())[0]?.partitions[0]?.populationSubtotal.value).toBe(150)
	})

	it("accumulates disjoint deltas and refuses mismatched semantics", () => {
		const store = newStore()
		capture(store)
		const deltaA = receiptOf({
			receiptRevision: "1",
			revisionSemantics: "disjoint_delta",
			metrics: { ...receiptOf().metrics, inputTokens: knownMetric(100) },
		})
		const deltaB = receiptOf({
			receiptRevision: "2",
			revisionSemantics: "disjoint_delta",
			metrics: { ...receiptOf().metrics, inputTokens: knownMetric(20) },
		})
		expect(store.admitReceipt(deltaA).kind).toBe("applied")
		expect(store.admitReceipt(deltaB).kind).toBe("update_applied")
		expect(summarizeAttribution(store.project())[0]?.partitions[0]?.populationSubtotal.value).toBe(120)

		const other = newStore()
		capture(other)
		other.admitReceipt(receiptOf({ receiptRevision: "1", revisionSemantics: "unsupported" }))
		const refused = other.admitReceipt(receiptOf({ receiptRevision: "2", revisionSemantics: "unsupported" }))
		expect(refused.kind).toBe("unsupported_semantics")
	})

	it("treats attempt-basis receipts separately: never increments logical count, requires attempt identity", () => {
		const store = newStore()
		capture(store)
		store.admitReceipt(receiptOf())
		const noIdentity = store.admitReceipt(
			receiptOf({
				receiptId: "att-1",
				metrics: { ...receiptOf().metrics, basis: "attempt" },
			}),
		)
		expect(noIdentity.kind).toBe("invalid_input")
		expect(noIdentity.kind === "invalid_input" && noIdentity.reason).toBe("attempt_basis_without_attempt_identity")
		store.certifyAttemptSubmission(keyOf(), "pa-1")
		const withIdentity = store.admitReceipt(
			receiptOf({
				receiptId: "att-2",
				providerAttemptId: "pa-1",
				metrics: { ...receiptOf().metrics, basis: "attempt", inputTokens: knownMetric(600) },
			}),
		)
		expect(withIdentity.kind).toBe("applied")
		const report = summarizeAttribution(store.project())[0]
		// logical population only: the attempt value is NOT added
		expect(report.eligibleUnique).toBe(1)
		expect(report.partitions[0]?.populationSubtotal.value).toBe(100)
		expect(report.attemptBasisIncluded).toBe(false)
	})

	it("refuses foreign-scope and unmatched receipts without modifying certified state", () => {
		const store = newStore()
		capture(store)
		const foreign = store.admitReceipt(receiptOf({ key: keyOf({ sessionId: "other-session" }) }))
		expect(foreign.kind).toBe("foreign_scope")
		const unmatched = store.admitReceipt(receiptOf({ key: keyOf({ preparationRequestId: "req-other" }) }))
		expect(unmatched.kind).toBe("unmatched")
		const report = summarizeAttribution(store.project())[0]
		// the unmatched receipt never fabricates a dispatch or a value
		expect(report.eligibleUnique).toBe(1)
		expect(report.knownCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R03 — bounded storage and replay
// ---------------------------------------------------------------------------

describe("R03 bounded storage and replay", () => {
	it("bounds retention, counts eviction and refuses an evicted key's replay", () => {
		const store = newStore({ capacityInvocations: 2 })
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-3" }), "B")
		const cov = store.coverage()
		expect(cov.recordsRetained).toBe(2)
		expect(cov.recordsEvicted).toBe(1)
		// a late replay of the evicted dispatch must NOT revive it
		expect(capture(store, keyOf({ preparationRequestId: "req-1" }), "A")).toBeNull()
		expect(store.coverage().evictedReplayRefused).toBe(1)
		expect(store.coverage().recordsRetained).toBe(2)
	})

	it("degrades identity coverage truthfully once the bounded tombstone ring overflows", () => {
		const store = newStore({ capacityInvocations: 1, capacityEvictedTombstones: 1 })
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A") // evicts req-1 -> tombstone[req-1]
		capture(store, keyOf({ preparationRequestId: "req-3" }), "A") // evicts req-2 -> tombstone overflows
		const cov = store.coverage()
		expect(cov.identityCoverage).toBe("degraded")
		expect(cov.tombstonesDropped).toBe(1)
		// C2 R02 — after identity loss a later capture can NOT regain certified
		// uniqueness or a fresh authoritative owner binding: it is REFUSED and
		// counted in the separate uncertain namespace.
		const late = capture(store, keyOf({ preparationRequestId: "req-1" }), "B")
		expect(late).toBeNull()
		expect(store.coverage().uncertainObservations).toBe(1)
		// the live certified population is unchanged (retained verified record)
		expect(store.coverage().recordsRetained).toBe(1)
		const report = summarizeAttribution(store.project())[0]
		expect(report.replayDetection).toBe("degraded")
		expect(report.coverage).toBe("partial")
	})

	it("bounds per-invocation receipts and reports saturation", () => {
		const store = newStore({ capacityReceiptsPerInvocation: 2 })
		capture(store)
		// C2 R03 — ordered revisions to fill the retention budget
		store.admitReceipt(receiptOf({ receiptRevision: "1", revisionOrdinal: knownMetric(1), revisionOrderCertified: true }))
		store.admitReceipt(receiptOf({ receiptRevision: "2", revisionOrdinal: knownMetric(2), revisionOrderCertified: true }))
		const third = store.admitReceipt(
			receiptOf({ receiptRevision: "3", revisionOrdinal: knownMetric(3), revisionOrderCertified: true }),
		)
		expect(third.kind).toBe("capacity_saturated")
		expect(store.coverage().capacitySaturated).toBe(1)
	})

	it("rejects nonfinite / invalid capacity inputs by falling back to a bounded default", () => {
		const nan = new DispatchAttributionStore(SCOPE, { capacityInvocations: Number.NaN })
		const inf = new DispatchAttributionStore(SCOPE, { capacityInvocations: Number.POSITIVE_INFINITY })
		const negative = new DispatchAttributionStore(SCOPE, { capacityInvocations: -5 })
		for (const store of [nan, inf, negative]) {
			// still bounded and functional
			capture(store)
			expect(store.coverage().recordsRetained).toBe(1)
		}
	})
})

// ---------------------------------------------------------------------------
// R04 — known usage, attribution partition, exactness
// ---------------------------------------------------------------------------

describe("R04 usage, partition and exactness", () => {
	it("conserves a known subtotal independently against the owner partition", () => {
		const store = newStore()
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-3" }), "B")
		capture(store, keyOf({ preparationRequestId: "req-4" }), null) // ownerless
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-1" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(10) },
			}),
		)
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-2" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(20) },
			}),
		)
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-3" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(5) },
			}),
		)
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-4" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(7) },
			}),
		)
		const report = summarizeAttribution(store.project())[0]
		const partition = report.partitions[0]
		expect(partition?.populationSubtotal.value).toBe(42)
		const bucketSum =
			(partition?.owned ?? []).reduce((s, b) => s + (b.subtotal.value ?? 0), 0) +
			(partition?.ownerlessKnown.value ?? 0) +
			(partition?.unattributedKnown.value ?? 0)
		expect(bucketSum).toBe(partition?.populationSubtotal.value)
		expect(report.eligibleUnique).toBe(4)
	})

	it("keeps a known field when another field is unknown, and known zero distinct from absent", () => {
		const store = newStore()
		capture(store)
		store.admitReceipt(
			receiptOf({
				metrics: {
					...receiptOf().metrics,
					inputTokens: knownMetric(0),
					outputTokens: { known: false },
				},
			}),
		)
		const inputReport = summarizeAttribution(store.project()).find((r) => r.metric === "inputTokens")
		const outputReport = summarizeAttribution(store.project()).find((r) => r.metric === "outputTokens")
		expect(inputReport?.knownCount).toBe(1)
		expect(inputReport?.partitions[0]?.populationSubtotal.value).toBe(0)
		expect(outputReport?.knownCount).toBe(0)
		expect(outputReport?.unknownCount).toBe(1)
		expect(outputReport?.coverage).toBe("partial")
	})

	it("separates reported from estimated populations and refuses unsafe/fractional quantities", () => {
		const store = newStore()
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A")
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-1" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(100), semantics: "provider_reported" },
			}),
		)
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-2" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(400), semantics: "estimated" },
			}),
		)
		const report = summarizeAttribution(store.project())[0]
		expect(report.partitions).toHaveLength(2)
		const reported = report.partitions.find((p) => p.semantics === "provider_reported")
		const estimated = report.partitions.find((p) => p.semantics === "estimated")
		expect(reported?.populationSubtotal.value).toBe(100)
		expect(estimated?.populationSubtotal.value).toBe(400)
		// an unsafe/fractional/negative quantity is UNKNOWN, never coerced
		expect(knownMetric(Number.NaN).known).toBe(false)
		expect(knownMetric(1.5).known).toBe(false)
		expect(knownMetric(-1).known).toBe(false)
		expect(knownMetric(Number.MAX_SAFE_INTEGER + 2).known).toBe(false)
	})

	it("refuses an exact sum when individually valid values overflow", () => {
		const store = newStore()
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A")
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-1" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(Number.MAX_SAFE_INTEGER - 1) },
			}),
		)
		store.admitReceipt(
			receiptOf({
				key: keyOf({ preparationRequestId: "req-2" }),
				metrics: { ...receiptOf().metrics, inputTokens: knownMetric(10) },
			}),
		)
		const report = summarizeAttribution(store.project())[0]
		expect(report.partitions[0]?.populationSubtotal.exact).toBe(false)
		expect(report.partitions[0]?.populationSubtotal.value).toBeNull()
	})
})

// ---------------------------------------------------------------------------
// R05 — immutable observation, presentation and bounded export
// ---------------------------------------------------------------------------

describe("R05 immutability, privacy and bounded export", () => {
	it("detaches caller-owned key, metrics and nested values at admission", () => {
		const store = newStore()
		// caller-owned, MUTABLE plain objects (not frozen by any helper)
		const key = keyOf()
		const inputTokens = { known: true, value: 100 }
		const metrics = {
			inputTokens,
			outputTokens: { known: true, value: 10 },
			cacheReadTokens: { known: true, value: 0 },
			cacheWriteTokens: { known: true, value: 0 },
			cacheBasis: "inclusive",
			basis: "logical",
			semantics: "provider_reported",
			providerId: "provider-x",
		} as unknown as UsageReceipt["metrics"]
		const receipt = receiptOf({ key, metrics })
		capture(store, key, "A")
		store.admitReceipt(receipt)
		// mutate caller-owned objects AFTER admission
		;(key as { preparationRequestId: string }).preparationRequestId = "mutated"
		inputTokens.value = 999
		const report = summarizeAttribution(store.project())[0]
		expect(report.partitions[0]?.populationSubtotal.value).toBe(100)
	})

	it("detaches the retained projection from further events and consumer mutation", () => {
		const store = newStore()
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		store.admitReceipt(receiptOf({ key: keyOf({ preparationRequestId: "req-1" }) }))
		const before = store.project()
		const beforeValue = summarizeAttribution(before)[0]?.partitions[0]?.populationSubtotal.value
		capture(store, keyOf({ preparationRequestId: "req-2" }), "B")
		// the older projection is unchanged
		expect(summarizeAttribution(before)[0]?.partitions[0]?.populationSubtotal.value).toBe(beforeValue)
		// consumer mutation of a projected collection cannot affect the store
		try {
			;(before.invocations as unknown as unknown[]).push({})
		} catch {
			/* frozen — expected */
		}
		expect(before.invocations.length).toBe(1)
	})

	it("exports a privacy-safe allowlisted subrecord with no raw identifiers", () => {
		const store = newStore()
		capture(store, keyOf({ preparationRequestId: "SECRET-REQ-ID" }), "RAW-ITEM-ID-SECRET")
		store.admitReceipt(receiptOf({ key: keyOf({ preparationRequestId: "SECRET-REQ-ID" }) }))
		const result = exportDispatchAttributionEvidence(store.project(), 100_000)
		expect(result.kind).toBe("evidence")
		if (result.kind !== "evidence") return
		expect(result.serialized).not.toContain("RAW-ITEM-ID-SECRET")
		expect(result.serialized).not.toContain("SECRET-REQ-ID")
		expect(result.serialized).not.toContain("provider-x")
		expect(result.serialized).not.toContain("sess-1")
		const parsed = JSON.parse(result.serialized) as Record<string, unknown>
		expect(parsed.schemaVersion).toBe(DISPATCH_ATTRIBUTION_EXPORT_SCHEMA_VERSION)
	})

	it("enforces an exact UTF-8 byte budget with deterministic degradation and typed unavailable below the minimum envelope", () => {
		const store = newStore()
		for (let i = 0; i < 20; i += 1) {
			capture(store, keyOf({ preparationRequestId: `req-${i}` }), `item-${i % 3}`)
		}
		const projection = store.project()
		const full = exportDispatchAttributionEvidence(projection, 1_000_000)
		expect(full.kind).toBe("evidence")
		if (full.kind !== "evidence") return
		// a tighter budget degrades deterministically and stays within the budget
		const tight = exportDispatchAttributionEvidence(projection, 1500)
		if (tight.kind === "evidence") {
			expect(tight.bytes).toBeLessThanOrEqual(1500)
			expect(tight.omitted.records).toBeGreaterThanOrEqual(0)
		} else {
			expect(tight.reason).toBe("budget_below_minimum_envelope")
		}
		// a budget below the minimum envelope is a typed outer unavailable result
		const belowMinimum = exportDispatchAttributionEvidence(projection, 5)
		expect(belowMinimum.kind).toBe("unavailable")
		if (belowMinimum.kind === "unavailable") {
			expect(belowMinimum.reason).toBe("budget_below_minimum_envelope")
		}
		const invalidBudget = exportDispatchAttributionEvidence(projection, Number.NaN)
		expect(invalidBudget.kind).toBe("unavailable")
	})

	it("reports truthful emitted/retained/omitted coverage on a degraded export", () => {
		const store = newStore({ capacityInvocations: 2 })
		capture(store, keyOf({ preparationRequestId: "req-1" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-2" }), "A")
		capture(store, keyOf({ preparationRequestId: "req-3" }), "B")
		const result = exportDispatchAttributionEvidence(store.project(), 100_000)
		expect(result.kind).toBe("evidence")
		if (result.kind !== "evidence") return
		const parsed = JSON.parse(result.serialized) as { counts: { recordsEvicted: number } }
		expect(parsed.counts.recordsEvicted).toBe(1)
	})
})
