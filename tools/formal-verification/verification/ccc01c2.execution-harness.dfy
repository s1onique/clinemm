// ACT-CLINEMM-CCC-01-C2-INTEGRATED-CONTINUITY-QUALIFICATION-CLOSURE-01
// CCC-C2 — EXECUTABLE ANTI-VACUITY HARNESS for the CCC-C2 kernel.
//
// Proves NOTHING beyond its own totality. It EXECUTES the verified kernel's own
// transition functions over concrete bounded fixtures so the emitted rows are
// PRODUCED values (both positive and refusal outcomes reachable), not equalities
// assigned by the runner. The correspondence runner compiles this file with
// verification ENABLED, executes it, and compares the emitted rows against the
// REAL production pure functions evaluated on the SAME semantic corpus (F5A-F5G).
//
//   dafny translate js --include-runtime ccc01c2.execution-harness.dfy -o <dir>/ccc01c2witness
//   bun <dir>/ccc01c2witness.js
include "ccc01c2.resume-compaction-continuity.dfy"

function MsgC(tag: string, role: Role, content: string, durable: string, ts: nat): Message {
  Message(Envelope(MessageId(tag), ts), CanonicalValue(role, content, durable))
}

function Contents(ms: seq<Message>): string
  decreases |ms|
{
  if |ms| == 0 then ""
  else if |ms| == 1 then ms[0].canonical.content
  else ms[0].canonical.content + "," + Contents(ms[1..])
}

function OptionContents(p: Option<Projection>): string {
  match p
  case None => "NONE"
  case Some(v) => Contents(v.summary) + "|" + Contents(v.tail)
}

method Main() {
  var owner := SessionId("session-a");
  var foreign := SessionId("session-foreign");
  var h := [
    MsgC("u0", User, "u0", "d0", 1),
    MsgC("a1", Assistant, "a1", "d1", 2),
    MsgC("u2", User, "u2", "d2", 3),
    MsgC("a3", Assistant, "a3", "d3", 4),
    MsgC("t4", ToolResult, "t4", "d4", 5)
  ];
  var summary := [MsgC("sum", Assistant, "SUMMARY", "dsum", 6)];
  var b := 2;
  var S := Committed(owner, b, PrefixIdentity(h, b), summary, 1);

  // ---- F5A: unchanged canonical prefix, valid committed owner/boundary -> ADOPT
  print "F5A|adopt=", OptionContents(Adopt(h, S, owner)), "\n";

  // ---- F5B: in-prefix CONTENT mutation at the same position, SAME envelope id
  var hB := [
    h[0],
    Message(Envelope(MessageId("a1"), 2), CanonicalValue(Assistant, "a1-MUTATED", "d1")),
    h[2], h[3], h[4]
  ];
  print "F5B|adopt=", OptionContents(Adopt(hB, S, owner)), "\n";

  // ---- F5C: in-prefix ROLE mutation at the same position / id
  var hC := [
    h[0],
    Message(Envelope(MessageId("a1"), 2), CanonicalValue(User, "a1", "d1")),
    h[2], h[3], h[4]
  ];
  print "F5C_ROLE|adopt=", OptionContents(Adopt(hC, S, owner)), "\n";

  // ---- F5C: in-prefix DURABLE-FIELD mutation at the same position / id
  var hCd := [
    h[0],
    Message(Envelope(MessageId("a1"), 2), CanonicalValue(Assistant, "a1", "d1-MUTATED")),
    h[2], h[3], h[4]
  ];
  print "F5C_DURABLE|adopt=", OptionContents(Adopt(hCd, S, owner)), "\n";

  // ---- F5D: regenerate transport id/ts ONLY, retain the canonical values
  var hD := [
    Message(Envelope(MessageId("regen-0"), 100), h[0].canonical),
    Message(Envelope(MessageId("regen-1"), 101), h[1].canonical),
    Message(Envelope(MessageId("regen-2"), 102), h[2].canonical),
    Message(Envelope(MessageId("regen-3"), 103), h[3].canonical),
    Message(Envelope(MessageId("regen-4"), 104), h[4].canonical)
  ];
  print "F5D|adopt=", OptionContents(Adopt(hD, S, owner)), "\n";

  // ---- F5E: truncated prefix
  var hTrunc := [h[0]];
  print "F5E_TRUNC|adopt=", OptionContents(Adopt(hTrunc, S, owner)), "\n";

  // ---- F5E: stored identity with the WRONG CARDINALITY
  var SCard := Committed(owner, b, PrefixIdentity(h, 1), summary, 1);
  print "F5E_CARDINALITY|adopt=", OptionContents(Adopt(h, SCard, owner)), "\n";

  // ---- F5E: reordered DISTINCT occurrences inside the boundary
  print "F5E_REORDER|adopt=", OptionContents(Adopt(Swapped(h, 0, 1), S, owner)), "\n";

  // ---- F5E: equal canonical values at distinct positions, swapped.
  //      HONEST: the identity is unchanged (no hash-change claim).
  var hEq := [
    MsgC("e0", User, "same", "d-eq", 11),
    MsgC("e1", User, "same", "d-eq", 12),
    h[2], h[3], h[4]
  ];
  var SEq := Committed(owner, b, PrefixIdentity(hEq, b), summary, 1);
  print "F5E_EQUAL_SWAP|adopt=",
    OptionContents(Adopt(Swapped(hEq, 0, 1), SEq, owner)), "\n";
  print "F5E_EQUAL_SWAP|identityConserved=",
    PrefixIdentity(Swapped(hEq, 0, 1), b) == PrefixIdentity(hEq, b), "\n";

  // ---- F5GAP: the TRANSPORT identity cannot distinguish the F5B mutation
  //      (documents the exact CCC-C1 abstraction gap).
  print "F5GAP|transportIdEqual=",
    TransportIdentity(hB, b) == TransportIdentity(h, b),
    "|canonicalEqual=", PrefixIdentity(hB, b) == PrefixIdentity(h, b), "\n";

  // ---- F5F: foreign session with an otherwise matching prefix, at the HOST
  //      admission seam and at the PURE projection seam.
  print "F5F_FOREIGN|adopt=", OptionContents(Adopt(h, S, foreign)), "\n";
  print "F5F_PURE|project=", OptionContents(PureProject(h, S)), "\n";

  // ---- F5G: append a valid tail with an unchanged prefix -> exact ordered tail
  var tail := [
    MsgC("t5", User, "tail-u", "d5", 7),
    MsgC("t6", Assistant, "tail-a", "d6", 8)
  ];
  print "F5G_APPEND|adopt=", OptionContents(Adopt(h + tail, S, owner)), "\n";

  // ---- F1: install authority (preserved)
  var prior: Sidecar := NoSidecar;
  var cand: Sidecar := Candidate(owner, 2, PrefixIdentity(h, 2), summary, prior);
  print "F1_ACK|ok=", Install(cand, prior, true, true, Installed).0,
    "|rev=", RevisionOf(Install(cand, prior, true, true, Installed).1), "\n";
  print "F1_REFUSED|ok=", Install(cand, prior, true, true, StorageRefused).0,
    "|rev=", RevisionOf(Install(cand, prior, true, true, StorageRefused).1), "\n";
  print "F1_CANCELLED|ok=", Install(cand, prior, false, true, Installed).0,
    "|rev=", RevisionOf(Install(cand, prior, false, true, Installed).1), "\n";
  var priorCommitted: Sidecar :=
    Committed(owner, 2, PrefixIdentity(h, 2), [MsgC("sum0", Assistant, "OLD", "d", 9)], 1);
  var cand2: Sidecar := Candidate(owner, 3, PrefixIdentity(h, 3), summary, priorCommitted);
  var cancelPrior := Install(cand2, priorCommitted, false, true, Installed);
  print "F1_CANCEL_PRIOR|ok=", cancelPrior.0, "|rev=", RevisionOf(cancelPrior.1),
    "|retainsPrior=", cancelPrior.1 == priorCommitted, "\n";

  // ---- F2: valid committed state survives cancel + codec + append + fresh
  //      activation (preserved; activation independence observed)
  var actA := Activation(RunId("run-A"), "conv-A");
  var actB := Activation(RunId("run-B"), "conv-B");
  var roundTripped := CodecRoundTrip(AfterCancel(S));
  var pA := Resume(h + tail, roundTripped, owner, actA);
  var pB := Resume(h + tail, roundTripped, owner, actB);
  print "F2_RESUME|activationIndependent=", pA == pB, "\n";
  print "F2_RESUME|projection=", OptionContents(pA), "\n";
  print "F2_RESUME|stateConserved=", roundTripped == S, "\n";

  // ---- F3: the projected tail is exactly the unmodified suffix (preserved)
  print "F3_TAIL|tail=", Contents(TailFrom(h + tail, BoundaryOf(S))), "\n";

  // ---- F4: two cycles with appends conserve revision and history (preserved)
  var appends := [[tail[0]], [tail[1]]];
  var cycles := RunCycles(h, S, owner, appends, 100000, actA);
  print "F4_CYCLES|rev=", RevisionOf(cycles.1),
    "|history=", Contents(cycles.0), "\n";

  // ---- F6: budget gate neighbours on the ADOPTED projection (preserved)
  var projected := Projection(SummaryOf(S), TailFrom(h + tail, BoundaryOf(S)));
  var weight := Weight(ViewOf(projected));
  print "F6_BELOW|recompacted=",
    ResumeStep(h + tail, S, owner, actA, weight + 1).recompacted, "\n";
  print "F6_AT|recompacted=",
    ResumeStep(h + tail, S, owner, actA, weight).recompacted, "\n";
  print "F6_ABOVE|recompacted=",
    ResumeStep(h + tail, S, owner, actA, 1).recompacted, "\n";

  // ---- WIRE: provider-wire normalization conserves the committed canonical prefix
  print "WIRE|prefixConserved=",
    PrefixIdentity(WireNormalize(h, 0), b) == PrefixIdentity(h, b), "\n";
}
