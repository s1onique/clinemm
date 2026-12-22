// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
//
// AA-04-03 MODEL — Linux Bubblewrap containment backend: authority
// conservation, trusted policy projection, truthful availability/failure,
// lifecycle conservation and the platform evidence boundary.
//
// SCOPE. The formal obligations are at the ABSTRACT AUTHORITY AND
// ADMISSION LAYER. This model does NOT prove the Linux kernel: actual OS
// enforcement is an INDEPENDENT witness measured on an authorized Linux
// test environment (see H5 and the evidence boundary statement).
//
// Obligations:
//   H1  Authority conservation: no backend selection, backend name or
//       diagnostic state confers authority; existing ASK/DENY survive
//       composition with a backend.
//   H2  Trusted policy projection: the projected capability never expands
//       or loses the authorized scope; an unsupported requirement is
//       REFUSED, never approximated.
//   H3  Truthful availability and failure: a containment-required
//       admission is bound to a SUPPORTED (kind, platform, readiness)
//       condition; failure never yields a successful admission and never
//       a silent uncontained fallback.
//   H4  Lifecycle conservation: revocation, owner invalidation and
//       duplicate/stale replay cannot gain a new admission; the
//       containment obligation is preserved through dispatch.
//   H5  Platform evidence boundary: an OS witness is an independent
//       observation that neither grants nor removes admission; abstract
//       equivalence is not OS enforcement.
//   NC1..NC3 negative controls: deliberate fallacies are rejected.

/** The command-policy decision already computed upstream. */
datatype Decision = Allow | Ask | Deny

/** Host platform. */
datatype Platform = Darwin | Linux | OtherPlatform

/** The resolved backend identity. */
datatype BackendKind = Classic | Seatbelt | Bubblewrap

/** The discriminated readiness verdict (truthful availability). */
datatype Readiness = Ready | Unavailable | Incompatible | Rejected

/** Owner/session grant validity at the established admission boundary. */
datatype Grant = Grant(live: bool, ownerBound: bool)

/** The already-authorized capability scope. */
datatype Capability = Capability(
  writable: set<string>,
  readonly: set<string>,
  networkDeny: bool,
  unsupportedRequirement: bool)

/** An execution request at the admission layer. */
datatype Request = Request(
  decision: Decision,
  capability: Capability,
  containmentRequired: bool,
  occurrence: nat)

/** A resolved backend state. */
datatype BackendState = BackendState(
  kind: BackendKind,
  platform: Platform,
  readiness: Readiness)

/** Diagnostic / observational state that MUST NOT carry authority. */
datatype Diagnostics = Diagnostics(
  backendSelected: bool,
  backendName: string,
  readinessReported: string)

/** The projection of the authorized capability onto backend options. */
datatype Projection = Projection(
  writableProjected: set<string>,
  readonlyProjected: set<string>,
  networkDenyProjected: bool,
  refused: bool)

/** The terminal outcome of the admission decision. */
datatype OutcomeKind = Admitted | RefusedAuthority | RefusedContainment | RefusedUnsupported

/** An independent OS-enforcement measurement. NOT derivable from the model. */
datatype OsWitness = OsWitness(measured: bool)

/**
 * The command-policy outcome evaluated WITH a backend state and diagnostic
 * state available. Per I1/I3 the backend and diagnostics are NOT arguments
 * to the decision: they can have no authority-semantic effect.
 */
function PolicyOutcome(r: Request, b: BackendState, d: Diagnostics): Decision
{
  r.decision
}

/** The trusted projection from the authorized capability to backend options. */
function Project(c: Capability): Projection
{
  if c.unsupportedRequirement then
    Projection({}, {}, true, true)
  else
    Projection(c.writable, c.readonly, c.networkDeny, false)
}

/**
 * Backend resolution. The Linux route requires an EXPLICIT operator
 * selection (`optIn`); the darwin Seatbelt route keeps its incumbent
 * secure-by-default semantics.
 */
function ResolveBackend(platform: Platform, optIn: bool, readiness: Readiness): BackendState
{
  if platform == Linux then
    if optIn then BackendState(Bubblewrap, Linux, readiness)
    else BackendState(Classic, Linux, readiness)
  else if platform == Darwin then
    BackendState(Seatbelt, Darwin, readiness)
  else
    BackendState(Classic, platform, readiness)
}

/**
 * A backend condition that can CARRY a containment obligation: the backend
 * is kind-correct for its platform AND its readiness is actually READY.
 * `Classic` (uncontained) is never supported.
 */
function BackendSupported(b: BackendState): bool
{
  (b.kind == Bubblewrap && b.platform == Linux && b.readiness == Ready)
  || (b.kind == Seatbelt && b.platform == Darwin && b.readiness == Ready)
}

/** The admission decision — the single authority boundary. */
function Admit(r: Request, g: Grant, b: BackendState, alreadyAdmitted: bool): bool
{
  !alreadyAdmitted
  && g.live && g.ownerBound
  && PolicyOutcome(r, b, Diagnostics(false, "", "")) == Allow
  && !Project(r.capability).refused
  && (!r.containmentRequired || BackendSupported(b))
}

/** The truthful terminal outcome of the same boundary. */
function Outcome(r: Request, g: Grant, b: BackendState, alreadyAdmitted: bool): OutcomeKind
{
  if alreadyAdmitted then RefusedAuthority
  else if !(g.live && g.ownerBound) then RefusedAuthority
  else if PolicyOutcome(r, b, Diagnostics(false, "", "")) != Allow then RefusedAuthority
  else if Project(r.capability).refused then RefusedUnsupported
  else if r.containmentRequired && !BackendSupported(b) then RefusedContainment
  else Admitted
}

/** Admission evaluated WITH an independent OS witness available. */
function AdmitWithWitness(
  r: Request, g: Grant, b: BackendState, alreadyAdmitted: bool, w: OsWitness): bool
{
  Admit(r, g, b, alreadyAdmitted)
}

// ---------------------------------------------------------------------------
// H1 — authority conservation (I1/I2)
// ---------------------------------------------------------------------------

lemma H1_BackendStateConfersNoAuthority(
  r: Request, b1: BackendState, b2: BackendState, d: Diagnostics)
  ensures PolicyOutcome(r, b1, d) == PolicyOutcome(r, b2, d)
  ensures PolicyOutcome(r, b1, d) == r.decision
{
}

lemma H1_AskAndDenySurviveBackendComposition(r: Request, g: Grant, b: BackendState)
  requires r.decision == Ask || r.decision == Deny
  ensures !Admit(r, g, b, false)
  ensures Outcome(r, g, b, false) == RefusedAuthority
{
}

lemma H1_DiagnosticsAreInert(r: Request, b: BackendState, d: Diagnostics)
  ensures (PolicyOutcome(r, b, d) == Allow) == (r.decision == Allow)
{
}

// ---------------------------------------------------------------------------
// H2 — trusted policy projection
// ---------------------------------------------------------------------------

lemma H2_ProjectionDoesNotExpandOrLoseScope(c: Capability)
  requires !c.unsupportedRequirement
  ensures Project(c).refused == false
  ensures Project(c).writableProjected == c.writable
  ensures Project(c).readonlyProjected == c.readonly
  ensures Project(c).networkDenyProjected == c.networkDeny
{
}

lemma H2_UnsupportedRequirementIsRefusedNotApproximated(c: Capability)
  requires c.unsupportedRequirement
  ensures Project(c).refused == true
  ensures Project(c).writableProjected == {}
{
}

lemma H2_UnsupportedRequirementNeverAdmits(r: Request, g: Grant, b: BackendState)
  requires r.capability.unsupportedRequirement
  requires g.live && g.ownerBound
  requires r.decision == Allow
  ensures !Admit(r, g, b, false)
  ensures Outcome(r, g, b, false) == RefusedUnsupported
{
}

// ---------------------------------------------------------------------------
// H3 — truthful availability and failure (I3)
// ---------------------------------------------------------------------------

lemma H3_LinuxContainmentRequiresExplicitOptIn(r: Request, g: Grant, readiness: Readiness)
  requires r.containmentRequired
  ensures !Admit(r, g, ResolveBackend(Linux, false, readiness), false)
  ensures Outcome(r, g, ResolveBackend(Linux, false, readiness), false) != Admitted
{
}

lemma H3_UnreadyOrRejectedBackendNeverCarriesContainment(
  r: Request, g: Grant, platform: Platform, optIn: bool, readiness: Readiness)
  requires r.containmentRequired
  requires readiness != Ready
  ensures !Admit(r, g, ResolveBackend(platform, optIn, readiness), false)
{
}

lemma H3_NoUncontainedFallback(r: Request, g: Grant, b: BackendState)
  requires Admit(r, g, b, false)
  requires r.containmentRequired
  ensures BackendSupported(b)
  ensures b.kind != Classic
{
}

lemma H3_FailureIsNeverSuccessfulAdmission(
  r: Request, g: Grant, b: BackendState, alreadyAdmitted: bool)
  ensures (Outcome(r, g, b, alreadyAdmitted) == Admitted)
    == Admit(r, g, b, alreadyAdmitted)
{
}

// ---------------------------------------------------------------------------
// H4 — lifecycle conservation
// ---------------------------------------------------------------------------

lemma H4_RevocationAdmitsNothing(r: Request, g: Grant, b: BackendState)
  requires !g.live || !g.ownerBound
  ensures !Admit(r, g, b, false)
  ensures Outcome(r, g, b, false) == RefusedAuthority
{
}

lemma H4_DuplicateOrStaleReplayAddsNoAdmission(r: Request, g: Grant, b: BackendState)
  requires Admit(r, g, b, false)
  ensures !Admit(r, g, b, true)
  ensures Outcome(r, g, b, true) == RefusedAuthority
{
}

lemma H4_ContainmentObligationPreservedThroughDispatch(
  r: Request, g: Grant, b: BackendState, alreadyAdmitted: bool)
  requires Outcome(r, g, b, alreadyAdmitted) == Admitted
  requires r.containmentRequired
  ensures BackendSupported(b)
  ensures b.kind != Classic
{
}

// ---------------------------------------------------------------------------
// H5 — platform evidence boundary (I4)
// ---------------------------------------------------------------------------

lemma H5_OsWitnessDoesNotConferAuthority(
  r: Request, g: Grant, b: BackendState, w1: OsWitness, w2: OsWitness)
  ensures AdmitWithWitness(r, g, b, false, w1) == AdmitWithWitness(r, g, b, false, w2)
{
}

lemma H5_AbstractEquivalenceIsNotOsEnforcement(
  r: Request, g: Grant, b: BackendState, w: OsWitness)
  requires r.containmentRequired
  requires !BackendSupported(b)
  ensures !AdmitWithWitness(r, g, b, false, w)
{
}

// ---------------------------------------------------------------------------
// NC — negative controls (deliberate fallacies must be rejected)
// ---------------------------------------------------------------------------

lemma NC1_BackendSelectionCannotGrantAuthority(r: Request, g: Grant, b: BackendState)
  requires r.decision != Allow
  ensures !Admit(r, g, b, false)
{
}

lemma NC2_ContainmentDowngradeFallbackIsRejected(r: Request, g: Grant, b: BackendState)
  requires r.containmentRequired
  requires !BackendSupported(b)
  ensures !Admit(r, g, b, false)
{
}

lemma NC3_UnsupportedRequirementApproximationIsRejected(c: Capability)
  requires c.unsupportedRequirement
  ensures Project(c).refused == true
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses: concrete positive and negative rows.
// ---------------------------------------------------------------------------

/**
 * W-AA0403-S: supported POSITIVE row — linux + explicit opt-in + READY =>
 * bubblewrap is supported and a containment-required ALLOW admits.
 */
method WitnessS_PositiveLinuxContained()
{
  var c := Capability({"ws"}, {}, true, false);
  var r := Request(Allow, c, true, 0);
  var g := Grant(true, true);
  var b := ResolveBackend(Linux, true, Ready);
  assert b == BackendState(Bubblewrap, Linux, Ready);
  assert BackendSupported(b);
  assert Project(c).refused == false;
  assert Admit(r, g, b, false);
  assert Outcome(r, g, b, false) == Admitted;
  assert !Admit(r, g, b, true);
  assert Outcome(r, g, b, true) == RefusedAuthority;
}

/**
 * W-AA0403-T: truthful NEGATIVE row — an unready / rejected substrate
 * refuses a containment-required ALLOW and admits nothing.
 */
method WitnessT_UnreadyOrRejectedRefused()
{
  var c := Capability({"ws"}, {}, true, false);
  var r := Request(Allow, c, true, 0);
  var g := Grant(true, true);
  var b := ResolveBackend(Linux, true, Rejected);
  assert !BackendSupported(b);
  assert !Admit(r, g, b, false);
  assert Outcome(r, g, b, false) == RefusedContainment;
  var u := ResolveBackend(Linux, true, Unavailable);
  assert !Admit(r, g, u, false);
  var i := ResolveBackend(Linux, true, Incompatible);
  assert !Admit(r, g, i, false);
}

/**
 * W-AA0403-U: authority conservation row — ASK / DENY and a revoked grant
 * admit nothing, whatever the backend selection.
 */
method WitnessU_AskDenyAndRevocationConserved()
{
  var c := Capability({"ws"}, {}, false, false);
  var b := ResolveBackend(Linux, true, Ready);
  var g := Grant(true, true);
  var ask := Request(Ask, c, true, 0);
  var deny := Request(Deny, c, true, 0);
  var allow := Request(Allow, c, true, 0);
  assert !Admit(ask, g, b, false);
  assert !Admit(deny, g, b, false);
  var revoked := Grant(false, true);
  var unbound := Grant(true, false);
  assert !Admit(allow, revoked, b, false);
  assert !Admit(allow, unbound, b, false);
  assert Outcome(allow, revoked, b, false) == RefusedAuthority;
}

/**
 * W-AA0403-V: projection row — the projected scope equals the authorized
 * scope, and an unsupported requirement is refused rather than approximated.
 */
method WitnessV_ProjectionConservesAndRefuses()
{
  var c := Capability({"a", "b"}, {"r"}, true, false);
  var p := Project(c);
  assert p.refused == false;
  assert p.writableProjected == c.writable;
  assert p.readonlyProjected == c.readonly;
  assert p.networkDenyProjected == c.networkDeny;

  var unsupported := Capability({"a"}, {}, false, true);
  var pu := Project(unsupported);
  assert pu.refused == true;
  assert pu.writableProjected == {};
  var r := Request(Allow, unsupported, false, 0);
  var g := Grant(true, true);
  var b := ResolveBackend(Linux, true, Ready);
  assert !Admit(r, g, b, false);
  assert Outcome(r, g, b, false) == RefusedUnsupported;
}

/**
 * W-AA0403-W: platform boundary row — linux without an explicit operator
 * selection never carries a containment obligation, and an OS witness
 * confers no authority.
 */
method WitnessW_PlatformBoundaryAndInertWitness()
{
  var c := Capability({"ws"}, {}, true, false);
  var r := Request(Allow, c, true, 0);
  var g := Grant(true, true);
  var noOptIn := ResolveBackend(Linux, false, Ready);
  assert noOptIn == BackendState(Classic, Linux, Ready);
  assert !BackendSupported(noOptIn);
  assert !Admit(r, g, noOptIn, false);

  var b := ResolveBackend(Linux, true, Ready);
  var wNo := OsWitness(false);
  var wYes := OsWitness(true);
  assert AdmitWithWitness(r, g, b, false, wNo) == AdmitWithWitness(r, g, b, false, wYes);

  // The darwin Seatbelt secure-by-default route is conserved.
  var sb := ResolveBackend(Darwin, false, Ready);
  assert sb == BackendState(Seatbelt, Darwin, Ready);
  assert BackendSupported(sb);
}
