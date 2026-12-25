# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-02 — TRANSPORT AND COMPOSED CORRESPONDENCE CLOSURE

Date: 2026-12-25
Parent: ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-01-EXACT-FORMAL-AND-EXECUTABLE-CLOSURE
Subject: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`; origin `git@github.com:s1onique/clinemm.git`; branch `main`.

## TERMINAL DISPOSITION: **D2 — BOUNDED PARTIAL, EXACT REOPEN REQUIRED**

The ACT did **not** reach D1. **W0 (custody) and W1 (corrected real-transport
witnesses)** are delivered, executed GREEN and committed. **W1's F2
transport-emission/older-non-displaced discriminator, all of W2 (composed Dafny
successor + `dafny verify`/`dafny audit`), all of W3 (compiled Dafny->JS oracle +
per-step correspondence + M1-M6 semantic mutants + comparator controls) and all
of W4 (canonical OPD scoped VTK gate + affected CQ renewal)** remain
**OUTSTANDING**. **No completion (D1) is claimed.** Production delta = **NONE**.

Per the ACT return contract: *"Root may attest after semantic closure and all
required host obligations settled ... no root attestation for missing mandatory
work."* Root attestation is therefore **withheld**; this is an honest D2.

## W0 — Custody (DELIVERED)

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `860a86e8bf2a443004c7c69a24ff0550e9b6cd2c` |
| ENTRY_TREE | `f768d36fd5a3393039e3cd57dc3e7de47f178cc4` |
| Origin / branch | `git@github.com:s1onique/clinemm.git` / `main` |
| Tracked/staged at entry | clean |
| Active Git operation | none |
| Protected stash | `stash@{0} SEP01-baseline-vscode` preserved |
| Foreign worktrees | 4 prunable preserved |

All six preparation-observed SHA-256 hashes verified: five byte-exact at the
stated paths; the test lives at `apps/vscode/src/sdk/__tests__/opd01c9c1.reinit-activation-lifecycle.test.ts`
(ACT prose said `tests/`) with the exact admitted hash `5fb8f7f3...f870957`. The
predecessor evidence manifest verified 3/3 OK. Historical evidence HEAD
`456a1439` is not an ancestor of ENTRY_HEAD (as the ACT stated); equivalent
commits exist under different OIDs.

## W1 — Corrected real-transport witnesses (PARTIALLY DELIVERED)

Predecessor baseline executed GREEN on ENTRY_HEAD: 6 files / 40 tests.

### Corrections delivered (new qualification-only files)

`apps/vscode/src/sdk/__tests__/opd01c9c1c2.real-transport-activation.test.ts`
+ `apps/vscode/vitest.config.opd01c9c1c2.ts` (predecessor file+config preserved
byte-exact and kept in the include set).

1. `sessionHostDouble.subscribe` is now a **REAL subscriber registry** (captures
   the production-registered `onSessionEvent`, returns a real unsubscribe);
   `deliver()` fans producer events out to registered listeners
   (`RuntimeHostEventBus` shape). Ingress runs through the production-registered
   callback, not a direct `handleSessionEvent` call.
2. `pending_prompt_submitted` is driven by the **REAL production
   `PendingPromptsController`** (loaded from source via the precedent dynamic
   import used for `RuntimeEventAdapter`; `deps.emit = deliver`,
   `enqueue`+`consumeSteer`) instead of a fabricated event.
3. **R2** no longer launches a separate runtime after `initTask` nor pushes a
   test-imposed timeline: the runtime emission is dispatched from the **external
   `sdkHost.send` boundary** (production `fireAndForgetSend`), and the witness
   captures authority/boundary AT that boundary proving trusted activation
   (`pendingStart=true`, generation advanced) + committed streaming
   (`phase=streaming`, writer `task-start-init-task`) precede the emission.
4. **T1c** snapshots the settled B authority BEFORE releasing the abandoned A and
   asserts no generation/authority/phase delta from A after it returns.
5. **NC1 negative control**: with a no-op subscription the transport-delivered
   events do NOT bind (owner undefined, pendingStart true) - GREEN depends on the
   real registration.

### Executed results (actual)

| Command | Result |
| --- | --- |
| `vitest run --config vitest.config.opd01c9c1c2.ts <new witness>` | **5 passed (5)** |
| `vitest run --config vitest.config.opd01c9c1c2.ts` (combined, 7 files) | **45 passed (45)** |
| `cd apps/vscode && bunx tsc --noEmit` | **exit 0** |
| `bun factory/scripts/check-repository-hygiene.ts` | **PASS** (27316 tracked paths) |

Classification: **REAL_PRODUCTION_SEAM** (doubled external boundaries: VSCode
session host, model transport, session transport as bus). Never LIVE.

### STILL OUTSTANDING for W1

The **F2 transport emission/delivery/older-non-displaced discriminator** (A->B->C
stateful with delayed old starts/terminals, including an older non-displaced
occurrence) and the extended roster subvariants are **NOT delivered**.

## W2 / W3 / W4 — OUTSTANDING (NOT EXECUTED)

- **W2**: no composed Dafny successor for F1-F6 was written; `dafny verify` and
  `dafny audit` were **not** run in this continuation. The predecessor's W2
  draft (49 verified / 0 errors, no audit) remains the last formal state.
- **W3**: no compiled Dafny->JS oracle, no per-step correspondence, no M1-M6
  semantic mutants, no comparator controls.
- **W4**: canonical `opd01-canonical-adversarial-gate` not registered/run;
  affected CQ not renewed; only the two local host gates above were executed.

## Production delta

**NONE.** The three frozen repair participants are byte-identical to their
admitted hashes (`SdkController.ts 93eb2095...`, `sdk-session-event-coordinator.ts
33b276c0...`, `sdk-task-start-coordinator.ts 8b051b1d...`). Only qualification-owned
files changed:
- `apps/vscode/src/sdk/__tests__/opd01c9c1c2.real-transport-activation.test.ts`
- `apps/vscode/vitest.config.opd01c9c1c2.ts`
- this ACT evidence directory

## Commit chain

| Commit | Purpose |
| --- | --- |
| `d77b5e81e99717e5bc31513f443fc5d9ca1fe3a0` | W1 corrected real-transport witness (partial, not D1) |
| `3a0187ffc1e5d1ab4587c38f15d1c47e3f2d7985` | W1 witness typecheck-clean (dynamic real producer loader); tsc exit 0 |
| (this evidence commit) | W4 partial evidence publication |

## Exact reopen condition

`W1`: F2 transport emission/delivery/older-non-displaced discriminator (A->B->C
stateful, delayed old starts/terminals, older non-displaced occurrence). `W2`:
composed production-mapped Dafny successor F1-F6 + `dafny verify` AND
`dafny audit` (assumption/no-bypass closure). `W3`: compiled Dafny->JS oracle +
per-step production correspondence + M1-M6 semantic mutant kills + comparator
controls. `W4`: canonical scoped OPD VTK gate + affected CQ exact-source
receipts + root ledger settlement.

## Operator handoff

Source qualification only, and only partly. **Not** evidence that any installed
extension passed live behaviour.
- `PRODUCTION_DELTA=NONE`
- `ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`
- `LIVE_QUALIFICATION=PENDING_OPERATOR`
- `EXACT_REOPEN_CONDITION=` W1-F2, W2 (verify+audit), W3 (oracle+mutants), W4 (canonical gate+CQ).
