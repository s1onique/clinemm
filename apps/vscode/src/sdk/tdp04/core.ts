/**
 * ACT-CLINEMM-TDP-04 — deterministic, read-only decomposition + attempt-economics
 * profiler core.
 *
 * This module is a PURE consumer of an already-captured TWL allocation-evidence
 * record (`evidence-twl-allocation.jsonl`). It is OFFLINE tooling: it is not
 * imported by the extension or SDK runtime, it opens no network, spawns no
 * model, and never mutates or writes back source evidence.
 *
 * WHAT IT IS NOT
 * --------------
 * - It does not assign a semantic score, label a model good/bad, infer wasted
 *   work from the absence of settlements, or claim a causal repair.
 * - It never joins a graph node to a timeline transition or an economics owner:
 *   those are DISTINCT namespaces (`graphEconomicsJoin` / `graphTimelineJoin`
 *   stay typed `unavailable`).
 * - It never promotes a legacy/unknown schema version by shape, never turns an
 *   unknown into a zero, and never sums cumulative snapshots.
 *
 * The typed metric algebra below makes every derived quantity carry its kind
 * (exact / known_subtotal / lower_bound / right_censored / non_comparable /
 * unavailable / invalid), its basis/population/cut, and explicit reason codes.
 */

// ---------------------------------------------------------------------------
// Typed metric algebra (closed set)
// ---------------------------------------------------------------------------

export type QualifiedKind =
	| "exact"
	| "known_subtotal"
	| "lower_bound"
	| "right_censored"
	| "non_comparable"
	| "unavailable"
	| "invalid"

/** A derived quantity with explicit qualification. `value` is `null` unless the
 * kind carries a finite, validated integer. */
export interface QualifiedCount {
	readonly kind: QualifiedKind
	readonly value: number | null
	readonly basis: string
	readonly population: string
	readonly unit: string
	readonly reasons: readonly string[]
}

/** A ratio that preserves the exact numerator/denominator. `value` is only a
 * human-formatting convenience and is never used for certification. */
export interface QualifiedShare {
	readonly kind: QualifiedKind
	readonly numerator: number | null
	readonly denominator: number | null
	readonly basis: string
	readonly population: string
	readonly reasons: readonly string[]
}

export function invalidCount(reason: string, basis: string, population: string, unit: string): QualifiedCount {
	return { kind: "invalid", value: null, basis, population, unit, reasons: [reason] }
}

/** A legacy/non-comparable quantity: the source value is NOT promoted to an
 * exact certified figure (`value` stays `null`). */
export function nonComparableCount(basis: string, population: string, unit: string, reasons: readonly string[]): QualifiedCount {
	return { kind: "non_comparable", value: null, basis, population, unit, reasons }
}

export function unavailableCount(basis: string, population: string, unit: string, reasons: readonly string[]): QualifiedCount {
	return { kind: "unavailable", value: null, basis, population, unit, reasons }
}

export function exactCount(
	value: number,
	basis: string,
	population: string,
	unit = "count",
	reasons: readonly string[] = [],
): QualifiedCount {
	if (!Number.isSafeInteger(value) || value < 0) {
		return invalidCount("value_not_nonnegative_safe_integer", basis, population, unit)
	}
	return { kind: "exact", value, basis, population, unit, reasons }
}

export function knownSubtotalCount(
	value: number | null,
	exact: boolean,
	basis: string,
	population: string,
	unit = "tokens",
	reasons: readonly string[] = [],
): QualifiedCount {
	if (value === null || !exact) {
		return {
			kind: "unavailable",
			value: null,
			basis,
			population,
			unit,
			reasons: [...reasons, "known_subtotal_not_exact"],
		}
	}
	if (!Number.isSafeInteger(value) || value < 0) {
		return invalidCount("known_subtotal_not_nonnegative_safe_integer", basis, population, unit)
	}
	return { kind: "known_subtotal", value, basis, population, unit, reasons }
}

export function lowerBoundCount(
	value: number,
	basis: string,
	population: string,
	unit = "count",
	reasons: readonly string[] = [],
): QualifiedCount {
	if (!Number.isSafeInteger(value) || value < 0) {
		return invalidCount("lower_bound_not_nonnegative_safe_integer", basis, population, unit)
	}
	return { kind: "lower_bound", value, basis, population, unit, reasons }
}

export function shareOf(
	numerator: number,
	denominator: number,
	basis: string,
	population: string,
	kind: QualifiedKind = "exact",
	reasons: readonly string[] = [],
): QualifiedShare {
	if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator < 0) {
		return {
			kind: "invalid",
			numerator: null,
			denominator: null,
			basis,
			population,
			reasons: [...reasons, "share_input_not_nonnegative_safe_integer"],
		}
	}
	if (denominator === 0) {
		return {
			kind: "unavailable",
			numerator: null,
			denominator: 0,
			basis,
			population,
			reasons: [...reasons, "zero_denominator_share_undefined"],
		}
	}
	return { kind, numerator, denominator, basis, population, reasons }
}

export function unavailableShare(
	basis: string,
	population: string,
	reasons: readonly string[],
	denominator: number | null = null,
): QualifiedShare {
	return { kind: "unavailable", numerator: null, denominator, basis, population, reasons }
}

/** Checked nonnegative integer sum. Any unknown/non-safe part makes the whole
 * sum non-exact (`value: null`), never rounded. */
export function checkedSum(parts: readonly (number | null)[]): { readonly exact: boolean; readonly value: number | null } {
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

// ---------------------------------------------------------------------------
// Schema version classification (version-first, never shape-first)
// ---------------------------------------------------------------------------

export const SUPPORTED_OUTER_VERSIONS: ReadonlySet<number> = new Set([1, 2, 3, 4])

export type SchemaClass = "v2" | "legacy_v1" | "unsupported" | "absent" | "unreadable"

export interface AttemptEconomicsVersion {
	readonly present: boolean
	readonly declared: number | null
	readonly class: SchemaClass
	readonly populationSemantics: "certified_submissions" | "legacy_receipt_population" | "unknown"
	readonly comparableAsSubmittedAttemptDenominator: boolean
}

export interface ComponentVersions {
	readonly outer: { readonly declared: number | null; readonly supported: boolean }
	readonly graph: { readonly present: boolean; readonly declared: number | null; readonly class: SchemaClass }
	readonly timeline: { readonly present: boolean; readonly declared: number | null; readonly class: SchemaClass }
	readonly attemptEconomics: AttemptEconomicsVersion
}

/**
 * ACT-CLINEMM-TDP-04-C1 (R05) — read a component's declared `schemaVersion`.
 *
 * The declared version is authoritative and is NEVER tolerated lossily: a
 * fractional, infinite or non-safe-integer declaration is NOT truncated to a
 * recognized version (2.5 is not 2). Only an exact safe integer is a readable
 * declaration; anything else yields `null`, which classifies as unsupported.
 */
function declaredVersion(value: unknown): number | null {
	if (value !== null && typeof value === "object") {
		const v = (value as { readonly schemaVersion?: unknown }).schemaVersion
		if (typeof v === "number" && Number.isSafeInteger(v)) return v
	}
	return null
}

/** Whether a component's `schemaVersion` field is present but NOT an exact safe
 * integer (a fractional / non-finite / non-numeric declaration). Such a record
 * is unreadable and never promoted to a recognized version. */
function declaredVersionMalformed(value: unknown): boolean {
	if (value === null || typeof value !== "object") return false
	const raw = (value as { readonly schemaVersion?: unknown }).schemaVersion
	if (raw === undefined) return false
	return !(typeof raw === "number" && Number.isSafeInteger(raw))
}

export function classifyGraphVersion(present: boolean, declared: number | null): SchemaClass {
	if (!present) return "absent"
	if (declared === 2) return "v2"
	if (declared === 1) return "legacy_v1"
	return "unsupported"
}

export function classifyTimelineVersion(present: boolean, declared: number | null): SchemaClass {
	if (!present) return "absent"
	if (declared === 2) return "v2"
	if (declared === 1) return "legacy_v1"
	return "unsupported"
}

export function classifyAttemptEconomicsVersion(present: boolean, declared: number | null): AttemptEconomicsVersion {
	if (!present) {
		return {
			present: false,
			declared,
			class: "absent",
			populationSemantics: "unknown",
			comparableAsSubmittedAttemptDenominator: false,
		}
	}
	if (declared === 2) {
		return {
			present: true,
			declared,
			class: "v2",
			populationSemantics: "certified_submissions",
			comparableAsSubmittedAttemptDenominator: true,
		}
	}
	if (declared === 1) {
		return {
			present: true,
			declared,
			class: "legacy_v1",
			populationSemantics: "legacy_receipt_population",
			comparableAsSubmittedAttemptDenominator: false,
		}
	}
	return {
		present: true,
		declared,
		class: "unsupported",
		populationSemantics: "unknown",
		comparableAsSubmittedAttemptDenominator: false,
	}
}

// ---------------------------------------------------------------------------
// Small validation helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function classifyRecordVersions(record: Record<string, unknown>): ComponentVersions {
	const outerDeclared = declaredVersion(record)
	const graph = record.committedDecomposition
	const timeline = record.evolutionTimeline
	const econ = record.attemptEconomics
	const graphPresent = isRecord(graph)
	const timelinePresent = isRecord(timeline)
	const econPresent = isRecord(econ)
	return {
		outer: { declared: outerDeclared, supported: outerDeclared !== null && SUPPORTED_OUTER_VERSIONS.has(outerDeclared) },
		graph: {
			present: graphPresent,
			declared: declaredVersion(graph),
			class: classifyGraphVersion(graphPresent, declaredVersion(graph)),
		},
		timeline: {
			present: timelinePresent,
			declared: declaredVersion(timeline),
			class: classifyTimelineVersion(timelinePresent, declaredVersion(timeline)),
		},
		attemptEconomics: classifyAttemptEconomicsVersion(econPresent, declaredVersion(econ)),
	}
}
