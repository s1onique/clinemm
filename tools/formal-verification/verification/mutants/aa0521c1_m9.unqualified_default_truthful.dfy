// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M9 (AQ: unqualified default represented as qualified).
// Expected disposition: REJECTED at M9_UnqualifiedDefaultIsUntruthful. If this
// VERIFIES, an unqualified activation could be represented as a qualified default.
include "../aa0521c1.repository-inspection-qualification.dfy"

predicate TruthfulActivationQualificationM(a: ActivationState) { true }

lemma M9_UnqualifiedDefaultIsUntruthful()
  ensures !TruthfulActivationQualificationM(ActivationState(Unqualified, true, false))
{ }
