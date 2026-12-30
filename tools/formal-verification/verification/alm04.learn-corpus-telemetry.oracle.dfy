/**
 * ACT-CLINEMM-ALM-04 (W2) — compiled oracle harness for the additive bounded
 * Learn-corpus telemetry model.
 *
 * It evaluates the SAME pure model functions over a declared roster of raw
 * vectors and prints one deterministic tab-separated row per vector. No
 * expected answer is imported into the model, and the model is never fed a
 * pre-computed classification — each row is computed from the raw Facts /
 * Corpus / Window / Receipt values.
 *
 * Named rows are the oracle input for the W3 D arm.
 */

include "alm04.learn-corpus-telemetry.dfy"

import opened Alm04Telemetry

datatype NamedFacts = NamedFacts(name: string, facts: Facts, corpus: Corpus)

function ClassName(c: Classification): string {
  match c
  case Match => "MATCH"
  case NewFacts => "NEW_FACTS"
  case Divergence => "DIVERGENCE"
  case Incomparable => "INCOMPARABLE"
}

function CovName(s: CoverageStatus): string {
  match s
  case Complete => "COMPLETE"
  case ObservedLowerBound => "OBSERVED_LOWER_BOUND"
  case UnavailableCoverage => "UNAVAILABLE"
}

function DecisionName(d: Decision): string {
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
  case UnknownDecision => "unknown"
}

function ParserName(p: ParserCat): string {
  match p
  case Structured => "structured"
  case Opaque => "opaque"
  case Invalid => "invalid"
  case Unavailable => "unavailable"
  case UnknownParser => "unknown_parser"
}

function OutcomeName(o: Outcome): string {
  match o
  case Execute => "execute"
  case Refuse => "refuse"
  case Reformulate => "reformulate"
  case Ordinary => "ordinary"
}

function Row(n: NamedFacts): string {
  var f := n.facts;
  n.name + "\t" + ClassName(Classify(f, n.corpus)) + "\t" +
  DecisionName(f.governingDecision) + "\t" + ParserName(f.parser) + "\t" +
  OutcomeName(f.outcome) + "\t" +
  (if Comparable(f) then "comparable" else "incomparable") + "\t" +
  (if IsSafeToken(f.source) then f.source else "redacted") + "\t" +
  (if CandidateEligible(Classify(f, n.corpus)) then
     CandidateDisposition(Classify(f, n.corpus)) else "NOT_A_CANDIDATE")
}

method Main() {
  var askSrc := "host_mode_all_opaque_authority_indeterminate";
  var verifiedCorpus := Corpus(Verified, [CorpusCase(askSrc, Ask)]);
  var unverifiedCorpus := Corpus(UnavailableCorpus, [CorpusCase(askSrc, Ask)]);
  var incompatibleCorpus := Corpus(IncompatibleCorpus, [CorpusCase(askSrc, Ask)]);
  var ambiguousCorpus := Corpus(Verified, [CorpusCase(askSrc, Ask), CorpusCase(askSrc, Allow)]);

  var roster := [
    // Q04 — exact comparable known case in the verified corpus (MATCH).
    NamedFacts("Q04_exact_match", Facts(Ask, askSrc, Opaque, Execute), verifiedCorpus),
    // Q05 — complete comparable facts absent from the verified corpus (NEW_FACTS).
    NamedFacts("Q05_new_facts", Facts(Deny, "host_hard_deny", Opaque, Refuse), verifiedCorpus),
    // Q06 — comparable known source with a different observed outcome (DIVERGENCE).
    NamedFacts("Q06_divergence", Facts(Allow, askSrc, Opaque, Execute), verifiedCorpus),
    // Q13 — unverified / incompatible / ambiguous corpus (always INCOMPARABLE).
    NamedFacts("Q13_unverified", Facts(Ask, askSrc, Opaque, Execute), unverifiedCorpus),
    NamedFacts("Q13_incompatible", Facts(Ask, askSrc, Opaque, Execute), incompatibleCorpus),
    NamedFacts("Q13_ambiguous", Facts(Ask, askSrc, Opaque, Execute), ambiguousCorpus),
    // Q14 — redacted / lossy projection (INCOMPARABLE, never a match).
    NamedFacts("Q14_redacted", Facts(Ask, "", Opaque, Execute), verifiedCorpus),
    NamedFacts("Q14_free_text", Facts(Ask, "rm -rf /tmp", Opaque, Execute), verifiedCorpus),
    NamedFacts("Q14_unknown_parser", Facts(Ask, askSrc, UnknownParser, Execute), verifiedCorpus)
  ];
  var i := 0;
  while i < |roster| {
    print Row(roster[i]), "\n";
    i := i + 1;
  }
  print "COVERAGE\t", CovName(Coverage(NoWindow, 0)), "\n";
  print "COVERAGE\t", CovName(Coverage(NoWindow, 3)), "\n";
  print "COVERAGE\t", CovName(Coverage(SomeWindow(Window(true, true, false, 0, 0)), 0)), "\n";
  print "COVERAGE\t", CovName(Coverage(SomeWindow(Window(true, true, false, 1, 0)), 0)), "\n";
  print "EXPORT\t", ExportState(NoReceipt), "\n";
  print "EXPORT\t", ExportState(SomeReceipt(Receipt("s", "d", "d", "s", true, false, false, false))), "\n";
  print "EXPORT\t", ExportState(SomeReceipt(Receipt("s", "d", "e", "s", true, false, false, false))), "\n";
  print "EXPORT\t", ExportState(SomeReceipt(Receipt("s", "d", "d", "s", true, true, false, false))), "\n";
  print "SEAL\t", Seal(Unsealed, "f", 1).footer, "\n";
}
