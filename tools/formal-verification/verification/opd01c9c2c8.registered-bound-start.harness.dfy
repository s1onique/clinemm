// ACT-CLINEMM-OPD-01-C9-C2-C8 -- EXECUTABLE HARNESS for the verified B1/B2
// model. It EXECUTES the verified transitions (`Opd01C9C2C8RegisteredBoundStart`)
// and emits FRESH expected rows. It reads NO table and hardcodes NO row: every
// field is read out of the state the verified transition actually produced.
//
// Compiles with `dafny build --target:js` and runs under Node:
//   dafny build --target:js opd01c9c2c8.registered-bound-start.harness.dfy
//   node opd01c9c2c8.registered-bound-start.harness.js
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c8.registered-bound-start.dfy"


module Opd01C9C2C8RegisteredBoundStartHarness {

  import M = Opd01C9C2C8RegisteredBoundStart
  import C5 = Opd01C9C2C5POwnership

  // A committed-writer log as one comparable comma-joined string.
  function Join(s: seq<string>): string {
    if |s| == 0 then ""
    else if |s| == 1 then s[0]
    else s[0] + "," + Join(s[1..])
  }

  function WLogTag(o: M.C8Obs): string { Join(o.wlog) }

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

  // The FROZEN C8 compared row schema (B1/B2 only).
  function Row(id: string, o: M.C8Obs): string {
    "opd01c9c2c8:" + id +
    "|ownerBound=" + BoolTag(C5.OwnerOcc(o.comp) != 0) +
    "|ownerOcc=" + NatStr(C5.OwnerOcc(o.comp)) +
    "|pending=" + BoolTag(C5.PendingStart(o.comp)) +
    "|gen=" + NatStr(C5.Generation(o.comp)) +
    "|dispOcc=" + NatStr(C5.DisplacedOcc(o.comp)) +
    "|approvalSlot=" + NatStr(o.approvalSlot) +
    "|registered=" + BoolTag(o.registered) +
    "|emitted=" + NatStr(o.emitted) +
    "|delivered=" + NatStr(o.delivered) +
    "|writer=" + o.writer +
    "|seqn=" + NatStr(o.seqn) +
    "|wlog=" + WLogTag(o)
  }

  method Main() {
    // ---- POSITIVE (registered) trace -----------------------------------
    PrintRows(
      "C8_POS_00_BEFORE_ACTIVATION", M.Pos_BeforeActivation(),
      "C8_POS_01_ACTIVATED", M.Pos_Activated(),
      "C8_POS_02_BOUND_ROW00", M.Pos_Bound(),
      "C8_POS_03_APPROVED", M.Pos_Approved());
    // ---- NEGATIVE (registration-disabled) trace ------------------------
    PrintRows(
      "C8_NC_00_BEFORE_ACTIVATION", M.Nc_BeforeActivation(),
      "C8_NC_01_ACTIVATED", M.Nc_Activated(),
      "C8_NC_02_EMITTED_NO_DELIVERY", M.Nc_Emitted(),
      "C8_NC_03_UNREACHED", M.Nc_Emitted());
  }

  method PrintRows(
    aId: string, a: M.C8Obs,
    bId: string, b: M.C8Obs,
    cId: string, c: M.C8Obs,
    dId: string, d: M.C8Obs)
  {
    print "OPD01C9C2C8_EXPECTED_ROWS_BEGIN\n";
    print Row(aId, a), "\n";
    print Row(bId, b), "\n";
    print Row(cId, c), "\n";
    print Row(dId, d), "\n";
    print "OPD01C9C2C8_EXPECTED_ROWS_END\n";
  }
}
