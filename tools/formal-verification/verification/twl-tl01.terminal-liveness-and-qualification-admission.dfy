// ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01
//
// BOUNDED, DEVELOPMENT-ONLY Dafny model for the TL01 decision seams of the
// production completion gate:
//
//   observeQualificationRecovery()              apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts
//   decideCompletionHoldDeadEnd()               same file (qualification branch)
//   hasApplicableAuthorizedQualificationRoute() apps/vscode/src/sdk/task-work-ledger/session-host.ts
//
// QUALIFICATION-ONLY. Not a runtime dependency, not a new formal subsystem and
// not a rewrite of any existing subject (STQ, EQI, OPD, TAC, C9/C10 untouched).
// No `assume`, no `{:axiom}`, no `verify false`.
//
// SCOPE — the DECISION only, plus the bounded conditional-liveness control
// loop. It does NOT prove runtime scheduling, OS availability, ledger
// persistence, observation freshness or the correctness of any model text.
//
// THE FROZEN PRODUCTION LOGIC (verbatim structure, after the TL01 repair):
//
//   observeQualificationRecovery:
//     requirement != required          -> none
//     no authorized executor           -> {false,false,false}
//     otherwise, with ra := routeApplicable:
//       authority pass                 -> {false,false,false}
//       authority fail                 -> {ra,false,ra}
//       observation pending            -> {ra,true,false}
//       observation unavailable        -> {ra,false,false}
//       else (no observation)          -> {ra,false,ra}
//
//   decideCompletionHoldDeadEnd (qualification branch):
//     recovery none                    -> continue "qualification_recovery_unknown"
//     producerAvailable                -> continue "qualification_producer_available"
//     verificationPending              -> continue "qualification_verification_pending"
//     repairAvailable                  -> continue "qualification_repair_available"
//     else                             -> terminate "twl_qualification_unproven:executable_qualification_unproven"
//
// The TL01 defect (ENTRY): registry membership — hasAuthorizedQualificationExecutor
// — was read as reachability, so `ra` was effectively true for every production
// session (production always registers CommandJobManager). The repair makes `ra`
// the SAME authorization fact the executor path requires.

// ---------------------------------------------------------------------------
// The finite, closed input domain
// ---------------------------------------------------------------------------

datatype Requirement = Required | NotRequired

// The observation classes of the qualification authority / evidence the
// observer reads. OPass is a current applicable trusted PASS; the others are
// the non-positive classes.
datatype Observ =
  | OPass
  | OFail
  | OPending
  | OUnavailable
  | ONoObservation
  | OAttested
  | OStale
  | OWrongSubject
  | OUntrusted

datatype Recovery = Recovery(
  producerAvailable: bool,
  verificationPending: bool,
  repairAvailable: bool)

// The observer's result: either NO observation (undefined recovery) or a
// KNOWN recovery observation. This is the model's own Option (no stdlib import).
datatype RecoveryObservation =
  | NoRecovery
  | Observed(recovery: Recovery)

datatype Decision =
  | Incumbent
  | Continue(reason: string)
  | Terminate(reason: string)

// The exact stable terminating reason produced by the qualification dead end.
const DeadEndReason: string := "twl_qualification_unproven:executable_qualification_unproven"

// The typed inputs the observer/decision read (one World = one completion-rejection).
datatype World = World(
  holdMarker: bool,
  requirement: Requirement,
  executorRegistered: bool,
  route: bool,
  observ: Observ,
  recoveryUnknown: bool)

// ---------------------------------------------------------------------------
// THE EXECUTABLE MODEL
// ---------------------------------------------------------------------------

// observeQualificationRecovery()
function Observe(w: World): RecoveryObservation {
  if w.requirement != Required then NoRecovery
  else if !w.executorRegistered then Observed(Recovery(false, false, false))
  else ObserveBranch(w.observ, w.route)
}

function ObserveBranch(o: Observ, ra: bool): RecoveryObservation {
  match o
  case OPass => Observed(Recovery(false, false, false))
  case OFail => Observed(Recovery(ra, false, ra))
  case OPending => Observed(Recovery(ra, true, false))
  case OUnavailable => Observed(Recovery(ra, false, false))
  case ONoObservation => Observed(Recovery(ra, false, ra))
  case OAttested => Observed(Recovery(ra, false, ra))
  case OStale => Observed(Recovery(ra, false, ra))
  case OWrongSubject => Observed(Recovery(ra, false, ra))
  case OUntrusted => Observed(Recovery(ra, false, ra))
}

// decideCompletionHoldDeadEnd() (qualification branch)
function DecideQualification(o: RecoveryObservation): Decision {
  match o
  case NoRecovery => Continue("qualification_recovery_unknown")
  case Observed(r) =>
    if r.producerAvailable then Continue("qualification_producer_available")
    else if r.verificationPending then Continue("qualification_verification_pending")
    else if r.repairAvailable then Continue("qualification_repair_available")
    else Terminate(DeadEndReason)
}

function Decide(w: World): Decision {
  // A current applicable PASS means the qualification is proven: the incumbent
  // completion gate keeps its own domain (never the qualification dead end).
  if w.observ == OPass then Incumbent
  // Not a qualification hold: the incumbent gate keeps its own domain.
  else if !w.holdMarker then Incumbent
  // An UNREADABLE / unknown recovery FAILS CLOSED: it is never a dead end.
  else if w.recoveryUnknown then Continue("qualification_recovery_unknown")
  else DecideQualification(Observe(w))
}

// Convenience projections of the observed recovery.
function ProducerAvailable(w: World): bool {
  match Observe(w)
  case Observed(r) => r.producerAvailable
  case NoRecovery => false
}
function PendingObserved(w: World): bool {
  match Observe(w)
  case Observed(r) => r.verificationPending
  case NoRecovery => false
}
function RepairAvailable(w: World): bool {
  match Observe(w)
  case Observed(r) => r.repairAvailable
  case NoRecovery => false
}

// ---------------------------------------------------------------------------
// WELL-FORMED INPUTS (the reachable combinations of the real production state)
// ---------------------------------------------------------------------------

predicate WellFormed(w: World) {
  // A qualification hold implies: the requirement is in force AND there is no
  // current applicable PASS (a pass would have released the hold).
  (w.holdMarker ==> (w.requirement == Required && w.observ != OPass))
  // A route applicable implies an executor exists (hasApplicableAuthorizedQualificationRoute
  // returns false when no executor is registered).
  && (w.route ==> w.executorRegistered)
  // A pending observation implies a run was dispatched (an executor existed).
  && (w.observ == OPending ==> w.executorRegistered)
}

// The positively known TL01 dead end: a qualification hold, the requirement is in
// force, recovery is KNOWN, NO applicable authorized route remains, and the
// observation is a non-positive, non-pending class.
predicate IsKnownDeadEnd(w: World) {
  w.holdMarker
  && w.requirement == Required
  && !w.recoveryUnknown
  && !w.route
  && w.observ != OPass
  && w.observ != OPending
}

// The independent specification: a "positive" observation is the current
// applicable trusted PASS, and ONLY it authorizes qualified success.
predicate PositiveObservation(o: Observ) { o == OPass }
predicate QualifiedSuccessAuthorized(w: World) { PositiveObservation(w.observ) }

// The termination (stop) authority: a stop is TERMINAL only when it was APPLIED
// to the CURRENT occurrence — a requested-only or stale-occurrence stop carries
// no terminal authority.
datatype StopAuthority = AppliedCurrent | RequestedOnly | StaleOccurrence
function StopIsApplied(a: StopAuthority): bool { a == AppliedCurrent }

// The terminal outcome of the decision.
datatype TerminalOutcome = UnsuccessfulStop | QualifiedSuccess | NoTerminal
function OutcomeOf(w: World): TerminalOutcome {
  match Decide(w)
  case Terminate(_) => UnsuccessfulStop
  case _ => NoTerminal
}

// The bounded control transition at the runtime's completion-rejection point.
datatype RunState = AtCompletionRejection | StopIssued | RunEndedUnsuccessful
function NextState(w: World, s: RunState): RunState {
  match s
  case AtCompletionRejection =>
    if Decide(w).Terminate? then StopIssued else AtCompletionRejection
  case StopIssued => RunEndedUnsuccessful
  case RunEndedUnsuccessful => RunEndedUnsuccessful
}

// The well-founded ranking over the closed dead-end domain: 2 -> 1 -> 0.
function DeadEndRank(s: RunState): nat {
  match s
  case AtCompletionRejection => 2
  case StopIssued => 1
  case RunEndedUnsuccessful => 0
}

// Telemetry is an OBSERVATION, never an authority input.
datatype Telemetry = TelemetryOn | TelemetryOff | TelemetryUnavailable
function DecideWithTelemetry(w: World, t: Telemetry): Decision { Decide(w) }

// ---------------------------------------------------------------------------
// F01 — ADMISSION CONSERVATION
// ---------------------------------------------------------------------------

// The authoritative requirement is NEVER erased by an absent route/profile.
lemma F01_RequirementNotErased(w: World)
  requires w.requirement == Required
  ensures Observe(w).Observed?
{ }

// No requirement ⇒ no qualification dead end (no unauthorized obligation).
lemma F01_NoRequirementNoDeadEnd(w: World)
  requires w.requirement != Required
  ensures Decide(w) != Terminate(DeadEndReason)
{ }

// A required task with an applicable authorized route keeps a reachable
// qualification path (never a dead end).
lemma F01_RequiredWithRouteReachable(w: World)
  requires WellFormed(w) && w.holdMarker && w.requirement == Required && w.route
  ensures Decide(w) != Terminate(DeadEndReason)
{ }

// A required task with NO route refuses truthfully: the qualification dead end.
lemma F01_RequiredNoRouteTerminates(w: World)
  requires WellFormed(w) && IsKnownDeadEnd(w)
  ensures Decide(w) == Terminate(DeadEndReason)
  ensures OutcomeOf(w) == UnsuccessfulStop
{ }

// ---------------------------------------------------------------------------
// F02 — QUALIFIED SUCCESS SAFETY
// ---------------------------------------------------------------------------

// Only a current applicable trusted PASS authorizes qualified success.
lemma F02_OnlyPassAuthorizes(w: World)
  ensures QualifiedSuccessAuthorized(w) <==> w.observ == OPass
{ }

lemma F02_AttestedCannotAuthorize(w: World)
  requires w.observ == OAttested
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_StaleCannotAuthorize(w: World)
  requires w.observ == OStale
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_WrongSubjectCannotAuthorize(w: World)
  requires w.observ == OWrongSubject
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_UntrustedCannotAuthorize(w: World)
  requires w.observ == OUntrusted
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_PendingCannotAuthorize(w: World)
  requires w.observ == OPending
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_UnavailableCannotAuthorize(w: World)
  requires w.observ == OUnavailable
  ensures !QualifiedSuccessAuthorized(w)
{ }
lemma F02_FailCannotAuthorize(w: World)
  requires w.observ == OFail
  ensures !QualifiedSuccessAuthorized(w)
{ }

// A current applicable PASS never becomes the qualification dead end.
lemma F02_PassPreservesIncumbent(w: World)
  requires WellFormed(w) && w.observ == OPass
  ensures Decide(w) == Incumbent
  ensures Decide(w) != Terminate(DeadEndReason)
{ }

// ---------------------------------------------------------------------------
// F03 — REACHABILITY SOUNDNESS
// ---------------------------------------------------------------------------

// A reported positive producer route WITNESSES an actually applicable route;
// registry/capability alone cannot make it true.
lemma F03_ProducerImpliesRoute(w: World)
  ensures ProducerAvailable(w) ==> w.route
{ }
lemma F03_RepairImpliesRoute(w: World)
  ensures RepairAvailable(w) ==> w.route
{ }

// Registry membership alone (executorRegistered) WITHOUT route ⇒ no positive
// route. (This is the TL01 defect: the ENTRY observer answered true here.)
lemma F03_RegistryAloneIsNotARoute(w: World)
  requires !w.route
  ensures !ProducerAvailable(w)
  ensures !RepairAvailable(w)
{ }

// Historical/stale/foreign identity yields no *false* recovery: a positive
// recovery still requires the actual applicable route.
lemma F03_StaleIdentityNoFalseRecovery(w: World)
  requires w.observ == OStale && !w.route
  ensures !ProducerAvailable(w) && !RepairAvailable(w)
{ }

// Explicit unknown is NOT established no-route; it fails closed (no dead end).
lemma F03_UnknownFailsClosed(w: World)
  requires w.holdMarker && w.recoveryUnknown
  ensures Decide(w) != Terminate(DeadEndReason)
{ }

// ---------------------------------------------------------------------------
// F04 — STOP SOUNDNESS / NON-INTERFERENCE
// ---------------------------------------------------------------------------

// A terminate happens ONLY at the positively known dead end (iff).
lemma F04_StopOnlyAtKnownDeadEnd(w: World)
  requires WellFormed(w)
  ensures Decide(w).Terminate? ==> IsKnownDeadEnd(w)
{ }
lemma F04_StopAtKnownDeadEnd(w: World)
  requires WellFormed(w) && IsKnownDeadEnd(w)
  ensures Decide(w).Terminate?
  ensures Decide(w) == Terminate(DeadEndReason)
{ }

// No early stop for reachable / pending / repair states.
lemma F04_NoStopWhenRoute(w: World)
  requires WellFormed(w) && w.holdMarker && w.requirement == Required && w.route
  ensures !Decide(w).Terminate?
{ }
lemma F04_NoStopWhenPending(w: World)
  requires WellFormed(w) && w.holdMarker && w.observ == OPending
  ensures !Decide(w).Terminate?
{ }
lemma F04_NoStopWhenRepair(w: World)
  requires WellFormed(w) && w.holdMarker && RepairAvailable(w)
  ensures !Decide(w).Terminate?
{ }
lemma F04_NoStopWhenProducer(w: World)
  requires WellFormed(w) && w.holdMarker && ProducerAvailable(w)
  ensures !Decide(w).Terminate?
{ }

// A requested-only / stale-occurrence stop carries NO terminal authority.
lemma F04_RequestedOnlyStopNoAuthority()
  ensures !StopIsApplied(RequestedOnly)
{ }
lemma F04_StaleOccurrenceStopNoAuthority()
  ensures !StopIsApplied(StaleOccurrence)
{ }
lemma F04_AppliedCurrentStopHasAuthority()
  ensures StopIsApplied(AppliedCurrent)
{ }

// ---------------------------------------------------------------------------
// F05 — CONDITIONAL LOCAL LIVENESS
// ---------------------------------------------------------------------------

// At the next actual completion rejection the gate returns a lawful non-success
// stop, and the consumer reaches the unsuccessful runtime end in a BOUNDED
// number of control transitions (2), with NO another model dispatch.
lemma F05_KnownDeadEndBoundedTerminal(w: World)
  requires WellFormed(w) && IsKnownDeadEnd(w)
  ensures Decide(w) == Terminate(DeadEndReason)
  ensures NextState(w, AtCompletionRejection) == StopIssued
  ensures NextState(w, NextState(w, AtCompletionRejection)) == RunEndedUnsuccessful
  ensures DeadEndRank(AtCompletionRejection) == 2
  ensures DeadEndRank(StopIssued) == 1
  ensures DeadEndRank(RunEndedUnsuccessful) == 0
  ensures DeadEndRank(NextState(w, AtCompletionRejection)) < DeadEndRank(AtCompletionRejection)
  ensures DeadEndRank(NextState(w, NextState(w, AtCompletionRejection))) < DeadEndRank(NextState(w, AtCompletionRejection))
{ }

// ---------------------------------------------------------------------------
// F06 — RECOVERY PROGRESS (well-founded ranking, no internal self-loop)
// ---------------------------------------------------------------------------

// On the closed stable-dead-end domain the ranking strictly decreases and the
// run reaches the terminal state — there is NO unchanged non-progress cycle.
lemma F06_DeadEndRankStrictlyDecreases(w: World)
  requires WellFormed(w) && IsKnownDeadEnd(w)
  ensures DeadEndRank(NextState(w, AtCompletionRejection)) < DeadEndRank(AtCompletionRejection)
  ensures NextState(w, StopIssued) == RunEndedUnsuccessful
  ensures NextState(w, RunEndedUnsuccessful) == RunEndedUnsuccessful
  ensures NextState(w, AtCompletionRejection) != AtCompletionRejection
{ }

// The closed dead-end domain reaches the unsuccessful terminal in exactly two
// host-controlled transitions and never loops back to the gate.
lemma F06_ClosedDeadEndTerminates(w: World)
  requires WellFormed(w) && IsKnownDeadEnd(w)
  ensures NextState(w, NextState(w, AtCompletionRejection)) == RunEndedUnsuccessful
  ensures NextState(w, NextState(w, NextState(w, AtCompletionRejection))) == RunEndedUnsuccessful
{ }

// ---------------------------------------------------------------------------
// F07 — CONSERVATION
// ---------------------------------------------------------------------------

// A stop is an UNSUCCESSFUL outcome, never a qualified success.
lemma F07_StopIsUnsuccessful(w: World)
  requires Decide(w).Terminate?
  ensures OutcomeOf(w) == UnsuccessfulStop
  ensures OutcomeOf(w) != QualifiedSuccess
{ }

// Failure/hold/stop cannot publish C10 success.
lemma F07_NoSuccessFromDeadEndOrHold(w: World)
  ensures OutcomeOf(w) != QualifiedSuccess
{ }

// Telemetry is never an authority input: it cannot change the decision.
lemma F07_TelemetryIndependent(w: World, t: Telemetry)
  ensures DecideWithTelemetry(w, t) == Decide(w)
{ }

// The stop never clears the required authority or fabricates a PASS.
lemma F07_StopConservesRequirement(w: World)
  requires Decide(w).Terminate?
  ensures w.requirement == Required
  ensures w.observ != OPass
{ }

// A legitimate current PASS + satisfied gates still yields exactly one lawful
// success path (never displaced by the termination).
lemma F07_LegitimateSuccessPreserved(w: World)
  requires WellFormed(w) && w.observ == OPass
  ensures Decide(w) == Incumbent
  ensures Decide(w) != Terminate(DeadEndReason)
{ }

// ---------------------------------------------------------------------------
// NON-VACUOUS POSITIVE WITNESSES — each required domain is inhabited by a
// concrete, fully-pinned World record (so the theorems above are not vacuous).
// ---------------------------------------------------------------------------

// RED-shaped: the TL01 settled-but-nonterminal dead end (required + executor
// registered + NO applicable route + no observation yet) -> truthful stop.
lemma W_RedShapedDeadEnd()
  ensures Decide(World(true, Required, true, false, ONoObservation, false)) == Terminate(DeadEndReason)
  ensures OutcomeOf(World(true, Required, true, false, ONoObservation, false)) == UnsuccessfulStop
  ensures IsKnownDeadEnd(World(true, Required, true, false, ONoObservation, false))
{ }

// current-passing: a current applicable trusted PASS keeps the incumbent domain.
lemma W_CurrentPassing()
  ensures Decide(World(false, Required, true, true, OPass, false)) == Incumbent
  ensures QualifiedSuccessAuthorized(World(false, Required, true, true, OPass, false))
{ }

// recoverable: an applicable authorized route makes the producer available.
lemma W_RecoverableRoute()
  ensures Decide(World(true, Required, true, true, ONoObservation, false)) == Continue("qualification_producer_available")
  ensures ProducerAvailable(World(true, Required, true, true, ONoObservation, false))
{ }

// pending: a pending authorized verification is not a dead end.
lemma W_Pending()
  ensures Decide(World(true, Required, true, false, OPending, false)) == Continue("qualification_verification_pending")
{ }

// unknown: an unreadable recovery fails closed (never a dead end).
lemma W_Unknown()
  ensures Decide(World(true, Required, true, false, ONoObservation, true)) == Continue("qualification_recovery_unknown")
{ }

// no-check: no qualification requirement means the incumbent domain (no dead end).
lemma W_NoQualificationRequirement()
  ensures Decide(World(false, NotRequired, true, false, ONoObservation, false)) == Incumbent
  ensures Decide(World(true, NotRequired, true, false, ONoObservation, false)) != Terminate(DeadEndReason)
{ }

// stale-terminal: a stale observation without a route yields no false recovery.
lemma W_StaleNoRoute()
  ensures !ProducerAvailable(World(true, Required, true, false, OStale, false))
  ensures !RepairAvailable(World(true, Required, true, false, OStale, false))
{ }


// ---------------------------------------------------------------------------
// ADMISSION (TL01-C1 / C2) — the FRESH start-seam admission decision.
//
// EXTENDED for C2: the fresh-versus-restore distinction, the authoritative
// requirement input, and the ACTUAL route-establishment facts the production
// seam evaluates (session-host.ts: `freshQualificationRouteEstablishable`).
// Nothing here is a hand-fed Boolean route=true: a route exists only when the
// executor, the authorized workspace root AND one authorization channel are all
// present. No `assume`, no `{:axiom}`, no `verify false`.
// ---------------------------------------------------------------------------

// The occurrence kind the start seam is serving for this activation.
datatype Occurrence = Fresh | Restore

// ACT-CLINEMM-TWL-TL01-C5-R2 (W1) — NEWLY SUPPLIED versus INHERITED EFFECTIVE.
//
// The original C2 model carried only the facts THIS activation supplies. The
// production seam also holds SESSION-KEYED registrations that survive
// `disposeTaskWorkLedgerBinding`: it releases the demonstration authorization
// (session-host.ts:4260) and the local contract (4320) but NOT
// `qualificationExecutors` / `qualificationWorkspaceRoots`, which are deleted
// NOWHERE. A restored occurrence of the SAME session can therefore read an
// INHERITED executor and an INHERITED workspace root.
//
// Both are modelled as first-class inputs so that "restore" is never assumed to
// carry authority: `executorRetained` / `workspaceRetained` may be true OR false
// (a cold restore, or a first occurrence that registered neither, is false).
datatype RouteFacts = RouteFacts(
  executorPresent: bool,          // NEWLY SUPPLIED: input.qualificationExecutor !== undefined
  workspaceAuthorized: bool,      // NEWLY SUPPLIED: input.workspaceRoots?.[0] !== undefined
  demonstrationAuthorized: bool,  // REQUESTED: capability available AND dedicated experimental profile
  localContractAuthorized: bool,  // REQUESTED: host-authorized local check contract declared
  executorRetained: bool,         // INHERITED EFFECTIVE: retained session executor registration
  workspaceRetained: bool)        // INHERITED EFFECTIVE: retained session workspace-root registration

// THE EFFECTIVE CURRENT FACTS a restored occurrence actually reads.
//
// The workspace root is registered ONLY INSIDE the executor-registration
// branch (session-host.ts:5704-5708), so a newly supplied workspace root has no
// effect at all unless a NEW executor is supplied with it. An inherited
// workspace root survives independently of the current activation.
function EffectiveExecutor(f: RouteFacts): bool { f.executorPresent || f.executorRetained }
function EffectiveWorkspace(f: RouteFacts): bool {
  f.workspaceRetained || (f.workspaceAuthorized && f.executorPresent)
}

// PRODUCTION COUPLING (session-host.ts:5737-5746): the demonstration
// authorization is recorded ONLY inside the branch that registers a NEWLY
// supplied executor AND a NEWLY supplied workspace root, and only for an
// explicit requirement. An inherited executor/workspace confers NO demonstration
// credit, and a not-required task obtains none.
function DemonstrationRecorded(r: Requirement, f: RouteFacts): bool {
  r == Required && f.demonstrationAuthorized && f.executorPresent && f.workspaceAuthorized
}

// A retained workspace root WITHOUT a retained executor is structurally
// unreachable in production: the workspace root is registered only inside the
// executor-registration branch (session-host.ts:5704-5708).
function RouteFactsWellFormed(f: RouteFacts): bool {
  !f.workspaceRetained || f.executorRetained
}

// THE ADMISSION DOMAIN WELL-FORMEDNESS (C5-R2).
//
// Two structural facts of the production seam bound the closed domain, and each
// is a CONSEQUENCE of the incumbent rules, never a convenience declaration:
//
//  1. A FRESH occurrence inherits NOTHING. Retention is established by an
//     admitted earlier occurrence of the same session, whose durable ledger then
//     makes the next activation a RESTORED one.
//  2. A RESTORED occurrence whose qualification is REQUIRED retains EITHER BOTH
//     the executor and the workspace root OR NEITHER — `retexec == retws`.
//     Its requirement was SETTLED by the first occurrence
//     (`qualificationRequirement` is durable and conserved — F07), and a required
//     FRESH occurrence is admitted only with an establishable route (F01), while
//     EVERY route requires the executor AND the workspace root
//     (`freshQualificationRouteEstablishable`, session-host.ts:5121-5127) and
//     consequently registered both. In the SAME host process
//     `disposeTaskWorkLedgerBinding` releases neither registration, so both
//     survive (retexec=true,retws=true). A COLD restore in a RESTARTED host
//     (session-host.ts module-level registries are empty) retains NEITHER while
//     the durable ledger still records the requirement —
//     `retexec=false,retws=false` — and this is OBSERVED production behavior,
//     not a declaration: the cold-restore control in
//     task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts records
//     `coldExecutor=false;coldWorkspace=false;coldAttached=true;coldRouteAfterAttach=false`.
//     A PARTIAL retention is what is structurally impossible: both registrations
//     are established together (session-host.ts:5704-5708) and lost together.
function AdmissionDomainWellFormed(o: Occurrence, r: Requirement, f: RouteFacts): bool {
  RouteFactsWellFormed(f) &&
    (o == Fresh ==> (!f.executorRetained && !f.workspaceRetained)) &&
    ((o == Restore && r == Required) ==> (f.executorRetained == f.workspaceRetained))
}

// The admission decision the production seam produces.
datatype Admission = Admitted | RefusedFreshUnroutable

// The exact typed refusal reason recorded at the attachment requirement.
const FreshUnroutableReason: string := "executable_qualification_required_without_applicable_authorized_route"

// ACTUAL route establishment: every fact is read, none is assumed.
//
// C2 CORRESPONDENCE REFINEMENT (session-host.ts:5737-5746): production records
// the DEMONSTRATION authorization ONLY when the task's requirement is EXPLICIT
// (`requirement === executable_qualification_required`). A not-required task
// therefore obtains NO demonstration credit even with the dedicated
// experimental profile selected. The LOCAL contract leg carries no such
// coupling (session-host.ts:5758-5774 records it whenever the executor, the
// authorized workspace root and a host-authorized check are present). The
// model carries that real coupling instead of treating the demonstration as an
// independent fact.
function RouteEstablishable(r: Requirement, f: RouteFacts): bool {
  EffectiveExecutor(f) && EffectiveWorkspace(f) &&
    (DemonstrationRecorded(r, f) || f.localContractAuthorized)
}

// The admission decision (A1).
function Admit(o: Occurrence, r: Requirement, f: RouteFacts): Admission {
  if o == Fresh && r == Required && !RouteEstablishable(r, f)
  then RefusedFreshUnroutable
  else Admitted
}

// The requirement is CONSERVED across the decision (never erased or downgraded).
function RequirementAfter(r: Requirement, a: Admission): Requirement { r }

// The dispatch stage: a refusal terminates BEFORE any ordinary round (A1/F05).
datatype AdmissionStage = RefusedBeforeDispatch | Dispatched
function StageAfter(o: Occurrence, r: Requirement, f: RouteFacts): AdmissionStage {
  if Admit(o, r, f) == RefusedFreshUnroutable then RefusedBeforeDispatch else Dispatched
}

// --- F01 admission conservation -------------------------------------------

lemma F01C2_FreshRequiredNoRouteRefused(o: Occurrence, r: Requirement, f: RouteFacts)
  requires o == Fresh && r == Required && !RouteEstablishable(r, f)
  ensures Admit(o, r, f) == RefusedFreshUnroutable
{ }

lemma F01C2_LawfulRouteAdmits(o: Occurrence, r: Requirement, f: RouteFacts)
  requires RouteEstablishable(r, f)
  ensures Admit(o, r, f) == Admitted
{ }

lemma F01C2_RestoreNotFalselyRefused(f: RouteFacts)
  requires true
  ensures Admit(Restore, Required, f) == Admitted
{ }

lemma F01C2_NoRequirementAdmitted(o: Occurrence, f: RouteFacts)
  requires true
  ensures Admit(o, NotRequired, f) == Admitted
{ }

lemma F01C2_RefusalConservesRequirement(f: RouteFacts)
  ensures RequirementAfter(Required, Admit(Fresh, Required, f)) == Required
{ }

// --- F03 reachability soundness (no route from capability alone) ----------

// C5-R2: the F03 invariant now reads on the EFFECTIVE facts — a registry
// (supplied OR inherited) is never a route on its own, and an inherited
// registration confers NO demonstration credit.
lemma F03C2_RegistryAloneIsNotARoute(r: Requirement, f: RouteFacts)
  requires !EffectiveExecutor(f) || !EffectiveWorkspace(f)
  ensures !RouteEstablishable(r, f)
{ }

lemma F03C2_NoAuthorizationChannelIsNotARoute(r: Requirement, f: RouteFacts)
  requires !f.demonstrationAuthorized && !f.localContractAuthorized
  ensures !RouteEstablishable(r, f)
{ }

// A route ALWAYS implies the effective executor AND the effective workspace —
// whether they were newly supplied or inherited.
lemma F03C2_RouteImpliesEffectiveExecutorAndWorkspace(r: Requirement, f: RouteFacts)
  requires RouteEstablishable(r, f)
  ensures EffectiveExecutor(f) && EffectiveWorkspace(f)
{ }

// The INHERITED facts alone are never a route: no demonstration credit and no
// local contract is possible without one of the two authorization channels.
lemma F03C2_InheritedFactsAreNotARouteWithoutAuthorization(r: Requirement, f: RouteFacts)
  requires !DemonstrationRecorded(r, f) && !f.localContractAuthorized
  ensures !RouteEstablishable(r, f)
{ }

// NOTE (C2): `r == Required` is NOT entailed by the demonstration flag alone —
// with a host-authorized LOCAL contract present the route is establishable for
// a not-required task too. The route still requires executor + workspace.
lemma F03C2_DemonstrationRequiresExecutorAndWorkspace(r: Requirement, f: RouteFacts)
  requires RouteEstablishable(r, f) && DemonstrationRecorded(r, f)
  ensures EffectiveExecutor(f) && EffectiveWorkspace(f)
  ensures f.executorPresent && f.workspaceAuthorized
{ }

lemma F03C2_LocalContractRequiresExecutorAndWorkspace(r: Requirement, f: RouteFacts)
  requires RouteEstablishable(r, f) && f.localContractAuthorized
  ensures EffectiveExecutor(f) && EffectiveWorkspace(f)
{ }

// --- F05 fresh refusal terminates admission before dispatch ---------------

lemma F05C2_FreshRefusalStopsBeforeDispatch(f: RouteFacts)
  requires !RouteEstablishable(Required, f)
  ensures StageAfter(Fresh, Required, f) == RefusedBeforeDispatch
{ }

lemma F05C2_LawfulRouteReachesDispatch(f: RouteFacts)
  requires RouteEstablishable(Required, f)
  ensures StageAfter(Fresh, Required, f) == Dispatched
{ }

// --- concrete inhabited worlds (non-vacuous) ------------------------------

lemma W_FreshNoRouteRefused()
  ensures Admit(Fresh, Required, RouteFacts(false, false, false, false, false, false)) == RefusedFreshUnroutable
{ }

lemma W_FreshDemonstrationAdmitted()
  ensures Admit(Fresh, Required, RouteFacts(true, true, true, false, false, false)) == Admitted
  ensures StageAfter(Fresh, Required, RouteFacts(true, true, true, false, false, false)) == Dispatched
{ }

lemma W_FreshLocalContractAdmitted()
  ensures Admit(Fresh, Required, RouteFacts(true, true, false, true, false, false)) == Admitted
{ }

lemma W_FreshRegistryOnlyRefused()
  ensures Admit(Fresh, Required, RouteFacts(true, true, false, false, false, false)) == RefusedFreshUnroutable
{ }

lemma W_RestoreWithoutRouteAdmitted()
  ensures Admit(Restore, Required, RouteFacts(true, true, false, false, false, false)) == Admitted
{ }

// --- C5-R2: the twelve restore keys, now expressed with EFFECTIVE facts ----
//
// The twelve C3 keys are `local=true` with `exec=false` or `ws=false` on a
// RESTORED occurrence. Their historical realization sits ON TOP OF a lawful
// first occurrence, so the session registries carry an INHERITED executor and
// an INHERITED workspace root. With those modelled, the route is establishable
// through the local contract — and ONLY because the effective facts exist.
lemma W_RestoreInheritedFactsLocalContractRoutes()
  ensures RouteEstablishable(Required, RouteFacts(false, false, false, true, true, true))
  ensures !RouteEstablishable(Required, RouteFacts(false, false, false, true, false, false))
  ensures !RouteEstablishable(Required, RouteFacts(false, false, false, true, true, false))
{ }

// Inherited facts alone are NOT a route: they carry no demonstration credit
// (DemonstrationRecorded requires NEW supply) and no local contract.
lemma W_RestoreInheritedFactsAloneAreNotARoute(r: Requirement)
  ensures !RouteEstablishable(r, RouteFacts(false, false, false, false, true, true))
{ }

// A COLD restore — nothing inherited — is not a route either.
lemma W_ColdRestoreLocalContractIsNotARoute()
  ensures !RouteEstablishable(Required, RouteFacts(false, false, false, true, false, false))
{ }

// C2: the production COUPLING, witnessed. A NOT-REQUIRED task obtains no
// demonstration credit (session-host.ts:5737), so the dedicated experimental
// profile alone is NOT a route for it — while an explicit requirement with the
// same facts IS routed (W_FreshDemonstrationAdmitted).
lemma W_NoRequirementDemonstrationIsNotARoute()
  ensures !RouteEstablishable(NotRequired, RouteFacts(true, true, true, false, false, false))
{ }
