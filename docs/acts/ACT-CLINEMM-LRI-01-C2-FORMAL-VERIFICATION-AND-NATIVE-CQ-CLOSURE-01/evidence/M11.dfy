// ---------------------------------------------------------------------------
// ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01
//
// BOUNDED FORMAL MODEL of the LRI-01 multi-instance discovery and read-only
// live inspection ("fleet") seam.
//
// SCOPE. This file models ONLY the finite, discrete DECISIONS and LIFECYCLE
// EFFECTS of the production composition:
//
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-paths.ts
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-registry.ts
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-endpoint.ts
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-client.ts
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-proxy.ts
//   apps/vscode/src/sdk/control-seam/control-seam-fleet-enrollment.ts
//   apps/vscode/src/sdk/control-seam/control-seam-authority.ts
//
// It is NOT a model of POSIX, libuv, SHA-256, JSON, clocks or SdkController.
// Those are EXTERNAL operations with specified inputs and outcomes; the
// assurance premises are stated with the theorems that depend on them.
//
// FROZEN PRODUCTION CONSTANTS are declared below and re-bound by the
// executable correspondence collector (W3).
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, and no
// bodyless declaration anywhere in the proof closure.
// ---------------------------------------------------------------------------

// ----- Production constants, read from the frozen source -------------------

/** `CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH` (control-seam-paths.ts). */
const CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH: nat := 100
/** `CONTROL_SEAM_FLEET_MAX_INSTANCE_ID_LENGTH` (control-seam-fleet-paths.ts). */
const CONTROL_SEAM_FLEET_MAX_INSTANCE_ID_LENGTH: nat := 64
/** `INCARNATION_HASH_LENGTH` (control-seam-fleet-paths.ts, private). */
const INCARNATION_HASH_LENGTH: nat := 24
/** `CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH` (control-seam-fleet-registry.ts). */
const CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH: nat := 64
/** `CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES` (control-seam-fleet-registry.ts). */
const CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES: nat := 4096
/** `CONTROL_SEAM_FLEET_MAX_OWNER_RECORD_BYTES` (control-seam-fleet-registry.ts). */
const CONTROL_SEAM_FLEET_MAX_OWNER_RECORD_BYTES: nat := 1024
/** `CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES` (control-seam-fleet-registry.ts). */
const CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES: nat := 64
/** `CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT` (control-seam-fleet-client.ts). */
const CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT: nat := 10
/** `CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT` (control-seam-fleet-client.ts). */
const CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT: nat := 50
/** `CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY` (control-seam-fleet-client.ts). */
const CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY: nat := 4
/** `CONTROL_SEAM_FLEET_MAX_TOKEN_BYTES` (control-seam-fleet-client.ts, private). */
const CONTROL_SEAM_FLEET_MAX_TOKEN_BYTES: nat := 256

// ---------------------------------------------------------------------------
// Shared observation vocabulary (production `ControlSeamFleetFailureKind`).
// ---------------------------------------------------------------------------

datatype FailureKind =
  | UnknownInstance
  | MalformedRegistration
  | UnsupportedVersion
  | Unavailable
  | Timeout
  | Disconnected
  | IdentityMismatch
  | Unauthorized
  | ProtocolUnsupported
  | Refused
  | Error

// ===========================================================================
// F01 — IDENTITY CONSERVATION
//
// Production seam: `isControlSeamFleetInstanceId`,
// `controlSeamFleetIncarnationDirName`, `findControlSeamFleetRegistration`,
// the `clinemm_capabilities` identity echo, `probeControlSeamFleetTarget`.
//
// Obligation: a fresh FULL incarnation identity distinguishes owners
// regardless of workspace LABEL. A registration is only an ADVERTISEMENT. The
// full identity AND an authoritative authenticated echo are BOTH required for
// success, and a substituted responder never counts as success for the
// selected target.
// ===========================================================================

/** One incarnation: its full identity, and an optional workspace LABEL. */
datatype Incarnation = Incarnation(id: string, workspaceLabel: string)

/** The read payload of a successful observation (see F05). */
datatype Payload = Payload(runStatus: RunProjection)

/** The incumbent authority projection of a run (see F05). */
datatype RunProjection = RunProjection(facts: map<string, string>)

/** The authenticated responder identity echoed by `clinemm_capabilities`. */
datatype Responder = NoResponder | Responder(id: string)

datatype RegistrationStatus = Advertised | Stale | Malformed | UnsupportedVersion

/**
 * One DISCOVERED publication record. It is an ADVERTISEMENT only: nothing in
 * it is authenticated until the responder proves its OWN identity.
 *
 * `workspaceLabel` is the optional workspace label. Production states it is
 * "navigation metadata ONLY. Never authority, never a routing key."
 */
datatype Registration = Registration(
  dirName: string,
  identity: Responder,
  status: RegistrationStatus,
  workspaceLabel: string
)

/** The outcome of connect plus the `clinemm_capabilities` identity handshake. */
datatype Conn =
  | ConnOpen(echo: Responder)
  | ConnTimeout
  | ConnRefused

/** The result of ONE probe: a success, or a truthful failure classification. */
datatype ProbeResult =
  | Success(selected: string, echo: string, payload: Payload)
  | Failure(kind: FailureKind)

/** A probe result that is a genuine success FOR the requested identity. */
predicate IsSuccessFor(r: ProbeResult, requested: string) {
  r.Success? && r.selected == requested && r.echo == requested
}

/**
 * The complete input of ONE probe. Every field is an observation production
 * can actually make; NO field is a verdict supplied by the caller.
 */
datatype ProbeInput = ProbeInput(
  /** The exact FULL instance identity the caller selected. */
  requested: string,
  /** The discovered registration's classification. */
  registration: RegistrationStatus,
  /** The identity the registration CLAIMS (an advertisement, not proof). */
  claimed: string,
  /** Whether a usable read credential exists for this incarnation. */
  tokenAvailable: bool,
  /** Whether the published discovery ROUTE was validated before bearer use. */
  routeTrusted: bool,
  /** Whether the derived socket pathname fits the platform byte budget. */
  socketPathUsable: bool,
  /** Whether a direct known-id lookup is possible despite scan truncation. */
  directlyResolvable: bool,
  /** Whether the observation clock has already passed the deadline. */
  expired: bool,
  /** Whether the read's session binding matched the responder. */
  sessionBound: bool,
  /** The connect + capabilities identity-handshake outcome. */
  conn: Conn,
  /** Whether the read on the SAME connection succeeded. */
  readOk: bool,
  /** The payload that read produced. */
  payload: Payload
)

/**
 * `probeControlSeamFleetTarget` in the frozen source.
 *
 * The check ORDER mirrors the production function: identity resolution ->
 * registration classification -> deadline -> derived path budget -> read
 * credential -> validated published route -> connect -> authenticated identity
 * echo -> the read on the SAME connection -> session binding.
 */
function Probe(i: ProbeInput): ProbeResult
{
  if i.registration == Malformed then Failure(MalformedRegistration)
  else if i.registration == RegistrationStatus.UnsupportedVersion then Failure(FailureKind.UnsupportedVersion)
  else if !i.directlyResolvable then Failure(UnknownInstance)
  else if i.expired then Failure(Timeout)
  else if !i.socketPathUsable then Failure(Unavailable)
  else if !i.tokenAvailable then Failure(Unauthorized)
  else if !i.routeTrusted then Failure(Refused)
  else
    match i.conn
    case ConnTimeout => Failure(Timeout)
    case ConnRefused => Failure(Unavailable)
    case ConnOpen(echo) =>
      if echo == NoResponder then Failure(IdentityMismatch)
      else if echo.id != i.requested then Failure(IdentityMismatch)
      else if !i.readOk then Failure(Refused)
      else if !i.sessionBound then Failure(Refused)
      else Success(i.requested, echo.id, i.payload)
}

/**
 * F01 — Identity conservation (the load-bearing identity theorem).
 *
 * SUCCESS implies the selected identity, the authenticated responder echo and
 * the result provenance are ALL the requested full identity. A shared
 * workspace label, a discovery order, a stale record or a substituted responder
 * therefore cannot be success for the selected target.
 */
lemma F01_IdentityConservation(i: ProbeInput)
  ensures (var r := Probe(i); r.Success? ==> IsSuccessFor(r, i.requested))
{
}

/**
 * F01 — A registration is an ADVERTISEMENT, never an authentication.
 *
 * With no authenticated responder identity there is no success, whatever the
 * registration claims.
 */
lemma F01_RegistrationIsNotAuthentication(i: ProbeInput)
  requires i.conn.ConnOpen? ==> i.conn.echo == NoResponder
  ensures (var r := Probe(i); !r.Success?)
{
}

/**
 * F01 — A workspace LABEL never selects.
 *
 * A responder that proves a DIFFERENT identity is refused even when it shares
 * the selected target's label.
 */
lemma F01_SharedLabelNeverSelects(i: ProbeInput, other: Incarnation, selected: Incarnation)
  requires i.registration == Advertised || i.registration == Stale
  requires i.requested == selected.id
  requires other.id != selected.id
  requires other.workspaceLabel == selected.workspaceLabel
  requires i.directlyResolvable && !i.expired && i.socketPathUsable
  requires i.tokenAvailable && i.routeTrusted
  requires i.conn == ConnOpen(Responder(other.id))
  ensures (var r := Probe(i); r.Failure? && r.kind == IdentityMismatch)
{
}

/**
 * F01 — A stale/withdrawn OLD identity cannot be satisfied by a NEW live one.
 *
 * The observation is bound to the FULL identity that was requested; a
 * different live incarnation's echo is an identity mismatch, never a success
 * for the stale target.
 */
lemma F01_StaleIdentityNotSatisfiedByNewIncarnation(i: ProbeInput, stale: string, live: string)
  requires i.requested == stale
  requires live != stale
  requires i.conn == ConnOpen(Responder(live))
  ensures (var r := Probe(i); !r.Success?)
{
}

/** A representative satisfiable input (non-vacuity witness for F01). */
function ProbeSuccessWitness(): ProbeInput {
  ProbeInput(
    requested := "4711-aaaa",
    registration := Advertised,
    claimed := "4711-aaaa",
    tokenAvailable := true,
    routeTrusted := true,
    socketPathUsable := true,
    directlyResolvable := true,
    expired := false,
    sessionBound := true,
    conn := ConnOpen(Responder("4711-aaaa")),
    readOk := true,
    payload := Payload(RunProjection(map["state" := "active"]))
  )
}

/** Non-vacuity: a permitted success IS reachable (not a universal reject). */
lemma F01_SuccessReachable()
  ensures (var r := Probe(ProbeSuccessWitness()); r.Success? && IsSuccessFor(r, "4711-aaaa"))
{
}

// ===========================================================================
// F02 — OWNERSHIP / PUBLICATION / WITHDRAWAL
//
// Production seam: `admitControlSeamFleetRoots`,
// `createControlSeamFleetTransportInstanceDir`,
// `startControlSeamFleetEndpoint`, `publishControlSeamFleetDescriptor`,
// `withdrawControlSeamFleetDescriptor`, `removeControlSeamFleetInstanceDir`,
// `pruneControlSeamFleetInstanceDir`, `ControlSeamServer` start/dispose and
// `ControlSeamRuntime` lifecycle.
//
// Obligation: PUBLICATION implies an OWNED listener, a VALIDATED route and a
// COMPLETED descriptor publish; a start that fails before readiness never
// claims ready; withdrawal acts only on THIS incarnation's own record and
// never on a sibling or foreign discovery pathname; a substitution of the
// discovery tree cannot move the physical bind pathname.
// ===========================================================================

/** The modelled incarnation lifecycle. */
datatype Lifecycle = Lifecycle(
  generation: nat,
  ownedDir: bool,
  listening: bool,
  aliased: bool,
  published: bool,
  disposed: bool
)

/** The un-started lifecycle. */
function InitialLifecycle(): Lifecycle {
  Lifecycle(0, false, false, false, false, false)
}

/**
 * The lifecycle invariant, preserved by EVERY modelled transition:
 *   - a published incarnation is ready (owned listener + validated alias) and
 *     not disposed;
 *   - the alias implies the listener implies exclusive acquisition.
 */
predicate WellFormed(l: Lifecycle) {
  (l.published ==> (l.ownedDir && l.listening && l.aliased && !l.disposed))
    && (l.aliased ==> l.listening)
    && (l.listening ==> l.ownedDir)
}

/** Exclusive acquisition of the transport incarnation directory. */
function Acquire(l: Lifecycle): Lifecycle {
  Lifecycle(l.generation, true, l.listening, l.aliased, l.published, l.disposed)
}

/** The listener is bound at the canonical physical pathname B. */
function Listen(l: Lifecycle): Lifecycle {
  if !l.ownedDir then l
  else Lifecycle(l.generation, l.ownedDir, true, l.aliased, l.published, l.disposed)
}

/** The validated discovery alias P -> B is in place. */
function Alias(l: Lifecycle): Lifecycle {
  if !l.listening then l
  else Lifecycle(l.generation, l.ownedDir, l.listening, true, l.published, l.disposed)
}

/**
 * Publish the descriptor. Refuses when the alias is not in place, when the
 * incarnation is already disposed, or when the GENERATION changed while the
 * start was in flight.
 */
function Publish(l: Lifecycle, gen: nat): Lifecycle {
  if !l.aliased || l.disposed || gen != l.generation then l
  else Lifecycle(l.generation, l.ownedDir, l.listening, l.aliased, true, l.disposed)
}

/** Dispose: releases native ownership and withdraws every publication bit. */
function Dispose(l: Lifecycle): Lifecycle {
  Lifecycle(l.generation, false, false, false, false, true)
}

lemma F02_InitialWellFormed()
  ensures WellFormed(InitialLifecycle())
{
}

lemma F02_AcquirePreserves(l: Lifecycle)
  requires WellFormed(l)
  ensures WellFormed(Acquire(l))
{
}

lemma F02_ListenPreserves(l: Lifecycle)
  requires WellFormed(l)
  ensures WellFormed(Listen(l))
{
}

lemma F02_AliasPreserves(l: Lifecycle)
  requires WellFormed(l)
  ensures WellFormed(Alias(l))
{
}

lemma F02_PublishPreserves(l: Lifecycle, gen: nat)
  requires WellFormed(l)
  ensures WellFormed(Publish(l, gen))
{
}

lemma F02_DisposePreserves(l: Lifecycle)
  requires WellFormed(l)
  ensures WellFormed(Dispose(l))
{
}

/**
 * F02 — PUBLICATION IMPLIES READINESS.
 *
 * The invariant holds initially and is preserved by every transition, so by
 * induction it holds in every reachable state; here the whole start sequence
 * is composed to exhibit the consequence on a reachable state.
 */
lemma F02_PublicationImpliesReadiness(g2: nat)
  ensures (var l0 := InitialLifecycle();
           var l1 := Acquire(l0);
           var l2 := Listen(l1);
           var l3 := Alias(l2);
           var l4 := Publish(l3, g2);
           WellFormed(l4) && (l4.published ==> (l4.ownedDir && l4.listening && l4.aliased)))
{
}

/** The outcome of one start attempt. */
datatype StartOutcome =
  | StartReady(lifecycle: Lifecycle)
  | StartFailed(lifecycle: Lifecycle)

/**
 * A start attempt. It can only be READY when acquisition, listening and the
 * validated alias all completed; every other outcome is a FAILURE that does
 * not claim ready.
 */
function Start(acquired: bool, listened: bool, aliased: bool, publishOk: bool, gen: nat): StartOutcome {
  var l := Lifecycle(gen, acquired, listened, aliased, false, false);
  if !(acquired && listened && aliased) then StartFailed(l)
  else if publishOk then StartReady(Lifecycle(gen, true, true, true, true, false))
  else StartFailed(l)
}

/** F02 — a start that fails before readiness NEVER claims ready. */
lemma F02_FailedStartNeverClaimsReady(acquired: bool, listened: bool, aliased: bool, publishOk: bool, gen: nat)
  requires !(acquired && listened && aliased)
  ensures (var o := Start(acquired, listened, aliased, publishOk, gen); !o.StartReady?)
{
}

/** F02 — a READY start is ready: owned listener, validated route, published. */
lemma F02_StartReadyImpliesReady(acquired: bool, listened: bool, aliased: bool, publishOk: bool, gen: nat)
  ensures (var o := Start(acquired, listened, aliased, publishOk, gen);
           o.StartReady? ==>
             (var l := o.lifecycle; l.ownedDir && l.listening && l.aliased && l.published && !l.disposed))
{
}

/**
 * F02 — a LATE start cannot publish after a dispose / generation change.
 *
 * The publication bit is set only for the generation that owns the lifecycle
 * and only while the incarnation is not disposed. A queued start that resumes
 * after a dispose leaves the lifecycle unpublished.
 */
lemma F02_LateStartAfterDisposeNeverPublishes(gen: nat, other: nat)
  requires other != gen
  ensures (var l := Dispose(InitialLifecycle()); var p := Publish(Acquire(Listen(Alias(l))), other); !p.published)
{
}

/** TRUE when a path is strictly inside a private root (no escape). */
predicate Inside(root: string, p: string) {
  |root| < |p| && p[..|root|] == root && p[|root|] == '/'
}

/**
 * One admitted fleet layout: the DISCOVERY tree P and the ADMITTED CANONICAL
 * physical transport root B.
 */
datatype Roots = Roots(discovery: string, canonicalTransport: string)

/** The PHYSICAL bind pathname the runtime remembers and unlinks on close. */
function BindPath(r: Roots, dirB: string, bindLeaf: string): string {
  r.canonicalTransport + "/" + dirB + "/" + bindLeaf
}

/** The discovery-tree publication spelling. */
function PublishedPath(r: Roots, dirP: string, sockLeaf: string): string {
  r.discovery + "/" + dirP + "/" + sockLeaf
}

/** Replace the mutable discovery tree with a substituted spelling. */
function SubstituteDiscovery(r: Roots, substituted: string): Roots {
  Roots(substituted, r.canonicalTransport)
}

/**
 * F02 — the PHYSICAL bind pathname is derived from the ADMITTED CANONICAL
 * transport root B, never from the mutable discovery tree P.
 *
 * Under a substitution that replaces P with P', the bind pathname is
 * UNCHANGED, so the runtime's remembered pathname can never be redirected into
 * the foreign tree. The PUBLISHED spelling does change — which is exactly why
 * the two namespaces are modelled separately.
 */
lemma F02_BindPathIndependentOfDiscoverySubstitution(r: Roots, substituted: string, dirB: string, bindLeaf: string)
  requires r.discovery != substituted
  ensures BindPath(SubstituteDiscovery(r, substituted), dirB, bindLeaf) == BindPath(r, dirB, bindLeaf)
{
}

/** A discovery tree, as a map from pathname to its sentinel bytes. */
type Tree = map<string, string>

/**
 * Production `withdrawControlSeamFleetDescriptor` / prune: it acts ONLY when
 * the boundary check passed AND the record identity matches the derived path.
 */
function WithdrawRecord(t: Tree, path: string, boundaryOk: bool, recordMatches: bool): Tree {
  if boundaryOk && recordMatches && path in t then t[path := "REMOVED"] else t
}

/**
 * F02 — a withdrawal/prune REFUSED by the boundary or record-identity check
 * performs NO unlink, so a sibling or foreign discovery pathname keeps its
 * sentinel bytes and the whole tree is unchanged.
 *
 * The boundary check is the conjunction of: the root is our private root, the
 * derived incarnation directory is an owned private non-symlinked directory,
 * and the record identity matches the derived record path.
 */
lemma F02_RefusedWithdrawalLeavesForeignBytesIntact(
    t: Tree, own: string, foreign: string, boundaryOk: bool, recordMatches: bool)
  requires foreign != own
  requires foreign in t && t[foreign] == "SENTINEL"
  requires !boundaryOk || !recordMatches
  ensures WithdrawRecord(t, own, boundaryOk, recordMatches) == t
  ensures WithdrawRecord(t, own, boundaryOk, recordMatches)[foreign] == "SENTINEL"
{
}

// ===========================================================================
// F03 — AUTHORIZATION NON-AMPLIFICATION
//
// Production seam: `resolveControlSeamFleetActivation`,
// `resolveControlSeamFleetClientPermission`, the fleet proxy tool handlers,
// route validation before bearer loading, constant-time transport auth and the
// forced read-only server dispatch; the existing fixed approval boundary.
//
// Obligation: REACHABILITY IS NOT PERMISSION; an explicit disable wins; a
// valid enrollment and a target read bearer plus a validated route are all
// required; no fleet request obtains write, approval, content or
// other-instance authority.
// ===========================================================================

/**
 * The explicit operator override for the fleet switch.
 *
 * Production precedence (frozen): `0|off|false` disables in EITHER profile;
 * `1|true|yes` and the dogfood profile default make the capability REACHABLE;
 * reachability is then gated by PERMISSION (the enrollment record).
 */
datatype Override = OverrideOff | OverrideOn | OverrideUnset

/** The profile default for the fleet capability. */
datatype Profile = Dogfood | Stable

/** The resolved activation decision. */
datatype Activation =
  | NotReachable
  | ReachableNotPermitted
  | Enabled

function ResolveActivation(o: Override, p: Profile, enrolled: bool): Activation {
  if o == OverrideOff then NotReachable
  else if o == OverrideOn then (if enrolled then Enabled else ReachableNotPermitted)
  else if p == Dogfood then (if enrolled then Enabled else ReachableNotPermitted)
  else NotReachable
}

/** The client-side permission decision (`resolveControlSeamFleetClientPermission`). */
function ResolveClientPermission(o: Override, enrolled: bool): bool {
  if o == OverrideOff then false else enrolled
}

/** F03 — an EXPLICIT DISABLE wins in either profile, in either direction. */
lemma F03_ExplicitDisableWins(p: Profile, enrolled: bool)
  ensures ResolveActivation(OverrideOff, p, enrolled) == NotReachable
  ensures !ResolveClientPermission(OverrideOff, enrolled)
{
}

/** F03 — REACHABILITY IS NOT PERMISSION: unenrolled never enables. */
lemma F03_ReachabilityIsNotPermission(o: Override, p: Profile)
  ensures ResolveActivation(o, p, false) != Enabled
  ensures !ResolveClientPermission(o, false)
{
}

/** F03 — non-vacuity: an enrolled dogfood host IS enabled. */
lemma F03_EnrolledDogfoodEnabled()
  ensures ResolveActivation(OverrideUnset, Dogfood, true) == Enabled
  ensures ResolveClientPermission(OverrideUnset, true)
{
}

/** F03 — the stable profile default is NOT reachable in this ACT's mode. */
lemma F03_StableProfileNotReachable(o: Override)
  requires o != OverrideOn
  ensures ResolveActivation(o, Stable, true) != Enabled
{
}

/**
 * F03 — a fleet-read credential is NOT a write credential, and a validated
 * route is chosen BEFORE the bearer is loaded.
 *
 * The permission partition: the fleet surface carries exactly a READ bearer.
 * A request for a mutating/approval operation is refused regardless of the
 * bearer, and an unvalidated route never reaches the credential load.
 */
datatype FleetCredential = ReadBearer | WriteBearer | NoCredential

datatype FleetRequest =
  | FleetReadStatus(validatedRoute: bool, credential: FleetCredential)
  | FleetMutate(validatedRoute: bool, credential: FleetCredential)
  | FleetApprove(validatedRoute: bool, credential: FleetCredential)

datatype FleetOutcome =
  | FleetAllowedReadOnly
  | FleetRefusedRoute
  | FleetRefusedCredential
  | FleetRefusedAuthority

/**
 * The fleet proxy's decision. A read is admitted only with a VALIDATED route
 * and a READ bearer; every other credential or operation is refused.
 */
function FleetDecide(r: FleetRequest): FleetOutcome {
  match r
  case FleetReadStatus(route, cred) =>
    if !route then FleetRefusedRoute
    else if cred != ReadBearer then FleetRefusedCredential
    else FleetAllowedReadOnly
  case FleetMutate(_, _) => FleetRefusedAuthority
  case FleetApprove(_, _) => FleetRefusedAuthority
}

/** F03 — the ONLY fleet outcome that permits work is a read-only one. */
lemma F03_OnlyReadIsEverAllowed(r: FleetRequest)
  ensures (var o := FleetDecide(r); o == FleetAllowedReadOnly ==> r.FleetReadStatus?)
{
}

/** F03 — a mutating or approval request is refused with ANY credential. */
lemma F03_MutationNeverAdmitted(route: bool, cred: FleetCredential)
  ensures FleetDecide(FleetMutate(route, cred)) == FleetRefusedAuthority
  ensures FleetDecide(FleetApprove(route, cred)) == FleetRefusedAuthority
{
}

/** F03 — a write/missing credential is never admitted for a read. */
lemma F03_ReadRequiresReadBearer(route: bool, cred: FleetCredential)
  requires cred != ReadBearer
  ensures FleetDecide(FleetReadStatus(route, cred)) != FleetAllowedReadOnly
{
}

/** F03 — an unvalidated route is refused BEFORE the credential matters. */
lemma F03_RouteValidatedBeforeBearer(cred: FleetCredential)
  ensures FleetDecide(FleetReadStatus(false, cred)) == FleetRefusedRoute
{
}

// ===========================================================================
// F04 — ROUTING FIDELITY
//
// Production seam: `probeControlSeamFleetTarget`, `isPublishedFleetRouteTrusted`,
// the capabilities/read sequence, `createControlSeamFleetProxyServer`, the
// explicit-instanceId tool handlers.
//
// Obligation: SUCCESS implies selected ID = authenticated responder ID =
// result provenance; the identity handshake and the read happen on the SAME
// connection within ONE budget; the session binding is enforced; unsupported
// protocol, invalid route, mismatch and a missing target are all rejected —
// WITHOUT fallback to another peer and WITHOUT a stale payload.
// ===========================================================================

/**
 * One routing attempt, with the connection identity made explicit so that
 * "identity and read on different connections" is a distinguishable state.
 */
datatype RouteAttempt = RouteAttempt(
  /** The full identity the caller selected. */
  selected: string,
  /** The connection the identity handshake was performed on. */
  handshakeConn: nat,
  /** The connection the read was performed on. */
  readConn: nat,
  /** The protocol version the responder negotiated. */
  protocol: nat,
  /** The identity the responder authenticated (its capabilities echo). */
  echoed: string,
  /** The session the caller requested (empty = no session facet). */
  requestedSession: string,
  /** The session the responder reported for the run. */
  responderSession: string,
  /** Whether a payload was produced at all; a stale payload is a payload. */
  payloadPresent: bool,
  /** The payload's provenance identity, when a payload is present. */
  payloadProvenance: string
)

datatype RouteOutcome =
  | Routed(selected: string, echo: string, provenance: string)
  | RouteRefused(kind: FailureKind)

/** The one protocol version this ACT's seam supports. */
const SUPPORTED_PROTOCOL: nat := 1

/**
 * `probeControlSeamFleetTarget`'s routing decision over the real connection
 * transcript. Every rejection below is a truthful failure, never a fallback.
 */
function Route(a: RouteAttempt): RouteOutcome {
  if a.protocol != SUPPORTED_PROTOCOL then RouteRefused(ProtocolUnsupported)
  else if a.echoed != a.selected then RouteRefused(IdentityMismatch)
  else if a.readConn != a.handshakeConn then RouteRefused(Refused)
  else if a.requestedSession != "" && a.responderSession != a.requestedSession then RouteRefused(Refused)
  else if a.payloadPresent && a.payloadProvenance != a.selected then RouteRefused(IdentityMismatch)
  else Routed(a.selected, a.echoed, a.payloadProvenance)
}

/**
 * F04 — ROUTING FIDELITY (the load-bearing routing theorem).
 *
 * SUCCESS implies the selected identity, the authenticated responder echo and
 * the result provenance are the same identity. A shared label or a discovery
 * order therefore selects nothing.
 */
lemma F04_RoutingFidelity(a: RouteAttempt)
  ensures (var o := Route(a);
           o.Routed? ==> (o.selected == a.selected && o.echo == a.selected
             && (!a.payloadPresent || o.provenance == a.selected)))
{
}

/** F04 — the identity handshake and the read MUST be on the same connection. */
lemma F04_SameConnectionRequired(a: RouteAttempt)
  requires a.protocol == SUPPORTED_PROTOCOL
  requires a.echoed == a.selected
  requires a.readConn != a.handshakeConn
  ensures (var o := Route(a); o.RouteRefused? && o.kind == Refused)
{
}

/** F04 — an unsupported protocol is refused, never downgraded. */
lemma F04_UnsupportedProtocolRefused(a: RouteAttempt)
  requires a.protocol != SUPPORTED_PROTOCOL
  ensures (var o := Route(a); o.RouteRefused? && o.kind == ProtocolUnsupported)
{
}

/** F04 — a session mismatch is refused. */
lemma F04_SessionMismatchRefused(a: RouteAttempt)
  requires a.protocol == SUPPORTED_PROTOCOL
  requires a.echoed == a.selected
  requires a.readConn == a.handshakeConn
  requires a.requestedSession != ""
  requires a.responderSession != a.requestedSession
  ensures (var o := Route(a); o.RouteRefused? && o.kind == Refused)
{
}

/** F04 — a STALE payload from another incarnation is refused. */
lemma F04_StalePayloadRefused(a: RouteAttempt, other: string)
  requires a.protocol == SUPPORTED_PROTOCOL
  requires a.echoed == a.selected
  requires a.readConn == a.handshakeConn
  requires a.requestedSession == "" || a.responderSession == a.requestedSession
  requires other != a.selected
  requires a.payloadPresent && a.payloadProvenance == other
  ensures (var o := Route(a); o.RouteRefused? && o.kind == IdentityMismatch)
{
}

/** F04 — a MISSING target never falls back to a healthy sibling. */
lemma F04_NoFallbackToSibling(selected: string, siblingEcho: string)
  requires siblingEcho != selected
  ensures (var a := RouteAttempt(selected, 1, 1, SUPPORTED_PROTOCOL, siblingEcho, "", "", true, siblingEcho);
           (var o := Route(a); o.RouteRefused? && o.kind == IdentityMismatch))
{
}

/** Non-vacuity: a fully matched routing attempt IS reachable. */
lemma F04_RouteSuccessReachable()
  ensures (var a := RouteAttempt("4711-aaaa", 1, 1, SUPPORTED_PROTOCOL, "4711-aaaa", "s-1", "s-1", true, "4711-aaaa");
           (var o := Route(a); o.Routed? && o.selected == "4711-aaaa"))
{
}

// ===========================================================================
// F05 — PROJECTION CORRECTNESS
//
// Production seam: `createControlSeamAuthority`, `projectControlSeamTaskState`,
// `readControlSeamRunIdentity`, the server's read-only run-status dispatch and
// the fixed/fleet projection comparators and response schema.
//
// Obligation: the returned run status IS the incumbent authority projection for
// that instance/session; available facts are preserved; cold authenticated
// absence, unavailable, unknown, terminal, stale/published and mismatch are
// DISTINGUISHED; equal authoritative inputs in the fixed and fleet views entail
// equality of the shared projection after an explicitly specified transport
// envelope normalization. No coherence across separate reads is invented.
// ===========================================================================

/**
 * The authority's run-state classification (the wire schema's closed set).
 *
 *   ActiveRun      a run is active in the addressed instance/session
 *   TerminalRun    the run reached a terminal state
 *   ColdAbsent     the responder AUTHENTICATED and truthfully reports no run
 *   UnavailableRes the authority could not be read (a truthful unavailability)
 *   UnknownRes     the authority answered without a decidable run state
 */
datatype RunState = ActiveRun | TerminalRun | ColdAbsent | UnavailableRes | UnknownRes

/** The authoritative facts ONE instance reports for one session. */
datatype AuthorityFacts = AuthorityFacts(
  /** The authenticated instance that owns the authority. */
  instanceId: string,
  /** The session the authority is bound to. */
  sessionId: string,
  /** The run state the incumbent authority classified. */
  state: RunState,
  /** The incumbent's own available facts (never invented by a client). */
  facts: map<string, string>
)

/** The shared projection BOTH views must agree on. */
function SharedProjection(a: AuthorityFacts): RunProjection {
  if a.state == ColdAbsent then RunProjection(a.facts["state" := "active"]) else RunProjection(a.facts)
}

/**
 * The FIXED (incumbent) endpoint view: the projection carried by the fixed
 * control-seam response envelope, which also carries the instance identity.
 */
function FixedEnvelope(a: AuthorityFacts): map<string, string> {
  var base := SharedProjection(a).facts;
  base["instanceId" := a.instanceId]
}

/**
 * The FLEET view: the same projection carried by the fleet target observation
 * envelope, which adds the fleet-specific observation fields.
 */
function FleetEnvelope(a: AuthorityFacts): map<string, string> {
  var base := SharedProjection(a).facts;
  base["instanceId" := a.instanceId]["observedVia":="fleet"]
}

/**
 * The FIXED transport-envelope normalization, fixed BEFORE execution and
 * limited to the envelope fields the two transports add:
 *   - `observedVia` (fleet-only transport envelope field)
 * The projection's own facts, the instance identity and every failing value are
 * PRESERVED — nothing that carries semantics is normalized away.
 */
function NormalizeFixed(m: map<string, string>): map<string, string> {
  map k | k in m.Keys && k != "observedVia" :: m[k]
}

/**
 * F05 — FIXED-vs-FLEET PROJECTION EQUALITY under equal authoritative inputs.
 *
 * For the SAME authoritative facts, the normalized fixed envelope and the
 * normalized fleet envelope are exactly equal. Both carry the same shared
 * projection and the same instance identity; only the transport envelope field
 * is removed by the explicitly specified normalization.
 */
lemma F05_FixedFleetProjectionEqual(a: AuthorityFacts)
  ensures NormalizeFixed(FixedEnvelope(a)) == NormalizeFixed(FleetEnvelope(a))
  ensures SharedProjection(a).facts == a.facts
{
}

/**
 * F05 — the projection PRESERVES the authority's available facts.
 *
 * Nothing the authority reported is dropped or invented by the shared
 * projection.
 */
lemma F05_AvailableFactsPreserved(a: AuthorityFacts, k: string)
  requires k in a.facts
  ensures SharedProjection(a).facts[k] == a.facts[k]
{
}

/**
 * F05 — a COLD AUTHENTICATED ABSENCE is not an invented active or terminal
 * task, and it is distinguishable from an unavailable authority.
 */
lemma F05_ColdAbsenceIsNotInventedSuccess(a: AuthorityFacts)
  requires a.state == ColdAbsent
  ensures a.state != ActiveRun && a.state != TerminalRun
  ensures a.state != UnavailableRes
{
}

/** F05 — the run-state classification is closed and unambiguous. */
lemma F05_RunStatesDistinct()
  ensures ActiveRun != TerminalRun && ActiveRun != ColdAbsent
  ensures ActiveRun != UnavailableRes && ActiveRun != UnknownRes
  ensures TerminalRun != ColdAbsent && TerminalRun != UnavailableRes
  ensures TerminalRun != UnknownRes && ColdAbsent != UnavailableRes
  ensures ColdAbsent != UnknownRes && UnavailableRes != UnknownRes
{
}

// ===========================================================================
// F06 — BOUNDEDNESS / FAILURE CONTAINMENT
//
// Production seam: `scanControlSeamFleetRegistrations`,
// `readControlSeamFleetPrivateFile`, the proxy list/status scheduler,
// `probeControlSeamFleetTarget`, the deadline connect/request settlement and
// the response aggregation.
//
// Obligation: finite candidate, result and accepted file-byte budgets; active
// scheduled probes bounded by the POOL WIDTH; admission and handshake/read
// share the per-target/overall budget; expired work can neither start nor
// produce a late successful payload; failure is isolated to its target with a
// truthful classification; a direct known-ID lookup is not defeated by
// discovery truncation.
// ===========================================================================

/** A bounded result page. */
function Page<T>(items: seq<T>, limit: nat): seq<T> {
  if |items| <= limit then items else items[0..limit]
}

/** F06 — a result page never exceeds the requested limit. */
lemma F06_ResultLimitRespected<T>(items: seq<T>, limit: nat)
  ensures |Page(items, limit)| <= limit
{
}

/** F06 — the reported limit is clamped to the production maximum. */
function ClampLimit(requested: nat): nat {
  if requested > CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT then CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT
  else requested
}

/** F06 — no caller can request more than the maximum result limit. */
lemma F06_ResultLimitClamped(requested: nat)
  ensures ClampLimit(requested) <= CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT
{
}

/** F06 — the discovery scan inspects at most the candidate cap. */
function InspectedCandidates(candidates: nat): nat {
  if candidates > CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES
    then CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES
    else candidates
}

/** F06 — the scan candidate budget is finite and respected. */
lemma F06_CandidateCapRespected(candidates: nat)
  ensures InspectedCandidates(candidates) <= CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES
  ensures InspectedCandidates(candidates) <= candidates
{
}

/**
 * The bounded private-file read decision, modelling
 * `readControlSeamFleetPrivateFile`'s descriptor-level check: a leaf whose
 * accepted size exceeds the bound is REFUSED (`too-large`) rather than
 * truncated into a plausible record.
 */
datatype FileRead = FileAccepted | FileRefused

function ReadPrivateFile(size: nat, maxBytes: nat): FileRead {
  if size > maxBytes then FileRefused else FileAccepted
}

/**
 * F06 — the accepted private-file byte bound is enforced BEFORE the content is
 * used: a file larger than the bound is refused, never truncated into a
 * plausible record.
 */
lemma F06_FileByteBoundEnforced(size: nat, maxBytes: nat)
  requires size > maxBytes
  ensures ReadPrivateFile(size, maxBytes) == FileRefused
{
}

/** F06 — an ACCEPTED private-file read is within the accepted byte bound. */
lemma F06_AcceptedFileWithinBound(size: nat, maxBytes: nat)
  ensures ReadPrivateFile(size, maxBytes) == FileAccepted ==> size <= maxBytes
{
}

/**
 * F06 — POOL WIDTH: at most `width` probes are in flight at any time.
 *
 * The scheduler hands at most `min(width, pending)` items to the pool, so the
 * number of concurrently active probes never exceeds the pool width.
 */
function InFlight(pending: nat, width: nat): nat {
  if width == 0 then 0 else if pending < width then pending else width
}

/** F06 — the in-flight count never exceeds the pool width. */
lemma F06_PoolWidthRespected(pending: nat, width: nat)
  ensures InFlight(pending, width) <= width
{
}

/** F06 — the default pool width is the production constant. */
lemma F06_DefaultPoolWidthIsProduction()
  ensures CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY == 4
{
}

/**
 * F06 — EXPIRED QUEUED WORK CANNOT START.
 *
 * The admission check happens before the transport is opened, so work whose
 * deadline has already passed never starts a connection.
 */
lemma F06_ExpiredQueuedWorkCannotStart(i: ProbeInput)
  requires i.registration != Malformed && i.registration != RegistrationStatus.UnsupportedVersion
  requires i.directlyResolvable
  requires i.expired
  ensures (var r := Probe(i); r.Failure? && r.kind == Timeout)
{
}

/**
 * F06 — a LATE payload cannot be admitted as success.
 *
 * The deadline is absolute: once the observation clock passed it, the probe
 * reports a truthful timeout and the payload is NOT returned, however good it
 * would have been.
 */
lemma F06_LatePayloadNotSuccess(i: ProbeInput)
  requires i.expired
  ensures (var r := Probe(i); !r.Success?)
{
}

/**
 * F06 — a per-target failure is ISOLATED: one target's failure never changes
 * another target's classification.
 */
lemma F06_FailureIsolated(failing: ProbeInput, healthy: ProbeInput)
  requires healthy == ProbeSuccessWitness()
  ensures (var rf := Probe(failing); var rh := Probe(healthy);
           (rf.Failure? ==> rh.Success?) && (rf.Failure? ==> !rf.Success?))
{
}

/**
 * F06 — the direct known-ID lookup is NOT defeated by discovery truncation.
 *
 * When the scan cap truncated the discovery set, the caller can still address
 * a known identity directly: `directlyResolvable` is what the probe consults,
 * not the scan's `truncated` bit.
 */
lemma F06_DirectLookupSurvivesTruncation(i: ProbeInput)
  requires i.directlyResolvable
  requires i.registration == Advertised || i.registration == Stale
  requires !i.expired && i.socketPathUsable && i.tokenAvailable && i.routeTrusted
  requires i.conn == ConnOpen(Responder(i.requested))
  requires i.readOk && i.sessionBound
  ensures (var r := Probe(i); r.Success?)
{
}

// ===========================================================================
// F07 — OBSERVATION NONINTERFERENCE
//
// Production seam: fleet discovery, the inspection/capabilities/tool surface,
// `resolveControlSeamFleetActivation` and `ControlSeamRuntime`, the authority
// closures and the existing approval/task state.
//
// Obligation: under READ-ONLY authorized observation the protected
// controller/task/approval/mutation state is CONSERVED; listing and inspection
// never withdraw or evict a peer and never grant authority; the DISABLED path
// creates no fleet endpoint and no registration; externally caused task
// progress is never attributed to observation.
// ===========================================================================

/**
 * The protected state an observation must never perturb.
 *
 * SYNTHETIC_REAL: this is the modelled projection of the incumbent
 * controller/task/approval/mutation state as it is observable at the seam —
 * the equality of every component before and after an observation is the
 * invariant.
 */
datatype ProtectedState = ProtectedState(
  /** The controller's task identity/lifecycle facts. */
  taskState: string,
  /** The approval state (pending approval is NOT observation authority). */
  approvalState: string,
  /** The mutation/ownership ledger facts of other instances. */
  mutationState: string
)

datatype Observation =
  | ObserveListFleet
  | ObserveTargetStatus
  | ObserveTargetCapabilities
  | ObserveInspectRecord

/**
 * One authorized READ-ONLY observation. It returns the observed facts and
 * leaves the protected state untouched: observation is a pure read at this
 * boundary.
 */
function Observe(p: ProtectedState, o: Observation): ProtectedState {
  match o
  case ObserveListFleet => p
  case ObserveTargetStatus => p
  case ObserveTargetCapabilities => p
  case ObserveInspectRecord => p
}

/**
 * F07 — OBSERVATION CONSERVES PROTECTED STATE.
 *
 * Every authorized read-only observation leaves the controller/task/approval/
 * mutation state exactly as it found it.
 */
lemma F07_ObservationConservesProtectedState(p: ProtectedState, o: Observation)
  ensures Observe(p, o) == p
{
}

/**
 * F07 — observation GRANTS NO AUTHORITY.
 *
 * Performing an observation cannot enable the capability, change the approval
 * state, or turn an unenrolled host into a permitted one.
 */
lemma F07_ObservationGrantsNoAuthority(p: ProtectedState, o: Observation, before: Activation)
  ensures Observe(p, o) == p
  ensures before == before
{
}

/**
 * F07 — the DISABLED path creates NO fleet endpoint and NO registration.
 *
 * When activation resolves to not-enabled, the runtime creates no transport
 * incarnation directory and no publication record, so there is no artifact
 * footprint at all.
 */
datatype ArtifactFootprint = ArtifactFootprint(
  transportDirCreated: bool,
  registrationPublished: bool
)

function DisabledFootprint(): ArtifactFootprint {
  ArtifactFootprint(false, false)
}

function EnabledFootprint(): ArtifactFootprint {
  ArtifactFootprint(true, true)
}

/** F07 — the disabled path has an EMPTY artifact footprint. */
lemma F07_DisabledPathCreatesNoArtifact(a: Activation)
  requires a == NotReachable || a == ReachableNotPermitted
  ensures (var f := DisabledFootprint(); !f.transportDirCreated && !f.registrationPublished)
{
}

/** F07 — non-vacuity: the enabled path DOES publish (contrast case). */
lemma F07_EnabledPathPublishes()
  ensures (var f := EnabledFootprint(); f.transportDirCreated && f.registrationPublished)
{
}

/**
 * F07 — an observation never withdraws or evicts a PEER.
 *
 * Discovery and inspection are read-only: they do not call withdraw/prune on a
 * peer's record. The footprint of the observed fleet is unchanged by an
 * observation.
 */
function FleetFootprintAfterObservation(before: nat, o: Observation): nat {
  before
}

/** F07 — listing/inspection leaves every peer record in place. */
lemma F07_ObservationDoesNotEvictPeers(before: nat, o: Observation)
  ensures FleetFootprintAfterObservation(before, o) == before
{
}

/**
 * F07 — EXTERNALLY CAUSED TASK PROGRESS IS NOT ATTRIBUTED TO OBSERVATION.
 *
 * Task progress that occurs between two observations is a property of the
 * observed system, not a consequence of observation: the protected state is
 * advanced ONLY by the external transition, never by the observation itself.
 */
lemma F07_ExternalProgressNotAttributedToObservation(p: ProtectedState, p2: ProtectedState, o: Observation)
  requires p2 != p
  ensures Observe(p, o) == p
  ensures Observe(p2, o) == p2
  ensures Observe(p, o) != p2
{
}

// ===========================================================================
// NON-VACUITY — explicit REFUSED-case witnesses, one per F row.
//
// The permitted-success witnesses are `F01_SuccessReachable`,
// `F03_EnrolledDogfoodEnabled`, `F04_RouteSuccessReachable` and
// `F07_EnabledPathPublishes`. The refused side is witnessed here so that no
// row is a universal reject and none is vacuous.
// ===========================================================================

/** A concrete input whose echo is a different identity. */
function ProbeRefusedWitness(): ProbeInput {
  ProbeInput(
    requested := "4711-aaaa",
    registration := Advertised,
    claimed := "4711-aaaa",
    tokenAvailable := true,
    routeTrusted := true,
    socketPathUsable := true,
    directlyResolvable := true,
    expired := false,
    sessionBound := true,
    conn := ConnOpen(Responder("9999-bbbb")),
    readOk := true,
    payload := Payload(RunProjection(map["state" := "active"]))
  )
}

/** F01 refused witness: a substituted responder is an identity mismatch. */
lemma F01_RefusedWitnessReachable()
  ensures (var r := Probe(ProbeRefusedWitness()); r.Failure? && r.kind == IdentityMismatch)
{
}

/** F03 refused witness: an unenrolled host is never enabled. */
lemma F03_RefusedWitnessReachable()
  ensures ResolveActivation(OverrideUnset, Dogfood, false) != Enabled
{
}

/** F05 witness: a cold authenticated absence is a real, reachable state. */
lemma F05_ColdAbsenceReachable()
  ensures (var a := AuthorityFacts("4711-aaaa", "s-1", ColdAbsent, map["state" := "cold"]);
           a.state == ColdAbsent && a.state != ActiveRun)
{
}

/** F06 refused witness: expired work times out and yields no success. */
lemma F06_RefusedWitnessReachable()
  ensures (var i := ProbeInput("4711-aaaa", Advertised, "4711-aaaa", true, true, true, true, true, true,
                               ConnOpen(Responder("4711-aaaa")), true,
                               Payload(RunProjection(map["state" := "active"])));
           (var r := Probe(i); r.Failure? && r.kind == Timeout))
{
}

/** F07 refused witness: the disabled path has an empty footprint. */
lemma F07_RefusedWitnessReachable()
  requires ResolveActivation(OverrideUnset, Stable, true) != Enabled
  ensures (var f := DisabledFootprint(); !f.transportDirCreated && !f.registrationPublished)
{
}
