// ============================================================================
// ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01
// W1 — F02 SUCCESSOR MODEL: THE BOUNDED, ORDERED, DUAL-BUFFER OBSERVATION
//      HISTORY PRESERVATION SEMANTICS
// ============================================================================
//
// SUBJECT (production bytes at ENTRY HEAD
//   61fcbd07b356af5c4c35aec3c4d62d723c100bf9,
//   SHA-256 b5e8914fb9a742ccc2695f2b9f700249edf867c4e486668dfd801b350022572b):
//   sdk/packages/shared/src/agents/execution-stagnation.ts
//     MAX_RETAINED_OBSERVATION_IDS = 32
//     mergeObservationHistory
//     observationEstablishedNewEvidence
//     foldExecutionRound / applyExecutionStagnationDecision (inject reset)
//
// PREDECESSOR STATUS (HISTORICAL, SUPERSEDED, PRESERVED BYTE-EXACT)
//   The parent model tools/formal-verification/verification/
//   espc02.epistemic-progress-authority.dfy modelled `seen: set<Identity>`
//   with `Fold(...).seen == s.seen + r.identities` and proved
//   F02_HistoryMonotone (`s.seen <= Fold(...).seen`). That abstract claim is
//   HISTORICAL and FALSE of the real production seam: the real retained
//   history is bounded to 32 ORDERED identities held in TWO buffers and
//   EVICTS the oldest identity on overflow. This file is the operative F02
//   qualification; the parent file is preserved byte-exact as a historical
//   receipt and is NOT part of the C1 proof-bearing include set.
//   See F02_UnboundedMonotoneIsFalse below for the eviction-boundary
//   counterexample against that superseded abstraction.
//
// PINNED Dafny 4.11.0. No assume / axiom / {:verify false}.

datatype Identity = Identity(id: nat)

datatype RoundKind = Edited | Executed | Awaiting | Inspected | Failed | Idle

datatype Policy = Policy(
  threshold: nat,
  episodeAllowance: nat,
  runCeiling: nat,
  graceBound: nat,
  enabled: bool
)

datatype RawObservation = RawObservation(
  producerAuthenticated: bool,
  scopeBound: bool,
  outcomePositive: bool,
  identities: seq<Identity>
)

datatype Accounting = Accounting(
  streak: nat,
  episodeCharges: nat,
  runCharges: nat,
  novel: nat,
  // ACT-CLINEMM-ESPC-03-C1-C6 — F01/F02: the INDEPENDENT over-bound
  // continuation run (`exhaustedContinuationRounds` in production). It counts
  // CONSECUTIVE admitted-novel inspections whose continuation entitlement was
  // already spent, and it is DISCHARGED by an authorized injection, by an
  // entitled advance, and by qualified progress.
  overBound: nat,
  observationIds: seq<Identity>,
  seenObservationIds: seq<Identity>
)

// The production retention bound, discovered at entry:
// MAX_RETAINED_OBSERVATION_IDS = 32. The model is PARAMETERISED by `cap` so
// every theorem holds for an arbitrary capacity; the production correspondence
// pairing uses this exact value.
const PRODUCTION_CAPACITY: nat := 32

function Initial(): Accounting {
  Accounting(0, 0, 0, 0, 0, [], [])
}

predicate NoDuplicates(s: seq<Identity>) {
  forall i, j :: 0 <= i < j < |s| ==> s[i] != s[j]
}

function ToSet(s: seq<Identity>): set<Identity> {
  set x | x in s :: x
}

// ============================================================================
// F02a — THE CANONICAL BOUNDED MERGE
// ============================================================================

// Stable first-occurrence de-duplication, left to right (existing then incoming).
function DedupeAcc(s: seq<Identity>, present: set<Identity>): seq<Identity>
  decreases |s|
{
  if |s| == 0 then []
  else if s[0] in present then DedupeAcc(s[1..], present)
  else [s[0]] + DedupeAcc(s[1..], present + {s[0]})
}

function Dedupe(s: seq<Identity>): seq<Identity> {
  DedupeAcc(s, {})
}

// The retained tail: the MOST RECENT `cap` identities.
function TruncateTail(s: seq<Identity>, cap: nat): seq<Identity> {
  if |s| <= cap then s else s[|s| - cap ..]
}

// EXACT production mergeObservationHistory:
//   empty incoming  -> existing unchanged
//   otherwise       -> the most recent `cap` elements of the stable
//                      first-occurrence de-duplication of existing then incoming
function MergeHist(existing: seq<Identity>, incoming: seq<Identity>, cap: nat): seq<Identity> {
  if |incoming| == 0 then existing
  else TruncateTail(Dedupe(existing + incoming), cap)
}

// ============================================================================
// F02b — EXACT OBSERVATION ADMISSION
// ============================================================================

predicate Admissible(r: RawObservation) {
  r.producerAuthenticated && r.scopeBound && r.outcomePositive && |r.identities| > 0
}

// The comparison reference is the UNION OF BOTH RETAINED BUFFERS.
function ComparisonUnion(a: Accounting): set<Identity> {
  ToSet(a.seenObservationIds) + ToSet(a.observationIds)
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F03 / P02 (AMENDED).
//
// THE PREDECESSOR EQUATION WAS ALL-INCOMING-UNSEEN:
//   `|incoming| > 0 && forall x :: x in incoming ==> x !in ComparisonUnion(a)`
// That is NOT what the incumbent computes. PRODUCTION
// (`observationEstablishedNewEvidence`) scans the COMPLETE incoming identity
// sequence and returns TRUE on the FIRST identity absent from the retained
// union — a NON-EMPTY DIFFERENCE, not a universal. A batch that mixes known
// and new identities IS novel; a duplicate-only or all-known batch is NOT.
predicate NovelIdentities(a: Accounting, incoming: seq<Identity>) {
  |incoming| > 0 && exists x :: x in incoming && x !in ComparisonUnion(a)
}

predicate EstablishesNewEvidence(a: Accounting, r: RawObservation) {
  Admissible(r) && NovelIdentities(a, r.identities)
}

// ============================================================================
// THE TRANSITIONS (foldExecutionRound + applyExecutionStagnationDecision inject)
// ============================================================================

predicate ProductiveKind(k: RoundKind) {
  k == Edited || k == Executed || k == Awaiting
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P03/P06: THE ENTITLED ADVANCE.
// Production (foldExecutionRound, the `continuationGranted` branch) RESETS the
// consecutive non-advancement streak to ZERO, consumes exactly ONE grace,
// CONSERVES the episode and run charges, and DISCHARGES the over-bound run.
// The predecessor model here preserved `a.streak`, which is FALSE of the
// incumbent.
function Advancing(a: Accounting, r: RawObservation, cap: nat): Accounting {
  Accounting(0, a.episodeCharges, a.runCharges, a.novel + 1, 0,
    MergeHist(a.observationIds, r.identities, cap),
    MergeHist(a.seenObservationIds, r.identities, cap))
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P03: THE EXHAUSTED-ENTITLEMENT ADVANCE.
// An admitted-novel inspection past the finite continuation bound is NOT a
// non-advancing round: the streak is broken to zero, the entitlement is
// CONSERVED exactly, the episode/run charges are conserved, and the
// INDEPENDENT over-bound containment advances.
function ExhaustedAdvance(a: Accounting, r: RawObservation, cap: nat): Accounting {
  Accounting(0, a.episodeCharges, a.runCharges, a.novel, a.overBound + 1,
    MergeHist(a.observationIds, r.identities, cap),
    MergeHist(a.seenObservationIds, r.identities, cap))
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P03: A GENUINE NON-ADVANCING ROUND.
// The streak climbs once; the INDEPENDENT over-bound counter is CONSERVED
// (it counts consecutive over-bound NOVEL inspections only, and is never a
// substitute bound for the streak).
function Charged(a: Accounting, r: RawObservation, cap: nat): Accounting {
  Accounting(a.streak + 1, a.episodeCharges, a.runCharges, a.novel, a.overBound,
    MergeHist(a.observationIds, r.identities, cap),
    MergeHist(a.seenObservationIds, r.identities, cap))
}

// ACT-CLINEMM-ESPC-03-C1-C6 — P03: QUALIFIED PROGRESS.
// Resolves the episode (streak 0, episode charges 0, novelty allowance 0) and
// DISCHARGES the over-bound run; the RUN-scoped ceiling is conserved.
function Productive(a: Accounting, r: RawObservation, cap: nat): Accounting {
  Accounting(0, 0, a.runCharges, 0, 0,
    [],
    MergeHist(a.seenObservationIds, r.identities, cap))
}

// The fold, in production's own branch order.
function Fold(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat): Accounting {
  if k == Inspected && EstablishesNewEvidence(a, r) && a.novel < p.graceBound then
    Advancing(a, r, cap)
  else if k == Inspected && EstablishesNewEvidence(a, r) then
    ExhaustedAdvance(a, r, cap)
  else if ProductiveKind(k) then
    Productive(a, r, cap)
  else
    Charged(a, r, cap)
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F02.
// applyExecutionStagnationDecision(inject): observationIds reset to [],
// seenObservationIds PRESERVED, noveltyAdvances PRESERVED (entitlement is never
// replenished by an injection), episode+run charged once, and the INDEPENDENT
// over-bound run DISCHARGED (production returns `exhaustedContinuationRounds: 0`).
function Inject(a: Accounting, cap: nat): Accounting {
  Accounting(0, a.episodeCharges + 1, a.runCharges + 1, a.novel, 0,
    [],
    a.seenObservationIds)
}

// ============================================================================
// ELEMENTARY MERGE LEMMAS (F02a foundations)
// ============================================================================

lemma TruncateTailProperties(s: seq<Identity>, cap: nat)
  ensures |TruncateTail(s, cap)| <= cap
  ensures forall x :: x in TruncateTail(s, cap) ==> x in s
  ensures NoDuplicates(s) ==> NoDuplicates(TruncateTail(s, cap))
{
}

lemma DedupeAccNoDuplicates(s: seq<Identity>, present: set<Identity>)
  ensures NoDuplicates(DedupeAcc(s, present))
  ensures forall x :: x in DedupeAcc(s, present) ==> x in s
  ensures forall x :: x in s && x !in present ==> x in DedupeAcc(s, present)
  ensures forall x :: x in DedupeAcc(s, present) ==> x !in present
  decreases |s|
{
  if |s| == 0 {
  } else if s[0] in present {
    DedupeAccNoDuplicates(s[1..], present);
  } else {
    DedupeAccNoDuplicates(s[1..], present + {s[0]});
    assert forall x :: x in DedupeAcc(s[1..], present + {s[0]}) ==> x != s[0];
  }
}

lemma DedupeProperties(s: seq<Identity>)
  ensures NoDuplicates(Dedupe(s))
  ensures forall x :: x in Dedupe(s) <==> x in s
{
  DedupeAccNoDuplicates(s, {});
}

lemma ToSetHeadTail(e: seq<Identity>)
  requires |e| > 0
  ensures ToSet(e) == ToSet(e[1..]) + {e[0]}
{
  forall x: Identity
    ensures x in ToSet(e) <==> x in ToSet(e[1..]) + {e[0]}
  {
    if x in ToSet(e) {
      assert x in e;
      assert exists i :: 0 <= i < |e| && e[i] == x;
      var i :| 0 <= i < |e| && e[i] == x;
      if i > 0 {
        assert e[1..][i - 1] == e[i];
        assert x in e[1..];
      } else {
        assert x == e[0];
      }
    }
    if x in ToSet(e[1..]) + {e[0]} {
      if x in ToSet(e[1..]) {
        assert x in e[1..];
        assert x in e;
      } else {
        assert x == e[0];
        assert x in e;
      }
    }
  }
}

// The stable-prefix property: when the existing buffer is duplicate-free,
// the de-duplication keeps every existing identity IN ITS ORIGINAL POSITION
// and appends only the genuinely new incoming identities, in incoming order.
// This is what "a retained duplicate does not move its position" means.
lemma DedupeAccConcat(e: seq<Identity>, i: seq<Identity>, present: set<Identity>)
  requires NoDuplicates(e)
  requires forall x :: x in e ==> x !in present
  ensures DedupeAcc(e + i, present) == e + DedupeAcc(i, present + ToSet(e))
  decreases |e|
{
  if |e| == 0 {
    assert e + i == i;
    assert present + ToSet(e) == present;
  } else {
    assert e[0] !in present;
    assert (e + i)[0] == e[0];
    assert (e + i)[1..] == e[1..] + i;
    assert forall x :: x in e[1..] ==> x !in present + {e[0]};
    DedupeAccConcat(e[1..], i, present + {e[0]});
    ToSetHeadTail(e);
    assert present + {e[0]} + ToSet(e[1..]) == present + ToSet(e);
  }
}

lemma F02a_DedupeExistingPrefixStable(e: seq<Identity>, i: seq<Identity>)
  requires NoDuplicates(e)
  ensures |Dedupe(e + i)| >= |e|
  ensures forall k :: 0 <= k < |e| ==> Dedupe(e + i)[k] == e[k]
  ensures forall x :: x in Dedupe(e + i) ==> x in e || x in i
{
  DedupeAccConcat(e, i, {});
  DedupeAccNoDuplicates(i, ToSet(e));
  var rest := DedupeAcc(i, ToSet(e));
  assert Dedupe(e + i) == DedupeAcc(e + i, {});
  assert DedupeAcc(e + i, {}) == e + DedupeAcc(i, {} + ToSet(e));
  assert {} + ToSet(e) == ToSet(e);
  assert DedupeAcc(i, {} + ToSet(e)) == rest;
  assert Dedupe(e + i) == e + rest;
  assert |e + rest| == |e| + |rest|;
  assert forall x :: x in rest ==> x in i;
}

lemma F02a_MergeNoDuplicates(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires NoDuplicates(existing)
  ensures NoDuplicates(MergeHist(existing, incoming, cap))
{
  if |incoming| == 0 {
  } else {
    DedupeProperties(existing + incoming);
    TruncateTailProperties(Dedupe(existing + incoming), cap);
  }
}

lemma F02a_MergeCapacity(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires |existing| <= cap
  ensures |MergeHist(existing, incoming, cap)| <= cap
{
  if |incoming| == 0 {
  } else {
    TruncateTailProperties(Dedupe(existing + incoming), cap);
  }
}

lemma F02a_MergeNoFabrication(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  ensures forall x :: x in MergeHist(existing, incoming, cap) ==> x in existing || x in incoming
{
  if |incoming| == 0 {
  } else {
    DedupeProperties(existing + incoming);
    TruncateTailProperties(Dedupe(existing + incoming), cap);
    assert forall x :: x in existing + incoming ==> x in existing || x in incoming;
  }
}

lemma F02a_MergeEmptyIncomingPreserves(existing: seq<Identity>, cap: nat)
  ensures MergeHist(existing, [], cap) == existing
{
}

// Exact bounded-tail forms: the retained result IS the most recent tail of the
// stable de-duplication. Within capacity it is the whole stable de-duplication.
lemma F02a_MergeWithinCapacityIsExactDedupe(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires |incoming| > 0
  requires |Dedupe(existing + incoming)| <= cap
  ensures MergeHist(existing, incoming, cap) == Dedupe(existing + incoming)
{
}

lemma F02a_MergeOverflowIsRetainedTail(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires |incoming| > 0
  requires |Dedupe(existing + incoming)| > cap
  ensures MergeHist(existing, incoming, cap) == Dedupe(existing + incoming)[|Dedupe(existing + incoming)| - cap ..]
  ensures |MergeHist(existing, incoming, cap)| == cap
{
}

// ============================================================================
// F02b — EXACT OBSERVATION ADMISSION
// ============================================================================

// ACT-CLINEMM-ESPC-03-C1-C6 — F03 / P02: THE CORRECTED COMPARISON CONTRACT.
//
// The verdict reads the round's COMPLETE incoming sequence against the UNION OF
// BOTH RETAINED BUFFERS, and it is a NON-EMPTY DIFFERENCE (production returns
// on the FIRST absent identity). It is NOT a universal over the batch.
lemma F02b_NoveltyComparesCompleteIncomingAgainstUnion(a: Accounting, incoming: seq<Identity>)
  ensures NovelIdentities(a, incoming) ==>
            (|incoming| > 0 &&
             exists i :: 0 <= i < |incoming| && incoming[i] !in ComparisonUnion(a))
  ensures NovelIdentities(a, incoming) ==>
            exists x :: x in incoming &&
              x !in ToSet(a.seenObservationIds) && x !in ToSet(a.observationIds)
  ensures !NovelIdentities(a, incoming) ==>
            (|incoming| == 0 ||
             forall x :: x in incoming ==> x in ComparisonUnion(a))
{
}

lemma F02b_AbsenceCannotEarnCredit(a: Accounting)
  ensures !NovelIdentities(a, [])
  ensures !EstablishesNewEvidence(a, RawObservation(true, true, true, []))
{
}

// A batch ALL of whose identities are already retained is NOT novel.
lemma F02b_AllKnownBatchCannotEarnCredit(a: Accounting, incoming: seq<Identity>)
  requires forall x :: x in incoming ==> x in ComparisonUnion(a)
  ensures !NovelIdentities(a, incoming)
  ensures EstablishesNewEvidence(a, RawObservation(true, true, true, incoming)) == false
{
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F03 / P02: A MIXED BATCH **IS** NOVEL.
//
// The predecessor clause `F02b_MixedBatchCannotEarnCredit` asserted the
// opposite (it required only that ONE known identity be present and derived
// `!NovelIdentities`). That claim is FALSE of the incumbent: a batch carrying
// one known and one unseen identity establishes new evidence.
lemma F02b_MixedBatchEarnsCredit(a: Accounting, incoming: seq<Identity>, known: Identity,
                                 unseen: Identity)
  requires |incoming| > 0
  requires known in incoming && known in ComparisonUnion(a)
  requires unseen in incoming && unseen !in ComparisonUnion(a)
  ensures NovelIdentities(a, incoming)
{
  assert unseen in incoming && unseen !in ComparisonUnion(a);
}

// A duplicate-only batch adds no difference and is therefore NOT novel.
lemma F02b_DuplicateOnlyBatchCannotEarnCredit(a: Accounting, incoming: seq<Identity>)
  requires |incoming| > 0
  requires forall x :: x in incoming ==> x in ComparisonUnion(a)
  ensures !NovelIdentities(a, incoming)
{
}

lemma F02b_InitialUnseenObservationEligible(r: RawObservation)
  requires Admissible(r)
  ensures EstablishesNewEvidence(Initial(), r)
{
  assert ComparisonUnion(Initial()) == {};
  // ACT-CLINEMM-ESPC-03-C1-C6 — F03: under the corrected NON-EMPTY-DIFFERENCE
  // novelty the witness is any member of the (admissible, therefore non-empty)
  // incoming batch.
  assert |r.identities| > 0;
  var member := r.identities[0];
  assert member in r.identities;
  assert member !in ComparisonUnion(Initial());
}

// An identity that is no longer retained is NOVEL RELATIVE TO RETAINED MEMORY
// regardless of whether it was ever observed: the retained union is the WHOLE
// comparison reference. This is the "evicted identity is not proven globally
// new" boundary; nothing here asserts semantic relevance.
lemma F02b_NoveltyDependsOnlyOnRetainedUnion(a: Accounting, b: Accounting, incoming: seq<Identity>)
  requires ComparisonUnion(a) == ComparisonUnion(b)
  ensures NovelIdentities(a, incoming) == NovelIdentities(b, incoming)
{
}

lemma ToSetSingleton(x: Identity)
  ensures ToSet([x]) == {x}
{
  forall y: Identity
    ensures y in ToSet([x]) <==> y == x
  {
    assert y in [x] <==> y == x;
    if y in ToSet([x]) {
      assert y in [x];
    }
    if y == x {
      assert y in [x];
      assert y in ToSet([x]);
    }
  }
}

// Evicted-identity witness: on a capacity-1 history the first identity is
// retained, then EVICTED by the next distinct identity, and afterwards qualifies
// as novel relative to retained memory even though it WAS retained before.
lemma F02b_EvictedIdentityMayRequalify()
  ensures exists a1: Accounting, a2: Accounting ::
            Identity(0) in ComparisonUnion(a1) &&
            Identity(0) !in ComparisonUnion(a2) &&
            NovelIdentities(a2, [Identity(0)]) &&
            a1 == Fold(Initial(), Failed,
                  RawObservation(true, true, true, [Identity(0)]),
                  Policy(5, 2, 4, 150, true), 1) &&
            a2 == Fold(a1, Failed,
                  RawObservation(true, true, true, [Identity(1)]),
                  Policy(5, 2, 4, 150, true), 1)
{
  var p := Policy(5, 2, 4, 150, true);
  var r1 := RawObservation(true, true, true, [Identity(0)]);
  var r2 := RawObservation(true, true, true, [Identity(1)]);
  var a1 := Fold(Initial(), Failed, r1, p, 1);
  var a2 := Fold(a1, Failed, r2, p, 1);
  assert [] + [Identity(0)] == [Identity(0)];
  assert [] + [Identity(1)] == [Identity(1)];
  assert [Identity(0)] + [Identity(1)] == [Identity(0), Identity(1)];
  assert Dedupe([Identity(0)]) == [Identity(0)];
  assert Dedupe([Identity(1)]) == [Identity(1)];
  assert Dedupe([Identity(0), Identity(1)]) == [Identity(0), Identity(1)];
  assert TruncateTail([Identity(0)], 1) == [Identity(0)];
  assert TruncateTail([Identity(1)], 1) == [Identity(1)];
  assert TruncateTail([Identity(0), Identity(1)], 1) == [Identity(1)];
  assert MergeHist([], [Identity(0)], 1) == [Identity(0)];
  assert MergeHist([], [Identity(1)], 1) == [Identity(1)];
  assert MergeHist([Identity(0)], [Identity(1)], 1) == [Identity(1)];
  assert a1.seenObservationIds == [Identity(0)];
  assert a1.observationIds == [Identity(0)];
  assert a2.seenObservationIds == [Identity(1)];
  assert a2.observationIds == [Identity(1)];
  ToSetSingleton(Identity(0));
  ToSetSingleton(Identity(1));
  assert ComparisonUnion(a1) == {Identity(0)};
  assert ComparisonUnion(a2) == {Identity(1)};
  assert Identity(0) in ComparisonUnion(a1);
  assert Identity(0) !in ComparisonUnion(a2);
  assert NovelIdentities(a2, [Identity(0)]);
}

// ============================================================================
// F02c — TRANSITION CONSERVATION AND THE RETAINED-HISTORY RELATIONSHIP
// ============================================================================

lemma F02c_AdvancingWitnesses(a: Accounting, r: RawObservation, cap: nat)
  ensures Advancing(a, r, cap).observationIds == MergeHist(a.observationIds, r.identities, cap)
  ensures Advancing(a, r, cap).seenObservationIds == MergeHist(a.seenObservationIds, r.identities, cap)
  // ACT-CLINEMM-ESPC-03-C1-C6 — F01: an admitted advance BREAKS the streak.
  ensures Advancing(a, r, cap).streak == 0
  ensures Advancing(a, r, cap).episodeCharges == a.episodeCharges
  ensures Advancing(a, r, cap).runCharges == a.runCharges
  ensures Advancing(a, r, cap).novel == a.novel + 1
  // ... and it DISCHARGES the independent over-bound run.
  ensures Advancing(a, r, cap).overBound == 0
{
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01: THE EXHAUSTED-ENTITLEMENT ADVANCE.
lemma F02c_ExhaustedAdvanceWitnesses(a: Accounting, r: RawObservation, cap: nat)
  ensures ExhaustedAdvance(a, r, cap).observationIds ==
            MergeHist(a.observationIds, r.identities, cap)
  ensures ExhaustedAdvance(a, r, cap).seenObservationIds ==
            MergeHist(a.seenObservationIds, r.identities, cap)
  ensures ExhaustedAdvance(a, r, cap).streak == 0
  ensures ExhaustedAdvance(a, r, cap).episodeCharges == a.episodeCharges
  ensures ExhaustedAdvance(a, r, cap).runCharges == a.runCharges
  // the entitlement is CONSERVED, never inflated
  ensures ExhaustedAdvance(a, r, cap).novel == a.novel
  // the INDEPENDENT containment advances
  ensures ExhaustedAdvance(a, r, cap).overBound == a.overBound + 1
{
}

lemma F02c_ChargedWitnesses(a: Accounting, r: RawObservation, cap: nat)
  ensures Charged(a, r, cap).observationIds == MergeHist(a.observationIds, r.identities, cap)
  ensures Charged(a, r, cap).seenObservationIds == MergeHist(a.seenObservationIds, r.identities, cap)
  ensures Charged(a, r, cap).streak == a.streak + 1
  ensures Charged(a, r, cap).episodeCharges == a.episodeCharges
  ensures Charged(a, r, cap).runCharges == a.runCharges
  ensures Charged(a, r, cap).novel == a.novel
{
}

lemma F02c_ProductiveWitnesses(a: Accounting, r: RawObservation, cap: nat)
  ensures Productive(a, r, cap).observationIds == []
  ensures Productive(a, r, cap).seenObservationIds == MergeHist(a.seenObservationIds, r.identities, cap)
  ensures Productive(a, r, cap).streak == 0
  ensures Productive(a, r, cap).episodeCharges == 0
  ensures Productive(a, r, cap).runCharges == a.runCharges
  ensures Productive(a, r, cap).novel == 0
{
}

lemma F02c_InjectWitnesses(a: Accounting, cap: nat)
  ensures Inject(a, cap).observationIds == []
  ensures Inject(a, cap).seenObservationIds == a.seenObservationIds
  ensures Inject(a, cap).streak == 0
  ensures Inject(a, cap).episodeCharges == a.episodeCharges + 1
  ensures Inject(a, cap).runCharges == a.runCharges + 1
  ensures Inject(a, cap).novel == a.novel
{
}

lemma F02c_FoldIsBranch(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat)
  ensures Fold(a, k, r, p, cap) == Advancing(a, r, cap) ||
          Fold(a, k, r, p, cap) == ExhaustedAdvance(a, r, cap) ||
          Fold(a, k, r, p, cap) == Productive(a, r, cap) ||
          Fold(a, k, r, p, cap) == Charged(a, r, cap)
{
}

lemma F02c_NovelIncreaseRequiresInspectedEvidenceGrace(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat)
  requires Fold(a, k, r, p, cap).novel > a.novel
  ensures k == Inspected
  ensures EstablishesNewEvidence(a, r)
  ensures a.novel < p.graceBound
  ensures Fold(a, k, r, p, cap).novel == a.novel + 1
{
}

lemma F02c_RecoveryDischargedOnlyByProductiveKind(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat)
  requires Fold(a, k, r, p, cap).episodeCharges < a.episodeCharges
  ensures ProductiveKind(k)
{
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P03 (AMENDED).
//
// The predecessor clause claimed a non-productive round can only RAISE the
// streak (`Fold(...).streak >= a.streak`). That is FALSE of the incumbent: an
// admitted-novel INSPECTION breaks the streak whether the continuation
// entitlement is granted or spent. What a non-productive round can never do is
// RESOLVE THE EPISODE (the episode charge is conserved) or replenish the RUN
// ceiling.
lemma F02c_NonProductiveCannotResolveEpisode(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat)
  requires !ProductiveKind(k)
  ensures Fold(a, k, r, p, cap).episodeCharges == a.episodeCharges
  ensures Fold(a, k, r, p, cap).runCharges == a.runCharges
  // a non-productive round never ADDS recovery charge
  ensures Fold(a, k, r, p, cap).episodeCharges <= a.episodeCharges
{
}

// The correct retained-history relationship (REPLACING the false global
// monotonicity of the superseded unbounded set abstraction):
//   - within capacity the previous retained identities KEEP THEIR ORDER as a
//     stable prefix;
//   - no fabricated identities.
lemma F02c_RetainedRelationshipWithinCapacity(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires NoDuplicates(existing)
  requires |incoming| > 0
  requires |Dedupe(existing + incoming)| <= cap
  ensures MergeHist(existing, incoming, cap) == Dedupe(existing + incoming)
  ensures |MergeHist(existing, incoming, cap)| >= |existing|
  ensures forall k :: 0 <= k < |existing| ==> MergeHist(existing, incoming, cap)[k] == existing[k]
  ensures forall x :: x in MergeHist(existing, incoming, cap) ==> x in existing || x in incoming
{
  F02a_DedupeExistingPrefixStable(existing, incoming);
  assert MergeHist(existing, incoming, cap) == Dedupe(existing + incoming);
  assert |Dedupe(existing + incoming)| >= |existing|;
  assert |MergeHist(existing, incoming, cap)| >= |existing|;
}

// On overflow the retained window is the most recent tail of the stable
// de-duplication, so OLD IDENTITIES MAY BE EVICTED (the set is NOT monotone).
lemma F02c_RetainedRelationshipOnOverflow(existing: seq<Identity>, incoming: seq<Identity>, cap: nat)
  requires NoDuplicates(existing)
  requires |incoming| > 0
  requires |Dedupe(existing + incoming)| > cap
  ensures MergeHist(existing, incoming, cap) == Dedupe(existing + incoming)[|Dedupe(existing + incoming)| - cap ..]
  ensures |MergeHist(existing, incoming, cap)| == cap
  ensures forall x :: x in MergeHist(existing, incoming, cap) ==> x in existing || x in incoming
{
  F02a_MergeNoFabrication(existing, incoming, cap);
}

// The superseded unbounded-set abstraction claimed global monotonicity
// (parent F02_HistoryMonotone: s.seen <= Fold(...).seen). That claim is FALSE
// at the eviction boundary of the real bounded dual-buffer seam.
lemma F02c_UnboundedMonotoneIsFalse()
  ensures exists a: Accounting, k: RoundKind, r: RawObservation, p: Policy ::
            exists x: Identity ::
              x in ToSet(a.seenObservationIds) &&
              x !in ToSet(Fold(a, k, r, p, 1).seenObservationIds)
{
  var p := Policy(5, 2, 4, 150, true);
  var r := RawObservation(true, true, true, [Identity(1)]);
  var a := Accounting(0, 0, 0, 0, 0, [Identity(0)], [Identity(0)]);
  assert Fold(a, Failed, r, p, 1) == Charged(a, r, 1);
  assert [] + [Identity(0)] == [Identity(0)];
  assert Dedupe([Identity(0)]) == [Identity(0)];
  assert [Identity(0)] + [Identity(1)] == [Identity(0), Identity(1)];
  assert Dedupe([Identity(0), Identity(1)]) == [Identity(0), Identity(1)];
  assert TruncateTail([Identity(0), Identity(1)], 1) == [Identity(1)];
  assert MergeHist([Identity(0)], [Identity(1)], 1) == [Identity(1)];
  assert Fold(a, Failed, r, p, 1).seenObservationIds == [Identity(1)];
  ToSetSingleton(Identity(0));
  ToSetSingleton(Identity(1));
  assert Identity(0) in ToSet(a.seenObservationIds);
  assert Identity(0) !in ToSet(Fold(a, Failed, r, p, 1).seenObservationIds);
}

// ---------------------------------------------------------------------------
// F02c — INDUCTIVE BOUNDS OVER REACHABLE TRANSITIONS
// ---------------------------------------------------------------------------

predicate RetainedInvariant(a: Accounting, cap: nat) {
  |a.observationIds| <= cap &&
  |a.seenObservationIds| <= cap &&
  NoDuplicates(a.observationIds) &&
  NoDuplicates(a.seenObservationIds)
}

lemma F02c_InitialInvariant(cap: nat)
  ensures RetainedInvariant(Initial(), cap)
{
}

lemma F02c_FoldPreservesInvariant(a: Accounting, k: RoundKind, r: RawObservation, p: Policy, cap: nat)
  requires RetainedInvariant(a, cap)
  ensures RetainedInvariant(Fold(a, k, r, p, cap), cap)
{
  F02a_MergeNoDuplicates(a.observationIds, r.identities, cap);
  F02a_MergeCapacity(a.observationIds, r.identities, cap);
  F02a_MergeNoDuplicates(a.seenObservationIds, r.identities, cap);
  F02a_MergeCapacity(a.seenObservationIds, r.identities, cap);
  if k == Inspected && EstablishesNewEvidence(a, r) && a.novel < p.graceBound {
    assert Fold(a, k, r, p, cap) == Advancing(a, r, cap);
  } else if k == Inspected && EstablishesNewEvidence(a, r) {
    assert Fold(a, k, r, p, cap) == ExhaustedAdvance(a, r, cap);
  } else if ProductiveKind(k) {
    assert Fold(a, k, r, p, cap) == Productive(a, r, cap);
  } else {
    assert Fold(a, k, r, p, cap) == Charged(a, r, cap);
  }
}

lemma F02c_InjectPreservesInvariant(a: Accounting, cap: nat)
  requires RetainedInvariant(a, cap)
  ensures RetainedInvariant(Inject(a, cap), cap)
{
}

datatype Step = RoundStep(k: RoundKind, r: RawObservation, p: Policy) | InjectStep

function ApplyStep(a: Accounting, s: Step, cap: nat): Accounting {
  match s
  case RoundStep(k, r, p) => Fold(a, k, r, p, cap)
  case InjectStep => Inject(a, cap)
}

function RunSteps(a: Accounting, steps: seq<Step>, cap: nat): Accounting
  decreases |steps|
{
  if |steps| == 0 then a else RunSteps(ApplyStep(a, steps[0], cap), steps[1..], cap)
}

lemma F02c_StepPreservesInvariant(a: Accounting, s: Step, cap: nat)
  requires RetainedInvariant(a, cap)
  ensures RetainedInvariant(ApplyStep(a, s, cap), cap)
{
  match s {
    case RoundStep(k, r, p) => F02c_FoldPreservesInvariant(a, k, r, p, cap);
    case InjectStep => F02c_InjectPreservesInvariant(a, cap);
  }
}

lemma F02c_StepsPreserveInvariant(a: Accounting, steps: seq<Step>, cap: nat)
  requires RetainedInvariant(a, cap)
  ensures RetainedInvariant(RunSteps(a, steps, cap), cap)
  decreases |steps|
{
  if |steps| > 0 {
    F02c_StepPreservesInvariant(a, steps[0], cap);
    F02c_StepsPreserveInvariant(ApplyStep(a, steps[0], cap), steps[1..], cap);
  }
}

lemma F02c_AllReachableStatesBounded(steps: seq<Step>, cap: nat)
  ensures RetainedInvariant(RunSteps(Initial(), steps, cap), cap)
{
  F02c_InitialInvariant(cap);
  F02c_StepsPreserveInvariant(Initial(), steps, cap);
}



