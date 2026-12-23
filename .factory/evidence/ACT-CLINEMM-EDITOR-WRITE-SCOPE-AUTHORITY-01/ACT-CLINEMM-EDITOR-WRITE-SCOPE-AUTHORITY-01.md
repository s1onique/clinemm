# ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01 — evidence root

Repository-scoped editor mutation authority independent of Allow all.

## Identity

- ENTRY_HEAD: `ce3aa0cf1c4148e294f752de0cb0aa89d0ad4823`
- ENTRY_TREE: `3797ad3140098f01900bb519f076630672b57262`
- QUALIFYING_SUBJECT_HEAD: `70e671be0c236509a6bcd5949da77cbe9478233b`
- QUALIFYING_SUBJECT_TREE: `672d52907d28344fccc442f97122985b17807a37`
- Branch: `main`; worktree clean at entry and at subject.
- Protected stashes preserved (untouched): `stash@{0}: On main: daf01-wip`,
  `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency`.
- No active Git operation at entry.

## Selected route and mutation inventory (source-qualified)

Allow-all ingress → effective settings → approval gate → executor.

1. `SdkInteractionCoordinator.handleRequestToolApproval` /
   `runRequestToolApproval` (`apps/vscode/src/sdk/sdk-interaction-coordinator.ts`).
   Non-command edit branch: tool names `editor` and `apply_patch` (production
   `buildToolPolicies` forces `autoApprove:false` for these, so the approval
   callback is the load-bearing gate). Legacy names `replace_in_file` /
   `write_to_file` / `delete_file` are NOT registered as SDK executors on the
   selected route (only mapped to `editor` in `runtime-builder.ts`) — disabled.
2. Effective settings: `resolveEffectiveAutoApproval(persisted, "all")`
   (`apps/vscode/src/sdk/session-auto-approval.ts`) projects `editFiles=true`
   and preserves legacy `editFilesExternally` (default `true`).
3. Approval lattice: `evaluateEditAutoApproval` (`editor-auto-approval-policy.ts`)
   — prior: outside + `editFilesExternally=true` ⇒ ALLOW; unavailable ⇒ ASK.
4. Task root: `options.getCwd?.()` wired in `SdkController` from
   `getWorkspaceRoot()` (first non-empty VS Code workspace folder, or the
   shared chat workspace fallback).
5. Executors: `createEditorExecutor` / `createApplyPatchExecutor`
   (`sdk/packages/core/.../executors/editor.ts`, `apply-patch.ts`). Absolute
   input paths are accepted as-is; `restrictToCwd` is lexical and skipped for
   absolute paths. `edit-target-resolution.ts` is observation-only (trace), not
   enforcement. Host executor wrapper: `SdkDiffEditCoordinator`
   (`executeEditorTool` / `executeApplyPatchTool`).

## Real RED (pre-repair, exact pre-repair subject)

Command (exit 1):

```
/opt/homebrew/opt/node/bin/node apps/vscode/node_modules/vitest/vitest.mjs run --root apps/vscode --config vitest.config.ts src/sdk/__tests__/editor-write-scope-authority01.test.ts
```

Result: 12 tests — 8 failed, 4 passed.

- RED: Q03 (sibling repo), Q04 (scratch), Q05 (symlink escape), Q07 (mixed
  apply_patch), Q11 (nested repo) all returned `approved:true` under Allow all
  (out-of-scope target auto-approved / no refusal). Q05b/Q09/Q10 hung on an
  approval card (20s timeout).
- Controls GREEN: Q01 (in-root edit), Q02 (in-root create), Q06 (in-root alias),
  Q09b (in-scope manual ASK).

Causal discriminator: the outside target was auto-approved because the approval
lattice allows `outside` when `editFilesExternally=true` (legacy default `true`,
preserved by `resolveEffectiveAutoApproval` override `"all"`), and NO
host-owned repository-scope guard existed before the approval lattice or at the
executor wrapper. Not merely a settings artefact — the enforcement was absent.

## Production delta

1. `apps/vscode/src/sdk/editor-path-authority.ts` — extracted exported
   `resolveCanonicalEditTarget(requestedPath, workspaceRoot)` (behavior-preserving;
   `classifyEditTarget` now reuses it). Same realpath + nearest-existing-ancestor
   canonicalization used by classifier and scope authority.
2. NEW `apps/vscode/src/sdk/editor-mutation-scope.ts` —
   `evaluateEditMutationScope(toolName, input, taskRoot)`: requires a valid task
   root, parsed targets, and EVERY target canonical-inside the root via existing
   `extractEditTargets` + `classifyEditTarget` + `resolveCanonicalEditTarget`,
   plus a nested independent-repository (`.git` boundary) check. Any
   outside/unavailable/unparsable target refuses the WHOLE call. Refusals:
   `EDIT_SCOPE_REFUSAL_REASON` ("Edit refused: target is outside the task
   repository. Open or explicitly authorize that repository in a separate
   task."), target-unavailable, task-root-unavailable.
3. `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` —
   `handleEditorOrApplyPatchApproval` evaluates scope FIRST, before
   `policy.autoApprove` and before the approval lattice. Refusal returns
   `{approved:false, refused:true, reason, decision:{kind:"deny",source:"edit-mutation-scope"}}`;
   `runRequestToolApproval` returns the refusal immediately with NO approval card.
4. `apps/vscode/src/sdk/sdk-diff-edit-coordinator.ts` — `executeEditorTool` /
   `executeApplyPatchTool` re-check the same scope at the host mutation boundary
   BEFORE preview/executor and throw the refusal reason.

Guard dominance: the same `evaluateEditMutationScope` is enforced at the
approval gate (whole target set, before any mutation) and at the host executor
wrapper (last host-owned point before mutation), so both `editor` and
`apply_patch` share one guard and multi-target calls are validated as a set.

## Superseded expectations (operator decision 2026-12-23)

The following predecessor rows asserted that an outside target is auto-approved
under `editFilesExternally=true` or approved at an ordinary approval card. They
are narrowed by the new scoped contract and reconciled/labelled SUPERSEDED:

- `editor-authorized-external-edit-contract01.test.ts` GAP2 rows (3)
- `editor-effective-destination-approval.r0-green.test.ts` R0/R0c/R0d
- `editor-effective-destination-approval.correction01-fallback-fails-closed.red.test.ts` (2)
- `editor-effective-destination-approval.correction02-policy-precedence.red.test.ts` T2/T5/T7
- `editor-effective-destination-approval.r3-composed-movepath.qual.test.ts` R3a/R3b/R3c
- `editor-effective-destination-approval.vtk07-c2-production-seam.qual.test.ts` P03..P12 consumer assertions

GAP1 classifier rows, `editor-path-authority.r1-classifier.test.ts`,
`editor-auto-approval-policy.r2-lattice.test.ts`, and the pure request-level
lattice assertions are conserved unchanged.

## Qualification matrix (post-repair, SYNTHETIC_REAL / REAL_PRODUCTION_SEAM)

- Q01 in-root existing edit under Allow all → approved, no card, bytes written.
- Q02 in-root create with missing parents → approved, no card, bytes written.
- Q03 sibling repo → refused, no card, fixture unchanged.
- Q04 scratch external → refused, no card, no file/parent created.
- Q05 symlink escape + Q05b dangling link → refused, zero mutation.
- Q06 in-root relative alias → admitted, bytes written.
- Q07 mixed in/out apply_patch → refused whole; both fixtures unchanged; in-root positive control admitted.
- Q09 legacy external pref + manual → refused; Q09b in-scope manual ASK still works.
- Q10 missing task root → refused, no card.
- Q11 nested repo (.git boundary) → refused.
- Q12 NOT_APPLICABLE — no established independent additional-root grant on the editor route (the command-side temporary external path authority is not wired to editor scope); multi-repository grants deferred.
- Q13 revision/cancellation conservation: HAA-01/HAA-03 executor suites GREEN (41 tests).
- Q14 scope outcome does not consult Seatbelt; OS confinement unchanged.

## Focused gates and exact exits

- RED suite (pre-repair): exit 1 (8 failed / 4 passed).
- GREEN `editor-write-scope-authority01.test.ts`: exit 0 (12 passed).
- Affected editor/patch/approval suites (15 files): exit 0 (98 passed).
- HAA revision/realpath executor suites (sdk core, 41 tests): exit 0.
- Extension typecheck `tsc --noEmit -p apps/vscode/tsconfig.json`: exit 0 (after
  refreshing stale `@cline/shared` + `@cline/llms` dist via `bun --production -F ... build`).
- Repository hygiene `bun factory/scripts/check-repository-hygiene.ts`: exit 0.

## Residual limitations and deferred routes

- Canonical-path classification, NOT race-resistant (TOCTOU) confinement.
- Single-repository scope; multi-repository grants deferred.
- Legacy edit tool names (`replace_in_file`/`write_to_file`/`delete_file`) are
  not SDK executors on the selected route.
- Adjacent shell-command write authority is out of scope (distinct ACT).
- Source qualification only; no fresh VSIX install or LIVE validation.
- Dogfood handoff: the scope restriction is the intended default for the
  interactive task route; no model-controlled toggle or Seatbelt dependency.

