# W5 — fresh gate records (executed in this session against the committed subject)

Toolchain measured from repository declarations and approved providers: Dafny 4.11.0
(`/run/current-system/sw/bin/dafny`), bun 1.4.4 (`~/.bun/bin/bun`; documented deviation vs
`.tool-versions` 1.4.2), vitest 4.1.10, Node 22 declared.

| # | command (single, no composition) | exit | result |
| --- | --- | --- | --- |
| 1 | `env -C <repo>/sdk/packages/core bun x vitest run src/extensions/tools/executors/aa0532c4.w02-retention.witness.test.ts src/extensions/tools/executors/aa0532c4.w02.bytes-artifact-scope.witness.test.ts src/runtime/command-policy/aa0532c4.w02-authority.witness.test.ts src/runtime/command-policy/command-policy.test.ts --config vitest.config.ts` | 0 | **4 files / 74 tests passed** (witness B 8, C+D+F 14… see below) |
| 2 | `env -C <repo>/apps/vscode bun x vitest run src/sdk/aa0532c4.w02.admission.witness.test.ts src/sdk/sdk-tool-policies.command-policy.test.ts --config vitest.config.ts` | 0 | **2 files / 59 tests passed** (witness A 5, incumbent command-policy 54) |
| 3 | `env -C <repo> bun x biome check <3 sdk witnesses>` | 0 | Checked 3 files, no fixes applied (after applying the repository formatter) |
| 4 | `env -C <repo>/apps/vscode bun x biome check --config-path ./biome.jsonc --semicolons=as-needed src/sdk/aa0532c4.w02.admission.witness.test.ts` | 0 | Checked 1 file, no fixes applied |
| 5 | `python3 <repo>/…/W4/comparator.py` | 0 | baseline PASS, 18/18 controls, restore PASS |
| 6 | `python3 <repo>/…/W2/prune-superseded-rows.py` | 0 | KEPT=6 SUPERSEDED=6 |
| 7 | `shasum -a 256 -c <repo>/…/W5/SHA256SUMS` | 0 | **30 entries OK** (recorded before this file was added; re-run after the seal refresh) |
| 8 | `git -C <repo> status --short` | 0 | empty — clean working tree at `cb7739db9` |

Cross-run receipts already in the evidence directory and produced by actual execution:
`W4/dafny-verify.log` (28 verified / 0 errors), `W4/oracle-run.log` (exit 0, 10 model rows),
`W4/mutation-rows.txt` (`mutants=17|killed=17|baselineRestored=True`),
`W4/comparison-rows.txt` (`verdict=PASS`).

Formatter note (honest disclosure): the root `biome` configuration formats `sdk/` files with semicolons
while `apps/vscode` runs with `--semicolons=as-needed`. The witness files were formatted with the
repository's own configuration for their own subtree — no assertion, no limit and no committed evidence
byte was altered; only whitespace/import layout in the four new test files changed.

Not executed (operator-owned / host-owned): packaging, VSIX, GUI dogfood, push, and the host-verifier
`repository-hygiene` / `extension-typecheck` receipts.

No production source file was modified by this ACT (`PRODUCTION_DELTA=NONE`); the committed delta is
the ACT evidence directory, four additive witness test files and two additive `.dfy` files.
