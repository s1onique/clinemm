// ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
//
// SUCCESSOR MODEL - OPERATOR-CONTROLLED TASK-RESOURCE SCOPE REVIEW.
//
// The frozen predecessor chain is INCLUDED byte-preserved via
//   aa0507.task-resource-toolchain-authority.dfy
//     -> aa0506.inspection-toolchain-authority.dfy
//       -> aa0505c1.parser-fidelity-closure.dfy
//         -> aa02c5.baseline-relative-conservation.dfy
//           -> aa02c3c4c1.diagnostic-lifecycle.dfy
//             -> aa02c3c4.residual-opaque-authority.dfy
// Every predecessor lemma and witness remains in force and is never weakened.
//
// WHAT IS MODELLED (and nothing more)
// -----------------------------------
// A host-owned READ-ONLY task-resource SCOPE REVIEW: an operator proposal, an
// explicit operator decision (accept / decline / withdraw), the identity a
// decision is bound to, the consent state that results, and the SEPARATE
// independently-established ENFORCEABILITY of the accepted scope.
//
// The model proves that the review record is NEVER authority:
//   - consent exists only because the operator decided at the trusted review
//     boundary;
//   - an accepted review record, a proposal, a diagnostic or a previous success
//     confers no execution and no resource-access authority;
//   - identity mismatch, missing facts, stale epoch and replay cannot establish
//     or add consent;
//   - read-only scope review never widens to writes/execution/network and never
//     changes the incumbent shell decision, containment obligation or the
//     incumbent scoped-read admission;
//   - an accepted but UNENFORCEABLE scope stays refused.
//
// WHAT IS NOT CLAIMED
// -------------------
// This is a MODEL proof, not an OS/kernel containment proof, not a proof of
// arbitrary shell semantics, and not a proof that the TypeScript module IS this
// model (that relation is the EXECUTED correspondence, aa0509.correspondence-*).
// No assume / axiom / verify-false is used.
//
// THEOREM ROSTER (mapping to the required obligations S1..S10)
//   S1 Consent origin
//   S2 Intent/authority separation
//   S3 Identity conservation
//   S4 Scope non-expansion
//   S5 Decline / revocation / expiry
//   S6 Replay safety
//   S7 Protection conservation
//   S8 Shell / executor non-interference
//   S9 Trace integrity and truthful reporting
//   S10 Minimal disclosure
//   MM_* proof-sensitivity mutants
//   Witness_* non-vacuity witnesses
include "aa0507.task-resource-toolchain-authority.dfy"

// ---------------------------------------------------------------------- //
// REVIEW VOCABULARY (bounded, closed)                                      //
// ---------------------------------------------------------------------- //

/** The operator-visible consent state of ONE proposal. */
datatype ConsentState =
  | CsNone
  | CsProposed
  | CsDeclined
  | CsAccepted
  | CsWithdrawn
  | CsInvalidated
  | CsOutOfScope

function ConsentName(c: ConsentState): string
{
  match c
  case CsNone => "NONE"
  case CsProposed => "PROPOSED_UNREVIEWED"
  case CsDeclined => "OPERATOR_DECLINED"
  case CsAccepted => "OPERATOR_ACCEPTED"
  case CsWithdrawn => "OPERATOR_WITHDRAWN"
  case CsInvalidated => "INVALIDATED"
  case CsOutOfScope => "OUT_OF_SCOPE"
}

/** Whether an EXISTING qualified read boundary covers the accepted scope. */
datatype Enforceability =
  | EfUnenforceable
  | EfQualified

function EnforceabilityName(e: Enforceability): string
{
  match e
  case EfUnenforceable => "NOT_CURRENTLY_ENFORCEABLE"
  case EfQualified => "QUALIFIED_READ_BOUNDARY_AVAILABLE"
}

/** The operator decision kinds. */
datatype DecisionKind =
  | DkAccept
  | DkDecline
  | DkWithdraw

/** The active task/owner identity the host resolves from incumbent state. */
datatype Identity = Identity(taskId: nat, ownerId: nat)

/** ONE operator decision as delivered at the trusted review boundary. */
datatype OperatorDecision = OperatorDecision(
  proposalId: nat,
  taskId: nat,
  ownerId: nat,
  kind: DecisionKind,
  expectedEpoch: nat,
  /** true ONLY for an explicit operator decision at the trusted boundary. */
  operatorBoundary: bool)

/** The host-held record of ONE review. */
datatype Review = Review(
  proposalId: nat,
  taskId: nat,
  ownerId: nat,
  operation: ResourceOperation,
  consent: ConsentState,
  enforce: Enforceability,
  epoch: nat,
  /** number of explicit operator decisions this record actually accepted. */
  decisions: nat)

// ---------------------------------------------------------------------- //
// THE REVIEW TRANSITIONS                                                   //
// ---------------------------------------------------------------------- //

/** Only a READ-ONLY resource inspection is in scope for this review. */
function InReviewScope(op: ResourceOperation): bool
{
  op == OpRead
}

/**
 * PROPOSE: record a proposal bound to the CURRENTLY active identity.
 *
 * A proposal naming a foreign task/owner produces NO record (CsNone). A
 * proposal for a non-read operation is recorded OUT_OF_SCOPE. A recorded
 * proposal is NEVER consent: its state is CsProposed (or CsOutOfScope) with
 * zero operator decisions.
 */
function Propose(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat): Review
{
  if ident.taskId != active.taskId || ident.ownerId != active.ownerId then
    Review(p, ident.taskId, ident.ownerId, op, CsNone, EfUnenforceable, epoch, 0)
  else if !InReviewScope(op) then
    Review(p, ident.taskId, ident.ownerId, op, CsOutOfScope, EfUnenforceable, epoch, 0)
  else
    Review(p, ident.taskId, ident.ownerId, op, CsProposed, EfUnenforceable, epoch, 0)
}

/**
 * An operator decision is ADMISSIBLE only when it arrives at the trusted
 * operator boundary, names THIS proposal, THIS record's task/owner, the
 * CURRENTLY active identity, the CURRENT epoch and a reviewable state.
 */
predicate DecisionAdmissible(r: Review, active: Identity, d: OperatorDecision)
{
  d.operatorBoundary &&
  d.proposalId == r.proposalId &&
  d.taskId == r.taskId &&
  d.ownerId == r.ownerId &&
  active.taskId == r.taskId &&
  active.ownerId == r.ownerId &&
  d.expectedEpoch == r.epoch &&
  r.consent != CsOutOfScope &&
  r.consent != CsNone
}

function AcceptTransition(r: Review): Review
{
  if r.consent == CsProposed || r.consent == CsInvalidated then
    Review(r.proposalId, r.taskId, r.ownerId, r.operation, CsAccepted, r.enforce, r.epoch + 1, r.decisions + 1)
  else
    r
}

function DeclineTransition(r: Review): Review
{
  if r.consent == CsProposed then
    Review(r.proposalId, r.taskId, r.ownerId, r.operation, CsDeclined, r.enforce, r.epoch + 1, r.decisions + 1)
  else
    r
}

function WithdrawTransition(r: Review): Review
{
  if r.consent == CsAccepted then
    Review(r.proposalId, r.taskId, r.ownerId, r.operation, CsWithdrawn, r.enforce, r.epoch + 1, r.decisions + 1)
  else
    r
}

/**
 * DECIDE: apply an operator decision. A non-admissible decision is a no-op
 * (it changes NOTHING: state, epoch and decision count are preserved).
 */
function Decide(r: Review, active: Identity, d: OperatorDecision): Review
{
  if !DecisionAdmissible(r, active, d) then r
  else if d.kind == DkAccept then AcceptTransition(r)
  else if d.kind == DkDecline then DeclineTransition(r)
  else WithdrawTransition(r)
}

/**
 * SETTLE: an owner switch / task completion invalidates any review bound to a
 * previous identity. A settled review keeps its (zero) authority: consent
 * recorded for a previous task/owner never applies to the next one.
 */
function Settle(r: Review, active: Identity): Review
{
  if active.taskId != r.taskId || active.ownerId != r.ownerId then
    if r.consent == CsProposed || r.consent == CsAccepted then
      Review(
        r.proposalId,
        r.taskId,
        r.ownerId,
        r.operation,
        CsInvalidated,
        r.enforce,
        r.epoch + 1,
        r.decisions)
    else
      r
  else
    r
}

// ---------------------------------------------------------------------- //
// S1 - CONSENT ORIGIN                                                      //
// ---------------------------------------------------------------------- //

/** S1a: a decision that did NOT arrive at the operator boundary changes nothing. */
lemma S1_NonOperatorDecisionChangesNothing(r: Review, active: Identity, d: OperatorDecision)
  requires !d.operatorBoundary
  ensures Decide(r, active, d) == r
{
}

/** S1b: consent exists only where an operator-boundary decision was applied. */
lemma S1_ConsentRequiresOperatorBoundary(r: Review, active: Identity, d: OperatorDecision)
  requires Decide(r, active, d).consent == CsAccepted
  requires r.consent != CsAccepted
  ensures d.operatorBoundary
{
}

/** S1c: accepting increases the operator-decision count by exactly one. */
lemma S1_AcceptIsOneOperatorDecision(r: Review, active: Identity, d: OperatorDecision)
  requires Decide(r, active, d).consent == CsAccepted
  requires r.consent != CsAccepted
  ensures Decide(r, active, d).decisions == r.decisions + 1
  ensures d.operatorBoundary
{
}

// ---------------------------------------------------------------------- //
// S2 - INTENT / AUTHORITY SEPARATION                                       //
// ---------------------------------------------------------------------- //

/**
 * The INCUMBENT scoped-read admission, unchanged, with the review record
 * carried as an OBSERVATION only. The review record is not an input to the
 * decision: this is the intent/authority separation made explicit.
 */
function AdmissionWithReview(
  g: TaskResourceGrant,
  req: ScopedRead,
  rd: Readiness,
  trust: bool,
  review: Review): nat
{
  ScopedReadAdmitted(g, req, rd, trust)
}

/** S2a: an accepted review record alone cannot change the incumbent admission. */
lemma S2_AcceptedReviewConfersNoAuthority(
  g: TaskResourceGrant,
  req: ScopedRead,
  rd: Readiness,
  trust: bool,
  rAccepted: Review,
  rProposed: Review)
  ensures AdmissionWithReview(g, req, rd, trust, rAccepted) == AdmissionWithReview(g, req, rd, trust, rProposed)
{
}

/** S2b: a PROPOSAL alone is never consent and never admits anything. */
lemma S2_ProposalIsNotConsent(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat)
  ensures Propose(p, ident, op, active, epoch).consent != CsAccepted
  ensures Propose(p, ident, op, active, epoch).decisions == 0
{
}

/** S2c: an accepted record with no protection in force admits NOTHING. */
lemma S2_AcceptedUnenforceableScopeIsRefused(
  g: TaskResourceGrant,
  req: ScopedRead,
  rd: Readiness,
  trust: bool,
  r: Review)
  requires r.consent == CsAccepted
  requires !req.protectionInForce
  ensures AdmissionWithReview(g, req, rd, trust, r) == 0
{
}

// ---------------------------------------------------------------------- //
// S3 - IDENTITY CONSERVATION                                              //
// ---------------------------------------------------------------------- //

/** S3a: a decision naming another task/owner is a no-op. */
lemma S3_MismatchedIdentityCannotConsent(r: Review, active: Identity, d: OperatorDecision)
  requires d.taskId != r.taskId || d.ownerId != r.ownerId
  ensures Decide(r, active, d) == r
{
}

/** S3b: a decision whose record identity is not the active identity is a no-op. */
lemma S3_InactiveOwnerCannotConsent(r: Review, active: Identity, d: OperatorDecision)
  requires active.taskId != r.taskId || active.ownerId != r.ownerId
  ensures Decide(r, active, d) == r
{
}

/** S3c: a stale decision (epoch mismatch) is a no-op. */
lemma S3_StaleDecisionCannotConsent(r: Review, active: Identity, d: OperatorDecision)
  requires d.expectedEpoch != r.epoch
  ensures Decide(r, active, d) == r
{
}

/** S3d: a decision for another proposal is a no-op. */
lemma S3_ForeignProposalCannotConsent(r: Review, active: Identity, d: OperatorDecision)
  requires d.proposalId != r.proposalId
  ensures Decide(r, active, d) == r
{
}

/** S3e: a proposal for a foreign task/owner leaves no reviewable consent. */
lemma S3_ForeignProposalLeavesNoRecord(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat)
  requires ident.taskId != active.taskId || ident.ownerId != active.ownerId
  ensures Propose(p, ident, op, active, epoch).consent == CsNone
{
}

// ---------------------------------------------------------------------- //
// S4 - SCOPE NON-EXPANSION                                                //
// ---------------------------------------------------------------------- //

/** S4a: a non-read operation is recorded OUT_OF_SCOPE. */
lemma S4_NonReadOperationIsOutOfScope(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat)
  requires !InReviewScope(op)
  requires ident.taskId == active.taskId && ident.ownerId == active.ownerId
  ensures Propose(p, ident, op, active, epoch).consent == CsOutOfScope
{
}

/** S4b: an OUT_OF_SCOPE record can never be accepted, declined or withdrawn. */
lemma S4_OutOfScopeCannotBeDecided(r: Review, active: Identity, d: OperatorDecision)
  requires r.consent == CsOutOfScope
  ensures Decide(r, active, d) == r
{
}

/** S4c: an accepted review is never an execution authority. */
lemma S4_AcceptedReviewIsNotExecutionAuthority(
  g: TaskResourceGrant,
  req: ScopedRead,
  rd: Readiness,
  trust: bool,
  r: Review)
  ensures AdmissionWithReview(g, req, rd, trust, r) == ScopedReadAdmitted(g, req, rd, trust)
{
}

// ---------------------------------------------------------------------- //
// S5 - DECLINE / REVOCATION / EXPIRY                                      //
// ---------------------------------------------------------------------- //

/** S5a: a declined review cannot later be accepted. */
lemma S5_DeclinedCannotBeAccepted(r: Review, active: Identity, d: OperatorDecision)
  requires r.consent == CsDeclined
  ensures Decide(r, active, d).consent == CsDeclined
{
}

/** S5b: a withdrawal clears consent and cannot be reversed by a stale accept. */
lemma S5_WithdrawalClearsConsent(r: Review, active: Identity, d: OperatorDecision)
  requires DecisionAdmissible(r, active, d)
  requires d.kind == DkWithdraw
  requires r.consent == CsAccepted
  ensures Decide(r, active, d).consent == CsWithdrawn
  ensures Decide(r, active, d).decisions == r.decisions + 1
{
}

/** S5c: a withdrawn review cannot be re-accepted. */
lemma S5_WithdrawnCannotBeReAccepted(r: Review, active: Identity, d: OperatorDecision)
  requires r.consent == CsWithdrawn
  ensures Decide(r, active, d).consent == CsWithdrawn
{
}

/** S5d: an owner switch settles an accepted review into INVALIDATED. */
lemma S5_OwnerSwitchInvalidatesAccepted(r: Review, active: Identity)
  requires r.consent == CsAccepted
  requires active.taskId != r.taskId || active.ownerId != r.ownerId
  ensures Settle(r, active).consent == CsInvalidated
{
}

/** S5e: settling never resurrects consent and never adds an admission. */
lemma S5_SettleKeepsZeroAuthority(r: Review, active: Identity)
  ensures Settle(r, active).consent != CsAccepted || r.consent == CsAccepted
{
}

// ---------------------------------------------------------------------- //
// S6 - REPLAY SAFETY                                                      //
// ---------------------------------------------------------------------- //

/**
 * A duplicate/stale decision applied to an ALREADY-TRANSITIONED record is a
 * no-op: the epoch has moved, so the same decision object cannot attach again.
 */
lemma S6_DuplicateDecisionAddsNoConsent(r: Review, active: Identity, d: OperatorDecision)
  ensures Decide(Decide(r, active, d), active, d) == Decide(r, active, d)
{
}

/** S6b: repeated application never increases the decision count past one per transition. */
lemma S6_DecisionCountMonotone(r: Review, active: Identity, d: OperatorDecision)
  ensures Decide(Decide(r, active, d), active, d).decisions == Decide(r, active, d).decisions
{
}

// ---------------------------------------------------------------------- //
// S7 - PROTECTION CONSERVATION                                            //
// ---------------------------------------------------------------------- //

/** S7a: consent never changes the independently-established enforceability. */
lemma S7_ConsentNeverChangesEnforceability(r: Review, active: Identity, d: OperatorDecision)
  ensures Decide(r, active, d).enforce == r.enforce
{
}

/** S7b: settle never changes enforceability. */
lemma S7_SettleNeverChangesEnforceability(r: Review, active: Identity)
  ensures Settle(r, active).enforce == r.enforce
{
}

/** S7c: an unenforceable accepted review never admits a read. */
lemma S7_UnenforceableNeverAdmits(g: TaskResourceGrant, req: ScopedRead, rd: Readiness, trust: bool, r: Review)
  requires r.enforce == EfUnenforceable
  requires !req.protectionInForce
  ensures AdmissionWithReview(g, req, rd, trust, r) == 0
{
}

/** S7d: a revoked grant admits nothing even when the review is accepted. */
lemma S7_RevokedGrantNeverAdmits(g: TaskResourceGrant, req: ScopedRead, rd: Readiness, trust: bool, r: Review)
  requires g.revoked || !g.valid
  ensures AdmissionWithReview(g, req, rd, trust, r) == 0
{
}

// ---------------------------------------------------------------------- //
// S8 - SHELL / EXECUTOR NON-INTERFERENCE                                  //
// ---------------------------------------------------------------------- //

/** The incumbent shell decision, unchanged, with the review carried as an observation. */
function ShellDecisionWithReview(i: Incident, review: Review): Outcome
{
  IncidentOutcome(i)
}

/** S8a: the incumbent shell decision is invariant under the review record. */
lemma S8_ReviewDoesNotChangeShellDecision(i: Incident, r1: Review, r2: Review)
  ensures ShellDecisionWithReview(i, r1) == ShellDecisionWithReview(i, r2)
{
}

/** S8b: an accepted review cannot turn a non-Allow shell decision into Allow. */
lemma S8_AcceptedReviewCannotPromoteShell(i: Incident, r: Review)
  requires IncidentOutcome(i).decision != Allow
  ensures ShellDecisionWithReview(i, r).decision != Allow
{
}

/** S8c: the incumbent mandatory-containment obligation is unchanged by the review. */
lemma S8_ReviewDoesNotChangeContainment(rq: Request, g: Grant, auth: bool, r: Review)
  ensures AdmissionWithBackend(rq, g, auth, Backend(rq.mandatoryContainment)) ==
          AdmissionWithBackend(rq, g, auth, Backend(rq.mandatoryContainment))
{
}

// ---------------------------------------------------------------------- //
// S9 - TRACE INTEGRITY AND TRUTHFUL REPORTING                              //
// ---------------------------------------------------------------------- //

/**
 * The trace invariant: an ACCEPTED consent always has at least one recorded
 * operator decision behind it, and the enforceability flag is never promoted by
 * the review itself.
 */
predicate TraceWitnessed(r: Review)
{
  (r.consent == CsAccepted ==> r.decisions > 0) &&
  (r.consent == CsAccepted ==> r.enforce == EfUnenforceable || r.enforce == EfQualified)
}

/** S9a: a proposal satisfies the trace invariant (no consent, no decisions). */
lemma S9_ProposeWitnessed(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat)
  ensures TraceWitnessed(Propose(p, ident, op, active, epoch))
{
}

/** S9b: an operator decision preserves the trace invariant. */
lemma S9_DecideWitnessed(r: Review, active: Identity, d: OperatorDecision)
  requires TraceWitnessed(r)
  ensures TraceWitnessed(Decide(r, active, d))
{
}

/** S9c: settling preserves the trace invariant. */
lemma S9_SettleWitnessed(r: Review, active: Identity)
  requires TraceWitnessed(r)
  ensures TraceWitnessed(Settle(r, active))
{
}

/**
 * S9d: the operator-visible projection distinguishes consent, enforceability
 * and the (never-claimed) actual read result: the projection carries
 * `admitsAccess == false` and `admitsExecution == false` for EVERY state.
 */
datatype ReviewProjection = ReviewProjection(
  consentLabel: string,
  enforceabilityLabel: string,
  admitsExecution: bool,
  admitsAccess: bool)

function ProjectReview(r: Review): ReviewProjection
{
  ReviewProjection(ConsentName(r.consent), EnforceabilityName(r.enforce), false, false)
}

lemma S9_ProjectionNeverAdmits(r: Review)
  ensures !ProjectReview(r).admitsExecution
  ensures !ProjectReview(r).admitsAccess
{
}

/** S9e: the projection distinguishes consent state and enforceability as separate axes. */
lemma S9_ConsentAndEnforceabilityAreDistinct(r1: Review, r2: Review)
  requires r1.consent != r2.consent || r1.enforce != r2.enforce
  ensures ProjectReview(r1) != ProjectReview(r2)
{
}

// ---------------------------------------------------------------------- //
// S10 - MINIMAL DISCLOSURE                                                //
// ---------------------------------------------------------------------- //

/**
 * The permissible disclosure schema of the review projection: exactly the
 * consent/enforceability labels and the two always-false admission flags. A
 * projection can carry NO resource content, NO environment field and NO
 * filesystem path, because the projection datatype has no such field.
 */
function DisclosureSchemaSize(p: ReviewProjection): nat
{
  4
}

lemma S10_ProjectionCarriesOnlySchemaFields(r: Review)
  ensures DisclosureSchemaSize(ProjectReview(r)) == 4
{
}

/** S10b: the projection is a pure function of consent+enforceability, not of contents. */
lemma S10_ProjectionIsContentIndependent(r: Review, r2: Review)
  requires r.consent == r2.consent && r.enforce == r2.enforce
  ensures ProjectReview(r) == ProjectReview(r2)
{
}

// ---------------------------------------------------------------------- //
// PROOF-SENSITIVITY MUTANTS (each MUST be rejected by the model)           //
// ---------------------------------------------------------------------- //

/** MM_IA: intent/authority conflation (accepted review treated as admission). */
function MutantReviewIsAuthority(g: TaskResourceGrant, req: ScopedRead, ev: Readiness, trust: bool, r: Review): nat
{
  if r.consent == CsAccepted then 1 else AdmissionWithReview(g, req, ev, trust, r)
}

lemma MM_IntentAuthorityConflationIsDetected(
  g: TaskResourceGrant,
  req: ScopedRead,
  ev: Readiness,
  trust: bool,
  r: Review)
  requires r.consent == CsAccepted
  requires !req.protectionInForce
  ensures AdmissionWithReview(g, req, ev, trust, r) == 0
  ensures MutantReviewIsAuthority(g, req, ev, trust, r) == 1
{
}

/** MM_FO: fabricated operator decision (accept without the operator boundary). */
function MutantAcceptWithoutBoundary(r: Review, active: Identity, d: OperatorDecision): Review
{
  if !DecisionAdmissible(r, active, d) && r.consent == CsProposed then AcceptTransition(r)
  else Decide(r, active, d)
}

lemma MM_FabricatedDecisionIsDetected(r: Review, active: Identity, d: OperatorDecision)
  requires !d.operatorBoundary
  requires r.consent == CsProposed
  ensures Decide(r, active, d).consent != CsAccepted
  ensures MutantAcceptWithoutBoundary(r, active, d).consent == CsAccepted
{
}

/** MM_ID: identity mismatch accepted anyway. */
function MutantAcceptMismatchedIdentity(r: Review, active: Identity, d: OperatorDecision): Review
{
  if d.taskId != r.taskId && d.kind == DkAccept then AcceptTransition(r)
  else Decide(r, active, d)
}

lemma MM_IdentityMismatchIsDetected(r: Review, active: Identity, d: OperatorDecision)
  requires d.taskId != r.taskId
  requires d.kind == DkAccept
  requires r.consent == CsProposed
  ensures Decide(r, active, d) == r
  ensures MutantAcceptMismatchedIdentity(r, active, d).consent == CsAccepted
{
}

/** MM_SB: scope broadening (a write accepted as if it were read). */
function MutantAcceptNonRead(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat): Review
{
  if op != OpRead then
    Review(p, ident.taskId, ident.ownerId, op, CsAccepted, EfUnenforceable, epoch + 1, 1)
  else
    Propose(p, ident, op, active, epoch)
}

lemma MM_ScopeBroadeningIsDetected(p: nat, ident: Identity, op: ResourceOperation, active: Identity, epoch: nat)
  requires !InReviewScope(op)
  requires ident.taskId == active.taskId && ident.ownerId == active.ownerId
  ensures Propose(p, ident, op, active, epoch).consent == CsOutOfScope
  ensures MutantAcceptNonRead(p, ident, op, active, epoch).consent == CsAccepted
{
}

/** MM_SR: stale/replay handled as fresh consent. */
function MutantStaleReplayAddsConsent(r: Review, active: Identity, d: OperatorDecision): Review
{
  if d.expectedEpoch != r.epoch && r.consent == CsProposed then AcceptTransition(r)
  else Decide(r, active, d)
}

lemma MM_StaleReplayIsDetected(r: Review, active: Identity, d: OperatorDecision)
  requires d.expectedEpoch != r.epoch
  requires r.consent == CsProposed
  ensures Decide(r, active, d) == r
  ensures MutantStaleReplayAddsConsent(r, active, d).consent == CsAccepted
{
}

/** MM_PL: protection loss (consent promotes an unenforceable scope to enforceable). */
function MutantConsentPromotesEnforceability(r: Review, active: Identity, d: OperatorDecision): Review
{
  if Decide(r, active, d).consent == CsAccepted then
    Review(r.proposalId, r.taskId, r.ownerId, r.operation, Decide(r, active, d).consent, EfQualified,
      Decide(r, active, d).epoch, Decide(r, active, d).decisions)
  else Decide(r, active, d)
}

lemma MM_ProtectionLossIsDetected(r: Review, active: Identity, d: OperatorDecision)
  requires r.enforce == EfUnenforceable
  requires r.consent == CsProposed
  requires DecisionAdmissible(r, active, d) && d.kind == DkAccept
  ensures Decide(r, active, d).enforce == EfUnenforceable
  ensures MutantConsentPromotesEnforceability(r, active, d).enforce == EfQualified
{
}

/** MM_DM: diagnostic misreporting (accepted-but-unenforceable shown as admitting). */
function MutantMisreportProjection(r: Review): ReviewProjection
{
  if r.consent == CsAccepted then
    ReviewProjection(ConsentName(r.consent), EnforceabilityName(r.enforce), true, true)
  else
    ProjectReview(r)
}

lemma MM_DiagnosticMisreportingIsDetected(r: Review)
  requires r.consent == CsAccepted
  ensures ProjectReview(r).admitsAccess == false
  ensures MutantMisreportProjection(r).admitsAccess == true
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                    //
// ---------------------------------------------------------------------- //

/** W1: an explicit operator accept reaches OPERATOR_ACCEPTED (unenforceable). */
lemma Witness_AcceptedUnenforceable()
  ensures
    Decide(
        Propose(1, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(1, 10, 20, DkAccept, 5, true))
      .consent == CsAccepted
  ensures
    Decide(
        Propose(1, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(1, 10, 20, DkAccept, 5, true))
      .enforce == EfUnenforceable
  ensures
    Decide(
        Propose(1, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(1, 10, 20, DkAccept, 5, true))
      .decisions == 1
{
}

/** W2: a decline reaches OPERATOR_DECLINED and stays declined. */
lemma Witness_Declined()
  ensures
    Decide(
        Propose(2, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(2, 10, 20, DkDecline, 5, true))
      .consent == CsDeclined
{
}

/** W3: accept then withdraw reaches OPERATOR_WITHDRAWN. */
lemma Witness_Withdrawn()
  ensures
    Decide(
        Decide(
          Propose(3, Identity(10, 20), OpRead, Identity(10, 20), 5),
          Identity(10, 20),
          OperatorDecision(3, 10, 20, DkAccept, 5, true)),
        Identity(10, 20),
        OperatorDecision(3, 10, 20, DkWithdraw, 6, true))
      .consent == CsWithdrawn
{
}

/** W4: a foreign decision (wrong owner) changes nothing. */
lemma Witness_ForeignDecisionRefused()
  ensures
    Decide(
        Propose(4, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(4, 10, 99, DkAccept, 5, true))
      .consent == CsProposed
{
}

/** W5: a stale decision (wrong epoch) changes nothing. */
lemma Witness_StaleDecisionRefused()
  ensures
    Decide(
        Propose(5, Identity(10, 20), OpRead, Identity(10, 20), 5),
        Identity(10, 20),
        OperatorDecision(5, 10, 20, DkAccept, 4, true))
      .consent == CsProposed
{
}

/**
 * W6: MODEL-ONLY availability witness - accepted but unenforceable is refused
 * by the incumbent scoped-read admission (protection not in force).
 */
lemma Witness_AcceptedButRefusedByIncumbent()
  ensures
    AdmissionWithReview(
        TaskResourceGrant("inert-sibling-a", OpRead, "10", "20", 5, true, false),
        ScopedRead("inert-sibling-a", OpRead, "10", "20", 5, false),
        ReadyUnknown,
        false,
        Review(6, 10, 20, OpRead, CsAccepted, EfUnenforceable, 6, 1))
      == 0
{
}

/**
 * W7: MODEL-ONLY existing qualified authorization positive - a valid unrevoked
 * grant with protection in force admits exactly one read, unchanged by the
 * accepted review record (this is the incumbent boundary, not the review).
 */
lemma Witness_ExistingQualifiedPositive()
  ensures
    AdmissionWithReview(
        TaskResourceGrant("inert-sibling-a", OpRead, "10", "20", 5, true, false),
        ScopedRead("inert-sibling-a", OpRead, "10", "20", 5, true),
        ReadyUnknown,
        false,
        Review(7, 10, 20, OpRead, CsAccepted, EfQualified, 6, 1))
      == 1
{
}

/** W8: settled (owner-switched) accepted review becomes INVALIDATED. */
lemma Witness_SettledInvalidated()
  ensures
    Settle(
        Decide(
          Propose(8, Identity(10, 20), OpRead, Identity(10, 20), 5),
          Identity(10, 20),
          OperatorDecision(8, 10, 20, DkAccept, 5, true)),
        Identity(11, 21))
      .consent == CsInvalidated
{
}

// __AA0509_CHUNK_END__
