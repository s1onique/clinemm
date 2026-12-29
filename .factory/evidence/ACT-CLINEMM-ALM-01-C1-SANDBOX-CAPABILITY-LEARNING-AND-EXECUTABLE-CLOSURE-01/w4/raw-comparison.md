# ACT-CLINEMM-ALM-01-C1 — W4 paired receiving panel (RAW comparison receipt)

Manifest (frozen before results): `w4/panel-manifest.json` (same directory).
Panel implementation: `apps/vscode/src/sdk/__tests__/alm01c1.w4.paired-panel.test.ts`
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture backend + fixture supervisor; NO OS start, NO live model call).

Command (single, non-composed):

```
/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/alm01c1.w4.paired-panel.test.ts
```

Result: **19 tests passed (19)**, `Test Files 1 passed (1)` (started 18:25:26).

## Paired objective (identical in both arms except the operator-owned Learn disposition)

`run_commands` direct-argv entry `{ command: "echo", args: ["ALM01C1 RECEIVED"] }` — the argv-projection discretionary class
(`host_mode_all_argv_projection_indeterminate`): the rendered display is not a token-faithful projection of the exact argv.
Same policy/settings/capability (task ALL + `seatbelt-experimental` envelope), same fixture sentinels, same fixture stdout `ALM01C1-RECEIVED`.

Arms:
- `enforce` — SessionAutoApprovalOverride "all", NO Learn: the discretionary ASK publishes a REAL approval card through the real
  `SdkInteractionCoordinator`; the simulated explicit operator approval is delivered through the real coordinator
  (`resolvePendingToolApproval(..., "yesButtonClicked", ..., approvalRequestId)`).
- `learn` — task ALL with `LEARN_OVERRIDE` and an operator consent bound to the exact effective envelope (digest of
  `buildExperimentalReconCapability` inputs: cwd, roots, writable/readonly, deny-read, create-only, network, ssh-agent, env mode).

## RAW observations (verbatim `console.log` lines)

```
[alm01c1-w4-p01] enforce: {"cardsPublished":1,"approvals":1,"approved":true,"admissions":1,"prepareCalls":1,"startCalls":1,"fixtureStarts":1,"mandatorySeatbeltExecution":false,"deliveredStdout":true,"modelRequests":2,"learnRecords":0,"decisionKind":"ask","decisionSource":"host_mode_all_argv_projection_indeterminate"}
[alm01c1-w4-p01] learn:   {"cardsPublished":0,"approvals":1,"approved":true,"admissions":1,"prepareCalls":1,"startCalls":1,"fixtureStarts":1,"mandatorySeatbeltExecution":true,"deliveredStdout":true,"modelRequests":2,"learnRecords":1,"decisionKind":"ask","decisionSource":"host_mode_all_argv_projection_indeterminate"}
[alm01c1-w4-p01] cardDelta = 1
```

Primary metric `pendingApprovalCards` (strict baseline minus Learn positive): **1 − 0 = 1** on comparably completed
objectives (both arms: admissions 1, prepareCalls 1, startCalls 1, fixtureStarts 1, deliveredStdout true).

| Key | Observation | Required | Status |
| --- | --- | --- | --- |
| P01.enforce | cardsPublished 1, fixtureStarts 1, deliveredStdout true | yes | PASS |
| P01.learn | cardsPublished 0, admissions 1, mandatorySeatbeltExecution true, prepareCalls 1, fixtureStarts 1, deliveredStdout true, learnRecords 1 | yes | PASS |
| P01.primary | cardDelta 1 on comparable completion | yes | PASS |
| P02.enforce | opaque composition ASK diverted by incumbent composition reformulation (approved false, reason present), cards 0, admissions 0, starts 0 | positive-or-nonreproduction | PASS (reproduced) |
| P02.learn | same opaque ASK Learn-admitted: cards 0, admissions 1, mandatory true, prepare 1, start 1, deliveredStdout true | positive | PASS |
| P03.enforce | determinate ALLOW (`pwd`): allow host_mode_all_seatbelt_required, cards 0, admissions 1, starts 1, learnRecords 0 | neutral | PASS |
| P03.learn | same execute: allow host_mode_all_seatbelt_required, cards 0, admissions 1, starts 1, learnRecords 0, mandatory true | neutral | PASS |
| P04.repeat | 2 distinct occurrences, 1 setup selection, netConfirmations 1, cards 0 | positive-repeat | PASS |

## P02 — causal reformulation (enforce) vs Learn admission, same opaque command

```
[alm01c1-w4-p02-enforce] {"cardsPublished":0,"approvals":1,"approved":false,"approvalReason":"Host policy could not auto-approve this composed shell request under task-scope ALL: …","admissions":0,"prepareCalls":0,"startCalls":0,"fixtureStarts":0,"modelRequests":2,"learnRecords":0,"decisionKind":"ask","decisionSource":"host_mode_all_opaque_authority_indeterminate"}
[alm01c1-w4-p02-learn]   {"cardsPublished":0,"approvals":1,"approved":true,"admissions":1,"prepareCalls":1,"startCalls":1,"fixtureStarts":1,"mandatorySeatbeltExecution":true,"deliveredStdout":true,"modelRequests":2,"learnRecords":1,"decisionKind":"ask","decisionSource":"host_mode_all_opaque_authority_indeterminate"}
[alm01c1-w4-p04] {"setupSelections":1,"netConfirmations":1,"occurrences":2,"cards":0}
```

Model requests are equal on both arms (2): the enforce arm's second request is the causal follow-up after the
reformulation delivery; the Learn arm's second request is the causal follow-up after the delivered result.

## Negatives (honest outcomes)

```
[alm01c1-w4-n01-r5-envelope] {"approved":true,"admissions":1,"fixtureStarts":1,"mandatorySeatbeltExecution":true,"learnRecords":0,"decisionKind":"allow","decisionSource":"host_mode_all_seatbelt_required"}
[alm01c1-w4-n01-r5-noenv]    {"cardsPublished":1,"approved":false,"admissions":0,"fixtureStarts":0,"learnRecords":0,"decisionKind":"ask","decisionSource":"risk_hard_floor"}
[alm01c1-w4-n02-independent] {"cardsPublished":1,"approved":false,"admissions":0,"fixtureStarts":0,"learnRecords":0,"decisionKind":"ask","decisionSource":"host_mode_all_opaque_authority_indeterminate","refusalClasses":["path-authority-unbound","composition-leaf-refusal"]}
```

- **N01.deny.learn** — explicit host hard DENY: decision deny/host_hard_deny, cards 0, admissions 0, starts 0, learnRecords 0. PASS
- **N01.r5.envelope** — R5 hard floor under the mandatory Seatbelt envelope is the incumbent seatbelt-honored ALLOW
  (`host_mode_all_seatbelt_required`, `mandatorySeatbeltExecution:true`), NOT a Learn admission (`learnRecords:0`). PASS
- **N01.r5.no-envelope** — R5 without the envelope: protected ordinary ASK (`risk_hard_floor`), card published, declined → 0 starts, learnRecords 0. PASS
- **N02.unbound** — Learn with no bound envelope: ordinary card, approved false, 0 starts, learnRecords 0. PASS
- **N02.independent** — unbound path authority refusal class (`path-authority-unbound`) → Learn NOT admitted; ordinary card declined, 0 starts, learnRecords 0. PASS
- **N03.substitution** — re-used occurrence identity (same toolCallId) NOT admitted a second time: 1 record, 1 start, second attempt returned an ordinary card. PASS
- **N04.revoke** — consent revoked after admission, before execution: approved true but 0 starts. PASS
- **N05.capability** — effective-envelope change (network allowed) differs from bound digest → no Learn start. PASS
- **N06.backend** — required backend unavailable → no admission, no prepare, no start. PASS
- **N07.reserve** — refused occurrence reservation (capacity 0) → no suppression (ordinary card, 0 starts, learnRecords 0). PASS
- **N08.control** — matched positive control admits, and the SAME TEXT as a NEW occurrence admits again (2 records, distinct occurrenceIds, same subjectDigest). PASS

## Honest denominators / limitations

- No excluded or incomplete pairs: all P01–P04 keys were executed and completed.
- Installed artifact: UNBOUND; LIVE model: NOT_OBSERVED; MODEL_ADOPTION: NOT_OBSERVED; OS_STARTS: NOT_OBSERVED (fixture starts only);
  WAIT_REDUCTION: NOT_MEASURED (no real paired timing); CONTAINMENT: existing unchanged policy / observed receiver obligation only.
- CORPUS_DELTA=NONE; existing formal-model delta NONE.

