# W1 RED attempt on ENTRY bytes — honest outcome: NOT ESTABLISHED

Date: 2026-12-30 · ENTRY_HEAD `a8e2032c7e1d8456515883d69c6ba7bf7d37b461`

## What was attempted

An isolated detached worktree `/private/tmp/alm02-red-a8e2032c` was created at
ENTRY_HEAD, the root and `apps/vscode` `node_modules` were symlinked from the
canonical checkout, and the ALM-02 discriminator
`apps/vscode/src/sdk/__tests__/alm02.w1.global-learn.test.ts` was copied in and
executed with the incumbent vitest entry point.

## Observed result

```
RUN  v4.1.10 /private/tmp/alm02-red-a8e2032c/apps/vscode
 ❯ src/sdk/__tests__/alm02.w1.global-learn.test.ts (0 test)
 Test Files  1 failed (1)   Tests  no tests
FAIL  src/sdk/__tests__/alm02.w1.global-learn.test.ts
Error: Cannot find package '@cline/agents' imported from
  /private/tmp/alm02-red-a8e2032c/sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts
```

The suite failed at COLLECTION because the isolated worktree does not resolve
the workspace package `@cline/agents` (bun isolated linking places per-package
`node_modules` that the symlink did not cover). This is an environment
collection failure, NOT the intended pre-task Learn refusal discriminator.

## Consequence (classification)

* RED-on-ENTRY execution remains **NOT ESTABLISHED**. No failure of R1/R2/R3 on
  ENTRY bytes was actually observed.
* The temporary worktree was removed with `git worktree remove --force`
  (no prune; no protected stash or foreign worktree touched).
* Source-level RED evidence remains what it always was: the ENTRY bytes of
  `session-auto-approval.ts` contain no global Learn preference at all, and
  `setOverride` explicitly refuses Learn without a session id — so the
  discriminator cannot pass on ENTRY bytes, but that is a reading of the source,
  not an executed RED observation and must not be reported as one.

## Lawful next step if resumed

Run the discriminator against ENTRY bytes inside an environment that resolves
the workspace packages (e.g. a copy of the four changed source files into a
scratch copy of the canonical checkout, or a worktree whose per-package
`node_modules` are all symlinked), then capture the intended assertion failures
for R1/R2/R3; then run the three one-site ablations and restore byte-identically.
