# HOBA-01-C1 W1 — runtime inference continuation boundary (executed)

Witness: `apps/vscode/src/sdk/__tests__/host-owned-background-await01.c1.runtime-continuation.test.ts`
Result: **1 passed (1)**, RC=0.

## What this closes

HOBA-01-F01 (`EVIDENCE_BOUNDARY_MISMATCH`): HOBA-01 measured wait renewals with a
test-local driver around `tool.execute()`, so `runtime inference admissions`,
`provider dispatches` and `logical budget debits` were reported as counts that
were never observed. This witness moves the measurement to the real boundaries.

## Composition exercised (nothing substituted except the model transport)

| Layer | Real or scripted |
| --- | --- |
| `AgentRuntime` execution loop | REAL |
| Tool admission / iteration / continuation | REAL (runtime) |
| `createCommandStatusTool` | REAL |
| `CommandJobManager` + real detached subprocess | REAL |
| Authoritative terminal publication (`finalize()`) | REAL |
| `ResourceAdmissionEnvelope` + `enforceLogicalAdmission` | REAL |
| `ModelBehaviorTraceSink.onLogicalAdmission` | REAL contract |
| Provider transport (`AgentModel`) | SCRIPTED (one `stream()` call = one dispatch) |

## Measurement points

- `provider_dispatches` = `model.requests.length` — the runtime's own dispatch
  count. It is not a test-local tally.
- `logical_budget_debits` = receipts with `admissionOutcome === "admitted"`
  recorded by the REAL `ResourceAdmissionEnvelope`.
- `observations` = the payloads the runtime actually received from the REAL
  tool (`execute` delegated unchanged, return value recorded).
- Single-launch conservation: every observation of a scenario carries that
  scenario's own `jobId`; the two scenarios have distinct job ids.

## Matched pair

Command `sleep 2; printf 'HOBA01_RT_OK\n'`, `waitBudgetMs: 200`,
`executionDeadlineMs: 120000`, `maxIterations: 20`, envelope
`maxLogicalRequests: 50`. The ONLY changed variable is the observation
affordance in the scripted provider's own script:

- incumbent: `command_status({jobId, waitMs: 400})` six times, then finish.
- repaired: `command_status({jobId, awaitTerminal: true})` once, then finish.

Attribution subtracts 1 initial dispatch and 1 post-terminal iteration.

## Observed result (executed)

```
HOBA01_C1_W1 {"incumbent_provider_dispatches":7,
              "incumbent_wait_renewal_provider_dispatches":5,
              "incumbent_logical_budget_debits":7,
              "incumbent_wait_renewal_logical_budget_debits":5,
              "repaired_provider_dispatches":2,
              "repaired_wait_renewal_provider_dispatches":0,
              "repaired_logical_budget_debits":2,
              "repaired_wait_renewal_logical_budget_debits":0,
              "command_launch_count":2,
              "terminal_result_delivery":true}
```

Incumbent observations: `running` at 612/1017/1419/1820 ms, then `exited` at
2017 ms and 2018 ms. Repaired observation: a single `exited` at 2016 ms.

## Assessment

```
ACTUAL_RUNTIME_CONTINUATION_EXERCISED=true
ACTUAL_PROVIDER_DISPATCH_BOUNDARY_EXERCISED=true
ACTUAL_LOGICAL_BUDGET_AUTHORITY_EXERCISED=true

INCUMBENT_WAIT_RENEWAL_PROVIDER_DISPATCHES=5   (required >= 1)
REPAIRED_WAIT_RENEWAL_PROVIDER_DISPATCHES=0    (required = 0)
INCUMBENT_WAIT_RENEWAL_BUDGET_DEBITS=5         (required >= 1)
REPAIRED_WAIT_RENEWAL_BUDGET_DEBITS=0          (required = 0)

COMMAND_LAUNCH_COUNT_PER_SCENARIO=1
TERMINAL_RESULT_DELIVERY=PASS
```

`AUTONOMOUS_MODEL_ADHERENCE` remains `NOT_MEASURED` (the transport is scripted;
the operator live canary is still the authority for model behaviour). Zero paid
inference, zero network.
