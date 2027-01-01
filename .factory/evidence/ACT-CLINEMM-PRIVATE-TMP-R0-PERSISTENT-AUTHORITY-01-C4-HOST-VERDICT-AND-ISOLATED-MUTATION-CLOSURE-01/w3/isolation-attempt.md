# W3 — isolated mutation campaign: isolation attempt and BLOCKED disposition

**Result: BLOCKED at the isolation admission barrier. NO mutation was executed
anywhere — the active checkout was never mutated, even momentarily, and the C3
committed drivers (`mutation-driver.py`, `mutation-driver2.py`) were NOT
re-executed because they write into the active checkout.**

## 1. What was done (custody, not mutation)

- Disposable detached worktree created at an ACT-owned fresh path:
  `git worktree add --detach /tmp/c4-mutation-wt 8a179316c2196f9d0e78d06bb62eacc7f8e56eef`
  → detached HEAD at QUALIFYING_INPUT_HEAD (production + the W1 tests).
  A sibling path inside the repository (`../<repo>-wt`) was REFUSED by the
  sandbox: `fatal: could not create leading directories … Operation not
  permitted`, so `/tmp` is the only writable worktree location available.
- The active checkout was verified untouched before and after this attempt:
  `git status --porcelain` shows only the C4 evidence directory (untracked),
  and `shasum -a 256 -c w0/frozen-baseline.sha256` → 14/14 OK, exit 0.
- No file under the worktree's tracked production sources was ever edited.

## 2. The blocker: dependency-only reuse cannot bind modules to the worktree

The worktree needs a `node_modules`. Installing inside it is not authorized
(no lockfile/pin change, no new dependency environment), so three
dependency-REUSE strategies were tried, each verified by running the real
designated vitest suite from the worktree's `apps/vscode`:

1. Per-entry symlinked `node_modules` + `@cline/*` links pointing at the
   WORKTREE's own `sdk/packages/*`:
   `Cannot find package '@cline/shared' imported from
   /private/tmp/c4-mutation-wt/sdk/packages/core/src/types/common.ts`
   — note `bun` itself resolves the same specifier to
   `/private/tmp/c4-mutation-wt/sdk/packages/shared/src/index.ts`, so the
   package IS present: this is a vite/vitest resolver failure, not a missing
   dependency.
2. The same links rewritten to the incumbent RELATIVE link text
   (`../../../shared`, `../../../../sdk/packages/core`): identical failure.
3. Whole-directory `node_modules` symlinks to the active checkout's tree
   (dependency-only reuse): the `@cline/*` packages now resolve, but the
   extension's own path aliases do not bind —
   `Cannot find package '@shared/proto/cline/state' imported from
   /private/tmp/c4-mutation-wt/apps/vscode/src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c4.decisive-closure.test.ts`.

In all three cases the worktree cannot execute the designated cases at all, so
no clean GREEN baseline exists inside it — and a mutant can only be qualified
by a designated assertion mismatch against such a baseline. Per the ACT
("If actual worktree/dependency isolation cannot be admitted, BLOCKED; never
downgrade to backup-in-main"), the campaign was NOT run in the active checkout.

## 3. Consequence for the C4 mutant matrix

All 15 arms — M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12,
M13a, M13b, M14 — remain **NOT EXECUTED in isolation**, including the two
highest-information first targets M12 (PM-RP18-SNAPSHOT → canonical T04) and
M14 (containment-as-authorization → E10/E12), and the canonical M10
(PM-RP18-EXPIRY → canonical T02). C3's historical 13/15 stays a historical
discriminator only: its drivers wrote into the active checkout and treated any
nonzero exit as KILLED (M05 additionally carried an unhandled rejection).
Nothing here is a native CQ acceptance.

## 4. Reopen condition (precise)

Admit a disposable detached worktree in which the repository's own vitest path
aliases and `@cline/*` workspace packages bind to the WORKTREE's source — e.g.
operator-authorized writable space for a worktree-local `bun install`, or an
explicitly authorized workspace-writable dependency root — then re-run the 15
arms in the order M12 → M14 → M10 → remainder, requiring the designated
assertion mismatch (not exit status), exact byte restore in `finally`,
post-restore GREEN, and recorded original/mutated/restored hashes.

## 5. Cleanup (completed, without force)

Because no mutation was ever applied, the ACT-created worktree was clean at its
detached HEAD and was removed with the supported non-force command:

```
git worktree remove /tmp/c4-mutation-wt
```

Verified afterwards: `git worktree list` shows ONLY the primary worktree
`…/clinemm-review 3053e7356 [main]`; `git status --porcelain` is empty (clean
tracked tree at the evidence commit 3053e73567462c36dd406ba8948381845bb4737f);
`shasum -a 256 -c w0/frozen-baseline.sha256` → 14/14 OK, i.e. every
load-bearing production/model/policy/gate/runner/registration byte is identical
to the admitted baseline and the active checkout was never mutated. No foreign
worktree was touched.
