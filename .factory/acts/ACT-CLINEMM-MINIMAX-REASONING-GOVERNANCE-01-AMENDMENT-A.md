# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A

> **Short ID:** `MM-RG-01A`
> **Epic:** ClineMM Reasoning Governance
> **Predecessor ACT:** `ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01` (`MM-RG-01`)
> **Authorization:** `C1: GO.`
> **Production mutation:** FORBIDDEN — the production source delta is **NONE**.
> **Additional live provider requests:** **ZERO**.
> **Terminal disposition:** `NATIVE_EFFORT_QUALIFIED_ORIGINAL_INCIDENT_UNRESOLVED`

## 1. Purpose

Correct the demonstrated **evidence-computation** and **claim-scope** defects
of the predecessor ACT without repeating the experiment. The predecessor's raw
receipts are conserved byte-for-byte and are used as deterministic regression
fixtures.

- ENTRY_HEAD: `d69a756347f2589cbb4fc10fbd614c5c68fc1139`
- Predecessor ENTRY_HEAD: `31c1b59a614464e8951fe3f48c8f05a29cb791a1`
- Predecessor SUBJECT_HEAD: `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10`

## 2. W0 — Conservation

ENTRY_HEAD discovered and repository authority verified (`LEDGER_AUTHORITATIVE`,
`.leamas/ledger`, `leamas ledger validate` PASSED). All **13** predecessor
evidence artifacts are **PRESERVED byte-for-byte**; the predecessor's own
`SHA256SUMS` manifest still verifies **12/12 `OK`**. The MiniMax adapter, the
Qwen PCK, TWL and the provider capability architecture are **not reopened**.

## 3. W1 — The corrected aggregation

Five demonstrated defects, reproduced deterministically and corrected:

| ID | Defect | Predecessor | Corrected |
|---|---|---|---|
| D1 | Reasoning-token observation loss | first non-zero value only | **SUM** across the run's invocations |
| D2 | Missing usage collapsed to zero | `0` | **preserved as null**; COMPLETE vs PARTIAL distinguished |
| D3 | Primary metric divided a MEDIAN by a COUNT | `median(durationMs)/accepted` | `SUM(elapsed over ALL runs)/accepted`, failed-run time retained |
| D4 | F2-only arm summaries POOLED | identical for every arm | **per arm** |
| D5 | Context-scale per-arm summaries POOLED | identical for A and E | **per arm** |

Corrected primary matrix (`total elapsed ms / accepted / ms per accepted`):
A 28126/6/**4687.67**, B 21290/5/**4258.00**, C 6658/2/**3329.00**,
D 19229/6/**3204.83**, E 28717/6/**4786.17**; A/C pooled (documented wire
equivalence only) 34784/8 = **4348**.

Arms may be pooled ONLY under a documented wire equivalence; pooling any other
pair throws.

## 4. W2 — The corrected measurement authority

- The predecessor `captureFetch` consumed `clone.text()` **before** returning
  the original response, so the first-reasoning-event and first-valid-tool-call
  offsets were **BUFFERED_STREAM_OBSERVATION**, not incremental stream latency.
  The independently valid aggregate observations are **retained**.
- The F2 acceptance verdict is **STRUCTURAL_FIXTURE_ACCEPTANCE**: its regex
  conservation checker never compiles or executes the written source. F1 is
  `EXECUTABLE_FIXTURE_ACCEPTANCE`.
- The live-harness reuse limitations (blocking observer, missing per-request
  timeout, missing enforced request ceiling, incomplete token accounting,
  limited tool-call validation) are **corrected** and **qualified by 16
  deterministic offline tests**. No production instrumentation was introduced.

## 5. W3 — The corrected causal scope

**H5 becomes `UNRESOLVED_FOR_ORIGINAL_INCIDENT`** (was `REFUTED`): synthetic
context length is not transcript equivalence. The four scope limitations are
recorded — the common 32768 output ceiling rather than the incumbent LOW
default of 8192; the installed dogfood extension was not the exact
source-level qualification subject; post-compaction production-path propagation
was not directly exercised; and the absence of a serialized numeric budget is
not proof of provider non-support.

Nine predecessor claims are **RETRACTED** as over-scoped (R1–R9), enumerated
in the evidence. The **native-effort qualification remains ACCEPTED**,
**MM-RG-02 remains NOT_AUTHORIZED**, and the original performance symptom
remains **NOT_REPRODUCED**.

## 6. W4 — Evidence reconciliation

**20 (pilot) + 52 (primary) + 12 (context-scale) + 4 (exact-head) = 88**
observed provider requests, counted from the frozen receipts. The **68**
qualified-request subtotal is preserved separately. The corrected summaries are
published **additively**; the superseded quantitative evidence is marked through
the canonical ledger mechanism and the frozen raw observations are not
rewritten.

## 7. Terminal properties

| Property | Value |
|---|---|
| Production source delta | **NONE** |
| Additional provider requests | **ZERO** |
| Original raw receipts | **PRESERVED** |
| Corrected aggregates | **VERIFIED** |
| Unsupported causal claims | **RETRACTED** |
| MM-RG-02 | **NOT_AUTHORIZED** |
| Original-incident evidence continuation | **GO** |

## 8. Evidence index

| File | Content |
|---|---|
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/conservation.md` | W0: ENTRY_HEAD, authority, byte-for-byte preservation |
| `.../w1-aggregation-correction.md` | W1: the corrected rules and the RED/GREEN witnesses |
| `.../w1-red-green-transcript.txt` | W1: the verbatim deterministic test transcript |
| `.../corrected-comparison.json` | the corrected, published comparison |
| `.../measurement-authority.md` | W2: the reclassification and the harness reuse limits |
| `.../causal-scope-correction.md` | W3: the corrected dispositions and the retraction list |
| `.../request-accounting.md` | W4: the 88/68 accounting and the additive publication |
| `.../SHA256SUMS` | the manifest of this amendment's own artifacts |

Qualification artifacts (TEST/qualification only, no production source):
`sdk/packages/llms/src/tests/minimax-reasoning-arms-aggregation.ts`,
`.../minimax-reasoning-arms-aggregation.test.ts`,
`.../minimax-live-harness-boundaries.ts`,
`.../minimax-live-harness-boundaries.test.ts`, and the corrected
`.../provider-live-minimax-reasoning-arms.test.ts`.
