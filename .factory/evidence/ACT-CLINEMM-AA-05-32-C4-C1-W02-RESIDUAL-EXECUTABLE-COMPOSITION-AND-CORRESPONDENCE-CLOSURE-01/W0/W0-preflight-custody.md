# W0 — custody, preflight and frozen roster

ACT: ACT-CLINEMM-AA-05-32-C4-C1-W02-RESIDUAL-EXECUTABLE-COMPOSITION-AND-CORRESPONDENCE-CLOSURE-01
Measured: 2026-12-27, primary checkout /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm.

## 1. Fresh repository custody

| Fact | Observed value | How obtained |
| --- | --- | --- |
| HEAD | 9b86bbb8aad236ecfb6503d43b1dadbdc088fa4e | `git rev-parse HEAD HEAD^{tree} origin/main` |
| HEAD^{tree} | 748ec36bc31cb9ec286048edbb8384185e42097a | same |
| origin/main | 9b86bbb8aad236ecfb6503d43b1dadbdc088fa4e | same |

Both equal the drafting reference observations. No fetch/push/switch/rebase/reset/clean/stash was
performed. Protected stashes / foreign worktrees / operator files were not touched.

## 2. Parent evidence integrity (frozen, rehashed from repository root)

`shasum -a 256 -c .factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-.../W5/SHA256SUMS`
→ **31/31 OK, 0 mismatches** (all parent evidence, superseded attempts, four witnesses, the original
W4 comparator, the parent model/harness and the historical report). The parent's D2 disposition is
preserved verbatim and is NOT rewritten.

Parent comparator SHA-256 re-verified while loading it IN MEMORY (runpy, no repo mutation):
`3593931d67e7f5f8ebc21d9d2db71259b4817ffa2893c1b7e0567f07091a4dea` — unchanged.

## 3. Frozen AA-05-32 workload-ledger corpus

`w0/workload-ledger.json` SHA-256 `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727`
(unchanged from the parent W0 observation); FROZEN_DENOMINATOR = 98; cohort_w = [W01, W02].
No corpus append was performed in this ACT.

## 4. Actual runtime / toolchain (measured, not inferred)

| Tool | Path | Measured | Declared | Classification |
| --- | --- | --- | --- | --- |
| dafny | /run/current-system/sw/bin/dafny | resolved (path on PATH) | 4.11.0 (ACT pin) | pinned |
| bun | ~/.bun/bin/bun | **1.4.4** | `.tool-versions` bun 1.4.2 | **DEVIATION** (carried from parent C4/C3-C2) |
| node | /opt/homebrew/bin/node | **v26.0.0** | `.nvmrc` 22 | **DEVIATION** (recorded, not equivalent) |
| vitest | apps/vscode/node_modules/vitest | 4.1.10 | — | incumbent |

No silent substitution, no ambient PATH mutation, no install, no approval bypass.
`node`/`bun` are not on the shell PATH of the command runner; commands were invoked through the
approved provider paths (`/opt/homebrew/bin/node …vitest/dist/cli.js`, `~/.bun/bin/bun …`).

## 5. Frozen residual roster

| Key | Status in this ACT |
| --- | --- |
| comparator baseline + 39 controls | EXECUTED — W1 (strict comparator) |
| B09_TERMINAL_EVICTION (manager-level) | EXECUTED — W2, SYNTHETIC_REAL |
| B10_REPEATED_STATUS_NO_EXTRA_START (manager-level) | EXECUTED — W2, SYNTHETIC_REAL |
| approval ASK → response → dispatch → artifact panel | NOT_EXECUTED — see W3 |
| residual Dafny composition model / harness / mutants | NOT_EXECUTED — see W4 |

## 6. Inherited boundary (not re-litigated)

Parent C4's native-manager limitation is NOT overwritten: the historically native B09/B10 limitation
is conserved. W2 qualifies the manager transition and the consumer at SOURCE level with an
in-test fixture supervisor; native containment remains NOT_EXECUTED.
