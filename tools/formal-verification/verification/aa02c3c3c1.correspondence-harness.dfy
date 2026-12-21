// ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified literal-argument
// authority contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `ClassifyLeaf` / `LeafModeAllAuthorized` / `ProgramModeAllAuthorized` /
// `RequestOutcome` / `Step` / `Run`, so every emitted row is a PRODUCED model
// value — never a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa02c3c3c1.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa02c3c3c1witness
//   bun <clean-disposable-dir>/aa02c3c3c1witness.js
//
// `Main` asserts NOTHING. The correspondence runner compares the emitted rows
// against the REAL production seam and includes a deliberate-disagreement
// comparator control in the correspondence suite.
include "aa02c3c3c1.literal-argument-authority.dfy"

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function DecisionName(d: Decision): string {
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

/**
 * A leaf whose NAME renders opaque (a real shell syntax carrier), even though
 * every argv element is parser-proven static: MUST stay rendered-opaque.
 */
function NameOpaqueLeaf(): Leaf {
  Leaf(3, 4, true, [ProvStatic, ProvStatic, ProvStatic, ProvStatic], QNone,
    true, true, false, false, false, false, false, false, false)
}

/** A parser-proven literal leaf whose rendered argv hits the R5 hard floor. */
function HardFloorLeaf(): Leaf {
  Leaf(3, 4, true, [ProvStatic, ProvStatic, ProvStatic, ProvStatic], QNone,
    true, false, true, true, false, false, false, false, false)
}

/** A determinate leaf with no safe-rule match (e.g. `grep -rn alpha src`). */
function DeterminateNoRuleLeaf(): Leaf {
  Leaf(3, 3, true, [ProvStatic, ProvStatic, ProvStatic], QNone,
    false, false, false, false, false, false, false, false, false)
}

/** Emit a LEAF classification row (risk + mode-ALL authorization, pre/post). */
method EmitLeafRow(id: string, l: Leaf) {
  print "AA02C3C3C1_LEAF|", id,
    "|risk=", LeafRiskName(ClassifyLeaf(l)),
    "|modeAllAuthorized=", BoolName(LeafModeAllAuthorized(l)),
    "|preFixRisk=", LeafRiskName(ClassifyLeafPreFix(l)),
    "|preFixModeAllAuthorized=", BoolName(LeafModeAllAuthorizedPreFix(l)),
    "\n";
}

/** Emit a composed REQUEST row (aggregate + post-aggregate promotion). */
method EmitRequestRow(id: string, ms: seq<Member>, ls: seq<Leaf>,
  mode: Mode, seatbelt: bool, pathBound: bool, sourceBound: bool) {
  var out := RequestOutcome(ms, ls, mode, seatbelt, pathBound, sourceBound);
  print "AA02C3C3C1_REQ|", id,
    "|decision=", DecisionName(out.0),
    "|source=", FinalSrcName(out.1),
    "|determination=", BoolName(Determination(ls, pathBound, sourceBound)),
    "|programAuthorized=", BoolName(ProgramModeAllAuthorized(ls)),
    "\n";
}

/** Emit one lifecycle row produced by `Run` over an explicit trace. */
method EmitLifeRow(id: string, r: Life, src: FinalSrc) {
  print "AA02C3C3C1_LIFE|", id,
    "|decision=", DecisionName(r.decision),
    "|source=", FinalSrcName(src),
    "|manualPublished=", r.manualPublished,
    "|approvalWaitCommitted=", r.approvalWaitCommitted,
    "|admitted=", r.admitted,
    "|terminal=", r.terminal,
    "|admittedConstraintCount=", |r.admittedConstraints|,
    "|terminalConstraintCount=", |r.terminalConstraints|,
    "\n";
}
method Main() {
  // --- LEAF classification rows (frozen synthetic-real controls) -----------
  EmitLeafRow("STATIC_LITERAL_SINGLE_QUOTED", QuotedAlternationLeaf(QSingle));
  EmitLeafRow("STATIC_LITERAL_DOUBLE_QUOTED", QuotedAlternationLeaf(QDouble));
  EmitLeafRow("DYNAMIC_ARGUMENT", DynamicAlternationLeaf(QDouble));
  EmitLeafRow("LEGACY_PROTOCOL", LegacyProtocolLeaf());
  EmitLeafRow("NAME_OPAQUE", NameOpaqueLeaf());
  EmitLeafRow("HARD_FLOOR_LITERAL", HardFloorLeaf());
  EmitLeafRow("SAFE_RULE", SafeRuleLeaf());
  EmitLeafRow("DETERMINATE_NO_RULE", DeterminateNoRuleLeaf());

  // --- REQUEST composed rows (aggregate + post-aggregate promotion) --------
  // single-entry literal-argument pipeline (the incident-equivalent surface)
  EmitRequestRow("LITERAL_SINGLE", [OpaqueAskMember({7, 11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf()], All, true, true, true);
  // multi-entry authorized context: literal pipeline + authorized entry
  EmitRequestRow("LITERAL_BATCH", [OpaqueAskMember({7, 11}), SafeRuleMember({11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf(), SafeRuleLeaf()], All, true, true, true);
  // prior successful pipeline control (no literal metacharacter)
  EmitRequestRow("PIPELINE_CONTROL", [OpaqueAskMember({7, 11})],
    [DeterminateNoRuleLeaf(), SafeRuleLeaf()], All, true, true, true);
  // conservative: unproven (dynamic) argument keeps the opaque refusal
  EmitRequestRow("DYNAMIC_UNPROVEN", [OpaqueAskMember({7, 11})],
    [DynamicAlternationLeaf(QDouble), SafeRuleLeaf()], All, true, true, true);
  // conservative: legacy v2 protocol keeps the opaque refusal
  EmitRequestRow("LEGACY_UNPROVEN", [OpaqueAskMember({7, 11})],
    [LegacyProtocolLeaf(), SafeRuleLeaf()], All, true, true, true);
  // conservative: opaque NAME keeps the refusal
  EmitRequestRow("NAME_OPAQUE_REQUEST", [OpaqueAskMember({7, 11})],
    [NameOpaqueLeaf(), SafeRuleLeaf()], All, true, true, true);
  // conservative: hard-floor leaf is never-auto-approve, no promotion
  EmitRequestRow("HARD_FLOOR_REQUEST", [OpaqueAskMember({7, 11})],
    [HardFloorLeaf(), SafeRuleLeaf()], All, true, true, true);
  // conservative: hard-deny member absorbs the batch
  EmitRequestRow("HARD_DENY_REQUEST", [SafeRuleMember({7}), Member(Deny, SrcHardDeny, {11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf()], All, true, true, true);
  // conservative: unbound R0 evidence / unbound parser source blocks promotion
  EmitRequestRow("UNBOUND_PATH", [OpaqueAskMember({7, 11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf()], All, true, false, true);
  EmitRequestRow("UNBOUND_SOURCE", [OpaqueAskMember({7, 11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf()], All, true, true, false);
  // prior control: all-safe multi-entry (aggregate ALLOW, no promotion needed)
  EmitRequestRow("ALL_SAFE_MULTI", [SafeRuleMember({7}), SafeRuleMember({11})],
    [SafeRuleLeaf(), SafeRuleLeaf()], All, true, true, true);
  // conservative: manual mode, literal leaf authorized but no delegated ALL
  EmitRequestRow("MANUAL_MODE", [Member(Ask, SrcManual, {7, 11})],
    [QuotedAlternationLeaf(QSingle), SafeRuleLeaf()], Manual, true, true, true);

  // --- LIFECYCLE rows (real occurrence transitions of AA-02-C3-C1) ---------
  var qAuto: seq<(int, Ev)> := [
    (801, EvDecide(QualifiedLiteralFacts())),
    (801, EvAdmitAuto),
    (801, EvTerminalize)
  ];
  EmitLifeRow("LITERAL_AUTO", Run(Initial(801), qAuto), FSrcStructuredPromotion);

  var qBatch: seq<(int, Ev)> := [
    (802, EvDecide(QualifiedLiteralFacts())),
    (802, EvAdmitAuto),
    (802, EvTerminalize)
  ];
  EmitLifeRow("LITERAL_AUTO_BATCH", Run(Initial(802), qBatch), FSrcStructuredPromotion);

  var qAsk: seq<(int, Ev)> := [
    (803, EvDecide(UnprovenLiteralFacts())),
    (803, EvManualPublish),
    (803, EvCommitApprovalWait),
    (803, EvAdmitAuto)
  ];
  EmitLifeRow("LITERAL_UNPROVEN_ASK", Run(Initial(803), qAsk), FSrcOpaqueIndeterminate);

  var qRevoked: seq<(int, Ev)> := [
    (804, EvDecide(QualifiedLiteralFacts())),
    (804, EvRevoke),
    (804, EvAdmitAuto)
  ];
  EmitLifeRow("LITERAL_REVOKED", Run(Initial(804), qRevoked), FSrcStructuredPromotion);

  var qDeny: seq<(int, Ev)> := [
    (805, EvDecide(ReqFacts(Manual, true, Opaque, false, true, true, true, {7, 11}))),
    (805, EvAdmitAuto),
    (805, EvManualPublish),
    (805, EvCommitApprovalWait),
    (805, EvManualAuthorize),
    (805, EvAdmitManual),
    (805, EvTerminalize)
  ];
  EmitLifeRow("LITERAL_HARD_DENY", Run(Initial(805), qDeny), FSrcHardDeny);
}

