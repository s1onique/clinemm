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
	};
}

