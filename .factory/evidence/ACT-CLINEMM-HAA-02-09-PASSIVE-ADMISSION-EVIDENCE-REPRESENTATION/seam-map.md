# ACT-CLINEMM-HAA-02-09 — Seam map (W1 passive source reconnaissance)

All source citations are at the bound subject tree
`521d2b46ce619aec2407ea57999ece4439785420`.

## 1. Where the candidate historical information is produced

**No trusted host-side historical producer of an occurrence-correlated admission
decision fact exists.** Established by HAA-02-06/07/08 and re-confirmed here.

| Candidate source | What it actually records | Evidence class |
| --- | --- | --- |
| Persisted message transcript (`StoredMessageWithMetadata` = `MessageWithMetadata`, `sdk/packages/core/src/types/session.ts`) | Only `tool-call` (intent) and `tool-result` (outcome) parts + ordinary message `id` metadata. **No** admission/decision field. | REAL_PRODUCTION_SEAM (bytes via real writer); SYNTHETIC_REAL data |
| `toolExecutionInvoked` / `admissionRevalidation` / `executionDisposition` / `executionInvoked` (`sdk/packages/agents/src/agent-runtime.ts`) | Per-call IN-MEMORY values; never persisted to the transcript | Not readable after run |
| Typed runtime outcome (`onToolRuntimeOutcome`) | In-memory hook observation; outcome class only | Not persisted |
| V2 audit / approval capture records | Exist on OTHER routes; not admission authority for the transcript | Out of selected route |

**Historical producer provenance = PRODUCER_CORRESPONDENCE_NOT_ESTABLISHED.**
A candidate record in this ACT is a test-authored HYPOTHETICAL fact. It is never
reported as produced or stored by the system.

## 2. Record identity namespace and revision evidence actually retained

- The incumbent occurrence namespace is `toolCallId` (carried unchanged into
  `tool-call`/`tool-result` parts and into `AgentToolContext.toolCallId`).
- **No revision binding** is retained on the persisted transcript.
- **No persisted acknowledgment** exists: the writer is an ordinary
  `writeFileSync` (no fsync, no atomic rename). Readability is NOT acknowledgment;
  acknowledgment is NOT crash durability.

Candidate representation keeps these separate: opaque `occurrenceId` /
`recordId`, optional opaque `sessionId`, an explicit `attribution` premise
(`Attributed | Unrelated | AmbiguousIdentity | RevisionUnknown`), an explicit
`availability` (`ReadableEvidence | UnavailableEvidence`), and a separate
record-scoped `acknowledgment` observation (`{recordId, claim}`).

## 3. Selected reader and what it can distinguish

- **Reader exercised (REAL_PRODUCTION_SEAM):** a FRESHLY constructed
  `LocalRuntimeHost` over the same isolated directory →
  `readSessionMessages` → `readPersistedMessagesFile`.
- **Incumbent reader limitation (observed):** `readPersistedMessagesFile`
  returns `[]` for missing / empty / malformed / wrong-shape input — it does
  NOT distinguish absent from malformed from incompatible. That behavior is
  **conserved** (P0/P7); it is not widened here.
- **Candidate passive reader (SYNTHETIC_CANDIDATE scope):**
  `readEvidenceDocumentFromText` distinguishes `absent` / `malformed` /
  `incompatible` / `readable` explicitly. This is a specification-scope
  capability, NOT a production behaviour change.

## 4. Acknowledgment scope (W1 finding)

The HAA-02-08 model's `PersistenceClass` uses an aggregate EXISTENTIAL
acknowledgment over attributed readable records. That is a historical
availability property. It is **not** evidence that a different admission record
was acknowledged. The candidate therefore:
- keeps the aggregate `persistence` classification (contract correspondence), AND
- exposes **record-scoped** `acknowledgmentScope.acknowledged` entries keyed by
  `(recordId, claim)`, and never propagates acknowledgment to another record or
  another fact.

## 5. Incumbent contracts that must remain unchanged

- Persisted transcript content, tool-result semantics (`is_error`), and session
  status: unchanged (P0/P7 assert content/semantics/status preserved and bytes
  not rewritten).
- `readPersistedMessagesFile` return semantics: unchanged.
- Closed predecessor evidence (HAA-02-04/05-C1/06/07/08): unchanged, verified.

## 6. Evidence-class lexicon used in this ACT

- `REAL_PRODUCTION_SEAM` — real production writer/reader exercised on test-owned
  disposable storage with synthetic data.
- `SYNTHETIC_CANDIDATE` — the candidate passive representation/records; no
  production provenance claimed.
- `SYNTHETIC_REAL` — real production writer produced the synthetic transcript
  bytes actually read back.

## 7. First missing production correspondence

No occurrence-correlated persisted **admission decision** fact at or before the
effect boundary, and no independently observable historical **acknowledgment** of
such a fact. This ACT does not add a runtime emission hook, writer or
execution-path integration to resolve it.
