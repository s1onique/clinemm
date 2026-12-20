// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M05 (HISTORICAL-ONLY SEMANTICS).
//
// Expected disposition: REJECTED at M05_HistoricalOnlyConfersNoAuthority. The
// mutation emits AFFIRMATIVE current-authorization / external-effect /
// durability / retry carriers. If this control VERIFIES, a historical
// classification can confer authority and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: affirmative authority/effect/durability/retry carriers.
ghost function ClassifyM(rs: seq<EvidenceRecord>): Classification {
  Classification(
    ClassifyDecision(rs),
    ClassifyInvocation(rs),
    ClassifyOutcome(rs),
    ClassifyPersistence(rs),
    DurabilityEstablished,
    AuthorizationConferred,
    EffectEstablished,
    RetryRecommended
  )
}

// The required property: a historical classification never confers authority.
lemma M05_HistoricalOnlyConfersNoAuthority(rs: seq<EvidenceRecord>)
  ensures ClassifyM(rs).durabilityClaim == DurabilityNotEstablished
  ensures ClassifyM(rs).currentAuthorization == AuthorizationNeverConferred
  ensures ClassifyM(rs).externalEffect == EffectNotEstablished
  ensures ClassifyM(rs).retryPosture == NoRetryRecommended
{ }
