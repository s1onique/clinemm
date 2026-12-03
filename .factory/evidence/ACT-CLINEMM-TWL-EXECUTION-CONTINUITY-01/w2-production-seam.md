# W2 — Production-seam reconnaissance of the execution-control boundary

**ACT:** `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01` (`TWL-EC-01`)
**Source:** the production implementation at ENTRY_HEAD
`a428f08263651296805407ba2b4cad22401f3758`, cross-checked against the
**incident-time** build (`2128a66ac`, and the checkpoint ref
`31c1b59a614464e8951fe3f48c8f05a29cb791a1`) — the two are **identical** in
every seam this ACT examines (verified by `git show` on each file).

## 2.1 The six production seams

| Seam | Production location | Behaviour |
|---|---|---|
| Quantum exhaustion | `apps/vscode/elm/task-work-ledger/src/Transition.elm` → `recordRound` | `roundsUsed = m.quantum.roundsUsed + 1`; `exhausted = roundsUsed >= m.quantum.roundLimit`; on exhaustion the item is returned to the parent as **unfinished**, `activeItemId = Nothing`, `quantum.roundsUsed` reset to 0, and the effect `YieldToParent "quantum_expired"` is emitted. Expiry is **never** a verdict (`QuantumExpiryAsCompletion` is refused). |
| Work-item selection / re-selection | `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` → `case "select"`; `coordinator.selectItem` | A `select` for an item that already owns the quantum is refused (`duplicate_active_execution`). A `select` for a **different** item while another owns it is composed as `yield_quantum` + `select` (a handoff). After a quantum expiry there is **no active owner**, so re-selecting the same item is the ordinary, expected path. |
| Execution continuation | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` → `ensureInitialSchedulingOwner` | After an ownerless boundary the host waits `TWL_SCHEDULING_GRACE_TURNS = 3` ordinary turns, then performs ONE runtime-owned continuation selection that advances the durable revision **without** advancing the model's mutation token. |
| Prompt injection at the boundary | `before-model-composition.ts` + `request-instruction.ts` | Two model-facing contributions, both **bounded appends at the end of the message list** (the cached prefix is untouched): the **SCHEDULING NOTICE** (at most once per committed transition) and the **ACTIVE OBJECTIVE instruction** (every ordinary round). |
| Decomposition / checkpointing | `ledger-tool.ts` → `case "propose_breakdown"`, `case "checkpoint"` | `propose_breakdown` creates scoped children (`maxBreakdownFanout = 12`); `checkpoint` records `{checkpointId, summary, evidenceRefs, nextAction}` on the item. |
| Knowledge retention across invocations | `request-instruction.ts` → `renderActiveObjectiveInstruction` | The retained knowledge is the item's **`checkpoint` / `nextAction`** plus its authorized condition. The instruction renders `nextAction` from `item.nextAction ?? item.checkpoint?.nextAction ?? null`. |

### 2.1.1 The quantum bound

`apps/vscode/elm/task-work-ledger/src/Domain.elm`:

```
initialQuantumLimit : Int
initialQuantumLimit =
    8
```

("Eight rounds is the R2 parity value; it is a **scheduling** bound here, not a
completion bound.")

## 2.2 Why the selection revisions repeatedly differ by nine — MEASURED

The ACT asks for the cause of the recurring `expectedRevision` delta of nine.
It is **not** an artefact of model behaviour; it is the **exact arithmetic of
the existing quantum contract**:

1. every chargeable round advances the **durable** revision by one
   (`advance "record_round"` → `model.revision + 1`);
2. the **engineering** token is re-based to the durable revision at each
   engineering commit (`if (advancesEngineering) this.engineeringRevision =
   candidate.revision`), so the token *absorbs* the accounting advances;
3. a re-selection after expiry is itself **one more** durable advance.

⇒ per quantum cycle the token moves **8 (rounds) + 1 (the select) = 9**.

Measured against the incident's durable ledger, every same-item re-selection
is separated by **exactly 8 charged rounds and an 8-turn gap**:

| Re-selection pair | expectedRevision | Δ | Charged rounds between | Turn gap |
|---|---:|---:|---:|---:|
| projection → projection | 23 → 33 | 10 (first cycle, includes the `propose_breakdown` commit) | — | 24 |
| projection → projection | 33 → 42 | **9** | **8** | 8 |
| projection → projection | 42 → 51 | **9** | **8** | 8 |
| publication → publication | 88 → 97 | **9** | **8** | 8 |
| publication → publication | 97 → 106 | **9** | **8** | 8 |
| publication → publication | 106 → 115 | **9** | **8** | 8 |
| publication → publication | 115 → 124 | **9** | **8** | 8 |
| publication → publication | 124 → 133 | **9** | **8** | 8 |
| qualification → qualification | 148 → 157 | **9** | **8** | 8 |
| qualification → qualification | 157 → 166 | **9** | **8** | 8 |

**Conclusion: the cadence of nine is REQUIRED by the existing quantum
contract.** It is the visible arithmetic of "8 chargeable rounds, then one
re-selection". It is **not** evidence of redundant selection, of duplicated
work, or of a defect. The quantum limit is therefore **preserved**, exactly as
W4 requires, and is **not** increased.

## 2.3 Do the six re-entry events produce distinct model-visible instructions?

The ACT enumerates six events. The production answer, at the actual injection
seam, is:

| # | Event | Distinct model-visible instruction? |
|---|---|---|
| 1 | Initial selection | **Yes** — the ACTIVE OBJECTIVE instruction appears for the first time (before it, `activeItemId === null` ⇒ no instruction). |
| 2 | Same-item continuation | **No new instruction** — the same instruction is re-rendered every round; the token does not move within a quantum (round charges do not advance the engineering token). |
| 3 | Re-selection after interruption | **Only the token line changes** — the mutation token advances; everything else is identical. |
| 4 | Re-selection after quantum exhaustion | **Yes, and uniquely so** — the SCHEDULING NOTICE is delivered exactly once for this transition (`quantum_expired`, "Active execution item: none … the same item may receive another quantum"), and it is then **consumed and never re-delivered**. The subsequent re-selection then advances the token as in #3. |
| 5 | Changed work-item contract | **Yes** — the item's title / authorized condition / next action change, so the rendered lines change. |
| 6 | Genuine work-item switch | **Yes** — the ACTIVE ITEM identity changes and the sibling identities change (`Focus: … <other> is NOT your current assignment`). |

### 2.3.1 The one continuity weakness this ACT can see (a seam fact, not yet a cost claim)

The ACTIVE OBJECTIVE instruction carries the item's retained knowledge through
exactly two fields: `item.nextAction` and `item.checkpoint`. **When an item
carries neither, the instruction renders:**

```
Next action: none recorded; inspect the item and establish the next concrete step.
```

That sentence is emitted **on every round of that item's life**, including
immediately after a quantum expiry and re-selection. In the incident, **all
three scoped children carried `checkpoint: null` and `nextAction: null`** (the
durable snapshot confirms it), so each of the 12 repeat selections re-presented
the item with **no retained next step**, and the instruction offered a
*fresh-planning* sentence at a *continuation* point.

**Verified by direct execution of the production renderer** (not by reading it):
rendering the production function with the same scoped-child snapshot at
revision 51 and at revision 60 yields **byte-identical instructions apart from
the mutation-token line**, and the rendered instruction contains **no**
continuation wording (no "continue", "resume", "carry", "prior"). The probe
output is preserved verbatim in `w4-repair.md`.

## 2.4 What the model actually receives, and what is persisted

The injection is a **request-local append**: the injected messages carry
`metadata.userRunSpan = 0` and `taskWorkLedgerActiveObjective` /
`taskWorkLedgerScheduling`, and they are appended to the *effective* request
message list at `beforeModel`.

Measured on the incident transcript: **0** persisted messages carry either
marker (458 messages inspected). Measured on **this** live session's
transcript: **0** persisted messages carry either marker (169 messages
inspected) — while the instruction **is** visibly present in the provider
input of the current turn.

⇒ **The TWL contributions do not accumulate in the persisted transcript**, and
they do not grow the context. They are re-stated per request. This is the
production behaviour that makes H5 (transcript repetition of *ledger*
instructions) inoperative as a cost driver.

## 2.5 The six seams against the ACT's conservation list

| Must conserve | Status at ENTRY_HEAD | Changed by this ACT? |
|---|---|---|
| TWL revision authority | one engineering token, `expectedRevision` validated against it; the durable counter is not model-facing | **no change** |
| Round charging | `recordRound` charges by exact round identity; replay is not a second charge | **no change** |
| Quantum exhaustion | returns unfinished work to the parent; never a verdict | **no change** |
| Verification and settlement requirements | unchanged | **no change** |
| Dependency constraints | unchanged (`unresolved_blockers` refusal) | **no change** |
| Checkpoint and restore behaviour | unchanged | **no change** |
| User cancellation and intervention | unchanged | **no change** |
| Qwen PCK / provider message compatibility | no provider-message change; the contributions are appends | **no change** |

**No new state owner, no synchronization effect and no execution lifecycle is
introduced by this ACT.**

