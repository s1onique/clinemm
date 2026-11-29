/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The DATA CONTRACT of the OFFLINE PCK / cache-reuse / compaction-latency
 * correlator.
 *
 * It consumes the artifacts the EXISTING production instrumentation
 * already writes and emits one correlation receipt per compaction
 * decision. It is NOT a capture subsystem and is NOT imported by
 * production code.
 *
 * ## The evidence discipline
 *
 *   - a missing cache measurement is NEVER a zero;
 *   - a missing token total NEVER yields a reuse ratio;
 *   - a missing engine-prefill measurement is NEVER derived from a
 *     total request duration;
 *   - an ambiguous join is REJECTED, not resolved by taking the first
 *     matching record;
 *   - an ABSENCE of an observation is NEVER evidence of non-execution.
 */

/** The marker for an observation the artifacts do not contain. */
export const UNAVAILABLE_FROM_TRACE = "UNAVAILABLE_FROM_TRACE" as const;

/** The marker for a classification the capture did not establish. */
export const CAPTURE_INSUFFICIENT = "CAPTURE_INSUFFICIENT" as const;

/**
 * The evidence kind of a correlation record.
 *
 * UNVERIFIED is the SAFE DEFAULT: it is what a bundle gets when its
 * provenance was not established by an operator-supplied manifest. A
 * bundle is LIVE only when the operator established a source-bound
 * capture receipt for it.
 */
export type CorrelationEvidenceKind =
	| "LIVE"
	| "SYNTHETIC"
	| "STRUCTURAL"
	| "UNVERIFIED";

/** The PCK ROUTE an attempt took. */
export type PckRoute = "b_prime" | "legacy";

/**
 * The token accounting a capture established.
 *
 * The distinction matters because the reuse ratio is only derivable
 * when the DENOMINATOR's semantics are known.
 */
export type TokenAccountingSemantics =
	/** The reported input count already includes the cached tokens. */
	| "input-includes-cache"
	/** The reported input count EXCLUDES the cached tokens. */
	| "input-excludes-cache"
	/** The artifacts do not establish which semantics apply. */
	| "unavailable";

/**
 * The SCOPE of a recorded token measurement.
 *
 * The usage-observability capture states the scope explicitly, because
 * a turn aggregate must never be read as one physical request's usage.
 */
export type TokenAccountingScope =
	| "physical-attempt"
	| "turn-aggregate"
	| "served-occupancy"
	| "normalized"
	| "unknown";

/**
 * The COMPACTION EXECUTION status the artifacts establish.
 *
 *   - `observed` — a compaction EXECUTION span was measured;
 *   - `ineligible` — the policy evaluated the eligibility and did NOT
 *     compact;
 *   - `unavailable` — nothing established either. This is the ABSENCE
 *     of evidence and is NEVER reported as "did not happen".
 */
export type CompactionExecutionStatus =
	| "observed"
	| "ineligible"
	| "unavailable";

/**
 * The PCK EXECUTION status the artifacts establish.
 *
 * `unavailable` means NO PCK physical attempt was OBSERVED. It does
 * NOT mean PCK did not run.
 */
export type PckExecutionStatus = "observed" | "unavailable";

/**
 * The IDENTITY BOUNDARY an observation was recorded at.
 *
 * `transport-attempt` — the observation carries the transport's own
 * per-attempt identity.
 *
 * `logical-request` — the observation carries only the LOGICAL request
 * identity, because the capture mints no per-attempt identity. A
 * physical identity is NEVER synthesized from a logical identity and an
 * attempt count.
 */
export type IdentityBoundary = "transport-attempt" | "logical-request";

/**
 * A RAW measurement that was REJECTED.
 *
 * An invalid value is preserved separately from the admitted
 * accounting: it is never silently coerced into a usable number.
 */
export interface InvalidMeasurement {
	/** The field the value came from. */
	readonly field: string;
	/** The RAW value, as captured. */
	readonly value: number;
	/** Why it was not admitted. */
	readonly reason: string;
}

/**
 * ONE physical provider request, as the artifacts describe it.
 */
export interface PhysicalRequestObservation {
	/** The PHYSICAL attempt identity, or the LOGICAL boundary id. */
	readonly physicalRequestId: string;
	/** The boundary the observation was recorded at. */
	readonly identityBoundary: IdentityBoundary;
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
	/**
	 * The CAPTURE instant of the record.
	 *
	 * For the PCK prefix capture this is the instant the capture record
	 * was WRITTEN — the durable-commit boundary — NOT the attempt's
	 * dispatch instant.
	 */
	readonly capturedAt?: string;
	/**
	 * The request's DISPATCH instant, on the common clock.
	 *
	 * Present only when an artifact established the instant the request
	 * was actually dispatched. A capture instant is NOT a dispatch
	 * instant.
	 */
	readonly startedAt?: string;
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
	/** The SCOPE of the recorded usage. */
	readonly usageScope?: TokenAccountingScope;
	/** The RAW measurements that were rejected. */
	readonly invalidMeasurements?: readonly InvalidMeasurement[];
	/** Whether this request is a PCK auxiliary request. */
	readonly purpose?: "ordinary" | "pck";
	/** The route, for a PCK auxiliary request. */
	readonly route?: PckRoute;
	/** The number of physical attempts the logical request made. */
	readonly physicalAttemptCount?: number;
	/** Whether the artifact establishes a native ENGINE prefill duration. */
	readonly enginePrefillDurationMs?: number;
	/** The COMPACTION DECISION this request belongs to. */
	readonly decisionId?: string;
	/**
	 * The PREFIX identity of the request, when the capture established
	 * one.
	 *
	 * A matching fingerprint establishes PREFIX COMPATIBILITY only. It
	 * is NOT a proven cache donor.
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
	 * decision was taken. It is NOT the cache donor.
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
	/** The compaction EXECUTION span's START instant. */
	readonly executionStartedAt?: string;
	/** The EXECUTION status the artifacts establish for this decision. */
	readonly executionStatus: CompactionExecutionStatus;
	/** The PCK LOGICAL request identity the capture established. */
	readonly pckLogicalRequestId?: string;
	/** The eligibility reason the route selection established. */
	readonly eligibilityReason?: string;
	/** The ACTUAL selected route, not the route an operator enabled. */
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
	 * ABSENT when the ratio is not derivable: when a cache measurement
	 * is missing, and when the token-accounting semantics are unknown.
	 */
	readonly cacheReuseRatio?: number;
	/** The accounting semantics the derivation used. */
	readonly accountingSemantics: TokenAccountingSemantics;
	/** The SCOPE of the admitted measurement. */
	readonly scope?: TokenAccountingScope;
	/** The RAW measurements that were rejected. */
	readonly invalidMeasurements?: readonly InvalidMeasurement[];
}

/** The identity of a request the correlator could establish. */
export interface RequestIdentity {
	/** The PHYSICAL attempt identity, or the LOGICAL boundary id. */
	readonly physicalRequestId: string;
	/** The boundary the identity was recorded at. */
	readonly identityBoundary: IdentityBoundary;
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

/** ONE PCK physical attempt within a decision. */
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
	 * one. A matching fingerprint establishes PREFIX COMPATIBILITY only.
	 */
	readonly prefixFingerprint?: string;
	/**
	 * The attempt's DISPATCH instant, on the common clock.
	 *
	 * ABSENT unless an artifact established the dispatch instant.
	 */
	readonly startedAt?: string;
}

/**
 * How the correlator established the cache DONOR for a reuse.
 *
 * `established` means NATIVE ENGINE evidence identified the donor.
 * `inferred` means the donor was only narrowed by ordering or by a
 * prefix fingerprint, which is NOT causal identity.
 */
export type CacheDonorBasis = "established" | "inferred" | "unavailable";

/** The cache donor the correlator identified. */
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
 *
 * ## The conservatism
 *
 * The attribution is NEVER exclusive. An interval OVERLAP does not
 * establish that the shared time belongs to one participant, so the
 * overlap is reported as an intersection measurement and the
 * attribution is explicitly non-exclusive.
 */
export interface CriticalPathAttribution {
	/** The measured attempt duration, when the capture established one. */
	readonly attemptDurationMs?: number;
	/** The compaction's measured EXECUTION span, when established. */
	readonly compactionExecutionSpanMs?: number;
	/**
	 * The INTERSECTION of the attempt's interval and the compaction's
	 * execution interval, in milliseconds.
	 *
	 * Present ONLY when both boundaries are established. It is a
	 * NON-EXCLUSIVE measurement.
	 */
	readonly intervalOverlapMs?: number;
	/**
	 * Whether an exclusive attribution was established.
	 *
	 * It is ALWAYS false: the artifacts cannot establish exclusivity.
	 */
	readonly exclusive: false;
	/** The reason for the attribution (or for its refusal). */
	readonly reason: string;
}

/**
 * The ATTEMPT POPULATION, conserved as three separate quantities.
 *
 * The declared cardinality, the observed unique attempt population and
 * the missing coverage are reported SEPARATELY: a missing attempt is
 * never invented.
 */
export interface AttemptPopulation {
	/** The cardinality the capture DECLARED, when it declared one. */
	readonly declaredAttemptCount?: number;
	/** The number of UNIQUE attempts actually observed. */
	readonly observedUniqueAttemptCount: number;
	/** The declared attempts the artifacts did not show. */
	readonly missingAttemptCount?: number;
	/** Whether the observed population covers the declared one. */
	readonly coverageComplete: boolean;
	/** Why the population reads the way it does. */
	readonly note: string;
}

/** The EXPLICIT missing-observation classifications for one decision. */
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
 * The qualification of the INPUT BUNDLE the receipt was computed from.
 *
 * It travels with the receipt so a reader can tell a complete
 * correlation claim from a partial one, and so the loader's read and
 * parse failures are preserved in the machine-readable output.
 */
export interface InputQualification {
	/** The evidence kind the bundle's provenance supports. */
	readonly evidenceKind: CorrelationEvidenceKind;
	/**
	 * Whether the bundle is COMPLETE.
	 *
	 * An incomplete bundle cannot carry an unqualified complete
	 * correlation claim: the receipt says so here.
	 */
	readonly complete: boolean;
	/** Where the provenance came from. */
	readonly provenance: "operator-manifest" | "none";
	/** Why the qualification reads the way it does. */
	readonly reasons: readonly string[];
	/** The number of capture artifacts that could not be read. */
	readonly loaderFailureCount: number;
	/** The reasons the capture artifacts could not be read. */
	readonly loaderFailureReasons: readonly string[];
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
	/**
	 * The COMPACTION EXECUTION status the artifacts established.
	 */
	readonly compactionExecutionStatus: CompactionExecutionStatus;
	/**
	 * The PCK EXECUTION status the artifacts established.
	 *
	 * `unavailable` means NO ATTEMPT WAS OBSERVED. It never means
	 * "PCK did not execute".
	 */
	readonly pckExecutionStatus: PckExecutionStatus;
	/** The PCK logical request identity. */
	readonly pckLogicalRequestId?: string;
	/** Every PCK physical attempt that was observed. */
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
	/** The ATTEMPT POPULATION, conserved. */
	readonly attemptPopulation: AttemptPopulation;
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
	/** The qualification of the input bundle. */
	readonly inputQualification: InputQualification;
	/** The per-decision correlation records. */
	readonly records: readonly CompactionCorrelationRecord[];
}
