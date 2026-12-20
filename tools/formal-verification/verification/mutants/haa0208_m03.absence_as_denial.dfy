// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M03 (UNKNOWN PRESERVATION).
//
// Expected disposition: REJECTED at M03_AbsenceIsNotDenial. The mutation treats
// the ABSENCE of a recorded admission as a recorded DENIAL. If this control
// VERIFIES, "no evidence" is silently converted into an affirmative assertion
// and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: no positive admission => assert denial.
ghost function ClassifyDecisionM(rs: seq<EvidenceRecord>): DecisionClass {
  if HasPositiveDecision(rs, ClaimAdmission) then DecisionRecordedAdmission
  else DecisionRecordedDenial
}

// The required property: an intent-only record must NOT be reported as denial.
lemma M03_AbsenceIsNotDenial()
  ensures ClassifyDecisionM([R_IntentOnly()]) != DecisionRecordedDenial
  ensures ClassifyDecisionM([R_IntentOnly()]) == DecisionNotRecorded
{ }
