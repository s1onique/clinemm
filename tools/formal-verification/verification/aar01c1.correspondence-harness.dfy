// ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
// REFORMULATION-FRICTION-REDUCTION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified successor model).
// It PROVES NOTHING. Every emitted row is a PRODUCED model value.
//
// Route (verification ENABLED, never --no-verify):
//   dafny run --target:py tools/formal-verification/verification/aar01c1.correspondence-harness.dfy
include "aar01c1.exact-parsed-operand-authority.dfy"

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function DecisionName(d: Decision): string {
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function LeavesComposite(): seq<Leaf> {
  [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
   Leaf("host_safe_ls", ["apps/vscode"], true, false, false)]
}

function LexicalEvidence(): seq<EvidenceEntry> {
  [EvidenceEntry("apps/cli;", false, false),
   EvidenceEntry("ls", false, false),
   EvidenceEntry("apps/vscode", true, true)]
}

function SnapshotAll(): Snapshot {
  Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)
}

function SnapshotRevoked(): Snapshot {
  Snapshot(["/ws"], "/ws", 2, false, ModeAll, true)
}

function SnapshotSafeOnly(): Snapshot {
  Snapshot(["/ws"], "/ws", 1, true, ModeSafeOnly, true)
}

method EmitRow(id: string, ps: ParseState, leaves: seq<Leaf>, ev: seq<EvidenceEntry>,
               extra: seq<EvidenceEntry>, snap: Snapshot) {
  var baseline := PromoteBaseline(ps, leaves, ev, snap);
  var repaired := PromoteRepaired(ps, leaves, ev, extra, snap);
  print "AAR01C1_ROW|", id,
    "|baseline=", DecisionName(baseline),
    "|repaired=", DecisionName(repaired),
    "|boundBaseline=", BoolName(PathBearingBound(leaves, ev)),
    "|boundRepaired=", BoolName(PathBearingBound(leaves, ev + extra)),
    "|supplementObeys=", BoolName(ProducedSupplementObeys(ps, leaves, extra)),
    "\n";
}

method Main() {
  // P01: exact literal compound, formerly false-unbound.
  EmitRow("P01", Complete, LeavesComposite(), LexicalEvidence(),
    [EvidenceEntry("apps/cli", true, true)], SnapshotAll());
  // P03: incumbent correctly bound single case (already bound, no supplement).
  EmitRow("P03", Complete,
    [Leaf("host_safe_ls", ["apps/cli"], true, false, false)],
    [EvidenceEntry("apps/cli", true, true)], [], SnapshotAll());
  // N02: unauthorized / missing member stays refused.
  EmitRow("N02", Complete,
    [Leaf("host_safe_ls", ["apps/cli"], true, false, false),
     Leaf("host_safe_ls", ["/etc"], true, false, false)],
    [EvidenceEntry("apps/cli;", false, false)],
    [EvidenceEntry("apps/cli", true, true), EvidenceEntry("/etc", true, false)], SnapshotAll());
  // N03: dynamic expansion => incomplete literal inventory => no supplement.
  EmitRow("N03", Complete,
    [Leaf("host_safe_ls", ["$DIR"], false, false, false),
     Leaf("host_safe_ls", ["apps/vscode"], true, false, false)],
    LexicalEvidence(),
    [EvidenceEntry("apps/cli", true, true)], SnapshotAll());
  // N04: wrong source / legacy protocol => no supplement.
  EmitRow("N04", LegacyProtocol, LeavesComposite(), LexicalEvidence(),
    [EvidenceEntry("apps/cli", true, true)], SnapshotAll());
  // N05: revoked grant cannot promote.
  EmitRow("N05", Complete, LeavesComposite(), LexicalEvidence(),
    [EvidenceEntry("apps/cli", true, true)], SnapshotRevoked());
  // N07: hard floor never promoted.
  EmitRow("N07", Complete,
    [Leaf("host_safe_ls", ["apps/cli"], true, false, true)],
    [], [EvidenceEntry("apps/cli", true, true)], SnapshotAll());
  // N07b: non-ALL mode never promoted.
  EmitRow("N07B", Complete, LeavesComposite(), LexicalEvidence(),
    [EvidenceEntry("apps/cli", true, true)], SnapshotSafeOnly());

  // Non-vacuity witnesses.
  print "AAR01C1_WITNESS|W_POSITIVE_LITERAL_FAMILY|", BoolName(WitnessPositiveLiteralFamily()), "\n";
  print "AAR01C1_WITNESS|W_BASELINE_LEXICAL_REFUSES|", BoolName(WitnessBaselineLexicalRefuses()), "\n";
  print "AAR01C1_WITNESS|W_UNAUTHORIZED_STAYS_REFUSED|", BoolName(WitnessUnauthorizedOperandStaysRefused()), "\n";
  print "AAR01C1_WITNESS|W_HARD_FLOOR_STAYS_REFUSED|", BoolName(WitnessHardFloorStaysRefused()), "\n";
  print "AAR01C1_WITNESS|W_REVOKED_GRANT_STAYS_REFUSED|", BoolName(WitnessRevokedGrantStaysRefused()), "\n";

  // Literal identity discrimination.
  print "AAR01C1_IDENTITY|SEPARATOR_NOT_LITERAL|",
    BoolName(!Bound("apps/cli", [EvidenceEntry("apps/cli;", true, true)])), "\n";
  print "AAR01C1_IDENTITY|EXACT_BINDING|",
    BoolName(Bound("apps/cli", [EvidenceEntry("apps/cli;", true, true), EvidenceEntry("apps/cli", true, true)])), "\n";
  print "AAR01C1_IDENTITY|LITERAL_SEMICOLON_NOT_NEIGHBOUR|",
    BoolName(!Bound("apps/cli;", [EvidenceEntry("apps/cli", true, true)])), "\n";

  // Receiving obligation conservation.
  print "AAR01C1_RECEIVE|REFUSED_NO_DISPATCH|",
    BoolName(!CanDispatch(Ask, true, true)), "\n";
  print "AAR01C1_RECEIVE|REVOKED_GUARD_NO_DISPATCH|",
    BoolName(!CanDispatch(Allow, false, true)), "\n";
  print "AAR01C1_RECEIVE|NO_FALLBACK_WITHOUT_ENFORCEMENT|",
    BoolName(!CanDispatch(Allow, true, false)), "\n";
  print "AAR01C1_RECEIVE|DUPLICATE_SETTLEMENT_ONCE|",
    Dispatches(Allow, true, true, 3), "\n";
}
