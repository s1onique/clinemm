# ACT-CLINEMM-VTK-AA-01-C2 — Source-to-Contract Map

Subject: `19c8feda1bae89b82ab785631171404607a76cd5` / tree `de8f41ca5d89877a56faa43a3f42c5a8cf9f9007`.
Model: `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` sha256 `640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9`.
All source claims below were read from the repository at this subject; they are SOURCE-DERIVED CLASSES, not a proof of runtime correspondence (C3).

## 1. Production decision classes (read at subject)

| Production source | Verdict | Model class | Ordinary manual YES sufficient? | Source location |
| --- | --- | --- | --- | --- |
| `host_hard_deny` (explicit deny rules, step 1) | `deny` | `Deny(RHardDeny)` | NO — hard deny never opens an approval UI; coordinator returns `{approved:false}` with no pending registration | `sdk/packages/core/src/runtime/command-policy/command-policy.ts:277`; `apps/vscode/src/sdk/sdk-interaction-coordinator.ts:497-501` |
| `execution_plan_invalid` (required hardened plan missing) | `deny` | `Deny(RHardDeny)` (abstract) | NO | `apps/vscode/src/sdk/sdk-tool-policies.ts` (`evaluateCommandToolApprovalWithPlan`) |
| `unknown_input` on malformed `cancel_command` | `deny` | `Deny(RHardDeny)` (abstract) | NO | `apps/vscode/src/sdk/sdk-tool-policies.ts` (`evaluateCancelCommandToolApproval`) |
| `host_mode_manual` | `ask` | `OrdinaryAsk(RModeManual)` | YES — manual approval card; user YES executes | `command-policy.ts:627-632` |
| `host_mode_safe_only_fallthrough` | `ask` | `OrdinaryAsk(RSafeFallthrough)` | YES (card). NOTE: the reformulation short-circuit may refuse an ASK-shaped decision WITHOUT opening a UI in safe-only mode (`isReformulatable` -> coordinator returns `{approved:false, reason}`); modelled as OrdinaryAsk class; C3 must establish whether that is a separate non-waivable refusal class | `command-policy.ts:620-626`; `reformulation-classifier.ts:268-292`; `sdk-interaction-coordinator.ts:507-541` |
| `host_workspace_path_authority` / `host_workspace_realpath_authority` (missing, failed, substituted or mismatched evidence) | `ask` | `OrdinaryAsk(RPathEvidence)` | YES — user-waivable through the approval card (the user explicitly authorises the command); evidence is never fabricated | `command-policy.ts:352-476` (root set equality, cwd equality, operand identity, realpath conformance) |
| `host_mktemp_temp_authority_unbound` | `ask` | `OrdinaryAsk(RTempEvidence)` | YES | `command-policy.ts` (temp-authority gate) |
| `risk_hard_floor` (R5 downgrade allow->ask) | `ask` | `OrdinaryAsk(RModelHint)`-class | YES (user is the gate) | `apps/vscode/src/sdk/sdk-tool-policies.ts` (`evaluateCommandRiskWithParser` disposition) |
| `unknown_input` (run_commands normalisation failure) | `ask` | `OrdinaryAsk(RNotEligible)` | YES | `command-policy.ts:82-95` |
| model `requires_approval` advisory hint | escalation only | `OrdinaryAsk(RModelHint)` | YES | `command-policy.ts` model-hint composition |
| `independentRequirement` (abstract) | — | `BlockedAsk(RIndependent)` | NO — only `SatisfyRequirement` (separate authenticated authority) progresses | **UNESTABLISHED in production**: no current seam emits an ASK that an ordinary YES cannot satisfy; production encodes non-waivable classes as DENY. The abstract negative class is modelled and proven, its mapping is explicitly unestablished. |

## 2. Allowed responses, settlement and linearization

- Response classes: `Approve` (`yesButtonClicked`), `Reject` (`noButtonClicked`), `NonAnswer` (other responseType, e.g. `messageResponse`). Source: `sdk-interaction-coordinator.ts:1063-1117` (`resolvePendingToolApproval`).
- `messageResponse` leaves the pending approval OPEN and unresolved (same function, early return).
- A matching NO **settles**: `pendingToolApprovalResolve`/`pendingToolApprovalMessage` are cleared and the resolver is invoked with `{approved:false, reason}`; `recordDeniedToolApproval` is called. Model: `ValidRejection` -> `rejected` (terminal, no grant).
- A matching YES settles into the manual grant (`manualGranted`).
- Response identity: the pending record carries `{toolCallId, messageTs, toolName, decision, executionPlan}` and the coordinator holds a single pending approval slot (`pendingToolApprovalResolve`). Model: occurrence identity `(occId, fingerprint, ownerTask, ownerEpoch)` + per-pending interaction revision `pendingRev[o]`; freshness is DERIVED from state (revision equality), not a caller-supplied boolean.
- Dispatch linearization: `Dispatch` is the single irreversible admission (`sdk-interaction-coordinator` resolves the approval and the SDK executes the tool); post-dispatch `Revoke` is a no-op on the dispatch record (the existing cancellation contract governs the running job, not the admission record).
- Task teardown: `clearPending` -> `denyPendingToolApproval` denies the pending approval on teardown; model `SwitchIdentity` moves `activeTask`/`activeEpoch` so prior pending obligations are no longer active (neither answerable nor dispatchable).

## 3. Declared abstraction assumptions (C3 must establish production enforcement)

- A1 `activeTask`/`activeEpoch` are the live owner identity; a switch makes prior pending obligations stale.
- A2 task/epoch identities are not reused after a switch (epoch allocation is monotonic in production) — model permits arbitrary switches; C3 must verify no identity reuse re-enables stale responses.
- A3 the production coordinator serialises approvals through ONE pending slot; the model conservatively permits multiple pending obligations within the active task and keeps them disjoint.
- A4 `eligible=false` abstracts the unparseable/unknown-input class; production maps that to ASK for run_commands and DENY for malformed cancel input.
- A5 `allowRuleMatch` is mode-dependent (the ALL projection consults the DEFAULT allow-rule set); it is NOT claimed conserved by `Compose`.
- A6 the three ReplyKind classes are exhaustive for the coordinator response domain.
- A7 context flags are abstract identities: `roots` is a set of canonical root identities, `cwd` a canonical cwd identity, evidence is BOUND to `(roots, cwd, operand)`; concrete parsing/realpath facts are a C3 correspondence obligation.

## 4. C3 mapping roster (unresolved in C2)

1. Real controller selection of the decision (the model's `Decide` precedence vs `evaluateCommandPolicy` plus R5/V2 layers).
2. Real response binding/admission and IRREVERSIBLE executor dispatch (C1 counted coordinator results, not executor invocations).
3. True UI / committed projection correspondence (model projection is a read-only set + revision guard).
4. Task/epoch switch and cancellation/retry correspondence (`clearPending`/`denyPendingToolApproval`, background jobs).
5. Root/realpath/operand evidence identity facts from `buildPathAuthorityEvidence`.
6. Production-layer mutation enforcement for the proof-only mutant families.
7. Canonical VTK registration/gating of AA (NOT done in C2).
