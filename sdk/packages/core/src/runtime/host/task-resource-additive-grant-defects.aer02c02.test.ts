/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * THE AUTHORITY-INTEGRITY DEFECT REPRODUCTION.
 *
 * Each test here reproduces ONE defect of the delegated additive-grant
 * authority against the PRODUCTION implementations (the real
 * `TaskResourceBudgetAuthority`, the real `AdditiveGrantAuthority` and the
 * real `ResourceAdmissionEnvelope` admission seam). No fixture-owned
 * authority substitutes for a production one: the only substituted thing is
 * the COMMITTED LEDGER PROJECTION the host's reader consumes, which is the
 * host-owned boundary itself.
 *
 * THE DEFECTS
 * -----------
 *
 *   D1  SHARED CROSS-TASK VETO STATE. The authority holds ONE `vetoReader`
 *       for ALL tasks, so a veto that belongs to task B decides task A's
 *       grant. Two tasks sharing one budget owner must be independent.
 *
 *   D5  THE GRANT BOUNDARY IS THE RECEIPT'S REVISION, NOT THE COMMITTED
 *       DECISION-TIME LEDGER WATERMARK. The boundary must be the ledger's
 *       committed revision at the decision, so that evidence committed
 *       BEFORE the decision cannot justify another grant.
 *
 *   D7  A GRANT IS REFUSED WHEN AN UNRELATED HARD LIMIT ALREADY PREVENTS
 *       USEFUL DISPATCH (the physical-attempt limit, the elapsed deadline).
 *
 *   D8  INCUMBENT NON-DELEGATED OPERATOR LIMIT CHANGES ARE LOST. A later
 *       operator `authorizeOperatorLimits` must survive the delegation.
 *
 *   D9  LEGITIMATE RED/GREEN PROGRESS IS LOST. A historical negative
 *       receipt must not permanently disqualify a later positive repair.
 */

import type { AgentResourceLimits } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { TaskResourceBudgetAuthority } from "./task-resource-budget-authority";

// ---------------------------------------------------------------------------
// THE SMALL TEST LIMITS.
// ---------------------------------------------------------------------------

const TEST_INITIAL = 4;
const TEST_TRANCHE = 2;
const TEST_ABSOLUTE = 16;

const OPERATOR_LIMITS: AgentResourceLimits = {
	maxLogicalRequests: TEST_INITIAL,
};

// ---------------------------------------------------------------------------
// THE COMMITTED LEDGER PROJECTION (the host-owned boundary).
// ---------------------------------------------------------------------------

interface CommittedLedger {
	readonly revision: number;
	readonly activeItemId: string | null;
	readonly items: readonly {
		readonly itemId: string;
		readonly state: string;
		readonly blockers: readonly string[];
		readonly receipts: readonly {
			readonly receiptId: string;
			readonly conditionId: string;
			readonly verdict: string;
			readonly revision: number;
		}[];
		readonly verificationCondition?: string | null;
		readonly renewalCount?: number;
		readonly expiryCount?: number;
		readonly declaredProgress?: boolean;
		readonly observationCovered?: boolean;
	}[];
	readonly allocationHistoryComplete?: boolean;
}

function receiptAt(
	conditionId: string,
	verdict: string,
	revision: number,
): CommittedLedger["items"][number]["receipts"][number] {
	return {
		receiptId: `receipt:${conditionId}:${verdict}:${revision}`,
		conditionId,
		verdict,
		revision,
	};
}

/** A committed ledger whose owner produced a fresh positive receipt. */
function productiveLedger(
	revision = 3,
	committedRevision = 7,
): CommittedLedger {
	return {
		revision: committedRevision,
		activeItemId: "item-root",
		items: [
			{
				itemId: "item-root",
				state: "in_progress",
				blockers: [],
				receipts: [receiptAt("condition-a", "verified", revision)],
				verificationCondition: "condition-a",
				renewalCount: 1,
				expiryCount: 1,
				declaredProgress: true,
				observationCovered: true,
			},
		],
		allocationHistoryComplete: true,
	};
}

function exhaust(envelope: {
	grantState(): { consumed: number; allocated: number | undefined };
	admitLogicalRequest(): { ok: boolean; reason?: string };
}): void {
	const allocated = envelope.grantState().allocated;
	if (allocated === undefined) throw new Error("no allocation");
	while (envelope.grantState().consumed < allocated) {
		const decision = envelope.admitLogicalRequest();
		if (!decision.ok) {
			throw new Error(`unexpected refusal: ${decision.reason}`);
		}
	}
}

/**
 * The HOST-OWNED committed-evidence reader for a ledger.
 *
 * It is the SAME committed projection the production host reader consumes:
 * the committed owner, the committed receipts, the committed declaration and
 * the COMMITTED LEDGER REVISION (the decision-time watermark).
 */
function committedReaderFor(ledger: CommittedLedger) {
	return () => {
		const activeItemId = ledger.activeItemId;
		if (activeItemId === null) return undefined;
		const item = ledger.items.find(
			(candidate) => candidate.itemId === activeItemId,
		);
		if (!item) return undefined;
		return {
			itemId: item.itemId,
			state: item.state,
			blockers: [...item.blockers],
			receipts: [...item.receipts],
			verificationCondition: item.verificationCondition ?? null,
			allocationHistoryComplete: true,
			observationCovered: true,
			declaredProgress: item.declaredProgress ?? false,
			committedRevision: ledger.revision,
			renewalCount: item.renewalCount ?? 0,
			expiryCount: item.expiryCount ?? 0,
			recoveryAllowanceExhausted: false,
		};
	};
}

describe("AER-02 CORRECTION-02 — the authority-integrity defects", () => {
	describe("D1 — the veto state must be bound to the INDIVIDUAL task", () => {
		it("a foreign task's veto must not decide this task's grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelopeA = authority.acquire("task-a", OPERATOR_LIMITS)!;
			const envelopeB = authority.acquire("task-b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-a", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.delegateAdditiveGrantAuthority("task-b", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// A reader that reports a veto. It must be installed for ONE
			// task only.
			const vetoReader = () => ["operator_cancellation"] as const;
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-b",
				committedReaderFor(productiveLedger()),
				vetoReader,
			);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-a",
				committedReaderFor(productiveLedger()),
				undefined,
			);
			exhaust(envelopeA);
			exhaust(envelopeB);
			// Task A has NO veto of its own: its grant must stand.
			const admittedA = envelopeA.admitLogicalRequest();
			expect(admittedA.ok).toBe(true);
			expect(envelopeA.grantState().allocated).toBe(
				TEST_INITIAL + TEST_TRANCHE,
			);
			// Task B carries the veto: its grant must be refused.
			const admittedB = envelopeB.admitLogicalRequest();
			expect(admittedB.ok).toBe(false);
			expect(envelopeB.grantState().allocated).toBe(TEST_INITIAL);
		});
	});

	describe("D10 — an UNKNOWN veto authority must refuse the grant", () => {
		it("refuses with AUTHORITY_UNAVAILABLE instead of silently permitting it", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-u", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-u", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The host could NOT establish the veto authority. The reader
			// reports that as `undefined` — a THIRD fact, distinct from
			// "a veto is in force" and "no veto is in force".
			const unavailableVetoReader = () => undefined;
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-u",
				committedReaderFor(productiveLedger()),
				unavailableVetoReader,
			);
			exhaust(envelope);
			// The grant is REFUSED: it is not silently permitted on an
			// authority the host could not read.
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
			// The refusal names the UNAVAILABLE authority and nothing else:
			// it does NOT falsely attribute a cancellation the host never
			// observed.
			expect(envelope.grantState().lastGrantDecision?.reason).toBe(
				"AUTHORITY_UNAVAILABLE",
			);
			expect(envelope.grantState().lastGrantDecision?.reason).not.toBe(
				"AUTHORITATIVE_VETO",
			);
		});

		it("an established authority with no veto still permits the grant", () => {
			// The CONTROL: the same fixture with an ESTABLISHED authority
			// that reports no veto must still grant, so the refusal above
			// is caused by the unknown authority and nothing else.
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-c", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-c", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const establishedVetoReader = () => [] as const;
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-c",
				committedReaderFor(productiveLedger()),
				establishedVetoReader,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE);
		});
	});

	describe("D5 — the grant boundary must be the committed DECISION-TIME watermark", () => {
		it("evidence committed at or before the decision cannot mint another grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-w", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-w", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The ledger's COMMITTED REVISION at the decision is 7, while
			// the selected receipt was committed at revision 3. The
			// watermark is the decision-time revision, so everything
			// committed at or before 7 can never justify another grant.
			const ledger = productiveLedger(3);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-w",
				committedReaderFor(ledger),
				undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			// The grant moved the boundary to the ledger's COMMITTED
			// revision, NOT to the selected receipt's revision.
			expect(authority.additiveGrantAuthority.grantBoundaryFor("task-w")).toBe(
				7,
			);
			// The SAME evidence must not mint a second grant.
			exhaust(envelope);
			const second = envelope.admitLogicalRequest();
			expect(second.ok).toBe(false);
		});
	});

	describe("D7 — an unrelated hard limit must prevent the grant", () => {
		it("a grant is refused when the physical-attempt limit already blocks dispatch", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p", {
				maxLogicalRequests: TEST_INITIAL,
				maxPhysicalAttempts: 1,
			})!;
			authority.delegateAdditiveGrantAuthority("task-p", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p",
				() => ({
					itemId: "item-root",
					state: "in_progress",
					blockers: [],
					receipts: [receiptAt("condition-a", "verified", 3)],
					verificationCondition: "condition-a",
					allocationHistoryComplete: true,
					observationCovered: true,
					declaredProgress: true,
					renewalCount: 1,
					expiryCount: 1,
					recoveryAllowanceExhausted: false,
				}),
				undefined,
			);
			// Consume the physical-attempt budget, then exhaust the logical
			// allocation: the physical limit is now the binding constraint,
			// so a logical tranche cannot buy a useful dispatch.
			expect(envelope.admitPhysicalAttempt().ok).toBe(true);
			exhaust(envelope);
			const decision = envelope.admitLogicalRequest();
			expect(decision.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});
	});

	describe("D6 — the revocation must be authoritative", () => {
		it("a revoked task cannot be automatically re-delegated", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-v", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-v", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-v",
				committedReaderFor(productiveLedger()),
				undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			const afterFirst = envelope.grantState().allocated;
			const consumed = envelope.grantState().consumed;

			// The OPERATOR revokes the delegated authority.
			authority.revokeAdditiveGrantAuthority("task-v");
			// The CONSUMPTION is preserved: a revoked task cannot re-spend
			// what it already used.
			expect(envelope.grantState().consumed).toBe(consumed);
			// The delegated tranche is gone.
			expect(envelope.grantState().trancheSize).toBeUndefined();

			// The host's AUTOMATIC re-delegation must NOT restore it.
			authority.delegateAdditiveGrantAuthority("task-v", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			expect(authority.additiveGrantAuthority.isRevoked("task-v")).toBe(true);
			expect(envelope.grantState().trancheSize).toBeUndefined();

			// No further delegated grant may be minted.
			exhaust(envelope);
			const second = envelope.admitLogicalRequest();
			expect(second.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(afterFirst);
		});
	});

	describe("D8 — incumbent operator limit changes must be conserved", () => {
		it("a later operator limit change survives the delegation", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-l", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-l", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The OPERATOR raises the allocation afterwards.
			envelope.authorizeOperatorLimits({
				maxLogicalRequests: TEST_INITIAL + 4,
			});
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL + 4);
		});
	});

	describe("D9 — legitimate RED/GREEN progress must be conserved", () => {
		it("a historical negative receipt does not permanently disqualify a repair", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-r", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-r", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-r",
				() => ({
					itemId: "item-root",
					state: "in_progress",
					blockers: [],
					receipts: [
						receiptAt("condition-a", "unverified", 2),
						receiptAt("condition-a", "verified", 5),
					],
					verificationCondition: "condition-a",
					allocationHistoryComplete: true,
					observationCovered: true,
					declaredProgress: true,
					renewalCount: 2,
					expiryCount: 1,
					recoveryAllowanceExhausted: false,
				}),
				undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
		});
	});

	describe("D12 — the three focused NEGATIVE cases", () => {
		it("UNKNOWN authority refuses with AUTHORITY_UNAVAILABLE", () => {
			// CASE 1 — UNKNOWN AUTHORITY.
			//
			// The host could NOT establish the veto authority. The grant
			// must be refused with its own reason, and it must NOT be
			// silently permitted and must NOT falsely attribute a
			// cancellation.
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-n1", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-n1", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-n1",
				committedReaderFor(productiveLedger()),
				() => undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
			expect(envelope.grantState().lastGrantDecision?.reason).toBe(
				"AUTHORITY_UNAVAILABLE",
			);
		});

		it("an UNCHANGED failed verification cannot mint a second grant", () => {
			// CASE 2 — UNCHANGED FAILED VERIFICATION.
			//
			// The task's condition was observed as FAILING and nothing
			// changed: the same failure was re-observed against the same
			// artifact, producing the SAME receipt identity. The failure
			// is real, committed work, but re-observing it is not NEW
			// evidence, so it must not authorize additional resources.
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-n2", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-n2", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The committed state carries the SAME failing observation.
			const failing = {
				itemId: "item-root",
				state: "in_progress",
				blockers: [],
				receipts: [receiptAt("condition-a", "unverified", 2)],
				verificationCondition: "condition-a",
				allocationHistoryComplete: true,
				observationCovered: true,
				declaredProgress: true,
				renewalCount: 1,
				expiryCount: 1,
				recoveryAllowanceExhausted: false,
				committedRevision: 7,
			};
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-n2",
				() => failing,
				undefined,
			);
			exhaust(envelope);
			// The unverified receipt cannot authorize on its own.
			expect(envelope.admitLogicalRequest().ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);

			// The SAME failing observation is presented AGAIN, unchanged:
			// the identical identity at the identical revision. It must
			// still not mint a grant, and the allocation must not move.
			exhaust(envelope);
			const second = envelope.admitLogicalRequest();
			expect(second.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});

		it("an EXHAUSTED recovery episode refuses the grant", () => {
			// CASE 3 — EXHAUSTED RECOVERY.
			//
			// The task's recovery episode is spent: it is STUCK. An
			// exhausted recovery episode is a reason to STOP, never a
			// reason to give the task more resources.
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-n3", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-n3", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The committed item reports the spent recovery allowance.
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-n3",
				() => ({
					itemId: "item-root",
					state: "in_progress",
					blockers: [],
					receipts: [receiptAt("condition-a", "verified", 2)],
					verificationCondition: "condition-a",
					allocationHistoryComplete: true,
					observationCovered: true,
					declaredProgress: true,
					renewalCount: 3,
					expiryCount: 3,
					recoveryAllowanceExhausted: true,
					committedRevision: 7,
				}),
				undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});
	});

	describe("D11 — an ordinary UNVERIFIED receipt must not independently authorize a grant", () => {
		it("refuses a grant justified only by an unverified receipt", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-n", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-n", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The ONLY committed observation is an `unverified` receipt: a
			// real, committed observation that records the condition was
			// NOT established. It must not independently authorize more
			// resources.
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-n",
				() => ({
					itemId: "item-root",
					state: "in_progress",
					blockers: [],
					receipts: [receiptAt("condition-a", "unverified", 2)],
					verificationCondition: "condition-a",
					allocationHistoryComplete: true,
					observationCovered: true,
					declaredProgress: true,
					renewalCount: 1,
					expiryCount: 1,
					recoveryAllowanceExhausted: false,
					committedRevision: 7,
				}),
				undefined,
			);
			exhaust(envelope);
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});

		it("still grants when independently VERIFIED progress accompanies it", () => {
			// The CONTROL: an unverified receipt ACCOMPANIED by an
			// independently verified observation must still grant, so the
			// refusal above is caused by the missing verified progress and
			// nothing else.
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-v", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-v", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-v",
				() => ({
					itemId: "item-root",
					state: "in_progress",
					blockers: [],
					receipts: [
						receiptAt("condition-a", "unverified", 2),
						receiptAt("condition-b", "verified", 4),
					],
					verificationCondition: "condition-a",
					allocationHistoryComplete: true,
					observationCovered: true,
					declaredProgress: true,
					renewalCount: 1,
					expiryCount: 1,
					recoveryAllowanceExhausted: false,
					committedRevision: 7,
				}),
				undefined,
			);
			exhaust(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE);
		});
	});
});
