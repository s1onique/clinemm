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

// ACT-CLINEMM-VTK-BWA-02-C3 (U02) BOUNDED PROJECTION CORRECTION.
//
// The C2 projection printed `yield_running`/`Running` for EVERY non-admitted
// case, which wrongly claimed a running envelope for a fast-terminal start
// (`startRunning == false`, where the join branch is not entered and the
// incumbent path returns the terminal output). The clock of fields is now:
//
//   field 0  path_class   : join_terminal | join_unavailable |
//                           incumbent_fast_terminal | incumbent_detached |
//                           incumbent_yield_running
//   field 1  phase_class  : Terminal | Unavailable | Incumbent
//                           (Running is projected to the neutral "Incumbent";
//                            not a claim of a running envelope)
//   field 2  settled      : the model predicate `IsSettled(phase)` (replaces the
//                           literal `conserved`, which measured nothing)
//   field 3  local_continuation : the model predicate `EnablesContinuation(phase)`
//                           (LOCAL continuation eligibility — NOT runtime
//                            completion eligibility)
//
// The domain is UNCHANGED: mode (2) x notify (2) x startRunning (2) x
// awaitOutcome (4) = 32 keys.

function PathClassOf(notify: bool, startRunning: bool, p: Phase): string {
  if p == Terminal then "join_terminal"
  else if p == Unavailable then "join_unavailable"
  else if !startRunning then "incumbent_fast_terminal"
  else if notify then "incumbent_detached"
  else "incumbent_yield_running"
}

function PhaseClassOf(p: Phase): string {
  if p == Terminal then "Terminal"
  else if p == Unavailable then "Unavailable"
  else "Incumbent"
}

function SettledOf(p: Phase): string {
  if IsSettled(p) then "settled" else "unsettled"
}

function LocalContinuationOf(p: Phase): string {
  if EnablesContinuation(p) then "enabled" else "blocked"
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
        PathClassOf(notify, startRunning, ph), ",", PhaseClassOf(ph), ",", SettledOf(ph), ",", LocalContinuationOf(ph), "\n";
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
