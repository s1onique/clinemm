# W3e — fresh replay and inherited route conservation (C19)

## 1. Fresh independent trusted replay (c19-positive-replay)

Independent fresh invocation (new process, new runner-owned outside-repo scratch,
new token, new invocation id) on the clean committed subject
`08264b0eb170b65245d74ce0818262b17ee341c8` / tree
`39f571fec15258953f04a8c868614a0801186a2d`:

```
python3 docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-EXECUTABLE-CLOSURE-01/evidence/run-c19.py c19-positive-replay <outdir>
```

Observed: `admitted=true`, `closureCount=15`,
`comparatorDispatches=1`, `qualifyingGreen=true`, `reasons=[]`,
`steps=[["dafny_build_c19",0],["node_c19_oracle",0],["vitest_c19_witness",0]]`,
`strictSerialization` both parsed with 13 keys, `invocationId`
`c19-c19-positive-replay-ac9669a99bb5`. Fresh raw run identities retained in
`evidence/w3e-replay/` (context, receipt, verdict log, module observation).

## 2. Inherited unfiltered combined C16 route (C16 + C11 + C9)

Exact command (no filter, no `-t`, no file argument):

```
env -C apps/vscode /Volumes/UserData/Users/chistyakov/.bun/bin/bun x vitest run --config vitest.config.opd01c9c2c16.ts
```

Observed on the clean committed subject `b8549fdb9650cd18d8599205718dbdd46c74b182`:

```
 Test Files  3 passed (3)
      Tests  5 passed (5)
```

Per-file: `opd01c9c2c9.registered-bound-start-capture.test.ts` (3 tests),
`opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts` (1 test),
`opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts` (1 test).
Raw output: `w3e-c16-route.log`. The C16 P− witness again reproduced the whole
matched-NO trace with fresh identities (runId `run_4O8g61wx`, session
`1798711331785_yafw9`, approvalRequestId `apv1.1798711331785_yafw9.1.2.tc_c16_pminus`,
one effective settlement norm 6 / rawSeq 27 / writer
`session-event-turn-complete-resumable-straggler-preserve` / branch
`ordinary-awaiting-followup`, executorAdmissions []).

## 3. Targeted Pq-relevant coordinator selection

Explicit scope selection (not a claim that the whole file passed):

```
cd apps/vscode && ~/.bun/bin/bun x vitest run src/sdk/sdk-interaction-coordinator.test.ts -t ask_question --reporter=verbose
```

Observed: `Test Files 1 passed (1)`, `Tests 7 passed | 49 skipped (56)`,
exit 0. The seven selected cases (verbatim from the verbose reporter):

1. `emits ask_question and resolves it with rendered user feedback`
2. `resolves ask_question with attached images and files: 'Use this design'`
3. `resolves ask_question with attached images and files: undefined`
4. `settles an answered ask_question on cancel while its attachments are still loading`
5. `accepts an ask_question response as soon as the ask is emitted`
6. `settles ask_question during its state post on Task cancelled`
7. `settles ask_question during its state post on Task switched`

Raw output: `w3e-ask-question-targeted.log`.

The five approval/edit-tool failures of the base interaction-coordinator
configuration predate any Pq change and remain `NONBLOCKING_OUT_OF_SCOPE`
(historical C18 baseline); they were not re-run and are not a C19 gate
predicate.
