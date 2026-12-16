# ACT-CLINEMM-E8-LEGACY-WRITER-RETIREMENT-01

Micro-ACT. Successor of `ACT-CLINEMM-E8-LEGACY-WRITER-NECESSITY-QUALIFICATION-01`
(ENTRY_HEAD `f20d69f3eb3f269976c25f427af6d9a2fb72630f`), executed under the
E8-LWNQ-01 review disposition `PASS_WITH_BOUNDED_CONTRACT_CORRECTION`
(`C1: GO. Correct the witness, retire the one duplicate, and close.`).

## Objective

Retire exactly ONE unnecessary transition request — `WR-018`, the legacy
untagged `this.turnStateTracker.set("idle")` inside `SdkController.clearTask()`
— and qualify it with a witness whose observation boundaries match the FULL
normal production teardown path.

Out of scope (per the review): every other writer, the "remove all legacy
writers" objective, the `TurnStateTracker` migration, and the three
pre-existing failing tests.

## P0-CONTRACT correction (why the predecessor's assertion was wrong)

The predecessor froze `expect(tracker.currentWriterId).toBe("controller-clear-task")`
after `await controller.clearTask()`. That is NOT a valid invariant for the full
normal production lifecycle, because `clearTask()` delegates teardown:

```
SdkController.clearTask()
  tagged idle  "controller-clear-task"      WR-017
  untagged idle (duplicate)                 WR-018     <- retired here
  await this.taskControl.clearTask()
    SdkTaskControlCoordinator.clearTask()
      -> clearTaskForOperation()
         -> options.resetMessageTranslator()          (after successful teardown)
           = SdkController.resetMessageTranslatorAndFence()   (production wiring)
             bumpEpoch() + tagged idle "controller-epoch-transition-reseed"  WR-024
  await this.postStateToWebview()                     publication boundary
```

The successor witness therefore observes TWO boundaries:

| Boundary | When | Phase | Writer | Epoch | Commits |
| --- | --- | --- | --- | --- | --- |
| A | entry to delegated teardown | `idle` | `controller-clear-task` | prior epoch | 1 |
| B | teardown returned, before publication | `idle` | `controller-epoch-transition-reseed` | bumped epoch | 2 |

Sequence: BEFORE retirement `tagged idle -> untagged idle -> epoch reseed`
(3 commits); AFTER retirement `tagged idle -> epoch reseed` (2 commits).

`WR-024` (the epoch reseed) is RETAINED as load-bearing. The witness contains a
structural guard (`CTIWR01-F`) that fails if the reseed is removed or the
untagged alias returns — the shortcut the review explicitly forbade.

## Change

`apps/vscode/src/sdk/SdkController.ts` — one statement plus its duplicate
comment removed from `clearTask()`:

```
-		// No active task — UI returns to idle (input enabled, no buttons/thinking).
-		this.turnStateTracker.set("idle")
```

Verified AFTER: `clearTask()` contains exactly ONE tracker write, and it is the
tagged `setWithWriter("idle", undefined, this.writerIdentity("controller-clear-task"))`.

## Witness

`apps/vscode/src/sdk/__tests__/clear-task-idle-writer-retirement.ctiwr01.test.ts`
— EXECUTED PRODUCTION METHODS, DI'd COLLABORATORS. It executes the real
`SdkController.prototype.clearTask` and the real
`SdkController.prototype.resetMessageTranslatorAndFence` (through the
coordinator's production callback wiring) against the real
`SdkTaskControlCoordinator`, `TurnStateTracker`, `MessageTranslatorState` and
`MessageIdMinter`.

| Witness | Asserts |
| --- | --- |
| CTIWR01-A | delegated teardown entered with tagged `controller-clear-task`, prior epoch, 1 commit |
| CTIWR01-B | no `unknown-legacy-writer` commit anywhere in the lifecycle |
| CTIWR01-C | exact sequence `tagged idle -> epoch reseed` (2 commits) |
| CTIWR01-D | reseed preserved, epoch bumped, before publication |
| CTIWR01-E | 2 tracker commits produce exactly 1 webview publication (commits != publications) |
| CTIWR01-F | structural guard: one tagged idle write in `clearTask`; `WR-024` reseed retained |

## Executed evidence

Toolchain: `vitest 4.1.10`. `bun` was NOT on the default `PATH` (`bunx`/`node`
unresolved), so the local `./node_modules/.bin/vitest` and `/opt/homebrew/bin`
bun were used explicitly on every command below.

RED (witness authored, subject UNCHANGED):

```
Test Files  1 failed (1)
     Tests  6 failed (6)
```

Observed failure identities: CTIWR01-A (`writerId` received
`unknown-legacy-writer`, `epoch` received `undefined`, `commitCount` received 2),
CTIWR01-B, CTIWR01-C (3 commits observed), CTIWR01-D (`commitCount` received 3),
CTIWR01-E (3 commits), CTIWR01-F (2 tracker writes in `clearTask`).

GREEN (after retiring `WR-018`):

```
 ✓ src/sdk/__tests__/clear-task-idle-writer-retirement.ctiwr01.test.ts (6 tests) 5ms
 Test Files  1 passed (1)
      Tests  6 passed (6)
```

Conservation (baseline six-file set + the new witness):

```
FAIL  src/sdk/SdkController.test.ts > SDK remote-config coordination > does not enter task startup until initial remote config is ready
FAIL  src/sdk/__tests__/turn-state-writer-provenance.wprov.test.ts > WPROV07.1: writerId union fully reconciles with production call sites
FAIL  src/sdk/__tests__/turn-state-writer-provenance.wprov.test.ts > CMD02.1: registry declares both constants with the correct id-suffix
Test Files  2 failed | 5 passed (7)
     Tests  3 failed | 167 passed (170)
```

These are BYTE-IDENTICAL to the three pre-existing failure identities recorded
in the predecessor's `executable-results.json`. Baseline was 164 tests / 3
failures; the successor set is 170 tests / the SAME 3 failures. DELTA = 0 new
failures, 0 tests removed. Reported, not repaired (out of scope).

Typecheck: `apps/vscode && ./node_modules/.bin/tsc --noEmit` → exit 0, no
diagnostics.

Repository hygiene: `bun run verify:repository-hygiene` →
`repository-root hygiene gate PASS: 17949 tracked paths, 0 ephemeral root fixtures`.

## Limitations (honest classification)

- EXECUTED PRODUCTION METHODS with DI'd collaborators: the controller's own
  teardown composition (the seam the duplicate lived in), NOT a live
  extension-host launch and NOT a full `Controller` construction.
- Writer-provenance ring contents were not separately asserted; the committed
  identity / epoch / sequence / delivery counts are the discriminating
  observables.
- Terminology corrected: tracker commits and webview publications are distinct
  (`CTIWR01-E`). The predecessor's "publications" label for tracker commits and
  its frozen final-writer assertion (`controller-clear-task`) are superseded.
