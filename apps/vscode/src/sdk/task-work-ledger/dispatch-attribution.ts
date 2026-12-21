/**
 * ACT-CLINEMM-TDP-03-DISPATCH-BOUND-INFERENCE-ATTRIBUTION-AND-ECONOMICS-01.
 *
 * The BOUNDED, OBSERVATIONAL dispatch-bound inference attribution contract.
 *
 * A logical model invocation is a RUNTIME event (`turn-started` carries the
 * runtime's own `iteration` and `runId`). Ledger ownership is COMMITTED state
 * that can change AFTER the invocation is dispatched, so this module freezes
 * ONE immutable record at the dispatch boundary and admits later usage
 * receipts ONLY against that frozen record.
 *
 * It is NOT a scheduler, NOT canonical accounting (TWL round charges are
 * untouched), and NOT an inference-policy surface. It never infers ownership
 * from proximity in time, from the current active item, or from a charged
 * round. Every field is structural: ids, counters, enums, bounded reason
 * codes and monotonic durations — no prompt, model text, path, header,
 * provider payload or credential.
 */

import { exactUtf8ByteLength } from "./evolution-timeline"

/** Exactly one of the three owner classes is recorded for a dispatch. */
export type DispatchOwnerClassification = "owned" | "ownerless" | "unattributed"

/** The execution scope a dispatch belongs to. */
export interface DispatchAttributionScope {
	readonly sessionId: string
	readonly taskId: string
	/** The activation epoch of the binding (a resumed execution differs). */
	readonly observationEpoch: number
}

/**
 * The canonical LOGICAL invocation key: authoritative scope plus the runtime's
 * own logical request identity (`runId` + `iteration`). Model and provider are
 * not part of it — neither alone distinguishes concurrent, resumed or
 * independently bound executions.
 */
export interface LogicalInvocationKey {
	readonly sessionId: string
	readonly taskId: string
	readonly observationEpoch: number
	readonly runId: string
	readonly iteration: number
}

/** Canonical rendering of a logical key (no hashing, no invented aliases). */
export function canonicalLogicalInvocationKey(key: LogicalInvocationKey): string {
	return [key.sessionId, key.taskId, String(key.observationEpoch), key.runId, String(key.iteration)].join("|")
}

/** A frozen, immutable dispatch attribution record. */
export interface DispatchAttributionRecord {
	readonly key: LogicalInvocationKey
	/** The committed ledger revision observed AT the dispatch boundary. */
	readonly committedLedgerRevision: number
	readonly ownerClassification: DispatchOwnerClassification
	/** Present ONLY when `ownerClassification === "owned"`. */
	readonly ownerItemId: string | null
	/** Bounded reason code, present when NOT owned. */
	readonly reason: string | null
	readonly boundAtMonotonicMs: number
}

/** Input to the ONE synchronous capture at the dispatch boundary. */
export interface DispatchAttributionInput {
	readonly key: LogicalInvocationKey
	readonly committedLedgerRevision: number | null
	readonly activeItemId: string | null
	readonly bindingReadable: boolean
	readonly boundAtMonotonicMs: number
}

/**
 * Freeze the dispatch-bound attribution record. The classification is decided
 * ONCE from the boundary observation and is frozen; a later selection,
 * completion, disposal or late receipt can never relabel it.
 */
export function captureDispatchAttribution(input: DispatchAttributionInput): DispatchAttributionRecord {
	const base = {
		key: input.key,
		committedLedgerRevision: input.committedLedgerRevision ?? -1,
		boundAtMonotonicMs: input.boundAtMonotonicMs,
	}
	if (!input.bindingReadable || input.committedLedgerRevision === null) {
		// An UNREADABLE binding is UNATTRIBUTED, never a positive ownerless fact.
		return Object.freeze({ ...base, ownerClassification: "unattributed", ownerItemId: null, reason: "binding_unreadable" })
	}
	if (input.activeItemId === null) {
		// Authority positively established there was NO owner at dispatch.
		return Object.freeze({ ...base, ownerClassification: "ownerless", ownerItemId: null, reason: "no_active_item" })
	}
	if (input.activeItemId.length === 0) {
		return Object.freeze({ ...base, ownerClassification: "unattributed", ownerItemId: null, reason: "ambiguous_owner" })
	}
	return Object.freeze({
		...base,
		ownerClassification: "owned",
		ownerItemId: input.activeItemId,
		reason: null,
	})
}

/**
 * ONE logical-metric value: a known finite non-negative integer, or UNKNOWN.
 * Absent means unknown — never zero. A known ZERO is a value, not an absence.
 */
export interface KnownMetric {
	readonly known: boolean
	readonly value?: number
}

export const UNKNOWN_METRIC: KnownMetric = Object.freeze({ known: false })

export function knownMetric(value: number): KnownMetric {
	if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
		// Non-finite / negative / fractional quantities are never coerced to 0.
		return UNKNOWN_METRIC
	}
	return Object.freeze({ known: true, value })
}

/**
 * The relationship between `inputTokens` and the cache categories, carried so
 * a consumer can never add a cache subset onto an already inclusive total.
 */
export type CacheBasis = "inclusive" | "disjoint" | "unknown"

export interface UsageReceiptMetrics {
	readonly inputTokens: KnownMetric
	readonly outputTokens: KnownMetric
	readonly cacheReadTokens: KnownMetric
	readonly cacheWriteTokens: KnownMetric
	readonly cacheBasis: CacheBasis
	/** `logical` = per logical invocation; `attempt` = per physical attempt. */
	readonly basis: "logical" | "attempt"
	readonly semantics: "provider_reported" | "estimated" | "unknown"
	readonly providerId: string | null
}

/** ONE usage receipt delivery, bound to its own identity. */
export interface UsageReceipt {
	readonly receiptId: string
	readonly receiptRevision: string
	readonly key: LogicalInvocationKey
	readonly metrics: UsageReceiptMetrics
	readonly serviceDurationMs: KnownMetric
}

export type ReceiptAdmission =
	| { readonly kind: "applied"; readonly record: DispatchAttributionRecord; readonly receipt: UsageReceipt }
	| { readonly kind: "duplicate" }
	| { readonly kind: "conflict"; readonly reason: string }
	| { readonly kind: "foreign_scope" }
	| { readonly kind: "unmatched"; readonly reason: string }

interface RetainedInvocation {
	readonly record: DispatchAttributionRecord
	readonly receipts: Map<string, UsageReceipt>
}

/**
 * The bounded observation store: one scope, bounded capacity, oldest-first
 * eviction with the loss COUNTED. Eviction is a coverage gap, never a new
 * invocation.
 */
export class DispatchAttributionStore {
	private readonly invocations = new Map<string, RetainedInvocation>()
	readonly evictedKeys = new Set<string>()
	public evictedInvocations = 0
	public receiptConflicts = 0
	public foreignScopeReceipts = 0
	public duplicateReceipts = 0
	public unmatchedReceipts = 0

	constructor(
		readonly scope: DispatchAttributionScope,
		private readonly capacity: number = 256,
	) {}

	private sameScope(key: { sessionId: string; taskId: string; observationEpoch: number }): boolean {
		return (
			key.sessionId === this.scope.sessionId &&
			key.taskId === this.scope.taskId &&
			key.observationEpoch === this.scope.observationEpoch
		)
	}

	/** Capture the frozen dispatch record. A second capture for the same key is refused. */
	captureDispatch(input: DispatchAttributionInput): DispatchAttributionRecord | null {
		if (!this.sameScope(input.key)) return null
		const id = canonicalLogicalInvocationKey(input.key)
		if (this.invocations.has(id)) return null
		const record = captureDispatchAttribution(input)
		this.invocations.set(id, { record, receipts: new Map() })
		while (this.invocations.size > Math.max(1, this.capacity)) {
			const oldest = this.invocations.keys().next()
			if (oldest.done) break
			this.invocations.delete(oldest.value)
			this.evictedKeys.add(oldest.value)
			this.evictedInvocations += 1
		}
		return record
	}

	/**
	 * Admit a receipt at the producer's receipt boundary. A duplicate delivery
	 * of the same (receiptId, receiptRevision) is IDEMPOTENT. A same receiptId
	 * with a DIFFERENT revision is an explicit CONFLICT — never silent
	 * last-writer-wins.
	 */
	admitReceipt(receipt: UsageReceipt): ReceiptAdmission {
		if (!this.sameScope(receipt.key)) {
			this.foreignScopeReceipts += 1
			return { kind: "foreign_scope" }
		}
		const id = canonicalLogicalInvocationKey(receipt.key)
		const retained = this.invocations.get(id)
		if (!retained) {
			this.unmatchedReceipts += 1
			return {
				kind: "unmatched",
				reason: this.evictedKeys.has(id) ? "invocation_evicted" : "invocation_not_observed",
			}
		}
		const existing = retained.receipts.get(receipt.receiptId)
		if (existing) {
			if (existing.receiptRevision === receipt.receiptRevision) {
				this.duplicateReceipts += 1
				return { kind: "duplicate" }
			}
			this.receiptConflicts += 1
			return { kind: "conflict", reason: "receipt_revision_mismatch" }
		}
		retained.receipts.set(receipt.receiptId, receipt)
		return { kind: "applied", record: retained.record, receipt }
	}

	/** The retained frozen dispatch record for a key, if it survived retention. */
	recordFor(key: LogicalInvocationKey): DispatchAttributionRecord | null {
		return this.invocations.get(canonicalLogicalInvocationKey(key))?.record ?? null
	}

	/** Deterministic, immutable projection of the retained population. */
	project(): DispatchAttributionProjection {
		const records: DispatchAttributionRecord[] = []
		const receipts: UsageReceipt[] = []
		for (const [, retained] of this.invocations) {
			records.push(retained.record)
			for (const [, receipt] of retained.receipts) receipts.push(receipt)
		}
		return { scope: this.scope, records, receipts }
	}
}

export interface DispatchAttributionProjection {
	readonly scope: DispatchAttributionScope
	readonly records: readonly DispatchAttributionRecord[]
	readonly receipts: readonly UsageReceipt[]
}

/** Per-owner bucket of KNOWN metric totals over the certified population. */
export interface AttributionBucket {
	readonly owner: string
	readonly knownCount: number
	readonly total: number
}

export interface MetricConservationReport {
	readonly metric: string
	/** Sum over the certified population of KNOWN values (a subtotal, not a total). */
	readonly knownSubtotal: number
	readonly owned: readonly AttributionBucket[]
	readonly ownerlessKnown: number
	readonly unattributedKnown: number
	readonly knownCount: number
	readonly unknownCount: number
	/** `knownCount + unknownCount` — the eligible unique population for THIS metric. */
	readonly eligibleUnique: number
	readonly coverage: "complete_relative_to_observed" | "partial" | "unavailable"
	readonly unknownReason: string | null
	readonly basis: "logical"
}

/**
 * The conserved per-metric partition over the retained certified population:
 *
 *   knownSubtotal = Σ per-owner known + proven-ownerless known + unattributed known
 *
 * A receipt contributes ONCE per invocation on the LOGICAL basis. Attempt-basis
 * receipts are never added into the logical subtotal (no double counting of a
 * logical aggregate and its included attempts).
 */
export function summarizeAttribution(projection: DispatchAttributionProjection): MetricConservationReport[] {
	const metrics = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"] as const
	const byInvocation = new Map<string, UsageReceipt>()
	for (const receipt of projection.receipts) {
		if (receipt.metrics.basis !== "logical") continue
		const id = canonicalLogicalInvocationKey(receipt.key)
		if (!byInvocation.has(id)) byInvocation.set(id, receipt)
	}
	const reports: MetricConservationReport[] = []
	for (const metric of metrics) {
		const perOwner = new Map<string, { count: number; total: number }>()
		let ownerlessKnown = 0
		let unattributedKnown = 0
		let knownCount = 0
		let unknownCount = 0
		let unknownReason: string | null = null
		let partial = false
		for (const record of projection.records) {
			const id = canonicalLogicalInvocationKey(record.key)
			const receipt = byInvocation.get(id)
			if (!receipt) {
				unknownCount += 1
				partial = true
				unknownReason = unknownReason ?? "receipt_absent_for_invocation"
				continue
			}
			if (receipt.metrics.semantics === "unknown") {
				unknownCount += 1
				partial = true
				unknownReason = unknownReason ?? "receipt_semantics_unknown"
				continue
			}
			const value = receipt.metrics[metric]
			if (!value.known || value.value === undefined) {
				unknownCount += 1
				partial = true
				unknownReason = unknownReason ?? "metric_absent_for_invocation"
				continue
			}
			knownCount += 1
			if (record.ownerClassification === "owned" && record.ownerItemId !== null) {
				const bucket = perOwner.get(record.ownerItemId) ?? { count: 0, total: 0 }
				bucket.count += 1
				bucket.total += value.value
				perOwner.set(record.ownerItemId, bucket)
			} else if (record.ownerClassification === "ownerless") {
				ownerlessKnown += value.value
			} else {
				unattributedKnown += value.value
			}
		}
		const owned = [...perOwner.entries()]
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
			.map(([owner, bucket]) => ({ owner, knownCount: bucket.count, total: bucket.total }))
		const knownSubtotal = owned.reduce((s, b) => s + b.total, 0) + ownerlessKnown + unattributedKnown
		reports.push({
			metric,
			knownSubtotal,
			owned,
			ownerlessKnown,
			unattributedKnown,
			knownCount,
			unknownCount,
			eligibleUnique: knownCount + unknownCount,
			coverage:
				projection.records.length === 0 ? "unavailable" : partial ? "partial" : "complete_relative_to_observed",
			unknownReason,
			basis: "logical",
		})
	}
	return reports
}

/**
 * The dispatcher-side seam the runtime calls at its logical dispatch boundary.
 * It captures the frozen record ONCE from committed state; it never reads
 * ambient state, never awaits and never mutates the ledger.
 */
export function observeDispatchAtBoundary(
	store: DispatchAttributionStore,
	key: LogicalInvocationKey,
	committed: { readonly revision: number; readonly activeItemId: string | null } | null,
	boundAtMonotonicMs: number,
): DispatchAttributionRecord | null {
	return store.captureDispatch({
		key,
		committedLedgerRevision: committed?.revision ?? null,
		activeItemId: committed?.activeItemId ?? null,
		bindingReadable: committed !== null,
		boundAtMonotonicMs,
	})
}

/**
 * Exact serialized UTF-8 byte length of a bounded evidence member.
 *
 * Structural privacy is by construction: the projection carries only the
 * allowlisted structural fields above, so a budget check can be applied
 * without widening any capture permission.
 */
export function evidenceExactUtf8Bytes(member: unknown): number {
	return exactUtf8ByteLength(member)
}
