# W1 — Evidence-aggregation correction (deterministic, offline)

**Work item:** `W1-AGGREGATION`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**
**Frozen receipts:** read-only, byte-for-byte preserved.

## 1. What was wrong

The predecessor ACT (MM-RG-01) aggregated the raw JSONL receipts inside the
live harness (`sdk/packages/llms/src/tests/provider-live-minimax-reasoning-arms.test.ts`,
the `runs`/`summary` construction) and published the result through
`comparison.json`. That aggregation is defective in five demonstrated ways.

| ID | Defect | Predecessor behaviour | Corrected behaviour |
|---|---|---|---|
| D1 | Reasoning-token observation loss | reported the FIRST non-zero provider-reported value of a run and discarded the rest | SUM the reported observations across the invocations of the run |
| D2 | Missing usage collapsed to zero | a run with no reported usage was indistinguishable from a run reporting zero tokens | missing usage is PRESERVED (`null`), and a COMPLETE total is distinguished from a PARTIAL reported sum |
| D3 | Primary metric divided a MEDIAN by a COUNT | `median(durationMs) / accepted` | `SUM(elapsed across ALL runs, INCLUDING failed runs) / accepted runs` |
| D4 | F2-only arm summaries were POOLED | every arm carried the same pooled numbers | per-arm F2-only aggregates |
| D5 | Context-scale per-arm summaries were POOLED | arm A and arm E carried the same pooled numbers | per-arm context-scale aggregates |

## 2. The counterexamples (RED), reproduced deterministically

All five counterexamples are reproduced by
`sdk/packages/llms/src/tests/minimax-reasoning-arms-aggregation.test.ts`
against the FROZEN receipts — no provider request, no credential, no network.

| # | Counterexample | Legacy | Corrected |
|---|---|---:|---:|
| 1 | Arm A / F2 / repetition 2 — reported values 74 **and** 30 | **74** | **104** |
| 2 | Arm E / F2 / repetition 2 — reported values 118 **and** 124 | **118** | **242** |
| 3 | Arm D primary metric | **512.67 ms** | **3204.83 ms** |
| 4 | F2-only arm summaries | pooled (one identical signature for every arm) | per-arm |
| 5 | Context-scale per-arm summaries | pooled (one identical signature for A and E) | per-arm |

## 3. The corrected rules

- **Grouping.** Observations are grouped by (experiment, arm, fixture,
  repetition). A run is one group of invocations.
- **Reasoning tokens.** The reported value of a run is the SUM of the
  provider-reported observations across the run's invocations. A run whose
  invocations did not all report usage is a **PARTIAL** reported sum; a run
  with no reported usage has **NO** reported total (the missing information is
  preserved, never collapsed into `0`).
- **Primary metric.** `total elapsed ms / accepted runs`, where the total
  elapsed ms is the sum over ALL runs of the arm, INCLUDING the elapsed time
  of the failed runs (a failed run still consumed time).
- **Coverage.** Every aggregate reports its observation coverage
  (`invocations`, `invocationsWithReportedUsage`, `ratio`) and the per-arm
  counts of complete / partial / missing runs.
- **Pooling.** Arms are pooled ONLY under a documented wire equivalence. The
  only such equivalence is A/C (identical serialized body
  `{wireThinkingMode:adaptive, wireOutputConfigEffort:low,
  wireOutputTokenLimit:32768}`). Pooling any other pair THROWS.

## 4. The required primary-matrix reference values (GREEN)

| Arm | Label | Total elapsed ms | Accepted | Rejected | ms/accepted |
|---|---|---:|---:|---:|---:|
| A | incumbent | 28126 | 6 | 0 | **4687.67** |
| B | omitted | 21290 | 5 | 1 | **4258.00** |
| C | explicit low | 6658 | 2 | 0 | **3329.00** |
| D | explicit medium | 19229 | 6 | 0 | **3204.83** |
| E | explicit max | 28717 | 6 | 0 | **4786.17** |

**A/C pooled** (documented wire equivalence): 34784 ms / 8 accepted = **4348 ms**.

The failed arm-B run (B / F2 / repetition 3) is retained and REPORTED, not
excluded: its 3736 ms of elapsed time is preserved in arm B's numerator.
Dropping it would yield 17554/5 = 3510.8 ms, which the GREEN witness
explicitly refutes.

## 5. Executable witnesses

| Artifact | Role |
|---|---|
| `sdk/packages/llms/src/tests/minimax-reasoning-arms-aggregation.ts` | the CORRECTED aggregation (pure, deterministic, offline) + the verbatim-shape legacy aggregation retained ONLY as the RED witness |
| `sdk/packages/llms/src/tests/minimax-reasoning-arms-aggregation.test.ts` | 17 deterministic tests: 5 RED defect reproductions + 12 GREEN assertions |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/corrected-comparison.json` | the corrected, published comparison (additive) |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/w1-red-green-transcript.txt` | the verbatim test transcript |

Both new source files are TEST/QUALIFICATION artifacts. They contain no
production instrumentation and change no production source.

## 6. Gates

| Gate | Result |
|---|---|
| `bun x vitest run src/tests/minimax-reasoning-arms-aggregation.test.ts` | **17 passed / 17** |
| `bun x tsc -p tsconfig.dev.json --noEmit` (sdk/packages/llms) | **exit 0, clean** |
| Frozen receipts re-verified after the amendment | **byte-for-byte identical** (see `conservation.md`) |
| Additional provider requests | **0** |
