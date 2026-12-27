# W0 custody — ACT-CLINEMM-IWAD-01-C8

## Repository custody
- Working root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD `d05b59d21d1b0f37ed375b19029dd452cdf29442`, ENTRY_TREE `edc82438fdd3f7a0db395f566fb89199fdc820b5`
- Working tree clean at entry (`git status --short` empty)
- Protected stash preserved untouched: `stash@{0}: On main: SEP01-baseline-vscode`
- No push, no branch switch, no destructive reset, no stash operation.

## C7 anchor and content closure
- C7 anchor commit `923f22c2ca9d8f959a797ecde06a09fe1793d85b` present; its tree `5cf6f8cd89b3df1645b543f1522702257b92fcfd` equals the declared C7 final tree.
- HEAD `d05b59d21` is a same-message sibling of the anchor (merge-base = C6 `e81bac8c7`); `git diff --stat 923f22c2..HEAD` touches only 45 unrelated AA-05-32-C4-C1-W02 files (none under IWAD subject / task-work-ledger / iwad formal models). C7 content intact.
- C7 evidence `SHA256SUMS` verified OK (`shasum -a 256 -c` — every entry OK).

## Frozen production closure (byte-identical at ENTRY_HEAD)
| Path | SHA-256 |
| --- | --- |
| apps/vscode/src/sdk/task-work-ledger/session-host.ts | bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658 |
| apps/vscode/elm/task-work-ledger/src/Transition.elm | 97299c1cfa45ad1557ae2fc8afbf0a2955728db88ddfe3504dd5f5a497485e87 |
| apps/vscode/elm/task-work-ledger/src/Domain.elm | 7bd687437ed051dafaf01b3e40b99cd4d7c05e3114ea08fd685b73126b705a53 |

PRODUCTION_DELTA = NONE. No production source modified.

## Toolchain (resolved)
- bun `1.4.4` at `/Volumes/UserData/Users/chistyakov/.bun/bin/bun`
- node `/opt/homebrew/bin/node` (26.0.0) — required by `dafny build --target:js`; also `NODE_PATH=tools/formal-verification/node_modules` so the Dafny JS backend resolves `bignumber.js`
- dafny `4.11.0` at `/run/current-system/sw/bin/dafny`

## C8 qualification-only additions (allowlist)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts` (additive W1 real-seam witness, no production edit)
- `.factory/evidence/ACT-CLINEMM-IWAD-01-C8-RUNTIME-CORRESPONDENCE-AND-CANONICAL-CQ-CLOSURE-01/` (evidence)
- Generated Dafny JS build artifacts (`iwad01c6/01c7 *.harness.js`, `*-js.dtr`) were built in `tools/formal-verification/verification/` for the mutant/oracle campaigns and removed after use (reproducible from committed `.dfy`).
