# VTK-08-C3 — W1 authority-map DELTA (cross-authority composition)

ACT_ID=ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE
Subject: HEAD abdea57bef8b8e1bd8f3975eacd68e936ad3d2b7, tree
ebbaf457000f5e488510e04251818c478af96702 (branch main).
Line numbers are observations; declaration NAMES are the subject.

## 1. The actual chain (validated at current source)

UPSTREAM (the completion decision, consumed by the SDK runtime):
- `apps/vscode/src/sdk/cline-session-factory.ts` installs
  `completionPolicy.completionGate = (sessionId) => taskWorkLedgerCompletionGate(sessionId)`.
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts`:
  `taskWorkLedgerCompletionGate` -> `taskWorkLedgerCompletionHold`
  -> `evaluateTaskWorkLedgerCompletionHold`.
  Semantics observed: a missing in-memory binding holds when an attach is in
  flight or the ledger is required; if `isTerminallyCompleted(binding)` it reads
  `ownedOutstandingTerminalObservations(sessionId)` (provider registered by
  `SdkController.ts:2453` -> `unconsumedOwnedTerminalJobIdsForOwner`) and holds
  when outstanding/unavailable; otherwise it evaluates the compiled TWL kernel
  via `evaluateCompletion()`.
- `sdk/packages/agents/src/agent-runtime.ts` `AgentRuntime.getCompletionGateHold`
  (:3780) is the REAL completion decision seam, called at:
  - :4145 `getCompletionReminderMessages` (zero-tool-call success path),
  - :7529 the terminal-completion-tool success path.
  Outcomes: a non-empty hold string -> delivered as a runtime reminder and the
  loop CONTINUES; `{terminate:true, result}` -> `applyStopControl` -> aborted;
  a throw -> conservative HOLD (never authorizes success); only `undefined` =
  released.

DOWNSTREAM (the deferred completion commit):
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
  `reevaluateDeferredCompletionBarrier` (:3161). Marker identity triple
  `{sessionId, taskId, epoch}` must match active session/task/current epoch.
  Predicates in observed source order:
  `ownerStillRunning`; `heldObligation` (unconsumed owned terminal count>0 OR
  unconsumedOwnedTerminalJobIds.length>0); `outstandingAutonomousWork`
  (`pendingPromptAuthorityUnknown || pendingPromptsKnown>0 || activeNotifyCount>0
  || perJobOutstandingNotifyWork`, :3403/:6279); `perJobSuppressOriginatingCompletion`;
  `unrecoverableSettled`; `unresolvedContainment`;
  `checkElmCompletionAuthority` (:2747, real compiled Elm kernel);
  CFC10AR01 containment revalidation at the commit boundary (:3971);
  invalid-candidate; then `setTurnPhase("completed", undefined,
  "session-event-turn-complete-completed")` (:4016).
- The deferred barrier does NOT read TWL mandatory work (no
  `taskWorkLedger|completionGate|mandatoryOutstanding` reference in the file).
  The mandatory exclusion is UPSTREAM via the gate.

FREEZE (source invariant linking release to commit):
- `apps/vscode/elm/task-work-ledger/src/Transition.elm:289` rejects transitions
  on a terminal ledger (`TerminalLedgerFrozen`); `session-host.ts:2412`: a
  terminal completed ledger refuses re-evaluation as `terminal_ledger_frozen`.
  A release commits the terminal disposition, so the mandatory domain is frozen
  from release to commit.

## 2. Observation authority + settlement

- `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner` /
  `unconsumedOwnedTerminalJobIdsForOwner` are the exact providers the coordinator
  reads (`getUnconsumedOwnedTerminalResultCount`/`getUnconsumedOwnedTerminalJobIds`
  wired in `SdkController.ts:3939-3960`).
- Obligation production:
  `BackgroundNotifyCoordinator.recordNonNotifyTerminalObservation({jobId,
  sessionId, taskId})` + `recordTerminalReceiptFromLifecycle(...)`.
- Authoritative settlement: `consumeNonNotifyTerminalObservation` (and the
  canonical `command_status` Path C / `commitDeferredCanonicalObservations`).
  `settleOwnedTerminalObservations` (host-owned) is only for permanently
  unrecoverable observations.

## 3. Correlation

- TWL gate correlation key: `sessionId` (the ledger binds `taskId: sessionId`).
- Deferred-barrier correlation: `{sessionId, taskId, epoch}` marker triple,
  candidate identity `completionAuthorityRow`.
- The two authorities share the session identity and read separate private
  projections; neither reads the other's projection.

## 4. NOT established by this delta

- No theorem that every completion caller is guarded; only the observed success
  paths in the SDK runtime and the deferred barrier.
- No claim about the immediate `turn_complete` path, cross-epoch isolation, or
  global commitment cardinality.
- Live/installed behaviour NOT exercised (offline; NOT LIVE).
