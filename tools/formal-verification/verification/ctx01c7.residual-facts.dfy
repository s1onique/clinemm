// ACT-CLINEMM-OPD-02-C7 W2 — THIN ADDITIVE FACT HARNESS.
//
// Emits the MODEL-EVALUATED facts the four C5 residual fields need, so the C7
// binding derives its expected values from verified model predicates instead of
// TypeScript exception literals:
//
//   C7FACT|reportedInputPresent|lost=false|<true|false>
//   C7FACT|reportedInputPresent|lost=true|<true|false>
//   C7FACT|coverage|unidentified=0|<complete|partial>
//   C7FACT|coverage|unidentified=1|<complete|partial>
//   C7FACT|coverage|unidentified=5|<complete|partial>
//
// `reportedInputPresent` is the verified predicate
// `ReportedAvailable(sequence, finalKnown, lost)` of the FROZEN CTX-C2 model;
// the coverage facts come from the thin additive module
// `ctx01c7.identified-delivery.dfy`. Nothing frozen is edited.
//
// The frozen model is module-less, so this harness stays in the default module
// (a nested Dafny module cannot see the enclosing module's members).
include "ctx01c2.bounded-lifecycle.dfy"
include "ctx01c7.identified-delivery.dfy"

function BoolToken(b: bool): string {
  if b then "true" else "false"
}

function CoverageToken(c: Ctx01C7IdentifiedDelivery.Coverage): string {
  if c == Ctx01C7IdentifiedDelivery.Complete then "complete" else "partial"
}

/** A monotone, final-known cumulative sequence (the model's own valid shape). */
function ExampleSequence(): seq<nat> { [100, 250] }

method EmitRows() returns (rows: seq<string>)
{
  var samples := ExampleSequence();
  rows := [
    "C7FACT|reportedInputPresent|lost=false|"
      + BoolToken(ReportedAvailable(samples, true, false)) + "\n",
    "C7FACT|reportedInputPresent|lost=true|"
      + BoolToken(ReportedAvailable(samples, true, true)) + "\n",
    "C7FACT|coverage|unidentified=0|"
      + CoverageToken(Ctx01C7IdentifiedDelivery.CoverageOf(0, false)) + "\n",
    "C7FACT|coverage|unidentified=1|"
      + CoverageToken(Ctx01C7IdentifiedDelivery.CoverageOf(1, false)) + "\n",
    "C7FACT|coverage|unidentified=5|"
      + CoverageToken(Ctx01C7IdentifiedDelivery.CoverageOf(5, false)) + "\n"
  ];
}

method Main() {
  var rows := EmitRows();
  for i := 0 to |rows| {
    print rows[i];
  }
}
