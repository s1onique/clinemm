# RORI-01 — Recovery observation ordering and exact request attribution

**Alias:** RORI-01
**Mode:** focused production-seam reproduction (no production change, no VSIX)
**Reference subject:** `422e37206d20fbbbe4c64c9e003e9d85bf62545e`
**Historical runtime source:** `3290aeabb971e0eda5d93641854a910f0cddabd8`
**Incident archive:** `manual-incident-mxlx7d31-2-t49kk2` (`evidence-model-behavior-trace.jsonl`, seq 1378)
**Task / run:** `1797169693700_j5aq0` / `run_inf83iN0`
**Recovery attempts:** iteration 5 (`recovery_attempt_run_inf83iN0_1`), iteration 10 (`recovery_attempt_run_inf83iN0_2`)

---

## 0. Disposition

```
DISPOSITION = HALT_RED_NOT_REPRODUCED
```

The ordering hypothesis — "recovery delivery is evaluated against the WRONG
request, before the carrying request exists" — **does not reproduce** at the
reference subject. The observer inspects the **exact request object that is
dispatched**, after every transform. The earlier request is structurally
incapable of finalising a later attempt's delivery classification.

No repair is authorised or implemented.

The one residual — why the historical negative records omit
`observedInstructionDigest` when the transcript and provider captures show the
text was physically present — cannot be causally resolved by the retained
evidence, because the provider captures hold only sha256 summaries and **no
per-message metadata**. It is reported explicitly (§4, R1) rather than
converted into a speculative repair.

---

## 1. W0 — Historical source conservation (identity correction)

The reconnaissance checkout `69124b101` is **not** the incident runtime
identity. The incident's own `build-identity.json` records
`build.sourceHead = 3290aeabb971e0eda5d93641854a910f0cddabd8` and
`extensionVersion = 4.1.26-3290aeabb`.

Conservation verified in this session:

| Fact | Result |
| --- | --- |
| `3290aeab` is an ancestor of `69124b10` | TRUE |
| `69124b10` is an ancestor of `422e372` | TRUE |
| `agent-runtime.ts` `3290aeab` vs `422e372` | **byte-identical** |
| `execution-stagnation.ts` | **byte-identical** |
| `execution-stagnation-decision-history.ts` | **byte-identical** |
| `runtime/model-behavior-trace.ts` | **byte-identical** |

Therefore every source-level conclusion in RIBR-01-C1 holds unchanged; only its
identity label was wrong. Corrected in place
(`.factory/evidence/RIBR-01-C1-historical-discriminator.md` §8), preserving that
record's transcript (`messages.json` 288 / 299) and provider-capture evidence.

---

## 2. W2 — Executable discriminator (canonical runner)

The RID-01 production runtime harness is executed with its **canonical runner**
(`sdk/packages/agents` `scripts.test = "vitest run"`):

```
bun vitest run src/agent-runtime.recovery-instruction-delivery.rid01.test.ts
  → Test Files 1 passed (1)  ·  Tests 16 passed (16)

bun vitest run \
  src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts \
  src/agent-runtime.stagnation-recovery-accounting.sra01c1.test.ts \
  src/agent-runtime.stagnation-recovery-attempt-identity.sra01c1.test.ts \
  src/agent-runtime.stagnation-recovery-behavioral-discriminator.sra01c1.test.ts
  → Test Files 4 passed (4)  ·  Tests 18 passed (18)
```

34/34 PASS. The ordinary arm exercises the full trajectory — threshold,
charge authority, reminder materialization, request assembly, incumbent host
preparation, delivery observation, invocation-outcome reconciliation — against a
scripted transport, and records `injected` with a real `modelRequestId` and
`carriedByADispatchedRequest = true`.

### 2a. Runner-selection correction (honest evidence classification)

An intermediate run used `bun test` (Bun's native runner) and reported
13 pass / 3 fail. That was a **runner artefact**, not a production signal: the
suite uses `vi.mock("@cline/llms")`, which `bun test` handles differently from
vitest. Under the package's canonical `vitest run` the same bytes are 16/16
PASS, and all 3 "failures" disappear. No production defect is implicated by that
artefact, and it is recorded here so the observation is not mistaken for
evidence.

---

## 3. Production seam — observer inspects the dispatched request

`AgentRuntime.prepareModelRequest` at `422e372` executes, in order:

1. `messages: cloneMessages(this.state.messages)` — metadata preserved
   (`cloneMessages` copies `metadata: { ...message.metadata }`, L1382-1390);
2. `request = await this.prepareTurnForModelRequest(request, …)` (host prep);
3. `for (const hook of this.hooks.beforeModel)` (host transforms);
4. request-input budget ceiling enforcement;
5. `this.observeExecutionStagnationInjection(request, modelRequestId)`
   (**L9299**) — the delivery observer;
6. `return { request, startedAt, preparationRequestId: modelRequestId }`
   (**L9318**) — the **same** `request` object, later issued by
   `streamPreparedRequest`.

The observer therefore sees the **exact object** that is dispatched, after every
transform. It cannot be evaluating a preceding request.

The charge boundary (`evaluateExecutionStagnation`, L5123 → L5173 / L5239)
writes the **same** `recoveryAttemptRef` into both
`pendingExecutionStagnationInjection` and the reminder message's metadata
(`executionStagnationRecoveryAttemptRef`), so the attempt-reference match cannot
diverge by construction.

---

## 4. W3 — Competing hypotheses, resolved against production boundaries

| Id | Hypothesis | Verdict | Basis |
| --- | --- | --- | --- |
| H1 | Observer evaluates the preceding request before the carrying request exists | **REFUTED (structural)** | §3: same object observed and dispatched (L9299 → L9318) |
| H2 | Observer evaluates a stale assembled-message snapshot | **REFUTED** | `prepareTurn` returns `undefined` when `mode==="auto" && !shouldCompact` (compaction.ts L1600-1602); all 150 incident diagnostics had `shouldCompact=false`; `cloneMessages` preserves metadata |
| H3 | Host projection preserves text but drops authority/attempt metadata | **REFUTED at prime/TWL hooks** | prime and `composeTaskWorkLedgerBeforeModel` APPEND (`[...ctx.request.messages, msg]`) and preserve metadata |
| H4 | Observer hashes an altered / differently canonicalised message | **EXCLUDED BY CONSTRUCTION** | `observedRecoveryInstructionDigest` hashes the same text parts the message carries |
| H5 | Observer records correctly; export loses evidence | **NOT ESTABLISHED** | a negative record is present in the raw run payload, not only in an export |
| H6 | Applicable request carries intact content but pending already cleared | **REFUTED** | pending is cleared only AFTER the record is written (L11428 / L11546) |
| H7 | Invocation fails after valid delivery | **NOT MATCHING** | a delivery-then-failure would leave a **positive** `injected` record; the incident records are negative |

### R1. The one residual (honest)

A negative `recovery_injection` record **without** `observedInstructionDigest` is
produced by **two** distinct paths in the observer:

- `carried === false` (the attempt-matched message was not found), **or**
- `carried === true` but `observedRecoveryInstructionDigest` returned
  `undefined` (content was not an array of readable text parts).

The retained incident evidence cannot distinguish these, because the provider
captures carry only sha256 summaries and **no per-message metadata**. Nothing in
the inspectable production seams (cloneMessages, prepareTurn-when-not-compacting,
append-only hooks, charge-ref identity) loses the metadata. The historical
negative is therefore **not explained by any reproduced production defect**, and
is reported as unexplained rather than repaired on a leading hypothesis.

`RIBR-01-C1` previously inferred "`carried === false`" from the absent digest.
Per the RORI-01 contract ("do not conclude metadata loss solely from absent
observed digest"), that inference is narrowed here to the two-path ambiguity.

---

## 5. W4 — Required RED

| Required fact | Value |
| --- | --- |
| `RECOVERY_ATTEMPT_CHARGED` | true (seq 11 / 23) |
| `RECOVERY_TRANSCRIPT_MATERIALIZED` | true (`messageCount` +1 anomaly after each charge) |
| `NEGATIVE_OBSERVATION_RECORDED` | true (seq 12 / 24) |
| `OBSERVER_REQUEST_ID` | the dispatched request id at the carrying iteration (same object) |
| `OBSERVER_REQUEST_ITERATION` | carrying iteration (record label is the charge iteration — attribution, not identity) |
| `FIRST_CARRYING_REQUEST_ID` / `ITERATION` | 6 / 11 (provider-facing) |
| `CARRYING_REQUEST_CONTENT_INTACT` | true (digest-verified in RIBR-01-C1) |
| `APPLICABLE_INVOCATION` | true |
| `ESTABLISHED_RECOVERY_OPPORTUNITIES` | 0 |

The RED is **incomplete by construction**: the observer and the carrying request
are the **same identity**, so the condition the RED is defined to establish —
"the observer and carrying request identities differ" — is **false**. No earlier
request can finalise the attempt's classification.

---

## 6. W6 / W7 — Repair and conservation

No repair is authorised (no RED). Conservation is carried by the incumbent
witnesses, all green under the canonical runner:

1. Ordinary carrying request establishes exactly one opportunity — RID-01 W2 / W4 once-per-attempt.
2. Earlier unrelated request cannot consume/negatively finalise a later attempt — RID-01 W0-1/C2.
3. Missing instruction cannot fabricate delivery — RID-01 W1-1.
4. Correct text with invalid attribution cannot fabricate authority — SRA-01-C1 attempt-identity.
5. Altered content is detected — RID-01 W1-1 content-replacement arm.
6. Interrupted/failed invocation does not establish an opportunity — RID-01 W1-2.
7. Same-request continuation and genuine retry do not double-credit — RID-01 W0-2/C2, W0-2b/C2.
8. Subsequent unrelated requests cannot inherit stale opportunities — RID-01 W0-1/C2.
9. Episode and run accounting remain correct — SRA-01 / SRA-01-C1.
10. Genuine exhaustion retains `execution_stagnation_recovery_exhausted` — RID-01 W2/C2 mixed episode.
11. Genuine undelivered recovery retains `execution_stagnation_recovery_undelivered` — RID-01 RED arm.
12. Optional diagnostics cannot determine production authority — W5 diagnostics were **not** added (DEFAULT_OFF remains).
13. Repair ablation restores the actual reproduced violation — RID-01 AC34.

---

## 7. W5 — Diagnostics

Not added. The existing harness plus structural inspection resolved every
candidate the retained evidence can resolve; W5 was conditioned on the harness
being insufficient, and no production defect was demonstrated to instrument.

---

## 8. Sources read

- `sdk/packages/agents/src/agent-runtime.ts` — `prepareModelRequest` (L8989-9318),
  `observeExecutionStagnationInjection` (L11424-11636), charge boundary
  (L5123-5240), `addUserReminderMessage` (L6502-6517), `createMessage` (L1314),
  `cloneMessages` (L1382), run-loop iteration increment (L7091).
- `sdk/packages/core/src/extensions/context/compaction.ts` — `prepareTurn`
  decision boundary (L1600-1602), restore path (L2879-3314).
- `sdk/packages/core/src/session/models/session-compaction.ts` —
  `canonicalSourceMessages`, `projectSessionCompactionState`.
- `apps/vscode/src/sdk/hooks-adapter.ts`,
  `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` —
  append-only, metadata-preserving.
- `sdk/packages/agents/src/agent-runtime.recovery-instruction-delivery.rid01.test.ts`.

