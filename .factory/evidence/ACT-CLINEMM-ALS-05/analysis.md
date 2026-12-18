# W4 — Paired-economics analysis (NOT_EXECUTED)

## Executed results

Executed pairs: **0**. Comparable pairs: **0**. Correctness_A: **NOT_EVALUATED**.
Correctness_B: **NOT_EVALUATED**. `pair-rows.tsv` carries the frozen header and
**zero data rows** — no fabricated receipts, no estimated metrics. `S08 =
NOT_EXECUTED`; per the ACT, live economics must not start or be interpreted
while S08 is unestablished.

## Required metric availability (all rows unavailable by non-execution)

| Metric | Status |
| --- | --- |
| Provider requests (actual model/provider requests incl. retries) | NOT_EXECUTED (UNAVAILABLE) |
| Input/output/cache tokens | NOT_EXECUTED (UNAVAILABLE) |
| Tool calls by kind; `code_intelligence` calls + status | NOT_EXECUTED (UNAVAILABLE) |
| Elapsed_ms | NOT_EXECUTED (UNAVAILABLE) |
| Monetary cost | UNKNOWN (flat subscription marginal cost UNKNOWN; no nominal estimate without receipts) |

`ECONOMIC_SIGNAL = NOT_EXECUTED` (equivalently `ECONOMICS_UNOBSERVABLE`: no live
receipts and no actual B adoption observed). No claim of savings or throughput
improvement is made from registering the tool.

## Decision-rule application

The predeclared rule requires adequate comparable receipts for all four pairs
and actual semantic use for `POSITIVE_SIGNAL`, or comparable data for
`NEGATIVE_SIGNAL`. Neither is satisfiable with zero executed sessions, so the
result is **NOT_EXECUTED** — never promoted to a hypothetical saving.

## What ordinary read/search already accomplishes

The incumbent read/search toolset (text search, file read) already answers
many definition/reference questions. The frozen workload was chosen so that
textual grep has ambiguity (multi-file reference sets, re-export indirection,
declaration-vs-import-vs-comment distinction). Whether semantic navigation
materially reduces requests/tokens on these cases — and whether residual
failures motivate ALS-12 semantic retrieval — remains unmeasured until the
operator runs the frozen campaign. `ALS12_DECISION = DEFERRED` (no evidence
warrants a separate operator decision now).

## Confounders to report when W3 executes

Provider/model backend variation, cache cold/warm state, shared production
caches (not cleared), ordering carryover, task difficulty, and missing provider
receipts. Denominator and missingness must be explicit; report all attempts
before any success-only summary.
