// ACT-CLINEMM-SDT-02-C2-C1-C1-REGISTERED-COMPOSITION-AND-MANDATORY-FORMAL-CLOSURE-01
//
// FIRST ACTUAL PRODUCTION of the SDT-02-C2-C1 successor model. Include-only
// successor of the frozen C2 model (`sdt02c2.native-formatter-composition.dfy`,
// which includes C1-C2 -> C1-C1 -> C1). Frozen predecessors are NOT rewritten:
// this file cites their theorems where they suffice and states ONLY the
// changed relations of the REGISTERED formatter composition after the bounded
// C2-C1-C1 repairs (R1..R5).
//
// Theorem families: C1-F1 exact authority binding; C1-F2 two boundaries;
// C1-F3 provider+mutation lifecycle; C1-F4 finite state and stop; C1-F5
// ingress and option conservation; C1-F6 outcome and authority conservation.
//
// External premises (explicit, named, NOT proved here; no assume/axiom/
// verify-false is used anywhere in this closure):
//   P1  GuardedHostPremise (inherited C1-C1/C1-C2): the installed receiving-side
//       guard rejects WITHOUT applying when the model version moved.
//   P2  The public formatting-proposal API does NOT expose the provider
//       identity; which provider answered is UNKNOWN.
//   P3  SHA-256 is ASSUMED collision-resistant (a bounded registry-retention
//       identity, NOT a hash-injectivity theorem of plan equality).
//   P4  The incumbent approval decision/policy and revocation observations are
//       supplied by the host (this model consumes the OBSERVED booleans).
//   P5  The host clock is monotonic and the event set is finite (the deadline
//       is modelled as an observed boolean, not as physical time).
//   P6  The opaque provider/OS may carry unknown side effects; readiness and
//       the concrete provider are UNKNOWN; lifetime is process-local.

include "sdt02c2.native-formatter-composition.dfy"

// ---------------------------------------------------------------------------
// C1-F1 — Exact authority binding (R1 grant producer/consumer + R5 trusted id)
// ---------------------------------------------------------------------------

datatype Grant = NoGrant | SomeGrant(callId: string, path: string)

// The production `isApproved(callId, path)`, mirrored case-for-case.
function Approved(g: Grant, callId: string, path: string): bool {
  match g
  case NoGrant => false
  case SomeGrant(c, p) => callId != "" && path != "" && c == callId && p == path
}

lemma C1F1_NoGrantRefuses(callId: string, path: string)
  ensures !Approved(NoGrant, callId, path)
{
}

lemma C1F1_WrongCallRefuses(c: string, p: string, callId: string, path: string)
  requires c != callId
  ensures !Approved(SomeGrant(c, p), callId, path)
{
}

// A grant for another target path never authorizes (target binding).
lemma C1F1_WrongPathRefuses(c: string, p: string, callId: string, path: string)
  requires p != path
  ensures !Approved(SomeGrant(c, p), callId, path)
{
}

lemma C1F1_EmptyIdentityRefuses(g: Grant, path: string)
  ensures !Approved(g, "", path)
{
  match g
  case NoGrant =>
  case SomeGrant(c, p) =>
}

lemma C1F1_PositiveApprovalPossible()
  ensures Approved(SomeGrant("call-1", "a.ts"), "call-1", "a.ts")
{
}

// The full pre-provider admission gate (production gates + approvalBound).
function RAdmitted(
  hasTrustedCallId: bool,
  approved: bool,
  activation: bool,
  trusted: bool,
  subjectCurrent: bool,
  cancelled: bool
): bool {
  hasTrustedCallId && approved && activation && trusted && subjectCurrent && !cancelled
}

lemma C1F1_NoProviderWithoutTrustedIdentity(
  approved: bool, activation: bool, trusted: bool, subjectCurrent: bool, cancelled: bool)
  ensures !RAdmitted(false, approved, activation, trusted, subjectCurrent, cancelled)
{
}

lemma C1F1_NoProviderWithoutApproval(
  hasTrustedCallId: bool, activation: bool, trusted: bool, subjectCurrent: bool, cancelled: bool)
  ensures !RAdmitted(hasTrustedCallId, false, activation, trusted, subjectCurrent, cancelled)
{
}

lemma C1F1_NoProviderWhenActivationOff(
  hasTrustedCallId: bool, approved: bool, trusted: bool, subjectCurrent: bool, cancelled: bool)
  ensures !RAdmitted(hasTrustedCallId, approved, false, trusted, subjectCurrent, cancelled)
{
}

lemma C1F1_NoProviderWhenUntrusted(
  hasTrustedCallId: bool, approved: bool, activation: bool, subjectCurrent: bool, cancelled: bool)
  ensures !RAdmitted(hasTrustedCallId, approved, activation, false, subjectCurrent, cancelled)
{
}

lemma C1F1_NoProviderWhenCancelled(
  hasTrustedCallId: bool, approved: bool, activation: bool, trusted: bool, subjectCurrent: bool)
  ensures !RAdmitted(hasTrustedCallId, approved, activation, trusted, subjectCurrent, true)
{
}

lemma C1F1_PositiveRegisteredAdmission()
  ensures RAdmitted(true, true, true, true, true, false)
{
}

// ---------------------------------------------------------------------------
// C1-F2 — Two boundaries (re-observation before the guarded effect)
// ---------------------------------------------------------------------------

// The guarded effect admission: re-observe the CURRENT facts and keep the
// ORIGINAL frozen revision. A newer live revision is refused (never re-based).
function REffectAdmitted(
  frozenVer: nat,
  liveVer: nat,
  activation: bool,
  trusted: bool,
  subjectCurrent: bool,
  cancelled: bool,
  budgetOk: bool
): bool {
  activation && trusted && subjectCurrent && !cancelled && budgetOk && liveVer == frozenVer
}

lemma C1F2_VersionMoveRefused(
  frozenVer: nat, liveVer: nat, activation: bool, trusted: bool, subjectCurrent: bool, cancelled: bool,
  budgetOk: bool)
  requires liveVer != frozenVer
  ensures !REffectAdmitted(frozenVer, liveVer, activation, trusted, subjectCurrent, cancelled, budgetOk)
{
}

lemma C1F2_ActivationRevokedAcrossAwaitRefused(
  frozenVer: nat, liveVer: nat, trusted: bool, subjectCurrent: bool, cancelled: bool, budgetOk: bool)
  ensures !REffectAdmitted(frozenVer, liveVer, false, trusted, subjectCurrent, cancelled, budgetOk)
{
}

lemma C1F2_TrustRevokedAcrossAwaitRefused(
  frozenVer: nat, liveVer: nat, activation: bool, subjectCurrent: bool, cancelled: bool, budgetOk: bool)
  ensures !REffectAdmitted(frozenVer, liveVer, activation, false, subjectCurrent, cancelled, budgetOk)
{
}

lemma C1F2_DeadlineExceededRefused(
  frozenVer: nat, liveVer: nat, activation: bool, trusted: bool, subjectCurrent: bool, cancelled: bool)
  ensures !REffectAdmitted(frozenVer, liveVer, activation, trusted, subjectCurrent, cancelled, false)
{
}

lemma C1F2_PositiveEffectWhenUnchanged(frozenVer: nat)
  ensures REffectAdmitted(frozenVer, frozenVer, true, true, true, false, true)
{
}

// ---------------------------------------------------------------------------
// C1-F3 — Provider + mutation lifecycle (reserve before provider; inductive
// per-call bounds; duplicates; independent operation progresses)
// ---------------------------------------------------------------------------

datatype RLife = RLife(
  reserved: bool,
  providerCalls: nat,
  mutationCalls: nat,
  terminal: bool,
  stopped: bool
)

datatype REvent = RReserve | RProviderCall | RApplyMutation | RComplete | RStop

function RStart(): RLife {
  RLife(false, 0, 0, false, false)
}

// The production executeNativeFormatter ordering, mirrored:
//   reserve -> provider (exactly once) -> guarded mutation (exactly once)
//   -> terminal; stop blocks any further provider/mutation admission.
function RStep(s: RLife, e: REvent): RLife {
  match e
  case RReserve =>
    if !s.reserved && !s.terminal && !s.stopped then
      RLife(true, s.providerCalls, s.mutationCalls, s.terminal, s.stopped)
    else s
  case RProviderCall =>
    if s.reserved && s.providerCalls == 0 && !s.terminal && !s.stopped then
      RLife(s.reserved, 1, s.mutationCalls, s.terminal, s.stopped)
    else s
  case RApplyMutation =>
    if s.providerCalls == 1 && s.mutationCalls == 0 && !s.terminal && !s.stopped then
      RLife(s.reserved, s.providerCalls, 1, s.terminal, s.stopped)
    else s
  case RComplete =>
    if s.terminal then s else RLife(s.reserved, s.providerCalls, s.mutationCalls, true, s.stopped)
  case RStop =>
    RLife(s.reserved, s.providerCalls, s.mutationCalls, s.terminal, true)
}

function RRun(s: RLife, evs: seq<REvent>): RLife
  decreases |evs|
{
  if |evs| == 0 then s else RRun(RStep(s, evs[0]), evs[1..])
}

predicate RLifeInv(s: RLife) {
  s.providerCalls <= 1 && s.mutationCalls <= 1
}

lemma C1F3_StepPreservesInv(s: RLife, e: REvent)
  requires RLifeInv(s)
  ensures RLifeInv(RStep(s, e))
{
  match e
  case RReserve =>
  case RProviderCall =>
  case RApplyMutation =>
  case RComplete =>
  case RStop =>
}

lemma C1F3_RunPreservesInv(s: RLife, evs: seq<REvent>)
  requires RLifeInv(s)
  ensures RLifeInv(RRun(s, evs))
  decreases |evs|
{
  if |evs| > 0 {
    C1F3_StepPreservesInv(s, evs[0]);
    C1F3_RunPreservesInv(RStep(s, evs[0]), evs[1..]);
  }
}

// At most one provider request and at most one mutation dispatch over the life.
lemma C1F3_AtMostOnce(evs: seq<REvent>)
  ensures RRun(RStart(), evs).providerCalls <= 1
  ensures RRun(RStart(), evs).mutationCalls <= 1
{
  C1F3_RunPreservesInv(RStart(), evs);
}

// A reserve is required before any provider call.
lemma C1F3_NoProviderWithoutReserve(s: RLife)
  requires !s.reserved
  ensures RStep(s, RProviderCall).providerCalls == s.providerCalls
{
}

// No mutation without a completed provider call.
lemma C1F3_NoMutationWithoutProvider(s: RLife)
  requires s.providerCalls == 0
  ensures RStep(s, RApplyMutation).mutationCalls == s.mutationCalls
{
}

// A terminal operation absorbs every later event: the provider/mutation
// counters are unchanged and terminal remains true (no late effect, no blind
// re-dispatch). A terminal stop may still set the stopped flag; counts and
// terminal are conserved.
lemma C1F3_TerminalAbsorbs(t: RLife, e: REvent)
  requires t.terminal
  ensures RStep(t, e).providerCalls == t.providerCalls
  ensures RStep(t, e).mutationCalls == t.mutationCalls
  ensures RStep(t, e).terminal
{
  match e
  case RReserve =>
  case RProviderCall =>
  case RApplyMutation =>
  case RComplete =>
  case RStop =>
}

// A consumed mutation slot cannot be revived by a duplicate/unknown ack.
lemma C1F3_NoBlindRedispatch(s: RLife)
  requires s.mutationCalls == 1
  ensures RStep(s, RApplyMutation).mutationCalls == s.mutationCalls
{
}

// An independent authorized operation progresses within the bound (positive).
lemma C1F3_IndependentOperationAdmissible()
  ensures RStep(RStart(), RReserve).reserved
  ensures RStep(RStep(RStart(), RReserve), RProviderCall).providerCalls == 1
  ensures RStep(RStep(RStep(RStart(), RReserve), RProviderCall), RApplyMutation).mutationCalls == 1
{
}

// ---------------------------------------------------------------------------
// C1-F4 — Finite state and stop / deadline absorption
// ---------------------------------------------------------------------------

// Zero provider admission after an initial stop.
lemma C1F4_NoProviderAfterStop(s: RLife)
  requires s.stopped
  ensures RStep(s, RProviderCall).providerCalls == s.providerCalls
{
}

// No mutation admission after an initial stop.
lemma C1F4_NoMutationAfterStop(s: RLife)
  requires s.stopped
  ensures RStep(s, RApplyMutation).mutationCalls == s.mutationCalls
{
}

// A stop that follows a known terminal is never reversed by a later event.
lemma C1F4_StopDoesNotReopenTerminal(t: RLife)
  requires t.terminal
  ensures RStep(t, RStop).terminal
{
  C1F3_TerminalAbsorbs(t, RStop);
}

// A bounded registry capacity fails closed at the limit (no blind eviction).
function CapacityAllows(size: nat, max: nat): bool {
  size < max
}

lemma C1F4_CapacityRefusesAtLimit(size: nat, max: nat)
  requires size >= max
  ensures !CapacityAllows(size, max)
{
}

// A pending duplicate does not dispatch a second provider: the provider slot is
// already consumed, so the duplicate observes the SAME state.
lemma C1F4_PendingDuplicateObservesSame(s: RLife)
  requires s.providerCalls == 1
  ensures RStep(s, RProviderCall) == s
{
}

// ---------------------------------------------------------------------------
// C1-F5 — Ingress and option conservation
// ---------------------------------------------------------------------------

// Strict validated ingress: a malformed shape, an oversized count or an
// oversized replacement text never reaches admission (never coerced).
function IngressAdmits(malformed: bool, oversized: bool): bool {
  !malformed && !oversized
}

lemma C1F5_MalformedNeverAdmitted(oversized: bool)
  ensures !IngressAdmits(true, oversized)
{
}

lemma C1F5_OversizedNeverAdmitted(malformed: bool)
  ensures !IngressAdmits(malformed, true)
{
}

lemma C1F5_PositiveIngressAdmitted()
  ensures IngressAdmits(false, false)
{
}

// The captured effective options are forwarded EXACTLY (never substituted).
datatype FmtOptions = FmtOptions(tabSize: nat, insertSpaces: bool)

function ForwardOptions(o: FmtOptions): FmtOptions {
  o
}

lemma C1F5_OptionsPreservedExactly(o: FmtOptions)
  ensures ForwardOptions(o) == o
{
}

// The inherited exact UTF-16 code-unit identity encoding is conserved under the
// registered composition (cited, not duplicated: C2 F1_EncodingInjective).
lemma C1F5_InheritedIdentityEncodingConserved(a: seq<nat>, b: seq<nat>)
  requires forall i :: 0 <= i < |a| ==> a[i] < 65536
  requires forall i :: 0 <= i < |b| ==> b[i] < 65536
  ensures Enc(a) == Enc(b) ==> a == b
{
  F1_EncodingInjective(a, b);
}

// ---------------------------------------------------------------------------
// C1-F6 — Outcome and authority conservation
// ---------------------------------------------------------------------------

// The registered formatter's repaired model-facing outcome vocabulary.
datatype ROutcome =
  | RCCommitted
  | RCNoOp
  | RCChangeUnknown
  | RCProviderTimeout
  | RCDuplicatePending
  | RCOperationConflict
  | RCCapacityReached
  | RCAuthorityUnavailable
  | RCCancelled
  | RCProviderNoResult
  | RCNoEditsOffered
  | RCProposalInvalid

// A timeout is NOT a committed effect and NOT a provider-absence claim.
lemma C1F6_TimeoutDistinctFromCommitted()
  ensures RCProviderTimeout != RCCommitted
  ensures RCProviderTimeout != RCProviderNoResult
  ensures RCProviderTimeout != RCNoOp
{
}

// An authority refusal is distinct from every effect class.
lemma C1F6_AuthorityRefusalDistinctFromEffect()
  ensures RCAuthorityUnavailable != RCCommitted
  ensures RCAuthorityUnavailable != RCNoOp
  ensures RCAuthorityUnavailable != RCChangeUnknown
{
}

lemma C1F6_DuplicatePendingDistinctFromEffect()
  ensures RCDuplicatePending != RCCommitted
{
}

// The inherited refusal-never-produces-an-effect invariant is conserved
// (cited, not duplicated: C2 F5_RefusalNeverProducesAnEffect).
lemma C1F6_InheritedRefusalConservation(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool)
  requires DecideF(activation, trusted, subject, cancelled, obs, valid) != FAdmitted
  ensures match DecideF(activation, trusted, subject, cancelled, obs, valid)
          case FRefused(f) => true
          case FAdmitted => false
{
  F5_RefusalNeverProducesAnEffect(activation, trusted, subject, cancelled, obs, valid);
}

// The inherited adapter outcome conservation is conserved (cited).
lemma C1F6_InheritedAdapterOutcomeConserved(e: EffObs2)
  requires e.cancelledBeforeEffect == false && e.dispatched == true
  requires e.localRefusal == LNone && e.acknowledgement == AckAccepted
  ensures Classify2(Admitted, e) == O2Committed ==> e.planChange == PProvenChange
  ensures Classify2(Admitted, e) == O2NoOp ==> e.planChange == PProvenNoChange
  ensures Classify2(Admitted, e) == O2AcceptedChangeUnknown ==> e.planChange == PUnknown
{
  F5_AdapterOutcomeConserved(e);
}

// The inherited non-disk-writing invariant is conserved (cited).
lemma C1F6_InheritedNonDiskWritingConserved(evs: seq<Ev>)
  ensures !Run(evs).diskWritten
{
  C1F7_RunNeverWritesDisk(evs);
}
