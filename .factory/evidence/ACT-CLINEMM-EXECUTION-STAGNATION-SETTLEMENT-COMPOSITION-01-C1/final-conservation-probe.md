# ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL CONSERVATION PROBE (ESSC-01)

**Terminal disposition:** `SETTLEMENT_COMPOSITION_SOURCE_QUALIFIED_LIVE_PENDING`
**Historical causality:** `CAPTURE_INSUFFICIENT`
**Delivery HEAD:** `bef38464a` — *ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01: distinguish semantic advancement from durable persistence*
**Resume anchor:** `293e8f0c9fc3d9e1c3560ca153e711e1ec5c9f20`

---

## 1. The qualification gap

The C1 repair (`f1426ed3a`) taught the host classifier that a COMMITTED ledger
effect of kind `persist_snapshot`, `yield_to_parent` or
`authorize_parent_completion` is meaningful progress
(`AUTHORITATIVE_LEDGER_EFFECT_KINDS`,
`sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts`).

That predicate is **EFFECT-KIND-ONLY**. It does not read the operation, the item
identity, or whether the committed transition advanced the OBLIGATION
SEMANTICALLY. Durable state mutation is not necessarily semantic advancement.

## 2. Effect semantics established by source inspection

`apps/vscode/elm/task-work-ledger/src/Transition.elm` commits `PersistSnapshot`
for EVERY committed transition, via `advance` (line 166). The transitions that
commit `PersistSnapshot` while changing NOTHING about what the task owes:

| Transition | Nature | Committed effect |
| --- | --- | --- |
| `selectItem` (line 789) | ownership / scheduling change | `PersistSnapshot` |
| `checkpointItem` (line 926) | metadata update | `PersistSnapshot` |
| `observeProgress` (line 870) | durable evidence-reference update | `PersistSnapshot` |
| `recordRound` (line 1127) | durable round charge | `PersistSnapshot` |
| `breakdown` (line 686) | scope change | `PersistSnapshot` |
| `yieldQuantum` (line 988) | quantum handoff | `YieldToParent` |

The transitions that DO advance the obligation settle an item:
`Verified` / `Attested` / `Withdrawn` (`Domain.elm`, `isDisposed`), and
`evaluateCompletion` (line 1686) emits `AuthorizeParentCompletion` only when
every mandatory obligation is settled.

## 3. The counterexample (reproduced at the real production seam)

**A committed `checkpoint` operation was classified `executed` although it
advanced nothing.**

- The kernel committed `checkpoint_item`; the predicted effect was
  `{"kind":"persist_snapshot","revision":11,"transitionId":"...:11:checkpoint_item"}`.
- The coordinating root stayed **OUTSTANDING** throughout.
- The production seam classified the round `executed`.

Reproduced by the new witness
`apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition03.essc01-final-nonproductive-mutation.test.ts`:

```
AssertionError: expected 'executed' to be 'inspected'
```

### What is real in the witness

The REAL `AgentRuntime` (@cline/agents), the REAL model-callable
`task_work_ledger` tool over the REAL compiled Elm kernel, the REAL production
coordinator and durable sidecar, the REAL host classifier
`createHostExecutionProgressClassifier()` (@cline/core), the REAL production
policy object `PRODUCTION_EXECUTION_STAGNATION_POLICY` (5 / 2 / 4) and the REAL
production terminal decision `decideExecutionStagnationTermination`
(@cline/shared).

The ONLY substituted boundaries are the MODEL TRANSPORT (a deterministic
scripted model) and the ledger's DURABLE location (a temp dir).

**Nothing about productivity is supplied by the witness.** Every round
classification and every counter is READ BACK from the production seam's own
terminal-authority observation.

## 4. The repair (minimal, at the incumbent authoritative boundary)

Semantic advancement is read from the LEDGER'S OWN SETTLEMENT STATE.

1. **`sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts`**
   — `ledgerCallCommittedAuthoritativeAdvance` no longer treats the effect kind
   alone as progress:
   - `authorize_parent_completion` remains an advance **by construction** (the
     kernel emits it only when every mandatory obligation is settled);
   - a committed `persist_snapshot` / `yield_to_parent` is an advance **only
     when the committed result's settlement counters STRICTLY INCREASE**.

   The counters are the ledger's EXISTING typed transition facts (`Domain.elm`,
   `verifiedCount` / `attestedCount`). The verdict no longer infers progress
   from a generic revision increment or from successful persistence. No new
   public protocol, state machine, recorder or policy subsystem was introduced.

2. **`apps/vscode/src/sdk/task-work-ledger/coordinator.ts`** — the coordinator
   owns the serialized commit chain and observes BOTH sides of the transition,
   so it captures the settlement state BEFORE the commit and reports it as
   `settlementBefore`.

3. **`apps/vscode/src/sdk/task-work-ledger/contracts.ts`** — the committed
   outcome carries `settlementBefore`.

4. **`apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts`** — the committed
   production tool result carries the before-state's bounded projection.

### The first repair attempt was WRONG and was corrected by execution

The first attempt narrowed the predicate to "settlement counters are NONZERO".
The executed probe DISPROVED it: a committed `checkpoint` result's projection
carries `attestedCount: 2` (the two PRE-EXISTING settled children), so a
nonzero count does not distinguish settlement advancement from persistence. The
strict-INCREASE test against the before-state is the discriminating fact. This
correction was made by execution, not by reasoning.

## 5. Conservation: nonproductive mutations do not reset the accounting

A long sequence of committed nonproductive mutations (alternating `checkpoint`
metadata updates and `select` ownership changes, 30 rounds) was driven through
the production seam.

**Observed:** every committed mutation was classified `inspected` — none was
progress. The production recovery-episode structure was observed directly:
the streak climbed 1→2→3→4, the runtime injected a corrective instruction and
reset the STREAK for the next episode, while the RUN-SCOPED allowance advanced
monotonically and was never replenished. The recovery exhaustion was reached
naturally and the production terminal decision terminated the run.

The streak reset at each episode boundary is the PRODUCTION recovery-episode
mechanism (`decideExecutionStagnation` / `applyExecutionStagnationDecision`),
NOT a consequence of the repair: `foldExecutionRound` resolves an episode only
on `edited` / `executed` / `awaiting`, and `applyExecutionStagnationDecision`
resets the streak when the next episode's corrective instruction is injected.

**No counter and no threshold is set by the witness.** Every number is read
back from the production seam.

## 6. Gates

| Gate | Result |
| --- | --- |
| Focused composition suites (`…composition01/02/03`) | **11/11 PASS** |
| Core classifier suites (5 files) | **47/47 PASS** |
| vscode typecheck (`tsc --noEmit`) | **clean for every changed file** |
| Pre-existing baseline failures | reproduced identically with the change stashed — **NOT caused by this work** |

### Pre-existing failures (explicitly disclosed, NOT repaired here)

- `sdk/packages/core`: `skill-trigger-evals01.swcm01.test.ts` (1),
  `bash.supervised.bash-startup-env.test.ts` (3) — reproduced identically with
  this change stashed.
- `apps/vscode/src/sdk/__tests__/` collection failures — environmental: the
  package `@cline-internal/core/runtime/host/local-runtime-host` cannot be
  resolved. Reproduced identically with this change stashed.
- `apps/vscode/src/sdk/task-work-ledger/resource-grant-evidence.ts(123,3)` —
  a pre-existing typecheck error in an untouched file.

## 7. Explicit disclosures (unchanged from the C1 delivery)

- The **invalid gate-summary binding** remains invalid and is disclosed, not
  repaired: the historical gate summary does not bind to the gate it claims.
- The **unavailable decisive stop telemetry** remains unavailable: the
  production stop reason could not be captured through the decisive channel.
- **Historical causality remains `CAPTURE_INSUFFICIENT`.** This probe
  establishes the classifier behaviour and its conservation at the real
  production seam; it does NOT establish the historical causal chain of the
  original incident.
- The terminal disposition is corrected to
  `SETTLEMENT_COMPOSITION_SOURCE_QUALIFIED_LIVE_PENDING`: the source is
  qualified, but the LIVE verification remains pending.

## 8. Scope discipline

No VSIX, no GUI dogfood, no paid inference, no new ACT, no extensive report.
This probe was NOT expanded into unrelated infrastructure repair.
