// ACT-CLINEMM-TDP-01-C1 — abstract projection contract for the committed
// decomposition subrecord.
//
// The model is deliberately small, finite and pure. It does NOT model JSON,
// UTF-8, SHA-256, the Elm kernel, the exporter or runtime correspondence; the
// production exact-byte measurement is an observed input to the budget model.
// Source-bound executable correspondence is provided separately by
// tdp01c1.formal-verify.ts.

module Tdp01C1ProjectionContract {

  type Id = nat
  type Alias = nat

  // ---------------------------------------------------------------------
  // 1. Provenance / structural output (representation, not cryptography)
  // ---------------------------------------------------------------------

  datatype Provenance = HostOwned | ModelSupplied | OpaqueAlias

  // Structural output has NO raw-model-text constructor: a model-supplied
  // identity can only reach structural output through an opaque alias.
  datatype StructuralValue =
    | HostFixed(value: nat)
    | OpaqueAlias(alias: Alias)

  function PresentStructural(p: Provenance, raw: Id, alias: Alias): StructuralValue
    requires p != Provenance.OpaqueAlias
  {
    if p.HostOwned? then HostFixed(raw) else StructuralValue.OpaqueAlias(alias)
  }

  lemma StructuralProvenance(p: Provenance, raw: Id, alias: Alias)
    requires p != Provenance.OpaqueAlias
    ensures PresentStructural(p, raw, alias) == HostFixed(raw) ||
            PresentStructural(p, raw, alias) == StructuralValue.OpaqueAlias(alias)
    ensures p.ModelSupplied? ==> PresentStructural(p, raw, alias).OpaqueAlias?
  {
  }

  // ---------------------------------------------------------------------
  // 2. Node partition conservation
  // ---------------------------------------------------------------------

  datatype RawNode = MalformedNode | NodeRecord(id: Id)

  function MalformedCount(raw: seq<RawNode>): nat {
    if |raw| == 0 then 0
    else (if raw[0].MalformedNode? then 1 else 0) + MalformedCount(raw[1..])
  }

  function UniqueCountFrom(raw: seq<RawNode>, seen: set<Id>): nat {
    if |raw| == 0 then 0
    else if raw[0].NodeRecord? && raw[0].id !in seen then
      1 + UniqueCountFrom(raw[1..], seen + {raw[0].id})
    else
      UniqueCountFrom(raw[1..], seen)
  }

  function DuplicateCountFrom(raw: seq<RawNode>, seen: set<Id>): nat {
    if |raw| == 0 then 0
    else if raw[0].NodeRecord? then
      if raw[0].id in seen then 1 + DuplicateCountFrom(raw[1..], seen)
      else DuplicateCountFrom(raw[1..], seen + {raw[0].id})
    else
      DuplicateCountFrom(raw[1..], seen)
  }

  function UniqueSeqFrom(raw: seq<RawNode>, seen: set<Id>): seq<Id> {
    if |raw| == 0 then []
    else if raw[0].NodeRecord? && raw[0].id !in seen then
      [raw[0].id] + UniqueSeqFrom(raw[1..], seen + {raw[0].id})
    else
      UniqueSeqFrom(raw[1..], seen)
  }

  lemma UniqueSeqLength(raw: seq<RawNode>, seen: set<Id>)
    ensures |UniqueSeqFrom(raw, seen)| == UniqueCountFrom(raw, seen)
  {
    if |raw| > 0 {
      UniqueSeqLength(raw[1..], if raw[0].NodeRecord? && raw[0].id !in seen then seen + {raw[0].id} else seen);
    }
  }

  lemma NodePartitionAux(raw: seq<RawNode>, seen: set<Id>)
    ensures UniqueCountFrom(raw, seen) + DuplicateCountFrom(raw, seen) + MalformedCount(raw) == |raw|
  {
    if |raw| > 0 {
      if raw[0].NodeRecord? {
        if raw[0].id in seen {
          NodePartitionAux(raw[1..], seen);
        } else {
          NodePartitionAux(raw[1..], seen + {raw[0].id});
        }
      } else {
        NodePartitionAux(raw[1..], seen);
      }
    }
  }

  lemma NodePartitionConservation(raw: seq<RawNode>)
    ensures UniqueCountFrom(raw, {}) + DuplicateCountFrom(raw, {}) + MalformedCount(raw) == |raw|
  {
    NodePartitionAux(raw, {});
  }

  // Emission selects a prefix of the ordered unique identity sequence; the
  // remainder is the omitted representable identity suffix.
  lemma NodeEmissionPartition(uniqueSeq: seq<Id>, emittedCount: nat)
    requires emittedCount <= |uniqueSeq|
    ensures emittedCount + (|uniqueSeq| - emittedCount) == |uniqueSeq|
  {
  }

  // ---------------------------------------------------------------------
  // 3. Edge partition conservation
  // ---------------------------------------------------------------------

  datatype EdgeKind = ParentChild | Dependency
  datatype Edge = Edge(kind: EdgeKind, from: Id, to: Id)

  datatype EdgeBucket = Emitted | OmittedEndpoint | OmittedEdgeLimit | OmittedByteLimit

  // The exporter classifies EVERY resolved unique edge into exactly one bucket.
  function BucketOf(e: Edge): EdgeBucket

  function CountBucket(edges: seq<Edge>, bucket: EdgeBucket): nat {
    if |edges| == 0 then 0
    else (if BucketOf(edges[0]) == bucket then 1 else 0) + CountBucket(edges[1..], bucket)
  }

  lemma EdgePartitionConservation(edges: seq<Edge>)
    ensures CountBucket(edges, Emitted) + CountBucket(edges, OmittedEndpoint) +
            CountBucket(edges, OmittedEdgeLimit) + CountBucket(edges, OmittedByteLimit) == |edges|
  {
    if |edges| > 0 {
      EdgePartitionConservation(edges[1..]);
    }
  }

  // ---------------------------------------------------------------------
  // 4. Injective presented identity (checked, not assumed)
  // ---------------------------------------------------------------------

  predicate InjectivePresentation(p: map<Id, Alias>) {
    forall x, y :: x in p && y in p && p[x] == p[y] ==> x == y
  }

  datatype PresentationResult =
    | Presented(presented: map<Id, Alias>)
    | PresentationUnavailable

  // The validator checks the whole observed identity universe. A collision that
  // could not be resolved is rejected rather than merged.
  function ValidatePresentation(domain: set<Id>, result: PresentationResult): PresentationResult {
    if result.Presented? && result.presented.Keys == domain && InjectivePresentation(result.presented) then
      result
    else
      PresentationUnavailable
  }

  lemma InjectivePresentedIdentity(domain: set<Id>, result: PresentationResult)
    ensures var checked := ValidatePresentation(domain, result);
      checked.Presented? ==>
        (checked.presented.Keys == domain && InjectivePresentation(checked.presented) &&
         (forall x, y :: x in domain && y in domain && x != y ==> checked.presented[x] != checked.presented[y]))
  {
  }

  lemma CollisionFailsClosed(domain: set<Id>, result: PresentationResult)
    ensures !(result.Presented? && result.presented.Keys == domain && InjectivePresentation(result.presented))
      ==> ValidatePresentation(domain, result) == PresentationUnavailable
  {
  }

  // ---------------------------------------------------------------------
  // 5. No invented edges (presentation correspondence)
  // ---------------------------------------------------------------------

  datatype PresentedEdge = PresentedEdge(kind: EdgeKind, from: Alias, to: Alias)

  predicate NoInventedEdges(
    sourceEdges: seq<Edge>,
    emitted: seq<PresentedEdge>,
    p: map<Id, Alias>,
    emittedNodes: set<Id>
  ) {
    forall pe :: pe in emitted ==>
      exists e :: e in sourceEdges && e.from in p && e.to in p &&
        pe == PresentedEdge(e.kind, p[e.from], p[e.to]) &&
        e.from in emittedNodes && e.to in emittedNodes
  }

  function EmitEdges(
    sourceEdges: seq<Edge>,
    p: map<Id, Alias>,
    emittedNodes: set<Id>
  ): seq<PresentedEdge>
  {
    if |sourceEdges| == 0 then []
    else
      var e := sourceEdges[0];
      var rest := EmitEdges(sourceEdges[1..], p, emittedNodes);
      if e.from in p && e.to in p && e.from in emittedNodes && e.to in emittedNodes then
        [PresentedEdge(e.kind, p[e.from], p[e.to])] + rest
      else
        rest
  }

  lemma NoInventedEdgesPreserved(
    sourceEdges: seq<Edge>,
    p: map<Id, Alias>,
    emittedNodes: set<Id>
  )
    ensures NoInventedEdges(sourceEdges, EmitEdges(sourceEdges, p, emittedNodes), p, emittedNodes)
  {
    if |sourceEdges| > 0 {
      NoInventedEdgesPreserved(sourceEdges[1..], p, emittedNodes);
      var e := sourceEdges[0];
      var rest := EmitEdges(sourceEdges[1..], p, emittedNodes);
      if e.from in p && e.to in p && e.from in emittedNodes && e.to in emittedNodes {
        var head := PresentedEdge(e.kind, p[e.from], p[e.to]);
        assert forall pe :: pe in [head] + rest ==>
          exists src :: src in sourceEdges && src.from in p && src.to in p &&
            pe == PresentedEdge(src.kind, p[src.from], p[src.to]) &&
            src.from in emittedNodes && src.to in emittedNodes;
      }
    }
  }

  lemma InjectiveEndpointJoin(p: map<Id, Alias>, a: Id, b: Id)
    requires InjectivePresentation(p) && a in p && b in p && p[a] == p[b]
    ensures a == b
  {
  }


  // ---------------------------------------------------------------------
  // 6. Completeness is sound
  // ---------------------------------------------------------------------

  datatype Coverage = Complete | Truncated | Invalid | Unavailable

  function CoverageOf(
    validInput: bool,
    omittedNodes: nat,
    omittedEdges: nat,
    unresolved: nat,
    auxiliaryCut: nat
  ): Coverage {
    if !validInput then Invalid
    else if omittedNodes == 0 && omittedEdges == 0 && unresolved == 0 && auxiliaryCut == 0 then Complete
    else Truncated
  }

  lemma CompletenessIsSound(
    validInput: bool,
    omittedNodes: nat,
    omittedEdges: nat,
    unresolved: nat,
    auxiliaryCut: nat
  )
    ensures CoverageOf(validInput, omittedNodes, omittedEdges, unresolved, auxiliaryCut) == Complete ==>
      validInput && omittedNodes == 0 && omittedEdges == 0 && unresolved == 0 && auxiliaryCut == 0
    ensures !validInput ==> CoverageOf(validInput, omittedNodes, omittedEdges, unresolved, auxiliaryCut) == Invalid
    ensures validInput && (omittedNodes > 0 || omittedEdges > 0 || unresolved > 0 || auxiliaryCut > 0) ==>
      CoverageOf(validInput, omittedNodes, omittedEdges, unresolved, auxiliaryCut) == Truncated
  {
  }

  // ---------------------------------------------------------------------
  // 7. Finite selection budget
  // ---------------------------------------------------------------------

  datatype CostedItem = CostedItem(id: Id, cost: nat)

  datatype BudgetResult =
    | Accepted(selected: seq<CostedItem>, omitted: seq<CostedItem>, cost: nat)
    | Refused

  function PrefixCost(items: seq<CostedItem>, k: nat): nat
    decreases k
  {
    if k == 0 || |items| == 0 then 0 else items[0].cost + PrefixCost(items[1..], k - 1)
  }

  function SelectPrefix(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat): nat
    decreases |items|
  {
    if |items| == 0 || limit == 0 then 0
    else if envelope + items[0].cost <= cap then
      1 + SelectPrefix(items[1..], envelope + items[0].cost, cap, limit - 1)
    else
      0
  }

  lemma SelectPrefixBound(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat)
    ensures SelectPrefix(items, envelope, cap, limit) <= |items|
    ensures SelectPrefix(items, envelope, cap, limit) <= limit
  {
    if |items| > 0 && limit > 0 {
      if envelope + items[0].cost <= cap {
        SelectPrefixBound(items[1..], envelope + items[0].cost, cap, limit - 1);
      }
    }
  }

  lemma SelectPrefixCost(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat)
    requires envelope <= cap
    ensures envelope + PrefixCost(items, SelectPrefix(items, envelope, cap, limit)) <= cap
  {
    SelectPrefixBound(items, envelope, cap, limit);
    if |items| > 0 && limit > 0 && envelope + items[0].cost <= cap {
      var rest := SelectPrefix(items[1..], envelope + items[0].cost, cap, limit - 1);
      SelectPrefixCost(items[1..], envelope + items[0].cost, cap, limit - 1);
      assert PrefixCost(items, 1 + rest) == items[0].cost + PrefixCost(items[1..], rest);
    }
  }

  function SelectBounded(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat): BudgetResult {
    if envelope > cap then Refused
    else
      var k := SelectPrefix(items, envelope, cap, limit);
      if k <= |items| then
        Accepted(items[..k], items[k..], envelope + PrefixCost(items, k))
      else
        Refused
  }

  lemma BudgetConservation(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat)
    ensures var r := SelectBounded(items, envelope, cap, limit);
      r.Accepted? ==>
        r.cost <= cap &&
        r.cost == envelope + PrefixCost(items, |r.selected|) &&
        |r.selected| + |r.omitted| == |items| &&
        |r.selected| <= limit
    ensures envelope > cap ==> SelectBounded(items, envelope, cap, limit) == Refused
  {
    SelectPrefixBound(items, envelope, cap, limit);
    if envelope <= cap {
      SelectPrefixCost(items, envelope, cap, limit);
    }
  }

  lemma NoAcceptedBelowMandatoryEnvelope(items: seq<CostedItem>, envelope: nat, cap: nat, limit: nat)
    requires envelope > cap
    ensures SelectBounded(items, envelope, cap, limit) == Refused
  {
  }

  // ---------------------------------------------------------------------
  // 8. Non-vacuity witnesses (concrete accepted/rejected examples)
  // ---------------------------------------------------------------------

  lemma CoverageExamples()
    ensures CoverageOf(true, 0, 0, 0, 0) == Complete
    ensures CoverageOf(false, 0, 0, 0, 0) == Invalid
    ensures CoverageOf(true, 1, 0, 0, 0) == Truncated
  {
  }

  lemma BudgetExampleEmptyAccept()
    ensures SelectBounded([], 10, 10, 5) == Accepted([], [], 10)
  {
  }

  lemma BudgetExampleRefused()
    ensures SelectBounded([], 11, 10, 5) == Refused
  {
  }

  lemma BudgetExamplePartialFit()
    ensures SelectBounded([CostedItem(1, 3), CostedItem(2, 4)], 2, 6, 5) ==
      Accepted([CostedItem(1, 3)], [CostedItem(2, 4)], 5)
  {
  }

  lemma BudgetExampleNoneFit()
    ensures SelectBounded([CostedItem(1, 5)], 2, 6, 5) ==
      Accepted([], [CostedItem(1, 5)], 2)
  {
  }
}
