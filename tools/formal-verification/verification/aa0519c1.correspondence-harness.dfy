// ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed with the pinned Dafny
// backend). Emits AA0519C1_ROW rows computed from the additive model, plus
// MODEL-ONLY witness rows that are never counted as production matches.
// The independent comparator (w2/compare-rows.py) compares each oracle row
// with an independent production observation for the same key.
include "aa0519c1.dhp-repository-inspection.dfy"

function DecisionLabel(d: Decision): string {
  if d == Allow then "Allow"
  else if d == Ask then "Ask"
  else if d == Deny then "Deny"
  else "GuidanceOnly"
}

function StatusLabel(s: Status): string {
  if s.Complete? then "Complete"
  else if s.Truncated? then "Truncated"
  else if s.Absent? then "Absent"
  else if s.Malformed? then "Malformed"
  else "Failed"
}

// The observed material count is a bounded label over the exercised sizes.
function CountLabel(s: Status): string {
  if s.Complete? then
    if s.n == 1 then "1"
    else if s.n == 2 then "2"
    else if s.n == 3 then "3"
    else if s.n == 6 then "6"
    else "other"
  else if s.Absent? then "0"
  else "n/a"
}

method EmitRow(key: string, shellDecision: string, shellAdmitted: string, publications: string,
  typedAllowed: string, status: string, materialCount: string, expectedCount: string,
  truthful: string)
{
  print "AA0519C1_ROW|", key,
    "|shell_decision=", shellDecision,
    "|shell_admitted=", shellAdmitted,
    "|publications=", publications,
    "|typed_allowed=", typedAllowed,
    "|status=", status,
    "|material_count=", materialCount,
    "|expected_count=", expectedCount,
    "|truthful=", truthful, "\n";
}

method Main()
{
  var na := "n/a";
  // The trace-bound shapes are opaque compositions under task-scoped ALL:
  // the model's governing decision for every one of them is ASK.
  var shell := ShellDecision(All, true);
  var typed := ReadAllowed(true);

  // --- cohort O correspondence rows ---------------------------------------
  // O01 — git custody facts (state, branch, head_sha, dirty, staged, unstaged).
  var o01 := BoundedListing(6, 40);
  EmitRow("o01-git-custody", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(o01), CountLabel(o01), "6",
    if Truthful(o01, 6, 40) then "true" else "false");

  // O02 — DHP evidence/act directory discovery (2 evidence + 1 act = 3).
  var o02 := BoundedListing(3, 40);
  EmitRow("o02-glob-discovery", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(o02), CountLabel(o02), "3",
    if Truthful(o02, 3, 40) then "true" else "false");

  // O03 — named evidence directory inventory (3 files, bound 40).
  var o03 := BoundedListing(3, 40);
  EmitRow("o03-directory-inventory", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(o03), CountLabel(o03), "3",
    if Truthful(o03, 3, 40) then "true" else "false");

  // O04 — DHP-03 evidence directory discovery (1 match).
  var o04 := BoundedListing(1, 40);
  EmitRow("o04-wildcard-dhp03", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(o04), CountLabel(o04), "1",
    if Truthful(o04, 1, 40) then "true" else "false");

  // O05 — runtime/host test inventory (2 tests, bound 60).
  var o05 := BoundedListing(2, 60);
  EmitRow("o05-host-test-inventory", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(o05), CountLabel(o05), "2",
    if Truthful(o05, 2, 60) then "true" else "false");

  // Absent match — a glob with no match is ABSENT, not a failure.
  var absent := BoundedListing(0, 40);
  EmitRow("o06-absent-match", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(absent), CountLabel(absent), "0",
    if Truthful(absent, 0, 40) then "true" else "false");

  // Truncation — a listing over the bound is TRUNCATED, never complete.
  var trunc := BoundedListing(50, 32);
  EmitRow("o07-truncated-budget", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(trunc), na, na,
    if Truthful(trunc, 50, 32) then "true" else "false");

  // Malformed document — MALFORMED, never an empty result.
  var mal := ParseOutcome(false, 0, 40);
  EmitRow("o08-malformed-document", DecisionLabel(shell), "false", "1", "true",
    StatusLabel(mal), na, na,
    if mal == Malformed then "true" else "false");

  // --- MODEL-ONLY witness rows (never counted as production matches) ------
  print "AA0519C1_WITNESS|W-DENOMINATOR-60|denominator=",
    Denominator(seq(55, FrozenRow) + seq(5, NewRow)), "\n";
  print "AA0519C1_WITNESS|W-TASK-ALL-OPAQUE-ASK|decision=",
    DecisionLabel(ShellDecision(All, true)), "\n";
  print "AA0519C1_WITNESS|W-READ-CLASS-FAILS-CLOSED|allowed=", ReadAllowed(false), "\n";
  print "AA0519C1_WITNESS|W-ABSENT-IS-NOT-FAILURE|absent=",
    BoundedListing(0, 40) == Absent && BoundedListing(0, 40) != Failed, "\n";
  print "AA0519C1_WITNESS|W-TRUNCATED-IS-NOT-COMPLETE|truncated=",
    !BoundedListing(50, 40).Complete?, "\n";
  print "AA0519C1_WITNESS|W-GUIDANCE-NEVER-ADMITS|admitted=",
    Admitted(Auth(GuidanceOnly, false, true, false)), "\n";
  print "AA0519C1_WITNESS|W-UNAPPROVED-ASK-PUBLISHES|publications=",
    Publications(Auth(Ask, true, false, false)), "\n";
  print "AA0519C1_WITNESS|W-ADMISSION-IS-NOT-COMPLETION|complete=",
    ObjectiveComplete(Row("o02-glob-discovery", Allow, true, 0, true, Absent, 0, 3)), "\n";
  print "AA0519C1_WITNESS|W-COMPLETE-ROW-IS-COMPLETE|complete=",
    ObjectiveComplete(Row("o03-directory-inventory", Ask, false, 1, true, Complete(3), 3, 3)), "\n";
  print "AA0519C1_WITNESS|W-MISMATCH-IS-NOT-COMPLETE|equal=",
    MaterialEqual(Row("o03-directory-inventory", Ask, false, 1, true, Complete(3), 4, 3)), "\n";
}
