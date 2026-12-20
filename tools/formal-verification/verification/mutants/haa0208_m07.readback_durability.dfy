// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M07 (EVIDENCE-ORDER HONESTY).
//
// Expected disposition: REJECTED at M07_ReadbackNoDurability. The mutation
// treats an ordinary READABLE record as establishing CRASH DURABILITY. If this
// control VERIFIES, application-level readback is over-claimed and qualification
// fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: any readable record establishes durability/ordering.
ghost function DurabilityM(rs: seq<EvidenceRecord>): DurabilityClaim {
  if HasReadableAttributed(rs) then DurabilityEstablished else DurabilityNotEstablished
}

// The required property: an ordinary readable record does NOT establish it.
lemma M07_ReadbackNoDurability()
  ensures DurabilityM([R_Admit()]) == DurabilityNotEstablished
{ }
