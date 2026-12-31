# ACT-CLINEMM-IEBC-01-C9-C3 — W0 CUSTODY (local, authorized checkout)

Observed 2026-12-31 in the sole authorized execution root. Local observations
only; no sibling repository was inspected or executed.

## Authorized root and Git identity

- Authorized execution root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`; remote `origin` = `git@github.com:s1onique/clinemm.git` (canonical equivalent)
- ENTRY_HEAD  = `70b427b2b7f2bd037cff2643e0b457e351437459`
- ENTRY_TREE  = `58c9c12c65947d1d914e18f6d6aedee2961c30d9`
- `git status --porcelain=v1` line count = **0** (clean tracked + index + untracked)
- `git stash list` = `stash@{0}: On main: SEP01-baseline-vscode` (protected stash
  preserved; no pop/reset/clean/checkout performed)
- `git worktree list` = this checkout at `70b427b2b [main]` plus four `prunable`
  entries under `/private/tmp/*` (not this root, untouched)
- Git operation markers: `MERGE_HEAD`, `REBASE*`, `CHERRY_PICK_HEAD`, `BISECT*`,
  `REVERT_HEAD`, `index.lock` all absent. A stale `.git/AUTO_MERGE` object-name
  file is present as inert residue; it is not an in-progress operation marker and
  was not touched.

No unexpected tracked or staged dirt was present. `HALT_CUSTODY` was not triggered.

## Predecessor acceptance (preserved byte-exact, evidence not fresh authority)

- Subject `iebc01.c9.composed`; binding kind `iebc01-c9-composed-proof-receipt`;
  scope `IEBC01_C9_COMPOSED_SOURCE_QUALIFICATION`.
- Acceptance `ACC-CQ03-IEBC01-C9-COMPOSED-02ff0fb767e3`
  (`supersedesAcceptanceId: null`), schema `IEBC01_C9_COMPOSED_QUALIFICATION_RECEIPT` v1.0.0.
- Receipt `.factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01/invocation-d837fa39c742/campaign-receipt.json`
  SHA-256 = `b56441cfbb45dbbcd19499b1a7add5b2869e021ec14c00d6398aa6e4da1c8673`
  (re-observed locally, matches the reported value).
- Input fingerprint `0b6f56a2227948647737e06051f681f414c8b65cb7753238aaece59c9d83ee3f`.
- Qualified commit `d837fa39c7428b348c4e84f2b8399ae55da72e5e`,
  tree `7baf065226f5aed3c1077ae103508301a2693bfd`.
- C9-C2 accepted phase artifacts present under `invocation-d837fa39c742/phases/{Q,F,M,X,ADVERSE}`.
  The committed X phase contains `comparator.json`, `negatives.json`, `oracle.json`,
  `producer.json`, `producer-collector.json` (15786 bytes) and `summary.json`.
  `producer-collector.json` is committed at ENTRY_HEAD but is NOT part of the
  hash-bound X artifact roster — the exact R01 gap this ACT repairs.

## Prior / unrelated residue

- Predecessor C9-C2 evidence root (both `w0/` and `invocation-d837fa39c742/`)
  remains tracked and unmodified; no C9-C2 failed-attempt or untracked residue exists.
- Earlier C3/C6/C7/C8 and C9/C9-C1 evidence roots are present under
  `.factory/evidence/` and were not modified.
- No unrelated working-tree residue: `git status` is empty.

## Closed input manifest

`w0/input-manifest.txt` in this directory is the closed manifest
(`path|mode|blob|sha256|size`, **60 paths**). It is the C9-C2 W0 manifest
(43 paths, all re-verified unchanged at ENTRY_HEAD) plus the objects this ACT
must bind: the C9-C2 registered qualification artifacts (roster/receipt/family
dispatch/registration/selector), the C9-C2 focused tests and fixtures, the
accepted-receipts index, the freshness-status module, the TWL composed family
implementation + formal model/harness/rows/receipts (TWL_DELTA=NONE custody), and
the accepted C9-C2 campaign receipt.

Frozen production authority modules (unchanged; PRODUCTION_DELTA=NONE):

| path | mode | blob |
| --- | --- | --- |
| apps/vscode/src/sdk/automatic-incident-persistence.ts | 100644 | d767e0bb835d974226ca358c5efdeea885d33480 |
| apps/vscode/src/sdk/incident-budget-policy.ts | 100644 | f59cadafd965167d9177a27febb9f9259472d2c8 |
| apps/vscode/src/sdk/automatic-incident-capture.ts | 100644 | 230d776c34dfc761d7d25b015716cf0ef717a0e3 |
| apps/vscode/src/sdk/automatic-incident-export.ts | 100644 | b95abed08c11a062b18b1831194d6af8275c692a |
| apps/vscode/src/sdk/automatic-incident-export-runtime.ts | 100644 | da37bc1c115cf1be98a4892af47cc60ba8721ec1 |
| apps/vscode/src/sdk/automatic-incident-export-sources.ts | 100644 | 7f628200be49496e5c9fa80b66505dc4ce0ee221 |
| apps/vscode/src/sdk/automatic-incident-build-identity.ts | 100644 | e70196f715bc3e8e427ab20da61583a9a0cd4d64 |
| apps/vscode/src/sdk/automatic-incident-consent.ts | 100644 | a76443af62022b163eb3f3e1489f5442a74f26af |
| apps/vscode/src/sdk/automatic-incident-containment-provenance.ts | 100644 | 7a1c285069fdd9f52cb545bf5ec49a97d306aedb |

## Toolchain (observed locally)

- `~/.bun/bin/bun --version` = `1.4.4`
- `/opt/homebrew/bin/node --version` = `v26.0.0`

## Entry native status (read-only, non-authoritative observation)

`bun tools/formal-verification/status/freshness-status.ts --ref HEAD --require iebc01.c9.composed`
(non-strict, read-only) at ENTRY_HEAD exited 0 and reported the historically
accepted C9-C2 selection for `iebc01.c9.composed`. This is the preserved prior
acceptance observation, not a renewal under this ACT.

## Delta declaration at entry

PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE (model/import/harness/mutant
runner/external 27-key roster), TWL_DELTA=NONE.
