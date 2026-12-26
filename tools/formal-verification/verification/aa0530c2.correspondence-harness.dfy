// ===========================================================================
// ACT-CLINEMM-AA-05-30-C2-C1 — COMPILED ORACLE HARNESS.
//
// The oracle applies the VERIFIED definitions of the successor model
// (aa0530c2.session-evidence-reservation-reachability.dfy) to INDEPENDENTLY
// FROZEN fixture inputs and prints one typed row per frozen case key.
//
// Expected rows therefore come from verified definitions, never from literal
// test expectations and never from copied observed rows.
//
// Run: dafny run --target:py aa0530c2.correspondence-harness.dfy
// ===========================================================================
include "aa0530c2.session-evidence-reservation-reachability.dfy"

method Emit(key: string, verdict: string, stage: string, withhold: bool, settled: bool) {
  print key, "|", verdict, "|", stage, "|", withhold, "|", settled, "\n";
}

method Main() {
  // ---------------- E-series: the editor scope decision ----------------
  var reserved := Dest(true, true, true);
  var lookalike := Dest(true, true, false);
  var outside := Dest(true, false, false);
  var unresolved := Dest(false, true, false);

  Emit("E_RESERVED_STORE", VerdictName(ScopeDecision([reserved])), "-", false, false);
  Emit("E_LOOKALIKE", VerdictName(ScopeDecision([lookalike])), "-", false, false);
  Emit("E_OUTSIDE", VerdictName(ScopeDecision([outside])), "-", false, false);
  Emit("E_UNRESOLVED", VerdictName(ScopeDecision([unresolved])), "-", false, false);
  Emit("E_MIXED_RESERVED_LAWFUL", VerdictName(ScopeDecision([reserved, lookalike])), "-", false, false);

  // ---------------- S-series: stage composition ----------------
  Emit("S_RESERVED_APPROVAL_SAT", VerdictName(ScopeDecision([reserved])), StageName(ComposeStages(ScopeDecision([reserved]), true)), false, false);
  Emit("S_RESERVED_APPROVAL_UNSAT", VerdictName(ScopeDecision([reserved])), StageName(ComposeStages(ScopeDecision([reserved]), false)), false, false);
  Emit("S_LAWFUL_APPROVAL_SAT", VerdictName(ScopeDecision([lookalike])), StageName(ComposeStages(ScopeDecision([lookalike]), true)), false, false);
  Emit("S_LAWFUL_APPROVAL_UNSAT", VerdictName(ScopeDecision([lookalike])), StageName(ComposeStages(ScopeDecision([lookalike]), false)), false, false);

  // ---------------- C-series: command-route selected constraint ----------------
  Emit("C_EQUAL", "-", "-", ReservesNamespace(RootRelation.Equal), false);
  Emit("C_CONTAINS", "-", "-", ReservesNamespace(RootRelation.Contains), false);
  Emit("C_INSIDE", "-", "-", ReservesNamespace(RootRelation.Inside), false);
  Emit("C_DISJOINT", "-", "-", ReservesNamespace(RootRelation.Disjoint), false);

  // ---------------- G-series: guidance policy predicate ----------------
  var goodGuidance := Guidance(true, true, true, true, true, false);
  var oldGuidance := Guidance(true, true, true, true, true, true);
  Emit("G_CORRECT", BoolName(GuidanceIsCorrect(goodGuidance)), "-", false, false);
  Emit("G_OLD_PREFERENCE", BoolName(GuidanceIsCorrect(oldGuidance)), "-", false, false);
  Emit("G_NO_ALTERNATIVE", BoolName(GuidanceIsCorrect(Guidance(true, true, false, true, true, false))), "-", false, false);

  // ---------------- V-series: evidence and settlement ----------------
  Emit("V_ELIGIBLE", "-", "-", false, Settled(Evidence(true, false, true, false, true)));
  Emit("V_EXISTENCE_ONLY", "-", "-", false, Settled(Evidence(true, false, false, false, true)));
  Emit("V_FOREIGN", "-", "-", false, Settled(Evidence(true, true, true, false, true)));
  Emit("V_ATTESTATION_ONLY", "-", "-", false, Settled(Evidence(true, false, false, true, true)));

  // ---------------- P-series: host producer ----------------
  var authorized := Producer(true, true, true, true);
  var noCapability := Producer(true, true, true, false);
  var unsupported := Producer(true, true, false, true);
  Emit("P_AUTHORIZED", BoolName(HostMayWrite(authorized)), "-", false, false);
  Emit("P_AUTHORIZED_NAMESPACE", BoolName(ReservedMember(reserved)), "-", false, false);
  Emit("P_NO_CAPABILITY", BoolName(HostMayWrite(noCapability)), "-", false, false);
  Emit("P_UNSUPPORTED_CONTAINMENT", BoolName(HostMayWrite(unsupported)), "-", false, false);
}

function VerdictName(v: Verdict): string {
  match v
  case VAdmitted => "VAdmitted"
  case VUnavailable => "VUnavailable"
  case VOutside => "VOutside"
  case VReserved => "VReserved"
}

function StageName(s: Stage): string {
  match s
  case ScopeStage => "ScopeStage"
  case AdmissionStage => "AdmissionStage"
  case ApprovalStage => "ApprovalStage"
  case DispatchStage => "DispatchStage"
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}
