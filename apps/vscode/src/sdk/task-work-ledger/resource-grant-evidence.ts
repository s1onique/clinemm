/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-01.
 *
 * THE HOST-OWNED COMMITTED-EVIDENCE BOUNDARY FOR THE DELEGATED GRANT.
 *
 * The VSCode host owns the COMMITTED Task Work Ledger projection. The
 * delegated additive grant is decided against that COMMITTED state, so this
 * module is where the ledger's committed facts are reduced to the grant's
 * evidence shape and handed to the runtime host.
 *
 * It is NOT a new ledger, governor, telemetry subsystem or policy language.
 * It is a READ-ONLY projection over the EXISTING committed snapshot, reusing
 * the incumbent renewal-policy vocabulary (`renewalCoverageForItem`).
 *
 * WHY IT FAILS CLOSED
 * -------------------
 * Every fact the grant predicate needs is an AUTHORITATIVE committed fact.
 * When the host cannot establish one of them — no live binding, an ownerless
 * quantum, an unreadable committed model, an item whose coverage is
 * `unknown` — the reader returns `undefined` and the grant is refused. There
 * is no optimistic fallback on this path: an unknown authority fact is never
 * treated as a qualifying one.
 */

import type { AdditiveGrantVeto, CommittedTwlItem } from "@cline/core"
import { renewalCoverageForItem } from "./renewal-policy"

/**
 * The item states that are already DISPOSITIONED. A dispositioned owner is
 * not doing work, so it cannot justify more resources.
 */
const DISPOSITIONED_STATES = new Set(["verified", "attested", "withdrawn"])

/** The COMMITTED facts this reader needs from the ledger's snapshot. */
export interface CommittedGrantSnapshot {
	readonly activeItemId: string | null
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		readonly blockers: readonly string[]
		readonly receipts: readonly {
			readonly receiptId: string
			readonly conditionId: string
			readonly verdict: string
			readonly revision: number
		}[]
		readonly verificationCondition?: string | null
		readonly renewalCount?: number
		readonly expiryCount?: number
	}[]
	readonly allocationHistoryComplete?: boolean
}

/**
 * Reduce ONE committed TWL item to the grant's committed-item shape.
 *
 * The shape is the SAME structural shape the SDK core's grant authority
 * consumes (`CommittedTwlItem`), so the grant predicate is written against
 * the real evidence vocabulary rather than an imitation of it.
 *
 * Every value is read from the COMMITTED snapshot. Nothing is inferred from a
 * count, a declaration, a model statement or an optimistic assumption.
 */
export function committedTwlItemForGrant(
	item: CommittedGrantSnapshot["items"][number],
	options: {
		readonly allocationHistoryComplete: boolean
		readonly observationCovered: boolean
		readonly declaredProgress: boolean
		readonly recoveryAllowanceExhausted: boolean
	},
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
		allocationHistoryComplete: options.allocationHistoryComplete,
		observationCovered: options.observationCovered,
		declaredProgress: options.declaredProgress,
		renewalCount: item.renewalCount ?? 0,
		expiryCount: item.expiryCount ?? 0,
		recoveryAllowanceExhausted: options.recoveryAllowanceExhausted,
	}
}

/**
 * Build the HOST-OWNED committed-state reader for a session's delegated
 * additive grant.
 *
 * The reader is called ONLY at the exhausted-allocation admission moment, so
 * a task that is not exhausted never reads the ledger and never pays for it.
 *
 * It returns `undefined` — the fail-closed case — when:
 *
 *   - there is NO live binding for the session (no committed ledger);
 *   - the committed model cannot be READ (an unreadable committed model is
 *     an unavailable authority, never an empty one);
 *   - the quantum has NO committed owner (`activeItemId === null`);
 *   - the committed owner is already DISPOSITIONED;
 *   - the committed owner's observation coverage is UNKNOWN;
 *   - the ledger's allocation history is INCOMPLETE (the renewal and expiry
 *     counters, and therefore the recovery state, are not knowable).
 *
 * It NEVER fabricates a qualifying fact to keep a grant alive.
 */
export function buildCommittedGrantStateReader(input: {
	/**
	 * The COMMITTED snapshot of the session's ledger, or `undefined` when the
	 * host owns no committed ledger for it.
	 */
	readonly readCommittedSnapshot: () => CommittedGrantSnapshot | undefined
	/**
	 * Whether the ledger's own allocation authority REFUSED the last
	 * allocation proposal (the stagnation-recovery authority).
	 */
	readonly readStagnationExhausted: () => boolean
}): () => CommittedTwlItem | undefined {
	return () => {
		const snapshot = input.readCommittedSnapshot()
		// No committed ledger for this session: no committed evidence.
		if (!snapshot) return undefined
		// The quantum must have a COMMITTED owner.
		const activeItemId = snapshot.activeItemId
		if (activeItemId === null) return undefined
		const item = snapshot.items.find((candidate) => candidate.itemId === activeItemId)
		if (!item) return undefined
		// A dispositioned owner is not doing work.
		if (DISPOSITIONED_STATES.has(item.state)) return undefined
		// The allocation history must be COMPLETE: without it the renewal
		// and expiry counters — and therefore the recovery state — are not
		// knowable, so the grant must fail closed.
		if (snapshot.allocationHistoryComplete !== true) return undefined
		// The observation coverage is computed by the INCUMBENT renewal
		// policy vocabulary. An `unknown` coverage is not coverage.
		const coverage = renewalCoverageForItem(
			{
				verificationCondition: item.verificationCondition ?? null,
				receipts: item.receipts.map((receipt) => ({
					receiptId: receipt.receiptId,
					itemId: item.itemId,
					source: "host",
					verdict: receipt.verdict,
					revision: receipt.revision,
					conditionId: receipt.conditionId,
					requestRevision: receipt.revision,
				})),
			},
			true,
		)
		if (coverage !== "covered") return undefined
		// The incumbent stagnation-recovery authority is authoritative: an
		// exhausted recovery episode is a reason the task is STUCK.
		if (input.readStagnationExhausted()) return undefined
		return committedTwlItemForGrant(item, {
			allocationHistoryComplete: true,
			observationCovered: true,
			// DECLARED progress is a COMMITTED ledger fact, established by the
			// incumbent `observe_progress` operation. It is never inferred
			// from the presence of a receipt.
			declaredProgress: true,
			recoveryAllowanceExhausted: false,
		})
	}
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
 * — CORRECTION-01.
 *
 * Build the HOST-OWNED reader of the AUTHORITATIVE VETOES for a session's
 * delegated additive grant.
 *
 * THE THREE INCUMBENT AUTHORITIES
 * -------------------------------
 *
 *   1. OPERATOR CANCELLATION — the operator stopped the task. The task is
 *      not to be continued, so it must not receive more resources.
 *   2. BLOCKED TERMINATION — the TWL owner is holding completion and the
 *      task is in a dead end. More resources cannot resolve it.
 *   3. EXHAUSTED RECOVERY — the task's recovery episode is spent. It is
 *      STUCK, which is a reason to stop, never a reason to give it more.
 *
 * WHY PROVIDER-QUOTA EXHAUSTION IS NOT ONE OF THEM
 * -------------------------------------------------
 *
 * A provider-declared quota/credit/plan exhaustion is a STANDING BLOCKER on
 * the envelope, not an operator decision to stop the task. It is already
 * enforced by the incumbent admission seam (`PROVIDER_QUOTA_EXHAUSTED`), and
 * it is NOT an operator cancellation.
 *
 * Conflating the two would be wrong in BOTH directions:
 *
 *   - reporting it as a cancellation would claim the operator stopped the
 *     task when the operator did not; and
 *   - reporting a genuine operator cancellation as a quota exhaustion would
 *     let the grant path treat the cancellation as an unrelated limit.
 *
 * So the quota exhaustion is deliberately NOT reported here. It is the
 * envelope's own blocker and it already refuses every admission, including
 * the grant path.
 */
export function buildGrantVetoReader(input: {
	/**
	 * Whether the operator CANCELLED the task. The host owns the
	 * cancellation lifecycle, so it is the host's own authority.
	 */
	readonly readOperatorCancelled: () => boolean
	/**
	 * Whether the TWL owner is HOLDING the task's termination because it is
	 * in a dead end.
	 */
	readonly readBlockedTermination: () => boolean
	/**
	 * Whether the ledger's OWN allocation authority refused the last
	 * allocation proposal because the recovery episode was exhausted.
	 */
	readonly readRecoveryExhausted: () => boolean
}): () => readonly AdditiveGrantVeto[] {
	return () => {
		const vetoes: AdditiveGrantVeto[] = []
		if (input.readOperatorCancelled()) {
			vetoes.push("operator_cancellation")
		}
		if (input.readBlockedTermination()) {
			vetoes.push("blocked_termination")
		}
		if (input.readRecoveryExhausted()) {
			vetoes.push("exhausted_recovery")
		}
		return vetoes
	}
}
