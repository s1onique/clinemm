# ACT-CLINEMM-VTK-AA-01 — gate receipts

Qualification subject: HEAD `580a3a358f635cdc57b3271344afd6af95946025`, tree `38b54bda24c4061fbb69df13c7714f11949a622f`.

## RED (pre-repair)

Command: `cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts`

Result: 2 failed | 5 passed (7)
- P02 failed: `head -20 <pkgPath>` under bound task ALL + DEFAULT settings returned `approved:false, kind:"ask", source:"host_workspace_realpath_authority"` (expected allow).
- P03 failed: same shape with `requires_approval=true` under task ALL returned `approved:false` (expected allow).

## GREEN (post-repair)

Same command: 7 passed (7).

## Affected regression suites

Command: `cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts src/sdk/sdk-tool-policies.command.test.ts src/sdk/sdk-tool-policies.command-policy.test.ts src/sdk/__tests__/seatbelt-all-workspace-realpath-authority-correction02.live-compound-shape.red.test.ts src/sdk/__tests__/seatbelt-all-workspace-realpath-authority-correction02.live-two-element-red.test.ts src/sdk/__tests__/seatbelt-all-workspace-realpath-authority-correction01.test.ts src/sdk/__tests__/seatbelt-all-r5-authority-implementation01.active-session-immediate-next-tool-call.red.test.ts`

Result: 7 test files passed, 99 tests passed.

## Baseline observation

`src/sdk/sdk-interaction-coordinator.session-autonomy.test.ts` fails 3 tests on the ENTRY_HEAD copy of `sdk-tool-policies.ts` as well as after the repair (identical set):
- `Edit disabled + override all => auto-approved without approval UI` (timeout)
- `safe-only persisted + override all => ALLOW` (source expectation `host_mode_all`, observed `host_mode_safe_only_rule`)
- `override all + requires_approval=true => ALLOW` (same source expectation mismatch)

## Extension typecheck

Command: `cd apps/vscode && bun x tsc --noEmit`
Exit: 0

## Repository hygiene

Command: `bun run verify:repository-hygiene` (repo root)
Result: `repository-root hygiene gate PASS: 19060 tracked paths, 0 ephemeral root fixtures`

## Not run

- `bash tools/formal-verification/qualify.sh --adversarial` (VTK canonical gate)
- `bun run lint` / biome across repo
- VSIX packaging / live operator qualification (LQ01–LQ06)
