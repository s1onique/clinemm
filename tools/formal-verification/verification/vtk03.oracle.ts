/**
 * VTK-03 W2.1 - THE FROZEN PRODUCTION ORACLE.
 *
 * Mechanically extracted from ENTRY source
 *   ee0e97d2a961d7ac7e6d5bb0428ca35026994a3c:apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts
 * blob sha256 d7aa82177847d9903c5b8751556a4d963dcb9765f26be695dfb0c0b168739cc9
 *
 * This module is a TEST-ONLY conservation oracle. It is NEVER imported by
 * production, never installed by the root workspace and must not become an
 * additional renewal-policy authority. It exists so the extraction can be
 * shown to conserve the incumbent behaviour EXACTLY.
 */

export interface ProgressSensitiveRenewalPolicy {
	/** DEFAULT OFF. With the policy disabled the existing behaviour is conserved. */
	readonly enabled: boolean
	/** Renewals allowed after the FIRST covered no-progress interval. */
	readonly graceRenewalsWithoutProgress: number
	/** Bounded strategy-recovery opportunities allowed per item. */
	readonly strategyRecoveryAttempts: number
}

export const ORACLE_DEFAULT_POLICY: ProgressSensitiveRenewalPolicy = {
	enabled: false,
	graceRenewalsWithoutProgress: 1,
	strategyRecoveryAttempts: 1,
}

export type TWLProgressClassification =
	/**
	 * A qualifying HOST OBSERVATION is recorded for this lineage.
	 *
	 * This is a statement about RECEIPTS ONLY. It is NOT a statement that
	 * engineering progress occurred: a receipt records a verdict about an
	 * artifact or a condition, never the work that led to it.
	 */
	| "observation_recorded"
	/**
	 * No qualifying host observation is recorded for this lineage.
	 *
	 * This is a statement about RECEIPTS ONLY. It is NOT a statement that
	 * engineering progress did NOT occur: the absence of a receipt is
	 * independently insufficient to establish the absence of progress
	 * (ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01, C1).
	 */
	| "no_observation_recorded"
	/**
	 * The host has no usable observation channel for this obligation, so the
	 * absence of an observation establishes NOTHING.
	 */
	| "observation_unknown"
	/** An existing authority owns the next action (the host owes a verdict). */
	| "owned_wait"
	/** An independently established prerequisite prevents progress. */
	| "external_blocker"

/** What the policy decided at one allocation boundary. */
export type TWLRenewalDecision =
	| {
			readonly kind: "ordinary_renewal"
			readonly classification: TWLProgressClassification
			readonly reason: string
	  }
	| {
			readonly kind: "grace_renewal"
			readonly classification: TWLProgressClassification
			readonly reason: string
	  }
	| {
			/**
			 * The bounded RECOVERY RENEWAL: one further renewal the exhausted
			 * allowance still permits.
			 *
			 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C3):
			 * this is NOT a strategy change. No successor strategy is dispatched
			 * for it: the host-owned continuation re-targets the SAME item and the
			 * same gate refuses it again. The name is therefore receipt-based, not
			 * strategy-based.
			 */
			readonly kind: "recovery_renewal"
			readonly classification: TWLProgressClassification
			readonly reason: string
	  }
	| {
			readonly kind: "stagnation_exhausted"
			readonly classification: TWLProgressClassification
			readonly reason: string
	  }
	| {
			/**
			 * The policy is DISABLED (or the state it needs is unavailable), so
			 * the EXISTING behaviour is preserved verbatim.
			 */
			readonly kind: "policy_disabled"
			readonly classification: TWLProgressClassification
			readonly reason: string
	  }

export interface TWLRenewalPolicyInput {
	/**
	 * The number of COMMITTED same-item renewals already consumed WITHIN THIS
	 * LINEAGE (the item plus its descendants).
	 *
	 * It is LINEAGE-scoped, not item-scoped, so that decomposing a stagnating
	 * obligation into equivalent children cannot replenish the aggregate
	 * recovery budget for the same unresolved purpose. The lineage is the
	 * kernel's OWN parent/child identity — no obligation-equivalence oracle is
	 * introduced.
	 */
	readonly committedRenewals: number
	/**
	 * The number of QUALIFYING, INDEPENDENT receipts recorded WITHIN THIS
	 * LINEAGE, computed by the caller from durable host receipts.
	 *
	 * These are CUMULATIVE RECEIPT CREDITS. They are NOT interval-specific
	 * progress: the ledger does not durably scope a receipt to the allocation
	 * interval it was observed in, so a credit may have been earned in an
	 * earlier interval (ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01
	 * CORRECTION-01, C1.4).
	 */
	readonly receiptCredits: number
	/**
	 * Whether the item's relevant evidence is COVERED by an authority the host
	 * can actually observe.
	 *
	 * `unknown` means the host cannot observe this obligation's progress at
	 * all, so the ABSENCE of an observation establishes NOTHING. Unknown
	 * coverage is NOT evidence of stagnation and never replenishes a consumed
	 * budget.
	 */
	readonly coverage: "covered" | "unknown"
	/** True when an existing authority owns the next action. */
	readonly ownedWait: boolean
	/** True when an independently established prerequisite prevents progress. */
	readonly externalBlocker: boolean
}

export function renewalBudgetOracle(policy: ProgressSensitiveRenewalPolicy, receiptCredits: number): number {
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}


export function classifyRenewalProgressOracle(input: TWLRenewalPolicyInput): TWLProgressClassification {
	if (input.ownedWait) return "owned_wait"
	if (input.externalBlocker) return "external_blocker"
	if (input.coverage === "unknown") return "observation_unknown"
	if (!Number.isFinite(input.receiptCredits)) return "observation_unknown"
	if (input.receiptCredits > 0) return "observation_recorded"
	return "no_observation_recorded"
}


export function decideTwlRenewalOracle(
	input: TWLRenewalPolicyInput,
	policy: ProgressSensitiveRenewalPolicy = ORACLE_DEFAULT_POLICY,
): TWLRenewalDecision {
	const classification = classifyRenewalProgressOracle(input)
	if (!policy.enabled) {
		return { kind: "policy_disabled", classification, reason: "progress_sensitive_renewal_disabled" }
	}
	// An owned wait and an external blocker are EXISTING dispositions. The
	// policy preserves them and adds nothing.
	if (classification === "owned_wait") {
		return { kind: "ordinary_renewal", classification, reason: "owned_wait_preserved" }
	}
	if (classification === "external_blocker") {
		return { kind: "ordinary_renewal", classification, reason: "external_blocker_preserved" }
	}
	// Unknown coverage is NOT evidence of stagnation: the existing behaviour
	// is preserved and the uncertainty is DISCLOSED. It never replenishes a
	// consumed recovery budget, because the budget is derived from durable
	// counters that unknown coverage cannot move.
	if (classification === "observation_unknown") {
		return { kind: "ordinary_renewal", classification, reason: "observation_unknown_preserved" }
	}
	const committedRenewals = Number.isFinite(input.committedRenewals) ? Math.max(0, input.committedRenewals) : 0
	const budget = renewalBudgetOracle(policy, input.receiptCredits)
	if (committedRenewals >= budget) {
		return { kind: "stagnation_exhausted", classification, reason: "stagnation_budget_exhausted" }
	}
	if (classification === "observation_recorded") {
		return { kind: "ordinary_renewal", classification, reason: "qualifying_receipt_credit_recorded" }
	}
	// The FIRST covered no-progress interval earns ONE grace renewal; the
	// SECOND earns ONE bounded strategy-recovery opportunity.
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	if (committedRenewals < grace) {
		return { kind: "grace_renewal", classification, reason: "first_covered_no_observation_interval" }
	}
	return { kind: "recovery_renewal", classification, reason: "bounded_recovery_renewal" }
}
