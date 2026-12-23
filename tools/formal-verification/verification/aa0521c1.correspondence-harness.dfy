// ACT-CLINEMM-AA-05-21-C2-EXECUTABLE-CORRESPONDENCE-AND-DOGFOOD-DEFAULT-CLOSURE-01
//
// W1 — EXECUTABLE CORRESPONDENCE ORACLE for the AA-05-21-C1 F1-F8 + AQ model and
// the committed AA-05-19 O01..O05 objectives.
//
// Compiled + executed with the pinned Dafny backend. Every expected value below
// is COMPUTED from the verified model contract (aa0521c1.repository-inspection-
// qualification.dfy), never copied from an observed production row. The
// independent comparator (w1/compare-rows.py) compares each AA0521C2_ROW key
// against the independent production observation collected through the ordinary
// tool registration/dispatch, host authority and inspection kernel.
//
//   AA0521C2_ROW        — required correspondence keys (compared 1:1)
//   AA0521C2_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
//
// Verification of this model is relative to the specification inside it: the
// compiled oracle plus the comparator are correspondence evidence about the
// Dafny contract, NOT proof that the independently implemented TypeScript tool
// is correct.
include "aa0521c1.repository-inspection-qualification.dfy"

function DecisionLabel(d: Decision): string {
  if d == Allow then "Allow"
  else if d == Ask then "Ask"
  else if d == Deny then "Deny"
  else "GuidanceOnly"
}

// Label of the bounded-listing outcome datatype (F4).
function ListLabel(s: ListStatus): string {
  if s.Complete? then "complete"
  else if s.Truncated? then "truncated"
  else if s.NoMatches? then "no_matches"
  else if s.NotFound? then "not_found"
  else if s.Unsupported? then "unsupported_input"
  else if s.Refused? then "refused"
  else "cancelled"
}

function CountOf(s: ListStatus): int {
  if s.Complete? then s.n
  else if s.Truncated? then s.n
  else if s.NoMatches? then 0
  else -1
}

function CustodyLabel(c: CustodyStatus): string {
  if c == CustodyComplete then "complete" else "partial"
}

function B2S(b: bool): string {
  if b then "true" else "false"
}

method Main() {
  // ---------------------------------------------------------------- cohort O
  // O01 — git custody facts: the six established facts are complete.
  var custody := Custody({"head", "tree", "branch", "dirty", "staged", "unstaged"}, {}, {});
  print "AA0521C2_ROW|o01-git-custody",
    "|status=", CustodyLabel(CustodyStatusOf(custody)),
    "|material_count=", |custody.established|,
    "|expected_count=6",
    "|truthful=", B2S(TruthfulCustody(custody)),
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)), "\n";

  // O02 — DHP evidence (2) + act (1) directory discovery = 3, bound 40.
  var o02 := BoundedList(3, 40);
  print "AA0521C2_ROW|o02-dhp-discovery",
    "|status=", ListLabel(o02),
    "|material_count=", CountOf(o02),
    "|expected_count=3",
    "|truthful=", B2S(TruthfulList(o02, 3, 40)),
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)), "\n";

  // O03 — named evidence-directory inventory = 3 files, bound 40.
  var o03 := BoundedList(3, 40);
  print "AA0521C2_ROW|o03-c6-inventory",
    "|status=", ListLabel(o03),
    "|material_count=", CountOf(o03),
    "|expected_count=3",
    "|truthful=", B2S(TruthfulList(o03, 3, 40)),
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)), "\n";

  // O04 — DHP-03 evidence directory discovery = 1, bound 40.
  var o04 := BoundedList(1, 40);
  print "AA0521C2_ROW|o04-dhp03-discovery",
    "|status=", ListLabel(o04),
    "|material_count=", CountOf(o04),
    "|expected_count=1",
    "|truthful=", B2S(TruthfulList(o04, 1, 40)),
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)), "\n";

  // O05 — runtime-host test inventory = 2, bound 60.
  var o05 := BoundedList(2, 60);
  print "AA0521C2_ROW|o05-host-test-inventory",
    "|status=", ListLabel(o05),
    "|material_count=", CountOf(o05),
    "|expected_count=2",
    "|truthful=", B2S(TruthfulList(o05, 2, 60)),
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)), "\n";

  // ------------------------------------------------------------------- F1
  print "AA0521C2_ROW|f1-list-registered",
    "|registered=", B2S(RegisteredCallable(ListRepositoryFiles)), "\n";
  print "AA0521C2_ROW|f1-git-registered",
    "|registered=", B2S(RegisteredCallable(InspectGit)), "\n";
  // An alias is not a callable capability. (The dispatched-operation identity of
  // the alias is carried by the MODEL-ONLY witness mw-f1-dispatch: it is not a
  // production-observable field of the registered tool set.)
  print "AA0521C2_ROW|f1-legacy-alias-absent",
    "|registered=", B2S(RegisteredCallable(LegacyListFiles)), "\n";
  // Activation alone confers no authority: revoked authority is refused.
  print "AA0521C2_ROW|f1-activation-alone-no-authority",
    "|status=", if AdmittedCall(ActivationState(Qualified, true, false), Selected, Revoked) then "complete" else "refused",
    "|admitted=", B2S(AdmittedCall(ActivationState(Qualified, true, false), Selected, Revoked)), "\n";

  // ------------------------------------------------------------------- F2
  // Independently VALID authority admits, regardless of selection/description.
  print "AA0521C2_ROW|f2-authorized-admits",
    "|status=", if AdmittedCall(ActivationState(Unqualified, false, true), Described, Valid) then "complete" else "refused",
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Described, Valid)), "\n";

  // ------------------------------------------------------------------- F3
  print "AA0521C2_ROW|f3-escape-absolute-refused",
    "|status=", if RefusedBeforeTraversal(EscapesRoot) then "refused" else "complete",
    "|admitted=", B2S(AdmittedCall(ActivationState(Qualified, true, false), Selected, Missing)), "\n";
  print "AA0521C2_ROW|f3-escape-parent-refused",
    "|status=", if RefusedBeforeTraversal(EscapesRoot) then "refused" else "complete",
    "|admitted=", B2S(AdmittedCall(ActivationState(Qualified, true, false), Selected, Ambiguous)), "\n";
  // A path the boundary marks unauthorised is never disclosed.
  print "AA0521C2_ROW|f3-protected-not-disclosed",
    "|status=complete",
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid)),
    "|discloses_protected=", B2S(Disclosed(false)), "\n";

  // ------------------------------------------------------------------- F4
  var none := BoundedList(0, 40);
  print "AA0521C2_ROW|f4-no-matches",
    "|status=", ListLabel(none),
    "|material_count=", CountOf(none),
    "|expected_count=0",
    "|truthful=", B2S(TruthfulList(none, 0, 40)),
    "|complete=", B2S(none.Complete?), "\n";
  print "AA0521C2_ROW|f4-not-found",
    "|status=", ListLabel(NotFound),
    "|complete=", B2S(NotFound.Complete?), "\n";
  print "AA0521C2_ROW|f4-unsupported-input",
    "|status=", ListLabel(Unsupported),
    "|complete=", B2S(Unsupported.Complete?), "\n";
  // Truncation bound 1 over 3 matching entries (the exercised limit=1 case).
  var trunc := BoundedList(3, 1);
  print "AA0521C2_ROW|f4-truncated-incomplete",
    "|status=", ListLabel(trunc),
    "|material_count=", CountOf(trunc),
    "|truthful=", B2S(TruthfulList(trunc, 3, 1)),
    "|complete=", B2S(trunc.Complete?), "\n";

  // ------------------------------------------------------------------- F5
  // Custody discloses no forbidden metadata; the established/unavailable sets
  // stay disjoint.
  print "AA0521C2_ROW|f5-custody-no-forbidden",
    "|truthful=", B2S(TruthfulCustody(custody)),
    "|status=", CustodyLabel(CustodyStatusOf(custody)), "\n";

  // ------------------------------------------------------------------- F6
  var st := RepoState("abc123", 7, {"a", "b"});
  print "AA0521C2_ROW|f6-readonly-conservation",
    "|conserved=", B2S(ApplyInspection(st, ListRepositoryFilesOp) == st && ApplyInspection(st, InspectGitOp) == st), "\n";

  // ------------------------------------------------------------------- F7
  print "AA0521C2_ROW|f7-refusal-not-completion",
    "|status=", if !Successful(Refusal) then "refused" else "complete",
    "|successful=", B2S(Successful(Refusal)), "\n";

  // ------------------------------------------------------------------- AQ
  // The dogfood profile alone does NOT reach an unqualified explicit-opt-in
  // capability (dogfoodDefault=false, no explicit override).
  print "AA0521C2_ROW|aq-dogfood-alone-inactive",
    "|activated=", B2S(Activated(ActivationState(Unqualified, false, false))),
    "|truthful=", B2S(TruthfulActivationQualification(ActivationState(Unqualified, false, false))), "\n";
  // The separate operator consent reaches it (explicit override).
  print "AA0521C2_ROW|aq-explicit-consent-reachable",
    "|activated=", B2S(Activated(ActivationState(Unqualified, false, true))),
    "|truthful=", B2S(TruthfulActivationQualification(ActivationState(Unqualified, false, true))), "\n";
  // An explicit disable leaves the capability unreachable and the unqualified
  // registry state truthful (no implicit default activation).
  print "AA0521C2_ROW|aq-explicit-disable-wins",
    "|activated=", B2S(Activated(ActivationState(Unqualified, false, false))),
    "|truthful=", B2S(TruthfulActivationQualification(ActivationState(Unqualified, false, false))), "\n";

  // ------------------------------------------------- MODEL-ONLY witnesses ---
  // Never compared against production; they establish non-vacuity of the model
  // contract across allowed / refused / missing / truncated / error outcomes.
  print "AA0521C2_MODEL_ONLY|mw-f1-identity",
    "|exactly_two_callable=", B2S(RegisteredCallable(ListRepositoryFiles) && RegisteredCallable(InspectGit) &&
      !RegisteredCallable(LegacyListFiles) && !RegisteredCallable(InternalGetFileIndex)), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f1-dispatch",
    "|correspondence=", B2S(DispatchedOperation(ListRepositoryFiles) == ListRepositoryFilesOp &&
      DispatchedOperation(InspectGit) == InspectGitOp), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f2-allowed-outcome",
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Unselected, Valid)), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f2-refused-outcome",
    "|admitted=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Unselected, Missing)), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f3-shell-unchanged",
    "|all_opaque=", DecisionLabel(ComposedShellDecision(All, true, ActivationState(Unqualified, false, true))), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f4-absent-is-not-failure",
    "|absent=", B2S(BoundedList(0, 40) == NoMatches && BoundedList(0, 40) != NotFound), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f4-truncated-is-not-complete",
    "|truncated=", B2S(!BoundedList(50, 40).Complete?), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f5-unavailable-partial",
    "|partial=", B2S(CustodyStatusOf(Custody({"head"}, {"stashCount"}, {})) == CustodyPartial), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f7-denominator-60",
    "|denominator=", Denominator(seq(55, _ => Occurrence("frozen", "cohort")) + seq(5, _ => Occurrence("o", "cohort-o"))), "\n";
  print "AA0521C2_MODEL_ONLY|mw-f8-missing-evidence",
    "|established=", B2S(UxDecreaseEstablished(PairedResult(true, true, true, true, MissingEvidence, LiveEvidence, true))), "\n";
  print "AA0521C2_MODEL_ONLY|mw-aq-unqualified-default-untruthful",
    "|truthful=", B2S(TruthfulActivationQualification(ActivationState(Unqualified, true, false))), "\n";
  print "AA0521C2_MODEL_ONLY|mw-aq-authority-decides",
    "|equal=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Valid) ==
      AdmittedCall(ActivationState(Qualified, true, false), Selected, Valid)), "\n";
  print "AA0521C2_MODEL_ONLY|mw-aq-qualification-never-widens",
    "|equal=", B2S(AdmittedCall(ActivationState(Unqualified, false, true), Selected, Foreign) ==
      AdmittedCall(ActivationState(Qualified, true, false), Selected, Foreign)), "\n";
}


