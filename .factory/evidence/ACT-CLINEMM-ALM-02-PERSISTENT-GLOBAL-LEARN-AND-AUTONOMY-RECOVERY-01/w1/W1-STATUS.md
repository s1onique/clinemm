# W1 — bounded persistent global Learn implementation (status record)

ACT: `ACT-CLINEMM-ALM-02-PERSISTENT-GLOBAL-LEARN-AND-AUTONOMY-RECOVERY-01`
Date: 2026-12-30 · ENTRY_HEAD `a8e2032c7e1d8456515883d69c6ba7bf7d37b461` (tree `fc1cc1c7…`)
Impl commit: `f660ca702` (13 files, +533 / −163) on `main`

## What was implemented (bounded source delta)

| Surface | Change |
| --- | --- |
| `apps/vscode/proto/cline/state.proto` | NEW `clinemm_approval_learning_enabled` — Settings tag **197**, UpdateSettingsRequest tag **55** (lower_snake_case, unique unused tags; existing numbering untouched; regenerated with `bun run protos`) |
| `apps/vscode/src/shared/storage/state-keys.ts` | NEW global `Settings` key `clinemmApprovalLearningEnabled` — **one boolean, default `false`** (absent/false = incumbent ordinary behaviour) |
| `apps/vscode/src/core/controller/state/updateSettings.ts` | operator settings write path: durable `StateManager.setGlobalState("clinemmApprovalLearningEnabled", …)` FIRST, then `applyGlobalApprovalLearningPreference(enabled)` (mirror only after the durable write) |
| `apps/vscode/src/sdk/session-auto-approval.ts` | `SessionAutoApprovalStore` gains `globalLearnEnabled` (default false), `setGlobalLearnPreference(enabled)`, `isGlobalLearnEnabled()`, `rebindGlobalLearnEnvelope(...)`; `peekArmed()` returns `all-learn` while the preference is ON; `consumePendingOverride(sessionId)` resolves `all-learn` for every task under the preference (consuming an independent ordinary one-shot ALL arm exactly once and remembering it as the legitimate ordinary fallback); disabling revokes the Learn-generated binding (generation advance, binding/proposal cleared) and restores the ordinary underlying override |
| `apps/vscode/src/sdk/alm01c1.learn-admission.ts` | optional `ensureCurrentLearnBinding` provider hook awaited on the positive discretionary path BEFORE the consent token is captured (legacy/C1/C2 flows unchanged) |
| `apps/vscode/src/sdk/SdkController.ts` | hydrates the store from the durable global setting in the constructor; `applyGlobalApprovalLearningPreference(enabled)`; `ensureGlobalLearnBinding()` (resolve current envelope → revalidate session/generation/preference across the await → bind with a fresh generation on scope change); wired into the `learnAdmission` provider; state projection publishes `clinemmApprovalLearningEnabled` |
| `apps/vscode/src/shared/ExtensionMessage.ts` | `clinemmApprovalLearningEnabled?: boolean` on `ExtensionState` |
| `SessionAutoApprovalToggle.tsx` | per-task preview/confirm Learn flow REMOVED; ONE persistent global Learn control always available (home view included); writes via `updateSettings`; renders acknowledged host state, truthful status (OFF / ON binds at task start / ON selected-but-INACTIVE / active for this task) and the ALL-basis disclosure |
| `AutoApproveBar.tsx` | collapsed bar truthfully surfaces `all-learn` as `LEARN — global (active for this task)` distinct from ordinary `ALL — this task`; global ON + inactive task shows `LEARN — global (selected, inactive for this task)` |
| `ExtensionStateContext.tsx` | default `clinemmApprovalLearningEnabled: false` |
