# ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — RESULTS

**ENTRY_HEAD:** `8915d3130d6c92dd7ddfaddb81cf6bcd1cf5ecf2`
**CODENAME:** ESFP-02

## TERMINAL DISPOSITION: `HALT_RED_NOT_REPRODUCED`

The incident-shaped RED **does not reproduce** an unjustified
`execution_stagnation_recovery_exhausted` decision through the actual
evaluator and terminal authority — on the incident source **or** on HEAD.

**No behaviour was modified to chase the historical incident.** The one
defect the evidence *did* demonstrate — the mirror image of the reported
incident — was repaired, and the decision evidence was closed so that a
future incident of this shape is diagnosable.

## 1. Why the halt is sound

`git --no-pager diff --stat 5b8e036df HEAD` over the four stagnation
surfaces is **EMPTY**. The two commits between the incident source and HEAD
touched no stagnation surface. **A non-reproduction against HEAD is a
non-reproduction against the incident source.**

The ESFP-01 repair (`9d9e57099`) is present in both. The ESFP-01
production-chain witness drives **only `run_commands` batches** — it never
puts a file-mutation tool in the trajectory — so ESFP-02's shape was not
covered by any incumbent witness. The new witness closes that gap.

Repair anchor `058adc44` is **not resolvable** in this tree (no revision with
that prefix in `git rev-list --all`). It is recorded as **UNAVAILABLE** and
was **not reconstructed**.

## 2. The production seam

| Boundary | Seam |
|---|---|
| Tool outcome classification | `createHostExecutionProgressClassifier()` — `core/.../execution-progress-classifier.ts:1311`; runtime fallback `classifyToolCallProductivity()` — `agents/.../agent-runtime.ts:5166` |
| Progress recognition | `classifyExecutionRound()` — `agent-runtime.ts:3653` |
| Counter advancement / reset | `foldExecutionRound()` — `shared/.../execution-stagnation.ts:1362` |
| Recovery initiation / advancement | `decideExecutionStagnationTermination()` — `:800`; `decideExecutionStagnation()` — `:1452` |
| Terminal stop authority | `decideExecutionStagnationTermination()` — `:800`; consumed at `agent-runtime.ts:3160`, `:4428` |

**There is no separate window length** in the production source. The only
window-like quantity is the **consecutive unproductive streak**, bounded by
`unproductiveRoundThreshold`. The recovery budget is two counters:
`instructionsInjected` (episode-scoped, replenished by qualified progress)
and `runInstructionsInjected` (run-scoped absolute ceiling, never
replenished).

## 3. RED / GREEN evidence

| Probe | Observed | Verdict |
|---|---|---|
| **PROBE 1** — the incident shape (8 verified forward mutations, interleaved inspections, one rejected search, outstanding TWL work) | `status=completed`, `terminations=[]` | **NOT TERMINATED** — the RED did not reproduce |
| **PROBE 4** — genuine stagnation (inspections only) | `status=aborted`, `terminations=["execution_stagnation_recovery_exhausted"]` | Genuine stagnation **correctly terminated** |
| **PROBE 2** — no-op mutation | `edited` **before** the repair → `inspected` **after** | The demonstrated defect, repaired |
| PROBES 5/6/7 — counter reset, stale exhaustion, window semantics | unchanged | Not reproduced |
| PROBE 9 — failed tool then productive work | `edited/streak=0 \| inspected/streak=1 \| inspected/streak=2 \| edited/streak=0` | Progress not lost |

## 4. The six required discriminators

| # | Cause | Verdict |
|---|---|---|
| 1 | Progress misclassification | **NOT REPRODUCED** |
| 2 | Missing progress delivery | **NOT REPRODUCED** |
| 3 | Incorrect counter reset | **NOT REPRODUCED** |
| 4 | Stale recovery exhaustion state | **NOT REPRODUCED** |
| 5 | Incorrect progress-window semantics | **NOT REPRODUCED** |
| 6 | Legitimate stagnation despite apparent physical mutations | **THE OPPOSITE DEFECT IS PRESENT** |

## 5. The repair that WAS made

**The demonstrated defective boundary:** the host classifier handles only
`task_work_ledger` and `run_commands`; a file mutation therefore fell to the
runtime's **structural, input-shape-only** fallback. A write that advanced
nothing was classified `edited` and **reset the stagnation streak**.

Three bounded parts, reusing incumbent mechanisms:

1. **TYPES** (`core/.../types.ts`): `ToolMutationFact`, `ToolOperationResult.mutation?`,
   `MutationFactReporter`.
2. **WRITER** (`executors/editor.ts`, `executors/apply-patch.ts`): each write
   path reports the **verified** pre/post content comparison it already had in
   hand, as **opaque SHA-256 digests** — never the content. The fact is
   computed **unconditionally**, independent of the optional telemetry channel.
3. **READER** (`execution-progress-classifier.ts`): the fact is read **by data
   shape**; a verified advance is `edited`, a write that advanced nothing is
   `inspected`. **Absence means "not established"**, never "unchanged".

The executors' **string return contract is unchanged** — the fact travels on
an **additive, separate** channel (the tool context the executor already
reads). This was a correction made during W3 after the first implementation
broke `apply-patch.test.ts:57` and `sdk-diff-edit-coordinator.ts:131`.

**Prohibitions respected:** stagnation protection is not disabled globally;
no threshold was increased; every successful command is not progress; every
mutation is not semantic progress; nothing is auto-resumed; no TWL, HEP, BCB
or completion-authority behaviour was touched.

## 6. Conservation matrix (11 cases, all passing)

`sdk/packages/core/src/extensions/tools/execution-stagnation-conservation.esfp02.test.ts`

C1 verified forward mutation · C2 no-op edit · C3 repeated identical
inspection · C4 diverse legitimate inspection · C5 failed tool then
productive work · C6 oscillating non-advancing mutations · C7 recovery
exhaustion without progress · C8 genuine progress during recovery · C9
repeated tool success without meaningful progress · C10 actual terminal stop ·
C11 run-scoped allowance never replenished.

## 7. Decision evidence closure (W4)

The incumbent diagnostic at the actual decision boundary
(`applyStopControl` → `observeRunAbortRequested`) already bound the **stop
decision identity** (`abortOrigin`, `stopAuthority`, `stopReason`). It bound
**none** of the stagnation decision facts.

Now bound, at the decision boundary, and attached **only** to a
terminal-authority stop: the **counters**, the **effective thresholds**, the
**last accepted progress classification**, the **progress reset/non-reset
reason**, the **recovery outcome**, and the **exhaustion reason**
(including *which* budget bound first). Exported through the **incumbent**
bounded telemetry and allowlist paths; **no new observability framework**.
Default-on but **state-semantically inert** when the policy is absent.

## 8. Verification observed

- 211 core tests across 13 suites — **PASS**
- 143 core tests (conservation + witness + executor/definition suites) — **PASS**
- 41 VS Code host-side diagnostic tests across 6 suites — **PASS**
- 46 agents-package tests across 7 suites — **PASS**
- 22 shared-package tests — **PASS**
- `tsc --noEmit`: **clean** in `core`, `shared` and `apps/vscode`
- `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` — **OK**

**Pre-existing failures, proven pre-existing by stash-verification** (the
same failure reproduces with this ACT's changes stashed): the
`stagnation-authority-semantics01` source-string assertion, and the
`abort-cause-retention` RED suite. Two further suites cannot run in this
environment (missing `@cline-internal/core` build artifact), unrelated to
this repair.

## 9. Remaining uncertainty

- The **historical** incident's per-round productivity verdicts and its
  recovery-injection accounting are **NOT** in the captured archive. The
  behavioural verdict here is established by the production-seam witness; the
  historical attribution is **not**, and was **not reconstructed**.
- The repair distinguishes "the write advanced the destination" from "the
  write changed nothing". It does **not** detect a trajectory that
  oscillates without converging when each individual write genuinely changes
  the content — that needs a cross-write history the single-write fact does
  not carry, and it is outside the demonstrated defective boundary.
- The W4 facts make a **future** decision diagnosable; they cannot make a
  **past** decision attributable when the archive holds no per-round verdicts.
