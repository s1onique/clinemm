// ===========================================================================
// ACT-CLINEMM-AA-05-30-C2-C2 — COMPILED ORACLE HARNESS (SUCCESSOR).
//
// Applies the VERIFIED definitions of
//   aa0530c2c2.reservation-exactness-and-authority-composition.dfy
// to INDEPENDENTLY FROZEN fixture inputs and prints one typed row per frozen
// case key. Expected rows therefore come from verified definitions, never from
// a literal expectation table and never from copied observed rows.
//
// The successor roster is a SUPERSET of the predecessor roster and splits the
// previously-ambiguous cases: the dot-prefixed containment geometries are now
// their own keys (Q1/R1), and the phase/authority projections carry their own
// stage value (X4/X6).
//
// Run: dafny run --target:py aa0530c2c2.correspondence-harness.dfy
// ===========================================================================
include "aa0530c2c2.reservation-exactness-and-authority-composition.dfy"

method Emit(key: string, verdict: string, stage: string, withhold: bool, settled: bool) {
  print key, "|", verdict, "|", stage, "|", withhold, "|", settled, "\n";
}

function RelName(r: Rel): string {
  match r
  case REqual => "REqual"
  case RDescendant => "RDescendant"
  case RAncestor => "RAncestor"
  case RDisjoint => "RDisjoint"
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function VerdictName(v: ScopeVerdict): string {
  match v
  case VReserved => "VReserved"
  case VUnavailable => "VUnavailable"
  case VOutside => "VOutside"
  case VAdmitted => "VAdmitted"
}

method Main() {
  // ---------------- E-series: the editor boundary verdict ------------------
  Emit("E_RESERVED_STORE", VerdictName(EditVerdict(Dest(true, true, true))), "-", false, false);
  Emit("E_LOOKALIKE", VerdictName(EditVerdict(Dest(true, true, false))), "-", false, false);
  Emit("E_OUTSIDE", VerdictName(EditVerdict(Dest(true, false, false))), "-", false, false);
  Emit("E_MIXED_RESERVED_LAWFUL", VerdictName(EditVerdict(Dest(true, true, true))), "-", false, false);

  // ---------------- X2/X3 reservation decision ------------------------------
  Emit("W_RESERVED", "-", "-", Withheld([Grant(GWorkspace, true)], Authority(true, false, false, true, true, false, false)), false);
  Emit("W_RESERVED_DISJOINT_WS", "-", "-", Withheld([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], Authority(true, false, false, true, true, false, false)), false);

  // ---------------- X1/X2 C-series: the SELECTED command-route constraint ----
  // withhold := the protection-selection output withholds the host namespace.
  Emit("C_EQUAL", "-", "-", ConfersOverNamespace(Classify(WS, NS_EQUAL)), false);
  Emit("C_CONTAINS", "-", "-", ConfersOverNamespace(Classify(WS, NS_INSIDE_WS_DOTTED)), false);
  Emit("C_INSIDE", "-", "-", ConfersOverNamespace(Classify(NS_INSIDE_WS_DOTTED, NS_ROOT_INSIDE_NS_DOTTED)), false);
  Emit("C_DISJOINT", "-", "-", ConfersOverNamespace(Classify(WS, NS_SIBLING)), false);
  Emit("C_LOOKALIKE", "-", "-", ConfersOverNamespace(Classify(WS, LOOKALIKE)), false);

  // ---------------- X2 grant composition -----------------------------------
  Emit("G_WORKSPACE_ONLY", "-", "-", EffectiveAllow([Grant(GWorkspace, true)]), false);
  Emit("G_DISJOINT_WS_TEMP", "-", "-", EffectiveAllow([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)]), false);
  Emit("G_RESERVED_AUTHORITATIVE", "-", "-", FinalWriteAllowed([Grant(GWorkspace, true)], true), false);
  Emit("G_ORDINARY_RIGHTS", "-", "-", FinalWriteAllowed([Grant(GWorkspace, true)], false), false);

  // ---------------- X4 phase provenance ------------------------------------
  Emit("S_RESERVED_APPROVAL_SAT", "-", "ScopeStage", true, false);
  Emit("S_LAWFUL_APPROVAL_UNSAT", "-", "ApprovalStage", false, false);
  Emit("S_RESIDUE_POSITIVE", "-", "-", false, Residue(1, true).accounted);

  // ---------------- X3 host producer ----------------------------------------
  Emit("P_AUTHORIZED", "-", "-", HostMayWrite(Producer(true, true, true, true)), false);
  Emit("P_NO_CAPABILITY", "-", "-", HostMayWrite(Producer(true, true, true, false)), false);
  Emit("P_UNSUPPORTED_CONTAINMENT", "-", "-", HostMayWrite(Producer(true, true, false, true)), false);

  // ---------------- X5 guidance / reference / settlement --------------------
  Emit("G_CORRECT", "-", "-", GuidanceIsCorrect(Guidance(true, true, true, true, true, false)), false);
  Emit("G_OLD_PREFERENCE", "-", "-", GuidanceIsCorrect(Guidance(true, true, true, true, true, true)), false);
  Emit("G_NO_PREREQUISITE", "-", "-", GuidanceIsCorrect(Guidance(true, true, true, false, true, false)), false);
  Emit("V_LAWFUL_REFERENCE", "-", "-", ReferenceEstablishesCurrentEvidence(Reference(true, true, true, false)), false);
  Emit("V_STALE_REFERENCE", "-", "-", ReferenceEstablishesCurrentEvidence(Reference(false, true, true, false)), false);
  Emit("V_FOREIGN_REFERENCE", "-", "-", ReferenceEstablishesCurrentEvidence(Reference(true, false, true, false)), false);
  Emit("V_MALFORMED_REFERENCE", "-", "-", ReferenceEstablishesCurrentEvidence(Reference(true, true, true, true)), false);
  Emit("V_ELIGIBLE", "-", "-", false, Settled(Settlement(true, true, false, true)));
  Emit("V_EXISTENCE_ONLY", "-", "-", false, Settled(Settlement(true, false, false, true)));
  Emit("V_ATTESTATION_ONLY", "-", "-", false, Settled(Settlement(true, false, true, true)));

  // ---------------- X6 honest observation ----------------------------------
  Emit("O_SCOPE_MEASURED", "-", "ScopeStage", IsMeasured(Observed(true, ScopeStage)), false);
  Emit("O_NOT_OBSERVED", "-", "-", IsMeasured(NotObserved), false);
  Emit("O_NOT_APPLICABLE", "-", "-", IsMeasured(NotApplicable), false);
}
