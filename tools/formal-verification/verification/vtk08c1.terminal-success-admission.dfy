// ACT-CLINEMM-VTK-08-C1 — bounded deferred terminal-success admission model.
//
// Source binding: frozen-contract.md (SdkSessionEventCoordinator.
// reevaluateDeferredCompletionBarrier). The decision precedence below mirrors the
// actual return sites plus the final Elm completion-authority gate:
//   ownerStillRunning L3420 -> heldObligation L3524 -> outstandingAutonomousWork
//   L3658 -> perJobSuppressOriginatingCompletion L3711 -> unrecoverableSettled ->
//   unresolvedContainment -> Elm hold/failure L3929 -> containmentAtCommit L3971
//   -> commit L4016.
//
// Bounded: this is the DEFERRED admission relation only. It is not global
// commitment cardinality and not arbitrary scheduling liveness.

datatype Reason =
  | OwnerStillRunningReason
  | HeldObservationReason
  | OutstandingAutonomousWorkReason
  | PerJobSuppressReason
  | UnrecoverableSettledReason
  | UnresolvedContainmentReason
  | ElmHoldReason
  | ElmFailureReason
  | ContainmentAtCommitReason

datatype ElmAuthority = Authorize | ElmHold | ElmFailure

datatype Facts = Facts(
  ownerStillRunning: bool,
  perJobSuppress: bool,
  outstandingAutonomousWork: bool,
  unrecoverableSettled: bool,
  unresolvedContainment: bool,
  required: set<string>,      // O(s,k): required observation identities
  settled: set<string>,       // authoritatively settled subset
  optional: set<string>,      // optional/unrelated work: NEVER an admission input
  continuation: bool,         // continuation requested/delivered
  candidate: set<string>,     // held candidate identity (VCC-03I-R)
  elm: ElmAuthority,          // final completion-authority decision
  containmentAtCommit: bool
)

datatype Decision = Admit | Hold(reason: Reason)

// B_work: the work blockers that actually reach admission.
function B_work(s: Facts): set<Reason>
{
  (if s.ownerStillRunning then {OwnerStillRunningReason} else {}) +
  (if s.outstandingAutonomousWork then {OutstandingAutonomousWorkReason} else {}) +
  (if s.perJobSuppress then {PerJobSuppressReason} else {}) +
  (if s.unrecoverableSettled then {UnrecoverableSettledReason} else {}) +
  (if s.unresolvedContainment then {UnresolvedContainmentReason} else {}) +
  (if s.containmentAtCommit then {ContainmentAtCommitReason} else {})
}

// B_obs: required observations not yet authoritatively settled.
function B_obs(s: Facts): set<string>
{
  s.required - s.settled
}

predicate C(s: Facts)
{
  s.elm == Authorize
}

function Decide(s: Facts): Decision
{
  if s.ownerStillRunning then Hold(OwnerStillRunningReason)
  else if |B_obs(s)| > 0 then Hold(HeldObservationReason)
  else if s.outstandingAutonomousWork then Hold(OutstandingAutonomousWorkReason)
  else if s.perJobSuppress then Hold(PerJobSuppressReason)
  else if s.unrecoverableSettled then Hold(UnrecoverableSettledReason)
  else if s.unresolvedContainment then Hold(UnresolvedContainmentReason)
  else if s.elm == ElmHold then Hold(ElmHoldReason)
  else if s.elm == ElmFailure then Hold(ElmFailureReason)
  else if s.containmentAtCommit then Hold(ContainmentAtCommitReason)
  else Admit
}

// Authorized settlement of an identified subset A (never suppresses new work).
function Settle(s: Facts, A: set<string>): Facts
{
  Facts(s.ownerStillRunning, s.perJobSuppress, s.outstandingAutonomousWork,
        s.unrecoverableSettled, s.unresolvedContainment,
        s.required, s.settled + A, s.optional, s.continuation, s.candidate,
        s.elm, s.containmentAtCommit)
}

// Elm-HOLD re-registration preserves the held candidate identity (VCC-03I-R).
function ReRegister(s: Facts): Facts
{
  Facts(s.ownerStillRunning, s.perJobSuppress, s.outstandingAutonomousWork,
        s.unrecoverableSettled, s.unresolvedContainment,
        s.required, s.settled, s.optional, s.continuation, s.candidate,
        s.elm, s.containmentAtCommit)
}

// ---------------------------------------------------------------- T01
// Mandatory outstanding prevents success; matched control admits after
// valid qualification.
lemma T01_mandatory_outstanding_blocks(s: Facts)
  requires s.outstandingAutonomousWork
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  ensures Decide(s) == Hold(OutstandingAutonomousWorkReason)
  ensures Decide(s) != Admit
{
}

lemma T01_matched_control_admits(s: Facts)
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  ensures Decide(s) == Admit
{
}

// ---------------------------------------------------------------- T02
// Stale / wrong-oracle / wrong-subject evidence is NOT authoritatively
// settled (it is not in `settled`), so it does not authorize.
lemma T02_stale_evidence_blocks(s: Facts, i: string)
  requires i in B_obs(s)
  requires !s.ownerStillRunning
  ensures Decide(s) == Hold(HeldObservationReason)
  ensures Decide(s) != Admit
{
  assert |B_obs(s)| > 0;
}

lemma T02_valid_current_evidence_admits(s: Facts)
  requires |B_obs(s)| == 0
  requires !s.ownerStillRunning
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  ensures Decide(s) == Admit
{
}

// Independently vary the invalid identity while everything else is fixed.
lemma T02_identity_independence(s: Facts, i: string)
  requires i in s.required && !(i in s.settled)
  requires !s.ownerStillRunning
  ensures Decide(s) == Hold(HeldObservationReason)
{
  assert i in B_obs(s);
  assert |B_obs(s)| > 0;
}

// ---------------------------------------------------------------- T03
// Pending / recorded-but-unsettled blocks; actual settlement admits.
lemma T03_unsettled_blocks(s: Facts, i: string)
  requires i in s.required
  requires !(i in s.settled)
  requires !s.ownerStillRunning
  ensures Decide(s) == Hold(HeldObservationReason)
{
  assert i in B_obs(s);
  assert |B_obs(s)| > 0;
}

lemma T03_after_settlement_admits(s: Facts, A: set<string>)
  requires B_obs(s) <= A
  requires !s.ownerStillRunning
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  ensures Decide(Settle(s, A)) == Admit
{
  assert B_obs(Settle(s, A)) == s.required - (s.settled + A);
  assert B_obs(Settle(s, A)) == {};
  assert |B_obs(Settle(s, A))| == 0;
}

// ---------------------------------------------------------------- T04
// Settlement conserves blockers: H_after = H_before minus A.
lemma T04_settlement_conservation(s: Facts, A: set<string>)
  ensures B_obs(Settle(s, A)) == B_obs(s) - A
{
  assert B_obs(Settle(s, A)) == s.required - (s.settled + A);
}

lemma T04_settlement_preserves_work(s: Facts, A: set<string>)
  ensures B_work(Settle(s, A)) == B_work(s)
{
}

// Neither blocker domain is bypassed by clearing the other alone.
lemma T04_observation_blocks_regardless_of_work(s: Facts, A: set<string>)
  requires |B_obs(s)| > 0
  requires !s.ownerStillRunning
  ensures Decide(s) == Hold(HeldObservationReason)
{
  assert |B_obs(s)| > 0;
}

lemma T04_work_blocks_after_observations_settled(s: Facts, A: set<string>)
  requires B_obs(s) <= A
  requires s.outstandingAutonomousWork
  requires !s.ownerStillRunning
  ensures Decide(Settle(s, A)) == Hold(OutstandingAutonomousWorkReason)
{
  assert B_obs(Settle(s, A)) == {};
  assert |B_obs(Settle(s, A))| == 0;
}

// Multiple observation identities: settling one conserves the remaining.
lemma T04_partial_settlement_conserves_remaining(s: Facts, A: set<string>)
  requires |B_obs(s) - A| > 0
  requires !s.ownerStillRunning
  ensures Decide(Settle(s, A)) == Hold(HeldObservationReason)
{
  assert B_obs(Settle(s, A)) == B_obs(s) - A;
}

// ---------------------------------------------------------------- T05
// Optional/unrelated work is never invented as a blocker.
lemma T05_optional_is_ignored(s: Facts, extra: set<string>)
  ensures Decide(Facts(s.ownerStillRunning, s.perJobSuppress, s.outstandingAutonomousWork,
        s.unrecoverableSettled, s.unresolvedContainment, s.required, s.settled,
        s.optional + extra, s.continuation, s.candidate, s.elm, s.containmentAtCommit))
        == Decide(s)
{
}

lemma T05_success_reachable()
  ensures Decide(Facts(false, false, false, false, false, {}, {}, {}, false, {}, Authorize, false)) == Admit
  ensures B_work(Facts(false, false, false, false, false, {}, {}, {}, false, {}, Authorize, false)) == {}
  ensures |B_obs(Facts(false, false, false, false, false, {}, {}, {}, false, {}, Authorize, false))| == 0
{
}

// ---------------------------------------------------------------- T06
// Continuation alone neither grants success nor prevents later legitimate
// admission; the held candidate identity is conserved across re-registration.
lemma T06_continuation_does_not_grant_success(s: Facts)
  ensures Decide(Facts(s.ownerStillRunning, s.perJobSuppress, s.outstandingAutonomousWork,
        s.unrecoverableSettled, s.unresolvedContainment, s.required, s.settled,
        s.optional, !s.continuation, s.candidate, s.elm, s.containmentAtCommit))
        == Decide(s)
{
}

lemma T06_continuation_does_not_block_admission(s: Facts)
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  ensures Decide(Facts(s.ownerStillRunning, s.perJobSuppress, s.outstandingAutonomousWork,
        s.unrecoverableSettled, s.unresolvedContainment, s.required, s.settled,
        s.optional, !s.continuation, s.candidate, s.elm, s.containmentAtCommit)) == Admit
{
}

lemma T06_candidate_conserved_across_reregistration(s: Facts)
  ensures ReRegister(s).candidate == s.candidate
{
}

// ---------------------------------------------------------------- T07
// Exact decision/reason precedence on the declared domain.
lemma T07_owner_running_has_highest_precedence(s: Facts)
  requires s.ownerStillRunning
  ensures Decide(s) == Hold(OwnerStillRunningReason)
{
}

lemma T07_observation_outranks_work(s: Facts)
  requires !s.ownerStillRunning
  requires |B_obs(s)| > 0
  ensures Decide(s) == Hold(HeldObservationReason)
{
  assert |B_obs(s)| > 0;
}

lemma T07_work_outranks_elm_hold(s: Facts)
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires s.outstandingAutonomousWork
  ensures Decide(s) == Hold(OutstandingAutonomousWorkReason)
{
  assert |B_obs(s)| == 0;
}

lemma T07_elm_failure_never_admits(s: Facts)
  requires s.elm == ElmFailure
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  ensures Decide(s) == Hold(ElmFailureReason)
  ensures Decide(s) != Admit
{
  assert |B_obs(s)| == 0;
}

lemma T07_elm_hold_never_admits(s: Facts)
  requires s.elm == ElmHold
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  ensures Decide(s) == Hold(ElmHoldReason)
  ensures Decide(s) != Admit
{
  assert |B_obs(s)| == 0;
}

lemma T07_containment_at_commit_outranks_admission(s: Facts)
  requires s.elm == Authorize
  requires !s.ownerStillRunning
  requires |B_obs(s)| == 0
  requires !s.outstandingAutonomousWork
  requires !s.perJobSuppress
  requires !s.unrecoverableSettled
  requires !s.unresolvedContainment
  requires s.containmentAtCommit
  ensures Decide(s) == Hold(ContainmentAtCommitReason)
  ensures Decide(s) != Admit
{
  assert |B_obs(s)| == 0;
}

// ---------------------------------------------------------------- T08
// Bounded composition: admission implies both blocker projections are empty and
// the candidate predicate holds; the converse yields admission.
lemma T08_necessary_safety(s: Facts)
  ensures Decide(s) == Admit ==> B_work(s) == {} && B_obs(s) == {} && C(s)
{
}

lemma T08_sufficiency(s: Facts)
  requires B_work(s) == {} && B_obs(s) == {} && C(s)
  ensures Decide(s) == Admit
{
  assert !s.ownerStillRunning;
  assert !s.outstandingAutonomousWork;
  assert !s.perJobSuppress;
  assert !s.unrecoverableSettled;
  assert !s.unresolvedContainment;
  assert !s.containmentAtCommit;
  assert s.elm == Authorize;
  assert |B_obs(s)| == 0;
}

lemma T08_witness_admit()
  ensures Decide(Facts(false, false, false, false, false, {"o1"}, {"o1"}, {}, false, {"cand"}, Authorize, false)) == Admit
{
}

lemma T08_witness_blocked()
  ensures Decide(Facts(false, false, false, false, false, {"o1"}, {}, {}, false, {"cand"}, Authorize, false)) == Hold(HeldObservationReason)
{
}
