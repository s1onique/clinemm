// ACT-CLINEMM-TDP-03-DISPATCH-BOUND-INFERENCE-ATTRIBUTION-AND-ECONOMICS-01
//
// BOUNDED ABSTRACT CONTRACT for dispatch-bound inference attribution and
// conservation. Integers here are mathematical quantities; runtime numeric
// bounds, exact units and byte budgets remain executable TypeScript
// obligations (see apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts
// and tools/formal-verification/verification/tdp03.correspondence-harness.ts).
//
// The abstraction is deliberately finite: it models a certified dispatch
// population, its frozen bindings, admitted logical receipts, and the
// conserved metric partition. It does NOT formalise transport, retries,
// scheduling, the provider SDK or JSON serialisation.

module Tdp03DispatchAttribution {

  datatype Owner = Owned(item: string) | Ownerless | Unattributed

  datatype Key = Key(sessionId: string, taskId: string, epoch: int, runId: string, iteration: int)

  datatype Basis = Logical | Attempt

  datatype CacheBasis = CacheInclusive | CacheDisjoint | CacheUnknown

  datatype Receipt = Receipt(
    rid: string,
    revision: string,
    key: Key,
    input: Opt,
    basis: Basis
  )

  datatype Binding = Binding(key: Key, revision: int, owner: Owner)

  // A bounded observation state: frozen dispatch bindings, admitted receipts,
  // and later lifecycle events (selections and completions).
  datatype State = State(
    scope: Key,
    dispatch: seq<Binding>,
    receipts: seq<Receipt>,
    selections: seq<string>,
    completions: seq<Key>
  )

  predicate SameScope(k1: Key, k2: Key) {
    k1.sessionId == k2.sessionId && k1.taskId == k2.taskId && k1.epoch == k2.epoch
  }

  // ---------------------------------------------------------------- lifecycle

  function Select(s: State, sel: seq<string>): State {
    State(s.scope, s.dispatch, s.receipts, s.selections + sel, s.completions)
  }

  function Complete(s: State, k: Key): State {
    State(s.scope, s.dispatch, s.receipts, s.selections, s.completions + [k])
  }

  // DispatchBindingPreserved: later selection and completion never rewrite a
  // frozen dispatch binding (the dispatch owner is NOT the completion owner).
  lemma DispatchBindingPreserved(s: State, sel: seq<string>, k: Key)
    ensures Select(s, sel).dispatch == s.dispatch
    ensures Complete(s, k).dispatch == s.dispatch
    ensures Complete(Select(s, sel), k).dispatch == s.dispatch
  { }

  // --------------------------------------------------------- receipt admission

  predicate HasReceipt(rs: seq<Receipt>, r: Receipt) {
    exists i :: 0 <= i < |rs| && rs[i].rid == r.rid
  }

  lemma HasReceiptAppend(rs: seq<Receipt>, r: Receipt)
    ensures HasReceipt(rs + [r], r)
  {
    assert (rs + [r])[|rs|].rid == r.rid;
  }

  // Admit one receipt delivery. A duplicate delivery of the same receipt
  // identity is idempotent; a foreign-scope receipt changes nothing.
  function Admit(s: State, r: Receipt): State {
    if !SameScope(r.key, s.scope) then s
    else if HasReceipt(s.receipts, r) then s
    else State(s.scope, s.dispatch, s.receipts + [r], s.selections, s.completions)
  }

  // ScopedReceiptAdmission: a receipt outside the certified scope cannot affect
  // ANY invocation of this scope.
  lemma ScopedReceiptAdmission(s: State, r: Receipt)
    requires !SameScope(r.key, s.scope)
    ensures Admit(s, r) == s
  { }

  // UniqueDeliveryAccounting: a valid repeated delivery is idempotent and never
  // doubles contribution, and admission never creates or rewrites a binding.
  lemma UniqueDeliveryAccounting(s: State, r: Receipt)
    ensures Admit(Admit(s, r), r) == Admit(s, r)
    ensures Admit(s, r).dispatch == s.dispatch
  {
    if SameScope(r.key, s.scope) && !HasReceipt(s.receipts, r) {
      HasReceiptAppend(s.receipts, r);
    }
  }

  // ------------------------------------------------------- metric accounting

  datatype Opt = Absent | Present(value: nat)

  // One accounting row of the CERTIFIED population, carrying its DISJOINT
  // owner-bucket id. Present(v) is a value (v == 0 is a KNOWN zero).
  datatype Row = Row(bucket: nat, input: Opt, basis: Basis)

  function KnownVal(r: Row): nat {
    if r.input.Present? then r.input.value else 0
  }

  function IsKnown(r: Row): bool {
    r.input.Present?
  }

  // Known zero is a value, not an absence.
  lemma KnownZeroIsKnown(b: nat)
    ensures IsKnown(Row(b, Present(0), Logical))
  { }

  function CountKnown(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if IsKnown(rs[0]) then 1 else 0) + CountKnown(rs[1..])
  }

  function CountUnknown(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if IsKnown(rs[0]) then 0 else 1) + CountUnknown(rs[1..])
  }

  // KnownUnknownPartition: known and unknown partition the eligible
  // population for the metric.
  lemma KnownUnknownPartition(rs: seq<Row>)
    ensures CountKnown(rs) + CountUnknown(rs) == |rs|
    decreases |rs|
  {
    if rs != [] {
      KnownUnknownPartition(rs[1..]);
    }
  }

  // LogicalAttemptSeparation: only logical-basis rows contribute to the
  // logical subtotal. A physical attempt row never creates a logical dispatch
  // and never adds its included usage a second time.
  function LogicalRows(rs: seq<Row>): seq<Row> {
    if rs == [] then []
    else if rs[0].basis == Logical then [rs[0]] + LogicalRows(rs[1..])
    else LogicalRows(rs[1..])
  }

  function AttemptTotal(rs: seq<Row>): nat {
    if rs == [] then 0
    else (if rs[0].basis == Attempt then KnownVal(rs[0]) else 0) + AttemptTotal(rs[1..])
  }

  function KnownTotal(rs: seq<Row>): nat {
    if rs == [] then 0
    else KnownVal(rs[0]) + KnownTotal(rs[1..])
  }

  lemma LogicalAttemptSeparation(rs: seq<Row>)
    ensures KnownTotal(LogicalRows(rs)) == KnownTotal(rs) - AttemptTotal(rs)
    ensures LogicalRows(LogicalRows(rs)) == LogicalRows(rs)
    decreases |rs|
  {
    if rs != [] {
      LogicalAttemptSeparation(rs[1..]);
    }
  }

  // AttributionConservation: the known subtotal equals the sum over the
  // DISJOINT owner buckets of the same certified finite population.
  function BucketN(rs: seq<Row>, b: nat): nat {
    if rs == [] then 0
    else (if rs[0].bucket == b then KnownVal(rs[0]) else 0) + BucketN(rs[1..], b)
  }

  function SumBucketsN(rs: seq<Row>, n: nat): nat {
    if n == 0 then 0 else BucketN(rs, n - 1) + SumBucketsN(rs, n - 1)
  }

  lemma SumBucketsNSplit(k: nat, n: nat, rest: seq<Row>, r: Row)
    requires r.bucket == k
    ensures SumBucketsN([r] + rest, n) == (if k < n then KnownVal(r) else 0) + SumBucketsN(rest, n)
    decreases n
  {
    if n != 0 {
      SumBucketsNSplit(k, n - 1, rest, r);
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
      var b := rs[0].bucket;
      assert b < n;
      ConservationBounded(rest, n);
      SumBucketsNSplit(b, n, rest, rs[0]);
      assert SumBucketsN(rs, n) == KnownVal(rs[0]) + SumBucketsN(rest, n);
      assert KnownTotal(rs) == KnownVal(rs[0]) + KnownTotal(rest);
    }
  }

  // UsageBasisSoundness: an UNKNOWN cache-category relationship cannot
  // authorise a derived total. Only a stated inclusive/disjoint relation does.
  function DerivedTotal(input: nat, cacheRead: nat, cb: CacheBasis): Opt {
    if cb.CacheInclusive? then Present(input)
    else if cb.CacheDisjoint? then Present(input + cacheRead)
    else Absent
  }

  lemma UnknownCacheBasisCannotAuthorize(input: nat, cacheRead: nat)
    ensures DerivedTotal(input, cacheRead, CacheUnknown).Absent?
  { }

  // CoverageAndOmission: filtering conserves the declared partition — the kept
  // and omitted halves still sum to the whole, so omission cannot yield a
  // stronger completeness claim than the declared population supports.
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

  // --------------------------------------------------------------- nonvacuity

  // A binding transition A -> B: dispatch frozen under A, later selection of B
  // and a later completion never relabel the dispatch owner.
  lemma NonVacuousBindingTransition() {
    var kA := Key("s1", "t1", 0, "run-1", 1);
    var s0 := State(kA, [Binding(kA, 1, Owned("A"))], [], [], []);
    var rA := Receipt("r-a", "1", kA, Present(120), Logical);
    var s1 := Admit(s0, rA);
    assert s1.receipts == [rA];
    var s2 := Select(s1, ["B"]);
    var s3 := Complete(s2, kA);
    assert s3.dispatch == s0.dispatch;
    assert s3.dispatch[0].owner == Owned("A");
    // a repeated delivery is idempotent
    assert 0 <= 0 < |s1.receipts| && s1.receipts[0].rid == rA.rid;
    assert HasReceipt(s1.receipts, rA);
    assert Admit(s1, rA) == s1;
    // a foreign-scope receipt is refused
    var foreign := Receipt("r-x", "1", Key("s2", "t1", 0, "run-1", 1), Present(9), Logical);
    assert Admit(s1, foreign) == s1;
  }

  // Known zero, unknown, attempt separation, cache inclusion and omission.
  lemma NonVacuousMetricPartition() {
    var a := Row(0, Present(0), Logical);
    var b := Row(0, Present(10), Logical);
    var u := Row(1, Absent, Logical);
    var at := Row(0, Present(40), Attempt);
    assert CountKnown([a]) == 1;
    assert CountKnown([a, b]) == 2;
    assert CountKnown([a, b, u]) == 2;
    assert CountUnknown([a]) == 0;
    assert CountUnknown([a, b, u]) == 1;
    assert CountUnknown([a, b, u, at]) == 2;
    assert LogicalRows([a, b, u, at]) == [a, b];
    assert KnownTotal([a, b]) == 10;
    assert IsKnown(Row(0, Present(0), Logical));
    assert DerivedTotal(100, 30, CacheInclusive) == Present(100);
    assert DerivedTotal(100, 30, CacheDisjoint) == Present(130);
    assert DerivedTotal(100, 30, CacheUnknown).Absent?;
  }
}
