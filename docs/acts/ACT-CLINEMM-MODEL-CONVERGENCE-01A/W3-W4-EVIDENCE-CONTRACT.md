# ACT-CLINEMM-MODEL-CONVERGENCE-01A — W3/W4 evidence contract

**Short ID:** MC-01A (W3, W4)
**Subject:** incident `manual-incident-mxa2l3z0-1-3cux01`, task/session `1796452877387_95ljn`, epoch 2
**Observed incident source head:** `6cac6db7567994a63369004fbc9666b1009131a3`
**Session entry head:** `46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55`
**Terminal disposition:** `CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`

---

## W3 — the loss boundary and the bounded correction

### The boundary

The request, tool, edit and compaction payloads are empty because the
**export projection** discarded them, not because the producer, the
recorder, the payload sanitizer, the incident selection, the privacy module
or the ZIP writer failed.

| Stage | Verdict |
| --- | --- |
| Capture | POPULATED — the SDK producers build rich payloads |
| Normalization | PRESERVING — `sanitizePayload` keeps privacy-safe scalars |
| Retention | PRESERVING — the recorder ring holds the payload |
| Incident selection | PRESERVING — `matchesSubjectBySession` selected the records |
| **Privacy projection** | **LOSING — the boundary** |
| ZIP export | PRESERVING — the exporter serializes what it was given |

The boundary was `apps/vscode/src/sdk/incident-evidence-inventory.ts`, whose
collector mapped every record through

```ts
{ ...pick(r, MBT_KEYS), payload: numericFacts(r.payload, MBT_NUMERIC_FACT_KEYS) }
```

`MBT_KEYS` carried only `seq, timestamp, event, evidenceBoundary,
sessionId, taskId, runId` — so `iteration`, `modelRequestId`, `providerId`,
`modelId` and `traceId` were dropped — and `MBT_NUMERIC_FACT_KEYS` carried
only **seven** numeric keys, so every string fact and every other number
was dropped.

**Two loss mechanisms, not one.** The top-level allowlist dropped the
**invocation identity** (`modelRequestId`, `providerId`, `modelId`,
`iteration`, `traceId`), and the payload allowlist dropped the
**operational metadata**. The first is the one that mattered for
correlation: `modelRequestId` is the exact causal join key to the provider
usage observations, so without it the historical trajectory had to join by
ordinal and timestamp instead.

Measured at the exact head
(`evidence/w3-export-boundary-diagnostic.json`):

| | upstream retained trace | historical exported member |
| --- | --- | --- |
| records | 7 903 | 992 |
| records with an empty payload | — | 716 |
| distinct payload keys | **98** | **5** |
| payload keys present upstream, absent from the export | **93** | — |

### The correction

A new shared module, `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`,
owns the whole model-behavior-trace record projection. The collector now
calls `projectMbtRecord()`; the seven-key local allowlist, the `MBT_KEYS`
allowlist and the local `numericFacts` call site are gone.

The projection is a set of **carrier rules**, not a taste list:

1. **Numeric / boolean fact** — copied when the key is on an explicit
   allowlist. A number cannot carry text; the *key name* is the carrier
   risk, hence the allowlist.
2. **Closed-vocabulary fact** — a string value is copied only when it is a
   member of the closed set declared for that key, and those sets are the
   SDK's own unions (`ModelBehaviorTraceEditOperation`,
   `ModelBehaviorTraceEditApprovalOutcome`,
   `ModelBehaviorTraceEditFailureCategory`, `ModelBehaviorTraceBudgetSource`,
   `ModelBehaviorTraceEvidenceProvenance`, `AgentModelFinishReason`,
   `ReasoningLevel`, …). An out-of-set value is **dropped**, never
   redacted, never replaced.
3. **Opaque identity** — copied only when it matches the structural shape
   declared for that key (the tool-call id, the provider request id, the
   keyed file/argument fingerprints). These carry the correlation the
   convergence evidence needs.
4. **Free-form name** — a tool *name* is never copied: whoever registered
   the tool chose that text. The SDK's own name-only classifier
   (`categorizeTraceTool`) produces the closed category instead.
5. **Structure** — arrays and objects (tool-name lists, file mutations,
   checkpoint targets) are never copied.
6. **Missing stays missing** — an absent fact stays absent. Missing is
   never zero.
7. **Record-level identity (W1)** — the invocation identity is exported
   from the record's **own top-level properties**, the slots the recorder
   stamps from the producer's observation: `modelRequestId`
   (`PRODUCER_MINTED`), `providerId` and `modelId` (`CONFIGURED`),
   `iteration` (`PRODUCER_COUNTER`, a number) and `traceId`
   (`RECORDER_MINTED`). Each is matched against the **producer's own mint
   format** (`createUID("model_request", 21)`, `mintTraceId()`), and each
   identity is read as an **own, plain data property** — an inherited
   property is never read and an accessor is never invoked. A
   payload-borne value of the same name is **never** promoted to an
   identity, so a payload cannot forge an invocation identity.
8. **Configured and build identity (W2)** — the SDK's own four configured
   model identities (`selectedProviderId`, `selectedModelId`,
   `runtimeProviderId`, `runtimeModelId`, `providerConfirmedModelId`) are
   each preserved **under their own name**, so the selected / resolved /
   server-confirmed distinction is never flattened. The build identities
   (`sourceHead`, `extensionVersion`, `extensionBundleSha256`) bind an
   observation to the artifact that produced it.
9. **Preserved facts (W2)** — the provider-reported reasoning token count
   (`providerReportedReasoningTokens`), the compaction deltas and the
   wire-attempt counter survive; an absent fact stays absent.

### Proof

* **RED (payload boundary)** — `apps/vscode/src/sdk/__tests__/mc01a-w1-loss-boundary-probe.test.ts`
  drives the real producer API into the real canonical collector and shows
  a populated raw payload against an exported payload of `{}`.
* **RED (identity boundary)** — `apps/vscode/src/sdk/__tests__/mc01a-w1-invocation-identity.test.ts`
  drives the same real seams; **3/3 failed** with
  `expected undefined to be 'model_request_aaaaaaaaaaaaaaaaaaaaa'`, because
  `MBT_KEYS` dropped the top-level invocation identity.
* **GREEN** — the same identity witness now passes **3/3**, and
  `apps/vscode/src/sdk/__tests__/mc01a-w3-export-boundary-correction.test.ts`
  passes **12/12** covering request accounting, the tool/edit
  classification, the compaction boundary, adversarial secret-bearing
  conservation, free-form tool-name rejection, missing-value semantics,
  inherited-property rejection, accessor refusal, field-specific scalar
  types, the producer's configured/build vocabulary, the provider-reported
  reasoning count, and the compaction/retry facts.
* **Correlation** — two requests and their **interleaved** tool events
  correlate by `modelRequestId`, and the two request identities are
  distinct: the join is by identity, never by temporal adjacency.
* **Adversarial identity** — a payload forging `modelRequestId`,
  `providerId` and `iteration` cannot override the producer-stamped
  identity, and exports no payload identity at all.
* **Conservation** — an adversarial payload seeded with `apiKey`,
  `authorization`, `password`, `command`, `prompt`, `text`, `path`,
  `stdout`, an unlisted free-form key, an out-of-set value under a
  closed-vocabulary key, and structures loses **every** carrier, while the
  legitimate facts survive.
* **Regression** — 16/16 pass across the new witnesses and the W1 probe;
  29/29 pass across the W7 conservation witness and the TEL-04 identity
  and MBT selection witnesses.
* **Typecheck** — `tsc --noEmit -p apps/vscode/tsconfig.json` exits 0 with
  no diagnostics.

No new telemetry subsystem, no new persistence architecture, no reasoning
governor, TWL, provider-routing or compaction change, no default prompt
change, and no export of secrets, prompts, private reasoning or raw tool
payloads.

---

## W4 — qualification of the normalized trajectory

### The artifact

`evidence/normalized-trajectory.json` — 137 model requests, each
correlated with its provider usage observation and its tool executions,
emitting only counts, durations, token numbers, provider/model identity,
request identity and the **closed tool category**.

It was **rebuilt** under the W3 projection: the earlier revision emitted
raw tool names, and a tool name is free-form text, so the artifact now
emits the SDK's own closed category instead. The classifier is not
re-implemented — `scripts/mc01a/build-convergence-trajectory.py` asks the
built `@cline/shared` for the category, so the artifact and the production
export can never disagree.

Measured closed vocabulary: `command` 91, `other` 31, `read` 18,
`search` 1, `write` 1. No `toolNames` field remains on any row.

### The verification

`scripts/mc01a/qualify-normalized-trajectory.py` verifies against the
**retained evidence only** and writes `evidence/w4-qualification.json`:
**30 checks, 30 passed, 0 failed.**

| Property | What is verified |
| --- | --- |
| Identity conservation | The subject matches the retained manifest identity; every row carries its request identity; the request ids are one-to-one with the 137 usage observations; the provider/model pair is conserved; the iteration sequence is conserved. |
| Record cardinality | 137 model requests == 137 usage observations == 137 rows; the phase counts 31 / 36 / 70 partition the requests exactly; 142 tool start events == 142 transcript `tool_use` blocks; 4 edit failures ⊂ 15 edit attempts. |
| Missing-value semantics | No emitted fact contradicts its source; a fact the source does not carry is never zeroed and never invented; an absent field stays absent. |
| Timing boundaries | No request finishes before it starts; request starts are monotonic; every usage observation falls inside its own request window; the single two-wire-attempt request is identified (ordinal 31); the compaction boundary is located. |
| **Join classification** | The exported trace member carries **no** `modelRequestId`, so the historical join is **not** key-based — it is `INFERRED_HIGH_CONFIDENCE` (ordinal + timestamp adjacency). The usage-observation lag is reported as **measured** (median 4 ms, max 25 ms), not as an assumed bound. |
| **Reasoning total** | The reported total of **201 028** is reconciled against the retained usage receipts and classified as a **LOWER BOUND**, with the **29** unavailable observations counted and recorded as absent (never zero). |
| **Exhaustion separation** | The three output-exhaustion observations are exactly ordinals 11 / 25 / 28 and are recorded **separately from the original 2026-12-03 incident**; only ordinal 11 is followed by a context drop. |
| **Work attribution** | No row carries a necessity or avoidability judgement: the post-edit work is **not** classified as necessary without evidence. The material figures reconcile with the rows they summarize. |
| Archive integrity | Every member digest recorded in the retained manifest verifies; the retained bundle passes its own CRC; the bundle carries every manifest member. |
| Privacy | No free-form tool name is emitted; the emitted vocabulary is closed; no raw `toolNames` field remains. |

### Gates

* **Regression** — 16/16 tests pass across the new witnesses and the W1
  probe; 29/29 pass across the W7 conservation witness and the TEL-04
  identity and MBT selection witnesses. At the committed head the six
  files together are **45/45 pass**.
* **Typecheck** — `tsc --noEmit -p apps/vscode/tsconfig.json` exits 0 with
  no diagnostics.

---

## Delivery (W4)

### The committed subject

The bounded correction is committed. The qualification is bound to the
commit that carries the corrected export boundary, resolved from git
rather than restated by hand (`committedSubject` in
`evidence/w4-qualification.json`):

| | |
| --- | --- |
| Correction commit (`correctionCommit`, the binding of record) | `13c2e52318b507a287f222966d8dea3a22d55d59` |
| Corrected source | `apps/vscode/src/sdk/incident-evidence-inventory.ts`, `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` |
| Delivery head (observed at qualification time) | `60b57fa64` (`MC-01A: record the W4 delivery — committed subject, evidence audit and the packaging prohibition`) |
| Working tree at qualification | clean |

`correctionCommit` is the binding of record because it is the last commit
that modified the corrected source; it is stable across the delivery
commits that follow it. `head` and `workingTree` are the repository state
observed **at qualification time**, so the report is a truthful snapshot of
the moment it was made rather than a self-referential one.

### The exact-head dogfood artifact

**NOT PRODUCED — packaging was separately prohibited by the operator.** The
established packaging path is `python3 scripts/build-dogfood-vsix.py
--force`; it was **not** run to completion and **no** artifact was
produced for this head. The operator reserved the artifact build and will
perform it manually.

Consequently, this delivery makes **no** artifact-identity claim. What it
does bind is the **source** identity: the committed head, the correction
commit, the retained evidence digests, and the executed gates. The
interrupted build left no residue — the detached worktree it creates was
removed and pruned, and no VSIX for this head exists.

### Evidence audit (before commit)

The retained evidence was audited before it was committed:

| Check | Result |
| --- | --- |
| Secret scan (`sk-…`, `Bearer …`, `api_key` assignments) across the evidence and scripts | no matches |
| The provider-request capture (`mode: summary`) | digest-only — byte counts and SHA-256 digests, no prompt or response text |
| The trajectory artifact | 137 rows, **no** unexpected key and **no** value outside the closed tool-category vocabulary |
| Machine-local absolute paths in the committed scripts | **two found and removed** — the transcript and the incident ZIP are now resolved from the environment (`MC01A_TRANSCRIPT`, `MC01A_INCIDENT_ZIP`) with a portable default |
| Python bytecode residue (`__pycache__`) | found by the staging audit and removed; it is **not** committed |
| Staged file set | exactly the MC-01A subject: the correction, its three witnesses, the ACT documents, the retained evidence and the three `scripts/mc01a` builders — no unrelated change |

---

## Terminal disposition

**`CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`**

The evidence **source** is qualified: the retained receipts are sufficient
to recover and correlate the whole 137-request trajectory, and the
export-boundary defect that emptied the request, tool, edit and compaction
payloads **and** the top-level invocation identity is corrected and proven
through the real production seam.

The historical trajectory's own join is **`INFERRED_HIGH_CONFIDENCE`**, not
an exact causal identity: the incident's archive was exported before the
correction, so its 992 model-behavior-trace records carry no invocation
identity, and the join rests on ordinal and timestamp adjacency. The
correction changes that for every **future** export — the invocation
identity is now exported, so the join becomes key-based.

The correction has **not yet been observed on a live session**: the
incident's own archive was exported before the correction, so its 992
model-behavior-trace records remain payload-empty, and the upstream recorder
trace for that session is no longer present on disk — so that content
stays **unavailable**, never zero. The first export taken after the
correction will carry the operational metadata and the invocation identity.

### What remains unavailable

| Fact | Disposition |
| --- | --- |
| Reasoning effort | `PROVIDER_UNAVAILABLE` — the provider warns "unsupported reasoning metadata" (minimax / MiniMax-M3.1-Flash); 0 of 137 `effective_model_config` records carry it |
| The incident's own pre-export payload content | `LIVE_UNOBSERVABLE` — the upstream trace for that session is gone and is not reconstructed |
| Raw prompt / model response | `REDACTED_BY_POLICY` — never staged |
| Per-request usage inside the exported trace | `AVAILABLE_NOT_EXPORTED` — the source is absent from the canonical catalogue; the retained usage receipts supply the per-request usage for the trajectory |
| Per-request reasoning token count on 29 of 137 records | unavailable (null), never zero — the reported total of 201 028 is therefore a **lower bound** |
| The invocation identity inside the incident's own exported archive | `AVAILABLE_NOT_EXPORTED` — it was dropped at the export boundary before the correction; the historical join is consequently `INFERRED_HIGH_CONFIDENCE` |

### Scope honoured

No reasoning governor, TWL allocation or scheduling policy, provider
routing or compaction policy was changed. No new persistence architecture
was introduced. No default production prompt was changed. No secret,
prompt, private reasoning or raw tool payload was exported.

Work stopped at the evidence contract: **no behavioural optimization was
started**, because the cross-model differential has not been measured. The
first ordinary paired-model experiment is where the live qualification of
the corrected export occurs.
