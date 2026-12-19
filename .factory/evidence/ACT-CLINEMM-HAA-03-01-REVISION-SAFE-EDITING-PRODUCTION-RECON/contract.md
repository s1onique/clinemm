# ACT-CLINEMM-HAA-03-01 — Frozen bounded contract (semantic, not an API schema)

ACT: source reconnaissance only. No production change, no new test, no formal model,
no live qualification. Names below are the discovered incumbent symbols at ENTRY_HEAD
`c0035a53b451f21a93b6664c82be95e6ef416ce7`.

## 1. Target subject

- **Selected tool / writer**: `editor` (createEditorTool, definitions.ts:1219) through
  SdkController's `editorExecutor` override (:2937/:3072) → `SdkDiffEditCoordinator.executeEditorTool`
  (sdk-diff-edit-coordinator.ts:118-144) → `createEditorExecutor` (editor.ts:385) →
  `replaceInFile` / `insertInFile` / `createFile`.
- **Authorized scope**: paths resolved by `resolveFilePath` (editor.ts:109-132): relative inputs
  confined to cwd; absolute inputs pass through (no containment check). Workspace/document scope
  authority belongs to the incumbent HAA-01/VTK-AA path-authority seam, not this contract.
- **Object identity / occurrence scope**: the only identity the selected writer uses is the
  lexical path + the exact `old_text` substring occurrence. No durable file identity
  (inode/realpath) and no occurrence identity is bound at the effect boundary.

## 2. Read evidence (available vs absent)

- **Available (model-visible, R2)**: the `read_files` text window — captured lines, optional
  one-based line-number prefixes, `[line truncated]`, MAX_READ_LINES/MAX_READ_OUTPUT_CHARS caps,
  `[Showing lines X-Y of Z...]`, and a `cline://cache/...` URI for cached results.
- **Absent**: source revision, content digest, durable file identity, and the observed-span
  binding that would let an edit re-verify it. Encoding is `utf-8` by default; EOL is normalized
  at write time to the file's detected EOL (`detectLineEnding`); a read strips `\r` (documented in
  editor.ts:139-142), which is why the writer re-normalizes.
- **Context completeness**: reads are capped and truncatable; a truncated read is distinguishable
  in the text but carries no revision. Retention across compaction is NOT_ESTABLISHED.

## 3. Prepared edit

- **Effective mutation plan**: `{path, old_text?, new_text, insert_line?}` validated by
  `EditFileInputSchema`; the executor turns it into one of: replace (`old_text` required, unique
  match), insert (`insert_line`), create (file absent).
- **Affected preimage**: for replacement = the full EOL-normalized `old_text` (exact bytes); for
  insertion = NONE; for create = NONE (intentional blind creation).
- **Ambiguous targets**: `occurrences === 0` → `text_not_found`; `occurrences > 1` →
  `multiple_matches` (both refuse before any write). This is text uniqueness, not target identity.
- **New files / truncation / whole-file writes**: `createFile` writes unconditionally; there is no
  whole-file-replacement precondition distinct from create; truncation of a read does not restrict
  what a later write may touch.

## 4. Admission (incumbent authority — unchanged)

- The approved object remains the raw edit argument, bound to the tool-call occurrence by the
  incumbent occurrence-bound approval identity (HAA-01-C1: `mintApprovalRequestId` /
  `approvalRequestIdentityMatches` / `isBoundApprovalDecisionResponse`); auto-approval is the pure
  `evaluateEditAutoApproval` lattice over (editFiles, editFilesExternally, target classification).
- **Semantic coordinate resolution is NOT approval.** A hash, digest, or location is evidence of
  byte identity, never permission. A materially different plan requires incumbent re-admission.

## 5. Effect precondition (named decisive boundary)

- **Decisive boundary**: `replaceInFile` (editor.ts:260-330) — specifically the unique-match test
  at `:273` on the freshly-read `content` from `:269`, before `content.replace` (`:291`) and
  `await fs.writeFile` (`:295`).
- **Enforcement scope actually present**: exact affected-range/preimage match (`old_text`) on the
  writer's own read. **NOT present**: strict revision equality against a model-observed revision;
  no optional safe rebase; no atomic CAS against an external writer (`fs.writeFile` is a plain
  write; the only post-check await is the diagnostic `measurePreWrite`).

## 6. Result

- The tool result is `Edited <path>` + a truncated line diff (`createLineDiff`, `maxDiffLines`
  default 200). It reports the diff the writer computed, not a persisted-bytes observation.
- Diagnostic read-back (`reportWriteVerification` / `readBackBounded`) is post-hoc observation
  only; durable partial-effect / retry settlement remains with its existing owner (HAA-02/EAC/TOCA).

## 7. Correlation (smallest provenance tuple)

- Existing IDs suffice: `toolCallId`, the occurrence request id (`mintApprovalRequestId`), the
  lexical `path`, and — where available — the approval decision digest over the canonical argument.
  No public wire change and no diagnostic-field design here.

## Candidate adoption decisions

| Candidate | Seam compatibility | Essential missing evidence | Complexity / risk | Decision |
| --- | --- | --- | --- | --- |
| **Strict source revision / exact preimage binding (C11)** | compatible: the only preimage check already sits at `editor.ts:273`; a revision/precondition would attach at the same boundary without a new authority | a read-side source revision (absent from `read_files`) and an admitted-edit → writer handoff of it | small seam, conservative refusal (more retries); must never become an approval surrogate | **ADOPT_FOR_WITNESS** (HAA-03-02) |
| **Stable local range/line anchors** | not supported by the current read/write shape; no anchor state exists | evidence that strict binding fails a material usability need | moderate: stateful anchor dictionary, reconciliation, collision risk | **DEFER** |
| **ALS semantic location bound to exact span/revision** | partial: `code_intelligence` exposes `{path, range}` + optional `documentVersion`; the edit route consumes none of it | a production consumer that binds a location to the editor writer | moderate: couples a provider result to edit coordinates | **DEFER** (follow only after selected producer/consumer correspondence) |

**One successor slice chosen: HAA-03-02** — selected test seam and first discriminating case in
README (section "Successor witness").
