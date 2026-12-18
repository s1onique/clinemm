# Gates and baseline comparison — exact commands and exits

Subject `7618a2dca5723909eecb3024cabc2ed2383ce0da` / tree `d1abe27f2e2197c41569c5973a68d6f7e42dc9bc`.
Runner: `~/.bun/bin/bun` (Bun 1.4.2), Vitest v4.1.10, Node runtime via bun. `node` is not on PATH in this shell.

| Gate | Command (cwd) | Exit | Result | Receipt |
| --- | --- | --- | --- | --- |
| C1 witness GREEN | `~/.bun/bin/bun node_modules/vitest/vitest.mjs run --config vitest.config.ts src/sdk/__tests__/containment-recovery-evidence-conservation01.crlec01.test.ts` (apps/vscode) | 0 | 13/13 PASS | `raw/witness-green.log` |
| C1 witness RED @ parent HEAD | same test copied into clean worktree at `6fdf79b25` | 1 | 9 failed / 4 passed | `raw/w1-red-baseline.log` |
| Incumbent AICE01/IEEF01/IEBC01 | `… vitest.mjs run --config vitest.config.ts` on automatic-incident-activation01, capture-export01, correction01, export-gap01, export01, persistence01, incident-evidence-export-fidelity01.ieef01, incident-evidence-bounded-conservation01.iebc01, manual-incident-evidence-budget-conservation01.iebc01 | 0 | 9 files, 120/120 PASS (incl. vtk05c4? no — see below) | `raw/incumbents-aice-ieef-iebc.log` |
| Incumbent containment | same runner on containment-authority-integration.vtk05c4, containment-failure-provenance-retention01.cfpr01, containment-ledger-causal-recon01.clcr01, transient-containment-reconciliation-repair01.tcrr01 | 0 | 4 files, 61/61 PASS (vtk05c4 22, cfpr01 17, clcr01 20, tcrr01 2) | `raw/incumbents-containment.log` |
| Incumbent TEL04-W2 evidence | same runner on flight-recorder-consolidation01.tel04-w2-evidence | 1 | 1 failed / 8 passed (pre-existing; identical at baseline) | `raw/incumbents-tel04-w2.log` |
| Baseline TEL04-W2 evidence @ `6fdf79b25` | same test in baseline worktree | 1 | 1 failed / 8 passed (same failure) | `raw/baseline-tel04-w2.log` |
| Incumbent TCRR01 controller | same runner on transient-containment-reconciliation-repair01.controller.tcrr01 | 1 | 11 failed / 13 passed (pre-existing; identical at baseline) | `raw/incumbents-controller-tcrr01.log` |
| Baseline TCRR01 controller @ `6fdf79b25` | same test in baseline worktree | 1 | 11 failed / 13 passed (same failures) | `raw/baseline-controller-tcrr01.log` |
| Repository hygiene | `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` (repo root) | 0 | PASS: 19499 tracked paths, 0 ephemeral root fixtures | `raw/repository-hygiene.log` |
| Extension typecheck | `~/.bun/bin/bun node_modules/typescript/bin/tsc --noEmit` (apps/vscode) | 0 | PASS (no diagnostics) | `raw/extension-typecheck.log` |
| Q14 ablations (6) | mutate committed source → run C1 witness → `git checkout --` restore | 1 each | all rejected (see `02-f1-f4-matrix.md`) | `raw/ablation-*.log` |

Unavailable prerequisite: `biome` lint binary requires `node` (`#!/usr/bin/env node`), which is not
present on PATH in this environment; the canonical gates run above were repository-hygiene and
extension typecheck, both PASS. Parent VTK-TOCA C4.C07 formal bridge substrate limitation is unchanged
and not claimed as PASS by this ACT (no new Dafny theorem needed for a purely diagnostic delta).

Working tree at gate time: code committed as `7618a2dca`; only the new evidence directory is untracked
(committed separately). Protected stashes intact (2). No push performed.
