# ACT-CLINEMM-VTK-AA-01 — Auto-Approval Authority and Authorization Conservation

Terminal report (bounded repair; source-qualified only).

## Decision block

- ACT_ID: ACT-CLINEMM-VTK-AA-01
- ENTRY_HEAD/TREE: `6bee5b8ae5b0b0d9acf32379e823ba2690727ebb` / `7aed1e7bbc8b32e461baa4b04f4687b365e3a89c`
- INCIDENT_SOURCE_HEAD_PRESENT/ANCESTOR: present (`git cat-file -t b5aaed65…` = commit) and ancestor of HEAD (`git merge-base --is-ancestor` = 0). Incident archive ZIP is NOT present in the checkout (UNAVAILABLE locally); anchored facts are prior evidence only.
- QUALIFICATION_SUBJECT_HEAD/TREE: `580a3a358f635cdc57b3271344afd6af95946025` / `38b54bda24c4061fbb69df13c7714f11949a622f`
- FINAL_HEAD/TREE: see `git log -1` after the evidence commit (documentation/evidence commit on top of the qualification subject).
- TERMINAL_DISPOSITION: **D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE** — causal RED, bounded production repair and production executable witnesses are established and source gates pass; the mandatory Dafny AA01–AA10 contract, canonical VTK proof-target registration/correspondence, adversarial mutation matrix and operator live acceptance are NOT completed. No P0 safety regression observed; reopen conditions below.
- FIRST_FAILED_AUTHORITY_BOUNDARY: `getCommandHostAuthorization` (`apps/vscode/src/sdk/sdk-tool-policies.ts`) `manual` branch dropped the host workspace/path-authority context (`workspaceRoots` / `cwd` / `pathAuthorityEvidence` / temporary roots / temp authority evidence). Under the default persisted AutoApprovalSettings (`executeSafeCommands=false`) the base authorization is `manual`; the task-scoped ALL override (`resolveSessionHostAuthorization(base, "all")`) composes `mode:"all"` + `explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES` over that context-less base. In `evaluateCommandPolicy` → `evaluateOne` step 2, R0 path-bearing safe rules (`host_safe_ls`, `host_safe_head_path`, `host_safe_cat`) hit the realpath-authority gate with `pathAuthorityEvidence === undefined` and return `ask` / `host_workspace_realpath_authority` BEFORE mode-based resolution can emit `host_mode_all` / `host_mode_all_seatbelt_required`.
- RED_STATUS: **REPRODUCED** on pre-repair source through the real production seam (`getCommandHostAuthorization` → `resolveSessionHostAuthorization` → `stripRequiresApproval` → `applySeatbeltAuthorityEnvelope` → `evaluateCommandToolApprovalWithPlan`). RED evidence: P02/P03 failed pre-repair with `approved:false, kind:"ask", source:"host_workspace_realpath_authority"` for `head -20 <inside>`, `ls <inside>`, `cat <inside>` under bound task ALL + default settings; GREEN after repair (7/7). The historical incident archive reports `CAPTURE_INSUFFICIENT` and its exact root cause stays UNKNOWN; this ACT qualifies a current-source reproducible causal divergence, not an exact-subject join to the archived card.
- NECESSITY_STATUS: isolated by repairing exactly the dropped workspace context in the manual branch; controls P04 (hard DENY), P05 (manual mode still ASK), P08 (stale session binding does not carry ALL), P14 (outside-workspace operand still ASK), P10 (safe-only unchanged) all GREEN. Existing C2/C3 conservation witnesses remain GREEN.
- REPAIR_SCOPE: `apps/vscode/src/sdk/sdk-tool-policies.ts` — shared `hostWorkspaceContext` now attached to both `safe-only` and `manual` command authorizations. No new framework, setting, allowlist, phase/UI change or schema change. Regression witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts`.
- DAFNY_PROOF_STATUS: **UNAVAILABLE/NOT_PERFORMED** — no AA01–AA10 Dafny model, no canonical VTK target registration, no proof receipts. VTK infrastructure inspected (`tools/formal-verification/gate/kernels.ts`, `tools/formal-verification/verification/`); no ordinary-command authorization kernel exists yet.
- PRODUCTION_CORRESPONDENCE_STATUS: **PARTIAL** — executable production-seam witnesses in the new suite (7 assertions, RED/GREEN observed) plus existing command-policy/seatbelt suites; no model↔production differential.
- FACT_CONSTRUCTION_STATUS: **PARTIAL** — real `buildPathAuthorityEvidence`, real settings/override helpers, real policy evaluator; incident-archive fact construction UNAVAILABLE (archive absent).
- DISPATCH_ENFORCEMENT_STATUS: **NOT_EXERCISED** — no injected command-executor dispatch-cardinality witness; policy decision only.
- UI_PROJECTION_STATUS: **STRUCTURAL_ONLY** — `AutoApproveBar.tsx` / `SessionAutoApprovalToggle.tsx` label projection (`isSessionAll` = `overrideSnapshot.sessionId === currentTaskItem?.id`) inspected; no real UI projection test added. Pre-existing baseline failure: `src/sdk/sdk-interaction-coordinator.session-autonomy.test.ts` has 3 failures on HEAD (verified identical pre/post repair).
- MUTATION_STATUS: **NOT_PERFORMED** — M01–M10 mutants not implemented.
- CANONICAL_GATES: repository-hygiene PASS (`bun factory/scripts/check-repository-hygiene.ts`: 19060 tracked paths, 0 ephemeral root fixtures); extension typecheck PASS (`cd apps/vscode && bun x tsc --noEmit` exit 0); targeted vitest 7 files / 99 tests PASS. VTK/formal qualification gate NOT run.
- LIVE_STATUS: **NOT_CLAIMED** — no VSIX build/package/install, no live operator qualification (LQ01–LQ06 pending).
- TEMP_DIAGNOSTICS_STATUS: NONE added; probe test removed.
- PROTECTED_STASHES_CONSERVED: YES — `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (refs/stash@{0}) and `7e501263a5a52a1793458e4d273ab29f9622461d` (refs/stash@{1}) unchanged.
- WORKTREE_STATUS: source+test committed in `580a3a358f635cdc57b3271344afd6af95946025`; this evidence directory committed as a subsequent documentation/evidence commit.
- NEXT_OPERATOR_ACTION: (1) review the bounded repair + regression suite; (2) open/continue the formal VTK AA01–AA10 kernel registration + correspondence/mutants work; (3) package/install a dogfood artifact from the qualified source and run LQ01–LQ06 live acceptance.
- REOPEN_CONDITION: evidence that the incident card originated from another boundary (session-id rebinding stale override, parser-helper/V2 promotion, hard-floor downgrade); any semantic change to manual/deny/safe-only; operator live failure on LQ01/LQ02 with matching subject identity; completion of the Dafny AA01–AA10 + mutation obligations.

## Evidence summary

| Check | Command (cwd) | Result |
| --- | --- | --- |
| RED pre-repair | `cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts` | 2 failed / 5 passed (P02 `head`/`ls`/`cat` → ask `host_workspace_realpath_authority`; P03 `requires_approval=true` + ALL) |
| GREEN post-repair | same | 7 passed |
| Affected suites | ACT test, sdk-tool-policies.command.test.ts, sdk-tool-policies.command-policy.test.ts, 3 seatbelt-all-workspace-realpath-authority tests, seatbelt-all-r5 active-session test | 7 files / 99 tests PASS |
| Extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | exit 0 |
| Repository hygiene | `bun run verify:repository-hygiene` (root) | PASS (19060 tracked paths, 0 ephemeral root fixtures) |
| Baseline note | `src/sdk/sdk-interaction-coordinator.session-autonomy.test.ts` on HEAD copy of `sdk-tool-policies.ts` | 3 pre-existing failures, identical pre/post repair |

## Files changed

- `apps/vscode/src/sdk/sdk-tool-policies.ts` — `hostWorkspaceContext` extracted; attached to both `safe-only` and `manual` command authorizations.
- `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts` — production-seam RED/GREEN + conservation witnesses.

