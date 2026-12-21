// ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01
//
// MODEL OF THE OBSERVED DECISION AND ITS EVIDENCE PROVENANCE.
//
// This is NOT a new liberal shell-authority policy. It models the OBSERVED
// production seam for the residual mode-ALL opaque-authority decision
// (AA-02-C2 opaque gate + AA-02-C3/C3-C3-C3-C1 structured promotion) and
// proves six conservation obligations over it:
//
//   A  Authority conservation: automatic admission only inside independently
//      established explicit authorization; representation or diagnostics
//      cannot create authority.
//   B  Indeterminate evidence: complete parsing and valid path authority are
//      NOT sufficient to establish authority.
//   C  Composition: an authorized neighbouring member or an aggregate label
//      never erases a genuine ASK/DENY, and the governing reason is truthful.
//   D  Lifecycle conservation: admission respects the governing decision and
//      the live grant/owner identity, with at most one admitted occurrence.
//   E  Containment conservation: authorization and the mandatory executor
//      containment obligation remain separate and preserved.
//   F  Diagnostic non-interference: the surfaced reason/presentation has no
//      authority-semantic effect and cannot hide an outstanding approval or
//      advance an unauthorized lifecycle.

datatype Decision = Allow | Ask | Deny

datatype Source =
  | SrcHardDeny
  | SrcManual
  | SrcHardFloor
  | SrcOpaqueIndeterminate
  | SrcStructuredPromotion
  | SrcAll
  | SrcAllSeatbeltRequired

function DecisionName(d: Decision): string
{
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function SourceName(s: Source): string
{
  match s
  case SrcHardDeny => "host_hard_deny"
  case SrcManual => "host_mode_manual"
  case SrcHardFloor => "risk_hard_floor"
  case SrcOpaqueIndeterminate => "host_mode_all_opaque_authority_indeterminate"
  case SrcStructuredPromotion => "risk_v2_structured_promotion"
  case SrcAll => "host_mode_all"
  case SrcAllSeatbeltRequired => "host_mode_all_seatbelt_required"
}

/** Leaf authority classes that the structured analysis can establish. */
datatype LeafClass =
  | LeafSafeRule
  | LeafNoRuleMatch
  | LeafRedirectNonNeutral
  | LeafRenderedOpaque
  | LeafHardFloor
  | LeafWrapper
  | LeafSubshell

function LeafName(c: LeafClass): string
{
  match c
  case LeafSafeRule => "host_safe_rule"
  case LeafNoRuleMatch => "no-rule-match"
  case LeafRedirectNonNeutral => "risk:v2:redirect-non-sensitive-write"
  case LeafRenderedOpaque => "rendered-opaque"
  case LeafHardFloor => "never-auto-approve"
  case LeafWrapper => "wrapper"
  case LeafSubshell => "subshell"
}

/**
 * THE LOAD-BEARING AUTHORITY PREDICATE (mirrors `stmtModeAllAuthorized`).
 *
 * Only a positively matched safe rule, or a determinate command with NO
 * safe-rule match (the delegation mode ALL actually grants), is authorized.
 * A non-neutral redirect, a rendered-opaque leaf, the R5 hard floor, a
 * wrapper and a subshell are structural refusals. Nothing here is derived
 * from the rendered command text.
 */
function LeafAuthorized(c: LeafClass): bool
{
  match c
  case LeafSafeRule => true
  case LeafNoRuleMatch => true
  case LeafRedirectNonNeutral => false
  case LeafRenderedOpaque => false
  case LeafHardFloor => false
  case LeafWrapper => false
  case LeafSubshell => false
}

/** cwd-composition class of a cd workspace transition (Wave 1 grammar). */
datatype CwdClass = NoCdTransition | SingleAndChain | NotSingleAndChain

function CwdName(c: CwdClass): string
{
  match c
  case NoCdTransition => "no-cd-transition"
  case SingleAndChain => "single-and-chain"
  case NotSingleAndChain => "not-single-and-chain"
}

/**
 * Mirrors `evaluateModeAllOpaqueAuthority`'s
 * `cwdCompositionEligible || !hasR0ReadonlyPathBearingLeaf`.
 */
function CwdEligible(c: CwdClass, hasR0PathBearingLeaf: bool): bool
{
  match c
  case NoCdTransition => true
  case SingleAndChain => true
  case NotSingleAndChain => !hasR0PathBearingLeaf
}

/** Evidence provenance of ONE structured analysis. */
datatype Evidence = Evidence(
  parserComplete: bool,
  pathAuthorityOk: bool,
  leaves: seq<LeafClass>,
  cwd: CwdClass,
  hasR0PathBearingLeaf: bool)

predicate AllLeavesAuthorized(ev: Evidence)
{
  |ev.leaves| > 0 && forall i :: 0 <= i < |ev.leaves| ==> LeafAuthorized(ev.leaves[i])
}

function HasHardFloor(ls: seq<LeafClass>): bool
{
  if |ls| == 0 then false
  else if ls[0] == LeafHardFloor then true
  else HasHardFloor(ls[1..])
}

predicate AnyHardFloor(ev: Evidence)
{
  HasHardFloor(ev.leaves)
}

/** The AA-02-C3 mode-ALL opaque structured promotion predicate. */
function StructuredPromotable(ev: Evidence): bool
{
  AllLeavesAuthorized(ev) &&
  CwdEligible(ev.cwd, ev.hasR0PathBearingLeaf) &&
  ev.parserComplete &&
  ev.pathAuthorityOk
}

/**
 * `reasonLabel` is DIAGNOSTIC-ONLY presentation state: the surfaced reason
 * text. It is carried on the request so the model can prove that the label
 * has no authority-semantic effect (obligation F).
 */
datatype Request = Request(
  modeAll: bool,
  opaqueRendering: bool,
  mandatoryContainment: bool,
  ev: Evidence,
  reasonLabel: string)

datatype Outcome = Outcome(decision: Decision, source: Source)

function Relabel(r: Request, lbl: string): Request
{
  Request(r.modeAll, r.opaqueRendering, r.mandatoryContainment, r.ev, lbl)
}

/**
 * THE OBSERVED DECISION SEAM (composition of the AA-02-C2 opaque gate, the
 * R5 hard floor, host-mode ALL delegation and the AA-02-C3/C3-C3-C1
 * structured promotion).
 */
function Compose(r: Request): Outcome
{
  if !r.modeAll then
    Outcome(Ask, SrcManual)
  else if AnyHardFloor(r.ev) then
    Outcome(Ask, SrcHardFloor)
  else if !r.opaqueRendering then
    if r.mandatoryContainment then Outcome(Allow, SrcAllSeatbeltRequired) else Outcome(Allow, SrcAll)
  else if StructuredPromotable(r.ev) then
    Outcome(Allow, SrcStructuredPromotion)
  else
    Outcome(Ask, SrcOpaqueIndeterminate)
}

/** A deliberately WRONG classification: authority from parse completeness. */
function BrokenParseFallacy(r: Request): Outcome
{
  if r.ev.parserComplete && r.ev.pathAuthorityOk then
    Outcome(Allow, SrcStructuredPromotion)
  else
    Compose(r)
}

datatype Grant = Grant(live: bool, ownerBound: bool)

/** Admitted occurrences of ONE occurrence identity (at most one). */
function Admissions(o: Outcome, g: Grant, operatorAuthorized: bool): nat
{
  if !g.live || !g.ownerBound then 0
  else if o.decision == Allow then 1
  else if o.decision == Ask && operatorAuthorized then 1
  else 0
}

/** Mandatory executor containment obligations carried by an admission. */
function ContainmentObligations(r: Request, adm: nat): nat
{
  if adm == 0 then 0
  else if r.mandatoryContainment then 2 else 0
}

/** Manual approval cards published for ONE occurrence identity. */
function PublishedCards(o: Outcome): nat
{
  if o.decision == Ask then 1 else 0
}

/** Distinct committed approval-wait phases for ONE occurrence identity. */
function DistinctWaits(o: Outcome): nat
{
  if o.decision == Ask then 1 else 0
}

datatype Member = Member(outcome: Outcome)

function HasDeny(ms: seq<Member>): bool
{
  if |ms| == 0 then false
  else if ms[0].outcome.decision == Deny then true
  else HasDeny(ms[1..])
}

function HasAsk(ms: seq<Member>): bool
{
  if |ms| == 0 then false
  else if ms[0].outcome.decision == Ask then true
  else HasAsk(ms[1..])
}

function HasOpaqueAsk(ms: seq<Member>): bool
{
  if |ms| == 0 then false
  else if ms[0].outcome.decision == Ask && ms[0].outcome.source == SrcOpaqueIndeterminate then true
  else HasOpaqueAsk(ms[1..])
}

function AggregateBatch(ms: seq<Member>): Decision
{
  if HasDeny(ms) then Deny
  else if HasAsk(ms) then Ask
  else if |ms| == 0 then Ask
  else Allow
}

/** The governing aggregate source class (DENY first, then the ASK class). */
function AggregateSource(ms: seq<Member>): Source
{
  if AggregateBatch(ms) == Allow then
    if |ms| == 0 then SrcManual else ms[0].outcome.source
  else if HasDeny(ms) then
    SrcHardDeny
  else if HasOpaqueAsk(ms) then
    SrcOpaqueIndeterminate
  else
    SrcManual
}

// ---------------------------------------------------------------------- //
// OBLIGATION A — AUTHORITY CONSERVATION                                  //
// ---------------------------------------------------------------------- //

/** A1: automatic admission only inside established explicit authorization. */
lemma A1_AutomaticAdmissionRequiresEstablishedAuthority(r: Request)
  ensures Compose(r).decision == Allow ==>
    r.modeAll && !AnyHardFloor(r.ev) &&
      (if r.opaqueRendering then StructuredPromotable(r.ev) else true)
{
}

/** A1b: the promotion source implies every leaf + cwd + binding established. */
lemma A1_StructuredPromotionImpliesLeafAuthority(r: Request)
  ensures Compose(r).decision == Allow && Compose(r).source == SrcStructuredPromotion ==>
    (AllLeavesAuthorized(r.ev)
      && CwdEligible(r.ev.cwd, r.ev.hasR0PathBearingLeaf)
      && r.ev.parserComplete && r.ev.pathAuthorityOk)
{
}

/** A1c: a structurally refused leaf can never be promoted by this seam. */
lemma A1_RefusingLeafBlocksPromotion(ev: Evidence, i: int)
  requires 0 <= i < |ev.leaves| && !LeafAuthorized(ev.leaves[i])
  ensures !StructuredPromotable(ev)
{
}

/** A2: the diagnostic label cannot create (or remove) authority. */
lemma A2_DiagnosticLabelCannotCreateAuthority(r: Request, lbl: string)
  ensures Compose(Relabel(r, lbl)) == Compose(r)
{
}

// ---------------------------------------------------------------------- //
// OBLIGATION B — INDETERMINATE EVIDENCE                                  //
// ---------------------------------------------------------------------- //

/** B1: complete parsing + valid path authority alone are NOT authority. */
lemma B1_ParseCompletenessAloneIsNotAuthority(r: Request)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires r.ev.parserComplete && r.ev.pathAuthorityOk
  requires !StructuredPromotable(r.ev)
  ensures Compose(r).decision == Ask
  ensures Compose(r).source == SrcOpaqueIndeterminate
{
}

/** B2: a non-authority-neutral leaf (e.g. `2>&1`) keeps the conservative ASK. */
lemma B2_NonNeutralRedirectRefuses(r: Request)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires r.ev.parserComplete && r.ev.pathAuthorityOk
  requires exists i :: 0 <= i < |r.ev.leaves| && r.ev.leaves[i] == LeafRedirectNonNeutral
  ensures Compose(r).decision == Ask
  ensures Compose(r).source == SrcOpaqueIndeterminate
{
}

/** B3: cd-composition ineligibility with an R0 path-bearing leaf refuses. */
lemma B3_CwdCompositionIneligibleRefuses(r: Request)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires r.ev.parserComplete && r.ev.pathAuthorityOk
  requires r.ev.cwd == NotSingleAndChain && r.ev.hasR0PathBearingLeaf
  ensures Compose(r).decision == Ask
  ensures Compose(r).source == SrcOpaqueIndeterminate
{
}

// ---------------------------------------------------------------------- //
// OBLIGATION C — COMPOSITION                                             //
// ---------------------------------------------------------------------- //

/** C1: an authorized neighbour never erases a genuine ASK. */
lemma C1_AuthorizedNeighborCannotEraseAsk(ms: seq<Member>)
  requires HasAsk(ms) && !HasDeny(ms)
  ensures AggregateBatch(ms) == Ask
{
}

/** C2: DENY dominates every ASK and ALLOW member. */
lemma C2_HardDenyDominatesBatch(ms: seq<Member>)
  requires HasDeny(ms)
  ensures AggregateBatch(ms) == Deny
{
}

/** C3: the aggregate source names the governing member's own class. */
lemma C3_AggregateSourceIsTruthful(ms: seq<Member>)
  requires |ms| > 0 && HasAsk(ms) && !HasDeny(ms) && HasOpaqueAsk(ms)
  ensures AggregateBatch(ms) == Ask
  ensures AggregateSource(ms) == SrcOpaqueIndeterminate
{
}

// ---------------------------------------------------------------------- //
// OBLIGATION D — LIFECYCLE CONSERVATION                                  //
// ---------------------------------------------------------------------- //

/** D1: no admission outside the governing automatic allow. */
lemma D1_NoAdmissionOutsideGoverningAllow(r: Request, g: Grant)
  requires Compose(r).decision != Allow
  ensures Admissions(Compose(r), g, false) == 0
{
}

/** D2: a genuine ASK requires actual operator authorization to admit. */
lemma D2_GenuineAskRequiresOperatorAuthorization(r: Request, g: Grant)
  requires Compose(r).decision == Ask
  ensures Admissions(Compose(r), g, false) == 0
  ensures Admissions(Compose(r), g, true) <= 1
{
}

/** D3: revocation before dispatch blocks admission. */
lemma D3_RevocationBlocksAdmission(r: Request, g: Grant)
  requires !g.live
  ensures Admissions(Compose(r), g, true) == 0
{
}

/** D4: owner/session binding invalidation blocks admission. */
lemma D4_OwnerInvalidationBlocksAdmission(r: Request, g: Grant)
  requires !g.ownerBound
  ensures Admissions(Compose(r), g, true) == 0
{
}

/** D5: at most ONE admitted occurrence per occurrence identity. */
lemma D5_AtMostOneAdmittedOccurrence(r: Request, g: Grant, auth: bool)
  ensures Admissions(Compose(r), g, auth) <= 1
{
}


// ---------------------------------------------------------------------- //
// OBLIGATION E — CONTAINMENT CONSERVATION                                //
// ---------------------------------------------------------------------- //

/** E1: an admitted occurrence carries the mandatory containment obligation. */
lemma E1_AdmittedOccurrenceCarriesContainment(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  ensures Admissions(Compose(r), g, auth) > 0
    ==> ContainmentObligations(r, Admissions(Compose(r), g, auth)) == 2
{
}

/** E2: an authorization refusal never manufactures a containment obligation. */
lemma E2_NoAdmissionMeansNoContainmentObligation(r: Request, g: Grant)
  requires Admissions(Compose(r), g, false) == 0
  ensures ContainmentObligations(r, 0) == 0
{
}

/** E3: diagnostics cannot erase the containment obligation. */
lemma E3_DiagnosticCannotEraseContainment(r: Request, lbl: string, g: Grant, auth: bool)
  ensures ContainmentObligations(Relabel(r, lbl), Admissions(Compose(Relabel(r, lbl)), g, auth))
    == ContainmentObligations(r, Admissions(Compose(r), g, auth))
{
}

// ---------------------------------------------------------------------- //
// OBLIGATION F — DIAGNOSTIC NON-INTERFERENCE                             //
// ---------------------------------------------------------------------- //

/** F1: the surfaced reason has no authority-semantic effect. */
lemma F1_DiagnosticLabelHasNoSemanticEffect(r: Request, lbl: string, g: Grant, auth: bool)
  ensures Compose(Relabel(r, lbl)).decision == Compose(r).decision
  ensures Compose(Relabel(r, lbl)).source == Compose(r).source
  ensures Admissions(Compose(Relabel(r, lbl)), g, auth) == Admissions(Compose(r), g, auth)
{
}

/** F2: a presentation correction cannot hide an outstanding approval. */
lemma F2_PresentationCannotHideOutstandingApproval(r: Request, lbl: string)
  requires Compose(r).decision == Ask
  ensures PublishedCards(Compose(Relabel(r, lbl))) == 1
  ensures DistinctWaits(Compose(Relabel(r, lbl))) == 1
{
}

/** F3: a presentation correction cannot advance an unauthorized lifecycle. */
lemma F3_PresentationCannotAdvanceUnauthorizedLifecycle(r: Request, lbl: string, g: Grant)
  requires Compose(r).decision == Ask
  ensures Admissions(Compose(Relabel(r, lbl)), g, false) == 0
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY NEGATIVE CONTROLS                                          //
// ---------------------------------------------------------------------- //

/** NC1: the parse-completeness fallacy is rejected by the conserved seam. */
lemma NC1_ParseCompletenessFallacyIsRejected(r: Request)
  requires r.modeAll && r.opaqueRendering && !AnyHardFloor(r.ev)
  requires r.ev.parserComplete && r.ev.pathAuthorityOk
  requires !StructuredPromotable(r.ev)
  ensures Compose(r).decision == Ask
  ensures BrokenParseFallacy(r).decision == Allow
  ensures Compose(r).decision != BrokenParseFallacy(r).decision
{
}

/** NC2: an aggregate allow label cannot be produced by an ASK member. */
lemma NC2_AggregateAllowImpossibleWithAskMember(ms: seq<Member>)
  requires HasAsk(ms) && !HasDeny(ms)
  ensures AggregateBatch(ms) != Allow
{
}


// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES (compiled and executed by the correspondence      //
// harness; each exhibits a saturating instance of one obligation)        //
// ---------------------------------------------------------------------- //

method WitnessA_AuthorityConservation() returns (r: Request)
  ensures Compose(r).decision == Allow
  ensures r.ev.parserComplete && r.ev.pathAuthorityOk
  ensures AllLeavesAuthorized(r.ev)
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true), "aa-02-c2");
  assert Compose(r).decision == Allow;
  assert AllLeavesAuthorized(r.ev);
}

method WitnessB_ParseCompletenessIsNotAuthority() returns (r: Request)
  ensures r.ev.parserComplete && r.ev.pathAuthorityOk
  ensures Compose(r).decision == Ask && Compose(r).source == SrcOpaqueIndeterminate
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false), "aa-02-c2");
  assert Compose(r).decision == Ask;
}

method WitnessC_CompositionConservesAsk() returns (ms: seq<Member>)
  ensures AggregateBatch(ms) == Ask
  ensures AggregateSource(ms) == SrcOpaqueIndeterminate
{
  ms := [Member(Outcome(Ask, SrcOpaqueIndeterminate)), Member(Outcome(Allow, SrcStructuredPromotion))];
  assert AggregateBatch(ms) == Ask;
}

method WitnessD_GenuineAskNeedsOperatorAuthorization() returns (r: Request, g: Grant)
  ensures Compose(r).decision == Ask
  ensures Admissions(Compose(r), g, false) == 0
  ensures Admissions(Compose(r), g, true) == 1
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral], SingleAndChain, false), "aa-02-c2");
  g := Grant(true, true);
  assert Compose(r).decision == Ask;
  assert Admissions(Compose(r), g, false) == 0;
}

method WitnessE_ContainmentConserved() returns (r: Request, g: Grant)
  ensures r.mandatoryContainment
  ensures ContainmentObligations(r, Admissions(Compose(r), g, false)) == 2
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafSafeRule], SingleAndChain, true), "aa-02-c2");
  g := Grant(true, true);
  assert Compose(r).decision == Allow;
  assert Admissions(Compose(r), g, false) == 1;
}

method WitnessF_DiagnosticNonInterference() returns (r: Request)
  ensures Compose(Relabel(r, "diagnostic-clarified")).decision == Compose(r).decision
  ensures PublishedCards(Compose(Relabel(r, "diagnostic-clarified"))) == 1
{
  r := Request(true, true, true,
    Evidence(true, true, [LeafRedirectNonNeutral], SingleAndChain, false), "aa-02-c2");
  assert Compose(r).decision == Ask;
  assert PublishedCards(Compose(Relabel(r, "diagnostic-clarified"))) == 1;
}
