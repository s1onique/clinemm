/**
 * VTK-02 W5 annotation overlay for the RENEWAL DECISION closure.
 *
 * ANNOTATION-ONLY overlay of `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts`.
 * Bodies are reproduced byte-for-byte from production; the only delta is `//@`.
 *
 * This overlay exists to test whether the pinned translator (LemmaScript
 * 0.6.21) can faithfully translate the CONSEQUENTIAL decision, not merely the
 * budget. If it cannot, the smallest semantic obstacle is recorded and the
 * branch is closed: no translator development is authorised.
 */
export type TWLProgressClassification =
	| "observation_recorded"
	| "no_observation_recorded"
	| "observation_unknown"
	| "owned_wait"
	| "external_blocker"

export type TWLRenewalDecisionKind =
	| "ordinary_renewal"
	| "grace_renewal"
	| "recovery_renewal"
	| "stagnation_exhausted"
	| "policy_disabled"

export interface TWLRenewalDecision {
	readonly kind: TWLRenewalDecisionKind
	readonly classification: TWLProgressClassification
	readonly reason: string
}

export interface ProgressSensitiveRenewalPolicy {
	readonly enabled: boolean
	readonly graceRenewalsWithoutProgress: number
	readonly strategyRecoveryAttempts: number
}

export interface TWLRenewalPolicyInput {
	readonly committedRenewals: number
	readonly receiptCredits: number
	readonly coverage: string
	readonly ownedWait: boolean
	readonly externalBlocker: boolean
}

export function renewalBudget(policy: ProgressSensitiveRenewalPolicy, receiptCredits: number): number {
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}

//@ verify
//@ ensures input.ownedWait ==> \result === "owned_wait"
//@ ensures (input.ownedWait === false && input.externalBlocker) ==> \result === "external_blocker"
export function classifyRenewalProgress(input: TWLRenewalPolicyInput): TWLProgressClassification {
	if (input.ownedWait) return "owned_wait"
	if (input.externalBlocker) return "external_blocker"
	if (input.coverage === "unknown") return "observation_unknown"
	if (!Number.isFinite(input.receiptCredits)) return "observation_unknown"
	if (input.receiptCredits > 0) return "observation_recorded"
	return "no_observation_recorded"
}
