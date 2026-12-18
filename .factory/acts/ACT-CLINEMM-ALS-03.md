# ACT-CLINEMM-ALS-03 — Superseded Elm Completion Authority Shadow Retirement

- Epic: `EPIC-CLINEMM-ALS-01` — Architectural Leverage and Simplification
- Date: 2026-12-18
- Kind: bounded diagnostic retirement with behavioral conservation
- Ledger work item: `EPIC-CLINEMM-ALS-01/ALS-03`
- Evidence root: `.factory/evidence/ACT-CLINEMM-ALS-03/`
- Decision record: `.factory/evidence/ACT-CLINEMM-ALS-03/summary.md`
- Gate receipts: `.factory/evidence/ACT-CLINEMM-ALS-03/gate-receipts.md`

## Scope executed

1. Deleted the two superseded Elm completion-authority shadow observer modules:
   - `apps/vscode/src/sdk/completion-authority-elm-shadow.ts`
   - `apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts`
2. Retired the sole importing fixture
   `apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow02.test.ts` and
   conserved its still-relevant assertions in one narrowly named successor suite
   `apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow-retirement01.test.ts`
   driven directly through the shared replay seam (`adaptRecord`, `loadKernel`),
   not through a recreated observer.
3. One bounded test-only correction to the independently pre-existing stale
   registry-shape assertion in
   `apps/vscode/src/sdk/__tests__/completion-authority-elm-authority-counter-dump01.test.ts`
   (assert the exact `${prefix}` template literal that resolves to
   `cline.debug.dumpCompletionAuthorityElmAuthority`).
4. ACT-specific evidence and scoped ledger reconciliation.

Not authorized and not performed: change to any protected production file,
successor authority, shared kernel/replay machinery, registry, manifest, kernel
asset, dogfood default, VSIX packaging/installation, live dogfood, push/reset,
or cleanup of historical comments in protected files.

## Protected boundary

All tracked production files other than the two authorized deletions remain
byte-identical to `ENTRY_HEAD` (`git diff --exit-code` on the protected path list
is empty). `task-header-elm-shadow.ts`, the `task-state-shadow*` family, the
completion-authority Elm authority runtime/host and the replay/kernel family are
unchanged.

## Outcome

Disposition: **D1 SUPERSEDED_ELM_COMPLETION_AUTHORITY_SHADOW_RETIRED_SOURCE_QUALIFIED**
(source-qualified only; no live or installed artifact claim).
