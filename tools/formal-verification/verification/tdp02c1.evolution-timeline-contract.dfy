// ACT-CLINEMM-TDP-02-C1 — abstract finite contract for the bounded committed
// evolution timeline.
//
// The model is deliberately small, finite and pure. It describes PREDICATES,
// PRE/POSTCONDITIONS and INVARIANTS for the certification, cut, uniqueness,
// partition, coverage and budget decisions the production TS module makes.
// Concrete UTF-8 byte cost, actual final size guard and structural privacy are
// proved by the executable fixtures, not assumed here. The model does NOT claim
// to verify the deployed TypeScript implementation, disk fsync, real event
// delivery outside the bounded window, cryptographic anonymity or live models.
// Source-bound correspondence is provided by tdp02c1.formal-verify.ts.

module Tdp02C1EvolutionTimelineContract {

  type Id = nat
  type Rev = nat

  // -----------------------------------------------------------------------
  // 0. Abstract authority values (disjoint constructors, not a boolean flag)
  // -----------------------------------------------------------------------

  datatype IdentityQuality =
    | KnownIdentity(id: Id)
    | AbsentIdentity
    | ConflictIdentity

  datatype AuthorityInput =
    | AckPub(identity: IdentityQuality, before: Rev, after: Rev)
    | ReconciledApplied(identity: IdentityQuality, before: Rev, after: Rev)
    | UnresolvedCandidate(published: Rev, candidate: Rev)
    | Refusal(published: Rev)
    | NoPersist(published: Rev)
    | NotApplied(published: Rev)
    | Baseline(established: Rev)
    | ObservationFailure

  // -----------------------------------------------------------------------
  // 1. CommitCertificationSound
  //    Only an acknowledged publication or an exact readback adoption may
  //    certify a committed event.
  // -----------------------------------------------------------------------

  function Certified(inp: AuthorityInput): bool {
    match inp
    case AckPub(_, _, _) => true
    case ReconciledApplied(_, _, _) => true
    case _ => false
  }

  function CertifiedBefore(inp: AuthorityInput): Rev {
    match inp
    case AckPub(_, b, _) => b
    case ReconciledApplied(_, b, _) => b
    case _ => 0
  }

  function CertifiedAfter(inp: AuthorityInput): Rev {
    match inp
    case AckPub(_, _, a) => a
    case ReconciledApplied(_, _, a) => a
    case _ => 0
  }

  lemma CommitCertificationSound(inp: AuthorityInput)
    ensures Certified(inp) <==> (inp.AckPub? || inp.ReconciledApplied?)
  {}

  // -----------------------------------------------------------------------
  // 2. CommitChainAndCutSound
  //    Accepted certified evidence stays within the cut; a predicted candidate
  //    revision never advances the committed chain end.
  // -----------------------------------------------------------------------

  function Max(a: Rev, b: Rev): Rev { if a >= b then a else b }

  predicate CertifiedWithinCut(inp: AuthorityInput, cut: Rev) {
    !Certified(inp) || (CertifiedAfter(inp) <= cut && CertifiedBefore(inp) <= cut)
  }

  function EndOf(events: seq<AuthorityInput>): Rev {
    if |events| == 0 then 0
    else
      var rest := EndOf(events[1..]);
      if Certified(events[0]) then Max(CertifiedAfter(events[0]), rest) else rest
  }

  lemma CommitChainAndCutSound(events: seq<AuthorityInput>, cut: Rev)
    requires forall i :: 0 <= i < |events| ==> CertifiedWithinCut(events[i], cut)
    ensures EndOf(events) <= cut
  {
    if |events| > 0 {
      CommitChainAndCutSound(events[1..], cut);
      if Certified(events[0]) {
        assert CertifiedAfter(events[0]) <= cut;
      }
    }
  }

  lemma UnresolvedDoesNotCommit(inp: AuthorityInput)
    requires inp.UnresolvedCandidate?
    ensures !Certified(inp)
    ensures EndOf([inp]) == 0
  {}

  // -----------------------------------------------------------------------
  // 3. UniqueCommitConservation
  //    Distinct proven transition identities are counted at most once; a
  //    missing identity or a duplicate/conflict adds no certified unique id.
  // -----------------------------------------------------------------------

  predicate HasKnown(inp: AuthorityInput) {
    match inp
    case AckPub(q, _, _) => q.KnownIdentity?
    case ReconciledApplied(q, _, _) => q.KnownIdentity?
    case _ => false
  }

  function KnownId(inp: AuthorityInput): Id {
    match inp
    case AckPub(q, _, _) => if q.KnownIdentity? then q.id else 0
    case ReconciledApplied(q, _, _) => if q.KnownIdentity? then q.id else 0
    case _ => 0
  }

  function ProvenIds(events: seq<AuthorityInput>, seen: set<Id>): nat
    decreases |events|
  {
    if |events| == 0 then 0
    else
      var e := events[0];
      var rest := events[1..];
      if HasKnown(e) then
        (if KnownId(e) !in seen then 1 + ProvenIds(rest, seen + {KnownId(e)})
         else ProvenIds(rest, seen))
      else ProvenIds(rest, seen)
  }

  lemma ProvenIdsBounded(events: seq<AuthorityInput>, seen: set<Id>)
    ensures ProvenIds(events, seen) <= |events|
    decreases |events|
  {
    if |events| > 0 {
      ProvenIdsBounded(events[1..], if HasKnown(events[0]) then seen + {KnownId(events[0])} else seen);
    }
  }

  lemma DuplicateDoesNotCount(events: seq<AuthorityInput>, seen: set<Id>, dup: AuthorityInput)
    requires HasKnown(dup) && KnownId(dup) in seen
    ensures ProvenIds([dup] + events, seen) == ProvenIds(events, seen)
  {}

  lemma AbsentIdentityDoesNotCount(events: seq<AuthorityInput>, seen: set<Id>, e: AuthorityInput)
    requires Certified(e) && !HasKnown(e)
    ensures ProvenIds([e] + events, seen) == ProvenIds(events, seen)
  {}

  lemma DistinctIdsCountedOnce(events: seq<AuthorityInput>, seen: set<Id>, e1: AuthorityInput, e2: AuthorityInput)
    requires HasKnown(e1) && HasKnown(e2)
    requires KnownId(e1) !in seen && KnownId(e2) !in seen
    requires KnownId(e1) != KnownId(e2)
    ensures ProvenIds([e1, e2] + events, seen) == 2 + ProvenIds(events, seen + {KnownId(e1), KnownId(e2)})
  {
    assert [e1, e2] + events == [e1] + ([e2] + events);
    assert ([e1] + ([e2] + events))[0] == e1;
    assert ([e1] + ([e2] + events))[1..] == [e2] + events;
    assert HasKnown(e1) && KnownId(e1) !in seen;
    assert ProvenIds([e1] + ([e2] + events), seen)
         == 1 + ProvenIds([e2] + events, seen + {KnownId(e1)});
    assert ([e2] + events)[0] == e2;
    assert ([e2] + events)[1..] == events;
    assert HasKnown(e2);
    assert KnownId(e2) !in seen + {KnownId(e1)};
    assert ProvenIds([e2] + events, seen + {KnownId(e1)})
         == 1 + ProvenIds(events, seen + {KnownId(e1)} + {KnownId(e2)});
    assert seen + {KnownId(e1)} + {KnownId(e2)} == seen + {KnownId(e1), KnownId(e2)};
  }

  // -----------------------------------------------------------------------
  // 4. ScopeAndIdentityPresentation
  //    A capture-local presentation is injective over the qualified domain and
  //    never exposes a raw identifier. (Not a confidentiality proof.)
  // -----------------------------------------------------------------------

  // Abstract alias assignment: a deterministic tag per (scope, raw) pair.
  function Alias(scope: nat, raw: Id): nat { scope * 1000003 + raw }

  lemma AliasInjectiveWithinScope(scope: nat, r1: Id, r2: Id)
    requires r1 != r2
    ensures Alias(scope, r1) != Alias(scope, r2)
  {}

  // StructuralValue has NO raw-identifier constructor: a raw id can only reach
  // output through the opaque alias.
  datatype StructuralValue = HostFixed(v: nat) | OpaqueAlias(a: nat)

  function Present(hostOwned: bool, raw: Id, alias: nat): StructuralValue {
    if hostOwned then HostFixed(raw) else StructuralValue.OpaqueAlias(alias)
  }

  lemma PresentationHidesModelText(raw: Id, alias: nat)
    requires alias != raw
    ensures Present(false, raw, alias).OpaqueAlias?
    ensures Present(false, raw, alias) != HostFixed(raw)
  {}

  // -----------------------------------------------------------------------
  // 5. WindowPartitionConservation
  // -----------------------------------------------------------------------

  lemma PartitionConservation(accepted: nat, retained: nat, evicted: nat, emitted: nat, omitted: nat)
    requires accepted == retained + evicted
    requires retained == emitted + omitted
    ensures accepted == emitted + omitted + evicted
  {}

  // -----------------------------------------------------------------------
  // 6. CoverageSound
  //    Complete task history requires positive start/continuity/availability;
  //    restore, eviction, failure or unavailable cut cannot claim it; a missing
  //    snapshot cannot be known-empty.
  // -----------------------------------------------------------------------

  datatype CoverageInput = CovInput(
    snapshotAvailable: bool,
    restored: bool,
    evicted: nat,
    observerFailed: bool,
    conflict: bool,
    accepted: nat,
    startZero: bool)

  predicate CompleteWindow(c: CoverageInput) {
    c.snapshotAvailable && !c.restored && c.evicted == 0 && !c.observerFailed && !c.conflict
  }

  predicate CompleteTaskHistory(c: CoverageInput) {
    CompleteWindow(c) && c.startZero
  }

  predicate KnownEmpty(c: CoverageInput) {
    CompleteWindow(c) && c.accepted == 0
  }

  lemma CoverageSound(c: CoverageInput)
    ensures CompleteTaskHistory(c) ==> CompleteWindow(c)
    ensures CompleteTaskHistory(c) ==> !c.restored && c.evicted == 0 && !c.observerFailed && !c.conflict && c.snapshotAvailable
    ensures c.restored ==> !CompleteTaskHistory(c)
    ensures c.evicted > 0 ==> !CompleteTaskHistory(c)
    ensures !c.snapshotAvailable ==> !KnownEmpty(c)
    ensures !c.snapshotAvailable ==> !CompleteTaskHistory(c)
  {}

  // -----------------------------------------------------------------------
  // 7. BudgetDecisionSound
  //    For an abstract nonnegative exact-size oracle, the deterministic
  //    drop-oldest selection emits a tail within the cap, or (when even the
  //    empty envelope cannot fit) returns unavailable (-1).
  // -----------------------------------------------------------------------

  function TailSum(weights: seq<nat>, k: nat): nat
    requires k <= |weights|
    decreases k
  {
    if k == 0 then 0
    else weights[|weights| - k] + TailSum(weights, k - 1)
  }

  // Keep the NEWEST k events (drop oldest). Returns k, or -1 for unavailable.
  function SelectK(overhead: nat, weights: seq<nat>, cap: nat, k: nat): int
    requires k <= |weights|
    decreases k
  {
    if overhead + TailSum(weights, k) <= cap then k
    else if k == 0 then -1
    else SelectK(overhead, weights, cap, k - 1)
  }

  lemma SelectKBounded(overhead: nat, weights: seq<nat>, cap: nat, k: nat)
    requires k <= |weights|
    ensures SelectK(overhead, weights, cap, k) == -1 || (0 <= SelectK(overhead, weights, cap, k) <= k)
    decreases k
  {
    if overhead + TailSum(weights, k) <= cap {
    } else if k == 0 {
    } else {
      SelectKBounded(overhead, weights, cap, k - 1);
    }
  }

  lemma BudgetDecisionHelper(overhead: nat, weights: seq<nat>, cap: nat, k: nat)
    requires k <= |weights|
    ensures SelectK(overhead, weights, cap, k) == -1 || (0 <= SelectK(overhead, weights, cap, k) <= k)
    ensures SelectK(overhead, weights, cap, k) >= 0 ==>
              overhead + TailSum(weights, SelectK(overhead, weights, cap, k)) <= cap
    ensures SelectK(overhead, weights, cap, k) == -1 ==>
              forall j :: 0 <= j <= k ==> overhead + TailSum(weights, j) > cap
    decreases k
  {
    SelectKBounded(overhead, weights, cap, k);
    if overhead + TailSum(weights, k) <= cap {
      assert SelectK(overhead, weights, cap, k) == k;
    } else if k == 0 {
      assert SelectK(overhead, weights, cap, k) == -1;
    } else {
      BudgetDecisionHelper(overhead, weights, cap, k - 1);
      assert SelectK(overhead, weights, cap, k) == SelectK(overhead, weights, cap, k - 1);
    }
  }

  lemma BudgetDecisionSound(overhead: nat, weights: seq<nat>, cap: nat)
    ensures SelectK(overhead, weights, cap, |weights|) == -1 || (0 <= SelectK(overhead, weights, cap, |weights|) <= |weights|)
    ensures SelectK(overhead, weights, cap, |weights|) >= 0 ==>
              overhead + TailSum(weights, SelectK(overhead, weights, cap, |weights|)) <= cap
    ensures SelectK(overhead, weights, cap, |weights|) == -1 ==>
              forall j :: 0 <= j <= |weights| ==> overhead + TailSum(weights, j) > cap
  {
    BudgetDecisionHelper(overhead, weights, cap, |weights|);
  }

  // -----------------------------------------------------------------------
  // 8. Non-vacuity examples (positive and negative)
  // -----------------------------------------------------------------------

  method NonVacuityExamples() {
    // Positive acknowledged and reconciled commitments.
    var ack := AckPub(KnownIdentity(7), 0, 1);
    var rec := ReconciledApplied(KnownIdentity(8), 1, 2);
    assert Certified(ack) && Certified(rec);
    assert CertifiedAfter(ack) == 1 && CertifiedAfter(rec) == 2;

    // Negative: refusal / unresolved / baseline are not committed.
    var ref := Refusal(2);
    var unres := UnresolvedCandidate(2, 3);
    assert !Certified(ref) && !Certified(unres);
    assert EndOf([unres]) == 0;
    assert EndOf([ack, unres]) == Max(1, 0);
    assert EndOf([ack, unres]) == 1; // candidate 3 does not advance the end

    // Cut: an accepted sequence within cut 2 stays within it.
    CommitChainAndCutSound([ack, rec], 2);

    // Unique conservation: repeated known id counts once; distinct count twice.
    var e1 := AckPub(KnownIdentity(1), 0, 1);
    var e2 := AckPub(KnownIdentity(2), 1, 2);
    assert ProvenIds([e1], {}) == 1;
    DuplicateDoesNotCount([], {1}, e1);
    assert ProvenIds([e1], {1}) == 0;
    assert ProvenIds([e1, e1], {}) == 1;
    DistinctIdsCountedOnce([], {}, e1, e2);
    var seen2 := {KnownId(e1), KnownId(e2)};
    assert [e1, e2] + [] == [e1, e2];
    assert ProvenIds([], seen2) == 0;
    assert ProvenIds([e1, e2] + [], {}) == 2 + ProvenIds([], seen2);
    assert ProvenIds([e1, e2], {}) == 2;
    // Absent identity does not inflate the count.
    var noId := AckPub(AbsentIdentity, 0, 1);
    AbsentIdentityDoesNotCount([], {}, noId);
    assert ProvenIds([noId], {}) == 0;

    // Window partition conservation.
    PartitionConservation(5, 3, 2, 2, 1);

    // Coverage: known-empty only when the snapshot is available; restore is not
    // complete task history.
    var knownEmpty := CovInput(true, false, 0, false, false, 0, true);
    assert KnownEmpty(knownEmpty);
    var unavailable := CovInput(false, false, 0, false, false, 0, false);
    assert !KnownEmpty(unavailable);
    var restored := CovInput(true, true, 0, false, false, 1, true);
    assert !CompleteTaskHistory(restored);
    CoverageSound(restored);

    // Budget: success keeps the tail within the cap; rejection signals -1.
    BudgetDecisionSound(10, [5, 5, 5], 25);
    assert SelectK(10, [5, 5, 5], 25, 3) == 3; // overhead 10 + 15 = 25 fits
    assert SelectK(10, [5, 5, 5], 20, 3) == 2; // 10 + 15 > 20, 10 + 10 = 20 fits
    assert SelectK(10, [5, 5, 5], 5, 3) == -1; // even empty envelope exceeds cap
  }
}
