/**
 * VTK-02 W4.4 — OVER-ALLOCATION MUTANT under the VTK-02 (v2) contract.
 *
 * Same executable mutant, v2 annotations. RB01 (the EXACT formula) must now
 * REJECT it: with a positive receipt credit the result exceeds the exact
 * budget by one million.
 */
export interface ProgressSensitiveRenewalPolicy {
	readonly enabled: boolean
	readonly graceRenewalsWithoutProgress: number
	readonly strategyRecoveryAttempts: number
}

export function renewalBudget(policy: ProgressSensitiveRenewalPolicy, receiptCredits: number): number {
	//@ verify
	//@ ensures \result >= 0
	//@ ensures \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts)) * (1 + Math.max(0, Math.floor(receiptCredits)))
	//@ ensures receiptCredits <= 0 ==> \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	//@ ensures policy.strategyRecoveryAttempts === 0 ==> \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	const ordinaryBudget = grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
	return ordinaryBudget + (receiptCredits > 0 ? 1000000 : 0)
}
