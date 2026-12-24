// ACT-CLINEMM-SDT-02-C1-C2 — SUCCESSOR CORRESPONDENCE ORACLE HARNESS (delta).
//
// Enumerates a bounded case space over the VERIFIED successor model
// (`sdt02c1c2.revision-conditional-source-closure.dfy`, which includes the frozen
// C1-C1 lifecycle model) and prints oracle rows. Compiled + executed with
// `dafny run --target:py`. Paired with the INDEPENDENT production observations
// emitted by the REAL production code in
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//
// Row grammar (successor delta only; the 117 inherited rows are conserved and
// compared against the FROZEN C1-C1 oracle rows):
//   SDT02C1C2_EFF2|<id>|outcome=<name>
//   SDT02C1C2_PLAN|<id>|change=<name>
//   SDT02C1C2_BIND|<id>|decision=<name>

include "sdt02c1c2.revision-conditional-source-closure.dfy"

function OutStr(o: Outcome2): string {
  match o
  case O2Committed => "committed"
  case O2NoOp => "no_op"
  case O2AcceptedChangeUnknown => "accepted_change_unknown"
  case O2RejectedStale => "rejected_stale"
  case O2RejectedRefused => "rejected_refused"
  case O2RejectedUnknown => "rejected_unknown"
  case O2Cancelled => "cancelled"
  case O2Indeterminate => "indeterminate"
  case O2Unavailable => "unavailable"
}

function PlanStr(p: PlanChange): string {
  match p
  case PProvenNoChange => "proven_no_change"
  case PProvenChange => "proven_change"
  case PUnknown => "unknown"
}

function DecStr(d: BindDecision): string {
  match d
  case BNew => "new"
  case BConflict => "identity_conflict"
  case BReplayPending => "duplicate_pending"
  case BReplayTerminal => "duplicate_terminal"
}

method EmitEff2(id: string, e: EffObs2) {
  print "SDT02C1C2_EFF2|", id, "|outcome=", OutStr(Classify2(Admitted, e)), "\n";
}

method Main() {
  // --- EFF2: the changed observation boundary (13 rows) ---
  var pc: seq<PlanChange> := [PProvenNoChange, PProvenChange, PUnknown];
  var pcs: seq<string> := ["nochange", "change", "unknown"];
  var i := 0;
  while i < 3 {
    EmitEff2("acc-" + pcs[i],
      EffObs2(false, true, AckAccepted, false, LNone, pc[i], NInvoked));
    i := i + 1;
  }
  EmitEff2("acc-cancelled", EffObs2(true, true, AckAccepted, false, LNone, PProvenChange, NInvoked));
  EmitEff2("acc-unavailable", EffObs2(false, false, AckAccepted, false, LNone, PProvenChange, NInvoked));
  EmitEff2("rej-plain", EffObs2(false, true, AckRejected, false, LNone, PProvenChange, NInvoked));
  EmitEff2("rej-guard", EffObs2(false, true, AckRejected, true, LNone, PProvenChange, NInvoked));
  EmitEff2("rej-local-stale", EffObs2(false, true, AckRejected, false, LStaleBeforeNative, PProvenChange, NNotInvoked));
  EmitEff2("rej-local-subject", EffObs2(false, true, AckRejected, false, LSubjectChanged, PProvenChange, NNotInvoked));
  EmitEff2("rej-guard-and-local-stale", EffObs2(false, true, AckRejected, true, LStaleBeforeNative, PProvenChange, NNotInvoked));
  EmitEff2("rej-unknown-native", EffObs2(false, true, AckRejected, false, LNone, PProvenChange, NUnknown));
  EmitEff2("ambiguous", EffObs2(false, true, AckAmbiguous, false, LNone, PProvenChange, NUnknown));
  EmitEff2("none-ack", EffObs2(false, true, AckNone, false, LNone, PProvenChange, NUnknown));

  // --- PLAN: exact line/EOL plan change facts (5 rows) ---
  var hostIdentity := ApplyPlanLines(AlphaBetaLines(), 0, 0, 1, 4, AlphaBetaSegments())
    == AlphaBetaLines();
  var lfSplitIdentity := ApplyPlanLines(WrongCrlfLines(AlphaBetaLines()), 0, 0, 1, 4, AlphaBetaSegments())
    == WrongCrlfLines(AlphaBetaLines());
  var changeSegs: seq<seq<nat>> := [[65, 76, 80, 72, 88]];
  var hostChange := ApplyPlanLines(AlphaBetaLines(), 0, 0, 0, 5, changeSegs) == AlphaBetaLines();
  print "SDT02C1C2_PLAN|lf-identity|change=", PlanStr(PlanFact(ELf, hostIdentity)), "\n";
  print "SDT02C1C2_PLAN|lf-change|change=", PlanStr(PlanFact(ELf, hostChange)), "\n";
  print "SDT02C1C2_PLAN|crlf-identity|change=", PlanStr(PlanFact(ECrlf, hostIdentity)), "\n";
  print "SDT02C1C2_PLAN|crlf-change|change=", PlanStr(PlanFact(ECrlf, hostChange)), "\n";
  print "SDT02C1C2_PLAN|unsupported-eol|change=", PlanStr(PlanFact(EUnsupported, hostChange)), "\n";

  // --- BIND: immutable plan identity binding (6 rows) ---
  var base := Rec(true, 1, 1, true, false, false, 0);
  var consumed := Rec(true, 1, 1, true, true, false, 1);
  var terminal := Rec(true, 1, 1, true, true, true, 1);
  print "SDT02C1C2_BIND|first|decision=", DecStr(BDecide(Empty(), 1, 1, true)), "\n";
  print "SDT02C1C2_BIND|replay-pending|decision=", DecStr(BDecide(consumed, 1, 1, true)), "\n";
  print "SDT02C1C2_BIND|replay-terminal|decision=", DecStr(BDecide(terminal, 1, 1, true)), "\n";
  print "SDT02C1C2_BIND|different-plan|decision=", DecStr(BDecide(terminal, 2, 1, true)), "\n";
  print "SDT02C1C2_BIND|different-revision|decision=", DecStr(BDecide(terminal, 1, 9, true)), "\n";
  print "SDT02C1C2_BIND|unbounded-plan|decision=", DecStr(BDecide(terminal, 1, 1, false)), "\n";
}
