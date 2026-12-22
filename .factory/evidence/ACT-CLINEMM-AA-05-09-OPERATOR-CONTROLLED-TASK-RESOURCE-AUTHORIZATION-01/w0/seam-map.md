# AA-05-09 W0 seam map (actual production seams, inspected unchanged)

## Incumbent operator-controlled controls (inventoried BEFORE adding anything)

- `apps/vscode/src/sdk/session-auto-approval.ts`
  - `SessionAutoApprovalOverride = "none" | "all"` ONLY — an EXECUTION control bound to the active session id.
  - There is NO per-resource / per-scope variant and no consent store for a read-only resource scope.
- `apps/vscode/proto/cline/state.proto` + `apps/vscode/src/core/controller/state/setSessionAutoApprovalOverride.ts`
  - The incumbent webview -> host operator RPC pattern (validated string action, controller method, `postStateToWebview`).
  - This is the ONLY operator-controlled per-session control; it is not a resource-scope review.
- `apps/vscode/src/core/controller/task/askResponse.ts`
  - The incumbent approval-response path (yes/no/message) bound to an occurrence (`approvalRequestId`). It is the shell/ask approval system, distinct from a resource-scope review.
- `apps/vscode/src/sdk/sdk-tool-policies.ts`
  - read authority governed by incumbent `settings.actions.readFiles`; ASK/DENY lattice unchanged.
- `apps/vscode/src/sdk/code-intelligence-session-authority.ts`
  - incumbent scoped read authority: `.clineignore` controller bound to the task-authorized session cwd; fail-closed.
- `apps/vscode/src/sdk/scoped-integrity-host.ts` / `scoped-integrity-tool.ts`
  - incumbent qualified read-only scoped operation `scoped_integrity_verify`.
  - `approvedRoots <- session cwd`; `taskId/ownerId <- incumbent active-owner resolver`; protection REQUIRES independently qualified evidence for operation class `in_host_native_read`.
  - Production supplies NO such protection evidence (AA-05-02-C2 fail-closed) -> the capability truthfully refuses (`authority_unbound`).
  - => NO qualified read boundary exists for a SIBLING-repository read. No positive production read witness is invented.

## Selected narrow user-visible seam

- NEW host-owned review lifecycle: `apps/vscode/src/sdk/task-resource-scope-review.ts`
  - `TaskResourceScopeReviewStore` (ephemeral, per active task/owner; `resolveActiveOwner` bound to the incumbent
    `{ sessionId, taskId }` identity shape `scoped_integrity-host.ts` already consumes).
  - pure operator action dispatch `applyOperatorReviewBoundaryAction(store, input)`.
  - projection carries ONLY display fields; `admitsExecution: false` and `admitsResourceAccess: false` are literals.
  - enforceability default: `NOT_CURRENTLY_ENFORCEABLE` (no `resolveEnforceability` producer in production).
- NEW operator RPC: `proto/cline/state.proto` -> `rpc reviewTaskResourceScope(TaskResourceScopeReviewRequest) returns (TaskResourceScopeReviewResponse)`
  - handler `apps/vscode/src/core/controller/state/reviewTaskResourceScope.ts`
  - controller method `SdkController.reviewTaskResourceScope` (field `taskResourceScopeReview`), same owner resolver as
    the incumbent (`this.sessions?.getActiveSession()?.sessionId` + `this.task?.taskId`).

## Where enforceable authorization actually resides (unchanged)

- Shell: the canonical command policy lattice / `sdk-tool-policies` + approval publication (untouched).
- Read: `code-intelligence-session-authority.ts` (session cwd) and `scoped-integrity-host.ts` (fail-closed) — untouched.
- Containment: sandbox policy + AA-05-02-C2 native-integrity fail-closed — untouched.
- The review record is NOT a root grant, NOT an approval, and NOT an admission.

## Production request -> review -> operator decision -> visible result path

`webview -> reviewTaskResourceScope RPC -> SdkController.reviewTaskResourceScope -> applyOperatorReviewBoundaryAction
 -> TaskResourceScopeReviewStore.{propose|decide|inspect} -> TaskResourceScopeReviewProjection
 -> reviewTaskResourceScope handler -> TaskResourceScopeReviewResponse` (display fields only).
No other consumer reads the record; no execution, approval or containment path consults it.
