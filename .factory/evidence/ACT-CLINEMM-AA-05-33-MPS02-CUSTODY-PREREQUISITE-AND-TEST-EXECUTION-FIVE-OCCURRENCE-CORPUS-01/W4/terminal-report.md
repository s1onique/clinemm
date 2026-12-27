# ACT-CLINEMM-AA-05-33 — terminal report (W4)

## Outcome: **D2 — AA05_33_CORPUS_APPENDED_BOUNDED_QUALIFICATION_GAP**

The 103-row corpus append is valid and the bounded source qualification is green, but the
mandatory W3 formal mutation/correspondence gates and the full AA-05 targeted suite roster
were NOT executed in this session. This is NOT D1.

## Subject

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (clean `main`)
- Predecessor observed at preparation: `2c78a5400b147e540245f111b7ab976aecf743ac` / tree
  `9739ce368830ac06e6184cda585a7c38650d34d2` (observation only, never an admission SHA)
- Discovered working subject at execution: `0ef43ea0516991e70fdc306496116600e0a7f10c`
  / tree `5247d000e419c818338bb56e9bdcf684f8ecd6bb`, working tree clean
- Stashes preserved: `stash@{0}` (`daf01-wip`), `stash@{1}`; 15 pre-existing prunable worktrees
  untouched. No stash/clean/reset/rebase/checkout/push was performed.

## W0 — admission and corpus append (DONE, committed)

- Builder staged at `w0/append-occurrences.mjs` (identical to the companion
  `append-aa0533-cohort-x.mjs`, sha256 `98e62f8d5b36bd6384183161c2f29a326f84892813be2f5f6ae46e31dfd589ed`).
- Predecessor ledger sha256 verified `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727`
  (98 occurrences, schema `aa0531.workload-occurrence-ledger.v1`).
- Builder run with the operator-stated Node (`/opt/homebrew/bin/node`) produced
  `w0/workload-ledger.json` sha256 `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d`
  (matches the preparation candidate exactly). Log: `w0/append-run.log`
  (`previous:98, added:5, total:103, historical_waits:UNKNOWN, production_delta:NONE`).
- Independent validator `w0/validate-occurrences.mjs` verdict **ACCEPTED**:
  rows 103, unique keys 103, first 98 rows deep-equal in order AND field order,
  cohort X roster exactly `X01..X05` once each, `per_cohort.X = 5`, per-cohort sum 103,
  6 supporting observations excluded, predecessor digest unchanged, historical unknowns
  intact. 11 executable negative controls all DETECTED (wrong predecessor SHA, duplicate
  row, six-row false count x2, pending->approved relabel, skipped->success relabel,
  fabricated terminal identity, supporting observation promoted, predecessor row mutated,
  predecessor field order changed, predecessor exclusion roster altered).

## W1 — row matrix (DONE)

`w1/row-matrix.md`. Dispositions: X01 SOURCE_COVERED + EXPECTED_AUTHORITY_REFUSAL;
X02 EXPECTED_AUTHORITY_REFUSAL (+ SOURCE_COVERED readiness route); X03 SOURCE_COVERED
(positive + negatives) + EXPECTED_AUTHORITY_REFUSAL (neighbouring external directory);
X04/X05 SOURCE_COVERED (receiving seam) + EXPECTED_AUTHORITY_REFUSAL (pipe composition).
No avoidable workflow gap reproduced; production delta **NONE** (no W2 repair, no RED).

## W2 — not entered

No distinct P0/P1 implementation defect was established, so no repair was attempted.

## W3 — executable witnesses (green, partial formal coverage)

New witnesses (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL — never LIVE):

- `sdk/packages/core/src/runtime/command-policy/aa0533.cohort-x.composed-shape.witness.test.ts`
  — **8/8 passing**: composed X01..X05 shapes never ALLOW (manual and safe-only); cwd
  respelling (`bun --cwd apps/cli ... | tail -45`) yields the same non-ALLOW decision as the
  `cd` form; `tail -30` vs `tail -45` yields the same decision kind AND the same reason;
  structured argv envelope `{commands:[{command,args}]}` parses as one subject (not a
  composition) and stays non-ALLOW.
- `apps/vscode/src/sdk/aa0533.cohort-x.witness.test.ts` — **8/8 passing**:
  X01_CUSTODY_FACTS, X01_CUSTODY_NOT_READINESS, X02_EXTERNAL_PATHS_NOT_ADMITTED,
  X03_CANDIDATE_NEVER_MINTS (forged look-alike refused; real mint -> producer -> provider ->
  consumer records `VERIFIED_AVAILABLE`), X03_CONTEXT_MISMATCH (context_changed + revocation
  falls back to UNKNOWN), X04_REFUSAL_NO_DISPATCH (measured 0 prepare, 0 fixture start),
  X04_APPROVED_EXACTLY_ONCE + X05_SECOND_SUBMISSION_INDEPENDENT (approval alone is not
  dispatch; matched approval -> exactly 1 prepare + 1 fixture start; a distinct second
  submission gets its own pending id and no inherited dispatch; duplicate settlement returns
  `false` and re-dispatches nothing), X04_NONZERO_PRODUCER_EXIT (bounded stdout delivered
  while `[Command exited with code 2]` surfaces; terminal snapshot exitCode = 2).

Formal verification (freshly executed this session — `dafny verify`, Dafny 4.11.0):

| Model | Result |
| --- | --- |
| `aa0532c4c3.w02-receiving-projection.dfy` | exit 0 — 24 verified, 0 errors |
| `aa0531c1.generic-prerequisite-verification-composition.dfy` | exit 0 — 67 verified, 0 errors |
| `aa0524.context-bound-toolchain-readiness.dfy` | exit 0 — 41 verified, 0 errors |

NOTE: these three `dafny verify` invocations reported exit code 0 with the verifier summary
above while the command wrapper also emitted `CONTAINMENT_UNAVAILABLE`. The verifier output
is recorded; the containment diagnostic is reported as an unresolved observation.

## W4 — gates executed

| Gate | Result |
| --- | --- |
| Repository hygiene (`check-repository-hygiene.ts`) | PASS — 28826 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| Extension typecheck (`apps/vscode` `bun run check-types`) | exit 0 |
| Pre-commit biome (lint/format on staged files) | PASS (after removing unused imports) |
| Core incumbent policy suite `structured-command-risk.cd-cwd-authority.test.ts` | 23/23 passed |
| Commit | `bd3713d47bf2058f684902f8712d6936dcd972bb` (evidence + witnesses; `git status --short` empty after the commit) |

## Unresolved gates (why this is D2, not D1)

1. Semantic mutation campaign on the applicable contract locations was NOT executed. Only the
   purely-ledger mutants (duplicate admission / denominator inflation / relabel) were killed,
   by the executable append validator's negative controls, as the ACT allows.
2. The compiled/translated Dafny oracle over a selected finite keyed panel with the strict
   correspondence comparator against independently measured receiving-seam fields was NOT
   executed. No declared correspondence rows are preserved in this session.
3. `dafny audit` on the applicable models was NOT executed (only `dafny verify`).
4. The targeted AA-05-15/19/21/24/26/31/32 suite roster was NOT run in full; only the one
   core command-policy suite above was run as an additional incumbent check.
5. Scoped lint was exercised only through the pre-commit biome hook on the staged file, not
   as an explicit ACT-selected lint invocation.
6. `CONTAINMENT_UNAVAILABLE` diagnostic on the three `dafny verify` wrappers is unresolved.

## Reopen criterion

Reopen to reach D1 by: (a) executing the mandated semantic mutants against the applicable
model/production seam locations with per-mutant receipts; (b) running `dafny audit` and the
compiled oracle plus the strict comparator over the declared finite keyed panel with
independently measured rows; (c) running the AA-05-15/19/21/24/26/31/32 targeted suites and
an explicit scoped lint; (d) resolving or explicitly qualifying the `CONTAINMENT_UNAVAILABLE`
observation on the verifier wrapper. No production source change is required by the current
evidence.

## Totals

Denominator **103** (98 frozen + 5 cohort X). Source-covered: X01 (custody route), X03
(verification route), X04, X05; expected authority refusal: X01 composed card, X02, X03
neighbouring external directory, X04/X05 composition; reproduced gap: 0; indeterminate: 0;
direct executable correspondence: 0 declared oracle rows in this session; historical
unknown: all historical identities, wait durations and digests; **LIVE=NOT_OBSERVED**. No
measured friction savings and no live approval-card reduction are claimed.
