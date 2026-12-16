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
 * re-selection could reset. Instead the budget is DERIVED from the allocation
 * accounting the kernel ALREADY commits durably:
 *
 *   committedRenewals = item.renewalCount    (durable, kernel-owned)
 *   receiptCredits    = distinct receipt identities (durable, host-produced)
 *
 * so the budget is never replenished by re-selecting the same item, and grows
 * only when a NEW qualifying receipt identity is recorded.
 *
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
 * claims this header used to make about surviving a RESTART and surviving an
 * EPOCH ROLLOVER are NARROWED, because no witness in this ACT exercises
 * either. What is established is that the budget is derived from the durable
 * per-item counters the kernel commits, and that a re-selection of the same
 * item does not replenish it.
 *
 * THE BUDGET
 * ----------
 *
 *     maxRenewals(item) = graceRenewals
 *                        + strategyRecoveryAttempts * (1 + receiptCredits)
 *
 * With the frozen experimental parameters (grace 1, recovery 1):
 *
 *   receiptCredits = 0  ->  2 renewals
 *   receiptCredits = 1  ->  3 renewals
 *
 * The "+1" inside the recovery term is the extra recovery RENEWAL itself: an
 * item with no qualifying receipt still gets ONE additional bounded renewal
 * before its allowance is exhausted. ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-
 * RENEWAL-01 CORRECTION-01 (C3): this extra renewal is NOT a strategy change
 * and NO successor strategy is dispatched for it — the host-owned
 * continuation re-targets the same item and is refused again. It is a
 * bounded additional renewal, nothing more.
 *
 * WHY A RECEIPT IS THE CREDIT SIGNAL
 * -----------------------------------
 * A receipt is produced by the HOST's own verification authority
 * (`consume_verification`), it is immutable, it carries an exact request
 * identity, and it is DEDUPLICATED by the kernel. Model-declared work (a
 * checkpoint's evidence references, an attestation) is deliberately NOT
 * counted: the host cannot independently establish that such work occurred.
 *
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C1): a receipt
 * is a fact about a VERDICT, never about the work that led to it, and the
 * ABSENCE of a receipt is NOT independently sufficient to establish the
 * absence of engineering progress. These credits are CUMULATIVE receipt
 * credits, not interval-specific progress.
 *
 * THE DECISION
 * ------------
 * The function is PURE, TOTAL (it never throws), and side-effect free. It
 * returns ONE decision; it never mutates the ledger and never commits a
 * transition. The kernel remains the only authority that commits anything.
 */

import {
	resolveTwlCapabilityEnabledFromProfile,
	TWL_PROGRESS_SENSITIVE_RENEWAL_FEATURE_ID,
} from "@/sdk/dogfood-feature-activation"
import type { TWLWorkItemJson } from "./elm-bridge"
import { classifyVerificationCondition } from "./host-verification"

/**
 * Whether the host can OBSERVE this OBLIGATION's own evidence.
 *
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C1). The
 * predecessor computed this over the whole LINEAGE and treated the PRESENCE of
 * a machine-checkable condition as an observation channel. Both are corrected:
 *
 *   1. LINEAGE INHERITANCE. A semantic obligation whose ancestor or descendant
 *      carried a machine-checkable condition was declared COVERED, so the
 *      ABSENCE of a receipt on the semantic obligation was read as the absence
 *      of engineering progress. Coverage is computed from the RENEWED ITEM'S
 *      OWN condition only: a relative's condition observes the relative, never
 *      this obligation.
 *
 *   2. AN UNUSABLE CHANNEL. The mere presence of a machine-checkable
 *      condition was treated as an observation channel even when the host had
 *      already answered `unavailable` for it. An `unavailable` verdict means
 *      the host could not observe the obligation, so the absence of a further
 *      verdict establishes NOTHING.
 *
 * The result is an OBSERVATION-CHANNEL fact and nothing more. It is NOT a
 * claim that engineering progress occurred or stopped: the ledger does not
 * durably scope a receipt to the allocation interval it was observed in, so
 * the absence of a new receipt is never, by itself, sufficient to establish
 * the absence of engineering progress.
 *
 * Unknown coverage is not evidence of stagnation, so the existing behaviour is
 * preserved for such an item and the uncertainty is disclosed.
 */
export function renewalCoverageForItem(
	item: Pick<TWLWorkItemJson, "verificationCondition" | "receipts">,
	allocationHistoryComplete: boolean,
): "covered" | "unknown" {
	if (!allocationHistoryComplete) return "unknown"
	const condition = item.verificationCondition
	if (condition === null || condition.trim().length === 0) return "unknown"
	if (classifyVerificationCondition(condition).kind !== "machine_checkable") return "unknown"
	const receipts = item.receipts ?? []
	if (receipts.length > 0 && receipts.every((receipt) => receipt.verdict === "unavailable")) return "unknown"
	return "covered"
}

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
/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C1): the
 * DEFAULT is DISABLED and stays disabled.
 *
 * The retained experiment is a narrower RECEIPT-SENSITIVE RENEWAL-BUDGET
 * experiment: its budget is derived from durable receipt CREDITS, which are
 * CUMULATIVE and are NOT interval-specific progress. The ledger does not
 * durably scope a receipt to the allocation interval it was observed in, so
 * this policy CANNOT establish general progress-sensitive scheduling.
 */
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
	// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the resolved dogfood profile is
	// the capability's activation authority. The EXPLICIT operator override
	// still wins (it is read FIRST), so an operator can always disable the
	// experiment, and the profile only fills in the ABSENT case.
	//
	// When the profile has NOT spoken (`undefined`), the incumbent
	// env-var-only behaviour is preserved verbatim — including the incumbent
	// DISABLED default.
	//
	// The EXPERIMENTAL PARAMETERS are unchanged by the wiring: the profile
	// decides only whether the mechanism is REACHABLE, never how many
	// renewals it permits.
	const override = readProgressSensitiveRenewalEnvironmentOverride()
	if (override !== undefined) return { ...DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY, enabled: override }
	const fromProfile = resolveTwlCapabilityEnabledFromProfile(TWL_PROGRESS_SENSITIVE_RENEWAL_FEATURE_ID)
	if (fromProfile !== undefined) return { ...DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY, enabled: fromProfile }
	return DEFAULT_PROGRESS_SENSITIVE_RENEWAL_POLICY
}

/**
 * The progress classification at the allocation boundary.
 *
 * The names are CONCEPTUAL: they are not a new public enum and they are not
 * a wire protocol. They classify what the durable ledger state can establish.
 */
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
export function countReceiptCredits(item: TWLWorkItemJson): number {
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
 *     maxRenewals = grace + recovery * (1 + receiptCredits)
 */
export function renewalBudget(policy: ProgressSensitiveRenewalPolicy, receiptCredits: number): number {
	const grace = Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))
	const recovery = Math.max(0, Math.floor(policy.strategyRecoveryAttempts))
	return grace + recovery * (1 + Math.max(0, Math.floor(receiptCredits)))
}

/**
 * ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE (W3.2) — the FINITE
 * observations the progress CLASSIFIER is a function of.
 *
 * Every field is a Boolean, so the classifier's whole input domain is
 * `2^5 = 32` abstract points. The JavaScript-specific numeric work lives in
 * the ADAPTER (`classifyRenewalProgress`), which computes these facts with
 * ordinary TypeScript: `Number.isFinite()` and `>` are NOT part of the
 * verified decision algebra, they are the normalization boundary around it.
 *
 * This is the structure `tools/formal-verification` mechanically translates
 * and formally verifies. It is NOT a verification-only duplicate: the exported
 * production entry point `classifyRenewalProgress` calls it, and the
 * coordinator reaches it through `decideTwlRenewal`.
 */
export interface RenewalProgressFacts {
	readonly ownedWait: boolean
	readonly externalBlocker: boolean
	readonly coverageUnknown: boolean
	readonly creditsFinite: boolean
	readonly creditsPositive: boolean
}

/**
 * THE VERIFIED PROGRESS CLASSIFIER (W3.2).
 *
 * The exact declared precedence of the incumbent implementation, expressed over
 * finite facts:
 *
 *   1. owned wait
 *   2. external blocker
 *   3. unknown coverage OR non-finite credits (both mean "nothing observable")
 *   4. positive credits
 *   5. otherwise
 *
 * It is a TOTAL function of its input: every one of the 32 Boolean
 * combinations has exactly one authorized result.
 */
export function classifyRenewalProgressCore(facts: RenewalProgressFacts): TWLProgressClassification {
	if (facts.ownedWait) return "owned_wait"
	if (facts.externalBlocker) return "external_blocker"
	if (facts.coverageUnknown || !facts.creditsFinite) return "observation_unknown"
	if (facts.creditsPositive) return "observation_recorded"
	return "no_observation_recorded"
}

/**
 * ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE (W3.3) — the FINITE
 * inputs the renewal DECISION is a function of.
 *
 * `classification` is the closed algebra of `TWLProgressClassification`
 * (5 values) and the other three fields are Booleans, so the decision's whole
 * input domain is `2 * 5 * 2 * 2 = 40` abstract points.
 *
 * `budgetExhausted` and `withinGrace` are the ONLY numeric conclusions the
 * decision needs. They are computed by the ADAPTER (`decideTwlRenewal`) and
 * only on the covered-work path, so the incumbent short-circuit behaviour is
 * conserved: no numeric normalization is performed for a disabled policy or a
 * preserved observation.
 */
export interface RenewalDecisionFacts {
	readonly policyEnabled: boolean
	readonly classification: TWLProgressClassification
	readonly budgetExhausted: boolean
	readonly withinGrace: boolean
}

/**
 * THE VERIFIED RENEWAL DECISION (W3.3).
 *
 * It owns the COMPLETE ordered mapping from the finite facts to the existing
 * result shape. The order below is the declared precedence of the incumbent
 * implementation, and it is the contract, not an implementation detail:
 *
 *   1. disabled policy
 *   2. owned wait preserved
 *   3. external blocker preserved
 *   4. unknown observation preserved
 *   5. exhausted covered-work budget
 *   6. recorded observation
 *   7. within-grace decision
 *   8. bounded recovery decision
 *
 * The returned `classification` is the SUPPLIED classification, unchanged: the
 * decision never re-derives or overrides it.
 */
export function decideRenewalCore(facts: RenewalDecisionFacts): TWLRenewalDecision {
	const classification = facts.classification
	if (!facts.policyEnabled) return { kind: "policy_disabled", classification, reason: "progress_sensitive_renewal_disabled" }
	if (classification === "owned_wait") return { kind: "ordinary_renewal", classification, reason: "owned_wait_preserved" }
	if (classification === "external_blocker")
		return { kind: "ordinary_renewal", classification, reason: "external_blocker_preserved" }
	if (classification === "observation_unknown")
		return { kind: "ordinary_renewal", classification, reason: "observation_unknown_preserved" }
	if (facts.budgetExhausted) return { kind: "stagnation_exhausted", classification, reason: "stagnation_budget_exhausted" }
	if (classification === "observation_recorded")
		return { kind: "ordinary_renewal", classification, reason: "qualifying_receipt_credit_recorded" }
	if (facts.withinGrace) return { kind: "grace_renewal", classification, reason: "first_covered_no_observation_interval" }
	return { kind: "recovery_renewal", classification, reason: "bounded_recovery_renewal" }
}

/**
 * Classify the progress available at the allocation boundary.
 *
 * The PRECEDENCE is the contract:
 *
 *   1. an authoritative owned wait (the host owes a verdict)  -> owned_wait
 *   2. an independently established external blocker          -> external_blocker
 *   3. a qualifying receipt credit                           -> observation_recorded
 *   4. an unreadable/absent receipt count                     -> observation_unknown
 *   5. otherwise                                               -> no_observation_recorded
 *
 * `observation_unknown` is NOT evidence of stagnation: unknown coverage must
 * never replenish an already-consumed recovery budget.
 */
export function classifyRenewalProgress(input: TWLRenewalPolicyInput): TWLProgressClassification {
	return classifyRenewalProgressCore({
		ownedWait: input.ownedWait,
		externalBlocker: input.externalBlocker,
		coverageUnknown: input.coverage === "unknown",
		creditsFinite: Number.isFinite(input.receiptCredits),
		creditsPositive: input.receiptCredits > 0,
	})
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
	// STAGE 1 — the policy switch and the three PRESERVED dispositions are
	// decided from the CLASSIFICATION ALONE. The incumbent implementation
	// returns from those branches without reading a single numeric field, and
	// this adapter conserves exactly that: no numeric normalization happens
	// unless the decision can actually reach a covered-work branch.
	const coveredWork =
		policy.enabled &&
		classification !== "owned_wait" &&
		classification !== "external_blocker" &&
		classification !== "observation_unknown"
	// STAGE 2 — covered-work numeric normalization. This is the INCUMBENT
	// normalization, unchanged, and it is evaluated ONLY on the covered-work
	// path. `committedRenewals >= budget` is deliberately NOT rewritten as a
	// negated less-than comparison: the two are not equivalent for NaN.
	const committedRenewals = coveredWork
		? Number.isFinite(input.committedRenewals)
			? Math.max(0, input.committedRenewals)
			: 0
		: 0
	const budget = coveredWork ? renewalBudget(policy, input.receiptCredits) : 0
	const grace = coveredWork ? Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) : 0
	// STAGE 3 — the VERIFIED FINITE CORE owns the complete ordered decision
	// mapping. It decides every branch; this adapter decides none of them.
	return decideRenewalCore({
		policyEnabled: policy.enabled,
		classification,
		budgetExhausted: coveredWork && committedRenewals >= budget,
		withinGrace: coveredWork && committedRenewals < grace,
	})
}
