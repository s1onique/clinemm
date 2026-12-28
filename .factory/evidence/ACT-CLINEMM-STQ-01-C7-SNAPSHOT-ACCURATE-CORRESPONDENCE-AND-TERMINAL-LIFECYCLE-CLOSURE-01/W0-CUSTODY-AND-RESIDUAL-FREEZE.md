# STQ-01-C7 W0 — custody and residual freeze

ACT: `ACT-CLINEMM-STQ-01-C7-SNAPSHOT-ACCURATE-CORRESPONDENCE-AND-TERMINAL-LIFECYCLE-CLOSURE-01`
`PRODUCTION_DELTA = NONE` (mandatory). Evidence class: **REAL_PRODUCTION_SEAM**, NOT LIVE.

## 1. Custody at entry (measured, read-only)

| fact | value |
| --- | --- |
| root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| status (entry) | clean — `git status --short --untracked-files=all` produced no output |
| ENTRY_HEAD | `e7521db8322e2b03192a06ca7130ab0b1c2b6701` |
| ENTRY_TREE | `395633ade70e8cec239be4cb7d8bd43c535ebeea` |
| active Git operation | none (no `MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG`, `rebase-merge`, `rebase-apply` in `.git`) |
| protected stashes | 2 — `stash@{0} On main: daf01-wip`, `stash@{1} WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` |
| worktrees | primary + 16 registered (`/private/tmp/c14-w0` present; 15 prunable registrations pointing at removed locations) |

`ENTRY_HEAD` / `ENTRY_TREE` equal the C6 final custody observation recorded in the ACT
(`e7521db8322e2b03192a06ca7130ab0b1c2b6701` / `395633ade70e8cec239be4cb7d8bd43c535ebeea`).
No tracked dirt, no unexplained frozen-source drift, no pull/rebase/reset/stash-pop/push.

## 2. Predecessor invariants validated

* C5 generated E3.1 vendor artifact and the frozen model
  `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` present and
  UNMODIFIED by this ACT (verified `22 verified, 0 errors`, `dafny audit` 0 findings).
* C4 epilogue model `tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy`
  present and UNMODIFIED (`20 verified, 0 errors`, `dafny audit` 0 findings).
* C6 evidence retained unchanged under
  `.factory/evidence/ACT-CLINEMM-STQ-01-C6-FINAL-CONNECTED-CONSUMPTION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/`.
* C5 evidence retained unchanged under
  `.factory/evidence/ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01/`.

## 3. Bounded frozen input inventory (named, no broad recon)

Formal inputs:

* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy`
* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.oracle-harness.dfy`
* `tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy`
* `.factory/evidence/ACT-CLINEMM-STQ-01-C6-.../w3/stq01c5.e31.oracle-rows.fresh.txt` (original 512 keys)
* `.factory/evidence/ACT-CLINEMM-STQ-01-C5-.../w3/stq01c5.c4-epilogue.oracle-rows.fresh.txt` (12 rows)

Production seams inspected (read-only, NOT modified):

* `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — `consultE31BarrierForFacts`
  (L3436-3665) and `enqueueCompletionContinuationIfHeld` (L4862-5401)
* `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts`
* `apps/vscode/elm/deferred-completion-barrier/src/{Domain,Policy,Codec}.elm`

Comparator / witness inputs:

* `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
* `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts`
* `apps/vscode/src/sdk/__tests__/task-work-ledger.marker-independent-owned-result-entitlement01.c5.w2.test.ts`
* `apps/vscode/src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts`

## 4. Ledger admission

Distinct admitted items `W0`, `W1`, `W2`, `W3` plus the incumbent `repository-hygiene` and
`extension-typecheck` items; `root` coordinates (not a surrogate for the implementation).
Work admission is retained through the final receipt/evidence seal.
