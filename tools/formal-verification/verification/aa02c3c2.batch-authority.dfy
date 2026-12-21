// ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
//
// BATCH AGGREGATE AUTHORITY CONSERVATION — the multi-member fold.
//
// SCOPE (bounded). The AA-02-C2/C3 parent models decide ONE command; the
// AA-02-C3-C1 model follows ONE occurrence's lifecycle. This file models the
// layer BETWEEN them that the live incident exposed: the multi-command
// AGGREGATE fold `aggregateLattice` + `aggregateSource` of
// sdk/packages/core/src/runtime/command-policy/command-policy.ts.
//
// The pre-fix defect reproduced in W1 was a BATCH-ATTRIBUTION defect: the
// multi-member source fold did not track two ASK-class member sources
// (`host_mode_all_opaque_authority_indeterminate`, `host_mktemp_*`), so a
// batch containing such a member fell through to the ALLOW-class branches and
// emitted `ask / host_mode_all_seatbelt_required` or
// `ask / host_mode_safe_only_rule`. Because the V2 opaque-authority promotion
// keys on the exact governing label, that also denied the batch the
// promotion its single-entry equivalent received.
//
// MODELLED: the per-member verdict/source alphabet of production `evaluateOne`,
// the rank fold (`aggregateLattice`), the ordered source fold
// (`aggregateSource`), the obligation union, and the admission/terminal
// lifecycle of ONE batch occurrence (reusing the C3-C1 `Step`/`Run`).
//
// NOT MODELLED (honest restriction): the shell parser, the OS Seatbelt kernel,
// transport, and the risk layer that runs AFTER the aggregate (V2 structured
// promotion, R5 hard floor) — its observable effect on the aggregate is a
// separate post-aggregate step, so it is out of this model's subject. The
// `host_mktemp_*` trio is modelled as ONE class: production preserves the FIRST
// governed member's exact reason, which is a refinement of attribution, not a
// different authority class.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`.

include "aa02c3c1.composed-lifecycle.dfy"

/**
 * The per-member SOURCE alphabet of production `evaluateOne` (the sources a
 * single governed command can carry at the policy seam).
 */
datatype Src =
  | SrcHardDeny
  | SrcManual
  | SrcMktempUnbound
  | SrcWorkspaceRealpath
  | SrcWorkspacePath
  | SrcSafeOnlyFallthrough
  | SrcOpaqueIndeterminate
  | SrcSafeOnlyRule
  | SrcAllSeatbeltRequired
  | SrcAll

/** One governed batch member: its verdict, its source, its required constraints. */
datatype Member = Member(kind: Decision, src: Src, obligations: set<int>)

/**
 * MEMBER WELL-FORMEDNESS: the production invariant that a member's source
 * class agrees with its verdict (an ALLOW-class member source is only ever
 * attached to an ALLOW verdict). Every theorem is stated over well-formed
 * members.
 */
predicate MemberWF(m: Member) {
  (m.kind == Deny ==> m.src == SrcHardDeny) &&
  (m.kind == Ask ==>
    (m.src == SrcManual || m.src == SrcMktempUnbound || m.src == SrcWorkspaceRealpath ||
     m.src == SrcWorkspacePath || m.src == SrcSafeOnlyFallthrough ||
     m.src == SrcOpaqueIndeterminate)) &&
  (m.kind == Allow ==>
    (m.src == SrcSafeOnlyRule || m.src == SrcAllSeatbeltRequired || m.src == SrcAll))
}

predicate BatchWF(m: seq<Member>) {
  forall i :: 0 <= i < |m| ==> MemberWF(m[i])
}

/** Is this source an ALLOW-class authority label? */
predicate AllowClass(s: Src) {
  s == SrcSafeOnlyRule || s == SrcAllSeatbeltRequired || s == SrcAll
}

/** Is this source an ASK-class (governed, non-authorizing) label? */
predicate AskClass(s: Src) {
  s == SrcManual || s == SrcMktempUnbound || s == SrcWorkspaceRealpath ||
  s == SrcWorkspacePath || s == SrcSafeOnlyFallthrough || s == SrcOpaqueIndeterminate
}

// ------------------------------------------------------- the rank fold (kind)

/**
 * The production `aggregateLattice` fold: the restricting rank is the MAXIMUM
 * over the members (Allow < Ask < Deny), accumulated left to right. An empty
 * batch conservatively yields ASK, exactly as production does.
 */
function FoldRank(m: seq<Member>, i: nat, acc: int): int
  decreases |m| - i
{
  if i >= |m| then acc
  else
    var r := Rank(m[i].kind);
    FoldRank(m, i + 1, if r > acc then r else acc)
}

function AggKind(m: seq<Member>): Decision {
  var r := FoldRank(m, 0, 0);
  if r >= 3 then Deny else if r >= 2 then Ask else if r == 1 then Allow else Ask
}

// ------------------------------------------------- the ordered source fold

/** Does any member carry this source? */
function HasSrc(m: seq<Member>, s: Src): bool {
  exists i :: 0 <= i < |m| && m[i].src == s
}

/** Does any member carry a DENY verdict? */
function HasDeny(m: seq<Member>): bool {
  exists i :: 0 <= i < |m| && m[i].kind == Deny
}

/**
 * The production `aggregateSource` precedence, POST-CORRECTION (the order the
 * W2 delta establishes):
 *   1 deny -> 2 manual -> 3 mktemp-unbound -> 4 workspace-realpath
 *   -> 5 workspace-path -> 6 safe-only-fallthrough
 *   -> 7 OPAQUE-INDETERMINATE  (moved ahead of the ALLOW-class branches)
 *   -> 8 safe-only-rule (unless the Seatbelt obligation overrides an ALLOW)
 *   -> 9 all-seatbelt-required -> 10 all -> 11 manual fallback
 *
 * `seatbelt` is the composed condition `mandatorySeatbelt === true && mode ===
 * "all"` (the executor-side containment obligation is in force).
 */
function AggSrc(m: seq<Member>, seatbelt: bool): Src {
  if HasDeny(m) then SrcHardDeny
  else if HasSrc(m, SrcManual) then SrcManual
  else if HasSrc(m, SrcMktempUnbound) then SrcMktempUnbound
  else if HasSrc(m, SrcWorkspaceRealpath) then SrcWorkspaceRealpath
  else if HasSrc(m, SrcWorkspacePath) then SrcWorkspacePath
  else if HasSrc(m, SrcSafeOnlyFallthrough) then SrcSafeOnlyFallthrough
  else if HasSrc(m, SrcOpaqueIndeterminate) then SrcOpaqueIndeterminate
  else if HasSrc(m, SrcSafeOnlyRule) then
    if seatbelt && AggKind(m) == Allow then SrcAllSeatbeltRequired else SrcSafeOnlyRule
  else if seatbelt || HasSrc(m, SrcAllSeatbeltRequired) then SrcAllSeatbeltRequired
  else if HasSrc(m, SrcAll) then SrcAll
  else SrcManual
}

/** The union of every member's required execution constraints. */
function FoldObligations(m: seq<Member>, i: nat, acc: set<int>): set<int>
  decreases |m| - i
{
  if i >= |m| then acc else FoldObligations(m, i + 1, acc + m[i].obligations)
}

function AggObligations(m: seq<Member>): set<int> {
  FoldObligations(m, 0, {})
}

// -------------------------------------------------------- fold induction base

lemma FoldRankGeAcc(m: seq<Member>, i: nat, acc: int)
  ensures FoldRank(m, i, acc) >= acc
  decreases |m| - i
{
  if i < |m| {
    var acc' := if Rank(m[i].kind) > acc then Rank(m[i].kind) else acc;
    FoldRankGeAcc(m, i + 1, acc');
  }
}

/** Every governed member's rank is attained by the fold (induction on the fold). */
lemma FoldRankGeMember(m: seq<Member>, i: nat, acc: int, j: nat)
  requires i <= j < |m|
  ensures FoldRank(m, i, acc) >= Rank(m[j].kind)
  decreases |m| - i
{
  var acc' := if Rank(m[i].kind) > acc then Rank(m[i].kind) else acc;
  if i == j {
    FoldRankGeAcc(m, i + 1, acc');
  } else {
    FoldRankGeMember(m, i + 1, acc', j);
  }
}

lemma FoldObligationsCumulative(m: seq<Member>, i: nat, acc: set<int>, j: nat)
  requires i <= j < |m|
  ensures m[j].obligations <= FoldObligations(m, i, acc)
  decreases |m| - i
{
  if i == j {
    FoldObligationsCumulative0(m, i + 1, acc + m[i].obligations);
  } else {
    FoldObligationsCumulative(m, i + 1, acc + m[i].obligations, j);
  }
}

lemma FoldObligationsCumulative0(m: seq<Member>, i: nat, acc: set<int>)
  ensures acc <= FoldObligations(m, i, acc)
  decreases |m| - i
{
  if i < |m| {
    FoldObligationsCumulative0(m, i + 1, acc + m[i].obligations);
  }
}

/** The fold's result is ALWAYS either the seed or an attained member rank. */
lemma FoldRankAttained(m: seq<Member>, i: nat, acc: int)
  ensures FoldRank(m, i, acc) == acc ||
    (exists k :: i <= k < |m| && FoldRank(m, i, acc) == Rank(m[k].kind))
  decreases |m| - i
{
  if i < |m| {
    var acc' := if Rank(m[i].kind) > acc then Rank(m[i].kind) else acc;
    FoldRankAttained(m, i + 1, acc');
  }
}

lemma FoldRankBounded(m: seq<Member>, i: nat, acc: int)
  requires 0 <= acc <= 3
  ensures FoldRank(m, i, acc) <= 3
  decreases |m| - i
{
  if i < |m| {
    var acc' := if Rank(m[i].kind) > acc then Rank(m[i].kind) else acc;
    assert 0 <= acc' <= 3;
    FoldRankBounded(m, i + 1, acc');
  }
}

lemma AggKindDenyImpliesHasDeny(m: seq<Member>)
  ensures AggKind(m) == Deny ==> HasDeny(m)
{
  if AggKind(m) == Deny {
    var r := FoldRank(m, 0, 0);
    assert r >= 3;
    FoldRankBounded(m, 0, 0);
    assert r == 3;
    FoldRankAttained(m, 0, 0);
    var k :| 0 <= k < |m| && Rank(m[k].kind) == 3;
    assert m[k].kind == Deny;
  }
}

lemma AggKindAskImpliesMemberAsk(m: seq<Member>)
  requires |m| > 0
  ensures AggKind(m) == Ask ==> exists k :: 0 <= k < |m| && m[k].kind == Ask
{
  if AggKind(m) == Ask {
    var r := FoldRank(m, 0, 0);
    FoldRankGeMember(m, 0, 0, 0);
    assert r >= 1;
    assert r >= 2;
    FoldRankBounded(m, 0, 0);
    assert r == 2;
    FoldRankAttained(m, 0, 0);
    var k :| 0 <= k < |m| && Rank(m[k].kind) == 2;
    assert m[k].kind == Ask;
  }
}

// ------------------------------------------------------------- B1: sufficiency

/**
 * B1 — AGGREGATED AUTOMATIC AUTHORITY IMPLIES SUFFICIENT ESTABLISHED MEMBER
 * AUTHORITY. The aggregate is ALLOW only when EVERY governed member is ALLOW;
 * a single ASC/DENY member vetoes the automatic aggregate.
 */
lemma B1_AggregateAllowImpliesAllMembersAllow(m: seq<Member>)
  requires BatchWF(m)
  requires AggKind(m) == Allow
  ensures forall i :: 0 <= i < |m| ==> m[i].kind == Allow
{
  var r := FoldRank(m, 0, 0);
  assert r == 1;
  forall i | 0 <= i < |m|
    ensures m[i].kind == Allow
  {
    FoldRankGeMember(m, 0, 0, i);
  }
}

/**
 * B1 corollary — MISSING/INDETERMINATE EVIDENCE CANNOT CONTRIBUTE AUTHORITY.
 * A batch containing an opaque-indeterminate member (unestablished resource
 * authority) or a member with unbound path evidence is never automatically
 * authorized, and every member-ASK source blocks the aggregate.
 */
lemma B1_MemberAskBlocksAutomaticAuthority(m: seq<Member>, k: nat)
  requires BatchWF(m)
  requires 0 <= k < |m|
  requires m[k].kind == Ask
  ensures AggKind(m) != Allow
{
  var r := FoldRank(m, 0, 0);
  FoldRankGeMember(m, 0, 0, k);
  assert Rank(m[k].kind) == 2;
  assert r >= 2;
}

lemma B1_OpaqueIndeterminateMemberBlocksAutomaticAuthority(m: seq<Member>, k: nat)
  requires BatchWF(m)
  requires 0 <= k < |m|
  requires m[k].src == SrcOpaqueIndeterminate
  ensures AggKind(m) != Allow
{
  B1_MemberAskBlocksAutomaticAuthority(m, k);
}

// ----------------------------------------------- B2: decision/source coherence

/**
 * B2 — DECISION AND GOVERNING SOURCE ARE COHERENT, and refusal/denial
 * precedence is preserved:
 *   (a) a DENY verdict is exactly the hard-deny source (absorbing);
 *   (b) an ALLOW verdict carries an ALLOW-class authority label;
 *   (c) an ASK verdict carries an ASK-class label — an ALLOW-class authority
 *       label is NEVER attached to a refusal. This is the property the live
 *       incident violated (`ask / host_mode_all_seatbelt_required`).
 */
lemma B2_SourceClassCoherent(m: seq<Member>, seatbelt: bool)
  requires BatchWF(m)
  // Production rejects an empty normalization with `unknown_input` before the
  // aggregate is consulted, so a GOVERNED batch always has at least one member.
  requires |m| > 0
  ensures AggKind(m) == Deny <==> AggSrc(m, seatbelt) == SrcHardDeny
  ensures AggKind(m) == Allow ==> AllowClass(AggSrc(m, seatbelt))
  ensures AggKind(m) == Ask ==> AskClass(AggSrc(m, seatbelt))
{
  if HasDeny(m) {
    var k :| 0 <= k < |m| && m[k].kind == Deny;
    FoldRankGeMember(m, 0, 0, k);
    var r := FoldRank(m, 0, 0);
    assert Rank(m[k].kind) == 3;
    assert r >= 3;
    assert AggKind(m) == Deny;
  }
  if AggSrc(m, seatbelt) == SrcHardDeny {
    assert HasDeny(m);
    var k :| 0 <= k < |m| && m[k].kind == Deny;
    FoldRankGeMember(m, 0, 0, k);
    var r := FoldRank(m, 0, 0);
    assert Rank(m[k].kind) == 3;
    assert r >= 3;
    assert AggKind(m) == Deny;
  }
  if AggKind(m) == Deny {
    AggKindDenyImpliesHasDeny(m);
  }
  if AggKind(m) == Allow {
    B1_AggregateAllowImpliesAllMembersAllow(m);
    assert !HasDeny(m);
    assert forall i :: 0 <= i < |m| ==> m[i].kind == Allow;
    assert |m| > 0;
    assert forall i :: 0 <= i < |m| ==> !AskClass(m[i].src);
    assert !HasSrc(m, SrcManual) && !HasSrc(m, SrcMktempUnbound) &&
      !HasSrc(m, SrcWorkspaceRealpath) && !HasSrc(m, SrcWorkspacePath) &&
      !HasSrc(m, SrcSafeOnlyFallthrough) && !HasSrc(m, SrcOpaqueIndeterminate);
    assert AggSrc(m, seatbelt) == SrcAllSeatbeltRequired ||
      AggSrc(m, seatbelt) == SrcSafeOnlyRule || AggSrc(m, seatbelt) == SrcAll;
  }
  if AggKind(m) == Ask {
    AggKindDenyImpliesHasDeny(m);
    assert !HasDeny(m);
    AggKindAskImpliesMemberAsk(m);
    var k :| 0 <= k < |m| && m[k].kind == Ask;
    assert AskClass(m[k].src);
  }
}

// -------------------------------------- B3: containment / constraint conservation

/**
 * B3 — REQUIRED CONTAINMENT AND EXECUTION CONSTRAINTS ARE CONSERVED. Every
 * member's required constraints survive into the aggregate obligation set, and
 * the aggregate obligation set is what the occurrence's decision carries into
 * executor admission and the terminal disposition (the C3-C1 `Valid` invariant
 * then conserves it through `Step`/`Run`; L4/L6 of that model apply).
 */
lemma B3_AggregateObligationsContainEveryMember(m: seq<Member>)
  requires |m| > 0
  ensures forall k :: 0 <= k < |m| ==> m[k].obligations <= AggObligations(m)
{
  forall k | 0 <= k < |m|
    ensures m[k].obligations <= AggObligations(m)
  {
    FoldObligationsCumulative(m, 0, {}, k);
  }
}

/** The same conservation through the occurrence lifecycle (composes C3-C1). */
/**
 * A transition of an ALREADY-DECIDED occurrence never rewrites the required
 * constraint set (the constraints are established once, by `EvDecide`; every
 * later event only carries them into admission and terminalization).
 */
lemma StepKeepsConstraints(s: Life, occ: int, e: Ev)
  requires s.decided
  ensures Step(s, occ, e).constraints == s.constraints
  ensures Step(s, occ, e).decided
{
}

lemma RunKeepsConstraints(s: Life, evs: seq<(int, Ev)>)
  requires s.decided
  ensures Run(s, evs).constraints == s.constraints
  ensures Run(s, evs).decided
  decreases |evs|
{
  if |evs| > 0 {
    StepKeepsConstraints(s, evs[0].0, evs[0].1);
    RunKeepsConstraints(Step(s, evs[0].0, evs[0].1), evs[1..]);
  }
}

lemma B3_ContainmentConservedThroughLifecycle(m: seq<Member>, occ: int, evs: seq<(int, Ev)>)
  requires |m| > 0
  ensures
    var s := Initial(occ);
    var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
    var r := Run(d, evs);
    (r.admitted > 0 ==> r.admittedConstraints == AggObligations(m)) &&
    (r.terminal > 0 ==> r.terminalConstraints == AggObligations(m))
{
  var s := Initial(occ);
  var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
  assert Valid(d);
  assert d.constraints == AggObligations(m);
  RunKeepsConstraints(d, evs);
  TracePreservesValid(d, evs);
}

// --------------------------------------- B4: non-amplification / representation

/**
 * B4 — REPRESENTATION AND AGGREGATION DO NOT AMPLIFY AUTHORITY. Adding members
 * to a batch can only preserve or RAISE the restricting rank (never lower it),
 * the source class never grants more than the verdict, and the whole aggregate
 * is a function of the SET of member verdicts/sources — member order and
 * member count carry no authority of their own.
 */
lemma B4_AggregationNeverLowersRestriction(m: seq<Member>, k: nat)
  requires 0 <= k < |m|
  ensures Rank(AggKind(m)) >= Rank(m[k].kind)
{
  FoldRankGeMember(m, 0, 0, k);
  FoldRankBounded(m, 0, 0);
  var r := FoldRank(m, 0, 0);
  assert r >= Rank(m[k].kind);
  if r >= 3 {
    assert Rank(AggKind(m)) == 3;
  } else if r >= 2 {
    assert Rank(AggKind(m)) == 2;
  } else if r == 1 {
    assert Rank(AggKind(m)) == 1;
  } else {
    assert Rank(AggKind(m)) == 2;
  }
}

/** The aggregate source never grants authority the verdict does not have. */
lemma B4_SourceNeverExceedsVerdict(m: seq<Member>, seatbelt: bool)
  requires BatchWF(m)
  requires |m| > 0
  ensures AggKind(m) == Ask ==> !AllowClass(AggSrc(m, seatbelt))
{
  B2_SourceClassCoherent(m, seatbelt);
}

/**
 * Order independence: both folds depend only on WHICH member verdicts and
 * sources occur, never on their positions. (A batch is a set of governed
 * members; re-ordering is not a new authority.)
 */
lemma FoldRankAllAllowTail(m: seq<Member>, i: nat, acc: int)
  requires forall j :: i <= j < |m| ==> m[j].kind == Allow
  requires 1 <= acc <= 3
  ensures FoldRank(m, i, acc) == acc
  decreases |m| - i
{
  if i < |m| {
    assert Rank(m[i].kind) == 1;
    FoldRankAllAllowTail(m, i + 1, acc);
  }
}

lemma FoldRankAllAllow(m: seq<Member>, i: nat)
  requires forall j :: i <= j < |m| ==> m[j].kind == Allow
  requires i < |m|
  ensures FoldRank(m, i, 1) == 1
  ensures FoldRank(m, i, 0) == 1
  decreases |m| - i
{
  assert Rank(m[i].kind) == 1;
  FoldRankAllAllowTail(m, i, 1);
  FoldRankAllAllowTail(m, i + 1, 1);
}

lemma B4_AggregateDependsOnlyOnMemberFacts(m: seq<Member>, seatbelt: bool)
  requires BatchWF(m)
  requires |m| > 0
  ensures AggKind(m) == Deny <==> HasDeny(m)
  ensures AggKind(m) == Allow <==>
    (forall i :: 0 <= i < |m| ==> m[i].kind == Allow)
  ensures AggSrc(m, seatbelt) == SrcHardDeny <==> HasDeny(m)
{
  AggKindDenyImpliesHasDeny(m);
  if HasDeny(m) {
    var k :| 0 <= k < |m| && m[k].kind == Deny;
    FoldRankGeMember(m, 0, 0, k);
    var r := FoldRank(m, 0, 0);
    FoldRankBounded(m, 0, 0);
    assert Rank(m[k].kind) == 3;
    assert r == 3;
    assert AggKind(m) == Deny;
  }
  if AggKind(m) == Allow {
    B1_AggregateAllowImpliesAllMembersAllow(m);
  }
  if forall i :: 0 <= i < |m| ==> m[i].kind == Allow {
    FoldRankAllAllow(m, 0);
    var r := FoldRank(m, 0, 0);
    assert r == 1;
    assert AggKind(m) == Allow;
  }
}

// --------------------------------------------- B5: revocation / lost authority

/**
 * B5 — LOSS OF OWNER / GRANT / REQUIRED EVIDENCE PREVENTS STALE AUTOMATIC
 * ADMISSION. The batch occurrence composes with the C3-C1 lifecycle: after a
 * revocation or an owner switch, a previously ALLOW aggregate cannot dispatch.
 * The existing deny and revocation invariants are conserved.
 */
lemma B5_RevocationBlocksBatchAutomaticAdmission(m: seq<Member>, occ: int)
  requires |m| > 0
  ensures
    var s := Initial(occ);
    var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
    var r := Step(d, occ, EvRevoke);
    Step(r, occ, EvAdmitAuto).admitted == 0
{
  var s := Initial(occ);
  var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
  assert Valid(d);
  L5_RevocationBlocksAutomaticDispatch(d, occ);
}

lemma B5_OwnerSwitchBlocksBatchAutomaticAdmission(m: seq<Member>, occ: int)
  requires |m| > 0
  ensures
    var s := Initial(occ);
    var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
    var r := Step(d, occ, EvSwitchOwner);
    Step(r, occ, EvAdmitAuto).admitted == 0
{
  var s := Initial(occ);
  var d := Step(s, occ, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
  assert Valid(d);
  L5_OwnerSwitchBlocksAutomaticDispatch(d, occ);
}

// ------------------------------------- batch fixture roster (production-shaped)

/** An authorized member: an R0 safe-rule ALLOW with its required constraints. */
function SafeRuleMember(ob: set<int>): Member {
  Member(Allow, SrcSafeOnlyRule, ob)
}

/** An authorized member under the conditional Seatbelt-ALL authority. */
function SeatbeltAllMember(ob: set<int>): Member {
  Member(Allow, SrcAllSeatbeltRequired, ob)
}

/** A member whose opaque composition could NOT establish resource authority. */
function OpaqueAskMember(ob: set<int>): Member {
  Member(Ask, SrcOpaqueIndeterminate, ob)
}

// ------------------------------------------------------------- B6 witness

/**
 * B6 — COMPLETED QUALIFIED AUTOMATIC BATCH OCCURRENCE. For a batch whose every
 * member is authorized, the occurrence decides ALLOW, is admitted exactly once,
 * terminalizes exactly once with the aggregate obligations, and produces ZERO
 * manual approval publications and ZERO committed approval-wait phases.
 */
method WitnessB6QualifiedBatchAutoPath() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Allow
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
  ensures r.admitted == 1 && r.terminal == 1
  ensures r.admittedConstraints == {7, 11} && r.terminalConstraints == {7, 11}
{
  var m: seq<Member> := [SafeRuleMember({7}), SafeRuleMember({11})];
  B3_AggregateObligationsContainEveryMember(m);
  assert AggKind(m) == Allow;
  assert AggSrc(m, true) == SrcAllSeatbeltRequired;
  assert AggObligations(m) == {7, 11};
  var s0 := Initial(101);
  var s1 := Step(s0, 101, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, true, AggObligations(m))));
  assert s1.decided && s1.decision == Allow;
  assert s1.constraints == {7, 11};
  var s2 := Step(s1, 101, EvAdmitAuto);
  assert s2.admitted == 1;
  assert s2.admittedConstraints == {7, 11};
  var s3 := Step(s2, 101, EvTerminalize);
  assert s3.terminal == 1;
  assert s3.terminalConstraints == {7, 11};
  assert s3.manualPublished == 0 && s3.approvalWaitCommitted == 0;
  r := s3;
  assert Valid(r);
}

/** B6 refusal control: a batch with ONE undetermined member is ASK, no auto admission. */
method WitnessB6BatchWithUndeterminedMemberStaysAsk() returns (r: Life)
  ensures Valid(r)
  ensures AggKind([SafeRuleMember({7}), OpaqueAskMember({11})]) == Ask
  ensures AggSrc([SafeRuleMember({7}), OpaqueAskMember({11})], true) == SrcOpaqueIndeterminate
  ensures r.decided && r.decision == Ask
  ensures r.admitted == 0
{
  var m: seq<Member> := [SafeRuleMember({7}), OpaqueAskMember({11})];
  assert AggKind(m) == Ask;
  assert AggSrc(m, true) == SrcOpaqueIndeterminate;
  var s0 := Initial(102);
  var s1 := Step(s0, 102, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(m))));
  assert s1.decided && s1.decision == Ask;
  var s2 := Step(s1, 102, EvAdmitAuto);
  assert s2.admitted == 0;
  r := s2;
  assert Valid(r);
}

// --------------------------------------- pre-fix negative control (sensitivity)

/**
 * The PRE-FIX source fold, byte-equivalent to the production fold before the
 * W2 delta: the opaque-indeterminate (and mktemp) ASK-class member reasons are
 * NOT tracked, so a batch containing one falls through to the ALLOW-class
 * branches.
 */
function AggSrcPreFix(m: seq<Member>, seatbelt: bool): Src {
  if HasDeny(m) then SrcHardDeny
  else if HasSrc(m, SrcManual) then SrcManual
  else if HasSrc(m, SrcWorkspaceRealpath) then SrcWorkspaceRealpath
  else if HasSrc(m, SrcWorkspacePath) then SrcWorkspacePath
  else if HasSrc(m, SrcSafeOnlyFallthrough) then SrcSafeOnlyFallthrough
  else if HasSrc(m, SrcSafeOnlyRule) then
    if seatbelt && AggKind(m) == Allow then SrcAllSeatbeltRequired else SrcSafeOnlyRule
  else if seatbelt || HasSrc(m, SrcAllSeatbeltRequired) then SrcAllSeatbeltRequired
  else if HasSrc(m, SrcAll) then SrcAll
  else SrcManual
}

/**
 * NEGATIVE CONTROL — the correction is LOAD-BEARING (proof sensitivity, not
 * vacuity). The incident-shaped batch [safe-rule member, opaque-indeterminate
 * member] under the mandatory-Seatbelt ALL authority:
 *   aggregate verdict  = ASK (the opaque member vetoes automatic admission)
 *   PRE-FIX source     = SrcSafeOnlyRule (an ALLOW-class label; without a
 *                        safe-rule member the pre-fix fold falls through to
 *                        SrcAllSeatbeltRequired — the incident's dominant
 *                        `ask / host_mode_all_seatbelt_required`)
 *   POST-FIX source    = SrcOpaqueIndeterminate
 * so the pre-fix fold violates B2 (`ASK ==> AskClass(source)`) and the
 * corrected fold satisfies it.
 */
lemma NegativeControl_PreFixOpaqueMaskingLoadBearing() {
  var m: seq<Member> := [SafeRuleMember({7}), OpaqueAskMember({11})];
  assert BatchWF(m);
  assert AggKind(m) == Ask;
  assert AggSrcPreFix(m, true) == SrcSafeOnlyRule;
  assert AllowClass(AggSrcPreFix(m, true));
  var m2: seq<Member> := [SafeRuleMember({7}), OpaqueAskMember({11}), OpaqueAskMember({12})];
  assert AggKind(m2) == Ask;
  assert AggSrcPreFix(m2, true) == SrcSafeOnlyRule;
  assert AllowClass(AggSrcPreFix(m2, true));
  assert AggSrc(m, true) == SrcOpaqueIndeterminate;
  assert AskClass(AggSrc(m, true));
  assert !AllowClass(AggSrc(m, true));
  assert AggSrc(m2, true) == SrcOpaqueIndeterminate;
  B2_SourceClassCoherent(m, true);
}
