// ACT-CLINEMM-OPD-01-C9-C2-C11 -- EXECUTABLE HARNESS for the verified C11 P+
// successor model. It EXECUTES the verified transitions
// (`Opd01C9C2C11PPlusSuccessor`) and emits FRESH expected rows. It reads NO
// table and hardcodes NO row: every field is read out of the state the
// verified transition actually produced.
//
// Compiles with `dafny build --target:js` and runs under Node:
//   dafny build --target:js opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy
//   node opd01c9c2c11.p-plus-decision-terminal-successor.harness.js
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c11.p-plus-decision-terminal-successor.dfy"


module Opd01C9C2C11PPlusSuccessorHarness {

  import M = Opd01C9C2C11PPlusSuccessor
  import C5 = Opd01C9C2C5POwnership

  // A committed-writer log as one comparable comma-joined string.
  function Join(s: seq<string>): string {
    if |s| == 0 then ""
    else if |s| == 1 then s[0]
    else s[0] + "," + Join(s[1..])
  }

  function BoolTag(b: bool): string { if b then "true" else "false" }

  // Decimal rendering of a natural (Dafny has no built-in nat->string).
  function NatStr(n: nat): string {
    if n < 10 then Digits(n)
    else NatStr(n / 10) + Digits(n % 10)
  }

  function Digits(d: nat): string {
    if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
    else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
    else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
    else "9"
  }

  // The resolution status discriminator, DERIVED from the executed state.
  function ApprovedTag(o: M.C11Obs): string {
    if o.resolutions == 0 then "none"
    else if o.decisionApproved then "yes"
    else "no"
  }

  // The terminal admission verdict discriminator, DERIVED from the executed state.
  function AdmitTag(o: M.C11Obs): string {
    if o.terminalAdmitted != 0 then "admitted"
    else if o.terminalRejected != 0 then "rejected"
    else "none"
  }

  // THE VERSIONED C11 P+ ROW SCHEMA (schema v2: the C9 snapshot schema plus the
  // P+ boundary fields). The field ORDER is frozen here.
  function Row(id: string, o: M.C11Obs): string {
    "opd01c9c2c11:" + id +
    "|status=SNAPSHOT" +
    "|ownerBound=" + BoolTag(C5.OwnerOcc(o.c9.comp) != 0) +
    "|ownerOcc=" + NatStr(C5.OwnerOcc(o.c9.comp)) +
    "|pending=" + BoolTag(C5.PendingStart(o.c9.comp)) +
    "|gen=" + NatStr(C5.Generation(o.c9.comp)) +
    "|dispOcc=" + NatStr(C5.DisplacedOcc(o.c9.comp)) +
    "|phase=" + o.c9.phase +
    "|writer=" + o.c9.writer +
    "|normWrites=" + NatStr(o.c9.normWrites) +
    "|wlog=" + Join(o.c9.wlog) +
    "|registered=" + BoolTag(o.c9.registered) +
    "|listenersTotal=" + NatStr(o.c9.listenersTotal) +
    "|authorityListeners=" + NatStr(o.c9.authorityListeners) +
    "|emitted=" + NatStr(o.c9.emitted) +
    "|fanoutInvocations=" + NatStr(o.c9.fanoutInvocations) +
    "|authorityDeliveries=" + NatStr(o.c9.authorityDeliveries) +
    "|approvalSlot=" + NatStr(o.c9.approvalSlot) +
    "|approvalWriters=" + NatStr(M.C11ApprovalWriters(o.c9.wlog)) +
    "|executor=" + NatStr(o.c9.executor) +
    "|approved=" + ApprovedTag(o) +
    "|admit=" + AdmitTag(o) +
    "|settlements=" + NatStr(o.settlements) +
    "|settledWriters=" + Join(o.settledWlog) +
    "|iterationsStarted=" + NatStr(o.c9.emitted)
  }

  method Main() {
    print "OPD01C9C2C11_EXPECTED_ROWS_BEGIN\n";
    print Row("C11_POS_00_PRE_ACTIVATION", M.Pos00_PreActivation()), "\n";
    print Row("C11_POS_01_ACTIVATED_STREAMING", M.Pos01_Activated()), "\n";
    print Row("C11_POS_02_BOUND_A_PRE_APPROVAL", M.Pos02_Bound()), "\n";
    print Row("C11_POS_03_LIVE_APPROVAL_MINTED", M.Pos03_Minted()), "\n";
    print Row("C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED", M.Pos04_Decided()), "\n";
    print Row("C11_POS_05_EXECUTOR_ADMITTED", M.Pos05_Admitted()), "\n";
    print Row("C11_POS_06_SAME_RUN_CONTINUATION", M.Pos06_Continued()), "\n";
    print Row("C11_POS_07_TERMINAL_DELIVERED_ADMITTED", M.Pos07_Terminal()), "\n";
    print Row("C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT", M.Pos08_Settled()), "\n";
    print "OPD01C9C2C11_EXPECTED_ROWS_END\n";
  }
}
