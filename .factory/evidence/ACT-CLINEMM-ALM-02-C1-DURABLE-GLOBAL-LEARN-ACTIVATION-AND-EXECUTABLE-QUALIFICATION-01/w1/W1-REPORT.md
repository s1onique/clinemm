# ALM-02-C1 W1 — durable global Learn preference (real StateManager + ClineFileStorage)

Status: W1 implementation and real-seam qualification DONE; W2–W5 NOT STARTED.

## Entry

* ENTRY_HEAD: `5e0d8eeab781faea8c5d8c51c8d26168004f7850` (tree `e62e19bd6f4315ef119731b9d65256caacd5fb90`), branch `main`, clean tracked tree.
* Predecessor ALM-02 seal digest: `c2114fdba0e0c461a00c0cc669e124ccb87a6e63a04a6b1cec770737ae17241b` (verified by `shasum -a 256`; observed `c2114fdb…ae17241b`).
* Verification pack predicates confirmed present: `repository-hygiene`, `extension-typecheck` (`apps/vscode/src/sdk/task-work-ledger/verification-packs/clinemm.verification-pack.json`, `LOCAL_ENGINEERING_CHECK`). Host receipts NOT yet obtained.

## P0-A — reproduced on unchanged ALM-02 code (RED)

New witness `apps/vscode/src/sdk/__tests__/alm02c1.w1.durable-preference.test.ts` drives the REAL
`updateSettings` ingress → REAL `StateManager` → REAL `ClineFileStorage` over an isolated fixture dir
(`createStorageContext({clineDir})`); only `globalStateBackingStore.setBatch` is instrumented
(hold/fail/release with deterministic barriers, no sleeps). Fixture bytes are read from disk independently.

Baseline run (job `cmd_my9d5fp8p0mfbd2b`): 5 tests, 4 failed, 1 passed.

* D01 delayed ON — FAILED: `updateSettings` resolved success and the live store reported `isGlobalLearnEnabled()===true` while the backing write was still held and `globalState.json` had no `clinemmApprovalLearningEnabled: true`.
* D02 failed ON from durably OFF — FAILED: no error surfaced (`threw=false`), live store enabled; the failed intent stayed pending in `StateManager.pendingGlobalState` and a later flush persisted ON to disk.
* D03 OFF while active — FAILED: a failed OFF write resolved as success (no NOT_PERSISTED), durable bytes stayed `true` with no honest failure.
* D04 ordered ON/OFF/ON held writes — FAILED: all three transactions acknowledged (`acks=[1,2,3]`) while writes were held.
* D05 absent/malformed defaults OFF; durably ON preserved without task-specific grant — PASSED (conserved).

Root cause (source-established): `updateSettings.ts:342-346` called `setGlobalState` (cache + 500 ms debounced write) then `await applyGlobalApprovalLearningPreference(enabled)`, which read the CACHE and mirrored it into the live store; and `StateManager.persistGlobalStateBatch` discarded the thenable returned by `globalStateBackingStore.setBatch`, so `flushPendingState()` was not a durability boundary.

## Causal repair (minimal, in-scope)

1. `apps/vscode/src/core/controller/state/updateSettings.ts` Learn branch:
   * record `previous` (last acknowledged value);
   * DISABLE revokes effective Learn immediately (`applyGlobalApprovalLearningPreference?.(false)`) before any await;
   * commit through `await flushPendingState?.()`; on failure reconcile the cache to `previous` (re-flush best-effort) and RETHROW (honest failure, retryable);
   * acknowledge/effect ON only after the durable commit succeeded.
2. `apps/vscode/src/core/storage/StateManager.ts` `persistGlobalStateBatch`: `await this.storage.globalStateBackingStore.setBatch(regularEntries)` (behaviour-identical for synchronous ClineFileStorage; makes flush a real durability boundary).

Post-repair digests: `updateSettings.ts` = `d353bcdc2a04594d6c5de9ad6d1af93a8bb8ef8d90e353e8ddeef441945237e4`;
`StateManager.ts` = `6fbc8c1c8d08d733da52686c0b840e95079fb1944347ed5a417ed5c6d3bf0963`.

## GREEN

* W1 suite (job `cmd_my9d62nij4l9an7d`): 5/5 passed.
* Predecessor ALM-02 focused + incumbent `updateSettings` (job `cmd_my9d6cbxmogpt9yf`): 46/46 passed
  (alm02.w1.global-learn 3, w1.host-binding 4, w1.persistence 6, w2.panel 17, updateSettings.test 16).

## One-site necessity ablations (each restored byte-identically)

| Ablation | Intended RED observed | Job |
|---|---|---|
| 1. ordering/acknowledgment guard removed (incumbent sequence restored) | D01–D04 FAILED, D05 passed | `cmd_my9d6seuggv7slp5` |
| 2. failed-write reconciliation removed | D02 FAILED only (stale pending ON flushed) | `cmd_my9d79j3ggukj6fe` |
| 3. `await` on backing write discarded | D01 and D04 FAILED | `cmd_my9d7mxeiwksibar` |

After each ablation the repaired bytes were restored and the digests matched exactly
(`d353bcdc…` / `6fbc8c1c…`). Final GREEN rerun after all restorations (job `cmd_my9d80jrnwttwmx3`): 5/5 passed.

## Honest limits

* Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL fixture storage (real StateManager, real ClineFileStorage bytes). No live model, no OS start, no extension-host restart (`LIVE=NOT_OBSERVED`, `LIVE_RESTART=NOT_OBSERVED`).
* `threw=true` is the honest failure surface; a dedicated NOT_PERSISTED status projection (webview-visible preference/effective/pending/failed separation) is W2 scope and NOT yet delivered.
* W2 (pre-arm/effective activation, stale-owner), W3 (F01/F02), W4 (formal verify/audit, mutants, compiled correspondence), W5 (commit, host gates, seal) are NOT STARTED.
