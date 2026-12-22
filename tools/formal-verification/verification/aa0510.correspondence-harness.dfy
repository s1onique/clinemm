// ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE — executes the verified successor model.
// PROVES NOTHING about production. Emits AA0510_ROW oracle rows computed by
// the verified pure projection `Inspect` for a frozen roster of INERT abstract
// fixture facts. The executed comparator
//   tools/formal-verification/verification/aa0510.correspondence-check.ts
// compares each emitted row with the REAL observed outcome produced by the
// production TypeScript operation (apps/vscode/src/sdk/structured-data-inspection.ts
// and its tool entry point) for the same case key.
//
// Compared production-observable fields: status, truncated, carriesData.
// MODEL-ONLY rows (if any) are prefixed differently and are never counted as
// production matches. No fixture is executed as a shell payload.
include "aa0510.repository-inspection-workflow.dfy"

function StatusName(s: Status): string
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

method EmitRow0510(key: string, r: Request, budget: nat)
{
  var o := Inspect(r, budget);
  print "AA0510_ROW|", key,
    "|status=", StatusName(o.status),
    "|truncated=", o.truncated,
    "|carriesData=", CarriesData(o.status),
    "|emittedChars=", o.emittedChars,
    "\n";
}

method Main()
{
  var b := 4096;

  // --- positive rows (the selected J04 / J06 / J07 families) ---
  EmitRow0510("J04-SHAPE", Request(Shape, true, true, true, true, 0, true, true), b);
  EmitRow0510("J04-COUNT", Request(Count, true, true, true, true, 0, true, true), b);
  EmitRow0510("J06-EXCERPT", Request(Excerpt, true, true, true, true, 0, true, true), b);
  EmitRow0510("J07-RECORD", Request(Record, true, true, true, true, 1, true, true), b);

  // --- negative controls ---
  EmitRow0510("N-MALFORMED", Request(Excerpt, true, false, true, true, 0, true, true), b);
  EmitRow0510("N-MISSING-LOCATION", Request(Count, true, true, false, true, 0, true, true), b);
  EmitRow0510("N-MISSING-FIELD", Request(Select, true, true, true, true, 0, true, true), b);
  EmitRow0510("N-AMBIGUOUS", Request(Record, true, true, true, true, 2, true, true), b);
  EmitRow0510("N-RECORD-ABSENT", Request(Record, true, true, true, true, 0, true, true), b);
  EmitRow0510("N-TRUNCATED", Request(Excerpt, true, true, true, true, 0, false, true), b);
  EmitRow0510("N-WIDE-KEYS", Request(Shape, true, true, true, true, 0, true, false), b);
  EmitRow0510("N-KIND-UNSUPPORTED", Request(Record, true, true, true, false, 0, true, true), b);
  EmitRow0510("N-OVER-IN-BUDGET", Request(Count, false, true, true, true, 0, true, true), b);
  EmitRow0510("N-FORBIDDEN-FIELD", Request(Shape, false, true, true, true, 0, true, true), b);
}
