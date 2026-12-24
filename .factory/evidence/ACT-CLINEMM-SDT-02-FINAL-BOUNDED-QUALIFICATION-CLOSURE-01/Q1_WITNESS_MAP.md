# Q1 — Production approval producer → registered consumer & target-authority map

Test file: `apps/vscode/src/sdk/sdt02c2c1c1.final-approval-authority.witness.test.ts` (5 tests, all green).
Evidence class: SYNTHETIC_REAL (controlled editor transport, membership clock, approval-decision fixture).

## Tested seam (exact)
- Producer: `createNativeFormatterApprovalProducer(rawApproval, grants)` in
  `apps/vscode/src/sdk/native-formatter-approval-grants.ts` — the incumbent
  `requestToolApproval` closure extracted verbatim from `VscodeSessionHost`.
- Grant store: `NativeFormatterApprovalGrantStore` (real).
- Registration/dispatch: `createVscodeExtraTools(mcpHubStub, { cwd, resolveWorkspaceTrust,
  formatDocumentIsOperationApproved, formatDocumentRegistry, formatDocumentEditorModule })`
  in `apps/vscode/src/sdk/vscode-runtime-builder.ts` → registered `format_document`
  tool → `tool.execute({path}, {agentId, iteration, signal, toolCallId})`.
- Consumer: host adapter `createVscodeNativeFormatterHost` → guarded revision-conditional
  adapter → controlled buffer effect. The default companion registry is NOT injected.
- Fixtures only: approval boolean, editor transport (`makeModule`/`makeEditor`),
  mitigation toggles (trust/cancel). The grant is NEVER minted below the wrapper.

## Witnesses
| # | Name | Observation | Result |
|---|------|-------------|--------|
| 1 | POSITIVE | provider=1 (only `executeFormatDocumentProvider`), mutation=1, outcome=committed, buffer="FORMATTED", no save | PASS |
| 2 | NEGATIVE bundle | denial / no-identity / wrong-call / revoked: provider=0, mutation=0; approved control still provider=1, committed | PASS |
| 3 | ACROSS AWAIT | trust revoked while provider pending → provider=1, mutation=0, outcome=workspace_untrusted (recheck at guarded effect) | PASS |
| 4 | EXACT REPLAY | same trusted call observes original terminal result; provider=1 total, mutation=1 total (≤1 per logical op) | PASS |
| 5 | SCOPE (pre-provider) | lexically-in-root but canonically-outside symlink-escape target → provider=0, mutation=0, outcome=rejected_refused | RED→GREEN |

## Minimal production repair (RED→GREEN)
- RED pre-fix: the SCOPE discriminator dispatched the opaque provider (provider=1) because
  the only pre-provider gates were activation/trust/approvalBound/budget; `evaluateEditMutationScope`
  (the incumbent canonical repository-scope authority) was consumed ONLY at the guarded effect,
  and the host adapter did lexical `path.resolve` containment only.
- Bounded fix: consume `evaluateEditMutationScope("editor", { path }, workspaceRoot)` at the
  pre-provider boundary in `apps/vscode/src/sdk/native-document-formatter-vscode-host.ts`
  (same evaluator the guarded effect validates with; no second path policy). Refuses with
  `rejected_refused` before any provider dispatch.
- GREEN post-fix: provider=0, outcome=rejected_refused; 93/93 focused tests green.
- A grant is a record of the incumbent decision, NOT a new grant of scope.
