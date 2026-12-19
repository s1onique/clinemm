// ACT-CLINEMM-VTK-10-02 — INDEPENDENT MATHEMATICAL SPECIFICATION AND THEOREM
// CONTRACTS T1–T10.
//
// This file is written from the frozen eligibility contract (VTK-10-01
// QUALIFICATION-CONTRACT.md + the VTK-10-02 additive clarifications). It is NOT
// generated from the Elm source. The executable functions under proof live in
// the source-bound representation model that the adapter generates:
//
//   vtk10.elm-obligation-eligibility.model.dfy
//
// (activation, adapter tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts).
//
// ---------------------------------------------------------------------------
// Domains
// ---------------------------------------------------------------------------
// D-KERNEL: every (Model, WorkItem) pair in the generated representation.
//   Item identities need NOT be unique and dependency references need NOT
//   resolve. The candidate item need not occur in `items`. No theorem below
//   assumes anything narrower unless it says so explicitly.
//
// D-ADMITTED: the production-admitted subset (Section 2 of the contract).
//   Stated here as predicates for documentation and for the T7 boundary
//   remark; no theorem below RELIES on admissibility.
// ---------------------------------------------------------------------------

include "vtk10.elm-obligation-eligibility.model.dfy"

// ---------------------------------------------------------------------------
// Independent specification
// ---------------------------------------------------------------------------

predicate SpecOpen(s: WorkState) {
  s == Pending || s == InProgress || s == Blocked || s == AwaitingVerification
}

predicate SpecTerminal(s: WorkState) {
  s == Verified || s == Attested || s == Withdrawn
}

// Declared lookup semantics: FIRST occurrence in the ordered `items` sequence.
// Duplicate item identities are resolved to the earliest occurrence; later
// duplicates are unreachable through this lookup.
function SpecLookup(xs: seq<WorkItem>, d: string): Maybe<WorkItem>
  decreases |xs|
{
  if |xs| == 0 then Nothing
  else if xs[0].itemId == d then Just(xs[0])
  else SpecLookup(xs[1..], d)
}

predicate SpecResolvedByItem(w: WorkItem) {
  SpecTerminal(w.state) && w.qualificationApplicability == Applicable
}

predicate SpecResolved(m: Model, d: string) {
  match SpecLookup(m.items, d)
  case Nothing => false
  case Just(w) => SpecResolvedByItem(w)
}

predicate SpecAllDepsResolved(m: Model, deps: seq<string>) {
  forall k :: 0 <= k < |deps| ==> SpecResolved(m, deps[k])
}

// Refusal condition predicates (the four ordered guards, independent of order).
predicate SpecGuardSuspended(m: Model) {
  m.suspended
}
predicate SpecGuardClosedState(item: WorkItem) {
  !SpecOpen(item.state)
}
predicate SpecGuardBlocked(item: WorkItem) {
  item.state == Blocked && |item.blockers| > 0
}
predicate SpecGuardDependency(m: Model, item: WorkItem) {
  !SpecAllDepsResolved(m, item.dependencies)
}

predicate SpecEligible(m: Model, item: WorkItem) {
  !m.suspended &&
  SpecOpen(item.state) &&
  !(item.state == Blocked && |item.blockers| > 0) &&
  SpecAllDepsResolved(m, item.dependencies)
}

// The complete ordered refusal decision relation (first true guard wins).
function SpecRefusal(m: Model, item: WorkItem): Maybe<EligibilityRefusal> {
  if m.suspended then Just(RefusedSuspended)
  else if !SpecOpen(item.state) then Just(RefusedClosedState)
  else if item.state == Blocked && |item.blockers| > 0 then Just(RefusedBlocked)
  else if !SpecAllDepsResolved(m, item.dependencies) then Just(RefusedDependency)
  else Nothing
}

// Unresolved dependencies as an ordered filter: ORDER AND MULTIPLICITY are
// observable and preserved (never treated as a set).
function SpecUnresolvedDeps(m: Model, deps: seq<string>): seq<string>
  decreases |deps|
{
  if |deps| == 0 then []
  else if SpecResolved(m, deps[0]) then SpecUnresolvedDeps(m, deps[1..])
  else [deps[0]] + SpecUnresolvedDeps(m, deps[1..])
}

// ---------------------------------------------------------------------------
// D-ADMITTED predicates (documentation only — none is assumed by the theorems)
// ---------------------------------------------------------------------------

predicate UniqueItemIds(xs: seq<WorkItem>) {
  forall i, j :: 0 <= i < j < |xs| ==> xs[i].itemId != xs[j].itemId
}

predicate ReferenceValid(m: Model) {
  forall i, k :: 0 <= i < |m.items| && 0 <= k < |m.items[i].dependencies| ==>
    exists j :: 0 <= j < |m.items| && m.items[j].itemId == m.items[i].dependencies[k]
}

predicate DAdmitted(m: Model) {
  UniqueItemIds(m.items) && ReferenceValid(m)
}

// ---------------------------------------------------------------------------
// Bridge lemmas: executable representation functions <-> independent spec.
// ---------------------------------------------------------------------------

lemma IsOpen_iff_SpecOpen(s: WorkState)
  ensures isOpen(s) <==> SpecOpen(s)
{
}

lemma Terminal_iff_SpecTerminal(s: WorkState)
  ensures hasTerminalDisposition(s) <==> SpecTerminal(s)
{
}

lemma ApplicabilityApplies_iff(item: WorkItem)
  ensures applicabilityApplies(item) <==> (item.qualificationApplicability == Applicable)
{
}

lemma FindItemAux_is_SpecLookup(xs: seq<WorkItem>, d: string)
  ensures findItem_headFilter(d, xs) == SpecLookup(xs, d)
  decreases |xs|
{
  if |xs| != 0 {
    if xs[0].itemId != d {
      FindItemAux_is_SpecLookup(xs[1..], d);
    }
  }
}

lemma FindItem_is_SpecLookup(m: Model, d: string)
  ensures findItem(d, m) == SpecLookup(m.items, d)
{
  FindItemAux_is_SpecLookup(m.items, d);
}

// First-match characterization of the declared lookup semantics.
lemma SpecLookup_first_match(xs: seq<WorkItem>, d: string)
  ensures SpecLookup(xs, d) == Nothing <==> (forall k :: 0 <= k < |xs| ==> xs[k].itemId != d)
  ensures forall k :: 0 <= k < |xs| && xs[k].itemId == d &&
                   (forall j :: 0 <= j < k ==> xs[j].itemId != d)
                   ==> SpecLookup(xs, d) == Just(xs[k])
  ensures forall x :: SpecLookup(xs, d) == Just(x) ==> x.itemId == d && x in xs
  decreases |xs|
{
  if |xs| != 0 {
    if xs[0].itemId != d {
      SpecLookup_first_match(xs[1..], d);
    }
  }
}

// Executable-side resolution predicate: the exact condition the generated
// `unresolvedDependencies_filter` evaluates on a matched item.
predicate ExecResolved(m: Model, d: string) {
  match findItem(d, m)
  case Nothing => false
  case Just(w) => hasTerminalDisposition(w.state) && applicabilityApplies(w)
}

lemma ExecResolved_iff_SpecResolved(m: Model, d: string)
  ensures ExecResolved(m, d) <==> SpecResolved(m, d)
{
  FindItem_is_SpecLookup(m, d);
  var f := findItem(d, m);
  if f.Just? {
    Terminal_iff_SpecTerminal(f.value.state);
    ApplicabilityApplies_iff(f.value);
  }
}

// The exact boolean expression the generated list filter evaluates.
predicate ExecFilterUnresolved(m: Model, d: string) {
  match findItem(d, m)
  case Nothing => true
  case Just(w) => !(hasTerminalDisposition(w.state) && applicabilityApplies(w))
}

lemma ExecFilterUnresolved_iff_not_SpecResolved(m: Model, d: string)
  ensures ExecFilterUnresolved(m, d) <==> !SpecResolved(m, d)
{
  ExecResolved_iff_SpecResolved(m, d);
  var f := findItem(d, m);
  if f.Just? {
    assert ExecFilterUnresolved(m, d) == !(hasTerminalDisposition(f.value.state) && applicabilityApplies(f.value));
  } else {
    assert ExecFilterUnresolved(m, d);
  }
}

// ---------------------------------------------------------------------------
// Unresolved-dependency filter correspondence (order and multiplicity kept).
// ---------------------------------------------------------------------------

lemma SpecUnresolvedDeps_characterizes(m: Model, deps: seq<string>)
  ensures |SpecUnresolvedDeps(m, deps)| == 0 <==> SpecAllDepsResolved(m, deps)
  ensures forall d :: d in SpecUnresolvedDeps(m, deps) <==> (d in deps && !SpecResolved(m, d))
  decreases |deps|
{
  if deps != [] {
    SpecUnresolvedDeps_characterizes(m, deps[1..]);
    if SpecResolved(m, deps[0]) {
      // deps[0] resolved: AllDepsResolved(m, deps) <==> AllDepsResolved(m, deps[1..])
    } else {
      // deps[0] unresolved: the result is nonempty, and AllDepsResolved fails
    }
  }
}

lemma UnresolvedDepsAux_correspond(m: Model, deps: seq<string>)
  ensures unresolvedDependencies_filter(m, deps) == SpecUnresolvedDeps(m, deps)
  decreases |deps|
{
  if deps != [] {
    UnresolvedDepsAux_correspond(m, deps[1..]);
    ExecFilterUnresolved_iff_not_SpecResolved(m, deps[0]);
  }
}

lemma UnresolvedDependencies_correspond(m: Model, deps: seq<string>)
  ensures unresolvedDependencies(m, deps) == SpecUnresolvedDeps(m, deps)
{
  UnresolvedDepsAux_correspond(m, deps);
}

lemma UnresolvedDeps_empty_iff_allResolved(m: Model, deps: seq<string>)
  ensures (|unresolvedDependencies(m, deps)| == 0) <==> SpecAllDepsResolved(m, deps)
{
  UnresolvedDependencies_correspond(m, deps);
  SpecUnresolvedDeps_characterizes(m, deps);
}

// ---------------------------------------------------------------------------
// T1 — Eligibility soundness (D-KERNEL).
// Every direct dependency is resolved and every other required gate holds.
// ---------------------------------------------------------------------------
lemma T1_Eligibility_soundness(m: Model, item: WorkItem)
  requires isEligible(m, item)
  ensures !m.suspended
  ensures SpecOpen(item.state)
  ensures !(item.state == Blocked && |item.blockers| > 0)
  ensures SpecAllDepsResolved(m, item.dependencies)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

// ---------------------------------------------------------------------------
// T2 — Eligibility completeness (D-KERNEL).
// Satisfaction of all exact conditions implies eligibility; no additional
// undocumented condition exists.
// ---------------------------------------------------------------------------
lemma T2_Eligibility_completeness(m: Model, item: WorkItem)
  requires !m.suspended
  requires SpecOpen(item.state)
  requires !(item.state == Blocked && |item.blockers| > 0)
  requires SpecAllDepsResolved(m, item.dependencies)
  ensures isEligible(m, item)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

// ---------------------------------------------------------------------------
// T3 — Identity integrity.
// Lookup and dependency satisfaction are attributed to the requested identity
// under the declared FIRST-MATCH lookup semantics.
// ---------------------------------------------------------------------------

// Every `Just` returned by the declared lookup points at a first-match index.
lemma SpecLookup_Just_first(xs: seq<WorkItem>, d: string, x: WorkItem)
  requires SpecLookup(xs, d) == Just(x)
  ensures exists k :: 0 <= k < |xs| && xs[k] == x && (forall j :: 0 <= j < k ==> xs[j].itemId != d)
  decreases |xs|
{
  if |xs| == 0 {
  } else if xs[0].itemId == d {
  } else {
    SpecLookup_Just_first(xs[1..], d, x);
  }
}

lemma T3_Identity_integrity(m: Model, d: string)
  ensures findItem(d, m) == SpecLookup(m.items, d)
  ensures findItem(d, m) == Nothing <==> (forall k :: 0 <= k < |m.items| ==> m.items[k].itemId != d)
  ensures findItem(d, m) == Nothing <==> !(exists k :: 0 <= k < |m.items| && m.items[k].itemId == d)
  ensures forall x :: findItem(d, m) == Just(x) ==> x.itemId == d && x in m.items
  ensures forall k :: 0 <= k < |m.items| && m.items[k].itemId == d &&
                   (forall j :: 0 <= j < k ==> m.items[j].itemId != d)
                   ==> findItem(d, m) == Just(m.items[k])
  ensures forall x :: findItem(d, m) == Just(x) ==>
      (exists k :: 0 <= k < |m.items| && m.items[k] == x &&
                  (forall j :: 0 <= j < k ==> m.items[j].itemId != d))
{
  FindItem_is_SpecLookup(m, d);
  SpecLookup_first_match(m.items, d);
  forall x | findItem(d, m) == Just(x)
    ensures exists k :: 0 <= k < |m.items| && m.items[k] == x && (forall j :: 0 <= j < k ==> m.items[j].itemId != d)
  {
    FindItem_is_SpecLookup(m, d);
    SpecLookup_Just_first(m.items, d, x);
  }
}

// Distinct identities never resolve to the same item.
lemma T3_Distinct_identities(m: Model, d1: string, d2: string)
  ensures forall x, y :: findItem(d1, m) == Just(x) && findItem(d2, m) == Just(y) && d1 != d2 ==> x != y
{
  FindItem_is_SpecLookup(m, d1);
  FindItem_is_SpecLookup(m, d2);
  SpecLookup_first_match(m.items, d1);
  SpecLookup_first_match(m.items, d2);
}

// ---------------------------------------------------------------------------
// T4 — Irrelevant-state conservation.
//
// If suspension, the candidate's projected fields and every resolution fact
// for the ids the candidate actually references agree, then eligibility and
// the exact refusal agree, regardless of any other (admissible or not) state.
//
// Necessary identity constraints (made explicit):
//   * m1.suspended == m2.suspended;
//   * the candidate agrees on state, blockers and dependencies;
//   * for every id d occurring in the candidate's dependencies,
//     SpecResolved(m1, d) == SpecResolved(m2, d).
// Nothing else about either model is observed. The candidate's own `itemId`,
// and every item the candidate does not reference, are irrelevant.
// ---------------------------------------------------------------------------
lemma T4_Irrelevant_state_conservation(m1: Model, m2: Model, item1: WorkItem, item2: WorkItem)
  requires m1.suspended == m2.suspended
  requires item1.state == item2.state
  requires item1.blockers == item2.blockers
  requires item1.dependencies == item2.dependencies
  requires forall d :: d in item1.dependencies ==> SpecResolved(m1, d) == SpecResolved(m2, d)
  ensures eligibilityRefusal(m1, item1) == eligibilityRefusal(m2, item2)
  ensures isEligible(m1, item1) == isEligible(m2, item2)
{
  // The dependency guard is the only place where the model is observed.
  forall k | 0 <= k < |item1.dependencies|
    ensures SpecResolved(m1, item1.dependencies[k]) == SpecResolved(m2, item1.dependencies[k])
  {
    assert item1.dependencies[k] in item1.dependencies;
  }
  assert SpecAllDepsResolved(m1, item1.dependencies) == SpecAllDepsResolved(m2, item2.dependencies);
  UnresolvedDeps_empty_iff_allResolved(m1, item1.dependencies);
  UnresolvedDeps_empty_iff_allResolved(m2, item2.dependencies);
  IsOpen_iff_SpecOpen(item1.state);
  IsOpen_iff_SpecOpen(item2.state);
}

// ---------------------------------------------------------------------------
// T5 — Dependency order and duplicate-edge invariance (for the DECISION).
//
// The eligibility/refusal decision depends only on the SET of distinct
// dependency ids referenced: reordering edges and duplicating edges cannot
// change it. We deliberately do NOT assert list equality of
// unresolvedDependencies across reorderings/duplications — its order and
// multiplicity ARE observable (see T5_UnresolvedDeps_is_ordered_filter).
// ---------------------------------------------------------------------------
lemma AllDepsResolved_by_membership(m: Model, deps: seq<string>)
  ensures SpecAllDepsResolved(m, deps) <==> (forall d :: d in deps ==> SpecResolved(m, d))
{
  if SpecAllDepsResolved(m, deps) {
    forall d | d in deps
      ensures SpecResolved(m, d)
    {
      var i :| 0 <= i < |deps| && deps[i] == d;
      assert SpecResolved(m, deps[i]);
    }
  } else {
    var i :| 0 <= i < |deps| && !SpecResolved(m, deps[i]);
    assert deps[i] in deps;
  }
}

lemma T5_Dependency_decision_invariant(m: Model, item: WorkItem, deps2: seq<string>)
  requires forall d :: d in deps2 <==> d in item.dependencies
  ensures SpecAllDepsResolved(m, item.dependencies) == SpecAllDepsResolved(m, deps2)
  ensures eligibilityRefusal(m, item) == eligibilityRefusal(m, item.(dependencies := deps2))
  ensures isEligible(m, item) == isEligible(m, item.(dependencies := deps2))
{
  AllDepsResolved_by_membership(m, item.dependencies);
  AllDepsResolved_by_membership(m, deps2);
  var updated := item.(dependencies := deps2);
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  UnresolvedDeps_empty_iff_allResolved(m, updated.dependencies);
  IsOpen_iff_SpecOpen(item.state);
  IsOpen_iff_SpecOpen(updated.state);
}

// The unresolved-dependency output IS an ordered, multiplicity-preserving
// filter (reported, not invariant under reordering).
lemma T5_UnresolvedDeps_is_ordered_filter(m: Model, deps: seq<string>)
  ensures unresolvedDependencies(m, deps) == SpecUnresolvedDeps(m, deps)
  ensures forall k :: 0 <= k < |unresolvedDependencies(m, deps)| ==> unresolvedDependencies(m, deps)[k] in deps && !SpecResolved(m, unresolvedDependencies(m, deps)[k])
{
  UnresolvedDependencies_correspond(m, deps);
  SpecUnresolvedDeps_characterizes(m, deps);
}

// ---------------------------------------------------------------------------
// T6 — Decomposed never satisfies a dependency; all and only the three exact
// terminal constructors qualify, subject to applicability.
// ---------------------------------------------------------------------------
lemma T6_Terminal_state_set()
  ensures forall s :: SpecTerminal(s) <==> (s == Verified || s == Attested || s == Withdrawn)
  ensures !SpecTerminal(Pending)
  ensures !SpecTerminal(InProgress)
  ensures !SpecTerminal(Blocked)
  ensures !SpecTerminal(AwaitingVerification)
  ensures !SpecTerminal(Decomposed)
  ensures SpecTerminal(Verified)
  ensures SpecTerminal(Attested)
  ensures SpecTerminal(Withdrawn)
{
}

lemma T6_Resolved_iff_terminal_applicable(m: Model, d: string, x: WorkItem)
  requires findItem(d, m) == Just(x)
  ensures SpecResolved(m, d) <==> SpecTerminal(x.state) && x.qualificationApplicability == Applicable
{
  FindItem_is_SpecLookup(m, d);
}

lemma T6_Decomposed_never_resolves(m: Model, d: string, x: WorkItem)
  requires findItem(d, m) == Just(x)
  requires x.state == Decomposed
  ensures !SpecResolved(m, d)
  ensures d in unresolvedDependencies(m, [d])
{
  FindItem_is_SpecLookup(m, d);
  UnresolvedDependencies_correspond(m, [d]);
  SpecUnresolvedDeps_characterizes(m, [d]);
}

// ---------------------------------------------------------------------------
// T7 — A missing dependency is unresolved in D-KERNEL (the pure defensive
// branch). No claim is made that a missing-reference model is D-ADMITTED:
// `ReferenceValid` / `DAdmitted` above is the production admission boundary,
// and the production admission rule rejects such a snapshot upstream.
// ---------------------------------------------------------------------------
lemma T7_Missing_dependency_unresolved(m: Model, d: string)
  requires forall k :: 0 <= k < |m.items| ==> m.items[k].itemId != d
  ensures findItem(d, m) == Nothing
  ensures !SpecResolved(m, d)
  ensures unresolvedDependencies(m, [d]) == [d]
{
  FindItem_is_SpecLookup(m, d);
  SpecLookup_first_match(m.items, d);
  UnresolvedDependencies_correspond(m, [d]);
  SpecUnresolvedDeps_characterizes(m, [d]);
}

// ---------------------------------------------------------------------------
// T8 — Total and deterministic decision for the declared input domain,
// including empty dependency collections.
//
// Totality: every decision function is a Dafny function, hence total. The two
// recursive helpers carry verified `decreases` clauses:
//   unresolvedDependencies_filter   decreases |dependencyIds|
//   findItem_headFilter             decreases |xs|
// ---------------------------------------------------------------------------
lemma T8_Total_decision(m: Model, item: WorkItem)
  ensures eligibilityRefusal(m, item) == Nothing || (exists r :: eligibilityRefusal(m, item) == Just(r))
  ensures isEligible(m, item) <==> (eligibilityRefusal(m, item) == Nothing)
{
  var d := eligibilityRefusal(m, item);
  if d.Just? {
    assert d == Just(d.value);
  }
}

lemma T8_Empty_dependencies(m: Model, item: WorkItem)
  ensures unresolvedDependencies(m, []) == []
  ensures SpecAllDepsResolved(m, [])
  ensures eligibilityRefusal(m, item.(dependencies := [])) ==
      (if m.suspended then Just(RefusedSuspended)
       else if !SpecOpen(item.state) then Just(RefusedClosedState)
       else if item.state == Blocked && |item.blockers| > 0 then Just(RefusedBlocked)
       else Nothing)
  ensures isEligible(m, item.(dependencies := [])) <==>
      (!m.suspended && SpecOpen(item.state) && !(item.state == Blocked && |item.blockers| > 0))
{
  var updated := item.(dependencies := []);
  UnresolvedDeps_empty_iff_allResolved(m, updated.dependencies);
  IsOpen_iff_SpecOpen(item.state);
  IsOpen_iff_SpecOpen(updated.state);
}

// ---------------------------------------------------------------------------
// T9 — Applicability sensitivity.
//
// A terminal-but-inapplicable dependency is unresolved; changing solely
// `Applicable` to `NotApplicable(reason)` cannot preserve eligibility of an
// otherwise eligible dependent that references that item.
// ---------------------------------------------------------------------------
lemma T9_Terminal_inapplicable_unresolved(m: Model, d: string, x: WorkItem, reason: string)
  requires findItem(d, m) == Just(x)
  requires SpecTerminal(x.state)
  requires x.qualificationApplicability == NotApplicable(reason)
  ensures !SpecResolved(m, d)
  ensures unresolvedDependencies(m, [d]) == [d]
{
  FindItem_is_SpecLookup(m, d);
  UnresolvedDependencies_correspond(m, [d]);
  SpecUnresolvedDeps_characterizes(m, [d]);
}

lemma T9_Applicability_change_breaks_eligibility(m: Model, m2: Model, item: WorkItem, d: string, reason: string)
  requires isEligible(m, item)
  requires d in item.dependencies
  requires findItem(d, m).Just?
  requires findItem(d, m).value.qualificationApplicability == Applicable
  requires m2.suspended == m.suspended
  requires findItem(d, m2).Just?
  requires findItem(d, m2).value.state == findItem(d, m).value.state
  requires findItem(d, m2).value.qualificationApplicability == NotApplicable(reason)
  requires forall e :: e in item.dependencies && e != d ==> SpecResolved(m2, e) == SpecResolved(m, e)
  ensures !isEligible(m2, item)
{
  T1_Eligibility_soundness(m, item);
  AllDepsResolved_by_membership(m, item.dependencies);
  assert SpecResolved(m, d);
  var f2 := findItem(d, m2);
  assert f2 == Just(f2.value);
  T6_Resolved_iff_terminal_applicable(m2, d, f2.value);
  assert !SpecResolved(m2, d);
  AllDepsResolved_by_membership(m2, item.dependencies);
  assert !SpecAllDepsResolved(m2, item.dependencies);
  if isEligible(m2, item) {
    T1_Eligibility_soundness(m2, item);
    assert false;
  }
}

// ---------------------------------------------------------------------------
// T10 — Exact ordered refusal precedence, including blocker semantics and the
// concurrent truth of multiple refusal conditions.
// ---------------------------------------------------------------------------
lemma T10_Refusal_exact(m: Model, item: WorkItem)
  ensures eligibilityRefusal(m, item) == Just(RefusedSuspended) <==> m.suspended
  ensures eligibilityRefusal(m, item) == Just(RefusedClosedState) <==> !m.suspended && !SpecOpen(item.state)
  ensures eligibilityRefusal(m, item) == Just(RefusedBlocked) <==>
      !m.suspended && SpecOpen(item.state) && item.state == Blocked && |item.blockers| > 0
  ensures eligibilityRefusal(m, item) == Just(RefusedDependency) <==>
      !m.suspended && SpecOpen(item.state) && !(item.state == Blocked && |item.blockers| > 0) &&
      !SpecAllDepsResolved(m, item.dependencies)
  ensures eligibilityRefusal(m, item) == Nothing <==> SpecEligible(m, item)
  ensures isEligible(m, item) <==> SpecEligible(m, item)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

// Concurrent refusal conditions: the earliest true guard wins.
lemma T10_Precedence_suspended_wins(m: Model, item: WorkItem)
  requires m.suspended
  ensures eligibilityRefusal(m, item) == Just(RefusedSuspended)
{
}

lemma T10_Precedence_closed_over_dependency(m: Model, item: WorkItem)
  requires !m.suspended
  requires !SpecOpen(item.state)
  requires !SpecAllDepsResolved(m, item.dependencies)
  ensures eligibilityRefusal(m, item) == Just(RefusedClosedState)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

lemma T10_Precedence_blocked_over_dependency(m: Model, item: WorkItem)
  requires !m.suspended
  requires item.state == Blocked
  requires |item.blockers| > 0
  requires !SpecAllDepsResolved(m, item.dependencies)
  ensures eligibilityRefusal(m, item) == Just(RefusedBlocked)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

// Blocker semantics: the blocker guard requires state == Blocked AND nonempty
// blockers; a nonempty blocker list on a non-Blocked open item is irrelevant.
lemma T10_Blocked_without_blockers_falls_through(m: Model, item: WorkItem)
  requires !m.suspended
  requires item.state == Blocked
  requires |item.blockers| == 0
  requires !SpecAllDepsResolved(m, item.dependencies)
  ensures eligibilityRefusal(m, item) == Just(RefusedDependency)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

lemma T10_Nonempty_blockers_irrelevant_outside_blocked(m: Model, item: WorkItem)
  requires !m.suspended
  requires SpecOpen(item.state)
  requires item.state != Blocked
  requires |item.blockers| > 0
  requires !SpecAllDepsResolved(m, item.dependencies)
  ensures eligibilityRefusal(m, item) == Just(RefusedDependency)
{
  UnresolvedDeps_empty_iff_allResolved(m, item.dependencies);
  IsOpen_iff_SpecOpen(item.state);
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses (concrete, evaluated by the verified functions).
// ---------------------------------------------------------------------------
lemma Nonvacuity_eligible_witness()
  ensures isEligible(
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable))
{
}

lemma Nonvacuity_decomposed_dependency_witness()
  ensures eligibilityRefusal(
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Decomposed, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)) == Just(RefusedDependency)
{
}

lemma Nonvacuity_missing_reference_witness()
  ensures eligibilityRefusal(
      Model(false, [WorkItem("a", Pending, ["missing"], [], Applicable)]),
      WorkItem("a", Pending, ["missing"], [], Applicable)) == Just(RefusedDependency)
{
}

lemma Nonvacuity_blocked_witness()
  ensures eligibilityRefusal(
      Model(false, [WorkItem("a", Blocked, ["b"], ["waiting"], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Blocked, ["b"], ["waiting"], Applicable)) == Just(RefusedBlocked)
{
}

lemma Nonvacuity_suspended_witness()
  ensures eligibilityRefusal(
      Model(true, [WorkItem("a", Pending, [], [], Applicable)]),
      WorkItem("a", Pending, [], [], Applicable)) == Just(RefusedSuspended)
{
}

lemma Nonvacuity_closed_state_witness()
  ensures eligibilityRefusal(
      Model(false, [WorkItem("a", Verified, [], [], Applicable)]),
      WorkItem("a", Verified, [], [], Applicable)) == Just(RefusedClosedState)
{
}

lemma Nonvacuity_inapplicable_dependency_witness()
  ensures eligibilityRefusal(
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], NotApplicable("requalification-pending"))]),
      WorkItem("a", Pending, ["b"], [], Applicable)) == Just(RefusedDependency)
  ensures !isEligible(
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], NotApplicable("requalification-pending"))]),
      WorkItem("a", Pending, ["b"], [], Applicable))
{
}
