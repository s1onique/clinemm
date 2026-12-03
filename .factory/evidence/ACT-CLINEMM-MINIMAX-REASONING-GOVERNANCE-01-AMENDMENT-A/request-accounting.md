# W4 — Evidence reconciliation and request accounting

**Work item:** `W4-EVIDENCE-RECONCILIATION`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**

## 1. The request accounting (corrected)

Every provider request of the experiment is counted from the FROZEN receipts,
by counting the `kind:"wire"` records (one wire receipt per outbound provider
request) and cross-checking against the `kind:"invocation"` records.

| Experiment | Receipt file | Wire receipts | Provider requests | Status |
|---|---|---:|---:|---|
| Pilot (harness qualification) | `pilot-live-results.jsonl` | 20 | **20** | **RETAINED** (transparent, superseded by the primary matrix) |
| Primary matrix | `live-results.jsonl` | 52 | **52** | qualified |
| Context-scale probe | `context-scale-live-results.jsonl` | 12 | **12** | qualified |
| Exact-head confirmation | `exact-head-live-results.jsonl` | 4 | **4** | qualified |
| **TOTAL OBSERVED** | all four files | **88** | **88** | |

The **68 qualified-request subtotal** (52 primary + 12 context-scale + 4
exact-head) is **PRESERVED SEPARATELY** and is not restated as the total.
The 20 retained pilot requests are disclosed in addition to it.

```text
20 (pilot) + 52 (primary matrix) + 12 (context-scale) + 4 (exact-head) = 88 observed
68 = 52 (primary matrix) + 12 (context-scale) + 4 (exact-head)  -> the QUALIFIED subtotal
88 = 68 (qualified subtotal) + 20 (retained pilot)
```

### Why the predecessor's figure was wrong

The predecessor published **"68 live provider requests"** and, in the
terminal table, `"Actual provider requests: 68 of the 96 cap"`. That figure
silently EXCLUDED the 20 retained pilot requests while the pilot receipts
were retained in the evidence set. The correct total observed account is
**88**; the **68** is the qualified subtotal.

The request-budget arithmetic is unchanged in substance: the qualified
subtotal of 68 remained within the 96-request cap, and the corrected total
of 88 also remains within it. The defect is one of **disclosure**, not of
budget overrun.

## 2. The additive publication

The corrected results are published **ADDITIVELY**. No frozen artifact was
rewritten.

| Artifact | Status |
|---|---|
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/*` (13 artifacts incl. the 4 raw JSONL receipt files) | **PRESERVED byte-for-byte**; the predecessor's own `SHA256SUMS` still verifies 12/12 `OK` |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/corrected-comparison.json` | **NEW** — the corrected comparison (corrected primary matrix, per-arm F2-only, per-arm context-scale, exact-head, pilot, pooled A/C) |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/conservation.md` | **NEW** — ENTRY_HEAD and the byte-for-byte preservation record |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/w1-aggregation-correction.md` | **NEW** — the aggregation correction and its RED/GREEN witnesses |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/w1-red-green-transcript.txt` | **NEW** — the verbatim deterministic test transcript |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/measurement-authority.md` | **NEW** — the measurement-authority correction and the harness reuse limits |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/causal-scope-correction.md` | **NEW** — the corrected causal scope and the retraction list |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/request-accounting.md` | **NEW** — this record |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/SHA256SUMS` | **NEW** — the manifest of the amendment's own artifacts |

## 3. The supersession of the quantitative evidence

The superseded quantitative claims are marked **through the canonical ledger
mechanism**, not by rewriting the frozen artifacts:

- The predecessor's defective **association** of the terminal report with the
  live-comparison criterion is **withdrawn** (`leamas ledger evidence
  withdraw`), with the reason recorded. The artifact's identity, bytes and
  digest are conserved; only the incorrect criterion binding is withdrawn.
- The **corrected** comparison is registered as **new evidence** bound to
  that criterion.
- A **decision** records the supersession, the corrected hypothesis
  dispositions (H5 → `UNRESOLVED_FOR_ORIGINAL_INCIDENT`), the retraction
  list, the request accounting and the `MM-RG-02: NOT_AUTHORIZED`
  disposition.
- A **knowledge** reference points at the corrected aggregation artifact and
  its semantics.

The frozen raw observations were NOT silently rewritten: the receipt files,
the summaries and the terminal report remain byte-for-byte identical, and the
correction is published alongside them.

## 4. The corrected aggregates (summary)

| Arm | Total elapsed ms | Accepted | Rejected | ms/accepted | Usage coverage (invocations) |
|---|---:|---:|---:|---:|---|
| A | 28126 | 6 | 0 | **4687.67** | 3/12 (0.25) |
| B | 21290 | 5 | 1 | **4258.00** | 1/12 (0.08) |
| C | 6658 | 2 | 0 | **3329.00** | 1/4 (0.25) |
| D | 19229 | 6 | 0 | **3204.83** | 3/12 (0.25) |
| E | 28717 | 6 | 0 | **4786.17** | 4/12 (0.33) |
| **A/C pooled** | **34784** | **8** | 0 | **4348.00** | — |

The reasoning-token coverage is low on every arm: the provider reported usage
on only a minority of the invocations. The corrected aggregation preserves
that fact instead of collapsing it, and distinguishes a COMPLETE reported
total from a PARTIAL reported sum.

## 5. Gates

| Gate | Result |
|---|---|
| `bun x vitest run` — the two new deterministic suites | **33 passed / 33** |
| `bun x tsc -p tsconfig.dev.json --noEmit` (sdk/packages/llms) | **exit 0, clean** |
| `leamas ledger validate` | **PASSED** |
| Predecessor evidence checksum verification (`shasum -a 256 -c SHA256SUMS`) | **12/12 OK** |
| Amendment artifact checksum verification | recorded in the amendment `SHA256SUMS` |
| Additional provider requests | **0** |
| Production source delta | **NONE** |
