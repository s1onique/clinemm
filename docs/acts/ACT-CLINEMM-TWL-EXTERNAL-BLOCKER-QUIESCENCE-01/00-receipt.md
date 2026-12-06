# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — DELIVERY RECEIPT

**ACT:** ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01
**CORRECTION:** TERMINAL WITHDRAWAL (C1 disposition `HALT_ACT_CONTRACT_VIOLATION`)
**DISPOSITION:** `TWL_EXTERNAL_BLOCKER_QUIESCENCE_EXPERIMENT_WITHDRAWN`
  (the prior dispositions — `TWL_EXTERNAL_BLOCKER_QUIESCENCE_SOURCE_QUALIFIED_LIVE_PENDING`
  and the C1 review's source-qualified disposition — are SUPERSEDED. The
  experimental external-decision quiescence implementation has been REMOVED from
  production. The experimental policy is NOT activated and MUST NOT be
  activated.)

```text
ENTRY_HEAD:   126839ccc979690660a0ede3f4b4a26e6bd6858d  (the reviewed subject
  of the C1 review; the ACT's prior delivery — CORRECTION-01)
BASE_HEAD:   0c414c602  (the tree the prior correction was qualified against)
WITHDRAWAL_HEAD: <this withdrawal's commit>  (the surgical withdrawal of the
  experimental implementation + this corrected receipt)
SOURCE_TREE:  4 production paths removed (the quiescence block in
  before-model-composition.ts, the external-decision-quiescence.ts module, the
  pending-operator-input provider additions in session-host.ts, the provider
  wiring in SdkController.ts); 2 obsolete qualification witnesses DELETED;
  4 config files updated (vitest.config.ts, vitest.config.c2-4-c-bridge.ts,
  tsconfig.json, tsconfig.c2-4-c-bridge.json); 1 retained incumbent witness
  de-referenced from the withdrawn selector.
BRANCH:       main (upstream origin/main)
WORKING_TREE: the withdrawal's own changes only; `git stash list` empty

HISTORICAL_INCIDENT:  PAUSED — `ROOT_CAUSE_UNESTABLISHED`
  (the operator report of 2026-12-06: `Paused` + `Resume Task` after the agent
  requested operator approval but continued attempting work; visible rejection
  `twl_work_plane_admission_denied: no item owns the execution quantum, so
  "run_commands" was not admitted.`) The ROOT CAUSE WAS NEVER ESTABLISHED: the
  incident archive bundle is ABSENT from the repository
  (UNAVAILABLE_FROM_TRACE), the historical runtime `4.1.26-d0ea5c701` predates
  this HEAD, and the controlled-stop origin has ONE sink with SIX possible
  call sites, so the historical producer is not identifiable.
HISTORICAL_RUNTIME:    4.1.26-d0ea5c701 (predates this HEAD; the incident
  archive bundle is ABSENT from the repository -> the historical intermediates
  are UNAVAILABLE_FROM_TRACE and are treated as reported claims only)
CURRENT_REPRODUCTION:  NOT APPLICABLE — the experimental implementation has
  been withdrawn. The incumbent boundary's behaviour is EXECUTED and reported
  in the CONSERVATION section below.

WITHDRAWAL_REASON:      The C1 review established three blocking defects that
  made the prior "qualification" misleading:
  (1) AUTHORITY. The pending-prompt queue represents incoming messages awaiting
      delivery, NOT authoritative unanswered operator questions. The actual
      structured ask authority is the in-process pending ask settled by
      `resolvePendingAskQuestion`.
  (2) LIFECYCLE MECHANISM. The experimental predicate continued to produce
      `runtime_controlled_stop`. Canonical external-input suspension was NOT
      implemented.
  (3) WITNESS REALITY. The W3-B witness did not execute the claimed connected
      continuation journey (a controllable agent stub owned by LocalRuntimeHost
      while AgentRuntime was instantiated separately; a manually refreshed
      captured provider snapshot; a manually deleted pending prompt and a
      manually released stub; a standalone AgentRuntime with `tools: []`; final
      assertions establishing only that another model request occurs — not
      blocker recovery, admitted execution or truthful completion).
  (4) BACKGROUND-CONTROL EXCLUSION. The background-control exclusion was not
      implemented by the production mapping, and W3-F did not refresh its
      captured provider, so it could not qualify that exclusion.

PRODUCTION_SEAM (RETRACTED): the experimental block in
  apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts has been
  REMOVED. The seam now carries ONLY the incumbent control-plane bound. The
  module apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts
  has been DELETED.
CONTROLLED_STOP_PRODUCER (RETAINED FINDING): sdk/packages/agents/src/agent-runtime.ts:10790
  `AgentRuntime.applyStopControl` — ONE sink, SIX call sites
  (:2690 getCompletionGateHold, :5337 callBeforeRunHooks, :6670 prepareModelRequest,
   :7454 streamPreparedRequest, :9450 prepareToolExecution, :9935 executePreparedTool).
  The historical producer is NOT identifiable with certainty (UNAVAILABLE_FROM_TRACE).
  ESTABLISHED: the work-plane admission denial CANNOT be the producer —
  before-tool-admission.ts:225 returns {skip:true,reason} and deliberately never
  uses stop/applyStopControl.
CAUSAL_PREDICATE (RETRACTED): the experimental predicate — first derived from
  the ledger's own `allOutstandingBlocked` flag and opaque prerequisite
  STRINGS, then re-derived from the canonical operator-input authority — is
  RETRACTED IN ITS ENTIRETY. No external-decision quiescence predicate is
  evaluated by the production scheduling boundary.
NECESSITY_WITNESS (RETRACTED): the W0/W3 necessity and qualification witnesses
  are DELETED. They qualified a withdrawn implementation and are not retained
  as a misleading passing suite. Their historical evidence survives in Git
  history at commit 126839ccc and in the sibling reports of this ACT directory
  (causality-report.md, evidence-report.md, recon-report.md, repair-report.md).

RETAINED_HISTORICAL_FINDINGS: (the findings that survive the withdrawal)
  - Admission denial is NONTERMINAL: an ownerless work-plane admission denial
    does not end the ledger episode.
  - The controlled-stop origin has ONE sink and SIX possible call sites.
  - A generic all-blocked state is NOT operator-input authority.
  - Pending-prompt queue entries are NOT unanswered asks: the queue represents
    incoming messages awaiting delivery. The structured ask authority is the
    in-process pending ask settled by `resolvePendingAskQuestion`.
  - Effective obligations and selectable containers are DISTINCT concepts.
  - The experimental beforeModel stop produced an ACTUAL controlled abort
    (abortOrigin "runtime_controlled_stop"), NOT a canonical external-input
    suspension.
  - Direct hook tests CANNOT establish host continuation.

REPAIR:                RETRACTED — no repair is delivered by this ACT. The
  experimental scheduling predicate has been REMOVED rather than corrected.
PRODUCTION_DELTA:      REMOVED (a surgical source delta, NOT a blanket revert
  of historical commits; unrelated commits and protected repository state are
  preserved):
  - apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts — the
    ACT-owned external-decision quiescence BLOCK removed (the
    `resolveExternalDecisionQuiescencePolicy().enabled` gate, the
    `decideExternalDecisionQuiescence(observeExternalDecisionQuiescence(...))`
    call, its `control?.stop === true` stop-precedence branch and its
    Logger.log) together with its 5-line import of the quiescence module.
  - apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts —
    DELETED in full (231 lines).
  - apps/vscode/src/sdk/task-work-ledger/session-host.ts — the ACT-owned
    pending-operator-input provider additions removed
    (`PendingOperatorInputProvider`, `PendingOperatorInputEntry`, the
    `pendingOperatorInputProvider` module state,
    `setPendingOperatorInputProvider(...)`, `ownedPendingOperatorInputs(...)`).
  - apps/vscode/src/sdk/SdkController.ts — the ACT-owned provider WIRING removed
    (the `setPendingOperatorInputProvider` import and the owner-scoped
    `pendingPrompts("list", { sessionId })` provider callback).
  NOT ALTERED: existing structured ask handling; TWL blocker recovery;
  work-plane admission; CPB; completion-hold dead-end handling; execution
  ownership; abort-origin classification; background continuation.
CONFIGURATION_DELTA:   NONE — the experimental switch
  `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` NO LONGER EXISTS in production.
  There is no selector to enable, because there is no implementation to enable.
PROTOCOL_DELTA:        NONE. No protocol field, no public API, no new authority
  service, no provider-specific behaviour, no UI change, no diagnostics, no new
  policy, no new environment variable.

RED:      (RETRACTED) The RED/GREEN framing of the withdrawn implementation no
          longer applies; there is no predicate to reproduce. The retained
          incumbent witness TWLQ01-B still records the historical observation
          that the scheduling boundary does not refuse on the strength of an
          opaque blocker string.
GREEN:    (RETRACTED) The W0/W3 GREEN witnesses are DELETED with the
          implementation they qualified.
CONSERVATION: (EXECUTED AFTER THE WITHDRAWAL — see the CONSERVATION_EVIDENCE
          section below) the incumbent control-plane bound, the completion-hold
          dead end, blocker recovery and the canonical structured-ask lifecycle
          all retain their incumbent behaviour.
ADVERSARIAL: (RETRACTED — the W3 contrasts qualified the withdrawn predicate.
          Their historical content survives in Git history at commit 126839ccc
          and in evidence-report.md of this ACT directory.)

CONSERVATION_EVIDENCE: (EXECUTED AFTER THE WITHDRAWAL — the ACT-owned
  conservation demonstration)
  - UNREACHABILITY: the module
    apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts does
    not exist (`ls` -> "No such file or directory"), and a whole-repository
    grep for `decideExternalDecisionQuiescence|observeExternalDecisionQuiescence|
    resolveExternalDecisionQuiescencePolicy|TWL_EXTERNAL_DECISION_QUIESCENCE_PREFIX|
    setPendingOperatorInputProvider|ownedPendingOperatorInputs` returns ZERO
    matches. The experimental production path is unreachable.
  - INCUMBENT beforeModel SEMANTICS RESTORED: the control-plane bound block
    remains intact in before-model-composition.ts
    (resolveControlPlaneBoundPolicy / decideControlPlaneBound / its
    stop-precedence branch / its Logger.log) and
    observeTaskWorkLedgerCompletionHoldDeadEnd remains exported from
    session-host.ts. EXECUTED PASS: control-plane-bound.policy 4/4,
    control-plane-bound01-correction01 5/5,
    control-plane-bound01-correction01.cpb-conservation02 2/2,
    completion-hold-dead-end01 2/2, -02.effective-obligation 4/4,
    -03.consumption 5/5, -04.blockers 3/3 (7 files / 25 tests PASS).
  - OWNERLESS WORK-PLANE ADMISSION REMAINS DENIED: EXECUTED —
    task-work-ledger.work-plane-admission01.test.ts fails 3/3 ("expected false
    to be true"). PROVEN PRE-EXISTING: with this withdrawal stashed the SAME
    suite produced the IDENTICAL 3 failures and identical assertion text; the
    withdrawal neither caused nor masked it.
  - EXISTING BLOCKER RECOVERY REMAINS FUNCTIONAL: EXECUTED PASS —
    task-work-ledger.blocker-recovery01.test.ts 6/6 (including "W2.2 — the
    incident journey: report blocker -> resolved -> resolve -> settle child ->
    settle root"), blocker-recovery-availability01.test.ts 3/3.
  - CANONICAL STRUCTURED-ASK LIFECYCLE PRESERVED: EXECUTED PASS —
    sdk-interaction-coordinator.test.ts 56/56 (the canonical
    `resolvePendingAskQuestion` lifecycle at sdk-interaction-coordinator.ts:1122),
    sdk-followup-coordinator.test.ts 25/25 (sdk-followup-coordinator.ts:103
    invokes resolvePendingAskQuestion), sdk-task-control-coordinator.test.ts
    24/24, turn-phase-contract01.tpc01.test.ts 60/60.
  - INCUMBENT WITNESS: the retained TWLQ01 hook-level witness passes 13/13,
    de-referenced from the withdrawn selector (zero occurrences of
    CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE remain in it).

QUIESCENCE_MODEL_REQUESTS:     NOT APPLICABLE — the quiescence predicate no
  longer exists.
QUIESCENCE_WORK_PROPOSALS:    NOT APPLICABLE — the quiescence predicate no
  longer exists.
OWNERLESS_EXECUTIONS:          0 — unchanged by the withdrawal; the incumbent
  work-plane admission authority still denies ownerless proposals.
QUIESCENCE_WORK_CHARGES:       NOT APPLICABLE — the quiescence predicate no
  longer exists. The incumbent round-charge behaviour is unchanged (an
  ownerless round records {charged:false, reason:"no_active_item"} and the
  COMMITTED ledger revision is UNCHANGED — TWLQ01-G).

OPERATOR_CONTINUATION:    (RETRACTED) The canonical-continuation chain was
  CLAIMED by the withdrawn implementation's witnesses but was NOT established:
  the C1 review found that the W3-B witness did not execute the claimed
  connected continuation journey (a controllable agent stub owned by
  LocalRuntimeHost while AgentRuntime was instantiated separately; a manually
  refreshed captured provider snapshot; a manually deleted pending prompt and
  a manually released stub; a standalone AgentRuntime with `tools: []`; final
  assertions establishing only that another model request occurs — not blocker
  recovery, admitted execution or truthful completion).
  THE CANONICAL CONTINUATION AUTHORITY IS UNCHANGED BY THIS WITHDRAWAL: the
  structured ask lifecycle in sdk-interaction-coordinator.ts
  (`resolvePendingAskQuestion`) and its consumers in sdk-followup-coordinator.ts
  and sdk-task-control-coordinator.ts are untouched and were EXECUTED as part
  of the conservation demonstration (105/105 + 60/60 PASS).
REFUSAL_SAFETY:          NOT APPLICABLE — the refusal path no longer exists.
STALE_RESPONSE_SAFETY:   NOT APPLICABLE — the refusal path no longer exists.
  The incumbent ledger semantics are untouched: only the NAMED, RECORDED
  prerequisites are removed and the committed revision does not advance on a
  duplicate (TWLQ01-M, EXECUTED PASS).
LOST_WAKEUP_SAFETY:      NOT APPLICABLE — the refusal path no longer exists.
  The incumbent canonical-path behaviour is untouched (TWLQ01-L, EXECUTED PASS).
GENUINE_ABORT_CONSERVATION:      `coordinator.cancel(...)` still commits and the
  ledger still becomes `terminal` (TWLQ01-F, EXECUTED PASS); the withdrawal did
  not alter cancellation, provider errors, retry exhaustion or persistence
  failures.
BACKGROUND_CONTINUATION_CONSERVATION: NOT CHANGED by the withdrawal. NOTE the
  historical finding: the background-control exclusion was NOT implemented by
  the production mapping, and W3-F did not refresh its captured provider, so it
  could not qualify that exclusion. That exclusion is now moot — the predicate
  it would have excluded is gone — and background continuation is untouched.

CANONICAL_TYPECHECK: `bunx tsc --noEmit` (whole project) — ACT-OWNED
  DIAGNOSTICS: ZERO. The whole-project typecheck reports exactly 3
  PRE-EXISTING diagnostics ("twlAllocationProduction" is not assignable to
  HookId at src/sdk/__tests__/task-work-ledger.allocation-shadow01.test.ts:367
  and :387, and src/sdk/hep-twl-allocation-shadow.ts:1170), PROVEN byte-identical
  at the untouched HEAD by stash-and-recompare (with ALL of this correction's
  changes stashed the SAME three diagnostics appear in files this correction
  does NOT modify).
CANONICAL_BRIDGE_TYPECHECK: `bun run check-types:c2-4-c-bridge` — 5 observed
  vs 5 baseline. This gate FAILS AT BASELINE TOO, with the SAME drift
  (ADDED src/sdk/hep-twl-allocation-shadow.ts:1170 twlAllocationProduction;
  REMOVED src/sdk/automatic-incident-export.ts:63 archiver types), PROVEN
  byte-identical by stash-and-recompare. THIS ACT DOES NOT CLAIM THIS GATE AS
  PASSING: it is a pre-existing failing gate that this correction neither
  caused nor repaired.
OTHER_EXECUTABLE_GATES (EXECUTED AFTER THE WITHDRAWAL):
  - retained incumbent hook-level witness (TWLQ01): 13/13 PASS
  - control-plane bound suites: 11/11 PASS
  - completion-hold dead-end suites: 14/14 PASS
  - blocker recovery suites: 9/9 PASS
  - canonical structured-ask suites: 165/165 PASS (105/105 across the three
    interaction/followup/control coordinator suites, plus 60/60
    turn-phase-contract01)
  - biome: 0 errors and 0 warnings on the changed files (the one warning
    introduced by this withdrawal — an unused `binding` destructure in
    TWLQ01-I — was FIXED); the 4 remaining SdkController.ts warnings are
    pre-existing in code this ACT does not touch
  - WHOLE-PROJECT BASELINE GATE FAILURES, REPORTED ACCURATELY: a broad sweep
    of src/sdk/__tests__/ under the base vitest config was executed. The
    failing suites are: task-work-ledger.work-plane-admission01 (3),
    task-work-ledger.control-plane-bound01 (8),
    task-work-ledger.completion-hold-dead-end05.host-lifecycle (2),
    test-domain-config-contract.rbe01 (3, enumerating 29 bridge files this ACT
    does not touch), task-work-ledger.progress-sensitive-renewal01
    (+correction01, c3-successor, c4-serialization),
    task-work-ledger.quantum-enforcement-recon01,
    task-work-ledger.runtime-evidence-durability01.rer01-c1,
    runtime-evidence-ownership01.rer01-c1,
    runtime-evidence-references01.rer01(.matrix),
    telemetry-recon01.export-baseline,
    transient-containment-reconciliation-repair01.controller.tcrr01,
    turn-state-writer-provenance.wprov, w-carrier-trace-command-registration.
    Each re-checked failure set was PROVEN PRE-EXISTING by stash-and-recompare
    (work-plane-admission01: identical 3 failures; control-plane-bound01 +
    completion-hold-dead-end05: identical 10 failures; rbe01: identical 3
    failures). These are BASELINE repository failures, NOT regressions of this
    withdrawal.
  - THE ENTIRE MULTI-THOUSAND-TEST MATRIX WAS DELIBERATELY NOT RE-RUN: the
    affected source is confined to before-model-composition.ts, session-host.ts,
    SdkController.ts and the deleted module/witnesses, and the focused suites
    above cover every affected behaviour. No concrete affected-source
    regression required it.

P0: none.
P1: none outstanding.
P2: none. The ACT's sibling reports (causality-report.md, evidence-report.md,
  recon-report.md, repair-report.md) describe the PRIOR delivery and are
  retained as HISTORICAL record; they are NOT rewritten by this withdrawal,
  which is documented here in the receipt.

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

SOURCE_QUALIFICATION: WITHDRAWN — the prior source qualification
  (`TWL_EXTERNAL_BLOCKER_QUIESCENCE_SOURCE_QUALIFIED_LIVE_PENDING`) is
  SUPERSEDED. The C1 review established that the qualification was misleading:
  the predicate still produced `runtime_controlled_stop` (canonical
  external-input suspension was never implemented), the pending-prompt queue is
  not the structured ask authority, the W3-B witness did not execute the claimed
  connected continuation journey, and the background-control exclusion was not
  implemented by the production mapping. The experimental policy is NOT
  activated and MUST NOT be activated — there is no selector left to activate.
ARTIFACT_QUALIFICATION: NOT_EXECUTED
LIVE_QUALIFICATION: NOT_EXECUTED

REPOSITORY_DELIVERY: this withdrawal's commit on `main`. It carries the surgical
  withdrawal of the experimental implementation (the quiescence block in
  before-model-composition.ts, the external-decision-quiescence.ts module, the
  pending-operator-input provider additions in session-host.ts and the provider
  wiring in SdkController.ts), the DELETION of the two obsolete qualification
  witnesses, the corresponding config updates, the de-referenced retained
  incumbent witness, and this corrected receipt. The stash list is empty and
  no unrelated change was incorporated.
  EXACT-HEAD EVIDENCE BINDING: the baseline comparisons were made against the
  tree with ONLY this withdrawal's changes stashed, at the ACT's reviewed
  delivery subject 126839ccc979690660a0ede3f4b4a26e6bd6858d.
  NO NEW ACT WAS CREATED. NO VSIX WAS PACKAGED, INSTALLED OR DOGFOODED. NO
  FURTHER CORRECTION ROUND WAS ATTEMPTED.
```

---

## Operator handoff

The operator owns VSIX packaging, installation, provider/model selection, live
dogfood and the activation of experimental policies. **This ACT did not build or
install a VSIX and did not perform live dogfood.**

### Qualified source HEAD

```
<this withdrawal's commit>   (branch main)
```

The qualified source is the WITHDRAWN tree: the experimental external-decision
quiescence implementation is ABSENT (module deleted, block removed, provider
seam removed, host wiring removed), the two obsolete qualification witnesses are
DELETED, and the incumbent scheduling boundary carries only the incumbent
control-plane bound.

### Existing configuration selectors

| Selector | Value | Meaning |
|---|---|---|
| `CLINEMM_TASK_WORK_LEDGER` | `1` | the ledger is attached |
| `CLINEMM_TWL_SEMANTIC_ATTESTATION` | `1` | semantic attestation authority |
| `CLINEMM_TWL_WORK_PLANE_ADMISSION` | `1` | work-plane admission enforcement (the incident's visible denial) |
| `CLINEMM_TWL_CONTROL_PLANE_BOUND` | `1` | the control-plane bound (independent of this ACT) |
| `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END` | `1` | the completion-hold dead end (independent of this ACT) |

**`CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` NO LONGER EXISTS.** It was the
experimental selector introduced by the withdrawn implementation and it has been
REMOVED together with that implementation. There is nothing to enable: the
predicate does not exist. The selectors above are the INCUMBENT ones and were
untouched by this ACT.

### Expected live behaviour

The withdrawn quiescence behaviour is GONE. The live behaviour is the INCUMBENT
behaviour, unchanged by this ACT:

1. The scheduling boundary evaluates ONLY the incumbent control-plane bound.
2. A blocked ledger with an outstanding operator prerequisite does NOT, by
   itself, silence the model: the runtime schedules the next inference.
3. An ownerless work proposal is still DENIED by the work-plane admission
   authority and the underlying executor is never invoked.
4. The operator's structured ask is settled through the CANONICAL lifecycle
   (`ask_followup_question` -> `resolvePendingAskQuestion`), and the
   model-callable `task_work_ledger resolve_blocker` makes the permitted work
   eligible.
5. Execution resumes through legitimate allocation; completion occurs only when
   the required obligations are satisfied.

The historical `Paused` + `Resume Task` incident is NOT claimed to be fixed by
this ACT: its ROOT CAUSE WAS NEVER ESTABLISHED
(`ROOT_CAUSE_UNESTABLISHED`). This ACT removes an unsuccessful experiment; it
does not deliver a repair.

### Minimal reproduction scenario (for live dogfood)

A harmless task containing:

1. one independently executable obligation;
2. one obligation requiring a genuine operator decision;
3. a required authorization boundary before further work.

NOTE: this scenario is NOT a reproduction of the withdrawn quiescence behaviour
— that behaviour no longer exists. It is the scenario a FUTURE investigation of
the HISTORICAL incident would use, and it must be read against the INCUMBENT
expectations below.

### Expected capture points

| Point | What to capture |
|---|---|
| A | the state after the operator decision becomes outstanding (the ledger shows the remaining obligation `blocked` with the recorded prerequisite, and the canonical pending ask is present) |
| B | the state after an observation interval WITHOUT operator input (expect: the INCUMBENT behaviour — the scheduling boundary does NOT refuse on the strength of a blocked prerequisite; and, if an ownerless work proposal occurs, it is DENIED by the work-plane admission authority) |
| C | the state after the operator response through the CANONICAL structured-ask path (expect: the prerequisite resolved, the obligation eligible, the next request admitted) |
| D | the final disposition (expect: completion only when the required obligations are satisfied) |

The existing incident-export mechanism remains the capture path for a live
session (the consolidated flight recorder / abort-origin records). NOTE: the
stop reason `twl_external_decision_quiescence:` NO LONGER EXISTS — the
withdrawn implementation produced it and it has been removed.

### Known residual uncertainty

1. The historical `runtime_controlled_stop` PRODUCER cannot be identified with
   certainty: the origin has ONE sink with SIX possible causes, the historical
   runtime `4.1.26-d0ea5c701` predates this HEAD, and the incident archive
   bundle is absent from the repository (UNAVAILABLE_FROM_TRACE). THE HISTORICAL
   INCIDENT REMAINS `ROOT_CAUSE_UNESTABLISHED`.
2. (WITHDRAWN) The prior receipt recorded a corrected implementation that
   recognized an external decision ONLY through the canonical operator-input
   authority. THAT IMPLEMENTATION IS WITHDRAWN. The historical agent's request
   FORM (a STRUCTURED `ask_followup_question` request versus an ordinary PROSE
   request) remains UNRESOLVED for the historical incident itself — the incident
   archive bundle is absent from the repository (UNAVAILABLE_FROM_TRACE). This
   remains an open question for a FUTURE investigation.
3. The controlled stop's TERMINAL TRANSLATION into the `resumable` phase (UI
   `Paused` + `Resume Task`) was deliberately NOT changed: it is CORRECT for a
   genuine interruption and must be preserved. It is UNCHANGED by this ACT.
4. Restart durability is documented from the existing file-backed ledger
   architecture but was NOT executed as a witness in this ACT.
5. NO live dogfood was performed by this ACT, and NO artifact was qualified
   (ARTIFACT_QUALIFICATION: NOT_EXECUTED, LIVE_QUALIFICATION: NOT_EXECUTED).

### Reopen condition

Reopen this ACT if a NEW EXECUTABLE OR LIVE WITNESS identifies a SPECIFIC
violation of the existing canonical structured-ask lifecycle, or establishes WHY
the agent fails to enter that lifecycle.

A future investigation MUST start at `ask_followup_question` and
`resolvePendingAskQuestion` — the canonical structured-ask lifecycle — NOT at a
generic all-blocked predicate. The withdrawn experiment's mistake was exactly
that: it began from a generic all-blocked state and never reached the
authority that actually owns unanswered operator questions.

Reopen with the evidence of the session: the committed ledger snapshot, the
structured ask request and its resolution, the abort origin, and the
model-request count around the wait.

---
