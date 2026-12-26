# ACT-CLINEMM-IWAD-01-C3 — COMPOSED FIRST-TURN WITNESS (P/N) RECEIPT

ACT: `ACT-CLINEMM-IWAD-01-C3-COMPOSED-FIRST-TURN-WITNESS-ONLY-01` (IWAD-01-C3)
Disposition: **D1 IWAD01_C3_COMPOSED_WITNESS_EXECUTED_RED_CAPTURED**
PRODUCTION_DELTA: **NONE** (test-only addition + this receipt). FORMAL_MODEL_DELTA: NONE.

## Entry custody (short)

- root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, origin
  `git@github.com:s1onique/clinemm.git`, branch `main`, ENTRY HEAD
  `68c31b9531ed0dcabd77ab0e99afe6e6e1f290b3`, ENTRY tree
  `089c3d9a24152f89917feda1f4b3f9d941316160`.
- Tracked tree clean at entry; one preserved stash `stash@{0}` (SEP01-baseline-vscode),
  untouched; no branch switch, no push.

## Executed subject

- Added (test-only):
  `apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts`
- FIRST execution (pre-commit working-tree bytes): sha256
  `c87936d6918077c1c3464a5ccbfc073c69f15a2c2ed6ab031ad34f4396343a32`.
  The commit hook (`biome check --write --staged`) REFORMATTED the file, so the
  committed blob is `b4e70242593bd543dc44211b1ced5cc382673606` (file sha256
  `9dd88d3b66766b0bc5eb2727e6410e43de91989ef321cb7984ec1a9f6efa68db`).
- BOTH runs were therefore REPEATED on the COMMITTED bytes at HEAD
  `6e90e96d09180320a18d0abb4477caafb0795ef6` (tree
  `db2dbf2b7d313599dde0616ef46c498894891da0`), with identical outcomes:
  default exit 0 (`6 passed | 2 skipped`), RED probe exit 1 (`2 failed | 6 passed`).
  The committed test bytes ARE the exercised bytes. Production sources are
  unchanged, so the exercised production bytes are the ENTRY tree bytes.

## Commands (actual)

Default suite run:
`bun run --cwd apps/vscode test:vitest src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts`
→ exit **0**, `Tests 6 passed | 2 skipped (8)` (the two RED probes are isolated, not weakened).

RED probe run:
`IWAD01C3_RED_PROBE=1 bun run --cwd apps/vscode test:vitest src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts`
→ exit **1**, `Tests 2 failed | 6 passed (8)` — P1 and P2 fail, N1/N2 and the four
OBSERVED characterization cases pass.

## Observed rows (SYNTHETIC_REAL_PRODUCTION_SEAM)

Effective bits resolved through the real resolver
(`applyDogfoodFeatureActivationProfile` → `resolveIwadInitialAllocationEnabled`,
`resolveTwlCapabilityEnabledFromProfile("twl-work-plane-admission")`,
`resolveRepositoryInspectionEnabled`): profile `dogfood`, explicit overrides
`CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION` = 1/0, `CLINEMM_TWL_WORK_PLANE_ADMISSION=1`,
`CLINEMM_REPOSITORY_INSPECTION=1`. All three resolved ON for P; only IWAD OFF for N.

Fresh-attach committed state (identical in all four runs):
`status.kind=initialized, suspended=false, activeItemId=null, quantum.roundsUsed=0,
items=[root: state=in_progress, charged=0, yieldCount=0, expiryCount=0, renewalCount=0]`,
revision 1, engineeringRevision 1. `selectUniqueInitialTarget` → `{kind:"unique", itemId:"root"}`.
`isGenuineInitialLedgerState` → **false** (the root is NOT `pending`).

| case | variant | effective IWAD | owner at `stream(request)` entry (turn 1) | host initial-allocation commits before first dispatch | model select / breakdown | first-round charge | inspect_git admission | executor entries | test exit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | parallel batch | ON | `null` | 0 | 0 / 0 | none (`[]`) | skipped, `twl_work_plane_admission_denied: no item owns the execution quantum` | 0 | FAIL |
| P2 | inspect_git only | ON | `null` | 0 | 0 / 0 | none (`[]`) | skipped, same denial | 0 | FAIL |
| N1 | parallel batch | OFF | `null` | 0 | 0 / 0 | none (`[]`) | skipped, same denial | 0 | PASS |
| N2 | inspect_git only | OFF | `null` | 0 | 0 / 0 | none (`[]`) | skipped, same denial | 0 | PASS |

Additional observed facts: `turnStartedEvents=2`, `ownerlessRounds=2`,
`ownerlessRoundObservations=2`, `committedActiveItemId=null`,
`inspectGitResults=[]`, `runtimeOutcome="returned"`, `unexpectedError=null`.
In the parallel batch the control-plane `task_work_ledger(inspect)` entry WAS
admitted (`skipped=false`) while `inspect_git` was refused.

## Discriminatory observation (cause of the composed RED)

`session-host.ts` `isGenuineInitialLedgerState` (L6013) requires **every** item to
be `pending`; the real production attach
(`attachTaskWorkLedgerForStartedSession` → real coordinator → compiled Elm
`initialize`) commits the single root item already in state `in_progress` with
`activeItemId: null`. The IWAD precondition is therefore unsatisfiable on a
freshly attached production ledger, `ensureInitialWorkAllocation` returns before
any transition (`L6082`), and the composed first turn reproduces the
incident-shaped ownerless denial EVEN WITH the capability effectively ON.

The IWAD incumbent witness (`task-work-ledger.initial-work-allocation-determinism01.iwad01.test.ts`)
proves the two pure predicates only, against hand-constructed `pending` snapshots;
it never exercises the composed runtime and therefore cannot see this.

## Witness-admission gates actually run (after the witness executed)

- `bun factory/scripts/check-repository-hygiene.ts`
  → **PASS**: `repository-root hygiene gate PASS: 28360 tracked paths, 0 ephemeral
  root fixtures, 0 non-portable tracked paths (committed tree blobs=28359, tree
  entries=32592)` — run on the committed subject at HEAD
  `6e90e96d09180320a18d0abb4477caafb0795ef6`.
- `bun run --cwd apps/vscode check-types` → **exit 0** (no diagnostics), run on the
  same committed subject.

No new runtime capability was added (test-only), so no dogfood-registry change
and no feature-conservation run was required.

## Residual next action

C3 stops at the observed result. The bounded next wave is a REPAIR decision for
the IWAD precondition (the initial-allocation precondition must be satisfiable by
the real freshly-attached production state — or the capability's precondition and
its kernel/attach contract must be reconciled), not a C3 action. No claim that
C2 Q01–Q12, formal/Dafny verification or source gates are closed.

Historical effective IWAD bit remains `UNAVAILABLE_FROM_TRACE`; no new hunt.
C1/C2 evidence untouched.
