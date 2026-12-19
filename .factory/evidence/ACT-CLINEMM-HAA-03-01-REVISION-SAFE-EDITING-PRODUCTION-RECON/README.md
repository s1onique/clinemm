# ACT-CLINEMM-HAA-03-01 — Revision-Safe Editing: Production Reconnaissance

Terminal disposition: **D1 HAA03_01_PRODUCTION_EDIT_REVISION_CONTRACT_FROZEN**.

Act class: SOURCE_RECON + EVIDENCE_ONLY (no production change, no new test, no formal model,
no live qualification, no push). ENTRY_HEAD `c0035a53b451f21a93b6664c82be95e6ef416ce7`,
ENTRY_TREE `2052f38aab5df71449fe3fb6c86dc194fd717e9e`, origin `git@github.com:s1onique/clinemm.git`,
branch `main`. D1 establishes source reconnaissance, NOT runtime revision-safety or adoption.

## 1. Selected production route (compact chain)

```
read_files {path, start_line?, end_line?}
  → createWorkspaceFileReadExecutor (apps/vscode/src/sdk/vscode-file-read-executor.ts:15-27)
  → createFileReadExecutor / readTextWindow (sdk/packages/core/src/extensions/tools/executors/file-read.ts:213-302, :87-198)
  → model-visible text only: line numbers, "[line truncated]", "[Showing lines X-Y of Z...]",
    optional cline://cache/ URI. NO revision / digest / file identity.

editor {path, old_text?, new_text, insert_line?}
  → EditFileInputSchema (sdk/packages/core/src/extensions/tools/schemas.ts:240)  [no revision field]
  → createEditorTool (sdk/packages/core/src/extensions/tools/definitions.ts:1219)  retryable:false
  → AgentRuntime.requestToolApproval (sdk/packages/agents/src/agent-runtime.ts:13484; invoked :13378)
        incumbent occurrence-bound approval identity (HAA-01-C1) — approved object = RAW edit argument
  → SdkController editorExecutor override (apps/vscode/src/sdk/SdkController.ts:2937, :3072)
  → SdkDiffEditCoordinator.executeEditorTool (apps/vscode/src/sdk/sdk-diff-edit-coordinator.ts:118-144)
  → createEditorExecutor (sdk/packages/core/src/extensions/tools/executors/editor.ts:385-504)
  → runEditorOperation (:509-561) → replaceInFile (:260-330) | insertInFile (:332-380) | createFile (:208-249)
```

**Last enforcing boundary (the decisive one)** — `replaceInFile`, `editor.ts:273`:
`countOccurrences(content, normalizedOldStr)` on the freshly-read `content` (`:269`).
`0` → `text_not_found` (`:275-280`); `>1` → `multiple_matches` (`:282-287`); then
`content.replace` (`:291`) and `await fs.writeFile` (`:295`). No revision/hash/etag exists on the
whole route (grep over editor.ts, apply-patch.ts, edit-target-resolution.ts and
sdk-diff-edit-coordinator.ts for `revision|etag|mtime|contentHash|expectedHash|precondition`
returned nothing). An await (`observation.measurePreWrite`, `:293`, sink-guarded) sits between the
check and the write.

## 2. Strongest already-present guarantee vs first unestablished guarantee

- **Already present (source-qualified)**: an edit on an existing file replaces ONLY an exact,
  uniquely-matching `old_text` substring, or refuses (`text_not_found` / `multiple_matches`); the
  approved object is bound to the tool-call occurrence and its canonical argument digest
  (incumbent HAA-01-C1 R05/R06). A changed `old_text` refuses rather than silently redirecting.
- **First unestablished guarantee**: no edit is bound to the SOURCE REVISION the model observed.
  Neither a read-side revision nor a revision carried through approval reaches the writer; the
  writer re-reads the file itself at `:269` and the preimage it checks is only the submitted
  `old_text`, never a wider observed region. `insert_line` insertion and create have no preimage
  check at all. Nothing re-validates across the await before `fs.writeFile`, and `fs.writeFile` is
  a plain write (not CAS), so an external writer is not excluded.
- **Evidence classification**: live evidence = NONE. Executed local witness = the four existing
  test files in `raw/03-existing-tests.txt` (REAL_PRODUCTION_SEAM for the modules they import;
  `editor.test.ts` bypasses approval and coordinator layers; `sdk-diff-edit-coordinator.test.ts`
  injects a fake `fallbackEditorExecutor`). Static source hypotheses = A1–A3 below (no new RED).

## 3. A1–A3 findings and the successor witness

| Row | Classification | Basis |
| --- | --- | --- |
| A1 coordinate/target identity | `SOURCE_GAP_CANDIDATE` (broad) / `SOURCE_SUPPORTED_AT_BOUNDARY` (narrow exact-old_text) | no revision/coordinate binding read→edit; `multiple_matches`/`text_not_found` refuse; `insert_line` has no preimage |
| A2 complete affected preimage | `SOURCE_SUPPORTED_AT_BOUNDARY` (multi-line `old_text` bound in full) / `SOURCE_GAP_CANDIDATE` (insertion + observed-but-not-submitted region) | `editor.ts:271-273,291`; insertion `:332-380`; create `:208-249` |
| A3 revision continuity across approval→mutation | `SOURCE_GAP_CANDIDATE` | no revision captured at approval; no re-check across the await before `:295`; plain `fs.writeFile` |
| ALS bridge | Deferred / bounded unknown | `code_intelligence` gives `{path, range}` + optional `documentVersion` (code-intelligence-tool.ts:75-132); no edit consumer |
| Existing executed witness for A1–A3 | NOT_ESTABLISHED (none in the scanned suite) | `raw/03-existing-tests.txt` |

### Successor witness (HAA-03-02 — not authorized by this ACT)

- **Selected test seam**: `createEditorExecutor()` (editor.ts:385) over a disposable
  `mkdtemp` fixture, driven with an injected observation/trace sink so that the pre-write
  `await observation.measurePreWrite` (`editor.ts:293`, `edit-observation.ts:535`) is a
  deterministic pause point. Same fixture shape as the existing `editor.test.ts`.
- **First discriminating case — A3 (preferred, because the route permits it)**:
  1. write a fixture file `A\nB\nC\n`;
  2. start an `editor` replace `old_text:"B" new_text:"B2"` with a trace sink attached;
  3. at the pre-write pause, change the fixture to `A\nBX\nC\n` through the supported seam;
  4. resume.
- **Positive control**: the same call with NO fixture mutation during the pause → exactly one
  `fs.writeFile` of `A\nB2\nC\n`, result `Edited <path>` + diff.
- **Failure / pass observations (potential RED)**: with the mutation in place the current writer
  writes `A\nB2\nC\n` (a silent stale overwrite of `BX`); a revision-safe writer must instead
  refuse or re-propose. Count the authoritative `fs.writeFile` calls and inspect the fixture bytes
  after the call.
- **Counterexample conditions**: do NOT treat a changed `old_text` as stale-source (that is
  `text_not_found`, a preimage mismatch, not a revision mismatch). Preserve the same occurrence
  and the same approved proposal identity when mutating the source.
- **What it cannot prove**: no external-writer atomicity (plain `fs.writeFile`); no durable
  partial-effect/retry claim (HAA-02/EAC/TOCA); no claim about other writers (`apply_patch`), the
  terminal route, or live/provider behaviour.
- **A2 companion (second case)**: an observed multi-line region where an interior line outside the
  submitted `old_text` (but inside the observed read window) changes — the writer cannot detect it.
- **If the incumbent already proves the guarantee**: propose confirmation/conservation, not repair.

## 4. Adoption decision and what remains deferred

- **C11 / strict source revision + exact preimage binding**: `ADOPT_FOR_WITNESS` — the only
  preimage check already sits at `editor.ts:273`, so a revision/precondition attaches at the same
  boundary without a competing authorization mechanism. It must never become an approval surrogate.
- **Deferred**: stable local range/line anchors (no evidence strict binding fails a material need;
  no weak hash or visible anchor may become authority); ALS semantic-location binding (no selected
  consumer yet; no new AST subsystem); automatic rebase (never on weak/ambiguous evidence);
  alternate writers (`apply_patch`, `delete_file`, terminal); wider effect recovery (HAA-02/EAC/TOCA).

## 5. Gates, custody and residual items

- `bun run verify:repository-hygiene` → PASS, exit 0 (`raw/04-repository-hygiene.txt`).
- `cd apps/vscode && bun run check-types` → exit 0 (`raw/05-extension-typecheck.txt`).
- Existing tests: SDK core 39/39 (3 files, exit 0), apps/vscode 43/43 (exit 0)
  (`raw/03-existing-tests.txt`).
- Custody: clean tracked worktree at ENTRY_HEAD; only untracked path was this fresh evidence root;
  protected stash `2419b000f533af247bce3457bbfa29118e96eb35` (`stash@{0}`) untouched; no active Git
  operation; predecessor evidence roots only read (no mutation).
- Residual: no P0. One P2 note — `raw/05-extension-typecheck.txt` is the full gate transcript.
- Reopen condition for HAA-03-02: operator authorization to author the A3 witness at the
  `createEditorExecutor` seam above.

## 6. Evidence classes and manifest

- Files: `subjects.json`, `source-index.json`, `authority-map.md`, `discriminator-register.md`,
  `contract.md`, `qualification.json`, `raw/01..05`, `SHA256SUMS`.
- Classes: REAL_SOURCE (source-index SRC-01..SRC-15); STRUCTURAL (SRC-16, SRC-17);
  REAL_PRODUCTION_SEAM executed (raw/03); NOT_EXECUTED for any new RED, formal verification and
  live qualification. No LIVE claim.
- `SHA256SUMS` covers every regular file in this root except itself, sorted, relative `./` paths.
