// ACT-CLINEMM-OPD-01-C9-C2-C17 — EXECUTABLE HARNESS for the verified C17 P-
// successor model. It EXECUTES the verified transitions
// (`Opd01C9C2C17PMinusSuccessor`) and emits FRESH expected rows. It reads NO
// table and hardcodes NO row: every field is read out of the state the
// verified transition actually produced.
//
// Compiles with `dafny build --target:js opd01c9c2c17.p-minus-decision-terminal-successor.harness.dfy`
// and runs under Node with the repo's existing `bignumber.js`.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c17.p-minus-decision-terminal-successor.dfy"

module Opd01C9C2C17PMinusSuccessorHarness {

  import M = Opd01C9C2C17PMinusSuccessor
  import M11 = Opd01C9C2C11PPlusSuccessor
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

  // THE EXPLICIT TYPED RESOLUTION TAG, derived from the executed state.
  function ApprovedTag(o: M.C17Obs): string {
    if o.p.resolutions == 0 then "none"
    else if o.resolution == M.ResYes then "yes"
    else "no"
  }

  // THE PRODUCER / CONSUMER TAGS, derived from the executed state.
  function ProducerTag(o: M.C17Obs): string {
    if o.deniedProducer == 0 then "none" else "present"
  }
  function ProducerToolTag(o: M.C17Obs): string {
    if o.deniedProducer == 0 then "none" else "run_commands"
  }
  function ConsumerTag(o: M.C17Obs): string {
    if o.deniedConsumer == 0 then "none" else "present"
  }
  // The producer observation is CORRELATED: the model records it only for the
  // matching tool/run/iteration, exactly once.
  function CorrelatedTag(o: M.C17Obs): string {
    BoolTag(o.deniedProducer == 1)
  }

  // THE TERMINAL ADMISSION VERDICT discriminator, derived from the state.
  function AdmitTag(o: M.C17Obs): string {
    if o.p.terminalAdmitted != 0 then "admitted"
    else if o.p.terminalRejected != 0 then "rejected"
    else "none"
  }

  // THE EFFECTIVE-SETTLEMENT OCCURRENCE CLASS. 0 = no settlement, 11 = the
  // accepted owner occurrence, 999 = more than one effective settlement.
  function SettledOcc(o: M.C17Obs): nat {
    if o.p.settlements == 0 then 0
    else if o.p.settlements == 1 then M.RunOccA()
    else 999
  }

  // THE VERSIONED C17 P- ROW SCHEMA: the retained 29-field C16 snapshot schema
  // (the row prefix and row IDs are the ACTUAL witness identities) PLUS the 6
  // P1.1/P1.3 producer/consumer/publication fields. The field ORDER is frozen.
  function Row(id: string, o: M.C17Obs): string {
    "opd01c9c2c16:" + id +
    "|status=SNAPSHOT" +
    "|ownerBound=" + BoolTag(C5.OwnerOcc(o.p.c9.comp) != 0) +
    "|ownerOcc=" + NatStr(C5.OwnerOcc(o.p.c9.comp)) +
    "|pending=" + BoolTag(C5.PendingStart(o.p.c9.comp)) +
    "|gen=" + NatStr(C5.Generation(o.p.c9.comp)) +
    "|dispOcc=" + NatStr(C5.DisplacedOcc(o.p.c9.comp)) +
    "|phase=" + o.p.c9.phase +
    "|writer=" + o.p.c9.writer +
    "|normWrites=" + NatStr(o.p.c9.normWrites) +
    "|wlog=" + Join(o.p.c9.wlog) +
    "|registered=" + BoolTag(o.p.c9.registered) +
    "|listenersTotal=" + NatStr(o.p.c9.listenersTotal) +
    "|authorityListeners=" + NatStr(o.p.c9.authorityListeners) +
    "|emitted=" + NatStr(o.p.c9.emitted) +
    "|fanoutInvocations=" + NatStr(o.p.c9.fanoutInvocations) +
    "|authorityDeliveries=" + NatStr(o.p.c9.authorityDeliveries) +
    "|approvalSlot=" + NatStr(o.p.c9.approvalSlot) +
    "|approvalWriters=" + NatStr(M11.C11ApprovalWriters(o.p.c9.wlog)) +
    "|executor=" + NatStr(o.p.c9.executor) +
    "|approved=" + ApprovedTag(o) +
    "|resolutions=" + NatStr(o.p.resolutions) +
    "|deniedOutcome=" + ProducerTag(o) +
    "|deniedTool=" + ProducerToolTag(o) +
    "|admit=" + AdmitTag(o) +
    "|settlements=" + NatStr(o.p.settlements) +
    "|settledWriters=" + Join(o.p.settledWlog) +
    "|iterationsStarted=" + NatStr(o.p.c9.emitted) +
    "|dispatchStart=" + NatStr(o.dispatchStart) +
    "|dispatchSend=" + NatStr(o.dispatchSend) +
    "|deniedConsumer=" + ConsumerTag(o) +
    "|deniedCorrelated=" + CorrelatedTag(o) +
    "|deniedIteration=" + NatStr(o.deniedIteration) +
    "|settledBranch=" + o.settledBranch +
    "|settledOcc=" + NatStr(SettledOcc(o)) +
    "|phaseOnlyTerminalWrites=" + NatStr(o.phaseOnlyTerminalWrites)
  }

  method Main() {
    print "OPD01C9C2C17_EXPECTED_ROWS_BEGIN\n";
    print Row("C16_NEG_00_PRE_ACTIVATION", M.Pos00_PreActivation()), "\n";
    print Row("C16_NEG_01_ACTIVATED", M.Pos01_Activated()), "\n";
    print Row("C16_NEG_02_BOUND_A_PRE_APPROVAL", M.Pos02_Bound()), "\n";
    print Row("C16_NEG_03_LIVE_APPROVAL_MINTED", M.Pos03_Minted()), "\n";
    print Row("C16_NEG_04_NO_RESOLVED_CONSUMED", M.Pos04_NoResolved()), "\n";
    print Row("C16_NEG_05_DENIED_OUTCOME", M.Pos05_DeniedOutcome()), "\n";
    print Row("C16_NEG_06_SAME_RUN_CONTINUATION", M.Pos06_Continued()), "\n";
    print Row("C16_NEG_07_TERMINAL_ADMITTED", M.Pos07_Terminal()), "\n";
    print Row("C16_NEG_08_SETTLED", M.Pos08_Settled()), "\n";
    print "OPD01C9C2C17_EXPECTED_ROWS_END\n";
  }
}
