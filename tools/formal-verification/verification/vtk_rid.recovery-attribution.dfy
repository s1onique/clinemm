// ACT-CLINEMM-VTK-RID — RECOVERY ATTRIBUTION CONSERVATION (verified core model)
//
// This is a hand-authored VERIFIED Dafny model of the deterministic
// recovery-attribution conservation contract. It is the formal counterpart of
// the ACTUAL TypeScript codec `providerMessagesForModelRequest` and its narrow
// attribution helper `runtimeOwnedAttributionMetadata`
// (sdk/packages/core/src/runtime/config/agent-message-codec.ts), the canonical
// projection `toProviderVisibleMessages` and tool-result serializer
// (sdk/packages/shared/src/llms/request-budget.ts), and the builder isolation
// guard `shouldMergeUserAfterToolResults`
// (sdk/packages/core/src/session/services/message-builder.ts).
//
// The executable functions below are the SAME functions the lemmas constrain,
// so the executed differential reference is the verified reference.
//
// DOMAIN (declared in the evidence authority/domain map):
//   - Source occurrences S is a finite seq<Occurrence>. Each occurrence has a
//     role, an ordered block sequence, and a raw recovery attribution bag that
//     is restricted to the TWO-FIELD runtime-owned recovery marker.
//   - Supported block shapes are: text, tool_result (tool_use_id + payload),
//     tool_call (id + name), opaque non-text. Block conversion is identity on
//     these atoms; the production adapter independently witnesses that the
//     actual codec preserves them one-to-one.
//   - Marker validity is the actual JS trim predicate over ASCII whitespace
//     (NonBlank), plus the exact authority literal. No invented regex.
//   - A synthetic origin is the occurrence INDEX; it is a ghost identity, never
//     a runtime field. Attribution is owned by occurrence, never by equal text.
//
// This model intentionally does NOT claim universal TypeScript equivalence.
// Correspondence is established by a finite differential (vtk_rid.differential.ts)
// and production-seam tests; the proof establishes the contract over the model.

datatype Role = User | Assistant | Tool | System

// `tool` folds into `user` in the provider-visible projection.
function Fold(r: Role): Role {
  if r == Tool then User else r
}

datatype Block =
  | TextBlock(s: string)
  | ToolResult(id: string, content: string)
  | ToolCall(id: string, name: string)
  | Opaque(tag: string)

function IsTR(b: Block): bool {
  b.ToolResult?
}

function AllTR(bs: seq<Block>): bool
  decreases |bs|
{
  if |bs| == 0 then true
  else IsTR(bs[0]) && AllTR(bs[1..])
}

// JS trim().length > 0 over the ASCII whitespace set (documented abstraction).
function IsWS(c: char): bool {
  c == ' ' || c == '\t' || c == '\n' || c == '\r'
}

function NonBlank(r: string): bool
  decreases |r|
{
  if |r| == 0 then false
  else !IsWS(r[0]) || NonBlank(r[1..])
}

// The TWO-FIELD runtime-owned recovery marker bag. No other metadata is modelled:
// ordinary metadata is never restored, so it is not a load-bearing field here.
datatype RawAttr =
  | NoAttr
  | Attr(authority: string, ref: string)

function EligibleAttr(m: RawAttr): bool {
  match m
  case NoAttr => false
  case Attr(a, r) => a == "execution_stagnation_recovery" && NonBlank(r)
}

datatype OptRef = NoRef | Ref(r: string)

function AttrRef(m: RawAttr): OptRef {
  match m
  case NoAttr => NoRef
  case Attr(a, r) => if a == "execution_stagnation_recovery" && NonBlank(r) then Ref(r) else NoRef
}

datatype Occurrence = Occurrence(role: Role, blocks: seq<Block>, attr: RawAttr)

datatype PMessage = PMessage(role: Role, blocks: seq<Block>)
datatype Interval = Interval(lo: nat, hi: nat)

datatype Restored = Restored(out: seq<PMessage>, attr: seq<OptRef>, ok: bool)

// Concatenation of the blocks of source occurrences [lo, hi). Total.
function ConcatBlocks(S: seq<Occurrence>, lo: nat, hi: nat): seq<Block>
  decreases if hi > lo then hi - lo else 0
{
  if lo >= hi || lo >= |S| then []
  else S[lo].blocks + ConcatBlocks(S, lo + 1, hi)
}

// The canonical consecutive-tool-result merge condition of toProviderVisibleMessages:
// message `i` merges into the current group [lo, i) iff it is a user-role
// non-empty all-tool_result message AND that group is user/all-tool_result.
function Mergeable(S: seq<Occurrence>, lo: nat, i: nat): bool {
  if !(lo < i && i < |S|) then false
  else
    Fold(S[i].role) == User &&
    |S[i].blocks| > 0 &&
    AllTR(S[i].blocks) &&
    Fold(S[lo].role) == User &&
    AllTR(ConcatBlocks(S, lo, i))
}

// CANONICAL GROUPING (toProviderVisibleMessages consecutive tool-result merge):
// a group starting at `lo` extends greedily over every subsequent source
// message that merges into the group head `lo`; it ends at the first message
// that does not merge, or at |S|.
function GroupEnd(S: seq<Occurrence>, lo: nat, j: nat): nat
  requires j <= |S|
  decreases |S| - j
  ensures GroupEnd(S, lo, j) >= j
  ensures GroupEnd(S, lo, j) <= |S|
{
  if j >= |S| then |S|
  else if lo < j && Mergeable(S, lo, j) then GroupEnd(S, lo, j + 1)
  else j
}

function GroupsFrom(S: seq<Occurrence>, lo: nat): seq<Interval>
  decreases |S| - lo
{
  if lo >= |S| then []
  else
    var hi := GroupEnd(S, lo, lo + 1);
    [Interval(lo, hi)] + GroupsFrom(S, hi)
}

function Groups(S: seq<Occurrence>): seq<Interval> {
  GroupsFrom(S, 0)
}

function CanonicalFrom(S: seq<Occurrence>, lo: nat): seq<PMessage>
  decreases |S| - lo
{
  if lo >= |S| then []
  else
    var hi := GroupEnd(S, lo, lo + 1);
    [PMessage(Fold(S[lo].role), ConcatBlocks(S, lo, hi))] + CanonicalFrom(S, hi)
}

// The independent semantic specification of the canonical projection of S.
function Canonical(S: seq<Occurrence>): seq<PMessage> {
  CanonicalFrom(S, 0)
}

// VALIDMAP — independent declarative relation between source S, candidate
// projection Q and the origin/span map M (no loop indices, no call to Restore).
function IsPartitionB(S: seq<Occurrence>, M: seq<Interval>, next: nat): bool
  decreases |M|
{
  if |M| == 0 then next == |S|
  else
    M[0].lo == next &&
    M[0].lo < M[0].hi &&
    M[0].hi <= |S| &&
    IsPartitionB(S, M[1..], M[0].hi)
}

function MembersMerge(S: seq<Occurrence>, lo: nat, hi: nat, j: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi then true
  else Mergeable(S, lo, j) && MembersMerge(S, lo, hi, j + 1)
}

function GroupsRuleB(S: seq<Occurrence>, M: seq<Interval>, prevLo: nat, hasPrev: bool): bool
  decreases |M|
{
  if |M| == 0 then true
  else
    var iv := M[0];
    (!hasPrev || !Mergeable(S, prevLo, iv.lo)) &&
    MembersMerge(S, iv.lo, iv.hi, iv.lo + 1) &&
    GroupsRuleB(S, M[1..], iv.lo, true)
}

function ContentMatch(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>): bool
  decreases |M|
{
  if |M| == 0 then |Q| == 0
  else if |Q| == 0 || M[0].lo >= |S| || M[0].hi > |S| then false
  else
    Q[0].role == Fold(S[M[0].lo].role) &&
    Q[0].blocks == ConcatBlocks(S, M[0].lo, M[0].hi) &&
    ContentMatch(S, Q[1..], M[1..])
}

function ValidMapB(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>): bool {
  IsPartitionB(S, M, 0) &&
  |Q| == |M| &&
  GroupsRuleB(S, M, 0, false) &&
  ContentMatch(S, Q, M)
}

// ATTRIBUTION VIEWS.
function NoAttrs(n: nat): seq<OptRef>
  decreases n
{
  if n == 0 then []
  else [NoRef] + NoAttrs(n - 1)
}

// Attribution restored per group: the narrow ref of the group HEAD if that head
// is an eligible recovery occurrence, otherwise NoRef.
function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  if |M| == 0 then []
  else
    var lo := M[0].lo;
    var a := if lo < |S| && EligibleAttr(S[lo].attr) then AttrRef(S[lo].attr) else NoRef;
    [a] + HeadAttrs(S, M[1..])
}

// A NON-HEAD member carrying a recovery marker is an AMBIGUOUS origin: the
// projected entry is a union of several source messages.
function GroupAmbiguous(S: seq<Occurrence>, lo: nat, hi: nat, j: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi || j >= |S| then false
  else EligibleAttr(S[j].attr) || GroupAmbiguous(S, lo, hi, j + 1)
}

function HasAmbiguous(S: seq<Occurrence>, M: seq<Interval>): bool
  decreases |M|
{
  if |M| == 0 then false
  else
    GroupAmbiguous(S, M[0].lo, M[0].hi, M[0].lo + 1) || HasAmbiguous(S, M[1..])
}

// The attribution view A(S): an ordered occurrence tuple carrying the ghost
// origin index, the EXACT reference value, and the normalised recovery content.
datatype Attributed = Attributed(origin: nat, ref: string, content: seq<Block>)

// RESTORE (providerMessagesForModelRequest): `out` is ALWAYS the candidate
// content Q unchanged; `attr` is the narrow per-entry attribution; `ok` is the
// ghost correspondence outcome. Fail-closed returns plain with NO attribution.
function Restore(S: seq<Occurrence>, Q: seq<PMessage>): Restored {
  var M := Groups(S);
  if ValidMapB(S, Q, M) && !HasAmbiguous(S, M) then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)
}

// ---------------------------------------------------------------------------
// ATTRIBUTION VIEWS A(S) / A(Restore)
// ---------------------------------------------------------------------------
function RefList(origin: nat, theRef: OptRef, content: seq<Block>): seq<Attributed> {
  match theRef
  case NoRef => []
  case Ref(r) => [Attributed(origin, r, content)]
}

// A(source): ordered attributable occurrences in the SOURCE, keyed by the
// verified origin map M. Content is the exact normalised group content.
function ASourceFrom(S: seq<Occurrence>, M: seq<Interval>): seq<Attributed>
  decreases |M|
{
  if |M| == 0 then []
  else
    var iv := M[0];
    var rest := ASourceFrom(S, M[1..]);
    if 0 <= iv.lo && iv.lo < |S| then
      RefList(iv.lo, AttrRef(S[iv.lo].attr), ConcatBlocks(S, iv.lo, iv.hi)) + rest
    else rest
}

function ASource(S: seq<Occurrence>): seq<Attributed> {
  ASourceFrom(S, Groups(S))
}

// A(Restore): recover origin through the VERIFIED map M (never by equal text).
function ARestoredFrom(M: seq<Interval>, attrs: seq<OptRef>, Q: seq<PMessage>): seq<Attributed>
  decreases |attrs|
{
  if |attrs| == 0 then []
  else if |M| == 0 || |Q| == 0 then []
  else RefList(M[0].lo, attrs[0], Q[0].blocks) + ARestoredFrom(M[1..], attrs[1..], Q[1..])
}

function ARestoredCanonical(S: seq<Occurrence>): seq<Attributed> {
  var Q := Canonical(S);
  ARestoredCanonicalFrom(S, Q, Restore(S, Q).attr)
}

function ARestoredCanonicalFrom(S: seq<Occurrence>, Q: seq<PMessage>, attrs: seq<OptRef>): seq<Attributed> {
  ARestoredFrom(Groups(S), attrs, Q)
}

// A supported recovery occurrence: eligible marker carried on a USER message
// whose blocks are not all tool_result (a text recovery instruction). It is
// therefore always a singleton group HEAD (cannot merge into a previous group,
// and no member merges into it).
predicate RecoveryShape(S: seq<Occurrence>) {
  forall j :: 0 <= j < |S| ==> (EligibleAttr(S[j].attr) ==>
    Fold(S[j].role) == User && |S[j].blocks| > 0 && !AllTR(S[j].blocks))
}

// ---------------------------------------------------------------------------
// HOST COMPOSITION (`Build` / builder isolation) and WIRE projection.
// ---------------------------------------------------------------------------
datatype HMsg = HMsg(origin: nat, role: Role, blocks: seq<Block>, attr: OptRef)

predicate IsToolResultOnly(m: HMsg) {
  m.role == User && |m.blocks| > 0 && AllTR(m.blocks)
}

// shouldMergeUserAfterToolResults: a user message after a tool-result-only user
// message merges, EXCEPT when the next message carries a runtime-owned recovery
// marker (`runtimeOwnedAttributionMetadata(next) !== undefined`).
predicate BuilderMerges(prev: HMsg, next: HMsg) {
  next.attr == NoRef &&
  prev.role == User && next.role == User &&
  IsToolResultOnly(prev) &&
  |next.blocks| > 0
}

function PrepareFrom(M: seq<Interval>, Q: seq<PMessage>, attrs: seq<OptRef>): seq<HMsg>
  decreases |attrs|
{
  if |attrs| == 0 then []
  else if |M| == 0 || |Q| == 0 then []
  else [HMsg(M[0].lo, Q[0].role, Q[0].blocks, attrs[0])] +
       PrepareFrom(M[1..], Q[1..], attrs[1..])
}

function Prepare(S: seq<Occurrence>): seq<HMsg> {
  var Q := Canonical(S);
  PrepareFrom(Groups(S), Q, Restore(S, Q).attr)
}

function BuildFold(acc: seq<HMsg>, rest: seq<HMsg>): seq<HMsg>
  decreases |rest|
{
  if |rest| == 0 then acc
  else
    var next := rest[0];
    var tail := rest[1..];
    if |acc| > 0 && BuilderMerges(acc[|acc| - 1], next) then
      var prev := acc[|acc| - 1];
      BuildFold(acc[..|acc| - 1] + [HMsg(prev.origin, prev.role, prev.blocks + next.blocks, prev.attr)], tail)
    else
      BuildFold(acc + [next], tail)
}

function Build(ms: seq<HMsg>): seq<HMsg> {
  BuildFold([], ms)
}

function AOfH(ms: seq<HMsg>): seq<Attributed>
  decreases |ms|
{
  if |ms| == 0 then []
  else RefList(ms[0].origin, ms[0].attr, ms[0].blocks) + AOfH(ms[1..])
}

function Host(S: seq<Occurrence>): seq<HMsg> {
  Build(Prepare(S))
}

// Wire projection: the provider schema is (role, content) ONLY — no authority
// envelope field exists, and the projection never inspects the host attr.
function Wire(ms: seq<HMsg>): seq<PMessage>
  decreases |ms|
{
  if |ms| == 0 then []
  else [PMessage(ms[0].role, ms[0].blocks)] + Wire(ms[1..])
}

// ===========================================================================
// PROOF LEMMAS
// ===========================================================================

lemma AttrRefWhenEligible(m: RawAttr)
  ensures EligibleAttr(m) == AttrRef(m).Ref?
{
  match m
  case NoAttr => {
  }
  case Attr(a, r) => {
  }
}

lemma ConcatBlocksOne(S: seq<Occurrence>, lo: nat)
  requires lo < |S|
  ensures ConcatBlocks(S, lo, lo + 1) == S[lo].blocks
{
  assert ConcatBlocks(S, lo + 1, lo + 1) == [];
}

lemma GroupEndMerges(S: seq<Occurrence>, lo: nat, j: nat)
  requires j <= |S|
  ensures forall m :: j <= m < GroupEnd(S, lo, j) ==> Mergeable(S, lo, m)
  ensures GroupEnd(S, lo, j) < |S| ==> !Mergeable(S, lo, GroupEnd(S, lo, j))
  decreases |S| - j
{
  if j >= |S| {
  } else if lo < j && Mergeable(S, lo, j) {
    GroupEndMerges(S, lo, j + 1);
    assert GroupEnd(S, lo, j) == GroupEnd(S, lo, j + 1);
    assert forall m :: j <= m < GroupEnd(S, lo, j) ==> Mergeable(S, lo, m);
  } else {
    assert GroupEnd(S, lo, j) == j;
    assert !Mergeable(S, lo, j);
  }
}

lemma MembersMergeForall(S: seq<Occurrence>, lo: nat, hi: nat, j: nat)
  requires forall m :: j <= m < hi ==> Mergeable(S, lo, m)
  ensures MembersMerge(S, lo, hi, j)
  decreases if hi > j then hi - j else 0
{
  if j >= hi {
  } else {
    MembersMergeForall(S, lo, hi, j + 1);
  }
}

lemma GroupsFromPartition(S: seq<Occurrence>, lo: nat)
  requires lo <= |S|
  ensures IsPartitionB(S, GroupsFrom(S, lo), lo)
  decreases |S| - lo
{
  if lo >= |S| {
  } else {
    var hi := GroupEnd(S, lo, lo + 1);
    assert hi >= lo + 1;
    assert hi <= |S|;
    GroupsFromPartition(S, hi);
  }
}

lemma CanonicalLen(S: seq<Occurrence>, lo: nat)
  requires lo <= |S|
  ensures |CanonicalFrom(S, lo)| == |GroupsFrom(S, lo)|
  decreases |S| - lo
{
  if lo >= |S| {
  } else {
    var hi := GroupEnd(S, lo, lo + 1);
    assert hi > lo;
    assert hi <= |S|;
    CanonicalLen(S, hi);
  }
}

lemma ContentMatchCanonical(S: seq<Occurrence>, lo: nat)
  requires lo <= |S|
  ensures ContentMatch(S, CanonicalFrom(S, lo), GroupsFrom(S, lo))
  decreases |S| - lo
{
  if lo >= |S| {
  } else {
    var hi := GroupEnd(S, lo, lo + 1);
    assert hi <= |S|;
    ContentMatchCanonical(S, hi);
    assert ContentMatch(S, CanonicalFrom(S, lo), GroupsFrom(S, lo));
  }
}

lemma GroupsRuleLemma(S: seq<Occurrence>, lo: nat, prevLo: nat, hasPrev: bool)
  requires lo <= |S|
  requires !hasPrev || !Mergeable(S, prevLo, lo) || lo >= |S|
  ensures GroupsRuleB(S, GroupsFrom(S, lo), prevLo, hasPrev)
  decreases |S| - lo
{
  if lo >= |S| {
  } else {
    var hi := GroupEnd(S, lo, lo + 1);
    assert hi >= lo + 1;
    assert hi <= |S|;
    assert hi > lo;
    GroupEndMerges(S, lo, lo + 1);
    assert forall m :: lo + 1 <= m < hi ==> Mergeable(S, lo, m);
    MembersMergeForall(S, lo, hi, lo + 1);
    if hi < |S| {
      assert !Mergeable(S, lo, hi);
    }
    GroupsRuleLemma(S, hi, lo, true);
  }
}

lemma ValidMapCanonical(S: seq<Occurrence>)
  ensures ValidMapB(S, Canonical(S), Groups(S))
{
  GroupsFromPartition(S, 0);
  CanonicalLen(S, 0);
  assert |Canonical(S)| == |Groups(S)|;
  GroupsRuleLemma(S, 0, 0, false);
  assert GroupsRuleB(S, Groups(S), 0, false);
  ContentMatchCanonical(S, 0);
  assert ContentMatch(S, Canonical(S), Groups(S));
}

// Attribution/fallback helpers.
lemma NoAttrsLen(n: nat)
  ensures |NoAttrs(n)| == n
  decreases n
{
  if n > 0 {
    NoAttrsLen(n - 1);
  }
}

lemma NoAttrsAt(n: nat, k: nat)
  requires 0 <= k < |NoAttrs(n)|
  ensures NoAttrs(n)[k] == NoRef
  decreases n
{
  NoAttrsLen(n);
  if k == 0 {
  } else {
    NoAttrsAt(n - 1, k - 1);
  }
}

lemma HeadAttrsLen(S: seq<Occurrence>, M: seq<Interval>)
  ensures |HeadAttrs(S, M)| == |M|
  decreases |M|
{
  if |M| > 0 {
    HeadAttrsLen(S, M[1..]);
  }
}

lemma HeadAttrsAt(S: seq<Occurrence>, M: seq<Interval>, k: nat)
  requires 0 <= k < |M|
  requires |HeadAttrs(S, M)| == |M|
  ensures HeadAttrs(S, M)[k] ==
    (if M[k].lo < |S| && EligibleAttr(S[M[k].lo].attr) then AttrRef(S[M[k].lo].attr) else NoRef)
  decreases k
{
  if k == 0 {
  } else {
    HeadAttrsAt(S, M[1..], k - 1);
  }
}

// ---------------------------------------------------------------------------
// RID-FV-01 — CANONICAL CONTENT EQUIVALENCE
// ---------------------------------------------------------------------------
lemma RestoreOut(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures Restore(S, Q).out == Q
{
}

lemma FV01_ContentEquivalence(S: seq<Occurrence>)
  ensures Restore(S, Canonical(S)).out == Canonical(S)
{
  RestoreOut(S, Canonical(S));
}

lemma FV01_PlainFallbackPreservesContent(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures Restore(S, Q).out == Q
{
  RestoreOut(S, Q);
}

// ---------------------------------------------------------------------------
// RID-FV-02 — ARBITRARY-CARDINALITY ORDERED CORRESPONDENCE
// ---------------------------------------------------------------------------
lemma FV02_CanonicalValidMap(S: seq<Occurrence>)
  ensures ValidMapB(S, Canonical(S), Groups(S))
{
  ValidMapCanonical(S);
}

lemma RestoreOkEquiv(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures Restore(S, Q).ok == (ValidMapB(S, Q, Groups(S)) && !HasAmbiguous(S, Groups(S)))
{
}

lemma FV02_SuccessImpliesValidMap(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures Restore(S, Q).ok ==> ValidMapB(S, Q, Groups(S))
{
  RestoreOkEquiv(S, Q);
}

lemma FV02_ValidCanonicalImpliesSuccess(S: seq<Occurrence>)
  requires !HasAmbiguous(S, Groups(S))
  ensures Restore(S, Canonical(S)).ok
{
  ValidMapCanonical(S);
  RestoreOkEquiv(S, Canonical(S));
}

// ---------------------------------------------------------------------------
// RID-FV-06 — FAIL-CLOSED INVALID CORRESPONDENCE
// ---------------------------------------------------------------------------
lemma FV06_FailClosed(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures !Restore(S, Q).ok ==>
    (Restore(S, Q).attr == NoAttrs(|Q|) && Restore(S, Q).out == Q)
  ensures !Restore(S, Q).ok ==>
    (forall k :: 0 <= k < |Restore(S, Q).attr| ==> Restore(S, Q).attr[k] == NoRef)
{
  RestoreOkEquiv(S, Q);
  if !Restore(S, Q).ok {
    assert Restore(S, Q).attr == NoAttrs(|Q|);
    NoAttrsLen(|Q|);
    forall k | 0 <= k < |Restore(S, Q).attr|
      ensures Restore(S, Q).attr[k] == NoRef
    {
      NoAttrsAt(|Q|, k);
    }
  }
}

lemma FV06_ValidMappingNotFallback(S: seq<Occurrence>, Q: seq<PMessage>)
  requires ValidMapB(S, Q, Groups(S)) && !HasAmbiguous(S, Groups(S))
  ensures Restore(S, Q).ok
{
  RestoreOkEquiv(S, Q);
}

// ---------------------------------------------------------------------------
// Supporting lemmas for FV-03/04/05
// ---------------------------------------------------------------------------
lemma AttrRefIfEligible(m: RawAttr)
  ensures AttrRef(m) == (if EligibleAttr(m) then AttrRef(m) else NoRef)
{
  AttrRefWhenEligible(m);
}

// ContentMatch exposes each entry's in-bounds invariant.
lemma ContentMatchInBounds(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>, k: nat)
  requires ContentMatch(S, Q, M)
  requires 0 <= k < |M|
  ensures k < |Q|
  ensures M[k].lo < |S|
  ensures M[k].hi <= |S|
  decreases |M|
{
  if |M| == 0 {
  } else if k == 0 {
    assert |Q| > 0;
  } else {
    ContentMatchInBounds(S, Q[1..], M[1..], k - 1);
  }
}

// ContentMatch exposes each entry's role and exact block span.
lemma ContentMatchBlocks(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>, k: nat)
  requires ContentMatch(S, Q, M)
  requires 0 <= k < |M|
  requires M[k].lo < |S|
  ensures k < |Q|
  ensures Q[k].blocks == ConcatBlocks(S, M[k].lo, M[k].hi)
  ensures Q[k].role == Fold(S[M[k].lo].role)
  decreases |M|
{
  if |M| == 0 {
  } else if k == 0 {
    assert |Q| > 0;
  } else {
    ContentMatchBlocks(S, Q[1..], M[1..], k - 1);
  }
}

// IsPartitionB gives every interval valid bounds.
lemma PartitionBounds(S: seq<Occurrence>, M: seq<Interval>, next: nat, k: nat)
  requires IsPartitionB(S, M, next)
  requires 0 <= k < |M|
  ensures M[k].lo < M[k].hi
  ensures M[k].hi <= |S|
  ensures M[k].lo < |S|
  decreases |M|
{
  if |M| == 0 {
  } else if k == 0 {
  } else {
    PartitionBounds(S, M[1..], M[0].hi, k - 1);
  }
}

// --- No-ambiguity and singleton-head facts under RecoveryShape -------------
// A mergeable occurrence is all-tool_result; a RecoveryShape-eligible one is
// not. Therefore no eligible occurrence is ever a NON-HEAD group member.
lemma MergeNoEligible(S: seq<Occurrence>, lo: nat, i: nat)
  requires RecoveryShape(S)
  requires Mergeable(S, lo, i)
  ensures !EligibleAttr(S[i].attr)
{
  assert i < |S|;
  assert AllTR(S[i].blocks);
  assert Fold(S[i].role) == User;
  // RecoveryShape gives: EligibleAttr(S[i].attr) ==> ... && !AllTR(S[i].blocks)
  if EligibleAttr(S[i].attr) {
    assert Fold(S[i].role) == User && |S[i].blocks| > 0 && !AllTR(S[i].blocks);
    assert false;
  }
}

lemma MembersMergeNoAmbiguous(S: seq<Occurrence>, lo: nat, hi: nat, j: nat)
  requires RecoveryShape(S)
  requires MembersMerge(S, lo, hi, j)
  ensures !GroupAmbiguous(S, lo, hi, j)
  decreases if hi > j then hi - j else 0
{
  if j >= hi || j >= |S| {
  } else {
    assert j < hi;
    assert Mergeable(S, lo, j);
    assert MembersMerge(S, lo, hi, j + 1);
    MergeNoEligible(S, lo, j);
    MembersMergeNoAmbiguous(S, lo, hi, j + 1);
    assert !GroupAmbiguous(S, lo, hi, j + 1);
  }
}

lemma RuleNoAmbiguous(S: seq<Occurrence>, M: seq<Interval>, prevLo: nat, hasPrev: bool)
  requires RecoveryShape(S)
  requires GroupsRuleB(S, M, prevLo, hasPrev)
  ensures !HasAmbiguous(S, M)
  decreases |M|
{
  if |M| == 0 {
  } else {
    var iv := M[0];
    assert MembersMerge(S, iv.lo, iv.hi, iv.lo + 1);
    MembersMergeNoAmbiguous(S, iv.lo, iv.hi, iv.lo + 1);
    assert !GroupAmbiguous(S, iv.lo, iv.hi, iv.lo + 1);
    RuleNoAmbiguous(S, M[1..], iv.lo, true);
    assert !HasAmbiguous(S, M[1..]);
  }
}

lemma NoAmbiguousShape(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures !HasAmbiguous(S, Groups(S))
{
  GroupsRuleLemma(S, 0, 0, false);
  assert GroupsRuleB(S, Groups(S), 0, false);
  RuleNoAmbiguous(S, Groups(S), 0, false);
}

// A RecoveryShape-eligible occurrence cannot merge any successor: the group it
// heads is the singleton [lo, lo+1).
lemma EligibleSingletonHead(S: seq<Occurrence>, lo: nat)
  requires RecoveryShape(S)
  requires lo < |S|
  requires EligibleAttr(S[lo].attr)
  ensures GroupEnd(S, lo, lo + 1) == lo + 1
{
  assert Fold(S[lo].role) == User && |S[lo].blocks| > 0 && !AllTR(S[lo].blocks);
  if lo + 1 >= |S| {
    assert lo + 1 == |S|;
  } else {
    ConcatBlocksOne(S, lo);
    assert AllTR(ConcatBlocks(S, lo, lo + 1)) == AllTR(S[lo].blocks);
    assert !Mergeable(S, lo, lo + 1);
  }
}

// Under RecoveryShape the canonical correspondence is VALID and UNAMBIGUOUS,
// so Restore takes the success branch and yields HeadAttrs.
lemma RestoreUnderShape(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures Restore(S, Canonical(S)).ok
  ensures Restore(S, Canonical(S)).attr == HeadAttrs(S, Groups(S))
  ensures Restore(S, Canonical(S)).out == Canonical(S)
{
  ValidMapCanonical(S);
  NoAmbiguousShape(S);
  RestoreOkEquiv(S, Canonical(S));
  assert Restore(S, Canonical(S)).ok;
  RestoreOut(S, Canonical(S));
}

// General bridge: a per-entry-consistent attribution view over M equals the
// source attribution view.
lemma ARestoredFromAsSource(S: seq<Occurrence>, M: seq<Interval>, Q: seq<PMessage>, attrs: seq<OptRef>)
  requires |M| == |Q| && |M| == |attrs|
  requires forall k :: 0 <= k < |M| ==>
    (M[k].lo < |S| &&
     attrs[k] == (if EligibleAttr(S[M[k].lo].attr) then AttrRef(S[M[k].lo].attr) else NoRef) &&
     Q[k].blocks == ConcatBlocks(S, M[k].lo, M[k].hi))
  ensures ARestoredFrom(M, attrs, Q) == ASourceFrom(S, M)
  decreases |M|
{
  if |M| == 0 {
  } else {
    var iv := M[0];
    assert M[0].lo < |S|;
    AttrRefIfEligible(S[iv.lo].attr);
    assert attrs[0] == AttrRef(S[iv.lo].attr);
    assert Q[0].blocks == ConcatBlocks(S, iv.lo, iv.hi);
    assert RefList(iv.lo, attrs[0], Q[0].blocks) ==
           RefList(iv.lo, AttrRef(S[iv.lo].attr), ConcatBlocks(S, iv.lo, iv.hi));
    assert forall k :: 0 <= k < |M[1..]| ==>
      (M[1..][k].lo < |S| &&
       attrs[1..][k] == (if EligibleAttr(S[M[1..][k].lo].attr) then AttrRef(S[M[1..][k].lo].attr) else NoRef) &&
       Q[1..][k].blocks == ConcatBlocks(S, M[1..][k].lo, M[1..][k].hi));
    ARestoredFromAsSource(S, M[1..], Q[1..], attrs[1..]);
  }
}

// RID-FV-04 — ATTRIBUTION COMPLETENESS.
// Under RecoveryShape the source retains every occurrence and the restored
// ordered attribution equals A(S) (ordered, with multiplicity).
lemma FV04_AttributionCompleteness(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures ARestoredCanonical(S) == ASource(S)
{
  RestoreUnderShape(S);
  var Q := Canonical(S);
  var M := Groups(S);
  ValidMapCanonical(S);
  assert ValidMapB(S, Q, M);
  CanonicalLen(S, 0);
  assert |Q| == |M|;
  HeadAttrsLen(S, M);
  assert |HeadAttrs(S, M)| == |M|;
  assert Restore(S, Q).attr == HeadAttrs(S, M);
  forall k | 0 <= k < |M|
    ensures M[k].lo < |S| &&
      HeadAttrs(S, M)[k] == (if EligibleAttr(S[M[k].lo].attr) then AttrRef(S[M[k].lo].attr) else NoRef) &&
      Q[k].blocks == ConcatBlocks(S, M[k].lo, M[k].hi)
  {
    PartitionBounds(S, M, 0, k);
    HeadAttrsAt(S, M, k);
    ContentMatchBlocks(S, Q, M, k);
  }
  ARestoredFromAsSource(S, M, Q, HeadAttrs(S, M));
  assert ARestoredCanonical(S) == ARestoredFrom(M, HeadAttrs(S, M), Q);
  assert ASource(S) == ASourceFrom(S, M);
}

// RID-FV-05 — ATTEMPT ISOLATION.
// Ordered occurrence identity, exact reference and content are conserved with
// multiplicity; no collapse, reassignment or stale-to-current rewrite.
lemma FV05_AttemptIsolation(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures ARestoredCanonical(S) == ASource(S)
{
  FV04_AttributionCompleteness(S);
}

// ---------------------------------------------------------------------------
// RID-FV-07 — HOST COMPOSITION (Build / builder isolation)
// ---------------------------------------------------------------------------
// Builder isolation precondition: no attributable (attr != NoRef) message is
// tool-result-only, hence never a merge target and never a merge predecessor.
predicate Cond(ms: seq<HMsg>) {
  forall i :: 0 <= i < |ms| ==> (ms[i].attr != NoRef ==> !IsToolResultOnly(ms[i]))
}

lemma CondAppend(x: seq<HMsg>, y: seq<HMsg>)
  requires Cond(x) && Cond(y)
  ensures Cond(x + y)
{
  forall i | 0 <= i < |x + y|
    ensures (x + y)[i].attr != NoRef ==> !IsToolResultOnly((x + y)[i])
  {
    if i < |x| {
      assert (x + y)[i] == x[i];
    } else {
      assert (x + y)[i] == y[i - |x|];
    }
  }
}

lemma CondPrefix(x: seq<HMsg>, n: nat)
  requires Cond(x)
  requires n <= |x|
  ensures Cond(x[..n])
{
  forall i | 0 <= i < |x[..n]|
    ensures x[..n][i].attr != NoRef ==> !IsToolResultOnly(x[..n][i])
  {
    assert x[..n][i] == x[i];
  }
}

lemma CondOfNoRefAttr(h: HMsg)
  requires h.attr == NoRef
  ensures Cond([h])
{
}

lemma AOfHAppend(x: seq<HMsg>, y: seq<HMsg>)
  ensures AOfH(x + y) == AOfH(x) + AOfH(y)
  decreases |x|
{
  if |x| == 0 {
    assert x + y == y;
    assert AOfH(x) == [];
    assert AOfH(x + y) == AOfH(y);
  } else {
    assert (x + y)[0] == x[0];
    assert (x + y)[1..] == x[1..] + y;
    AOfHAppend(x[1..], y);
  }
}

lemma AOfHPrepare(M: seq<Interval>, Q: seq<PMessage>, attrs: seq<OptRef>)
  ensures AOfH(PrepareFrom(M, Q, attrs)) == ARestoredFrom(M, attrs, Q)
  decreases |attrs|
{
  if |attrs| == 0 {
  } else if |M| == 0 || |Q| == 0 {
  } else {
    AOfHPrepare(M[1..], Q[1..], attrs[1..]);
  }
}

// GroupEnd-derived hi for every canonical group.
lemma GroupsHi(S: seq<Occurrence>, lo0: nat, k: nat)
  requires lo0 <= |S|
  requires k < |GroupsFrom(S, lo0)|
  ensures GroupsFrom(S, lo0)[k].lo < |S|
  ensures GroupsFrom(S, lo0)[k].hi <= |S|
  ensures GroupsFrom(S, lo0)[k].lo < GroupsFrom(S, lo0)[k].hi
  ensures GroupsFrom(S, lo0)[k].lo < |S| ==>
          GroupsFrom(S, lo0)[k].hi ==
          GroupEnd(S, GroupsFrom(S, lo0)[k].lo, GroupsFrom(S, lo0)[k].lo + 1)
  decreases |S| - lo0
{
  if lo0 >= |S| {
  } else {
    var hi := GroupEnd(S, lo0, lo0 + 1);
    assert hi <= |S|;
    assert GroupsFrom(S, lo0) == [Interval(lo0, hi)] + GroupsFrom(S, hi);
    if k == 0 {
      assert GroupsFrom(S, lo0)[0].lo == lo0;
      assert GroupsFrom(S, lo0)[0].hi == hi;
      assert lo0 < hi;
    } else {
      assert GroupsFrom(S, lo0)[k] == GroupsFrom(S, hi)[k - 1];
      assert k - 1 < |GroupsFrom(S, hi)|;
      GroupsHi(S, hi, k - 1);
    }
  }
}

lemma PrepareFromLen(M: seq<Interval>, Q: seq<PMessage>, attrs: seq<OptRef>)
  requires |M| == |Q| && |M| == |attrs|
  ensures |PrepareFrom(M, Q, attrs)| == |attrs|
  decreases |attrs|
{
  if |attrs| == 0 {
  } else {
    assert |M| > 0 && |Q| > 0;
    PrepareFromLen(M[1..], Q[1..], attrs[1..]);
  }
}

lemma PrepareFromAt(M: seq<Interval>, Q: seq<PMessage>, attrs: seq<OptRef>, k: nat)
  requires |M| == |Q| && |M| == |attrs|
  requires |PrepareFrom(M, Q, attrs)| == |attrs|
  requires 0 <= k < |attrs|
  ensures PrepareFrom(M, Q, attrs)[k] == HMsg(M[k].lo, Q[k].role, Q[k].blocks, attrs[k])
  decreases k
{
  if k == 0 {
    assert PrepareFrom(M, Q, attrs) ==
      [HMsg(M[0].lo, Q[0].role, Q[0].blocks, attrs[0])] +
      PrepareFrom(M[1..], Q[1..], attrs[1..]);
  } else {
    assert |attrs| >= 2;
    PrepareFromLen(M[1..], Q[1..], attrs[1..]);
    assert PrepareFrom(M, Q, attrs) ==
      [HMsg(M[0].lo, Q[0].role, Q[0].blocks, attrs[0])] +
      PrepareFrom(M[1..], Q[1..], attrs[1..]);
    assert PrepareFrom(M, Q, attrs)[k] ==
      PrepareFrom(M[1..], Q[1..], attrs[1..])[k - 1];
    PrepareFromAt(M[1..], Q[1..], attrs[1..], k - 1);
    assert M[1..][k - 1] == M[k];
    assert Q[1..][k - 1] == Q[k];
    assert attrs[1..][k - 1] == attrs[k];
  }
}

// Under RecoveryShape no attributable prepared message is tool-result-only.
lemma HostCond(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures Cond(Prepare(S))
{
  RestoreUnderShape(S);
  ValidMapCanonical(S);
  var M := Groups(S);
  var Q := Canonical(S);
  var attrs := HeadAttrs(S, M);
  assert ValidMapB(S, Q, M);
  CanonicalLen(S, 0);
  HeadAttrsLen(S, M);
  assert |M| == |Q| && |M| == |attrs|;
  assert Restore(S, Q).attr == attrs;
  assert Prepare(S) == PrepareFrom(M, Q, attrs);
  PrepareFromLen(M, Q, attrs);
  assert |Prepare(S)| == |M|;
  forall i | 0 <= i < |Prepare(S)|
    ensures Prepare(S)[i].attr != NoRef ==> !IsToolResultOnly(Prepare(S)[i])
  {
    PrepareFromAt(M, Q, attrs, i);
    var lo := M[i].lo;
    PartitionBounds(S, M, 0, i);
    HeadAttrsAt(S, M, i);
    if Prepare(S)[i].attr != NoRef {
      assert EligibleAttr(S[lo].attr);
      EligibleSingletonHead(S, lo);
      GroupsHi(S, 0, i);
      assert M[i].hi == lo + 1;
      ConcatBlocksOne(S, lo);
      ContentMatchBlocks(S, Q, M, i);
      assert Q[i].blocks == ConcatBlocks(S, lo, M[i].hi);
      assert Q[i].blocks == S[lo].blocks;
      assert Fold(S[lo].role) == User && |S[lo].blocks| > 0 && !AllTR(S[lo].blocks);
      assert Q[i].role == Fold(S[lo].role);
      assert !AllTR(Q[i].blocks);
      assert !IsToolResultOnly(Prepare(S)[i]);
    }
  }
}

lemma CondTail(x: seq<HMsg>)
  requires Cond(x)
  requires |x| >= 1
  ensures Cond(x[1..])
{
  forall i | 0 <= i < |x[1..]|
    ensures x[1..][i].attr != NoRef ==> !IsToolResultOnly(x[1..][i])
  {
    assert x[1..][i] == x[i + 1];
  }
}

// Builder isolation: an attributable message is never merged into or over.
lemma BuildFoldA(acc: seq<HMsg>, rest: seq<HMsg>)
  requires Cond(acc) && Cond(rest)
  ensures AOfH(BuildFold(acc, rest)) == AOfH(acc) + AOfH(rest)
  decreases |rest|
{
  if |rest| == 0 {
    assert BuildFold(acc, rest) == acc;
    assert AOfH(rest) == [];
  } else {
    var next := rest[0];
    var tail := rest[1..];
    assert rest == [next] + tail;
    CondTail(rest);
    if |acc| > 0 && BuilderMerges(acc[|acc| - 1], next) {
      var prev := acc[|acc| - 1];
      assert IsToolResultOnly(prev);
      assert next.attr == NoRef;
      if prev.attr != NoRef {
        assert !IsToolResultOnly(prev);
        assert false;
      }
      assert prev.attr == NoRef;
      var merged := HMsg(prev.origin, prev.role, prev.blocks + next.blocks, prev.attr);
      var accPre := acc[..|acc| - 1];
      assert acc == accPre + [prev];
      var ms1 := accPre + [merged];
      CondPrefix(acc, |acc| - 1);
      assert merged.attr == NoRef;
      CondOfNoRefAttr(merged);
      CondAppend(accPre, [merged]);
      assert Cond(ms1);
      BuildFoldA(ms1, tail);
      AOfHAppend(accPre, [prev]);
      assert AOfH([prev]) == [];
      assert AOfH(acc) == AOfH(accPre);
      AOfHAppend(accPre, [merged]);
      assert AOfH([merged]) == [];
      assert AOfH(ms1) == AOfH(accPre);
      AOfHAppend([next], tail);
      assert AOfH([next]) == [];
      assert AOfH(rest) == AOfH(tail);
      assert BuildFold(acc, rest) == BuildFold(ms1, tail);
    } else {
      var ms1 := acc + [next];
      assert next.attr != NoRef ==> !IsToolResultOnly(next);
      assert Cond([next]);
      CondAppend(acc, [next]);
      assert Cond(ms1);
      BuildFoldA(ms1, tail);
      AOfHAppend(acc, [next]);
      assert AOfH(ms1) == AOfH(acc) + AOfH([next]);
      AOfHAppend([next], tail);
      assert AOfH(rest) == AOfH([next]) + AOfH(tail);
      assert BuildFold(acc, rest) == BuildFold(ms1, tail);
    }
  }
}

// RID-FV-07 — HOST COMPOSITION (identity retention K).
// A(Host(S)) == A(S) under RecoveryShape, with identity retention.
lemma FV07_HostComposition(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures AOfH(Host(S)) == ASource(S)
{
  HostCond(S);
  assert Cond([]);
  BuildFoldA([], Prepare(S));
  assert AOfH(Host(S)) == AOfH(Prepare(S));
  RestoreUnderShape(S);
  var M := Groups(S);
  var Q := Canonical(S);
  assert Restore(S, Q).attr == HeadAttrs(S, M);
  assert Prepare(S) == PrepareFrom(M, Q, HeadAttrs(S, M));
  AOfHPrepare(M, Q, HeadAttrs(S, M));
  assert AOfH(Prepare(S)) == ARestoredFrom(M, HeadAttrs(S, M), Q);
  FV04_AttributionCompleteness(S);
  assert ARestoredCanonical(S) == ARestoredFrom(M, HeadAttrs(S, M), Q);
  assert ARestoredCanonical(S) == ASource(S);
}

// ---------------------------------------------------------------------------
// RID-FV-08 — WIRE RETIREMENT / NON-LEAKAGE
// ---------------------------------------------------------------------------
lemma WireLen(ms: seq<HMsg>)
  ensures |Wire(ms)| == |ms|
  decreases |ms|
{
  if |ms| > 0 {
    WireLen(ms[1..]);
  }
}

lemma WireAt(ms: seq<HMsg>, k: nat)
  requires 0 <= k < |ms|
  requires |ms| > 0
  requires |Wire(ms)| == |ms|
  ensures Wire(ms)[k] == PMessage(ms[k].role, ms[k].blocks)
  decreases |ms|
{
  if k == 0 {
  } else {
    WireLen(ms[1..]);
    WireAt(ms[1..], k - 1);
  }
}

lemma WireIgnoresAttr(ms1: seq<HMsg>, ms2: seq<HMsg>)
  requires |ms1| == |ms2|
  requires forall k :: 0 <= k < |ms1| ==> ms1[k].role == ms2[k].role && ms1[k].blocks == ms2[k].blocks
  ensures Wire(ms1) == Wire(ms2)
  decreases |ms1|
{
  if |ms1| == 0 {
  } else {
    WireIgnoresAttr(ms1[1..], ms2[1..]);
  }
}

// Provider-facing schema carries role+blocks only; authority metadata never
// appears in the wire envelope and never changes Wire for equal content.
lemma FV08_WireRetirement(ms: seq<HMsg>)
  ensures |Wire(ms)| == |ms|
  ensures forall k :: 0 <= k < |ms| ==> Wire(ms)[k] == PMessage(ms[k].role, ms[k].blocks)
{
  WireLen(ms);
  forall k | 0 <= k < |ms|
    ensures Wire(ms)[k] == PMessage(ms[k].role, ms[k].blocks)
  {
    WireAt(ms, k);
  }
}

lemma FV08_AuthorityDoesNotChangeWire(ms1: seq<HMsg>, ms2: seq<HMsg>)
  requires |ms1| == |ms2|
  requires forall k :: 0 <= k < |ms1| ==> ms1[k].role == ms2[k].role && ms1[k].blocks == ms2[k].blocks
  ensures Wire(ms1) == Wire(ms2)
{
  WireIgnoresAttr(ms1, ms2);
}

// ===========================================================================
// NONVACUITY WITNESSES — one concrete instance per theorem
// ===========================================================================
function WOrd(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("a")], NoAttr)]
}
function WRec(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("a")], NoAttr),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-1"))]
}
function WGroup3(): seq<Occurrence> {
  [Occurrence(Tool, [ToolResult("id1", "r1")], NoAttr),
   Occurrence(Tool, [ToolResult("id2", "r2")], NoAttr),
   Occurrence(Tool, [ToolResult("id3", "r3")], NoAttr)]
}
function WRec2(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-1")),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-2"))]
}

lemma RecoveryShapeWRec()
  ensures RecoveryShape(WRec())
{
  forall j | 0 <= j < |WRec()|
    ensures EligibleAttr(WRec()[j].attr) ==>
      (Fold(WRec()[j].role) == User && |WRec()[j].blocks| > 0 && !AllTR(WRec()[j].blocks))
  {
    if j == 1 {
      assert WRec()[1] == Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-1"));
      assert !AllTR([TextBlock("rec")]);
    } else {
      assert j == 0;
      assert !EligibleAttr(WRec()[j].attr);
    }
  }
}

lemma RecoveryShapeWRec2()
  ensures RecoveryShape(WRec2())
{
  forall j | 0 <= j < |WRec2()|
    ensures EligibleAttr(WRec2()[j].attr) ==>
      (Fold(WRec2()[j].role) == User && |WRec2()[j].blocks| > 0 && !AllTR(WRec2()[j].blocks))
  {
    assert !AllTR([TextBlock("rec")]);
  }
}

lemma Witness_FV01()
  ensures Restore(WRec(), Canonical(WRec())).out == Canonical(WRec())
{
  FV01_ContentEquivalence(WRec());
  assert |WRec()| == 2;
}

lemma Witness_FV02()
  ensures ValidMapB(WGroup3(), Canonical(WGroup3()), Groups(WGroup3()))
{
  FV02_CanonicalValidMap(WGroup3());
  assert |Canonical(WGroup3())| == 1;
}

lemma Witness_FV03()
  ensures Restore(WRec(), Canonical(WRec())).ok
{
  FV03_AttributionSoundness(WRec(), Canonical(WRec()));
  RestoreUnderShape(WRec());
  assert Restore(WRec(), Canonical(WRec())).ok;
}

lemma Witness_FV04()
  ensures ARestoredCanonical(WRec()) == ASource(WRec())
  ensures |ARestoredCanonical(WRec())| == 1
{
  RecoveryShapeWRec();
  FV04_AttributionCompleteness(WRec());
  assert |ARestoredCanonical(WRec())| == 1;
}

lemma Witness_FV05()
  ensures ARestoredCanonical(WRec2()) == ASource(WRec2())
  ensures |ARestoredCanonical(WRec2())| == 2
{
  RecoveryShapeWRec2();
  FV05_AttemptIsolation(WRec2());
  assert |ARestoredCanonical(WRec2())| == 2;
}

lemma Witness_FV06()
  ensures !Restore(WRec(), []).ok
  ensures Restore(WRec(), []).attr == NoAttrs(0)
{
  FV06_FailClosed(WRec(), []);
  assert !ValidMapB(WRec(), [], Groups(WRec()));
  RestoreOkEquiv(WRec(), []);
  assert !Restore(WRec(), []).ok;
}

lemma Witness_FV07()
  ensures AOfH(Host(WRec())) == ASource(WRec())
  ensures |AOfH(Host(WRec()))| == 1
{
  RecoveryShapeWRec();
  FV07_HostComposition(WRec());
  assert |AOfH(Host(WRec()))| == 1;
}

lemma Witness_FV08()
  ensures |Wire(Host(WRec()))| == |Host(WRec())|
  ensures Wire(Host(WRec())) ==
    [PMessage(Host(WRec())[0].role, Host(WRec())[0].blocks)] + Wire(Host(WRec())[1..])
{
  FV08_WireRetirement(Host(WRec()));
  assert |Host(WRec())| == 2;
}

// RID-FV-03 — ATTRIBUTION SOUNDNESS.
// Every restored marker has an eligible source origin, the exact reference
// value, and the exact block correspondence; no fabricated marker, no
// unrelated metadata: only the two narrow fields are recovered.
lemma FV03_AttributionSoundness(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures Restore(S, Q).ok ==>
    (forall k :: 0 <= k < |Restore(S, Q).attr| ==>
      (Restore(S, Q).attr[k].Ref? ==>
        (k < |Groups(S)| &&
         Groups(S)[k].lo < |S| &&
         EligibleAttr(S[Groups(S)[k].lo].attr) &&
         AttrRef(S[Groups(S)[k].lo].attr) == Restore(S, Q).attr[k] &&
         k < |Q| &&
         Q[k].blocks == ConcatBlocks(S, Groups(S)[k].lo, Groups(S)[k].hi))))
{
  if Restore(S, Q).ok {
    var M := Groups(S);
    assert ValidMapB(S, Q, M);
    assert !HasAmbiguous(S, M);
    assert Restore(S, Q).attr == HeadAttrs(S, M);
    HeadAttrsLen(S, M);
    assert |Restore(S, Q).attr| == |M|;
    forall k | 0 <= k < |Restore(S, Q).attr|
      ensures Restore(S, Q).attr[k].Ref? ==>
        (k < |M| &&
         M[k].lo < |S| &&
         EligibleAttr(S[M[k].lo].attr) &&
         AttrRef(S[M[k].lo].attr) == Restore(S, Q).attr[k] &&
         k < |Q| &&
         Q[k].blocks == ConcatBlocks(S, M[k].lo, M[k].hi))
    {
      HeadAttrsAt(S, M, k);
      if Restore(S, Q).attr[k].Ref? {
        var cond := M[k].lo < |S| && EligibleAttr(S[M[k].lo].attr);
        if cond {
          assert Restore(S, Q).attr[k] == AttrRef(S[M[k].lo].attr);
          ContentMatchBlocks(S, Q, M, k);
        } else {
          assert Restore(S, Q).attr[k] == NoRef;
          assert false;
        }
      }
    }
  }
}
