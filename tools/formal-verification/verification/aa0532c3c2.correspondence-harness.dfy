// ACT-CLINEMM-AA-05-32-C3-C2 — W4 COMPILED CORRESPONDENCE HARNESS.
//
// Compiles and runs (`dafny run --target:py`) and prints one
// `AA0532C3C2_W4|key|field=value|...` line per MODEL-DERIVED row. The strict
// comparator compares these against the rows the REAL producer/provider/
// consumer composition emits (`AA0532C3C2_W1|...` in W1/W3 raw rows).
//
// Every emitted field is COMPUTED by the verified relation model from a
// DECLARED premise. No observed count is copied into this file.

include "aa0532c3c2.actual-execution-context-composition.dfy"

function ReadinessToken(r: Readiness): string {
  match r
  case R_Unknown => "UNKNOWN"
  case R_KnownAvailable => "KNOWN_AVAILABLE"
  case R_KnownUnavailable => "KNOWN_UNAVAILABLE"
}

function ReasonToken(tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat): string {
  if ctx.unestablished then "EFFECTIVE_CONTEXT_UNESTABLISHED"
  else if obs.owner != ctx.owner then "OWNER_MISMATCH"
  else if obs.tool != tool then "TOOL_MISMATCH"
  else if obs.environment != ctx.environment then "ENVIRONMENT_MISMATCH"
  else if obs.packageIdentity != ctx.packageIdentity then "PACKAGE_MISMATCH"
  else if obs.revision != ctx.revision then "REVISION_MISMATCH"
  else if ctx.binding != MB_Some(obs.binding) then "CONTEXT_BINDING_MISMATCH"
  else if !obs.granted then "GRANT_REVOKED"
  else if now < obs.at then "FUTURE_OBSERVATION"
  else if now - obs.at > maxAge then "STALE_OBSERVATION"
  else if obs.available then "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
  else "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
}

method Emit(key: string, tool: string, ctx: Context, obs: Observation, now: nat, maxAge: nat) {
  print "AA0532C3C2_W4|", key,
    "|readiness=", ReadinessToken(Classify(tool, ctx, obs, now, maxAge)),
    "|reason=", ReasonToken(tool, ctx, obs, now, maxAge), "\n";
}

method Main() {
  var NOW: nat := 1800000000000;
  var MAX: nat := 600000;
  var tool := "bun";
  var owner := "workspace:inert";

  // The measured ordinary foreground terminal route: the launch receives NO
  // environment, so the effective context is UNESTABLISHED and readiness is
  // WITHHELD (W1 P/N1/N2/N3 rows).
  var obsA := Observation(tool, true, "vscodeTerminal", "pkg:inert", "rev-1",
                          Binding("ee:1"), owner, true, NOW);
  var obsAbsent := Observation(tool, false, "vscodeTerminal", "pkg:inert", "rev-1",
                               Binding("ee:2"), owner, true, NOW);
  var ctxA := Context("vscodeTerminal", "pkg:inert", "rev-1", MB_Some(Binding("ee:1")), true, owner);
  var ctxAbsent := Context("vscodeTerminal", "pkg:inert", "rev-1", MB_Some(Binding("ee:2")), true, owner);
  Emit("P", tool, ctxA, obsA, NOW, MAX);
  Emit("N1", tool, ctxA, obsAbsent, NOW, MAX);
  Emit("N2", tool, ctxA, obsA, NOW, MAX);
  Emit("N3", tool, ctxAbsent, obsAbsent, NOW, MAX);

  // C -- a status-only frame launches nothing.
  print "AA0532C3C2_W4|C|attempted=", Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).attempted,
    "|started=", Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).started,
    "|acceptedDelta=", Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).acceptedDelta,
    "|grantsAuthority=", GrantsAuthority(R_KnownAvailable), "\n";

  // R04 -- two simultaneously eligible effective contexts with the same
  // labels: distinct bindings stay isolated.
  var obs10 := Observation(tool, true, "vscodeTerminal", "pkg:inert", "rev-1",
                           Binding("ee:10"), owner, true, NOW);
  var obs11 := Observation(tool, false, "vscodeTerminal", "pkg:inert", "rev-1",
                           Binding("ee:11"), owner, true, NOW);
  var ctx10 := Context("vscodeTerminal", "pkg:inert", "rev-1", MB_Some(Binding("ee:10")), false, owner);
  var ctx11 := Context("vscodeTerminal", "pkg:inert", "rev-1", MB_Some(Binding("ee:11")), false, owner);
  Emit("R04-A", tool, ctx10, obs10, NOW, MAX);
  Emit("R04-B", tool, ctx11, obs11, NOW, MAX);
  Emit("R04-cross", tool, ctx10, obs11, NOW, MAX);
}
