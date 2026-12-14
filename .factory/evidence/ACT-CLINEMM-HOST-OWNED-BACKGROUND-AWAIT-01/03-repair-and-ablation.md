# HOBA-01 — W3 repair and W4 guidance (with causal ablation)

## Selected affordance

Extend the EXISTING `command_status` tool (a separate `command_await` tool was
not added; both were not implemented):

```ts
type CommandStatusInput = { jobId: string; waitMs?: number; awaitTerminal?: boolean }
```

`waitMs` keeps its exact incumbent contract (bounded; may return `running`).
`awaitTerminal: true` is the new host-owned terminal await. `waitMs: 30000` was
NOT globally reinterpreted.

## Waiting semantics

`CommandJobManager.awaitTerminal({ jobId, signal?, maxWaitMs? })`
(`apps/vscode/src/sdk/command-job-manager.ts`):

- validates the job via the incumbent `lookup()`; unknown/foreign ids are
  refused immediately (`unknown_job`);
- if the job is already terminal (or finalized between observation and call)
  it returns the authoritative snapshot immediately;
- otherwise it awaits `job.terminalTransitionPromise` — the per-job deferred
  that `start()` pre-creates before the active-map mutation and `finalize()`
  resolves exactly once, so a completion that races or precedes registration
  cannot be lost;
- the wait ends on the command's OWN authoritative deadline (bounded by
  `maxExecutionDeadlineMs`), so no unbounded obligation exists;
- it never terminates, relaunches, extends, re-owns or reinterprets the command.

`Promise.race` gives at-most-once settlement, so a completion racing an abort
(or a duplicate notification) cannot produce two continuations.

## Cancellation and resource conservation

- The caller's `AbortSignal` ends the WAIT only; the command survives
  (`GREEN-04` asserts the job is still active afterwards).
- The abort listener is removed and the await timer cleared in a `finally`
  block, on every path.
- `terminalTransitionPromise` carries a rejection guard, so there is no
  unhandled-rejection path.

## Process exit vs result readiness

The await does not subscribe to a lower-level `exit`/`close` event. It awaits
the incumbent `finalize()`-resolved deferred and then re-reads the manager's
own snapshot, so
`PROCESS_EXIT != COMMAND_RESULT_READY != AUTHORED TERMINAL RECEIPT` is
respected: only the incumbent terminal publication ends the wait.

## Terminal receipt authority

The tool routes the awaited terminal observation through the UNCHANGED
downstream pipeline (running-projection reconciliation, Path B/C/C′ drains,
response shaping). No new receipt authority, no manufactured terminal state,
no duplicate consumption.

## Tool timeout ceiling

The declared `timeoutMs` moved from `MAX_STATUS_WAIT_MS + 5_000` to
`DEFAULT_EXECUTION_DEADLINE_MS + 60_000`. A bounded `waitMs` call still
resolves within `MAX_STATUS_WAIT_MS`, so legacy behaviour is unchanged; the
ceiling now follows the command authority the await observes instead of
aborting at 35s the very wait this ACT introduces.

## W4 model-facing guidance

Production surface = the `command_status` tool definition (there is no separate
prompt). The incumbent polling instruction ("re-check this job yourself") was
replaced with selection guidance:

- independent authorized work remains → continue that work;
- need progress/output → immediate snapshot (`waitMs: 0`);
- need deliberately bounded observation → positive `waitMs`;
- blocked solely on the final result → `awaitTerminal: true`;
- need to terminate → existing `cancel_command`.

The text states explicitly: "PREFER `awaitTerminal: true` OVER REPEATED BOUNDED
WAITS. A bounded wait that returns state=running costs you another model
request…", and "Do not relaunch the command merely to obtain its result".

The bounded-wait and immediate affordances were NOT removed, and no
provider-specific prompt instruction was added.

## Causal ablation (AC38)

```
HOBA01_ABLATION {"incumbent_scripted_wait_renewals":4,
                 "repaired_scripted_wait_renewals":0,
                 "incumbent_terminal_state":"exited",
                 "repaired_terminal_state":"exited",
                 "terminal_result_conserved":true}
```

Same command lifecycle, same observation target. Bypassing the repair (legacy
bounded wait) RESTORES the amplification, so the causal claim is qualified. No
production ablation switch was added.

**Observation-boundary correction (HOBA-01-C1):** this ablation is qualified at
the **command-tool boundary** — the driver's own invocation count and the tool's
own terminal result. It does not observe the production runtime's inference
admission, provider dispatch or logical budget debit; those boundaries are
`NOT_EXECUTED` here. The assertion `repairedRenewals === 0` is derived from a
driver that returns `invocationCount: 1` by construction, so it confirms the
tool settles once rather than measuring runtime continuation.
