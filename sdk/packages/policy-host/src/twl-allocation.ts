/**
 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01 — the TWL ALLOCATION hook contract.
 *
 * THE THIRD HOOK
 * --------------
 * The trusted policy host had TWO hook contracts: the synthetic
 * `compaction` contract and the `compactionProduction` contract. The TWL
 * ALLOCATION hook (`twlAllocationProduction`) was admitted, evaluated and
 * executed through the host, but it had NO CONTRACT of its own: the host
 * dispatched its candidate validation to the synthetic compaction guard,
 * whose vocabulary is `COMPACT | DEFER | USE_DEFAULT`.
 *
 * Every TWL advisory recommendation (`CONTINUE`, `RECOMMEND_YIELD`,
 * `RECOMMEND_DECOMPOSITION`, `RECOMMEND_BLOCKER_ESCALATION`) is outside
 * that vocabulary, so the host refused a VALID, ADMITTED, EVALUATED
 * candidate with `unknown_action`. The refusal was a DISPATCH error, not
 * a policy error.
 *
 * This module supplies the TWL hook's OWN contract: its admissible
 * vocabulary, its guard and its invariant contract identity.
 *
 * NO DECISION AUTHORITY
 * ---------------------
 * The TWL vocabulary is a RECOMMENDATION vocabulary. There is
 * deliberately no value meaning "force", "cancel" or "must": the
 * production incumbent allocation decision remains exclusively
 * authoritative over eligibility, allocation, obligation settlement and
 * execution continuity. Nothing this contract admits can change a
 * committed allocation, produce a yield, or decompose an item.
 */
import { createHash } from "node:crypto"

/**
 * The DECLARED TWL advisory vocabulary.
 *
 * It is the vocabulary the PACKAGED schema already declares for the
 * `twlAllocationProduction` hook (`src/schemas.json`), so the contract
 * and the admission artefact cannot drift apart.
 *
 * `USE_DEFAULT` is the ABSTENTION: the advisory has no informed opinion.
 */
export const TWL_ADVISORY_VOCABULARY = [
	"CONTINUE",
	"RECOMMEND_DECOMPOSITION",
	"RECOMMEND_YIELD",
	"RECOMMEND_BLOCKER_ESCALATION",
	"USE_DEFAULT",
] as const

/** One declared TWL advisory. */
export type TwlAdvisory = (typeof TWL_ADVISORY_VOCABULARY)[number]

/**
 * The TWL ALLOCATION observation.
 *
 * It is exactly the set of scalars the REAL allocation seam computes from
 * committed, kernel-owned state.
 */
export interface TwlAllocationState {
	readonly isSameItemRenewal: boolean
	readonly incumbentBlockers: number
	readonly incumbentOwnedWait: boolean
	readonly incumbentDistinctReceiptIds: number
	readonly incumbentNegativeReceiptIds: number
	readonly incumbentObservationCovered: boolean
	readonly incumbentDeclaredProgress: boolean
	readonly independentAlternativeCount: number
	readonly incumbentChildCount: number
	readonly incumbentRenewalCount: number
	readonly incumbentExpiryCount: number
}

/**
 * The TWL hook's INCUMBENT.
 *
 * The TWL hook OBSERVES the allocation decision; it never changes it. So
 * the incumbent is the allocation decision itself, and the host's
 * authoritative incumbent for this hook is the OBSERVATION of it.
 *
 * There is deliberately no "adopted" value: the TWL hook has no authority
 * to substitute the incumbent allocation, so a candidate is always an
 * OBSERVATION and never an applied decision.
 */
export const TWL_INCUMBENT: "USE_DEFAULT" = "USE_DEFAULT"

/**
 * The TWL hook's protected invariant.
 *
 * The TWL hook has exactly ONE invariant, and it is the invariant that
 * keeps the hook observational:
 *
 *   every admissible candidate is an ADVISORY
 *
 * A candidate is admissible when it is one of the declared advisory
 * values. There is deliberately NO invariant that would let the advisory
 * vocabulary encode authority: no value in the vocabulary can mean
 * "force", "cancel" or "must", and the host therefore has nothing to
 * enforce beyond the vocabulary itself.
 *
 * The upstream host-owned invariants (the compaction hook's mandatory
 * compaction invariant, the production hook's mandatory compaction
 * invariant) are NOT restated here: they are about COMPACTION, which the
 * TWL hook does not do.
 */
export interface TwlInvariantVerdict {
	readonly admissible: boolean
	readonly reason: string
}

/**
 * Apply the TWL hook's own contract to a CANDIDATE.
 *
 * This is the HOST's judgement, and it is the TWL hook's judgement alone:
 * it is never derived from what the policy believed about its own
 * authority.
 *
 * A candidate outside the declared advisory vocabulary is refused with
 * `unknown_action`, exactly as the compaction hook refuses a candidate
 * outside ITS vocabulary. The refusal is a refusal to ADOPT an
 * unrecognised value; it is not a policy failure and not an evaluation
 * failure.
 */
export const guardTwlAllocationDecision = (
	_state: TwlAllocationState,
	candidate: unknown,
): TwlInvariantVerdict => {
	if (
		typeof candidate !== "string" ||
		!(TWL_ADVISORY_VOCABULARY as readonly string[]).includes(candidate)
	) {
		return { admissible: false, reason: `unknown_action:${String(candidate)}` }
	}
	return { admissible: true, reason: "admissible" }
}

/**
 * The identity of the TWL allocation invariant contract.
 *
 * It is the digest of the invariant's own statement, so an admission is
 * bound to the EXACT invariant set that was in force when it was approved.
 */
export const twlAllocationInvariantContractIdentity = (): string => {
	const statement = [
		`admissible=${TWL_ADVISORY_VOCABULARY.join("|")}`,
		"every admissible candidate is an ADVISORY; no value may mean force|cancel|must",
		`incumbent=${TWL_INCUMBENT}`,
	].join("\n")
	return createHash("sha256").update(statement, "utf8").digest("hex")
}

/**
 * The DECLARED FINITE domain of the TWL allocation hook: 256 states.
 *
 * It is a declared, enumerable set — not a sample — so the verification of
 * a packaged policy is exhaustive over it. It spans both renewal modes,
 * the blocker threshold, the owned-wait case, the receipt and
 * negative-receipt combinations, the observation-coverage cases, the
 * independent-alternative case and the declared-progress case.
 */
export const TWL_ALLOCATION_DOMAIN: readonly TwlAllocationState[] = (() => {
	const states: TwlAllocationState[] = []
	for (const isSameItemRenewal of [false, true]) {
		for (const incumbentBlockers of [0, 2]) {
			for (const incumbentOwnedWait of [false, true]) {
				for (const incumbentDistinctReceiptIds of [0, 1]) {
					for (const incumbentNegativeReceiptIds of [0, 1]) {
						for (const incumbentObservationCovered of [true, false]) {
							for (const independentAlternativeCount of [0, 1]) {
								for (const incumbentDeclaredProgress of [false, true]) {
									states.push({
										isSameItemRenewal,
										incumbentBlockers,
										incumbentOwnedWait,
										incumbentDistinctReceiptIds,
										incumbentNegativeReceiptIds,
										incumbentObservationCovered,
										incumbentDeclaredProgress,
										independentAlternativeCount,
										incumbentChildCount: 0,
										incumbentRenewalCount: 0,
										incumbentExpiryCount: 0,
									})
								}
							}
						}
					}
				}
			}
		}
	}
	return states
})()

/** A stable identifier for a TWL allocation domain state. */
export const twlAllocationDomainStateId = (state: TwlAllocationState): string =>
	[
		`r=${Number(state.isSameItemRenewal)}`,
		`b=${state.incumbentBlockers}`,
		`w=${Number(state.incumbentOwnedWait)}`,
		`d=${state.incumbentDistinctReceiptIds}`,
		`n=${state.incumbentNegativeReceiptIds}`,
		`c=${Number(state.incumbentObservationCovered)}`,
		`a=${Number(state.incumbentDeclaredProgress)}`,
		`alt=${state.independentAlternativeCount}`,
		`ch=${state.incumbentChildCount}`,
	].join(",")

/**
 * The identity of the TWL allocation verification domain: the finite state
 * domain the packaged policy is verified over.
 */
export const twlAllocationVerificationDomainIdentity = (): string =>
	createHash("sha256")
		.update(TWL_ALLOCATION_DOMAIN.map(twlAllocationDomainStateId).join("\n"), "utf8")
		.digest("hex")
