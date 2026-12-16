/**
 * ACT-CLINEMM-VTK-03-C2 (W1.4) — INDEPENDENTLY CONSTRUCTED FINITE CASE IDENTITIES.
 *
 * These key sets are derived from the FROZEN DOMAIN DEFINITIONS ONLY. They are
 * deliberately NOT read from either execution stream and NOT derived from the
 * harness or the production driver: a substitution that keeps the row count and
 * the output agreement identical in BOTH streams is detectable only because the
 * expected identities are constructed here, independently.
 *
 * The identities are the exact strings both streams already print for the input
 * half of a row, so the frozen domain — not an implementation — is the source of
 * truth:
 *
 *   Budget       2 * 6 * 6 * 7 = 504   (enabled, grace, recovery, credits)
 *   Classifier   2^5           =  32   (five Boolean facts)
 *   Decision     2 * 5 * 2 * 2 =  40   (enabled, classification, exhausted, grace)
 *   Composition  2^5 * 2*2*2   = 256   (classifier facts + decision facts)
 *
 * Dafny prints a `bool` as `false`/`true` and JavaScript's template
 * interpolation prints the same, so the identity strings agree by construction
 * and the comparison is over IDENTITIES, never over row counts.
 */

/** The frozen finite domains, exactly as the committed harnesses enumerate them. */
export const BUDGET_ENABLES: readonly boolean[] = [false, true]
export const BUDGET_GRACES: readonly number[] = [-2, -1, 0, 1, 2, 3]
export const BUDGET_RECOVERIES: readonly number[] = [-2, -1, 0, 1, 2, 3]
export const BUDGET_CREDITS: readonly number[] = [-2, -1, 0, 1, 2, 3, 4]

/** The closed classification algebra of `TWLProgressClassification`. */
export const CLASSIFICATIONS: readonly string[] = [
	"observation_recorded",
	"no_observation_recorded",
	"observation_unknown",
	"owned_wait",
	"external_blocker",
]

export const BOOLS: readonly boolean[] = [false, true]

/** Budget: the FLAT `enabled,grace,recovery,credits,budget` row's input half. */
export function budgetCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const enabled of BUDGET_ENABLES)
		for (const grace of BUDGET_GRACES)
			for (const recovery of BUDGET_RECOVERIES)
				for (const credit of BUDGET_CREDITS) keys.push(`${enabled},${grace},${recovery},${credit}`)
	return keys
}

/** Classifier: the `#CLASSIFY` row's input half (five Boolean facts). */
export function classifierCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const ownedWait of BOOLS)
		for (const externalBlocker of BOOLS)
			for (const coverageUnknown of BOOLS)
				for (const creditsFinite of BOOLS)
					for (const creditsPositive of BOOLS)
						keys.push(`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive}`)
	return keys
}

/** Decision: the `#DECISION` row's input half. */
export function decisionCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const policyEnabled of BOOLS)
		for (const classification of CLASSIFICATIONS)
			for (const budgetExhausted of BOOLS)
				for (const withinGrace of BOOLS)
					keys.push(`${policyEnabled},${classification},${budgetExhausted},${withinGrace}`)
	return keys
}

/** Composition: the `#COMPOSE` row's input half. */
export function compositionCaseKeys(): readonly string[] {
	const keys: string[] = []
	for (const ownedWait of BOOLS)
		for (const externalBlocker of BOOLS)
			for (const coverageUnknown of BOOLS)
				for (const creditsFinite of BOOLS)
					for (const creditsPositive of BOOLS)
						for (const policyEnabled of BOOLS)
							for (const budgetExhausted of BOOLS)
								for (const withinGrace of BOOLS)
									keys.push(
										`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive},${policyEnabled},${budgetExhausted},${withinGrace}`,
									)
	return keys
}
