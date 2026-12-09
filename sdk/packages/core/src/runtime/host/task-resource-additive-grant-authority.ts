/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
 *
 * HOST-OWNED DELEGATED ADDITIVE GRANT AUTHORITY.
 *
 * WHAT THIS IS
 * ------------
 * A small, delegated authority that lets a task extend its OWN logical-request
 * ALLOCATION when — and only when — it has produced FRESH, QUALIFYING,
 * AUTHORITATIVE committed evidence of progress.
 *
 * It is NOT a new governor, ledger, supervisor, policy language or telemetry
 * subsystem. It is a thin, host-owned authority over the INCUMBENT resource
 * envelope, reusing the incumbent `authorizeOperatorLimits` surface for the
 * only mutation it performs.
 *
 * THE FIVE SEPARATED FACTS
 * -----------------------
 * The mechanism exists because conflating these facts is the abuse it must
 * exclude. Each is tracked separately and each has a distinct owner:
 *
 *   1. CUMULATIVE CONSUMPTION     `envelope.snapshot().logicalRequests`
 *      Charged by the incumbent envelope at admission. NEVER reset by a grant.
 *      Owned by: the incumbent `ResourceAdmissionEnvelope`.
 *
 *   2. CURRENT TASK ALLOCATION     `envelope.grantState().allocated`
 *      The ceiling in force for this task right now. A grant ACCUMULATES
 *      against this. Owned by: the incumbent envelope (mutated only through
 *      `authorizeOperatorLimits`).
 *
 *   3. ABSOLUTE OPERATOR AUTHORIZATION `envelope.grantState().authorized`
 *      The operator's ceiling. A grant is CLAMPED by it and may never raise
 *      it. Owned by: the operator, through `authorizeOperatorLimits`.
 *
 *   4. PERMITTED TRANCHE SIZE      `envelope.grantState().trancheSize`
 *      The maximum a single grant may add. Owned by: the delegation.
 *
 *   5. CONSUMED GRANT EVIDENCE     `envelope.hasConsumedGrantEvidence(id)`
 *      The set of evidence identities that have ALREADY minted a grant.
 *      Owned by: the incumbent envelope.
 *
 * THE INVARIANT
 * -------------
 *   consumed <= allocated <= authorized
 *
 * holds after every grant, because the grant only ever moves `allocated`
 * upward and clamps it at `authorized`, while `consumed` only ever grows.
 *
 * WHY THE WORKER MODEL CANNOT RAISE THE CEILING
 * ---------------------------------------------
 * The absolute authorization is set ONLY by the operator's own
 * `authorizeOperatorLimits` call, reached through the trusted task owner.
 * The delegation can only NARROW it (`Math.min`); it can never raise it. A
 * model-authored input therefore cannot raise the authorization ceiling, and
 * the model has no surface on this class at all.
 */

import type { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentResourceLimits } from "@cline/shared";

/**
 * The AUTHORITATIVE progress evidence a delegated grant is evaluated against.
 *
 * These are the EXACT scalars the committed TWL allocation seam computes from
 * committed, kernel-owned state (see `TwlAllocationState` in
 * `@cline/policy-host`). The shape is reused verbatim so the grant predicate
 * is written against the real evidence vocabulary rather than a fixture-owned
 * imitation of it.
 */
export interface AdditiveGrantProgressEvidence {
	/** The quantum's committed owner. `null` means ownerless. */
	readonly activeItemId: string | null;
	/** Blockers still outstanding against the current owner. */
	readonly incumbentBlockers: number;
	/** Distinct receipt ids recorded against the current owner. */
	readonly incumbentDistinctReceiptIds: number;
	/** Negative receipt ids recorded against the current owner. */
	readonly incumbentNegativeReceiptIds: number;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-03: the DISTINCT qualifying identities that were
	 * INDEPENDENTLY VERIFIED.
	 *
	 * This is the count of receipt identities whose verdict ESTABLISHED the
	 * condition — the `verified` observations, produced after the preceding
	 * grant boundary.
	 *
	 * It is DISTINCT from {@link incumbentDistinctReceiptIds}, which counts
	 * every qualifying identity, INCLUDING the ones that established
	 * nothing. An `unverified` receipt is a real, committed observation,
	 * but it is a NEGATIVE observation: it records that the condition was
	 * NOT established. It must never count as an independently verified
	 * progress fact.
	 *
	 * The grant requires at least one of these, so an ordinary unverified
	 * receipt cannot INDEPENDENTLY authorize additional resources.
	 */
	readonly incumbentVerifiedReceiptIds: number;
	/** Whether the current owner's observation was covered. */
	readonly incumbentObservationCovered: boolean;
	/** Whether the current owner DECLARED progress. */
	readonly incumbentDeclaredProgress: boolean;
	/** The renewal count for the current owner (a count, not evidence). */
	readonly incumbentRenewalCount: number;
	/** Whether the recovery allowance for the current episode is spent. */
	readonly recoveryAllowanceExhausted: boolean;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01: the COMMITTED REVISION of the PRECEDING GRANT
	 * BOUNDARY, or `undefined` when no grant has been taken yet.
	 *
	 * It is what makes novelty mean "produced AFTER the last grant" rather
	 * than merely "never consumed". Evidence at or before this revision was
	 * already available to the previous decision, so it cannot justify
	 * another grant: the work it describes was not done with the resources
	 * the previous grant bought.
	 */
	readonly precedingGrantBoundaryRevision?: number;
}

/**
 * The AUTHORITATIVE vetoes a delegated grant may never override.
 *
 * These are HOST-DECLARED facts, owned by the trusted task owner. They are
 * never inferred from a count, a declaration or a ledger revision.
 */
export type AdditiveGrantVeto =
	/** The operator cancelled the task. */
	| "operator_cancellation"
	/** The task's accounting was lost (a restart could not restore it). */
	| "accounting_loss"
	/** The task's termination is blocked by the TWL owner. */
	| "blocked_termination"
	/** The task's recovery episode is exhausted. */
	| "exhausted_recovery";

/**
 * The DELEGATED authority the operator handed to the host.
 *
 * `authorizedLogicalRequests` is the ABSOLUTE ceiling and `trancheSize` is
 * the permitted per-grant size. Both are supplied by the trusted task owner
 * from the operator's configuration — never from model-authored input.
 */
export interface AdditiveGrantDelegation {
	/** The ABSOLUTE operator ceiling for the task, in logical requests. */
	readonly authorizedLogicalRequests: number;
	/** The permitted TRANCHE size for a single additive grant. */
	readonly trancheSize: number;
}

/**
 * The IDENTITIES of the evidence that may justify a grant.
 *
 * Novelty is decided by the IDENTITY of the committed evidence, never by a
 * count of receipts, a ledger revision, a model declaration or a renewal
 * count. The identity is what makes a replay detectable.
 */
export interface AdditiveGrantEvidenceIdentity {
	/**
	 * The stable identity of the committed evidence (e.g. the TWL receipt
	 * identity). Two observations of the SAME committed evidence produce the
	 * SAME identity, so the second one is recognised as a replay.
	 */
	readonly evidenceId: string;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01, REFINED BY CORRECTION-02.
	 *
	 * The COMMITTED REVISION at which the evidence was produced.
	 *
	 * It is the evidence's AGE in committed terms, and it is what binds the
	 * evidence to the PRECEDING GRANT BOUNDARY: an identity that was already
	 * produced before the last decision does not become fresh again merely
	 * because it was never consumed. Without this, an unused-but-historical
	 * identity could be harvested for another grant.
	 *
	 * `undefined` means the evidence carries no committed revision, so its
	 * age is UNKNOWN. An unknown age fails closed.
	 */
	readonly evidenceRevision?: number;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: the COMMITTED LEDGER REVISION at the DECISION time.
	 *
	 * It is the ledger's committed revision as it stood when the decision
	 * was taken. It is DISTINCT from {@link evidenceRevision}, which is when
	 * the selected receipt itself was committed.
	 *
	 * The DECISION-TIME WATERMARK is what the grant boundary records, so
	 * every committed fact that was AVAILABLE to the decision is at or
	 * before it and can never justify another grant. The receipt revision
	 * alone leaves a gap: facts committed between the receipt and the
	 * decision would still look "fresh".
	 *
	 * `undefined` means the ledger's committed revision could not be
	 * established at the decision. The age is UNKNOWN and it fails closed.
	 */
	readonly committedLedgerRevision?: number;
	/** The committed progress evidence itself. */
	readonly progress: AdditiveGrantProgressEvidence;
}

/**
 * The COMMITTED TWL receipt, as the durable ledger records it.
 *
 * This is the committed shape (`TWLWorkItemJson["receipts"][number]`), copied
 * structurally so the core package does not need a dependency on the VS Code
 * host's ledger module. The FIELDS used are exactly the fields the incumbent
 * ledger's own receipt-credit counting uses.
 */
export interface CommittedTwlReceipt {
	/** The receipt's stable identity. */
	readonly receiptId: string;
	/** The authorized verification condition the receipt is bound to. */
	readonly conditionId: string;
	/** The verdict the host's verification authority recorded. */
	readonly verdict: string;
	/** The ledger revision the receipt was committed at. */
	readonly revision: number;
}

/**
 * The COMMITTED TWL item, as the durable ledger records it.
 *
 * Again a structural copy of the committed shape: the fields used here are
 * the ones the incumbent ledger's own renewal/allocation authorities read.
 */
export interface CommittedTwlItem {
	/** The item's identity. */
	readonly itemId: string;
	/** The item's kernel state. */
	readonly state: string;
	/** Blockers still outstanding against the item. */
	readonly blockers: readonly string[];
	/** The committed verification receipts. */
	readonly receipts: readonly CommittedTwlReceipt[];
	/** Whether the item's renewal history is known to be complete. */
	readonly allocationHistoryComplete?: boolean;
	/** The item's declared verification condition, if any. */
	readonly verificationCondition?: string | null;
	/** The committed same-item renewal count (a COUNT, never evidence). */
	readonly renewalCount?: number;
	/** The item's committed allocation expiry count (a COUNT, never evidence). */
	readonly expiryCount?: number;
	/** Whether the item's recovery allowance for the episode is spent. */
	readonly recoveryAllowanceExhausted?: boolean;
	/** Whether the item DECLARED progress. */
	readonly declaredProgress?: boolean;
	/** Whether the item's observation channel is covered. */
	readonly observationCovered?: boolean;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: the ledger's COMMITTED REVISION.
	 *
	 * It is the DECISION-TIME watermark: the ledger's committed revision as
	 * it stood when the committed state was read for the decision. It is
	 * DISTINCT from any receipt's revision, which is when THAT receipt was
	 * committed.
	 *
	 * The grant boundary records this watermark, so every committed fact
	 * AVAILABLE to the decision is at or before it and can never justify
	 * another grant.
	 *
	 * `undefined` means the committed revision could not be established.
	 * The age of the evidence relative to the decision is then UNKNOWN and
	 * it fails closed.
	 */
	readonly committedRevision?: number;
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
 *
 * THE COMMITTED RECEIPT IDENTITY.
 *
 * This is the SAME identity convention the incumbent ledger's own
 * receipt-credit counting uses (`countReceiptCredits` in
 * `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts`):
 *
 *     identity = `${conditionId}\u0000${verdict}`
 *
 * A receipt is counted by its OBSERVABLE IDENTITY, not by its occurrence. The
 * identity is the pair (authorized condition, observed outcome). Repeating the
 * request against an UNCHANGED artifact produces the SAME identity, so it
 * earns NO new capacity: repeated assertions without new evidence cannot
 * manufacture resource headroom.
 *
 * A genuine discriminator DOES change the identity: a condition whose verdict
 * moved (`unverified` -> `verified`), or a DIFFERENT condition, is a new
 * observation and earns its own grant.
 *
 * A receipt whose verdict is `unavailable` is NOT progress: nothing was
 * established, so it is never a qualifying identity.
 */
export function committedTwlReceiptIdentity(
	receipt: CommittedTwlReceipt,
): string | undefined {
	if (receipt.verdict === "unavailable") return undefined;
	if (!receipt.conditionId) return undefined;
	return `${receipt.conditionId}\u0000${receipt.verdict}`;
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * Whether a committed NEGATIVE receipt was SUPERSEDED by a LATER POSITIVE
 * observation of the SAME condition.
 *
 * A RED/GREEN repair is exactly this: the same authorized condition was
 * observed as failing and then observed as passing. The negative is a real,
 * committed observation and it is PRESERVED — it is simply no longer the
 * CURRENT verdict for that condition, so it must not permanently disqualify
 * the repair that superseded it.
 *
 * A negative that is NOT superseded (no later positive for the same
 * condition) still disqualifies: the condition is currently unverified.
 */
function supersededByLaterPositive(
	negative: CommittedTwlReceipt,
	receipts: readonly CommittedTwlReceipt[],
): boolean {
	return receipts.some(
		(receipt) =>
			receipt.conditionId === negative.conditionId &&
			receipt.verdict !== "unavailable" &&
			receipt.verdict !== "unverified" &&
			receipt.revision > negative.revision,
	);
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-02.
 *
 * Whether a committed receipt is the CURRENT verdict of its condition.
 *
 * The incumbent ledger records the verdict per condition, and the CURRENT
 * one is the last committed for that condition. A negative that is still the
 * current verdict means the condition is still OPEN: the item is still doing
 * work on it, which is precisely the state a delegated grant exists for.
 *
 * A negative that is NOT the current verdict was superseded by a later
 * observation of the same condition, so it is a historical fact about work
 * the model has already moved on from.
 */
function isCurrentVerdict(
	receipt: CommittedTwlReceipt,
	receipts: readonly CommittedTwlReceipt[],
): boolean {
	return !receipts.some(
		(other) =>
			other.conditionId === receipt.conditionId &&
			other.revision > receipt.revision,
	);
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
 *
 * Reduce ONE committed TWL item to the grant's evidence shape.
 *
 * The evidence IDENTITY is the identity of the item's FRESHEST qualifying
 * committed receipt — the one this host has not consumed for a grant before.
 * Novelty is decided by that IDENTITY, never by a count of receipts, a ledger
 * revision, a model declaration or a renewal count.
 *
 * The resolver returns `undefined` when the item carries NO qualifying
 * committed receipt at all. That is the FAIL-CLOSED case: without an
 * authoritative committed receipt there is no evidence identity, so no grant
 * can be justified, and the incumbent refusal stands.
 */
export function additiveGrantEvidenceForCommittedItem(
	item: CommittedTwlItem | undefined,
	precedingGrantBoundaryRevision?: number,
): AdditiveGrantEvidenceIdentity | undefined {
	// No committed item means no committed evidence.
	if (!item) return undefined;
	// The distinct qualifying identities, in committed order.
	const identities: string[] = [];
	const revisions: number[] = [];
	const seen = new Set<string>();
	for (const receipt of item.receipts ?? []) {
		const identity = committedTwlReceiptIdentity(receipt);
		if (!identity) continue;
		if (seen.has(identity)) continue;
		seen.add(identity);
		identities.push(identity);
		revisions.push(receipt.revision);
	}
	// The FRESHEST qualifying identity is the one that can justify a grant.
	// The oldest is the one already consumed by an earlier grant, so the
	// freshest is the candidate; the consumed set is enforced separately by
	// the envelope, which refuses a replayed identity.
	const evidenceId = identities[identities.length - 1];
	if (!evidenceId) return undefined;
	// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	// — CORRECTION-01: the identities produced AFTER the preceding grant
	// boundary. These are the only ones that can justify ANOTHER grant:
	// everything at or before the boundary was already available to the
	// previous decision.
	const boundary = precedingGrantBoundaryRevision;
	const isAfterBoundary = (revision: number): boolean =>
		boundary === undefined || revision > boundary;
	// The DISTINCT qualifying identities produced after the boundary.
	const postBoundaryIdentities = identities.filter((_identity, index) =>
		isAfterBoundary(revisions[index]),
	);
	return {
		evidenceId,
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-01: the evidence's COMMITTED REVISION, which binds it
		// to the preceding grant boundary.
		evidenceRevision: revisions[revisions.length - 1],
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the COMMITTED LEDGER REVISION at the DECISION
		// time. It is the watermark the grant boundary records, so every
		// committed fact AVAILABLE to the decision is at or before it.
		//
		// It is the ledger's COMMITTED revision — the revision of the ledger
		// AS IT STOOD when the committed state was read for this decision.
		// It is NOT the selected receipt's revision, which is when THAT
		// receipt alone was committed.
		...(item.committedRevision === undefined
			? {}
			: { committedLedgerRevision: item.committedRevision }),
		progress: {
			activeItemId: item.itemId,
			incumbentBlockers: (item.blockers ?? []).length,
			// The DISTINCT qualifying identities are the receipt credits; the
			// count is a COROLLATE of the identities, never the identity.
			//
			// CORRECTION-01: the credit that matters for ANOTHER grant is the
			// credit produced AFTER the preceding grant boundary. Counting
			// the whole history would let a grant be justified by evidence
			// that predates the previous grant.
			incumbentDistinctReceiptIds: postBoundaryIdentities.length,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-03: the INDEPENDENTLY VERIFIED identities
			// produced after the preceding grant boundary.
			//
			// This is the count of DISTINCT identities whose verdict
			// ESTABLISHED the condition. An `unverified` receipt is a real,
			// committed observation, but it is a NEGATIVE one: it records
			// that the condition was NOT established, so it cannot count as
			// a verified progress fact.
			//
			// It is computed over the same post-boundary identity set, so
			// the same freshness rule applies: evidence committed before
			// the preceding grant cannot justify another one.
			//
			// Without this, an ordinary unverified receipt INDEPENDENTLY
			// authorized additional resources: it was counted as a
			// qualifying credit, and — because a negative that is the
			// CURRENT verdict of its condition is not a disqualifying
			// negative — it was the sole reason the grant was justified.
			incumbentVerifiedReceiptIds: (item.receipts ?? []).filter(
				(receipt) =>
					committedTwlReceiptIdentity(receipt) !== undefined &&
					receipt.verdict === "verified" &&
					isAfterBoundary(receipt.revision),
			).length,
			// A committed NEGATIVE verdict is a disqualifying observation, so
			// it is never counted as a qualifying credit. It is reported
			// explicitly so the predicate can refuse it.
			//
			// CORRECTION-01: only the NEGATIVE receipts produced AFTER the
			// preceding grant boundary disqualify the CURRENT evidence. A
			// historical negative receipt is preserved (it is a real,
			// committed observation) but it does not permanently disqualify
			// a successful RED/GREEN repair that happened afterwards.
			//
			// CORRECTION-02: a negative receipt qualifies the work only
			// when it is the CURRENT verdict of its condition. That is a
			// DIFFERENT fact from a stale negative: the condition is still
			// unestablished, so the item is STILL DOING WORK on it, which is
			// exactly the state a grant exists for. The incumbent ledger
			// records the very same distinction — an `unverified` verdict
			// leaves the item `in_progress` and OUTSTANDING, while a
			// `verified` verdict dispositions it.
			//
			// A negative that the work has MOVED ON FROM — a later positive
			// for the same condition, or the item's own disposition — is a
			// disqualifying negative. It says the condition was closed out
			// as failed, so more resources are not what it needs.
			//
			// Without this, a task whose condition is still open could
			// never earn a grant at all — the mechanism could only ever
			// fire for work that was already finished, which is the exact
			// opposite of what it is for.
			incumbentNegativeReceiptIds: (item.receipts ?? []).filter(
				(receipt) =>
					receipt.verdict === "unverified" &&
					isAfterBoundary(receipt.revision) &&
					!supersededByLaterPositive(receipt, item.receipts ?? []) &&
					!isCurrentVerdict(receipt, item.receipts ?? []),
			).length,
			incumbentObservationCovered:
				item.observationCovered ?? item.allocationHistoryComplete ?? false,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: DECLARED progress is a COMMITTED LEDGER FACT.
			//
			// It is never INFERRED from the presence of a receipt: the
			// fallback `identities.length > 0` fabricated a declaration for
			// every item that happened to carry a receipt, so the predicate
			// never discriminated. An UNKNOWN declaration is not a declared
			// progress and it fails closed.
			incumbentDeclaredProgress: item.declaredProgress ?? false,
			incumbentRenewalCount: item.renewalCount ?? 0,
			recoveryAllowanceExhausted: item.recoveryAllowanceExhausted ?? false,
			...(boundary === undefined
				? {}
				: { precedingGrantBoundaryRevision: boundary }),
		},
	};
}

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
 *
 * The HOST-OWNED READER of the COMMITTED TWL allocation state.
 *
 * It is the seam between the committed ledger projection (which lives in the
 * host that owns the ledger) and the grant authority (which lives here). The
 * host supplies the reader; the authority calls it ONLY at the moment the
 * logical allocation is exhausted.
 *
 * The reader MUST return the COMMITTED state — never an optimistic,
 * partially-known or synthesized value. A reader that cannot establish the
 * committed facts returns `undefined`, which fails the grant closed.
 */
export type AdditiveGrantCommittedStateReader = () =>
	| CommittedTwlItem
	| undefined;

/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
 * — CORRECTION-01, REFINED BY CORRECTION-03.
 *
 * The HOST-OWNED READER of the AUTHORITATIVE VETOES in force for a task.
 *
 * It is the seam between the incumbent authorities the host owns — the
 * operator's cancellation, the TWL owner's blocked termination and the
 * stagnation-recovery authority — and the grant authority.
 *
 * The host supplies the reader; the authority consults it at the moment the
 * logical allocation is exhausted, so the vetoes are read exactly when they
 * can matter.
 *
 * THE ABSENT AND THE UNKNOWN ARE DIFFERENT FACTS
 * -----------------------------------------------
 * It returns the vetoes that are IN FORCE. An empty array means no veto is
 * in force.
 *
 * `undefined` means the authority could NOT be established: the host
 * could not read one of the incumbent authorities. That is an UNAVAILABLE
 * authority, not an absent veto, and the grant is REFUSED with
 * `AUTHORITY_UNAVAILABLE`. It is never treated as "no veto in force",
 * because that would silently PERMIT a grant the host could not justify,
 * and it is never reported as a specific veto, because that would falsely
 * attribute a cancellation the host never observed.
 */
export type AdditiveGrantVetoReader = () =>
	| readonly AdditiveGrantVeto[]
	| undefined;

/**
 * The OUTCOME of a delegated grant decision.
 *
 * A refusal names its reason so the incumbent decision diagnostics can carry
 * it; no new telemetry channel is introduced.
 */
export type AdditiveGrantDecision =
	| {
			readonly granted: true;
			/** The allocation in force after the grant. */
			readonly allocation: number;
			/** How much the grant actually added (may be < trancheSize at the clamp). */
			readonly grantedBy: number;
			/** The evidence identity that minted this grant. */
			readonly evidenceId: string;
	  }
	| {
			readonly granted: false;
			/** The stable refusal reason. */
			readonly reason:
				| "NO_DELEGATED_AUTHORITY"
				| "ADDITIONAL_ALLOCATION_NOT_NEEDED"
				| "NO_QUALIFYING_EVIDENCE"
				| "EVIDENCE_ALREADY_CONSUMED"
				| "ABSOLUTE_AUTHORIZATION_REACHED"
				| "AUTHORITATIVE_VETO"
				| "AUTHORITY_UNAVAILABLE"
				| "ACCOUNTING_UNAVAILABLE"
				| "UNRELATED_HARD_LIMIT_BLOCKS_DISPATCH"
				| "CONCURRENT_GRANT";
	  };

/**
 * THE GRANT PREDICATE — the smallest rule a tranche grant may use.
 *
 * A tranche is authorized ONLY when the task produced NEW, DISTINCT, POSITIVE
 * evidence:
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
 *   - the renewal COUNT — a count can repeat without new evidence;
 *   - receipt / ledger / declaration COUNTS alone — novelty is decided by
 *     the evidence IDENTITY, never by a magnitude.
 */
export function additiveGrantIsJustified(
	evidence: AdditiveGrantProgressEvidence,
): boolean {
	if (evidence.activeItemId === null) return false;
	if (evidence.incumbentDistinctReceiptIds <= 0) return false;
	// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	// — CORRECTION-03: an ordinary UNVERIFIED receipt must not
	// INDEPENDENTLY authorize additional resources.
	//
	// A receipt whose verdict is `unverified` is a real, committed
	// observation, but it is a NEGATIVE one: it records that the
	// condition was NOT established. It is genuine work, and the
	// incumbent ledger keeps the item `in_progress` on the strength of
	// it — but it establishes NOTHING about the condition, so it cannot
	// by itself be the reason more resources are granted.
	//
	// Before CORRECTION-03 it WAS: an `unverified` receipt was counted
	// as a qualifying credit, and because a negative that is the
	// CURRENT verdict of its condition is not a disqualifying
	// negative, the single unverified receipt was the SOLE reason the
	// grant was justified.
	//
	// The grant now requires INDEPENDENTLY VERIFIED progress: at least
	// one distinct `verified` identity produced after the preceding
	// grant boundary. An unverified receipt may accompany it (the work
	// is real), but it never authorizes on its own.
	if (evidence.incumbentVerifiedReceiptIds <= 0) return false;
	if (evidence.incumbentNegativeReceiptIds > 0) return false;
	// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	// — CORRECTION-03: an EXHAUSTED RECOVERY episode refuses the grant.
	//
	// The task's recovery allowance for the episode is spent: it is STUCK.
	// An exhausted recovery episode is a reason to STOP, never a reason to
	// give the task more resources.
	//
	// The fact was already carried by the evidence shape and read from the
	// committed item, but it was never CONSULTED by the predicate, so an
	// exhausted episode still earned a grant. It is now enforced here.
	if (evidence.recoveryAllowanceExhausted) return false;
	if (!evidence.incumbentObservationCovered) return false;
	if (!evidence.incumbentDeclaredProgress) return false;
	return true;
}

/**
 * The HOST-OWNED authority that decides and applies delegated additive grants.
 *
 * It owns:
 *   - the per-task DELEGATION (absolute authorization + tranche size);
 *   - the per-task AUTHORITATIVE VETOES;
 *   - the SERIALIZATION of grant application against the relevant admission
 *     and cancellation authority.
 *
 * It does NOT own consumption, the allocation ceiling or the absolute
 * authorization: those belong to the incumbent `ResourceAdmissionEnvelope`
 * and the operator.
 */
export class AdditiveGrantAuthority {
	private readonly delegations = new Map<string, AdditiveGrantDelegation>();
	private readonly vetoes = new Map<string, Set<AdditiveGrantVeto>>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: the HOST-OWNED READER of the AUTHORITATIVE VETOES,
	 * PER TASK.
	 *
	 * It is installed alongside the committed-state reader, so the grant is
	 * decided against the SAME incumbent authorities the host already owns:
	 * the operator's cancellation, the TWL owner's blocked termination and
	 * the stagnation-recovery authority.
	 *
	 * It is bound to the INDIVIDUAL task. CORRECTION-01 kept ONE reader for
	 * the whole authority, so the vetoes of one task decided the grants of
	 * every other task that shared the budget owner. A veto is a fact about
	 * ONE task, so the reader is per task and a task without a reader has NO
	 * veto in force.
	 */
	private readonly vetoReaders = new Map<string, AdditiveGrantVetoReader>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: the REVOKED tasks.
	 *
	 * A revoked task's delegated authority is not silently restored by the
	 * host's automatic re-delegation: only the operator's own EXPLICIT
	 * delegation may restore it.
	 */
	private readonly revocations = new Set<string>();
	/**
	 * The SERIALIZATION gate. A grant decision and an admission decision for
	 * the same task must not interleave, or a concurrent pair could each read
	 * a stale allocation and oversubscribe it.
	 *
	 * The gate is per-task and held across the whole read-decide-apply
	 * sequence, so a duplicate or concurrent decision for the SAME task is
	 * refused rather than applied twice. Because the sequence is synchronous
	 * (the incumbent envelope's admission and authorization operations are
	 * synchronous and atomic), the gate is released in the same tick and no
	 * decision can interleave with it.
	 */
	private readonly applying = new Set<string>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The LAST grant decision taken per task.
	 *
	 * It is retained so the EXISTING resource diagnostics can carry the
	 * decision, the refusal reason, the evidence identity and the allocation
	 * delta. It is not a telemetry subsystem: it holds the decision the
	 * authority already took and nothing else.
	 */
	private readonly lastDecisions = new Map<string, AdditiveGrantDecision>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02.
	 *
	 * The COMMITTED DECISION-TIME LEDGER WATERMARK per task.
	 *
	 * It is the ledger's COMMITTED REVISION at the moment the last grant was
	 * minted. It is what makes novelty mean "produced AFTER the last
	 * decision" rather than merely "never consumed".
	 *
	 * CORRECTION-01 recorded the SELECTED RECEIPT's revision, which is a
	 * different fact: the receipt's revision is when THAT receipt was
	 * committed, which may be far older than the decision. Recording it left
	 * a gap in which evidence committed between the receipt and the decision
	 * could justify another grant. The watermark is the DECISION-TIME
	 * committed revision, so every committed fact available to the decision
	 * is at or before it and can never justify another grant.
	 */
	private readonly grantBoundaries = new Map<string, number>();
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02.
	 *
	 * The HOST-OWNED READER of the AUTHORITATIVE VETOES for a task.
	 *
	 * It is installed alongside the committed-state reader, so the grant is
	 * decided against the SAME incumbent authorities the host already owns:
	 * the operator's cancellation, the TWL owner's blocked termination and
	 * the stagnation-recovery authority.
	 *
	 * It is bound to the INDIVIDUAL task: a veto is a fact about ONE task,
	 * so a task without a reader has NO veto in force. CORRECTION-01 kept a
	 * single reader for the whole authority, which let one task's veto decide
	 * another task's grant.
	 */

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02.
	 *
	 * REVOKE the delegated authority for a task.
	 *
	 * The revocation removes the task's delegation, so no further grant can
	 * be decided for it. It also removes the task's VETO READER, because a
	 * revoked task has no delegated authority to veto.
	 *
	 * The revocation is recorded, so a subsequent delegation is EXPLICIT:
	 * only the operator's own deliberate delegation call may re-establish
	 * the authority. Without this, the host's AUTOMATIC re-delegation on the
	 * next session start silently restored the revoked authority.
	 *
	 * The CONSUMPTION and the consumed evidence identities live on the
	 * envelope and are PRESERVED by the envelope's own revocation, so a
	 * revoked task cannot re-spend what it already used.
	 */
	revoke(taskId: string): void {
		this.delegations.delete(taskId);
		this.vetoReaders.delete(taskId);
		this.revocations.add(taskId);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-02: whether a task's delegated authority was REVOKED.
	 *
	 * A revoked task must not be silently re-delegated by the host's
	 * automatic path: only the operator's own explicit delegation may
	 * restore it.
	 */
	isRevoked(taskId: string): boolean {
		return this.revocations.has(taskId);
	}

	/** Record the operator's DELEGATED authority for a task. */
	delegate(taskId: string, delegation: AdditiveGrantDelegation): void {
		this.delegations.set(taskId, delegation);
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: an EXPLICIT delegation restores a revoked
		// authority. It is the operator's own deliberate call, so it is
		// the only thing that may lift the revocation.
		this.revocations.delete(taskId);
	}

	/** The delegation in force for a task, if any. */
	delegationFor(taskId: string): AdditiveGrantDelegation | undefined {
		return this.delegations.get(taskId);
	}

	/**
	 * Record an AUTHORITATIVE veto for a task. A delegated grant can never
	 * override it.
	 */
	markVeto(taskId: string, veto: AdditiveGrantVeto): void {
		let vetoes = this.vetoes.get(taskId);
		if (!vetoes) {
			vetoes = new Set<AdditiveGrantVeto>();
			this.vetoes.set(taskId, vetoes);
		}
		vetoes.add(veto);
	}

	/** The authoritative vetoes in force for a task. */
	vetoesFor(taskId: string): readonly AdditiveGrantVeto[] {
		return [...(this.vetoes.get(taskId) ?? [])];
	}

	/**
	 * Evaluate and, if it qualifies, apply ONE delegated additive grant.
	 *
	 * The grant is evaluated ONLY when additional allocation is actually
	 * needed: if the task's logical allocation is not exhausted, the call
	 * refuses with `ADDITIONAL_ALLOCATION_NOT_NEEDED` and mints nothing.
	 *
	 * The sequence is:
	 *
	 *   1. take the per-task serialization gate (a concurrent decision for
	 *      the same task is refused with `CONCURRENT_GRANT`);
	 *   2. revalidate the decision against the CURRENT envelope state — the
	 *      delegation, the vetoes, the accounting-loss denial and the need
	 *      for additional allocation are all re-read here, so a decision
	 *      computed against a stale snapshot cannot be applied;
	 *   3. require FRESH evidence: an evidence identity that has already
	 *      minted a grant is refused, and the identity is what decides
	 *      freshness — never a count;
	 *   4. apply the grant through the incumbent envelope's OPERATOR-OWNED
	 *      `authorizeOperatorLimits`, clamped by the absolute authorization.
	 *
	 * @param taskId The host-owned task/session id.
	 * @param envelope The task's ONE live incumbent envelope.
	 * @param evidence The committed evidence identity and its progress facts.
	 */
	evaluateAndApply(
		taskId: string,
		envelope: ResourceAdmissionEnvelope,
		evidence: AdditiveGrantEvidenceIdentity,
	): AdditiveGrantDecision {
		// ── 1. SERIALIZATION ────────────────────────────────────────────
		// The gate is taken BEFORE the decision is computed, so two
		// concurrent decisions for the same task can never both read the
		// same allocation and each apply a tranche against it.
		if (this.applying.has(taskId)) {
			return { granted: false, reason: "CONCURRENT_GRANT" };
		}
		this.applying.add(taskId);
		try {
			return this.decide(taskId, envelope, evidence);
		} finally {
			this.applying.delete(taskId);
		}
	}

	private decide(
		taskId: string,
		envelope: ResourceAdmissionEnvelope,
		evidence: AdditiveGrantEvidenceIdentity,
	): AdditiveGrantDecision {
		// ── 2. REVALIDATION against the CURRENT state ───────────────────
		const delegation = this.delegations.get(taskId);
		if (!delegation) {
			// No delegated authority means the incumbent fixed-budget
			// behaviour, unchanged.
			return { granted: false, reason: "NO_DELEGATED_AUTHORITY" };
		}
		// An AUTHORITATIVE veto is never overridden by a delegated grant.
		//
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the vetoes recorded ON this authority AND the
		// vetoes the HOST-OWNED reader reports for THIS task are both
		// authoritative. The host reader carries the incumbent authorities
		// (operator cancellation, blocked termination, exhausted recovery)
		// that the host owns; the recorded vetoes carry the ones the trusted
		// task owner declared directly.
		//
		// The reader is PER TASK: a veto is a fact about ONE task, so
		// another task's veto can never decide this task's grant. CORRECTION-01
		// kept ONE reader for the whole authority, so a foreign task's veto
		// refused an unrelated task's grant.
		//
		// The reader is consulted HERE, at the decision, so a veto raised
		// between the exhaustion moment and the decision is still honoured.
		if ((this.vetoes.get(taskId)?.size ?? 0) > 0) {
			return { granted: false, reason: "AUTHORITATIVE_VETO" };
		}
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-03: an UNAVAILABLE authority refuses the grant.
		//
		// The reader returns `undefined` when the host could NOT establish
		// one of the incumbent authorities. That is a third fact, distinct
		// from both "a veto is in force" and "no veto is in force":
		//
		//   - treating it as "no veto" SILENTLY PERMITS a grant the host
		//     could not justify, which is the exact abuse this authority
		//     exists to exclude;
		//   - treating it as a specific veto FALSELY ATTRIBUTES a
		//     cancellation (or a blocked termination, or an exhausted
		//     recovery) that the host never observed.
		//
		// So the grant is refused with its own reason. The authority is
		// UNAVAILABLE, and the refusal says exactly that.
		const taskVetoReader = this.vetoReaders.get(taskId);
		const hostVetoes = taskVetoReader === undefined ? [] : taskVetoReader();
		if (hostVetoes === undefined) {
			return { granted: false, reason: "AUTHORITY_UNAVAILABLE" };
		}
		if (hostVetoes.length > 0) {
			return { granted: false, reason: "AUTHORITATIVE_VETO" };
		}
		// Accounting loss is authoritative: a delegated grant can never
		// restore LOST authorization.
		if (envelope.requiresOperatorAuthorization) {
			return { granted: false, reason: "ACCOUNTING_UNAVAILABLE" };
		}
		// A grant is evaluated ONLY when additional allocation is needed.
		//
		// The FRESH-EVIDENCE check is evaluated FIRST, even though the
		// need-check is the cheaper one. The reason is the anti-gaming
		// property: a replayed evidence identity must be reported as a
		// replay, and a decision taken while the allocation still has
		// headroom would otherwise be reported as "no additional
		// allocation needed" and would hide the replay. The need-check
		// therefore follows the evidence check.
		if (!evidence.evidenceId) {
			return { granted: false, reason: "NO_QUALIFYING_EVIDENCE" };
		}
		// The identity decides freshness. A previously consumed receipt or
		// evidence identity can never mint a second grant.
		if (envelope.hasConsumedGrantEvidence(evidence.evidenceId)) {
			return { granted: false, reason: "EVIDENCE_ALREADY_CONSUMED" };
		}
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-01: the evidence must have been produced AFTER the
		// PRECEDING GRANT BOUNDARY.
		//
		// An identity that was already available to the previous decision
		// cannot justify another grant: the work it describes was not done
		// with the resources the previous grant bought. Without this check a
		// merely-UNUSED but historical identity could be harvested for grant
		// after grant, across item selection and continuation.
		//
		// An UNKNOWN evidence age fails closed: the evidence carries no
		// committed revision, so its freshness cannot be established.
		const boundary = this.grantBoundaries.get(taskId);
		if (boundary !== undefined) {
			if (evidence.evidenceRevision === undefined) {
				return { granted: false, reason: "NO_QUALIFYING_EVIDENCE" };
			}
			if (evidence.evidenceRevision <= boundary) {
				return { granted: false, reason: "EVIDENCE_ALREADY_CONSUMED" };
			}
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the COMMITTED DECISION-TIME LEDGER WATERMARK.
			//
			// The receipt revision alone leaves a gap: a fact committed
			// AFTER the selected receipt but BEFORE the decision was already
			// AVAILABLE to the decision, so it cannot justify another grant.
			// The watermark is the ledger's committed revision at the
			// decision, so it closes that gap.
			//
			// An UNKNOWN watermark fails closed: without it the age of the
			// evidence relative to the decision cannot be established.
			if (evidence.committedLedgerRevision === undefined) {
				return { granted: false, reason: "NO_QUALIFYING_EVIDENCE" };
			}
			if (evidence.committedLedgerRevision <= boundary) {
				return { granted: false, reason: "EVIDENCE_ALREADY_CONSUMED" };
			}
		}
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: an UNRELATED HARD LIMIT must prevent the grant.
		//
		// A delegated tranche buys LOGICAL requests. When the physical-attempt
		// limit or the elapsed-time deadline already blocks the dispatch, the
		// tranche cannot buy a useful dispatch, so minting it would only
		// inflate the allocation with capacity that can never be used.
		//
		// The grant is therefore refused while an unrelated hard limit
		// already prevents dispatch. The incumbent refusal stands.
		if (envelope.unrelatedHardLimitPreventsDispatch) {
			return { granted: false, reason: "UNRELATED_HARD_LIMIT_BLOCKS_DISPATCH" };
		}
		if (!envelope.logicalAllocationExhausted) {
			return { granted: false, reason: "ADDITIONAL_ALLOCATION_NOT_NEEDED" };
		}
		if (!additiveGrantIsJustified(evidence.progress)) {
			return { granted: false, reason: "NO_QUALIFYING_EVIDENCE" };
		}

		// ── 4. APPLY through the incumbent operator-owned surface ───────
		// The delegation is (re)installed on the envelope first, so the
		// envelope's own absolute authorization and tranche size are the
		// delegated ones. `delegateAdditiveGrantAuthority` can only NARROW
		// the absolute ceiling, never raise it.
		envelope.delegateAdditiveGrantAuthority({
			authorizedLogicalRequests: delegation.authorizedLogicalRequests,
			trancheSize: delegation.trancheSize,
		});
		const outcome = envelope.applyDelegatedAdditiveGrant(evidence.evidenceId);
		if (!outcome.granted) {
			// The envelope refused. Its own reasons are mapped onto the
			// decision vocabulary so the incumbent diagnostics carry them.
			switch (outcome.reason) {
				case "EVIDENCE_ALREADY_CONSUMED":
					return { granted: false, reason: "EVIDENCE_ALREADY_CONSUMED" };
				case "ABSOLUTE_AUTHORIZATION_REACHED":
					return { granted: false, reason: "ABSOLUTE_AUTHORIZATION_REACHED" };
				case "RESOURCE_ACCOUNTING_UNAVAILABLE":
					return { granted: false, reason: "ACCOUNTING_UNAVAILABLE" };
				default:
					return { granted: false, reason: "NO_DELEGATED_AUTHORITY" };
			}
		}
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the grant is TAKEN, so the boundary moves to the
		// COMMITTED DECISION-TIME LEDGER WATERMARK.
		//
		// It is NOT the selected receipt's revision. The receipt revision is
		// when THAT receipt was committed, which may be far older than the
		// decision; recording it left a gap in which facts committed between
		// the receipt and the decision could justify another grant. The
		// watermark is the ledger's committed revision AT THE DECISION, so
		// every committed fact available to this decision is at or before it.
		//
		// The boundary is recorded only when a grant was actually minted: a
		// refusal must not move it, because a refusal consumed no resources.
		//
		// An UNKNOWN watermark fails closed: the boundary is NOT moved, so
		// the age of the evidence relative to the decision stays
		// unestablished and no further grant can be justified by it.
		if (evidence.committedLedgerRevision !== undefined) {
			this.grantBoundaries.set(taskId, evidence.committedLedgerRevision);
		}
		return {
			granted: true,
			allocation: outcome.allocation as number,
			grantedBy: outcome.grantedBy as number,
			evidenceId: evidence.evidenceId,
		};
	}

	/**
	 * The OPERATOR-OWNED absolute authorization for a task, as the incumbent
	 * `authorizeOperatorLimits` surface sees it.
	 *
	 * This is the surface the trusted task owner uses to RAISE the absolute
	 * ceiling. It is deliberately NOT reachable from the grant path: a
	 * delegated grant can never call it.
	 */
	authorizeAbsoluteCeiling(
		envelope: ResourceAdmissionEnvelope,
		limits: AgentResourceLimits,
	): void {
		envelope.authorizeOperatorLimits(limits);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the admission-seam grant evaluator on a task's envelope.
	 *
	 * The evaluator is what the production logical-request admission seam
	 * consults when the LOGICAL ALLOCATION is exhausted. It is a CLOSURE over
	 * the trusted task owner, so the seam never has to know how the evidence
	 * is resolved — it only asks whether a delegated grant was applied.
	 *
	 * The evidence RESOLVER is host-owned and reads the COMMITTED TWL state.
	 * It is called ONLY at the moment the allocation is exhausted, so a task
	 * that is not exhausted never resolves evidence and never pays for it.
	 *
	 * The LAST grant outcome is retained on the authority so the incumbent
	 * resource diagnostics can carry the decision, the reason, the evidence
	 * identity and the allocation delta without a new telemetry subsystem.
	 */
	installAdmissionSeamEvaluator(
		taskId: string,
		envelope: ResourceAdmissionEnvelope,
		resolveEvidence: () => AdditiveGrantEvidenceIdentity | undefined,
	): void {
		envelope.setGrantEvaluator(() => {
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the AUTHORITATIVE VETOES are consulted
			// BEFORE the evidence is resolved.
			//
			// A veto is a fact about the TASK, and it stands on its own. A
			// task whose ledger is blocked, cancelled or recovery-exhausted
			// may have NO resolvable evidence at all (a blocked item clears
			// the ledger's active slot), so resolving the evidence first
			// would report the absence of evidence rather than the veto
			// that actually decided the outcome. The veto is the
			// AUTHORITATIVE reason and it must be reported as such.
			const taskVetoReader = this.vetoReaders.get(taskId);
			const hostVetoes = taskVetoReader === undefined ? [] : taskVetoReader();
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-03: an UNAVAILABLE authority refuses the grant.
			//
			// The reader returns `undefined` when the host could NOT
			// establish one of the incumbent authorities. It is a THIRD
			// fact, distinct from "a veto is in force" and "no veto is
			// in force": treating it as "no veto" would SILENTLY PERMIT
			// a grant the host could not justify, and treating it as a
			// specific veto would FALSELY ATTRIBUTE a cancellation the
			// host never observed.
			//
			// So the refusal carries its own reason and names the
			// UNAVAILABLE authority, nothing else.
			if (hostVetoes === undefined) {
				const refusal: AdditiveGrantDecision = {
					granted: false,
					reason: "AUTHORITY_UNAVAILABLE",
				};
				this.lastDecisions.set(taskId, refusal);
				envelope.recordGrantDecision({
					granted: false,
					reason: refusal.reason,
				});
				return { granted: false, reason: refusal.reason };
			}
			if ((this.vetoes.get(taskId)?.size ?? 0) > 0 || hostVetoes.length > 0) {
				const refusal: AdditiveGrantDecision = {
					granted: false,
					reason: "AUTHORITATIVE_VETO",
				};
				this.lastDecisions.set(taskId, refusal);
				envelope.recordGrantDecision({
					granted: false,
					reason: refusal.reason,
				});
				return { granted: false, reason: refusal.reason };
			}
			const evidence = resolveEvidence();
			// The evidence IDENTITY is what the decision is bound to, so a
			// refusal that never resolved an evidence identity must not
			// claim one.
			if (!evidence) {
				// No authoritative evidence could be resolved. The grant
				// fails CLOSED and the incumbent refusal stands.
				const refusal: AdditiveGrantDecision = {
					granted: false,
					reason: "NO_QUALIFYING_EVIDENCE",
				};
				this.lastDecisions.set(taskId, refusal);
				// The refusal rides the EXISTING resource diagnostics, so the
				// decision, the reason and the evidence identity are
				// observable through the incumbent accounting surface.
				envelope.recordGrantDecision({
					granted: false,
					reason: refusal.reason,
				});
				return { granted: false, reason: refusal.reason };
			}
			const decision = this.evaluateAndApply(taskId, envelope, evidence);
			this.lastDecisions.set(taskId, decision);
			if (!decision.granted) {
				envelope.recordGrantDecision({
					granted: false,
					reason: decision.reason,
					evidenceId: evidence.evidenceId,
				});
			}
			return {
				granted: decision.granted,
				reason: decision.granted ? undefined : decision.reason,
			};
		});
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * Install the PRODUCTION admission-seam evaluator that reads the
	 * COMMITTED TWL allocation state through a host-owned reader.
	 *
	 * This is the production form of {@link installAdmissionSeamEvaluator}: the
	 * evidence is derived from the COMMITTED item the reader returns, and the
	 * reader is consulted ONLY at the exhausted-allocation moment.
	 *
	 * The reader is the host's committed-evidence boundary: it reads the
	 * ledger's committed projection, never an optimistic or synthesized value.
	 * A reader that cannot establish the committed facts returns `undefined`,
	 * and the grant then fails CLOSED with the incumbent refusal standing.
	 */
	installCommittedStateAdmissionSeamEvaluator(
		taskId: string,
		envelope: ResourceAdmissionEnvelope,
		readCommittedState: AdditiveGrantCommittedStateReader,
		readVetoes?: AdditiveGrantVetoReader,
	): void {
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		// — CORRECTION-02: the veto reader is bound to THIS task.
		//
		// CORRECTION-01 stored ONE reader on the authority, so the vetoes
		// of whichever task installed it last decided EVERY task's grant.
		// The reader is now per task, and a task without a reader has no
		// veto in force.
		if (readVetoes !== undefined) {
			this.vetoReaders.set(taskId, readVetoes);
		} else {
			this.vetoReaders.delete(taskId);
		}
		this.installAdmissionSeamEvaluator(taskId, envelope, () =>
			additiveGrantEvidenceForCommittedItem(
				readCommittedState(),
				this.grantBoundaries.get(taskId),
			),
		);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01.
	 *
	 * The PRECEDING GRANT BOUNDARY in force for a task.
	 *
	 * It is the committed revision at which the task's last grant was taken.
	 * `undefined` means no grant has been taken yet, so every committed
	 * qualifying identity is still fresh.
	 */
	grantBoundaryFor(taskId: string): number | undefined {
		return this.grantBoundaries.get(taskId);
	}

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02).
	 *
	 * The LAST grant decision taken for a task, as the incumbent resource
	 * diagnostics read it.
	 *
	 * It is a READ-ONLY view of a decision the authority already took: it
	 * introduces no new telemetry channel and no new subsystem. It carries the
	 * decision, the refusal reason, the evidence identity that justified (or
	 * failed to justify) the grant, and the allocation delta the grant moved.
	 */
	lastDecisionFor(taskId: string): AdditiveGrantDecision | undefined {
		return this.lastDecisions.get(taskId);
	}
}
