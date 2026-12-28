# W3e — unfiltered route conservation (C16 config includes C16 + C11 + C9)

Exact command (no test-name filter, no `-t`, no file argument):

```
env -C apps/vscode /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
  x vitest run --config vitest.config.opd01c9c2c16.ts
```

Actual observed result (command-job `cmd_my7m4d9mltihoea7`), on the clean
committed subject `465577600`:

```
 Test Files  3 passed (3)
      Tests  5 passed (5)
```

Per-file, unchanged and unfiltered:

| File | Tests | Observed |
| --- | --- | --- |
| `opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts` | 1 | passed — C11_POS 9 rows emitted, run_LOQNoYCS / session 1798482635537_yu2r1 |
| `opd01c9c2c9.registered-bound-start-capture.test.ts` | 3 | passed — POSITIVE + NC traces |
| `opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts` | 1 | passed — C16_NEG 9 rows emitted, run_CB4AyMzt / session 1798482635537_812cy |

The C16 P− witness in this unfiltered run independently reproduced the whole
matched-NO trace again (fresh identities: runId run_CB4AyMzt, approvalRequestId
apv1.1798482635537_812cy.1.2.tc_c16_pminus, producer messageId msg_IJyg-WVu,
producer captureSeq 7, consumer captureSeq 10, explicit approved=false /
approvedType=boolean / resolutionCount 1, executorAdmissions [], exactly one
effectiveSettlement norm 6 / rawSeq 27 / writer
session-event-turn-complete-resumable-straggler-preserve / phase
awaiting_followup / branch ordinary-awaiting-followup / occurrenceClass 11 /
pauseReasonAbsent true, terminalAdmissionVerdicts [{incomingOccurrence
run_CB4AyMzt, authorized true}], runStatus completed, timeouts []).

No case was skipped, filtered or excluded. The historically sealed P+ C15
(9/216) and C9 B1/B2 (8/134) results were not re-qualified here; only the
unchanged route was exercised for conservation, as authorized.
