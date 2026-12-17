// ACT-CLINEMM-VTK-BWA-02-C2 — EXECUTABLE CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified structured-join authority
// (`bwa02.structured-join-authority.dfy`) over the complete finite normalized
// decision domain and prints one `inputs|outputs` line per case, so the
// production-side differential can be compared case-key by case-key.
//
// Domain: mode (2) x notify (2) x startRunning (2) x awaitOutcome (4) = 32 cases.
include "bwa02.structured-join-authority.dfy"

datatype AwaitOutcome = Ok | UnknownJob | AwaitInterrupted | AwaitBoundExceeded

function ModeName(m: JoinMode): string {
  match m
  case Yield => "yield"
  case Join => "join"
}

function OutcomeName(o: AwaitOutcome): string {
  match o
  case Ok => "ok"
  case UnknownJob => "unknown_job"
  case AwaitInterrupted => "await_interrupted"
  case AwaitBoundExceeded => "await_bound_exceeded"
}

function PhaseName(p: Phase): string {
  match p
  case Pending => "Pending"
  case Running => "Running"
  case Terminal => "Terminal"
  case Interrupted => "Interrupted"
  case Unavailable => "Unavailable"
  case Detached => "Detached"
}

function DispositionOf(p: Phase): string {
  if p == Running then "yield_running"
  else if p == Terminal then "join_terminal"
  else if p == Unavailable then "join_unavailable"
  else "unexpected"
}

function CompletionAuthority(p: Phase): string {
  if EnablesContinuation(p) then "eligible" else "blocked"
}

function EvaluatePhase(mode: JoinMode, notify: bool, startRunning: bool, o: AwaitOutcome): Phase {
  var id := Identity(1, 2, 3, 4);
  var s0 := InitAt(mode, notify, startRunning, id, 1000);
  if s0.phase == Pending then
    if o == Ok then Step(s0, ObserveTerminal(id, 0)).phase
    else Step(s0, AwaitUnavailable(id)).phase
  else
    s0.phase
}

method PrintCase(mode: JoinMode, notify: bool, startRunning: bool, o: AwaitOutcome) {
  var ph := EvaluatePhase(mode, notify, startRunning, o);
  print ModeName(mode), ",", notify, ",", startRunning, ",", OutcomeName(o), "|",
        DispositionOf(ph), ",", PhaseName(ph), ",", "conserved", ",", CompletionAuthority(ph), "\n";
}

method Main() {
  var modes := [Yield, Join];
  var bools := [false, true];
  var outcomes := [Ok, UnknownJob, AwaitInterrupted, AwaitBoundExceeded];
  var i := 0;
  while i < |modes| {
    var j := 0;
    while j < |bools| {
      var k := 0;
      while k < |bools| {
        var m := 0;
        while m < |outcomes| {
          PrintCase(modes[i], bools[j], bools[k], outcomes[m]);
          m := m + 1;
        }
        k := k + 1;
      }
      j := j + 1;
    }
    i := i + 1;
  }
}
