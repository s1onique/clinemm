# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-03-F2-AND-EXACT-EXECUTABLE-QUALIFICATION-CLOSURE

2026-12-25 | EXECUTE | qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2**
`OPD01_C9_C1_CONTINUATION03_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This is a PARTIAL milestone commit. It delivers the decisive W1-F2 executable
discriminator and the two batched P1 assertion fixes. It does NOT claim D1: the
W2 composed Dafny successor proof + audit, the W3 compiled-model-to-production
correspondence + semantic mutants, and the W4 canonical OPD/CQ exact-subject
receipts remain UNEXECUTED.

---

## 1. W0 — Custody (observed, accepted)

- ACTUAL_ROOT = `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- origin = `git@github.com:s1onique/clinemm.git`; branch = `main`
- ENTRY_HEAD = `0173ee6351d30d00c1dd7d2211e331194c69f37d`
- ENTRY_TREE = `c8194671bd5e3d6a5416cf19c5ee891500db5f3c`
- `git status --short` clean at entry; no MERGE_HEAD / rebase dirs (only a
  lingering `.git/AUTO_MERGE` tree ref).
- Preserved: stash `SEP01-baseline-vscode`; four foreign worktrees
  (`/private/tmp/acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`).

Frozen participant SHA-256 verified byte-exact at entry (6/6):

| Artifact | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c2.real-transport-activation.test.ts` | `730d2fbb368ea1ebbedae01ba0bbddce18c15b3d08d18a2c9e96152811c88f2a` |
| `apps/vscode/vitest.config.opd01c9c1c2.ts` | `56e66b3bfdfb55483be84b85af6a0f5d2689417e78aa44c959d6b6c9f5e15f1f` |
| `tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy` | `476ea1dac4ea7a8e27a168429c1c259ced9851af7f5f5df3744369e2f308affe` |
| `apps/vscode/src/sdk/SdkController.ts` | `93eb20952c1e2466f424973a2324d8accb8beaf76f13d328a441b48a1cc4a7d1` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17` |
| `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` |

CONTINUATION-02 report `SHA256SUMS` verified 3/3 (`REPORT.md`,
`evidence/w1-corrected-transport.log`, `evidence/w4-repository-hygiene.log`).

## 2. W1-F2 — Decisive residual transport discriminator (EXECUTED, GREEN)

New versioned successor files (frozen predecessor files preserved byte-exact):

- `apps/vscode/src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts`
- `apps/vscode/vitest.config.opd01c9c1c3.ts` (includes all 8 witness files)

### 2.1 Source-level transport premise (discharged from source)

- `RuntimeHostEventBus.emit` (`sdk/packages/core/src/runtime/host/runtime-host-support.ts:31-39`)
  synchronously iterates all listeners — no buffering, no queue, no async handoff.
- `LocalRuntimeHost.emit` (`local-runtime-host.ts:4919-4921`) calls
  `this.events.emit(event)` synchronously; `subscribe` (:3578-3583) delegates.
- `SessionRuntimeOrchestrator` subscribes the runtime (`:2095`), routes through
  `handleRuntimeEvent` → `emitLegacyEvent` (synchronous listener fan-out,
  `:3115-3126`), and calls `unsubscribe()` in `finally` AFTER
  `await runtime.run()` resolves (`:2136`).
- `iteration_start` is translated from `turn-started` carrying `snapshot.runId`
  (`runtime-event-adapter.ts:192-201`); `done` carries `result.runId` (`:515-522`).
- Controller `onSessionEvent` calls `handleSessionEvent(event).catch(...)`
  fire-and-forget, but the accepted-owner binding at
  `sdk-session-event-coordinator.ts:5868` executes synchronously BEFORE any await.
- Single-run-per-session fence: `SessionRuntimeOrchestrator.running`
  (`:1826`, availability `:1058`).

Consequence: an older occurrence's authentic `iteration_start` cannot LEGALLY
arrive during a later pending-start interval — A's runtime is unsubscribed after
its run resolves and runs are serialized. A deliberate replay is classified
ADVERSARIAL SYNTHETIC, not a production failure.

### 2.2 Batched P1 assertion fixes

- **R1b**: stale start/terminal injections now replay AUTHENTIC captured producer
  objects (`authenticEventFrom(producerA, "iteration_start" | "done")`),
  preserving original `runId`/occurrence/provenance (adversarial synthetic).
- **T1c/R3**: asserts the EXACT unchanged boundary `seq` alongside phase/writer,
  owner/pending/displaced/generation, and that no send was issued by abandoned A.

### 2.3 F2 discriminator (T1d) — actual observed effect

| Probe at C pending (displaced B) | Observed actual effect | Classification |
| --- | --- | --- |
| Older NON-displaced A (authentic captured start) | **A binds as current** | ADVERSARIAL SYNTHETIC (route excludes: A unsubscribed + runs serialized) |
| DISPLACED slot (authentic A start, A re-displaced) | strict no-op, generation unchanged | rejected as designed |
| missing identity (no `runId`) | cannot bind (no-op) | rejected as designed |
| genuine C (own producer) | C binds/terminals; same-run repeat conserves generation; stale A/B terminals no-op | positive control |

### 2.4 Executed results

- `vitest run --config vitest.config.opd01c9c1c3.ts src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts`
  → **6 passed (6)** (`evidence/w1-f2-witness.log`).
- Combined 8-file route → **51 passed (51)** (prior 45 conserved + 6 new).

## 3. W2 / W3 / W4 — NOT EXECUTED (this milestone)

- W2: composed F1–F6 successor Dafny proof + `dafny verify`/`dafny audit` +
  assumption closure — NOT DONE.
- W3: compiled `dafny build --target:js` oracle + per-step production
  correspondence + M1–M6 mutants — NOT DONE.
- W4: canonical `--target opd01-canonical-adversarial-gate` receipt + affected CQ
  renewal + short host gates — NOT DONE.

## 4. Production delta inventory

PRODUCTION_DELTA=NONE. Only two new qualification files added; all frozen
product/formal/participant bytes re-verified unchanged.

## 5. Exact reopen condition

1. W2 composed successor Dafny model (F1–F6) verified + audited.
2. W3 compiled JS oracle + per-step correspondence + M1–M6 mutants + restore.
3. W4 canonical OPD scoped receipt + affected CQ renewal + host gates.

## 6. Operator handoff

Source-only qualification progress; no artifact/VSIX action, no install, no GUI
dogfood, no dedicated testbed.
