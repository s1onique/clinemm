// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M4 (F4: truncation reported as complete).
// Expected disposition: REJECTED at M4_TruncatedIsIncomplete. If this VERIFIES,
// truthful incompleteness is not enforced.
include "../aa0521c1.repository-inspection-qualification.dfy"

function BoundedListM(total: nat, bound: nat): ListStatus { Complete(total) }

lemma M4_TruncatedIsIncomplete(total: nat, bound: nat)
  requires total > bound
  ensures BoundedListM(total, bound).Truncated?
{ }
