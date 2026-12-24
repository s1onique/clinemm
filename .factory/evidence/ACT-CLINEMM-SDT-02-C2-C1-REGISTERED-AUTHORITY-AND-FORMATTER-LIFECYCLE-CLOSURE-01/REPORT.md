# ACT-CLINEMM-SDT-02-C2-C1-REGISTERED-AUTHORITY-AND-FORMATTER-LIFECYCLE-CLOSURE-01

TERMINAL DISPOSITION: **D2 SDT02_C2_C1_CORRECTION_OR_QUALIFICATION_PARTIAL**

Bounded source repairs delivered and witnessed; mandatory formal qualification
(W4 Dafny successor model + audit + executable correspondence + isolating
negative controls) and the committed evidence-tree/manifest closure are NOT
closed. Formatter admission/qualification remains HOLD for the affected route.

## Custody
- Repository: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
- Origin: git@github.com:s1onique/clinemm.git ; branch: main
- ENTRY_HEAD/TREE: 72f01ec92322f130dfef110b62c30b5c405d88ac / 63f315f78b8d11b6e3576a1e8434c3e7d96204ab
- SUBJECT_HEAD/TREE (this ACT's source commit): b78d0d7856b9da4f36d0ad9e18287fa2e3f59cc6 / 69dfe63229ad492e13c13a9ca52c57649647487b
- Protected stash preserved: stash@{0} SEP01-baseline-vscode
- Foreign worktrees under /private/tmp (prunable) NOT touched

## Toolchain (actual)
- bun: $HOME/.bun/bin/bun == /opt/homebrew/bin/bun, version 1.4.4 (exit 0)
- node: /opt/homebrew/bin/node -> Cellar/node/26.0.0 (not on default PATH)
- dafny: /run/current-system/sw/bin/dafny, version 4.11.0
- leamas: /usr/local/bin/leamas

## W0 findings (CONFIRMED_STRUCTURAL, pre-repair)
F1 P0 — formatDocumentIsOperationApproved wired from an option that no production
caller supplies; tool minted its own operationId; positive tests injected
{admitted:true}. AgentToolContext.toolCallId + .signal were available and ignored.
F2 P0 — executeNativeFormatter awaited requestProposal BEFORE applyPlan reached
the mutation registry; duplicate test counted only mutation dispatch.
F3 P0 — decideNativeFormatterAdmission called post-await with literal
activationEnabled:true / workspaceTrusted:true / subjectAvailable:true.
F4 P1 — providerWaitMs:5000 declared, never consumed; tool ignored context.signal.
F5 P1 — flattenProviderEdits used Number(...) coercion and materialized all raw
entries before the normalizer cap; accepted flat test-only shapes.
F6 P1 — host hardcoded {tabSize:2,insertSpaces:true} instead of editor.options.

## Repairs (bounded, one cycle)
- native-document-formatter.ts: refusal/outcome vocabulary provider_timeout,
  duplicate_pending, operation_conflict, capacity_reached, authority_unavailable;
  bounded NativeFormatterInvocationRegistry (reserve BEFORE provider, duplicate
  pending/terminal/conflict/capacity); awaitProviderWithinBudget (monotonic
  deadline + late result/rejection absorption); executeNativeFormatter reserves
  pre-provider, clamps providerWaitMs to frozen limit, pre-provider approvalBound
  gate, post-await REAL revalidation (activationEnabled/workspaceTrusted/
  isSubjectCurrent/isCancelled), no pre-await literals.
- native-document-formatter-vscode-host.ts: strictTextFieldEdits (no Number
  coercion, no flat passthrough, cap-before-traversal, finite non-negative safe
  integers, whole-proposal refusal); resolveEffectiveFormattingOptions (validated
  from real editor.options, fail closed on "auto"/strings); NATIVE_FORMATTER_
  EFFECTIVE_OPTIONS_LIMITS.maxTabSize=64; options captured before provider and
  bound into bindingIdentity; isSubjectCurrent; lineCount bound before snapshot
  walk; trustedOperationIdentity + invocationRegistry default + approvalBound.
- format-document-tool.ts: context.toolCallId as trusted operation id;
  context.signal as real invocation cancellation.

## Verified results (actual executed)
- tsc --noEmit (apps/vscode): exit 0
- vitest native-document-formatter.test.ts: 16 passed
- vitest sdt02c2c1.registered-formatter-lifecycle.test.ts: 20 passed
- repository-hygiene gate: exit 0 (26395 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths); host verification verdict verified
- extension-typecheck: exit 0; host verification verdict verified

## NOT CLOSED (exact reopen)
- W4 mandatory Dafny successor model sdt02c2c1.* (.dfy) not authored; dafny
  verify/audit not re-run; executable correspondence oracle and 3+ isolating
  negative controls not produced.
- The registered positive path cannot commit in production: no incumbent
  approval RECEIPT producer (isOperationApproved) exists in the production host
  wiring, so approvalBound now refuses authority_unavailable pre-provider
  (fail closed). A real receipt producer bound to the incumbent approval path
  is required for a positive registered commit.
- Evidence tree SHA256SUMS / full manifest not completed.

NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED ; ECONOMIC_EFFECT=UNMEASURED
NO_PUSH_NO_RELEASE_NO_VSIX=YES
