# ACT-CLINEMM-HAR-06-DIRAC-STATIC-ARCHITECTURAL-RECON-01

Static, read-only architectural reconnaissance of Dirac (a Cline fork, source subject) against ClineMM ENTRY_HEAD for HAA-03 / ALS (stateful line anchors; AST inspection + mutation) with a bounded VTK-AA / HEP comparison of the BraKet + Utility permission tier.

- Mode: `STATIC_ONLY / UPSTREAM_READ_ONLY / CLINEMM_EVIDENCE_ONLY`. Implementation authority: NONE.
- Disposition: **D2 — DIRAC_STATIC_ARCHITECTURAL_CORRESPONDENCE_PARTIAL** (normal outcome; see `qualification.json`).
- No runtime, parser, classifier, benchmark, test or formal verification executed: `RUNTIME_EXECUTION=NOT_EXECUTED`, `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`, `LIVE_QUALIFICATION=NOT_EXECUTED`, `PRODUCTION_DELTA=NONE`, `DIRAC_MUTATION=NONE`, `PUSH=NOT_PERFORMED`.

## Subjects (frozen)

| Role | Commit | Tree | Metadata |
|---|---|---|---|
| ClineMM ENTRY_HEAD | `4f9db865f972784e08eb85e2be8f572b8f773e58` | `3d4df5dd4a29d8500b4dae28fcbc5aae2c21e164` | origin `s1onique/clinemm`; clean tracked tree; single protected stash `2419b000f533af247bce3457bbfa29118e96eb35` |
| Dirac | `a839ead0c404609fcac28a764bdcb1e078099ddd` | `730b2b32fd940303799fd84dfd0177db82c67226` | origin `dirac-run/dirac`; version `0.6.7`; license Apache-2.0; clean |

Dirac lineage = `DOCUMENTED_LINEAGE / SEMANTIC_COMPARISON_ONLY` (separate Git object stores; no common ancestry locally established). See `subjects.json`, `raw/01..03`.

## Main discoveries

1. **Anchor protocol.** Visible coordinates are `ANCHOR§CONTENT` with opaque dictionary-allocated IDs (`^[A-Z][a-zA-Z]*$`, delimiter `§`). The internal per-line fingerprint is a 32-bit FNV-1a hash (non-cryptographic, cache/reconcile metadata only). Reconciliation is a Myers diff over the hash sequence keyed by task/tasklet namespace; document fingerprint is SHA-256 over `[[hash,anchor]]`. IDs are labels, not authority. Persistence is application-record export/hydrate (structured validation) with no established crash-consistent ordering vs file saves (F07).
2. **Edit resolution and write precondition.** `edit_file` resolves endpoints by unique ID + exact `ANCHOR§CONTENT === current line`; a multi-line replace binds only its endpoints (interior unbound — A2; desired stronger ClineMM invariant, not a Dirac defect). No source revision is captured at prepare or enforced at writer; the VS Code writer replaces the whole document and saves in a `Promise.all` with 10 s timeouts (A3, C1–C3, F02, F09).
3. **AST inspection + mutation.** `inspect_ast` uses tree-sitter outline/occurrences/implementation; implementation cache suppresses unchanged body by 32-bit contentHash and assumes the prior result stays model-visible; anchored results bypass the cache; the supplied `_fingerprintForPath` callback is unused. `edit_ast` rechecks `readText(current) === originalContent` per file then saves (check-then-write, non-atomic); stale-index check is textual slice equality, not semantic re-resolution.
4. **BraKet + Utility tier.** `CommandSafetyChecker` wraps `braket-cli@0.1.0` `classify`; unknown/non-POSIX → capability `-1` → manual approval and not Utility-eligible; `manual_tool` skips Utility; Utility `approve|escalate` with fail-closed escalate on size/timeout; permission/config revision re-checked at card boundary. Classifier internals and native sandbox enforcement are NOT_ESTABLISHED; the classifier is not a sandbox; a Utility verdict is a decision candidate requiring the host predicate.
5. **Benchmark claim.** README comparison (8 multi-file tasks; Dirac 8/8 at $0.18, OpenCode 8/8 at $0.44) is `AUTHOR_REPORTED_ONLY` — not reproduced, non-identical success sets, at-least-3 retries for failed agents, no causal isolation of anchors/AST.

## ClineMM comparison (ENTRY_HEAD, bounded)

- `code_intelligence` is read-only definition/references/hover with 5 s deadline, 50 locations, 8 KiB output; locations are path + 1-based line/column with **no content/anchor/revision** (CM-06). Host policy requires an incumbent read predicate and fails closed; session read authority is bound to one session cwd (CM-08, CM-09).
- `beforeTool` (PreToolUse) returns stop/reason/appendContext only and never rewrites tool input; TWL composition adds skip/reason only (CM-01, CM-02).
- Command approval is deterministic and fail-closed (DENY discards plan; missing safe profile → fail closed) (CM-03).
- Editor executor hashes content (SHA-256) for observation only, with bounded read-back distinguishing absent/too_large/unavailable (CM-11, CM-12); edit-target classification canonicalizes paths and fails closed (CM-10).
- The current ClineMM **edit-tool production seam** was NOT re-derived in this bounded pass — flagged as a bounded recon gap (CAND-01/CAND-03 condition).

## Decision data (observed statuses)

- `DIRAC_ANCHOR_IDENTITY_STATUS`: 32-bit FNV-1a internal + opaque dictionary visible IDs + `§`; per-task/tasklet namespace; Myers-diff reconcile; endpoint exact-content resolve; no seen-line provenance obligation.
- `DIRAC_RANGE_REVISION_STATUS`: endpoints only; interior unbound (A2).
- `DIRAC_EDIT_FILE_WRITE_PRECONDITION_STATUS`: no revision captured/enforced at writer (VS Code whole-document replace; headless sequential per-file).
- `DIRAC_EDIT_AST_WRITE_PRECONDITION_STATUS`: per-file `readText === originalContent` check-then-write (non-atomic); partial apply possible.
- `DIRAC_BATCH_SETTLEMENT_STATUS`: not atomic; effects inside rejecting call → generic "Edit failed"; missing `saveResult` silently skipped then non-null asserted; duplicate `files[]` share a card key.
- `DIRAC_BRAKET_AUTHORITY_STATUS`: wrapper only; unknown/-1 fail-closed to manual; manual_tool skips Utility; escalate fallback; native sandbox NOT_ESTABLISHED.
- `DIRAC_BENCHMARK_STATUS`: AUTHOR_REPORTED_ONLY.

## Artifacts

| File | Content |
|---|---|
| `subjects.json` | frozen roles/origins/roots/commit/tree, version/license, prior custody |
| `source-index.json` | DR-01..DR-63 (Dirac) + CM-01..CM-13 (ClineMM) pinned refs (commit/blob/path/in-bounds lines/symbol/evidence class/establishes/limits) |
| `mechanism-matrix.json` / `mechanism-matrix.md` | canonical H01–H12 rows; md deterministically rendered from the JSON |
| `lifecycle-and-authority.md` | Map A + Map B, anchor/AST writer comparison, discriminators A1–A3/B/C1–C3/D, empirical limits |
| `falsification-register.md` | F01–F10, all RUNTIME_STATUS=NOT_EXECUTED, future witnesses and RED |
| `adoption-queue.md` | 12 inherited C crosswalk rows, 5 candidates (0 NEW), 3 slices, rejected/unknown, reopen conditions |
| `qualification.json` | disposition, completeness, scope flags, observed gate/custody statuses |
| `raw/` | identity, parent-custody, source-search and validation receipts |
| `SHA256SUMS` | SHA-256 for every file in the root except itself |

## Limitations

- Static source only; `REAL_SOURCE` text is not executed behaviour; static test bodies are not test results.
- `braket-cli` internals, native sandbox enforcement, anchor-persistence durability ordering, duplicate/reorder/collision alignment (F03), and the ClineMM edit-tool seam are `NOT_ESTABLISHED`.
- A `SOURCE_COUNTEREXAMPLE_CANDIDATE` is a static candidate, not a reproduced bug.
- No implementation plan or adoption is authorized by this dossier.

## Reopen conditions

A selected production-seam witness contradicts a static conclusion; anchor-persistence durability ordering becomes decision-relevant; the ClineMM edit-tool seam is inspected and maps to CAND-01/CAND-03; HAA-01/C1 or VTK-AA changes the settlement/authority boundary.
