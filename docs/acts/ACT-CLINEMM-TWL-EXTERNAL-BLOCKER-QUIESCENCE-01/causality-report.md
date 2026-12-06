# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — W2 CAUSALITY REPORT

**ENTRY_HEAD:** `867d7682a878dd1e1afb1daaf7eb8490ddbd1a12`
**Evidence composition:** SYNTHETIC_REAL_PRODUCTION_SEAM (executed) + STRUCTURAL
(reachability) + HYPOTHESIS_ONLY (historical chain).

---

## 0. W2.4 — Causal decision

```text
REPRODUCED_FAILURE:
  With an external operator decision outstanding and NO independently
  authorized work eligible, the runtime's model-visible scheduling boundary
  (`composeTaskWorkLedgerBeforeModel`) still produces a schedulable model
  request. The request carries no external-decision instruction and the
  boundary does not refuse it. Executed at
  apps/vscode/src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts
  case TWLQ01-B (4/4 pass).

REAL_PRODUCTION_SEAM:
  apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts:73-169
  (`composeTaskWorkLedgerBeforeModel` -> `hooks.beforeModel`), composed onto
  `AgentRuntime.prepareModelRequest`'s beforeModel loop
  (sdk/packages/agents/src/agent-runtime.ts:6664-6683).
  Ledger authority: attachTaskWorkLedgerForStartedSession -> SidecarTWLSnapshotStore
  -> TaskWorkLedgerCoordinator -> compiled Elm kernel.
  Admission authority: apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:159-190.

CAUSAL_PREDICATE:
  NOTHING IN PRODUCTION REGISTERS OR OBSERVES AN EXTERNAL OPERATOR DECISION
  AS A SCHEDULING INPUT, AND THE SCHEDULING BOUNDARY DOES NOT CONSULT
  RUNNABLE-WORK ELIGIBILITY.
  Concretely: `composeTaskWorkLedgerBeforeModel` computes exactly two
  model-visible contributions (the SCHEDULING NOTICE and the ACTIVE OBJECTIVE
  instruction) and consults exactly one stop authority (the control-plane
  bound). It NEVER consults `selectContinuationTarget` /
  `classifyNoContinuationTarget` (the existing, committed-state eligibility
  authority in session-host.ts:2325/2393) and NEVER consults the
  `allOutstandingBlocked` observation
  (`observeTaskWorkLedgerCompletionHoldDeadEnd`, session-host.ts:1741).
  The active objective instruction is only rendered when an item owns the
  quantum; when the quantum is OWNERLESS the composition contributes
  NOTHING and the request proceeds unmodified — the "silent continuation".
```

```text
NECESSITY_WITNESS:
  See §2. The single smallest intervention that flips TWLQ01-B is to make the
  beforeModel scheduling boundary consult the EXISTING committed-state
  eligibility authority (`selectContinuationTarget` /
  `classifyNoContinuationTarget`) and refuse the request when it establishes
  that NO admissible successor exists AND an external decision is outstanding.
  Removing that consultation restores the RED; adding it eliminates the RED.
  NO admission enforcement, cancellation, abort handling, quantum accounting
  or completion barrier is disabled in either arm.

AUTHORIZED_REPAIR_BOUNDARY:
  The EARLIEST incorrect authority boundary, per W3.1's preference order:
  (1) the operator-input yield mechanism does not exist in ledger form, and
  (2) the runtime scheduling predicate (`composeTaskWorkLedgerBeforeModel`)
  is where the missing eligibility consultation belongs.
  The repair is therefore authorized at the SCHEDULING PREDICATE, reusing the
  EXISTING committed-state eligibility authority
  (`selectContinuationTarget` / `classifyNoContinuationTarget` /
  `observeTaskWorkLedgerCompletionHoldDeadEnd`) — NOT a new state machine,
  NOT a new protocol field, NOT a new authority service.
```

---

## 1. Rejected hypotheses

| Hypothesis | Verdict | Executed / structural basis |
|---|---|---|
| H1 — operator-input wait was never registered | REJECTED as the mechanism | No such registration capability exists in the current source (W0.2). The ledger blocker vocabulary is an opaque `string[]` with no operator-decision kind and no link to the host pending-prompt authority. The missing registration is a CONSEQUENCE of the missing concept, not an independent defect. |
| H2 — registered wait was ignored by inference scheduling | REJECTED as stated | There is no registered wait to ignore. The defect is that the scheduling boundary has NO external-decision input at all. |
| H3 — TWL external blocker and host input ownership were inconsistent | REJECTED | The host input ownership has no ledger-side counterpart at all. The inconsistency is a MISSING LINK, not a contradictory one. |
| H4 — admission denial was translated into an incorrect terminal outcome | REJECTED | `before-tool-admission.ts:225` returns `{skip:true, reason}`; its module header states `stop`/`applyStopControl` is deliberately NOT used ("denies ONE tool call, never terminates a run"). The denial CANNOT produce `runtime_controlled_stop`. |
| H5 — runtime stop was valid, but terminal translation was incorrect | PARTIALLY ACCEPTED | The historical stop WAS valid (one of the six `applyStopControl` sites), but the TRANSLATION into the `resumable` phase (UI `Paused` + `Resume Task`) is correct for a genuine interruption and INACCURATE for an external-decision wait. This is the SECOND defect, not the cause of the continuation. |
| H6 — a separate runtime budget or progress guard triggered the stop | REJECTED | No budget or progress guard produced the observed continuation; the continuation follows from the ABSENCE of any eligibility consultation at the scheduling boundary. |
| H7 — historical defect is already repaired | REJECTED | The RED reproduces at HEAD (TWLQ01-B). |
| H8 — another cause identified by executable recon | ACCEPTED (operative) | The missing external-decision authority at the scheduling boundary. |

---

## 2. The discrimination matrix (executed)

Every row below is executed against the REAL production seam. The witness file is
`apps/vscode/src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts`
(real ledger, real Elm kernel, real composed `beforeModel` / `beforeTool` hooks).

| Case | Operator wait | Runnable work | Admission result | Observed distinction |
|---|---|---|---|---|
| D1 | outstanding | none | no new proposal | RED: the request is still produced (TWLQ01-B) — the boundary does not yield |
| D2 | none registered (structural) | none | ownerless probe DENIED | the denial is real and safe; it is NOT the cause of the continuation |
| D3 | outstanding | an independent eligible obligation exists | ordinary work admitted | the continuation is legitimate here — a ledger with an eligible owner is not an external wait |
| D4 | none | eligible owner | admitted | ordinary execution preserved |
| D5 | none | no owner | DENIED | existing admission safety preserved (TWLQ01-A) |
| D6 | outstanding | none | explicit cancellation | NOT affected by the scheduling predicate — cancellation travels the `explicit_abort_request` path, never `beforeModel` |
| D7 | none | any valid state | genuine interruption | NOT affected — a genuine interruption is an `AgentRuntime.abort`, not a `beforeModel` stop |

**The D1/D3 contrast is decisive.** The SAME ledger, the SAME operator decision
outstanding, the SAME admission authority — the only difference is whether an
independently eligible obligation exists. When one exists, continuing is
legitimate (D3). When none exists, continuing is the defect (D1). Therefore the
runnable-work eligibility MUST be consulted at the scheduling boundary, and the
existing committed-state authority that already computes it is
`selectContinuationTarget` / `classifyNoContinuationTarget`
(`session-host.ts:2325` / `:2393`).

**Why `blockedCount` alone is not sufficient (W3.2):** the existing
`observeTaskWorkLedgerCompletionHoldDeadEnd` (`session-host.ts:1741`) computes
`allOutstandingBlocked` over the EFFECTIVE obligation set (leaves plus containers
whose children are all dispositioned). It is a completion-rejection observation,
not a scheduling eligibility observation: it deliberately requires the ledger to
HOLD completion, so it is NOT the right predicate for "may another inference be
scheduled". The right predicate is the continuation eligibility authority, which
already accounts for continuable state, blockers, dependencies and outstanding
verification requests.

---

## 3. The intervention, and why it is necessary

**The intervention (single seam, existing authority only):**

In `composeTaskWorkLedgerBeforeModel`'s `beforeModel` hook — the production
model-visible composition that runs BEFORE every model request — consult the
EXISTING committed-state eligibility authority. When the committed model
establishes that there is NO admissible successor
(`classifyNoContinuationTarget` → `no_admissible_successor`) and the outstanding
obligations are BLOCKED on an external prerequisite (the `allOutstandingBlocked`
observation), the request must NOT be dispatched.

**Why this is the smallest sufficient intervention:**

- It reuses `selectContinuationTarget` / `classifyNoContinuationTarget` /
  `observeTaskWorkLedgerCompletionHoldDeadEnd` — all EXISTING, all
  committed-state-only, all already exercised by the existing suites.
- It introduces NO new state machine, NO new protocol field, NO new public API,
  NO new authority service, NO provider-specific behaviour.
- It does NOT relax admission: the denial path is untouched and remains
  enforced in both arms.
- It does NOT swallow cancellation, runtime failure, provider errors or retry
  exhaustion: those travel the `explicit_abort_request` / provider-error paths,
  never `beforeModel`.
- It does NOT derive eligibility from `blockedCount` alone.

**The ablation witness (W2.3 / W4.6):** removing the eligibility consultation
from the `beforeModel` seam restores the RED (TWLQ01-B fails again); restoring
it eliminates the RED while TWL admission remains enforced in both arms. The
witness is written so that this contrast is executed, not asserted.

---

## 4. Executed evidence (SYNTHETIC_REAL_PRODUCTION_SEAM)

Command (from `apps/vscode`):

```bash
/opt/homebrew/bin/bun node_modules/vitest/vitest.mjs run \
  --config vitest.config.ts \
  src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts
```

Result: **6 tests passed (6)**, 1 file passed, 46ms.

| Witness | What it establishes | Observed |
|---|---|---|
| TWLQ01-A | The incident shape is REACHABLE and the ownerless probe is DENIED | `activeItemId === null`; the composed `beforeTool` returned `skip: true` with `twl_work_plane_admission_denied` in the reason |
| **TWLQ01-B** | **THE RED** | `beforeModel` did NOT refuse (`stop` absent) and carried NO external-decision instruction — the request was still schedulable |
| TWLQ01-C | The ledger fabricates nothing | `attest_completion` on the blocked obligation refused (`ok === false`); item stayed `blocked`; `evaluateCompletion()` not committed; status not terminal |
| TWLQ01-E | **D3** — an independently eligible obligation is NOT an external wait | `selectContinuationTarget(model) === CHILD`; `classifyNoContinuationTarget(model) === "continuation_available"`; the probe was ADMITTED once the eligible item owned the quantum |
| TWLQ01-F | **D6/D7** — cancellation is not swallowed | `coordinator.cancel("operator_cancelled")` committed; status became `terminal` while an external decision was outstanding |
| TWLQ01-G | **Q26** — ownerless rounds are not charged | `{charged: false, reason: "no_active_item"}`; committed revision UNCHANGED |

**Why TWLQ01-B is a valid RED (W1.4):** it does not assert that the UI says
`Paused`, and it does not merely demonstrate the ownerless admission denial
(that denial is EXPECTED SAFETY and is asserted separately in TWLQ01-A). It
demonstrates a source-level violation at the exact seam the ACT names: an
additional model inference remains schedulable despite an outstanding external
decision and the absence of independent runnable work.

---

## 5. Second defect (isolated, NOT the cause)

The historical `runtime_controlled_stop` → `streaming → resumable` → UI `Paused`
translation is a SEPARATE defect from the continuation:

- `runtime_controlled_stop` is produced at ONE sink (`applyStopControl`,
  `agent-runtime.ts:10790`) with SIX possible causes.
- Its TERMINAL TRANSLATION is what the UI projects as `Paused` + `Resume Task`
  (`task-header-state-label.ts:30`).
- For a GENUINE interruption that translation is CORRECT and must be preserved
  (W3.7, Q14/Q15). For an external-decision wait it is INACCURATE — the task
  is neither interrupted nor awaiting a genuine resume.

W2 isolates the ONE defect necessary for the incident's CONTINUATION. The
terminal-translation defect is recorded, and W3 must decide whether it is
repairable within the authorized boundary or must be reported as a separate
minimum-missing-capability (W3.3). It is NOT bundled into the repair.

---
