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

## 3. R:Q06b — open

The mixed-batch sibling seam lives in
`apps/vscode/src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts`:
"refused occurrence at INDEX 0 beside an admitted sibling at index 1" and
"refused occurrence at a NON-FIRST index (index 1) beside an admitted sibling at
index 0", asserting the executor runs exactly once
(`expect(emission.execute).toHaveBeenCalledTimes(1)`), the refused occurrence's
disposition `rejected_before_execution` vs the sibling's `executed`, and that
the admitted sibling keeps its OWN ordinary dispatch record. That harness — not
the absence guard — is the R:Q06b owner seam; a W2b witness must emit the
declared refusal plus the separate sibling state/carrier from ACTUAL observed
values.

## 4. Still to do for this item

1. Emit the R:Q06b observation from the real mixed-batch harness (declared
   refusal must not assert not-executed for the sibling and must not
   re-dispatch it; observe the separate sibling state and carrier).
2. Update the frozen manifest's expected facts for R:Q06b and R:Q06c from
   `{ dispatchKnowledge: "absent_is_opaque" }` to the observed facts, and drop
   the superseded absence-guard emissions from the c8 witness, BEFORE either
   cell can move off `capture_insufficient`.
3. No production, model, oracle, corpus or Elm byte was changed.
