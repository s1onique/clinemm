# FEM-03 / DeepSeek Flash — execution amendment result

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Amendment: FEM-03 DeepSeek execution amendment (operator-authorized, exactly one pair)
Executed: 2026-12-08T04:44:18Z — 04:44:35Z
Baseline resumed from: `4737555c4` (unchanged frozen spec, scenario, oracle, analyzer)
Source identity at execution: `7cf949a1c` (no tracked production file modified)

Reused, not rebuilt: incumbent CLI path, frozen `capitalize` scenario, incumbent and
Lean instruction surfaces, independent acceptance oracle, FEM economics analyzer,
resource envelope (`timeout 420` outer / `-t 180` scenario), protected runtime.

---

## 1. Configured identity (discovered, not assumed)

| Fact | Value | Source |
|---|---|---|
| Provider entry | `providerId: "deepseek"` | incumbent `settings/providers.json` |
| Model | `deepseek-flash` ("DeepSeek V4.1 Flash 1017") | same entry; `sdk/packages/llms/src/providers/providers.generated.ts:707-718`; per-run `run_result.model` |
| Credential | `secrets.json` key `deepSeekApiKey` (`DEEPSEEK_API_KEY` env name) | incumbent `secrets.json` key set |
| Incumbent reasoning default | `{enabled: true, effort: "low"}` | incumbent `providers.json` |
| Pinned reasoning for BOTH arms | `{enabled: false, effort: "none"}` + `--thinking none` | per-arm `providers.json`; launch flags |

Effective reasoning is None/non-thinking in both arms, applied identically.

## 2. Execution (one pair, sequential, no retries)

```bash
bun --conditions=development apps/cli/src/index.ts \
    -c /tmp/fem03-deepseek/<arm>/workspace --config /tmp/fem03-deepseek/<arm>/cline-home \
    -P deepseek -m deepseek-flash -y -t 180 --thinking none --json \
    "Create a file called utils.ts that exports a function called 'capitalize' \
     that takes a string and returns it with the first letter capitalized"
```

`CLINE_CAPTURE_PROVIDER_REQUEST=full` with per-arm `CLINE_CAPTURE_DIR`; outer ceiling
`timeout 420`. Fresh isolated arm directories (`/tmp/fem03-deepseek/{arm-a,arm-b}`).

Credential isolation confirmed **before** any generated code existed: each arm's
`providers.json` contains exactly one provider (`deepseek`) and each arm's
`secrets.json` contains exactly one key (`deepSeekApiKey`, mode `0600`). No MiniMax
credential or provider entry is present in either arm.
Oracle containment confirmed: the oracle is `/tmp/fem03-deepseek/accept.ts`, outside
both arm workspaces; both workspaces held only `.gitkeep` plus the intended
instruction surface at start (no `utils.ts`, no generated code).

Resolved instruction surface (incumbent resolver, exit 0 both arms):
Arm A 10 rules / 82,472 B · Arm B 1 rule / 2,493 B.

## 3. Comparative result

| Endpoint | Arm A (incumbent) | Arm B (Lean) |
|---|---|---|
| Acceptance verdict (independent oracle) | `ACCEPTED` (C1–C5) | `ACCEPTED` (C1–C5) |
| Physical model attempts | 6 | 5 |
| Retries / secondary attempts | 0 | 0 |
| Input tokens | 144,110 | 19,448 |
| Output tokens | 724 | 520 |
| Cache-read tokens | 119,424 | 15,488 |
| Cache-write tokens | 0 | 0 |
| Reasoning tokens | unavailable (not reported; not zero) | unavailable (not reported; not zero) |
| Estimated expenditure (catalog-priced) | $0.004495572 | $0.000952464 |
| Estimated expenditure per verified outcome | $0.004495572 | $0.000952464 |
| Elapsed time (`durationMs`) | 9,624 ms (04:44:18Z→04:44:28Z) | 6,109 ms (04:44:28Z→04:44:35Z) |
| Operator interventions | 0 | 0 |
| Actual treatment delivery | delivered: `Debug Harness` ×2, zero Lean markers, 69,146 B capture | delivered: `FACTORY LEAN` ×2 + `smallest safe, executable path`, zero incumbent markers, 18,389 B capture |
| Session / exit / finishReason | `1796705059156_dg8nu` / 0 / `completed` | `1796705069528_2dozs` / 0 / `completed` |

## 4. Catalog-priced expenditure vs subscription quota consumption

- **Catalog-priced expenditure** (above) is `clineUsage.totalCost` from each arm's own
  `run_result`: the model is priced in the catalog (input $0.15 / output $0.60 /
  cache-read $0.003 per 1M) and the runtime computed the estimate from measured tokens.
- **Subscription quota consumption is `unavailable`, not zero.** No provider bill,
  rate-limit counter or quota-delta surface was captured for either arm. Nothing here
  states how much of any plan allowance the pair consumed.
- **Reasoning-token volume is `unavailable`, not zero.** Neither arm wrote
  `usage-observability` records, and `run_result.usage` carries no reasoning field.
  The FEM analyzer was therefore pointed at the arm data and produced **0 charged
  session rows** (exit 0, same `unavailable` set as the MiniMax pair, including
  `cost.actualUsd`). This is recorded as unavailability, never as a zero measurement.
- No cost-per-success denominator is manufactured beyond
  `estimated expenditure / oracle ACCEPTED (1)`; both arms were accepted once.

## 5. Request-level verification

- Both arms: every capture correlation names `providerId: "deepseek"`,
  `modelId: "deepseek-flash"`; `run_result.model.info.id = "deepseek-flash"`.
- Arm B's first capture exposes `providerOptions.deepseek.thinking = "disabled"`
  (payload not truncated) — request-level confirmation of the None setting.
- Arm A's first capture payload is truncated by the capture limit (99,165 B), so its
  request-level `providerOptions` is **not observable** in that artifact; its
  reasoning pin is established by the persisted per-arm provider setting
  (`{enabled:false, effort:"none"}`) plus the identical `--thinking none` flag, and by
  `reasoningBlockCount: 0` in the capture summary (no reasoning content was delivered
  by either arm).
- Delivered surfaces are mutually exclusive (incumbent markers only in A, Lean markers
  only in B): the treatment is real at the provider boundary, not just on disk.

## 6. Pre-registered interpretation (spec §10)

Screening signal: **POSITIVE**. Treatment arm `ACCEPTED`, attempts reduced 6 → 5
(−16.7%), estimated expenditure per verified outcome reduced $0.004496 → $0.000952
(−78.8%), elapsed time reduced 36.5%, `durationMs` −36.5%, and no compensating
operational burden (0 interventions in both arms, no invariant loss observed). One pair
is a screening signal only; it does not establish generalized superiority.

## 7. Historical evidence preserved

The previous MiniMax entitlement-blocked pair is unchanged and remains the recorded
history of this ACT: `PAIR-EXECUTION-RECORD.md`, `TERMINAL-REPORT.md`,
`TERMINAL-REPORT-02.md`, `PRE-EXECUTION-AMENDMENTS.md`, `ORACLE-SELFCHECK.txt`,
`ARM-A-INSTRUCTION-MANIFEST.md`, `oracle/accept.ts`. That pair established nothing
about economics (both arms halted at provider error 2056 with 0 tokens) and this
amendment does not retrofit claims onto it.

No production change, no new framework, no telemetry extension, no GUI/VSIX, no
automatic retry after the pair.
