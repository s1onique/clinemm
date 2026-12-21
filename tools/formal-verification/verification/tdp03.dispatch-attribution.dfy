// ACT-CLINEMM-TDP-03-C2-ACCOUNTING-INTEGRITY-AND-PRODUCTION-COMPOSITION-CLOSURE-01
//
// BOUNDED ABSTRACT CONTRACT for dispatch-bound inference attribution and
// conservation, CORRECTED (C2) for:
//   - R01 content conflict => the disputed quantity is AMBIGUOUS (not certified);
//   - R02 degraded identity coverage REFUSES a new certified unique binding;
//   - R03 source-certified revision ordering + finality guard;
//   - R05 closed accounting basis (an invalid basis is refused, never Logical);
//   - W2.1 the C1 attempt FALL-THROUGH is removed: a valid Attempt receipt
//     (present attemptId) NEVER touches the logical effective/seen state.
//
// PREDECESSOR NEGATIVE WITNESS: PredecessorAttemptFallthroughMismatch() proves
// that C1's fall-through let a valid Attempt receipt become the effective
// LOGICAL contribution; the corrected AdmitInto cannot.
//
// The abstraction is finite. The safe-integer ceiling, exact UTF-8 byte budgets,
// serialization, clocks and real producer truth remain executable TS obligations.

module Tdp03DispatchAttributionC2 {

  datatype Owner = Owned(item: string) | Ownerless | Unattributed

  datatype Key = Key(sessionId: string, taskId: string, epoch: int, runId: string, iteration: int, preparationRequestId: string)

  datatype Basis = Logical | Attempt | BasisInvalid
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
    SameScope(a, b) && a.runId == b.runId && a.iteration == b.iteration && a.preparationRequestId == b.preparationRequestId
  }

  datatype Receipt = Receipt(
    rid: string,
    revision: string,
    key: Key,
    basis: Basis,
    attemptId: Opt,
    input: Opt,
    semantics: Semantics,
    cacheBasis: CacheBasis,
    finality: Finality,
    revSemantics: RevSemantics,
    ordinal: Opt,
    orderCertified: bool
  )

  predicate SameIdRev(a: Receipt, b: Receipt) {
    a.rid == b.rid && a.revision == b.revision
  }

  predicate SameContent(a: Receipt, b: Receipt) {
    SameIdRev(a, b) && a.key == b.key && a.basis == b.basis && a.attemptId == b.attemptId &&
      a.input == b.input && a.semantics == b.semantics && a.cacheBasis == b.cacheBasis &&
      a.finality == b.finality && a.revSemantics == b.revSemantics &&
      a.ordinal == b.ordinal && a.orderCertified == b.orderCertified
  }

  function HasSeenContent(seen: seq<Receipt>, r: Receipt): bool {
    exists i :: 0 <= i < |seen| && SameContent(seen[i], r)
  }

  function HasIdRev(seen: seq<Receipt>, r: Receipt): bool {
    exists i :: 0 <= i < |seen| && SameIdRev(seen[i], r)
  }

  function OrderingCertified(a: Receipt, b: Receipt): bool {
    a.orderCertified && b.orderCertified && a.ordinal.Present? && b.ordinal.Present?
  }

  function OrderedUpdateAllowed(current: Receipt, incoming: Receipt): bool {
    OrderingCertified(current, incoming) && incoming.ordinal.value > current.ordinal.value
  }

  datatype Ledger = Ledger(
    key: Key,
    hasEffective: bool,
    effective: Receipt,
    ambiguous: bool,
    seen: seq<Receipt>,
    attempts: seq<Receipt>
  )

  function EmptyReceipt(k: Key): Receipt {
    Receipt("", "", k, Logical, Absent, Absent, SemanticsUnknown, CacheUnknown, FinalityUnknown, RevUnsupported, Absent, false)
  }

  function EmptyLedger(k: Key): Ledger {
    Ledger(k, false, EmptyReceipt(k), false, [], [])
  }

  function Contribution(l: Ledger): Opt {
    if l.ambiguous then Absent
    else if !l.hasEffective then Absent
    else if l.effective.semantics == SemanticsUnknown then Absent
    else l.effective.input
  }

  function SemanticsOf(l: Ledger): Semantics {
    if l.hasEffective then l.effective.semantics else SemanticsUnknown
  }

  datatype AdmissionClass =
    Applied | UpdateApplied | Duplicate | ConflictContentMismatch | ConflictMultipleLogical |
    UnsupportedRevisionSemantics | UnsupportedSemanticsBasis | UnsupportedBasis |
    UnsupportedAttemptIdentity | AttemptApplied | UnsupportedOverflow

  // W2.1 CORRECTED: an Attempt-basis receipt is handled on its OWN path and
  // NEVER mutates the logical effective / seen / ambiguous state.
  function AdmitAttempt(l: Ledger, r: Receipt): (Ledger, AdmissionClass) {
    if r.attemptId.Absent? then (l, UnsupportedAttemptIdentity)
    else (Ledger(l.key, l.hasEffective, l.effective, l.ambiguous, l.seen, l.attempts + [r]), AttemptApplied)
  }

  function AdmitLogical(l: Ledger, r: Receipt): (Ledger, AdmissionClass) {
    if HasSeenContent(l.seen, r) then (l, Duplicate)
    else if HasIdRev(l.seen, r) then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), ConflictContentMismatch)
    else if !l.hasEffective then
      (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), Applied)
    else if l.effective.rid != r.rid then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), ConflictMultipleLogical)
    else if l.ambiguous || r.revSemantics == RevUnsupported || l.effective.revSemantics == RevUnsupported || r.revSemantics != l.effective.revSemantics then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedRevisionSemantics)
    else if r.revSemantics == CumulativeReplacement then
      if l.effective.finality == Final && r.finality == Provisional then
        (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedRevisionSemantics)
      else if !OrderedUpdateAllowed(l.effective, r) then
        (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedRevisionSemantics)
      else
        (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), UpdateApplied)
    else if l.effective.semantics != r.semantics || l.effective.cacheBasis != r.cacheBasis then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), UnsupportedSemanticsBasis)
    else
      var summed := Receipt(r.rid, r.revision, r.key, Logical, Absent, SafeAdd(l.effective.input, r.input), r.semantics, r.cacheBasis, r.finality, r.revSemantics, r.ordinal, r.orderCertified);
      if Overflowed(l.effective.input, r.input) then
        (Ledger(l.key, l.hasEffective, l.effective, true, l.seen + [r], l.attempts), UnsupportedOverflow)
      else
        (Ledger(l.key, true, summed, l.ambiguous, l.seen + [r], l.attempts), UpdateApplied)
  }

  // The ONE admission transition: BasisInvalid and Attempt are routed AWAY from
  // the logical path (R05 + W2.1).
  function AdmitInto(l: Ledger, r: Receipt): (Ledger, AdmissionClass) {
    if r.basis == BasisInvalid then (l, UnsupportedBasis)
    else if r.basis == Attempt then AdmitAttempt(l, r)
    else AdmitLogical(l, r)
  }

  // PREDECESSOR (C1) admission, faithfully preserving its attempt FALL-THROUGH:
  // a valid Attempt receipt with a present attemptId falls through to the
  // logical branches and can become the effective logical receipt.
  function PredecessorAdmitInto(l: Ledger, r: Receipt): (Ledger, AdmissionClass) {
    if r.basis == Attempt && r.attemptId.Absent? then (l, UnsupportedAttemptIdentity)
    else if HasSeenContent(l.seen, r) then (l, Duplicate)
    else if HasIdRev(l.seen, r) then (l, ConflictContentMismatch)
    else if !l.hasEffective then
      (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), Applied)
    else if l.effective.rid != r.rid then
      (Ledger(l.key, l.hasEffective, l.effective, true, l.seen, l.attempts), ConflictMultipleLogical)
    else if r.revSemantics == CumulativeReplacement then
      (Ledger(l.key, true, r, l.ambiguous, l.seen + [r], l.attempts), UpdateApplied)
    else
      (l, UnsupportedOverflow)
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

  // I02 + R02: dispatch scope is enforced and a degraded identity store REFUSES
  // to certify a new unique binding (a forgotten identity cannot be revived).
  function Dispatch(s: State, b: Binding): State {
    if !SameScope(b.key, s.scope) then s
    else if HasBinding(s.entries, b.key) then s
    else if b.key in s.tombstones then s
    else if s.coverageDegraded then s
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

  function KnownVal(r: Row): nat { if r.input.Present? then r.input.value else 0 }
  function IsKnown(r: Row): bool { r.input.Present? }

  function CountKnown(rs: seq<Row>): nat {
    if rs == [] then 0 else (if IsKnown(rs[0]) then 1 else 0) + CountKnown(rs[1..])
  }

  function CountUnknown(rs: seq<Row>): nat {
    if rs == [] then 0 else (if IsKnown(rs[0]) then 0 else 1) + CountUnknown(rs[1..])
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

  // R04 — current retained attempts (a projection of live entries, NOT a
  // lifetime counter).
  function AttemptsIn(es: seq<Entry>): nat {
    if es == [] then 0 else |es[0].ledger.attempts| + AttemptsIn(es[1..])
  }

  // ---------------------------------------------------------------- lemmas

  lemma KnownZeroIsKnown(b: nat)
    ensures IsKnown(Row(b, Present(0), Logical, Reported))
  { }

  // I05 — known and unknown partition the eligible population.
  lemma KnownUnknownPartition(rs: seq<Row>)
    ensures CountKnown(rs) + CountUnknown(rs) == |rs|
    decreases |rs|
  {
    if rs != [] { KnownUnknownPartition(rs[1..]); }
  }

  // I07 — reported, estimated and unknown-semantics rows partition the total.
  lemma SemanticsPartition(rs: seq<Row>)
    ensures KnownTotal(ReportedRows(rs)) + KnownTotal(EstimatedRows(rs)) +
      KnownTotal(UnknownSemanticsRows(rs)) == KnownTotal(rs)
    decreases |rs|
  {
    if rs != [] { SemanticsPartition(rs[1..]); }
  }

  // I06 conservation over disjoint owner buckets.
  lemma BucketCons(r: Row, rest: seq<Row>, b: nat)
    ensures BucketN([r] + rest, b) == (if r.bucket == b then KnownVal(r) else 0) + BucketN(rest, b)
  { }

  lemma SumBucketsEmpty(n: nat)
    ensures SumBucketsN([], n) == 0
    decreases n
  {
    if n != 0 { SumBucketsEmpty(n - 1); }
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
      if r.bucket == n - 1 { SumBucketsIgnored(r, rest, n - 1); }
      else { SumBucketsCons(r, rest, n - 1); }
    }
  }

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
    if rs != [] { CoverageAndOmission(rs[1..], p); }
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
    if SameScope(r.key, s.scope) { BindingsOfAdmitEntries(s.entries, r); }
  }

  // I02 — a foreign-scope receipt changes NOTHING in the state.
  lemma ScopedReceiptAdmission(s: State, r: Receipt)
    requires !SameScope(r.key, s.scope)
    ensures AdmitState(s, r) == s
  { }

  // I02 — a foreign-scope DISPATCH changes NOTHING (dispatch scope enforced).
  lemma ScopedDispatchRefused(s: State, b: Binding)
    requires !SameScope(b.key, s.scope)
    ensures Dispatch(s, b) == s
  { }

  // I02 — an unmatched (same-scope, unknown full key) receipt changes nothing.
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

  // W2.1 — an Attempt-basis receipt NEVER mutates the logical effective state.
  lemma AttemptIsolation(l: Ledger, r: Receipt)
    requires r.basis == Attempt
    ensures AdmitInto(l, r).0.hasEffective == l.hasEffective
    ensures AdmitInto(l, r).0.effective == l.effective
    ensures AdmitInto(l, r).0.ambiguous == l.ambiguous
    ensures AdmitInto(l, r).0.seen == l.seen
    ensures AdmitInto(l, r).0.key == l.key
    ensures Contribution(AdmitInto(l, r).0) == Contribution(l)
  { }

  // R05 — an invalid accounting basis cannot create a logical contribution.
  lemma InvalidBasisRefused(l: Ledger, r: Receipt)
    requires r.basis == BasisInvalid
    ensures AdmitInto(l, r) == (l, UnsupportedBasis)
    ensures Contribution(AdmitInto(l, r).0) == Contribution(l)
  { }

  lemma SameContentReflexive(a: Receipt)
    ensures SameContent(a, a)
  { }

  // I03 — a content conflict marks the invocation AMBIGUOUS: the disputed
  // quantity is NOT certified as an exact known subtotal.
  lemma ConflictMakesAmbiguous(l: Ledger, r: Receipt)
    requires r.basis == Logical
    requires !HasSeenContent(l.seen, r) && HasIdRev(l.seen, r)
    ensures AdmitInto(l, r).1 == ConflictContentMismatch
    ensures AdmitInto(l, r).0.ambiguous
    ensures Contribution(AdmitInto(l, r).0) == Absent
  { }

  // I03 — identical canonical replay is idempotent for accounting.
  lemma DuplicateReplayIdempotent(l: Ledger, r: Receipt)
    requires r.basis == Logical
    requires HasSeenContent(l.seen, r)
    ensures AdmitInto(l, r) == (l, Duplicate)
    ensures Contribution(AdmitInto(l, r).0) == Contribution(l)
  { }

  // I03 — only a source-certified ORDERED update changes the effective receipt.
  lemma OrderedUpdateApplied(l: Ledger, r: Receipt)
    requires r.basis == Logical
    requires !HasSeenContent(l.seen, r) && !HasIdRev(l.seen, r)
    requires l.hasEffective && !l.ambiguous && l.effective.rid == r.rid
    requires r.revSemantics == CumulativeReplacement && l.effective.revSemantics == CumulativeReplacement
    requires !(l.effective.finality == Final && r.finality == Provisional)
    requires OrderedUpdateAllowed(l.effective, r)
    ensures AdmitInto(l, r).1 == UpdateApplied
    ensures AdmitInto(l, r).0.effective == r
  { }

  // I03 — an UNORDERED (or older) update cannot masquerade as authoritative.
  lemma UnorderedUpdateRefused(l: Ledger, r: Receipt)
    requires r.basis == Logical
    requires !HasSeenContent(l.seen, r) && !HasIdRev(l.seen, r)
    requires l.hasEffective && !l.ambiguous && l.effective.rid == r.rid
    requires r.revSemantics == CumulativeReplacement && l.effective.revSemantics == CumulativeReplacement
    requires !(l.effective.finality == Final && r.finality == Provisional)
    requires !OrderedUpdateAllowed(l.effective, r)
    ensures AdmitInto(l, r).1 == UnsupportedRevisionSemantics
    ensures AdmitInto(l, r).0.ambiguous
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

  // I01 — the dispatch transition adds at most ONE binding and never rebinds.
  lemma DispatchCreatesAtMostOneBinding(s: State, b: Binding)
    ensures BindingsOf(Dispatch(s, b).entries) == BindingsOf(s.entries) ||
      BindingsOf(Dispatch(s, b).entries) == BindingsOf(s.entries) + [b]
  {
    if SameScope(b.key, s.scope) && !HasBinding(s.entries, b.key) && !(b.key in s.tombstones) && !s.coverageDegraded {
      BindingsOfAppend(s.entries, Entry(b, EmptyLedger(b.key)));
    }
  }

  // I08 — a replay of an EVICTED identity is refused.
  lemma EvictedReplayRefused(s: State, b: Binding)
    requires b.key in s.tombstones
    ensures Dispatch(s, b) == s
  { }

  // I08/R02 — a degraded identity store refuses to certify a new unique
  // binding (an oblivious replay cannot regain certified uniqueness).
  lemma DegradedIdentityRefusesCertification(s: State, b: Binding)
    requires s.coverageDegraded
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

  // W2.1 NEGATIVE WITNESS — the C1 attempt fall-through made a valid Attempt
  // receipt (present attemptId) the effective LOGICAL contribution. The
  // corrected AdmitInto cannot.
  lemma PredecessorAttemptFallthroughMismatch() {
    var k := Key("s", "t", 0, "r", 1, "p");
    var l0 := EmptyLedger(k);
    var att := Receipt("att", "1", k, Attempt, Present(3), Present(500), Reported,
      CacheInclusive, Final, CumulativeReplacement, Absent, false);
    // Predecessor: the attempt falls through and becomes the effective logical row.
    var pred := PredecessorAdmitInto(l0, att);
    assert pred.1 == Applied;
    assert pred.0.hasEffective;
    assert pred.0.effective == att;
    assert Contribution(pred.0) == Present(500);
    // Corrected: the attempt is isolated on its own path.
    var corr := AdmitInto(l0, att);
    assert corr.1 == AttemptApplied;
    assert !corr.0.hasEffective;
    assert Contribution(corr.0) == Absent;
    assert |corr.0.attempts| == 1;
    assert AttemptsIn([Entry(Binding(k, 1, true, Owned("A"), Verified), corr.0)]) == 1;
  }

  // Attempt-first then logical: the attempt does not pre-empt the logical row.
  lemma NonVacuousAttemptBeforeLogical() {
    var k := Key("s", "t", 0, "r", 1, "p");
    var att := Receipt("att", "1", k, Attempt, Present(3), Present(500), Reported,
      CacheInclusive, Final, CumulativeReplacement, Absent, false);
    var a1 := AdmitInto(EmptyLedger(k), att);
    assert a1.1 == AttemptApplied;
    assert !a1.0.hasEffective;
    var log := Receipt("rcpt", "1", k, Logical, Absent, Present(10), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    var a2 := AdmitInto(a1.0, log);
    assert a2.1 == Applied;
    assert Contribution(a2.0) == Present(10);
    assert a2.0.hasEffective;
  }

  // R05 — an invalid basis cannot create a logical contribution, even when the
  // receipt otherwise looks complete.
  lemma NonVacuousInvalidBasisRefused() {
    var k := Key("s", "t", 0, "r", 1, "p");
    var bad := Receipt("rcpt", "1", k, BasisInvalid, Absent, Present(10), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    var res := AdmitInto(EmptyLedger(k), bad);
    assert res.1 == UnsupportedBasis;
    assert !res.0.hasEffective;
    assert Contribution(res.0) == Absent;
  }

  // R01 — a content conflict makes the disputed quantity ambiguous (unknown).
  lemma NonVacuousConflictBecomesAmbiguous() {
    var k := Key("s", "t", 0, "r", 1, "p");
    var r1 := Receipt("rcpt", "1", k, Logical, Absent, Present(10), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    var a1 := AdmitInto(EmptyLedger(k), r1);
    assert a1.1 == Applied;
    assert a1.0.seen == [r1];
    assert Contribution(a1.0) == Present(10);
    var rConflict := Receipt("rcpt", "1", k, Logical, Absent, Present(11), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    assert SameIdRev(r1, rConflict);
    assert !SameContent(r1, rConflict);
    assert |a1.0.seen| == 1;
    assert SameIdRev(a1.0.seen[0], rConflict);
    assert HasIdRev(a1.0.seen, rConflict);
    assert !HasSeenContent(a1.0.seen, rConflict);
    var cf := AdmitInto(a1.0, rConflict);
    assert cf.1 == ConflictContentMismatch;
    assert cf.0.ambiguous;
    assert Contribution(cf.0) == Absent;
    // known replay is still idempotent
    SameContentReflexive(r1);
    assert SameContent(a1.0.seen[0], r1);
    assert HasSeenContent(a1.0.seen, r1);
    var dup := AdmitInto(a1.0, r1);
    assert dup.1 == Duplicate;
    assert Contribution(dup.0) == Present(10);
  }

  // R03 — ordered update accepted; unordered/older refused.
  lemma NonVacuousOrderingGuards() {
    var k := Key("s", "t", 0, "r", 1, "p");
    var r1 := Receipt("rcpt", "1", k, Logical, Absent, Present(10), Reported,
      CacheInclusive, Provisional, CumulativeReplacement, Present(1), true);
    var a1 := AdmitInto(EmptyLedger(k), r1);
    assert a1.1 == Applied;
    var r2 := Receipt("rcpt", "2", k, Logical, Absent, Present(30), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(2), true);
    var up := AdmitInto(a1.0, r2);
    assert up.1 == UpdateApplied;
    assert Contribution(up.0) == Present(30);
    // an OLDER revision (ordinal 1) is refused and keeps the certified value
    var rOld := Receipt("rcpt", "3", k, Logical, Absent, Present(20), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    var rej := AdmitInto(up.0, rOld);
    assert rej.1 == UnsupportedRevisionSemantics;
    // an UNCERTIFIED order (no certification) is refused
    var rUncert := Receipt("rcpt", "4", k, Logical, Absent, Present(20), Reported,
      CacheInclusive, Final, CumulativeReplacement, Absent, false);
    var rejU := AdmitInto(up.0, rUncert);
    assert rejU.1 == UnsupportedRevisionSemantics;
  }

  // R02/I08 — degraded identity store refuses a new binding; retained verified
  // binding stays; evicted replay refused.
  lemma NonVacuousDegradedRefusal() {
    var kA := Key("s", "t", 0, "r", 1, "req-1");
    var kB := Key("s", "t", 0, "r", 1, "req-2");
    var s0 := Dispatch(State(kA, [], [], false, [], []), Binding(kA, 1, true, Owned("A"), Verified));
    assert s0.entries == [Entry(Binding(kA, 1, true, Owned("A"), Verified), EmptyLedger(kA))];
    assert |s0.entries| == 1;
    assert SameKey(s0.entries[0].binding.key, kA);
    assert HasBinding(s0.entries, kA);
    // evict kA -> tombstone, then degrade coverage
    var s1 := Evict(s0, kA);
    assert s1.tombstones == [kA];
    assert kA in s1.tombstones;
    assert s1.entries == [];
    assert AttemptsIn(s1.entries) == 0;
    var sDeg := State(s1.scope, s1.entries, s1.tombstones, true, s1.selections, s1.completions);
    // a new (or replayed) capture under a degraded store is refused
    assert Dispatch(sDeg, Binding(kB, 2, true, Owned("B"), Verified)) == sDeg;
    assert Dispatch(sDeg, Binding(kA, 1, true, Owned("B"), Verified)) == sDeg;
    assert |sDeg.entries| == 0;
  }

  // I06/I05/I07 — reachable metric partition over LOGICAL rows only.
  lemma NonVacuousMetricPartition() {
    var a := Row(0, Present(0), Logical, Reported);
    var b := Row(0, Present(10), Logical, Reported);
    var u := Row(1, Absent, Logical, Reported);
    var at := Row(0, Present(40), Attempt, Reported);
    assert IsKnown(a);
    assert IsKnown(b);
    assert !IsKnown(u);
    assert LogicalRows([at]) == [];
    assert LogicalRows([u, at]) == [u] + LogicalRows([at]);
    assert LogicalRows([b, u, at]) == [b] + LogicalRows([u, at]);
    assert LogicalRows([a, b, u, at]) == [a] + LogicalRows([b, u, at]);
    assert LogicalRows([a, b, u, at]) == [a, b, u];
    assert CountUnknown([at]) == 0;
    assert CountUnknown([u]) == 1;
    assert CountUnknown([a]) == 0;
    assert CountUnknown([b]) == 0;
    assert CountUnknown([u, at]) == 1;
    assert CountUnknown([b, u, at]) == 1;
    assert CountUnknown([a, b, u, at]) == 1;
    assert CountKnown([a]) == 1;
    assert CountKnown([b]) == 1;
    assert CountKnown([u]) == 0;
    assert CountKnown([at]) == 1;
    assert CountKnown([a, b]) == 2;
    assert CountKnown([a, b, u]) == 2;
    assert CountKnown([u, at]) == 1;
    assert CountKnown([b, u, at]) == 2;
    assert CountKnown([a, b, u, at]) == 3;
    assert CountUnknown([a, b, u]) == 1;
    assert CountKnown([a, b, u]) == 2;
    KnownUnknownPartition([a, b, u, at]);
    SemanticsPartition([a, b, u, at]);
    assert CountKnown(LogicalRows([a, b, u, at])) + CountUnknown(LogicalRows([a, b, u, at])) == 3;
    assert KnownVal(a) == 0;
    assert KnownVal(b) == 10;
    assert KnownTotal([u]) == 0;
    assert KnownTotal([b]) == 10;
    assert KnownTotal([a, b]) == 10;
    assert KnownTotal([a, b, u]) == 10;
    assert DerivedTotal(100, 30, CacheInclusive) == Present(100);
    assert DerivedTotal(100, 30, CacheDisjoint) == Present(130);
    assert DerivedTotal(100, 30, CacheUnknown).Absent?;
  }

  // The C1 predecessor metric expectations were false; preserved as the
  // predecessor negative witness.
  lemma PredecessorMetricExpectationsAreFalse() {
    var a := Row(0, Present(0), Logical, Reported);
    var b := Row(0, Present(10), Logical, Reported);
    var u := Row(1, Absent, Logical, Reported);
    var at := Row(0, Present(40), Attempt, Reported);
    assert LogicalRows([at]) == [];
    assert LogicalRows([u, at]) == [u] + LogicalRows([at]);
    assert LogicalRows([b, u, at]) == [b] + LogicalRows([u, at]);
    assert LogicalRows([a, b, u, at]) == [a] + LogicalRows([b, u, at]);
    assert CountUnknown([at]) == 0;
    assert CountUnknown([u, at]) == 1;
    assert CountUnknown([b, u, at]) == 1;
    assert CountUnknown([a, b, u, at]) == 1;
    assert CountUnknown([a, b, u, at]) != 2;
    assert LogicalRows([a, b, u, at]) == [a, b, u];
    assert LogicalRows([a, b, u, at]) != [a, b];
  }

  // R04 — eviction drops retained attempt entries; a lifetime counter is a
  // separate projection, so the retained population is the live map only.
  lemma NonVacuousRetainedAttemptCount() {
    var kA := Key("s", "t", 0, "r", 1, "req-1");
    var kB := Key("s", "t", 0, "r", 1, "req-2");
    var att := Receipt("att", "1", kA, Attempt, Present(1), Present(40), Reported,
      CacheInclusive, Final, CumulativeReplacement, Absent, false);
    var led := AdmitInto(EmptyLedger(kA), att).0;
    var eA := Entry(Binding(kA, 1, true, Owned("A"), Verified), led);
    assert AttemptsIn([eA]) == 1;
    // an eviction by another invocation drops the retained attempt count to 0
    var s0 := State(kA, [eA], [], false, [], []);
    var s1 := Dispatch(s0, Binding(kB, 2, true, Owned("B"), Verified));
    assert |s1.entries| == 2;
    var s2 := Evict(s1, kA);
    assert AttemptsIn(s2.entries) == 0;
  }

  // A reachable A -> B binding transition: dispatch frozen under A, later
  // selection of B and completion never relabel the dispatch owner.
  lemma NonVacuousBindingTransition() {
    var kA := Key("s", "t", 0, "r", 1, "req-1");
    var s0 := Dispatch(
      State(kA, [], [], false, [], []),
      Binding(kA, 1, true, Owned("A"), Verified));
    var rA := Receipt("r-a", "1", kA, Logical, Absent, Present(120), Reported,
      CacheInclusive, Final, CumulativeReplacement, Present(1), true);
    var lAdmit := AdmitInto(EmptyLedger(kA), rA);
    assert lAdmit.1 == Applied;
    var s1 := AdmitState(s0, rA);
    assert |s1.entries| == 1;
    assert Contribution(s1.entries[0].ledger) == Present(120);
    var s2 := Select(s1, ["B"]);
    var s3 := Complete(s2, kA);
    assert BindingsOf(s3.entries) == BindingsOf(s0.entries);
    assert s3.entries[0].binding.owner == Owned("A");
    assert s3.entries[0].binding.revision == 1;
  }

  // ------------------------------------------------------------------------
  // ACT-CLINEMM-TDP-03-C5 — BOUNDED ATTEMPT-BASIS ECONOMICS (A1–A5)
  // ------------------------------------------------------------------------
  //
  // The abstract domain is extended with the PHYSICAL ATTEMPT population the
  // projection represents. The logical-basis semantics above are unchanged;
  // the attempt basis is DISJOINT from it and never folded into it.

  // A1 — one physical attempt, identified by its own attempt identity, with its
  // certified metric value and its ORIGINAL owner bucket.
  datatype PhysicalAttempt = PhysicalAttempt(attemptId: string, bucket: nat, input: Opt)

  function {:fuel 8} AttemptExists(rs: seq<PhysicalAttempt>, id: string): bool {
    exists i :: 0 <= i < |rs| && rs[i].attemptId == id
  }

  // A1 — a completion ALONE cannot extend the population: the only way an
  // attempt enters the certified population is as a CERTIFIED Attempt value.
  function AddAttempt(rs: seq<PhysicalAttempt>, a: PhysicalAttempt): seq<PhysicalAttempt> {
    if AttemptExists(rs, a.attemptId) then rs else rs + [a]
  }

  // A2 — the SAME source receipt replay (same attempt identity) is IDEMPOTENT:
  // arrival time never decides equality and the population is unchanged.
  lemma AttemptReplayIdempotent(rs: seq<PhysicalAttempt>, a: PhysicalAttempt)
    requires AttemptExists(rs, a.attemptId)
    ensures AddAttempt(rs, a) == rs
    ensures |AddAttempt(rs, a)| == |rs|
  { }

  // A2 — a NEW certified attempt identity adds exactly ONE attempt.
  lemma NewAttemptAddsOne(rs: seq<PhysicalAttempt>, a: PhysicalAttempt)
    requires !AttemptExists(rs, a.attemptId)
    ensures |AddAttempt(rs, a)| == |rs| + 1
  { }

  function HasKnown(a: PhysicalAttempt): bool { a.input.Present? }

  function {:fuel 8} AttemptTotal(rs: seq<PhysicalAttempt>): nat {
    if rs == [] then 0
    else (if HasKnown(rs[0]) then rs[0].input.value else 0) + AttemptTotal(rs[1..])
  }

  function {:fuel 8} AttemptKnownCount(rs: seq<PhysicalAttempt>): nat {
    if rs == [] then 0 else (if HasKnown(rs[0]) then 1 else 0) + AttemptKnownCount(rs[1..])
  }

  function {:fuel 8} AttemptUnknownCount(rs: seq<PhysicalAttempt>): nat {
    if rs == [] then 0 else (if HasKnown(rs[0]) then 0 else 1) + AttemptUnknownCount(rs[1..])
  }

  function {:fuel 8} AttemptBucket(rs: seq<PhysicalAttempt>, b: nat): nat {
    if rs == [] then 0
    else
      (if rs[0].bucket == b && HasKnown(rs[0]) then rs[0].input.value else 0) + AttemptBucket(rs[1..], b)
  }

  // A3 — known and unknown PARTITION the represented attempt population.
  lemma AttemptPartition(rs: seq<PhysicalAttempt>)
    ensures AttemptKnownCount(rs) + AttemptUnknownCount(rs) == |rs|
    decreases |rs|
  {
    if rs != [] { AttemptPartition(rs[1..]); }
  }

  // A4 — the mathematical known SUBTOTAL equals the sum over the DISJOINT owner
  // buckets (the owner classes partition the same population).
  lemma AttemptBucketCons(a: PhysicalAttempt, rest: seq<PhysicalAttempt>, b: nat)
    ensures AttemptBucket([a] + rest, b) ==
      (if a.bucket == b && HasKnown(a) then a.input.value else 0) + AttemptBucket(rest, b)
  { }

  lemma AttemptSumThree(rs: seq<PhysicalAttempt>)
    requires forall i :: 0 <= i < |rs| ==> rs[i].bucket < 3
    ensures AttemptBucket(rs, 0) + AttemptBucket(rs, 1) + AttemptBucket(rs, 2) == AttemptTotal(rs)
    decreases |rs|
  {
    if rs != [] {
      var rest := rs[1..];
      assert forall i :: 0 <= i < |rest| ==> rest[i].bucket < 3;
      AttemptSumThree(rest);
      var w: nat := (if HasKnown(rs[0]) then rs[0].input.value else 0);
      if rs[0].bucket == 0 {
        AttemptBucketCons(rs[0], rest, 0);
        AttemptBucketCons(rs[0], rest, 1);
        AttemptBucketCons(rs[0], rest, 2);
        assert AttemptBucket(rs, 0) == w + AttemptBucket(rest, 0);
      } else if rs[0].bucket == 1 {
        AttemptBucketCons(rs[0], rest, 0);
        AttemptBucketCons(rs[0], rest, 1);
        AttemptBucketCons(rs[0], rest, 2);
        assert AttemptBucket(rs, 1) == w + AttemptBucket(rest, 1);
      } else {
        AttemptBucketCons(rs[0], rest, 0);
        AttemptBucketCons(rs[0], rest, 1);
        AttemptBucketCons(rs[0], rest, 2);
        assert AttemptBucket(rs, 2) == w + AttemptBucket(rest, 2);
      }
      assert AttemptTotal(rs) == w + AttemptTotal(rest);
    }
  }

  // A5 — NON-VACUITY. Equal receipt COUNTS do not imply equal ECONOMICS; a
  // known zero is a value; an unknown is not zero; a disputed/removed attempt
  // REMOVES (never invents) a known amount; a retry under the same logical
  // identity is a distinct physical attempt.
  lemma NonVacuousAttemptEconomics() {
    var a := PhysicalAttempt("at-1", 0, Present(10));
    var b := PhysicalAttempt("at-2", 0, Present(100));
    var z := PhysicalAttempt("at-z", 1, Present(0));
    var u := PhysicalAttempt("at-u", 2, Absent);
    // non-empty population with DISTINGUISHABLE economics (10 vs 100)
    assert AttemptTotal([a]) == 10;
    assert AttemptTotal([b]) == 100;
    assert AttemptTotal([a]) != AttemptTotal([b]);
    // the SAME cardinality and the SAME known count, different economics
    assert |[a]| == |[b]|;
    assert AttemptKnownCount([a]) == AttemptKnownCount([b]);
    assert AttemptKnownCount([a]) == 1;
    // a known ZERO is a known value; an UNKNOWN is counted unknown, not zero
    assert HasKnown(z);
    assert AttemptTotal([z]) == 0;
    assert AttemptKnownCount([z]) == 1;
    assert !HasKnown(u);
    assert AttemptUnknownCount([u]) == 1;
    assert AttemptKnownCount([u]) == 0;
    assert AttemptTotal([u]) == 0;
    // A1/A2 — the same attempt identity replay is idempotent; a new attempt adds one
    assert [a, b][1].attemptId == "at-2";
    AttemptReplayIdempotent([a, b], b);
    assert |AddAttempt([a, b], b)| == 2;
    NewAttemptAddsOne([a, b], PhysicalAttempt("at-3", 0, Present(5)));
    assert |AddAttempt([a, b], PhysicalAttempt("at-3", 0, Present(5)))| == 3;
    // A3 — the partition holds over a mixed population
    AttemptPartition([a, b, z, u]);
    assert AttemptKnownCount([a, b, z, u]) == 3;
    assert AttemptUnknownCount([a, b, z, u]) == 1;
    assert AttemptKnownCount([a, b, z, u]) + AttemptUnknownCount([a, b, z, u]) == |[a, b, z, u]|;
    // A4 — the known subtotal conserves over the disjoint owner buckets
    assert AttemptTotal([a, b, z, u]) == 110;
    assert AttemptBucket([a, b, z, u], 0) == 110;
    assert AttemptBucket([a, b, z, u], 1) == 0;
    assert AttemptBucket([a, b, z, u], 2) == 0;
    AttemptSumThree([a, b, z, u]);
    assert AttemptBucket([a, b, z, u], 0) + AttemptBucket([a, b, z, u], 1) +
      AttemptBucket([a, b, z, u], 2) == AttemptTotal([a, b, z, u]);
    // RETRY under the same logical identity: two distinct attempts, two rows
    assert |[a, b]| == 2;
    assert AttemptTotal([a, b]) == 110;
    // REMOVAL (dispute/eviction) REMOVES a known amount, never invents one
    assert AttemptTotal([a, u]) == 10;
    assert AttemptTotal([u]) == 0;
    assert AttemptTotal([a, b]) - AttemptTotal([a]) == 100;
  }
  // ============================================================
  // ACT-CLINEMM-TDP-03-C6 — P1–P4: submission-authoritative attempt
  // population and scope-safe capture.
  //
  // The C5 AddAttempt above accepted an ALREADY-CERTIFIED value and ignored a
  // repeated identity, so it did not establish the submission-to-receipt
  // boundary or conflict semantics. This subset makes the SUBMISSION the
  // population denominator and SEPARATES the receipt transition from it.
  // ============================================================

  // P1 — one certified PHYSICAL SUBMISSION: full-scope unique attempt identity,
  // immutable original logical owner bucket + dispatch revision (Opt).
  datatype Submission = Submission(attemptId: string, scope: Key, bucket: nat, revision: Opt)

  // P2 — one receipt observation for a certified submission. A receipt ALONE
  // never creates a submission; it attaches a value or disputes an existing one.
  datatype ReceiptC6 = ReceiptC6(attemptId: string, scope: Key, input: Opt, disputed: bool)

  datatype CertifyResult = CertifyCertified | CertifyDuplicate | CertifyCrossScope

  function {:fuel 16} SubmissionExists(subs: seq<Submission>, id: string): bool {
    exists i :: 0 <= i < |subs| && subs[i].attemptId == id
  }

  // P1 — certify a submission ONLY for the authoritative scope, ONCE per
  // physical attempt identity. A duplicate or cross-scope submission changes
  // nothing; a completion can never reach this transition.
  function CertifySubmission(scope: Key, subs: seq<Submission>, s: Submission): (seq<Submission>, CertifyResult) {
    if s.scope != scope then (subs, CertifyCrossScope)
    else if SubmissionExists(subs, s.attemptId) then (subs, CertifyDuplicate)
    else (subs + [s], CertifyCertified)
  }

  lemma CertifyGrowsAtMostOne(scope: Key, subs: seq<Submission>, s: Submission)
    ensures
      |CertifySubmission(scope, subs, s).0| == |subs| ||
      |CertifySubmission(scope, subs, s).0| == |subs| + 1
  { }

  lemma CertifyDuplicateUnchanged(scope: Key, subs: seq<Submission>, s: Submission)
    requires s.scope == scope && SubmissionExists(subs, s.attemptId)
    ensures CertifySubmission(scope, subs, s).0 == subs
    ensures CertifySubmission(scope, subs, s).1 == CertifyDuplicate
  { }

  lemma CertifyCrossScopeRefused(scope: Key, subs: seq<Submission>, s: Submission)
    requires s.scope != scope
    ensures CertifySubmission(scope, subs, s).0 == subs
    ensures CertifySubmission(scope, subs, s).1 == CertifyCrossScope
  { }

  // P2 — the VALUE population keyed by attempt identity. Disputed removes the
  // known contribution but keeps the certified submission in the population.
  datatype Val = Val(attemptId: string, input: Opt, disputed: bool)

  function {:fuel 32} ValExists(vals: seq<Val>, id: string): bool {
    exists i :: 0 <= i < |vals| && vals[i].attemptId == id
  }

  function {:fuel 32} ValInput(vals: seq<Val>, id: string): Opt {
    if vals == [] then Absent
    else if vals[0].attemptId == id then vals[0].input
    else ValInput(vals[1..], id)
  }

  function {:fuel 32} ValDisputed(vals: seq<Val>, id: string): bool {
    if vals == [] then false
    else if vals[0].attemptId == id then vals[0].disputed
    else ValDisputed(vals[1..], id)
  }

  function {:fuel 32} SetDisputed(vals: seq<Val>, id: string): seq<Val> {
    if vals == [] then []
    else if vals[0].attemptId == id then [Val(vals[0].attemptId, vals[0].input, true)] + vals[1..]
    else [vals[0]] + SetDisputed(vals[1..], id)
  }

  datatype ReceiptResult =
    ReceiptApplied | ReceiptDuplicate | ReceiptConflict | ReceiptUnsubmitted | ReceiptCrossScope

  // P2 — apply a receipt to the certified SUBMISSION population. It NEVER creates
  // a submission: an unsubmitted or cross-scope receipt leaves the population
  // and values unchanged. A conflicting re-observation DISPUTES the value.
  function {:fuel 32} ApplyReceipt(
    scope: Key,
    subs: seq<Submission>,
    vals: seq<Val>,
    r: ReceiptC6
  ): (seq<Val>, ReceiptResult) {
    if r.scope != scope then (vals, ReceiptCrossScope)
    else if !SubmissionExists(subs, r.attemptId) then (vals, ReceiptUnsubmitted)
    else if ValExists(vals, r.attemptId) then
      if ValInput(vals, r.attemptId) == r.input && ValDisputed(vals, r.attemptId) == r.disputed then
        (vals, ReceiptDuplicate)
      else
        (SetDisputed(vals, r.attemptId), ReceiptConflict)
    else
      (vals + [Val(r.attemptId, r.input, r.disputed)], ReceiptApplied)
  }

  // P1 — a receipt transition NEVER changes the certified submission population;
  // an uncertified or cross-scope receipt leaves the values unchanged.
  lemma ReceiptUnsubmittedLeavesVals(scope: Key, subs: seq<Submission>, vals: seq<Val>, r: ReceiptC6)
    requires r.scope == scope && !SubmissionExists(subs, r.attemptId)
    ensures ApplyReceipt(scope, subs, vals, r).0 == vals
    ensures ApplyReceipt(scope, subs, vals, r).1 == ReceiptUnsubmitted
  { }

  lemma ReceiptCrossScopeLeavesVals(scope: Key, subs: seq<Submission>, vals: seq<Val>, r: ReceiptC6)
    requires r.scope != scope
    ensures ApplyReceipt(scope, subs, vals, r).0 == vals
    ensures ApplyReceipt(scope, subs, vals, r).1 == ReceiptCrossScope
  { }

  // P3 — the EFFECTIVE known predicate over the value population: not disputed
  // and a present value. An absent value or a dispute is UNKNOWN (never zero).
  function {:fuel 32} EffKnown(vals: seq<Val>, id: string): bool {
    !ValDisputed(vals, id) && ValInput(vals, id).Present?
  }

  function {:fuel 32} C6KnownCount(subs: seq<Submission>, vals: seq<Val>): nat {
    if subs == [] then 0
    else (if EffKnown(vals, subs[0].attemptId) then 1 else 0) + C6KnownCount(subs[1..], vals)
  }

  function {:fuel 32} C6UnknownCount(subs: seq<Submission>, vals: seq<Val>): nat {
    if subs == [] then 0
    else (if EffKnown(vals, subs[0].attemptId) then 0 else 1) + C6UnknownCount(subs[1..], vals)
  }

  function {:fuel 32} C6Total(subs: seq<Submission>, vals: seq<Val>): nat {
    if subs == [] then 0
    else
      (if EffKnown(vals, subs[0].attemptId) then ValInput(vals, subs[0].attemptId).value else 0) +
        C6Total(subs[1..], vals)
  }

  function {:fuel 32} C6Bucket(subs: seq<Submission>, vals: seq<Val>, b: nat): nat {
    if subs == [] then 0
    else
      (if subs[0].bucket == b && EffKnown(vals, subs[0].attemptId) then
          ValInput(vals, subs[0].attemptId).value
        else 0) + C6Bucket(subs[1..], vals, b)
  }

  // P3 — known + unknown PARTITION the represented certified submission
  // population (the denominator is the certified submissions, never receipts).
  lemma C6Partition(subs: seq<Submission>, vals: seq<Val>)
    ensures C6KnownCount(subs, vals) + C6UnknownCount(subs, vals) == |subs|
    decreases |subs|
  {
    if subs != [] { C6Partition(subs[1..], vals); }
  }

  lemma C6BucketCons(s: Submission, rest: seq<Submission>, vals: seq<Val>, b: nat)
    ensures C6Bucket([s] + rest, vals, b) ==
      (if s.bucket == b && EffKnown(vals, s.attemptId) then ValInput(vals, s.attemptId).value else 0) +
        C6Bucket(rest, vals, b)
  { }

  // P3 — the mathematical known SUBTOTAL equals the sum over the DISJOINT owner
  // buckets (the owner classes partition the SAME certified submission set).
  lemma C6BucketSum(subs: seq<Submission>, vals: seq<Val>)
    requires forall i :: 0 <= i < |subs| ==> subs[i].bucket < 3
    ensures C6Bucket(subs, vals, 0) + C6Bucket(subs, vals, 1) + C6Bucket(subs, vals, 2) == C6Total(subs, vals)
    decreases |subs|
  {
    if subs != [] {
      var rest := subs[1..];
      assert forall i :: 0 <= i < |rest| ==> rest[i].bucket < 3;
      C6BucketSum(rest, vals);
      var w: nat := (if EffKnown(vals, subs[0].attemptId) then ValInput(vals, subs[0].attemptId).value else 0);
      C6BucketCons(subs[0], rest, vals, 0);
      C6BucketCons(subs[0], rest, vals, 1);
      C6BucketCons(subs[0], rest, vals, 2);
      assert C6Total(subs, vals) == w + C6Total(rest, vals);
      if subs[0].bucket == 0 {
        assert C6Bucket(subs, vals, 0) == w + C6Bucket(rest, vals, 0);
        assert C6Bucket(subs, vals, 1) == C6Bucket(rest, vals, 1);
        assert C6Bucket(subs, vals, 2) == C6Bucket(rest, vals, 2);
      } else if subs[0].bucket == 1 {
        assert C6Bucket(subs, vals, 0) == C6Bucket(rest, vals, 0);
        assert C6Bucket(subs, vals, 1) == w + C6Bucket(rest, vals, 1);
        assert C6Bucket(subs, vals, 2) == C6Bucket(rest, vals, 2);
      } else {
        assert C6Bucket(subs, vals, 0) == C6Bucket(rest, vals, 0);
        assert C6Bucket(subs, vals, 1) == C6Bucket(rest, vals, 1);
        assert C6Bucket(subs, vals, 2) == w + C6Bucket(rest, vals, 2);
      }
      C6BucketSum(rest, vals);
    }
  }

  // P4 — capture authority: a served capture requires EQUALITY of the complete
  // scope (session + task + epoch) AND the committed cut. Equal revision alone
  // is insufficient.
  datatype Capture = Capture(scope: Key, cut: nat, present: bool)
  datatype CaptureResult = CaptureServed | CaptureAbsent

  function SameFullScopeC6(a: Key, b: Key): bool {
    a.sessionId == b.sessionId && a.taskId == b.taskId && a.epoch == b.epoch
  }

  function SelectCapture(authScope: Key, authCut: nat, cap: Capture): CaptureResult {
    if cap.present && SameFullScopeC6(cap.scope, authScope) && cap.cut == authCut then CaptureServed
    else CaptureAbsent
  }

  lemma CaptureSameCutDifferentScopeRefused(auth: Key, cap: Capture, authCut: nat)
    requires cap.present && cap.cut == authCut && !SameFullScopeC6(cap.scope, auth)
    ensures SelectCapture(auth, authCut, cap) == CaptureAbsent
  { }

  lemma CaptureSameScopeDifferentCutRefused(auth: Key, cap: Capture, authCut: nat)
    requires cap.present && SameFullScopeC6(cap.scope, auth) && cap.cut != authCut
    ensures SelectCapture(auth, authCut, cap) == CaptureAbsent
  { }

  lemma CaptureMatchingScopeAndCutServed(auth: Key, cap: Capture, authCut: nat)
    requires cap.present && SameFullScopeC6(cap.scope, auth) && cap.cut == authCut
    ensures SelectCapture(auth, authCut, cap) == CaptureServed
  { }

  // P1–P4 NON-VACUITY.
  lemma NonVacuousC6() {
    var k := Key("s", "t", 1, "r", 1, "p");
    var kOther := Key("s", "t2", 1, "r", 1, "p");
    var kz := Key("s", "tz", 1, "r", 1, "p");
    var noSubs: seq<Submission> := [];
    var noVals: seq<Val> := [];
    // P1 — certify A and B in one scope; duplicate idempotent; cross-scope refused.
    var a := Submission("at-A", k, 0, Present(7));
    var b := Submission("at-B", k, 0, Present(7));
    var s1 := CertifySubmission(k, noSubs, a);
    assert s1.0 == [a];
    assert s1.1 == CertifyCertified;
    var s2 := CertifySubmission(k, s1.0, b);
    assert s2.0 == [a, b];
    assert s2.1 == CertifyCertified;
    assert |s2.0| == 2;
    assert s2.0[0].attemptId == "at-A";
    assert s2.0[1].attemptId == "at-B";
    assert SubmissionExists(s2.0, "at-A");
    assert SubmissionExists(s2.0, "at-B");
    CertifyDuplicateUnchanged(k, s2.0, a);
    assert CertifySubmission(k, s2.0, a).1 == CertifyDuplicate;
    CertifyCrossScopeRefused(k, s2.0, Submission("at-X", kOther, 0, Present(1)));
    // P2 — receipts: A=10 (known), B=unknown; unsubmitted receipt changes nothing.
    var ra := ReceiptC6("at-A", k, Present(10), false);
    var rb := ReceiptC6("at-B", k, Absent, false);
    var ru := ReceiptC6("at-Z", k, Present(999), false);
    ReceiptUnsubmittedLeavesVals(k, s2.0, noVals, ru);
    assert ApplyReceipt(k, s2.0, noVals, ru).1 == ReceiptUnsubmitted;
    assert !SubmissionExists(s2.0, "at-Z");
    var v1 := ApplyReceipt(k, s2.0, noVals, ra);
    assert v1.0 == [Val("at-A", Present(10), false)];
    assert v1.1 == ReceiptApplied;
    var v2 := ApplyReceipt(k, s2.0, v1.0, rb);
    assert v2.0 == [Val("at-A", Present(10), false), Val("at-B", Absent, false)];
    assert v2.1 == ReceiptApplied;
    // NON-VACUITY: A=10 + B=unknown => eligible 2, known 1, unknown 1, subtotal 10.
    C6Partition(s2.0, v2.0);
    assert EffKnown(v2.0, "at-A");
    assert !EffKnown(v2.0, "at-B");
    assert C6KnownCount(s2.0, v2.0) == 1;
    assert C6UnknownCount(s2.0, v2.0) == 1;
    assert C6Total(s2.0, v2.0) == 10;
    // duplicate receipt idempotent
    assert ApplyReceipt(k, s2.0, v2.0, ra).1 == ReceiptDuplicate;
    assert ApplyReceipt(k, s2.0, v2.0, ra).0 == v2.0;
    // conflict on B DISPUTES B: stays in P, affected amount removed
    var v3 := ApplyReceipt(k, s2.0, v2.0, ReceiptC6("at-B", k, Present(50), false));
    assert v3.1 == ReceiptConflict;
    assert v3.0 == [Val("at-A", Present(10), false), Val("at-B", Absent, true)];
    assert ValDisputed(v3.0, "at-B");
    C6Partition(s2.0, v3.0);
    assert C6KnownCount(s2.0, v3.0) == 1;
    assert C6UnknownCount(s2.0, v3.0) == 1;
    assert C6Total(s2.0, v3.0) == 10;
    // genuine ZERO is a known value, distinct from unknown
    var sz := CertifySubmission(kz, noSubs, Submission("at-Z", kz, 1, Present(3)));
    assert sz.0 == [Submission("at-Z", kz, 1, Present(3))];
    assert sz.0[0].attemptId == "at-Z";
    assert SubmissionExists(sz.0, "at-Z");
    var vz := ApplyReceipt(kz, sz.0, noVals, ReceiptC6("at-Z", kz, Present(0), false));
    assert vz.0 == [Val("at-Z", Present(0), false)];
    assert EffKnown(vz.0, "at-Z");
    assert C6Total(sz.0, vz.0) == 0;
    assert C6KnownCount(sz.0, vz.0) == 1;
    var vzU := ApplyReceipt(kz, sz.0, noVals, ReceiptC6("at-Z", kz, Absent, false));
    assert vzU.0 == [Val("at-Z", Absent, false)];
    assert !EffKnown(vzU.0, "at-Z");
    assert C6UnknownCount(sz.0, vzU.0) == 1;
    // P4 — capture authority: same cut, different scope REFUSED; matching served.
    var capA := Capture(k, 7, true);
    var capOther := Capture(kOther, 7, true);
    assert SelectCapture(k, 7, capA) == CaptureServed;
    assert SelectCapture(k, 7, capOther) == CaptureAbsent;
    CaptureSameCutDifferentScopeRefused(k, capOther, 7);
    CaptureSameScopeDifferentCutRefused(k, capA, 8);
    CaptureMatchingScopeAndCutServed(k, capA, 7);
  }

}
