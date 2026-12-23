# ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01

Terminal disposition: **D1 DHP03_07_EXISTING_HISTORY_CUT_SOURCE_QUALIFIED
(READ_ONLY_PROJECTION)**

## Scope

The incumbent historical session-fork cut in the core session seam
(`sdk/packages/core/src/session/`):

- `trimMessagesBeforeUserRun(messages, runCount)` — **exclusive** prefix
  strictly before the user message that begins user-run N.
- `trimMessagesToCheckpoint(messages, runCount)` — **inclusive** prefix through
  the user message that begins user-run N.
- `getUserRunSpan(message)` — the user-run span used by both functions.
- `createForkSessionMetadata({...})` — the fork lineage metadata
  (`fork.forkedFromSessionId / forkedAt / source / beforeRunCount`).

There is **no** incumbent non-actuating fork artifact publication exposed by
this cut seam: the seam is a pure `READ_ONLY_PROJECTION`. Publication / reentry
is explicitly **OUTSIDE SCOPE** (no `NON_ACTUATING_ARTIFACT_READBACK` claim).

## Custody

- ENTRY branch `main`, HEAD `834fe6d6725378755f9930d51dda56ad6d7b6455`,
  tree `a1efb46fa26c271b69244e8ec780580c585fd4b2`, tracked worktree CLEAN.
- DHP-02-C6 canonical snapshot
  `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` sha256
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`,
  blob `2fdb981aacb805f9c90e07da4072096baf6818fb` (verified).
- DSH pin `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` / tree
  `50ec9a28326696d59225d524c65c8470f795f14d`; ClineMM pin
  `f53b976a1c92ebdb8b5c46627863230267dfefa2` / tree
  `106c808d43845e331a75b7d0e705dd6e63db909b` (read-only).
- Predecessor evidence DHP-03-02/C1, DHP-03-04/C3, DHP-03-05, DHP-03-06 (D2)
  preserved byte-for-byte.

## Branch: ALREADY_SUPPORTED

W1 qualified the **existing** cut convention without any product delta:

- **Point identity** = 1-based **user-run ordinal (occurrence)**, not a display
  index or message id.
- A folded/compacted run (`span > 1`, or `runCount <= 0`) is **refused**
  (`"folded"`); an out-of-range point is **refused** (`"not-found"`).
- A selected point that lands on a repeated-content record is resolved by
  occurrence identity (`getUserRunSpan`), never by content equality.

## Witnesses R1–R8

`sdk/packages/core/src/session/dhp0307.history-cut.witness.test.ts`
(19 tests, PASS; `raw/witness-r1-r8-vitest.json`). REAL_PRODUCTION_SEAM /
SYNTHETIC_REAL, READ_ONLY_PROJECTION, NOT LIVE.

## Formal qualification (Dafny 4.11.0)

- Model: `tools/formal-verification/verification/dhp0307.session-fork-cut.model.dfy`
  sha256 `ef720f9aa03eaf1a9ec4c011f4ab9a756d59def4aaadf69de8a5bf51d0800cc7` (F1–F7).
- Harness: `tools/formal-verification/verification/dhp0307.correspondence-harness.dfy`
  sha256 `7f498164227c32e065cd5e18e58ccd1cd5ed9aca4e7d4273c573826bd2f564ec`.
- Runner: `tools/formal-verification/verification/dhp0307.formal-correspondence.ts`.
- Verify: `80 verified, 0 errors` (model + harness), exit 0. No
  `assume`/`axiom`/`verify false`/`extern`/`expect`.
- Compiled oracle: 12 rows, artifact sha256
  `7ac57b20bb3c82cd71c68e1c9831bfff7a630caca09c898ee8baf8843ea422a4`.
- Correspondence test:
  `sdk/packages/core/src/session/dhp0307.formal-correspondence.test.ts`
  7 tests, PASS, 0 skipped (`raw/03-correspondence-vitest.json`).
- Receipt: `dhp0307-correspondence-receipt.txt`; rows: `model-oracle-rows.txt`.

## Gates (on committed subject)

- repository-hygiene: `bun run verify:repository-hygiene` → PASS
  (`raw/gate-repository-hygiene.log`).
- extension-typecheck: `check-types` stages — main `tsc --noEmit -p
  apps/vscode/tsconfig.json` exit 0; `check-types:compat` exit 0; webview
  app/node exit 0 (`raw/gate-extension-typecheck.log`).
- Incumbent regressions (checkpoint-restore, fork-metadata, history-origin,
  user-run-messages): 33 tests, 31 passed, 2 failed — both pre-existing
  environmental `applyCheckpointToWorktree` git-snapshot failures, unchanged
  from baseline (`raw/incumbent-regression-vitest.json`).

## Unobserved boundaries

Physical durability, fsync, power loss, native process restart, cross-process
concurrency, compaction-wide semantics and general authority correctness are
NOT claimed. No active fork functionality is claimed.

## Non-actions

No new orchestration, no authority expansion, no automatic replay, no agent or
tool execution, no host activation, no DSH runtime, no network, no provider,
no push/release/VSIX.
