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

export function invalidCount(
	reason: string,
	basis: string,
	population: string,
	unit: string,
	extraReasons: readonly string[] = [],
): QualifiedCount {
	return { kind: "invalid", value: null, basis, population, unit, reasons: [reason, ...extraReasons] }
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

// ---------------------------------------------------------------------------
// Composed component admission (single authority, ACT-CLINEMM-TDP-04-C2)
// ---------------------------------------------------------------------------

/**
 * Admission status of ONE optional component relative to the selected capture.
 *
 * - `admitted`    — supported version, scope identity AND cut agree with the
 *                   selected capture; derived claims may be certified.
 * - `legacy`      — supported historically-readable v1; bounded historical
 *                   facts only, never comparable/promotable.
 * - `unavailable` — the component is absent (or declares itself unavailable).
 * - `invalid`     — present but unsupported, out of scope or cut-mismatched;
 *                   NO derived claim may be certified from it.
 */
export type ComponentAdmissionStatus = "admitted" | "legacy" | "unavailable" | "invalid"

export interface ComponentAdmission {
	readonly status: ComponentAdmissionStatus
	/** Whether the component's own scope identity agrees with the selected
	 * capture's identity (`null` when the component carries no comparable
	 * scope field). */
	readonly scopeMatchesSelectedCapture: boolean | null
	/** The component's own declared cut (non-negative safe integer) or `null`. */
	readonly cut: number | null
	readonly reasons: readonly string[]
}

export interface EnvelopeAdmission {
	readonly declared: number | null
	readonly supported: boolean
	readonly reasons: readonly string[]
}

export interface RecordAdmission {
	readonly envelope: EnvelopeAdmission
	/** The selected capture's own cut (the committed ledger revision). */
	readonly selectedCut: number | null
	readonly graph: ComponentAdmission
	readonly timeline: ComponentAdmission
	readonly attemptEconomics: ComponentAdmission
	readonly sameCutJuxtaposition: boolean
	readonly sameCutJuxtapositionReasons: readonly string[]
}

/** Whether a component admission permits ANY qualified claim at all. */
export function componentAdmitted(admission: ComponentAdmission): boolean {
	return admission.status === "admitted" || admission.status === "legacy"
}

function nonEmptyText(value: unknown, max = 256): string | null {
	return typeof value === "string" && value.length > 0 && value.length <= max ? value : null
}

function nonNegativeSafeInt(value: unknown): number | null {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null
}

interface ComponentAdmissionInput {
	readonly present: boolean
	readonly componentClass: SchemaClass
	readonly envelopeSupported: boolean
	readonly scopeMatches: boolean | null
	readonly cut: number | null
	readonly selectedCut: number | null
	readonly absentReason: string
	readonly versionUnsupportedReason: string
	readonly identityReason: string
	readonly cutMissingReason: string
	readonly cutMismatchReason: string
}

function admitComponent(i: ComponentAdmissionInput): ComponentAdmission {
	if (!i.present) {
		return { status: "unavailable", scopeMatchesSelectedCapture: null, cut: null, reasons: [i.absentReason] }
	}
	if (i.componentClass === "unsupported" || i.componentClass === "unreadable") {
		return {
			status: "invalid",
			scopeMatchesSelectedCapture: i.scopeMatches,
			cut: i.cut,
			reasons: [i.versionUnsupportedReason],
		}
	}
	if (!i.envelopeSupported) {
		// An unsupported/unreadable envelope cannot authorize nested quantities by
		// checking only a nested version.
		return {
			status: "invalid",
			scopeMatchesSelectedCapture: i.scopeMatches,
			cut: i.cut,
			reasons: ["outer_schema_version_not_supported"],
		}
	}
	const reasons: string[] = []
	if (i.scopeMatches === false) reasons.push(i.identityReason)
	if (i.cut === null) reasons.push(i.cutMissingReason)
	else if (i.selectedCut === null) reasons.push("selected_capture_cut_missing")
	else if (i.cut !== i.selectedCut) reasons.push(i.cutMismatchReason)
	if (reasons.length > 0) {
		return { status: "invalid", scopeMatchesSelectedCapture: i.scopeMatches, cut: i.cut, reasons }
	}
	return {
		status: i.componentClass === "legacy_v1" ? "legacy" : "admitted",
		scopeMatchesSelectedCapture: i.scopeMatches,
		cut: i.cut,
		reasons: i.componentClass === "legacy_v1" ? ["legacy_v1_historical_non_comparable"] : [],
	}
}

function dedupeReasons(reasons: readonly string[]): string[] {
	const seen = new Set<string>()
	const out: string[] = []
	for (const r of reasons) {
		if (seen.has(r)) continue
		seen.add(r)
		out.push(r)
	}
	return out
}
/**
 * ACT-CLINEMM-TDP-04-C2 — the SINGLE composed admission authority for a
 * captured allocation-evidence record.
 *
 * It evaluates the envelope and every optional component BEFORE any derived
 * claim is certified. A component is attributed to the selected capture only
 * when its own scope identity AND its own cut agree with the capture's
 * identity and committed cut. Equal revision alone, or a valid nested version
 * under an unsupported envelope, is never sufficient.
 */
export function admitRecord(record: Record<string, unknown>): RecordAdmission {
	const versions = classifyRecordVersions(record)
	const envelopeReasons: string[] = []
	if (versions.outer.declared === null) envelopeReasons.push("outer_schema_version_missing_or_unreadable")
	else if (!versions.outer.supported) envelopeReasons.push("outer_schema_version_not_supported")
	const envelopeSupported = versions.outer.supported

	const identity = isRecord(record.identity) ? record.identity : null
	const recSession = identity !== null ? nonEmptyText(identity.sessionId) : null
	const recTask = identity !== null ? nonEmptyText(identity.taskId) : null
	const selectedIdentityPresent = recSession !== null && recTask !== null
	const committed = isRecord(record.committed) ? record.committed : null
	const selectedCut = committed !== null ? nonNegativeSafeInt(committed.ledgerRevision) : null

	// --- committedDecomposition --------------------------------------------
	const graph = isRecord(record.committedDecomposition) ? record.committedDecomposition : null
	const graphIdentity = graph !== null && isRecord(graph.identity) ? graph.identity : null
	const graphSession = graphIdentity !== null ? nonEmptyText(graphIdentity.sessionId) : null
	const graphTask = graphIdentity !== null ? nonEmptyText(graphIdentity.taskId) : null
	const graphScopeMatches =
		graph === null ? null : selectedIdentityPresent && graphSession === recSession && graphTask === recTask
	const graphCut = graph !== null && isRecord(graph.ledger) ? nonNegativeSafeInt(graph.ledger.revision) : null
	const graphAdmission = admitComponent({
		present: graph !== null,
		componentClass: versions.graph.class,
		envelopeSupported,
		scopeMatches: graphScopeMatches,
		cut: graphCut,
		selectedCut,
		absentReason: "graph_component_absent",
		versionUnsupportedReason: "graph_component_version_unsupported",
		identityReason: "graph_identity_missing_or_mismatch",
		cutMissingReason: "graph_cut_missing",
		cutMismatchReason: "graph_cut_mismatch",
	})

	// --- evolutionTimeline --------------------------------------------------
	const timeline = isRecord(record.evolutionTimeline) ? record.evolutionTimeline : null
	const timelineScope = timeline !== null && isRecord(timeline.scope) ? timeline.scope : null
	const timelineSession = timelineScope !== null ? nonEmptyText(timelineScope.sessionId) : null
	const timelineTask = timelineScope !== null ? nonEmptyText(timelineScope.taskId) : null
	const timelineScopeMatches =
		timeline === null ? null : selectedIdentityPresent && timelineSession === recSession && timelineTask === recTask
	const timelineCut = timeline !== null ? nonNegativeSafeInt(timeline.snapshotRevision) : null
	const timelineDeclaredUnavailable = timeline !== null && timeline.available === false
	const timelineAdmission: ComponentAdmission = timelineDeclaredUnavailable
		? {
				status: "unavailable",
				scopeMatchesSelectedCapture: timelineScopeMatches,
				cut: timelineCut,
				reasons: ["timeline_unavailable_subrecord"],
			}
		: admitComponent({
				present: timeline !== null,
				componentClass: versions.timeline.class,
				envelopeSupported,
				scopeMatches: timelineScopeMatches,
				cut: timelineCut,
				selectedCut,
				absentReason: "timeline_component_absent",
				versionUnsupportedReason: "timeline_component_version_unsupported",
				identityReason: "timeline_scope_mismatch",
				cutMissingReason: "timeline_cut_missing",
				cutMismatchReason: "timeline_cut_mismatch",
			})

	// --- attemptEconomics ---------------------------------------------------
	// The producer's economics capture declares an origin and a capture cut, but
	// NO session/task identity of its own: its binding to the selected capture is
	// the outer identity pair plus this capture cut. `observationEpoch` encodings
	// (numeric there, string in the timeline) are NEVER equated.
	const econ = isRecord(record.attemptEconomics) ? record.attemptEconomics : null
	const econCapture = econ !== null && isRecord(econ.capture) ? econ.capture : null
	const econOrigin = econCapture !== null ? nonEmptyText(econCapture.origin) : null
	const econCut = econCapture !== null ? nonNegativeSafeInt(econCapture.capturedLedgerRevision) : null
	const econOriginValid = econOrigin === "live" || econOrigin === "retained"
	let economicsAdmission = admitComponent({
		present: econ !== null,
		componentClass: versions.attemptEconomics.class,
		envelopeSupported,
		scopeMatches: econ === null ? null : selectedIdentityPresent,
		cut: econCut,
		selectedCut,
		absentReason: "attempt_economics_subrecord_absent",
		versionUnsupportedReason: "attempt_economics_version_unsupported",
		identityReason: "selected_capture_identity_missing",
		cutMissingReason: "attempt_economics_capture_cut_missing",
		cutMismatchReason: "attempt_economics_capture_cut_mismatch",
	})
	if (componentAdmitted(economicsAdmission) && !econOriginValid) {
		economicsAdmission = {
			status: "invalid",
			scopeMatchesSelectedCapture: economicsAdmission.scopeMatchesSelectedCapture,
			cut: economicsAdmission.cut,
			reasons: ["attempt_economics_capture_scope_or_cut_invalid"],
		}
	}

	// --- same-cut juxtaposition (permission to compare, never to join) ------
	const rawSameCutReasons: string[] = []
	if (!envelopeSupported) rawSameCutReasons.push("outer_schema_version_not_supported")
	if (committed === null) rawSameCutReasons.push("selected_capture_cut_missing")
	else if (selectedCut === null) rawSameCutReasons.push("committed_cut_missing")
	if (graph === null) rawSameCutReasons.push("graph_component_absent")
	if (timeline === null && econ === null) rawSameCutReasons.push("no_second_component_present")
	if (graphAdmission.status === "invalid") rawSameCutReasons.push(...graphAdmission.reasons)
	if (timelineAdmission.status === "invalid") rawSameCutReasons.push(...timelineAdmission.reasons)
	if (economicsAdmission.status === "invalid") rawSameCutReasons.push(...economicsAdmission.reasons)
	const sameCutJuxtapositionReasons = dedupeReasons(rawSameCutReasons)
	return {
		envelope: { declared: versions.outer.declared, supported: envelopeSupported, reasons: envelopeReasons },
		selectedCut,
		graph: graphAdmission,
		timeline: timelineAdmission,
		attemptEconomics: economicsAdmission,
		sameCutJuxtaposition: sameCutJuxtapositionReasons.length === 0,
		sameCutJuxtapositionReasons,
	}
}
