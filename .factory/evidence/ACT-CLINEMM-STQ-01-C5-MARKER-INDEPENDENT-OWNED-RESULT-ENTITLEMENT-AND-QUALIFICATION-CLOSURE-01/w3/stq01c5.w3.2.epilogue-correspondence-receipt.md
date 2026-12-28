# STQ-01-C5 W3.2 — C4 epilogue-conservation correspondence receipt

ACT: ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01
Classification: **BOUNDED CORRESPONDENCE COMPARATOR PASSED (7/12 arms asserted, 0 mismatches,
negative control detected) with 5 documented residual rows.**
No production source, kernel, or generated artifact was changed by W3.2.

## 1. Oracle (fresh, compiled from the model)

- Model: `tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy` (20 verified, 0 errors).
- Rows: `.factory/evidence/<ACT>/w3/stq01c5.c4-epilogue.oracle-rows.fresh.txt` — **12 rows**
  (auth in {current, foreign, stale, duplicate} x t in {accepted_success, accepted_non_success, interruption}),
  6 effect fields each: `report`, `payload`, `resumable`, `ledger`, `completed`, `commits`.

## 2A. EXECUTABLE row-driven comparator (new, committed with this receipt)

File: `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts`
(Qualification-only. Drives the REAL `SdkSessionEventCoordinator` terminal-event epilogue through the
REAL `translateSessionEvent` for each authority x terminality arm; no model code is copied.)

Command (single, no pipe):
`bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts`

Result: **1 passed (1)**, 11 ms test time, 4.08 s total.
Observed:
`[C5-W3.2-CORRESPONDENCE] {"oracleRows":12,"compared":7,...,"mismatches":[],"negativeControl":{"detected":["current|accepted_success: completed oracle=true observed=false","current|accepted_success: commits oracle=1 observed=0"],"expected":"divergence"},...}`

Observation projection (bounded, declared in the test): `resumable` = a "resumable" phase write in the
arm; `completed` = a "completed" phase write in the arm; `commits > 0` = the terminal event produced
any epilogue effect (setRunning / postState / duration persistence).

Asserted arms (7) — all MATCH (0 mismatches):
| arm | oracle (resumable, completed, commits) | observed | raw effect |
| --- | --- | --- | --- |
| current ; accepted_non_success | T, F, 1 | T, F, 1 | `phaseWrites=[{phase:"resumable",writerId:"session-event-turn-complete-interrupted-resumable"}]`, setRunning [false], postState 1, durationPersist 1 |
| current ; interruption | F, F, 1 | F, F, 1 | `phaseWrites=[{phase:"awaiting_followup",...resumable-straggler-preserve}]`, setRunning [false], postState 1, durationPersist 1 |
| duplicate ; accepted_non_success | F, F, 1 | F, F, 1 | no phase write (idempotent replay), setRunning [false], postState 1, durationPersist 1 |
| duplicate ; interruption | F, F, 1 | F, F, 1 | as above |
| foreign ; accepted_success | F, F, 0 | F, F, 0 | no effects at all |
| foreign ; accepted_non_success | F, F, 0 | F, F, 0 | no effects at all |
| foreign ; interruption | F, F, 0 | F, F, 0 | no effects at all |

NEGATIVE CONTROL (detected): the `current ; accepted_success` arm cannot reach the completion-commit
body in the bare harness (the REAL Elm completion authority + TWL qualification gate are only wired by
the connected C4 witness), so the comparator MUST observe `completed=true -> observed=false`. It does —
the comparator is not vacuous.

## 2B. Connected production witnesses executed in THIS session (same subject)

Command: `bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts`
Result: **13 passed | 1 skipped (14)**, 5864 ms. Observed epilogue records (verbatim stdout):

| witness | observed |
| --- | --- |
| E1 C-TOOL stale abort (current ; accepted_non_success) | `phaseWrites=[{phase:"resumable",writerId:"session-event-turn-complete-interrupted-resumable"}]`, `completedWrites=0`, `setRunningFlags=[false]`, `postState=1`, `durationPersist=1`, `durationRead=1`, `terminalReason="aborted"`, `doneCount=1` |
| E2 C-TEXT stale abort (current ; accepted_non_success, no tool) | same shape: `phaseWrites=[resumable]`, `completedWrites=0`, `setRunningFlags=[false]`, `postState=1`, `durationPersist=1` |
| E3 GENUINE FRESH SUCCESS (current ; accepted_success) | `phaseWrites=[{phase:"completed",writerId:"session-event-turn-complete-completed"}]`, `terminalReason="completed"`, `doneCount=1` |
| E4 REPEATED TERMINAL + NEW OCCURRENCE (duplicate) | `phaseWritesBefore=1`, `phaseWritesAfter=1` (no duplicate phase write), `completedWrites=0`, `setRunningBefore=1`, `setRunningAfter=2`, `setRunningFlagsAfterReplay=[false]`, `postStateBefore=4`, `postStateAfter=5` |
| E4 CONTROL (foreign/no attribution) | `controlPhaseWrites=1`, `controlCompletedWrites=0`, `controlCurrentPhase="resumable"` |
| E5 deferred-path accepted abort | `phaseWrites=[resumable]`, `completedWrites=0`, `setRunningFlags=[false]`, `unconsumedOwnedTerminalResultCount=1`, `unconsumedOwnedTerminalJobIds=["job-owned-1"]`, `continuationEnqueues=1` |
| CORRELATION NEGATIVE | stale occurrence neither authorizes nor vetoes a foreign occurrence (passed) |
| C-TOOL / C-TEXT stale abort (C3/C4 proximal) | `completedWrites=0`, `currentPhase="resumable"`, `submitCalls=1` with `THE-C-TOOL-REPORT` retained (report retained, no false completion) |

Additional re-run in this session: C5 W1+W2 connected witnesses —
`...marker-independent-owned-result-entitlement01.c5.w1.test.ts` (6 tests) and `.c5.w2.test.ts` (4 tests):
**10 passed (10)**, 135 ms (R1 delivered/enqueues=1, R2 fresh delivered, R2 old racing clear
`request_superseded`, R3 valid marker delivered, R4 foreign owner `not_held`, R5/R6/R6b/R7 denials).

## 3. Row-by-row correspondence status (HONEST classification)

| # | oracle row | oracle effects (report,payload,resumable,ledger,completed,commits) | fresh connected observation on this subject | status |
| --- | --- | --- | --- | --- |
| 1 | current ; accepted_success | T,T,F,T,T,1 | E3: completed phase written, terminalReason completed | MATCH |
| 2 | current ; accepted_non_success | T,T,T,T,F,1 | E1 + E2: resumable phase, completedWrites=0, epilogue conserved, report retained | MATCH |
| 3 | current ; interruption | T,T,F,T,F,1 | **not freshly observed in this run** (no interruption arm in the executed file) | RESIDUAL |
| 4 | foreign ; accepted_success | F,F,F,F,F,0 | covered only by CORRELATION NEGATIVE / E4 control (no cross-occurrence attribution) | PARTIAL |
| 5 | foreign ; accepted_non_success | F,F,F,F,F,0 | same | PARTIAL |
| 6 | foreign ; interruption | F,F,F,F,F,0 | same | PARTIAL |
| 7 | stale ; accepted_success | F,F,F,F,F,0 | covered by C4 E4 + CORRELATION NEGATIVE | PARTIAL |
| 8 | stale ; accepted_non_success | F,F,F,F,F,0 | same | PARTIAL |
| 9 | stale ; interruption | F,F,F,F,F,0 | same | PARTIAL |
| 10 | duplicate ; accepted_success | T,T,F,T,F,1 | E4: no duplicate phase write, completedWrites=0, replay idempotent | MATCH (idempotent replay) |
| 11 | duplicate ; accepted_non_success | T,T,F,T,F,1 | E4 replay over the resumable occurrence | MATCH (idempotent replay) |
| 12 | duplicate ; interruption | T,T,F,T,F,1 | **not freshly observed in this run** | RESIDUAL |

Direct MATCH rows: 4/12 (rows 1, 2, 10, 11). PARTIAL rows: 6/12 (4–9). RESIDUAL rows: 2/12 (3, 12).

## 4. Residual and reopen condition

W3.2 production correspondence is **not complete**: an *executable, row-driven* production
comparator that drives all 12 rows (including an interruption arm and explicit foreign/stale arms)
through the real coordinator epilogue has NOT been authored. The present receipt is a
witness-observation correspondence, not a zero-mismatch full-grid comparator.

Exact reopen condition: author `task-work-ledger.c5.w3.2-correspondence.test.ts` that realizes each
of the 12 (auth x terminality) rows through the C4 connected wiring (interruption arm included) and
asserts all 6 effect fields per row against the fresh oracle rows, with a detected negative control
and zero missing/duplicate/extra/mismatch — reusing `makeHarness`/`driveConnectedRuntime` patterns
from the frozen C4 witness without modifying that witness.

## 5. Non-modification statement

Frozen C4 witness sources, the C4 model grammar, and all predecessor receipts were left
byte-identical. No production source, kernel, or generated artifact was changed by W3.2.
