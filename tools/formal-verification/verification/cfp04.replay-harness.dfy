// ACT-CLINEMM-VTK-CFP-04 — EXECUTABLE REPLAY / CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified kernel's own transitions
// (`StepPrefix`, `ReplayPrefix`, `EventTrace`, `ApplyEventAuthorities`) over the
// CFP-04 schedule witness, so the recorded production-shaped outcomes are
// observed as PRODUCED values, not as equalities assigned by a test.
//
// Translation route (verification ENABLED, no --no-verify):
//   dafny translate js tools/formal-verification/verification/cfp04.replay-harness.dfy \
//     -o <clean-disposable-dir>/cfp04witness
//   bun <clean-disposable-dir>/cfp04witness.js
//
// `Main` asserts NOTHING; the runner compares the emitted rows against the
// frozen expected rows (and an intentionally wrong expectation control).
include "cfp02.compaction-fact-conservation.dfy"

function RefusalReasonNameCfp04(r: RefusalReason): string {
  match r
  case Cancelled => "Refused(Cancelled)"
  case PersistenceFailed => "Refused(PersistenceFailed)"
  case StaleState => "Refused(StaleState)"
}

function OutcomeNameCfp04(o: Outcome): string {
  match o
  case Committed => "Committed"
  case Refused(reason) => RefusalReasonNameCfp04(reason)
}

method Main() {
  var s0 := Cfp04InitialState();
  var s1 := ApplyEventState(s0, AppendTranscript(Cfp04MsgC()));
  var r1 := StepPrefix(s1, Cfp04PrefixCandidate(), false);
  print "Q02A_PREFIX|outcome=", OutcomeNameCfp04(r1.outcome),
        "|authority_same=", r1.state.authority == s1.authority,
        "|transcript_len=", |r1.state.transcript|, "\n";

  var s3 := ApplyEventState(r1.state, AppendTranscript(Cfp04MsgD()));
  var r2 := StepPrefix(s3, Cfp04SuccessorCandidate(), false);
  print "Q01B_SUCCESSOR|outcome=", OutcomeNameCfp04(r2.outcome),
        "|transcript_len=", |r2.state.transcript|, "\n";

  var s4 := r2.state;
  var r3 := StepPrefix(s4, Cfp04StaleCandidate(), false);
  print "Q01A_STALE|outcome=", OutcomeNameCfp04(r3.outcome),
        "|state_unchanged=", r3.state == s4, "\n";

  var r4 := StepPrefix(s4, Cfp04SuccessorCandidate(), true);
  print "Q03A_CANCELLED|outcome=", OutcomeNameCfp04(r4.outcome),
        "|state_unchanged=", r4.state == s4, "\n";

  var r5 := StepPrefix(s4, Cfp04UnprojectableCandidate(), false);
  print "Q02B_INVALID_PREFIX|outcome=", OutcomeNameCfp04(r5.outcome),
        "|state_unchanged=", r5.state == s4, "\n";

  var r6 := StepPrefix(s4, Cfp04UnscopedCandidate(), false);
  print "UNSCOPED|outcome=", OutcomeNameCfp04(r6.outcome),
        "|state_unchanged=", r6.state == s4, "\n";

  var r7 := StepPrefix(s4, Cfp04FinalCandidate(), false);
  print "Q05_FINAL|outcome=", OutcomeNameCfp04(r7.outcome),
        "|authority_same=", r7.state.authority == s0.authority,
        "|transcript_len=", |r7.state.transcript|, "\n";

  var rep := ReplayPrefix(s0, Cfp04Schedule());
  print "REPLAY|authority_equals_event_replay=",
        rep.authority == ApplyEventAuthorities(s0.authority, EventTrace(Cfp04Schedule())),
        "|event_count=", |EventTrace(Cfp04Schedule())|,
        "|transcript_len=", |rep.transcript|, "\n";
}
