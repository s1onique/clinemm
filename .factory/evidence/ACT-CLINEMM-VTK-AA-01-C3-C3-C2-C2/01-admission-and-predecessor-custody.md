# ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 — admission and predecessor custody

- ENTRY_HEAD = 95cf6cb927d18cfeaaa297d740b5bd27ca6c1cb6
- ENTRY_TREE = f344793092f4a2fe2f63714f13970349adc98967
- Tracked worktree at entry: clean (git status --short empty; 0 porcelain entries)
- Object custody verified:
  - a781cc5de3331784449547ba2b91691edf0aaf9c (C1 source commit) present
  - 90bf21adbbfee4f4cef8b0523f0352b5ebfac173 (C1 source tree) present
  - a6f475ee1663fc54433325a7088609e4dfc716fd (C1 evidence commit) present, tree 89e1baad9e841920430fc8f792d8335f4ec6b899
  - 482436dd4 not present in this clone (reported prior R16 source abbreviated hash)
- Predecessor evidence `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1/`: SHA-256SUMS 7/7 verified via `shasum -a 256 -c` (all OK).
- Frozen formal model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged; no fresh formal run claimed).
- Protected stash inventory: only `stash@{0}: On main: SEP01-baseline-vscode`; preserved untouched. cb839fdf… / 7e501263… hashes are not present in this clone; no stash invented or required.
- No push/reset/stash operations performed.
- Pre-existing default-suite failure isolated: `apps/vscode/webview-ui/src/components/chat/chat-view/shared/buttonConfig.test.ts` (2 tests) fails identically on files untouched by this ACT (`git diff --name-only HEAD~1 HEAD` excludes buttonConfig.ts/.test.ts); logged in w5-webview-conservation.log. The affected webview suites are separately green in w5-webview-affected-green.log.
