# ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01

## W0/W1 window report — partial delivery, truthful residual (D2)

Date: 2026-12-31 · Short ID: ALM-05

### Custody

| Fact | Value |
| --- | --- |
| Checkout root (host working dir) | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY_HEAD | `9755c428d1dbcb249b6c57c04e4e4cabf9b1c034` |
| ENTRY tree | `52349b6e1d280a20b7108cce870c7f7d73f3972b` |
| ENTRY status | clean (0 porcelain entries) |
| protected stash | `stash@{0}: On main: SEP01-baseline-vscode` (preserved, untouched) |

Note: the ACT names `/…/SPbNIX/clinemm` as the authorized checkout; the host
working directory and TWL evidence root for this session are
`/…/SPbNIX/clinemm-fourth`, same origin (`git@github.com:s1onique/clinemm.git`)
and same reported branch (`main`). Both paths exist. Work was performed in the
host-designated working directory.

### Real-seam RED — reproduced twice, independently, by the live host

The incident's exact refusal string was reproduced on the agent's OWN
`run_commands` tool calls, twice:

```
authority_not_established -- NOT a tool or system failure. Clarify with user before proceeding.
```

- Observed on a `grep -rIn --exclude-dir=… .` reconnaissance call.
- Observed again on a probe touching paths outside the workspace
  (`ls ~/.bun/bin`, `/opt/homebrew/bin`, `echo $PATH`).

Adjacent controls in the same session (same tool, same authority context):

- `echo probe-simple-ok` → executed.
- `git grep -n …` → executed.
- `git rev-parse`, `git status`, `git stash list` → executed.
- workspace-relative `ls node_modules/.bin` → executed.

So the refusal is command-scoped and host-decided; it is NOT a tool or system
failure, and no operator was asked.

So the refusal is command-scoped and host-decided; it is NOT a tool or system
failure, and no operator was asked.

### Actual source of the defect (established by reading production code)

| Stage | File | Fact |
| --- | --- | --- |
| Authority decision | `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js:3148` | compiled Elm kernel emits the closed refusal reason `authority_not_established` |
| Directive projection | `apps/vscode/src/sdk/alm03c2.learn-decision-cutover.ts:272-291` | any non-execute directive is a typed NON-INTERACTIVE refusal; `reason = decision.reason` |
| Host policy result | `apps/vscode/src/sdk/SdkController.ts:1363-1372` | returns `{ approved:false, decision:{ kind:"deny", reason: composedViaElm.reason, source } }`; no approval card is published |
| **Defect site** | `sdk/packages/agents/src/agent-runtime.ts:13892-13898` | `skipReason = approval.reason ?? …` then **unconditionally** appends `-- TOOL_REJECTION_SUFFIX` |
| Suffix literal | `sdk/packages/shared/src/llms/tools.ts:413-414` | `TOOL_REJECTION_SUFFIX = "NOT a tool or system failure. Clarify with user before proceeding."` |
| Model-facing result | `sdk/packages/agents/src/agent-runtime.ts:14202-14206` | `result = { output: { error: prepared.skipReason }, isError: true }` |
| Model-facing part | `sdk/packages/agents/src/agent-runtime.ts:14528-14548` | `{ type:"tool-result", output, isError }` |

The runtime ALREADY structured the host-deny vs operator distinction
(`selectControlPlaneOutcome({ hostDenied: approval.decision?.kind === "deny", … })`,
`agent-runtime.ts:13888-13891`) — but the model-facing TEXT did not use it, so a
host policy refusal was rendered with the operator-directed imperative.

The displayed result is therefore an ORDINARY TOOL RESPONSE whose `error` text
is a runtime-synthesised skip reason (`isError: true`) — not a genuine system
failure envelope and not a synthetic rejection event.

### W1 production repair landed (working tree only, not committed)

1. `sdk/packages/shared/src/llms/tools.ts` — new closed typed contract:
   - `POLICY_REFUSAL_STATUS = "policy_refused"`,
     `POLICY_REFUSAL_RECOVERY = "authorized_alternative_or_report_blocker"`;
   - `PolicyRefusal = { status, reason, executed:false, recovery }`;
   - `isHostPolicyRefusalReason` — bounded snake_case token
     (`^[a-z][a-z0-9_]{2,63}$`), explicitly not the operator-rejection
     sentence; free text, argv, paths and prose cannot cross it;
   - `createPolicyRefusal`, `decodePolicyRefusal` (strict, fail-closed: unknown
     status/recovery, non-`false` `executed`, foreign reason and non-object
     input all return `undefined` — never an allow, never an operator denial);
   - `formatPolicyRefusalMessage` — deterministic actor-neutral rendering:
     `Policy refused: <reason>. This operation was not executed. Continue only
     with independently authorized alternatives. If the required objective
     remains blocked, report its missing capability to the task owner.`
     No LLM call, no user identity, no "ask"/"clarify" imperative, no card.
2. `sdk/packages/shared/src/agent.ts` — additive optional
   `policyRefusal?: PolicyRefusal` on `AgentToolResult` and on
   `AgentToolResultPart` (the active model-facing part).
3. `sdk/packages/agents/src/agent-runtime.ts`:
   - new `PreparedToolExecution.policyRefusal`;
   - structural discriminator at the approval-denied branch
     (`approval.decision?.kind === "deny"` AND a bounded host reason token)
     produces the typed refusal + neutral text; EVERY other denial keeps
     `… -- TOOL_REJECTION_SUFFIX` byte-identically;
   - `executed:false` stamped only in the pre-executor `prepared.skipReason`
     branch (`toolExecutionInvoked` still `false` there), so no side effect can
     exist for the scoped occurrence; siblings keep their own results;
   - the typed refusal is carried onto the model-facing `tool-result` part.
4. `sdk/packages/shared/src/index.ts` + `index.browser.ts` — export surface.
5. `sdk/packages/agents/src/alm05.policy-refusal.test.ts` — NEW real-seam test
   driving `AgentRuntime` with a host `requestToolApproval` returning a host
   deny; asserts the typed result, zero executor starts, absence of the
   human-assuming instruction, byte-identical operator-decline control, and
   fail-closed decode controls.
