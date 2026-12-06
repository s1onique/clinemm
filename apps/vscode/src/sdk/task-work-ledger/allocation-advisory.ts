/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — THE ALLOCATION ADVISORY
 * CONTRACT.
 *
 * WHAT THIS IS
 * ------------
 * ONE typed, PURE advisory contract at the REAL TWL allocation decision
 * boundary. It answers a SINGLE question at that boundary:
 *
 *     given that a SAME-ITEM RENEWAL is about to be proposed, is there a
 *     better alternative than renewing the same item?
 *
 * It is an ADVISORY. It never commits a transition, never schedules, never
 * mutates its input, and never overrides the incumbent allocation decision.
 * The compiled Elm kernel remains the ONLY authority over eligibility,
 * allocation, obligation settlement and execution continuity.
 *
 * WHY THIS IS NOT THE PROGRESS-SENSITIVE-RENEWAL POLICY (PSR01)
 * --------------------------------------------------------------
 * PSR01 (see `renewal-policy.ts`) answers a DIFFERENT question:
 *
 *     MAY this same item be re-allocated after its quantum expired?
 *
 * and its only possible effect is a REFUSAL, derived from a renewal BUDGET
 * computed from cumulative receipt credits. It never enumerates eligible
 * alternatives, never produces a recommendation, and its own C1 correction
 * states it "CANNOT establish general progress-sensitive scheduling".
 *
 * THIS module answers the complementary question — WHICH alternative, if
 * any — and its outputs are RECOMMENDATIONS, never transitions. The two do
 * not overlap: PSR01 can only say "no"; this says "here is a better
 * candidate, and here is why".
 *
 * THE INPUT CONTRACT IS MINIMAL AND AUTHORITATIVE
 * -----------------------------------------------
 * Every field below is OBSERVED from committed, kernel-owned state. Nothing
 * is inferred from elapsed rounds, wall-clock time, or a count of repeated
 * renewals. In particular:
 *
 *   - `renewalCount` / `expiryCount` / `chargedRoundIds` describe EXERCISE,
 *     never PROGRESS. They are carried ONLY so the advisory can disclose
 *     them, and they NEVER, on their own, produce a non-CONTINUE output.
 *   - receipts are counted only from HOST-AUTHORITATIVE receipts (the
 *     deduplicated `(conditionId, verdict)` identities) and never from
 *     model-declared evidence.
 *
 * WHY THE OUTPUTS ARE RECOMMENDATIONS
 * -----------------------------------
 * The vocabulary deliberately has NO "force", "cancel", "abort" or "must"
 * member. `RECOMMEND_*` members are advisory opinions about what an operator
 * or the model MAY choose; the kernel alone decides what happens.
 *
 * WHY `USE_DEFAULT` IS A FIRST-CLASS OUTPUT
 * ------------------------------------------
 * `USE_DEFAULT` means "this advisory has no informed opinion; the incumbent
 * allocation decision stands". It is the ABSTENTION member, and it is what
 * the policy returns whenever the observable state is insufficient to
 * distinguish the alternatives. It is NEVER silently replaced by a
 * recommendation.
 */

import type { TWLWorkItemJson } from "./elm-bridge"

/**
 * The advisory's output vocabulary.
 *
 * These are RECOMMENDATIONS. They are never ledger transitions, never
 * eligibility decisions and never scheduling instructions.
 */
export type TWLAllocationAdvisoryRecommendation =
	/** Carry on with the same item; nothing better is established. */
	| "CONTINUE"
	/**
	 * The same item's obligation appears too coarse to complete in one
	 * quantum; a DECOMPOSITION into scoped children may be beneficial.
	 *
	 * This is a recommendation to CONSIDER decomposition. It never performs
	 * one, and it never mutates the ledger.
	 */
	| "RECOMMEND_DECOMPOSITION"
	/**
	 * Yielding the quantum (rather than renewing the same item) may be
	 * beneficial, e.g. because an independent alternative exists.
	 *
	 * This NEVER forces a yield. The kernel's own `yield_quantum` transition
	 * remains the only way a yield happens.
	 */
	| "RECOMMEND_YIELD"
	/**
	 * An ESTABLISHED environmental blocker is present, so the obligation
	 * cannot progress until the blocker is escalated or resolved.
	 */
	| "RECOMMEND_BLOCKER_ESCALATION"
	/**
	 * The advisory ABSTAINS: the observable state does not distinguish the
	 * alternatives, so the incumbent allocation decision stands.
	 */
	| "USE_DEFAULT"

/** The identity of the decision the advisory was recorded against. */
export interface TWLAllocationAdvisoryIdentity {
	/** The host session the allocation belongs to. */
	readonly sessionId: string
	/** The task the allocation belongs to. */
	readonly taskId: string
	/** The COMMITTED ledger revision the advisory was evaluated against. */
	readonly revision: number
	/** The work item whose renewal is being considered. */
	readonly itemId: string
	/** The epoch of the allocation decision, when the host tracks one. */
	readonly epoch: string | null
}

/**
 * The state of ONE candidate alternative work item, reduced to exactly what
 * the advisory is allowed to reason about.
 */
export interface TWLAllocationAdvisoryCandidate {
	/** The candidate's kernel-owned identity. */
	readonly itemId: string
	/**
	 * Whether the kernel's OWN eligibility predicate would admit this item.
	 *
	 * This mirrors `eligibilityRefusal` in the Elm kernel (open state, no
	 * unresolved blockers, no unresolved dependencies, ledger not suspended).
	 * It is a PROXY for eligibility, not a second authority: the kernel still
	 * decides.
	 *
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): THE PROXY'S LIMITS ARE
	 * EXPLICIT. The proxy reads only COMMITTED, KERNEL-OWNED state, so it
	 * cannot see:
	 *
	 *   - a ledger that is SUSPENDED or otherwise not currently admitting
	 *     allocations (the proxy has no suspension input at all);
	 *   - a dependency that is not yet visible in the committed snapshot,
	 *     because a dependency the host has not committed yet is
	 *     indistinguishable from one that does not exist;
	 *   - any condition the kernel checks that is not represented in the
	 *     committed item shape.
	 *
	 * So `eligible: true` means "no committed blocker and no unresolved
	 * committed dependency was observed" — it does NOT mean the kernel
	 * would admit the selection. A candidate that this proxy calls
	 * eligible can still be refused by the kernel.
	 */
	readonly eligible: boolean
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT
	 * LIMITATIONS of the eligibility proxy, as a fixed, machine-readable
	 * list.
	 *
	 * It travels with every candidate so a reader of the observation can
	 * never mistake the proxy for the kernel's own eligibility authority.
	 */
	readonly eligibilityProxyLimitations: readonly TWLAllocationEligibilityProxyLimitation[]
	/** Whether the candidate is in the incumbent's own lineage. */
	readonly inIncumbentLineage: boolean
	/** The candidate's committed blockers (established environmental blockers). */
	readonly blockers: number
	/** Whether the host owes a verification verdict for this candidate. */
	readonly ownedWait: boolean
	/** The number of DISTINCT host-authoritative receipt identities. */
	readonly receiptCredits: number
	/** The candidate's own committed state. */
	readonly state: string
}

/**
 * THE ADVISORY INPUT.
 *
 * This is the SMALLEST typed input that distinguishes the alternatives. It
 * is built exclusively from authoritative observable state.
 */
export interface TWLAllocationAdvisoryInput {
	/** The identity of the decision. */
	readonly identity: TWLAllocationAdvisoryIdentity

	/**
	 * Whether the decision under consideration is actually a SAME-ITEM
	 * RENEWAL, judged by the kernel's OWN durable `renewalPending` marker.
	 *
	 * When this is false there is no renewal to advise about, and the only
	 * admissible output is `USE_DEFAULT`.
	 */
	readonly isSameItemRenewal: boolean

	/** The incumbent item's committed state. */
	readonly incumbentState: string
	/** The incumbent's committed, kernel-established blockers. */
	readonly incumbentBlockers: number
	/** Whether the host owes a verdict for the incumbent (an owned wait). */
	readonly incumbentOwnedWait: boolean
	/**
	 * The number of DISTINCT host-authoritative receipt identities observed
	 * for the incumbent's OWN condition across its committed receipts.
	 *
	 * Distinct identities, not occurrences: repeating a request against an
	 * unchanged artifact produces the SAME identity and earns nothing.
	 */
	readonly incumbentDistinctReceiptIdentities: number
	/**
	 * The number of DISTINCT host-authoritative receipt identities that
	 * settled on a NEGATIVE verdict (`unverified`).
	 *
	 * A negative verdict is a genuine discriminator: something was
	 * established, and it established that the condition is NOT satisfied.
	 */
	readonly incumbentNegativeReceiptIdentities: number
	/**
	 * Whether the host can OBSERVE the incumbent's own evidence at all.
	 *
	 * `false` means the coverage is UNKNOWN, and an unknown coverage
	 * establishes NOTHING about progress.
	 */
	readonly incumbentObservationCovered: boolean
	/**
	 * The incumbent's committed renewal count within its lineage.
	 *
	 * Carried for DISCLOSURE ONLY. It NEVER, by itself, produces a
	 * non-CONTINUE output: "it has been renewed before" is not a
	 * discriminator.
	 */
	readonly incumbentRenewalCount: number
	/** The incumbent's committed expiry count within its lineage. */
	readonly incumbentExpiryCount: number
	/** The incumbent's committed charged rounds. */
	readonly incumbentChargedRounds: number
	/**
	 * Whether the incumbent has committed model-attested or checkpoint
	 * evidence of ANY kind.
	 *
	 * This is MODEL-DECLARED and is therefore WEAK evidence: it can support
	 * a `CONTINUE` (it is evidence that work happened) but it NEVER supports
	 * a `RECOMMEND_*` output (the host cannot independently establish it).
	 */
	readonly incumbentDeclaredProgress: boolean

	/** The ELIGIBLE ALTERNATIVE work available at this boundary. */
	readonly eligibleAlternatives: readonly TWLAllocationAdvisoryCandidate[]
	/** The number of INDEPENDENT alternatives (outside the incumbent lineage). */
	readonly independentAlternativeCount: number
	/**
	 * The number of the incumbent's own children.
	 *
	 * The kernel's `propose_breakdown` affordance exists for every item, but
	 * an item that ALREADY has children is a different case from one that
	 * has never been decomposed.
	 */
	readonly incumbentChildCount: number
}

/** The advisory's decision, with its disclosure. */
export interface TWLAllocationAdvisoryDecision {
	/** The RECOMMENDATION. Never a transition. */
	readonly recommendation: TWLAllocationAdvisoryRecommendation
	/** A STABLE, machine-readable reason code for the recommendation. */
	readonly reason: string
	/**
	 * Whether the advisory is INFORMED: it had enough authoritative state
	 * to distinguish the alternatives.
	 *
	 * An uninformed advisory is `USE_DEFAULT` by construction.
	 */
	readonly informed: boolean
	/** The candidate the advisory would point at, when it points at one. */
	readonly subjectItemId: string | null
	/** The identity the decision was recorded against. */
	readonly identity: TWLAllocationAdvisoryIdentity
}

/**
 * Whether a committed item is in the kernel's OPEN state set.
 *
 * Mirrors `isOpen` in the Elm kernel: `Pending | InProgress | Blocked |
 * AwaitingVerification`.
 */
export function isOpenTwlState(state: string): boolean {
	return state === "Pending" || state === "InProgress" || state === "Blocked" || state === "AwaitingVerification"
}

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the EXPLICIT LIMITATIONS
 * of the eligibility proxy.
 *
 * They are a FIXED, enumerable set — not free text — so a reader of the
 * observation can establish exactly what the proxy could not see.
 */
export type TWLAllocationEligibilityProxyLimitation =
	/**
	 * The proxy has NO SUSPENSION input: a suspended ledger is
	 * indistinguishable from an active one to the proxy.
	 */
	| "ledger_suspension_not_observable"
	/**
	 * A dependency the host has not COMMITTED yet is indistinguishable from
	 * a dependency that does not exist.
	 */
	| "uncommitted_dependencies_not_observable"
	/**
	 * Any kernel eligibility condition that is not represented in the
	 * committed item shape cannot be observed by the proxy.
	 */
	| "unrepresented_kernel_conditions_not_observable"

/**
 * The EXPLICIT limitations of the eligibility proxy.
 *
 * They are reported for EVERY candidate, so the observation can never be
 * read as if the proxy were the kernel's eligibility authority.
 */
export const TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS: readonly TWLAllocationEligibilityProxyLimitation[] = [
	"ledger_suspension_not_observable",
	"uncommitted_dependencies_not_observable",
	"unrepresented_kernel_conditions_not_observable",
]

/**
 * Reduce ONE committed item to the advisory's candidate shape.
 *
 * The ELIGIBILITY proxy mirrors the kernel's own `eligibilityRefusal`
 * predicate. It is NOT a second authority: the kernel still decides whether
 * a `select_item` is committed.
 *
 * `disposedItemIds` are the items the kernel has already settled: a
 * dependency on a DISPOSED item is resolved, a dependency on anything else
 * is unresolved.
 */
export function advisoryCandidateFor(
	item: TWLWorkItemJson,
	lineageItemIds: ReadonlySet<string>,
	disposedItemIds: ReadonlySet<string>,
): TWLAllocationAdvisoryCandidate {
	const unresolvedDependencies = (item.dependencies ?? []).filter((dependency) => {
		if (dependency === item.itemId) return true
		return !disposedItemIds.has(dependency)
	})
	const eligible = isOpenTwlState(item.state) && (item.blockers ?? []).length === 0 && unresolvedDependencies.length === 0
	const receiptIdentities = new Set<string>()
	for (const receipt of item.receipts ?? []) {
		if (receipt.verdict === "unavailable") continue
		receiptIdentities.add(`${receipt.conditionId}\u0000${receipt.verdict}`)
	}
	return {
		itemId: item.itemId,
		eligible,
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W3): the proxy's
		// limitations travel with EVERY candidate, so the observation can
		// never be read as if the proxy were the kernel's own eligibility
		// authority.
		eligibilityProxyLimitations: TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS,
		inIncumbentLineage: lineageItemIds.has(item.itemId),
		blockers: (item.blockers ?? []).length,
		ownedWait: item.pendingRequestRevision !== null,
		receiptCredits: receiptIdentities.size,
		state: item.state,
	}
}

/**
 * THE DECISION FUNCTION.
 *
 * It is PURE, TOTAL (it never throws) and side-effect free.
 *
 * PRECEDENCE (the contract):
 *
 *   1. not a same-item renewal          -> USE_DEFAULT
 *   2. the incumbent is BLOCKED          -> RECOMMEND_BLOCKER_ESCALATION
 *   3. the host owes the incumbent a verdict -> CONTINUE
 *   4. an INDEPENDENT eligible alternative exists
 *                                          -> RECOMMEND_YIELD
 *   5. the incumbent has NO observation channel AND has an established
 *      negative verdict on its own condition -> RECOMMEND_DECOMPOSITION
 *   6. a qualifying host observation exists -> CONTINUE
 *   7. model-declared progress exists     -> CONTINUE (weak evidence)
 *   8. nothing is established either way   -> USE_DEFAULT
 *
 * WHY STEP 4 RECOMMENDS A YIELD RATHER THAN A DIRECT SWITCH
 * ------------------------------------------------------
 * The advisory has NO authority to select a different item: the kernel
 * refuses a `select_item` while another item owns the quantum
 * (`DuplicateActiveExecution`), and the incumbent's own quantum has ALREADY
 * expired at this boundary (`activeItemId` is `Nothing`). So the actionable
 * step for the incumbent's owner is to RELEASE the quantum rather than to
 * renew it, letting the ordinary allocation path pick the alternative.
 * A yield is a kernel transition and the advisory never performs one.
 *
 * WHY STEP 5 IS THE ONLY DECOMPOSITION SIGNAL
 * -------------------------------------------
 * A decomposition is recommended only when the incumbent's own evidence is
 * UNOBSERVABLE (so its progress cannot be established) AND its condition has
 * been independently observed as NOT satisfied (so the work is real but
 * incomplete). An item that is merely large is NOT decomposed on the basis
 * of a count of renewals: elapsed rounds and repeated renewals are
 * EXERCISE, never PROGRESS.
 */
export function decideTwlAllocationAdvisory(input: TWLAllocationAdvisoryInput): TWLAllocationAdvisoryDecision {
	const identity = input.identity
	const decide = (
		recommendation: TWLAllocationAdvisoryRecommendation,
		reason: string,
		informed: boolean,
		subjectItemId: string | null = null,
	): TWLAllocationAdvisoryDecision => ({ recommendation, reason, informed, subjectItemId, identity })

	// 1. There is no renewal to advise about.
	if (!input.isSameItemRenewal) {
		return decide("USE_DEFAULT", "not_a_same_item_renewal", false)
	}

	// 2. An ESTABLISHED blocker is a positive, kernel-committed fact. This
	//    is the ONLY basis on which the advisory ever recommends a blocker
	//    escalation: a count of renewals is never such a basis.
	if (input.incumbentBlockers > 0) {
		return decide("RECOMMEND_BLOCKER_ESCALATION", "incumbent_has_established_blockers", true)
	}

	// 3. The host OWES a verdict for this obligation. An owned wait is a
	//    legitimate reason to continue the same item and nothing else.
	if (input.incumbentOwnedWait) {
		return decide("CONTINUE", "owned_wait_preserved", true)
	}

	// 4. An INDEPENDENT eligible alternative exists. The alternative is
	//    outside the incumbent's own lineage, so it is genuinely independent
	//    work rather than the same obligation re-shaped.
	if (input.independentAlternativeCount > 0) {
		const alternative = input.eligibleAlternatives.find((candidate) => candidate.eligible && !candidate.inIncumbentLineage)
		return decide("RECOMMEND_YIELD", "independent_eligible_alternative_available", true, alternative?.itemId ?? null)
	}

	// 5. The incumbent's own evidence is UNOBSERVABLE and its condition has
	//    been independently observed as NOT satisfied. The obligation is
	//    real but its progress cannot be established at this granularity,
	//    which is the one case a DECOMPOSITION may help.
	if (!input.incumbentObservationCovered && input.incumbentNegativeReceiptIdentities > 0) {
		return decide("RECOMMEND_DECOMPOSITION", "unobservable_incumbent_with_established_negative_verdict", true)
	}

	// 6. A qualifying host observation is recorded for the incumbent: the
	//    work is producing established results, so continuing it is right.
	//
	//    A NEGATIVE verdict (`unverified`) IS a qualifying observation: it
	//    established that the condition is NOT satisfied, which is real
	//    information about the state of the work. So a negative verdict
	//    counts here exactly like a positive one.
	if (input.incumbentDistinctReceiptIdentities > 0 || input.incumbentNegativeReceiptIdentities > 0) {
		return decide("CONTINUE", "qualifying_observation_recorded", true)
	}

	// 7. The incumbent DECLARED progress (model-declared). It is weak
	//    evidence, but it is evidence of work, and it can only support
	//    CONTINUE.
	if (input.incumbentDeclaredProgress) {
		return decide("CONTINUE", "declared_progress_present", false)
	}

	// 8. Nothing is established either way. ABSTAIN: the incumbent
	//    allocation decision stands and no alternative is claimed.
	return decide("USE_DEFAULT", "no_distinguishing_evidence", false)
}
