# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 (W1/W2/W3 correction across the REAL SessionRuntime lifecycle)

Date: 2026-12-18. Entry anchor: `9a686d8a0667f072644aaa46e9baf8809b454356`.

## Defect

`LocalRuntimeHost.refusesExhaustedRecoveryContinuation` read `session.agent.snapshot()?.lastError`,
but production `SessionRuntime` clears `activeRuntime` at run teardown, so a bounded
stagnation-recovery exhaustion became unobservable before the next autonomous admission and the
admission gate fell through to the ordinary CONTINUE path.

## W1 — RED through the REAL `SessionRuntime`

- The witness (`W1/W3 REAL SessionRuntime lifecycle: …`) installs the REAL `SessionRuntime`
  (`cline-session-orchestrator`), overriding only the runtime factory (`createAgentRuntimeImpl`)
  with the scripted transport; the production `activeRuntime` set/clear lifecycle is untouched.
  The production observation-eligibility wiring (`createAuthorizedBoundedObservationEligibility`)
  is supplied to the session `execution` block as in `vscode-session-host.ts`.
- The witness drives: a real owned RUNNING job (`sleep 6`) as the observation target → 15
  authorized bounded observations (`waitMs: 0`) → the production ACT recovery policy
  (`buildSessionConfig({ mode: "act" }).executionStagnationPolicy`, threshold 5, episode allowance
  2, run ceiling 4) spends its allowance → the run ends `aborted` with
  `lastError = execution_stagnation_recovery_exhausted` → the real `SessionRuntime` releases
  `activeRuntime` (`getActiveRuntimeSnapshot(sessionId) === undefined`).
- Pre-correction result: `AssertionError: expected true to be false` at
  `expect(dispatchedAfterRelease).toBe(false)` — one unauthorized provider dispatch
  (≥15 requests) because the host gate could not observe the exhaustion after release.
  Raw log: `raw/w1-red.log`.

## W2 — bounded lifecycle correction

- `SessionRuntime` (`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`)
  now derives a task/activation-scoped **terminal recovery disposition** at the teardown commit
  boundary (`deriveTerminalRecoveryDisposition`) from the runtime's OWN terminal decision records
  (`executionStagnationDecisionSnapshot()` → last `kind === "terminal_application"` with
  `terminalOutcome === "applied"` and non-empty `stopReason`). It is cleared on each new
  activation (`currentTerminalRecoveryDisposition = undefined` beside `activeRunId`) and populated
  immediately before `activeRuntime = null`. No cached arbitrary snapshot, no retained
  `AgentRuntime`, no new recovery policy or budget counter; it re-exposes the runtime's existing
  terminal decision across teardown.
- `LocalRuntimeHost.refusesExhaustedRecoveryContinuation` keeps the incumbent live-snapshot read
  and falls back to the session-level disposition: `terminalRecoveryDisposition()?.stopReason ===
  EXECUTION_STAGNATION_TERMINATION_REASON`.

## W3 — GREEN and conservation through the REAL `SessionRuntime`

Two witnesses (see `raw/c5c3c1-restored-11-pass.log`, `raw/w1-final-green.log`):

1. `W1/W3 REAL SessionRuntime lifecycle: …` — exhaustion stays authoritative after
   `activeRuntime` release; autonomous continuations yield zero provider dispatches; repeated
   refusals conserve authority (no renewal, no retry loop); the operator Resume boundary
   (`SdkFollowupCoordinator`) re-establishes fresh authority and dispatch; authorized new task
   activation remains functional; non-exhaustion terminal outcomes preserve incumbent behavior;
   stale exhaustion does not block an unrelated task/activation; late authenticated settlement
   remains possible; no false or duplicate authoritative completion (completionCommits 0 before
   the authorized boundary, 1 after, single authoritative publication).
2. `W1/W3 REAL SessionRuntime queued-before-exhaustion replay: …` — a continuation QUEUED while
   the exhausting run was in flight (no exhaustion observation existed at queue time: snapshot
   `lastError` undefined, active-runtime snapshot undefined) is replayed by the host's own
   pending-prompt drain after teardown; the replay carries its queue provenance
   (`runtimeControlKind`) and is REFUSED with zero provider dispatches, conserved recovery
   authority (episode/run recovery instructions unchanged at the allowance, no new stagnation
   notices), no completion commit, no completed-phase write, no authoritative publication, foreign
   obligation conserved.

## Necessity ablation

Removing ONLY the cross-run conservation mechanism (`deriveTerminalRecoveryDisposition` returning
`undefined`) reproduces RED for both real-`SessionRuntime` witnesses: 2 failed,
`AssertionError: expected true to be false` (raw/w1-ablation-red.log). Restoring the mechanism:
11/11 passed (raw/c5c3c1-restored-11-pass.log).

## Gates

- Targeted Vitest (`vitest.config.c5c3c1.ts`): 11/11 passed (nine incumbent composed witnesses +
  two new real-`SessionRuntime` witnesses).
- Semantic typecheck: `tsc -p tsconfig.c5c3c1.json --noEmit` EXIT=0 (raw/tsc-c5c3c1.log empty
  output, exit recorded in the commit message).
- `sdk/packages/core` `tsc -p tsconfig.dev.json --noEmit`: error set IDENTICAL to the baseline
  probe (56 diagnostics / 20 files before and after; the 2 changed source files removed for the
  probe, stash restored). Pre-existing diagnostics are unrelated to this change.
- Repository hygiene gate: PASS (18988 tracked paths, 0 ephemeral root fixtures)
  (raw/repository-hygiene.log).

## Evidence classification

All witnesses are SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (scripted provider transport driving the
real `SessionRuntime`, real host admission boundary, real recovery policy); no LIVE model
behaviour, no canonical qualification and no packaging claims.
