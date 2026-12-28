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
//
// ACT-CLINEMM-RCT-01-C2-C1-C3 — BOUNDED MODEL CORRECTION (D1/D2/D3).
//   D1  the COMPOSED decision accepts a RAW duplicate-bearing population and
//       normalizes it (dedupe -> deterministic ordered distinct population ->
//       partition). The exact JS UTF-16 code-unit adapter is modelled.
//   D2  the RETAINED observation is a BOUNDED SUMMARY (status token + ordered
//       admitted keys + omitted count). Omitted identities are NOT retained,
//       hence not equality evidence.
//   D3  the re-budget non-restoration relation is a REAL two-step relation over
//       the PREVIOUS emitted evidence (specialising the verified R05-A
//       selection relation) — never the reflexive equation of one partition.
// F-X1/F-X2 theorems are preserved unchanged; an endpoint PROVENANCE relation
// makes a wrong predecessor and a restore-normalized `after` falsifiable.

include "tdp02c1.evolution-timeline-contract.dfy"

module Rct01C2C1AffectedReferences {

  // ACT-CLINEMM-RCT-01-C2-C1-C3 / D3 — the verified R05-A selection relation is
  // SPECIALISED here instead of duplicating the priority walk.
  import R05A = Tdp02C1EvolutionTimelineContract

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

  // ---- D2 — BOUNDED RETAINED-OBSERVATION SUMMARY -------------------------
  //
  // The PRE-RETENTION evidence is the exact `Status` (a `Known(ids)` carries
  // the FULL identity set). The RETAINED observation is NOT that equality:
  // the recorder retains only a BOUNDED SUMMARY — the authoritative endpoint/
  // family/class of the committed transition, the affected STATUS TOKEN, the
  // ORDERED ADMITTED keys and the OMITTED COUNT. Omitted identities are NOT
  // retained, hence they are NOT equality evidence. Scope: the retained
  // window only.
  //
  // ACT-CLINEMM-RCT-01-C2-C1-C3 / D2 — the previous model compared the FULL
  // `Known(set)` and therefore reported a CONFLICT for two deliveries whose
  // only difference lay beyond the cap (an unretained omitted identity). The
  // actual recorder stores only the admitted keys and the omitted COUNT.

  datatype StatusToken = TokenKnown | TokenUnavailable | TokenNotApplicable

  function TokenOf(s: Status): StatusToken {
    match s
    case Known(ids) => TokenKnown
    case Unavailable => TokenUnavailable
    case NotApplicableStatus => TokenNotApplicable
  }

  datatype RetainedSummary = RetainedSummary(
    before: int,
    after: int,
    eventClass: string,
    family: string,
    statusToken: StatusToken,
    admittedKeys: seq<Id>,   // ORDERED admitted keys (bounded by MaxEventRefs)
    omitted: nat             // COUNT only — omitted identities are NOT retained
  )

  // The bounded summary of a certified KNOWN raw supplied population.
  function SummaryOfPopulation(
    before: int, after: int, eventClass: string, family: string, raw: seq<Id>
  ): RetainedSummary {
    var r := AdmitIds(Normalize(raw), MaxEventRefs);
    RetainedSummary(before, after, eventClass, family, TokenKnown, r.0, |r.1|)
  }

  function SummaryUnavailable(
    before: int, after: int, eventClass: string, family: string
  ): RetainedSummary {
    RetainedSummary(before, after, eventClass, family, TokenUnavailable, [], 0)
  }

  function SummaryNotApplicable(
    before: int, after: int, eventClass: string, family: string
  ): RetainedSummary {
    RetainedSummary(before, after, eventClass, family, TokenNotApplicable, [], 0)
  }

  // A re-delivery is a DUPLICATE when the bounded summary is equal, and a
  // CONFLICT when it differs. In BOTH cases the retained summary is returned
  // UNCHANGED: a later delivery can never overwrite or UPGRADE an earlier
  // unavailable or omitted population.
  datatype RetainOutcome =
    | AcceptedFresh(retained: RetainedSummary)
    | RetainedDuplicate(retained: RetainedSummary)
    | RetainedConflict(retained: RetainedSummary)

  // The ACTUAL recordCommitted comparator: authoritative endpoint/family/
  // class, then affected status token, ordered admitted keys and omitted
  // count. EQUAL -> duplicate; ANY difference -> conflict.
  function Retain(seen: Option<RetainedSummary>, incoming: RetainedSummary): RetainOutcome {
    if seen.None? then AcceptedFresh(incoming)
    else if seen.value == incoming then RetainedDuplicate(seen.value)
    else RetainedConflict(seen.value)
  }

  function OutcomeRetained(o: RetainOutcome): RetainedSummary {
    match o
    case AcceptedFresh(r) => r
    case RetainedDuplicate(r) => r
    case RetainedConflict(r) => r
  }

  // A differing delivery NEVER replaces the retained summary.
  lemma ConflictNeverOverwrites(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen != incoming
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
    ensures OutcomeRetained(Retain(Some(seen), incoming)) == seen
  {}

  // An earlier UNAVAILABLE observation can never be upgraded to a known one.
  lemma UnavailableNeverUpgraded(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen.statusToken == TokenUnavailable
    requires seen != incoming
    ensures OutcomeRetained(Retain(Some(seen), incoming)).statusToken == TokenUnavailable
  {}

  // An earlier OMITTED count/admitted key set can never be restored (re-opened)
  // by a later delivery.
  lemma OmittedNeverRestoredByRedelivery(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen != incoming
    ensures OutcomeRetained(Retain(Some(seen), incoming)).omitted == seen.omitted
    ensures OutcomeRetained(Retain(Some(seen), incoming)).admittedKeys == seen.admittedKeys
  {}

  // SEPARATING POSITIVES — a changed admitted key, changed omitted count,
  // changed status token or changed endpoint/family/class is a CONFLICT.
  lemma ChangedAdmittedKeyConflicts(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen.admittedKeys != incoming.admittedKeys
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
  {}

  lemma ChangedOmittedCountConflicts(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen.omitted != incoming.omitted
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
  {}

  lemma ChangedStatusTokenConflicts(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen.statusToken != incoming.statusToken
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
  {}

  lemma ChangedEndpointFamilyClassConflicts(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen.before != incoming.before || seen.after != incoming.after ||
             seen.eventClass != incoming.eventClass || seen.family != incoming.family
    ensures Retain(Some(seen), incoming) == RetainedConflict(seen)
  {}

  lemma EqualBoundedSummaryIsDuplicate(seen: RetainedSummary, incoming: RetainedSummary)
    requires seen == incoming
    ensures Retain(Some(seen), incoming) == RetainedDuplicate(seen)
  {}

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

  // =====================================================================
  // D1 — COMPOSED NORMALIZATION: raw supplied population -> partition
  // =====================================================================
  //
  // The EXACT JS UTF-16 code-unit adapter. `Id` is a Dafny `string` whose
  // `|s|` counts CHARACTERS (Unicode code points); the production admission
  // test and the default JS `Array.prototype.sort()` operate on UTF-16 CODE
  // UNITS. This adapter maps a Dafny string to its exact UTF-16 code-unit
  // sequence so BOTH the length model and the ordering model are exact.
  // No claim is made about arbitrary cross-language string equality; the
  // executable correspondence exercises astral and Unicode-separator ids.

  function Utf16Units(s: Id): seq<nat>
    decreases |s|
  {
    if |s| == 0 then []
    else
      var cp := s[0] as nat;
      if cp < 0x10000 then [cp] + Utf16Units(s[1..])
      else [0xD800 + (cp - 0x10000) / 0x400, 0xDC00 + (cp - 0x10000) % 0x400] + Utf16Units(s[1..])
  }

  function CodeUnitLen(s: Id): nat { |Utf16Units(s)| }

  // BOUNDARY representability fact: the PRODUCTION admission test (JS length).
  predicate RepresentableCU(x: Id) {
    0 < CodeUnitLen(x) && CodeUnitLen(x) <= MaxRawRefChars
  }

  // ---- exact canonical ordering: lexicographic on UTF-16 code units ----

  function LexLess(a: seq<nat>, b: seq<nat>): bool
    decreases |a| + |b|
  {
    if |a| == 0 then |b| > 0
    else if |b| == 0 then false
    else if a[0] != b[0] then a[0] < b[0]
    else LexLess(a[1..], b[1..])
  }

  function Before(a: Id, b: Id): bool { LexLess(Utf16Units(a), Utf16Units(b)) }

  lemma LexLessIrreflexive(a: seq<nat>)
    ensures !LexLess(a, a)
  {
    if |a| > 0 { LexLessIrreflexive(a[1..]); }
  }

  lemma LexLessAsymmetric(a: seq<nat>, b: seq<nat>)
    requires LexLess(a, b)
    ensures !LexLess(b, a)
  {
    if |a| > 0 && |b| > 0 && a[0] == b[0] { LexLessAsymmetric(a[1..], b[1..]); }
  }

  lemma LexLessTransitive(a: seq<nat>, b: seq<nat>, c: seq<nat>)
    requires LexLess(a, b) && LexLess(b, c)
    ensures LexLess(a, c)
  {
    if |a| > 0 && |b| > 0 && |c| > 0 {
      if a[0] == b[0] && b[0] == c[0] {
        LexLessTransitive(a[1..], b[1..], c[1..]);
      } else if a[0] == b[0] {
        assert a[0] < c[0];
      } else if b[0] == c[0] {
        assert a[0] < b[0];
        assert a[0] < c[0];
      } else {
        assert a[0] < b[0] && b[0] < c[0];
      }
    }
  }

  lemma LexLessTotal(a: seq<nat>, b: seq<nat>)
    requires a != b
    ensures LexLess(a, b) || LexLess(b, a)
  {
    if |a| > 0 && |b| > 0 && a[0] == b[0] { LexLessTotal(a[1..], b[1..]); }
  }

  // An EXPLICIT canonical-ordering premise over a finite identity population.
  // The executable correspondence independently checks it (Node `<`).
  predicate OrderedOn(S: set<Id>) {
    (forall x, y :: x in S && y in S && x != y ==> Before(x, y) || Before(y, x)) &&
    (forall x, y, z :: x in S && y in S && z in S && Before(x, y) && Before(y, z) ==> Before(x, z)) &&
    (forall x, y :: x in S && y in S && Before(x, y) ==> !Before(y, x))
  }

  // ---- the raw supplied population -> DISTINCT SET -----------------------

  function DistinctSet(raw: seq<Id>): set<Id> { set x | x in raw :: x }

  predicate NoDup(xs: seq<Id>) {
    forall i, j :: 0 <= i < j < |xs| ==> xs[i] != xs[j]
  }

  predicate Asc(xs: seq<Id>) {
    forall i, j :: 0 <= i < j < |xs| ==> Before(xs[i], xs[j])
  }

  // Executable dedupe (last occurrence wins; order of first appearance kept).
  function Dedupe(raw: seq<Id>): seq<Id>
    decreases |raw|
  {
    if |raw| == 0 then []
    else if raw[0] in raw[1..] then Dedupe(raw[1..])
    else [raw[0]] + Dedupe(raw[1..])
  }

  lemma DedupeMembership(raw: seq<Id>, x: Id)
    ensures x in Dedupe(raw) <==> x in raw
    decreases |raw|
  {
    if |raw| > 0 { DedupeMembership(raw[1..], x); }
  }

  lemma DedupeNoDuplicates(raw: seq<Id>)
    ensures NoDup(Dedupe(raw))
    decreases |raw|
  {
    if |raw| > 0 {
      DedupeNoDuplicates(raw[1..]);
      if raw[0] in raw[1..] {
      } else {
        DedupeMembership(raw[1..], raw[0]);
      }
    }
  }

  lemma DistinctSetMembership(raw: seq<Id>, y: Id)
    ensures y in DistinctSet(raw) <==> y in raw
  {}

  lemma DistinctSetStep(x: Id, rest: seq<Id>)
    ensures DistinctSet([x] + rest) == (if x in rest then DistinctSet(rest) else DistinctSet(rest) + {x})
  {
    var A := DistinctSet([x] + rest);
    var B := if x in rest then DistinctSet(rest) else DistinctSet(rest) + {x};
    forall y: Id
      ensures y in A <==> y in B
    {
      DistinctSetMembership([x] + rest, y);
      DistinctSetMembership(rest, y);
    }
  }

  lemma DedupeLength(raw: seq<Id>)
    ensures |Dedupe(raw)| == |DistinctSet(raw)|
    decreases |raw|
  {
    if |raw| > 0 {
      DedupeLength(raw[1..]);
      var x := raw[0];
      assert raw == [x] + raw[1..];
      DistinctSetStep(x, raw[1..]);
      if x in raw[1..] {
        assert DistinctSet(raw) == DistinctSet(raw[1..]);
      } else {
        assert DistinctSet(raw) == DistinctSet(raw[1..]) + {x};
      }
    }
  }

  // ---- deterministic ordered distinct population ------------------------

  function ElemSet(xs: seq<Id>): set<Id> { set y | y in xs :: y }

  function Ins(x: Id, ys: seq<Id>): seq<Id>
    decreases |ys|
  {
    if |ys| == 0 then [x]
    else if Before(x, ys[0]) then [x] + ys
    else [ys[0]] + Ins(x, ys[1..])
  }

  function SortAsc(xs: seq<Id>): seq<Id>
    decreases |xs|
  {
    if |xs| == 0 then []
    else Ins(xs[0], SortAsc(xs[1..]))
  }

  // THE COMPOSED NORMALIZATION: raw supplied population -> deterministic
  // ordered distinct population (dedupe, then explicit canonical order).
  function Normalize(raw: seq<Id>): seq<Id> { SortAsc(Dedupe(raw)) }

  lemma InsMembership(x: Id, ys: seq<Id>, y: Id)
    ensures y in Ins(x, ys) <==> (y == x || y in ys)
    decreases |ys|
  {
    if |ys| > 0 && !Before(x, ys[0]) { InsMembership(x, ys[1..], y); }
  }

  lemma SortAscMembership(xs: seq<Id>, y: Id)
    ensures y in SortAsc(xs) <==> y in xs
    decreases |xs|
  {
    if |xs| > 0 {
      SortAscMembership(xs[1..], y);
      InsMembership(xs[0], SortAsc(xs[1..]), y);
    }
  }

  lemma InsLength(x: Id, ys: seq<Id>)
    ensures |Ins(x, ys)| == |ys| + 1
    decreases |ys|
  {
    if |ys| > 0 && !Before(x, ys[0]) { InsLength(x, ys[1..]); }
  }

  lemma SortAscLength(xs: seq<Id>)
    ensures |SortAsc(xs)| == |xs|
    decreases |xs|
  {
    if |xs| > 0 {
      SortAscLength(xs[1..]);
      InsLength(xs[0], SortAsc(xs[1..]));
    }
  }

  lemma InsNoDup(x: Id, ys: seq<Id>)
    requires NoDup(ys)
    requires !(x in ys)
    ensures NoDup(Ins(x, ys))
    decreases |ys|
  {
    if |ys| > 0 {
      if Before(x, ys[0]) {
      } else {
        InsNoDup(x, ys[1..]);
        InsMembership(x, ys[1..], ys[0]);
      }
    }
  }

  lemma SortAscNoDup(xs: seq<Id>)
    requires NoDup(xs)
    ensures NoDup(SortAsc(xs))
    decreases |xs|
  {
    if |xs| > 0 {
      SortAscNoDup(xs[1..]);
      SortAscMembership(xs[1..], xs[0]);
      InsNoDup(xs[0], SortAsc(xs[1..]));
    }
  }

  // ---- membership / length / no-duplicates of the composed normalization

  lemma NormalizeMembership(raw: seq<Id>, x: Id)
    ensures x in Normalize(raw) <==> x in raw
  {
    SortAscMembership(Dedupe(raw), x);
    DedupeMembership(raw, x);
  }

  lemma NormalizeNoDup(raw: seq<Id>)
    ensures NoDup(Normalize(raw))
  {
    DedupeNoDuplicates(raw);
    SortAscNoDup(Dedupe(raw));
  }

  lemma NormalizeMembershipEq(raw: seq<Id>)
    ensures ElemSet(Normalize(raw)) == DistinctSet(raw)
  {
    forall x: Id
      ensures x in ElemSet(Normalize(raw)) <==> x in DistinctSet(raw)
    {
      ElemSetMembership(Normalize(raw), x);
      NormalizeMembership(raw, x);
      DistinctSetMembership(raw, x);
    }
  }

  lemma NormalizeLength(raw: seq<Id>)
    ensures |Normalize(raw)| == |DistinctSet(raw)|
  {
    SortAscLength(Dedupe(raw));
    DedupeLength(raw);
  }

  // ---- the EXACT admitted / omitted identity partition -------------------

  function AdmitIds(ordered: seq<Id>, cap: nat): (seq<Id>, seq<Id>)
    decreases |ordered|
  {
    if |ordered| == 0 then ([], [])
    else if RepresentableCU(ordered[0]) && cap > 0 then
      var r := AdmitIds(ordered[1..], cap - 1);
      ([ordered[0]] + r.0, r.1)
    else
      var r := AdmitIds(ordered[1..], cap);
      (r.0, [ordered[0]] + r.1)
  }

  lemma AdmitIdsConserves(ordered: seq<Id>, cap: nat)
    ensures |AdmitIds(ordered, cap).0| + |AdmitIds(ordered, cap).1| == |ordered|
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        AdmitIdsConserves(ordered[1..], cap - 1);
      } else {
        AdmitIdsConserves(ordered[1..], cap);
      }
    }
  }

  lemma AdmitIdsCap(ordered: seq<Id>, cap: nat)
    ensures |AdmitIds(ordered, cap).0| <= cap
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        AdmitIdsCap(ordered[1..], cap - 1);
      } else {
        AdmitIdsCap(ordered[1..], cap);
      }
    }
  }

  lemma AdmitIdsMembership(ordered: seq<Id>, cap: nat, x: Id)
    ensures (x in AdmitIds(ordered, cap).0 || x in AdmitIds(ordered, cap).1) <==> x in ordered
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        AdmitIdsMembership(ordered[1..], cap - 1, x);
      } else {
        AdmitIdsMembership(ordered[1..], cap, x);
      }
    }
  }

  lemma AdmitIdsDisjoint(ordered: seq<Id>, cap: nat, x: Id)
    requires NoDup(ordered)
    requires x in AdmitIds(ordered, cap).0
    ensures x !in AdmitIds(ordered, cap).1
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        if x == ordered[0] {
          assert x !in ordered[1..];
          AdmitIdsMembership(ordered[1..], cap - 1, x);
        } else {
          assert x in AdmitIds(ordered[1..], cap - 1).0;
          AdmitIdsDisjoint(ordered[1..], cap - 1, x);
        }
      } else {
        assert x in AdmitIds(ordered[1..], cap).0;
        AdmitIdsMembership(ordered[1..], cap, x);
        assert x in ordered[1..];
        assert x != ordered[0];
        AdmitIdsDisjoint(ordered[1..], cap, x);
      }
    }
  }

  lemma AdmitIdsRepresentable(ordered: seq<Id>, cap: nat, x: Id)
    requires x in AdmitIds(ordered, cap).0
    ensures RepresentableCU(x)
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        if x == ordered[0] {
        } else {
          AdmitIdsRepresentable(ordered[1..], cap - 1, x);
        }
      } else {
        AdmitIdsRepresentable(ordered[1..], cap, x);
      }
    }
  }

  lemma ElemSetMembership(xs: seq<Id>, y: Id)
    ensures y in ElemSet(xs) <==> y in xs
  {}

  // Count of NON-REPRESENTABLE identities in an ordered population.
  function UnjoinableCount(xs: seq<Id>): nat
    decreases |xs|
  {
    if |xs| == 0 then 0
    else if RepresentableCU(xs[0]) then UnjoinableCount(xs[1..])
    else 1 + UnjoinableCount(xs[1..])
  }

  lemma UnjoinableCountLeOmitted(ordered: seq<Id>, cap: nat)
    ensures UnjoinableCount(ordered) <= |AdmitIds(ordered, cap).1|
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        UnjoinableCountLeOmitted(ordered[1..], cap - 1);
      } else if RepresentableCU(ordered[0]) {
        UnjoinableCountLeOmitted(ordered[1..], cap);
      } else {
        UnjoinableCountLeOmitted(ordered[1..], cap);
      }
    }
  }

  // The number of REPRESENTABLE identities in an ordered population.
  function RepCountC(xs: seq<Id>): nat
    decreases |xs|
  {
    if |xs| == 0 then 0
    else if RepresentableCU(xs[0]) then 1 + RepCountC(xs[1..])
    else RepCountC(xs[1..])
  }

  lemma AdmitIdsCount(ordered: seq<Id>, cap: nat)
    ensures |AdmitIds(ordered, cap).0| == (if RepCountC(ordered) <= cap then RepCountC(ordered) else cap)
    decreases |ordered|
  {
    if |ordered| > 0 {
      if RepresentableCU(ordered[0]) && cap > 0 {
        AdmitIdsCount(ordered[1..], cap - 1);
      } else if RepresentableCU(ordered[0]) {
      } else {
        AdmitIdsCount(ordered[1..], cap);
      }
    }
  }

  // THE COMPOSED TOP-LEVEL DECISION: raw supplied sequence -> partition.
  function ComposedPartition(raw: seq<Id>): Partition {
    var ordd := Normalize(raw);
    var r := AdmitIds(ordd, MaxEventRefs);
    Partition(|DistinctSet(raw)|, |r.0|, |r.1|, |set y | y in raw && !RepresentableCU(y) :: y|)
  }

  lemma ComposedConserves(raw: seq<Id>)
    ensures ComposedPartition(raw).admitted + ComposedPartition(raw).omitted == |DistinctSet(raw)|
    ensures ComposedPartition(raw).distinctKnown == |DistinctSet(raw)|
    ensures ComposedPartition(raw).admitted <= MaxEventRefs
  {
    var ordd := Normalize(raw);
    AdmitIdsConserves(ordd, MaxEventRefs);
    NormalizeLength(raw);
    AdmitIdsCap(ordd, MaxEventRefs);
  }

  lemma UnjoinableCountEqSet(ordered: seq<Id>)
    requires NoDup(ordered)
    ensures UnjoinableCount(ordered) == |set y | y in ordered && !RepresentableCU(y) :: y|
    decreases |ordered|
  {
    if |ordered| > 0 {
      var x := ordered[0];
      var rest := ordered[1..];
      UnjoinableCountEqSet(rest);
      if !RepresentableCU(x) {
        assert x !in rest;
        assert (set y | y in ordered && !RepresentableCU(y) :: y)
             == {x} + (set y | y in rest && !RepresentableCU(y) :: y);
      } else {
        assert (set y | y in ordered && !RepresentableCU(y) :: y)
             == (set y | y in rest && !RepresentableCU(y) :: y);
      }
    }
  }

  lemma UnjoinableSetEq(raw: seq<Id>, ordd: seq<Id>)
    requires ElemSet(ordd) == DistinctSet(raw)
    ensures (set y | y in ordd && !RepresentableCU(y) :: y)
          == (set y | y in raw && !RepresentableCU(y) :: y)
  {
    forall y: Id
      ensures (y in ordd && !RepresentableCU(y)) <==> (y in raw && !RepresentableCU(y))
    {
      ElemSetMembership(ordd, y);
    }
  }

  lemma ComposedUnjoinableLeOmitted(raw: seq<Id>)
    ensures ComposedPartition(raw).unjoinable <= ComposedPartition(raw).omitted
  {
    var ordd := Normalize(raw);
    NormalizeNoDup(raw);
    NormalizeMembershipEq(raw);   // ElemSet(Normalize(raw)) == DistinctSet(raw)
    UnjoinableSetEq(raw, ordd);
    UnjoinableCountEqSet(ordd);
    UnjoinableCountLeOmitted(ordd, MaxEventRefs);
  }

  // Any NON-REPRESENTABLE identity present in the ordered population is
  // OMITTED (never admitted): it can never consume a cap slot.
  lemma ComposedUnjoinableLeOmittedTail(ordered: seq<Id>, cap: nat, u: Id)
    requires u in ordered
    requires !RepresentableCU(u)
    ensures u in AdmitIds(ordered, cap).1
    decreases |ordered|
  {
    if |ordered| > 0 {
      if u == ordered[0] {
        assert !RepresentableCU(ordered[0]);
      } else {
        assert u in ordered[1..];
        if RepresentableCU(ordered[0]) && cap > 0 {
          ComposedUnjoinableLeOmittedTail(ordered[1..], cap - 1, u);
        } else {
          ComposedUnjoinableLeOmittedTail(ordered[1..], cap, u);
        }
      }
    }
  }

  // =====================================================================
  // D3 — REAL TWO-STEP REBUDGET NON-RESTORATION
  // =====================================================================
  //
  // The PREVIOUS EMISSION is a sequence of emitted event ORDINALS; the NEXT
  // emission is a selection over THAT previous emission — NEVER over the
  // original candidate population. `admissible` is the EXTERNAL BYTE-
  // ADMISSIBILITY premise (the serialized UTF-8 envelope fit), supplied by
  // the real serialized boundary and NEVER derived here.
  //
  // The priority walk is the ALREADY-VERIFIED R05-A relation, SPECIALISED
  // here (never duplicated, never altered).

  function RebudgetNext(
    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>
  ): seq<nat> {
    R05A.RebudgetSelection(admissible, priority, prevEmitted)
  }

  function OrdSet(xs: seq<nat>): set<nat> { set x | x in xs :: x }

  lemma SetCardLe(A: set<nat>, B: set<nat>)
    requires A <= B
    ensures |A| <= |B|
  {
    var C := B - A;
    assert A !! C;
    assert A + C == B;
  }

  lemma SetCardSplit(A: set<nat>, U: set<nat>)
    requires A <= U
    ensures |A| + |U - A| == |U|
  {
    var C := U - A;
    assert A !! C;
    assert A + C == U;
  }

  // NEXT EMITTED SET is a subset of the PREVIOUSLY EMITTED set (never the
  // original candidate population).
  lemma RebudgetNextSubsetOfPrev(
    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>
  )
    ensures forall x :: x in RebudgetNext(admissible, priority, prevEmitted) ==> x in prevEmitted
  {
    R05A.RebudgetNeverRestores(admissible, priority, prevEmitted,
      RebudgetNext(admissible, priority, prevEmitted));
  }

  // A previously OMITTED ordinal can NEVER be restored by a rebudget.
  lemma PriorOmissionNotRestored(
    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>, x: nat
  )
    requires !(x in prevEmitted)
    ensures !(x in RebudgetNext(admissible, priority, prevEmitted))
  {
    RebudgetNextSubsetOfPrev(admissible, priority, prevEmitted);
  }

  // CUMULATIVE OMITTED NON-DECREASING and COUNT CONSERVATION, over the whole
  // retained ORDINAL UNIVERSE.
  lemma RebudgetCountConservation(
    admissible: seq<nat> -> bool, priority: seq<nat>, prevEmitted: seq<nat>, universe: seq<nat>
  )
    requires forall x :: x in prevEmitted ==> x in universe
    ensures OrdSet(RebudgetNext(admissible, priority, prevEmitted)) <= OrdSet(universe)
    ensures |OrdSet(RebudgetNext(admissible, priority, prevEmitted))|
          + |OrdSet(universe) - OrdSet(RebudgetNext(admissible, priority, prevEmitted))|
          == |OrdSet(universe)|
    ensures |OrdSet(prevEmitted)| + |OrdSet(universe) - OrdSet(prevEmitted)| == |OrdSet(universe)|
    ensures |OrdSet(RebudgetNext(admissible, priority, prevEmitted))| <= |OrdSet(prevEmitted)|
    ensures |OrdSet(universe) - OrdSet(prevEmitted)|
          <= |OrdSet(universe) - OrdSet(RebudgetNext(admissible, priority, prevEmitted))|
  {
    RebudgetNextSubsetOfPrev(admissible, priority, prevEmitted);
    var next := RebudgetNext(admissible, priority, prevEmitted);
    var N := OrdSet(next);
    var P := OrdSet(prevEmitted);
    var U := OrdSet(universe);
    assert N <= P;
    assert P <= U;
    assert N <= U;
    SetCardSplit(N, U);
    SetCardSplit(P, U);
    SetCardLe(N, P);
    assert U - P <= U - N;
    SetCardLe(U - P, U - N);
  }

  // A TWO-STEP rebudget — including a RELAXED-AGAIN admissibility — can never
  // restore a removed observation.
  lemma RebudgetTwoStepNonRestoring(
    admissible1: seq<nat> -> bool, admissible2: seq<nat> -> bool,
    priority: seq<nat>, prevEmitted: seq<nat>
  )
    ensures forall x ::
      x in RebudgetNext(admissible2, priority, RebudgetNext(admissible1, priority, prevEmitted))
      ==> x in prevEmitted
  {
    RebudgetNextSubsetOfPrev(admissible1, priority, prevEmitted);
    RebudgetNextSubsetOfPrev(admissible2, priority,
      RebudgetNext(admissible1, priority, prevEmitted));
  }

  // MUTANT (D3/M-X6): reselect from the ORIGINAL candidate population instead
  // of the previous emission. It MUST be rejected: it restores an omitted
  // ordinal.
  function MutantRebudgetFromOriginal(
    admissible: seq<nat> -> bool, priority: seq<nat>
  ): seq<nat> {
    R05A.WalkByAdmissible(admissible, priority, [])
  }

  function AdmitAll(c: seq<nat>): bool { true }

  lemma MutantFromOriginalRestoresOmitted()
    ensures 2 in MutantRebudgetFromOriginal(AdmitAll, [1, 2])
    ensures !(2 in [1])
    ensures !(2 in RebudgetNext(AdmitAll, [1, 2], [1]))
  {
    assert MutantRebudgetFromOriginal(AdmitAll, [1, 2]) == [1, 2];
    assert RebudgetNext(AdmitAll, [1, 2], [1]) == [1];
  }

  // =====================================================================
  // F-X1/F-X2 EXECUTABLE PREMISE — ENDPOINT PROVENANCE / SELECTION
  // =====================================================================
  //
  // The coordinator / kernel / store AUTHORITY (P1/P2/P3) supplies four
  // INDEPENDENT durable facts. The AUTHORITATIVE pair passed to `Decide` is a
  // pure SELECTION of those facts. This does NOT prove external I/O or assume
  // the selected result: it makes a WRONG PREDECESSOR and a RESTORE-
  // NORMALISED `after` meaningfully falsifiable.
  //
  //   candidateEndpoint      the exact candidate the publication attempted
  //   priorDurable           the exact PRIOR durable committed endpoint
  //   adoptedDurable         the exact DURABLE adopted endpoint (after)
  //   restoreNormalizedView  the restore-normalised load-time execution view
  //                          (NOT authoritative — may differ in active owner,
  //                          suspension or transition identity)

  datatype ProvenanceFacts = ProvenanceFacts(
    candidateEndpoint: Endpoint,
    priorDurable: Option<Endpoint>,
    adoptedDurable: Endpoint,
    restoreNormalizedView: Endpoint
  )

  function SelectedBefore(kind: AuthorityKind, f: ProvenanceFacts): Option<Endpoint> {
    if kind == NotApplicableKind then None else f.priorDurable
  }

  function SelectedAfter(kind: AuthorityKind, f: ProvenanceFacts): Endpoint {
    if kind == Reconciled then f.adoptedDurable else f.candidateEndpoint
  }

  predicate AuthoritativeEndpoints(
    kind: AuthorityKind, f: ProvenanceFacts, before: Option<Endpoint>, after: Endpoint
  ) {
    kind == NotApplicableKind ||
    (kind == Acknowledged && before == f.priorDurable && after == f.candidateEndpoint) ||
    (kind == Reconciled && before == f.priorDurable && after == f.adoptedDurable)
  }

  lemma SelectionIsAuthoritative(kind: AuthorityKind, f: ProvenanceFacts)
    ensures AuthoritativeEndpoints(kind, f, SelectedBefore(kind, f), SelectedAfter(kind, f))
  {}

  lemma WrongPredecessorIsNotAuthoritative(
    kind: AuthorityKind, f: ProvenanceFacts, before: Option<Endpoint>, after: Endpoint
  )
    requires kind != NotApplicableKind
    requires before != f.priorDurable
    ensures !AuthoritativeEndpoints(kind, f, before, after)
  {}

  lemma RestoreNormalizedAfterIsNotAuthoritative(
    kind: AuthorityKind, f: ProvenanceFacts, before: Option<Endpoint>
  )
    requires kind != NotApplicableKind
    requires f.restoreNormalizedView !=
      (if kind == Reconciled then f.adoptedDurable else f.candidateEndpoint)
    ensures !AuthoritativeEndpoints(kind, f, before, f.restoreNormalizedView)
  {}

}  // module Rct01C2C1AffectedReferences
