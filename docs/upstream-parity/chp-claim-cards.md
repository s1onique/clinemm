# CHP claim cards (generated)

**GENERATED — do not edit.** One card per qualified comparison in
`factory/inventories/harness-parity/capabilities.json`.

Evidence type is source-level (STATIC_PRODUCTION_PATH at the pinned trees).
It is NOT executed-test, real-production-seam or live evidence; executable
witnesses for consequential claims are CHP-03 work.

## `context.compaction.objective` — Objective/next-move preservation in compaction

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: downstream turns read compacted working context, saved messages remain intact, and the facts the policy requires to survive are still available to the consumer
- Common contract dimensions: compaction produces a derived working context rather than rewriting the canonical transcript; a background/automatic path exists alongside the manual path; the consumer of the working context is a separate seam from the summariser
- Differing contract dimensions: ClineMM: the VS Code SdkCompactionCoordinator persists the compacted sidecar without replacing the canonical transcript; hep-compaction-shadow observes the compaction policy; a Dafny model of compaction fact conservation exists as FORMAL_MODEL only, with no runtime-evidence claim here; OpenCode: SessionCompaction/SessionContext layer nodes and a background compaction module implement automatic and manual compaction with its own context assembly
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/compaction.ts` (ACTIVATION, d9f068fc122b); `opencode-v2.6.6:packages/core/src/session/compaction-background.ts` (CONSUMER, 511d58d91809); `opencode-v2.6.6:packages/core/src/session/context.ts` (ACTIVATION, 97e16f908155)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-compaction-coordinator.ts` (ACTIVATION, ea2c7bcf1b60); `clinemm-current:apps/vscode/src/sdk/sdk-compaction.ts` (CONSUMER, 816d96449b33); `clinemm-current:apps/vscode/src/sdk/hep-compaction-shadow.ts` (POLICY_DECISION, 76424291510c); `clinemm-current:tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy` (FORMAL_MODEL, b647e1d5a60b)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `policy.permissions` — Allow/ask/deny tool permissions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the governed tool call proceeds, prompts the operator for approval, or is refused
- Common contract dimensions: a host-owned permission decision gates a governed tool invocation before its effect; allow / ask / deny outcome classes, with deny authoritative; rules are evaluated by the harness, not by the model; the gate sits on the wired default path at the pinned trees (OpenCode: tool leaves call permission.assert and Permission.node is in the instance layer graph; ClineMM: SdkController.startNewSession builds toolPolicies from AutoApprovalSettings when no host override is supplied)
- Differing contract dimensions: OpenCode: a declarative composable Policy (rules / override / fallback) over Ruleset{action,resource,effect} with Wildcard matching; evaluate() falls back to effect ask when no rule matches and evaluateAll combines resources under the deny>ask>allow lattice; an Unattended ruleset settles asks nobody is present to answer; a ManagedPolicy overlay and a V1-config permission migration path feed the effective ruleset (packages/core/src/config/normalize.ts); ClineMM (VS Code extension host): an adapter maps AutoApprovalSettings onto SDK toolPolicies, forcing requestToolApproval for governed tools and routing command tools through the canonical host evaluateCommandPolicy (per-command resolution plus lattice aggregation; the model requires_approval hint is advisory escalation only); edit auto-approval goes through classifyEditTarget / evaluateEditAutoApprovalForRequest (editor-path-authority.ts)
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/permission/policy.ts` (POLICY_DECISION, 5f837d2bcf22); `opencode-v2.6.6:packages/core/src/permission.ts` (CONSUMER, 97925518efec); `opencode-v2.6.6:packages/core/src/tool/plugin/read.ts` (CONSUMER, 9c8d8e8c7546); `opencode-v2.6.6:packages/core/src/config/normalize.ts` (CONFIG_DEFAULT, 59391d856374); `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-tool-policies.ts` (REGISTRATION, 9f7da73b04d5); `clinemm-current:apps/vscode/src/sdk/sdk-session-lifecycle.ts` (CONSUMER, 28e33be0bfa7); `clinemm-current:apps/vscode/src/sdk/editor-path-authority.ts` (POLICY_DECISION, c4655719aa27); `clinemm-current:sdk/packages/core/src/runtime/command-policy/command-policy.ts` (POLICY_DECISION, 082a249a41e6); `clinemm-current:apps/vscode/src/shared/AutoApprovalSettings.ts` (CONFIG_DEFAULT, 9a8a2b7517ac)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.completion.elm` — Mandatory Elm completion decision on selected VS Code path

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: completion is authorized only when computeHoldReasons is empty; otherwise a HoldCompletion effect is raised and TaskCompletionCommitted is rejected with TaskCompletionCommittedWhileHeld
- Differing contract dimensions: ClineMM: an executable Elm kernel separates completion authority (before commit) from presentation authority (after commit), carries an explicit Violation/HoldReason vocabulary and unconsumedOwnedTerminalCount accounting; OpenCode: no completion-qualification gate exists in the declared perimeter - a turn ends when the model and its tools end
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts` (NEGATIVE_SEARCH, be3748bcea2d)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/elm/completion-authority/src/Authority.elm` (POLICY_DECISION, 9f5d5229c265); `clinemm-current:apps/vscode/elm/completion-authority/src/Domain.elm` (STRUCTURAL, b907a49a721b); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts` (CONSUMER, edc0f06c2ace); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts` (ACTIVATION, 7baaa2ff0965)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.twl` — Task work-ledger with host-owned qualification

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: obligations that are open constrain tool admission, model composition or completion; settled obligations no longer do
- Common contract dimensions: outstanding work is persisted with an identity and a lifecycle rather than held only in model context; restart/recovery reads the persisted records back; consumers consult the persisted state before admitting further work
- Differing contract dimensions: ClineMM: an Elm task-work-ledger (Transition/Codec) plus host modules (activation-policy, before-tool-admission, before-model-composition, committed-subject-qualification) treat obligations as completion-affecting and qualification-bearing; OpenCode: SessionInbox (durable drizzle-backed inbox queue) and Job/recovery outstanding items persist pending inputs and background jobs for delivery and restart, not host-qualified completion obligations
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ACTIVATION, aac327795388); `opencode-v2.6.6:packages/core/src/job.ts` (ACTIVATION, a53f89edfb60); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (STATE_PERSISTENCE, 973d75bb0246); `opencode-v2.6.6:packages/core/src/session/background.ts` (CONSUMER, 06aeaba6e163)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/elm/task-work-ledger/src/Transition.elm` (POLICY_DECISION, 6d5e79fbc083); `clinemm-current:apps/vscode/elm/task-work-ledger/src/Codec.elm` (STATE_PERSISTENCE, f369357dd1bb); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (ACTIVATION, d08a3a63057a); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` (CONSUMER, af8ed036cfaf); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` (CONSUMER, a33778c9a7e9)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.formal` — Dafny models and executable correspondence/adversarial packaging gate

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a route is qualified only when the model, the correspondence binding and the mutant/coverage obligations are satisfied; otherwise the gate withholds qualification
- Differing contract dimensions: ClineMM: Dafny models (for example tools/formal-verification/verification/aa01.auto-approval-authority.dfy) plus an executable correspondence/mutant packaging gate (aa01c3c4.correspondence.ts, gate/vtk-qualify.ts, gate/kernels.ts) bind a model to a selected production route; OpenCode: no formal model and no correspondence gate were found in the declared perimeter
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/ai/test/fixtures/recordings/meta-video/generates-a-video.json` (NEGATIVE_SEARCH, 6e7baa61d1f8)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:tools/formal-verification/gate/vtk-qualify.ts` (ENTRYPOINT, 8972a657af7d); `clinemm-current:tools/formal-verification/gate/kernels.ts` (POLICY_DECISION, d63d92957af2); `clinemm-current:tools/formal-verification/verification/aa01.auto-approval-authority.dfy` (FORMAL_MODEL, 4c2561382c90); `clinemm-current:tools/formal-verification/verification/aa01c3c4.correspondence.ts` (CONSUMER, 005a44e393c9)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.approval.revision` — Revision-bound tool approval identity

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: only a response bound to the still-live occurrence settles it; decline, stop and stale identities leave the invocation refused or unresolved
- Common contract dimensions: an approval is bound to a specific tool-invocation identity, not to the tool name; the host validates the response against live pending state before any settlement; decline and stop semantics are host-owned and distinct from approval
- Differing contract dimensions: ClineMM: an opaque occurrence-bound identity composed of sessionId, epoch, messageTs and toolCallId is minted by the host and validated before ANY settlement; messageTs comes from a monotonic minter so a settled occurrence can never be re-issued the same identity, and the pending record is cleared on settlement/teardown so a stale identity is inert; OpenCode: a permission request is identified by sessionID/agent plus a tool source {messageID, id}; replies carry allow/ask/deny/reject and a location close cancels outstanding requests
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/permission.ts` (POLICY_DECISION, 97925518efec); `opencode-v2.6.6:packages/core/src/tool/plugin/read.ts` (CONSUMER, 9c8d8e8c7546); `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/approval-request-identity.ts` (POLICY_DECISION, ffea12a46748); `clinemm-current:apps/vscode/src/sdk/tool-approval-denial.ts` (CONSUMER, 6ce950ae6018); `clinemm-current:apps/vscode/src/sdk/session-auto-approval.ts` (CONSUMER, 2251c3ca4c4a); `clinemm-current:apps/vscode/src/sdk/sdk-tool-policies.ts` (REGISTRATION, 9f7da73b04d5)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.admission.durable` — Durable job lifecycle persistence boundary

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the host can tell which work was admitted, which reached a terminal state and which terminal results remain unconsumed after restart
- Common contract dimensions: admitted work is persisted with an identity and a lifecycle, and read back on restart; terminal outcome and its consumption obligation are tracked separately from the running state; external effect uncertainty is not collapsed into success
- Differing contract dimensions: ClineMM: a host-owned durable job lifecycle store reconciles job lifecycle accounting with the observation obligation (the defect repaired was a FIFO reclaim that could destroy a terminal job whose observation obligation was still open) and folds consumed terminals out of the running count; OpenCode: a durable drizzle-backed session inbox (with migrations including inbox_wake_on_restart) and job recovery outstanding items persist pending inputs and background jobs for delivery and restart
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ACTIVATION, aac327795388); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (STATE_PERSISTENCE, 973d75bb0246); `opencode-v2.6.6:packages/core/src/job.ts` (STATE_PERSISTENCE, a53f89edfb60); `opencode-v2.6.6:packages/core/src/session/background.ts` (CONSUMER, 06aeaba6e163)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:apps/vscode/elm/background-notify-authority/src/Policy.elm` (POLICY_DECISION, c0f50d0a1deb); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts` (ACTIVATION, 7baaa2ff0965)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.continuation.cardinality` — Continuation-cardinality authority

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: exactly one settlement is accepted for an episode and any owed continuation is scheduled or refused
- Common contract dimensions: a single owner serializes execution per task/session key; settlement of an episode is an explicit, once-only host decision; stop/interrupt semantics are distinct from settlement
- Differing contract dimensions: ClineMM: an Elm completion-continuation-control kernel plus continuation-cardinality-authority.ts compute completion authority before commit and presentation authority after commit, with scheduledContinuationCount and hold reasons; OpenCode: an Effect SessionRunCoordinator serializes runs per key with doorbell/peek/poke, interrupt/awaitIdle and draining settlement windows; InteractionSettlement cancels pending forms/permissions on session delete or move
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/run-coordinator.ts` (POLICY_DECISION, f6cc4f028171); `opencode-v2.6.6:packages/core/src/session/execution.ts` (ACTIVATION, c01fcfb2ae69); `opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts` (CONSUMER, be3748bcea2d)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/continuation-cardinality-authority.ts` (POLICY_DECISION, 5d5e8c5698b1); `clinemm-current:apps/vscode/elm/completion-continuation-control/src/Policy.elm` (POLICY_DECISION, 73023ae90a4a); `clinemm-current:apps/vscode/elm/completion-authority/src/Authority.elm` (POLICY_DECISION, 9f5d5229c265); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts` (ACTIVATION, 7baaa2ff0965)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.qualification.cq` — Continuous qualification substrate

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: stale evidence is reported as not-fresh and only the affected routes are selected for requalification
- Differing contract dimensions: ClineMM: registrations plus a freshness-status computation, an accepted-receipt index and a selective requalification selector bind evidence freshness to source identity; OpenCode: no evidence-freshness/selective-requalification substrate was found in the declared perimeter
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts` (NEGATIVE_SEARCH, bd74338bf2a2)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:tools/formal-verification/status/freshness-status.ts` (POLICY_DECISION, dad363eee70a); `clinemm-current:tools/formal-verification/status/selective-requalify.ts` (POLICY_DECISION, a178672ce51c); `clinemm-current:tools/formal-verification/status/registrations.ts` (REGISTRATION, 9ae99cf53520); `clinemm-current:tools/formal-verification/status/ci-qualification.ts` (ENTRYPOINT, c323c6ecd9fa); `clinemm-current:tools/formal-verification/status/accepted-receipts.index.json` (STATE_PERSISTENCE, dd433b78e593)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.resource.admission` — Resource admission control

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: work beyond the envelope is refused; model/provider requests, cache usage and cost are reported separately from useful work
- Common contract dimensions: admission of model work is bounded by a host-owned limit, not by the model; token/cache usage and cost accounting are separated from the admission decision; operator configuration governs the bound rather than in-task input
- Differing contract dimensions: ClineMM: operator resource limits are read only from the operator process environment (nothing in a task, prompt or model response can supply or raise them) and are now DEFAULT ON for the logical-request dimension, with a finite default envelope per task resolved through the dogfood feature profile/activation seam; OpenCode: a UsageLimits layer node plus packages/ai cost and cache-policy modules account for provider usage and caching; their admission bound is not the same operator-owned task envelope
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039); `opencode-v2.6.6:packages/ai/src/cost.ts` (CONSUMER, 8e7d5b7f4916); `opencode-v2.6.6:packages/ai/src/cache-policy.ts` (POLICY_DECISION, 8ca0ad0177f0)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/operator-resource-limits.ts` (POLICY_DECISION, 9cd8b28ebf93); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-activation.ts` (ACTIVATION, 2f9ce83ac57d); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-profile.ts` (REGISTRATION, fb952694d3ad)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.baseline` — Baseline-relative verification of pre-existing failures

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a pre-existing failure is classified as baseline-relative with the baseline identity and coverage that bound it; a new failure is not excused
- Differing contract dimensions: ClineMM: task-work-ledger baseline-relative-decision/observation modules plus the Elm codec bind a failure to a baseline observation and coverage; OpenCode: no baseline-relative verification authority was found in the declared perimeter
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/context-usage.ts` (NEGATIVE_SEARCH, 25f1a204f823)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts` (POLICY_DECISION, c58eb6a6b7a3); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts` (CONSUMER, 9310936bfbbb); `clinemm-current:apps/vscode/elm/task-work-ledger/src/Codec.elm` (STATE_PERSISTENCE, f369357dd1bb); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (ACTIVATION, d08a3a63057a)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

