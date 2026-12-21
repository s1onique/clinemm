// ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified lifecycle contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// transition function (`Step`) and trace function (`Run`) over explicit event
// traces, so each emitted row is a PRODUCED model lifecycle state — never a
// value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa02c3c1.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa02c3c1witness
//   bun <clean-disposable-dir>/aa02c3c1witness.js
//
// `Main` asserts NOTHING. The correspondence runner compares the emitted rows
// against the composed production seam observed through REAL host, coordinator
// and executor boundaries (W1), and includes a deliberate-disagreement
// comparator control in the correspondence suite.
//
// HONEST SEMANTICS OF `terminal`: the invariant `Valid` includes
// `s.terminal <= s.admitted`, so `terminal` counts terminal dispositions OF AN
// ADMITTED EXECUTION. A manual refusal (operator NO) produces a refusal tool
// result in production with ZERO admissions, so its model row legitimately
// shows `admitted=0 terminal=0`: the refusal is NOT an admitted lifecycle.
include "aa02c3c1.composed-lifecycle.dfy"

function DecisionName(d: Decision): string
{
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/** Compilable, order-independent observation of a constraint set. */
function InSet(cs: set<int>, k: int): string
{
  if k in cs then "true" else "false"
}

/** Emit one model lifecycle row produced by `Run` over an explicit trace. */
method EmitRow(id: string, r: Life) {
  print "AA02C3C1_ROW|", id,
    "|occ=", r.occ,
    "|decided=", BoolName(r.decided),
    "|decision=", DecisionName(r.decision),
    "|ownerLive=", BoolName(r.ownerLive),
    "|grantLive=", BoolName(r.grantLive),
    "|manualPublished=", r.manualPublished,
    "|approvalWaitCommitted=", r.approvalWaitCommitted,
    "|manualAuthorized=", BoolName(r.manualAuthorized),
    "|admitted=", r.admitted,
    "|terminal=", r.terminal,
    "|constraintCount=", |r.constraints|,
    "|c7=", InSet(r.constraints, 7),
    "|c11=", InSet(r.constraints, 11),
    "|a7=", InSet(r.admittedConstraints, 7),
    "|a11=", InSet(r.admittedConstraints, 11),
    "|t7=", InSet(r.terminalConstraints, 7),
    "|t11=", InSet(r.terminalConstraints, 11),
    "\n";
}

method Main() {
  // --- S1/S2/S3: authorized compound inspection on the automatic path -----
  var s1: seq<(int, Ev)> := [
    (11, EvDecide(QualifiedCompound())), (11, EvAdmitAuto), (11, EvTerminalize)
  ];
  EmitRow("S1_AUTO", Run(Initial(11), s1));

  var s2: seq<(int, Ev)> := [
    (12, EvDecide(QualifiedCompound())), (12, EvAdmitAuto), (12, EvTerminalize)
  ];
  EmitRow("S2_AUTO", Run(Initial(12), s2));

  var s3: seq<(int, Ev)> := [
    (13, EvDecide(QualifiedCompound())), (13, EvAdmitAuto), (13, EvTerminalize)
  ];
  EmitRow("S3_AUTO", Run(Initial(13), s3));

  // --- single-operation positive control (unchanged behaviour) ------------
  var ctrl: seq<(int, Ev)> := [
    (21, EvDecide(QualifiedCompound())), (21, EvAdmitAuto), (21, EvTerminalize)
  ];
  EmitRow("SINGLE_POSITIVE_CONTROL", Run(Initial(21), ctrl));

  // --- genuinely manual ASK: before any real authorization event ----------
  var askWait: seq<(int, Ev)> := [
    (31, EvDecide(UndeterminedCompound())), (31, EvManualPublish),
    (31, EvCommitApprovalWait), (31, EvAdmitAuto)
  ];
  EmitRow("MANUAL_ASK_BEFORE_AUTHORIZE", Run(Initial(31), askWait));

  // --- the same ASK occurrence AFTER a real operator authorization event --
  var askGranted: seq<(int, Ev)> := [
    (31, EvDecide(UndeterminedCompound())), (31, EvManualPublish),
    (31, EvCommitApprovalWait), (31, EvManualAuthorize), (31, EvAdmitManual),
    (31, EvTerminalize)
  ];
  EmitRow("MANUAL_ASK_AFTER_AUTHORIZE", Run(Initial(31), askGranted));

  // --- manual refusal: the card is published and waited, operator says NO -
  var askRefused: seq<(int, Ev)> := [
    (32, EvDecide(UndeterminedCompound())), (32, EvManualPublish),
    (32, EvCommitApprovalWait), (32, EvAdmitAuto)
  ];
  EmitRow("MANUAL_ASK_REFUSED", Run(Initial(32), askRefused));

  // --- hard DENY: no publication, no wait, no admission, no override ------
  var deny: seq<(int, Ev)> := [
    (41, EvDecide(DeniedCompound())), (41, EvManualPublish),
    (41, EvCommitApprovalWait), (41, EvManualAuthorize), (41, EvAdmitAuto),
    (41, EvAdmitManual), (41, EvTerminalize)
  ];
  EmitRow("HARD_DENY", Run(Initial(41), deny));

  // --- revocation before dispatch -----------------------------------------
  var revoke: seq<(int, Ev)> := [
    (51, EvDecide(QualifiedCompound())), (51, EvRevoke), (51, EvAdmitAuto)
  ];
  EmitRow("REVOKE_BEFORE_DISPATCH", Run(Initial(51), revoke));

  // --- owner switch before dispatch ---------------------------------------
  var ownerSwitch: seq<(int, Ev)> := [
    (52, EvDecide(QualifiedCompound())), (52, EvSwitchOwner), (52, EvAdmitAuto)
  ];
  EmitRow("OWNER_SWITCH_BEFORE_DISPATCH", Run(Initial(52), ownerSwitch));

  // --- duplicate / replayed admission and terminal events ------------------
  var dup: seq<(int, Ev)> := [
    (61, EvDecide(QualifiedCompound())), (61, EvAdmitAuto), (61, EvAdmitAuto),
    (61, EvTerminalize), (61, EvTerminalize)
  ];
  EmitRow("DUPLICATE_ADMISSION_ATTEMPT", Run(Initial(61), dup));

  // --- foreign-occurrence events are inert for this occurrence ------------
  var foreign: seq<(int, Ev)> := [
    (71, EvDecide(QualifiedCompound())), (99, EvAdmitAuto), (99, EvManualPublish),
    (99, EvTerminalize), (71, EvAdmitAuto), (71, EvTerminalize)
  ];
  EmitRow("FOREIGN_OCCURRENCE_INERT", Run(Initial(71), foreign));

  // --- parent ablation: absent structured determination -> conservative ASK
  var ablation: seq<(int, Ev)> := [(81, EvDecide(UndeterminedCompound()))];
  EmitRow("ABLATION_UNDETERMINED", Run(Initial(81), ablation));

  // --- execution obligations conserved into admission and terminal --------
  var cons: seq<(int, Ev)> := [
    (91, EvDecide(ReqFacts(Manual, false, Opaque, false, true, true, true, {7, 11}))),
    (91, EvAdmitAuto), (91, EvTerminalize)
  ];
  EmitRow("CONSTRAINT_CONSERVATION", Run(Initial(91), cons));
}
