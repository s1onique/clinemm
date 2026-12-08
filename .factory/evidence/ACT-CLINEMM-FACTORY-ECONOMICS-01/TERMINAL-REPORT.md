# ACT-CLINEMM-FACTORY-ECONOMICS-01 — Terminal Report

**Disposition: `ECONOMICS_BASELINE_ESTABLISHED`**

All numbers below are produced by executable artifact
`factory/scripts/economics/factory-economics.ts` over already-persisted telemetry.
Machine data: `historical-baseline.json` (real, 12 executions) and
`synthetic-witness.json` (synthetic accounting witness). Human tables:
`w1-baseline-table.md`. Test output: `synthetic-test-output.txt`.
**Cost is ESTIMATED** (catalog-priced `clineUsage.totalCost`). No invoiced/actual
cost exists in any captured surface, and none is claimed.

## Baseline context

| quantity | value |
|---|---|
| corpus (all captured attempts) | 8561 usage records, estimated total **$108.1341** |
| selected real executions | 12 (cost-ranked, not success-filtered; includes 1 `failed`) |
| selected spend | **$81.254019** (75.1% of corpus), 4532 physical attempts, 36 charged TWL rounds |
| attribution partition | exclusive & exhaustive; `sessionSum == activitySum` → **conserved = true** |
| tokens | input 1,281,011,246 of which **cacheRead 1,273,049,821 (99.4%)**; output 1,796,006 |
| attempts per logical request | 4532 / 4532 = 1.0 (see limitation) |
| retries observed | 0 in the analysed window; 1 of 8574 captured logical requests had >1 attempt |

Activity partition of the selected spend:

| activity | attempts | cost (est.) | share |
|---|---|---|---|
| verification (`run_commands`-class) | 2393 | $46.395358 | **57.1%** |
| governance (`task_work_ledger`-class) | 671 | $11.532349 | 14.2% |
| implementation (`editor`-class) | 586 | $8.741462 | 10.8% |
| unknown (no payload-identical message) | 405 | $7.211594 | 8.9% |
| mixed (tie between classes) | 211 | $2.853862 | 3.5% |
| delivery | 117 | $2.528671 | 3.1% |
| discovery | 149 | $1.990723 | 2.4% |
| recovery | 0 | $0.000000 | 0.0% |

## 1. The three largest evidenced sources of avoidable expenditure

**(a) Verification-class rounds dominate spend: 57.1% / $46.40 of $81.25.**
2393 of 4532 attempts are command-execution turns. Each costs **$0.0194 on average**
and re-transmits a **~282,000-token context** (1,281,011,246 / 4532) to produce
**~396 output tokens** (1,796,006 / 4532) — a 712:1 input:output ratio. The evidence
establishes the class and its cost; it does not claim every command round is
avoidable (some are genuine engineering verification), but the per-attempt price of a
repeated, near-identical command round is the single largest addressable block.

**(b) Two long, operator-rescued executions are 45.8% of the spend while their
wall-clock is dominated by non-inference time.**
- `1796565898843_8rc28`: 1418 attempts, $32.893423 (40.5% of the 12-session spend),
  408.0 min span, **12,209,185 ms non-inference gaps (~49.9% of the span)**,
  69 operator + 16 system + 1 resume interventions.
- `1796495264234_zu6tv` (**failed**): 251 attempts, $4.325163, 199.4 min span,
  **8,930,313 ms non-inference (~74.6%)**, 32 operator + 6 system + 1 resume
  interventions.
Both continue producing charged attempts far beyond the point where the work
converges; the `failed` one pays a long tail and terminates without an engineering
outcome.

**(c) 12.4% of spend is unattributable because the capture cannot be joined.**
$7.211594 (`unknown`, 405 attempts) + $2.853862 (`mixed`, 211 attempts) = **$10.07,
12.4%** of the selected spend. This is not a modelling artefact: those attempts have no
payload-identical assistant message (or a tie), so no activity can be assigned. A
measurement gap of that size is itself an economic cost — it is spend whose value
cannot be argued from evidence.

Supporting note: cache reads are **99.4%** of input tokens. Cache-read pricing makes
re-transmission cheap per token but the volume (1.27B tokens) is what the estimate is
made of, so attempt *count*, not token *category*, is the dominant lever.

## 2. Metrics already observable (no new instrumentation)

From `usage-observability` alone: physical attempts, per-attempt input/output/cacheRead/
cacheWrite/reasoning tokens, estimated cost, provider/model identity, `observedAt`
(attempt timestamps), `modelRequestId`, `iteration`, scope markers
(`usageScope=physical-attempt`, `rawUsageScope=served-attempt`).

From `provider-request-captures`: physical attempt ordinal per prompt
(`.ai_sdk_prompt.<n>.`), prompt byte/token estimates, message-count/role composition,
prompt payload sha256, run/conversation/agent identity.

From session files: session status/exit_code, wall-clock start, per-session aggregate
cost/token metadata, per-message `ts` and `metrics`, and the recorded tool names.

From `work-ledger.json`: charged rounds used, round limit, item count, allocation
tracking completeness, terminal reason, completion policy.

From the analyzer: operator / system / resume intervention counts.

## 3. Metrics derivable from existing data (implemented here or trivially derivable)

Implemented and executed: cost per charged round; cost per attempt; cache-read share of
input; exclusive activity partition with conservation; retry rate and retry cost
(subset overlay); non-inference gap time and its share of the span; per-session
per-activity ranking.

Derivable without new writers, deliberately not implemented in the smallest analyzer:
cost per logical request when attempt ordinals > 1; spend after last file mutation using
`editor`-class attempt timestamps; attempt latency from consecutive `observedAt` deltas
within one `modelRequestId`; prompt growth per attempt from `summary.estimatedTokens`;
discovery-to-implementation ratio per session.

## 4. Metrics that REQUIRE new instrumentation

- **Actual (invoiced) cost** — no provider billing record is captured.
- **Time to first decisive evidence** — no marker for "evidence became decisive"; only
  message order exists, and inventing it from chronology is forbidden by this ACT.
- **Time to last accepted verification** — verification acceptance is work-ledger item
  state, not a timestamped per-session stream.
- **Post-verification execution tail** — depends on the previous item.
- **TWL renewal events** — the snapshot keeps only a cumulative `roundsUsed` counter.
- **Waiting vs tool execution split** of gap time — gaps are unattributed.
- **Verification outcome per round** (pass/fail) — `run_commands` results are persisted as
  tool results, but no pass/fail classification accompanies usage.
- **A first-class per-attempt correlation key in messages** — usage records carry
  `modelRequestId` but assistant messages do not, so the join must be reconstructed from
  the (inputTokens, outputTokens, cost) triple: exact when present, impossible when the
  metrics are absent.

## 5. The smallest proposed intervention

**Add three fields to the already-existing usage-observability record writer:
`attemptOrdinal`, `toolNames` (tool_use names of the response it accounts for), and
`assistantMessageId`.**

- One record extension inside an existing persistence path — no new subsystem, no new
  policy engine, no runtime decision change.
- It removes the join entirely, collapsing the measured 12.4% `unknown`+`mixed` block and
  making per-activity economics exact instead of correlated.
- It makes `attemptOrdinal` first class, so retry/recovery cost is observed rather than
  inferred from prompt-capture filenames.
- Cost per request: metadata only. The analyzer already falls back to the triple-based
  identity when the field is absent, so old records stay readable.

Nothing larger is justified by this evidence: the dominant cost driver (attempt count
times re-transmitted context) follows from how work is decomposed, not from a missing
dashboard, and a dashboard would not change it.

## 6. Bounded comparative qualification design

**Question:** does the intervention change *attributability* enough to justify keeping it,
without changing runtime economics?

- **Design:** one bounded A/B using the same frozen analyzer over the same telemetry
  directory. Arm A = current writer; Arm B = writer with the three fields. 12 real
  executions per arm, selected by the same cost-ranked rule; no synthetic substitution,
  no additional paid model usage beyond ordinary work.
- **Primary endpoint (falsifiable):** `unknown + mixed` share of estimated spend.
  Measured baseline = **12.4%**. Accept only if Arm B is **< 5%**; reject at ≥ 5%.
- **Secondary endpoints:** retry attempts observed vs inferred; `conserved` must remain
  true in both arms (a regression rejects the intervention regardless of the primary
  endpoint); estimated cost per attempt must not rise more than 2% (guards against
  context inflation from added metadata).
- **Blinding:** the analyzer is deterministic and frozen, so both arms are scored by the
  identical code path; no LLM is in the measurement loop.
- **Stop rule:** ends after 12 executions per arm. No recursive correction cycle; a failed
  endpoint closes the intervention instead of triggering a redesign.

## Attribution uncertainty preserved

- 12.4% of the selected spend is `unknown`/`mixed` and is reported as such, never
  redistributed across the other classes.
- The activity map is a declared heuristic over recorded tool names (reproduced verbatim
  in `methodology.toolActivityMap` in the JSON); `run_commands` counts as verification even
  when a command mutates files.
- Physical-vs-logical multiplication is 1:1 across the analysed window: 0 retries is an
  observed property of this corpus, not evidence that retries never occur. The accounting
  is proven on synthetic fixtures where a retry is present.
- Waiting is not an attempt class: gap time carries no provider cost and is reported
  separately, with the split from tool execution declared unavailable.
- Non-inference gaps include tool execution and operator latency; no attempt is made to
  divide them.
- Estimated cost is a catalog-priced figure; no invoiced amount is claimed anywhere.

## Reproduction

```bash
bun factory/scripts/economics/factory-economics.ts --sessions 12 --out <report.json>
bun test factory/scripts/economics/
```

Read-only: the analyzer imports no production module and writes only its `--out` report.


