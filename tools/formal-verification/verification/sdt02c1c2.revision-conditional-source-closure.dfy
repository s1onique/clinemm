// ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01
//
// NARROW SUCCESSOR MODEL for the source-closure delta of the revision-conditional
// single-document editor-buffer mutation seam. The frozen C1 and C1-C1 models are
// NOT rewritten: this file INCLUDES the verified C1-C1 lifecycle model and states
// only the changed relations, citing the inherited theorems where they suffice.
//
// Changed relations modelled here:
//   C2-F1  immutable plan identity bound to the operation (registry binding)
//   C2-F2  single consumed slot + terminal absorption under plan conflict/replay
//   C2-F3  observation boundary truth (local pre-native refusal vs receiving-side
//          guard vs native invocation vs acknowledgement)
//   C2-F4  validated plan change facts: proven no-change / proven change / unknown,
//          under the host's exact line + EOL semantics
//   C2-F5  conservation of C1-F1..F7 at the composed changed boundary
//
// External premises (explicit, NOT proved here; see the ACT evidence):
//   P1  GuardedHostPremise (inherited): the installed receiving-side guard rejects
//       WITHOUT applying when the model version moved from the captured version.
//   P2  The installed host normalizes inserted line endings to the document EOL and
//       its line model excludes EOL bytes (source-qualified, not native-witnessed).

include "sdt02c1c1.revision-conditional-lifecycle.dfy"

// ---------------------------------------------------------------------------
// C2-F1 / C2-F2 — operation binding to the immutable validated plan
// ---------------------------------------------------------------------------

// One process-local operation record. `key` is the canonical plan identity,
// `rev` the frozen baseline identity (URI + incarnation + version), `bounded`
// whether the plan identity could be established exactly at all.
datatype Rec = Rec(
  hasOp: bool,
  key: nat,
  rev: nat,
  bounded: bool,
  consumed: bool,
  terminal: bool,
  dispatches: nat
)

function Empty(): Rec {
  Rec(false, 0, 0, true, false, false, 0)
}

// The registry reservation rule, mirroring RevisionConditionalOperationRegistry.
// A submission NEVER mutates an existing record: the single slot is opened only
// by the first, admitted submission for that identity.
function BSubmit(r: Rec, key: nat, rev: nat, planBounded: bool): Rec {
  if !r.hasOp then
    Rec(true, key, rev, planBounded, false, false, 0)
  else
    r
}

// Whether the submission is an exact replay of the bound operation.
predicate ExactReplay(r: Rec, key: nat, rev: nat, planBounded: bool) {
  r.hasOp && planBounded && r.bounded && key == r.key && rev == r.rev
}

datatype BindDecision = BNew | BConflict | BReplayPending | BReplayTerminal

function BDecide(r: Rec, key: nat, rev: nat, planBounded: bool): BindDecision {
  if !r.hasOp then BNew
  else if !ExactReplay(r, key, rev, planBounded) then BConflict
  else if r.terminal then BReplayTerminal
  else if r.consumed then BReplayPending
  else BNew
}

// Consume the SINGLE dispatch slot.
function Consume(r: Rec): Rec {
  if r.hasOp && !r.consumed && !r.terminal then
    Rec(r.hasOp, r.key, r.rev, r.bounded, true, r.terminal, r.dispatches + 1)
  else
    r
}

// Enter the terminal phase.
function Complete(r: Rec): Rec {
  if r.hasOp then
    Rec(r.hasOp, r.key, r.rev, r.bounded, r.consumed, true, r.dispatches)
  else
    r
}

// A different plan for the same operation id is an identity conflict, and the
// conflict leaves the bound record — including its receipt and dispatch count —
// exactly as it was.
lemma C2F1_DifferentPlanConflicts(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires r.hasOp
  requires key != r.key || rev != r.rev || !planBounded || !r.bounded
  ensures BDecide(r, key, rev, planBounded) == BConflict
  ensures BSubmit(r, key, rev, planBounded) == r
{
}

// A same-id, same-baseline, DIFFERENT plan can never inherit the original
// receipt, because an exact replay requires the canonical plan identity too.
lemma C2F1_DifferentPlanCannotInheritReceipt(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires r.hasOp
  requires r.key != key
  ensures !ExactReplay(r, key, rev, planBounded)
  ensures BDecide(r, key, rev, planBounded) == BConflict
{
}

// An unbounded (over-cap) plan identity is never treated as the same plan.
lemma C2F1_UnboundedPlanAlwaysConflicts(r: Rec, key: nat, rev: nat)
  requires r.hasOp
  ensures BDecide(r, key, rev, false) == BConflict
  ensures BDecide(r, key, rev, false) != BReplayTerminal
{
}

// The exact same immutable operation may replay its own correlated result.
lemma C2F1_ExactReplayIsTheOnlyReplay(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires BDecide(r, key, rev, planBounded) == BReplayTerminal
  ensures ExactReplay(r, key, rev, planBounded)
  ensures r.terminal
{
}

// A conflict never opens or re-opens the dispatch slot: the reservation is
// refused before any slot can be consumed, and the record is untouched.
lemma C2F1_ConflictNeverDispatches(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires r.hasOp
  requires BDecide(r, key, rev, planBounded) == BConflict
  ensures BSubmit(r, key, rev, planBounded) == r
  ensures BDecide(r, key, rev, planBounded) != BNew
  ensures r.dispatches >= 0
{
  assert BSubmit(r, key, rev, planBounded) == r;
}

// Changing plan does not reopen a terminal operation.
lemma C2F2_PlanChangeDoesNotReopenTerminal(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires r.hasOp && r.terminal
  requires key != r.key
  ensures BSubmit(r, key, rev, planBounded).terminal
  ensures BSubmit(r, key, rev, planBounded) == r
  ensures BDecide(r, key, rev, planBounded) == BConflict
{
  assert BSubmit(r, key, rev, planBounded) == r;
}

// The single dispatch slot is consumed at most once over the whole lifetime.
lemma C2F2_SingleSlotConserved(r: Rec)
  requires r.dispatches <= 1
  requires r.dispatches == 1 ==> r.consumed
  ensures Consume(r).dispatches <= 1
{
  if r.dispatches == 0 {
    assert Consume(r).dispatches <= 1;
  } else {
    assert r.consumed;
    assert Consume(r) == r;
  }
}

// Independent operations remain admissible: a fresh record accepts its own plan.
lemma C2F2_IndependentOperationAdmissible(key: nat, rev: nat)
  ensures BSubmit(Empty(), key, rev, true).hasOp
  ensures BDecide(Empty(), key, rev, true) == BNew
  ensures BSubmit(Empty(), key, rev, true).dispatches == 0
{
}

// ---------------------------------------------------------------------------
// C2-F3 — observation boundary truth
// ---------------------------------------------------------------------------

// The host's own LOCAL pre-native refusal, as a distinct observation.
datatype LocalRefusal = LNone | LStaleBeforeNative | LSubjectChanged

// Whether the native editor primitive was actually invoked.
datatype NativeInvocation = NNotInvoked | NInvoked | NUnknown

// The validated plan change fact.
datatype PlanChange = PProvenNoChange | PProvenChange | PUnknown

datatype EffObs2 = EffObs2(
  cancelledBeforeEffect: bool,
  dispatched: bool,
  acknowledgement: Ack,
  receivingGuardRejected: bool,
  localRefusal: LocalRefusal,
  planChange: PlanChange,
  nativeInvoked: NativeInvocation
)

datatype Outcome2 =
  | O2Committed
  | O2NoOp
  | O2AcceptedChangeUnknown
  | O2RejectedStale
  | O2RejectedRefused
  | O2RejectedUnknown
  | O2Cancelled
  | O2Indeterminate
  | O2Unavailable

// The successor classifier: the production classifyRevisionConditionalOutcome.
function Classify2(a: Admission, e: EffObs2): Outcome2 {
  match a
  case Refused(r) =>
    if r == RStaleRevision then O2RejectedStale else O2RejectedRefused
  case Admitted =>
    if e.cancelledBeforeEffect then O2Cancelled
    else if !e.dispatched then O2Unavailable
    else if e.localRefusal == LStaleBeforeNative then O2RejectedStale
    else if e.localRefusal == LSubjectChanged then O2RejectedRefused
    else if e.acknowledgement == AckAmbiguous then O2Indeterminate
    else if e.acknowledgement == AckAccepted then
      (if e.planChange == PProvenNoChange then O2NoOp
       else if e.planChange == PProvenChange then O2Committed
       else O2AcceptedChangeUnknown)
    else if e.acknowledgement == AckRejected then
      (if e.receivingGuardRejected then O2RejectedStale else O2RejectedUnknown)
    else O2Indeterminate
}

// The binding contract: a local pre-native refusal means the native primitive
// was NOT invoked, and a positively established guard rejection means the
// native primitive WAS invoked and no local refusal was made.
predicate BindingConsistent(e: EffObs2) {
  (e.localRefusal != LNone ==> e.nativeInvoked == NNotInvoked) &&
  (e.receivingGuardRejected ==> e.nativeInvoked == NInvoked && e.localRefusal == LNone)
}

// A LOCAL pre-native refusal is never a receiving-side guard observation.
lemma C2F3_LocalRefusalIsNeverGuardRejection(e: EffObs2)
  requires BindingConsistent(e)
  requires e.localRefusal != LNone
  ensures !e.receivingGuardRejected
  ensures e.nativeInvoked == NNotInvoked
  ensures e.nativeInvoked != NInvoked
{
}

// The local refusal carries its OWN typed cause: the outcome does not depend on
// the receiving-guard flag at all.
lemma C2F3_LocalRefusalOutcomeIndependentOfGuardFlag(
  e: EffObs2, guardFlag: bool, planChange: PlanChange, acknowledgement: Ack)
  requires e.dispatched && !e.cancelledBeforeEffect
  requires e.localRefusal == LStaleBeforeNative
  ensures Classify2(Admitted, e) == O2RejectedStale
  ensures Classify2(Admitted, EffObs2(e.cancelledBeforeEffect, e.dispatched, acknowledgement,
          guardFlag, e.localRefusal, planChange, e.nativeInvoked)) == O2RejectedStale
{
}

// A consumed adapter dispatch slot does NOT establish that the native call was
// invoked: the invocation dimension is an OBSERVATION, not a classification
// input, so an unobservable invocation never promotes a slot to a native call.
lemma C2F3_ConsumedSlotDoesNotEstablishNativeInvocation(planChange: PlanChange)
  ensures Classify2(Admitted, EffObs2(false, true, AckAccepted, false, LNone, planChange, NUnknown))
        == Classify2(Admitted, EffObs2(false, true, AckAccepted, false, LNone, planChange, NInvoked))
  ensures Classify2(Admitted, EffObs2(false, true, AckAccepted, false, LNone, planChange, NUnknown))
        == Classify2(Admitted, EffObs2(false, true, AckAccepted, false, LNone, planChange, NNotInvoked))
{
}

// A bare false acknowledgement establishes no cause (the inherited C1-F2
// readback lemmas cover why a later readback cannot supply one either).
lemma C2F3_BareFalseIsUnknownNotStale(cancelled: bool, dispatched: bool, planChange: PlanChange)
  ensures Classify2(Admitted, EffObs2(cancelled, dispatched, AckRejected, false, LNone, planChange, NInvoked))
        == (if cancelled then O2Cancelled else if !dispatched then O2Unavailable else O2RejectedUnknown)
{
}

// ---------------------------------------------------------------------------
// C2-F4 — validated plan change facts under exact line/EOL semantics
// ---------------------------------------------------------------------------

datatype EolKind = ELf | ECrlf | EUnsupported

// The plan change fact of the production `planChangeFact`: an unsupported or
// unestablished EOL can only ever be UNKNOWN.
function PlanFact(eol: EolKind, unchangedUnderHost: bool): PlanChange {
  if eol == EUnsupported then PUnknown
  else if unchangedUnderHost then PProvenNoChange
  else PProvenChange
}

// Soundness premise: a PROVEN fact must match the host semantics.
predicate PlanFactSound(fact: PlanChange, unchangedUnderHost: bool) {
  (fact == PProvenNoChange ==> unchangedUnderHost) &&
  (fact == PProvenChange ==> !unchangedUnderHost) &&
  (fact == PUnknown ==> true)
}

lemma C2F4_UnsupportedEolIsUnknown(unchangedUnderHost: bool)
  ensures PlanFact(EUnsupported, unchangedUnderHost) == PUnknown
{
}

lemma C2F4_UnestablishedFactIsSound(fact: PlanChange, unchangedUnderHost: bool)
  requires PlanFactSound(fact, unchangedUnderHost)
  ensures fact == PProvenNoChange ==> unchangedUnderHost
  ensures fact == PProvenChange ==> !unchangedUnderHost
{
}

// A confirmed acceptance with an UNKNOWN plan fact can never be a proved
// changing effect, and an unestablished no-op can never yield a no-op claim.
lemma C2F4_AcceptedWithUnknownNeverProvesChange(cancelled: bool, dispatched: bool)
  ensures Classify2(Admitted, EffObs2(cancelled, dispatched, AckAccepted, false, LNone, PUnknown, NInvoked))
        == (if cancelled then O2Cancelled else if !dispatched then O2Unavailable
            else O2AcceptedChangeUnknown)
  ensures Classify2(Admitted, EffObs2(cancelled, dispatched, AckAccepted, false, LNone, PUnknown, NInvoked))
        != O2Committed
{
}

lemma C2F4_CommittedRequiresProvenChange(cancelled: bool, dispatched: bool, fact: PlanChange)
  requires Classify2(Admitted, EffObs2(cancelled, dispatched, AckAccepted, false, LNone, fact, NInvoked))
        == O2Committed
  ensures fact == PProvenChange
{
}

lemma C2F4_NoOpRequiresProvenNoChange(cancelled: bool, dispatched: bool, fact: PlanChange)
  requires Classify2(Admitted, EffObs2(cancelled, dispatched, AckAccepted, false, LNone, fact, NInvoked))
        == O2NoOp
  ensures fact == PProvenNoChange
{
}


// ---- concrete line model: the LF-split defect vs the host line model --------
//
// A document is a sequence of host lines (EOL bytes excluded, as the host
// `lineAt(i).text` excludes them). A replacement plan is a list of inserted
// SEGMENTS: the host normalizes every inserted line ending to the document EOL,
// so the segments are the inserted text split at the document EOL — which is
// exactly the production `normalizeInsertedText` + `split(eol)` pair.
//
// A plan is a NO-OP exactly when the resulting line array equals the frozen one.

// The line array a CRLF document's TEXT yields when split on "\n" alone: every
// line except the last keeps its trailing CR (char 13). This is precisely the
// predecessor's `baselineText.split("\n")`.
function WrongCrlfLines(lines: seq<seq<nat>>): seq<seq<nat>>
  decreases |lines|
{
  if |lines| == 0 then []
  else if |lines| == 1 then [lines[0]]
  else [lines[0] + [13]] + WrongCrlfLines(lines[1..])
}

// The replaced middle: the first inserted segment joins the start-line prefix,
// the last joins the end-line suffix, the segments between are lines of their
// own — exactly what splitting the normalized inserted text produces.
function Middle(prefix: seq<nat>, segs: seq<seq<nat>>, suffix: seq<nat>): seq<seq<nat>>
  requires |segs| >= 1
  decreases |segs|
{
  if |segs| == 1 then [prefix + segs[0] + suffix]
  else [prefix + segs[0]] + Middle([], segs[1..], suffix)
}

function ApplyPlanLines(
  lines: seq<seq<nat>>, sl: nat, sc: nat, el: nat, ec: nat, segs: seq<seq<nat>>
): seq<seq<nat>>
  requires sl <= el < |lines|
  requires sc <= |lines[sl]|
  requires ec <= |lines[el]|
  requires |segs| >= 1
{
  lines[..sl] + Middle(lines[sl][..sc], segs, lines[el][ec..]) + lines[el + 1..]
}

// Helper: inserting a segment list into an EMPTY prefix/suffix reproduces it.
lemma MiddleIdentity(segs: seq<seq<nat>>)
  requires |segs| >= 1
  ensures Middle([], segs, []) == segs
  decreases |segs|
{
  if |segs| == 1 {
    assert segs == [segs[0]];
    assert [] + segs[0] + [] == segs[0];
    assert Middle([], segs, []) == [segs[0]];
  } else {
    MiddleIdentity(segs[1..]);
    assert Middle([], segs, []) == [[] + segs[0]] + Middle([], segs[1..], []);
    assert [] + segs[0] == segs[0];
    assert [segs[0]] + segs[1..] == segs;
  }
}

// Helper: a single inserted segment with empty prefix/suffix.
lemma MiddleSingle(seg: seq<nat>)
  ensures Middle([], [seg], []) == [seg]
{
  assert [seg][0] == seg;
  assert [] + seg + [] == seg;
  assert Middle([], [seg], []) == [seg];
}

// The abstract frozen document "alpha\r\nbeta" as host lines.
function AlphaBetaLines(): seq<seq<nat>> {
  [[97, 108, 112, 104, 97], [98, 101, 116, 97]]
}

// The two-segment identity replacement "alpha\nbeta" (host-normalized).
function AlphaBetaSegments(): seq<seq<nat>> {
  [[97, 108, 112, 104, 97], [98, 101, 116, 97]]
}

// POSITIVE WITNESS: with the HOST line model, the CRLF identity plan is a no-op.
lemma C2F4_WitnessCrlfIdentityPlanIsNoChange()
  ensures ApplyPlanLines(AlphaBetaLines(), 0, 0, 1, 4, AlphaBetaSegments()) == AlphaBetaLines()
{
  var expected: seq<seq<nat>> := [[97, 108, 112, 104, 97], [98, 101, 116, 97]];
  assert AlphaBetaLines() == expected;
  assert AlphaBetaSegments() == expected;
  assert AlphaBetaLines()[..0] == [];
  assert AlphaBetaLines()[1 + 1..] == [];
  assert AlphaBetaLines()[0][..0] == [];
  assert AlphaBetaLines()[1][4..] == [];
  MiddleIdentity(expected);
  assert ApplyPlanLines(AlphaBetaLines(), 0, 0, 1, 4, AlphaBetaSegments()) == expected;
}

// NEGATIVE WITNESS (the R3 defect): the same plan applied to the LF-split line
// array is a FALSE change — a different line array, hence a false proven change.
lemma C2F4_WitnessLfSplitMisreportsCrlfIdentityPlan()
  ensures WrongCrlfLines(AlphaBetaLines()) == [[97, 108, 112, 104, 97, 13], [98, 101, 116, 97]]
  ensures ApplyPlanLines(WrongCrlfLines(AlphaBetaLines()), 0, 0, 1, 4, AlphaBetaSegments())
        != WrongCrlfLines(AlphaBetaLines())
{
  var wrong: seq<seq<nat>> := [[97, 108, 112, 104, 97, 13], [98, 101, 116, 97]];
  var wrongFirst: seq<seq<nat>> := [[97, 108, 112, 104, 97, 13]];
  var tail: seq<seq<nat>> := [[98, 101, 116, 97]];
  var rebuilt: seq<seq<nat>> := [[97, 108, 112, 104, 97], [98, 101, 116, 97]];
  assert WrongCrlfLines(tail) == tail;
  assert AlphaBetaLines()[0] + [13] == [97, 108, 112, 104, 97, 13];
  assert WrongCrlfLines(AlphaBetaLines()) == wrongFirst + tail;
  assert WrongCrlfLines(AlphaBetaLines()) == wrong;
  assert WrongCrlfLines(AlphaBetaLines())[0][..0] == [];
  assert WrongCrlfLines(AlphaBetaLines())[1][4..] == [];
  MiddleIdentity(rebuilt);
  assert ApplyPlanLines(WrongCrlfLines(AlphaBetaLines()), 0, 0, 1, 4, AlphaBetaSegments()) == rebuilt;
}

// A genuine CRLF change is a proven change under the host line model.
lemma C2F4_WitnessCrlfGenuineChange()
  ensures ApplyPlanLines(AlphaBetaLines(), 0, 0, 0, 5, [[65, 76, 80, 72, 88]]) != AlphaBetaLines()
{
  var segs: seq<seq<nat>> := [[65, 76, 80, 72, 88]];
  assert AlphaBetaLines()[..0] == [];
  assert AlphaBetaLines()[0 + 1..] == [[98, 101, 116, 97]];
  assert AlphaBetaLines()[0][5..] == [];
  assert segs == [segs[0]];
  MiddleSingle(segs[0]);
  assert Middle([], segs, []) == [segs[0]];
  assert Middle(AlphaBetaLines()[0][..0], segs, AlphaBetaLines()[0][5..]) == segs;
  assert ApplyPlanLines(AlphaBetaLines(), 0, 0, 0, 5, segs)
        == [[65, 76, 80, 72, 88], [98, 101, 116, 97]];
}

// LF positive control: the same identity plan over LF lines is a no-op too.
lemma C2F4_WitnessLfIdentityPlanIsNoChange()
  ensures ApplyPlanLines(AlphaBetaLines(), 0, 0, 1, 4, AlphaBetaSegments()) == AlphaBetaLines()
{
  C2F4_WitnessCrlfIdentityPlanIsNoChange();
}

// ---------------------------------------------------------------------------
// C2-F5 — conservation of the inherited C1-F1..F7 at the changed boundary
// ---------------------------------------------------------------------------

// Lift an inherited outcome into the successor outcome space.
function Lift(o: Outcome): Outcome2 {
  match o
  case OCommitted => O2Committed
  case ONoOp => O2NoOp
  case ORejectedStale => O2RejectedStale
  case ORejectedRefused => O2RejectedRefused
  case ORejectedUnknown => O2RejectedUnknown
  case OCancelled => O2Cancelled
  case OIndeterminate => O2Indeterminate
  case OUnavailable => O2Unavailable
}

// A bit-exact map from the inherited no-op dimension to the successor fact.
function ToPlan(noOp: bool): PlanChange {
  if noOp then PProvenNoChange else PProvenChange
}

// For an observation with no local refusal and a KNOWN plan fact, the successor
// classifier agrees exactly with the inherited C1-C1 classifier. The C1-C1
// theorems therefore carry over unchanged at the composed changed boundary.
lemma C2F5_KnownFactsAgreeWithInheritedClassifier(
  a: Admission, cb: bool, ed: bool, ack: Ack, gr: bool, noOp: bool, nv: NativeInvocation)
  ensures Classify2(a, EffObs2(cb, ed, ack, gr, LNone, ToPlan(noOp), nv)) == Lift(Classify(a, EffObs(cb, ed, ack, gr, noOp)))
{
}

// A refused admission is preserved verbatim (C1-F1/C1-F5 remain in force).
lemma C2F5_RefusalPreserved(r: Refusal, cb: bool, ed: bool, ack: Ack, gr: bool, noOp: bool)
  ensures Classify2(Refused(r), EffObs2(cb, ed, ack, gr, LNone, ToPlan(noOp), NUnknown))
        == Lift(Classify(Refused(r), EffObs(cb, ed, ack, gr, noOp)))
{
}

// The inherited terminal-absorption / single-slot / no-disk lemmas (C1-F4,
// C1-F7) are stated over the inherited lifecycle, which this successor does not
// weaken: the composed adapter still runs that Step/Run relation. Cited, not
// duplicated: C1F4_TerminalAbsorption, C1F4_SecondDispatchRefused,
// C1F7_RunNeverWritesDisk.
lemma C2F5_InheritedLifecycleStillApplies(evs: seq<Ev>)
  ensures !Run(evs).diskWritten
{
  C1F7_RunNeverWritesDisk(evs);
}

