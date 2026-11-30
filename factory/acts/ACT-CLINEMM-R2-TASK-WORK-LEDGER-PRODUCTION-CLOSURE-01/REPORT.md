# ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01

**Primary item:** `EPIC-CLINEMM-IECR/REC-06`
**Related:** REC-02, REC-05, REC-09, REC-10
**Authority:** LEDGER_AUTHORITATIVE
**Entry head:** `125b7649fce3d7d0b6cc02f8bc3f63b756b4fefd`
**Predecessor disposition:** `PARTIAL_TWL_IMPLEMENTATION`
**Primary purpose:** make the Task Work Ledger reachable from the REAL agent execution
loop and qualify that path executably.

---

## 1. What was actually wrong (reproduced before repair)

| ID | Defect | Where it lived |
|----|--------|----------------|
| A1 | A new task had no preallocated id, so `resolveTaskWorkLedgerAttachment` returned `null` and NO ledger could ever attach for a new task | `cline-session-factory.ts` |
| A2 | An initialized TWL session with missing/corrupt durable state returned `{attached:false, expected:true}` and the activation CONTINUED into session configuration with no ledger | `cline-session-factory.ts` |
| A3 | `!isTaskWorkLedgerEnabled()` short-circuited BEFORE any durable-state inspection, so turning the flag off silently handed a TWL task back to the legacy path | `cline-session-factory.ts` |
| A4 | `openTaskWorkLedgerBinding` checked the registry then awaited — two concurrent callers both opened a coordinator | `session-host.ts` |
| A5 | `SidecarTWLSnapshotStore` defaulted `writerId = "primary"`, so the single-writer guard compared a store with itself; two stores could interleave revisions | `snapshot-store.ts` |
| V1 | `contractForItem` fell back to `evidence_refs_resolve` whenever an item had no condition — attaching an unrelated existing file "verified" an undeclared obligation | `session-binding.ts` |
| V2 | `coordinator.verifyItem(itemId, contract)` accepted a CALLER-SUPPLIED contract and bound its verdict to the item's own condition identity | `coordinator.ts` |
| V3 | `defaultVerificationDeps()` stat'd any path the process could reach, so a model-proposed `exists:/etc/passwd` was an unrestricted filesystem capability | `host-verification.ts` |

W3 reconciliation additionally treated `durable.revision === previous.revision` as
"nothing landed" without comparing the snapshots, so a DIFFERENT durable state at the
same revision was silently adopted (revision equality alone is insufficient).

## 2. Repairs

* **A1** — `attachTaskWorkLedgerForStartedSession()` attaches at the AUTHORITATIVE
  identity boundary (`vscode-session-host.ts#prepareStartSessionInput`, after the
  runtime allocated `config.sessionId`, BEFORE the tool set is built). A new opted-in
  task reports `pending` so the predecessor R2 architecture is not attached alongside.
* **A2** — an initialized TWL task whose ledger cannot be loaded now THROWS; the
  activation never proceeds into autonomous execution without its ledger.
* **A3** — durable-TWL authority is inspected FIRST, independent of the flag.
* **A4** — acquisition is single-flight through an in-flight promise map.
* **A5** — per-instance writer token + `claim`/`release`, where claim is an `O_EXCL`
  lock file (real cross-process exclusion on one filesystem, reclaimed only when the
  recorded pid is dead on this host). `write` refuses an unclaimed session.
* **V1/V2** — `contractForItem` lives in the trusted verification seam, has no evidence
  fallback, and `verifyItem(itemId)` DERIVES the predicate from committed state. There
  is no caller-supplied contract.
* **V3** — `defaultVerificationDeps(allowedRoots)` refuses any path outside the
  workspace; containment is decided on resolved path segments, not string prefixes.
* **Reconciliation** — a durable snapshot at the committed revision must be the EXACT
  previously committed snapshot, otherwise it is conflicting durable state.
* **W4 tool** — bounded targeted `inspect` (identity/title/state/unresolved
  prerequisites/checkpoint/nextAction, capped), authoritative committed revision, and
  `expectedRevision` required on every mutation; stale proposals are refused, never
  rebased.
* **W5 rounds** — `turn-started` (the runtime's own `iteration`, i.e. its own chargeable
  round) is charged through `feedTaskWorkLedgerRuntimeRound`; the committed effect is
  returned to the caller and the projection is published. Because a round charge also
  advances the durable revision, proposals are checked against the ENGINEERING revision
  (a projection of committed history, not a second reducer), so a model can form a

## 3. Production-runtime witness (W1/W7)

`apps/vscode/src/sdk/__tests__/task-work-ledger.production-runtime.c24-c-bridge.test.ts`

The witness drives the REAL `AgentRuntime` (from `@cline/agents`) with REAL SDK tool
dispatch and the REAL production event subscription
(`subscribeCanonicalRuntimeEventsToShadow` → `feedTaskWorkLedgerRuntimeRound`). The ONLY
replaced boundary is the model transport (a deterministic scripted model).

Executed chain, observed in the passing run:

1. attach at the identity boundary → `restored=false`, revision 1
2. `inspect` → authoritative revision + bounded items
3. `propose_breakdown` → **committed through the compiled Elm kernel**
4. `select` → committed
5. five real `checkpoint` proposals → committed
6. **eighth chargeable round** (`SESSION-TWL-WITNESS:turn:8`) → `yield_to_parent`,
   quantum reset, item conserved in `in_progress`
7. continuation after expiry (`inspect` + re-`select`) — the loop keeps scheduling
   authority; the task is NOT terminated
8. authorized verification of both children against their own `exists:` conditions
9. host completion authority (`evaluateCompletion`) → `hold_parent_completion`,
   outstanding obligations conserved

Observed ledger after the run: `c1` and `c2` verified, `c1.chargedRoundIds` =
`turn:4 … turn:11` (exactly 8 real runtime round identities), `quantum.roundsUsed` = 1,
root `in_progress`, durable sidecar revision == committed revision, initialization
marker present.

## 4. Focused controls (all green)

| Control | Assertion |
|---|---|
| C1/C15 | no identity ⇒ no attachment; TWL-disabled sessions are byte-unchanged |
| C2 | initialized TWL task + lost snapshot ⇒ activation refused |
| C3 | three concurrent activations ⇒ ONE binding (no competing writers) |
| C4 | different durable snapshot at the same revision ⇒ reconciliation FAILS |
| C5–C7 | no fallback for missing conditions; predicate derived inside the seam; `/etc/passwd` and a prefix sibling refused |
| C8–C10 | stale proposals refused; duplicate round not charged twice; mis-targeted round refused |
| C12 | disposal + restore conserve items/checkpoint; restore is a suspension, `resume()` required |
| C13 | genuine semantic engineering task: verification truthfully `unavailable`, closed by an explicit recorded withdrawal that never claims `verified` |


## 5. Execution receipts

| # | Command | Exit | Result |
|---|---------|------|--------|
| 1 | `cd apps/vscode && bun run vitest run src/sdk/__tests__/task-work-ledger.elm01.test.ts src/sdk/__tests__/task-work-ledger.production-runtime.c24-c-bridge.test.ts` | 0 | **36 passed (2 files)** — 27 component + 9 production-runtime |
| 2 | `cd apps/vscode && bun x tsc --noEmit -p tsconfig.json` | 0 | no diagnostics |
| 3 | `cd apps/vscode && bun run lint` | 0 | biome: 3288 files, no errors; proto lint clean |
| 4 | `cd apps/vscode/elm/task-work-ledger && bun scripts/smoke-test.mjs vendor/task-work-ledger.js` | 0 | **9/9 PASS** against the current stateless port envelope; effects `persist_snapshot → persist_snapshot → persist_snapshot → no_effect → persist_snapshot → yield_to_parent → hold_parent_completion` |
| 5 | `cd apps/vscode && bun run vitest run --config vitest.config.c2-4-c-bridge.ts src/sdk/__tests__/autonomous-execution-recovery-r2.production-reachability02.c24-c-bridge.test.ts src/sdk/__tests__/autonomous-execution-recovery.production-reachability01.c24-c-bridge.test.ts` | 1 | 12/13 pass. `Q8` fails — **pre-existing** (verified identical failure at `HEAD` with the working tree stashed) |
| 6 | `cd apps/vscode && bun run vitest run src/sdk/cline-session-factory.test.ts` | 1 | 46 failures `createHostExecutionProgressClassifier is not a function` — **pre-existing** (verified identical at `HEAD`). The failing line is in an untouched R1 block |

### Elm-native tests — NOT_EXECUTED

`tests/TaskWorkLedgerTest.elm` was **not** executed natively.

* **Exact missing prerequisite:** an `elm-test` runner executable. Only the pinned
  `elm` 0.19.2 compiler is vendored
  (`apps/vscode/elm/completion-authority/vendor/elm`); `elm-test` is not installed and
  its package dependency set requires the Elm package registry, which is unreachable
  here.
* The Elm invariants are exercised **through the compiled kernel** (receipt 1), which is
  NOT promoted to an Elm-native result.

## 6. Source digests

| Path | SHA-256 | Bytes |
|---|---|---|
| `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` | `07f08632a9ed206b965c77063c3d3fea5b004ecfd72df8b4312756d84f7e73c0` | 170414 |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.production-runtime.c24-c-bridge.test.ts` | `c19192c41b861a31202e2562c832cd68c4c0fc462c028af025e55e47a3f57507` | 23914 |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.elm01.test.ts` | `328b8cf00f09883a69a4e5ca791648ce704ff5f99050b92dbec0273a5714820f` | 29988 |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `12c5443a08452a24bce9ff64cd9b34c08e30eb5728ec6bba5ecca0780456066b` | 24733 |
| `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` | `cd4f4275410b2c1b6dd04d01609a63195dc63d55036fb5a2c91cfe183a398cb2` | 20141 |
| `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts` | `c219170d991e1bbc84c43bd5727cbe56a4e1b9623160817b67df03f986314af2` | 13766 |
| `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` | `3d37bb9de58e0e6e8ea22ca8a0636929f164d5ae4fcdfb4bad6702ce014ed5c4` | 9692 |
| `apps/vscode/src/sdk/task-work-ledger/session-binding.ts` | `9384664eb3b823dac537c382f2f075ec7f6d81781821249d178a4061bb74d90c` | 6468 |
| `apps/vscode/elm/task-work-ledger/scripts/smoke-test.mjs` | `479ffd171784e7b5e621fdfcbb7054125a1de06e579e070d9a5e69f00b5ab9dd` | 5281 |

These are the digests of the files as committed (the repository's pre-commit
`biome check --write` reformatted four of them; the suites were re-run afterwards and
remain 36/36). Tested source HEAD: `eaf8b9ef8f11f3fedbef3b89d763e94b1df8d345`.

Elm sources (`Codec.elm`, `Domain.elm`, `Main.elm`, `Transition.elm`, `elm.json`) are
UNCHANGED; their `.sha256` sidecars were re-verified as still matching, so no digest
refresh was required.

## 7. Module size policy

Effective (non-blank, non-comment) line counts, all under the 500-line policy:
`session-host.ts` 478, `coordinator.ts` 389, `snapshot-store.ts` 261,
`host-verification.ts` 162.

## 8. Known limits (not claimed)

* Provider-side rendered-token equality, cache residency and latency for the appended
  ledger suffix remain **unqualified** until live observation. The wire-boundary
  guarantee (`applyLedgerSuffix` preserves the cached prefix byte-exactly) is covered by
  the component suite (T21).
* Live model effectiveness and measured cache improvement are subsequent dogfood
  observations, not source-readiness prerequisites.
* Single-writer authority is real across PROCESSES on one filesystem (`O_EXCL`) and
  within one process; cross-host exclusivity is NOT claimed.
* Power-loss durability is bounded by the sidecar's `fsync` + atomic `rename`
  contract; nothing stronger is claimed.

## 9. Disposition

`TASK_WORK_LEDGER_ELM_READY_FOR_DOGFOOD`

The production-runtime witness exists, executes the real runtime / tool-dispatch /
kernel / persistence seams, and passes. `REC-02/05/06/09/10` remain **pending**; this
ACT closes the production-integration gap, not full acceptance.

  non-stale proposal while round accounting stays authoritative.
