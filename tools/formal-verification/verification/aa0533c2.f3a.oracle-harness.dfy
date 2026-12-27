// ACT-CLINEMM-AA-05-33-C2 -- W3/R6 COMPILED CORRESPONDENCE ORACLE HARNESS, F3a.
//
// ADDITIVE qualification-only harness. Emits one `AA0533C2_W4|<key>|...` line
// per MODEL-DERIVED row, computed by the frozen `CbClassify` relation of
// aa0524 from a DECLARED premise. No observed value is copied here.
// Panel key: T01 (a candidate/lookup source is NOT a trusted host observation).
// Modeled field: readiness.

include "aa0524.context-bound-toolchain-readiness.dfy"

function CbToken(v: CbVerdict): string {
  match v
  case CbVerifiedReady => "KNOWN_AVAILABLE"
  case CbObservedUnavailable => "KNOWN_UNAVAILABLE"
  case CbUnknown => "UNKNOWN"
}

method Main() {
  var tool := "bun";
  var cbc := CbContext("vscodeTerminal:default", "workspace", "profile:default");
  // Untrusted candidate / directory-listing source: never trusted readiness.
  var cbObs := CbObservation(tool, true, cbc, 1000, CbDirectoryListing);
  print "AA0533C2_W4|T01|readiness=",
    CbToken(CbClassify(cbObs, tool, cbc, 2000, 600000)), "\n";
}
