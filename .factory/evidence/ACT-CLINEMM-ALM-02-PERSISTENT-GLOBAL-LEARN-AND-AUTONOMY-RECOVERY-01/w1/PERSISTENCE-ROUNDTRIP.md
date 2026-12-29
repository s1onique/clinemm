# W1 — durable global preference round-trip (executed, GREEN)

Witness: `apps/vscode/src/sdk/__tests__/alm02.w1.persistence.test.ts`
(committed `e3818fcd0` on `main`; test count 4/4 PASS).

Real production seams exercised (no live model, no OS command launch):

* `updateSettings` — the real operator settings handler
  (`apps/vscode/src/core/controller/state/updateSettings.ts`), the ONLY write
  path for the global preference;
* `controller.stateManager.setGlobalState("clinemmApprovalLearningEnabled", …)`
  forwarded to a real `ClineFileStorage` file (`globalState.json` in a temp dir);
* `SdkController.prototype.applyGlobalApprovalLearningPreference` — the real
  acknowledgement/revocation method (fail-closed mirror of the durable value,
  `sessionAutoApprovalRebuild.handleOverrideChanged("none")`, `postStateToWebview`);
* a FRESH `ClineFileStorage` over the same file bytes + a FRESH
  `SessionAutoApprovalStore` (no shared memory) → hydration → real
  `SdkController.prototype.ensureGlobalLearnBinding` → real
  `composeLearnAdmission`.

## Observed rows

| Test | Observed result |
| --- | --- |
| D1 | `updateSettings({clinemmApprovalLearningEnabled:true})` → key `true` on disk (file readback); live store `isGlobalLearnEnabled() === true`; `handleOverrideChanged("none")` called; `postStateToWebview` called; `peekArmed() === "all-learn"` with NO task in existence |
| D2 | Reconstructed owner reading ONLY the persisted bytes restores the preference (hydration), `consumePendingOverride(session) === true`, override is `all-learn`, zero proposal ever issued; `ensureGlobalLearnBinding` binds the CURRENT envelope; the first eligible discretionary ASK is admitted with exactly one reserved occurrence |
| D3 | Absent key → not enabled, `peekArmed() === "none"`; malformed persisted value (`"yes"`, a truthy non-boolean) → NOT enabled (N01/N10 default-OFF conservation) |
| D4 | Operator `updateSettings(false)` persists `false` to disk, live `isGlobalLearnEnabled() === false`, `peekArmed() === "none"`; a reconstructed owner over those bytes is also disabled |

## Combined W1 GREEN

`alm02.w1.global-learn.test.ts` 3/3 + `alm02.w1.host-binding.test.ts` 4/4 +
`alm02.w1.persistence.test.ts` 4/4 = **11 passed** (single vitest run).

## Honest limitation

The `SdkController` constructor itself is not executed (it requires the VS Code
extension host); D2 replays the exact constructor read
(`getGlobalSettingsKey("clinemmApprovalLearningEnabled") === true` →
`setGlobalLearnPreference`) against real persisted bytes. Therefore
LIVE_RESTART_NOT_OBSERVED / INSTALLED_ARTIFACT=UNBOUND still hold.
