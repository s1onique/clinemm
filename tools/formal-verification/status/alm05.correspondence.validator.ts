/**
 * ALM-05 typed policy refusal — INDEPENDENT CORRESPONDENCE VALIDATOR (V).
 *
 * ACT-CLINEMM-ALM-05-C8 (W3b).
 *
 * The comparator validates COLLECTED rows (D/E/R/T) against the FROZEN manifest.
 * It is independent of the collectors: it reads neither the oracle stdout nor
 * the Elm/TS sources itself, and it NEVER trusts a row's own claim. Acceptance
 * is derived from recorded structure alone:
 *
 *   - exactly one row per required (arm, key); a missing, duplicate or foreign
 *     row is refused;
 *   - every row is bound to the run's source digest (a stale digest is refused);
 *   - the comparable facts equal the manifest's expected facts EXACTLY;
 *   - a row that matches ANOTHER key's expected facts is reported as SWAPPED
 *     (a stronger, more specific diagnosis than a plain field mismatch);
 *   - a fabricated acceptance marker (verified/accepted/verdict/pass/approved)
 *     in row metadata is refused;
 *   - D semantic guards: a `not_executed` claim requires dispatch
 *     `not_started` (no unsound no-start claim); a POLICY_REFUSED class
 *     requires the `policy_refused` presentation, and a non-refusal class may
 *     never carry it (no forged marker).
 *
 * Returning `accepted: true` requires ZERO reasons. A fixture cannot
 * manufacture native acceptance — this is correspondence evidence only.
 */
import {
	ALM05_CORRESPONDENCE_KEYS,
	ALM05_D_COLUMNS,
	ALM05_D_EXPECTED_FIELDS,
	type Alm05CorrespondenceArm,
} from "../verification/alm05.correspondence.manifest.ts"

/** A collected row handed to the independent validator. */
export interface Alm05CorrespondenceRow {
	readonly arm: Alm05CorrespondenceArm
	readonly key: string
	readonly sourceDigest: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
}

export interface Alm05CorrespondenceVerdict {
	readonly accepted: boolean
	readonly reasons: readonly string[]
	readonly comparableCount: number
	readonly mismatchCount: number
}

const SOURCE_DIGEST_PATTERN = /^[0-9a-f]{64}$/

/** Metadata keys that claim a verdict — never trusted, always refused. */
const FABRICATED_ACCEPTANCE_KEYS = ["verified", "accepted", "verdict", "pass", "approved", "ok"] as const

interface ExpectedCell {
	readonly arm: Alm05CorrespondenceArm
	readonly key: string
	readonly facts: Readonly<Record<string, string>>
}

/** Build the frozen expected-facts index from the manifest alone. */
export function buildAlm05ExpectedIndex(): readonly ExpectedCell[] {
	const cells: ExpectedCell[] = []
	for (const spec of ALM05_CORRESPONDENCE_KEYS) {
		for (const expectation of spec.arms) {
			if (expectation.arm === "D") {
				const subkey = spec.dSubkey
				if (subkey === undefined) continue
				const fields = ALM05_D_EXPECTED_FIELDS[subkey]
				const facts: Record<string, string> = {}
				for (let i = 0; i < ALM05_D_COLUMNS.length; i++) {
					facts[ALM05_D_COLUMNS[i]!] = fields[i]!
				}
				cells.push({ arm: "D", key: spec.key, facts })
				continue
			}
			cells.push({ arm: expectation.arm, key: spec.key, facts: expectation.expectedFacts })
		}
	}
	return cells
}

function factsEqual(
	actual: Readonly<Record<string, string>>,
	expected: Readonly<Record<string, string>>,
): boolean {
	const actualKeys = Object.keys(actual)
	const expectedKeys = Object.keys(expected)
	if (actualKeys.length !== expectedKeys.length) return false
	for (const name of expectedKeys) {
		if (actual[name] !== expected[name]) return false
	}
	return true
}

export function validateAlm05Correspondence(input: {
	readonly rows: readonly Alm05CorrespondenceRow[]
	readonly sourceDigest: string
}): Alm05CorrespondenceVerdict {
	const reasons: string[] = []
	if (!SOURCE_DIGEST_PATTERN.test(input.sourceDigest)) {
		reasons.push("invalid_source_digest")
	}

	const expected = buildAlm05ExpectedIndex()
	const expectedByCell = new Map<string, Readonly<Record<string, string>>>()
	for (const cell of expected) expectedByCell.set(`${cell.arm}:${cell.key}`, cell.facts)

	const seenCount = new Map<string, number>()

	for (const row of input.rows) {
		const cell = `${row.arm}:${row.key}`
		if (row.metadata !== undefined) {
			for (const flag of FABRICATED_ACCEPTANCE_KEYS) {
				if (Object.prototype.hasOwnProperty.call(row.metadata, flag)) {
					reasons.push(`fabricated_acceptance:${cell}`)
					break
				}
			}
		}
		seenCount.set(cell, (seenCount.get(cell) ?? 0) + 1)

		const expectedFacts = expectedByCell.get(cell)
		if (expectedFacts === undefined) {
			reasons.push(`foreign_row:${cell}`)
			continue
		}
		if (row.sourceDigest !== input.sourceDigest) {
			reasons.push(`stale_row:${cell}`)
		}
		if (row.arm === "D") {
			const dispatch = row.facts.dispatch
			const executed = row.facts.executed
			if (executed === "not_executed" && dispatch !== "not_started") {
				reasons.push(`no_start_claim_unsound:${cell}`)
			}
			const resultClass = row.facts.resultClass
			const presentation = row.facts.presentation
			if (resultClass === "POLICY_REFUSED" && presentation !== "policy_refused") {
				reasons.push(`forged_marker:${cell}`)
			}
			if (resultClass !== "POLICY_REFUSED" && presentation === "policy_refused") {
				reasons.push(`false_refusal_class:${cell}`)
			}
		}
		if (!factsEqual(row.facts, expectedFacts)) {
			let swappedWith: string | undefined
			for (const [otherCell, otherFacts] of expectedByCell) {
				if (otherCell === cell) continue
				const otherArm = otherCell.split(":")[0]
				if (otherArm !== row.arm) continue
				if (factsEqual(row.facts, otherFacts)) {
					swappedWith = otherCell
					break
				}
			}
			if (swappedWith !== undefined) {
				reasons.push(`swapped_row:${cell}<-${swappedWith}`)
			} else {
				reasons.push(`field_mismatch:${cell}`)
			}
		}
	}

	for (const [cell, count] of seenCount) {
		if (count > 1) reasons.push(`duplicate_row:${cell}`)
	}
	for (const cell of expectedByCell.keys()) {
		if ((seenCount.get(cell) ?? 0) === 0) reasons.push(`missing_row:${cell}`)
	}

	return {
		accepted: reasons.length === 0,
		reasons,
		comparableCount: expected.length,
		mismatchCount: reasons.length,
	}
}
