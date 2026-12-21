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
	/**
	 * ACT-CLINEMM-TDP-03-C2 (R03) — the SOURCE-CERTIFIED monotonic revision
	 * ordinal, when the producer actually exposes one.
	 *
	 * Receipt revision strings are OPAQUE unless the incumbent producer proves
	 * an order. A synthetic numeric string ("1" < "2") is NOT a source
	 * certification: without this ordinal a cumulative replacement is
	 * UNORDERABLE and cannot masquerade as an authoritative newer quantity.
	 * Absent/unknown means ordering is not certified.
	 */
	readonly revisionOrdinal?: KnownMetric
	/**
	 * ACT-CLINEMM-TDP-03-C2 (R03) — whether the incumbent producer CERTIFIES
	 * that `revisionOrdinal` is a monotonic ordering authority. Absent/false
	 * means a cumulative replacement cannot be ordered and is refused.
	 */
	readonly revisionOrderCertified?: boolean
}

function normalizeCacheBasis(value: unknown): CacheBasis {
	return value === "inclusive" || value === "disjoint" ? value : "unknown"
}

function normalizeSemantics(value: unknown): UsageSemantics {
	return value === "provider_reported" || value === "estimated" ? value : "unknown"
}

/**
 * ACT-CLINEMM-TDP-03-C2 (R05) — CLOSED accounting basis.
 *
 * C1 defaulted anything other than "attempt" to "logical", so an invalid or
 * unknown basis was silently admitted as an eligible logical receipt. The
 * basis is now CLOSED: only `"logical"` and `"attempt"` are accepted, and any
 * other value is REFUSED at the boundary rather than normalized.
 */
function normalizeBasis(value: unknown): UsageBasis | null {
	return value === "logical" || value === "attempt" ? value : null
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

function detachReceiptMetrics(metrics: UsageReceiptMetrics): UsageReceiptMetrics | null {
	if (!metrics || typeof metrics !== "object") return null
	const basis = normalizeBasis(metrics.basis)
	if (basis === null) return null
	return Object.freeze({
		inputTokens: detachMetric(metrics.inputTokens),
		outputTokens: detachMetric(metrics.outputTokens),
		cacheReadTokens: detachMetric(metrics.cacheReadTokens),
		cacheWriteTokens: detachMetric(metrics.cacheWriteTokens),
		cacheBasis: normalizeCacheBasis(metrics.cacheBasis),
		basis,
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
	// R05 — an invalid/unsupported accounting basis or a malformed metrics
	// structure is REFUSED, never silently normalized into a logical receipt.
	if (metrics === null) return null
	const revisionOrdinal = detachMetric(receipt.revisionOrdinal)
	const revisionOrderCertified = receipt.revisionOrderCertified === true && revisionOrdinal.known === true
	return Object.freeze({
		receiptId: receipt.receiptId,
		receiptRevision: receipt.receiptRevision,
		key,
		providerAttemptId,
		metrics,
		serviceDurationMs: detachMetric(receipt.serviceDurationMs),
		finality: normalizeFinality(receipt.finality),
		revisionSemantics: normalizeRevisionSemantics(receipt.revisionSemantics),
		revisionOrdinal,
		revisionOrderCertified,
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
		metricTuple(receipt.revisionOrdinal),
		receipt.revisionOrderCertified,
	])
}

/**
 * ACT-CLINEMM-TDP-03-C5 (R02) — the canonical SOURCE content of an ATTEMPT
 * receipt.
 *
 * The provider-completion observation derives `serviceDurationMs` from the
 * OBSERVER clock (`endpointInstant - submitInstant`). Two byte-identical
 * deliveries of the SAME provider result observed at two different observer
 * instants therefore differed ONLY in that observer-derived duration, which
 * made the pre-correction core report a CONFLICT for an exact replay.
 *
 * Replay identity is the SOURCE content — the revision, the physical attempt
 * identity and the certified metric values — and NEVER an arrival clock. The
 * observer-derived duration is retained separately (first accepted observation
 * wins) and does not decide equality. A genuinely different authoritative
 * content for the same receipt/revision still disputes.
 */
function attemptSourceFingerprint(receipt: UsageReceipt): string {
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
		receipt.finality,
		receipt.revisionSemantics,
		metricTuple(receipt.revisionOrdinal),
		receipt.revisionOrderCertified,
	])
}

function metricTuple(metric: KnownMetric | undefined): readonly [boolean, number | null] {
	return metric?.known === true && typeof metric.value === "number" ? [true, metric.value] : [false, null]
}

/** Closed set of receipt-conflict / unsupported-semantics reason codes. */
export type ReceiptConflictReason =
	| "content_mismatch_same_revision"
	| "multiple_logical_receipts"
	| "multiple_attempt_receipts"
	| "revision_semantics_unsupported"
	| "revision_ordering_unsupported"
	| "terminal_finality_superseded"
	| "metric_accumulation_overflow"
	| "semantics_basis_mismatch"

export type ReceiptAdmissionReason =
	| "receipt_invalid"
	| "attempt_basis_without_attempt_identity"
	| "invocation_not_observed"
	| "invocation_evicted"
	| "identity_coverage_degraded"
	| "receipt_capacity_exhausted"
	/** ACT-CLINEMM-TDP-03-C6 — a completion/receipt cannot invent a certified submission. */
	| "attempt_not_submitted"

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
	/** R03 — source-certified revision ordering carried with the contribution. */
	readonly revisionOrdinal: KnownMetric
	readonly revisionOrderCertified: boolean
}

interface AttemptEntry {
	/**
	 * ACT-CLINEMM-TDP-03-C6 — a certified physical SUBMISSION is the population
	 * denominator. `receiptId` is `null` while no usage receipt has been admitted
	 * for the submitted attempt (submitted/pending or completed without usage).
	 */
	readonly receiptId: string | null
	readonly revision: string | null
	readonly fingerprint: string | null
	/**
	 * The VALIDATED, DETACHED metric values of this certified physical attempt
	 * once a usage receipt was admitted; `null` while the attempt is a certified
	 * submission with no usage yet (unknown, never zero).
	 */
	readonly metrics: UsageReceiptMetrics | null
	readonly serviceDurationMs: KnownMetric
	readonly finality: ReceiptFinality
	readonly revisionSemantics: ReceiptRevisionSemantics
	readonly revisionOrdinal: KnownMetric
	readonly revisionOrderCertified: boolean
	/**
	 * ACT-CLINEMM-TDP-03-C6 (R01) — a disputed attempt stays a CERTIFIED
	 * OBSERVED SUBMISSION in the population, but its contended value is removed
	 * from the known subtotal and counted UNKNOWN (dispute separately observable).
	 */
	readonly disputed: boolean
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

function saturatingIncrementBy(counter: number, delta: number): number {
	if (typeof delta !== "number" || !Number.isSafeInteger(delta) || delta <= 0) return counter
	const next = counter + delta
	return next >= DISPATCH_ATTRIBUTION_MAX_SAFE_INTEGER ? DISPATCH_ATTRIBUTION_MAX_SAFE_INTEGER : next
}

function checkedAdd(a: KnownMetric, b: KnownMetric): KnownMetric {
	if (a.known !== true || b.known !== true) return UNKNOWN_METRIC
	return knownMetric((a.value as number) + (b.value as number))
}

/**
 * ACT-CLINEMM-TDP-03-C2 (R03) — SOURCE-CERTIFIED revision ordering.
 *
 * A cumulative replacement may only replace an effective contribution when the
 * incumbent producer certified a monotonic ordinal on BOTH receipts and the
 * incoming ordinal is strictly greater. Opaque revision strings are never
 * ordered; a synthetic numeric string is not a source certification.
 */
function orderingCertified(
	current: { revisionOrdinal?: KnownMetric; revisionOrderCertified?: boolean },
	incoming: { revisionOrdinal?: KnownMetric; revisionOrderCertified?: boolean },
): boolean {
	if (current.revisionOrderCertified !== true || incoming.revisionOrderCertified !== true) return false
	if (current.revisionOrdinal?.known !== true || incoming.revisionOrdinal?.known !== true) return false
	return typeof current.revisionOrdinal.value === "number" && typeof incoming.revisionOrdinal.value === "number"
}

function orderedUpdateAllowed(
	current: { revisionOrdinal?: KnownMetric; revisionOrderCertified?: boolean },
	incoming: { revisionOrdinal?: KnownMetric; revisionOrderCertified?: boolean },
): boolean {
	if (!orderingCertified(current, incoming)) return false
	return (incoming.revisionOrdinal?.value as number) > (current.revisionOrdinal?.value as number)
}

/** Accounting of everything the store observed, retained and lost. */
export interface DispatchCoverageAccounting {
	readonly recordsObserved: number
	readonly recordsRetained: number
	readonly recordsEvicted: number
	/** R04 — CURRENT retained attempt entries (NOT a lifetime count). */
	readonly attemptsRetained: number
	/** R04 — lifetime attempts admitted (separate from the retained population). */
	readonly attemptsAdmitted: number
	/**
	 * ACT-CLINEMM-TDP-03-C6 — lifetime CERTIFIED PHYSICAL SUBMISSIONS admitted at
	 * the submission boundary. This is the population denominator; it is a
	 * SEPARATE namespace from receipts (`attemptsAdmitted`) and eviction.
	 */
	readonly attemptsSubmitted: number
	/** ACT-CLINEMM-TDP-03-C6 — lifetime completions refused because the attempt was never certified at submission. */
	readonly attemptsCompletionUnsubmitted: number
	/** R04 — lifetime attempts dropped with an evicted invocation. */
	readonly attemptsEvicted: number
	/** R01 — lifetime attempt content conflicts (disputed, not certified). */
	readonly attemptsDisputed: number
	/** R02 — observations REFUSED because identity knowledge was lost. */
	readonly uncertainObservations: number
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
	attemptsAdmitted: 0,
	attemptsSubmitted: 0,
	attemptsCompletionUnsubmitted: 0,
	attemptsEvicted: 0,
	attemptsDisputed: 0,
	uncertainObservations: 0,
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

/**
 * The numeric coverage counters (identityCoverage is a separate flag; the two
 * RETENTION-DERIVED counters `recordsRetained` and `attemptsRetained` are
 * computed from the live maps, not stored as lifetime bumps — R04).
 */
type CoverageCounterKey = Exclude<keyof DispatchCoverageAccounting, "identityCoverage" | "recordsRetained" | "attemptsRetained">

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
	 * dispatch.
	 *
	 * ACT-CLINEMM-TDP-03-C2 (R02) — DEGRADED IDENTITY IS NOT CERTIFIED
	 * UNIQUENESS. Once bounded tombstones are lost (identity knowledge is
	 * degraded) a later capture can no longer be certified as a NEW unique
	 * invocation: an oblivious replay of a forgotten identity must not regain
	 * certified uniqueness nor a fresh authoritative owner binding. The
	 * conservative policy is to REFUSE the uncertain observation (counted in its
	 * own `uncertainObservations` namespace, with no certified owner or usage
	 * contribution). Verified records retained BEFORE degradation stay qualified.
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
		if (this.counters.identityCoverage === "degraded") {
			// R02 — refuse to certify a new unique invocation whose identity may
			// have been seen and forgotten. Explicit coverage loss, no
			// contribution.
			this.bump("uncertainObservations")
			return null
		}
		const freshness: DispatchIdentityFreshness = "verified"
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
			const evicted = this.invocations.get(oldest.value)
			if (evicted)
				this.counters.attemptsEvicted = saturatingIncrementBy(this.counters.attemptsEvicted, evicted.attempts.size)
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
		// R04 — `attemptsRetained` reflects the ACTUAL current retained attempt
		// entries, never a lifetime counter that survives eviction.
		let attemptsRetained = 0
		for (const retained of this.invocations.values()) {
			attemptsRetained += retained.attempts.size
		}
		return Object.freeze({
			...this.counters,
			recordsRetained: this.invocations.size,
			attemptsRetained,
		})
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

	/**
	 * ACT-CLINEMM-TDP-03-C6 — certify ONE physical attempt at the ACTUAL
	 * SUBMISSION boundary. This is the ONLY way an attempt enters the eligible
	 * population P. A submission is admitted once per physical attempt identity;
	 * a receipt/completion can never invent a certified submission.
	 */
	certifyAttemptSubmission(
		key: LogicalInvocationKey,
		attemptId: string,
	):
		| { readonly kind: "certified" }
		| { readonly kind: "duplicate_submission" }
		| { readonly kind: "unmatched"; readonly reason: ReceiptAdmissionReason }
		| { readonly kind: "invalid_input"; readonly reason: ReceiptAdmissionReason }
		| { readonly kind: "capacity_saturated"; readonly reason: ReceiptAdmissionReason } {
		const validated = validateLogicalInvocationKey(key)
		if (!validated || !isBoundedIdentityString(attemptId)) {
			this.bump("invalidInputs")
			return { kind: "invalid_input", reason: "receipt_invalid" }
		}
		if (!sameScope(validated, this.scope)) {
			this.bump("foreignScopeCaptures")
			return { kind: "invalid_input", reason: "receipt_invalid" }
		}
		const id = canonicalLogicalInvocationKey(validated)
		const retained = this.invocations.get(id)
		if (!retained) {
			return {
				kind: "unmatched",
				reason: this.evictedTombstones.has(id)
					? "invocation_evicted"
					: this.counters.identityCoverage === "degraded"
						? "identity_coverage_degraded"
						: "invocation_not_observed",
			}
		}
		if (retained.attempts.has(attemptId)) {
			return { kind: "duplicate_submission" }
		}
		if (retained.attemptSlots >= this.capacityAttempts) {
			this.bump("capacitySaturated")
			return { kind: "capacity_saturated", reason: "receipt_capacity_exhausted" }
		}
		retained.attempts.set(attemptId, {
			receiptId: null,
			revision: null,
			fingerprint: null,
			metrics: null,
			serviceDurationMs: UNKNOWN_METRIC,
			finality: "unknown",
			revisionSemantics: "unsupported",
			revisionOrdinal: UNKNOWN_METRIC,
			revisionOrderCertified: false,
			disputed: false,
		})
		retained.attemptSlots += 1
		this.bump("attemptsSubmitted")
		return { kind: "certified" }
	}

	private admitAttemptReceipt(retained: RetainedInvocation, receipt: UsageReceipt): ReceiptAdmission {
		const attemptId = receipt.providerAttemptId
		if (attemptId === null) {
			// An attempt-basis receipt without an authoritative attempt identity.
			this.bump("unsupportedSemantics")
			return { kind: "invalid_input", reason: "attempt_basis_without_attempt_identity" }
		}
		const existing = retained.attempts.get(attemptId)
		if (!existing) {
			// C6 (P0 R01) — a completion/receipt can NEVER invent a certified
			// submission: the physical attempt must have been certified at an
			// actual submission boundary. Truly uncertified identities stay
			// outside P and no known value is admitted from them.
			this.bump("attemptsCompletionUnsubmitted")
			return { kind: "unmatched", reason: "attempt_not_submitted" }
		}
		const fingerprint = attemptSourceFingerprint(receipt)
		if (existing.receiptId === null) {
			// The FIRST usage receipt for an already-certified submission attaches
			// the validated values to the submission entry (same population).
			retained.attempts.set(attemptId, {
				...existing,
				receiptId: receipt.receiptId,
				revision: receipt.receiptRevision,
				fingerprint,
				metrics: receipt.metrics,
				serviceDurationMs: receipt.serviceDurationMs,
				finality: receipt.finality,
				revisionSemantics: receipt.revisionSemantics,
				revisionOrdinal: detachMetric(receipt.revisionOrdinal),
				revisionOrderCertified: receipt.revisionOrderCertified === true,
				disputed: false,
			})
			this.bump("attemptsAdmitted")
			this.bump("appliedReceipts")
			return { kind: "applied", record: retained.record, receipt }
		}
		if (
			existing.receiptId !== receipt.receiptId ||
			existing.revision !== receipt.receiptRevision ||
			existing.fingerprint !== fingerprint
		) {
			if (existing.receiptId !== receipt.receiptId) {
				this.bump("receiptConflicts")
				this.bump("attemptsDisputed")
				this.markAttemptDisputed(retained, attemptId, existing)
				return { kind: "conflict", reason: "multiple_attempt_receipts" }
			}
			if (existing.revision === receipt.receiptRevision) {
				this.bump("receiptConflicts")
				this.bump("attemptsDisputed")
				this.markAttemptDisputed(retained, attemptId, existing)
				return { kind: "conflict", reason: "content_mismatch_same_revision" }
			}
			if (
				existing.revisionSemantics !== "cumulative_replacement" ||
				receipt.revisionSemantics !== "cumulative_replacement"
			) {
				this.bump("unsupportedSemantics")
				return { kind: "unsupported_semantics", reason: "revision_semantics_unsupported" }
			}
			if (!orderedUpdateAllowed(existing, receipt)) {
				this.bump("unsupportedSemantics")
				return { kind: "unsupported_semantics", reason: "revision_ordering_unsupported" }
			}
			retained.attempts.set(attemptId, {
				...existing,
				receiptId: receipt.receiptId,
				revision: receipt.receiptRevision,
				fingerprint,
				metrics: receipt.metrics,
				serviceDurationMs: receipt.serviceDurationMs,
				finality: receipt.finality,
				revisionSemantics: receipt.revisionSemantics,
				revisionOrdinal: detachMetric(receipt.revisionOrdinal),
				revisionOrderCertified: receipt.revisionOrderCertified === true,
				disputed: false,
			})
			this.bump("appliedReceipts")
			return { kind: "update_applied", record: retained.record, receipt }
		}
		this.bump("duplicateReceipts")
		return { kind: "duplicate" }
	}

	/** R01 — mark a retained attempt as disputed (value removed, submission kept). */
	private markAttemptDisputed(retained: RetainedInvocation, attemptId: string, existing: AttemptEntry): void {
		if (existing.disputed) return
		retained.attempts.set(attemptId, {
			...existing,
			disputed: true,
		})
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
			// R01 — the disputed quantity must NOT continue as certified exact
			// known usage: mark the invocation ambiguous (unknown) so the affected
			// metric is omitted from the certified known subtotal while the
			// originally observed value stays available for diagnostics.
			retained.ambiguousReason = retained.ambiguousReason ?? "content_mismatch_same_revision"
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
				revisionOrdinal: detachMetric(receipt.revisionOrdinal),
				revisionOrderCertified: receipt.revisionOrderCertified === true,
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
			// R03 — an ordered, terminal-safe replacement only. A certified newer
			// final receipt is NEVER silently replaced by an older/provisional one;
			// an unordered update cannot masquerade as authoritative.
			if (effective.finality === "final" && receipt.finality === "provisional") {
				// A provisional observation cannot supersede a certified final one.
				// The certified final value stays authoritative (NOT ambiguous).
				this.bump("unsupportedSemantics")
				return { kind: "unsupported_semantics", reason: "terminal_finality_superseded" }
			}
			if (!orderingCertified(effective, receipt)) {
				// UNORDERABLE: neither side carries a source-certified ordinal, so we
				// cannot know which quantity is authoritative — the invocation is
				// ambiguous and no exact total is claimed.
				retained.ambiguousReason = retained.ambiguousReason ?? "revision_ordering_unsupported"
				this.bump("unsupportedSemantics")
				return { kind: "unsupported_semantics", reason: "revision_ordering_unsupported" }
			}
			if (!orderedUpdateAllowed(effective, receipt)) {
				// Ordering IS certified and the incoming revision is OLDER / out of
				// order: refuse it, keep the certified newer value intact.
				this.bump("unsupportedSemantics")
				return { kind: "unsupported_semantics", reason: "revision_ordering_unsupported" }
			}
			retained.seen.set(seenKey, fingerprint)
			retained.effective = {
				receiptId: receipt.receiptId,
				receiptRevision: receipt.receiptRevision,
				metrics: receipt.metrics,
				serviceDurationMs: receipt.serviceDurationMs,
				finality: receipt.finality,
				revisionSemantics: semantics,
				revisionOrdinal: detachMetric(receipt.revisionOrdinal),
				revisionOrderCertified: receipt.revisionOrderCertified === true,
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
			revisionOrdinal: detachMetric(receipt.revisionOrdinal),
			revisionOrderCertified: receipt.revisionOrderCertified === true,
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
			// C6 (R01) — the eligible population is EVERY certified physical
			// submission retained for this invocation, including a submission with
			// no usage receipt yet (metrics: null → unknown) and a disputed one
			// (disputed: true → unknown, value removed from the known subtotal).
			const certifiedAttempts: DispatchAttemptView[] = []
			for (const [attemptId, attempt] of retained.attempts.entries()) {
				certifiedAttempts.push(
					Object.freeze({
						attemptId,
						metrics: attempt.metrics,
						serviceDurationMs: attempt.serviceDurationMs,
						finality: attempt.finality,
						disputed: attempt.disputed,
					}),
				)
			}
			invocations.push(
				Object.freeze({
					record: retained.record,
					effective: retained.effective ? Object.freeze({ ...retained.effective }) : null,
					ambiguousReason: retained.ambiguousReason,
					attemptCount: certifiedAttempts.length,
					attempts: Object.freeze(certifiedAttempts),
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

/**
 * ACT-CLINEMM-TDP-03-C5 — ONE certified physical attempt as projected.
 *
 * `attemptId` is the PHYSICAL attempt identity (internal; the export never
 * emits it — it is allowlisted to an opaque attempt reference or omitted). The
 * metric values are the certified, detached values admitted at the receipt
 * boundary; an unknown metric stays unknown (never zero).
 */
export interface DispatchAttemptView {
	readonly attemptId: string
	/** null while the attempt is a certified submission with no usage receipt (unknown). */
	readonly metrics: UsageReceiptMetrics | null
	readonly serviceDurationMs: KnownMetric
	readonly finality: ReceiptFinality
	/** true when the attempt's receipt content was disputed (value removed, still in P). */
	readonly disputed: boolean
}

/** One retained invocation view: frozen record + its effective logical contribution. */
export interface DispatchAttributionInvocationView {
	readonly record: DispatchAttributionRecord
	readonly effective: EffectiveLogicalContribution | null
	readonly ambiguousReason: ReceiptConflictReason | null
	readonly attemptCount: number
	/**
	 * ACT-CLINEMM-TDP-03-C5 (R01) — the CERTIFIED physical-attempt population
	 * retained for this logical invocation, with its validated metric values.
	 * Empty when no certified attempt survived retention.
	 */
	readonly attempts: readonly DispatchAttemptView[]
}

/**
 * ACT-CLINEMM-TDP-03-C6 — bounded ADAPTER-side observation loss, carried on the
 * projection so it survives to the emitted evidence and downgrades coverage.
 */
export interface DispatchAdapterLoss {
	readonly attemptObservationDrops: number
	readonly unsubmittedCompletions: number
	readonly ambiguousCompletions: number
}

export interface DispatchAttributionProjection {
	readonly scope: DispatchAttributionScope
	readonly invocations: readonly DispatchAttributionInvocationView[]
	readonly coverage: DispatchCoverageAccounting
	/** Present when the ADAPTER dropped/refused observations for this scope. */
	readonly adapterLoss?: DispatchAdapterLoss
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
			coverage.uncertainObservations > 0 ||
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

/** Why a metric row is UNKNOWN for an eligible CERTIFIED physical attempt. */
export type DispatchAttemptUnknownReason =
	| "attempt_usage_absent"
	| "attempt_disputed"
	| "attempt_metric_unknown"
	| "attempt_semantics_unknown"
	| "attempt_metric_overflow"

/** Bounded per-reason unknown breakdown for one attempt-basis metric. */
export interface AttemptUnknownReasonBreakdown {
	readonly attempt_usage_absent: number
	readonly attempt_disputed: number
	readonly attempt_metric_unknown: number
	readonly attempt_semantics_unknown: number
	readonly attempt_metric_overflow: number
}

/**
 * Field-specific normalization of a provider-reported token quantity, as the
 * actually-resolved runtime producer defines it. It is carried so a consumer can
 * NEVER add an inclusive cache subset onto an already-inclusive prompt total.
 */
export type AttemptMetricNormalization =
	| "complete_prompt_tokens_including_cache_read_subset"
	| "generated_output_tokens"
	| "cache_read_tokens_inclusive_subset_of_input"
	| "cache_write_tokens_provider_reported"

export const ATTEMPT_METRIC_NORMALIZATION: Readonly<Record<DispatchMetricName, AttemptMetricNormalization>> = Object.freeze({
	inputTokens: "complete_prompt_tokens_including_cache_read_subset",
	outputTokens: "generated_output_tokens",
	cacheReadTokens: "cache_read_tokens_inclusive_subset_of_input",
	cacheWriteTokens: "cache_write_tokens_provider_reported",
})

/**
 * ACT-CLINEMM-TDP-03-C5 (R01) — ONE attempt-basis metric conservation report.
 *
 * It is EXACTLY the logical-basis contract restricted to the physical-attempt
 * population, and the two bases NEVER mix:
 *
 *   eligibleUnique     = knownCount + unknownCount
 *   populationSubtotal = Σ known attempt values
 *                      == Σ per-owner known + ownerless known + unattributed known
 *
 * `logicalBasisIncluded` is always `false` — an attempt subtotal is never a
 * logical (or task) total.
 */
/**
 * ACT-CLINEMM-TDP-03-C5 — a per-OWNER bucket of the attempt population.
 *
 * The bucket preserves the ORIGINAL dispatch revision(s) observed at the
 * dispatch boundary (a summarized/omitted revision is counted separately and
 * never guessed). `ownerItemId` is INTERNAL and never exported raw.
 */
export interface AttemptOwnerBucket {
	readonly ownerItemId: string
	readonly knownCount: number
	readonly subtotal: CheckedSum
	/** Distinct sorted committed ledger revisions observed at dispatch (bounded). */
	readonly dispatchRevisions: readonly number[]
	/** Attempts in this bucket whose original dispatch revision was UNKNOWN. */
	readonly revisionUnknownCount: number
}

export interface AttemptSemanticsPartitionReport {
	readonly semantics: "provider_reported" | "estimated"
	readonly knownCount: number
	readonly populationSubtotal: CheckedSum
	readonly owned: readonly AttemptOwnerBucket[]
	readonly ownerlessKnown: CheckedSum
	readonly unattributedKnown: CheckedSum
}

export interface AttemptMetricConservationReport {
	readonly metric: DispatchMetricName
	readonly basis: "attempt"
	readonly unit: "tokens"
	readonly normalization: AttemptMetricNormalization
	readonly eligibleUnique: number
	readonly knownCount: number
	readonly unknownCount: number
	/** Independently computed SUM over every KNOWN attempt value for this metric. */
	readonly knownSubtotal: CheckedSum
	readonly partitions: readonly AttemptSemanticsPartitionReport[]
	readonly coverage: DispatchCoverageClass
	readonly replayDetection: "exact" | "degraded"
	readonly unknownReason: DispatchAttemptUnknownReason | null
	/** Bounded per-reason unknown breakdown (sums to unknownCount). */
	readonly unknownReasons: AttemptUnknownReasonBreakdown
	readonly omitted: DispatchCoverageAccounting
	readonly costProvenance: "unavailable"
	readonly logicalBasisIncluded: false
}

/** Timing subtotal over certified attempts — a SUM of per-attempt service intervals. */
export interface AttemptServiceDurationReport {
	readonly clockDomain: "monotonic_process_clock"
	readonly aggregation: "sum_of_attempt_service_intervals"
	readonly overlapMeasured: false
	readonly impliesLogicalWallTime: false
	readonly knownCount: number
	readonly unknownCount: number
	readonly subtotal: CheckedSum
}

/**
 * ACT-CLINEMM-TDP-03-C5 — the CONSERVED attempt-basis accounting over the
 * certified unique retained eligible attempts of the projection.
 *
 * One population, one basis, no logical mixing. Disputed attempts are retained
 * for diagnostics but are NOT certified and are excluded here; an attempt whose
 * receipt declared a metric unknown stays in the population with that metric
 * UNKNOWN (never zero).
 */
export interface AttemptEconomicsReport {
	readonly usageBasis: "physical_attempt"
	readonly eligibleAttempts: number
	readonly metrics: readonly AttemptMetricConservationReport[]
	readonly serviceDuration: AttemptServiceDurationReport
	readonly coverage: DispatchCoverageClass
	readonly replayDetection: "exact" | "degraded"
	readonly omitted: DispatchCoverageAccounting
	readonly costProvenance: "unavailable"
	readonly logicalBasisIncluded: false
	readonly logicalAggregate: "unavailable"
	/** Present when the adapter dropped/refused observations for this scope. */
	readonly adapterLoss?: DispatchAdapterLoss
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

/**
 * ACT-CLINEMM-TDP-03-C5 — compute the attempt-basis conservation report.
 *
 * PURE: it reads only the detached projection. Every metric is summed
 * INDEPENDENTLY over the SAME eligible population, and every per-owner bucket
 * sum is computed independently from the global sum so the two can be compared
 * for conservation.
 */
export function summarizeAttemptAttribution(projection: DispatchAttributionProjection): AttemptEconomicsReport {
	const coverage = projection.coverage
	const replayDetection: "exact" | "degraded" = coverage.identityCoverage === "degraded" ? "degraded" : "exact"
	interface Row {
		readonly ownerClass: DispatchOwnerClassification
		readonly ownerItemId: string | null
		readonly revision: number | null
		readonly metrics: UsageReceiptMetrics | null
		readonly serviceDurationMs: KnownMetric
		readonly disputed: boolean
	}
	const rows: Row[] = []
	for (const view of projection.invocations) {
		const record = view.record
		for (const attempt of view.attempts) {
			rows.push({
				ownerClass: record.ownerClassification,
				ownerItemId: record.ownerClassification === "owned" ? record.ownerItemId : null,
				revision:
					record.revisionKnown && typeof record.committedLedgerRevision === "number"
						? record.committedLedgerRevision
						: null,
				metrics: attempt.metrics,
				serviceDurationMs: attempt.serviceDurationMs,
				disputed: attempt.disputed,
			})
		}
	}
	// C6 — adapter loss is an INDEPENDENT coverage namespace that downgrades the
	// emitted coverage even when the retained core population looks complete.
	const adapterLoss = projection.adapterLoss
	const adapterLossy =
		adapterLoss !== undefined &&
		(adapterLoss.attemptObservationDrops > 0 ||
			adapterLoss.unsubmittedCompletions > 0 ||
			adapterLoss.ambiguousCompletions > 0)
	const metrics: AttemptMetricConservationReport[] = []
	for (const metric of METRIC_NAMES) {
		const partitions = new Map<
			"provider_reported" | "estimated",
			{
				knownCount: number
				values: number[]
				byOwner: Map<string, { values: number[]; revisions: Set<number>; unknownRevisions: number }>
				ownerless: number[]
				unattributed: number[]
			}
		>()
		let knownCount = 0
		let unknownCount = 0
		const allValues: number[] = []
		let unknownReason: DispatchAttemptUnknownReason | null = null
		const unknownReasons: {
			attempt_usage_absent: number
			attempt_disputed: number
			attempt_metric_unknown: number
			attempt_semantics_unknown: number
			attempt_metric_overflow: number
		} = {
			attempt_usage_absent: 0,
			attempt_disputed: 0,
			attempt_metric_unknown: 0,
			attempt_semantics_unknown: 0,
			attempt_metric_overflow: 0,
		}
		const noteUnknown = (reason: DispatchAttemptUnknownReason) => {
			unknownCount += 1
			unknownReasons[reason] += 1
			unknownReason = unknownReason ?? reason
		}
		for (const row of rows) {
			if (row.disputed) {
				noteUnknown("attempt_disputed")
				continue
			}
			if (row.metrics === null) {
				// A certified submission with no usage receipt yet (submitted/pending
				// or completed without usage) is in P and UNKNOWN, never zero.
				noteUnknown("attempt_usage_absent")
				continue
			}
			const semantics = row.metrics.semantics
			if (semantics === "unknown") {
				noteUnknown("attempt_semantics_unknown")
				continue
			}
			const value = row.metrics[metric]
			if (value.known !== true || typeof value.value !== "number") {
				noteUnknown("attempt_metric_unknown")
				continue
			}
			knownCount += 1
			allValues.push(value.value)
			const bucket = partitions.get(semantics) ?? {
				knownCount: 0,
				values: [],
				byOwner: new Map<string, { values: number[]; revisions: Set<number>; unknownRevisions: number }>(),
				ownerless: [],
				unattributed: [],
			}
			bucket.knownCount += 1
			bucket.values.push(value.value)
			if (row.ownerClass === "owned" && row.ownerItemId !== null) {
				const entry = bucket.byOwner.get(row.ownerItemId) ?? {
					values: [],
					revisions: new Set<number>(),
					unknownRevisions: 0,
				}
				entry.values.push(value.value)
				if (row.revision !== null) entry.revisions.add(row.revision)
				else entry.unknownRevisions += 1
				bucket.byOwner.set(row.ownerItemId, entry)
			} else if (row.ownerClass === "ownerless") {
				bucket.ownerless.push(value.value)
			} else {
				bucket.unattributed.push(value.value)
			}
			partitions.set(semantics, bucket)
		}
		const partitionReports: AttemptSemanticsPartitionReport[] = []
		for (const semantics of ["provider_reported", "estimated"] as const) {
			const bucket = partitions.get(semantics)
			if (!bucket) continue
			const owned: AttemptOwnerBucket[] = [...bucket.byOwner.entries()]
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([ownerItemId, entry]) => ({
					ownerItemId,
					knownCount: entry.values.length,
					subtotal: checkedSum(entry.values),
					dispatchRevisions: Object.freeze([...entry.revisions].sort((a, b) => a - b)),
					revisionUnknownCount: entry.unknownRevisions,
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
		const incomplete =
			unknownCount > 0 ||
			adapterLossy ||
			coverage.recordsEvicted > 0 ||
			coverage.tombstonesDropped > 0 ||
			coverage.uncertainObservations > 0 ||
			coverage.capacitySaturated > 0 ||
			coverage.unmatchedReceipts > 0 ||
			coverage.receiptConflicts > 0 ||
			coverage.unsupportedSemantics > 0 ||
			coverage.attemptsDisputed > 0 ||
			replayDetection === "degraded"
		metrics.push(
			Object.freeze({
				metric,
				basis: "attempt" as const,
				unit: "tokens" as const,
				normalization: ATTEMPT_METRIC_NORMALIZATION[metric],
				eligibleUnique: knownCount + unknownCount,
				knownCount,
				unknownCount,
				knownSubtotal: checkedSum(allValues),
				partitions: Object.freeze(partitionReports),
				coverage:
					rows.length === 0
						? ("unavailable" as const)
						: incomplete
							? ("partial" as const)
							: ("complete_relative_to_retained" as const),
				replayDetection,
				unknownReason,
				unknownReasons: Object.freeze({ ...unknownReasons }),
				omitted: coverage,
				costProvenance: "unavailable" as const,
				logicalBasisIncluded: false as const,
			}),
		)
	}
	const knownDurations: number[] = []
	let unknownDurations = 0
	for (const row of rows) {
		if (
			!row.disputed &&
			row.metrics !== null &&
			row.serviceDurationMs.known === true &&
			typeof row.serviceDurationMs.value === "number"
		) {
			knownDurations.push(row.serviceDurationMs.value)
		} else {
			unknownDurations += 1
		}
	}
	const serviceDuration: AttemptServiceDurationReport = Object.freeze({
		clockDomain: "monotonic_process_clock" as const,
		aggregation: "sum_of_attempt_service_intervals" as const,
		overlapMeasured: false as const,
		impliesLogicalWallTime: false as const,
		knownCount: knownDurations.length,
		unknownCount: unknownDurations,
		subtotal: checkedSum(knownDurations),
	})
	const anyIncomplete =
		metrics.some((report) => report.coverage === "partial") || metrics.some((report) => report.coverage === "unavailable")
	return Object.freeze({
		usageBasis: "physical_attempt" as const,
		eligibleAttempts: rows.length,
		metrics: Object.freeze(metrics),
		serviceDuration,
		coverage:
			rows.length === 0
				? ("unavailable" as const)
				: anyIncomplete
					? ("partial" as const)
					: ("complete_relative_to_retained" as const),
		replayDetection,
		omitted: coverage,
		costProvenance: "unavailable" as const,
		logicalBasisIncluded: false as const,
		logicalAggregate: "unavailable" as const,
		...(adapterLoss !== undefined
			? {
					adapterLoss: Object.freeze({
						attemptObservationDrops: adapterLoss.attemptObservationDrops,
						unsubmittedCompletions: adapterLoss.unsubmittedCompletions,
						ambiguousCompletions: adapterLoss.ambiguousCompletions,
					}),
				}
			: {}),
	})
}

export const DISPATCH_ATTRIBUTION_EXPORT_SCHEMA_VERSION = 2

/**
 * ACT-CLINEMM-TDP-03-C5 — version of the `attemptEconomics` subrecord.
 * v1 adds the certified physical-attempt numeric accounting on top of the
 * (unchanged) logical-basis report.
 *
 * ACT-CLINEMM-TDP-03-C7 (S1) — VERSION 2 IS THE SUBMISSION-BASED POPULATION.
 *
 * v1 and v2 carry the SAME field names with INCOMPATIBLE meanings, so the
 * version number is the ONLY discriminator:
 *
 *   - v1 (C5): `eligibleAttempts` is the RECEIPT-covered population — an
 *     attempt enters it only when a usage report exists. A submitted attempt
 *     whose provider reported no usage is NOT counted, so the denominator is
 *     weaker and the coverage label reads as if the population were complete.
 *   - v2 (C6/C7): `eligibleAttempts` is the CERTIFIED PHYSICAL SUBMISSION
 *     population — every certified submission is in the denominator, and a
 *     submission with no usage report is UNKNOWN (never absent, never zero).
 *
 * A v1 record is therefore LEGACY and is NOT comparable with a v2 record as a
 * submitted-attempt denominator (see `interpretAttemptEconomicsSchemaVersion`).
 * C6 archives may ALSO contain submission-semantics records under the old
 * number, so the shape is never used to guess the meaning: unless a v1 record
 * is independently source-bound it stays legacy/unqualified.
 */
export const ATTEMPT_ECONOMICS_SCHEMA_VERSION = 2

/** ACT-CLINEMM-TDP-03-C7 — the legacy receipt-covered-population version. */
export const ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION = 1

/** ACT-CLINEMM-TDP-03-C7 — the closed population basis marker of v2. */
export const ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS = "certified_physical_submission_population"

/**
 * ACT-CLINEMM-TDP-03-C7 (S1) — how a reader must interpret an
 * `attemptEconomics` record's declared schema version.
 *
 * A record that does not declare a version this build recognizes is NOT
 * normalized, never guessed from its shape, and never treated as a qualified
 * denominator for a cross-run comparison.
 */
export interface AttemptEconomicsSchemaInterpretation {
	/** The declared version, or `null` when the record declares none. */
	readonly declaredVersion: number | null
	/** Whether this build recognizes the declared version. */
	readonly recognized: boolean
	/** `certified_submissions` only for a recognized v2 record. */
	readonly populationSemantics: "certified_submissions" | "legacy_receipt_population" | "unknown"
	/** True ONLY for a recognized v2 record. */
	readonly comparableAsSubmittedAttemptDenominator: boolean
	/** Bounded explanation when the record is not a qualified denominator. */
	readonly reason?: string
}

/**
 * ACT-CLINEMM-TDP-03-C7 (S1) — interpret the `schemaVersion` of an
 * `attemptEconomics` record.
 *
 * VERSION-AWARE, NOT SHAPE-AWARE. The extra fields a record happens to carry
 * never promote it: only the declared version can, and a legacy v1 record —
 * which may mean either the C5 receipt-covered population or an unversioned C6
 * submission-population archive — is reported as legacy/unqualified for
 * denominator comparison while remaining fully READABLE.
 */
export function interpretAttemptEconomicsSchemaVersion(record: unknown): AttemptEconomicsSchemaInterpretation {
	const declared =
		record !== null && typeof record === "object" && typeof (record as { schemaVersion?: unknown }).schemaVersion === "number"
			? ((record as { schemaVersion: number }).schemaVersion as number)
			: null
	if (declared === ATTEMPT_ECONOMICS_SCHEMA_VERSION) {
		return {
			declaredVersion: declared,
			recognized: true,
			populationSemantics: "certified_submissions",
			comparableAsSubmittedAttemptDenominator: true,
		}
	}
	if (declared === ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION) {
		return {
			declaredVersion: declared,
			recognized: true,
			populationSemantics: "legacy_receipt_population",
			comparableAsSubmittedAttemptDenominator: false,
			reason: "attemptEconomics schema v1 is a legacy record: its eligibleAttempts population semantics are ambiguous between the C5 receipt-covered population and an unversioned submission-population archive, so it is not a qualified submitted-attempt denominator",
		}
	}
	return {
		declaredVersion: declared,
		recognized: false,
		populationSemantics: "unknown",
		comparableAsSubmittedAttemptDenominator: false,
		reason:
			declared === null
				? "the record declares no attemptEconomics schemaVersion, so its population semantics are unknown"
				: `attemptEconomics schema version ${declared} is not recognized by this build, so its population semantics are unknown`,
	}
}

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
		attemptsAdmitted: coverage.attemptsAdmitted,
		attemptsSubmitted: coverage.attemptsSubmitted,
		attemptsCompletionUnsubmitted: coverage.attemptsCompletionUnsubmitted,
		attemptsEvicted: coverage.attemptsEvicted,
		attemptsDisputed: coverage.attemptsDisputed,
		uncertainObservations: coverage.uncertainObservations,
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
	const attemptEconomics = summarizeAttemptAttribution(projection)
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
		...(projection.adapterLoss !== undefined
			? {
					adapterLoss: {
						attemptObservationDrops: projection.adapterLoss.attemptObservationDrops,
						unsubmittedCompletions: projection.adapterLoss.unsubmittedCompletions,
						ambiguousCompletions: projection.adapterLoss.ambiguousCompletions,
					},
				}
			: {}),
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
		// ACT-CLINEMM-TDP-03-C5 (R01) — the ATTEMPT-basis accounting, carried as
		// its own structurally allowlisted object. It is versioned
		// (`attemptEconomicsSchemaVersion`) and carries NO raw identity: the
		// physical attempt id is never emitted, only opaque owner references and
		// per-metric subtotals/counts/coverage.
		attemptEconomics: {
			schemaVersion: ATTEMPT_ECONOMICS_SCHEMA_VERSION,
			usageBasis: attemptEconomics.usageBasis,
			eligibleAttempts: attemptEconomics.eligibleAttempts,
			coverage: attemptEconomics.coverage,
			replayDetection: attemptEconomics.replayDetection,
			costProvenance: attemptEconomics.costProvenance,
			logicalBasisIncluded: attemptEconomics.logicalBasisIncluded,
			logicalAggregate: attemptEconomics.logicalAggregate,
			serviceDuration: {
				clockDomain: attemptEconomics.serviceDuration.clockDomain,
				aggregation: attemptEconomics.serviceDuration.aggregation,
				overlapMeasured: attemptEconomics.serviceDuration.overlapMeasured,
				impliesLogicalWallTime: attemptEconomics.serviceDuration.impliesLogicalWallTime,
				knownCount: attemptEconomics.serviceDuration.knownCount,
				unknownCount: attemptEconomics.serviceDuration.unknownCount,
				subtotal: attemptEconomics.serviceDuration.subtotal.value,
				exact: attemptEconomics.serviceDuration.subtotal.exact,
			},
			metrics: attemptEconomics.metrics.map((report) => ({
				metric: report.metric,
				basis: report.basis,
				unit: report.unit,
				normalization: report.normalization,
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
		},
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

/** Provenance of the attempt-economics capture boundary. */
export interface AttemptEconomicsCaptureContext {
	readonly origin: "live" | "retained" | "unavailable"
	/** The committed ledger revision at the capture cut (NOT the dispatch revision). */
	readonly capturedLedgerRevision: number | null
	readonly capturedAt: string
}

/** Structural, allowlisted per-metric attempt row for the incident record. */
export interface AttemptEconomicsMetricEvidence {
	readonly metric: DispatchMetricName
	readonly basis: "attempt"
	readonly unit: "tokens"
	readonly normalization: AttemptMetricNormalization
	readonly eligibleUnique: number
	readonly knownCount: number
	readonly unknownCount: number
	readonly knownSubtotal: number | null
	readonly exact: boolean
	readonly coverage: DispatchCoverageClass
	readonly replayDetection: "exact" | "degraded"
	readonly unknownReason: DispatchAttemptUnknownReason | null
	readonly unknownReasons?: AttemptUnknownReasonBreakdown
	readonly costProvenance: "unavailable"
	readonly partitions: readonly {
		readonly semantics: "provider_reported" | "estimated"
		readonly knownCount: number
		readonly populationSubtotal: number | null
		readonly exact: boolean
		readonly ownerlessKnown: number | null
		readonly unattributedKnown: number | null
		readonly owned: readonly {
			readonly ownerRef: string | null
			readonly knownCount: number
			readonly subtotal: number | null
			readonly exact: boolean
			readonly dispatchRevisions: readonly number[]
			readonly revisionUnknownCount: number
		}[]
	}[]
}

/** The versioned attempt-economics subrecord carried in the incident record. */
export interface AttemptEconomicsEvidence {
	readonly schemaVersion: number
	readonly attributionBasis: "original_logical_dispatch_owner"
	readonly usageBasis: "physical_attempt"
	/**
	 * ACT-CLINEMM-TDP-03-C7 (S1) — the CLOSED population basis marker of the
	 * v2 submission-based denominator. A v1 record carries none; a reader uses
	 * the declared `schemaVersion` (not this marker) as the discriminator.
	 */
	readonly populationBasis?: typeof ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS
	readonly capture: {
		readonly origin: "live" | "retained" | "unavailable"
		readonly capturedLedgerRevision: number | null
		readonly capturedAt: string
		readonly observationEpoch: number
		readonly scopeRef: string
	}
	readonly eligibleAttempts: number
	readonly coverage: DispatchCoverageClass
	readonly replayDetection: "exact" | "degraded"
	readonly costProvenance: "unavailable"
	readonly logicalBasisIncluded: false
	readonly logicalAggregate: "unavailable"
	readonly emitted: { readonly metrics: number }
	readonly omitted: { readonly metrics: number }
	/** Present when the adapter dropped/refused observations for this scope. */
	readonly adapterLoss?: DispatchAdapterLoss
	readonly serviceDuration: {
		readonly clockDomain: "monotonic_process_clock"
		readonly aggregation: "sum_of_attempt_service_intervals"
		readonly overlapMeasured: false
		readonly impliesLogicalWallTime: false
		readonly knownCount: number
		readonly unknownCount: number
		readonly subtotal: number | null
		readonly exact: boolean
	}
	readonly metrics: readonly AttemptEconomicsMetricEvidence[]
}

export type AttemptEconomicsExportResult =
	| { readonly kind: "evidence"; readonly record: AttemptEconomicsEvidence; readonly bytes: number }
	| {
			readonly kind: "unavailable"
			readonly reason: "invalid_budget" | "export_budget_exceeds_minimum_envelope"
			readonly bytes: number
	  }

function buildAttemptEconomicsEvidence(
	projection: DispatchAttributionProjection,
	capture: AttemptEconomicsCaptureContext,
	ownerLabels: Map<string, string>,
	metricLimit: number,
): AttemptEconomicsEvidence {
	const report = summarizeAttemptAttribution(projection)
	const metrics: AttemptEconomicsMetricEvidence[] = report.metrics.slice(0, metricLimit).map((row) => ({
		metric: row.metric,
		basis: row.basis,
		unit: row.unit,
		normalization: row.normalization,
		eligibleUnique: row.eligibleUnique,
		knownCount: row.knownCount,
		unknownCount: row.unknownCount,
		knownSubtotal: row.knownSubtotal.value,
		exact: row.knownSubtotal.exact,
		coverage: row.coverage,
		replayDetection: row.replayDetection,
		unknownReason: row.unknownReason,
		unknownReasons: row.unknownReasons,
		costProvenance: row.costProvenance,
		partitions: row.partitions.map((partition) => ({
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
				dispatchRevisions: bucket.dispatchRevisions,
				revisionUnknownCount: bucket.revisionUnknownCount,
			})),
		})),
	}))
	return {
		schemaVersion: ATTEMPT_ECONOMICS_SCHEMA_VERSION,
		attributionBasis: "original_logical_dispatch_owner",
		usageBasis: "physical_attempt",
		populationBasis: ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
		capture: {
			origin: capture.origin,
			capturedLedgerRevision: capture.capturedLedgerRevision,
			capturedAt: capture.capturedAt,
			observationEpoch: projection.scope.observationEpoch,
			scopeRef: "scope-1",
		},
		eligibleAttempts: report.eligibleAttempts,
		coverage:
			report.coverage === "unavailable"
				? ("unavailable" as const)
				: report.coverage === "partial" || metrics.length < report.metrics.length
					? ("partial" as const)
					: ("complete_relative_to_retained" as const),
		replayDetection: report.replayDetection,
		costProvenance: report.costProvenance,
		logicalBasisIncluded: report.logicalBasisIncluded,
		logicalAggregate: report.logicalAggregate,
		emitted: { metrics: metrics.length },
		omitted: { metrics: report.metrics.length - metrics.length },
		...(report.adapterLoss !== undefined ? { adapterLoss: report.adapterLoss } : {}),
		serviceDuration: {
			clockDomain: report.serviceDuration.clockDomain,
			aggregation: report.serviceDuration.aggregation,
			overlapMeasured: report.serviceDuration.overlapMeasured,
			impliesLogicalWallTime: report.serviceDuration.impliesLogicalWallTime,
			knownCount: report.serviceDuration.knownCount,
			unknownCount: report.serviceDuration.unknownCount,
			subtotal: report.serviceDuration.subtotal.value,
			exact: report.serviceDuration.subtotal.exact,
		},
		metrics,
	}
}

/**
 * ACT-CLINEMM-TDP-03-C5 — serialize the attempt-economics subrecord under an
 * EXACT whole-subrecord UTF-8 byte budget.
 *
 * The budget covers the ENTIRE serialized subrecord (envelope, counts,
 * omissions, scope, reasons, optional fields). Degradation is deterministic:
 * metric rows are dropped from the END and the omission is DISCLOSED, so a
 * known amount is never silently discarded under a complete label. A budget
 * below the minimum envelope yields a typed outer UNAVAILABLE result with a
 * bounded reason — never an over-budget subrecord.
 */
export function exportAttemptEconomicsEvidence(
	projection: DispatchAttributionProjection,
	capture: AttemptEconomicsCaptureContext,
	maxBytes: number,
): AttemptEconomicsExportResult {
	if (
		typeof maxBytes !== "number" ||
		!Number.isFinite(maxBytes) ||
		maxBytes <= 0 ||
		!Number.isSafeInteger(Math.trunc(maxBytes))
	) {
		return { kind: "unavailable", reason: "invalid_budget", bytes: 0 }
	}
	const budget = Math.trunc(maxBytes)
	const ownerLabels = opaqueOwnerLabels(projection.invocations)
	const totalMetrics = summarizeAttemptAttribution(projection).metrics.length
	const minimum = buildAttemptEconomicsEvidence(projection, capture, ownerLabels, 0)
	const minimumBytes = exactUtf8ByteLength(minimum)
	if (minimumBytes > budget) {
		return { kind: "unavailable", reason: "export_budget_exceeds_minimum_envelope", bytes: minimumBytes }
	}
	let metricLimit = totalMetrics
	let record = buildAttemptEconomicsEvidence(projection, capture, ownerLabels, metricLimit)
	let bytes = exactUtf8ByteLength(record)
	while (bytes > budget && metricLimit > 0) {
		metricLimit -= 1
		record = buildAttemptEconomicsEvidence(projection, capture, ownerLabels, metricLimit)
		bytes = exactUtf8ByteLength(record)
	}
	if (bytes > budget) {
		return { kind: "unavailable", reason: "export_budget_exceeds_minimum_envelope", bytes }
	}
	return { kind: "evidence", record, bytes }
}
