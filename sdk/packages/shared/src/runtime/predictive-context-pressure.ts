/**
 * ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01 — the
 * TYPED, SEPARATELY-SCOPED predictive context-pressure projection.
 *
 * WHY THIS EXISTS
 * ---------------
 * At the production compaction preparation seam the incumbent computes:
 *
 *   - `requestInputTokens`  the INCUMBENT ESTIMATE of the prepared candidate
 *                           (estimateRequestInputTokens over the model-facing
 *                           surface), and
 *   - `actualPreviousInputTokens`  the PROVIDER-REPORTED input occupancy of the
 *                           already-submitted previous attempt.
 *
 * The shadow-observation contract (`CompactionShadowObservation`) exposes the
 * projection under the label `requestInputTokens` and relates it to the
 * provider observation only through a derived ratio (`underestimateFactor`).
 * There is NO field that separately labels the provider-OBSERVED prior prompt
 * as a measurement distinct from the estimate of the NEXT prepared request,
 * and no estimate basis/coverage. This module supplies that typed projection.
 *
 * SAFETY / NON-INTERFERENCE
 * -------------------------
 * The projection is a PURE decision input. It is:
 *   - OBSERVATIONAL: it decides nothing and authorises nothing (no submission,
 *     admission, compaction, renewal or usage overwrite);
 *   - SHADOW-ONLY: `shadowOnly` is the literal `true`;
 *   - NUMERIC/STATUS/IDENTITY ONLY: no message text, prompt, tool payload or
 *     credential is ever carried;
 *   - additive to the existing observation surface.
 *
 * It NEVER promotes an estimate to provider-exact, a historical observation to
 * the next prompt, an unknown/partial to a known zero, or a cumulative total to
 * current-window occupancy.
 */

/** The literal estimate basis of the incumbent estimator. */
export const PREDICTIVE_PRESSURE_ESTIMATOR_BASIS = "CHARS_PER_TOKEN_3_PLUS_IMAGE_FLAT_1600" as const;

/** What part of the model-facing surface the estimate covers. */
export const PREDICTIVE_PRESSURE_COVERAGE = "PREPARED_SURFACE_SYSTEM_PROMPT_MESSAGES_TOOLS" as const;

/** The provider-observed prior prompt basis. */
export const PREDICTIVE_PRESSURE_OBSERVED_BASIS = "PROVIDER_REPORTED_PREVIOUS_REQUEST" as const;

/** The classification of one numeric pressure quantity. */
export type PredictiveQuantityStatus = "KNOWN" | "UNKNOWN" | "INVALID";

/**
 * ONE typed numeric pressure quantity.
 *
 * `KNOWN` carries a non-negative safe integer. `UNKNOWN` (no value) and
 * `INVALID` (a value outside the exact safe-integer domain) NEVER masquerade
 * as a known zero.
 */
export interface PredictiveQuantity {
	readonly status: PredictiveQuantityStatus;
	readonly value: number | undefined;
}

/** The classification of the estimate-derived threshold comparison. */
export type PredictiveThresholdClass = "ABOVE_OR_EQUAL_THRESHOLD" | "BELOW_THRESHOLD" | "UNKNOWN";

/**
 * ACT-CLINEMM-DHP-03-03-C1-PRESSURE-LINEAGE-AND-ADMISSION-CORRESPONDENCE-CLOSURE-01.
 *
 * HOW the historical observed quantity is bound to a receipt — the provenance
 * of the `observed` quantity, kept SEPARATE from the projection's current scope.
 *
 *   CERTIFIED_PRIOR_RECEIPT   the historical quantity was bound by an EXPLICIT
 *                             certified prior receipt identity (receiptId) that
 *                             carries its OWN route/model scope; the historical
 *                             scope is retained and compared to the current one;
 *   UNJOINED_PRIOR_OBSERVATION a historical scalar was supplied with NO
 *                             attributable receipt identity: its numeric meaning
 *                             is preserved but it is NEVER presented as a
 *                             certified, same-scope provider receipt and is
 *                             NEVER attributed to the next request's route/model;
 *   UNKNOWN                   no historical quantity was supplied at all.
 */
export type PredictiveObservedProvenanceStatus =
	| "CERTIFIED_PRIOR_RECEIPT"
	| "UNJOINED_PRIOR_OBSERVATION"
	| "UNKNOWN";

/**
 * The provenance of one historical observed quantity.
 *
 * `receiptId` / `providerId` / `modelId` describe the HISTORICAL receipt's own
 * identity and scope — never the current preparation's route/model, which stays
 * on `PredictiveContextPressureProjection.scope`. All three stay `undefined`
 * unless the provenance is a CERTIFIED prior receipt; `sameScopeAsCurrent` is
 * only established when BOTH the historical and the current scopes are known.
 */
export interface PredictiveObservedProvenance {
	readonly status: PredictiveObservedProvenanceStatus;
	/** The certified prior receipt identity (only when CERTIFIED). */
	readonly receiptId: string | undefined;
	/** The HISTORICAL receipt's own route (never the current projection scope). */
	readonly providerId: string | undefined;
	/** The HISTORICAL receipt's own model (never the current projection scope). */
	readonly modelId: string | undefined;
	/**
	 * Whether the HISTORICAL receipt scope EQUALS the current preparation scope.
	 * Established only when CERTIFIED and both scopes are known; otherwise
	 * `undefined` (an unjoined observation is never "same scope").
	 */
	readonly sameScopeAsCurrent: boolean | undefined;
}

/**
 * The certified prior receipt identity and its OWN scope, when the incumbent
 * producer supplies one at the seam. Absent ⇒ the observed scalar is UNJOINED.
 */
export interface PredictiveObservedReceipt {
	readonly receiptId?: string | undefined;
	readonly providerId?: string | undefined;
	readonly modelId?: string | undefined;
}

/** The identity scope the projection is bound to. */
export interface PredictivePressureScope {
	readonly preparationRequestId: string | undefined;
	readonly sessionId: string | undefined;
	readonly providerId: string | undefined;
	readonly modelId: string | undefined;
	readonly estimatorBasis: typeof PREDICTIVE_PRESSURE_ESTIMATOR_BASIS;
}

/**
 * The typed predictive context-pressure projection.
 */
export interface PredictiveContextPressureProjection {
	readonly kind: "predictive_context_pressure_projection";
	/** Always true: this is a shadow observation, never an actuator. */
	readonly shadowOnly: true;
	readonly scope: PredictivePressureScope;
	/** PROVIDER-OBSERVED input occupancy of the prior submitted attempt. */
	readonly observed: PredictiveQuantity & { readonly basis: typeof PREDICTIVE_PRESSURE_OBSERVED_BASIS };
	/** ESTIMATE of the NEXT prepared candidate. Never provider usage. */
	readonly projected: PredictiveQuantity & {
		readonly basis: typeof PREDICTIVE_PRESSURE_ESTIMATOR_BASIS;
		readonly coverage: typeof PREDICTIVE_PRESSURE_COVERAGE;
	};
	/** Effective input capacity W, in the estimate's units. */
	readonly capacity: PredictiveQuantity;
	/** The existing configured threshold T, in the estimate's units. */
	readonly threshold: PredictiveQuantity;
	/** Available input budget B, in the estimate's units. */
	readonly availableInputBudget: PredictiveQuantity;
	/** A labelled, non-load-bearing occupancy ratio; unavailable when B invalid. */
	readonly pressureRatioPermille: PredictiveQuantity;
	/** The estimate-derived threshold classification. */
	readonly thresholdClass: PredictiveThresholdClass;
	/**
	 * ACT-CLINEMM-DHP-03-03-C1: the PROVENANCE of the historical `observed`
	 * quantity — bound to a certified prior receipt with its OWN scope, or
	 * explicitly UNJOINED, or UNKNOWN. Kept SEPARATE from `scope` (the current
	 * preparation's route/model), so an unjoined historical scalar is never
	 * attributed to the next request's route/model.
	 */
	readonly observedProvenance: PredictiveObservedProvenance;
}

/** The largest exact JS safe integer. */
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

/**
 * Classify one raw numeric operand into the typed safe-integer domain.
 *
 *   - a finite safe integer in [0, MAX_SAFE] is KNOWN;
 *   - a present but non-finite / fractional / negative / unsafe value is
 *     INVALID (never coerced to a known number);
 *   - an absent (undefined) value is UNKNOWN (never coerced to zero).
 */
function classifyQuantity(raw: number | undefined): PredictiveQuantity {
	if (raw === undefined) {
		return { status: "UNKNOWN", value: undefined };
	}
	if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isSafeInteger(raw)) {
		return { status: "INVALID", value: undefined };
	}
	if (raw < 0 || raw > MAX_SAFE) {
		return { status: "INVALID", value: undefined };
	}
	return { status: "KNOWN", value: raw };
}

/** The normalized, scoped inputs the pure projection consumes. */
export interface PredictiveContextPressureInputs {
	/** Provider-reported input occupancy of the prior submitted attempt. */
	readonly observedPromptInputTokens: number | undefined;
	/** INCUMBENT estimate of the next prepared candidate. */
	readonly projectedNextPromptTokens: number | undefined;
	/** Effective input capacity W, in estimate units. */
	readonly effectiveMaxInputTokens: number | undefined;
	/** Configured policy threshold T, in estimate units. */
	readonly thresholdTokens: number | undefined;
	/** An optional, DISTINCT configured headroom H (absent when none exists). */
	readonly headroomTokens?: number | undefined;
	/** The preparation/session/provider/model scope. */
	readonly scope: {
		readonly preparationRequestId?: string | undefined;
		readonly sessionId?: string | undefined;
		readonly providerId?: string | undefined;
		readonly modelId?: string | undefined;
	};
	/**
	 * ACT-CLINEMM-DHP-03-03-C1: the CERTIFIED prior receipt identity + its OWN
	 * route/model scope, when the incumbent producer supplies one. ABSENT ⇒ the
	 * historical observation is UNJOINED. Never inferred from chronology or the
	 * current route.
	 */
	readonly observedReceipt?: PredictiveObservedReceipt | undefined;
}

/**
 * THE PURE PREDICTIVE CONTEXT-PRESSURE PROJECTION DECISION.
 *
 * It reads already-normalized, scoped inputs and produces a typed observation.
 * It computes NOTHING that requires a provider, a tokenizer, a clock or I/O,
 * and it cannot change any production decision.
 *
 * ARITHMETIC (F4):
 *   B = max(0, W − R − H), where W is `effectiveMaxInputTokens`, R is 0 at this
 *   seam (the incumbent contract carries no independent completion reservation
 *   inside the input budget) and H is `headroomTokens` when a distinct
 *   configured headroom exists. An unknown required operand makes B UNKNOWN —
 *   never a fabricated capacity. There is no unsigned underflow: the subtraction
 *   is clamped at 0 in the exact safe-integer domain.
 *
 * CLASSIFICATION (F4/F5):
 *   The load-bearing comparison is the exact integer test P >= T, never a
 *   rounded ratio. The ratio is a separately labelled, non-load-bearing
 *   permille value that is UNAVAILABLE when the denominator is invalid.
 */
export function projectPredictiveContextPressure(
	inputs: PredictiveContextPressureInputs,
): PredictiveContextPressureProjection {
	const observed = classifyQuantity(inputs.observedPromptInputTokens);
	const projected = classifyQuantity(inputs.projectedNextPromptTokens);
	const capacity = classifyQuantity(inputs.effectiveMaxInputTokens);
	const threshold = classifyQuantity(inputs.thresholdTokens);
	const headroom = classifyQuantity(inputs.headroomTokens);

	// Available input budget B = max(0, W − R − H), R = 0 at this seam.
	let availableInputBudget: PredictiveQuantity;
	if (capacity.status !== "KNOWN" || headroom.status === "INVALID") {
		availableInputBudget = { status: "UNKNOWN", value: undefined };
	} else if (headroom.status === "UNKNOWN") {
		// H absent means no distinct configured headroom; it contributes 0.
		availableInputBudget = { status: "KNOWN", value: capacity.value as number };
	} else {
		const raw = (capacity.value as number) - (headroom.value as number);
		availableInputBudget = { status: "KNOWN", value: raw < 0 ? 0 : raw };
	}

	// Non-load-bearing occupancy ratio: floor(P * 1000 / B), unavailable when
	// the denominator is invalid or the operands are not both known.
	let pressureRatioPermille: PredictiveQuantity;
	if (
		projected.status === "KNOWN" &&
		availableInputBudget.status === "KNOWN" &&
		(availableInputBudget.value as number) > 0
	) {
		const numerator = (projected.value as number) * 1000;
		if (Number.isSafeInteger(numerator)) {
			pressureRatioPermille = {
				status: "KNOWN",
				value: Math.floor(numerator / (availableInputBudget.value as number)),
			};
		} else {
			pressureRatioPermille = { status: "INVALID", value: undefined };
		}
	} else {
		pressureRatioPermille = { status: "UNKNOWN", value: undefined };
	}

	// Exact integer threshold comparison (no rounded ratio).
	let thresholdClass: PredictiveThresholdClass;
	if (projected.status !== "KNOWN" || threshold.status !== "KNOWN") {
		thresholdClass = "UNKNOWN";
	} else {
		thresholdClass =
			(projected.value as number) >= (threshold.value as number) ? "ABOVE_OR_EQUAL_THRESHOLD" : "BELOW_THRESHOLD";
	}

	// ACT-CLINEMM-DHP-03-03-C1: the HISTORICAL observation PROVENANCE.
	//
	// The provenance is bound to an EXPLICIT certified prior receipt identity
	// ONLY when one is supplied. It is NEVER manufactured from the numeric
	// value, the candidate identity, chronology or the current route/model. The
	// historical receipt keeps its OWN scope, compared to (but never merged into)
	// the current preparation scope.
	let observedProvenance: PredictiveObservedProvenance;
	if (observed.status === "UNKNOWN") {
		// No historical quantity at all.
		observedProvenance = {
			status: "UNKNOWN",
			receiptId: undefined,
			providerId: undefined,
			modelId: undefined,
			sameScopeAsCurrent: undefined,
		};
	} else {
		const receipt = inputs.observedReceipt;
		const receiptId =
			receipt !== undefined && typeof receipt.receiptId === "string" && receipt.receiptId.length > 0
				? receipt.receiptId
				: undefined;
		if (receiptId === undefined) {
			// A scalar with NO attributable receipt identity: an UNJOINED
			// historical observation. Its historical scope is UNKNOWN — never the
			// current preparation's route/model — and it is NOT a certified,
			// same-scope provider receipt.
			observedProvenance = {
				status: "UNJOINED_PRIOR_OBSERVATION",
				receiptId: undefined,
				providerId: undefined,
				modelId: undefined,
				sameScopeAsCurrent: undefined,
			};
		} else {
			const historicalProvider = receipt?.providerId;
			const historicalModel = receipt?.modelId;
			const currentProvider = inputs.scope.providerId;
			const currentModel = inputs.scope.modelId;
			// sameScopeAsCurrent is established ONLY when BOTH the historical and
			// the current scopes are known; otherwise undefined.
			const sameScopeAsCurrent =
				typeof historicalProvider === "string" &&
				historicalProvider.length > 0 &&
				typeof historicalModel === "string" &&
				historicalModel.length > 0 &&
				typeof currentProvider === "string" &&
				currentProvider.length > 0 &&
				typeof currentModel === "string" &&
				currentModel.length > 0
					? historicalProvider === currentProvider && historicalModel === currentModel
					: undefined;
			observedProvenance = {
				status: "CERTIFIED_PRIOR_RECEIPT",
				receiptId,
				providerId: historicalProvider,
				modelId: historicalModel,
				sameScopeAsCurrent,
			};
		}
	}

	return {
		kind: "predictive_context_pressure_projection",
		shadowOnly: true,
		scope: {
			preparationRequestId: inputs.scope.preparationRequestId,
			sessionId: inputs.scope.sessionId,
			providerId: inputs.scope.providerId,
			modelId: inputs.scope.modelId,
			estimatorBasis: PREDICTIVE_PRESSURE_ESTIMATOR_BASIS,
		},
		observed: { ...observed, basis: PREDICTIVE_PRESSURE_OBSERVED_BASIS },
		projected: {
			...projected,
			basis: PREDICTIVE_PRESSURE_ESTIMATOR_BASIS,
			coverage: PREDICTIVE_PRESSURE_COVERAGE,
		},
		capacity,
		threshold,
		availableInputBudget,
		pressureRatioPermille,
		thresholdClass,
		observedProvenance,
	};
}

