/**
 * ACT-CLINEMM-OPD-01-C5-C1 — NATIVE GATE RECEIPT AUTHORITY CONSERVATION.
 *
 * WHY THIS FILE EXISTS. The C5 native consumer (`validateOpdGateReceipt`) checked
 * the correspondence receipt's `CORP_ROW_IDS` and `SEAM_WITNESS_IDS` by CARDINALITY
 * only (`ids.length === expected`). Equal cardinality is NOT equal membership: a
 * same-count substitution (an expected id replaced by an unrelated one) or a
 * duplicate replacing a different expected id would still satisfy a length check.
 * The production correspondence driver already enforced the exact set/multiplicity
 * internally, but the native CONSUMER must conserve that same authority so a
 * substituted receipt cannot pass.
 *
 * This module is the ONE pure (compiled-dist-free) source of the expected identity
 * sets and the exact-set comparator:
 *   - `OPD_CORP_EXPECTED_ROW_IDS`  the authoritative 27 CORP row ids (moved here so
 *     the driver and the consumer share ONE definition — never a second roster);
 *   - `OPD_EXPECTED_SEAM_WITNESS_IDS` the authoritative 33 SEAM witness ids,
 *     derived from the frozen roster `opd01c5.witness.roster.ts` (the roster is the
 *     authority; the ids are never reconstructed independently).
 *
 * It must NOT import the compiled @cline dist (the native gate imports this module
 * BEFORE the AFV preflight / dist importer spawn). The roster module is dist-free.
 */
import { OPD_EXPECTED_WITNESSES } from "./opd01c5.witness.roster.ts"

/** The authoritative 27 CORP independent-oracle row ids (B01a–r, MV1–4, W2b, QF4a, D02a/b, QF7). */
export const OPD_CORP_EXPECTED_ROW_IDS: readonly string[] = [
	"B01a", "B01b", "B01c", "B01d", "B01e", "B01f", "B01g", "B01h", "B01i",
	"B01j", "B01k", "B01l", "B01m", "B01n", "B01o", "B01p", "B01q", "B01r",
	"MV1", "MV2", "MV3", "MV4", "W2b", "QF4a", "D02a", "D02b", "QF7",
]

/** The authoritative 33 SEAM witness ids, derived from the frozen roster (single source). */
export const OPD_EXPECTED_SEAM_WITNESS_IDS: readonly string[] = OPD_EXPECTED_WITNESSES.map((w) => w.id)

export interface IdentityListParse {
	/** Well-formed, non-empty identity tokens in observed order. */
	readonly ids: readonly string[]
	/** Malformed/empty tokens (never silently dropped). */
	readonly malformed: readonly string[]
	/** True when the raw value was absent/empty. */
	readonly absent: boolean
}

/**
 * Parse a comma-separated identity list from a receipt value. An absent or empty
 * value is recorded as absent (never read as "matches nothing, therefore fine");
 * an empty token or a token carrying whitespace/separators is recorded as
 * malformed. Nothing is silently discarded.
 */
export function parseIdentityList(raw: string | null | undefined): IdentityListParse {
	if (raw === null || raw === undefined) return { ids: [], malformed: [], absent: true }
	if (raw.length === 0) return { ids: [], malformed: [], absent: true }
	const parts = raw.split(",")
	const ids: string[] = []
	const malformed: string[] = []
	for (const part of parts) {
		if (part.length === 0 || !/^[A-Za-z0-9_.:-]+$/.test(part)) malformed.push(JSON.stringify(part))
		else ids.push(part)
	}
	return { ids, malformed, absent: false }
}

export interface ExactIdentitySetVerdict {
	readonly ok: boolean
	readonly expectedCount: number
	readonly observedCount: number
	readonly missing: readonly string[]
	readonly duplicate: readonly string[]
	readonly unexpected: readonly string[]
	readonly malformed: readonly string[]
	readonly reasons: readonly string[]
}

/**
 * The ONE exact identity-set comparator shared by the native gate consumer and its
 * controls. Order-insensitive membership (the driver's own witness/CORP validation
 * is set-based), but membership and MULTIPLICITY 1 are enforced exactly:
 *   - every expected id must appear exactly once;
 *   - no unexpected id may appear;
 *   - no duplicate observed id (an expected id repeated, or an unexpected repeat);
 *   - absent/empty/malformed lists are refused.
 * The total count is a diagnostic only and is never the acceptance criterion.
 */
export function validateExactIdentitySet(
	expected: readonly string[],
	observed: IdentityListParse,
): ExactIdentitySetVerdict {
	const reasons: string[] = []
	const expectedSet = new Set<string>()
	const duplicateExpected: string[] = []
	for (const id of expected) {
		if (expectedSet.has(id)) duplicateExpected.push(id)
		else expectedSet.add(id)
	}
	if (duplicateExpected.length > 0) {
		reasons.push(`authoritative expected set contains duplicate id(s): ${duplicateExpected.join(", ")}`)
	}

	const counts = new Map<string, number>()
	for (const id of observed.ids) counts.set(id, (counts.get(id) ?? 0) + 1)

	const missing: string[] = []
	const duplicate: string[] = []
	const unexpected: string[] = []
	for (const id of expectedSet) {
		const c = counts.get(id) ?? 0
		if (c === 0) missing.push(id)
		else if (c > 1) duplicate.push(id)
	}
	for (const [id, c] of counts) {
		if (!expectedSet.has(id)) {
			unexpected.push(id)
			if (c > 1) duplicate.push(id)
		}
	}

	if (observed.absent) reasons.push("identity list is absent/empty")
	if (observed.malformed.length > 0) reasons.push(`malformed identity token(s): ${observed.malformed.join(", ")}`)
	if (missing.length > 0) reasons.push(`missing expected id(s): ${missing.join(", ")}`)
	if (duplicate.length > 0) reasons.push(`duplicate id(s): ${duplicate.join(", ")}`)
	if (unexpected.length > 0) reasons.push(`unexpected id(s): ${unexpected.join(", ")}`)

	return {
		ok: reasons.length === 0,
		expectedCount: expected.length,
		observedCount: observed.ids.length,
		missing,
		duplicate,
		unexpected,
		malformed: observed.malformed,
		reasons,
	}
}
