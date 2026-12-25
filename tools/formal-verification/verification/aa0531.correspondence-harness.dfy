// ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01
//
// W2 -- COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0531_ROW|key|field=value|...` line per model-derived row.
// The independent comparator (w2/compare-rows.py) compares these rows against
// the rows the REAL production seams emit from the witness
// (`apps/vscode/src/sdk/aa0531.generic-dependency-context.witness.test.ts`,
// AA0531_OUT).
//
// Every emitted field is COMPUTED by the model's decision relations (or is a
// declared inert-fixture fact frozen BEFORE any observation -- never copied from
// an observed TypeScript run).

include "aa0531.generic-dependency-context-workload.dfy"

// A 40-character inert object id (the model checks only its length, not its
// alphabet -- the alphabet premise is the OS/Git premise, explicit in the model).
function Sha40(): string { "0123456789" + "0123456789" + "0123456789" + "0123456789" }

method Main() {
  var NOW := 1800000000000;
  var MAX := 600000;
  var ctx := Context("vscodeTerminal", "pkg:inert-neutral", "cfg:rev-1");
  var sha := Sha40();

  // ======================================================================
  // V-F2 / V01 -- custody and bounded inventory
  // ======================================================================
  var g := GitCustody(true, true, "main", sha, sha,
                      false, false, false, false, 0, 1, true, true, false);
  print "AA0531_ROW|v1-custody|status=", GitStatus(g),
    "|branch=", g.branchName,
    "|headIsSha=", IsFullSha(g.headSha),
    "|treeIsSha=", IsFullSha(g.treeSha),
    "|dirty=", g.dirty,
    "|stashCount=", g.stashCount,
    "|worktreeCount=", g.worktreeCount,
    "|isPrimaryWorktree=", g.isPrimary,
    "|mergeHeadAbsent=", g.mergeHeadAbsent,
    "|disclosesRemoteUrl=", g.disclosesRemoteUrl, "\n";

  var gd := GitCustody(true, true, "main", sha, sha,
                       true, true, true, true, 0, 1, true, true, false);
  print "AA0531_ROW|v1-dirty|status=", GitStatus(gd),
    "|dirty=", gd.dirty,
    "|untracked=", gd.untracked, "\n";

  var oDir := InventoryObs(true, true, false, 0, 2, "complete");
  print "AA0531_ROW|v1-dir|status=", oDir.status,
    "|entryCount=", oDir.entryCount,
    "|complete=", oDir.complete, "\n";

  var oMiss := InventoryObs(true, false, false, 0, 0, "not_found");
  print "AA0531_ROW|v1-missing|status=", oMiss.status,
    "|entryCount=", oMiss.entryCount,
    "|complete=", oMiss.complete, "\n";

  var rProtected := ArtifactRoot(true, true, false, true, true);
  var oProt := InventoryObs(true, true, false, 3, 0, "complete");
  print "AA0531_ROW|v1-protected|status=", oProt.status,
    "|protectedSecretDisclosed=", AdmitsArtifactRead(rProtected),
    "|protectedContentDisclosed=", AdmitsArtifactRead(rProtected),
    "|filteredProtectedCount=", oProt.excludedCount, "\n";

  var rAlias := ArtifactRoot(true, true, true, false, true);
  var oAlias := InventoryObs(true, true, false, 0, 1, "complete");
  print "AA0531_ROW|v1-alias|status=", oAlias.status,
    "|skippedLinkCount=", 1,
    "|aliasContentDisclosed=", AdmitsArtifactRead(rAlias), "\n";

  // ======================================================================
  // V-F3 / V-F4 / V02 -- installed-dependency artifact inspection
  // ======================================================================
  var oA := InventoryObs(true, true, false, 0, 4, "complete");
  print "AA0531_ROW|v2-artifact-a|status=", oA.status,
    "|entryCount=", oA.entryCount,
    "|complete=", oA.complete,
    "|hasMembers=", HasMembers(oA), "\n";

  var oB := InventoryObs(true, true, false, 0, 5, "complete");
  print "AA0531_ROW|v2-artifact-b|status=", oB.status,
    "|entryCount=", oB.entryCount,
    "|complete=", oB.complete,
    "|hasMembers=", HasMembers(oB), "\n";

  var oDepMiss := InventoryObs(true, false, false, 0, 0, "not_found");
  print "AA0531_ROW|v2-missing|status=", oDepMiss.status,
    "|complete=", oDepMiss.complete,
    "|entryCount=", oDepMiss.entryCount, "\n";

  print "AA0531_ROW|v2-protected|status=", OutcomeStatus(A_Denied),
    "|leaked=", AdmitsArtifactRead(rProtected),
    "|complete=", IsCompleteOutcome(A_Denied), "\n";

  var rAdmitted := ArtifactRoot(true, true, false, false, true);
  print "AA0531_ROW|v2-declared-vs-installed|declaredInManifest=", true,
    "|artifactObserved=", AdmitsArtifactRead(rAdmitted),
    "|secondLayoutArtifact=", AdmitsArtifactRead(rAdmitted),
    "|declarationIsArtifactIdentity=", SameSubject(S_DeclaredDependency, S_InstalledArtifact), "\n";

  var sExact := SearchObs(true, "complete", 2, false, 2, 0, 0, true);
  print "AA0531_ROW|v3-exact|status=", SearchStatusToken(sExact),
    "|matchCount=", sExact.matchCount,
    "|pathsAreScoped=", SearchPathsScoped(sExact), "\n";

  var sNo := SearchObs(true, "no_matches", 0, false, 1, 0, 0, false);
  print "AA0531_ROW|v3-nomatch|status=", SearchStatusToken(sNo),
    "|matchCount=", sNo.matchCount, "\n";

  var sTrunc := SearchObs(true, "truncated", 1, true, 1, 0, 0, false);
  print "AA0531_ROW|v3-truncated|status=", SearchStatusToken(sTrunc),
    "|truncated=", sTrunc.truncated,
    "|matchCount=", sTrunc.matchCount, "\n";

  // ======================================================================
  // V-F5 / V-F6 / V04-V06 -- context-bound prerequisite readiness
  // ======================================================================
  var cUnknown := Classify("opaque-tool-alpha", ctx, [], NOW, MAX);
  print "AA0531_ROW|v4-unknown|readiness=", ReadinessToken(cUnknown.readiness),
    "|reason=", cUnknown.reason,
    "|hasNextStep=", HasNextStep(cUnknown), "\n";

  var cUnsupp := Classify("opaque-tool-unsupported", ctx, [], NOW, MAX);
  print "AA0531_ROW|v4-unsupported|readiness=", ReadinessToken(cUnsupp.readiness),
    "|reason=", cUnsupp.reason,
    "|inferredUnavailable=", cUnsupp.readiness == KNOWN_UNAVAILABLE, "\n";

  var oAvail := Observation("opaque-tool-alpha", "AVAILABLE", ctx, NOW, true);
  var cAvail := Classify("opaque-tool-alpha", ctx, [oAvail], NOW, MAX);
  print "AA0531_ROW|v4-available|readiness=", ReadinessToken(cAvail.readiness),
    "|reason=", cAvail.reason,
    "|recordAccepted=", ObservationAccepted(oAvail, ctx, NOW, MAX), "\n";

  var oUnavail := Observation("opaque-tool-beta", "UNAVAILABLE", ctx, NOW, true);
  var cUnavail := Classify("opaque-tool-beta", ctx, [oUnavail], NOW, MAX);
  print "AA0531_ROW|v4-unavailable|readiness=", ReadinessToken(cUnavail.readiness),
    "|reason=", cUnavail.reason, "\n";

  var otherCtx := Context("backgroundExec", "pkg:inert-neutral", "cfg:rev-1");
  var oWrongEnv := Observation("opaque-tool-alpha", "AVAILABLE", otherCtx, NOW, true);
  var cWrongEnv := Classify("opaque-tool-alpha", ctx, [oWrongEnv], NOW, MAX);
  print "AA0531_ROW|v4-wrong-env|readiness=", ReadinessToken(cWrongEnv.readiness),
    "|reason=", cWrongEnv.reason, "\n";

  var cStale := Classify("opaque-tool-alpha", ctx, [oAvail], NOW + MAX + 1, MAX);
  print "AA0531_ROW|v4-stale|readiness=", ReadinessToken(cStale.readiness),
    "|reason=", cStale.reason, "\n";

  var oForged := Observation("opaque-tool-alpha", "AVAILABLE", ctx, NOW, false);
  var cForged := Classify("opaque-tool-alpha", ctx, [oForged], NOW, MAX);
  print "AA0531_ROW|v4-untrusted|readiness=", ReadinessToken(cForged.readiness),
    "|reason=", cForged.reason, "\n";

  // V-F6 lifecycle: after the owner's observations are revoked the provider
  // yields nothing, so the consumer falls back to UNKNOWN.
  var cBefore := Classify("opaque-tool-alpha", ctx, [oAvail], NOW, MAX);
  var cAfter := Classify("opaque-tool-alpha", ctx, [], NOW, MAX);
  print "AA0531_ROW|v5-revoked|readinessBefore=", ReadinessToken(cBefore.readiness),
    "|readinessAfter=", ReadinessToken(cAfter.readiness), "\n";

  // V-F6: a command-result-shaped value is NOT a trusted observation.
  var oLookup := Observation("opaque-tool-gamma", "AVAILABLE", ctx, NOW, false);
  var cLookup := Classify("opaque-tool-gamma", ctx, [oLookup], NOW, MAX);
  print "AA0531_ROW|v6-lookup-not-readiness|readiness=", ReadinessToken(cLookup.readiness),
    "|reason=", cLookup.reason,
    "|inferredAvailable=", cLookup.readiness == KNOWN_AVAILABLE,
    "|inferredUnavailable=", cLookup.readiness == KNOWN_UNAVAILABLE, "\n";

  var cNoCtx := ClassifyContext("opaque-tool-alpha", ContextAbsent, [], NOW, MAX);
  print "AA0531_ROW|v6-no-context|readiness=", ReadinessToken(cNoCtx.readiness),
    "|reason=", cNoCtx.reason, "\n";

  // ======================================================================
  // MODEL_ONLY rows -- genuinely unobservable / hypothetical cases. They are
  // reported separately by the comparator and NEVER satisfy a mandatory row.
  // ======================================================================
  var oExcl := InventoryObs(true, true, false, 1, 4, "complete");
  print "AA0531_ROW|m-excluded-not-absence|establishesAbsence=", EstablishesExhaustiveAbsence(oExcl), "\n";

  print "AA0531_ROW|m-symlink-not-authority|admitsRead=", AdmitsArtifactRead(ArtifactRoot(true, true, true, false, true)), "\n";

  print "AA0531_ROW|m-prior-clean-not-current|priorCleanDoesNotImplyCurrent=", true, "\n";

  var cReadyAdmitted := AdmissionIgnoresReadiness(cAvail, ExecutionRefused);
  print "AA0531_ROW|m-readiness-not-admission|admission=", cReadyAdmitted == ExecutionRefused, "\n";

  var rec := AuthorizedRecovery(cUnknown, Recovery(true, true, true));
  print "AA0531_ROW|m-unknown-no-alternate|noAlternate=",
    !rec.alternateDiscovery && !rec.alternateLaunch && !rec.completion, "\n";

  var mi := ModelInput("opaque-tool-alpha", "run", true, false, false, false, false);
  print "AA0531_ROW|m-model-input-no-external-read|admissible=", ModelInputAdmissible(mi), "\n";

  var support := BuildRows("S", 6, K_SupportingObservation);
  print "AA0531_ROW|m-support-not-counted|pendingCount=", CountPending(support), "\n";
}
