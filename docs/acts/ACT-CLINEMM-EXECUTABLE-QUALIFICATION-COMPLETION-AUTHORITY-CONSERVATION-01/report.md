# ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01 — Implementation report

**Alias:** EQI-02 · **Epic:** EPIC-CLINEMM-EXECUTABLE-QUALIFICATION-INTEGRITY
**Mode:** BOUNDED_PRODUCTION_AUTHORITY_REPAIR · **Priority:** P0 · **Authorization:** C1: GO

> This ACT repairs the MISSING AUTHORITY, not the verifier. The incumbent
> verifier behaved correctly according to its declared contract (EQI-01). The
> defect was upstream: a task whose instructions demand executable
> qualification had no task-level runtime authority for that demand, so the
> model could discharge it by choosing a weaker verification condition.

---

## 1. The defect, reproduced

The corrected incident-style RED (W1.1) runs through the real seams —
`openTaskWorkLedgerForSession`, `buildTaskWorkLedgerTool`, the real coordinator,
the real compiled Elm kernel, and the real terminal telemetry projection:

```
RECEIPT_VERDICT=unavailable   (cause: "no host authority establishes semantic correctness")
OBLIGATION_STATE=attested      (w3)
ROOT_STATE=attested
MANDATORY_OUTSTANDING=[]       (outstandingCount=0)
COMPLETION_GATE_DECISION=committed
APPLIED_TERMINAL_STATUS=terminal
APPLIED_TERMINAL_DISPOSITION=completed
OPERATOR_VISIBLE=successfulCompletion=true, verified=0, attested=2
INCUMBENT_EXECUTABLE_QUALIFICATION_ESTABLISHED=NO
```

The task's instructions demanded executable qualification. The runtime had NO
representation of that requirement at all, and the ledger nevertheless reached
the `completed` terminal disposition.

The fixture deliberately introduces **no** fictitious incumbent task-level
requirement field — its absence IS the defect under investigation.

---

## 2. The authority path (complete mediation)

The requirement is a HOST-OWNED, TASK-BOUND proposition, separate from the
completion policy (which assurance classes may settle an obligation) and from
each item's assurance requirement (how one obligation may be disposed of).

```
operator / host admission
  -> TWLSessionBindingOptions.qualificationRequirement     (session-binding.ts)
  -> TWLOpenOptions.qualificationRequirement                (contracts.ts)
  -> coordinator `initialize` kernel transition              (coordinator.ts)
  -> Elm InitPayload.qualificationRequirement               (Domain.elm)
  -> Elm Model.qualificationRequirement                      (Domain.elm)
  -> durable snapshot, fail-closed on an unknown value      (Codec.elm)
  -> restored Model
  -> qualificationStatusFor -> QualificationStatus           (Domain.elm)
  -> evaluateCompletion hold                                (Transition.elm)
  -> terminal projection `qualification`                    (terminal-telemetry-projection.ts)
  -> operator-visible footer                                (terminal-telemetry-report.ts)
```

Properties: `DEFAULT=LEGACY`, `ACTIVATION=EXPLICIT`, `AUTHORITY=HOST_OWNED`,
`TASK_BOUND=YES`, `MODEL_MUTABLE=NO`.

`MODEL_MUTABLE=NO` is structural, not documentary: no ledger-tool operation
accepts a qualification argument, the Elm kernel reads the field only from the
committed model, and the model-facing tool schema contains no such argument
(witness R18).

---

## 3. The load-bearing enforcement

`Transition.elm`, `evaluateCompletion`:

```elm
else if qualificationStatusFor m == QualificationUnproven then
    Ok ( m, HoldParentCompletion "executable_qualification_unproven" ExecutableQualificationUnproven )
```

A settled ledger is NOT a qualified ledger. When the requirement is required and
unproven, the kernel refuses to authorize the `completed` disposition.

Truthful termination is preserved by `completion-hold-dead-end.ts`: a hold that
no authorized operation can discharge must not become an infinite loop, so the
runtime decides `terminate: true` with reason
`twl_qualification_unproven:executable_qualification_unproven`. The task ends
while the qualification remains honestly unproven.

---

## 4. The three independent propositions

| Dimension | Representation |
|---|---|
| Lifecycle | `status.kind` (`initialized` / `terminal`) |
| Execution disposition | `status.disposition` (`completed`) |
| Qualification | `qualification.status` (`not_required` / `unproven` / `satisfied`) |

The operator can therefore distinguish:

```
TASK_COMPLETED=YES
EXECUTABLE_QUALIFICATION_REQUIRED=YES
EXECUTABLE_QUALIFICATION_SATISFIED=NO
```

There is deliberately NO `failed` qualification state: today no trusted
executable evidence producer exists, so "failed" could only ever be a
fabricated claim.


---

## 5. Conservation of the incumbent semantics

| Property | State |
|---|---|
| `verified` / `unverified` / `unavailable` receipt meanings | UNCHANGED |
| `semantic_claim` classification | UNCHANGED (it still answers `unavailable`) |
| Legacy effective assurance | UNCHANGED |
| Legacy attestation | UNCHANGED |
| Legacy verification | UNCHANGED |
| Legacy completion | UNCHANGED |
| Artifact-presence verification | STILL NOT executable qualification |
| Scheduler / stagnation / resource budget | UNCHANGED |
| Global default | UNCHANGED (LEGACY everywhere) |

The qualification decision is a CONSUMER of applicable evidence, never a
replacement for the receipt model.

---

## 6. Necessary scope and the boundary with EQI-03

No trusted executable evidence producer exists today. `host-verification.ts`
offers only `artifact_exists`, `artifact_structure`, `evidence_refs_resolve`,
`semantic_claim` and `malformed_machine_condition` — none of which is
executable behavioural qualification.

Therefore:

```
EXECUTABLE_QUALIFICATION_POSITIVE_PATH=DEFERRED_TO_EQI03
R21=DEFERRED_TO_EQI03
```

A task with an executable requirement but without an applicable executable
evidence authority remains UNQUALIFIED. No model-writable `qualificationPassed`
placeholder was added, and no arbitrary command verifier was introduced.

---

## 7. Implementation delta

```
PRODUCTION_FILES_CHANGED=
  apps/vscode/elm/task-work-ledger/src/Domain.elm
  apps/vscode/elm/task-work-ledger/src/Transition.elm
  apps/vscode/elm/task-work-ledger/src/Codec.elm
  apps/vscode/src/sdk/task-work-ledger/contracts.ts
  apps/vscode/src/sdk/task-work-ledger/session-binding.ts
  apps/vscode/src/sdk/task-work-ledger/coordinator.ts
  apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts
  apps/vscode/src/sdk/task-work-ledger/session-host.ts
  apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts
  apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts
  apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts

TEST_FILES_CHANGED=
  apps/vscode/src/sdk/__tests__/task-work-ledger.executable-qualification-authority01.eqi02.test.ts  (new)
  apps/vscode/src/sdk/__tests__/task-work-ledger.verification-receipt-availability01.eqi01.test.ts  (typecheck hygiene)

TASK_ADMISSION_DELTA=host-owned qualificationRequirement on the session/open options
ASSURANCE_DELTA=none (the receipt and assurance semantics are untouched)
KERNEL_TRANSITION_DELTA=qualification hold in evaluateCompletion; hold reason + name
PERSISTENCE_DELTA=durable qualificationRequirement, fail-closed decode, snapshotValid invariant
HOST_KERNEL_CONTRACT_DELTA=one added InitPayload field
TERMINAL_PROJECTION_DELTA=qualification dimension on the terminal telemetry + footer
PUBLIC_API_DELTA=additive and explicit only
DEFAULT_BEHAVIOR_DELTA=NONE
```

---

## 8. A build fact worth recording

The task-work-ledger Elm kernel is consumed from a PINNED BUILD ARTIFACT
(`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`), not compiled at
test time. An Elm source change therefore has NO effect until
`apps/vscode/elm/task-work-ledger/scripts/build-elm.sh` is run. The witness
suite was executed against the kernel rebuilt from the changed source:

```
task-work-ledger.js -> 47480c7d681a26fb29c5c93be26144cea9c506f799a8838b04dfb4837e9d1105
elm 0.19.2 via apps/vscode/elm/completion-authority/vendor/elm
```

Two real Elm build errors were found and fixed by that build: `Decode.map9` does
not exist in Elm 0.19.2 (replaced with a nested `map2` over `map8`), and
`holdReasonName` lacked a branch for the new hold reason.

---

## 9. Limitations

- The positive executable qualification path does not exist yet (EQI-03). This
  ACT qualifies the AUTHORITY-CONSERVATION mechanism only.
- The pre-existing failures in `blocked-termination-liveness01.production-seam`,
  `completion-hold-dead-end05.host-lifecycle`, `persistence-recovery01.red-only`
  and `elm01` are NOT ACT-owned: they were reproduced identically with the ACT
  delta stashed at the entry commit.
- No VSIX was packaged, no extension was installed, nothing was pushed.

---

## 10. Successor recommendation

```
RECOMMENDED_NEXT_ACT=ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01
ALIAS=EQI-03

REMAINING_EVIDENCE_AUTHORITY_GAP=
  No trusted producer can establish EXECUTABLE BEHAVIOURAL qualification. The
  incumbent verifier answers `artifact_exists` / `artifact_structure` /
  `evidence_refs_resolve` — presence and structure, never behaviour.

EXISTING_VERIFIER_CAPABILITIES=
  artifact_exists, artifact_structure, evidence_refs_resolve (host observation);
  semantic_claim -> unavailable by design.

REQUIRED_EXECUTABLE_EVIDENCE_PRODUCER=
  A host-owned producer that executes an authorised, condition-bound command and
  reports its TERMINAL RESULT as a receipt (not a model assertion).

REQUIRED_CONDITION_BINDING=
  The receipt must be bound to the item's AUTHORIZED condition identity and to
  the exact verification request, exactly as the existing receipt model is.

REQUIRED_SUBJECT_BINDING=
  The evidence must be bound to the SUBJECT the condition names, so a condition
  cannot be satisfied by an unrelated artifact.

NEXT_ACT_EXECUTION_AUTHORIZED=NO
```
