# ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — RESULTS

**PRIMARY_DISPOSITION:** `TWL_DEPENDENCY_SETTLEMENT_RECOVERY_SOURCE_QUALIFIED`
**HISTORICAL_CAUSALITY:** `HISTORICAL_CAUSE_UNPROVEN`
**LIVE_QUALIFICATION:** `NOT_EXECUTED`

> **CORRECTION-01**: the delivered witnesses are KERNEL RECEIPT-CONSUMPTION
> witnesses (their verdict was supplied by the test). The AUTHORITATIVE host
> derivation is now qualified separately at the real model-facing
> `request_verification` operation, where the verdict is derived by the host and
> never supplied. Two decomposed-parent guidance defects were corrected, the V30
> witness was completed with the exact outstanding-count / root-disposition /
> completion-evaluation / terminal-status assertions and reclassified as
> SCRIPTED PRODUCTION-SEAM SETTLEMENT REACHABILITY. See REPORT.md section 1.5
> and `evidence/qualification.md` section 1.1.

---

## 1. Executable gates

### 1.1 Focused incident RED/GREEN witnesses

```
$ cd apps/vscode && bun x vitest run --config vitest.config.ts \
    src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts \
    src/sdk/__tests__/task-work-ledger.decomposed-parent-guidance01.production-seam.test.ts \
    src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.conservation.test.ts \
    src/sdk/__tests__/task-work-ledger.active-objective-delivery.test.ts \
    src/sdk/__tests__/twl-live-request-delivery.discriminator01.test.ts

 ✓ task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts (7 tests)
 ✓ task-work-ledger.decomposed-parent-guidance01.production-seam.test.ts (2 tests)
 ✓ task-work-ledger.dependency-settlement-recovery01.conservation.test.ts (10 tests)
 ✓ task-work-ledger.active-objective-delivery.test.ts (23 tests)
 ✓ twl-live-request-delivery.discriminator01.test.ts (10 tests)

 Test Files  5 passed (5)
      Tests  52 passed (52)
```

### 1.2 Repair necessity — the ablation

The `decomposed-parent` branch was ablated (routed back to the generic focus
line only) and the decisive witness failed again:

```
 × the instruction for a DECOMPOSED parent states it is still outstanding and
   names request_verification as its settlement
 ✓ CONTROL: the same instruction does not tell an UNDECOMPOSED root to settle itself
 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
```

The repair was restored from backup and the witness returned to green
(`Tests  2 passed (2)`).

### 1.3 Elm-native witness

```
$ apps/vscode/elm/completion-authority/vendor/elm make \
      tests/DependencySettlementRecovery01Test.elm --output=/dev/null
Compiling ... Compiling (1) Success! Compiled 1 module.
```

`elm-test` is **not installed** in this environment, so the Elm-native suite
is compiled but not executed. The executed witness is the TypeScript
production-seam suite, which drives the same compiled kernel through the
production bridge.

---

## 2. Canonical source qualification gates

| Gate | Command | Result |
|---|---|---|
| Host TypeScript | `bunx tsc --noEmit` (apps/vscode) | **PASS** — exit 0, zero diagnostics |
| Compatibility TypeScript | `bunx tsc --project tsconfig.vscode-compat.json --noEmit` | **PASS** — clean |
| Webview TypeScript | `cd webview-ui && bunx tsc --noEmit` | **PASS** — clean |
| Canonical lint | `biome lint --diagnostic-level=error` over all 4 changed/added files | **PASS** — zero errors |
| Elm policy kernels | `bun scripts/check-elm-policy-kernels.ts` | **PASS** — "OK (6 kernels present and hash-verified)" |
| Generated-source preparation | `bun run protos`, `bun run sync-parser-helper` | **NOT REQUIRED** — no proto or generated source was touched |

ACT-owned diagnostics ended at **zero**. Three ACT-owned type errors and one
ACT-owned lint error were found by these gates and fixed (the type imports
`TWLSnapshotJson`/`TWLWorkItemJson` come from `elm-bridge`, not `contracts`;
an implicit-`any` filter callback; a stale-revision witness that used a
non-existent `selectItem` overload, replaced with the real stale-
acknowledgement path; and an unused import).

### 2.1 Known unrelated baseline failure — distinguished, not hidden

`task-work-ledger.elm01.test.ts > "D2/W8-4 a failed persistence does not poison
the next transition, and a successful retry preserves state"` fails with
`expected 'committed' to be 'commit_failed'`.

**Proven pre-existing**: the ACT's changes were stashed (`git stash push -u`)
and the suite re-run at the **pristine entry state**, where the same test
fails identically (`Tests  1 failed | 26 passed (27)`). The stash was then
popped with all ACT changes restored intact. Its fixture (`memoryStore`) does
not touch the instruction composer.

### 2.2 Gates deliberately not executed

- **CPB and execution-stagnation suites (the V25 contract)** — the repair
  touches only the instruction composer; no CPB, stagnation or allocation
  policy file was modified, so reopening qualified unrelated behaviour was not
  warranted. **This contract remains `NOT_EXECUTED`.** No runtime CPB/resume
  witness was executed by this ACT or by CORRECTION-01.
- **Live / paid-model qualification** — operator-owned, explicitly out of
  scope for this ACT. **Remains `NOT_EXECUTED`.**

### 2.3 CORRECTION-01 baseline comparison against the delivered HEAD

The full `src/sdk/__tests__/` scope was run twice: once with CORRECTION-01
applied, once with the changes stashed (i.e. at the delivered HEAD).

| Run | Test files | Tests |
| --- | --- | --- |
| With CORRECTION-01 | 86 failed, 487 passed, 6 skipped (579) | 172 failed, 4918 passed, 43 skipped (5133) |
| At the delivered HEAD | 87 failed, 484 passed, 6 skipped (577) | 175 failed, 4905 passed, 43 skipped (5123) |

CORRECTION-01 therefore introduces **NO new failing suite** and REDUCES the
failure count by 3. The ~172-175 failures are pre-existing at the delivered
HEAD and lie outside this ACT's boundary (myc-prime, natural-exit,
premature-handoff, runtime-evidence, evaluator-identity, telemetry and
comparable unrelated tracks). No pre-existing failure was masked.

The Elm kernel suite has **one** failure, `R6 a verified replacement does not
settle the original obligation`. It is **proven pre-existing**: the same test
fails identically at the delivered HEAD (33 passed / 1 failed in both runs).

The separately reported pre-existing unrelated persistence failure
(`task-work-ledger.elm01.test.ts > D2/W8-4 a failed persistence does not poison
the next transition`) is preserved unchanged.

---

## 3. Repository identity

Recorded at delivery:

```text
ENTRY_HEAD:      d49b9f6c0c962f318362f2cd9b3b5e433e09f402
ENTRY_TREE:      7c7a50dea48b1c288f303a4455e6f9bd918f80ce
BRANCH:          main
REMOTES:         origin git@github.com:s1onique/clinemm.git (fetch + push)
WORKING_TREE_STATUS (at entry): clean; no HALT_UNEXPECTED_TRACKED_DIRT
STASH INVENTORY (at entry): empty — nothing popped, modified or deleted
```

The delivery commit identity is recorded in the handoff report; the tree
qualified by the gates above is the tree carrying exactly the production
change and the witnesses described in §4.

---

## 4. Changed files

### Production (exactly one)

| File | Change |
|---|---|
| `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` | +47 lines: the new `DECOMPOSED_PARENT_SETTLEMENT` statement and the `decomposed-parent` branch of the instruction composer |

### Tests (new)

| File | Purpose |
|---|---|
| `apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts` | R1/R2/R3/R1-artifact/R4/R6 against the real compiled kernel through the production bridge, coordinator, host verification and durable sidecar |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.decomposed-parent-guidance01.production-seam.test.ts` | the causal RED (decomposed-parent guidance) plus the negative control (undecomposed root) against the real instruction renderer |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.conservation.test.ts` | the V-matrix: V01-V05, V06-V09, V12, V16-V17, V19, V21-V24, V29, V30 |
| `apps/vscode/elm/task-work-ledger/tests/DependencySettlementRecovery01Test.elm` | Elm-native witnesses driving the real `Transition.apply` |

### Documentation

| File | Purpose |
|---|---|
| `docs/acts/ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01/REPORT.md` | this ACT's report |
| `docs/acts/ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01/RESULTS.md` | this file |
| `docs/acts/ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01/evidence/reproduction-and-causality.md` | reconnaissance, the reproduction, and the causal statement |
| `docs/acts/ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01/evidence/qualification.md` | the qualification matrix and gate results |

The incident archive is **not** committed; its identity is preserved by its
SHA-256 (`84f7ec1f2f2391d7305857393f88815a49f7367cb0a89e0c2d57f7b56ba70704`)
and by the per-file evidence references in the evidence artifact. No ROZ
operational data or secret is committed.

---

## 5. Remaining P0 and non-blocking residue

**REMAINING_P0:** none established by this ACT.

**NONBLOCKING_RESIDUE:**

1. The Elm-native witness suite is compiled but not executed in this
   environment (`elm-test` unavailable). The same kernel is executed through
   the TypeScript production-seam suite, so the semantics are covered; only the
   native runner is missing.
2. `task-work-ledger.elm01.test.ts > D2/W8-4` fails at the pristine entry
   state — pre-existing, unrelated, and left untouched.
3. A guidance statement cannot make a model follow it. The repair removes the
   omission that left no lawful route visible; the model's operation choice
   remains its own.
