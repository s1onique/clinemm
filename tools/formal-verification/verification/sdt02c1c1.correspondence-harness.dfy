// ACT-CLINEMM-SDT-02-C1-C1 — SUCCESSOR CORRESPONDENCE ORACLE HARNESS.
//
// Enumerates a finite case space over the VERIFIED successor model
// (`sdt02c1c1.revision-conditional-lifecycle.dfy`) and prints oracle rows.
// Compiled + executed with `dafny run --target:py`. Paired with the INDEPENDENT
// production observations emitted by the REAL admission/result decision code and
// the REAL adapter entrypoint in
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//
// Row grammar:
//   SDT02C1_ROW|adm:<id>|admitted=<true|false>|refusal=<name>     (32 rows, C1 grammar)
//   SDT02C1_ROW|cls:<id>|outcome=<name>                           (2 rows, C1 grammar)
//   SDT02C1C1_ROW|eff:<id>|outcome=<name>                         (64 rows, successor)
//   SDT02C1C1_LIFE|<id>|outcome=<n>|dispatches=<n>|committed=<b>  (19 rows, successor)

include "sdt02c1c1.revision-conditional-lifecycle.dfy"

function BoolStr(b: bool): string { if b then "true" else "false" }

function RefusalStr(r: Refusal): string {
  match r
  case RSubjectUnavailable => "subject_unavailable"
  case RSubjectMismatch => "subject_mismatch"
  case RAuthorityRefused => "authority_refused"
  case RProposalInvalid => "proposal_invalid"
  case RStaleRevision => "stale_revision"
  case RIdentityReused => "operation_identity_reused"
  case RLimitReached => "operation_limit_reached"
}

function OutcomeStr(o: Outcome): string {
  match o
  case OCommitted => "committed"
  case ONoOp => "no_op"
  case ORejectedStale => "rejected_stale"
  case ORejectedRefused => "rejected_refused"
  case ORejectedUnknown => "rejected_unknown"
  case OCancelled => "cancelled"
  case OIndeterminate => "indeterminate"
  case OUnavailable => "unavailable"
}

method EmitAdmission(
  subjectAvailable: bool, subjectMatches: bool, authorityAdmitted: bool,
  proposalValid: bool, expectedVersion: nat, versionAtDispatch: nat,
  id: string
) {
  var o := Obs(subjectAvailable, subjectMatches, authorityAdmitted, proposalValid,
               expectedVersion, versionAtDispatch);
  match Decide(o)
  case Admitted =>
    print "SDT02C1_ROW|adm:", id, "|admitted=true|refusal=none\n";
  case Refused(r) =>
    print "SDT02C1_ROW|adm:", id, "|admitted=false|refusal=", RefusalStr(r), "\n";
}

method EmitLifecycle(id: string, evs: seq<Ev>) {
  var s := Run(evs);
  print "SDT02C1C1_LIFE|", id, "|outcome=", OutcomeStr(s.outcome),
        "|dispatches=", IntStr(s.dispatchCount), "|committed=", BoolStr(s.committed), "\n";
}

method Main() {
  // Full admission boolean space (32 cases) at expected=3 — C1 grammar.
  var i := 0;
  while i < 32 {
    var sa := (i / 16) % 2 == 1;
    var sm := (i / 8) % 2 == 1;
    var au := (i / 4) % 2 == 1;
    var pv := (i / 2) % 2 == 1;
    var vEq := i % 2 == 0;
    var vAt: nat := if vEq then 3 else 4;
    EmitAdmission(sa, sm, au, pv, 3, vAt, IntStr(i));
    i := i + 1;
  }

  // Confirmed refusal classification (2 rows) — C1 grammar.
  print "SDT02C1_ROW|cls:stale-refusal|outcome=",
        OutcomeStr(Classify(Refused(RStaleRevision), EffObs(false, false, AckNone, false, false))), "\n";
  print "SDT02C1_ROW|cls:auth-refusal|outcome=",
        OutcomeStr(Classify(Refused(RAuthorityRefused), EffObs(false, false, AckNone, false, false))), "\n";

  // Successor effect-observation space (64 cases): cb x ed x ack x guard x noop.
  var j := 0;
  while j < 64 {
    var cb := (j / 32) % 2 == 1;
    var ed := (j / 16) % 2 == 1;
    var ackIdx := (j / 4) % 4;
    var gr := (j / 2) % 2 == 1;
    var np := j % 2 == 1;
    var ack := if ackIdx == 0 then AckAccepted
      else if ackIdx == 1 then AckRejected
      else if ackIdx == 2 then AckAmbiguous
      else AckNone;
    var e := EffObs(cb, ed, ack, gr, np);
    print "SDT02C1C1_ROW|eff:", IntStr(j), "|outcome=", OutcomeStr(Classify(Admitted, e)), "\n";
    j := j + 1;
  }

  // Lifecycle traces through the consumed operation lifecycle.
  var good := Obs(true, true, true, true, 3, 3);
  EmitLifecycle("commit", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false))]);
  EmitLifecycle("noop", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, true))]);
  EmitLifecycle("stale-before-dispatch", [Submit(Obs(true, true, true, true, 3, 4))]);
  EmitLifecycle("stale-at-host", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckRejected, true, false))]);
  EmitLifecycle("rejected-unknown", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckRejected, false, false))]);
  EmitLifecycle("ack-ambiguous", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAmbiguous, false, false))]);
  EmitLifecycle("cancelled-before-dispatch", [Submit(good), CancelEv]);
  EmitLifecycle("late-cancel-after-commit", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false)), LateCancelEv]);
  EmitLifecycle("duplicate-in-flight", [Submit(good), DispatchEv, Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false))]);
  EmitLifecycle("duplicate-terminal", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false)), Submit(good), DispatchEv]);
  EmitLifecycle("retry-after-ambiguous", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAmbiguous, false, false)), Submit(good), DispatchEv]);
  EmitLifecycle("retry-after-rejected-unchanged", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckRejected, false, false)), Submit(good), DispatchEv]);
  EmitLifecycle("readback-mutation", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false)),
    LaterReadbackEv(Readback(true, 9, true))]);
  EmitLifecycle("readback-unavailable", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false)),
    LaterReadbackEv(Readback(false, 0, false))]);
  EmitLifecycle("authority-denied", [Submit(Obs(true, true, false, true, 3, 3))]);
  EmitLifecycle("subject-mismatch", [Submit(Obs(true, false, true, true, 3, 3))]);
  EmitLifecycle("subject-unavailable", [Submit(Obs(false, true, true, true, 3, 3))]);
  EmitLifecycle("proposal-invalid", [Submit(Obs(true, true, true, false, 3, 3))]);
  EmitLifecycle("reused-identity", [Submit(good), DispatchEv,
    AckEv(EffObs(false, true, AckAccepted, false, false)), ReusedEv, Submit(good), DispatchEv]);
}

function IntStr(n: nat): string
  decreases n
{
  if n < 10 then "0" + Digit(n)
  else IntStr(n / 10) + Digit(n % 10)
}

function Digit(d: nat): string {
  match d
  case 0 => "0"
  case 1 => "1"
  case 2 => "2"
  case 3 => "3"
  case 4 => "4"
  case 5 => "5"
  case 6 => "6"
  case 7 => "7"
  case 8 => "8"
  case _ => "9"
}
