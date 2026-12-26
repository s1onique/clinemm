// ACT-CLINEMM-OPD-01-C9-C2-C8-REGISTERED-TRANSPORT-AND-BOUND-START-CORRESPONDENCE-01
// BOUNDED B1/B2 QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C5
// ownership model and the FROZEN C4 composed-owner lifecycle.
//
// B1  REGISTERED SESSION TRANSPORT: the production subscription
//     (`sdk-session-lifecycle.ts:739` `subscribeSessionHost` ->
//     `sdkHost.subscribe(options.onSessionEvent)`) is the ONLY way an authentic
//     runtime emission reaches the coordinator callback. This model keeps
//     TRANSPORT PERMISSION and ACTUAL DELIVERY as two distinct observables
//     (`registered` vs `delivered`) and NEVER guesses a callback count from a
//     binding.
// B2  BOUND-START OBSERVATION BEFORE APPROVAL PUBLICATION: at the callback
//     boundary the accepted owner binds from the authentic `iteration_start`
//     while the approval slot is STILL ABSENT; the genuine approval is
//     published only afterwards, from the SAME occurrence.
//
// INCLUDED BYTE-EXACT (never edited here): `opd01c9c2c5.p-ownership.dfy`,
// `opd01c9c2c4.p-interaction.dfy`, `opd01c9c1c10.composed-owner-lifecycle.dfy`
// and their transitive closure.
//
// SOURCE MAP (checked-out production source at the qualified subject):
//   `SdkTaskStartCoordinator.initTask` -> writer `task-start-init-task`, ONE
//     `streaming` commit; the observed route commits the epoch reseed
//     (`controller-epoch-transition-reseed`) BEFORE it. The trusted activation
//     (`notifyTrustedTaskActivation` -> `supersedeAcceptedOwner`) sets
//     pending-start, remembers the displaced occurrence and advances the
//     generation. It creates NO owner.
//   `SdkSessionEventCoordinator.handleSessionEvent` (c8) binds the accepted
//     owner SYNCHRONOUSLY from `payload.event.type == "iteration_start"`
//     (`bindAcceptedOwnerOccurrence(runId)`), clears pending-start, clears the
//     displaced occurrence and advances the generation. A committed streaming
//     write creates NO owner, and the bind commits NO phase write.
//   `SdkInteractionCoordinator.handleRequestToolApproval` publishes the ask row
//     and commits `awaiting_approval` through the legacy alias writer
//     (`unknown-legacy-writer`), AFTER the bound start.
//
// NON-VACUITY: every lemma is proved for CONCRETE distinct trace symbols
// (`RunOccA` = 11, `ApvOccA` = 1001) and the harness
// `opd01c9c2c8.registered-bound-start.harness.dfy` EXECUTES these functions.
// No `assume`, no `{:axiom}`, no `verify false`, no weakened inherited
// invariant.

include "opd01c9c2c5.p-ownership.dfy"


module Opd01C9C2C8RegisteredBoundStart {

  import P4 = Opd01C9C2C4PInteraction
  import C5 = Opd01C9C2C5POwnership
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle

  // TWO DISTINCT TRACE-LOCAL NAMESPACES: the accepted RUNTIME occurrence and
  // the minted APPROVAL-REQUEST identity are different authorities.
  function RunOccA(): nat { 11 }
  function ApvOccA(): nat { 1001 }

  // SOURCE-MAPPED WRITER IDENTITIES (production facts; see header).
  function WNone(): string { "none" }
  function WReseed(): string { "controller-epoch-transition-reseed" }
  function WInitTask(): string { "task-start-init-task" }
  function WApprovalHandle(): string { "interaction-handle-tool-approval" }
  function WLegacyAlias(): string { "unknown-legacy-writer" }

  // =====================================================================
  // THE BOUNDED QUALIFICATION-ONLY OBSERVATION STATE.
  //   comp          the FROZEN composed accepted-owner state (C4.Comp)
  //   approvalSlot  0 = no live pending command approval; n>0 = the minted
  //                 bound approval-request identity index
  //   writer        writer identity of the LAST committed phase write
  //   seqn          NORMALIZED count of modelled committed writes (the REAL raw
  //                 tracker sequence is preserved by the witness, never here)
  //   registered    the production session-host subscription is INSTALLED
  //   emitted       authentic runtime emissions ATTEMPTED
  //   delivered     ACTUAL registered-callback invocations (transport delivery)
  //   wlog          ORDERED committed writer identities
  // =====================================================================
  datatype C8Obs = C8Obs(
    comp: C4.Comp,
    approvalSlot: nat,
    writer: string,
    seqn: nat,
    registered: bool,
    emitted: nat,
    delivered: nat,
    wlog: seq<string>
  )

  function C8Init(reg: bool): C8Obs {
    C8Obs(P4.PInit().comp, 0, WNone(), 0, reg, 0, 0, [])
  }

  // The declared composed/transport operation alphabet.
  datatype C8Op =
    | OpRegister                    // production subscription installed
    | OpActivateInitTask            // genuine initTask: activation + streaming, NO owner
    | OpBindStart(runId: nat)       // authentic `iteration_start` emission
    | OpMintApproval(bound: nat)    // genuine command approval publication

  // =====================================================================
  // THE OBSERVATION TRANSITION. Every aggregate is an INDEPENDENT delta
  // computed from the EXECUTED composed operation -- never a phase-derived
  // count and never an expected table.
  // =====================================================================
  function ApplyC8(o: C8Obs, op: C8Op): C8Obs {
    match op
    case OpRegister =>
      C8Obs(o.comp, o.approvalSlot, o.writer, o.seqn, true, o.emitted, o.delivered, o.wlog)
    case OpActivateInitTask =>
      // The genuine activation boundary. The epoch reseed commits first, then
      // the trusted activation commits `streaming` with `task-start-init-task`.
      // The trusted activation SUPERSEDES: pending-start is set, the displaced
      // occurrence is remembered and the generation advances. It creates NO
      // owner and reaches NO approval slot.
      var c1 := P4.ComposedTrustedActivation(o.comp, true);
      var committed := c1 != o.comp;
      C8Obs(c1, o.approvalSlot,
            (if committed then WInitTask() else o.writer),
            o.seqn + (if committed then 2 else 0),
            o.registered, o.emitted, o.delivered,
            o.wlog + (if committed then [WReseed(), WInitTask()] else []))
    case OpBindStart(r) =>
      // The authentic start is EMITTED unconditionally; it is DELIVERED only to
      // an ACTUALLY REGISTERED listener; a bind exists ONLY on a real delivery.
      // The bind commits NO phase write.
      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;
      C8Obs(c1, o.approvalSlot, o.writer, o.seqn, o.registered,
            o.emitted + 1,
            o.delivered + (if o.registered then 1 else 0),
            o.wlog)
    case OpMintApproval(b) =>
      // The genuine approval publication: the ask row is published and
      // `awaiting_approval` commits through the legacy alias writer. It touches
      // NO accepted-owner authority.
      C8Obs(o.comp, b, WLegacyAlias(), o.seqn + 2, o.registered, o.emitted,
            o.delivered, o.wlog + [WApprovalHandle(), WLegacyAlias()])
  }

  // =====================================================================
  // THE BOUNDED POSITIVE (registered) AND NEGATIVE (registration-disabled)
  // TRACES. Both use the IDENTICAL authentic stimulus; they differ ONLY in
  // whether the production subscription was installed BEFORE activation.
  // =====================================================================
  function Pos_BeforeActivation(): C8Obs { C8Init(true) }
  function Pos_Activated(): C8Obs { ApplyC8(Pos_BeforeActivation(), OpActivateInitTask()) }
  function Pos_Bound(): C8Obs { ApplyC8(Pos_Activated(), OpBindStart(RunOccA())) }
  function Pos_Approved(): C8Obs { ApplyC8(Pos_Bound(), OpMintApproval(ApvOccA())) }

  function Nc_BeforeActivation(): C8Obs { C8Init(false) }
  function Nc_Activated(): C8Obs { ApplyC8(Nc_BeforeActivation(), OpActivateInitTask()) }
  function Nc_Emitted(): C8Obs { ApplyC8(Nc_Activated(), OpBindStart(RunOccA())) }

  // =====================================================================
  // B1/B2 LEMMAS. No `assume`, no `{:axiom}`, no `verify false`.
  // =====================================================================

  // L1 -- TRUSTED ACTIVATION IS SEPARATE FROM THE COMMITTED STREAMING WRITE
  // AND THE STREAMING WRITE CREATES NO OWNER.
  lemma C8_L1_ActivationSetsPendingAndStreamingCreatesNoOwner()
    ensures
      var b := Pos_BeforeActivation();
      var a := Pos_Activated();
      C5.PendingStart(a.comp) &&
      !C5.PendingStart(b.comp) &&
      C5.OwnerOcc(a.comp) == 0 &&
      C5.OwnerOcc(b.comp) == 0 &&
      C5.Generation(a.comp) == C5.Generation(b.comp) + 1 &&
      a.writer == WInitTask() &&
      a.seqn == b.seqn + 2 &&
      |a.wlog| == |b.wlog| + 2 &&
      a.wlog[|b.wlog|] == WReseed() &&
      a.wlog[|b.wlog| + 1] == WInitTask() &&
      a.approvalSlot == 0 &&
      a.emitted == 0 && a.delivered == 0
  { }

  // L2 -- A REGISTERED, SAME-SESSION AUTHENTIC START BINDS A, CLEARS PENDING
  // AND ADVANCES THE GENERATION; IT IS CONFLATED WITH NO APPROVAL PUBLICATION
  // AND COMMITS NO PHASE WRITE.
  lemma C8_L2_RegisteredAuthenticStartBindsAndClearsPending()
    ensures
      var a := Pos_Activated();
      var b := Pos_Bound();
      C5.OwnerOcc(a.comp) == 0 && C5.PendingStart(a.comp) &&
      C5.OwnerOcc(b.comp) == RunOccA() &&
      !C5.PendingStart(b.comp) &&
      C5.Generation(b.comp) == C5.Generation(a.comp) + 1 &&
      b.approvalSlot == 0 &&
      b.emitted == a.emitted + 1 &&
      b.delivered == a.delivered + 1 &&
      b.delivered == 1 &&
      b.wlog == a.wlog &&
      b.writer == a.writer &&
      b.seqn == a.seqn
  { }

  // L3 -- SUPPRESSED REGISTRATION WITH A GENUINE EMISSION AND ZERO DELIVERY
  // CANNOT BIND AND CANNOT ALTER THE POST-ACTIVATION AUTHORITY OR THE COMMITTED
  // BOUNDARY. TRANSPORT PERMISSION AND ACTUAL DELIVERY ARE DISTINCT: the
  // emission IS attempted, delivery is ZERO, and no callback count is guessed
  // from a binding.
  lemma C8_L3_SuppressedRegistrationCannotBindDespiteGenuineEmission()
    ensures
      var a := Nc_Activated();
      var b := Nc_Emitted();
      !a.registered && !b.registered &&
      b.emitted == a.emitted + 1 &&
      b.emitted == 1 &&
      b.delivered == a.delivered &&
      b.delivered == 0 &&
      C5.OwnerOcc(a.comp) == 0 &&
      C5.OwnerOcc(b.comp) == C5.OwnerOcc(a.comp) &&
      C5.PendingStart(b.comp) == C5.PendingStart(a.comp) &&
      C5.PendingStart(b.comp) &&
      C5.Generation(b.comp) == C5.Generation(a.comp) &&
      C5.DisplacedOcc(b.comp) == C5.DisplacedOcc(a.comp) &&
      b.wlog == a.wlog &&
      b.writer == a.writer &&
      b.seqn == a.seqn &&
      b.approvalSlot == a.approvalSlot
  { }

  // L4 -- THE PRE-APPROVAL DISCRIMINATOR AND THE GENUINE LATER APPROVAL
  // ORDERING. At the bound row-00 the approval slot is ABSENT and the accepted
  // owner is ALREADY A; the genuine approval is published afterwards from the
  // SAME occurrence, commits writers, and touches no accepted-owner authority.
  // The approval-request identity and the runtime occurrence are DISTINCT.
  lemma C8_L4_ApprovalIsPublishedOnlyAfterTheBoundStart()
    ensures
      var b := Pos_Bound();
      var m := Pos_Approved();
      RunOccA() != ApvOccA() &&
      b.approvalSlot == 0 &&
      m.approvalSlot == ApvOccA() &&
      C5.OwnerOcc(b.comp) == RunOccA() &&
      C5.OwnerOcc(m.comp) == RunOccA() &&
      C5.PendingStart(m.comp) == C5.PendingStart(b.comp) &&
      C5.Generation(m.comp) == C5.Generation(b.comp) &&
      C5.DisplacedOcc(m.comp) == C5.DisplacedOcc(b.comp) &&
      |m.wlog| == |b.wlog| + 2 &&
      m.wlog[|b.wlog|] == WApprovalHandle() &&
      m.wlog[|b.wlog| + 1] == WLegacyAlias() &&
      m.seqn == b.seqn + 2 &&
      m.writer == WLegacyAlias() &&
      m.emitted == b.emitted &&
      m.delivered == b.delivered
  { }

  // L5 -- THE REGISTRATION-DISABLED ACTIVATION BOUNDARY IS IDENTICAL TO THE
  // REGISTERED ONE: the subscription state is the ONLY difference, so the
  // negative control is not confounded by a different activation.
  lemma C8_L5_RegistrationIsTheOnlyDifferenceAtTheActivationBoundary()
    ensures
      var pa := Pos_Activated();
      var na := Nc_Activated();
      pa.registered && !na.registered &&
      C5.OwnerOcc(pa.comp) == C5.OwnerOcc(na.comp) &&
      C5.PendingStart(pa.comp) == C5.PendingStart(na.comp) &&
      C5.Generation(pa.comp) == C5.Generation(na.comp) &&
      C5.DisplacedOcc(pa.comp) == C5.DisplacedOcc(na.comp) &&
      pa.wlog == na.wlog &&
      pa.writer == na.writer &&
      pa.seqn == na.seqn &&
      pa.emitted == na.emitted &&
      pa.delivered == na.delivered
  { }
}



