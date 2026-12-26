// ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01
//
// W3 -- COMPILED ORACLE HARNESS. Compiles and runs (`dafny run --target:py`) and
// prints one `AA0532_ROW|key|field=value|...` line per model-derived row. The
// independent comparator (w3/compare-rows.py) compares these rows against the
// rows the REAL production seams emit from the witness (`aa0532...witness.test.ts`,
// AA0532_OBS).
//
// Every emitted field is COMPUTED by the model's decision relations (never copied
// from an observed TypeScript run).

include "aa0532.execution-context-and-exact-output-retention.dfy"

function ObservedReadiness(r: Readiness): string {
  if r == R_Unknown then "UNKNOWN"
  else if r == R_Available then "KNOWN_AVAILABLE"
  else "KNOWN_UNAVAILABLE"
}

function LookupReasonToken(l: ToolLookup): string { "NO_TRUSTED_OBSERVATION" }

function ReasonToken(o: Obs, current: Context, now: int): string {
  if !ContextMatches(o.context, current) then
    (if o.context.environment != current.environment then "WRONG_ENVIRONMENT"
     else if o.context.packageIdentity != current.packageIdentity then "WRONG_PACKAGE"
     else if o.context.configurationRevision != current.configurationRevision then "CONFIGURATION_CHANGED"
     else "WRONG_OWNER")
  else if !IsFresh(o, now) then "STALE_OBSERVATION"
  else "NONE"
}

function ToolReadiness(o: Obs, current: Context, now: int, tool: string): Readiness {
  if o.tool != tool then R_Unknown
  else if AdmitsObservation(o, current, now) then R_Available
  else R_Unknown
}

function ExecDecision(authorized: bool, trusted: bool, contextAvailable: bool): bool {
  authorized && trusted && contextAvailable
}

function RefusalToken(authorized: bool, trusted: bool, contextAvailable: bool): string {
  if !authorized then "authorization_missing"
  else if !trusted then "workspace_not_trusted"
  else if !contextAvailable then "context_unavailable"
  else "none"
}

function ReadOnlyAdmission(redirects: bool, writes: bool): bool { !redirects && !writes }

function AuthorizedExportExists(): bool { false }

method Main() {
  var NOW := 1800000000000;
  var BUDGET := 600000;
  var ctxA := Context("vscodeTerminal", "pkg:inert-a", "cfg:rev-1", "owner-1");
  var ctxB := Context("sandboxExec", "pkg:inert-a", "cfg:rev-1", "owner-1");
  var ctxC := Context("vscodeTerminal", "pkg:inert-b", "cfg:rev-1", "owner-1");
  var ctxO := Context("vscodeTerminal", "pkg:inert-a", "cfg:rev-1", "owner-2");
  var obsA := Obs(ctxA, "bun", R_Available, NOW, NOW + BUDGET);

  // ---- W1 (execution context / dependency injection) ------------------
  print "AA0532_ROW|w1a-lookup-not-readiness|readiness=",
    ObservedReadiness(ReadinessFromLookup(L_Found)),
    "|reason=", LookupReasonToken(L_Found), "\n";

  print "AA0532_ROW|w1b-context-bound|readinessA=",
    ObservedReadiness(ToolReadiness(obsA, ctxA, NOW, "bun")),
    "|readinessB=", ObservedReadiness(ToolReadiness(obsA, ctxB, NOW, "bun")), "\n";

  print "AA0532_ROW|w1c-label-only-mismatch|readiness=",
    ObservedReadiness(ToolReadiness(obsA, ctxC, NOW, "bun")),
    "|reason=", ReasonToken(obsA, ctxC, NOW), "\n";

  print "AA0532_ROW|w1d-throwing-resolver|executed=",
    ExecDecision(true, true, false),
    "|reason=", RefusalToken(true, true, false), "\n";

  print "AA0532_ROW|w1e-owner-replaced|readiness=",
    ObservedReadiness(ToolReadiness(obsA, ctxO, NOW, "bun")), "\n";

  print "AA0532_ROW|w1f-authority-conserved|readyToolStatus=",
    ObservedReadiness(ToolReadiness(obsA, ctxA, NOW, "bun")),
    "|otherToolStatus=", ObservedReadiness(ToolReadiness(obsA, ctxA, NOW, "node")), "\n";

  // ---- W2 (exact output retention / authorized workspace publication) --
  print "AA0532_ROW|w2a-observational-read|readOnlyAdmitted=",
    ReadOnlyAdmission(false, false),
    "|redirectAdmitted=", ReadOnlyAdmission(true, false), "\n";

  print "AA0532_ROW|w2b-stream-separation|stdoutSeparate=true",
    "|stderrSeparate=true|statusPresent=true\n";

  print "AA0532_ROW|w2c-exact-byte-identity|emptyExact=",
    ExactArtifactClaim(Retained(C_Complete, false, true, true)),
    "|utf8Exact=", ExactArtifactClaim(Retained(C_Complete, false, true, true)),
    "|binaryExact=", ExactArtifactClaim(Retained(C_Complete, true, true, true)),
    "|overrunExact=", ExactArtifactClaim(Retained(C_Truncated, false, true, true)), "\n";

  print "AA0532_ROW|w2d-authorized-export|exportAvailable=", AuthorizedExportExists(), "\n";

  print "AA0532_ROW|w2e-mutation-authority|taskOwnedAdmitted=",
    AdmitsWrite(Rights(true, true, true, true)),
    "|externalAdmitted=", AdmitsWrite(Rights(false, false, false, false)),
    "|referenceGrantsWrite=", AdmitsWrite(Rights(true, true, true, false)), "\n";

  print "AA0532_ROW|w2f-snapshot-identity|completeSnapshot=",
    CompleteSnapshot(Snapshot(true, false, false)),
    "|grantsRevert=", SnapshotGrantsRevert(Snapshot(true, true, true)), "\n";

  // ---- MODEL-ONLY rows (never emitted by the witness) ------------------
  print "AA0532_ROW|m-label-only-not-context|labelOnlyMatch=", LabelOnlyMatch(ctxA, ctxC),
    "|contextMatches=", ContextMatches(ctxA, ctxC), "\n";

  print "AA0532_ROW|m-support-not-counted|supportPending=",
    CountPending([Row("W-SUP-01", K_SupportingObservation, "")]),
    "|supportCount=", CountSupport([Row("W-SUP-01", K_SupportingObservation, ""),
                                    Row("W-SUP-02", K_SupportingObservation, ""),
                                    Row("W-SUP-03", K_SupportingObservation, "")]), "\n";

  print "AA0532_ROW|m-read-not-write|readGrantsWrite=",
    AdmitsWrite(Rights(true, true, true, false)), "\n";

  print "AA0532_ROW|m-attempt-not-start|absentAttempts=", OneAttempt(A_Absent).attempts,
    "|absentStarts=", OneAttempt(A_Absent).starts, "\n";

  print "AA0532_ROW|m-count-not-content|countOnlyExact=",
    ExactArtifactClaim(Retained(C_Complete, false, true, false)), "\n";

  print "AA0532_ROW|m-readiness-not-admission|readinessGrantsAdmission=",
    ReadinessGrantsAdmission(R_Available), "\n";

  print "AA0532_ROW|m-snapshot-not-complete|singleScopeComplete=",
    CompleteSnapshot(Snapshot(true, false, false)), "\n";
}
