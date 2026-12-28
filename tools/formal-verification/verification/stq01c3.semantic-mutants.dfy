// ACT-CLINEMM-STQ-01-C3 — SEMANTIC MUTANTS of the changed receiving contract.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE for this file.
//
// Each mutant changes EXACTLY ONE load-bearing semantic of the model and each
// accompanying lemma states the property that mutant is required to VIOLATE.
// A correct formalization therefore makes `dafny verify` on THIS file report
// errors (the mutants are killed). Mutants are NEVER part of the verified
// model and never committed into production.
//
//   dafny verify tools/formal-verification/verification/stq01c3.semantic-mutants.dfy
//   -> expected: errors, one per mutated property (N1..N6)
include "stq01c3.completion-commit-eligibility.dfy"

// ---------------------------------------------------------------------------
// N1 — REMOVE THE NON-SUCCESS VETO: a committed report plus an authorizing
// incumbent state would commit an accepted same-occurrence abort.
// ---------------------------------------------------------------------------
function DecideN1(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  IncumbentDecision(i)
}
lemma MutantN1MustBeRejected(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures DecideN1(o, occ, i, s) != CommitSuccess
{
}

// ---------------------------------------------------------------------------
// N2 — DEFERRED RESURRECTION: a retained marker releases an accepted
// non-success occurrence as a successful commit.
// ---------------------------------------------------------------------------
function ReleaseN2(m: Marker, o: Outcome, occ: Occurrence): ReleaseDecision {
  match m
  case MarkerAbsent => ReleaseNoMarker
  case MarkerForAnotherOccurrence => ReleaseNoMarker
  case MarkerForThisOccurrence => ReleaseCommit
}
lemma MutantN2MustBeRejected(m: Marker, o: Outcome, occ: Occurrence)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures ReleaseN2(m, o, occ) != ReleaseCommit
{
}

// ---------------------------------------------------------------------------
// N3 — FOREIGN OCCURRENCE LENDS ITS VETO: another occurrence's abort withholds
// (and a stale marker releases) the CURRENT occurrence.
// ---------------------------------------------------------------------------
function DecideN3(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  if o == AcceptedNonSuccess then WithholdResumable else IncumbentDecision(i)
}
lemma MutantN3MustBeRejected(o: Outcome, i: Incumbent, s: Site)
  ensures DecideN3(o, ForeignOccurrence, i, s) == IncumbentDecision(i)
{
}
function ReleaseN3(m: Marker, o: Outcome, occ: Occurrence): ReleaseDecision {
  match m
  case MarkerAbsent => ReleaseNoMarker
  case MarkerForAnotherOccurrence => ReleaseCommit
  case MarkerForThisOccurrence =>
    if IsCurrentAcceptedNonSuccess(o, occ) then ReleaseWithhold else ReleaseCommit
}
lemma MutantN3MarkerMustBeRejected(o: Outcome, occ: Occurrence)
  ensures ReleaseN3(MarkerForAnotherOccurrence, o, occ) == ReleaseNoMarker
{
}

// ---------------------------------------------------------------------------
// N4a — SUPPRESS A GENUINE CURRENT SUCCESS: the guard also withholds an
// accepted success (a legitimate completion is lost).
// ---------------------------------------------------------------------------
function DecideN4a(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  if occ == CurrentOccurrence then WithholdResumable else IncumbentDecision(i)
}
lemma MutantN4aMustBeRejected(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires !IsCurrentAcceptedNonSuccess(o, occ)
  ensures DecideN4a(o, occ, i, s) == IncumbentDecision(i)
{
}

// ---------------------------------------------------------------------------
// N4b — BYPASS AN INCUMBENT HOLD / DENIAL: an accepted success commits even
// though the incumbent authority holds or denies it.
// ---------------------------------------------------------------------------
function DecideN4b(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  CommitSuccess
}
lemma MutantN4bMustBeRejected(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires !IsCurrentAcceptedNonSuccess(o, occ)
  ensures i == IncumbentHeld ==> DecideN4b(o, occ, i, s) == HoldDeferred
  ensures i == IncumbentDenied ==> DecideN4b(o, occ, i, s) == DenyUnqualified
{
}

// ---------------------------------------------------------------------------
// N5 — PROMOTE UNESTABLISHED TO POSITIVE AUTHORIZATION: an unknown accepted
// outcome authorizes a successful commit on its own.
// ---------------------------------------------------------------------------
function DecideN5(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  if o == Unestablished then CommitSuccess
  else if IsCurrentAcceptedNonSuccess(o, occ) then WithholdResumable
  else IncumbentDecision(i)
}
lemma MutantN5MustBeRejected(i: Incumbent, occ: Occurrence, s: Site)
  ensures DecideN5(Unestablished, occ, i, s) == CommitSuccess ==> i == IncumbentEligible
{
}

// ---------------------------------------------------------------------------
// N5b — TREAT UNCERTAINTY AS A PROVED ABORT: an unestablished outcome vetoes a
// genuine eligible completion.
// ---------------------------------------------------------------------------
function DecideN5b(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  if o == Unestablished then WithholdResumable
  else if IsCurrentAcceptedNonSuccess(o, occ) then WithholdResumable
  else IncumbentDecision(i)
}
lemma MutantN5bMustBeRejected(i: Incumbent, occ: Occurrence, s: Site)
  ensures DecideN5b(Unestablished, occ, i, s) == IncumbentDecision(i)
{
}

// ---------------------------------------------------------------------------
// N6 — CONFLATE NON-SUCCESS WITH REPORT ERASURE / OBLIGATION CLEARING: the
// withheld step drops the retained report and clears the independent
// owned-result obligation.
// ---------------------------------------------------------------------------
function NextMarkerN6(m: Marker, o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Marker {
  if IsCurrentAcceptedNonSuccess(o, occ) then MarkerAbsent
  else if i == IncumbentEligible then MarkerAbsent
  else if i == IncumbentHeld then MarkerForThisOccurrence
  else m
}
function StepN6(st: HostState, o: Outcome, occ: Occurrence, i: Incumbent, s: Site): HostState {
  if IsCurrentAcceptedNonSuccess(o, occ) then
    HostState(false, false, NextMarkerN6(st.marker, o, occ, i, s), WithholdResumable)
  else
    HostState(st.reportRetained, st.obligationOutstanding,
      NextMarkerN6(st.marker, o, occ, i, s), IncumbentDecision(i))
}
lemma MutantN6MustBeRejected(m: Marker, d: Decision, o: Outcome, occ: Occurrence, i: Incumbent,
  s: Site)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures StepN6(HostState(true, true, m, d), o, occ, i, s).reportRetained
  ensures StepN6(HostState(true, true, m, d), o, occ, i, s).obligationOutstanding
{
}
