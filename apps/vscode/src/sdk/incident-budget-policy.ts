/**
 * ACT-CLINEMM-IEBC-01-C2 — THE ONE OPERATOR-CONFIGURABLE INCIDENT SNAPSHOT
 * BYTE BUDGET.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 *
 * IEBC-01 / C1 established the incident snapshot byte bound as a HARD
 * constant (`MAX_INCIDENT_BYTES = 2 MiB`) inside
 * `automatic-incident-capture.ts`. The 2026-12-28 operator incident showed
 * the cost of that fixed bound: the incident's own snapshot byte bound
 * dropped diagnostically essential singleton snapshots that could have
 * fit, while the operator had no supported way to ask for a larger bound.
 *
 * This module is the SINGLE, NORMALIZED, IMMUTABLE resolution of that
 * bound. One operator-owned environment setting
 * (`CLINEMM_INCIDENT_MAX_MIB`) maps deterministically to three derived
 * budgets:
 *
 *   per-incident persisted document P   = MiB * 1,048,576
 *   aggregate retained primary docs  A  = max(12 MiB, 4 * P)
 *   export uncompressed member bytes E  = 4 * P
 *
 * The retained incident COUNT stays the incumbent 4. The hard ceilings for
 * this ACT are P <= 8 MiB, A <= 32 MiB, E <= 32 MiB: there is NO unlimited
 * branch. No workspace, model or tool input can widen the policy, and
 * incident data can never authorize a larger budget.
 *
 * THE RESOLUTION IS PROCESS-START STABLE
 * --------------------------------------
 *
 * The effective policy is resolved ONCE per process from the operator
 * environment and cached. Restarting the extension host is the supported
 * way to change it. A mid-flight environment re-read is deliberately NOT
 * performed, so one capture operation and its persistence / retention /
 * export composition observe the SAME immutable policy object.
 *
 * INVALID INPUT IS REJECTED DETERMINISTICALLY
 * -------------------------------------------
 *
 * A non-canonical, empty, fractional, negative, unsafe, suffixed,
 * overflowing or out-of-range value is rejected with a bounded, safe
 * diagnostic that NEVER echoes the raw environment value, and the
 * DEFAULT 8 MiB applies. There is no silent clamping, and 0 is
 * never interpreted as "unlimited".
 */

/** The operator-owned environment knob. */
export const INCIDENT_BUDGET_ENV_VAR = "CLINEMM_INCIDENT_MAX_MIB"

/**
 * The DEFAULT per-incident bound, in MiB.
 *
 * ACT-CLINEMM-IEBC-01-C4: the normal incident budget is 8 MiB. The
 * 2026-12-28 operator incident showed that the incumbent 2 MiB default
 * evicted the incident's own diagnostically important singleton snapshots
 * while the warranted diagnosis needed a larger bound. 8 MiB is the
 * normal budget now; an EXPLICIT `CLINEMM_INCIDENT_MAX_MIB=2` still
 * selects the low-budget mode with the SAME strict range and ceilings.
 */
export const INCIDENT_BUDGET_DEFAULT_MIB = 8

/** The inclusive lower bound of the operator setting, in MiB. */
export const INCIDENT_BUDGET_MIN_MIB = 2

/** The inclusive upper bound of the operator setting (this ACT's hard cap). */
export const INCIDENT_BUDGET_MAX_MIB = 8

/** Bytes in one MiB (binary). */
export const BYTES_PER_MIB = 1024 * 1024

/**
 * The aggregate retained primary-document FLOOR, in bytes: the incumbent
 * `MAX_TOTAL_INCIDENT_BYTES`. The effective aggregate is
 * `max(this, 4 * P)`.
 */
export const INCIDENT_AGGREGATE_BYTES_FLOOR = 12 * 1024 * 1024

/** The incumbent retained incident count. Unchanged by this ACT. */
export const INCIDENT_RETAINED_COUNT = 4

/**
 * How the effective per-incident bound was decided.
 *
 * - `operator_environment` — a valid `CLINEMM_INCIDENT_MAX_MIB` was applied.
 * - `default` — the setting was absent; the DEFAULT 8 MiB budget applies.
 * - `invalid_default` — the setting was present but INVALID; the SAME
 *   absent-setting DEFAULT 8 MiB budget applies with a bounded reason.
 *
 * ACT-CLINEMM-IEBC-01-C4: a valid `8` and an invalid `08` resolve to the SAME
 * numerical quota but a DIFFERENT classification. Capacity alone therefore
 * never discriminates them; the classification and the bounded reason are the
 * load-bearing part of the contract.
 */
export type IncidentBudgetConfigSource = "operator_environment" | "default" | "invalid_default"

/**
 * The bounded, safe reason an operator value was rejected.
 *
 * These are FIXED tokens. The raw environment value is NEVER echoed.
 */
export type IncidentBudgetInvalidReason = "empty" | "non_canonical_integer" | "out_of_range" | "unsafe_integer"

/**
 * The ONE normalized immutable budget policy for a capture operation and
 * its persistence / retention / export composition.
 */
export interface IncidentBudgetPolicy {
	/** P — the per-incident persisted-document bound, in bytes. */
	readonly perIncidentBytes: number
	/** A — the aggregate retained primary-document bound, in bytes. */
	readonly aggregateRetainedBytes: number
	/** E — the export uncompressed member bound, in bytes. */
	readonly exportMemberBytes: number
	/** The retained incident count (incumbent 4). */
	readonly retainedIncidentCount: number
	/** The effective operator selection in MiB. */
	readonly configuredMib: number
	/** How the bound was decided. */
	readonly configSource: IncidentBudgetConfigSource
	/** The bounded invalid reason, only when `configSource` is `invalid_default`. */
	readonly invalidReason?: IncidentBudgetInvalidReason
	/** The operator setting name, disclosed without its value. */
	readonly envVarName: string
}

/**
 * Build the immutable policy for a validated MiB selection.
 *
 * The arithmetic is CHECKED: every derived value is a safe integer and is
 * bounded by this ACT's hard ceilings. There is no unlimited branch.
 */
function policyForMib(
	mib: number,
	configSource: IncidentBudgetConfigSource,
	invalidReason?: IncidentBudgetInvalidReason,
): IncidentBudgetPolicy {
	const perIncidentBytes = mib * BYTES_PER_MIB
	// max(12 MiB, 4 * P): the derived aggregate is never smaller than the
	// incumbent floor and never larger than 4 * P.
	const aggregateRetainedBytes = Math.max(INCIDENT_AGGREGATE_BYTES_FLOOR, perIncidentBytes * INCIDENT_RETAINED_COUNT)
	const exportMemberBytes = perIncidentBytes * 4
	return Object.freeze({
		perIncidentBytes,
		aggregateRetainedBytes,
		exportMemberBytes,
		retainedIncidentCount: INCIDENT_RETAINED_COUNT,
		configuredMib: mib,
		configSource,
		...(invalidReason ? { invalidReason } : {}),
		envVarName: INCIDENT_BUDGET_ENV_VAR,
	})
}

/**
 * Resolve the effective budget policy from an operator environment.
 *
 * Pure and deterministic: the same environment always yields the same
 * immutable policy object.
 */
export function resolveIncidentBudgetPolicy(env: Readonly<Record<string, string | undefined>>): IncidentBudgetPolicy {
	const raw = env[INCIDENT_BUDGET_ENV_VAR]
	if (raw === undefined) {
		return policyForMib(INCIDENT_BUDGET_DEFAULT_MIB, "default")
	}
	if (raw.length === 0) {
		return policyForMib(INCIDENT_BUDGET_DEFAULT_MIB, "invalid_default", "empty")
	}
	// A CANONICAL base-10 integer: no leading '-', no '+', no whitespace, no
	// suffix, no decimal point, no exponent, and NO LEADING ZERO. The
	// pattern rejects every non-canonical form before any numeric parse.
	// `0` is out of range.
	//
	// ACT-CLINEMM-IEBC-01-C3 (R03): the pre-correction check accepted `"08"`
	// and `"0008"` because `/^[0-9]+$/` matches them and `Number("08")` is 8.
	// A canonical decimal integer has no redundant leading zero (`"0"` itself
	// is the only form that starts with one, and it is out of range).
	if (!/^(0|[1-9][0-9]*)$/.test(raw)) {
		return policyForMib(INCIDENT_BUDGET_DEFAULT_MIB, "invalid_default", "non_canonical_integer")
	}
	const parsed = Number(raw)
	if (!Number.isSafeInteger(parsed)) {
		return policyForMib(INCIDENT_BUDGET_DEFAULT_MIB, "invalid_default", "unsafe_integer")
	}
	if (parsed < INCIDENT_BUDGET_MIN_MIB || parsed > INCIDENT_BUDGET_MAX_MIB) {
		return policyForMib(INCIDENT_BUDGET_DEFAULT_MIB, "invalid_default", "out_of_range")
	}
	return policyForMib(parsed, "operator_environment")
}

/**
 * ACT-CLINEMM-IEBC-01-C3 (W2.1): the SAFE, NARROW budget provenance that
 * travels WITH a captured incident and its export manifest.
 *
 * It records WHAT budget admitted this capture (the derived P/A/E, the
 * retained count, the unit and how the value was decided). It NEVER carries
 * the raw operator environment value, and it NEVER grants capacity: the
 * effective policy is resolved from the environment only, so incident
 * metadata can never authorize a larger budget.
 *
 * A document persisted before this field existed has NO provenance. Absence
 * is reported as UNKNOWN — there is no historical retrofit.
 */
export const INCIDENT_BUDGET_PROVENANCE_SCHEMA_VERSION = 1

export interface IncidentBudgetProvenance {
	readonly schemaVersion: number
	/** The unit every byte figure below is expressed in. */
	readonly unit: "bytes"
	readonly perIncidentBytes: number
	readonly aggregateRetainedBytes: number
	readonly exportMemberBytes: number
	readonly retainedIncidentCount: number
	readonly configuredMib: number
	readonly configSource: IncidentBudgetConfigSource
	readonly invalidReason?: IncidentBudgetInvalidReason
	readonly envVarName: string
}

/** Build the safe provenance of ONE resolved policy. */
export function incidentBudgetProvenance(policy: IncidentBudgetPolicy): IncidentBudgetProvenance {
	return Object.freeze({
		schemaVersion: INCIDENT_BUDGET_PROVENANCE_SCHEMA_VERSION,
		unit: "bytes" as const,
		perIncidentBytes: policy.perIncidentBytes,
		aggregateRetainedBytes: policy.aggregateRetainedBytes,
		exportMemberBytes: policy.exportMemberBytes,
		retainedIncidentCount: policy.retainedIncidentCount,
		configuredMib: policy.configuredMib,
		configSource: policy.configSource,
		...(policy.invalidReason ? { invalidReason: policy.invalidReason } : {}),
		envVarName: policy.envVarName,
	})
}

/** The truthful placeholder for a document that carries NO provenance. */
export function unknownIncidentBudgetProvenance(): { readonly schemaVersion: number; readonly status: "UNKNOWN" } {
	return Object.freeze({ schemaVersion: INCIDENT_BUDGET_PROVENANCE_SCHEMA_VERSION, status: "UNKNOWN" as const })
}

/**
 * The process-start stable effective policy.
 *
 * Resolved ONCE from the operator environment and cached. A later change
 * to `process.env` does NOT change the effective policy: the extension
 * host restart is the supported way to change it.
 */
let effectivePolicy: IncidentBudgetPolicy | undefined

export function getEffectiveIncidentBudgetPolicy(): IncidentBudgetPolicy {
	if (effectivePolicy === undefined) {
		effectivePolicy = resolveIncidentBudgetPolicy(process.env)
	}
	return effectivePolicy
}

/**
 * The DEFAULT budget policy used when an allocator entrypoint is called
 * without an explicit policy. The incumbent exported constants remain the
 * DEFAULT/CEILING values for compatibility, not an alternate active policy.
 */
export function defaultIncidentBudgetPolicy(): IncidentBudgetPolicy {
	return getEffectiveIncidentBudgetPolicy()
}
