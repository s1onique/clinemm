# W1 — R22-X: ONE applied reconnaissance occurrence across the composed chain

Artifact under test:
`apps/vscode/src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts`
(extension of the existing suite; no new testbed).

Classification: **SYNTHETIC_REAL_PRODUCTION_SEAM** — controlled fixture input
driven through actual production seams. NOT live.

Command (qualifying subject `9e952a0348c6e4406d92cbbf06fc8cca09e66828`):
```
bun apps/vscode/node_modules/vitest/vitest.mjs run --root apps/vscode \
  --config <abs>/apps/vscode/vitest.config.ts \
  src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts \
  --reporter=verbose
```
Result: **Test Files 1 passed (1); Tests 10 passed (10)** (7 incumbent R22a/R22b
+ 3 new R22-X). Full text in `focused-suite.log`.

## Composed positive (R22-X)

One applied reconnaissance terminal occurrence is driven by the real
`AgentRuntime` decision/application seam to the independent reconnaissance
continuation exhaustion stop, and THAT occurrence is handed — unedited, with its
session/run/occurrence identity — through each real receiver in order:

| # | Seam (producer → consumer) | Asserted expected vs observed |
| --- | --- | --- |
| 1 | runtime decision/application → applied stop record | applied terminal stop recorded (not the decision's proposed reason alone) |
| 2 | `ModelBehaviorTraceRecorder` / retention → `getRetainedAppliedStopEvidence` | the retained record is the same applied occurrence |
| 3 | retained applied stop → `readTerminalOccurrenceAttribution` | attribution resolves to that occurrence; terminal reason is exactly `execution_stagnation_reconnaissance_continuation_exhausted` |
| 4 | runtime event → `projectMbtPayload` | the exact stopReason survives; never degrades to an empty/UNKNOWN payload |
| 5 | typed decision history → `projectStagnationDecisionHistory` | evaluation reason and applied stop reason remain distinct and conserved |
| 6 | `projectExecutionStagnationSettlement` → existing session settlement writer seam | settlement/disposition derived from the applied record |
| 7 | operator pause classification/presentation | truthful label/detail; no false claim of "consecutive unproductive rounds" |

## Adverse controls (same suite, same run)

| Control | Asserted |
| --- | --- |
| Wrong occurrence / session / run with the SAME reason string | must NOT attribute or consume it as the target applied stop |
| Decided-but-not-applied, non-terminal, undelivered | no invented applied reconnaissance cause |
| Operator abort; unknown/malformed reason | incumbent distinctions and fallbacks conserved |
| Ordinary stagnation stop (positive) | ordinary reason, settlement and presentation unchanged |
| Adverse comparator | wrong reason / wrong counters / substituted unrelated occurrence FAIL the exact assertions; the correct record passes |
| Observer sensitivity | not a vacuous filtered event stream (an unrelated occurrence is observably excluded) |

## Honest limitation (recorded, not worked around)

The reconnaissance abort-request payload omits `stagnationTerminalEvaluationSeq`,
so `AppliedTerminalOutcomeEvidence.detail` carries only `stopReasonCode`. The
measured streak/counters are preserved in the **retained abort-request record**
and are asserted there against independently declared expectations. No production
instrumentation was added to close this; the identifier is not claimed where it
cannot be observed.

## Scope classification

R22-X is **SUPPLEMENTARY** evidence, not a canonical campaign phase. It is bound
to the qualifying commit by source, command and output.
