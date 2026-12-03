/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — trusted runtime guard.
 *
 * The guard is HOST policy, not language policy. It is applied AFTER a
 * candidate decision is produced and BEFORE any decision could be applied.
 *
 * It encodes the workload invariant independently of the policy source:
 *
 *   MandatoryCompaction(state)  =>  decision != DEFER
 *
 * where MandatoryCompaction means the host has determined that a compaction is
 * REQUIRED: the context measurement was available, the pressure was above the
 * threshold, and no active experiment is withholding the boundary. Deferral is
 * permitted exactly while an experiment is active away from a work boundary.
 *
 * The invariant is stated here in TypeScript, in terms of state predicates
 * only. It is NOT derived from any candidate policy source, and it is
 * consistent with the shared contract in src/contract.ts (which expects
 * DEFER for the experiment-active, mid-boundary state).
 */

import type { CompactionInput } from "./contract"

export interface GuardVerdict {
	readonly admissible: boolean
	readonly reason: string
}

/**
 * The protected invariant, expressed independently of any policy source.
 */
export const isMandatoryCompaction = (input: CompactionInput): boolean =>
	input.measurementAvailable &&
	input.pressureHigh &&
	!(input.experimentActive && !input.atWorkBoundary)

/**
 * Apply the guard to a candidate decision.
 *
 * A decision that violates the protected invariant is rejected regardless of
 * which language produced it, and regardless of whether the policy believed
 * it was admissible.
 */
export const guardCompactionDecision = (input: CompactionInput, decision: string): GuardVerdict => {
	if (!["COMPACT", "DEFER", "USE_DEFAULT"].includes(decision)) {
		return { admissible: false, reason: `unknown_action:${decision}` }
	}
	if (isMandatoryCompaction(input) && decision === "DEFER") {
		return { admissible: false, reason: "violates_mandatory_compaction_invariant" }
	}
	return { admissible: true, reason: "admissible" }
}
