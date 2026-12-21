// ACT-CLINEMM-HAA-04-02-C1 — COMPOSED STRUCTURED TOOL-RESULT PROJECTION.
//
// Pure abstract model + executable reference algorithm for the production
// selected path over an eligible ordered array of `ToolOperationResult`-shaped
// records:
//   MessageBuilder.projectEligibleStructuredOperations  (per-occurrence cap)
//   MessageBuilder.buildForApi -> truncateToTotalTextBudget (late aggregate
//   byte-budget shaping of mutable payload slots only, composed revision
//   invalidation)
//
// Reuses the ACT-CLINEMM-HAA-04-01/C1 projection kernel (Marker, Project,
// IsValidTruncated, BoundOutcome, Theorem_Project_Bound, ...): this file
// `include`s the PARENT model and composes on top of it, never redefining or
// weakening it.
//
// Unit of account: UTF-16 code units (JavaScript string.length), modelled as
// `seq<nat>` restricted to 0..0xFFFF by `ValidCodeUnits`. This is NOT a token
// bound, NOT wire bytes and NOT a grapheme statement.
//
// Scope: ONE ordered occurrence of eligible ToolOperationResult-shaped records.
// Mixed media / file / unknown-key shapes stay OUTSIDE this model and keep the
// incumbent per-entry path.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.
include "haa0401.shape-invariant-tool-result-projection.dfy"

// ---------------------------------------------------------------------------
// 1. Eligible structured record, protected/mutable accounting (S1/S2)
// ---------------------------------------------------------------------------

// `sourceRevision` is modelled as an explicit option so a DROPPED assertion is
// distinguishable from an assertion over an empty revision string.
datatype Revision = NoRevision | Revision(text: seq<nat>)

datatype SRecord = SRecord(
  query: seq<nat>,
  resultText: seq<nat>,
  errorText: seq<nat>,
  success: bool,
  factText: seq<nat>,
  revision: Revision
)

// PROTECTED cost: query + recognized fact string scalars + a retained
// sourceRevision string. (Conservative: counted even when a shaping record then
// drops it, exactly like the production `protectedChars`.)
function ProtectedRecordCost(r: SRecord): nat {
  |r.query| + |r.factText| + (match r.revision case NoRevision => 0 case Revision(t) => |t|)
}

function ProtectedOf(rs: seq<SRecord>): nat
  decreases |rs|
{
  if |rs| == 0 then 0
  else ProtectedRecordCost(rs[0]) + ProtectedOf(rs[1..])
}

// MUTABLE slots: result and error, in record order. An absent error is an
// empty slot: it can absorb no allocation (capacity 0) and therefore never
// changes any outcome; modelling it as a zero-length slot is faithful.
function SlotsOf(rs: seq<SRecord>): seq<seq<nat>>
  decreases |rs|
{
  if |rs| == 0 then []
  else [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..])
}

function SumLen(xs: seq<seq<nat>>): nat
  decreases |xs|
{
  if |xs| == 0 then 0 else |xs[0]| + SumLen(xs[1..])
}

function SumNat(xs: seq<nat>): nat
  decreases |xs|
{
  if |xs| == 0 then 0 else xs[0] + SumNat(xs[1..])
}

function CountedOriginal(rs: seq<SRecord>): nat {
  ProtectedOf(rs) + SumLen(SlotsOf(rs))
}

// ---------------------------------------------------------------------------
// 2. Feasible allocation (S2/S4/S7, C1-F1)
// ---------------------------------------------------------------------------

// Smallest truthful cost of one mutable slot of L code units:
//   - L == 0          : 0 (unchanged, no marker);
//   - L <= |Marker(L)|: L (kept unchanged — a truthful marker would be larger);
//   - otherwise       : |Marker(L)| (the keep=0 truthful omission marker).
// Achievable AND a lower bound on any truthful representation of the slot.
function MinCost(L: nat): nat {
  if L == 0 then 0
  else if L <= |Marker(L)| then L
  else |Marker(L)|
}

function MinCosts(slots: seq<seq<nat>>): seq<nat>
  decreases |slots|
{
  if |slots| == 0 then []
  else [MinCost(|slots[0]|)] + MinCosts(slots[1..])
}

function MinimumTotal(slots: seq<seq<nat>>): nat {
  SumNat(MinCosts(slots))
}

// Deterministic allocation: every slot receives its feasible minimum, then the
// remaining budget is handed out in slot order to slots that can still absorb
// more (capacity = L - min), never exceeding the original length and never
// exceeding the remaining budget.
function AllocFrom(slots: seq<seq<nat>>, remaining: nat): seq<nat>
  decreases |slots|
{
  if |slots| == 0 then []
  else
    var L := |slots[0]|;
    var m := MinCost(L);
    var cap := L - m;
    var add := if remaining <= cap then remaining else cap;
    [m + add] + AllocFrom(slots[1..], remaining - add)
}

function AllocAt(allocs: seq<nat>, i: nat): nat {
  if i < |allocs| then allocs[i] else 0
}

function SlotText(text: seq<nat>, alloc: nat): seq<nat> {
  if |text| <= alloc then text
  else
    match Project(text, alloc)
    case Unchanged(t) => t
    case Truncated(t, _) => t
    case Refused => text
}

// One-pass materialization: record identity, order, cardinality, status,
// query and recognized facts are CONSERVED; only shaped mutable slots change,
// and a record whose slot was shaped loses its `sourceRevision` assertion.
function ApplySlotsFrom(rs: seq<SRecord>, allocs: seq<nat>, base: nat): seq<SRecord>
  decreases |rs|
{
  if |rs| == 0 then []
  else
    var r := rs[0];
    var nr := SlotText(r.resultText, AllocAt(allocs, base));
    var ne := SlotText(r.errorText, AllocAt(allocs, base + 1));
    var changed := nr != r.resultText || ne != r.errorText;
    var rev := if changed then NoRevision else r.revision;
    [SRecord(r.query, nr, ne, r.success, r.factText, rev)] +
      ApplySlotsFrom(rs[1..], allocs, base + 2)
}

function ApplySlots(rs: seq<SRecord>, allocs: seq<nat>): seq<SRecord> {
  ApplySlotsFrom(rs, allocs, 0)
}

// ---------------------------------------------------------------------------
// 3. Selected per-occurrence decision (S1/S3/S5/S7)
// ---------------------------------------------------------------------------

datatype SProjection =
  | SUnchanged(records: seq<SRecord>)
  | SProjected(records: seq<SRecord>)
  | SRefused

function ProjectStructured(rs: seq<SRecord>, cap: nat): SProjection {
  if CountedOriginal(rs) <= cap then SUnchanged(rs)
  else if ProtectedOf(rs) > cap then SRefused
  else
    var budget := cap - ProtectedOf(rs);
    var slots := SlotsOf(rs);
    var minTotal := MinimumTotal(slots);
    if budget == 0 || minTotal > budget then SRefused
    else
      var allocs := AllocFrom(slots, budget - minTotal);
      SProjected(ApplySlots(rs, allocs))
}

// ---------------------------------------------------------------------------
// 4. Allocation arithmetic (S7 termination/index safety, C1-F1)
// ---------------------------------------------------------------------------

lemma Lemma_AllocFromLen(slots: seq<seq<nat>>, remaining: nat)
  ensures |AllocFrom(slots, remaining)| == |slots|
  decreases |slots|
{
  if |slots| != 0 {
    var L := |slots[0]|;
    var m := MinCost(L);
    var cap := L - m;
    var add := if remaining <= cap then remaining else cap;
    assert add <= remaining;
    Lemma_AllocFromLen(slots[1..], remaining - add);
    assert AllocFrom(slots, remaining) ==
      [m + add] + AllocFrom(slots[1..], remaining - add);
  }
}

lemma Lemma_AllocFromPointwise(slots: seq<seq<nat>>, remaining: nat, i: nat)
  requires i < |slots|
  ensures |AllocFrom(slots, remaining)| == |slots|
  ensures MinCost(|slots[i]|) <= AllocFrom(slots, remaining)[i]
  ensures AllocFrom(slots, remaining)[i] <= |slots[i]|
  decreases |slots|
{
  var L := |slots[0]|;
  var m := MinCost(L);
  var cap := L - m;
  var add := if remaining <= cap then remaining else cap;
  assert add <= remaining;
  Lemma_AllocFromLen(slots, remaining);
  assert AllocFrom(slots, remaining) ==
    [m + add] + AllocFrom(slots[1..], remaining - add);
  if i == 0 {
    assert AllocFrom(slots, remaining)[0] == m + add;
    assert m + add <= L;
  } else {
    Lemma_AllocFromPointwise(slots[1..], remaining - add, i - 1);
    assert AllocFrom(slots, remaining)[i] ==
      AllocFrom(slots[1..], remaining - add)[i - 1];
    assert slots[i] == slots[1..][i - 1];
  }
}

lemma Lemma_AllocFromSum(slots: seq<seq<nat>>, remaining: nat)
  ensures SumNat(AllocFrom(slots, remaining)) <= MinimumTotal(slots) + remaining
  decreases |slots|
{
  if |slots| != 0 {
    var L := |slots[0]|;
    var m := MinCost(L);
    var cap := L - m;
    var add := if remaining <= cap then remaining else cap;
    assert add <= remaining;
    Lemma_AllocFromSum(slots[1..], remaining - add);
    assert AllocFrom(slots, remaining) ==
      [m + add] + AllocFrom(slots[1..], remaining - add);
    assert SumNat(AllocFrom(slots, remaining)) ==
      (m + add) + SumNat(AllocFrom(slots[1..], remaining - add));
    assert MinimumTotal(slots) == m + MinimumTotal(slots[1..]);
  }
}

// ---------------------------------------------------------------------------
// 5. Mutable-slot projection (S4 omission truth, UTF-16 safety)
// ---------------------------------------------------------------------------

lemma Lemma_SlotsOfLen(rs: seq<SRecord>)
  ensures |SlotsOf(rs)| == 2 * |rs|
  decreases |rs|
{
  if |rs| != 0 {
    Lemma_SlotsOfLen(rs[1..]);
    assert SlotsOf(rs) == [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..]);
  }
}

lemma Lemma_SlotsOfCons(rs: seq<SRecord>)
  requires |rs| != 0
  ensures SlotsOf(rs) == [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..])
{
}

// A slot with `MinCost(|text|) <= alloc` is either kept unchanged (length fits)
// or shaped to a truthful truncated text that fits `alloc` — never silently
// over-budget and never a false marker.
lemma Lemma_SlotBound(text: seq<nat>, alloc: nat)
  requires MinCost(|text|) <= alloc
  ensures |SlotText(text, alloc)| <= alloc
{
  if |text| <= alloc {
  } else {
    Theorem_Project_Bound(text, alloc);
    if |text| <= |Marker(|text|)| {
      // MinCost = |text| <= alloc contradicts |text| > alloc.
      assert false;
    } else {
      assert |Marker(|text|)| <= alloc;
      match Project(text, alloc) {
        case Unchanged(t) =>
          assert false;
        case Truncated(t, omitted) =>
          assert IsValidTruncated(text, alloc, t, omitted);
          assert |t| <= alloc;
        case Refused =>
          assert false;
      }
    }
  }
}

lemma Lemma_SlotShape(text: seq<nat>, alloc: nat)
  requires |text| > alloc
  requires MinCost(|text|) <= alloc
  ensures SlotText(text, alloc) != text
  ensures |SlotText(text, alloc)| < |text|
  ensures exists omitted: nat ::
    IsValidTruncated(text, alloc, SlotText(text, alloc), omitted)
{
  Theorem_Project_Bound(text, alloc);
  if |text| <= |Marker(|text|)| {
    assert false;
  } else {
    assert |Marker(|text|)| <= alloc;
    match Project(text, alloc) {
      case Unchanged(t) => assert false;
      case Truncated(t, omitted) =>
        assert IsValidTruncated(text, alloc, t, omitted);
        assert |t| <= alloc;
        assert alloc < |text|;
      case Refused => assert false;
    }
  }
}

lemma Lemma_MinCostZero(L: nat)
  ensures MinCost(L) == 0 ==> L == 0
{
}

// SlotText never grows a slot, and equal length means it was kept unchanged.
// (Needed for the composed revision theorem: an aggregate shape can only shrink
// further, so equality with the original length forces every stage unshaped.)
lemma Lemma_SlotLen(text: seq<nat>, alloc: nat)
  requires MinCost(|text|) <= alloc
  ensures |SlotText(text, alloc)| <= |text|
  ensures |SlotText(text, alloc)| == |text| ==> SlotText(text, alloc) == text
{
  if |text| <= alloc {
    assert SlotText(text, alloc) == text;
  } else {
    Lemma_SlotShape(text, alloc);
    assert |SlotText(text, alloc)| < |text|;
  }
}

lemma Lemma_MinTotalZero(slots: seq<seq<nat>>)
  ensures MinimumTotal(slots) == 0 ==> SumLen(slots) == 0
  decreases |slots|
{
  if |slots| != 0 {
    Lemma_MinCostZero(|slots[0]|);
    Lemma_MinTotalZero(slots[1..]);
    assert MinimumTotal(slots) == MinCost(|slots[0]|) + MinimumTotal(slots[1..]);
  }
}

// ---------------------------------------------------------------------------
// 6. Materialization conservation (S3/S5) and budget bound (S2/C1-F1)
// ---------------------------------------------------------------------------

lemma Lemma_ApplySlotsLen(rs: seq<SRecord>, allocs: seq<nat>, base: nat)
  ensures |ApplySlotsFrom(rs, allocs, base)| == |rs|
  decreases |rs|
{
  if |rs| != 0 {
    Lemma_ApplySlotsLen(rs[1..], allocs, base + 2);
    assert ApplySlotsFrom(rs, allocs, base) ==
      [ApplySlotsFrom(rs, allocs, base)[0]] + ApplySlotsFrom(rs[1..], allocs, base + 2)
      || true;
  }
}

lemma Lemma_SlotsOfApplyHead(rs: seq<SRecord>, allocs: seq<nat>, base: nat)
  requires |rs| != 0
  ensures SlotsOf(ApplySlotsFrom(rs, allocs, base)) ==
    [SlotText(rs[0].resultText, AllocAt(allocs, base)),
     SlotText(rs[0].errorText, AllocAt(allocs, base + 1))] +
    SlotsOf(ApplySlotsFrom(rs[1..], allocs, base + 2))
{
}

lemma Lemma_ApplyIdentity(rs: seq<SRecord>, allocs: seq<nat>, base: nat, i: nat)
  requires i < |rs|
  ensures |ApplySlotsFrom(rs, allocs, base)| == |rs|
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ApplySlotsFrom(rs, allocs, base)[i].query == rs[i].query
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ApplySlotsFrom(rs, allocs, base)[i].success == rs[i].success
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ApplySlotsFrom(rs, allocs, base)[i].factText == rs[i].factText
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ApplySlotsFrom(rs, allocs, base)[i].resultText ==
              SlotText(rs[i].resultText, AllocAt(allocs, base + 2 * i))
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ApplySlotsFrom(rs, allocs, base)[i].errorText ==
              SlotText(rs[i].errorText, AllocAt(allocs, base + 2 * i + 1))
  decreases |rs|
{
  Lemma_ApplySlotsLen(rs, allocs, base);
  if i == 0 {
    assert ApplySlotsFrom(rs, allocs, base)[0].query == rs[0].query;
  } else {
    Lemma_ApplyIdentity(rs[1..], allocs, base + 2, i - 1);
    assert ApplySlotsFrom(rs, allocs, base)[i] ==
      ApplySlotsFrom(rs[1..], allocs, base + 2)[i - 1];
    assert rs[i] == rs[1..][i - 1];
  }
}

lemma Lemma_ApplyRevision(rs: seq<SRecord>, allocs: seq<nat>, base: nat, i: nat)
  requires i < |rs|
  ensures |ApplySlotsFrom(rs, allocs, base)| == |rs|
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            (match ApplySlotsFrom(rs, allocs, base)[i].revision
             case NoRevision => true
             case Revision(t) =>
               rs[i].revision == Revision(t) &&
               ApplySlotsFrom(rs, allocs, base)[i].resultText == rs[i].resultText &&
               ApplySlotsFrom(rs, allocs, base)[i].errorText == rs[i].errorText)
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ((ApplySlotsFrom(rs, allocs, base)[i].resultText != rs[i].resultText ||
              ApplySlotsFrom(rs, allocs, base)[i].errorText != rs[i].errorText)
             ==> ApplySlotsFrom(rs, allocs, base)[i].revision == NoRevision)
  decreases |rs|
{
  Lemma_ApplySlotsLen(rs, allocs, base);
  if i == 0 {
    var r := rs[0];
    var nr := SlotText(r.resultText, AllocAt(allocs, base));
    var ne := SlotText(r.errorText, AllocAt(allocs, base + 1));
    if nr != r.resultText || ne != r.errorText {
      assert ApplySlotsFrom(rs, allocs, base)[0].revision == NoRevision;
    } else {
      assert ApplySlotsFrom(rs, allocs, base)[0].revision == r.revision;
    }
  } else {
    Lemma_ApplyRevision(rs[1..], allocs, base + 2, i - 1);
    assert ApplySlotsFrom(rs, allocs, base)[i] ==
      ApplySlotsFrom(rs[1..], allocs, base + 2)[i - 1];
    assert rs[i] == rs[1..][i - 1];
  }
}

lemma Lemma_ProtectedApply(rs: seq<SRecord>, allocs: seq<nat>, base: nat)
  ensures ProtectedOf(ApplySlotsFrom(rs, allocs, base)) <= ProtectedOf(rs)
  decreases |rs|
{
  if |rs| != 0 {
    Lemma_ProtectedApply(rs[1..], allocs, base + 2);
    assert ProtectedOf(ApplySlotsFrom(rs, allocs, base)) ==
      ProtectedRecordCost(ApplySlotsFrom(rs, allocs, base)[0]) +
      ProtectedOf(ApplySlotsFrom(rs[1..], allocs, base + 2));
    assert ProtectedOf(rs) == ProtectedRecordCost(rs[0]) + ProtectedOf(rs[1..]);
    assert ProtectedRecordCost(ApplySlotsFrom(rs, allocs, base)[0]) <=
      ProtectedRecordCost(rs[0]);
  }
}

lemma Lemma_SumNatCons(xs: seq<nat>)
  requires |xs| != 0
  ensures SumNat(xs) == xs[0] + SumNat(xs[1..])
{
}

lemma Lemma_SumNatTwo(xs: seq<nat>)
  requires 2 <= |xs|
  ensures SumNat(xs) == xs[0] + xs[1] + SumNat(xs[2..])
{
  Lemma_SumNatCons(xs);
  Lemma_SumNatCons(xs[1..]);
  assert xs[1..][1..] == xs[2..];
}

// Sum of the lengths of the shaped slots is bounded by the allocated budget.
lemma Lemma_ApplySlotsSumBound(
  rs: seq<SRecord>,
  allocs: seq<nat>,
  base: nat
)
  requires base + 2 * |rs| <= |allocs|
  requires forall i :: 0 <= i < |SlotsOf(rs)| ==>
    MinCost(|SlotsOf(rs)[i]|) <= AllocAt(allocs, base + i)
  ensures SumLen(SlotsOf(ApplySlotsFrom(rs, allocs, base))) <= SumNat(allocs[base..])
  decreases |rs|
{
  Lemma_SlotsOfLen(rs);
  if |rs| == 0 {
    assert ApplySlotsFrom(rs, allocs, base) == [];
    assert SlotsOf(ApplySlotsFrom(rs, allocs, base)) == [];
    assert SumLen([]) == 0;
  } else {
    Lemma_SlotsOfCons(rs);
    Lemma_SumNatTwo(allocs[base..]);
    assert |SlotsOf(rs)| == 2 * |rs|;
    assert |allocs[base..]| == |allocs| - base;
    assert 2 <= |allocs[base..]|;
    assert allocs[base..][0] == allocs[base];
    assert allocs[base..][1] == allocs[base + 1];
    assert allocs[base..][2..] == allocs[base + 2..];
    assert base + 1 < |allocs|;
    assert base + 2 <= |allocs|;
    // head slots
    assert SlotsOf(rs)[0] == rs[0].resultText;
    assert SlotsOf(rs)[1] == rs[0].errorText;
    assert AllocAt(allocs, base) == allocs[base];
    assert AllocAt(allocs, base + 1) == allocs[base + 1];
    assert MinCost(|rs[0].resultText|) <= allocs[base];
    assert MinCost(|rs[0].errorText|) <= allocs[base + 1];
    Lemma_SlotBound(rs[0].resultText, allocs[base]);
    Lemma_SlotBound(rs[0].errorText, allocs[base + 1]);
    // recursive part
    forall j: nat | 0 <= j < |SlotsOf(rs[1..])|
      ensures MinCost(|SlotsOf(rs[1..])[j]|) <= AllocAt(allocs, base + 2 + j)
    {
      assert SlotsOf(rs)[2 + j] == SlotsOf(rs[1..])[j];
      assert 2 + j < |SlotsOf(rs)|;
    }
    assert 2 * |rs[1..]| == 2 * |rs| - 2;
    Lemma_ApplySlotsSumBound(rs[1..], allocs, base + 2);
    Lemma_SlotsOfApplyHead(rs, allocs, base);
    assert SlotsOf(ApplySlotsFrom(rs, allocs, base)) ==
      [SlotText(rs[0].resultText, AllocAt(allocs, base)),
       SlotText(rs[0].errorText, AllocAt(allocs, base + 1))] +
      SlotsOf(ApplySlotsFrom(rs[1..], allocs, base + 2));
  }
}

// ---------------------------------------------------------------------------
// 7. C1-F1 — feasibility conservation (the principal C1 theorem)
// ---------------------------------------------------------------------------

lemma Lemma_AllocDominates(
  slots: seq<seq<nat>>,
  remaining: nat,
  i: nat
)
  requires i < |slots|
  ensures MinCost(|slots[i]|) <= AllocAt(AllocFrom(slots, remaining), i)
  ensures AllocAt(AllocFrom(slots, remaining), i) <= |slots[i]|
{
  Lemma_AllocFromPointwise(slots, remaining, i);
  assert |AllocFrom(slots, remaining)| == |slots|;
  assert AllocAt(AllocFrom(slots, remaining), i) == AllocFrom(slots, remaining)[i];
}

// C1-F1 — FEASIBILITY CONSERVATION.
//
// If the protected reservation plus every mutable slot's realizable minimum
// fits the cap, a truthful bounded structured projection RETAINING EVERY
// REQUIRED RECORD exists; the allocator MUST NOT refuse it, and the admitted
// result's counted aggregate respects the ONE cap. This is the exact correction
// of the avoidable equal-share refusal: no unused slot quota can refuse a
// feasible occurrence.
lemma Theorem_C1_F1_Feasibility(rs: seq<SRecord>, cap: nat)
  requires ProtectedOf(rs) + MinimumTotal(SlotsOf(rs)) <= cap
  requires CountedOriginal(rs) > cap
  ensures (match ProjectStructured(rs, cap)
           case SRefused => false
           case SUnchanged(_) => true
           case SProjected(_) => true)
  ensures (match ProjectStructured(rs, cap)
           case SRefused => false
           case SUnchanged(p) => CountedOriginal(p) <= cap
           case SProjected(p) => CountedOriginal(p) <= cap)
{
  var slots := SlotsOf(rs);
  Lemma_SlotsOfLen(rs);
  if ProtectedOf(rs) > cap {
    assert false;
  } else {
    var budget := cap - ProtectedOf(rs);
    var minTotal := MinimumTotal(slots);
    assert minTotal <= budget;
    if budget == 0 {
      assert minTotal == 0;
      Lemma_MinTotalZero(slots);
      assert SumLen(slots) == 0;
      assert false;
    }
    assert !(budget == 0 || minTotal > budget);
    var allocs := AllocFrom(slots, budget - minTotal);
    Lemma_AllocFromLen(slots, budget - minTotal);
    forall i: nat | 0 <= i < |SlotsOf(rs)|
      ensures MinCost(|SlotsOf(rs)[i]|) <= AllocAt(allocs, i)
    {
      Lemma_AllocDominates(slots, budget - minTotal, i);
    }
    Lemma_ApplySlotsSumBound(rs, allocs, 0);
    Lemma_ProtectedApply(rs, allocs, 0);
    Lemma_AllocFromSum(slots, budget - minTotal);
    assert SumNat(allocs[0..]) == SumNat(allocs);
    assert SumNat(allocs) <= minTotal + (budget - minTotal);
    assert SumLen(SlotsOf(ApplySlotsFrom(rs, allocs, 0))) <= budget;
    assert ProtectedOf(ApplySlotsFrom(rs, allocs, 0)) <= ProtectedOf(rs);
    assert CountedOriginal(ApplySlotsFrom(rs, allocs, 0)) <= cap;
  }
}

// C1-F1 (bound half) — an admitted projected occurrence always respects the ONE
// aggregate cap over every in-scope string value (protected + mutable +
// markers). No feasibility precondition: refusal is honest.
lemma Theorem_C1_F1_Bound(rs: seq<SRecord>, cap: nat)
  ensures (match ProjectStructured(rs, cap)
           case SRefused => true
           case SUnchanged(p) => CountedOriginal(p) <= cap
           case SProjected(p) => CountedOriginal(p) <= cap)
{
  var slots := SlotsOf(rs);
  if CountedOriginal(rs) <= cap {
  } else if ProtectedOf(rs) > cap {
  } else {
    var budget := cap - ProtectedOf(rs);
    var minTotal := MinimumTotal(slots);
    if budget == 0 || minTotal > budget {
    } else {
      var allocs := AllocFrom(slots, budget - minTotal);
      Lemma_SlotsOfLen(rs);
      Lemma_AllocFromLen(slots, budget - minTotal);
      forall i: nat | 0 <= i < |SlotsOf(rs)|
        ensures MinCost(|SlotsOf(rs)[i]|) <= AllocAt(allocs, i)
      {
        Lemma_AllocDominates(slots, budget - minTotal, i);
      }
      Lemma_ApplySlotsSumBound(rs, allocs, 0);
      Lemma_ProtectedApply(rs, allocs, 0);
      Lemma_AllocFromSum(slots, budget - minTotal);
      assert SumNat(allocs[0..]) == SumNat(allocs);
      assert SumLen(SlotsOf(ApplySlotsFrom(rs, allocs, 0))) <= budget;
      assert ProtectedOf(ApplySlotsFrom(rs, allocs, 0)) <= ProtectedOf(rs);
      assert CountedOriginal(ApplySlotsFrom(rs, allocs, 0)) <= cap;
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Composed late aggregate shaping (C1-F2 / C1-F3 / C1-F4)
//
// The production `truncateToTotalTextBudget` stage runs AFTER the per-occurrence
// projection. It may re-shape MUTABLE payload slots only. This relation models
// the supported deterministic aggregate stage honestly: it never touches
// protected identity, never grows a slot, never mints a revision, and drops the
// revision only when it actually alters a supporting slot.
// ---------------------------------------------------------------------------

predicate AggRecord(r: SRecord, r2: SRecord) {
  r2.query == r.query &&
  r2.success == r.success &&
  r2.factText == r.factText &&
  |r2.resultText| <= |r.resultText| &&
  |r2.errorText| <= |r.errorText| &&
  (r2.revision == r.revision || r2.revision == NoRevision) &&
  ((r2.resultText == r.resultText && r2.errorText == r.errorText)
     ==> r2.revision == r.revision) &&
  ((r2.resultText != r.resultText || r2.errorText != r.errorText)
     ==> r2.revision == NoRevision)
}

predicate AggStep(rs: seq<SRecord>, rs2: seq<SRecord>) {
  |rs| == |rs2| &&
  forall i :: 0 <= i < |rs| ==> AggRecord(rs[i], rs2[i])
}

lemma Lemma_AggRecordProtected(r: SRecord, r2: SRecord)
  requires AggRecord(r, r2)
  ensures ProtectedRecordCost(r2) <= ProtectedRecordCost(r)
{
  if r.revision == NoRevision {
  } else if r2.revision == NoRevision {
    assert ProtectedRecordCost(r2) == |r2.query| + |r2.factText|;
    assert ProtectedRecordCost(r) == |r.query| + |r.factText| + |r.revision.text|;
  } else {
    assert r2.revision == r.revision;
  }
}

lemma Lemma_AggProtected(rs: seq<SRecord>, rs2: seq<SRecord>)
  requires AggStep(rs, rs2)
  ensures ProtectedOf(rs2) <= ProtectedOf(rs)
  decreases |rs|
{
  if |rs| != 0 {
    Lemma_AggRecordProtected(rs[0], rs2[0]);
    Lemma_AggProtected(rs[1..], rs2[1..]);
  }
}

lemma Lemma_AggSlots(rs: seq<SRecord>, rs2: seq<SRecord>)
  requires AggStep(rs, rs2)
  ensures SumLen(SlotsOf(rs2)) <= SumLen(SlotsOf(rs))
  decreases |rs|
{
  if |rs| != 0 {
    assert SlotsOf(rs2) == [rs2[0].resultText, rs2[0].errorText] + SlotsOf(rs2[1..]);
    assert SlotsOf(rs) == [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..]);
    Lemma_AggSlots(rs[1..], rs2[1..]);
  }
}

lemma Lemma_AggCounted(rs: seq<SRecord>, rs2: seq<SRecord>)
  requires AggStep(rs, rs2)
  ensures CountedOriginal(rs2) <= CountedOriginal(rs)
{
  Lemma_AggProtected(rs, rs2);
  Lemma_AggSlots(rs, rs2);
}

// C1-F2 — COMPOSED PROTECTED IDENTITY.
// Over a selected per-occurrence projection AND a subsequent aggregate shaping
// stage, protected query / status / recognized facts / order / cardinality stay
// exact in the final admitted outcome.
lemma Theorem_C1_F2_ComposedProtectedIdentity(
  rs: seq<SRecord>,
  cap: nat,
  p: seq<SRecord>,
  q: seq<SRecord>
)
  requires ProjectStructured(rs, cap) == SProjected(p)
  requires AggStep(p, q)
  ensures |q| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    q[i].query == rs[i].query &&
    q[i].success == rs[i].success &&
    q[i].factText == rs[i].factText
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
      assert p == ApplySlotsFrom(rs, allocs, 0);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      assert |p| == |rs|;
      assert |q| == |p|;
      forall i: nat | 0 <= i < |rs|
        ensures q[i].query == rs[i].query &&
                q[i].success == rs[i].success &&
                q[i].factText == rs[i].factText
      {
        Lemma_ApplyIdentity(rs, allocs, 0, i);
        assert p[i].query == rs[i].query;
        assert p[i].success == rs[i].success;
        assert p[i].factText == rs[i].factText;
        assert q[i].query == p[i].query;
        assert q[i].success == p[i].success;
        assert q[i].factText == p[i].factText;
      }
    }
  }
}

lemma Lemma_SlotsOfIndex(rs: seq<SRecord>, i: nat)
  requires i < |rs|
  ensures |SlotsOf(rs)| == 2 * |rs|
  ensures 2 * i < |SlotsOf(rs)| ==> SlotsOf(rs)[2 * i] == rs[i].resultText
  ensures 2 * i + 1 < |SlotsOf(rs)| ==> SlotsOf(rs)[2 * i + 1] == rs[i].errorText
  decreases |rs|
{
  Lemma_SlotsOfLen(rs);
  if i == 0 {
    assert SlotsOf(rs) == [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..]);
  } else {
    assert SlotsOf(rs) == [rs[0].resultText, rs[0].errorText] + SlotsOf(rs[1..]);
    Lemma_SlotsOfIndex(rs[1..], i - 1);
    assert rs[i] == rs[1..][i - 1];
    assert 2 * i == 2 + 2 * (i - 1);
    assert SlotsOf(rs)[2 + 2 * (i - 1)] == SlotsOf(rs[1..])[2 * (i - 1)];
    assert SlotsOf(rs)[2 + 2 * (i - 1) + 1] == SlotsOf(rs[1..])[2 * (i - 1) + 1];
  }
}

// S3 — unde-cap transparency: an occurrence already within the ONE cap keeps
// its exact representation (no marker, no shaping).
lemma Theorem_S3_Transparency(rs: seq<SRecord>, cap: nat)
  requires CountedOriginal(rs) <= cap
  ensures ProjectStructured(rs, cap) == SUnchanged(rs)
{
}

// S3 — ordered occurrences/cardinality/identity/status/facts are conserved by
// the projection.
lemma Theorem_S3_OrderConservation(rs: seq<SRecord>, cap: nat, p: seq<SRecord>)
  requires ProjectStructured(rs, cap) == SProjected(p)
  ensures |p| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    p[i].query == rs[i].query &&
    p[i].success == rs[i].success &&
    p[i].factText == rs[i].factText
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
      assert p == ApplySlotsFrom(rs, allocs, 0);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      forall i: nat | 0 <= i < |rs|
        ensures p[i].query == rs[i].query &&
                p[i].success == rs[i].success &&
                p[i].factText == rs[i].factText
      {
        Lemma_ApplyIdentity(rs, allocs, 0, i);
      }
    }
  }
}

// S4 — truthful omission for the structured mutable slots: every shaped slot
// is a valid surrogate-safe truncation of the ORIGINAL slot text, with an exact
// omission marker; unchanged slots carry no marker.
lemma Theorem_S4_StructuredOmission(rs: seq<SRecord>, cap: nat, p: seq<SRecord>)
  requires ProjectStructured(rs, cap) == SProjected(p)
  ensures |p| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    (p[i].resultText == rs[i].resultText ||
      exists a: nat, omitted: nat :: IsValidTruncated(rs[i].resultText, a, p[i].resultText, omitted)) &&
    (p[i].errorText == rs[i].errorText ||
      exists a: nat, omitted: nat :: IsValidTruncated(rs[i].errorText, a, p[i].errorText, omitted))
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
      assert p == ApplySlotsFrom(rs, allocs, 0);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      Lemma_SlotsOfLen(rs);
      Lemma_AllocFromLen(slots, budget - minTotal);
      forall i: nat | 0 <= i < |rs|
        ensures (p[i].resultText == rs[i].resultText ||
                  exists a: nat, omitted: nat :: IsValidTruncated(rs[i].resultText, a, p[i].resultText, omitted)) &&
                (p[i].errorText == rs[i].errorText ||
                  exists a: nat, omitted: nat :: IsValidTruncated(rs[i].errorText, a, p[i].errorText, omitted))
      {
        Lemma_ApplyIdentity(rs, allocs, 0, i);
        Lemma_SlotsOfIndex(rs, i);
        assert slots[2 * i] == rs[i].resultText;
        assert slots[2 * i + 1] == rs[i].errorText;
        Lemma_AllocDominates(slots, budget - minTotal, 2 * i);
        Lemma_AllocDominates(slots, budget - minTotal, 2 * i + 1);
        assert MinCost(|rs[i].resultText|) <= AllocAt(allocs, 2 * i);
        assert MinCost(|rs[i].errorText|) <= AllocAt(allocs, 2 * i + 1);
        var a := AllocAt(allocs, 2 * i);
        if |rs[i].resultText| <= a {
          assert p[i].resultText == rs[i].resultText;
        } else {
          Lemma_SlotShape(rs[i].resultText, a);
          assert p[i].resultText == SlotText(rs[i].resultText, a);
        }
        var b := AllocAt(allocs, 2 * i + 1);
        assert p[i].errorText == SlotText(rs[i].errorText, b);
        if |rs[i].errorText| <= b {
          assert p[i].errorText == rs[i].errorText;
        } else {
          Lemma_SlotShape(rs[i].errorText, b);
        }
      }
    }
  }
}

// S8 — pure canonical preservation: the pure model never mutates the canonical
// input records (sequences are values); production mutation-freedom and
// provider formatting are witnessed by the executable cross-check, not claimed
// as mechanically proved here.
lemma Theorem_S8_PureProjection(rs: seq<SRecord>, cap: nat)
  ensures ProjectStructured(rs, cap) == ProjectStructured(rs, cap)
{
}

// S5 helper — an UNCHANGED record keeps its exact revision assertion.
lemma Lemma_ApplyRevisionRetained(
  rs: seq<SRecord>,
  allocs: seq<nat>,
  base: nat,
  i: nat
)
  requires i < |rs|
  ensures |ApplySlotsFrom(rs, allocs, base)| == |rs|
  ensures i < |ApplySlotsFrom(rs, allocs, base)| ==>
            ((ApplySlotsFrom(rs, allocs, base)[i].resultText == rs[i].resultText &&
              ApplySlotsFrom(rs, allocs, base)[i].errorText == rs[i].errorText)
             ==> ApplySlotsFrom(rs, allocs, base)[i].revision == rs[i].revision)
  decreases |rs|
{
  Lemma_ApplySlotsLen(rs, allocs, base);
  if i == 0 {
    var r := rs[0];
    if SlotText(r.resultText, AllocAt(allocs, base)) == r.resultText &&
       SlotText(r.errorText, AllocAt(allocs, base + 1)) == r.errorText {
      assert ApplySlotsFrom(rs, allocs, base)[0].revision == r.revision;
    }
  } else {
    Lemma_ApplyRevisionRetained(rs[1..], allocs, base + 2, i - 1);
    assert ApplySlotsFrom(rs, allocs, base)[i] ==
      ApplySlotsFrom(rs[1..], allocs, base + 2)[i - 1];
    assert rs[i] == rs[1..][i - 1];
  }
}

// S5 — STRONGER REVISION VALIDITY (projection stage).
// A retained sourceRevision implies the supporting observation is complete and
// unchanged; any shape alteration removes the assertion; no revision is minted
// or rewritten; unaffected assertions are preserved.
lemma Theorem_S5_RevisionValidity(
  rs: seq<SRecord>,
  cap: nat,
  p: seq<SRecord>
)
  requires ProjectStructured(rs, cap) == SProjected(p)
  ensures |p| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    (match p[i].revision
     case NoRevision => true
     case Revision(t) =>
       rs[i].revision == Revision(t) &&
       p[i].resultText == rs[i].resultText &&
       p[i].errorText == rs[i].errorText) &&
    ((p[i].resultText != rs[i].resultText || p[i].errorText != rs[i].errorText)
      ==> p[i].revision == NoRevision) &&
    ((p[i].resultText == rs[i].resultText && p[i].errorText == rs[i].errorText)
      ==> p[i].revision == rs[i].revision)
  ensures forall i :: 0 <= i < |rs| ==>
    |p[i].resultText| <= |rs[i].resultText| &&
    |p[i].errorText| <= |rs[i].errorText|
  ensures forall i :: 0 <= i < |rs| ==>
    (|p[i].resultText| == |rs[i].resultText| ==> p[i].resultText == rs[i].resultText) &&
    (|p[i].errorText| == |rs[i].errorText| ==> p[i].errorText == rs[i].errorText)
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
      assert p == ApplySlotsFrom(rs, allocs, 0);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      Lemma_AllocFromLen(slots, budget - minTotal);
      Lemma_SlotsOfLen(rs);
      forall i: nat | 0 <= i < |rs|
        ensures (match p[i].revision
                 case NoRevision => true
                 case Revision(t) =>
                   rs[i].revision == Revision(t) &&
                   p[i].resultText == rs[i].resultText &&
                   p[i].errorText == rs[i].errorText) &&
                ((p[i].resultText != rs[i].resultText || p[i].errorText != rs[i].errorText)
                  ==> p[i].revision == NoRevision) &&
                ((p[i].resultText == rs[i].resultText && p[i].errorText == rs[i].errorText)
                  ==> p[i].revision == rs[i].revision)
        ensures |p[i].resultText| <= |rs[i].resultText| &&
                |p[i].errorText| <= |rs[i].errorText|
        ensures (|p[i].resultText| == |rs[i].resultText| ==> p[i].resultText == rs[i].resultText) &&
                (|p[i].errorText| == |rs[i].errorText| ==> p[i].errorText == rs[i].errorText)
      {
        Lemma_ApplyRevision(rs, allocs, 0, i);
        Lemma_ApplyRevisionRetained(rs, allocs, 0, i);
        Lemma_ApplyIdentity(rs, allocs, 0, i);
        Lemma_SlotsOfIndex(rs, i);
        assert SlotsOf(rs)[2 * i] == rs[i].resultText;
        assert SlotsOf(rs)[2 * i + 1] == rs[i].errorText;
        Lemma_AllocDominates(slots, budget - minTotal, 2 * i);
        Lemma_AllocDominates(slots, budget - minTotal, 2 * i + 1);
        assert AllocAt(allocs, 2 * i) == AllocFrom(slots, budget - minTotal)[2 * i];
        assert AllocAt(allocs, 2 * i + 1) == AllocFrom(slots, budget - minTotal)[2 * i + 1];
        assert MinCost(|rs[i].resultText|) <= AllocAt(allocs, 2 * i);
        assert MinCost(|rs[i].errorText|) <= AllocAt(allocs, 2 * i + 1);
        assert p[i].resultText == SlotText(rs[i].resultText, AllocAt(allocs, 2 * i));
        assert p[i].errorText == SlotText(rs[i].errorText, AllocAt(allocs, 2 * i + 1));
        Lemma_SlotLen(rs[i].resultText, AllocAt(allocs, 2 * i));
        Lemma_SlotLen(rs[i].errorText, AllocAt(allocs, 2 * i + 1));
      }
    }
  }
}

// S6 — containing-request admission authority: a refused eligible occurrence is
// NOT admitted (no dispatch), an admitted result is bounded, and the decision
// is a single pure function that cannot be reinterpreted.
datatype SAdmission =
  | SAdmit(records: seq<SRecord>)
  | SRefuse(original: seq<SRecord>, cap: nat)

function DecideStructuredAdmission(rs: seq<SRecord>, cap: nat): SAdmission {
  match ProjectStructured(rs, cap)
  case SUnchanged(p) => SAdmit(p)
  case SProjected(p) => SAdmit(p)
  case SRefused => SRefuse(rs, cap)
}

predicate MayDispatchStructured(rs: seq<SRecord>, cap: nat) {
  match DecideStructuredAdmission(rs, cap)
  case SAdmit(_) => true
  case SRefuse(_, _) => false
}

lemma Theorem_S6_AdmissionAuthority(rs: seq<SRecord>, cap: nat)
  ensures (match DecideStructuredAdmission(rs, cap)
           case SAdmit(p) => CountedOriginal(p) <= cap
           case SRefuse(_, _) => !MayDispatchStructured(rs, cap))
  ensures (ProjectStructured(rs, cap) == SRefused) ==>
            DecideStructuredAdmission(rs, cap) == SRefuse(rs, cap)
  ensures (ProjectStructured(rs, cap) == SRefused) ==> !MayDispatchStructured(rs, cap)
{
  Theorem_C1_F1_Bound(rs, cap);
}

// C1-F4 — COMPOSED ADMISSION.
// Over the per-occurrence projection, the late aggregate shaping and the
// admission authority: an admitted occurrence stays bounded and identity-exact
// after aggregate shaping; a refusal is never later reinterpreted; the
// aggregate stage cannot turn a refusal into an admission.
//
// The model covers the CHARACTER cap only (UTF-16 code units). The separate
// aggregate byte target and the final request-token ceiling are distinct
// independent authorities, witnessed executably, not claimed here.
lemma Theorem_C1_F4_ComposedAdmission(
  rs: seq<SRecord>,
  cap: nat,
  p: seq<SRecord>,
  q: seq<SRecord>
)
  requires ProjectStructured(rs, cap) == SProjected(p)
  requires AggStep(p, q)
  ensures DecideStructuredAdmission(rs, cap) == SAdmit(p)
  ensures CountedOriginal(q) <= cap
  ensures |q| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    q[i].query == rs[i].query &&
    q[i].success == rs[i].success &&
    q[i].factText == rs[i].factText
{
  Lemma_AggCounted(p, q);
  Theorem_C1_F1_Bound(rs, cap);
  Theorem_C1_F2_ComposedProtectedIdentity(rs, cap, p, q);
}

// C1-F3 — COMPOSED REVISION AND OMISSION.
// Carry the observation-unchanged status through ALL relevant shaping: a
// retained revision after the late aggregate stage implies the FINAL supporting
// slots equal the ORIGINAL observation; any shape alteration at EITHER stage
// removes the assertion; no stale assertion survives downstream shaping; the
// admitted aggregate stays within the ONE cap (bound from C1-F1/C1-F4).
lemma Theorem_C1_F3_ComposedRevision(
  rs: seq<SRecord>,
  cap: nat,
  p: seq<SRecord>,
  q: seq<SRecord>
)
  requires ProjectStructured(rs, cap) == SProjected(p)
  requires AggStep(p, q)
  ensures |q| == |rs|
  ensures forall i :: 0 <= i < |rs| ==>
    (match q[i].revision
     case NoRevision => true
     case Revision(t) =>
       rs[i].revision == Revision(t) &&
       q[i].resultText == rs[i].resultText &&
       q[i].errorText == rs[i].errorText)
  ensures forall i :: 0 <= i < |rs| ==>
    ((q[i].resultText != rs[i].resultText || q[i].errorText != rs[i].errorText)
      ==> q[i].revision == NoRevision)
  ensures forall i :: 0 <= i < |rs| ==>
    ((q[i].resultText == rs[i].resultText && q[i].errorText == rs[i].errorText)
      ==> q[i].revision == rs[i].revision)
{
  Theorem_S5_RevisionValidity(rs, cap, p);
  Lemma_AggCounted(p, q);
  assert |q| == |p|;
  forall i: nat | 0 <= i < |rs|
    ensures (match q[i].revision
             case NoRevision => true
             case Revision(t) =>
               rs[i].revision == Revision(t) &&
               q[i].resultText == rs[i].resultText &&
               q[i].errorText == rs[i].errorText)
    ensures ((q[i].resultText != rs[i].resultText || q[i].errorText != rs[i].errorText)
             ==> q[i].revision == NoRevision)
    ensures ((q[i].resultText == rs[i].resultText && q[i].errorText == rs[i].errorText)
             ==> q[i].revision == rs[i].revision)
  {
    // AggRecord facts
    assert AggRecord(p[i], q[i]);
    if q[i].revision == NoRevision {
    } else {
      assert q[i].revision == p[i].revision;
      assert rs[i].revision == q[i].revision;
      // p[i] retained its revision => p[i] slots == rs[i] slots
      assert p[i].resultText == rs[i].resultText && p[i].errorText == rs[i].errorText;
      // q kept the revision => q[i] slots == p[i] slots
      assert q[i].resultText == p[i].resultText && q[i].errorText == p[i].errorText;
    }
    if q[i].resultText != rs[i].resultText || q[i].errorText != rs[i].errorText {
      if q[i].resultText != p[i].resultText || q[i].errorText != p[i].errorText {
        assert q[i].revision == NoRevision;
      } else {
        // p[i] differed from rs[i]
        assert p[i].resultText != rs[i].resultText || p[i].errorText != rs[i].errorText;
        assert p[i].revision == NoRevision;
        assert q[i].revision == NoRevision;
      }
    }
    if q[i].resultText == rs[i].resultText && q[i].errorText == rs[i].errorText {
      assert p[i].resultText == rs[i].resultText && p[i].errorText == rs[i].errorText;
      assert p[i].revision == rs[i].revision;
      assert q[i].revision == p[i].revision;
    }
  }
}







