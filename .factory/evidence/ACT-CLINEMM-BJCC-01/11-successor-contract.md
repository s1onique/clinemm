# 11 — Bounded successor contract

Primary routing decision: **BJCC-02 first, and only after its reproducer runs.**
Rationale: F1 is the only candidate that produced a live completion loop, and its
causal boundary (which ownership bucket retained the identity) is the one fact
this ACT could not establish. No speculative repair is authorized.

## BJCC-02 — Observation settlement provenance and bucket-authoritative settlement

```text
ACT_ID=ACT-CLINEMM-BJCC-02
REPRODUCED_FAILURE: (required precondition) the TWL completion hold re-enumerates
  an owned terminal identity after command_status returned that identity with
  ok:true and a terminal state in BOTH the single-job and allOutstanding forms.
  Must be reproduced through the real production seam
  (real CommandJobManager + real createCommandStatusTool + real
  BackgroundNotifyCoordinator + the real TWL hold), with a compiled TWL kernel.
SOURCE_SEAM:
  apps/vscode/src/sdk/background-notify-coordinator.ts:3655-3675
    unconsumedOwnedTerminalJobIdsForOwner (three-source concatenation)
  apps/vscode/src/sdk/command-status-tool.ts:544-596 (batch drain),
    L394-430 (Path B / Path C settlement)
  apps/vscode/src/sdk/task-work-ledger/session-host.ts:2495-2505, 2589-2614
  apps/vscode/src/sdk/SdkController.ts:2344-2353
REPAIR_BOUNDARY: make settlement remove an identity from exactly the ownership
  representation that owns it, and make the accessor report each logical identity
  once. Sweep the three buckets into one owner-keyed authority if and only if the
  reproducer shows the divergence is structural rather than one path's omission.
FORBIDDEN_EXPANSION:
  - no new job registry, scheduler, event-sourcing framework or workflow engine
  - no change to notification admission/suppression/settlement policy
  - no relaxation or bypass of the completion barrier
  - no new observation/consumption counter
  - no provider-prompt change as a substitute for host-side settlement
  - no change to default dogfood feature settings
  - no manual edit of generated protobuf or generated Elm artifacts
MANDATORY_CONSERVATION_TESTS:
  - completion-drain-model-boundary.hce01-w5.green.test.ts (N=1..256 batch drain,
    accessor empty after a fully successful drain)
  - command-status-tool.terminal-inline-conservation.a2w0w1.test.ts
  - command-status-tool.delegated-wait-authentication.a2.test.ts
  - command-status-tool.terminal-await.hoba01.test.ts
  - terminal-completion-drain01.tcd01.c24-c-bridge.test.ts (TCD01-01,-02,-05,-06,-07)
  - host-owned-job-observation01.hojo01-* and host-owned-terminal-settlement01.hots01-*
ADVERSARIAL_WITNESSES:
  - one identity per bucket (notify marker / held queue / non-notify observation),
    each observed once; accessor must be empty afterwards
  - the same identity represented in two buckets; accessor must report it once and
    one observation must settle both representations
  - an identity whose single-job observation returns ok:false (interrupted): the
    obligation must survive
  - a throwing outstanding-observation provider: the barrier must NOT release
  - task epoch change between publication and observation: no cross-task settlement
SUCCESS_CRITERIA:
  - the reproducer becomes green without weakening any conservation test
  - hold text is emitted only while a genuinely unsettled required observation exists
  - no duplicate obligation for one logical identity under any witness
  - production semantic delta limited to settlement/bucket ownership
```

## BJCC-03 — Late/redundant notification after a settled await (P1)

```text
REPRODUCED_FAILURE: a wake is delivered for an identity already settled by an
  explicit await (LIVE msgs 95 -> 305).
SOURCE_SEAM: coordinator discardQueuedWake + Path B resolveObligation
REPAIR_BOUNDARY: extend existing wake-discard coverage to the delivery boundary.
FORBIDDEN_EXPANSION: no new suppression policy, no counter, no batching that
  drops failure information.
MANDATORY_CONSERVATION_TESTS: a2w0w1, hoba01, hots01, coordinator wake suites.
ADVERSARIAL_WITNESSES: await-then-notify; notify-then-await; notify in flight at
  resolution; foreign owner.
SUCCESS_CRITERIA: zero deliveries for identities settled before the delivery
  boundary; all unsettled identities still delivered exactly once.
```

## BJCC-04 — Invocation state vs job state in the projection (P1)

```text
REPRODUCED_FAILURE: the invocation card shows a completed invocation as if the
  background command had completed (operator-visible).
SOURCE_SEAM: background launch result shape -> webview projection
REPAIR_BOUNDARY: projection only; distinct invocation state and job state.
FORBIDDEN_EXPANSION: no execution-authority change, no new public API field
  without operator authority.
MANDATORY_CONSERVATION_TESTS: vscode-run-commands-tool.background-state.test.ts and
  existing webview projection suites.
ADVERSARIAL_WITNESSES: running job / terminal job / awaiting invocation.
SUCCESS_CRITERIA: a reviewer cannot read a running job as a completed command.
```

## BJCC-05 — Integrated qualification (operator)

Live dogfood + packaging remain OPERATOR-ONLY. Not authorized here.

## Conditional routing not taken

- If the F1 reproducer is green on the audited source, route first to
  **exact-current-runtime qualification** (H14: installed 4.1.26 vs 6b4aa5e5)
  instead of modifying already-correct source.
