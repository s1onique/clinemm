// ACT-CLINEMM-VTK-08-C5 — COMPLETION ADMISSION QUALIFICATION (successor model).
//
// This model SUPPLEMENTS the immutable predecessors and rewrites nothing:
//   vtk08c1.terminal-success-admission.dfy   (C1, bounded abstract relation)
//   vtk08c2.mandatory-work-authority.dfy     (C2, source-scoped upstream gate)
//   vtk08c3.cross-authority-composition.dfy  (C3, composed component model)
//
// WHAT C5 CORRECTS over C3 (the C4 residuals R1/R2/R3):
//   R2  C3 `T08_freeze_conserves_B_TWL` took `s_d.mandatory == s_u.mandatory`
//       and `s_d.evidence == s_u.evidence` as PREMISES. C5 replaces the premise
//       with a REAL allowed-transition relation `Step`/`Trace` and proves the
//       conservation INDUCTIVELY over every allowed transition (lemma
//       `FrozenTraceConservesLedger`), so the equality is a RESULT, not given.
//   R2  A qualification RECORD (`QualRecord`, accepted at verification time) is
//       modelled separately from EXTERNAL validity (`External`). Transitions
//       that change external validity provably do NOT touch the frozen record,
//       and the record is what admission reads.
//   R1  Handoff correlation is an explicit source-derived relation over the
//       event envelope identity, the ledger binding identity and the held
//       candidate identity/epoch — not an assumed boolean.
//   R4  `perJobOutstandingNotifyWork` is one of four independently reachable
//       autonomous-work disjuncts; each disjunct is separately proved to block.
//
// TWO AUTHORITIES, TWO MOMENTS (no atomic cross-authority snapshot):
//   s_u : the upstream TWL gate evaluation (`TwlGate`); `TwlRelease` is its
//         release decision.
//   s_d : the coordinator's deferred-barrier decision (`Decide`) immediately
//         preceding the permitted commit — a LATER state value.
//
// HONESTY THEOREM (preserved): the downstream barrier `Decide` does NOT consult
// the TWL mandatory domain. `T08_honesty_barrier_alone_admits` exhibits a state
// in which `Decide` admits while `B_TWL != {}`.
//
// EXTERNAL_VALIDITY_POLICY (source-derived): a qualification is admitted INTO
// the ledger only when the record matches the policy AND external evidence is
// current AT THAT MOMENT. Afterwards the RECORD is what the frozen ledger
// conserves; admission does not re-verify external freshness.
//
// DECLARED DOMAIN (bounded; deferred completion composition only). Excluded:
// the immediate turn-complete path, global commitment cardinality, cross-owner
// / cross-epoch isolation, unrestricted liveness, presentation exactly-once.
//
// SOURCE BINDING (resolved at ENTRY_HEAD 77819d7c8fa848eed60d861ade07703300e6cada):
//   Upstream gate   apps/vscode/src/sdk/task-work-ledger/session-host.ts
//                   `taskWorkLedgerCompletionGate` / `evaluateTaskWorkLedgerCompletionHold`
//                   (mandatoryOutstanding at :2765, terminal-ledger observation
//                   guard), installed at `completionPolicy.completionGate`
//                   (cline-session-factory.ts), consumed by
//                   sdk/packages/agents/src/agent-runtime.ts
//                   `AgentRuntime.getCompletionGateHold`.
//   Freeze          apps/vscode/elm/task-work-ledger/src/Transition.elm
//                   (`requireActive` -> `TerminalLedgerFrozen`).
//   Downstream      apps/vscode/src/sdk/sdk-session-event-coordinator.ts
//                   `reevaluateDeferredCompletionBarrier` (:3161); source order
//                   used by `Decide`: ownerStillRunning -> heldObligation ->
//                   outstandingAutonomousWork -> perJobSuppressOriginatingCompletion
//                   -> unrecoverableSettled -> unresolvedContainment -> final Elm
//                   completion authority -> CFC10AR01 containment revalidation ->
//                   held candidate validity/correlation -> commit writer
//                   `setTurnPhase("completed", ..., "session-event-turn-complete-completed")`.
//   Registry        apps/vscode/src/sdk/background-notify-coordinator.ts
//                   (owner-scoped unconsumed-terminal registry; count and list
//                   are two readers of ONE map — producer coherence).
//   Handoff         `RuntimeEventAdapter.translate` (@cline/core) ->
//                   `SdkSessionEventCoordinator.handleSessionEvent`.

// ===========================================================================
// 1. Policy, qualification records and EXTERNAL validity
// ===========================================================================

datatype Policy = Policy(
  requiredSubject: string,
  requiredOracle: string,
  requiredContract: string,
  requiredDependencies: set<string>
)

// The RECORD a successful verification commits into the ledger. It is the
// ledger-visible acceptance; it is NOT the external artifact.
datatype QualRecord = QualRecord(
  recordSubject: string,
  recordOracle: string,
  recordContract: string,
  recordDependencies: set<string>
)

function RecordValidFor(r: QualRecord, p: Policy): bool {
  r.recordSubject == p.requiredSubject &&
  r.recordOracle == p.requiredOracle &&
  r.recordContract == p.requiredContract &&
  p.requiredDependencies <= r.recordDependencies
}

// EXTERNAL validity at a MOMENT: artifact present, oracle available,
// dependencies still valid. Independent of the ledger record.
datatype External = External(
  artifactPresent: bool,
  oracleAvailable: bool,
  dependenciesValid: set<string>
)

function ExternalCurrentFor(e: External, p: Policy): bool {
  e.artifactPresent && e.oracleAvailable && p.requiredDependencies <= e.dependenciesValid
}

// ===========================================================================
// 2. The ledger RECORD (the frozen terminal ledger)
// ===========================================================================

datatype Ledger = Ledger(
  mandatory: set<string>,            // M: kernel committed required set
  records: map<string, QualRecord>,  // accepted qualification records
  terminal: bool,                    // terminal disposition committed: FREEZE
  revision: nat,                     // observable ledger revision
  policy: Policy                     // session-bound qualification policy
)

// Q: obligations whose committed RECORD matches the policy.
function Qualifying(l: Ledger): set<string> {
  set o | o in l.mandatory && o in l.records && RecordValidFor(l.records[o], l.policy)
}

// B_TWL = M \ Q.
function B_TWL(l: Ledger): set<string> {
  l.mandatory - Qualifying(l)
}

function LedgerFrozen(l: Ledger): bool { l.terminal }

// ===========================================================================
// 3. The runtime state sampled by the two authorities at their own moments
// ===========================================================================

datatype ElmDecision = ElmAuthorize | ElmHold | ElmFailure

datatype Runtime = Runtime(
  sessionId: string,                      // ledger binding identity
  taskId: string,                         // ledger binding identity
  ledger: Ledger,
  external: map<string, External>,        // external validity per obligation
  obsOutstanding: set<string>,            // owner-scoped unconsumed terminal ids
  obsUnavailable: bool,                   // unreadable authority holds (BJCC-02)
  ownerStillRunning: bool,                // hasRunningBackgroundJobForOwner
  pendingPromptAuthorityUnknown: bool,    // getPendingPromptCount unavailable
  pendingPromptsKnown: nat,               // known pending prompt count
  activeNotifyCount: nat,                 // getActiveNotifyCount for owner
  perJobOutstandingNotifyWork: bool,      // launched-job per-job notify work
  perJobSuppressOriginatingCompletion: bool,
  unrecoverableSettled: bool,
  unresolvedContainment: bool,
  containmentRevalidationFailed: bool,    // CFC10AR01 revalidation before commit
  elm: ElmDecision,                       // final Elm completion authority
  candidateOwnerSession: string,          // held deferred candidate owner
  candidateOwnerTask: string,
  candidateEpoch: nat,
  candidate: set<string>,                 // held candidate ids
  candidateValid: bool
)

// The autonomous-work predicate: FOUR source disjuncts, each independent.
function OutstandingAutonomousWork(s: Runtime): bool {
  s.pendingPromptAuthorityUnknown || s.pendingPromptsKnown > 0 ||
  s.activeNotifyCount > 0 || s.perJobOutstandingNotifyWork
}

// Observation veto. Count and list are two readers of ONE registry, so
// count/list coherence is a PRODUCER invariant (never an inconsistent pair).
function UnconsumedCount(s: Runtime): nat { |s.obsOutstanding| }
function HeldObs(s: Runtime): bool {
  UnconsumedCount(s) > 0 || s.obsUnavailable
}

lemma CountListProducerCoherent(s: Runtime)
  ensures UnconsumedCount(s) == |s.obsOutstanding|
  ensures UnconsumedCount(s) > 0 <==> s.obsOutstanding != {}
{
}

// ===========================================================================
// 4. UPSTREAM authority: the TWL completion gate evaluated at s_u
// ===========================================================================

datatype Gate = TwlRelease | TwlHold

function TwlGate(s: Runtime): Gate {
  if B_TWL(s.ledger) != {} then TwlHold
  else if HeldObs(s) then TwlHold
  else TwlRelease
}

predicate UpstreamRelease(s: Runtime) { TwlGate(s) == TwlRelease }

// ===========================================================================
// 5. The keyed handoff and the DOWNSTREAM authority evaluated at s_d
// ===========================================================================

// The event envelope identity that carries the runtime's own completion event.
datatype Handoff = Handoff(
  envelopeSession: string,
  envelopeTask: string,
  envelopeEpoch: nat
)

// Source-derived correlation: the envelope must carry THIS session's ledger
// binding identity AND the held candidate must be present, valid, owned by
// this binding and at the same epoch.
predicate Correlated(s: Runtime, h: Handoff) {
  h.envelopeSession == s.sessionId &&
  h.envelopeTask == s.taskId &&
  h.envelopeEpoch == s.candidateEpoch &&
  s.candidate != {} &&
  s.candidateValid &&
  s.candidateOwnerSession == s.sessionId &&
  s.candidateOwnerTask == s.taskId
}

datatype Reason =
  | OwnerStillRunning
  | HeldObligation
  | OutstandingAutonomousWorkReason
  | PerJobSuppressOriginating
  | UnrecoverableSettled
  | UnresolvedContainment
  | ElmHoldReason
  | ElmFailureReason
  | ContainmentRevalidationFailed
  | InvalidCandidate

datatype Decision = Admit | Hold(reason: Reason)

// Source order (`reevaluateDeferredCompletionBarrier`), derived from code.
// NOTE: B_TWL is NOT a conjunct here — see the T08 honesty theorem.
function Decide(s: Runtime, h: Handoff): Decision {
  if s.ownerStillRunning then Hold(OwnerStillRunning)
  else if HeldObs(s) then Hold(HeldObligation)
  else if OutstandingAutonomousWork(s) then Hold(OutstandingAutonomousWorkReason)
  else if s.perJobSuppressOriginatingCompletion then Hold(PerJobSuppressOriginating)
  else if s.unrecoverableSettled then Hold(UnrecoverableSettled)
  else if s.unresolvedContainment then Hold(UnresolvedContainment)
  else if s.elm == ElmHold then Hold(ElmHoldReason)
  else if s.elm == ElmFailure then Hold(ElmFailureReason)
  else if s.containmentRevalidationFailed then Hold(ContainmentRevalidationFailed)
  else if !Correlated(s, h) then Hold(InvalidCandidate)
  else Admit
}

predicate CommitPermitted(s: Runtime, h: Handoff) {
  Decide(s, h) == Admit
}

// ===========================================================================
// 6. ALLOWED TRANSITIONS — the bounded handoff's transition relation
// ===========================================================================

datatype Transition =
  | MarkTerminal                               // release commits terminal disposition
  | RegisterObligation(o: string)              // genuine new mandatory work
  | RecordQualification(o: string, r: QualRecord)
  | InvalidateQualification(o: string)
  | RegisterObservation(id: string)
  | SettleObservation(id: string)              // authoritative consumption
  | RecordReceipt(id: string)                  // receipt/delivery only: NOT settlement
  | ForeignSettle(id: string)                  // a FOREIGN owner's settlement
  | ForeignEvidence(o: string, r: QualRecord)  // foreign ledger / foreign subject record
  | HoldCandidate(session: string, task: string, epoch: nat, candidate: set<string>)
  | ReRegisterCandidate(epoch: nat)            // continuation re-registration
  | SetOwnerRunning(b: bool)
  | SetAutonomous(unknown: bool, prompts: nat, activeNotify: nat, perJob: bool)
  | SetPerJobSuppress(b: bool)
  | SetElm(e: ElmDecision)
  | SetContainment(unresolved: bool, revalidationFailed: bool)
  | MarkUnrecoverable(b: bool)
  | DropExternalArtifact(o: string)            // external artifact disappears

function ExternalAt(s: Runtime, o: string): External {
  if o in s.external then s.external[o] else External(false, false, {})
}

// A qualification attempt is accepted ONLY when the ledger is not frozen, the
// obligation is mandatory, the record matches the policy AND the external
// evidence is current at THIS moment.
function QualificationAccepted(s: Runtime, o: string, r: QualRecord): bool {
  !LedgerFrozen(s.ledger) &&
  o in s.ledger.mandatory &&
  RecordValidFor(r, s.ledger.policy) &&
  ExternalCurrentFor(ExternalAt(s, o), s.ledger.policy)
}

function Step(s: Runtime, t: Transition): Runtime {
  match t
  case MarkTerminal =>
    // The terminal disposition is committed ONCE: `requireActive` refuses any
    // further ledger mutation, including a second terminal commitment.
    if s.ledger.terminal then s
    else s.(ledger := s.ledger.(terminal := true, revision := s.ledger.revision + 1))
  case RegisterObligation(o) =>
    if LedgerFrozen(s.ledger) then s
    else s.(ledger := s.ledger.(mandatory := s.ledger.mandatory + {o},
                                 revision := s.ledger.revision + 1))
  case RecordQualification(o, r) =>
    if QualificationAccepted(s, o, r) then
      s.(ledger := s.ledger.(records := s.ledger.records[o := r],
                             revision := s.ledger.revision + 1))
    else s
  case InvalidateQualification(o) =>
    if LedgerFrozen(s.ledger) || !(o in s.ledger.records) then s
    else s.(ledger := s.ledger.(records := s.ledger.records - {o},
                                 revision := s.ledger.revision + 1))
  case RegisterObservation(id) =>
    s.(obsOutstanding := s.obsOutstanding + {id})
  case SettleObservation(id) =>
    s.(obsOutstanding := s.obsOutstanding - {id})
  case RecordReceipt(id) =>
    s
  case ForeignSettle(id) =>
    s
  case ForeignEvidence(o, r) =>
    s
  case HoldCandidate(session, task, epoch, candidate) =>
    s.(candidateOwnerSession := session, candidateOwnerTask := task,
      candidateEpoch := epoch, candidate := candidate, candidateValid := true)
  case ReRegisterCandidate(epoch) =>
    // Continuation re-registration CONSERVES the held candidate identity and
    // re-keys the epoch. It authorizes nothing on its own.
    s.(candidateEpoch := epoch)
  case SetOwnerRunning(b) =>
    s.(ownerStillRunning := b)
  case SetAutonomous(unknown, prompts, activeNotify, perJob) =>
    s.(pendingPromptAuthorityUnknown := unknown, pendingPromptsKnown := prompts,
      activeNotifyCount := activeNotify, perJobOutstandingNotifyWork := perJob)
  case SetPerJobSuppress(b) =>
    s.(perJobSuppressOriginatingCompletion := b)
  case SetElm(e) =>
    s.(elm := e)
  case SetContainment(unresolved, revalidationFailed) =>
    s.(unresolvedContainment := unresolved,
      containmentRevalidationFailed := revalidationFailed)
  case MarkUnrecoverable(b) =>
    s.(unrecoverableSettled := b)
  case DropExternalArtifact(o) =>
    // EXTERNAL change only. The frozen ledger record is NOT touched.
    s.(external := s.external[o := External(false, false, {})])
}

// A bounded trace of allowed transitions.
function Trace(s: Runtime, ts: seq<Transition>): Runtime
  decreases |ts|
{
  if |ts| == 0 then s else Trace(Step(s, ts[0]), ts[1..])
}

// The release -> commit sequence: the release freezes the ledger, then any
// sequence of allowed transitions; the commit decision is taken on the result.
function PostRelease(s_u: Runtime, ts: seq<Transition>): Runtime {
  Trace(Step(s_u, MarkTerminal), ts)
}

// ===========================================================================
// 7. TRANSITION-FRAME LEMMAS (proved, not assumed)
// ===========================================================================

// Every allowed transition either refuses to touch the frozen ledger or is a
// non-ledger effect. This is the STEP-LEVEL frame lemma.
lemma StepConservesFrozenLedger(s: Runtime, t: Transition, L: Ledger)
  requires s.ledger == L
  requires L.terminal
  ensures Step(s, t).ledger == L
{
  match t
  case MarkTerminal =>
  case RegisterObligation(o) =>
  case RecordQualification(o, r) =>
  case InvalidateQualification(o) =>
  case RegisterObservation(id) =>
  case SettleObservation(id) =>
  case RecordReceipt(id) =>
  case ForeignSettle(id) =>
  case ForeignEvidence(o, r) =>
  case HoldCandidate(session, task, epoch, candidate) =>
  case ReRegisterCandidate(epoch) =>
  case SetOwnerRunning(b) =>
  case SetAutonomous(unknown, prompts, activeNotify, perJob) =>
  case SetPerJobSuppress(b) =>
  case SetElm(e) =>
  case SetContainment(unresolved, revalidationFailed) =>
  case MarkUnrecoverable(b) =>
  case DropExternalArtifact(o) =>
}

// INDUCTIVE conservation over every allowed transition sequence (this is the
// T08 core: the record equality is PROVED, not premised).
lemma FrozenTraceConservesLedger(s: Runtime, ts: seq<Transition>)
  requires s.ledger.terminal
  ensures Trace(s, ts).ledger == s.ledger
  decreases |ts|
{
  if |ts| == 0 {
  } else {
    StepConservesFrozenLedger(s, ts[0], s.ledger);
    FrozenTraceConservesLedger(Step(s, ts[0]), ts[1..]);
  }
}

// Every allowed transition preserves the session/task BINDING identity (the
// ledger binding the correlation reads).
lemma StepConservesBindingIdentity(s: Runtime, t: Transition)
  ensures Step(s, t).sessionId == s.sessionId
  ensures Step(s, t).taskId == s.taskId
{
  match t
  case MarkTerminal =>
  case RegisterObligation(o) =>
  case RecordQualification(o, r) =>
  case InvalidateQualification(o) =>
  case RegisterObservation(id) =>
  case SettleObservation(id) =>
  case RecordReceipt(id) =>
  case ForeignSettle(id) =>
  case ForeignEvidence(o, r) =>
  case HoldCandidate(session, task, epoch, candidate) =>
  case ReRegisterCandidate(epoch) =>
  case SetOwnerRunning(b) =>
  case SetAutonomous(unknown, prompts, activeNotify, perJob) =>
  case SetPerJobSuppress(b) =>
  case SetElm(e) =>
  case SetContainment(unresolved, revalidationFailed) =>
  case MarkUnrecoverable(b) =>
  case DropExternalArtifact(o) =>
}

lemma TraceConservesBindingIdentity(s: Runtime, ts: seq<Transition>)
  ensures Trace(s, ts).sessionId == s.sessionId
  ensures Trace(s, ts).taskId == s.taskId
  decreases |ts|
{
  if |ts| == 0 {
  } else {
    StepConservesBindingIdentity(s, ts[0]);
    TraceConservesBindingIdentity(Step(s, ts[0]), ts[1..]);
  }
}

lemma MarkTerminalFreezes(s: Runtime)
  ensures Step(s, MarkTerminal).ledger.terminal
  ensures Step(s, MarkTerminal).ledger.mandatory == s.ledger.mandatory
  ensures Step(s, MarkTerminal).ledger.records == s.ledger.records
  ensures Step(s, MarkTerminal).ledger.policy == s.ledger.policy
  ensures Step(s, MarkTerminal).sessionId == s.sessionId
  ensures Step(s, MarkTerminal).taskId == s.taskId
{
}

// B_TWL reads ONLY the mandatory domain, the accepted record and the policy.
lemma B_TWL_eq_on_equiv(l1: Ledger, l2: Ledger)
  requires l1.mandatory == l2.mandatory
  requires l1.records == l2.records
  requires l1.policy == l2.policy
  ensures B_TWL(l1) == B_TWL(l2)
{
}

// ===========================================================================
// 8. NON-VACUITY WITNESSES (explicit constructed states — no reachability
//    premise, no assume)
// ===========================================================================

const P: Policy := Policy("SUBJ", "ORACLE", "CONTRACT", {"dep1"})
const E_OK: External := External(true, true, {"dep1"})
const E_NO_ARTIFACT: External := External(false, true, {"dep1"})
const R_OK: QualRecord := QualRecord("SUBJ", "ORACLE", "CONTRACT", {"dep1"})
const R_WRONG_SUBJECT: QualRecord := QualRecord("OTHER", "ORACLE", "CONTRACT", {"dep1"})
const R_WRONG_ORACLE: QualRecord := QualRecord("SUBJ", "OTHER", "CONTRACT", {"dep1"})
const R_WRONG_CONTRACT: QualRecord := QualRecord("SUBJ", "ORACLE", "OTHER", {"dep1"})
const R_MISSING_DEP: QualRecord := QualRecord("SUBJ", "ORACLE", "CONTRACT", {})
const R_FOREIGN_DEP: QualRecord := QualRecord("SUBJ", "ORACLE", "CONTRACT", {"otherDep"})

// A cleared, eligible runtime for the given ledger/observation set.
function Clean(ledger: Ledger, external: map<string, External>, ob: set<string>): Runtime {
  Runtime("S1", "T1", ledger, external, ob, false, false, false, 0, 0, false, false,
          false, false, false, ElmAuthorize, "S1", "T1", 7, {"cand-1"}, true)
}

// RELEASED ledger: `ob1` known and its RECORD matches the policy. NOT terminal
// (upstream release is evaluated before the freeze).
const L_RELEASED: Ledger := Ledger({"ob1"}, map["ob1" := R_OK], false, 4, P)
// BLOCKED ledger: `ob1` mandatory and no accepted record.
const L_BLOCKED: Ledger := Ledger({"ob1"}, map[], false, 3, P)

lemma T01_reachable_hold_and_legitimate_release()
  ensures B_TWL(L_BLOCKED) == {"ob1"}
  ensures TwlGate(Clean(L_BLOCKED, map[], {})) == TwlHold
  ensures B_TWL(L_RELEASED) == {}
  ensures TwlGate(Clean(L_RELEASED, map[], {})) == TwlRelease
{
}

// T05 non-vacuity: a matched positive commit exists.
lemma T05_reachable_matched_positive_commit()
  ensures Decide(Clean(L_RELEASED, map[], {}), Handoff("S1", "T1", 7)) == Admit
  ensures CommitPermitted(Clean(L_RELEASED, map[], {}), Handoff("S1", "T1", 7))
{
}

// T08 honesty: reachable ADMIT with a NON-EMPTY mandatory blocker domain.
lemma T08_honesty_barrier_alone_admits()
  ensures B_TWL(L_BLOCKED) == {"ob1"}
  ensures Decide(Clean(L_BLOCKED, map[], {}), Handoff("S1", "T1", 7)) == Admit
{
}

// A frozen (terminal) ledger reached through a REAL MarkTerminal transition.
function Frozen(): Runtime {
  Clean(Step(Clean(L_RELEASED, map["ob1" := E_OK], {}), MarkTerminal).ledger,
        map["ob1" := E_OK], {})
}

// ===========================================================================
// 9. T01 — composed upstream mandatory-work exclusion
// ===========================================================================

lemma T01_gate_holds_on_mandatory_outstanding(s: Runtime)
  requires B_TWL(s.ledger) != {}
  ensures TwlGate(s) == TwlHold
{
}

lemma T01_release_excludes_mandatory(s: Runtime)
  requires UpstreamRelease(s)
  ensures B_TWL(s.ledger) == {}
  ensures !HeldObs(s)
{
}

lemma T01_mandatory_child_witness_holds(s: Runtime, o: string)
  requires o in s.ledger.mandatory
  requires !(o in s.ledger.records)
  ensures o in B_TWL(s.ledger)
  ensures TwlGate(s) == TwlHold
{
}

// ===========================================================================
// 10. T02 — current qualifying evidence; RECORD vs EXTERNAL validity
// ===========================================================================

lemma T02_missing_record_blocks(s: Runtime, o: string)
  requires o in s.ledger.mandatory
  requires !(o in s.ledger.records)
  ensures o in B_TWL(s.ledger)
{
}

lemma T02_invalid_record_not_qualifying(l: Ledger, o: string)
  requires o in l.mandatory
  requires !(o in l.records && RecordValidFor(l.records[o], l.policy))
  ensures o in B_TWL(l)
{
}

lemma T02_wrong_subject_oracle_contract_or_dependency_blocks()
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_WRONG_SUBJECT], false, 2, P)) == {"ob1"}
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_WRONG_ORACLE], false, 2, P)) == {"ob1"}
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_WRONG_CONTRACT], false, 2, P)) == {"ob1"}
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_MISSING_DEP], false, 2, P)) == {"ob1"}
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_FOREIGN_DEP], false, 2, P)) == {"ob1"}
  // matched positive control for the SAME obligation
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_OK], false, 2, P)) == {}
{
}

// An attempted NEW qualification with stale/absent external evidence is refused
// (the obligation remains unsettled), even for a policy-matching record.
lemma T02_stale_external_refuses_new_qualification(s: Runtime, o: string, r: QualRecord)
  requires !ExternalCurrentFor(ExternalAt(s, o), s.ledger.policy)
  ensures Step(s, RecordQualification(o, r)).ledger == s.ledger
  ensures o in B_TWL(Step(s, RecordQualification(o, r)).ledger) <==> o in B_TWL(s.ledger)
{
}

lemma T02_current_external_qualification_accepted(s: Runtime, o: string, r: QualRecord)
  requires !s.ledger.terminal
  requires o in s.ledger.mandatory
  requires RecordValidFor(r, s.ledger.policy)
  requires ExternalCurrentFor(ExternalAt(s, o), s.ledger.policy)
  ensures !(o in B_TWL(Step(s, RecordQualification(o, r)).ledger))
  ensures Step(s, RecordQualification(o, r)).ledger.records[o] == r
{
}

// A FRESH-rejected attempt, then the SAME attempt accepted once the external
// evidence becomes current — the C2/CP04 discriminator in model form.
lemma T02_stale_rejected_then_current_accepted_then_released()
  ensures Step(Clean(L_BLOCKED, map["ob1" := E_NO_ARTIFACT], {}),
               RecordQualification("ob1", R_OK)).ledger.records == map[]
  ensures TwlGate(Step(Clean(L_BLOCKED, map["ob1" := E_NO_ARTIFACT], {}),
                        RecordQualification("ob1", R_OK))) == TwlHold
  ensures TwlGate(Step(Clean(L_BLOCKED, map["ob1" := E_OK], {}),
                        RecordQualification("ob1", R_OK))) == TwlRelease
{
}

// The frozen RECORD is independent of EXTERNAL validity: dropping the external
// artifact leaves the record and the admission decision unchanged.
lemma T02_external_change_does_not_retract_record()
  ensures Step(Frozen(), DropExternalArtifact("ob1")).ledger == Frozen().ledger
  ensures Step(Frozen(), DropExternalArtifact("ob1")).external["ob1"] == External(false, false, {})
  ensures B_TWL(Step(Frozen(), DropExternalArtifact("ob1")).ledger) == {}
  ensures Decide(Step(Frozen(), DropExternalArtifact("ob1")), Handoff("S1", "T1", 7)) == Admit
  ensures !ExternalCurrentFor(ExternalAt(Step(Frozen(), DropExternalArtifact("ob1")), "ob1"), P)
{
}

// ===========================================================================
// 11. T03 — required observation and ACTUAL settlement
// ===========================================================================

lemma T03_receipt_is_not_settlement(s: Runtime, id: string)
  ensures Step(s, RecordReceipt(id)) == s
  ensures Step(s, RecordReceipt(id)).obsOutstanding == s.obsOutstanding
{
}

lemma T03_settlement_is_authoritative(s: Runtime, id: string)
  ensures Step(s, SettleObservation(id)).obsOutstanding == s.obsOutstanding - {id}
{
}

lemma T03_unsettled_observation_holds(s: Runtime, id: string)
  requires id in s.obsOutstanding
  ensures HeldObs(s)
  ensures TwlGate(s) == TwlHold
{
}

lemma T03_foreign_settlement_clears_nothing(s: Runtime, id: string)
  ensures Step(s, ForeignSettle(id)) == s
{
}

lemma T03_unavailable_observation_holds(s: Runtime)
  requires s.obsUnavailable
  ensures TwlGate(s) == TwlHold
{
}

// ===========================================================================
// 12. T04 — independent blocker domains, both clearing orders, partial and
//          duplicate settlement
// ===========================================================================

function BothBlocked(): Runtime {
  // mandatory `ob1` unqualified AND an outstanding owned observation `job-x`
  Clean(L_BLOCKED, map["ob1" := E_OK], {"job-x"})
}

lemma T04_both_clearing_orders_release()
  // work-first: qualifying the work alone does NOT release (observation veto)
  ensures TwlGate(Trace(BothBlocked(), [RecordQualification("ob1", R_OK)])) == TwlHold
  // observation-first: settling the observation alone does NOT release (work veto)
  ensures TwlGate(Trace(BothBlocked(), [SettleObservation("job-x")])) == TwlHold
  // work then observation RELEASES
  ensures TwlGate(Trace(BothBlocked(), [RecordQualification("ob1", R_OK),
                                        SettleObservation("job-x")])) == TwlRelease
  // observation then work RELEASES
  ensures TwlGate(Trace(BothBlocked(), [SettleObservation("job-x"),
                                        RecordQualification("ob1", R_OK)])) == TwlRelease
{
}

lemma T04_clearing_one_domain_preserves_the_other()
  ensures Trace(BothBlocked(), [RecordQualification("ob1", R_OK)]).obsOutstanding == {"job-x"}
  ensures Trace(BothBlocked(), [SettleObservation("job-x")]).ledger == L_BLOCKED
{
}

lemma T04_partial_and_duplicate_settlement()
  // TWO required observation ids; settling ONE preserves the remaining identity
  ensures Trace(Clean(L_RELEASED, map[], {"job-1", "job-2"}),
                [SettleObservation("job-1")]).obsOutstanding == {"job-2"}
  ensures HeldObs(Trace(Clean(L_RELEASED, map[], {"job-1", "job-2"}),
                        [SettleObservation("job-1")]))
  // duplicate / replayed settlement is idempotent and clears nothing further
  ensures Trace(Clean(L_RELEASED, map[], {"job-1", "job-2"}),
                [SettleObservation("job-1"), SettleObservation("job-1")]).obsOutstanding == {"job-2"}
  // the final settlement drains the set exactly
  ensures Trace(Clean(L_RELEASED, map[], {"job-1", "job-2"}),
                [SettleObservation("job-1"), SettleObservation("job-2")]).obsOutstanding == {}
{
}

// ===========================================================================
// 13. T05 — reachable eligible success; optional/unrelated work
// ===========================================================================

lemma T05_nonmandatory_never_blocks(l: Ledger, o: string)
  requires !(o in l.mandatory)
  ensures !(o in B_TWL(l))
{
}

lemma T05_optional_and_unrelated_do_not_invent_local_blockers()
  // an optional obligation (not registered mandatory) cannot block release
  ensures B_TWL(Ledger({"ob1"}, map["ob1" := R_OK], false, 4, P)) == {}
  ensures TwlGate(Clean(L_RELEASED, map[], {})) == TwlRelease
  // a foreign settlement is an identity on the local state
  ensures Step(Clean(L_RELEASED, map[], {"job-x"}), ForeignSettle("job-foreign")).obsOutstanding == {"job-x"}
  // a foreign evidence record is an identity on the local ledger
  ensures Step(Clean(L_BLOCKED, map[], {}), ForeignEvidence("ob1", R_OK)).ledger == L_BLOCKED
{
}

// ===========================================================================
// 14. T06 — continuation / re-registration, candidate conservation
// ===========================================================================

lemma T06_reregistration_does_not_clear_a_blocker()
  ensures Decide(Step(Clean(L_RELEASED, map[], {"job-x"}), ReRegisterCandidate(7)),
                 Handoff("S1", "T1", 7)) == Hold(HeldObligation)
{
}

lemma T06_reregistration_conserves_the_held_candidate()
  ensures Step(Clean(L_RELEASED, map[], {}), ReRegisterCandidate(9)).candidate == {"cand-1"}
  ensures Step(Clean(L_RELEASED, map[], {}), ReRegisterCandidate(9)).candidateValid
  ensures Step(Clean(L_RELEASED, map[], {}), ReRegisterCandidate(9)).candidateOwnerSession == "S1"
{
}

lemma T06_stale_envelope_cannot_borrow_the_candidate()
  ensures Decide(Step(Clean(L_RELEASED, map[], {}), ReRegisterCandidate(9)),
                 Handoff("S1", "T1", 7)) == Hold(InvalidCandidate)
{
}

lemma T06_later_legitimate_admission_remains_possible()
  ensures Decide(Step(Clean(L_RELEASED, map[], {}), ReRegisterCandidate(9)),
                 Handoff("S1", "T1", 9)) == Admit
{
}

lemma T06_invalid_identity_cannot_borrow_the_candidate()
  ensures Decide(Clean(L_RELEASED, map[], {}), Handoff("S2", "T1", 7)) == Hold(InvalidCandidate)
  ensures Decide(Clean(L_RELEASED, map[], {}), Handoff("S1", "T2", 7)) == Hold(InvalidCandidate)
  ensures Decide(Clean(L_RELEASED, map[], {}) .(candidate := {}), Handoff("S1", "T1", 7)) == Hold(InvalidCandidate)
  ensures Decide(Clean(L_RELEASED, map[], {}) .(candidateValid := false), Handoff("S1", "T1", 7)) == Hold(InvalidCandidate)
{
}

// ===========================================================================
// 15. T07 — decision/reason precedence and every nonsuccess outcome reachable
// ===========================================================================

lemma T07_reason_reachability()
  // owner-liveness has precedence over the observation guard
  ensures Decide(Clean(L_RELEASED, map[], {"job-x"}).(ownerStillRunning := true),
                 Handoff("S1", "T1", 7)) == Hold(OwnerStillRunning)
  ensures Decide(Clean(L_RELEASED, map[], {"job-x"}), Handoff("S1", "T1", 7)) == Hold(HeldObligation)
  ensures Decide(Clean(L_RELEASED, map[], {}).(perJobSuppressOriginatingCompletion := true),
                 Handoff("S1", "T1", 7)) == Hold(PerJobSuppressOriginating)
  ensures Decide(Clean(L_RELEASED, map[], {}).(unrecoverableSettled := true),
                 Handoff("S1", "T1", 7)) == Hold(UnrecoverableSettled)
  ensures Decide(Clean(L_RELEASED, map[], {}).(unresolvedContainment := true),
                 Handoff("S1", "T1", 7)) == Hold(UnresolvedContainment)
  ensures Decide(Clean(L_RELEASED, map[], {}).(elm := ElmHold), Handoff("S1", "T1", 7)) == Hold(ElmHoldReason)
  ensures Decide(Clean(L_RELEASED, map[], {}).(elm := ElmFailure), Handoff("S1", "T1", 7)) == Hold(ElmFailureReason)
  ensures Decide(Clean(L_RELEASED, map[], {}).(containmentRevalidationFailed := true),
                 Handoff("S1", "T1", 7)) == Hold(ContainmentRevalidationFailed)
{
}

// Each of the FOUR autonomous-work disjuncts blocks on its own, with the other
// three FALSE (independent influence), and clearing it restores admission.
lemma T07_each_autonomous_disjunct_blocks_independently()
  ensures Decide(Trace(Clean(L_RELEASED, map[], {}), [SetAutonomous(true, 0, 0, false)]),
                 Handoff("S1", "T1", 7)) == Hold(OutstandingAutonomousWorkReason)
  ensures Decide(Trace(Clean(L_RELEASED, map[], {}), [SetAutonomous(false, 1, 0, false)]),
                 Handoff("S1", "T1", 7)) == Hold(OutstandingAutonomousWorkReason)
  ensures Decide(Trace(Clean(L_RELEASED, map[], {}), [SetAutonomous(false, 0, 1, false)]),
                 Handoff("S1", "T1", 7)) == Hold(OutstandingAutonomousWorkReason)
  ensures Decide(Trace(Clean(L_RELEASED, map[], {}), [SetAutonomous(false, 0, 0, true)]),
                 Handoff("S1", "T1", 7)) == Hold(OutstandingAutonomousWorkReason)
  // PER-JOB disjunct cleared through the respectable producer transition
  ensures Decide(Trace(Clean(L_RELEASED, map[], {}),
                       [SetAutonomous(false, 0, 0, true), SetAutonomous(false, 0, 0, false)]),
                 Handoff("S1", "T1", 7)) == Admit
{
}

lemma T07_precedence_is_source_order()
  ensures Decide(Clean(L_RELEASED, map[], {"job-x"}).(pendingPromptAuthorityUnknown := true),
                 Handoff("S1", "T1", 7)) == Hold(HeldObligation)
  ensures Decide(Clean(L_RELEASED, map[], {}).(perJobOutstandingNotifyWork := true)
                   .(perJobSuppressOriginatingCompletion := true),
                 Handoff("S1", "T1", 7)) == Hold(OutstandingAutonomousWorkReason)
  ensures Decide(Clean(L_RELEASED, map[], {}).(elm := ElmFailure)
                   .(containmentRevalidationFailed := true),
                 Handoff("S1", "T1", 7)) == Hold(ElmFailureReason)
{
}

// ===========================================================================
// 16. T08 — bounded cross-time composition
// ===========================================================================

// The upstream release excludes the mandatory domain, and the frozen RECORD
// conserves it across EVERY allowed transition sequence (inductive).
lemma T08_release_conserves_domain_to_commit(s_u: Runtime, ts: seq<Transition>)
  requires UpstreamRelease(s_u)
  ensures B_TWL(s_u.ledger) == {}
  ensures PostRelease(s_u, ts).ledger.mandatory == s_u.ledger.mandatory
  ensures PostRelease(s_u, ts).ledger.records == s_u.ledger.records
  ensures PostRelease(s_u, ts).ledger.policy == s_u.ledger.policy
  ensures PostRelease(s_u, ts).ledger.terminal
  ensures B_TWL(PostRelease(s_u, ts).ledger) == {}
  ensures PostRelease(s_u, ts).sessionId == s_u.sessionId
  ensures PostRelease(s_u, ts).taskId == s_u.taskId
{
  MarkTerminalFreezes(s_u);
  FrozenTraceConservesLedger(Step(s_u, MarkTerminal), ts);
  B_TWL_eq_on_equiv(PostRelease(s_u, ts).ledger, s_u.ledger);
  TraceConservesBindingIdentity(Step(s_u, MarkTerminal), ts);
}

// Mandatory exclusion AT A PERMITTED COMMIT, plus the correlation requirement.
lemma T08_mandatory_exclusion_at_permitted_commit(s_u: Runtime, ts: seq<Transition>, h: Handoff)
  requires UpstreamRelease(s_u)
  requires CommitPermitted(PostRelease(s_u, ts), h)
  ensures B_TWL(PostRelease(s_u, ts).ledger) == {}
  ensures Correlated(PostRelease(s_u, ts), h)
  ensures h.envelopeSession == s_u.sessionId
  ensures h.envelopeTask == s_u.taskId
{
  T08_release_conserves_domain_to_commit(s_u, ts);
}

// The freeze refuses genuine new mandatory work and qualification change on a
// TERMINAL ledger, with a NONTERMINAL positive control for the same operation.
lemma T08_freeze_refuses_terminal_mutation_with_nonterminal_control()
  ensures Step(Frozen(), RegisterObligation("ob2")).ledger == Frozen().ledger
  ensures Step(Frozen(), RecordQualification("ob1", R_OK)).ledger == Frozen().ledger
  ensures Step(Frozen(), InvalidateQualification("ob1")).ledger == Frozen().ledger
  // positive control: the SAME transition is accepted on a nonterminal ledger
  ensures Step(Clean(L_RELEASED, map["ob1" := E_OK], {}),
               RegisterObligation("ob2")).ledger.mandatory == {"ob1", "ob2"}
  ensures Step(Clean(L_RELEASED, map["ob1" := E_OK], {}),
               InvalidateQualification("ob1")).ledger.records == map[]
{
}

// A mismatched target identity cannot authorize the matched target, while the
// matched envelope still admits (correlation discriminator, model form).
lemma T08_mismatched_target_cannot_commit_matched_target()
  ensures Decide(Frozen(), Handoff("S1-MISMATCH", "T1", 7)) == Hold(InvalidCandidate)
  ensures Decide(Frozen(), Handoff("S1", "T1", 8)) == Hold(InvalidCandidate)
  ensures Decide(Frozen(), Handoff("S1", "T1", 7)) == Admit
{
}

// A counterfactual WITHOUT the freeze: release followed by a genuine new
// mandatory registration re-blocks. This is the counterexample that shows the
// FREEZE is LOAD-BEARING for the conservation proved in T08.
lemma T08_release_without_freeze_permits_reblocking(s_u: Runtime)
  requires UpstreamRelease(s_u)
  requires !s_u.ledger.terminal
  requires !("ob-new" in s_u.ledger.records)
  ensures B_TWL(s_u.ledger) == {}
  ensures B_TWL(Trace(s_u, [RegisterObligation("ob-new")]).ledger) == {"ob-new"}
{
}
