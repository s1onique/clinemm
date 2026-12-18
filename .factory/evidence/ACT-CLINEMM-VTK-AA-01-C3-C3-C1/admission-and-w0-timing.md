# ACT-CLINEMM-VTK-AA-01-C3-C3-C1 — admission and W0 timing-mutant witness

## Admission (verified against actual objects)

- ENTRY_HEAD/TREE: `7e68fedae618941d3bc916a75cc4221bac352f89` / `c3ba1acaaef2f0d838ff32832ace0526a6dac6a8`
- Tracked worktree at admission: clean (`git status --short` empty).
- Protected stashes present, untouched: `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}), `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}).
- Predecessor objects resolve (type commit): `acec08dd267c9d6c3da92b47027a86099fa53722`, `81ee7d358395a700108a32d42bba82478774dacb`, `e4c74ecd23c2639f4910df5e85c1a281e4e59acb` / tree `1b22e523e69805ea9cc17571c2efcaa28d38137f`, `8e54cc1cd61e8d11656f82ab8d24d8887f36c30e` / tree `b1467a0d00822aefc67562f4afcd12789282edc0`, `88362a0c15296074d90d9b0307563b86c50594f1` / tree `ea0fb5d8b8791a5834349ffa3aedd3a3b5d7af2c`.
- Rebase reconciliation (by blob equivalence, not ancestry): `6c952b61c` (rebased C3-C3 timing correction) vs `8e54cc1cd` differ ONLY by the accepted VTK-08-C5 evidence bundle (`11 files, +1174`); the C3-C3 blobs are identical — `apps/vscode/src/sdk/SdkController.ts` blob `1f6bed2c4917a87699d8a4cad554c4261cbe7068` is byte-identical at `8e54cc1cd`, `6c952b61c` and HEAD; the timing test blob `1ac0ae4afea71dd41c6dd81a3da2a06a88ca246c` is byte-identical at the same three commits. `7e68fedae` vs `88362a0c` differ by the same VTK-08-C5 bundle only.
- Frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — unchanged (no formal run claimed here; 106 verified / 22-of-22 proof mutant kills remain C3-C2 receipts by reference).
- Accepted C3-C3 evidence directory `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3/` intact (5 entries incl. SHA-256SUMS).
- Historical incident attribution: CAPTURE_INSUFFICIENT; NOT LIVE.

## W0 — tiny inline timing-mutant witness

Existing witness (unchanged): `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3.extraction-timing.test.ts`.

Existing correction (unchanged): `buildSdkControllerPathAuthorityEvidence` in `apps/vscode/src/sdk/SdkController.ts` evaluates `options.getLastKnownWorkspaceRoot()` AFTER the workspace-paths / fallback awaits (`SdkController.ts:672`). `mcpHub` captured at registration was established immutable at C3-C3 and was not revisited.

1. Baseline on unmodified source: `cd apps/vscode && bun x vitest run src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3.extraction-timing.test.ts` → 2/2 PASS, EXIT=0 (`w0-timing-baseline.log`).
2. Isolated mutant (patch `w0-timing-mutant.patch`): a detached `git worktree` copy at HEAD in `/tmp/aa01c3c3c1-mutant`, mirroring the gitignored build inputs the host test env needs (per-package `node_modules` links, `apps/vscode/src/generated` + `apps/vscode/src/shared/proto`, `sdk/packages/*/dist`, `apps/vscode/.factory/tmp`). Mutant: `const entryCapturedLastKnownWorkspaceRoot = options.getLastKnownWorkspaceRoot?.()` at builder entry, and `const cwd = entryCapturedLastKnownWorkspaceRoot ?? workspaceRoots[0]!` at cwd selection. **The current API and the test were not changed** — only the evaluation point moved, recreating the actual defective timing.
3. Identical suite on the mutant → **EXIT=1, named semantic failure** (`w0-timing-mutant.log`):
   - fallback-anchor witness FAILED: `expect(evidence?.cwd).toBe(fallbackRoot)` at `…extraction-timing.test.ts:92` → `Expected: ".../aa01c3c3-timing-6zp708/fallback-root"`, `Received: ".../aa01c3c3-timing-6zp708/stale-anchor"`.
   - non-fallback control PASSED (`✓ non-fallback branch still reads the current anchor`).
   - no typecheck/compile/timeout kill: `Tests 1 failed | 1 passed (2)`.
4. Restoration: symlinks unlinked, `git worktree remove --force` + `git worktree prune`; `/tmp/aa01c3c3c1-mutant` removed. Main `SdkController.ts` SHA-256 `28a2667ded369a969f15a7e5423df0f9936c56cb42d83d75da967ee2be980bf7` (unchanged). Baseline re-run on restored source → 2/2 PASS, EXIT=0 (`w0-timing-restored.log`).

No further production fix was implemented — the accepted correction already passes.
