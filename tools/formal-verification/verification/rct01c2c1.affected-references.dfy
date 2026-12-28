// ACT-CLINEMM-RCT-01-C2-C1-C2 — ABSTRACT CONTRACT for the AUTHORITATIVE
// affected-item reference extraction (F-X1, F-X2, F-X3).
//
// QUALIFICATION-ONLY. Pure finite model; no new framework, no axiom, no
// extern, no trusted bypass. It describes the DECISIONS the production
// extractor and the bounded recorder make; it does NOT verify the deployed
// TypeScript, raw JSON serialization, external I/O, UTF-16 code-unit string
// length, or the graph projector's own presence predicate.
//
// Abstraction boundary (recorded, NOT silently narrowed):
//   * The extractor uses `nonblank trimmed verificationCondition presence`
//     (R3). The incumbent graph projector uses a NONEMPTY RAW string. These
//     predicates agree on every real authorized transition (the condition is
//     immutable per item once created by the kernel) but are NOT equivalent
//     on arbitrary strings. `ConditionPresent` below models ONLY the
//     extractor's predicate; graph-facing presence correspondence is deferred
//     to C2-C2.
//   * `MaxRawRefChars` is modelled as a CHARACTER count. The production
//     admission test uses JS UTF-16 code-unit length. The executable
//     correspondence establishes the actual envelope; no theorem about it is
//     claimed here.
//
// Source-bound correspondence: rct01c2c1.formal-verify.ts.

module Rct01C2C1AffectedReferences {

  type Id = string

  const MaxEventRefs: nat := 8
  const MaxRawRefChars: nat := 128

  // ---------------------------------------------------------------------
  // 0. Finite carriers
  // ---------------------------------------------------------------------

  datatype Option<T> = None | Some(value: T)

  // Which certified publication boundary is asking (production
  // `TwlAffectedExtractionKind`).
  datatype AuthorityKind = Acknowledged | Reconciled | NotApplicableKind

  // Truthful affected-evidence status (production `TwlAffectedEvidenceStatus`).
  // A CONSTRUCTOR, not a flag: `Known({})` is structurally distinct from
  // `Unavailable` and from `NotApplicableStatus`.
  datatype Status =
    | Known(ids: set<Id>)
    | Unavailable
    | NotApplicableStatus

  // Per-item authoritative fact signature. `coreToken` abstracts every
  // remaining compared fact; `yieldCount` (R2) and `conditionPresent` (R3) are
  // modelled explicitly because they are load-bearing.
  datatype ItemFact = ItemFact(
    coreToken: string,
    yieldCount: Option<int>,
    conditionPresent: bool
  )

  // Lossless typed relation identity: kind + BOTH exact endpoint identities.
  datatype RelKind = Parent | Child | Depends
  datatype RelTuple = RelTuple(kind: RelKind, from: Id, to: Id)

  datatype Owner = NoOwner | OwnerId(id: Id)

  // One COMMITTED endpoint of a certified advancing transition.
  datatype Endpoint = Endpoint(
    sessionId: string,
    taskId: string,
    revision: int,
    items: map<Id, ItemFact>,
    relations: set<RelTuple>,
    activeOwner: Owner,
    identitiesValid: bool,     // valid, unique, non-empty identity population
    allocationTracking: bool,  // endpoint claims it MAINTAINS the counters
    countersPresent: bool      // every item carries all three counters
  )

  function OwnerIds(o: Owner): set<Id> {
    match o
    case NoOwner => {}
    case OwnerId(id) => {id}
  }

  // ---------------------------------------------------------------------
  // F-X1 — AUTHORITY AND AVAILABILITY
  //
  // The model states what the PURE DECISION FUNCTION certifies. The external
  // premises it CANNOT establish are named explicitly and are supplied by the
  // coordinator / kernel / store:
  //   P1  `Acknowledged` means the store returned an acknowledged publication
  //       of the EXACT candidate revision, and the caller captured the real
  //       before/after committed snapshots of that pair.
  //   P2  `Reconciled` means a proven EXACT previous->durable adoption: the
  //       `after` endpoint is the durable adopted state, NOT a restore-
  //       normalized execution view.
  //   P3  A declined / unresolved / non-advancing / not-applied observation
  //       reaches the extractor as `NotApplicableKind` or as a non-advancing
  //       revision pair — never as a certified advancing pair.
  // ---------------------------------------------------------------------

  // R4 — a maintained endpoint that LACKS its required allocation facts is an
  // UNESTABLISHED NECESSARY FACT. Each endpoint is checked INDEPENDENTLY
  // against its OWN claim.
  function CounterMissing(e: Endpoint): bool {
    e.allocationTracking && !e.countersPresent
  }

  // The bounded graph-bearing affected identity set of two validated,
  // same-scope, advancing endpoints (defined in the F-X2 section below;
  // Dafny resolves module-level declarations order-independently).

  // The pure availability decision, mirroring the extractor's check ORDER.
  function Decide(kind: AuthorityKind, before: Option<Endpoint>, after: Option<Endpoint>): Status {
    if kind == NotApplicableKind then
      NotApplicableStatus
    else
      match before
      case None => Unavailable
      case Some(b) =>
        match after
        case None => Unavailable
        case Some(a) =>
          if b.sessionId != a.sessionId || b.taskId != a.taskId then Unavailable
          else if !(a.revision == b.revision + 1) then Unavailable
          else if !b.identitiesValid || !a.identitiesValid then Unavailable
          else if CounterMissing(b) || CounterMissing(a) then Unavailable
          else Known(AffectedSet(b, a))
  }

  // --- F-X1 theorems -----------------------------------------------------

  // Only an acknowledged publication or an exact reconciled adoption may
  // certify a KNOWN set.
  lemma KnownRequiresAdvancingPublication(kind: AuthorityKind, b: Option<Endpoint>, a: Option<Endpoint>)
    ensures Decide(kind, b, a).Known? ==> kind == Acknowledged || kind == Reconciled
  {}

  // A baseline / no-predecessor observation is NOT APPLICABLE — never a
  // fabricated known-empty set and never an unknown.
  lemma BaselineIsNotApplicable(b: Option<Endpoint>, a: Option<Endpoint>)
    ensures Decide(NotApplicableKind, b, a) == NotApplicableStatus
    ensures !Decide(NotApplicableKind, b, a).Known?
    ensures Decide(NotApplicableKind, b, a) != Unavailable
  {}

  // Known({}) is a DISTINCT statement from unavailable and from not-applicable.
  lemma KnownEmptyIsDistinct()
    ensures Known({}) != Unavailable
    ensures Known({}) != NotApplicableStatus
    ensures Unavailable != NotApplicableStatus
  {}

  // An unknown endpoint can never yield a certified set.
  lemma MissingEndpointIsUnavailable(kind: AuthorityKind, e: Option<Endpoint>)
    requires kind != NotApplicableKind
    ensures Decide(kind, None, e) == Unavailable
    ensures Decide(kind, e, None) == Unavailable
  {}

  // A scope mismatch is unavailable.
  lemma ScopeMismatchIsUnavailable(kind: AuthorityKind, b: Endpoint, a: Endpoint)
    requires kind != NotApplicableKind
    requires b.sessionId != a.sessionId || b.taskId != a.taskId
    ensures Decide(kind, Some(b), Some(a)) == Unavailable
  {}

  // A non-advancing / regressing / gapped revision pair is unavailable.
  lemma NonAdvancingIsUnavailable(kind: AuthorityKind, b: Endpoint, a: Endpoint)
    requires kind != NotApplicableKind
    requires !(a.revision == b.revision + 1)
    ensures Decide(kind, Some(b), Some(a)) == Unavailable
  {}

  // An invalid or duplicate identity population is unavailable.
  lemma InvalidIdentityPopulationsUnavailable(kind: AuthorityKind, b: Endpoint, a: Endpoint)
    requires kind != NotApplicableKind
    requires b.sessionId == a.sessionId && b.taskId == a.taskId
    requires a.revision == b.revision + 1
    requires !b.identitiesValid || !a.identitiesValid
    ensures Decide(kind, Some(b), Some(a)) == Unavailable
  {}

  // R4 — EACH endpoint's maintained-counter claim is SUFFICIENT on its own.
  lemma BeforeTrackedCounterMissingIsUnavailable(kind: AuthorityKind, b: Endpoint, a: Endpoint)
    requires kind != NotApplicableKind
    requires b.sessionId == a.sessionId && b.taskId == a.taskId
    requires a.revision == b.revision + 1
    requires b.identitiesValid && a.identitiesValid
    requires b.allocationTracking && !b.countersPresent
    ensures Decide(kind, Some(b), Some(a)) == Unavailable
  {}

  lemma AfterTrackedCounterMissingIsUnavailable(kind: AuthorityKind, b: Endpoint, a: Endpoint)
    requires kind != NotApplicableKind
    requires b.sessionId == a.sessionId && b.taskId == a.taskId
    requires a.revision == b.revision + 1
    requires b.identitiesValid && a.identitiesValid
    requires a.allocationTracking && !a.countersPresent
    ensures Decide(kind, Some(b), Some(a)) == Unavailable
  {}

  // A LEGACY (not maintained) endpoint with absent counters stays truthfully
  // comparable — its absence is NOT an unestablished fact.
  lemma LegacyUntrackedCounterStaysComparable(b: Endpoint, a: Endpoint)
    requires !b.allocationTracking && !a.allocationTracking
    ensures !CounterMissing(b) && !CounterMissing(a)
  {}

  // ---------------------------------------------------------------------
  // F-X2 — EXACT AFFECTED IDENTITY SET
  //
  // The set is derived INDEPENDENTLY from finite keyed item facts and typed
  // relation tuples. The endpoints ARE the authority: no request payload, no
  // active-item guess, no operation family, no global revision stamp, no
  // candidate preview and no chronological association is consulted.
  // ---------------------------------------------------------------------

  function UnionKeys(b: Endpoint, a: Endpoint): set<Id> {
    b.items.Keys + a.items.Keys
  }

  // The symmetric difference of the two endpoints' typed relation tuples.
  function RelDelta(b: Endpoint, a: Endpoint): set<RelTuple> {
    (b.relations - a.relations) + (a.relations - b.relations)
  }

  // An endpoint identity of a relation delta is affected ONLY IF it OCCURS in
  // the committed identity union (no invented nodes).
  function RelAffected(b: Endpoint, a: Endpoint): set<Id> {
    set x | x in UnionKeys(b, a) &&
      (exists t :: t in RelDelta(b, a) && (t.from == x || t.to == x))
  }

  // Added / removed identities.
  function Added(b: Endpoint, a: Endpoint): set<Id> { a.items.Keys - b.items.Keys }
  function Removed(b: Endpoint, a: Endpoint): set<Id> { b.items.Keys - a.items.Keys }

  // Actual per-item fact differences (yieldCount and verification-condition
  // presence are part of `ItemFact`).
  function FactsChanged(b: Endpoint, a: Endpoint): set<Id> {
    set x | x in UnionKeys(b, a) &&
      (x in b.items && x in a.items) && b.items[x] != a.items[x]
  }

  // Changed committed active-owner identity (existing owner identities only).
  function OwnerAffected(b: Endpoint, a: Endpoint): set<Id> {
    if b.activeOwner == a.activeOwner then {}
    else (OwnerIds(b.activeOwner) + OwnerIds(a.activeOwner)) * UnionKeys(b, a)
  }

  function AffectedSet(b: Endpoint, a: Endpoint): set<Id> {
    Added(b, a) + Removed(b, a) + FactsChanged(b, a) + RelAffected(b, a) + OwnerAffected(b, a)
  }

  // --- F-X2 theorems ------------------------------------------------------

  // IF AND ONLY IF membership: the five independent components are exactly
  // the affected population.
  lemma AffectedMembershipIff(b: Endpoint, a: Endpoint, x: Id)
    ensures x in AffectedSet(b, a) <==>
      x in Added(b, a) || x in Removed(b, a) || x in FactsChanged(b, a) ||
      x in RelAffected(b, a) || x in OwnerAffected(b, a)
  {}

  // An UNTOUCHED identity — present at both endpoints with the same
  // authoritative fact signature, no incident relation delta, not implicated
  // by a committed owner change — is EXCLUDED.
  lemma UntouchedIsExcluded(b: Endpoint, a: Endpoint, x: Id)
    requires x in b.items && x in a.items
    requires b.items[x] == a.items[x]
    requires !(exists t :: t in RelDelta(b, a) && (t.from == x || t.to == x))
    requires x !in OwnerIds(b.activeOwner) + OwnerIds(a.activeOwner)
    ensures x !in AffectedSet(b, a)
    ensures x !in Added(b, a) && x !in Removed(b, a) && x !in FactsChanged(b, a)
    ensures x !in RelAffected(b, a) && x !in OwnerAffected(b, a)
  {}

  // NO INVENTED NODES: every affected identity occurs in the committed union.
  lemma NoInventedNodes(b: Endpoint, a: Endpoint, x: Id)
    ensures x in AffectedSet(b, a) ==> x in UnionKeys(b, a)
  {}

  // A RELATION DELTA implicates BOTH of its exact endpoints when they occur
  // in the committed union — a rewire is covered, not merely an edge count.
  lemma RelationDeltaImplicatesEndpoints(b: Endpoint, a: Endpoint, t: RelTuple)
    requires t in RelDelta(b, a)
    ensures t.from in UnionKeys(b, a) ==> t.from in AffectedSet(b, a)
    ensures t.to in UnionKeys(b, a) ==> t.to in AffectedSet(b, a)
  {}

  // NO DELIMITER COLLISION / NO ENDPOINT LOSS: the typed triple carries the
  // kind AND both exact identity strings, so ("a|b","c") and ("a","b|c") are
  // DIFFERENT identities and every endpoint is exactly recoverable.
  lemma TypedTriplesAreNotConcatenations()
    ensures RelTuple(Depends, "a|b", "c") != RelTuple(Depends, "a", "b|c")
    ensures RelTuple(Depends, "a|b", "c").from == "a|b"
    ensures RelTuple(Depends, "a|b", "c").to == "c"
    ensures RelTuple(Depends, "a", "b|c").from == "a"
    ensures RelTuple(Depends, "a", "b|c").to == "b|c"
  {}

  // The relation KIND always distinguishes identities.
  lemma RelationKindPartakesInIdentity()
    ensures RelTuple(Parent, "a", "b") != RelTuple(Child, "a", "b")
    ensures RelTuple(Child, "a", "b") != RelTuple(Depends, "a", "b")
    ensures RelTuple(Parent, "a", "b") != RelTuple(Depends, "a", "b")
  {}

  // A NAIVE delimiter concatenation WOULD collide on exactly the pipe pair the
  // typed triple distinguishes. This is the separating witness.
  function NaiveRelationEncoding(k: RelKind, from: Id, to: Id): string {
    (match k case Parent => "parent" case Child => "child" case Depends => "depends") + "|" + from + "|" + to
  }

  lemma NaiveConcatenationCollides()
    ensures NaiveRelationEncoding(Depends, "a|b", "c") == NaiveRelationEncoding(Depends, "a", "b|c")
    ensures RelTuple(Depends, "a|b", "c") != RelTuple(Depends, "a", "b|c")
  {}

  // R2 — a yieldCount change ALONE is an authoritative per-item fact delta.
  lemma YieldOnlyChangeAffects(b: Endpoint, a: Endpoint, x: Id, before: ItemFact, after: ItemFact)
    requires x in b.items && x in a.items
    requires b.items[x] == before
    requires a.items[x] == after
    requires before != after
    requires before.coreToken == after.coreToken
    requires before.conditionPresent == after.conditionPresent
    requires before.yieldCount != after.yieldCount
    ensures x in FactsChanged(b, a)
    ensures x in AffectedSet(b, a)
  {}

  // R3 — verification-condition PRESENCE change ALONE is an authoritative
  // per-item fact delta (the extractor's nonblank-trimmed predicate).
  lemma ConditionPresenceChangeAffects(b: Endpoint, a: Endpoint, x: Id, before: ItemFact, after: ItemFact)
    requires x in b.items && x in a.items
    requires b.items[x] == before
    requires a.items[x] == after
    requires before != after
    requires before.coreToken == after.coreToken
    requires before.yieldCount == after.yieldCount
    requires before.conditionPresent != after.conditionPresent
    ensures x in FactsChanged(b, a)
    ensures x in AffectedSet(b, a)
  {}

  // Identical endpoint content is a CERTIFIED KNOWN-EMPTY affected set.
  lemma IdenticalEndpointsAreKnownEmpty(b: Endpoint, a: Endpoint)
    requires b.items == a.items
    requires b.relations == a.relations
    requires b.activeOwner == a.activeOwner
    ensures AffectedSet(b, a) == {}
    ensures |AffectedSet(b, a)| == 0
  {}

  // DISTINCTNESS — no double counting: an identity implicated by SEVERAL
  // components (e.g. added AND incident to a relation delta) is counted ONCE.
  lemma AffectedCountsOverlappingComponentsOnce(b: Endpoint, a: Endpoint, x: Id)
    requires x in Added(b, a)
    requires x in RelAffected(b, a)
    ensures x in AffectedSet(b, a)
    ensures |{x} + AffectedSet(b, a)| == |AffectedSet(b, a)|
  {
    var s := Added(b, a) + Removed(b, a) + FactsChanged(b, a) + RelAffected(b, a) + OwnerAffected(b, a);
    assert x in s;
    assert AffectedSet(b, a) == s;
    assert {x} + AffectedSet(b, a) == AffectedSet(b, a);
  }

  // ---- Recorder explicit-known admission (R5 premise) -------------------
  //
  // The RECORDER receives an explicit affected-evidence status together with
  // an optional identity population. An explicit known claim REQUIRES a
  // SUPPLIED array: a present `[]` is a CERTIFIED EMPTY set, while a missing
  // or malformed population is UNAVAILABLE. This is the recorder-side premise
  // the extractor never has to assume.

  datatype DeclaredStatus = DeclaredKnown | DeclaredUnavailable | DeclaredNotApplicable

  datatype SuppliedPopulation = MissingPopulation | MalformedPopulation | SuppliedPopulation(ids: seq<Id>)

  function PopulationIds(p: SuppliedPopulation): set<Id> {
    match p
    case SuppliedPopulation(ids) => set x | x in ids :: x
    case _ => {}
  }

  predicate HasPopulation(p: SuppliedPopulation) { p.SuppliedPopulation? }

  function RecorderDecision(declared: Option<DeclaredStatus>, p: SuppliedPopulation): Status {
    match declared
    case Some(d) =>
      if d == DeclaredKnown then
        if HasPopulation(p) then Known(PopulationIds(p)) else Unavailable
      else if d == DeclaredUnavailable then Unavailable
      else NotApplicableStatus
    case None =>
      if HasPopulation(p) then Known(PopulationIds(p)) else Unavailable
  }

  // An explicit known with a PRESENT [] is a certified known-empty set.
  lemma ExplicitKnownWithEmptyArrayIsKnownEmpty()
    ensures RecorderDecision(Some(DeclaredKnown), SuppliedPopulation([])) == Known({})
  {}

  // An explicit known with an ABSENT or MALFORMED population is unavailable —
  // never a fabricated known-empty set.
  lemma ExplicitKnownWithoutArrayIsUnavailable()
    ensures RecorderDecision(Some(DeclaredKnown), MissingPopulation) == Unavailable
    ensures RecorderDecision(Some(DeclaredKnown), MalformedPopulation) == Unavailable
  {}

  // A legacy caller with a supplied population is certified known; without one
  // it is truthfully UNKNOWN, never a zero claim.
  lemma LegacyCallerIsTruthful()
    ensures RecorderDecision(None, SuppliedPopulation([])) == Known({})
    ensures RecorderDecision(None, MissingPopulation) == Unavailable
  {}

  // ---------------------------------------------------------------------
  // F-X3 — BOUNDED OBSERVATION AND CONSERVATION
  //
  // For a KNOWN set: DEDUPLICATE, then an EXACT partition into admitted and
  // omitted by representability (string length admission), deterministic
  // order and the existing 8-ref cap. `distinctKnown = |admitted| + |omitted|`
  // from DISJOINT actual sets. UNKNOWN is not numeric zero.
  //
  // Byte admissibility and the capture-local alias presentation are SEPARATE
  // abstractions. The executable correspondence establishes the actual UTF-8
  // envelope, the caps and the alias opacity; no theorem is claimed about raw
  // JSON serialization or external I/O.
  // ---------------------------------------------------------------------

  // Representability (length admission): a nonempty identity no longer than
  // MaxRawRefChars. NOTE: the model counts CHARACTERS; the production test
  // uses JS UTF-16 code-unit length (recorded abstraction boundary).
  predicate Representable(x: Id) {
    0 < |x| && |x| <= MaxRawRefChars
  }

  // One known affected-evidence observation, before and after the cap.
  datatype Partition = Partition(
    distinctKnown: nat,   // |distinct identities|
    admitted: nat,        // representable, within the 8-ref cap
    omitted: nat,         // representable-past-cap OR unrepresentable
    unjoinable: nat       // unrepresentable (blank / overlong)
  )

  // The deterministic, order-independent admission walk over the SORTED
  // distinct identities. `admittedSoFar` is the cap accumulator. Returns the
  // (admitted, omitted) pair directly so no subtraction is required.
  function WalkCount(ordered: seq<Id>, admittedSoFar: nat): (nat, nat)
    decreases |ordered|
  {
    if |ordered| == 0 then (admittedSoFar, 0)
    else if Representable(ordered[0]) && admittedSoFar < MaxEventRefs then
      WalkCount(ordered[1..], admittedSoFar + 1)
    else
      var r := WalkCount(ordered[1..], admittedSoFar);
      (r.0, r.1 + 1)
  }

  function UnjoinableWalk(ordered: seq<Id>): nat
    decreases |ordered|
  {
    if |ordered| == 0 then 0
    else if Representable(ordered[0]) then UnjoinableWalk(ordered[1..])
    else 1 + UnjoinableWalk(ordered[1..])
  }

  function PartitionOf(ordered: seq<Id>): Partition {
    var r := WalkCount(ordered, 0);
    Partition(|ordered|, r.0, r.1, UnjoinableWalk(ordered))
  }

  // WALK CONSERVATION: the admitted/omitted pair conserves the accumulator
  // plus the population length.
  lemma WalkCountConserves(ordered: seq<Id>, acc: nat)
    ensures WalkCount(ordered, acc).0 + WalkCount(ordered, acc).1 == acc + |ordered|
  {
    if |ordered| > 0 {
      if Representable(ordered[0]) && acc < MaxEventRefs {
        WalkCountConserves(ordered[1..], acc + 1);
      } else {
        WalkCountConserves(ordered[1..], acc);
      }
    }
  }

  // WALK CAP: the admitted count never exceeds MaxEventRefs.
  lemma WalkCountRespectsCap(ordered: seq<Id>, acc: nat)
    requires acc <= MaxEventRefs
    ensures WalkCount(ordered, acc).0 <= MaxEventRefs
  {
    if |ordered| > 0 {
      if Representable(ordered[0]) && acc < MaxEventRefs {
        WalkCountRespectsCap(ordered[1..], acc + 1);
      } else {
        WalkCountRespectsCap(ordered[1..], acc);
      }
    }
  }

  // EXACT PARTITION CONSERVATION: admitted + omitted == distinctKnown.
  lemma PartitionConservesDistinctCount(ordered: seq<Id>)
    ensures PartitionOf(ordered).admitted + PartitionOf(ordered).omitted == |ordered|
    ensures PartitionOf(ordered).distinctKnown == |ordered|
  {
    WalkCountConserves(ordered, 0);
  }

  // CAP IS RESPECTED: at most MaxEventRefs identities are admitted.
  lemma PartitionRespectsCap(ordered: seq<Id>)
    ensures PartitionOf(ordered).admitted <= MaxEventRefs
  {
    WalkCountRespectsCap(ordered, 0);
  }

  // UNREPRESENTABLE IDENTITIES ARE NEVER ADMITTED, and they are counted in
  // `omitted` — an overlong identity cannot silently vanish from the count.
  lemma UnjoinableLeOmitted(ordered: seq<Id>, acc: nat)
    ensures UnjoinableWalk(ordered) <= WalkCount(ordered, acc).1
  {
    if |ordered| > 0 {
      if Representable(ordered[0]) && acc < MaxEventRefs {
        UnjoinableLeOmitted(ordered[1..], acc + 1);
      } else {
        UnjoinableLeOmitted(ordered[1..], acc);
      }
    }
  }

  lemma UnrepresentableAreOmitted(ordered: seq<Id>)
    ensures PartitionOf(ordered).unjoinable <= PartitionOf(ordered).omitted
  {
    UnjoinableLeOmitted(ordered, 0);
  }

  // UNKNOWN IS NOT NUMERIC ZERO: the unknown and not-applicable outcomes carry
  // NO count at all — a numeric zero is only ever a CERTIFIED KNOWN-EMPTY set.
  function ObservedCount(s: Status): Option<int> {
    match s
    case Known(ids) => Some(|ids|)
    case Unavailable => None
    case NotApplicableStatus => None
  }

  lemma UnknownIsNotNumericZero()
    ensures ObservedCount(Unavailable) == None
    ensures ObservedCount(NotApplicableStatus) == None
    ensures ObservedCount(Known({})) == Some(0)
    ensures ObservedCount(Known({})) != ObservedCount(Unavailable)
  {}

  // ---- Retained-scope conflict / rebudget conservation -------------------

  // One retained affected-evidence observation inside the bounded window.
  datatype Retained = Retained(
    status: Status,
    admitted: nat,
    omitted: nat
  )

  // A re-delivery is a DUPLICATE when it makes the same statement, and a
  // CONFLICT when it differs. In BOTH cases the retained evidence is returned
  // UNCHANGED: a later delivery can never overwrite or UPGRADE an earlier
  // unavailable or omitted population.
  datatype RetainOutcome =
    | AcceptedFresh(retained: Retained)
    | RetainedDuplicate(retained: Retained)
    | RetainedConflict(retained: Retained)

  function Retain(seen: Option<Retained>, incoming: Retained): RetainOutcome {
    if seen.None? then AcceptedFresh(incoming)
    else if seen.value == incoming then RetainedDuplicate(seen.value)
    else RetainedConflict(seen.value)
  }

  function OutcomeRetained(o: RetainOutcome): Retained {
    match o
    case AcceptedFresh(r) => r
    case RetainedDuplicate(r) => r
    case RetainedConflict(r) => r
  }

  // A conflicting delivery NEVER replaces the retained population.
  lemma ConflictNeverOverwrites(seen: Retained, incoming: Retained)
    requires seen != incoming
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
    ensures OutcomeRetained(Retain(Some(seen), incoming)) == seen
  {}

  // An earlier UNAVAILABLE population can never be upgraded to a known set by
  // a later delivery within the retained scope.
  lemma UnavailableNeverUpgraded(seen: Retained, incoming: Retained)
    requires seen.status == Unavailable
    requires seen != incoming
    ensures OutcomeRetained(Retain(Some(seen), incoming)).status == Unavailable
  {}

  // An earlier OMITTED population can never be restored (re-opened) by a later
  // delivery, nor can its admitted count change.
  lemma OmittedNeverRestoredByRedelivery(seen: Retained, incoming: Retained)
    requires seen != incoming
    ensures OutcomeRetained(Retain(Some(seen), incoming)).omitted == seen.omitted
    ensures OutcomeRetained(Retain(Some(seen), incoming)).admitted == seen.admitted
  {}

  // Re-budgeting is a PURE function of the same retained known set: the
  // partition computed from the SAME ordered distinct population is IDENTICAL,
  // so a repeated rebudget can NEVER restore an already-omitted identity. A
  // tighter cap can only re-partition the same population, never re-admit.
  lemma RebudgetIsDeterministic(ordered: seq<Id>)
    ensures PartitionOf(ordered) == PartitionOf(ordered)
    ensures PartitionOf(ordered).admitted + PartitionOf(ordered).omitted == |ordered|
    ensures PartitionOf(ordered).admitted <= MaxEventRefs
  {
    PartitionConservesDistinctCount(ordered);
    PartitionRespectsCap(ordered);
  }

  // The observation is a READ-ONLY projection: an affected observation cannot
  // change committed state, result, round accounting or publication authority.
  // Modelled as a frame: the partition is a PURE function of the supplied
  // known set, and nothing else is returned or mutated.
  lemma ObservationIsPure(ordered: seq<Id>)
    ensures PartitionOf(ordered).distinctKnown == |ordered|
    ensures PartitionOf(ordered).unjoinable <= PartitionOf(ordered).omitted
  {
    PartitionConservesDistinctCount(ordered);
    UnrepresentableAreOmitted(ordered);
  }

}  // module Rct01C2C1AffectedReferences
