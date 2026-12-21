// ACT-CLINEMM-HAA-04-03-C6-C1 — SCOPE COMPARABILITY (C6-L1) AND NARROW E3
// GATE COMPOSITION — EXECUTABLE PURE MODEL.
//
// PRODUCTION CORRESPONDENCE:
//   classifyScopeComparability   (sdk/packages/core/src/observability/
//                                 pck-cache-latency/context-economics-bridge.ts)
//   REQUIRED_SCOPE_DIMENSIONS / INVARIANT_SCOPE_DIMENSIONS (same file)
//   classifyGatedRequestSeries   (same file), which delegates its positive
//                                 decisions to classifyRequestSeries in
//                                 context-economics-attribution.ts
//
// This file INCLUDES the verified HAA-04-03 E3 kernel model
// (`haa0403.context-economics-attribution.dfy`) and reuses its `Surface`,
// `SeriesClass` and `ClassifySeries` unchanged. It adds ONLY the scope
// comparability decision (C6-L1) and the narrow gate composition (C1-L3g).
//
// ABSTRACT VALUE DOMAIN AND NORMALIZATION PRECONDITION:
//   The typed production boundary for one dimension is `string | undefined`
//   (an optional string fact). The model represents a MISSING dimension by the
//   explicit `FactValue` constructor `FactAbsent` and a PRESENT dimension by
//   `FactKnown(value: string)` with REAL Dafny string equality (`==`) as the value
//   equality (the implementation compares with JavaScript `!==`).
//   The implementation performs NO normalization, trimming or emptiness check
//   on a supplied fact: `left !== undefined && right !== undefined` is the
//   only "present" test. A supplied empty string (`""`) or any other text is
//   therefore an ESTABLISHED value at this seam, not an absent fact, and the
//   model does NOT silently demand a stronger domain (non-empty / truthful
//   text). Truthfulness of a supplied scope string is a PRODUCER obligation
//   recorded in the ACT report; it is not checked by this decision.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403.context-economics-attribution.dfy"

// ---------------------------------------------------------------------------
// C6-L1 — the EXPLICIT, EXHAUSTIVE required scope roster
// ---------------------------------------------------------------------------

// The nine declared scope dimensions. The datatype has exactly these
// constructors, so the roster is finite and enumerable.
datatype ScopeDim =
  | TaskId
  | ModelId
  | RequestedProviderId
  | ServingProviderId
  | ContextEpoch
  | ProviderRoute
  | RequestFormat
  | InstructionsDigest
  | ToolSchemaDigest

// The exact ORDERED roster from the frozen C6 repair. Comparability is decided
// over EVERY listed dimension, never over whichever keys happen to be present.
function Roster(): seq<ScopeDim> {
  [
    TaskId,
    ModelId,
    RequestedProviderId,
    ServingProviderId,
    ContextEpoch,
    ProviderRoute,
    RequestFormat,
    InstructionsDigest,
    ToolSchemaDigest
  ]
}

// A position function used to prove the roster is exact (no missing and no
// duplicate dimension).
function DimIndex(d: ScopeDim): nat {
  match d
  case TaskId => 0
  case ModelId => 1
  case RequestedProviderId => 2
  case ServingProviderId => 3
  case ContextEpoch => 4
  case ProviderRoute => 5
  case RequestFormat => 6
  case InstructionsDigest => 7
  case ToolSchemaDigest => 8
}

// The ONE declared invariant dimension of the single-task scope contract.
// It is NOT a claim of task ownership and creates no cross-scope join: the
// capture admission must establish owner scope independently.
function IsInvariant(d: ScopeDim): bool {
  d == TaskId
}

lemma DimIndexRoster(i: nat)
  requires 0 <= i < 9
  ensures DimIndex(Roster()[i]) == i
{
  assert Roster() == [
    TaskId,
    ModelId,
    RequestedProviderId,
    ServingProviderId,
    ContextEpoch,
    ProviderRoute,
    RequestFormat,
    InstructionsDigest,
    ToolSchemaDigest
  ];
  if i == 0 {
    assert Roster()[0] == TaskId;
    assert DimIndex(TaskId) == 0;
  } else if i == 1 {
    assert Roster()[1] == ModelId;
    assert DimIndex(ModelId) == 1;
  } else if i == 2 {
    assert Roster()[2] == RequestedProviderId;
    assert DimIndex(RequestedProviderId) == 2;
  } else if i == 3 {
    assert Roster()[3] == ServingProviderId;
    assert DimIndex(ServingProviderId) == 3;
  } else if i == 4 {
    assert Roster()[4] == ContextEpoch;
    assert DimIndex(ContextEpoch) == 4;
  } else if i == 5 {
    assert Roster()[5] == ProviderRoute;
    assert DimIndex(ProviderRoute) == 5;
  } else if i == 6 {
    assert Roster()[6] == RequestFormat;
    assert DimIndex(RequestFormat) == 6;
  } else if i == 7 {
    assert Roster()[7] == InstructionsDigest;
    assert DimIndex(InstructionsDigest) == 7;
  } else {
    assert i == 8;
    assert Roster()[8] == ToolSchemaDigest;
    assert DimIndex(ToolSchemaDigest) == 8;
  }
}

lemma RosterIndexed()
  ensures |Roster()| == 9
  ensures forall d: ScopeDim :: 0 <= DimIndex(d) < |Roster()| && Roster()[DimIndex(d)] == d
{
  assert |Roster()| == 9;
}

lemma RosterDistinct()
  ensures forall i, j :: 0 <= i < j < |Roster()| ==> Roster()[i] != Roster()[j]
{
  forall i, j | 0 <= i < j < |Roster()|
    ensures Roster()[i] != Roster()[j]
  {
    DimIndexRoster(i);
    DimIndexRoster(j);
  }
}

lemma RosterComplete()
  ensures forall d: ScopeDim :: d in Roster()
{
  forall d: ScopeDim
    ensures d in Roster()
  {
    RosterIndexed();
    assert 0 <= DimIndex(d) < |Roster()|;
    assert Roster()[DimIndex(d)] == d;
  }
}

// C1-L1a (roster): exact finite roster — nine dimensions, all distinct, and
// every constructor of the dimension type is a member.
lemma C1_L1a_RosterExact()
  ensures |Roster()| == 9
  ensures forall d: ScopeDim :: d in Roster()
  ensures forall i, j :: 0 <= i < j < |Roster()| ==> Roster()[i] != Roster()[j]
{
  RosterIndexed();
  RosterComplete();
  RosterDistinct();
}

// ---------------------------------------------------------------------------
// Presence-aware facts over the typed boundary
// ---------------------------------------------------------------------------

// A dimension is either ABSENT (undefined at the typed boundary) or KNOWN with
// an established string value. An empty string is a KNOWN value, exactly as
// the implementation treats it.
datatype FactValue = FactAbsent | FactKnown(value: string)

function ValueOf(f: FactValue): string {
  if f.FactKnown? then f.value else ""
}

// `NoFacts` models the WHOLE fact object being absent (undefined) on a side;
// `Facts(values)` models a present object carrying the present dimensions.
datatype ObservedFacts = NoFacts | Facts(values: map<ScopeDim, FactValue>)

function FactOf(values: map<ScopeDim, FactValue>, d: ScopeDim): FactValue {
  if d in values then values[d] else FactAbsent
}

function BothKnown(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim): bool {
  FactOf(left, d).FactKnown? && FactOf(right, d).FactKnown?
}

function Disagrees(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim): bool {
  BothKnown(left, right, d) && ValueOf(FactOf(left, d)) != ValueOf(FactOf(right, d))
}

// The one declared invariant dimension (taskId) is exempt from the presence
// requirement, but NOT from a known disagreement.
function BothKnownOrInvariant(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim): bool {
  BothKnown(left, right, d) || IsInvariant(d)
}

// ---------------------------------------------------------------------------
// C1-L1 — the total deterministic comparability classification
// ---------------------------------------------------------------------------

datatype ScopeComparability = Compatible | Changed | ScopeUnknown

// The classification over the explicit ordered roster, mirroring the
// implementation's sequential scan semantics: a known disagreement on ANY
// dimension yields Changed immediately; otherwise a missing non-invariant
// dimension marks comparability unestablished; otherwise a positive established
// comparison yields Compatible.
function Scan(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  dims: seq<ScopeDim>,
  established: bool,
  unestablished: bool
): ScopeComparability
  decreases dims
{
  if |dims| == 0 then
    if unestablished then ScopeUnknown
    else if established then Compatible
    else ScopeUnknown
  else
    var d := dims[0];
    var l := FactOf(left, d);
    var r := FactOf(right, d);
    if l.FactKnown? && r.FactKnown? then
      if l.value != r.value then Changed
      else Scan(left, right, dims[1..], true, unestablished)
    else if IsInvariant(d) then
      Scan(left, right, dims[1..], established, unestablished)
    else
      Scan(left, right, dims[1..], established, true)
}

function Classify(previous: ObservedFacts, current: ObservedFacts): ScopeComparability {
  if previous.Facts? && current.Facts? then
    Scan(previous.values, current.values, Roster(), false, false)
  else
    ScopeUnknown
}

// Declarative (order-oblivious) summaries of the scanned roster, used to state
// the contract properties independently of the scan order.
function AnyDisagreement(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>): bool
  decreases dims
{
  if |dims| == 0 then false
  else Disagrees(left, right, dims[0]) || AnyDisagreement(left, right, dims[1..])
}

function AnyNonInvariantAbsence(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>): bool
  decreases dims
{
  if |dims| == 0 then false
  else (!IsInvariant(dims[0]) && !BothKnown(left, right, dims[0])) || AnyNonInvariantAbsence(left, right, dims[1..])
}

function AnyEstablishedComparison(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>): bool
  decreases dims
{
  if |dims| == 0 then false
  else BothKnown(left, right, dims[0]) || AnyEstablishedComparison(left, right, dims[1..])
}

// C1-L1a (classification): the comparability classification is TOTAL (every
// input pair yields one of the three classes). Determinism is intrinsic to a
// Dafny function.
lemma C1_L1a_TotalDeterministic(previous: ObservedFacts, current: ObservedFacts)
  ensures Classify(previous, current) == Compatible || Classify(previous, current) == Changed || Classify(previous, current) == ScopeUnknown
{
}

// C1-L1a (absence of fact object): an absent complete fact object on either
// side yields unknown.
lemma C1_L1a_AbsentFactObjectUnknown(previous: ObservedFacts, current: ObservedFacts)
  requires previous.NoFacts? || current.NoFacts?
  ensures Classify(previous, current) == ScopeUnknown
{
}

// ---------------------------------------------------------------------------
// Declarative summaries and the characterization of the sequential scan
// ---------------------------------------------------------------------------

lemma AnyDisagreementMember(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>, d: ScopeDim)
  requires d in dims && Disagrees(left, right, d)
  ensures AnyDisagreement(left, right, dims)
  decreases dims
{
  if dims[0] == d {
  } else {
    assert d in dims[1..];
    AnyDisagreementMember(left, right, dims[1..], d);
  }
}

lemma AnyNonInvariantAbsenceMember(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>, d: ScopeDim)
  requires d in dims
  requires !IsInvariant(d) && !BothKnown(left, right, d)
  ensures AnyNonInvariantAbsence(left, right, dims)
  decreases dims
{
  if dims[0] == d {
  } else {
    assert d in dims[1..];
    AnyNonInvariantAbsenceMember(left, right, dims[1..], d);
  }
}

lemma AnyEstablishedComparisonMember(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>, d: ScopeDim)
  requires d in dims
  requires BothKnown(left, right, d)
  ensures AnyEstablishedComparison(left, right, dims)
  decreases dims
{
  if dims[0] == d {
  } else {
    assert d in dims[1..];
    AnyEstablishedComparisonMember(left, right, dims[1..], d);
  }
}

// The scan IS the declarative contract: a known disagreement anywhere yields
// Changed (even in conjunction with absent facts); otherwise an unestablished
// non-invariant dimension yields ScopeUnknown; otherwise a positive established
// comparison yields Compatible; otherwise ScopeUnknown.
lemma ScanCharacterizes(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  dims: seq<ScopeDim>,
  established: bool,
  unestablished: bool
)
  ensures Scan(left, right, dims, established, unestablished) ==
    (if AnyDisagreement(left, right, dims) then Changed
     else if unestablished || AnyNonInvariantAbsence(left, right, dims) then ScopeUnknown
     else if established || AnyEstablishedComparison(left, right, dims) then Compatible
     else ScopeUnknown)
  decreases dims
{
  if |dims| == 0 {
  } else {
    var d := dims[0];
    var rest := dims[1..];
    if FactOf(left, d).FactKnown? && FactOf(right, d).FactKnown? {
      if ValueOf(FactOf(left, d)) != ValueOf(FactOf(right, d)) {
        assert Disagrees(left, right, d);
        assert AnyDisagreement(left, right, dims);
      } else {
        assert !Disagrees(left, right, d);
        assert BothKnown(left, right, d);
        assert AnyEstablishedComparison(left, right, dims);
        assert AnyDisagreement(left, right, dims) == AnyDisagreement(left, right, rest);
        assert AnyNonInvariantAbsence(left, right, dims) == AnyNonInvariantAbsence(left, right, rest);
        ScanCharacterizes(left, right, rest, true, unestablished);
      }
    } else if IsInvariant(d) {
      assert !Disagrees(left, right, d);
      assert AnyDisagreement(left, right, dims) == AnyDisagreement(left, right, rest);
      assert AnyNonInvariantAbsence(left, right, dims) == AnyNonInvariantAbsence(left, right, rest);
      assert AnyEstablishedComparison(left, right, dims) == AnyEstablishedComparison(left, right, rest);
      ScanCharacterizes(left, right, rest, established, unestablished);
    } else {
      assert !Disagrees(left, right, d);
      assert AnyDisagreement(left, right, dims) == AnyDisagreement(left, right, rest);
      assert AnyNonInvariantAbsence(left, right, dims);
      assert AnyEstablishedComparison(left, right, dims) == AnyEstablishedComparison(left, right, rest);
      ScanCharacterizes(left, right, rest, established, true);
    }
  }
}

// C1-L1b — a KNOWN disagreement on ANY roster dimension entails Changed,
// including taskId and in conjunction with missing other facts.
lemma C1_L1b_KnownDisagreementEntailsChanged(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  requires d in Roster() && Disagrees(left, right, d)
  ensures Classify(Facts(left), Facts(right)) == Changed
{
  AnyDisagreementMember(left, right, Roster(), d);
  ScanCharacterizes(left, right, Roster(), false, false);
}

lemma C1_L1b_TaskIdKnownMismatchEntailsChanged(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>)
  requires FactOf(left, TaskId).FactKnown? && FactOf(right, TaskId).FactKnown?
  requires ValueOf(FactOf(left, TaskId)) != ValueOf(FactOf(right, TaskId))
  ensures Classify(Facts(left), Facts(right)) == Changed
{
  assert Disagrees(left, right, TaskId);
  assert TaskId in Roster();
  C1_L1b_KnownDisagreementEntailsChanged(left, right, TaskId);
}

// C1-L1c — the absence of ANY non-invariant required dimension on either or
// both sides entails ScopeUnknown when there is no established disagreement.
lemma C1_L1c_MissingNonInvariantEntailsUnknown(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  requires d in Roster() && !IsInvariant(d) && !BothKnown(left, right, d)
  requires !AnyDisagreement(left, right, Roster())
  ensures Classify(Facts(left), Facts(right)) == ScopeUnknown
{
  AnyNonInvariantAbsenceMember(left, right, Roster(), d);
  ScanCharacterizes(left, right, Roster(), false, false);
}

lemma C1_L1c_MissingOneEntailsUnknown(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  requires d in Roster() && !IsInvariant(d)
  requires FactOf(left, d).FactKnown? != FactOf(right, d).FactKnown?
  requires !AnyDisagreement(left, right, Roster())
  ensures Classify(Facts(left), Facts(right)) == ScopeUnknown
{
  C1_L1c_MissingNonInvariantEntailsUnknown(left, right, d);
}

lemma C1_L1c_MissingBothEntailsUnknown(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  requires d in Roster() && !IsInvariant(d)
  requires !FactOf(left, d).FactKnown? && !FactOf(right, d).FactKnown?
  requires !AnyDisagreement(left, right, Roster())
  ensures Classify(Facts(left), Facts(right)) == ScopeUnknown
{
  C1_L1c_MissingNonInvariantEntailsUnknown(left, right, d);
}

lemma C1_L1c_InvariantIsTaskIdOnly(d: ScopeDim)
  ensures IsInvariant(d) <==> d == TaskId
{
}

// C1-L1d — Compatible iff all applicable facts are established equal, with no
// known disagreement and a POSITIVE established comparison (nonvacuity).
lemma C1_L1d_CompatibleIff(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>)
  ensures Classify(Facts(left), Facts(right)) == Compatible
     <==> (!AnyNonInvariantAbsence(left, right, Roster())
           && !AnyDisagreement(left, right, Roster())
           && AnyEstablishedComparison(left, right, Roster()))
{
  ScanCharacterizes(left, right, Roster(), false, false);
}

// Nonvacuity witnesses for the three classes.
function FullFacts(v: string): map<ScopeDim, FactValue> {
  map[TaskId := FactKnown(v), ModelId := FactKnown(v), RequestedProviderId := FactKnown(v),
      ServingProviderId := FactKnown(v), ContextEpoch := FactKnown(v), ProviderRoute := FactKnown(v),
      RequestFormat := FactKnown(v), InstructionsDigest := FactKnown(v), ToolSchemaDigest := FactKnown(v)]
}

function PartialFacts(v: string): map<ScopeDim, FactValue> {
  map[TaskId := FactKnown(v), ModelId := FactKnown(v), RequestedProviderId := FactKnown(v)]
}

lemma C1_L1d_NonvacuityCompatible()
  ensures Classify(Facts(FullFacts("v1")), Facts(FullFacts("v1"))) == Compatible
{
  C1_L1d_CompatibleIff(FullFacts("v1"), FullFacts("v1"));
}

lemma C1_L1d_NonvacuityChanged()
  ensures Classify(Facts(FullFacts("v1")), Facts(FullFacts("v2"))) == Changed
{
  C1_L1b_KnownDisagreementEntailsChanged(FullFacts("v1"), FullFacts("v2"), TaskId);
}

lemma C1_L1d_NonvacuityUnknown()
  ensures Classify(Facts(PartialFacts("v1")), Facts(PartialFacts("v1"))) == ScopeUnknown
{
  C1_L1d_CompatibleIff(PartialFacts("v1"), PartialFacts("v1"));
}

// ---------------------------------------------------------------------------
// C1-L1e — symmetry, order conservation, and absence-never-agreement
// ---------------------------------------------------------------------------

lemma DisagreesSymmetric(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  ensures Disagrees(left, right, d) == Disagrees(right, left, d)
{
}

lemma BothKnownSymmetric(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  ensures BothKnown(left, right, d) == BothKnown(right, left, d)
{
}

lemma AnyDisagreementSymmetric(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>)
  ensures AnyDisagreement(left, right, dims) == AnyDisagreement(right, left, dims)
  decreases dims
{
  if |dims| != 0 {
    DisagreesSymmetric(left, right, dims[0]);
    AnyDisagreementSymmetric(left, right, dims[1..]);
  }
}

lemma AnyNonInvariantAbsenceSymmetric(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>)
  ensures AnyNonInvariantAbsence(left, right, dims) == AnyNonInvariantAbsence(right, left, dims)
  decreases dims
{
  if |dims| != 0 {
    BothKnownSymmetric(left, right, dims[0]);
    AnyNonInvariantAbsenceSymmetric(left, right, dims[1..]);
  }
}

lemma AnyEstablishedComparisonSymmetric(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, dims: seq<ScopeDim>)
  ensures AnyEstablishedComparison(left, right, dims) == AnyEstablishedComparison(right, left, dims)
  decreases dims
{
  if |dims| != 0 {
    BothKnownSymmetric(left, right, dims[0]);
    AnyEstablishedComparisonSymmetric(left, right, dims[1..]);
  }
}

lemma C1_L1e_Symmetric(previous: ObservedFacts, current: ObservedFacts)
  ensures Classify(previous, current) == Classify(current, previous)
{
  if previous.Facts? && current.Facts? {
    ScanCharacterizes(previous.values, current.values, Roster(), false, false);
    ScanCharacterizes(current.values, previous.values, Roster(), false, false);
    AnyDisagreementSymmetric(previous.values, current.values, Roster());
    AnyNonInvariantAbsenceSymmetric(previous.values, current.values, Roster());
    AnyEstablishedComparisonSymmetric(previous.values, current.values, Roster());
  }
}

lemma C1_L1e_FieldOrderConserved(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  reordered: map<ScopeDim, FactValue>
)
  requires reordered == left
  ensures Classify(Facts(left), Facts(right)) == Classify(Facts(reordered), Facts(right))
{
}

// Absence can NEVER manufacture agreement: a non-invariant dimension absent on
// either or both sides makes Compatible unreachable.
lemma C1_L1e_AbsenceNeverCompatible(left: map<ScopeDim, FactValue>, right: map<ScopeDim, FactValue>, d: ScopeDim)
  requires d in Roster() && !IsInvariant(d) && !BothKnown(left, right, d)
  ensures Classify(Facts(left), Facts(right)) != Compatible
{
  if AnyDisagreement(left, right, Roster()) {
    ScanCharacterizes(left, right, Roster(), false, false);
  } else {
    C1_L1c_MissingNonInvariantEntailsUnknown(left, right, d);
  }
}

// Facts added can refine unknown: an incomplete scope is Unknown while the
// complete equal scope over the same values is Compatible.
lemma C1_L1e_FactsAddedRefineUnknown()
  ensures Classify(Facts(PartialFacts("v1")), Facts(PartialFacts("v1"))) == ScopeUnknown
  ensures Classify(Facts(FullFacts("v1")), Facts(FullFacts("v1"))) == Compatible
{
  C1_L1d_NonvacuityUnknown();
  C1_L1d_NonvacuityCompatible();
}

// ---------------------------------------------------------------------------
// C1-L3g — the NARROW COMPOSITION with the incumbent E3 gate decision kernel
// ---------------------------------------------------------------------------

// The three predecessor-presence values of the gate (`classifyGatedRequestSeries`).
datatype PredecessorPresence = PredecessorObserved | PredecessorNone | PredecessorUnknown

// The three logical-identity relations of the gate.
datatype LogicalIdentityRelation = IdentitySame | IdentityDistinct | IdentityUnknown

// The gate, mirroring `classifyGatedRequestSeries` in the bridge, and
// delegating every positive classification to the INCLUDED E3 kernel
// `ClassifySeries` unchanged (no second decision layer).
function GateClassify(
  predecessor: PredecessorPresence,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  surface: Surface
): SeriesClass {
  if predecessor == PredecessorUnknown then UnknownClass
  else if predecessor == PredecessorNone then ClassifySeries(false, false, false, surface)
  else if scope == ScopeUnknown then UnknownClass
  else if scope == Changed then ClassifySeries(true, true, false, surface)
  else if identity == IdentityUnknown then UnknownClass
  else ClassifySeries(true, false, identity == IdentitySame, surface)
}

// C1-L3g (a): for an OBSERVED predecessor, an UNKNOWN scope can NEVER produce a
// positive series relation (no retry, no fresh, no replaced, no conflict, no
// scope-changed).
lemma C1_L3g_ObservedUnknownScopeNoPositive(identity: LogicalIdentityRelation, surface: Surface)
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) == UnknownClass
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != RetrySameSurface
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != FreshIdenticalSurface
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != FreshAppend
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != SurfaceReplaced
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != Conflict
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, surface) != ScopeChanged
{
}

// C1-L3g (b): for an observed predecessor, a KNOWN scope change yields the
// kernel's scope-changed (a boundary is not inferred continuity).
lemma C1_L3g_ObservedChangedScopeYieldsScopeChanged(identity: LogicalIdentityRelation, surface: Surface)
  ensures GateClassify(PredecessorObserved, identity, Changed, surface) == ScopeChanged
{
}

// C1-L3g (c): for a COMPATIBLE scope, the incumbent identity/surface gate and
// the E3 decision are conserved exactly.
lemma C1_L3g_CompatibleConservesKernel(identity: LogicalIdentityRelation, surface: Surface)
  requires identity != IdentityUnknown
  ensures GateClassify(PredecessorObserved, identity, Compatible, surface)
        == ClassifySeries(true, false, identity == IdentitySame, surface)
{
}

lemma C1_L3g_CompatibleUnknownIdentityIsUnknown(surface: Surface)
  ensures GateClassify(PredecessorObserved, IdentityUnknown, Compatible, surface) == UnknownClass
{
}

// C1-L3g (d): earlier predecessor precedence is preserved — an UNKNOWN
// predecessor stays unknown even when the scope is compatible or changed, and a
// positively established ABSENCE of predecessor remains the observed-first
// classification.
lemma C1_L3g_PredecessorUnknownPrecedence(identity: LogicalIdentityRelation, scope: ScopeComparability, surface: Surface)
  ensures GateClassify(PredecessorUnknown, identity, scope, surface) == UnknownClass
{
}

lemma C1_L3g_PredecessorNonePrecedence(identity: LogicalIdentityRelation, scope: ScopeComparability, surface: Surface)
  ensures GateClassify(PredecessorNone, identity, scope, surface) == FirstObservation
{
}

// C1-L3g (e): composition through the actual Classify result over the roster.
lemma C1_L3g_ComposedUnknownScopeNoPositive(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  identity: LogicalIdentityRelation,
  surface: Surface
)
  requires Classify(Facts(left), Facts(right)) == ScopeUnknown
  ensures GateClassify(PredecessorObserved, identity, Classify(Facts(left), Facts(right)), surface) == UnknownClass
{
}

lemma C1_L3g_ComposedChangedScopeYieldsScopeChanged(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  identity: LogicalIdentityRelation,
  surface: Surface
)
  requires Classify(Facts(left), Facts(right)) == Changed
  ensures GateClassify(PredecessorObserved, identity, Classify(Facts(left), Facts(right)), surface) == ScopeChanged
{
}

lemma C1_L3g_ComposedCompatibleConservesKernel(
  left: map<ScopeDim, FactValue>,
  right: map<ScopeDim, FactValue>,
  identity: LogicalIdentityRelation,
  surface: Surface
)
  requires Classify(Facts(left), Facts(right)) == Compatible
  requires identity != IdentityUnknown
  ensures GateClassify(PredecessorObserved, identity, Classify(Facts(left), Facts(right)), surface)
        == ClassifySeries(true, false, identity == IdentitySame, surface)
{
}
