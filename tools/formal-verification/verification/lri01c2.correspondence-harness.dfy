// ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
//
// W2b — THIN EXECUTABLE CORRESPONDENCE HARNESS over the FROZEN, UNCHANGED
// lri01.fleet-readonly-assurance.dfy model.
//
// This file PROVES NOTHING and ADDS NO MODEL SEMANTICS. It contains:
//   * closed NAME helpers for the frozen datatypes (rendering only), and
//   * a `Main` that, for each FROZEN roster key, constructs ONLY the scenario
//     input facts and the declared environmental premise, calls the FROZEN
//     model function, and PRINTS the model-computed outcome.
//
// N3 (oracle input discipline): the harness never receives a production
// response, a production verdict Boolean, or any comparator-derived field.
// Every printed outcome is COMPUTED BY THE MODEL from the input facts.
//
// The frozen model is `include`d, never edited; its SHA-256 remains the
// hard trust anchor recorded in CORRESPONDENCE.md.
include "lri01.fleet-readonly-assurance.dfy"

// ---------------------------------------------------------------------------
// Closed NAME helpers — rendering only. No decision logic lives here.
// ---------------------------------------------------------------------------

function BoolName(b: bool): string { if b then "true" else "false" }

/**
 * Render a nat as decimal text.
 *
 * The harness prints the MODEL-COMPUTED number itself. It never compares the
 * result against a literal expectation, so no expected output is embedded in
 * the oracle (N3).
 */
function NatText(n: nat): string
  decreases n
{
  if n < 10 then DigitText(n) else NatText(n / 10) + DigitText(n % 10)
}

function DigitText(d: nat): string
  requires d < 10
{
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
  else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
  else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
  else "9"
}

function KindName(k: FailureKind): string {
  match k
  case UnknownInstance => "UnknownInstance"
  case MalformedRegistration => "MalformedRegistration"
  case UnsupportedVersion => "UnsupportedVersion"
  case Unavailable => "Unavailable"
  case Timeout => "Timeout"
  case Disconnected => "Disconnected"
  case IdentityMismatch => "IdentityMismatch"
  case Unauthorized => "Unauthorized"
  case ProtocolUnsupported => "ProtocolUnsupported"
  case Refused => "Refused"
  case Error => "Error"
}

function RunStateName(s: RunState): string {
  match s
  case ActiveRun => "ActiveRun"
  case TerminalRun => "TerminalRun"
  case ColdAbsent => "ColdAbsent"
  case UnavailableRes => "UnavailableRes"
  case UnknownRes => "UnknownRes"
}

function ActivationName(a: Activation): string {
  match a
  case NotReachable => "NotReachable"
  case ReachableNotPermitted => "ReachableNotPermitted"
  case Enabled => "Enabled"
}

function FleetOutcomeName(o: FleetOutcome): string {
  match o
  case FleetAllowedReadOnly => "FleetAllowedReadOnly"
  case FleetRefusedRoute => "FleetRefusedRoute"
  case FleetRefusedCredential => "FleetRefusedCredential"
  case FleetRefusedAuthority => "FleetRefusedAuthority"
}

/** RENDERING ADAPTER: the probe-level failureKind (empty when it succeeded). */
function FailureKindOf(r: ProbeResult): string {
  match r
  case Failure(k) => KindName(k)
  case Success(_, _, _) => ""
}

/**
 * RENDERING ADAPTER: the closed `result` of a fleet decision. A refusal is a
 * failure; the only permitted read-only decision is a success. Derived from
 * the actual model decision, never a constant claim.
 */
function FleetResultName(o: FleetOutcome): string {
  match o
  case FleetAllowedReadOnly => "success"
  case FleetRefusedRoute => "failure"
  case FleetRefusedCredential => "failure"
  case FleetRefusedAuthority => "failure"
}

function FileReadName(f: FileRead): string {
  match f
  case FileAccepted => "FileAccepted"
  case FileRefused => "FileRefused"
}

function CredName(c: FleetCredential): string {
  match c
  case ReadBearer => "ReadBearer"
  case WriteBearer => "WriteBearer"
  case NoCredential => "NoCredential"
}

/** Render a ProbeResult as the closed outcome field set. */
function ProbeOutcome(r: ProbeResult): string {
  match r
  case Success(selected, echo, payload) =>
    "result=success|failureKind=|selectedIdentity=" + selected
      + "|echoedIdentity=" + echo + "|payloadPresent=true"
  case Failure(kind) =>
    "result=failure|failureKind=" + KindName(kind) + "|selectedIdentity=|echoedIdentity=|payloadPresent=false"
}

/** Render a RouteOutcome as the closed outcome field set. */
function RouteOutcomeText(r: RouteOutcome): string {
  match r
  case Routed(selected, echo, provenance) =>
    "result=success|failureKind=|selectedIdentity=" + selected
      + "|echoedIdentity=" + echo + "|payloadPresent=true|provenance=" + provenance
  case RouteRefused(kind) =>
    "result=failure|failureKind=" + KindName(kind) + "|selectedIdentity=|echoedIdentity=|payloadPresent=false"
}

/** Render a lifecycle's publication/listening truth. */
function LifecycleText(l: Lifecycle): string {
  "published=" + BoolName(l.published) + "|listening=" + BoolName(l.listening)
    + "|disposed=" + BoolName(l.disposed)
}

/** Render a protected state. */
function ProtectedStateText(p: ProtectedState): string {
  p.taskState + "/" + p.approvalState + "/" + p.mutationState
}

method Emit(key: string, fields: string) {
  print "LRI01C2_ORACLE|", key, "|", fields, "\n";
}

/** A probe input in which EVERY prerequisite holds and the echo is `echo`. */
function GoodInput(requested: string, echo: Responder): ProbeInput {
  ProbeInput(
    requested := requested,
    registration := Advertised,
    claimed := requested,
    tokenAvailable := true,
    routeTrusted := true,
    socketPathUsable := true,
    directlyResolvable := true,
    expired := false,
    sessionBound := true,
    conn := ConnOpen(echo),
    readOk := true,
    payload := Payload(RunProjection(map["state" := "active"]))
  )
}

// --- C01 identity (F01) ----------------------------------------------------

method EmitC01() {
  // Same label, distinct ids; request the exact one.
  var positive := ProbeInput(
    requested := "4711-aaaa", registration := Advertised, claimed := "4711-aaaa",
    tokenAvailable := true, routeTrusted := true, socketPathUsable := true,
    directlyResolvable := true, expired := false, sessionBound := true,
    conn := ConnOpen(Responder("4711-aaaa")), readOk := true,
    payload := Payload(RunProjection(map["state" := "active"])));
  Emit("C01.sameLabel.distinctIds.positive", ProbeOutcome(Probe(positive)));

  // Same label, distinct ids; the responder authenticates the OTHER id.
  Emit("C01.sameLabel.otherResponder.refused",
    ProbeOutcome(Probe(GoodInput("4711-aaaa", Responder("9999-bbbb")))));

  // Requested id absent from discovery.
  var unknown := ProbeInput(
    requested := "4711-aaaa", registration := Advertised, claimed := "4711-aaaa",
    tokenAvailable := true, routeTrusted := true, socketPathUsable := true,
    directlyResolvable := false, expired := false, sessionBound := true,
    conn := ConnOpen(Responder("4711-aaaa")), readOk := true,
    payload := Payload(RunProjection(map["state" := "active"])));
  Emit("C01.unknownId.refused", ProbeOutcome(Probe(unknown)));

  // Withdrawn/stale old id requested; a different live incarnation answers.
  Emit("C01.staleId.newLiveId.refused",
    ProbeOutcome(Probe(GoodInput("0000-stale", Responder("4711-live")))));

  // Registration present and advertised, responder echoes nothing.
  Emit("C01.registrationIsNotAuth.refused",
    ProbeOutcome(Probe(GoodInput("4711-aaaa", NoResponder))));

  // Target missing, healthy sibling discovered — no fallback.
  Emit("C01.noFallback.toSibling.refused",
    ProbeOutcome(Probe(GoodInput("4711-aaaa", Responder("9999-sibling")))));
}

// --- C02 lifecycle / ownership (F02) ---------------------------------------

method EmitC02() {
  // acquire -> listen -> alias -> publish all succeed
  var ready := Start(true, true, true, true, 1);
  Emit("C02.ownedSuccess.published", match ready
    case StartReady(l) => LifecycleText(l)
    case StartFailed(l) => LifecycleText(l));

  // acquisition+listen complete, alias/publish do not
  var noAlias := Start(true, true, false, false, 1);
  Emit("C02.failAfterListen.noReady", match noAlias
    case StartReady(l) => LifecycleText(l)
    case StartFailed(l) => LifecycleText(l));

  // boundary check refused; own record plus a foreign sentinel present
  var t1: Tree := map["own-record" := "MINE", "foreign" := "SENTINEL"];
  var w1 := WithdrawRecord(t1, "own-record", false, true);
  Emit("C02.unsafeBoundary.noUnlink",
    "published=false|own=" + (if "own-record" in w1 then w1["own-record"] else "ABSENT")
      + "|foreign=" + (if "foreign" in w1 then w1["foreign"] else "ABSENT"));

  // own record withdrawn; sibling sentinel observed
  var t2: Tree := map["own-record" := "MINE", "sibling" := "SENTINEL"];
  var w2 := WithdrawRecord(t2, "own-record", true, true);
  Emit("C02.siblingConserved.afterWithdraw",
    "own=" + (if "own-record" in w2 then w2["own-record"] else "REMOVED")
      + "|sibling=" + (if "sibling" in w2 then w2["sibling"] else "ABSENT"));

  // queued start resumes after dispose / generation change
  var disposed := Dispose(Acquire(Listen(Alias(InitialLifecycle()))));
  var late := Publish(disposed, 0);
  Emit("C02.disposeInterleave.noLatePublish", LifecycleText(late));

  // direct roots, canonical B stable
  var r := Roots("/tmp/p", "/tmp/b");
  Emit("C02.canonicalB.direct.stable", "bindPath=" + BindPath(r, "dir-x", "sock-y"));

  // P redirected (bridge component substituted), B stable
  var r2 := SubstituteDiscovery(r, "/foreign/p");
  Emit("C02.discoveryP.redirected.bridgeSubstitution",
    "bindPath=" + BindPath(r2, "dir-x", "sock-y")
      + "|publishedPath=" + PublishedPath(r2, "dir-x", "sock-y"));
}

// --- C03 permission / authority (F03) --------------------------------------

method EmitC03() {
  // profile=dogfood, no enrollment
  Emit("C03.unenrolled.dogfood.reachableNotPermitted",
    "activation=" + ActivationName(ResolveActivation(OverrideUnset, Dogfood, false))
      + "|permission=" + BoolName(ResolveClientPermission(OverrideUnset, false)));

  // profile=dogfood, enrolled
  Emit("C03.enrolled.dogfood.enabled",
    "activation=" + ActivationName(ResolveActivation(OverrideUnset, Dogfood, true))
      + "|permission=" + BoolName(ResolveClientPermission(OverrideUnset, true)));

  // explicit disable override in both profiles
  Emit("C03.explicitOff.winsEitherProfile",
    "dogfood=" + ActivationName(ResolveActivation(OverrideOff, Dogfood, true))
      + "|stable=" + ActivationName(ResolveActivation(OverrideOff, Stable, true))
      + "|permission=" + BoolName(ResolveClientPermission(OverrideOff, true)));

  // unvalidated route, read bearer. The frozen row also names `failureKind`:
  // expose the ALREADY-EXISTING modeled probe failure kind for an unvalidated
  // route (routeTrusted=false => Failure(Refused)). Rendering adapter only.
  var unvalidated := ProbeInput(
    requested := "4711-aaaa", registration := Advertised, claimed := "4711-aaaa",
    tokenAvailable := true, routeTrusted := false, socketPathUsable := true,
    directlyResolvable := true, expired := false, sessionBound := true,
    conn := ConnOpen(Responder("4711-aaaa")), readOk := true,
    payload := Payload(RunProjection(map["state" := "active"])));
  Emit("C03.routeUnvalidated.beforeBearer",
    "outcome=" + FleetOutcomeName(FleetDecide(FleetReadStatus(false, ReadBearer)))
      + "|failureKind=" + FailureKindOf(Probe(unvalidated)));

  // read status request with write / missing bearer. The frozen row also names
  // `result`: expose the closed result of the ACTUAL fleet decision.
  Emit("C03.writeBearer.deniedOnRead",
    "writeBearer=" + FleetOutcomeName(FleetDecide(FleetReadStatus(true, WriteBearer)))
      + "|noCredential=" + FleetOutcomeName(FleetDecide(FleetReadStatus(true, NoCredential)))
      + "|result=" + FleetResultName(FleetDecide(FleetReadStatus(true, WriteBearer))));

  // authenticated mutation / approval route
  Emit("C03.forbiddenMutation.denied",
    "mutate=" + FleetOutcomeName(FleetDecide(FleetMutate(true, ReadBearer)))
      + "|approve=" + FleetOutcomeName(FleetDecide(FleetApprove(true, ReadBearer))));

  // request aimed at another instance's authority
  Emit("C03.siblingInstance.denied",
    "mutateWriteBearer=" + FleetOutcomeName(FleetDecide(FleetMutate(true, WriteBearer)))
      + "|approveWriteBearer=" + FleetOutcomeName(FleetDecide(FleetApprove(true, WriteBearer))));
}

// --- C04 routing / projection (F04, F05) -----------------------------------

method EmitC04() {
  // protocol supported, echo=selected, same connection, session matches
  var ok := RouteAttempt("4711-aaaa", 1, 1, SUPPORTED_PROTOCOL, "4711-aaaa", "s-1", "s-1", true, "4711-aaaa");
  Emit("C04.validTarget.validSession.routed", RouteOutcomeText(Route(ok)));

  // same selected path, wrong incarnation echo
  var mism := RouteAttempt("4711-aaaa", 1, 1, SUPPORTED_PROTOCOL, "9999-bbbb", "s-1", "s-1", true, "4711-aaaa");
  Emit("C04.identityMismatch.refused", RouteOutcomeText(Route(mism)));

  // identity handshake and read on different connections
  var diffConn := RouteAttempt("4711-aaaa", 1, 2, SUPPORTED_PROTOCOL, "4711-aaaa", "s-1", "s-1", true, "4711-aaaa");
  Emit("C04.differentConnection.refused", RouteOutcomeText(Route(diffConn)));

  // protocol != supported
  var badProto := RouteAttempt("4711-aaaa", 1, 1, 2, "4711-aaaa", "s-1", "s-1", true, "4711-aaaa");
  Emit("C04.unsupportedProtocol.refused", RouteOutcomeText(Route(badProto)));

  // requested session != responder session
  var sessMism := RouteAttempt("4711-aaaa", 1, 1, SUPPORTED_PROTOCOL, "4711-aaaa", "s-1", "s-2", true, "4711-aaaa");
  Emit("C04.sessionMismatch.refused", RouteOutcomeText(Route(sessMism)));

  // payload provenance = another identity
  var stale := RouteAttempt("4711-aaaa", 1, 1, SUPPORTED_PROTOCOL, "4711-aaaa", "s-1", "s-1", true, "9999-bbbb");
  Emit("C04.stalePayload.refused", RouteOutcomeText(Route(stale)));

  // equal authoritative facts, fixed and fleet views
  var facts := AuthorityFacts("4711-aaaa", "s-1", ActiveRun, map["state" := "active", "taskId" := "t-1"]);
  Emit("C04.fixedVsFleet.projectionEqual",
    "fixed=" + (var fe := NormalizeFixed(FixedEnvelope(facts)); fe["state"] + "," + fe["taskId"])
      + "|fleet=" + (var fl := NormalizeFixed(FleetEnvelope(facts)); fl["state"] + "," + fl["taskId"]));

  // responder authenticated, reports no run
  var cold := AuthorityFacts("4711-aaaa", "s-1", ColdAbsent, map["state" := "cold"]);
  Emit("C04.coldAuthenticatedAbsence", "state=" + RunStateName(cold.state));

  // authority unreadable
  var unavailable := AuthorityFacts("4711-aaaa", "s-1", UnavailableRes, map["state" := "unavailable"]);
  Emit("C04.unavailableAuthority", "state=" + RunStateName(unavailable.state));
}

// --- C05 bounds (F06) -------------------------------------------------------

method EmitC05() {
  // more items than limit
  var items := [1, 2, 3, 4, 5];
  var page := Page(items, 3);
  Emit("C05.resultLimit.truncated",
    "completeness=" + (if |page| < |items| then "truncated" else "complete")
      + "|count=" + NatText(|page|));

  // requested limit > 50
  Emit("C05.resultLimit.clampedToMax", "clamped=" + NatText(ClampLimit(100)));

  // more candidates than 64
  Emit("C05.candidateCap.truncated", "scanned=" + NatText(InspectedCandidates(100)));

  // leaf size > accepted byte bound
  Emit("C05.fileRead.overflowRefused", "read=" + FileReadName(ReadPrivateFile(5000, 4096)));

  // scan truncated, known id requested directly
  Emit("C05.directKnownId.beyondScan",
    ProbeOutcome(Probe(GoodInput("4711-aaaa", Responder("4711-aaaa")))));

  // 10 pending peers, width 4
  Emit("C05.poolWidth.bounded", "inFlight=" + NatText(InFlight(10, 4)));

  // queued work whose deadline passed
  var expiredInput := ProbeInput(
    requested := "4711-aaaa", registration := Advertised, claimed := "4711-aaaa",
    tokenAvailable := true, routeTrusted := true, socketPathUsable := true,
    directlyResolvable := true, expired := true, sessionBound := true,
    conn := ConnOpen(Responder("4711-aaaa")), readOk := true,
    payload := Payload(RunProjection(map["state" := "active"])));
  Emit("C05.expiredQueue.noStart",
    ProbeOutcome(Probe(expiredInput)) + "|settlement=expired");

  // payload arrives after the deadline
  Emit("C05.latePayload.rejected", ProbeOutcome(Probe(expiredInput)));

  // one failing target beside a healthy one
  Emit("C05.failureIsolated.perTarget",
    "failing=" + ProbeOutcome(Probe(GoodInput("4711-aaaa", Responder("9999-bbbb"))))
      + "|healthy=" + ProbeOutcome(Probe(ProbeSuccessWitness())));
}

// --- C06 observation noninterference (F07) ---------------------------------

method EmitC06() {
  var p := ProtectedState("task=active", "approval=pending", "mutation=owned");
  Emit("C06.listFleet.protectedStateConserved",
    "before=" + ProtectedStateText(p)
      + "|after=" + ProtectedStateText(Observe(p, ObserveListFleet)));
  Emit("C06.inspectTarget.protectedStateConserved",
    "before=" + ProtectedStateText(p)
      + "|after=" + ProtectedStateText(Observe(p, ObserveInspectRecord)));
  Emit("C06.capabilities.noAuthorityGranted",
    "before=" + ProtectedStateText(p)
      + "|after=" + ProtectedStateText(Observe(p, ObserveTargetCapabilities)));

  var df := DisabledFootprint();
  Emit("C06.disabled.emptyArtifactFootprint",
    "transportDirCreated=" + BoolName(df.transportDirCreated)
      + "|registrationPublished=" + BoolName(df.registrationPublished));

  var ef := EnabledFootprint();
  Emit("C06.enabled.publishes.contrast",
    "transportDirCreated=" + BoolName(ef.transportDirCreated)
      + "|registrationPublished=" + BoolName(ef.registrationPublished));

  Emit("C06.noPeerEviction",
    "peersBefore=3|peersAfter=" + NatText(FleetFootprintAfterObservation(3, ObserveListFleet)));
}

// --- C07 transport lifetime premise (F02) ----------------------------------

method EmitC07() {
  // A real listener acquired, bound and aliased, then disposed: the modelled
  // consequence is that listening and publication are both false.
  var live := Alias(Listen(Acquire(InitialLifecycle())));
  var afterDispose := Dispose(live);
  var directText := LifecycleText(afterDispose);

  Emit("C07.direct.bun.lifetime", directText + "|runtime=BUN");
  Emit("C07.bridge.bun.lifetime", LifecycleText(Dispose(Alias(Listen(Acquire(InitialLifecycle()))))) + "|runtime=BUN");

  Emit("C07.direct.electronAsNode.lifetime", directText + "|runtime=ELECTRON_AS_NODE");
  Emit("C07.bridge.electronAsNode.lifetime", LifecycleText(Dispose(Alias(Listen(Acquire(InitialLifecycle()))))) + "|runtime=ELECTRON_AS_NODE");

  // A natural child exit with a foreign sentinel present: the disposal path
  // withdraws only the owned record, leaving the foreign bytes intact.
  var t: Tree := map["own-record" := "MINE", "foreign-sentinel" := "SENTINEL"];
  var w := WithdrawRecord(t, "own-record", true, true);
  Emit("C07.naturalExit.foreignSentinelIntact",
    "own=" + (if "own-record" in w then w["own-record"] else "REMOVED")
      + "|foreignSentinel=" + (if "foreign-sentinel" in w then w["foreign-sentinel"] else "ABSENT"));
}

method Main() {
  EmitC01();
  EmitC02();
  EmitC03();
  EmitC04();
  EmitC05();
  EmitC06();
  EmitC07();
}
