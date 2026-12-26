# W0 — custody, preflight and frozen-denominator verification

ACT: ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
Measured: 2026-12-26, primary checkout /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm.

## 1. Fresh repository custody (resolved afresh, not assumed)

| Fact | Observed value | How obtained |
| --- | --- | --- |
| HEAD | 3f14a6a433b9ca07bd424d46cc433f7b0dbdfa15 | `git rev-parse HEAD` |
| HEAD^{tree} | ecfb99ffe98b9a246c0559321a3445f2cb0f76ec | `git rev-parse HEAD^{tree}` |
| status (tracked+untracked) | empty porcelain (clean) | `git status --short --untracked-files=normal` |

Both equal the drafting reference observations. No load-bearing premise changed; no fetch/push/switch/
rebase/reset/clean/stash was performed. Protected stashes and foreign worktrees were not touched.

## 2. Frozen AA-05-32 workload-ledger corpus (unchanged)

| Fact | Observed | Expected | Verdict |
| --- | --- | --- | --- |
| SHA-256 of `.../ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json` | 3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727 | 3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727 | MATCH |
| `occurrences` length | 98 | 98 | MATCH |
| ordered tail | V06, W01, W02 | W01, W02 tail of cohort W | MATCH |
| denominators.per_cohort | I7 J7 K25 L5 M5 N6 O5 P4 Q5 R9 S7 T3 U2 V6 W2 | same | MATCH |
| cohort_w_keys | ["W01","W02"] | same | MATCH |

FROZEN_DENOMINATOR=98. W01 stays closed at its previously qualified bounded source level (C3-C2).
Only W02 is subject to update in this ACT's NEW scoreboard; the historical ledger is not rewritten.

## 3. Predecessor immutability

C3-C2 seal `.factory/evidence/ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01/SHA256SUMS`
rehashed from actual bytes: **17 entries, 0 mismatches** (no regeneration of the historical manifest).

Frozen parent/formal artefacts rehashed at HEAD 3f14a6a4:

| Path | SHA-256 | Equals corpus manifest |
| --- | --- | --- |
| tools/formal-verification/verification/aa0532.execution-context-and-exact-output-retention.dfy | 2b0c8b391c8b0f3da1a48e6e218dd0949622b8a893d6ce260bb3b37790523857 | YES |
| tools/formal-verification/verification/aa0532.correspondence-harness.dfy | 56009a46ec3dce241ee3c5a98c2b25823fc8357c8fd94e05f18e8c8027b064bc | YES |
| apps/vscode/src/sdk/aa0532.execution-context-and-exact-output-retention.witness.test.ts | 424e6b4fb2c0532cc68ba118f6ad4297d2180c15b68b232006ef7f0c131b5c36 | YES |

The original model, its historical comparator FAIL, and C3-C2's accepted D1 source qualification are
preserved. This ACT adds a NEW additive model file; it never edits the parent.

## 4. Actual runtime / toolchain (measured, not inferred)

| Tool | Path | Measured version | Source of authority |
| --- | --- | --- | --- |
| Dafny | /run/current-system/sw/bin/dafny | **4.11.0** | `dafny --version`; pinned version in the ACT |
| Bun | ~/.bun/bin/bun (operator-confirmed) | **1.4.4** | `bun --version` |
| Node | /opt/homebrew/bin/node (operator-confirmed) | declared 22 (.nvmrc=22) | operator-provided location |
| bun (declared) | .tool-versions: `bun 1.4.2`, `node 22` | declared 1.4.2 | repository declaration |

**Deviation, recorded honestly:** the repository declaration in `.tool-versions` pins bun 1.4.2 while
the approved runtime provider present is bun **1.4.4**. This is the same documented operator-approved
deviation already carried by predecessor C3-C2 W5 ("vitest 4.1.10 under bun 1.4.4"). It is recorded as
a DEVIATION, never as pinned-runtime equivalence. No version substitution, no install, no PATH
mutation and no ambient-environment dump was performed.

`bun` and `node` are not on the default shell PATH of this session's command runner (reported
`command not found`), which is a ROUTE fact, not a readiness verdict: the approved providers above
resolve. Commands in this ACT are invoked through the same provider paths the predecessor used.

## 5. Canonical commands (from repository declarations)

| Gate | Canonical command |
| --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` (root `package.json` → `verify:repository-hygiene`) |
| extension-typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` |
| focused witness suite | `node_modules/.bin/vitest run <files> --config vitest.config.ts` (cwd apps/vscode, as in predecessor W5) |
| focused lint | `node_modules/.bin/biome lint --config-path ./biome.jsonc <files>` |
| formal verify | `dafny verify <file.dfy>` / `dafny audit <file.dfy>` |
| compiled oracle | `dafny run --target:py <harness.dfy>` |

`node_modules/.bin` provides `biome`, `tsc`, `vitest` (measured by directory listing).

## 6. Predicted boundary carried into W1

- C3-C2's foreground-terminal UNKNOWN effective-context boundary is inherited and NOT re-litigated.
- Launcher/containment: native macOS containment execution is NOT claimed here. Any positive that
  requires a real containment backend stays blocked unless actually executed; SOURCE evidence uses
  only legitimate incumbent fixture seams.
- Native enforcement, live readiness, model selection, publication and packaging remain
  NOT_EXECUTED / UNKNOWN / OPERATOR_OWNED.

## 7. Next

W1: freeze the six-family per-case roster and capture PRISTINE direct observations for families
A (admission) and B (retention/lifecycle) BEFORE any production edit.
