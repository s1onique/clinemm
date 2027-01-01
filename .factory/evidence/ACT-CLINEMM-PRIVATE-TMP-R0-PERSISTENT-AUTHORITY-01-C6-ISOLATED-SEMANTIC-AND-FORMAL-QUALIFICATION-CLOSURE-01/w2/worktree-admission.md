# W2 — isolated detached worktree admission (script-free frozen acquisition)

**Result: worktree ADMITTED; script-free frozen install SUCCEEDED with a COMPLETE
workspace link set; the unmutated GREEN baseline is BLOCKED at suite load by a
missing GENERATED `dist/` payload. `ISOLATED_ENV_GREEN` is NOT admitted, so no
mutant arm was executed anywhere.**

## 1. Admitted detached identity

```
mktemp -d /private/tmp/c6-iso-XXXXXXXX -> /private/tmp/c6-iso-JZDLaNLP
git worktree add --detach /private/tmp/c6-iso-JZDLaNLP/wt 6d1a2a6d121ca3652c0abcc0f6928fb864650a13
```

| Fact | Value |
| --- | --- |
| Worktree toplevel | `/private/tmp/c6-iso-JZDLaNLP/wt` |
| `realpath .` | `/private/tmp/c6-iso-JZDLaNLP/wt` (no `/tmp` remap) |
| Detached HEAD | `6d1a2a6d121ca3652c0abcc0f6928fb864650a13` (= `QUALIFYING_INPUT_HEAD`) |
| Detached tree | `10f43c3b9fe00bb6480a6143529d20466bf2fae6` |
| Index / status | clean (`git status --porcelain` empty) |
| Pre-existing dependency trees | none (`ls node_modules` -> No such file) |
| Bun | `$HOME/.bun/bin/bun` = **1.4.4** |
| Active checkout | untouched: HEAD `6d1a2a6d1`, tree `10f43c3b1`, status clean |

## 2. Script-free frozen acquisition (explicitly authorized)

```
cd /private/tmp/c6-iso-JZDLaNLP/wt
shasum -a 256 bun.lock package.json     # BEFORE and AFTER: identical
15d38d088d70a349d593cdc978d4d1fb90ffa809c4bb41388a7d7f8f53c99c86  bun.lock
ee25f7e9f76494a34ccccbf89ea9f23804ec6c77a0c1838c80f1bd5a79f909ab  package.json
$HOME/.bun/bin/bun install --frozen-lockfile --ignore-scripts
```

Outcome: `Resolving dependencies / Resolved, downloaded and extracted [3]` then
**`2380 packages installed [33.55s]`, exit 0**. No `--force`, no mutable resolution,
no disabled integrity check, no lifecycle script executed. Lockfile and manifest
hashes UNCHANGED, so no lockfile generation/migration occurred. `git status
--porcelain` stays empty.

## 3. W2.1 workspace-link inventory — COMPLETE, no reconstruction needed

This is the C5 failure mode and it did **NOT** recur on a genuinely fresh root.

`apps/vscode/node_modules/@cline` (all five declared local packages present):

```
agents       -> ../../../../sdk/packages/agents
core         -> ../../../../sdk/packages/core
llms         -> ../../../../sdk/packages/llms
policy-host  -> ../../../../sdk/packages/policy-host
shared       -> ../../../../sdk/packages/shared
```

`sdk/packages/core/node_modules/@cline` (the C5 failing importer
`sdk/packages/core/src/types/common.ts`):

```
agents -> ../../../agents
llms   -> ../../../llms
shared -> ../../../shared
```

`realpath apps/vscode/node_modules/@cline/shared` =
`/private/tmp/c6-iso-JZDLaNLP/wt/sdk/packages/shared` and
`realpath apps/vscode/node_modules/@cline/policy-host` =
`/private/tmp/c6-iso-JZDLaNLP/wt/sdk/packages/policy-host` — both canonical paths
are INSIDE the detached root. Both `package.json` files resolve. Every link is a
relative symlink produced by the frozen install itself; **zero** link was
hand-created, no active-checkout `node_modules` was copied or symlinked, no
package.json was edited, no resolver override, no `bun link`.

## 4. W2.2 execution-based admission — BLOCKED (generated payload missing)

Canonical baseline in the detached app root:

```
cd /private/tmp/c6-iso-JZDLaNLP/wt/apps/vscode
$HOME/.bun/bin/bun run node_modules/vitest/vitest.mjs run \
  src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c1.durable-revocation.test.ts
```

Observed (raw: `w2/isolated-baseline-suite-load-failure.out`):

```
Error: Cannot find package '@cline/shared' imported from
  /private/tmp/c6-iso-JZDLaNLP/wt/sdk/packages/core/src/types/common.ts
 Test Files  1 failed (1)      Tests  no tests        EXIT=1
```

All seven designated selectors fail the same way at SUITE LOAD (`7 failed (7)`,
`Tests no tests`) — an admission failure, so **no mutant may be counted**.

### 4.1 Causal discriminator (observed, not inferred)

`apps/vscode/vitest.config.ts:880-888` aliases the workspace packages to their
**compiled** artifacts:

```
{ find: "@cline/shared/storage", replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/storage/index.js") }
{ find: "@cline/shared/db",      replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/db/index.js") }
{ find: "@cline/shared",         replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/index.js") }
```

`@cline/shared` is a symlink into `sdk/packages/shared`, whose `package.json`
`main`/`exports` point at `dist/index.js`. **`sdk/packages/shared/dist` does not
exist in the detached worktree** — `dist` is `.gitignore`d build output
(`sdk/.gitignore:2:dist`) produced by the declared package build script
(`sdk/packages/shared/package.json`: `"build": "BUILD_MODE=package bun bun.mts"`).
The ACTIVE checkout has this artifact from a prior build; a fresh detached worktree
does not. The link is correct and the resolver is correct — the **generated
payload** is absent.

### 4.2 Smallest missing prerequisite (exact, for operator authority)

Producing the compiled workspace payload for the packages the designated witnesses
load — minimally `sdk/packages/shared`, and transitively `@cline/core`,
`@cline/llms`, `@cline/agents`, `@cline/policy-host` as their `exports` require —
via the packages' own declared `build` scripts inside the detached root, using the
locked Bun 1.4.4 and the locked TypeScript 5.9.3 already installed there.

This is a **build step**, not dependency acquisition and not link reconstruction.
The ACT's operator authorization is explicit and narrow — "script-free frozen Bun
1.4.4 dependency acquisition and manifest/lock-proved local workspace-link
reconstruction … No other dependency/toolchain or production repair is authorized" —
and its W2 text directs exactly this handling: *"If actual witness requires a
missing native addon or generated payload, capture exact loader failure, expected
locked version/platform/ABI and smallest missing prerequisite; stop that environment
admission, request explicit authority for a targeted dependency provision."*

C6 therefore **stops this environment admission** and requests that authority. It
does not build, does not copy the active checkout's `dist`, does not alias to the
active checkout, and does not downgrade to mutation in the active checkout.

## 5. Consequence

`ISOLATED_ENV_GREEN` is NOT admitted. All 15 semantic arms remain
**NOT EXECUTED (0/15)**. No isolated-kill claim is made. Independently admissible
work (Dafny verify/audit, the F01–F05 audit, the host gates and the native CQ
observation) proceeds in `w4/` and `w5/`.

## 6. Successor reconciliation of the C5 W2 report

C5 recorded the same `Cannot find package '@cline/shared'` load failure but
attributed it to an INCOMPLETE link set (`apps/vscode/node_modules/@cline` had only
`agents`, `core`, `llms`). On a genuinely fresh detached root the script-free frozen
install produced the COMPLETE link set (five `@cline` entries, 95 entries under
`apps/vscode/node_modules`, `sdk/packages/core/node_modules/@cline/shared` present),
and the SAME loader error persists — so C5's attribution was incomplete: the
load-bearing missing prerequisite is the `.gitignore`d `dist/` build payload, not the
workspace links. C5's own document is preserved unchanged; this is the successor
correction.

## 7. Cleanup

The ACT-owned detached root `/private/tmp/c6-iso-JZDLaNLP` and its worktree-local
`node_modules` are removed before delivery (non-force worktree removal, only
ACT-owned dependency trees deleted, foreign prunable worktrees and the protected
stash preserved).
