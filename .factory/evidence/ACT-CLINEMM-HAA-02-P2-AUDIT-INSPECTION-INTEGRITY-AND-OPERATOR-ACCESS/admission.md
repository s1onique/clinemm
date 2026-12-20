# ACT-CLINEMM-HAA-02-P2 — Admission and custody

## Identities (actually discovered, not predicted)

| Field | Value |
| --- | --- |
| ENTRY_HEAD | `08a2c9e974d7d0eea6cf8147f7360bd225cbf9a6` |
| ENTRY_TREE | `6d2e7d927135d7f9024d17daba00d63e0a6291f1` |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` (sanitized) |
| SUBJECT_HEAD | `b7835e891663cffb0aad4fed0b5b4e58f8551e5e` |
| SUBJECT_TREE | `31bb1706d8e8bad75da93e779199dc3584acd773` |
| FINAL_HEAD / FINAL_TREE | recorded in `conclusion.md` after the evidence commit |

Historical hints in the ACT prompt (`SUBJECT_HEAD ab3f6deb…`, `FINAL_HEAD b65ad652…`) are
the **predecessor P1's** identities, NOT this ACT's. They were not used as an ancestry
gate; the actual `HEAD`/`tree` were discovered at entry and after each commit.

## Entry custody (observed at task start, before any edit)

- Tracked/staged status at entry: **clean** (no tracked or staged delta).
- Active Git operation: **none** (no `MERGE_HEAD` / `CHERRY_PICK_HEAD` / `REVERT_HEAD` /
  `BISECT_LOG` / `rebase-merge` / `rebase-apply`). `AUTO_MERGE`/`ORIG_HEAD` files were
  present as inert leftovers, not an in-progress operation.
- `git stash list`: **empty**. `git worktree list`: **single worktree** on `main`.
- No opportunistic reset, prune, fetch, recreation or backfill was performed.
- First task action: `task_work_ledger.inspect` → `select(root)` (allocation prerequisite
  satisfied before any edit).

## Parent / predecessor custody

- Predecessor evidence root
  `.factory/evidence/ACT-CLINEMM-HAA-02-P1-HISTORICAL-ADMISSION-AUDIT-EVIDENCE/`
  was verified byte-for-byte with its own `SHA256SUMS`:
  **17 files OK, PRED_EXIT=0** (`raw/04-predecessor-custody.log`).
- P1 production module `apps/vscode/src/sdk/historical-admission-audit.ts` and P1 test
  suite were read and reused; P1's 10-test suite still passes unchanged
  (`raw/01-witness-vitest.txt`).
- HAA-02-05/C1 presentation and Phase I evidence remain closed and were not touched.
- The legacy `.factory/evidence/` frozen artifacts were not modified.

## Safe selection / consumer eligibility (W2)

The eligible incumbent surface is the **`ClineMM: Open Diagnostics`** quick pick
(`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts`, registered as
`cline.openDiagnostics` in `apps/vscode/src/extension.ts`). It is:

- **operator-controlled** — reached only by an explicit human command-palette action;
- **local** — no network, no remote transport;
- **read-only** for inspection — the new entry only opens a plaintext document;
- **selection-authorized** — the operator picks ONE local artifact via the incumbent
  VS Code `showOpenDialog` file dialog (filters `jsonl`, `canSelectMany:false`); no
  automatic filesystem discovery and no model-supplied path.

No new application surface, permission, wire contract or public API was introduced.

## Authorization envelope honoured

Authorized: read incumbent diagnostic/reader code + predecessor evidence; one bounded
reader integrity patch; connect the hardened reader to exactly one existing
operator-controlled read-only diagnostic surface; synthetic disposable-artifact
qualification; regressions and mandatory gates; commit ACT-owned changes and evidence.

Not performed: any change to approval/admission policy, execution authority, dispatch,
invocation, scheduling, model behavior, session restoration, record emission, production
persistence triggers or runtime monitoring; new runtime admission producer; pre-effect
barrier; operational state journal; automatic recovery/replay/retry; resume/redispatch;
real command execution/providers/MCP/target network; real user sessions; credentials;
destructive fault injection; live UI qualification; VSIX/release/push.
