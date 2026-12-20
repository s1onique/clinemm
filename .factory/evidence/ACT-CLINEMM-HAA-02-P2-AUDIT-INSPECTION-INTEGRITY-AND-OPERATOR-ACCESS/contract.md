# ACT-CLINEMM-HAA-02-P2 — Bounded passive integrity, privacy, resource and access contract

Judging specification: the read-only HAA-02-08 interpretation properties, applied only
where applicable; the P1 production observation type is reused (bounded extension, not a
new representation). No new model, theorem campaign or universal formal equivalence.

## W1 required properties and how they are met

| ID | Required property | Bounded contract (SUBJECT_HEAD) |
| --- | --- | --- |
| I1 | Readback semantic coherence | `validateObservationCoherence` rejects a structurally valid but inconsistent document as `incompatible`: unavailable evidence must have zero counts, `EvidenceUnavailable` semantics, `Unavailable` decision/attribution and a reason; readable evidence must carry no reason, conserve `decisionChain+excluded==total`, keep `matched<=decisionChain`, and agree semantics ↔ policyDecision ↔ attribution ↔ ambiguity. Conflicting decision sets must be canonical (sorted, deduplicated, ≥2). |
| I2 | Conservative identity | Request-scope matching is not occurrence/session/revision binding (constants preserved). A reused `correlationId` (>1 digest), a conflicting decision, OR a duplicated code-point observation (`duplicateObservation`, e.g. two `approval.entry.v2`) yields `AmbiguousIdentity`; never a positive attribution. Uniqueness is not inferred from an id or a matching digest alone. |
| I3 | Privacy / minimization | Inputs remain allowlist-validated per code point. `evidence.reason` is restricted to an explicit allowlist of the reader's own internal diagnostics (a free-form string is rejected). `unknown` must equal the constant non-claim list. Outputs carry only bounded tokens/booleans/enums; `toolName` and other code-point data are validated but never carried. Constant non-claims and `NotAuthenticated` provenance are preserved. |
| I4 | Bounded inspection | `HAA02P2_INSPECTION_LIMITS`: archive ≤ 4 MiB, ≤ 5000 records, ≤ 8192 chars/line; observation document ≤ 256 KiB. Any breach, invalid file, read error or absent evidence is a clear non-positive outcome (`absent`/`unreadable`/`malformed`/`incompatible`) and NEVER a partial/trusted subset. |
| I5 | Authorized local source | Only the operator-selected artifact is read (via the incumbent `showOpenDialog`); no automatic discovery, no model-supplied path, no user-session enumeration. `lstatSync` refuses symlinks and non-regular files before reading. Existing file-access restrictions are reused. |
| I6 | Conservation | The reader never writes, dispatches, schedules or retries; it confers no permission, alters no enforcement and fabricates no admission/effect/durability knowledge. Legacy archive bytes are unchanged; reading is side-effect free. |

## W2 consumer contract

- Exactly ONE existing operator-controlled, local, read-only surface:
  `ClineMM: Open Diagnostics` (`cline.openDiagnostics`).
- Reached only by an explicit human action; no model content or imported record can
  initiate inspection.
- Operator-visible scope distinguishes the host POLICY observation from runtime
  admission; shows availability, attribution limits, ambiguity and unknown states without
  leaking raw logs or sensitive values.
- No retry/replay/recover/resume button, task continuation or new execution command.
- No production artifact is auto-exported, transmitted or edited; no new public wire or
  filesystem authority.

## Evidence availability vs recording failure (unchanged honest boundary)

An absent/unreadable archive is a non-positive audit limitation, never evidence of
denial/non-invocation/non-effect. `RecordingAckUnknown` and `DurabilityNotEstablished`
remain constant (best-effort `appendFileSync`, swallowed write errors, no fsync/rename).

## Non-claims

`HISTORICAL_ADMISSION_FACT = NOT_ESTABLISHED`; `DURABLE_ADMISSION = NOT_ESTABLISHED`;
`EXTERNAL_EFFECT_STATUS = NOT_ESTABLISHED`; `CURRENT_EXECUTION_AUTHORITY =
NOT_CONFERRED`; `RETRY_AUTHORITY = NOT_ESTABLISHED_OR_OUT_OF_SCOPE`;
`RECOVERY_IMPLEMENTATION = NONE`; `RESTART_OR_CRASH_DURABILITY = NOT_QUALIFIED`;
`LIVE_QUALIFICATION = NOT_EXECUTED`; `FORMAL_VERIFICATION_EXECUTION = NOT_EXECUTED`.
A validated record format is NOT authentication (`authenticity: NotAuthenticated`).
Acknowledgment stays unknown unless independently observed (not part of this milestone).
