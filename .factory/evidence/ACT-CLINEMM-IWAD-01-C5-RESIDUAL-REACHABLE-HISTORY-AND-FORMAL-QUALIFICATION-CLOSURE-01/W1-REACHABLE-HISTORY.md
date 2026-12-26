# W1 — Executed real reachable Elm history (IWAD-01-C5)

## Driver (qualification-only, new file)

`apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts`

Drives the REAL production composition:
`TaskWorkLedgerCoordinator.open(...)` → compiled Elm kernel (`vendor/task-work-ledger.js`)
→ `SidecarTWLSnapshotStore` durable sidecar; then calls the C4 host classifier
`isGenuineInitialLedgerState(model)` and candidate selector `selectUniqueInitialTarget(model)`.

No production code modified. Every state is produced by a real kernel transition.

## Commands (single non-composed shell requests)

Driver:
```
PATH=/opt/homebrew/bin:$HOME/.bun/bin:$PATH \
  apps/vscode/node_modules/.bin/vitest run --root apps/vscode \
  --config apps/vscode/vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts
```
RESULT: `Test Files 1 passed (1)` / `Tests 19 passed (19)` (R1–R8d + 5 SYNTHETIC controls).

Observation JSON was emitted with `IWAD_C5_HISTORY_OUT=<this dir>/w1-observed-rows.json`
(20,228 bytes; real committed inputs/outputs per row, reused for W2 correspondence).

C4 focused baseline rebind on the CURRENT exact subject (Q01/Q02):
```
... vitest run --root apps/vscode --config apps/vscode/vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.iwad01.test.ts \
  src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts
```
RESULT: `Test Files 2 passed (2)` / `Tests 31 passed (31)` (23 helper + 8 composed).
Composed P1/P2: owner committed before dispatch, 1 host initial allocation commit,
0 model select proposals, 0 ownerless rounds, real inspect_git entered once.
N1/N2: ownerless, `twl_work_plane_admission_denied`, 0 executor entries.

## Observed rows (real kernel, classifier + selector)

| Row | Transition | Key committed facts | Classifier | Selector |
| --- | --- | --- | --- | --- |
| R1 | initialize (fresh) | rev 1, session:1:initialize, ownerless, root in_progress | TRUE | unique root |
| R2 | initialize (+2 specs) | root in_progress, specs pending, rev 1 | TRUE | ambiguous{3} |
| R3 | select_item | rev 2, active=root, session:2:select_item | false | unique root |
| R4 | restore_snapshot (rev 1) | rev 1, suspended, session:1:restore_snapshot, ownerless | false | unique root |
| R5 | resume | rev 2, session:2:resume, roundsUsed 0, unsuspended | false | unique root |
| R6a | select+yield | rev 3, ownerless root in_progress, yieldCount 1, ZERO charge, session:3:quantum_yield | false | unique root |
| R6b | select+record_round | roundsUsed 1, charged 1, active=root | false | — |
| R6c-expiry | record_round (roundLimit 1) | expiryCount 1, ownerless | false | — |
| R6c-renewal | select (after expiry) | renewalCount 1, active=root | false | — |
| R7a | suspend | suspended, rev 2, session:2:suspend | false | — |
| R7b | cancel | status terminal, terminalReason, rev 2, session:2:cancel | false | — |
| R8a | initialize (dep) | eligible=2 (spec-a excluded by unresolved dependency) | TRUE | ambiguous{2} |
| R8b | select (dep, REFUSED) | refused; rev 1 unchanged, ownerless | TRUE | — |
| R8c | select+yield block | root blocked, blockers[external-dep], session:3:quantum_yield, ownerless | false | no_eligible_candidate |
| R8d | request_verification | root awaiting_verification, pendingRequestRevision set, ownerless | false | no_eligible_candidate |

Strongest controls confirmed on REAL reachable states:
- real fresh initialize ACCEPTED (R1);
- restore at revision 1 REFUSED by the classifier (R4) — revision-only vs transition-identity discriminator;
- real resumed (R5) and real released/zero-charge (R6a) ownerless states REFUSED even with zero rounds.

SYNTHETIC adversarial identity controls (NOT Elm-reachable, labels SYN-*):
foreign session identity, null/bare/wrong-revision/suffix/empty identity,
non-root in_progress, duplicate root, foreign session with valid-looking identity — all refused.
