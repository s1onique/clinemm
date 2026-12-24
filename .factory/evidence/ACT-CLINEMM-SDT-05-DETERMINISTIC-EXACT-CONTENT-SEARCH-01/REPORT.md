# ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01 — Evidence Report

## Terminal disposition
TERMINAL_DISPOSITION = D1 SDT05_DETERMINISTIC_EXACT_CONTENT_SEARCH_FORMALLY_SOURCE_QUALIFIED

Bounded, read-only, deterministic exact-literal content search `search_workspace_text`
delivered through the real registered authorized route, with truthful completeness,
host-owned bounds, a Dafny-verified decision relation, full executable model<->production
correspondence, isolated discriminating negative controls, and green host gates.
NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED; ECONOMIC_EFFECT=UNMEASURED.

## Custody
- Repo: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
- Origin: git@github.com:s1onique/clinemm.git ; branch: main
- ENTRY_HEAD/TREE = 65546339c3127bbbda3e48c82e19c3c8507f5a44 / 30474dd885f9a13e92b1886dc6e25259c9d3578d
- Protected stash preserved: stash@{0} SEP01-baseline-vscode (untouched)
- Foreign prunable worktrees untouched (no prune)
- Predecessor (SDT-01 C1/C2 models + evidence, SDT-02 FINAL) bytes preserved, not reopened.

## W0 — existing search inventory & reuse disposition (IMPLEMENT_MINIMAL)
- `search_codebase` (SDK core): regex + case-insensitive `rg -i` via spawn; no per-path
  authority, no truthful completeness status, no deterministic bounded envelope.
- `search_files` = alias -> search_codebase; `list_files` = alias -> run_commands;
  `glob_workspace_files` = path-only (no content). None meet the contract.
- R06 (AA-05-25) recorded OPEN for exact exhaustive content search -> structural-absence
  baseline, not a defect reproduction. Disposition: IMPLEMENT_MINIMAL over incumbent
  SDT-01 traversal/authority/finalizer seams (no second discovery engine).

## W1 — frozen contract
- Tool name: `search_workspace_text` (no collision).
- Inputs (strict, no unknown fields): `operationId`, `literal` (nonempty, case-sensitive,
  single-line; reject NUL/LF/CR; <=256 UTF-16), optional `directory` (root-relative,
  contained), optional SDT-01 `glob` (matched relative to directory), optional `limit`
  (only narrows host cap). No root/owner/authority/regex/shell/cwd.
- Text domain: disk-backed regular UTF-8; NUL / invalid UTF-8 = declared non-text
  exclusion (`skippedNonTextCount`), never silent empty; BOM stripped as encoding marker;
  LF/CRLF physical lines; final line without newline supported; lone CR kept verbatim.
- One row per matching physical line; earliest case-sensitive literal occurrence;
  root-relative POSIX path; 1-based line; 1-based UTF-16 code-unit column; bounded preview
  always containing the literal with `previewClipped`.
- Status (precedence high->low): refused(authority_unavailable) > cancelled >
  truncated(first cause) > no_matches > complete. complete/no_matches require an
  explicitly observed `exhausted` frontier.
- Host-owned limits (DEFAULT_EXACT_CONTENT_SEARCH_LIMITS): maxLiteralChars 256,
  maxGlobChars 256, maxMatches 200, maxVisitedDirectories 2000, maxConsideredEntries 20000,
  maxPendingDirectories 2000, maxElapsedMs 2000, maxOutputChars 65536 (UTF-8 bytes),
  maxOpenedFiles 2000, maxFileBytes 1 MiB, maxTotalReadBytes 32 MiB, maxPreviewChars 320,
  maxOperationIdChars 200. Caller cannot raise limits.
- Authority: incumbent repository-inspection host (per-path resolvePathAuthority,
  valid/epoch, fail-closed on `unavailable`); symlinks never followed/disclosed;
  protected paths never opened/read/disclosed; revocation -> no accumulated disclosure.
- Gate: reuse `resolveRepositoryInspectionEnabled()` (dogfood ON, stable OFF, override
  CLINEMM_REPOSITORY_INSPECTION), registered alongside glob_workspace_files in
  vscode-runtime-builder.ts; read-class policy conserved.

## W2 — production delta (additive, no unrelated changes)
- NEW apps/vscode/src/sdk/exact-content-search-decision.ts — pure decision relation
  (stepSearchDiscovery / classifySearchDiscovery / isSearchTerminal; 14 event kinds;
  ceilings incl. matchLimit/maxVisitedDirectories/maxConsideredEntries/
  maxPendingDirectories/maxOpenedFiles/maxTotalReadBytes/maxOutputChars/envelopeReserve).
- NEW apps/vscode/src/sdk/exact-content-search.ts — kernel + single authoritative
  finalizeExactContentSearchResult (UTF-8 byte bound; whole-row drop; never relabels
  no_matches) + EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES floor + controlled runtime seam.
- apps/vscode/src/sdk/repository-inspection.ts — additive exports only
  (isInsideRoot, NormalizedDirectory, resolveContainedDirectory, parseWorkspaceGlob,
  globClosure, globStep); no behavior change.
- apps/vscode/src/sdk/repository-inspection-tool.ts — added SEARCH_WORKSPACE_TEXT_* schema/
  description/runSearchWorkspaceTextToolRequest/createSearchWorkspaceTextTool; options
  `searchLimits`/`searchRuntime`.
- apps/vscode/src/sdk/vscode-runtime-builder.ts — register tool under existing gate.
- apps/vscode/src/sdk/sdk-tool-policies.ts — add search_workspace_text to read-class.

## W3 — Dafny qualification
- Model: tools/formal-verification/verification/sdt05.exact-content-search.dfy
  (self-contained, additive; 7 theorem families F1-F7 with positive+negative witnesses;
  oracle `Main` emits 22 SDT05_ROW rows).
- Dafny 4.11.0. verify: "41 verified, 0 errors" (exit 0).
  audit: "Dafny auditor completed with 0 findings" (exit 0).
  run --target:py: exit 0, 22 SDT05_ROW rows.
- Oracle artifact: apps/vscode/src/sdk/__tests__/fixtures/sdt05.oracle-rows.txt (22 lines).
- Correspondence: sdt05.exact-content-search.correspondence.test.ts READS the generated
  oracle file, replays the SAME 22 vectors through production, asserts denominator
  missing/duplicate/extra/mismatch all zero (22/22) + coverage of all statuses/causes +
  4 comparator self-tests. 29/29 tests pass.
- Negative controls (isolated *.mutation.ts, expected non-zero exit, no production source
  mutated): NC1 exhausted-fabrication, NC2 authority-loss admission, NC3 UTF-16 code-unit
  length vs UTF-8 bytes, NC4 literal-vs-regex. All 4 exit 1 with CORRESPONDENCE_MISMATCH_DETECTED.

## W4 — executable GREEN + gates
- Witness test sdt05.exact-content-search.witness.test.ts drives the real registered tool
  over a transport-only controlled runtime: literal/regex-meta/backslash/case-sensitive/
  UTF-16 columns/LF-CRLF-no-trailing-newline/one-row-per-line; schema refusal before I/O;
  directory+reused-glob; protected-path non-disclosure; authority-unavailable fail-closed;
  out-of-root refusal; symlink no-follow; no_matches only on observed exhaustion;
  oversize/read-error/enum-error/limit/read-byte-budget/file-budget/time-budget truncated
  causes; cancel pre-abort and cancel-after-EOF; handle cleanup; inadmissible cap refusal
  before work; finalizer exact-fit/one-over/trim-never-no_matches/below-floor. 27/27 pass.
- Combined run: SDT-05 correspondence (29) + SDT-05 witness (27) + SDT-01 C1 (16) +
  SDT-01 C2 (23) = 95/95 pass (exit 0).
- Predecessor regressions: SDT-01 C1 witness (12) + SDT-01 native glob (16) +
  AA-05-21 repository-inspection (14) = 42/42 pass (exit 0).
- Mandatory host gates: repository-hygiene PASS (exit 0); extension-typecheck
  (apps/vscode tsc --noEmit) 0 errors (exit 0); check-dogfood-feature-conservation OK
  (10 switches inventoried, exit 0).

## Dogfood handoff
- Tool name: search_workspace_text. Activation: CLINEMM_RUNTIME_PROFILE=dogfood with existing
  CLINEMM_REPOSITORY_INSPECTION=1|0 override; registered under resolveRepositoryInspectionEnabled().
- Read-class tool (no new auto-approval, no shell permission change).
- no_matches is only a scoped negative over the declared supported text domain; discoverability
  is via `status`/`truncatedBy`/counters. Narrow literal/directory/glob when truncated.
- CHP drift-review lead: tool.grep (comparator lineage, not a parity claim).
- AA-05-25 R06: closed in admitted scope (native exact-content search now registered).


