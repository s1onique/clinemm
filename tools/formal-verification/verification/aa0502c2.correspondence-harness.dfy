// ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING BY ITSELF. Emits model rows (`C2_ROW|...`) that the executed
// correspondence comparator compares against the REAL production observations
// (adapter -> typed tool -> composed lifecycle) of the same frozen row ids.
//
// The model is the verified `aa0502c2.protection-binding.dfy` (which includes
// the frozen AA-05-02 parent model byte-unchanged).
include "aa0502c2.protection-binding.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function OutcomeName(o: Outcome): string {
  match o
  case Verified => "verified"
  case Mismatch => "mismatch"
  case Refused => "refused"
  case InvalidInput => "invalid_input"
  case IoFailure => "io_failure"
  case Cancelled => "cancelled"
}

/** Aggregate status vocabulary aligned with the production kernel. */
function StatusName(a: Authority, ms: seq<Member>): string {
  if |ms| > 0 && (forall i :: 0 <= i < |ms| ==> OutcomeOf(a, ms[i]) == Refused) then "refused"
  else if AggregateSuccess(a, ms) then "all_verified"
  else if exists i :: 0 <= i < |ms| && OutcomeOf(a, ms[i]) == Mismatch then "mismatch"
  else "failed"
}

function CountOutcome(a: Authority, ms: seq<Member>, o: Outcome): nat {
  if |ms| == 0 then 0
  else (if OutcomeOf(a, ms[0]) == o then 1 else 0) + CountOutcome(a, ms[1..], o)
}

/** The number of members the operation ADMITS (authority + scope + protection). */
function AdmittedCount(a: Authority, ms: seq<Member>): nat {
  MemberAdmissions(a, ms)
}

method EmitRow(id: string, scenario: string, a: Authority, ms: seq<Member>, replays: nat) {
  var lc := LifecycleOf(a, ms);
  var rc := ReplayLifecycle(a, ms, replays);
  print "C2_ROW|id=", id,
    "|scenario=", scenario,
    "|status=", StatusName(a, ms),
    "|admitted=", AdmittedCount(a, ms),
    "|verified=", CountOutcome(a, ms, Verified),
    "|mismatch=", CountOutcome(a, ms, Mismatch),
    "|refused=", CountOutcome(a, ms, Refused),
    "|published=", lc.approvalsPublished,
    "|waits=", lc.distinctWaits,
    "|terminals=", lc.terminals,
    "|replayAdmissions=", rc.admissions,
    "|replayTerminals=", rc.terminals,
    "\n";
}

method EmitStateRow(id: string, scenario: string, st: BindingState, s: ProtectionSource, ms: seq<Member>) {
  var a := StateAuthority(st, s, true, true, true, true, 1, 1);
  var lc := LifecycleOf(a, ms);
  print "C2_ROW|id=", id,
    "|scenario=", scenario,
    "|status=", StatusName(a, ms),
    "|admitted=", AdmittedCount(a, ms),
    "|verified=", CountOutcome(a, ms, Verified),
    "|mismatch=", CountOutcome(a, ms, Mismatch),
    "|refused=", CountOutcome(a, ms, Refused),
    "|published=", lc.approvalsPublished,
    "|waits=", lc.distinctWaits,
    "|terminals=", lc.terminals,
    "|replayAdmissions=", lc.admissions,
    "|replayTerminals=", lc.terminals,
    "\n";
}

method Main() {
  var ok := Resource(true, false, true);
  var mOk := [Member(ok, 7, 7)];
  var mMismatch := [Member(ok, 7, 8)];
  var mOutOfScope := [Member(Resource(false, false, true), 7, 7)];
  var mProtected := [Member(Resource(true, true, true), 7, 7)];

  // R1: trusted workspace, NO independent protection evidence (the P0 condition).
  EmitRow("C2-R1-TRUSTED-NO-PROTECTION", "trusted-workspace-protection-absent",
    BoundAuthority(ProtectionSource(true, true, false, false), true, true, true, true, 1, 1), mOk, 0);
  // R2: trusted + independent protection in force for THIS operation class.
  EmitRow("C2-R2-TRUSTED-PROTECTED-VERIFIED", "authorized-protected-verified",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 1, 1), mOk, 0);
  // R3: same authority, digest mismatch is truthful (never aggregate success).
  EmitRow("C2-R3-MISMATCH", "authorized-protected-mismatch",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 1, 1), mMismatch, 0);
  // R4: out-of-scope member under an otherwise authorized/protected authority.
  EmitRow("C2-R4-OUT-OF-SCOPE", "out-of-scope-member",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 1, 1), mOutOfScope, 0);
  // R5: protected resource under an otherwise authorized/protected authority.
  EmitRow("C2-R5-PROTECTED-RESOURCE", "protected-resource-member",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 1, 1), mProtected, 0);
  // R6: revoked authority (not live) even with protection established.
  EmitRow("C2-R6-REVOKED", "revoked-authority",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, false, true, 1, 1), mOk, 0);
  // R7: stale decision epoch.
  EmitRow("C2-R7-STALE-EPOCH", "stale-decision-epoch",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 2, 1), mOk, 0);
  // R8: protection evidence for a different operation class.
  EmitRow("C2-R8-WRONG-CLASS", "wrong-operation-class-protection",
    BoundAuthority(ProtectionSource(true, true, true, false), true, true, true, true, 1, 1), mOk, 0);
  // R9: untrusted workspace even with independent protection evidence (separate prerequisite).
  EmitRow("C2-R9-UNTRUSTED-WITH-PROTECTION", "untrusted-workspace-with-protection",
    BoundAuthority(ProtectionSource(false, true, true, true), true, true, true, true, 1, 1), mOk, 0);
  // R10: protection binding lost between entry and use (use-time re-resolution).
  EmitStateRow("C2-R10-PROTECTION-LOST", "protection-lost-at-use",
    Missing, ProtectionSource(true, true, true, true), mOk);
  // R11: replay of an authorized protected occurrence is conserved.
  EmitRow("C2-R11-REPLAY-CONSERVED", "authorized-protected-replay",
    BoundAuthority(ProtectionSource(true, true, true, true), true, true, true, true, 1, 1), mOk, 3);
}
