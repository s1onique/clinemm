// ACT-CLINEMM-HAA-04-04 — EXECUTABLE CROSS-CHECK HARNESS (compaction
// economics composition). Proves nothing. Executes the VERIFIED K1..K5
// decisions over a fixed deterministic grid and prints canonical rows so the
// TS cross-check can compare them against the REAL production facts.
//
// Translate:
//   dafny translate js --include-runtime haa0404.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0404.compaction-economics-composition.dfy"

method PrintJoin(j: DecisionJoin) {
  match j
  case DecisionUnjoined => print "unjoined";
  case DecisionJoined(_) => print "joined";
  case DecisionAmbiguous => print "ambiguous";
}

method PrintStage(s: StageEdge) {
  match s.status
  case EExact => { print "exact:"; print s.delta; }
  case EUnknown => print "unknown";
  case EIncompatible => print "incompatible";
}

method PrintRollup(r: RollupOutcome) {
  match r
  case Exact(t) => { print "exact:"; print t; }
  case Partial(_) => print "partial";
  case ConflictOutcome => print "conflict";
}

method PrintBool(b: bool) {
  if b { print "1"; } else { print "0"; }
}

method JoinRow(id: string, target: IdentityFact, recs: seq<CompactionDecisionRecord>) {
  print "K1|"; print id; print "|";
  PrintJoin(JoinDecision(target, recs));
  print "\n";
}

method DeltaRow(id: string, a: EstimateObservation, b: EstimateObservation) {
  print "K2|"; print id; print "|";
  PrintStage(CompositeDelta(a, b));
  print "\n";
}

method LifecycleRow(id: string, events: seq<LifecycleEvent>) {
  var s := Replay(LifecycleState(false, false, false, false), events);
  print "K3|"; print id; print "|installed="; PrintBool(s.installed);
  print "|initiated="; PrintBool(s.initiated);
  print "|failed="; PrintBool(s.failed);
  print "\n";
}

method ChargeRow(id: string, recs: seq<AttemptRec>, complete: bool) {
  print "K4|"; print id; print "|";
  PrintRollup(ObservedCharge(recs, complete));
  print "\n";
}

method CompactRow(id: string, inputTokens: nat, triggerTokens: nat) {
  print "K5|"; print id; print "|";
  PrintBool(ShouldCompact(inputTokens, triggerTokens));
  print "\n";
}

method Main() {
  // ---- K1: identity ------------------------------------------------------
  // prep-a with ONE eligible decision -> joined.
  JoinRow("unique",
    IdentityEstablished("prep-a"),
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)]);
  // ABSENT preparation -> unjoined (fail-closed).
  JoinRow("absent",
    IdentityAbsent,
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)]);
  // FOREIGN preparation -> unjoined.
  JoinRow("foreign",
    IdentityEstablished("prep-x"),
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)]);
  // TWO eligible decisions for ONE preparation -> ambiguous (re-compaction).
  JoinRow("ambiguous",
    IdentityEstablished("prep-a"),
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true),
     CompactionDecisionRecord(IdentityEstablished("d2"), IdentityEstablished("prep-a"), 1, true, true)]);
  // EMPTY population -> unjoined.
  JoinRow("empty", IdentityEstablished("prep-a"), []);

  // ---- K2: signed composite delta ---------------------------------------
  var p := EstimateProvenance("tokens-estimate", "estimateRequestInputTokens", "AGENT_MODEL_REQUEST_FINAL_PROJECTION", IdentityEstablished("prep-a"));
  var q := EstimateProvenance("tokens-estimate", "estimateRequestInputTokens", "AGENT_MODEL_REQUEST_FINAL_PROJECTION", IdentityEstablished("prep-b"));
  DeltaRow("shrink", EstimatePresent(1000, p), EstimatePresent(700, p));
  DeltaRow("growth", EstimatePresent(100, p), EstimatePresent(140, p));
  DeltaRow("equal", EstimatePresent(500, p), EstimatePresent(500, p));
  DeltaRow("missing-a", EstimateAbsent, EstimatePresent(700, p));
  DeltaRow("missing-b", EstimatePresent(1000, p), EstimateAbsent);
  DeltaRow("missing-both", EstimateAbsent, EstimateAbsent);
  DeltaRow("scope-mismatch", EstimatePresent(1000, p), EstimatePresent(700, q));

  // ---- K3: lifecycle -----------------------------------------------------
  LifecycleRow("check-true", [EligibilityChecked(true)]);
  LifecycleRow("check-false", [EligibilityChecked(false)]);
  LifecycleRow("initiated-failed", [EligibilityChecked(true), WorkInitiated, InstallationRecorded(InstallFailed)]);
  LifecycleRow("initiated-installed", [EligibilityChecked(true), WorkInitiated, InstallationRecorded(InstallInstalled)]);
  LifecycleRow("install-without-init", [InstallationRecorded(InstallInstalled)]);
  LifecycleRow("initiated-cancelled", [WorkInitiated, InstallationRecorded(InstallCancelled)]);

  // ---- K4: observed charge (incumbent E5 rollup) -------------------------
  ChargeRow("exact",
    [AttemptRec(1, 1, 100), AttemptRec(2, 2, 50)], true);
  ChargeRow("partial",
    [AttemptRec(1, 1, 100), AttemptRec(2, 2, 50)], false);
  ChargeRow("conflict",
    [AttemptRec(1, 1, 100), AttemptRec(2, 1, 200)], true);
  ChargeRow("known-zero",
    [AttemptRec(1, 1, 0), AttemptRec(2, 2, 0)], true);

  // ---- K5: eligibility policy -------------------------------------------
  CompactRow("below", 1000, 1800);
  CompactRow("above", 1900, 1800);
  CompactRow("boundary", 1800, 1800);
  CompactRow("zero", 0, 0);
}
