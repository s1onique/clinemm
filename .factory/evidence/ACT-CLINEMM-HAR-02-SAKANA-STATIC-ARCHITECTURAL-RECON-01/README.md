# ACT-CLINEMM-HAR-02-SAKANA-STATIC-ARCHITECTURAL-RECON-01

HAR (Harness Architecture Reconnaissance) campaign — static architectural correspondence and adoption discovery against Sakana Code. STATIC_ONLY / UPSTREAM_READ_ONLY / CLINEMM_EVIDENCE_ONLY. Implementation authority: NONE. Parent HAR-01 D2 accepted; not reopened.

## Frozen subjects

| Subject | Commit | Tree |
| --- | --- | --- |
| ClineMM (ENTRY) | `1e858c3f9c3fd7c638049c331bfbe1866ceadc46` | `622c6fb1a4a01fe660c4efe0c0f2b2efc2704be4` |
| Sakana Code | `84c4dc6e45ea554a964c7d989930cd5f312f6bdd` | `f6fa3c986957482069c2a81c5b4834ff483c670f` |

Sakana remote: https://github.com/SakanaAI/SakanaCode.git (branch `main`, attached, tracked worktree clean, no in-progress git ops, no stashes). License Apache-2.0 (blob `d645695673349e3947e8e5ae42332d0ac3164cd7`). Source read only through pinned Git objects (`GIT_OPTIONAL_LOCKS=0 git show <commit>:<path>`). No build, cargo, test, install or network operation was run against Sakana.

## HAR-01 baseline custody

`.factory/evidence/ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01/` is present, committed at the same ClineMM head, and its `SHA256SUMS` verifies (`shasum -a 256 -c`: all 16 files OK). Reported DSH subject `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` is a historical comparison subject in a different repository and was not reopened. Fifteen ClineMM files referenced by HAR-01 were confirmed blob-identical at this ENTRY_HEAD, so prior locators remain applicable; a fresh pinned ClineMM source index (CM-01..CM-21) was recorded here anyway.

## Deliverables

| File | Content |
| --- | --- |
| `subjects.json` | Frozen subject identity, custody, prior dossier, inspection policy |
| `source-index.json` | 96 pinned references (SK-01..SK-75, CM-01..CM-21) with commit, tree, blob, path, inclusive lines, symbol, role, semantic anchor |
| `mechanism-matrix.json` | Canonical H01–H12 matrix |
| `mechanism-matrix.md` | Deterministic Markdown rendering of the JSON |
| `lifecycle-and-authority.md` | Authority/lifecycle map, hook authority table, issue #17 discriminator |
| `falsification-register.md` | F01–F10, each RUNTIME_STATUS=NOT_EXECUTED |
| `adoption-queue.md` | HAR-01 C1–C5 crosswalk, 5 candidates, rejected patterns |
| `qualification.json` | Qualification record, counts, gates, unresolved rows |
| `raw/` | Bounded identity and validation receipts |
| `SHA256SUMS` | Deterministic manifest over regular files in this root (excluding itself) |

## Headline findings (static)

1. **Issue #17 is excluded on the pinned source**: the reported "second TokenUsage and TurnAborted after Error" route is closed by commit `73ca914` (#24, an ancestor of HEAD) whose `is_err` early return and regression test sit in `core/src/engine/builtin.rs` (SK-11, SK-71). Residual source candidates remain (panic after terminal; wasm guest terminal + error) because no session-level terminal latch exists.
2. **Strongest novelty — versioned plugin contracts with per-manifest action permission filtering and audited rejection** (SK-42, SK-40, SK-41, SK-64) plus `checked_wasm` artifact pinning (SK-08).
3. **Two small independent mechanisms**: a model-window-derived single hard cap on one tool result applied once at the central result path (SK-32, SK-26), and persist-before-swap for compaction records (SK-28, SK-49).
4. **Contradictions**: no pre-dispatch durability checkpoint (contrary to HAR-01 C1), concurrent tool batches with conflicts left to the prompt (contrary to C5 exclusivity), and no request-series identity (C4 not corroborated).

## Flags

RUNTIME_EXECUTION=NOT_EXECUTED; FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED; LIVE_QUALIFICATION=NOT_EXECUTED; PRODUCTION_DELTA=NONE; SAKANA_MUTATION=NONE; PUSH=NOT_PERFORMED.
