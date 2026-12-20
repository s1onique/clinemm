# ACT-CLINEMM-HAA-02-10 — Source inventory and eligibility decision (W1)

Judging specification: **HAA-02-08** read-only evidence contract
(`contract.md`; ghost model `haa0208.admission-evidence-contract.dfy`). The HAA-02-09
test-only candidate is **not** treated as a trusted reader or historical source here.
Reference principle (not ClineMM evidence, no compliance claim): NIST SP 800-92 treats
logging as a security accountability and information-integrity concern; only its
high-level audit-record interpretation and data-minimization principles are used.
<https://csrc.nist.gov/pubs/sp/800/92/final>

## Candidate sources evaluated (navigated from real source names in the repo)

### C1 — v2-capture diagnostic JSONL (`apps/vscode/src/sdk/v2-capture.ts`, `emitV2Capture`)

- **Event actually observed.** Request-scope observability code points emitted inside
  `SdkInteractionCoordinator.handleRequestToolApproval`
  (`sdk-interaction-coordinator.ts:446-467`): `approval.entry.v2` (data
  `{toolName, isCommand}`), `approval.terminal.v2` (data `{}`), plus the manual-ask UI
  probes `approval.ui.branch.v2` / `approval.ui.published.v2` (data includes
  `toolCallId`), and `hostDecision.compose.v2` from `SdkController.ts:1086-1092` (data
  `{finalDecision: result.decision?.kind, finalSource}`), plus authorization /
  parser-helper diagnostics. `capture.attach.v1` is process-scope.
  - The decision chain (`approval.entry.v2` / `hostDecision.compose.v2` /
    `approval.terminal.v2`) observes the **approval-request-scoped composed host policy
    decision** (allow/ask/deny at the `evaluateCommandToolApprovalWithPlan` boundary).
  - It does **not** observe the runtime **admission** decision. The last-synchronous
    admission revalidation and `toolExecutionInvoked` live only in memory in
    `AgentRuntime` (`agent-runtime.ts:13728-13755`; HAA-02-01 SI-04; HAA-02-07/08) and
    are never emitted to any audit sink.
- **Producer identity.** Real production source (REAL_SOURCE): `emitV2Capture` in
  `v2-capture.ts`, write-only observability (`appendFileSync` via best-effort
  `safeAppend`). Recorder identity is supportable.
- **Record / occurrence / session / revision identity retained.** `correlationId`
  (short ULID tail, 10 chars, minted per approval request by `newV2CorrelationId()`) +
  `commandDigest` (`sha256(toolInput)[0..12]`). **No `toolCallId`** on the decision
  chain (only the manual-ask UI probes carry it). `correlationId` is a per-request
  random id, **not** the occurrence identity and **not** a persisted revision binding;
  `commandDigest` is a text-derived hash prefix (collides on identical input) and is
  the "text equality" correspondence the ACT forbids relying on. Session id appears
  only on some auxiliary code points (`approval.sdk-controller.*`), not on the decision
  chain. Attribution to one specific occurrence **cannot** be established without
  chronology, digest/text equality or guessed revision correspondence.
- **Existing persisted artifact + safe passive reader.** Real-emitter-shaped artifacts
  exist only in live/factory capture roots (`raw/03-source-inventory-scan.txt`: 4
  `v2-capture.jsonl` files under `ACT-CLINEMM-SEATBELT-ALL-*`, 56 974 records) — **not
  test-owned** (live/factory approval captures) and they embed real session
  identifiers. The test-owned synthetic-live/hermetic captures carry a `ts` field the
  real emitter never writes and only `capture.attach.v1` (fixture-produced, not
  real-emitter). **No passive read-only reader** of the v2-capture JSONL exists: the
  emitter is write-only; the only reader is the ad-hoc Python collector
  `tools/factory/capture-approval-specimen.py` (a collector that writes a new capture
  tree, not a passive reader) and ad-hoc `readFileSync` in tests. `provider-request-
  capture-export.ts` reads a *different* record class.
- **What the artifact can prove.** At best: a composed host *policy* decision
  observation (`allow`/`ask`/`deny`) for one approval request, and request
  entry/terminal pairing. Not an occurrence admission decision; not an invocation,
  result, settlement or external effect. No record-specific acknowledgment is
  observable (`emitV2Capture` returns void; `safeAppend` swallows write failure; no
  fsync/rename — `DurabilityNotEstablished`).
- **Legacy / missing / malformed / conflicting handling.** Diagnostic-only; opt-in
  (`CLINEMM_CAPTURE_V2_PATH` or identity-gated dogfood auto-path); no reader, no schema
  validator, no conflict resolution. An absent record proves nothing.

### C2 — Persisted session transcript (`FileSessionService` → `messages.json` → `LocalRuntimeHost.readSessionMessages` / `readPersistedMessagesFile`)

- **Event observed.** `tool-call` intent and `tool-result` outcome only. No
  admission/decision field (HAA-02-06/07/08; re-confirmed HAA-02-09 P0
  `findAdmissionShapedKeys = []`).
- **Producer identity.** Real (REAL_PRODUCTION_SEAM), already qualified readback.
- **Eligibility edge missing.** Cannot substantiate an occurrence-specific historical
  **admission-decision** fact — the fact is simply absent from the record class (the
  previously localized admission-evidence gap, HAA-02-06/07/08/09).

### C3 — `tools/factory/capture-approval-specimen.py` derived projections (`approval-discriminator.json`, `binding.json`)

- A collector that **writes** new evidence directories from ambient data roots; not a
  passive read-only reader of an existing artifact, and its inputs are the C1/C2 record
  classes above. Does not add an independent producer.

### C4 — Other persisted stores (`activity.publication.v1`, completion-incident flight recorder, etc.)

- Diagnostic/completion observations; none records an occurrence-correlated **admission
  decision** fact. Out of the HAA-02 admission-decision scope.

## Eligibility decision

**INELIGIBLE — no existing passive historical record class satisfies all four edges.**
Exact missing edges (first-unestablished first):

1. **No occurrence-specific historical *admission-decision* producer.** The strongest
   incumbent audit record (`hostDecision.compose.v2`) observes the composed host
   *policy* decision (allow/ask/deny), not the runtime admission (in-memory
   `toolExecutionInvoked` / last-synchronous admission revalidation). The admission
   fact is never persisted or emitted.
2. **No passive read-only reader** for the audit JSONL (write-only observability); the
   incumbent qualified reader (`readPersistedMessagesFile`) reads the transcript, which
   carries no admission fact.
3. **No test-owned real-emitter artifact**: the only real-emitter-shaped artifacts are
   live/factory captures (with real session ids); the test-owned captures are
   fixture-shaped (`ts`, only `capture.attach.v1`).
4. **Occurrence attribution not establishable**: the decision chain carries
   `correlationId` (per-request short ULID) + `commandDigest` (text-hash prefix), no
   `toolCallId`, no revision binding — attribution would require chronology/text
   equality/guessed correspondence.
5. **No record-specific acknowledgment, no durability**: best-effort `appendFileSync`,
   errors swallowed, no fsync/rename.

Carried-forward HAA-02-09 P1 limitations (not repaired here, not silently assumed):
record-identity uniqueness was not established for arbitrary inputs; optional session
identity can leave attribution ambiguous; candidate permissive validation does not
demonstrate data minimization.

Consequence: W2 is **NOT EXECUTED**; the ACT takes the W3 closure path directly.
