# W3 / F03-B2 + K12 residual — Pre-commit completion authority and default host wiring

ACT: `ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01`
Subject (working tree, uncommitted witness delta): HEAD `4358585fe7bb8e1cceef92bcf031cd64f9724946`, tree `c4aa24eb1e4b5cf780823020e74cec77acdcc4ae`
Witness file: `apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.f03.probe.test.ts`
Receipt: `receipt-c5c2-f03b2-vitest.full.log` (SHA-256 `919b189f25baa358bdd10b8f9f4deae8a803f7b72c4e1d2f27829714d5a8247f`)
Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.f03.probe.test.ts` (exit 0, 14/14 tests)
Evidence class: `REAL_PRODUCTION_SEAM` (real `BackgroundNotifyCoordinator` with DEFAULT Elm consume authority, real `CommandJobManager` subprocesses, real `recordTerminalReceiptFromLifecycle`, real `createCommandStatusTool`, real `createVscodeExtraTools`, real `AgentRuntime` with the production `onToolResultCommitted` wiring, real Elm completion-authority kernel; scripted transport only).

## Frozen contract (source authority)

- `apps/vscode/elm/completion-authority/src/Authority.elm`:
  - `computeHoldReasons` (:542–640): the hold set is `active_run` (when `activeRun /= Nothing`), `pending_prompt`, `scheduled_continuation`, `unconsumed_terminal_observation`, `running_background_job`.
  - `completionAuthorized` (:645) = `List.isEmpty computeHoldReasons`. CORRECTION02 P0-1: completion authority is satisfied BEFORE commit; presentation authority requires a committed completion. `committedCompletion` / `presentedCompletion` are NOT hold conditions.
  - Therefore a durable receipt or a result commit is not by itself completion authority; the decisive conditions are the hold reasons above.
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:2747-2805` (`checkElmCompletionAuthority`): flushes the per-session Elm queue, reads `getElmCompletionAuthorityDecision`, and returns `true` only for `kind === "authorize"`; the completion write is gated on that.
- Default host wiring:
  - `vscode-runtime-builder.ts:331-343`: `createVscodeExtraTools` builds `command_status` with `deferCanonicalObservationSettlement: options.backgroundNotifyCoordinator !== undefined`.
  - `vscode-session-host.ts:1096-1103`: `onToolResultCommitted` → `options.backgroundNotifyCoordinator?.commitDeferredCanonicalObservations(handoff)`.
- Settlement timing by class: receipt-backed observations release credit inside `consumeTerminalReceipt` at observation time (deferred count 0); snapshot-backed observations defer until the committed handoff (deferred record keyed by invocation identity).

## Observed results

| Arm | Decisive observation |
| --- | --- |
| F03-B2-A | Two all-eligible receipt-backed identities; commit withheld. Tool returns both `evicted_receipt`; `outstandingAfterTool` `[]`; deferred `0`. After the paired `agent_turn_done` run-end, a completion attempt yields real Elm `authorize` with `holdReasons: []` and exactly ONE completed phase write (`session-event-turn-complete-completed`). No `active_run` / `unconsumed_terminal_observation` masking. |
| F03-B2-B | Authentic committed handoff released after the permitted completion is inert: `commitDeferredCanonicalObservations` returns `0`; duplicate and wrong-invocation callbacks return `0`; completion stays exactly once; outstanding `[]`, deferred `0`. |
| F03-B2-C | Two snapshot-backed obligations observed with withheld commit stay held (deferred `1`). Wrong invocation: `0`, record pending. Wrong tool for the real invocation: `0`, record released, obligation conserved. Wrong result content: `0`, obligation conserved. Authentic callback for A settles exactly `1` (only A; B stays). Duplicate: `0`. Foreign observer refused (`allOutstanding refused…`). Cross-call handoff naming A's consumed invocation settles `0`. B's authentic callback settles exactly `1`; duplicate `0`. |
| F03-B2-D | Paired reachability control on the same commit-withheld state: while the run is active the real Elm authority HOLDS with `holdReasons: ["active_run"]` and zero completed writes; after the paired run end the same state `authorize`s with `holdReasons: []` and exactly ONE completed write. The commit was never released in either arm and its callback stays inert (`0`). |
| K12 | Five snapshot-backed obligations; real `AgentRuntime` drives five sequential `command_status` calls; the production `onToolResultCommitted` wiring settles per callback `[1,1,1,1,1]`; held counts contract `[4,3,2,1,0]` and each callback settles exactly its own job (others remain). Outstanding `[]`, deferred `0`, unconsumed `0`; duplicate callback `0`; after the paired run end the real authority `authorize`s and completes exactly once. |
| HOST-WIRING | `createVscodeExtraTools` with a wired coordinator builds `run_commands` / `command_status` / `cancel_command`; the host-built `command_status` defers a snapshot-backed observation (held, deferred `1`); the committed handoff settles exactly `1` and drains deferred to `0`. |

## Reachability and decision

- `F03_AUTHORIZE_WITHHELD_REACHABILITY`: `REACHABLE_AFTER_PAIRED_RUN_END` (receipt-backed class). Unreachable inside the active run (`active_run`), reachable once the run's OWN paired `agent_turn_done` lifecycle fact is processed — the commit is NOT the gating boundary. `UNREACHABLE_PROVEN` does not apply.
- `F03_PRECOMMIT_COMPLETION_AUTHORITY`: completion authority for the receipt-backed class is independent of the result commit and is decided by the real Elm hold set; the permitted completion happens exactly once with the commit withheld.
- `F03_VALID_COMMIT_POSITIVE_CONTROL`: authentic callback for deferred snapshot-backed classes settles exactly once; wrong-invocation/wrong-tool/wrong-result/foreign/cross-call/duplicate controls settle nothing.
- Limitations: the harness's run lifecycle is scripted (`run_turn_started` seeded with `runId: "run-c5c1-f03"` and paired with the same-id `agent_turn_done`); the model transport is a scripted `AgentModel`. A repeated synthetic `done` after completion is an inadmissible duplicate input and was not asserted (an earlier probe showed a second synthetic `done` can re-authorize; that is a scripted-driver artefact, not a production schedule, and is recorded here rather than claimed as a defect). No host ledger oracle is available (`executable_evidence_unavailable:oracle_not_authorized`), so this receipt is independently executed and subject-bound.
- No production repair was required; no RED was observed at an admissible schedule.

