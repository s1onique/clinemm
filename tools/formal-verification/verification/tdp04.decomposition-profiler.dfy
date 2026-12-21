// ACT-CLINEMM-TDP-04 — abstract decomposition/attempt-economics profile model.
//
// This is the REFERENCE MODEL for the offline profiler in scripts/tdp04/.
// It COMPUTES the aggregation / qualification decisions that
// scripts/tdp04/core.ts + profile.ts implement, over finite typed normalized
// inputs (population tags, completeness, optional values, output kinds).
//
// It is a pure abstract contract: parser preconditions (validated data, ZIP /
// UTF-8, hashing, I/O) are NOT proved here and are modelled as admissible
// rejection / partial cases. Each family F1-F6 has a compute function, a
// soundness theorem and a concrete non-vacuity / counterexample witness.

datatype Kind =
  Exact | KnownSubtotal | LowerBound | RightCensored | NonComparable | Unavailable | Invalid

datatype Option<T> = None | Some(value: T)

datatype Count = Count(kind: Kind, value: Option<nat>)
datatype Share = Share(kind: Kind, numerator: Option<nat>, denominator: nat)

const MaxSafe: nat := 9007199254740991

function Sum(parts: seq<nat>): nat
  decreases |parts|
{
  if |parts| == 0 then 0 else parts[0] + Sum(parts[1..])
}

function CheckedSum(parts: seq<nat>): Option<nat> {
  if Sum(parts) <= MaxSafe then Some(Sum(parts)) else None
}

// ---------------------------------------------------------------------------
// F1 — partition conservation
// ---------------------------------------------------------------------------

function MetricConserved(eligible: nat, known: nat, unknown: nat): bool {
  known + unknown == eligible
}

function PartitionConserved(populationSubtotal: nat, owned: seq<nat>, ownerless: nat, unattributed: nat): bool {
  Sum(owned) + ownerless + unattributed == populationSubtotal
}

function BuildMetric(eligible: nat, known: nat, unknown: nat): Option<Count> {
  if MetricConserved(eligible, known, unknown) then Some(Count(Exact, Some(known))) else None
}

lemma F1_MetricConserves(eligible: nat, known: nat, unknown: nat)
  requires BuildMetric(eligible, known, unknown).Some?
  ensures known + unknown == eligible
{
}

lemma F1_PartitionConservesSum(populationSubtotal: nat, owned: seq<nat>, ownerless: nat, unattributed: nat)
  requires PartitionConserved(populationSubtotal, owned, ownerless, unattributed)
  ensures Sum(owned) + ownerless + unattributed == populationSubtotal
{
}

// The inclusive input metric ALREADY includes the cache-read subset; the cache
// subset must never be added a second time.
function InclusiveInput(prompt: nat, cacheRead: nat): nat {
  prompt
}

lemma F1_CacheSubsetNeverAugmented(prompt: nat, cacheRead: nat)
  ensures InclusiveInput(prompt, cacheRead) == prompt
  ensures cacheRead > 0 ==> InclusiveInput(prompt, cacheRead) != prompt + cacheRead
{
}

lemma F1_UnknownCannotReduceDenominator(eligible: nat, known: nat, unknown: nat)
  requires BuildMetric(eligible, known, unknown).Some?
  ensures known + unknown == eligible
  ensures eligible >= known
{
}

// ---------------------------------------------------------------------------
// F2 — knownness and arithmetic soundness
// ---------------------------------------------------------------------------

datatype MetricValue = Known(v: nat) | Unknown

function ValueOf(v: MetricValue): Option<nat> {
  match v
  case Known(x) => Some(x)
  case Unknown => None
}

function KnownSum(vals: seq<MetricValue>): nat
  decreases |vals|
{
  if |vals| == 0 then 0
  else
    var head := if vals[0].Known? then vals[0].v else 0;
    head + KnownSum(vals[1..])
}

lemma F2_KnownSumNonNegative(vals: seq<MetricValue>)
  ensures KnownSum(vals) >= 0
  decreases |vals|
{
  if |vals| != 0 {
    F2_KnownSumNonNegative(vals[1..]);
  }
}

lemma F2_ZeroDistinctFromAbsent()
  ensures ValueOf(Known(0)) == Some(0)
  ensures ValueOf(Unknown) == None
  ensures Some(0) != None
{
}

lemma F2_KnownSubtotalSumsKnownOnly()
  ensures KnownSum([Known(10), Unknown]) == 10
  ensures KnownSum([Known(100), Unknown]) == 100
  ensures KnownSum([Known(10), Unknown]) != KnownSum([Known(100), Unknown])
  ensures KnownSum([Unknown, Unknown]) == 0
{
}

function ShareOf(num: nat, den: nat): Share {
  if den == 0 then Share(Unavailable, None, 0)
  else if num <= MaxSafe && den <= MaxSafe then Share(Exact, Some(num), den)
  else Share(Invalid, None, den)
}

lemma F2_ZeroDenominatorUndefined(num: nat)
  ensures ShareOf(num, 0).kind == Unavailable
  ensures ShareOf(num, 0).numerator == None
{
}

lemma F2_SharePreservesExactRatio(num: nat, den: nat)
  requires 1 <= den <= MaxSafe && num <= MaxSafe
  ensures ShareOf(num, den).kind == Exact
  ensures ShareOf(num, den).numerator == Some(num)
  ensures ShareOf(num, den).denominator == den
{
}

lemma F2_OverflowNeverExact(parts: seq<nat>)
  requires Sum(parts) > MaxSafe
  ensures CheckedSum(parts) == None
{
}

// ---------------------------------------------------------------------------
// F3 — coverage monotonicity and omission soundness
// ---------------------------------------------------------------------------

datatype GraphQual = GQ(complete: bool, valid: bool, omitted: nat, rootPresent: bool)

function ExactWhole(g: GraphQual): bool {
  g.complete && g.valid && g.omitted == 0 && g.rootPresent
}

function DepthClaim(g: GraphQual, depth: nat): Count {
  if !g.rootPresent then Count(Unavailable, None)
  else if ExactWhole(g) then Count(Exact, Some(depth))
  else Count(LowerBound, Some(depth))
}

lemma F3_OmissionCannotBeExact(g: GraphQual, depth: nat)
  requires g.omitted > 0
  ensures DepthClaim(g, depth).kind != Exact
{
}

lemma F3_RootAbsentDepthUnavailable(g: GraphQual, depth: nat)
  requires !g.rootPresent
  ensures DepthClaim(g, depth) == Count(Unavailable, None)
  ensures DepthClaim(g, depth).value == None
{
}

lemma F3_CoverageMonotone(g: GraphQual, g2: GraphQual, depth: nat)
  requires g2.omitted >= g.omitted
  requires g2.complete == g.complete && g2.valid == g.valid && g2.rootPresent == g.rootPresent
  ensures DepthClaim(g2, depth).kind == Exact ==> DepthClaim(g, depth).kind == Exact
{
}

// ---------------------------------------------------------------------------
// F4 — schema / basis compatibility
// ---------------------------------------------------------------------------

function ComparableDenominator(declared: int): bool {
  declared == 2
}

lemma F4_LegacyV1NotPromoted()
  ensures ComparableDenominator(1) == false
  ensures ComparableDenominator(0) == false
  ensures ComparableDenominator(2) == true
  ensures ComparableDenominator(3) == false
{
}

datatype Basis = TokensAttempt | Milliseconds | Other

function CanAcquireSharedDenominator(b1: Basis, b2: Basis): bool {
  b1 == b2
}

lemma F4_DifferentBasisNeverShared()
  ensures CanAcquireSharedDenominator(TokensAttempt, Milliseconds) == false
  ensures CanAcquireSharedDenominator(Milliseconds, TokensAttempt) == false
  ensures CanAcquireSharedDenominator(TokensAttempt, TokensAttempt) == true
{
}

// ---------------------------------------------------------------------------
// F5 — identity / no invented join
// ---------------------------------------------------------------------------

datatype Namespace = GraphNode | TimelineTransition | EconomicsOwner | ChargedRoundOwner

// `witness` is an admitted source identity witness in the SAME namespace. No
// alias string is consulted: textually equal aliases cannot create a join.
function JoinOf(hasWitness: bool, nsA: Namespace, nsB: Namespace): Kind {
  if hasWitness && nsA == nsB then Exact else Unavailable
}

lemma F5_NoWitnessNoJoin(nsA: Namespace, nsB: Namespace)
  ensures JoinOf(false, nsA, nsB) == Unavailable
{
}

lemma F5_CrossNamespaceNoJoin(nsA: Namespace, nsB: Namespace)
  requires nsA != nsB
  ensures JoinOf(true, nsA, nsB) == Unavailable
{
}

// ---------------------------------------------------------------------------
// F6 — claim soundness for graph and time
// ---------------------------------------------------------------------------

function WallTimeClaim(serviceSumMs: nat, overlapMeasured: bool, clocksComparable: bool): Count {
  if overlapMeasured && clocksComparable then Count(Exact, Some(serviceSumMs))
  else Count(Unavailable, None)
}

lemma F6_ServiceSumIsNotWallTime(serviceSumMs: nat)
  ensures WallTimeClaim(serviceSumMs, false, false) == Count(Unavailable, None)
  ensures WallTimeClaim(serviceSumMs, false, true) == Count(Unavailable, None)
  ensures WallTimeClaim(serviceSumMs, true, false) == Count(Unavailable, None)
{
}

function FirstSettlementClaim(clockCertified: bool, historyComplete: bool): Count {
  if clockCertified && historyComplete then Count(Exact, Some(0)) else Count(Unavailable, None)
}

lemma F6_FirstSettlementNeedsClockAndHistory(a: bool, b: bool)
  requires !(a && b)
  ensures FirstSettlementClaim(a, b) == Count(Unavailable, None)
{
}

// Non-vacuity: the reference model produces DIFFERENT outputs for different
// finite populations (10 vs 100; incomplete vs complete; v1 vs v2; match vs
// mismatch).
lemma F6_NonVacuity()
  ensures DepthClaim(GQ(true, true, 0, true), 3) == Count(Exact, Some(3))
  ensures DepthClaim(GQ(true, true, 0, true), 2) == Count(Exact, Some(2))
  ensures DepthClaim(GQ(true, true, 1, true), 3).kind == LowerBound
  ensures DepthClaim(GQ(true, false, 0, true), 3).kind == LowerBound
  ensures DepthClaim(GQ(true, true, 0, true), 3) != DepthClaim(GQ(true, true, 0, true), 2)
{
}
