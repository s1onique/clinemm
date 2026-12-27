// ACT-CLINEMM-AA-05-33-C2 -- W3/R6 COMPILED CORRESPONDENCE ORACLE HARNESS, F3b.
//
// ADDITIVE qualification-only harness. Emits one `AA0533C2_W4|<key>|...` line
// per MODEL-DERIVED row, computed by the frozen `Classify` relation of
// aa0532c3c2 from a DECLARED premise. No observed value is copied here.
// Panel keys: T02, T03, T04, T05. Modeled field: readiness.

include "aa0532c3c2.actual-execution-context-composition.dfy"

function ReadinessToken(r: Readiness): string {
  match r
  case R_Unknown => "UNKNOWN"
  case R_KnownAvailable => "KNOWN_AVAILABLE"
  case R_KnownUnavailable => "KNOWN_UNAVAILABLE"
}

method Main() {
  var NOW: nat := 1800000000000;
  var MAX: nat := 600000;
  var tool := "bun";
  var owner := "workspace:inert";

  // The matched, bound effective context with a fresh trusted observation.
  var obs := Observation(tool, true, "vscodeTerminal:default", "pkg:inert",
    "profile:default", Binding("ee:1"), owner, true, NOW);
  var ctx := Context("vscodeTerminal:default", "pkg:inert", "profile:default",
    MB_Some(Binding("ee:1")), false, owner);

  // T02: bound consumer readiness.
  print "AA0533C2_W4|T02|readiness=",
    ReadinessToken(Classify(tool, ctx, obs, NOW + 1000, MAX)), "\n";

  // T03: identity mismatch -- the package identity differs from the host.
  var ctxWrong := Context("vscodeTerminal:default", "pkg:other", "profile:default",
    MB_Some(Binding("ee:1")), false, owner);
  print "AA0533C2_W4|T03|readiness=",
    ReadinessToken(Classify(tool, ctxWrong, obs, NOW + 1000, MAX)), "\n";

  // T04: the same observation after authority revocation (granted = false).
  var obsRevoked := Observation(tool, true, "vscodeTerminal:default", "pkg:inert",
    "profile:default", Binding("ee:1"), owner, false, NOW);
  print "AA0533C2_W4|T04|readiness=",
    ReadinessToken(Classify(tool, ctx, obsRevoked, NOW + 1000, MAX)), "\n";

  // T05: the same observation one tick beyond the freshness budget.
  print "AA0533C2_W4|T05|readiness=",
    ReadinessToken(Classify(tool, ctx, obs, NOW + MAX + 1, MAX)), "\n";
}
