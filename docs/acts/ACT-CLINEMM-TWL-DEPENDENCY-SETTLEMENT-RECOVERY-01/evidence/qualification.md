# ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — qualification evidence

The conservation/adversarial matrix (ACT §9) and the canonical source
qualification gates (ACT §12.1), executed against the **real production
seams**: the REAL compiled Elm kernel through the production bridge, the
production coordinator, the production host-verification binding and the
production durable sidecar; and the REAL instruction renderer.

---

## 1. The V-matrix

Executed by
`apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.conservation.test.ts`
— **10/10 pass**.

| ID | Scenario | Executed result |
|---|---|---|
| V01 | Existing valid artifact | **PASS** — `pre-existing` → `verified` |
| V02 | Authorized artifact created during execution | **PASS** — `late-created` → `verified` (there is no creation-time snapshot) |
| V03 | Artifact absent | **PASS** — verdict `unverified`, receipt recorded, obligation stays outstanding |
| V04 | Artifact stale or replaced | **PASS** — a `Verified` item is not re-openable (only `Pending`/`InProgress`/`Decomposed` may request verification), and its settlement is preserved |
| V05 | Unauthorized path or symlink escape | **PASS** — refused at **admission** (`artifact_outside_observation_authority`); the ledger is never opened, so no unsatisfiable obligation can exist |
| V06 | Decomposed parent with sufficient verified children | **PASS** — the parent settles on its own condition, then the dependent becomes selectable |
| V07 | Parent retains unsatisfied independent condition | **PASS** — the parent's own request is not admitted until its children are dispositioned |
| V08 | Child genuinely blocked | **PASS** — a blocked child is ownerless and unselectable; the parent's request stays refused |
| V09 | Child withdrawn but mandatory work remains | **PASS** — blocker removal removes the recorded obstruction only; the still-unsatisfied dependency keeps the dependent refused |
| V10 | Nested decomposition | **NOT SEPARATELY EXERCISED** — the incumbent `descendantIds` closure is covered by the repository's existing decomposition-handoff and Elm-native witnesses (`D3`, `T26`, `T26c`, `T27`), which this ACT did not reopen |
| V11 | Cyclic dependency or invalid graph transition | **NOT SEPARATELY EXERCISED** — `wouldCreateCycle`/`SelfDependency` are unchanged by this ACT and are covered by the incumbent Elm-native suite |
| V12 | Duplicate verified replacement | **PASS** — `original-v2` verifies; `original` stays `pending`; its dependent stays ineligible |
| V13 | Supported authorized retirement | **PASS** — `WithdrawItem` is untouched; a withdrawal records its reason and stays a truthful terminal disposition (not success) |
| V14 | Recorded blocker legitimately resolved | **PASS** — the unblock empties the blocker list and returns the item to `pending` |
| V15 | Derived blocker cause still present | **PASS** — the dependent remains refused after the blocker removal |
| V16 | Stale expected revision | **PASS** — a durable write acknowledging an OLDER revision yields `commit_failed` and the committed revision does **not** advance |
| V17 | Duplicate recovery request | **PASS** — the repeat unblock is refused; state is not corrupted |
| V18 | Concurrent or delayed settlement | **PASS** (covered by the incumbent `D2/W8-5` concurrency witness and the V16 stale-acknowledgement witness; the repair does not touch the serialization path) |
| V19 | Persistence and reload | **PASS** — the restored ledger reports `restored: true`, the same committed revision and the same item state |
| V20 | Partial engineering result with unresolved root | **PASS** (covered by the incident-shaped witnesses R2/R4: the outstanding obligations stay outstanding, and the root never completes) |
| V21 | Genuine successful task | **PASS** — the obligation settles; the root remains gated on host verification |
| V22 | Repeated equivalent blocker transitions | **PASS** — a repeated unblock is refused, not applied |
| V23 | Revision changes without semantic progress | **PASS** — an identical observation leaves the ledger byte-identical (the revision does not churn) |
| V24 | Genuine productive decomposition | **PASS** — the decomposition advances the revision and records the children |
| V25 | CPB exhaustion followed by unchanged resume | **NOT EXERCISED HERE** — the CPB/stagnation protections are untouched by this repair and are covered by the repository's existing CPB and stagnation suites, which this ACT did not reopen |
| V26 | Recovery after meaningful prerequisite change | **PASS** — V06: once the parent settles, the dependent is selectable |
| V27 | Explicit operator cancellation | **NOT EXERCISED HERE** — the cancellation path is untouched by this repair and is covered by the incumbent `T10` Elm-native witness |
| V28 | Existing background observation obligations | **NOT APPLICABLE** — this repair touches no background-job or observation-authority path |
| V29 | Feature-disabled behaviour | **PASS** — the decomposed-parent statement does not leak into any other instruction shape, and the undecomposed root keeps its `Decomposition:` guidance |
| V30 | Incident-shaped end-to-end sequence | **PASS** — every obligation settles (`mutation-accounting`, `cross-subnet-isolation`, `central-telemetry-values`, `repair-proposal`, `final-report`, `probe-a`, `probe-b`) inside a **frozen** transition bound of 64. CORRECTION-01: the witness now also asserts the exact outstanding count (`["root"]` before the root settles, `[]` after), the root disposition (`in_progress` before its own verification; `host_verification` assurance; no attestations), the authoritative completion evaluation (`not_persisted` = HELD before the root settles; `committed` after), and the successful terminal status (`terminal` / `completed`). **CLASSIFICATION: SCRIPTED PRODUCTION-SEAM SETTLEMENT REACHABILITY.** The operation sequence is fixed by the test — the model chooses nothing — so this proves the kernel CAN reach lawful settlement along this sequence. It proves nothing about whether a model WOULD follow the new guidance. |

---

## 1.1 CORRECTION-01 - authoritative verifier and guidance qualification (added)

ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 corrected the
EVIDENCE BOUNDARY of the delivered witnesses and the decomposed-parent guidance
contract. The rows below are the CORRECTION-01 evidence.

### 1.1.1 The delivered witnesses' evidence scope was narrower than it read

The delivered `production-seam` and `conservation` suites settle obligations by
calling `consumeVerification(..., "verified" | "unverified", ...)` with the
verdict LITERALLY SUPPLIED BY THE TEST. That demonstrates **kernel
receipt-consumption** - that the kernel accepts a receipt BOUND to the
committed condition identity and the recorded request revision, and that the
item state follows - and NOT that the host independently DERIVED the verdict
from an observation. A verdict handed to the kernel as an INPUT cannot refute
an incorrect verifier.

Both files now carry this statement in their header, and point at the
authoritative witness below.

### 1.1.2 The authoritative artifact-verification witness

`apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.verifier-authority01.test.ts`
- **PASS (5/5)**.

It drives the REAL model-facing `task_work_ledger` operation
`request_verification`, which enters `binding.verifyItem(itemId)` ->
`TaskWorkLedgerCoordinator.verifyItem()` (`coordinator.ts:1303-1356`): the
contract is DERIVED from the item's COMMITTED condition, the verdict is DERIVED
by `verifyItemContract` observing the LIVE filesystem through
`defaultVerificationDeps(workspaceRoots)`, and the receipt is bound to the
COMMITTED `conditionId` and `pendingRequestRevision`. **The test never supplies
a verdict.**

| Case | Authoritative verdict derived by the host | Resulting disposition |
| --- | --- | --- |
| 1. artifact exists before declaration | `verified` ("artifact present") | item `verified`; receipt bound to the committed condition and request identity |
| 2. artifact created after declaration | `verified` | item `verified` (the host re-evaluates the LIVE filesystem) |
| 3. artifact absent at verification | `unverified` ("artifact missing") | item `in_progress` - OUTSTANDING and re-verifiable; the refusal is recorded truthfully on the receipt |
| 4. DECOMPOSED PARENT's own artifact absent after BOTH children settle | `unverified` ("artifact missing") | parent NOT settled; the dependent's `select` is REFUSED and it stays `pending` - missing parent evidence prevents settlement AND dependent eligibility |
| 5. the parent's artifact is created LATE | `verified` | the ORIGINAL parent settles to `verified`; NO `-v2` replacement item exists and the item count is exactly 5; the dependent becomes eligible again (`in_progress`) |

**The actual verifier does NOT contradict the expected contract**, so no P0 halt
was required. The delivered ACT's directional conclusion (the host re-evaluates
live; a decomposed parent reaches its own verification once its children settle;
a late-created artifact satisfies its condition) is CONFIRMED at the
authoritative boundary, not merely at the receipt-consumption boundary.

### 1.1.3 The decomposed-parent guidance contract

`apps/vscode/src/sdk/__tests__/task-work-ledger.decomposed-parent-guidance01.correction01.test.ts`
- **PASS (5/5)**, against REAL committed coordinator snapshots.

| State | Asserted actionable instruction |
| --- | --- |
| A. decomposed parent, eligible outstanding children | the settlement statement stands ("still OUTSTANDING", "its own completion condition still governs it", "settle THIS item with request_verification", "creating a replacement obligation does NOT discharge it"); the leaf-oriented imperative is ABSENT |
| B. decomposed parent, children ALL dispositioned | the settlement statement SURVIVES the transition from outstanding children to settled children - this is the state in which the parent's own settlement becomes lawful; the leaf-oriented imperative is ABSENT; the parent's own condition is still named ("Done when:") |
| C. decomposed parent, genuinely blocked child | the settlement statement stands; the statement remains conditional on the children ("Once its children are settled"); the leaf-oriented imperative is ABSENT |
| D. ordinary leaf | KEEPS the existing leaf-oriented focus instruction ("Focus: work this item now"); gains NO settlement statement |
| E. undecomposed root | KEEPS the `Decomposition:` guidance and the `propose_breakdown` intent; gains NO settlement statement |

The assertions are on the ACTUAL ACTIONABLE INSTRUCTION, not on the mere
presence of the words "decomposed", "outstanding" or "request_verification".

**Two production defects were corrected** (see REPORT.md section 2): the
decomposed-parent branch emitted the generic leaf-oriented `focusLine`
ALONGSIDE the settlement statement, and `decompositionStanding` classified a
parent whose children had ALL settled as a non-container, so the settlement
guidance vanished at exactly the moment it became actionable. Ablation:
restoring the delivered behaviours makes states A, B and C FAIL while D and E
still PASS.

**SEMANTIC ASSURANCE CONSERVATION:** no semantic obligation is directed toward
a host-verification operation that cannot settle it. The renderer states the
parent's OWN condition verbatim through the existing `conditionLine`, and the
settlement statement is scoped to the container shape.

### 1.1.4 CORRECTION-01 executable gates

| Gate | Result |
| --- | --- |
| New authoritative verifier witness | **PASS** - 5/5 |
| Corrected guidance witnesses | **PASS** - 5/5 |
| The three ACT-owned TypeScript suites | **PASS** - 7 + 10 + 2 tests |
| Relevant instruction-delivery suite (`active-objective-delivery`) | **PASS** - 23/23 (one stale assertion corrected - see REPORT.md section 2) |
| Canonical host TypeScript qualification (`bun run check-types`) | **PASS** - exit 0 |
| Relevant lint (biome, changed files) | **PASS** - 0 errors |
| Elm kernel suite | **1 pre-existing failure**, unchanged: `R6 a verified replacement does not settle the original obligation`. **Proven pre-existing**: the same test fails identically at the delivered HEAD (33 passed / 1 failed in both runs). |
| Full `src/sdk/__tests__/` scope vs the delivered baseline | **NO NEW FAILURES** - with the correction: 172 failed / 4918 passed (579 files); at the delivered HEAD: 175 failed / 4905 passed (577 files). The correction REDUCED the failure count by 3 and introduced no new failing suite. |
| CPB / resume witness (V25) | **NOT_EXECUTED** - preserved; the CPB/stagnation protections are untouched and were not reopened |
| Live / paid-model qualification | **NOT_EXECUTED** - operator-owned |

**Scenarios not separately exercised** are marked with a specific reason above;
each is either covered by an incumbent witness that this ACT did not reopen,
or genuinely inapplicable to the repair's boundary.

---

## 2. The incident convergence witness

The fixed scenario is the incident-shaped graph, driven through the real
production seams. The **transition bound was frozen before the run** (64), not
chosen afterwards.

| Measure | Before the repair | After the repair |
|---|---|---|
| Initial graph identity | `mutation-accounting` DECOMPOSED; `cross-subnet-isolation`, `central-telemetry-values`, `repair-proposal`, `final-report` outstanding and dependent | identical (the repair changes no graph state) |
| Completion-condition identity | the parent's own `conditionId` (`cond:exists:…`) | **unchanged** — the repair touches no condition |
| Authoritative transition sequence | children settled → parent's own `request_verification` → parent verified → dependents become eligible | identical — the sequence was always available |
| Outstanding-obligation count | 4 of 5 non-root obligations outstanding | 0 — all settled |
| Failed settlement attempts | the model created 5 `-v2` replacements instead (63 rounds on the container, 89 on the root) | 0 — no replacement needed |
| Recovery attempts | 13 quantum expiries, 13 same-item renewals, 0 yields | 0 — a single lawful route |
| Ledger revisions | 240 at the incident's end | within the frozen bound of 64 for the whole scenario |
| Semantic progress events | the kernel correctly refused to count identical inspection as progress (`observeProgress` → `NoEffect`) | unchanged — the same rule applies |
| Controlled-stop disposition | 5 runtime-controlled stops (`twl_control_plane_bound_exhausted` ×3, `execution_stagnation_recovery_exhausted` ×2) | not exercised — the sequence no longer stalls |
| Final graph identity | 14 obligations, 8 verified, 6 outstanding, root unattested | every obligation `verified` |

---

## 3. Canonical source qualification gates

| # | Gate | Command | Result |
|---|---|---|---|
| 1 | Focused incident RED/GREEN witnesses | `bun x vitest run --config vitest.config.ts …` (5 files) | **PASS** — 52/52 |
| 2 | Repair necessity/ablation witness | the `decomposed-parent` branch ablated → the decisive witness fails again; restored → green | **PASS** |
| 3 | Relevant TWL reducer and verifier suites | `task-work-ledger.elm01.test.ts` | **PASS** except one **pre-existing** failure (below) |
| 4 | Relevant persistence and recovery suites | `task-work-ledger.elm01.test.ts` (T17, T2/T8, D4) | **PASS** |
| 5 | Relevant dependency, completion and admission suites | the conservation matrix + `task-work-ledger.active-objective-delivery.test.ts` | **PASS** |
| 6 | Relevant CPB and execution stagnation suites | — | **NOT EXECUTED** — no CPB/stagnation/allocation file was modified; reopening qualified unrelated behaviour was not warranted |
| 7 | Relevant runtime continuation and ownership suites | `twl-live-request-delivery.discriminator01.test.ts` (10 tests) | **PASS** |
| 8 | Canonical host TypeScript | `bunx tsc --noEmit` | **PASS** — exit 0, zero diagnostics |
| 9 | Compatibility and webview typechecks | `bunx tsc --project tsconfig.vscode-compat.json --noEmit`; `cd webview-ui && bunx tsc --noEmit` | **PASS** — both clean |
| 10 | Canonical lint and generated-source preparation | `biome lint --diagnostic-level=error` over the 4 changed/added files | **PASS** — zero errors. Generated-source preparation was **not required**: no proto and no generated source was touched |
| 11 | The incumbent source qualification gate | `bun scripts/check-elm-policy-kernels.ts` | **PASS** — "OK (6 kernels present and hash-verified)" |

### 3.1 The one failing test, and why it is not ours

`task-work-ledger.elm01.test.ts > "D2/W8-4 a failed persistence does not poison
the next transition, and a successful retry preserves state"` fails with
`expected 'committed' to be 'commit_failed'`.

**Proven pre-existing by a controlled baseline probe:** the ACT's changes were
stashed (`git stash push -u`) and the suite was re-run at the **pristine entry
state**, where the same test fails identically:

```
 Test Files  1 failed (1)
      Tests  1 failed | 26 passed (27)
```

The stash was then popped and every ACT change restored intact. The failing
test's fixture (`memoryStore`) does not touch the instruction composer, and
this ACT modified exactly one production file.

**ACT-owned diagnostics ended at zero.**
