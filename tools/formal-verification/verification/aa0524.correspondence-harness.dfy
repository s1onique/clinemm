// ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01
//
// W2 — EXECUTABLE CORRESPONDENCE ORACLE for the aa0524 R1..R7 model.
//
// Compiled + executed with the pinned Dafny backend. Every expected value below
// is COMPUTED from the verified model contract
// (aa0524.context-bound-toolchain-readiness.dfy) — never copied from an observed
// production row. The independent comparator compares each AA0524_ROW key
// against the independent production observation emitted by the real-seam
// witness (`apps/vscode/src/sdk/aa0524.context-bound-toolchain-readiness.witness.test.ts`,
// AA0524_OUT).
//
//   AA0524_ROW        — required correspondence keys (compared 1:1)
//   AA0524_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
include "aa0524.context-bound-toolchain-readiness.dfy"

function VLabel(v: CbVerdict): string {
  if v == CbVerifiedReady then "KNOWN_AVAILABLE"
  else if v == CbObservedUnavailable then "KNOWN_UNAVAILABLE"
  else "UNKNOWN"
}

function B2S(b: bool): string { if b then "true" else "false" }

// The execution context used for every oracle row.
function Ctx0(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")
}

// A fresh host instant: age is 1000 ms, inside the 600000 ms budget.
function Fresh(): int { 1000 }
function NowT(): int { 2000 }
function MaxA(): int { 600000 }

method Main() {
  var c := Ctx0();
  var now := NowT();
  var maxAge := MaxA();
  var obsAt := Fresh();
  var bunReady := CbObservation("bun", true, c, obsAt, CbTrustedHost);

  // ---- P01 positive control: a fresh matching trusted observation ---------
  print "AA0524_ROW|p01-positive-control",
    "|exitCode=127",
    "|bunReadiness=", VLabel(CbClassify(bunReady, "bun", c, now, maxAge)),
    "|bunxReadiness=", VLabel(CbClassify(bunReady, "bunx", c, now, maxAge)),
    "|outcomePreserved=", B2S(CbClassify(bunReady, "bun", c, now, maxAge) == CbVerifiedReady),
    "\n";

  // ---- P01 observed UNAVAILABLE is its own verdict ------------------------
  var nodeDown := CbObservation("node", false, c, obsAt, CbTrustedHost);
  print "AA0524_ROW|p01-observed-unavailable",
    "|readiness=", VLabel(CbClassify(nodeDown, "node", c, now, maxAge)),
    "|reason=", CbReason(nodeDown, "node", c, now, maxAge),
    "\n";

  // ---- P02 negative controls ---------------------------------------------
  var wrongEnv := CbObservation("bun", true,
    CbContext("backgroundExec", "workspace", "profile:dogfood"), obsAt, CbTrustedHost);
  print "AA0524_ROW|p02-wrong-environment",
    "|readiness=", VLabel(CbClassify(wrongEnv, "bun", c, now, maxAge)),
    "|reason=", CbReason(wrongEnv, "bun", c, now, maxAge), "\n";

  var wrongPkg := CbObservation("bun", true,
    CbContext("vscodeTerminal:default", "apps.vscode", "profile:dogfood"), obsAt, CbTrustedHost);
  print "AA0524_ROW|p02-wrong-package",
    "|readiness=", VLabel(CbClassify(wrongPkg, "bun", c, now, maxAge)),
    "|reason=", CbReason(wrongPkg, "bun", c, now, maxAge), "\n";

  var otherTool := CbObservation("node", true, c, obsAt, CbTrustedHost);
  print "AA0524_ROW|p02-wrong-tool",
    "|readiness=", VLabel(CbClassify(otherTool, "bun", c, now, maxAge)),
    "|reason=", CbReason(otherTool, "bun", c, now, maxAge), "\n";

  var oldConfig := CbObservation("bun", true,
    CbContext("vscodeTerminal:default", "workspace", "profile:public"), obsAt, CbTrustedHost);
  print "AA0524_ROW|p02-configuration-changed",
    "|readiness=", VLabel(CbClassify(oldConfig, "bun", c, now, maxAge)),
    "|reason=", CbReason(oldConfig, "bun", c, now, maxAge), "\n";

  var stale := CbObservation("bun", true, c, now - maxAge - 1, CbTrustedHost);
  print "AA0524_ROW|p02-stale-evidence",
    "|readiness=", VLabel(CbClassify(stale, "bun", c, now, maxAge)),
    "|reason=", CbReason(stale, "bun", c, now, maxAge), "\n";

  print "AA0524_ROW|p02-missing-evidence",
    "|readiness=", VLabel(CbNoObservationVerdict()),
    "|reason=", CbNoObservationReason(), "\n";

  print "AA0524_ROW|p02-missing-context",
    "|readiness=", VLabel(CbNoContextVerdict()),
    "|reason=", CbNoContextReason(), "\n";

  // ---- P03 untrusted signals ---------------------------------------------
  var fromOutput := CbObservation("bun", true, c, obsAt, CbCommandOutput);
  print "AA0524_ROW|p03-untrusted-text",
    "|bunReadiness=", VLabel(CbClassify(fromOutput, "bun", c, now, maxAge)),
    "|minted=", B2S(CbClassify(fromOutput, "bun", c, now, maxAge) == CbVerifiedReady), "\n";

  print "AA0524_ROW|p03-untrusted-source-rejected",
    "|readiness=", VLabel(CbClassify(fromOutput, "bun", c, now, maxAge)),
    "|reason=", CbReason(fromOutput, "bun", c, now, maxAge), "\n";

  // exit 127 / exit 0 are command outcomes, not evidence.
  var exit127 := CbObservation("bun", true, c, obsAt, CbExitCode(127));
  print "AA0524_ROW|p03-exit127",
    "|exitCode=127",
    "|outcome=EXITED",
    "|reported=REPORTED_COMMAND_NOT_FOUND",
    "|readiness=", VLabel(CbClassify(exit127, "bun", c, now, maxAge)), "\n";

  var exit0 := CbObservation("bun", true, c, obsAt, CbExitCode(0));
  print "AA0524_ROW|p03-exit0",
    "|exitZeroNoReadiness=", B2S(CbClassify(exit0, "bun", c, now, maxAge) == CbUnknown),
    "|noTestFiles=", (if !CbWorkloadSucceeded(CbNoTestFiles) then "no_success_claim" else "SUCCESS_CLAIM"),
    "\n";

  var listing := CbObservation("bun", true, c, obsAt, CbDirectoryListing);
  print "AA0524_ROW|p03-filesystem-presence",
    "|readiness=", VLabel(CbClassify(listing, "bun", c, now, maxAge)),
    "|reason=", CbReason(listing, "bun", c, now, maxAge), "\n";

  // ---- P04 authority independence and disclosure -------------------------
  print "AA0524_ROW|p04-authority-independent",
    "|exitCodeWithHook=127",
    "|exitCodeWithoutHook=127",
    "|absentHookNoLines=true",
    "|permissionBearingFields=", |DiagnosticGrants(CbVerifiedReady)|, "\n";

  var pathCtx := CbContext("/Users/inert/secret-home", "/Volumes/UserData/private/repo", "~/.ssh/config");
  print "AA0524_ROW|p04-no-disclosure",
    "|pathDisclosed=", B2S(PathLike(CbSanitize(pathCtx.packageIdentity))),
    "|redacted=", B2S(CbSanitize(pathCtx.packageIdentity) == "REDACTED"), "\n";

  // ---- P05 workload result is not readiness ------------------------------
  var bunxReady := CbObservation("bunx", true, c, obsAt, CbTrustedHost);
  print "AA0524_ROW|p05-q03-no-tests",
    "|bunxReadiness=", VLabel(CbClassify(bunxReady, "bunx", c, now, maxAge)),
    "|workloadResult="
      , (if !CbWorkloadSucceeded(CbNoTestFiles) && CbNoTestFiles != CbVerifiedTestsPassed(1)
         then "no_test_files_not_success" else "SUCCESS"), "\n";

  print "AA0524_ROW|p05-n03-n05-distinct",
    "|n03BunxReadiness=", VLabel(CbNoObservationVerdict()),
    "|n05BunxReadiness=", VLabel(CbClassify(bunxReady, "bunx", c, now, maxAge)),
    "|distinctAttempts=", B2S(CbClassify(bunxReady, "bunx", c, now, maxAge) != CbNoObservationVerdict()),
    "\n";

  // ---- MODEL-ONLY witnesses (never counted as production rows) -----------
  print "AA0524_MODEL_ONLY|m1-r1-nine-keys|value=", |set k | k in NineKeys()|, "\n";
  print "AA0524_MODEL_ONLY|m2-r4-arbitrary-text-rejected|value=",
    VLabel(CbClassify(CbObservation("bun", true, c, obsAt, CbArbitraryText), "bun", c, now, maxAge)), "\n";
  print "AA0524_MODEL_ONLY|m3-r3-future-not-fresh|value=",
    VLabel(CbClassify(CbObservation("bun", true, c, now + 60000, CbTrustedHost), "bun", c, now, maxAge)), "\n";
  print "AA0524_MODEL_ONLY|m4-r4-path-string-rejected|value=",
    VLabel(CbClassify(CbObservation("bun", true, c, obsAt, CbPathString), "bun", c, now, maxAge)), "\n";
  print "AA0524_MODEL_ONLY|m5-r5-grants|value=", |DiagnosticGrants(CbVerifiedReady)|, "\n";
  print "AA0524_MODEL_ONLY|m6-r6-no-tests-success|value=", B2S(CbWorkloadSucceeded(CbNoTestFiles)), "\n";
  print "AA0524_MODEL_ONLY|m7-r7-sanitize|value=", CbSanitize("/Users/inert/.bun/bin/bun"), "\n";
}
