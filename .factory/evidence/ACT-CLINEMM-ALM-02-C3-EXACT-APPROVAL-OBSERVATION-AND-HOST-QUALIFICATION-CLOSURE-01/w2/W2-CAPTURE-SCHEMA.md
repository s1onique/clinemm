# W2 — exact operator approval + receiving-boundary capture (C3 additive)

ACT: ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01
Item: c3-approval-capture (W2)
Subject: ea25b6f910b600340c798f7cb49fa9cb8453733b (tree bcef4d16c297774c64d61de3cf3f78cb0bdbbbd8)
policySha of the executed C2 policy bytes: 88194f4041de

## What was added (ADDITIVE only)

`apps/vscode/src/sdk/__tests__/alm02c3.w2.approval-capture.test.ts` — a NEW witness.
The frozen C2 witness `alm02c2.w3.paired-panel.test.ts` is UNCHANGED (no edit, no rewrite).

Same incumbent seam as C2: registered AgentRuntime -> SdkInteractionCoordinator ->
buildSdkControllerEvaluateCommandToolApproval (real approval callback) -> real plan ->
CommandJobManager -> fixture SandboxBackend + fixture supervisor (INERT prepared receiver).

## The defect this witness closes

The C2 evaluator read `operatorActions` as `approvals`. But C2's witness incremented
`operatorActions` for EITHER `yesButtonClicked` OR `noButtonClicked` when `handled`.
The C3 witness keeps the two facts separate:

| C3 field | meaning |
| --- | --- |
| `interactions` (O) | occurrence-bound handled settlements (identity MATCHED the published card), yes OR no |
| `rejectedIdentityAttempts` | attempts whose identity did NOT match the published card (refused as a no-op; NOT settlements) |
| `resolutions[]` | tagged: `handled_yes` / `handled_no` / `not_handled`, plus `attemptedApprovalRequestId`, `clicked`, `matchedPublishedCard`, `explicitApprovalsAtAttempt` |
| `explicitApprovals` | count of host results with `approved === true` |
| `publishedApprovalRequestId` | the exact identity of the published `ask:command` card |

## Observed rows (see rows-c3-w2.jsonl)

| key | cards | interactions | explicitApprovals | starts | deliveredMarker |
| --- | --- | --- | --- | --- | --- |
| C3-AP1.approve | 1 | 1 | 1 | 1 | true |
| C3-AP2.decline | 1 | 1 | 0 | 0 | false |
| C3-AP3.foreign | 1 | 1 | 0 | 0 | false |

Decisive relation: C3-AP1 and C3-AP2 have EQUAL interaction count (O = 1) but only the
approve arm produced an explicit approval and a receiver start. A decline with interaction
count one confers neither approval nor start.

## Incumbent semantics observed (NOT assumed)

`resolvePendingToolApproval` returns `true` (handled) for a FOREIGN identity: the refusal is
CONSUMED so the response cannot leak into follow-up routing, and the pending slot is left
untouched (ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1). Therefore `handled` is NOT an approval, and a
foreign attempt is NOT an occurrence settlement — it is recorded in
`rejectedIdentityAttempts`, never in `interactions`.

## Row-shape choice

The first probe used `cd <WS>; pwd`, which the structured promotion AUTO-ALLOWS
(decisionSource `risk_v2_structured_promotion`, cards 0) so no card was published and the
approval path was never exercised. The witness therefore uses the C2 `F07.exact` shape
`cd <WS>; ls biome.json` (cards 1, decisionKind `ask`, Learn `protected`,
`independently_established:path-authority-unbound`).

## F07.exact classification (predeclared)

An operator-approved ASK may LEGITIMATELY start with the bound approval; the autonomous
`Starts` relation of the frozen C2 model predicts 0 for that shape. C3 therefore declares a
SEPARATE relation for human-confirmed starts vs autonomous starts rather than reusing the
`operatorActions` counter as an approval count.

## E / V / T applicability (predeclared)

- E: the frozen C2 oracle predictions remain the model prediction for the 13 parent rows.
  `interactions` is a RUNTIME-ONLY measured field: it is NOT predicted by the oracle. C3
  declares it measurable-and-validated (T), not oracle-predicted (E).
- V: the approval relation runs on compiled verified predicates (W4) over the observed typed
  trace; TS decodes/admits and checks structural T only.
- T: structural typing, identity binding (`publishedApprovalRequestId`), occurrence binding
  (`matchedPublishedCard`), counter separation (`interactions` vs `explicitApprovals`) and
  provenance (modelRequests, prepares, starts, deliveredMarker) are validated.

## Scope still open (NOT claimed by W2)

- The 13 parent row IDs are preserved and unchanged; this witness adds the minimum declared
  approval controls and does not re-run the whole 13-row panel here.
- The strict comparator (W3), compiled relation/verification (W4) and the host gates (W5) are
  NOT done by this item.

## Axis

PRODUCTION_DELTA = NONE. LIVE = NOT_OBSERVED (fixture backend, inert receiver, constant marker).
OS_STARTS = NOT_OBSERVED. WAIT_REDUCTION = NOT_MEASURED.
