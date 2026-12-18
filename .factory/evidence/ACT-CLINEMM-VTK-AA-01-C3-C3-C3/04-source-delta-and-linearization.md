# C3 source delta and host authority linearization

## Source delta (production)
`apps/vscode/src/sdk/SdkController.ts` only.
1. `buildSdkControllerResolveHostAuthorization`:
   - reads `sessionId` + `override` AFTER `await buildPathAuthorityEvidence(...)` (previously read synchronously at entry and composed stale after the await);
   - captures `baseHostAuthorization`;
   - when `override === "all"` returns `authorityRevalidation: { baseHostAuthorization, baseToolInput: requestInput, isStillValid: () => getSessionId() === sessionId && getOverride(sessionId) === "all" }`.
   - Exported types `HostAuthorizationRevalidation`, `ResolvedHostAuthorization`.
2. `buildSdkControllerEvaluateCommandToolApproval`:
   - accepts optional `authorityRevalidation` from `resolveHostAuthorization`;
   - after the parser-helper await and BEFORE `evaluateCommandToolApprovalWithPlan`, revalidates: if the bound authority was lost, decides against `baseHostAuthorization` with `baseToolInput` (original unstripped input);
   - returns `hostAuthorization: decisionHostAuthorization`.

## Test/fixture delta
- `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`: extended (backwards compatible) with `persistedSettings()`, `boundOverride()`, `driveSessionAutoApprovalOverride()` (real RPC), `overrideRebuildCalls`, `setPathAuthorityGate()`, live owner identity (`switchActiveOwner` moves active session id + bumps epoch), `hostCancelTask()` (real `SdkTaskControlCoordinator.cancelTask()`).
- New witness `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3.host-authority-revocation.host.test.ts` (12 tests: P07-1..4, R11-1..5, L1-H/L2-H/L3-H).

## Production linearization (actual authorised path)
`SdkInteractionCoordinator.runRequestToolApproval` captures owner (getSessionId + minter epoch) → `await evaluateCommandToolApproval(request)` → `buildSdkControllerEvaluateCommandToolApproval` → `await resolveHostAuthorization` (reads persisted settings, awaits `buildPathAuthorityEvidence`, THEN reads sessionId+override, composes base → ALL override → seatbelt envelope, returns base+revalidation) → `await helper.invoke(frozenToolInput)` → revalidate bound authority (post-repair) → `evaluateCommandToolApprovalWithPlan` (Decide) → coordinator AUTO return `{approved:true}` or manual ASK → `AgentRuntime` `prepared.tool.execute` (counted executor).

Real awaits crossing authority: (1) `buildPathAuthorityEvidence`; (2) `helper.invoke`; (3) coordinator `await evaluateCommandToolApproval` (microtask continuation only, no macrotask interleave).

## Gates (logs)
- w5-affected-tests.log — 8 suites, 175/175 GREEN (witness 12, c2-c2 lifecycle 12, c1 projection 1, e01a 25, parser-helper 10, approval-capture 9, sdk-tool-policies 54, session-auto-approval 52).
- gates-typecheck.log — `bun x tsc --noEmit` exit 0.
- gates-lint.log — `biome check` on the 3 changed files from `apps/vscode` (own root config) exit 0 (4 warnings/5 infos pre-existing).
- gates-hygiene.log — `bun run verify:repository-hygiene` PASS.
- 01-predecessor-custody-gate.log — predecessor SHA-256SUMS 16/16 OK; frozen model SHA-256 unchanged.

## Pre-existing baseline (not a regression)
`sdk/sdk-interaction-coordinator.session-autonomy.test.ts` JSON test "Edit disabled + override all => auto-approved without approval UI" times out (20s) at HEAD with `SdkController.ts` reverted as well as with the repair — pre-existing; the test uses its own local inline evaluator and does not import the changed closures.
