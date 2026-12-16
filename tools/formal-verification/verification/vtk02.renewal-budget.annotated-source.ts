/**
 * VTK-02 annotation overlay for `renewalBudget` — contract `vtk02.renewal-budget.v2`.
 *
 * AUTHORITY: this file is an ANNOTATION-ONLY overlay of the production source
 * `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts`. The executable
 * body below is reproduced byte-for-byte from that source; the ONLY delta is
 * the `//@` annotation block. `qualify.sh` proves that conservation before it
 * will verify anything: delete the `//@` lines, and the remaining text must
 * hash to the extracted production span.
 *
 * The v2 contract is STRICTLY STRONGER than the VTK-01 v1 contract. v1 was
 * satisfied by a mutant that ALLOCATED A MILLION EXTRA RENEWALS; v2 is not.
 * RB01 (the exact formula) is the principal functional-correctness property.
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
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}
