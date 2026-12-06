/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — THE ALLOCATION ADVISORY
 * CONTRACT WITNESS.
 *
 * WHAT IS EXERCISED
 * -----------------
 * The REAL `decideTwlAllocationAdvisory` decision function over the REAL
 * typed input contract, with every input field built from the shape the
 * COMMITTED kernel snapshot actually carries.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 * Does the advisory contract distinguish the alternatives the ACT names,
 * using ONLY authoritative observable state — and does it stay an ADVISORY
 * (never a transition, never a forced yield, never a synthetic progress
 * claim)?
 *
 * EVIDENCE CLASS: PURE_DECISION_FUNCTION / SYNTHETIC_INPUT.
 */

import { describe, expect, it } from "vitest"
import {
	advisoryCandidateFor,
	decideTwlAllocationAdvisory,
	TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS,
	type TWLAllocationAdvisoryInput,
} from "../task-work-ledger/allocation-advisory"
import type { TWLWorkItemJson } from "../task-work-ledger/elm-bridge"

const IDENTITY = {
	sessionId: "SESSION-HEP-TWL-ALLOC-01",
	taskId: "TASK-HEP-TWL-ALLOC-01",
	revision: 42,
	itemId: "root",
	epoch: "epoch-7",
} as const

/** A committed item with the kernel's own field shape. */
function item(overrides: Partial<TWLWorkItemJson> & { itemId: string }): TWLWorkItemJson {
	return {
		parentItemId: null,
		title: overrides.itemId,
		state: "InProgress",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond-${overrides.itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		expiryCount: 0,
		renewalCount: 0,
		renewalPending: false,
		assuranceRequirement: "host_verification",
		attestations: [],
		...overrides,
	} as TWLWorkItemJson
}

/** The baseline input: a renewal of an item with nothing established. */
function input(overrides: Partial<TWLAllocationAdvisoryInput> = {}): TWLAllocationAdvisoryInput {
	return {
		identity: IDENTITY,
		isSameItemRenewal: true,
		incumbentState: "InProgress",
		incumbentBlockers: 0,
		incumbentOwnedWait: false,
		incumbentDistinctReceiptIdentities: 0,
		incumbentNegativeReceiptIdentities: 0,
		incumbentObservationCovered: true,
		incumbentRenewalCount: 1,
		incumbentExpiryCount: 1,
		incumbentChargedRounds: 8,
		incumbentDeclaredProgress: false,
		eligibleAlternatives: [],
		independentAlternativeCount: 0,
		incumbentChildCount: 0,
		...overrides,
	}
}

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — the allocation advisory contract", () => {
	it("is an ADVISORY: it emits only recommendation vocabulary, never a transition", () => {
		const recommendation = decideTwlAllocationAdvisory(
			input({
				independentAlternativeCount: 1,
				eligibleAlternatives: [
					{
						itemId: "alt-1",
						eligible: true,
						eligibilityProxyLimitations: TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS,
						inIncumbentLineage: false,
						blockers: 0,
						ownedWait: false,
						receiptCredits: 0,
						state: "Pending",
					},
				],
			}),
		).recommendation
		// The vocabulary contains NO force/cancel/abort member.
		expect([
			"CONTINUE",
			"RECOMMEND_DECOMPOSITION",
			"RECOMMEND_YIELD",
			"RECOMMEND_BLOCKER_ESCALATION",
			"USE_DEFAULT",
		]).toContain(recommendation)
		expect(recommendation).toBe("RECOMMEND_YIELD")
	})

	it("abstains (USE_DEFAULT) when the decision is not a same-item renewal", () => {
		const decision = decideTwlAllocationAdvisory(input({ isSameItemRenewal: false }))
		expect(decision.recommendation).toBe("USE_DEFAULT")
		expect(decision.informed).toBe(false)
		expect(decision.reason).toBe("not_a_same_item_renewal")
	})

	it("abstains (USE_DEFAULT) when NOTHING distinguishes the alternatives", () => {
		const decision = decideTwlAllocationAdvisory(input())
		expect(decision.recommendation).toBe("USE_DEFAULT")
		expect(decision.informed).toBe(false)
		expect(decision.reason).toBe("no_distinguishing_evidence")
	})

	it("CONTINUEs on an owned wait: the host owes a verdict for the incumbent", () => {
		const decision = decideTwlAllocationAdvisory(input({ incumbentOwnedWait: true }))
		expect(decision.recommendation).toBe("CONTINUE")
		expect(decision.reason).toBe("owned_wait_preserved")
	})

	it("RECOMMEND_BLOCKER_ESCALATION only on ESTABLISHED blockers", () => {
		const decision = decideTwlAllocationAdvisory(input({ incumbentBlockers: 2 }))
		expect(decision.recommendation).toBe("RECOMMEND_BLOCKER_ESCALATION")
		expect(decision.informed).toBe(true)
	})

	it("NEVER infers lack of progress from elapsed rounds or repeated renewals alone", () => {
		// 130 renewals, 130 expiries, many charged rounds — and NOTHING else
		// established. The advisory must ABSTAIN, not recommend a change.
		const decision = decideTwlAllocationAdvisory(
			input({
				incumbentRenewalCount: 130,
				incumbentExpiryCount: 130,
				incumbentChargedRounds: 1040,
			}),
		)
		expect(decision.recommendation).toBe("USE_DEFAULT")
		expect(decision.reason).toBe("no_distinguishing_evidence")
	})

	it("RECOMMEND_YIELD when an INDEPENDENT eligible alternative exists", () => {
		const decision = decideTwlAllocationAdvisory(
			input({
				independentAlternativeCount: 1,
				eligibleAlternatives: [
					{
						itemId: "alt-1",
						eligible: true,
						eligibilityProxyLimitations: TWL_ALLOCATION_ELIGIBILITY_PROXY_LIMITATIONS,
						inIncumbentLineage: false,
						blockers: 0,
						ownedWait: false,
						receiptCredits: 0,
						state: "Pending",
					},
				],
			}),
		)
		expect(decision.recommendation).toBe("RECOMMEND_YIELD")
		expect(decision.subjectItemId).toBe("alt-1")
	})

	it("RECOMMEND_DECOMPOSITION only when the incumbent is UNOBSERVABLE with a NEGATIVE verdict", () => {
		const decision = decideTwlAllocationAdvisory(
			input({
				incumbentObservationCovered: false,
				incumbentNegativeReceiptIdentities: 1,
			}),
		)
		expect(decision.recommendation).toBe("RECOMMEND_DECOMPOSITION")
		expect(decision.informed).toBe(true)
	})

	it("does NOT recommend decomposition when the incumbent IS observable", () => {
		const decision = decideTwlAllocationAdvisory(
			input({
				incumbentObservationCovered: true,
				incumbentNegativeReceiptIdentities: 1,
			}),
		)
		expect(decision.recommendation).toBe("CONTINUE")
		expect(decision.reason).toBe("qualifying_observation_recorded")
	})

	it("CONTINUEs on a qualifying host observation", () => {
		const decision = decideTwlAllocationAdvisory(input({ incumbentDistinctReceiptIdentities: 1 }))
		expect(decision.recommendation).toBe("CONTINUE")
		expect(decision.reason).toBe("qualifying_observation_recorded")
	})

	it("treats model-declared progress as WEAK evidence: CONTINUE, never a RECOMMEND_*", () => {
		const decision = decideTwlAllocationAdvisory(input({ incumbentDeclaredProgress: true }))
		expect(decision.recommendation).toBe("CONTINUE")
		expect(decision.informed).toBe(false)
		expect(decision.reason).toBe("declared_progress_present")
	})

	it("preserves the IDENTITY of the decision it was recorded against", () => {
		const decision = decideTwlAllocationAdvisory(input())
		expect(decision.identity).toEqual(IDENTITY)
		expect(decision.identity.sessionId).toBe("SESSION-HEP-TWL-ALLOC-01")
		expect(decision.identity.taskId).toBe("TASK-HEP-TWL-ALLOC-01")
		expect(decision.identity.revision).toBe(42)
		expect(decision.identity.epoch).toBe("epoch-7")
		expect(decision.identity.itemId).toBe("root")
	})
})

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — the candidate reducer mirrors the kernel's eligibility", () => {
	it("refuses a candidate with an UNRESOLVED dependency (the kernel's RefusedDependency rule)", () => {
		const candidate = advisoryCandidateFor(
			item({ itemId: "alt-1", state: "Pending", dependencies: ["dep-1"] }),
			new Set<string>(),
			new Set<string>(),
		)
		expect(candidate.eligible).toBe(false)
	})

	it("treats a dependency on a DISPOSED item as resolved (the kernel's own rule)", () => {
		const candidate = advisoryCandidateFor(
			item({ itemId: "alt-1", state: "Pending", dependencies: ["dep-1"] }),
			new Set<string>(),
			new Set(["dep-1"]),
		)
		expect(candidate.eligible).toBe(true)
	})

	it("refuses a candidate with established blockers (the kernel's RefusedBlocked rule)", () => {
		const candidate = advisoryCandidateFor(
			item({ itemId: "alt-1", state: "Pending", blockers: ["env-down"] }),
			new Set<string>(),
			new Set<string>(),
		)
		expect(candidate.eligible).toBe(false)
		expect(candidate.blockers).toBe(1)
	})

	it("refuses a candidate in a CLOSED state (the kernel's RefusedClosedState rule)", () => {
		const candidate = advisoryCandidateFor(item({ itemId: "alt-1", state: "Verified" }), new Set<string>(), new Set<string>())
		expect(candidate.eligible).toBe(false)
	})

	it("counts DISTINCT receipt identities, not occurrences (a repeated request earns nothing)", () => {
		const candidate = advisoryCandidateFor(
			item({
				itemId: "alt-1",
				receipts: [
					{
						receiptId: "r1",
						itemId: "alt-1",
						source: "host",
						verdict: "verified",
						revision: 1,
						conditionId: "c1",
						requestRevision: 1,
					},
					{
						receiptId: "r2",
						itemId: "alt-1",
						source: "host",
						verdict: "verified",
						revision: 2,
						conditionId: "c1",
						requestRevision: 2,
					},
				],
			}),
			new Set<string>(),
			new Set<string>(),
		)
		expect(candidate.receiptCredits).toBe(1)
	})

	it("does NOT count an `unavailable` receipt as a credit (nothing was established)", () => {
		const candidate = advisoryCandidateFor(
			item({
				itemId: "alt-1",
				receipts: [
					{
						receiptId: "r1",
						itemId: "alt-1",
						source: "host",
						verdict: "unavailable",
						revision: 1,
						conditionId: "c1",
						requestRevision: 1,
					},
				],
			}),
			new Set<string>(),
			new Set<string>(),
		)
		expect(candidate.receiptCredits).toBe(0)
	})

	it("marks a candidate in the incumbent's own lineage", () => {
		const candidate = advisoryCandidateFor(
			item({ itemId: "child-1", parentItemId: "root" }),
			new Set(["root", "child-1"]),
			new Set<string>(),
		)
		expect(candidate.inIncumbentLineage).toBe(true)
	})
})
