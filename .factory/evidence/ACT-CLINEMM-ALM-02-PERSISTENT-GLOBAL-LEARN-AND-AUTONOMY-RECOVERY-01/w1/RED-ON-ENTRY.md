# W1 RED → GREEN on the discriminator (executed in the canonical checkout)

Date: 2026-12-30 · ENTRY_HEAD `a8e2032c7e1d8456515883d69c6ba7bf7d37b461` · impl commit `f660ca702`

## RED (ENTRY bytes of the one module the discriminator exercises)

`git checkout a8e2032c7 -- apps/vscode/src/sdk/session-auto-approval.ts`
then `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/alm02.w1.global-learn.test.ts`:

```
 ❯ src/sdk/__tests__/alm02.w1.global-learn.test.ts (3 tests | 3 failed) 9ms
   × R1: a persistent global Learn selection is usable BEFORE any task exists and binds the first task
   × R2: the selection survives task completion and a FRESH host owner (persistence), activating the next task
   × R3: disabling the global preference revokes a Learn-generated binding immediately
 Tests  3 failed (3)
```

Intended assertion failures actually observed:

| Discriminator | Failure |
| --- | --- |
| R1 | `AssertionError: expected 'none' to be 'all-learn'` — the incumbent pre-task configuration sees no Learn selection at all (`store.peekArmed()` is `"none"`; the incumbent refuses pre-task Learn) |
| R2 | `AssertionError: expected false to be true` — `consumePendingOverride("session-alm02-A")` on a fresh store returns `false`: there is no persistent selection to activate the next task |
| R3 | `AssertionError: expected undefined to be defined` — no Learn consent token exists to revoke |

## Restore (byte-identical) and GREEN

`git checkout HEAD -- apps/vscode/src/sdk/session-auto-approval.ts` restores the
committed repaired bytes; `git status --short` shows only the untracked ACT
evidence directory (no tracked delta), then the same discriminator:

```
 ✓ src/sdk/__tests__/alm02.w1.global-learn.test.ts (3 tests) 6ms
 Test Files  1 passed (1)   Tests  3 passed (3)
```

## Still OPEN (not claimed)

* **Ablations not executed**: (a) persistence-restore omitted, (b) automatic
  per-task binding omitted/delayed, (c) generation revalidation omitted. The
  discriminator currently covers the store-level lifecycle only, so the host
  binding path (`SdkController.ensureGlobalLearnBinding` /
  `learn-admission.ensureCurrentLearnBinding`) needs its own witness before
  ablation (b)/(c) can fail an intended assertion.
* Instrumented first-call ordering witness not built.
* W2 panel, W3 formal/correspondence, W4 gates and durable seal not started.
