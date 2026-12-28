# AAR-01-C3 W1 — bounded witness corrections and actual run receipt

PRODUCTION_DELTA=NONE. Only the admitted C2 witness path was edited.

## Corrections applied (test-owned only)

1. **Neutral P03** — declared objective `ls apps/cli` with expected fact = the
   independently generated CLI sentinel ONLY. Both arms complete, deliver the
   same actual fact, and the repaired arm is asserted not to increase any real
   counter (model requests, approval evaluations, cards, declines, receiving
   admissions, prepare attempts, fixture starts, start calls, reformulation
   episodes, follow-up submissions) and to share the same eligible policy.
2. **Causal R** — `reformulationEpisodes` now increments only when an actual
   follow-up submission is submitted AND it is linked (via the captured
   `toolCallId` of the delivered tool-result) to the last submitted invocation
   AND that feedback is an observed NON-ADMISSION (error delivery or a delivery
   carrying none of the objective's facts). Each distinct feedback is consumed
   at most once (a repeated request over the same feedback neither re-counts
   nor re-submits). No increment when no follow-up remains; no increment for an
   admitted-but-incomplete output or a terminal stop. Episode receipts record
   the exact triggering toolCallId / follow-up toolCallId.
3. **Supporting failure controls** — existing fixture options used unchanged:
   - `CTRL_FAIL_PREPARE`: approved decision, prepare actually attempted and
     failed, ZERO fixture starts, objective incomplete, no successful terminal.
   - `CTRL_SILENT_OUTPUT`: started and `exited/0`, required terminal output
     missing → completion false, no episode.
4. **Capture integrity** — the decision INPUTS are captured at the ACTUAL DI
   seams of the production callback:
   - `resolveHostAuthorization`: actual request input, actual
     `buildPathAuthorityEvidence` operands/roots/cwd and the actual composed
     host authorization mode;
   - `getHelper`: wrapper around the real `MvdanShHelper.invoke` returning the
     real parser result to production while recording the ACTUAL result object;
   - the EXISTING `buildStructuredOperandEvidence` seam: baseline returns the
     exact pre-repair value (`undefined`) and records that; the repaired arm
     calls the PRODUCTION `buildStructuredLiteralOperandEvidence` and records
     what it actually returned for that request.
   The C1 model's concrete inputs are then DERIVED (pure projections of the
   captured parser result / evidence / authorization: `parseState`,
   `leavesFromRiskProjection`, `literalInventoryLeaves`,
   `literalInventoryComplete`, evidence and supplement operand observations,
   snapshot mode/grant/roots/cwd/subject). No expected value, no oracle
   decision, no replay is used; the baseline never claims supplemental evidence
   was applied. Unique runId per arm run, unique invocationId per callback
   invocation, unique toolCallId per submission.

## Actual run (fresh working-copy execution)

Command (tool run id `cmd_my7n9kbl8rmjwezm`):

```
~/.bun/bin/bun --cwd apps/vscode node_modules/vitest/vitest.mjs run \
  --config vitest.config.ts src/sdk/aar01c2.measured-receiving.witness.test.ts \
  --reporter=json --outputFile=/tmp/aar01c3-vitest.json
```

Result (read back from the JSON reporter): `3 total / 3 passed / 0 failed`

- `P01 paired — measured receiving and strict CAUSAL reformulation reduction` PASSED
- `mandatory five-key observed rows x both arms (receiving-bound) + negative zero-start controls` PASSED
- `supporting controls — approved-but-failed-prepare and started-but-silent-output` PASSED

Typecheck on the same working copy: `~/.bun/bin/bun x tsc --noEmit -p apps/vscode/tsconfig.json` exit 0.

## Measured P01 pair (actual values, SYNTHETIC_REAL)

| counter | baseline | repaired |
| --- | --- | --- |
| modelRequests | 4 | 2 |
| approvalEvaluations | 3 | 1 |
| pendingApprovalCards | 1 | 0 |
| operatorDeclines | 1 | 0 |
| reformulationEpisodes | 1 | 0 |
| followUpSubmissions | 2 | 0 |
| receivingAdmissions | 2 | 1 |
| prepareAttempts | 2 | 1 |
| prepareFailures | 0 | 0 |
| fixtureStarts | 2 | 1 |
| startCalls | 2 | 1 |
| terminal | exited/0 ×2 | exited/0 ×1 |
| deliveredFacts | [CLI, VSCODE] | [CLI, VSCODE] |
| objectiveCompleted | true | true |

Baseline decision `ask` (`host_mode_all_opaque_authority_indeterminate`,
`path-authority-unbound`); repaired `allow` (`risk_v2_structured_promotion`).
Episode receipt: index 1, triggering `baseline-<run>-tc-1`, `isError=true`,
follow-up `baseline-<run>-tc-2` = `ls apps/cli`. The declined original subject
is submitted exactly once; the two fallback singles are separately authorized
and each decided `allow` by normal policy.

Negative rows N02 / N02B / N07 (both arms): receivingAdmissions=0,
prepareAttempts=0, fixtureStarts=0, startCalls=0, completion=false, decision
not `allow`. N07 observed refusal classes:
`[path-authority-unbound, composition-leaf-refusal]`.

Supporting controls (repaired arm):
- `CTRL_FAIL_PREPARE`: decision allow, receiving 1, prepareAttempts 1,
  prepareFailures 1, fixtureStarts 0, completion false, no exited terminal.
- `CTRL_SILENT_OUTPUT`: decision allow, receiving 1, prepareAttempts 1,
  fixtureStarts 1, terminal exited/0, deliveredFacts [], completion false,
  reformulationEpisodes 0.

This is the W1 checkpoint receipt, not the final C3 seal.
