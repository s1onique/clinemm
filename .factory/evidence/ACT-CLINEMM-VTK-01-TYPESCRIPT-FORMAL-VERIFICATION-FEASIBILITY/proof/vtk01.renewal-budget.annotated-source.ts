export interface ProgressSensitiveRenewalPolicy {
	/** DEFAULT OFF. With the policy disabled the existing behaviour is conserved. */
	readonly enabled: boolean
	/** Renewals allowed after the FIRST covered no-progress interval. */
	readonly graceRenewalsWithoutProgress: number
	/** Bounded strategy-recovery opportunities allowed per item. */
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
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}
