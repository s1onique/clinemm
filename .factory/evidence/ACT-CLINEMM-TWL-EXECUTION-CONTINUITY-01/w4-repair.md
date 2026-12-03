# W4 — Conditional bounded repair

**ACT:** `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01` (`TWL-EC-01`)
**W4 outcome: NO REPAIR AUTHORIZED. No production source was changed by this
ACT.**

## 4.1 The gate this ACT sets

W4 authorises implementation only when a specific execution-continuity defect is
reproduced, and only through the progression:

```
REAL incident → production seam → RED → causal discriminator → necessity → bounded repair → GREEN
```

Each stage, with the result this ACT actually obtained:

| Stage | Result |
|---|---|
| REAL incident | **MET** — the 2026-12-03 MiniMax incident, 209 invocations, 162,956 reported reasoning tokens, with its receipts, transcript and durable ledger all retained (W1). |
| Production seam | **MET** — quantum exhaustion (`Transition.elm/recordRound`), selection/re-selection (`ledger-tool.ts`), continuation (`session-host.ts`), prompt injection (`before-model-composition.ts` + `request-instruction.ts`), decomposition/checkpointing, knowledge retention (W2). |
| RED | **NOT REACHED** — see §4.2. |
| Causal discriminator | **MET** — H1–H6 tested against the incident and the seams (W3): H1 REFUTED, H2 supported as a seam fact but refuted as a cost driver, H3 supported as a mechanism, H4 SUPPORTED (primary), H5 PARTIAL, H6 SUPPORTED. |
| Necessity | **FAILS** — see §4.3. |
| Bounded repair | **NOT AUTHORIZED** | 
| GREEN | **NOT REACHED** | 

## 4.2 Why no RED was written

A RED test is the evidence that a **defect** exists at the seam. W3 produced
exactly **one** reproduced production defect — H3: when a scoped item carries
no `checkpoint` and no `nextAction`, the ACTIVE OBJECTIVE instruction renders

```
Next action: none recorded; inspect the item and establish the next concrete step.
```

at **every** round of that item's life, including immediately after a quantum
expiry and re-selection. The defect is reproduced by **direct execution of the
production renderer**, which is why the probe is preserved verbatim in §4.5.

A RED was nevertheless **not written**, for a substantive reason rather than a
procedural one: **the defect is a truthful projection, not a false statement.**
The three scoped children of the incident genuinely had no recorded next step —
the model never checkpointed them — so "none recorded" was **true** at every
re-selection. The host has no authority to state a next step the model never
recorded, and inventing one would be a fabricated continuation, which the ACT's
conservation list forbids in substance ("no new state owner", "verification and
settlement requirements" conserved).

The **real** defect is not in the renderer but in the **absence of an
incentive**: the model's established decisions are retained only if it
voluntarily calls `checkpoint`, and the incident shows it never did for the
items that carried the work. That is a **model-behaviour** observation
(H6/H4 territory), not a host-side execution-continuity defect, and the ACT
gives no authority to compel the model's checkpointing behaviour through a new
gate, planner or scheduler ("the host decides NOTHING").

A RED asserting the defect would therefore have asserted a *truthful* output to
be wrong, and the bounded repair that would satisfy it — injecting a
synthesised "you were here" state — would have required exactly the new state
owner this ACT forbids.

### 4.2.1 The verbatim production probe (T-G / T-H)

The renderer was executed **directly** — not read — against two snapshots of
the same scoped child at two different revisions. Probe source (deterministic,
offline, no provider request):

```ts
import { renderActiveObjectiveInstruction } from ".../task-work-ledger/request-instruction.ts"
const item = { itemId: "child", parentItemId: "root", title: "T child", state: "unfinished",
  dependencies: [], blockers: [], evidenceRefs: [], checkpoint: null, nextAction: null,
  verificationCondition: null, conditionId: "c1", /* …remaining fields… */ }
const snapshot = (child) => ({ status: { kind: "active" }, suspended: false, activeItemId: "child",
  parent: { objective: "ROOT OBJECTIVE", completionCondition: null }, items: [rootItem, child],
  quantum: { roundsUsed: 0, roundLimit: 8 } })
const A = renderActiveObjectiveInstruction({ snapshot: snapshot(item),   engineeringRevision: 51 })
const B = renderActiveObjectiveInstruction({ snapshot: snapshot(item),   engineeringRevision: 60 })
// A and B, compared line by line ignoring the mutation-token line
```

Observed output:

```
=== A (revision 51, quantum exhausted) ===
[TWL ACTIVE OBJECTIVE]
Active item: child - T child
Task goal (complete text: inspect complete:true): ROOT OBJECTIVE
Done when: no machine-checkable condition was authorized for this item; completion requires an evidence-backed attestation (undefined).
Next action: none recorded; inspect the item and establish the next concrete step.
Focus: work this item now. other is a different item and is NOT your current assignment; do not work it until this item is checkpointed, attested or blocked. A breakdown of this item is still permitted if it genuinely contains independent obligations.
Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends expectedRevision = the token below): checkpoint {operation, checkpointId, summary}; request_verification {operation}; attest_completion {operation, account, evidenceRefs}; report_blocker {operation, blockers}; select {operation, itemId:<other>}; inspect {operation, complete:true} -> untruncated goal and condition.
Mutation token: expectedRevision = 51 (the only revision to send).
=== B (revision 60, re-selected, same item) ===
[identical to A, except] Mutation token: expectedRevision = 60 (the only revision to send).
=== identical apart from the token line? ===
NORMALIZED EQUAL: true
mentions continuation/continue-from-checkpoint: false
```

And with a checkpoint on the item (T-H):

```
=== WITHOUT checkpoint ===
Active item: child - T child
Next action: none recorded; inspect the item and establish the next concrete step.
Focus: work this item now, and finish it before starting anything else. …

=== WITH checkpoint ===
Active item: child - T child
Next action: Extend the projection to the publication seam.
Focus: work this item now, and finish it before starting anything else. …
```

These three facts — (i) the instruction is token-identical across a
re-selection, (ii) it contains no continuation wording, (iii) it *does* carry
a retained next action when one exists — are the exact seam facts W2 §2.3.1 and
W3 (H2/H3) rest on.

## 4.3 Why necessity fails

Even granting the H3 mechanism, the W3 measurements show it cannot be the
cause of the incident's cost:

| Measurement | Value |
|---|---|
| Mean reported reasoning on a `select` turn | 509 |
| Mean on the turn **after** a select | 678 |
| Session mean | 876 |
| Cost of the 21 invocations opened by the re-selection at 43 | **2210** |
| Cost of the 21 invocations closed by it (22–42) | **60440** |
| Re-derivation markers per turn, after-select vs control | 5.38 vs 6.34 |
| File reads per ±2-turn window, around a select vs control | 9.19 vs 8.81 |

A defect that fires **precisely at the cheapest turns of the session** cannot
explain the expensive turns. The repair would target the wrong turns, so the
"necessity" precondition of W4 is not met, and W4's authorisation does not
open.

## 4.4 What is preserved, and what a successor should target

| Conserved item | Status |
|---|---|
| Quantum contract (`initialQuantumLimit = 8`) | **PRESERVED**, not increased |
| Selection requirement | **PRESERVED** — re-selection after expiry remains mandatory |
| TWL revision authority (one engineering token) | **PRESERVED** |
| Round charging | **PRESERVED** |
| Quantum exhaustion semantics (unfinished work returned to parent, never a verdict) | **PRESERVED** |
| Verification and settlement requirements | **PRESERVED** |
| Dependency constraints | **PRESERVED** |
| Checkpoint and restore behaviour | **PRESERVED** |
| User cancellation and intervention | **PRESERVED** |
| Qwen PCK / provider message compatibility | **PRESERVED** — no provider-message change |
| New state owner / synchronization effect / execution lifecycle | **NONE introduced** |

**Successor target (the finding this ACT actually produced):** the cost lives in
**reconnaissance and decision** turns on an unfamiliar, architecturally
constrained codebase (H4 + H6), and in **cross-item re-reading** (34 of 63
touched files revisited; 54 of 301 tool inputs repeated). A successor should
target *knowledge retention across work items* — how an established decision
reaches the next work item — and **not** the quantum, the selection cadence, or
a reasoning-token governor.
