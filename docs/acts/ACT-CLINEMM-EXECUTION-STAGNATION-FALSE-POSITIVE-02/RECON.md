# ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W0 PRODUCTION RECON

**ENTRY_HEAD:** `8915d3130d6c92dd7ddfaddb81cf6bcd1cf5ecf2`

## 0. Incident anchor and repair ancestry

| Fact | Value | How established |
|---|---|---|
| Incident | `manual-incident-mxg2c0rq-1-vmluj6` | ACT header |
| Runtime source | `5b8e036df70d074a32c86d3afbc11a9cf89da7d4` | ACT header |
| Runtime version | `4.1.26-5b8e036df` | ACT header |
| Run / Epoch | `run_h34CuFlM` / epoch 2 | ACT header |
| Abort origin | `runtime_controlled_stop` | ACT header |
| Stop authority | `terminal_authority` | ACT header |
| Stop reason | `execution_stagnation_recovery_exhausted` | ACT header |
| Repair anchor 1 | `9d9e57099` — "ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01: stop discarding a batch's successful execution" | `git log --oneline -1 9d9e5709` |
| Repair anchor 2 | `058adc44` | **NOT RESOLVABLE** in this tree: `git rev-list --all` contains no revision with that prefix, and `git log --all --oneline` matches no commit. The anchor is therefore **UNAVAILABLE**, not reconstructed. |

`5b8e036df` **is an ancestor of HEAD** (`git log --oneline -3 5b8e036df` → `5b8e036df`, `1e48b4025`, `d2caf87f1`; HEAD is three commits ahead). The ESFP-01 repair (`9d9e57099`) is therefore present in both the incident source and HEAD.

**Consequence:** the incident source already contains the ESFP-01 repair (the per-entry batch-polarity fix). ESFP-02 is a **different incident** on a **different shape** — file mutations with verified readback, interleaved inspections, one rejected search — which the ESFP-01 witness does NOT cover. The ESFP-01 production-chain witness drives **only `run_commands` batches** (`sdk/packages/core/src/extensions/tools/execution-stagnation-production-chain.false-positive01.test.ts`), with no file-mutation tool in the trajectory at all.

## 1. The five production boundaries

All line numbers are at HEAD `8915d3130`.

| Boundary | Seam | Location |
|---|---|---|
| (a) Tool outcome classification | Host classifier `createHostExecutionProgressClassifier()` | `sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts:1311-1395` |
| (a′) Tool outcome classification (runtime fallback) | `AgentRuntime.classifyToolCallProductivity()` | `sdk/packages/agents/src/agent-runtime.ts:5166-5216` |
| (a″) Host verdict folded into round facts | `AgentRuntime.applyHostProductivityVerdict()` | `sdk/packages/agents/src/agent-runtime.ts:3392-3423` |
| (b) Progress recognition | `AgentRuntime.classifyExecutionRound()` | `sdk/packages/agents/src/agent-runtime.ts:3653-3671` |
| (b′) Round observation handed to the decision function | `buildExecutionRoundObservation()` | `sdk/packages/agents/src/agent-runtime.ts:3676-3683` |
| (c) Counter advancement / reset | `foldExecutionRound()` | `sdk/packages/shared/src/agents/execution-stagnation.ts:1362-1441` |
| (c′) Counter advance on injection | `applyExecutionStagnationDecision()` | `sdk/packages/shared/src/agents/execution-stagnation.ts:1541-1557` |
| (d) Recovery initiation / advancement | `decideExecutionStagnation()` | `sdk/packages/shared/src/agents/execution-stagnation.ts:1452-1525` |
| (d′) Recovery admission (shared) | `isCorrectiveInstructionAvailable()` | consumed at `execution-stagnation.ts:1501-1513`, `:948-959`; runtime at `agent-runtime.ts:6673-6687` |
| (e) Terminal stop authority | `decideExecutionStagnationTermination()` | `sdk/packages/shared/src/agents/execution-stagnation.ts:800-975` |
| (e′) Terminal authority consumption site | `AgentRuntime` terminal-authority consultation | `sdk/packages/agents/src/agent-runtime.ts:3160-3197` (observation build), `:4428-4461` (decision) |
| Recovery exhaustion | `EXECUTION_STAGNATION_TERMINATION_REASON` | `sdk/packages/shared/src/agents/execution-stagnation.ts:787-788` |

## 2. Counter rules, window length and recovery policy (as read from source)

### 2.1 Round productivity verdicts

`ExecutionRoundProductivity` (`execution-stagnation.ts:75-118`): `edited | executed | failed | inspected | idle | awaiting`.

`classifyExecutionRound()` precedence (`agent-runtime.ts:3653-3671`):

1. `successfulEdits > 0` → **`edited`**
2. `awaitingBackgroundWork` → **`awaiting`**
3. `executedCommands > 0` → **`executed`**
4. `failedExecutions > 0` → **`failed`**
5. no tool calls → **`idle`**
6. otherwise → **`inspected`**

### 2.2 Streak advancement and reset — `foldExecutionRound()` (`execution-stagnation.ts:1362-1441`)

- `edited` / `executed` / `awaiting` → **RESET**: `unproductiveRounds = 0`, **AND** `instructionsInjected = 0` (the recovery EPISODE is resolved), `toolNames = []`, `editAttempts = 0`. `runInstructionsInjected` is **preserved** (the absolute ceiling is never replenished).
- `failed` / `inspected` / `idle` → **ADVANCE**: `unproductiveRounds += 1`, `instructionsInjected` **preserved** (episode debt survives), `toolNames`/`editAttempts` accumulate.

**This is the W0 answer to "does accepted progress reset both stagnation and recovery state":** yes — a productive round resets the streak *and* discharges the episode-scoped recovery allowance. It does **not** replenish the run-scoped absolute ceiling (by design: anti-amplification).

### 2.3 Recovery initiation and advancement

`decideExecutionStagnation()` (`execution-stagnation.ts:1452-1525`):

- Threshold: `Math.max(1, Math.floor(policy.unproductiveRoundThreshold))`.
- If `unproductiveRounds < threshold` → `{kind:"none"}`.
- If `!isCorrectiveInstructionAvailable(episode, run, maxEpisode, maxAbsolute)` → `{kind:"allowance_exhausted"}` (no injection possible).
- Else → `{kind:"inject"}` with the notice message.

`applyExecutionStagnationDecision()` (`:1541-1557`): an `inject` increments `instructionsInjected` (episode) **and** `runInstructionsInjected` (absolute ceiling), and **resets `unproductiveRounds` to 0** — so the next injection needs a *fresh* streak.

### 2.4 Terminal authority — `decideExecutionStagnationTermination()` (`:800-975`)

Ordered branches:

1. **Policy absent/disabled** → `continue`.
2. **MEANINGFUL PROGRESS** — `roundProductivity ∈ {edited, executed, awaiting}` → `continue`.
3. **STAGNATION STREAK** — `unproductiveRounds < threshold` → `continue`. (Added by ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01; the predecessor had no streak branch and terminated on a streak of ONE.)
4. **AUTHORIZED RECOVERY REMAINS** — `authorizedInterventionReachable` → `continue`.
5. **RECOVERY ALLOWANCE REMAINS** — `isCorrectiveInstructionAvailable(episode, run, maxEpisode, maxAbsolute)` → `continue`.
6. Otherwise → `{kind:"terminate", reason:"execution_stagnation_recovery_exhausted"}`.

### 2.5 The "window length"

There is **no separate window length** in the production source. The only window-like quantity is the **consecutive unproductive streak**, bounded by `unproductiveRoundThreshold`. The recovery budget is two independent counters:

- `instructionsInjected` — **episode-scoped**, replenished by qualified progress;
- `runInstructionsInjected` — **run-scoped absolute ceiling**, never replenished.

`resolveAbsoluteRecoveryCeiling(policy)` falls back to `maxRecoveryInstructions` when `maxTotalRecoveryInstructions` is absent, so with the production policy the two limits coincide.

## 3. THE CRITICAL W0 FINDING — file mutations do NOT reach the host classifier

### 3.1 The host classifier only speaks for two tools

`createHostExecutionProgressClassifier()` (`execution-progress-classifier.ts:1311-1395`) handles exactly two tool names:

- `TASK_WORK_LEDGER_TOOL_NAME` → `executed` when the ledger committed an authoritative advance, else `inspected`;
- `run_commands` → polarity/batch-aware verdict.

**Every other tool returns `undefined`** (`:1326-1328`), which is the runtime's "no opinion" signal. So a file mutation never receives a host verdict.

### 3.2 The runtime fallback classifies a file mutation as an edit — but ONLY for a narrow input shape

`classifyToolCallProductivity()` (`agent-runtime.ts:5166-5216`) classifies a tool call as `kind:"edit"` **only** when:

- `typeof input.path === "string"` **AND** one of `old_text | new_text | insert_line | content | diff | patch` is a string; **OR**
- `input` is a string containing `"*** Begin Patch"`.

Otherwise the call falls through to `kind:"inspection"` (unless it has a `commands` array → `kind:"command"`).

### 3.3 The production mutation tools' actual input shapes

| Production tool | Input schema | Fits the runtime's edit shape? |
|---|---|---|
| `editor` | `EditFileInputSchema` = `{path, old_text?, new_text, insert_line?, start_line?, end_line?}` (`sdk/packages/core/src/extensions/tools/schemas.ts:240-278`) | **YES** — `path` + `new_text` (+ `old_text`/`insert_line`) |
| `apply_patch` | `ApplyPatchInputSchema` = `{input: string}` (`schemas.ts:280-291`) | **YES** — the string body carries `*** Begin Patch` |

So both production mutation tools *do* match the runtime's structural edit shape, and `applyHostProductivityVerdict` is not needed for them.

### 3.4 The `editor` tool's result shape

`createEditorTool` (`sdk/packages/core/src/extensions/tools/definitions.ts:1085-1133`) returns:

```ts
{ query: `${operation}:${path}`, result, success: true }
```

where `operation` is `"edit"` or `"insert"`. The result is **NOT** an error, so `result?.isError !== true` holds and `successfulEdits` increments. The verdict is `edited`.

**Note:** the runtime's edit-shape test requires `typeof record.insert_line === "string"`, while the production `insert_line` is `z.coerce.number()` (`schemas.ts:264`). Such a call still matches on `new_text`, which the schema requires, so the path is reachable in production.

### 3.5 The real W0 conclusion about mutation reachability

**Verified mutations DO reach the progress classifier and DO produce `edited`** — through the runtime's own structural classifier, with the host classifier declining (`undefined`). The ESFP-01 repair therefore did not break the file-mutation path.

**But** the file-mutation path is classified **structurally from the tool INPUT SHAPE alone**, with no check that the mutation was actually a **forward** change. `classifyToolCallProductivity` cannot distinguish:

- a **verified forward mutation** (content genuinely changed),
- a **NO-OP edit** (`old_text` === `new_text`, so nothing changed),
- an **oscillating mutation** (edit A → edit back to A → edit A again),

because the verdict depends only on *that the call had an edit-shaped input* and *the call did not report an error*. The tool result carries no comparison between the pre- and post-edit content.

**This is a candidate boundary for ESFP-02.** It is NOT yet established as the cause: the ACT explicitly forbids repairing a hypothesis, so W1 must reproduce the unjustified exhaustion first and discriminate this against the alternatives.

## 4. Incumbent test and diagnostic inventory

### 4.1 Incumbent ESFP-01 / stagnation witnesses

| File | Scope |
|---|---|
| `sdk/packages/core/src/extensions/tools/execution-stagnation-production-chain.false-positive01.test.ts` | REAL `AgentRuntime` + REAL host classifier + REAL terminal decision. **Command batches only — no file mutation.** |
| `sdk/packages/agents/src/agent-runtime.execution-stagnation-false-positive01.test.ts` | ESFP-01 runtime witness |
| `sdk/packages/agents/src/agent-runtime.execution-stagnation.esfp01-qualification.test.ts` | ESFP-01 qualification (properties C/D/E) |
| `sdk/packages/agents/src/agent-runtime.execution-stagnation.esfp01-production-activation.test.ts` | production activation of the two-limit policy |
| `sdk/packages/agents/src/agent-runtime.stagnation-authority-semantics01.test.ts` | the streak-branch repair (ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01) |
| `sdk/packages/agents/src/agent-runtime.execution-stagnation-recovery01.test.ts` | recovery through the REAL runtime |
| `sdk/packages/shared/src/agents/execution-stagnation.test.ts` | the pure decision function |
| `sdk/packages/shared/src/agents/execution-stagnation.behavioral-discriminator.esfp01.test.ts` | behavioural discriminator |
| `sdk/packages/core/src/extensions/tools/execution-stagnation-recovery-episode01.test.ts` | recovery episode lifecycle |
| `sdk/packages/core/src/extensions/tools/execution-stagnation-recovery-episode-witnesses01.test.ts` | episode witnesses |
| `sdk/packages/core/src/extensions/tools/execution-stagnation-run-allowance-exhaustion01.test.ts` | run-allowance exhaustion |
| `sdk/packages/core/src/extensions/tools/execution-stagnation-terminal-settlement01.ests01.test.ts` | terminal settlement |
| `apps/vscode/src/sdk/__tests__/execution-stagnation*.test.ts` (8 files) | VS Code host-side settlement / policy activation / non-productive mutation |
| `apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition03.essc01-final-nonproductive-mutation.test.ts` | **the closest incumbent to ESFP-02** — a *final non-productive mutation* composition probe |

### 4.2 Incumbent diagnostics

- `apps/vscode/src/sdk/task-work-ledger/execution-stagnation-settlement.ts` — the operator-facing bounded settlement projection (canonical stop reason preserved; settlement disposition carried separately).
- `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` — the model-behavior-trace fact extraction, incl. the `stopReason` vocabulary.
- `sdk/packages/shared/src/runtime/model-behavior-trace.ts` — the bounded telemetry/export path (`ModelBehaviorTraceStopReason` includes `execution_stagnation_recovery_exhausted`).
- `sdk/packages/agents/src/agent-runtime.runtime-controlled-stop-probe.probe01.test.ts` — the controlled-stop probe.

**No new standalone observability framework is needed**; W4 must extend the incumbent controlled-stop diagnostic.

## 5. Production policy constants

The production chain witness uses `unproductiveRoundThreshold = 5` and `maxRecoveryInstructions = 2`
(`execution-stagnation-production-chain.false-positive01.test.ts:67-68`). With the default
`resolveAbsoluteRecoveryCeiling` fallback, the episode allowance and the absolute ceiling coincide at 2.

Under those constants, from a cold start with every round unproductive: injections occur at streak 5 and streak 10 (each injection resets the streak to 0), and the streak reaches 5 again at round 15 — where the allowance is spent and the terminal authority fires. **The exhaustion cardinality is 15 rounds**, matching `EXHAUSTION_ROUNDS = 15` in the incumbent witness.

## 6. W0 verdict

The production boundaries are mapped, the counter/window/recovery rules are read from source (not invented), and the incumbent suites and diagnostics are inventoried. Verified file mutations **do** reach the progress classifier and **do** produce `edited`, and accepted progress **does** reset both the streak and the episode-scoped recovery allowance.

The one boundary the W0 recon identifies as **not yet exercised by any incumbent witness** is the **structural, input-shape-only** classification of file mutations — which cannot distinguish a verified forward mutation from a no-op or an oscillating mutation. Whether that is the cause of the ESFP-02 incident is **NOT** established here; W1 must reproduce it through the actual evaluator and terminal authority and discriminate it against the five alternative causes.
