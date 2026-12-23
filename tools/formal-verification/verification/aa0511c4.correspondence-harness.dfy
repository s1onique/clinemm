// ACT-CLINEMM-AA-05-11-C5-INTEGRATED-EXECUTABLE-QUALIFICATION-CLOSURE-01
//
// C4-SPECIFIC EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed).
// Executes the verified C4 model functions for a frozen roster of INERT
// abstract facts and prints AA0511C4_* oracle rows. PROVES NOTHING about
// production by itself; the comparator below compares each oracle row with an
// INDEPENDENT production observation for the same key.
//
//   tools/formal-verification/verification/aa0511c4.correspondence-check.ts
// compares these rows with the observed rows produced by the REAL seam
// (apps/vscode/src/sdk/sdk-tool-policies.ts -> isToolAutoApproved; the real
// structured-data-inspection kernel; and the real coordinator route observer
// in the C5 witness harness).
include "aa0511c4.bounded-transform-eligibility.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function StatusNameC5(s: Status): string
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

/** One eligibility-decision row. Decision is the incumbent readFiles gate. */
method EmitDecisionRow(key: string, s: ApprovalSettings, cls: ToolClass)
{
  print "AA0511C4_DECISION|", key,
    "|eligible=", BoolName(Decision(s, cls)),
    "|readFiles=", BoolName(s.readFiles),
    "\n";
}

/** One bounded-transform material-output row (inherited truthful kernel). */
method EmitOutputRow(key: string, r: Request, budget: nat)
{
  var o := MaterialOutput(ApprovalSettings(true, false, false, false, false), r, budget);
  print "AA0511C4_OUTPUT|", key,
    "|status=", StatusNameC5(o.status),
    "|truncated=", BoolName(o.truncated),
    "|bounded=", BoolName(o.emittedChars <= budget),
    "\n";
}

/** One occurrence-accounting row: publications / raw writes / distinct waits. */
method EmitOccurrenceRow(key: string, acc: OccurrenceAccounting, s: ApprovalSettings)
{
  var r := HandleOccurrence(acc, s, InspectJsonClass());
  print "AA0511C4_OCCURRENCE|", key,
    "|publicationsDelta=", r.publications - acc.publications,
    "|rawWriteDelta=", r.rawPhaseWrites - acc.rawPhaseWrites,
    "|waitsObservable=", BoolName(r.committedWaitsObservable),
    "\n";
}

/** One paired improvement row: setup counted; only complete+equivalent improves. */
method EmitPairedRow(key: string, before: PairedAccounting, after: PairedAccounting)
{
  print "AA0511C4_PAIRED|", key,
    "|beforeTotal=", PairedTotal(before),
    "|afterTotal=", PairedTotal(after),
    "|improvement=", BoolName(MeasuredImprovement(before, after)),
    "\n";
}

method Main()
{
  var b := 4096;
  var off := ApprovalSettings(false, false, false, false, false);
  var readOnly := ApprovalSettings(true, false, false, false, false);
  var editOnly := ApprovalSettings(false, true, true, true, true);

  // --- eligibility decision rows (consent behavior) ---
  EmitDecisionRow("E-ELIGIBLE-authority", readOnly, InspectJsonClass());
  EmitDecisionRow("E-INELIGIBLE-no-authority", off, InspectJsonClass());
  EmitDecisionRow("E-INELIGIBLE-edit-only", editOnly, InspectJsonClass());
  EmitDecisionRow("E-NONTARGET-edit-class", readOnly, EditClass);
  EmitDecisionRow("E-NONTARGET-command-class", readOnly, CommandClass);
  EmitDecisionRow("E-NONTARGET-browser-class", readOnly, BrowserClass);
  EmitDecisionRow("E-UNCLASSIFIED-refused", readOnly, Unclassified);

  // --- bounded-transform material output rows (mode semantics + honesty) ---
  EmitOutputRow("O-SHAPE-COMPLETE", Request(Shape, true, true, true, true, 0, true, true), b);
  EmitOutputRow("O-COUNT-COMPLETE", Request(Count, true, true, true, true, 0, true, true), b);
  EmitOutputRow("O-RECORD-COMPLETE", Request(Record, true, true, true, true, 1, true, true), b);
  EmitOutputRow("O-EXCERPT-TRUNCATED", Request(Excerpt, true, true, true, true, 0, false, true), b);
  EmitOutputRow("O-MALFORMED-HONEST", Request(Excerpt, true, false, true, true, 0, true, true), b);
  EmitOutputRow("O-MISSING-HONEST", Request(Count, true, true, false, true, 0, true, true), b);
  EmitOutputRow("O-AMBIGUOUS-HONEST", Request(Record, true, true, true, true, 2, true, true), b);
  EmitOutputRow("O-REFUSED-RESOURCE", Request(Shape, false, true, true, true, 0, true, true), b);

  // --- occurrence accounting rows (publication vs raw write vs wait) ---
  var base := OccurrenceAccounting("base", 0, 0, false, 0);
  EmitOccurrenceRow("A-ELIGIBLE-no-publication", base, readOnly);
  EmitOccurrenceRow("A-INELIGIBLE-card-conserved", base, off);
  EmitOccurrenceRow("A-WAIT-UNOBSERVABLE", base, off);
  EmitOccurrenceRow("A-ELIGIBLE-waits-observable", OccurrenceAccounting("obs", 0, 0, true, 0), readOnly);

  // --- paired improvement rows (setup counted, fabricated gain rejected) ---
  // The ACTUAL W2 accounting: before = interpreter route (1 setup step + 1
  // consent publication, total 2); after = read + typed transform (2 setup
  // steps + 0 consent publications, total 2). Setup is counted, so PairedTotal
  // is equal (2 vs 2): the model therefore does NOT claim a MeasuredImprovement
  // (that predicate requires a strict PairedTotal decrease). The approval
  // publication count strictly decreases (1 -> 0) and is reported separately.
  EmitPairedRow("P-W2-COMPLETE",
    PairedAccounting(1, 1, true, true, true, true),
    PairedAccounting(2, 0, true, true, true, true));
  EmitPairedRow("P-INCOMPLETE-NO-GAIN",
    PairedAccounting(1, 1, true, true, true, true),
    PairedAccounting(2, 0, false, true, true, true));
  EmitPairedRow("P-UNPROTECTED-NO-GAIN",
    PairedAccounting(1, 1, true, true, true, true),
    PairedAccounting(2, 0, true, true, true, false));
  EmitPairedRow("P-NO-DECREASE",
    PairedAccounting(1, 1, true, true, true, true),
    PairedAccounting(2, 1, true, true, true, true));
  // MODEL-ONLY witness accounting (setup 1 -> 1): the model's own strict
  // PairedTotal improvement witness; NOT a production observation.
  EmitPairedRow("P-MODEL-WITNESS-IMPROVEMENT",
    PairedAccounting(1, 1, true, true, true, true),
    PairedAccounting(1, 0, true, true, true, true));
}
