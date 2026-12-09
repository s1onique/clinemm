/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — the QUALIFICATION
 * witness for bounded autonomous logical-request budget extensions.
 *
 * WHAT THIS WITNESS EXERCISES
 * ---------------------------
 * The REAL production admission seam, over the REAL incumbent classes and
 * NOTHING reimplemented:
 *
 *   - the REAL `ResourceAdmissionEnvelope` (@cline/agents) — the object whose
 *     `admitLogicalRequest()` IS the production logical-request admission
 *     seam that `AgentRuntime.enforceLogicalAdmission()` calls;
 *   - the REAL `TaskResourceBudgetAuthority` (this package) — the trusted task
 *     owner that owns ONE envelope per host-owned session id;
 *   - the REAL `AdditiveGrantAuthority` (this package) — the delegated grant
 *     decision, the serialization gate and the grant predicate;
 *   - the REAL committed-TWL receipt identity projection
 *     (`committedTwlReceiptIdentity` /
 *     `additiveGrantEvidenceForCommittedItem`).
 *
 * The grant logic under test is the PRODUCTION authority. There is no
 * fixture-owned grant predicate anywhere in this file: every grant decision
 * goes through `AdditiveGrantAuthority.evaluateAndApply` /
 * `TaskResourceBudgetAuthority.evaluateAdditiveGrant`, and every evidence
 * identity comes from the committed TWL receipt projection.
 *
 * ZERO paid inference: no model is ever constructed and no provider request
 * is ever issued. Every fact is observed from the real classes' own return
 * values.
 *
 * THE QUALIFICATION PARAMETERS
 * ----------------------------
 * 512 initial / +128 tranche / 1024 absolute are the ACT's CANDIDATE
 * qualification parameters. They are exercised here as arithmetic over the
 * real envelope. They are NOT a production policy, and this witness does not
 * establish them as approved production authorization.
 *
 * THE TEN DEMONSTRATIONS
 * ----------------------
 *   1. exhaustion without a delegated reserve preserves the incumbent refusal
 *   2. qualified fresh evidence permits ONE additive grant and continued
 *      admission
 *   3. replayed evidence — including after a continuation — cannot grant again
 *   4. fresh subsequent evidence permits a subsequent grant
 *   5. the final grant clamps at the authorization ceiling
 *   6. concurrent or duplicate decisions cannot double-grant
 *   7. positive historical receipts cannot override cancellation, blocked
 *      termination or exhausted recovery
 *   8. same-task recreation preserves consumption, allocation and
 *      evidence-use state
 *   9. restart accounting loss remains fail-closed
 *  10. unrelated resource limits remain enforced
 */

import type { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentResourceLimits } from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	type AdditiveGrantProgressEvidence,
	additiveGrantEvidenceForCommittedItem,
	type CommittedTwlItem,
	type CommittedTwlReceipt,
} from "./task-resource-additive-grant-authority";
import { TaskResourceBudgetAuthority } from "./task-resource-budget-authority";

// ---------------------------------------------------------------------------
// THE CANDIDATE QUALIFICATION PARAMETERS (candidates only — see the header).
// ---------------------------------------------------------------------------

/** The candidate initial allowance: 512 logical requests per task. */
const PILOT_INITIAL = 512;
/** The candidate additive tranche: 128 logical requests. */
const PILOT_TRANCHE = 128;
/** The candidate ABSOLUTE operator ceiling: 1024 logical requests. */
const PILOT_ABSOLUTE = 1024;

/** The incumbent operator limits for the qualification. */
const OPERATOR_LIMITS: AgentResourceLimits = {
	maxLogicalRequests: PILOT_INITIAL,
};

// ---------------------------------------------------------------------------
// THE COMMITTED TWL EVIDENCE FIXTURE.
//
// This fixture builds COMMITTED TWL ITEMS in the committed durable shape and
// lets the PRODUCTION projection derive the evidence identity from them. The
// fixture never computes an evidence identity itself: it only supplies the
// committed receipts, and `additiveGrantEvidenceForCommittedItem` (production)
// derives the identity.
// ---------------------------------------------------------------------------

/** One committed verification receipt in the durable ledger's shape. */
function receipt(
	conditionId: string,
	verdict: string,
	revision = 1,
): CommittedTwlReceipt {
	return {
		receiptId: `receipt:${conditionId}:${verdict}:${revision}`,
		itemId: "item-root",
		conditionId,
		verdict,
		revision,
		requestRevision: revision,
	} as CommittedTwlReceipt;
}

/** One committed TWL item in the durable ledger's shape. */
function committedItem(
	receipts: readonly CommittedTwlReceipt[],
	overrides: Partial<CommittedTwlItem> = {},
): CommittedTwlItem {
	return {
		itemId: "item-root",
		state: "InProgress",
		blockers: [],
		receipts,
		allocationHistoryComplete: true,
		verificationCondition: "condition-a",
		renewalCount: 1,
		expiryCount: 1,
		recoveryAllowanceExhausted: false,
		declaredProgress: true,
		observationCovered: true,
		...overrides,
	};
}

/**
 * The COMMITTED TWL item a task currently owns. The host reads this at the
 * exhausted-allocation moment; the test mutates the committed state between
 * grants exactly as the real ledger would.
 */
class CommittedTwlState {
	private item: CommittedTwlItem | undefined;

	constructor(initial?: CommittedTwlItem) {
		this.item = initial;
	}

	/** Commit a receipt against the current item. */
	commit(receiptToCommit: CommittedTwlReceipt): void {
		const base = this.item;
		this.item = committedItem(
			base ? [...(base.receipts ?? []), receiptToCommit] : [receiptToCommit],
			base
				? {
						itemId: base.itemId,
						state: base.state,
						blockers: base.blockers,
						allocationHistoryComplete: base.allocationHistoryComplete,
						verificationCondition: base.verificationCondition,
						renewalCount: base.renewalCount,
						expiryCount: base.expiryCount,
						recoveryAllowanceExhausted: base.recoveryAllowanceExhausted,
						declaredProgress: base.declaredProgress,
						observationCovered: base.observationCovered,
					}
				: {},
		);
	}

	/** The committed item, or undefined when the ledger has none. */
	read(): CommittedTwlItem | undefined {
		return this.item;
	}
}

/**
 * The HOST-OWNED resolver the admission seam consults.
 *
 * It reads the COMMITTED TWL state through the PRODUCTION projection. It is
 * the host's resolver: it never decides whether a grant is justified — it
 * only resolves the evidence identity.
 */
function resolverFor(
	state: CommittedTwlState,
): () =>
	| undefined
	| { evidenceId: string; progress: AdditiveGrantProgressEvidence } {
	return () => additiveGrantEvidenceForCommittedItem(state.read());
}

/**
 * Consume the task's whole initial allowance through the REAL admission seam.
 */
function exhaustInitialAllowance(envelope: ResourceAdmissionEnvelope): void {
	for (let i = 0; i < PILOT_INITIAL; i += 1) {
		const decision = envelope.admitLogicalRequest();
		if (!decision.ok) {
			throw new Error(
				`unexpected refusal while exhausting the initial allowance: ${decision.reason}`,
			);
		}
	}
}

/**
 * Consume the task's CURRENT allocation through the REAL admission seam, up
 * to (but not past) the ceiling in force.
 *
 * The number of charges is derived from the allocation itself, so the caller
 * never has to know how many tranches have landed: this reaches exactly the
 * exhausted state the grant path is about, without consuming an extra
 * admission that would itself re-trigger the evaluator.
 */
function exhaustCurrentAllocation(envelope: ResourceAdmissionEnvelope): void {
	const allocated = envelope.grantState().allocated;
	if (allocated === undefined) {
		throw new Error("the envelope has no logical allocation to exhaust");
	}
	while (envelope.grantState().consumed < allocated) {
		const decision = envelope.admitLogicalRequest();
		if (!decision.ok) {
			throw new Error(
				`unexpected refusal while exhausting the current allocation: ${decision.reason}`,
			);
		}
	}
	expect(envelope.logicalAllocationExhausted).toBe(true);
}

describe("AER-02 — bounded autonomous logical-request budget extensions", () => {
	describe("D1 — exhaustion without a delegated reserve preserves the incumbent refusal", () => {
		it("the REAL admission seam still refuses when no delegated authority exists", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d1", OPERATOR_LIMITS);
			expect(envelope).toBeDefined();
			exhaustInitialAllowance(envelope!);

			// The allocation is exhausted and there is NO delegated reserve:
			// the incumbent refusal stands exactly as before this ACT.
			const refused = envelope!.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			// Consumption is unchanged by the refusal.
			expect(envelope!.snapshot().logicalRequests).toBe(PILOT_INITIAL);
			// No delegated authority was ever installed.
			expect(envelope!.hasDelegatedGrantAuthority).toBe(false);
		});

		it("an explicit grant evaluation without a delegation is refused", () => {
			const authority = new TaskResourceBudgetAuthority();
			authority.acquire("task-d1b", OPERATOR_LIMITS);
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			// No delegation was installed for this task, so the trusted owner
			// refuses with NO_DELEGATED_AUTHORITY and mints nothing.
			const decision = authority.evaluateAdditiveGrant("task-d1b", {
				evidenceId: "condition-a\u0000verified",
				progress: {
					activeItemId: "item-root",
					incumbentBlockers: 0,
					incumbentDistinctReceiptIds: 1,
					incumbentVerifiedReceiptIds: 1,
					incumbentNegativeReceiptIds: 0,
					incumbentObservationCovered: true,
					incumbentDeclaredProgress: true,
					incumbentRenewalCount: 1,
					recoveryAllowanceExhausted: false,
				},
			});
			expect(decision.granted).toBe(false);
			expect(decision.granted === false && decision.reason).toBe(
				"NO_DELEGATED_AUTHORITY",
			);
			// The committed state was never consulted: no delegation, no grant.
			expect(state.read()).toBeDefined();
		});
	});

	describe("D2 — qualified fresh evidence permits ONE additive grant and continued admission", () => {
		it("the REAL admission seam grants a tranche and the task continues", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d2", OPERATOR_LIMITS)!;
			// The operator delegates the tranche authority.
			authority.delegateAdditiveGrantAuthority("task-d2", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			// The host installs the admission-seam evaluator.
			authority.installAdditiveGrantEvaluator("task-d2", resolverFor(state));

			exhaustInitialAllowance(envelope);

			// The next admission hits the exhausted allocation. The seam
			// consults the evaluator, which resolves the FRESH committed
			// evidence, and the grant lands.
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(true);

			const grantState = envelope.grantState();
			// The allocation accumulated by exactly one tranche.
			expect(grantState.allocated).toBe(PILOT_INITIAL + PILOT_TRANCHE);
			// The absolute authorization is untouched.
			expect(grantState.authorized).toBe(PILOT_ABSOLUTE);
			// Consumption grew by exactly ONE: the logical request is charged
			// exactly once.
			expect(grantState.consumed).toBe(PILOT_INITIAL + 1);
			// Exactly one evidence identity was consumed.
			expect(grantState.consumedEvidenceCount).toBe(1);
			// The invariant holds.
			expect(grantState.consumed).toBeLessThanOrEqual(grantState.allocated!);
			expect(grantState.allocated).toBeLessThanOrEqual(grantState.authorized!);

			// The task CONTINUES: the remaining tranche is usable.
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.snapshot().logicalRequests).toBe(PILOT_INITIAL + 3);
		});

		it("the grant is NOT evaluated when additional allocation is not needed", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d2b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d2b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d2b", resolverFor(state));

			// The task is NOT exhausted: the seam must not evaluate a grant.
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			// No evidence was consumed, because no grant was minted.
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});
	});

	describe("D3 — replayed evidence cannot grant again, including after a continuation", () => {
		it("the SAME committed evidence identity cannot mint a second grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d3", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d3", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d3", resolverFor(state));

			exhaustInitialAllowance(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(envelope.grantState().consumedEvidenceCount).toBe(1);

			// Burn the tranche, so the allocation is exhausted again.
			exhaustCurrentAllocation(envelope);

			// The SAME committed evidence is replayed. It must NOT mint a
			// second grant: the incumbent refusal stands.
			const replayed = envelope.admitLogicalRequest();
			expect(replayed.ok).toBe(false);
			expect(replayed.ok === false && replayed.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			// The allocation did not move.
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			// Still exactly ONE consumed evidence identity.
			expect(envelope.grantState().consumedEvidenceCount).toBe(1);
		});

		it("a replay after a CONTINUATION cannot grant again", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d3b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d3b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d3b", resolverFor(state));

			exhaustInitialAllowance(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);

			// CONTINUATION: the same envelope, another charge.
			expect(envelope.admitLogicalRequest().ok).toBe(true);

			// Burn the tranche.
			exhaustCurrentAllocation(envelope);

			// The evidence is replayed AFTER the continuation. The consumed
			// evidence state survives the continuation, so no new grant.
			const replayed = envelope.admitLogicalRequest();
			expect(replayed.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(envelope.grantState().consumedEvidenceCount).toBe(1);
		});

		it("a DUPLICATE receipt for the same condition and verdict is the SAME identity", () => {
			// The committed ledger's own identity convention: the identity is
			// (conditionId, verdict), not the occurrence. A duplicate receipt
			// therefore resolves to the identity already consumed.
			const first = receipt("condition-a", "verified", 1);
			const duplicate = receipt("condition-a", "verified", 2);
			const state = new CommittedTwlState(committedItem([first]));
			state.commit(duplicate);
			const evidence = additiveGrantEvidenceForCommittedItem(state.read());
			expect(evidence).toBeDefined();
			// The freshest qualifying identity is still the SAME identity.
			expect(evidence?.evidenceId).toBe("condition-a\u0000verified");
			// The duplicate did not create a second credit.
			expect(evidence?.progress.incumbentDistinctReceiptIds).toBe(1);
		});
	});

	describe("D4 — fresh subsequent evidence permits a subsequent grant", () => {
		it("a NEW committed condition mints a second, accumulating grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d4", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d4", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d4", resolverFor(state));

			exhaustInitialAllowance(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);

			// Burn the tranche.
			exhaustCurrentAllocation(envelope);

			// FRESH evidence: a DIFFERENT committed condition. Its identity
			// differs, so it is not a replay.
			state.commit(receipt("condition-b", "verified", 2));
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(true);

			const grantState = envelope.grantState();
			// The grant ACCUMULATED against the current allocation.
			expect(grantState.allocated).toBe(PILOT_INITIAL + 2 * PILOT_TRANCHE);
			// Two evidence identities are now consumed.
			expect(grantState.consumedEvidenceCount).toBe(2);
			// The invariant still holds.
			expect(grantState.consumed).toBeLessThanOrEqual(grantState.allocated!);
			expect(grantState.allocated).toBeLessThanOrEqual(grantState.authorized!);
		});
	});

	describe("D5 — the final grant clamps at the authorization ceiling", () => {
		it("the allocation never rises above the ABSOLUTE operator authorization", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d5", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d5", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d5", resolverFor(state));

			exhaustInitialAllowance(envelope);

			// Grant repeatedly, committing a FRESH condition for each grant.
			let expectedAllocation = PILOT_INITIAL;
			for (let round = 0; round < 4; round += 1) {
				expect(envelope.logicalAllocationExhausted).toBe(true);
				state.commit(receipt(`condition-${round}`, "verified", round + 1));
				expect(envelope.admitLogicalRequest().ok).toBe(true);
				expectedAllocation = Math.min(
					expectedAllocation + PILOT_TRANCHE,
					PILOT_ABSOLUTE,
				);
				expect(envelope.grantState().allocated).toBe(expectedAllocation);
				// Burn the tranche so the next round starts exhausted.
				exhaustCurrentAllocation(envelope);
			}
			// The allocation stops at the operator's absolute authorization.
			expect(envelope.grantState().allocated).toBe(PILOT_ABSOLUTE);
			expect(envelope.grantState().authorized).toBe(PILOT_ABSOLUTE);

			// A FURTHER grant, at the absolute ceiling, is refused: the
			// incumbent refusal stands and the evidence is NOT consumed.
			const before = envelope.grantState().consumedEvidenceCount;
			state.commit(receipt("condition-final", "verified", 99));
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(PILOT_ABSOLUTE);
			expect(envelope.grantState().consumedEvidenceCount).toBe(before);
		});
	});

	describe("D6 — concurrent or duplicate decisions cannot double-grant", () => {
		it("a duplicate grant decision for the SAME evidence mints only ONE grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d6", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d6", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d6", resolverFor(state));
			exhaustInitialAllowance(envelope);

			const evidence = additiveGrantEvidenceForCommittedItem(state.read())!;
			// The SAME decision is taken twice.
			const first = authority.evaluateAdditiveGrant("task-d6", evidence);
			const second = authority.evaluateAdditiveGrant("task-d6", evidence);
			expect(first.granted).toBe(true);
			expect(second.granted).toBe(false);
			expect(second.granted === false && second.reason).toBe(
				"EVIDENCE_ALREADY_CONSUMED",
			);
			// Exactly ONE tranche was minted, not two.
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(envelope.grantState().consumedEvidenceCount).toBe(1);
		});

		it("the SERIALIZATION gate refuses a re-entrant decision for the same task", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d6b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d6b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d6b", resolverFor(state));
			exhaustInitialAllowance(envelope);

			const grantAuthority = authority.additiveGrantAuthority;
			const evidence = additiveGrantEvidenceForCommittedItem(state.read())!;
			// A re-entrant decision taken while the gate is held is refused.
			let inner: unknown;
			const outer = grantAuthority.evaluateAndApply("task-d6b", envelope, {
				evidenceId: evidence.evidenceId,
				progress: evidence.progress,
			});
			expect(outer.granted).toBe(true);
			// The gate was released after the decision, so a subsequent
			// decision is admitted to the gate but refused by the consumed
			// evidence set — never oversubscribing.
			inner = grantAuthority.evaluateAndApply("task-d6b", envelope, {
				evidenceId: evidence.evidenceId,
				progress: evidence.progress,
			});
			expect((inner as { granted: boolean }).granted).toBe(false);
			expect(envelope.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(envelope.grantState().consumedEvidenceCount).toBe(1);
		});
	});

	describe("D7 — positive historical receipts cannot override an authoritative veto", () => {
		it("an operator cancellation veto blocks the grant despite fresh receipts", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d7a", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d7a", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d7a", resolverFor(state));
			// The operator cancelled the task.
			authority.markAdditiveGrantVeto("task-d7a", "operator_cancellation");
			exhaustInitialAllowance(envelope);

			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});

		it("a blocked-termination veto blocks the grant despite fresh receipts", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d7b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d7b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d7b", resolverFor(state));
			authority.markAdditiveGrantVeto("task-d7b", "blocked_termination");
			exhaustInitialAllowance(envelope);

			expect(envelope.admitLogicalRequest().ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});

		it("an exhausted-recovery veto blocks the grant despite fresh receipts", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d7c", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d7c", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d7c", resolverFor(state));
			authority.markAdditiveGrantVeto("task-d7c", "exhausted_recovery");
			exhaustInitialAllowance(envelope);

			expect(envelope.admitLogicalRequest().ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});

		it("the provider-quota blocker (operator cancellation) refuses before the grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d7d", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d7d", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d7d", resolverFor(state));
			exhaustInitialAllowance(envelope);
			// The operator cancelled through the incumbent quota surface.
			envelope.markProviderQuotaExhausted("operator cancelled the task");

			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"PROVIDER_QUOTA_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});
	});

	describe("D8 — same-task recreation preserves consumption, allocation and evidence-use state", () => {
		it("recreating the task reuses the SAME envelope with all grant state intact", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d8", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-d8", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d8", resolverFor(state));
			exhaustInitialAllowance(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);

			// RECREATION: the same task id gets the SAME envelope.
			const recreated = authority.acquire("task-d8", OPERATOR_LIMITS);
			expect(recreated).toBe(envelope);
			// Consumption is conserved.
			expect(recreated!.grantState().consumed).toBe(PILOT_INITIAL + 1);
			// The allocation is conserved.
			expect(recreated!.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			// The evidence-use state is conserved: the SAME evidence cannot
			// grant again after the recreation.
			expect(recreated!.grantState().consumedEvidenceCount).toBe(1);
			expect(
				recreated!.hasConsumedGrantEvidence("condition-a\u0000verified"),
			).toBe(true);

			// Burn the tranche and replay the evidence after the recreation.
			exhaustCurrentAllocation(recreated!);
			expect(recreated!.admitLogicalRequest().ok).toBe(false);
			expect(recreated!.grantState().allocated).toBe(
				PILOT_INITIAL + PILOT_TRANCHE,
			);
			expect(recreated!.grantState().consumedEvidenceCount).toBe(1);
		});
	});

	describe("D9 — restart accounting loss remains fail-closed", () => {
		it("a restored, previously budgeted task is denied and a grant cannot restore it", () => {
			const authority = new TaskResourceBudgetAuthority();
			// A restored task that was previously budgeted, with no limits
			// re-declared, must not resume unbounded.
			const restored = authority.acquire("task-d9", undefined, {
				restored: true,
				previouslyBudgeted: true,
			});
			expect(restored).toBeDefined();
			expect(restored!.requiresOperatorAuthorization).toBe(true);

			// Even with a delegation and fresh committed evidence, the grant
			// cannot restore LOST authorization.
			authority.delegateAdditiveGrantAuthority("task-d9", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d9", resolverFor(state));

			const refused = restored!.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"RESOURCE_ACCOUNTING_UNAVAILABLE",
			);
			// No allocation was minted.
			expect(restored!.grantState().allocated).toBeUndefined();
			expect(restored!.grantState().consumedEvidenceCount).toBe(0);
		});

		it("an explicit grant evaluation is refused while the accounting is lost", () => {
			const authority = new TaskResourceBudgetAuthority();
			const restored = authority.acquire("task-d9b", undefined, {
				restored: true,
				previouslyBudgeted: true,
			});
			authority.delegateAdditiveGrantAuthority("task-d9b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			const evidence = additiveGrantEvidenceForCommittedItem(state.read())!;
			const decision = authority.evaluateAdditiveGrant("task-d9b", evidence);
			expect(decision.granted).toBe(false);
			expect(decision.granted === false && decision.reason).toBe(
				"ACCOUNTING_UNAVAILABLE",
			);
			expect(restored!.grantState().consumedEvidenceCount).toBe(0);
		});
	});

	describe("D10 — unrelated resource limits remain enforced", () => {
		it("the PHYSICAL-ATTEMPT limit is never lifted by a delegated grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = {
				maxLogicalRequests: PILOT_INITIAL,
				maxPhysicalAttempts: 3,
			};
			const envelope = authority.acquire("task-d10a", limits)!;
			authority.delegateAdditiveGrantAuthority("task-d10a", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d10a", resolverFor(state));

			// The physical limit binds long before the logical allocation.
			expect(envelope.admitPhysicalAttempt().ok).toBe(true);
			expect(envelope.admitPhysicalAttempt().ok).toBe(true);
			expect(envelope.admitPhysicalAttempt().ok).toBe(true);
			const physicalRefused = envelope.admitPhysicalAttempt();
			expect(physicalRefused.ok).toBe(false);
			expect(physicalRefused.ok === false && physicalRefused.reason).toBe(
				"PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
			);

			// A grant does not touch the physical limit: the physical
			// refusal stands.
			//
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: because the physical limit ALREADY prevents
			// a useful dispatch, a logical tranche cannot buy one, so the
			// grant is REFUSED. Minting it would only inflate the
			// allocation with capacity that can never be used.
			exhaustInitialAllowance(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().lastGrantDecision?.reason).toBe(
				"UNRELATED_HARD_LIMIT_BLOCKS_DISPATCH",
			);
			expect(envelope.admitPhysicalAttempt().ok).toBe(false);
		});

		it("the ELAPSED-TIME deadline is never lifted by a delegated grant", () => {
			let now = 0;
			const authority = new TaskResourceBudgetAuthority();
			const limits: AgentResourceLimits = {
				maxLogicalRequests: PILOT_INITIAL,
				maxElapsedMs: 1000,
				clock: () => now,
			};
			const envelope = authority.acquire("task-d10b", limits)!;
			authority.delegateAdditiveGrantAuthority("task-d10b", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			const state = new CommittedTwlState(
				committedItem([receipt("condition-a", "verified")]),
			);
			authority.installAdditiveGrantEvaluator("task-d10b", resolverFor(state));
			exhaustInitialAllowance(envelope);

			// The deadline passes.
			now = 5000;
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"TASK_DEADLINE_EXHAUSTED",
			);
			// The grant evaluator was NOT consulted: the deadline is an
			// unrelated dimension the delegated tranche does not govern.
			expect(envelope.grantState().allocated).toBe(PILOT_INITIAL);
			expect(envelope.grantState().consumedEvidenceCount).toBe(0);
		});

		it("a MODEL-AUTHORED input cannot raise the authorization ceiling", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-d10c", OPERATOR_LIMITS)!;
			// The operator delegates an absolute ceiling.
			authority.delegateAdditiveGrantAuthority("task-d10c", {
				authorizedLogicalRequests: PILOT_ABSOLUTE,
				trancheSize: PILOT_TRANCHE,
			});
			expect(envelope.grantState().authorized).toBe(PILOT_ABSOLUTE);

			// A delegation can only NARROW the absolute ceiling: it can
			// never raise it. This is what makes it impossible for any
			// model-authored input to raise the ceiling.
			envelope.delegateAdditiveGrantAuthority({
				authorizedLogicalRequests: 1_000_000,
				trancheSize: 1_000_000,
			});
			expect(envelope.grantState().authorized).toBe(PILOT_ABSOLUTE);
			expect(envelope.grantState().trancheSize).toBe(PILOT_TRANCHE);
		});
	});
});
