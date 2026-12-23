// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M7 (F7: guidance counted as success).
// Expected disposition: REJECTED at M7_GuidanceIsNotSuccess. If this VERIFIES,
// guidance/refusal would be treated as successful completion.
include "../aa0521c1.repository-inspection-qualification.dfy"

predicate SuccessfulM(o: Outcome) { o == CompletedMaterial || o == Guidance }

lemma M7_GuidanceIsNotSuccess()
  ensures !SuccessfulM(Guidance)
{ }
