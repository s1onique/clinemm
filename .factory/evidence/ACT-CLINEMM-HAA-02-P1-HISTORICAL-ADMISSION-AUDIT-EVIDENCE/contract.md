# ACT-CLINEMM-HAA-02-P1 — Bounded passive audit contract (W1)

Judging specification: the read-only HAA-02-08 interpretation properties. HAA-02-09 is
used as reference test evidence only (not a production reader and not a drop-in
implementation). The new representation is the production observation/document type
in `apps/vscode/src/sdk/historical-admission-audit.ts`.

## Required contract (against the selected v2-capture retrospective source)

| Property | Frozen contract |
| --- | --- |
| Event semantics | Independently observed historical fact: a composed host **policy** decision (`hostDecision.compose.v2`: allow/ask/deny + source) plus request-scope entry/terminal markers. NEVER an admission, invocation, outcome or effect fact; `event.admissionFact` is the constant `"NotEstablished"`. |
| Provenance | Producer is the real host emitter `emitV2Capture`. Provenance is structural: `provenance: "HostEmitterContractShape"`, `authenticity: "NotAuthenticated"`. Record shape and code points are validated; archive bytes are not authenticated, so a fixture cannot be reported as a trusted host fact. No caller-asserted trust field is accepted. |
| Attribution | Only request-scope correlation (`correlationScope: "RequestScopeOnly"`): `correlationId` (+ optional `commandDigest`). Occurrence attribution `NotEstablishableFromSelectedSource`; session attribution `NotRecordedBySelectedSource`; `revisionCorrespondence: "RevisionUnknown"`. Reused correlation id (multiple digests) or conflicting decisions → `AmbiguousIdentity`; a different id → `Unrelated`. Never cross-session or occurrence inference. |
| Evidence identity | Records are never conflated: conflicting decisions are `Conflicting` (order- and payload-independent membership over the set); duplicate identical observations are counted, not de-duplicated into a fact; archive-level excluded other code points are counted and their data never carried. |
| Data minimization | Strict input allowlists per code point (top-level keys exactly `correlationId, commandDigest, codePoint, scope, data`; entry data keys `toolName, isCommand`; compose data keys `finalDecision, finalSource`; terminal data must be `{}`). Any unexpected field, unbounded token or wrong type makes the archive `incompatible` with NO positive observation. Outputs carry bounded tokens/booleans/enums only; `toolName` and all other code-point data are validated but NOT carried; no raw commands, arguments, provider payloads, secrets, credentials or sensitive paths. |
| Availability | `AbsentEvidence` / `UnreadableEvidence` / `MalformedEvidence` / `IncompatibleEvidence` / `ReadableEvidence` are explicit and non-positive when not readable. Empty or unrelated evidence never becomes a denial or an admission. No legacy record is upgraded or backfilled. |
| Acknowledgment | The v2-capture emitter is best-effort (`appendFileSync`, write errors swallowed, no fsync/rename, returns void); no record-specific acknowledgment is observable. `acknowledgment: "RecordingAckUnknown"` is constant. Readability of one record never establishes acknowledgment of another fact; readable ≠ acknowledged; acknowledged ≠ durable. |
| Historical-only | Constant non-claims: `durabilityClaim: "DurabilityNotEstablished"`, `currentAuthorization: "AuthorizationNeverConferred"`, `externalEffect: "EffectNotEstablished"`, `retryPosture: "NoRetryRecommended"`. The observation is descriptive only; it is not a credential, replay instruction, recovery input or operational plan. |
| Failure semantics | The reader is total over archive content and never throws on it; absent/unreadable/malformed/incompatible evidence is classified and surfaced as an audit limitation. Reading never writes, dispatches, schedules, retries or affects incumbent enforcement. Readback rejects any inflated non-claim (durability/authorization) as `incompatible`. |

## Evidence availability vs recording failure (honest boundary)

The reader reports the availability of the **evidence** it can see. It cannot
distinguish "no record was emitted" from "the best-effort append failed", because
`safeAppend` swallows the write failure. Therefore an absent archive is a
non-positive audit limitation, never evidence of denial/non-invocation/non-effect.

## HAA-02-09 P1 limitations addressed in the new representation

1. **Unique attribution is not assumed in ambiguous cases.** A correlation id with
   more than one `commandDigest` is `AmbiguousIdentity` even when the operator
   narrows by digest (`correlationIdReuse: true`); conflicting decisions are
   `Conflicting` + `AmbiguousIdentity`. No order/preferred-record resolution.
2. **Absent session/revision scope cannot produce false positive attribution.**
   Session and occurrence attribution are constants (`NotRecordedBySelectedSource` /
   `NotEstablishableFromSelectedSource`) and revision correspondence is always
   `RevisionUnknown`; a smuggled `sessionId` field makes the record `incompatible`.
3. **Inputs and outputs enforce data minimization (not merely type docs).** Inputs
   are allowlist-validated with bounded token patterns; unexpected data fields,
   non-boolean flags, non-enum decisions and unbounded strings are rejected. Outputs
   are built by explicit selection (entry `toolName` dropped; other code-point data
   dropped). Readback re-validates the allowlist and constant non-claims.

## Correspondence to HAA-02-08 properties (narrower fact)

- Decision/result separation: a policy decision observation never becomes an
  admission or outcome fact; outcome-only/unavailable evidence stays non-positive.
- Unknown preservation: absent/malformed/incompatible/value-not-recorded evidence
  stays non-positive, never a denial.
- Conflict preservation: conflicting candidate decisions yield explicit
  `Conflicting` independent of input order.
- Legacy compatibility: records not matching the strict emitter contract stay
  `incompatible` (never silently upgraded); no backfill.
- Evidence-order honesty: ordinary readable evidence establishes no pre-effect
  persistence and no crash durability.
- Historical-only: constant non-claims for every input.

## Non-claims

`DURABLE_ADMISSION = NOT_ESTABLISHED`; `EXTERNAL_EFFECT_STATUS = NOT_ESTABLISHED`;
`CURRENT_EXECUTION_AUTHORITY = NOT_CONFERRED`; `RETRY_AUTHORITY =
NOT_ESTABLISHED_OR_OUT_OF_SCOPE`; `RECOVERY_IMPLEMENTATION = NONE`;
`RESTART_OR_CRASH_DURABILITY = NOT_QUALIFIED`; `ADMISSION_DECISION_OBSERVED =
FALSE`; `OCCURRENCE_ATTRIBUTION = NOT_ESTABLISHABLE`; `SESSION_ATTRIBUTION =
NOT_RECORDED`; `ARGUMENT_REVISION_CORRESPONDENCE = UNKNOWN`.
