# W3 — Bounded Ownership Repair Receipt

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W3 — Bounded production repair
**Disposition:** `BOUNDED_OWNERSHIP_REPAIR_GREEN`

---

## W3.1 The repair

**One file, one decision boundary, one added predicate term.**

| Property | Value |
|---|---|
| File | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` |
| Boundary | LHOWA01 predicate at the `done`-without-committed-terminal-response branch |
| Lines changed | 1 predicate + 1 term + 1 reuse (`activeJobs:` now uses the single snapshot) |
| New public API | **none** |
| New wire/protocol field | **none** |
| New decision-maker | **none** |
| New ownership registry | **none** |
| New state | **none** |

### The added term

```ts
// after `ownerStillRunning`:
const activeJobOwnershipSnapshot = this.options.getActiveJobOwnershipSnapshot?.() ?? []
const unattributableRunningJob = activeJobOwnershipSnapshot.some(
    (job) => job.state === "running" && job.ownerSessionId == null,
)

const outstandingAutonomousWork =
       ownerStillRunning
    || unattributableRunningJob
    || pendingPromptAuthorityUnknown
    || pendingPromptsKnown > 0
    || activeNotifyCount > 0
```

The BOCOR diagnostic capture at the same boundary now reuses
`activeJobs: activeJobOwnershipSnapshot` instead of calling
`getActiveJobOwnershipSnapshot()` a second time — one observation per decision,
and the recorded `outstandingAutonomousWork` is truthful about the new term.

## W3.2 What the term means, and why it is the minimal correct thing

`hasRunningBackgroundJobForOwner` can only answer `true` for a job whose
`ownerSessionId` **equals** the queried session (`command-job-manager.ts:3865`).
It therefore returns `false` for three distinct worlds:

| World | Truth | Required decision |
|---|---|---|
| no running job | nothing owns execution | handoff justified |
| running job, owner **unattributable** (`undefined`/`null`) | execution IS live, ownership cannot be attributed | **retain** (fail closed) |
| running job, owner = **another known** session | execution belongs elsewhere | handoff justified for THIS session |

Before the repair, worlds 1, 2 and 3 were indistinguishable and all licensed
`awaiting_followup`. The repair separates world 2 only.

`reevaluateDeferredContinuation` in the same module already applies exactly this
posture to the same unknown-owner fact for containment failures (owner-scope
fail-closed, entry RETAINED). The repair makes the two paths agree. **This is
correcting an existing classification decision, not introducing a second
authority.**

## W3.3 Availability semantics (deliberately conservative)

`getActiveJobOwnershipSnapshot` is optional. When a host does not wire it,
`?? []` yields an empty snapshot, `unattributableRunningJob` is `false`, and
behaviour is **exactly** as before the repair.

Consequences, stated plainly:

- **No predecessor contract is broken by omission.** `BCAFG01-BYPASS`
  ("guard omitted ⇒ unchanged behaviour") and `BCAFG01-IDENTITY-MISMATCH` both
  still hold, because their harnesses do not wire the snapshot option.
- In **production** the option **is** wired
  (`SdkController.ts:3235-3250` → `VscodeSessionHost.getActiveJobOwnershipSnapshot`
  → `CommandJobManager.getActiveJobOwnershipSnapshot`), so the repair is
  live-effective on the affected host.
- The residual fail-open for a host that wires **neither** the liveness guard nor
  the identity snapshot (OC3) remains, is **out of scope** for this ACT, and is
  recorded as a separate P1 finding rather than silently repaired.

## W3.4 RED → GREEN

Same file, same assertions, no test-semantics change.

| Run | Command | Result |
|---|---|---|
| Before repair | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts` | **1 failed \| 3 passed** — `EOC02-RED-OC1` failed with `expected 'awaiting_followup' not to be 'awaiting_followup'` |
| After repair | same | **4 passed (4)** |

The three conservation witnesses (`C01`, `C12`, `C05`) passed **before** and
**after**, so the repair changed exactly the one behaviour it was meant to change.

## W3.5 Predecessor conservation (executed)

```
bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/background-command-awaiting-followup-guard01.bcafg01-synthetic-real.test.ts \
  src/sdk/__tests__/background-command-terminal-continuation01.btcont01.test.ts \
  src/sdk/__tests__/runtime-task-progression-post-terminal-authority-discriminator.acas01-synthetic-real.test.ts
→ Test Files  1 failed | 2 passed (3)
  Tests       1 failed | 18 passed (19)
```

`bcafg01` (the predecessor that *characterizes* the old behaviour) and `btcont01`
both pass unchanged. The single failure is `ACAS01.2`.

## W3.6 The one failing gate is PRE-EXISTING, not ACT-owned

`ACAS01.2` asserts that a slice of `SdkController.ts` must not contain the string
`CommandJobManager`. It failed identically **before** this ACT touched anything:

| Condition | Evidence |
|---|---|
| `SdkController.ts` modified by this ACT? | No — `git diff --stat apps/vscode/src/sdk/SdkController.ts` is empty |
| Occurrences of `CommandJobManager` in that file | 9 (pre-existing) |
| Result at pristine coordinator (W3 repair temporarily stashed) | **1 failed \| 3 passed** — identical failure at line 339 |
| Result with W3 repair applied | **1 failed \| 3 passed** — identical failure at line 339 |

Baseline established by `git stash push -- apps/vscode/src/sdk/sdk-session-event-coordinator.ts`,
re-running, then `git stash pop` (stash list confirmed empty afterwards; repair
confirmed present with 2 occurrences of `unattributableRunningJob`).

**ACT-owned diagnostic delta: zero.** This is a pre-existing drift-pin failure
about `SdkController` source structure, unrelated to execution-ownership
semantics.

## W3 acceptance

| Criterion | Status |
|---|---|
| Original RED becomes GREEN | ✅ 1 failed → 4 passed |
| Test semantics unchanged | ✅ same file, same assertions, no weakening |
| Repair addresses the established causal mechanism | ✅ unknown-owner collapse at the frozen boundary |
| Existing authority remains singular | ✅ term added to the one existing predicate |
| Production changes narrowly scoped | ✅ 1 file, 3 edits, no API/state/protocol change |
| No new unbounded autonomous behavior | ✅ sets the existing `deferredContinuation` marker; Site A re-drives it; no new loop |
| Relevant focused gates pass | ✅ 4/4 witness + 18 predecessor tests; 1 pre-existing failure proven at baseline |

**Disposition: `BOUNDED_OWNERSHIP_REPAIR_GREEN`.**

