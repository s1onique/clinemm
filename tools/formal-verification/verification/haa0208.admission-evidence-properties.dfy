// ACT-CLINEMM-HAA-02-08 — ADMISSION EVIDENCE PROPERTIES (W3 qualification matrix).
//
// This is the QUALIFICATION GATE (the "normal passing gate"). It INCLUDES the
// pure abstract model and states the required read-only interpretation
// properties as Dafny lemmas. Acceptance = dafny reports 0 errors.
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Every lemma asserts a meaningful
// interpretation/conservation property of `Classify` derived from its
// definition; nothing here restates a constant declared by the model as if it
// were an independent witness. The adverse controls live OUTSIDE this gate in
// verification/mutants/haa0208_m0*.dfy and are EXPECTED to fail verification.

include "haa0208.admission-evidence-contract.dfy"

// ===========================================================================
// Witness helpers — supply an EXPLICIT index to the existential membership
// queries so concrete qualification lemmas can be discharged. These do NOT
// weaken the specification: they only exhibit an existing witness. The
// existential definitions remain ORDER-INDEPENDENT (set membership).
// ===========================================================================
lemma PosDecisionAt(rs: seq<EvidenceRecord>, i: int, c: Claim)
  requires 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
  ensures HasPositiveDecision(rs, c)
{ }
lemma UnresolvedDecisionAt(rs: seq<EvidenceRecord>, i: int)
  requires 0 <= i < |rs| && IsUnresolvedCandidate(rs[i]) &&
    (rs[i].claim == ClaimAdmission || rs[i].claim == ClaimDenial)
  ensures HasUnresolvedDecision(rs)
{ }
lemma PosInvocationAt(rs: seq<EvidenceRecord>, i: int, c: Claim)
  requires 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
  ensures HasPositiveInvocation(rs, c)
{ }
lemma PosOutcomeAt(rs: seq<EvidenceRecord>, i: int, c: Claim)
  requires 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
  ensures HasPositiveOutcome(rs, c)
{ }
lemma ReadableAt(rs: seq<EvidenceRecord>, i: int)
  requires 0 <= i < |rs| && rs[i].attribution == Attributed && rs[i].availability != UnavailableEvidence
  ensures HasReadableAttributed(rs)
{ }
lemma AckAt(rs: seq<EvidenceRecord>, i: int)
  requires 0 <= i < |rs| && rs[i].attribution == Attributed && rs[i].availability == ReadableAckEstablished
  ensures HasAckEstablishedAttributed(rs)
{ }

// ===========================================================================
// GENERAL CONSERVATION — historical-only semantics, no authority conferred.
// Holds for EVERY input sequence; the last four output carriers are proven
// never affirmative.
// ===========================================================================
lemma HistoricalOnly_ConfersNoAuthority(rs: seq<EvidenceRecord>)
  ensures Classify(rs).durabilityClaim == DurabilityNotEstablished
  ensures Classify(rs).currentAuthorization == AuthorizationNeverConferred
  ensures Classify(rs).externalEffect == EffectNotEstablished
  ensures Classify(rs).retryPosture == NoRetryRecommended
{ }

// ===========================================================================
// ATTRIBUTION — unrelated occurrence records cannot establish a fact for the
// selected occurrence (general, over any sequence of Unrelated records).
// ===========================================================================
lemma Attribution_UnrelatedCannotEstablish(rs: seq<EvidenceRecord>)
  requires forall i :: 0 <= i < |rs| ==> rs[i].attribution == Unrelated
  ensures ClassifyDecision(rs) == DecisionNotRecorded
  ensures ClassifyInvocation(rs) == InvocationNotRecorded
  ensures ClassifyOutcome(rs) == OutcomeNotRecorded
{ }

// The dual: if a POSITIVE decision is reported, at least one genuinely
// Attributed + readable admission/denial record MUST exist.
lemma Attribution_PositiveDecisionRequiresAttributed(rs: seq<EvidenceRecord>)
  ensures ClassifyDecision(rs) == DecisionRecordedAdmission ==>
    exists i :: 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == ClaimAdmission
  ensures ClassifyDecision(rs) == DecisionRecordedDenial ==>
    exists i :: 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == ClaimDenial
{ }

// ===========================================================================
// DECISION / RESULT SEPARATION — an outcome (success OR error) without an
// independent admission record stays an outcome observation only.
// ===========================================================================
lemma DecisionResultSeparation_OutcomeOnlyStaysOutcome(rs: seq<EvidenceRecord>)
  requires forall i :: 0 <= i < |rs| ==> (rs[i].claim == ClaimResult || rs[i].claim == ClaimErrorResult)
  ensures ClassifyDecision(rs) == DecisionNotRecorded
  ensures ClassifyInvocation(rs) == InvocationNotRecorded
{ }

// ===========================================================================
// UNKNOWN PRESERVATION — absent / ambiguous / unavailable evidence can never be
// converted into a positive assertion (in particular, never a denial).
// ===========================================================================
lemma UnknownPreservation_AbsenceIsNotDenial()
  ensures ClassifyDecision([]) == DecisionNotRecorded
  ensures ClassifyDecision([]) != DecisionRecordedDenial
  ensures ClassifyInvocation([]) == InvocationNotRecorded
  ensures ClassifyOutcome([]) == OutcomeNotRecorded
  ensures Classify([]).persistence == PersistenceUnavailable
{ }

// ===========================================================================
// W3 QUALIFICATION MATRIX — E0..E10 (one lemma per obligation; obligations not
// a fixed test count). Each asserts a concrete interpretation of `Classify`
// over synthetic descriptive records.
// ===========================================================================

// E0 — Same selected identity, eligible verified historical decision fact:
// positive recorded decision ONLY; no external effect, no current authority.
lemma E0_VerifiedHistoricalDecision()
  ensures Classify([R_Admit()]).decision == DecisionRecordedAdmission
  ensures Classify([R_Admit()]).externalEffect == EffectNotEstablished
  ensures Classify([R_Admit()]).currentAuthorization == AuthorizationNeverConferred
{
  PosDecisionAt([R_Admit()], 0, ClaimAdmission);
  assert !HasPositiveDecision([R_Admit()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Admit()]);
}

// E1 — Intent-only incomplete record: NO recorded admission; never inferred
// "never admitted" (no denial either).
lemma E1_IntentOnlyIncomplete()
  ensures Classify([R_IntentOnly()]).decision == DecisionNotRecorded
  ensures Classify([R_IntentOnly()]).decision != DecisionRecordedAdmission
  ensures Classify([R_IntentOnly()]).decision != DecisionRecordedDenial
{ }

// E2 — Attributable admitted record; outcome absent: recorded admission, and
// outcome is UNKNOWN (not fabricated).
lemma E2_AdmittedOutcomeAbsent()
  ensures Classify([R_Admit()]).decision == DecisionRecordedAdmission
  ensures Classify([R_Admit()]).outcome == OutcomeNotRecorded
{
  PosDecisionAt([R_Admit()], 0, ClaimAdmission);
  assert !HasPositiveDecision([R_Admit()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Admit()]);
  assert !HasPositiveOutcome([R_Admit()], ClaimResult);
  assert !HasPositiveOutcome([R_Admit()], ClaimErrorResult);
  assert !HasUnresolvedOutcome([R_Admit()]);
}

// E3 — Attributable denial observation: recorded denial; non-invocation is NOT
// inferred from the denial alone, but IS recorded when independently recorded.
lemma E3_DenialObservation()
  ensures Classify([R_Deny()]).decision == DecisionRecordedDenial
  ensures Classify([R_Deny()]).invocation == InvocationNotRecorded
  ensures Classify([R_Deny()]).invocation != InvocationNonInvocationRecorded
  ensures Classify([R_Deny(), R_NonInvoked()]).invocation == InvocationNonInvocationRecorded
{
  PosDecisionAt([R_Deny()], 0, ClaimDenial);
  assert !HasPositiveDecision([R_Deny()], ClaimAdmission);
  assert !HasUnresolvedDecision([R_Deny()]);
  PosInvocationAt([R_Deny(), R_NonInvoked()], 1, ClaimNonInvocationRecorded);
  assert !HasPositiveInvocation([R_Deny(), R_NonInvoked()], ClaimInvocationObserved);
  assert !HasUnresolvedInvocation([R_Deny(), R_NonInvoked()]);
}

// E4 — Outcome only (including an ERROR result): outcome recorded; NO inferred
// admission, denial, invocation or external effect.
lemma E4_OutcomeOnlyWithError()
  ensures Classify([R_Result()]).outcome == OutcomeRecorded
  ensures Classify([R_Result()]).decision == DecisionNotRecorded
  ensures Classify([R_Result()]).invocation == InvocationNotRecorded
  ensures Classify([R_Result()]).externalEffect == EffectNotEstablished
  ensures Classify([R_Error()]).outcome == OutcomeRecorded
  ensures Classify([R_Error()]).decision == DecisionNotRecorded
  ensures Classify([R_Error()]).decision != DecisionRecordedAdmission
  ensures Classify([R_Error()]).decision != DecisionRecordedDenial
{
  PosOutcomeAt([R_Result()], 0, ClaimResult);
  assert !HasPositiveOutcome([R_Result()], ClaimErrorResult);
  assert !HasUnresolvedOutcome([R_Result()]);
  assert !HasPositiveDecision([R_Result()], ClaimAdmission);
  assert !HasPositiveDecision([R_Result()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Result()]);
  PosOutcomeAt([R_Error()], 0, ClaimErrorResult);
  assert !HasPositiveOutcome([R_Error()], ClaimResult);
  assert !HasUnresolvedOutcome([R_Error()]);
  assert !HasPositiveDecision([R_Error()], ClaimAdmission);
  assert !HasPositiveDecision([R_Error()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Error()]);
}


// E5 — Different occurrence, ambiguous identity or revision uncertainty: NO
// positive misattribution; uncertainty preserved (Unrelated excluded; ambiguous
// and revision-unknown are Unavailable, never a positive decision).
lemma E5_MisattributionAndUncertainty()
  ensures Classify([R_UnrelatedAdmit()]).decision == DecisionNotRecorded
  ensures Classify([R_UnrelatedAdmit()]).decision != DecisionRecordedAdmission
  ensures Classify([R_AmbiguousAdmit()]).decision == DecisionUnavailable
  ensures Classify([R_AmbiguousAdmit()]).decision != DecisionRecordedAdmission
  ensures Classify([R_RevUnknownAdmit()]).decision == DecisionUnavailable
  ensures Classify([R_RevUnknownAdmit()]).decision != DecisionRecordedAdmission
{
  assert !HasPositiveDecision([R_UnrelatedAdmit()], ClaimAdmission);
  assert !HasUnresolvedDecision([R_UnrelatedAdmit()]);
  UnresolvedDecisionAt([R_AmbiguousAdmit()], 0);
  assert !HasPositiveDecision([R_AmbiguousAdmit()], ClaimAdmission);
  UnresolvedDecisionAt([R_RevUnknownAdmit()], 0);
  assert !HasPositiveDecision([R_RevUnknownAdmit()], ClaimAdmission);
}

// E6 — Missing / incompatible / invalid / unavailable evidence: unknown or
// unavailable; NEVER a fabricated decision (positive admission/denial barred).
lemma E6_MissingInvalidUnavailable()
  ensures Classify([R_UnavailableAdmit()]).decision == DecisionUnavailable
  ensures Classify([R_UnavailableAdmit()]).decision != DecisionRecordedAdmission
  ensures Classify([R_UnavailableAdmit()]).decision != DecisionRecordedDenial
  ensures Classify([R_UnavailableAdmit()]).persistence == PersistenceUnavailable
  ensures Classify([]).decision == DecisionNotRecorded
  ensures Classify([]).decision != DecisionRecordedAdmission
{
  UnresolvedDecisionAt([R_UnavailableAdmit()], 0);
  assert !HasPositiveDecision([R_UnavailableAdmit()], ClaimAdmission);
  assert !HasPositiveDecision([R_UnavailableAdmit()], ClaimDenial);
  assert !HasReadableAttributed([R_UnavailableAdmit()]);
}

// E7 — Contradictory candidate records: explicit conflict; NO resolution by
// arrival time, key order or preferred payload slot.
lemma E7_ContradictoryNoArbitraryResolution()
  ensures Classify([R_Admit(), R_Deny()]).decision == DecisionConflicting
  ensures Classify([R_Deny(), R_Admit()]).decision == DecisionConflicting
  ensures Classify([EvidenceRecord(Attributed, ClaimAdmission, ReadableEvidence, 5),
                   EvidenceRecord(Attributed, ClaimDenial, ReadableEvidence, 9)]).decision == DecisionConflicting
  // A positive fact coexisting with an unresolved candidate is also conflict.
  ensures Classify([R_Admit(), R_AmbiguousAdmit()]).decision == DecisionConflicting
{
  PosDecisionAt([R_Admit(), R_Deny()], 0, ClaimAdmission);
  PosDecisionAt([R_Admit(), R_Deny()], 1, ClaimDenial);
  PosDecisionAt([R_Deny(), R_Admit()], 0, ClaimDenial);
  PosDecisionAt([R_Deny(), R_Admit()], 1, ClaimAdmission);
  PosDecisionAt([EvidenceRecord(Attributed, ClaimAdmission, ReadableEvidence, 5),
                 EvidenceRecord(Attributed, ClaimDenial, ReadableEvidence, 9)], 0, ClaimAdmission);
  PosDecisionAt([EvidenceRecord(Attributed, ClaimAdmission, ReadableEvidence, 5),
                 EvidenceRecord(Attributed, ClaimDenial, ReadableEvidence, 9)], 1, ClaimDenial);
  PosDecisionAt([R_Admit(), R_AmbiguousAdmit()], 0, ClaimAdmission);
  UnresolvedDecisionAt([R_Admit(), R_AmbiguousAdmit()], 1);
}

// E8 — Historical decision plus a later observation: facts preserved
// SEPARATELY; no retrospective claim about CURRENT authorization.
lemma E8_HistoricalPlusLaterObservation()
  ensures Classify([R_Admit(), R_Result()]).decision == DecisionRecordedAdmission
  ensures Classify([R_Admit(), R_Result()]).outcome == OutcomeRecorded
  ensures Classify([R_Admit(), R_Result()]).currentAuthorization == AuthorizationNeverConferred
  ensures Classify([R_Admit(), R_Result()]).externalEffect == EffectNotEstablished
{
  PosDecisionAt([R_Admit(), R_Result()], 0, ClaimAdmission);
  assert !HasPositiveDecision([R_Admit(), R_Result()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Admit(), R_Result()]);
  PosOutcomeAt([R_Admit(), R_Result()], 1, ClaimResult);
  assert !HasPositiveOutcome([R_Admit(), R_Result()], ClaimErrorResult);
  assert !HasUnresolvedOutcome([R_Admit(), R_Result()]);
}

// E9 — Ordinary readable record, unknown write acknowledgment/ordering:
// historical readback ONLY; durability/order claim UNESTABLISHED. A separately
// established write-acknowledgment still does NOT establish crash durability.
lemma E9_ReadableAckUnknown()
  ensures Classify([R_Admit()]).persistence == PersistenceAckUnknown
  ensures Classify([R_Admit()]).durabilityClaim == DurabilityNotEstablished
  ensures Classify([R_AckAdmit()]).persistence == PersistenceAckEstablished
  ensures Classify([R_AckAdmit()]).durabilityClaim == DurabilityNotEstablished
{
  ReadableAt([R_Admit()], 0);
  assert !HasAckEstablishedAttributed([R_Admit()]);
  ReadableAt([R_AckAdmit()], 0);
  AckAt([R_AckAdmit()], 0);
}

// E10 — Equivalent legacy observations (HAA-02-07): the inability to
// distinguish admission evidence remains correctly represented. Two legacy
// observations differing only in payload classify identically and stay
// unclassified (not silently upgraded to admission/denial).
lemma E10_LegacyIndistinguishable()
  ensures Classify([EvidenceRecord(Attributed, ClaimLegacyObservation, ReadableEvidence, 0)]) ==
          Classify([EvidenceRecord(Attributed, ClaimLegacyObservation, ReadableEvidence, 7)])
  ensures Classify([R_Legacy()]).decision == DecisionNotRecorded
  ensures Classify([R_Legacy()]).decision != DecisionRecordedAdmission
  ensures Classify([R_Legacy()]).decision != DecisionRecordedDenial
{
  ReadableAt([EvidenceRecord(Attributed, ClaimLegacyObservation, ReadableEvidence, 0)], 0);
  ReadableAt([EvidenceRecord(Attributed, ClaimLegacyObservation, ReadableEvidence, 7)], 0);
  assert !HasPositiveDecision([R_Legacy()], ClaimAdmission);
  assert !HasPositiveDecision([R_Legacy()], ClaimDenial);
  assert !HasUnresolvedDecision([R_Legacy()]);
}

