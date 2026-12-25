# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07-REMAINING-PRODUCTION-CORRESPONDENCE-AND-CANONICAL-CLOSURE

2026-12-25 | EXECUTE | remaining qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2 (partial milestone)**
`OPD01_C9_C1_CONTINUATION07_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This PARTIAL milestone lands the W0 custody, the **FIRST missing F2
production-comparison row** (the C3 T1d real-seam discriminator) through an
EXTENDED compiled oracle, the **three bounded P1 comparator corrections**, and
a fresh W2 `dafny verify` AND `dafny audit` of the C7 successor closure.

NOT executed: the remaining F1/R1 (reinit/queued-successor) rows, F3-F6
rows (incl. actual F6 marker observation), the W3c semantic mutants M1-M6 and
the comparator corruption controls with exact restore, the W4 canonical scoped
`opd01-canonical-adversarial-gate` invocation, affected CQ renewal, targeted
lint and the fresh short host gates. It does NOT claim D1.

## 1. W0 -- Custody (observed)

- ROOT `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
  origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- ENTRY_HEAD = `89d930eca99731158473b73b61c47c4782fd2c8c`
- ENTRY_TREE = `c257d4d86e9fe3bf44d15b25e746c7f28d53670f`
- `git status --porcelain` EMPTY at entry (0 lines); no active Git operation
  (no `*.lock`); stash `SEP01-baseline-vscode` and the foreign worktrees
  preserved. No reset / rebase / cherry-pick.
- Frozen C6 participants re-observed and MATCHING the brief (6/6): C6 test
  `898e6d21...` (actual path `apps/vscode/src/sdk/__tests__/`, not
  `src/sdk/tests/` -- the same correction C5/C6 recorded), C6 vitest config
  `d47c0232...`, C6 model `5b499505...`, C6 generator `e7a5d2ab...`, C6
  harness `fc5646c4...`, C6 fixture `12db91c1...`.
- Frozen runtime identities re-observed at the END of the run and UNCHANGED:
  `SdkController.ts` `93eb2095...`, `sdk-session-event-coordinator.ts`
  `33b276c0...`, `sdk-task-start-coordinator.ts` `8b051b1d...`, C3 F2 test
  `e1ee786e...`, `vitest.config.opd01c9c1c3.ts` `c4f1bdf4...`.
- Toolchain: dafny 4.11.0, z3 4.16.0, node v22.22.3 via
  `nix develop path:./tools/formal-verification` with `XDG_CACHE_HOME`
  redirected to a writable `/tmp` scratch (the default `~/.cache/nix` fetcher
  cache is read-only on this host).

## 2. W3b step 1 -- the FIRST missing F2 production-comparison row

### 2.1 What changed (qualification only, versioned; frozen bytes preserved)

Six NEW qualification successors; the frozen C5/C6 model, harness, generator,
fixture, comparator and config are untouched (byte identity re-verified).

| File | Role |
| --- | --- |
| `tools/formal-verification/verification/opd01c9c1c7.composed-owner-lifecycle.dfy` | C7 case-input successor; includes the C6 model BYTE-EXACT; adds ONLY `IMissingIdentity7` (an arrival with NO run identity) + the DERIVED no-op lemmas |
| `tools/formal-verification/verification/opd01c9c1c7.harness.dfy` | C7 compiled oracle; `Main` = the accepted S0-S8 rows CONSERVED + 17 F2 scenario rows executed through the verified composed transition |
| `tools/formal-verification/verification/opd01c9c1c7.expected-rows.gen.ts` | STRICT generator (P1-1 complete receipt + include closure, P1-2 required roster/order, P1-3 derived count) |
| `tools/formal-verification/verification/opd01c9c1c7.w3b.expected-rows.json` | derived fixture (26 compared rows) |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c7.w3b-production-correspondence.test.ts` | real-seam comparator with the three P1 corrections |
| `apps/vscode/vitest.config.opd01c9c1c7.ts` | route config (all C5/C6 predecessors stay in the include set) |

### 2.2 The F2 roster (executed; REAL_PRODUCTION_SEAM + one labelled adversarial step)

The C3 T1d real-seam trace was REUSED (no new transport recon): a fresh
`Controller` is driven through `initTask` (trusted activation), the REAL
`AgentRuntime` + `RuntimeEventAdapter` producer through the registered
`onSessionEvent` callback, `reinitExistingTaskFromId`, and the authentic
captured producer event objects.

| Row | Real seam step | Observed = expected |
| --- | --- | --- |
| `F2_0_FRESH` | fresh coordinator | Idle, gen 0, eff 0 |
| `F2_1_A_ACTIVATION` | `initTask` trusted activation | Streaming, pending, gen 1 |
| `F2_2_A_BIND` | A's authentic `iteration_start` | owner 1, gen 2 |
| `F2_3_A_TERMINAL` | A's stagnation terminal | Resumable, eff 1 |
| `F2_4_B_ACTIVATION` | `reinitExistingTaskFromId` | pending, gen 3, displaced 1 |
| `F2_5_B_BIND` / `F2_6_B_TERMINAL` | B binds / settles | owner 2, gen 4 / Resumable, eff 2 |
| `F2_7_C_ACTIVATION` | reinit -> C pending | pending, gen 5, displaced 2 |
| `F2_8_OLDER_A_REPLAY_BINDS` | RAW older NON-displaced A replay (**ADVERSARIAL_SYNTHETIC**) | owner 1, gen 6 -- accepted counterexample, NOT a P0 |
| `F2_9_REACTIVATION` | explicit trusted reactivation | pending, gen 7, displaced 1 |
| `F2_10_DISPLACED_A_REPLAY_REJECTED` | A now displaced | strict no-op (gen 7) |
| `F2_11_MISSING_IDENTITY_REJECTED` | arrival with NO run id | strict no-op (gen 7) |
| `F2_12_C_BIND` / `F2_13_C_TERMINAL` | genuine C binds / settles | owner 3, gen 8 / Resumable, eff 3 |
| `F2_14_SAME_RUN_REPEAT` | C's start re-delivered | conserved (gen 8) |
| `F2_15_STALE_A_TERMINAL` / `F2_16_STALE_B_TERMINAL` | stale foreign terminals | rejected, conserved |

### 2.3 The three bounded P1 corrections (landed inline with the rows)

- **P1-1 complete receipt.** The C7 generator REQUIRES a COMPLETE build receipt
  (model / harness / compiled artifact / FULL transitive include closure (8
  `.dfy` files) / dafny+z3+node versions / build argv / exit / verify+audit
  counts) and enforces it against on-disk bytes before execution; a missing,
  incomplete or stale receipt FAILS. The comparator re-verifies the whole
  receipt + closure, re-parses the recorded RAW stdout and REQUIRES it to equal
  the consumed rows.
- **P1-2 required order and roster.** The frozen `REQUIRED_ROSTER` (26 ids, in
  order) is enforced one-to-one in both directions and in order, duplicates are
  detected BEFORE insertion, and the comparison count is DERIVED from the
  executed loop (observed `COMPARED_ROWS=26`).
- **P1-3 publication authority.** Each committed publication is recorded WITH
  its committed WRITER, exact boundary SEQ, pause REASON and source OCCURRENCE;
  the settlement authority set includes `error`; legitimate CONTROL writes are
  classified SEPARATELY from applied terminal settlement; the count carries
  MULTIPLICITY and the distinct-occurrence measure is retained as a separately
  named diagnostic. Observed: S trace 2 terminal settlements (writer
  `session-event-turn-complete-interrupted-resumable`, cause
  `execution_stagnation_exhausted`, distinct occurrences 2); F2 trace 3 terminal
  settlements (distinct occurrences 3); CONTROL writes
  (`controller-epoch-transition-reseed` idle, `task-start-init-task` /
  `task-start-reinit-existing-task` streaming) classified separately.

## 3. Observed W2/W3b results (ACTUAL)

- `dafny verify` C7 model -> **5 verified, 0 errors**
- `dafny verify` C7 harness -> **5 verified, 0 errors**
- `dafny audit` C7 model -> **0 findings**; harness -> **0 findings**
- `dafny build --target:js` in scratch -> `/tmp/opd07-scratch/opd01c9c1c7.js`
  sha256 `ace3287e56d1857caca33c890ef10c1f6e82ae4aea3e0c64bbcbac89de0de692`
  (gate-owned scratch only; NOT committed, not treated as durable qualification)
- compiled oracle run -> `RUN_EXIT=0`, 26 rows (S0-S8 + F2_0..F2_16)
- real-seam comparator -> `OPD01C9C1C7_IDENTITY_PROBLEMS=[]`,
  `OPD01C9C1C7_ROSTER_PROBLEMS=[]`, `OPD01C9C1C7_W3B_MISMATCHES=[]`,
  `OPD01C9C1C7_COMPARED_ROWS=26`, **1 passed**
- `bunx tsc --noEmit` -> **zero** `opd01c9c1c7` diagnostics
- `git diff --check` -> clean

## 4. Evidence in this directory

- `evidence/w2-verify.log` -- fresh dafny verify of the C7 model AND harness
- `evidence/w2-audit.log` -- fresh dafny audit of both (0 findings)
- `evidence/w3b-compiled-oracle.log` -- compiled oracle raw rows + `RUN_EXIT=0`
- `evidence/c7-build-receipt.json` -- the COMPLETE receipt the generator/comparator enforce

## 5. What remains (D2 exact reopen condition)

1. **W3b step 2** -- F1/R1 reinit + queued-successor rows (real
   `PendingPromptsController` producer via the registered subscription, reinit
   alone no runtime start, hook+streaming before dispatch) and the F3-F6 rows
   (rejected terminal translation occurrence, real terminal phase authority,
   stateful A->B->C duplicate effective vs raw, and the ACTUAL F6 marker
   observation through the incumbent `deferredCompletionBarrier` read accessor
   with real deposit/barrier/release), extending the SAME C7 compiled oracle +
   comparator roster.
2. **W3c** -- semantic mutants M1-M6 (+ M6a/b/c subvariants) and the inherited
   canonical mutants, killed by target-invoked semantic VC or executable
   mismatch, plus the comparator corruption/roster/stale controls, with exact
   byte restore and restored GREEN.
3. **W4** -- registration of the C7 closure in the incumbent canonical route
   (`tools/formal-verification/gate/kernels.ts` OPD_TARGET,
   `opd01c5.formal-verify.ts`, `opd01c5.witness.roster.ts`,
   `opd01c5.source-admission.ts`, the C5-C5 manifest), the scoped
   `opd01-canonical-adversarial-gate` invocation, affected CQ exact renewal,
   targeted lint, and the fresh host gates (repository-hygiene,
   extension-typecheck) on the committed subject; then ledger settlement.
4. The FINAL oracle must be regenerated in GATE-OWNED scratch (this milestone's
   artifact lived in `/tmp/opd07-scratch` and is deliberately not committed).

PRODUCTION_DELTA=NONE. ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED.
LIVE_QUALIFICATION=PENDING_OPERATOR.
