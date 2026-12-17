# C5-C3-C1 — composed production witness trace (R01-C)

Subject: QUALIFICATION_SUBJECT_HEAD 2c5e916b002b1f9433009805c5c1539346b6e8b3
Command: `cd apps/vscode && bun x vitest run --config vitest.config.c5c3c1.ts`
Result: EXIT=0, 2 passed (2) (`raw/c5c3c1-composed-green.log`)
Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).

## Test 1 — same-run path (C01-C07)

| Step | Observable asserted |
| --- | --- |
| C01 | Real owned subprocess job J started with `agentContext.sessionId = SESSION_ID`; real `terminalPromise` awaited; `status()` -> state `exited`, exitCode 0; ownership read from real `observeTerminalJob(J).ownerSessionId === SESSION_ID`; obligation registered via `recordNonNotifyTerminalObservation` (kind `recorded`) + lifecycle receipt (`recorded`); unrelated foreign-owned obligation registered; outstanding = [J]. |
| C02 | `submit_and_exit` completion proposal (real tool content_start/content_end translation + done) BEFORE J consumption: completion publications 0, host phase not `completed`, outstanding still [J]. |
| C03 | Scripted provider issues ONE `command_status` tool call through the real runtime (`model.requests.length === 2`). Workspace identity: host AgentConfig hook === runtime config hook (builder forwarded exact identity). Pre-commit observation captured inside the real hook before calling the real settlement authority: deferred observation registered = 1, outstanding still [J]. |
| C04 | The committed tool-result message is already in the real runtime transcript when the hook runs (`transcriptHasToolResult === true`). Handoff delivered once with `toolCallId === TOOL_CALL_ID`, `toolName === "command_status"`, `isError === false`, output record `{ok:true, jobId:J, state:"exited"}`. |
| C05 | Real settlement consumes exactly J: outstanding `[]`, deferred observation count 0; foreign obligation still `[FOREIGN_JOB_ID]`. |
| C06 | Valid final completion admitted: exactly one transition into `completed`, `completedPhaseWrites === 1`, exactly one authoritative completion publication (`emitHookMessage` with `isAuthoritativelyCompletedResult === true`), host phase `completed`. |
| C07 | Late duplicate `done` + repeated `reevaluateDeferredCompletionBarrier`: transition count stays 1, authoritative completion publication stays 1, phase remains `completed`, provider dispatches stay 2 (no relaunch), `hasRunningBackgroundJobForOwner` false, foreign obligation unchanged. |

Note (honest): a late duplicate `done` while the translator turn-outcome flags remain set re-invokes
`setTurnPhase("completed")` (raw write count > 1); the phase value is unchanged and the authoritative
completion row is NOT re-published because the commit consumed the promotion target.

## Test 2 — incident-shaped continuation

hold -> delivered continuation -> status commit -> settlement -> one completion:

1. Real owned terminal J + obligation + receipt (outstanding [J]).
2. Completion proposal held: 0 publications, phase not completed, outstanding [J].
3. `reevaluateDeferredCompletionBarrier()` -> exactly 1 delivered continuation prompt containing J; 0 completions.
4. `host.runTurn` with the delivered continuation: scripted provider calls the real
   `command_status`; the real host callback settles J (handoff observed once with
   toolName `command_status`); outstanding `[]`.
5. Re-evaluation publishes completion exactly once (phase `completed`); repeated
   re-evaluation does not publish a second completion.
