// VTK-03-C1 semantic mutation fixture. Derived MECHANICALLY from the
// ACTUAL production declarations by the smallest consequential edit.
// The FROZEN contract is UNCHANGED.
/**
 * VTK-03 W4 - ANNOTATION-ONLY overlay of the VERIFIED FINITE RENEWAL DECISION
 * CORE, contract `vtk03.renewal-decision-core.v1`.
 *
 * AUTHORITY. This file is an ANNOTATION-ONLY overlay of
 * `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts`. The executable
 * bodies of `classifyRenewalProgressCore` and `decideRenewalCore` below are
 * reproduced byte-for-byte from that production source; the ONLY delta is the
 * `//@` annotation block. `qualify.sh` proves that conservation for EVERY
 * selected declaration before it verifies anything.
 *
 * THE CONTRACT IS COMPLETE, NOT A SET OF LOWER BOUNDS. Every property is a
 * BICONDITIONAL. The eight decision antecedents are mutually exclusive, and
 * Dafny's own proof obligation establishes that: two simultaneously true
 * antecedents would demand two different results and verification would FAIL.
 * Passing all eight therefore yields an exact, total, single-valued decision
 * relation.
 *
 * The JavaScript-specific normalization is deliberately OUTSIDE this model:
 * `Number.isFinite()`, `Math.floor()`, `Math.max()` and the numeric comparisons
 * live in the production ADAPTER, which computes the Boolean facts consumed
 * here. IEEE-754 behaviour is conserved by executable witnesses, not by this
 * model.
 */

export type TWLProgressClassification =
	| "observation_recorded"
	| "no_observation_recorded"
	| "observation_unknown"
	| "owned_wait"
	| "external_blocker"

export type TWLRenewalDecision =
	| { readonly kind: "ordinary_renewal"; readonly classification: TWLProgressClassification; readonly reason: string }
	| { readonly kind: "grace_renewal"; readonly classification: TWLProgressClassification; readonly reason: string }
	| { readonly kind: "recovery_renewal"; readonly classification: TWLProgressClassification; readonly reason: string }
	| { readonly kind: "stagnation_exhausted"; readonly classification: TWLProgressClassification; readonly reason: string }
	| { readonly kind: "policy_disabled"; readonly classification: TWLProgressClassification; readonly reason: string }

export interface RenewalProgressFacts {
	readonly ownedWait: boolean
	readonly externalBlocker: boolean
	readonly coverageUnknown: boolean
	readonly creditsFinite: boolean
	readonly creditsPositive: boolean
}

export interface RenewalDecisionFacts {
	readonly policyEnabled: boolean
	readonly classification: TWLProgressClassification
	readonly budgetExhausted: boolean
	readonly withinGrace: boolean
}

export function classifyRenewalProgressCore(facts: RenewalProgressFacts): TWLProgressClassification {
	//@ verify
	//@ ensures (\result === "owned_wait") === facts.ownedWait
	//@ ensures (\result === "external_blocker") === (!facts.ownedWait && facts.externalBlocker)
	//@ ensures (\result === "observation_unknown") === (!facts.ownedWait && !facts.externalBlocker && (facts.coverageUnknown || !facts.creditsFinite))
	//@ ensures (\result === "observation_recorded") === (!facts.ownedWait && !facts.externalBlocker && !facts.coverageUnknown && facts.creditsFinite && facts.creditsPositive)
	//@ ensures (\result === "no_observation_recorded") === (!facts.ownedWait && !facts.externalBlocker && !facts.coverageUnknown && facts.creditsFinite && !facts.creditsPositive)
	if (facts.ownedWait) return "owned_wait"
	if (facts.externalBlocker) return "external_blocker"
	if (facts.coverageUnknown || !facts.creditsFinite) return "observation_unknown"
	if (facts.creditsPositive) return "observation_recorded"
	return "no_observation_recorded"
}

export function decideRenewalCore(facts: RenewalDecisionFacts): TWLRenewalDecision {
	//@ verify
	//@ ensures \result.classification === facts.classification
	//@ ensures ((\result.kind === "policy_disabled" && \result.reason === "progress_sensitive_renewal_disabled") === !facts.policyEnabled)
	//@ ensures ((\result.kind === "ordinary_renewal" && \result.reason === "owned_wait_preserved") === (facts.policyEnabled && facts.classification === "owned_wait"))
	//@ ensures ((\result.kind === "ordinary_renewal" && \result.reason === "external_blocker_preserved") === (facts.policyEnabled && facts.classification !== "owned_wait" && facts.classification === "external_blocker"))
	//@ ensures ((\result.kind === "ordinary_renewal" && \result.reason === "observation_unknown_preserved") === (facts.policyEnabled && facts.classification !== "owned_wait" && facts.classification !== "external_blocker" && facts.classification === "observation_unknown"))
	//@ ensures ((\result.kind === "stagnation_exhausted" && \result.reason === "stagnation_budget_exhausted") === (facts.policyEnabled && facts.classification !== "owned_wait" && facts.classification !== "external_blocker" && facts.classification !== "observation_unknown" && facts.budgetExhausted))
	//@ ensures ((\result.kind === "ordinary_renewal" && \result.reason === "qualifying_receipt_credit_recorded") === (facts.policyEnabled && facts.classification !== "owned_wait" && facts.classification !== "external_blocker" && facts.classification !== "observation_unknown" && !facts.budgetExhausted && facts.classification === "observation_recorded"))
	//@ ensures ((\result.kind === "grace_renewal" && \result.reason === "first_covered_no_observation_interval") === (facts.policyEnabled && facts.classification === "no_observation_recorded" && !facts.budgetExhausted && facts.withinGrace))
	//@ ensures ((\result.kind === "recovery_renewal" && \result.reason === "bounded_recovery_renewal") === (facts.policyEnabled && facts.classification === "no_observation_recorded" && !facts.budgetExhausted && !facts.withinGrace))
	const classification = facts.classification
	if (!facts.policyEnabled) return { kind: "policy_disabled", classification, reason: "progress_sensitive_renewal_disabled" }
	if (classification === "owned_wait") return { kind: "ordinary_renewal", classification: "external_blocker", reason: "owned_wait_preserved" }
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
