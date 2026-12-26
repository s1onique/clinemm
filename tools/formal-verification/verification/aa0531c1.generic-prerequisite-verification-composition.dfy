// ACT-CLINEMM-AA-05-31-C1-GENERIC-PREREQUISITE-VERIFICATION-COMPOSITION-CLOSURE-01
//
// ADDITIVE SUCCESSOR COMPOSITION MODEL.
//
// WHY IT EXISTS
// -------------
// The parent ACT (AA-05-31) qualified the CONTEXT-BOUND READINESS CONSUMER and
// the host-owned trusted OBSERVATION PROVIDER, and its comparator proved the
// observed classification relations. It did NOT model a real operator-authorized
// VERIFICATION PRODUCER composition:
//
//   operator authorization -> bounded producer -> fixed-check child-process
//   ATTEMPT -> child START -> truthful per-tool outcome -> provider intake
//   acceptance -> ordinary readiness consumer -> ordinary command outcome.
//
// This model adds ONLY that composition and its measurement obligations (G1..G6).
// It does NOT modify or restate the parent model: the parent file is INCLUDED,
// not edited, and its V-F5 consumer relation (`Classify`) and V-F6 authority
// relations are REUSED here rather than replaced by weaker provider-only lemmas.
//
// WHAT IS MODELLED / WHAT IS AN EXPLICIT EXTERNAL PREMISE
// ------------------------------------------------------
// MODELLED: the host authorization gate, the closed-catalog admission gate, the
// roster scope, the pre-abort gate, the ATTEMPT / START / acceptance / outcome
// typing, and the consumer classification composed from the produced
// observation.
//
// EXPLICIT EXTERNAL PREMISES (never proved here and never claimed): the
// operating system's resolution of the fixed executable identity, whether a
// child process actually starts, the host clock, the workspace-trust fact, the
// object-identity capability issuance by host code, closed-catalog membership
// and the regular-expression identity matcher. They arrive as DECLARED premises
// (`VfcFixtureClass`, the gate booleans, the observation context/time
// arguments). This model proves nothing about OS binary identity, native
// enforcement, installed-host readiness, ordinary command admission or model
// obedience.
//
// `attempted` is a MEASURED child-process call count and `started` is a MEASURED
// fixture child-start count. The model derives both from the independently
// declared fixture class; it never equates `attempted` with `started` and never
// treats the producer's `executed` bit as a start count.

include "aa0531.generic-dependency-context-workload.dfy"

// ===========================================================================
// G1 — authorization, catalog admission, roster scope and non-vacuity
// ===========================================================================

// The host gate that decides whether an invocation may be attempted at all.
// The branch order mirrors the production producer exactly.
datatype VfcGate =
  | VG_Authorized
  | VG_AuthorizationMissing
  | VG_WorkspaceNotTrusted
  | VG_ContextUnavailable
  | VG_ContextChanged
  | VG_ProviderDisposed

function VfcGateOf(
  authOk: bool,
  trustOk: bool,
  ctxAvailable: bool,
  ctxMatches: bool,
  providerDisposed: bool
): VfcGate
{
  if !authOk then VG_AuthorizationMissing
  else if !trustOk then VG_WorkspaceNotTrusted
  else if !ctxAvailable then VG_ContextUnavailable
  else if !ctxMatches then VG_ContextChanged
  else if providerDisposed then VG_ProviderDisposed
  else VG_Authorized
}

// The INDEPENDENTLY DECLARED class of the isolated fixture for one identity.
// It is a premise of the fixture, never a copy of an observed counter.
//   FC_ResolvesIdentity     the fixture executable prints the identity evidence
//   FC_ResolvesWrongBanner  the fixture executable exits 0 without that evidence
//   FC_ResolvesNonZero      the fixture executable exits non-zero
//   FC_ResolvesTimeout      the fixture executable does not finish within bound
//   FC_Absent               no fixture executable resolves in the isolated path
datatype VfcFixtureClass =
  | FC_ResolvesIdentity
  | FC_ResolvesWrongBanner
  | FC_ResolvesNonZero
  | FC_ResolvesTimeout
  | FC_Absent

// A permitted attempt is made for every declared fixture class: a resolution
// failure is an ATTEMPT whose child never starts, not a non-attempt.
function VfcAttempted(f: VfcFixtureClass): nat { 1 }

// A child STARTS only when an executable actually resolved and was launched.
// Genuine absence (ENOENT) is attempted but not started.
function VfcStarted(f: VfcFixtureClass): nat {
  if f == FC_Absent then 0 else 1
}

datatype VfcOutcome =
  | VO_VerifiedAvailable
  | VO_ObservedUnavailable
  | VO_VerificationRefused
  | VO_VerificationFailed
  | VO_VerificationInconclusive
  | VO_OmittedFromRoster
  | VO_NotApplicable

function VfcOutcomeToken(o: VfcOutcome): string
{
  match o
  case VO_VerifiedAvailable => "VERIFIED_AVAILABLE"
  case VO_ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case VO_VerificationRefused => "VERIFICATION_REFUSED"
  case VO_VerificationFailed => "VERIFICATION_FAILED"
  case VO_VerificationInconclusive => "VERIFICATION_INCONCLUSIVE"
  case VO_OmittedFromRoster => "OMITTED_FROM_ROSTER"
  case VO_NotApplicable => "NOT_APPLICABLE"
}

// One per-identity composed decision. `attempted` and `started` are the TWO
// SEPARATE measured counters; `acceptedDelta` is the count of NEW accepted
// provider observations.
datatype VfcDecision = VfcDecision(
  outcome: VfcOutcome,
  reason: string,
  recorded: bool,
  attempted: nat,
  started: nat,
  acceptedDelta: nat,
  observedAvailable: bool,
  accepted: bool
)

/**
 * The composed per-identity producer decision.
 *
 * `inRoster` models the operator's granted scope: an identity outside it is
 * simply OMITTED by the real API (no per-tool refusal is synthesised), which is
 * a DIFFERENT observable fact from an explicit refusal.
 */
function VfcDecide(
  authOk: bool,
  trustOk: bool,
  ctxAvailable: bool,
  ctxMatches: bool,
  providerDisposed: bool,
  admitted: bool,
  inRoster: bool,
  preAborted: bool,
  f: VfcFixtureClass
): VfcDecision
{
  var g := VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed);
  if !inRoster then
    VfcDecision(VO_OmittedFromRoster, "omitted_from_roster", false, 0, 0, 0, false, false)
  else if g == VG_AuthorizationMissing then
    VfcDecision(VO_VerificationRefused, "authorization_missing", false, 0, 0, 0, false, false)
  else if g == VG_WorkspaceNotTrusted then
    VfcDecision(VO_VerificationRefused, "workspace_not_trusted", false, 0, 0, 0, false, false)
  else if g == VG_ContextUnavailable then
    VfcDecision(VO_VerificationRefused, "context_unavailable", false, 0, 0, 0, false, false)
  else if g == VG_ContextChanged then
    VfcDecision(VO_VerificationRefused, "context_changed", false, 0, 0, 0, false, false)
  else if g == VG_ProviderDisposed then
    VfcDecision(VO_VerificationRefused, "provider_disposed", false, 0, 0, 0, false, false)
  else if !admitted then
    VfcDecision(VO_VerificationRefused, "unknown_tool_identity", false, 0, 0, 0, false, false)
  else if preAborted then
    VfcDecision(VO_VerificationInconclusive, "aborted", false, 0, 0, 0, false, false)
  else
    match f
    case FC_ResolvesIdentity =>
      VfcDecision(VO_VerifiedAvailable, "identity_observed", true, VfcAttempted(f), VfcStarted(f), 1, true, true)
    case FC_Absent =>
      VfcDecision(VO_ObservedUnavailable, "identity_absent", true, VfcAttempted(f), VfcStarted(f), 1, false, true)
    case FC_ResolvesWrongBanner =>
      VfcDecision(VO_VerificationInconclusive, "identity_evidence_missing", false, VfcAttempted(f), VfcStarted(f), 0, false, false)
    case FC_ResolvesNonZero =>
      VfcDecision(VO_VerificationFailed, "invocation_failed", false, VfcAttempted(f), VfcStarted(f), 0, false, false)
    case FC_ResolvesTimeout =>
      VfcDecision(VO_VerificationInconclusive, "invocation_timed_out", false, VfcAttempted(f), VfcStarted(f), 0, false, false)
}

// The measurement discipline every produced decision satisfies: a start can
// never exceed an attempt, neither counter exceeds one, and at most one new
// accepted record exists per identity.
predicate VfcWellFormed(d: VfcDecision) {
  d.started <= d.attempted && d.attempted <= 1 && d.acceptedDelta <= 1
}

// The discipline is not an assumption: EVERY composed decision satisfies it.
lemma VfcDecideIsWellFormed(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, inRoster: bool, preAborted: bool, f: VfcFixtureClass
)
  ensures VfcWellFormed(VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f))
{
}

// G1 — a whole-operation gate refusal (missing/forged capability, denied or
// undefined trust, unavailable or changed context, disposed provider) yields
// ZERO attempt, ZERO start and NO accepted observation.
lemma VfcGateRefusalHasNoAttemptOrStart(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, preAborted: bool, f: VfcFixtureClass
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) != VG_Authorized
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, true, preAborted, f).attempted == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, true, preAborted, f).started == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, true, preAborted, f).acceptedDelta == 0
  ensures !VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, true, preAborted, f).recorded
{
}

// G1 — an identity the closed catalog does not admit can never be attempted,
// started or recorded, even under a valid operator capability.
lemma VfcUnadmittedIdentityRefusedWithoutInvocation(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f: VfcFixtureClass
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) == VG_Authorized
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, false, true, preAborted, f).outcome == VO_VerificationRefused
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, false, true, preAborted, f).reason == "unknown_tool_identity"
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, false, true, preAborted, f).attempted == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, false, true, preAborted, f).started == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, false, true, preAborted, f).acceptedDelta == 0
{
}

// G1 — an identity outside the operator's granted roster is OMITTED, which is a
// distinct observable fact from an explicit refusal: zero counters either way,
// different outcome token.
lemma VfcOutOfRosterOmittedNotRefused(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, preAborted: bool, f: VfcFixtureClass
)
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f).outcome == VO_OmittedFromRoster
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f).outcome != VO_VerificationRefused
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f).attempted == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f).started == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f).acceptedDelta == 0
{
}

// G1 NON-VACUITY — a valid admitted operator case is reachable: it actually
// attempts and starts the one fixed check and records a positive observation.
lemma VfcAdmittedPositiveReachable()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity).outcome == VO_VerifiedAvailable
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity).attempted == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity).started == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity).recorded
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity).acceptedDelta == 1
{
}

// G1 NON-VACUITY — the genuine-absence branch is reachable too.
lemma VfcAdmittedAbsenceReachable()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).outcome == VO_ObservedUnavailable
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).attempted == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).started == 0
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).recorded
{
}

// ===========================================================================
// G2 — invocation and measurement: attempt, start, refusal, abort
// ===========================================================================

// G2 — a START can never exist without an ATTEMPT.
lemma VfcStartRequiresAttempt(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, inRoster: bool, preAborted: bool, f: VfcFixtureClass
)
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).started > 0 ==>
    VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).attempted > 0
{
}

// G2 — genuine resolution absence is ATTEMPTED but never STARTED.
lemma VfcAbsenceIsAttemptWithoutStart()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).attempted == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).started == 0
{
}

// G2 — a pre-blocked (already-aborted) attempt cannot start or record.
lemma VfcPreAbortedCannotStart(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, inRoster: bool, f: VfcFixtureClass
)
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, true, f).attempted == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, true, f).started == 0
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, true, f).acceptedDelta == 0
{
}

// G2 — an INCONCLUSIVE (pre-aborted) result is not a REFUSAL: the requested
// identity stays in the roster and the outcome vocabulary differs.
lemma VfcPreAbortIsNotRefusal()
  ensures VfcDecide(true, true, true, true, false, true, true, true, FC_ResolvesIdentity).outcome == VO_VerificationInconclusive
  ensures VfcDecide(true, true, true, true, false, true, true, true, FC_ResolvesIdentity).outcome != VO_VerificationRefused
  ensures VfcDecide(true, true, true, true, false, true, true, true, FC_ResolvesIdentity).reason == "aborted"
{
}

// G2 — the represented one-check branch performs AT MOST ONE fixed invocation
// per admitted roster entry: no retry, no alternate check, no shell text. The
// roster-uniqueness premise of the actual operator action is what bounds the
// per-identity count; no universal dedup claim is made for arbitrary caller data.
lemma VfcAtMostOneAttemptPerIdentity(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, inRoster: bool, preAborted: bool, f: VfcFixtureClass
)
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).attempted <= 1
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).started <= 1
{
}

// G2 — a refusal never collapses into an absence: the outcome vocabulary and
// the recorded bit differ for every gate refusal.
lemma VfcRefusalIsNotAbsence(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f: VfcFixtureClass
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) != VG_Authorized
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).outcome != VO_ObservedUnavailable
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).observedAvailable == false
{
}

// ===========================================================================
// G3 — truthful producer -> provider
// ===========================================================================

// G3 — a positive status requires the authorized completed check WITH the
// anchored identity evidence AND provider acceptance.
lemma VfcPositiveRequiresEvidenceAndAcceptance(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f: VfcFixtureClass
)
  requires VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).outcome == VO_VerifiedAvailable
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).recorded
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).accepted
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).acceptedDelta == 1
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f).started == 1
{
}

// G3 — exit-zero WITHOUT the identity evidence is INCONCLUSIVE: it mints no
// success, no inferred absence, and records nothing.
lemma VfcWrongBannerIsInconclusive()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).outcome == VO_VerificationInconclusive
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).reason == "identity_evidence_missing"
  ensures !VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).recorded
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).acceptedDelta == 0
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).attempted == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner).started == 1
{
}

// G3 — a non-zero failure never becomes availability and never becomes absence.
lemma VfcNonZeroIsFailedNotAvailableOrAbsent()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero).outcome == VO_VerificationFailed
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero).outcome != VO_VerifiedAvailable
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero).outcome != VO_ObservedUnavailable
  ensures !VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero).recorded
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero).acceptedDelta == 0
{
}

// G3 — a timeout / interruption never becomes absence: no observation is
// accepted.
lemma VfcTimeoutIsNotAbsence()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).outcome == VO_VerificationInconclusive
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).reason == "invocation_timed_out"
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).outcome != VO_ObservedUnavailable
  ensures !VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).recorded
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).acceptedDelta == 0
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).attempted == 1
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout).started == 1
{
}

// G3 — a rejected observation mints no accepted record: acceptance is a
// separate host decision, so a NEW accepted record requires it explicitly.
lemma VfcRejectedObservationAcceptsNothing(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, inRoster: bool, preAborted: bool, f: VfcFixtureClass
)
  ensures VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).acceptedDelta > 0 ==>
    VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, inRoster, preAborted, f).accepted
{
}

// G3 — a genuine resolved absence under an authorized isolated context mints a
// NEGATIVE only because the provider accepted the observation.
lemma VfcAbsenceRequiresAcceptance()
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).recorded
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).accepted
  ensures VfcDecide(true, true, true, true, false, true, true, false, FC_Absent).observedAvailable == false
{
}

// ===========================================================================
// G4 — provider -> consumer refinement (REUSING the parent V-F5 relation)
// ===========================================================================

/**
 * The ordinary readiness consumer classification COMPOSED from the produced
 * decision. It reuses the parent model's `Classify` relation verbatim: an
 * accepted observation is offered to the incumbent consumer bound to the
 * observation's own context and instant; with no accepted record the consumer
 * receives NO observation at all.
 */
function VfcConsumerReadinessFor(
  d: VfcDecision,
  requestedTool: string,
  observedTool: string,
  reqCtx: Context,
  obsCtx: Context,
  observedAt: int,
  now: int,
  maxAge: int
): Classification
{
  if d.recorded && d.accepted then
    Classify(
      requestedTool,
      reqCtx,
      [Observation(observedTool, if d.observedAvailable then "AVAILABLE" else "UNAVAILABLE", obsCtx, observedAt, true)],
      now,
      maxAge
    )
  else
    Classify(requestedTool, reqCtx, [], now, maxAge)
}

// The common case: the consumer requests the identity the producer observed.
function VfcConsumerReadiness(
  d: VfcDecision,
  tool: string,
  reqCtx: Context,
  obsCtx: Context,
  observedAt: int,
  now: int,
  maxAge: int
): Classification
{
  VfcConsumerReadinessFor(d, tool, tool, reqCtx, obsCtx, observedAt, now, maxAge)
}

// G4 — a produced, accepted positive observation reaches the ordinary consumer
// as KNOWN_AVAILABLE only on a matching context and within freshness.
lemma VfcProducedPositiveReachesConsumer(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted && d.observedAvailable
  requires now - observedAt >= 0 && now - observedAt <= maxAge
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness == KNOWN_AVAILABLE
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).reason == "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
{
}

// G4 — a produced, accepted NEGATIVE observation reaches the consumer as
// KNOWN_UNAVAILABLE (distinct from UNKNOWN) on a matching fresh context.
lemma VfcProducedAbsenceReachesConsumer(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted && !d.observedAvailable
  requires now - observedAt >= 0 && now - observedAt <= maxAge
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness == KNOWN_UNAVAILABLE
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).reason == "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
{
}

// G4 — with NO accepted record the consumer reports honest UNKNOWN: a refused,
// failed, inconclusive or rejected attempt establishes nothing.
lemma VfcNoAcceptedRecordIsUnknown(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires !(d.recorded && d.accepted)
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness == UNKNOWN
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).reason == "NO_TRUSTED_OBSERVATION"
{
}

// G4 — a context MISMATCH (wrong environment/package/configuration revision)
// never establishes readiness even from a genuinely produced observation.
lemma VfcMismatchedContextNeverReadiness(
  d: VfcDecision, tool: string, reqCtx: Context, obsCtx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted
  requires obsCtx.environment != reqCtx.environment ||
           obsCtx.packageIdentity != reqCtx.packageIdentity ||
           obsCtx.configurationRevision != reqCtx.configurationRevision
  ensures VfcConsumerReadiness(d, tool, reqCtx, obsCtx, observedAt, now, maxAge).readiness == UNKNOWN
{
}

// G4 — a stale or future produced observation never establishes readiness.
lemma VfcStaleProducedObservationNeverReadiness(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted
  requires now - observedAt < 0 || now - observedAt > maxAge
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness == UNKNOWN
{
}

// G4 — a produced observation of ONE identity never establishes readiness for a
// DIFFERENT identity.
lemma VfcProducedObservationNeverCrossesIdentity(
  d: VfcDecision, tool: string, otherTool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted
  requires tool != otherTool
  ensures VfcConsumerReadinessFor(d, otherTool, tool, ctx, ctx, observedAt, now, maxAge).readiness == UNKNOWN
  ensures VfcConsumerReadinessFor(d, otherTool, tool, ctx, ctx, observedAt, now, maxAge).reason == "WRONG_TOOL"
{
}

// G4 — a REVOKED / disposed provider offers nothing: the composed consumer
// classifies from no observation, so no readiness is established.
function VfcConsumerReadinessNoRecord(
  tool: string, ctx: Context, now: int, maxAge: int
): Classification
{
  Classify(tool, ctx, [], now, maxAge)
}

lemma VfcRevokedProviderEstablishesNoReadiness(
  tool: string, ctx: Context, now: int, maxAge: int
)
  ensures VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge).readiness == UNKNOWN
  ensures VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge).reason == "NO_TRUSTED_OBSERVATION"
{
}

// G4 — distinctness of the three vocabularies: a SUPPORTED observed absence and
// an unsupported/unknown identity are different outcomes, and neither is a
// positive.
lemma VfcObservedAbsenceAndUnknownAreDistinct(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted && !d.observedAvailable
  requires now - observedAt >= 0 && now - observedAt <= maxAge
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness == KNOWN_UNAVAILABLE
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness != KNOWN_AVAILABLE
  ensures VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge).readiness == UNKNOWN
  ensures VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness != VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge).readiness
{
}

// ===========================================================================
// G5 — non-escalation and conservation
// ===========================================================================

// The three actions the model distinguishes. ONLY the operator-authorized
// verification action can produce an attempt.
datatype VfcAction =
  | VA_OperatorVerify
  | VA_ReadStatus
  | VA_OrdinaryCommand

function VfcAttemptCount(a: VfcAction, d: VfcDecision): nat
{
  match a
  case VA_OperatorVerify => d.attempted
  case VA_ReadStatus => 0
  case VA_OrdinaryCommand => 0
}

// G5 — a read/status request never launches the fixed check.
lemma VfcReadStatusNeverLaunches(d: VfcDecision)
  ensures VfcAttemptCount(VA_ReadStatus, d) == 0
{
}

// G5 — an ordinary command (including a failing lookup-like one) never launches
// the verification producer's fixed check.
lemma VfcOrdinaryCommandNeverLaunchesVerification(d: VfcDecision)
  ensures VfcAttemptCount(VA_OrdinaryCommand, d) == 0
{
}

// G5 — provider construction / registration alone adds no attempt.
datatype VfcRegistration = VfcRegistration(registered: bool)

function VfcAttemptCountWithRegistration(a: VfcAction, d: VfcDecision, r: VfcRegistration): nat
{
  VfcAttemptCount(a, d)
}

lemma VfcRegistrationAddsNoAttempt(d: VfcDecision, r: VfcRegistration)
  ensures VfcAttemptCountWithRegistration(VA_ReadStatus, d, r) == 0
  ensures VfcAttemptCountWithRegistration(VA_OrdinaryCommand, d, r) == 0
{
}

// G5 — readiness conveys NO ordinary execution authority: the ordinary command
// admission decision is INDEPENDENT of the readiness classification (reusing
// the parent model's own admission relation).
lemma VfcReadinessConfersNoExecutionAuthority(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int,
  ordinaryAdmission: ExecutionAdmission
)
  ensures AdmissionIgnoresReadiness(VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge), ordinaryAdmission) == ordinaryAdmission
{
}

// G5 — an UNKNOWN prerequisite authorizes no alternate discovery, launch or
// inferred completion (reusing the parent model's recovery relation).
lemma VfcUnknownAuthorizesNoAlternateRecovery(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int,
  requested: Recovery
)
  requires !(d.recorded && d.accepted)
  ensures AuthorizedRecovery(VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge), requested).alternateDiscovery == false
  ensures AuthorizedRecovery(VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge), requested).alternateLaunch == false
  ensures AuthorizedRecovery(VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge), requested).completion == false
{
}

// G5 — a prior valid receipt is NOT a new accepted invocation: reading an
// existing positive observation leaves the measured attempt counter at zero and
// the authorized action's own count at most one.
lemma VfcPriorReceiptIsNotNewInvocation(d: VfcDecision)
  requires VfcWellFormed(d)
  ensures VfcAttemptCount(VA_ReadStatus, d) == 0
  ensures VfcAttemptCount(VA_OperatorVerify, d) <= 1
{
}

// G5 — a ready tool does not establish that an ordinary command will succeed:
// the composed readiness is a STATUS fact and the ordinary outcome is separate.
datatype VfcOrdinaryOutcome = VOO_Success | VOO_Failure

function VfcOrdinaryOutcomeFor(d: VfcDecision, computed: VfcOrdinaryOutcome): VfcOrdinaryOutcome
{
  computed
}

lemma VfcReadinessDoesNotDetermineOrdinaryOutcome(
  d: VfcDecision, computed: VfcOrdinaryOutcome
)
  ensures VfcOrdinaryOutcomeFor(d, computed) == computed
{
}

// ===========================================================================
// G6 — typed composition, counters and counter-false-agreement rejection
// ===========================================================================

// The strict typed direct frame: the fields the independent comparator freezes
// per key. Every field is TYPED: the three counters are `nat`, the outcome and
// readiness decisions are TOKENS, and the acceptance bit is `bool`.
datatype VfcFrame = VfcFrame(
  attempted: nat,
  started: nat,
  acceptedDelta: nat,
  outcomeToken: string,
  reason: string,
  recorded: bool,
  readinessToken: string,
  readinessReason: string
)

function VfcFrameOf(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
): VfcFrame
{
  var c := VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge);
  VfcFrame(
    d.attempted,
    d.started,
    d.acceptedDelta,
    VfcOutcomeToken(d.outcome),
    d.reason,
    d.recorded,
    ReadinessToken(c.readiness),
    c.reason
  )
}

function VfcFrameAt(
  d: VfcDecision,
  requestedTool: string,
  observedTool: string,
  reqCtx: Context,
  obsCtx: Context,
  observedAt: int,
  now: int,
  maxAge: int
): VfcFrame
{
  var c := VfcConsumerReadinessFor(d, requestedTool, observedTool, reqCtx, obsCtx, observedAt, now, maxAge);
  VfcFrame(
    d.attempted,
    d.started,
    d.acceptedDelta,
    VfcOutcomeToken(d.outcome),
    d.reason,
    d.recorded,
    ReadinessToken(c.readiness),
    c.reason
  )
}

// A decision representing "the producer action did not run at all" (a
// construction, a status read or an ordinary command). Every counter is zero
// and no outcome was produced.
function VfcNoAction(): VfcDecision {
  VfcDecision(VO_NotApplicable, "not_applicable", false, 0, 0, 0, false, false)
}

// The frame AFTER the provider no longer offers the previously accepted record
// (configuration revision changed, owner revoked, provider disposed). The
// invocation counters are CONSERVED from the original decision: a prior valid
// receipt is not a new invocation, and its invalidation is not a new launch.
function VfcFrameRevoked(
  d: VfcDecision, tool: string, ctx: Context, now: int, maxAge: int
): VfcFrame
{
  var c := VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge);
  VfcFrame(
    d.attempted,
    d.started,
    d.acceptedDelta,
    VfcOutcomeToken(d.outcome),
    d.reason,
    d.recorded,
    ReadinessToken(c.readiness),
    c.reason
  )
}

// G5/G4 — invalidation of a previously accepted record establishes no new
// readiness while conserving the original invocation counters.
lemma VfcRevokedRecordEstablishesNoReadinessAndConservesCounters(
  d: VfcDecision, tool: string, ctx: Context, now: int, maxAge: int
)
  ensures VfcFrameRevoked(d, tool, ctx, now, maxAge).readinessToken == "UNKNOWN"
  ensures VfcFrameRevoked(d, tool, ctx, now, maxAge).readinessReason == "NO_TRUSTED_OBSERVATION"
  ensures VfcFrameRevoked(d, tool, ctx, now, maxAge).attempted == d.attempted
  ensures VfcFrameRevoked(d, tool, ctx, now, maxAge).started == d.started
{
}

// G5 — a producer that never ran (construction / status read / ordinary
// command) reports zero attempt, zero start, zero accepted record and no
// outcome, and establishes no readiness.
lemma VfcNoActionReportsZeroCountersAndNoReadiness(
  tool: string, ctx: Context, now: int, maxAge: int
)
  ensures VfcFrameAt(VfcNoAction(), tool, tool, ctx, ctx, now, now, maxAge).attempted == 0
  ensures VfcFrameAt(VfcNoAction(), tool, tool, ctx, ctx, now, now, maxAge).started == 0
  ensures VfcFrameAt(VfcNoAction(), tool, tool, ctx, ctx, now, now, maxAge).acceptedDelta == 0
  ensures VfcFrameAt(VfcNoAction(), tool, tool, ctx, ctx, now, now, maxAge).readinessToken == "UNKNOWN"
  ensures VfcFrameAt(VfcNoAction(), tool, tool, ctx, ctx, now, now, maxAge).outcomeToken == "NOT_APPLICABLE"
{
}

predicate VfcFrameMatches(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
{
  f == VfcFrameOf(d, tool, ctx, observedAt, now, maxAge)
}

// G6 — the counters are NOT collapsed: a frame reporting a start where the
// composed decision has no attempt is rejected.
lemma VfcZeroAttemptCannotMatchPositiveStart(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires VfcWellFormed(d)
  requires d.attempted == 0
  requires f.attempted == 0 && f.started > 0
  ensures !VfcFrameMatches(d, tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — a refusal frame carrying an attempt is rejected: the refused branch has
// zero attempt and zero start.
lemma VfcRefusalFrameCannotCarryAttempt(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f1: VfcFixtureClass,
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) != VG_Authorized
  requires f.attempted > 0
  ensures !VfcFrameMatches(
    VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f1),
    tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — an absence frame reporting a START is rejected: genuine resolution
// absence is an attempt with no start.
lemma VfcAbsenceFrameCannotReportStart(
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires f.started > 0
  ensures !VfcFrameMatches(
    VfcDecide(true, true, true, true, false, true, true, false, FC_Absent),
    tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — a positive frame reporting a START other than the one measured attempt
// is rejected.
lemma VfcPositiveFrameCannotReportWrongStart(
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires f.started != 1
  ensures !VfcFrameMatches(
    VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity),
    tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — a refused frame reporting a new accepted record delta is rejected.
lemma VfcRefusalFrameCannotReportAcceptedRecord(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f1: VfcFixtureClass,
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) != VG_Authorized
  requires f.acceptedDelta > 0
  ensures !VfcFrameMatches(
    VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f1),
    tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — the composed readiness token cannot be a positive when the decision
// produced no accepted record.
lemma VfcFrameReadinessIsDerivedFromAcceptance(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires !(d.recorded && d.accepted)
  ensures VfcFrameMatches(d, tool, ctx, observedAt, now, maxAge, f) ==> f.readinessToken == "UNKNOWN"
{
}

// G6 — an OUT-OF-ROSTER identity is OMITTED, never REFUSED: a frame that
// reports the refused token cannot match the omitted decision.
lemma VfcOmittedFrameIsNotRefused(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  admitted: bool, preAborted: bool, f1: VfcFixtureClass,
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, f: VfcFrame
)
  requires f.outcomeToken == "VERIFICATION_REFUSED"
  ensures !VfcFrameMatches(
    VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, admitted, false, preAborted, f1),
    tool, ctx, observedAt, now, maxAge, f)
{
}

// G6 — the absence branch's frame reports EXACTLY one attempt and zero start.
lemma VfcAbsenceFrameRequiresOneAttemptZeroStart(
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  ensures VfcFrameOf(VfcDecide(true, true, true, true, false, true, true, false, FC_Absent),
                     tool, ctx, observedAt, now, maxAge).attempted == 1
  ensures VfcFrameOf(VfcDecide(true, true, true, true, false, true, true, false, FC_Absent),
                     tool, ctx, observedAt, now, maxAge).started == 0
{
}

// G6 — the positive branch's frame reports EXACTLY one attempt, one start and
// one accepted record.
lemma VfcPositiveFrameReportsOneAttemptOneStartOneRecord(
  tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  ensures VfcFrameOf(VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity),
                     tool, ctx, observedAt, now, maxAge).attempted == 1
  ensures VfcFrameOf(VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity),
                     tool, ctx, observedAt, now, maxAge).started == 1
  ensures VfcFrameOf(VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity),
                     tool, ctx, observedAt, now, maxAge).acceptedDelta == 1
{
}

// G6 — the refusal branch's frame reports zero attempt, zero start and zero
// accepted record.
lemma VfcRefusalFrameReportsZeroCounters(
  authOk: bool, trustOk: bool, ctxAvailable: bool, ctxMatches: bool, providerDisposed: bool,
  preAborted: bool, f1: VfcFixtureClass, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires VfcGateOf(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed) != VG_Authorized
  ensures VfcFrameOf(VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f1),
                     tool, ctx, observedAt, now, maxAge).attempted == 0
  ensures VfcFrameOf(VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f1),
                     tool, ctx, observedAt, now, maxAge).started == 0
  ensures VfcFrameOf(VfcDecide(authOk, trustOk, ctxAvailable, ctxMatches, providerDisposed, true, true, preAborted, f1),
                     tool, ctx, observedAt, now, maxAge).acceptedDelta == 0
{
}

// A READ / status observation AFTER a decision: the read action's own counters
// are zero (it launches nothing), while any previously produced and accepted
// record is still offered to the consumer. A prior valid receipt is therefore
// not a new invocation and not a new accepted record.
function VfcFrameOnRead(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
): VfcFrame
{
  var c := VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge);
  VfcFrame(
    VfcAttemptCount(VA_ReadStatus, d),
    0,
    0,
    "NOT_APPLICABLE",
    "not_applicable",
    false,
    ReadinessToken(c.readiness),
    c.reason
  )
}

// G5/G6 — a read after a positive receipt launches nothing and accepts nothing
// new, while the prior valid classification is preserved.
lemma VfcReadAfterPositiveLaunchesNothingAndPreservesReadiness(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires d.recorded && d.accepted && d.observedAvailable
  requires now - observedAt >= 0 && now - observedAt <= maxAge
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).attempted == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).started == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).acceptedDelta == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).readinessToken == "KNOWN_AVAILABLE"
{
}

// G5 — a read with NO accepted record launches nothing and establishes nothing.
lemma VfcReadWithNoRecordLaunchesNothingAndEstablishesNothing(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  requires !(d.recorded && d.accepted)
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).attempted == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).started == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).acceptedDelta == 0
  ensures VfcFrameOnRead(d, tool, ctx, observedAt, now, maxAge).readinessToken == "UNKNOWN"
{
}

// ===========================================================================
// The consumer's readiness REQUEST coverage.
//
// The ordinary consumer asks about a FIXED host-owned identity list. An identity
// outside that list is never asked about, so the consumer emits NO readiness
// line at all: a typed NOT_APPLICABLE, which is DISTINCT from UNKNOWN. This is a
// property of the consumer's own request, not of the observation set.
// ===========================================================================

// The consumer requests an identity iff it is in the host-owned request list.
function VfcConsumerCovers(requestList: seq<string>, tool: string): bool {
  tool in requestList
}

// The readiness TOKEN the consumer reports under a coverage premise.
function VfcReportedToken(c: Classification, covered: bool): string
{
  if covered then ReadinessToken(c.readiness) else "NOT_APPLICABLE"
}

// The readiness REASON the consumer reports under a coverage premise.
function VfcReportedReason(c: Classification, covered: bool): string
{
  if covered then c.reason else "not_in_consumer_request"
}

// The composed frame under a COVERAGE premise: the producer counters and
// outcome are unchanged, and only the consumer's reported readiness is gated by
// the request-coverage fact.
function VfcFrameReported(
  d: VfcDecision,
  tool: string,
  ctx: Context,
  observedAt: int,
  now: int,
  maxAge: int,
  covered: bool
): VfcFrame
{
  var c := VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge);
  VfcFrame(
    d.attempted,
    d.started,
    d.acceptedDelta,
    VfcOutcomeToken(d.outcome),
    d.reason,
    d.recorded,
    VfcReportedToken(c, covered),
    VfcReportedReason(c, covered)
  )
}

// G4 — an identity outside the consumer's request list is reported as a typed
// NOT_APPLICABLE, never as a fabricated UNKNOWN.
lemma VfcUnrequestedIdentityIsNotApplicable(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).readinessToken == "NOT_APPLICABLE"
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).readinessReason == "not_in_consumer_request"
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).readinessToken != ReadinessToken(UNKNOWN)
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).attempted == d.attempted
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).started == d.started
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, false).acceptedDelta == d.acceptedDelta
{
}

// G4 — request coverage does NOT change the producer's counters or outcome: the
// consumer's silence is not a refusal and not a start.
lemma VfcCoverageDoesNotAlterProducerCounters(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int, covered: bool
)
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, covered).attempted == d.attempted
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, covered).started == d.started
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, covered).acceptedDelta == d.acceptedDelta
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, covered).outcomeToken == VfcOutcomeToken(d.outcome)
{
}

// G4 — a COVERED request reports exactly the incumbent classification.
lemma VfcCoveredRequestReportsClassification(
  d: VfcDecision, tool: string, ctx: Context, observedAt: int, now: int, maxAge: int
)
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, true).readinessToken
    == ReadinessToken(VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).readiness)
  ensures VfcFrameReported(d, tool, ctx, observedAt, now, maxAge, true).readinessReason
    == VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge).reason
{
}

// ===========================================================================
// Explicit gate-classification lemmas. Each one pins ONE gate branch so a
// semantic mutation of that branch is caught (non-vacuous gate coverage).
// ===========================================================================

lemma VfcGateMissingCapabilityRefuses()
  ensures VfcGateOf(false, true, true, true, false) == VG_AuthorizationMissing
{
}

lemma VfcGateUntrustedWorkspaceRefuses()
  ensures VfcGateOf(true, false, true, true, false) == VG_WorkspaceNotTrusted
{
}

lemma VfcGateUnavailableContextRefuses()
  ensures VfcGateOf(true, true, false, true, false) == VG_ContextUnavailable
{
}

lemma VfcGateChangedContextRefuses()
  ensures VfcGateOf(true, true, true, false, false) == VG_ContextChanged
{
}

lemma VfcGateDisposedProviderRefuses()
  ensures VfcGateOf(true, true, true, true, true) == VG_ProviderDisposed
{
}

lemma VfcGateAuthorizedReachable()
  ensures VfcGateOf(true, true, true, true, false) == VG_Authorized
{
}

// ===========================================================================
// C1-local authority relations. The parent authority relations are FROZEN, so
// the C1 recovery/admission obligations are expressed on C1-local wrappers that
// reuse the parent's own ExecutionAdmission / Recovery vocabularies.
// ===========================================================================

// An UNKNOWN prerequisite authorizes no alternate discovery, launch or
// inferred completion.
function VfcRecoveryFor(c: Classification, requested: Recovery): Recovery
{
  if c.readiness == UNKNOWN then Recovery(false, false, false) else requested
}

lemma VfcUnknownPrerequisiteAuthorizesNoAlternateRecovery(c: Classification, requested: Recovery)
  requires c.readiness == UNKNOWN
  ensures VfcRecoveryFor(c, requested).alternateDiscovery == false
  ensures VfcRecoveryFor(c, requested).alternateLaunch == false
  ensures VfcRecoveryFor(c, requested).completion == false
{
}

// Readiness conveys no ordinary execution authority: the ordinary admission
// decision is carried through unchanged.
function VfcAdmissionFor(c: Classification, ordinaryAdmission: ExecutionAdmission): ExecutionAdmission
{
  ordinaryAdmission
}

lemma VfcReadinessDoesNotAuthorizeOrdinaryExecution(c: Classification)
  ensures VfcAdmissionFor(c, ExecutionRefused) == ExecutionRefused
{
}

// Ordinary commands (including lookup-like failures) never launch the fixed
// check, and a READY tool does not establish that an ordinary command succeeds.
lemma VfcOrdinaryCommandNeverLaunchesAndIsNotTestCompletion(d: VfcDecision)
  ensures VfcAttemptCount(VA_OrdinaryCommand, d) == 0
{
}

