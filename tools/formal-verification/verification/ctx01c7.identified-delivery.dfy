// ACT-CLINEMM-OPD-02-C7 W2 — THIN ADDITIVE VERIFIED SUCCESSOR.
//
// WHY THIS FILE EXISTS
// --------------------
// The frozen CTX-C2 model (`ctx01c2.bounded-lifecycle.dfy`) carries
// `Complete(reg, s)` (authorised && !lostEvidence && requests > 0) and
// `ReportedAvailable(sequence, finalKnown, lost)`, but it carries NO fact about
// an UNIDENTIFIED DELIVERY degrading the overall coverage. The C5 residual
// premise `C2-D03-unidentified` therefore had no model binding: its successor
// expectation was a TypeScript literal guarded by a production predicate.
//
// This is a THIN ADDITIVE successor (the frozen model is NOT rewritten): it
// states only the missing relation, so the C7 residual binding can derive its
// expected value from a VERIFIED model fact instead of a literal.
//
// Production correspondence (observation only, not proved here):
//   apps/vscode/src/sdk/context-accounting-report.ts — overall coverage
//   requires unidentifiedDeliveries === 0.
module Ctx01C7IdentifiedDelivery {

  /** The overall coverage a report exposes. */
  datatype Coverage = Complete | Partial

  /** An unidentified delivery is a loss of evidence about delivery identity. */
  function UnidentifiedCausesLoss(unidentifiedDeliveries: nat): bool
  {
    unidentifiedDeliveries > 0
  }

  /**
   * Overall coverage: `complete` ONLY when nothing was lost AND no delivery
   * was unidentified. Any unidentified delivery degrades it to `partial`.
   */
  function CoverageOf(unidentifiedDeliveries: nat, otherLoss: bool): Coverage
  {
    if UnidentifiedCausesLoss(unidentifiedDeliveries) || otherLoss then Partial else Complete
  }

  /** D03: an UNIDENTIFIED delivery is never an exact/complete accounting. */
  lemma C7_D03_UnidentifiedNeverComplete(u: nat, otherLoss: bool)
    requires u > 0
    ensures CoverageOf(u, otherLoss) == Partial
  {
  }

  /** A fully identified, lossless population stays complete. */
  lemma C7_D03_AllIdentifiedStaysComplete(otherLoss: bool)
    requires !otherLoss
    ensures CoverageOf(0, otherLoss) == Complete
  {
  }

  /** Emit the model fact as one executable row (no TypeScript restatement). */
  method EmitRows() returns (rows: seq<string>)
  {
    rows := [
      "C7D03|" + BoolToken(CoverageOf(0, false) == Complete) + "\n",
      "C7D03|" + BoolToken(CoverageOf(1, false) == Partial) + "\n",
      "C7D03|" + BoolToken(CoverageOf(3, false) == Partial) + "\n"
    ];
  }

  function BoolToken(b: bool): string
  {
    if b then "true" else "false"
  }
}
method Main() {
  var rows := Ctx01C7IdentifiedDelivery.EmitRows();
  for i := 0 to |rows| {
    print rows[i];
  }
}
