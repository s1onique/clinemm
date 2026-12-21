// ACT-CLINEMM-TDP-03-C1-DISPATCH-AUTHORITY-ACCOUNTING-CONTRACT-AND-COMPOSED-QUALIFICATION-01
//
// BOUNDED ABSTRACT CONTRACT for dispatch-bound inference attribution and
// conservation, CORRECTED to match the repaired runtime contract
// (apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts).
//
// The abstraction is deliberately finite: it models the RUNTIME's own logical
// dispatch identity (W0 authority map), the frozen dispatch binding, the
// admission transitions of a producer usage receipt, and the conserved metric
// partition. Integers are mathematical quantities; the safe-integer ceiling and
// exact UTF-8 byte budgets remain executable TypeScript obligations.
//
// PREDECESSOR NEGATIVE WITNESS (preserved, NOT re-asserted here).
// The predecessor asserted on the fixture
//   a = Row(0, Present(0), Logical)   b = Row(0, Present(10), Logical)
//   u = Row(1, Absent, Logical)       at = Row(0, Present(40), Attempt)
//   assert CountUnknown([a, b, u, at]) == 2;        // FALSE under the declared functions
//   assert LogicalRows([a, b, u, at]) == [a, b];    // FALSE under the declared functions
// The CORRECT expectations are 1 and [a, b, u] (unknown usage does NOT erase the
// certified logical row; an Attempt row does not belong to the logical
// population). PredecessorExpectationsAreFalse() below records the negative
// witness; NonVacuousMetricPartition() proves the corrected values.

module Tdp03DispatchAttributionC1 {

  // ----------------------------------------------------------------- identity

  datatype Owner = Owned(item: string) | Ownerless | Unattributed

  // W0: the LOGICAL request identity is the runtime PREPARATION identity
  // (preparationRequestId), scoped by the activation scope and the run.
  datatype Key = Key(
    sessionId: string,
    taskId: string,
    epoch: int,
    runId: string,
    iteration: int,
    preparationRequestId: string
  )

  datatype Basis = Logical | Attempt
  datatype CacheBasis = CacheInclusive | CacheDisjoint | CacheUnknown
  datatype Semantics = Reported | Estimated | SemanticsUnknown
  datatype Finality = Final | Provisional | FinalityUnknown
  datatype RevSemantics = CumulativeReplacement | DisjointDelta | RevUnsupported
  datatype Freshness = Verified | UnverifiedIdentityLoss

  datatype Opt = Absent | Present(value: nat)

  function SafeMax(): nat { 9007199254740991 }

  function SafeAdd(a: Opt, b: Opt): Opt {
    if a.Absent? || b.Absent? then Absent
    else if a.value + b.value <= SafeMax() then Present(a.value + b.value)
    else Absent
  }

  predicate Overflowed(a: Opt, b: Opt) {
    a.Present? && b.Present? && a.value + b.value > SafeMax()
  }

  function SameScope(a: Key, b: Key): bool {
    a.sessionId == b.sessionId && a.taskId == b.taskId && a.epoch == b.epoch
  }

  function SameKey(a: Key, b: Key): bool {
    SameScope(a, b) && a.runId == b.runId && a.iteration == b.iteration &&
      a.preparationRequestId == b.preparationRequestId
  }

  // ---------------------------------------------------------------- receipts

  datatype Receipt = Receipt(
    rid: string,
    revision: string,
    key: Key,
    // Separately typed PHYSICAL attempt identity: Absent when not exposed.
    attemptId: Opt,
    input: Opt,
    basis: Basis,
    semantics: Semantics,
    cacheBasis: CacheBasis,
    finality: Finality,
    revSemantics: RevSemantics
  )

  predicate SameIdRev(a: Receipt, b: Receipt) {
    a.rid == b.rid && a.revision == b.revision
  }

  // Canonical content equality: the exact same delivery, nothing else.
  predicate SameContent(a: Receipt, b: Receipt) {
    SameIdRev(a, b) && a.key == b.key && a.attemptId == b.attemptId &&
      a.input == b.input && a.basis == b.basis && a.semantics == b.semantics &&
      a.cacheBasis == b.cacheBasis && a.finality == b.finality &&
      a.revSemantics == b.revSemantics
  }

  function HasSeenContent(seen: seq<Receipt>, r: Receipt): bool {
    exists i :: 0 <= i < |seen| && SameContent(seen[i], r)
  }

  function HasIdRev(seen: seq<Receipt>, r: Receipt): bool {
    exists i :: 0 <= i < |seen| && SameIdRev(seen[i], r)
  }

  // ------------------------------------------------------------- ledger model

  datatype Ledger = Ledger(
    key: Key,
    hasEffective: bool,
    effective: Receipt,
    ambiguous: bool,
    seen: seq<Receipt>,
    attempts: seq<(string, string, string)> // (attemptId, rid, revision)
  )

  function EmptyLedger(k: Key): Ledger {
    Ledger(k, false, EmptyReceipt(k), false, [], [])
  }

  function Contribution(l: Ledger): Opt {
    if l.ambiguous then Absent
    else if !l.hasEffective then Absent
    else if l.effective.semantics == SemanticsUnknown then Absent
    else l.effective.input
  }

  function EmptyReceipt(k: Key): Receipt {
    Receipt("", "", k, Absent, Absent, Logical, SemanticsUnknown, CacheUnknown, FinalityUnknown, RevUnsupported)
  }

  function SemanticsOf(l: Ledger): Semantics {
    if l.hasEffective then l.effective.semantics else SemanticsUnknown
  }

  // ------------------------------------------------------------- transitions

  datatype AdmissionClass =
    Applied |
    UpdateApplied |
    Duplicate |
    ConflictContentMismatch |
    ConflictMultipleLogical |
    UnsupportedRevisionSemantics |
    UnsupportedSemanticsBasis |
    UnsupportedAttemptIdentity |
    UnsupportedOverflow

  // I03: identical canonical replay is idempotent; a same-identity same-revision
  // delivery with DIFFERENT content is a classified conflict; a distinct logical
  // receipt for the same invocation is ambiguous; a changed revision is accepted
  // ONLY with source-established semantics.
  function AdmitInto(l: Ledger, r: Receipt): (Ledger, AdmissionClass) {
    if r.basis == Attempt && r.attemptId.Absent? then (l, UnsupportedAttemptIdentity)
    else if HasSeenContent(l.seen, r) then (l, Duplicate)
    else if HasIdRev(l.seen, r) then (l, ConflictContentMismatch)
    else if !l.hasEffective then
      (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), Applied)
    else if l.effective.rid != r.rid then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), ConflictMultipleLogical)
    else if l.ambiguous ||
            r.revSemantics == RevUnsupported ||
            l.effective.revSemantics == RevUnsupported ||
            r.revSemantics != l.effective.revSemantics then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedRevisionSemantics)
    else if r.revSemantics == CumulativeReplacement then
      (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), UpdateApplied)
    else if l.effective.semantics != r.semantics ||
            l.effective.cacheBasis != r.cacheBasis then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedSemanticsBasis)
    else
      var summed := Receipt(
        r.rid, r.revision, r.key, r.attemptId,
        SafeAdd(l.effective.input, r.input),
        Logical, r.semantics, r.cacheBasis, r.finality, r.revSemantics);
      if Overflowed(l.effective.input, r.input) then
        (Ledger(l.key, l.hasEffective, l.effective, true, l.seen + [r], l.attempts), UnsupportedOverflow)
      else
        (Ledger(l.key, true, summed, l.ambiguous, l.seen + [r], l.attempts), UpdateApplied)
  }

  // ------------------------------------------------------------- state model

  datatype Binding = Binding(
    key: Key,
    revision: int,
    revisionKnown: bool,
    owner: Owner,
    freshness: Freshness
  )

  datatype Entry = Entry(binding: Binding, ledger: Ledger)

  datatype State = State(
    scope: Key,
    entries: seq<Entry>,
    tombstones: seq<Key>,
    coverageDegraded: bool,
    selections: seq<string>,
    completions: seq<Key>
  )

  function HasBinding(es: seq<Entry>, k: Key): bool {
    exists i :: 0 <= i < |es| && SameKey(es[i].binding.key, k)
  }

  // The ONE dispatch transition: it CREATES a binding (and an empty ledger)
  // unless the identity is already retained or was EVICTED. Nothing else
  // creates a binding — in particular no receipt admission does.
  function Dispatch(s: State, b: Binding): State {
    if HasBinding(s.entries, b.key) then s
    else if b.key in s.tombstones then s
    else
      State(
        s.scope,
        s.entries + [Entry(b, EmptyLedger(b.key))],
        s.tombstones,
        s.coverageDegraded,
        s.selections,
        s.completions
      )
  }

  // Receipt admission touches ONLY the ledger of the invocation whose FULL key
  // (including preparationRequestId) matches; every other entry is rebuilt
  // verbatim, so no binding and no other ledger can change.
  function AdmitEntries(es: seq<Entry>, r: Receipt): seq<Entry> {
    if |es| == 0 then []
    else if SameKey(es[0].binding.key, r.key) then
      var res := AdmitInto(es[0].ledger, r);
      [Entry(es[0].binding, res.0)] + es[1..]
    else [es[0]] + AdmitEntries(es[1..], r)
  }

  function AdmitState(s: State, r: Receipt): State {
    if !SameScope(r.key, s.scope) then s
    else
      State(
        s.scope,
        AdmitEntries(s.entries, r),
        s.tombstones,
        s.coverageDegraded,
        s.selections,
        s.completions
      )
  }

  function Select(s: State, sel: seq<string>): State {
    State(s.scope, s.entries, s.tombstones, s.coverageDegraded, s.selections + sel, s.completions)
  }

  function Complete(s: State, k: Key): State {
    State(s.scope, s.entries, s.tombstones, s.coverageDegraded, s.selections, s.completions + [k])
  }

  // Eviction is an explicit OMISSION: the entry is dropped and its identity is
  // remembered in the bounded tombstone ring.
  function Evict(s: State, k: Key): State {
    if !HasBinding(s.entries, k) then s
    else
      State(
        s.scope,
        RemoveEntry(s.entries, k),
        s.tombstones + [k],
        s.coverageDegraded,
        s.selections,
        s.completions
      )
  }

  function RemoveEntry(es: seq<Entry>, k: Key): seq<Entry> {
    if |es| == 0 then []
    else if SameKey(es[0].binding.key, k) then es[1..]
    else [es[0]] + RemoveEntry(es[1..], k)
  }

  function BindingsOf(es: seq<Entry>): seq<Binding> {
    if es == [] then [] else [es[0].binding] + BindingsOf(es[1..])
  }

  // -------------------------------------------------------------- accounting

  datatype Row = Row(bucket: nat, input: Opt, basis: Basis, semantics: Semantics)

  function KnownVal(r: Row): nat {
    if r.input.Present? then r.input.value else 0
  }

  function IsKnown(r: Row): bool { r.input.Present? }

  function CountKnown(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if IsKnown(rs[0]) then 1 else 0) + CountKnown(rs[1..])
  }

  function CountUnknown(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if IsKnown(rs[0]) then 0 else 1) + CountUnknown(rs[1..])
  }

  function LogicalRows(rs: seq<Row>): seq<Row> {
    if rs == [] then []
    else if rs[0].basis == Logical then [rs[0]] + LogicalRows(rs[1..])
    else LogicalRows(rs[1..])
  }

  function ReportedRows(rs: seq<Row>): seq<Row> {
    if rs == [] then []
    else if rs[0].semantics == Reported then [rs[0]] + ReportedRows(rs[1..])
    else ReportedRows(rs[1..])
  }

  function EstimatedRows(rs: seq<Row>): seq<Row> {
    if rs == [] then []
    else if rs[0].semantics == Estimated then [rs[0]] + EstimatedRows(rs[1..])
    else EstimatedRows(rs[1..])
  }

  function UnknownSemanticsRows(rs: seq<Row>): seq<Row> {
    if rs == [] then []
    else if rs[0].semantics == SemanticsUnknown then [rs[0]] + UnknownSemanticsRows(rs[1..])
    else UnknownSemanticsRows(rs[1..])
  }

  function AttemptTotal(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if rs[0].basis == Attempt then KnownVal(rs[0]) else 0) + AttemptTotal(rs[1..])
  }

  function KnownTotal(rs: seq<Row>): nat {
    if rs == [] then 0 else KnownVal(rs[0]) + KnownTotal(rs[1..])
  }

  function BucketN(rs: seq<Row>, b: nat): nat {
    if rs == [] then 0
    else (if rs[0].bucket == b then KnownVal(rs[0]) else 0) + BucketN(rs[1..], b)
  }

  function SumBucketsN(rs: seq<Row>, n: nat): nat {
    if n == 0 then 0 else BucketN(rs, n - 1) + SumBucketsN(rs, n - 1)
  }

  function BucketOf(o: Owner): nat {
    if o.Owned? then 0 else if o.Ownerless? then 1 else 2
  }

  function RowOf(e: Entry): Row {
    Row(BucketOf(e.binding.owner), Contribution(e.ledger), Logical, SemanticsOf(e.ledger))
  }

  function RowsOf(es: seq<Entry>): seq<Row> {
    if es == [] then [] else [RowOf(es[0])] + RowsOf(es[1..])
  }

  // ---------------------------------------------------------------- lemmas

  lemma KnownZeroIsKnown(b: nat)
    ensures IsKnown(Row(b, Present(0), Logical, Reported))
  { }

  // I05 — known and unknown partition the eligible population (including a
  // known zero, which is a value, not an absence).
  lemma KnownUnknownPartition(rs: seq<Row>)
    ensures CountKnown(rs) + CountUnknown(rs) == |rs|
    decreases |rs|
  {
    if rs != [] {
      KnownUnknownPartition(rs[1..]);
    }
  }

  // I04 — only logical-basis rows contribute to the logical subtotal, and an
  // attempt row never double-counts included usage.
  lemma LogicalAttemptSeparation(rs: seq<Row>)
    ensures KnownTotal(LogicalRows(rs)) + AttemptTotal(rs) == KnownTotal(rs)
    ensures LogicalRows(LogicalRows(rs)) == LogicalRows(rs)
    decreases |rs|
  {
    if rs != [] {
      LogicalAttemptSeparation(rs[1..]);
    }
  }

  // I07 — reported, estimated and unknown-semantics rows partition the total;
  // incompatible bases are never silently combined into one authoritative sum.
  lemma SemanticsPartition(rs: seq<Row>)
    ensures KnownTotal(ReportedRows(rs)) + KnownTotal(EstimatedRows(rs)) +
      KnownTotal(UnknownSemanticsRows(rs)) == KnownTotal(rs)
    decreases |rs|
  {
    if rs != [] {
      SemanticsPartition(rs[1..]);
    }
  }

  // ------------------------------------------------------- I06 conservation

  lemma BucketCons(r: Row, rest: seq<Row>, b: nat)
    ensures BucketN([r] + rest, b) ==
      (if r.bucket == b then KnownVal(r) else 0) + BucketN(rest, b)
  { }

  lemma SumBucketsEmpty(n: nat)
    ensures SumBucketsN([], n) == 0
    decreases n
  {
    if n != 0 {
      SumBucketsEmpty(n - 1);
    }
  }

  lemma SumBucketsIgnored(r: Row, rest: seq<Row>, n: nat)
    requires r.bucket >= n
    ensures SumBucketsN([r] + rest, n) == SumBucketsN(rest, n)
    decreases n
  {
    if n != 0 {
      BucketCons(r, rest, n - 1);
      SumBucketsIgnored(r, rest, n - 1);
    }
  }

  lemma SumBucketsCons(r: Row, rest: seq<Row>, n: nat)
    requires r.bucket < n
    ensures SumBucketsN([r] + rest, n) == KnownVal(r) + SumBucketsN(rest, n)
    decreases n
  {
    if n != 0 {
      BucketCons(r, rest, n - 1);
      if r.bucket == n - 1 {
        SumBucketsIgnored(r, rest, n - 1);
      } else {
        SumBucketsCons(r, rest, n - 1);
      }
    }
  }

  // I06 — the known subtotal equals the sum over the DISJOINT owner buckets of
  // the SAME certified population.
  lemma ConservationBounded(rs: seq<Row>, n: nat)
    requires forall i :: 0 <= i < |rs| ==> rs[i].bucket < n
    ensures KnownTotal(rs) == SumBucketsN(rs, n)
    decreases |rs|
  {
    if rs != [] {
      var rest := rs[1..];
      assert rs == [rs[0]] + rest;
      assert forall i :: 0 <= i < |rest| ==> rest[i].bucket < n;
      assert rs[0].bucket < n;
      SumBucketsCons(rs[0], rest, n);
      ConservationBounded(rest, n);
      assert KnownTotal(rs) == KnownVal(rs[0]) + KnownTotal(rest);
    } else {
      SumBucketsEmpty(n);
    }
  }

  // I07 — an unknown cache relationship cannot authorise a derived total.
  function DerivedTotal(input: nat, cacheRead: nat, cb: CacheBasis): Opt {
    if cb.CacheInclusive? then Present(input)
    else if cb.CacheDisjoint? then Present(input + cacheRead)
    else Absent
  }

  lemma UnknownCacheBasisCannotAuthorize(input: nat, cacheRead: nat)
    ensures DerivedTotal(input, cacheRead, CacheUnknown).Absent?
  { }

  // I08 — filtering conserves the declared partition.
  function Keep(rs: seq<Row>, p: Row -> bool): seq<Row> {
    if rs == [] then []
    else if p(rs[0]) then [rs[0]] + Keep(rs[1..], p)
    else Keep(rs[1..], p)
  }

  function Drop(rs: seq<Row>, p: Row -> bool): seq<Row> {
    if rs == [] then []
    else if p(rs[0]) then Drop(rs[1..], p)
    else [rs[0]] + Drop(rs[1..], p)
  }

  lemma CoverageAndOmission(rs: seq<Row>, p: Row -> bool)
    ensures KnownTotal(rs) == KnownTotal(Keep(rs, p)) + KnownTotal(Drop(rs, p))
    decreases |rs|
  {
    if rs != [] {
      CoverageAndOmission(rs[1..], p);
    }
  }

  // ------------------------------------------------ I01/I02 state lemmas

  lemma BindingsOfAdmitEntries(es: seq<Entry>, r: Receipt)
    ensures BindingsOf(AdmitEntries(es, r)) == BindingsOf(es)
    ensures |AdmitEntries(es, r)| == |es|
    decreases |es|
  {
    if es != [] {
      if SameKey(es[0].binding.key, r.key) {
        assert BindingsOf([Entry(es[0].binding, AdmitInto(es[0].ledger, r).0)] + es[1..]) ==
          [es[0].binding] + BindingsOf(es[1..]);
      } else {
        BindingsOfAdmitEntries(es[1..], r);
      }
    }
  }

  // I01 — receipt admission preserves every frozen dispatch binding.
  lemma AdmitStatePreservesBindings(s: State, r: Receipt)
    ensures BindingsOf(AdmitState(s, r).entries) == BindingsOf(s.entries)
    ensures |AdmitState(s, r).entries| == |s.entries|
  {
    if SameScope(r.key, s.scope) {
      BindingsOfAdmitEntries(s.entries, r);
    }
  }

  // I02 — a foreign-scope receipt changes NOTHING in the state.
  lemma ScopedReceiptAdmission(s: State, r: Receipt)
    requires !SameScope(r.key, s.scope)
    ensures AdmitState(s, r) == s
  { }

  // I02 — an unmatched (same-scope but unknown full key) receipt changes nothing.
  lemma UnmatchedReceiptUnchanged(es: seq<Entry>, r: Receipt)
    requires !HasBinding(es, r.key)
    ensures AdmitEntries(es, r) == es
    decreases |es|
  {
    if es != [] {
      assert !SameKey(es[0].binding.key, r.key);
      assert !HasBinding(es[1..], r.key);
      UnmatchedReceiptUnchanged(es[1..], r);
    }
  }

  // I01/I04 — no receipt admission ever creates a binding (a receipt alone never
  // fabricates a dispatch), and the attempt-basis guard refuses a missing attempt id.
  lemma ReceiptDoesNotCreateBinding(s: State, r: Receipt)
    ensures |AdmitState(s, r).entries| == |s.entries|
  {
    AdmitStatePreservesBindings(s, r);
  }

  lemma SameContentReflexive(a: Receipt)
    ensures SameContent(a, a)
  { }

  lemma SeenHeadContent(seen: seq<Receipt>, r: Receipt)
    requires |seen| > 0 && SameContent(seen[0], r)
    ensures HasSeenContent(seen, r)
  { }

  lemma HeadBinding(es: seq<Entry>, k: Key)
    requires |es| > 0 && SameKey(es[0].binding.key, k)
    ensures HasBinding(es, k)
  { }

  lemma AttemptBasisNeedsIdentity(l: Ledger, r: Receipt)
    requires r.basis == Attempt && r.attemptId.Absent?
    ensures AdmitInto(l, r) == (l, UnsupportedAttemptIdentity)
  { }

  // I03 — an identical canonical replay is idempotent for accounting.
  lemma DuplicateReplayIdempotent(l: Ledger, r: Receipt)
    requires !(r.basis == Attempt && r.attemptId.Absent?)
    requires HasSeenContent(l.seen, r)
    ensures AdmitInto(l, r) == (l, Duplicate)
    ensures Contribution(AdmitInto(l, r).0) == Contribution(l)
  { }

  // I03 — a same-identity same-revision delivery with DIFFERENT content is a
  // classified conflict that does NOT alter the effective contribution.
  lemma ConflictPreservesEffective(l: Ledger, r: Receipt)
    requires !(r.basis == Attempt && r.attemptId.Absent?)
    requires HasIdRev(l.seen, r) && !HasSeenContent(l.seen, r)
    ensures AdmitInto(l, r) == (l, ConflictContentMismatch)
  { }

  // I03 — only a source-authorized revision update changes the effective receipt.
  lemma UnsupportedRevisionDoesNotChangeEffective(l: Ledger, r: Receipt)
    requires !(r.basis == Attempt && r.attemptId.Absent?)
    requires l.hasEffective
    requires l.effective.rid == r.rid
    requires !HasSeenContent(l.seen, r) && !HasIdRev(l.seen, r)
    requires l.ambiguous || r.revSemantics == RevUnsupported ||
      l.effective.revSemantics == RevUnsupported ||
      r.revSemantics != l.effective.revSemantics
    ensures AdmitInto(l, r).0.effective == l.effective
  { }

  // I01 — a later selection or completion never rewrites a frozen binding.
  lemma DispatchBindingPreserved(s: State, sel: seq<string>, k: Key)
    ensures BindingsOf(Select(s, sel).entries) == BindingsOf(s.entries)
    ensures BindingsOf(Complete(s, k).entries) == BindingsOf(s.entries)
  { }

  lemma BindingsOfAppend(es: seq<Entry>, e: Entry)
    ensures BindingsOf(es + [e]) == BindingsOf(es) + [e.binding]
    decreases |es|
  {
    if es != [] {
      BindingsOfAppend(es[1..], e);
      assert es + [e] == [es[0]] + (es[1..] + [e]);
      assert BindingsOf(es) == [es[0].binding] + BindingsOf(es[1..]);
      assert BindingsOf(es + [e]) == [es[0].binding] + BindingsOf(es[1..] + [e]);
      assert [es[0].binding] + (BindingsOf(es[1..]) + [e.binding]) ==
        ([es[0].binding] + BindingsOf(es[1..])) + [e.binding];
    }
  }

  // I01 — the dispatch transition adds at most ONE binding and never rebinds an
  // existing identity.
  lemma DispatchCreatesAtMostOneBinding(s: State, b: Binding)
    ensures BindingsOf(Dispatch(s, b).entries) == BindingsOf(s.entries) ||
      BindingsOf(Dispatch(s, b).entries) == BindingsOf(s.entries) + [b]
  {
    if !HasBinding(s.entries, b.key) && !(b.key in s.tombstones) {
      BindingsOfAppend(s.entries, Entry(b, EmptyLedger(b.key)));
    }
  }

  // I08 — a replay of an EVICTED identity is refused and cannot revive a dispatch.
  lemma EvictedReplayRefused(s: State, b: Binding)
    requires b.key in s.tombstones
    ensures Dispatch(s, b) == s
  { }

  lemma RowsOfLength(es: seq<Entry>)
    ensures |RowsOf(es)| == |es|
    decreases |es|
  {
    if es != [] { RowsOfLength(es[1..]); }
  }

  lemma RowsOfBucketBound(es: seq<Entry>, i: int)
    requires 0 <= i < |es|
    ensures |RowsOf(es)| == |es|
    ensures RowsOf(es)[i].bucket < 3
    decreases i
  {
    RowsOfLength(es);
    if i == 0 {
      assert RowsOf(es)[0] == RowOf(es[0]);
      assert BucketOf(es[0].binding.owner) < 3;
    } else {
      RowsOfBucketBound(es[1..], i - 1);
      assert RowsOf(es)[i] == RowsOf(es[1..])[i - 1];
    }
  }

  // I06 — state-level conservation over the three disjoint owner classes.
  lemma StateConservation(s: State)
    ensures KnownTotal(RowsOf(s.entries)) == SumBucketsN(RowsOf(s.entries), 3)
  {
    RowsOfLength(s.entries);
    forall i: int | 0 <= i < |RowsOf(s.entries)| ensures RowsOf(s.entries)[i].bucket < 3 {
      RowsOfBucketBound(s.entries, i);
    }
    ConservationBounded(RowsOf(s.entries), 3);
  }

  // ------------------------------------------------------------- non-vacuity

  // A reachable A -> B binding transition: dispatch frozen under A, later
  // selection of B and a later completion never relabel the dispatch owner.
  lemma NonVacuousBindingTransition() {
    var kA := Key("s1", "t1", 0, "run-1", 1, "req-1");
    var s0 := Dispatch(
      State(kA, [], [], false, [], []),
      Binding(kA, 1, true, Owned("A"), Verified));
    var rA := Receipt("r-a", "1", kA, Absent, Present(120), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    var lAdmit := AdmitInto(EmptyLedger(kA), rA);
    assert lAdmit.1 == Applied;
    assert lAdmit.0.seen == [rA];
    SameContentReflexive(rA);
    assert lAdmit.0.seen[0] == rA;
    SeenHeadContent(lAdmit.0.seen, rA);
    assert HasSeenContent(lAdmit.0.seen, rA);
    var s1 := AdmitState(s0, rA);
    assert s1.entries == [Entry(Binding(kA, 1, true, Owned("A"), Verified), lAdmit.0)];
    assert |s1.entries| == 1;
    assert Contribution(s1.entries[0].ledger) == Present(120);
    var s2 := Select(s1, ["B"]);
    var s3 := Complete(s2, kA);
    assert BindingsOf(s3.entries) == BindingsOf(s0.entries);
    assert s3.entries[0].binding.owner == Owned("A");
    assert s3.entries[0].binding.revision == 1;
    // idempotent replay
    DuplicateReplayIdempotent(lAdmit.0, rA);
    assert AdmitEntries(s1.entries, rA) == s1.entries;
    assert AdmitState(s1, rA) == s1;
    // foreign scope refused
    var foreign := Receipt("r-x", "1", Key("s2", "t1", 0, "run-1", 1, "req-1"), Absent,
      Present(9), Logical, Reported, CacheInclusive, Final, CumulativeReplacement);
    assert AdmitState(s1, foreign) == s1;
  }

  // A reachable same-scope UNMATCHED receipt (same session and same receiptId,
  // but a different preparationRequestId) is refused: the certified namespace is
  // the FULL logical key, never just the session or a global receiptId.
  lemma NonVacuousScopedAndUnmatchedAdmission() {
    var kA := Key("s1", "t1", 0, "run-1", 1, "req-1");
    var s0 := Dispatch(
      State(kA, [], [], false, [], []),
      Binding(kA, 1, true, Owned("A"), Verified));
    var otherReq := Receipt("r-a", "1", Key("s1", "t1", 0, "run-1", 1, "req-2"), Absent,
      Present(50), Logical, Reported, CacheInclusive, Final, CumulativeReplacement);
    assert s0.entries == [Entry(Binding(kA, 1, true, Owned("A"), Verified), EmptyLedger(kA))];
    assert !SameKey(kA, otherReq.key);
    assert AdmitEntries(s0.entries, otherReq) == s0.entries;
    assert AdmitState(s0, otherReq) == s0;
    // same full key, first receipt applied
    var r1 := Receipt("r-a", "1", kA, Absent, Present(10), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    var s1 := AdmitState(s0, r1);
    // a DIFFERENT logical receipt id for the same invocation is a conflict
    var r2 := Receipt("r-b", "1", kA, Absent, Present(11), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    var res := AdmitInto(s1.entries[0].ledger, r2);
    assert res.1 == ConflictMultipleLogical;
    assert res.0.ambiguous;
    assert Contribution(res.0) == Absent;
  }

  // A reachable conflict, an authorized update, an attempt-basis separation and a
  // known-zero versus absent distinction.
  lemma NonVacuousReceiptAdmission() {
    var kA := Key("s1", "t1", 0, "run-1", 1, "req-1");
    var l0 := EmptyLedger(kA);
    var r1 := Receipt("r-a", "1", kA, Absent, Present(0), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    var a1 := AdmitInto(l0, r1);
    assert a1.1 == Applied;
    // known zero is a KNOWN value
    assert Contribution(a1.0) == Present(0);
    assert IsKnown(RowOf(Entry(Binding(kA, 1, true, Owned("A"), Verified), a1.0)));
    // identical replay is idempotent
    assert a1.0.seen == [r1];
    SameContentReflexive(r1);
    assert a1.0.seen[0] == r1;
    SeenHeadContent(a1.0.seen, r1);
    assert HasSeenContent(a1.0.seen, r1);
    DuplicateReplayIdempotent(a1.0, r1);
    assert AdmitInto(a1.0, r1) == (a1.0, Duplicate);
    // same identity+revision with DIFFERENT content is a conflict
    var rConflict := Receipt("r-a", "1", kA, Absent, Present(99), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    assert AdmitInto(a1.0, rConflict).1 == ConflictContentMismatch;
    assert AdmitInto(a1.0, rConflict).0 == a1.0;
    // an authorized cumulative replacement update changes the contribution
    var r2 := Receipt("r-a", "2", kA, Absent, Present(150), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    assert AdmitInto(a1.0, r2).1 == UpdateApplied;
    assert Contribution(AdmitInto(a1.0, r2).0) == Present(150);
    // an attempt-basis receipt without an attempt identity is refused
    var rAttempt := Receipt("r-att", "1", kA, Absent, Present(70), Attempt, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    assert AdmitInto(a1.0, rAttempt) == (a1.0, UnsupportedAttemptIdentity);
  }

  // A reachable eviction / coverage-loss sequence: the evicted identity is
  // refused on replay, and identity coverage loss is disclosed, not hidden.
  lemma NonVacuousEvictionAndCoverage() {
    var kA := Key("s1", "t1", 0, "run-1", 1, "req-1");
    var kB := Key("s1", "t1", 0, "run-1", 1, "req-2");
    var s0 := Dispatch(State(kA, [], [], false, [], []), Binding(kA, 1, true, Owned("A"), Verified));
    var s1 := Dispatch(s0, Binding(kB, 2, true, Owned("B"), Verified));
    assert s0.entries == [Entry(Binding(kA, 1, true, Owned("A"), Verified), EmptyLedger(kA))];
    assert HasBinding(s0.entries, kB) == false;
    assert !(kB in s0.tombstones);
    assert s1.entries == [
      Entry(Binding(kA, 1, true, Owned("A"), Verified), EmptyLedger(kA)),
      Entry(Binding(kB, 2, true, Owned("B"), Verified), EmptyLedger(kB))
    ];
    assert s1.entries[0].binding.key == kA;
    HeadBinding(s1.entries, kA);
    assert HasBinding(s1.entries, kA);
    var s2 := Evict(s1, kA);
    assert RemoveEntry(s1.entries, kA) ==
      [Entry(Binding(kB, 2, true, Owned("B"), Verified), EmptyLedger(kB))];
    assert |s2.entries| == 1;
    assert kA in s2.tombstones;
    assert Dispatch(s2, Binding(kA, 1, true, Owned("A"), Verified)) == s2;
    // an unmatched receipt for the evicted invocation cannot revive it
    var rEvicted := Receipt("r-a", "1", kA, Absent, Present(5), Logical, Reported,
      CacheInclusive, Final, CumulativeReplacement);
    assert !HasBinding(s2.entries, rEvicted.key);
    UnmatchedReceiptUnchanged(s2.entries, rEvicted);
    assert AdmitEntries(s2.entries, rEvicted) == s2.entries;
    assert AdmitState(s2, rEvicted) == s2;
  }

  // I05/I07 — the reachable metric partition, with the CORRECTED expectations
  // (and the preserved predecessor negative witness below).
  lemma NonVacuousMetricPartition() {
    var a := Row(0, Present(0), Logical, Reported);
    var b := Row(0, Present(10), Logical, Reported);
    var u := Row(1, Absent, Logical, Reported);
    var at := Row(0, Present(40), Attempt, Reported);
    assert IsKnown(a);
    assert IsKnown(b);
    assert !IsKnown(u);
    assert IsKnown(at);
    assert CountKnown([a]) == 1;
    assert CountKnown([b]) == 1;
    assert CountKnown([u]) == 0;
    assert CountKnown([a, b]) == 2;
    assert CountKnown([a, b, u]) == 2;
    assert CountUnknown([a]) == 0;
    assert CountUnknown([u]) == 1;
    assert CountUnknown([at]) == 0;
    assert CountUnknown([a, b, u]) == 1;
    assert CountUnknown([u, at]) == 1;
    assert CountUnknown([b, u, at]) == 1;
    // CORRECTED: the attempt row is the only other known row; u is the single
    // unknown row. Unknown usage does NOT erase the certified logical row.
    assert CountUnknown([a, b, u, at]) == 1;
    assert LogicalRows([at]) == [];
    assert LogicalRows([u, at]) == [u] + LogicalRows([at]);
    assert LogicalRows([b, u, at]) == [b] + LogicalRows([u, at]);
    assert LogicalRows([a, b, u, at]) == [a] + LogicalRows([b, u, at]);
    assert LogicalRows([a, b, u, at]) == [a, b, u];
    assert KnownVal(a) == 0;
    assert KnownVal(b) == 10;
    assert KnownTotal([b]) == 10;
    assert KnownTotal([a, b]) == 10;
    assert IsKnown(Row(0, Present(0), Logical, Reported));
    KnownUnknownPartition([a, b, u, at]);
    LogicalAttemptSeparation([a, b, u, at]);
    SemanticsPartition([a, b, u, at]);
    assert DerivedTotal(100, 30, CacheInclusive) == Present(100);
    assert DerivedTotal(100, 30, CacheDisjoint) == Present(130);
    assert DerivedTotal(100, 30, CacheUnknown).Absent?;
  }

  // The preserved NEGATIVE witness: the predecessor's two expectations are
  // mathematically false under the declared functions.
  lemma PredecessorExpectationsAreFalse() {
    var a := Row(0, Present(0), Logical, Reported);
    var b := Row(0, Present(10), Logical, Reported);
    var u := Row(1, Absent, Logical, Reported);
    var at := Row(0, Present(40), Attempt, Reported);
    assert IsKnown(a);
    assert IsKnown(b);
    assert !IsKnown(u);
    assert IsKnown(at);
    assert CountUnknown([at]) == 0;
    assert CountUnknown([u, at]) == 1;
    assert CountUnknown([b, u, at]) == 1;
    assert CountUnknown([a, b, u, at]) == 1;
    assert CountUnknown([a, b, u, at]) != 2;
    assert LogicalRows([at]) == [];
    assert LogicalRows([u, at]) == [u] + LogicalRows([at]);
    assert LogicalRows([b, u, at]) == [b] + LogicalRows([u, at]);
    assert LogicalRows([a, b, u, at]) == [a] + LogicalRows([b, u, at]);
    assert LogicalRows([a, b, u, at]) == [a, b, u];
    assert LogicalRows([a, b, u, at]) != [a, b];
  }
}
