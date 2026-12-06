# HCE-02 — RESTART AUTHORITY HOTFIX (delivery)

**Subject (entry):** `3bd35cf00`
**Authorization:** C1 — one new P0. Experimental provider calls: **ZERO**.
**Disposition:** **TASK_RESOURCE_CONTAINMENT_PARTIAL_SOURCE_QUALIFIED.**

## Defect

`TaskResourceBudgetAuthority.acquire()` returned `undefined` whenever `limits`
was absent, **before** considering restored accounting:

```ts
const live = this.budgets.get(taskId);
if (live) return live;
if (!limits) return undefined;   // ← defect: restored budgeted task → unbounded
```

A task that was budgeted before a host restart, resumed by a host that no
longer carried `CLINE_RESOURCE_*`, therefore received **no** resource
containment at all — silent unbounded inference where explicit operator
authorization should have been required.

## Repaired behaviour

1. `acquire()` now refuses to return `undefined` for a task that is
   **restored** (no live in-process accounting) **and recorded as previously
   budgeted**: it returns an envelope that denies inference with
   `RESOURCE_ACCOUNTING_UNAVAILABLE` until the operator explicitly
   re-authorizes (`authorizeAfterRestartAccountingLoss`).
2. The distinction between "previously budgeted" and "genuinely unbudgeted" is
   carried by the task's **existing** session manifest — no new persistence
   subsystem. `TASK_RESOURCE_BUDGETED_METADATA_KEY = "task_resource_budget"`
   is written into `SessionManifest.metadata` (an already-existing
   `Record<string, unknown>` field) only when the task really received an
   admission envelope, and is read back on restart
   (`wasTaskPreviouslyBudgeted` / `markTaskAsBudgeted`).
3. The marker is a record of **prior authorization**, never an authorization
   itself: it grants nothing, and it is not consulted unless the host is
   resuming a task with no live accounting and no re-declared limits.

No durable per-request accounting subsystem was added. No quota
re-classification, no scaling matrix re-run, no operator UI, no new governance
subsystem.

## Witness (zero provider calls)

`sdk/packages/core/src/runtime/host/local-runtime-host.restart-authority.hotfix.hce02.test.ts`
drives the real `LocalRuntimeHost.startSession` path; dispatch counts come from
the real `AgentRuntime` built from the host-captured `AgentConfig`.

| Case | Establishes |
| --- | --- |
| T1 | budgeted task → allowance consumed (2 dispatches) → host recreated → same task resumed **without** limits ⇒ **zero** dispatches until explicit operator reauthorization, then exactly the reauthorized amount (1) |
| T2 | **DEFAULT OFF conserved**: a durably persisted *unbudgeted* task resumed after restart still receives no envelope (no new denial) |
| T3 | **new-task independence conserved** across the restart path (fresh task, own envelope, own 2 dispatches) |

**RED (observed):** with only the new fail-closed branch neutralised (i.e. the
`3bd35cf00` behaviour), T1 and T3 failed with
`AssertionError: expected undefined to be defined` — the resumed task received
no envelope at all. **GREEN (observed):** after restoring the branch the
witness passes 3/3, and the pre-existing owner witness
(`local-runtime-host.task-resource-budget-owner.hce02.test.ts`) still passes
3/3.

## Conserved qualified behaviour

- DEFAULT OFF for genuinely unbudgeted tasks (no envelope, no denial).
- New-task independence (a different task id owns a different envelope).
- Same-task in-process ownership (recreation reuses the SAME envelope object;
  consumed counters, elapsed origin and blockers conserved).
- Cumulative authorization (`authorizeOperatorLimits` grants only the
  remainder of a raised ceiling).
- Explicit restart reauthorization is still the ONLY way a restored task's
  admission is lifted — now required exactly when it should be, including when
  the restarted host carries no limits.

## Retained limitations (accurate)

- **Structured provider-error production** is unchanged; no second classifier
  and no new provider-error mapping was added.
- **Actual host completion conservation** is unchanged; resource denial still
  surfaces as a truthful `failed` run result through the existing failure path
  and never marks a task completed.
- **Submission accounting** is unchanged; a denied logical admission is still
  never recorded as a submitted request.
- **Operator-facing live reauthorization** remains programmatic only
  (`authorizeAfterRestartAccountingLoss` / `authorizeOperatorLimits`); there is
  no new operator UI or live prompt, as authorized.
- **Restart accounting is conservative**: the marker proves the task WAS
  budgeted, not how much it consumed. Reauthorization after a restart therefore
  grants the operator's newly declared ceiling to a fresh in-process envelope;
  cross-process counter persistence remains out of scope and must NOT be
  inferred from this hotfix.
- **Marker write failures are non-fatal** (logged + reported as a handled
  telemetry warning): a task whose marker could not be written remains in the
  conservative pre-hotfix posture for that restart, and is never granted extra
  authority.
- **SDK-internal transport retries, external shell inference, estimated cost,
  nested/subagent inference** remain outside this authority (unchanged from
  CORRECTION-01).
- **Submission-observer ordering**: DEFERRED — no existing witness allowed a
  bounded, local correction within this P0.
