# W0 — Custody and frozen subject (IWAD-01-C5)

## Repository identity (measured at entry)

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`
- origin: `git@github.com:s1onique/clinemm.git` (fetch/push)
- ENTRY_HEAD: `d8658a1aa9d78d3c2823aad3c65483b887e622e5` (== C4 HEAD)
- ENTRY_TREE: `fd06964b6bdae3e6e7edcfff476f8e00ce692e9d` (== C4 TREE)
- Working tree at entry: clean (`git status --short` produced no output)
- Protected stash preserved (untouched): `stash@{0}: On main: SEP01-baseline-vscode`
- No branch switch, no push performed.
- Predecessor relationship: `git merge-base --is-ancestor d8658a1aa9d78d3c2823aad3c65483b887e622e5 HEAD` → exit 0 (C4 HEAD == current HEAD).

## Frozen predecessor SHA-256 (independently re-measured, all MATCH)

| Path | Measured SHA-256 | Matches C4 |
| --- | --- | --- |
| apps/vscode/src/sdk/task-work-ledger/session-host.ts | bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658 | YES |
| apps/vscode/elm/task-work-ledger/src/Transition.elm | 97299c1cfa45ad1557ae2fc8afbf0a2955728db88ddfe3504dd5f5a497485e87 | YES |
| apps/vscode/elm/task-work-ledger/src/Domain.elm | 7bd687437ed051dafaf01b3e40b99cd4d7c05e3114ea08fd685b73126b705a53 | YES |
| apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts | 3f7b308865c97600244e84403830bca24fa524e28663c5d7ef89ad4801dde5c8 | YES |
| apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.iwad01.test.ts | 64aaf1199024f2304f77e22c3d3c5e5183643c71bea1a45e36d920ad14ce8e18 | YES |
| .factory/evidence/ACT-CLINEMM-IWAD-01-C4-.../RECEIPT.md | 188a866d36c93e37a34955287aed25cce47e251a06dfe57fdfa1f557ddd945fb | YES |

Re-measured again AFTER all W1 execution (only a new qualification test file was added; production bytes untouched): identical.

## Toolchain

- bun 1.4.4 at `~/.bun/bin/bun`
- node at `/opt/homebrew/bin/node` (vitest needs `PATH=/opt/homebrew/bin:...`)
- dafny 4.11.0 (`/run/current-system/sw/bin/dafny`)
- elm 0.19.1 (`/run/current-system/sw/bin/elm`); `elm-test` not on PATH
- Compiled Elm kernel present: `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`

## PRODUCTION_DELTA

NONE. Only a new qualification-only test file + this evidence directory were added.
