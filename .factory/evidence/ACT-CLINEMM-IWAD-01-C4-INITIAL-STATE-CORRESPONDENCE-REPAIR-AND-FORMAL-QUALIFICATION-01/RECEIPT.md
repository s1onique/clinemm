# ACT-CLINEMM-IWAD-01-C4 — INITIAL-STATE CORRESPONDENCE REPAIR (bounded)

Short ID: IWAD-01-C4 · Date: 2026-12-26
Disposition: **D2 — IWAD01_C4_BOUNDED_RESIDUAL_QUALIFICATION_GAP**
(genuine minimal repair delivered; RED→GREEN→ablation executed; W2 Q01–Q12,
W3 formal verification/audit/semantic mutants/executable correspondence and the
W4 broad gate set remain UNMET — see "Outstanding").

## W0 — custody and genuine RED replay

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, branch `main`
- ENTRY_HEAD `59c60cfc133099174d7598bd817b8cd001b2e994`
- ENTRY_TREE `59f84d652cbe5f2b749fa7e1685c04dcb8b61508`
- Working tree clean at entry (`git status --porcelain` empty); no operation
  markers; stashes preserved untouched (`stash@{0}` daf01-wip, `stash@{1}` WIP on main).
- C3 witness identity verified against the trust anchor:
  - `git hash-object` = `b4e70242593bd543dc44211b1ced5cc382673606` (matches C3 blob)
  - `shasum -a 256` = `9dd88d3b66766b0bc5eb2727e6410e43de91989ef321cb7984ec1a9f6efa68db` (matches C3 raw digest)
  - C3 evidence root preserved unchanged.
- RED replay command (unchanged source):
  `IWAD01C3_RED_PROBE=1 bun run --cwd apps/vscode test:vitest src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts`
  → exit 1, **2 failed / 6 passed**.
  P1 and P2 FAIL with `initialBoundary.genuine=false`,
  `decision={kind:unique,itemId:root}`, snapshot
  `initialized / suspended=false / activeItemId=null / roundsUsed=0 / root.state=in_progress`
  (charged 0, yield 0, expiry 0, renewal 0), `ownerAtProviderDispatch=[null,null]`
  at revision 1, `hostAllocationCommitsAtFirstDispatch=0`,
  `committedActiveItemId=null`, `ownerlessRounds=2`, `inspect_git` admission skipped
  with `twl_work_plane_admission_denied: no item owns the execution quantum`,
  `inspectGitExecutorEntries=0`. N1/N2 PASS with the same ownerless refusal under
  effective IWAD OFF. This is exactly the established cause.

## W1 — minimal bounded predicate repair

Production delta: **one function in one file**
`apps/vscode/src/sdk/task-work-ledger/session-host.ts`
(pre-repair/pre-ablation digest `bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658`).

Cause: the predecessor `isGenuineInitialLedgerState` required every committed item
to be `pending`. `Transition.rootItem` seeds the immutable coordinating root
`state = InProgress`, so the REAL Elm initialization image could never satisfy it
and `ensureInitialWorkAllocation` returned before candidate selection.

Correction (incumbent committed facts only; no Elm change, root stays `InProgress`):
- added `initialLedgerTransitionId(sessionId)` = `` `${sessionId}:1:initialize` ``
- `isGenuineInitialLedgerState` now requires: `status.kind === "initialized"`,
  `!suspended`, `activeItemId === null`, `quantum.roundsUsed === 0`, non-empty
  `sessionId`, `revision === 1`, `lastTransitionId === sessionId:1:initialize`
  (bound to session + revision + operation, so `Transition.restoreSnapshot` at
  revision 1 stamps `:1:restore_snapshot` and cannot match), a unique item
  `itemId === "root"` with `parentItemId === null` and `state === "in_progress"`,
  every other item `pending`, and per-item `chargedRoundIds` / `yieldCount` /
  `expiryCount` / `renewalCount` all zero.

Preserved untouched: `selectUniqueInitialTarget` (no root/name/order preference),
the one-attempt-per-activation bound, `coordinator.selectItem` → Elm `select_item`,
event dispatch, feature profile, work-plane guard, admission and accounting.

Test deltas (assertions preserved):
- `...c3-composed-first-turn.test.ts`: removed `describe.skipIf(!RED_PROBE_ENABLED)`
  from the two former RED positives (now normal-suite); migrated the two
  `OBSERVED ... IWAD ON` rows from old-bug assertions to truthful repaired-state
  assertions. Original positive/negative assertions unchanged.
- `...iwad01.test.ts`: fixtures migrated from the fictitious pending-root /
  bare `"initialize"` to the genuine Elm image (`root in_progress`,
  `session:1:initialize`); added `committedSnapshot`. The A13
  "in_progress never initial" assertion was REPLACED (not deleted) by real
  restore-at-revision-1, resume, post-selection-relinquished,
  missing/foreign-identity, non-root-`in_progress` and root-lineage witnesses.

### GREEN (measured, restored candidate bytes)

`bun run --cwd apps/vscode test:vitest <c3 witness> <iwad01 witness>` → exit 0,
**31 passed / 31** (C3 8 + iwad01 23).

P1/P2 (effective IWAD ON): `initialBoundary.genuine=true`;
`ownerAtProviderDispatch=["root","root"]` at revisions [3,4];
`hostAllocationCommitsAtFirstDispatch=1`, `hostAllocationCommitsAfterRun=1`;
`modelSelectProposals=0`, `modelBreakdownProposals=0`, `modelCommittedSelections=0`;
`committedActiveItemId=root`; `ownerlessRounds=0`; `inspect_git` admission
`skipped=false`, `ownerAtAdmission=root`; `inspectGitExecutorEntries=1` with
`status=complete`, `branch=main`, `authorityApplied=true`.
N1/N2 (effective IWAD OFF) unchanged: ownerless, 0 allocation commits, admission
denied with the ownerless denial, `inspectGitExecutorEntries=0`.

### Necessity / ablation (isolated single-change control)

Only the predecessor all-pending predicate was reinstated; everything else
identical. Same composed P/N, same transport/authority/fixtures →
**4 failed / 4 passed**: P1, P2 and both `OBSERVED-ON` rows failed with exactly
the prior defect (`genuine=false`, `ownerAtProviderDispatch=[null,null]`,
`hostAllocationCommitsAtFirstDispatch=0`, `ownerlessRounds=2`, admission denied,
`inspectGitExecutorEntries=0`); N1/N2 unaffected (still passing).
Candidate bytes restored; digest re-verified
`bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658`; GREEN rerun
→ 31/31.

## W4 — gates actually executed on the candidate

- `bun run verify:repository-hygiene` → PASS
  (28371 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- Extension typecheck `tsc --noEmit -p apps/vscode/tsconfig.json` → exit 0, no diagnostics.
- Focused witnesses GREEN (31/31, above).

## Outstanding (exact, unmet) — why this is D2, not D1

Not executed in this bounded pass; each is a named load-bearing obligation:

- **W2 Q01–Q12 residual matrix.** Q01/Q02 are substantially evidenced by the C3
  GREEN and the ablation above; Q03 (profile/override resolver),
  Q04 (initial-spec candidate cardinality on real transitions),
  Q05 (blocked/unresolved/pending-verification, suspension/terminal),
  Q06 (owned / yield / expire / renew / restore-at-rev-1 / resume),
  Q07 (kernel refusal), Q08 (registration/commit ordering),
  Q09 (repeated round), Q10 (foreign/stale identity, cancellation),
  Q11 (direct ownerless `inspect_git` + another ordinary tool; unauthorized path
  with an owner), Q12 (IWA-01 grace/recovery/renewal conservation) have no
  newly executed receipts for the repaired predicate.
- **W3 formal obligations F1–F5.** No new Dafny model/lemma, no `dafny verify`
  receipt, no audit, no model hashes for this predicate.
- **W3 semantic mutants M1–M7.** Not executed as single-change mutant controls
  (the ablation covers only M1's shape).
- **W3 executable correspondence.** No compiled verified oracle / row comparator
  run for the repaired predicate against compiled Elm transitions.
- **W4 broad qualification.** Full extension `check-types` (protos + compat +
  webview), `lint`, full-extension `test:vitest`, and the applicable mandatory
  formal routes were NOT run; only the hygiene gate, the plain extension
  typecheck and the two focused witnesses were executed.

Exact reopen condition: execute Q03–Q12 receipts, F1–F5 Dafny verify + audit,
M1–M7 mutant controls and the executable correspondence comparator on this
committed subject, then the canonical full extension gates.

## Attribution and handoff

- Historical effective activation of the originally reported instance remains
  UNAVAILABLE_FROM_TRACE; independent of this repair.
- Incident source `dc6427ae55869778e14916ebaa4d9ef18522b603`; C1/C2 attribution open.
- No VSIX build/package/install or GUI launch was performed by the agent.
  Artifact and live dogfood qualification: **NOT_EXECUTED** (operator-owned).
  Manual check: fresh ACT under actual effective IWAD/admission/inspection
  settings on the operator-built installed version, then observe the first tool
  admission and the ledger counters.
