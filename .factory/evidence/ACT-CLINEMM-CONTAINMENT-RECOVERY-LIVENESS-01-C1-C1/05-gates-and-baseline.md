# Gates and baseline — exact commands, exits and receipts

Runner: `~/.bun/bin/bun` (Bun 1.4.2), Vitest v4.1.10. Legacy entry: `bun run test:vitest -- <files>` from `apps/vscode`.
Subject: ENTRY_HEAD 1916aa0e0 + this delta (7 production files + 1 new witness test).

| Gate | Command (cwd) | Exit | Result | Receipt |
| --- | --- | --- | --- | --- |
| C1-C1 witness GREEN | `bun run test:vitest -- src/sdk/__tests__/containment-recovery-evidence-conservation01-c1c1.crlec01.test.ts` (apps/vscode) | 0 | 18/18 PASS | raw/c1c1-witness-green.log |
| C1 incumbent witness (crlec01) | `bun run test:vitest -- src/sdk/__tests__/containment-recovery-evidence-conservation01.crlec01.test.ts` | 0 | 13/13 PASS | raw/c1-incumbent-crlec01.log |
| Incumbent AICE01/IEEF01/IEBC01 (9 files) | `bun run test:vitest --` activation01, capture-export01, correction01, export-gap01, export01, persistence01, ieef01, incident-evidence-bounded-conservation01.iebc01, manual-incident-evidence-budget-conservation01.iebc01 | 0 | 120/120 PASS | raw/incumbents-aice-ieef-iebc.log |
| Incumbent containment (4 files) | `bun run test:vitest --` containment-authority-integration.vtk05c4, containment-failure-provenance-retention01.cfpr01, containment-ledger-causal-recon01.clcr01, transient-containment-reconciliation-repair01.tcrr01 | 0 | 61/61 PASS | raw/incumbents-containment.log |
| Ablation A (boundary) | mutate → run witness → restore | 1 | 2 failed (A1, A4) / 16 passed | raw/ablation-a-boundary.log |
| Ablation B (availability) | mutate → run witness → restore | 1 | 1 failed (B5) / 17 passed | raw/ablation-b-availability.log |
| Ablation C (causal priority) | mutate → run witness → restore | 1 | 2 failed (C1, C2) / 16 passed | raw/ablation-c-causal-priority.log |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` (repo root) | 0 | PASS: 19566 tracked paths, 0 ephemeral root fixtures | raw/repository-hygiene.log |
| Extension typecheck | `bun run check-types` (apps/vscode) | 0 | PASS (no diagnostics) | raw/extension-typecheck.log |
| Biome lint (touched files) | `bunx biome check --no-errors-on-unmatched --semicolons=as-needed` on the 7 modified production files + the 1 new witness test | 0 | 0 errors; 1 warning (pre-existing unused `usableIdentity` in automatic-incident-export-sources.ts), 29 infos (non-null assertions in the test, style) | raw/biome-lint.log |

## Baseline / limits (preserved from parent C1, NOT re-run or re-claimed here)
- Biome lint: executed via `bunx biome check` (exit 0, 0 errors) on the 8 touched files; the
  single warning is a pre-existing unused helper (`usableIdentity`) in automatic-incident-export-sources.ts
  and the 29 infos are style/non-null-assertion diagnostics in the new witness test. No error was waived.
- Parent C4.C07 formal bridge prerequisite (Dafny) limitation: unchanged and NOT waived; no new
  formal model exists for this purely diagnostic correction and none is claimed.
- Parent baseline defects (TEL04-W2 1 failure; TCRR01 controller 11 failures) were reproduced at
  parent baseline and are NOT re-classified here; no new remediation opened.
- One Dafny-generated directory `tools/formal-verification/verification/harness_vtk05_correspondence-py/`
  was produced as a side effect of running the vtk05c4 test and REMOVED afterwards; the tracked tree is
  clean apart from the intended source delta.
- Ablation runs mutate committed source temporarily; each was restored from a byte-identical backup
  verified by `cmp`. Working tree at gate time: only the intended delta + this evidence root (untracked).
- Protected stashes intact (2); no stash popped/dropped/reordered. No push performed.
