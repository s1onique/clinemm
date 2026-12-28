# ACE-02 — W3 formal qualification receipt (STATUS: NOT_PERFORMED)

## Status

`W3 = NOT_PERFORMED` in this session.

No ACE-02 Dafny model, correspondence harness, strict comparator, semantic
mutant campaign or compiled-oracle capture was produced. Therefore:

| Obligation | Status |
| --- | --- |
| Q01–Q07 contract and real proof (`ace02.structured-command-admission.dfy`) | NOT_STARTED |
| `ace02.correspondence-harness.dfy` | NOT_STARTED |
| `ace02.correspondence-check.ts` strict comparator | NOT_STARTED |
| Fresh `dafny verify` + separate `dafny audit` | NOT_RUN |
| Semantic mutant roster M01–M09 | NOT_RUN (0 killed, 0 survived) |
| Compiled oracle (Dafny → target) + independent runtime capture | NOT_RUN |
| Intended-cause negative controls on the comparator path | NOT_RUN |

Toolchain available if resumed: `dafny --version` → `4.11.0` (on PATH).
Existing predecessor formal assets were left byte-identical (no edits to
`tools/formal-verification/verification/aar01c1.*` or `aar01c3.*`).

## What this means for the disposition

Because the mandatory formal gate is incomplete, the ACT terminal disposition
cannot be D1. `SOURCE_QUALIFICATION = NOT_CLOSED`,
`EFFECTIVENESS = INCONCLUSIVE`.

## Residual / reopen condition

The formal arm can be resumed directly against the committed repair seam:
the contract subject is the versioned `RunCommandsDirectArgvInputSchema`
admission + the existing `correlateExecutionPlan` identity binding + the
route selector `directArgvAdmission === (executionMode === "backgroundExec")`.
Reopen condition: implement `ace02.structured-command-admission.dfy`,
`ace02.correspondence-harness.dfy`, `ace02.correspondence-check.ts`, run
verify/audit/mutants/compiled correspondence and record receipts.
