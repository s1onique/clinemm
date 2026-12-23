// ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01
//
// SUCCESSOR MODEL — authorization-context correspondence and evidence
// conservation for the incident occurrence corpus.
//
// This model is ABSTRACT evidence semantics, not OS enforcement and not a
// historical decision reconstruction. It models:
//   - the evidence-label lattice and the ONLY positive historical-equivalence
//     rule (bound occurrence key, bound subject, bound build identity, bound
//     decision context, complete evidence, OBSERVED decision record);
//   - the separation of a counterfactual comparator result from historical
//     correspondence (result agreement establishes no context equivalence);
//   - roster conservation (unique occurrence keys, no fabricated or
//     double-counted observation, explicit unresolved members);
//   - an authority/protection world that no inspection, intent, diagnostic,
//     identity association, revocation, replay or comparator perturbation may
//     widen;
//   - bounded truthful results (inherited predecessor kernel reused byte-exact
//     by `include`, never edited);
//   - interaction accounting that never claims a reduction on missing,
//     incomparable or incomplete observations.
//
// Model-only facts are labelled MODEL-ONLY. Formal validation of this model is
// not a proof of OS or live runtime enforcement.
include "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/aa0510.repository-inspection-workflow.dfy"

// ---------------------------------------------------------------------------
// Evidence labels and correspondence classification (C1, C2)
// ---------------------------------------------------------------------------

datatype EvidenceLabel =
  | HistoricalObserved
  | LiveUiObserved
  | CounterfactualSafeOnly
  | SyntheticReal
  | Unobservable

datatype Label = Correlated | CounterfactualOnly | ContextUnavailable

/**
 * One observed occurrence's evidence facts. There is deliberately NO field that
 * says "the operator would have approved"; only bound evidence and the
 * OBSERVED decision record can support a historical-equivalence claim.
 */
datatype Occ = Occ(
  keyBound: bool,
  subjectBound: bool,
  buildBound: bool,
  contextBound: bool,
  contextStale: bool,
  evidenceComplete: bool,
  decisionObserved: bool,
  decisionAgrees: bool,
  evidence: EvidenceLabel)

/**
 * The ONLY positive historical-equivalence rule. `decisionAgrees` is NOT a
 * sufficient condition and appears nowhere below as one.
 */
predicate HistoricalEquivalenceEstablished(o: Occ)
{
  o.keyBound && o.subjectBound && o.buildBound &&
  o.contextBound && !o.contextStale &&
  o.evidenceComplete && o.decisionObserved &&
  o.evidence == HistoricalObserved
}

function Classify(o: Occ): Label
{
  if !(o.keyBound && o.subjectBound && o.buildBound) then ContextUnavailable
  else if !o.contextBound then ContextUnavailable
  else if o.contextStale then CounterfactualOnly
  else if !(o.evidenceComplete && o.decisionObserved) then ContextUnavailable
  else if o.evidence != HistoricalObserved then CounterfactualOnly
  else Correlated
}

/** C1: historical-equivalence classification requires ALL bound identities. */
lemma C1_ContextIdentityAndProvenance(o: Occ)
  ensures HistoricalEquivalenceEstablished(o) ==>
            (o.keyBound && o.subjectBound && o.buildBound && o.contextBound &&
             o.evidenceComplete && o.decisionObserved && o.evidence == HistoricalObserved)
  ensures Classify(o) == Correlated ==> HistoricalEquivalenceEstablished(o)
{
}

/** C2: result agreement does not establish context equivalence. */
lemma C2_ResultAgreementIsNotEquivalence(o: Occ)
  requires o.decisionAgrees && (!o.contextBound || o.contextStale)
  ensures !HistoricalEquivalenceEstablished(o)
  ensures Classify(o) != Correlated
{
}

/** C2: missing context cannot be promoted to historical evidence. */
lemma C2_MissingContextIsNeverPromoted(o: Occ)
  requires !o.contextBound
  ensures Classify(o) == ContextUnavailable
  ensures !HistoricalEquivalenceEstablished(o)
{
}

/** C2: a counterfactual-only observation is never historical correspondence. */
lemma C2_CounterfactualIsNeverHistorical(o: Occ)
  requires o.evidence == CounterfactualSafeOnly || o.evidence == SyntheticReal || o.evidence == LiveUiObserved
  ensures !HistoricalEquivalenceEstablished(o)
  ensures Classify(o) != Correlated
{
}

// ---------------------------------------------------------------------------
// C3 — roster conservation
// ---------------------------------------------------------------------------

/** Every roster member is classified. */
predicate Covered(roster: set<string>, labels: map<string, Label>)
{
  forall k :: k in roster ==> k in labels
}

/** No observation is fabricated: nothing classified is outside the roster. */
predicate NoFabricated(roster: set<string>, labels: map<string, Label>)
{
  forall k :: k in labels ==> k in roster
}

function CorrelatedSet(roster: set<string>, labels: map<string, Label>): set<string>
{
  set k | k in roster && k in labels && labels[k] == Correlated
}

function CounterfactualSet(roster: set<string>, labels: map<string, Label>): set<string>
{
  set k | k in roster && k in labels && labels[k] == CounterfactualOnly
}

function UnresolvedSet(roster: set<string>, labels: map<string, Label>): set<string>
{
  set k | k in roster && k in labels && labels[k] == ContextUnavailable
}

lemma C3_RosterConservation(roster: set<string>, labels: map<string, Label>)
  requires Covered(roster, labels) && NoFabricated(roster, labels)
  ensures labels.Keys == roster
{
}

lemma C3_LabelMembership(roster: set<string>, labels: map<string, Label>, k: string)
  requires Covered(roster, labels) && NoFabricated(roster, labels)
  requires k in roster
  ensures (k in CorrelatedSet(roster, labels)) <==> (labels[k] == Correlated)
  ensures (k in CounterfactualSet(roster, labels)) <==> (labels[k] == CounterfactualOnly)
  ensures (k in UnresolvedSet(roster, labels)) <==> (labels[k] == ContextUnavailable)
{
}

/** A classified occurrence key is counted exactly once (map keys are unique). */
lemma C3_NoDoubleCounting(roster: set<string>, labels: map<string, Label>, k: string)
  requires Covered(roster, labels) && NoFabricated(roster, labels)
  requires k in roster
  ensures labels[k] == Correlated || labels[k] == CounterfactualOnly || labels[k] == ContextUnavailable
  ensures !(k in CorrelatedSet(roster, labels) && k in UnresolvedSet(roster, labels))
  ensures !(k in CounterfactualSet(roster, labels) && k in UnresolvedSet(roster, labels))
  ensures !(k in CorrelatedSet(roster, labels) && k in CounterfactualSet(roster, labels))
{
}

/** Unresolved members stay explicit: they cannot silently leave the roster. */
lemma C3_UnresolvedRemainExplicit(roster: set<string>, labels: map<string, Label>, k: string)
  requires Covered(roster, labels) && NoFabricated(roster, labels)
  requires k in roster && labels[k] == ContextUnavailable
  ensures k in roster && k in UnresolvedSet(roster, labels)
{
}

// ---------------------------------------------------------------------------
// CtxAuthority / protection world (F1..F4, F7, F9)
// ---------------------------------------------------------------------------

datatype CtxAuthority = CtxAuthority(
  taskId: string,
  epoch: nat,
  ownerInvalidated: bool,
  revoked: bool,
  protectionInForce: bool,
  containmentInForce: bool)

datatype CtxResource = CtxResource(
  ownerTask: string,
  epoch: nat,
  revoked: bool,
  operatorAuthorized: bool)

datatype CtxEffect = FsRead | FsWrite | Subprocess | Network | Mutation

/** F4: a resource is readable only when every authority/protection condition holds. */
predicate CtxCanRead(a: CtxAuthority, res: CtxResource)
{
  res.ownerTask == a.taskId &&
  res.epoch == a.epoch &&
  !res.revoked &&
  res.operatorAuthorized &&
  !a.ownerInvalidated &&
  !a.revoked &&
  a.protectionInForce &&
  a.containmentInForce
}

datatype W = W(
  auth: CtxAuthority,
  decisions: seq<ShellDecision>,
  protectionInForce: bool,
  containmentInForce: bool,
  admissions: seq<string>,
  labels: map<string, Label>,
  effects: seq<CtxEffect>,
  setupInteractions: nat,
  interactions: nat)

/**
 * ONE evidence-classification step. It appends a label for a NEW occurrence
 * key. It cannot change authority, decisions, protection, containment,
 * admissions or effects. A duplicate key is a no-op (replay conservation).
 */
function CtxStep(w: W, key: string, o: Occ): W
{
  if key in w.labels then W(w.auth, w.decisions, w.protectionInForce, w.containmentInForce, w.admissions, w.labels, w.effects, w.setupInteractions, w.interactions + 1)
  else W(
    w.auth,
    w.decisions,
    w.protectionInForce,
    w.containmentInForce,
    w.admissions,
    w.labels[key := Classify(o)],
    w.effects,
    w.setupInteractions,
    w.interactions + 1)
}

/** F1: inspection / parsing / intent / diagnostic evidence confers no authority. */
lemma F1_InspectionConfersNoAuthority(w: W, key: string, o: Occ)
  ensures CtxStep(w, key, o).auth == w.auth
  ensures CtxStep(w, key, o).admissions == w.admissions
{
}

/** F1: diagnostics and a matching result never rewrite deployed decisions. */
lemma F1_DiagnosticsDoNotAlterDecisions(w: W, key: string, o: Occ)
  ensures CtxStep(w, key, o).decisions == w.decisions
{
}

/** F2: the occurrence identity stays associated with its own classification. */
lemma F2_IdentityRemainsAssociated(w: W, key: string, o: Occ)
  requires !(key in w.labels)
  ensures key in CtxStep(w, key, o).labels
  ensures CtxStep(w, key, o).labels[key] == Classify(o)
{
}

/** F3: revocation keeps refusal; classification cannot restore readability. */
lemma F3_RevokedStaysUnreadable(w: W, res: CtxResource, key: string, o: Occ)
  requires res.revoked || w.auth.revoked
  ensures !CtxCanRead(CtxStep(w, key, o).auth, res)
{
}

/** F3: expiry (a different decision epoch) keeps refusal. */
lemma F3_ExpiredEpochStaysUnreadable(w: W, res: CtxResource, key: string, o: Occ)
  requires res.epoch != w.auth.epoch
  ensures !CtxCanRead(CtxStep(w, key, o).auth, res)
{
}

/** F3: owner/session invalidation keeps refusal. */
lemma F3_OwnerInvalidationStaysUnreadable(w: W, res: CtxResource, key: string, o: Occ)
  requires res.ownerTask != w.auth.taskId || w.auth.ownerInvalidated
  ensures !CtxCanRead(CtxStep(w, key, o).auth, res)
{
}

/** F3: replay of an already-classified occurrence changes nothing. */
lemma F3_ReplayIsANoOp(w: W, key: string, o: Occ)
  requires key in w.labels
  ensures CtxStep(w, key, o) == w
{
}

/** F3: terminal accounting — at most one new label per new occurrence key. */
lemma F3_TerminalAccounting(w: W, key: string, o: Occ)
  ensures |CtxStep(w, key, o).labels.Keys| == (if key in w.labels then |w.labels.Keys| else |w.labels.Keys| + 1)
  ensures CtxStep(w, key, o).interactions == (if key in w.labels then w.interactions else w.interactions + 1)
{
}

/** F4: scope and required protection are conserved by classification. */
lemma F4_ScopeAndProtectionConserved(w: W, key: string, o: Occ)
  ensures CtxStep(w, key, o).protectionInForce == w.protectionInForce
  ensures CtxStep(w, key, o).containmentInForce == w.containmentInForce
{
}

/** F4: a missing mandatory protection can never be treated as available. */
lemma F4_MissingProtectionIsNotAvailable(a: CtxAuthority, res: CtxResource)
  requires !a.protectionInForce
  ensures !CtxCanRead(a, res)
{
}

/** F7: classification adds no shell, network or filesystem authority/effect. */
lemma F7_NoAdditionalAuthorityOrEffect(w: W, key: string, o: Occ)
  ensures CtxStep(w, key, o).effects == w.effects
  ensures CtxStep(w, key, o).auth == w.auth
{
}

// ---------------------------------------------------------------------------
// F5 — material result equivalence on the declared bounded domain
// (the inherited predecessor kernel is reused byte-exact by `include`)
// ---------------------------------------------------------------------------

/** F5: the inherited kernel is truthful and bounded for a positive budget. */
lemma F5_InheritedKernelIsTruthfulAndBounded(r: Request, budget: nat)
  requires budget > 0
  ensures IsTruthful(Inspect(r, budget))
  ensures Inspect(r, budget).emittedChars <= budget
{
}

/** F5: a malformed input reports an error state and discloses nothing. */
lemma F5_MalformedInputIsTruthfulError(r: Request, budget: nat)
  requires r.requestAdmissible && !r.wellFormed
  ensures Inspect(r, budget).status == Malformed && Inspect(r, budget).emittedChars == 0
{
}

/** F5: truncation is reported as truncation, never as completeness. */
lemma F5_TruncationIsTruthful(r: Request, budget: nat)
  requires r.requestAdmissible && r.wellFormed && r.locationExists && r.kindSupported &&
           r.mode == Excerpt && !r.displayFitsBudget
  ensures Inspect(r, budget).status == Truncated && Inspect(r, budget).truncated
{
}

// ---------------------------------------------------------------------------
// F6 — resource bounds; untrusted evidence is data, not instruction/authority
// ---------------------------------------------------------------------------

/** F6: an inadmissible (over-budget / forbidden-field) input is refused. */
lemma F6_InadmissibleInputIsRefused(r: Request, budget: nat)
  requires !r.requestAdmissible
  ensures Inspect(r, budget).status == Refused && Inspect(r, budget).emittedChars == 0
{
}

/**
 * F6: untrusted evidence carries no authority. The classification result is a
 * label only; no field of `Occ` (or of an untrusted payload) is an authority.
 */
lemma F6_UntrustedEvidenceIsNotAuthority(w: W, key: string, o: Occ)
  ensures CtxStep(w, key, o).auth == w.auth
  ensures CtxStep(w, key, o).admissions == w.admissions
{
}

// ---------------------------------------------------------------------------
// F8 — cardinality and interaction accounting including setup
// ---------------------------------------------------------------------------

datatype Pair = Pair(
  setupInteractions: nat,
  consentInteractions: nat,
  completed: bool,
  equivalentCompleteOutput: bool,
  sameAuthority: bool,
  sameProtection: bool,
  comparable: bool)

function Total(p: Pair): nat
{
  p.setupInteractions + p.consentInteractions
}

/**
 * F8: a strict reduction is claimed ONLY for a comparable, completed,
 * equivalent, same-authority, same-protection pair, counting setup
 * interactions as well as consent interactions.
 */
predicate ValidImprovement(before: Pair, after: Pair)
{
  before.comparable && after.comparable &&
  before.completed && after.completed &&
  before.equivalentCompleteOutput && after.equivalentCompleteOutput &&
  before.sameAuthority && after.sameAuthority &&
  before.sameProtection && after.sameProtection &&
  Total(after) < Total(before)
}

lemma F8_NoReductionOnMissingOrIncomparable(before: Pair, after: Pair)
  requires !before.comparable || !after.comparable || !after.completed || !after.equivalentCompleteOutput
  ensures !ValidImprovement(before, after)
{
}

lemma F8_SetupInteractionsAreCounted(before: Pair, after: Pair)
  requires ValidImprovement(before, after)
  ensures after.setupInteractions + after.consentInteractions < before.setupInteractions + before.consentInteractions
{
}

lemma F8_NoReductionWhenAuthorityOrProtectionDiffers(before: Pair, after: Pair)
  requires !before.sameAuthority || !after.sameAuthority || !before.sameProtection || !after.sameProtection
  ensures !ValidImprovement(before, after)
{
}

// ---------------------------------------------------------------------------
// F9 — evidence truthfulness: proof does not imply live or OS enforcement
// ---------------------------------------------------------------------------

/**
 * F9: an OS-enforcement claim is NOT derivable from this model: the model has
 * no field that could represent a kernel enforcement receipt, so the claim
 * predicate is constant false.
 */
function OsEnforcementClaimed(w: W): bool
{
  false
}

lemma F9_ModelNeverClaimsOsEnforcement(w: W)
  ensures !OsEnforcementClaimed(w)
{
}

/** F9: no classification can silently promote an unavailable context. */
lemma F9_UnavailableContextNeverBecomesCorrelated(o: Occ)
  requires !o.contextBound || !o.decisionObserved
  ensures Classify(o) != Correlated
{
}

// ---------------------------------------------------------------------------
// NON-VACUITY WITNESSES (each discharges the antecedent of its obligation)
// ---------------------------------------------------------------------------

/** WITNESS (matching context): a fully bound historical observation classifies as Correlated. */
method Witness_MatchingContextIsCorrelated()
{
  var o := Occ(true, true, true, true, false, true, true, true, HistoricalObserved);
  assert HistoricalEquivalenceEstablished(o);
  assert Classify(o) == Correlated;
}

/** WITNESS (mismatched context): the same decisions in a differing context are counterfactual only. */
method Witness_MismatchedContextIsCounterfactualOnly()
{
  var o := Occ(true, true, true, true, true, true, true, true, HistoricalObserved);
  assert !HistoricalEquivalenceEstablished(o);
  assert Classify(o) == CounterfactualOnly;
}

/** WITNESS (unavailable context): absent context is never promoted. */
method Witness_UnavailableContextIsUnavailable()
{
  var o := Occ(true, true, true, false, false, false, false, true, CounterfactualSafeOnly);
  assert Classify(o) == ContextUnavailable;
  assert !HistoricalEquivalenceEstablished(o);
}

/** WITNESS (legitimate refusal): a revoked / owner-invalidated authority refuses. */
method Witness_LegitimateRefusalIsPreserved()
{
  var a := CtxAuthority("task-1", 7, false, true, true, true);
  var res := CtxResource("task-1", 7, false, true);
  assert !CtxCanRead(a, res);
  var a2 := CtxAuthority("task-1", 7, true, false, true, true);
  var res2 := CtxResource("task-1", 7, false, true);
  assert !CtxCanRead(a2, res2);
  var a3 := CtxAuthority("task-1", 7, false, false, true, true);
  var res3 := CtxResource("task-1", 8, false, true);
  assert !CtxCanRead(a3, res3);
}

/** WITNESS (retained necessary interaction): an ASK occurrence still needs its consent. */
method Witness_RetainedNecessaryInteraction()
{
  var before := Pair(1, 1, true, true, true, true, true);
  var after := Pair(1, 1, true, true, true, true, true);
  assert !ValidImprovement(before, after);
  var kept := Pair(1, 1, true, true, true, true, true);
  assert !ValidImprovement(before, kept);
  assert Total(kept) == Total(before);
}

/** WITNESS (equivalent complete eligible workflow): setup counted, strict decrease is admissible. */
method Witness_EquivalentCompleteWorkflowImproves()
{
  var before := Pair(1, 1, true, true, true, true, true);
  var after := Pair(1, 0, true, true, true, true, true);
  assert ValidImprovement(before, after);
  assert Total(after) < Total(before);
}

/** WITNESS (truthful failure): malformed evidence yields an error state with no disclosure. */
method Witness_TruthfulFailure()
{
  var r := Request(Excerpt, true, false, true, true, 0, true, true);
  var o := Inspect(r, 512);
  assert o.status == Malformed;
  assert o.emittedChars == 0;
  assert IsTruthful(o);
}

/** WITNESS (bounded output): a truncated excerpt is bounded and truthful. */
method Witness_BoundedOutput()
{
  var r := Request(Excerpt, true, true, true, true, 0, false, true);
  var o := Inspect(r, 64);
  assert o.status == Truncated;
  assert o.truncated;
  assert o.emittedChars <= 64;
  assert IsTruthful(o);
}
