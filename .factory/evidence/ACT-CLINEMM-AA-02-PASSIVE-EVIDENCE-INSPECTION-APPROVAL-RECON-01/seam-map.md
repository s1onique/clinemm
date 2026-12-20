# ACT-CLINEMM-AA-02 — Seam map and policy map

Citations against SUBJECT_TREE `87494118fa51f93dab13864b7050ec635513e77f`.

## S1 — Task-level approval selector ("Auto-approve: ALL — this task")

- `apps/vscode/webview-ui/src/components/chat/auto-approve-menu/AutoApproveBar.tsx`:
  renders `⚡ ALL — this task` when
  `sessionAutoApproval?.override === "all" && sessionAutoApproval.sessionId === currentTaskItem?.id`
  (or the `sessionAutonomy` alias). Pure projection of the host-published
  override snapshot.
- Host owner of the override: `apps/vscode/src/sdk/session-auto-approval.ts`
  (`SessionAutoApprovalStore`, in-memory, bound to the active SDK session id).
- Webview state field: `apps/vscode/src/shared/ExtensionMessage.ts`
  `sessionAutoApproval?: SessionAutoApprovalState`; published by
  `SdkController` (`sessionAutoApproval: this.sessionAutoApproval`).

## S2 — Host-side policy decision (the load-bearing seam)

Real production chain (unchanged by this ACT):

```
buildPathAuthorityEvidence(toolInput, roots, cwd)          @cline/core (real fs / realpath)
 -> getCommandHostAuthorization(...)                        apps/vscode/src/sdk/sdk-tool-policies.ts
 -> resolveSessionHostAuthorization(base, override)         apps/vscode/src/sdk/session-auto-approval.ts
 -> stripRequiresApproval / applySeatbeltAuthorityEnvelope  session-auto-approval.ts / sdk-tool-policies.ts
 -> evaluateCommandToolApprovalWithPlan(...)                sdk-tool-policies.ts
      -> evaluateCommandPolicy(...)                          @cline/core/runtime/command-policy/command-policy.ts
      -> evaluateCommandRiskWithParser(...)                  @cline/core (R5 hard floor, downgrade-only)
      -> buildCommandExecutionPlan(...)                      @cline/core
```

`resolveSessionHostAuthorization(base, "all")` composes OVER the base
authorization, preserving `explicitDenyRules`, with `mode: "all"` and the base's
`explicitAllowRules` (falling back to `DEFAULT_COMMAND_HOST_ALLOW_RULES`).

## S3 — Command-policy precedence (the causal seam)

`sdk/packages/core/src/runtime/command-policy/command-policy.ts#resolvePerCommand`
+ `evaluateOne`. Per-command precedence:

1. explicit deny rules → DENY (`host_hard_deny`);
2. explicit allow rules (safe-only rule set) → for **R0 path-bearing** rule
   sources (`host_safe_ls`, `host_safe_cat`, `host_safe_head_path`, …) a
   workspace **realpath path-authority gate** runs BEFORE ALLOW:
   - no/invalid/mismatched `pathAuthorityEvidence` → ASK
     `host_workspace_realpath_authority`;
   - operand resolving **outside configured workspace roots** → ASK
     `host_workspace_realpath_authority` (reason names the operand and
     `"outside configured workspace roots"`);
   - otherwise → ALLOW (`host_mode_safe_only_rule`) with a hardened plan;
3. `"all"` mode → ALLOW (`host_mode_all`, or `host_mode_all_seatbelt_required`);
4. `"safe-only"` → ALLOW on rule match else ASK;
5. `"manual"` → ASK (`host_mode_manual`).

**Key consequence:** step 2 is evaluated BEFORE step 3. A command that matches an
R0 path-bearing safe rule is gated by the workspace realpath boundary even under
task-ALL. Task `ALL` (`mode: "all"`) does NOT override that resource boundary.

## S4 — Pending approval request and dispatch admission

- `apps/vscode/src/sdk/sdk-interaction-coordinator.ts#handleRequestToolApproval`
  → `runRequestToolApproval`: calls the atomic command evaluator; on
  `decision.kind === "deny"` returns `{approved:false}` with no UI; on ALLOW
  returns `{approved:true, executionPlan, mandatorySeatbeltExecution,
  admissionRevalidation}`; on ASK/fall-through publishes a pending ask row
  (`buildToolApprovalAskMessage` in `apps/vscode/src/sdk/message-translator.ts`,
  `ask: "command"` for run_commands) and sets the turn phase to
  `awaiting_approval`.
- Dispatch admission is the executor invocation in the runtime; denial/ASK never
  dispatches (verified by predecessor witnesses + this ACT's controls).

## S5 — Displayed pending state

- `apps/vscode/webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers.ts#waitingReasonLabel`:
  `TOOL_APPROVAL` → `"waiting for tool approval"`.
- `apps/vscode/webview-ui/src/components/chat/chat-view/shared/turnStateSelectors.ts`
  `awaiting_approval` is the canonical pending state.

## S6 — Decision provenance / correlation

- `emitV2Capture` code points at the approval decision boundary
  (`approval.entry.v2`, `approval.ui.branch.v2`, `approval.ui.published.v2`,
  `commandRisk.structured.v2`, `approval.terminal.v2`) carry a request-scoped
  correlationId + commandDigest. These are host-only diagnostics; the user-facing
  pending card does not surface `decision.reason` / `decision.source`.
- Attribution of the incident decision: `decision.kind = "ask"`,
  `decision.source = "host_workspace_realpath_authority"`, reason names the
  out-of-workspace operand.

## S7 — Existing passive evidence-inspection facility

`apps/vscode/src/sdk/historical-admission-audit.ts` + operator consumer
`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts` (delivered by
`ACT-CLINEMM-HAA-02-P2`). This is an **operator-facing, read-only** consumer
reached via the `ClineMM: Open Diagnostics` quick pick and a deliberate file
dialog. It is NOT an agent-facing task-scoped passive-inspection interface and
is not exposed to a model's `run_commands`. So there is no already-authorized
task/agent-scoped passive-inspection interface that the incident command could
have used instead of an arbitrary shell read.
