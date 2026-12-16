/**
 * VTK-02 W4.5 — SEMANTIC MUTANT 2: RECEIPT-CREDIT MULTIPLIER REMOVED.
 *
 * The receipt-credit term no longer scales the recovery allowance, so recorded
 * credits stop enlarging the budget. The v2 contract must reject this by
 * FORMAL VERIFICATION.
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
	return grace + recovery
}
