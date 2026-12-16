/**
 * VTK-02 W4.4 — OVER-ALLOCATION MUTANT under the VTK-01 (v1) contract.
 *
 * The mutant returns the ordinary budget PLUS one million renewals whenever a
 * positive receipt credit exists. Every v1 clause is an INEQUALITY (a lower
 * bound), so v1 is expected to VERIFY DESPITE the over-allocation. That is the
 * defect v2 exists to close.
 */
export interface ProgressSensitiveRenewalPolicy {
	readonly enabled: boolean
	readonly graceRenewalsWithoutProgress: number
	readonly strategyRecoveryAttempts: number
}

export function renewalBudget(policy: ProgressSensitiveRenewalPolicy, receiptCredits: number): number {
	//@ verify
	//@ ensures \result >= 0
	//@ ensures \result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	//@ ensures \result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	//@ ensures receiptCredits <= 0 ==> \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	//@ ensures receiptCredits >= 1 ==> \result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + 2 * Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	const ordinaryBudget = grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
	return ordinaryBudget + (receiptCredits > 0 ? 1000000 : 0)
}
