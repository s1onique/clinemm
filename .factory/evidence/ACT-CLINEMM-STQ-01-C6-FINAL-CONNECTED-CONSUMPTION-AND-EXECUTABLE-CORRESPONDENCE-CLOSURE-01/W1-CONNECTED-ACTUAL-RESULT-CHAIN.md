# STQ-01-C6 W1 — the connected actual-result chain

Qualifying subject (at run time): `b04f2a010acaf14362a4352f4c2fedd9bd005c78` (clean).
Edit class: **test-only** (new qualification witness). Production delta: **NONE**.

## 1. What was missing (C5 residual R-A)

C5's `marker-independent-owned-result-entitlement01.c5.w1/.w2` used a real
subprocess, a real `CommandJobManager`, real `BackgroundNotifyCoordinator`
ownership and the actual compiled E3.1 decision — but:

- the continuation callback **recorded the job ids and returned `delivered`**
  (no dispatch);
- R7 called `consumeTerminalReceipt` **directly** under
  `legacyConsumeTerminalPolicy`.

## 2. What this witness closes

File: `apps/vscode/src/sdk/__tests__/task-work-ledger.c6.w1-connected-result-chain.test.ts`

| step | production object (NOT stubbed) |
| --- | --- |
| real bounded command + distinctive stdout | `CommandJobManager` (real subprocess) |
| ownership + terminal registration | `BackgroundNotifyCoordinator.recordNonNotifyTerminalObservation` + `recordTerminalReceipt` |
| accepted controlled non-success | `translateSessionEvent` on the real `MessageTranslatorState` |
| independent entitlement | `SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld` + the real compiled E3.1 `deferred-completion-barrier` kernel |
| **continuation dispatch** | `buildSdkControllerEnqueueCompletionContinuation` (`SdkController.ts:1379`) → `active.sdkHost.send({delivery:"queue", runtimeControlKind:"completion_continuation_control"})` |
| **actual dispatch** | the fixture's `sdkHost.send` really runs a real `AgentRuntime` turn |
| **result read** | the real `createCommandStatusTool(manager, {backgroundNotifyCoordinator: notify, resolveActiveOwner})` |
| **consuming authority** | the PRODUCTION default — `consumeTerminalAuthority` is NOT supplied, so `defaultElmAuthority` → `invokeElmForConsumeDecision` is retained. `legacyConsumeTerminalPolicy` is used nowhere; no direct `consumeTerminalReceipt` call |

Disclosed substitutions: the provider transport is a scripted `AgentModel`.

Command:
`~/.bun/bin/bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.c6.w1-connected-result-chain.test.ts`
Result: **3 passed (3)**, 47 ms test time, 6.46 s total.

## 3. Observed evidence (verbatim stdout)

### C6-R1 — accepted stale non-success + owned unconsumed result + no marker
```json
{"jobId":"cmd_my75n7te0vs36tit","jobState":"exited","outcomeKind":"delivered","dispatches":1,
 "dispatchDelivery":"queue","dispatchRuntimeControlKind":"completion_continuation_control",
 "dispatchPromptCarriesJobId":true,"turns":1,"turnStatus":"completed","turnModelRequests":2,
 "turnToolCalls":["command_status"],"modelReceivedDistinctiveOutput":true,
 "ownedBefore":["cmd_my75n7te0vs36tit"],"ownedAfter":[],"countBefore":1,"countAfter":0,
 "completedWrites":0,"currentPhase":"idle","acceptedNonSuccess":true,"markerAbsent":true}
```
The SECOND model request carried the tool result containing `C6-OWNED-RESULT-R1`,
so the model actually received the real job output. The spoken roster entry is
removed by the canonical consumption acknowledgment. End state is truthful
non-success: `completedWrites=0`, phase not `completed`.

### C6-R2 — real deferred marker withdrawn
```json
{"jobId":"cmd_my75n7udujay54un","consultCount":1,"obsoleteOutcomeKind":"request_superseded",
 "dispatchesAfterObsolete":0,"dispatches":1,"dispatchRuntimeControlKind":"completion_continuation_control",
 "turns":1,"turnToolCalls":["command_status"],"modelReceivedDistinctiveOutput":true,
 "ownedAfter":[],"repeatOutcomeKind":"not_held","dispatchesAfterRepeat":1,"completedWrites":0}
```
The obsolete marker-bound request (marker withdrawn while the real E3.1 consult
is in flight) is DENIED. The REAL marker-withdrawal settlement path
(`reevaluateDeferredCompletionBarrier` → `settleRequiredResultConsumption` →
`enqueueCompletionContinuationIfHeld`) performs ONE fresh dispatch, the real
`command_status` read reaches the model, and the roster is drained. A further
request is `not_held` with no additional dispatch.

### C6-R4 — wrong-owner / duplicate controls
```json
{"jobId":"cmd_my75n7uqag0lj6hd","foreignCount":0,"foreignOutcomeKind":"not_held",
 "ownedAfterForeignObserver":["cmd_my75n7uqag0lj6hd"],"ownedAfterFirst":[],
 "ownedAfterSecond":[],"repeatOutcomeKind":"not_held","dispatchesTotal":0,"countBefore":1}
```
Foreign owner → `not_held`, 0 dispatches. Foreign observer invoking the REAL
`command_status` tool does NOT settle (roster conserved). The owner consumes
once; a duplicate identical re-observation is an idempotent no-op; a repeated
continuation request on the empty roster is `not_held` with zero dispatches (no
prompt loop).

## 4. OUTSTANDING (honest)

**C6-R3 is NOT exercised.** The arm requires a *genuine authorised normal
completion with a pending result* — the completion-commit body consults the real
compiled Elm completion authority (`getElmCompletionAuthorityDecision` +
`flushElmAuthorityForSession`), which the C6 harness now wires, but a genuine
`authorize` needs the real authority record sequence
(`task_started`/`run_turn_started`/`agent_turn_done`, the
`continuation-cardinality-authority` capture seam and its switch state) that the
C4 w1 connected fixture drives. That wiring was not completed in this session.
W1 is therefore **not attested complete**.

Classification: `REAL_PRODUCTION_SEAM` (real ownership, real entitlement, real
dispatch, real tool read, real consumption; scripted provider transport). NOT
LIVE.
