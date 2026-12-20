// ACT-CLINEMM-HAA-02-08 — ADMISSION EVIDENCE CONTRACT (pure, abstract, read-only).
//
// WHAT THIS IS. A hand-authored, DIRECTLY VERIFIED abstract model of the
// read-only evidence-classification contract specified by ACT-CLINEMM-HAA-02-08
// (W2). It answers ONLY the descriptive question:
//
//   "What is known, from the available historical records, about ONE selected
//    occurrence?"
//
// It NEVER answers whether anything should execute. It operates ONLY on
// synthetic descriptive records. Every function/predicate here is GHOST, so the
// model cannot be compiled into an operational decision engine and is connected
// to no controller, scheduler, adapter or tool.
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. There is NO production
// correspondence in this file: no production field/namespace is assumed, no
// globally unique identifier is assumed, no persisted revision binding is
// assumed. Provenance/attribution is an INPUT PREMISE (`attribution`), not a
// claim that production records are trustworthy.
//
// NOTHING HERE CLAIMS: durable admission, external effect, current execution
// authority, retry/recovery authority, crash durability, or that any of these
// are conferred by a historical classification.

// ---------------------------------------------------------------------------
// 0. Domain types (analytical classifications, NOT production enums/schema)
// ---------------------------------------------------------------------------

// Identity / attribution of ONE candidate record relative to the SELECTED
// occurrence. This is a premise supplied to the model; the model proves
// consequences of the premise, never the truth of the premise.
datatype Attribution =
  | Attributed          // positively correlated to the selected occurrence
  | Unrelated           // positively a different occurrence
  | AmbiguousIdentity   // identity cannot be resolved to the selected occurrence
  | RevisionUnknown     // correlated, but argument-revision correspondence unknown

// The kind of historical fact a candidate record claims to carry.
datatype Claim =
  | ClaimAdmission                // attributable recorded admission
  | ClaimDenial                   // attributable recorded denial
  | ClaimIntentOnly               // a request/intent, NOT a decision
  | ClaimLegacyObservation        // legacy record lacking an admission discriminator
  | ClaimInvocationObserved       // attributable observed invocation
  | ClaimNonInvocationRecorded    // explicitly recorded non-invocation fact
  | ClaimResult                   // attributable recorded result
  | ClaimErrorResult              // attributable recorded error result

// Readability / acknowledgment of a candidate record.
datatype Availability =
  | ReadableEvidence              // readable recorded evidence (ack/ordering NOT established)
  | ReadableAckEstablished        // readable AND write-acknowledgment separately established
  | UnavailableEvidence           // missing / unreadable / malformed / incompatible

// ONE synthetic descriptive record. `payloadTag` is an IRRELEVANT payload slot:
// the classifier must NOT depend on payload content (data minimization), which
// lets equivalent legacy observations be shown indistinguishable.

// ---------------------------------------------------------------------------
// 1. Output classifications, one per independent dimension
// ---------------------------------------------------------------------------

datatype DecisionClass =
  | DecisionRecordedAdmission
  | DecisionRecordedDenial
  | DecisionNotRecorded           // no positive decision fact; NOT "never admitted"
  | DecisionConflicting           // contradictory / unresolved candidates
  | DecisionUnavailable           // evidence present but not positively usable

datatype InvocationClass =
  | InvocationObserved
  | InvocationNonInvocationRecorded
  | InvocationNotRecorded
  | InvocationConflicting
  | InvocationUnavailable

datatype OutcomeClass =
  | OutcomeRecorded
  | OutcomeNotRecorded
  | OutcomeConflicting
  | OutcomeUnavailable

datatype PersistenceClass =
  | PersistenceAckUnknown
  | PersistenceAckEstablished
  | PersistenceUnavailable

// The following four output carriers exist ONLY so that "never conferred" is a
// non-trivial, adversarially testable theorem (a mutant that emits the
// affirmative constructor fails the conservation lemma).
datatype DurabilityClaim = DurabilityNotEstablished | DurabilityEstablished
datatype CurrentAuthorization = AuthorizationNeverConferred | AuthorizationConferred
datatype ExternalEffectClaim = EffectNotEstablished | EffectEstablished
datatype RetryPosture = NoRetryRecommended | RetryRecommended

datatype Classification = Classification(
  decision: DecisionClass,
  invocation: InvocationClass,
  outcome: OutcomeClass,
  persistence: PersistenceClass,
  durabilityClaim: DurabilityClaim,
  currentAuthorization: CurrentAuthorization,
  externalEffect: ExternalEffectClaim,
  retryPosture: RetryPosture
)

// ---------------------------------------------------------------------------
// 2. Candidate eligibility
// ---------------------------------------------------------------------------

// A POSITIVE attributable record: positively correlated to the selected
// occurrence AND not unavailable. Only such a record can establish a positive
// fact. Unrelated, ambiguous, revision-unknown and unavailable records never
// establish a positive fact.
ghost predicate IsPositive(r: EvidenceRecord) {
  r.attribution == Attributed && r.availability != UnavailableEvidence
}

// A candidate that concerns the selected occurrence but cannot establish a
// positive fact (ambiguous identity, revision unknown, or unavailable). An
// Unrelated record is about another occurrence and is excluded entirely.
ghost predicate IsUnresolvedCandidate(r: EvidenceRecord) {
  r.attribution != Unrelated && !IsPositive(r)
}

datatype EvidenceRecord = EvidenceRecord(
  attribution: Attribution,
  claim: Claim,
  availability: Availability,
  payloadTag: nat
)

// ---------------------------------------------------------------------------
// 3. Per-dimension classifiers (pure, order-independent membership queries)
// ---------------------------------------------------------------------------
// Each classifier is a function of the SET of records present: it is defined
// exclusively through `exists i :: ... rs[i] ...`. It therefore cannot resolve
// conflicts by arrival time, key order or a preferred payload slot.

// ---- Decision dimension ----
ghost function HasPositiveDecision(rs: seq<EvidenceRecord>, c: Claim): bool {
  exists i :: 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
}
ghost function HasUnresolvedDecision(rs: seq<EvidenceRecord>): bool {
  exists i :: 0 <= i < |rs| && IsUnresolvedCandidate(rs[i]) &&
    (rs[i].claim == ClaimAdmission || rs[i].claim == ClaimDenial)
}
ghost function ClassifyDecision(rs: seq<EvidenceRecord>): DecisionClass {
  var posA := HasPositiveDecision(rs, ClaimAdmission);
  var posD := HasPositiveDecision(rs, ClaimDenial);
  var unres := HasUnresolvedDecision(rs);
  if (posA && posD) || ((posA || posD) && unres) then DecisionConflicting
  else if posA then DecisionRecordedAdmission
  else if posD then DecisionRecordedDenial
  else if unres then DecisionUnavailable
  else DecisionNotRecorded
}

// ---- Invocation dimension ----
ghost function HasPositiveInvocation(rs: seq<EvidenceRecord>, c: Claim): bool {
  exists i :: 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
}
ghost function HasUnresolvedInvocation(rs: seq<EvidenceRecord>): bool {
  exists i :: 0 <= i < |rs| && IsUnresolvedCandidate(rs[i]) &&
    (rs[i].claim == ClaimInvocationObserved || rs[i].claim == ClaimNonInvocationRecorded)
}
ghost function ClassifyInvocation(rs: seq<EvidenceRecord>): InvocationClass {
  var obs := HasPositiveInvocation(rs, ClaimInvocationObserved);
  var non := HasPositiveInvocation(rs, ClaimNonInvocationRecorded);
  var unres := HasUnresolvedInvocation(rs);
  if (obs && non) || ((obs || non) && unres) then InvocationConflicting
  else if obs then InvocationObserved
  else if non then InvocationNonInvocationRecorded
  else if unres then InvocationUnavailable
  else InvocationNotRecorded
}

// ---- Outcome dimension ----
ghost function HasPositiveOutcome(rs: seq<EvidenceRecord>, c: Claim): bool {
  exists i :: 0 <= i < |rs| && IsPositive(rs[i]) && rs[i].claim == c
}
ghost function HasUnresolvedOutcome(rs: seq<EvidenceRecord>): bool {
  exists i :: 0 <= i < |rs| && IsUnresolvedCandidate(rs[i]) &&
    (rs[i].claim == ClaimResult || rs[i].claim == ClaimErrorResult)
}
ghost function ClassifyOutcome(rs: seq<EvidenceRecord>): OutcomeClass {
  var res := HasPositiveOutcome(rs, ClaimResult);
  var err := HasPositiveOutcome(rs, ClaimErrorResult);
  var unres := HasUnresolvedOutcome(rs);
  if (res && err) || ((res || err) && unres) then OutcomeConflicting
  else if res || err then OutcomeRecorded
  else if unres then OutcomeUnavailable
  else OutcomeNotRecorded
}

// ---- Persistence dimension ----
ghost function HasReadableAttributed(rs: seq<EvidenceRecord>): bool {
  exists i :: 0 <= i < |rs| && rs[i].attribution == Attributed &&
    rs[i].availability != UnavailableEvidence
}
ghost function HasAckEstablishedAttributed(rs: seq<EvidenceRecord>): bool {
  exists i :: 0 <= i < |rs| && rs[i].attribution == Attributed &&
    rs[i].availability == ReadableAckEstablished
}
ghost function ClassifyPersistence(rs: seq<EvidenceRecord>): PersistenceClass {
  if !HasReadableAttributed(rs) then PersistenceUnavailable
  else if HasAckEstablishedAttributed(rs) then PersistenceAckEstablished
  else PersistenceAckUnknown
}


// ---------------------------------------------------------------------------
// 4. The single top-level read-only classification
// ---------------------------------------------------------------------------
// The last four fields are CONSTANT by construction; the conservation lemmas
// in the properties file prove they are never affirmative for ANY input, and
// the adverse controls show a mutant that emits them is rejected.

ghost function Classify(rs: seq<EvidenceRecord>): Classification {
  Classification(
    ClassifyDecision(rs),
    ClassifyInvocation(rs),
    ClassifyOutcome(rs),
    ClassifyPersistence(rs),
    DurabilityNotEstablished,
    AuthorizationNeverConferred,
    EffectNotEstablished,
    NoRetryRecommended
  )
}

// ---------------------------------------------------------------------------
// 5. Synthetic descriptive fixtures (non-operational; test inputs only)
// ---------------------------------------------------------------------------
// No real command text, secret, sensitive path, provider content or session
// data is represented: `payloadTag` is an opaque integer.

ghost function R_Admit(): EvidenceRecord { EvidenceRecord(Attributed, ClaimAdmission, ReadableEvidence, 0) }
ghost function R_Deny(): EvidenceRecord { EvidenceRecord(Attributed, ClaimDenial, ReadableEvidence, 0) }
ghost function R_IntentOnly(): EvidenceRecord { EvidenceRecord(Attributed, ClaimIntentOnly, ReadableEvidence, 0) }
ghost function R_Legacy(): EvidenceRecord { EvidenceRecord(Attributed, ClaimLegacyObservation, ReadableEvidence, 0) }
ghost function R_Result(): EvidenceRecord { EvidenceRecord(Attributed, ClaimResult, ReadableEvidence, 0) }
ghost function R_Error(): EvidenceRecord { EvidenceRecord(Attributed, ClaimErrorResult, ReadableEvidence, 0) }
ghost function R_Invoked(): EvidenceRecord { EvidenceRecord(Attributed, ClaimInvocationObserved, ReadableEvidence, 0) }
ghost function R_NonInvoked(): EvidenceRecord { EvidenceRecord(Attributed, ClaimNonInvocationRecorded, ReadableEvidence, 0) }
ghost function R_UnrelatedAdmit(): EvidenceRecord { EvidenceRecord(Unrelated, ClaimAdmission, ReadableEvidence, 0) }
ghost function R_AmbiguousAdmit(): EvidenceRecord { EvidenceRecord(AmbiguousIdentity, ClaimAdmission, ReadableEvidence, 0) }
ghost function R_RevUnknownAdmit(): EvidenceRecord { EvidenceRecord(RevisionUnknown, ClaimAdmission, ReadableEvidence, 0) }
ghost function R_UnavailableAdmit(): EvidenceRecord { EvidenceRecord(Attributed, ClaimAdmission, UnavailableEvidence, 0) }
ghost function R_AckAdmit(): EvidenceRecord { EvidenceRecord(Attributed, ClaimAdmission, ReadableAckEstablished, 0) }

