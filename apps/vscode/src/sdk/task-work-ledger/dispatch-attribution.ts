/**
 * ACT-CLINEMM-TDP-03-C1-DISPATCH-AUTHORITY-ACCOUNTING-CONTRACT-AND-COMPOSED-QUALIFICATION-01.
 *
 * The BOUNDED, OBSERVATIONAL dispatch-bound inference attribution contract.
 *
 * WHAT IS AUTHORITATIVE (W0 authority map)
 * -----------------------------------------
 * A logical model invocation is a RUNTIME event at the provider-dispatch seam
 * (`streamPreparedRequest` -> `observeProviderRequestSubmitted` immediately
 * before `config.model.stream`). The runtime's own identities are:
 *
 *   - LOGICAL request identity: `preparationRequestId`, minted ONCE per
 *     `prepareModelRequest` and stable across provider retries;
 *   - PHYSICAL attempt identity: `providerAttemptId` (`modelRequestId`),
 *     re-minted per attempt against the same prepared request.
 *
 * The scope is the activation scope `(sessionId, taskId, observationEpoch)` and
 * the runtime's `runId` + `iteration`. NEITHER a turn-started round tick NOR
 * the before-model composition is a dispatch.
 *
 * This module freezes ONE immutable record at the dispatch boundary and admits
 * later usage receipts ONLY against that frozen record. Binding and scope are
 * detached and validated at admission; nothing here is a scheduler, canonical
 * TWL accounting, or an inference-policy surface. Every exported field is
 * structural: opaque references, counters, enums and bounded reason codes — no
 * prompt, model text, path, header, provider payload or credential.
 */

import { exactUtf8ByteLength } from "./evolution-timeline"

/** Bounded string identity cap for every accepted identifier component. */
export const DISPATCH_ATTRIBUTION_MAX_STRING = 256
/** Hard ceiling for retained invocations (a finite effective cap). */
export const DISPATCH_ATTRIBUTION_MAX_INVOCATIONS = 4096
/** Default retained invocations. */
export const DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS = 256
/** Hard ceiling for receipts remembered per invocation. */
export const DISPATCH_ATTRIBUTION_MAX_RECEIPTS_PER_INVOCATION = 64
/** Default receipts remembered per invocation. */
export const DISPATCH_ATTRIBUTION_DEFAULT_RECEIPTS_PER_INVOCATION = 16
/** Hard ceiling for provider attempts remembered per invocation. */
export const DISPATCH_ATTRIBUTION_MAX_ATTEMPTS_PER_INVOCATION = 32
/** The largest integer a counter or metric may reach without losing exactness. */
export const DISPATCH_ATTRIBUTION_MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER

/** Exactly one of the three owner classes is recorded for a dispatch. */
export type DispatchOwnerClassification = "owned" | "ownerless" | "unattributed"

/** Closed set of bounded reason codes (never free-form text). */
export type DispatchAttributionReason =
	| "binding_unreadable"
	| "no_active_item"
	| "ambiguous_owner"
	| "invalid_input"
	| "identity_coverage_degraded"

/** The execution scope a dispatch belongs to. */
export interface DispatchAttributionScope {
	readonly sessionId: string
	readonly taskId: string
	/** The activation epoch of the binding (a resumed execution differs). */
	readonly observationEpoch: number
}

/**
 * The canonical LOGICAL invocation key.
 *
 * The authoritative logical request identity is `preparationRequestId` (one per
 * prepared request, stable across provider retries). `runId` + `iteration`
 * alone is NOT sufficient: a retry re-issues the same prepared request under
 * the same iteration.
 */
export interface LogicalInvocationKey {
	readonly sessionId: string
	readonly taskId: string
	readonly observationEpoch: number
	readonly runId: string
	readonly iteration: number
	readonly preparationRequestId: string
}

/** Separately typed PHYSICAL attempt identity where the producer exposes one. */
export interface AttemptIdentity {
	readonly key: LogicalInvocationKey
	readonly providerAttemptId: string
}

function isBoundedIdentityString(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= DISPATCH_ATTRIBUTION_MAX_STRING &&
		// eslint-disable-next-line no-control-regex
		!/[\u0000-\u001f\u007f]/.test(value)
	)
}

function isSafeNonNegativeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

/** Validate a scope. Returns null when the scope is not a legal scope. */
export function validateDispatchScope(scope: DispatchAttributionScope): DispatchAttributionScope | null {
	if (!scope || typeof scope !== "object") return null
	if (!isBoundedIdentityString(scope.sessionId)) return null
	if (!isBoundedIdentityString(scope.taskId)) return null
	if (!isSafeNonNegativeInteger(scope.observationEpoch)) return null
	return Object.freeze({
		sessionId: scope.sessionId,
		taskId: scope.taskId,
		observationEpoch: scope.observationEpoch,
	})
}

/** Validate a logical invocation key. Returns null when any component is illegal. */
export function validateLogicalInvocationKey(key: LogicalInvocationKey): LogicalInvocationKey | null {
	if (!key || typeof key !== "object") return null
	if (!isBoundedIdentityString(key.sessionId)) return null
	if (!isBoundedIdentityString(key.taskId)) return null
	if (!isSafeNonNegativeInteger(key.observationEpoch)) return null
	if (!isBoundedIdentityString(key.runId)) return null
	if (!isSafeNonNegativeInteger(key.iteration)) return null
	if (!isBoundedIdentityString(key.preparationRequestId)) return null
	return Object.freeze({
		sessionId: key.sessionId,
		taskId: key.taskId,
		observationEpoch: key.observationEpoch,
		runId: key.runId,
		iteration: key.iteration,
		preparationRequestId: key.preparationRequestId,
	})
}

/**
 * Collision-free canonical rendering of a logical key.
 *
 * A JSON array preserves component boundaries whatever delimiters the
 * components themselves contain, so two DISTINCT structured tuples can never
 * render to the same string (no separator injection, no hashing, no aliases).
 */
export function canonicalLogicalInvocationKey(key: LogicalInvocationKey): string {
	return JSON.stringify([key.sessionId, key.taskId, key.observationEpoch, key.runId, key.iteration, key.preparationRequestId])
}

function sameScope(a: DispatchAttributionScope, b: DispatchAttributionScope): boolean {
	return a.sessionId === b.sessionId && a.taskId === b.taskId && a.observationEpoch === b.observationEpoch
}

/** How fresh a retained dispatch identity is when it was captured. */
export type DispatchIdentityFreshness = "verified" | "unverified_after_identity_loss"

/** A frozen, immutable dispatch attribution record (detached at admission). */
export interface DispatchAttributionRecord {
	readonly key: LogicalInvocationKey
	/** The committed ledger revision observed AT the dispatch boundary; null = unknown. */
	readonly committedLedgerRevision: number | null
	/** Whether the committed revision was actually observed (unknown stays explicit). */
	readonly revisionKnown: boolean
	readonly ownerClassification: DispatchOwnerClassification
	/** Present ONLY when `ownerClassification === "owned"`. */
	readonly ownerItemId: string | null
	/** Bounded reason code, present when NOT owned. */
	readonly reason: DispatchAttributionReason | null
	readonly boundAtMonotonicMs: number | null
	readonly identityFreshness: DispatchIdentityFreshness
}

/** Input to the ONE synchronous capture at the dispatch boundary. */
export interface DispatchAttributionInput {
	readonly key: LogicalInvocationKey
	readonly committedLedgerRevision: number | null
	readonly activeItemId: string | null
	readonly bindingReadable: boolean
	readonly boundAtMonotonicMs: number | null
	/** Whether the store still holds exact dispatch-identity knowledge. */
	readonly identityFreshness?: DispatchIdentityFreshness
}

/**
 * Freeze the dispatch-bound attribution record from ONE boundary observation.
 *
 * Returns null when the key is not a legal key (no fabricated record). The
 * classification is decided ONCE and frozen; a later selection, completion,
 * disposal or late receipt can never relabel it. Binding unavailability and
 * revision unavailability are kept DISTINCT: an unknown revision is recorded as
 * `null` and `revisionKnown: false`, never as a committed revision.
 */
export function captureDispatchAttribution(input: DispatchAttributionInput): DispatchAttributionRecord | null {
	const key = validateLogicalInvocationKey(input.key)
	if (!key) return null
	const revisionKnown = isSafeNonNegativeInteger(input.committedLedgerRevision)
	const committedLedgerRevision = revisionKnown ? input.committedLedgerRevision : null
	const boundAtMonotonicMs = isSafeNonNegativeInteger(input.boundAtMonotonicMs) ? input.boundAtMonotonicMs : null
	const identityFreshness: DispatchIdentityFreshness =
		input.identityFreshness === "unverified_after_identity_loss" ? "unverified_after_identity_loss" : "verified"
	const base = {
		key,
		committedLedgerRevision,
		revisionKnown,
		boundAtMonotonicMs,
		identityFreshness,
	}
	if (!input.bindingReadable) {
		// An UNREADABLE binding is UNATTRIBUTED, never a positive ownerless fact.
		return Object.freeze({
			...base,
			ownerClassification: "unattributed" as const,
			ownerItemId: null,
			reason: "binding_unreadable" as const,
		})
	}
	if (input.activeItemId === null) {
		// Authority positively established there was NO owner at dispatch.
		return Object.freeze({
			...base,
			ownerClassification: "ownerless" as const,
			ownerItemId: null,
			reason: "no_active_item" as const,
		})
	}
	if (!isBoundedIdentityString(input.activeItemId)) {
		return Object.freeze({
			...base,
			ownerClassification: "unattributed" as const,
			ownerItemId: null,
			reason: "ambiguous_owner" as const,
		})
	}
	return Object.freeze({
		...base,
		ownerClassification: "owned" as const,
		ownerItemId: input.activeItemId,
		reason: null,
	})
}

/**
 * ONE logical-metric value: a KNOWN finite safe non-negative integer, or
 * UNKNOWN. Absent means unknown — never zero. A known ZERO is a value.
 */
export interface KnownMetric {
	readonly known: boolean
	readonly value?: number
}

export const UNKNOWN_METRIC: KnownMetric = Object.freeze({ known: false })

/**
 * Admit a metric value. Only a SAFE non-negative integer is exact; a
 * fractional, negative, NaN, Infinity or unsafe quantity is UNKNOWN (it is
 * never coerced to 0 and never claims an exact sum).
 */
export function knownMetric(value: number): KnownMetric {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
		return UNKNOWN_METRIC
	}
	return Object.freeze({ known: true, value })
}

/**
 * The relationship between `inputTokens` and the cache categories, carried so a
 * consumer can never add a cache subset onto an already inclusive total.
 */
export type CacheBasis = "inclusive" | "disjoint" | "unknown"

export type UsageBasis = "logical" | "attempt"
export type UsageSemantics = "provider_reported" | "estimated" | "unknown"
export type ReceiptRevisionSemantics = "cumulative_replacement" | "disjoint_delta" | "unsupported"
export type ReceiptFinality = "final" | "provisional" | "unknown"

export interface UsageReceiptMetrics {
	readonly inputTokens: KnownMetric
	readonly outputTokens: KnownMetric
	readonly cacheReadTokens: KnownMetric
	readonly cacheWriteTokens: KnownMetric
	readonly cacheBasis: CacheBasis
	/** `logical` = per logical invocation; `attempt` = per physical attempt. */
	readonly basis: UsageBasis
	readonly semantics: UsageSemantics
	/** Internal provenance. NEVER exported raw (R05 export allowlist). */
	readonly providerId: string | null
}

/** ONE usage receipt delivery, bound to its own identity. */
export interface UsageReceipt {
	/** Producer-certified LOGICAL receipt identity. */
	readonly receiptId: string
	readonly receiptRevision: string
	readonly key: LogicalInvocationKey
	/** Separately typed PHYSICAL attempt identity where the producer exposes one. */
	readonly providerAttemptId: string | null
	readonly metrics: UsageReceiptMetrics
	readonly serviceDurationMs: KnownMetric
	readonly finality: ReceiptFinality
	readonly revisionSemantics: ReceiptRevisionSemantics
}

function normalizeCacheBasis(value: unknown): CacheBasis {
	return value === "inclusive" || value === "disjoint" ? value : "unknown"
}

function normalizeSemantics(value: unknown): UsageSemantics {
	return value === "provider_reported" || value === "estimated" ? value : "unknown"
}

function normalizeBasis(value: unknown): UsageBasis {
	return value === "attempt" ? "attempt" : "logical"
}

function normalizeFinality(value: unknown): ReceiptFinality {
	return value === "final" || value === "provisional" ? value : "unknown"
}

function normalizeRevisionSemantics(value: unknown): ReceiptRevisionSemantics {
	return value === "cumulative_replacement" || value === "disjoint_delta" ? value : "unsupported"
}

function detachMetric(metric: KnownMetric | undefined): KnownMetric {
	if (!metric || metric.known !== true) return UNKNOWN_METRIC
	return knownMetric(metric.value as number)
}

function detachReceiptMetrics(metrics: UsageReceiptMetrics): UsageReceiptMetrics {
	return Object.freeze({
		inputTokens: detachMetric(metrics.inputTokens),
		outputTokens: detachMetric(metrics.outputTokens),
		cacheReadTokens: detachMetric(metrics.cacheReadTokens),
		cacheWriteTokens: detachMetric(metrics.cacheWriteTokens),
		cacheBasis: normalizeCacheBasis(metrics.cacheBasis),
		basis: normalizeBasis(metrics.basis),
		semantics: normalizeSemantics(metrics.semantics),
		providerId: isBoundedIdentityString(metrics.providerId) ? metrics.providerId : null,
	})
}

/**
 * Detach and validate a receipt at admission.
 *
 * The returned receipt shares NO reference with the caller's object graph: a
 * later mutation of the caller's key, metrics or nested values cannot affect
 * the retained canonical identity or any prior capture.
 */
export function detachUsageReceipt(receipt: UsageReceipt): UsageReceipt | null {
	if (!receipt || typeof receipt !== "object") return null
	if (!isBoundedIdentityString(receipt.receiptId)) return null
	if (!isBoundedIdentityString(receipt.receiptRevision)) return null
	const key = validateLogicalInvocationKey(receipt.key)
	if (!key) return null
	const providerAttemptId =
		receipt.providerAttemptId === null
			? null
			: isBoundedIdentityString(receipt.providerAttemptId)
				? receipt.providerAttemptId
				: null
	const metrics = detachReceiptMetrics(receipt.metrics)
	return Object.freeze({
		receiptId: receipt.receiptId,
		receiptRevision: receipt.receiptRevision,
		key,
		providerAttemptId,
		metrics,
		serviceDurationMs: detachMetric(receipt.serviceDurationMs),
		finality: normalizeFinality(receipt.finality),
		revisionSemantics: normalizeRevisionSemantics(receipt.revisionSemantics),
	})
}

const METRIC_NAMES = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"] as const
export type DispatchMetricName = (typeof METRIC_NAMES)[number]

export const DISPATCH_METRIC_NAMES: readonly DispatchMetricName[] = Object.freeze([...METRIC_NAMES])

/** Canonical content fingerprint of a detached receipt (content equality is exact). */
function receiptContentFingerprint(receipt: UsageReceipt): string {
	const m = receipt.metrics
	return JSON.stringify([
		receipt.receiptRevision,
		receipt.providerAttemptId,
		m.basis,
		m.semantics,
		m.cacheBasis,
		metricTuple(m.inputTokens),
		metricTuple(m.outputTokens),
		metricTuple(m.cacheReadTokens),
		metricTuple(m.cacheWriteTokens),
		metricTuple(receipt.serviceDurationMs),
		receipt.finality,
		receipt.revisionSemantics,
	])
}

function metricTuple(metric: KnownMetric): readonly [boolean, number | null] {
	return metric.known === true && typeof metric.value === "number" ? [true, metric.value] : [false, null]
}

/** Closed set of receipt-conflict / unsupported-semantics reason codes. */
export type ReceiptConflictReason =
	| "content_mismatch_same_revision"
	| "multiple_logical_receipts"
	| "multiple_attempt_receipts"
	| "revision_semantics_unsupported"
	| "metric_accumulation_overflow"
	| "semantics_basis_mismatch"

export type ReceiptAdmissionReason =
	| "receipt_invalid"
	| "attempt_basis_without_attempt_identity"
	| "invocation_not_observed"
	| "invocation_evicted"
	| "identity_coverage_degraded"
	| "receipt_capacity_exhausted"

export type ReceiptAdmission =
	| { readonly kind: "applied"; readonly record: DispatchAttributionRecord; readonly receipt: UsageReceipt }
	| { readonly kind: "update_applied"; readonly record: DispatchAttributionRecord; readonly receipt: UsageReceipt }
	| { readonly kind: "duplicate" }
	| { readonly kind: "conflict"; readonly reason: ReceiptConflictReason }
	| { readonly kind: "unsupported_semantics"; readonly reason: ReceiptConflictReason }
	| { readonly kind: "foreign_scope" }
	| { readonly kind: "unmatched"; readonly reason: ReceiptAdmissionReason }
	| { readonly kind: "invalid_input"; readonly reason: ReceiptAdmissionReason }
	| { readonly kind: "capacity_saturated"; readonly reason: ReceiptAdmissionReason }

/** Effective logical contribution of one retained invocation. */
export interface EffectiveLogicalContribution {
	readonly receiptId: string
	readonly receiptRevision: string
	readonly metrics: UsageReceiptMetrics
	readonly serviceDurationMs: KnownMetric
	readonly finality: ReceiptFinality
	readonly revisionSemantics: ReceiptRevisionSemantics
}

interface AttemptEntry {
	readonly receiptId: string
	readonly revision: string
	readonly fingerprint: string
	readonly serviceDurationMs: KnownMetric
	readonly finality: ReceiptFinality
	readonly revisionSemantics: ReceiptRevisionSemantics
}

interface RetainedInvocation {
	readonly record: DispatchAttributionRecord
	/** `${receiptId}\u0000${revision}` -> content fingerprint (bounded). */
	readonly seen: Map<string, string>
	logicalReceiptId: string | null
	effective: EffectiveLogicalContribution | null
	ambiguousReason: ReceiptConflictReason | null
	readonly attempts: Map<string, AttemptEntry>
	attemptSlots: number
}

export interface DispatchAttributionStoreOptions {
	readonly capacityInvocations?: number
	readonly capacityReceiptsPerInvocation?: number
	readonly capacityAttemptsPerInvocation?: number
	readonly capacityEvictedTombstones?: number
}

function resolveCapacity(value: unknown, minimum: number, maximum: number, fallback: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback
	const truncated = Math.trunc(value)
	if (!Number.isFinite(truncated)) return fallback
	if (truncated < minimum) return minimum
	if (truncated > maximum) return maximum
	return truncated
}

function saturatingIncrement(counter: number): number {
	return counter >= DISPATCH_ATTRIBUTION_MAX_SAFE_INTEGER ? DISPATCH_ATTRIBUTION_MAX_SAFE_INTEGER : counter + 1
}

function checkedAdd(a: KnownMetric, b: KnownMetric): KnownMetric {
	if (a.known !== true || b.known !== true) return UNKNOWN_METRIC
	return knownMetric((a.value as number) + (b.value as number))
}

/** Accounting of everything the store observed, retained and lost. */
export interface DispatchCoverageAccounting {
	readonly recordsObserved: number
	readonly recordsRetained: number
	readonly recordsEvicted: number
	readonly attemptsRetained: number
	readonly duplicateCaptures: number
	readonly evictedReplayRefused: number
	readonly foreignScopeCaptures: number
	readonly tombstonesDropped: number
	readonly identityCoverage: "exact" | "degraded"
	readonly receiptConflicts: number
	readonly unsupportedSemantics: number
	readonly duplicateReceipts: number
	readonly appliedReceipts: number
	readonly foreignScopeReceipts: number
	readonly unmatchedReceipts: number
	readonly invalidInputs: number
	readonly capacitySaturated: number
}

const ZERO_COVERAGE: DispatchCoverageAccounting = Object.freeze({
	recordsObserved: 0,
	recordsRetained: 0,
	recordsEvicted: 0,
	attemptsRetained: 0,
	duplicateCaptures: 0,
	evictedReplayRefused: 0,
	foreignScopeCaptures: 0,
	tombstonesDropped: 0,
	identityCoverage: "exact" as const,
	receiptConflicts: 0,
	unsupportedSemantics: 0,
	duplicateReceipts: 0,
	appliedReceipts: 0,
	foreignScopeReceipts: 0,
	unmatchedReceipts: 0,
	invalidInputs: 0,
	capacitySaturated: 0,
})

/** The numeric coverage counters (identityCoverage is a separate flag). */
type CoverageCounterKey = Exclude<keyof DispatchCoverageAccounting, "identityCoverage">

type CoverageCounterState = Record<CoverageCounterKey, number> & {
	identityCoverage: "exact" | "degraded"
}

/**
 * The bounded observation store: ONE scope, finite effective caps, oldest-first
 * eviction with the loss COUNTED, and a bounded eviction tombstone ring whose
 * overflow is disclosed as DEGRADED identity coverage (never an unbounded
 * tombstone set, and never a claim of perfect replay detection).
 */
export class DispatchAttributionStore {
	private readonly invocations = new Map<string, RetainedInvocation>()
	private readonly evictedTombstones = new Set<string>()
	private readonly scope: DispatchAttributionScope
	private readonly capacityInvocations: number
	private readonly capacityReceipts: number
	private readonly capacityAttempts: number
	private readonly capacityTombstones: number
	private counters: CoverageCounterState = { ...ZERO_COVERAGE }

	constructor(scope: DispatchAttributionScope, options: DispatchAttributionStoreOptions = {}) {
		const validated = validateDispatchScope(scope)
		if (!validated) throw new Error("DispatchAttributionStore requires a valid scope")
		this.scope = validated
		this.capacityInvocations = resolveCapacity(
			options.capacityInvocations,
			1,
			DISPATCH_ATTRIBUTION_MAX_INVOCATIONS,
			DISPATCH_ATTRIBUTION_DEFAULT_INVOCATIONS,
		)
		this.capacityReceipts = resolveCapacity(
			options.capacityReceiptsPerInvocation,
			1,
			DISPATCH_ATTRIBUTION_MAX_RECEIPTS_PER_INVOCATION,
			DISPATCH_ATTRIBUTION_DEFAULT_RECEIPTS_PER_INVOCATION,
		)
		this.capacityAttempts = resolveCapacity(
			options.capacityAttemptsPerInvocation,
			1,
			DISPATCH_ATTRIBUTION_MAX_ATTEMPTS_PER_INVOCATION,
			DISPATCH_ATTRIBUTION_MAX_ATTEMPTS_PER_INVOCATION,
		)
		// The tombstone ring is at least as large as the retention capacity, so a
		// single eviction never immediately degrades identity coverage.
		this.capacityTombstones = resolveCapacity(
			options.capacityEvictedTombstones,
			this.capacityInvocations,
			DISPATCH_ATTRIBUTION_MAX_INVOCATIONS,
			this.capacityInvocations,
		)
	}

	scopeSnapshot(): DispatchAttributionScope {
		return this.scope
	}

	private bump(key: CoverageCounterKey): void {
		this.counters[key] = saturatingIncrement(this.counters[key])
	}

	private rememberTombstone(id: string): void {
		if (this.evictedTombstones.has(id)) return
		this.evictedTombstones.add(id)
		while (this.evictedTombstones.size > this.capacityTombstones) {
			const oldest = this.evictedTombstones.values().next()
			if (oldest.done) break
			this.evictedTombstones.delete(oldest.value)
			this.bump("tombstonesDropped")
			this.counters.identityCoverage = "degraded"
		}
	}

	/**
	 * Capture the frozen dispatch record at the dispatch boundary.
	 *
	 * A second capture for a retained key, and a capture for an EVICTED key, are
	 * both refused: a late replay after eviction can never create a new certified
	 * dispatch. Once identity knowledge was lost (degraded coverage) a captured
	 * record is explicitly marked `unverified_after_identity_loss`.
	 */
	captureDispatch(input: DispatchAttributionInput): DispatchAttributionRecord | null {
		const validatedKey = validateLogicalInvocationKey(input.key)
		if (!validatedKey) {
			this.bump("invalidInputs")
			return null
		}
		if (!sameScope(validatedKey, this.scope)) {
			this.bump("foreignScopeCaptures")
			return null
		}
		const id = canonicalLogicalInvocationKey(validatedKey)
		if (this.invocations.has(id)) {
			this.bump("duplicateCaptures")
			return null
		}
		if (this.evictedTombstones.has(id)) {
			this.bump("evictedReplayRefused")
			return null
		}
		const freshness: DispatchIdentityFreshness =
			this.counters.identityCoverage === "degraded" ? "unverified_after_identity_loss" : "verified"
		const record = captureDispatchAttribution({ ...input, key: validatedKey, identityFreshness: freshness })
		if (!record) {
			this.bump("invalidInputs")
			return null
		}
		this.invocations.set(id, {
			record,
			seen: new Map(),
			logicalReceiptId: null,
			effective: null,
			ambiguousReason: null,
			attempts: new Map(),
			attemptSlots: 0,
		})
		this.bump("recordsObserved")
		while (this.invocations.size > this.capacityInvocations) {
			const oldest = this.invocations.keys().next()
			if (oldest.done) break
			this.invocations.delete(oldest.value)
			this.bump("recordsEvicted")
			this.rememberTombstone(oldest.value)
		}
		return record
	}

	/** The retained frozen dispatch record for a key, if it survived retention. */
	recordFor(key: LogicalInvocationKey): DispatchAttributionRecord | null {
		const validated = validateLogicalInvocationKey(key)
		if (!validated) return null
		return this.invocations.get(canonicalLogicalInvocationKey(validated))?.record ?? null
	}

	coverage(): DispatchCoverageAccounting {
		return Object.freeze({ ...this.counters, recordsRetained: this.invocations.size })
	}

	admitReceipt(input: UsageReceipt): ReceiptAdmission {
		const receipt = detachUsageReceipt(input)
		if (!receipt) {
			this.bump("invalidInputs")
			return { kind: "invalid_input", reason: "receipt_invalid" }
		}
		if (!sameScope(receipt.key, this.scope)) {
			this.bump("foreignScopeReceipts")
			return { kind: "foreign_scope" }
		}
		const id = canonicalLogicalInvocationKey(receipt.key)
		const retained = this.invocations.get(id)
		if (!retained) {
			this.bump("unmatchedReceipts")
			return {
				kind: "unmatched",
				reason: this.evictedTombstones.has(id)
					? "invocation_evicted"
					: this.counters.identityCoverage === "degraded"
						? "identity_coverage_degraded"
						: "invocation_not_observed",
			}
		}
		if (receipt.metrics.basis === "attempt") return this.admitAttemptReceipt(retained, receipt)
		return this.admitLogicalReceipt(retained, receipt)
	}

	private admitAttemptReceipt(retained: RetainedInvocation, receipt: UsageReceipt): ReceiptAdmission {
		const attemptId = receipt.providerAttemptId
		if (attemptId === null) {
			// An attempt-basis receipt without an authoritative attempt identity.
			this.bump("unsupportedSemantics")
			return { kind: "invalid_input", reason: "attempt_basis_without_attempt_identity" }
		}
		const fingerprint = receiptContentFingerprint(receipt)
		const existing = retained.attempts.get(attemptId)
		if (existing) {
			if (
				existing.receiptId !== receipt.receiptId ||
				existing.revision !== receipt.receiptRevision ||
				existing.fingerprint !== fingerprint
			) {
				if (existing.receiptId !== receipt.receiptId) {
					this.bump("receiptConflicts")
					return { kind: "conflict", reason: "multiple_attempt_receipts" }
				}
				if (existing.revision === receipt.receiptRevision) {
					this.bump("receiptConflicts")
					return { kind: "conflict", reason: "content_mismatch_same_revision" }
				}
				if (
					existing.revisionSemantics !== "cumulative_replacement" ||
					receipt.revisionSemantics !== "cumulative_replacement"
				) {
					this.bump("unsupportedSemantics")
					return { kind: "unsupported_semantics", reason: "revision_semantics_unsupported" }
				}
				retained.attempts.set(attemptId, {
					receiptId: receipt.receiptId,
					revision: receipt.receiptRevision,
					fingerprint,
					serviceDurationMs: receipt.serviceDurationMs,
					finality: receipt.finality,
					revisionSemantics: receipt.revisionSemantics,
				})
				this.bump("appliedReceipts")
				return { kind: "update_applied", record: retained.record, receipt }
			}
			this.bump("duplicateReceipts")
			return { kind: "duplicate" }
		}
		if (retained.attemptSlots >= this.capacityAttempts) {
			this.bump("capacitySaturated")
			return { kind: "capacity_saturated", reason: "receipt_capacity_exhausted" }
		}
		retained.attempts.set(attemptId, {
			receiptId: receipt.receiptId,
			revision: receipt.receiptRevision,
			fingerprint,
			serviceDurationMs: receipt.serviceDurationMs,
			finality: receipt.finality,
			revisionSemantics: receipt.revisionSemantics,
		})
		retained.attemptSlots += 1
		this.bump("attemptsRetained")
		this.bump("appliedReceipts")
		return { kind: "applied", record: retained.record, receipt }
	}

	private admitLogicalReceipt(retained: RetainedInvocation, receipt: UsageReceipt): ReceiptAdmission {
		const fingerprint = receiptContentFingerprint(receipt)
		const seenKey = `${receipt.receiptId}\u0000${receipt.receiptRevision}`
		const seenFingerprint = retained.seen.get(seenKey)
		if (seenFingerprint !== undefined) {
			if (seenFingerprint === fingerprint) {
				// A true retransmission of the identical canonical delivery.
				this.bump("duplicateReceipts")
				return { kind: "duplicate" }
			}
			// Same identity AND same revision, DIFFERENT canonical content.
			this.bump("receiptConflicts")
			return { kind: "conflict", reason: "content_mismatch_same_revision" }
		}
		if (retained.seen.size >= this.capacityReceipts) {
			this.bump("capacitySaturated")
			return { kind: "capacity_saturated", reason: "receipt_capacity_exhausted" }
		}
		if (retained.logicalReceiptId === null) {
			retained.seen.set(seenKey, fingerprint)
			retained.logicalReceiptId = receipt.receiptId
			retained.effective = {
				receiptId: receipt.receiptId,
				receiptRevision: receipt.receiptRevision,
				metrics: receipt.metrics,
				serviceDurationMs: receipt.serviceDurationMs,
				finality: receipt.finality,
				revisionSemantics: receipt.revisionSemantics,
			}
			this.bump("appliedReceipts")
			return { kind: "applied", record: retained.record, receipt }
		}
		if (retained.logicalReceiptId !== receipt.receiptId) {
			// A DISTINCT logical receipt for one logical invocation must not become
			// an arbitrary first-receipt choice: the quantity is ambiguous.
			retained.ambiguousReason = retained.ambiguousReason ?? "multiple_logical_receipts"
			this.bump("receiptConflicts")
			return { kind: "conflict", reason: "multiple_logical_receipts" }
		}
		// Same logical receipt, a NEW revision: accepted ONLY with producer-
		// established semantics, never by silent substitution.
		const effective = retained.effective
		if (!effective || retained.ambiguousReason !== null) {
			this.bump("unsupportedSemantics")
			return {
				kind: "unsupported_semantics",
				reason: retained.ambiguousReason ?? "revision_semantics_unsupported",
			}
		}
		const semantics = receipt.revisionSemantics
		if (
			semantics === "unsupported" ||
			effective.revisionSemantics === "unsupported" ||
			semantics !== effective.revisionSemantics
		) {
			retained.ambiguousReason = "revision_semantics_unsupported"
			this.bump("unsupportedSemantics")
			return { kind: "unsupported_semantics", reason: "revision_semantics_unsupported" }
		}
		if (semantics === "cumulative_replacement") {
			retained.seen.set(seenKey, fingerprint)
			retained.effective = {
				receiptId: receipt.receiptId,
				receiptRevision: receipt.receiptRevision,
				metrics: receipt.metrics,
				serviceDurationMs: receipt.serviceDurationMs,
				finality: receipt.finality,
				revisionSemantics: semantics,
			}
			this.bump("appliedReceipts")
			return { kind: "update_applied", record: retained.record, receipt }
		}
		// disjoint_delta: a set of revisions whose deltas accumulate additively.
		if (
			effective.metrics.semantics !== receipt.metrics.semantics ||
			effective.metrics.cacheBasis !== receipt.metrics.cacheBasis
		) {
			retained.ambiguousReason = "semantics_basis_mismatch"
			this.bump("unsupportedSemantics")
			return { kind: "unsupported_semantics", reason: "semantics_basis_mismatch" }
		}
		const accumulated: UsageReceiptMetrics = {
			inputTokens: checkedAdd(effective.metrics.inputTokens, receipt.metrics.inputTokens),
			outputTokens: checkedAdd(effective.metrics.outputTokens, receipt.metrics.outputTokens),
			cacheReadTokens: checkedAdd(effective.metrics.cacheReadTokens, receipt.metrics.cacheReadTokens),
			cacheWriteTokens: checkedAdd(effective.metrics.cacheWriteTokens, receipt.metrics.cacheWriteTokens),
			cacheBasis: effective.metrics.cacheBasis,
			basis: "logical",
			semantics: effective.metrics.semantics,
			providerId: effective.metrics.providerId,
		}
		// An overflow makes the accumulated value UNKNOWN, and the invocation is
		// recorded as ambiguous so no exact total is claimed over it.
		const overflowed =
			!accumulated.inputTokens.known && !(!effective.metrics.inputTokens.known || !receipt.metrics.inputTokens.known)
		if (overflowed) {
			retained.ambiguousReason = "metric_accumulation_overflow"
		}
		retained.seen.set(seenKey, fingerprint)
		retained.effective = {
			receiptId: receipt.receiptId,
			receiptRevision: receipt.receiptRevision,
			metrics: Object.freeze(accumulated),
			serviceDurationMs: checkedAdd(effective.serviceDurationMs, receipt.serviceDurationMs),
			finality: receipt.finality,
			revisionSemantics: semantics,
		}
		if (overflowed) {
			this.bump("unsupportedSemantics")
			return { kind: "unsupported_semantics", reason: "metric_accumulation_overflow" }
		}
		this.bump("appliedReceipts")
		return { kind: "update_applied", record: retained.record, receipt }
	}

	/**
	 * Deterministic, DETACHED and FROZEN projection of the retained population.
	 * A later delivery, selection, disposal or consumer mutation cannot affect
	 * this snapshot or any earlier one.
	 */
	project(): DispatchAttributionProjection {
		const invocations: DispatchAttributionInvocationView[] = []
		for (const retained of this.invocations.values()) {
			invocations.push(
				Object.freeze({
					record: retained.record,
					effective: retained.effective ? Object.freeze({ ...retained.effective }) : null,
					ambiguousReason: retained.ambiguousReason,
					attemptCount: retained.attemptSlots,
				}),
			)
		}
		return Object.freeze({
			scope: this.scope,
			invocations: Object.freeze(invocations),
			coverage: this.coverage(),
		})
	}
}

/** One retained invocation view: frozen record + its effective logical contribution. */
export interface DispatchAttributionInvocationView {
	readonly record: DispatchAttributionRecord
	readonly effective: EffectiveLogicalContribution | null
	readonly ambiguousReason: ReceiptConflictReason | null
	readonly attemptCount: number
}

export interface DispatchAttributionProjection {
	readonly scope: DispatchAttributionScope
	readonly invocations: readonly DispatchAttributionInvocationView[]
	readonly coverage: DispatchCoverageAccounting
}

/** Why a metric row is UNKNOWN for an eligible invocation. */
export type DispatchUnknownReason = "receipt_absent" | "receipt_ambiguous" | "receipt_semantics_unknown" | "metric_unknown"

export interface CheckedSum {
	readonly exact: boolean
	/** Exact sum when `exact`; null when any part was unknown or overflowed. */
	readonly value: number | null
}

function checkedSum(parts: readonly number[]): CheckedSum {
	let total = 0
	for (const part of parts) {
		if (typeof part !== "number" || !Number.isSafeInteger(part) || part < 0) {
			return { exact: false, value: null }
		}
		const next = total + part
		if (!Number.isSafeInteger(next)) return { exact: false, value: null }
		total = next
	}
	return { exact: true, value: total }
}

/** Per-owner bucket of KNOWN metric totals over the certified population. */
export interface AttributionBucket {
	/** INTERNAL owner identity. Never exported raw (see the export allowlist). */
	readonly ownerItemId: string
	readonly knownCount: number
	readonly subtotal: CheckedSum
}

export interface SemanticsPartitionReport {
	readonly semantics: "provider_reported" | "estimated"
	readonly knownCount: number
	/** Independently summed over the eligible population of THIS partition. */
	readonly populationSubtotal: CheckedSum
	readonly owned: readonly AttributionBucket[]
	readonly ownerlessKnown: CheckedSum
	readonly unattributedKnown: CheckedSum
}

export type DispatchCoverageClass = "complete_relative_to_retained" | "partial" | "unavailable"

export interface MetricConservationReport {
	readonly metric: DispatchMetricName
	readonly basis: "logical"
	readonly eligibleUnique: number
	readonly knownCount: number
	readonly unknownCount: number
	readonly partitions: readonly SemanticsPartitionReport[]
	readonly coverage: DispatchCoverageClass
	readonly replayDetection: "exact" | "degraded"
	readonly unknownReason: DispatchUnknownReason | null
	readonly omitted: DispatchCoverageAccounting
	readonly costProvenance: "unavailable"
	readonly attemptBasisIncluded: false
}

/**
 * The conserved per-metric partition over the retained certified population.
 *
 * For each metric and each COMPATIBLE population (a semantics class), over the
 * eligible certified invocations:
 *
 *   eligibleUnique     = knownCount + unknownCount
 *   populationSubtotal = Σ known values in the eligible population
 *                      == Σ per-owner known + ownerless known + unattributed known
 *
 * Reported and estimated values are NEVER aggregated into one authoritative
 * total (they live in distinct partitions); attempt-basis receipts are NEVER
 * added into the logical subtotal; a known field of an invocation with other
 * unknown fields is still counted; and coverage is reported as partial whenever
 * anything was omitted even if every retained metric is known.
 */
export function summarizeAttribution(projection: DispatchAttributionProjection): MetricConservationReport[] {
	const reports: MetricConservationReport[] = []
	for (const metric of METRIC_NAMES) {
		const partitions = new Map<
			"provider_reported" | "estimated",
			{
				knownCount: number
				values: number[]
				byOwner: Map<string, number[]>
				ownerless: number[]
				unattributed: number[]
			}
		>()
		let knownCount = 0
		let unknownCount = 0
		let unknownReason: DispatchUnknownReason | null = null
		const noteUnknown = (reason: DispatchUnknownReason) => {
			unknownCount += 1
			unknownReason = unknownReason ?? reason
		}
		for (const view of projection.invocations) {
			if (view.ambiguousReason !== null) {
				noteUnknown("receipt_ambiguous")
				continue
			}
			const effective = view.effective
			if (!effective) {
				noteUnknown("receipt_absent")
				continue
			}
			const semantics = effective.metrics.semantics
			if (semantics === "unknown") {
				noteUnknown("receipt_semantics_unknown")
				continue
			}
			const value = effective.metrics[metric]
			if (value.known !== true || typeof value.value !== "number") {
				noteUnknown("metric_unknown")
				continue
			}
			knownCount += 1
			const bucket = partitions.get(semantics) ?? {
				knownCount: 0,
				values: [],
				byOwner: new Map<string, number[]>(),
				ownerless: [],
				unattributed: [],
			}
			bucket.knownCount += 1
			bucket.values.push(value.value)
			const record = view.record
			if (record.ownerClassification === "owned" && record.ownerItemId !== null) {
				const list = bucket.byOwner.get(record.ownerItemId) ?? []
				list.push(value.value)
				bucket.byOwner.set(record.ownerItemId, list)
			} else if (record.ownerClassification === "ownerless") {
				bucket.ownerless.push(value.value)
			} else {
				bucket.unattributed.push(value.value)
			}
			partitions.set(semantics, bucket)
		}
		const partitionReports: SemanticsPartitionReport[] = []
		for (const semantics of ["provider_reported", "estimated"] as const) {
			const bucket = partitions.get(semantics)
			if (!bucket) continue
			const owned: AttributionBucket[] = [...bucket.byOwner.entries()]
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([ownerItemId, values]) => ({
					ownerItemId,
					knownCount: values.length,
					subtotal: checkedSum(values),
				}))
			partitionReports.push(
				Object.freeze({
					semantics,
					knownCount: bucket.knownCount,
					populationSubtotal: checkedSum(bucket.values),
					owned: Object.freeze(owned),
					ownerlessKnown: checkedSum(bucket.ownerless),
					unattributedKnown: checkedSum(bucket.unattributed),
				}),
			)
		}
		const coverage = projection.coverage
		const replayDetection: "exact" | "degraded" = coverage.identityCoverage === "degraded" ? "degraded" : "exact"
		const incomplete =
			unknownCount > 0 ||
			coverage.recordsEvicted > 0 ||
			coverage.tombstonesDropped > 0 ||
			coverage.capacitySaturated > 0 ||
			coverage.unmatchedReceipts > 0 ||
			coverage.receiptConflicts > 0 ||
			coverage.unsupportedSemantics > 0 ||
			replayDetection === "degraded"
		reports.push(
			Object.freeze({
				metric,
				basis: "logical" as const,
				eligibleUnique: knownCount + unknownCount,
				knownCount,
				unknownCount,
				partitions: Object.freeze(partitionReports),
				coverage:
					projection.invocations.length === 0
						? ("unavailable" as const)
						: incomplete
							? ("partial" as const)
							: ("complete_relative_to_retained" as const),
				replayDetection,
				unknownReason,
				omitted: coverage,
				costProvenance: "unavailable" as const,
				attemptBasisIncluded: false as const,
			}),
		)
	}
	return reports
}

/** Typed bounded outer unavailable result for the evidence export. */
export type DispatchAttributionExportResult =
	| {
			readonly kind: "evidence"
			readonly serialized: string
			readonly bytes: number
			readonly emitted: { readonly records: number; readonly metrics: number }
			readonly omitted: { readonly records: number; readonly metrics: number }
			readonly replayDetection: "exact" | "degraded"
	  }
	| {
			readonly kind: "unavailable"
			readonly reason: "invalid_budget" | "budget_below_minimum_envelope"
			readonly bytes: number
	  }

export const DISPATCH_ATTRIBUTION_EXPORT_SCHEMA_VERSION = 1

/** Capture-local opaque owner labels: no raw item id, no exported alias dictionary. */
function opaqueOwnerLabels(invocations: readonly DispatchAttributionInvocationView[]): Map<string, string> {
	const owners = new Set<string>()
	for (const view of invocations) {
		if (view.record.ownerClassification === "owned" && view.record.ownerItemId !== null) {
			owners.add(view.record.ownerItemId)
		}
	}
	const labels = new Map<string, string>()
	;[...owners].sort().forEach((owner, index) => labels.set(owner, `owner-${index + 1}`))
	return labels
}

function exportedCounts(coverage: DispatchCoverageAccounting): Record<string, number> {
	return {
		recordsObserved: coverage.recordsObserved,
		recordsRetained: coverage.recordsRetained,
		recordsEvicted: coverage.recordsEvicted,
		attemptsRetained: coverage.attemptsRetained,
		duplicateCaptures: coverage.duplicateCaptures,
		evictedReplayRefused: coverage.evictedReplayRefused,
		foreignScopeCaptures: coverage.foreignScopeCaptures,
		tombstonesDropped: coverage.tombstonesDropped,
		receiptConflicts: coverage.receiptConflicts,
		unsupportedSemantics: coverage.unsupportedSemantics,
		duplicateReceipts: coverage.duplicateReceipts,
		appliedReceipts: coverage.appliedReceipts,
		foreignScopeReceipts: coverage.foreignScopeReceipts,
		unmatchedReceipts: coverage.unmatchedReceipts,
		invalidInputs: coverage.invalidInputs,
		capacitySaturated: coverage.capacitySaturated,
	}
}

function buildExportCandidate(
	projection: DispatchAttributionProjection,
	reports: readonly MetricConservationReport[],
	ownerLabels: Map<string, string>,
	recordLimit: number,
	metricLimit: number,
): Record<string, unknown> {
	const invocations = projection.invocations.slice(0, recordLimit)
	const metrics = reports.slice(0, metricLimit)
	return {
		schemaVersion: DISPATCH_ATTRIBUTION_EXPORT_SCHEMA_VERSION,
		kind: "dispatch_attribution_evidence",
		scope: { scopeRef: "scope-1", observationEpoch: projection.scope.observationEpoch },
		emitted: { records: invocations.length, metrics: metrics.length },
		omitted: {
			records: projection.invocations.length - invocations.length,
			metrics: reports.length - metrics.length,
		},
		replayDetection: projection.coverage.identityCoverage === "degraded" ? "degraded" : "exact",
		counts: exportedCounts(projection.coverage),
		records: invocations.map((view, index) => ({
			invocationRef: `i${index + 1}`,
			ownerRef:
				view.record.ownerClassification === "owned" && view.record.ownerItemId !== null
					? (ownerLabels.get(view.record.ownerItemId) ?? null)
					: null,
			ownerClassification: view.record.ownerClassification,
			reason: view.record.reason,
			revisionKnown: view.record.revisionKnown,
			identityFreshness: view.record.identityFreshness,
			boundAtMonotonicMs: view.record.boundAtMonotonicMs,
			attemptCount: view.attemptCount,
		})),
		metrics: metrics.map((report) => ({
			metric: report.metric,
			basis: report.basis,
			eligibleUnique: report.eligibleUnique,
			knownCount: report.knownCount,
			unknownCount: report.unknownCount,
			coverage: report.coverage,
			replayDetection: report.replayDetection,
			unknownReason: report.unknownReason,
			costProvenance: report.costProvenance,
			partitions: report.partitions.map((partition) => ({
				semantics: partition.semantics,
				knownCount: partition.knownCount,
				populationSubtotal: partition.populationSubtotal.value,
				exact: partition.populationSubtotal.exact,
				ownerlessKnown: partition.ownerlessKnown.value,
				unattributedKnown: partition.unattributedKnown.value,
				owned: partition.owned.map((bucket) => ({
					ownerRef: ownerLabels.get(bucket.ownerItemId) ?? null,
					knownCount: bucket.knownCount,
					subtotal: bucket.subtotal.value,
					exact: bucket.subtotal.exact,
				})),
			})),
		})),
	}
}

/**
 * Serialize the STRUCTURAL evidence under an EXACT complete UTF-8 byte budget.
 *
 * Structural privacy is an export ALLOWLIST: only opaque references, counters,
 * enums and bounded reason codes leave this function. No raw item id, receipt
 * id, session/task/provider/model string, prompt, path or free-form reason is
 * ever serialized. Degradation is deterministic (records then metrics are
 * dropped from the end), coverage is truthful (emitted/omitted/retained) and a
 * budget below the minimum envelope yields a typed outer UNAVAILABLE result —
 * never an over-budget union emitted as evidence.
 */
export function exportDispatchAttributionEvidence(
	projection: DispatchAttributionProjection,
	maxBytes: number,
): DispatchAttributionExportResult {
	if (
		typeof maxBytes !== "number" ||
		!Number.isFinite(maxBytes) ||
		maxBytes <= 0 ||
		!Number.isSafeInteger(Math.trunc(maxBytes))
	) {
		return { kind: "unavailable", reason: "invalid_budget", bytes: 0 }
	}
	const budget = Math.trunc(maxBytes)
	const reports = summarizeAttribution(projection)
	const ownerLabels = opaqueOwnerLabels(projection.invocations)
	const minimum = buildExportCandidate(projection, reports, ownerLabels, 0, 0)
	const minimumBytes = exactUtf8ByteLength(minimum)
	if (minimumBytes > budget) {
		return { kind: "unavailable", reason: "budget_below_minimum_envelope", bytes: minimumBytes }
	}
	let recordLimit = projection.invocations.length
	let metricLimit = reports.length
	let candidate = buildExportCandidate(projection, reports, ownerLabels, recordLimit, metricLimit)
	let bytes = exactUtf8ByteLength(candidate)
	while (bytes > budget && (recordLimit > 0 || metricLimit > 0)) {
		if (recordLimit > 0) recordLimit -= 1
		else metricLimit -= 1
		candidate = buildExportCandidate(projection, reports, ownerLabels, recordLimit, metricLimit)
		bytes = exactUtf8ByteLength(candidate)
	}
	if (bytes > budget) {
		return { kind: "unavailable", reason: "budget_below_minimum_envelope", bytes }
	}
	const serialized = JSON.stringify(candidate)
	return {
		kind: "evidence",
		serialized,
		bytes,
		emitted: { records: recordLimit, metrics: metricLimit },
		omitted: { records: projection.invocations.length - recordLimit, metrics: reports.length - metricLimit },
		replayDetection: projection.coverage.identityCoverage === "degraded" ? "degraded" : "exact",
	}
}
