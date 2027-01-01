# W2b — R:Q06b and R:Q06c (PARTIAL: R:Q06c witnessed, R:Q06b open)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Status: **R:Q06c DISCRIMINATOR EXECUTED AND GREEN; R:Q06b NOT yet witnessed.
Item NOT attested.**

## 1. The insufficiency being repaired

`alm05c8.q-remaining-receiving.test.ts` (~lines 297-330) emits BOTH cells from
one absence guard: a content_start/content_end pair whose
`executionDisposition` is deliberately absent, asserting no synthesis, then
`emitAlm05Observation({ arm: "R", key: toolName === "run_commands" ? "Q06b" :
"Q06c", facts: { dispatchKnowledge: "absent_is_opaque" } })`. The two cells are
the same measurement with different tool names — exactly what the frozen
manifest records as capture-insufficient.

## 2. R:Q06c — real already-started state (EXECUTED)

The receiving translator has a genuine, DISTINCT started/non-terminal state:

- `apps/vscode/src/sdk/message-translator.ts:2684` —
  `let commandExecutionDisposition: "executed" | "rejected_before_execution" | "backgrounded" | undefined`
- `:2674-2675` — backgrounded envelope detection
  (`isBackgroundedCommandOutput(outputStr) || findBackgroundedCommandJob(event.output) !== undefined`),
  envelope `{ status: "running", jobId }` from the run_commands background path
- `:2685-2690` — `commandExecutionDisposition = "backgrounded"` (wins over the
  runtime-stamped disposition: the tool DID execute but did NOT terminate)
- `:2726-2727` — the row is emitted with `commandCompleted: !isBackgroundedEnvelope`
  (false) and the disposition

New witness
`apps/vscode/src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts` drives the
REAL envelope through the REAL translator (`translateSessionEvent` over a
`CoreSessionEvent` wrapper) and observes:

- `commandExecutionDisposition === "backgrounded"`
- `commandCompleted === false`
- the still-running job id is named in the row (started/event identity)
- `policyRefused === undefined` (no fabricated typed refusal, no synthesized
  not-executed claim)
- emits `R:Q06c` facts `{ dispatchKnowledge: "started_non_terminal",
  executionDisposition: "backgrounded", commandCompleted: "false",
  startedJobIdentity: "observed" }`

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts
  -> 1 pass / 0 fail, 5 expect() calls
```

This is NOT the absent-disposition measurement, contains no fabricated
pre-executor stamp, and adds no execute.

## 3. R:Q06b — scoped mixed batch (EXECUTED)

The witness is attached to the REAL mixed-batch owner harness in
`apps/vscode/src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts`
("refused occurrence at INDEX 0 beside an admitted sibling at index 1"), which
already asserts the discriminating facts. The new emission records only the
ACTUAL observed values:

- `dispatchKnowledge: "scoped_mixed_batch"`
- `refusedDisposition: "rejected_before_execution"` (the refused occurrence)
- `siblingDisposition: "executed"` (the admitted sibling)
- `executorCalls: "1"` — the refused slot never reached the executor; the
  sibling reached it EXACTLY once (no re-dispatch)
- `siblingCarrier: "no_policy_refusal_on_sibling"` — the typed refusal carrier
  exists ONLY on the refused occurrence
- `refusedCarrier: "typed_policy_refusal"`

Observed console facts from that run: `{"executorCalls":1,
"refusedDisposition":"rejected_before_execution","admittedDisposition":
"executed","commandRows":2,"refusedRows":1}`.

The refusal therefore neither asserts not-executed for the started sibling nor
re-dispatches it, and the sibling keeps its own ordinary dispatch record.

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts
  -> 3 pass / 0 fail, 21 expect() calls
```

## 4. Superseded absence-guard emission removed

`alm05c8.q-remaining-receiving.test.ts` no longer emits `R:Q06b`/`R:Q06c` from
the absent-disposition guard (the same `absent_is_opaque` fact on two tool
names). Its assertions are unchanged — absence must still synthesize neither a
dispatch claim nor a trusted refusal.

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c8.q-remaining-receiving.test.ts \
  src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts
  -> 5 pass / 0 fail, 30 expect() calls
```

## 5. Manifest expected facts aligned

`tools/formal-verification/verification/alm05.correspondence.manifest.ts` —
`R:Q06b` expectedFacts now the six observed mixed-batch facts; `R:Q06c`
expectedFacts now `{ dispatchKnowledge: "started_non_terminal",
executionDisposition: "backgrounded", commandCompleted: "false",
startedJobIdentity: "observed" }`. Both cells remain declared
`capture_insufficient` — the observations are now genuine discriminators, but
promoting the relation is a separate decision with its own controls.

Regression after the manifest change (status suites):
`111 pass / 0 fail, 266 expect() calls` across validator + provenance + content
+ receipt.

## 6. `executed:false` scoping (recorded, not reinterpreted)

The typed refusal carrier on the refused occurrence is decoded through the
STRICT `decodePolicyRefusal`, which returns `undefined` unless
`executed === false` (sdk/packages/shared/src/llms/tools.ts:545-553). Its
`executed: false` is therefore scoped to THAT refused occurrence alone:

- it is NOT a claim that the batch did nothing — the admitted sibling really
  executed (`siblingDisposition: "executed"`, `executorCalls: "1"`);
- the started/backgrounded sibling (R:Q06c) is NOT reinterpreted as the refused
  occurrence: the backgrounded row carries
  `commandExecutionDisposition: "backgrounded"` and NO typed refusal
  (`policyRefused === undefined`, asserted in the witness);
- no new execute was added and no pre-executor stamp was fabricated for any
  occurrence that had already started.

No production, model, oracle, corpus or Elm byte was changed.


