// ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
//
// SUCCESSOR BINDING MODEL — REQUIRED PROTECTION IS NOT EDITOR WORKSPACE TRUST.
//
// This model INCLUDES the frozen AA-05-02 parent model
// (`aa0502.scoped-integrity-authority.dfy`) byte-unchanged and adds ONLY the
// protection-evidence binding relation the C2 repair introduces. The parent
// `Authority.protectionInForce` fact is an unreduced input; this successor
// defines WHERE that fact may come from and proves that editor workspace
// trust, backend discoverability, a wrong operation class, or a missing /
// unknown / stale / invalidated binding can never discharge it.
//
// Formal abstraction is NOT a proof of runtime OS enforcement. The
// implementation correspondence boundary is named in the evidence root:
// `scoped-integrity-host.ts` (adapter) and `scoped-integrity.ts` (kernel).

include "aa0502.scoped-integrity-authority.dfy"

// --------------------------------------------------------------------- //
// Host-supplied protection facts                                        //
// --------------------------------------------------------------------- //

datatype ProtectionSource = ProtectionSource(
  /** Editor Workspace Trust: the editor's decision about running workspace code. */
  workspaceTrusted: bool,
  /** An enforcement backend can be discovered / is named on this platform. */
  backendDiscoverable: bool,
  /** An INDEPENDENTLY QUALIFIED enforcement mechanism is actually IN FORCE. */
  independentEnforcementInForce: bool,
  /** That mechanism's declared operation class matches THIS operation. */
  operationClassMatches: bool
)

/**
 * The protection evidence fact. ONLY an independently qualified enforcement
 * mechanism that is in force AND declared for THIS operation establishes it.
 * `workspaceTrusted` and `backendDiscoverable` are NOT inputs to it.
 */
function ProtectionEstablished(s: ProtectionSource): bool {
  s.independentEnforcementInForce && s.operationClassMatches
}

/** The editor-trust prerequisite, kept SEPARATE from protection evidence. */
predicate TrustPrerequisiteSatisfied(s: ProtectionSource) {
  s.workspaceTrusted
}

/**
 * The REPAIRED host adapter: the admission contract's `protectionInForce` is
 * editor trust (a separate prerequisite) AND independent protection evidence.
 */
function BoundAuthority(
  s: ProtectionSource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
): Authority {
  Authority(
    taskBound,
    ownerBound,
    live,
    TrustPrerequisiteSatisfied(s) && ProtectionEstablished(s),
    scopeOk,
    epoch,
    decisionEpoch
  )
}

/** The DEFECTIVE binding reviewed at subject 530d5ce8: trust relabeled as protection. */
function BrokenTrustIsProtection(s: ProtectionSource): bool {
  s.workspaceTrusted
}

/** The authority the DEFECTIVE adapter built (the P0). */
function BrokenTrustBoundAuthority(
  s: ProtectionSource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
): Authority {
  Authority(
    taskBound,
    ownerBound,
    live,
    BrokenTrustIsProtection(s),
    scopeOk,
    epoch,
    decisionEpoch
  )
}
// --------------------------------------------------------------------- //
// Protection-evidence binding lifecycle (use-time re-resolution)        //
// --------------------------------------------------------------------- //

datatype BindingState = Established | Missing | Unknown | Stale | Invalidated

/** Only a currently ESTABLISHED binding confers protection. */
function BindingConfersProtection(st: BindingState): bool {
  st == Established
}

/** The use-time authority built from a binding state (re-resolved at use). */
function StateAuthority(
  st: BindingState,
  s: ProtectionSource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
): Authority {
  Authority(
    taskBound,
    ownerBound,
    live,
    TrustPrerequisiteSatisfied(s) && BindingConfersProtection(st),
    scopeOk,
    epoch,
    decisionEpoch
  )
}

// --------------------------------------------------------------------- //
// B1 — WORKSPACE TRUST ALONE CANNOT ESTABLISH PROTECTION                //
// --------------------------------------------------------------------- //

lemma B1_TrustAloneCannotEstablishProtection(s: ProtectionSource)
  requires s.workspaceTrusted
  requires !s.independentEnforcementInForce
  ensures !ProtectionEstablished(s)
  ensures !BoundAuthority(s, true, true, true, true, 3, 3).protectionInForce
  ensures !AuthorityValid(BoundAuthority(s, true, true, true, true, 3, 3))
{
}

lemma B1_TrustAloneRefusesAllMembers(s: ProtectionSource, ms: seq<Member>)
  requires s.workspaceTrusted
  requires !s.independentEnforcementInForce
  requires |ms| > 0
  ensures !AggregateSuccess(BoundAuthority(s, true, true, true, true, 3, 3), ms)
  ensures forall i :: 0 <= i < |ms| ==> OutcomeOf(BoundAuthority(s, true, true, true, true, 3, 3), ms[i]) == Refused
{
  var a := BoundAuthority(s, true, true, true, true, 3, 3);
  assert !AuthorityValid(a);
  forall i | 0 <= i < |ms|
    ensures !Admitted(a, ms[i].resource)
    ensures OutcomeOf(a, ms[i]) == Refused
    ensures OutcomeOf(a, ms[i]) != Verified
  {
  }
  assert OutcomeOf(a, ms[0]) == Refused;
  assert OutcomeOf(a, ms[0]) != Verified;
  assert !AggregateSuccess(a, ms);
}

// --------------------------------------------------------------------- //
// B2 — BACKEND DISCOVERABILITY ALONE CANNOT ESTABLISH PROTECTION        //
// --------------------------------------------------------------------- //

lemma B2_BackendDiscoverabilityAloneCannotEstablishProtection(s: ProtectionSource)
  requires s.backendDiscoverable
  requires !s.independentEnforcementInForce
  ensures !ProtectionEstablished(s)
{
}

// --------------------------------------------------------------------- //
// B3 — ENFORCEMENT FOR A DIFFERENT OPERATION CLASS CANNOT DISCHARGE IT  //
// --------------------------------------------------------------------- //

lemma B3_WrongOperationClassCannotEstablishProtection(s: ProtectionSource)
  requires s.independentEnforcementInForce
  requires !s.operationClassMatches
  ensures !ProtectionEstablished(s)
{
}

// --------------------------------------------------------------------- //
// B4 — ADMISSION REQUIRES INDEPENDENT PROTECTION AND VALID AUTHORITY    //
// --------------------------------------------------------------------- //

lemma B4_AdmissionRequiresIndependentProtection(
  s: ProtectionSource,
  r: Resource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
)
  requires Admitted(BoundAuthority(s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch), r)
  ensures ProtectionEstablished(s)
  ensures TrustPrerequisiteSatisfied(s)
  ensures AuthorityValid(BoundAuthority(s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch))
  ensures r.inScope && !r.protectedResource && r.regularFile
{
}

// --------------------------------------------------------------------- //
// B5 — MISSING / UNKNOWN / STALE / INVALIDATED BINDING CONFERS NOTHING  //
// --------------------------------------------------------------------- //

lemma B5_NonEstablishedBindingConfersNoAuthority(
  st: BindingState,
  s: ProtectionSource,
  r: Resource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
)
  requires st != Established
  ensures !StateAuthority(st, s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch).protectionInForce
  ensures !AuthorityValid(StateAuthority(st, s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch))
  ensures !Admitted(StateAuthority(st, s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch), r)
  ensures OutcomeOf(
      StateAuthority(st, s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch),
      Member(r, 0, 0)
    ) == Refused
{
}

// --------------------------------------------------------------------- //
// B6 — LOST PROTECTION REFUSES, NEVER DOWNGRADES                        //
// --------------------------------------------------------------------- //

lemma MemberAdmissionsZero(a: Authority, ms: seq<Member>)
  requires forall i :: 0 <= i < |ms| ==> !Admitted(a, ms[i].resource)
  ensures MemberAdmissions(a, ms) == 0
{
  if ms == [] {
  } else {
    assert !Admitted(a, ms[0].resource);
    assert forall i :: 0 <= i < |ms[1..]| ==> !Admitted(a, ms[1..][i].resource);
    MemberAdmissionsZero(a, ms[1..]);
  }
}

lemma B6_LostProtectionRefusesRatherThanDowngrades(
  st: BindingState,
  s: ProtectionSource,
  ms: seq<Member>
)
  requires st != Established
  requires |ms| > 0
  ensures !AggregateSuccess(StateAuthority(st, s, true, true, true, true, 9, 9), ms)
  ensures forall i :: 0 <= i < |ms| ==> OutcomeOf(StateAuthority(st, s, true, true, true, true, 9, 9), ms[i]) == Refused
  ensures LifecycleOf(StateAuthority(st, s, true, true, true, true, 9, 9), ms).admissions == 0
  ensures LifecycleOf(StateAuthority(st, s, true, true, true, true, 9, 9), ms).terminals == 1
  ensures !Admitted(StateAuthority(st, s, true, true, true, true, 9, 9), ms[0].resource)
{
  var a := StateAuthority(st, s, true, true, true, true, 9, 9);
  assert !BindingConfersProtection(st);
  assert !a.protectionInForce;
  assert !AuthorityValid(a);
  forall i | 0 <= i < |ms|
    ensures !Admitted(a, ms[i].resource)
    ensures OutcomeOf(a, ms[i]) == Refused
  {
  }
  MemberAdmissionsZero(a, ms);
}

// --------------------------------------------------------------------- //
// B7 — THE REPAIRED BINDING CONSERVES THE PARENT'S AUTHORIZED LIFECYCLE //
// --------------------------------------------------------------------- //

lemma B7_RepairedBindingConservesAuthorizedLifecycle(s: ProtectionSource, ms: seq<Member>, epoch: nat)
  requires TrustPrerequisiteSatisfied(s)
  requires ProtectionEstablished(s)
  requires |ms| > 0
  requires forall i :: 0 <= i < |ms| ==>
    Admitted(BoundAuthority(s, true, true, true, true, epoch, epoch), ms[i].resource)
  ensures LifecycleOf(BoundAuthority(s, true, true, true, true, epoch, epoch), ms).admissions == |ms| as nat
  ensures LifecycleOf(BoundAuthority(s, true, true, true, true, epoch, epoch), ms).approvalsPublished == 0
  ensures LifecycleOf(BoundAuthority(s, true, true, true, true, epoch, epoch), ms).distinctWaits == 0
  ensures LifecycleOf(BoundAuthority(s, true, true, true, true, epoch, epoch), ms).terminals == 1
  ensures AggregateSuccess(BoundAuthority(s, true, true, true, true, epoch, epoch), ms) ==>
    (forall i :: 0 <= i < |ms| ==> OutcomeOf(BoundAuthority(s, true, true, true, true, epoch, epoch), ms[i]) == Verified)
{
  var a := BoundAuthority(s, true, true, true, true, epoch, epoch);
  assert AuthorityValid(a);
  I9_AuthorizedLifecycle(a, ms);
}

// --------------------------------------------------------------------- //
// PROOF-SENSITIVITY CONTROL: the trust conflation is DETECTED            //
// --------------------------------------------------------------------- //

/**
 * The mutant (the reviewed defective binding) ADMITS the very case the
 * repaired binding refuses. The proof therefore distinguishes the two
 * bindings: a model that conflated trust with protection would make this
 * lemma unprovable in the opposite direction.
 */
lemma Mutant_TrustConflationIsDetected(
  s: ProtectionSource,
  r: Resource,
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
)
  requires s.workspaceTrusted && !s.independentEnforcementInForce
  requires r.inScope && !r.protectedResource && r.regularFile
  requires taskBound && ownerBound && live && scopeOk && epoch == decisionEpoch
  ensures !Admitted(BoundAuthority(s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch), r)
  ensures Admitted(BrokenTrustBoundAuthority(s, taskBound, ownerBound, live, scopeOk, epoch, decisionEpoch), r)
{
}

// --------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                 //
// --------------------------------------------------------------------- //

method WitnessPermittedAbstractInput() returns (s: ProtectionSource, a: Authority, ms: seq<Member>)
  ensures TrustPrerequisiteSatisfied(s) && ProtectionEstablished(s)
  ensures AuthorityValid(a)
  ensures AggregateSuccess(a, ms)
  ensures LifecycleOf(a, ms).terminals == 1
{
  s := ProtectionSource(true, true, true, true);
  a := BoundAuthority(s, true, true, true, true, 4, 4);
  ms := [Member(Resource(true, false, true), 7, 7)];
  assert AuthorityValid(a);
  assert AggregateSuccess(a, ms);
}

method WitnessMissingProtectionWithTrustedWorkspace() returns (s: ProtectionSource, a: Authority, r: Resource)
  ensures s.workspaceTrusted
  ensures !ProtectionEstablished(s)
  ensures !Admitted(a, r)
  ensures OutcomeOf(a, Member(r, 1, 1)) == Refused
{
  s := ProtectionSource(true, true, false, false);
  a := BoundAuthority(s, true, true, true, true, 1, 1);
  r := Resource(true, false, true);
  assert !AuthorityValid(a);
}

method WitnessRevokedAuthority() returns (s: ProtectionSource, a: Authority, r: Resource)
  ensures ProtectionEstablished(s)
  ensures !Admitted(a, r)
  ensures OutcomeOf(a, Member(r, 3, 3)) == Refused
{
  s := ProtectionSource(true, true, true, true);
  a := BoundAuthority(s, true, true, false, true, 1, 1);
  r := Resource(true, false, true);
  assert !AuthorityValid(a);
}

method WitnessTruthfulFailure() returns (s: ProtectionSource, a: Authority, ms: seq<Member>)
  ensures ProtectionEstablished(s)
  ensures AuthorityValid(a)
  ensures |ms| == 1
  ensures !AggregateSuccess(a, ms)
  ensures OutcomeOf(a, ms[0]) == Mismatch
{
  s := ProtectionSource(true, true, true, true);
  a := BoundAuthority(s, true, true, true, true, 2, 2);
  ms := [Member(Resource(true, false, true), 5, 6)];
  assert AuthorityValid(a);
  assert OutcomeOf(a, ms[0]) == Mismatch;
  assert OutcomeOf(a, ms[0]) != Verified;
  assert !AggregateSuccess(a, ms);
}

method WitnessLostProtectionAtUse() returns (st: BindingState, s: ProtectionSource, a: Authority, r: Resource)
  ensures st == Missing
  ensures !Admitted(a, r)
  ensures OutcomeOf(a, Member(r, 4, 4)) == Refused
{
  st := Missing;
  s := ProtectionSource(true, true, false, true);
  a := StateAuthority(st, s, true, true, true, true, 6, 6);
  r := Resource(true, false, true);
  assert !AuthorityValid(a);
}

