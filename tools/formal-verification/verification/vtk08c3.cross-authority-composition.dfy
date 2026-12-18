// ACT-CLINEMM-VTK-08-C3 — CORRECTED bounded cross-authority composition model.
//
// This model SUPPLEMENTS (does not rewrite) the historical C1
// (vtk08c1.terminal-success-admission.dfy) and C2
// (vtk08c2.mandatory-work-authority.dfy) models, which stay immutable.
//
// C2 load-bearing corrections addressed here:
//   P0 outstandingAutonomousWork omitted -> `Autonomous` carries ALL FOUR
//      source disjuncts (pendingPromptAuthorityUnknown, pendingPromptsKnown>0,
//      activeNotifyCount>0, perJobOutstandingNotifyWork), each independently
//      reachable and conserved.
//   P1 observation guard applied "by fiat" -> observation state lives at BOTH
//      its actual authorities: upstream terminal-ledger gate (Upstream.obs*)
//      and downstream deferred barrier (Downstream.obs*), modelled
//      INDEPENDENTLY.
//   P0 Admission conflated snapshots -> TWO distinct snapshot types, `Upstream`
//      (s_u, gate-evaluation facts) and `Downstream` (s_d, commit-decision
//      facts), linked by a correlated handoff `Handoff` and by the
//      SOURCE-BACKED freeze invariant (terminal_ledger_frozen,
//      Transition.elm:289): a released terminal ledger refuses re-registration
//      / qualification change, so the mandatory domain is conserved from
//      release to commit.
//   P1 M vs Q -> M is the kernel committed required set; Q is a separate
//      per-obligation current-evidence map; B_TWL = M \ Q.
//   P1 count/list guard -> HeldObs = (obsCount > 0) OR (obsUnavailable) OR
//      (B_OBS != {}): count-only, list-only and unreadable each hold alone.
//
// SOURCE BINDING (observed at HEAD abdea57be):
//   Upstream gate : task-work-ledger/session-host.ts taskWorkLedgerCompletionGate
//                   -> taskWorkLedgerCompletionHold
//                   -> evaluateTaskWorkLedgerCompletionHold; consumed by
//                   sdk/packages/agents/src/agent-runtime.ts
//                   AgentRuntime.getCompletionGateHold (:3780; success paths
//                   :4145 and :7529).
//   Freeze        : elm/task-work-ledger/src/Transition.elm (:289 / :2106);
//                   session-host.ts:2412.
//   Downstream    : sdk-session-event-coordinator.ts
//                   reevaluateDeferredCompletionBarrier (:3161), precedence in
//                   source order: ownerStillRunning; heldObligation (count OR
//                   ids); outstandingAutonomousWork; perJobSuppress; 
//                   unrecoverableSettled; unresolvedContainment;
//                   checkElmCompletionAuthority (:2747); CFC10AR01 containment
//                   revalidation (:3971); invalid candidate; then
//                   setTurnPhase("completed", ...,
//                   "session-event-turn-complete-completed") (:4016).
//
// DECLARED DOMAIN (bounded; deferred path only). Excluded: immediate
// turn_complete commit path (classified separately), global commitment
// cardinality, cross-owner/cross-epoch isolation, presentation exactly-once,
// unrestricted liveness.

datatype Evidence = Evidence(
  subjectCurrent: bool,
  oracleCurrent: bool,
  contractCurrent: bool
)

function EvidenceValid(e: Evidence): bool {
  e.subjectCurrent && e.oracleCurrent && e.contractCurrent
}

datatype Gate = TwlRelease | TwlHold | TwlTerminate

// ===========================================================================
// UPSTREAM SNAPSHOT (s_u): the TWL completion gate evaluation facts.
// ===========================================================================
datatype Upstream = Upstream(
  mandatory: set<string>,           // M: kernel committed required set
  evidence: map<string, Evidence>,  // per-obligation current evidence
  obsRequired: set<string>,         // terminal-ledger observation guard (ids)
  obsSettled: set<string>,
  obsCount: nat,                    // terminal-ledger observation guard (count)
  obsUnavailable: bool,             // unreadable authority holds (BJCC-02)
  terminalFrozen: bool              // terminal disposition committed (freeze)
)

function Q_u(s: Upstream): set<string> {
  set o | o in s.mandatory && o in s.evidence && EvidenceValid(s.evidence[o])
}

function B_TWL_u(s: Upstream): set<string> { s.mandatory - Q_u(s) }
function B_OBS_u(s: Upstream): set<string> { s.obsRequired - s.obsSettled }
function HeldObs_u(s: Upstream): bool {
  s.obsCount > 0 || s.obsUnavailable || B_OBS_u(s) != {}
}

function TwlGate(s: Upstream): Gate {
  if B_TWL_u(s) != {} then TwlHold
  else if HeldObs_u(s) then TwlHold
  else TwlRelease
}

predicate UpstreamRelease(s: Upstream) { TwlGate(s) == TwlRelease }

// The release commits the terminal disposition: the ledger is frozen.
function CommitRelease(s: Upstream): Upstream {
  Upstream(s.mandatory, s.evidence, s.obsRequired, s.obsSettled, s.obsCount,
           s.obsUnavailable, true)
}

// A frozen (terminal) ledger refuses re-registration (H02, TerminalLedgerFrozen).
function RegisterMandatory(s: Upstream, o: string): Upstream {
  if s.terminalFrozen then s
  else Upstream(s.mandatory + {o}, s.evidence, s.obsRequired, s.obsSettled,
                s.obsCount, s.obsUnavailable, s.terminalFrozen)
}

// A frozen ledger refuses a qualification / verification change too.
function Qualify(s: Upstream, o: string, e: Evidence): Upstream {
  if s.terminalFrozen then s
  else Upstream(s.mandatory, s.evidence[o := e], s.obsRequired, s.obsSettled,
                s.obsCount, s.obsUnavailable, s.terminalFrozen)
}

lemma CommitRelease_preserves_gate(s: Upstream)
  ensures TwlGate(CommitRelease(s)) == TwlGate(s)
  ensures B_TWL_u(CommitRelease(s)) == B_TWL_u(s)
  ensures HeldObs_u(CommitRelease(s)) == HeldObs_u(s)
{
}

lemma H02_frozen_refuses_registration(s: Upstream, o: string)
  requires s.terminalFrozen
  ensures RegisterMandatory(s, o) == s
  ensures B_TWL_u(RegisterMandatory(s, o)) == B_TWL_u(s)
{
}

lemma H02_frozen_refuses_qualification_change(s: Upstream, o: string, e: Evidence)
  requires s.terminalFrozen
  ensures Qualify(s, o, e) == s
{
}

lemma T08_freeze_conserves_mandatory_across_registrations(s: Upstream, o: string)
  requires s.terminalFrozen
  ensures B_TWL_u(RegisterMandatory(s, o)) == B_TWL_u(s)
{
}

// ===========================================================================
// DOWNSTREAM SNAPSHOT (s_d): the deferred completion barrier decision facts.
// ===========================================================================
datatype TSBlocker =
  | OwnerStillRunning
  | PerJobSuppress
  | UnrecoverableSettled
  | UnresolvedContainment

datatype ElmAuthority = Authorize | ElmHold | ElmFailure

// The FOUR source disjuncts of outstandingAutonomousWork
// (sdk-session-event-coordinator.ts:3403 / :6279).
datatype Autonomous = Autonomous(
  pendingPromptAuthorityUnknown: bool,
  pendingPromptsKnown: nat,
  activeNotifyCount: nat,
  perJobOutstandingNotifyWork: bool
)

function AutonomousOutstanding(a: Autonomous): bool {
  a.pendingPromptAuthorityUnknown ||
  a.pendingPromptsKnown > 0 ||
  a.activeNotifyCount > 0 ||
  a.perJobOutstandingNotifyWork
}

datatype Reason =
  | OwnerStillRunningReason
  | HeldObservationReason
  | AutonomousWorkReason
  | PerJobSuppressReason
  | UnrecoverableSettledReason
  | UnresolvedContainmentReason
  | ElmHoldReason
  | ElmFailureReason
  | ContainmentAtCommitReason
  | InvalidCandidateReason

datatype Decision = Admit | Hold(reason: Reason)

datatype Downstream = Downstream(
  mandatory: set<string>,           // M (for the cross-time composition)
  evidence: map<string, Evidence>,  // Q projection (cross-time)
  obsRequired: set<string>,         // heldObligation ids
  obsSettled: set<string>,
  obsCount: nat,                    // unconsumed owned terminal COUNT
  obsUnavailable: bool,             // unreadable provider holds
  autonomous: Autonomous,           // outstandingAutonomousWork disjuncts
  ts: set<TSBlocker>,               // owner/perJobSuppress/unrecoverable/containment
  elm: ElmAuthority,                // final selected Elm decision
  candidate: set<string>,           // held candidate identity (VCC-03I-R)
  candidateValid: bool,             // candidate / continuation identity validity
  containmentAtCommit: bool,        // CFC10AR01 final revalidation
  optional: set<string>,            // optional/unrelated: never an admission input
  terminalFrozen: bool              // freeze projection (cross-time)
)

function Q_d(s: Downstream): set<string> {
  set o | o in s.mandatory && o in s.evidence && EvidenceValid(s.evidence[o])
}

function B_TWL_d(s: Downstream): set<string> { s.mandatory - Q_d(s) }
function B_OBS_d(s: Downstream): set<string> { s.obsRequired - s.obsSettled }
function HeldObs_d(s: Downstream): bool {
  s.obsCount > 0 || s.obsUnavailable || B_OBS_d(s) != {}
}
function B_TS(s: Downstream): set<TSBlocker> { s.ts }
function C(s: Downstream): bool { s.candidate != {} && s.candidateValid }

// The deferred barrier decision in the observed source precedence.
function Decide(s: Downstream): Decision {
  if OwnerStillRunning in s.ts then Hold(OwnerStillRunningReason)
  else if HeldObs_d(s) then Hold(HeldObservationReason)
  else if AutonomousOutstanding(s.autonomous) then Hold(AutonomousWorkReason)
  else if PerJobSuppress in s.ts then Hold(PerJobSuppressReason)
  else if UnrecoverableSettled in s.ts then Hold(UnrecoverableSettledReason)
  else if UnresolvedContainment in s.ts then Hold(UnresolvedContainmentReason)
  else if s.elm == ElmHold then Hold(ElmHoldReason)
  else if s.elm == ElmFailure then Hold(ElmFailureReason)
  else if s.containmentAtCommit then Hold(ContainmentAtCommitReason)
  else if !C(s) then Hold(InvalidCandidateReason)
  else Admit
}

predicate CommitSuccess(s: Downstream) { Decide(s) == Admit }

// AUTHORISED observation settlement: only required, still-unsettled identities
// may be settled; the resulting outstanding count comes from the settlement
// authority (never invented here).
function SettleObs(s: Downstream, A: set<string>, remainingCount: nat): Downstream {
  Downstream(s.mandatory, s.evidence, s.obsRequired, s.obsSettled + A,
             remainingCount, false, s.autonomous, s.ts, s.elm, s.candidate,
             s.candidateValid, s.containmentAtCommit, s.optional, s.terminalFrozen)
}

// Clearing an autonomous-work disjunct (the producer settles it).
function ClearAutonomous(s: Downstream, next: Autonomous): Downstream {
  Downstream(s.mandatory, s.evidence, s.obsRequired, s.obsSettled, s.obsCount,
             s.obsUnavailable, next, s.ts, s.elm, s.candidate, s.candidateValid,
             s.containmentAtCommit, s.optional, s.terminalFrozen)
}

// Elm-HOLD / containment re-registration (VCC-03I-R): candidate PRESERVED.
function ReRegister(s: Downstream): Downstream {
  Downstream(s.mandatory, s.evidence, s.obsRequired, s.obsSettled, s.obsCount,
             s.obsUnavailable, s.autonomous, s.ts, ElmHold, s.candidate,
             s.candidateValid, s.containmentAtCommit, s.optional, s.terminalFrozen)
}

function AuthorizeElm(s: Downstream): Downstream {
  Downstream(s.mandatory, s.evidence, s.obsRequired, s.obsSettled, s.obsCount,
             s.obsUnavailable, s.autonomous, s.ts, Authorize, s.candidate,
             s.candidateValid, s.containmentAtCommit, s.optional, s.terminalFrozen)
}

// ===========================================================================
// CORRELATED HANDOFF (k_u, k_d) and the source-backed freeze conservation.
// ===========================================================================
datatype Handoff = Handoff(
  kUpstream: string,
  kDownstream: string,
  correlated: bool
)

predicate IdentityCorrelated(h: Handoff) {
  h.correlated && h.kUpstream == h.kDownstream
}

// The cross-time composition: s_u is the release snapshot (frozen by release);
// s_d is the commit-decision snapshot. Freeze conservation links the mandatory
// domain across the two DISTINCT snapshots; observations are independent.
predicate ComposedCommit(s_u: Upstream, s_d: Downstream, h: Handoff) {
  UpstreamRelease(s_u) &&
  IdentityCorrelated(h) &&
  s_u.terminalFrozen &&
  s_d.terminalFrozen &&
  s_d.mandatory == s_u.mandatory &&
  s_d.evidence == s_u.evidence &&
  CommitSuccess(s_d)
}

function AvailableObs_u(s: Upstream): set<string> { s.obsRequired - s.obsSettled }
function AvailableObs_d(s: Downstream): set<string> { s.obsRequired - s.obsSettled }

// ---------------------------------------------------------------- T01
// Genuine mandatory work HOLDS the upstream gate; release excludes it.
lemma T01_gate_holds_on_mandatory_outstanding(s: Upstream)
  requires B_TWL_u(s) != {}
  ensures TwlGate(s) == TwlHold
  ensures !UpstreamRelease(s)
{
}

lemma T01_release_excludes_mandatory(s: Upstream)
  requires UpstreamRelease(s)
  ensures B_TWL_u(s) == {}
{
}

lemma T01_mandatory_child_witness_holds()
  ensures var s := Upstream({"mandatory-child"}, map[], {}, {}, 0, false, false);
          B_TWL_u(s) == {"mandatory-child"} && TwlGate(s) == TwlHold && !UpstreamRelease(s)
{
  var s := Upstream({"mandatory-child"}, map[], {}, {}, 0, false, false);
  assert B_TWL_u(s) == {"mandatory-child"};
  assert TwlGate(s) == TwlHold;
}

lemma T01_eligible_control_releases()
  ensures var s := Upstream({}, map[], {}, {}, 0, false, false);
          UpstreamRelease(s)
{
  var s := Upstream({}, map[], {}, {}, 0, false, false);
  assert B_TWL_u(s) == {};
  assert !HeldObs_u(s);
  assert TwlGate(s) == TwlRelease;
}

// ---------------------------------------------------------------- T02
// Currentness / wrong subject / wrong oracle / stale contract are represented
// in Q, not in a pre-cleared Boolean.
lemma T02_wrong_subject_does_not_qualify(s: Upstream, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].subjectCurrent
  ensures !(o in Q_u(s))
  ensures o in B_TWL_u(s)
{
  assert !EvidenceValid(s.evidence[o]);
}

lemma T02_wrong_oracle_does_not_qualify(s: Upstream, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].oracleCurrent
  ensures !(o in Q_u(s))
  ensures o in B_TWL_u(s)
{
}

lemma T02_stale_contract_does_not_qualify(s: Upstream, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].contractCurrent
  ensures !(o in Q_u(s))
  ensures o in B_TWL_u(s)
{
}

lemma T02_current_valid_evidence_qualifies(s: Upstream, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires EvidenceValid(s.evidence[o])
  ensures o in Q_u(s)
  ensures !(o in B_TWL_u(s))
{
}

lemma T02_invalid_evidence_cannot_release(s: Upstream, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !EvidenceValid(s.evidence[o])
  ensures o in B_TWL_u(s)
  ensures !UpstreamRelease(s)
{
  assert TwlGate(s) == TwlHold;
}

lemma T02_qualify_with_stale_evidence_does_not_release(s: Upstream, o: string, e: Evidence)
  requires o in s.mandatory
  requires !s.terminalFrozen
  requires !EvidenceValid(e)
  ensures o in B_TWL_u(Qualify(s, o, e))
  ensures !UpstreamRelease(Qualify(s, o, e))
{
}

lemma T02_qualify_with_current_evidence_releases_when_only_blocker(
  s: Upstream, o: string, e: Evidence)
  requires s.mandatory == {o}
  requires !s.terminalFrozen
  requires !HeldObs_u(s)
  requires EvidenceValid(e)
  ensures B_TWL_u(Qualify(s, o, e)) == {}
  ensures UpstreamRelease(Qualify(s, o, e))
{
  var s2 := Qualify(s, o, e);
  assert o in Q_u(s2);
  assert B_TWL_u(s2) == {};
  assert TwlGate(s2) == TwlRelease;
}

// ---------------------------------------------------------------- T03
// Authoritative SETTLEMENT is distinct from receipt/delivery.
lemma T03_unsettled_observation_holds(s: Downstream, o: string)
  requires o in B_OBS_d(s)
  ensures HeldObs_d(s)
  ensures !CommitSuccess(s)
{
  assert B_OBS_d(s) != {};
  assert Decide(s) != Admit;
}

lemma T03_receipt_is_not_settlement(s: Downstream, o: string)
  requires o in s.obsRequired && !(o in s.obsSettled)
  ensures o in B_OBS_d(s)
  ensures HeldObs_d(s)
  ensures !CommitSuccess(s)
{
}

lemma T03_settlement_conserves_remaining(s: Downstream, A: set<string>, c: nat)
  ensures B_OBS_d(SettleObs(s, A, c)) == B_OBS_d(s) - A
{
}

lemma T03_full_settlement_clears_observation_domain(s: Downstream, A: set<string>)
  requires B_OBS_d(s) <= A
  requires s.obsCount == 0
  requires !s.obsUnavailable
  ensures B_OBS_d(SettleObs(s, A, 0)) == {}
  ensures !HeldObs_d(SettleObs(s, A, 0))
{
  assert B_OBS_d(SettleObs(s, A, 0)) == {};
}

lemma T03_partial_settlement_still_holds(s: Downstream, A: set<string>, c: nat)
  requires B_OBS_d(s) - A != {}
  ensures HeldObs_d(SettleObs(s, A, c))
  ensures !CommitSuccess(SettleObs(s, A, c))
{
  assert B_OBS_d(SettleObs(s, A, c)) == B_OBS_d(s) - A;
}

lemma T03_count_only_holds(s: Downstream)
  requires s.obsCount > 0
  requires B_OBS_d(s) == {}
  ensures HeldObs_d(s)
  ensures !CommitSuccess(s)
{
}

lemma T03_list_only_holds(s: Downstream)
  requires s.obsCount == 0
  requires !s.obsUnavailable
  requires B_OBS_d(s) != {}
  ensures HeldObs_d(s)
  ensures !CommitSuccess(s)
{
}

lemma T03_unavailable_holds(s: Downstream)
  requires s.obsUnavailable
  ensures HeldObs_d(s)
  ensures !CommitSuccess(s)
{
}

// ---------------------------------------------------------------- T04
// The blocker domains are independent: settling one never touches the other.
lemma T04_clearing_autonomous_preserves_mandatory(s: Downstream, next: Autonomous)
  ensures B_TWL_d(ClearAutonomous(s, next)) == B_TWL_d(s)
  ensures B_OBS_d(ClearAutonomous(s, next)) == B_OBS_d(s)
  ensures B_TS(ClearAutonomous(s, next)) == B_TS(s)
{
}

lemma T04_settlement_preserves_mandatory(s: Downstream, A: set<string>, c: nat)
  ensures B_TWL_d(SettleObs(s, A, c)) == B_TWL_d(s)
  ensures B_TS(SettleObs(s, A, c)) == B_TS(s)
{
}

// ---------------------------------------------------------------- T05
lemma T05_optional_is_ignored(s: Downstream, extra: set<string>)
  ensures var s2 := Downstream(s.mandatory, s.evidence, s.obsRequired,
                          s.obsSettled, s.obsCount, s.obsUnavailable,
                          s.autonomous, s.ts, s.elm, s.candidate,
                          s.candidateValid, s.containmentAtCommit,
                          s.optional + extra, s.terminalFrozen);
          Decide(s2) == Decide(s) && B_TWL_d(s2) == B_TWL_d(s)
{
}

function QualifyD(s: Downstream, o: string, e: Evidence): Downstream {
  Downstream(s.mandatory, s.evidence[o := e], s.obsRequired, s.obsSettled,
             s.obsCount, s.obsUnavailable, s.autonomous, s.ts, s.elm,
             s.candidate, s.candidateValid, s.containmentAtCommit, s.optional,
             s.terminalFrozen)
}

lemma T05_unrelated_obligation_does_not_qualify_this_one(
  s: Downstream, o: string, other: string, e: Evidence)
  requires o in s.mandatory
  requires other != o
  ensures o in Q_d(QualifyD(s, other, e)) <==> o in Q_d(s)
{
}

lemma T05_success_reachable()
  ensures var s := Downstream({}, map[], {"o1"}, {"o1"}, 0, false,
                              Autonomous(false, 0, 0, false), {}, Authorize,
                              {"cand"}, true, false, {}, true);
          CommitSuccess(s) && B_TWL_d(s) == {} && !HeldObs_d(s)
{
  var s := Downstream({}, map[], {"o1"}, {"o1"}, 0, false,
                      Autonomous(false, 0, 0, false), {}, Authorize,
                      {"cand"}, true, false, {}, true);
  assert B_OBS_d(s) == {};
  assert !HeldObs_d(s);
  assert Decide(s) == Admit;
}

// ---------------------------------------------------------------- T06
lemma T06_reregister_preserves_candidate(s: Downstream)
  ensures ReRegister(s).candidate == s.candidate
  ensures ReRegister(s).candidateValid == s.candidateValid
  ensures B_TWL_d(ReRegister(s)) == B_TWL_d(s)
{
}

lemma T06_reregister_does_not_admit(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  ensures Decide(ReRegister(s)) == Hold(ElmHoldReason)
  ensures !CommitSuccess(ReRegister(s))
{
  assert ReRegister(s).elm == ElmHold;
}

lemma T06_invalid_candidate_cannot_admit(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  requires !C(s)
  ensures Decide(s) == Hold(InvalidCandidateReason)
  ensures !CommitSuccess(s)
{
}

lemma T06_later_authorize_with_same_candidate_admits(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires !s.containmentAtCommit
  requires C(s)
  ensures var resumed := ReRegister(s);
          var authorized := AuthorizeElm(resumed);
          authorized.candidate == s.candidate && CommitSuccess(authorized)
{
  var a := AuthorizeElm(ReRegister(s));
  assert a.elm == Authorize;
  assert a.candidate == s.candidate;
  assert Decide(a) == Admit;
}

// ---------------------------------------------------------------- T07
// Real precedence and nonsuccess outcomes, including the AUTONOMOUS-WORK
// disjuncts (C3 P0 correction).
lemma T07_owner_running_has_highest_precedence(s: Downstream)
  requires OwnerStillRunning in s.ts
  ensures Decide(s) == Hold(OwnerStillRunningReason)
{
}

lemma T07_observation_outranks_autonomous(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires HeldObs_d(s)
  ensures Decide(s) == Hold(HeldObservationReason)
{
}

lemma T07_autonomous_pending_unknown_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires s.autonomous.pendingPromptAuthorityUnknown
  ensures Decide(s) == Hold(AutonomousWorkReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_autonomous_pending_known_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires s.autonomous.pendingPromptsKnown > 0
  ensures Decide(s) == Hold(AutonomousWorkReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_autonomous_active_notify_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires s.autonomous.activeNotifyCount > 0
  ensures Decide(s) == Hold(AutonomousWorkReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_autonomous_per_job_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires s.autonomous.perJobOutstandingNotifyWork
  ensures Decide(s) == Hold(AutonomousWorkReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_autonomous_cleared_control_admits()
  ensures var s := Downstream({}, map[], {}, {}, 0, false,
                              Autonomous(false, 0, 0, false), {}, Authorize,
                              {"cand"}, true, false, {}, true);
          CommitSuccess(s)
{
  var s := Downstream({}, map[], {}, {}, 0, false,
                      Autonomous(false, 0, 0, false), {}, Authorize,
                      {"cand"}, true, false, {}, true);
  assert Decide(s) == Admit;
}

lemma T07_per_job_suppress_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires PerJobSuppress in s.ts
  ensures Decide(s) == Hold(PerJobSuppressReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_unrecoverable_settled_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires UnrecoverableSettled in s.ts
  ensures Decide(s) == Hold(UnrecoverableSettledReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_unresolved_containment_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires UnresolvedContainment in s.ts
  ensures Decide(s) == Hold(UnresolvedContainmentReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_elm_hold_never_admits(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == ElmHold
  ensures Decide(s) == Hold(ElmHoldReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_elm_failure_never_admits(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == ElmFailure
  ensures Decide(s) == Hold(ElmFailureReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_containment_at_commit_holds(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObs_d(s)
  requires !AutonomousOutstanding(s.autonomous)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == Authorize
  requires s.containmentAtCommit
  ensures Decide(s) == Hold(ContainmentAtCommitReason)
  ensures !CommitSuccess(s)
{
}

lemma T07_admission_implies_zero_count_and_empty_list(s: Downstream)
  requires CommitSuccess(s)
  ensures s.obsCount == 0
  ensures !s.obsUnavailable
  ensures B_OBS_d(s) == {}
{
}

lemma T07_admission_implies_autonomous_clear(s: Downstream)
  requires CommitSuccess(s)
  ensures !AutonomousOutstanding(s.autonomous)
{
}

lemma TSBlocker_exhaustive(b: TSBlocker)
  ensures b == OwnerStillRunning || b == PerJobSuppress ||
          b == UnrecoverableSettled || b == UnresolvedContainment
{
}

lemma TSBlockers_empty_from_negations(s: Downstream)
  requires !(OwnerStillRunning in s.ts)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  ensures s.ts == {}
{
  forall b: TSBlocker | b in s.ts
    ensures false
  {
    TSBlocker_exhaustive(b);
  }
}

// ---------------------------------------------------------------- T08
// Bounded CROSS-TIME composition over DISTINCT snapshots (s_u, s_d).

lemma T08_commit_implies_downstream_conjunction(s: Downstream)
  requires CommitSuccess(s)
  ensures B_TS(s) == {}
  ensures B_OBS_d(s) == {}
  ensures s.obsCount == 0
  ensures !s.obsUnavailable
  ensures !AutonomousOutstanding(s.autonomous)
  ensures C(s)
  ensures s.elm == Authorize
  ensures !s.containmentAtCommit
{
  assert Decide(s) == Admit;
  assert !(OwnerStillRunning in s.ts);
  assert !HeldObs_d(s);
  assert !AutonomousOutstanding(s.autonomous);
  assert !(PerJobSuppress in s.ts);
  assert !(UnrecoverableSettled in s.ts);
  assert !(UnresolvedContainment in s.ts);
  TSBlockers_empty_from_negations(s);
  assert s.elm != ElmHold;
  assert s.elm != ElmFailure;
  assert !s.containmentAtCommit;
  assert C(s);
  assert B_OBS_d(s) == {};
  assert s.obsCount == 0;
  assert !s.obsUnavailable;
}

lemma T08_freeze_conserves_B_TWL(s_u: Upstream, s_d: Downstream)
  requires s_u.terminalFrozen
  requires s_d.terminalFrozen
  requires s_d.mandatory == s_u.mandatory
  requires s_d.evidence == s_u.evidence
  ensures B_TWL_d(s_d) == B_TWL_u(s_u)
{
  assert Q_d(s_d) == Q_u(s_u);
}

lemma T08_cross_time_commit_safe(s_u: Upstream, s_d: Downstream, h: Handoff)
  requires ComposedCommit(s_u, s_d, h)
  ensures B_TWL_u(s_u) == {}
  ensures B_TWL_d(s_d) == {}
  ensures B_TS(s_d) == {}
  ensures B_OBS_d(s_d) == {}
  ensures s_d.obsCount == 0
  ensures !s_d.obsUnavailable
  ensures !AutonomousOutstanding(s_d.autonomous)
  ensures C(s_d)
  ensures s_d.elm == Authorize
  ensures !s_d.containmentAtCommit
{
  assert UpstreamRelease(s_u);
  assert B_TWL_u(s_u) == {};
  T08_freeze_conserves_B_TWL(s_u, s_d);
  T08_commit_implies_downstream_conjunction(s_d);
}

// HONESTY LEMMA (C2 correction): the deferred barrier (`Decide`) itself does
// NOT read the mandatory domain, so a downstream Admit alone does NOT exclude
// mandatory work. The exclusion comes from the upstream gate U + correlation.
lemma T08_barrier_alone_does_not_exclude_mandatory()
  ensures var s := Downstream({"mandatory-child"}, map[], {}, {}, 0, false,
                              Autonomous(false, 0, 0, false), {}, Authorize,
                              {"cand"}, true, false, {}, true);
          Decide(s) == Admit && B_TWL_d(s) != {}
{
  var s := Downstream({"mandatory-child"}, map[], {}, {}, 0, false,
                      Autonomous(false, 0, 0, false), {}, Authorize,
                      {"cand"}, true, false, {}, true);
  assert Decide(s) == Admit;
  assert B_TWL_d(s) == {"mandatory-child"};
}

// Conditional composition theorem: GIVEN release + correlation + freeze, the
// downstream commit yields the bounded conjunction.
lemma T08_conditional_composition(s_u: Upstream, s_d: Downstream, h: Handoff)
  requires UpstreamRelease(s_u)
  requires IdentityCorrelated(h)
  requires s_u.terminalFrozen
  requires s_d.terminalFrozen
  requires s_d.mandatory == s_u.mandatory
  requires s_d.evidence == s_u.evidence
  requires CommitSuccess(s_d)
  ensures B_TWL_d(s_d) == {} && B_TS(s_d) == {} && B_OBS_d(s_d) == {} &&
          C(s_d) && s_d.elm == Authorize && !s_d.containmentAtCommit
{
  T08_freeze_conserves_B_TWL(s_u, s_d);
  T08_commit_implies_downstream_conjunction(s_d);
}

// SUFFICIENCY: an otherwise-eligible correlated snapshot is admissible.
lemma T08_sufficiency(s_u: Upstream, s_d: Downstream, h: Handoff)
  requires UpstreamRelease(s_u)
  requires IdentityCorrelated(h)
  requires s_u.terminalFrozen
  requires s_d.terminalFrozen
  requires s_d.mandatory == s_u.mandatory
  requires s_d.evidence == s_u.evidence
  requires B_TS(s_d) == {}
  requires !HeldObs_d(s_d)
  requires !AutonomousOutstanding(s_d.autonomous)
  requires C(s_d)
  requires s_d.elm == Authorize
  requires !s_d.containmentAtCommit
  ensures CommitSuccess(s_d)
  ensures ComposedCommit(s_u, s_d, h)
{
  assert !(OwnerStillRunning in s_d.ts);
  assert !(PerJobSuppress in s_d.ts);
  assert !(UnrecoverableSettled in s_d.ts);
  assert !(UnresolvedContainment in s_d.ts);
  assert Decide(s_d) == Admit;
}

// Both clearing orders independently release the two domains.
lemma T08_work_then_observation_release(
  s_u: Upstream, s_d: Downstream, o: string, e: Evidence, A: set<string>)
  requires !s_u.terminalFrozen
  requires s_u.mandatory == {o}
  requires !HeldObs_u(s_u)
  requires EvidenceValid(e)
  requires B_OBS_d(s_d) <= A
  requires s_d.obsCount == 0
  requires !s_d.obsUnavailable
  ensures UpstreamRelease(CommitRelease(Qualify(s_u, o, e)))
  ensures !HeldObs_d(SettleObs(s_d, A, 0))
  ensures B_OBS_d(SettleObs(s_d, A, 0)) == {}
{
  var su2 := CommitRelease(Qualify(s_u, o, e));
  assert B_TWL_u(Qualify(s_u, o, e)) == {};
  assert TwlGate(Qualify(s_u, o, e)) == TwlRelease;
  assert TwlGate(su2) == TwlRelease;
  var sd2 := SettleObs(s_d, A, 0);
  assert B_OBS_d(sd2) == {};
  assert !HeldObs_d(sd2);
}

lemma T08_observation_then_work_release(
  s_u: Upstream, s_d: Downstream, o: string, e: Evidence, A: set<string>)
  requires !s_u.terminalFrozen
  requires s_u.mandatory == {o}
  requires !HeldObs_u(s_u)
  requires EvidenceValid(e)
  requires B_OBS_d(s_d) <= A
  requires s_d.obsCount == 0
  requires !s_d.obsUnavailable
  ensures !HeldObs_d(SettleObs(s_d, A, 0))
  ensures B_OBS_d(SettleObs(s_d, A, 0)) == {}
  ensures UpstreamRelease(CommitRelease(Qualify(s_u, o, e)))
{
  var sd2 := SettleObs(s_d, A, 0);
  assert B_OBS_d(sd2) == {};
  assert !HeldObs_d(sd2);
  var su2 := CommitRelease(Qualify(s_u, o, e));
  assert TwlGate(su2) == TwlRelease;
}
