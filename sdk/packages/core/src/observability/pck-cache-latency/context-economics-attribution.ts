/**
 * ACT-CLINEMM-HAA-04-03 (context economics attribution).
 *
 * Two PURE attribution decisions that the incumbent evidence path did NOT
 * already provide:
 *
 *   - `computeStageConservation` — E2: signed telescoping conservation across
 *     consecutive same-unit/same-scope projection stage observations. A shrink
 *     is POSITIVE (`m_i - m_{i+1}`), a growth is NEGATIVE, and a negative edge
 *     is NEVER clipped. A missing or scope-incompatible observation never
 *     yields a precise net: the exact delta is ABSENT.
 *
 *   - `classifyRequestSeries` — E3: classify a request against its observed
 *     predecessor from OBSERVED lineage and an OBSERVED surface comparator.
 *     A retry of the same logical request requires BOTH the same logical
 *     identity AND an observed equal surface; a new logical request with an
 *     unchanged surface is NOT a retry; a same logical id with a changed
 *     surface is a CONFLICT, never an inferred retry or unchanged surface.
 *
 * The module is a PURE decision layer: it issues no request, mutates no
 * session/sticky/projection state, and carries no message content. It is not a
 * capture subsystem and it reaches no network.
 */

// ---------------------------------------------------------------------------
// E2 — projection stage conservation (signed telescoping)
// ---------------------------------------------------------------------------

/**
 * ONE observation of a projection stage metric.
 *
 * `unit` and `scope` name WHAT was measured (e.g. UTF-8 bytes of counted text
 * slots, or eligible UTF-16 slot units). Two observations of DIFFERENT unit or
 * scope are never compared: comparing unlike metrics would be a false delta.
 *
 * `value` ABSENT means the stage boundary was not observable — never a zero.
 */
export interface StageObservation {
	readonly stage: string;
	readonly unit: string;
	readonly scope: string;
	readonly value?: number;
}

/** ONE signed edge between two consecutive stage observations. */
export interface StageEdge {
	readonly from: string;
	readonly to: string;
	/** Signed `m_i - m_{i+1}`: positive shrink, negative growth. Absent when unknown. */
	readonly delta?: number;
	readonly status: "exact" | "unknown" | "scope-incompatible";
}

/** The signed-telescoping conservation over a consecutive stage sequence. */
export interface StageConservation {
	readonly initial?: number;
	readonly final?: number;
	/** Exact `initial - final`, present ONLY when every edge was exact. */
	readonly net?: number;
	readonly edges: readonly StageEdge[];
	readonly exact: boolean;
	readonly reasons: readonly string[];
}

/**
 * Compute the signed telescoping conservation of consecutive stage
 * observations.
 *
 * For same-unit/same-scope observations `m0..mk` the signed edge is
 * `d_i = m_i - m_{i+1}` (positive shrink, negative growth) and, when every
 * edge is exact, `m0 - mk = sum(d_i)` with every witnessed edge counted once
 * and no edge clipped. Growth (a negative edge) is preserved verbatim. When an
 * observation is missing or its unit/scope is incompatible, the affected edge
 * is NOT exact and the net is ABSENT.
 */
export function computeStageConservation(
	observations: readonly StageObservation[],
): StageConservation {
	const reasons: string[] = [];
	if (observations.length < 2) {
		reasons.push(
			"fewer than two stage observations: no edge exists, so no delta is attributable",
		);
		return { edges: [], exact: false, reasons };
	}

	const edges: StageEdge[] = [];
	let exact = true;
	for (let index = 0; index + 1 < observations.length; index++) {
		const from = observations[index];
		const to = observations[index + 1];
		if (from.unit !== to.unit || from.scope !== to.scope) {
			exact = false;
			edges.push({
				from: from.stage,
				to: to.stage,
				status: "scope-incompatible",
			});
			reasons.push(
				`edge ${from.stage}->${to.stage} compares unlike unit/scope (${from.unit}/${from.scope} vs ${to.unit}/${to.scope})`,
			);
			continue;
		}
		if (from.value === undefined || to.value === undefined) {
			exact = false;
			edges.push({ from: from.stage, to: to.stage, status: "unknown" });
			reasons.push(
				`edge ${from.stage}->${to.stage} has an unobserved endpoint, so its delta is unknown`,
			);
			continue;
		}
		// Signed: a shrink is positive, a growth is NEGATIVE and is never clipped.
		edges.push({
			from: from.stage,
			to: to.stage,
			delta: from.value - to.value,
			status: "exact",
		});
	}

	const first = observations[0];
	const last = observations[observations.length - 1];
	const initial = first.value;
	const final = last.value;
	if (!exact || initial === undefined || final === undefined) {
		reasons.push(
			"not every consecutive edge was exact within one unit/scope, so the net is absent",
		);
		return {
			...(initial !== undefined ? { initial } : {}),
			...(final !== undefined ? { final } : {}),
			edges,
			exact: false,
			reasons,
		};
	}
	return {
		initial,
		final,
		net: initial - final,
		edges,
		exact: true,
		reasons,
	};
}

// ---------------------------------------------------------------------------
// E3 — request-series classification
// ---------------------------------------------------------------------------

/**
 * The OBSERVED relation between two provider-visible surfaces, produced by an
 * exact comparator over the selected surface. `unknown` means no comparable
 * boundary evidence exists — it is never inferred from size or identity.
 */
export type SurfaceRelation = "equal" | "append" | "replaced" | "unknown";

/** The OBSERVED lineage/comparator facts for a request against its predecessor. */
export interface SeriesComparison {
	/** Whether an earlier request was observed at all. */
	readonly hasPrevious: boolean;
	/** Whether an exact supporting boundary established a scope change. */
	readonly scopeChanged: boolean;
	/**
	 * Whether BOTH sides carry an established logical request identity and the
	 * two agree. A missing identity is NOT equality and NOT a retry.
	 */
	readonly sameLogicalRequest: boolean;
	readonly surface: SurfaceRelation;
}

/** The deterministic request-series classification. */
export type RequestSeriesClass =
	| "first-observation"
	| "retry-same-surface"
	| "fresh-identical-surface"
	| "fresh-append"
	| "surface-replaced"
	| "scope-changed"
	| "conflict"
	| "unknown";

/** The classification plus the observations that produced it. */
export interface RequestSeriesClassification {
	readonly classification: RequestSeriesClass;
	readonly reasons: readonly string[];
}

/**
 * Classify a request against its observed predecessor.
 *
 * The decision order is deliberate and total (never contradictory):
 *
 *   1. no predecessor → `first-observation`;
 *   2. an exactly observed scope boundary change → `scope-changed` (a
 *      compatible scope is never assumed across a model/provider/route/format/
 *      instruction/tool change);
 *   3. an unknown surface comparator → `unknown`;
 *   4. same logical request AND equal surface → `retry-same-surface`;
 *   5. same logical request with a changed surface → `conflict` (never an
 *      inferred retry nor an inferred unchanged surface);
 *   6. distinct logical request: equal → `fresh-identical-surface`, append →
 *      `fresh-append`, replaced → `surface-replaced`.
 *
 * A retry is NEVER inferred from a logical id alone, a counter, or a size. A
 * new request with an unchanged surface is NOT a retry.
 */
export function classifyRequestSeries(
	input: SeriesComparison,
): RequestSeriesClassification {
	const reasons: string[] = [];
	if (!input.hasPrevious) {
		reasons.push("no earlier request was observed");
		return { classification: "first-observation", reasons };
	}
	if (input.scopeChanged) {
		reasons.push(
			"an exact supporting boundary observed a model/provider/route/format/instruction/tool change",
		);
		return { classification: "scope-changed", reasons };
	}
	if (input.surface === "unknown") {
		reasons.push(
			"the surface comparator established no comparable boundary, so the series relation is unknown",
		);
		return { classification: "unknown", reasons };
	}
	if (input.sameLogicalRequest) {
		if (input.surface === "equal") {
			reasons.push(
				"the same logical request was observed with an equal surface",
			);
			return { classification: "retry-same-surface", reasons };
		}
		reasons.push(
			"the same logical request id was observed with a CHANGED surface; the evidence conflicts and neither retry nor unchanged surface is inferred",
		);
		return { classification: "conflict", reasons };
	}
	if (input.surface === "equal") {
		reasons.push(
			"a distinct logical request was observed with an equal surface (not a retry)",
		);
		return { classification: "fresh-identical-surface", reasons };
	}
	if (input.surface === "append") {
		reasons.push(
			"a distinct logical request was observed as an append-only extension of the prior surface",
		);
		return { classification: "fresh-append", reasons };
	}
	reasons.push(
		"a distinct logical request was observed with a replaced surface or changed prior prefix",
	);
	return { classification: "surface-replaced", reasons };
}
