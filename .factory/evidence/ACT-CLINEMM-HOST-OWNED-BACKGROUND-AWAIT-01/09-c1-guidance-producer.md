# HOBA-01-C1 W3 — production guidance producer (executed)

Closes HOBA-01-F05 (`INCIDENT_GUIDANCE_PRODUCER_UNVERIFIED`).

## Exact producer of the incident literal

The literal from the original incident —

```
The bounded wait may return running again; if so, keep waiting on the same job id.
```

— is produced in exactly one place in the working tree:

| Location | Role |
| --- | --- |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts:2530-2536` (pre-change) | `awaitInstruction`, embedded in the RUNNING envelope of the REAL `run_commands` tool as `await.instruction` |

`apps/vscode/dist/extension.js` also contains the string, but it is build
output, not a producer. The only other occurrence was the assertion in
`apps/vscode/src/sdk/__tests__/async-command-affordance01.aca01.test.ts`, which
pinned the old wording.

So the `command_status` tool description alone did NOT supersede the incident
guidance: a second model-facing producer still instructed repeated bounded
waits. That is the conflict the review asked to confirm or refute, and it was
confirmed.

## Change (bounded, one producer, guidance sentence only)

`awaitInstruction` now selects the affordance instead of prescribing renewal:

- blocked SOLELY on the final result → `{"jobId","awaitTerminal":true}` — one
  invocation, host waits for the authoritative terminal outcome, no further
  request;
- deliberately bounded observation → `{"jobId","waitMs":MAX_STATUS_WAIT_MS}`,
  explicitly labelled as costing another request when it returns
  `state=running`;
- `PREFER awaitTerminal over repeated bounded waits.`
- retained verbatim: the lifecycle truth sentences and
  `do not relaunch the command merely to obtain its result`.

Untouched: the bounded-wait affordance, the advertised `await` payload keys and
`waitMs` value, the job identity, the notification-owned variant
(`notification=pending` ⇒ do not repeatedly await), and every authority the ACT
does not own. No new event, no new tool, no provider-specific string matching —
the change is data-shape/centralized-text only.

## Witness (exercised through the real producer)

`async-command-affordance01.aca01.test.ts` obtains the RUNNING envelope from the
REAL `createVscodeRunCommandsTool` and reads `await.instruction` from the parsed
result:

```
Async-command affordance suite: 7 passed (7), RC=0
```

The updated assertion now requires the envelope to

- NOT contain the superseded renewal advice,
- NOT contain `keep waiting on the same job id`,
- contain `"awaitTerminal":true`, and
- contain `PREFER awaitTerminal over repeated bounded waits`,

while the preserved assertions still require the lifecycle sentences, the exact
advertised bounded payload `{"jobId":"…","waitMs":30000}`, and the anti-relaunch
sentence. The notification-owned variant's assertions (`notification=pending`,
`do not repeatedly await this job`) are unchanged and still pass.

## Classification

```
PRODUCTION_GUIDANCE_CONSISTENT=true   (single producer reconciled, exercised)
GUIDANCE_DRIFT_REMAINING=none_found
```

`AUTONOMOUS_MODEL_ADHERENCE` remains `NOT_MEASURED`: whether a live model
actually selects `awaitTerminal` is the operator live canary, not this witness.
