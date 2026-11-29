/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The types of the OFFLINE PCK / cache-reuse / compaction-latency
 * correlator.
 *
 * ## What this module is
 *
 * It is the DATA CONTRACT of an offline analyzer. It consumes the
 * artifacts the EXISTING production instrumentation already writes and
 * emits one correlation receipt per compaction decision.
 *
 * ## What this module is NOT
 *
 * It is not a capture subsystem, not a telemetry framework, and not a
 * production code path. Nothing here is imported by production code.
 *
 * ## The evidence discipline
 *
 * Every field that a capture cannot establish is ABSENT, and every
 * derived quantity that would require an absent measurement is REFUSED
 * rather than defaulted:
 *
 *   - a missing cache measurement is NEVER a zero;
 *   - a missing token total NEVER yields a reuse ratio;
 *   - a missing engine-prefill measurement is NEVER derived from a
 *     total request duration;
 *   - an ambiguous join is REJECTED, not resolved by taking the first
 *     matching record.
 *
 * These are stated as explicit classifications so a reader can tell
 * "measured zero" from "not observed".
 */

/**
 * The marker for an observation the artifacts do not contain.
 *
 * It matches the convention the existing Round C capture uses
 * (`UNAVAILABLE_FROM_TRACE` in
 * `apps/vscode/src/sdk/roundc-latency-trace-runtime.ts`), so a reader
 * learns the vocabulary once.
 */
export const UNAVAILABLE_FROM_TRACE = "UNAVAILABLE_FROM_TRACE" as const;

/** The marker for a classification the capture did not establish. */
export const CAPTURE_INSUFFICIENT = "CAPTURE_INSUFFICIENT" as const;

/**
 * The evidence kind of a correlation record.
 *
 * A SYNTHETIC record is produced from a fixture. It proves that the
 * ANALYZER behaves; it never proves anything about a live run.
 */
export type CorrelationEvidenceKind = "LIVE" | "SYNTHETIC" | "STRUCTURAL";

/**
 * The PCK ROUTE an attempt took.
 *
 * `b_prime` is the prefix-preserving route. `legacy` is the fallback.
 */
export type PckRoute = "b_prime" | "legacy";

/**
 * The token accounting a capture established.
 *
 * The distinction matters because the reuse ratio is only derivable
 * when the DENOMINATOR's semantics are known: some providers report an
 * input count that INCLUDES cached tokens, others report an input count
 * that EXCLUDES them. A ratio computed across an unknown semantics is
 * a fabricated number.
 */
export type TokenAccountingSemantics =
	/** The reported input count already includes the cached tokens. */
	| "input-includes-cache"
	/** The reported input count EXCLUDES the cached tokens. */
	| "input-excludes-cache"
	/** The artifacts do not establish which semantics apply. */
	| "unavailable";

/**
 * ONE physical provider request, as the artifacts describe it.
 *
 * A physical request is an actual dispatch. A logical request may
 * cover several of them (a retry re-dials the same logical request).
 */
export interface PhysicalRequestObservation {
	/** The PHYSICAL attempt identity. Unique per dispatched request. */
	readonly physicalRequestId: string;
	/** The LOGICAL request identity this attempt belongs to. */
	readonly logicalRequestId?: string;
	/** The preparation identity, when the artifact carries one. */
	readonly preparationRequestId?: string;
	/** The session the request belongs to. */
	readonly sessionId?: string;
	/** The run cohort the request belongs to. */
	readonly runCohortId?: string;
	/** The provider. */
	readonly providerId?: string;
	/** The model. */
	readonly modelId?: string;
	/** The iteration, when the artifact carries one. */
	readonly iteration?: number;
	/** The observed wall-clock instant of the request. */
	readonly observedAt?: string;
	/** The request's own measured duration, when the artifact has one. */
	readonly durationMs?: number;
	/** The request's total input tokens, as the provider reported them. */
	readonly inputTokens?: number;
	/** The CACHE-READ tokens the provider reported. */
	readonly cacheReadTokens?: number;
	/** The CACHE-WRITE tokens the provider reported. */
	readonly cacheWriteTokens?: number;
	/** The accounting semantics of `inputTokens`. */
	readonly accountingSemantics?: TokenAccountingSemantics;
	/** Whether this request is a PCK auxiliary request. */
	readonly purpose?: "ordinary" | "pck";
	/** The route, for a PCK auxiliary request. */
	readonly route?: PckRoute;
	/** The number of physical attempts the logical request made. */
	readonly physicalAttemptCount?: number;
	/** Whether the artifact establishes a native ENGINE prefill duration. */
	readonly enginePrefillDurationMs?: number;
	/**
	 * The COMPACTION DECISION this request belongs to.
	 *
	 * It is present for a PCK auxiliary request, whose capture carries
	 * the identity of the decision that ORIGINATED the attempt.
	 */
	readonly decisionId?: string;
	/**
	 * The request's START instant, on the common clock.
	 *
	 * It is the instant the request was DISPATCHED, so an interval can
	 * be derived from it and its duration. A request without a start
	 * instant cannot be placed on the clock at all.
	 */
	readonly startedAt?: string;
	/**
	 * The PREFIX identity of the request, when the capture established
	 * one.
	 *
	 * Two requests with the SAME prefix fingerprint belong to the same
	 * CACHE DOMAIN — that is what makes a cache donor ESTABLISHED by
	 * identity rather than inferred by ordering.
	 */
	readonly prefixFingerprint?: string;
}

/**
 * ONE compaction decision, as the artifacts describe it.
 */
export interface CompactionDecisionObservation {
	/** The DECISION identity. Unique per decision. */
	readonly decisionId: string;
	/** The session the decision belongs to. */
	readonly sessionId?: string;
	/** The run cohort the decision belongs to. */
	readonly runCohortId?: string;
	/**
	 * The PREPARATION identity of the request being prepared when the
	 * decision was taken.
	 *
	 * It is NOT the cache donor: it names the logical parent request,
	 * not the physical request that populated the cache.
	 */
	readonly preparationRequestId?: string;
	/** The provider in effect. */
	readonly providerId?: string;
	/** The model in effect. */
	readonly modelId?: string;
	/** The resolved inference policy in effect. */
	readonly inferencePolicyId?: string;
	/** The observed instant of the decision. */
	readonly observedAt?: string;
	/** The iteration the decision belongs to. */
	readonly iteration?: number;
	/** The compaction EXECUTION span's duration, when measured. */
	readonly executionSpanMs?: number;
	/**
	 * The compaction EXECUTION span's START instant, on the common clock.
	 *
	 * Together with the span's duration it defines the compaction's
	 * interval, which is what a PCK attempt's contribution is measured
	 * against.
	 */
	readonly executionStartedAt?: string;
	/**
	 * The PCK LOGICAL request identity the capture established for this
	 * decision.
	 */
	readonly pckLogicalRequestId?: string;
	/**
	 * The eligibility reason the route selection established.
	 */
	readonly eligibilityReason?: string;
	/**
	 * The ROUTE the selection actually chose.
	 *
	 * It is the ACTUAL selected route, not the route an operator
	 * enabled.
	 */
	readonly selectedRoute?: PckRoute;
	/** Whether the artifact establishes that compaction really ran. */
	readonly executionObserved?: boolean;
	/** The extraction outcome the attempt reported. */
	readonly extractionOutcome?: "accepted" | "rejected" | "failed";
	/** The number of records the publication gate ADMITTED. */
	readonly gateAdmittedRecordCount?: number;
	/** The number of records PROJECTED into the compacted transcript. */
	readonly projectedRecordCount?: number;
	/** The number of records COMMITTED into the persisted transcript. */
	readonly committedRecordCount?: number;
}

/**
 * The token accounting of ONE request, as the correlator established it.
 *
 * A missing measurement stays ABSENT. It is never reported as zero.
 */
export interface TokenAccounting {
	/** The NORMALIZED total input tokens, when the semantics allow it. */
	readonly totalInputTokens?: number;
	/** The CACHE-READ tokens, as reported. */
	readonly cacheReadTokens?: number;
	/** The CACHE-WRITE tokens, as reported. */
	readonly cacheWriteTokens?: number;
	/** The UNCACHED input tokens, when the semantics allow it. */
	readonly uncachedInputTokens?: number;
	/**
	 * The CACHE-REUSE RATIO.
	 *
	 * ABSENT when the ratio is not derivable. It is absent when a
	 * cache measurement is missing AND when the token-accounting
	 * semantics are unknown — in both cases a number would be
	 * fabricated.
	 */
	readonly cacheReuseRatio?: number;
	/** The accounting semantics the derivation used. */
	readonly accountingSemantics: TokenAccountingSemantics;
}

/**
 * The identity of a request the correlator could establish.
 */
export interface RequestIdentity {
	/** The PHYSICAL attempt identity. */
	readonly physicalRequestId: string;
	/** The LOGICAL request identity, when established. */
	readonly logicalRequestId?: string;
	/** The preparation identity, when established. */
	readonly preparationRequestId?: string;
	/** The session, when established. */
	readonly sessionId?: string;
	/** The provider, when established. */
	readonly providerId?: string;
	/** The model, when established. */
	readonly modelId?: string;
	/** The observed instant, when established. */
	readonly observedAt?: string;
	/** The request's own measured duration, when established. */
	readonly durationMs?: number;
	/** The request's token accounting. */
	readonly tokens: TokenAccounting;
}

/**
 * ONE PCK physical attempt within a decision.
 */
export interface PckAttemptRecord {
	/** The PHYSICAL attempt identity. */
	readonly physicalRequestId: string;
	/** The LOGICAL PCK request identity. */
	readonly logicalRequestId?: string;
	/** The route this attempt took. */
	readonly route?: PckRoute;
	/** The eligibility reason, when the capture established one. */
	readonly eligibilityReason?: string;
	/** The attempt's own measured duration. */
	readonly durationMs?: number;
	/** The attempt's token accounting. */
	readonly tokens: TokenAccounting;
	/** Whether a native ENGINE prefill duration was established. */
	readonly enginePrefillDurationMs?: number;
	/**
	 * The PREFIX identity of the attempt, when the capture established
	 * one.
	 *
	 * It is what allows a cache donor to be ESTABLISHED by identity
	 * rather than inferred by ordering.
	 */
	readonly prefixFingerprint?: string;
	/** The attempt's START instant, on the common clock. */
	readonly startedAt?: string;
}

/**
 * How the correlator established the cache DONOR for a reuse.
 *
 * `established` means the artifacts identified the donor by identity.
 * `inferred` means the donor was only narrowed by ordering, which is
 * NOT causal identity. `unavailable` means no donor could be named.
 */
export type CacheDonorBasis = "established" | "inferred" | "unavailable";

/**
 * The cache donor the correlator identified.
 */
export interface CacheDonorRecord {
	/** The donor request's identity, when one was named. */
	readonly request?: RequestIdentity;
	/** How the donor was established. */
	readonly basis: CacheDonorBasis;
	/** Why the basis is what it is. */
	readonly reason: string;
}

/**
 * The attribution of a PCK attempt's duration to the compaction's
 * CRITICAL PATH.
 */
export interface CriticalPathAttribution {
	/** The measured attempt duration, when the capture established one. */
	readonly attemptDurationMs?: number;
	/**
	 * The duration EXCLUSIVELY attributable to the compaction's
	 * critical path.
	 *
	 * ABSENT when the artifacts cannot establish exclusivity — for
	 * example when the attempt's interval OVERLAPS another measured
	 * interval, in which case subtracting durations blindly would
	 * invent a number.
	 */
	readonly exclusiveCriticalPathMs?: number;
	/** Whether the artifacts establish an exclusive attribution. */
	readonly exclusive: boolean;
	/** The reason for the attribution (or for its refusal). */
	readonly reason: string;
}

/**
 * The EXPLICIT missing-observation classifications for one decision.
 *
 * Each entry names an observation the artifacts did not establish and
 * the classification the correlator assigned to it.
 */
export interface MissingObservation {
	/** What was not established. */
	readonly observation: string;
	/** The classification assigned to it. */
	readonly classification:
		| typeof UNAVAILABLE_FROM_TRACE
		| typeof CAPTURE_INSUFFICIENT;
	/** Why the observation is missing. */
	readonly reason: string;
}

/**
 * The correlation receipt for ONE compaction decision.
 */
export interface CompactionCorrelationRecord {
	/** The evidence kind of this record. */
	readonly evidenceKind: CorrelationEvidenceKind;
	/** The run cohort identity. */
	readonly runCohortId?: string;
	/** The session identity. */
	readonly sessionId?: string;
	/** The compaction decision identity. */
	readonly decisionId: string;
	/** The preparation identity of the request being prepared. */
	readonly preparationRequestId?: string;
	/** The provider in effect. */
	readonly providerId?: string;
	/** The model in effect. */
	readonly modelId?: string;
	/** The resolved inference policy in effect. */
	readonly inferencePolicyId?: string;
	/** Whether PCK actually executed for this decision. */
	readonly pckExecuted: boolean;
	/** The PCK logical request identity. */
	readonly pckLogicalRequestId?: string;
	/** Every PCK physical attempt. */
	readonly pckAttempts: readonly PckAttemptRecord[];
	/** The ACTUAL selected route. */
	readonly selectedRoute?: PckRoute;
	/** The eligibility reason the capture established. */
	readonly eligibilityReason?: string;
	/** The relevant PRECEDING physical request, when one was identified. */
	readonly precedingPhysicalRequest?: RequestIdentity;
	/** The POST-COMPACTION ordinary request, when one was identified. */
	readonly postCompactionRequest?: RequestIdentity;
	/** The cache donor the correlator identified. */
	readonly cacheDonor: CacheDonorRecord;
	/** The compaction's EXECUTION span duration, when measured. */
	readonly compactionExecutionSpanMs?: number;
	/** The critical-path attribution of the PCK attempt. */
	readonly criticalPath: CriticalPathAttribution;
	/** The extraction outcome. */
	readonly extractionOutcome?: "accepted" | "rejected" | "failed";
	/** The number of records the publication gate ADMITTED. */
	readonly gateAdmittedRecordCount?: number;
	/** The number of records PROJECTED into the compacted transcript. */
	readonly projectedRecordCount?: number;
	/** The number of records COMMITTED into the persisted transcript. */
	readonly committedRecordCount?: number;
	/** The explicit missing-observation classifications. */
	readonly missingObservations: readonly MissingObservation[];
}

/**
 * The COMPLETE correlator receipt.
 */
export interface CorrelationReceipt {
	/** The receipt schema version. */
	readonly schemaVersion: number;
	/** The evidence kind of the whole receipt. */
	readonly evidenceKind: CorrelationEvidenceKind;
	/** The correlator's own identity. */
	readonly correlatorId: string;
	/** The number of decisions the receipt covers. */
	readonly decisionCount: number;
	/** The per-decision correlation records. */
	readonly records: readonly CompactionCorrelationRecord[];
}
