// ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
// EXECUTABLE CORRESPONDENCE HARNESS over the C6 ownership successor.
//
// QUALIFICATION-ONLY. The compiled oracle executes the SAME verified C6
// functions the lemmas prove, and emits one raw `ID|k=v|...` line per declared
// boundary. The strict comparator compares these rows field-by-field against
// the raw rows emitted by the REAL-SEAM witness. No expected state table exists
// anywhere.
//
// ROSTER (frozen after source mapping, before any final run) -- 5 rows per
// trace, 10 rows total:
//   P_PLUS_00_A_BOUND            P_MINUS_00_A_BOUND
//   P_PLUS_01_APPROVAL_PENDING   P_MINUS_01_APPROVAL_PENDING
//   P_PLUS_02_DECISION_CONSUMED  P_MINUS_02_DECISION_CONSUMED
//   P_PLUS_03_EXECUTOR_CONTINUATION P_MINUS_03_EXECUTOR_CONTINUATION
//   P_PLUS_04_TERMINAL_SETTLED   P_MINUS_04_TERMINAL_SETTLED
//
// `wb` and `wlog` are the CORRECTION 1 committed-writer-boundary evidence.
// `dec` and `adm` are the CORRECTION 3 SEPARATED decision / admission evidence.
// `ownerOcc` and `aSlot` are the CORRECTION 2 distinct-namespace evidence.

include "opd01c9c2c6.p-ownership-successor.dfy"


module Opd01C9C2C6PHarness {

  import M6 = Opd01C9C2C6POwnershipSuccessor
  import C5 = Opd01C9C2C5POwnership
  import P4 = Opd01C9C2C4PInteraction
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  function LastWriter(o: M6.C6Obs): string {
    if |o.wlog| == 0 then "none" else o.wlog[|o.wlog|-1]
  }

  function PhaseOf(o: M6.C6Obs): string {
    if |o.wlog| == 0 then "idle" else P4.TPhaseOf(LastWriter(o))
  }

  method EmitRow(id: string, o: M6.C6Obs) {
    var c := o.p.comp;
    print id,
      "|ownerBound=", C5.OwnerRun(c).YesRun?,
      "|ownerOcc=", C5.OwnerOcc(c),
      "|pending=", C5.PendingStart(c),
      "|gen=", C5.Generation(c),
      "|dispBound=", C5.DisplacedRun(c).YesRun?,
      "|dispOcc=", C5.DisplacedOcc(c),
      "|aSlot=", o.p.approvalSlot,
      "|match=", P4.HasMatchP(o.p, M6.ApvOccA()),
      "|slotState=", (if o.p.approvalSlot != 0 then "pending" else "none"),
      "|dec=", M6.DecTag(o.dec),
      "|adm=", o.adm,
      "|phase=", PhaseOf(o),
      "|writer=", LastWriter(o),
      "|wb=", M6.WB(o),
      "|wlog=", (if M6.WLogTag(o) == "" then "none" else M6.WLogTag(o)),
      "|eff=", C5.EffCount(c);
    print "\n";
  }

  method Main() {
    EmitRow("P_PLUS_00_A_BOUND", M6.PPlus_A_Bound());
    EmitRow("P_PLUS_01_APPROVAL_PENDING", M6.PPlus_B_Pending());
    EmitRow("P_PLUS_02_DECISION_CONSUMED", M6.PPlus_C_Decided());
    EmitRow("P_PLUS_03_EXECUTOR_CONTINUATION", M6.PPlus_D_Admitted());
    EmitRow("P_PLUS_04_TERMINAL_SETTLED", M6.PPlus_E_Terminal());
    EmitRow("P_MINUS_00_A_BOUND", M6.PMinus_A_Bound());
    EmitRow("P_MINUS_01_APPROVAL_PENDING", M6.PMinus_B_Pending());
    EmitRow("P_MINUS_02_DECISION_CONSUMED", M6.PMinus_C_Decided());
    EmitRow("P_MINUS_03_EXECUTOR_CONTINUATION", M6.PMinus_D_Admitted());
    EmitRow("P_MINUS_04_TERMINAL_SETTLED", M6.PMinus_E_Terminal());
  }
}
