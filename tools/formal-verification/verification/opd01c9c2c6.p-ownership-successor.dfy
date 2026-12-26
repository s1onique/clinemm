// ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
// BOUNDED P+ / P- OWNERSHIP CORRESPONDENCE -- QUALIFICATION-ONLY VERSIONED
// SUCCESSOR over the FROZEN C5 ownership model.
//
// The frozen C5 `opd01c9c2c5.p-ownership.dfy` (SHA-256
// 6ffc24a4424f709c77c457b670ee43ea561475943a00feb54d568e145e3e4e87) and the
// frozen C4 `opd01c9c2c4.p-interaction.dfy` (SHA-256
// 413dff0dd95b8d9810a0f4a0537f4f5f0f27ec67af27e6689b236215b8d3a519) are
// included BYTE-EXACT and are NEVER edited here.
//
// WHY A SUCCESSOR: C5 delivered L1..L6 but ZERO actual ownership comparison
// rows, and three bounded source-mapping defects were established by EXECUTING
// the frozen C4 compiled oracle against production source. Each correction is
// strictly bounded to the P+/P- projections/relations and PRESERVES L1..L6
// inside their stated premises.
//
// CORRECTION 1 -- C5-L4 DERIVED THE SEQUENCE FROM STATE INEQUALITY.
//   Frozen C4 `RespondP` computes `w1 := ComposedStreaming(o.comp, true) != o.comp`
//   and advances `seqn` only when the composed state CHANGED. Executed frozen
//   oracle: `P_PLUS_01_RESPOND_YES` reports seq=3 from seq=2, i.e. ONE
//   increment. PRODUCTION `TurnStateTracker.setWithWriter` advances the
//   sequence on EVERY invocation, even when the semantic phase is unchanged,
//   and `SdkController.performCanonicalTurnStart` (S2) ALWAYS commits
//   `streaming` with writer `controller-ask-response` BEFORE
//   `SdkFollowupCoordinator.askResponse` settles the approval (S3(a), ONE
//   further write). So a matched bound response commits TWO writer boundaries,
//   not one.
//   => C6 counts COMMITTED WRITER BOUNDARIES independently (`wlog`, ordered
//      writer identities) and never equates state equality with no
//      publication. The global RAW tracker sequence is preserved by the REAL
//      witness and NORMALIZED via the ordered actual writes (list position),
//      not predicted. Covered for BOTH YES and NO.
//
// CORRECTION 2 -- C5-L6 USED ONE NUMERIC SYMBOL FOR RUN AND APPROVAL IDENTITY.
//   `approvalSlot` (the minted approval-REQUEST identity) and `comp.base.owner`
//   (the accepted RUNTIME owner occurrence bound from the runtime's own
//   independent start publication) are DISTINCT authorities. C6 draws them
//   from two trace-local namespaces with DELIBERATELY DISTINCT VALUES
//   (`RunOccA` = 11, `ApvOccA` = 1001). Matching binds the approval identity
//   ONLY; the terminal/run owner is checked independently.
//
// CORRECTION 3 -- C5-L1 CONFLATED DECISION AND EXECUTOR ADMISSION.
//   Frozen `ResolveToolApprovalP` increments `approvals`/`execPos` (and
//   `execNeg`) inside the SAME step as the consumed decision. Executed frozen
//   oracle: `P_MINUS_01_RESPOND_NO` reports execNeg=1, a SYNTHETIC negative
//   executor count the real seam cannot produce (a denial admits ZERO executor
//   invocations). C6 separates the DECISION boundary (`dec`) from the actual
//   subsequent ADMISSION/CONTINUATION boundary (`adm`) and records NO
//   synthetic negative executor count. A matched NO cannot create admission.
//
// NON-VACUITY: every lemma below is proved for CONCRETE distinct trace symbols
// (`RunOccA`=11, `ApvOccA`=1001) and the harness
// `opd01c9c2c6.p-ownership.harness.dfy` EXECUTES the same functions. No
// `assume`, no `{:axiom}`, no `verify false`, no weakened inherited invariant.

include "opd01c9c2c5.p-ownership.dfy"


module Opd01C9C2C6POwnershipSuccessor {

  import C5 = Opd01C9C2C5POwnership
  import P4 = Opd01C9C2C4PInteraction
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  // CORRECTION 2 -- TWO DISTINCT TRACE-LOCAL NAMESPACES.
  function RunOccA(): nat { 11 }
  function ApvOccA(): nat { 1001 }

  // THE SEPARATED DECISION ALPHABET (CORRECTION 3).
  datatype C6Decision = DecNone | DecYes | DecNo

  function DecTag(d: C6Decision): string {
    match d
    case DecNone => "none"
    case DecYes => "yes"
    case DecNo => "no"
  }

  // THE C6 OBSERVATION.
  //   p        the FROZEN C4 interaction observation (unmodified)
  //   wlog     ORDERED committed writer identities -- ONE entry per ACTUAL
  //            production phase write that committed. The list POSITION is the
  //            NORMALIZED sequence; the REAL raw tracker sequence is preserved
  //            by the witness, never predicted here. (CORRECTION 1)
  //   dec      the CONSUMED decision polarity, SEPARATE from admission.
  //   admitted whether the post-decision admission/continuation boundary ran
  //   adm      the ACTUAL positive executor admission count. (CORRECTION 3)
  datatype C6Obs = C6Obs(
    p: P4.PObs,
    wlog: seq<string>,
    dec: C6Decision,
    admitted: bool,
    adm: nat
  )

  function C6Init(): C6Obs { C6Obs(P4.PInit(), [], DecNone, false, 0) }

  // The committed writer boundary count: INDEPENDENT of any phase comparison.
  function WB(o: C6Obs): nat { |o.wlog| }

  function Join(s: seq<string>): string {
    if |s| == 0 then ""
    else if |s| == 1 then s[0]
    else s[0] + "," + Join(s[1..])
  }

  // The ordered writer identities as one comparable comma-joined string.
  function WLogTag(o: C6Obs): string { Join(o.wlog) }

  // CORRECTION 1 -- the ACTUAL committed writer boundaries per operation,
  // source-mapped from the checked-out production bytes:
  //   S2 `performCanonicalTurnStart` ALWAYS commits `streaming` with writer
  //      `controller-ask-response` before the follow-up coordinator runs; the
  //      write is UNCONDITIONAL and does NOT depend on the semantic phase
  //      changing (production `TurnStateTracker.setWithWriter` always advances
  //      the sequence).
  //   S3(a) a MATCHED bound decision commits the settlement write
  //      (`interaction-resolve-tool-approval-yes-no`).
  //   S1 a bound decision with NO matching live slot is REFUSED at controller
  //      entry BEFORE `performCanonicalTurnStart` -> ZERO committed writes.
  function MatchedBoundDecision(o: C6Obs, d: P4.PDecision, id: nat): bool {
    P4.IsBoundP(d, id) && P4.HasMatchP(o.p, id)
  }

  function RefusedAtEntry(o: C6Obs, d: P4.PDecision, id: nat): bool {
    P4.IsBoundP(d, id) && !P4.HasMatchP(o.p, id)
  }

  // S1/S2/S3(a) respond branch of the C6 transition.
  function RespondC6(o: C6Obs, d: P4.PDecision, id: nat): C6Obs {
    if MatchedBoundDecision(o, d, id) then
      // S2 (unconditional `streaming` write) THEN S3(a) settlement write:
      // TWO committed writer boundaries, INDEPENDENT of whether the composed
      // state changed. The DECISION is recorded here; NO admission yet.
      C6Obs(P4.ApplyP(o.p, P4.OpRespond(d, id)),
            o.wlog + [P4.WAskResponse(), P4.WApprovalYesNo()],
            if d == P4.DYes then DecYes else DecNo,
            false,
            o.adm)
    else if RefusedAtEntry(o, d, id) then
      // S1: refused BEFORE any write. No decision, no boundary.
      C6Obs(P4.ApplyP(o.p, P4.OpRespond(d, id)), o.wlog, o.dec, false, o.adm)
    else
      // out of the bounded P+/P- scope (text/non-bound paths): inherited
      C6Obs(P4.ApplyP(o.p, P4.OpRespond(d, id)), o.wlog, o.dec, false, o.adm)
  }

  // THE C6 OBSERVATION TRANSITION (delegates EVERY frozen step to C4).
  function StepC6(o: C6Obs, op: P4.POp): C6Obs {
    if op.OpActivate? then
      // trusted activation + bind: ONE committed `streaming` assertion
      // (`task-start-init-task`).
      C6Obs(P4.ApplyP(o.p, op), o.wlog + [P4.WInitTask()], o.dec, false, o.adm)
    else if op.OpMintApproval? then
      // the coordinator publishes the actionable ask row and commits
      // `awaiting_approval` via the LEGACY ALIAS writer (no writerId passed).
      C6Obs(P4.ApplyP(o.p, op), o.wlog + [P4.WLegacyAlias()], o.dec, false, o.adm)
    else if op.OpMintQuestion? then
      C6Obs(P4.ApplyP(o.p, op), o.wlog + [P4.WAskQuestionHandle()], o.dec, false, o.adm)
    else if op.OpRespond? then
      RespondC6(o, op.decision, op.identity)
    else
      var p2 := P4.ApplyP(o.p, op);
      if p2.comp.effectiveCount > o.p.comp.effectiveCount then
        // the terminal settles EFFECTIVELY ONCE -> ONE committed terminal write
        C6Obs(p2, o.wlog + [P4.WTerminal()], o.dec, false, o.adm)
      else
        // rejected / straggler: total no-op, ZERO committed writes
        C6Obs(p2, o.wlog, o.dec, false, o.adm)
  }

  // CORRECTION 3 -- THE SEPARATE ADMISSION / CONTINUATION BOUNDARY.
  // Runs AFTER the decision. A consumed YES admits the executor EXACTLY ONCE;
  // a consumed NO admits NOTHING and can NEVER create positive admission.
  function AdmitC6(o: C6Obs): C6Obs {
    if o.dec == DecYes && !o.admitted then
      C6Obs(o.p, o.wlog, o.dec, true, o.adm + 1)
    else
      o
  }

  // THE BOUNDED P+ TRACE (matched bound YES) AND P- TRACE (matched bound NO).
  function PPlus_A_Bound(): C6Obs { StepC6(C6Init(), P4.OpActivate(RunOccA())) }
  function PPlus_B_Pending(): C6Obs { StepC6(PPlus_A_Bound(), P4.OpMintApproval(ApvOccA())) }
  function PPlus_C_Decided(): C6Obs { StepC6(PPlus_B_Pending(), P4.OpRespond(P4.DYes, ApvOccA())) }
  function PPlus_D_Admitted(): C6Obs { AdmitC6(PPlus_C_Decided()) }
  function PPlus_E_Terminal(): C6Obs { StepC6(PPlus_D_Admitted(), P4.OpTerminal(RunOccA())) }

  function PMinus_A_Bound(): C6Obs { StepC6(C6Init(), P4.OpActivate(RunOccA())) }
  function PMinus_B_Pending(): C6Obs { StepC6(PMinus_A_Bound(), P4.OpMintApproval(ApvOccA())) }
  function PMinus_C_Decided(): C6Obs { StepC6(PMinus_B_Pending(), P4.OpRespond(P4.DNo, ApvOccA())) }
  function PMinus_D_Admitted(): C6Obs { AdmitC6(PMinus_C_Decided()) }
  function PMinus_E_Terminal(): C6Obs { StepC6(PMinus_D_Admitted(), P4.OpTerminal(RunOccA())) }

  lemma C6_L1_MatchedYesSeparatesDecisionFromAdmission()
    ensures
      var d := PPlus_C_Decided();
      var a := PPlus_D_Admitted();
      d.dec == DecYes && d.adm == 0 && !d.admitted &&
      a.dec == DecYes && a.adm == 1 && a.admitted &&
      a.dec == d.dec
  { }

  lemma C6_L2_MatchedNoCreatesNoPositiveAdmission()
    ensures
      var d := PMinus_C_Decided();
      var a := PMinus_D_Admitted();
      d.dec == DecNo && d.adm == 0 && !d.admitted &&
      a.adm == 0 && !a.admitted && a.dec == DecNo
  { }

  lemma C6_L3_MatchedDecisionCommitsTwoWriterBoundariesIndependentOfPhaseChange()
    ensures
      WB(PPlus_B_Pending()) == 2 &&
      WB(PPlus_C_Decided()) == WB(PPlus_B_Pending()) + 2 &&
      PPlus_C_Decided().wlog[WB(PPlus_B_Pending())] == P4.WAskResponse() &&
      WB(PMinus_C_Decided()) == WB(PMinus_B_Pending()) + 2 &&
      PMinus_C_Decided().wlog[WB(PMinus_B_Pending())] == P4.WAskResponse()
  { }

  lemma C6_L4_DistinctNamespacesBindIndependently()
    ensures
      RunOccA() != ApvOccA() &&
      C5.OwnerOcc(PPlus_B_Pending().p.comp) == RunOccA() &&
      PPlus_B_Pending().p.approvalSlot == ApvOccA() &&
      P4.HasMatchP(PPlus_B_Pending().p, ApvOccA()) &&
      !P4.HasMatchP(PPlus_B_Pending().p, RunOccA()) &&
      C5.OwnerOcc(PMinus_B_Pending().p.comp) == RunOccA() &&
      PMinus_B_Pending().p.approvalSlot == ApvOccA() &&
      P4.HasMatchP(PMinus_B_Pending().p, ApvOccA()) &&
      !P4.HasMatchP(PMinus_B_Pending().p, RunOccA())
  { }

  lemma C6_L5_ConsumedDecisionAndAdmissionConserveAcceptedOwner()
    ensures
      var b := PPlus_B_Pending();
      var d := PPlus_C_Decided();
      var a := PPlus_D_Admitted();
      var t := PPlus_E_Terminal();
      C5.OwnerOcc(d.p.comp) == C5.OwnerOcc(b.p.comp) &&
      C5.OwnerOcc(a.p.comp) == C5.OwnerOcc(b.p.comp) &&
      C5.OwnerOcc(t.p.comp) == C5.OwnerOcc(b.p.comp) &&
      C5.PendingStart(d.p.comp) == C5.PendingStart(b.p.comp) &&
      C5.PendingStart(a.p.comp) == C5.PendingStart(b.p.comp) &&
      C5.Generation(d.p.comp) == C5.Generation(b.p.comp) &&
      C5.Generation(a.p.comp) == C5.Generation(b.p.comp) &&
      C5.DisplacedRun(d.p.comp) == C5.DisplacedRun(b.p.comp) &&
      C5.DisplacedRun(a.p.comp) == C5.DisplacedRun(b.p.comp) &&
      C5.OwnerOcc(PMinus_C_Decided().p.comp) == C5.OwnerOcc(PMinus_B_Pending().p.comp) &&
      C5.Generation(PMinus_C_Decided().p.comp) == C5.Generation(PMinus_B_Pending().p.comp) &&
      C5.PendingStart(PMinus_D_Admitted().p.comp) == C5.PendingStart(PMinus_B_Pending().p.comp) &&
      C5.DisplacedRun(PMinus_D_Admitted().p.comp) == C5.DisplacedRun(PMinus_B_Pending().p.comp)
  { }

  lemma C6_L6_SameOwnerTerminalSettlesOnce()
    ensures
      var a := PPlus_D_Admitted();
      var t := PPlus_E_Terminal();
      C5.EffCount(t.p.comp) == C5.EffCount(a.p.comp) + 1 &&
      C5.OwnerOcc(t.p.comp) == C5.OwnerOcc(a.p.comp) &&
      WB(t) == WB(a) + 1 &&
      t.wlog[WB(a)] == P4.WTerminal() &&
      C5.EffCount(PMinus_E_Terminal().p.comp) == C5.EffCount(PMinus_D_Admitted().p.comp) + 1 &&
      C5.OwnerOcc(PMinus_E_Terminal().p.comp) == RunOccA()
  { }

  lemma C6_L7_WrongOccurrenceTerminalCannotAcquireAuthority(r: nat)
    requires r != RunOccA()
    ensures
      var a := PPlus_D_Admitted();
      var t := StepC6(a, P4.OpTerminal(r));
      C5.EffCount(t.p.comp) == C5.EffCount(a.p.comp) &&
      WB(t) == WB(a) &&
      C5.OwnerOcc(t.p.comp) == RunOccA() &&
      C5.Generation(t.p.comp) == C5.Generation(a.p.comp)
  { }
}
