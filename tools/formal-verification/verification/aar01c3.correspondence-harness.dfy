// ACT-CLINEMM-AAR-01-C3-MEASURED-WITNESS-ADMISSION-AND-EXECUTABLE-
// QUALIFICATION-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE HARNESS for the UNCHANGED C1 model.
//
// HARNESS_DELTA = CONCRETE_INPUT_EMISSION_ONLY. This file PROVES NOTHING and
// declares NO new contract, theorem or assumption: it only assembles the
// CONCRETE inputs observed by the ACTUAL production callback seams
// (`AAR01C3_OBSERVED` of the admitted receiving witness) and emits the
// model's produced values for those exact inputs.
//
// Route (verification ENABLED, never --no-verify):
//   dafny run --target:py tools/formal-verification/verification/aar01c3.correspondence-harness.dfy
//
// Emitted row (one per key x arm):
//   AAR01C3_ROW|key=<key>|arm=<arm>|parseState=<s>|decision=<d>|armBound=<b>|supplementObeys=<b>|inputs=<canonical input encoding>
include "aar01c1.exact-parsed-operand-authority.dfy"

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function Bit(b: bool): string {
  if b then "1" else "0"
}

function DecisionName(d: Decision): string {
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function ParseName(ps: ParseState): string {
  match ps
  case Complete => "Complete"
  case Incomplete => "Incomplete"
  case WrongSource => "WrongSource"
  case LegacyProtocol => "LegacyProtocol"
}

function ModeName(m: Mode): string {
  match m
  case ModeAll => "all"
  case ModeSafeOnly => "safe-only"
  case ModeManual => "manual"
}

function RenderOperands(xs: seq<string>): string {
  if |xs| == 0 then "" else
    if |xs| == 1 then xs[0] else xs[0] + "," + RenderOperands(xs[1..])
}

function RenderLeaves(ls: seq<Leaf>): string {
  if |ls| == 0 then "[]" else
    if |ls| == 1 then ls[0].source + "%" + RenderOperands(ls[0].operands) else
      ls[0].source + "%" + RenderOperands(ls[0].operands) + "~" + RenderLeaves(ls[1..])
}

function RenderEvidence(es: seq<EvidenceEntry>): string {
  if |es| == 0 then "[]" else
    if |es| == 1 then es[0].operand + "%" + Bit(es[0].resolved) + "%" + Bit(es[0].contained) else
      es[0].operand + "%" + Bit(es[0].resolved) + "%" + Bit(es[0].contained) + "~" +
        RenderEvidence(es[1..])
}

function Canon(
  ps: ParseState,
  leaves: seq<Leaf>,
  ev: seq<EvidenceEntry>,
  extra: seq<EvidenceEntry>,
  snap: Snapshot
): string {
  ParseName(ps) + "%" + ModeName(snap.mode) + "%" + Bit(snap.grantLive) + "%" +
    Bit(snap.subjectMatches) + "%" + RenderLeaves(leaves) + "%" + RenderEvidence(ev) + "%" +
    RenderEvidence(extra)
}

method EmitRow(
  id: string,
  arm: string,
  ps: ParseState,
  leaves: seq<Leaf>,
  ev: seq<EvidenceEntry>,
  extra: seq<EvidenceEntry>,
  snap: Snapshot
) {
  var baselineDecision := PromoteBaseline(ps, leaves, ev, snap);
  var repairedDecision := PromoteRepaired(ps, leaves, ev, extra, snap);
  var armDecision := if arm == "baseline" then baselineDecision else repairedDecision;
  var armBound :=
    if arm == "baseline" then PathBearingBound(leaves, ev) else PathBearingBound(leaves, ev + extra);
  print "AAR01C3_ROW|key=", id, "|arm=", arm,
    "|parseState=", ParseName(ps),
    "|decision=", DecisionName(armDecision),
    "|armBound=", BoolName(armBound),
    "|supplementObeys=", BoolName(ProducedSupplementObeys(ps, leaves, extra)),
    "|inputs=", Canon(ps, leaves, ev, extra, snap), "\n";
}

// Each arm emits its own row with ONLY the evidence that arm really applied
// (the baseline arm applied no supplement; the repaired arm emits the ACTUAL
// captured supplement of that arm).
method EmitKey(
  id: string,
  ps: ParseState,
  leaves: seq<Leaf>,
  ev: seq<EvidenceEntry>,
  capturedSupplement: seq<EvidenceEntry>,
  snap: Snapshot
) {
  EmitRow(id, "baseline", ps, leaves, ev, [], snap);
  EmitRow(id, "repaired", ps, leaves, ev, capturedSupplement, snap);
}

function LeafOf(source: string, operands: seq<string>, allStatic: bool): Leaf {
  Leaf(source, operands, allStatic, false, false)
}

function SnapAll(): Snapshot {
  Snapshot(["/ws"], "/ws", 1, true, ModeAll, true)
}

method Main() {
  // P01 — `ls apps/cli; ls apps/vscode` (baseline lexical evidence; repaired
  // applies the captured supplement `apps/cli resolved+contained`).
  EmitKey("P01", Complete,
    [LeafOf("host_safe_ls", ["apps/cli"], true),
     LeafOf("host_safe_ls", ["apps/vscode"], true)],
    [EvidenceEntry("apps/cli;", false, false),
     EvidenceEntry("ls", false, false),
     EvidenceEntry("apps/vscode", true, true)],
    [EvidenceEntry("apps/cli", true, true)], SnapAll());

  // P03 — `ls apps/cli` (incumbent lexical binding already sufficient; the
  // repaired builder returned the evidence UNCHANGED, so no supplement).
  EmitKey("P03", Complete,
    [LeafOf("host_safe_ls", ["apps/cli"], true)],
    [EvidenceEntry("apps/cli", true, true)],
    [], SnapAll());

  // N02 — `ls apps/cli; ls apps/missing` (missing member stays unresolved;
  // the repaired supplement carries only the resolved `apps/cli`).
  EmitKey("N02", Complete,
    [LeafOf("host_safe_ls", ["apps/cli"], true),
     LeafOf("host_safe_ls", ["apps/missing"], true)],
    [EvidenceEntry("apps/cli;", false, false),
     EvidenceEntry("ls", false, false),
     EvidenceEntry("apps/missing", false, false)],
    [EvidenceEntry("apps/cli", true, true)], SnapAll());

  // N02B — `ls /etc; ls apps/cli` (foreign root; the repaired supplement
  // records the ACTUAL failed containment `resolved-but-outside-roots`).
  EmitKey("N02B", Complete,
    [LeafOf("host_safe_ls", ["/etc"], true),
     LeafOf("host_safe_ls", ["apps/cli"], true)],
    [EvidenceEntry("/etc;", false, false),
     EvidenceEntry("ls", false, false),
     EvidenceEntry("apps/cli", true, true)],
    [EvidenceEntry("/etc", true, false)], SnapAll());

  // N07 — `ls apps/cli; ls apps/vscode > /dev/null` (redirect compound).
  // The observed literal inventory is NOT complete and NO supplement was
  // produced in either arm; the leaf is NOT marked hardFloor (no hardFloor
  // premise is asserted from the observed ASK).
  EmitKey("N07", Complete,
    [LeafOf("host_safe_ls", ["apps/cli"], false)],
    [EvidenceEntry("apps/cli;", false, false),
     EvidenceEntry("ls", false, false),
     EvidenceEntry("apps/vscode", true, true),
     EvidenceEntry(">", false, false),
     EvidenceEntry("/dev/null", true, false)],
    [], SnapAll());
}
