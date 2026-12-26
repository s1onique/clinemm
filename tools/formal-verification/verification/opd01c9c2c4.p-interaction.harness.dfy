// ACT-CLINEMM-OPD-01-C9-C2-C4-P-INTERACTION-OWNERSHIP-EXECUTABLE-FORMAL-CLOSURE-01
// P FAMILY: EXECUTABLE CORRESPONDENCE HARNESS + SOURCE-MAPPED PROOF OBLIGATIONS
// (versioned successor over the frozen C10 composed-owner lifecycle; every
// C10/C7/C6/C5/C4/C1/C8/C3 byte is preserved UNTOUCHED).
//
// QUALIFICATION-ONLY. NO production surface, no new dependency.
//
// The compiled oracle executes the SAME verified functions the lemmas below
// prove, and emits one raw `ID|k=v|...` line per declared boundary. The strict
// comparator compares these rows field-by-field against the raw rows emitted by
// the REAL-SEAM witness. No expected state table exists anywhere.

include "opd01c9c2c4.p-interaction.dfy"

module Opd01C9C2C4PHarness {

  import MP = Opd01C9C2C4PInteraction
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  // =====================================================================
  // THE SHARED ACCEPTED RUN A (genuine accepted-owner occurrence).
  // =====================================================================
  function Accepted(r: nat): MP.PObs {
    MP.ApplyP(MP.PInit(), MP.OpActivate(r))
  }

  // =====================================================================
  // CASE P+ : matched bound YES resolves A's actual approval ONCE, valid
  // positive executor admission, same-owner continuation/terminal.
  // =====================================================================
  function PPlus_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintApproval(1)) }
  function PPlus_01(): MP.PObs { MP.ApplyP(PPlus_00(), MP.OpRespond(MP.DYes, 1)) }
  function PPlus_02(): MP.PObs { MP.ApplyP(PPlus_01(), MP.OpTerminal(1)) }

  // =====================================================================
  // CASE P- : matched bound NO resolves the actual denial ONCE, never an
  // affirmative executor admission, no new activation or dispatch.
  // =====================================================================
  function PMinus_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintApproval(1)) }
  function PMinus_01(): MP.PObs { MP.ApplyP(PMinus_00(), MP.OpRespond(MP.DNo, 1)) }

  // =====================================================================
  // CASE Pq : genuine pending question from the real question producer, the
  // text answer resolves it ONCE, accepted owner conserved, no approval
  // resolution, no activation, no direct send.
  // =====================================================================
  function PQ_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintQuestion(1)) }
  function PQ_01(): MP.PObs { MP.ApplyP(PQ_00(), MP.OpRespond(MP.DText, 0)) }

  // =====================================================================
  // CASE Ps-live : stale/foreign bound YES and NO against a NEWER LIVE
  // approval (identity 2) -> no decision, no dispatch, no controller phase
  // publication; the matching CURRENT decision is the positive control.
  // =====================================================================
  function PSL_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintApproval(2)) }
  function PSL_01(): MP.PObs { MP.ApplyP(PSL_00(), MP.OpRespond(MP.DYes, 1)) }
  function PSL_02(): MP.PObs { MP.ApplyP(PSL_01(), MP.OpRespond(MP.DNo, 1)) }
  function PSL_03(): MP.PObs { MP.ApplyP(PSL_02(), MP.OpRespond(MP.DYes, 2)) }

  // =====================================================================
  // CASE Ps-none : replay of the SETTLED bound response with NO live slot ->
  // no phase/sequence/authority/dispatch change and no double settlement.
  // =====================================================================
  function PSN_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintApproval(1)) }
  function PSN_01(): MP.PObs { MP.ApplyP(PSN_00(), MP.OpRespond(MP.DYes, 1)) }
  function PSN_02(): MP.PObs { MP.ApplyP(PSN_01(), MP.OpRespond(MP.DYes, 1)) }

  // =====================================================================
  // CASE Ps-question : a stale BOUND approval cannot settle the genuine
  // pending question; the legitimate CURRENT text answer works.
  // =====================================================================
  function PSQ_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintQuestion(1)) }
  function PSQ_01(): MP.PObs { MP.ApplyP(PSQ_00(), MP.OpRespond(MP.DYes, 1)) }
  function PSQ_02(): MP.PObs { MP.ApplyP(PSQ_01(), MP.OpRespond(MP.DText, 0)) }

  // =====================================================================
  // CASE Pm : MISSING/MALFORMED approval identity (identity 0) with a LIVE
  // slot -> no affirmative decision or dispatch; the legitimate
  // awaiting-approval publication IS reached.
  // =====================================================================
  function PM_00(): MP.PObs { MP.ApplyP(Accepted(1), MP.OpMintApproval(1)) }
  function PM_01(): MP.PObs { MP.ApplyP(PM_00(), MP.OpRespond(MP.DYes, 0)) }

  // =====================================================================
  // ROW EMISSION. One raw `ID|k=v|...` line per declared boundary, in the
  // FROZEN print order the strict comparator validates.
  // `stamp` is MODEL-ONLY DIAGNOSTIC (declared diagnostic-only by the
  // comparator, never compared).
  // =====================================================================
  method EmitRow(id: string, o: MP.PObs) {
    var c := o.comp;
    var run := if c.base.owner.YesRun? then c.base.owner.r else 0;
    var drun := if c.base.displaced.YesRun? then c.base.displaced.r else 0;
    print id,
      "|phase=", MP.TPhaseOf(o.writer),
      "|c8phase=", MP.PH(c.base.phase),
      "|truthful=", MP.TP(c.truthful),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", run,
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", drun,
      "|writer=", o.writer,
      "|seq=", o.seqn,
      "|aSlot=", o.approvalSlot,
      "|aSlotPresent=", o.approvalSlot != 0,
      "|qSlot=", o.questionSlot,
      "|match=", MP.HasMatchP(o, o.approvalSlot) && o.approvalSlot != 0,
      "|approvals=", o.approvals,
      "|denials=", o.denials,
      "|questions=", o.questions,
      "|execPos=", o.execPos,
      "|execNeg=", o.execNeg,
      "|dispatch=", o.dispatch,
      "|eff=", c.effectiveCount,
      "|srcOcc=", MP.SrcProj(c),
      "|cause=", MP.CauseProj(c),
      "|outcome=", o.outcome,
      "|stamp=", c.base.stamp;
    print "\n";
  }

  method Main() {
    EmitRow("P_PLUS_00_A_PENDING", PPlus_00());
    EmitRow("P_PLUS_01_RESPOND_YES", PPlus_01());
    EmitRow("P_PLUS_02_TERMINAL", PPlus_02());
    EmitRow("P_MINUS_00_A_PENDING", PMinus_00());
    EmitRow("P_MINUS_01_RESPOND_NO", PMinus_01());
    EmitRow("P_Q_00_QUESTION_PENDING", PQ_00());
    EmitRow("P_Q_01_TEXT_ANSWER", PQ_01());
    EmitRow("P_SLIVE_00_NEWER_PENDING", PSL_00());
    EmitRow("P_SLIVE_01_STALE_YES", PSL_01());
    EmitRow("P_SLIVE_02_STALE_NO", PSL_02());
    EmitRow("P_SLIVE_03_MATCHING_YES", PSL_03());
    EmitRow("P_SNONE_00_PENDING", PSN_00());
    EmitRow("P_SNONE_01_SETTLED", PSN_01());
    EmitRow("P_SNONE_02_REPLAY_NO_SLOT", PSN_02());
    EmitRow("P_SQUESTION_00_QUESTION_PENDING", PSQ_00());
    EmitRow("P_SQUESTION_01_STALE_BOUND", PSQ_01());
    EmitRow("P_SQUESTION_02_TEXT_ANSWER", PSQ_02());
    EmitRow("P_M_00_APPROVAL_PENDING", PM_00());
    EmitRow("P_M_01_MISSING_IDENTITY", PM_01());
  }
}
