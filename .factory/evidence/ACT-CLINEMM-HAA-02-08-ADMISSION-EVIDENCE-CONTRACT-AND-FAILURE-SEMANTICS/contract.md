# ACT-CLINEMM-HAA-02-08 — Frozen read-only evidence contract (W2)

This is an **analytical, read-only evidence-classification contract**, NOT a production
enum, schema, persistence design, journal or execution state machine. The classifier
answers ONLY *"what is known, from the available historical records, about ONE selected
occurrence?"*. It **never** answers whether anything should execute.

Model: `tools/formal-verification/verification/haa0208.admission-evidence-contract.dfy`
(all functions `ghost` → cannot be compiled into an operational decision engine and is
connected to no controller, scheduler, adapter or tool).
Gate: `tools/formal-verification/verification/haa0208.admission-evidence-properties.dfy`.

## Core frozen invariant
**missing decision ≠ denial; recorded outcome ≠ admission; recorded admission ≠ current
authorization; recorded result ≠ external effect; readable record ≠ durable pre-effect
commitment.** Absence of evidence is never evidence of denial, non-invocation or
non-effect.

## Independent observation dimensions (analytical classifications)
| Dimension | Admissible interpretation |
| --- | --- |
| Identity / attribution (`Attribution`) | `Attributed` (correlated to selected occurrence) / `Unrelated` (different occurrence) / `AmbiguousIdentity` / `RevisionUnknown` |
| Decision evidence (`DecisionClass`) | `DecisionRecordedAdmission` / `DecisionRecordedDenial` / `DecisionNotRecorded` (no positive fact; NOT "never admitted") / `DecisionConflicting` / `DecisionUnavailable` |
| Invocation evidence (`InvocationClass`) | `InvocationObserved` / `InvocationNonInvocationRecorded` (only if independently recorded) / `InvocationNotRecorded` / `InvocationConflicting` / `InvocationUnavailable` |
| Outcome evidence (`OutcomeClass`) | `OutcomeRecorded` / `OutcomeNotRecorded` / `OutcomeConflicting` / `OutcomeUnavailable` |
| Persistence evidence (`PersistenceClass`) | `PersistenceAckUnknown` / `PersistenceAckEstablished` / `PersistenceUnavailable` |
| Durability (`DurabilityClaim`) | always `DurabilityNotEstablished` (an ordinary write/readback is weaker than crash-safe commitment) |
| Current authorization (`CurrentAuthorization`) | always `AuthorizationNeverConferred` — never established by a historical classification |
| Real external effect (`ExternalEffectClaim`) | always `EffectNotEstablished` — never established by this abstract contract |
| Retry posture (`RetryPosture`) | always `NoRetryRecommended` — outputs grant no permission, schedule no actions, recommend no retries/recovery |

## Candidate logical identity and provenance scope
- Identity is grounded in the actual source namespace (`toolCallId` carried into the
  runtime and persisted parts) but the pure model **does not assume** a globally unique
  identifier or a persisted revision binding. Revision correspondence that cannot be
  established is retained as `RevisionUnknown` instead of widening an approval.
- **Provenance is a PREMISE of the pure model, not an independently validated fact.**
  `Attribution` is an input supplied by the caller; the model proves *consequences* of
  that premise, never the trustworthiness of production records. No formal proof about
  an assumed trusted input is presented as proof of trustworthiness of production
  records.
- Data minimization: records carry only an opaque `payloadTag: nat`; no command text,
  secret, sensitive path, provider content or unrelated session data is represented.

## Required interpretation properties (all proven in the gate)
1. **Attribution** — unrelated records (`Unrelated`) cannot establish a fact for the
   chosen occurrence; a positive decision requires an `Attributed` + readable record.
2. **Decision/result separation** — an outcome (success OR error) without an
   independent admission record stays an outcome observation only.
3. **Unknown preservation** — absent / ambiguous / revision-unknown / unavailable
   evidence cannot be converted into a positive assertion (never a denial).
4. **Conflict preservation** — contradictory candidates yield explicit conflict; the
   classifier is defined by set-membership (`exists i :: …`) and is order-independent
   (no arrival-time, key-order or preferred-payload resolution).
5. **Legacy compatibility** — legacy observations lacking a discriminator
   (`ClaimLegacyObservation`) stay unclassified, not silently upgraded.
6. **Evidence-order honesty** — an application-level readback alone cannot establish
   pre-effect persistence or crash durability; timestamps alone are not causal proof.
7. **Historical-only semantics** — all outputs are inert descriptive observations; no
   permission, no scheduled actions, no retry/recovery recommendation.
8. **Conservation** — incumbent outcome/presentation semantics are unchanged; existing
   closed evidence is not invalidated by a new conceptual record.

## Assumptions and provenance scope (explicit)
- Attribution, readability, claim-kind and revision correspondence are **premises**.
- The model proves properties of the *classification function* over synthetic records;
  it is an abstract specification with **NO production correspondence**.
- Reference principle (not ClineMM evidence, not a compliance claim): NIST SP 800-53
  Rev. 5 AU-3 — attributable historical information (event identity, source, outcome).
  Only that applicable principle is used; no unrelated control or architecture adopted.

## Non-claims
`durableAdmission = NOT_ESTABLISHED`; `externalEffectStatus = NOT_ESTABLISHED`;
`currentExecutionAuthority = NOT_CONFERRED`; `retryAuthority = NOT_ESTABLISHED_OR_OUT_OF_SCOPE`;
`recoveryImplementation = NONE`; `restartOrCrashDurability = NOT_QUALIFIED`;
`liveQualification = NOT_EXECUTED`; `productionCorrespondence = NOT_QUALIFIED`.
No implementation ordering algorithm or operational workflow is specified or authorized.
