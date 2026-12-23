/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — the compaction SHADOW observation.
 *
 * It is the read-only observation of the PRODUCTION compaction decision,
 * as the decision seam computed it. Every field is a privacy-safe scalar:
 * a token count, a ratio, a mode, a boolean classification or an opaque
 * identity. No message text, prompt, tool result or credential is ever
 * carried.
 *
 * The observation is ONE-WAY: the runtime reports it and never reads a
 * decision back, so a sink cannot influence the compaction decision, the
 * PCK checkpoint, or any evidence-retention step.
 */

/** The production compaction mode the seam decided under. */
export type CompactionShadowMode = "auto" | "manual" | "overflow_recovery";

/**
 * The authoritative compaction decision, as the seam computed it.
 *
 * The fields are the REAL production quantities (see the seam's decision
 * arithmetic), not a synthetic contract:
 *
 *   requestInputTokens    the measured request size
 *   requestTriggerTokens  the production trigger
 *   maxInputTokens        the effective budget
 *   underestimateFactor   the provider-count correction
 *   effectiveMode         auto | manual | overflow_recovery
 *   shouldCompact         THE INCUMBENT, as production computed it
 *   compactionInitiated   whether real compaction work began
 */
export interface CompactionShadowObservation {
	/** The session the decision belongs to. */
	readonly sessionId?: string;
	/** The iteration the decision belongs to. */
	readonly iteration?: number;
	/** The opaque decision identity (`sessionId#iteration#ordinal`). */
	readonly decisionId?: string;
	/** The per-session monotonic decision ordinal. */
	readonly decisionOrdinal?: number;
	/** The preparation request identity, when the host forwarded one. */
	readonly preparationRequestId?: string;
	/** The effective compaction mode. */
	readonly effectiveMode: CompactionShadowMode;
	/** The measured request size, in tokens. */
	readonly requestInputTokens: number;
	/** The production trigger, in tokens. */
	readonly requestTriggerTokens: number;
	/** The effective input budget, in tokens. */
	readonly maxInputTokens: number;
	/** The provider-count correction applied to the raw budget. */
	readonly underestimateFactor: number;
	/** THE INCUMBENT: whether production decided to compact. */
	readonly shouldCompact: boolean;
	/** Whether real compaction work began. */
	readonly compactionInitiated: boolean;
	/**
	 * ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01.
	 *
	 * The TYPED, SEPARATELY-SCOPED predictive context-pressure projection.
	 *
	 * It is ADDITIVE-OPTIONAL so every existing producer and reader of this
	 * observation is unchanged. When present it distinguishes:
	 *
	 *   - `observed`  the PROVIDER-REPORTED input occupancy of the previous
	 *                 submitted attempt (a MEASUREMENT), from
	 *   - `projected` the INCUMBENT ESTIMATE of the NEXT prepared candidate
	 *                 (a PROJECTION, never provider usage).
	 *
	 * It is SHADOW-ONLY (`shadowOnly: true`): it authorises no submission,
	 * admission, compaction, renewal or usage overwrite. It carries numeric,
	 * status and identity metadata only.
	 */
	readonly predictivePressureProjection?: import("./predictive-context-pressure").PredictiveContextPressureProjection;
}

/**
 * The sink the compaction seam REPORTS its decision to.
 *
 * The method is SYNCHRONOUS and returns nothing. The seam therefore never
 * awaits a shadow evaluation: the sink captures the observation and
 * schedules its own bounded work, and the production path continues
 * immediately.
 *
 * The seam calls it at the decision boundary, AFTER the decision
 * arithmetic and BEFORE any compaction work.
 */
export interface CompactionShadowSink {
	/**
	 * Report the authoritative compaction decision.
	 *
	 * Implementations MUST NOT throw into the production path, and MUST
	 * NOT await an evaluation.
	 */
	observeCompactionDecision(observation: CompactionShadowObservation): void;
}
