// ACT-CLINEMM-VTK-08-C2 — CORRECTED bounded contract:
// mandatory TWL work versus authorised deferred terminal completion.
//
// This model REPLACES (does not relabel) the C1 abstract relation
// (vtk08c1.terminal-success-admission.dfy, preserved as historical V1
// evidence). The C1 model substituted coordinator predicates for mandatory
// work, folded evidence validity into a presumed settled set and modelled
// candidate re-registration as an identity transformation.
//
// WHAT THIS MODEL IS BOUND TO (source-validated at HEAD a4e0268, W1/W2)
// ---------------------------------------------------------------------
//   M(s,k)      obligations the TWL policy REQUIRES for the target: the
//               committed mandatory outstanding set produced by the real
//               ledger kernel (progress-projection readMandatoryOutstanding /
//               deriveTwlProgress) — NOT the coordinator's autonomous-work
//               flags.
//   Q(s,k,o)    CURRENT authoritative qualification of obligation o: it holds
//               exactly when a qualification record exists for o AND its
//               subject, oracle and dependency contract are current
//               (EvidenceValid). Stale / wrong-subject / wrong-oracle
//               evidence therefore cannot qualify.
//   B_TWL(s)    = M(s) \ Q(s): genuinely mandatory, not currently qualified.
//   U(s)        = TwlGate(s) == TwlRelease: the UPSTREAM TWL completion gate
//               (taskWorkLedgerCompletionGate, installed at
//               completionPolicy.completionGate, consumed by the SDK runtime at
//               AgentRuntime.getCompletionGateHold — the real completion
//               decision seam). W2 evidence A01/A02/A03 verifies this gate
//               holds on genuine mandatory outstanding work and releases only
//               after a real authorised settlement.
//   B_TS(s)     = the source-bound coordinator blockers of
//               reevaluateDeferredCompletionBarrier (ownerStillRunning,
//               perJobSuppress, unrecoverableSettled, unresolvedContainment).
//   B_OBS(s)    = required observations not authoritatively settled, guarded
//               EXACTLY as production evaluates the fact:
//               HeldObservation(s) = obsCount > 0 OR (B_OBS(s) nonempty).
//   C(s)        = valid correlated candidate identity (held candidate, retreg
//               VCC-03I-R, and a valid continuation/candidate identity).
//   E(s)        = the final selected Elm completion-authority decision.
//   Admit       = the authoritative successful commit (setTurnPhase("completed",
//               "session-event-turn-complete-completed")) — not a receipt, not
//               a request, not a candidate and not a presentation.
//
// DECLARED DOMAIN (bounded, not global): deferred terminal-success admission of
// the VS Code SdkSessionEventCoordinator.revaluateDeferredCompletionBarrier
// subject to the upstream TWL completion gate. Excluded: global commitment
// cardinality, cross-owner/cross-epoch isolation, presentation exactly-once,
// unrestricted liveness, and the immediate turn_complete path (classified
// separately).
//
// The honest structural fact this model records (T08 honesty lemma): the
// deferred barrier itself does NOT read B_TWL, so "Decide == Admit" alone does
// NOT imply B_TWL = {}. The exclusion is UPSTREAM, through U; Admission below
// is therefore the composition Decide(s) == Admit && U(s).

datatype TSBlocker =
  | OwnerStillRunning
  | PerJobSuppress
  | UnrecoverableSettled
  | UnresolvedContainment

datatype ElmAuthority = Authorize | ElmHold | ElmFailure

// A qualification record: current only when ALL THREE contract dimensions are
// current. Wrong subject, wrong oracle or a stale dependency contract invalidates.
datatype Evidence = Evidence(
  subjectCurrent: bool,
  oracleCurrent: bool,
  contractCurrent: bool
)

function EvidenceValid(e: Evidence): bool {
  e.subjectCurrent && e.oracleCurrent && e.contractCurrent
}

datatype Facts = Facts(
  mandatory: set<string>,          // M(s): obligations the TWL policy requires
  evidence: map<string, Evidence>, // per-obligation qualification record
  ts: set<TSBlocker>,              // B_TS: coordinator blockers
  obsRequired: set<string>,        // required observation identities
  obsSettled: set<string>,         // authoritatively settled observations
  obsCount: nat,                   // unconsumed owned terminal result COUNT
  elm: ElmAuthority,               // final selected Elm decision
  candidate: set<string>,          // held candidate identity (VCC-03I-R)
  candidateValid: bool,            // candidate / continuation identity validity
  containmentAtCommit: bool,       // CFC10AR01 final revalidation
  optional: set<string>            // optional / unrelated: never an admission input
)

datatype Gate = TwlRelease | TwlHold | TwlTerminate

datatype Reason =
  | OwnerStillRunningReason
  | HeldObservationReason
  | PerJobSuppressReason
  | UnrecoverableSettledReason
  | UnresolvedContainmentReason
  | ElmHoldReason
  | ElmFailureReason
  | InvalidCandidateReason
  | ContainmentAtCommitReason

datatype Decision = Admit | Hold(reason: Reason)

function Q(s: Facts): set<string> {
  set o | o in s.mandatory && o in s.evidence && EvidenceValid(s.evidence[o])
}

function B_TWL(s: Facts): set<string> { s.mandatory - Q(s) }

function B_OBS(s: Facts): set<string> { s.obsRequired - s.obsSettled }

// PRODUCTION guard: count > 0 OR list non-empty. Either alone holds.
function HeldObservation(s: Facts): bool { s.obsCount > 0 || B_OBS(s) != {} }

function C(s: Facts): bool { s.candidate != {} && s.candidateValid }

function B_TS(s: Facts): set<TSBlocker> { s.ts }

// U(s): the UPSTREAM TWL completion gate (W2 A01–A03 evidence):
//   - it HOLDS while any mandatory obligation is unqualified (B_TWL nonempty);
//   - it HOLDS while the observation guard is true;
//   - it RELEASES only when both domains are cleared.
function TwlGate(s: Facts): Gate {
  if B_TWL(s) != {} then TwlHold
  else if HeldObservation(s) then TwlHold
  else TwlRelease
}

predicate UpstreamAuthorized(s: Facts) { TwlGate(s) == TwlRelease }

// The deferred barrier decision, in the observed source precedence.
function Decide(s: Facts): Decision {
  if OwnerStillRunning in s.ts then Hold(OwnerStillRunningReason)
  else if HeldObservation(s) then Hold(HeldObservationReason)
  else if PerJobSuppress in s.ts then Hold(PerJobSuppressReason)
  else if UnrecoverableSettled in s.ts then Hold(UnrecoverableSettledReason)
  else if UnresolvedContainment in s.ts then Hold(UnresolvedContainmentReason)
  else if s.elm == ElmHold then Hold(ElmHoldReason)
  else if s.elm == ElmFailure then Hold(ElmFailureReason)
  else if s.containmentAtCommit then Hold(ContainmentAtCommitReason)
  else if !C(s) then Hold(InvalidCandidateReason)
  else Admit
}

// The bounded ADMISSION relation: the deferred barrier admits AND the upstream
// TWL completion gate has released for the same subject.
predicate Admission(s: Facts) { Decide(s) == Admit && UpstreamAuthorized(s) }

// AUTHORISED observation settlement: only identities that are required and
// still unsettled may be settled; the resulting outstanding count is supplied
// by the settlement authority (never invented here).
function SettleObs(s: Facts, A: set<string>, remainingCount: nat): Facts {
  Facts(s.mandatory, s.evidence, s.ts, s.obsRequired, s.obsSettled + A, remainingCount,
        s.elm, s.candidate, s.candidateValid, s.containmentAtCommit, s.optional)
}

// AUTHORISED qualification: a current evidence record for a required
// obligation. The record replaces the obligation's prior record.
function Qualify(s: Facts, o: string, e: Evidence): Facts {
  Facts(s.mandatory, s.evidence[o := e], s.ts, s.obsRequired, s.obsSettled, s.obsCount,
        s.elm, s.candidate, s.candidateValid, s.containmentAtCommit, s.optional)
}

// Elm-HOLD / containment re-registration (VCC-03I-R): the candidate is
// PRESERVED, the run is HELD (Elm withhold) and nothing else is altered.
function ReRegister(s: Facts): Facts {
  Facts(s.mandatory, s.evidence, s.ts, s.obsRequired, s.obsSettled, s.obsCount,
        ElmHold, s.candidate, s.candidateValid, s.containmentAtCommit, s.optional)
}

// ---------------------------------------------------------------- T01
// Genuine mandatory work HOLDS the upstream gate; admission excludes it.
lemma T01_gate_holds_on_mandatory_outstanding(s: Facts)
  requires B_TWL(s) != {}
  ensures TwlGate(s) == TwlHold
  ensures !UpstreamAuthorized(s)
{
}

lemma T01_admission_requires_no_mandatory_outstanding(s: Facts)
  requires Admission(s)
  ensures B_TWL(s) == {}
{
}

lemma T01_mandatory_child_witness_holds()
  ensures var s := Facts({"mandatory-child"}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
          B_TWL(s) == {"mandatory-child"} && TwlGate(s) == TwlHold && !Admission(s)
{
  var s := Facts({"mandatory-child"}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
  assert B_TWL(s) == {"mandatory-child"};
  assert TwlGate(s) == TwlHold;
  assert !UpstreamAuthorized(s);
}

lemma T01_eligible_control_admits()
  ensures var s := Facts({}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
          Admission(s) && B_TWL(s) == {}
{
  var s := Facts({}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
  assert B_TWL(s) == {};
  assert TwlGate(s) == TwlRelease;
  assert Decide(s) == Admit;
}

// ---------------------------------------------------------------- T02
// Currentness / wrong subject / wrong oracle are represented in Q, not in a
// pre-cleared Boolean.
lemma T02_wrong_subject_does_not_qualify(s: Facts, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].subjectCurrent
  ensures !(o in Q(s))
  ensures o in B_TWL(s)
{
  assert !EvidenceValid(s.evidence[o]);
}

lemma T02_wrong_oracle_does_not_qualify(s: Facts, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].oracleCurrent
  ensures !(o in Q(s))
  ensures o in B_TWL(s)
{
}

lemma T02_stale_contract_does_not_qualify(s: Facts, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !s.evidence[o].contractCurrent
  ensures !(o in Q(s))
  ensures o in B_TWL(s)
{
}

lemma T02_current_valid_evidence_qualifies(s: Facts, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires EvidenceValid(s.evidence[o])
  ensures o in Q(s)
  ensures !(o in B_TWL(s))
{
}

lemma T02_invalid_evidence_cannot_admit(s: Facts, o: string)
  requires o in s.mandatory
  requires o in s.evidence
  requires !EvidenceValid(s.evidence[o])
  ensures !Admission(s)
{
  assert o in B_TWL(s);
  assert TwlGate(s) == TwlHold;
  assert !UpstreamAuthorized(s);
}

lemma T02_qualify_with_stale_evidence_does_not_release(s: Facts, o: string, e: Evidence)
  requires o in s.mandatory
  requires !EvidenceValid(e)
  ensures o in B_TWL(Qualify(s, o, e))
  ensures !UpstreamAuthorized(Qualify(s, o, e))
{
}

lemma T02_qualify_with_current_evidence_releases_when_only_blocker(s: Facts, o: string, e: Evidence)
  requires s.mandatory == {o}
  requires EvidenceValid(e)
  requires !HeldObservation(s)
  ensures B_TWL(Qualify(s, o, e)) == {}
  ensures TwlGate(Qualify(s, o, e)) == TwlRelease
{
}

// ---------------------------------------------------------------- T03
// Authoritative SETTLEMENT is distinct from receipt/delivery: an unsettled
// required observation holds; a settled one no longer does.
lemma T03_unsettled_observation_holds(s: Facts, o: string)
  requires o in B_OBS(s)
  ensures HeldObservation(s)
  ensures !Admission(s)
{
  assert B_OBS(s) != {};
  assert TwlGate(s) == TwlHold;
}

lemma T03_receipt_is_not_settlement(s: Facts, o: string)
  requires o in s.obsRequired && !(o in s.obsSettled)
  ensures o in B_OBS(s)
  ensures HeldObservation(s)
  ensures !Admission(s)
{
}

lemma T03_settlement_conserves_remaining(s: Facts, A: set<string>, c: nat)
  ensures B_OBS(SettleObs(s, A, c)) == B_OBS(s) - A
{
}

lemma T03_full_settlement_clears_observation_domain(s: Facts, A: set<string>)
  requires B_OBS(s) <= A
  ensures B_OBS(SettleObs(s, A, 0)) == {}
  ensures !HeldObservation(SettleObs(s, A, 0))
{
  assert B_OBS(SettleObs(s, A, 0)) == B_OBS(s) - A;
}

lemma T03_partial_settlement_still_holds(s: Facts, A: set<string>, c: nat)
  requires B_OBS(s) - A != {}
  ensures HeldObservation(SettleObs(s, A, c))
  ensures !Admission(SettleObs(s, A, c))
{
  assert B_OBS(SettleObs(s, A, c)) == B_OBS(s) - A;
}

// ---------------------------------------------------------------- T04
// The two blocker domains are independent: settling one never touches the other.
lemma T04_settlement_preserves_work_authority(s: Facts, A: set<string>, c: nat)
  ensures B_TWL(SettleObs(s, A, c)) == B_TWL(s)
  ensures B_TS(SettleObs(s, A, c)) == B_TS(s)
{
}

lemma T04_qualification_preserves_observations(s: Facts, o: string, e: Evidence)
  ensures B_OBS(Qualify(s, o, e)) == B_OBS(s)
  ensures HeldObservation(Qualify(s, o, e)) == HeldObservation(s)
  ensures B_TS(Qualify(s, o, e)) == B_TS(s)
{
}

lemma T04_work_blocks_after_observations_settled(s: Facts, A: set<string>)
  requires B_OBS(s) <= A
  requires B_TWL(s) != {}
  ensures !HeldObservation(SettleObs(s, A, 0))
  ensures !UpstreamAuthorized(SettleObs(s, A, 0))
{
  assert B_TWL(SettleObs(s, A, 0)) == B_TWL(s);
}

lemma T04_observations_block_after_work_qualified(s: Facts, o: string, e: Evidence)
  requires s.mandatory == {o}
  requires EvidenceValid(e)
  requires B_OBS(s) != {}
  ensures B_TWL(Qualify(s, o, e)) == {}
  ensures !UpstreamAuthorized(Qualify(s, o, e))
{
}

// Both clearing orders reach the SAME admitted state (unrelated facts fixed).
lemma T04_both_clearing_orders_admit(s: Facts, o: string, e: Evidence, A: set<string>)
  requires s.mandatory == {o}
  requires EvidenceValid(e)
  requires B_OBS(s) <= A
  requires s.ts == {}
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  requires C(s)
  ensures Admission(SettleObs(Qualify(s, o, e), A, 0))
  ensures Admission(Qualify(SettleObs(s, A, 0), o, e))
{
}

// ---------------------------------------------------------------- T05
// Optional / unrelated work is never an invented blocker.
lemma T05_optional_is_ignored(s: Facts, extra: set<string>)
  ensures var s2 := Facts(s.mandatory, s.evidence, s.ts, s.obsRequired, s.obsSettled,
                          s.obsCount, s.elm, s.candidate, s.candidateValid,
                          s.containmentAtCommit, s.optional + extra);
          Decide(s2) == Decide(s) && TwlGate(s2) == TwlGate(s) && B_TWL(s2) == B_TWL(s)
{
}

lemma T05_unrelated_obligation_does_not_qualify_this_one(s: Facts, o: string, other: string, e: Evidence)
  requires o in s.mandatory
  requires other != o
  ensures o in Q(Qualify(s, other, e)) <==> o in Q(s)
  ensures !(o in Q(s)) ==> !(o in Q(Qualify(s, other, e)))
{
}

lemma T05_success_reachable()
  ensures var s := Facts({}, map[], {}, {"o1"}, {"o1"}, 0, Authorize, {"cand"}, true, false, {});
          Admission(s)
{
  var s := Facts({}, map[], {}, {"o1"}, {"o1"}, 0, Authorize, {"cand"}, true, false, {});
  assert B_OBS(s) == {};
  assert !HeldObservation(s);
  assert TwlGate(s) == TwlRelease;
  assert Decide(s) == Admit;
}

// ---------------------------------------------------------------- T06
// Re-registration PRESERVES the candidate identity and never admits; an
// invalid candidate cannot admit; a later authorisation with the SAME
// candidate can.
lemma T06_reregister_preserves_candidate(s: Facts)
  ensures ReRegister(s).candidate == s.candidate
  ensures ReRegister(s).candidateValid == s.candidateValid
  ensures ReRegister(s).mandatory == s.mandatory
  ensures B_TWL(ReRegister(s)) == B_TWL(s)
{
}

lemma T06_reregister_does_not_admit(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  ensures Decide(ReRegister(s)) == Hold(ElmHoldReason)
  ensures !Admission(ReRegister(s))
{
  assert ReRegister(s).elm == ElmHold;
}

lemma T06_invalid_candidate_cannot_admit(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  requires !C(s)
  ensures Decide(s) == Hold(InvalidCandidateReason)
  ensures !Admission(s)
{
}

lemma T06_later_authorize_with_same_candidate_admits(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires !s.containmentAtCommit
  requires C(s)
  requires B_TWL(s) == {}
  ensures var resumed := ReRegister(s);
          var authorized := Facts(resumed.mandatory, resumed.evidence, resumed.ts,
                                  resumed.obsRequired, resumed.obsSettled, resumed.obsCount,
                                  Authorize, resumed.candidate, resumed.candidateValid,
                                  resumed.containmentAtCommit, resumed.optional);
          authorized.candidate == s.candidate && Admission(authorized)
{
}

// Every coordinator blocker is one of the four production values: an empty
// blocker set is therefore equivalent to the four negated memberships.
lemma TSBlocker_exhaustive(b: TSBlocker)
  ensures b == OwnerStillRunning || b == PerJobSuppress || b == UnrecoverableSettled || b == UnresolvedContainment
{
}

lemma TSBlockers_empty_from_negations(s: Facts)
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

// ---------------------------------------------------------------- T07

// Outcome precedence and the count/list guard.
lemma T07_owner_running_has_highest_precedence(s: Facts)
  requires OwnerStillRunning in s.ts
  ensures Decide(s) == Hold(OwnerStillRunningReason)
{
}

lemma T07_observation_outranks_work(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires HeldObservation(s)
  ensures Decide(s) == Hold(HeldObservationReason)
{
}

lemma T07_elm_failure_never_admits(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == ElmFailure
  ensures Decide(s) == Hold(ElmFailureReason)
  ensures !Admission(s)
{
}

lemma T07_elm_hold_never_admits(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == ElmHold
  ensures Decide(s) == Hold(ElmHoldReason)
  ensures !Admission(s)
{
}

lemma T07_containment_at_commit_outranks_admission(s: Facts)
  requires !(OwnerStillRunning in s.ts)
  requires !HeldObservation(s)
  requires !(PerJobSuppress in s.ts)
  requires !(UnrecoverableSettled in s.ts)
  requires !(UnresolvedContainment in s.ts)
  requires s.elm == Authorize
  requires s.containmentAtCommit
  ensures Decide(s) == Hold(ContainmentAtCommitReason)
  ensures !Admission(s)
{
}

// The production guard is (count > 0) OR (list non-empty). Each ALONE holds,
// so neither a count-only nor a list-only representation can clear the guard.
lemma T07_count_only_holds(s: Facts)
  requires s.obsCount > 0
  requires B_OBS(s) == {}
  ensures HeldObservation(s)
  ensures !Admission(s)
{
}

lemma T07_list_only_holds(s: Facts)
  requires s.obsCount == 0
  requires B_OBS(s) != {}
  ensures HeldObservation(s)
  ensures !Admission(s)
{
}

lemma T07_admission_implies_zero_count_and_empty_list(s: Facts)
  requires Admission(s)
  ensures s.obsCount == 0
  ensures B_OBS(s) == {}
{
}

// ---------------------------------------------------------------- T08
// Bounded composition.
lemma T08_admission_implies_bounded_conjunction(s: Facts)
  requires Admission(s)
  ensures B_TWL(s) == {}
  ensures B_TS(s) == {}
  ensures B_OBS(s) == {}
  ensures s.obsCount == 0
  ensures C(s)
  ensures s.elm == Authorize
  ensures !s.containmentAtCommit
{
  assert Decide(s) == Admit;
  assert TwlGate(s) == TwlRelease;
  assert !(OwnerStillRunning in s.ts);
  assert !HeldObservation(s);
  assert !(PerJobSuppress in s.ts);
  assert !(UnrecoverableSettled in s.ts);
  assert !(UnresolvedContainment in s.ts);
  TSBlockers_empty_from_negations(s);
  assert s.elm != ElmHold;
  assert s.elm != ElmFailure;
  assert !s.containmentAtCommit;
  assert C(s);
  assert B_OBS(s) == {};
  assert s.obsCount == 0;
  assert B_TWL(s) == {};
}

// HONESTY LEMMA: the deferred barrier itself does NOT read the mandatory-work
// domain. A witness exists where Decide admits while B_TWL is non-empty, so
// the exclusion MUST come from the upstream authority U.
lemma T08_barrier_alone_does_not_exclude_mandatory_work()
  ensures var s := Facts({"mandatory-child"}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
          Decide(s) == Admit && B_TWL(s) != {} && !Admission(s)
{
  var s := Facts({"mandatory-child"}, map[], {}, {}, {}, 0, Authorize, {"cand"}, true, false, {});
  assert Decide(s) == Admit;
  assert B_TWL(s) == {"mandatory-child"};
  assert TwlGate(s) == TwlHold;
  assert !UpstreamAuthorized(s);
}

// Conditional barrier lemma: GIVEN the upstream authorisation, admission
// implies the bounded conjunction (the local lemma is not a system proof).
lemma T08_conditional_barrier_theorem(s: Facts)
  requires DecisionAdmits(s)
  requires UpstreamAuthorized(s)
  ensures B_TWL(s) == {} && B_TS(s) == {} && B_OBS(s) == {} && C(s)
{
  assert Decide(s) == Admit;
  assert TwlGate(s) == TwlRelease;
  assert !HeldObservation(s);
  assert !(OwnerStillRunning in s.ts);
  assert !(PerJobSuppress in s.ts);
  assert !(UnrecoverableSettled in s.ts);
  assert !(UnresolvedContainment in s.ts);
  TSBlockers_empty_from_negations(s);
  assert !s.containmentAtCommit;
  assert s.elm == Authorize;
  assert C(s);
  assert B_OBS(s) == {};
  assert B_TWL(s) == {};
}

predicate DecisionAdmits(s: Facts) { Decide(s) == Admit }

lemma T08_sufficiency(s: Facts)
  requires B_TWL(s) == {}
  requires B_TS(s) == {}
  requires !HeldObservation(s)
  requires C(s)
  requires s.elm == Authorize
  requires !s.containmentAtCommit
  ensures Admission(s)
{
  assert !(OwnerStillRunning in s.ts);
  assert !(PerJobSuppress in s.ts);
  assert !(UnrecoverableSettled in s.ts);
  assert !(UnresolvedContainment in s.ts);
  assert B_OBS(s) == {};
  assert TwlGate(s) == TwlRelease;
  assert Decide(s) == Admit;
}

lemma T08_admission_requires_upstream_authorization(s: Facts)
  requires Admission(s)
  ensures UpstreamAuthorized(s)
{
}
