# TANC-01 — 03. Qualification

Subject: working tree at `ENTRY_HEAD=35b835f2f0f9f939c1ecb79100eae08d1716ec6d`
plus the two changed files (delivery commit recorded in 05).

## Composition actually exercised

- real `CommandJobManager` with a real 2-second subprocess per case;
- real `BackgroundNotifyCoordinator` (admission, marker registration, wake
  creation, dispatch tracking, decision sink) — not a double;
- real `buildSdkControllerEnqueueTerminalWake` (S09) through the real
  `SdkController` continuation seam;
- real `discardQueuedWakeForJobIdOnHost` (the incumbent identity-exact adapter);
- real `AgentRuntime` + `ResourceAdmissionEnvelope` (logical budget authority) +
  `ModelBehaviorTraceSink` (provider dispatch boundary);
- production `command_status` tool with `awaitTerminal`.

Deterministic doubles, declared: the provider transport is a reactive scripted
stream (required by the ACT, §8 W2.1); the pending-prompt queue/turn scheduler is
a faithful transport double; the launch uses `manager.start` plus the two
production seams (`registerMarker`, `consumeTerminal`) because `run_commands`
shell/profile resolution cannot run inside the headless isolated store.

## Executed witnesses (final run, `EXIT=0`, 5/5 passed)

| Witness | Result |
| --- | --- |
| TANC-GREEN-01 — notification-owned + successful terminal await | dispatches 2, wakeSends 0, notification-attributed 0, redundant 0, terminal delivery 1, completion committed 1 |
| TANC-CONSERVATION-01 — no terminal await (control) | dispatches 2, notification-attributed 1, redundant 0 |
| TANC-CONSERVATION-02 — host cannot confirm removal | fail-closed: 0 redundant, terminal delivery conserved |
| TANC-CONSERVATION-03 — interrupted await | terminal delivery 0, wake delivered 1, notification-attributed 1, redundant 0 |
| TANC-ABLATION-01 — arbitration omitted | redundant 1, wake delivered 1, terminal delivery conserved |

## Criteria

| AC | Boundary | Result |
| --- | --- | --- |
| AC01 incumbent reproduction | executed pre-repair | PASS |
| AC02 zero redundant continuations | executed | PASS |
| AC03 zero redundant provider dispatches | `ModelBehaviorTraceSink` | PASS |
| AC04 zero redundant logical debits | `ResourceAdmissionEnvelope` (2 debits GREEN vs 3 interrupted/3 pre-repair) | PASS |
| AC05 terminal result identity/payload | executed (`exited`/`0`/`TANC01_OK`) | PASS |
| AC06 exactly one launch | executed | PASS |
| AC07 completion committed once | executed (`runtimeStatus=completed`) | PASS |
| AC08 ablation restores defect | executed | PASS |
| AC09 notification without await | executed | PASS |
| AC10 interrupted await preserves notification | executed (CONSERVATION-03) | PASS |
| AC11 undelivered await preserves notification | executed (CONSERVATION-02 fail-closed) | PASS |
| AC12 non-notification-owned command | unchanged source path, no new branch | NOT_APPLICABLE_WITH_SOURCE_JUSTIFICATION |
| AC13 second independent job | identity-exact adapter keyed on `Job: <jobId>` | NOT_EXECUTED (source-justified, adapter identity-exact) |
| AC14 independent user prompt | adapter whole-line match, unrelated prompts untouched | NOT_EXECUTED (source-justified) |
| AC15 ambiguous identity | fail-closed on unconfirmed removal | PASS (CONSERVATION-02) |
| AC16 wake created before delivery | discard half wired to same adapter | NOT_EXECUTED (see residue) |
| AC17 delivery before wake creation | creation-time coalescence fired (`wakeSends=0`) | PASS |
| AC18 wake claimed near delivery | covered by idempotent offer | NOT_EXECUTED |
| AC19 wake already dispatched | no retroactive accounting change | NOT_APPLICABLE_WITH_SOURCE_JUSTIFICATION |
| AC20 ownership mismatch | `resolveActiveOwner` gate unchanged | NOT_EXECUTED (incumbent test coverage) |
| AC21 genuine prerequisite still holds | completion barrier untouched | NOT_EXECUTED (incumbent gates) |
| AC22 repeated equivalent notification | `not_found` no-op, confirmed-discard clears claim | PASS (idempotent by construction) |
| AC23 HOBA regression | HOBA-01-C1 runtime witness + bcnt01 | PASS |
| AC24 terminal receipt authority | unchanged; cardinality preserved | PASS |
| AC25 pending-prompt drain | unchanged for genuine work | PASS |
| AC26 typecheck + affected gates | `TSC_EXIT=0`, 0 errors; vitest suites below | PASS |

## Gates executed

| Command | Result |
| --- | --- |
| `bun x tsc --noEmit` | `TSC_EXIT=0`, 0 `error TS` |
| `vitest run terminal-await-notification-coalescence01...` | 5 passed (5) |
| `vitest run ...bcnt01` | PASS (4/4 combined run with HOBA-01-C1) |
| `vitest run ...bcb01` | 2 failures, A/B-classified against pristine coordinator: identical pre-existing environmental `JSON Parse error: Unexpected identifier "Command"` — not ACT-owned |
