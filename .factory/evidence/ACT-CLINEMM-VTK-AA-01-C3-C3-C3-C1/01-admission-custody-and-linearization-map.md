# 01 — Admission custody, source map, and authority linearization

ACT: ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (Dispatch Re-admission and Authority Linearization Closure)
Date: 2026-12-18

## Custody

- ENTRY_HEAD: `a4149a3e7a27fe4a0e812b52a6b414bb4f17c15b`
- ENTRY_TREE: `b8cde1828ed9e86bc7c344a064a3b01ee9b83e62`
- Working tree at entry: clean tracked tree; no unexpected tracked dirt. Protected stashes observed and untouched: `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 …` (actual inventory, preserved by identity).
- Generated (gitignored) proto `apps/vscode/src/shared/proto/cline/task.ts` was stale at entry (missing `approvalRequestId`); regenerated with `bun run protos`. It is not tracked.
- Predecessor C3-C3-C3 source/test subject `603aef629be9a6488dcfcfc9373ef2dad53034bb` / tree `75886b3370d2330fd469cdfc4eb0ae8ce7674a4d`; evidence-only commit `1769766855c16b6cebf8eccc6175dc715e67d43f` / tree `8606a7247d2d9b591f2242452af2f1d9e9a5ab41` — both present in Git objects.
- Predecessor evidence `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C3/SHA-256SUMS` verified against actual bytes: all entries OK, including `06-terminal-report.md`, `gates-hygiene.log`, `gates-lint.log`, `gates-typecheck.log`, `w5-affected-tests.log`.
- Frozen formal model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — unchanged. No Dafny run in this ACT.
- Historical incident attribution remains CAPTURE_INSUFFICIENT / NOT LIVE.

## Qualification subject (frozen for W4)

- QUALIFICATION_SUBJECT_HEAD: `5c7aba76fd626c3e5538cb78416bc11208e8abf7`
- QUALIFICATION_SUBJECT_TREE: `548ed39325967a9f7848d44bc53bfb8a10837e29`
- `git status --porcelain --untracked-files=no` = 0 (clean tracked tree) at freeze time and after all gates.

## Actual ingress → occurrence → admission → dispatch source map

| Stage | Source | Symbol / behavior | Guard |
| --- | --- | --- | --- |
| Runtime ingress (tool approval request) | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` | `SdkInteractionCoordinator.handleRequestToolApproval` / `runRequestToolApproval` | Occurrence key allocation below; duplicate same-key event coalescing |
| Occurrence / key allocation | host message id minter (`apps/vscode/src/sdk/message-id-minter.ts`) | host-minted monotonic `messageTs` per new approval request; pending tracked by `approvalRequestId` (and owner session/epoch) | Same key in same turn coalesces; new turn mints a fresh key/occurrence |
| Owner incarnation | `apps/vscode/src/sdk/message-id-minter.ts` (`epoch`); `SdkController` session id; `setSessionAutoApprovalOverride` / `cancelTask` / mode ingress | owner = (sessionId, minter.epoch) captured at entry (`approvalOwnerSessionId`, `approvalOwnerEpoch`) | Revalidated after async authority evaluation (this ACT's repair) |
| Authority evaluation | `apps/vscode/src/sdk/SdkController.ts` `buildSdkControllerEvaluateCommandToolApproval`, `buildSdkControllerResolveHostAuthorization`; `sdk-tool-policies` (`evaluateCommandToolApprovalWithPlan`) | path authority, parser-helper boundary, plan composition; `SessionAutoApprovalStore` override `"all"` | Reads live override/authority after each await |
| Approval consumption / decision | `sdk-interaction-coordinator.ts` `runRequestToolApproval` (auto/eval branch and manual branch) | consumes `commandEval` (auto) or user YES/NO (manual); emits `{approved}` / pending | Accepted only for the pending occurrence owned by live owner; stale response is refused (`approvalRequestId`/`messageTs`/session/epoch binding) |
| Executor admission | runtime counted `prepared.tool.execute` boundary (fixture counted executor in witnesses) | one invocation per admitted occurrence | Terminal state (dispatched/rejected/cancelled) prevents re-admission |
| Terminal paths | `SdkController.cancelTask`, `store.clearActiveOverride()`, `taskControl.cancelTask()`; host mode ingress `setSessionAutoApprovalOverride` | cancellation raises minter epoch fence (owner change) and clears pending; override withdrawal clears scoped ALL only | Withdrawal of ALL before Decide = context change (re-decide under live authority); terminal cancellation = occurrence-terminal invalidation (no re-admission by re-enabling ALL) |

## Model alignment (frozen `aa01.auto-approval-authority.dfy`, no edits)

- `Occurrence` / `AdmitEnabled` / `AdmitAndDecide` / `DispatchPermitted` / `Dispatch` / `Revoke` / `SwitchIdentity`.
- `AA07_KeySubstitutionRefused`, `AA07_AtMostOneDispatch`, `AA07_DuplicateAttemptEmitsNoNewEvent`, `AA07_DistinctSameTextNotCoalesced`.
- `AA08_PreDispatchRevokeBlocks`, `AA08_RevokedCannotBeReAdmitted`, `AA08_RejectedCannotBeReAdmitted`, `AA08_SwitchIdentityBlocksStalePending`.

## Linearization: override withdrawal vs terminal revocation

- **Override withdrawal (ALL -> absent) before Decide**: the evaluation reads the then-current live authority; the occurrence is freshly decided under the base authority (e.g. OrdinaryAsk). This is a legitimate context change, NOT terminal `Revoke` (R11-P4 one admission under re-enabled ALL, R11-P1 base manual ASK with zero auto admission).
- **Terminal cancellation / occurrence revocation** (host cancel before dispatch, epoch fence): the occurrence is terminally invalidated; re-enabling ALL cannot re-admit it (R11-P4b, the named RED repaired to GREEN). Fresh occurrence B in a new owner/incarnation may admit once.
- **Owner switch (session change / epoch bump)**: old occurrence must not publish/grant/dispatch under the new owner (R11-P3, R11-P3b); repair enforces revalidation after the async evaluation boundary.

## Declared substitutions (witnesses only)

- Scripted model provider; counted executor (`prepared.tool.execute` boundary); fixture `this` for `SdkController` prototype methods; inert `StateManager` reader; stable active-session read; idle-deferred `handleOverrideChanged`.
- No artificial production awaits were added to manufacture a race.
