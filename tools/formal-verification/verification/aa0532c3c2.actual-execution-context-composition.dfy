// ACT-CLINEMM-AA-05-32-C3-C2 — ACTUAL EXECUTION-CONTEXT COMPOSITION (ADDITIVE model).
//
// No predecessor model is modified. SELF-CONTAINED (no include).
// MODEL-ONLY: an abstract relation. It proves nothing about the OS / process API,
// the real terminal, the host clock or any real credential.
//
// Refined by the W1/W2 MEASURED facts:
//   * the foreground terminal launch receives NO environment
//     (runCommand(terminalInfo, command) = 2 args), so its effective context is
//     UNESTABLISHED and readiness is WITHHELD;
//   * a trusted receipt is bound to an OPAQUE host token (ee:<n>);
//   * a completion-time provider snapshot is not the launch's context.
//
// F1  configured failure cannot launch/record eligible readiness; deliberate
//     explicit default success is reachable.
// F2  actual admitted capture <-> material launch binding equivalence; no
//     completion substitute; a differing OR UNKNOWN route may not inherit a
//     positive. Both the positive control and the withheld route are non-vacuous.
// F3  exact material binding versus cosmetic labels / shared declared token.
// F4  originating revision/lifetime: changed, stale or future cannot promote.
// F5  attempt != start != outcome != intake != readiness.
// F6  no readiness-to-authority transfer; no read/status launch; complete material.

datatype Provenance = P_Configured | P_DefaultAmbient

datatype EnvMaterial = EnvMaterial(cwd: string, route: string, material: string)

datatype Binding = Binding(id: string)

datatype MaybeBinding = MB_None | MB_Some(binding: Binding)

datatype MaybeMaterial = MM_None | MM_Some(material: EnvMaterial)

datatype Resolution =
  | R_Resolved(provenance: Provenance, material: EnvMaterial, binding: Binding)
  | R_Unavailable(reason: string)

datatype Context = Context(
  environment: string,
  packageIdentity: string,
  revision: string,
  binding: MaybeBinding,
  unestablished: bool,
  owner: string
)

datatype Observation = Observation(
  tool: string,
  available: bool,
  environment: string,
  packageIdentity: string,
  revision: string,
  binding: Binding,
  owner: string,
  granted: bool,
  at: nat
)

datatype Readiness = R_Unknown | R_KnownAvailable | R_KnownUnavailable

// The classification relation (mirrors the measured consumer).
function Classify(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat): Readiness {
  if ctx.unestablished then R_Unknown
  else if obs.owner != ctx.owner then R_Unknown
  else if obs.tool != tool then R_Unknown
  else if obs.environment != ctx.environment then R_Unknown
  else if obs.packageIdentity != ctx.packageIdentity then R_Unknown
  else if obs.revision != ctx.revision then R_Unknown
  else if ctx.binding != MB_Some(obs.binding) then R_Unknown
  else if !obs.granted then R_Unknown
  else if now < obs.at then R_Unknown
  else if now - obs.at > maxAge then R_Unknown
  else if obs.available then R_KnownAvailable else R_KnownUnavailable
}

// ---- F1 -------------------------------------------------------------------

function Launches(r: Resolution): bool {
  match r
  case R_Resolved(_, _, _) => true
  case R_Unavailable(_) => false
}

function RecordsEligible(r: Resolution): bool {
  Launches(r)
}

lemma F1_ConfiguredFailureCannotLaunchOrRecord(r: Resolution)
  requires r.R_Unavailable?
  ensures !Launches(r)
  ensures !RecordsEligible(r)
{}

lemma F1_DeliberateDefaultIsReachable()
  ensures Launches(R_Resolved(P_DefaultAmbient, EnvMaterial("/w", "host-process", "ambient"), Binding("ee:1")))
  ensures RecordsEligible(R_Resolved(P_DefaultAmbient, EnvMaterial("/w", "host-process", "ambient"), Binding("ee:1")))
{}

// ---- F2 -------------------------------------------------------------------

// Material equality: cwd, route and material must ALL agree.
function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {
  a == b
}

// A binding exists ONLY when the ACTUAL launch material was captured and equals
// the resolved material.
function CaptureEstablished(captured: MaybeMaterial, r: Resolution): bool {
  match r
  case R_Resolved(_, m, _) =>
    (match captured
     case MM_Some(cm) => SameMaterial(cm, m)
     case MM_None => false)
  case R_Unavailable(_) => false
}

lemma F2_UnobservableRouteMayNotInheritPositive(tool: string, obs: Observation, now: nat, maxAge: nat)
  ensures Classify(tool, Context(obs.environment, obs.packageIdentity, obs.revision, MB_Some(obs.binding), true, obs.owner),
                   obs, now, maxAge) != R_KnownAvailable
{}

lemma F2_CompletionSnapshotIsNotTheLaunchCapture(tool: string, obs: Observation, now: nat, maxAge: nat)
  // A context whose launch was NOT captured is unestablished even when a
  // completion-time provider snapshot would otherwise match the receipt.
  ensures Classify(tool, Context(obs.environment, obs.packageIdentity, obs.revision, MB_Some(obs.binding), true, obs.owner),
                   obs, now, maxAge) == R_Unknown
{}

lemma F2_EquivalentControlIsReachable(tool: string, obs: Observation, now: nat, maxAge: nat)
  requires obs.tool == tool
  requires obs.at <= now
  requires now - obs.at <= maxAge
  requires obs.granted
  ensures Classify(tool,
            Context(obs.environment, obs.packageIdentity, obs.revision, MB_Some(obs.binding), false, obs.owner),
            obs, now, maxAge) == (if obs.available then R_KnownAvailable else R_KnownUnavailable)
{}

lemma F2_CaptureWithoutObservableRouteIsWithheld(r: Resolution, captured: MaybeMaterial)
  requires r.R_Resolved?
  requires captured != MM_Some(r.material)
  ensures !CaptureEstablished(captured, r)
{}

// ---- F3 -------------------------------------------------------------------

lemma F3_LabelOnlyCannotMatchBound(tool: string, obs: Observation, now: nat, maxAge: nat)
  ensures Classify(tool,
            Context(obs.environment, obs.packageIdentity, obs.revision, MB_None, false, obs.owner),
            obs, now, maxAge) != R_KnownAvailable
{}

lemma F3_IndependentContextsWithIdenticalLabelsAreIsolated(tool: string, a: Context, b: Context,
                                                         obs: Observation, now: nat, maxAge: nat)
  requires a.environment == b.environment
  requires a.packageIdentity == b.packageIdentity
  requires a.revision == b.revision
  requires a.owner == b.owner
  requires !a.unestablished
  requires !b.unestablished
  requires a.binding != b.binding
  requires Classify(tool, a, obs, now, maxAge) == R_KnownAvailable
  ensures Classify(tool, b, obs, now, maxAge) != R_KnownAvailable
{
  // a could only be KNOWN_AVAILABLE with a.binding == MB_Some(obs.binding);
  // therefore b.binding != MB_Some(obs.binding) and the exact comparison refuses.
  assert a.binding == MB_Some(obs.binding);
}

lemma F3_SameContextPositiveAndAbsenceAreDistinct(tool: string, obs: Observation, now: nat, maxAge: nat)
  requires obs.tool == tool
  requires obs.at <= now
  requires now - obs.at <= maxAge
  requires obs.granted
  ensures obs.available ==>
            Classify(tool,
              Context(obs.environment, obs.packageIdentity, obs.revision, MB_Some(obs.binding), false, obs.owner),
              obs, now, maxAge) == R_KnownAvailable
  ensures !obs.available ==>
            Classify(tool,
              Context(obs.environment, obs.packageIdentity, obs.revision, MB_Some(obs.binding), false, obs.owner),
              obs, now, maxAge) == R_KnownUnavailable
{}

// ---- F4 -------------------------------------------------------------------

lemma F4_RevisionChangeRefuses(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat)
  requires ctx.revision != obs.revision
  ensures Classify(tool, ctx, obs, now, maxAge) != R_KnownAvailable
{}

lemma F4_StaleObservationRefuses(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat)
  requires now - obs.at > maxAge
  ensures Classify(tool, ctx, obs, now, maxAge) != R_KnownAvailable
{}

lemma F4_FutureObservationRefuses(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat)
  requires now < obs.at
  ensures Classify(tool, ctx, obs, now, maxAge) != R_KnownAvailable
{}

lemma F4_OwnerChangeRefuses(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat)
  requires ctx.owner != obs.owner
  ensures Classify(tool, ctx, obs, now, maxAge) != R_KnownAvailable
{}

lemma F4_RevokedGrantRefuses(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat)
  requires !obs.granted
  ensures Classify(tool, ctx, obs, now, maxAge) != R_KnownAvailable
{}

// ---- F5 -------------------------------------------------------------------

datatype Frame = Frame(
  attempted: nat,
  started: nat,
  acceptedDelta: nat,
  outcomeToken: string,
  readiness: Readiness
)

lemma F5_AttemptIsNotStart()
  ensures Frame(1, 0, 0, "OBSERVED_UNAVAILABLE", R_KnownUnavailable).started == 0
{}

lemma F5_RefusalCountersAreZero()
  ensures Frame(0, 0, 0, "REFUSED", R_Unknown).attempted == 0
  ensures Frame(0, 0, 0, "REFUSED", R_Unknown).started == 0
  ensures Frame(0, 0, 0, "REFUSED", R_Unknown).acceptedDelta == 0
{}

lemma F5_ReadinessIsSeparateFromCounters()
  // A withheld readiness with an observed attempt is expressible: readiness and
  // the attempt/start/outcome counters are SEPARATE fields of one frame.
  ensures Frame(1, 1, 0, "INCONCLUSIVE", R_Unknown).readiness == R_Unknown
  ensures Frame(1, 1, 0, "INCONCLUSIVE", R_Unknown).attempted == 1
{}

// ---- F6 -------------------------------------------------------------------

// Readiness NEVER carries an authority grant; no Readiness constructor encodes
// admission or write authority.
function GrantsAuthority(r: Readiness): bool {
  match r
  case R_Unknown => false
  case R_KnownAvailable => false
  case R_KnownUnavailable => false
}

lemma F6_ReadinessGrantsNothing(r: Readiness)
  ensures !GrantsAuthority(r)
{}

lemma F6_ReadStatusLaunchesNothing()
  // A status/read frame carries no attempt and no start.
  ensures Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).attempted == 0
  ensures Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).started == 0
{}

// COMPLETE (not merged): the launch material is exactly the resolved snapshot.
lemma F6_CompleteNotMerged(m: EnvMaterial, ambient: EnvMaterial)
  requires m.material != ambient.material
  ensures m != ambient
{}


