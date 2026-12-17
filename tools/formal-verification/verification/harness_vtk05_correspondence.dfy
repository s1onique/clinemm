// ACT-CLINEMM-VTK-05-C4 — EXECUTABLE CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified containment authority in
// `vtk05.background-delivery-authority.dfy` over a finite domain and prints one
// line per case in the incumbent `inputs|outputs` form, so the production-side
// driver can be compared case-key by case-key.
//
// The functions it executes (`RunScenario`, `ResolveContainment`,
// `SettleObservation`, `CompletionEligible`) are the SAME functions the
// containment lemmas constrain — the executed reference is therefore the
// verified reference, not a second model.
//
// Run with:
//   dafny run --no-verify tools/formal-verification/verification/harness_vtk05_correspondence.dfy

include "vtk05.background-delivery-authority.dfy"

/** Execute ONE case and emit its correspondence line. */
method PrintCase(rec: PgidRecording, ev: RecoveryEvidence, settle: bool) {
  var j := ScenarioJob();
  var (c, v) := RunScenario(rec, settle, ev);
  var containment := if j in c.pending then "unresolved" else "resolved";
  var observation := if j in c.observationsSettled then "settled" else "outstanding";
  var completion := if CompletionEligible(c, j) then "eligible" else "blocked";
  var retirements := |c.retirements|;
  print PgidRecordingName(rec), ",", EvidencePgid(ev), ",", settle, "|",
        containment, ",", observation, ",", VerdictName(v), ",", completion, ",", retirements, "\n";
}

method Main() {
  var recordings := [PgidRecorded(4242), PgidAbsent];
  var evidences := [NoEvidence, EvidenceOf(4242), EvidenceOf(4243)];
  var settlements := [false, true];
  var i := 0;
  while i < |recordings| {
    var k := 0;
    while k < |evidences| {
      var m := 0;
      while m < |settlements| {
        PrintCase(recordings[i], evidences[k], settlements[m]);
        m := m + 1;
      }
      k := k + 1;
    }
    i := i + 1;
  }
}

