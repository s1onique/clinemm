# IWAD-01-C2 — W0 custody + executed baseline (bounded partial)

Disposition: **D2 IWAD01_C2_BOUNDED_RESIDUAL_QUALIFICATION_GAP** (partial execution).

## W0 — custody (VERIFIED)

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Origin: `git@github.com:s1onique/clinemm.git` (branch `main`)
- ENTRY_HEAD = `8702cd38420d9433867585761279296a4a7a1490`
- ENTRY_TREE = `4e51b8f70a03088e70cd370c3a58141f79ca209a`
- Tracked tree CLEAN (`git status --porcelain` produced no rows); `git stash list` EMPTY.
- No branch switch, no push, no destructive Git operation performed.
- HEAD is the C1 evidence-only commit `8702cd384 evidence(iwad01-c1): preserve bounded
  incident capture`, which changed exactly one file:
  `.factory/evidence/ACT-CLINEMM-IWAD-01-C1-FIRST-TURN-ALLOCATION-REGRESSION-AND-COMPOSED-QUALIFICATION-01/W0-W1-incident-capture.md`
  (103 insertions).
- Raw readback of that file reports SHA256
  `7f48ae8922c5a987d817d75ccb0ac97f6af9fde3f9f05147629671a124366c90`, which MATCHES the
  authorized value exactly. The C1 evidence file was therefore ALREADY COMMITTED with
  identical bytes -> **no duplicate commit was made** and custody was not mutated.

## Production seam re-read at ENTRY (source-drift recon, economical)

- `apps/vscode/src/sdk/task-work-ledger/session-host.ts`:
  - `feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId?)` (:6604) awaits
    `ensureInitialWorkAllocation(sessionId, binding)` (:6633) **BEFORE**
    `ensureInitialSchedulingOwner(...)` and before the round charge
    (`recordTaskWorkLedgerRound`) — i.e. the IWAD commit boundary precedes the
    dispatched model request.
  - `ensureInitialWorkAllocation` (:6068) returns early when
    `state.initialAllocationAttempted`, when the effective IWAD bit is false, when the
    ledger is unreadable, or when `isGenuineInitialLedgerState(model)` is false;
    otherwise commits through
    `binding.coordinator.selectItem(decision.itemId, { runtimeOwnedScheduling: true })`.
- `apps/vscode/src/sdk/dogfood-feature-activation.ts`:
  - `resolveIwadInitialAllocationEnabled()` (:724) returns
    `activationState?.twl.initialAllocationDeterminism ?? false` — **fail-closed** before
    the activation seam has spoken.

## Toolchain discovery

- `bun` is NOT on PATH (`command not found: bun`; `command -v node` failed).
- Discovered the repository-owned toolchain at
  `/Volumes/UserData/Users/chistyakov/.bun/bin/bun`.
- No global tooling was installed.

## EXECUTED baseline (actual command + result)

Command (single command, `--cwd` to avoid composed-shell policy refusal):

```
/Volumes/UserData/Users/chistyakov/.bun/bin/bun run --cwd <root>/apps/vscode test:vitest \
  src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.iwad01.test.ts
```

Observed result: `vitest v4.1.10` — `Test Files 1 passed (1)`, `Tests 17 passed (17)`,
duration 3.24s. Exit 0.

Scope caveat: these 17 tests cover ONLY the pure helpers
`isGenuineInitialLedgerState` / `selectUniqueInitialTarget`. They are NOT the composed
first-turn seam.

## Wave status (honest)

| Wave | Status |
| --- | --- |
| W0 custody | EXECUTED (above) |
| W1 composed P/N first-turn witness | **NOT EXECUTED** |
| W2 causal repair | NOT_APPLICABLE (no defect reproduced — nothing executed) |
| W3 Q01–Q12 residual closure | **NOT EXECUTED** (only existing pure-helper baseline ran) |
| W4 observability/attribution | NOT EXECUTED — historical attribution remains UNAVAILABLE_FROM_TRACE |
| W5 formal (Dafny/Elm) + semantic-mutant + canonical source gates | **NOT EXECUTED** |
| W6 delivery | this evidence file only |

## C1 correction carried forward (recorded, not retroactively edited)

C1's statement "marker ABSENT => CONFIGURATION_CAUSE_ESTABLISHED" is superseded: the
profile marker is NOT the effective capability (the registry resolves explicit override
before profile default; an absent marker is neither proof of OFF nor a proven historical
cause). C1's capture file is preserved byte-identically and NOT edited.

## Exact remaining obligation (reopen)

1. Build and run the composed first-turn witness (P qualified-positive and N disabled
   negative) at the real `subscribeCanonicalRuntimeEventsToShadow -> feedTaskWorkLedgerRuntimeRound
   -> ensureInitialWorkAllocation -> beforeModel -> dispatch -> beforeTool admission -> inspect_git
   executor` seam, using the incumbent fixture pattern
   (e.g. `task-work-ledger.allocation-execution-coupling01.test.ts`: real
   `attachTaskWorkLedgerForStartedSession` + real `TaskWorkLedgerCoordinator` + compiled Elm
   kernel, ONLY the model transport scripted).
2. Execute Q01–Q12 with actual receipts.
3. Run the mandatory formal / semantic-mutant / canonical source gates and record exact
   subject + observed results.
4. Bind the effective IWAD activation bit (`CLINEMM_RUNTIME_PROFILE`/override) to the run.
