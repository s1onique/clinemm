// ACT-CLINEMM-RCT-01-C2-C1-C5 — D3 SELECTION / NONVACUITY WITNESS (QUALIFICATION LAYER).
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. This file adds NO theorem to the
// R05-A contract and changes NO existing model file: it constrains the ALREADY
// VERIFIED decision procedure `RebudgetNext` to two concrete, falsifiable
// decisions, so a decision-level mutation is rejected at a NAMED obligation
// instead of surviving behind the old relation predicates.
//
//   D3FeasibleContinuationWitness
//     the higher-priority candidate (ordinal 1) is INFEASIBLE and the
//     lower-priority candidate (ordinal 2) is FEASIBLE. The real decision must
//     still select ordinal 2 — i.e. an infeasible higher-priority anchor is
//     SKIPPED, never fatal. Kills the D3-M1 "stop at the first infeasible
//     candidate" mutant.
//
//   D3NoRestorationAfterOmission
//     ordinal 3 is absent from the previous emission and stays absent, while
//     the retained ordinals 1 and 2 survive. Kills the D3-M2 "walk the
//     unfiltered original priority" mutant.
//
// Verified with: dafny verify rct01c2c1.d3-decision-witness.dfy
include "rct01c2c1.affected-references.dfy"

module Rct01C2C1D3DecisionWitness {
  import opened Rct01C2C1AffectedReferences

  // Candidate admissibility over a two-event previous emission: ordinal 1 is
  // INFEASIBLE (never admissible), ordinal 2 is FEASIBLE.
  function AdmitNoFirst(c: seq<nat>): bool { !(1 in c) }

  lemma D3FeasibleContinuationWitness()
    ensures RebudgetNext(AdmitNoFirst, [1, 2], [1, 2]) == [2]
  {
  }

  // The previous emission is [1, 2]; ordinal 3 was already omitted from the
  // original population. A relaxed admissibility (everything admissible, which
  // is what a LARGER cap would supply) must still never restore ordinal 3.
  lemma D3NoRestorationAfterOmission()
    ensures RebudgetNext(AdmitAll, [1, 2, 3], [1, 2]) == [1, 2]
    ensures !(3 in RebudgetNext(AdmitAll, [1, 2, 3], [1, 2]))
  {
  }
}
