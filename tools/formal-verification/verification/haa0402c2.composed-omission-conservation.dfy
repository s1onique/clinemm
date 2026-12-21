// ACT-CLINEMM-HAA-04-02-C2 — COMPOSED OMISSION CONSERVATION.
//
// Origin-aware refinement of the ACT-CLINEMM-HAA-04-02-C1 late aggregate
// byte-budget shaping stage. Production:
//   MessageBuilder.projectEligibleStructuredOperations (stage-1, C1 model)
//   MessageBuilder.truncateToTotalTextBudget -> collectStructuredMutableCandidates
//     -> TruncationCandidate.lateShape -> projectOriginStructuredSlotForByteBudget
//
// The C1 model quantifies the aggregate stage only as `AggStep` (slot length
// non-increasing). That abstraction does NOT forbid a nonempty slot becoming an
// empty unmarked value. C2 replaces it with an explicit ORIGIN-AWARE late-shape
// decision that reprojects from the TRUE ORIGINAL slot text with ONE cumulative
// exact omission marker, or retains the valid prior projection when no truthful
// byte-bounded form fits.
//
// Unit of account: UTF-16 code units (JavaScript string.length) for the char
// cap, and a concrete UTF-8 byte measurement interface (`Utf8Bytes`) for the
// soft byte target. This is NOT a provider token bound.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.
include "haa0402c1.composed-structured-projection.dfy"

// ---------------------------------------------------------------------------
// 0. Production late-shape budget marker + UTF-8 byte-length interface
// ---------------------------------------------------------------------------

// TRUNCATE_MARKER_BUDGET: `\n\n...[truncated <n> chars to fit provider request
// budget]...\n\n`. Same prefix as the default Marker; the suffix is longer.
function BudgetPrefix(): seq<nat> {
  MarkerPrefix()
}

function BudgetSuffix(): seq<nat> {
  [32, 99, 104, 97, 114, 115, 32, 116, 111, 32, 102, 105, 116, 32, 112, 114,
   111, 118, 105, 100, 101, 114, 32, 114, 101, 113, 117, 101, 115, 116, 32,
   98, 117, 100, 103, 101, 116, 93, 46, 46, 46, 10, 10]
}

function BudgetMarker(omitted: nat): seq<nat> {
  BudgetPrefix() + Digits(omitted) + BudgetSuffix()
}

lemma BudgetPrefixAscii()
  ensures forall i :: 0 <= i < |BudgetPrefix()| ==> BudgetPrefix()[i] < 0x80
{
}

lemma BudgetSuffixAscii()
  ensures forall i :: 0 <= i < |BudgetSuffix()| ==> BudgetSuffix()[i] < 0x80
{
}

lemma DigitsAscii(n: nat)
  ensures forall i :: 0 <= i < |Digits(n)| ==> Digits(n)[i] < 0x80
{
  DigitsRange(n);
}

lemma BudgetMarkerAscii(omitted: nat)
  ensures forall i :: 0 <= i < |BudgetMarker(omitted)| ==> BudgetMarker(omitted)[i] < 0x80
{
  BudgetPrefixAscii();
  BudgetSuffixAscii();
  DigitsAscii(omitted);
  var m := BudgetMarker(omitted);
  assert m == BudgetPrefix() + Digits(omitted) + BudgetSuffix();
  var p := |BudgetPrefix()|;
  var d := |Digits(omitted)|;
  forall i | 0 <= i < |m|
    ensures m[i] < 0x80
  {
    if i < p {
      assert m[i] == BudgetPrefix()[i];
    } else if i < p + d {
      assert m[i] == Digits(omitted)[i - p];
    } else {
      assert m[i] == BudgetSuffix()[i - p - d];
    }
  }
}

lemma BudgetMarkerLengthFloor(omitted: nat)
  ensures |BudgetPrefix()| + 1 <= |BudgetMarker(omitted)|
{
  DigitsLength(omitted);
  assert |BudgetMarker(omitted)| == |BudgetPrefix()| + |Digits(omitted)| + |BudgetSuffix()|;
}

lemma BudgetMarkerFloor(omitted: nat)
  ensures |BudgetPrefix()| + 1 + |BudgetSuffix()| <= |BudgetMarker(omitted)|
{
  DigitsLength(omitted);
  assert |BudgetMarker(omitted)| == |BudgetPrefix()| + |Digits(omitted)| + |BudgetSuffix()|;
}

lemma BudgetMarkerLenPositive(omitted: nat)
  ensures |BudgetMarker(omitted)| > 0
{
  BudgetMarkerFloor(omitted);
  assert |BudgetPrefix()| == 16;
}

// ---------------------------------------------------------------------------
// 1. UTF-8 byte measurement interface (matches Buffer.byteLength on UTF-16)
// ---------------------------------------------------------------------------

function Utf8UnitWidth(c: nat): nat {
  if c < 0x80 then 1 else if c < 0x800 then 2 else 3
}

function Utf8Measured(s: seq<nat>, i: nat): nat
  decreases |s| - i
{
  if i >= |s| then 0
  else if i + 1 < |s| && IsHigh(s[i]) && IsLow(s[i + 1]) then
    4 + Utf8Measured(s, i + 2)
  else
    Utf8UnitWidth(s[i]) + Utf8Measured(s, i + 1)
}

function Utf8Bytes(s: seq<nat>): nat {
  Utf8Measured(s, 0)
}

// ---------------------------------------------------------------------------
// 2. Origin-aware late-shape decision (replaces C1's under-specified AggStep)
// ---------------------------------------------------------------------------

datatype LateOutcome =
  | LateUnchanged(text: seq<nat>)
  | LateTruncated(text: seq<nat>, omitted: nat)
  | LateInfeasible

predicate IsValidLateTruncated(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  t: seq<nat>,
  omitted: nat
) {
  var marker := BudgetMarker(omitted);
  |t| <= maxChars &&
  Utf8Bytes(t) <= maxBytes &&
  exists prefixLen: nat, suffixStart: nat ::
    prefixLen <= suffixStart &&
    suffixStart <= |origin| &&
    t == origin[..prefixLen] + marker + origin[suffixStart..] &&
    omitted == |origin| - prefixLen - (|origin| - suffixStart) &&
    SafePrefixBoundary(origin, prefixLen) &&
    SafeSuffixBoundary(origin, suffixStart)
}

datatype LateCandidate =
  LateCandidate(text: seq<nat>, omitted: nat, markerLen: nat, totalChars: nat)

function MakeLateCandidate(origin: seq<nat>, keep: nat): LateCandidate {
  var prefixLen := SafePrefix(origin, keep);
  var suffixStart := SafeSuffixStart(origin, keep, prefixLen);
  var suffixLen := |origin| - suffixStart;
  var omitted := |origin| - prefixLen - suffixLen;
  var marker := BudgetMarker(omitted);
  var text := origin[..prefixLen] + marker + origin[suffixStart..];
  LateCandidate(text, omitted, |marker|, |text|)
}

predicate LateCandidateFits(c: LateCandidate, maxChars: nat, maxBytes: nat) {
  c.markerLen <= maxChars &&
  c.totalChars <= maxChars &&
  Utf8Bytes(c.text) <= maxBytes
}

function LateProjectFrom(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  keep: nat
): LateOutcome
  decreases keep
{
  var c := MakeLateCandidate(origin, keep);
  if LateCandidateFits(c, maxChars, maxBytes) then
    LateTruncated(c.text, c.omitted)
  else if keep == 0 then
    LateInfeasible
  else
    LateProjectFrom(origin, maxChars, maxBytes, keep - 1)
}

function LateUpper(origin: seq<nat>, maxChars: nat, maxBytes: nat): nat {
  var m := if maxChars <= maxBytes then maxChars else maxBytes;
  var half := m / 2;
  if half <= |origin| then half else |origin|
}

function LateProject(origin: seq<nat>, maxChars: nat, maxBytes: nat): LateOutcome {
  if |origin| <= maxChars && Utf8Bytes(origin) <= maxBytes then
    LateUnchanged(origin)
  else
    LateProjectFrom(origin, maxChars, maxBytes, LateUpper(origin, maxChars, maxBytes))
}

function LateSlotValue(origin: seq<nat>, current: seq<nat>, maxBytes: nat): seq<nat> {
  match LateProject(origin, |current|, maxBytes)
  case LateUnchanged(t) => t
  case LateTruncated(t, _) => t
  case LateInfeasible => current
}

// ---------------------------------------------------------------------------
// 3. Single-slot soundness lemmas
// ---------------------------------------------------------------------------

lemma Lemma_MakeLateCandidateValid(origin: seq<nat>, keep: nat)
  ensures
    var c := MakeLateCandidate(origin, keep);
    var p := SafePrefix(origin, keep);
    var s := SafeSuffixStart(origin, keep, p);
    p <= s && s <= |origin| &&
    c.text == origin[..p] + BudgetMarker(c.omitted) + origin[s..] &&
    c.omitted == |origin| - p - (|origin| - s) &&
    SafePrefixBoundary(origin, p) && SafeSuffixBoundary(origin, s) &&
    c.totalChars == |c.text| &&
    c.markerLen == |BudgetMarker(c.omitted)|
{
  var p := SafePrefix(origin, keep);
  SafePrefixProps(origin, keep);
  SafeSuffixProps(origin, keep, p);
  assert p <= |origin|;
}

lemma Lemma_LateProjectFromSound(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  keep: nat
)
  ensures match LateProjectFrom(origin, maxChars, maxBytes, keep)
    case LateTruncated(t, o) => IsValidLateTruncated(origin, maxChars, maxBytes, t, o)
    case LateUnchanged(_) => false
    case LateInfeasible => true
  decreases keep
{
  var c := MakeLateCandidate(origin, keep);
  if LateCandidateFits(c, maxChars, maxBytes) {
    Lemma_MakeLateCandidateValid(origin, keep);
    var p := SafePrefix(origin, keep);
    var s := SafeSuffixStart(origin, keep, p);
    assert c.text == origin[..p] + BudgetMarker(c.omitted) + origin[s..];
    assert c.omitted == |origin| - p - (|origin| - s);
    assert SafePrefixBoundary(origin, p);
    assert SafeSuffixBoundary(origin, s);
    assert c.totalChars == |c.text|;
    assert |c.text| <= maxChars;
    assert Utf8Bytes(c.text) <= maxBytes;
    assert IsValidLateTruncated(origin, maxChars, maxBytes, c.text, c.omitted);
  } else if keep == 0 {
  } else {
    Lemma_LateProjectFromSound(origin, maxChars, maxBytes, keep - 1);
  }
}

lemma Lemma_LateProjectSound(origin: seq<nat>, maxChars: nat, maxBytes: nat)
  ensures match LateProject(origin, maxChars, maxBytes)
    case LateTruncated(t, o) => IsValidLateTruncated(origin, maxChars, maxBytes, t, o)
    case LateUnchanged(t) => t == origin && |origin| <= maxChars
    case LateInfeasible => true
{
  if |origin| <= maxChars && Utf8Bytes(origin) <= maxBytes {
  } else {
    Lemma_LateProjectFromSound(origin, maxChars, maxBytes, LateUpper(origin, maxChars, maxBytes));
  }
}

// C2-F2 (non-enlargement): the late stage never grows a slot beyond the prior
// valid projection, so the single per-occurrence character cap is conserved.
lemma Lemma_LateSlotValueNonEnlarge(origin: seq<nat>, current: seq<nat>, maxBytes: nat)
  ensures |LateSlotValue(origin, current, maxBytes)| <= |current|
{
  var o := LateProject(origin, |current|, maxBytes);
  Lemma_LateProjectSound(origin, |current|, maxBytes);
  match o {
    case LateUnchanged(t) =>
      assert t == origin;
      assert |origin| <= |current|;
      assert LateSlotValue(origin, current, maxBytes) == t;
    case LateTruncated(t, omitted) =>
      assert IsValidLateTruncated(origin, |current|, maxBytes, t, omitted);
      assert |t| <= |current|;
      assert LateSlotValue(origin, current, maxBytes) == t;
    case LateInfeasible =>
      assert LateSlotValue(origin, current, maxBytes) == current;
  }
}

// C2-F1 (non-empty preservation): a nonempty ORIGIN, with a nonempty prior
// projection, can NEVER become an empty slot after the late stage.
lemma Lemma_LateSlotValueNonEmpty(
  origin: seq<nat>,
  current: seq<nat>,
  maxBytes: nat
)
  requires |origin| > 0
  requires |current| > 0
  ensures |LateSlotValue(origin, current, maxBytes)| > 0
{
  var o := LateProject(origin, |current|, maxBytes);
  Lemma_LateProjectSound(origin, |current|, maxBytes);
  match o {
    case LateUnchanged(t) =>
      assert t == origin;
      assert LateSlotValue(origin, current, maxBytes) == t;
    case LateTruncated(t, omitted) =>
      assert IsValidLateTruncated(origin, |current|, maxBytes, t, omitted);
      var p: nat, s: nat :|
        p <= s && s <= |origin| &&
        t == origin[..p] + BudgetMarker(omitted) + origin[s..] &&
        omitted == |origin| - p - (|origin| - s);
      BudgetMarkerLenPositive(omitted);
      assert |BudgetMarker(omitted)| <= |t|;
      assert LateSlotValue(origin, current, maxBytes) == t;
    case LateInfeasible =>
      assert LateSlotValue(origin, current, maxBytes) == current;
      assert |current| > 0;
  }
}

// C2-F1 (partition + marker-not-counted): any emitted late projection partitions
// the ORIGIN into exact retained original units and exact omitted original
// units; the generated marker is separate and NOT counted as retained original.
lemma Theorem_C2_F1_OriginPartition(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat
)
  ensures match LateProject(origin, maxChars, maxBytes)
    case LateTruncated(t, omitted) =>
      (|origin| - omitted) + omitted == |origin| &&
      |t| == (|origin| - omitted) + |BudgetMarker(omitted)| &&
      |BudgetMarker(omitted)| > 0
    case _ => true
{
  Lemma_LateProjectSound(origin, maxChars, maxBytes);
  match LateProject(origin, maxChars, maxBytes) {
    case LateTruncated(t, omitted) =>
      var q: nat, s: nat :|
        q <= s && s <= |origin| &&
        t == origin[..q] + BudgetMarker(omitted) + origin[s..] &&
        omitted == |origin| - q - (|origin| - s);
      BudgetMarkerLenPositive(omitted);
      assert |t| == q + |BudgetMarker(omitted)| + (|origin| - s);
      assert |origin| - omitted == q + (|origin| - s);
      assert |t| == (|origin| - omitted) + |BudgetMarker(omitted)|;
    case _ =>
  }
}

// C2-F2 (byte bound): a feasible late shape obeys its declared byte target and
// the character ceiling.
lemma Theorem_C2_F2_ByteBound(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat
)
  ensures match LateProject(origin, maxChars, maxBytes)
    case LateTruncated(t, o) => Utf8Bytes(t) <= maxBytes && |t| <= maxChars
    case _ => true
{
  Lemma_LateProjectSound(origin, maxChars, maxBytes);
}

// C2-F2 (exact marker floor): a late shape is only emitted when the character
// ceiling can hold the marker floor (prefix + >=1 digit + suffix).
lemma Theorem_C2_F2_MarkerFloor(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat
)
  ensures match LateProject(origin, maxChars, maxBytes)
    case LateTruncated(t, o) =>
      |BudgetPrefix()| + 1 + |BudgetSuffix()| <= maxChars
    case _ => true
{
  Lemma_LateProjectSound(origin, maxChars, maxBytes);
  match LateProject(origin, maxChars, maxBytes) {
    case LateTruncated(t, o) =>
      assert IsValidLateTruncated(origin, maxChars, maxBytes, t, o);
      var p: nat, s: nat :|
        p <= s && s <= |origin| &&
        t == origin[..p] + BudgetMarker(o) + origin[s..] &&
        o == |origin| - p - (|origin| - s);
      BudgetMarkerFloor(o);
      assert |BudgetMarker(o)| <= |t|;
      assert |BudgetMarker(o)| <= maxChars;
    case _ =>
  }
}

lemma Lemma_LateCandidateFailsBelowFloor(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  keep: nat
)
  requires maxChars < |BudgetPrefix()| + 1 + |BudgetSuffix()|
  ensures !LateCandidateFits(MakeLateCandidate(origin, keep), maxChars, maxBytes)
{
  var c := MakeLateCandidate(origin, keep);
  BudgetMarkerFloor(c.omitted);
  assert c.markerLen == |BudgetMarker(c.omitted)|;
  assert c.markerLen > maxChars;
}

lemma Lemma_LateProjectFromAllFail(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  keep: nat
)
  requires maxChars < |BudgetPrefix()| + 1 + |BudgetSuffix()|
  ensures LateProjectFrom(origin, maxChars, maxBytes, keep) == LateInfeasible
  decreases keep
{
  Lemma_LateCandidateFailsBelowFloor(origin, maxChars, maxBytes, keep);
  if keep == 0 {
    assert LateProjectFrom(origin, maxChars, maxBytes, keep) == LateInfeasible;
  } else {
    Lemma_LateProjectFromAllFail(origin, maxChars, maxBytes, keep - 1);
  }
}

// C2-F2 (tiny-target no-fit retains, never erases): if even a truthful marker
// cannot fit the character ceiling, the decision is Infeasible (caller retains
// `current`), so no empty unmarked value is ever produced by erasure.
lemma Theorem_C2_F2_TinyTargetNoFit(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat
)
  requires maxChars < |BudgetPrefix()| + 1 + |BudgetSuffix()|
  requires !(|origin| <= maxChars && Utf8Bytes(origin) <= maxBytes)
  ensures LateProject(origin, maxChars, maxBytes) == LateInfeasible
{
  Lemma_LateProjectFromAllFail(origin, maxChars, maxBytes,
    LateUpper(origin, maxChars, maxBytes));
}

// C2-F2 (nonvacuity): if any feasible keep exists in [0, upper], the decision is
// not Infeasible; it returns a truthful bounded shape (or leaves origin intact).
lemma Lemma_LateProjectFromFeasible(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  keep: nat,
  k: nat
)
  requires k <= keep
  requires LateCandidateFits(MakeLateCandidate(origin, k), maxChars, maxBytes)
  ensures LateProjectFrom(origin, maxChars, maxBytes, keep) != LateInfeasible
  decreases keep
{
  var c := MakeLateCandidate(origin, keep);
  if LateCandidateFits(c, maxChars, maxBytes) {
  } else if keep == 0 {
    assert k == 0;
    assert false;
  } else {
    assert k <= keep - 1;
    Lemma_LateProjectFromFeasible(origin, maxChars, maxBytes, keep - 1, k);
  }
}

lemma Theorem_C2_F2_FeasibleShape(
  origin: seq<nat>,
  maxChars: nat,
  maxBytes: nat,
  k: nat
)
  requires k <= LateUpper(origin, maxChars, maxBytes)
  requires LateCandidateFits(MakeLateCandidate(origin, k), maxChars, maxBytes)
  ensures LateProject(origin, maxChars, maxBytes) != LateInfeasible
{
  if |origin| <= maxChars && Utf8Bytes(origin) <= maxBytes {
  } else {
    Lemma_LateProjectFromFeasible(origin, maxChars, maxBytes,
      LateUpper(origin, maxChars, maxBytes), k);
  }
}

// ---------------------------------------------------------------------------
// 4. Record-level late composition and AggStep (C2-F1 / C2-F3 / C2-F4)
// ---------------------------------------------------------------------------

// One record after the origin-aware late stage: mutable slots are re-projected
// from the TRUE ORIGIN against the prior projection `current`; identity,
// status and facts are conserved; a revision is dropped iff a slot changed.
function LateRecord(
  origin: SRecord,
  current: SRecord,
  resBytes: nat,
  errBytes: nat
): SRecord {
  var nr := LateSlotValue(origin.resultText, current.resultText, resBytes);
  var ne := LateSlotValue(origin.errorText, current.errorText, errBytes);
  var changed := nr != current.resultText || ne != current.errorText;
  var rev := if changed then NoRevision else current.revision;
  SRecord(current.query, nr, ne, current.success, current.factText, rev)
}

predicate LateComposedStep(
  rs: seq<SRecord>,
  ps: seq<SRecord>,
  qs: seq<SRecord>,
  resBytes: seq<nat>,
  errBytes: seq<nat>
) {
  |qs| == |ps| && |ps| == |rs| &&
  forall i :: 0 <= i < |ps| ==>
    qs[i] == LateRecord(rs[i], ps[i], AllocAt(resBytes, i), AllocAt(errBytes, i))
}

lemma Lemma_LateRecordIsAggRecord(
  origin: SRecord,
  current: SRecord,
  resBytes: nat,
  errBytes: nat
)
  ensures AggRecord(current, LateRecord(origin, current, resBytes, errBytes))
{
  Lemma_LateSlotValueNonEnlarge(origin.resultText, current.resultText, resBytes);
  Lemma_LateSlotValueNonEnlarge(origin.errorText, current.errorText, errBytes);
  var nr := LateSlotValue(origin.resultText, current.resultText, resBytes);
  var ne := LateSlotValue(origin.errorText, current.errorText, errBytes);
  var changed := nr != current.resultText || ne != current.errorText;
  if changed {
    assert LateRecord(origin, current, resBytes, errBytes).revision == NoRevision;
  } else {
    assert LateRecord(origin, current, resBytes, errBytes).revision == current.revision;
  }
}

lemma Lemma_LateComposedIsAggStep(
  rs: seq<SRecord>,
  ps: seq<SRecord>,
  qs: seq<SRecord>,
  resBytes: seq<nat>,
  errBytes: seq<nat>
)
  requires LateComposedStep(rs, ps, qs, resBytes, errBytes)
  ensures AggStep(ps, qs)
{
  forall i: nat | 0 <= i < |ps|
    ensures AggRecord(ps[i], qs[i])
  {
    assert qs[i] == LateRecord(rs[i], ps[i], AllocAt(resBytes, i), AllocAt(errBytes, i));
    Lemma_LateRecordIsAggRecord(rs[i], ps[i], AllocAt(resBytes, i), AllocAt(errBytes, i));
  }
}

// ---------------------------------------------------------------------------
// 5. C1 helper lemmas (a truthful stage-1 slot stays nonempty and truthful)
// ---------------------------------------------------------------------------

lemma Lemma_SlotTextNonEmpty(text: seq<nat>, alloc: nat)
  requires |text| > 0
  ensures |SlotText(text, alloc)| > 0
{
  if |text| <= alloc {
    assert SlotText(text, alloc) == text;
  } else {
    Theorem_Project_Bound(text, alloc);
    assert BoundOutcome(text, alloc, Project(text, alloc));
    match Project(text, alloc) {
      case Unchanged(t) =>
        assert t == text;
        assert SlotText(text, alloc) == t;
      case Truncated(t, omitted) =>
        assert IsValidTruncated(text, alloc, t, omitted);
        var p: nat, s: nat :|
          p <= s && s <= |text| &&
          t == text[..p] + Marker(omitted) + text[s..] &&
          omitted == |text| - p - (|text| - s);
        MarkerLengthFloor(omitted);
        assert |Marker(omitted)| <= |t|;
        assert SlotText(text, alloc) == t;
      case Refused =>
        assert SlotText(text, alloc) == text;
    }
  }
}

lemma Lemma_SlotTextTruthful(text: seq<nat>, alloc: nat)
  ensures SlotText(text, alloc) == text ||
          (exists omitted: nat ::
             IsValidTruncated(text, alloc, SlotText(text, alloc), omitted))
{
  if |text| <= alloc {
    assert SlotText(text, alloc) == text;
  } else {
    Theorem_Project_Bound(text, alloc);
    assert BoundOutcome(text, alloc, Project(text, alloc));
    match Project(text, alloc) {
      case Unchanged(t) =>
        assert t == text;
        assert SlotText(text, alloc) == t;
        assert SlotText(text, alloc) == text;
      case Truncated(t, omitted) =>
        assert IsValidTruncated(text, alloc, t, omitted);
        assert SlotText(text, alloc) == t;
        assert IsValidTruncated(text, alloc, SlotText(text, alloc), omitted);
      case Refused =>
        assert SlotText(text, alloc) == text;
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Composed slot truthfulness (C2-F1)
// ---------------------------------------------------------------------------

ghost predicate TruthfulSlot(
  origin: seq<nat>,
  current: seq<nat>,
  alloc: nat,
  maxBytes: nat,
  final: seq<nat>
) {
  final == origin ||
  (exists o: nat :: IsValidTruncated(origin, alloc, final, o)) ||
  (exists o: nat :: IsValidLateTruncated(origin, |current|, maxBytes, final, o))
}

ghost predicate ComposedTruthfulSlot(
  origin: seq<nat>,
  current: seq<nat>,
  maxBytes: nat,
  final: seq<nat>
) {
  final == origin ||
  (exists a: nat, o: nat :: IsValidTruncated(origin, a, final, o)) ||
  (exists o: nat :: IsValidLateTruncated(origin, |current|, maxBytes, final, o))
}

lemma Lemma_TruthfulSlotImpliesComposed(
  origin: seq<nat>,
  current: seq<nat>,
  alloc: nat,
  maxBytes: nat,
  final: seq<nat>
)
  requires TruthfulSlot(origin, current, alloc, maxBytes, final)
  ensures ComposedTruthfulSlot(origin, current, maxBytes, final)
{
  if final == origin {
  } else if exists o: nat :: IsValidTruncated(origin, alloc, final, o) {
    var o: nat :| IsValidTruncated(origin, alloc, final, o);
    assert IsValidTruncated(origin, alloc, final, o);
  } else {
    assert exists o: nat :: IsValidLateTruncated(origin, |current|, maxBytes, final, o);
  }
}

lemma Lemma_LateSlotValueTruthful(
  origin: seq<nat>,
  current: seq<nat>,
  alloc: nat,
  maxBytes: nat
)
  requires current == SlotText(origin, alloc)
  ensures TruthfulSlot(origin, current, alloc, maxBytes,
    LateSlotValue(origin, current, maxBytes))
{
  var o := LateProject(origin, |current|, maxBytes);
  Lemma_LateProjectSound(origin, |current|, maxBytes);
  if o.LateUnchanged? {
    assert o == LateUnchanged(origin);
    assert LateSlotValue(origin, current, maxBytes) == origin;
  } else if o.LateTruncated? {
    assert IsValidLateTruncated(origin, |current|, maxBytes, o.text, o.omitted);
    assert LateSlotValue(origin, current, maxBytes) == o.text;
  } else {
    assert o == LateInfeasible;
    assert LateSlotValue(origin, current, maxBytes) == current;
    Lemma_SlotTextTruthful(origin, alloc);
    if current == origin {
    } else {
      assert exists omitted: nat :: IsValidTruncated(origin, alloc, current, omitted);
    }
  }
}

lemma Lemma_ComposedSlotNonEmpty(
  origin: seq<nat>,
  current: seq<nat>,
  alloc: nat,
  maxBytes: nat
)
  requires current == SlotText(origin, alloc)
  requires |origin| > 0
  ensures |LateSlotValue(origin, current, maxBytes)| > 0
{
  Lemma_SlotTextNonEmpty(origin, alloc);
  assert |current| > 0;
  Lemma_LateSlotValueNonEmpty(origin, current, maxBytes);
}

// C2-F3 support: a failed soft attempt (Infeasible) retains the prior slot
// exactly — it cannot spuriously change the supporting slot or its revision.
lemma Lemma_LateInfeasibleRetains(
  origin: seq<nat>,
  current: seq<nat>,
  maxBytes: nat
)
  requires LateProject(origin, |current|, maxBytes) == LateInfeasible
  ensures LateSlotValue(origin, current, maxBytes) == current
{
}

lemma Lemma_LateNoOpKeepsRevision(
  origin: SRecord,
  current: SRecord,
  resBytes: nat,
  errBytes: nat
)
  requires LateSlotValue(origin.resultText, current.resultText, resBytes) == current.resultText
  requires LateSlotValue(origin.errorText, current.errorText, errBytes) == current.errorText
  ensures LateRecord(origin, current, resBytes, errBytes).revision == current.revision
{
}

// ---------------------------------------------------------------------------
// 7. Sequence-level composed theorems (C2-F1 / C2-F3 / C2-F4)
// ---------------------------------------------------------------------------

// C2-F1 — ORIGIN AND TRUTHFUL COMPOSED OMISSION.
// Over the per-occurrence projection `ps` and the origin-aware late shaping
// `qs`: every final mutable slot is a truthful projection of the TRUE ORIGIN
// (unchanged, a valid stage-1 truncation, or a valid late origin truncation
// with exact retained/omitted original units and a separate marker), and a
// nonempty origin can never become a silent empty slot.
lemma Theorem_C2_F1_ComposedOmission(
  rs: seq<SRecord>,
  cap: nat,
  ps: seq<SRecord>,
  qs: seq<SRecord>,
  resBytes: seq<nat>,
  errBytes: seq<nat>
)
  requires ProjectStructured(rs, cap) == SProjected(ps)
  requires LateComposedStep(rs, ps, qs, resBytes, errBytes)
  ensures |qs| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    ComposedTruthfulSlot(rs[i].resultText, ps[i].resultText,
      AllocAt(resBytes, i), qs[i].resultText) &&
    ComposedTruthfulSlot(rs[i].errorText, ps[i].errorText,
      AllocAt(errBytes, i), qs[i].errorText)
  ensures forall i :: 0 <= i < |rs| ==>
    (|rs[i].resultText| > 0 ==> |qs[i].resultText| > 0) &&
    (|rs[i].errorText| > 0 ==> |qs[i].errorText| > 0)
{
  if CountedOriginal(rs) <= cap {
    assert false;
  } else if ProtectedOf(rs) > cap {
    assert false;
  } else {
    var budget := cap - ProtectedOf(rs);
    var slots := SlotsOf(rs);
    var minTotal := MinimumTotal(slots);
    if budget == 0 || minTotal > budget {
      assert false;
    } else {
      var allocs := AllocFrom(slots, budget - minTotal);
      assert ps == ApplySlots(rs, allocs);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      forall i: nat | 0 <= i < |rs|
        ensures ComposedTruthfulSlot(rs[i].resultText, ps[i].resultText,
                  AllocAt(resBytes, i), qs[i].resultText) &&
                ComposedTruthfulSlot(rs[i].errorText, ps[i].errorText,
                  AllocAt(errBytes, i), qs[i].errorText)
        ensures (|rs[i].resultText| > 0 ==> |qs[i].resultText| > 0) &&
                (|rs[i].errorText| > 0 ==> |qs[i].errorText| > 0)
      {
        assert qs[i] == LateRecord(rs[i], ps[i], AllocAt(resBytes, i), AllocAt(errBytes, i));
        assert qs[i].resultText ==
          LateSlotValue(rs[i].resultText, ps[i].resultText, AllocAt(resBytes, i));
        assert qs[i].errorText ==
          LateSlotValue(rs[i].errorText, ps[i].errorText, AllocAt(errBytes, i));
        var ares := AllocAt(allocs, 2 * i);
        var aerr := AllocAt(allocs, 2 * i + 1);
        Lemma_ApplyIdentity(rs, allocs, 0, i);
        assert ps[i].resultText == SlotText(rs[i].resultText, ares);
        assert ps[i].errorText == SlotText(rs[i].errorText, aerr);
        Lemma_LateSlotValueTruthful(rs[i].resultText, ps[i].resultText, ares, AllocAt(resBytes, i));
        Lemma_LateSlotValueTruthful(rs[i].errorText, ps[i].errorText, aerr, AllocAt(errBytes, i));
        Lemma_TruthfulSlotImpliesComposed(rs[i].resultText, ps[i].resultText,
          ares, AllocAt(resBytes, i), qs[i].resultText);
        Lemma_TruthfulSlotImpliesComposed(rs[i].errorText, ps[i].errorText,
          aerr, AllocAt(errBytes, i), qs[i].errorText);
        if |rs[i].resultText| > 0 {
          Lemma_ComposedSlotNonEmpty(rs[i].resultText, ps[i].resultText, ares, AllocAt(resBytes, i));
        }
        if |rs[i].errorText| > 0 {
          Lemma_ComposedSlotNonEmpty(rs[i].errorText, ps[i].errorText, aerr, AllocAt(errBytes, i));
        }
      }
    }
  }
}

// C2-F3 — REVISION AND COMPOSITION.
// Any actual invalidating change drops the revision; unchanged slots keep the
// exact assertion; no stale revision survives downstream shaping; an already
// invalidated revision (NoRevision at stage 1) cannot be restored by the late
// stage. Composes on C1-F3 through AggStep(p, q).
lemma Theorem_C2_F3_ComposedRevision(
  rs: seq<SRecord>,
  cap: nat,
  ps: seq<SRecord>,
  qs: seq<SRecord>,
  resBytes: seq<nat>,
  errBytes: seq<nat>
)
  requires ProjectStructured(rs, cap) == SProjected(ps)
  requires LateComposedStep(rs, ps, qs, resBytes, errBytes)
  ensures |qs| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    (match qs[i].revision
     case NoRevision => true
     case Revision(t) =>
       rs[i].revision == Revision(t) &&
       qs[i].resultText == rs[i].resultText &&
       qs[i].errorText == rs[i].errorText)
  ensures forall i :: 0 <= i < |rs| ==>
    ((qs[i].resultText != rs[i].resultText || qs[i].errorText != rs[i].errorText)
      ==> qs[i].revision == NoRevision)
  ensures forall i :: 0 <= i < |rs| ==>
    ((qs[i].resultText == rs[i].resultText && qs[i].errorText == rs[i].errorText)
      ==> qs[i].revision == rs[i].revision)
  ensures forall i :: 0 <= i < |rs| ==>
    (ps[i].revision == NoRevision ==> qs[i].revision == NoRevision)
{
  Lemma_LateComposedIsAggStep(rs, ps, qs, resBytes, errBytes);
  Theorem_C1_F3_ComposedRevision(rs, cap, ps, qs);
  forall i: nat | 0 <= i < |rs|
    ensures (ps[i].revision == NoRevision ==> qs[i].revision == NoRevision)
  {
    assert AggRecord(ps[i], qs[i]);
    match ps[i].revision {
      case NoRevision =>
        assert qs[i].revision == NoRevision;
      case Revision(_) =>
    }
  }
}

// C2-F4 — FINAL ADMISSION AND CANONICAL IDENTITY.
// The selected admission decision cannot admit a malformed or refused eligible
// projection: the composed final occurrence stays bounded by the ONE cap, keeps
// identity/status/facts exact, and a stage-1 refusal is never reinterpreted.
lemma Theorem_C2_F4_ComposedAdmission(
  rs: seq<SRecord>,
  cap: nat,
  ps: seq<SRecord>,
  qs: seq<SRecord>,
  resBytes: seq<nat>,
  errBytes: seq<nat>
)
  requires ProjectStructured(rs, cap) == SProjected(ps)
  requires LateComposedStep(rs, ps, qs, resBytes, errBytes)
  ensures DecideStructuredAdmission(rs, cap) == SAdmit(ps)
  ensures CountedOriginal(qs) <= cap
  ensures |qs| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    qs[i].query == rs[i].query &&
    qs[i].success == rs[i].success &&
    qs[i].factText == rs[i].factText
{
  Lemma_LateComposedIsAggStep(rs, ps, qs, resBytes, errBytes);
  Theorem_C1_F4_ComposedAdmission(rs, cap, ps, qs);
}

lemma Theorem_C2_F4_RefusalAuthority(rs: seq<SRecord>, cap: nat)
  ensures (ProjectStructured(rs, cap) == SRefused) ==>
            DecideStructuredAdmission(rs, cap) == SRefuse(rs, cap)
  ensures (ProjectStructured(rs, cap) == SRefused) ==>
            !MayDispatchStructured(rs, cap)
{
  Theorem_S6_AdmissionAuthority(rs, cap);
}

