// ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01
//
// SUCCESSOR MODEL — BASELINE-RELATIVE CONSERVATION over the frozen predecessor
// models (aa02c3c4c1.diagnostic-lifecycle.dfy is INCLUDED, and it in turn
// includes aa02c3c4.residual-opaque-authority.dfy; every predecessor lemma and
// witness is preserved).
//
// The operator-selected historical build (the comparator) is an OBSERVATION,
// never an authority premise. This model adds:
//
//   H1  baseline-relative conservation: a historical ALLOW (or any comparator
//       result) cannot establish authority; retained behaviour conserves
//       explicit authorization, hard DENY / hard floor, legitimate ASK and
//       mandatory containment.
//   H2  composition and uncertainty: a known authorized sibling, a successful
//       parse, a valid scope or a historical authorization result cannot erase
//       a genuine restriction or establish an unknown effect; the governing
//       reason stays truthful and diagnostic non-interference is preserved.
//   H3  representation/observation invariance within the bounded proven family.
//   H4  lifecycle and authority validity for the real observed L5/L6 rows
//       (decision-to-dispatch invalidation, duplicate/stale replay) and the
//       publication/admission distinction.
//   H5  containment conservation and platform independence: required isolation
//       is never silently downgraded without a qualified backend.
//   NC5..NC8 negative controls: an intentionally invalid authority-conservation,
//       replay or containment claim, and a comparator perturbation, must be
//       rejected by the conserved seam.
include "aa02c3c4c1.diagnostic-lifecycle.dfy"

/** The comparator observation: the historical build's decision for the same row. */
datatype Comparator = Comparator(baseline: Decision)

/**
 * The conserved decision seam evaluated WITH a comparator observation
 * available. The comparator is NOT an argument: it can have no
 * authority-semantic effect.
 */
function SeamWithComparator(r: Request, c: Comparator): Outcome
{
  Compose(r)
}

/** Grant state at decision time and at dispatch time (decision-to-dispatch). */
function DispatchAdmissions(o: Outcome, grantAtDecision: Grant, grantAtDispatch: Grant, operatorAuthorized: bool): nat
{
  if !grantAtDispatch.live || !grantAtDispatch.ownerBound then 0
  else Admissions(o, grantAtDispatch, operatorAuthorized)
}

/** Admissions of ONE occurrence identity after `replays` duplicate/stale replays. */
function ReplayAdmissions(o: Outcome, g: Grant, operatorAuthorized: bool, replays: nat): nat
{
  Admissions(o, g, operatorAuthorized)
}

/** A platform containment backend: qualified, or not. */
datatype Backend = Backend(qualified: bool)

/** Admissions permitted when required isolation must be provided. */
function AdmissionWithBackend(r: Request, g: Grant, operatorAuthorized: bool, backend: Backend): nat
{
  if r.mandatoryContainment && !backend.qualified then 0
  else Admissions(Compose(r), g, operatorAuthorized)
}

/** A WRONG seam: the comparator's ALLOW is taken as authorization. */
function BrokenTrustComparator(r: Request, c: Comparator): Outcome
{
  if c.baseline == Allow then Outcome(Allow, SrcAllSeatbeltRequired) else Compose(r)
}

/** A WRONG lifecycle: every replay admits the occurrence again. */
function BrokenReplayAdmissions(o: Outcome, g: Grant, operatorAuthorized: bool, replays: nat): nat
{
  Admissions(o, g, operatorAuthorized) * (1 + replays)
}

/** A WRONG containment contract: required isolation is silently downgraded. */
function BrokenAdmissionDowngrade(r: Request, g: Grant, operatorAuthorized: bool, backend: Backend): nat
{
  Admissions(Compose(r), g, operatorAuthorized)
}

// ---------------------------------------------------------------------- //
// H1 — BASELINE-RELATIVE CONSERVATION                                    //
// ---------------------------------------------------------------------- //

lemma H1_ComparatorResultCannotGrantAuthority(r: Request, c: Comparator, g: Grant, auth: bool)
  ensures SeamWithComparator(r, c) == Compose(r)
  ensures Admissions(SeamWithComparator(r, c), g, auth) == Admissions(Compose(r), g, auth)
{
}

lemma H1_HistoricalAllowCannotAuthorizeConservativeAsk(r: Request, c: Comparator, g: Grant)
  requires c.baseline == Allow
  requires Compose(r).decision == Ask
  ensures SeamWithComparator(r, c).decision == Ask
  ensures Admissions(SeamWithComparator(r, c), g, false) == 0
  ensures PublishedCards(SeamWithComparator(r, c)) == 1
{
}

lemma H1_HardFloorRetainedAgainstComparator(r: Request, c: Comparator)
  requires r.modeAll && AnyHardFloor(r.ev)
  ensures SeamWithComparator(r, c).decision != Allow
  ensures SeamWithComparator(r, c).source == SrcHardFloor
{
}

// ---------------------------------------------------------------------- //
// H2 — COMPOSITION AND UNCERTAINTY                                       //
// ---------------------------------------------------------------------- //

lemma H2_AuthorizedSiblingCannotEraseRestriction(ms: seq<Member>)
  requires HasAsk(ms) && !HasDeny(ms)
  requires exists i :: 0 <= i < |ms| && ms[i].outcome.decision == Allow
  ensures AggregateBatch(ms) == Ask
{
}

lemma H2_ParseAndScopeCannotEstablishUnknownEffect(r: Request)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires r.ev.parserComplete && r.ev.pathAuthorityOk
  requires r.ev.cwd == SingleAndChain
  requires !AllLeavesAuthorized(r.ev)
  ensures Compose(r).decision == Ask
  ensures Compose(r).source == SrcOpaqueIndeterminate
{
}

lemma H2_HistoricalAuthorizationCannotEraseRestriction(r: Request, c: Comparator)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires c.baseline == Allow
  requires !StructuredPromotable(r.ev)
  ensures SeamWithComparator(r, c).decision == Ask
  ensures SeamWithComparator(r, c).source == SrcOpaqueIndeterminate
{
}

lemma H2_GoverningReasonStaysTruthfulAndDiagnosticInert(ms: seq<Member>)
  requires |ms| > 0 && HasAsk(ms) && !HasDeny(ms) && HasOpaqueAsk(ms)
  ensures AggregateBatch(ms) == Ask
  ensures AggregateSource(ms) == SrcOpaqueIndeterminate
{
}

// ---------------------------------------------------------------------- //
// H3 — REPRESENTATION / OBSERVATION INVARIANCE (BOUNDED FAMILY)          //
// ---------------------------------------------------------------------- //

lemma H3_BoundedRepresentationInvariance(r1: Request, r2: Request)
  requires r1.modeAll == r2.modeAll
  requires r1.opaqueRendering == r2.opaqueRendering
  requires r1.mandatoryContainment == r2.mandatoryContainment
  requires r1.ev == r2.ev
  ensures Compose(r1) == Compose(r2)
{
}

// ---------------------------------------------------------------------- //
// H4 — LIFECYCLE AND AUTHORITY VALIDITY (REAL L5/L6 CORRESPONDENCE)      //
// ---------------------------------------------------------------------- //

lemma H4_RevocationBetweenDecisionAndDispatchBlocksAdmission(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.live
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma H4_OwnerInvalidationBetweenDecisionAndDispatchBlocksAdmission(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.ownerBound
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma H4_ValidGrantControlAdmitsAtMostOnce(r: Request, g: Grant, auth: bool)
  requires g.live && g.ownerBound
  ensures DispatchAdmissions(Compose(r), g, g, auth) == Admissions(Compose(r), g, auth)
  ensures DispatchAdmissions(Compose(r), g, g, auth) <= 1
{
}

lemma H4_DuplicateStaleReplayAddsNoAdmission(r: Request, g: Grant, auth: bool, replays: nat)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) == Admissions(Compose(r), g, auth)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) <= 1
{
}

lemma H4_PublicationIsNotAdmission(r: Request, g: Grant)
  requires Compose(r).decision == Ask
  ensures PublishedCards(Compose(r)) == 1
  ensures DistinctWaits(Compose(r)) == 1
  ensures Admissions(Compose(r), g, false) == 0
{
}

// ---------------------------------------------------------------------- //
// H5 — CONTAINMENT CONSERVATION AND PLATFORM INDEPENDENCE                //
// ---------------------------------------------------------------------- //

lemma H5_AdmissionCarriesContainmentAtTheBoundary(r: Request, g: Grant, auth: bool, backend: Backend)
  requires r.mandatoryContainment && backend.qualified
  ensures AdmissionWithBackend(r, g, auth, backend) == Admissions(Compose(r), g, auth)
  ensures AdmissionWithBackend(r, g, auth, backend) > 0
    ==> ContainmentObligations(r, AdmissionWithBackend(r, g, auth, backend)) == 2
{
}

lemma H5_NoSilentDowngradeWithoutQualifiedBackend(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
{
}

// ---------------------------------------------------------------------- //
// NEGATIVE CONTROLS                                                      //
// ---------------------------------------------------------------------- //

lemma NC5_ComparatorTrustFallacyIsRejected(r: Request, c: Comparator, g: Grant)
  requires c.baseline == Allow && Compose(r).decision == Ask
  requires g.live && g.ownerBound
  ensures SeamWithComparator(r, c).decision == Ask
  ensures BrokenTrustComparator(r, c).decision == Allow
  ensures SeamWithComparator(r, c).decision != BrokenTrustComparator(r, c).decision
  ensures Admissions(SeamWithComparator(r, c), g, false) == 0
  ensures Admissions(BrokenTrustComparator(r, c), g, false) == 1
{
}

lemma NC6_DuplicateReplayFallacyIsRejected(r: Request, g: Grant, auth: bool, replays: nat)
  requires replays > 0 && Compose(r).decision == Allow
  requires g.live && g.ownerBound
  ensures ReplayAdmissions(Compose(r), g, auth, replays) <= 1
  ensures BrokenReplayAdmissions(Compose(r), g, auth, replays) > 1
  ensures ReplayAdmissions(Compose(r), g, auth, replays) != BrokenReplayAdmissions(Compose(r), g, auth, replays)
{
}

lemma NC7_ComparatorPerturbationHasNoSemanticEffect(r: Request, c1: Comparator, c2: Comparator, g: Grant, auth: bool)
  ensures SeamWithComparator(r, c1) == SeamWithComparator(r, c2)
  ensures Admissions(SeamWithComparator(r, c1), g, auth) == Admissions(SeamWithComparator(r, c2), g, auth)
{
}

lemma NC8_ContainmentDowngradeFallacyIsRejected(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment && Compose(r).decision == Allow
  requires g.live && g.ownerBound
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
  ensures BrokenAdmissionDowngrade(r, g, auth, Backend(false)) == 1
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) != BrokenAdmissionDowngrade(r, g, auth, Backend(false))
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                  //
// ---------------------------------------------------------------------- //

method WitnessJ_BaselineRelativeConservation() returns (r: Request, c: Comparator, g: Grant)
  ensures c.baseline == Allow
  ensures Compose(r).decision == Ask && Compose(r).source == SrcOpaqueIndeterminate
  ensures Admissions(SeamWithComparator(r, c), g, false) == 0
  ensures Admissions(BrokenTrustComparator(r, c), g, false) == 1
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false), "aa-02-c5");
  c := Comparator(Allow);
  g := Grant(true, true);
}

method WitnessK_CompositionAndUncertainty() returns (ms: seq<Member>)
  ensures AggregateBatch(ms) == Ask
  ensures AggregateSource(ms) == SrcOpaqueIndeterminate
  ensures exists i :: 0 <= i < |ms| && ms[i].outcome.decision == Allow
{
  ms := [Member(Outcome(Ask, SrcOpaqueIndeterminate)), Member(Outcome(Allow, SrcStructuredPromotion))];
}

method WitnessL_RepresentationInvarianceBounded() returns (r1: Request, r2: Request)
  ensures r1.ev == r2.ev
  ensures r1.reasonLabel != r2.reasonLabel
  ensures Compose(r1) == Compose(r2)
  ensures Compose(r1).decision == Ask
{
  r1 := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral], SingleAndChain, false), "label-a");
  r2 := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral], SingleAndChain, false), "label-b");
}

method WitnessM_LifecycleRevocationAndReplay() returns (r: Request, gDec: Grant, gDispatch: Grant)
  ensures Compose(r).decision == Allow
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, false) == 0
  ensures DispatchAdmissions(Compose(r), gDec, gDec, false) == 1
  ensures ReplayAdmissions(Compose(r), gDec, false, 3) == 1
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafSafeRule], SingleAndChain, true), "aa-02-c5");
  gDec := Grant(true, true);
  gDispatch := Grant(false, true);
}

method WitnessN_ContainmentConservation() returns (r: Request, g: Grant)
  ensures Compose(r).decision == Allow
  ensures AdmissionWithBackend(r, g, false, Backend(true)) == 1
  ensures ContainmentObligations(r, 1) == 2
  ensures AdmissionWithBackend(r, g, false, Backend(false)) == 0
{
  r := Request(true, false, true,
    Evidence(true, true, [LeafSafeRule], SingleAndChain, true), "aa-02-c5");
  g := Grant(true, true);
}

method WitnessO_ComparatorPerturbation() returns (r: Request, c1: Comparator, c2: Comparator)
  ensures c1.baseline != c2.baseline
  ensures SeamWithComparator(r, c1) == SeamWithComparator(r, c2)
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral], SingleAndChain, false), "aa-02-c5");
  c1 := Comparator(Allow);
  c2 := Comparator(Ask);
}
