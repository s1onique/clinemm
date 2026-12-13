# AOP-01 — W0/W1/W2: production seam, executable discriminator, causal predicate

ACT: `ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01`
Disposition: `ASYNC_OBSERVATION_PRODUCTIVITY_SOURCE_QUALIFIED`

## 1. Repository identity

| Fact | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Entry branch | `main` |
| Entry HEAD | `bfa73ae4bcb7f980e4e2701281e397f0599b285c` |
| Incident source | `0a64014443a59a1e7010994b5c5834a3c7e4c2b2` (ancestor of HEAD: confirmed) |
| AOF-01 subject `93169c784` | NOT an ancestor of HEAD — this checkout carries equivalent content; `bfa73ae4b` is the AOF-01 "record delivered subject head" commit |
| Protected stash | `stash@{0}` "SEP01-baseline-vscode" — untouched |

No history was reset, rebased or rewritten.

## 2. The actual observation → productivity call chain

| Boundary | File / symbol | Input fact | Output fact | Authority owner |
| --- | --- | --- | --- | --- |
| Request mode | `apps/vscode/src/sdk/observation-eligibility.ts` `evaluate()` | arg shape: `waitMs > 0` | `"single_wait"` else `"single_read"` | host eligibility predicate |
| Observation admission | `command-job-manager.ts` `isAuthorizedBoundedObservationTarget` | jobId, owner | eligible / refused | `CommandJobManager` |
| Observation execution | `command-status-tool.ts` `execute` → `command-job-manager.ts` `status()` | `{jobId, waitMs}` | snapshot `{ok, jobId, state, elapsedMs, …}` | job lifecycle authority |
| Wait semantics | `command-job-manager.ts:3589-3611` | `waitMs === 0` ⇒ return at once; `state !== running` ⇒ return at once; else race terminal-vs-timer | still-`running` after a **positive** budget ⇒ the race ran to its bound | `CommandJobManager.status` |
| Productivity classification | `sdk/packages/agents/src/agent-runtime.ts` `classifyToolCallProductivity` | tool input shape + result shape | `{kind, awaiting}` | SDK runtime |
| Round verdict | `agent-runtime.ts:4514` `classifyExecutionRound` | `awaitingBackgroundWork`, edits, executed, failed, toolNames | `awaiting`/`edited`/`executed`/`failed`/`inspected`/`idle` | SDK runtime |
| Accounting fold | `sdk/packages/shared/src/agents/execution-stagnation.ts:2659` `foldExecutionRound` | round verdict | next accounting | pure policy |
| Progress acceptance | `agent-runtime.ts:4764` `progressAccepted` | verdict ∈ {edited, executed, awaiting} | `true`/`false` | SDK runtime |
| Terminal containment | `execution-stagnation.ts:1312` `decideExecutionStagnationTermination` | verdict, streak, allowance | continue / terminate | pure policy |

`OBSERVATION_ELIGIBILITY` (AOL-01) grants **loop treatment only** and is never consumed by the
productivity seam. `LOOP_EXEMPTION` and `STAGNATION_EXEMPTION` are distinct authorities.

## 3. The exact incarnation of the anomaly in the fold

`foldExecutionRound`, productive branch (`execution-stagnation.ts:2818-2920`):

```ts
if (observation.productivity === "edited" ||
    observation.productivity === "executed" ||
    observation.productivity === "awaiting") {
  return { unproductiveRounds: 0,        // streak cleared
           instructionsInjected: 0,      // EPISODE allowance DISCHARGED
           runInstructionsInjected: accounting.runInstructionsInjected, // run ceiling conserved
           ... };
}
```

`agent-runtime.ts:4729-4737` records that exact combination as `episode_reset_run_preserved`.
This is precisely the historical incidence triple: `productivity=awaiting`,

## 4. Executable RED (real production seam)

New permanent regression:
`sdk/packages/agents/src/agent-runtime.async-observation-productivity.aop01.test.ts`

Evidence class: **SYNTHETIC_REAL_PRODUCTION_SEAM** (scripted model; REAL production result
shapes; the REAL classifier, fold, accounting and decision history under assertion).

```
cd sdk/packages/agents
bun vitest run src/agent-runtime.async-observation-productivity.aop01.test.ts
```

Incumbent (before repair):

```
❯ (5 tests | 1 failed)
  × C02/C10: a repeated unchanged immediate snapshot earns no awaiting credit
             and does not reset the recovery episode
    AssertionError: expected 'awaiting' not to be 'awaiting'
  ✓ C03 bounded wait   ✓ C05/C06 terminal   ✓ C11 run-global   ✓ C13 mixed batch
Tests  1 failed | 4 passed (5)
```

RED signature actually observed:

```
UNCHANGED_IMMEDIATE_OBSERVATION = YES   (same jobId, unchanged `state:"running"` snapshot)
OBSERVATION_ADMITTED            = YES   (tool executed; 2 immediate observations recorded)
ACTUAL_DELEGATED_WAIT           = NO    (waitMs === 0)
MATERIAL_EVIDENCE_ADVANCEMENT   = NO    (identical substantive fields)
PRODUCTIVITY_CREDIT_GRANTED     = YES   (productivity === "awaiting", progressAccepted === true)
EPISODE_RESET                   = OBSERVED (episode allowance discharged)
```

## 5. Actual defect and the single changed causal variable

`agent-runtime.ts` `classifyToolCallProductivity`, non-command-shaped branch:

```ts
// BEFORE (incumbent)
const awaiting = this.resultReportsStillRunning(result?.output);
```

The branch read **only the RESULT** (`outputReportsStillRunningShape` accepting
`state|status|commandExecutionDisposition ∈ {running, backgrounded, still_running, in_progress}`)
and never the **REQUEST**. An immediate snapshot and a genuine bounded wait were therefore
indistinguishable, and both were awarded the progress-shaped `awaiting` verdict.

```ts
// AFTER (AOP-01)
const awaiting =
  this.observationRequestedDelegatedWait(record) &&
  this.resultReportsStillRunning(result?.output);
```

with a new private helper reading only the request data shape:

```ts
private observationRequestedDelegatedWait(record: Record<string, unknown>): boolean {
  const requested = record.waitMs;
  return typeof requested === "number" && Number.isFinite(requested) && requested > 0;
}
```

### Why both conjuncts are required (I3 — waiting integrity)

* A positive `waitMs` **alone** is not waiting: the manager returns at once for an already-terminal job.
* A still-`running` marker **alone** is not waiting: that is the defect.
* **Together** they are authoritative and source-derived: `CommandJobManager.status` returns
  immediately when `waitMs === 0` and when the job is not running, and otherwise races the terminal
  transition against a timer bounded by `waitMs`. A `running` result after a positive budget is
  therefore the outcome of a race that ran to its bound.

### Why this is a fact-producer defect, not a policy defect

The FACT produced is "the round is legitimately awaiting background work". For an immediate snapshot
that fact is **false**. The `awaiting` POLICY (write off the streak, resolve the episode) is correct
for a round that actually waited, so the policy was left untouched and only the false fact corrected.

## 6. Necessity and ablation

| Leg | Command | Result |
| --- | --- | --- |
| RED (incumbent) | `bun vitest run …aop01.test.ts` | `1 failed / 4 passed` — `expected 'awaiting' not to be 'awaiting'` |
| GREEN (repair) | same | `5 passed (5)` |
| ABLATION (only the new conjunct removed) | same | `1 failed / 4 passed` — defect returns exactly |
| RESTORATION (file restored byte-identically) | same | `5 passed (5)`; `grep -c observationRequestedDelegatedWait` = 2 |

The ablation removed **only** `this.observationRequestedDelegatedWait(record) &&`. No threshold,
eligibility, notification or deadline input changed.

```
ACTUAL_DEFECT            = request-mode blindness in the round productivity classifier
ACTUAL_PRODUCTION_SEAM   = AgentRuntime.classifyToolCallProductivity (non-command branch)
CHANGED_CAUSAL_VARIABLE  = the delegated-wait conjunct
NECESSITY_ESTABLISHED    = YES
```



## 7. Competing hypotheses

| Hypothesis | Classification |
| --- | --- |
| H1 eligibility promoted into productivity | **REFUTED_BY_SOURCE_CONTRACT** — eligibility grants loop treatment only; the productivity seam never reads it |
| H2 snapshot classified as bounded wait | **SUPPORTED** — the actual defect |
| H3 requested duration treated as actual wait | **REFUTED** — no duration was read at all |
| H4 volatile metadata treated as advancement | **REFUTED_BY_EXECUTION** — C05/C06 and C13 pass; no volatile field participates in this seam |
| H5 no observation identity/comparison | **REFUTED for this seam** — SEP-01 comparison lives in the fold and only governs `inspected` |
| H6 awaiting incorrectly resets episodes | **SUPPORTED as consequence, not cause** — correct for a genuine wait |
| H7 mixed batches lose distinction | **REFUTED_BY_EXECUTION** — C13 `edited` precedence holds |
| H8 notification-owned waiting exemption | **UNTESTED at this seam** — arbitration is extension-side; AAW-01 suite passes 9/9 |
| H9 allowance already bounds it | **REFUTED_BY_EXECUTION** — the reset is reproducible at HEAD |
| H10 already repaired | **REFUTED_BY_EXECUTION** — RED reproduces at `bfa73ae4b` |

## 8. Historical anomaly classification

```
HISTORICAL_ANOMALY_CLASSIFICATION = COMPOSED_FROM_MULTIPLE_SOURCES
```

The partial archive's recorded `productivity=awaiting`, `progressAccepted=true` and
`transition=episode_reset_run_preserved` (iteration 32, `episodeInstructionsBefore=2 → After=0`,
`runInstructionsBefore=2 → After=2`) are corroborated **exactly** by the reproduced transition, and the
0–1 ms tool durations are consistent with `waitMs: 0` returning immediately. Binding each historical
record to its own decoded tool arguments remains `UNAVAILABLE_FROM_TRACE` without the full transcript,
so the historical binding is composed rather than exact. The current production defect was nevertheless
reproduced directly from source and closed by an executable witness, so source qualification does not
depend on the historical binding.

## 9. Direct causal answers

| Question | Answer | Evidence class |
| --- | --- | --- |
| Is immediate observation legitimately admitted? | YES — the tool executed and returned the truthful `state:"running"` snapshot; nothing blocks or suppresses it | REAL_PRODUCTION_SEAM (C01/C02 witness) |
| Is it loop-exempt under the relevant contract? | YES — unchanged; AOL-01 eligibility is untouched and still grants loop treatment for a live, owned, in-budget, running job | STRUCTURAL (no diff) + AOL-01 suite 8/8 |
| What proves actual delegated waiting? | A positive finite `waitMs` on the request **combined with** a still-`running` result — the only composition under which `CommandJobManager.status` raced its bound and lost | REAL_PRODUCTION_SEAM (C03) + source `command-job-manager.ts:3589-3611` |
| What constitutes material evidence advancement? | A change in the authoritative observed state (e.g. terminal `exited` + `exitCode`), not elapsed/deadline drift | REAL_PRODUCTION_SEAM (C05/C06) |
| Why was productive awaiting granted? | The classifier read only the result's running marker and never the request, so `waitMs: 0` and `waitMs: 30000` were indistinguishable | REAL_PRODUCTION_SEAM (RED) + source |
| Did volatile metadata contribute? | NO — no volatile field participates in this seam; the fold's SEP-01 comparison only governs `inspected` rounds | REFUTED_BY_EXECUTION (C05/C06, C13) |
| Why did the episode reset occur? | `awaiting` is progress-shaped in `foldExecutionRound`, which sets `unproductiveRounds: 0` and `instructionsInjected: 0` while conserving `runInstructionsInjected` | REAL_PRODUCTION_SEAM + source `execution-stagnation.ts:2818-2920` |
| Was that reset contractually justified? | For a genuine wait YES; for an unchanged immediate snapshot NO — hence the correction | REAL_PRODUCTION_SEAM (C02/C10) |
| Did run-global accounting remain conserved? | YES — `runInstructionsInjected` only ever climbs across the whole saw-tooth trajectory | REAL_PRODUCTION_SEAM (C11) |
| Does the current implementation reproduce the anomaly? | YES at entry HEAD `bfa73ae4b` (RED), and NO after the correction (GREEN + ablation) | REAL_PRODUCTION_SEAM |
| What is the smallest justified correction? | Require an actually-delegated wait (positive finite `waitMs`) in addition to the running marker, in the non-command productivity branch only | ESTABLISHED (ablation) |

`progressAccepted=true`, `transition=episode_reset_run_preserved`.
