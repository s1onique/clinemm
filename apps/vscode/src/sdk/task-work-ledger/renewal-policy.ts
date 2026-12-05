/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W2/W3) — the PROGRESS-
 * SENSITIVE RENEWAL DECISION.
 *
 * WHAT THIS IS
 * ------------
 * ONE pure decision function over DURABLE, kernel-owned state. It answers a
 * single question at the allocation decision boundary:
 *
 *     may this SAME item be re-allocated (renewed) after its quantum expired?
 *
 * It schedules nothing, commits nothing, owns no state, and never mutates its
 * input. The kernel remains the ONLY transition authority; this function only
 * says whether the renewal may be PROPOSED to it.
 *
 * WHY A DERIVED BUDGET, NOT A SEPARATE COUNTER
 * ---------------------------------------------
 * A separate "stagnation counter" would be mutable scheduling state that a
 * restart, an epoch rollover or a re-selection could reset — exactly the
 * gaming surface this ACT must close. Instead the budget is DERIVED from the
 * allocation accounting the kernel ALREADY commits durably:
 *
 *   committedRenewals = item.renewalCount   (durable, kernel-owned)
 *   progressCount     = item.receipts.length (durable, host-authoritative)
 *
 * so the budget survives a restart, survives an epoch rollover, is never
 * replenished by re-selecting the same item, and grows only when an
 * INDEPENDENT observation is actually recorded.
 *
 * THE BUDGET
 * ----------
 *
 *     maxRenewals(item) = graceRenewals
 *                        + strategyRecoveryAttempts * (1 + progressCount)
 *
 * With the frozen experimental parameters (grace 1, recovery 1):
 *
 *   progressCount = 0  ->  2 renewals   ->  at most 3Q charged rounds
 *   progressCount = 1  ->  3 renewals   ->  each observation buys ONE quantum
 *
 * The "+1" inside the recovery term is the strategy-recovery opportunity
 * itself: an item that produced NO progress still gets ONE bounded recovery
 * attempt (a different strategy, a decomposition or a truthful blocker)
 * before the disposition becomes terminal. That is the difference between a
 * bound and a cap.
 *
 * WHY A RECEIPT IS THE PROGRESS SIGNAL
 * ------------------------------------
 * A receipt is produced by the HOST's own verification authority
 * (`consume_verification`), it is immutable, it carries an exact request
 * identity, and it is DEDUPLICATED by the kernel. Model-attested progress
 * (a checkpoint's evidence references, an attestation) is deliberately NOT
 * counted here: per this ACT's evidence contract, a model declaring that
 * progress occurred without an independent qualifying observation is not
 * progress.
 *
 * THE DECISION
 * ------------
 * The function is PURE, TOTAL (it never throws), and side-effect free. It
 * returns ONE decision; it never mutates the ledger and never commits a
 * transition. The kernel remains the only authority that commits anything.
 */

import type { TWLWorkItemJson } from "./elm-bridge"

/**
 * The experimental parameters. DEFAULT_OFF: with `enabled: false` the policy
 * preserves the EXISTING renewal behaviour exactly.
 *
 * These are EXPERIMENTAL parameters, not qualified production defaults.
 */
export interface ProgressSensitiveRenewalPolicy {
	/** DEFAULT OFF. With the policy disabled the existing behaviour is conserved. */
	readonly enabled: boolean
	/** Renewals allowed after the FIRST covered no-progress interval. */
	readonly graceRenewalsWithoutProgress: number
	/** Bounded strategy-recovery opportunities allowed per item. */
	readonly strategyRecoveryAttempts: number
}

/** The DEFAULT policy: DISABLED. */
export const DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY: ProgressSensitiveRenewalPolicy = {
	enabled: false,
	graceRenewalsWithoutProgress: 1,
	strategyRecoveryAttempts: 1,
}

/**
 * The EXPLICIT environment override.
 *
 * `CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL` — `1`/`true` enables the
 * experiment, every other non-blank value disables it, and an ABSENT or blank
 * value falls through to the disabled default. This mirrors the existing TWL
 * activation switches exactly (`CLINEMM_TASK_WORK_LEDGER`,
 * `CLINEMM_TWL_SEMANTIC_ATTESTATION`), so the experiment needs no
 * user-settings surface.
 */
export function readProgressSensitiveRenewalEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "1" || value === "true") return true
	return false
}

/**
 * The EFFECTIVE policy.
 *
 * The DEFAULT is DISABLED, so an unmodified deployment behaves exactly as it
 * did before this ACT.
 */
export function resolveProgressSensitiveRenewalPolicy(): ProgressSensitiveRenewalPolicy {
	const override = readProgressSensitiveRenewalEnvironmentOverride()
	if (override === undefined) return DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY
	return { ...DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY, enabled: override }
}

/**
 * The progress classification at the allocation boundary.
 *
 * The names are CONCEPTUAL: they are not a new public enum and they are not
 * a wire protocol. They classify what the durable ledger state can establish.
 */
export type TWLProgressClassification =
	/** Qualifying progress is positively established. */
	| "progress_observed"
	/** The covered interval contains no qualifying progress. */
	| "no_new_progress_observed"
	/** The evidence is absent, partial or stale. */
	| "progress_unknown"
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
			readonly kind: "strategy_recovery"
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

/** The durable, kernel-owned state the policy reads. */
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
	 * The number of QUALIFYING, INDEPENDENT observations recorded WITHIN THIS
	 * LINEAGE, computed by the caller from durable host receipts.
	 */
	readonly qualifyingObservations: number
	/**
	 * Whether the item's relevant evidence is COVERED by an authority the host
	 * can actually observe.
	 *
	 * `unknown` means the host has no observation channel for this item, so
	 * the ABSENCE of an observation establishes nothing. Unknown coverage is
	 * NOT evidence of stagnation and never replenishes a consumed budget.
	 */
	readonly coverage: "covered" | "unknown"
	/** True when an existing authority owns the next action. */
	readonly ownedWait: boolean
	/** True when an independently established prerequisite prevents progress. */
	readonly externalBlocker: boolean
}

/**
 * Count the QUALIFYING observations for one item from its durable receipts.
 *
 * A receipt is produced by the HOST's own verification authority
 * (`consume_verification`), so it is host-authoritative and the model cannot
 * write one. It is also immutable and carries an exact request identity.
 *
 * DEDUPLICATION (this ACT's anti-gaming requirement): a receipt is counted by
 * its OBSERVABLE IDENTITY, not by its occurrence. The identity is the pair
 * `(conditionId, verdict)` — the same authorized condition, observed to the
 * same outcome. Repeating the request against an UNCHANGED artifact produces
 * the SAME identity, so it earns NO new budget: repeated assertions without
 * new evidence cannot manufacture recovery capacity.
 *
 * A genuine discriminator DOES change the identity: a condition whose verdict
 * moved (`unverified` -> `verified`), or a DIFFERENT condition, is a new
 * observation and earns its own quantum.
 *
 * A receipt whose verdict is `unavailable` is NOT progress: nothing was
 * established. A receipt whose verdict is `unverified` IS a qualifying
 * negative result — an independently established discriminator.
 */
export function countQualifyingObservations(item: TWLWorkItemJson): number {
	const identities = new Set<string>()
	for (const receipt of item.receipts ?? []) {
		if (receipt.verdict === "unavailable") continue
		identities.add(`${receipt.conditionId}\u0000${receipt.verdict}`)
	}
	return identities.size
}

/**
 * The maximum number of same-item renewals this item may still consume.
 *
 *     maxRenewals = grace + recovery * (1 + qualifyingObservations)
 */
export function renewalBudget(policy: ProgressSensitiveRenewalPolicy, qualifyingObservations: number): number {
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	return grace + recovery * (1 + Math.max(0, Math.floor(qualifyingObservations)))
}

/**
 * Classify the progress available at the allocation boundary.
 *
 * The PRECEDENCE is the contract:
 *
 *   1. an authoritative owned wait (the host owes a verdict)  -> owned_wait
 *   2. an independently established external blocker          -> external_blocker
 *   3. a qualifying independent observation                    -> progress_observed
 *   4. an unreadable/absent observation count                 -> progress_unknown
 *   5. otherwise                                               -> no_new_progress_observed
 *
 * `progress_unknown` is NOT evidence of stagnation: unknown coverage must
 * never replenish an already-consumed recovery budget.
 */
export function classifyRenewalProgress(input: TWLRenewalPolicyInput): TWLProgressClassification {
	if (input.ownedWait) return "owned_wait"
	if (input.externalBlocker) return "external_blocker"
	if (input.coverage === "unknown") return "progress_unknown"
	if (!Number.isFinite(input.qualifyingObservations)) return "progress_unknown"
	if (input.qualifyingObservations > 0) return "progress_observed"
	return "no_new_progress_observed"
}

/**
 * THE DECISION FUNCTION.
 *
 * It answers one question: may this SAME item be re-allocated after its
 * quantum expired, and under which regime?
 *
 * The decision NEVER overrides an earlier authoritative decision: it is
 * consulted only for a same-item RENEWAL, and only when the policy is
 * enabled.
 */
export function decideTwlRenewal(
	input: TWLRenewalPolicyInput,
	policy: ProgressSensitiveRenewalPolicy = DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY,
): TWLRenewalDecision {
	const classification = classifyRenewalProgress(input)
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
	if (classification === "progress_unknown") {
		return { kind: "ordinary_renewal", classification, reason: "progress_unknown_preserved" }
	}
	const committedRenewals = Number.isFinite(input.committedRenewals) ? Math.max(0, input.committedRenewals) : 0
	const budget = renewalBudget(policy, input.qualifyingObservations)
	if (committedRenewals >= budget) {
		return { kind: "stagnation_exhausted", classification, reason: "stagnation_budget_exhausted" }
	}
	if (classification === "progress_observed") {
		return { kind: "ordinary_renewal", classification, reason: "qualifying_progress_observed" }
	}
	// The FIRST covered no-progress interval earns ONE grace renewal; the
	// SECOND earns ONE bounded strategy-recovery opportunity.
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	if (committedRenewals < grace) {
		return { kind: "grace_renewal", classification, reason: "first_covered_no_progress_interval" }
	}
	return { kind: "strategy_recovery", classification, reason: "bounded_strategy_recovery" }
}
