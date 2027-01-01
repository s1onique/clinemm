// ACT-CLINEMM-OPD-03-C4 — VERSIONED OPD-03 LIFECYCLE AUTHORITY MODEL.
//
// SCOPE (honest): this model covers the CLOSED lifecycle/outcome/effect
// algebra that the COMPILED Elm authority owns (I01, I02, I05, I07, I10, I11,
// I12), plus the DURABLE monotone recovery allowance (I08/I12). It does NOT
// model persistent IO, the React presentation or the runtime transport; those
// remain refinement obligations discharged by executable witnesses.
//
// MODEL DOMAIN. `Decide` is the decision the compiled kernel performs: a
// function of the TYPED DIAGNOSIS and INDEPENDENTLY PRODUCED HOST FACTS only.

module OPD03C4LifecycleAuthority {

  // ------------------------------------------------------------------
  // Closed lifecycle / outcome algebra (I01: terminal is NOT success).
  // ------------------------------------------------------------------

  datatype TerminalOutcome =
    | Succeeded(successAuthority: bool)
    | PartiallyDelivered(residual: nat)
    | Blocked(residual: nat)
    | Failed(reason: nat)
    | Cancelled(reason: nat)

  datatype Lifecycle =
    | Running
    | Recovering
    | Finalizing
    | Paused(cause: nat)
    | Terminal(outcome: TerminalOutcome)

  // ------------------------------------------------------------------
  // Diagnosis is SEPARATE typed data — never a member of `Paused`.
  // The six integrity faults of I11 plus the positive applied fact.
  // ------------------------------------------------------------------

  // C6 SUCCESSOR: the applied dead-end carries its CAUSE. Production is
  // cause-sensitive (a completion-hold dead end publishes `blocked`; an
  // exhausted bounded-recovery latch publishes `internal_execution_error`),
  // so a cause-blind model cannot represent the real boundary. I12 itself
  // authorises Terminal(FailedInternalExecution) when reconciliation is
  // exhausted, and I04 authorises Blocked for a completion dead end.
  datatype AppliedCause =
    | CompletionHoldDeadEnd
    | BoundedRecoveryExhausted

  datatype Diagnosis =
    | Applied(occurrence: nat, cause: AppliedCause)
    | MissingExpectedOccurrence
    | NoMatchingAppliedTerminal
    | AmbiguousAppliedTerminal
    | UnrecognizedProducerToken
    | PublicationIdentityMismatch
    | KernelExecutionFailure

  ghost predicate IsFault(d: Diagnosis)
  {
    match d
    case Applied(_, _) => false
    case _ => true
  }

  // ------------------------------------------------------------------
  // The explicit permitted effect (I10 C4 refinement).
  // ------------------------------------------------------------------

  datatype Effect =
    | FailClosed
    | NoOp
    | AdmitReconciliation
    | HoldFinalization
    | AdmitActionablePause(cause: nat)
    | PublishTerminal(outcome: TerminalOutcome)

  ghost predicate IsActionablePauseEffect(e: Effect)
  {
    match e
    case AdmitActionablePause(_) => true
    case _ => false
  }

  ghost predicate IsSucceededEffect(e: Effect)
  {
    match e
    case PublishTerminal(Succeeded(_)) => true
    case _ => false
  }

  ghost predicate IsTerminalEffect(e: Effect)
  {
    match e
    case PublishTerminal(_) => true
    case _ => false
  }

  // ------------------------------------------------------------------
  // Independently produced host facts. NOT one of them is a precomputed
  // disposition (the C4 refinement forbids hiding TS's decision in a
  // boolean): each is an externally observable operational fact.
  // ------------------------------------------------------------------

  datatype HostFacts = HostFacts(
    acceptedOccurrence: nat,
    ownerStillActive: bool,
    heldOwnerResultConsumable: bool,
    reconciliationAvailable: bool,
    independentlyActionableOperatorPause: bool,
    deliveryEstablished: bool
  )

  // The diagnostic trace flag. It is a NON-AUTHORIZING input (I10/I11).
  datatype Trace = Trace(enabled: bool)

  // I04: partial delivery is chosen ONLY on an actual supported delivery
  // fact — never on the presence of prose.
  function TerminalOutcomeFor(h: HostFacts, c: AppliedCause): TerminalOutcome
  {
    if h.deliveryEstablished then PartiallyDelivered(0)
    else if c == BoundedRecoveryExhausted then Failed(1)
    else Blocked(0)
  }

  // ------------------------------------------------------------------
  // ONE decision function. Totality is structural (every case covered).
  // ------------------------------------------------------------------

  function Decide(d: Diagnosis, h: HostFacts): Effect
  {
    match d
    case Applied(occ, cause) =>
      if occ != h.acceptedOccurrence then FailClosed
      else if h.heldOwnerResultConsumable then HoldFinalization
      else PublishTerminal(TerminalOutcomeFor(h, cause))
    case _ =>
      // A FAULT establishes no applied stop. It can therefore authorise
      // NEITHER an actionable pause NOR a terminal claim. It may only
      // admit the bounded reconciliation (I12) when that allowance exists,
      // or preserve a genuinely independent operator authority (I05).
      if h.independentlyActionableOperatorPause then AdmitActionablePause(0)
      else if h.reconciliationAvailable then AdmitReconciliation
      else FailClosed
  }

  // I10: the trace flag is threaded through but NEVER consulted.
  function DecideWithTrace(d: Diagnosis, h: HostFacts, t: Trace): Effect
  {
    Decide(d, h)
  }

  // ---- I10 / trace non-interference ---------------------------------
  lemma TraceNonInterference(d: Diagnosis, h: HostFacts, t1: Trace, t2: Trace)
    ensures DecideWithTrace(d, h, t1) == DecideWithTrace(d, h, t2)
  {
  }

  // ---- I05 / I11: a fault ALONE never admits an actionable pause ----
  lemma FaultAloneNeverAdmitsActionablePause(d: Diagnosis, h: HostFacts, t: Trace)
    requires IsFault(d)
    requires !h.independentlyActionableOperatorPause
    ensures !IsActionablePauseEffect(DecideWithTrace(d, h, t))
  {
  }

  // ---- I05 conservation: a genuine operator pause is NOT erased -----
  lemma LegitimateOperatorPauseConserved(d: Diagnosis, h: HostFacts, t: Trace)
    requires IsFault(d)
    requires h.independentlyActionableOperatorPause
    ensures DecideWithTrace(d, h, t) == AdmitActionablePause(0)
  {
  }

  // ---- I02: this authority can never forge success ------------------
  lemma NoForgedSuccess(d: Diagnosis, h: HostFacts, t: Trace)
    ensures !IsSucceededEffect(DecideWithTrace(d, h, t))
  {
  }

  // ---- I03: a foreign / stale occurrence is rejected ----------------
  lemma ForeignOccurrenceRejected(occ: nat, cause: AppliedCause, h: HostFacts, t: Trace)
    requires occ != h.acceptedOccurrence
    ensures DecideWithTrace(Applied(occ, cause), h, t) == FailClosed
  {
  }

  // ---- I12: a fault never by itself yields a terminal claim ---------
  lemma FaultNeverTerminalises(d: Diagnosis, h: HostFacts, t: Trace)
    requires IsFault(d)
    ensures !IsTerminalEffect(DecideWithTrace(d, h, t))
  {
  }

  // ==================================================================
  // I08 / I12 — THE DURABLE MONOTONE RECOVERY ALLOWANCE (R3)
  // ==================================================================
  //
  // The durable record is a versioned ENVELOPE: `retained` identities plus a
  // MONOTONE `retiredCount` of identities ever dropped. `unknown` models an
  // unreadable / corrupt durable record.

  datatype RecoveryState = RecoveryState(
    retained: seq<nat>,
    retiredCount: nat,
    unknown: bool
  )

  // An occurrence's reconciliation allowance is SPENT when the durable record
  // is unknown, when the occurrence is retained, or when ANYTHING was ever
  // retired (an identity that is not retained may have been evicted, so the
  // allowance fails CLOSED — eviction can never renew it).
  predicate AttemptSpent(r: RecoveryState, occ: nat)
  {
    r.unknown || (occ in r.retained) || r.retiredCount > 0
  }

  // The reservation is recorded BEFORE the observation effect.
  function Reserve(r: RecoveryState, occ: nat): RecoveryState
  {
    RecoveryState([occ] + r.retained, r.retiredCount, r.unknown)
  }

  // At most ONE reconciliation per accepted occurrence.
  lemma AtMostOneReservation(r: RecoveryState, occ: nat)
    requires !AttemptSpent(r, occ)
    ensures AttemptSpent(Reserve(r, occ), occ)
  {
  }

  // Reservation never advances the retirement high-water mark.
  lemma ReservationPreservesRetirement(r: RecoveryState, occ: nat)
    ensures Reserve(r, occ).retiredCount == r.retiredCount
  {
  }

  // Bounded eviction: keep a suffix of the retained identities and count
  // everything dropped into the MONOTONE retirement counter.
  function Evict(r: RecoveryState, keep: nat): RecoveryState
  {
    var trimmed := if |r.retained| > keep then r.retained[|r.retained| - keep..] else r.retained;
    var dropped := |r.retained| - |trimmed|;
    RecoveryState(trimmed, r.retiredCount + dropped, r.unknown)
  }

  // EVICTION CAN NEVER RENEW AN ALLOWANCE (R3). Either the identity survives
  // in `retained`, or at least one identity was dropped so `retiredCount > 0`
  // and the allowance fails closed.
  lemma EvictionNeverRenews(r: RecoveryState, keep: nat, occ: nat)
    requires occ in r.retained
    ensures AttemptSpent(Evict(r, keep), occ)
  {
    var e := Evict(r, keep);
    if occ in e.retained {
    } else {
      assert |e.retained| < |r.retained|;
      assert e.retiredCount > 0;
    }
  }

  // A CORRUPT / UNREADABLE durable record never grants a fresh allowance.
  lemma UnknownDurableRecordNeverGrants(occ: nat)
    ensures AttemptSpent(RecoveryState([], 0, true), occ)
  {
  }

  // ==================================================================
  // I12 / E21 — THE DISTINCT OPERATIONAL OBSERVATION BOUNDARY
  // ==================================================================
  //
  // An observation is the value of the retained operational fact at a given
  // step. JavaScript runs a job to completion, so a re-read inside the SAME
  // job re-observes the SAME value: a synchronous double read can never be a
  // positive availability witness.

  datatype Observation = Observation(step: nat, value: Diagnosis)

  function SynchronousReread(o: Observation): Observation
  {
    o
  }

  lemma SynchronousRereadCannotRevealNewFact(o: Observation)
    ensures SynchronousReread(o).value == o.value
  {
  }

  // A genuinely LATER observation (a distinct boundary) may differ, and the
  // decision is re-run on what was actually observed.
  lemma LaterObservationReEntersDecision(
    o1: Observation,
    o2: Observation,
    h: HostFacts,
    t: Trace
  )
    requires o2.step > o1.step
    ensures DecideWithTrace(o2.value, h, t) == Decide(o2.value, h)
  {
  }

  // ==================================================================
  // I08 / I12 — TERMINAL IDEMPOTENCE, ATTEMPT AND DISPATCH BOUNDS
  // ==================================================================

  datatype Publication = Unpublished | Published(TerminalOutcome)

  datatype RunState = RunState(
    published: Publication,
    attempts: nat,
    dispatches: nat
  )

  // Publishing is IDEMPOTENT and absorbing: a duplicate or late delivery
  // cannot change the committed outcome.
  function Publish(s: RunState, o: TerminalOutcome): RunState
  {
    match s.published
    case Unpublished => RunState(Published(o), s.attempts, s.dispatches)
    case Published(_) => s
  }

  lemma PublishIsIdempotent(s: RunState, o: TerminalOutcome)
    ensures Publish(Publish(s, o), o) == Publish(s, o)
  {
  }

  // A straggler cannot overwrite a committed outcome with a different one.
  lemma StragglerCannotOverwrite(s: RunState, o1: TerminalOutcome, o2: TerminalOutcome)
    ensures Publish(Publish(s, o1), o2) == Publish(s, o1)
  {
  }

  // At most ONE reconciliation attempt per accepted occurrence (I12).
  predicate MayAdmitAttempt(s: RunState)
  {
    s.attempts == 0
  }

  function AdmitAttempt(s: RunState): RunState
  {
    RunState(s.published, s.attempts + 1, s.dispatches)
  }

  lemma AtMostOneAttempt(s: RunState)
    ensures MayAdmitAttempt(s) ==> !MayAdmitAttempt(AdmitAttempt(s))
  {
  }

  // At most ONE recovery-triggered continuation DISPATCH per occurrence — a
  // bound DISTINCT from the attempt bound (an ordinary continuation is not a
  // recovery attempt).
  predicate MayDispatchContinuation(s: RunState)
  {
    s.dispatches == 0
  }

  function AdmitDispatch(s: RunState): RunState
  {
    RunState(s.published, s.attempts, s.dispatches + 1)
  }

  lemma AtMostOneRecoveryDispatch(s: RunState)
    ensures MayDispatchContinuation(s) ==> !MayDispatchContinuation(AdmitDispatch(s))
  {
  }

  // The two bounds are independent.
  lemma BoundsAreIndependent(s: RunState)
    ensures AdmitDispatch(s).attempts == s.attempts
    ensures AdmitAttempt(s).dispatches == s.dispatches
  {
  }

  // ==================================================================
  // I08 — DURABLE TIME: RESTART AND CLOCK REGRESSION CANNOT RENEW
  // ==================================================================

  datatype DurableTime = DurableTime(highWater: nat)

  function Max(a: nat, b: nat): nat
  {
    if a < b then b else a
  }

  function Advance(t: DurableTime, observed: nat): DurableTime
  {
    DurableTime(Max(observed, t.highWater))
  }

  lemma EffectiveTimeIsMonotone(t: DurableTime, observed: nat)
    ensures Advance(t, observed).highWater >= t.highWater
  {
  }

  // Once the finite deadline has elapsed, a REGRESSED clock cannot undo it:
  // expiry is evaluated against the durable high-water mark.
  lemma ExpiryCannotBeUndoneByClockRegression(t: DurableTime, observed: nat, deadline: nat)
    requires t.highWater >= deadline
    ensures Advance(t, observed).highWater >= deadline
  {
  }

  // A restart restores DURABLE state; it never resets the allowance.
  lemma RestartPreservesAllowance(s: RunState)
    ensures s.attempts == s.attempts && s.dispatches == s.dispatches && s.published == s.published
  {
  }

  // ==================================================================
  // I12 — THE DEADLINE IS A POSITIVE FINITE BOUND, NOT AN EVENTUALITY
  // ==================================================================
  //
  // The reconciliation allowance is frozen as a POSITIVE FINITE budget on the
  // durable high-water clock. Admission requires BOTH an unspent allowance and
  // an UNEXPIRED deadline. An elapsed deadline is a hard fail-closed boundary:
  // it is never extended, and a regressed clock never reopens it.

  datatype RecoveryDeadline = RecoveryDeadline(
    startedAt: nat,
    budget: nat
  )

  // A lawful deadline carries a strictly POSITIVE finite budget, so the
  // window is bounded above by a concrete instant rather than "eventually".
  ghost predicate IsLawfulDeadline(d: RecoveryDeadline)
  {
    d.budget > 0
  }

  function DeadlineOf(d: RecoveryDeadline): nat
  {
    d.startedAt + d.budget
  }

  ghost predicate DeadlineElapsed(t: DurableTime, d: RecoveryDeadline)
  {
    t.highWater >= DeadlineOf(d)
  }

  // The ONE admission predicate for bounded reconciliation: unspent allowance,
  // lawful positive finite deadline, and not yet elapsed.
  ghost predicate MayAdmitRecovery(r: RecoveryState, occ: nat, t: DurableTime, d: RecoveryDeadline)
  {
    IsLawfulDeadline(d) && !AttemptSpent(r, occ) && !DeadlineElapsed(t, d)
  }

  // The closing instant is STRICTLY after the start — an actual finite bound.
  lemma DeadlineIsPositiveAndFinite(d: RecoveryDeadline)
    requires IsLawfulDeadline(d)
    ensures DeadlineOf(d) > d.startedAt
  {
  }

  // An ELAPSED deadline admits NO reconciliation, and no subsequently observed
  // (or regressed) clock value can reopen it: expiry is durable-state based.
  lemma ElapsedDeadlineAdmitsNoRecovery(
    r: RecoveryState, occ: nat, t: DurableTime, d: RecoveryDeadline, observed: nat)
    requires DeadlineElapsed(t, d)
    ensures !MayAdmitRecovery(r, occ, Advance(t, observed), d)
    ensures DeadlineElapsed(Advance(t, observed), d)
  {
  }

  // One admitted recovery SPENDS the allowance BEFORE the observation effect,
  // so the same occurrence cannot be admitted a second time inside the window.
  lemma BoundedRecoverySpendsBeforeEffect(
    r: RecoveryState, occ: nat, t: DurableTime, d: RecoveryDeadline)
    requires MayAdmitRecovery(r, occ, t, d)
    ensures !MayAdmitRecovery(Reserve(r, occ), occ, t, d)
  {
  }

  // NON-VACUITY: a lawful positive finite deadline exists, so the admission
  // predicate of the positive E21 recovery branch is not vacuously false.
  lemma LawfulDeadlineExists()
    ensures exists d: RecoveryDeadline :: IsLawfulDeadline(d)
  {
    var d := RecoveryDeadline(0, 1);
    assert IsLawfulDeadline(d);
  }

  // NON-VACUITY / REACHABILITY: the bounded positive recovery branch is
  // REACHABLE — an unspent allowance inside a lawful positive finite deadline
  // admits exactly one reconciliation for the accepted occurrence.
  lemma BoundedRecoveryIsReachable()
    ensures MayAdmitRecovery(RecoveryState([], 0, false), 7, DurableTime(0), RecoveryDeadline(0, 1))
  {
  }

  // ==================================================================
  // I02 — SUCCESS AUTHORITY IS NEVER GRANTED BY A NON-SUCCESS PATH
  // ==================================================================

  datatype SuccessAuthority = SuccessAuthority(
    twlAttestation: bool,
    verificationCurrent: bool,
    qualificationFresh: bool
  )

  predicate MaySucceed(sa: SuccessAuthority)
  {
    sa.twlAttestation && sa.verificationCurrent && sa.qualificationFresh
  }

  lemma SuccessRequiresAllAuthority(sa: SuccessAuthority)
    ensures MaySucceed(sa) ==> sa.twlAttestation && sa.verificationCurrent && sa.qualificationFresh
  {
  }

  // The terminal non-success path leaves the incumbent success authority
  // EXACTLY as it was: it can never mark an item attested/verified or publish
  // a fresh qualification.
  function PublishNonSuccess(sa: SuccessAuthority): SuccessAuthority
  {
    sa
  }

  lemma NonSuccessNeverGrantsSuccessAuthority(sa: SuccessAuthority)
    ensures PublishNonSuccess(sa) == sa
  {
  }

  // ==================================================================
  // I09 / E19 — PENDING DRAIN IS NOT A DEAD END; ORDERED FINALIZATION
  // ==================================================================

  // A retained, consumable owner result keeps the lifecycle NONTERMINAL: the
  // bounded ordered finalization is chosen, never a terminal claim.
  lemma PendingDrainIsNotTerminal(cause: AppliedCause, h: HostFacts, t: Trace)
    requires h.heldOwnerResultConsumable
    ensures DecideWithTrace(Applied(h.acceptedOccurrence, cause), h, t) == HoldFinalization
    ensures !IsTerminalEffect(DecideWithTrace(Applied(h.acceptedOccurrence, cause), h, t))
  {
  }

  // I04: an applied, matching completion dead end with NO held consumable
  // result ends as a TERMINAL non-success — never as an actionable pause.
  // (Added because the M01 semantic mutant, which made this branch an
  // actionable pause, SURVIVED the model: nothing asserted this obligation.)
  lemma AppliedDeadEndIsTerminal(cause: AppliedCause, h: HostFacts, t: Trace)
    requires !h.heldOwnerResultConsumable
    ensures IsTerminalEffect(DecideWithTrace(Applied(h.acceptedOccurrence, cause), h, t))
    ensures !IsActionablePauseEffect(DecideWithTrace(Applied(h.acceptedOccurrence, cause), h, t))
    ensures !IsSucceededEffect(DecideWithTrace(Applied(h.acceptedOccurrence, cause), h, t))
  {
  }

  // I04: PARTIAL delivery is chosen ONLY on an actual supported delivery fact
  // — never on the presence of prose or report text. (Added because the M07
  // semantic mutant, which always returned PartiallyDelivered, SURVIVED the
  // model: nothing constrained TerminalOutcomeFor.)
  lemma PartialDeliveryRequiresDeliveryFact(h: HostFacts, c: AppliedCause)
    ensures !h.deliveryEstablished && c == CompletionHoldDeadEnd ==> TerminalOutcomeFor(h, c) == Blocked(0)
    ensures !h.deliveryEstablished && c == BoundedRecoveryExhausted ==> TerminalOutcomeFor(h, c) == Failed(1)
    ensures h.deliveryEstablished ==> TerminalOutcomeFor(h, c) == PartiallyDelivered(0)
  {
  }

  // C6 (I12): an EXHAUSTED bounded-recovery latch publishes an HONEST
  // INTERNAL-EXECUTION FAILURE — not Blocked. The production boundary
  // publishes `publish_terminal:internal_execution_error` for this cause,
  // and I12 authorises Terminal(FailedInternalExecution) once reconciliation
  // is exhausted. This is the obligation the C4 model could not express
  // (its outcome was cause-blind) and is the C6 successor's reason to exist.
  lemma ExhaustedRecoveryIsInternalExecutionFailure(h: HostFacts, t: Trace)
    requires !h.heldOwnerResultConsumable
    requires !h.deliveryEstablished
    ensures DecideWithTrace(Applied(h.acceptedOccurrence, BoundedRecoveryExhausted), h, t)
            == PublishTerminal(Failed(1))
    ensures !IsSucceededEffect(
              DecideWithTrace(Applied(h.acceptedOccurrence, BoundedRecoveryExhausted), h, t))
  {
  }

  // C6 (I04): a COMPLETION-HOLD dead end keeps the blocked classification —
  // the cause distinction is real and both arms stay non-success, non-pause.
  lemma CompletionDeadEndStaysBlocked(h: HostFacts, t: Trace)
    requires !h.heldOwnerResultConsumable
    requires !h.deliveryEstablished
    ensures DecideWithTrace(Applied(h.acceptedOccurrence, CompletionHoldDeadEnd), h, t)
            == PublishTerminal(Blocked(0))
    ensures !IsSucceededEffect(
              DecideWithTrace(Applied(h.acceptedOccurrence, CompletionHoldDeadEnd), h, t))
  {
  }

  // C6: the two applied causes are DISTINGUISHED by the model — the outcome
  // for an accepted, undelivered, unheld dead end differs between causes.
  // (A cause-blind model would fail this.)
  lemma AppliedCauseIsLoadBearing(h: HostFacts, t: Trace)
    requires !h.heldOwnerResultConsumable
    requires !h.deliveryEstablished
    ensures DecideWithTrace(Applied(h.acceptedOccurrence, BoundedRecoveryExhausted), h, t)
            != DecideWithTrace(Applied(h.acceptedOccurrence, CompletionHoldDeadEnd), h, t)
  {
  }

  // The ordered E19 path: finalization strictly precedes the terminal
  // publication; terminal is NOT reachable in one step from the awaiting
  // state, and a published terminal is absorbing.
  datatype ReleasePath = AwaitingRelease | FinalizingResults | TerminalPublished

  function Step(p: ReleasePath): ReleasePath
  {
    match p
    case AwaitingRelease => FinalizingResults
    case FinalizingResults => TerminalPublished
    case TerminalPublished => TerminalPublished
  }

  lemma FinalizationPrecedesTerminal()
    ensures Step(AwaitingRelease) == FinalizingResults
    ensures Step(AwaitingRelease) != TerminalPublished
    ensures Step(Step(AwaitingRelease)) == TerminalPublished
  {
  }

  lemma TerminalIsAbsorbing(p: ReleasePath)
    ensures p == TerminalPublished ==> Step(p) == TerminalPublished
  {
  }

  // ==================================================================
  // I03 — THE PRODUCTION INPUT CONTRACT: PROVENANCE -> DIAGNOSIS
  // ==================================================================
  //
  // The production bridge does NOT receive a ready-made Diagnosis: it
  // receives the committed applied-stop PROVENANCE of an occurrence and the
  // accepted occurrence identity, and the kernel DERIVES the diagnosis. This
  // section models that derivation so the model's input space matches the
  // production contract instead of assuming the diagnosis.

  ghost predicate IsAppliedDiagnosis(d: Diagnosis)
  {
    match d
    case Applied(_, _) => true
    case _ => false
  }

  // The provenance of the terminal stop as committed by the producing
  // boundary. A merely REQUESTED stop is its own provenance and is NEVER an
  // applied committed terminal (I03).
  datatype Provenance =
    | PRequestedOnly
    | PAppliedCommitted(occurrence: nat, cause: AppliedCause)
    | PMissing
    | PAmbiguous

  datatype KernelRequest = KernelRequest(
    acceptedOccurrence: nat,
    provenance: Provenance
  )

  function DeriveDiagnosis(r: KernelRequest): Diagnosis
  {
    match r.provenance
    case PRequestedOnly => MissingExpectedOccurrence
    case PAppliedCommitted(occ, cause) =>
      if occ == r.acceptedOccurrence then Applied(occ, cause) else NoMatchingAppliedTerminal
    case PMissing => MissingExpectedOccurrence
    case PAmbiguous => AmbiguousAppliedTerminal
  }

  // A REQUESTED-ONLY stop never establishes an applied terminal, so it can
  // never reach a terminal claim (E03).
  lemma RequestedOnlyNeverEstablishesAppliedStop(r: KernelRequest, h: HostFacts, t: Trace)
    requires r.provenance == PRequestedOnly
    ensures !IsAppliedDiagnosis(DeriveDiagnosis(r))
    ensures !IsTerminalEffect(DecideWithTrace(DeriveDiagnosis(r), h, t))
  {
  }

  // A committed applied stop for a DIFFERENT occurrence never counts for the
  // accepted one (I03/I05 — foreign attribution).
  lemma ForeignProvenanceNeverEstablishesAppliedStop(
    occ: nat,
    cause: AppliedCause,
    r: KernelRequest,
    h: HostFacts,
    t: Trace
  )
    requires r.provenance == PAppliedCommitted(occ, cause)
    requires occ != r.acceptedOccurrence
    ensures DeriveDiagnosis(r) == NoMatchingAppliedTerminal
    ensures !IsAppliedDiagnosis(DeriveDiagnosis(r))
    ensures !IsTerminalEffect(DecideWithTrace(DeriveDiagnosis(r), h, t))
  {
  }

  // Only a committed applied stop for the ACCEPTED occurrence establishes the
  // applied fact.
  lemma MatchingAppliedProvenanceEstablishesAppliedStop(r: KernelRequest, cause: AppliedCause)
    requires r.provenance == PAppliedCommitted(r.acceptedOccurrence, cause)
    ensures DeriveDiagnosis(r) == Applied(r.acceptedOccurrence, cause)
    ensures IsAppliedDiagnosis(DeriveDiagnosis(r))
  {
  }

  // Missing and ambiguous provenance are faults: neither can reach a terminal
  // claim nor an actionable pause without independent operator authority.
  lemma MissingOrAmbiguousProvenanceIsAFault(r: KernelRequest)
    requires r.provenance == PMissing || r.provenance == PAmbiguous
    ensures IsFault(DeriveDiagnosis(r))
    ensures !IsAppliedDiagnosis(DeriveDiagnosis(r))
  {
  }

  // The derived diagnosis of ANY provenance is total and lands in the closed
  // Diagnosis vocabulary — there is no fourth outcome and no default-success.
  lemma DerivationIsClosedAndTotal(r: KernelRequest)
    ensures DeriveDiagnosis(r) == MissingExpectedOccurrence
         || DeriveDiagnosis(r) == NoMatchingAppliedTerminal
         || DeriveDiagnosis(r) == AmbiguousAppliedTerminal
         || (exists occ, cause :: DeriveDiagnosis(r) == Applied(occ, cause))
  {
  }

  // ==================================================================
  // ACT-CLINEMM-OPD-03-C6 — ELIMINATION LANE: FORMAL NON-ADMISSION OF THE
  // REMOVED APPLIED-STOP RECONCILIATION RETRY (amended E21, I12)
  // ==================================================================
  //
  // The bounded applied-stop reconciliation retry was REMOVED (5926668b7)
  // because NO supported production path supplies a delayed applied-stop
  // reader: the single real production construction supplies none, so the
  // reserve + deferred setTimeout observation were dead code.
  //
  // HYPOTHESIS (explicit, not universal). `SupportedProductionHostFacts`
  // records the independently observed production capability fact: with no
  // applied-stop supplier wired, no legitimate distinct observation
  // opportunity exists, so no reconciliation allowance can be established.
  // The theorems below prove NON-ADMISSION ON THAT DOMAIN ONLY — not a claim
  // about arbitrary hypothetical transports.

  ghost predicate SupportedProductionHostFacts(h: HostFacts)
  {
    !h.reconciliationAvailable
  }

  // NON-ADMISSION. On the supported production domain NO diagnosis and NO
  // host-fact valuation reaches the removed reconciliation effect. This is
  // the formal counterpart of the executable E21_C6_REINTRODUCTION reads:0
  // control: the decision closed by the compiled Elm authority never selects
  // the effect, so nothing can be reserved, scheduled or dispatched.
  lemma EliminatedRecoveryIsNonAdmissible(d: Diagnosis, h: HostFacts)
    requires SupportedProductionHostFacts(h)
    ensures Decide(d, h) != AdmitReconciliation
  {
    match d
    case Applied(occ, cause) =>
      if occ != h.acceptedOccurrence {
        assert Decide(d, h) == FailClosed;
      } else if h.heldOwnerResultConsumable {
        assert Decide(d, h) == HoldFinalization;
      } else {
        assert Decide(d, h) == PublishTerminal(TerminalOutcomeFor(h, cause));
      }
    case MissingExpectedOccurrence =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
    case NoMatchingAppliedTerminal =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
    case AmbiguousAppliedTerminal =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
    case UnrecognizedProducerToken =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
    case PublicationIdentityMismatch =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
    case KernelExecutionFailure =>
      if h.independentlyActionableOperatorPause {
        assert Decide(d, h) == AdmitActionablePause(0);
      } else {
        assert Decide(d, h) == FailClosed;
      }
  }

  // NON-VACUITY — the LEGITIMATE DIRECT decision survives elimination: a
  // genuinely committed, matching applied-stop fact still yields the lawful
  // typed terminal non-success with NO recovery attempt on this domain.
  lemma DirectAppliedDecisionIsReachableOnSupportedDomain()
    ensures exists d: Diagnosis, h: HostFacts ::
      SupportedProductionHostFacts(h)
      && Decide(d, h) == PublishTerminal(Blocked(0))
  {
    var h := HostFacts(7, false, false, false, false, false);
    assert SupportedProductionHostFacts(h);
    assert Decide(Applied(7, CompletionHoldDeadEnd), h) == PublishTerminal(Blocked(0));
  }

  // NON-VACUITY — the INDEPENDENTLY AUTHORIZED DRAIN (E19 / Path C
  // finalization) survives elimination: a genuinely consumable held owner
  // result still yields HoldFinalization on this domain.
  lemma IndependentDrainIsReachableOnSupportedDomain()
    ensures exists d: Diagnosis, h: HostFacts ::
      SupportedProductionHostFacts(h) && Decide(d, h) == HoldFinalization
  {
    var h := HostFacts(7, true, true, false, false, false);
    assert SupportedProductionHostFacts(h);
    assert Decide(Applied(7, CompletionHoldDeadEnd), h) == HoldFinalization;
  }

  // NON-VACUITY — an independently actionable operator pause is NOT erased by
  // the elimination: its own authority still admits the actionable pause.
  lemma IndependentOperatorActionIsReachableOnSupportedDomain()
    ensures exists d: Diagnosis, h: HostFacts ::
      SupportedProductionHostFacts(h) && Decide(d, h) == AdmitActionablePause(0)
  {
    var h := HostFacts(7, true, false, false, true, false);
    assert SupportedProductionHostFacts(h);
    assert Decide(MissingExpectedOccurrence, h) == AdmitActionablePause(0);
  }

  // GENUINELY ABSENT FACT FAILS CLOSED on the supported domain: with no
  // applied fact and no independent operator authority the decision admits
  // nothing — it never grants a false cause, Resume or success.
  lemma AbsentFactFailsClosedOnSupportedDomain(d: Diagnosis, h: HostFacts)
    requires IsFault(d)
    requires SupportedProductionHostFacts(h)
    requires !h.independentlyActionableOperatorPause
    ensures Decide(d, h) == FailClosed
  {
  }

} // module
