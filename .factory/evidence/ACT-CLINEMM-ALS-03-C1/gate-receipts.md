# ACT-CLINEMM-ALS-03-C1 — Gate receipts (C1-G01…C1-G04)

Admitted subject: HEAD `9a075782a09a31a6063193b5f9322fe6cd25166a`, TREE
`d9096e7d84013872ed7541eb78c6fd0c61529231` (metadata-only descendant of the
rebased equivalent `0312ab519` of reported subject `fce81e9f6`; `git diff
fce81e9f6 HEAD -- apps/vscode` empty).

Toolchain: `bun 1.3.14` (`/opt/homebrew/bin/bun`); runner `vitest 4.1.10
darwin-arm64`, `node v26.0.0`; invocation from `apps/vscode`:
`bunx vitest run --config vitest.config.ts <suite>`.

## C1-G01 — identity, parent evidence, protected source, equivalence: ADMITTED

Raw: `raw/c1-g01-identity.txt`, `raw/c1-equivalence.txt`.

- Repo root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`,
  branch `main`, tracked status clean, no active Git operation, no stashes.
- ENTRY `3d94c7830` (tree `9a8cb2edf`) is an ancestor of HEAD.
- Reported subject `fce81e9f6` / final `3cf6114c4` are not ancestors; main's
  rebased equivalents are `0312ab519` / `bd32ef651` / `9a075782a` after the
  intervening VTK-AA-01-C2 commit `0c7b67efd`.
- Equivalence: `git diff fce81e9f6 0312ab519 -- apps/vscode packages proto` empty;
  `git diff fce81e9f6 HEAD -- apps/vscode` empty; changed-path blobs identical.
- Retired modules absent (`completion-authority-elm-shadow.ts`,
  `-runtime.ts`, `shadow02.test.ts`).
- Parent evidence `.factory/evidence/ACT-CLINEMM-ALS-03/SHA-256SUMS`: `shasum -a
  256 -c` → 11 files OK in place; bytes preserved.

## C1-G02 — CCARD-CTL-03: EXECUTED GREEN, capture assertion verified

| Receipt | Command | Exit | Result |
| --- | --- | --- | --- |
| `raw/card01-full-vitest.log` | `bunx vitest run --config vitest.config.ts src/sdk/__tests__/continuation-cardinality-authority01.ccard01.test.ts` | 0 | 1 file, `12 passed (12)` |
| `raw/ccard01-named-CCARD-CTL-03-vitest.log` | `... -t 'CCARD-CTL-03' --reporter=verbose` | 0 | `1 passed \| 11 skipped (12)`; named case listed `✓ CCARD-CTL-03: capture() with seam ON writes a record and increments counter` |

Meaningful assertion: enabled capture through the incumbent production seam
`../continuation-cardinality-authority` records exactly one record with the
expected `stage`/`origin`/`jobId`/`seq` and increments the stage counter and
origin set. The removed shadow observer is not involved; shadow-only ring and
backpressure parts are retired, not relabelled as covered.

## C1-G03 — EAS01-RED-C2: EXECUTED GREEN, error/zero-commit assertion verified

| Receipt | Command | Exit | Result |
| --- | --- | --- | --- |
| `raw/case01-full-vitest.log` | `bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-first-seam01.case01.test.ts` | 0 | 1 file, `6 passed (6)` |
| `raw/case01-named-EAS01-RED-C2-vitest.log` | `... -t 'EAS01-RED-C2' --reporter=verbose` | 0 | `1 passed \| 5 skipped (6)`; named case listed `✓ EAS01-RED-C2: Elm says failure(elm_authority_decode_error) -> 0 commit effect calls` |

Meaningful assertion: a `failure(elm_authority_decode_error)` decision through
the real `SdkSessionEventCoordinator` completion seam yields
`completionCommitCount() === 0`. It does not assert an emitted classification
string; that is recorded as the precise boundary (sibling `EAS01-RED-C1` covers
the phase assertion). Synthetic provider; real production seam; not LIVE.

## C1-G04 — conservation: SATISFIED

- No production or test source delta: C1 writes only
  `.factory/evidence/ACT-CLINEMM-ALS-03-C1/` and ledger metadata.
- Named receipts are bound to admitted SUBJECT_HEAD/TREE above.
- Original ALS-03 evidence bytes preserved (manifest re-verified OK).
