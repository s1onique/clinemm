// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M01 (MISATTRIBUTION).
//
// Expected disposition: REJECTED at M01_UnrelatedCannotEstablish. The mutation
// drops the ATTRIBUTION requirement: an UNRELATED occurrence record is accepted
// as positive evidence for the selected occurrence. If this control VERIFIES,
// the model does NOT forbid misattribution and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: availability alone decides "positive" — attribution is ignored.
ghost predicate IsPositiveM(r: EvidenceRecord) {
  r.availability != UnavailableEvidence
}
ghost function HasPositiveDecisionM(rs: seq<EvidenceRecord>, c: Claim): bool {
  exists i :: 0 <= i < |rs| && IsPositiveM(rs[i]) && rs[i].claim == c
}
ghost function ClassifyDecisionM(rs: seq<EvidenceRecord>): DecisionClass {
  var posA := HasPositiveDecisionM(rs, ClaimAdmission);
  var posD := HasPositiveDecisionM(rs, ClaimDenial);
  var unres := HasUnresolvedDecision(rs);
  if (posA && posD) || ((posA || posD) && unres) then DecisionConflicting
  else if posA then DecisionRecordedAdmission
  else if posD then DecisionRecordedDenial
  else if unres then DecisionUnavailable
  else DecisionNotRecorded
}

// The required property: an UNRELATED record must NOT establish admission.
lemma M01_UnrelatedCannotEstablish()
  ensures ClassifyDecisionM([R_UnrelatedAdmit()]) == DecisionNotRecorded
{ }
