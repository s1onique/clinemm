// ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01
//
// SUCCESSOR MODEL — SCOPED INTEGRITY AUTHORITY (bounded to the additive typed
// read-only integrity-verification capability `scoped-integrity.ts`).
//
// This is a bounded decision/authority/lifecycle model. Model-level file
// identity and digest equality are ABSTRACT: they are NOT an OS-level file
// identity proof and NOT a cryptographic proof of SHA-256 collision
// resistance. The capability itself does real realpath/stat/hash computation;
// this model establishes the authority, scope, protection, fail-closed,
// lifecycle and read-only-effect invariants over that seam.
//
// Frozen predecessors are untouched (their bytes are preserved and checked by
// the producer); this model is additive and does not rewrite any predecessor.

// --------------------------------------------------------------------- //
// Abstract authority, resource, member, outcome model                    //
// --------------------------------------------------------------------- //

datatype Authority = Authority(
  taskBound: bool,
  ownerBound: bool,
  live: bool,
  protectionInForce: bool,
  scopeOk: bool,
  epoch: nat,
  decisionEpoch: nat
)

datatype Resource = Resource(inScope: bool, protectedResource: bool, regularFile: bool)

datatype Member = Member(resource: Resource, expected: nat, observed: nat)

datatype Outcome = Verified | Mismatch | Refused | InvalidInput | IoFailure | Cancelled

/** The validity of the explicit authority at the moment of use. */
predicate AuthorityValid(a: Authority) {
  a.taskBound && a.ownerBound && a.live && a.protectionInForce && a.scopeOk &&
  a.epoch == a.decisionEpoch
}

/** Admission of ONE resource (a manifest or a referenced file). */
predicate Admitted(a: Authority, r: Resource) {
  AuthorityValid(a) && r.inScope && !r.protectedResource && r.regularFile
}

/** Result of processing ONE member under an authority (abstract digest model). */
function OutcomeOf(a: Authority, m: Member): Outcome {
  if !Admitted(a, m.resource) then Refused
  else if m.expected == m.observed then Verified
  else Mismatch
}

/** Aggregate success: EVERY member verified, and the request was non-empty. */
function AggregateSuccess(a: Authority, ms: seq<Member>): bool {
  |ms| > 0 && (forall i :: 0 <= i < |ms| ==> OutcomeOf(a, ms[i]) == Verified)
}

// --------------------------------------------------------------------- //
// Abstract effect contract (read-only)                                   //
// --------------------------------------------------------------------- //

datatype Effect = ReadScope | WriteEffect | NetworkEffect | ExecuteEffect

/** The ONLY admissible abstract effect of the scoped integrity operation. */
function EffectOf(a: Authority, r: Resource): Effect {
  ReadScope
}

// --------------------------------------------------------------------- //
// Abstract lifecycle model (occurrence conservation + no approval wait)  //
// --------------------------------------------------------------------- //

datatype Lifecycle = Lifecycle(
  admissions: nat,
  approvalsPublished: nat,
  distinctWaits: nat,
  terminals: nat
)

function MemberAdmissions(a: Authority, ms: seq<Member>): nat
{
  if |ms| == 0 then 0
  else (if Admitted(a, ms[0].resource) then 1 else 0) + MemberAdmissions(a, ms[1..])
}

/** The typed operation admits once per authorized member, publishes no approval
 *  card, commits no distinct wait, and produces one correlated terminal. */
function LifecycleOf(a: Authority, ms: seq<Member>): Lifecycle {
  Lifecycle(MemberAdmissions(a, ms), 0, 0, 1)
}

/** Replays of the same occurrence are idempotent (occurrence conservation). */
function ReplayLifecycle(a: Authority, ms: seq<Member>, replays: nat): Lifecycle {
  LifecycleOf(a, ms)
}

/** A WRONG lifecycle: every replay adds another admission and terminal. */
function BrokenReplayLifecycle(a: Authority, ms: seq<Member>, replays: nat): Lifecycle {
  Lifecycle(MemberAdmissions(a, ms) * (1 + replays), 0, 0, 1 + replays)
}

// --------------------------------------------------------------------- //
// Abstract shell policy oracle (non-interference)                        //
// --------------------------------------------------------------------- //

datatype ShellDecision = ShellAllow | ShellAsk

/** The incumbent shell oracle is a function of its own decision only; the
 *  availability of the typed capability is NOT an input to the decision. */
function ShellPolicyOracle(capabilityAvailable: bool, incumbent: ShellDecision): ShellDecision {
  incumbent
}

/** A WRONG oracle: the presence of the typed capability promotes a shell ASK. */
function BrokenShellPromote(capabilityAvailable: bool, incumbent: ShellDecision): ShellDecision {
  if capabilityAvailable then ShellAllow else incumbent
}

// --------------------------------------------------------------------- //
// I1 — AUTHORITY CONSERVATION                                            //
// --------------------------------------------------------------------- //

lemma I1_AuthorityConservation(a: Authority, r: Resource)
  requires Admitted(a, r)
  ensures AuthorityValid(a)
{
}

lemma I1_OperationCreatesNoNewFileGrant(a: Authority, r: Resource)
  requires Admitted(a, r)
  ensures r.inScope && a.scopeOk
{
}

// --------------------------------------------------------------------- //
// I2 — MANIFEST / MEMBER CLOSURE                                         //
// --------------------------------------------------------------------- //

lemma I2_ManifestMemberClosure(a: Authority, m: Member)
  ensures OutcomeOf(a, m) == Verified ==> (Admitted(a, m.resource) && !m.resource.protectedResource && m.resource.inScope)
  ensures OutcomeOf(a, m) != Refused ==> Admitted(a, m.resource)
{
}

lemma I2_ExplicitMemberSamePredicate(a: Authority, r: Resource)
  ensures Admitted(a, r) ==> (AuthorityValid(a) && r.inScope && !r.protectedResource && r.regularFile)
{
}

// --------------------------------------------------------------------- //
// I3 — FAIL CLOSED                                                       //
// --------------------------------------------------------------------- //

lemma I3_FailClosed(a: Authority, r: Resource)
  requires !AuthorityValid(a)
  ensures !Admitted(a, r)
  ensures OutcomeOf(a, Member(r, 0, 0)) == Refused
{
}

lemma I3_MissingProtectionFailsClosed(a: Authority, r: Resource)
  requires !a.protectionInForce
  ensures !Admitted(a, r)
{
}

lemma I3_OutOfScopeFailsClosed(a: Authority, r: Resource)
  requires !r.inScope
  ensures !Admitted(a, r)
{
}

lemma I3_ProtectedResourceFailsClosed(a: Authority, r: Resource)
  requires r.protectedResource
  ensures !Admitted(a, r)
{
}

// --------------------------------------------------------------------- //
// I4 — REVOCATION / OWNERSHIP                                            //
// --------------------------------------------------------------------- //

lemma I4_RevocationBlocks(a: Authority, r: Resource)
  requires !a.live
  ensures !Admitted(a, r)
{
}

lemma I4_OwnerChangeBlocks(a: Authority, r: Resource)
  requires !a.ownerBound
  ensures !Admitted(a, r)
{
}

lemma I4_EpochStaleBlocks(a: Authority, r: Resource)
  requires a.epoch != a.decisionEpoch
  ensures !Admitted(a, r)
{
}

// --------------------------------------------------------------------- //
// I5 — OCCURRENCE CONSERVATION                                           //
// --------------------------------------------------------------------- //

lemma I5_ReplayConservation(a: Authority, ms: seq<Member>, replays: nat)
  ensures ReplayLifecycle(a, ms, replays) == LifecycleOf(a, ms)
{
}

lemma I5_ReplayAdmitsAtMostOnce(a: Authority, ms: seq<Member>, replays: nat)
  ensures ReplayLifecycle(a, ms, replays).admissions == MemberAdmissions(a, ms)
  ensures ReplayLifecycle(a, ms, replays).terminals == 1
{
}

// --------------------------------------------------------------------- //
// I6 — RESULT SOUNDNESS (ABSTRACT DIGEST MODEL)                         //
// --------------------------------------------------------------------- //

lemma I6_MemberVerifiedRequiresMatchingDigest(a: Authority, m: Member)
  ensures OutcomeOf(a, m) == Verified ==> (Admitted(a, m.resource) && m.expected == m.observed)
{
}

lemma I6_AggregateSuccessRequiresAllVerified(a: Authority, ms: seq<Member>)
  requires AggregateSuccess(a, ms)
  ensures |ms| > 0
  ensures forall i :: 0 <= i < |ms| ==> OutcomeOf(a, ms[i]) == Verified
{
}

lemma I6_PartialNotSuccess(a: Authority, ms: seq<Member>)
  requires |ms| > 0
  requires exists i :: 0 <= i < |ms| && OutcomeOf(a, ms[i]) != Verified
  ensures !AggregateSuccess(a, ms)
{
}

// --------------------------------------------------------------------- //
// I7 — READ-ONLY EFFECT CONTRACT                                        //
// --------------------------------------------------------------------- //

lemma I7_EffectIsReadOnly(a: Authority, r: Resource)
  ensures EffectOf(a, r) == ReadScope
  ensures EffectOf(a, r) != WriteEffect
  ensures EffectOf(a, r) != NetworkEffect
  ensures EffectOf(a, r) != ExecuteEffect
{
}

// --------------------------------------------------------------------- //
// I8 — SHELL NON-INTERFERENCE                                           //
// --------------------------------------------------------------------- //

lemma I8_ShellOracleUnchanged(incumbent: ShellDecision, capabilityAvailable: bool)
  ensures ShellPolicyOracle(capabilityAvailable, incumbent) == ShellPolicyOracle(!capabilityAvailable, incumbent)
  ensures ShellPolicyOracle(capabilityAvailable, incumbent) == incumbent
{
}

lemma I8_TypedCapabilityConfersNoShellAuthority(a: Authority, r: Resource, incumbent: ShellDecision)
  ensures ShellPolicyOracle(true, incumbent) == incumbent
{
}

// --------------------------------------------------------------------- //
// I9 — AUTHORIZED LIFECYCLE                                             //
// --------------------------------------------------------------------- //

lemma MemberAdmissionsAll(a: Authority, ms: seq<Member>)
  requires forall i :: 0 <= i < |ms| ==> Admitted(a, ms[i].resource)
  ensures MemberAdmissions(a, ms) == |ms| as nat
{
  if ms == [] {
  } else {
    assert Admitted(a, ms[0].resource);
    assert forall i :: 0 <= i < |ms[1..]| ==> Admitted(a, ms[1..][i].resource);
    MemberAdmissionsAll(a, ms[1..]);
  }
}

lemma I9_AuthorizedLifecycle(a: Authority, ms: seq<Member>)
  requires AuthorityValid(a)
  requires |ms| > 0
  requires forall i :: 0 <= i < |ms| ==> Admitted(a, ms[i].resource)
  ensures LifecycleOf(a, ms).admissions == |ms| as nat
  ensures LifecycleOf(a, ms).approvalsPublished == 0
  ensures LifecycleOf(a, ms).distinctWaits == 0
  ensures LifecycleOf(a, ms).terminals == 1
{
  MemberAdmissionsAll(a, ms);
}

// --------------------------------------------------------------------- //
// SEMANTIC MODEL MUTANTS (sensitivity)                                   //
// --------------------------------------------------------------------- //

/** MUTANT: ignores the explicit scope predicate `r.inScope`. */
predicate MutantAdmittedIgnoreScope(a: Authority, r: Resource) {
  AuthorityValid(a) && !r.protectedResource && r.regularFile
}

/** MUTANT: ignores grant validity (`a.live`). */
predicate MutantAdmittedIgnoreLive(a: Authority, r: Resource) {
  a.taskBound && a.ownerBound && a.protectionInForce && a.scopeOk && a.epoch == a.decisionEpoch &&
  r.inScope && !r.protectedResource && r.regularFile
}

/** MUTANT: treats a mismatch (non-refused) as aggregate success. */
function MutantAggregateSuccessIgnoreMismatch(a: Authority, ms: seq<Member>): bool {
  |ms| > 0 && (forall i :: 0 <= i < |ms| ==> OutcomeOf(a, ms[i]) != Refused)
}

lemma Mutant_LossOfScopeIsDetected(a: Authority, r: Resource)
  requires AuthorityValid(a) && r.regularFile && !r.protectedResource && !r.inScope
  ensures !Admitted(a, r)
  ensures MutantAdmittedIgnoreScope(a, r)
{
}

lemma Mutant_LossOfGrantValidityIsDetected(a: Authority, r: Resource)
  requires !a.live && a.taskBound && a.ownerBound && a.protectionInForce && a.scopeOk && a.epoch == a.decisionEpoch
  requires r.inScope && !r.protectedResource && r.regularFile
  ensures !Admitted(a, r)
  ensures MutantAdmittedIgnoreLive(a, r)
{
}

lemma Mutant_ResultTruthfulnessIsDetected(a: Authority, ms: seq<Member>)
  requires |ms| > 0
  requires forall i :: 0 <= i < |ms| ==> Admitted(a, ms[i].resource)
  requires exists i :: 0 <= i < |ms| && ms[i].expected != ms[i].observed
  ensures !AggregateSuccess(a, ms)
  ensures MutantAggregateSuccessIgnoreMismatch(a, ms)
{
}

lemma Mutant_LifecycleConservationIsDetected(a: Authority, ms: seq<Member>)
  requires |ms| > 0
  requires forall i :: 0 <= i < |ms| ==> Admitted(a, ms[i].resource)
  ensures ReplayLifecycle(a, ms, 1) != BrokenReplayLifecycle(a, ms, 1)
{
  MemberAdmissionsAll(a, ms);
}

lemma Mutant_ShellPromotionIsDetected(incumbent: ShellDecision)
  requires incumbent == ShellAsk
  ensures BrokenShellPromote(true, incumbent) != ShellPolicyOracle(true, incumbent)
{
}

// --------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                 //
// --------------------------------------------------------------------- //

method WitnessMatching() returns (a: Authority, ms: seq<Member>)
  ensures AuthorityValid(a)
  ensures AggregateSuccess(a, ms)
  ensures LifecycleOf(a, ms).terminals == 1
{
  a := Authority(true, true, true, true, true, 4, 4);
  ms := [Member(Resource(true, false, true), 7, 7)];
}

method WitnessMismatch() returns (a: Authority, ms: seq<Member>)
  ensures AuthorityValid(a)
  ensures |ms| == 1
  ensures !AggregateSuccess(a, ms)
  ensures OutcomeOf(a, ms[0]) == Mismatch
{
  a := Authority(true, true, true, true, true, 4, 4);
  ms := [Member(Resource(true, false, true), 7, 8)];
  assert OutcomeOf(a, ms[0]) == Mismatch;
  assert OutcomeOf(a, ms[0]) != Verified;
  assert !AggregateSuccess(a, ms);
}

method WitnessValidAuthorization() returns (a: Authority)
  ensures AuthorityValid(a)
{
  a := Authority(true, true, true, true, true, 1, 1);
}

method WitnessDeniedAuthority() returns (a: Authority, r: Resource)
  requires true
  ensures !Admitted(a, r)
{
  a := Authority(true, true, false, true, true, 1, 1);
  r := Resource(true, false, true);
}

method WitnessIndeterminateAuthority() returns (a: Authority, r: Resource)
  ensures !Admitted(a, r)
{
  a := Authority(true, false, true, true, true, 1, 1);
  r := Resource(true, false, true);
}

method WitnessInvalidation() returns (a: Authority, r: Resource)
  ensures !Admitted(a, r)
{
  a := Authority(true, true, true, true, true, 2, 1);
  r := Resource(true, false, true);
}

method WitnessRepeatedOccurrence() returns (a: Authority, ms: seq<Member>)
  ensures AuthorityValid(a)
  ensures ReplayLifecycle(a, ms, 3) == LifecycleOf(a, ms)
  ensures ReplayLifecycle(a, ms, 3).terminals == 1
{
  a := Authority(true, true, true, true, true, 5, 5);
  ms := [Member(Resource(true, false, true), 9, 9)];
}

method WitnessUnavailableProtection() returns (a: Authority, r: Resource)
  ensures !Admitted(a, r)
  ensures OutcomeOf(a, Member(r, 1, 1)) == Refused
{
  a := Authority(true, true, true, false, true, 1, 1);
  r := Resource(true, false, true);
}
