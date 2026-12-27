// ACT-CLINEMM-OPD-01-C9-C2-C12-P-PLUS-SEMANTIC-MUTATION-AND-EXACT-QUALIFICATION-CLOSURE-01
// QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C11 P+ successor
// (`opd01c9c2c11.p-plus-decision-terminal-successor.dfy`, SHA-256
// 6f1a288693c29a9d39eb138c8beddee7454e204b3a2e01f038265a91aeaae1cc).
//
// The C11 model -- and with it the frozen C9 model, C8, C5, C4, C10, C7, C6,
// C3 and their whole transitive closure -- is included BYTE-EXACT via the
// actual include graph and is NEVER edited here. Every inherited invariant
// (C11 L0..L6, C9 L0..L7 and the C8/C5/C4/C10 lemmas below them) remains in
// force.
//
// WHY THIS SUCCESSOR EXISTS (ONE boundary, and nothing else)
//   C11 discharges the executor admission with a SATURATING counter
//   (`executor := 1` under `o.decisionApproved && o.c9.executor == 0`). On that
//   model the "duplicate matching executor admission" mutant (guard dropped) is
//   OBSERVATIONALLY EQUIVALENT: re-assigning 1 to a 1 admits nothing, so no
//   proof obligation and no emitted row can distinguish it. The C12 successor
//   therefore makes the admission counter ADDITIVE
//   (`executor := o.c9.executor + 1`) while RETAINING the real one-admission
//   guard `o.decisionApproved && o.c9.executor == 0`.
//
//   C12 proves:
//     * the changed baseline emits EXACTLY the same P+ trace (C12_L0), and
//     * the one-admission guard STILL admits exactly once (C12_L2).
//   Because the counter is additive, dropping the guard is NO LONGER an
//   equivalence: a second OpExecutorAdmit at the same boundary moves 1 -> 2
//   and C12_L2 fails. That mutant (M3 replacement) is therefore REJECTED at
//   the intended semantic field.
//
// NON-VACUITY: every lemma is proved for the CONCRETE distinct trace symbols
// (`RunOccA` = 11, `ApvOccA` = 1001) inherited from C9. No `assume`, no
// `{:axiom}`, no `verify false`, no weakened inherited invariant.
//
// No new lifecycle, no new production state, no claim of production duplicate
// injection or repair. QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c11.p-plus-decision-terminal-successor.dfy"

module Opd01C9C2C12PPlusExecutorAdmissionSuccessor {

  import M11 = Opd01C9C2C11PPlusSuccessor
  import C5 = Opd01C9C2C5POwnership

  // The SAME two distinct trace-local namespaces, inherited (never re-invented).
  function RunOccA(): nat { M11.RunOccA() }
  function ApvOccA(): nat { M11.ApvOccA() }

  // =====================================================================
  // THE ONE CHANGED BOUNDARY. Every other operation is DELEGATED to the C11
  // successor, so the activation / bind / mint / decision / continuation /
  // terminal / settlement transitions ARE the frozen C11 transitions, not a
  // copy. Only OpExecutorAdmit is re-stated: the real one-admission guard is
  // RETAINED and the admission count is ADDITIVE (not saturating).
  // =====================================================================
  function ApplyC12(o: M11.C11Obs, op: M11.C11Op): M11.C11Obs {
    if op.OpExecutorAdmit? then
      if o.decisionApproved && o.c9.executor == 0 then
        o.(c9 := o.c9.(executor := o.c9.executor + 1))
      else o
    else M11.ApplyC11(o, op)
  }

  // =====================================================================
  // THE BOUNDED P+ TRACE. The first five boundaries are the frozen C11
  // boundaries; Pos05 onward run through the C12 admission boundary.
  // =====================================================================
  function Pos00_PreActivation(): M11.C11Obs { M11.Pos00_PreActivation() }
  function Pos01_Activated(): M11.C11Obs { M11.Pos01_Activated() }
  function Pos02_Bound(): M11.C11Obs { M11.Pos02_Bound() }
  function Pos03_Minted(): M11.C11Obs { M11.Pos03_Minted() }
  function Pos04_Decided(): M11.C11Obs { M11.Pos04_Decided() }
  function Pos05_Admitted(): M11.C11Obs { ApplyC12(Pos04_Decided(), M11.OpExecutorAdmit()) }
  function Pos06_Continued(): M11.C11Obs { ApplyC12(Pos05_Admitted(), M11.OpContinuation()) }
  function Pos07_Terminal(): M11.C11Obs { ApplyC12(Pos06_Continued(), M11.OpTerminal(RunOccA())) }
  function Pos08_Settled(): M11.C11Obs { ApplyC12(Pos07_Terminal(), M11.OpSettle()) }

  // A duplicate executor admission attempt at the SAME admission boundary --
  // the discriminator the additive count makes genuinely observable.
  function Pos_DuplicateExecutor(): M11.C11Obs { ApplyC12(Pos05_Admitted(), M11.OpExecutorAdmit()) }
  // A duplicate settlement attempt on the settled observation.
  function Pos_DuplicateSettlement(): M11.C11Obs { ApplyC12(Pos08_Settled(), M11.OpSettle()) }
  // A FOREIGN terminal occurrence (a superseded run).
  function Pos_ForeignTerminal(): M11.C11Obs { ApplyC12(Pos06_Continued(), M11.OpTerminal(ApvOccA())) }
  // The approval-free refusal control (no live approval slot).
  function Pos_DecisionWithoutLiveApproval(): M11.C11Obs { ApplyC12(Pos02_Bound(), M11.OpDecisionYes()) }

  // =====================================================================
  // C12 SUCCESSOR LEMMAS. No `assume`, no `{:axiom}`, no `verify false`.
  // =====================================================================

  // C12_L0 -- THE CHANGED BASELINE EMITS THE EXACT SAME P+ TRACE. Every one of
  // the nine C11 rows is IDENTICAL under the additive admission count: the
  // retained one-admission guard is satisfied at exactly the point where the
  // saturating counter assigned 1, and `0 + 1 == 1`.
  lemma C12_L0_IdenticalPPlusTraceRows()
    ensures
      Pos00_PreActivation() == M11.Pos00_PreActivation() &&
      Pos01_Activated() == M11.Pos01_Activated() &&
      Pos02_Bound() == M11.Pos02_Bound() &&
      Pos03_Minted() == M11.Pos03_Minted() &&
      Pos04_Decided() == M11.Pos04_Decided() &&
      Pos05_Admitted() == M11.Pos05_Admitted() &&
      Pos06_Continued() == M11.Pos06_Continued() &&
      Pos07_Terminal() == M11.Pos07_Terminal() &&
      Pos08_Settled() == M11.Pos08_Settled() &&
      Pos_DecisionWithoutLiveApproval() == M11.Pos_DecisionWithoutLiveApproval() &&
      Pos_ForeignTerminal() == M11.Pos_ForeignTerminal() &&
      Pos_DuplicateSettlement() == M11.Pos_DuplicateSettlement()
  { }

  // C12_L2 -- THE ADDITIVE COUNTER STILL ADMITS EXACTLY ONCE. The real
  // one-admission guard is retained: an admitted executor exists ONLY after the
  // resolved affirmative decision, the counter moves 0 -> 1, and a DUPLICATE
  // admission at the same boundary admits nothing (1 stays 1, state unchanged).
  // This is the obligation the M3 replacement mutation violates.
  lemma C12_L2_AdditiveAdmissionStillAdmitsExactlyOnce()
    ensures
      var d := Pos04_Decided();
      var a := Pos05_Admitted();
      var dup := Pos_DuplicateExecutor();
      d.c9.executor == 0 &&
      a.c9.executor == 1 &&
      dup.c9.executor == 1 &&
      dup.c9 == a.c9 &&
      dup == a &&
      a.c9.approvalSlot == 0 &&
      C5.OwnerOcc(a.c9.comp) == RunOccA() &&
      a.decisionApproved && a.resolutions == 1
  { }

  // C12_L5 -- THE SETTLEMENT MULTIPLICITY IS CONSERVED BY THE SUCCESSOR. The
  // effective committed settlement is still exactly one and a duplicate
  // settlement is still a strict no-op.
  lemma C12_L5_SettlementMultiplicityConserved()
    ensures
      var t := Pos07_Terminal();
      var s := Pos08_Settled();
      var dup := Pos_DuplicateSettlement();
      t.settlements == 0 &&
      s.settlements == 1 &&
      dup == s &&
      dup.settlements == 1
  { }
}
