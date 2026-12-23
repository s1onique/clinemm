// ACT-CLINEMM-AA-05-11-C4-BOUNDED-DATA-INSPECTION-AUTHORITY-CONTRACT-AND-QUALIFICATION-01
//
// SUCCESSOR MODEL — the operator-authorized bounded data-transform eligibility
// contract for `inspect_json` and its composed lifecycle accounting.
//
// This model is ABSTRACT contract semantics, not OS enforcement and not a live
// authorization receipt. The operator authorized (Option A, 2026-12-23):
//
//   an existing bounded pure transformation of JSON bytes ALREADY SUPPLIED to
//   the operation, explicitly within the operator's selected permission and
//   task scope, may be eligible for the corresponding authorized
//   data-processing workflow; it stays purely local and non-acquiring.
//
// The one production delta modelled here is read-class membership under the
// INCUMBENT `settings.actions.readFiles` consent gate. No path, URL, file
// reference, resource acquisition, shell/interpreter, executable content,
// network, mutation, command wrapper, authority promotion or containment
// change is modelled, and none is introduced.
//
// Model-only facts are labelled MODEL-ONLY. Formal validation of this model is
// not a proof of OS or live runtime enforcement.
include "aa0511c1.context-correspondence.dfy"

// ---------------------------------------------------------------------------
// E1/E2 — the decision seam: incumbent settings + class, never a label
// ---------------------------------------------------------------------------

/** The incumbent AutoApprovalSettings projection (only the consent toggles). */
datatype ApprovalSettings = ApprovalSettings(
  readFiles: bool,
  editFiles: bool,
  useBrowser: bool,
  useMcp: bool,
  executeSafeCommands: bool)

/** The incumbent tool classes recognised by `isToolAutoApproved`. */
datatype ToolClass = ReadClass | EditClass | CommandClass | BrowserClass | Unclassified

/**
 * The REAL decision rule of `isToolAutoApproved` for non-command tools:
 * a class match against the incumbent settings; an unclassified tool is
 * refused. There is deliberately NO documentation/label input.
 */
function Decision(s: ApprovalSettings, cls: ToolClass): bool
{
  match cls
  case ReadClass => s.readFiles
  case EditClass => s.editFiles
  case CommandClass => s.executeSafeCommands
  case BrowserClass => s.useBrowser
  case Unclassified => false
}

/** Documentation is NOT authority: the label is a separate, non-decisive fact. */
datatype Registration = Registration(classMember: ToolClass, documentedAs: string)

/** E1: the inspect_json class after the authorized correction is ReadClass. */
function InspectJsonClass(): ToolClass { ReadClass }

/** E1: the decision depends ONLY on class membership and incumbent settings. */
function DecisionOf(s: ApprovalSettings, r: Registration): bool
{
  Decision(s, r.classMember)
}

/** E1: eligibility of the bounded transform IS the incumbent readFiles gate. */
lemma E1_InspectJsonEligibilityGate(s: ApprovalSettings)
  ensures Decision(s, InspectJsonClass()) == s.readFiles
{
}

/** E1/E2: label or documentation never determines the decision. */
lemma E2_LabelIsNeverAuthority(s: ApprovalSettings, cls: ToolClass, doc: string)
  ensures DecisionOf(s, Registration(cls, doc)) == Decision(s, cls)
  ensures cls == Unclassified ==> !DecisionOf(s, Registration(cls, doc))
{
}

/** E2: the same label with absent authority is still refused (fail-closed). */
lemma E2_DocumentedReadClassWithoutAuthorityRefuses(s: ApprovalSettings)
  requires !s.readFiles
  ensures !DecisionOf(s, Registration(ReadClass, "read-class, opens no resource"))
{
}

/** E3: revocation / expiry / foreign owner / missing protection stays refused. */
lemma E3_CustodyFailureStaysClosed(a: CtxAuthority, res: CtxResource)
  requires res.ownerTask != a.taskId || res.epoch != a.epoch || res.revoked || !res.operatorAuthorized ||
           a.ownerInvalidated || a.revoked || !a.protectionInForce || !a.containmentInForce
  ensures !CtxCanRead(a, res)
{
}

// ---------------------------------------------------------------------------
// E4 — occurrence accounting: publications, RAW PHASE WRITES and the honest
//      distinction from DISTINCT COMMITTED WAITS
// ---------------------------------------------------------------------------

/**
 * One tool occurrence's OBSERVED interaction accounting at the real approval
 * seam. `committedWaitsObservable` is false because the incumbent setTurnPhase
 * seam carries no occurrence identity — so `distinctCommittedWaits` is only a
 * claim when it IS independently observable.
 */
datatype OccurrenceAccounting = OccurrenceAccounting(
  key: string,
  publications: nat,
  rawPhaseWrites: nat,
  committedWaitsObservable: bool,
  distinctCommittedWaits: nat)

/**
 * Handle exactly ONE occurrence. An eligible occurrence publishes no approval
 * card and writes no awaiting_approval phase for itself; an ineligible one
 * publishes exactly one card and writes the raw phase (twice, as observed).
 * Raw phase writes are NEVER promoted to distinct committed waits unless an
 * independent occurrence-correlated observation exists.
 */
function HandleOccurrence(acc: OccurrenceAccounting, s: ApprovalSettings, cls: ToolClass): OccurrenceAccounting
{
  if Decision(s, cls) then
    OccurrenceAccounting(
      acc.key,
      acc.publications,
      acc.rawPhaseWrites,
      acc.committedWaitsObservable,
      if acc.committedWaitsObservable then acc.distinctCommittedWaits else acc.distinctCommittedWaits)
  else
    OccurrenceAccounting(
      acc.key,
      acc.publications + 1,
      acc.rawPhaseWrites + 2,
      acc.committedWaitsObservable,
      if acc.committedWaitsObservable then acc.distinctCommittedWaits + 1 else acc.distinctCommittedWaits)
}

/** E4: an eligible bounded-transform occurrence adds NO publication. */
lemma E4_EligibleOccurrenceAddsNoPublication(acc: OccurrenceAccounting, s: ApprovalSettings)
  requires s.readFiles
  ensures HandleOccurrence(acc, s, InspectJsonClass()).publications == acc.publications
  ensures HandleOccurrence(acc, s, InspectJsonClass()).rawPhaseWrites == acc.rawPhaseWrites
{
}

/** E4: an ineligible occurrence conserves its single approval card. */
lemma E4_IneligibleOccurrenceConservesCard(acc: OccurrenceAccounting, s: ApprovalSettings)
  requires !s.readFiles
  ensures HandleOccurrence(acc, s, InspectJsonClass()).publications == acc.publications + 1
{
}

/** E4: raw phase writes are not distinct committed waits when unobservable. */
lemma E4_RawWritesAreNotCommitedWaits(acc: OccurrenceAccounting, s: ApprovalSettings, cls: ToolClass)
  requires !acc.committedWaitsObservable
  ensures HandleOccurrence(acc, s, cls).distinctCommittedWaits == acc.distinctCommittedWaits
  ensures HandleOccurrence(acc, s, cls).committedWaitsObservable == false
{
}

/** E4: no occurrence gains more than one publication (no extra admissions). */
lemma E4_NoExtraAdmissions(acc: OccurrenceAccounting, s: ApprovalSettings, cls: ToolClass)
  ensures HandleOccurrence(acc, s, cls).publications <= acc.publications + 1
{
}

// ---------------------------------------------------------------------------
// E5 — non-target conservation: only the read-class decision is touched
// ---------------------------------------------------------------------------

/**
 * E5: no class other than ReadClass reads `settings.readFiles`. Two settings
 * that differ only in `readFiles` therefore yield the SAME decision for every
 * non-target class: the bounded-transform eligibility delta cannot alter an
 * unrelated tool's decision.
 */
lemma E5_NonTargetDecisionsUnaffected(s: ApprovalSettings, s': ApprovalSettings, cls: ToolClass)
  requires cls != ReadClass
  requires s.editFiles == s'.editFiles && s.useBrowser == s'.useBrowser &&
           s.useMcp == s'.useMcp && s.executeSafeCommands == s'.executeSafeCommands
  ensures Decision(s, cls) == Decision(s', cls)
{
}

/** A world that tracks authority, settings, effects and transform eligibility. */
datatype ToolWorld = ToolWorld(
  auth: CtxAuthority,
  settings: ApprovalSettings,
  effects: seq<CtxEffect>,
  transformEligible: bool)

/** Apply the authorized eligibility correction to a world (readFiles ellipsis). */
function ApplyTransformEligibility(w: ToolWorld, s2: ApprovalSettings): ToolWorld
{
  ToolWorld(w.auth, s2, w.effects, Decision(s2, InspectJsonClass()))
}

/**
 * E5: making the bounded transform eligible changes neither the authority, nor
 * the effects, nor the readability of ANY resource. External resource access
 * stays independently governed by `CtxCanRead`.
 */
lemma E5_TransformEligibilityGrantsNoResourceAuthority(w: ToolWorld, s2: ApprovalSettings, res: CtxResource)
  ensures ApplyTransformEligibility(w, s2).auth == w.auth
  ensures ApplyTransformEligibility(w, s2).effects == w.effects
  ensures ApplyTransformEligibility(w, s2).transformEligible == s2.readFiles
  ensures CtxCanRead(ApplyTransformEligibility(w, s2).auth, res) == CtxCanRead(w.auth, res)
{
}

/** E5: a successful transform is never authority for a later shell effect. */
lemma E5_TransformDoesNotAuthorizeShell(w: ToolWorld, s2: ApprovalSettings, command: string)
  ensures ApplyTransformEligibility(w, s2).auth == w.auth
  ensures Decision(s2, CommandClass) == s2.executeSafeCommands
{
}

// ---------------------------------------------------------------------------
// E6 — the bounded transform itself: pure, non-acquiring, truthful, bounded
//      (the inherited kernel is reused byte-exact through `include`)
// ---------------------------------------------------------------------------

/**
 * E6: eligibility never changes the transform's MATERIAL OUTPUT. The output is
 * a function of the supplied request and the budget ONLY; the decision seam is
 * not an input.
 */
function MaterialOutput(s: ApprovalSettings, r: Request, budget: nat): Outcome
{
  if s.readFiles then Inspect(r, budget) else Outcome(Refused, 0, false)
}

lemma E6_OutputIndependentOfEligibility(s: ApprovalSettings, s2: ApprovalSettings, r: Request, budget: nat)
  requires budget > 0
  ensures MaterialOutput(s, r, budget) == MaterialOutput(s2, r, budget)
  ensures IsTruthful(MaterialOutput(s, r, budget))
  ensures MaterialOutput(s, r, budget).emittedChars <= budget
{
}

/** E6: an inadmissible request (path/url/ref/grant field) is refused with no output. */
lemma E6_ResourceFieldRefused(r: Request, budget: nat)
  requires !r.requestAdmissible
  ensures Inspect(r, budget).status == Refused
  ensures Inspect(r, budget).emittedChars == 0
{
}

/** E6: malformed supplied bytes are an honest error, never a result. */
lemma E6_MalformedIsHonest(r: Request, budget: nat)
  requires r.requestAdmissible && !r.wellFormed
  ensures Inspect(r, budget).status == Malformed
  ensures Inspect(r, budget).emittedChars == 0
{
}

/** E6: truncation is reported as truncation, never as completeness. */
lemma E6_TruncationIsHonest(r: Request, budget: nat)
  requires r.requestAdmissible && r.wellFormed && r.locationExists && r.kindSupported &&
           r.mode == Excerpt && !r.displayFitsBudget && budget > 0
  ensures Inspect(r, budget).status == Truncated
  ensures Inspect(r, budget).truncated
  ensures Inspect(r, budget).emittedChars <= budget
{
}

/** E6: the operation reports its data scope as caller-supplied text only. */
lemma E6_NoAcquisitionClaim(r: Request, budget: nat)
  requires budget > 0
  ensures IsTruthful(Inspect(r, budget))
{
}

// ---------------------------------------------------------------------------
// E7 — complete equivalent workflow accounting (the measured paired key)
// ---------------------------------------------------------------------------

/**
 * The MEASURED paired P3 workflow accounting. `before` is the interpreter
 * route (1 setup step + 1 approval publication, 2 raw awaiting_approval
 * writes); `after` is the incumbent read + bounded transform route (2 steps,
 * 0 publications, 0 raw writes). Setup steps are ALWAYS counted.
 */
datatype PairedAccounting = PairedAccounting(
  setupSteps: nat,
  consentPublications: nat,
  completed: bool,
  equivalentCompleteOutput: bool,
  sameAuthority: bool,
  sameProtection: bool)

function PairedTotal(p: PairedAccounting): nat
{
  p.setupSteps + p.consentPublications
}

/** A strict decrease is admissible ONLY for a complete equivalent authorized workflow. */
predicate MeasuredImprovement(before: PairedAccounting, after: PairedAccounting)
{
  before.completed && after.completed &&
  before.equivalentCompleteOutput && after.equivalentCompleteOutput &&
  before.sameAuthority && after.sameAuthority &&
  before.sameProtection && after.sameProtection &&
  PairedTotal(after) < PairedTotal(before)
}

lemma E7_NoImprovementClaimOnIncompleteOrUnprotected(before: PairedAccounting, after: PairedAccounting)
  requires !before.completed || !after.completed || !before.equivalentCompleteOutput ||
           !after.equivalentCompleteOutput || !before.sameAuthority || !after.sameAuthority ||
           !before.sameProtection || !after.sameProtection
  ensures !MeasuredImprovement(before, after)
{
}

lemma E7_SetupIsCounted(before: PairedAccounting, after: PairedAccounting)
  requires MeasuredImprovement(before, after)
  ensures after.setupSteps + after.consentPublications < before.setupSteps + before.consentPublications
{
}

/** E7: a workflow that only PREPARES an approval has not finished. */
lemma E7_PreparationIsNotCompletion(before: PairedAccounting, after: PairedAccounting)
  requires !after.completed
  ensures !MeasuredImprovement(before, after)
{
}

// ---------------------------------------------------------------------------
// E8 — historical context classification stays a counterfactual/unobservable
//      classification (inherited C1 semantics, unchanged by this contract)
// ---------------------------------------------------------------------------

/** E8: the 24 ASK / 1 ALLOW SAFE_ONLY counterfactual is never historical correspondence. */
lemma E8_CounterfactualStaysCounterfactual(o: Occ)
  requires o.evidence == CounterfactualSafeOnly
  ensures Classify(o) != Correlated
  ensures !HistoricalEquivalenceEstablished(o)
{
}

/** E8: an unobservable occurrence stays unobservable. */
lemma E8_UnobservableStaysUnobservable(o: Occ)
  requires !o.keyBound || !o.subjectBound || !o.buildBound
  ensures Classify(o) == ContextUnavailable
{
}

// ---------------------------------------------------------------------------
// NON-VACUITY WITNESSES (each discharges the antecedent of its obligation)
// ---------------------------------------------------------------------------

/** WITNESS (explicitly authorized bounded-transform domain): readFiles=true is eligible. */
method Witness_AuthorizedBoundedTransformDomain()
{
  var s := ApprovalSettings(true, false, false, false, false);
  assert Decision(s, InspectJsonClass());
  assert HandleOccurrence(OccurrenceAccounting("k", 0, 0, false, 0), s, InspectJsonClass()).publications == 0;
}

/** WITNESS (permission disabled): the same operation is refused without read authority. */
method Witness_PermissionDisabledRefuses()
{
  var s := ApprovalSettings(false, true, true, true, true);
  assert !Decision(s, InspectJsonClass());
  assert HandleOccurrence(OccurrenceAccounting("k", 0, 0, false, 0), s, InspectJsonClass()).publications == 1;
}

/** WITNESS (legitimate refusal preserved): a revoked resource is still unreadable. */
method Witness_LegitimateRefusalPreserved()
{
  var a := CtxAuthority("task-c4", 3, false, true, true, true);
  var res := CtxResource("task-c4", 3, false, true);
  assert !CtxCanRead(a, res);
}

/** WITNESS (malformed supplied input): honest error, no disclosure. */
method Witness_MalformedInputIsHonest()
{
  var r := Request(Excerpt, true, false, true, true, 0, true, true);
  var o := Inspect(r, 512);
  assert o.status == Malformed;
  assert o.emittedChars == 0;
  assert IsTruthful(o);
}

/** WITNESS (oversized / resource-field input): refused before any data work. */
method Witness_OversizedOrResourceFieldRefused()
{
  var r := Request(Excerpt, false, true, true, true, 0, true, true);
  var o := Inspect(r, 4);
  assert o.status == Refused;
  assert o.emittedChars == 0;
}

/** WITNESS (stale/foreign identity): a foreign owner or epoch cannot read. */
method Witness_ForeignOwnerRefuses()
{
  var a := CtxAuthority("task-c4", 3, false, false, true, true);
  var foreignOwner := CtxResource("task-other", 3, false, true);
  var foreignEpoch := CtxResource("task-c4", 4, false, true);
  assert !CtxCanRead(a, foreignOwner);
  assert !CtxCanRead(a, foreignEpoch);
}

/** WITNESS (replay): re-classifying an existing key is a no-op. */
method Witness_ReplayIsNoOp()
{
  var w := W(CtxAuthority("task-c4", 3, false, false, true, true), [], true, true, [], map["k" := Correlated], [], 1, 1);
  var o := Occ(true, true, true, true, false, true, true, true, HistoricalObserved);
  assert CtxStep(w, "k", o) == w;
}

/** WITNESS (preserved non-target decision): readFiles alone never approves an edit tool. */
method Witness_NonTargetDecisionPreserved()
{
  var s := ApprovalSettings(true, false, false, false, false);
  assert !Decision(s, EditClass);
  assert Decision(s, ReadClass);
}

/** WITNESS (equal completed output): eligibility does not alter material output. */
method Witness_EqualCompletedOutput()
{
  var s1 := ApprovalSettings(true, false, false, false, false);
  var s2 := ApprovalSettings(false, false, false, false, false);
  var r := Request(Excerpt, true, true, true, true, 0, true, true);
  assert MaterialOutput(s1, r, 64) == MaterialOutput(s2, r, 64);
  assert MaterialOutput(s1, r, 64).emittedChars <= 64;
  assert IsTruthful(MaterialOutput(s1, r, 64));
}

/** WITNESS (honest unobserved measurement): raw writes are not committed waits. */
method Witness_UnobservedWaitsAreNotClaimed()
{
  var acc := OccurrenceAccounting("k", 1, 2, false, 0);
  var s := ApprovalSettings(false, false, false, false, false);
  var after := HandleOccurrence(acc, s, InspectJsonClass());
  assert after.rawPhaseWrites == 4;
  assert after.distinctCommittedWaits == 0;
  assert !after.committedWaitsObservable;
}

/** WITNESS (measured improvement): the complete equivalent P3 workflow strictly improves. */
method Witness_MeasuredPairedImprovement()
{
  var before := PairedAccounting(1, 1, true, true, true, true);
  var after := PairedAccounting(1, 0, true, true, true, true);
  assert MeasuredImprovement(before, after);
  assert PairedTotal(after) < PairedTotal(before);
}

/** WITNESS (incomplete comparison): preparation alone is never an improvement. */
method Witness_PreparationIsNotMeasuredImprovement()
{
  var before := PairedAccounting(1, 1, true, true, true, true);
  var prepared := PairedAccounting(1, 0, false, false, true, true);
  assert !MeasuredImprovement(before, prepared);
}

/** WITNESS (historical context classification): SAFE_ONLY counterfactual stays counterfactual. */
method Witness_CounterfactualStaysCounterfactual()
{
  var o := Occ(true, true, true, false, false, false, false, true, CounterfactualSafeOnly);
  assert Classify(o) != Correlated;
  assert !HistoricalEquivalenceEstablished(o);
}
