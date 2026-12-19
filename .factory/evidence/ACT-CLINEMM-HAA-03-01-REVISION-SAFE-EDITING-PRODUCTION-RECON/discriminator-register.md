# ACT-CLINEMM-HAA-03-01 — A1..A3 discriminator register

Evidence state vocabulary (this ACT's own; no new RED executed):
`SOURCE_SUPPORTED_AT_BOUNDARY`, `SOURCE_GAP_CANDIDATE`, `EXISTING_EXECUTED_WITNESS`,
`NOT_ESTABLISHED`. A source gap is NOT a reproduced bug; no new test was authored here.

## A1 — Coordinate and target identity

- **Question**: can an observed intended coordinate identify the same source occurrence and
  revision when content or layout changes?
- **First decisive production boundary**: the selected writer's only preimage test,
  `replaceInFile` → `countOccurrences(content, normalizedOldStr)` (editor.ts:273), and the
  absence of any coordinate/revision carried from `read_files` (file-read.ts:213-302) into the
  edit argument schema (`EditFileInputSchema`, schemas.ts:240).
- **Actual available test seam**: `createEditorExecutor()` (editor.ts:385) driven against a
  disposable temp-file fixture (as `editor.test.ts` already does: `mkdtemp` + `fs.writeFile`).
  The coordinator layer is separately exercisable via `SdkDiffEditCoordinator` with its
  injectable `fallbackEditorExecutor` (sdk-diff-edit-coordinator.ts:40).
- **Existing coverage**: `editor.test.ts` covers positive replace/insert/create and EOL handling;
  NONE asserts two identical occurrences (multiple_matches not exercised), an unrelated
  insertion, or a changed/deleted target.
- **Future control / expected outcome**:
  - positive: an unchanged target is edited exactly once (existing 13 tests show this);
  - ambiguous identical occurrences: two identical `old_text` occurrences → the selected writer
    already refuses via `multiple_matches` (editor.ts:282-287);
  - changed/deleted target: an `old_text` whose bytes changed → `text_not_found`
    (editor.ts:275-280) — refusal is by "fresh old_text match", not by any identity binding;
  - **unrelated insertion**: the gap — `insert_line` insertion (editor.ts:332-380) has no
    preimage check at all, and a replacement whose `old_text` still appears once elsewhere
    resolves against the NEW content with no revision check.
- **Limit of the claim**: an unchanged attributable target can be edited only by matching exact
  `old_text` bytes (or by a line number with no check). No stable ID across edits is claimed or
  required by this ACT.
- **Classification**: `SOURCE_GAP_CANDIDATE` for the "observed coordinate survives content/layout
  change" question; `SOURCE_SUPPORTED_AT_BOUNDARY` for the narrow "exact old_text unique match or
  refuse" property at the selected writer boundary.
- **No existing executed witness** for the ambiguous/insertion cases (`NOT_ESTABLISHED`).

## A2 — Complete affected preimage

- **Question**: is a multi-line edit bound to the entire affected preimage, rather than only
  matching endpoints, a symbol name, or a nearby context fragment?
- **First decisive production boundary**: `replaceInFile` (editor.ts:260-330). The preimage that
  is checked is exactly `old_text` (EOL-normalized, :271), matched as a substring at `:273` and
  replaced at `:291`. A multi-line `old_text` therefore binds the whole multi-line span.
- **Actual available test seam**: same `createEditorExecutor()` over a disposable fixture
  (`editor.test.ts:211` already replaces a multi-line LF `old_text` in a CRLF file).
- **Existing coverage**: `editor.test.ts` multi-line replacement positive; no test mutates an
  interior line of a previously-read multi-line region.
- **Future control / expected outcome**: an observed multi-line region; an independent fixture
  change to one interior line; re-run the SAME proposed edit through the selected route:
  - `old_text` still matches exactly once in the new content → the edit applies (fresh uniquely
    resolved match — acceptable only if the model re-read the changed region);
  - interior change breaks the `old_text` match → `text_not_found` (refuse);
  - the gap: if the interior change is OUTSIDE the submitted `old_text` but inside the model's
    OBSERVED region, the writer cannot detect it because it never binds a wider observed
    preimage. Endpoint-only matching is NOT the issue here; `old_text` is matched in full.
- **Shapes**:
  - replacement: preimage = `old_text` (full string, EOL-normalized) — bounded by the submitter;
  - insertion: preimage = NONE (`insert_line` only, editor.ts:332-380);
  - deletion: `old_text` with `new_text:""` → replace with empty (editor.ts:291);
  - whole-file replacement: `createFile` (editor.ts:208-249) writes unconditionally, no preimage;
  - new-file creation: legitimately blind (`!fileExists` branch, editor.ts:528-536) — classified
    separately as intentional.
- **Classification**: `SOURCE_SUPPORTED_AT_BOUNDARY` for "multi-line replacement binds its full
  `old_text` preimage"; `SOURCE_GAP_CANDIDATE` for insertion (no preimage) and for any observed
  region larger than the submitted `old_text`.
- **No existing executed witness** for the interior-line mutation case (`NOT_ESTABLISHED`).

## A3 — Revision continuity across approval and mutation

- **Question**: is the selected writer constrained to the source revision/preimage associated
  with the admitted edit, including after asynchronous preparation or approval?
- **First decisive production boundary**: the sequence in the selected writer —
  `fs.readFile` (:269) → uniqueness check (:273) → `content.replace` (:291) → optional
  `await observation.measurePreWrite` (:293, an await only when a trace sink is attached) →
  `await fs.writeFile` (:295). NO revision is captured at approval time (the approved object has
  no source revision: schemas.ts:240 has no field) and NO revision reaches the executor.
- **Actual available test seam**: `createEditorExecutor()` with a disposable fixture and a
  deterministic pause. The awaits inside `replaceInFile` before the write are `fs.readFile` and
  `observation.measurePreWrite` (edit-observation.ts:535) when a sink is attached; a test can
  attach the trace sink or inject a controlled observation seam to mutate the fixture between
  check and write. `SdkDiffEditCoordinator` supplies a `fallbackEditorExecutor` injection point
  (sdk-diff-edit-coordinator.ts:40); the SdkController `editorExecutor` override (:2937/:3072) is
  the production binding.
- **Existing coverage**: none has a pause-then-mutate case; `sdk-diff-edit-coordinator.test.ts`
  injects a fake `fallbackEditorExecutor`, so the real writer is not exercised there.
- **Future control / expected outcome**:
  - positive: an unchanged revision yields exactly one intended effect (13 existing tests);
  - stale source: pause before `fs.writeFile`, mutate the disposable fixture via the supported
    seam, resume → the selected writer writes `updated` computed from the PRE-mutation `content`
    (silent stale overwrite) because there is no post-await re-read or re-check;
  - boundary characterisation: `fs.writeFile` is a plain write (not atomic CAS); even the check
    at `:273` does not exclude an EXTERNAL writer between read and write. Only a same-process
    serialised assumption holds, and that is not external-writer CAS.
- **Classification**: `SOURCE_GAP_CANDIDATE`. The source shows no revision/preimage re-validation
  across the await between check and effect; whether the current behaviour is "defective" is NOT
  asserted (no RED executed).
- **Note**: `insertInFile` / `createFile` have no check to be stale against at all.
- **No existing executed witness** (`NOT_ESTABLISHED`).

## ALS bridge (optional check)

- **Established**: `code_intelligence` returns `CodeIntelligenceLocation`
  `{path (workspace-relative), range {startLine,startColumn,endLine,endColumn}}`; the result may
  carry `documentVersion: number` and a `CodeIntelligenceDocumentSnapshot` identity/version
  (code-intelligence-tool.ts:75-132).
- **NOT established**: that any location carries the affected source BYTES/preimage or a content
  digest, or that any consumer binds a location to the editor writer. `read_files` carries no
  document identity at all.
- **Bounded unknown / deferred**: a safe ALS→edit handoff needs a source-identity + span +
  revision triple the current edit route does not consume; no contract frozen here.

## Existing-test execution receipts

- `raw/03-existing-tests.txt`: SDK core `editor.test.ts` 13/13, `file-read.test.ts` 19/19,
  `editor.realpath-authority.test.ts` 7/7 (39/39, exit 0); apps/vscode
  `sdk-diff-edit-coordinator.test.ts` 43/43, exit 0. Commands and exit codes are in the raw file.
- These are REAL_PRODUCTION_SEAM for the modules they import, with the stated bypass/injection
  limitations. They are NOT a witness for A1–A3.
