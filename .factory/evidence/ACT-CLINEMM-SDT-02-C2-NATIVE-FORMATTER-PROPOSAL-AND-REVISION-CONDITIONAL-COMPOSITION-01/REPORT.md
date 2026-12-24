# REPORT — ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01

```
ACT_ID=ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
TERMINAL_DISPOSITION=D1 SDT02_C2_NATIVE_FORMATTER_SOURCE_QUALIFIED_DOGFOOD_HANDOFF_READY
ACTUAL_REPOSITORY_ROOT_ORIGIN_BRANCH=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth origin=git@github.com:s1onique/clinemm.git branch=main
ENTRY_HEAD/TREE=641cbe17ac2f2a1dbecbafb087930d341ed231c3 / cfd038064d1573b57d9dbceaa5af02785acaf2a6
SUBJECT_HEAD/TREE=see w5/final-identity.txt (this evidence-closure commit)
FINAL_HEAD/TREE=see w5/final-identity.txt (a commit cannot embed its own object id)
CUSTODY_PREDECESSOR_MANIFEST_AND_PROTECTED_STASHES=predecessor C1-C2 evidence manifest verified 27/27 OK here; adapter source byte-identical to predecessor FINAL at entry; stash@{0} SEP01-baseline-vscode preserved; four prunable foreign worktrees untouched; no active git operation
W0_ACTUAL_PROVIDER_HOST_AUTHORITY_AND_TOOL_REUSE_DISPOSITION=IMPLEMENT_MINIMAL — no native model-facing formatter tool existed at ENTRY; guarded conditional-mutation seams reusable; add the smallest native proposal adapter + one route over the qualified adapter; provider selection host-owned (vscode.executeFormatDocumentProvider), provider identity UNKNOWN, availability in future dogfood UNKNOWN
W0_NATIVE_ROUTE_BASELINE_RED_OR_REUSE=STRUCTURAL RED (no format_document / executeFormatDocumentProvider route at ENTRY); positive control = registered format_document admits a benign open document through the real admission→guarded adapter (focused suite)
W1_IDENTITY_ENCODING_RED_GREEN_CANONICAL_DOMAIN_AND_COLLISION_ASSUMPTION=RED pre-fix UTF-8 collapsed U+D800/U+D801 to one digest (nc1 mutant, exit 1); GREEN UTF-16LE domain bumped sdt02c1c2.plan.v1→sdt02c2.plan.v2; keyA=3945f505… vs keyB=53521c46… distinct, astral distinct, same-plan same-key; shape validation rejects non-integer/non-string as bounded:false; SHA-256 collision-resistance ASSUMED (bounded retention), no crypto-injectivity claimed
W1_IMMUTABLE_OPERATION_ENVELOPE_CONSERVATION=freezeRevisionConditionalEnvelope copies operationId/documentUri/documentIncarnation/expectedVersion + frozen plan into a NEW object before any await; applyRevisionConditionalEdit freezes rawProposal first, so post-await registry/result fields refer to the captured identity
W2_FROZEN_FORMATTER_INVOCATION_SUBJECT_PROVIDER_BASELINE_LIMIT_AND_RESULT_CONTRACT=format_document strict {path}; host-minted operationId; one open ordinary file editor; immutable baseline before provider await; fixed host proposal command {tabSize:2,insertSpaces:true}; untrusted proposal normalized+validated vs frozen lineLengths; NATIVE_FORMATTER_LIMITS reuse adapter caps + providerWaitMs=5000; typed outcome vocabulary; buffer-only, no save
W3_ACTUAL_REGISTERED_TOOL_HOST_PROFILE_AND_AUTHORITY_CLASS=format_document tool (zod strict, @cline/shared createTool) in format-document-tool.ts; host adapter native-document-formatter-vscode-host.ts; host bridge hosts/vscode/document-format-host.ts; write-class in sdk-tool-policies.ts; dogfood feature format-document DOGFOOD_DEFAULT_ON_QUALIFIED / CHANGES / SECURITY_OR_AUTHORITY / override CLINEMM_FORMAT_DOCUMENT / stableDefault false / dogfoodDefault true; feature-gated wiring in vscode-runtime-builder.ts
W3_PRE_PROVIDER_BASELINE_VALIDATION_AND_GUARDED_MUTATION_COMPOSITION=baseline captured before provider; decideNativeFormatterAdmission validates proposal vs frozen baseline via validateRevisionConditionalProposal; admitted plan composed into applyRevisionConditionalVscodeEdit with ORIGINAL expectedVersion; no recapture/rebase; no fs.writeFile/WorkspaceEdit/save fallback
W3_OPERATION_LIFECYCLE_ACKNOWLEDGEMENT_AND_NO_SAVE_CONSERVATION=one provider request + at most one mutation dispatch per operation; incumbent bounded registry capacity fail-closed; no blind retry; disabled/untrusted returns before provider; no save, no workspace.fs, no shell; ordinary edit independent
W4_DAFNY_MODEL_FILE_SHA256_THEOREMS_AND_ASSUMPTIONS=tools/formal-verification/verification/sdt02c2.native-formatter-composition.dfy (sha256 bb149dc09407e1388baa54f819da4e3b0a82f57ae20b84194c431c4884f6a792); includes frozen C1-C2→C1-C1 models; F1..F6 + witnesses; assumptions: GuardedHostPremise inherited, provider identity UNKNOWN, SHA-256 collision-resistance assumed; no assume/axiom/verify false
W4_DAFNY_VERSION_VERIFY_AUDIT_COUNTS_EXITS=dafny 4.11.0; verify 34 verified 0 errors exit 0; audit 0 findings exit 0
W4_PREDECESSOR_ORACLE_LINEAGE_AND_NEW_PRODUCTION_COMPOSITION_CORRESPONDENCE=C1 98 / C1-C1 117 / C1-C2 24-delta lineage conserved (frozen models included, not rewritten); new harness oracle-rows-c2.txt vs real-production observed-rows-c2.txt EXACT match 22/22 rows
W4_ISOLATED_NEGATIVE_CONTROL_RESULTS=nc1 old UTF-8 encoding (surrogate collapse) exit 1; nc2 baseline recapture overwrites newer operator text exit 1; nc3 false-success promotion (provider-absent→committed/no_op) exit 1; each discriminating
W4_INCUMBENT_MANDATORY_FORMAL_CQ_REGISTRATION_IF_APPLICABLE=NOT APPLICABLE — proof-coverage census guard has no caller in any mandatory gate; predecessor sdt02c1c2 models tracked unregistered while host gates pass; no registration edit, no second CQ infrastructure
W5_ACTUAL_REGISTERED_ROUTE_AND_POSITIVE_NEGATIVE_WITNESSES=focused 57/57 (16 new formatter + 41 predecessor adapter); registered format_document end-to-end admitted effect; no shell/save/other-document mutation; schema/tool-name/profile registered
W5_STALE_AWAIT_IDENTITY_AUTHORITY_INVALID_PLAN_AND_DUPLICATE_WITNESSES=baseline change during await → rejected_stale (no rebase); same-URI reopen/authority unavailable refused; invalid/malformed/overlap/equal-start/oversized/cross-doc/unsupported-EOL → proposal_invalid no partial apply; pending duplicate + same-id changed-plan refused; identity RED→GREEN; envelope frozen across awaits
W5_PROVIDER_NO_RESULT_TIMEOUT_CANCEL_ACK_AND_NOOP_CHANGE_UNKNOWN_WITNESSES=undefined/null→provider_no_result; []→no_edits_offered; proven no-op→no_op; disabled/untrusted/provider-throw handled; cooperative cancel discards late proposal; accepted-change-unknown and indeterminate kept distinct
W5_PROFILE_REGISTRATION_EXISTING_EDIT_AND_NO_SHELL_SAVE_REGRESSIONS=dogfood profile reachable via CLINEMM_RUNTIME_PROFILE=dogfood; CLINEMM_FORMAT_DOCUMENT override wins; stable profile OFF; no model-command shell fallback; no extra grants; no auto-save; 41 predecessor adapter tests pass
REGRESSION_TESTS_AND_MANDATORY_HOST_GATES=focused 57/57 exit 0; dafny verify 34/0 exit 0; dafny audit 0 exit 0; correspondence 22/22; nc1-3 exit 1 as expected; repository-hygiene exit 0; extension-typecheck exit 0; dogfood-feature-conservation OK (10 switches) — see w5/*.log
EVIDENCE_ROOT_AND_SHA256SUMS=.factory/evidence/ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01/ + SHA256SUMS (verified in w6/manifest-verify.txt)
WORKTREE_FINAL_STATE=see w5/final-identity.txt; ACT-owned source/tests/proof/evidence committed locally; no push
PRODUCTION_DELTA=apps/vscode/src/sdk/{revision-conditional-editor-mutation.ts (W1 identity+envelope), native-document-formatter.ts (new), native-document-formatter-vscode-host.ts (new), format-document-tool.ts (new), native-document-formatter.test.ts (new), dogfood-feature-profile.ts, dogfood-feature-activation.ts, sdk-tool-policies.ts, vscode-runtime-builder.ts}, apps/vscode/src/hosts/vscode/document-format-host.ts (new), tools/formal-verification/verification/sdt02c2.{native-formatter-composition,correspondence-harness}.dfy (new), evidence root
HOST_GUARD_AND_PROVIDER_SOURCE_PREMISES_AND_LIMITS=guarded receiving-side edit premise is the C1-C2 source-bound premise (not re-proved here); provider identity UNKNOWN via public API; provider side effects not isolated; no save/disk atomicity; Seatbelt concurrency not claimed; cooperative cancellation only, no hard interruption; fixture after-capture rejection labelled SYNTHETIC_REAL
NATIVE_TESTBED_REQUIRED=NO
NATIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD_HANDOFF_AND_ACTIVATION=GO — tool format_document; CLINEMM_RUNTIME_PROFILE=dogfood (or CLINEMM_FORMAT_DOCUMENT=1); benign example: "Format the open file src/index.ts with the editor formatter" on an authorized already-open ordinary document; observe committed/no_op vs provider_no_result/no_edits_offered via the tool result and adapter receipts; provider/adapter dispatch is a native edit, NOT a shell command
LIVE_QUALIFICATION=NOT_EXECUTED
ECONOMIC_EFFECT=UNMEASURED
NO_PUSH_NO_RELEASE_NO_VSIX=true
CHP_DRIFT_REVIEW_LEAD=tool.formatters
UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=native provider availability and which provider answers are UNKNOWN/LIVE_UNOBSERVABLE; native receiving-side guard witness NOT_EXECUTED — ordinary operator dogfood is the intended route
NEXT_ACT_ADMISSION=none — SDT-02 closes as a useful native formatting capability under ordinary operator dogfood (no standalone adapter correction sequel, no testbed infrastructure)
```

## Dogfood handoff

* Tool/action name: **`format_document`** (input `{ "path": "<workspace-relative open file>" }`).
* Primary host/profile activation: `CLINEMM_RUNTIME_PROFILE=dogfood` makes it reachable;
  `CLINEMM_FORMAT_DOCUMENT=1` (or `=0` to disable) is the operator override. Stable profile
  stays OFF.
* How to tell native proposal/adapter dispatch from shell: the tool never emits a shell/
  formatter command; the dispatch is the fixed host proposal command
  `vscode.executeFormatDocumentProvider` followed by the guarded `boundEditor.edit(...)`
  adapter. A `committed` outcome is a proven changing buffer edit; `no_op` a proven no-change;
  `provider_no_result` / `no_edits_offered` mean NO formatting was applied.
* The operator builds/installs the future VSIX manually; this ACT required no VSIX, no
  install, no GUI launch, no testbed.

## Evidence classes

* REAL_PRODUCTION_SEAM / SYNTHETIC_REAL: focused suite, W1 identity probe, observed-rows
  emitter, negative-control mutants.
* STRUCTURAL: source-level conservation, host guard premise, provider identity UNKNOWN.
* NATIVE / LIVE: none executed in this ACT.

