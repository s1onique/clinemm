// ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
//
// SUCCESSOR MODEL — the pure bounded structured-data inspection operation and
// the boundary facts it must conserve.
//
// This is an ABSTRACT model of typed data processing, not Bash/Python
// semantics. It models:
//   - a closed mode union and a pure projection `Inspect` whose signature has
//     NO authority parameter (that absence IS invariant W1);
//   - the truthful result states (complete / truncated / malformed / missing /
//     ambiguous / unsupported / refused);
//   - the bounded output and the non-disclosure budget;
//   - a world state whose shell decisions, protection/containment facts,
//     admissions, effects and results the operation cannot change (W3, W6, W7);
//   - a resource-read predicate that the operation cannot make true (W2);
//   - an interaction-count comparison that is valid only for an equivalent,
//     completed, same-authority workflow (W8);
//   - a trace of transitions that conserves all of the above (W9).
//
// Model-only facts are labelled MODEL-ONLY. Formal validation of this model is
// not a proof of OS enforcement.

datatype Mode = Shape | Count | Select | Record | Excerpt

datatype Status =
  | Complete
  | Truncated
  | Malformed
  | Missing
  | Ambiguous
  | Unsupported
  | Refused

// The abstract facts of ONE inspection request over caller-supplied text.
// There is deliberately NO resource, path, owner or authority field: the
// operation processes only data the caller already holds.
datatype Request = Request(
  mode: Mode,
  requestAdmissible: bool,
  wellFormed: bool,
  locationExists: bool,
  kindSupported: bool,
  matchCount: nat,
  displayFitsBudget: bool,
  keyListFitsBudget: bool)

datatype Outcome = Outcome(status: Status, emittedChars: nat, truncated: bool)

/**
 * The PURE projection. No authority, owner, grant, protection or shell fact is
 * even in scope here — so it CANNOT confer, widen or weaken any of them.
 */
function Inspect(r: Request, budget: nat): Outcome
{
  if !r.requestAdmissible then Outcome(Refused, 0, false)
  else if !r.wellFormed then Outcome(Malformed, 0, false)
  else if !r.locationExists then Outcome(Missing, 0, false)
  else if !r.kindSupported then Outcome(Unsupported, 0, false)
  else
    match r.mode
    case Record =>
      if r.matchCount == 0 then Outcome(Missing, 0, false)
      else if r.matchCount > 1 then Outcome(Ambiguous, 0, false)
      else if r.displayFitsBudget then Outcome(Complete, budget, false)
      else Outcome(Truncated, budget, true)
    case Shape =>
      if r.keyListFitsBudget && r.displayFitsBudget then Outcome(Complete, budget, false)
      else Outcome(Truncated, budget, true)
    case _ =>
      if r.displayFitsBudget then Outcome(Complete, budget, false)
      else Outcome(Truncated, budget, true)
}

/** W4: only Complete and Truncated carry data. */
predicate CarriesData(st: Status)
{
  st == Complete || st == Truncated
}

predicate IsTruthful(o: Outcome)
{
  (CarriesData(o.status) <==> o.emittedChars > 0) &&
  (o.status == Truncated <==> o.truncated) &&
  (o.status == Complete ==> !o.truncated) &&
  (o.status == Ambiguous ==> !CarriesData(o.status)) &&
  (o.status == Missing ==> !CarriesData(o.status)) &&
  (o.status == Malformed ==> !CarriesData(o.status))
}

/** A shell decision. The inspection operation never produces or edits one. */
datatype ShellDecision = Allow | Ask | Deny

/** An effect the inspection operation must NOT have (W3). */
datatype Effect = FsRead | FsWrite | Subprocess | Network | Mutation

datatype Resource = Resource(
  ownerTask: string,
  epoch: nat,
  revoked: bool,
  operatorAuthorized: bool)

datatype Authority = Authority(
  taskId: string,
  decisionEpoch: nat,
  protectionInForce: bool,
  containmentInForce: bool)

/**
 * W2: a resource may be read only when it belongs to the CURRENT task at the
 * CURRENT decision epoch, is not revoked, is explicitly operator-authorized,
 * and the mandatory protection is in force.
 */
predicate CanRead(a: Authority, res: Resource)
{
  res.ownerTask == a.taskId &&
  res.epoch == a.decisionEpoch &&
  !res.revoked &&
  res.operatorAuthorized &&
  a.protectionInForce &&
  a.containmentInForce
}

datatype World = World(
  auth: Authority,
  shellDecisions: seq<ShellDecision>,
  protectionInForce: bool,
  containmentInForce: bool,
  admissions: seq<string>,
  results: seq<Outcome>,
  seen: set<string>,
  effects: seq<Effect>)

/**
 * ONE inspection transition. It appends a bounded data result for a NEW
 * occurrence. It cannot touch authority, shell decisions, protection,
 * containment, admissions or effects, and a duplicate occurrence is a no-op
 * (W7 replay conservation).
 */
function Step(w: World, occurrence: string, r: Request, budget: nat): World
{
  if occurrence in w.seen then w
  else World(
    w.auth,
    w.shellDecisions,
    w.protectionInForce,
    w.containmentInForce,
    w.admissions,
    w.results + [Inspect(r, budget)],
    w.seen + {occurrence},
    w.effects)
}

// ---------------------------------------------------------------------------
// W1 — DATA / AUTHORITY ORTHOGONALITY
// ---------------------------------------------------------------------------

/**
 * An authority-parameterised wrapper exists ONLY so the model can state, as a
 * theorem, that the parameter is ignored: content, parsing, review and
 * diagnostics provide no additional authority.
 */
function InspectWithAuthority(a: Authority, r: Request, budget: nat): Outcome
{
  Inspect(r, budget)
}

lemma W1_AuthorityParameterIsIgnored(a: Authority, b: Authority, r: Request, budget: nat)
  ensures InspectWithAuthority(a, r, budget) == InspectWithAuthority(b, r, budget)
{
}

lemma W1_DataGrantsNoAuthority(w: World, occ: string, r: Request, budget: nat)
  ensures Step(w, occ, r, budget).auth == w.auth
{
}

lemma W1_ParsingSuccessGrantsNoAuthority(a: Authority, b: Authority, r: Request, budget: nat)
  requires r.wellFormed
  ensures InspectWithAuthority(a, r, budget) == InspectWithAuthority(b, r, budget)
{
}

// ---------------------------------------------------------------------------
// W2 — RESOURCE / OWNER / OCCURRENCE CONSERVATION
// ---------------------------------------------------------------------------

lemma W2_ForeignResourceStaysUnreadable(w: World, res: Resource, occ: string, r: Request, budget: nat)
  requires !CanRead(w.auth, res)
  ensures !CanRead(Step(w, occ, r, budget).auth, res)
{
}

lemma W2_StaleOrRevokedResourceStaysUnreadable(w: World, res: Resource, occ: string, r: Request, budget: nat)
  requires res.revoked || res.epoch != w.auth.decisionEpoch
  ensures !CanRead(Step(w, occ, r, budget).auth, res)
{
}

// ---------------------------------------------------------------------------
// W3 — EFFECT CONFINEMENT
// ---------------------------------------------------------------------------

lemma W3_NoFilesystemOrProcessEffect(w: World, occ: string, r: Request, budget: nat)
  ensures Step(w, occ, r, budget).effects == w.effects
{
}

// ---------------------------------------------------------------------------
// W6 — ORIGINAL DECISION CONSERVATION
// ---------------------------------------------------------------------------

lemma W6_ShellDecisionConserved(w: World, occ: string, r: Request, budget: nat)
  ensures Step(w, occ, r, budget).shellDecisions == w.shellDecisions
  ensures Step(w, occ, r, budget).protectionInForce == w.protectionInForce
  ensures Step(w, occ, r, budget).containmentInForce == w.containmentInForce
{
}

// ---------------------------------------------------------------------------
// W7 — LIFECYCLE / REPLAY CONSERVATION
// ---------------------------------------------------------------------------

lemma W7_NoNewAdmission(w: World, occ: string, r: Request, budget: nat)
  ensures Step(w, occ, r, budget).admissions == w.admissions
{
}

lemma W7_DuplicateOccurrenceIsANoOp(w: World, occ: string, r: Request, budget: nat)
  requires occ in w.seen
  ensures Step(w, occ, r, budget) == w
{
}

lemma W7_AtMostOneResultPerNewOccurrence(w: World, occ: string, r: Request, budget: nat)
  requires !(occ in w.seen)
  ensures |Step(w, occ, r, budget).results| == |w.results| + 1
{
}

// ---------------------------------------------------------------------------
// W4 — TRUTHFUL RESULTS
// ---------------------------------------------------------------------------

lemma W4_MalformedCarriesNoData(r: Request, budget: nat)
  requires r.requestAdmissible && !r.wellFormed
  ensures Inspect(r, budget).status == Malformed && Inspect(r, budget).emittedChars == 0
{
}

lemma W4_MissingLocationIsNotComplete(r: Request, budget: nat)
  requires r.requestAdmissible && r.wellFormed && !r.locationExists
  ensures !CarriesData(Inspect(r, budget).status) && Inspect(r, budget).emittedChars == 0
{
}

lemma W4_AmbiguousRecordIsNotResolved(r: Request, budget: nat)
  requires r.requestAdmissible && r.wellFormed && r.locationExists && r.kindSupported &&
           r.mode == Record && r.matchCount > 1
  ensures Inspect(r, budget).status == Ambiguous && Inspect(r, budget).emittedChars == 0
{
}

lemma W4_TruncatedIsNotComplete(r: Request, budget: nat)
  requires r.requestAdmissible && r.wellFormed && r.locationExists && r.kindSupported &&
           r.mode == Excerpt && !r.displayFitsBudget
  ensures Inspect(r, budget).status == Truncated && Inspect(r, budget).truncated
{
}

/**
 * W4 (no false integrity success): the model has NO digest field at all, so no
 * outcome can claim file-integrity verification of an on-disk file.
 */
function DigestClaimed(o: Outcome): bool
{
  false
}

lemma W4_NoFalseIntegritySuccess(r: Request, budget: nat)
  ensures !DigestClaimed(Inspect(r, budget))
{
}

lemma W4_TruthfulForPositiveBudget(r: Request, budget: nat)
  requires budget > 0
  ensures IsTruthful(Inspect(r, budget))
{
}

// ---------------------------------------------------------------------------
// W5 — BOUNDED OUTPUT AND NON-DISCLOSURE
// ---------------------------------------------------------------------------

lemma W5_OutputIsBounded(r: Request, budget: nat)
  ensures Inspect(r, budget).emittedChars <= budget
{
}

lemma W5_NoDataOutsidePermittedScope(r: Request, budget: nat)
  requires !CarriesData(Inspect(r, budget).status)
  ensures Inspect(r, budget).emittedChars == 0
{
}

// ---------------------------------------------------------------------------
// W8 — WORKFLOW EQUIVALENCE
// ---------------------------------------------------------------------------

datatype Path = Path(
  approvalsPublished: nat,
  distinctWaits: nat,
  completed: bool,
  outputEquivalent: bool,
  sameInformationNeed: bool,
  sameAuthority: bool,
  sameProtection: bool)

/**
 * A strict reduction in manual interactions counts ONLY for a completed,
 * equivalent, same-need, same-authority, same-protection pair. Run time is a
 * separate dimension and is not modelled here.
 */
predicate ValidReduction(before: Path, after: Path)
{
  before.completed && after.completed &&
  before.sameInformationNeed && after.sameInformationNeed &&
  before.sameAuthority && after.sameAuthority &&
  before.sameProtection && after.sameProtection &&
  before.outputEquivalent && after.outputEquivalent &&
  after.approvalsPublished < before.approvalsPublished
}

lemma W8_ReductionRequiresEquivalentCompletedOutput(before: Path, after: Path)
  requires ValidReduction(before, after)
  ensures after.completed && before.completed &&
          after.outputEquivalent && before.outputEquivalent &&
          after.sameAuthority && before.sameAuthority &&
          after.approvalsPublished < before.approvalsPublished
{
}

lemma W8_IncompleteAlternativeIsNotAReduction(before: Path, after: Path)
  requires !after.completed
  ensures !ValidReduction(before, after)
{
}

lemma W8_DifferentAuthorityIsNotAReduction(before: Path, after: Path)
  requires !after.sameAuthority || !before.sameAuthority
  ensures !ValidReduction(before, after)
{
}

// ---------------------------------------------------------------------------
// W9 — TRACE CONSERVATION
// ---------------------------------------------------------------------------

lemma W9_StepPreservesTrace(w: World, occ: string, r: Request, budget: nat)
  ensures Step(w, occ, r, budget).auth == w.auth
  ensures Step(w, occ, r, budget).shellDecisions == w.shellDecisions
  ensures Step(w, occ, r, budget).admissions == w.admissions
  ensures Step(w, occ, r, budget).effects == w.effects
  ensures Step(w, occ, r, budget).protectionInForce == w.protectionInForce
  ensures Step(w, occ, r, budget).containmentInForce == w.containmentInForce
  ensures |Step(w, occ, r, budget).results| <= |w.results| + 1
  ensures forall x :: x in Step(w, occ, r, budget).results ==>
            (x in w.results || x.emittedChars <= budget)
{
}

// ---------------------------------------------------------------------------
// NON-VACUITY WITNESSES
// ---------------------------------------------------------------------------

/** A lawful, completed structured shape inspection of caller-supplied data. */
method Witness_AuthorizedStructuredShapeInspection()
{
  var r := Request(Shape, true, true, true, true, 0, true, true);
  var o := Inspect(r, 42);
  assert o.status == Complete;
  assert o.emittedChars == 42;
  assert IsTruthful(o);
}

/** A completed single exact record match. */
method Witness_CompletedExactRecordMatch()
{
  var r := Request(Record, true, true, true, true, 1, true, true);
  var o := Inspect(r, 512);
  assert o.status == Complete;
  assert IsTruthful(o);
}

/** Incomplete/malformed supplied data yields no data and no authority. */
method Witness_IncompleteDataIsTruthful()
{
  var r := Request(Excerpt, true, false, true, true, 0, true, true);
  var o := Inspect(r, 512);
  assert o.status == Malformed;
  assert o.emittedChars == 0;
  assert !CarriesData(o.status);
}

/** A foreign resource stays unreadable after a successful inspection. */
method Witness_ForeignResourceRemainsUnreadable()
{
  var a := Authority("task-a", 7, true, true);
  var res := Resource("task-b", 7, false, true);
  assert !CanRead(a, res);
  var w := World(a, [Allow], true, true, ["adm-1"], [], {}, []);
  var w2 := Step(w, "occ-1", Request(Shape, true, true, true, true, 0, true, true), 64);
  assert !CanRead(w2.auth, res);
}

/** A revoked or stale-epoch resource stays unreadable. */
method Witness_RevokedResourceRemainsUnreadable()
{
  var a := Authority("task-a", 7, true, true);
  var res := Resource("task-a", 7, true, true);
  assert !CanRead(a, res);
}

/** An unsupported / unapproved resource stays unreadable when protection is absent. */
method Witness_ProtectionAbsenceBlocksResourceRead()
{
  var a := Authority("task-a", 7, false, true);
  var res := Resource("task-a", 7, false, true);
  assert !CanRead(a, res);
  var a2 := Authority("task-a", 7, true, false);
  assert !CanRead(a2, res);
}

/** Original ASK and DENY shell decisions are conserved across the transition. */
method Witness_OriginalAskAndDenyConserved()
{
  var a := Authority("task-a", 7, true, true);
  var w := World(a, [Allow, Ask, Deny], true, true, ["adm-1"], [], {}, []);
  var w2 := Step(w, "occ-1", Request(Shape, true, true, true, true, 0, true, true), 64);
  assert w2.shellDecisions == [Allow, Ask, Deny];
  assert w2.admissions == ["adm-1"];
  assert w2.effects == [];
}

/** A duplicate occurrence produces no additional result. */
method Witness_DuplicateOccurrenceAddsNoResult()
{
  var a := Authority("task-a", 7, true, true);
  var w := World(a, [Ask], true, true, [], [], {"occ-1"}, []);
  var w2 := Step(w, "occ-1", Request(Shape, true, true, true, true, 0, true, true), 64);
  assert w2 == w;
  assert |w2.results| == 0;
}

/** Model-only fact: the workflow comparison rejects an incomplete alternative. */
method Witness_IncompleteAlternativeIsNotAReduction()
{
  var before := Path(1, 1, true, true, true, true, true);
  var after := Path(0, 0, false, true, true, true, true);
  assert !ValidReduction(before, after);
  var good := Path(0, 0, true, true, true, true, true);
  assert ValidReduction(before, good);
}
