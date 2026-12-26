// ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01
// BOUNDED B1/B2 QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C8 model
// (`opd01c9c2c8.registered-bound-start.dfy`, SHA-256
// 0bd4f920e7d2e673deff54bb0b401d08f19d0afab2ce22466dd9c5aa72f44225).
//
// The frozen C8 model -- and with it C5, C4, C10, C7, C6, C3 and their whole
// transitive closure -- is included BYTE-EXACT and is NEVER edited here. C8's
// L1..L5 lemmas stay in force unchanged.
//
// WHAT C9 CLOSES (the two P1 source-mapping gaps of C8, and nothing else)
// ----------------------------------------------------------------------
// P1a  ORDERED ROSTER / VERSIONED SCHEMA. C8's harness emitted eight rows of
//      which `C8_NC_03_UNREACHED` duplicated the prior state, and its witness
//      emitted two rows with a different vocabulary. C9 models the SAME
//      boundaries the witness actually reaches, with the production vocabulary:
//        - explicit committed PHASE carried by the observation (advanced by the
//          executed transition, never merely inferred from the writer);
//        - the NORMALIZED committed-write ordinal (`normWrites`) and ordered
//          writer log (`wlog`);
//        - an explicit approval-boundary STATUS discriminator derived from the
//          executed state (`NOT_REACHED` when no approval was minted).
// P1b  CALLBACK CARDINALITY. The production registration installs TWO
//      listeners (`SdkSessionLifecycle.subscribeSessionHost` ->
//      `sdkHost.subscribe(options.onSessionEvent)`, wrapped by the task-state
//      shadow wiring, plus the session host's metadata-cache listener) of which
//      EXACTLY ONE carries the authority route into
//      `SdkSessionEventCoordinator.handleSessionEvent`. C8 conflated the fan-out
//      with delivery and incremented `delivered` by 1. C9 keeps THREE distinct
//      observables:
//        `listenersTotal`        registered listeners the fan-out invokes
//        `fanoutInvocations`     ACTUAL invocations of ALL registered listeners
//        `authorityDeliveries`   ACTUAL invocations that reach the production
//                                coordinator callback (role-specific)
//      `authorityListeners` is the number of distinct registered listeners
//      CONFIRMED to carry that route by an actually observed invocation.
//
// SOURCE MAP (checked-out production source at the qualified subject):
//   `SdkController.sessionOptions.onSessionEvent`
//        = (event) => { this.sessionEvents.handleSessionEvent(event).catch(...) }
//   `SdkSessionLifecycle.subscribeSessionHost` -> `sdkHost.subscribe(onSessionEvent)`
//   `SdkSessionEventCoordinator.handleSessionEvent` -- synchronously binds the
//        accepted owner from `payload.event.type == "iteration_start"`
//   `SdkInteractionCoordinator.handleRequestToolApproval` -- mints the genuine
//        approval and commits `awaiting_approval` through the legacy alias
//   `TurnStateTracker.currentWriterId` before any writer-scoped write is the
//        legacy alias `unknown-legacy-writer`.
//
// NON-VACUITY: every lemma is proved for CONCRETE distinct trace symbols
// (`RunOccA` = 11, `ApvOccA` = 1001) and the harness
// `opd01c9c2c9.registered-bound-start-successor.harness.dfy` EXECUTES these
// functions. No `assume`, no `{:axiom}`, no `verify false`, no weakened
// inherited invariant.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c8.registered-bound-start.dfy"


module Opd01C9C2C9RegisteredBoundStartSuccessor {

  import M8 = Opd01C9C2C8RegisteredBoundStart
  import P4 = Opd01C9C2C4PInteraction
  import C5 = Opd01C9C2C5POwnership
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle

  // TWO DISTINCT TRACE-LOCAL NAMESPACES (conserved from C8): the accepted
  // RUNTIME occurrence and the minted APPROVAL-REQUEST identity.
  function RunOccA(): nat { 11 }
  function ApvOccA(): nat { 1001 }

  // SOURCE-MAPPED WRITER IDENTITIES (production facts; see header).
  function WInitAlias(): string { "unknown-legacy-writer" }
  function WReseed(): string { "controller-epoch-transition-reseed" }
  function WInitTask(): string { "task-start-init-task" }
  function WApprovalHandle(): string { "interaction-handle-tool-approval" }
  function WLegacyAlias(): string { "unknown-legacy-writer" }

  // SOURCE-MAPPED REGISTRATION CARDINALITY of the production session transport.
  function ProdListenersTotal(): nat { 2 }
  function ProdAuthorityCallback(): nat { 1 }

  // SOURCE-MAPPED COMMITTED PHASES.
  function PhaseInit(): string { "idle" }
  function PhaseStreaming(): string { "streaming" }
  function PhaseAwaitingApproval(): string { "awaiting_approval" }

  // THE APPROVAL-PUBLICATION WRITER PREDICATE (one publication writer in this
  // bounded alphabet).
  function IsApprovalWriter(w: string): bool { w == WApprovalHandle() }

  function ApprovalWriters(s: seq<string>): nat {
    if |s| == 0 then 0
    else (if IsApprovalWriter(s[0]) then 1 else 0) + ApprovalWriters(s[1..])
  }

  // =====================================================================
  // THE BOUNDED QUALIFICATION-ONLY C9 OBSERVATION STATE.
  //   comp                 the FROZEN composed accepted-owner state (C4.Comp)
  //   approvalSlot         0 = no live pending command approval; n>0 = the
  //                        minted bound approval-request identity index
  //   writer               writer identity of the LAST committed phase write
  //   normWrites           NORMALIZED count of modelled committed writes
  //   phase                the committed phase carried by the observation
  //   registered           the production session-host subscription installed
  //   listenersTotal       registered listeners the fan-out invokes
  //   authorityListeners   registered listeners CONFIRMED on the authority route
  //   emitted              authentic runtime emissions ATTEMPTED
  //   fanoutInvocations    ACTUAL invocations of ALL registered listeners
  //   authorityDeliveries  ACTUAL invocations reaching the coordinator callback
  //   executor             ACTUAL tool-executor invocations (zero: no decision)
  //   wlog                 ORDERED committed writer identities
  // =====================================================================
  datatype C9Obs = C9Obs(
    comp: C4.Comp,
    approvalSlot: nat,
    writer: string,
    normWrites: nat,
    phase: string,
    registered: bool,
    listenersTotal: nat,
    authorityListeners: nat,
    emitted: nat,
    fanoutInvocations: nat,
    authorityDeliveries: nat,
    executor: nat,
    wlog: seq<string>
  )

  function C9Init(): C9Obs {
    C9Obs(P4.PInit().comp, 0, WInitAlias(), 0, PhaseInit(), false, 0, 0, 0, 0, 0, 0, [])
  }

  // The declared composed/transport operation alphabet.
  datatype C9Op =
    | OpActivateInitTask(subscribeEnabled: bool)
    | OpBindStart(runId: nat)
    | OpMintApproval(bound: nat)

  // =====================================================================
  // THE C9 OBSERVATION TRANSITION. Every aggregate is an INDEPENDENT delta
  // computed from the EXECUTED composed operation -- never a phase-derived
  // count and never an expected table.
  // =====================================================================
  function ApplyC9(o: C9Obs, op: C9Op): C9Obs {
    match op
    case OpActivateInitTask(sub) =>
      // The genuine activation route: the epoch reseed commits first, then the
      // trusted activation commits `streaming` with `task-start-init-task`, and
      // the session-host subscription is installed when the host accepts it.
      // The trusted activation SUPERSEDES: pending-start is set, the displaced
      // occurrence is remembered and the generation advances. It creates NO
      // owner, reaches NO approval slot and invokes NO listener.
      var c1 := P4.ComposedTrustedActivation(o.comp, true);
      var committed := c1 != o.comp;
      C9Obs(c1,
            o.approvalSlot,
            if committed then WInitTask() else o.writer,
            o.normWrites + (if committed then 2 else 0),
            if committed then PhaseStreaming() else o.phase,
            if sub then true else o.registered,
            if sub then ProdListenersTotal() else o.listenersTotal,
            if sub then 0 else o.authorityListeners,
            o.emitted,
            o.fanoutInvocations,
            o.authorityDeliveries,
            o.executor,
            o.wlog + (if committed then [WReseed(), WInitTask()] else []))
    case OpBindStart(r) =>
      // The authentic start is EMITTED unconditionally. It is INVOKED on every
      // registered listener (the fan-out), but it reaches the AUTHORITY route
      // only through the production coordinator callback; a bind exists ONLY on
      // a real authority delivery. The bind commits NO phase write.
      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;
      C9Obs(c1,
            o.approvalSlot,
            o.writer,
            o.normWrites,
            o.phase,
            o.registered,
            o.listenersTotal,
            if o.registered then ProdAuthorityCallback() else o.authorityListeners,
            o.emitted + 1,
            o.fanoutInvocations + o.listenersTotal,
            o.authorityDeliveries + (if o.registered then ProdAuthorityCallback() else 0),
            o.executor,
            o.wlog)
    case OpMintApproval(b) =>
      // The genuine approval publication: the ask row is published and
      // `awaiting_approval` commits through the legacy alias writer. It touches
      // NO accepted-owner authority and invokes NO listener.
      C9Obs(o.comp,
            b,
            WLegacyAlias(),
            o.normWrites + 2,
            PhaseAwaitingApproval(),
            o.registered,
            o.listenersTotal,
            o.authorityListeners,
            o.emitted,
            o.fanoutInvocations,
            o.authorityDeliveries,
            o.executor,
            o.wlog + [WApprovalHandle(), WLegacyAlias()])
  }

  // =====================================================================
  // THE BOUNDED POSITIVE (registered) AND NEGATIVE (registration-disabled)
  // TRACES. Both use the IDENTICAL authentic stimulus; they differ ONLY in
  // whether the production subscription was installed.
  // =====================================================================
  function Pos_PreActivation(): C9Obs { C9Init() }
  function Pos_Activated(): C9Obs { ApplyC9(Pos_PreActivation(), OpActivateInitTask(true)) }
  function Pos_Bound(): C9Obs { ApplyC9(Pos_Activated(), OpBindStart(RunOccA())) }
  function Pos_Approved(): C9Obs { ApplyC9(Pos_Bound(), OpMintApproval(ApvOccA())) }
  function Pos_DuplicateDelivery(): C9Obs { ApplyC9(Pos_Bound(), OpBindStart(RunOccA())) }

  function Nc_PreActivation(): C9Obs { C9Init() }
  function Nc_Activated(): C9Obs { ApplyC9(Nc_PreActivation(), OpActivateInitTask(false)) }
  function Nc_Emitted(): C9Obs { ApplyC9(Nc_Activated(), OpBindStart(RunOccA())) }

  // THE EXPLICIT APPROVAL-BOUNDARY STATUS DISCRIMINATOR, derived from the
  // EXECUTED state (never a fabricated duplicate snapshot).
  function ApprovalBoundaryStatus(o: C9Obs): string {
    if o.approvalSlot == 0 then "NOT_REACHED" else "REACHED"
  }
  // =====================================================================
  // C9 SUCCESSOR LEMMAS -- the explicit B1/B2 mapping obligations. No
  // `assume`, no `{:axiom}`, no `verify false`. The frozen C8 L1..L5 remain
  // in force unchanged in the included C8 module.
  // =====================================================================

  // C9_L0 -- REGISTRATION IS THE ONLY DIFFERENCE AT THE ACTIVATION BOUNDARY.
  lemma C9_L0_RegistrationIsTheOnlyDifferenceAtTheActivationBoundary()
    ensures
      var p := Pos_Activated();
      var n := Nc_Activated();
      p.registered && !n.registered &&
      p.listenersTotal == 2 && n.listenersTotal == 0 &&
      p.authorityListeners == 0 && n.authorityListeners == 0 &&
      C5.OwnerOcc(p.comp) == C5.OwnerOcc(n.comp) &&
      C5.PendingStart(p.comp) == C5.PendingStart(n.comp) &&
      C5.Generation(p.comp) == C5.Generation(n.comp) &&
      C5.DisplacedOcc(p.comp) == C5.DisplacedOcc(n.comp) &&
      p.phase == n.phase && p.writer == n.writer &&
      p.normWrites == n.normWrites && p.wlog == n.wlog &&
      p.emitted == n.emitted && p.fanoutInvocations == n.fanoutInvocations &&
      p.authorityDeliveries == n.authorityDeliveries
  { }

  // C9_L1 -- REGISTRATION vs EMISSION vs INVOCATION. A registered authentic
  // emission is ATTEMPTED once, INVOKES every registered listener (the
  // fan-out) and reaches the authority route exactly once.
  lemma C9_L1_RegistrationSeparatesEmissionFromInvocationFanout()
    ensures
      var a := Pos_Activated();
      var b := Pos_Bound();
      b.emitted == a.emitted + 1 &&
      b.emitted == 1 &&
      b.fanoutInvocations == a.fanoutInvocations + a.listenersTotal &&
      b.fanoutInvocations == 2 &&
      b.authorityDeliveries == a.authorityDeliveries + ProdAuthorityCallback() &&
      b.authorityDeliveries == 1 &&
      b.authorityListeners == ProdAuthorityCallback() &&
      b.listenersTotal == 2
  { }

  // C9_L2 -- AUTHORITY-RELEVANT DELIVERY CARDINALITY IS ROLE-SPECIFIC. The
  // fan-out total and the authority delivery count are DISTINCT observables:
  // the non-authority listener is invoked but carries NO authority delivery.
  lemma C9_L2_AuthorityDeliveryCardinalityIsRoleSpecific()
    ensures
      var b := Pos_Bound();
      b.authorityDeliveries < b.fanoutInvocations &&
      b.fanoutInvocations == b.emitted * b.listenersTotal &&
      b.authorityDeliveries == b.emitted * ProdAuthorityCallback() &&
      b.fanoutInvocations - b.authorityDeliveries == 1 &&
      b.authorityListeners == 1
  { }

  // C9_L3 -- A SAME-RUN DUPLICATE AUTHORITY DELIVERY REBINDS NOTHING: the
  // accepted owner occurrence, the generation, the pending-start flag and the
  // committed boundary are ALL conserved; only the delivery counters advance.
  lemma C9_L3_SameRunDuplicateDeliveryDoesNotAdvanceOwnerGeneration()
    ensures
      var b := Pos_Bound();
      var d := Pos_DuplicateDelivery();
      C5.OwnerOcc(b.comp) == RunOccA() &&
      C5.OwnerOcc(d.comp) == C5.OwnerOcc(b.comp) &&
      C5.Generation(d.comp) == C5.Generation(b.comp) &&
      !C5.PendingStart(d.comp) &&
      C5.DisplacedOcc(d.comp) == C5.DisplacedOcc(b.comp) &&
      d.phase == b.phase && d.writer == b.writer &&
      d.normWrites == b.normWrites && d.wlog == b.wlog &&
      d.emitted == b.emitted + 1 &&
      d.fanoutInvocations == b.fanoutInvocations + b.listenersTotal &&
      d.authorityDeliveries == b.authorityDeliveries + ProdAuthorityCallback() &&
      d.authorityDeliveries == 2 &&
      d.fanoutInvocations == 4 &&
      d.authorityListeners == 1 &&
      d.approvalSlot == b.approvalSlot &&
      d.executor == 0
  { }

  // C9_L4 -- ACTIVATION / STREAMING / BIND SEPARATION. The activation boundary
  // commits the reseed and the `streaming` write (NO owner); the bind boundary
  // binds the accepted owner and advances the generation while committing NO
  // phase write at all.
  lemma C9_L4_ActivationStreamingAndBindAreSeparateBoundaries()
    ensures
      var p := Pos_PreActivation();
      var a := Pos_Activated();
      var b := Pos_Bound();
      C5.PendingStart(a.comp) && !C5.PendingStart(p.comp) &&
      C5.OwnerOcc(a.comp) == 0 && C5.OwnerOcc(p.comp) == 0 &&
      C5.Generation(a.comp) == C5.Generation(p.comp) + 1 &&
      a.phase == PhaseStreaming() && a.writer == WInitTask() &&
      a.normWrites == p.normWrites + 2 &&
      |a.wlog| == |p.wlog| + 2 &&
      a.wlog[|p.wlog|] == WReseed() &&
      a.wlog[|p.wlog| + 1] == WInitTask() &&
      a.registered && a.listenersTotal == 2 &&
      a.emitted == 0 && a.fanoutInvocations == 0 && a.authorityDeliveries == 0 &&
      a.approvalSlot == 0 &&
      b.phase == a.phase && b.writer == a.writer &&
      b.normWrites == a.normWrites && b.wlog == a.wlog &&
      C5.OwnerOcc(b.comp) == RunOccA() && !C5.PendingStart(b.comp) &&
      C5.Generation(b.comp) == C5.Generation(a.comp) + 1 &&
      b.approvalSlot == 0
  { }

  // C9_L5 -- THE PRE-APPROVAL BOUNDARY AND THE GENUINE LATER MINT. At the
  // bound row the approval slot is ABSENT, no approval publication writer
  // exists, the accepted owner is ALREADY A and the phase is `streaming`; the
  // genuine approval is minted afterwards from the SAME occurrence, publishes
  // its writers and touches NO accepted-owner authority. No executor exists
  // before any decision.
  lemma C9_L5_PreApprovalObservationAndGenuineLaterMint()
    ensures
      var b := Pos_Bound();
      var m := Pos_Approved();
      RunOccA() != ApvOccA() &&
      b.approvalSlot == 0 &&
      ApprovalWriters(b.wlog) == 0 &&
      ApprovalBoundaryStatus(b) == "NOT_REACHED" &&
      C5.OwnerOcc(b.comp) == RunOccA() &&
      b.phase == PhaseStreaming() &&
      m.approvalSlot == ApvOccA() &&
      ApprovalWriters(m.wlog) == 1 &&
      ApprovalBoundaryStatus(m) == "REACHED" &&
      C5.OwnerOcc(m.comp) == RunOccA() &&
      C5.PendingStart(m.comp) == C5.PendingStart(b.comp) &&
      C5.Generation(m.comp) == C5.Generation(b.comp) &&
      C5.DisplacedOcc(m.comp) == C5.DisplacedOcc(b.comp) &&
      m.phase == PhaseAwaitingApproval() &&
      m.writer == WLegacyAlias() &&
      m.normWrites == b.normWrites + 2 &&
      |m.wlog| == |b.wlog| + 2 &&
      m.wlog[|b.wlog|] == WApprovalHandle() &&
      m.wlog[|b.wlog| + 1] == WLegacyAlias() &&
      m.emitted == b.emitted &&
      m.fanoutInvocations == b.fanoutInvocations &&
      m.authorityDeliveries == b.authorityDeliveries &&
      m.authorityListeners == b.authorityListeners &&
      b.executor == 0 && m.executor == 0
  {
    // the approval-publication writer predicate evaluated on the ACTUAL
    // committed writer log of the executed trace (no assumption, no axiom)
    assert Pos_Approved().wlog == [WReseed(), WInitTask(), WApprovalHandle(), WLegacyAlias()];
    assert Pos_Bound().wlog == [WReseed(), WInitTask()];
    assert IsApprovalWriter(WApprovalHandle());
    assert !IsApprovalWriter(WReseed());
    assert !IsApprovalWriter(WInitTask());
    assert !IsApprovalWriter(WLegacyAlias());
    assert ApprovalWriters(Pos_Approved().wlog) == 1;
    assert ApprovalWriters(Pos_Bound().wlog) == 0;
  }

  // C9_L6 -- ZERO DELIVERY PRESERVES AUTHORITY AND THE COMMITTED BOUNDARY. A
  // genuine emission with NO registered listener is ATTEMPTED, invokes nobody,
  // acquires NO authority and leaves the post-activation boundary identical;
  // the approval boundary is explicitly NOT_REACHED.
  lemma C9_L6_ZeroDeliveryPreservesAuthorityAndCommittedBoundary()
    ensures
      var a := Nc_Activated();
      var e := Nc_Emitted();
      !e.registered && e.listenersTotal == 0 && e.authorityListeners == 0 &&
      e.emitted == a.emitted + 1 && e.emitted == 1 &&
      e.fanoutInvocations == a.fanoutInvocations && e.fanoutInvocations == 0 &&
      e.authorityDeliveries == a.authorityDeliveries && e.authorityDeliveries == 0 &&
      C5.OwnerOcc(a.comp) == 0 &&
      C5.OwnerOcc(e.comp) == C5.OwnerOcc(a.comp) &&
      C5.PendingStart(e.comp) == C5.PendingStart(a.comp) &&
      C5.PendingStart(e.comp) &&
      C5.Generation(e.comp) == C5.Generation(a.comp) &&
      C5.DisplacedOcc(e.comp) == C5.DisplacedOcc(a.comp) &&
      e.phase == a.phase && e.writer == a.writer &&
      e.normWrites == a.normWrites && e.wlog == a.wlog &&
      e.approvalSlot == 0 &&
      ApprovalWriters(e.wlog) == 0 &&
      ApprovalBoundaryStatus(e) == "NOT_REACHED" &&
      e.executor == 0
  { }

  // C9_L7 -- NON-VACUOUS REACHABILITY FOR BOTH TRACES. Every conclusion above
  // is reached on the concrete distinct symbols, and the two traces differ
  // ONLY in registration.
  lemma C9_L7_NonVacuousReachabilityForPositiveAndNegative()
    ensures
      Pos_Activated().registered && !Nc_Activated().registered &&
      C5.OwnerOcc(Pos_Approved().comp) == RunOccA() &&
      Pos_Approved().approvalSlot == ApvOccA() &&
      Pos_Bound().authorityDeliveries == 1 &&
      Pos_Bound().fanoutInvocations == 2 &&
      Pos_DuplicateDelivery().authorityDeliveries == 2 &&
      Nc_Emitted().emitted == 1 &&
      Nc_Emitted().authorityDeliveries == 0 &&
      ApprovalBoundaryStatus(Nc_Emitted()) == "NOT_REACHED" &&
      ApprovalBoundaryStatus(Pos_Approved()) == "REACHED"
  { }
}
