// ACT-CLINEMM-TDP-04-C1 — corrected abstract decomposition/attempt-economics
// profile model (F1-F6), strengthened to describe the repaired qualification
// decisions of the offline consumer (no live capture, no SDK/model/provider).
//
// The parser supplies only independently validated facts; the model never
// assumes the claim being proved. Structural predicates are computed from
// finite normalized inputs so soundness AND the negative (R01-R08) witnesses
// are non-vacuous. Parser preconditions (JSON/ZIP/UTF-8/hashing/IO) are NOT
// proved here.

datatype Kind = Exact | KnownSubtotal | LowerBound | RightCensored | NonComparable | Unavailable | Invalid
datatype Option<T> = None | Some(value: T)
datatype Count = Count(kind: Kind, value: Option<nat>)

const MaxSafe: nat := 9007199254740991

function Sum(parts: seq<nat>): nat
  decreases |parts|
{
  if |parts| == 0 then 0 else parts[0] + Sum(parts[1..])
}

function CheckedSum(parts: seq<nat>): Option<nat> {
  if Sum(parts) <= MaxSafe then Some(Sum(parts)) else None
}

// ========================= F1 — partition conservation =====================
// A certified submission denominator requires the metric population to conserve
// against the OUTER certified submission population AND known+unknown=eligible.
function MetricConserved(eligible: nat, outer: nat, known: nat, unknown: nat): bool {
  eligible == outer && known + unknown == eligible
}

function PartitionConserved(populationSubtotal: nat, owned: seq<nat>, ownerless: nat, unattributed: nat): bool {
  Sum(owned) + ownerless + unattributed == populationSubtotal
}

function BuildMetric(eligible: nat, outer: nat, known: nat, unknown: nat): Option<Count> {
  if MetricConserved(eligible, outer, known, unknown) then Some(Count(KnownSubtotal, Some(known))) else None
}

lemma F1_AcceptedMetricConserves(eligible: nat, outer: nat, known: nat, unknown: nat)
  requires BuildMetric(eligible, outer, known, unknown).Some?
  ensures known + unknown == eligible
  ensures eligible == outer
{
}

lemma F1_InconsistentMetricNotCertified(eligible: nat, outer: nat, known: nat, unknown: nat)
  requires known + unknown != eligible || eligible != outer
  ensures BuildMetric(eligible, outer, known, unknown) == None
{
}

lemma F1_PartitionConservesSum(populationSubtotal: nat, owned: seq<nat>, ownerless: nat, unattributed: nat)
  requires PartitionConserved(populationSubtotal, owned, ownerless, unattributed)
  ensures Sum(owned) + ownerless + unattributed == populationSubtotal
{
}

// The inclusive prompt metric ALREADY includes the cache-read subset; the cache
// subset is never added a second time.
function InclusiveInput(prompt: nat, cacheRead: nat): nat {
  prompt
}

lemma F1_CacheSubsetNeverAugmented(prompt: nat, cacheRead: nat)
  ensures InclusiveInput(prompt, cacheRead) == prompt
  ensures cacheRead > 0 ==> InclusiveInput(prompt, cacheRead) != prompt + cacheRead
{
}

// ===================== F2 — knownness and checked arithmetic ===============
datatype Charge = KnownCharge(v: nat) | UnknownCharge

function AnyUnknown(cs: seq<Charge>): bool
  decreases |cs|
{
  if |cs| == 0 then false
  else (cs[0].UnknownCharge?) || AnyUnknown(cs[1..])
}

function KnownChargeSum(cs: seq<Charge>): nat
  decreases |cs|
{
  if |cs| == 0 then 0
  else
    var head := if cs[0].KnownCharge? then cs[0].v else 0;
    head + KnownChargeSum(cs[1..])
}

// A whole-set total is EXACT only when every member is known and the known sum
// does not overflow; an unknown member yields a LOWER BOUND (never exact zero).
function TotalClaim(cs: seq<Charge>): Count {
  if AnyUnknown(cs) then Count(LowerBound, Some(KnownChargeSum(cs)))
  else if KnownChargeSum(cs) > MaxSafe then Count(Invalid, None)
  else Count(Exact, Some(KnownChargeSum(cs)))
}

lemma F2_UnknownMemberNotExact(cs: seq<Charge>)
  requires AnyUnknown(cs)
  ensures TotalClaim(cs).kind == LowerBound
  ensures TotalClaim(cs).kind != Exact
{
}

lemma F2_KnownZeroStaysExact()
  ensures TotalClaim([KnownCharge(0)]) == Count(Exact, Some(0))
  ensures TotalClaim([KnownCharge(0), KnownCharge(0)]) == Count(Exact, Some(0))
{
}

// An UNKNOWN root cannot be normalized to zero; the root charge is unavailable.
function RootCharge(isRoot: bool, known: bool, v: nat): Count {
  if !isRoot then Count(Unavailable, None)
  else if !known then Count(Unavailable, None)
  else if v <= MaxSafe then Count(Exact, Some(v))
  else Count(Invalid, None)
}

lemma F2_UnknownRootNeverZero(known: bool, v: nat)
  requires !known
  ensures RootCharge(true, known, v) == Count(Unavailable, None)
  ensures RootCharge(true, known, v) != Count(Exact, Some(0))
{
}

function ShareOf(num: nat, den: nat): Count {
  if den == 0 then Count(Unavailable, None)
  else if num <= MaxSafe && den <= MaxSafe then Count(Exact, Some(num))
  else Count(Invalid, None)
}

lemma F2_ZeroDenominatorUndefined(num: nat)
  ensures ShareOf(num, 0) == Count(Unavailable, None)
{
}

lemma F2_OverflowNeverExact(parts: seq<nat>)
  requires Sum(parts) > MaxSafe
  ensures CheckedSum(parts) == None
{
}

// ========================= F3 — coverage monotonicity =====================
datatype TimelineFacts = TF(
  available: bool,
  v2: bool,
  scopeMatches: bool,
  originZero: bool,
  chainOk: bool,
  endpointCut: bool,
  countsConserved: bool,
  omittedZero: bool,
  evictedZero: bool,
  conflictsZero: bool,
  restoreAbsent: bool,
  flagsComplete: bool
)

function ExactHistory(t: TimelineFacts): bool {
  t.available && t.v2 && t.scopeMatches && t.originZero && t.chainOk && t.endpointCut &&
  t.countsConserved && t.omittedZero && t.evictedZero && t.conflictsZero && t.restoreAbsent && t.flagsComplete
}

lemma F3_ExactHistoryImpliesChainOriginCut(t: TimelineFacts)
  requires ExactHistory(t)
  ensures t.originZero
  ensures t.chainOk
  ensures t.endpointCut
  ensures t.countsConserved
  ensures t.omittedZero && t.evictedZero && t.conflictsZero
{
  assert ExactHistory(t);
}

lemma F3_OriginNotZeroNotExact(t: TimelineFacts)
  requires !t.originZero
  ensures !ExactHistory(t)
{
}

lemma F3_LossCannotStrengthenExact(t: TimelineFacts)
  requires !(t.omittedZero && t.evictedZero && t.conflictsZero)
  ensures !ExactHistory(t)
{
}

datatype GraphFacts = GF(
  v2: bool,
  coverageComplete: bool,
  valid: bool,
  nodesConserved: bool,
  edgesConserved: bool,
  omittedNodes: nat,
  omittedEdges: nat,
  dupOrMalformed: nat,
  unresolved: nat
)

function ExactWholeGraph(g: GraphFacts): bool {
  g.v2 && g.coverageComplete && g.valid && g.nodesConserved && g.edgesConserved &&
  g.omittedNodes == 0 && g.omittedEdges == 0 && g.dupOrMalformed == 0 && g.unresolved == 0
}

function DepthClaimG(g: GraphFacts, depth: nat): Count {
  if !g.valid then Count(Unavailable, None)
  else if ExactWholeGraph(g) then Count(Exact, Some(depth))
  else Count(LowerBound, Some(depth))
}

lemma F3_OmittedEdgeCannotBeExact(g: GraphFacts, depth: nat)
  requires g.omittedEdges > 0
  ensures DepthClaimG(g, depth).kind != Exact
{
}

lemma F3_ExactWholeGraphImpliesValidity(g: GraphFacts)
  requires ExactWholeGraph(g)
  ensures g.valid && g.nodesConserved && g.edgesConserved && g.omittedNodes == 0 && g.omittedEdges == 0
{
  assert ExactWholeGraph(g);
}


// ========================= F4 — schema and basis ==========================
datatype EconAdmission = EA(
  versionExact: bool,
  marker: bool,
  attribution: bool,
  usage: bool,
  capture: bool,
  conserved: bool
)

function ComparableDenominator(e: EconAdmission): bool {
  e.versionExact && e.marker && e.attribution && e.usage && e.capture && e.conserved
}

lemma F4_MissingMarkerNotComparable(e: EconAdmission)
  requires !e.marker
  ensures !ComparableDenominator(e)
{
}

lemma F4_NotExactV2VersionNotComparable(marker: bool, attribution: bool, usage: bool, capture: bool, conserved: bool)
  ensures !ComparableDenominator(EA(false, marker, attribution, usage, capture, conserved))
{
}

lemma F4_ConservedV2Comparable()
  ensures ComparableDenominator(EA(true, true, true, true, true, true))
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

// ========================= F5 — scope / identity ==========================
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

// Same-cut juxtaposition requires EVERY compared component to carry its cut and
// scope and to AGREE; equal revision alone is insufficient.
datatype ScopeCut = SC(present: bool, agrees: bool)

function SameCut(a: ScopeCut, b: ScopeCut): bool {
  a.present && b.present && a.agrees && b.agrees
}

lemma F5_EqualRevisionAloneNotSameCut(a: ScopeCut, b: ScopeCut)
  requires !a.agrees || !b.agrees
  ensures !SameCut(a, b)
{
}

lemma F5_SameCutRequiresBothPresent(a: ScopeCut, b: ScopeCut)
  requires !a.present || !b.present
  ensures !SameCut(a, b)
{
}


// ========================= F6 — graph/time claim soundness ================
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

lemma F6_DepthNeedsWholeGraph(g: GraphFacts, depth: nat)
  requires !ExactWholeGraph(g) && g.valid
  ensures DepthClaimG(g, depth).kind == LowerBound
  ensures DepthClaimG(g, depth).kind != Exact
{
}

// ========================= Non-vacuity / negative witnesses ===============
lemma F6_NonVacuity()
  // complete validated graph => exact depth; different depths differ
  ensures DepthClaimG(GF(true, true, true, true, true, 0, 0, 0, 0), 3) == Count(Exact, Some(3))
  ensures DepthClaimG(GF(true, true, true, true, true, 0, 0, 0, 0), 2) == Count(Exact, Some(2))
  ensures DepthClaimG(GF(true, true, true, true, true, 0, 0, 0, 0), 3) !=
          DepthClaimG(GF(true, true, true, true, true, 0, 0, 0, 0), 2)
  // R08: omitted edge => lower bound, never exact
  ensures DepthClaimG(GF(true, true, true, true, true, 0, 1, 0, 0), 1).kind == LowerBound
  // invalid hierarchy => unavailable, never exact zero depth
  ensures DepthClaimG(GF(true, true, false, false, false, 0, 0, 0, 0), 0) == Count(Unavailable, None)
{
}

lemma F1_F2_F4_PositiveAndNegativeWitnesses()
  // valid known/unknown partition and subtotal (10 vs 100 discriminator)
  ensures BuildMetric(2, 2, 1, 1).Some?
  // R06: inconsistent population => not certified
  ensures BuildMetric(2, 2, 6, 1) == None
  // R06: metric eligible != outer population => not certified
  ensures BuildMetric(3, 2, 1, 1) == None
  // R04: missing marker => not comparable; R05: non-exact v2 version => not comparable
  ensures !ComparableDenominator(EA(true, false, true, true, true, true))
  ensures !ComparableDenominator(EA(false, true, true, true, true, true))
  // valid v2 => comparable
  ensures ComparableDenominator(EA(true, true, true, true, true, true))
  // R07: unknown root => unavailable, known zero => exact 0
  ensures RootCharge(true, false, 0) == Count(Unavailable, None)
  ensures RootCharge(true, true, 0) == Count(Exact, Some(0))
  // F2: valid total 10 and unknown member lower bound
  ensures TotalClaim([KnownCharge(8), KnownCharge(2)]) == Count(Exact, Some(10))
  ensures TotalClaim([KnownCharge(8), UnknownCharge]).kind == LowerBound
{
}

lemma F3_R01_R02_R03_Witnesses()
  // R01: origin not zero / endpoint not at cut => not exact history
  ensures !ExactHistory(TF(true, true, true, false, true, false, true, true, true, true, true, true))
  // complete successor chain from origin 0 to cut => exact history
  ensures ExactHistory(TF(true, true, true, true, true, true, true, true, true, true, true, true))
  // R02: omission => not exact; eviction => not exact
  ensures !ExactHistory(TF(true, true, true, true, true, true, true, false, true, true, true, true))
  ensures !ExactHistory(TF(true, true, true, true, true, true, true, true, false, true, true, true))
  // R03: scope mismatch => not exact history and not same-cut
  ensures !ExactHistory(TF(true, true, false, true, true, true, true, true, true, true, true, true))
  ensures !SameCut(SC(true, false), SC(true, true))
{
}
