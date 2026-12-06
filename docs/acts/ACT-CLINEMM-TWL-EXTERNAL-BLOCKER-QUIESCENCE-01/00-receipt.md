# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — DELIVERY RECEIPT

**ACT:** ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01
**DISPOSITION:** `TWL_EXTERNAL_BLOCKER_QUIESCENCE_SOURCE_QUALIFIED_LIVE_PENDING`

```text
ENTRY_HEAD:   867d7682a878dd1e1afb1daaf7eb8490ddbd1a12
SUBJECT_HEAD: 879bffb9b24780de8fde94e9c279230f20aa2b4a  (the repair + witness commit)
DELIVERY_HEAD: 1f974ac504ab0b6b0542322ca7cf3eb11d9ca3a1  (adds this receipt; the
  operator's qualified source HEAD — the receipt changes no production source)
SOURCE_TREE:  7 files changed, 1774 insertions(+)
BRANCH:       main (upstream origin/main)
WORKING_TREE: clean — `git status --short` empty; `git stash list` empty

HISTORICAL_INCIDENT:  LIVE (operator report, 2026-12-06) —
  `Paused` + `Resume Task` after the agent requested operator approval but
  continued attempting work; visible rejection
  `twl_work_plane_admission_denied: no item owns the execution quantum, so
  "run_commands" was not admitted.`
HISTORICAL_RUNTIME:    4.1.26-d0ea5c701 (predates this HEAD; the incident
  archive bundle is ABSENT from the repository -> the historical intermediates
  are UNAVAILABLE_FROM_TRACE and are treated as reported claims only)
CURRENT_REPRODUCTION:  RED REPRODUCED at the real production seam.

PRODUCTION_SEAM:        apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts
  (composeTaskWorkLedgerBeforeModel -> hooks.beforeModel), composed onto
  AgentRuntime.prepareModelRequest's beforeModel loop
  (sdk/packages/agents/src/agent-runtime.ts:6664-6683)
CONTROLLED_STOP_PRODUCER: sdk/packages/agents/src/agent-runtime.ts:10790
  `AgentRuntime.applyStopControl` — ONE sink, SIX call sites
  (:2690 getCompletionGateHold, :5337 callBeforeRunHooks, :6670 prepareModelRequest,
   :7454 streamPreparedRequest, :9450 prepareToolExecution, :9935 executePreparedTool).
  The historical producer is NOT identifiable with certainty (UNAVAILABLE_FROM_TRACE).
  ESTABLISHED: the work-plane admission denial CANNOT be the producer —
  before-tool-admission.ts:225 returns {skip:true,reason} and deliberately never
  uses stop/applyStopControl.
CAUSAL_PREDICATE:      Nothing in production registers or observes an external
  operator decision as a scheduling input, AND the scheduling boundary does not
  consult runnable-work eligibility. composeTaskWorkLedgerBeforeModel computed
  exactly two model-visible contributions and consulted exactly ONE stop
  authority (the control-plane bound); it never consulted the EXISTING
  committed-state eligibility authority, so with the quantum OWNERLESS it
  contributed NOTHING and the request proceeded unmodified — the silent
  continuation.
NECESSITY_WITNESS:     TWLQ01-B (RED) vs TWLQ01-H (GREEN) — the two differ ONLY
  by the eligibility consultation at the beforeModel seam. Removing it restores
  the RED; adding it eliminates the RED. TWL admission remains enforced in
  BOTH arms (TWLQ01-A).

REPAIR:                The scheduling predicate.
PRODUCTION_DELTA:      NEW apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts
  (one pure decision function + one committed-state observation + the gate +
  the reason prefix); MODIFIED before-model-composition.ts (ONE block in the
  beforeModel hook; refusal consumed through the EXISTING
  AgentBeforeModelResult.stop authority).
CONFIGURATION_DELTA:   ONE new EXISTING-STYLE switch, DEFAULT OFF:
  `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE=1`
PROTOCOL_DELTA:        NONE. No protocol field, no public API, no new authority
  service, no provider-specific behaviour, no UI change, no diagnostics.

RED:      TWLQ01-B — beforeModel did NOT refuse the next request and carried no
          external-decision instruction (the request stayed schedulable).
GREEN:    TWLQ01-H — beforeModel returned stop:true with reason
          "twl_external_decision_quiescence"; the obligation stayed blocked;
          status NOT terminal; terminalReason null.
CONSERVATION: TWLQ01-I (default OFF -> byte-identical path), TWLQ01-J (an
          independently eligible obligation is preserved), TWLQ01-C (no
          fabricated completion), TWLQ01-E (eligible work preserved),
          TWLQ01-G (ownerless rounds are not charged).
ADVERSARIAL: TWLQ01-L (approval -> wait registration: no lost wakeup),
          TWLQ01-M (duplicate decision: exactly ONE effective consumption),
          TWLQ01-N (unrelated message does NOT satisfy the protected decision),
          TWLQ01-F (cancellation is not swallowed).

QUIESCENCE_MODEL_REQUESTS:     0 additional (the request is refused AT the
  model-request preparation seam; asserted at the boundary, not by a timeout)
QUIESCENCE_WORK_PROPOSALS:    0 new model-driven work proposals (ownerless
  proposals are denied by the real admission authority)
OWNERLESS_EXECUTIONS:          0 (the composed beforeTool returned skip:true and
  the underlying executor was never invoked)
QUIESCENCE_WORK_CHARGES:       0 (an ownerless round records
  {charged:false, reason:"no_active_item"}; the COMMITTED ledger revision is
  UNCHANGED)

OPERATOR_CONTINUATION:    Canonical — the operator's decision is handled through
  the EXISTING model-callable `resolve_blocker` path, the relevant blocker is
  resolved, the obligation becomes eligible, and the NEXT request is admitted
  again (TWLQ01-K). Nothing bypasses selection or allocation.
REFUSAL_SAFETY:          An unrelated prerequisite does NOT satisfy the
  protected decision (TWLQ01-N); the blocked obligation cannot be discharged
  at all (TWLQ01-C).
STALE_RESPONSE_SAFETY:   A stale/duplicate resolution grants no further
  authority: only the NAMED, RECORDED prerequisites are removed, and the
  committed revision does not advance (TWLQ01-M).
LOST_WAKEUP_SAFETY:      A decision that commits before the scheduling boundary
  is visible to it, and one that commits after it is handled by the canonical
  continuation — no polling, no second scheduling authority (TWLQ01-L/K).
GENUINE_ABORT_CONSERVATION:      `coordinator.cancel(...)` still commits and the
  ledger still becomes `terminal` while a decision is outstanding (TWLQ01-F);
  the refusal travels beforeModel and cannot swallow cancellation, provider
  errors, retry exhaustion or persistence failures.
BACKGROUND_CONTINUATION_CONSERVATION: the background-notification path is
  untouched; the predicate reads ONLY the committed ledger and never touches the
  background path.

CANONICAL_TYPECHECK: `bunx tsc --noEmit -p tsconfig.json` — ZERO diagnostics for
  all three ACT-owned files. The whole-project typecheck reports 3 PRE-EXISTING
  diagnostics ("twlAllocationProduction" is not assignable to HookId at
  allocation-shadow01.test.ts:367/:387 and hep-twl-allocation-shadow.ts:1170),
  proven IDENTICAL at the untouched HEAD.
OTHER_EXECUTABLE_GATES:
  - focused witness: 13/13 PASS
  - biome lint: 0 errors on the 3 ACT files; biome format: 0 errors
  - relevant suites PASS: blocker-recovery01 (6), completion-hold-dead-end01 (2),
    completion-hold-dead-end02 (4), completion-hold-dead-end03 (5),
    completion-control-loop01 (2), control-plane-bound.policy (4),
    control-plane-bound01-correction01 (5), cpb-conservation02 (2),
    failed-verification-ownership-recovery (10), fvor01.observation-identity (5),
    allocation-advisory01 (19), abort-origin-boundary-classification.aboc01 (2),
    abort-origin-export-boundary-carry.aboc01 (5)
  - WHOLE-SUITE REGRESSION GATE: with the repair 123 failed files / 381 failed
    tests / 7158 passed; BASELINE (ACT change stashed) 123 failed files /
    383 failed tests / 7156 passed. SAME 123 files fail in both runs and the
    repair run has TWO FEWER failing tests -> NO REGRESSION. The four suites in
    this ACT's subject area that fail were individually baselined as
    PRE-EXISTING (control-plane-bound01 8, progress-sensitive-renewal01 9,
    allocation-execution-coupling01 2, completion-hold-dead-end05.host-lifecycle 2).

P0: none.
P1: none outstanding. (Two were found and fixed during execution: the first
  container-eligibility attempt broke the incumbent control-plane-bound suite
  and was REVERTED, and the TWLQ01-N assertion was corrected to the kernel's
  real `unblockItem` semantics — the kernel removes only the NAMED blockers and
  keeps the item `Blocked` while any remain.)
P2: documentation residue in the ACT's own reports (the reverted first attempt
  and the corrected assertion are recorded, not hidden).

TEMPORARY_DIAGNOSTICS: NONE. No counter, field, event or log was added to
  production code; every observation is read from an EXISTING production
  authority.
PROTECTED_REPOSITORY_STATE: PRESERVED. No protected stash was popped at any
  point; the two baseline runs used a temporary `git stash push`/`pop` of ONLY
  the ACT's own composition change, and the stash list is EMPTY at delivery.
  The working tree is clean. The one unexpected tracked modification
  (.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md)
  was identified as a TEST-GENERATED side effect of
  darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts (a
  regenerated timestamp) and was restored with `git checkout --`; it is NOT part
  of this delivery.

SOURCE_QUALIFICATION: PASSED — RED reproduced, causality established, the
  bounded repair passed, conservation and adversarial qualification passed, the
  canonical gates passed, and the repository was delivered cleanly.
ARTIFACT_QUALIFICATION: NOT_EXECUTED
LIVE_QUALIFICATION: NOT_EXECUTED

REPOSITORY_DELIVERY: Commit `879bffb9b24780de8fde94e9c279230f20aa2b4a` on
  `main`. The commit carries the repair, the 13-test witness and the four ACT
  reports (recon / causality / repair / evidence). The working tree is clean
  and the stash list is empty. No unrelated change was incorporated.
```

---

## Operator handoff

The operator owns VSIX packaging, installation, provider/model selection, live
dogfood and the activation of experimental policies. **This ACT did not build or
install a VSIX and did not perform live dogfood.**

### Qualified source HEAD

```
879bffb9b24780de8fde94e9c279230f20aa2b4a   (branch main)
```

### Existing configuration selectors

| Selector | Value | Meaning |
|---|---|---|
| `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` | `1` | ENABLES the external-decision quiescence predicate (NEW; default OFF) |
| `CLINEMM_TASK_WORK_LEDGER` | `1` | the ledger is attached |
| `CLINEMM_TWL_SEMANTIC_ATTESTATION` | `1` | semantic attestation authority |
| `CLINEMM_TWL_WORK_PLANE_ADMISSION` | `1` | work-plane admission enforcement (the incident's visible denial) |
| `CLINEMM_TWL_CONTROL_PLANE_BOUND` | `1` | the control-plane bound (independent of this repair) |
| `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END` | `1` | the completion-hold dead end (independent of this repair) |

The incident-relevant configuration is the ENABLED set above. With
`CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` left OFF, the source behaves exactly
as it did before this ACT (asserted by TWLQ01-I).

### Expected live behaviour

With the predicate ENABLED:

1. The agent completes and attests the independently executable obligation.
2. The remaining required obligation is blocked on an operator decision.
3. The agent requests the operator's input.
4. The runtime becomes QUIESCENT: no further model inference is scheduled while
   the decision is outstanding and no independently authorized work is eligible.
5. No approval-polling commands appear — an ownerless work proposal is DENIED
   by the work-plane admission authority and the underlying executor is never
   invoked.
6. The operator supplies the decision; the existing authority mechanisms
   (`task_work_ledger` `resolve_blocker`) make the permitted work eligible.
7. Execution resumes through legitimate allocation.
8. Completion occurs only when the required obligations are satisfied.

With the predicate OFF: the incumbent behaviour is preserved exactly.

### Minimal reproduction scenario (for live dogfood)

A harmless task containing:

1. one independently executable obligation;
2. one obligation requiring a genuine operator decision;
3. a required authorization boundary before further work.

### Expected capture points

| Point | What to capture |
|---|---|
| A | the state after the external wait becomes authoritative (the ledger shows the remaining obligation `blocked` with the recorded prerequisite) |
| B | the state after an observation interval WITHOUT operator input (expect: no new model request, no ownerless execution, no admission-approved work) |
| C | the state after the operator response (expect: the prerequisite resolved, the obligation eligible, the next request admitted) |
| D | the final disposition (expect: completion only when the required obligations are satisfied) |

A finite observation interval is supporting live evidence, NOT proof of
indefinite quiescence — the source-level scheduling witness (TWLQ01-H) supplies
the stronger invariant.

The existing incident-export mechanism remains the capture path for a live
session (the consolidated flight recorder / abort-origin records); the stop
reason is now distinguishable as `twl_external_decision_quiescence:` versus a
genuine interruption.

### Known residual uncertainty

1. The historical `runtime_controlled_stop` PRODUCER cannot be identified with
   certainty: the origin has ONE sink with SIX possible causes, the historical
   runtime `4.1.26-d0ea5c701` predates this HEAD, and the incident archive
   bundle is absent from the repository (UNAVAILABLE_FROM_TRACE).
2. Whether the historical agent used a STRUCTURED approval request
   (`ask_followup_question`) or an ordinary PROSE request remains unresolved.
   The ACT forbids prose pattern matching as an authority mechanism, so the
   repair recognizes an external decision through the EXISTING blocked-obligation
   vocabulary only. A first-class external-operator-decision ledger concept
   would require protocol expansion and was NOT introduced.
3. The controlled stop's TERMINAL TRANSLATION into the `resumable` phase (UI
   `Paused` + `Resume Task`) was deliberately NOT changed: it is CORRECT for a
   genuine interruption and must be preserved. With the repair the two causes
   are separable by REASON, but no executed evidence established the phase
   projection itself to be defective, so no UI change was authorized (W3.8).
4. Restart durability is documented from the existing file-backed ledger
   architecture but was NOT executed as a witness in this ACT.
5. A deterministic scripted provider makes the source-level witnesses
   SYNTHETIC_REAL_PRODUCTION_SEAM — NOT live dogfood. A source-qualified repair
   does not prove the historical incident cannot recur in a live provider
   session.

### Reopen condition

Reopen this ACT if a live session shows ANY of:

- a model inference scheduled while an external decision is outstanding and no
  independently authorized work is eligible (the RED returning);
- an ownerless work proposal executed rather than denied (admission weakened);
- a genuine interruption misclassified as an external wait, or an external wait
  misclassified as a genuine interruption (the two stop causes no longer
  distinguishable by reason);
- an operator decision that does not resume legitimate work through the
  canonical path.

Reopen with the evidence of the session: the committed ledger snapshot, the
stop reason, the abort origin, and the model-request count around the wait.

---
