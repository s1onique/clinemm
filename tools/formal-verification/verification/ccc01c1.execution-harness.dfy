// ACT-CLINEMM-CCC-01-C1 — EXECUTABLE ANTI-VACUITY HARNESS for the CCC-C1 kernel.
//
// Proves NOTHING beyond its own totality. It EXECUTES the verified kernel's own
// transition functions over concrete bounded fixtures so the emitted rows are
// PRODUCED values (both positive and refusal outcomes reachable), not equalities
// assigned by the runner. The correspondence runner compiles this file with
// verification ENABLED and compares the emitted rows against the REAL
// production pure functions evaluated on the same fixtures.
//
// Translation route:
//   dafny translate js --include-runtime ccc01c1.execution-harness.dfy -o <dir>/ccc01c1witness
//   bun <dir>/ccc01c1witness.js
include "ccc01c1.resume-compaction-continuity.dfy"

function Msg(tag: string, role: Role, value: string): Message {
  Message(MessageId(tag), role, value)
}

function SequenceIds(ms: seq<Message>): seq<MessageId>
  decreases |ms|
{
  if |ms| == 0 then [] else [ms[0].id] + SequenceIds(ms[1..])
}

function IdList(ms: seq<MessageId>): string
  decreases |ms|
{
  if |ms| == 0 then "" else
    if |ms| == 1 then ms[0].v else ms[0].v + "," + IdList(ms[1..])
}

function MessageIds(ms: seq<Message>): string {
  IdList(SequenceIds(ms))
}

function OptionDescription(p: Option<Projection>): string {
  match p
  case None => "NONE"
  case Some(v) => MessageIds(v.summary) + "|" + MessageIds(v.tail)
}

method Main() {
  var owner := SessionId("session-a");
  var foreign := SessionId("session-foreign");
  var h := [
    Msg("m0", User, "u0"),
    Msg("m1", Assistant, "a1"),
    Msg("m2", User, "u2"),
    Msg("m3", Assistant, "a3")
  ];
  assert |h| == 4;
  var summary := [Msg("sum", Assistant, "SUMMARY")];
  var actA := Activation(RunId("run-A"), "conv-A");
  var actB := Activation(RunId("run-B"), "conv-B");

  // ---- F1: acknowledged install advances; refused / pre-commit cancelled retain
  var prior: Sidecar := NoSidecar;
  var cand: Sidecar := Candidate(owner, 2, PrefixIdentity(h, 2), summary, prior);
  var ack := Install(cand, prior, true, true, Installed);
  print "F1_ACK|ok=", ack.0, "|rev=", RevisionOf(ack.1), "\n";
  var refused := Install(cand, prior, true, true, StorageRefused);
  print "F1_REFUSED|ok=", refused.0, "|rev=", RevisionOf(refused.1), "\n";
  var cancelled := Install(cand, prior, false, true, Installed);
  print "F1_CANCELLED|ok=", cancelled.0, "|rev=", RevisionOf(cancelled.1), "\n";
  var priorCommitted: Sidecar :=
    Committed(owner, 2, PrefixIdentity(h, 2), [Msg("sum0", Assistant, "OLD")], 1);
  var cand2: Sidecar := Candidate(owner, 3, PrefixIdentity(h, 3), summary, priorCommitted);
  var cancelPrior := Install(cand2, priorCommitted, false, true, Installed);
  print "F1_CANCEL_PRIOR|ok=", cancelPrior.0, "|rev=", RevisionOf(cancelPrior.1),
    "|retainsPrior=", cancelPrior.1 == priorCommitted, "\n";

  // ---- F2: valid committed state (boundary 2) survives cancel + codec + append + fresh activation
  var committed: Sidecar := Committed(owner, 2, PrefixIdentity(h, 2), summary, 1);
  var tailAdd := [Msg("t0", User, "tail-u"), Msg("t1", ToolResult, "tail-tool")];
  var h1 := h + tailAdd;
  var roundTripped := CodecRoundTrip(AfterCancel(committed));
  var pA := Resume(h1, roundTripped, owner, actA);
  var pB := Resume(h1, roundTripped, owner, actB);
  print "F2_RESUME|activationIndependent=", pA == pB, "\n";
  print "F2_RESUME|projection=", OptionDescription(pA), "\n";
  print "F2_RESUME|stateConserved=", roundTripped == committed, "\n";

  // ---- F3: the projected tail is exactly the unmodified suffix (no replay)
  print "F3_TAIL|jm=", MessageIds(TailFromCommitted(h1, committed)), "\n";

  // ---- F4: two cycles with appends conserve revision and history
  var appends := [[Msg("t0", User, "tail-u"), Msg("t1", ToolResult, "tail-tool")],
                  [Msg("t2", User, "more-u")]];
  var cycles := RunCycles(h, committed, owner, appends, 100000, actA);
  print "F4_CYCLES|rev=", RevisionOf(cycles.1), "|history=", MessageIds(cycles.0), "\n";

  // ---- F5: every refusal path reaches NONE
  print "F5_MISSING|adopt=", OptionDescription(Adopt(h, NoSidecar, owner)), "\n";
  print "F5_FOREIGN|adopt=",
    OptionDescription(Adopt(h, Committed(owner, 2, PrefixIdentity(h, 2), summary, 1), foreign)), "\n";
  print "F5_TRUNCATED|adopt=",
    OptionDescription(Adopt(h, Committed(owner, 9, PrefixIdentity(h, 4), summary, 1), owner)), "\n";
  print "F5_PREFIX|adopt=",
    OptionDescription(Adopt(h, Committed(owner, 2, PrefixIdentity(h, 1), summary, 1), owner)), "\n";

  // ---- F6: budget gate neighbours on the ADOPTED projection
  var projected := Projection(SummaryOf(committed), TailFrom(h1, BoundaryOf(committed)));
  var weight := Weight(ViewOf(projected));
  print "F6_BELOW|recompacted=", ResumeStep(h1, committed, owner, actA, weight + 1).recompacted, "\n";
  print "F6_AT|recompacted=", ResumeStep(h1, committed, owner, actA, weight).recompacted, "\n";
  print "F6_ABOVE|recompacted=", ResumeStep(h1, committed, owner, actA, 1).recompacted, "\n";
}

function TailFromCommitted(H: seq<Message>, S: Sidecar): seq<Message> {
  TailFrom(H, BoundaryOf(S))
}
