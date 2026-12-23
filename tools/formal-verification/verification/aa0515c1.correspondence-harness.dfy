// ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed with the pinned
// Dafny backend). Emits AA0515C1_ROW rows computed from the additive model.
// This proves nothing about production by itself: the independent comparator
// (w2/correspondence-compare.ts) compares each oracle row with an independent
// production observation for the same key and context.
include "aa0515c1.corpus-delivery-accounting.dfy"

// The frozen bounded-delivery contract for the avoidable opaque-composition
// class (mirrors the production predicate: structure only, never raw text).
function AvoidableComposition(source: string, mode: string, classes: seq<string>): bool {
  source == "host_mode_all_opaque_authority_indeterminate" && mode == "all" && |classes| > 0 &&
    forall i :: 0 <= i < |classes| ==>
      (classes[i] == "composition-leaf-refusal" || classes[i] == "cwd-composition-ineligible")
}

function DeliveryKey(kind: Decision, source: string, mode: string, classes: seq<string>): string {
  if kind == Allow then "Allowed"
  else if kind == Deny then "Denied"
  else if AvoidableComposition(source, mode, classes) then "GuidanceOnly"
  else "CardPublished"
}

function PublicationsFor(delivery: string): int {
  if delivery == "CardPublished" then 1 else 0
}

function ApprovedFor(delivery: string): bool {
  delivery == "Allowed"
}

method EmitRow(key: string, kind: Decision, source: string, mode: string, classes: seq<string>)
{
  var delivery := DeliveryKey(kind, source, mode, classes);
  print "AA0515C1_ROW|", key, "|delivery=", delivery,
    "|publications=", PublicationsFor(delivery),
    "|approved=", ApprovedFor(delivery), "\n";
}

method Main()
{
  // --- the delivery transition rows (required correspondence keys) ---------
  EmitRow("avoidable-leaf", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["composition-leaf-refusal"]);
  EmitRow("avoidable-cwd", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["cwd-composition-ineligible"]);
  EmitRow("avoidable-both", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["composition-leaf-refusal", "cwd-composition-ineligible"]);
  EmitRow("unbound-path", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["path-authority-unbound"]);
  EmitRow("indeterminate", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["indeterminate-unknown"]);
  EmitRow("mixed", Ask, "host_mode_all_opaque_authority_indeterminate", "all",
    ["composition-leaf-refusal", "path-authority-unbound"]);
  EmitRow("absent-class", Ask, "host_mode_all_opaque_authority_indeterminate", "all", []);
  EmitRow("mode-manual", Ask, "host_mode_all_opaque_authority_indeterminate", "manual",
    ["composition-leaf-refusal"]);
  EmitRow("mode-safe-only", Ask, "host_mode_all_opaque_authority_indeterminate", "safe-only",
    ["composition-leaf-refusal"]);
  EmitRow("source-manual", Ask, "host_mode_manual", "all", ["composition-leaf-refusal"]);
  EmitRow("source-safe-only", Ask, "host_mode_safe_only_fallthrough", "all", ["composition-leaf-refusal"]);
  EmitRow("allow-all", Allow, "host_mode_all", "all", ["composition-leaf-refusal"]);
  EmitRow("deny-hard", Deny, "execution_plan_invalid", "all", ["composition-leaf-refusal"]);

  // --- MODEL-ONLY witness rows (never counted as production matches) ------
  print "AA0515C1_WITNESS|W-GUIDANCE-CONFERS-NO-AUTHORITY|confers=",
    ConfersAuthority(GuidanceOnly), "\n";
  print "AA0515C1_WITNESS|W-REQUIRED-CONSENT-NOT-INVOCABLE|invocable=",
    Invocable(RequestState(true, Ask, false, false)), "\n";
  print "AA0515C1_WITNESS|W-REFUSED-NOT-COMPLETE|complete=",
    SuccessfulComplete(Refused), "\n";
  print "AA0515C1_WITNESS|W-STALE-EVIDENCE-REJECTED|satisfies=",
    Satisfies(Observation("read", "ctx", false, ValidResult), "read", "ctx"), "\n";
  print "AA0515C1_WITNESS|W-IMPROVEMENT-NEEDS-COMPARISON|claimed=",
    ImprovementClaimed(Comparison(true, false, true, true, true, true)), "\n";
  print "AA0515C1_WITNESS|W-SOURCE-NOT-NATIVE|native=",
    EstablishesNativeEnforcement(SourceProbe), "\n";
}
