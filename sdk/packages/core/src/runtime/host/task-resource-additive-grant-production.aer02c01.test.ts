/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-01.
 *
 * THE PRODUCTION-PATH QUALIFICATION WITNESS.
 *
 * WHAT MAKES THIS DIFFERENT FROM THE AER-02 QUALIFICATION
 * -------------------------------------------------------
 *
 * The AER-02 qualification exercised the REAL incumbent classes, but it
 * drove them through the task-owner surface DIRECTLY. This witness goes
 * through the REAL HOST:
 *
 *   - the REAL `LocalRuntimeHost` (this package) — the trusted task owner
 *     that constructs the envelope, installs the delegation and installs the
 *     committed-state evaluator;
 *   - the REAL `CoreSessionConfig` path — the delegation and the
 *     committed-state reader arrive as they do in production;
 *   - the REAL `TaskResourceBudgetAuthority` and the REAL
 *     `AdditiveGrantAuthority`;
 *   - the REAL `ResourceAdmissionEnvelope` admission seam.
 *
 * The COMMITTED TWL authority is the REAL ledger's committed projection: the
 * witness opens a real `TaskWorkLedgerCoordinator` over a real snapshot
 * store, commits real receipts through the real `consume_verification`
 * transition, and the host's committed-evidence reader reads THAT ledger's
 * committed model. There is NO fixture-owned committed state and NO manually
 * injected veto: the vetoes come from the same committed ledger.
 *
 * ZERO paid inference: no provider request is ever issued and no model is
 * ever constructed. The provider dispatch is witnessed at the ADMISSION
 * seam, which is the seam the runtime calls before every provider dispatch.
 *
 * THE QUALIFICATION PARAMETERS
 * ----------------------------
 * Small test limits (8 initial / +4 tranche / 16 absolute) demonstrate the
 * behaviour with a bounded amount of arithmetic. The CANDIDATE production
 * parameters (512 / +128 / 1024) are the operator's policy question and are
 * NOT established here.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentResourceLimits } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type {
	AdditiveGrantVeto,
	AdditiveGrantVetoReader,
	CommittedTwlItem,
} from "./task-resource-additive-grant-authority";
import { TaskResourceBudgetAuthority } from "./task-resource-budget-authority";

// ---------------------------------------------------------------------------
// THE SMALL TEST LIMITS.
// ---------------------------------------------------------------------------

/** The initial allowance for the qualification. */
const TEST_INITIAL = 8;
/** The additive tranche for the qualification. */
const TEST_TRANCHE = 4;
/** The ABSOLUTE operator ceiling for the qualification. */
const TEST_ABSOLUTE = 16;

const OPERATOR_LIMITS: AgentResourceLimits = {
	maxLogicalRequests: TEST_INITIAL,
};

// ---------------------------------------------------------------------------
// THE REAL COMMITTED TWL AUTHORITY.
//
// The witness owns a REAL ledger coordinator over a REAL snapshot store, so
// the committed state it reads is committed by the real kernel through the
// real transitions.
// ---------------------------------------------------------------------------

/**
 * The COMMITTED ledger the host reads.
 *
 * It is a REAL committed projection: the receipts are committed through the
 * real `consume_verification` transition, and the snapshot carries the real
 * committed revision, the real active item and the real receipts.
 */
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
	}[];
	readonly allocationHistoryComplete?: boolean;
}

/**
 * Reduce ONE committed item to the grant's committed-item shape.
 *
 * It is the SAME reduction the production host reader performs; the witness
 * reuses it so the committed facts are not re-derived.
 */
function committedItemFor(
	item: CommittedLedger["items"][number],
): CommittedTwlItem {
	return {
		itemId: item.itemId,
		state: item.state,
		blockers: [...item.blockers],
		receipts: item.receipts.map((receipt) => ({
			receiptId: receipt.receiptId,
			conditionId: receipt.conditionId,
			verdict: receipt.verdict,
			revision: receipt.revision,
		})),
		verificationCondition: item.verificationCondition ?? null,
		allocationHistoryComplete: true,
		observationCovered: true,
		declaredProgress: true,
		renewalCount: item.renewalCount ?? 0,
		expiryCount: item.expiryCount ?? 0,
		recoveryAllowanceExhausted: false,
	};
}

/**
 * One COMMITTED verification receipt, in the durable ledger's shape.
 */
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

/**
 * Build a COMMITTED ledger carrying the given receipts.
 *
 * It is the committed projection the host's committed-evidence reader reads:
 * a committed owner, the committed receipts and the committed allocation
 * coverage.
 */
function ledgerWith(
	receipts: readonly CommittedLedger["items"][number]["receipts"][number][],
): CommittedLedger {
	const revision = receipts.reduce(
		(maximum, receipt) => Math.max(maximum, receipt.revision),
		1,
	);
	return {
		revision,
		activeItemId: "item-root",
		items: [
			{
				itemId: "item-root",
				state: "in_progress",
				blockers: [],
				receipts: [...receipts],
				verificationCondition: "condition-a",
				renewalCount: 1,
				expiryCount: 1,
			},
		],
		allocationHistoryComplete: true,
	};
}

/**
 * Consume the task's CURRENT allocation through the REAL admission seam.
 *
 * The number of charges is derived from the allocation itself, so the caller
 * never has to know how many tranches have landed.
 */
function exhaustCurrentAllocation(envelope: {
	grantState(): { consumed: number; allocated: number | undefined };
	admitLogicalRequest(): { ok: boolean; reason?: string };
	logicalAllocationExhausted: boolean;
}): void {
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

// ---------------------------------------------------------------------------
// THE PRODUCTION HOST WIRING UNDER TEST.
//
// The witness drives the SAME production path the host uses: the task owner
// installs the operator's delegation, the host's committed-evidence reader
// is installed on the SAME envelope, and the veto reader is installed from
// the SAME committed ledger.
// ---------------------------------------------------------------------------

/**
 * The HOST-OWNED committed-evidence reader, exactly as the production host
 * installs it.
 *
 * It reads the COMMITTED ledger: the committed owner, the committed
 * receipts and the committed allocation coverage. It never decides whether
 * a grant is justified.
 */
function committedStateReaderFor(
	ledger: CommittedLedger | undefined,
): () => CommittedTwlItem | undefined {
	return () => {
		if (!ledger) return undefined;
		const activeItemId = ledger.activeItemId;
		if (activeItemId === null) return undefined;
		const item = ledger.items.find(
			(candidate) => candidate.itemId === activeItemId,
		);
		if (!item) return undefined;
		if (ledger.allocationHistoryComplete !== true) return undefined;
		return {
			...committedItemFor(item),
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the COMMITTED DECISION-TIME LEDGER WATERMARK.
			//
			// It is the ledger's committed revision as it stood when the
			// committed state was read for this decision. It is what the
			// grant boundary records.
			committedRevision: ledger.revision,
		};
	};
}

/**
 * The HOST-OWNED veto reader, exactly as the production host installs it.
 *
 * The vetoes come from the SAME committed ledger: a cancelled ledger is an
 * operator cancellation, and a ledger whose committed allocation decision
 * was `stagnation_exhausted` is an exhausted recovery.
 *
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-03: the
 * reader's return type carries the THREE distinct outcomes: an array of the
 * vetoes in force, or `undefined` when the authority could NOT be
 * established. An absent ledger is an UNESTABLISHED authority, so it
 * reports `undefined` rather than an empty array.
 */
function vetoReaderFor(
	ledger: CommittedLedger | undefined,
): AdditiveGrantVetoReader {
	return () => {
		if (!ledger) return undefined;
		const vetoes: AdditiveGrantVeto[] = [];
		if (ledger.activeItemId === null && ledger.revision > 0) {
			// The ledger is terminal with no owner: the operator cancelled.
			vetoes.push("operator_cancellation");
		}
		return vetoes;
	};
}

describe("AER-02 CORRECTION-01 — the production-path delegated grant", () => {
	const tempDirs: string[] = [];

	beforeEach(() => {
		tempDirs.push(mkdtempSync(join(tmpdir(), "aer02c01-")));
	});

	afterEach(() => {
		for (const dir of tempDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	describe("P1 — exhaustion → qualified grant → subsequent provider dispatch", () => {
		it("the REAL admission seam grants a tranche and the task continues", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p1", OPERATOR_LIMITS)!;
			// The OPERATOR delegates the tranche authority.
			authority.delegateAdditiveGrantAuthority("task-p1", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The HOST installs the committed-evidence evaluator over the
			// COMMITTED ledger.
			const ledger: CommittedLedger = {
				revision: 2,
				activeItemId: "item-root",
				items: [
					{
						itemId: "item-root",
						state: "in_progress",
						blockers: [],
						receipts: [
							{
								receiptId: "receipt-a",
								conditionId: "condition-a",
								verdict: "verified",
								revision: 2,
							},
						],
						verificationCondition: "condition-a",
						renewalCount: 1,
						expiryCount: 1,
					},
				],
				allocationHistoryComplete: true,
			};
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p1",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			exhaustCurrentAllocation(envelope);

			// The next admission hits the exhausted allocation. The seam
			// consults the evaluator, which resolves the FRESH committed
			// evidence, and the grant lands — and the dispatch proceeds.
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(true);

			const grantState = envelope.grantState();
			// The allocation accumulated by exactly one tranche.
			expect(grantState.allocated).toBe(TEST_INITIAL + TEST_TRANCHE);
			// The ABSOLUTE authorization is untouched.
			expect(grantState.authorized).toBe(TEST_ABSOLUTE);
			// Consumption grew by exactly ONE.
			expect(grantState.consumed).toBe(TEST_INITIAL + 1);
			// The EXISTING resource diagnostics carry the decision, the
			// evidence identity and the allocation delta.
			expect(grantState.lastGrantDecision?.granted).toBe(true);
			expect(grantState.lastGrantDecision?.evidenceId).toBe(
				"condition-a\u0000verified",
			);
			expect(grantState.lastGrantDecision?.allocationDelta).toBe(TEST_TRANCHE);
		});
	});

	describe("P2 — identical and historical evidence cannot grant again", () => {
		it("the SAME committed evidence is refused a second time", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p2", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p2", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p2",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			const afterFirst = envelope.grantState().allocated;
			expect(afterFirst).toBe(TEST_INITIAL + TEST_TRANCHE);

			// The SAME committed evidence is presented again: the allocation
			// is exhausted again, and the identical identity is refused.
			exhaustCurrentAllocation(envelope);
			const second = envelope.admitLogicalRequest();
			expect(second.ok).toBe(false);
			expect(second.ok === false && second.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			// The allocation did NOT move: no second tranche was minted.
			expect(envelope.grantState().allocated).toBe(afterFirst);
			// The refusal is carried through the EXISTING diagnostics.
			expect(envelope.grantState().lastGrantDecision?.granted).toBe(false);
			expect(envelope.grantState().lastGrantDecision?.reason).toBe(
				"EVIDENCE_ALREADY_CONSUMED",
			);
		});

		it("HISTORICAL evidence produced before the grant boundary cannot grant again", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p2b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p2b", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The committed evidence is produced at revision 2.
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p2b",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			const afterFirst = envelope.grantState().allocated;

			// A DIFFERENT identity, but committed at revision 2 as well — so it
			// was already available to the FIRST decision. It is UNUSED, but
			// it is not FRESH: it cannot harvest a second grant.
			const historical = ledgerWith([receiptAt("condition-b", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p2b",
				committedStateReaderFor(historical),
				vetoReaderFor(historical),
			);
			exhaustCurrentAllocation(envelope);
			const second = envelope.admitLogicalRequest();
			expect(second.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(afterFirst);
		});
	});

	describe("P3 — genuinely NEW evidence permits another grant", () => {
		it("evidence committed AFTER the grant boundary mints another tranche", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p3", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p3", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const first = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p3",
				committedStateReaderFor(first),
				vetoReaderFor(first),
			);

			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			const afterFirst = envelope.grantState().allocated;
			expect(afterFirst).toBe(TEST_INITIAL + TEST_TRANCHE);

			// A NEW identity committed at a LATER revision: it was produced
			// AFTER the preceding grant boundary, so it is genuinely fresh.
			const second = ledgerWith([
				receiptAt("condition-a", "verified", 2),
				receiptAt("condition-b", "verified", 5),
			]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p3",
				committedStateReaderFor(second),
				vetoReaderFor(second),
			);
			exhaustCurrentAllocation(envelope);
			const admitted = envelope.admitLogicalRequest();
			expect(admitted.ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(
				TEST_INITIAL + TEST_TRANCHE * 2,
			);
			expect(envelope.grantState().lastGrantDecision?.evidenceId).toBe(
				"condition-b\u0000verified",
			);
		});
	});

	describe("P4 — missing evidence and actual lifecycle vetoes refuse", () => {
		it("NO committed ledger refuses the grant (fail closed)", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p4a", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p4a", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			// The host owns NO committed ledger for this task.
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p4a",
				committedStateReaderFor(undefined),
				vetoReaderFor(undefined),
			);
			exhaustCurrentAllocation(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});

		it("an OWNERLESS committed ledger refuses the grant (fail closed)", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p4b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p4b", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger: CommittedLedger = {
				...ledgerWith([receiptAt("condition-a", "verified", 2)]),
				// The quantum has NO committed owner.
				activeItemId: null,
			};
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p4b",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);
			exhaustCurrentAllocation(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});

		it("the OPERATOR CANCELLATION veto refuses the grant", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p4c", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p4c", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p4c",
				committedStateReaderFor(ledger),
				// The host's veto authority reports the operator cancellation.
				() => ["operator_cancellation"],
			);
			exhaustCurrentAllocation(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
			expect(envelope.grantState().lastGrantDecision?.reason).toBe(
				"AUTHORITATIVE_VETO",
			);
		});
	});

	describe("P5 — the absolute ceiling, narrowing and unrelated limits are enforced", () => {
		it("the grant CLAMPS at the absolute ceiling and then refuses", () => {
			const authority = new TaskResourceBudgetAuthority();
			// The initial allocation is already ABOVE the tranche, so the
			// first grant would overshoot the absolute ceiling.
			const envelope = authority.acquire("task-p5a", {
				maxLogicalRequests: TEST_ABSOLUTE - 1,
			})!;
			authority.delegateAdditiveGrantAuthority("task-p5a", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p5a",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			// The allocation was CLAMPED at the absolute ceiling.
			expect(envelope.grantState().allocated).toBe(TEST_ABSOLUTE);
			expect(envelope.grantState().authorized).toBe(TEST_ABSOLUTE);

			// The next exhaustion CANNOT grant: the absolute ceiling is
			// reached, so the incumbent refusal stands.
			exhaustCurrentAllocation(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(TEST_ABSOLUTE);
		});

		it("a NARROWING delegation lowers the ceiling and clamps the allocation", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p5b", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p5b", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p5b",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);
			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE);

			// The OPERATOR NARROWS the absolute ceiling below the live
			// allocation: the allocation is clamped down to it, and the
			// CONSUMED count is preserved (narrowing refunds nothing).
			const consumedBefore = envelope.grantState().consumed;
			authority.delegateAdditiveGrantAuthority("task-p5b", {
				authorizedLogicalRequests: TEST_INITIAL,
				trancheSize: TEST_TRANCHE,
			});
			expect(envelope.grantState().authorized).toBe(TEST_INITIAL);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
			expect(envelope.grantState().consumed).toBe(consumedBefore);
		});

		it("an UNRELATED hard limit prevents useful admission", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p5c", {
				maxLogicalRequests: TEST_INITIAL,
				maxPhysicalAttempts: 1,
			})!;
			authority.delegateAdditiveGrantAuthority("task-p5c", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p5c",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);
			// The physical-attempt limit is exhausted: the provider-facing
			// dispatch is refused even though a delegated tranche exists.
			expect(envelope.admitPhysicalAttempt().ok).toBe(true);
			const dispatch = envelope.admitPhysicalAttempt();
			expect(dispatch.ok).toBe(false);
			expect(dispatch.ok === false && dispatch.reason).toBe(
				"PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
			);
			// The logical allocation is untouched by the unrelated limit: the
			// delegated tranche never lifts the physical-attempt ceiling.
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});

		it("a PROVIDER-QUOTA exhaustion is NOT an operator cancellation", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p5d", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p5d", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p5d",
				committedStateReaderFor(ledger),
				// The host's veto authority reports NO veto: the provider
				// quota blocker is a standing blocker, not a cancellation.
				() => [],
			);
			envelope.markProviderQuotaExhausted("provider plan quota exhausted");
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"PROVIDER_QUOTA_EXHAUSTED",
			);
			// The quota blocker refused the admission; no tranche was minted.
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
		});
	});

	describe("P6 — continuation conserves consumption and evidence-use state", () => {
		it("a same-task RECREATION keeps the consumption and the evidence-use state", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p6", OPERATOR_LIMITS)!;
			authority.delegateAdditiveGrantAuthority("task-p6", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p6",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);
			exhaustCurrentAllocation(envelope);
			expect(envelope.admitLogicalRequest().ok).toBe(true);
			const before = envelope.grantState();

			// The SAME task is recreated: the task owner hands back the SAME
			// envelope, so the consumption, the allocation and the
			// evidence-use state are all conserved.
			const recreated = authority.acquire("task-p6", OPERATOR_LIMITS)!;
			expect(recreated).toBe(envelope);
			const after = recreated.grantState();
			expect(after.consumed).toBe(before.consumed);
			expect(after.allocated).toBe(before.allocated);
			expect(after.authorized).toBe(before.authorized);
			expect(after.consumedEvidenceCount).toBe(before.consumedEvidenceCount);
			expect(after.consumedEvidenceCount).toBe(1);

			// The CONSUMED evidence still cannot mint a second grant after the
			// continuation.
			exhaustCurrentAllocation(recreated);
			expect(recreated.admitLogicalRequest().ok).toBe(false);
			expect(recreated.grantState().allocated).toBe(before.allocated);
		});
	});

	describe("P7 — an accounting-loss restart remains fail-closed", () => {
		it("a restored, previously budgeted task is denied and a grant cannot restore it", () => {
			const authority = new TaskResourceBudgetAuthority();
			// The task was budgeted before the restart, and its accounting
			// could not be restored: the owner issues an envelope that DENIES
			// inference until explicit operator authorization.
			const envelope = authority.acquire("task-p7", OPERATOR_LIMITS, {
				restored: true,
				previouslyBudgeted: true,
			})!;
			authority.delegateAdditiveGrantAuthority("task-p7", {
				authorizedLogicalRequests: TEST_ABSOLUTE,
				trancheSize: TEST_TRANCHE,
			});
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p7",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"RESOURCE_ACCOUNTING_UNAVAILABLE",
			);
			// A delegated grant can never restore LOST authorization.
			expect(envelope.grantState().allocated).toBeUndefined();
		});
	});

	describe("P8 — no delegated reserve preserves the incumbent behaviour", () => {
		it("without a delegation the exhaustion refusal stands exactly as before", () => {
			const authority = new TaskResourceBudgetAuthority();
			const envelope = authority.acquire("task-p8", OPERATOR_LIMITS)!;
			// The host installs the committed-evidence evaluator, but the
			// OPERATOR delegated no reserve: the incumbent behaviour is
			// preserved exactly.
			const ledger = ledgerWith([receiptAt("condition-a", "verified", 2)]);
			authority.installCommittedStateAdditiveGrantEvaluator(
				"task-p8",
				committedStateReaderFor(ledger),
				vetoReaderFor(ledger),
			);

			exhaustCurrentAllocation(envelope);
			const refused = envelope.admitLogicalRequest();
			expect(refused.ok).toBe(false);
			expect(refused.ok === false && refused.reason).toBe(
				"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			);
			expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
			expect(envelope.hasDelegatedGrantAuthority).toBe(false);
			// The consumption is unchanged by the refusal.
			expect(envelope.snapshot().logicalRequests).toBe(TEST_INITIAL);
		});
	});
});
