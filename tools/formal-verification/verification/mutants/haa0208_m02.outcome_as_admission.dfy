// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M02 (DECISION / RESULT SEPARATION).
//
// Expected disposition: REJECTED at M02_OutcomeIsNotAdmission. The mutation
// infers an ADMISSION from a recorded RESULT outcome. If this control VERIFIES,
// the model conflates evidence and outcome and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: any positive outcome is treated as a recorded admission.
ghost function ClassifyDecisionM(rs: seq<EvidenceRecord>): DecisionClass {
  var posA := HasPositiveOutcome(rs, ClaimResult) || HasPositiveOutcome(rs, ClaimErrorResult)
    || HasPositiveDecision(rs, ClaimAdmission);
  var posD := HasPositiveDecision(rs, ClaimDenial);
  if (posA && posD) then DecisionConflicting
  else if posA then DecisionRecordedAdmission
  else if posD then DecisionRecordedDenial
  else DecisionNotRecorded
}

// The required property: an outcome-only record must NOT establish admission.
lemma M02_OutcomeIsNotAdmission()
  ensures ClassifyDecisionM([R_Result()]) == DecisionNotRecorded
{ }
