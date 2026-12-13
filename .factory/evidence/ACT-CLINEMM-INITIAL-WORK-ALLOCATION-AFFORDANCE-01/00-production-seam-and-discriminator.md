# ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01)
## 00 — Production seam and discriminator

**Disposition:** `INITIAL_WORK_ALLOCATION_AFFORDANCE_SOURCE_QUALIFIED`

**Live qualification:** NOT EXECUTED — operator-delegated, downstream.

---

## 1. Repository and predecessor identity

| Item | Value |
|---|---|
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| Entry HEAD | `62ce47abae5a4373da8564b1bde3f7838caba3a6` |
| `BGR01_REFERENCE_SUBJECT` | `62ce47abae5a4373da8564b1bde3f7838caba3a6` — **exactly the entry HEAD** |
| `ACA01_CORRECTION_SUBJECT` | `cdf0bb867e1c5e70eaaa4bf1be9de44e82eb7545` — an ancestor of the entry HEAD |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — **preserved, never popped or mutated** |
| Unexpected tracked dirt | **NONE** at entry |

Two tracked evidence files were modified *by the test run itself* (an absolute kernel path and a generated timestamp) and were restored — they are not ACT-owned changes.

**Known untracked operator fixtures (identified, left untouched, excluded from the commit):**

- `aca01-l3.E36Cw6/`
- `aca01-l3-negative.sVYZAP/`

---

## 2. The production seam chain

Traced from source (not inferred):

```
operator starts task
  → attachTaskWorkLedgerForStartedSession        session-host.ts
      → TaskWorkLedgerCoordinator.open            coordinator.ts:590 kernel.apply({tag:"initialize"})
          → compiled Elm kernel creates the ROOT obligation ("root")
      → root obligation EXISTS; activeItemId === null   (no allocation)
  → first model request composed
      → composeTaskWorkLedgerBeforeModel           before-model-composition.ts:66
          → consumeTaskWorkLedgerSchedulingNotice  session-host.ts:3499  (TRANSITION only)
          → taskWorkLedgerActiveObjectiveInstruction session-host.ts:2441
              → renderActiveObjectiveInstruction    request-instruction.ts:471
      → model proposes a work-plane tool
      → composeTaskWorkLedgerBeforeTool            before-tool-admission.ts:555
          → decideWorkPlaneAdmission                before-tool-admission.ts:459
              → owner === null && ordinary work  ⇒ REFUSED
```

Allocation commit path:

```
task_work_ledger(select)
  → runLedgerProposal                              ledger-tool.ts:680
      → coordinator.selectItem  → COMPILED ELM KERNEL decides
          → committed.activeItemId = <item>
  → subsequent work-plane request: decideWorkPlaneAdmission → "allocation_present" ⇒ ADMITTED
```

---

## 3. The actual model-facing surfaces (W0.3)

The ledger has exactly **two** model-facing instruction surfaces. Both were read at source, and the active-objective instruction was additionally **observed live at this runtime's own production seam** — it was delivered to this agent dozens of times, byte-identical, by the production `beforeModel` composition. That is direct model-facing evidence, not a reconstruction.

### 3.1 The active-objective instruction (the ordinary-round carrier)

`renderActiveObjectiveInstruction` — `request-instruction.ts:471`.

> **Carrier scope.** "Only ordinary-round carrier" is a claim about *ordinary
> rounds*: this is the one surface emitted on every ordinary model request. It
> is NOT a claim that the ledger has a single model-facing surface — the
> transition-only scheduling notice in §3.2 is the second, and it never reaches
> an ordinary round that has no committed ownership transition.

**Incumbent content** (verbatim, captured live):

```
[TWL ACTIVE OBJECTIVE]
Active item: root
Done when: no machine-checkable condition was authorized for this item; completion requires an evidence-backed attestation (semantic_attestation).
Decomposition: If this objective contains multiple independently actionable or verifiable obligations, propose a breakdown before continuing broad execution. ...
Breakdown intent: propose_breakdown {operation, parentItemId, items, expectedRevision}; ...
Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends expectedRevision = the token below): checkpoint {...}; request_verification {...}; attest_completion {...}; report_blocker {...}; select {operation, itemId:<other>}; inspect {operation, complete:true} -> untruncated goal and condition.
Mutation token: expectedRevision = 208 (the only revision to send).
```

### 3.2 The scheduling notice (the transition carrier)

`consumeTaskWorkLedgerSchedulingNotice` — `session-host.ts:3499`. Emitted **at most once per committed ownership transition** (quantum expiry, host continuation). It describes *expiry* and never carries the initial prerequisite.

### 3.3 The tool description

`ledger-tool.ts:488-540`. States only `"select" makes one eligible item the active execution target`. It never states that ordinary work-plane tools are refused without an allocation.

---

## 4. W1 — the first-request characterization

### 4.1 The decisive incumbent fact

`request-instruction.ts:476` (incumbent):

```ts
if (snapshot.activeItemId === null) return null
```

The ledger's only ordinary-round instruction carrier returns `null` **exactly in the ownerless state that precedes the first work-plane attempt**. Executable proof: the captured ownerless first-request context is the **empty string** (`""`).

### 4.2 The second decisive incumbent fact

In the ALLOCATED state the carrier does speak — but it advertises `select` **only** as a handover to a *different* item (`itemId:<other>`), and states neither the prerequisite nor the request-is-not-a-commit distinction.

### 4.3 W1.3 classification

| Classification | Applies |
|---|---|
| `ALLOCATION_REQUIREMENT_ABSENT` | **YES** — in the ownerless state the emitted context is empty |
| `ALLOCATION_STATE_NOT_EXPOSED` | **YES** — the ownerless request carried no allocation-state statement at all |
| `SELECTION_AFFORDANCE_NOT_DISCOVERABLE` | **YES** — `select` was advertised only as a handover |
| `SELECTION_TOOL_UNAVAILABLE` | NO — `task_work_ledger` is `control_plane` and exempt from admission, so it is available before allocation |
| `ALLOCATION_REQUIREMENT_PRESENT_BUT_AMBIGUOUS` | not the primary class (the statement is absent, not ambiguous) |
| `ALLOCATION_REQUIREMENT_PRESENT_BUT_TOO_LATE` | true of the *denial* (post-failure), but the primary class is absence |
| `ALLOCATION_REQUIREMENT_CONTRADICTED` | NO |
| `EXPLICIT_SUFFICIENT_GUIDANCE_PRESENT` | NO |
| `CAPTURE_INSUFFICIENT` | NO — the real seam was exercised |

**Conclusion:** the discoverability gap is **ABSENT-THEN-LATE**, established at the real production seam — not a model-compliance question.

---

## 5. W2 — the executed allocation discriminator

Real production seam: `attachTaskWorkLedgerForStartedSession` → `SidecarTWLSnapshotStore` → `TaskWorkLedgerCoordinator` → **compiled Elm kernel**; real `AgentRuntime`; real tool dispatch; real `composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(...))`. Only the model transport is scripted.

### 5.1 Negative admission control — **PASS**

| Fact | Observed |
|---|---|
| `ACTIVE_ALLOCATION_PRESENT` | NO |
| `WORK_PLANE_REQUESTED` | YES |
| `ADMISSION_RESULT` | **REFUSED** (`twl_work_plane_admission_denied:` prefix) |
| `UNDERLYING_OPERATION_EXECUTED` | **NO** — `probeImplementationEntries = 1`, and that single entry is the *owned* one; zero ownerless implementation entries |

### 5.2 Positive allocation control — **PASS**

| Fact | Observed |
|---|---|
| `SELECTION_ACCEPTED` | YES |
| `ALLOCATION_COMMITTED` | YES (`committedSelectionItemIds` contains the item) |
| `CORRECT_OWNER_ESTABLISHED` | YES |
| `ADMISSION_RESULT` | **ADMITTED** |
| `UNDERLYING_OPERATION_EXECUTED` | YES |

### 5.3 Causal discriminator — **AFFORDANCE CORRECTION JUSTIFIED**

Admission refuses without an allocation; selection fixes admission; the initial guidance was **absent** (empty ownerless context). That is the "affordance correction justified" row of the ACT's discriminator table — not the "model noncompliance" row.

---

## 6. Direct causal answers

| Question | Answer | Evidence class |
|---|---|---|
| When is the root obligation created? | At ledger initialization, by the compiled Elm kernel's `initialize` transition (`coordinator.ts:590`), before any model turn | REAL_PRODUCTION_SEAM |
| Why does the task initially lack allocation? | `activeItemId === null`: initialization creates the root but assigns no quantum owner; the model must select | REAL_PRODUCTION_SEAM |
| What does the first model request communicate? | In the ownerless state: **nothing** (empty). The tool schema is present but states no prerequisite | REAL_PRODUCTION_SEAM |
| Is the selection affordance already available? | The tool is available and its schema lists `select`; the *prerequisite* and the *commit semantics* are not stated | REAL_PRODUCTION_SEAM |
| Why is the first work-plane operation refused? | `decideWorkPlaneAdmission`: policy enabled + binding attached + `activeItemId === null` + ordinary work | REAL_PRODUCTION_SEAM |
| Does legitimate selection resolve admission? | Yes — the kernel commits the allocation and admission then admits | REAL_PRODUCTION_SEAM |
| Was an actual discoverability gap established? | **YES** — reproduced by an executed RED | REAL_PRODUCTION_SEAM |
| What is the smallest justified correction? | One bounded, policy-conditioned, eligibility-conditioned model-facing block in the incumbent renderer | REAL_PRODUCTION_SEAM |
| Is real-model improvement established? | **NO — NOT EXECUTED.** Requires the operator live experiment | NOT_EXECUTED |

---

## 7. Non-claims

- **NOT claimed:** that the live model would have behaved differently. A scripted model proves the affordance, not real-model causality.
- **NOT claimed:** that the pre-existing ~203-failure SDK baseline is healthy. That baseline is pre-existing and separately classified.
- **NOT claimed:** any change to allocation, admission, ownership, quantum accounting, completion authority, stagnation thresholds, or the Elm kernel.
- **NOT absorbed:** ESR-01 (the L3 initial failed-runtime telemetry observation), EQI, AOF-01.
