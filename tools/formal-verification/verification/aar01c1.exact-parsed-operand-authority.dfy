// ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
// REFORMULATION-FRICTION-REDUCTION-01
//
// THIN VERSIONED SUCCESSOR MODEL (frozen predecessor models are unchanged).
//
// It refines ONLY the host evidence producer / consumer handoff for the
// affected contract: the producer may supply supplemental EXACT LITERAL
// operand evidence derived from a COMPLETE, TRUSTED, SOURCE-BOUND structured
// parse of the same unchanged effective cwd; the authority consumer
// (verbatim identity binding + canonical containment + promotion gates) is
// UNCHANGED. The model expresses the authority consumer as-is and the refined
// evidence producer separately, so no theorem assumes the repaired conclusion.

datatype Mode = ModeAll | ModeSafeOnly | ModeManual
datatype ParseState = Complete | Incomplete | WrongSource | LegacyProtocol
datatype Decision = Allow | Ask | Deny

datatype EvidenceEntry = EvidenceEntry(operand: string, resolved: bool, contained: bool)

datatype Leaf = Leaf(
  source: string,
  operands: seq<string>,
  allStatic: bool,
  hasCwdTransition: bool,
  hardFloor: bool
)

datatype Snapshot = Snapshot(
  roots: seq<string>,
  cwd: string,
  generation: int,
  grantLive: bool,
  mode: Mode,
  subjectMatches: bool
)

// ---------------------------------------------------------------------------
// Refined evidence producer contract (the ONLY thing C1 changes)
// ---------------------------------------------------------------------------

function IsLiteralInventoryComplete(ps: ParseState, leaves: seq<Leaf>): bool {
  ps == Complete &&
  (forall i :: 0 <= i < |leaves| ==>
     leaves[i].allStatic && !leaves[i].hasCwdTransition)
}

predicate ValidSupplement(ps: ParseState, leaves: seq<Leaf>, e: EvidenceEntry) {
  IsLiteralInventoryComplete(ps, leaves) &&
  (exists i, j :: 0 <= i < |leaves| && 0 <= j < |leaves[i].operands| &&
     leaves[i].operands[j] == e.operand) &&
  e.resolved && e.contained
}

function ProducedSupplementObeys(ps: ParseState, leaves: seq<Leaf>, extra: seq<EvidenceEntry>): bool {
  IsLiteralInventoryComplete(ps, leaves) &&
  (forall k :: 0 <= k < |extra| ==> ValidSupplement(ps, leaves, extra[k]))
}

// ---------------------------------------------------------------------------
// UNCHANGED authority consumer: verbatim identity binding + containment
// ---------------------------------------------------------------------------

function Bound(op: string, ev: seq<EvidenceEntry>): bool {
  exists k :: 0 <= k < |ev| && ev[k].operand == op && ev[k].resolved && ev[k].contained
}

function PathBearingBound(leaves: seq<Leaf>, ev: seq<EvidenceEntry>): bool {
  forall i :: 0 <= i < |leaves| ==> forall j :: 0 <= j < |leaves[i].operands| ==>
    Bound(leaves[i].operands[j], ev)
}

function Promote(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, snap: Snapshot): Decision {
  if snap.mode != ModeAll || !snap.grantLive || !snap.subjectMatches || snap.generation < 0 then Ask
  else if ps != Complete then Ask
  else if (exists i :: 0 <= i < |leaves| && leaves[i].hardFloor) then Ask
  else if !PathBearingBound(leaves, ev) then Ask
  else Allow
}

function PromoteBaseline(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, snap: Snapshot): Decision {
  Promote(ps, leaves, ev, snap)
}

function PromoteRepaired(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>,
                         extra: seq<EvidenceEntry>, snap: Snapshot): Decision {
  Promote(ps, leaves, ev + extra, snap)
}

// ---------------------------------------------------------------------------
// T1 — exactness / completeness
// ---------------------------------------------------------------------------

lemma T1_SupplementRequiresCompleteTrustedInventory(ps: ParseState, leaves: seq<Leaf>, extra: seq<EvidenceEntry>)
  requires ProducedSupplementObeys(ps, leaves, extra)
  ensures IsLiteralInventoryComplete(ps, leaves)
{
}

lemma T1_SupplementOperandIsExactParsedLiteral(ps: ParseState, leaves: seq<Leaf>, extra: seq<EvidenceEntry>, k: int)
  requires ProducedSupplementObeys(ps, leaves, extra)
  requires 0 <= k < |extra|
  ensures (exists i, j :: 0 <= i < |leaves| && 0 <= j < |leaves[i].operands| && leaves[i].operands[j] == extra[k].operand)
{
  assert ValidSupplement(ps, leaves, extra[k]);
  var i, j :| 0 <= i < |leaves| && 0 <= j < |leaves[i].operands| &&
     leaves[i].operands[j] == extra[k].operand;
}

lemma T1_SeparatorIsNotLiteralIdentity()
  ensures !Bound("apps/cli", [EvidenceEntry("apps/cli;", true, true)])
  ensures Bound("apps/cli", [EvidenceEntry("apps/cli;", true, true), EvidenceEntry("apps/cli", true, true)])
{
  var ev := [EvidenceEntry("apps/cli;", true, true), EvidenceEntry("apps/cli", true, true)];
  assert ev[1].operand == "apps/cli" && ev[1].resolved && ev[1].contained;
  assert Bound("apps/cli", ev);
  assert ev[0].operand != "apps/cli";
  assert !Bound("apps/cli", [ev[0]]);
}

lemma T1_LiteralSemicolonConserved()
  ensures !Bound("apps/cli", [EvidenceEntry("apps/cli;", true, true)])
  ensures !Bound("apps/cli;", [EvidenceEntry("apps/cli", true, true)])
{
}

// ---------------------------------------------------------------------------
// T2 — resource conservation
// ---------------------------------------------------------------------------

lemma T2_NoAuthorityFromIdentityAlone(op: string, ev: seq<EvidenceEntry>)
  requires forall k :: 0 <= k < |ev| ==> !(ev[k].operand == op && ev[k].resolved && ev[k].contained)
  ensures !Bound(op, ev)
{
}

lemma T2_SupplementCannotAssertAuthorityWithoutResolverSuccess(ps: ParseState, leaves: seq<Leaf>, e: EvidenceEntry)
  requires ValidSupplement(ps, leaves, e)
  ensures e.resolved && e.contained
{
}

lemma T2_PartialInventoryRefuses(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, snap: Snapshot)
  requires IsLiteralInventoryComplete(ps, leaves)
  requires !PathBearingBound(leaves, ev)
  ensures Promote(ps, leaves, ev, snap) != Allow
{
}

// Concrete partial-member control: one member bound, one member unavailable.
// The unchanged consumer must not accept a partial member inventory.
lemma T2_PartialMemberInventoryRefuses()
  ensures PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/missing"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false)],
      [EvidenceEntry("apps/cli", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow
{
  var leaves: seq<Leaf> :=
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/missing"], true, false, false)];
  var ev: seq<EvidenceEntry> := [EvidenceEntry("apps/cli", true, true)];
  assert leaves[1].operands == ["apps/missing"];
  assert ev[0].operand != "apps/missing";
  assert !Bound("apps/missing", ev);
  if PathBearingBound(leaves, ev) {
    assert Bound(leaves[1].operands[0], ev);
  }
  assert !PathBearingBound(leaves, ev);
}

// ---------------------------------------------------------------------------
// T3 — snapshot / subject conservation
// ---------------------------------------------------------------------------

lemma T3_WrongSourceOrStaleCannotProduceSupplement(ps: ParseState, leaves: seq<Leaf>, e: EvidenceEntry)
  requires ps != Complete
  ensures !ValidSupplement(ps, leaves, e)
{
}

lemma T3_RevokedGrantCannotPromote(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, snap: Snapshot)
  requires !snap.grantLive
  ensures Promote(ps, leaves, ev, snap) == Ask
{
}

lemma T3_ForeignSubjectCannotPromote(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, snap: Snapshot)
  requires !snap.subjectMatches
  ensures Promote(ps, leaves, ev, snap) == Ask
{
}

// ---------------------------------------------------------------------------
// T4 — baseline-relative conservation
// ---------------------------------------------------------------------------

lemma T4_HardFloorNeverPromoted(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>,
                                extra: seq<EvidenceEntry>, snap: Snapshot, k: int)
  requires 0 <= k < |leaves| && leaves[k].hardFloor
  ensures PromoteRepaired(ps, leaves, ev, extra, snap) != Allow
{
}

lemma T4_NonAllModeNeverPromoted(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>,
                                 extra: seq<EvidenceEntry>, snap: Snapshot)
  requires snap.mode != ModeAll
  ensures PromoteRepaired(ps, leaves, ev, extra, snap) == Ask
{
}

lemma T4_IncumbentAllowConserved(ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>,
                                 extra: seq<EvidenceEntry>, snap: Snapshot)
  requires PromoteBaseline(ps, leaves, ev, snap) == Allow
  ensures PromoteRepaired(ps, leaves, ev, extra, snap) == Allow
{
  assert PathBearingBound(leaves, ev);
  forall i, j | 0 <= i < |leaves| && 0 <= j < |leaves[i].operands|
    ensures Bound(leaves[i].operands[j], ev + extra)
  {
    assert Bound(leaves[i].operands[j], ev);
    var k :| 0 <= k < |ev| && ev[k].operand == leaves[i].operands[j] &&
      ev[k].resolved && ev[k].contained;
    assert (ev + extra)[k] == ev[k];
    assert Bound(leaves[i].operands[j], ev + extra);
  }
  assert PathBearingBound(leaves, ev + extra);
}

lemma T4_RepairClosesOnlyTheFalseNegative(
  ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>, extra: seq<EvidenceEntry>, snap: Snapshot)
  requires ProducedSupplementObeys(ps, leaves, extra)
  requires snap.mode == ModeAll && snap.grantLive && snap.subjectMatches && snap.generation >= 0
  requires ps == Complete
  requires forall i :: 0 <= i < |leaves| ==> !leaves[i].hardFloor
  requires !PathBearingBound(leaves, ev)
  requires PathBearingBound(leaves, ev + extra)
  ensures PromoteBaseline(ps, leaves, ev, snap) != Allow
  ensures PromoteRepaired(ps, leaves, ev, extra, snap) == Allow
{
}

lemma Witness_OldLexicalFailsNewExactIdentityAdmits()
  ensures PromoteBaseline(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/vscode"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false),
       EvidenceEntry("ls", false, false),
       EvidenceEntry("apps/vscode", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow
  ensures PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/vscode"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false),
       EvidenceEntry("ls", false, false),
       EvidenceEntry("apps/vscode", true, true)],
      [EvidenceEntry("apps/cli", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) == Allow
{
  var leaves: seq<Leaf> :=
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/vscode"], true, false, false)];
  var ev: seq<EvidenceEntry> :=
      [EvidenceEntry("apps/cli;", false, false),
       EvidenceEntry("ls", false, false),
       EvidenceEntry("apps/vscode", true, true)];
  var extra: seq<EvidenceEntry> := [EvidenceEntry("apps/cli", true, true)];
  // The old lexical evidence never binds the exact parsed literal operand.
  assert ev[0].operand != "apps/cli" && ev[1].operand != "apps/cli";
  assert !Bound("apps/cli", ev);
  assert leaves[0].operands == ["apps/cli"];
  if PathBearingBound(leaves, ev) {
    assert Bound(leaves[0].operands[0], ev);
  }
  assert !PathBearingBound(leaves, ev);
  // The refined producer's exact literal entry binds it through the SAME
  // unchanged consumer.
  assert (ev + extra)[3] == extra[0];
  assert (ev + extra)[3].operand == "apps/cli" && (ev + extra)[3].resolved && (ev + extra)[3].contained;
  assert Bound("apps/cli", ev + extra);
  assert (ev + extra)[2] == ev[2];
  assert (ev + extra)[2].operand == "apps/vscode" && (ev + extra)[2].resolved && (ev + extra)[2].contained;
  assert Bound("apps/vscode", ev + extra);
  assert leaves[1].operands == ["apps/vscode"];
  assert PathBearingBound(leaves, ev + extra);
  assert PromoteBaseline(Complete, leaves, ev,
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow;
  assert PromoteRepaired(Complete, leaves, ev, extra,
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) == Allow;
}

// ---------------------------------------------------------------------------
// T5 — receiving obligation conservation
// ---------------------------------------------------------------------------

function CanDispatch(decision: Decision, admissionGuard: bool, enforcementAvailable: bool): bool {
  decision == Allow && admissionGuard && enforcementAvailable
}

function Dispatches(decision: Decision, admissionGuard: bool, enforcementAvailable: bool, attempts: nat): nat {
  if attempts == 0 || !CanDispatch(decision, admissionGuard, enforcementAvailable) then 0 else 1
}

lemma T5_RefusedDecisionCannotDispatch(d: Decision, guard: bool, enforcement: bool)
  requires d != Allow
  ensures !CanDispatch(d, guard, enforcement)
  ensures Dispatches(d, guard, enforcement, 3) == 0
{
}

lemma T5_RevokedGuardCannotDispatch(d: Decision, enforcement: bool)
  ensures !CanDispatch(d, false, enforcement)
{
}

lemma T5_NoFallbackWhenEnforcementUnavailable(d: Decision, guard: bool)
  ensures !CanDispatch(d, guard, false)
{
}

lemma T5_DuplicateSettlementDoesNotRepeat(attempts: nat)
  requires attempts >= 1
  ensures Dispatches(Allow, true, true, attempts) == 1
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses (executable functions, consumed by the harness)
// ---------------------------------------------------------------------------

function WitnessPositiveLiteralFamily(): bool {
  PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/vscode"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false),
       EvidenceEntry("ls", false, false),
       EvidenceEntry("apps/vscode", true, true)],
      [EvidenceEntry("apps/cli", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) == Allow
}

function WitnessBaselineLexicalRefuses(): bool {
  PromoteBaseline(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["apps/vscode"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false),
       EvidenceEntry("ls", false, false),
       EvidenceEntry("apps/vscode", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow
}

function WitnessUnauthorizedOperandStaysRefused(): bool {
  PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
       Leaf("host_safe_ls", ["/etc"], true, false, false)],
      [EvidenceEntry("apps/cli;", false, false)],
      [EvidenceEntry("apps/cli", true, true), EvidenceEntry("/etc", true, false)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow
}

function WitnessHardFloorStaysRefused(): bool {
  PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, true)],
      [],
      [EvidenceEntry("apps/cli", true, true)],
      Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)) != Allow
}

function WitnessRevokedGrantStaysRefused(): bool {
  PromoteRepaired(Complete,
      [Leaf("host_safe_ls", ["apps/cli"], true, false, false)],
      [],
      [EvidenceEntry("apps/cli", true, true)],
      Snapshot(["/ws"], "/ws", 2, false, ModeAll, true)) != Allow
}
