// ACT-CLINEMM-SDT-02-C1 — CORRESPONDENCE ORACLE HARNESS.
//
// Enumerates a finite case space over the VERIFIED model
// (`sdt02c1.revision-conditional-editor-mutation.dfy`) and prints oracle rows.
// Compiled + executed with `dafny run --target:py`. Paired with the INDEPENDENT
// production observations emitted by the real admission/result decision code in
// `apps/vscode/src/sdk/revision-conditional-editor-mutation.ts` (the real
// production seam — NOT a parallel test-only copy).
//
// Row grammar (pipe-delimited, key then field=value):
//   SDT02C1_ROW|adm:<id>|admitted=<true|false>|refusal=<name>
//   SDT02C1_ROW|cls:<id>|outcome=<name>

include "sdt02c1.revision-conditional-editor-mutation.dfy"

function BoolStr(b: bool): string { if b then "true" else "false" }

function RefusalStr(r: Refusal): string {
  match r
  case RSubjectUnavailable => "subject_unavailable"
  case RSubjectMismatch => "subject_mismatch"
  case RAuthorityRefused => "authority_refused"
  case RProposalInvalid => "proposal_invalid"
  case RStaleRevision => "stale_revision"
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
  proposalValid: bool, expectedVersion: nat, versionAtEffect: nat,
  id: string
) {
  var o := Obs(subjectAvailable, subjectMatches, authorityAdmitted, proposalValid,
               expectedVersion, versionAtEffect);
  match Decide(o)
  case Admitted =>
    print "SDT02C1_ROW|adm:", id, "|admitted=true|refusal=none\n";
  case Refused(r) =>
    print "SDT02C1_ROW|adm:", id, "|admitted=false|refusal=", RefusalStr(r), "\n";
}

method EmitClassify(
  admission: Admission,
  cancelledBeforeEffect: bool, effectDispatched: bool, hostAccepted: bool,
  contentChanged: bool, acknowledgementAmbiguous: bool, versionMovedAtEffect: bool,
  id: string
) {
  var e := EffObs(cancelledBeforeEffect, effectDispatched, hostAccepted,
                  contentChanged, acknowledgementAmbiguous, versionMovedAtEffect);
  print "SDT02C1_ROW|cls:", id, "|outcome=", OutcomeStr(Classify(admission, e)), "\n";
}

method Main() {
  // Full admission boolean space (32 cases) at expected=3.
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

  // Confirmed-stale refusal space (admitted=false, refusal stale).
  EmitClassify(Refused(RStaleRevision), false, false, false, false, false, false, "stale-refusal");
  EmitClassify(Refused(RAuthorityRefused), false, false, false, false, false, false, "auth-refusal");

  // Full effect-observation space (admitted=true, 64 cases).
  var j := 0;
  while j < 64 {
    var cb := (j / 32) % 2 == 1;
    var ed := (j / 16) % 2 == 1;
    var ha := (j / 8) % 2 == 1;
    var ch := (j / 4) % 2 == 1;
    var am := (j / 2) % 2 == 1;
    var vm := j % 2 == 1;
    EmitClassify(Admitted, cb, ed, ha, ch, am, vm, IntStr(j));
    j := j + 1;
  }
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
