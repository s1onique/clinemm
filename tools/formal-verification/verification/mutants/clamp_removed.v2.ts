/**
 * VTK-02 W4.5 — SEMANTIC MUTANT 1: NON-NEGATIVITY CLAMP REMOVED.
 *
 * The v2 contract must reject this by FORMAL VERIFICATION, not merely by a
 * source-binding hash mismatch (a hash mismatch is never counted as a proof
 * failure). This file is deliberately given an unrelated filename so that a
 * binding check cannot be the discriminator.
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
	const grace = Math.floor(policy.graceRenewalsWithoutProgress)
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}
