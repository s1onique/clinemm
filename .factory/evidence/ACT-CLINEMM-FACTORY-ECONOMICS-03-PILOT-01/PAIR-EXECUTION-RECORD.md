# Pair Execution Record — FEM-03-PILOT-01

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Item: execution continuation
Executed: 2026-12-08T04:33:01Z — 04:33:41Z
Source identity: `06c45233a03877a8bda753f4778a15aed6f58651` (unchanged; no tracked
production file was modified by either arm).

---

## 1. Execution path reused (no new runner, framework, analyzer or policy)

Incumbent CLI, run from source in its own development condition:

```bash
bun --conditions=development apps/cli/src/index.ts \
    -c <arm>/workspace --config <arm>/cline-home \
    -P minimax -m MiniMax-M3 -y -t 180 --thinking medium --json \
    "Create a file called utils.ts that exports a function called 'capitalize' \
     that takes a string and returns it with the first letter capitalized"
```

- `-c` = incumbent workspace selection; `--config` = incumbent configuration
  directory (`setClineDir`) and therefore per-arm data isolation; `-y`, `-t`,
  `--thinking`, `-P`, `-m` = incumbent pinned runtime options.
- Delivery capture: `CLINE_CAPTURE_PROVIDER_REQUEST=full` with
  `CLINE_CAPTURE_DIR=<arm>/capture` — the existing opt-in capture, not new code.
- Outer ceiling: `timeout 420`. Task timeout: `-t 180` (scenario-declared).
- Credentials: reused the existing authorized `minimax` provider configuration by
  copying the incumbent `secrets.json` (mode 0600) and `settings/` into each arm's
  ephemeral `/tmp` config directory. Credentials were never printed, logged, echoed
  into a transcript, or written into any committed artifact; the arm directories are
  outside the repository and are not committed.

## 2. Arm construction (identical to the frozen spec §4)

| | Arm A (incumbent) | Arm B (INSTRUCTION_SURFACE_ABLATION) |
|---|---|---|
| Workspace start | scenario `05-typescript-function/workspace` (`.gitkeep` only) | identical |
| `AGENTS.md` | present (11,716 B) | absent |
| `.clinerules/` | 9 incumbent rule files | `FACTORY-LEAN.md` only (2,500 B) |
| Data isolation | `/tmp/fem03-pilot/arm-a/cline-home` | `/tmp/fem03-pilot/arm-b/cline-home` |

## 3. Resolved instruction surface (pre-inference, per arm)

Captured with the incumbent resolver (`cline … config --json`), exit 0 for both:

| Arm | Resolved rules | Bytes |
|---|---|---|
| A | `bun-and-node`, `cline-overview`, `debug-harness`, `general`, `network`, `protobuf-development`, `sdk-migration`, `sdk-transport-integration`, `storage`, `Workspace AGENTS.md` (10) | 82,472 |
| B | `FACTORY-LEAN` (1) | 2,493 |

## 4. Delivered instruction surface (per arm's own provider-request capture)

| Arm | Capture file | Bytes | Incumbent markers | Treatment markers |
|---|---|---|---|---|
| A | `cap_run_KpQqTmyK_1_12414d00a1861143.ai_sdk_prompt.1.provider-request.json` | 69,259 | `Debug Harness` present | `FACTORY LEAN` absent, `smallest safe, executable path` absent |
| B | `cap_run_wJJPm4zT_1_87fde705e34bd08f.ai_sdk_prompt.1.provider-request.json` | 18,348 | `sdk-transport-integration` absent, `Debug Harness` absent | `FACTORY LEAN` present, `smallest safe, executable path` present |

Both arms are therefore `TREATMENT DELIVERED` on the resolved surface **and** on the
surface the provider actually received. The treatment is real and mutually exclusive;
the difference is instruction content only.

## 5. Measured execution and economic accounting

| Endpoint | Arm A | Arm B |
|---|---|---|
| Session id | `1796704381756_ttop2` | `1796704405237_i8r29` |
| Session start → end | 04:33:01.758Z → 04:33:18.461Z | 04:33:25.240Z → 04:33:41.766Z |
| Wall time (session) | 16,703 ms | 16,526 ms |
| Wall time (`durationMs`) | 16,635 ms | 16,472 ms |
| Iterations / physical model attempts | 1 | 1 |
| Retries / secondary attempts | 0 | 0 |
| Cancellations | 0 | 0 |
| Input tokens | 0 | 0 |
| Output tokens | 0 | 0 |
| Cache read tokens | 0 | 0 |
| Cache write tokens | 0 | 0 |
| Estimated expenditure (`clineUsage.totalCost`) | $0.000000 | $0.000000 |
| Invoiced expenditure | not available (no provider bill in any captured surface) | same |
| Process exit code | 1 | 1 |
| Session status | `failed` | `failed` |
| `finishReason` | `error` | `error` |
| Oracle verdict (independent) | `REJECTED` (C1: `utils.ts` absent) | `REJECTED` (C1: `utils.ts` absent) |
| Operator interventions | 0 | 0 |
| Administrative tool activity (ledger calls inside the arm) | 0 tool_use blocks | 0 tool_use blocks |
| Scenario prompt delivered | yes (verbatim) | yes (verbatim) |

Both arms failed on the **first** inference attempt, before any token was delivered:

```
Token Plan usage limit reached: Upgrade your Token Plan or purchase Credits
for more usage. (2056)
```

## 6. FAM analyzer (existing, unchanged)

```
bun factory/scripts/economics/factory-economics.ts \
    --cline-data /tmp/fem03-pilot/<arm>/cline-home/data --sessions 12 \
    --out /tmp/fem03-pilot/<arm>/economics.json
```

Ran for both arms, exit 0. It emitted **no charged session rows** for either arm,
because neither arm produced a charged attempt (0 tokens, $0.000000). Its declared
`unavailable` set is reproduced unchanged in both runs (`cost.actualUsd`,
`timeToFirstDecisiveEvidence`, `timeToLastAcceptedVerification`,
`postVerificationExecutionTail`, `twl.cumulativeChargedRounds`,
`twl.roundsChargedToOwner`, `commandTerminalOutcome`,
`outcome.verifiedEngineeringOutcome`, `wallTime.interAttemptGapComposition`). No
endpoint in that set is inferred here by other means.

## 7. What this pair does and does not establish

- **Establishes:** the headless CLI path is usable for this experiment; per-arm
  instruction surfaces resolve and are delivered to the provider exactly as intended;
  per-arm data/session/log/capture isolation works; attempts, wall time, tokens and
  cost are attributable per arm; the independent oracle rejects both workspaces.
- **Does not establish:** any difference in expenditure, attempts, latency or
  correctness between the instruction surfaces. Both arms halted at the provider
  entitlement boundary with zero incurred usage, so no comparative economic claim
  exists and **no cost-per-success denominator may be manufactured**.
