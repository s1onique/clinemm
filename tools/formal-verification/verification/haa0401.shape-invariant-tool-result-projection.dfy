// ACT-CLINEMM-HAA-04-01 — SHAPE-INVARIANT ELIGIBLE ALL-TEXT TOOL-RESULT PROJECTION.
//
// Pure abstract model + executable reference algorithm for the production
// `projectEligibleAllText` / `MessageBuilder.truncateToolResultContent`
// ordinary all-text branch (string content or an ordered array of plain
// `{type:"text", text}` entries with no special semantic metadata).
//
// Unit of account: UTF-16 code units (JavaScript `string.length`), modelled
// as `seq<nat>` restricted to 0..0xFFFF by `ValidCodeUnits`. This is NOT a
// token bound and NOT a Dafny Unicode character/grapheme statement.
//
// Scope: ONE ordinary all-text tool-result occurrence. Structured,
// file/sourceRevision-bearing, mixed-media, recovery-notice and cache-URI
// metadata are outside this model; the existing recovery branch is separately
// bounded and not claimed here.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

// ---------------------------------------------------------------------------
// 0. Outcomes and eligible content shapes
// ---------------------------------------------------------------------------

datatype Outcome =
  | Unchanged(text: seq<nat>)
  | Truncated(text: seq<nat>, omitted: nat)
  | Refused

datatype EligibleContent =
  | StringContent(text: seq<nat>)
  | BlockContent(blocks: seq<seq<nat>>)

function Repeat(unit: nat, count: nat): seq<nat>
  decreases count
{
  if count == 0 then []
  else [unit] + Repeat(unit, count - 1)
}

function FlattenBlocks(blocks: seq<seq<nat>>): seq<nat>
  decreases |blocks|
{
  if |blocks| == 0 then []
  else blocks[0] + FlattenBlocks(blocks[1..])
}

function LogicalText(content: EligibleContent): seq<nat> {
  match content
  case StringContent(t) => t
  case BlockContent(bs) => FlattenBlocks(bs)
}

lemma FlattenBlocksTwo(a: seq<nat>, b: seq<nat>)
  ensures FlattenBlocks([a, b]) == a + b
{
  assert FlattenBlocks([b]) == b + FlattenBlocks([]);
}

// ---------------------------------------------------------------------------
// 1. Actual marker encoding and UTF-16 code-unit validity
// ---------------------------------------------------------------------------

// "\n\n...[truncated " (16 UTF-16 code units)
function MarkerPrefix(): seq<nat> {
  [10, 10, 46, 46, 46, 91, 116, 114, 117, 110, 99, 97, 116, 101, 100, 32]
}

// " chars]...\n\n" (12 UTF-16 code units)
function MarkerSuffix(): seq<nat> {
  [32, 99, 104, 97, 114, 115, 93, 46, 46, 46, 10, 10]
}

function Digits(n: nat): seq<nat>
  decreases n
{
  if n < 10 then [48 + n]
  else Digits(n / 10) + [48 + n % 10]
}

// "\n\n...[truncated ${omitted} chars]...\n\n"
function Marker(omitted: nat): seq<nat> {
  MarkerPrefix() + Digits(omitted) + MarkerSuffix()
}

lemma DigitsLength(n: nat)
  ensures 1 <= |Digits(n)|
  decreases n
{
  if n < 10 {
    assert Digits(n) == [48 + n];
  } else {
    DigitsLength(n / 10);
    assert Digits(n) == Digits(n / 10) + [48 + n % 10];
  }
}

lemma MarkerLengthFloor(omitted: nat)
  ensures 29 <= |Marker(omitted)|
{
  DigitsLength(omitted);
  assert Marker(omitted) == MarkerPrefix() + Digits(omitted) + MarkerSuffix();
  assert |MarkerPrefix()| == 16;
  assert |MarkerSuffix()| == 12;
}

predicate ValidCodeUnits(s: seq<nat>) {
  forall i :: 0 <= i < |s| ==> 0 <= s[i] < 0x10000
}

lemma ValidCodeUnitsConcat(a: seq<nat>, b: seq<nat>)
  requires ValidCodeUnits(a)
  requires ValidCodeUnits(b)
  ensures ValidCodeUnits(a + b)
{
  forall i | 0 <= i < |a + b|
    ensures 0 <= (a + b)[i] < 0x10000
  {
    if i < |a| {
      assert a[i] == (a + b)[i];
    } else {
      assert b[i - |a|] == (a + b)[i];
    }
  }
}

lemma DigitsRange(n: nat)
  ensures forall i :: 0 <= i < |Digits(n)| ==> 48 <= Digits(n)[i] < 58
  decreases n
{
  if n < 10 {
    assert Digits(n) == [48 + n];
  } else {
    DigitsRange(n / 10);
    assert Digits(n) == Digits(n / 10) + [48 + n % 10];
    forall i | 0 <= i < |Digits(n)|
      ensures 48 <= Digits(n)[i] < 58
    {
      if i < |Digits(n / 10)| {
        assert Digits(n)[i] == Digits(n / 10)[i];
      } else {
        assert i == |Digits(n / 10)|;
        assert Digits(n)[i] == 48 + n % 10;
      }
    }
  }
}

lemma MarkerValid(omitted: nat)
  ensures ValidCodeUnits(Marker(omitted))
{
  DigitsRange(omitted);
  assert ValidCodeUnits(MarkerPrefix());
  assert ValidCodeUnits(MarkerSuffix());
  assert ValidCodeUnits(Digits(omitted));
  assert Marker(omitted) == MarkerPrefix() + Digits(omitted) + MarkerSuffix();
  ValidCodeUnitsConcat(MarkerPrefix(), Digits(omitted));
  ValidCodeUnitsConcat(MarkerPrefix() + Digits(omitted), MarkerSuffix());
}

// ---------------------------------------------------------------------------
// 2. UTF-16 surrogate-safe slice boundaries
// ---------------------------------------------------------------------------

function IsHigh(c: nat): bool { 0xD800 <= c <= 0xDBFF }
function IsLow(c: nat): bool { 0xDC00 <= c <= 0xDFFF }

predicate SafePrefixBoundary(text: seq<nat>, index: nat) {
  if 0 < index && index < |text| then
    !(IsHigh(text[index - 1]) && IsLow(text[index]))
  else
    true
}

predicate SafeSuffixBoundary(text: seq<nat>, index: nat) {
  if 0 < index && index < |text| then
    !(IsLow(text[index]) && IsHigh(text[index - 1]))
  else
    true
}

function SafePrefix(text: seq<nat>, keep: nat): nat {
  var bounded := if keep <= |text| then keep else |text|;
  if 0 < bounded && bounded < |text| &&
     IsHigh(text[bounded - 1]) && IsLow(text[bounded]) then
    bounded - 1
  else
    bounded
}

function SafeSuffixStart(text: seq<nat>, keep: nat, prefixLen: nat): nat {
  var start0 := |text| - (if keep <= |text| then keep else |text|);
  var start1 := if start0 < prefixLen then prefixLen else start0;
  if 0 < start1 && start1 < |text| &&
     IsLow(text[start1]) && IsHigh(text[start1 - 1]) then
    start1 + 1
  else
    start1
}

lemma SafePrefixProps(text: seq<nat>, keep: nat)
  ensures SafePrefix(text, keep) <= keep
  ensures SafePrefix(text, keep) <= |text|
  ensures SafePrefixBoundary(text, SafePrefix(text, keep))
{
  var bounded := if keep <= |text| then keep else |text|;
  if 0 < bounded && bounded < |text| &&
     IsHigh(text[bounded - 1]) && IsLow(text[bounded]) {
    assert SafePrefix(text, keep) == bounded - 1;
    assert SafePrefixBoundary(text, bounded - 1);
  } else {
    assert SafePrefix(text, keep) == bounded;
    assert SafePrefixBoundary(text, bounded);
  }
}

lemma SafeSuffixProps(text: seq<nat>, keep: nat, prefixLen: nat)
  requires prefixLen <= |text|
  ensures prefixLen <= SafeSuffixStart(text, keep, prefixLen)
  ensures SafeSuffixStart(text, keep, prefixLen) <= |text|
  ensures |text| - SafeSuffixStart(text, keep, prefixLen) <= keep
  ensures SafeSuffixBoundary(text, SafeSuffixStart(text, keep, prefixLen))
{
  var start0 := |text| - (if keep <= |text| then keep else |text|);
  var start1 := if start0 < prefixLen then prefixLen else start0;
  if 0 < start1 && start1 < |text| &&
     IsLow(text[start1]) && IsHigh(text[start1 - 1]) {
    assert SafeSuffixStart(text, keep, prefixLen) == start1 + 1;
    assert SafeSuffixBoundary(text, start1 + 1);
  } else {
    assert SafeSuffixStart(text, keep, prefixLen) == start1;
    assert SafeSuffixBoundary(text, start1);
  }
}

// ---------------------------------------------------------------------------
// 3. Independent specification predicate
// ---------------------------------------------------------------------------

predicate IsValidTruncated(
  text: seq<nat>,
  cap: nat,
  t: seq<nat>,
  omitted: nat
) {
  var marker := Marker(omitted);
  |t| <= cap &&
  exists prefixLen: nat, suffixStart: nat ::
    prefixLen <= suffixStart &&
    suffixStart <= |text| &&
    t == text[..prefixLen] + marker + text[suffixStart..] &&
    omitted == |text| - prefixLen - (|text| - suffixStart) &&
    SafePrefixBoundary(text, prefixLen) &&
    SafeSuffixBoundary(text, suffixStart)
}

// ---------------------------------------------------------------------------
// 4. Reference algorithm — mirrors projectEligibleAllText in message-builder.ts
// ---------------------------------------------------------------------------

predicate SoundProjectFromOutcome(text: seq<nat>, cap: nat, outcome: Outcome) {
  match outcome
  case Unchanged(_) => false
  case Truncated(t, omitted) => IsValidTruncated(text, cap, t, omitted)
  case Refused => |Marker(|text|)| > cap
}

function ProjectFrom(text: seq<nat>, cap: nat, keep: nat): Outcome
  decreases keep
{
  var prefixLen := SafePrefix(text, keep);
  var suffixStart := SafeSuffixStart(text, keep, prefixLen);
  var suffixLen := |text| - suffixStart;
  var omitted := |text| - prefixLen - suffixLen;
  var marker := Marker(omitted);
  var total := prefixLen + |marker| + suffixLen;
  if |marker| <= cap && total <= cap then
    Truncated(text[..prefixLen] + marker + text[suffixStart..], omitted)
  else if keep == 0 then
    Refused
  else
    ProjectFrom(text, cap, keep - 1)
}

function Project(text: seq<nat>, cap: nat): Outcome {
  if |text| <= cap then
    Unchanged(text)
  else
    var tentative := Marker(|text| - cap);
    var keep0 := if |tentative| <= cap then (cap - |tentative|) / 2 else 0;
    ProjectFrom(text, cap, keep0)
}

lemma Lemma_ProjectFromValid(text: seq<nat>, cap: nat, keep: nat)
  ensures SoundProjectFromOutcome(text, cap, ProjectFrom(text, cap, keep))
  decreases keep
{
  var prefixLen := SafePrefix(text, keep);
  var suffixStart := SafeSuffixStart(text, keep, prefixLen);
  SafePrefixProps(text, keep);
  SafeSuffixProps(text, keep, prefixLen);
  var suffixLen := |text| - suffixStart;
  var omitted := |text| - prefixLen - suffixLen;
  var marker := Marker(omitted);
  var total := prefixLen + |marker| + suffixLen;
  if |marker| <= cap && total <= cap {
    assert prefixLen <= suffixStart;
    assert suffixStart <= |text|;
    assert omitted == |text| - prefixLen - (|text| - suffixStart);
    assert SafePrefixBoundary(text, prefixLen);
    assert SafeSuffixBoundary(text, suffixStart);
    assert IsValidTruncated(
      text,
      cap,
      text[..prefixLen] + marker + text[suffixStart..],
      omitted
    );
  } else if keep == 0 {
    assert prefixLen == 0;
    assert suffixStart == |text|;
    assert suffixLen == 0;
    assert omitted == |text|;
    assert marker == Marker(|text|);
    assert total == |marker|;
    assert |Marker(|text|)| > cap;
  } else {
    Lemma_ProjectFromValid(text, cap, keep - 1);
  }
}

predicate BoundOutcome(text: seq<nat>, cap: nat, outcome: Outcome) {
  match outcome
  case Unchanged(t) => t == text && |t| <= cap
  case Truncated(t, omitted) => IsValidTruncated(text, cap, t, omitted)
  case Refused => |text| > cap && |Marker(|text|)| > cap
}

// F2 — Bound, classification and explicit refusal.
lemma Theorem_Project_Bound(text: seq<nat>, cap: nat)
  ensures BoundOutcome(text, cap, Project(text, cap))
{
  if |text| <= cap {
  } else {
    var tentative := Marker(|text| - cap);
    var keep0 := if |tentative| <= cap then (cap - |tentative|) / 2 else 0;
    Lemma_ProjectFromValid(text, cap, keep0);
  }
}

// F3 — Transparency within the cap (including exact cap and empty input).
lemma Theorem_Project_Transparency(text: seq<nat>, cap: nat)
  ensures |text| <= cap ==> Project(text, cap) == Unchanged(text)
{
}

// ---------------------------------------------------------------------------
// 5. Content-shape correspondence (F1) and production branch model
// ---------------------------------------------------------------------------

datatype ContentProjection =
  | ContentUnchanged(content: EligibleContent, logical: seq<nat>)
  | ContentTruncated(text: seq<nat>, omitted: nat)
  | ContentRefused(content: EligibleContent)

datatype Classification = ClassUnchanged | ClassTruncated | ClassRefused

function OutcomeClass(outcome: Outcome): Classification {
  match outcome
  case Unchanged(_) => ClassUnchanged
  case Truncated(_, _) => ClassTruncated
  case Refused => ClassRefused
}

function ContentProjectionClass(p: ContentProjection): Classification {
  match p
  case ContentUnchanged(_, _) => ClassUnchanged
  case ContentTruncated(_, _) => ClassTruncated
  case ContentRefused(_) => ClassRefused
}

// Models MessageBuilder.truncateToolResultContent's eligible all-text branch:
// below cap the original representation is preserved; over cap the logical
// payload becomes ONE ordered plain-text entry carrying the bounded text;
// refusal preserves the original representation and claims no false bound.
function ApplyContent(content: EligibleContent, cap: nat): ContentProjection {
  var logical := LogicalText(content);
  var outcome := Project(logical, cap);
  match outcome
  case Unchanged(t) => ContentUnchanged(content, t)
  case Truncated(t, omitted) => ContentTruncated(t, omitted)
  case Refused => ContentRefused(content)
}

predicate Compatible(p1: ContentProjection, p2: ContentProjection) {
  match p1
  case ContentUnchanged(_, l1) =>
    (match p2
     case ContentUnchanged(_, l2) => l1 == l2
     case _ => false)
  case ContentTruncated(t1, o1) =>
    (match p2
     case ContentTruncated(t2, o2) => t1 == t2 && o1 == o2
     case _ => false)
  case ContentRefused(_) =>
    (match p2
     case ContentRefused(_) => true
     case _ => false)
}

// F1 — Segmentation conservation: partitions of the same logical text share
// classification, retained logical text and omission under the same cap.
lemma Theorem_F1_SegmentationConservation(
  c1: EligibleContent,
  c2: EligibleContent,
  cap: nat
)
  requires LogicalText(c1) == LogicalText(c2)
  ensures ContentProjectionClass(ApplyContent(c1, cap)) ==
          ContentProjectionClass(ApplyContent(c2, cap))
  ensures Compatible(ApplyContent(c1, cap), ApplyContent(c2, cap))
{
  assert Project(LogicalText(c1), cap) == Project(LogicalText(c2), cap);
}

// F1 concrete partition: one concatenated string vs two ordered blocks.
lemma Theorem_F1_PartitionConservation(
  a: seq<nat>,
  b: seq<nat>,
  cap: nat
)
  ensures ContentProjectionClass(ApplyContent(StringContent(a + b), cap)) ==
          ContentProjectionClass(ApplyContent(BlockContent([a, b]), cap))
  ensures Compatible(ApplyContent(StringContent(a + b), cap),
                    ApplyContent(BlockContent([a, b]), cap))
{
  FlattenBlocksTwo(a, b);
  Theorem_F1_SegmentationConservation(
    StringContent(a + b),
    BlockContent([a, b]),
    cap
  );
}

predicate BoundContentProjection(c: EligibleContent, cap: nat, p: ContentProjection) {
  match p
  case ContentUnchanged(_, logical) => |logical| <= cap
  case ContentTruncated(t, _) => |t| <= cap
  case ContentRefused(_) => |LogicalText(c)| > cap
}

// F2 — Bound over both eligible content shapes.
lemma Theorem_F2_Bound(c: EligibleContent, cap: nat)
  ensures BoundContentProjection(c, cap, ApplyContent(c, cap))
{
  Theorem_Project_Bound(LogicalText(c), cap);
}

// F3 — Transparency within cap, preserving exact logical text/order.
lemma Theorem_F3_Transparency(c: EligibleContent, cap: nat)
  requires |LogicalText(c)| <= cap
  ensures ApplyContent(c, cap) == ContentUnchanged(c, LogicalText(c))
{
  Theorem_Project_Transparency(LogicalText(c), cap);
}

lemma Theorem_F3_EmptyAndExactBoundary()
  ensures ApplyContent(StringContent([]), 0) ==
          ContentUnchanged(StringContent([]), [])
  ensures ApplyContent(BlockContent([]), 0) ==
          ContentUnchanged(BlockContent([]), [])
  ensures ApplyContent(StringContent(Repeat(65, 5)), 5) ==
          ContentUnchanged(StringContent(Repeat(65, 5)), Repeat(65, 5))
{
}

// F4 — Omission conservation: retained head/tail are disjoint ordered slices
// of the original; omitted counts original payload units only, and the marker
// reports that exact count. Marker-like literal units in the input do not
// change this accounting: omitted is a length identity over original slices.
lemma Theorem_F4_OmissionConservation(
  text: seq<nat>,
  cap: nat,
  t: seq<nat>,
  omitted: nat
)
  requires IsValidTruncated(text, cap, t, omitted)
  ensures exists prefixLen: nat, suffixStart: nat ::
    0 <= prefixLen <= suffixStart <= |text| &&
    t == text[..prefixLen] + Marker(omitted) + text[suffixStart..] &&
    omitted == |text| - prefixLen - (|text| - suffixStart) &&
    SafePrefixBoundary(text, prefixLen) &&
    SafeSuffixBoundary(text, suffixStart)
{
}

lemma RepeatLength(unit: nat, count: nat)
  ensures |Repeat(unit, count)| == count
  decreases count
{
  if count == 0 {
  } else {
    RepeatLength(unit, count - 1);
  }
}

lemma RepeatIndex(unit: nat, count: nat, index: nat)
  requires index < count
  requires index < |Repeat(unit, count)|
  ensures Repeat(unit, count)[index] == unit
  decreases count
{
  if count == 0 {
  } else if index == 0 {
  } else {
    RepeatLength(unit, count - 1);
    assert index - 1 < |Repeat(unit, count - 1)|;
    RepeatIndex(unit, count - 1, index - 1);
  }
}

lemma Witness_F5_AdmittedTruncation()
  ensures exists t: seq<nat>, o: nat ::
    Project(Repeat(65, 35), 31) == Truncated(t, o) &&
    IsValidTruncated(Repeat(65, 35), 31, t, o)
{
  var text := Repeat(65, 35);
  RepeatLength(65, 35);
  RepeatIndex(65, 35, 0);
  RepeatIndex(65, 35, 33);
  RepeatIndex(65, 35, 34);
  assert |text| == 35;
  assert Digits(4) == [52];
  assert Digits(33) == [51, 51];
  assert Digits(35) == [51, 53];
  assert |Marker(4)| == 29;
  assert |Marker(33)| == 30;
  assert |Marker(35)| == 30;
  assert SafePrefix(text, 1) == 1;
  assert SafeSuffixStart(text, 1, 1) == 34;
  assert ProjectFrom(text, 31, 1) == ProjectFrom(text, 31, 0);
  assert SafePrefix(text, 0) == 0;
  assert SafeSuffixStart(text, 0, 0) == 35;
  assert ProjectFrom(text, 31, 0) == Truncated(Marker(35), 35);
  assert Project(text, 31) == Truncated(Marker(35), 35);
  assert text[..0] + Marker(35) + text[35..] == Marker(35);
  assert IsValidTruncated(text, 31, Marker(35), 35);
}

// F5 — Non-vacuity: admitted under-limit, exact-limit, over-limit truncation
// and the tiny-cap explicit refusal are all exhibited, and Project is total.
lemma Theorem_F5_NonVacuity()
  ensures Project(Repeat(65, 2), 10) == Unchanged(Repeat(65, 2))
  ensures Project(Repeat(65, 3), 3) == Unchanged(Repeat(65, 3))
  ensures exists t: seq<nat>, o: nat ::
    Project(Repeat(65, 35), 31) == Truncated(t, o) &&
    IsValidTruncated(Repeat(65, 35), 31, t, o)
  ensures Project(Repeat(65, 70), 10) == Refused
{
  Witness_F5_AdmittedTruncation();
}

lemma Theorem_F5_Totality(text: seq<nat>, cap: nat)
  ensures (match Project(text, cap)
    case Unchanged(_) => true
    case Truncated(_, _) => true
    case Refused => true)
{
}

// F6 (formal fragment) — the pure model projects; it cannot mutate canonical
// input. Production mutation-freedom and provider formatting are witnessed by
// the TypeScript tests, not by Dafny.
lemma Theorem_F6_PureProjection(text: seq<nat>, cap: nat)
  ensures Project(text, cap) == Project(text, cap)
{
}

lemma ValidSlice(s: seq<nat>, lo: nat, hi: nat)
  requires ValidCodeUnits(s)
  requires lo <= hi <= |s|
  ensures ValidCodeUnits(s[lo..hi])
{
  forall i | 0 <= i < |s[lo..hi]|
    ensures 0 <= s[lo..hi][i] < 0x10000
  {
    assert s[lo..hi][i] == s[lo + i];
  }
}

// UTF-16 validity preservation for valid input code-unit sequences.
lemma Theorem_UTF16_ValidityPreserved(text: seq<nat>, cap: nat)
  requires ValidCodeUnits(text)
  ensures match Project(text, cap)
    case Unchanged(t) => t == text && ValidCodeUnits(t)
    case Truncated(t, omitted) =>
      IsValidTruncated(text, cap, t, omitted) && ValidCodeUnits(t)
    case Refused => |text| > cap
{
  Theorem_Project_Bound(text, cap);
  match Project(text, cap) {
    case Unchanged(t) =>
      assert t == text;
    case Truncated(t, omitted) =>
      MarkerValid(omitted);
      var prefixLen: nat, suffixStart: nat :|
        prefixLen <= suffixStart <= |text| &&
        t == text[..prefixLen] + Marker(omitted) + text[suffixStart..] &&
        omitted == |text| - prefixLen - (|text| - suffixStart) &&
        SafePrefixBoundary(text, prefixLen) &&
        SafeSuffixBoundary(text, suffixStart) &&
        |t| <= cap;
      ValidSlice(text, 0, prefixLen);
      ValidSlice(text, suffixStart, |text|);
      ValidCodeUnitsConcat(text[..prefixLen], Marker(omitted));
      ValidCodeUnitsConcat(
        text[..prefixLen] + Marker(omitted),
        text[suffixStart..]
      );
    case Refused =>
      assert |text| > cap;
  }
}
