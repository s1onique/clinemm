# HOBA-01-C1 W2 — changed authority composition (executed)

Witness: `apps/vscode/src/sdk/__tests__/host-owned-background-await01.c1.authority-composition.test.ts`
Result: **6 passed (6)**, RC=0, file duration ~40s (C1-F alone ~37s).

Closes HOBA-01-F02 (`OUTER_TIMEOUT_CONSERVATION_UNQUALIFIED`) and the
executable part of F03 (`AUTHORITY_CONSERVATION_INCOMPLETE`). Nothing was
redesigned: each witness drives the composition HOBA-01 already shipped.

## Composition

Real `CommandJobManager` + real detached subprocesses + real
`createCommandStatusTool` + real `AgentRuntime` + real
`ResourceAdmissionEnvelope` (`enforceLogicalAdmission`). Only the model
transport is scripted. Terminal payloads are recorded by a wrapper that
delegates the tool's `execute` unchanged.

## Witnesses and observed outcomes

| Witness | Authority exercised | Observed |
| --- | --- | --- |
| C1-A normal terminal completion | runtime continuation + receipt delivery | 2 dispatches, 2 admitted debits, 0 denials, `status=completed`, awaited observation `state=exited` carrying `HOBA01_C1_A_OK`, exactly ONE continuation |
| C1-B operator stop during suspension | caller `AbortSignal` + cancellation authority | await returns `ok:false error=await_interrupted`; NO `state`, NO `exitCode` (nothing fabricated); `manager.isJobActive(jobId)===true` afterwards; incumbent `cancel()` still succeeds |
| C1-C host disposal during suspension | `dispose()` | the pending await SETTLES (waiter released) with `ok:true` and `state` in `{cancelled, failed}`; `state !== "exited"`; `getActiveJobIds()` empty — no cross-epoch delivery |
| C1-D budget exhaustion before continuation | `ResourceAdmissionEnvelope` | with `maxLogicalRequests: 1`: 1 dispatch, 1 admitted, 1 DENIED, `status=failed`; the terminal observation was produced but no inference followed it — the incumbent denial is preserved |
| C1-E repeated interruption on the SAME running job | waiter bookkeeping vs lifecycle authority | 12 consecutive interrupted awaits all return `await_interrupted`; the command stays active throughout; after `cancel()` no active job remains |
| C1-F outer timeout boundary | declared ceiling + real dispatcher | declared `timeoutMs = DEFAULT_EXECUTION_DEADLINE_MS + 60_000 = 660000` and `> MAX_STATUS_WAIT_MS + 5_000 (35000)`; a real `sleep 37` await completed through the runtime in ~37s with 2 dispatches and `state=exited` carrying `HOBA01_C1_F_OK` |

## Interpretation (bounded)

- The ten-minute suspended invocation does NOT reopen the renewal
  amplification: C1-A and C1-F both show exactly one authorized
  continuation.
- The await grants NO authority of its own: an interruption ends the wait and
  leaves the command to its owner (C1-B), disposal releases the waiter with the
  manager's disposition (C1-C), and the logical budget authority still refuses
  the continuation it would otherwise admit (C1-D).
- The outer ceiling change is CONSERVED through the real dispatcher: the
  suspension survives the former 35s boundary that would have aborted the very
  wait this ACT introduces (C1-F).
- Retention of interrupted awaits is bounded by the incumbent lifecycle
  authority, not by a new registry (C1-E).

## Classifications (honest)

```
OUTER_TIMEOUT_BOUNDARY_CONSERVED=true        (C1-F, executed)
OPERATOR_STOP_AUTHORITY_CONSERVED=true       (C1-B, executed)
SESSION_EPOCH_AUTHORITY_CONSERVED=true       (C1-C dispose witness, executed)
BUDGET_DENIAL_PRESERVED=true                 (C1-D, executed)
WAITER_RELEASE_CONSERVED=true                (C1-C/C1-E, executed)
NEW_KERNEL_TRANSITIONS=0
NEW_SCHEDULERS=0
```

Not executed, and therefore NOT claimed as PASS: delegated-wait productivity
classification (AC29), turn-transition observation (AC33), terminal eviction
under await (AC14), and task restart during await (AC21). Those authorities
remain unmodified; their composition is unqualified and is recorded as such.

`AUTONOMOUS_MODEL_ADHERENCE` remains `NOT_MEASURED`; the operator live canary is
the authority for model behaviour. Zero paid inference, zero network.
