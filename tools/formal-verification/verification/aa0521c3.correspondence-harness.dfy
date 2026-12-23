// ACT-CLINEMM-AA-05-21-C3-INTEGRATED-QUALIFICATION-AND-SDK-FRESHNESS-01
//
// W2 — EXECUTABLE CORRESPONDENCE ORACLE for the Q1-Q8 integrated-readiness
// model. Every expected value is COMPUTED from the verified model contract
// (aa0521c3.integrated-readiness.dfy + the frozen aa0521c1 predecessor).
// Nothing is copied from an observed production row.
//
//   AA0521C3_ROW        — required correspondence keys (compared 1:1)
//   AA0521C3_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
//
// Verification of this harness is relative to the model specification inside
// it: the compiled oracle plus the comparator are correspondence evidence about
// the Dafny contract, NOT proof that any external observation is true.
include "aa0521c3.integrated-readiness.dfy"

function B2S(b: bool): string {
  if b then "true" else "false"
}

method Main() {
  // --------------------------------------------------------------- Q1 / Q2
  var ready := ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-sha", "dist-sha"),
    Imported,
    Toolchain("4.11.0", "4.11.0"),
    true);
  print "AA0521C3_ROW|q1-readiness-established",
    "|bound=", B2S(Bound(ready.artifact)),
    "|imported=", B2S(ready.importState == Imported),
    "|toolchain=", B2S(ToolchainMatch(ready.toolchain)),
    "|establishes=", B2S(EstablishesReadiness(ready)), "\n";

  var stale := ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-expected-sha", "dist-observed-sha"),
    Imported,
    Toolchain("4.11.0", "4.11.0"),
    true);
  print "AA0521C3_ROW|q2-stale-artifact-not-ready",
    "|bound=", B2S(Bound(stale.artifact)),
    "|establishes=", B2S(EstablishesReadiness(stale)), "\n";

  // --------------------------------------------------------------- Q3
  var complete := AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopePass, "head-1")],
    "head-1", true, true);
  print "AA0521C3_ROW|q3-complete-outcome-success",
    "|success=", B2S(SourceAdmissionSuccess(complete)), "\n";

  var timeout := AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopeTimeout, "head-1")],
    "head-1", true, true);
  print "AA0521C3_ROW|q3-timeout-not-promoted",
    "|success=", B2S(SourceAdmissionSuccess(timeout)), "\n";

  var partial := AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1")],
    "head-1", false, true);
  print "AA0521C3_ROW|q3-partial-transcript-not-promoted",
    "|success=", B2S(SourceAdmissionSuccess(partial)), "\n";

  // --------------------------------------------------------------- Q4
  print "AA0521C3_ROW|q4-independence",
    "|opd_only_ready=", B2S(IntegratedReady(IndependenceFacts(true, false, true))),
    "|diff_only_ready=", B2S(IntegratedReady(IndependenceFacts(false, true, true))),
    "|all_ready=", B2S(IntegratedReady(IndependenceFacts(true, true, true))), "\n";

  // --------------------------------------------------------------- Q5
  print "AA0521C3_ROW|q5-explicit-disable-wins",
    "|admitted=", B2S(AdmittedInspection(ActivationState(Qualified, true, false), FeatureDisabled, Selected, Valid)), "\n";
  print "AA0521C3_ROW|q5-registration-does-not-authorize",
    "|admitted=", B2S(AdmittedInspection(ActivationState(Qualified, true, false), FeatureEnabled, Selected, Revoked)), "\n";
  print "AA0521C3_ROW|q5-admitted-with-authority",
    "|admitted=", B2S(AdmittedInspection(ActivationState(Unqualified, false, true), FeatureEnabled, Selected, Valid)), "\n";

  // --------------------------------------------------------------- Q6
  print "AA0521C3_ROW|q6-material-complete",
    "|material=", B2S(MaterialCompletion(ExecutionFacts(TypedComplete, true, true, true))), "\n";
  print "AA0521C3_ROW|q6-guidance-not-material",
    "|material=", B2S(MaterialCompletion(ExecutionFacts(GuidanceResult, true, true, true))), "\n";
  print "AA0521C3_ROW|q6-no-equality-not-material",
    "|material=", B2S(MaterialCompletion(ExecutionFacts(TypedComplete, true, true, false))), "\n";

  // --------------------------------------------------------------- Q7
  print "AA0521C3_ROW|q7-model-only-not-coverage",
    "|coverage=", Coverage([Row("mw-1", ModelOnlyRow)]), "\n";

  // --------------------------------------------------------------- Q8
  print "AA0521C3_ROW|q8-source-only-not-live",
    "|native=", B2S(SourceOnlySupports(NativeEnforced)),
    "|installed=", B2S(SourceOnlySupports(InstalledArtifactProvenance)),
    "|live=", B2S(SourceOnlySupports(LiveUxImproved)),
    "|source=", B2S(SourceOnlySupports(SourceQualified)), "\n";

  // ------------------------------------------------- MODEL-ONLY witnesses
  print "AA0521C3_MODEL_ONLY|mw-absence-distinct-from-failure",
    "|distinct=", B2S(Absent != Failed), "\n";
  print "AA0521C3_MODEL_ONLY|mw-wrong-subject-not-promoted",
    "|success=", B2S(SourceAdmissionSuccess(AdmissionOutcome(
       [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
        ScopeResult("EXECUTABLE", ScopePass, "head-2")], "head-1", true, true))), "\n";
  print "AA0521C3_MODEL_ONLY|mw-unrun-scope-not-promoted",
    "|success=", B2S(SourceAdmissionSuccess(AdmissionOutcome(
       [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
        ScopeResult("EXECUTABLE", ScopeNotRun, "head-1")], "head-1", true, true))), "\n";
  print "AA0521C3_MODEL_ONLY|mw-occurrence-collapse-loses-row",
    "|remaining=", |[Row("a", ProductionRow), Row("b", ProductionRow)]|, "\n";
}
