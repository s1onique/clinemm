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

// ACT-CLINEMM-VTK-RID-C1 (F03) — EXACT ECMAScript WhiteSpace ∪ LineTerminator.
//
// The predecessor abstraction recognized only four ASCII characters. The
// ACTUAL production helper `runtimeOwnedAttributionMetadata` decides marker
// eligibility with `attemptRef.trim().length > 0`, and the pinned JavaScript
// runtime's `String.prototype.trim` removes EXACTLY the 25 code points of
// ECMA-262 WhiteSpace ∪ LineTerminator (empirically witnessed: 0x000B, 0x000C,
// 0x00A0, 0x1680, 0x2000..0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000,
// 0xFEFF all trim to empty, while 0x0085, 0x180E, 0x200B do not).
//
// REPRESENTATION. Dafny `char` is a Unicode SCALAR VALUE (not a UTF-16 code
// unit), so every supplementary character is ONE char and, being outside this
// set, is nonblank. The 25 code points above are all BMP and none is a
// surrogate, so for well-formed Unicode strings the predicate agrees with the
// JS code-unit predicate. ILL-FORMED (unpaired-surrogate) strings are outside
// the declared domain; the adapter reports them rather than normalizing.
function IsWS(c: char): bool {
  0x0009 <= c as int <= 0x000D ||
  c as int == 0x0020 ||
  c as int == 0x00A0 ||
  c as int == 0x1680 ||
  (0x2000 <= c as int <= 0x200A) ||
  c as int == 0x2028 ||
  c as int == 0x2029 ||
  c as int == 0x202F ||
  c as int == 0x205F ||
  c as int == 0x3000 ||
  c as int == 0xFEFF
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
// ACT-CLINEMM-VTK-RID-C1 (F01) — VERIFIED OPERATIONAL IMPLEMENTATION.
//
// `Restore` above is the DECLARATIVE reference: it decides success by calling
// `ValidMapB`. `RestoreOperational` below is a SEPARATELY VERIFIED EXECUTABLE
// algorithm whose control/data flow corresponds to the ACTUAL production checker
// `providerMessagesForModelRequest` (sdk/packages/core/src/runtime/config/
// agent-message-codec.ts):
//
//   * a TARGET GROUP CURSOR `g` walks the candidate projection entries,
//   * a SOURCE MEMBER CURSOR walks the group's ordered source occurrences,
//   * a BLOCK CURSOR `c` consumes the candidate entry's block span in source
//     order and requires EXACT EXHAUSTION of the candidate entry,
//   * a group whose non-head member carries a shape-valid recovery marker is an
//     AMBIGUOUS origin and fails closed,
//   * no orphan target group and no missing group is accepted,
//   * ATTRIBUTION IS PUBLISHED ONLY AFTER ALL CHECKS PASS; any failure returns
//     the candidate Q UNCHANGED with NO markers.
//
// It DOES NOT call `ValidMapB`, `Restore` or `ContentMatch` to decide success,
// and has NO precondition asserting the validity of the candidate it checks.
// It is verified to agree with `Restore` and with `ValidMapB` on arbitrary
// finite inputs (including invalid Q).
// ---------------------------------------------------------------------------

// Ordered member-span consumption with an explicit block cursor. Returns true
// iff EACH member (in source order) consumes the NEXT contiguous block span
// equal to that member's own blocks, and the candidate entry is EXHAUSTED
// exactly at the end (cursor == |blocks|). There is no fixed group bound.
function OpConsumeExact(S: seq<Occurrence>, blocks: seq<Block>, hi: nat, j: nat, c: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then
    false
  else
    blocks[c .. c + |S[j].blocks|] == S[j].blocks &&
    OpConsumeExact(S, blocks, hi, j + 1, c + |S[j].blocks|)
}

// Target-group-cursor walk over the ordered origin interval map M.
function OpWalkFrom(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>, g: nat): bool
  decreases |M|
{
  if |M| == 0 then
    g == |Q|
  else if g >= |Q| then
    false
  else
    var iv := M[0];
    iv.lo < iv.hi && iv.hi <= |S| &&
    Q[g].role == Fold(S[iv.lo].role) &&
    OpConsumeExact(S, Q[g].blocks, iv.hi, iv.lo, 0) &&
    !GroupAmbiguous(S, iv.lo, iv.hi, iv.lo + 1) &&
    OpWalkFrom(S, Q, M[1..], g + 1)
}

// The operational checker on candidate Q over source S. Its span map is the
// canonical grouping of S (what the production codec derives); the algorithm
// CONSUMES its spans and DECIDES success.
function RestoreOperational(S: seq<Occurrence>, Q: seq<PMessage>): Restored {
  var M := Groups(S);
  if OpWalkFrom(S, Q, M, 0) then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)
}

// Supporting slice lemma.
lemma SliceConcatBlocks(a: seq<Block>, lo: nat, mid: nat, hi: nat)
  requires 0 <= lo <= mid <= hi <= |a|
  ensures a[lo .. mid] + a[mid .. hi] == a[lo .. hi]
{
  assert |a[lo .. mid] + a[mid .. hi]| == |a[lo .. hi]|;
  forall k | 0 <= k < |a[lo .. hi]|
    ensures (a[lo .. mid] + a[mid .. hi])[k] == a[lo .. hi][k]
  {
    if k < mid - lo {
      assert (a[lo .. mid] + a[mid .. hi])[k] == a[lo .. mid][k];
      assert a[lo .. mid][k] == a[lo + k];
      assert a[lo .. hi][k] == a[lo + k];
    } else {
      assert (a[lo .. mid] + a[mid .. hi])[k] == a[mid .. hi][k - (mid - lo)];
      assert a[mid .. hi][k - (mid - lo)] == a[lo + k];
      assert a[lo .. hi][k] == a[lo + k];
    }
  }
}

// OpConsumeExact <-> exact ordered concatenation of the members' blocks.
lemma OpConsumeExactConcat(S: seq<Occurrence>, blocks: seq<Block>, j: nat, hi: nat, c: nat)
  requires j <= hi <= |S|
  requires c <= |blocks|
  ensures OpConsumeExact(S, blocks, hi, j, c) <==>
    (c + |ConcatBlocks(S, j, hi)| == |blocks| &&
     blocks[c .. c + |ConcatBlocks(S, j, hi)|] == ConcatBlocks(S, j, hi))
  decreases hi - j
{
  if j >= hi {
    assert ConcatBlocks(S, j, hi) == [];
    assert blocks[c .. c] == [];
  } else {
    var n := |S[j].blocks|;
    var rest := ConcatBlocks(S, j + 1, hi);
    assert ConcatBlocks(S, j, hi) == S[j].blocks + rest;
    assert |ConcatBlocks(S, j, hi)| == n + |rest|;
    if c + n > |blocks| {
      assert !OpConsumeExact(S, blocks, hi, j, c);
      assert !(c + |ConcatBlocks(S, j, hi)| == |blocks|);
    } else {
      OpConsumeExactConcat(S, blocks, j + 1, hi, c + n);
      // LHS expansion
      assert OpConsumeExact(S, blocks, hi, j, c) <==>
        (blocks[c .. c + n] == S[j].blocks && OpConsumeExact(S, blocks, hi, j + 1, c + n));
      // RHS expansion: use the IH and (when in bounds) the slice split.
      if c + n + |rest| <= |blocks| {
        SliceConcatBlocks(blocks, c, c + n, c + n + |rest|);
        assert blocks[c .. c + n + |rest|] == blocks[c .. c + n] + blocks[c + n .. c + n + |rest|];
        if blocks[c .. c + n + |rest|] == S[j].blocks + rest {
          // prefix/suffix cancellation
          assert |blocks[c .. c + n]| == n;
          assert |blocks[c + n .. c + n + |rest|]| == |rest|;
          forall k | 0 <= k < n
            ensures blocks[c .. c + n][k] == S[j].blocks[k]
          {
            assert blocks[c .. c + n + |rest|][k] == blocks[c + k];
            assert (S[j].blocks + rest)[k] == S[j].blocks[k];
            assert blocks[c .. c + n][k] == blocks[c + k];
          }
          assert blocks[c .. c + n] == S[j].blocks;
          forall k | 0 <= k < |rest|
            ensures blocks[c + n .. c + n + |rest|][k] == rest[k]
          {
            assert blocks[c .. c + n + |rest|][n + k] == blocks[c + n + k];
            assert (S[j].blocks + rest)[n + k] == rest[k];
            assert blocks[c + n .. c + n + |rest|][k] == blocks[c + n + k];
          }
          assert blocks[c + n .. c + n + |rest|] == rest;
        }
        if blocks[c .. c + n] == S[j].blocks && blocks[c + n .. c + n + |rest|] == rest {
          assert blocks[c .. c + n + |rest|] == S[j].blocks + rest;
        }
        assert blocks[c .. c + |ConcatBlocks(S, j, hi)|] == S[j].blocks + rest <==>
          (blocks[c .. c + n] == S[j].blocks && blocks[c + n .. c + n + |rest|] == rest);
      } else {
        // Out of bounds: the candidate entry cannot be exhausted.
        assert c + |ConcatBlocks(S, j, hi)| > |blocks|;
        assert c + n + |rest| != |blocks|;
      }
      // Combine.
      assert (c + |ConcatBlocks(S, j, hi)| == |blocks|) == (c + n + |rest| == |blocks|);
    }
  }
}

// The target-group cursor walk is exactly (g + |M| == |Q|) plus ContentMatch
// over the shifted candidate, plus absence of ambiguous non-head markers.
lemma OpWalkFromEq(S: seq<Occurrence>, Q: seq<PMessage>, M: seq<Interval>, g: nat)
  requires g <= |Q|
  requires forall k :: 0 <= k < |M| ==> M[k].lo < M[k].hi && M[k].hi <= |S|
  ensures OpWalkFrom(S, Q, M, g) <==>
    (g + |M| == |Q| && ContentMatch(S, Q[g..], M) && !HasAmbiguous(S, M))
  decreases |M|
{
  if |M| == 0 {
    assert |Q[g..]| == |Q| - g;
    assert ContentMatch(S, Q[g..], []) == (|Q[g..]| == 0);
  } else if g >= |Q| {
    assert !OpWalkFrom(S, Q, M, g);
    assert g + |M| != |Q|;
  } else {
    var iv := M[0];
    var rest := M[1..];
    assert g + 1 <= |Q|;
    assert forall k :: 0 <= k < |rest| ==> rest[k].lo < rest[k].hi && rest[k].hi <= |S|;
    OpWalkFromEq(S, Q, rest, g + 1);
    assert |Q[g..]| >= 1;
    assert Q[g..][0] == Q[g];
    assert Q[g..][1..] == Q[g + 1..];
    assert |Q[g..]| == |Q| - g;
    assert (g + 1) + |rest| == |Q| <==> g + |M| == |Q|;
    assert iv.lo < |S|;
    OpConsumeExactConcat(S, Q[g].blocks, iv.lo, iv.hi, 0);
    assert Q[g].blocks[0 .. |Q[g].blocks|] == Q[g].blocks;
    assert OpConsumeExact(S, Q[g].blocks, iv.hi, iv.lo, 0) <==>
           Q[g].blocks == ConcatBlocks(S, iv.lo, iv.hi);
    assert HasAmbiguous(S, M) ==
      (GroupAmbiguous(S, iv.lo, iv.hi, iv.lo + 1) || HasAmbiguous(S, rest));
    assert ContentMatch(S, Q[g..], M) ==
      (Q[g].role == Fold(S[iv.lo].role) &&
       Q[g].blocks == ConcatBlocks(S, iv.lo, iv.hi) &&
       ContentMatch(S, Q[g + 1..], rest));
    assert OpWalkFrom(S, Q, M, g) ==
      (iv.lo < iv.hi && iv.hi <= |S| &&
       Q[g].role == Fold(S[iv.lo].role) &&
       OpConsumeExact(S, Q[g].blocks, iv.hi, iv.lo, 0) &&
       !GroupAmbiguous(S, iv.lo, iv.hi, iv.lo + 1) &&
       OpWalkFrom(S, Q, rest, g + 1));
  }
}

// All group intervals of the canonical grouping are in-bounds and non-empty.
lemma GroupsBounds(S: seq<Occurrence>)
  ensures forall k :: 0 <= k < |Groups(S)| ==>
    Groups(S)[k].lo < Groups(S)[k].hi && Groups(S)[k].hi <= |S|
{
  GroupsFromPartition(S, 0);
  forall k | 0 <= k < |Groups(S)|
    ensures Groups(S)[k].lo < Groups(S)[k].hi && Groups(S)[k].hi <= |S|
  {
    PartitionBounds(S, Groups(S), 0, k);
  }
}

// Operational acceptance <-> the declarative ValidMapB + no ambiguity.
lemma OpWalkValidMap(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures OpWalkFrom(S, Q, Groups(S), 0) <==>
    (ValidMapB(S, Q, Groups(S)) && !HasAmbiguous(S, Groups(S)))
{
  GroupsBounds(S);
  GroupsFromPartition(S, 0);
  GroupsRuleLemma(S, 0, 0, false);
  OpWalkFromEq(S, Q, Groups(S), 0);
  assert Q[0..] == Q;
  assert |Q[0..]| == |Q|;
  assert IsPartitionB(S, Groups(S), 0);
  assert GroupsRuleB(S, Groups(S), 0, false);
}

// F01 — refinement to the declarative reference implementation.
lemma F01_OperationalRefinesReference(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures RestoreOperational(S, Q) == Restore(S, Q)
{
  OpWalkValidMap(S, Q);
  var M := Groups(S);
  assert OpWalkFrom(S, Q, M, 0) ==
    (ValidMapB(S, Q, M) && !HasAmbiguous(S, M));
}

// F01 — operational success implies the independent declarative relation.
lemma F01_OperationalSuccessImpliesValidMap(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures RestoreOperational(S, Q).ok ==>
    (ValidMapB(S, Q, Groups(S)) && !HasAmbiguous(S, Groups(S)))
{
  OpWalkValidMap(S, Q);
}

// F01 — operational completeness on a supported canonical correspondence.
lemma F01_OperationalCompleteCanonical(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures RestoreOperational(S, Canonical(S)).ok
{
  ValidMapCanonical(S);
  NoAmbiguousShape(S);
  OpWalkValidMap(S, Canonical(S));
}

// F01 — fail-closed: failure returns the candidate unchanged and unmarked.
lemma F01_OperationalFailClosed(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures !RestoreOperational(S, Q).ok ==>
    (RestoreOperational(S, Q).attr == NoAttrs(|Q|) && RestoreOperational(S, Q).out == Q)
{
}

// F01 — content conservation of the operational implementation.
lemma F01_OperationalContent(S: seq<Occurrence>, Q: seq<PMessage>)
  ensures RestoreOperational(S, Q).out == Q
{
}

// F01 — operational fail-closed under ambiguity (a shape-valid non-head marker).
lemma F01_OperationalAmbiguousRejected(S: seq<Occurrence>, Q: seq<PMessage>)
  requires HasAmbiguous(S, Groups(S))
  ensures !RestoreOperational(S, Q).ok
  ensures RestoreOperational(S, Q).out == Q
  ensures forall k :: 0 <= k < |RestoreOperational(S, Q).attr| ==>
    RestoreOperational(S, Q).attr[k] == NoRef
{
  OpWalkValidMap(S, Q);
  assert !OpWalkFrom(S, Q, Groups(S), 0);
  assert RestoreOperational(S, Q) == Restored(Q, NoAttrs(|Q|), false);
  NoAttrsLen(|Q|);
  forall k | 0 <= k < |RestoreOperational(S, Q).attr|
    ensures RestoreOperational(S, Q).attr[k] == NoRef
  {
    NoAttrsAt(|Q|, k);
  }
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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C1 (F02) — INDEPENDENT SOURCE-OCCURRENCE ORACLE.
//
// `ASource` above reads its order/spans from `Groups(S)`, which is the SAME
// derived authority the restoration path uses, so it cannot by itself expose a
// grouping defect. `ASourceIndependent` scans the ORIGINAL occurrences in
// increasing source index and derives the eligible recovery shape from the
// INPUT marker alone. It does NOT call Groups, Canonical, Restore, HeadAttrs,
// ValidMapB or any output-derived map. Each eligible occurrence contributes
// exactly one (origin_index, exact_ref, original_normalized_recovery_blocks)
// tuple, preserving sequence ORDER and MULTIPLICITY (repeated text, repeated
// refs and stale refs are all preserved as-is).
// ---------------------------------------------------------------------------

// A supported valid recovery occurrence: narrow recovery marker, user-role,
// non-empty, and NOT an all-tool_result block sequence (i.e. a recovery
// INSTRUCTION, not a tool-result payload).
predicate EligibleRecovery(occ: Occurrence) {
  EligibleAttr(occ.attr) && Fold(occ.role) == User &&
  |occ.blocks| > 0 && !AllTR(occ.blocks)
}

function ASourceIndependentFrom(S: seq<Occurrence>, j: nat): seq<Attributed>
  decreases |S| - j
{
  if j >= |S| then []
  else if EligibleRecovery(S[j]) then
    RefList(j, AttrRef(S[j].attr), S[j].blocks) + ASourceIndependentFrom(S, j + 1)
  else ASourceIndependentFrom(S, j + 1)
}

function ASourceIndependent(S: seq<Occurrence>): seq<Attributed> {
  ASourceIndependentFrom(S, 0)
}

// Supporting facts for the independent oracle.
lemma AttrRefNoRefWhenIneligible(m: RawAttr)
  ensures !EligibleAttr(m) ==> AttrRef(m) == NoRef
{
  AttrRefWhenEligible(m);
}

lemma ASourceIndepSkip(S: seq<Occurrence>, lo: nat, hi: nat)
  requires lo <= hi <= |S|
  requires forall j :: lo <= j < hi ==> !EligibleRecovery(S[j])
  ensures ASourceIndependentFrom(S, lo) == ASourceIndependentFrom(S, hi)
  decreases hi - lo
{
  if lo >= hi {
  } else {
    assert !EligibleRecovery(S[lo]);
    assert ASourceIndependentFrom(S, lo) == ASourceIndependentFrom(S, lo + 1);
    ASourceIndepSkip(S, lo + 1, hi);
  }
}

// Under RecoveryShape, the derived-group oracle `ASource` and the independent
// source scan agree (order, multiplicity and content).
lemma ASourceFromIndep(S: seq<Occurrence>, lo: nat)
  requires RecoveryShape(S)
  requires lo <= |S|
  ensures ASourceFrom(S, GroupsFrom(S, lo)) == ASourceIndependentFrom(S, lo)
  decreases |S| - lo
{
  if lo >= |S| {
    assert GroupsFrom(S, lo) == [];
    assert ASourceFrom(S, GroupsFrom(S, lo)) == [];
    assert ASourceIndependentFrom(S, lo) == [];
  } else {
    var hi := GroupEnd(S, lo, lo + 1);
    assert hi > lo;
    assert hi <= |S|;
    assert GroupsFrom(S, lo) == [Interval(lo, hi)] + GroupsFrom(S, hi);
    ASourceFromIndep(S, hi);
    // Contribution of this group.
    if EligibleAttr(S[lo].attr) {
      assert EligibleRecovery(S[lo]);
      EligibleSingletonHead(S, lo);
      assert hi == lo + 1;
      ConcatBlocksOne(S, lo);
      assert AttrRef(S[lo].attr).Ref?;
      assert RefList(lo, AttrRef(S[lo].attr), S[lo].blocks) ==
             [Attributed(lo, AttrRef(S[lo].attr).r, S[lo].blocks)];
      assert ASourceIndependentFrom(S, lo) ==
             [Attributed(lo, AttrRef(S[lo].attr).r, S[lo].blocks)] + ASourceIndependentFrom(S, lo + 1);
      assert ASourceFrom(S, GroupsFrom(S, lo)) ==
             RefList(lo, AttrRef(S[lo].attr), ConcatBlocks(S, lo, hi)) +
             ASourceFrom(S, GroupsFrom(S, hi));
    } else {
      AttrRefNoRefWhenIneligible(S[lo].attr);
      assert RefList(lo, AttrRef(S[lo].attr), ConcatBlocks(S, lo, hi)) == [];
      // Every member of the group is ineligible (RecoveryShape + merge).
      GroupEndMerges(S, lo, lo + 1);
      forall j | lo <= j < hi
        ensures !EligibleRecovery(S[j])
      {
        if j == lo {
          assert !EligibleAttr(S[j].attr);
        } else {
          assert Mergeable(S, lo, j);
          MergeNoEligible(S, lo, j);
          assert !EligibleAttr(S[j].attr);
        }
      }
      ASourceIndepSkip(S, lo, hi);
      assert ASourceIndependentFrom(S, lo) == ASourceIndependentFrom(S, hi);
      assert ASourceFrom(S, GroupsFrom(S, lo)) ==
             ASourceFrom(S, GroupsFrom(S, hi));
    }
  }
}

lemma ASourceEqualsIndependent(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures ASource(S) == ASourceIndependent(S)
{
  ASourceFromIndep(S, 0);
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

// ACT-CLINEMM-VTK-RID-C1 (F02) — strengthened FV-04/FV-05 that refer to the
// INDEPENDENT source-occurrence oracle (not the derived grouping). The old
// statement above is retained as a corollary.
lemma FV04_AttributionCompletenessIndependent(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures ARestoredCanonical(S) == ASourceIndependent(S)
{
  FV04_AttributionCompleteness(S);
  ASourceEqualsIndependent(S);
  assert ASource(S) == ASourceIndependent(S);
}

lemma FV05_AttemptIsolationIndependent(S: seq<Occurrence>)
  requires RecoveryShape(S)
  ensures ARestoredCanonical(S) == ASourceIndependent(S)
{
  FV04_AttributionCompletenessIndependent(S);
}

// ACT-CLINEMM-VTK-RID-C1 (F02) — the eligible-occurrence structural facts:
// under RecoveryShape every eligible valid recovery occurrence is exactly one
// SINGLETON canonical group, that group has the same source occurrence and
// blocks, and every eligible index occurs exactly once in the partition.
lemma F02_EligibleSingletonGroup(S: seq<Occurrence>, j: nat)
  requires RecoveryShape(S)
  requires j < |S|
  requires EligibleAttr(S[j].attr)
  ensures GroupEnd(S, j, j + 1) == j + 1
  ensures forall k :: 0 <= k < |Groups(S)| ==>
    (Groups(S)[k].lo == j ==> Groups(S)[k].hi == j + 1)
{
  EligibleSingletonHead(S, j);
  // Every group whose lo == j has hi == GroupEnd(S, j, j+1) (GroupsHi).
  forall k | 0 <= k < |Groups(S)|
    ensures Groups(S)[k].lo == j ==> Groups(S)[k].hi == j + 1
  {
    GroupsHi(S, 0, k);
    if Groups(S)[k].lo == j {
      assert Groups(S)[k].hi == GroupEnd(S, j, j + 1);
    }
  }
}

// The independent oracle NEVER invents attribution: every element it reports
// comes from an eligible original occurrence and carries that occurrence's
// EXACT reference and the occurrence's own blocks.
lemma F02_IndependentOracleSound(S: seq<Occurrence>, j: nat)
  requires j <= |S|
  ensures forall a :: a in ASourceIndependentFrom(S, j) ==>
    (a.origin < |S| &&
     EligibleAttr(S[a.origin].attr) &&
     EligibleRecovery(S[a.origin]) &&
     AttrRef(S[a.origin].attr) == Ref(a.ref) &&
     a.content == S[a.origin].blocks &&
     j <= a.origin)
  decreases |S| - j
{
  if j >= |S| {
  } else if EligibleRecovery(S[j]) {
    F02_IndependentOracleSound(S, j + 1);
    AttrRefWhenEligible(S[j].attr);
    assert ASourceIndependentFrom(S, j) ==
      RefList(j, AttrRef(S[j].attr), S[j].blocks) + ASourceIndependentFrom(S, j + 1);
    forall a | a in ASourceIndependentFrom(S, j)
      ensures (a.origin < |S| &&
        EligibleAttr(S[a.origin].attr) &&
        EligibleRecovery(S[a.origin]) &&
        AttrRef(S[a.origin].attr) == Ref(a.ref) &&
        a.content == S[a.origin].blocks &&
        j <= a.origin)
    {
      if a in RefList(j, AttrRef(S[j].attr), S[j].blocks) {
        assert a == Attributed(j, AttrRef(S[j].attr).r, S[j].blocks);
        assert a.origin == j;
        assert a.ref == AttrRef(S[j].attr).r;
        assert AttrRef(S[j].attr) == Ref(a.ref);
        assert a.content == S[j].blocks;
      } else {
        assert a in ASourceIndependentFrom(S, j + 1);
      }
    }
  } else {
    F02_IndependentOracleSound(S, j + 1);
    assert ASourceIndependentFrom(S, j) == ASourceIndependentFrom(S, j + 1);
  }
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
// ACT-CLINEMM-VTK-RID-C1 (FV-07) — NONIDENTITY RETENTION COMPOSITION (K)
//
// K is a retention relation over ORIGINAL source indices. It is applied to the
// original occurrence sequence with the ORIGINAL origin index preserved — the
// retained subsequence is NOT renumbered. `ARetainedIndependent` derives the
// expected attribution from the INPUT S and K alone (never from the host's
// final attribution). Reconstructed content with no original origin (a summary
// or carry-forward notice) carries NoAttr and can never acquire an old marker.
// ---------------------------------------------------------------------------
datatype Retained = Retained(origin: nat, occ: Occurrence)

function OccsOf(R: seq<Retained>): seq<Occurrence>
  decreases |R|
{
  if |R| == 0 then [] else [R[0].occ] + OccsOf(R[1..])
}

// Keep original index j iff K[j]. Original origin is preserved in `origin`.
function RetainFrom(S: seq<Occurrence>, K: seq<bool>, j: nat): seq<Retained>
  requires |K| == |S|
  decreases |S| - j
{
  if j >= |S| then []
  else if K[j] then [Retained(j, S[j])] + RetainFrom(S, K, j + 1)
  else RetainFrom(S, K, j + 1)
}

function RetainOriginsFrom(S: seq<Occurrence>, K: seq<bool>, j: nat): seq<nat>
  requires |K| == |S|
  decreases |S| - j
{
  if j >= |S| then []
  else if K[j] then [j] + RetainOriginsFrom(S, K, j + 1)
  else RetainOriginsFrom(S, K, j + 1)
}

function ARetainedFrom(S: seq<Occurrence>, K: seq<bool>, j: nat): seq<Attributed>
  requires |K| == |S|
  decreases |S| - j
{
  if j >= |S| then []
  else if K[j] && EligibleRecovery(S[j]) then
    RefList(j, AttrRef(S[j].attr), S[j].blocks) + ARetainedFrom(S, K, j + 1)
  else ARetainedFrom(S, K, j + 1)
}

function ARetainedIndependent(S: seq<Occurrence>, K: seq<bool>): seq<Attributed>
  requires |K| == |S|
{
  ARetainedFrom(S, K, 0)
}

function MapOrigins(v: seq<Attributed>, O: seq<nat>): seq<Attributed>
  decreases |v|
{
  if |v| == 0 then []
  else
    [Attributed((if v[0].origin < |O| then O[v[0].origin] else v[0].origin),
                v[0].ref, v[0].content)] + MapOrigins(v[1..], O)
}

function RemapH(ms: seq<HMsg>, O: seq<nat>): seq<HMsg>
  decreases |ms|
{
  if |ms| == 0 then []
  else
    [HMsg((if ms[0].origin < |O| then O[ms[0].origin] else ms[0].origin),
          ms[0].role, ms[0].blocks, ms[0].attr)] + RemapH(ms[1..], O)
}

// The retained host: run the incumbent host pipeline over the retained
// occurrences, then restore the ORIGINAL origin indices.
function HostRetained(S: seq<Occurrence>, K: seq<bool>): seq<HMsg>
  requires |K| == |S|
{
  RemapH(Host(OccsOf(RetainFrom(S, K, 0))), RetainOriginsFrom(S, K, 0))
}

function AllTrue(n: nat): seq<bool>
  decreases n
{
  if n == 0 then [] else [true] + AllTrue(n - 1)
}

// Number of kept ORIGINAL indices strictly before j (= retained index of j).
function KeptBefore(S: seq<Occurrence>, K: seq<bool>, j: nat): nat
  requires |K| == |S|
  requires j <= |S|
  decreases j
{
  if j == 0 then 0
  else if K[j - 1] then KeptBefore(S, K, j - 1) + 1
  else KeptBefore(S, K, j - 1)
}

// --- FV-07 RETENTION PROOF LAYER -------------------------------------------

lemma OccsOfLen(R: seq<Retained>)
  ensures |OccsOf(R)| == |R|
  decreases |R|
{
  if |R| > 0 {
    OccsOfLen(R[1..]);
  }
}

lemma RetainLen(S: seq<Occurrence>, K: seq<bool>, j: nat)
  requires |K| == |S|
  ensures |RetainFrom(S, K, j)| == |RetainOriginsFrom(S, K, j)|
  ensures |OccsOf(RetainFrom(S, K, j))| == |RetainOriginsFrom(S, K, j)|
  decreases |S| - j
{
  if j >= |S| {
  } else if K[j] {
    RetainLen(S, K, j + 1);
    OccsOfLen(RetainFrom(S, K, j));
  } else {
    RetainLen(S, K, j + 1);
    OccsOfLen(RetainFrom(S, K, j));
  }
}

lemma OccsOfAt(R: seq<Retained>, i: nat)
  requires 0 <= i < |R|
  ensures |OccsOf(R)| == |R| && OccsOf(R)[i] == R[i].occ
  decreases i
{
  OccsOfLen(R);
  if i == 0 {
  } else {
    OccsOfAt(R[1..], i - 1);
  }
}

// Every retained horizon is correctly re-mapped: original origin preserved.
lemma RetainCorrespond(S: seq<Occurrence>, K: seq<bool>, j: nat)
  requires |K| == |S|
  requires j <= |S|
  ensures forall i :: 0 <= i < |RetainOriginsFrom(S, K, j)| ==>
    (|RetainFrom(S, K, j)| == |RetainOriginsFrom(S, K, j)| &&
     |OccsOf(RetainFrom(S, K, j))| == |RetainOriginsFrom(S, K, j)| &&
     RetainOriginsFrom(S, K, j)[i] >= j &&
     RetainOriginsFrom(S, K, j)[i] < |S| &&
     RetainFrom(S, K, j)[i].origin == RetainOriginsFrom(S, K, j)[i] &&
     OccsOf(RetainFrom(S, K, j))[i] == S[RetainOriginsFrom(S, K, j)[i]])
  decreases |S| - j
{
  RetainLen(S, K, j);
  if j >= |S| {
  } else if K[j] {
    RetainLen(S, K, j + 1);
    RetainCorrespond(S, K, j + 1);
    assert RetainFrom(S, K, j) == [Retained(j, S[j])] + RetainFrom(S, K, j + 1);
    assert RetainOriginsFrom(S, K, j) == [j] + RetainOriginsFrom(S, K, j + 1);
    assert OccsOf(RetainFrom(S, K, j)) == [S[j]] + OccsOf(RetainFrom(S, K, j + 1));
    forall i | 0 <= i < |RetainOriginsFrom(S, K, j)|
      ensures (|RetainFrom(S, K, j)| == |RetainOriginsFrom(S, K, j)| &&
        |OccsOf(RetainFrom(S, K, j))| == |RetainOriginsFrom(S, K, j)| &&
        RetainOriginsFrom(S, K, j)[i] >= j &&
        RetainOriginsFrom(S, K, j)[i] < |S| &&
        RetainFrom(S, K, j)[i].origin == RetainOriginsFrom(S, K, j)[i] &&
        OccsOf(RetainFrom(S, K, j))[i] == S[RetainOriginsFrom(S, K, j)[i]])
    {
      if i == 0 {
        assert RetainOriginsFrom(S, K, j)[0] == j;
        assert RetainFrom(S, K, j)[0] == Retained(j, S[j]);
        assert OccsOf(RetainFrom(S, K, j))[0] == S[j];
      } else {
        assert RetainOriginsFrom(S, K, j)[i] == RetainOriginsFrom(S, K, j + 1)[i - 1];
        assert RetainFrom(S, K, j)[i] == RetainFrom(S, K, j + 1)[i - 1];
        assert OccsOf(RetainFrom(S, K, j))[i] == OccsOf(RetainFrom(S, K, j + 1))[i - 1];
        assert 0 <= i - 1 < |RetainOriginsFrom(S, K, j + 1)|;
      }
    }
  } else {
    RetainCorrespond(S, K, j + 1);
    assert RetainFrom(S, K, j) == RetainFrom(S, K, j + 1);
    assert RetainOriginsFrom(S, K, j) == RetainOriginsFrom(S, K, j + 1);
    assert OccsOf(RetainFrom(S, K, j)) == OccsOf(RetainFrom(S, K, j + 1));
    forall i | 0 <= i < |RetainOriginsFrom(S, K, j)|
      ensures (|RetainFrom(S, K, j)| == |RetainOriginsFrom(S, K, j)| &&
        |OccsOf(RetainFrom(S, K, j))| == |RetainOriginsFrom(S, K, j)| &&
        RetainOriginsFrom(S, K, j)[i] >= j &&
        RetainOriginsFrom(S, K, j)[i] < |S| &&
        RetainFrom(S, K, j)[i].origin == RetainOriginsFrom(S, K, j)[i] &&
        OccsOf(RetainFrom(S, K, j))[i] == S[RetainOriginsFrom(S, K, j)[i]])
    {
      assert 0 <= i < |RetainOriginsFrom(S, K, j + 1)|;
      assert RetainFrom(S, K, j)[i] == RetainFrom(S, K, j + 1)[i];
    }
  }
}

lemma AllTrueLen(n: nat)
  ensures |AllTrue(n)| == n
  decreases n
{
  if n > 0 {
    AllTrueLen(n - 1);
  }
}

lemma AllTrueAt(n: nat, j: nat)
  requires j < |AllTrue(n)|
  ensures AllTrue(n)[j]
  decreases n
{
  if j == 0 {
  } else {
    AllTrueAt(n - 1, j - 1);
  }
}

// Attribution-array length of `Restore` on the canonical candidate: always
// |Groups(S)|, in both the success and the fail-closed branch.
lemma RestoreAttrLen(S: seq<Occurrence>)
  ensures |Restore(S, Canonical(S)).attr| == |Groups(S)|
{
  var M := Groups(S);
  var Q := Canonical(S);
  CanonicalLen(S, 0);
  if ValidMapB(S, Q, M) && !HasAmbiguous(S, M) {
    HeadAttrsLen(S, M);
  } else {
    NoAttrsLen(|Q|);
  }
}

// Every prepared host message carries an origin index inside the source.
lemma PrepareOriginsBound(S: seq<Occurrence>)
  ensures forall i :: 0 <= i < |Prepare(S)| ==> Prepare(S)[i].origin < |S|
{
  var M := Groups(S);
  var Q := Canonical(S);
  var attrs := Restore(S, Q).attr;
  RestoreAttrLen(S);
  CanonicalLen(S, 0);
  GroupsFromPartition(S, 0);
  assert Prepare(S) == PrepareFrom(M, Q, attrs);
  PrepareFromLen(M, Q, attrs);
  forall i | 0 <= i < |Prepare(S)|
    ensures Prepare(S)[i].origin < |S|
  {
    assert 0 <= i < |attrs|;
    PrepareFromAt(M, Q, attrs, i);
    PartitionBounds(S, M, 0, i);
    assert Prepare(S)[i] == HMsg(M[i].lo, Q[i].role, Q[i].blocks, attrs[i]);
  }
}

lemma BuildFoldOriginsBound(acc: seq<HMsg>, rest: seq<HMsg>, bs: nat)
  requires forall i :: 0 <= i < |acc| ==> acc[i].origin < bs
  requires forall i :: 0 <= i < |rest| ==> rest[i].origin < bs
  ensures forall i :: 0 <= i < |BuildFold(acc, rest)| ==> BuildFold(acc, rest)[i].origin < bs
  decreases |rest|
{
  if |rest| == 0 {
  } else {
    var next := rest[0];
    var tail := rest[1..];
    assert forall i :: 0 <= i < |tail| ==> tail[i].origin < bs;
    if |acc| > 0 && BuilderMerges(acc[|acc| - 1], next) {
      var prev := acc[|acc| - 1];
      var merged := HMsg(prev.origin, prev.role, prev.blocks + next.blocks, prev.attr);
      var accPre := acc[..|acc| - 1];
      var ms1 := accPre + [merged];
      assert acc == accPre + [prev];
      assert forall i :: 0 <= i < |ms1| ==> ms1[i].origin < bs;
      assert merged.origin == prev.origin;
      assert prev.origin < bs;
      BuildFoldOriginsBound(ms1, tail, bs);
    } else {
      var ms1 := acc + [next];
      assert forall i :: 0 <= i < |ms1| ==> ms1[i].origin < bs;
      BuildFoldOriginsBound(ms1, tail, bs);
    }
  }
}

lemma HostOriginsBound(S: seq<Occurrence>)
  ensures forall i :: 0 <= i < |Host(S)| ==> Host(S)[i].origin < |S|
{
  PrepareOriginsBound(S);
  assert Host(S) == BuildFold([], Prepare(S));
  BuildFoldOriginsBound([], Prepare(S), |S|);
}

// --- origin remapping helpers ----------------------------------------------

lemma MapOriginsConcat(a: seq<Attributed>, b: seq<Attributed>, O: seq<nat>)
  ensures MapOrigins(a + b, O) == MapOrigins(a, O) + MapOrigins(b, O)
  decreases |a|
{
  if |a| == 0 {
    assert a + b == b;
  } else {
    assert (a + b)[0] == a[0];
    assert (a + b)[1..] == a[1..] + b;
    MapOriginsConcat(a[1..], b, O);
  }
}

lemma AOfHRemapH(ms: seq<HMsg>, O: seq<nat>)
  ensures AOfH(RemapH(ms, O)) == MapOrigins(AOfH(ms), O)
  decreases |ms|
{
  if |ms| == 0 {
    assert RemapH(ms, O) == [];
    assert AOfH(ms) == [];
    assert MapOrigins([], O) == [];
  } else {
    var h := ms[0];
    assert RemapH(ms, O) ==
      [HMsg(if h.origin < |O| then O[h.origin] else h.origin, h.role, h.blocks, h.attr)] +
      RemapH(ms[1..], O);
    if h.attr == NoRef {
      assert AOfH(ms) == AOfH(ms[1..]);
      assert AOfH(RemapH(ms, O)) == AOfH(RemapH(ms[1..], O));
    } else {
      assert AOfH(ms) ==
        [Attributed(h.origin, h.attr.r, h.blocks)] + AOfH(ms[1..]);
      assert AOfH(RemapH(ms, O)) ==
        [Attributed(if h.origin < |O| then O[h.origin] else h.origin, h.attr.r, h.blocks)] +
        AOfH(RemapH(ms[1..], O));
      assert MapOrigins(AOfH(ms), O) ==
        [Attributed(if h.origin < |O| then O[h.origin] else h.origin, h.attr.r, h.blocks)] +
        MapOrigins(AOfH(ms[1..]), O);
    }
    AOfHRemapH(ms[1..], O);
  }
}

// Shifting the index by one for the prefix-appended retained occurrence.
lemma ASourceIndepShiftPrefix(x: Occurrence, T: seq<Occurrence>, y: nat, O: seq<nat>, i: nat)
  requires |O| == |T|
  requires i <= |T|
  ensures MapOrigins(ASourceIndependentFrom([x] + T, i + 1), [y] + O) ==
          MapOrigins(ASourceIndependentFrom(T, i), O)
  decreases |T| - i
{
  if i >= |T| {
    assert ASourceIndependentFrom(T, i) == [];
    assert i + 1 >= |[x] + T|;
    assert ASourceIndependentFrom([x] + T, i + 1) == [];
  } else {
    assert ([x] + T)[i + 1] == T[i];
    assert ([y] + O)[i + 1] == O[i];
    assert |[y] + O| == 1 + |O|;
    assert ASourceIndependentFrom(T, i) ==
      (if EligibleRecovery(T[i]) then RefList(i, AttrRef(T[i].attr), T[i].blocks) else []) +
      ASourceIndependentFrom(T, i + 1);
    assert ASourceIndependentFrom([x] + T, i + 1) ==
      (if EligibleRecovery(T[i]) then RefList(i + 1, AttrRef(T[i].attr), T[i].blocks) else []) +
      ASourceIndependentFrom([x] + T, i + 2);
    if EligibleRecovery(T[i]) {
      if AttrRef(T[i].attr).Ref? {
        assert RefList(i, AttrRef(T[i].attr), T[i].blocks) ==
               [Attributed(i, AttrRef(T[i].attr).r, T[i].blocks)];
        assert RefList(i + 1, AttrRef(T[i].attr), T[i].blocks) ==
               [Attributed(i + 1, AttrRef(T[i].attr).r, T[i].blocks)];
        assert i < |O|;
        assert MapOrigins([Attributed(i, AttrRef(T[i].attr).r, T[i].blocks)], O) ==
               [Attributed(O[i], AttrRef(T[i].attr).r, T[i].blocks)];
        assert MapOrigins([Attributed(i + 1, AttrRef(T[i].attr).r, T[i].blocks)], [y] + O) ==
               [Attributed(([y] + O)[i + 1], AttrRef(T[i].attr).r, T[i].blocks)];
        assert ([y] + O)[i + 1] == O[i];
      } else {
        assert RefList(i, AttrRef(T[i].attr), T[i].blocks) == [];
        assert RefList(i + 1, AttrRef(T[i].attr), T[i].blocks) == [];
      }
    }
    ASourceIndepShiftPrefix(x, T, y, O, i + 1);
    assert MapOrigins(
      (if EligibleRecovery(T[i]) then RefList(i, AttrRef(T[i].attr), T[i].blocks) else []) +
        ASourceIndependentFrom(T, i + 1), O) ==
      MapOrigins((if EligibleRecovery(T[i]) then RefList(i, AttrRef(T[i].attr), T[i].blocks) else []), O) +
      MapOrigins(ASourceIndependentFrom(T, i + 1), O);
    assert MapOrigins(
      (if EligibleRecovery(T[i]) then RefList(i + 1, AttrRef(T[i].attr), T[i].blocks) else []) +
        ASourceIndependentFrom([x] + T, i + 2), [y] + O) ==
      MapOrigins((if EligibleRecovery(T[i]) then RefList(i + 1, AttrRef(T[i].attr), T[i].blocks) else []), [y] + O) +
      MapOrigins(ASourceIndependentFrom([x] + T, i + 2), [y] + O);
  }
}

// The independent retained oracle equals the origin-remapped scan over the
// retained subsequence: the retained index i corresponds to original O[i].
lemma RetainScan(S: seq<Occurrence>, K: seq<bool>, j: nat)
  requires |K| == |S|
  requires j <= |S|
  ensures MapOrigins(ASourceIndependentFrom(OccsOf(RetainFrom(S, K, j)), 0), RetainOriginsFrom(S, K, j)) ==
          ARetainedFrom(S, K, j)
  decreases |S| - j
{
  if j >= |S| {
    assert RetainFrom(S, K, j) == [];
    assert OccsOf(RetainFrom(S, K, j)) == [];
    assert RetainOriginsFrom(S, K, j) == [];
    assert ARetainedFrom(S, K, j) == [];
    assert ASourceIndependentFrom(OccsOf(RetainFrom(S, K, j)), 0) == [];
    assert MapOrigins(ASourceIndependentFrom(OccsOf(RetainFrom(S, K, j)), 0), RetainOriginsFrom(S, K, j)) == [];
  } else if K[j] {
    var T := OccsOf(RetainFrom(S, K, j + 1));
    var O := RetainOriginsFrom(S, K, j + 1);
    RetainLen(S, K, j + 1);
    assert |O| == |T|;
    assert RetainFrom(S, K, j) == [Retained(j, S[j])] + RetainFrom(S, K, j + 1);
    assert OccsOf(RetainFrom(S, K, j)) == [S[j]] + T;
    assert RetainOriginsFrom(S, K, j) == [j] + O;
    RetainScan(S, K, j + 1);
    ASourceIndepShiftPrefix(S[j], T, j, O, 0);
    assert MapOrigins(ASourceIndependentFrom([S[j]] + T, 1), [j] + O) ==
           MapOrigins(ASourceIndependentFrom(T, 0), O);
    if EligibleRecovery(S[j]) {
      AttrRefWhenEligible(S[j].attr);
      assert AttrRef(S[j].attr).Ref?;
      assert ASourceIndependentFrom([S[j]] + T, 0) ==
        RefList(0, AttrRef(S[j].attr), S[j].blocks) + ASourceIndependentFrom([S[j]] + T, 1);
      assert RefList(0, AttrRef(S[j].attr), S[j].blocks) ==
        [Attributed(0, AttrRef(S[j].attr).r, S[j].blocks)];
      assert MapOrigins([Attributed(0, AttrRef(S[j].attr).r, S[j].blocks)], [j] + O) ==
        [Attributed(j, AttrRef(S[j].attr).r, S[j].blocks)];
      MapOriginsConcat(RefList(0, AttrRef(S[j].attr), S[j].blocks),
                       ASourceIndependentFrom([S[j]] + T, 1), [j] + O);
      assert MapOrigins(ASourceIndependentFrom([S[j]] + T, 0), [j] + O) ==
        [Attributed(j, AttrRef(S[j].attr).r, S[j].blocks)] +
        MapOrigins(ASourceIndependentFrom(T, 0), O);
      assert ARetainedFrom(S, K, j) ==
        RefList(j, AttrRef(S[j].attr), S[j].blocks) + ARetainedFrom(S, K, j + 1);
      assert RefList(j, AttrRef(S[j].attr), S[j].blocks) ==
        [Attributed(j, AttrRef(S[j].attr).r, S[j].blocks)];
    } else {
      assert ASourceIndependentFrom([S[j]] + T, 0) == ASourceIndependentFrom([S[j]] + T, 1);
      assert ARetainedFrom(S, K, j) == ARetainedFrom(S, K, j + 1);
    }
  } else {
    assert RetainFrom(S, K, j) == RetainFrom(S, K, j + 1);
    assert OccsOf(RetainFrom(S, K, j)) == OccsOf(RetainFrom(S, K, j + 1));
    assert RetainOriginsFrom(S, K, j) == RetainOriginsFrom(S, K, j + 1);
    assert ARetainedFrom(S, K, j) == ARetainedFrom(S, K, j + 1);
    RetainScan(S, K, j + 1);
  }
}

// Retention preserves the supported recovery shape.
lemma RecoveryShapeRetained(S: seq<Occurrence>, K: seq<bool>)
  requires |K| == |S|
  requires RecoveryShape(S)
  ensures RecoveryShape(OccsOf(RetainFrom(S, K, 0)))
{
  RetainLen(S, K, 0);
  RetainCorrespond(S, K, 0);
  assert |OccsOf(RetainFrom(S, K, 0))| == |RetainOriginsFrom(S, K, 0)|;
  forall i | 0 <= i < |OccsOf(RetainFrom(S, K, 0))|
    ensures EligibleAttr(OccsOf(RetainFrom(S, K, 0))[i].attr) ==>
      (Fold(OccsOf(RetainFrom(S, K, 0))[i].role) == User &&
       |OccsOf(RetainFrom(S, K, 0))[i].blocks| > 0 &&
       !AllTR(OccsOf(RetainFrom(S, K, 0))[i].blocks))
  {
    assert i < |RetainOriginsFrom(S, K, 0)|;
    var idx := RetainOriginsFrom(S, K, 0)[i];
    assert OccsOf(RetainFrom(S, K, 0))[i] == S[idx];
    assert idx < |S|;
    if EligibleAttr(OccsOf(RetainFrom(S, K, 0))[i].attr) {
      assert EligibleAttr(S[idx].attr);
      assert Fold(S[idx].role) == User;
    }
  }
}

// ACT-CLINEMM-VTK-RID-C1 (FV-07) — RETENTION COMPOSITION THEOREM.
// For any declared retention K over the ORIGINAL indices, the host pipeline
// restricted to the retained occurrences (with original origins restored)
// yields exactly the independent retained attribution oracle.
lemma FV07_RetentionComposition(S: seq<Occurrence>, K: seq<bool>)
  requires |K| == |S|
  requires RecoveryShape(S)
  ensures AOfH(HostRetained(S, K)) == ARetainedIndependent(S, K)
{
  var S2 := OccsOf(RetainFrom(S, K, 0));
  var O := RetainOriginsFrom(S, K, 0);
  RetainLen(S, K, 0);
  assert |S2| == |O|;
  RecoveryShapeRetained(S, K);
  FV07_HostComposition(S2);
  ASourceEqualsIndependent(S2);
  AOfHRemapH(Host(S2), O);
  RetainScan(S, K, 0);
  assert HostRetained(S, K) == RemapH(Host(S2), O);
  assert AOfH(HostRetained(S, K)) == AOfH(RemapH(Host(S2), O));
  assert AOfH(RemapH(Host(S2), O)) == MapOrigins(AOfH(Host(S2)), O);
  assert AOfH(Host(S2)) == ASource(S2);
  assert ASource(S2) == ASourceIndependent(S2);
  assert ASourceIndependent(S2) == ASourceIndependentFrom(S2, 0);
  assert MapOrigins(ASourceIndependentFrom(S2, 0), O) == ARetainedFrom(S, K, 0);
  assert ARetainedFrom(S, K, 0) == ARetainedIndependent(S, K);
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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C1 (FV-08) — REPRESENTABLE FORBIDDEN WIRE ENVELOPE
//
// The predecessor wire model used PMessage(role, blocks) alone: the type could
// NOT represent a forbidden field, so it was a schema, not a discriminating
// executable result. This envelope type CAN represent the forbidden
// authority/ref fields, and the executable emitter emits ONLY the allowed
// role/content keys. A well-typed mutant that inserts a forbidden field must
// fail the independent WireSpec postcondition (M07).
// ---------------------------------------------------------------------------
datatype WireField =
  | WFRole(r: Role)
  | WFBlocks(bs: seq<Block>)
  | WFAuthority(a: string)
  | WFRecoveryRef(refValue: string)

datatype WireMsg = WireMsg(fields: seq<WireField>)

// The exact allowed top-level key roster of a provider-facing envelope.
function EmitFields(m: HMsg): seq<WireField> {
  [WFRole(m.role), WFBlocks(m.blocks)]
}

function EmitWireMsg(m: HMsg): WireMsg {
  WireMsg(EmitFields(m))
}

function EmitEnvelope(ms: seq<HMsg>): seq<WireMsg>
  decreases |ms|
{
  if |ms| == 0 then [] else [EmitWireMsg(ms[0])] + EmitEnvelope(ms[1..])
}

function HasRoleField(w: WireMsg): bool {
  |w.fields| >= 1 && w.fields[0].WFRole?
}

function HasBlocksField(w: WireMsg): bool {
  |w.fields| >= 2 && w.fields[1].WFBlocks?
}

function HasForbiddenField(w: WireMsg): bool
  decreases |w.fields|
{
  if |w.fields| == 0 then false
  else if w.fields[0].WFAuthority? || w.fields[0].WFRecoveryRef? then true
  else HasForbiddenField(WireMsg(w.fields[1..]))
}

// INDEPENDENT SPECIFICATION of an emitted envelope for prepared message m:
// exactly the two allowed keys, role/content EQUAL to the prepared message, and
// no forbidden authority/recovery-metadata field anywhere.
predicate WireSpec(m: HMsg, w: WireMsg) {
  |w.fields| == 2 &&
  HasRoleField(w) && HasBlocksField(w) &&
  !HasForbiddenField(w) &&
  w.fields[0].r == m.role &&
  w.fields[1].bs == m.blocks
}

lemma EmitEnvelopeLen(ms: seq<HMsg>)
  ensures |EmitEnvelope(ms)| == |ms|
  decreases |ms|
{
  if |ms| > 0 {
    EmitEnvelopeLen(ms[1..]);
  }
}

lemma EmitEnvelopeAt(ms: seq<HMsg>, k: nat)
  requires 0 <= k < |ms|
  ensures |EmitEnvelope(ms)| == |ms| && EmitEnvelope(ms)[k] == EmitWireMsg(ms[k])
  decreases k
{
  EmitEnvelopeLen(ms);
  if k == 0 {
  } else {
    EmitEnvelopeAt(ms[1..], k - 1);
  }
}

lemma FV08_EmittedEnvelopeConforms(ms: seq<HMsg>)
  ensures |EmitEnvelope(ms)| == |ms|
  ensures forall k :: 0 <= k < |ms| ==> WireSpec(ms[k], EmitEnvelope(ms)[k])
{
  EmitEnvelopeLen(ms);
  forall k | 0 <= k < |ms|
    ensures WireSpec(ms[k], EmitEnvelope(ms)[k])
  {
    EmitEnvelopeAt(ms, k);
    var w := EmitWireMsg(ms[k]);
    assert w.fields == [WFRole(ms[k].role), WFBlocks(ms[k].blocks)];
    assert HasRoleField(w) && HasBlocksField(w);
    // Unfold HasForbiddenField over the two allowed fields.
    assert w.fields[0] == WFRole(ms[k].role);
    assert !(w.fields[0].WFAuthority? || w.fields[0].WFRecoveryRef?);
    assert w.fields[1..] == [WFBlocks(ms[k].blocks)];
    assert !(w.fields[1..][0].WFAuthority? || w.fields[1..][0].WFRecoveryRef?);
    assert w.fields[1..][1..] == [];
    assert !HasForbiddenField(WireMsg([]));
    assert !HasForbiddenField(WireMsg(w.fields[1..]));
    assert !HasForbiddenField(w);
    assert WireSpec(ms[k], w);
  }
}

lemma EmitEnvelopeIgnoresAttr(ms1: seq<HMsg>, ms2: seq<HMsg>)
  requires |ms1| == |ms2|
  requires forall k :: 0 <= k < |ms1| ==> ms1[k].role == ms2[k].role && ms1[k].blocks == ms2[k].blocks
  ensures EmitEnvelope(ms1) == EmitEnvelope(ms2)
  decreases |ms1|
{
  if |ms1| == 0 {
  } else {
    assert EmitWireMsg(ms1[0]) == EmitWireMsg(ms2[0]);
    EmitEnvelopeIgnoresAttr(ms1[1..], ms2[1..]);
  }
}

lemma FV08_EnvelopeNonInterference(ms1: seq<HMsg>, ms2: seq<HMsg>)
  requires |ms1| == |ms2|
  requires forall k :: 0 <= k < |ms1| ==> ms1[k].role == ms2[k].role && ms1[k].blocks == ms2[k].blocks
  ensures EmitEnvelope(ms1) == EmitEnvelope(ms2)
{
  EmitEnvelopeIgnoresAttr(ms1, ms2);
}

// M07 DISCRIMINATOR: a WELL-TYPED envelope that inserts a forbidden authority
// field MUST fail the independent WireSpec postcondition. This is a real
// semantic rejection, not an impossible constructor.
function LeakAuthorityMsg(m: HMsg): WireMsg {
  WireMsg([WFRole(m.role), WFBlocks(m.blocks), WFAuthority("execution_stagnation_recovery")])
}

lemma FV08_ForbiddenAuthorityRejected(m: HMsg)
  ensures HasForbiddenField(LeakAuthorityMsg(m))
  ensures !WireSpec(m, LeakAuthorityMsg(m))
{
  assert LeakAuthorityMsg(m).fields[2].WFAuthority?;
  assert HasForbiddenField(LeakAuthorityMsg(m));
  assert !WireSpec(m, LeakAuthorityMsg(m));
}

function LeakRefMsg(m: HMsg, r: string): WireMsg {
  WireMsg([WFRole(m.role), WFBlocks(m.blocks), WFRecoveryRef(r)])
}

lemma FV08_ForbiddenRefRejected(m: HMsg, r: string)
  ensures HasForbiddenField(LeakRefMsg(m, r))
  ensures !WireSpec(m, LeakRefMsg(m, r))
{
  assert LeakRefMsg(m, r).fields[2].WFRecoveryRef?;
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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C1 — FV-07 NONVACUITY WITNESSES
// ---------------------------------------------------------------------------
lemma ARetainedAllTrueTail(S: seq<Occurrence>, j: nat)
  requires j <= |S|
  requires |AllTrue(|S|)| == |S|
  requires forall k :: j <= k < |S| ==> AllTrue(|S|)[k]
  ensures ARetainedFrom(S, AllTrue(|S|), j) == ASourceIndependentFrom(S, j)
  decreases |S| - j
{
  if j >= |S| {
    assert ARetainedFrom(S, AllTrue(|S|), j) == [];
    assert ASourceIndependentFrom(S, j) == [];
  } else {
    ARetainedAllTrueTail(S, j + 1);
  }
}

// ARetainedAllTrue: all-true retention is exactly the independent source oracle.
lemma ARetainedAllTrue(S: seq<Occurrence>)
  requires |AllTrue(|S|)| == |S|
  requires forall k :: 0 <= k < |S| ==> AllTrue(|S|)[k]
  ensures ARetainedIndependent(S, AllTrue(|S|)) == ASourceIndependent(S)
{
  assert ARetainedIndependent(S, AllTrue(|S|)) == ARetainedFrom(S, AllTrue(|S|), 0);
  assert ASourceIndependent(S) == ASourceIndependentFrom(S, 0);
  ARetainedAllTrueTail(S, 0);
}

lemma FV07_Witness_IdentityRetention(S: seq<Occurrence>)
  requires RecoveryShape(S)
  requires |AllTrue(|S|)| == |S|
  requires forall k :: 0 <= k < |S| ==> AllTrue(|S|)[k]
  ensures AOfH(HostRetained(S, AllTrue(|S|))) == ASourceIndependent(S)
{
  FV07_RetentionComposition(S, AllTrue(|S|));
  ARetainedAllTrue(S);
}

// Retain only the second of two equal-text distinct-ref recoveries; the
// retained oracle reports ONLY ref "att-new".
lemma FV07_Witness_RetainOneOfTwo()
  ensures ARetainedIndependent(WRecEqualTextDistinctRef(), [false, true]) ==
    [Attributed(1, "att-new", [TextBlock("rec")])]
  ensures |ARetainedIndependent(WRecEqualTextDistinctRef(), [false, true])| == 1
{
  assert WRecEqualTextDistinctRef() ==
    [Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-old")),
     Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-new"))];
  assert ARetainedFrom(WRecEqualTextDistinctRef(), [false, true], 0) ==
    ARetainedFrom(WRecEqualTextDistinctRef(), [false, true], 1);
  assert ARetainedFrom(WRecEqualTextDistinctRef(), [false, true], 1) ==
    [Attributed(1, "att-new", [TextBlock("rec")])] +
    ARetainedFrom(WRecEqualTextDistinctRef(), [false, true], 2);
  assert ARetainedFrom(WRecEqualTextDistinctRef(), [false, true], 2) == [];
}

// Reconstructed unmarked notice (summary/carry-forward) NEVER acquires a marker.
function WSummaryNotice(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("summary of the previous conversation")], NoAttr)]
}

lemma FV07_Witness_ReconstructedNoticeHasNoMarker()
  ensures ASourceIndependent(WSummaryNotice()) == []
  ensures ARetainedIndependent(WSummaryNotice(), [true]) == []
{
  assert WSummaryNotice()[0].attr == NoAttr;
  assert !EligibleRecovery(WSummaryNotice()[0]);
  assert ARetainedFrom(WSummaryNotice(), [true], 0) ==
    ARetainedFrom(WSummaryNotice(), [true], 1);
  assert ARetainedFrom(WSummaryNotice(), [true], 1) == [];
}

// M04 discriminator shape: an ORDINARY (unattributed) user message whose text
// equals a later attributed recovery instruction. Attribution must come from the
// source OCCURRENCE/SPAN, never from equal text: only the eligible occurrence is
// attributed.
function WOrdinarySameText(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("rec")], NoAttr),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-1"))]
}

lemma RecoveryShapeWOrdinarySameText()
  ensures RecoveryShape(WOrdinarySameText())
{
  assert !EligibleAttr(WOrdinarySameText()[0].attr);
  assert !AllTR([TextBlock("rec")]);
}

lemma Witness_M04_OrdinaryEqualTextNotAttributed()
  ensures ASourceIndependent(WOrdinarySameText()) ==
    [Attributed(1, "att-1", [TextBlock("rec")])]
  ensures ARestoredCanonical(WOrdinarySameText()) == ASourceIndependent(WOrdinarySameText())
{
  RecoveryShapeWOrdinarySameText();
  FV04_AttributionCompletenessIndependent(WOrdinarySameText());
  assert ASourceIndependentFrom(WOrdinarySameText(), 0) ==
    ASourceIndependentFrom(WOrdinarySameText(), 1);
  assert ASourceIndependentFrom(WOrdinarySameText(), 1) ==
    [Attributed(1, "att-1", [TextBlock("rec")])] +
    ASourceIndependentFrom(WOrdinarySameText(), 2);
  assert ASourceIndependentFrom(WOrdinarySameText(), 2) == [];
}

// M05 discriminator shape: an exact STALE reference followed by a later CURRENT
// reference with different content. The stale ref must be preserved verbatim,
// never re-stamped to the latest/current ref.
function WStaleThenCurrent(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-stale")),
   Occurrence(User, [TextBlock("later")], Attr("execution_stagnation_recovery", "att-current"))]
}

lemma RecoveryShapeWStaleThenCurrent()
  ensures RecoveryShape(WStaleThenCurrent())
{
  assert !AllTR([TextBlock("rec")]);
  assert !AllTR([TextBlock("later")]);
}

lemma Witness_M05_StaleNotRestamped()
  ensures ASourceIndependent(WStaleThenCurrent()) ==
    [Attributed(0, "att-stale", [TextBlock("rec")]),
     Attributed(1, "att-current", [TextBlock("later")])]
  ensures ARestoredCanonical(WStaleThenCurrent()) == ASourceIndependent(WStaleThenCurrent())
{
  RecoveryShapeWStaleThenCurrent();
  FV04_AttributionCompletenessIndependent(WStaleThenCurrent());
  assert ASourceIndependentFrom(WStaleThenCurrent(), 0) ==
    [Attributed(0, "att-stale", [TextBlock("rec")])] +
    ASourceIndependentFrom(WStaleThenCurrent(), 1);
  assert ASourceIndependentFrom(WStaleThenCurrent(), 1) ==
    [Attributed(1, "att-current", [TextBlock("later")])] +
    ASourceIndependentFrom(WStaleThenCurrent(), 2);
  assert ASourceIndependentFrom(WStaleThenCurrent(), 2) == [];
}

// M06 discriminator shape: a result-only user message immediately followed by an
// attributed recovery instruction. The builder MUST NOT merge the recovery into
// the result-only message (that would erase the incoming marker).
function WToolThenRecovery(): seq<Occurrence> {
  [Occurrence(User, [ToolResult("id1", "r1")], NoAttr),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-1"))]
}

lemma RecoveryShapeWToolThenRecovery()
  ensures RecoveryShape(WToolThenRecovery())
{
  assert !EligibleAttr(WToolThenRecovery()[0].attr);
  assert !AllTR([TextBlock("rec")]);
}

lemma Witness_M06_BuilderDoesNotMergeRecovery()
  ensures AOfH(Host(WToolThenRecovery())) ==
    [Attributed(1, "att-1", [TextBlock("rec")])]
  ensures ASourceIndependent(WToolThenRecovery()) ==
    [Attributed(1, "att-1", [TextBlock("rec")])]
  ensures |Host(WToolThenRecovery())| == 2
{
  RecoveryShapeWToolThenRecovery();
  FV07_HostComposition(WToolThenRecovery());
  ASourceEqualsIndependent(WToolThenRecovery());
  assert AOfH(Host(WToolThenRecovery())) == ASource(WToolThenRecovery());
  assert ASource(WToolThenRecovery()) == ASourceIndependent(WToolThenRecovery());
  assert ASourceIndependentFrom(WToolThenRecovery(), 0) ==
    ASourceIndependentFrom(WToolThenRecovery(), 1);
  assert ASourceIndependentFrom(WToolThenRecovery(), 1) ==
    [Attributed(1, "att-1", [TextBlock("rec")])] +
    ASourceIndependentFrom(WToolThenRecovery(), 2);
  assert ASourceIndependentFrom(WToolThenRecovery(), 2) == [];
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C1 — F01/F02 NONVACUITY WITNESSES
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C1 — F01/F02 NONVACUITY WITNESSES
// ---------------------------------------------------------------------------
function WRecBeforeAfter(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-pre")),
   Occurrence(Tool, [ToolResult("id1", "r1")], NoAttr),
   Occurrence(Tool, [ToolResult("id2", "r2")], NoAttr),
   Occurrence(Tool, [ToolResult("id3", "r3")], NoAttr),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-post"))]
}

lemma Witness_F01_OperationalGroup3Positive()
  ensures RestoreOperational(WGroup3(), Canonical(WGroup3())).ok
  ensures RestoreOperational(WGroup3(), Canonical(WGroup3())).out == Canonical(WGroup3())
{
  OpWalkValidMap(WGroup3(), Canonical(WGroup3()));
  ValidMapCanonical(WGroup3());
  NoAmbiguousShape(WGroup3());
  assert |Canonical(WGroup3())| == 1;
}

// The historical head-plus-tail shape: three distinct tool results, recovery
// before AND after. The operational cursor must consume every ordered span.
lemma Witness_F01_OperationalRecoveryBeforeAfter()
  ensures RestoreOperational(WRecBeforeAfter(), Canonical(WRecBeforeAfter())).ok
  ensures ARestoredCanonical(WRecBeforeAfter()) == ASourceIndependent(WRecBeforeAfter())
  ensures |ASourceIndependent(WRecBeforeAfter())| == 2
{
  RecoveryShapeWRecBeforeAfter();
  F01_OperationalCompleteCanonical(WRecBeforeAfter());
  FV04_AttributionCompletenessIndependent(WRecBeforeAfter());
  assert |ASourceIndependent(WRecBeforeAfter())| == 2;
}

lemma RecoveryShapeWRecBeforeAfter()
  ensures RecoveryShape(WRecBeforeAfter())
{
  forall j | 0 <= j < |WRecBeforeAfter()|
    ensures EligibleAttr(WRecBeforeAfter()[j].attr) ==>
      (Fold(WRecBeforeAfter()[j].role) == User &&
       |WRecBeforeAfter()[j].blocks| > 0 &&
       !AllTR(WRecBeforeAfter()[j].blocks))
  {
    assert !AllTR([TextBlock("rec")]);
  }
}

// M02 discriminator: the historical HEAD-PLUS-TAIL comparison. A candidate whose
// single projected entry drops the MIDDLE member's blocks (head + tail only) is
// rejected by the real ordered cursor and the reference, while a head-plus-tail
// implementation would accept it.
function WGroup3HeadTailQ(): seq<PMessage> {
  [PMessage(User, [ToolResult("id1", "r1"), ToolResult("id3", "r3")])]
}

lemma Witness_M02_HeadPlusTailRejected()
  ensures |Groups(WGroup3())| == 1
  ensures Groups(WGroup3())[0] == Interval(0, 3)
  ensures !RestoreOperational(WGroup3(), WGroup3HeadTailQ()).ok
  ensures !Restore(WGroup3(), WGroup3HeadTailQ()).ok
  ensures RestoreOperational(WGroup3(), WGroup3HeadTailQ()).attr == NoAttrs(1)
{
  assert WGroup3() ==
    [Occurrence(Tool, [ToolResult("id1", "r1")], NoAttr),
     Occurrence(Tool, [ToolResult("id2", "r2")], NoAttr),
     Occurrence(Tool, [ToolResult("id3", "r3")], NoAttr)];
  assert !ValidMapB(WGroup3(), WGroup3HeadTailQ(), Groups(WGroup3()));
  assert !OpWalkFrom(WGroup3(), WGroup3HeadTailQ(), Groups(WGroup3()), 0);
}

// Exact-exhaustion discriminator (M03): a candidate whose single projected entry
// carries an EXTRA unconsumed block must be rejected by the operational checker
// (and the reference), even though every consumed prefix span matches.
function WOrdExtraBlockQ(): seq<PMessage> {
  [PMessage(User, [TextBlock("a"), TextBlock("EXTRA")])]
}

lemma Witness_F01_ExactExhaustionRejects()
  ensures !RestoreOperational(WOrd(), WOrdExtraBlockQ()).ok
  ensures !Restore(WOrd(), WOrdExtraBlockQ()).ok
  ensures RestoreOperational(WOrd(), WOrdExtraBlockQ()).attr == NoAttrs(1)
{
  OpWalkValidMap(WOrd(), WOrdExtraBlockQ());
  assert !ValidMapB(WOrd(), WOrdExtraBlockQ(), Groups(WOrd()));
  assert !OpWalkFrom(WOrd(), WOrdExtraBlockQ(), Groups(WOrd()), 0);
}

// Orphan target group (M03 second arm): a candidate with an entry no source
// group maps to must be rejected.
function WOrdOrphanQ(): seq<PMessage> {
  [PMessage(User, [TextBlock("a")]), PMessage(User, [TextBlock("orphan")])]
}

lemma Witness_F01_OrphanTargetRejected()
  ensures !RestoreOperational(WOrd(), WOrdOrphanQ()).ok
  ensures !Restore(WOrd(), WOrdOrphanQ()).ok
{
  OpWalkValidMap(WOrd(), WOrdOrphanQ());
  assert !ValidMapB(WOrd(), WOrdOrphanQ(), Groups(WOrd()));
}

// Same-text / different-ref multiplicity: the independent oracle reports BOTH
// recoveries with their own origins and exact refs (no collapse, no re-stamp).
function WRecEqualTextDistinctRef(): seq<Occurrence> {
  [Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-old")),
   Occurrence(User, [TextBlock("rec")], Attr("execution_stagnation_recovery", "att-new"))]
}

lemma RecoveryShapeWRecEqualTextDistinctRef()
  ensures RecoveryShape(WRecEqualTextDistinctRef())
{
  assert !AllTR([TextBlock("rec")]);
}

lemma Witness_F02_SameTextDistinctRef()
  ensures |ASourceIndependent(WRecEqualTextDistinctRef())| == 2
  ensures ASourceIndependent(WRecEqualTextDistinctRef())[0] ==
    Attributed(0, "att-old", [TextBlock("rec")])
  ensures ASourceIndependent(WRecEqualTextDistinctRef())[1] ==
    Attributed(1, "att-new", [TextBlock("rec")])
{
  assert ASourceIndependentFrom(WRecEqualTextDistinctRef(), 0) ==
    [Attributed(0, "att-old", [TextBlock("rec")])] +
    ASourceIndependentFrom(WRecEqualTextDistinctRef(), 1);
  assert ASourceIndependentFrom(WRecEqualTextDistinctRef(), 1) ==
    [Attributed(1, "att-new", [TextBlock("rec")])] +
    ASourceIndependentFrom(WRecEqualTextDistinctRef(), 2);
  assert ASourceIndependentFrom(WRecEqualTextDistinctRef(), 2) == [];
  assert ASourceIndependent(WRecEqualTextDistinctRef()) ==
    [Attributed(0, "att-old", [TextBlock("rec")]),
     Attributed(1, "att-new", [TextBlock("rec")])];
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
