// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified C1/C2 successor
// model). PROVES NOTHING HERE — the proofs live in aa0524c2.actual-
// verification-producer.dfy (and aa0524c1...). This harness COMPILES AND RUNS
// the verified model and emits AA0524C2_ROW oracle rows computed by the model's
// own classification functions for a roster of abstract cases. The executed
// comparator aa0524c2.correspondence-check.ts diffs those EXPECTED rows against
// the OBSERVED rows produced by the REAL W1 producer/provider/consumer path.
//
// EVERY ROW EMITTED HERE IS `origin=model_only`: it is a model answer, never a
// production observation. The comparator labels and counts them as such.
include "aa0524c2.actual-verification-producer.dfy"

function OutcomeName(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "VERIFIED_AVAILABLE"
  case C2ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case C2Refused(reason) => "VERIFICATION_REFUSED:" + reason
  case C2Failed => "VERIFICATION_FAILED"
  case C2Inconclusive(reason) => "VERIFICATION_INCONCLUSIVE:" + reason
}

function VerdictName(v: CbVerdict): string {
  match v
  case CbVerifiedReady => "KNOWN_AVAILABLE"
  case CbObservedUnavailable => "KNOWN_UNAVAILABLE"
  case CbUnknown => "UNKNOWN"
}

function TheContext(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")
}

function TheGrant(): C2Grant {
  C2Grant({"bun", "bunx", "node", "npx"}, TheContext())
}

method EmitOutcomeRow(key: string, authorizer: C2Authorizer, tool: string, context: CbContext,
                      inv: C2Invocation, target: CbContext)
{
  var outcome := C2ClassifyInvocation(authorizer, TheGrant(), tool, context, inv, target);
  print "AA0524C2_ROW|", key, "|origin=model_only|outcome=", OutcomeName(outcome), "\n";
}

method EmitVerdictRow(key: string, obs: CbObservation, tool: string, c: CbContext, now: int)
{
  var verdict := CbClassify(obs, tool, c, now, C1MaxAge());
  var reason := CbReason(obs, tool, c, now, C1MaxAge());
  print "AA0524C2_ROW|", key, "|origin=model_only|verdict=", VerdictName(verdict),
        "|reason=", reason, "\n";
}

method Main()
{
  var c := TheContext();
  var other := CbContext("backgroundExec", "workspace", "profile:dogfood");

  // ---- producer classification of one invocation ------------------------
  EmitOutcomeRow("PROD-ALLOWED-IDENTITY-OBSERVED",
    C2OperatorMinted, "bun", c, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-AUTH-MODEL-REQUEST",
    C2ModelRequest, "bun", c, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-AUTH-CONFIG-ONLY",
    C2ConfigOnly, "bun", c, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-AUTH-READINESS-RESULT",
    C2ReadinessResult, "bun", c, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-UNKNOWN-TOOL-IDENTITY",
    C2OperatorMinted, "rm", c, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-CONTEXT-CHANGED",
    C2OperatorMinted, "bun", other, C2Invoked(true, true), c);
  EmitOutcomeRow("PROD-NOT-INVOKED",
    C2OperatorMinted, "bun", c, C2NotInvoked, c);
  EmitOutcomeRow("PROD-INVOCATION-DENIED",
    C2OperatorMinted, "bun", c, C2InvocationDenied, c);
  EmitOutcomeRow("PROD-INVOCATION-FAILED",
    C2OperatorMinted, "bun", c, C2InvocationFailed, c);
  EmitOutcomeRow("PROD-INVOCATION-AMBIGUOUS",
    C2OperatorMinted, "bun", c, C2InvocationAmbiguous, c);
  EmitOutcomeRow("PROD-EXIT0-WITHOUT-IDENTITY",
    C2OperatorMinted, "bun", c, C2Invoked(false, true), c);
  EmitOutcomeRow("PROD-IDENTITY-WITHOUT-EXIT0",
    C2OperatorMinted, "bun", c, C2Invoked(true, false), c);

  // ---- consumer verdict for one observation -----------------------------
  EmitVerdictRow("CONS-TRUSTED-AVAILABLE",
    CbObservation("bun", true, c, 1000, CbTrustedHost), "bun", c, 2000);
  EmitVerdictRow("CONS-TRUSTED-UNAVAILABLE",
    CbObservation("bunx", false, c, 1000, CbTrustedHost), "bunx", c, 2000);
  EmitVerdictRow("CONS-SOURCE-NOT-TRUSTED",
    CbObservation("bun", true, c, 1000, CbCommandOutput), "bun", c, 2000);
  EmitVerdictRow("CONS-WRONG-TOOL",
    CbObservation("node", true, c, 1000, CbTrustedHost), "bun", c, 2000);
  EmitVerdictRow("CONS-WRONG-ENVIRONMENT",
    CbObservation("bun", true, other, 1000, CbTrustedHost), "bun", c, 2000);
  EmitVerdictRow("CONS-STALE",
    CbObservation("bun", true, c, 1000, CbTrustedHost), "bun", c, 1000 + C1MaxAge() + 1);

  // ---- no observation at all: honest UNKNOWN ----------------------------
  print "AA0524C2_ROW|CONS-NO-OBSERVATION|origin=model_only|verdict=",
        VerdictName(CbNoObservationVerdict()), "|reason=", CbNoObservationReason(), "\n";

  // ---- nine workload classifications: readiness is NOT test completion ---
  EmitNineKeys();
}

// One MODEL-ONLY row per frozen workload key: readiness never claims a test
// completion and never rewrites the historical outcome.
method EmitNineKeys()
{
  var keys := NineKeys();
  var i := 0;
  while i < |keys|
    decreases |keys| - i
  {
    print "AA0524C2_ROW|WORKLOAD-", keys[i],
          "|origin=model_only|readiness_is_completion=false|historical_outcome_conserved=true",
          "|no_test_files_is_not_success=", BoolName(!CbWorkloadSucceeded(CbNoTestFiles)), "\n";
    i := i + 1;
  }
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}
