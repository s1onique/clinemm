# ACT-CLINEMM-HAA-02-09 — Representation contract and bounded candidate (W2)

## Selected representation

ONE minimal, passive, read-only JSON representation (schema tag
`haa0209.passive-admission-evidence.v1`) plus a pure interpreter, in
**test/specification scope**:

`apps/vscode/src/sdk/__tests__/fixtures/haa0209.passive-admission-evidence-representation.ts`

**Reuse disposition:** reuse of an incumbent passive record is NOT sufficient for
the admission-decision fact (the persisted transcript carries intent + outcome
only). Incumbent reuse IS preserved where it exists: the real
`readPersistedMessagesFile` reader and its return semantics are exercised and
unchanged. Disposition: **one minimal candidate representation** — not a new
production enum, schema, journal, store, wire type or authority mechanism.

## Record shape (data-minimized, opaque)

```
{ schema, provenance, recordId, occurrenceId, sessionId?, attribution, claim, availability, payloadTag }
```

- `provenance`: `synthetic_candidate` | `unestablished` (carried unchanged; never upgraded).
- `attribution`: `Attributed | Unrelated | AmbiguousIdentity | RevisionUnknown`.
- `claim`: `ClaimAdmission | ClaimDenial | ClaimIntentOnly | ClaimLegacyObservation | ClaimInvocationObserved | ClaimNonInvocationRecorded | ClaimResult | ClaimErrorResult`.
- `availability`: `ReadableEvidence | UnavailableEvidence`.
- `payloadTag`: opaque non-negative integer (payload content must not influence interpretation).
- Separate `acknowledgments`: `{ recordId, claim }` — scoped to ONE exact record AND fact.

No raw command text, secret, credential, provider payload, sensitive path or
session content is representable (all identifiers fixed opaque synthetic values).

## Correspondence to the HAA-02-08 interpretation contract

| HAA-02-08 abstract element | Candidate realization | Notes |
| --- | --- | --- |
| `Attribution` | `attribution` field + occurrence/session scoping | premise, not validated trust |
| `Claim` | `claim` field | intent/decision/invocation/outcome kept separate |
| `Availability` (`ReadableEvidence`, `ReadableAckEstablished`, `UnavailableEvidence`) | `availability` + record-scoped `acknowledgments` resolved at read time | ack not carried on the record |
| `IsPositive(r)` = Attributed ∧ readable | `isPositive`: Attributed ∧ readable ∧ provenance ≠ unestablished | stricter: provenance must be explicit |
| `ClassifyDecision/Invocation/Outcome/Persistence` | `classifyDecision/…` — same membership-only rules | order-/payload-independent |
| constant non-claims (`DurabilityNotEstablished`, `AuthorizationNeverConferred`, `EffectNotEstablished`, `NoRetryRecommended`) | `classifyHistoricalEvidence` constants | never affirmative |
| `DecisionConflicting` | reversed-input equality preserved | no preferred record |

Interpretation mapping proven in the properties gate (re-run: 33 verified, 0
errors): a denied observation alone does not establish non-invocation; a result
alone does not establish admission; absent/ambiguous/revision-unknown/unavailable
evidence never becomes a positive claim.

## Record-specific acknowledgment (difference from the abstract existential)

- Aggregate `persistence` mirrors the HAA-02-08 existential property.
- `acknowledgmentScope.acknowledged` lists ONLY the exact `(recordId, claim)`
  pairs with an independent acknowledgment observation.
- `acknowledgmentScope.readableWithoutAcknowledgmentRecordIds` lists readable
  records without acknowledgment.
- An acknowledgment of another record or another claim never propagates.
- Readable ≠ acknowledged; acknowledged ≠ crash durability.

## Non-claims (structural and behavioural)

- A candidate record is a historical description — **never** an execution
  credential, replay instruction, evidence of external effect, retry
  recommendation, or proof of pre-effect crash-safe commitment.
- **PRODUCER_CORRESPONDENCE_NOT_ESTABLISHED:** no incumbent trusted historical
  producer supplies the admission fact; a candidate may represent a hypothetical
  fact and is never reported as produced by the system.
- No runtime emission hook, writer, execution-path integration, approval policy,
  recovery behaviour or user session was modified.
- Finite example tests are not a universal formal-equivalence claim; the
  properties gate remains the abstract guarantee.
- `CURRENT_EXECUTION_AUTHORITY = NOT_CONFERRED`; `EXTERNAL_EFFECT_STATUS =
  NOT_ESTABLISHED`; `DURABLE_ADMISSION = NOT_ESTABLISHED`;
  `RESTART_OR_CRASH_DURABILITY = NOT_QUALIFIED`; `RETRY_AUTHORITY =
  NOT_ESTABLISHED_OR_OUT_OF_SCOPE`; `RECOVERY_IMPLEMENTATION = NONE`.

## Bounded delta

Changed production files: **NONE**. Only two new test-scope files were added
(the candidate fixture module and the P0–P9 suite). No production writer,
persistence schema, restoration path or user-facing protocol changed.

## First missing independently observable edge

An occurrence-correlated, persisted admission-decision fact with an independent
acknowledgment observation — i.e. a trusted historical producer + a reader edge
that can be observed without a runtime emission hook. Not established here.
