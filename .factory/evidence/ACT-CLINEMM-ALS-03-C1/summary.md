# ACT-CLINEMM-ALS-03-C1 — Decision record (conserved witness receipt closure)

Receipt-only qualification closure for ACT-CLINEMM-ALS-03. **No production or test
source delta.** No live/installed claim.

## 1. Identity and subject reconciliation (C1-G01)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Remote (sanitized) | `origin git@github.com:s1onique/clinemm.git` |
| Tracked status at entry | clean |
| Active Git operation | none |
| Protected stashes | none (`git stash list` empty) |
| ENTRY_HEAD | `3d94c78309e243731eca6cb6e5dc9ec385375405` |
| ENTRY_TREE | `9a8cb2edf7c68b2e7382f4b1556757a7165731ec` |
| Reported qualified subject | `fce81e9f6496075633d9cf3e12b3f29af812d773`, tree `1b7c59b5a4896524b47b457f07a5496b5fa61ac5` |
| Reported final ledger/evidence commit | `3cf6114c4ab94c88095d3b254d4d615af2c2bcde`, tree `5a683d010ff3cbd3a931e66c06e9a486327d8a80` |
| Admitted subject HEAD | `9a075782a09a31a6063193b5f9322fe6cd25166a` |
| Admitted subject TREE | `d9096e7d84013872ed7541eb78c6fd0c61529231` |
| Toolchain | bun 1.3.14 (`/opt/homebrew/bin/bun`), vitest 4.1.10 darwin-arm64, node v26.0.0 |

### Parent subject reconciliation

- `3d94c7830` (ENTRY) is an ancestor of HEAD.
- `fce81e9f6` and `3cf6114c4` are **not** ancestors of HEAD. Main carries the
  rebased equivalents created after the intervening VTK-AA-01-C2 commit
  `0c7b67efd` (`apps/vscode/src/sdk/verification/aa01.*` + its `.factory/evidence`
  only; no ALS-03 seam touched):
  - `0312ab5194a8c77ff19148f937aab95cb44e40f7` — retirement commit (equivalent of `fce81e9f6`)
  - `bd32ef65117268adab94afee3b231f0b70bf1779` — evidence/ACT/ledger settlement
  - `9a075782a09a31a6063193b5f9322fe6cd25166a` — final extension-typecheck receipt on FINAL_HEAD (admitted subject)
- Equivalence established by identity and diff, not by ancestry:
  - `git diff fce81e9f6 0312ab519 -- apps/vscode packages proto` → **empty**
  - `git diff fce81e9f6 HEAD -- apps/vscode` → **empty**
  - Changed-path blobs identical across both subjects
    (`completion-authority-elm-shadow-retirement01.test.ts` = `6268208c4691273e1f7b1940e37417a0a2a5fc5a`,
    `completion-authority-elm-authority-counter-dump01.test.ts` = `ba1e894cd3b36cf1579c84b4c2447925d5f720d0`).
- Retired modules remain absent at the admitted subject:
  `completion-authority-elm-shadow.ts`, `completion-authority-elm-shadow-runtime.ts`,
  `completion-authority-elm-shadow02.test.ts`.
- Parent evidence manifest `.factory/evidence/ACT-CLINEMM-ALS-03/SHA-256SUMS`
  verified OK in place (11 files) and its bytes are preserved unmodified.

## 2. Acquired witnesses (C1-G02, C1-G03)

Both witnesses are **executable incumbent tests** at the admitted subject. Nothing
was added, edited or skipped. Evidence class: structural/behavioural test receipt
through the cited test seams — **not LIVE**.

### C1-G02 — CCARD-CTL-03

- Path: `apps/vscode/src/sdk/__tests__/continuation-cardinality-authority01.ccard01.test.ts`
- Blob: `9e56eecec0c78ade8bd03d3efaaf239d467ea055`
- Command (from `apps/vscode`):
  `bunx vitest run --config vitest.config.ts src/sdk/__tests__/continuation-cardinality-authority01.ccard01.test.ts`
  → `12 passed (12)`, `EXIT=0`.
- Named-witness identification (same file, `--reporter=verbose`, `-t 'CCARD-CTL-03'`):
  `1 passed | 11 skipped (12)`, verbosely listed as
  `✓ CCARD-CTL-03: capture() with seam ON writes a record and increments counter`.
- Decisive assertion (source lines 101–119): with
  `setContinuationCardinalityAuthorityCaptureEnabled(true)`, one
  `captureContinuationCardinalityAuthorityRecord({stage:"terminal_committed", origin:"background_terminal", jobId:"j-1"})`
  produces exactly one record (`stage`, `origin`, `jobId`, `seq === 1`) and
  counters `total === 1`, `stages.terminal_committed.count === 1`,
  `origins === ["background_terminal"]`. The capture seam is the incumbent
  production module `../continuation-cardinality-authority`; the removed observer
  is not involved.
- Mapping verified: the surviving contract is **enabled capture records the
  expected record through the incumbent capture seam**. Shadow-only ring,
  activation, backpressure and shadow-disabled zero-record parts are retired with
  the module and are not asserted here (boundary recorded, not relabelled).

### C1-G03 — EAS01-RED-C2

- Path: `apps/vscode/src/sdk/__tests__/completion-authority-elm-first-seam01.case01.test.ts`
- Blob: `f9fc02ad5525309e4f592d0e8009099fc7a27785`
- Command (from `apps/vscode`):
  `bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-first-seam01.case01.test.ts`
  → `6 passed (6)`, `EXIT=0`.
- Named-witness identification (same file, `--reporter=verbose`, `-t 'EAS01-RED-C2'`):
  `1 passed | 5 skipped (6)`, verbosely listed as
  `✓ EAS01-RED-C2: Elm says failure(elm_authority_decode_error) -> 0 commit effect calls`.
- Decisive assertion (source lines 298–311): through the real
  `SdkSessionEventCoordinator` completion seam with an injected decision provider
  returning `{kind:"failure", reason:"elm_authority_decode_error", classification:"elm_authority_decode_error"}`,
  `completionCommitCount() === 0`.
- Boundary (honest): this witness asserts zero commit-commit effect calls for the
  decode-error failure. It does **not** assert an explicit emitted classification
  (its sibling `EAS01-RED-C1` asserts phase not completed); the C1 required
  observation is the decode/error failure plus zero completion commit, which is
  exactly what the source asserts. The provider is synthetic; the exercised seam
  is the real production coordinator. Not LIVE.

## 3. Conservation and terminal disposition (C1-G04)

- `git diff --name-status HEAD` for source/test paths: empty (no production or
  test source delta; C1 mutates evidence/docs/ledger metadata only).
- Original ALS-03 evidence bytes preserved (checksum manifest verified).
- Disposition: **C1-D1 `ALS03_CONSERVED_WITNESS_RECEIPTS_CLOSED`** — both named
  executable properties supported at the admitted subject; C1-G01…C1-G04
  satisfied; ALS-03 source qualification accepted; no live claim.

