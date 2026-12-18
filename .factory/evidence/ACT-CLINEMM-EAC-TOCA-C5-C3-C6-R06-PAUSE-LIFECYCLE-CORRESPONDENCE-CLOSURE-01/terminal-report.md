# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C6 (R06 pause-lifecycle correspondence closure)

Date: 2026-12-18. Entry subject: commit `4ca3def8a` (working tree clean at entry).
Scope executed: the final bounded R06 production correspondence witness — actual
pause lifecycle, exhaustion conservation, late terminal fact and authorized
intervention. No production runtime repair was launched; all twenty-two
incumbent composed witnesses and the accepted production repairs are
preserved.

## Terminal decision block (populated from execution)

```
ENTRY_HEAD=4ca3def8a
ROSTER=30 rows (L01-L08, R01-R07, D01-D09, Q03-Q08) — identity roster UNCHANGED
MODEL_SHA256=c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d (unchanged)
BRIDGE_SHA256=b9493284411a14cfbc62e40d9488497ce92bfbbde8bccd2f2fd91f1f579ba04d
BRIDGE_TESTS_PASSED=23 (fresh Vitest JSON, correspondence-run/bridge-vitest.json)
REQUIRED_CASE_IDENTITIES=23
WITNESS_IN_PROGRAM=YES
SEMANTIC_TYPECHECK (tsconfig.c5c3c1.json, --noEmit) EXIT=0 (witness-typecheck.log = 0 bytes)
ROWS_ESTABLISHED=30 (L01-L08, R01-R07, D01-D09, Q03-Q08)
ROWS_PARTIAL=0 (NONE)
ROWS_NOT_ESTABLISHED=0 (NONE)
PRODUCER_RESULT=PASS (VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS rows=30, EXIT=0)
ACCEPTANCE_VALIDATOR=unchanged (gate suite 59 pass / 0 fail, 355 expect(), raw/gate-suite.log)
REPOSITORY_HYGIENE=PASS: 19048 tracked paths, 0 ephemeral root fixtures (raw/repository-hygiene.log)
EXTENSION_TYPECHECK=bun run check-types EXIT=0 (raw/extension-typecheck.log)
```

## W1 — the actual pause authority (inspected, not assumed)

The user-visible **"Paused"** state is the `resumable` TURN PHASE
(`apps/vscode/src/shared/task-header-state-label.ts` maps `resumable` →
"Paused"). It is NOT one transition — the production writers of `resumable`
(`apps/vscode/src/sdk/turn-phase-contract.ts`) are distinct authorities:

- **runtime abortion** — `AgentRuntime.snapshot().status === "aborted"` with
  `lastError === EXECUTION_STAGNATION_TERMINATION_REASON`
  (`execution_stagnation_recovery_exhausted`); it writes NO phase;
- **completion-barrier hold** — writer `session-event-bcb-hold-resumable`
  (completion requested while an owed obligation stays held);
- **explicit operator abort** — writer `controller-cancel-task`
  (`SdkController.cancelTask` → `TurnStateTracker.setWithWriter`);
- **UI pause** — NO production mechanism exists (no operator "pause" control
  anywhere in the extension; only the `USER_PAUSE` duration classification);
- **authorized Resume** — `SdkFollowupCoordinator.askResponse` →
  `continueIdleSession` → host `runTurn` (a NEW activation).

AFTER RECOVERY EXHAUSTION the production transition that generates the Paused
state is the **interrupted-run turn-complete write**: the runtime aborted the
run (`done` reason `aborted` → `wasTurnInterrupted()` true) with no committed
terminal response, and the coordinator publishes `resumable` through
`session-event-turn-complete-interrupted-resumable`
(`sdk-session-event-coordinator.ts:7563-7602`), unless an authoritative
terminal phase is already committed.

FORMAL CORRESPONDENCE: `PauseStep`
(`vtk_toca.committed-handoff-settlement.dfy:205`) is `if s.phase ==
PhaseCompleted then s else s.(phase := PhaseResumable)` — it writes the phase
ONLY and RETAINS exhaustion. The production
`session-event-turn-complete-interrupted-resumable` publication is that
transition; the witness asserts the exact writer identity so the BCB hold and
the cancel path can never be mistaken for it.

## W2 — the executed production witness

New literal-title composed witness in
`apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
(23 tests total; the 22 incumbent witnesses are unchanged). REAL production
path: `LocalRuntimeHost` → `SessionRuntime` → `AgentRuntime` → ACT recovery
policy from `buildSessionConfig({ mode: "act" })` (forwarded verbatim) →
`BackgroundNotifyCoordinator` / `CommandJobManager` / `command_status` tool →
`SdkSessionEventCoordinator`.

1. An OWNED OUTSTANDING TERMINAL obligation **J** is established through the
   real job lifecycle writers; a DEFERRED REGISTRATION for J is created by the
   real `command_status` tool executed by the real runtime (autoCommit off ⇒
   commitment withheld).
2. A real RUNNING job **K** (authorized bounded-observation target) drives the
   real recovery authority to GENUINE BOUNDED EXHAUSTION (15 =
   `unproductiveRoundThreshold 5 × (maxRecoveryInstructions 2 + 1)`): runtime
   `aborted`, `lastError = execution_stagnation_recovery_exhausted`,
   `activeRuntime` released, 2 corrective instructions spent.
3. The ACTUAL PRODUCTION PAUSE transition: `done` reason `aborted` (the
   adapter's mapping of the aborted finish status) → phase `resumable` written
   by `session-event-turn-complete-interrupted-resumable`.
4. Exhaustion reason + recovery accounting CONSERVED (run identity, status,
   lastError, episode/run recovery instructions, stagnation notices).
5. ZERO unauthorized autonomous provider dispatches: a queued
   `completion_continuation_control` continuation is refused at host admission
   (0 dispatches).
6. DEFERRED REGISTRATIONS across the pause boundary: RETAINED (count 1 before
   and after the pause); J still owed.
7. ADMISSIBLE LATE TERMINAL COMMITMENT: the retained handoff is delivered
   through the EXACT production `onToolResultCommitted` closure
   (`hostHook === runtimeHook`) → `commitDeferredCanonicalObservations` settles
   J exactly once (`[1]`, duplicate `[1, 0]`), WITHOUT renewing exhausted
   recovery authority (no dispatch, same run, same lastError, same notices and
   recovery accounting).
8. GENUINE AUTHORIZED RESUME (separate branch, after settlement): the real
   operator Resume boundary starts a NEW run (`completed`) with FRESH recovery
   authority (episode/run counters 0) and no new stagnation notice.
9. FOREIGN obligation CONSERVED; NO false or duplicate authoritative completion
   (completion commits 0, publications 0; a completion proposal after the
   interrupted pause is a straggler the turn-complete guard preserves
   `resumable` against; repeated barrier re-evaluation publishes nothing).

## What changed

1. `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
   - the new R06 composed witness (literal title, real `SessionRuntime`);
   - REMOVED the previously identified TAUTOLOGICAL Q07 assertion
     `expect([1, 0, 1]).toEqual([1, 0, 1])` (bounded cleanup);
   - the 22 incumbent witnesses are unchanged and still green.
2. `tools/formal-verification/gate/kernels.ts`
   - new exported case identity `TOCA_HANDOFF_CASE_R06_PAUSE_LIFECYCLE`
     (+ module-local alias `R06_PAUSE_LIFECYCLE`);
   - `R06` row `cases` → `[R06_PAUSE_LIFECYCLE, L05_R06_LATE, L05_L06_R05]`,
     `scope` `PARTIAL` → `COMPLETE`. Row idents, obligations, ordering and the
     exact 30-row roster are UNCHANGED; the other 29 rows are untouched.

## Terminal accounting

**COMPLETE / ESTABLISHED (30):** L01, L02, L03, L04, L05, L06, L07, L08, R01,
R02, R03, R04, R05, R06, R07, D01, D02, D03, D04, D05, D06, D07, D08, D09, Q03,
Q04, Q05, Q06, Q07, Q08.

**PARTIAL (0). NOT_ESTABLISHED (0).**

## Explicit limitations (honest)

- Evidence class is REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (not LIVE): the
  provider transport is the incumbent scripted `AgentModel`; the completion
  authority decision provider remains the incumbent harness ALLOW decision at
  the established `SdkSessionEventCoordinatorOptions` seam; `autoCommit: false`
  withholds commitment delivery during the burst and the late delivery is
  driven through the same production hook closure the runtime calls.
- The pause transition is exercised by feeding the coordinator the SAME
  terminal `done` reason `aborted` event the production adapter emits for an
  aborted run (the composed fixture drives the coordinator with agent events;
  the coordinator, translator, writer identity, gate and guard are real).
- No formal-verify / mutation-campaign / adversarial-gate re-execution was
  performed: the Dafny model bytes are UNCHANGED (`MODEL_SHA256` identical).
- No packaging, no push, no live qualification. D1 is NOT claimed: final
  consolidated formal and canonical adversarial qualification is not part of
  this task.
- Raw evidence: `correspondence-run/` (receipt, log, fresh Vitest JSON,
  witness inclusion, witness typecheck log), `raw/` (correspondence producer,
  gate suite, repository hygiene, extension typecheck); `SHA-256SUMS` binds
  the tree.

