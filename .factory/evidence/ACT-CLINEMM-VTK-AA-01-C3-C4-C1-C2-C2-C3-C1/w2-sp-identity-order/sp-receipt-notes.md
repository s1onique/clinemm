# W2 — SP-AUTO-IDENTITY-ORDER executed receipt (scope-local)

Scope ID: `SP-AUTO-IDENTITY-ORDER` (parent row `P09`).
Subject: `a79237825a9a636580e60af5d1f601365625f64c` / `15c570eae5be93f21717ff9fc9c9adca8f39f93b`.
Run id: `c3c4c1run1`.

## Witness suite

`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts`
(sha256 `42e5be01da1895dba42968689ddafc64483a75b3331ad7507eb45bef079ebccc`) run under the
source-bound config `apps/vscode/vitest.config.aa01-agents-source.ts`
(sha256 `d14e7b0e91ce1b9e6f7cdc47c739e1f9134e980598cac14daee6485df63d25ba`) with
`AA01C3C4C1_SP_EVENT_OUT` emitting the ordered event artifact.

Cases (all passed, 6/6, zero skip — raw report `sp-source-bound-report.json`, log `sp-run.log`):

| Case | Witness | Actual event order captured |
| --- | --- | --- |
| SP-AIO-1 | R11-P5a loss-before-entry | decision allow → committed generation/override loss → zero A executor entry; fresh manual NO (0) / YES (1) controls |
| SP-AIO-2 | R11-P5b + R11-P5d | exact ordered committed owner/epoch invalidation (terminal) and ABA re-enable events; zero stale admission; fresh lawful B admits once |
| SP-AIO-3 | R11-P5d ABA | actual authority store writes/generation advance from the authority-write observer (including `clearActiveOverride`), unchanged epoch for the nonterminal case and epoch advance for the terminal case |
| SP-AIO-4 | R11-P5c | executor A before authority write: exactly one historical admission; next current manual ASK |
| SP-AIO-5 | R11-P5e | two same-stream distinct actual tool-call identities with equal bytes and valid scope: one invocation per occurrence, correct owner/operation, no own pending, no duplicate |
| SP-AIO-6 | W1a R11-P5f | bounded safe-only base-authority late owner invalidation: committed epoch fence blocks the admission; lawful no-invalidation control admits once |

## Event artifact and joins

`sp-event-artifact.json` (emitted by the witness suite) records, per case, ordered observations:

- runtime invocation/turn identity from production-owned source (`ExecutorAdmission.runId`,
  `sessionId`, `iteration` taken from the real `AgentToolContext`);
- actual stream `toolCallId` (two distinct identities in SP-AIO-5);
- selected input digest (`DecisionRecord.inputDigest`) and decision record correspondence;
- authoritative owner session + epoch/incarnation at approval (test observer reading the real
  authority state) and bound generation when applicable;
- actual committed override write / epoch invalidation from `authorityWriteObserver`
  (`op`, `generation`, epoch fence observation), not callback entry or a late snapshot;
- actual selected executor entry, `context.toolCallId`, counts and current authority.

Deliberate limits (no fabrication):

- Test-observer sequence numbers identify OBSERVATION ORDER only; they are never production
  occurrence identity.
- An automatic grant has no own actionable ask and no `approvalRequestId`; none was minted or
  required.
- Where exact production occurrence correlation is not exposed by the path, the field is derived
  from the source-owned run/session/iteration + stream tool-call identity and is labelled as the
  joined source fields; no synthetic occurrence id is claimed.

## Receipt and validator

`sp-auto-identity-order-receipt.json` — sha256
`96f2f74874b410ea34975573e51b6b547b3fd91e156a3886c642ace4885605a4` (subject `a792378` /
`15c570ea`, run `c3c4c1run1`, cases SP-AIO-1..6; source/witness/config hashes; raw report reference
and digest; event artifact reference and digest; observed joins/orders/counts; verdict and scope
exclusions).

Local validator: `validate-sp-receipt.ts` (no generalized framework; validates the local receipt
against the independent expected case set and the frozen subject/raw artifact bytes). Executed:

```
SP_RECEIPT_VALIDATED sha256=96f2f74874b410ea34975573e51b6b547b3fd91e156a3886c642ace4885605a4 \
  cases=SP-AIO-1,SP-AIO-2,SP-AIO-3,SP-AIO-4,SP-AIO-5,SP-AIO-6 \
  head=a79237825a9a636580e60af5d1f601365625f64c tree=15c570eae5be93f21717ff9fc9c9adca8f39f93b \
  run=c3c4c1run1
```

Machine-join limit: this receipt is a SCOPE-LOCAL executed receipt validated by the local
validator. No claim is made that all six SPs or the full AA01 gate machine join is satisfied;
the host/canonical machine join for SP-AUTO-IDENTITY-ORDER remains an explicit local-evidence
input to the remaining canonical qualification.
