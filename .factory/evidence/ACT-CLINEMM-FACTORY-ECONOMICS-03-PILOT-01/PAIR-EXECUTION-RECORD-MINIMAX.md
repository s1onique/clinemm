# FEM-03 / MiniMax-M3 — execution amendment result

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Amendment: FEM-03 MiniMax execution amendment (operator-authorized, exactly one pair)
Executed: 2026-12-08T09:14:33Z — 09:22:11Z
Baseline resumed from: `8ab1ccf73` (unchanged frozen spec, scenario, oracle, analyzer)

Reused, not rebuilt: incumbent CLI path, frozen `capitalize` scenario, incumbent and Lean
instruction surfaces, independent acceptance oracle, FEM economics analyzer, resource envelope
(`timeout 420` outer / `-t 180` scenario), protected runtime.

**Execution order was varied relative to the DeepSeek pair: Lean (Arm B) ran FIRST, then the
incumbent (Arm A).** The earlier MiniMax pair and the DeepSeek pair are preserved unmodified.

---

## 1. Configured identity (discovered, not assumed)

| Fact | Value | Source |
|---|---|---|
| Provider entry | `providerId: "minimax"` | incumbent `settings/providers.json` |
| Model | `MiniMax-M3` | same entry; per-arm `run_result.model.info.id` |
| Credential | `secrets.json` key `minimaxApiKey` (125-char `sk-cp-e4p-…`) | incumbent `secrets.json` key set |
| Provider family | `anthropic`, default `baseUrl https://api.minimax.io/anthropic/v1`, `apiKeyEnv ["MINIMAX_API_KEY"]` | `sdk/packages/llms/src/providers/providers.generated.ts` |
| Catalog pricing | input $0.30 / output $1.20 / cache-read $0.06 / cache-write $0 per 1M | per-arm `run_result.model.info.pricing` |
| Pinned reasoning for BOTH arms | `{enabled: true, effort: "medium", budgetTokens: 1610}` + `--thinking medium` | per-arm `providers.json`; launch flag |

Effective reasoning is `medium` in both arms, applied identically.

## 2. Execution (one pair, sequential, no retries)

```bash
bun --conditions=development apps/cli/src/index.ts \
    -c /tmp/fem03-minimax/<arm>/workspace --config /tmp/fem03-minimax/<arm>/cline-home \
    -P minimax -m MiniMax-M3 -y -t 180 --thinking medium --json \
    "Create a file called utils.ts that exports a function called 'capitalize' \
     that takes a string and returns it with the first letter capitalized"
```

`CLINE_CAPTURE_PROVIDER_REQUEST=full` with per-arm `CLINE_CAPTURE_DIR`; outer ceiling
`timeout 420`. Fresh isolated arm directories (`/tmp/fem03-minimax/{arm-a,arm-b}`), distinct from
the DeepSeek (`/tmp/fem03-deepseek`) and blocked-pilot (`/tmp/fem03-pilot`) directories.

**Credential isolation** confirmed before any inference: each arm's `providers.json` contains
exactly one provider (`minimax`) and each arm's `secrets.json` exactly one key (`minimaxApiKey`),
both mode `0600`. No DeepSeek / OpenRouter / OpenAI-compatible / Sapaicore provider or credential
string is present in either arm, and no credential material exists in either arm workspace.

**Sandbox containment of generated code** confirmed: both arms started with only `.gitkeep` plus
the intended instruction surface (zero `utils.ts`); each arm produced exactly one generated file,
`utils.ts`, inside its OWN workspace, and nothing outside. The oracle (`accept.ts`) lives outside
both arm workspaces and imports only the delivered `utils.ts`; evaluated code therefore never ran
with provider credentials in its environment.

Resolved instruction surface (incumbent resolver, exit 0 both arms):
Arm A 10 rules (`bun-and-node`, `cline-overview`, `debug-harness`, `general`, `network`,
`protobuf-development`, `sdk-migration`, `sdk-transport-integration`, `storage`,
`Workspace AGENTS.md`) · Arm B 1 rule (`FACTORY-LEAN`).

## 3. Comparative result

| Endpoint | Arm B (Lean, ran FIRST) | Arm A (incumbent, ran SECOND) |
|---|---|---|
| Acceptance verdict (independent oracle) | `ACCEPTED` (C1–C5) | `ACCEPTED` (C1–C5) |
| Physical model attempts | 26 | 24 |
| Retries / secondary attempts | 0 | 0 |
| Input tokens | 406,360 | 1,131,866 |
| Output tokens | 4,677 | 5,600 |
| Cache-read tokens | 394,752 | 1,071,104 |
| Cache-write tokens | 0 | 0 |
| Reasoning tokens | unavailable (not reported; not zero) | unavailable (not reported; not zero) |
| Estimated expenditure (catalog-priced) | $0.059253120000000006 | $0.09902004 |
| Estimated expenditure per verified outcome | $0.059253120000000006 | $0.09902004 |
| Elapsed time (`durationMs`) | 276,083 ms (09:14:33Z→09:19:10Z) | 179,883 ms (09:19:10Z→09:22:11Z) |
| Operator interventions | 0 | 0 |
| Administrative tool activity (ledger calls inside the arm) | 0 messages referencing `task_work_ledger` / `leamas ledger` | 0 messages referencing `task_work_ledger`; 2 messages referencing `leamas ledger` (read-only inspection, no mutation) |
| Terminal execution status (independent axes) | exit 0 · `finishReason: completed` | exit 0 · `finishReason: aborted` (`external_abort`, "aborted by another client") |
| Session / run id | `1796721274158_hcb03` / `run_WA6QEk-d` | `1796721551081_9yybr` / `run_IKifS1wj` |
| Actual treatment delivery | delivered: `FACTORY LEAN` ×2 + `smallest safe, executable path` ×1, zero incumbent markers, 18,350 B first capture | delivered: `Debug Harness` ×2 + `bun-and-node` ×2, zero Lean markers, 69,259 B first capture |

Both arms produced behaviourally correct code; the independent oracle accepted both.

## 4. Accounting basis and the usage-observability limitation

- **Accounting is aggregate `run_result` accounting.** The FEM analyzer (existing, unchanged) was
  run for both arms and exited 0, but emitted **0 charged session rows** for both arms
  (`totals.physicalAttempts: 0`, `usageCompleteness.records: 0`, `costEstimatedUsd: null`) because
  neither arm wrote `usage-observability` records. Its declared `unavailable` set is unchanged in
  both runs (9 entries, including `cost.actualUsd`, `outcome.verifiedEngineeringOutcome`,
  `commandTerminalOutcome`, `twl.cumulativeChargedRounds`). This is the same analyzer behaviour
  recorded for the DeepSeek pair, so all token, attempt, cost and elapsed figures above are taken
  from each arm's own `run_result.usage` / `aggregateUsage` (which are equal in both arms) and from
  the `iteration_start` event count. **Disclosed limitation: per-attempt usage observability is
  unavailable**, so attempts are counted from runtime events rather than from charged usage records.
- **Reasoning-token volume is `unavailable`, not zero.** `run_result.usage` carries no reasoning
  field and neither arm wrote usage-observability records. `reasoningBlockCount: 0` in both arms'
  first-capture summaries establishes only that no reasoning *content* was delivered in the
  captured request; it is not a reasoning-token measurement.
- **Subscription quota consumption is `unavailable`, not zero.** No provider bill, rate-limit
  counter or quota-delta surface was captured for either arm. Nothing here states how much of any
  plan allowance the pair consumed; the catalog-priced figures are estimates computed from
  measured tokens and published pricing, not invoiced amounts.
- No cost-per-success denominator is manufactured beyond `estimated expenditure / oracle
  ACCEPTED (1)`; both arms were accepted once.

## 5. Request-level verification

- Both arms: every capture correlation names `providerId: "minimax"`,
  `modelId: "MiniMax-M3"`; `run_result.model.id = "MiniMax-M3"`, `run_result.model.provider =
  "minimax"`, `model.info.id = "MiniMax-M3"`. The pin is identical across arms.
- Arm B's first capture payload is **not** truncated and exposes
  `providerOptions {anthropic: {}, openaiCompatible: {thinking: {type: "adaptive"}}, minimax:
  {thinking: "[Circular]"}}` — request-level confirmation of the medium-reasoning setting on the
  anthropic-family route.
- Arm A's first capture payload **is** truncated by the capture limit (`payloadBytes: 99113`), so
  its request-level `providerOptions` is **not observable** in that artifact. Its reasoning pin is
  established by the persisted per-arm provider setting (`{enabled: true, effort: "medium",
  budgetTokens: 1610}`), the identical `--thinking medium` flag, and `reasoningBlockCount: 0`.
- Delivered surfaces are mutually exclusive (Lean markers only in B, incumbent markers only in A):
  the treatment is real at the provider boundary, not just on disk.

## 6. Pre-registered interpretation (spec §10)

Screening signal: **POSITIVE** on the expenditure criterion. The treatment arm `ACCEPTED`.
Estimated expenditure per verified outcome fell $0.09902004 → $0.05925312 (**−40.2%**), input
tokens fell 1,131,866 → 406,360 (**−64.1%**), cache-read tokens fell 1,071,104 → 394,752
(**−63.1%**), output tokens fell 5,600 → 4,677 (**−16.5%**). Physical attempts did **not** fall:
the Lean arm used 26 attempts against the incumbent arm's 24 (**+8.3%**), and elapsed time
increased 179,883 ms → 276,083 ms (**+53.5%**). There was no compensating correctness loss (both
arms `ACCEPTED`) and no operator intervention in either arm.

Under the pre-registered rule — ≥25% reduction in attempts **or** estimated expenditure per
verified outcome, with oracle `ACCEPTED` in the treatment arm and no compensating operational
burden — the **expenditure criterion is met (−40.2%)** while the **attempts criterion is not**
(+8.3%) and the longer elapsed time is recorded as a compensating cost. One pair is a screening
signal only; it does not establish generalized superiority.

## 7. Deviations and notes

- **Execution order was inverted relative to the DeepSeek pair**, as the operator authorized:
  Lean first, incumbent second. Nothing else about the pair was changed.
- **One build step was required before the pair could run.** The committed SDK `dist/` was stale
  (missing the `isCorrectiveInstructionAvailable` export), so the CLI could not start;
  `bun run build:sdk` was run (exit 0) per the documented procedure. No tracked production file was
  modified by the experiment, and the working tree was clean before and after.
- **One earlier attempt was made and is disclosed.** The first launch attempt failed on both arms
  before any token was delivered, with `Anthropic API key is missing` — a credential-plumbing
  fault in the arm construction (the arm `providers.json` entry lost its `apiKey` before the CLI
  read it), not a provider-side failure and not the MiniMax entitlement error 2056 of the earlier
  blocked pair. That attempt consumed 0 tokens and 0 expenditure and established nothing; the
  arms were rebuilt with the credential delivered in the shape the CLI resolves, and the pair was
  then executed once, in the authorized order, with no retry beyond the runtime's own counted
  iterations.
- **Arm A's terminal status is `aborted`, not `completed`.** The run ended with
  `run_aborted {reason: "external_abort", message: "aborted by another client"}` after 24
  iterations, with two `run_commands` tool calls rejected because that tool requires TTY approval.
  Arm A nevertheless delivered a correct `utils.ts` that the oracle accepted. This is recorded on
  its own axis and is not collapsed into the oracle verdict.

## 8. Historical evidence preserved

Both prior pairs are unchanged and remain the recorded history of this ACT: the entitlement-blocked
MiniMax pair (`PAIR-EXECUTION-RECORD.md`, `TERMINAL-REPORT.md`, `TERMINAL-REPORT-02.md`,
`PRE-EXECUTION-AMENDMENTS.md`, `ORACLE-SELFCHECK.txt`, `ARM-A-INSTRUCTION-MANIFEST.md`,
`oracle/accept.ts`) and the DeepSeek Flash pair (`PAIR-EXECUTION-RECORD-DEEPSEEK.md`). Neither is
retrofit with claims from this run.

No production change, no new framework, no telemetry extension, no GUI/VSIX, no automatic retry
after the pair, and no second pair.




