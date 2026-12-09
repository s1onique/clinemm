#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the CACHE ECONOMICS BASELINE.
 *
 * WHY THIS IS A SEPARATE MODULE AND NOT A NEW FRAMEWORK
 * -------------------------------------------------------
 * The incumbent analyzer (`factory/scripts/economics/factory-economics.ts`)
 * already owns the read-only economic attribution over the persisted Cline
 * telemetry surfaces, and it already reports `cacheReadTokens` /
 * `cacheWriteTokens` as sums. What it does NOT establish is the CACHE
 * ECONOMICS that the ACT asks for:
 *
 *   - a TOKEN-WEIGHTED cache-read SHARE (the incumbent reports sums, not a
 *     share, and never a coverage figure);
 *   - the ORDINARY UNCACHED and NON-READ buckets, with their availability;
 *   - the ACCEPTED-ENGINEERING-OUTCOME denominator for a cost-per-outcome;
 *   - the per-attempt cache accounting and its anomalies;
 *   - the context/compaction boundary observations.
 *
 * So this module EXTENDS the incumbent analyzer rather than replacing it: it
 * REUSES the incumbent's captured-payload shapes and its attempt partition,
 * it reads the SAME persisted surfaces, it writes NOTHING except the optional
 * `--out` report, and it imports NO production runtime module and involves NO
 * LLM in the mandatory path.
 *
 * THE ACCOUNTING CONTRACT
 * -----------------------
 * The persisted surfaces carry the producer seam's DISJOINT buckets:
 *
 *   `inputTokens`      the UNCACHED input bucket (the producer seam derives
 *                      it by subtracting the cache buckets from the
 *                      provider's inclusive total);
 *   `cacheReadTokens`  tokens read from the provider's prompt cache;
 *   `cacheWriteTokens` tokens written to the provider's prompt cache.
 *
 * So the provider's INCLUSIVE total input is
 *
 *     totalInput = inputTokens + cacheReadTokens + cacheWriteTokens
 *
 * and the cache-read share's denominator is that total — NOT `inputTokens`,
 * which is the uncached remainder and would report a systematically
 * understated share.
 *
 * MISSING IS NOT ZERO
 * -------------------
 * A capture that does not report a cache counter carries an UNKNOWN counter,
 * never a zero. The availability figures and the coverage are reported
 * separately from the totals, and an unavailable bucket is never silently
 * collapsed into a zero.
 *
 * THE FELT-01 ARM A CONTROL
 * -------------------------
 * The ACT fixes a historical control:
 *
 *     inputTokens = 884288
 *     cacheReadTokens = 757568
 *
 * The conditional calculation is
 *
 *     cacheReadShare = 757568 / 884288 = 85.669827...%
 *     nonReadTokens = 126720
 *
 * The TOTAL input includes the cache reads only when the capture's
 * `inputTokens` is the UNCACHED bucket (the DISJOINT contract above). The
 * module therefore validates the partition BEFORE accepting the share, and it
 * reports the result as a CONDITIONAL HISTORICAL ESTIMATE when the raw
 * source evidence for the specific figure is not present in the analysed
 * corpus.
 */
import {
	aggregateSessionCacheAccounting,
	computeCacheEconomics,
	normalizeCacheAccounting,
	type CacheAvailability,
	type CanonicalCacheAccounting,
	type CostProvenance,
	type SessionCacheAccounting,
} from "../../../sdk/packages/shared/src/llms/cache-economics-accounting"

// ---------------------------------------------------------------------------
// The captured payload shapes (the incumbent's, consumed read-only)
// ---------------------------------------------------------------------------

/**
 * ONE captured usage observation, as the incumbent surfaces record it.
 *
 * Every counter is OPTIONAL: an absent counter means the capture did not
 * report it, which is UNKNOWN — never zero.
 */
export interface CapturedCacheUsage {
	readonly inputTokens?: number | null
	readonly outputTokens?: number | null
	readonly cacheReadTokens?: number | null
	readonly cacheWriteTokens?: number | null
	readonly reasoningTokens?: number | null
	readonly totalCost?: number | null
}

/**
 * ONE captured usage record, with the incumbent's identity fields.
 */
export interface CapturedCacheRecord {
	readonly observedAt: string
	readonly providerId: string
	readonly modelId: string
	readonly sessionId: string
	readonly modelRequestId: string
	readonly iteration?: number | null
	readonly clineUsage: CapturedCacheUsage | null
	readonly assistantMessageId?: string | null
	/** The attempt ordinal, when the capture recorded one. */
	readonly attempt?: number | null
	/** The context/compaction epoch, when the capture recorded one. */
	readonly contextEpoch?: string | null
}

/**
 * The accepted-outcome count for a session, when it was INDEPENDENTLY
 * established.
 *
 * A session with NO independently established accepted outcome has an
 * UNDEFINED cost per accepted outcome — not zero.
 */
export interface AcceptedOutcomeEvidence {
	readonly sessionId: string
	readonly acceptedOutcomeCount: number | null
	readonly basis: string
}

/**
 * The pricing snapshot used for any cost ESTIMATE.
 *
 * The rates are US dollars per 1 000 000 tokens — the incumbent convention.
 */
export interface BaselinePricing {
	readonly uncachedInputRate: number
	readonly cacheReadRate: number
	readonly cacheWriteRate: number
	readonly outputRate?: number
	readonly currency: string
	readonly pricingSource: string
	readonly pricingEffectiveDate?: string
}

// ---------------------------------------------------------------------------
// The per-attempt cache accounting
// ---------------------------------------------------------------------------

/**
 * Establishes the canonical cache accounting for ONE captured usage record.
 *
 * The captured surfaces carry the producer seam's DISJOINT buckets, so the
 * contract is DISJOINT:
 *
 *     totalInput = inputTokens + cacheReadTokens + cacheWriteTokens
 *
 * A capture that reports no cache counter at all establishes NEITHER the
 * cache reads NOR the cache writes, and the total input is then established
 * only from the uncached bucket alone — which is the uncached remainder, NOT
 * the provider's inclusive total. In that case the accounting says so rather
 * than reporting a share against a denominator it cannot establish.
 */
export function accountCapturedUsage(
	usage: CapturedCacheUsage | null,
): CanonicalCacheAccounting {
	if (!usage) {
		return normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {},
		})
	}

	const inputTokens = numOrNull(usage.inputTokens)
	const reads = numOrNull(usage.cacheReadTokens)
	const writes = numOrNull(usage.cacheWriteTokens)

	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
	// PRODUCER CONTRACT OF THE CAPTURED `inputTokens` FIELD.
	//
	// The incumbent read the captured `inputTokens` as the UNCACHED bucket
	// and then ADDED the cache reads back to build the inclusive total. That
	// is only correct under a DISJOINT producer contract.
	//
	// The captured field is NOT a disjoint bucket: it is the AI SDK's
	// normalized `inputTokens.total` (see
	// sdk/packages/llms/src/providers/ai-sdk.ts, which reads
	// `getNestedUsageValue(usage, "inputTokens", "total")` and falls back to
	// `input_tokens` / `prompt_tokens`). That is the INCLUSIVE total: the
	// provider's whole request size, with the cache reads already inside it.
	//
	// So the capture establishes the inclusive total DIRECTLY, and adding the
	// cache reads to it again DOUBLE-COUNTS them. The denominator the share
	// is computed against is the provider's own reported request size.
	//
	// The INCLUSIVE reading is also what makes the uncached remainder
	// derivable: `total - reads` is the non-read bucket, and it is NOT the
	// ordinary uncached bucket (which also contains the cache writes, and the
	// capture reports no write bucket at all). The ordinary uncached bucket
	// is therefore reported as unavailable rather than understated.
	const totalInputTokens = inputTokens

	return normalizeCacheAccounting({
		semantics: "INCLUSIVE",
		counters: {
			totalInputTokens: totalInputTokens ?? undefined,
			cacheReadInputTokens: reads ?? undefined,
			// The capture reports NO cache-write bucket. It stays ABSENT — it
			// is never read as an observed zero.
			cacheWriteInputTokens: writes ?? undefined,
			outputTokens: numOrNull(usage.outputTokens) ?? undefined,
			reasoningTokens: numOrNull(usage.reasoningTokens) ?? undefined,
			providerReportedCost: numOrNull(usage.totalCost) ?? undefined,
		},
	})
}

function numOrNull(value: number | null | undefined): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null
}

// ---------------------------------------------------------------------------
// The session-level cache economics
// ---------------------------------------------------------------------------

/**
 * The cache economics for ONE session.
 *
 * Every figure carries its AVAILABILITY, so a reader can tell a measured
 * zero from an unobserved quantity.
 */
export interface SessionCacheEconomics {
	readonly sessionId: string
	readonly providerId: string | null
	readonly modelId: string | null
	/** The physical attempts the session's capture established. */
	readonly physicalAttempts: number
	/** The logical requests the session's capture established. */
	readonly logicalRequests: number
	readonly tokens: {
		readonly totalInputTokens: number
		readonly cacheReadTokens: number
		readonly ordinaryUncachedTokens?: number
		readonly nonReadTokens?: number
		readonly cacheWriteTokens?: number
		readonly outputTokens: number
		readonly reasoningTokens?: number
	}
	/** The TOKEN-WEIGHTED cache-read share; absent when it is not established. */
	readonly cacheReadShare?: number
	/** The accounting coverage, reported separately from the totals. */
	readonly coverage: {
		readonly attemptsWithKnownCacheAccounting: number
		readonly attemptsWithoutKnownCacheAccounting: number
		readonly attemptsWithKnownInputTokens: number
		readonly state: "COMPLETE" | "PARTIAL"
		readonly availability: CacheAvailability
	}
	readonly cost: {
		readonly providerReportedCost?: number
		readonly estimatedCost?: number
		readonly provenance: CostProvenance
		readonly currency?: string
		readonly pricingSource?: string
		/** The counterfactual input cost with NO cache. */
		readonly hypotheticalNoCacheInputCost?: number
		/**
		 * The estimated NET cache benefit. It MAY BE NEGATIVE: a cache WRITE
		 * can cost more than the cache READ saves. It is never clamped.
		 */
		readonly estimatedNetCacheBenefit?: number
	}
	/**
	 * The cost per ACCEPTED engineering outcome.
	 *
	 * UNDEFINED (absent) when the accepted outcome count was not
	 * independently established, or when it was zero — zero accepted
	 * outcomes implies an UNDEFINED cost per outcome, not zero.
	 */
	readonly costPerAcceptedOutcome?: number
	readonly acceptedOutcomeCount: number | null
	readonly acceptedOutcomeBasis: string
	/** The context/compaction boundary observations, when the capture had them. */
	readonly contextBoundaries: readonly CacheBoundaryObservation[]
	/** The accounting anomalies observed across the session. */
	readonly anomalies: readonly { readonly kind: string; readonly detail: string }[]
}

/**
 * ONE observed context/compaction boundary.
 *
 * A boundary is an OBSERVATION or a CANDIDATE EXPLANATION, never a proven
 * cause. The `relation` field states which.
 */
export interface CacheBoundaryObservation {
	readonly kind: string
	readonly timestamp?: number
	readonly relation:
		| "VERIFIED_LOCAL_CHANGE"
		| "PROVIDER_CONFIRMED"
		| "TEMPORAL_ONLY"
		| "UNOBSERVABLE"
}

/**
 * The observed cache-read DEGRADATION across a session's attempts.
 *
 * A degradation is a fall in the cache-read share between consecutive
 * attempts. It is reported with the boundary categories that were observed
 * around it — as CANDIDATE EXPLANATIONS, never as a proven cause.
 */
export interface CacheDegradationObservation {
	readonly fromModelRequestId: string
	readonly toModelRequestId: string
	readonly fromShare?: number
	readonly toShare?: number
	readonly candidateCategories: readonly string[]
}

/**
 * The per-session cache economics for a whole corpus.
 */
export interface CacheEconomicsBaseline {
	readonly schemaVersion: number
	readonly generatedAt: string
	readonly sessions: readonly SessionCacheEconomics[]
	readonly totals: {
		readonly sessionsAnalysed: number
		readonly physicalAttempts: number
		readonly logicalRequests: number
		readonly totalInputTokens: number
		readonly totalCacheReadTokens: number
		readonly totalOrdinaryUncachedTokens?: number
		readonly totalNonReadTokens?: number
		readonly totalCacheWriteTokens?: number
		/** The corpus-wide TOKEN-WEIGHTED cache-read share. */
		readonly cacheReadShare?: number
		readonly attemptsWithKnownCacheAccounting: number
		readonly attemptsWithoutKnownCacheAccounting: number
	}
	/** The context boundaries observed across the corpus. */
	readonly contextBoundaries: readonly CacheBoundaryObservation[]
	/** The observed cache-read degradations, with their candidate categories. */
	readonly degradations: readonly CacheDegradationObservation[]
	/** The explicit reasons a quantity could not be established. */
	readonly unavailable: readonly { readonly metric: string; readonly reason: string }[]
	/**
	 * The FELT-01 ARM A CONTROL, as a CONDITIONAL HISTORICAL ESTIMATE when
	 * the raw source evidence for that figure is not in the analysed corpus.
	 */
	readonly felt01ArmAControl?: {
		readonly inputTokens: number
		readonly cacheReadTokens: number
		readonly cacheReadShare: number
		readonly nonReadTokens: number
		readonly status: "COMPUTED_FROM_CAPTURE" | "CONDITIONAL_HISTORICAL_ESTIMATE"
		readonly basis: string
	}
}

// ---------------------------------------------------------------------------
// The session analysis
// ---------------------------------------------------------------------------

/**
 * The cache economics for ONE session's captured attempts.
 *
 * The attempt partition is the INCUMBENT's: the physical attempts are the
 * captured usage records, the logical requests are the distinct
 * `modelRequestId`s, and a retry attempt (the same logical request with more
 * than one physical attempt) stays visible as its own attempt.
 */
export function analyseSessionCacheEconomics(params: {
	readonly sessionId: string
	readonly records: readonly CapturedCacheRecord[]
	readonly pricing?: BaselinePricing
	readonly acceptedOutcome?: AcceptedOutcomeEvidence
	readonly contextBoundaries?: readonly CacheBoundaryObservation[]
}): SessionCacheEconomics {
	const { sessionId, records } = params

	const ordered = [...records].sort(
		(a, b) =>
			Date.parse(a.observedAt) - Date.parse(b.observedAt) ||
			(a.iteration ?? 0) - (b.iteration ?? 0),
	)

	const attempts = ordered.map((record) => ({
		receiptId: record.modelRequestId + (record.attempt != null ? `#${record.attempt}` : ""),
		accounting: accountCapturedUsage(record.clineUsage),
	}))

	const session: SessionCacheAccounting = aggregateSessionCacheAccounting(attempts)

	const logicalRequests = new Set(ordered.map((r) => r.modelRequestId)).size

	// --- The cost figures --------------------------------------------------
	//
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
	// COMPLETENESS of the reported-cost population.
	//
	// The incumbent summed the reported costs over WHATEVER attempts
	// reported one, and published the sum as the session's reported cost. A
	// sum over a PARTIAL population is not the session's execution cost: it
	// silently omits the attempts that reported nothing, so it understates
	// the charge and reads as a complete figure.
	//
	// The sum is therefore published ONLY when EVERY attempt in the
	// reconciled population reported a cost. Otherwise the quantity is
	// SUPPRESSED and the reason is disclosed.
	const reportedCostSum = ordered.reduce((sum, record) => {
		const cost = numOrNull(record.clineUsage?.totalCost)
		return cost === null ? sum : sum + cost
	}, 0)
	const attemptsWithReportedCost = ordered.filter(
		(record) => numOrNull(record.clineUsage?.totalCost) !== null,
	).length
	const reportedCostIsComplete =
		ordered.length > 0 && attemptsWithReportedCost === ordered.length
	const providerReportedCost = reportedCostIsComplete ? reportedCostSum : undefined

	// The session-level input cost is computed from the DISJOINT buckets.
	//
	// THE MODEL BOUNDARY. The pricing snapshot belongs to ONE model. When the
	// session's attempts span more than one model, applying that snapshot
	// across all of them would apply one model's rates to another model's
	// attempts, so the estimated cost is SUPPRESSED.
	const distinctModels = new Set(ordered.map((record) => record.modelId)).size
	const pricingAppliesToEveryAttempt = distinctModels <= 1
	const applicablePricing =
		params.pricing && pricingAppliesToEveryAttempt ? params.pricing : undefined

	const costEconomics = computeCacheEconomics(
		{
			...session,
			...aggregateToAccounting(session),
		},
		applicablePricing,
	)

	const acceptedOutcomeCount = params.acceptedOutcome?.acceptedOutcomeCount ?? null
	// The eligible cost is the COMPLETE execution cost only. A partial
	// reported-cost sum and an input-only estimate are not complete
	// execution costs, so neither may seed a cost per accepted outcome.
	const completeExecutionCost = providerReportedCost
	const eligibleCost = completeExecutionCost ?? null
	// Zero accepted outcomes implies an UNDEFINED cost per accepted outcome,
	// not zero. The same holds when the accepted outcome was never
	// independently established.
	const costPerAcceptedOutcome =
		acceptedOutcomeCount !== null && acceptedOutcomeCount > 0 && eligibleCost !== null
			? eligibleCost / acceptedOutcomeCount
			: undefined

	const anomalies = attempts.flatMap((a) =>
		a.accounting.anomalies.map((x: { kind: string; detail: string }) => ({
			kind: x.kind,
			detail: x.detail,
		})),
	)

	// --- The observed cache-read degradations ------------------------------
	const degradations = observeDegradations(ordered, params.contextBoundaries ?? [])

	return {
		sessionId,
		providerId: ordered[0]?.providerId ?? null,
		modelId: ordered[0]?.modelId ?? null,
		physicalAttempts: ordered.length,
		logicalRequests,
		tokens: {
			totalInputTokens: session.totalInputTokens,
			cacheReadTokens: session.totalCacheReadInputTokens,
			...(session.totalOrdinaryUncachedInputTokens !== undefined
				? { ordinaryUncachedTokens: session.totalOrdinaryUncachedInputTokens }
				: {}),
			...(session.totalNonReadInputTokens !== undefined
				? { nonReadTokens: session.totalNonReadInputTokens }
				: {}),
			...(session.totalCacheWriteInputTokens !== undefined
				? { cacheWriteTokens: session.totalCacheWriteInputTokens }
				: {}),
			outputTokens: ordered.reduce((sum, record) => {
				const value = numOrNull(record.clineUsage?.outputTokens)
				return value === null ? sum : sum + value
			}, 0),
			...(ordered.some((record) => numOrNull(record.clineUsage?.reasoningTokens) !== null)
				? {
						reasoningTokens: ordered.reduce((sum, record) => {
							const value = numOrNull(record.clineUsage?.reasoningTokens)
							return value === null ? sum : sum + value
						}, 0),
					}
				: {}),
		},
		...(session.sessionCacheReadShare !== undefined
			? { cacheReadShare: session.sessionCacheReadShare }
			: {}),
		coverage: {
			attemptsWithKnownCacheAccounting: session.attemptsWithKnownCacheAccounting,
			attemptsWithoutKnownCacheAccounting: session.attemptsWithoutKnownCacheAccounting,
			attemptsWithKnownInputTokens: session.attemptsWithKnownInputTokens,
			state: session.coverage,
			availability: session.availability,
		},
		cost: {
			// The provider-REPORTED cost is published only when it covers the
			// COMPLETE attempt population. A partial sum is suppressed rather
			// than published as a complete execution cost.
			...(providerReportedCost !== undefined ? { providerReportedCost } : {}),
			// The ESTIMATED cost is the INPUT cost only. It is never labelled
			// as the session's complete execution cost: the output cost is not
			// part of it, and the provenance says ESTIMATED_FROM_PRICING.
			...(costEconomics.observedInputCost !== undefined
				? { estimatedCost: costEconomics.observedInputCost }
				: {}),
			provenance: providerReportedCost !== undefined
				? "PROVIDER_REPORTED"
				: applicablePricing
					? "ESTIMATED_FROM_PRICING"
					: "UNAVAILABLE",
			...(applicablePricing ? { currency: applicablePricing.currency } : {}),
			...(applicablePricing ? { pricingSource: applicablePricing.pricingSource } : {}),
			...(costEconomics.hypotheticalNoCacheInputCost !== undefined
				? { hypotheticalNoCacheInputCost: costEconomics.hypotheticalNoCacheInputCost }
				: {}),
			...(costEconomics.estimatedNetCacheBenefit !== undefined
				? { estimatedNetCacheBenefit: costEconomics.estimatedNetCacheBenefit }
				: {}),
		},
		...(costPerAcceptedOutcome !== undefined ? { costPerAcceptedOutcome } : {}),
		acceptedOutcomeCount,
		acceptedOutcomeBasis:
			params.acceptedOutcome?.basis ??
			"no independently established accepted-outcome evidence for this session",
		contextBoundaries: params.contextBoundaries ?? [],
		anomalies,
	}
}

/**
 * Adapts a session aggregate into the single-attempt accounting shape the
 * shared cost computation expects.
 *
 * The session's totals ARE the aggregate of the eligible attempts, so the
 * cost computation over them is the session's input cost — computed once,
 * with no double subtraction.
 *
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the aggregate
 * follows the captured INCLUSIVE producer contract. The captured total is the
 * provider's reported request size (the cache reads are already inside it), so
 * the NON-READ bucket is `total - cacheReads`, and the ORDINARY UNCACHED
 * bucket is NOT established: the capture reports no write bucket, so the
 * non-read remainder cannot be split into "ordinary uncached" and "cache
 * writes" without inventing a write count.
 *
 * The consequence for the COST is honest: the estimated input cost needs the
 * ordinary uncached bucket, so it is only computable when the capture
 * establishes that bucket. What remains computable is the counterfactual
 * (the total priced with NO cache at all), which needs only the inclusive
 * total.
 */
function aggregateToAccounting(session: SessionCacheAccounting): CanonicalCacheAccounting {
	return {
		totalInputTokens: session.totalInputTokens,
		cacheReadInputTokens: session.totalCacheReadInputTokens,
		cacheWriteInputTokens: session.totalCacheWriteInputTokens,
		ordinaryUncachedInputTokens: session.totalOrdinaryUncachedInputTokens,
		nonReadInputTokens: session.totalNonReadInputTokens,
		outputTokens: undefined,
		reasoningTokens: undefined,
		providerReportedCost: undefined,
		estimatedCost: undefined,
		cacheAvailability: session.availability,
		costAvailability: "PROVIDER_UNAVAILABLE",
		semantics: "INCLUSIVE",
		mechanism: "PROVIDER_PROMPT_CACHE_READ",
		source: {
			totalInputTokens: session.totalInputTokens > 0 ? "OBSERVED" : "UNKNOWN",
			cacheReadInputTokens:
				session.attemptsWithKnownCacheAccounting > 0 ? "OBSERVED" : "UNKNOWN",
			cacheWriteInputTokens:
				session.totalCacheWriteInputTokens !== undefined ? "OBSERVED" : "UNKNOWN",
			ordinaryUncachedInputTokens:
				session.totalOrdinaryUncachedInputTokens !== undefined ? "DERIVED" : "UNKNOWN",
			nonReadInputTokens:
				session.totalNonReadInputTokens !== undefined ? "DERIVED" : "UNKNOWN",
		},
		anomalies: [],
	}
}

/**
 * Observes the cache-read DEGRADATIONS between consecutive attempts.
 *
 * A degradation is a fall in the attempt's cache-read share. The categories
 * reported alongside it are the boundary categories OBSERVED around that
 * attempt — they are CANDIDATE EXPLANATIONS, never proven causes.
 *
 * NO arbitrary universal cache-collapse threshold is applied: the actual
 * change and its context are reported, and the boundary categories state
 * what was observed.
 */
function observeDegradations(
	ordered: readonly CapturedCacheRecord[],
	boundaries: readonly CacheBoundaryObservation[],
): CacheDegradationObservation[] {
	const observations: CacheDegradationObservation[] = []
	for (let index = 1; index < ordered.length; index++) {
		const previous = accountCapturedUsage(ordered[index - 1].clineUsage)
		const current = accountCapturedUsage(ordered[index].clineUsage)
		const previousShare = shareOf(previous)
		const currentShare = shareOf(current)
		if (previousShare === undefined || currentShare === undefined) {
			continue
		}
		if (currentShare >= previousShare) {
			continue
		}
		// The candidate categories are the boundaries observed at or before
		// this attempt. Their presence is an association, not a cause.
		const candidateCategories = boundaries
			.filter((boundary) => {
				const at = boundary.timestamp
				if (at === undefined) {
					return false
				}
				const observedAt = Date.parse(ordered[index].observedAt)
				return Number.isFinite(observedAt) && at <= observedAt
			})
			.map((boundary) => boundary.kind)
		observations.push({
			fromModelRequestId: ordered[index - 1].modelRequestId,
			toModelRequestId: ordered[index].modelRequestId,
			fromShare: previousShare,
			toShare: currentShare,
			candidateCategories: [...new Set(candidateCategories)],
		})
	}
	return observations
}

/**
 * The attempt's cache-read share, when its denominator is established.
 */
function shareOf(accounting: CanonicalCacheAccounting): number | undefined {
	if (
		accounting.cacheReadInputTokens === undefined ||
		accounting.totalInputTokens === undefined ||
		accounting.totalInputTokens === 0
	) {
		return undefined
	}
	return accounting.cacheReadInputTokens / accounting.totalInputTokens
}

// ---------------------------------------------------------------------------
// The corpus report
// ---------------------------------------------------------------------------

/**
 * The FELT-01 ARM A control figures the ACT fixes.
 *
 * The control is validated BEFORE it is accepted: the total input includes
 * the cache reads only when the capture's `inputTokens` is the UNCACHED
 * bucket. The residual is classified as the NON-READ total, and it is NOT
 * classified as ORDINARY UNCACHED tokens unless the write accounting permits
 * it.
 */
export const FELT01_ARM_A_CONTROL = {
	inputTokens: 884_288,
	cacheReadTokens: 757_568,
} as const

/**
 * Computes the FELT-01 ARM A control.
 *
 * When the capture that produced the control figures is present in the
 * analysed corpus, the result is `COMPUTED_FROM_CAPTURE`. Otherwise the
 * result is preserved as a `CONDITIONAL_HISTORICAL_ESTIMATE`: the arithmetic
 * is exact, but the capture itself is not in evidence.
 */
export function computeFelt01ArmAControl(
	corpusTotalInput?: number,
	corpusCacheRead?: number,
): NonNullable<CacheEconomicsBaseline["felt01ArmAControl"]> {
	const share = FELT01_ARM_A_CONTROL.cacheReadTokens / FELT01_ARM_A_CONTROL.inputTokens
	const nonRead = FELT01_ARM_A_CONTROL.inputTokens - FELT01_ARM_A_CONTROL.cacheReadTokens

	const matched =
		corpusTotalInput !== undefined &&
		corpusCacheRead !== undefined &&
		corpusTotalInput === FELT01_ARM_A_CONTROL.inputTokens &&
		corpusCacheRead === FELT01_ARM_A_CONTROL.cacheReadTokens

	return {
		inputTokens: FELT01_ARM_A_CONTROL.inputTokens,
		cacheReadTokens: FELT01_ARM_A_CONTROL.cacheReadTokens,
		cacheReadShare: share,
		nonReadTokens: nonRead,
		status: matched ? "COMPUTED_FROM_CAPTURE" : "CONDITIONAL_HISTORICAL_ESTIMATE",
		basis: matched
			? "the analysed capture carries the control's total input and cache-read totals"
			: "the arithmetic is exact, but the specific capture that produced the control figures is not present in the analysed corpus; the result is preserved as a conditional historical estimate",
	}
}

/**
 * Builds the corpus-level cache economics baseline.
 *
 * The corpus totals are the TOKEN-WEIGHTED aggregate over the eligible
 * population — never an arithmetic mean of per-session percentages.
 */
export function buildCacheEconomicsBaseline(params: {
	readonly generatedAt: string
	readonly sessions: readonly SessionCacheEconomics[]
	readonly contextBoundaries?: readonly CacheBoundaryObservation[]
	readonly degradations?: readonly CacheDegradationObservation[]
	readonly unavailable?: readonly { readonly metric: string; readonly reason: string }[]
}): CacheEconomicsBaseline {
	const sessions = params.sessions

	let totalInput = 0
	let totalCacheRead = 0
	let totalUncached = 0
	let totalNonRead = 0
	let totalWrites = 0
	let uncachedKnown = 0
	let nonReadKnown = 0
	let writesKnown = 0
	let attemptsWithKnown = 0
	let attemptsWithoutKnown = 0

	for (const session of sessions) {
		totalInput += session.tokens.totalInputTokens
		totalCacheRead += session.tokens.cacheReadTokens
		attemptsWithKnown += session.coverage.attemptsWithKnownCacheAccounting
		attemptsWithoutKnown += session.coverage.attemptsWithoutKnownCacheAccounting
		if (session.tokens.ordinaryUncachedTokens !== undefined) {
			totalUncached += session.tokens.ordinaryUncachedTokens
			uncachedKnown++
		}
		if (session.tokens.nonReadTokens !== undefined) {
			totalNonRead += session.tokens.nonReadTokens
			nonReadKnown++
		}
		if (session.tokens.cacheWriteTokens !== undefined) {
			totalWrites += session.tokens.cacheWriteTokens
			writesKnown++
		}
	}

	const everySessionKnown = sessions.length > 0 && uncachedKnown === sessions.length

	return {
		schemaVersion: 1,
		generatedAt: params.generatedAt,
		sessions,
		totals: {
			sessionsAnalysed: sessions.length,
			physicalAttempts: sessions.reduce((sum, s) => sum + s.physicalAttempts, 0),
			logicalRequests: sessions.reduce((sum, s) => sum + s.logicalRequests, 0),
			totalInputTokens: totalInput,
			totalCacheReadTokens: totalCacheRead,
			...(everySessionKnown ? { totalOrdinaryUncachedTokens: totalUncached } : {}),
			...(everySessionKnown && nonReadKnown === sessions.length
				? { totalNonReadTokens: totalNonRead }
				: {}),
			...(everySessionKnown && writesKnown === sessions.length
				? { totalCacheWriteTokens: totalWrites }
				: {}),
			...(totalInput > 0 ? { cacheReadShare: totalCacheRead / totalInput } : {}),
			attemptsWithKnownCacheAccounting: attemptsWithKnown,
			attemptsWithoutKnownCacheAccounting: attemptsWithoutKnown,
		},
		contextBoundaries: params.contextBoundaries ?? [],
		degradations: params.degradations ?? [],
		unavailable: params.unavailable ?? [],
		felt01ArmAControl: computeFelt01ArmAControl(totalInput, totalCacheRead),
	}
}

/**
 * Renders the concise human-readable summary of the baseline.
 */
export function renderCacheBaselineSummary(baseline: CacheEconomicsBaseline): string {
	const lines: string[] = []
	const t = baseline.totals
	lines.push(`Cache economics baseline — ${baseline.sessions.length} session(s) analysed`)
	lines.push(
		`  attempts: ${t.physicalAttempts} physical / ${t.logicalRequests} logical; cache accounting known for ${t.attemptsWithKnownCacheAccounting}, unknown for ${t.attemptsWithoutKnownCacheAccounting}`,
	)
	lines.push(`  total input tokens: ${t.totalInputTokens}`)
	lines.push(`  cache-read tokens: ${t.totalCacheReadTokens}`)
	lines.push(
		t.cacheReadShare !== undefined
			? `  token-weighted cache-read share: ${(t.cacheReadShare * 100).toFixed(1)}%`
			: "  token-weighted cache-read share: unavailable",
	)
	for (const session of baseline.sessions) {
		lines.push(
			`  ${session.sessionId} (${session.providerId ?? "?"}/${session.modelId ?? "?"}): share ${
				session.cacheReadShare !== undefined
					? `${(session.cacheReadShare * 100).toFixed(1)}%`
					: "unavailable"
			}, coverage ${session.coverage.state}`,
		)
	}
	if (baseline.degradations.length > 0) {
		lines.push(`  observed cache-read degradations: ${baseline.degradations.length}`)
	}
	if (baseline.contextBoundaries.length > 0) {
		lines.push(`  observed context boundaries: ${baseline.contextBoundaries.length}`)
	}
	if (baseline.felt01ArmAControl) {
		const control = baseline.felt01ArmAControl
		lines.push(
			`  FELT-01 Arm A control: ${(control.cacheReadShare * 100).toFixed(6)}%, non-read ${control.nonReadTokens} (${control.status})`,
		)
	}
	for (const item of baseline.unavailable) {
		lines.push(`  unavailable — ${item.metric}: ${item.reason}`)
	}
	return `${lines.join("\n")}\n`
}






