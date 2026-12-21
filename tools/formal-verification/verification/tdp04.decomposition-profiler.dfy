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

// ===========================================================================
// ACT-CLINEMM-TDP-04-C2 — COMPOSED ADMISSION AUTHORITY (C2-F1 .. C2-F4)
// ===========================================================================
// The composed admission authority is modeled (C2-F1..C2-F4) over FINITE
// normalized inputs that the runtime parser supplies:
//   - the envelope declaration (supported or not);
//   - per-component class (v2 / legacy v1 / unsupported);
//   - the component's own scope identity agreement and own cut agreement with
//     the SELECTED capture (never a bare revision equality);
//   - a metric's population tuple and its DISJOINT partition count/amount
//     sequences (checked sums bounded by the safe-integer limit).
// Every claim is a pure function of those inputs, so the negative (R09-R12)
// and positive instances are executable and non-vacuous. JSON/ZIP/UTF-8/I/O
// and the runtime interpreter are NOT proved here (PROVED_ABSTRACT_CONTRACT).

datatype Envelope = Envelope(declaredVersion: nat, supported: bool)

datatype ComponentClass = V2 | LegacyV1 | Unsupported

// Normalized admission input for ONE optional component. `scopeMatches` is the
// composed session+task identity comparison; `cutPresent` / `cutMatchesSelected`
// are the component's own declared cut and its agreement with the SELECTED cut.
datatype ComponentInput = CI(
  present: bool,
  cls: ComponentClass,
  scopeMatches: bool,
  cutPresent: bool,
  cutMatchesSelected: bool
)

datatype Status = SAdmitted | SLegacy | SAbsent | SInvalid

// C2-F1 — component admission. A component is qualified for the selected
// capture only under a SUPPORTED envelope AND when its own scope identity and
// cut agree with the selected capture. Equal revision alone is insufficient and
// an unsupported envelope refuses every nested component even when the nested
// class is v2.
function AdmitComponent(e: Envelope, c: ComponentInput): Status {
  if !c.present then SAbsent
  else if c.cls == Unsupported then SInvalid
  else if !e.supported then SInvalid
  else if !c.scopeMatches || !c.cutPresent || !c.cutMatchesSelected then SInvalid
  else if c.cls == LegacyV1 then SLegacy
  else SAdmitted
}

function ComponentQualified(s: Status): bool {
  s == SAdmitted || s == SLegacy
}

// A generic nested claim: certified ONLY under a supported envelope and a
// qualified (admitted, or historically-readable legacy) component.
function NestedClaim(e: Envelope, c: ComponentInput, value: nat): Option<nat> {
  if e.supported && ComponentQualified(AdmitComponent(e, c)) then Some(value) else None
}

lemma C2_F1_CertifiedImpliesEnvelopeAndQualification(e: Envelope, c: ComponentInput, v: nat)
  requires NestedClaim(e, c, v).Some?
  ensures e.supported
  ensures ComponentQualified(AdmitComponent(e, c))
{
}

lemma C2_F1_UnsupportedEnvelopeNoNestedClaim(e: Envelope, c: ComponentInput, v: nat)
  requires !e.supported
  ensures NestedClaim(e, c, v) == None
{
}

lemma C2_F1_RejectedComponentNoNestedClaim(e: Envelope, c: ComponentInput, v: nat)
  requires !ComponentQualified(AdmitComponent(e, c))
  ensures NestedClaim(e, c, v) == None
{
}

// C2-F2 — a SELECTED-CAPTURE claim requires admitted status: supported envelope,
// v2 class, present, matching scope identity and a matching present cut.
function SelectedCaptureAdmitted(e: Envelope, c: ComponentInput): bool {
  e.supported && AdmitComponent(e, c) == SAdmitted
}

lemma C2_F2_SelectedCaptureRequiresScopeAndCut(e: Envelope, c: ComponentInput)
  requires SelectedCaptureAdmitted(e, c)
  ensures e.supported && c.present
  ensures c.scopeMatches && c.cutPresent && c.cutMatchesSelected
  ensures c.cls == V2
  ensures AdmitComponent(e, c) == SAdmitted
{
  assert AdmitComponent(e, c) == SAdmitted;
}

lemma C2_F2_EqualCutOtherScopeNotAdmitted(e: Envelope, c: ComponentInput)
  requires e.supported && c.present && c.cls == V2 && c.cutPresent && c.cutMatchesSelected && !c.scopeMatches
  ensures !SelectedCaptureAdmitted(e, c)
  ensures AdmitComponent(e, c) == SInvalid
{
}

lemma C2_F2_MissingCutNotAdmitted(e: Envelope, c: ComponentInput)
  requires !c.cutPresent
  ensures !SelectedCaptureAdmitted(e, c)
  ensures AdmitComponent(e, c) != SAdmitted
{
}

// C2-F4 — dependent claims. Depth, emitted-set share, settlement and
// service-duration claims are pure functions of the composed admission.
function DepthClaim(e: Envelope, c: ComponentInput, depth: nat, exactWhole: bool): Count {
  if !SelectedCaptureAdmitted(e, c) then Count(Unavailable, None)
  else if c.cls != V2 then Count(Unavailable, None)
  else if exactWhole then Count(Exact, Some(depth))
  else Count(LowerBound, Some(depth))
}

datatype Share = Share(kind: Kind, num: Option<nat>, den: Option<nat>)

// An EXACT whole-task share needs a qualified graph AND the validated
// complete/conserved denominator; otherwise the emitted-set ratio is CENSORED
// (the emitted denominator may under-count the whole task, so the ratio may be
// HIGHER than the whole-task ratio — it is never a lower bound on it).
function ShareClaim(e: Envelope, c: ComponentInput, num: nat, den: nat, exactWhole: bool): Share {
  if !SelectedCaptureAdmitted(e, c) then Share(Unavailable, None, None)
  else if den == 0 then Share(Unavailable, None, Some(0))
  else if exactWhole then Share(Exact, Some(num), Some(den))
  else Share(RightCensored, Some(num), Some(den))
}

function SettledClaim(e: Envelope, c: ComponentInput, verified: nat): Count {
  if !SelectedCaptureAdmitted(e, c) then Count(Unavailable, None)
  else Count(Exact, Some(verified))
}

function ServiceDurationClaim(e: Envelope, c: ComponentInput, subtotal: nat, exact: bool): Count {
  if !e.supported then Count(Unavailable, None)
  else if AdmitComponent(e, c) == SLegacy then Count(NonComparable, None)
  else if AdmitComponent(e, c) != SAdmitted then Count(Unavailable, None)
  else if !exact then Count(Unavailable, None)
  else if subtotal <= MaxSafe then Count(KnownSubtotal, Some(subtotal))
  else Count(Invalid, None)
}

// C2-F3 — metric population and DISJOINT partition tuples.
datatype EconMetric = EM(
  eligible: nat,
  known: nat,
  unknown: nat,
  outerEligible: nat,
  knownSubtotal: nat,
  partitionKnownCounts: seq<nat>,
  partitionSubtotals: seq<nat>,
  partitionsWellFormed: bool
)

function MetricPopulationConserved(m: EconMetric): bool {
  m.known + m.unknown == m.eligible && m.eligible == m.outerEligible
}

// Checked cross-level conservation: the partition sequence must be well formed,
// both checked sums must stay within the safe-integer bound, and they must
// equal the metric known count and metric known subtotal respectively.
function MetricCrossConserved(m: EconMetric): bool {
  m.partitionsWellFormed &&
  Sum(m.partitionKnownCounts) <= MaxSafe &&
  Sum(m.partitionSubtotals) <= MaxSafe &&
  Sum(m.partitionKnownCounts) == m.known &&
  Sum(m.partitionSubtotals) == m.knownSubtotal
}

// The metric's certified known subtotal requires: a supported envelope, an
// ADMITTED (selected-capture) economics component, within-metric population
// conservation AND metric-to-partition conservation.
function MetricCertified(e: Envelope, c: ComponentInput, m: EconMetric): Option<nat> {
  if !SelectedCaptureAdmitted(e, c) then None
  else if !MetricPopulationConserved(m) then None
  else if !MetricCrossConserved(m) then None
  else Some(m.knownSubtotal)
}

// A partition/owner (child) subtotal is certified ONLY when the parent metric
// is certified: a broken parent guard leaves NO certified child subtotal.
function PartitionClaim(e: Envelope, c: ComponentInput, m: EconMetric, childSubtotal: nat): Option<nat> {
  if MetricCertified(e, c, m).None? then None else Some(childSubtotal)
}

lemma C2_F3_CertifiedMetricConervesPopulation(e: Envelope, c: ComponentInput, m: EconMetric)
  requires MetricCertified(e, c, m).Some?
  ensures m.known + m.unknown == m.eligible
  ensures m.eligible == m.outerEligible
{
  assert MetricPopulationConserved(m);
}

lemma C2_F3_CertifiedMetricImpliesCrossConservation(e: Envelope, c: ComponentInput, m: EconMetric)
  requires MetricCertified(e, c, m).Some?
  ensures m.partitionsWellFormed
  ensures Sum(m.partitionKnownCounts) == m.known
  ensures Sum(m.partitionSubtotals) == m.knownSubtotal
  ensures Sum(m.partitionSubtotals) <= MaxSafe
{
  assert MetricCrossConserved(m);
}

lemma C2_F3_OverflowOrMalformedNeverCertifies(e: Envelope, c: ComponentInput, m: EconMetric)
  requires Sum(m.partitionSubtotals) > MaxSafe || !m.partitionsWellFormed
  ensures MetricCertified(e, c, m) == None
  ensures PartitionClaim(e, c, m, m.knownSubtotal) == None
{
  assert !MetricCrossConserved(m);
}

lemma C2_F3_ChildNeverCertifiedWhenParentDenied(e: Envelope, c: ComponentInput, m: EconMetric, child: nat)
  requires MetricCertified(e, c, m) == None
  ensures PartitionClaim(e, c, m, child) == None
{
}

lemma C2_F4_InvalidEconomicsInvalidatesMetricChildAndDuration(
  e: Envelope, c: ComponentInput, m: EconMetric, child: nat, subtotal: nat, exact: bool)
  requires AdmitComponent(e, c) == SInvalid || AdmitComponent(e, c) == SAbsent
  ensures MetricCertified(e, c, m) == None
  ensures PartitionClaim(e, c, m, child) == None
  ensures ServiceDurationClaim(e, c, subtotal, exact) == Count(Unavailable, None)
{
  assert !SelectedCaptureAdmitted(e, c);
}

lemma C2_F4_RejectedGraphInvalidatesDependentClaims(
  e: Envelope, c: ComponentInput, depth: nat, exactWhole: bool, num: nat, den: nat, verified: nat)
  requires !SelectedCaptureAdmitted(e, c)
  ensures DepthClaim(e, c, depth, exactWhole) == Count(Unavailable, None)
  ensures ShareClaim(e, c, num, den, exactWhole) == Share(Unavailable, None, None)
  ensures SettledClaim(e, c, verified) == Count(Unavailable, None)
{
}

lemma C2_F4_EmittedShareIsCensoredNotLowerBound()
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, false).kind == RightCensored
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, false).kind != LowerBound
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, true).kind == Exact
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 0, 0, true) == Share(Unavailable, None, Some(0))
{
}

// ================= C2 finite normalized inputs (executable witnesses) ======
function SupportedEnv(): Envelope { Envelope(4, true) }
function UnsupportedEnv(): Envelope { Envelope(99, false) }
function LegacyEnv(): Envelope { Envelope(1, true) }

function AdmittedGraph(): ComponentInput { CI(true, V2, true, true, true) }
function WrongScopeGraph(): ComponentInput { CI(true, V2, false, true, true) }
function WrongCutGraph(): ComponentInput { CI(true, V2, true, true, false) }
function MissingCutGraph(): ComponentInput { CI(true, V2, true, false, false) }
function LegacyComponent(): ComponentInput { CI(true, LegacyV1, true, true, true) }
function UnsupportedClassComponent(): ComponentInput { CI(true, Unsupported, true, true, true) }
function AdmittedEconomics(): ComponentInput { CI(true, V2, true, true, true) }
function WrongCutEconomics(): ComponentInput { CI(true, V2, true, true, false) }
function MissingCutEconomics(): ComponentInput { CI(true, V2, true, false, false) }
function AdmittedTimeline(): ComponentInput { CI(true, V2, true, true, true) }

function ConsistentMetric(sub: nat): EconMetric {
  EM(2, 1, 1, 2, sub, [1], [sub], true)
}
// R12 — metric known subtotal 10, sole partition populationSubtotal 50: the
// partition is INTERNALLY conserved (50 = 50 + 0 + 0) but inconsistent.
function R12Metric(): EconMetric {
  EM(2, 1, 1, 2, 10, [1], [50], true)
}
function MalformedPartitionMetric(): EconMetric {
  EM(2, 1, 1, 2, 10, [1], [10], false)
}
function OverflowPartitionMetric(): EconMetric {
  EM(2, 1, 1, 2, MaxSafe + 1, [1], [MaxSafe, 1], true)
}
function UnknownPopulationMetric(): EconMetric {
  EM(2, 1, 1, 2, 10, [1], [10], true)
}

// ================= C2 positive and negative finite witnesses ===============
lemma C2_PositiveAdmittedEquivalent()
  ensures AdmitComponent(SupportedEnv(), AdmittedGraph()) == SAdmitted
  ensures SelectedCaptureAdmitted(SupportedEnv(), AdmittedGraph())
  ensures DepthClaim(SupportedEnv(), AdmittedGraph(), 1, true) == Count(Exact, Some(1))
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, true) == Share(Exact, Some(8), Some(10))
  ensures SettledClaim(SupportedEnv(), AdmittedGraph(), 0) == Count(Exact, Some(0))
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(10)) == Some(10)
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(10), 10) == Some(10)
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(100)) == Some(100)
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(100), 100) == Some(100)
  ensures ServiceDurationClaim(SupportedEnv(), AdmittedEconomics(), 120, true) == Count(KnownSubtotal, Some(120))
{
  assert Sum([10]) == 10;
  assert Sum([100]) == 100;
  assert Sum([1]) == 1;
}

lemma C2_R09_WrongScopeGraphNotAdmitted()
  ensures AdmitComponent(SupportedEnv(), WrongScopeGraph()) == SInvalid
  ensures !SelectedCaptureAdmitted(SupportedEnv(), WrongScopeGraph())
  ensures DepthClaim(SupportedEnv(), WrongScopeGraph(), 1, true) == Count(Unavailable, None)
  ensures ShareClaim(SupportedEnv(), WrongScopeGraph(), 8, 10, true) == Share(Unavailable, None, None)
  ensures SettledClaim(SupportedEnv(), WrongScopeGraph(), 0) == Count(Unavailable, None)
  // the independently admitted section keeps its claim
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(10)) == Some(10)
{
  assert Sum([10]) == 10;
  assert Sum([1]) == 1;
}

lemma C2_R10_WrongCutEconomicsNotAdmitted()
  ensures AdmitComponent(SupportedEnv(), WrongCutEconomics()) == SInvalid
  ensures !SelectedCaptureAdmitted(SupportedEnv(), WrongCutEconomics())
  ensures MetricCertified(SupportedEnv(), WrongCutEconomics(), ConsistentMetric(10)) == None
  ensures PartitionClaim(SupportedEnv(), WrongCutEconomics(), ConsistentMetric(10), 10) == None
  ensures ServiceDurationClaim(SupportedEnv(), WrongCutEconomics(), 120, true) == Count(Unavailable, None)
  // the independently admitted graph section keeps its exact claims
  ensures DepthClaim(SupportedEnv(), AdmittedGraph(), 1, true) == Count(Exact, Some(1))
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, true) == Share(Exact, Some(8), Some(10))
{
}

lemma C2_R11_UnsupportedEnvelopeAuthorizesNothing()
  ensures AdmitComponent(UnsupportedEnv(), AdmittedGraph()) == SInvalid
  ensures AdmitComponent(UnsupportedEnv(), AdmittedEconomics()) == SInvalid
  ensures NestedClaim(UnsupportedEnv(), AdmittedGraph(), 10) == None
  ensures DepthClaim(UnsupportedEnv(), AdmittedGraph(), 1, true) == Count(Unavailable, None)
  ensures ShareClaim(UnsupportedEnv(), AdmittedGraph(), 8, 10, true) == Share(Unavailable, None, None)
  ensures SettledClaim(UnsupportedEnv(), AdmittedTimeline(), 0) == Count(Unavailable, None)
  ensures MetricCertified(UnsupportedEnv(), AdmittedEconomics(), ConsistentMetric(10)) == None
  ensures PartitionClaim(UnsupportedEnv(), AdmittedEconomics(), ConsistentMetric(10), 10) == None
  ensures ServiceDurationClaim(UnsupportedEnv(), AdmittedEconomics(), 120, true) == Count(Unavailable, None)
{
}

lemma C2_R12_ConservedChildInconsistentWithMetricNotCertified()
  ensures PartitionConserved(50, [50], 0, 0)
  ensures MetricPopulationConserved(R12Metric())
  ensures !MetricCrossConserved(R12Metric())
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), R12Metric()) == None
{
  assert Sum([50]) == 50;
  assert Sum([1]) == 1;
}

lemma C2_R12_OwnerChildNotCertified()
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), R12Metric()) == None
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), R12Metric(), 50) == None
{
  assert Sum([50]) == 50;
  assert Sum([1]) == 1;
}

lemma C2_R12_PositiveConsistentStillCertified()
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(10)) == Some(10)
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), ConsistentMetric(100)) == Some(100)
  // admitted independent graph section stays exact
  ensures DepthClaim(SupportedEnv(), AdmittedGraph(), 1, true) == Count(Exact, Some(1))
  ensures ShareClaim(SupportedEnv(), AdmittedGraph(), 8, 10, true) == Share(Exact, Some(8), Some(10))
{
  assert Sum([1]) == 1;
  assert Sum([10]) == 10;
  assert Sum([100]) == 100;
}

lemma C2_F3_UnknownAndLossControls()
  // known=1, unknown=1, eligible=2 stays exactly that (known zero distinct
  // from unknown); a consistent partition certifies its known subtotal only.
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), UnknownPopulationMetric()) == Some(10)
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), UnknownPopulationMetric(), 10) == Some(10)
  // malformed partition and overflowed checked sums never certify
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), MalformedPartitionMetric()) == None
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), MalformedPartitionMetric(), 10) == None
  ensures MetricCertified(SupportedEnv(), AdmittedEconomics(), OverflowPartitionMetric()) == None
  ensures PartitionClaim(SupportedEnv(), AdmittedEconomics(), OverflowPartitionMetric(), 50) == None
{
  assert Sum([1]) == 1;
  assert Sum([10]) == 10;
  assert Sum([MaxSafe, 1]) == MaxSafe + 1;
  assert MaxSafe + 1 > MaxSafe;
}

lemma C2_F1_LegacyRemainsHistoricallyNonComparable()
  ensures AdmitComponent(LegacyEnv(), LegacyComponent()) == SLegacy
  ensures ComponentQualified(AdmitComponent(LegacyEnv(), LegacyComponent()))
  ensures NestedClaim(LegacyEnv(), LegacyComponent(), 10) == Some(10)
  // legacy is NEVER comparable: economics/metric and service duration deny it
  ensures MetricCertified(LegacyEnv(), LegacyComponent(), ConsistentMetric(10)) == None
  ensures ServiceDurationClaim(LegacyEnv(), LegacyComponent(), 120, true) == Count(NonComparable, None)
{
}

lemma C2_F2_MissingCutAndUnsupportedClassControls()
  ensures AdmitComponent(SupportedEnv(), MissingCutGraph()) == SInvalid
  ensures DepthClaim(SupportedEnv(), MissingCutGraph(), 1, true) == Count(Unavailable, None)
  ensures AdmitComponent(SupportedEnv(), WrongCutGraph()) == SInvalid
  ensures ShareClaim(SupportedEnv(), WrongCutGraph(), 8, 10, true) == Share(Unavailable, None, None)
  ensures AdmitComponent(SupportedEnv(), MissingCutEconomics()) == SInvalid
  ensures MetricCertified(SupportedEnv(), MissingCutEconomics(), ConsistentMetric(10)) == None
  ensures AdmitComponent(SupportedEnv(), UnsupportedClassComponent()) == SInvalid
  ensures NestedClaim(SupportedEnv(), UnsupportedClassComponent(), 10) == None
{
}
