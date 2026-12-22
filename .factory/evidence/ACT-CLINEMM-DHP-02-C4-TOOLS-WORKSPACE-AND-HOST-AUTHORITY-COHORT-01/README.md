# ACT-CLINEMM-DHP-02-C4 — cohort D (tools, workspace and host authority) source review

Terminal disposition: **D1 DHP02_C4_COHORT_D_SOURCE_REVIEW_CLOSED**
DHP-02 overall: **D2 DHP02_SEMANTIC_COMPARISON_PARTIAL** (unchanged; 34 rows pending in cohorts E and F)
Parent: `ACT-CLINEMM-DHP-02-C3-CONTEXT-ECONOMICS-AND-PROVIDER-COHORT-01`, D1.

## Epistemic purpose

Source comparison only. No implementation, no operational qualification, no adoption, no
runtime execution of either harness. Every claim is bound to a frozen committed tree.

## Comparison subjects (not advanceable)

| Side | Commit | Tree |
|---|---|---|
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |
| ClineMM | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |

DSH remains PREVIEW_PINNED (manifest 0.3.0-rc.4; 258 commits past `dsh-v0.3.0-rc.4`);
HAR-01 pin identity matches the DSH pin. The ClineMM comparison subject is the frozen
comparison pin, not the ENTRY working tree or today's product.

## Custody (W0)

- ENTRY_HEAD `3c2847f6b8bcef6ab41397a52321d2149872d2b4` / ENTRY_TREE `e11f4db8df2e15e8ff9b42742c969048858582de`,
  branch `main` (ahead 1 of origin/main), worktree clean, no active Git mutation, one protected
  stash `stash@{0} SEP01-baseline-vscode` preserved.
- Protected canonical inputs verified against actual bytes before and after the ACT
  (`raw/canonical-hashes.txt`): `semantic.dsh02c3.json` `048eb82d…`, `semantic.dsh02c2.json`
  `bad46117…`, `semantic.dsh02c1.json` `3c8be741…`, `semantic.dsh02.json` `ad1b3a55…`,
  `capabilities.dsh.json` `cfcd10cb…`, accepted CHP catalogue `capabilities.json` `b09a0ee0…`.
- Parent custody verified: C3 evidence SHA256SUMS 12/12 OK, C2 13/13, DHP-02 10/10, DHP-01 11/11
  (`raw/parent-custody-sha256.txt`).
- Parent population verified from the actual parent sidecar: 109 rows, 109 unique ids, 51
  STATIC_REVIEWED / 0 REVIEWED_UNRESOLVED / 58 PENDING, cohort D pending 24 ids matching the
  cohort enumeration exactly, E pending 14 and F pending 20 (34).

## What the cohort-D review established

24 cohort-D rows are now STATIC_REVIEWED. Population after C4: **109 rows, 75 STATIC_REVIEWED,
0 REVIEWED_UNRESOLVED, 34 PENDING** (E 14, F 20).

Comparison verdicts by ID are in `qualification.json` and `raw/non-d-conservation.txt`:
DIFFERENT_SEMANTICS 13, PARTIAL_OVERLAP 4, DSH_ONLY 5, EQUIVALENT 1 (bounded two-sided negative),
UNQUALIFIED 3 (reviewed but unsettled: DSH slot declared-only, not mounted).

### Key differences found

- **Read/search**: both sides expose bounded read and content search. DSH splits `glob` from
  `grep` (modification-time order, GLOB_MAX_RESULTS 100, spill on overflow; GREP_MAX_MATCHES 250);
  ClineMM's `read_files` accepts a batch of paths/ranges and can serve a large result from a
  session-owned volatile tool-result cache, and its `search_codebase` takes a regex query array
  with no durable spill artifact. No model-facing glob tool exists at the ClineMM pin.
- **Edit/write/patch**: DSH has dedicated `edit`, `write` and `apply_patch` tools (literal unique
  match with sandbox escalation arguments advertised only under a confining backend; whole-file
  write reporting Created/Updated without content echo; patch preflight then ordered apply without
  rollback). ClineMM distributes the same contract over `editor` (replace/create/insert) and
  `apply_patch`, with edit-target resolution, edit observation and write verification.
- **Shell**: DSH routes bash over a shell seam with escalation arguments and a job registry;
  ClineMM composes a command-policy evaluation with auto-approval and a sandbox policy module
  whose declared contract defaults darwin hosts to the seatbelt backend with an explicit
  break-glass opt-out.
- **Web**: DSH gates `web_search`/`web_fetch` on the selected provider reporting readiness and
  validates URLs (http/https only, no embedded credentials, 2048 cap). ClineMM retrieves through
  its URL content fetcher inside the browser service surface; no first-party web search tool was
  located (only an unshipped example plugin).
- **Workspace**: DSH's filesystem snapshot/diff (`workspace-changes`) is mounted only by the
  shipped `web-app` bundle and lets comparisons expire with the Session; its base-mounted
  `session-checkpoint-policy` is a durability checkpoint, a different contract. ClineMM owns a
  checkpoint capture/restore path with hooks, diff and a restore RPC.
- **Authority**: DSH grants are allowed-once and fail closed, with missing/throwing answerers
  failing closed and late answers discarded; ClineMM mints an occurrence-bound approval identity
  (sessionId, epoch, monotonic messageTs, toolCallId) validated against the live pending owner
  before any settlement, and treats its session auto-approval projection as a projection, not an
  authority.
- **Declared-only slots**: at the DSH pin `browser-use`, `tool-lsp` and the SSH exec-host providers
  are present in the tree but not mounted by any shipped bundle, so those three rows carry a
  reviewed but unsettled (UNQUALIFIED) comparison.

### Candidate crosswalk (investigation candidates only, no adoption)

- Approval identity and revision binding → HAA approval-revision tracks (HIGH priority row).
- Sandbox default selection, escalation surface and directory scope → containment and file-tool
  workspace realpath authority tracks.
- Snapshot/diff basis and lifetime → existing checkpoint/recovery tracks.
- Editor-backed semantic navigation → existing ClineMM navigation track (ClineMM-side capability).

## Carried scope limitations (preserved from C3, unchanged)

- The two bounded joint negatives for `policy.provider` and `provider.warming` are not evidence of
  implemented functionality on either side.
- `context.compaction.objective`'s stronger verdict concerns a frozen specification, not
  demonstrated runtime enforcement or a formal proof.
- The `dsh.context.spill` row is resolved in source, not runtime-qualified.

## Evidence files

| File | Content |
|---|---|
| `subjects.json` | pins, parent, successor, cohort ids, population |
| `qualification.json` | executed receipts and per-ID verdicts |
| `raw/source-chain-map.md` | shared source-chain map (product-contract scope) |
| `raw/canonical-hashes.txt` | canonical artefact hashes (before/after unchanged parents) |
| `raw/parent-custody-sha256.txt` | C3/C2/DHP-02/DHP-01 evidence manifest verification |
| `raw/non-d-conservation.txt` | parent-order and non-cohort-D conservation receipt |
| `raw/dsh02c4-validator-receipt.json` | validator receipt (ok=true, 0 failures) |
| `raw/render-hashes-run1.txt` / `run2.txt` | deterministic render receipts (identical) |
| `raw/harness-parity-tests.log` | 115 pass / 0 fail across 8 files |
| `raw/gate-repository-hygiene.log` | hygiene gate PASS |
| `raw/gate-extension-typecheck.log` | `tsc --noEmit` clean |
| `SHA256SUMS` | manifest over this evidence root |

## Limits of this evidence

Static source reading at two frozen commits. The validator proves structure and identity, not the
interpretation truth of a row. No DSH or ClineMM runtime, tool, browser, sandbox, endpoint,
credential or cache was exercised; no network fetch, no dependency installation, no push, no
release, no VSIX packaging. DHP-02 overall stays D2 until all 109 rows are accounted for.

## Next (not authorized by this ACT)

C5: cohort E, 14 pending. C6: cohort F, 20 pending. Consolidate DHP-02 only after all 109 IDs are
accounted for at the accepted epoch.
