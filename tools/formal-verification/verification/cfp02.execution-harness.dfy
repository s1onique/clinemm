// ACT-CLINEMM-VTK-CFP-02 — EXECUTABLE POSITIVE WITNESS HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified kernel's own transition
// (`Step`, `C`, `ExampleState`, `ExampleCandidate`) so the positive witness is
// observed as a produced outcome, not as an equality assigned by a test.
//
// Run with:
//   dafny run --no-verify tools/formal-verification/verification/cfp02.execution-harness.dfy

include "cfp02.compaction-fact-conservation.dfy"

function RefusalReasonName(r: RefusalReason): string {
  match r
  case Cancelled => "Refused(Cancelled)"
  case PersistenceFailed => "Refused(PersistenceFailed)"
  case StaleState => "Refused(StaleState)"
}

function OutcomeName(o: Outcome): string {
  match o
  case Committed => "Committed"
  case Refused(reason) => RefusalReasonName(reason)
}

method Main() {
  var s := ExampleState();
  var c := ExampleCandidate();
  var r := Step(s, c, false);
  print "WITNESS|outcome=", OutcomeName(r.outcome),
        "|authority_count=", |r.state.authority|,
        "|authority_same=", r.state.authority == s.authority,
        "|transcript_same=", r.state.transcript == s.transcript,
        "|narrative_changed=", r.state.narrative != s.narrative,
        "|boundary_changed=", r.state.boundary != s.boundary,
        "|carry_forward_before=", |C(s)|,
        "|carry_forward_after=", |C(r.state)|,
        "\n";
  var stale := c.(boundary := Boundary(1, 9, "session-example-1", 3, ExampleTranscript(), "noted"));
  var r2 := Step(s, stale, false);
  print "STALE|outcome=", OutcomeName(r2.outcome),
        "|state_unchanged=", r2.state == s,
        "|authority_same=", r2.state.authority == s.authority,
        "\n";
  var cancelled := Step(s, c, true);
  print "CANCELLED|outcome=", OutcomeName(cancelled.outcome),
        "|state_unchanged=", cancelled.state == s,
        "\n";
}
