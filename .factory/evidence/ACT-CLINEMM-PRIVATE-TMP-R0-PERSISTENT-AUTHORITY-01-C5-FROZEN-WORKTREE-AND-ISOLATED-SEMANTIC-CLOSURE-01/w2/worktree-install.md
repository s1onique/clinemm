# W2 — pinned isolated worktree admission and frozen Bun installation

**Result: worktree ADMITTED; frozen install PARTIAL; module binding NOT
achieved. W3 (all 15 isolated semantic arms) was therefore NOT EXECUTED.**
This file also carries the C5 terminal disposition.

## 1. Admitted detached identity

```
git worktree add --detach /tmp/c5-iso-20270101-a cacb9d6208f40b6c8a49060c67a84b9c616c4e52
```

| Fact | Value |
| --- | --- |
| Worktree toplevel (realpath) | `/private/tmp/c5-iso-20270101-a` |
| Detached HEAD | `cacb9d6208f40b6c8a49060c67a84b9c616c4e52` (= `QUALIFYING_INPUT_HEAD`) |
| Detached tree | `4dc103d88d6bc302705b918eee698956c301603b` |
| Bun | `$HOME/.bun/bin/bun` — **1.4.4**, matching `packageManager = bun@1.4.4` |
| Active checkout | unchanged: HEAD `cacb9d620…`, tree `4dc103d88…`, clean status |

The active checkout was never mutated. No Bun executable was installed,
updated, repinned or replaced; no lockfile or manifest was changed; no global
install, no cache clear/prune, no VSIX build/install.

## 2. Frozen install attempts (3), all inside the detached root

| Run | argv | Outcome |
| --- | --- | --- |
| 1 | `bun install --frozen-lockfile` | Resolution + extraction **succeeded**, then failed in the pinned `better-sqlite3@12.11.1` lifecycle script: `EPERM: operation not permitted, mkdir '$HOME/Library/Caches/node-gyp/26.3.0'` |
| 2 | `npm_config_devdir=/tmp/c5-gyp-devdir npm_config_cache=/tmp/c5-npm-cache bun install --frozen-lockfile` | Permission barrier cleared (ACT-owned writable scratch), then failed with `gyp: No Xcode or CLT version detected!` — no `com.apple.pkg.CLTools_Executables` / `DeveloperToolsCLI` receipts. **The host has no native compiler toolchain.** |
| 3 | `bun install --frozen-lockfile --ignore-scripts` | **succeeded** — "Resolving dependencies / 1 package installed [347.00ms]". Frozen resolution preserved; lifecycle native builds skipped. |

Run 3 is a deviation from "ordinary locked dependency acquisition" whose
acceptability is an **operator decision**, and it did not by itself satisfy the
ACT's module-binding requirement.

## 3. Module binding NOT achieved (the C4 blocker persists)

Worktree layout after run 3: 25 worktree-local `node_modules` trees; root
`node_modules` 7 entries (same as the active checkout, which also has no root
`node_modules/@cline`, so the `@cline` links are legitimately per-workspace).
But the worktree `apps/vscode/node_modules/@cline` contains only
`agents`, `core`, `llms` — **`shared` and `policy-host` are missing** (99
entries vs the active checkout's 103). The first run aborted mid-lifecycle and
left the tree partially linked; the incremental run 3 did not repair it.

Both canonical files therefore fail at **suite load** inside the detached root:

```
Error: Cannot find package '@cline/shared' imported from
  /private/tmp/c5-iso-20270101-a/sdk/packages/core/src/types/common.ts
Test Files 2 failed (2) / Tests no tests
```

No node_modules symlink reuse or source-alias bypass was used — this is an
own-local frozen install, so the failure is an incomplete workspace link set,
not an alias trick. **No clean unmutated GREEN baseline exists inside the
detached root, so no mutant arm was executed in the active checkout either.**

## 4. Consequence for the mutant matrix

All 15 arms — M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12,
M13a, M13b, M14 — remain **NOT EXECUTED (0/15)**. C3's historical 13 kills stay
historical: those drivers wrote into the active checkout and treated any
nonzero exit as a kill. The C4 arms that ARE renewed and GREEN on this subject
are the C4 decisive file (10 tests, incl. E10/E12) and the canonical host file
(51 tests, incl. T02/T04).

## 5. Cleanup (completed, non-force)

ACT-owned worktree-local `node_modules` trees removed; isolated
`git status --porcelain --untracked-files=normal` empty; then

```
git worktree remove /tmp/c5-iso-20270101-a      # non-force, succeeded
```

Verified afterwards: `git worktree list` shows only the primary worktree
`…/clinemm-fourth cacb9d620 [main]` plus the four **pre-existing prunable
foreign** worktrees (untouched); active checkout HEAD/tree unchanged; status
shows only this ACT's evidence directory as untracked. `stash@{0}` preserved.

## 6. C5 terminal disposition — **D2**

`PRIVATE_TMP_R0_PERSISTENT_AUTHORITY_C5_LOCAL_QUALIFICATION_RESIDUAL`.

Completed and executable: W0 custody/admission and frozen-baseline
reconciliation, and the whole of W1 — the host fixture mismatch was reproduced,
proven by a production-source causal discriminator to be stale fixture drift
(not a production defect), repaired test-only, and canonical AA-01 **T02 and
T04 are GREEN** on the integrated subject with a 4-file 75/75 baseline.

Residual (why not D1): W2 environment admission (native lifecycle toolchain and
complete workspace linking), W3 all 15 isolated semantic arms (0/15), W4 exact
correspondence matrix, Dafny `verify` **and** `audit` renewal, E10/E12
fixed-grant rebinding, repository-hygiene and extension-typecheck gates, and W5
native CQ handoff were not executed. No C5 root attestation is made.

Precise reopen prerequisite: a host with an admitted native toolchain (Xcode
CLT) **or** explicit operator authority to treat `--ignore-scripts` as the
admitted dependency acquisition mode, plus a verified complete workspace link
set (`apps/vscode/node_modules/@cline/{shared,policy-host}` present) proven by
a clean unmutated GREEN inside the detached root.
