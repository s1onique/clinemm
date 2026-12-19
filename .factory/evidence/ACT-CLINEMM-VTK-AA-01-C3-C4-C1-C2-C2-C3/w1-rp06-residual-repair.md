# W1 — RP-06 residual: decision→executor linearization (bounded repair)

Qualification subject (ENTRY, this ACT's starting commit; the working change is
still uncommitted in the tree this evidence describes):
- `ENTRY_HEAD = cc278de7ca7092799e5bb40688f4b1f56dcef7c0`
- `ENTRY_TREE = 94ce6452caef06f29f90961157d6fcf553787879`
- branch `main`, remote `git@github.com:s1onique/clinemm.git`
- frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  sha256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged)

## Actual continuation / authority-write map

Production decision→executor chain (unchanged coordinates):
- `AgentRuntime.prepareToolExecution` (L13361) → `requestToolApproval` (L13485/13459)
  → `SdkInteractionCoordinator.handleRequestToolApproval` → `runRequestToolApproval`:
  `evaluateCommandToolApproval` (L506) then the owner check `sessionId+epoch`
  (L518), and on the automatic ALLOW path returns `{approved:true,...}` (L607).
- Awaited continuations AFTER the decision and BEFORE the executor:
  1. `requestToolApproval` `finally`: `await emitExecutionStateChangeIfChanged(...)`
  2. `executePreparedTool`: `await this.emit(tool-started)`
  3. `executePreparedTool`: `await this.observeEditAttempt(prepared)`
- Region between the last await and `prepared.tool.execute` is synchronous.
- `SdkController.setSessionAutoApprovalOverride` → `SessionAutoApprovalStore.setOverride`
  is SYNCHRONOUS before `await postStateToWebview`; ALL removal does NOT bump the
  owner epoch. `SdkTaskControlCoordinator.cancelTask` raises the epoch fence
  (`raiseCancelFence → minter.bumpEpoch`) synchronously before its first `await`.
- Therefore a Promise reaction (microtask) scheduled at the decision boundary can
  commit an ALL removal or owner/epoch invalidation before `prepared.tool.execute`,
  and the prior post-decision check (sessionId+epoch) did not cover a plain ALL
  removal. Reproduced RED: trace `["decision:allow:true","authority_write:override=none",
  "executor:tc_r11p5a:override=none"]`, admissions=1.

## Bounded repair (5 production seams)

1. `sdk/packages/shared/src/llms/tools.ts` — `ToolApprovalResult.admissionRevalidation?: () => boolean`
   (existing host→runtime trusted channel; same provenance as `executionCapability`).
2. `apps/vscode/src/sdk/session-auto-approval.ts` — `SessionAutoApprovalStore`
   monotonic `boundAuthorityGeneration` + `getAuthorityGeneration()`, bumped on every
   effective bound write (`setOverride` all-bind, `clearActiveOverride`,
   `consumePendingOverride`). Detects loss-then-re-enable (ABA).
3. `apps/vscode/src/sdk/SdkController.ts` — `HostAuthorizationRevalidation.captureAdmissionGuard`
   + resolver option `getAuthorityGeneration`; evaluator returns `admissionRevalidation`
   only for a live-ALL approved decision (`authorityRevalidation && !authorityLost && result.approved`).
   Production wiring passes `getAuthorityGeneration`.
4. `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` — on the automatic ALLOW path
   only, composes owner session+epoch liveness with the host guard:
   `admissionRevalidation = () => session==approvalOwnerSessionId && epoch==approvalOwnerEpoch && commandEval.admissionRevalidation()`.
   Hard DENY / manual admission / independent user pending / ASK unchanged.
5. `sdk/packages/agents/src/agent-runtime.ts` — `PreparedToolExecution.admissionRevalidation`
   captured from `approval.admissionRevalidation` on approval; invoked SYNCHRONOUSLY
   in a new `else if` immediately before `toolExecutionInvoked = true` / `tool.execute`
   (no await between). False ⇒ fail closed (`host_policy_denied`), executor not invoked.

## Witness results

Suite `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3.r11p5-residual.host.test.ts`
run under `apps/vscode/vitest.config.aa01-agents-source.ts` (source-bound, real
`AgentRuntime` source; real host seam `fixtures/aa01-c3-c3-c2-host-response-seam.ts`):
- 5/5 GREEN: `R11-P5a`, `R11-P5b`, `R11-P5c`, `R11-P5d`, `R11-P5e`
  (raw: `w1-r11p5-raw-report.json`, 5 passed / 0 failed / 0 pending / 0 todo).
- Incumbent `...r11p-parser-boundary.host.test.ts`: 8/8 GREEN
  (raw: `w1-r11p-incumbent-raw-report.json`) — R11-P4 ABA and R11-P4b terminal conserved.

### Case -> observed outcome (source-bound run)
- P5a: ALL removal microtask at decision boundary -> admissions 0; trace
  `["decision:allow:true","authority_write:override=none"]`; NO control 0; fresh YES 1.
- P5b: host cancel/epoch invalidation before executor -> old A 0, fresh B 1.
- P5c: executor entry first, then ALL removal -> A exactly 1; fresh manual occurrence -> ASK, NO -> 0.
- P5d: terminal cancel + re-enable ALL -> A 0, fresh B 1; nonterminal ABA -> A 0, fresh B 1.
- P5e: two distinct same-stream occurrences (identical command text) -> each exactly 1,
  no own pending; hard DENY -> 0; manual control -> ASK 0.

## Causal reversion

Disabling the new guard (`} else if (false && prepared.admissionRevalidation && ...) {`)
reproduces exactly the named failure: P5a fails
`AssertionError: expected 1 to be +0` at `admissionsFor(seam, toolCallId)` (line 127).
Restoring the guard returns 5/5 GREEN. (Probe performed as an in-tree revert; not the
isolated-worktree concrete-mutant producer — see outstanding items.)
