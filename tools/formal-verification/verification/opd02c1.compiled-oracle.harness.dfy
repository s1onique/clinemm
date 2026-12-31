// ACT-CLINEMM-OPD-02-C1 (W1b) — COMPILED-ORACLE HARNESS.
//
// WHY THIS FILE EXISTS. The predecessor driver `opd02.formal-verify.ts`
// derived its EXPECTED side from HANDWRITTEN TypeScript restatements
// (`oracleDecide`, `oracleApplied`, ...). That is source evidence, NOT an
// execution of the verified relation. This harness replaces the qualifying
// expected-side provenance: every expected row is COMPUTED BY THE VERIFIED
// MODEL FUNCTIONS themselves, in the model's own compiled JavaScript.
//
// WHAT IS AND IS NOT ALLOWED HERE
// ------------------------------
//   ALLOWED   : model constructors for the typed INPUTS, and serialization of
//               the model's own OUTPUT constructors into closed tokens.
//   FORBIDDEN : copied classification logic, expected constants, canned JSON,
//               any restatement of `Decide`/`DecideTriple`/... .
// There is no `if` on a writer identity, a hold token, a stop reason or a
// fault in this file: every row is literally `Decide(w, h, e)` (or the
// applicable acquisition / selection / decode / phase function) evaluated by
// the compiled verified model.
//
// REPRESENTATION PROJECTIONS (documented, NOT collapsing)
// ------------------------------------------------------
//  P1  The wire keeps the incumbent stagnation CATEGORY: `StagnationRecoveryExhausted`
//      and `StagnationReconnaissanceExhausted` BOTH serialize as
//      `execution_stagnation_exhausted` (Codec.elm encodeCause comment). The
//      semantic distinction is emitted SEPARATELY as the bounded `detail=`
//      field from the model's own `DetailOf`, so the projection never
//      collapses two distinct model outcomes.
//  P2  `HoldToken.HtUnrecognized` stands for ABSENT or out-of-vocabulary; the
//      input key therefore renders as `absent_or_unknown` for both.
//  P3  Out-of-vocabulary wire tokens map to the model's explicit
//      `OOtherOrigin` / `AOtherAuthority` / `ROtherReason` / `WOtherToken`
//      constructors; the input key renders those as `other` / `other_token`.
//
// Build : dafny build --target:js opd02c1.compiled-oracle.harness.dfy -o <out>
// Run   : node <out>.js   (pinned Node v22.22.3)
include "opd02.pause-authority.dfy"

module Opd02C1Harness {
  import opened Opd02PauseAuthority

  // ── serialization of the model's INPUT constructors (the roster binding) ──
  function WriterTag(w: Opd02PauseAuthority.Writer): string {
    match w
    case WControllerCancelTask => "controller-cancel-task"
    case WTaskControlCancelNoActiveSession => "task-control-cancel-no-active-session"
    case WModeCoordinatorModeSwitchResumable => "mode-coordinator-mode-switch-resumable"
    case WTurnCompleteContainmentFailedResumable => "session-event-turn-complete-containment-failed-resumable"
    case WBcbHoldResumable => "session-event-bcb-hold-resumable"
    case WTaskControlResumableAsk => "task-control-resumable-ask"
    case WTurnCompleteInterruptedResumable => "session-event-turn-complete-interrupted-resumable"
    case WOtherToken => "other_token"
  }

  function HoldTokenTag(t: Opd02PauseAuthority.HoldToken): string {
    match t
    case HtSuppressOriginatingCompletion => "suppress_originating_completion"
    case HtUnresolvedContainmentFailure => "unresolved_containment_failure"
    case HtOwnerStillRunning => "owner_still_running"
    case HtHeldObligation => "held_obligation"
    case HtOutstandingAutonomousWork => "outstanding_autonomous_work"
    case HtNone => "none"
    case HtUnrecognized => "absent_or_unknown"
  }

  function StatusTag(s: Opd02PauseAuthority.StatusField): string {
    match s
    case SfAborted => "aborted"
    case SfOtherStatus => "other"
    case SfStatusAbsent => "absent"
  }

  function OutcomeTag(o: Opd02PauseAuthority.OutcomeField): string {
    match o
    case OfApplied => "applied"
    case OfOtherOutcome => "other"
    case OfOutcomeAbsent => "absent"
  }

  function OriginTag(o: Opd02PauseAuthority.Origin): string {
    match o
    case OExplicitAbortRequest => "explicit_abort_request"
    case ORuntimeControlledStop => "runtime_controlled_stop"
    case OOtherOrigin => "other"
    case OOriginAbsent => "absent"
  }

  function AuthorityTag(a: Opd02PauseAuthority.Authority): string {
    match a
    case ATerminalAuthority => "terminal_authority"
    case ABoundedRecoveryLatch => "bounded_recovery_latch"
    case AObservationCapacity => "observation_capacity"
    case ACompletionGate => "completion_gate"
    case ARuntimeHook => "runtime_hook"
    case AOtherAuthority => "other"
    case AAuthorityAbsent => "absent"
  }

  function StopReasonTag(r: Opd02PauseAuthority.StopReason): string {
    match r
    case RStagnationRecoveryExhausted => "execution_stagnation_recovery_exhausted"
    case RStagnationReconnaissanceExhausted => "execution_stagnation_reconnaissance_continuation_exhausted"
    case RStagnationRecoveryUndelivered => "execution_stagnation_recovery_undelivered"
    case ROperatorCancellation => "operator_cancellation"
    case RBoundedRecoveryExhausted => "bounded_recovery_exhausted"
    case RObservationCapacityExhausted => "observation_capacity_exhausted"
    case RCompletionHoldDeadEnd => "completion_hold_dead_end"
    case RTwlCompletionHoldDeadEndDetail => "twl_completion_hold_dead_end:item-1: prerequisite"
    case RTwlWorkPlaneAdmissionDenied => "twl_work_plane_admission_denied"
    case RTwlWorkPlaneAdmissionDeniedDetail => "twl_work_plane_admission_denied:work_plane_admission_denied"
    case RTwlControlPlaneBoundExhausted => "twl_control_plane_bound_exhausted"
    case RTwlControlPlaneBoundNoItem => "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
    case RTwlControlPlaneBoundNoSuccessor => "twl_control_plane_bound_exhausted:no_admissible_successor"
    case ROtherReason => "other"
    case RReasonAbsent => "absent"
  }

  function EvidenceKey(e: Opd02PauseAuthority.EvidenceState): string {
    match e
    case EvidenceIdentityMissing => "identity_missing"
    case EvidenceNone => "none"
    case EvidenceAmbiguous => "ambiguous"
    case EvidenceUnique(a) =>
      "unique(terminalStatus=" + StatusTag(a.status) +
      ",terminalOutcome=" + OutcomeTag(a.outcome) +
      ",abortOrigin=" + OriginTag(a.origin) +
      ",stopAuthority=" + AuthorityTag(a.authority) +
      ",stopReason=" + StopReasonTag(a.reason) + ")"
  }

  // The typed INPUT key of one `Decide` row (the roster binding: the same
  // key the comparator re-derives from the frozen roster inputs).
  function DecideInputKey(w: Opd02PauseAuthority.Writer,
                          h: Opd02PauseAuthority.HoldToken,
                          e: Opd02PauseAuthority.EvidenceState): string {
    "writer=" + WriterTag(w) + ";hold=" + HoldTokenTag(h) + ";ev=" + EvidenceKey(e)
  }

  // ── serialization of the model's OUTPUT constructors ──
  function HoldReasonTag(h: Opd02PauseAuthority.HoldReason): string {
    match h
    case HoldSuppressOriginatingCompletion => "suppress_originating_completion"
    case HoldUnresolvedContainmentFailure => "unresolved_containment_failure"
    case HoldOwnerStillRunning => "owner_still_running"
    case HoldHeldObligation => "held_obligation"
    case HoldOutstandingAutonomousWork => "outstanding_autonomous_work"
    case HoldNone => "none"
    case HoldUnrecognized => "unrecognized"
  }

  function CauseTag(c: Opd02PauseAuthority.PauseCause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case ModeSwitch => "mode_switch"
    case ContainmentHold => "containment_hold"
    case CompletionBarrierHold(h) => "completion_barrier_hold|" + HoldReasonTag(h)
    case StagnationRecoveryExhausted => "execution_stagnation_exhausted"
    case StagnationReconnaissanceExhausted => "execution_stagnation_exhausted"
    case StagnationRecoveryUndelivered => "execution_stagnation_undelivered"
    case BoundedRecoveryExhausted => "bounded_recovery_exhausted"
    case ObservationCapacityExhausted => "observation_capacity_exhausted"
    case CompletionHoldDeadEnd => "completion_hold_dead_end"
    case TwlControlPlaneBoundExhausted => "twl_control_plane_bound_exhausted"
    case TwlWorkPlaneAdmissionDenied => "twl_work_plane_admission_denied"
    case OperatorCancellation => "operator_cancellation"
  }

  function FaultTag(f: Opd02PauseAuthority.PauseIntegrityFault): string {
    match f
    case MissingExpectedOccurrence => "missing_expected_occurrence"
    case NoMatchingAppliedTerminal => "no_matching_applied_terminal"
    case AmbiguousAppliedTerminal => "ambiguous_applied_terminal"
    case UnrecognizedProducerToken => "unrecognized_producer_token"
    case PublicationIdentityMismatch => "publication_identity_mismatch"
    case KernelExecutionFailure => "kernel_execution_failure"
  }

  function Canon(d: Opd02PauseAuthority.PauseDiagnosis): string {
    match d
    case Caused(c) => "caused:" + CauseTag(c)
    case RestoredLegacyInterruptedTask => "restored_legacy_interrupted_task"
    case DiagnosisIntegrityFault(f) => "integrity_fault:" + FaultTag(f)
  }

  function DetailTag(p: Opd02PauseAuthority.PauseDetail): string {
    match p
    case DetailNone => "none"
    case DetailOperator => "operator"
    case DetailModeSwitch => "mode_switch"
    case DetailContainment => "containment"
    case DetailCompletionBarrierHold => "completion_barrier_hold"
    case DetailStagnationRecovery => "stagnation_recovery"
    case DetailStagnationReconnaissance => "stagnation_reconnaissance"
    case DetailStagnationUndelivered => "stagnation_undelivered"
    case DetailBoundedRecovery => "bounded_recovery"
    case DetailObservationCapacity => "observation_capacity"
    case DetailCompletionHoldDeadEnd => "completion_hold_dead_end"
    case DetailTwlWorkPlane => "twl_work_plane"
    case DetailTwlControlPlane => "twl_control_plane"
    case DetailLegacyRestore => "legacy_restore"
    case DetailIntegrityFault => "integrity_fault"
  }

  // ── row emission ──
  // EVERY row below calls the VERIFIED model function. There is no expected
  // constant anywhere in this file.
  method EmitDecide(
    id: string,
    w: Opd02PauseAuthority.Writer,
    h: Opd02PauseAuthority.HoldToken,
    e: Opd02PauseAuthority.EvidenceState
  ) {
    var d := Opd02PauseAuthority.Decide(w, h, e);
    // TAB-separated: the canonical diagnosis itself contains a `|` for the
    // completion-barrier hold reason (`caused:completion_barrier_hold|held_obligation`),
    // so `|` CANNOT be the row delimiter — that would make the row ambiguous.
    print "ROW\t", id, "\t", Canon(d), "\t", DetailTag(Opd02PauseAuthority.DetailOf(d)),
          "\t", DecideInputKey(w, h, e), "\n";
  }

  /** An `EvidenceUnique` applied-evidence value from the closed vocabulary. */
  function Unique(
    st: Opd02PauseAuthority.StatusField,
    ou: Opd02PauseAuthority.OutcomeField,
    or: Opd02PauseAuthority.Origin,
    au: Opd02PauseAuthority.Authority,
    re: Opd02PauseAuthority.StopReason
  ): Opd02PauseAuthority.EvidenceState {
    EvidenceUnique(AppliedEvidence(st, ou, or, au, re))
  }

  // ── ADDITIVE FAMILIES: source-required discriminators for the boundaries
  //    the frozen 42-row roster cannot reach (identity-bound ACQUISITION,
  //    consumer SELECTION, DECODE fail-closed, NON-PAUSE clearing).
  //    Every expected value is again computed by the VERIFIED model itself.

  /** A1 — identity-bound occurrence acquisition (`Resolve`). */
  function AcquireKey(expected: Opd02PauseAuthority.OptOccurrence,
                      snaps: seq<Opd02PauseAuthority.RetainedSnapshot>,
                      s: Opd02PauseAuthority.SessionId): string {
    var e := match expected
             case NoExpectedOccurrence => "no_expected_occurrence"
             case ExpectedOccurrence(o) => "expected_occurrence=" + NatStr(o);
    "expected=" + e + ";session=" + NatStr(s) + ";snaps=" + SnapKey(snaps)
  }

  /** Decimal rendering of the model's `nat` identities (serialization only). */
  function NatStr(n: nat): string
    decreases n
  {
    if n < 10 then Digit(n) else NatStr(n / 10) + Digit(n % 10)
  }

  function Digit(d: nat): string
    requires d < 10
  {
    if d == 0 then "0"
    else if d == 1 then "1"
    else if d == 2 then "2"
    else if d == 3 then "3"
    else if d == 4 then "4"
    else if d == 5 then "5"
    else if d == 6 then "6"
    else if d == 7 then "7"
    else if d == 8 then "8"
    else "9"
  }

  function SnapKey(snaps: seq<Opd02PauseAuthority.RetainedSnapshot>): string
    decreases |snaps|
  {
    if |snaps| == 0 then "[]"
    else if |snaps| == 1 then "[" + OneSnap(snaps[0]) + "]"
    else "[" + OneSnap(snaps[0]) + "," + SnapKeyInner(snaps[1..]) + "]"
  }

  function SnapKeyInner(snaps: seq<Opd02PauseAuthority.RetainedSnapshot>): string
    decreases |snaps|
  {
    if |snaps| == 0 then ""
    else if |snaps| == 1 then OneSnap(snaps[0])
    else OneSnap(snaps[0]) + "," + SnapKeyInner(snaps[1..])
  }

  function OneSnap(s: Opd02PauseAuthority.RetainedSnapshot): string {
    "(session=" + NatStr(s.session) + ",occurrence=" + NatStr(s.occurrence) + ",reason=" +
      StopReasonTag(s.evidence.reason) + ")"
  }

  method EmitResolve(
    id: string,
    w: Opd02PauseAuthority.Writer,
    h: Opd02PauseAuthority.HoldToken,
    expected: Opd02PauseAuthority.OptOccurrence,
    snaps: seq<Opd02PauseAuthority.RetainedSnapshot>,
    s: Opd02PauseAuthority.SessionId
  ) {
    var d := Opd02PauseAuthority.Resolve(w, h, expected, snaps, s);
    print "ROW\t", id, "\t", Canon(d), "\t", DetailTag(Opd02PauseAuthority.DetailOf(d)),
          "\t", "writer=" + WriterTag(w) + ";hold=" + HoldTokenTag(h) + ";" + AcquireKey(expected, snaps, s), "\n";
  }

  /** A2 — consumer-side publication-identity selection (`SelectDiagnosis`). */
  method EmitSelect(
    id: string,
    selectedSeq: Opd02PauseAuthority.SeqNo,
    carrierSeq: Opd02PauseAuthority.SeqNo,
    d: Opd02PauseAuthority.PauseDiagnosis
  ) {
    var out := Opd02PauseAuthority.SelectDiagnosis(selectedSeq, carrierSeq, d);
    print "ROW\t", id, "\t", Canon(out), "\t", DetailTag(Opd02PauseAuthority.DetailOf(out)),
          "\t", "selectedSeq=" + NatStr(selectedSeq) + ";carrierSeq=" + NatStr(carrierSeq) +
                ";carrier=" + Canon(d) + "\n";
  }

  /** A3 — DECODE fail-closed (the kernel never guesses a cause). */
  method EmitDecode(id: string, shape: Opd02PauseAuthority.WireShape) {
    var out := Opd02PauseAuthority.DecodeWire(shape);
    print "ROW\t", id, "\t", Canon(out), "\t", DetailTag(Opd02PauseAuthority.DetailOf(out)),
          "\t", "wire=" + WireTag(shape) + "\n";
  }

  function WireTag(w: Opd02PauseAuthority.WireShape): string {
    match w
    case WireCaused(c) => "caused:" + CauseTag(c)
    case WireRestored => "restored"
    case WireFault(f) => "fault:" + FaultTag(f)
    case WireUnknownShape => "unknown_shape"
    case WireEmptyCauseToken => "empty_cause_token"
  }

  /** A4 — a NON-resumable publication carries NO diagnosis. */
  method EmitCarries(id: string, p: Opd02PauseAuthority.PublishedPhase) {
    var carried := Opd02PauseAuthority.CarriesDiagnosis(p);
    print "ROW\t", id, "\t", if carried then "diagnosis_carried" else "absent",
          "\t", PhaseTag(p), "\t", "published=" + PhaseTag(p) + "\n";
  }

  function PhaseTag(p: Opd02PauseAuthority.PublishedPhase): string {
    match p
    case ActiveOrTerminal => "active_or_terminal"
    case Resumable(_) => "resumable"
  }

  method Main() {
    var HM: Opd02PauseAuthority.EvidenceState := EvidenceIdentityMissing;
    var NONE: Opd02PauseAuthority.EvidenceState := EvidenceNone;
    var AMB: Opd02PauseAuthority.EvidenceState := EvidenceAmbiguous;
    var HU: Opd02PauseAuthority.HoldToken := HtUnrecognized;
    var A_ABORTED: Opd02PauseAuthority.StatusField := SfAborted;
    var A_OTHERST: Opd02PauseAuthority.StatusField := SfOtherStatus;
    var O_APPLIED: Opd02PauseAuthority.OutcomeField := OfApplied;
    var O_OTHEROU: Opd02PauseAuthority.OutcomeField := OfOtherOutcome;
    var R_EXPLICIT: Opd02PauseAuthority.Origin := OExplicitAbortRequest;
    var R_RUNTIME: Opd02PauseAuthority.Origin := ORuntimeControlledStop;
    var R_OTHEROR: Opd02PauseAuthority.Origin := OOtherOrigin;
    var AU_ABSENT: Opd02PauseAuthority.Authority := AAuthorityAbsent;
    var AU_TERM: Opd02PauseAuthority.Authority := ATerminalAuthority;
    var AU_BOUNDED: Opd02PauseAuthority.Authority := ABoundedRecoveryLatch;
    var AU_OBS: Opd02PauseAuthority.Authority := AObservationCapacity;
    var AU_GATE: Opd02PauseAuthority.Authority := ACompletionGate;
    var AU_HOOK: Opd02PauseAuthority.Authority := ARuntimeHook;
    var SR_ABSENT: Opd02PauseAuthority.StopReason := RReasonAbsent;
    var SR_OTHER: Opd02PauseAuthority.StopReason := ROtherReason;
    var SR_RECOVERY: Opd02PauseAuthority.StopReason := RStagnationRecoveryExhausted;
    var SR_RECON: Opd02PauseAuthority.StopReason := RStagnationReconnaissanceExhausted;
    var SR_UNDELIVERED: Opd02PauseAuthority.StopReason := RStagnationRecoveryUndelivered;
    var SR_OPCANCEL: Opd02PauseAuthority.StopReason := ROperatorCancellation;
    var SR_BOUNDED: Opd02PauseAuthority.StopReason := RBoundedRecoveryExhausted;
    var SR_OBS: Opd02PauseAuthority.StopReason := RObservationCapacityExhausted;
    var SR_GATE: Opd02PauseAuthority.StopReason := RCompletionHoldDeadEnd;
    var SR_GATE_DETAIL: Opd02PauseAuthority.StopReason := RTwlCompletionHoldDeadEndDetail;
    var SR_WORKPLANE: Opd02PauseAuthority.StopReason := RTwlWorkPlaneAdmissionDenied;
    var SR_WORKPLANE_DETAIL: Opd02PauseAuthority.StopReason := RTwlWorkPlaneAdmissionDeniedDetail;
    var SR_CONTROL: Opd02PauseAuthority.StopReason := RTwlControlPlaneBoundExhausted;
    var SR_CONTROL_NOITEM: Opd02PauseAuthority.StopReason := RTwlControlPlaneBoundNoItem;
    var SR_CONTROL_NOSUCC: Opd02PauseAuthority.StopReason := RTwlControlPlaneBoundNoSuccessor;

    print "OPD02C1_ROWS_BEGIN\n";

    // ── family 1: explicit operator cancellation (host-owned) ──
    EmitDecide("W4-01-controller-cancel", WControllerCancelTask, HU, HM);
    EmitDecide("W4-02-cancel-no-active-session", WTaskControlCancelNoActiveSession, HU, HM);
    // ── family 2a/2b ──
    EmitDecide("W4-03-mode-switch", WModeCoordinatorModeSwitchResumable, HU, HM);
    EmitDecide("W4-04-legacy-restore", WTaskControlResumableAsk, HU, HM);
    // ── family 3a ──
    EmitDecide("W4-05-containment-hold", WTurnCompleteContainmentFailedResumable, HU, HM);
    // ── family 3b: BCB hold with each canonical hold token ──
    EmitDecide("W4-06-hold-suppress", WBcbHoldResumable, HtSuppressOriginatingCompletion, HM);
    EmitDecide("W4-07-hold-unresolved", WBcbHoldResumable, HtUnresolvedContainmentFailure, HM);
    EmitDecide("W4-08-hold-owner-running", WBcbHoldResumable, HtOwnerStillRunning, HM);
    EmitDecide("W4-09-hold-held-obligation", WBcbHoldResumable, HtHeldObligation, HM);
    EmitDecide("W4-10-hold-outstanding", WBcbHoldResumable, HtOutstandingAutonomousWork, HM);
    EmitDecide("W4-11-hold-none", WBcbHoldResumable, HtNone, HM);
    EmitDecide("W4-12-hold-absent", WBcbHoldResumable, HU, HM);
    EmitDecide("W4-13-hold-unrecognized", WBcbHoldResumable, HU, HM);

    // ── family 4: APPLIED runtime terminals, each admitted tuple ──
    EmitDecide("W4-14-rt-explicit-abort", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_EXPLICIT, AU_ABSENT, SR_ABSENT));
    EmitDecide("W4-15-rt-stagnation-recovery", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_RECOVERY));
    EmitDecide("W4-16-rt-reconnaissance", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_RECON));
    EmitDecide("W4-17-rt-undelivered", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_UNDELIVERED));
    EmitDecide("W4-18-rt-operator-cancellation", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_OPCANCEL));
    EmitDecide("W4-19-rt-bounded-recovery", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_BOUNDED, SR_BOUNDED));
    EmitDecide("W4-20-rt-observation-capacity", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_OBS, SR_OBS));
    EmitDecide("W4-21-rt-completion-gate-typed", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_GATE, SR_GATE));
    EmitDecide("W4-22-rt-completion-gate-prefixed", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_GATE, SR_GATE_DETAIL));
    EmitDecide("W4-23-rt-twl-workplane", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_WORKPLANE));
    EmitDecide("W4-24-rt-twl-workplane-detail", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_WORKPLANE_DETAIL));
    EmitDecide("W4-25-rt-twl-controlplane", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_CONTROL));
    EmitDecide("W4-26-rt-twl-controlplane-noitem", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_CONTROL_NOITEM));
    EmitDecide("W4-27-rt-twl-controlplane-nosuccessor", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_CONTROL_NOSUCC));
    EmitDecide("W4-28-rt-twl-completion-detail", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_GATE_DETAIL));

    // ── family 5/6: adverse evidence states and unadmitted tuples ──
    EmitDecide("W4-29-rt-identity-missing", WTurnCompleteInterruptedResumable, HU, HM);
    EmitDecide("W4-30-rt-no-evidence", WTurnCompleteInterruptedResumable, HU, NONE);
    EmitDecide("W4-31-rt-ambiguous", WTurnCompleteInterruptedResumable, HU, AMB);
    EmitDecide("W4-32-rt-not-applied-outcome", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_OTHEROU, R_RUNTIME, AU_HOOK, SR_WORKPLANE));
    EmitDecide("W4-33-rt-not-aborted-terminal", WTurnCompleteInterruptedResumable, HU,
      Unique(A_OTHERST, O_APPLIED, R_RUNTIME, AU_HOOK, SR_WORKPLANE));
    EmitDecide("W4-34-rt-request-only", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_OTHEROU, R_EXPLICIT, AU_ABSENT, SR_ABSENT));
    EmitDecide("W4-35-rt-wrong-authority", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_BOUNDED, SR_RECOVERY));
    EmitDecide("W4-36-rt-wrong-authority-2", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_OBS, SR_RECOVERY));
    EmitDecide("W4-37-rt-unsupported-token", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_OTHER));
    EmitDecide("W4-38-rt-absent-reason", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_ABSENT));
    EmitDecide("W4-39-rt-wrong-origin", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_OTHEROR, AU_TERM, SR_RECOVERY));
    EmitDecide("W4-40-rt-gate-wrong-reason", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_GATE, SR_WORKPLANE));
    EmitDecide("W4-41-rt-hook-wrong-reason", WTurnCompleteInterruptedResumable, HU,
      Unique(A_ABORTED, O_APPLIED, R_RUNTIME, AU_HOOK, SR_OBS));
    // ── family 6c: an unrecognized producer token ──
    EmitDecide("W4-42-unknown-writer", WOtherToken, HU, HM);

    // ═══════════════════════════════════════════════════════════════════
    // ADDITIVE FAMILIES (source-required discriminators the frozen 42
    // cannot reach). Representation projection P4: a model identity is a
    // `nat`; the host identity is an opaque string. The bijection is the
    // roster's own pair (1 ↔ session s1, 2 ↔ session s2 / occurrence 1 ↔
    // run occ_1). No expected value is written here: every row calls the
    // verified model.
    // ═══════════════════════════════════════════════════════════════════
    var EV_RECOVERY: Opd02PauseAuthority.AppliedEvidence :=
      AppliedEvidence(A_ABORTED, O_APPLIED, R_RUNTIME, AU_TERM, SR_RECOVERY);
    var EV_OBS: Opd02PauseAuthority.AppliedEvidence :=
      AppliedEvidence(A_ABORTED, O_APPLIED, R_RUNTIME, AU_OBS, SR_OBS);
    var S1O1: Opd02PauseAuthority.RetainedSnapshot := RetainedSnapshot(1, 1, EV_RECOVERY);
    var S1O1B: Opd02PauseAuthority.RetainedSnapshot := RetainedSnapshot(1, 1, EV_OBS);
    var S1O2: Opd02PauseAuthority.RetainedSnapshot := RetainedSnapshot(1, 2, EV_OBS);
    var S2O1: Opd02PauseAuthority.RetainedSnapshot := RetainedSnapshot(2, 1, EV_RECOVERY);

    // ── A1: identity-bound occurrence acquisition (`Resolve`) ──
    EmitResolve("A1-01-acq-exact-occurrence-binds", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(1), [S1O1], 1);
    EmitResolve("A1-02-acq-stale-occurrence-never-binds", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(2), [S1O1], 1);
    EmitResolve("A1-03-acq-foreign-session-never-binds", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(1), [S2O1], 1);
    EmitResolve("A1-04-acq-duplicate-retained-ambiguous", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(1), [S1O1, S1O1B], 1);
    EmitResolve("A1-05-acq-expected-not-latest-identity", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(1), [S1O1, S1O2], 1);
    EmitResolve("A1-06-acq-no-expected-occurrence", WTurnCompleteInterruptedResumable, HU,
      NoExpectedOccurrence, [S1O1], 1);
    EmitResolve("A1-07-acq-request-only-no-application", WTurnCompleteInterruptedResumable, HU,
      ExpectedOccurrence(1), [], 1);

    // ── A2: consumer-side publication-identity selection ──
    var D_OPERATOR: Opd02PauseAuthority.PauseDiagnosis :=
      Decide(WControllerCancelTask, HU, HM);
    EmitSelect("A2-01-sel-matching-seq", 5, 5, D_OPERATOR);
    EmitSelect("A2-02-sel-mismatched-seq", 6, 5, D_OPERATOR);

    // ── A3: DECODE fail-closed ──
    EmitDecode("A3-01-dec-unknown-shape", WireUnknownShape);
    EmitDecode("A3-02-dec-empty-cause-token", WireEmptyCauseToken);
    EmitDecode("A3-03-dec-restored-token", WireRestored);

    // ── A4: a NON-resumable publication carries NO diagnosis ──
    EmitCarries("A4-01-published-resumable-carries", Resumable(D_OPERATOR));
    EmitCarries("A4-02-published-terminal-clears", ActiveOrTerminal);
  }
}
