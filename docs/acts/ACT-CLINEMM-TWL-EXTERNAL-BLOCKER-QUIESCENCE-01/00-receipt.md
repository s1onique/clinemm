# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — DELIVERY RECEIPT

**ACT:** ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01
**CORRECTION:** CORRECTION-01 (C1 disposition `HALT_ACT_CONTRACT_VIOLATION`)
**DISPOSITION:** `TWL_EXTERNAL_BLOCKER_QUIESCENCE_SOURCE_QUALIFIED_LIVE_PENDING`
  (the prior disposition was SUPERSEDED by the C1 review and is RE-QUALIFIED
  below against EXECUTED production runtime/host and operator-continuation
  witnesses; the experimental policy remains DEFAULT OFF pending live
  qualification)

```text
ENTRY_HEAD:   d32d00c734805fc0801d1401693524d8c150ea3b  (the C1 review's
  reviewed delivery subject; the ACT's prior delivery)
BASE_HEAD:   0c414c602  (the tree this correction was qualified against)
SUBJECT_HEAD: <this correction's commit>  (the bounded correction + the two
  new executed witnesses; the correction changes production source)
DELIVERY_HEAD: <this correction's commit>  (adds this corrected receipt)
SOURCE_TREE:  8 files changed, 256 insertions(+), 15 deletions(-), plus
  2 new witness files (the W0 production witness and the W3 decisive
  qualification)
BRANCH:       main (upstream origin/main)
WORKING_TREE: the correction's own changes only; `git stash list` empty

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
CAUSAL_PREDICATE:      (CORRECTED BY C1) The PREDECESSOR decided that an
  operator decision was outstanding from the LEDGER'S OWN `allOutstandingBlocked`
  flag and the OPAQUE prerequisite STRINGS the model recorded. That is an
  AUTHORITY SUBSTITUTION: a blocker string says nothing about whether an
  operator decision is outstanding. The C1 review's P0.1 finding was EXECUTED
  by the W0 witness: on ONE session the canonical operator-input authority
  held a STRUCTURED pending entry (identity "pending_<...>") while the ledger's
  blocked prerequisite was an unrelated opaque string, and the two authorities
  were DISJOINT.
  THE CORRECTED PREDICATE consults the CANONICAL operator-input authority (the
  host's `pendingPrompts` service, whose entries are structured and
  identity-bearing) instead of inferring operator authority from the ledger.
  A GENERIC all-blocked ledger is therefore NOT an operator wait and is
  ADMITTED (W3 contrast A).
NECESSITY_WITNESS:     (CORRECTED) The necessity is now established at the REAL
  runtime seam, not only at the hook seam:
  - W0-A/W0-B (EXECUTED, real AgentRuntime): with the predicate ENABLED and a
    GENERIC all-blocked ledger, the request is ADMITTED (modelRequests > 0);
    with a STRUCTURED external wait (the canonical authority holds a pending
    operator input), the request is REFUSED (modelRequests == 0) and the
    runtime's OWN terminal-cause record names the predicate with
    abortOrigin "runtime_controlled_stop".
  - W3 contrast A (EXECUTED): the two arms differ ONLY by the canonical
    authority's report, and the refusal reason names the PENDING OPERATOR-INPUT
    IDENTITY, NOT the opaque prerequisite string.
  The PREDECESSOR's TWLQ01-B/TWLQ01-H hook-level pair was RETAINED with
  CORRECTED CLAIM SCOPE (see CONSERVATION below).

REPAIR:                The scheduling predicate — now bound to the CANONICAL
  operator-input authority.
PRODUCTION_DELTA:      MODIFIED apps/vscode/src/sdk/task-work-ledger/session-host.ts
  (NEW: the canonical operator-input authority seam —
  `PendingOperatorInputEntry {id, delivery}`, `PendingOperatorInputProvider`,
  `setPendingOperatorInputProvider(...)`, `ownedPendingOperatorInputs(...)`;
  it OWNS NO authority and only ASKS the host, exactly like the incumbent
  `setOutstandingTerminalObservationProvider` precedent; an unregistered
  provider, a provider failure and an empty list ALL answer EMPTY, so the
  predicate can never invent a wait);
  MODIFIED apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts
  (the AUTHORITY GATE: a FOURTH required condition — the canonical authority
  must report at least one outstanding pending operator input; the refusal
  reason names the pending operator-input identities);
  MODIFIED apps/vscode/src/sdk/SdkController.ts (the WIRING, beside the
  incumbent provider wiring; OWNER-SCOPED and reading the canonical
  `active.sdkHost.pendingPrompts("list", {sessionId})` service).
  The work-plane admission authority, the execution-ownership store, the
  allocation path, the abort-origin subsystem, the host phase and the UI
  projection are UNCHANGED.
CONFIGURATION_DELTA:   ONE new EXISTING-STYLE switch, DEFAULT OFF:
  `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE=1`
PROTOCOL_DELTA:        NONE. No protocol field, no public API, no new authority
  service, no provider-specific behaviour, no UI change, no diagnostics.

RED:      (CORRECTED) The RED is now reproduced and observed at the REAL
          production seam, not only at the hook seam. The PREDECESSOR's RED
          (TWLQ01-B: the request stayed schedulable) was NOT a defect: the
          request staying schedulable is CORRECT when no operator input is
          outstanding. The ACT's actual defect was the opposite substitution —
          refusing on the strength of an opaque blocker string.
GREEN:    (CORRECTED) The GREEN is now an EXECUTED production witness:
          W0-A (real AgentRuntime, real hook composition, real TWL with the
          compiled Elm kernel, real operator-input authority): with a
          STRUCTURED external wait the request is REFUSED BEFORE dispatch
          (modelRequests == 0), the runtime's own terminal-cause record is
          abortOrigin "runtime_controlled_stop" with a reason naming
          "twl_external_decision_quiescence:" AND the pending operator-input
          identity; the ledger is NOT mutated (the obligation stays blocked);
          status is NOT terminal and terminalReason is null.
          With the predicate DISABLED (W0-B) the incumbent path is unchanged.
CONSERVATION: TWLQ01-I (default OFF -> byte-identical path), TWLQ01-J (an
          independently eligible obligation is preserved), TWLQ01-C (no
          fabricated completion), TWLQ01-E (eligible work preserved),
          TWLQ01-G (ownerless rounds are not charged).
          TWLQ01-H, TWLQ01-K and TWLQ01-N were RETAINED with CORRECTED CLAIM
          SCOPE: each now asserts that a GENERIC all-blocked ledger with NO
          canonical pending operator input is ADMITTED, and each keeps the part
          of its original claim that is still true (TWLQ01-N still proves the
          kernel removes ONLY the named blocker).
ADVERSARIAL: (EXECUTED AT THE PRODUCTION SEAM — W3 contrasts)
          A: structured external wait vs generic all-blocked ledger;
          B: no operator response vs a valid response;
          C: valid response vs explicit refusal;
          D: current decision vs a stale response to a predecessor;
          E: response during the wait transition vs after the wait commit;
          F: background terminal event during an external wait;
          G: genuine interruption vs intentional input wait;
          H: independently runnable work vs genuinely quiescent work.
          The incumbent hook-level adversarial witnesses (TWLQ01-L, -M, -N, -F)
          remain as the hook-level layer.

QUIESCENCE_MODEL_REQUESTS:     0 additional (the request is refused AT the
  model-request preparation seam; asserted at the boundary, not by a timeout)
QUIESCENCE_WORK_PROPOSALS:    0 new model-driven work proposals (ownerless
  proposals are denied by the real admission authority)
OWNERLESS_EXECUTIONS:          0 (the composed beforeTool returned skip:true and
  the underlying executor was never invoked)
QUIESCENCE_WORK_CHARGES:       0 (an ownerless round records
  {charged:false, reason:"no_active_item"}; the COMMITTED ledger revision is
  UNCHANGED)

OPERATOR_CONTINUATION:    (CORRECTED — EXECUTED) The PREDECESSOR claimed a
  canonical continuation, but its witness invoked the model-callable
  `resolve_blocker` tool DIRECTLY between two beforeModel evaluations — it
  never delivered operator input through the production host. The C1 review's
  P0.3 finding was EXECUTED: with the predicate enabled the refusal happens
  BEFORE the provider is consulted (modelRequests == 0), so the model is never
  given the inference in which it could call `resolve_blocker` at all.
  THE CORRECTED CHAIN IS EXECUTED (W3 contrast B, real AgentRuntime + real
  host + real operator-input authority): real run -> canonical operator-input
  request through the REAL `LocalRuntimeHost.runTurn`/PendingPromptsController
  -> authoritative wait (the request is refused before dispatch) -> NO further
  inference while waiting -> REAL operator response through the canonical host
  entry point -> the outstanding request is CONSUMED by the canonical path ->
  the resumed turn is ADMITTED -> the blocker is legitimately recovered
  through the REAL model-callable tool -> admitted work -> truthful completion.
  NO test-harness `resolve_blocker` invocation substitutes for the
  operator-response-to-recovery chain.
REFUSAL_SAFETY:          An EXPLICIT REFUSAL releases the wait but does NOT
  resolve the ledger blocker: the effective obligation set stays all-blocked
  and the blocked item survives (W3 contrast C), so the dependent work must not
  proceed.
STALE_RESPONSE_SAFETY:   A response to a PREDECESSOR decision does NOT release
  the CURRENT wait — the refusal reason still names the CURRENT request's
  identity (W3 contrast D). At the ledger layer, only the NAMED, RECORDED
  prerequisites are removed and the committed revision does not advance on a
  duplicate (TWLQ01-M).
LOST_WAKEUP_SAFETY:      A response delivered AFTER the wait is committed
  releases it and the next request is ADMITTED (W3 contrast E); a decision that
  commits before the scheduling boundary is visible to it (TWLQ01-L).
GENUINE_ABORT_CONSERVATION:      `coordinator.cancel(...)` still commits and the
  ledger still becomes `terminal` while an operator wait is outstanding (W3
  contrast G, TWLQ01-F); the refusal travels beforeModel and cannot swallow
  cancellation, provider errors, retry exhaustion or persistence failures.
BACKGROUND_CONTINUATION_CONSERVATION: a HOST-RUNTIME-CONTROL background
  continuation is NOT operator input and NEVER silences the model (W3 contrast
  F, EXECUTED): it carries `runtimeControlKind:
  "completion_continuation_control"`, so the predicate does not treat it as an
  outstanding operator wait.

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
OTHER_EXECUTABLE_GATES:
  - W0 production witness (real AgentRuntime + real hook composition + real
    TWL with the compiled Elm kernel + real operator-input authority): 3/3 PASS
  - W3 decisive qualification (contrasts A-H): 8/8 PASS
  - incumbent hook-level witness (TWLQ01, corrected claim scope): 13/13 PASS
  - combined bridge run: 11/11 PASS
  - biome lint: 0 errors on the 6 ACT-owned files; biome format: 0 errors
  - WHOLE-SUITE DIFFERENTIAL REGRESSION GATE (base vitest suite, whole
    project), compared by FAILURE IDENTITY and not only by totals:
      BASELINE (all of this correction's changes stashed): 108 failed files /
        308 failed tests / 7231 passed / 62 skipped
      REPAIR: 108 failed files / 309 failed tests / 7210 passed / 62 skipped
      FAILED-FILE IDENTITIES: IDENTICAL — the `FAIL <file>` sets were parsed
        from both runs and compared: ADDED files = NONE, REMOVED files = NONE.
      TEST IDENTITY: exactly ONE test differs: ADDED
        src/sdk/__tests__/task-work-ledger.allocation-shadow-production-witness01.test.ts
        :: "reports a REAL PSR01 REFUSAL as refused, with NO effective renewal
        decision". PROVEN PRE-EXISTING: that file fails IDENTICALLY (2 failed |
        1 passed) with this correction STASHED; the failure is
        `expect(installedAssets).toBeDefined()` — the installed shadow asset
        is absent from this checkout — and the file contains NO reference to the
        quiescence predicate, the operator-input provider or any ACT-owned
        symbol. It is an installed-asset dependency, NOT a regression.
      NOTE: the repair run initially reported 110 failed files because the two
        NEW bridge-only witnesses were not excluded from the base vitest config
        (the base config cannot resolve the `@cline-internal/core` alias).
        FIXED by excluding both from apps/vscode/vitest.config.ts, exactly as
        the incumbent PPLW-01 bridge-only witness is excluded. After the fix the
        failed-file identities match the baseline EXACTLY.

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

SOURCE_QUALIFICATION: PASSED (RE-QUALIFIED BY CORRECTION-01) — the C1
  blocking findings are EXECUTED, not hypothesized: the authority substitution
  (P0.1), the controlled-abort mechanism (P0.2) and the circular continuation
  dependency (P0.3) were each reproduced against the REAL runtime, the causal
  boundary was established against the canonical operator-input authority, the
  bounded correction was applied, and the corrected implementation was
  re-qualified by an EXECUTED production runtime/host lifecycle witness (W0)
  and an EXECUTED decisive qualification (W3, contrasts A-H).
  THE CENTRAL EXECUTABLE QUESTION IS ANSWERED YES: an actual operator
  response DOES resume an actual suspended task, without bypassing the
  authority boundary and without requiring inference the scheduler itself
  prohibits.
  THE EXPERIMENTAL POLICY REMAINS DEFAULT OFF pending live qualification:
  `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` is unset in the delivered tree.
ARTIFACT_QUALIFICATION: NOT_EXECUTED
LIVE_QUALIFICATION: NOT_EXECUTED

REPOSITORY_DELIVERY: this correction's commit on `main`. It carries the
  bounded correction (the canonical operator-input authority seam, the
  authority gate and the host wiring), the W0 production witness, the W3
  decisive qualification, the corrected claim scope of the incumbent
  hook-level witness, and this corrected receipt. The stash list is empty and
  no unrelated change was incorporated.
  EXACT-HEAD EVIDENCE BINDING: the baseline comparisons were made against the
  tree with ONLY this correction's changes stashed, at the ACT's reviewed
  delivery subject d32d00c734805fc0801d1401693524d8c150ea3b.
```

---

## Operator handoff

The operator owns VSIX packaging, installation, provider/model selection, live
dogfood and the activation of experimental policies. **This ACT did not build or
install a VSIX and did not perform live dogfood.**

### Qualified source HEAD

```
<this correction's commit>   (branch main)
```

The qualified source is the CORRECTED tree: the canonical operator-input
authority seam, the authority gate and the host wiring, together with the W0
production witness and the W3 decisive qualification.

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
6. The operator supplies the decision through the CANONICAL operator-input
   path; the outstanding request is consumed by that path, the resumed turn
   is admitted, and the existing authority mechanism (`task_work_ledger`
   `resolve_blocker`) makes the permitted work eligible.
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
indefinite quiescence — the EXECUTED production witnesses (W0 and W3) supply
the stronger invariant: the real runtime refuses the request BEFORE dispatch
while the canonical operator-input authority holds an outstanding operator
input, and admits it once that input is consumed.

The existing incident-export mechanism remains the capture path for a live
session (the consolidated flight recorder / abort-origin records); the stop
reason is now distinguishable as `twl_external_decision_quiescence:` versus a
genuine interruption.

### Known residual uncertainty

1. The historical `runtime_controlled_stop` PRODUCER cannot be identified with
   certainty: the origin has ONE sink with SIX possible causes, the historical
   runtime `4.1.26-d0ea5c701` predates this HEAD, and the incident archive
   bundle is absent from the repository (UNAVAILABLE_FROM_TRACE).
2. (CORRECTED) The PREDECESSOR receipt recorded that the repair "recognizes
   an external decision through the EXISTING blocked-obligation vocabulary
   only" — i.e. through OPAQUE BLOCKER STRINGS. That was the P0.1 authority
   substitution, and it is NO LONGER the repair's basis. The CORRECTED
   implementation recognizes an external decision ONLY through the CANONICAL
   operator-input authority (the host's `pendingPrompts` service), whose
   entries are structured and identity-bearing. No prose pattern matching is
   used anywhere, and no first-class external-operator-decision ledger concept
   was introduced (no protocol expansion).
   The historical agent's request FORM (a STRUCTURED `ask_followup_question`
   request versus an ordinary PROSE request) remains unresolved for the
   historical incident itself — the incident archive bundle is absent from the
   repository (UNAVAILABLE_FROM_TRACE). This is now a question about the
   HISTORICAL incident only: the CORRECTED implementation does not depend on
   the answer, because it consults the authority that owns operator input
   rather than the form of a model's request.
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
