# ACT-CLINEMM-HAA-03-01 — R1..R6 selected route and authority map

EVIDENCE CLASS: REAL_SOURCE (static, at ENTRY_HEAD `c0035a53b451f21a93b6664c82be95e6ef416ce7`).
NOT_LIVE. No new witness executed. Existing relevant tests executed once (raw/03-existing-tests.txt).

Legend: SELECTED = the ordinary production route through a read and a text edit;
CONDITIONAL = reachable only under a stated condition; ALTERNATE = a distinct
route that was enumerated but not witnessed; TEST_ONLY = fixture-only;
NOT_ESTABLISHED = no source or executed basis.

## Selected chain (R1 → R6)

```
[model] read_files request {path, start_line?, end_line?}
  → R1 SELECTED  createWorkspaceFileReadExecutor (apps/vscode/src/sdk/vscode-file-read-executor.ts:15-27)
        relative path resolved against workspace root; absolute + cline://cache/ pass through
  → R1 SELECTED  createFileReadExecutor (sdk/packages/core/src/extensions/tools/executors/file-read.ts:213-302)
        readTextWindow (:87-198): createReadStream(encoding) OR ToolResultCache (:223-235)
  → R2 SELECTED  model-visible coordinate = plain text lines (optional "N | " prefixes, :175-178),
        "[line truncated]" (:150), MAX_READ_LINES/MAX_READ_OUTPUT_CHARS caps (:143,:154),
        "[Showing lines X-Y of Z...]" notice (:193-197).
        NO revision / digest / file identity in the model-visible text.
        reportObservation (:297) puts an OPAQUE digest on an ADDITIVE non-model channel only.

[model] editor request {path, old_text?, new_text, insert_line?}
  → R3 SELECTED  EditFileInputSchema (sdk/packages/core/src/extensions/tools/schemas.ts:240)
        {path:string, old_text?: string (null→undefined), new_text:string, insert_line?: coerced int|null}
        — no revision/digest/anchor field exists in the schema.
  → R3 SELECTED  createEditorTool (sdk/packages/core/src/extensions/tools/definitions.ts:1219-1290)
        validateWithZod; retryable:false; maxRetries:0; editorTimeoutMs default 30000;
        calls executor(validatedInput, cwd, context)  (name "editor" at :1227)
  → R4 CONDITIONAL (incumbent authority, NOT re-derived here)
        AgentRuntime.requestToolApproval (sdk/packages/agents/src/agent-runtime.ts:13484; invoked :13378)
        → this.interactions.handleRequestToolApproval (SdkController.ts:2934 wiring)
        → occurrence-bound approval identity (HAA-01-C1: mintApprovalRequestId /
          approvalRequestIdentityMatches / isBoundApprovalDecisionResponse)
        → auto-approve lattice for editor (editor-auto-approval-policy.ts:66 extractEditTargets,
          isEditTool sdk-tool-policies.ts:100, isToolAutoApproved :1086)
        The reviewed object is the RAW edit argument (toolCall.input). An await boundary exists
        between approval and dispatch.
  → R5 SELECTED  editorExecutor override (SdkController.ts:2937 and :3072)
        → SdkDiffEditCoordinator.executeEditorTool (sdk-diff-edit-coordinator.ts:118-144)
        → fallbackEditorExecutor = createEditorExecutor() (sdk-diff-edit-coordinator.ts:86)
        → createEditorExecutor (editor.ts:385-504) → runEditorOperation (:509-561):
             insert_line != null  → insertInFile      (:332-380)  NO preimage check
             !fileExists          → createFile        (:208-249)  unconditional write
             old_text == null     → EditOperationError invalid_patch (:537-550)
             else                 → replaceInFile     (:260-330)
  → R5 DECISIVE BOUNDARY  replaceInFile:
        :269  const content = await fs.readFile(filePath, encoding)
        :270-272  detectLineEnding + normalize old/new to the file EOL
        :273  const occurrences = countOccurrences(content, normalizedOldStr)   ← LAST preimage check
        :275-280  occurrences === 0 → EditOperationError "text_not_found"
        :282-287  occurrences > 1  → EditOperationError "multiple_matches"
        :291  const updated = content.replace(normalizedOldStr, () => normalizedNewStr)
        :292-294  const pre = observation ? await observation.measurePreWrite(...) : undefined
                   (an AWAIT between the check and the write, only when a trace sink is attached)
        :295  await fs.writeFile(filePath, updated, { encoding })   ← EFFECT
        :328-329  return `Edited ${filePath}\n${createLineDiff(content, updated, maxDiffLines)}`
  → R6 SELECTED  tool result = the truncated line diff string above; createEditorTool wraps it
        {query: "edit:<path>", result, success:true, mutation?} (definitions.ts:1265-1275)
        DIAGNOSTIC ONLY (sink-guarded): observation.recordMutation / reportApplication /
        reportWriteVerification (edit-observation.ts:555 / :838 / :696) and the bounded
        read-back (edit-write-verification.ts:84) — they observe, never gate.
        The diff preview (sdk-diff-edit-coordinator.ts:244-271, 391-430) is a virtual document
        computed from a SEPARATE read at :252; it is cosmetic and is discarded on write.
```

### Value / authority handoffs

| Handoff | What crosses | Binding to source revision |
| --- | --- | --- |
| read → model | line-numbered text window + truncation notices | none (no revision, no digest in the text) |
| model → edit tool | `{path, old_text?, new_text, insert_line?}` | none (schema has no revision field) |
| edit tool → approval (R4) | the raw tool argument object | argument revision is incumbent-bound (HAA-01-C1 R06/I3); source revision is NOT part of the approved object |
| approval → executor | `(validatedInput, cwd, context)` | none |
| executor → write | freshly-read `content` + substring `old_text` uniqueness test | substring uniqueness only, on the read the executor itself just performed |
| write → result | `Edited <path>` + truncated line diff | post-hoc diff, not a precondition |
| write → observation | digests (`sha256` of content) on the additive channel | diagnostic only; absent sink ⇒ nothing observed |

## Explicit authority distinctions (observed)

- **Observed source revision** — the read returns no revision/version/etag; `documentVersion`
  exists only on the ALS `code_intelligence` result (code-intelligence-tool.ts:89-104), not on
  `read_files`.
- **Normalized edit argument revision** — the executor normalizes `old_text`/`new_text` to the
  file EOL at editor.ts:271-272; the approved object is the raw argument (pre-normalization).
- **Approved effect revision** — the incumbent occurrence-bound approval (HAA-01-C1) binds the
  tool-call occurrence and the argument digest; it does not bind a source revision.
- **Resulting source revision** — observable only via the diagnostic read-back
  (edit-write-verification.ts:84, `reportWriteVerification`), which is sink-guarded.
- **Content digest** — `digestContent` (editor.ts:48-50) is SHA-256 of the content string in
  UTF-8; used for the progress classifier, not for authorization.
- **Path identity** — `resolveFilePath` (editor.ts:109-132) is lexical (relative to cwd; absolute
  paths pass through). Canonicalization (`realpath`) exists only in the diagnostic
  `resolveEditDestination` (edit-target-resolution.ts:190) when a sink is attached.
- **In-memory editor version ≠ on-disk revision** — the selected writer never touches a VS Code
  TextDocument; it writes bytes with `node:fs/promises`. The diff preview is a virtual document.
- **Read-back is observation, not a precondition** — `measurePostWrite`/`reportWriteVerification`
  run after `fs.writeFile`; a failure there cannot undo or refuse the effect.
- **Text uniqueness, semantic resolution, revision binding, effect admission** are four
  separate obligations; only the first is enforced at the selected writer boundary.

## Alternate / other writers (enumerated, not witnessed)

| Route | Where | Status | Note |
| --- | --- | --- | --- |
| `apply_patch` | createApplyPatchExecutor (apply-patch.ts:626); writes at :464/:501/:533 | ALTERNATE | computePatchChanges reads current files (:286,:302) then writes without a revision precondition |
| `replace_in_file` / `write_to_file` / `apply_diff` | runtime-builder.ts:105-115 alias to `editor` | ALTERNATE (alias) | same selected editor writer |
| `delete_file` | in `isEditTool` (sdk-tool-policies.ts:100) | NOT_ESTABLISHED | no writer inspected here |
| terminal (run_commands / bash) | out of scope | ALTERNATE | explicitly not part of HAA-03 |

## Existing test inventory (scanned; executed once in raw/03-existing-tests.txt)

| Test file | Tests | Covers | Limitation |
| --- | --- | --- | --- |
| `sdk/packages/core/src/extensions/tools/executors/editor.test.ts` | 13 | create/insert/replace, EOL preservation, minimal diff, maxDiffLines truncation, `$`-literal insert, insert_line bounds | drives `createEditorExecutor` DIRECTLY — bypasses SdkController + approval + SdkDiffEditCoordinator; no stale/revision case |
| `sdk/packages/core/src/extensions/tools/executors/file-read.test.ts` | 19 | read_files windowing/truncation/line numbers/cache | no revision identity asserted |
| `sdk/packages/core/src/extensions/tools/executors/editor.realpath-authority.test.ts` | 7 | lexical traversal refusal, absolute-outside pass-through, symlink escape | path authority only; no revision case |
| `apps/vscode/src/sdk/sdk-diff-edit-coordinator.test.ts` | 43 | `computeNewEditorContent` semantics; preview open/close/linger/reveal; executor delegation | the executor is an injected fake (`fallbackEditorExecutor`), so the real writer is NOT exercised |
| `sdk/packages/core/src/extensions/tools/executors/edit-workspace-effect-trace01*.test.ts` | not run | destination scope, read-back verification, retained-change accounting | diagnostic trace only |
| `sdk/packages/core/src/extensions/tools/executors/edit-efficiency-trace01*.test.ts` | not run | observation/application correlation, revision churn | trace-channel only |

No existing test in the scanned set asserts a source-REVISION precondition or a stale-write
refusal on the selected editor writer.

## Evidence classes

- REAL_SOURCE: SRC-01..SRC-15 (paths, blobs, symbol lines verified on ENTRY_HEAD).
- STRUCTURAL: SRC-16, SRC-17 (incumbent/inherited evidence roots, referenced not re-executed).
- Executed: raw/03-existing-tests.txt — REAL_PRODUCTION_SEAM for the four executed files
  (`editor.test.ts` bypasses the coordinator; `sdk-diff-edit-coordinator.test.ts` injects a fake
  executor).
- NOT_ESTABLISHED: any write-time revision enforcement; any executed stale-write discrimination.
