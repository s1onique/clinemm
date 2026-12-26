// ACT-CLINEMM-OPD-01-C9-C2-C9 -- EXECUTABLE HARNESS for the verified C9 B1/B2
// successor model. It EXECUTES the verified transitions
// (`Opd01C9C2C9RegisteredBoundStartSuccessor`) and emits FRESH expected rows.
// It reads NO table and hardcodes NO row: every field is read out of the state
// the verified transition actually produced.
//
// Compiles with `dafny build --target:js` and runs under Node:
//   dafny build --target:js opd01c9c2c9.registered-bound-start-successor.harness.dfy
//   node opd01c9c2c9.registered-bound-start-successor.harness.js
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c9.registered-bound-start-successor.dfy"


module Opd01C9C2C9RegisteredBoundStartSuccessorHarness {

  import M = Opd01C9C2C9RegisteredBoundStartSuccessor
  import C5 = Opd01C9C2C5POwnership

  // A committed-writer log as one comparable comma-joined string.
  function Join(s: seq<string>): string {
    if |s| == 0 then ""
    else if |s| == 1 then s[0]
    else s[0] + "," + Join(s[1..])
  }

  function WLogTag(o: M.C9Obs): string { Join(o.wlog) }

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

  // The FROZEN C9 compared SNAPSHOT row schema (versioned, schema v1).
  function Row(id: string, o: M.C9Obs): string {
    "opd01c9c2c9:" + id +
    "|status=SNAPSHOT" +
    "|ownerBound=" + BoolTag(C5.OwnerOcc(o.comp) != 0) +
    "|ownerOcc=" + NatStr(C5.OwnerOcc(o.comp)) +
    "|pending=" + BoolTag(C5.PendingStart(o.comp)) +
    "|gen=" + NatStr(C5.Generation(o.comp)) +
    "|dispOcc=" + NatStr(C5.DisplacedOcc(o.comp)) +
    "|phase=" + o.phase +
    "|writer=" + o.writer +
    "|normWrites=" + NatStr(o.normWrites) +
    "|wlog=" + WLogTag(o) +
    "|registered=" + BoolTag(o.registered) +
    "|listenersTotal=" + NatStr(o.listenersTotal) +
    "|authorityListeners=" + NatStr(o.authorityListeners) +
    "|emitted=" + NatStr(o.emitted) +
    "|fanoutInvocations=" + NatStr(o.fanoutInvocations) +
    "|authorityDeliveries=" + NatStr(o.authorityDeliveries) +
    "|approvalSlot=" + NatStr(o.approvalSlot) +
    "|approvalWriters=" + NatStr(M.ApprovalWriters(o.wlog)) +
    "|executor=" + NatStr(o.executor)
  }

  // The explicit NOT_REACHED status discriminator row: its status is DERIVED
  // from the executed state, never a duplicated snapshot.
  function StatusRow(id: string, o: M.C9Obs): string {
    "opd01c9c2c9:" + id + "|status=" + M.ApprovalBoundaryStatus(o)
  }

  method Main() {
    print "OPD01C9C2C9_EXPECTED_ROWS_BEGIN\n";
    // ---- POSITIVE (registered) trace -----------------------------------
    print Row("C9_POS_00_PRE_ACTIVATION", M.Pos_PreActivation()), "\n";
    print Row("C9_POS_01_ACTIVATED_STREAMING", M.Pos_Activated()), "\n";
    print Row("C9_POS_02_BOUND_ROW00_PRE_APPROVAL", M.Pos_Bound()), "\n";
    print Row("C9_POS_03_APPROVAL_MINTED_AFTER_RELEASE", M.Pos_Approved()), "\n";
    // ---- NEGATIVE (registration-disabled) trace ------------------------
    print Row("C9_NC_00_PRE_ACTIVATION", M.Nc_PreActivation()), "\n";
    print Row("C9_NC_01_ACTIVATED_STREAMING", M.Nc_Activated()), "\n";
    print Row("C9_NC_02_EMITTED_NO_DELIVERY", M.Nc_Emitted()), "\n";
    print StatusRow("C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED", M.Nc_Emitted()), "\n";
    print "OPD01C9C2C9_EXPECTED_ROWS_END\n";
  }
}
