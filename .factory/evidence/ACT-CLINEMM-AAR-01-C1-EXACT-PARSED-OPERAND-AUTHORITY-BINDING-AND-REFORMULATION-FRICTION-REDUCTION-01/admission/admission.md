# ACT-CLINEMM-AAR-01-C1 — W0 admission

Short ID: AAR-01-C1. Date: 2026-12-28. Authorization: GO (implementation-first).

## Repository custody at admission

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Branch: `main`
- ENTRY HEAD: `b2fddf4636b7860e5288da468ac1d770a9f2cfcf`
- Tracked working tree at W0: clean. No in-progress Git operation, no stash/worktree
  change, no reset/clean/checkout/rebase/push performed at any point.
- Protected foreign untracked entries observed and preserved (predecessor OPD, not
  staged): `apps/vscode/src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts`,
  `apps/vscode/vitest.config.opd01c9c2c16.ts`.
- Predecessor ACT (AAR-01) ended D2 NOT_REPRODUCED for an opacity-only recovery switch;
  its evidence was read (w1-recovery/findings.md + probe/aar01.seam-probe.ts) and NOT
  relabelled as recovery delivered. C1 is the distinct operand-binding defect.

## Subject progression

- QUALIFYING_HEAD: `a1fa1764c99bbf06b1cd4dfdd6c871c7a2833126` (tree
  `32e635704160090943375597ebf2cf3298ec8228`), 9 files changed:
  - production: `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts`,
    `.../path-authority-evidence-builder.ts`, `.../command-risk-internal.ts`,
    `apps/vscode/src/sdk/SdkController.ts`
  - tests: `apps/vscode/src/sdk/aar01c1.exact-parsed-operand-authority.witness.test.ts`,
    `apps/vscode/src/sdk/aar01c1.paired-reformulation-panel.test.ts`
  - formal: `tools/formal-verification/verification/aar01c1.exact-parsed-operand-authority.dfy`,
    `aar01c1.correspondence-harness.dfy`, `aar01c1.correspondence-check.ts`
- FINAL_HEAD: see `SHA256SUMS` commit — this evidence directory is an evidence-only
  commit on top of QUALIFYING_HEAD; no qualified content changed after the receipts.

## Toolchain observations (bounded)

- `~/.bun/bin/bun` used for vitest/biome/dafny-receipts scripts.
- `dafny --version` = 4.11.0 (observed by the W3 receipt writer).
- Generated harness output `tools/formal-verification/verification/aar01c1.correspondence-harness-py/`
  was produced by `dafny run --target:py` and removed before commit (no generated artifacts tracked).
- Temporary fixture workspace `apps/vscode/.factory/tmp/aar01c1-*` created by the
  witnesses and removed in their `afterAll`; not tracked.
- CORPUS_DELTA=NONE (frozen corpus 108 not modified; existing Dafny models frozen).
