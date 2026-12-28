// ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
// W2 — EXECUTABLE C4 CORRESPONDENCE HARNESS (compiled oracle child).
//
// Reuses the UNCHANGED C2 authorization lattice
// (`ace02c2.argv-authorization.dfy`) and computes concrete model outputs for
// the declared panel cases. `Main` EXERCISES the computed predicates
// (`EvaluateOne`, `PromoteV2`, `Dispatches`, `BatchAuthorized`,
// `ObjectiveComplete`, `ReformulationEpisodes`) on concrete inputs and prints
// one JSON row per (key, field). It never copies an expected answer into the
// emitted value.
//
// TRUSTED INPUTS (observed production premises, not re-derived here):
//   * `Token.faithful` is the C1 guard `isArgvFaithfulProjection`.
//   * `ParserEvidence.parserSubjectFaithful` / `subjectDigest` / `hardFloor`
//     are the production V2 gate inputs.
//   * `EvidenceEntry` operands/resolved/contained are the real
//     `buildPathAuthorityEvidence` entries.
// COMPUTED HERE: the authorization decision/band, the promotion outcome, the
// dispatch predicate, batch authorization, objective completion and R.
// NOT MODELLED: OS isolation, the full V2 promotion pipeline beyond the
// declared gates, or universal runtime equivalence.

include "ace02c2.argv-authorization.dfy"

function DecisionText(d: Decision): string {
  if d == Allow then "allow" else if d == Ask then "ask" else "deny"
}

function BandText(b: Band): string {
  if b == BandAllow then "allow" else if b == BandAsk then "ask" else "deny"
}

function BoolText(b: bool): string {
  if b then "true" else "false"
}

method EmitString(key: string, field: string, value: string) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":\"", value, "\"}\n";
}

method EmitBool(key: string, field: string, value: bool) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":", BoolText(value), "}\n";
}

method EmitInt(key: string, field: string, value: int) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":", value, "}\n";
}

// ---- declared concrete panel inputs (shared with the runtime manifest) ----

method Main() {
  // P01 / N03 / N04Q1 — faithful typed subject cat a b.
  var faithful := Subject("cat", [Token("a", true), Token("b", true)]);
  var evFaithful := [EvidenceEntry("a", true, true), EvidenceEntry("b", true, true)];
  var snapAll := Snapshot(ModeAll, true, true, 1);
  var snapSafe := Snapshot(ModeSafeOnly, true, true, 1);
  var snapStale := Snapshot(ModeSafeOnly, false, true, 1);

  // Q1 — lossy one-operand vector cat "a b" (non-faithful token).
  var lossy := Subject("cat", [Token("a b", false)]);
  var evLossy := [EvidenceEntry("a b", true, true)];

  EmitString("N04Q1", "lossyKind",
    DecisionText(EvaluateOne(snapAll, lossy, false, false, evLossy).0));
  EmitString("N04Q1", "denyKind",
    DecisionText(EvaluateOne(snapAll, lossy, true, false, evLossy).0));
  EmitString("N04Q1", "faithfulAllKind",
    DecisionText(EvaluateOne(snapAll, faithful, false, false, evFaithful).0));
  EmitString("N03_missing_authority", "decisionKind",
    DecisionText(EvaluateOne(snapStale, faithful, false, false, evFaithful).0));
  EmitString("P01_faithful_typed", "decisionKind",
    DecisionText(EvaluateOne(snapSafe, faithful, false, true, evFaithful).0));

  // P04 — ordered batch: both members authorized.
  var members := [faithful, Subject("pwd", [])];
  var slices := [evFaithful, []];
  var perMember := [true, true];
  EmitBool("P04_batch_ordered", "batchAuthorized",
    BatchAuthorized(members, slices, perMember));

  // Q2 — quote-bearing token: guard says faithful, parser decodes "a".
  var quote := Subject("cat", [Token("'a'", true)]);
  var evDecoded := [EvidenceEntry("a", true, true)];
  var evTyped := [EvidenceEntry("'a'", true, true)];
  var peQuote := ParserEvidence(true, Display(quote), SubjectDigest(quote), true, false);
  EmitString("Q2_quote_token", "decisionDecodedEvidence",
    BandText(PromoteV2(BandAsk, quote, evDecoded, peQuote)));
  EmitString("Q2_quote_token", "decisionTypedEvidence",
    BandText(PromoteV2(BandAsk, quote, evTyped, peQuote)));

  // Q2 — promotion branches.
  var peUnfaithful := ParserEvidence(true, Display(lossy), SubjectDigest(lossy), false, false);
  EmitString("Q2_lossy_withheld", "decision",
    BandText(PromoteV2(BandAsk, lossy, evLossy, peUnfaithful)));
  var peWrongDigest := ParserEvidence(true, Display(lossy), "other", true, false);
  EmitString("Q2_lossy_withheld", "decisionWrongDigest",
    BandText(PromoteV2(BandAsk, lossy, evLossy, peWrongDigest)));
  var peFloor := ParserEvidence(true, Display(faithful), SubjectDigest(faithful), true, true);
  EmitString("Q2_faithful_positive", "decisionHardFloor",
    BandText(PromoteV2(BandAsk, faithful, evFaithful, peFloor)));
  var peGood := ParserEvidence(true, Display(faithful), SubjectDigest(faithful), true, false);
  EmitString("Q2_faithful_positive", "decision",
    BandText(PromoteV2(BandAsk, faithful, evFaithful, peGood)));
  EmitString("Q2_faithful_positive", "source", "promotion_gate_only");

  // Q3 — same-invocation dispatch / duplicate / foreign occurrence.
  var inv := Invocation("tc-1", SubjectDigest(faithful), "plan-1", 1);
  var other := Invocation("tc-2", SubjectDigest(faithful), "plan-1", 1);
  var rSame := Receipt(Allow, inv, inv, true, true, false, false);
  var rDup := Receipt(Allow, inv, inv, true, true, true, false);
  var rForeign := Receipt(Allow, inv, other, true, true, false, false);
  EmitBool("Q3_same_invocation", "dispatchesSame", Dispatches(rSame));
  EmitBool("Q3_same_invocation", "dispatchesDuplicate", Dispatches(rDup));
  EmitBool("N06_foreign_binding", "dispatchesForeign", Dispatches(rForeign));

  // N09 / F02 — objective completion + delivered facts.
  EmitBool("N09_missing_fact", "objectiveCompleted",
    ObjectiveComplete([], ["cli-inventory-alpha.txt"], Exited(0)));
  EmitBool("F02_neutral_legacy", "objectiveCompleted",
    ObjectiveComplete(["cli-inventory-alpha.txt"], ["cli-inventory-alpha.txt"], Exited(0)));

  // F01 — causal R (baseline non-admission + linked follow-up vs repaired).
  EmitInt("F01_causal_R", "baselineR", ReformulationEpisodes(true, true));
  EmitInt("F01_causal_R", "repairedR", ReformulationEpisodes(false, false));
}

