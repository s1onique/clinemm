# 02 — W2 frozen formatter contract, W3 registered consumer

## Frozen invocation contract

| Boundary | Frozen contract |
| --- | --- |
| Tool / invocation | `format_document` (`FORMAT_DOCUMENT_TOOL_NAME`), explicit single-document action. Input = `{ path: string }` strict (workspace-relative). Host mints `operationId` (`${Date.now()}-${counter}` or host-supplied); never model-supplied. No provider/executable/args/config/destination from the model. |
| Authority class | Write-class entry in `sdk-tool-policies.ts`; reuses incumbent write-scope authority (`evaluateEditMutationScope` via the guarded adapter), per-operation approval, editor workspace trust and provider route. No new grants. |
| Subject | ONE already-open ordinary workspace `file` `TextEditor`/`TextDocument` resolved by `findVisibleEditorForPath` + `isOrdinaryOpenWorkspaceDocument`; canonical URI + incarnation via `documentIncarnationOf`. No untitled/virtual/closed/cross-file. |
| Baseline | Immutable snapshot captured BEFORE the provider await: `{documentUri, documentIncarnation, version, lineLengths, text, eol}` via `snapshotOf`. Disk revision != buffer revision (buffer only). |
| Provider | ONE fixed host command `vscode.executeFormatDocumentProvider(uri, {tabSize:2, insertSpaces:true})` in `hosts/vscode/document-format-host.ts` (`EXECUTE_FORMAT_DOCUMENT_PROVIDER`). Provider identity is UNKNOWN (public API limitation). |
| Proposed edits | Untrusted data normalized by `normalizeProviderResult` (`undefined/null→no_result`, `[]→no_edits`, malformed/oversized→`failed`), validated by incumbent `validateRevisionConditionalProposal` against the FROZEN baseline `lineLengths` (ranges, overlap, equal-start, UTF-16 lengths, EOL/resource). CR-bearing (EOL-changing) edits refused as `unsupported_eol` → `proposal_invalid`; plan domain NOT broadened. |
| Across await | Admission re-decided against the frozen baseline; if version/subject/authority moved or cancellation observed → `rejected_stale` / refusal, no rebase, no recapture. |
| Apply | `applyRevisionConditionalVscodeEdit` with the ORIGINAL frozen `expectedVersion` and validated plan; same scope/operationId; at most one admitted effect. No `fs.writeFile`/`WorkspaceEdit`/save fallback. |
| Result | `NativeFormatterOutcome` distinguishes `committed` / `no_op` / `accepted_change_unknown` / `rejected_stale` / `rejected_refused` / `rejected_unknown` / `indeterminate` / `cancelled` / `unavailable` / `provider_no_result` / `no_edits_offered` / `proposal_invalid` / `activation_disabled` / `workspace_untrusted` / `subject_unavailable`. No raw document text in the result. |
| Lifecycle | One provider request + at most one mutation dispatch per declared operation lifetime, including replay/duplicates before and after provider or ack. Incumbent bounded registry; capacity fail-closed. |
| Buffer/disk | Editor-buffer formatting only; no implicit save; no disk-write claim. |

## Frozen limits (`NATIVE_FORMATTER_LIMITS`)

Reuses adapter caps (never wider): `maxProposalEdits`, `maxNewTextCharsPerEdit`,
`maxTotalNewTextChars`, `maxLineCount` from `REVISION_CONDITIONAL_LIMITS`; plus cooperative
`providerWaitMs = 5000` (host-observed cooperative budget, not hard interruption).
Shape/size bounded at `normalizeProviderResult` ingress before deep validation.

## W3 actual registered tool / host / profile

* Tool: `apps/vscode/src/sdk/format-document-tool.ts` → `createFormatDocumentTool`
  (`@cline/shared` `createTool`, zod strict schema). Description states honest outcomes.
* Pure relation: `apps/vscode/src/sdk/native-document-formatter.ts`
  (`decideNativeFormatterAdmission`, `executeNativeFormatter`, `normalizeProviderResult`,
  `composeNativeFormatterRefusalOutcome`, `composeNativeFormatterAdapterOutcome`).
* Host adapter: `apps/vscode/src/sdk/native-document-formatter-vscode-host.ts`
  (`createVscodeNativeFormatterHost`) over `@/hosts/vscode/document-format-host` and the
  incumbent `applyRevisionConditionalVscodeEdit`.
* Host bridge: `apps/vscode/src/hosts/vscode/document-format-host.ts`
  (`EXECUTE_FORMAT_DOCUMENT_PROVIDER`, `findVisibleEditorForPath`,
  `dispatchFormatDocumentProvider`) — dedicated because `vscode-api.grit` forbids
  `executeCommand` / `visibleTextEditors` in `src/sdk`.
* Registration: dogfood feature `format-document` in `dogfood-feature-profile.ts`
  — `classification: DOGFOOD_DEFAULT_ON_QUALIFIED`, `behaviour: CHANGES`,
  `authorityImpact: SECURITY_OR_AUTHORITY`, `overrideEnvVar: CLINEMM_FORMAT_DOCUMENT`,
  `stableDefault: false`, `dogfoodDefault: true`, `dogfoodOnly: false`, justification
  recorded. `FORMAT_DOCUMENT_FEATURE_ID` + `formatDocument` effective state +
  `resolveFormatDocumentEnabled()` in `dogfood-feature-activation.ts`; feature-gated wiring
  in `vscode-runtime-builder.ts`. Write-class entry in `sdk-tool-policies.ts`.
* Activation/defaults: `CLINEMM_RUNTIME_PROFILE=dogfood` alone makes `format_document`
  reachable; `CLINEMM_FORMAT_DOCUMENT=1|0` operator override wins in either direction;
  stable profile OFF (public tool set unchanged).
* Disabled host/flag: activation gate runs BEFORE any provider call or mutation
  (`executeNativeFormatter` step 1); a disabled/untrusted route returns before dispatch.

## W3 conservation

* No save, no `workspace.fs`, no `fs.writeFile`, no shell/`spawn`/`exec` in the formatter
  sources; the only `executeCommand` is the fixed proposal command in the host bridge.
* Ordinary editing unaffected; original authorized edit independently conserved; formatter
  is an EXPLICIT action, not a post-edit hook, not format-on-save.
* Seatbelt/scope/approval policy untouched; `REVISION_CONDITIONAL_LIMITS` unchanged.
* Source-level only: does NOT assert Seatbelt prevents editor-buffer races or third-party
  provider side effects.
