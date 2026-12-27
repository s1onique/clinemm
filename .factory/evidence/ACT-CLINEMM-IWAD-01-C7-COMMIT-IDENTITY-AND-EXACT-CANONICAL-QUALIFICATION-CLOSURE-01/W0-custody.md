# W0 — custody and frozen baseline (ACT-CLINEMM-IWAD-01-C7)

## Repository custody
- Working root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- origin: `git@github.com:s1onique/clinemm.git`
- branch: `main`
- ENTRY_HEAD: `e81bac8c7856cef3f245c4667192eabb72758ae0`
- ENTRY_TREE: `6b2d266fc16bbc3f5e14334d7cd1c0f0065c8d2a`
- Working tree clean at entry (`git status --short` empty).
- Protected stash preserved untouched: `stash@{0}: On main: SEP01-baseline-vscode`
- No push, no branch switch, no destructive reset, no stash operation.

## C6 subject identity
- C6 FINAL_HEAD `25aa4e6ae1ad61259fda47808a955124c6613072`, tree `22cfce336fae0cbd5044308f6a0e3bb46ee6ea82` — present as a Git object.
- HEAD `e81bac8c7` is NOT an ancestor-descendant of `25aa4e6` (different lineage) but the tree diff `25aa4e6..HEAD` touches ONLY unrelated later AA-05-32-C3-C2 files (43 files), NOT any frozen C6/C5/C4 subject. C6 content is intact byte-identical (verified below).

## Frozen predecessor raw SHA-256 (re-measured byte-identical at ENTRY_HEAD)
| Path | SHA-256 |
| --- | --- |
| apps/vscode/src/sdk/task-work-ledger/session-host.ts | bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658 |
| apps/vscode/elm/task-work-ledger/src/Transition.elm | 97299c1cfa45ad1557ae2fc8afbf0a2955728db88ddfe3504dd5f5a497485e87 |
| apps/vscode/elm/task-work-ledger/src/Domain.elm | 7bd687437ed051dafaf01b3e40b99cd4d7c05e3114ea08fd685b73126b705a53 |
| C5 w1-observed-rows.json | 99695d78e2049c1d6c3320cd13a252949e7bd24d6452b32c3c09ed93b6e8427c |
| C6 SHA256SUMS (19 entries) | ae63317e47289dc39aee9a107b430a1c60a3173b97ac6f4001271d28356cbc5b |
| C6 w2-supplemental-observed.json | dd4cdd8a119c8a010134990fe8f65255663d26e55262929b05be4e3d8f119a22 |
| C6 w2-comparator-receipt.json | 06d384339d11f4dc9d64f3b609731d59df36044426b6ed2ede2f3f9f19e899a4 |
| C6 w2-mutant-receipt.json | c5ffc3ed6b431ee4fbfc630aefb72256b8e340e87d7bbfe03c79a20e1f08e6f2 |
| iwad01c6.initial-allocation-correspondence.dfy | 77c7f6d33ef1bb348d16302c7f6403ea31557e938e83018a58a263f83a7a6a4d |
| iwad01c6.correspondence-comparator.ts | 7390980f8539596010f085608b5c59399e7ccd3195e8823dadd5585ef5c28970 |
| iwad01c6.semantic-mutants.dfy | f318e236a1c6bbf149c299d592f2a74eafbc7eff26a091abc01167a9e5b3a454 |

All eleven values re-measured byte-identical at ENTRY_HEAD. Frozen C6 comparator/semantic-mutants/oracle not modified in place (additive C7 files only).

## Toolchain (resolved actual installed binaries)
- bun `1.4.4` at `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` (canonical; not on default PATH).
- node at `/opt/homebrew/bin/node` (required by `dafny build --target:js`; not on default PATH).
- dafny `4.11.0` at `/run/current-system/sw/bin/dafny`.
- `node`/`bun` are absent from the bare shell PATH — concrete preflight errors were observed and resolved via absolute paths.

## Predecessor proof retained
- C6 model, oracle, comparator, mutants byte-identical (above). C4/C5 frozen production/Elm/test subject untouched.
- PRODUCTION_DELTA = NONE. No production source file modified.
