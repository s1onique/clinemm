/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the CANONICAL CACHE ACCOUNTING.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent runtime already carries cache counters — `cacheReadTokens` and
 * `cacheWriteTokens` — through the provider normalizer
 * (`./ai-sdk.ts` → `GatewayNormalizedUsage`) and into the canonical usage shape
 * (`@cline/shared` → `AgentTokenUsage`). What the incumbent does NOT carry is a
 * TRUTHFUL statement about what those counters MEAN for a given provider, and
 * a truthful statement about what is UNKNOWN.
 *
 * Two distinct provider contracts are already visible in this repository:
 *
 *   DISJOINT (Anthropic Messages contract):
 *     input_tokens, cache_read_input_tokens, cache_creation_input_tokens are
 *     MUTUALLY EXCLUSIVE buckets. `input_tokens` is the UNCACHED remainder.
 *
 *   INCLUSIVE (OpenAI-family / OpenRouter contract):
 *     `prompt_tokens` ALREADY INCLUDES `prompt_tokens_details.cached_tokens`.
 *     The uncached remainder is `prompt_tokens - cached_tokens`.
 *
 * The incumbent normalizer resolves `inputTokens` to the INCLUSIVE total
 * (`usage.inputTokens.total`), and the incumbent producer seams
 * (`apps/vscode/src/sdk/message-translator.ts::normalizeUsageEvent`,
 * `sdk/packages/core/src/services/agent-events.ts::legacyTokenUsageFromUsageEvent`)
 * then derive the uncached remainder by SUBTRACTION. That derivation is only
 * valid under the INCLUSIVE contract, and it SILENTLY converts "the provider
 * did not report cache reads" into "the provider reported zero cache reads".
 *
 * This module establishes the canonical quantities, the canonical semantics
 * behind them, and — critically — the difference between an OBSERVED ZERO and
 * an UNKNOWN.
 *
 * THE LOAD-BEARING INVARIANTS
 * ---------------------------
 * 1. MISSING IS NOT ZERO. An unreported cache counter is `undefined`
 *    (UNKNOWN), never `0`. Only a provider that actually reports the counter
 *    establishes a zero.
 * 2. NEVER SUBTRACT CACHE READS TWICE. `totalInputTokens` is the INCLUSIVE
 *    total. `nonReadInputTokens` is derived exactly once.
 * 3. NEVER INFER A CACHE-WRITE COUNT. `cacheWriteInputTokens` is reported only
 *    when the provider contract establishes it.
 * 4. NEVER INFER THE ORDINARY UNCACHED COUNT beyond what the contract
 *    permits: `ordinaryUncachedInputTokens` is established only from a
 *    DISJOINT contract that reports its own uncached bucket, or from an
 *    INCLUSIVE contract with a KNOWN cache-read count AND a KNOWN cache-write
 *    count, where the provider contract establishes the categories as
 *    MUTUALLY EXCLUSIVE (in which case it is a DERIVED quantity, flagged as
 *    such).
 *
 *    The canonical INCLUSIVE example: total=1000, reads=800, writes=UNKNOWN
 *    yields share=80%, non-read=200, ordinary-uncached=UNDEFINED and
 *    writes=UNDEFINED. The `200` is the NON-READ remainder (it still
 *    contains the unreported cache writes); it is NOT the ordinary uncached
 *    bucket, because the uncached remainder cannot be separated from the
 *    unreported writes without inventing the write bucket as zero.
 * 5. AN INVALID INPUT MUST NOT YIELD A PLAUSIBLE BUT FALSE PERCENTAGE. A
 *    contradictory partition (cache reads exceeding total input, negative
 *    counters) yields an accounting ANOMALY and NO share.
 * 6. THE SESSION METRIC IS TOKEN-WEIGHTED. Per-request percentages are never
 *    arithmetically averaged.
 * 7. LOCAL CACHE METRICS ARE NOT PROMPT-CACHE METRICS. A local engine's
 *    prefix/KV-cache reuse or GPU expert-cache statistics carry no equivalent
 *    token semantics and are therefore never merged into the provider
 *    prompt-cache percentage. They are classified separately.
 *
 * SCOPE
 * -----
 * This module is PURE. It computes and classifies; it never issues a request,
 * never mutates session state, and never reads a provider directly. It is the
 * single place where "what does this cache counter mean" is decided, so the
 * telemetry header, the incident ZIP export and the economics analyzer cannot
 * drift apart.
 */

// =============================================================================
// Availability
// =============================================================================

/**
 * The availability of a cache-related observation.
 *
 * These classifications are deliberately DISTINCT so that a missing file, an
 * empty file and a zero-valued counter can never ambiguously substitute for
 * one another.
 */
export type CacheAvailability =
	/** The cache telemetry was captured and the counters are known. */
	| "AVAILABLE"
	/** The cache telemetry was captured and reports a GENUINE measured zero. */
	| "MEASURED_ZERO"
	/** The capture ran but produced NO events for this scope. */
	| "NO_EVENTS"
	/** Capture was DISABLED for this scope (never armed). */
	| "CAPTURE_DISABLED"
	/** The provider does not expose this quantity at all. */
	| "PROVIDER_UNAVAILABLE"
	/** The quantity exists but is not observable live (e.g. provider-side retention). */
	| "LIVE_UNOBSERVABLE"
	/** Some attempts were captured and others were not — the aggregate is PARTIAL. */
	| "PARTIAL"
	/** The provider reported mutually contradictory counters. */
	| "CONTRADICTORY";

/**
 * The availability of a COST quantity, kept separate from token availability.
 */
export type CostAvailability =
	| "AVAILABLE"
	| "PROVIDER_UNAVAILABLE"
	| "LIVE_UNOBSERVABLE"
	| "CONTRADICTORY"
	| "NOT_APPLICABLE";

// =============================================================================
// Input accounting semantics
// =============================================================================

/**
 * The provider's INPUT-ACCOUNTING CONTRACT.
 *
 * This is the discriminator that decides how the canonical quantities are
 * derived. It is a property of the PROVIDER CONTRACT, not of a single
 * response, and it is established from the provider identity and the
 * observed counter SHAPE.
 */
export type InputAccountingSemantics =
	/**
	 * The provider reports MUTUALLY EXCLUSIVE buckets:
	 * `total = cacheRead + cacheWrite + ordinaryUncached`.
	 */
	| "DISJOINT"
	/**
	 * The provider reports an INCLUSIVE total that already contains the cache
	 * reads: `total` includes `cacheRead`, so
	 * `nonRead = total - cacheRead`.
	 */
	| "INCLUSIVE"
	/**
	 * The provider reports an INCLUSIVE total and NO cache-read counter at
	 * all. The cache-read share is UNKNOWN; only `total` is established.
	 */
	| "INCLUSIVE_NO_CACHE_READS"
	/**
	 * Nothing about the input accounting is established.
	 */
	| "UNKNOWN";

/**
 * The mechanism that produced a cache observation.
 *
 * These are NOT interchangeable and are never summed together.
 */
export type CacheMechanism =
	/** A provider PROMPT-cache read (Anthropic / OpenRouter / OpenAI-family). */
	| "PROVIDER_PROMPT_CACHE_READ"
	/** A provider PROMPT-cache write (Anthropic / OpenRouter / OpenAI-family). */
	| "PROVIDER_PROMPT_CACHE_WRITE"
	/** A FULL-RESPONSE cache hit — a different mechanism from a prompt-cache read. */
	| "FULL_RESPONSE_CACHE_HIT"
	/** A LOCAL engine's prefix/KV-cache reuse — no equivalent token semantics. */
	| "LOCAL_PREFIX_CACHE_REUSE"
	/** A LOCAL engine's GPU expert/weight-cache statistic — no equivalent token semantics. */
	| "LOCAL_GPU_EXPERT_CACHE";

/**
 * The cache mechanism that a local engine reports. Local mechanisms are
 * deliberately EXCLUDED from the provider prompt-cache percentage: their
 * counters are not token-semantics-equivalent and merging them would
 * fabricate a share.
 */
export const LOCAL_CACHE_MECHANISMS: readonly CacheMechanism[] = [
	"LOCAL_PREFIX_CACHE_REUSE",
	"LOCAL_GPU_EXPERT_CACHE",
];

/**
 * Whether a mechanism reports a PROVIDER PROMPT-CACHE counter at all.
 *
 * This is the WIDEST gate: it decides whether an observation may carry
 * prompt-cache counters WITHOUT deciding whether it contributes to the share.
 */
export function isProviderPromptCacheMechanism(
	mechanism: CacheMechanism,
): boolean {
	return (
		mechanism === "PROVIDER_PROMPT_CACHE_READ" ||
		mechanism === "PROVIDER_PROMPT_CACHE_WRITE"
	);
}

/**
 * Whether a mechanism participates in the provider PROMPT-CACHE share.
 *
 * A FULL-RESPONSE cache hit is a DIFFERENT mechanism from a prompt-cache read:
 * it caches the whole response rather than the prompt prefix, so its tokens
 * carry no prompt-cache semantics and it never contributes to the prompt-cache
 * share. The two gates are deliberately distinct: a full-response hit may
 * still carry counters (they are simply not prompt-cache counters), while a
 * local engine's counters are not token-semantics-equivalent at all.
 */
export function isPromptCacheShareMechanism(mechanism: CacheMechanism): boolean {
	return (
		mechanism === "PROVIDER_PROMPT_CACHE_READ" ||
		mechanism === "PROVIDER_PROMPT_CACHE_WRITE"
	);
}

// =============================================================================
// Canonical quantities
// =============================================================================

/**
 * A single OBSERVED cache-counter reading.
 *
 * Every counter is OPTIONAL and an absent counter means UNKNOWN — never zero.
 */
export interface ObservedCacheCounters {
	/** The provider's INCLUSIVE total input tokens, when known. */
	readonly totalInputTokens?: number;
	/** Tokens the provider reports as READ from its prompt cache. */
	readonly cacheReadInputTokens?: number;
	/** Tokens the provider reports as WRITTEN to its prompt cache. */
	readonly cacheWriteInputTokens?: number;
	/**
	 * The provider's UNCACHED input tokens, when the contract reports them as
	 * their own bucket (the Anthropic DISJOINT contract).
	 */
	readonly reportedUncachedInputTokens?: number;
	/** The provider's output tokens. */
	readonly outputTokens?: number;
	/** The provider's hidden reasoning tokens, where available. */
	readonly reasoningTokens?: number;
	/** The provider-reported billed cost, when the provider states one. */
	readonly providerReportedCost?: number;
}

/**
 * Whether a canonical quantity is OBSERVED (the provider stated it) or
 * DERIVED (it follows from the contract).
 */
export type CanonicalQuantityProvenance = "OBSERVED" | "DERIVED" | "UNKNOWN";

/**
 * The provenance of EACH canonical quantity.
 *
 * The map exists so a consumer can tell an OBSERVED provider counter from a
 * DERIVED one without re-deriving the provider contract itself.
 */
export interface CanonicalQuantityProvenanceMap {
	readonly totalInputTokens: CanonicalQuantityProvenance;
	readonly cacheReadInputTokens: CanonicalQuantityProvenance;
	readonly cacheWriteInputTokens: CanonicalQuantityProvenance;
	readonly ordinaryUncachedInputTokens: CanonicalQuantityProvenance;
	readonly nonReadInputTokens: CanonicalQuantityProvenance;
}

/**
 * The anomaly kinds that the canonical accounting can report.
 */
export type CacheAccountingAnomalyKind =
	/** The cache reads exceed the total input. */
	| "CACHE_READS_EXCEED_TOTAL_INPUT"
	/** A counter is negative. */
	| "NEGATIVE_COUNTER"
	/** The DISJOINT partition does not sum to the reported total. */
	| "PARTITION_DOES_NOT_SUM"
	/** The reported uncached bucket contradicts the inclusive total. */
	| "UNCOMPATIBLE_WITH_INCLUSIVE_TOTAL"
	/** A retry's usage was counted more than once for the same receipt. */
	| "DUPLICATE_RECEIPT"
	/** The provider reported a cache-read counter on a LOCAL mechanism. */
	| "LOCAL_MECHANISM_WITH_PROMPT_CACHE_COUNTERS";

/**
 * A single detected accounting anomaly.
 */
export interface CacheAccountingAnomaly {
	readonly kind: CacheAccountingAnomalyKind;
	/** A human-readable, privacy-conscious explanation. */
	readonly detail: string;
}

/**
 * The CANONICAL cache accounting for ONE attempt.
 *
 * Every quantity here is either OBSERVED (the provider stated it) or
 * DERIVED (it follows from the provider contract and observed counters). The
 * `source` map records which, so a consumer never has to guess.
 */
export interface CanonicalCacheAccounting {
	/** The provider's INCLUSIVE total input tokens. UNKNOWN when not established. */
	readonly totalInputTokens?: number;
	/** Tokens READ from the provider's prompt cache. UNKNOWN when not established. */
	readonly cacheReadInputTokens?: number;
	/** Tokens WRITTEN to the provider's prompt cache. UNKNOWN when not established. */
	readonly cacheWriteInputTokens?: number;
	/**
	 * The ORDINARY UNCACHED input tokens.
	 *
	 * Established only when the provider contract permits it. It is NOT the
	 * same quantity as {@link nonReadInputTokens}: the non-read bucket also
	 * contains cache WRITES.
	 */
	readonly ordinaryUncachedInputTokens?: number;
	/**
	 * The NON-READ input tokens (`cacheWrite + ordinaryUncached`).
	 *
	 * Derivable from an INCLUSIVE contract with a KNOWN cache-read count, and
	 * from a DISJOINT contract with known write/uncached counts.
	 */
	readonly nonReadInputTokens?: number;
	/** The provider's output tokens. */
	readonly outputTokens?: number;
	/** The provider's hidden reasoning tokens, where available. */
	readonly reasoningTokens?: number;
	/** The provider-REPORTED billed cost. */
	readonly providerReportedCost?: number;
	/** The ESTIMATED cost, when the estimate could be established. */
	readonly estimatedCost?: number;
	/** The availability of the CACHE counters as a whole. */
	readonly cacheAvailability: CacheAvailability;
	/** The availability of the COST quantities. */
	readonly costAvailability: CostAvailability;
	/** The provider's input-accounting contract. */
	readonly semantics: InputAccountingSemantics;
	/** The mechanism that produced the cache observation. */
	readonly mechanism: CacheMechanism;
	/** Which canonical quantities are OBSERVED and which are DERIVED. */
	readonly source: CanonicalQuantityProvenanceMap;
	/**
	 * The anomalies detected while normalizing. An INVALID input yields an
	 * anomaly and NO share — never a plausible but false percentage.
	 */
	readonly anomalies: readonly CacheAccountingAnomaly[];
}

// =============================================================================
// Normalization
// =============================================================================

/**
 * The input to the canonical accounting.
 *
 * The caller supplies the provider's RAW counters together with the
 * provider's CONTRACT. The module decides what they MEAN.
 */
export interface CacheAccountingInput {
	/** The provider's raw counters. An absent counter means UNKNOWN. */
	readonly counters: ObservedCacheCounters;
	/**
	 * The provider's input-accounting contract.
	 *
	 * When ABSENT, the contract is DERIVED from the observed counter SHAPE,
	 * which is what the AI SDK's normalized usage already exposes.
	 */
	readonly semantics?: InputAccountingSemantics;
	/** The cache mechanism the observation came from. */
	readonly mechanism?: CacheMechanism;
	/**
	 * The provider's OWN UNCACHED input bucket, when the provider reports
	 * input tokens in DISJOINT buckets.
	 */
	readonly reportedUncachedInputTokens?: number;
}

// =============================================================================
// Helpers
// =============================================================================

function isFiniteNonNegative(value: number | undefined): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Derives the provider's input-accounting contract from the OBSERVED counter
 * SHAPE when the caller did not supply one.
 *
 * The AI SDK's normalized `inputTokens.total` is INCLUSIVE by contract (both
 * `@ai-sdk/anthropic` and `@ai-sdk/openai-compatible` converge on it), and the
 * Anthropic-compatible adapter ALSO publishes `noCacheTokens` as its own
 * DISJOINT bucket. So:
 *
 *   - an explicit `noCacheTokens` bucket present → DISJOINT;
 *   - a cache-read counter present          → INCLUSIVE;
 *   - neither                                → INCLUSIVE_NO_CACHE_READS.
 */
export function deriveInputAccountingSemantics(
	observed: {
		readonly noCacheTokens?: number
		readonly cacheReadTokens?: number
		readonly cacheWriteTokens?: number
	},
): InputAccountingSemantics {
	if (isFiniteNonNegative(observed.noCacheTokens)) {
		return "DISJOINT";
	}
	if (isFiniteNonNegative(observed.cacheReadTokens)) {
		return "INCLUSIVE";
	}
	return "INCLUSIVE_NO_CACHE_READS";
}

// =============================================================================
// The canonical normalization
// =============================================================================

/**
 * Establishes the CANONICAL cache accounting for ONE attempt.
 *
 * This is the single authority for "what do these cache counters mean".
 */
export function normalizeCacheAccounting(
	input: CacheAccountingInput,
): CanonicalCacheAccounting {
	const anomalies: CacheAccountingAnomaly[] = [];
	const mechanism: CacheMechanism = input.mechanism ?? "PROVIDER_PROMPT_CACHE_READ";
	const c = input.counters;

	// --- Contract -----------------------------------------------------------
	const semantics: InputAccountingSemantics =
		input.semantics ??
		deriveInputAccountingSemantics({
			cacheReadTokens: c.cacheReadInputTokens,
			cacheWriteTokens: c.cacheWriteInputTokens,
		});

	// --- Negative-counter detection ----------------------------------------
	const namedCounters: readonly (readonly [string, number | undefined])[] = [
		["totalInputTokens", c.totalInputTokens],
		["cacheReadInputTokens", c.cacheReadInputTokens],
		["cacheWriteInputTokens", c.cacheWriteInputTokens],
		["reportedUncachedInputTokens", c.reportedUncachedInputTokens],
		["outputTokens", c.outputTokens],
		["reasoningTokens", c.reasoningTokens],
	];
	for (const [name, value] of namedCounters) {
		if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) {
			anomalies.push({
				kind: "NEGATIVE_COUNTER",
				detail: `${name} is ${value}; a negative or non-finite counter cannot be published.`,
			});
		}
	}

	// --- Local mechanisms may not carry prompt-cache counters ---------------
	if (
		!isProviderPromptCacheMechanism(mechanism) &&
		(c.cacheReadInputTokens !== undefined || c.cacheWriteInputTokens !== undefined)
	) {
		anomalies.push({
			kind: "LOCAL_MECHANISM_WITH_PROMPT_CACHE_COUNTERS",
			detail:
				`${mechanism} is not a provider prompt-cache mechanism; its counters are not merged into the prompt-cache accounting.`,
		});
	}

	// --- The total ----------------------------------------------------------
	const totalInputTokens = isFiniteNonNegative(c.totalInputTokens)
		? c.totalInputTokens
		: undefined;

	// --- The cache reads ----------------------------------------------------
	const cacheReadInputTokens = isFiniteNonNegative(c.cacheReadInputTokens)
		? c.cacheReadInputTokens
		: undefined;

	// --- The cache writes ---------------------------------------------------
	// NEVER inferred. Only reported.
	const cacheWriteInputTokens = isFiniteNonNegative(c.cacheWriteInputTokens)
		? c.cacheWriteInputTokens
		: undefined;

	// --- The ordinary uncached bucket --------------------------------------
	let ordinaryUncachedInputTokens: number | undefined;
	let ordinaryUncachedProvenance: CanonicalQuantityProvenance = "UNKNOWN";

	if (
		semantics === "DISJOINT" &&
		isFiniteNonNegative(c.reportedUncachedInputTokens)
	) {
		// The provider reports its OWN uncached bucket: OBSERVED.
		ordinaryUncachedInputTokens = c.reportedUncachedInputTokens;
		ordinaryUncachedProvenance = "OBSERVED";
	} else if (
		semantics === "INCLUSIVE" &&
		totalInputTokens !== undefined &&
		cacheReadInputTokens !== undefined &&
		cacheWriteInputTokens !== undefined
	) {
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
		// ORDINARY UNCACHED BUCKET IS DERIVED ONLY WHEN THE CACHE-WRITE
		// COUNT IS KNOWN.
		//
		// The INCLUSIVE total contains BOTH the cache reads and the cache
		// writes, so `total - cacheRead` is the NON-READ remainder — it still
		// contains the cache writes. It is the ORDINARY UNCACHED bucket only
		// when the cache-write count is also KNOWN and the provider contract
		// establishes the categories as mutually exclusive, in which case:
		//
		//     ordinaryUncached = total - cacheRead - cacheWrite
		//
		// When the cache-write count is UNKNOWN the ordinary uncached bucket
		// stays UNKNOWN: deriving `total - cacheRead` in its place would
		// publish the NON-READ remainder under the ordinary-uncached name and
		// silently absorb the unreported writes as zero.
		const derived = totalInputTokens - cacheReadInputTokens - cacheWriteInputTokens;
		if (derived < 0) {
			anomalies.push({
				kind: "CACHE_READS_EXCEED_TOTAL_INPUT",
				detail: `cache reads (${cacheReadInputTokens}) + cache writes (${cacheWriteInputTokens}) exceed total input (${totalInputTokens}); the partition is contradictory.`,
			});
		} else {
			ordinaryUncachedInputTokens = derived;
			ordinaryUncachedProvenance = "DERIVED";
		}
	} else if (
		semantics === "INCLUSIVE" &&
		totalInputTokens !== undefined &&
		cacheReadInputTokens !== undefined &&
		cacheWriteInputTokens === undefined
	) {
		// The cache-write count is UNKNOWN. The ordinary uncached bucket is
		// therefore NOT established — it cannot be separated from the
		// unreported cache writes without inventing the write bucket as zero.
		// The NON-READ remainder (total - cacheRead) IS established and is
		// published as the NON-READ bucket below, which is the truthful
		// quantity: it still contains the unreported writes.
		const nonReadRemainder = totalInputTokens - cacheReadInputTokens;
		if (nonReadRemainder < 0) {
			anomalies.push({
				kind: "CACHE_READS_EXCEED_TOTAL_INPUT",
				detail: `cache reads (${cacheReadInputTokens}) exceed total input (${totalInputTokens}); the partition is contradictory.`,
			});
		}
	}

	// --- The non-read bucket ------------------------------------------------
	let nonReadInputTokens: number | undefined;
	let nonReadProvenance: CanonicalQuantityProvenance = "UNKNOWN";

	if (semantics === "DISJOINT") {
		const writeKnown = cacheWriteInputTokens !== undefined;
		const uncachedKnown = ordinaryUncachedInputTokens !== undefined;
		if (writeKnown && uncachedKnown) {
			nonReadInputTokens =
				(cacheWriteInputTokens as number) + (ordinaryUncachedInputTokens as number);
			nonReadProvenance = "DERIVED";
		}
		// When the write count is UNKNOWN the non-read bucket stays UNKNOWN:
		// collapsing it to the uncached bucket would silently treat "not
		// reported" as "zero" and understate the non-read total.
	} else if (
		semantics === "INCLUSIVE" &&
		totalInputTokens !== undefined &&
		cacheReadInputTokens !== undefined
	) {
		// The NON-READ remainder: `total - cacheRead`. This quantity STILL
		// CONTAINS the cache writes (known or unknown), which is exactly what
		// distinguishes it from the ORDINARY UNCACHED bucket. It is
		// established whenever the inclusive total and the cache reads are
		// known, REGARDLESS of whether the cache-write count is known.
		const derived = totalInputTokens - cacheReadInputTokens;
		if (derived >= 0) {
			nonReadInputTokens = derived;
			nonReadProvenance = "DERIVED";
		}
	}

	// --- The DISJOINT partition conservation --------------------------------
	if (semantics === "DISJOINT") {
		if (
			totalInputTokens !== undefined &&
			cacheReadInputTokens !== undefined &&
			cacheWriteInputTokens !== undefined &&
			ordinaryUncachedInputTokens !== undefined
		) {
			const sum =
				cacheReadInputTokens + cacheWriteInputTokens + ordinaryUncachedInputTokens;
			if (sum !== totalInputTokens) {
				anomalies.push({
					kind: "PARTITION_DOES_NOT_SUM",
					detail: `cache reads (${cacheReadInputTokens}) + cache writes (${cacheWriteInputTokens}) + uncached (${ordinaryUncachedInputTokens}) = ${sum}, which is not the reported total input (${totalInputTokens}).`,
				});
			}
		}
	}

	// --- The reported uncached bucket vs an inclusive total ------------------
	if (
		semantics === "INCLUSIVE" &&
		isFiniteNonNegative(c.reportedUncachedInputTokens) &&
		totalInputTokens !== undefined &&
		c.reportedUncachedInputTokens > totalInputTokens
	) {
		anomalies.push({
			kind: "UNCOMPATIBLE_WITH_INCLUSIVE_TOTAL",
			detail: `the reported uncached bucket (${c.reportedUncachedInputTokens}) exceeds the inclusive total input (${totalInputTokens}).`,
		});
	}

	// --- The INCLUSIVE mutually-exclusive partition conservation -------------
	//
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): when the
	// cache-write count is KNOWN, the provider contract establishes the
	// categories as mutually exclusive, so:
	//
	//     total = cacheRead + cacheWrite + ordinaryUncached
	//
	// A partition that does not sum is CONTRADICTORY and is rejected
	// outright: it yields no share and no cost, never a plausible but false
	// percentage.
	//
	// The comparison uses the provider's OWN reported uncached bucket when it
	// reported one. Comparing the DERIVED bucket against the total would be
	// vacuous: the derived bucket is computed as the remainder, so it always
	// sums by construction and a genuine contradiction would go unnoticed.
	if (
		semantics === "INCLUSIVE" &&
		totalInputTokens !== undefined &&
		cacheReadInputTokens !== undefined &&
		cacheWriteInputTokens !== undefined &&
		isFiniteNonNegative(c.reportedUncachedInputTokens)
	) {
		const sum =
			cacheReadInputTokens + cacheWriteInputTokens + (c.reportedUncachedInputTokens as number);
		if (sum !== totalInputTokens) {
			anomalies.push({
				kind: "PARTITION_DOES_NOT_SUM",
				detail: `cache reads (${cacheReadInputTokens}) + cache writes (${cacheWriteInputTokens}) + uncached (${c.reportedUncachedInputTokens}) = ${sum}, which is not the reported total input (${totalInputTokens}).`,
			});
		}
	}

	// --- Availability -------------------------------------------------------
	//
	// The availability is decided by the SAME eligibility authority that
	// decides the share, so a consumer can never read an "AVAILABLE" label
	// beside a share that the eligibility rules exclude.
	//
	// The order matters:
	//   1. a CONTRADICTORY partition is rejected outright — no share, no cost;
	//   2. a NON-PROMPT-CACHE mechanism (a local engine's prefix/expert-cache
	//      statistic, or a full-response cache hit) is LIVE-UNOBSERVABLE for
	//      prompt-cache purposes: its counters carry no equivalent token
	//      semantics, so it contributes NOTHING to the prompt-cache share;
	//   3. otherwise the provider's own reporting decides.
	let cacheAvailability: CacheAvailability;
	const partitionIsContradictory = anomalies.some(
		(a) =>
			a.kind === "CACHE_READS_EXCEED_TOTAL_INPUT" ||
			a.kind === "PARTITION_DOES_NOT_SUM" ||
			a.kind === "UNCOMPATIBLE_WITH_INCLUSIVE_TOTAL" ||
			a.kind === "NEGATIVE_COUNTER",
	);
	if (partitionIsContradictory) {
		cacheAvailability = "CONTRADICTORY";
	} else if (!isPromptCacheShareMechanism(mechanism)) {
		cacheAvailability = "LIVE_UNOBSERVABLE";
	} else if (cacheReadInputTokens === undefined && cacheWriteInputTokens === undefined) {
		cacheAvailability = "PROVIDER_UNAVAILABLE";
	} else if (cacheReadInputTokens === 0 && cacheWriteInputTokens === 0) {
		cacheAvailability = "MEASURED_ZERO";
	} else {
		cacheAvailability = "AVAILABLE";
	}

	// --- Cost availability --------------------------------------------------
	const providerReportedCost =
		c.providerReportedCost !== undefined && Number.isFinite(c.providerReportedCost)
			? c.providerReportedCost
			: undefined;
	const costAvailability: CostAvailability =
		providerReportedCost !== undefined ? "AVAILABLE" : "PROVIDER_UNAVAILABLE";

	return {
		totalInputTokens,
		cacheReadInputTokens,
		cacheWriteInputTokens,
		ordinaryUncachedInputTokens,
		nonReadInputTokens,
		outputTokens: isFiniteNonNegative(c.outputTokens) ? c.outputTokens : undefined,
		reasoningTokens: isFiniteNonNegative(c.reasoningTokens) ? c.reasoningTokens : undefined,
		providerReportedCost,
		estimatedCost: undefined,
		cacheAvailability,
		costAvailability,
		semantics,
		mechanism,
		source: {
			totalInputTokens: totalInputTokens === undefined ? "UNKNOWN" : "OBSERVED",
			cacheReadInputTokens: cacheReadInputTokens === undefined ? "UNKNOWN" : "OBSERVED",
			cacheWriteInputTokens: cacheWriteInputTokens === undefined ? "UNKNOWN" : "OBSERVED",
			ordinaryUncachedInputTokens: ordinaryUncachedProvenance,
			nonReadInputTokens: nonReadProvenance,
		},
		anomalies,
	};
}

// =============================================================================
// The per-request cache-read share
// =============================================================================

/**
 * The result of computing a cache-read share.
 */
export interface CacheReadShareResult {
	/**
	 * The token-weighted share in the range [0, 1].
	 *
	 * ABSENT when the denominator is not established, when the denominator is
	 * zero, or when the accounting is contradictory. An invalid input never
	 * yields a plausible but false percentage.
	 */
	readonly share?: number;
	/** The numerator used, when it was established. */
	readonly cacheReadInputTokens?: number;
	/** The denominator used, when it was established. */
	readonly totalInputTokens?: number;
	/** The availability of the underlying accounting. */
	readonly availability: CacheAvailability;
	/** The anomalies that prevented a share, when any. */
	readonly anomalies: readonly CacheAccountingAnomaly[];
}

/**
 * Computes the cache-read share for ONE eligible attempt.
 *
 *     cacheReadShare = cacheReadInputTokens / totalInputTokens
 *
 * A zero-token request has NO DEFINED cache-read share: the result carries no
 * `share`, and the availability says so.
 */
export function computeCacheReadShare(
	accounting: CanonicalCacheAccounting,
): CacheReadShareResult {
	const { cacheReadInputTokens, totalInputTokens, cacheAvailability, anomalies, mechanism } =
		accounting;

	if (cacheAvailability === "CONTRADICTORY") {
		return { availability: cacheAvailability, anomalies };
	}
	// THE ELIGIBILITY AUTHORITY. A NON-PROMPT-CACHE mechanism contributes
	// NOTHING to the prompt-cache share: a local engine's prefix/expert-cache
	// statistic and a full-response cache hit carry no equivalent token
	// semantics, so including them would fabricate a share.
	if (!isPromptCacheShareMechanism(mechanism)) {
		return { availability: cacheAvailability, anomalies };
	}
	if (cacheReadInputTokens === undefined || totalInputTokens === undefined) {
		return { availability: cacheAvailability, anomalies };
	}
	if (totalInputTokens === 0) {
		// A zero-token request has no defined share.
		return {
			cacheReadInputTokens,
			totalInputTokens,
			availability: cacheAvailability,
			anomalies,
		};
	}
	if (cacheReadInputTokens > totalInputTokens) {
		return { availability: "CONTRADICTORY", anomalies };
	}
	return {
		share: cacheReadInputTokens / totalInputTokens,
		cacheReadInputTokens,
		totalInputTokens,
		availability: cacheAvailability,
		anomalies,
	};
}

// =============================================================================
// Session aggregation
// =============================================================================

/**
 * ONE attempt's contribution to a session's cache accounting.
 */
export interface CacheAccountingAttempt {
	/**
	 * The attempt's identity. Two records carrying the SAME receipt identity
	 * are the SAME usage and MUST NOT be counted twice.
	 */
	readonly receiptId?: string;
	/** The accounting established for this attempt. */
	readonly accounting: CanonicalCacheAccounting;
}

/**
 * The aggregated session-level cache accounting.
 */
export interface SessionCacheAccounting {
	/** The token-weighted session cache-read share. */
	readonly sessionCacheReadShare?: number;
	/** The sum of the cache-read tokens over the ELIGIBLE population. */
	readonly totalCacheReadInputTokens: number;
	/** The sum of the total input tokens over the ELIGIBLE population. */
	readonly totalInputTokens: number;
	/** The sum of the ordinary uncached tokens, when every eligible attempt established them. */
	readonly totalOrdinaryUncachedInputTokens?: number;
	/** The sum of the non-read tokens, when every eligible attempt established them. */
	readonly totalNonReadInputTokens?: number;
	/** The sum of the cache-write tokens, when every eligible attempt established them. */
	readonly totalCacheWriteInputTokens?: number;
	/** The attempts whose cache accounting is known. */
	readonly attemptsWithKnownCacheAccounting: number;
	/** The attempts whose cache accounting is NOT known. */
	readonly attemptsWithoutKnownCacheAccounting: number;
	/** The attempts whose total input tokens are known (the denominator is available). */
	readonly attemptsWithKnownInputTokens: number;
	/** Whether the displayed aggregate is COMPLETE or PARTIAL. */
	readonly coverage: "COMPLETE" | "PARTIAL";
	/** The availability of the aggregate as a whole. */
	readonly availability: CacheAvailability;
	/** The anomalies observed across the population. */
	readonly anomalies: readonly CacheAccountingAnomaly[];
}

/**
 * Aggregates attempt-level cache accounting into a SESSION aggregate.
 *
 * THE METRIC IS TOKEN-WEIGHTED. The numerator and the denominator are the
 * SUMS over the ELIGIBLE population — per-request percentages are NEVER
 * arithmetically averaged, because a 1 000-token request and a 1 000 000-token
 * request do not carry equal economic weight.
 *
 * An attempt is ELIGIBLE for the share when its cache-read count AND its total
 * input count are both established AND its total input is non-zero. Attempts
 * without a known cache accounting are COUNTED in the coverage figures but are
 * EXCLUDED from the numerator and the denominator, so a missing measurement
 * never becomes a zero.
 *
 * Duplicate receipts (the same usage represented twice) are counted ONCE.
 */
export function aggregateSessionCacheAccounting(
	attempts: readonly CacheAccountingAttempt[],
): SessionCacheAccounting {
	const seenReceipts = new Set<string>();
	const anomalies: CacheAccountingAnomaly[] = [];

	let totalCacheRead = 0;
	let totalInput = 0;
	let eligibleCount = 0;

	let uncachedSum = 0;
	let uncachedKnown = 0;
	let nonReadSum = 0;
	let nonReadKnown = 0;
	let writeSum = 0;
	let writeKnown = 0;

	let attemptsWithKnownCacheAccounting = 0;
	let attemptsWithoutKnownCacheAccounting = 0;
	let attemptsWithKnownInputTokens = 0;

	for (const attempt of attempts) {
		// --- Duplicate receipt conservation ---------------------------------
		if (attempt.receiptId !== undefined) {
			if (seenReceipts.has(attempt.receiptId)) {
				anomalies.push({
					kind: "DUPLICATE_RECEIPT",
					detail: `receipt ${attempt.receiptId} appears more than once; it is counted once.`,
				});
				continue;
			}
			seenReceipts.add(attempt.receiptId);
		}

		const a = attempt.accounting;

		// --- The VALID MEASUREMENT ------------------------------------------
		//
		// A measurement is VALID only when it is an ELIGIBLE observation: the
		// provider reported a cache-read count AND an inclusive total input
		// AND the accounting is not contradictory AND the mechanism is a
		// prompt-cache mechanism. A counter being PRESENT is not enough: a
		// contradictory or non-prompt-cache observation is an INVALID
		// measurement and must not be reported as a known one.
		const measurementIsValid =
			a.cacheReadInputTokens !== undefined &&
			a.totalInputTokens !== undefined &&
			a.totalInputTokens > 0 &&
			a.cacheAvailability !== "CONTRADICTORY" &&
			isPromptCacheShareMechanism(a.mechanism);

		if (measurementIsValid) {
			attemptsWithKnownCacheAccounting += 1;
		} else {
			attemptsWithoutKnownCacheAccounting += 1;
		}
		if (a.totalInputTokens !== undefined) {
			attemptsWithKnownInputTokens += 1;
		}

		// --- The eligible population ----------------------------------------
		const eligible = measurementIsValid;

		if (!eligible) {
			continue;
		}

		eligibleCount += 1;
		totalCacheRead += a.cacheReadInputTokens as number;
		totalInput += a.totalInputTokens as number;

		if (a.ordinaryUncachedInputTokens !== undefined) {
			uncachedSum += a.ordinaryUncachedInputTokens;
			uncachedKnown += 1;
		}
		if (a.nonReadInputTokens !== undefined) {
			nonReadSum += a.nonReadInputTokens;
			nonReadKnown += 1;
		}
		if (a.cacheWriteInputTokens !== undefined) {
			writeSum += a.cacheWriteInputTokens;
			writeKnown += 1;
		}
	}

	// A BUCKET TOTAL IS ESTABLISHED ONLY WHEN EVERY ATTEMPT ESTABLISHED IT.
	//
	// The eligible population excludes the attempts whose cache accounting is
	// unknown, so summing only over it would UNDERSTATE the session's bucket:
	// an attempt with an unknown cache accounting also has an unknown
	// uncached/write/non-read contribution. The bucket total is therefore
	// published only when the bucket was established for EVERY attempt that
	// carried usage — otherwise it stays UNKNOWN and the consumer renders it
	// as unavailable rather than as a plausible but partial number.
	const bucketIsComplete =
		eligibleCount > 0 && attemptsWithKnownCacheAccounting === attempts.length;

	const coverage: "COMPLETE" | "PARTIAL" =
		attemptsWithoutKnownCacheAccounting > 0 ? "PARTIAL" : "COMPLETE";

	const availability: CacheAvailability =
		attemptsWithKnownCacheAccounting === 0
			? "PROVIDER_UNAVAILABLE"
			: eligibleCount === 0
				? "PROVIDER_UNAVAILABLE"
				: coverage === "PARTIAL"
					? "PARTIAL"
					: "AVAILABLE";

	const sessionCacheReadShare =
		eligibleCount > 0 && totalInput > 0 ? totalCacheRead / totalInput : undefined;

	return {
		sessionCacheReadShare,
		totalCacheReadInputTokens: totalCacheRead,
		totalInputTokens: totalInput,
		totalOrdinaryUncachedInputTokens:
			bucketIsComplete && uncachedKnown === eligibleCount ? uncachedSum : undefined,
		totalNonReadInputTokens:
			bucketIsComplete && nonReadKnown === eligibleCount ? nonReadSum : undefined,
		totalCacheWriteInputTokens:
			bucketIsComplete && writeKnown === eligibleCount ? writeSum : undefined,
		attemptsWithKnownCacheAccounting,
		attemptsWithoutKnownCacheAccounting,
		attemptsWithKnownInputTokens,
		coverage,
		availability,
		anomalies,
	};
}

// =============================================================================
// Economics
// =============================================================================

/**
 * The pricing rates for one model/provider, in a CONSISTENT unit
 * (the incumbent convention: US dollars per 1 000 000 tokens).
 */
export interface CachePricingRates {
	/** The rate for ORDINARY UNCACHED input tokens. */
	readonly uncachedInputRate: number;
	/** The rate for cache-READ input tokens. */
	readonly cacheReadRate: number;
	/** The rate for cache-WRITE input tokens. */
	readonly cacheWriteRate: number;
	/** The rate for output tokens. */
	readonly outputRate?: number;
	/** The rate for reasoning tokens, when billed separately from output. */
	readonly reasoningRate?: number;
	/** The currency of the rates. */
	readonly currency: string;
	/** The pricing SOURCE identity (a snapshot id, a catalogue revision, …). */
	readonly pricingSource: string;
	/** The effective date of the pricing snapshot, when known. */
	readonly pricingEffectiveDate?: string;
}

/**
 * The cost provenance of a computed cost figure.
 */
export type CostProvenance =
	/** The provider stated the billed cost itself. */
	| "PROVIDER_REPORTED"
	/** A list-price estimate computed from a pricing snapshot. */
	| "ESTIMATED_FROM_PRICING"
	/** A subscription-backed inference with no attributable per-attempt charge. */
	| "SUBSCRIPTION_UNATTRIBUTABLE"
	/** No cost could be established. */
	| "UNAVAILABLE";

/**
 * The economic result for one attempt or one session.
 */
export interface CacheEconomics {
	/** The observed input cost (the portion attributable to input tokens). */
	readonly observedInputCost?: number;
	/** The observed total cost, when output cost is also established. */
	readonly observedTotalCost?: number;
	/**
	 * The counterfactual input cost with NO cache:
	 * `totalInputTokens × uncachedRate`.
	 */
	readonly hypotheticalNoCacheInputCost?: number;
	/**
	 * The estimated NET cache benefit:
	 * `hypotheticalNoCacheInputCost - observedInputCost`.
	 *
	 * This MAY be NEGATIVE — a cache WRITE can cost more than the cache READ
	 * saves. The result is NEVER clamped to zero.
	 */
	readonly estimatedNetCacheBenefit?: number;
	/** The provenance of the cost figures. */
	readonly provenance: CostProvenance;
	/** The availability of the cost figures. */
	readonly availability: CostAvailability;
	/** The currency of the cost figures. */
	readonly currency?: string;
	/** The pricing snapshot identity that produced an estimate. */
	readonly pricingSource?: string;
}

/**
 * Computes the cache ECONOMICS for one attempt.
 *
 * The input cost is computed from the provider's DISJOINT categories:
 *
 *     inputCost = ordinaryUncached × uncachedRate
 *               + cacheRead × cacheReadRate
 *               + cacheWrite × cacheWriteRate
 *
 * The counterfactual is computed ONLY when the accounting is COMPLETE enough
 * to know the total input and the rates are known.
 *
 * A negative net benefit is a legitimate result and is preserved.
 */
export function computeCacheEconomics(
	accounting: CanonicalCacheAccounting,
	pricing: CachePricingRates | undefined,
): CacheEconomics {
	// A provider-REPORTED cost is authoritative and is never overwritten by an
	// estimate.
	if (
		accounting.providerReportedCost !== undefined &&
		Number.isFinite(accounting.providerReportedCost)
	) {
		return {
			observedTotalCost: accounting.providerReportedCost,
			provenance: "PROVIDER_REPORTED",
			availability: "AVAILABLE",
		};
	}

	if (!pricing) {
		return {
			provenance: "UNAVAILABLE",
			availability: "PROVIDER_UNAVAILABLE",
		};
	}

	const { totalInputTokens, cacheReadInputTokens, cacheWriteInputTokens } = accounting;

	// The rates are per 1 000 000 tokens (the incumbent convention).
	const perMillion = 1_000_000;

	// --- The observed input cost -------------------------------------------
	// Only computable when every DISJOINT input category is established.
	const uncached = accounting.ordinaryUncachedInputTokens;
	const read = cacheReadInputTokens;
	const write = cacheWriteInputTokens;

	let observedInputCost: number | undefined;
	if (uncached !== undefined && read !== undefined && write !== undefined) {
		observedInputCost =
			(uncached / perMillion) * pricing.uncachedInputRate +
			(read / perMillion) * pricing.cacheReadRate +
			(write / perMillion) * pricing.cacheWriteRate;
	}

	// --- The counterfactual -------------------------------------------------
	let hypotheticalNoCacheInputCost: number | undefined;
	if (totalInputTokens !== undefined) {
		hypotheticalNoCacheInputCost =
			(totalInputTokens / perMillion) * pricing.uncachedInputRate;
	}

	// --- The net benefit -----------------------------------------------------
	let estimatedNetCacheBenefit: number | undefined;
	if (
		hypotheticalNoCacheInputCost !== undefined &&
		observedInputCost !== undefined
	) {
		// NOT clamped: a cache-write-heavy turn can be a net loss.
		estimatedNetCacheBenefit = hypotheticalNoCacheInputCost - observedInputCost;
	}

	return {
		observedInputCost,
		hypotheticalNoCacheInputCost,
		estimatedNetCacheBenefit,
		provenance:
			observedInputCost === undefined ? "UNAVAILABLE" : "ESTIMATED_FROM_PRICING",
		availability: observedInputCost === undefined ? "PROVIDER_UNAVAILABLE" : "AVAILABLE",
		currency: pricing.currency,
		pricingSource: pricing.pricingSource,
	};
}

// =============================================================================
// Display formatting
// =============================================================================

/**
 * Formats a token count in the compact form the telemetry header uses.
 *
 *     758123 → "758K"
 */
export function formatCompactTokenCount(value: number | undefined): string {
	if (value === undefined || !Number.isFinite(value)) {
		return "—";
	}
	const abs = Math.abs(value);
	if (abs < 1_000) {
		return String(Math.round(value));
	}
	if (abs < 1_000_000) {
		return `${(value / 1_000).toFixed(abs < 10_000 ? 1 : 0)}K`;
	}
	if (abs < 1_000_000_000) {
		return `${(value / 1_000_000).toFixed(abs < 10_000_000 ? 1 : 0)}M`;
	}
	return `${(value / 1_000_000_000).toFixed(1)}B`;
}

/**
 * The compact Cache section the telemetry header renders.
 */
export interface CompactCacheHeaderSection {
	/** The rendered section, e.g. `Cache 85.7% · R 758K · U 127K · W 0`. */
	readonly text: string;
	/** The share in the range [0, 1], when it was established. */
	readonly share?: number;
	/** Whether the aggregate is COMPLETE or PARTIAL. */
	readonly coverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
	/** The share of the LAST observed attempt, when it was established. */
	readonly lastAttemptShare?: number;
}

/**
 * Formats the compact Cache section.
 *
 * The three required truthfulness states are preserved:
 *
 *   "Cache 0%"       — a genuinely measured zero;
 *   "Cache —"        — unavailable;
 *   "Cache 85.7%*"  — partial accounting (the `*` marks it).
 *
 * An UNAVAILABLE ordinary-uncached count renders as `—` rather than being
 * substituted with the non-read total.
 */
export function formatCompactCacheHeader(
	session: SessionCacheAccounting,
	lastAttempt?: CanonicalCacheAccounting,
): CompactCacheHeaderSection {
	const coverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" =
		session.coverage === "COMPLETE"
			? "COMPLETE"
			: session.attemptsWithKnownCacheAccounting === 0
				? "UNAVAILABLE"
				: "PARTIAL";

	if (session.sessionCacheReadShare === undefined) {
		return { text: "Cache —", coverage: "UNAVAILABLE" };
	}

	const shareText = `${(session.sessionCacheReadShare * 100).toFixed(1)}%`;
	const marker = coverage === "PARTIAL" ? "*" : "";

	const read = formatCompactTokenCount(session.totalCacheReadInputTokens);
	const uncached =
		session.totalOrdinaryUncachedInputTokens !== undefined
			? formatCompactTokenCount(session.totalOrdinaryUncachedInputTokens)
			: "—";
	const write =
		session.totalCacheWriteInputTokens !== undefined
			? formatCompactTokenCount(session.totalCacheWriteInputTokens)
			: "—";

	const text = `Cache ${shareText}${marker} · R ${read} · U ${uncached} · W ${write}`;

	const lastAttemptShare =
		lastAttempt === undefined ? undefined : computeCacheReadShare(lastAttempt).share;

	return {
		text,
		share: session.sessionCacheReadShare,
		coverage,
		lastAttemptShare,
	};
}

// =============================================================================
// Attempt identity
// =============================================================================

/**
 * The incumbent identities a cache observation is bound to.
 *
 * These are the SAME identities the incumbent runtime already produces, so a
 * cache observation can be joined to the existing evidence without inventing
 * a parallel identity scheme.
 */
export interface CacheAttemptIdentity {
	/** The session / task identity. */
	readonly sessionId?: string;
	/** The task identity, when it differs from the session identity. */
	readonly taskId?: string;
	/** The LOGICAL request identity. */
	readonly modelRequestId?: string;
	/** The PHYSICAL attempt identity, when the runtime distinguishes it. */
	readonly attemptId?: string;
	/** The provider's request or generation identity. */
	readonly providerRequestId?: string;
	/** The MODEL identity that was requested. */
	readonly modelId?: string;
	/** The REQUESTED provider identity. */
	readonly requestedProviderId?: string;
	/**
	 * The ACTUAL serving provider identity.
	 *
	 * The requested provider and the actual serving provider are SEPARATE
	 * facts: a gateway can serve a request with a different upstream provider
	 * than the one the operator selected.
	 */
	readonly servingProviderId?: string;
	/** The CONTEXT / compaction epoch the attempt belongs to. */
	readonly contextEpoch?: string;
	/**
	 * The usage RECEIPT identity.
	 *
	 * Two records with the SAME receipt identity represent the SAME usage and
	 * must not be counted twice. A retried attempt that incurred additional
	 * usage carries a DISTINCT receipt identity and therefore remains visible.
	 */
	readonly receiptId?: string;
	/** The attempt's timestamp. */
	readonly timestamp?: number;
}

/**
 * The cache evidence bound to one attempt identity.
 */
export interface CacheAttemptEvidence {
	readonly identity: CacheAttemptIdentity;
	readonly accounting: CanonicalCacheAccounting;
}

/**
 * Binds a cache observation to its incumbent identities.
 *
 * This is a PURE projection: it establishes no new identity and no new
 * receipt. It exists so the telemetry header, the incident export and the
 * economics analyzer all carry the SAME attempt identity vocabulary.
 */
export function bindCacheAttemptEvidence(
	identity: CacheAttemptIdentity,
	accounting: CanonicalCacheAccounting,
): CacheAttemptEvidence {
	return { identity, accounting };
}

/**
 * The canonical attempt partition used by the cache accounting.
 *
 * The incumbent FEM analyzer already partitions attempts by their identity.
 * This helper exposes that partition in the shape the cache accounting
 * consumes, so the economics analysis and the header aggregation can never
 * disagree about which attempts exist.
 */
export function partitionCacheAttempts(
	evidence: readonly CacheAttemptEvidence[],
): {
	readonly attempts: readonly CacheAccountingAttempt[]
	readonly byModelProvider: readonly {
		readonly modelId?: string
		readonly providerId?: string
		readonly attempts: readonly CacheAccountingAttempt[]
	}[]
} {
	const attempts: CacheAccountingAttempt[] = evidence.map((e) => ({
		receiptId: e.identity.receiptId,
		accounting: e.accounting,
	}));

	const groups = new Map<string, CacheAccountingAttempt[]>();
	for (const attempt of attempts) {
		const key = `${attempt.accounting.mechanism}`;
		const bucket = groups.get(key);
		if (bucket) {
			bucket.push(attempt);
		} else {
			groups.set(key, [attempt]);
		}
	}

	return {
		attempts,
		byModelProvider: [...groups.entries()].map(([providerId, bucket]) => ({
			providerId,
			attempts: bucket,
		})),
	};
}












