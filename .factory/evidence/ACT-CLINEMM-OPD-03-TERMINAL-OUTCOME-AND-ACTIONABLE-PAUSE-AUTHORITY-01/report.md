# ACT-CLINEMM-OPD-03 — W0/W1 evidence report (bounded, honest partial delivery)

Disposition: **D2 — OPD03_BOUNDED_REPAIR_OR_EXECUTABLE_QUALIFICATION_RESIDUAL**
REPAIR=NOT_EXECUTED (no production source changed by this ACT).

## Entry custody (discovered, not assumed)

- Host-admitted execution root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
  (the ACT text names `/SPbNIX/clinemm`; the host authority boundary refuses reads outside the
  admitted root, so the admitted root governs. Recorded as a custody discrepancy, not silently
  reconciled.)
- branch `main`, origin `git@github.com:s1onique/clinemm.git` (fetch+push)
- ENTRY HEAD `8815217747ca701767ff3393e574b2d1d7838741`
- ENTRY tree `965d577e421aacbec2a1e937876be64250b56ba5`
- `git status --porcelain` clean at entry; `git stash list` empty; no Git operation markers.
- ACT recon HEAD `6f578a1eb83092984dbdbd94db751f4b42a62799` IS an ancestor; 10 intervening commits
  (CTX-01-C4 lineage). The ACT's stated recon HEAD is therefore a floor, not the entry identity.

## Toolchain (discovered)

- bun `1.4.4` (`~/.bun/bin/bun`)
- node `v26.0.0` (`/opt/homebrew/bin/node`)
- elm `0.19.1` (`/run/current-system/sw/bin/elm`)
- dafny `4.11.0` (`/run/current-system/sw/bin/dafny`)
- z3: NOT on PATH (not invoked)

## W1 causal RED (executed)

Witness: the incumbent real production seam witness
`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
(real `AgentRuntime` + real ledger tool + real completion gate + real `RuntimeEventAdapter` +
real `translateSessionEvent` + real `SdkSessionEventCoordinator` + real `TurnStateTracker`;
only the model transport is scripted).

A temporary `W3.6` case asserted the OPD-03 GREEN contract for the E01 incident analogue
(genuine blocker on the only obligation, text-only PARTIAL REPORT, runtime completion gate
refuses completion, applied controlled stop with authority `completion_gate`):

- no `resumable` phase write
- committed phase is not `resumable`
- no `completed`, no `awaiting_followup`
- no successor continuation enqueued

Observed (exit 1, RED on the intended semantic assertion, not on setup):

```
AssertionError: an applied completion dead end must never publish the actionable pause;
writes: [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]
expected [ { phase: 'resumable', …(1) } ] to have a length of +0 but got 1
```

Raw log: `red-e01-coordinator-writer.log`.

The temporary case was reverted (`git checkout --`) so the default suite is NOT left knowingly
failing. The RED lives in this evidence directory only.

## Pre-existing baseline diagnostic (discovered, not caused by this ACT)

At the clean entry subject, the SAME suite already fails one case:

```
FAIL W3.5 — an ALL-BLOCKED ledger does not discard required result consumption
AssertionError: the all-blocked ledger discarded the required result consumption;
enqueued: []; phase writes: [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]
```

Raw log: `baseline-deadend05-suite.log`. This is the second-incident (E19) analogue at the
incumbent seam: an independently authorized host-owned held terminal result is discarded when
the all-blocked completion dead end is published. It is PRE-EXISTING at the entry HEAD.

## Production seam map (frozen for this ACT)

1. **Decision**: `taskWorkLedgerCompletionGate` -> `decideCompletionHoldDeadEndTermination`
   (`apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts`) returns
   `{ terminate: true, reason: "twl_completion_hold_dead_end:<item>: <prerequisite>" }`.
2. **Applied stop**: the runtime applies a controlled stop with stop authority
   `completion_gate`; run status `aborted`; partial report retained.
3. **First misclassifying boundary**:
   `SdkSessionEventCoordinator.publishInterruptedResumableForAcceptedOutcome`
   (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:1480`), reached from the Site-A
   accepted-controlled-non-success fence (`:7101`), writes phase `resumable` with writer id
   `session-event-turn-complete-interrupted-resumable`.
   Two further reachable writers of the same `resumable`/writer pair:
   the interrupted deferred-Q5 release (`:2686`) and the `done`-with-no-terminal-response
   interrupted branch (`:8577`).
4. **Elm decision owner**: `apps/vscode/elm/pause-authority` — `Policy.decideApplied` maps
   `abortOrigin=runtime_controlled_stop, stopAuthority=completion_gate, stopReason=<dead end>`
   to `Caused CompletionHoldDeadEnd`. That makes the dead end a *pause cause*, never a terminal
   outcome. `Domain.elm` carries the six `PauseIntegrityFault` constructors
   (`MissingExpectedOccurrence`, `NoMatchingAppliedTerminal`, `AmbiguousAppliedTerminal`,
   `UnrecognizedProducerToken`, `PublicationIdentityMismatch`, `KernelExecutionFailure`).
5. **Presentation**: `PAUSE_CAUSE_LABELS.completion_hold_dead_end = "Paused — completion blocked"`
   and the six `PAUSE_INTEGRITY_FAULT_LABELS` all render `Paused — diagnosis fault: …`
   (`apps/vscode/src/shared/pause-reason.ts:205,219`).
6. **Action admission**: `resumable` is the only phase that offers "Resume Task" in the webview
   (`apps/vscode/webview-ui/src/components/chat/chat-view/shared/buttonConfig.ts`,
   `…/layout/ActionButtons.tsx`). Removing the button is NOT host admission (I07).
7. **Phase vocabulary**: closed 8-value `TurnPhase` union
   (`apps/vscode/src/shared/ExtensionMessage.ts:877`) with a vocabulary gate in
   `apps/vscode/src/sdk/turn-phase-contract.ts` and three repo verify scripts
   (`verify:turn-phase-contract`, `verify:lifecycle-transition-contract`,
   `verify:completion-presentation-contract`) plus Chart 01 lifecycle docs.
8. **Tracker publication**: `TurnStateTracker.setWithWriter` builds the pause reason ONLY for
   phase `resumable` (`turn-state-tracker.ts:193`), i.e. the phase write and the actionable
   pause are bound in one mutation — the dead end therefore cannot be published at all without
   also being published as an actionable pause.

## Why the repair was not executed

Making the applied completion dead end a TERMINAL non-success requires a truthful terminal
representation that is neither `completed` (success), nor `error` (Retry / "Paused"), nor
`resumable` (actionable pause). `idle` alone would reopen the resurrection window: the
coordinator's authoritative-terminal straggler guard treats ONLY
`resumable | error | completed` as authoritative, so a late `done` could re-commit
`awaiting_followup` over `idle`. The correct cutover therefore needs a new closed phase value
(with the vocabulary contract, the three verify scripts, the Chart 01 docs and every exhaustive
consumer), a typed terminal outcome carried on `TurnState` through the tracker, transport,
history restore and both operator surfaces, plus the host resume guard and the E19 held-receipt
consumption repair. That is the full W2 scope and it was NOT started rather than left
half-applied, unverifiable and failing the mandatory host gates.

## Unmet predicates (exact)

- W2 repair + GREEN: NOT_EXECUTED
- E01–E26 roster: only the E01 RED executed; 25 rows NOT_EXECUTED; the E19 subcase was observed
  only as a pre-existing baseline failure
- E20 all-six-fault execution through producer/bridge/restore: NOT_EXECUTED
- W3 Dafny model, `dafny verify` and `dafny audit` over the transitive closure: NOT_EXECUTED
- M01–M24 mutation campaign: NOT_EXECUTED
- compiled-oracle / production-bridge correspondence + strict comparator negative controls:
  NOT_EXECUTED
- native OPD-03 qualification subject, selected campaign, independent acceptance and
  `freshness-status.ts --strict --require <subject>`: NOT_EXECUTED
- predecessor CQ subjects affected by this semantic change: not evaluated (no change landed)
- VSIX packaging / live dogfood qualification: NOT_EXECUTED (operator-owned)

## Exact reopen conditions

1. Admit the W2 cutover with a new closed terminal non-success `TurnPhase` value (or an accepted
   typed-outcome carrier) and update the phase-vocabulary contract, the three verify scripts,
   the Chart 01 lifecycle docs and every exhaustive consumer in the same commit.
2. Add the authoritative-terminal straggler posture for the new phase so a late or duplicate
   terminal event cannot resurrect the occurrence.
3. Carry the typed terminal outcome through `TurnState`, transport, history restore and both
   operator surfaces; publish the truthful completion envelope exactly once; never route the
   non-success outcome through a success card or notification.
4. Make the host resume path reject a same-occurrence resume against a committed terminal
   non-success (hiding the button is insufficient).
5. Repair the E19 held-receipt consumption path so an independently authorized held terminal
   result is observed through the production `command_status` receipt path (baseline W3.5).
6. Then run E01–E26 plus the OPD-02 / STQ / BCB conservation suites, then W3 and W4.
