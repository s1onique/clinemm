# 40 - Elmization reconciliation (E7 / E8 / E9 / ALS)

## Recovered contracts (from `docs/architecture/elm/task-state-migration-board.md`)

| Phase | Board definition | Board status | Observed at ENTRY_HEAD |
|---|---|---|---|
| E7 | webview consumer cutover to the shadow projection | NOT YET / BLOCKED | not performed |
| E8 | "Legacy `TurnStateTracker.set` removal" | NOT YET | 34 `set(`/`setWithWriter(` mutation sites remain in `SdkController.ts` |
| E9 | "`EFFECT_EXECUTION_ENABLED = true`" | NOT YET | still `false` (`sdk/packages/agents/src/runtime/state/task-state/effects.ts:28`) |
| ALS | architectural simplification | **contract NOT recovered** | no ALS-named contract found in the repository |

**ALS is recorded as unavailable, not reconstructed.** A repository-wide token search
found no architectural-simplification document that defines an ALS contract.

## What the Elm work actually delivered (this is the important part)

The Elmization did **not** end in a TEA cutover. It ended in a set of **narrow policy
kernels that are on the production path today**:

- `deferred-completion-barrier-elm` → imported by `sdk-session-event-coordinator.ts`
- `background-notify-authority-elm` → imported by `background-notify-coordinator.ts`
- `task-header-elm-authority` → imported by `SdkController.ts`
- `completion-continuation-control-elm` → imported by `SdkController.ts`,
  `background-notify-coordinator.ts`, `sdk-session-event-coordinator.ts`
- a static gate `apps/vscode/scripts/check-elm-policy-kernels.ts`

So the surviving architectural investment is **decision purity at specific seams**, which is
the part that carried the value. The general reducer/effect interpreter did not survive.

## Recommendations (no implementation in HRE-02)

| Item | Recommendation |
|---|---|
| E8 | `QUALIFY_BEFORE_RETIREMENT` - 34 live mutation sites is not a bounded deletion |
| E9 | `KEEP_EXISTING_ARCHITECTURE` for effects; do **not** build an interpreter (see 42) |
| ALS | `INSUFFICIENT_EVIDENCE` - no contract to reconcile against |
| Elm kernels | `KEEP_EXISTING_ARCHITECTURE` - they are load-bearing and cheap |
