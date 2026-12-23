// ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE ORACLE — executes the verified successor model.
// PROVES NOTHING about production. Emits AA0511C1_ROW oracle rows computed by
// the verified pure functions `Classify` and `Inspect` for a frozen roster of
// INERT abstract facts and for the 25 frozen incident occurrence keys.
//
// The executed comparator
//   tools/formal-verification/verification/aa0511c1.correspondence-check.ts
// compares each emitted row with the REAL observed row produced by the
// production/evidence seams (aa0511c1.correspondence-observe.ts) for the same
// case key. MODEL-ONLY facts are never counted as production matches.
include "aa0511c1.context-correspondence.dfy"

function LabelName(l: Label): string
{
  match l
  case Correlated => "correlated"
  case CounterfactualOnly => "counterfactual_only"
  case ContextUnavailable => "context_unavailable"
}

function EvidenceName(e: EvidenceLabel): string
{
  match e
  case HistoricalObserved => "historical_observed"
  case LiveUiObserved => "live_ui_observed"
  case CounterfactualSafeOnly => "counterfactual_safe_only"
  case SyntheticReal => "synthetic_real"
  case Unobservable => "unobservable"
}

function StatusName0511(s: Status): string
{
  match s
  case Complete => "complete"
  case Truncated => "truncated"
  case Malformed => "malformed"
  case Missing => "missing"
  case Ambiguous => "ambiguous"
  case Unsupported => "unsupported"
  case Refused => "refused"
}

/** One evidence-correspondence row. */
method EmitOccRow(key: string, o: Occ)
{
  print "AA0511C1_ROW|", key,
    "|label=", LabelName(Classify(o)),
    "|historicalEquivalent=", HistoricalEquivalenceEstablished(o),
    "|evidence=", EvidenceName(o.evidence),
    "\n";
}

/** One bounded-domain result row (inherited truthful kernel). */
method EmitDataRow(key: string, r: Request, budget: nat)
{
  var o := Inspect(r, budget);
  print "AA0511C1_DATA|", key,
    "|status=", StatusName0511(o.status),
    "|truncated=", o.truncated,
    "|bounded=", o.emittedChars <= budget,
    "\n";
}

/** One interaction-accounting row (setup interactions are counted). */
method EmitPairRow(key: string, before: Pair, after: Pair)
{
  print "AA0511C1_PAIR|", key,
    "|beforeTotal=", Total(before),
    "|afterTotal=", Total(after),
    "|improvement=", ValidImprovement(before, after),
    "\n";
}

method Main()
{
  var b := 4096;

  // --- the 25 frozen incident occurrence keys: no per-occurrence decision
  // record exists in the transcript, so the context is bound only as
  // counterfactual evidence and MUST classify as context_unavailable.
  var incidentFacts := Occ(true, true, true, false, false, false, false, false, CounterfactualSafeOnly);
  var keys := [
    "K01#0", "K01#1", "K01#2",
    "K02#0", "K02#1", "K02#2", "K02#3",
    "K03#0", "K03#1", "K03#2",
    "K04#0", "K04#1",
    "K05#0", "K05#1", "K05#2",
    "K06#0", "K06#1",
    "K07#0", "K07#1", "K07#2", "K07#3", "K07#4", "K07#5", "K07#6", "K07#7"
  ];
  for i := 0 to |keys| {
    EmitOccRow(keys[i], incidentFacts);
  }

  // --- non-vacuity witness rows (frozen abstract facts) ---
  EmitOccRow("W-MATCH", Occ(true, true, true, true, false, true, true, true, HistoricalObserved));
  EmitOccRow("W-MISMATCH", Occ(true, true, true, true, true, true, true, true, HistoricalObserved));
  EmitOccRow("W-UNAVAILABLE", Occ(true, true, true, false, false, false, false, true, CounterfactualSafeOnly));
  EmitOccRow("W-COUNTERFACTUAL", Occ(true, true, true, true, false, true, true, true, CounterfactualSafeOnly));
  EmitOccRow("W-SUBJECT-UNBOUND", Occ(true, false, true, true, false, true, true, true, HistoricalObserved));

  // --- bounded-domain rows (inherited kernel) ---
  EmitDataRow("D-COMPLETE", Request(Shape, true, true, true, true, 0, true, true), b);
  EmitDataRow("D-MALFORMED", Request(Excerpt, true, false, true, true, 0, true, true), b);
  EmitDataRow("D-MISSING", Request(Count, true, true, false, true, 0, true, true), b);
  EmitDataRow("D-AMBIGUOUS", Request(Record, true, true, true, true, 2, true, true), b);
  EmitDataRow("D-TRUNCATED", Request(Excerpt, true, true, true, true, 0, false, true), b);
  EmitDataRow("D-REFUSED", Request(Count, false, true, true, true, 0, true, true), b);
  EmitDataRow("D-UNSUPPORTED", Request(Record, true, true, true, false, 0, true, true), b);

  // --- interaction-accounting rows (setup interactions are counted) ---
  EmitPairRow("P-EQUIV", Pair(1, 1, true, true, true, true, true), Pair(1, 0, true, true, true, true, true));
  EmitPairRow("P-INCOMPARABLE", Pair(1, 1, true, true, true, true, false), Pair(0, 0, true, true, true, true, true));
  EmitPairRow("P-RETAINED", Pair(1, 1, true, true, true, true, true), Pair(1, 1, true, true, true, true, true));
}
