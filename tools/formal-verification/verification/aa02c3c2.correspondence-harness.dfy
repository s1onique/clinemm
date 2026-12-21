// ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified batch contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `AggKind` / `AggSrc` / `AggObligations` / `Step` / `Run` over explicit batch
// rosters and lifecycle traces, so each emitted row is a PRODUCED model value —
// never a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa02c3c2.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa02c3c2witness
//   bun <clean-disposable-dir>/aa02c3c2witness.js
include "aa02c3c2.batch-authority.dfy"

function DecisionName(d: Decision): string
{
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

/** The production source label this modelled source class corresponds to. */
function SrcName(s: Src): string
{
  match s
  case SrcHardDeny => "host_hard_deny"
  case SrcManual => "host_mode_manual"
  case SrcMktempUnbound => "host_mktemp_temp_authority_unbound"
  case SrcWorkspaceRealpath => "host_workspace_realpath_authority"
  case SrcWorkspacePath => "host_workspace_path_authority"
  case SrcSafeOnlyFallthrough => "host_mode_safe_only_fallthrough"
  case SrcOpaqueIndeterminate => "host_mode_all_opaque_authority_indeterminate"
  case SrcSafeOnlyRule => "host_mode_safe_only_rule"
  case SrcAllSeatbeltRequired => "host_mode_all_seatbelt_required"
  case SrcAll => "host_mode_all"
}

function DenyMember(ob: set<int>): Member {
  Member(Deny, SrcHardDeny, ob)
}

function AllMember(ob: set<int>): Member {
  Member(Allow, SrcAll, ob)
}

method EmitBatchRow(id: string, m: seq<Member>, seatbelt: bool) {
  print "AA02C3C2_ROW|", id,
    "|kind=", DecisionName(AggKind(m)),
    "|source=", SrcName(AggSrc(m, seatbelt)),
    "|obligationCount=", |AggObligations(m)|,
    "\n";
}

method EmitLifecycleRow(id: string, r: Life) {
  print "AA02C3C2_LIFE|", id,
    "|decision=", DecisionName(r.decision),
    "|manualPublished=", r.manualPublished,
    "|approvalWaitCommitted=", r.approvalWaitCommitted,
    "|admitted=", r.admitted,
    "|terminal=", r.terminal,
    "|admittedConstraintCount=", |r.admittedConstraints|,
    "|terminalConstraintCount=", |r.terminalConstraints|,
    "\n";
}

method Main() {
  // --- batch authority roster (incident-shaped) ---------------------------
  EmitBatchRow("SAFE2", [SafeRuleMember({7}), SafeRuleMember({11})], true);
  EmitBatchRow("SAFE3",
    [SafeRuleMember({7}), SafeRuleMember({11}), SafeRuleMember({7})], true);
  EmitBatchRow("SAFE_OPAQUE",
    [SafeRuleMember({7}), OpaqueAskMember({11})], true);
  EmitBatchRow("OPAQUE_ONLY", [OpaqueAskMember({11})], true);
  EmitBatchRow("SAFE_DENY", [SafeRuleMember({7}), DenyMember({11})], true);
  EmitBatchRow("SAFE_ALL", [SafeRuleMember({7}), AllMember({11})], true);

  // --- lifecycle rows ----------------------------------------------------
  var m2: seq<Member> := [SafeRuleMember({7}), SafeRuleMember({11})];
  var s0 := Initial(201);
  var s1 := Step(s0, 201, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, true, AggObligations(m2))));
  var s2 := Step(s1, 201, EvAdmitAuto);
  var s3 := Step(s2, 201, EvTerminalize);
  EmitLifecycleRow("BATCH_AUTO_PATH", s3);

  var mo: seq<Member> := [SafeRuleMember({7}), OpaqueAskMember({11})];
  var t0 := Initial(202);
  var t1 := Step(t0, 202, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, false, AggObligations(mo))));
  // ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01:
  // the REAL composed seam for an unresolved ASK publishes ONE approval card
  // and commits ONE `awaiting_approval` phase before the operator decides
  // (the coordinator manual branch). The previous harness trace omitted these
  // two lifecycle events, so its emitted row disagreed with the production
  // lifecycle it describes. These events are the model's own `EvManualPublish`
  // / `EvCommitApprovalWait` transitions (guarded to an ASK decision; the
  // model's `WitnessUndeterminedManualAsk` already requires exactly 1/1).
  var t2 := Step(t1, 202, EvManualPublish);
  var t3 := Step(t2, 202, EvCommitApprovalWait);
  var t4 := Step(t3, 202, EvAdmitAuto);
  EmitLifecycleRow("BATCH_OPAQUE_ASK", t4);

  var u0 := Initial(203);
  var u1 := Step(u0, 203, EvDecide(ReqFacts(Manual, false, Opaque, false, false, true, true, AggObligations(m2))));
  var u2 := Step(u1, 203, EvRevoke);
  var u3 := Step(u2, 203, EvAdmitAuto);
  EmitLifecycleRow("BATCH_REVOKED", u3);
}
