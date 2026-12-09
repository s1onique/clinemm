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
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: the ledger's COMMITTED REVISION.
	 *
	 * It is the DECISION-TIME watermark the grant boundary records, so every
	 * committed fact available to the decision is at or before it.
	 */
	readonly revision: number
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
		/**
		 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		 * — CORRECTION-02: whether the owner DECLARED progress.
		 *
		 * It is a COMMITTED LEDGER FACT. It is never inferred from the
		 * presence of a receipt: an absent declaration is an UNKNOWN
		 * declaration, and an unknown authority fact is never treated as a
		 * qualifying one.
		 */
		readonly declaredProgress?: boolean
		readonly observationCovered?: boolean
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
		/**
		 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		 * — CORRECTION-02: the COMMITTED DECISION-TIME LEDGER WATERMARK.
		 *
		 * It is the ledger's committed revision as it stood when the
		 * committed state was read for this decision. It is what the grant
		 * boundary records, so every committed fact available to the
		 * decision is at or before it.
		 */
		readonly committedRevision: number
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
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the COMMITTED declaration, carried verbatim.
		//
		// It is NEVER fabricated as `true`. An absent declaration is an
		// UNKNOWN declaration and it stays unknown, so the predicate fails
		// closed rather than accepting an item that never declared
		// anything.
		declaredProgress: options.declaredProgress,
		committedRevision: options.committedRevision,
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
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: whether the owner DECLARED progress.
	 *
	 * It is the COMMITTED ledger fact established by the incumbent
	 * `observe_progress` operation. It is read from the committed model and
	 * never inferred from the presence of a receipt.
	 *
	 * It returns `boolean | undefined`: `undefined` means the authority
	 * could NOT be established. An UNKNOWN declaration is NOT a declared
	 * progress, so the grant fails closed rather than accepting an item
	 * whose declaration could not be read.
	 */
	readonly readDeclaredProgress: () => boolean | undefined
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
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the COMMITTED declaration, read from the
			// committed model. It is never asserted unconditionally.
			//
			// An UNKNOWN declaration (the authority could not be
			// established) is NOT a declared progress, so the grant fails
			// closed.
			declaredProgress: input.readDeclaredProgress() === true,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the COMMITTED DECISION-TIME LEDGER WATERMARK.
			committedRevision: snapshot.revision,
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
	 *
	 * It returns `boolean | undefined`: `undefined` means the authority
	 * could NOT be established. An unknown authority is NOT a veto, and it
	 * is never reported as one.
	 */
	readonly readOperatorCancelled: () => boolean | undefined
	/**
	 * Whether the TWL owner is HOLDING the task's termination because it is
	 * in a dead end.
	 *
	 * It is the INCUMBENT completion-hold dead-end authority: the ledger
	 * really holds completion AND every outstanding obligation is blocked.
	 * Outstanding RUNNABLE work is NOT a blocked termination.
	 *
	 * It returns `boolean | undefined`: `undefined` means the authority
	 * could NOT be established. An unknown authority is NOT a veto.
	 */
	readonly readBlockedTermination: () => boolean | undefined
	/**
	 * Whether the ledger's OWN allocation authority refused the last
	 * allocation proposal because the recovery episode was exhausted.
	 *
	 * It returns `boolean | undefined`: `undefined` means the authority
	 * could NOT be established. An unknown authority is NOT a veto.
	 */
	readonly readRecoveryExhausted: () => boolean | undefined
}): () => readonly AdditiveGrantVeto[] | undefined {
	return () => {
		const vetoes: AdditiveGrantVeto[] = []
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02, REFINED BY CORRECTION-03.
		//
		// THE ABSENT FACT AND THE UNKNOWN FACT ARE DIFFERENT.
		//
		// CORRECTION-01 reported an unreadable authority as a veto
		// ("fails closed"), which made a transient read failure look like an
		// operator cancellation or an exhausted recovery. That is an
		// optimistic fallback in the wrong direction: it invented an
		// authority the host could not establish.
		//
		// CORRECTION-02 distinguished the ABSENT case from the UNKNOWN case
		// by DROPPING the unknown: an authority that reports `undefined`
		// contributed no veto. That was the opposite defect: dropping it
		// made an unestablished authority indistinguishable from "no veto
		// in force", so the grant SILENTLY PERMITTED itself on the strength
		// of an authority the host could not read.
		//
		// CORRECTION-03 keeps the THIRD fact distinct:
		//
		//   `false`     — the authority was established and reports no veto;
		//   `true`      — the authority was established and reports a veto;
		//   `undefined` — the authority could NOT be established.
		//
		// The UNKNOWN case is reported as `undefined` to the grant
		// authority, which refuses the grant with `AUTHORITY_UNAVAILABLE`.
		// It is never turned into a veto (that would falsely attribute a
		// cancellation the host never observed) and it is never dropped
		// (that would silently permit the grant).
		const cancelled = input.readOperatorCancelled()
		const blocked = input.readBlockedTermination()
		const recovery = input.readRecoveryExhausted()
		// An UNESTABLISHED authority is reported as such, and it takes
		// precedence over the vetoes that WERE established: the grant
		// cannot be decided at all, so no veto can be named.
		if (cancelled === undefined || blocked === undefined || recovery === undefined) {
			return undefined
		}
		if (cancelled) {
			vetoes.push("operator_cancellation")
		}
		if (blocked) {
			vetoes.push("blocked_termination")
		}
		if (recovery) {
			vetoes.push("exhausted_recovery")
		}
		return vetoes
	}
}
