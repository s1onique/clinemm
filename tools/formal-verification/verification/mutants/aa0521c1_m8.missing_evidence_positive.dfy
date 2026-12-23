// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M8 (F8: missing evidence as positive).
// Expected disposition: REJECTED at M8_MissingEvidenceNotPositive. If this
// VERIFIES, missing model/live evidence could become a positive observation.
include "../aa0521c1.repository-inspection-qualification.dfy"

predicate UxDecreaseEstablishedM(p: PairedResult) { p.uxDecreased }

lemma M8_MissingEvidenceNotPositive()
  ensures !UxDecreaseEstablishedM(PairedResult(true, true, true, true, MissingEvidence, LiveEvidence, true))
{ }
