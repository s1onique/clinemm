# W0 — integration and custody gate (read-only)

ACT_ID=ACT-CLINEMM-AA-05-10-C1-INTEGRATION-AND-EXECUTABLE-REGRESSION-CLOSURE-01
GATE_RESULT=NOT INTEGRATED — integration pending, operator action required
DISPOSITION=D4 AA05_10_C1_INTEGRATION_PENDING_OR_CUSTODY_UNESTABLISHED

## 1. Checkouts discovered (2026-12-22, read-only)

| Checkout | Branch | HEAD | TREE | Worktree | AA-05-10 content |
| --- | --- | --- | --- | --- | --- |
| `.../SPbNIX/clinemm` (canonical packaging candidate) | main | `90a2649c8b96a506f664335cf86ba4036fd0cdec` | `a40cdb7fc4cfd1e4892d0d0d75780a7b6bc4fb2c` | clean, `main...origin/main [ahead 3]` | ABSENT |
| `.../SPbNIX/clinemm-fourth` (source/evidence custody, this checkout) | main | `2366de6ecf07c1bc92b61678299a877bd70bbb8a` | `a665b39612091ff2474b2220e73765871da20732` | clean, `main...origin/main` | PRESENT |
| `.../SPbNIX/clinemm-review` | main | `30d71d96eede50317f59e8b6cd77600fbaba181e` | — | clean | ABSENT |
| `.../SPbNIX/clinemm-second` | main | `972a5ef22b98e8fd3752b7f96a247584a7b0e1bb` | — | dirty, 4 modified tracked files | ABSENT |
| `.../SPbNIX/clinemm-third` | main | `832855cc51770cac7c71351b92d0f274f2aaaf59` | — | staged adds under a different ACT | ABSENT |

Both `clinemm` and `clinemm-fourth` have `origin = git@github.com:s1onique/clinemm.git`.
`clinemm` also carries an `upstream = https://github.com/cline/cline.git` remote.

## 2. Active Git operations and protected stashes (preserved, untouched)

- `clinemm`: no `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `rebase-merge`, `rebase-apply`, `BISECT_LOG`.
  Protected stashes preserved: `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency`.
  Foreign worktrees: 14 registered under `/private/tmp/...` (13 marked prunable), including one residual `/private/tmp/c5-baseline` not marked prunable. None erased or pruned.
- `clinemm-fourth`: no active Git operations.
  Protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`.
  Foreign worktrees: 4 registered under `/private/tmp/...`, all marked prunable. None erased or pruned.

No fetch, pull, cherry-pick, merge, reset, remote update, stash pop, push or force-push was performed. No worktree was erased.

## 3. Proof that AA-05-10 is absent from the canonical packaging checkout

Commands run read-only in `.../SPbNIX/clinemm` at HEAD `90a2649c8b96a506f664335cf86ba4036fd0cdec`:

- `git cat-file -t 069db648f314a805a28758660fb5f454799f7e72` → `fatal: git cat-file: could not get object info` (object absent)
- `git cat-file -t 2366de6ecf07c1bc92b61678299a877bd70bbb8a` → `fatal: git cat-file: could not get object info` (object absent)
- `git cat-file -e HEAD:apps/vscode/src/sdk/structured-data-inspection-tool.ts` → ABSENT
- `grep -rl 'inspect_json' --include='*.ts' --include='*.json' --include='*.proto' --include='*.dfy' .` → no matches
- `ls -d .factory/evidence/ACT-CLINEMM-AA-05-10*` → no matches
- `grep -rln 'structured-data-inspection\|StructuredData\|structuredData'` → no matches
- `apps/vscode/src/sdk/structured-data-inspection.ts` → ABSENT

Commands run read-only in `.../SPbNIX/clinemm-fourth`:

- `git cat-file -t 90a2649c8b96a506f664335cf86ba4036fd0cdec` → `fatal: Not a valid object name` (canonical HEAD object absent from this object store)
- `git merge-base --is-ancestor 90a2649c8b96a506f664335cf86ba4036fd0cdec HEAD` → fatal (unknown object)

Therefore common history must NOT be presumed beyond the divergence point; the two lineups are independent local lineages after `f4cb5f80df923b38f6fa9b4b9658bb093d44c033` (ACT-CLINEMM-AA-05-09 evidence addendum).

## 4. Lineage divergence

- `clinemm` (canonical) — 3 local commits after the common base:
  - `68e1ab314` ACT-CLINEMM-OPD-01-C5-C4: AA-05-09 SdkController drift successor manifest + semantic conservation witness (W1)
  - `c34420b6b` ACT-CLINEMM-OPD-01-C5-C4: evidence-only successor (W0–W2 receipts, D2 partial)
  - `90a2649c8` ACT-CLINEMM-OPD-01-C5-C4: refresh hygiene receipt + SHA256SUMS on final committed subject
- `clinemm-fourth` (custody) — 2 commits after the common base:
  - `069db648f314a805a28758660fb5f454799f7e72` (tree `c5a2af7e3745b44cf1f8d6ee0c2fad7acbfaa9e9`) ACT-CLINEMM-AA-05-10: pure bounded structured-data inspection kernel + inspect_json read-class tool + dogfood reachability + Dafny model/oracle/comparator — 11 files, +1976/−1
  - `2366de6ecf07c1bc92b61678299a877bd70bbb8a` (tree `a665b39612091ff2474b2220e73765871da20732`) ACT-CLINEMM-AA-05-10: evidence manifest — 17 files, +350

`clinemm-fourth` `refs/remotes/origin/main` = `2366de6ecf07c1bc92b61678299a877bd70bbb8a`, so the accepted AA-05-10 lineage is present on that clone's tracking ref; the canonical clone's `main` is ahead 3 over its own `origin/main` and does not carry those objects.

## 5. Changed-file inventory of the accepted AA-05-10 source commit

`069db648f314a805a28758660fb5f454799f7e72` (tree `c5a2af7e3745b44cf1f8d6ee0c2fad7acbfaa9e9`):

```
apps/vscode/src/sdk/dogfood-feature-activation.ts  |  43 ++
apps/vscode/src/sdk/dogfood-feature-profile.ts     |  36 ++
apps/vscode/src/sdk/sdk-tool-policies.ts           |   4 +
apps/vscode/src/sdk/structured-data-inspection-tool.ts | 172 +++++++
apps/vscode/src/sdk/structured-data-inspection.test.ts | 288 ++++++++++
apps/vscode/src/sdk/structured-data-inspection.ts   | 504 +++++++++++++++++
apps/vscode/src/sdk/vscode-runtime-builder.ts       |  16 +-
tools/formal-verification/aa0510.correspondence-check.ts            | 214 ++++++++
tools/formal-verification/aa0510.correspondence-harness.dfy         |  61 ++
tools/formal-verification/aa0510.correspondence-observe.ts          | 177 +++++
tools/formal-verification/aa0510.repository-inspection-workflow.dfy  | 462 ++++++++++++++++++++
```

## 6. Integration overlap assessment (operator-action input, no integration performed)

Four of the AA-05-10 source files also appear in the canonical OPD-01-C5-C4 delta set (`apps/vscode/src/sdk/dogfood-feature-profile.ts`,
`apps/vscode/src/sdk/dogfood-feature-activation.ts`, `apps/vscode/src/sdk/sdk-tool-policies.ts`,
`apps/vscode/src/sdk/vscode-runtime-builder.ts`). Integration is therefore NOT a fast-forward; it requires a real operator-approved merge/apply with conflict review. This ACT performs none of it.

## 7. Parent identities (read-only observation)

- Parent source subject: `069db648f314a805a28758660fb5f454799f7e72` / tree `c5a2af7e3745b44cf1f8d6ee0c2fad7acbfaa9e9`
- Parent evidence subject: `2366de6ecf07c1bc92b61678299a877bd70bbb8a` / tree `a665b39612091ff2474b2220e73765871da20732`
- Parent evidence root: `.factory/evidence/ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01/` — 16 files + `SHA256SUMS`
- Parent manifest verification: `shasum -a 256 -c SHA256SUMS` → all 16 entries `OK`, `EXIT=0` (see `parent-manifest-verification.log`). No parent/predecessor receipt was modified.

## 8. Conclusion

The accepted AA-05-10 content and its evidence exist only in the custody checkout; the operator-selected canonical packaging candidate does not contain them in any form, and the two lineages have diverged. Per ACT W0, this ACT stops at the integration gate with D4.


