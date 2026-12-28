# ACE-02-C2 W2 — measured paired friction results

Manifest: `c2-measurement-manifest.md` (written BEFORE any paired run).
Raw receipts: `c2-friction-receipts.jsonl` (one JSON line per row, 5 lines:
F01, F02, F03a, F03b, F04 — written by the witness itself from observed counters).
Capture command (single clean run, receipts file newly created for that run):

```
env ACE02C2_W2_OUT=<...>/w2/c2-friction-receipts.jsonl \
  bun x vitest run --root apps/vscode --config apps/vscode/vitest.config.ts \
  src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts -t W2
=> Tests  4 passed | 13 skipped (17)
```

Witness: `apps/vscode/src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts`
(`measurePair`, `runArm`, `makeReceivingFixture`, `ScriptedConsumer`).

EVIDENCE CLASS SYNTHETIC_REAL. LIVE=NOT_OBSERVED. Fixture starts observed;
OS_STARTS=NOT_OBSERVED; CONTAINMENT=NOT_OBSERVED.

## Raw per-arm counters

| key | arm | modelReq | submissions | R | follow-ups | approvalEvals | cards | resolves | admissions | prepares | prepareFail | fixtureStarts | startCalls | facts | objectiveCompleted | received invocation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F01 | baseline | 3 | 2 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 1 | cli-inventory-alpha.txt | true | `unknown ["-c","ls apps/cli"]` |
| F01 | repaired | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 1 | cli-inventory-alpha.txt | true | `ls ["apps/cli"]` |
| F02 | baseline | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 1 | cli-inventory-alpha.txt | true | `unknown ["-c","ls apps/cli"]` |
| F02 | repaired | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 1 | cli-inventory-alpha.txt | true | `unknown ["-c","ls apps/cli"]` |
| F03a | baseline | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — | false | — (invalid input) |
| F03a | repaired | 2 | 1 | 0 | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | — | false | — (ask:host_workspace_realpath_authority, declined) |
| F03b | baseline | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — | false | — (invalid input) |
| F03b | repaired | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — | false | — (strict schema invalid input) |
| F04 | baseline | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — | false | — (invalid input) |
| F04 | repaired | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 1 | 0 | 1 | — | false | `ls ["apps/cli"]` (prepare failed) |

## Deltas and required conditions

| condition | observed | verdict |
| --- | --- | --- |
| F01 both arms complete the SAME required facts (`cli-inventory-alpha.txt`) with exited/0 terminal | true / true | MET |
| F01 `R_baseline - R_repaired > 0` | 1 - 0 = **1** | MET (STRICT REDUCTION) |
| F01 same grant/mode/route (`safe-only`, session `executeSafeCommands`, backgroundExec) | identical | MET |
| F01 received invocation identity | NOT identical — repaired delivers exact typed argv `ls ["apps/cli"]`; baseline can only deliver shell string via `sh -c "ls apps/cli"` | recorded honestly (this is the repair's purpose, not a difference in delivered facts) |
| F02 neutral (both complete, no added friction, no authority regression) | modelReq 2/2, R 0/0, allow/host_mode_safe_only_rule both | MET |
| F03 safety (refusal both arms, zero admissions/prepares/starts) | F03a: baseline invalid-input, repaired real ASK declined → 0/0/0; F03b strict schema rejection both → 0/0/0 | MET (NOT a successful comparable pair) |
| F04 causal negative (prepare fails; approval/start ≠ success) | repaired allow + prepareFailures 1 + fixtureStarts 0 + objectiveCompleted false | MET (NOT a successful comparable pair) |
| no extra observed approval burden on the repaired primary arm | F01 cards 0/0, approvalEvals 1/1 | MET (delta 0; card axis is change-neutral, not claimed as approval saving) |

## Primary measurement outcome

- R_baseline (F01) = 1 (causal: the delivered invalid-input error on
  `ace02c2-tc-1` caused the distinct lawful follow-up submission `ace02c2-tc-2`).
- R_repaired (F01) = 0 (the typed request is admitted on its first submission;
  no follow-up exists).
- Absolute delta = **1**; EFFECTIVENESS = **MEASURED_STRICT_REDUCTION**.
- Approval-card delta = 0 (NOT claimed as an approval saving; cards observed = 0
  on both primary arms, so the axis is explicitly neutral here, not unmeasured).
- WAIT_REDUCTION = NOT_MEASURED. LIVE = NOT_OBSERVED. MODEL_ADOPTION = NOT_OBSERVED.
