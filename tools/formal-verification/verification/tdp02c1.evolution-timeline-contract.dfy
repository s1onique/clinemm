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

  // =======================================================================
  // 9. ACT-CLINEMM-TDP-02-C2 — strengthened coverage / emitted / budget /
  //    provenance contract. These are ABSTRACT finite predicates and
  //    classification functions; concrete UTF-8 sizes, runtime immutability,
  //    alias presentation and the real authority-to-capture mapping are
  //    exercised by the executable correspondence harness and production tests.
  // =======================================================================

  datatype CoverageClass = Complete | Partial | Unavailable

  // A certified committed chain step with its observed endpoints.
  datatype ChainEvent = ChainEvent(identity: Id, before: Rev, after: Rev)

  // The authority advances a non-restore committed revision by exactly +1 and
  // each step links to the previous one. (Verified source: elm-bridge revision
  // continuity + coordinator commitCandidate/reconcile.)
  predicate Contiguous(chain: seq<ChainEvent>) {
    forall i :: 0 <= i < |chain| ==>
      (chain[i].after == chain[i].before + 1 &&
       (i == 0 || chain[i].before == chain[i-1].after))
  }

  // Classification FUNCTION over admissible input (not a restatement of the
  // desired property). Complete requires: snapshot available, no restore, no
  // eviction, no observer failure, no conflict, complete identity, a contiguous
  // chain, and a genuine origin (before==0 for a non-empty chain; cut==0 for a
  // genuinely empty observed window) whose endpoint equals the captured cut.
  function ClassifyChain(
    available: bool,
    restored: bool,
    evicted: nat,
    observerFailed: bool,
    conflict: bool,
    identityComplete: bool,
    chain: seq<ChainEvent>,
    cut: Rev
  ): CoverageClass {
    if !available then Unavailable
    else if conflict || observerFailed then Unavailable
    else if restored || evicted > 0 || !identityComplete then Partial
    else if !Contiguous(chain) then Partial
    else if |chain| == 0 then (if cut == 0 then Complete else Partial)
    else if chain[0].before == 0 && chain[|chain|-1].after == cut then Complete else Partial
  }

  lemma CommittedCoverageAndCutSound(
    available: bool, restored: bool, evicted: nat, observerFailed: bool, conflict: bool,
    identityComplete: bool, chain: seq<ChainEvent>, cut: Rev
  )
    ensures ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) == Complete
      ==> (available && !restored && evicted == 0 && !observerFailed && !conflict && identityComplete)
    ensures ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) == Complete
      ==> Contiguous(chain)
    ensures ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) == Complete
      ==> (if |chain| == 0 then cut == 0
           else chain[0].before == 0 && chain[|chain|-1].after == cut)
    // Negative obligations: each of these CANNOT certify complete history.
    ensures restored ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures evicted > 0 ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures !available ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures observerFailed ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures conflict ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures !identityComplete ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures !Contiguous(chain) ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures (|chain| > 0 && (chain[0].before != 0 || chain[|chain|-1].after != cut))
      ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
    ensures (|chain| == 0 && cut != 0)
      ==> ClassifyChain(available, restored, evicted, observerFailed, conflict, identityComplete, chain, cut) != Complete
  {}

  // -----------------------------------------------------------------------
  // 10. EmittedCoverageSound
  //     Pre-export observation completeness and EMITTED-evidence completeness
  //     are separate. Truncation/omission can never certify a complete emitted
  //     history; an inconsistent partition cannot become complete/known-empty.
  // -----------------------------------------------------------------------

  datatype EmittedInput = EmittedInput(
    observationComplete: bool,
    retained: nat,
    emitted: nat,
    omitted: nat,
    evicted: nat)

  predicate PartitionSound(e: EmittedInput) {
    e.retained == e.emitted + e.omitted
  }

  function ClassifyEmitted(e: EmittedInput): CoverageClass {
    if !PartitionSound(e) then Unavailable
    else if e.observationComplete && e.omitted == 0 then Complete
    else Partial
  }

  lemma EmittedCoverageSound(e: EmittedInput)
    ensures ClassifyEmitted(e) == Complete ==> e.observationComplete && e.omitted == 0
    ensures ClassifyEmitted(e) == Complete ==> PartitionSound(e)
    ensures e.omitted > 0 ==> ClassifyEmitted(e) != Complete
    ensures !e.observationComplete ==> ClassifyEmitted(e) != Complete
    ensures !PartitionSound(e) ==> ClassifyEmitted(e) != Complete
    ensures ClassifyEmitted(e) == Complete ==> e.retained == e.emitted + e.omitted
  {}

  // Separation: a complete observation window can still yield a partial emitted
  // history when byte-budget omission removes retained events.
  lemma TruncationDowngradesEmitted(observationComplete: bool, retained: nat, emitted: nat, omitted: nat, evicted: nat)
    requires omitted > 0
    requires PartitionSound(EmittedInput(observationComplete, retained, emitted, omitted, evicted))
    ensures ClassifyEmitted(EmittedInput(observationComplete, retained, emitted, omitted, evicted)) != Complete
  {}

  // -----------------------------------------------------------------------
  // 11. BudgetCompositionSound
  //     An abstract whole-record exact-size predicate decides emission; a
  //     composed outer record carries EITHER an in-cap timeline subrecord OR a
  //     separate typed absence — never the diagnostic union as emitted timeline.
  // -----------------------------------------------------------------------

  datatype BudgetOutcome =
    | EmittedTimeline(wholeBytes: nat, cap: nat)
    | OuterUnavailable(kind: nat)

  function ComposeBudget(wholeBytes: nat, cap: nat, envelopeFits: bool): BudgetOutcome {
    if envelopeFits && wholeBytes <= cap then EmittedTimeline(wholeBytes, cap)
    else OuterUnavailable(1)
  }

  datatype OptNat = OptAbsent | OptPresent(value: nat)

  datatype OuterRecord = OuterRecord(timelineSize: OptNat, absenceReason: OptNat)

  function ComposeOuter(outcome: BudgetOutcome): OuterRecord {
    match outcome
    case EmittedTimeline(b, _) => OuterRecord(OptPresent(b), OptAbsent)
    case OuterUnavailable(k) => OuterRecord(OptAbsent, OptPresent(k))
  }

  lemma BudgetCompositionSound(wholeBytes: nat, cap: nat, envelopeFits: bool)
    ensures ComposeBudget(wholeBytes, cap, envelopeFits).EmittedTimeline? ==>
              ComposeBudget(wholeBytes, cap, envelopeFits).wholeBytes <= ComposeBudget(wholeBytes, cap, envelopeFits).cap
    ensures wholeBytes > cap ==> !ComposeBudget(wholeBytes, cap, envelopeFits).EmittedTimeline?
    ensures !envelopeFits ==> !ComposeBudget(wholeBytes, cap, envelopeFits).EmittedTimeline?
    ensures ComposeOuter(ComposeBudget(wholeBytes, cap, envelopeFits)).timelineSize.OptPresent? ==>
              ComposeBudget(wholeBytes, cap, envelopeFits).EmittedTimeline? &&
              ComposeOuter(ComposeBudget(wholeBytes, cap, envelopeFits)).absenceReason.OptAbsent?
    ensures ComposeOuter(ComposeBudget(wholeBytes, cap, envelopeFits)).timelineSize.OptAbsent? ==>
              ComposeOuter(ComposeBudget(wholeBytes, cap, envelopeFits)).absenceReason.OptPresent?
  {}

  // -----------------------------------------------------------------------
  // 12. ScopeAndProvenancePreservation
  //     Only events that originate in the OBSERVED authority event set, in the
  //     declared scope AND at the declared cut, can be presented; an invented
  //     event or a foreign/mismatched one is excluded. (Runtime immutability,
  //     scoped alias presentation and dedup edge cases are executable tests,
  //     not claimed solved by this numeric model.)
  // -----------------------------------------------------------------------

  datatype ScopeId = ScopeId(id: nat)

  datatype ProvenanceEvent =
    | Observed(scope: ScopeId, cut: Rev, identity: Id)
    | Invented(scope: ScopeId, cut: Rev, identity: Id)

  function Presentable(declaredScope: ScopeId, declaredCut: Rev, p: ProvenanceEvent): bool {
    match p
    case Observed(s, c, _) => s == declaredScope && c == declaredCut
    case Invented(_, _, _) => false
  }

  function FilterProvenance(declaredScope: ScopeId, declaredCut: Rev, ps: seq<ProvenanceEvent>): seq<ProvenanceEvent>
    decreases |ps|
  {
    if |ps| == 0 then []
    else
      var p := ps[0];
      var rest := FilterProvenance(declaredScope, declaredCut, ps[1..]);
      if Presentable(declaredScope, declaredCut, p) then [p] + rest else rest
  }

  lemma FilterMemberPresentable(declaredScope: ScopeId, declaredCut: Rev, ps: seq<ProvenanceEvent>, q: ProvenanceEvent)
    requires q in FilterProvenance(declaredScope, declaredCut, ps)
    ensures q in ps && Presentable(declaredScope, declaredCut, q)
    decreases |ps|
  {
    if |ps| == 0 {
    } else {
      var p := ps[0];
      var rest := FilterProvenance(declaredScope, declaredCut, ps[1..]);
      if Presentable(declaredScope, declaredCut, p) {
        assert FilterProvenance(declaredScope, declaredCut, ps) == [p] + rest;
        if q != p {
          assert q in rest;
          FilterMemberPresentable(declaredScope, declaredCut, ps[1..], q);
          assert q in ps[1..];
        }
      } else {
        assert FilterProvenance(declaredScope, declaredCut, ps) == rest;
        FilterMemberPresentable(declaredScope, declaredCut, ps[1..], q);
        assert q in ps[1..];
      }
    }
  }

  lemma ScopeAndProvenancePreservation(declaredScope: ScopeId, declaredCut: Rev, ps: seq<ProvenanceEvent>)
    ensures forall q :: q in FilterProvenance(declaredScope, declaredCut, ps) ==>
              (q in ps && q.Observed? && q.scope == declaredScope && q.cut == declaredCut)
    ensures forall q: ProvenanceEvent :: q.Invented? ==> !(q in FilterProvenance(declaredScope, declaredCut, ps))
  {
    forall q | q in FilterProvenance(declaredScope, declaredCut, ps) {
      FilterMemberPresentable(declaredScope, declaredCut, ps, q);
    }
  }

  // -----------------------------------------------------------------------
  // 13. Non-vacuity examples for the strengthened C2 contract
  // -----------------------------------------------------------------------

  method NonVacuityExamplesC2() {
    var good := [ChainEvent(1, 0, 1), ChainEvent(2, 1, 2)];
    var gap := [ChainEvent(1, 0, 1), ChainEvent(2, 4, 5)];
    var suffix := [ChainEvent(1, 0, 1)];
    var unknownOrigin := [ChainEvent(1, 1, 2)];
    var empty: seq<ChainEvent> := [];

    // Positive: a real contiguous chain from origin 0 to cut 2 IS complete.
    assert ClassifyChain(true, false, 0, false, false, true, good, 2) == Complete;
    // Positive: a valid bounded EMPTY observed window at cut 0 IS complete.
    assert ClassifyChain(true, false, 0, false, false, true, empty, 0) == Complete;

    // Negative: gap (0->1, 4->5) at cut 5 is NOT complete even though
    // max(endpoint) == cut (end bound alone does not establish a chain).
    assert ClassifyChain(true, false, 0, false, false, true, gap, 5) == Partial;
    // Negative: suffix missing (end 1 < cut 9).
    assert ClassifyChain(true, false, 0, false, false, true, suffix, 9) == Partial;
    // Negative: unknown origin (before 1 != 0).
    assert ClassifyChain(true, false, 0, false, false, true, unknownOrigin, 2) == Partial;
    // Negative: empty observed window at a nonzero cut.
    assert ClassifyChain(true, false, 0, false, false, true, empty, 17) == Partial;
    // Negative: missing snapshot, restored baseline, eviction, observer failure,
    // conflict and incomplete identity one-by-one.
    assert ClassifyChain(false, false, 0, false, false, true, good, 2) == Unavailable;
    assert ClassifyChain(true, true, 0, false, false, true, good, 2) == Partial;
    assert ClassifyChain(true, false, 1, false, false, true, good, 2) == Partial;
    assert ClassifyChain(true, false, 0, true, false, true, good, 2) == Unavailable;
    assert ClassifyChain(true, false, 0, false, true, true, good, 2) == Unavailable;
    assert ClassifyChain(true, false, 0, false, false, false, good, 2) == Partial;
    CommittedCoverageAndCutSound(true, false, 0, false, false, true, good, 2);
    CommittedCoverageAndCutSound(true, false, 0, false, false, true, gap, 5);

    // Emitted separation: complete observation + omitted events => Partial.
    var truncated := EmittedInput(true, 20, 4, 16, 0);
    assert ClassifyEmitted(truncated) == Partial;
    EmittedCoverageSound(truncated);
    TruncationDowngradesEmitted(true, 20, 4, 16, 0);
    var consistent := EmittedInput(true, 20, 20, 0, 0);
    assert ClassifyEmitted(consistent) == Complete;
    var invalid := EmittedInput(true, 20, 4, 16, 0);
    assert ClassifyEmitted(invalid) == Partial;
    // A partition that does not conserve is not complete.
    var badPartition := EmittedInput(true, 20, 4, 0, 0);
    assert ClassifyEmitted(badPartition) == Unavailable;
    EmittedCoverageSound(badPartition);

    // Budget composition: minimum envelope failure => outer absence, no timeline.
    var okOutcome := ComposeBudget(512, 2048, true);
    assert okOutcome.EmittedTimeline? && okOutcome.wholeBytes <= okOutcome.cap;
    assert ComposeOuter(okOutcome).timelineSize.OptPresent?;
    var failOutcome := ComposeBudget(184, 1, true);
    assert failOutcome.OuterUnavailable?;
    assert ComposeOuter(failOutcome).timelineSize.OptAbsent?;
    assert ComposeOuter(failOutcome).absenceReason.OptPresent?;
    BudgetCompositionSound(512, 2048, true);
    BudgetCompositionSound(184, 1, true);
    BudgetCompositionSound(512, 2048, false);

    // Provenance: declared scope/cut kept; foreign scope, mismatched cut and
    // invented events are excluded.
    var sc := ScopeId(7);
    var evs: seq<ProvenanceEvent> := [
      Observed(sc, 3, 1),
      Invented(sc, 3, 2),
      Observed(ScopeId(9), 3, 3),
      Observed(sc, 4, 4)
    ];
    var kept := FilterProvenance(sc, 3, evs);
    ScopeAndProvenancePreservation(sc, 3, evs);
    assert Observed(sc, 3, 1) in kept;
    assert !(Invented(sc, 3, 2) in kept);
  }

  // =======================================================================
  // 14. ACT-CLINEMM-RCT-01-C1-C1-C1 — R05-A SUCCESSOR CONTRACT.
  //     ORIGIN SEMANTICS, IDENTITY CONSERVATION AND CURRENT-OUTCOME METADATA.
  //
  //     SUPERSEDES the tail-only TailSum/SelectK/BudgetDecisionSound model for
  //     R05-A (those lemmas stay as inherited predecessor claims). This section
  //     models the ACTUAL priority/feasibility metadata semantics the production
  //     selector implements: a certified origin needs a JUSTIFIED prefix THROUGH
  //     the first substantive decomposition; a positive no-decomposition claim
  //     needs a COMPLETE authoritative whole-cut observation; the SPECIFIC
  //     original identity is conserved through selection/rebudget; and the
  //     CURRENT priority outcome is a single unambiguous token.
  //
  //     ABSTRACTION BOUNDARY: candidate byte admissibility is the abstract
  //     predicate/weight model below. No serialization monotonicity is assumed
  //     and UTF-8 is NOT asserted here. The exact whole-record UTF-8 cost and
  //     the concrete serialization are bound by tdp02c1.formal-verify.ts against
  //     the ACTUAL serialized candidate.
  // =======================================================================

  datatype EvCls =
    | ClsCommitted | ClsRefused | ClsNotPersisted | ClsUnresolved
    | ClsReconNotApplied | ClsReconUnresolved | ClsBaselineLoaded

  datatype EvFam =
    | FamInit | FamRestore | FamProposeBreakdown | FamDecomposeItem | FamAdmitRel
    | FamRecordRound | FamEvalCompletion | FamCancel | FamOther

  datatype SEvent = SEvent(cls: EvCls, fam: EvFam, before: Rev, after: Rev, identityKnown: bool)

  predicate IsCommittedE(e: SEvent) { e.cls == ClsCommitted }
  predicate AdvE(e: SEvent) { e.after == e.before + 1 }
  predicate IsSubstantiveE(e: SEvent) {
    e.fam == FamProposeBreakdown || e.fam == FamDecomposeItem || e.fam == FamAdmitRel
  }
  predicate IsCommittedSubstantiveE(e: SEvent) { IsCommittedE(e) && IsSubstantiveE(e) }

  // chain = the COMMITTED events of the observation in ordinal order.
  datatype Observation = Observation(
    chain: seq<SEvent>, cut: Rev, evicted: nat,
    restored: bool, conflict: bool, observerFailed: bool)

  // Index of the first committed substantive decomposition, or |chain| if none.
  function FirstSubstantive(chain: seq<SEvent>): nat
    decreases |chain|
  {
    if |chain| == 0 then 0
    else if IsCommittedSubstantiveE(chain[0]) then 0
    else 1 + FirstSubstantive(chain[1..])
  }

  // The first k elements form a contiguous +1 chain from revision 0 with known
  // identities (a JUSTIFIED prefix). Total; false when k > |chain|.
  function ChainPrefixValid(chain: seq<SEvent>, k: nat): bool
    decreases k
  {
    if k == 0 then true
    else if k > |chain| then false
    else if !ChainPrefixValid(chain, k - 1) then false
    else if k == 1 then (chain[0].before == 0 && AdvE(chain[0]) && chain[0].identityKnown)
    else (chain[k-1].before == chain[k-2].after && AdvE(chain[k-1]) && chain[k-1].identityKnown)
  }

  // Whole observed chain contiguous from 0 to the captured cut.
  function ChainCoversCut(chain: seq<SEvent>, cut: Rev): bool {
    ChainPrefixValid(chain, |chain|) &&
    (if |chain| == 0 then cut == 0 else chain[|chain|-1].after == cut)
  }

  // The authoritative whole-cut observation is COMPLETE.
  predicate ObservationComplete(obs: Observation) {
    !obs.conflict && !obs.observerFailed && obs.evicted == 0 && !obs.restored &&
    ChainCoversCut(obs.chain, obs.cut)
  }

  // The prefix THROUGH the first substantive event is a justified original.
  function PrefixThroughOriginal(obs: Observation): bool {
    var f := FirstSubstantive(obs.chain);
    !obs.conflict && !obs.observerFailed && obs.evicted == 0 && !obs.restored &&
    f < |obs.chain| && ChainPrefixValid(obs.chain, f + 1)
  }

  datatype OriginStatus =
    | KnownOriginal | EarliestRetained | OmittedForExport
    | NoDecompositionObserved | UnknownPriorHistory

  function ClassifyOrigin(obs: Observation): OriginStatus {
    var f := FirstSubstantive(obs.chain);
    if f < |obs.chain| then
      (if PrefixThroughOriginal(obs) then KnownOriginal else EarliestRetained)
    else
      (if ObservationComplete(obs) then NoDecompositionObserved else UnknownPriorHistory)
  }

  // F-A1 — a certified first substantive observation requires a JUSTIFIED prefix
  // through its identity, never merely observedStart == 0.
  lemma KnownOriginalRequiresJustifiedPrefix(obs: Observation)
    ensures ClassifyOrigin(obs) == KnownOriginal ==>
      (FirstSubstantive(obs.chain) < |obs.chain| &&
       ChainPrefixValid(obs.chain, FirstSubstantive(obs.chain) + 1) &&
       !obs.conflict && !obs.observerFailed && obs.evicted == 0 && !obs.restored)
    ensures obs.conflict || obs.observerFailed || obs.evicted > 0 || obs.restored ==>
      ClassifyOrigin(obs) != KnownOriginal
  {
    if ClassifyOrigin(obs) == KnownOriginal {
      assert FirstSubstantive(obs.chain) < |obs.chain|;
      assert PrefixThroughOriginal(obs);
    }
  }

  // F-A1 — a positive no-decomposition claim requires a COMPLETE authoritative
  // whole-cut observation (never merely a known original start).
  lemma NoAbsenceWithoutCompleteObservation(obs: Observation)
    ensures ClassifyOrigin(obs) == NoDecompositionObserved ==>
      (ObservationComplete(obs) && !(FirstSubstantive(obs.chain) < |obs.chain|))
  {
    if ClassifyOrigin(obs) == NoDecompositionObserved {
      assert !(FirstSubstantive(obs.chain) < |obs.chain|);
      assert ObservationComplete(obs);
    }
  }


  // ---- F-A2 — selected-identity conservation and rebudget ----

  datatype Incoming = InKnownOriginal | InEarliestRetained | InOmitted | InNoDecomposed | InUnknown

  // Corrected candidate-origin rule: KnownOriginal / EarliestRetained ONLY IF the
  // SPECIFIC certified original event survives into the emission.
  function CandidateOrigin(incoming: Incoming, originalKept: bool): OriginStatus {
    match incoming
    case InKnownOriginal => if originalKept then KnownOriginal else OmittedForExport
    case InEarliestRetained => if originalKept then EarliestRetained else OmittedForExport
    case InNoDecomposed => NoDecompositionObserved
    case InOmitted => OmittedForExport
    case InUnknown => UnknownPriorHistory
  }

  // A known-origin token with the original omitted is FORBIDDEN; a later retained
  // decomposition can never stand in for the omitted original (R3 / M-A2b).
  lemma KnownOriginalRequiresSpecificOriginalKept(incoming: Incoming, originalKept: bool)
    ensures CandidateOrigin(incoming, originalKept) == KnownOriginal ==>
      (incoming == InKnownOriginal && originalKept)
    ensures incoming == InKnownOriginal && !originalKept ==>
      CandidateOrigin(incoming, originalKept) == OmittedForExport
  {}

  // Rebudget can never restore a lost identity or upgrade prior knowledge.
  lemma NoResurrectionOrUpgrade(incoming: Incoming, originalKept: bool)
    ensures incoming != InKnownOriginal ==> CandidateOrigin(incoming, originalKept) != KnownOriginal
    ensures !originalKept ==> CandidateOrigin(incoming, originalKept) != KnownOriginal
  {}

  // ---- F-A2 — the ORIGINAL-KEPT boolean is BOUND to the SPECIFIC admitted
  // first substantive event identity/index of the retained population. It is
  // never "some decomposition survived". ----

  // Index (in ordinal order) of the first COMMITTED SUBSTANTIVE decomposition
  // of the admitted retained event sequence, or -1 when none is admitted.
  function FirstCommittedSubstantive(events: seq<SEvent>, from: nat): int
    decreases |events| - from
  {
    if from >= |events| then -1
    else if IsCommittedSubstantiveE(events[from]) then from
    else FirstCommittedSubstantive(events, from + 1)
  }

  // The original-kept fact is MEMBERSHIP of that exact index in the emitted
  // index subset.
  predicate OriginIndexChosen(events: seq<SEvent>, chosen: seq<nat>) {
    var idx := FirstCommittedSubstantive(events, 0);
    idx >= 0 && (idx as nat) in chosen
  }

  lemma KnownOriginalBindsToSpecificIndex(events: seq<SEvent>, chosen: seq<nat>)
    ensures CandidateOrigin(InKnownOriginal, OriginIndexChosen(events, chosen)) == KnownOriginal
      <==> OriginIndexChosen(events, chosen)
    ensures !OriginIndexChosen(events, chosen)
      ==> CandidateOrigin(InKnownOriginal, OriginIndexChosen(events, chosen)) == OmittedForExport
  {}

  // A retained substantive decomposition whose SPECIFIC first index is NOT
  // emitted yields OmittedForExport — never KnownOriginal (R3 / M-A2b).
  lemma OmittedOriginalIsOmittedForExport(events: seq<SEvent>, chosen: seq<nat>)
    requires FirstCommittedSubstantive(events, 0) >= 0
    requires !OriginIndexChosen(events, chosen)
    ensures CandidateOrigin(InKnownOriginal, OriginIndexChosen(events, chosen)) == OmittedForExport
    ensures CandidateOrigin(InKnownOriginal, OriginIndexChosen(events, chosen)) != KnownOriginal
  {}

  // A non-restoring rebudget (next emitted indices subset of the previous ones)
  // can NEVER bring the omitted original index back, so a later event or a
  // rebudget can never upgrade an omitted/unknown origin to KnownOriginal.
  lemma RebudgetCannotRestoreOriginalIndex(events: seq<SEvent>, prev: seq<nat>, next: seq<nat>)
    requires FirstCommittedSubstantive(events, 0) >= 0
    requires forall x :: x in next ==> x in prev
    requires !OriginIndexChosen(events, prev)
    ensures !OriginIndexChosen(events, next)
    ensures CandidateOrigin(InKnownOriginal, OriginIndexChosen(events, next)) != KnownOriginal
  {}

  // Abstract complete-envelope admissibility: base overhead (fixed fields +
  // REQUIRED metadata) plus additive per-event weights. NOT a serialization
  // model — no monotonicity of real serialization is assumed here. The
  // ILLUSTRATIVE additive instance below is separated from the GENERAL walk
  // theorem (WalkByAdmissible) stated over an arbitrary candidate-admissibility
  // predicate.
  function WeightAt(weights: seq<nat>, idx: nat): nat {
    if idx < |weights| then weights[idx] else 0
  }
  function SumChosen(weights: seq<nat>, chosen: seq<nat>): nat
    decreases |chosen|
  {
    if |chosen| == 0 then 0
    else WeightAt(weights, chosen[0]) + SumChosen(weights, chosen[1..])
  }
  function FitsSet(weights: seq<nat>, base: nat, cap: nat, chosen: seq<nat>): bool {
    base + SumChosen(weights, chosen) <= cap
  }

  // The ACTUAL ordered greedy feasible walk: skip an infeasible anchor and
  // CONTINUE to affordable lower-priority events; never evict an accepted one.
  function Walk(weights: seq<nat>, base: nat, cap: nat, priority: seq<nat>, chosen: seq<nat>): seq<nat>
    decreases |priority|
  {
    if |priority| == 0 then chosen
    else
      var next := priority[0];
      if FitsSet(weights, base, cap, chosen + [next]) then
        Walk(weights, base, cap, priority[1..], chosen + [next])
      else
        Walk(weights, base, cap, priority[1..], chosen)
  }

  // M-A5 fault: STOP at the first infeasible higher-priority anchor (prefix).
  function PrefixStopWalk(weights: seq<nat>, base: nat, cap: nat, priority: seq<nat>, chosen: seq<nat>): seq<nat>
    decreases |priority|
  {
    if |priority| == 0 then chosen
    else
      var next := priority[0];
      if FitsSet(weights, base, cap, chosen + [next]) then
        PrefixStopWalk(weights, base, cap, priority[1..], chosen + [next])
      else
        chosen
  }

  // The walk only ever keeps a feasible set when it starts from one.
  lemma WalkKeepsFeasible(weights: seq<nat>, base: nat, cap: nat, priority: seq<nat>, chosen: seq<nat>)
    requires FitsSet(weights, base, cap, chosen)
    ensures FitsSet(weights, base, cap, Walk(weights, base, cap, priority, chosen))
    decreases |priority|
  {
    if |priority| > 0 {
      var next := priority[0];
      if FitsSet(weights, base, cap, chosen + [next]) {
        WalkKeepsFeasible(weights, base, cap, priority[1..], chosen + [next]);
      } else {
        WalkKeepsFeasible(weights, base, cap, priority[1..], chosen);
      }
    }
  }

  // Every accepted index comes from the priority order (no invented selection).
  lemma WalkSubsetOfPriority(weights: seq<nat>, base: nat, cap: nat, priority: seq<nat>, chosen: seq<nat>)
    ensures forall x :: x in Walk(weights, base, cap, priority, chosen) ==> (x in chosen || x in priority)
    decreases |priority|
  {
    if |priority| > 0 {
      var next := priority[0];
      if FitsSet(weights, base, cap, chosen + [next]) {
        WalkSubsetOfPriority(weights, base, cap, priority[1..], chosen + [next]);
      } else {
        WalkSubsetOfPriority(weights, base, cap, priority[1..], chosen);
      }
    }
  }

  // ---- F-A2 — GENERAL (NON-ADDITIVE, NON-MONOTONE) PRIORITY WALK ----
  // Complete-envelope admissibility (whole-record exact UTF-8 size) is NOT
  // additive and NOT monotone, so the frozen selection walk is stated over an
  // ARBITRARY candidate-admissibility predicate. No arithmetic-to-UTF8 claim is
  // made: the concrete `FitsSet` above is an illustrative additive instance only.

  predicate IsPrefixOf(a: seq<nat>, b: seq<nat>) {
    |a| <= |b| && forall i :: 0 <= i < |a| ==> a[i] == b[i]
  }

  lemma PrefixMembership(a: seq<nat>, b: seq<nat>, x: nat)
    requires IsPrefixOf(a, b)
    requires x in a
    ensures x in b
  {
    var i :| 0 <= i < |a| && a[i] == x;
    assert b[i] == a[i];
  }

  lemma PrefixTransitive(a: seq<nat>, b: seq<nat>, c: seq<nat>)
    requires IsPrefixOf(a, b) && IsPrefixOf(b, c)
    ensures IsPrefixOf(a, c)
  {}

  // The ACTUAL ordered greedy feasible walk over an arbitrary admissibility
  // predicate: an infeasible higher-priority candidate is SKIPPED and the
  // remaining priority list is still considered; an accepted choice is never
  // evicted; the result stays in ordinal priority order.
  function WalkByAdmissible(admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>): seq<nat>
    decreases |priority|
  {
    if |priority| == 0 then chosen
    else
      var next := priority[0];
      if admissible(chosen + [next]) then
        WalkByAdmissible(admissible, priority[1..], chosen + [next])
      else
        WalkByAdmissible(admissible, priority[1..], chosen)
  }

  // M-A5 fault: STOP the walk at the first infeasible anchor, suppressing every
  // affordable lower-priority event.
  function MutantPrefixStopByAdmissible(admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>): seq<nat>
    decreases |priority|
  {
    if |priority| == 0 then chosen
    else
      var next := priority[0];
      if admissible(chosen + [next]) then
        MutantPrefixStopByAdmissible(admissible, priority[1..], chosen + [next])
      else
        chosen
  }

  // Nothing already accepted is evicted or reordered.
  lemma WalkByAdmissibleKeepsChosen(admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>)
    ensures IsPrefixOf(chosen, WalkByAdmissible(admissible, priority, chosen))
    decreases |priority|
  {
    if |priority| > 0 {
      var next := priority[0];
      if admissible(chosen + [next]) {
        WalkByAdmissibleKeepsChosen(admissible, priority[1..], chosen + [next]);
        assert IsPrefixOf(chosen, chosen + [next]);
        PrefixTransitive(chosen, chosen + [next], WalkByAdmissible(admissible, priority[1..], chosen + [next]));
      } else {
        WalkByAdmissibleKeepsChosen(admissible, priority[1..], chosen);
      }
    }
  }

  // No candidate is invented: every emitted index is an admitted priority index
  // or was already chosen.
  lemma WalkByAdmissibleSubsetOfPriority(admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>)
    ensures forall x :: x in WalkByAdmissible(admissible, priority, chosen) ==> (x in chosen || x in priority)
    decreases |priority|
  {
    if |priority| > 0 {
      var next := priority[0];
      if admissible(chosen + [next]) {
        WalkByAdmissibleSubsetOfPriority(admissible, priority[1..], chosen + [next]);
        assert forall x :: x in WalkByAdmissible(admissible, priority[1..], chosen + [next]) ==>
          (x in chosen + [next] || x in priority[1..]);
      } else {
        WalkByAdmissibleSubsetOfPriority(admissible, priority[1..], chosen);
      }
    }
  }

  // An infeasible higher-priority anchor is SKIPPED, not fatal: the remaining
  // priority list is still walked (kills M-A5).
  lemma WalkByAdmissibleSkipsInfeasible(
    admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>
  )
    requires |priority| > 0
    requires !admissible(chosen + [priority[0]])
    ensures WalkByAdmissible(admissible, priority, chosen)
      == WalkByAdmissible(admissible, priority[1..], chosen)
  {}

  // Every element ADDED by the walk was ADMISSIBLE on the exact complete
  // candidate set at the moment it was admitted. No metadata-free /
  // inadmissible candidate can ever appear as an accepted addition.
  lemma WalkByAdmissibleAddsOnlyAdmissible(
    admissible: seq<nat> -> bool, priority: seq<nat>, chosen: seq<nat>, acc: seq<nat>
  )
    requires acc == WalkByAdmissible(admissible, priority, chosen)
    ensures forall y :: y in acc && !(y in chosen) ==>
      exists c: seq<nat> :: admissible(c) && y in c && (forall z :: z in c ==> z in acc)
    decreases |priority|
  {
    if |priority| > 0 {
      var next := priority[0];
      if admissible(chosen + [next]) {
        WalkByAdmissibleKeepsChosen(admissible, priority[1..], chosen + [next]);
        WalkByAdmissibleAddsOnlyAdmissible(admissible, priority[1..], chosen + [next], acc);
        assert IsPrefixOf(chosen + [next], acc);
        forall z | z in chosen + [next] ensures z in acc {
          PrefixMembership(chosen + [next], acc, z);
        }
      } else {
        WalkByAdmissibleAddsOnlyAdmissible(admissible, priority[1..], chosen, acc);
      }
    }
  }

  // ---- F-A3 — current priority outcome metadata ----

  datatype PriorityOutcome = PrioApplied | PrioNotRetained | PrioNone

  // Corrected: exactly ONE CURRENT priority outcome when anything is omitted;
  // none when nothing is omitted. Prior outcome tokens are REPLACED, never carried.
  function CurrentPriorityTokens(omitted: nat, anchorKept: bool): seq<PriorityOutcome> {
    if omitted > 0 then [if anchorKept then PrioApplied else PrioNotRetained] else []
  }

  lemma CurrentPriorityOutcomeUnambiguous(omitted: nat, anchorKept: bool)
    ensures |CurrentPriorityTokens(omitted, anchorKept)| <= 1
    ensures omitted > 0 ==> |CurrentPriorityTokens(omitted, anchorKept)| == 1
    ensures omitted == 0 ==> |CurrentPriorityTokens(omitted, anchorKept)| == 0
    ensures omitted > 0 && anchorKept ==> CurrentPriorityTokens(omitted, anchorKept) == [PrioApplied]
    ensures omitted > 0 && !anchorKept ==> CurrentPriorityTokens(omitted, anchorKept) == [PrioNotRetained]
  {}

  // ---- F-A3 — emitted/omitted counts DERIVED FROM THE ADMITTED SELECTION ----
  // Emitted ordinals are strictly ascending and unique; the counts are DERIVED
  // from the admitted retained population and the concrete chosen index subset
  // (plus any PRIOR omission already charged). They are never an assumed target
  // equation and never an identity function of the target.
  function UniqueAscending(ords: seq<nat>): bool {
    forall i, j :: 0 <= i < j < |ords| ==> ords[i] < ords[j]
  }

  predicate ChosenWithinDomain(total: nat, chosen: seq<nat>) {
    forall i :: 0 <= i < |chosen| ==> chosen[i] < total
  }

  predicate ChosenUnique(chosen: seq<nat>) {
    forall i, j :: 0 <= i < j < |chosen| ==> chosen[i] != chosen[j]
  }

  // A chosen index set is ADMITTED for emission only when it is a unique subset
  // of the retained ordinal domain, emitted in ascending ordinal order.
  predicate AdmittedSelection(total: nat, chosen: seq<nat>) {
    ChosenWithinDomain(total, chosen) && ChosenUnique(chosen) && UniqueAscending(chosen)
  }

  // emitted = |chosen| (the selected subset), derived from the subset itself.
  function EmittedCount(chosen: seq<nat>): nat { |chosen| }

  // omitted = prior omission already charged (retained - total) + newly dropped
  // (total - |chosen|).
  function OmittedCount(retained: nat, total: nat, chosen: seq<nat>): nat {
    if |chosen| <= total && total <= retained then (retained - total) + (total - |chosen|) else 0
  }

  lemma ConservationSound(retained: nat, total: nat, chosen: seq<nat>)
    requires |chosen| <= total <= retained
    requires AdmittedSelection(total, chosen)
    ensures EmittedCount(chosen) + OmittedCount(retained, total, chosen) == retained
    ensures EmittedCount(chosen) == |chosen|
    ensures EmittedCount(chosen) <= retained
    ensures OmittedCount(retained, total, chosen) == retained - |chosen|
  {
    assert (retained - total) + (total - |chosen|) == retained - |chosen|;
  }

  // ---- F-A3/A8 — REBUDGET IS NON-RESTORING ----
  // The CORRECT rebudget relation: the next emitted index set is a SUBSET of
  // the previously emitted one. Nothing already omitted is ever restored.
  predicate RebudgetNonRestoring(prev: seq<nat>, next: seq<nat>) {
    forall x :: x in next ==> x in prev
  }

  function FilterIn(xs: seq<nat>, allowed: seq<nat>): seq<nat>
    decreases |xs|
  {
    if |xs| == 0 then []
    else if xs[0] in allowed then [xs[0]] + FilterIn(xs[1..], allowed)
    else FilterIn(xs[1..], allowed)
  }

  lemma FilterInMember(xs: seq<nat>, allowed: seq<nat>, x: nat)
    requires x in FilterIn(xs, allowed)
    ensures x in xs && x in allowed
  {}

  // The CORRECT rebudget of an already-truncated emission: walk the priority
  // list RESTRICTED to the previously emitted indices.
  function RebudgetSelection(admissible: seq<nat> -> bool, priority: seq<nat>, prev: seq<nat>): seq<nat> {
    WalkByAdmissible(admissible, FilterIn(priority, prev), [])
  }

  lemma RebudgetNeverRestores(
    admissible: seq<nat> -> bool, priority: seq<nat>, prev: seq<nat>, next: seq<nat>
  )
    requires next == RebudgetSelection(admissible, priority, prev)
    ensures RebudgetNonRestoring(prev, next)
  {
    var restricted := FilterIn(priority, prev);
    WalkByAdmissibleSubsetOfPriority(admissible, restricted, []);
    forall x | x in next ensures x in prev {
      FilterInMember(priority, prev, x);
    }
  }


  // ---- F-A4 — observation / authority conservation ----

  predicate IsTerminalFamilyM(e: SEvent) { e.fam == FamEvalCompletion || e.fam == FamCancel }

  // An AUTHORITY-ESTABLISHED terminal transition: committed AND advancing (+1).
  predicate TerminalAuthority(e: SEvent) {
    IsCommittedE(e) && IsTerminalFamilyM(e) && AdvE(e)
  }

  lemma TerminalFamilyAloneInsufficient(e: SEvent)
    requires !IsCommittedE(e) || !AdvE(e)
    ensures !TerminalAuthority(e)
  {}

  // A non-committed observation can never be an authoritative terminal and can
  // never create a commit: the selector/recorder is observational only.
  lemma NonCommitCannotBeTerminalOrCommit(e: SEvent)
    requires !IsCommittedE(e)
    ensures !TerminalAuthority(e)
    ensures !IsCommittedE(e)
  {}

  // initialize / restore_snapshot are structural ESTABLISHMENT / baseline
  // facts, never a substantive decomposition (kills M-A1).
  lemma InitializeAndRestoreAreNotDecomposition(e: SEvent)
    requires e.fam == FamInit || e.fam == FamRestore
    ensures !IsSubstantiveE(e)
  {}

  // A refusal/recovery observation keeps its OWN anchor class and is never the
  // terminal class (kills M-A3).
  lemma RefusalRecoveryIsSeparateAnchorClass(e: SEvent)
    requires IsRefusalRecoveryCls(e)
    ensures CorrectAnchorClass(e) == AcRefusalRecovery
    ensures CorrectAnchorClass(e) != AcTerminal
  {}

  // Required envelope metadata (the base overhead: fixed fields + the REQUIRED
  // origin / priority tokens) is part of admissibility, never optional.
  lemma RequiredMetadataIsPartOfAdmissibility(weights: seq<nat>, base: nat, cap: nat, chosen: seq<nat>)
    ensures FitsSet(weights, base, cap, chosen) ==> base + SumChosen(weights, chosen) <= cap
  {}

  lemma MetadataFreeFitIsNotAdmissible(weights: seq<nat>, base: nat, cap: nat, chosen: seq<nat>)
    requires base > 0
    requires SumChosen(weights, chosen) <= cap
    requires base + SumChosen(weights, chosen) > cap
    ensures !FitsSet(weights, base, cap, chosen)
  {}

  // ---- Model-side semantic MUTANTS (each must be REJECTED by the contract) ----

  // M-A1 — treat initialize/restored baseline as substantive decomposition.
  predicate MutantSubstantiveTreatsInit(e: SEvent) {
    e.fam == FamProposeBreakdown || e.fam == FamDecomposeItem || e.fam == FamAdmitRel ||
    e.fam == FamInit || e.fam == FamRestore
  }

  // M-A2a — accept origin/absence from observedStart == 0 ignoring continuity,
  // flags and whole-cut completeness.
  function MutantOriginFromStartZero(obs: Observation): OriginStatus {
    var startedAtZero := if |obs.chain| > 0 then obs.chain[0].before == 0 else false;
    var hasSub := FirstSubstantive(obs.chain) < |obs.chain|;
    if hasSub then (if startedAtZero then KnownOriginal else EarliestRetained)
    else (if startedAtZero then NoDecompositionObserved else UnknownPriorHistory)
  }

  // M-A2b — promote a later-only emission to known_original (substitute ANY kept
  // decomposition for the exact original).
  function MutantAnyKeptDecomposition(incoming: Incoming, anyDecompKept: bool): OriginStatus {
    if anyDecompKept then
      (if incoming == InKnownOriginal then KnownOriginal else EarliestRetained)
    else CandidateOrigin(incoming, false)
  }

  // M-A3 — collapse refusal/recovery and committed terminal priority classes.
  datatype AnchorClass = AcOrigin | AcRefusalRecovery | AcTerminal | AcLater
  function IsRefusalRecoveryCls(e: SEvent): bool {
    e.cls == ClsRefused || e.cls == ClsUnresolved || e.cls == ClsNotPersisted ||
    e.cls == ClsReconNotApplied || e.cls == ClsReconUnresolved
  }
  function CorrectAnchorClass(e: SEvent): AnchorClass {
    if IsCommittedE(e) && IsSubstantiveE(e) then AcOrigin
    else if IsRefusalRecoveryCls(e) then AcRefusalRecovery
    else if TerminalAuthority(e) then AcTerminal
    else AcLater
  }
  function MutantCollapseAnchorClass(e: SEvent): AnchorClass {
    if IsCommittedE(e) && IsSubstantiveE(e) then AcOrigin
    else if IsRefusalRecoveryCls(e) || TerminalAuthority(e) then AcTerminal
    else AcLater
  }

  // M-A4 — terminal family alone admits noncommitted / non-advancing attempts.
  predicate MutantTerminalByFamily(e: SEvent) { IsTerminalFamilyM(e) }

  // M-A6a — omit required current metadata from admissibility (metadata-free fit).
  function MutantMetadataFreeFit(weights: seq<nat>, cap: nat, chosen: seq<nat>): bool {
    SumChosen(weights, chosen) <= cap
  }

  // M-A6b — carry a PRIOR priority outcome and append the current one.
  function MutantAppendPriority(prior: seq<PriorityOutcome>, omitted: nat, anchorKept: bool): seq<PriorityOutcome> {
    prior + CurrentPriorityTokens(omitted, anchorKept)
  }

  // M-A7 — promote a partial (omitted>0) emission to complete.
  function MutantPromotePartial(observationComplete: bool, omitted: nat): CoverageClass {
    if observationComplete then Complete else Partial
  }

  // M-A8 — rebudget re-adds previously omitted events (restoration).
  function MutantRebudgetRestores(prevEmitted: seq<nat>, omittedBefore: seq<nat>): seq<nat> {
    prevEmitted + omittedBefore
  }


  // ---- Non-vacuity: the four reproduced cases R1–R4 and positive controls ----
  method {:fuel FirstSubstantive,6} {:fuel ChainPrefixValid,6} {:fuel ChainCoversCut,6}
         {:fuel PrefixThroughOriginal,6} {:fuel ClassifyOrigin,6} {:fuel ObservationComplete,6}
         {:fuel SumChosen,6} {:fuel WeightAt,6} {:fuel FitsSet,6} {:fuel Walk,6}
         {:fuel PrefixStopWalk,6} NonVacuityR05A() {
    // Positive complete-origin (preserved): contiguous chain 0->1->2 with a real
    // decomposition at ordinal 2 => KnownOriginal.
    var initEv := SEvent(ClsCommitted, FamInit, 0, 1, true);
    var bdEv := SEvent(ClsCommitted, FamProposeBreakdown, 1, 2, true);
    var goodObs := Observation([initEv, bdEv], 2, 0, false, false, false);
    assert ClassifyOrigin(goodObs) == KnownOriginal;
    KnownOriginalRequiresJustifiedPrefix(goodObs);

    // Positive complete-absence (preserved): contiguous 0->1->2, no substantive
    // decomposition, complete to cut => NoDecompositionObserved.
    var rrEv := SEvent(ClsCommitted, FamRecordRound, 1, 2, true);
    var absentObs := Observation([initEv, rrEv], 2, 0, false, false, false);
    assert ClassifyOrigin(absentObs) == NoDecompositionObserved;
    NoAbsenceWithoutCompleteObservation(absentObs);

    // R1 — a gap (rev 1->2 missing) before the first substantive decomposition:
    // the historical first is UNPROVEN => EarliestRetained, never KnownOriginal.
    var gapDec := SEvent(ClsCommitted, FamDecomposeItem, 2, 3, true);
    var r1 := Observation([initEv, gapDec], 3, 0, false, false, false);
    assert ClassifyOrigin(r1) == EarliestRetained;
    assert ClassifyOrigin(r1) != KnownOriginal;
    KnownOriginalRequiresJustifiedPrefix(r1);

    // R1 negative — observer failure and conflict never certify the original.
    var r1fail := Observation([bdEv], 2, 0, false, false, true);
    assert ClassifyOrigin(r1fail) != KnownOriginal;
    var r1conf := Observation([bdEv], 2, 0, false, true, false);
    assert ClassifyOrigin(r1conf) != KnownOriginal;

    // R2 — unobserved SUFFIX (cut 3, only 0->1 observed): cannot assert a positive
    // whole-cut absence => UnknownPriorHistory, never NoDecompositionObserved.
    var r2 := Observation([initEv], 3, 0, false, false, false);
    assert ClassifyOrigin(r2) == UnknownPriorHistory;
    assert ClassifyOrigin(r2) != NoDecompositionObserved;
    NoAbsenceWithoutCompleteObservation(r2);

    // R3 — later-only emission: the certified original (propose_breakdown) is
    // omitted, only a later decompose_item survives => OmittedForExport.
    assert CandidateOrigin(InKnownOriginal, false) == OmittedForExport;
    assert CandidateOrigin(InKnownOriginal, false) != KnownOriginal;
    KnownOriginalRequiresSpecificOriginalKept(InKnownOriginal, false);

    // R4 — current priority outcome is a single unambiguous token; rebudget can
    // never restore or upgrade. Prior/appended duplicates are forbidden.
    assert CurrentPriorityTokens(2, false) == [PrioNotRetained];
    assert |CurrentPriorityTokens(2, false)| == 1;
    CurrentPriorityOutcomeUnambiguous(2, false);
    assert CandidateOrigin(InOmitted, false) == OmittedForExport;
    NoResurrectionOrUpgrade(InOmitted, false);

    // Terminal authority — committed AND advancing required.
    var refusedTerm := SEvent(ClsRefused, FamEvalCompletion, 1, 1, false);
    assert !TerminalAuthority(refusedTerm);
    var nonAdvTerm := SEvent(ClsCommitted, FamEvalCompletion, 1, 1, true);
    assert !TerminalAuthority(nonAdvTerm);
    var goodTerm := SEvent(ClsCommitted, FamEvalCompletion, 1, 2, true);
    assert TerminalAuthority(goodTerm);
  }


  // ---- Model-side SEMANTIC MUTANTS: every fault must be REJECTED ----
  method {:fuel FirstSubstantive,6} {:fuel ChainPrefixValid,6} {:fuel ChainCoversCut,6}
         {:fuel PrefixThroughOriginal,6} {:fuel ClassifyOrigin,6} {:fuel ObservationComplete,6}
         {:fuel SumChosen,6} {:fuel WeightAt,6} {:fuel FitsSet,6} {:fuel Walk,6}
         {:fuel PrefixStopWalk,6} {:fuel MutantOriginFromStartZero,6}
         {:fuel MutantAnyKeptDecomposition,6} {:fuel MutantMetadataFreeFit,6}
         {:fuel MutantAppendPriority,6} {:fuel CurrentPriorityTokens,6}
         {:fuel MutantPromotePartial,6} {:fuel MutantCollapseAnchorClass,6}
         {:fuel CorrectAnchorClass,6} ModelMutantSensitivity() {
    var initEv := SEvent(ClsCommitted, FamInit, 0, 1, true);
    var rrEv := SEvent(ClsCommitted, FamRecordRound, 1, 2, true);
    var bdEv := SEvent(ClsCommitted, FamProposeBreakdown, 1, 2, true);

    // M-A1 — initialize treated as substantive decomposition.
    assert !IsSubstantiveE(initEv);
    assert MutantSubstantiveTreatsInit(initEv);
    var initOnly := Observation([initEv], 1, 0, false, false, false);
    assert ClassifyOrigin(initOnly) == NoDecompositionObserved; // contract says ABSENT

    // M-A2a — origin from observedStart==0 despite gap / missing suffix (R1/R2).
    var gapDec := SEvent(ClsCommitted, FamDecomposeItem, 2, 3, true);
    var r1 := Observation([initEv, gapDec], 3, 0, false, false, false);
    assert MutantOriginFromStartZero(r1) == KnownOriginal;   // mutant promotes
    assert ClassifyOrigin(r1) == EarliestRetained;           // contract forbids
    var r2 := Observation([initEv], 3, 0, false, false, false);
    assert MutantOriginFromStartZero(r2) == NoDecompositionObserved; // mutant absence
    assert ClassifyOrigin(r2) == UnknownPriorHistory;                // contract forbids

    // M-A2b — later-only emission promoted to known_original.
    assert MutantAnyKeptDecomposition(InKnownOriginal, true) == KnownOriginal; // mutant
    assert CandidateOrigin(InKnownOriginal, false) == OmittedForExport;        // contract

    // M-A3 — refusal/recovery collapsed into the terminal class.
    var refusedEv := SEvent(ClsRefused, FamOther, 1, 1, false);
    assert CorrectAnchorClass(refusedEv) == AcRefusalRecovery;
    assert MutantCollapseAnchorClass(refusedEv) == AcTerminal;

    // M-A4 — terminal family alone admits a noncommitted / non-advancing attempt.
    var refusedTerm := SEvent(ClsRefused, FamEvalCompletion, 1, 1, false);
    assert !TerminalAuthority(refusedTerm);
    assert MutantTerminalByFamily(refusedTerm);
    var nonAdvTerm := SEvent(ClsCommitted, FamEvalCompletion, 1, 1, true);
    assert !TerminalAuthority(nonAdvTerm);
    assert MutantTerminalByFamily(nonAdvTerm);

    // M-A5 — prefix-stop walk suppresses a feasible later event.
    var w := [200, 10];
    assert Walk(w, 0, 100, [0, 1], []) == [1];
    assert PrefixStopWalk(w, 0, 100, [0, 1], []) == [];

    // M-A6a — metadata-free admissibility admits what the metadata-inclusive cost rejects.
    assert FitsSet([60], 50, 100, [0]) == false;
    assert MutantMetadataFreeFit([60], 100, [0]) == true;

    // M-A6b — carry prior priority outcome and append current (contradiction).
    assert MutantAppendPriority([PrioApplied], 2, false) == [PrioApplied, PrioNotRetained];
    assert |MutantAppendPriority([PrioApplied], 2, false)| == 2;
    assert |CurrentPriorityTokens(2, false)| == 1;

    // M-A7 — promote a partial emission to complete.
    assert MutantPromotePartial(true, 16) == Complete;
    assert ClassifyEmitted(EmittedInput(true, 20, 4, 16, 0)) == Partial;

    // M-A8 — rebudget restores a previously omitted event.
    assert MutantRebudgetRestores([1], [2]) == [1, 2];
    assert 2 in MutantRebudgetRestores([1], [2]);
    assert !(2 in [1]);
  }

}
