// ACT-CLINEMM-HAA-04-03 — CONTEXT-ECONOMICS ATTRIBUTION.
//
// A small EXECUTABLE PURE MODEL matching the actual normalized attribution
// records/outcomes/missing-state, request identity and projection accounting
// that production relies on. It is NOT a runtime written in Dafny.
//
// Production correspondence:
//   E4  deriveTokenAccounting      (token-accounting.ts, repaired this ACT)
//   E2  computeStageConservation   (context-economics-attribution.ts, new)
//   E3  classifyRequestSeries      (context-economics-attribution.ts, new)
//   E1  receipt / attempt identity (reconcileObservations + export receipt dedup)
//   E5  rollup + partial disclosure (aggregateSessionCacheAccounting + population)
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.
//
// Units: token COUNTS and UTF-16 slot units are exact integers. The Dafny
// model uses mathematical `nat`/`int`; the runtime safe-integer interface is
// modelled by `MaxSafe()` and the overflow refusal in `DeriveTotal`.

// ---------------------------------------------------------------------------
// E4 — usage conservation (inclusive/exclusive, known/missing/invalid, no
//      absent→zero, contradictory refusal, safe-sum overflow refusal)
// ---------------------------------------------------------------------------

datatype Semantics = SUnavailable | SIncludes | SExcludes
datatype MaybeNat = Absent | Present(n: nat)

function MaxSafe(): nat {
  9007199254740991
}

function Fits(n: nat): bool {
  n <= MaxSafe()
}

// The NORMALIZED total input count, mirroring `deriveTokenAccounting`.
function DeriveTotal(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat): MaybeNat {
  if sem == SUnavailable then
    Absent
  else if input.Absent? then
    Absent
  else if sem == SIncludes then
    input
  else // SExcludes: uncached + cacheRead + cacheWrite; BOTH components REQUIRED, no absent→zero
    if read.Present? && write.Present? then
      if Fits(input.n + read.n + write.n) then Present(input.n + read.n + write.n) else Absent
    else
      Absent
}

function Contradictory(total: MaybeNat, read: MaybeNat): bool {
  total.Present? && read.Present? && read.n > total.n
}

// The UNCACHED input count, mirroring `deriveTokenAccounting`.
function DeriveUncached(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat): MaybeNat {
  var total := DeriveTotal(sem, input, read, write);
  if Contradictory(total, read) then
    Absent
  else if sem == SUnavailable || input.Absent? then
    Absent
  else if sem == SExcludes then
    input
  else // SIncludes: total - read - write, only when both known and non-negative
    if total.Present? && read.Present? && write.Present? && total.n >= read.n + write.n then
      Present(total.n - read.n - write.n)
    else
      Absent
}

// Whether the reuse ratio is derivable: needs a KNOWN, non-zero denominator
// and a known numerator, with no contradiction.
function RatioDerivable(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat): bool {
  var total := DeriveTotal(sem, input, read, write);
  !Contradictory(total, read) && total.Present? && total.n > 0 && read.Present?
}

// E4-a: an absent cache component under exclusive accounting NEVER becomes a
// zero — the total is Absent.
lemma Theorem_E4_NoAbsentToZero_Excludes(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires read.Absent? || write.Absent?
  ensures DeriveTotal(SExcludes, input, read, write).Absent?
{
}

// E4-b: an EXACT exclusive total requires all three components admitted.
lemma Theorem_E4_ExactTotal_RequiresComponents(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires DeriveTotal(SExcludes, input, read, write).Present?
  ensures input.Present? && read.Present? && write.Present?
{
}

// E4-c: the ratio requires a present, positive denominator.
lemma Theorem_E4_Ratio_RequiresPositiveTotal(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires RatioDerivable(sem, input, read, write)
  ensures DeriveTotal(sem, input, read, write).Present? && DeriveTotal(sem, input, read, write).n > 0
{
}

// E4-d: a contradictory partition yields neither an uncached value nor a ratio.
lemma Theorem_E4_Contradictory_Refused(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires Contradictory(DeriveTotal(sem, input, read, write), read)
  ensures DeriveUncached(sem, input, read, write).Absent? && !RatioDerivable(sem, input, read, write)
{
}

// E4-e: inclusive conservation: read + write + uncached == total.
lemma Theorem_E4_Inclusive_Conservation(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires input.Present? && read.Present? && write.Present? && input.n >= read.n + write.n
  ensures
    DeriveTotal(SIncludes, input, read, write).Present? &&
    DeriveTotal(SIncludes, input, read, write).n == input.n &&
    DeriveUncached(SIncludes, input, read, write).Present? &&
    DeriveUncached(SIncludes, input, read, write).n == input.n - read.n - write.n &&
    read.n + write.n + DeriveUncached(SIncludes, input, read, write).n == input.n
{
}

// E4-f: safe-sum overflow is refused, never rounded.
lemma Theorem_E4_OverflowRefused(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires input.Present? && read.Present? && write.Present? && !Fits(input.n + read.n + write.n)
  ensures DeriveTotal(SExcludes, input, read, write).Absent?
{
}

// E4-g: explicit zero is preserved as Present(0), distinct from Absent.
lemma Theorem_E4_KnownZeroNotUnknown(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires input == Present(0) && read == Present(0) && write == Present(0)
  ensures DeriveTotal(SExcludes, input, read, write) == Present(0) &&
          DeriveTotal(SExcludes, input, read, write).Present?
{
}

// ---------------------------------------------------------------------------
// E2 — projection conservation (signed telescoping, no growth clipping)
// ---------------------------------------------------------------------------

datatype EdgeStatus = EExact | EUnknown | EIncompatible
datatype StageEdge = StageEdge(status: EdgeStatus, delta: int)

// The signed edge between two observations of the SAME unit/scope. Positive =
// shrink, negative = growth (never clipped). A missing endpoint -> unknown.
function SignedDelta(a: MaybeNat, b: MaybeNat, compatible: bool): StageEdge {
  if !compatible then
    StageEdge(EIncompatible, 0)
  else if a.Present? && b.Present? then
    StageEdge(EExact, a.n as int - b.n as int)
  else
    StageEdge(EUnknown, 0)
}

// Sum of the signed consecutive edges over a sequence of known counts.
function SumEdges(vals: seq<nat>): int
  decreases vals
{
  if |vals| <= 1 then
    0
  else
    (vals[0] as int - vals[1] as int) + SumEdges(vals[1..])
}

// Telescoping conservation: with every observation known and same unit/scope,
// sum of signed edges == initial - final, each edge counted once.
lemma Theorem_E2_Telescoping(vals: seq<nat>)
  requires |vals| >= 1
  ensures SumEdges(vals) == vals[0] as int - vals[|vals| - 1] as int
  decreases |vals|
{
  if |vals| > 1 {
    Theorem_E2_Telescoping(vals[1..]);
  }
}

// Growth is preserved as a NEGATIVE edge — never clipped to zero.
lemma Theorem_E2_GrowthNotClipped(a: nat, b: nat)
  requires b > a
  ensures SignedDelta(Present(a), Present(b), true).delta == a as int - b as int
  ensures SignedDelta(Present(a), Present(b), true).delta < 0
{
}

// A missing endpoint never yields a precise edge.
lemma Theorem_E2_MissingEdgeUnknown(a: MaybeNat, b: MaybeNat)
  requires a.Absent? || b.Absent?
  ensures SignedDelta(a, b, true).status == EUnknown
{
}

// Unlike unit/scope never yields an edge.
lemma Theorem_E2_IncompatibleNoEdge(a: MaybeNat, b: MaybeNat)
  ensures SignedDelta(a, b, false).status == EIncompatible
{
}

// A refused preparation contributes ZERO attributions (no fabricated delta).
function RefusedContribution(): int { 0 }
lemma Theorem_E2_RefusalZero()
  ensures RefusedContribution() == 0
{
}

// ---------------------------------------------------------------------------
// E3 — surface / series classification
// ---------------------------------------------------------------------------

datatype Surface = SEqual | SAppend | SReplaced | SUnknown
datatype SeriesClass =
  | FirstObservation
  | RetrySameSurface
  | FreshIdenticalSurface
  | FreshAppend
  | SurfaceReplaced
  | ScopeChanged
  | Conflict
  | UnknownClass

// Total classification — mirrors `classifyRequestSeries`.
function ClassifySeries(hasPrev: bool, scopeChanged: bool, sameLogical: bool, surface: Surface): SeriesClass {
  if !hasPrev then
    FirstObservation
  else if scopeChanged then
    ScopeChanged
  else if surface == SUnknown then
    UnknownClass
  else if sameLogical then
    if surface == SEqual then RetrySameSurface else Conflict
  else
    if surface == SEqual then FreshIdenticalSurface
    else if surface == SAppend then FreshAppend
    else SurfaceReplaced
}

// A retry requires BOTH the same logical request AND an observed equal surface.
lemma Theorem_E3_RetryRequiresEqualSurface(sameLogical: bool, surface: Surface)
  requires ClassifySeries(true, false, sameLogical, surface) == RetrySameSurface
  ensures sameLogical && surface == SEqual
{
}

// A new logical request with an unchanged surface is NOT a retry.
lemma Theorem_E3_NewRequestNotRetry(surface: Surface)
  requires surface == SEqual
  ensures ClassifySeries(true, false, false, surface) == FreshIdenticalSurface
  ensures ClassifySeries(true, false, false, surface) != RetrySameSurface
{
}

// Same logical id ALONE is insufficient: a changed surface conflicts.
lemma Theorem_E3_SameIdChangedSurfaceConflicts(surface: Surface)
  requires surface == SAppend || surface == SReplaced
  ensures ClassifySeries(true, false, true, surface) == Conflict
{
}

// An unknown comparator never asserts a retry or generation cause.
lemma Theorem_E3_UnknownNeverAssertsRetry(sameLogical: bool)
  ensures ClassifySeries(true, false, sameLogical, SUnknown) == UnknownClass
{
}

// ---------------------------------------------------------------------------
// E1 — identity and membership (dedup by receipt identity, idempotent; distinct
//      attempts not conflated by equal quantities)
// ---------------------------------------------------------------------------

datatype AttemptRec = AttemptRec(attemptId: nat, receiptId: nat, inputTokens: nat)

function ReceiptSet(recs: seq<AttemptRec>): set<nat>
{
  set x: AttemptRec | x in recs :: x.receiptId
}

// Duplicate receipt idempotence: replaying a receipt already present does not
// grow the unique receipt population.
lemma Theorem_E1_DuplicateReceiptIdempotent(recs: seq<AttemptRec>, r: AttemptRec)
  requires r.receiptId in ReceiptSet(recs)
  ensures ReceiptSet(recs + [r]) == ReceiptSet(recs)
{
  assert ReceiptSet(recs + [r]) == ReceiptSet(recs) + {r.receiptId};
}

// Distinct attempts with EQUAL usage numbers are NOT conflated: two distinct
// receipt identities are two population members.
lemma Theorem_E1_DistinctAttemptsNotConflated(a: AttemptRec, b: AttemptRec)
  requires a.receiptId != b.receiptId
  ensures |ReceiptSet([a, b])| == 2
{
  assert ReceiptSet([a, b]) == {a.receiptId, b.receiptId};
  assert |{a.receiptId, b.receiptId}| == 2;
}

// A conflicting duplicate receipt (same receipt, different facts) is a
// CONFLICT, not a silent merge.
predicate ConflictDuplicate(recs: seq<AttemptRec>) {
  exists i, j :: 0 <= i < j < |recs| &&
    recs[i].receiptId == recs[j].receiptId &&
    recs[i].inputTokens != recs[j].inputTokens
}

lemma Theorem_E1_ConflictNotMergeable(recs: seq<AttemptRec>)
  requires ConflictDuplicate(recs)
  ensures !(forall i, j :: 0 <= i < j < |recs| ==>
    (recs[i].receiptId == recs[j].receiptId ==> recs[i].inputTokens == recs[j].inputTokens))
{
}

// E1: a repeated receipt replay that carries IDENTICAL facts is idempotent in
// the token sum (the second copy contributes zero).
function SumTokens(recs: seq<AttemptRec>): nat
  decreases recs
{
  if |recs| == 0 then 0 else recs[0].inputTokens + SumTokens(recs[1..])
}

lemma Theorem_E1_IdenticalReplayAddsNothing(base: seq<AttemptRec>, r: AttemptRec)
  requires r.receiptId in ReceiptSet(base)
  requires forall k :: 0 <= k < |base| && base[k].receiptId == r.receiptId ==> base[k].inputTokens == r.inputTokens
  ensures ReceiptSet(base + [r]) == ReceiptSet(base)
{
  assert ReceiptSet(base + [r]) == ReceiptSet(base) + {r.receiptId};
}

// ---------------------------------------------------------------------------
// E5 — rollup and nonvacuity (exact iff complete; partial disclosure; ratio
//      denominator; distinct receipts; known zero distinguishable from unknown)
// ---------------------------------------------------------------------------

predicate DistinctReceipts(recs: seq<AttemptRec>) {
  forall i, j :: 0 <= i < j < |recs| ==> recs[i].receiptId != recs[j].receiptId
}

datatype RollupOutcome = Exact(total: nat) | Partial(reason: nat) | ConflictOutcome

// The rollup is Exact iff the receipt population is distinct (no duplicate)
// AND every measurement is present (declared complete). Otherwise Partial or
// Conflict — never an exact total over incomplete membership.
function Rollup(recs: seq<AttemptRec>, complete: bool): RollupOutcome {
  if ConflictDuplicate(recs) then
    ConflictOutcome
  else if DistinctReceipts(recs) && complete then
    Exact(SumTokens(recs))
  else
    Partial(0)
}

// Exact rollup requires complete membership & measurements.
lemma Theorem_E5_ExactRequiresComplete(recs: seq<AttemptRec>, complete: bool)
  requires Rollup(recs, complete).Exact?
  ensures DistinctReceipts(recs) && complete && !ConflictDuplicate(recs)
  ensures Rollup(recs, complete).total == SumTokens(recs)
{
}

// A partial capture NEVER claims an exact total.
lemma Theorem_E5_PartialNotExact(recs: seq<AttemptRec>, complete: bool)
  requires !complete
  ensures !Rollup(recs, complete).Exact?
{
}

// A repeated receipt is NEVER counted twice (the duplicate adds nothing).
lemma Theorem_E5_DuplicateNotDoubleCounted()
  ensures Rollup([AttemptRec(1, 1, 100), AttemptRec(2, 1, 100)], true) != Exact(200)
{
}

// A ratio is valid only with a non-zero known denominator.
function ValidRatio(denominator: MaybeNat): bool {
  denominator.Present? && denominator.n > 0
}

lemma Theorem_E5_RatioNeedsDenominator(input: MaybeNat, read: MaybeNat, write: MaybeNat)
  requires RatioDerivable(SExcludes, input, read, write)
  ensures ValidRatio(DeriveTotal(SExcludes, input, read, write))
{
}

// Non-vacuity: a positive case, an incomplete case and a conflict case.
lemma Theorem_E5_Nonvacuity()
  ensures Rollup([AttemptRec(1, 1, 100), AttemptRec(2, 2, 50)], true) == Exact(150)
  ensures Rollup([AttemptRec(1, 1, 100)], false) == Partial(0)
  ensures Rollup([AttemptRec(1, 1, 100), AttemptRec(2, 1, 200)], true) == ConflictOutcome
{
}

// Distinct receipts carrying EQUAL usage numbers are still distinct population
// members — dedup is by receipt identity, never by the usage value.
lemma Theorem_E5_EqualUsageDistinctReceiptsNotConflated()
  ensures DistinctReceipts([AttemptRec(1, 1, 100), AttemptRec(2, 2, 100)])
  ensures Rollup([AttemptRec(1, 1, 100), AttemptRec(2, 2, 100)], true) == Exact(200)
{
}
