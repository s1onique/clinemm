/**
 * ACT-CLINEMM-HAA-04-03-C1 (production attribution integration).
 *
 * The BRIDGE between the qualified E2/E3 attribution kernel
 * (`context-economics-attribution.ts`) and the ACTUAL evidence the ClineMM
 * runtime can observe at its real production seams.
 *
 * The kernel's input shapes are deliberately narrow:
 *
 *   - `StageObservation[]` — named `unit`/`scope` metric endpoints, where an
 *     ABSENT value means "not observable" (never zero);
 *   - `SeriesComparison` — `hasPrevious: boolean`, `scopeChanged: boolean`,
 *     `sameLogicalRequest: boolean`, `surface: SurfaceRelation`.
 *
 * Neither shape can REPRESENT "the fact is unknown". A caller that mapped an
 * unknown identity comparison onto `sameLogicalRequest = false`, an unknown
 * scope comparability onto `scopeChanged = false`, or a missing/evicted
 * predecessor onto `hasPrevious = false` would make the kernel assert a
 * POSITIVE classification (`fresh-identical-surface`, `retry-same-surface`,
 * `first-observation`) from evidence that does not exist.
 *
 * This module therefore carries the explicit THREE-VALUED evidence
 * (`known` / `distinct` / `unknown`) and refuses to feed the kernel until
 * every gating fact is ESTABLISHED. It is an adapter, not a second decision
 * layer: for every validated input the classification IS the kernel's.
 *
 * PRIVACY: nothing here carries message text, prompts, tool arguments, paths,
 * headers or credentials. The surface comparator works on opaque per-message
 * PREFIX DIGESTS retained in bounded scratch state; the digests are never
 * exported — only the derived relation is.
 */
import {
	classifyRequestSeries,
	computeStageConservation,
	type RequestSeriesClassification,
	type SeriesComparison,
	type StageConservation,
	type StageObservation,
	type SurfaceRelation,
} from "./context-economics-attribution";

// ---------------------------------------------------------------------------
// E2 — the observed projection-stage metric
// ---------------------------------------------------------------------------

/** The unit the projection meter counts: UTF-8 bytes of eligible tool-result text. */
export const PROJECTION_STAGE_UNIT = "utf8-bytes";

/** The scope: the provider-visible tool-result text slots of ONE preparation. */
export const PROJECTION_STAGE_SCOPE = "provider-visible-tool-result-text";

/** The stage names the meter emits, in evaluation order. */
export const PROJECTION_STAGE_NAMES = {
	original: "original",
	projected: "projected",
} as const;

/**
 * The content-free endpoints observed at ONE actual preparation.
 *
 * `original` is measured on the input the committed projection received;
 * `projected` on the output the SAME evaluation returned. An ABSENT endpoint
 * was not observable — never zero.
 */
export interface ProjectionStageEndpoints {
	readonly originalBytes?: number;
	readonly projectedBytes?: number;
	/**
	 * Whether an intervening extension message builder ran between the two
	 * endpoints, so the edge is a COMPOSITE observed edge rather than a
	 * single-mechanism delta. Recorded so no per-mechanism number is invented.
	 */
	readonly compositeEdge?: boolean;
}

/**
 * Build the ordered `StageObservation` pair for one preparation.
 *
 * The two observations ALWAYS share one unit and one scope so they are
 * comparable, and an unobserved endpoint stays ABSENT.
 */
export function buildProjectionStageObservations(
	endpoints: ProjectionStageEndpoints,
): readonly StageObservation[] {
	return [
		{
			stage: PROJECTION_STAGE_NAMES.original,
			unit: PROJECTION_STAGE_UNIT,
			scope: PROJECTION_STAGE_SCOPE,
			...(endpoints.originalBytes !== undefined
				? { value: endpoints.originalBytes }
				: {}),
		},
		{
			stage: PROJECTION_STAGE_NAMES.projected,
			unit: PROJECTION_STAGE_UNIT,
			scope: PROJECTION_STAGE_SCOPE,
			...(endpoints.projectedBytes !== undefined
				? { value: endpoints.projectedBytes }
				: {}),
		},
	];
}

/**
 * E2 over one actual preparation: signed telescoping conservation of the
 * observed projection endpoints, computed by the HAA-04-03 kernel.
 *
 * A growth (the projection ADDED bytes, e.g. a recovery notice or a truncation
 * marker) is preserved as a NEGATIVE net and is never clipped.
 */
export function deriveProjectionStageConservation(
	endpoints: ProjectionStageEndpoints,
): StageConservation {
	return computeStageConservation(buildProjectionStageObservations(endpoints));
}

// ---------------------------------------------------------------------------
// E3 — the evidence-gated request-series classification
// ---------------------------------------------------------------------------

/** Whether a predecessor request was observed at all in the same scope. */
export type PredecessorPresence = "observed" | "none" | "unknown";

/**
 * The relation between THIS request's established logical identity and its
 * predecessor's.
 *
 *   `same`     — both sides carry an established logical id and they agree;
 *   `distinct` — both sides carry an established logical id and they differ;
 *   `unknown`  — at least one side carries no established logical id.
 */
export type LogicalIdentityRelation = "same" | "distinct" | "unknown";

/**
 * The relation between the two requests' comparability scope
 * (task/run/model/provider/route/format/instructions/tools).
 *
 *   `compatible` — every compared scope dimension was established and agrees;
 *   `changed`    — an established dimension disagrees (a scope boundary);
 *   `unknown`    — a dimension is unestablished, so comparability is NOT
 *                  established.
 */
export type ScopeComparability = "compatible" | "changed" | "unknown";

/**
 * The three-valued evidence the runtime actually observed for one request
 * against its predecessor.
 */
export interface SeriesEvidence {
	readonly predecessor: PredecessorPresence;
	readonly identity: LogicalIdentityRelation;
	readonly scope: ScopeComparability;
	readonly surface: SurfaceRelation;
}

/**
 * Gate the observed evidence and classify the request series.
 *
 * The gate is deliberately FAIL-CLOSED and TOTALLY ORDERED:
 *
 *   1. a predecessor whose presence is `unknown` → `unknown`;
 *   2. no predecessor at all → the kernel's `first-observation`;
 *   3. unknown scope comparability → `unknown` (a compatible scope is never
 *      assumed, and `scopeChanged = false` is never manufactured);
 *   4. an established scope boundary → the kernel's `scope-changed`;
 *   5. unknown logical identity → `unknown` (a missing identity is never
 *      treated as a DISTINCT identity, so a retry can never be mis-asserted
 *      as a fresh request — nor the reverse);
 *   6. otherwise the kernel classifies the validated comparison.
 *
 * Every positive classification below the gate is the HAA-04-03 kernel's own
 * decision; this adapter contributes only the gating.
 */
export function classifyGatedRequestSeries(
	evidence: SeriesEvidence,
): RequestSeriesClassification {
	if (evidence.predecessor === "unknown") {
		return {
			classification: "unknown",
			reasons: [
				"whether an earlier request was observed in this scope is not established, so no series relation is asserted",
			],
		};
	}
	if (evidence.predecessor === "none") {
		return classifyRequestSeries({
			hasPrevious: false,
			scopeChanged: false,
			sameLogicalRequest: false,
			surface: evidence.surface,
		});
	}
	if (evidence.scope === "unknown") {
		return {
			classification: "unknown",
			reasons: [
				"the comparability scope was not established on both sides, so no series relation is asserted",
			],
		};
	}
	if (evidence.scope === "changed") {
		return classifyRequestSeries({
			hasPrevious: true,
			scopeChanged: true,
			sameLogicalRequest: false,
			surface: evidence.surface,
		});
	}
	if (evidence.identity === "unknown") {
		return {
			classification: "unknown",
			reasons: [
				"the logical request identity was not established on both sides, so neither a retry nor a fresh request is asserted",
			],
		};
	}
	const comparison: SeriesComparison = {
		hasPrevious: true,
		scopeChanged: false,
		sameLogicalRequest: evidence.identity === "same",
		surface: evidence.surface,
	};
	return classifyRequestSeries(comparison);
}

// ---------------------------------------------------------------------------
// The exact SURFACE comparator over the observed prefix-digest chain
// ---------------------------------------------------------------------------

/**
 * The observed prefix-digest chain of ONE request surface.
 *
 * `prefixDigests[i]` is the digest of the canonicalized `0..i` message prefix,
 * so two chains that agree on their leading entries establish that the two
 * surfaces agree on that many leading messages. This is an EXACT comparator
 * over the observed message representation, modulo digest collisions (a digest
 * collision is not modelled and is not claimed to be impossible).
 */
export type SurfaceDigestChain = readonly string[];

/**
 * Compare two observed surface chains.
 *
 *   - an absent or empty chain on either side → `unknown` (never a guessed
 *     `equal`);
 *   - equal length with every digest equal → `equal`;
 *   - a strictly longer chain whose leading digests equal the predecessor's →
 *     `append` (an append-only extension of the prior surface);
 *   - anything else, including a SHORTER chain that shares a prefix, a changed
 *     earlier digest, or an equal-length mismatch → `replaced`.
 */
export function classifySurfaceRelation(
	previous: SurfaceDigestChain | undefined,
	current: SurfaceDigestChain | undefined,
): SurfaceRelation {
	if (previous === undefined || current === undefined) {
		return "unknown";
	}
	if (previous.length === 0 || current.length === 0) {
		return "unknown";
	}
	const shared = Math.min(previous.length, current.length);
	for (let index = 0; index < shared; index++) {
		if (previous[index] !== current[index]) {
			return "replaced";
		}
	}
	if (current.length === previous.length) {
		return "equal";
	}
	if (current.length > previous.length) {
		return "append";
	}
	// The current surface is a STRICT PREFIX of the predecessor: content was
	// removed from the end, which is a replacement, not an append.
	return "replaced";
}

// ---------------------------------------------------------------------------
// The scope comparability over the observed scope facts
// ---------------------------------------------------------------------------

/**
 * The comparability-scope facts observed for ONE request.
 *
 * Every dimension is a string when it was established and `undefined` when it
 * was not. An unestablished dimension makes comparability UNKNOWN — except for
 * the dimensions the route contract establishes as INVARIANT.
 */
export interface ObservedScopeFacts {
	readonly taskId?: string;
	readonly modelId?: string;
	readonly requestedProviderId?: string;
	readonly servingProviderId?: string;
	readonly contextEpoch?: string;
	readonly providerRoute?: string;
	readonly requestFormat?: string;
	readonly instructionsDigest?: string;
	readonly toolSchemaDigest?: string;
}

/**
 * The dimensions the incumbent contract establishes as INVARIANT for the
 * selected route, so an absent value is "not applicable" rather than unknown.
 *
 * The selected route is a single-task request series observed inside ONE
 * task scope, so the TASK identity is the scope itself. Every OTHER dimension
 * above must be positively established on both sides before comparability is
 * asserted.
 */
const INVARIANT_SCOPE_DIMENSIONS: readonly (keyof ObservedScopeFacts)[] = [
	"taskId",
];

/**
 * ACT-CLINEMM-HAA-04-03-C6 — the EXPLICIT, EXHAUSTIVE required scope roster.
 *
 * THE DEFECT THIS CLOSES
 * ----------------------
 * The original gate iterated `Object.keys({ ...previous, ...current })` — the
 * UNION OF KEYS ACTUALLY PRESENT in the two objects. A required dimension that
 * was absent from BOTH objects therefore VANISHED from the loop and could never
 * make comparability `unknown`. Two observations that both omitted, say, the
 * serving provider, the context epoch, the route, the request format, the
 * instruction digest and the tool-schema digest were reported `compatible` — a
 * POSITIVE scope assertion manufactured from evidence that did not exist. The
 * documented contract ("every OTHER dimension must be positively established on
 * both sides before comparability is asserted") was therefore not enforced.
 *
 * The roster below is the single source of truth: comparability is decided over
 * EVERY listed dimension, never over whichever keys happen to be present.
 */
export const REQUIRED_SCOPE_DIMENSIONS: readonly (keyof ObservedScopeFacts)[] =
	[
		"taskId",
		"modelId",
		"requestedProviderId",
		"servingProviderId",
		"contextEpoch",
		"providerRoute",
		"requestFormat",
		"instructionsDigest",
		"toolSchemaDigest",
	];

/**
 * Compare two observed scope fact sets over the EXPLICIT required roster.
 *
 *   - an established disagreement on any dimension → `changed` (a positively
 *     observed scope boundary is a stronger statement than a missing field, so
 *     it wins over an absence on any other dimension);
 *   - an UNESTABLISHED dimension on either or BOTH sides (except an invariant
 *     one) → `unknown`, because comparability is not established — an
 *     absent-both dimension is NOT `compatible`;
 *   - every required dimension established and agreeing → `compatible`.
 *
 * `compatible` is therefore never vacuous: it requires every non-invariant
 * roster dimension to be positively established and equal on both sides.
 */
export function classifyScopeComparability(
	previous: ObservedScopeFacts | undefined,
	current: ObservedScopeFacts | undefined,
): ScopeComparability {
	if (previous === undefined || current === undefined) {
		return "unknown";
	}
	let establishedComparison = false;
	let unestablished = false;
	for (const dimension of REQUIRED_SCOPE_DIMENSIONS) {
		const left = previous[dimension];
		const right = current[dimension];
		if (left !== undefined && right !== undefined) {
			if (left !== right) {
				return "changed";
			}
			establishedComparison = true;
			continue;
		}
		if (INVARIANT_SCOPE_DIMENSIONS.includes(dimension)) {
			continue;
		}
		unestablished = true;
	}
	if (unestablished) {
		return "unknown";
	}
	return establishedComparison ? "compatible" : "unknown";
}

// ---------------------------------------------------------------------------
// The logical-identity relation over the observed identities
// ---------------------------------------------------------------------------

/**
 * Compare the two requests' established logical identities.
 *
 * A missing logical identity on EITHER side yields `unknown`. It is never
 * coerced to `distinct`, because the kernel would then assert a fresh request
 * from an absence.
 */
export function classifyLogicalIdentityRelation(
	previous: string | undefined,
	current: string | undefined,
): LogicalIdentityRelation {
	if (previous === undefined || current === undefined) {
		return "unknown";
	}
	if (previous.length === 0 || current.length === 0) {
		return "unknown";
	}
	return previous === current ? "same" : "distinct";
}
