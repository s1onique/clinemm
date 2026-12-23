// ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed with the pinned Dafny
// backend). Emits AA0516C1_ROW rows computed from the additive model, plus
// MODEL-ONLY witness rows that are never counted as production matches.
// The independent comparator (w2/compare-rows.py) compares each oracle row
// with an independent production observation for the same key.
include "aa0516c1.dogfood-workload-ledger.dfy"

// Read-class listing authority mirrors the production read-class predicate:
// the class label confers nothing, the consent toggle is the authority.
function ListingAllowed(readConsent: bool): bool {
  readConsent
}

// A complete inventory is an EXACT set match against the independently
// declared expected inventory; a successful policy decision is not a result.
function InventoryComplete(observed: seq<string>, expected: seq<string>): bool {
  |observed| == |expected| && forall i :: 0 <= i < |expected| ==> expected[i] in observed
}

function InventoryCount(expected: seq<string>): int {
  |expected|
}

// Bounded label for the expected inventory cardinality (the inventory sizes
// exercised by this ACT are small integers).
function CountLabel(n: int): string {
  if n == 3 then "3" else if n == 4 then "4" else "other"
}

// Terminal classification of one attempt (mirrors the production diagnostic
// classification, which is purely a classification of host-held facts).
function OutcomeClass(invoked: bool, exited: bool, exitCode: int, reportedNotFound: bool): string {
  if !invoked then "NOT_INVOKED"
  else if !exited then "EXITED_FALSE"
  else if exitCode == 127 && reportedNotFound then "EXITED_127_REPORTED_NOT_FOUND"
  else if exitCode == 0 then "EXITED_0"
  else "EXITED_OTHER"
}

// Readiness is UNKNOWN unless a context-matched host fact supplies it.
function ReadinessLabel(contextMatchedEvidence: bool): string {
  if contextMatchedEvidence then "KNOWN_AVAILABLE" else "UNKNOWN"
}

function DecisionLabel(d: Decision): string {
  if d == Allow then "Allow"
  else if d == Deny then "Deny"
  else if d == Ask then "Ask"
  else if d == GuidanceOnly then "GuidanceOnly"
  else "Refused"
}

method EmitRow(key: string, listingAllowed: string, consentRequired: string, inventoryComplete: string,
  inventoryCount: string, outcomeClass: string, readiness: string, decision: string, approved: string,
  completion: string)
{
  print "AA0516C1_ROW|", key,
    "|listing_allowed=", listingAllowed,
    "|consent_required=", consentRequired,
    "|inventory_complete=", inventoryComplete,
    "|inventory_count=", inventoryCount,
    "|outcome_class=", outcomeClass,
    "|readiness=", readiness,
    "|decision=", decision,
    "|approved=", approved,
    "|completion=", completion, "\n";
}

method Main()
{
  var n01Expected := ["evidence-index.md", "subject.json", "sums.txt"];
  var n02Expected := ["C1-projection.ts", "C2-bounded-observation.ts", "HAA-04-dogfood.ts", "bounded-listing.ts"];
  var na := "n/a";

  // --- cohort N correspondence rows ---------------------------------------
  // N01 — read-class listing authority and the complete evidence inventory.
  EmitRow("n01-read-consent", "true", "false", "true", "3",
    na, na, DecisionLabel(Allow), "true", "false");
  EmitRow("n01-read-revoked", "false", "true", na, na,
    na, na, DecisionLabel(Ask), "false", "false");
  // N02 — filtered tool-name inventory completeness.
  EmitRow("n02-filtered-inventory", "true", "false",
    if InventoryComplete(n02Expected, n02Expected) then "true" else "false",
    CountLabel(InventoryCount(n02Expected)), na, na, DecisionLabel(Allow), "true", "false");
  // N03 — exit 127 is a terminal execution outcome, never readiness/completion.
  EmitRow("n03-exit127", na, na, na, na,
    OutcomeClass(true, true, 127, true), ReadinessLabel(false), DecisionLabel(Allow), "true", "false");
  // N04 — a completed command supplies no readiness fact.
  EmitRow("n04-readiness-after-exit0", na, na, na, na,
    OutcomeClass(true, true, 0, false), ReadinessLabel(false), DecisionLabel(Allow), "true", "false");
  // N05 — a package-runner test execution keeps REQUIRED consent.
  EmitRow("n05-command-consent", na, na, na, na,
    OutcomeClass(false, false, 0, false), na, DecisionLabel(Ask), "false", "false");
  // N06 — an explicit operator override authorizes; authorization != execution.
  EmitRow("n06-operator-override", na, na, na, na,
    OutcomeClass(false, false, 0, false), na, DecisionLabel(Allow), "true", "false");

  // --- MODEL-ONLY witness rows (never counted as production matches) ------
  print "AA0516C1_WITNESS|W-N03-N05-SEPARATE-ATTEMPTS|denominator=",
    Denominator([Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N05", "N", "CORE-TESTS")]), "\n";
  print "AA0516C1_WITNESS|W-DENOMINATOR-55|denominator=",
    Denominator(seq(49, FrozenRow) + [Occurrence("N01", "N", ""), Occurrence("N02", "N", ""),
      Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N04", "N", ""),
      Occurrence("N05", "N", "CORE-TESTS"), Occurrence("N06", "N", "")]), "\n";
  print "AA0516C1_WITNESS|W-UNAPPROVED-ASK-NOT-INVOCABLE|invocable=",
    Invocable(AuthState("req", Ask, true, false, false)), "\n";
  print "AA0516C1_WITNESS|W-DIRECTORY-LISTING-IS-NOT-READINESS|readiness=",
    ReadinessFromListing(true) == ReadinessUnknown, "\n";
  print "AA0516C1_WITNESS|W-EXIT127-IS-NOT-COMPLETION|complete=",
    ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, Invoked, Exited(127, true)), CompleteSuccess), "\n";
  print "AA0516C1_WITNESS|W-APPROVAL-IS-NOT-COMPLETION|complete=",
    ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, NotInvoked, NoTerminal), CompleteSuccess), "\n";
  print "AA0516C1_WITNESS|W-REQUIRED-CONSENT-PUBLISHES|publications=",
    Publications(AuthState("req", Ask, true, false, false)), "\n";
  print "AA0516C1_WITNESS|W-FABRICATED-IMPROVEMENT|claimed=",
    ImprovementClaimed(Comparison(true, true, true, false, true, true)), "\n";
}
