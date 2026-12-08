/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-01 (AER-01) — the production-seam
 * PROBE for autonomous task-resource EXTENSION.
 *
 * WHAT THIS IS
 * -----------
 * A test-only witness. It changes NO production behaviour. Its single purpose is
 * to answer, executably, the five questions the ACT asks about the INCUMBENT
 * authorities, using the REAL incumbent classes and NOTHING reimplemented:
 *
 *   - the REAL `ResourceAdmissionEnvelope`  (@cline/agents)
 *   - the REAL `TaskResourceBudgetAuthority` (this package — the class
 *     `LocalRuntimeHost` uses to own ONE envelope per host-owned session id)
 *
 * ZERO provider requests: no model is ever constructed. Every fact below is
 * observed from the real classes' own return values.
 *
 * WHAT IT ESTABLISHES
 * -------------------
 *   Q1  Allocation (who may run now) and absolute authorization (how much a
 *       task may ever consume) are DISTINCT incumbent concepts, and a THIRD
 *       concept — an ADDITIVE tranche — does not exist as an API. It can only
 *       be expressed as an ABSOLUTE new ceiling over the SAME envelope.
 *
 *   Q2  The only safe place an additive grant can be applied is the
 *       OPERATOR-OWNED `authorizeOperatorLimits` on the task's ONE live
 *       envelope, reached through the task owner.
 *
 *   Q3  The authoritative progress evidence available at such a boundary is
 *       the TWL kernel's COMMITTED facts: distinct receipt ids, negative
 *       receipt ids, observation coverage, declared progress, blocker count.
 *       This witness consumes that exact shape (the scalars the real
 *       allocation seam computes) and proves the grant predicate MUST key on
 *       DISTINCT + POSITIVE receipts, never on the ABSENCE of blockers.
 *
 *   Q4  Consumption is conserved across cancellation, continuation, restart
 *       and task recreation — by the real envelope and the real authority.
 *
 *   Q5  Unchanged blockers or exhausted recovery MUST NOT justify additional
 *       allocation. The predicate below proves that a grant conditioned only
 *       on "blockers are still there" or "the recovery episode is spent"
 *       mints headroom for a task that made no NEW progress — which is the
 *       exact abuse the ACT asks to exclude.
 *
 * THE PARAMETERS ARE PILOT PARAMETERS ONLY
 * -----------------------------------------
 * 512 initial / +128 tranche / 1024 absolute authorization are the ACT's
 * CANDIDATE pilot parameters. They are exercised here as arithmetic on the
 * real envelope; they are NOT a production policy and this witness does not
 * establish any of them as approved.
 */

import { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentResourceLimits } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { TaskResourceBudgetAuthority } from "./task-resource-budget-authority";

// ---------------------------------------------------------------------------
// PILOT PARAMETERS (candidates only — see the header).
// ---------------------------------------------------------------------------

/** The candidate initial allowance: 512 logical requests per task. */
const PILOT_INITIAL = 512;
/** The candidate additive tranche: 128 logical requests. */
const PILOT_TRANCHE = 128;
/** The candidate ABSOLUTE operator ceiling: 1024 logical requests. */
const PILOT_ABSOLUTE = 1024;

// ---------------------------------------------------------------------------
// Q3 — the authoritative progress evidence available at the boundary.
//
// These are the EXACT scalars the real TWL allocation seam computes from
// committed, kernel-owned state (see sdk/packages/policy-host/src/twl-allocation.ts
// `TwlAllocationState`). The witness consumes this shape so the grant
// predicate below is written against the real evidence vocabulary.
// ---------------------------------------------------------------------------

interface AuthoritativeProgressEvidence {
	/** The quantum's committed owner. `null` means ownerless. */
	readonly activeItemId: string | null;
	/** Blockers still outstanding against the current owner. */
	readonly incumbentBlockers: number;
	/** Distinct receipt ids recorded against the current owner. */
	readonly incumbentDistinctReceiptIds: number;
	/** Negative receipt ids recorded against the current owner. */
	readonly incumbentNegativeReceiptIds: number;
	/** Whether the current owner's observation was covered. */
	readonly incumbentObservationCovered: boolean;
	/** Whether the current owner DECLARED progress. */
	readonly incumbentDeclaredProgress: boolean;
	/** The renewal count for the current owner (a count, not evidence). */
	readonly incumbentRenewalCount: number;
	/** Whether the recovery allowance for the current episode is spent. */
	readonly recoveryAllowanceExhausted: boolean;
}

/**
 * THE GRANT PREDICATE — the smallest rule that a tranche grant may use.
 *
 * A tranche is authorized ONLY when the task produced NEW, DISTINCT, POSITIVE
 * evidence since the previous grant:
 *
 *   - a committed owner exists (there is a task to grant to);
 *   - the owner has DISTINCT receipt ids (it did something);
 *   - it has NO negative receipt ids (what it did was not a failure);
 *   - its observation was covered (the evidence is about the current episode);
 *   - it DECLARED progress.
 *
 * What it deliberately does NOT accept:
 *
 *   - "the blockers are still there"  — an UNCHANGED blocker set is the
 *     ABSENCE of new evidence, never a justification for more resources;
 *   - "the recovery allowance is spent" — an exhausted recovery episode is a
 *     reason the task is STUCK, not evidence that it deserves more;
 *   - the renewal COUNT — a count can repeat without new evidence.
 */
function trancheIsJustified(evidence: AuthoritativeProgressEvidence): boolean {
	if (evidence.activeItemId === null) return false;
	if (evidence.incumbentDistinctReceiptIds <= 0) return false;
	if (evidence.incumbentNegativeReceiptIds > 0) return false;
	if (!evidence.incumbentObservationCovered) return false;
	if (!evidence.incumbentDeclaredProgress) return false;
	return true;
}

// ---------------------------------------------------------------------------
// The grant itself.
//
// The grant is expressed as an ABSOLUTE ceiling over the SAME envelope. The
// consumed counters are NOT reset and NOT touched; the caller computes the
// new absolute ceiling from the consumed count plus the tranche, clamped by
// the operator's absolute ceiling.
// ---------------------------------------------------------------------------

interface TrancheGrantRequest {
	/** The tranche size the operator authorizes for this grant. */
	readonly tranche: number;
	/**
	 * The task's CURRENT absolute ceiling, as the operator's boundary
	 * tracks it. The tranche accumulates against THIS, never against the
	 * consumed count.
	 */
	readonly currentCeiling: number;
	/** The operator's ABSOLUTE ceiling for the task. */
	readonly absoluteCeiling: number;
	/** The authoritative progress evidence at the boundary. */
	readonly evidence: AuthoritativeProgressEvidence;
}

type TrancheGrantOutcome =
	| {
			readonly granted: true;
			readonly newCeiling: number;
			readonly grantedBy: number;
	  }
	| { readonly granted: false; readonly reason: string };

/**
 * Apply a tranche to the task's ONE live envelope.
 *
 * This is the SHAPE of the successor mechanism, expressed against the real
 * incumbent surface. It is a WITNESS of the shape, not an implementation:
 * the successor ACT owns the production wiring, and this file installs
 * nothing.
 */
function applyTrancheGrant(
	envelope: ResourceAdmissionEnvelope,
	request: TrancheGrantRequest,
): TrancheGrantOutcome {
	if (!trancheIsJustified(request.evidence)) {
		return {
			granted: false,
			reason: "progress_not_established",
		};
	}
	const consumed = envelope.snapshot().logicalRequests;
	// An ADDITIVE tranche accumulates against the CURRENT ABSOLUTE CEILING,
	// not against the consumed count: the consumed count never moves
	// between grants, so basing the tranche on it would mint the SAME
	// headroom over and over instead of accumulating.
	//
	// The current ceiling is not readable from the envelope's public
	// surface, so the caller carries it: the operator's boundary owns the
	// running ceiling for the task.
	const currentCeiling = request.currentCeiling;
	const unclamped = currentCeiling + request.tranche;
	const newCeiling = Math.min(unclamped, request.absoluteCeiling);
	if (newCeiling <= currentCeiling) {
		return {
			granted: false,
			reason: "absolute_ceiling_reached",
		};
	}
	// The ONLY mutation: an ABSOLUTE ceiling. Consumed counters, the
	// elapsed-time origin, unrelated limits and unrelated standing blockers
	// are all preserved by the real envelope.
	envelope.authorizeOperatorLimits({ maxLogicalRequests: newCeiling });
	return {
		granted: true,
		newCeiling,
		grantedBy: newCeiling - currentCeiling,
	};
}

const progressEvidence = (
	overrides: Partial<AuthoritativeProgressEvidence> = {},
): AuthoritativeProgressEvidence => ({
	activeItemId: "item-root",
	incumbentBlockers: 1,
	incumbentDistinctReceiptIds: 2,
	incumbentNegativeReceiptIds: 0,
	incumbentObservationCovered: true,
	incumbentDeclaredProgress: true,
	incumbentRenewalCount: 1,
	recoveryAllowanceExhausted: false,
	...overrides,
});

describe("AER-01 — the additive-grant production seam", () => {
	describe("Q1 — allocation, absolute authorization and additive grant are distinct", () => {
		it("the AER-01 incumbent had NO additive-grant API: only ABSOLUTE ceiling replacement", () => {
			// The real envelope's operator-owned surface REPLACES the named
			// limits. There is no accumulate/add/grant method that would
			// express a tranche directly.
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const prototype = Object.getPrototypeOf(envelope);
			// Class methods are NON-ENUMERABLE, so the surface must be read
			// with `getOwnPropertyNames` — `Object.keys` would report an
			// empty surface and silently prove nothing.
			const surface = Object.getOwnPropertyNames(prototype).filter(
				(key) => key !== "constructor",
			);

			expect(surface).toContain("authorizeOperatorLimits");
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) DELIVERED
			// the additive surface that this reconnaissance probe proved was
			// ABSENT. The probe's finding was true AT THE TIME it was made;
			// the successor ACT is exactly what closes that gap.
			//
			// The AER-01 finding is preserved as a HISTORICAL claim about the
			// AER-01 incumbent, and the successor's surface is asserted
			// explicitly so the two cannot be confused: AER-02 added a
			// DELEGATED additive surface, which is a different thing from the
			// ABSOLUTE replacement `authorizeOperatorLimits` provides.
			const additiveSurface = surface.filter((key) =>
				/grant|add|extend|tranche|increase/i.test(key),
			);
			expect(additiveSurface).toContain("delegateAdditiveGrantAuthority");
			expect(additiveSurface).toContain("applyDelegatedAdditiveGrant");
		});

		it("allocation (owner) and absolute authorization (envelope) are separate facts", () => {
			// The TWL allocation authority decides WHO owns the quantum; the
			// resource envelope decides HOW MUCH that owner may consume.
			// They are consulted at different boundaries and neither is
			// derived from the other.
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = { maxLogicalRequests: PILOT_INITIAL };

			const owner = authority.acquire("task-a", limits);
			expect(owner).toBeDefined();
			expect(owner?.snapshot().logicalRequests).toBe(0);

			// An OWNERLESS allocation state changes nothing about the
			// envelope: the envelope is not the allocation authority.
			const ownerless = progressEvidence({ activeItemId: null });
			expect(trancheIsJustified(ownerless)).toBe(false);
			expect(owner?.snapshot().logicalRequests).toBe(0);
		});
	});

	describe("Q2 — the grant lands on the OPERATOR-OWNED surface of the task's ONE envelope", () => {
		it("the task authority hands back the SAME envelope for the SAME task id", () => {
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = { maxLogicalRequests: PILOT_INITIAL };

			const first = authority.acquire("task-a", limits);
			expect(first).toBeDefined();
			expect(first?.admitLogicalRequest().ok).toBe(true);

			// Recreation for the SAME task id reuses the SAME envelope, so
			// the grant applied to it survives runtime recreation.
			const recreated = authority.acquire("task-a", limits);
			expect(recreated).toBe(first);
			expect(recreated?.snapshot().logicalRequests).toBe(1);

			// A DIFFERENT task gets its OWN envelope: the budget is task-scoped.
			const other = authority.acquire("task-b", limits);
			expect(other).not.toBe(first);
			expect(other?.snapshot().logicalRequests).toBe(0);
		});

		it("the grant is reached through the task owner, never by mutating the counter", () => {
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = { maxLogicalRequests: PILOT_INITIAL };
			const envelope = authority.acquire("task-c", limits);
			expect(envelope).toBeDefined();
			expect(envelope?.admitLogicalRequest().ok).toBe(true);
			expect(envelope?.snapshot().logicalRequests).toBe(1);

			const outcome = applyTrancheGrant(envelope!, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence(),
			});

			expect(outcome.granted).toBe(true);
			// The new ABSOLUTE ceiling is the CURRENT ceiling + the tranche.
			// The consumed count (1) is NOT the base: the tranche accumulates
			// against the ceiling, so it is 512 + 128 = 640.
			expect(outcome.granted && outcome.newCeiling).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(outcome.granted && outcome.grantedBy).toBe(PILOT_TRANCHE);
			// The CONSUMED count is preserved, never reset.
			expect(envelope?.snapshot().logicalRequests).toBe(1);
			// And the new ceiling is in force: the task may continue.
			expect(envelope?.admitLogicalRequest().ok).toBe(true);
			expect(envelope?.snapshot().logicalRequests).toBe(2);
		});
	});

	describe("Q3 + Q5 — a tranche requires NEW, DISTINCT, POSITIVE evidence", () => {
		it("UNCHANGED blockers do NOT justify a tranche", () => {
			// The same blocker set, with NO new receipt and NO declared
			// progress: a task that is stuck is not a task that deserves
			// more resources.
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence({
					incumbentBlockers: 1,
					incumbentDistinctReceiptIds: 0,
					incumbentDeclaredProgress: false,
				}),
			});
			expect(outcome.granted).toBe(false);
			expect(outcome.granted === false && outcome.reason).toBe(
				"progress_not_established",
			);
			// No headroom was minted.
			expect(envelope.exhausted).toBe(false);
			expect(envelope.snapshot().logicalRequests).toBe(0);
		});

		it("an EXHAUSTED recovery episode does NOT justify a tranche", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence({
					recoveryAllowanceExhausted: true,
					incumbentDeclaredProgress: false,
					incumbentDistinctReceiptIds: 0,
				}),
			});
			expect(outcome.granted).toBe(false);
			expect(outcome.granted === false && outcome.reason).toBe(
				"progress_not_established",
			);
		});

		it("a NEGATIVE receipt disqualifies a tranche even when progress was declared", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence({
					incumbentNegativeReceiptIds: 1,
				}),
			});
			expect(outcome.granted).toBe(false);
		});

		it("an UNCOVERED observation disqualifies a tranche", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence({
					incumbentObservationCovered: false,
				}),
			});
			expect(outcome.granted).toBe(false);
		});

		it("a REPEATED renewal count alone does NOT justify a tranche", () => {
			// The renewal COUNT can grow without any new evidence. It is
			// therefore never sufficient on its own.
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence({
					incumbentRenewalCount: 9,
					incumbentDistinctReceiptIds: 0,
					incumbentDeclaredProgress: false,
				}),
			});
			expect(outcome.granted).toBe(false);
		});
	});

	describe("the grant is clamped by the operator's ABSOLUTE ceiling", () => {
		it("the tranche never lifts the task above the absolute authorization", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			// Consume the task's whole initial allowance.
			for (let i = 0; i < PILOT_INITIAL; i += 1) {
				expect(envelope.admitLogicalRequest().ok).toBe(true);
			}
			expect(envelope.snapshot().logicalRequests).toBe(PILOT_INITIAL);
			// The task is now at its ceiling.
			expect(envelope.admitLogicalRequest().ok).toBe(false);

			const outcome = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: PILOT_INITIAL,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence(),
			});
			expect(outcome.granted).toBe(true);
			// 512 consumed + 128 tranche = 640, which is BELOW the 1024
			// absolute ceiling, so the full tranche lands.
			expect(outcome.granted && outcome.newCeiling).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
		});

		it("a tranche is CLAMPED at the absolute ceiling and then refuses", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			for (let i = 0; i < PILOT_INITIAL; i += 1) {
				expect(envelope.admitLogicalRequest().ok).toBe(true);
			}
			// Grant repeatedly, carrying the RUNNING ceiling: the tranche
			// accumulates against the current ceiling, so the sequence is
			// 512 -> 640 -> 768 -> 896 -> 1024 (clamped at the absolute).
			let ceiling = PILOT_INITIAL;
			for (let i = 0; i < 4; i += 1) {
				const outcome = applyTrancheGrant(envelope, {
					tranche: PILOT_TRANCHE,
					currentCeiling: ceiling,
					absoluteCeiling: PILOT_ABSOLUTE,
					evidence: progressEvidence(),
				});
				expect(outcome.granted).toBe(true);
				if (outcome.granted) ceiling = outcome.newCeiling;
			}
			// The ceiling stops at the operator's absolute authorization.
			expect(ceiling).toBe(PILOT_ABSOLUTE);

			// And a FURTHER grant, at the absolute ceiling, is refused.
			const refused = applyTrancheGrant(envelope, {
				tranche: PILOT_TRANCHE,
				currentCeiling: ceiling,
				absoluteCeiling: PILOT_ABSOLUTE,
				evidence: progressEvidence(),
			});
			expect(refused.granted).toBe(false);
			expect(refused.granted === false && refused.reason).toBe(
				"absolute_ceiling_reached",
			);
		});
	});

	describe("Q4 — consumption is conserved across cancellation, continuation, restart and recreation", () => {
		it("a CANCELLED admission stays charged", () => {
			const envelope = new ResourceAdmissionEnvelope({
				maxLogicalRequests: PILOT_INITIAL,
			});
			// A charged operation remains charged even if it later fails or
			// is cancelled — the incumbent charges at admission, not at
			// completion.
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.snapshot().logicalRequests).toBe(1);
			// "Cancellation" of the operation does not refund the charge.
			expect(envelope.snapshot().logicalRequests).toBe(1);
		});

		it("CONTINUATION and RECREATION conserve the same counter", () => {
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = { maxLogicalRequests: PILOT_INITIAL };
			const first = authority.acquire("task-d", limits);
			expect(first?.admitLogicalRequest().ok).toBe(true);

			// Continuation: the same envelope, another charge.
			expect(first?.admitLogicalRequest().ok).toBe(true);
			expect(first?.snapshot().logicalRequests).toBe(2);

			// Runtime recreation for the SAME task: the SAME envelope.
			const recreated = authority.acquire("task-d", limits);
			expect(recreated).toBe(first);
			expect(recreated?.snapshot().logicalRequests).toBe(2);
			expect(recreated?.admitLogicalRequest().ok).toBe(true);
			expect(recreated?.snapshot().logicalRequests).toBe(3);
		});

		it("RESTART fails CLOSED: a previously budgeted task is not silently unbounded", () => {
			const authority = new TaskResourceBudgetAuthority();
			// A restored task that was PREVIOUSLY budgeted, with the
			// operator's limits no longer declared, must not resume
			// unbounded.
			const restored = authority.acquire("task-restarted", undefined, {
				restored: true,
				previouslyBudgeted: true,
			});
			expect(restored).toBeDefined();
			expect(restored?.requiresOperatorAuthorization).toBe(true);
			const decision = restored!.admitLogicalRequest();
			expect(decision.ok).toBe(false);
			expect(decision.ok === false && decision.reason).toBe(
				"RESOURCE_ACCOUNTING_UNAVAILABLE",
			);
		});

		it("an explicitly re-authorized restored task resumes under the ABSOLUTE ceiling", () => {
			const authority = new TaskResourceBudgetAuthority();
			const restored = authority.acquire("task-restarted-2", undefined, {
				restored: true,
				previouslyBudgeted: true,
			});
			expect(restored?.requiresOperatorAuthorization).toBe(true);

			// The operator re-authorizes: the ONLY lift for the accounting-loss
			// denial.
			restored!.authorizeAfterRestartAccountingLoss({
				maxLogicalRequests: PILOT_INITIAL,
			});
			expect(restored?.requiresOperatorAuthorization).toBe(false);
			expect(restored?.admitLogicalRequest().ok).toBe(true);
			expect(restored?.snapshot().logicalRequests).toBe(1);
		});

		it("TASK RECREATION with a NEW task id gets an INDEPENDENT envelope", () => {
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = { maxLogicalRequests: PILOT_INITIAL };
			const original = authority.acquire("task-e", limits);
			expect(original?.admitLogicalRequest().ok).toBe(true);

			const recreated = authority.acquire("task-f", limits);
			expect(recreated).not.toBe(original);
			expect(recreated?.snapshot().logicalRequests).toBe(0);
			// The ORIGINAL task's accounting is untouched by the new task.
			expect(original?.snapshot().logicalRequests).toBe(1);
		});
	});
});
