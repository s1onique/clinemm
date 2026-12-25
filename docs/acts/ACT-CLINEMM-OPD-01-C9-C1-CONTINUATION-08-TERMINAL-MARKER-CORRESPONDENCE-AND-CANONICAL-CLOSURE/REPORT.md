# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-08-TERMINAL-MARKER-CORRESPONDENCE-AND-CANONICAL-CLOSURE

2026-12-25 | EXECUTE | remaining qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2 (trustworthy partial)**
`OPD01_C9_C1_CONTINUATION08_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This partial lands W0 custody, the fresh W2 toolchain verification and a new
**executable compiled oracle** (C8 harness) that CONSERVES the 26 accepted C7
rows and ADDS the FIRST F6 expected rows drawn from the verified composed
transition. The real-seam OBSERVED-vs-EXPECTED F6 marker comparison, the
remaining F3-F5/F1 rows, the P1 publication-authority correction, the W3c
semantic mutants M1-M6 + comparator controls + exact restore, the W4 canonical
scoped VTK receipt, the affected CQ renewal, targeted lint and the fresh short
host gates are NOT executed here. This does NOT claim D1.

## 1. W0 -- Custody (observed)

- ROOT `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
  origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- ENTRY_HEAD = `71e9812c2d3dab3f9d762059ef180325d17db699`
- ENTRY_TREE = `2550360eb13a9f51e83594f508f0348a26cd8fe1`
- `git status --porcelain` EMPTY at entry; no active Git operation. stash
  `SEP01-baseline-vscode` and foreign worktrees preserved. No reset/rebase/
  cherry-pick.
- Frozen C7 manifest SHA256SUMS verified 5/5 OK.
- Frozen runtime closure bytes re-observed EXACT: `SdkController.ts`
  `93eb2095...`, `sdk-session-event-coordinator.ts` `33b276c0...`,
  `sdk-task-start-coordinator.ts` `8b051b1d...`, C3 F2 test `e1ee786e...`,
  `vitest.config.opd01c9c1c3.ts` `c4f1bdf4...`.
- Frozen C7 participants byte-identical: model `ac31f68d...`, harness
  `d4b56589...`, generator `79f38943...`, fixture `81a01a78...`, config
  `56e30d05...`, test `4b6210a4...` (actual path
  `apps/vscode/src/sdk/__tests__/opd01c9c1c7.w3b-production-correspondence.test.ts`).
- Toolchain (pinned nix): dafny 4.11.0, z3 4.16.0, node v22.22.3 via
  `nix develop path:./tools/formal-verification` with `XDG_CACHE_HOME=/tmp/opd08-xdg`.

## 2. W3b -- F6 first: the compiled expected-rows oracle (ACTUAL)

### 2.1 Critical source distinction preserved

Two different private coordinator markers kept strictly separate (never
substituted): `deferredContinuation` (Q5) `{sessionId, taskId, epoch,
deferredAt, interrupted, interruptionOccurrence?, ownerGeneration}` -- deposit
at `sdk-session-event-coordinator.ts:7901`; reevaluated by
`reevaluateDeferredContinuation():2312`; vs `deferredCompletionBarrier` (BCB,
NO generation/occurrence fields). Only the Q5 marker was modelled.

### 2.2 New qualification-only versioned successor

`tools/formal-verification/verification/opd01c9c1c8.harness.dfy` (NEW). It
`include`s the frozen C7 model BYTE-EXACT (which includes C6/C5/C4/C8/C3), so
the compiled oracle executes the SAME verified composed relation. It CONSERVES
the 26 accepted S0-S8/F2 rows unchanged (`EmitRow`) and ADDS 13 F6 rows
(`EmitRowF6`, same schema plus `markerInterrupted`/`markerGen`/`markerOcc`)
produced ONLY through the existing verified `IDeposit5`/`IRelease5` case inputs
of `ComposedStep7`. No model change; no new transition; no weakened invariant;
no fabricated deposit.

### 2.3 Observed compiled-oracle result (ACTUAL)

Compiled to gate-owned scratch `/tmp/opd08-scratch/opd01c9c1c8.js` sha256
`8eed5961f145faa03eaaf514c0c456442c5167aa4362ca529b2ba26047fad3de`; run with
`NODE_PATH=<repo>/node_modules/.bun/node_modules` (bignumber.js) ->
`RUN_EXIT=0`, **39 rows** = 26 conserved + 13 F6.

| Row | Observed marker/phase (compiled verified model) |
| --- | --- |
| `F6_3_DEPOSIT_INTERRUPTED` | marker present, `interrupted=true`, `gen=2`, `occ=1`, phase Streaming, eff 0 |
| `F6_4_RETAIN_BLOCKER` | identical marker retained (blocker outstanding) |
| `F6_5_RELEASE_INTERRUPTED_RESUMABLE` | phase Resumable, eff 1, marker cleared |
| `F6_6_DUPLICATE_RELEASE_NOOP` | no re-settlement (eff stays 1) |
| `F6_7_DEPOSIT_ORDINARY` | marker present, `interrupted=false`, `occ=0` |
| `F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP` | phase AwaitingFollowup (c8phase Streaming), eff 1 |
| `F6_9..F6_11` obsolete marker (gen2 vs gen3 after supersede) | DISCARD, no publication, eff 0 |
| `F6_12_SCOPE_INVALID_RETAIN` | invalid scope RETAINED by frozen model |

### 2.4 Fresh W2 results (ACTUAL, this session)

- `dafny verify` C7 model -> **5 verified, 0 errors**
- `dafny verify` C7 harness -> **5 verified, 0 errors**
- `dafny verify` C8 harness -> **8 verified, 0 errors**
- `dafny audit` C7 model -> **0 findings**; C8 harness -> **0 findings**
- include closure (8 `.dfy`): C3-C3 `f0cda86b...`, C3-C8 `f3eee91e...`,
  C9-C1 `476ea1da...`, C4 `07e5256c...`, C5 `51743c59...`, C6 `5b499505...`,
  C7 model `ac31f68d...`, C8 harness `22ee91b2...`

Evidence in `evidence/`: `c8-verify-c7model.log`, `c8-verify-c7harness.log`,
`c8-audit-model.log`, `c8-audit-harness.log`, `c8-build.log`, `c8-rows.log`,
`c8-build-receipt.json`.

## 3. NOT executed (D2 reopen)

- Real-seam F6 OBSERVED-vs-EXPECTED comparator (only EXPECTED side exists here).
- F3, F4, F5, F1/R1 rows and the P1 publication-authority correction.
- W3c semantic mutants M1-M6 + inherited mutants + comparator controls + exact
  restore.
- W4 canonical scoped `opd01-canonical-adversarial-gate` VTK receipt + affected
  CQ renewal.
- targeted lint, `git diff --check`, fresh repository-hygiene and
  extension-typecheck on the committed subject.
- exact-subject ledger settlement (root NOT attested; D1 not claimed).

## 4. Exact reopen condition

1. Add a real-seam comparator observing the actual `deferredContinuation` marker
   (read-only accessor as in
   `opd01c3c8.terminal-admission-atomicity.test.ts#deferredMarker`) for each F6
   row; run GREEN against the compiled C8 fixture.
2. Add F3-F5/F1 rows + the P1 writer/occurrence publication classifier.
3. Run W3c mutants/controls/restore; run
   `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`;
   renew affected CQ; run lint / `git diff --check` / repository-hygiene /
   extension-typecheck on the committed subject; settle the ledger.

## 4b. Short host gates (partial; observed on the committed subject)

Exit 0 observed (evidence in `evidence/`):
- `bun factory/scripts/check-repository-hygiene.ts` -> exit 0
  ("repository-root hygiene gate PASS: 27453 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths") -> `evidence/c8-repository-hygiene.log`
- `cd apps/vscode && bunx tsc --noEmit` -> exit 0 (no diagnostics) ->
  `evidence/c8-extension-typecheck.log`

Fresh reruns on the FINAL committed subject remain required for D1.

## 5. Dispositions

- PRODUCTION_DELTA=NONE (only a new `.dfy` qualification harness + evidence).
- ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
- LIVE_QUALIFICATION=PENDING_OPERATOR
- TERMINAL_DISPOSITION=D2 (partial; not D1; no root attestation; no qualified
  handoff authorized).
